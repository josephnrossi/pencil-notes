/* Pencil Notes v21fs — smoother, faster Apple Pencil ink on every page and template.
   Joseph: "Hand writing on quote templates and others seems choppy let's review feature and clean up and
   increase the response".
   What was slow (profiled with tools/perf-v21fs-ink.js, plain page vs each template):
     • every pen-up redrew the whole page (template background + every stroke) → ~10ms each, more with ink;
     • the 250ms save debounce fired while the next letter was being written (IndexedDB clone + hooks mid-stroke);
     • a getBoundingClientRect() per Pencil sample (forced layout when an overlay was dirty, e.g. quote chips);
     • the live layer was cleared in full at every pen-up, and pressure jitter made strokes look beaded.
   v21fs: one rect per stroke, light pressure/position smoothing, at most one live draw per frame plus a predicted tip
   (getPredictedEvents when the iPad offers it), the finished stroke is added to the page on its own (no full redraw),
   only the stroke's area of the live layer is cleared, template backgrounds are cached for full redraws, and saves
   wait until the Pencil rests. Data, IndexedDB, eraser and finger hold-drag behave as before. */
(function () {
  'use strict';
  const VERSION = 'v21fs';
  const ENTRY = { v: VERSION, d: 'Dec 2026', items: [
    'Handwriting is smoother and more responsive on every page — Quote sheet, Pros / Cons, Meeting, To-Do, Planner, custom templates, lined and grid. Each finished stroke is added on its own instead of redrawing the whole page.',
    'Apple Pencil ink follows the tip more closely (predicted tip when the iPad offers it) and pressure is smoothed so lines no longer look beaded.',
    'Saving waits until the Pencil rests, so it never interrupts the next letter. Your notes are still saved, and nothing is deleted.'
  ] };
  const FN = () => window.V21fn;
  function addChangelog() { const fn = FN(); if (fn && Array.isArray(fn.CHANGELOG) && !fn.CHANGELOG.some(c => c.v === VERSION)) fn.CHANGELOG.unshift(ENTRY); }
  addChangelog();

  const ls = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const OFF = new Set(String(ls('fsOff') || '').split(',').filter(Boolean));   // dev/test switch to bisect parts; empty in normal use
  const FS = {
    predict: ls('inkPredict') !== '0',
    smooth: ls('inkSmooth') !== '0',
    stats: { takeover: 0, liveDraws: 0, rafDraws: 0, predicted: 0, fastCommits: 0, fullRenders: 0, bgHits: 0, bgMiss: 0, deferredSaves: 0, flushedSaves: 0, rectReads: 0 }
  };
  if (typeof drawing === 'undefined' || typeof toPage !== 'function' || typeof drawPenSeg !== 'function') { console.warn('v21fs: core ink functions missing'); return; }
  const curDrawing = () => { try { return drawing; } catch (_) { return null; } };
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

  /* ---------- 1. one page rect per stroke (no layout read per Pencil sample) ---------- */
  let rectC = null;   // { cv, left, top, sx, sy }
  const dropRect = () => { rectC = null; };
  function readRect(cv) {
    FS.stats.rectReads++;
    const r = cv.getBoundingClientRect();
    const sx = r.width > 0 ? r.width / PAGE_W : S.scale, sy = r.height > 0 ? r.height / PAGE_H : S.scale;
    rectC = { cv, left: r.left, top: r.top, sx, sy };
    return rectC;
  }
  const _toPage = toPage;
  if (!OFF.has('rect')) toPage = function (e, cv) {
    const d = curDrawing();
    if (e && e.__fsDone && d && d.stroke) { const pts = d.stroke.points, l = pts[pts.length - 1]; return [l[0], l[1]]; }
    if (d && cv && cv.tagName === 'CANVAS') {
      const r = rectC && rectC.cv === cv ? rectC : readRect(cv);
      return [(e.clientX - r.left) / r.sx, (e.clientY - r.top) / r.sy];
    }
    return _toPage.apply(this, arguments);
  };
  addEventListener('scroll', dropRect, { capture: true, passive: true });
  addEventListener('resize', dropRect, { passive: true });
  addEventListener('pointerdown', dropRect, true);   // v21ei's pinch freeze runs first, so the rect includes it
  // palm / pinch preview (v21ei, a transform on #pagesInner) or anything else moving the pages box mid-stroke → re-read
  // the rect (ink stays exact). No window touch listeners: they change how iPad routes palm touches.
  for (const t of ['transitionstart', 'transitionend', 'animationstart', 'animationend']) addEventListener(t, dropRect, { capture: true, passive: true });   // a sliding sidebar / drawer
  (function watchPages() {
    const el = document.getElementById('pagesInner');
    if (!el) { setTimeout(watchPages, 500); return; }
    new MutationObserver(dropRect).observe(el, { attributes: true, attributeFilter: ['style', 'class'] });
  })();

  /* ---------- 2. light smoothing (no added lag) ---------- */
  // One-euro filter on position (page units) + a short EMA on pressure. Fast strokes pass through almost untouched;
  // slow, shaky ones lose their jitter. Pencil dots (one point) are never touched.
  function lowpass(a, x, prev) { return prev + a * (x - prev); }
  function alphaFor(fc, dt) { const tau = 1 / (2 * Math.PI * fc); return 1 / (1 + tau / dt); }
  function makeFilter(p0) {
    const MIN_CUT = 3.2, BETA = 0.045, D_CUT = 1.2;
    let x = p0[0], y = p0[1], pr = p0[2] == null ? 0.5 : p0[2], dx = 0, dy = 0, lastT = 0;
    return {
      push(nx, ny, npr, t) {
        let dt = lastT ? (t - lastT) / 1000 : 1 / 240;
        if (!(dt > 0.0005)) dt = 1 / 240; else if (dt > 0.05) dt = 0.05;
        lastT = t || 0;
        const ad = alphaFor(D_CUT, dt);
        dx = lowpass(ad, (nx - x) / dt, dx); dy = lowpass(ad, (ny - y) / dt, dy);
        const speed = Math.hypot(dx, dy);
        const a = alphaFor(MIN_CUT + BETA * speed, dt);
        x = lowpass(a, nx, x); y = lowpass(a, ny, y);
        pr = lowpass(0.35, npr, pr);
        return { x, y, p: pr };
      },
      raw() { return [x, y, pr]; }
    };
  }

  /* ---------- 3. live pen drawing: coalesced + predicted, at most one draw per frame ---------- */
  const liveDirty = new Map();      // rec → [x0,y0,x1,y1] page units drawn on the live layer by v21fs
  const L = { rec: null, d: null, drawn: 0, tail: null, pred: null, frameBusy: false, rafQueued: false };
  const grow = (bb, x0, y0, x1, y1) => bb ? [Math.min(bb[0], x0), Math.min(bb[1], y0), Math.max(bb[2], x1), Math.max(bb[3], y1)] : [x0, y0, x1, y1];
  function segBB(pts, i, w) {
    const a = pts[i - 1], b = pts[i], s = i === 1 ? a : mid(pts[i - 2], a), e = mid(a, b);
    return [Math.min(s[0], a[0], e[0]) - w, Math.min(s[1], a[1], e[1]) - w, Math.max(s[0], a[0], e[0]) + w, Math.max(s[1], a[1], e[1]) + w];
  }
  const hit = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
  function drawLive() {
    const rec = L.rec, d = L.d; if (!rec || !d || !rec.alive || curDrawing() !== d || !d.stroke) return;
    const st = d.stroke, pts = st.points, c = rec.lctx, n = pts.length;
    const w = st.width * 1.4 + 2;
    c.save(); c.lineCap = 'round'; c.strokeStyle = inkColor(st.color);
    // erase last frame's predicted tip, restoring the real ink under it
    if (L.tail) {
      const t = L.tail; L.tail = null;
      c.save(); c.beginPath(); c.rect(t[0], t[1], t[2] - t[0], t[3] - t[1]); c.clip();
      c.clearRect(t[0], t[1], t[2] - t[0], t[3] - t[1]);
      for (let i = 1; i <= L.drawn && i < n; i++) if (hit(segBB(pts, i, w), t)) drawPenSeg(c, st, i);
      c.restore();
    }
    let bb = liveDirty.get(rec) || null;
    for (let i = Math.max(1, L.drawn + 1); i < n; i++) { drawPenSeg(c, st, i); const b = segBB(pts, i, w); bb = grow(bb, b[0], b[1], b[2], b[3]); }
    if (n - 1 > L.drawn) L.drawn = n - 1;
    // predicted tip: from the end of the drawn curve through the last real point and up to 3 predicted samples
    if (FS.predict && n >= 2) {
      const tip = [mid(pts[n - 2], pts[n - 1]), pts[n - 1]].concat(L.pred || []);
      if (tip.length >= 2) {
        let tb = null;
        c.lineWidth = st.width * (0.35 + 1.3 * Math.max(0.05, Math.min(1, pts[n - 1][2])));
        c.beginPath(); c.moveTo(tip[0][0], tip[0][1]);
        for (let i = 1; i < tip.length; i++) c.lineTo(tip[i][0], tip[i][1]);
        c.stroke();
        for (const q of tip) tb = grow(tb, q[0] - w, q[1] - w, q[0] + w, q[1] + w);
        L.tail = tb; bb = grow(bb, tb[0], tb[1], tb[2], tb[3]);
        if (L.pred && L.pred.length) FS.stats.predicted++;
      }
    }
    c.restore();
    if (bb) liveDirty.set(rec, bb);
    FS.stats.liveDraws++;
  }
  function frameTick() {
    L.rafQueued = false; L.frameBusy = false;
    if (L.dirty) { L.dirty = false; FS.stats.rafDraws++; drawLive(); L.frameBusy = true; queueFrame(); }
  }
  function queueFrame() { if (!L.rafQueued) { L.rafQueued = true; requestAnimationFrame(frameTick); } }
  function scheduleLive() {
    if (!L.frameBusy) { L.frameBusy = true; drawLive(); queueFrame(); }   // first delivery this frame: draw now (no added latency)
    else { L.dirty = true; queueFrame(); }                                // more samples in the same frame: batch into the next frame
  }

  addEventListener('pointermove', e => {
    const d = curDrawing();
    if (OFF.has('take') || !d || e.pointerId !== d.id || !d.stroke || d.stroke.tool !== 'pen') return;
    const rec = pageEls[d.pi]; if (!rec || !rec.alive) return;
    let evs = [];
    try { evs = e.getCoalescedEvents ? e.getCoalescedEvents() : []; } catch (_) { evs = []; }
    if (!evs || !evs.length) evs = [e];
    // hand the samples to app.js's handler as "already taken" — it keeps its moved/last-point bookkeeping
    try { Object.defineProperty(e, 'getCoalescedEvents', { value: () => [], configurable: true }); e.__fsDone = true; } catch (_) { return; }
    const st = d.stroke, pts = st.points;
    if (L.d !== d) { L.d = d; L.rec = rec; L.drawn = 0; L.tail = null; d.__fsF = makeFilter(pts[pts.length - 1]); }
    const f = d.__fsF;
    for (const ev of evs) {
      const p = toPage(ev.__fsDone ? { clientX: ev.clientX, clientY: ev.clientY } : ev, rec.base);
      d.moved = Math.max(d.moved || 0, Math.hypot(p[0] - d.start[0], p[1] - d.start[1]));
      const pr = ev.pointerType === 'pen' ? (ev.pressure || 0.5) : 0.5;
      const q = FS.smooth ? f.push(p[0], p[1], pr, ev.timeStamp) : { x: p[0], y: p[1], p: pr };
      const last = pts[pts.length - 1];
      if (Math.hypot(q.x - last[0], q.y - last[1]) < 0.7) continue;
      pts.push([+q.x.toFixed(1), +q.y.toFixed(1), +q.p.toFixed(2)]);
    }
    L.pred = null;
    if (FS.predict && e.getPredictedEvents) {
      try {
        const pe = e.getPredictedEvents();
        if (pe && pe.length) L.pred = pe.slice(0, 3).map(ev => { const p = toPage({ clientX: ev.clientX, clientY: ev.clientY }, rec.base); return [p[0], p[1]]; });
      } catch (_) {}
    }
    FS.stats.takeover++;
    scheduleLive();
  }, { capture: true, passive: true });

  /* ---------- 4. pen-up: add the stroke on its own, clear only what was drawn ---------- */
  let commit = null, lastPenUp = 0;
  const onUp = e => {
    const d = curDrawing();
    if (e.pointerType === 'pen' || (d && e.pointerId === d.id)) lastPenUp = Date.now();
    if (!d || e.pointerId !== d.id) return;
    if (d.stroke && d.stroke.tool === 'pen' && e.type === 'pointerup') {
      const rec = pageEls[d.pi];
      // land exactly on the real pen-up point (the smoothed tip trails it by under a point)
      if (FS.smooth && rec && d.__fsF && d.stroke.points.length > 1) {
        const p = toPage({ clientX: e.clientX, clientY: e.clientY }, rec.base), pts = d.stroke.points, l = pts[pts.length - 1];
        if (Math.hypot(p[0] - l[0], p[1] - l[1]) >= 0.7) pts.push([+p[0].toFixed(1), +p[1].toFixed(1), l[2]]);
      }
      commit = { pi: d.pi, stroke: d.stroke, used: false };
      setTimeout(() => { commit = null; }, 0);
    }
    L.d = null; L.rec = null; L.tail = null; L.pred = null; L.drawn = 0;
    dropRect();

  };
  addEventListener('pointerup', onUp, true);
  addEventListener('pointercancel', onUp, true);

  if (typeof clearLive === 'function' && !OFF.has('take')) {
    const _clearLive = clearLive;
    clearLive = function (el) {
      const bb = el && liveDirty.get(el);
      if (bb && el.alive && el.lctx) {
        liveDirty.delete(el);
        const c = el.lctx;
        c.clearRect(bb[0] - 2, bb[1] - 2, bb[2] - bb[0] + 4, bb[3] - bb[1] + 4);   // page units; lctx carries the page transform
        return;
      }
      if (el) liveDirty.delete(el);
      return _clearLive.apply(this, arguments);
    };
  }

  const _renderPageInk = renderPageInk;
  renderPageInk = function (pi) {
    const c = OFF.has('fast') ? null : commit;
    if (c && !c.used && c.pi === pi && !curDrawing()) {
      c.used = true;
      try {
        const note = curNote(), rec = pageEls[pi], pg = note && note.pages[pi];
        const lift = typeof liftHide !== 'undefined' && liftHide;
        if (rec && rec.alive && rec.ctx && pg && !lift && pg.strokes[pg.strokes.length - 1] === c.stroke && c.stroke.tool === 'pen') {
          const pdf = pg.bg && pg.bg.type === 'pdf';
          const prevLight = typeof renderLight !== 'undefined' ? renderLight : false;
          if (pdf) renderLight = true;
          try { drawStroke(rec.ctx, c.stroke); } finally { if (pdf) renderLight = prevLight; }
          FS.stats.fastCommits++;
          return;
        }
      } catch (err) { console.warn('v21fs fast commit', err); }
    }
    FS.stats.fullRenders++;
    return _renderPageInk.apply(this, arguments);
  };

  /* ---------- 5. template background cache (used by full redraws: erase, undo, edits) ---------- */
  const bgCache = new Map();   // base canvas → { sig, cv }  (at most 2 pages, released with the page)
  const bgDrop = cv => { const e = bgCache.get(cv); if (e) { e.cv.width = e.cv.height = 0; bgCache.delete(cv); } };
  const bgPut = (cv, ent) => { bgCache.delete(cv); bgCache.set(cv, ent); while (bgCache.size > 2) bgDrop(bgCache.keys().next().value); };
  if (typeof releasePage === 'function') { const _rel = releasePage; releasePage = function (r) { const out = _rel.apply(this, arguments); try { if (r && !r.alive) bgDrop(r.base); } catch (_) {} return out; }; }
  if (typeof buildPages === 'function') { const _bp = buildPages; buildPages = function () { for (const k of [...bgCache.keys()]) bgDrop(k); liveDirty.clear(); return _bp.apply(this, arguments); }; }
  let bgEpoch = 0;
  const dropBg = () => { bgEpoch++; };
  document.addEventListener('load', e => { if (e.target && e.target.tagName === 'IMG') dropBg(); }, true);
  try { document.fonts && document.fonts.addEventListener('loadingdone', dropBg); } catch (_) {}
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', dropBg); } catch (_) {}
  const SKIP = new Set(['strokes', 'images', 'points', 'ink', 'titleInk', 'tstrokes', 'thumb', 'updatedAt', 'transcript', 'audio']);
  const sigOf = (note, pg, cv) => {
    let s;
    try { s = JSON.stringify(note, (k, v) => SKIP.has(k) ? undefined : v); } catch (_) { return null; }
    const dark = typeof isDark === 'function' ? isDark() : false;
    return [bgEpoch, cv.width, cv.height, S.scale, dark ? 1 : 0, typeof renderLight !== 'undefined' && renderLight ? 1 : 0, new Date().toDateString(), pg.id, s].join('|');
  };
  const templated = pg => !!(pg && (pg.qsheet || pg.todo || pg.todoCont || pg.customTpl || (pg.bg && pg.bg.type === 'template')));
  if (typeof drawPageBackground === 'function' && !OFF.has('bg')) {
    const _dpb = drawPageBackground;
    drawPageBackground = function (ctx, note, pg) {
      const cv = ctx && ctx.canvas;
      const isPage = cv && cv.parentElement && cv.parentElement.classList && cv.parentElement.classList.contains('page') && !cv.classList.contains('live');
      if (!isPage || !templated(pg) || (pg.bg && pg.bg.type === 'pdf') || (document.fonts && document.fonts.status !== 'loaded')) return _dpb.apply(this, arguments);
      const sig = sigOf(note, pg, cv);
      if (!sig) return _dpb.apply(this, arguments);
      let ent = bgCache.get(cv);
      if (!ent || ent.sig !== sig) {
        FS.stats.bgMiss++;
        const off = (ent && ent.cv) || document.createElement('canvas');
        off.width = cv.width; off.height = cv.height;
        const oc = off.getContext('2d');
        oc.setTransform(ctx.getTransform());
        const r = _dpb.call(this, oc, note, pg);
        ent = { sig, cv: off }; bgPut(cv, ent);
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(off, 0, 0); ctx.restore();
        return r;
      }
      FS.stats.bgHits++;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(ent.cv, 0, 0); ctx.restore();
    };
  }

  /* ---------- 6. saves wait until the Pencil rests ---------- */
  // Every save hook still runs at the same moment as before (lists, search, quote totals); only the IndexedDB write of
  // the note waits until the Pencil rests. The pending write sits in app.js's own saveTimers, so flushSaves() on
  // pagehide / app hidden still writes it, and a later normal save simply replaces it.
  let V21fsPending = () => 0;
  const IDLE_MS = 450;
  const pending = new Map();   // note id → { note, t }
  const penBusy = () => { const d = curDrawing(); return !!(d && (d.stroke || d.tool === 'eraser' || d.lasso)) || Date.now() - lastPenUp < IDLE_MS; };
  const hasTimers = typeof saveTimers !== 'undefined' && saveTimers instanceof Map;
  function writeNow(note) {
    if (hasTimers) saveTimers.delete(note.id);
    pending.delete(note.id);
    FS.stats.flushedSaves++;
    DB.put('notes', note).then(() => window.saveOk && saveOk(note), err => window.saveFailed ? saveFailed(err, note) : toast('Save failed: ' + err.message));
  }
  function waitFor(note) {
    const t = setTimeout(function tick() {
      const it = pending.get(note.id); if (!it || it.t !== t2.t) return;
      if (penBusy()) { t2.t = setTimeout(tick, IDLE_MS); it.t = t2.t; saveTimers.set(note.id, t2.t); return; }
      writeNow(note);
    }, IDLE_MS);
    const t2 = { t };
    pending.set(note.id, { note, t });
    saveTimers.set(note.id, t);
  }
  function flushPending() {
    for (const [id, it] of [...pending]) {
      if (hasTimers && saveTimers.get(id) !== it.t) { pending.delete(id); continue; }   // replaced by a newer normal save
      clearTimeout(it.t); writeNow(it.note);
    }
  }

  const _saveNote = saveNote;
  saveNote = function (note, immediate) {
    if (OFF.has('save') || !hasTimers || !note || note.id === 'ideaboard' || !penBusy()) return _saveNote.apply(this, arguments);
    const r = _saveNote.call(this, note, false);     // same hooks, same moment
    clearTimeout(saveTimers.get(note.id));            // …but the write waits for the Pencil to rest
    const prev = pending.get(note.id); if (prev) clearTimeout(prev.t);
    waitFor(note);
    FS.stats.deferredSaves++;
    return r;
  };
  V21fsPending = () => { let n = 0; for (const [id, it] of pending) if (saveTimers.get(id) === it.t) n++; return n; };
  if (typeof flushSaves === 'function') {
    const _flush = flushSaves;
    flushSaves = function () { flushPending(); return _flush.apply(this, arguments); };
  }
  addEventListener('pagehide', flushPending);
  addEventListener('beforeunload', flushPending);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushPending(); });
  if (typeof openNote === 'function') {
    const _open = openNote;
    openNote = function () { flushPending(); return _open.apply(this, arguments); };
  }

  /* ---------- 7. low-latency live layer where the browser supports it ---------- */
  if (typeof setupCanvas === 'function' && !OFF.has('desync')) {
    const _setup = setupCanvas;
    setupCanvas = function (cv) {
      if (cv && cv.classList && cv.classList.contains('live') && !cv._fsCtx) {
        cv._fsCtx = true;
        try { cv.getContext('2d', { desynchronized: true }); } catch (_) {}
      }
      return _setup.apply(this, arguments);
    };
  }

  /* ---------- 8. full-screen Idea Board: stop compositing the hidden note pages underneath ---------- */
  // The Idea Board drawer is opaque and covers the whole screen; the note's page canvases behind it were still
  // being composited every frame while writing on the board. Hide them (layout unchanged) only while it covers.
  function boardCover() {
    const d = document.getElementById('qbDrawer');
    const on = !OFF.has('cover') && !!(d && d.classList.contains('open') && d.classList.contains('full') && d.dataset.board === 'ideas');
    document.documentElement.classList.toggle('fs-board-cover', on);
  }
  (function watchDrawer() {
    const d = document.getElementById('qbDrawer');
    if (!d) { setTimeout(watchDrawer, 500); return; }
    new MutationObserver(boardCover).observe(d, { attributes: true, attributeFilter: ['class', 'data-board'] });
    boardCover();
  })();
  { const st = document.createElement('style'); st.id = 'v21fs-style'; st.textContent = '.fs-board-cover #pages { visibility: hidden; }'; document.head.appendChild(st); }

  window.V21fs = {
    version: VERSION, ENTRY, stats: FS.stats, makeFilter, flushPending, pendingSaves: () => V21fsPending(),
    setPredict(on) { FS.predict = !!on; try { localStorage.setItem('inkPredict', on ? '1' : '0'); } catch (_) {} },
    setSmooth(on) { FS.smooth = !!on; try { localStorage.setItem('inkSmooth', on ? '1' : '0'); } catch (_) {} },
    get predict() { return FS.predict; }, get smooth() { return FS.smooth; },
    resetStats() { for (const k in FS.stats) FS.stats[k] = 0; }
  };
})();
