/* v21fv — Pencil-only page buttons · resizable All Notes clips · snappier lasso · simple Idea Board
   1. Buttons ON the page (Quote, Daily To-Do, Pros / Cons, All Notes, task ticks, chips, ＋/−, Forward…) answer Apple Pencil only.
      A palm or finger touching them does nothing; finger scroll and finger hold-drag-to-move still work. The top toolbar, menus,
      sheets and the sidebar keep working with finger and Pencil. Settings → Writing & Pencil → "Page buttons" turns finger taps back on.
      New Quote and Daily To-Do pages get larger writing fields (taller rows, more room between writing and buttons); older pages keep
      their geometry so their handwriting never shifts (v21ed q.g / v21fu todo2.g).
   2. 📥 All Notes: every clip has − / ＋ size controls and a corner handle (Pencil). The clip's handwriting and typed text scale with it and
      the clips below re-flow. The first resize keeps an exact copy of the clip's ink (clip.base) and every size is drawn from that copy,
      so resizing many times never degrades it; nothing is deleted.
   3. Lasso (v7.js / app.js): the loop is drawn once per frame, strokes outside the loop are skipped fast, the lifted selection follows the
      Pencil with a transform only (drop target found once per frame), the page re-render moves off the pointer-down path, the drop renders
      once and settles faster, and the Pencil can pick a selection up from just outside its box.
   4. Idea Board is a plain whiteboard: Pencil ink, sticky notes (photo / PDF / link only inside a sticky), arrows, Pros / Cons.
      Removed from the board UI: Lasso + Make note, Frame tool, standalone Insert (photo / PDF / link cards), PDF clip / text cards,
      Find notes, mini-map, Clear board, sticky → To-Do / reminder, Make note from frame. Old items are converted or kept hidden (fm.fvHidden),
      and a full copy of the board before the change is kept (fm.fvBackup). Nothing is deleted. */
(() => {
  'use strict';
  const VERSION = 'v21fv';
  const ENTRY = { v: VERSION, d: 'Dec 2026', items: [
    'Buttons on the page (Quote, Daily To-Do, Pros / Cons, All Notes, ticks and chips) now respond only to Apple Pencil, so your palm can’t press them. Finger scrolling and hold-to-move still work. Settings → Writing & Pencil → Page buttons lets fingers tap them again.',
    'New Quote sheets and Daily To-Dos have larger writing fields with more room between the writing and the buttons.',
    '📥 All Notes: make any clip bigger or smaller with − / ＋ or by dragging its corner — the handwriting scales with it.',
    'Lasso: selecting and moving handwriting with the Pencil is quicker and easier to grab.',
    'Idea Board is now a simple whiteboard: Pencil, sticky notes, arrows and Pros / Cons. Tap the big ＋ Sticky button to add a note. Photos, PDFs and links go inside a sticky. Older photo, PDF and link cards became stickies; nothing was deleted.'] };
  ENTRY.items.push('Cleanup: fewer duplicate buttons — ⋯ menu, ＋ Insert and Settings are shorter. Today and note reminders live in the 🔔 panel, back-ups in ⚙︎ Settings, paper style in ＋ Insert → Page…, the Idea Board lock under Privacy & code lock. Nothing you made was removed.');
  try { const fn = window.V21fn; if (fn && fn.CHANGELOG && !fn.CHANGELOG.some(c => c.v === VERSION)) fn.CHANGELOG.unshift(ENTRY); } catch (_) {}
  const $q = (s, r = document) => r.querySelector(s);
  const copy = o => JSON.parse(JSON.stringify(o));
  const say = (m, ms) => { try { toast(m, ms || 2200); } catch (_) {} };
  const stats = { blockedDown: 0, blockedClick: 0, hint: 0 };

  /* ============================== 1. Pencil-only page buttons ============================== */
  const KEY = 'pencilOnlyButtons';
  const pencilOnly = () => { try { return localStorage.getItem(KEY) !== '0'; } catch (_) { return true; } };
  const CTRL = 'button, [role="button"], [role="checkbox"], input, select, textarea, a[href], .fv-ui';
  function ctrlOf(t) {
    if (!t || !t.closest) return null;
    const c = t.closest(CTRL); if (!c) return null;
    if (c.closest('.fh-calc')) return null;                       // v21fx: calculator keys are a keypad — finger and Pencil both press them
    if (c.closest('#pages .page')) return c;                        // anything on a note page
    // v21fz: a sticky's pop-up bar (Photo, PDF, Link, Color, Delete) answers fingers too
    return null;
  }
  const blockTouch = e => !!(e && e.pointerType === 'touch' && pencilOnly());
  let last = { type: '', t: -1e9, w: 0 };
  window.addEventListener('pointerdown', e => {
    last = { type: e.pointerType, t: performance.now(), w: e.width || 0 };
    if (!blockTouch(e)) return;
    const c = ctrlOf(e.target); if (!c) return;
    if (c.closest('.task')) return;                                 // finger hold-drag on an on-page task still lifts it (its tap is blocked below)
    e.stopImmediatePropagation(); stats.blockedDown++;
  }, true);
  const typeOf = e => e.pointerType || (performance.now() - last.t < 1200 ? last.type : '');
  function hintOnce() {
    if (stats.hint || last.w > 30) return;                         // a broad contact is a palm — stay quiet
    stats.hint = 1; say('✏️ Page buttons answer Apple Pencil — finger taps are ignored (Settings → Writing & Pencil)', 3600);
  }
  for (const ev of ['click', 'dblclick', 'contextmenu']) window.addEventListener(ev, e => {
    if (!pencilOnly() || typeOf(e) !== 'touch') return;
    if (!ctrlOf(e.target)) return;
    e.stopImmediatePropagation(); e.preventDefault(); stats.blockedClick++;
    if (ev === 'click') hintOnce();
  }, true);
  function setPencilOnly(on) { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (_) {} document.documentElement.classList.toggle('fv-pencil-only', !!on); }
  document.documentElement.classList.toggle('fv-pencil-only', pencilOnly());
  /* Settings → Writing & Pencil */
  if (typeof settingsSections === 'function') {
    const _ss = settingsSections;
    settingsSections = function () {
      const secs = _ss.apply(this, arguments);
      try {
        const w = secs.find(s => s.id === 'writing');
        if (w) w.rows.push({ label: '✏️ Page buttons: ' + (pencilOnly() ? 'Apple Pencil only (on)' : 'Pencil and finger (off)'),
          sub: pencilOnly() ? 'On: buttons on Quote, To-Do and other pages only respond to Apple Pencil. A resting palm or an accidental finger tap won’t press them. Idea Board pop-up buttons and calculator keys still respond to fingers. Tap to turn off and let fingers press page buttons too.' : 'Off: fingers and Apple Pencil can both press buttons on Quote, To-Do and other pages. Tap to turn on, so a resting palm can’t press page buttons (recommended).',
          fn: () => { setPencilOnly(!pencilOnly()); say(pencilOnly() ? '✏️ Page buttons: Apple Pencil only' : '☝️ Page buttons: Pencil and finger'); openSettings('writing'); } });
      } catch (_) {}
      return secs;
    };
  }

  /* ============================== 2. 📥 All Notes — resizable clips ============================== */
  const FT = () => window.V21ft;
  const ANID = () => (FT() && FT().AN_ID) || 'allnotes';
  const AN = () => FT().AN;
  const Z_MIN = 0.35, Z_MAX = 3, Z_STEP = 1.25;
  const scy = s => { const b = s.bb || (s.bb = bbox(s.points)); return (b[1] + b[3]) / 2; };
  const scx = s => { const b = s.bb || (s.bb = bbox(s.points)); return (b[0] + b[2]) / 2; };
  const tcx = t => t.x + 10, tcy = t => t.y + (t.size || 24) * 0.6;
  function cardRect(c) { const A = AN(); return { x: A.X, y: c.y, w: A.W, h: c.h }; }
  const inR = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  function clipInk(pg, c, take) {
    const r = cardRect(c), out = { strokes: [], texts: [], images: [] };
    const pick = (arr, cx, cy, key) => (pg[key] = (pg[key] || []).filter(o => { const hit = inR(r, cx(o), cy(o)); if (hit) out[key].push(o); return !(hit && take); }));
    pick(pg.strokes, scx, scy, 'strokes');
    pick(pg.texts, tcx, tcy, 'texts');
    pick(pg.images, o => o.x + o.w / 2, o => o.y + o.h / 2, 'images');
    return out;
  }
  const origin = c => { const A = AN(); return [A.X + 10, c.y + A.CARDHEAD + 8]; };
  /* exact copy of the clip's ink in clip-local units at size 1 (added to, never rewritten) */
  function ensureBase(pg, c) {
    const z = c.z || 1, [ox, oy] = origin(c), ink = clipInk(pg, c, false);
    const B = c.base || (c.base = { strokes: [], texts: [], images: [] });
    if (B.h1 == null && z === 1) B.h1 = c.h;                          // card height at the size it was sent at
    const have = new Set([...B.strokes, ...B.texts, ...B.images].map(o => o.id));
    for (const s of ink.strokes) if (!have.has(s.id)) { const q = copy(s); q.points = q.points.map(p => [+((p[0] - ox) / z).toFixed(2), +((p[1] - oy) / z).toFixed(2), p[2]]); q.width = +((q.width || 2) / z).toFixed(3); delete q.bb; B.strokes.push(q); }
    for (const t of ink.texts) if (!have.has(t.id)) { const q = copy(t); q.x = (t.x - ox) / z; q.y = (t.y - oy) / z; q.size = (t.size || 24) / z; B.texts.push(q); }
    for (const m of ink.images) if (!have.has(m.id)) { const q = copy(m); q.x = (m.x - ox) / z; q.y = (m.y - oy) / z; q.w = m.w / z; q.h = m.h / z; B.images.push(q); }
    return B;
  }
  function baseBox(B) {
    let w = 1, h = 1;
    for (const s of B.strokes) for (const p of s.points) { if (p[0] > w) w = p[0]; if (p[1] > h) h = p[1]; }
    for (const t of B.texts) { const sz = t.size || 24; w = Math.max(w, t.x + Math.min(520, (t.text || '').length * sz * 0.55)); h = Math.max(h, t.y + sz * 1.4); }
    for (const m of B.images) { w = Math.max(w, m.x + m.w); h = Math.max(h, m.y + m.h); }
    return { w, h };
  }
  const zLimits = B => { const bw = baseBox(B).w; return [Z_MIN, Math.max(1, Math.min(Z_MAX, (AN().W - 24) / Math.max(1, bw)))]; };
  /* lay every clip / month heading out again from the top (ink travels with its clip; free ink stays put) */
  function reflow(an, mid) {
    const A = AN(), items = [];
    an.pages.forEach((pg, pi) => {
      const list = [...(pg.months || []).map(m => ({ m, y: m.y })), ...(pg.clips || []).map(c => ({ c, y: c.y }))].sort((a, b) => a.y - b.y || (a.m ? -1 : 1));
      for (const it of list) { it.from = pg; if (it.c) it.ink = clipInk(pg, it.c, true); items.push(it); }
    });
    if (mid) mid();                                                    // every clip's ink is gathered with its old box first
    an.pages.forEach(pg => { if (pg.clips) pg.clips = []; if (pg.months) pg.months = []; });
    let pi = 0, y = an.pages[0].anHead ? A.HEAD : A.TOPM, used = 0;
    items.forEach((it, k) => {
      const h = it.m ? A.MONTH : it.c.h, nx = it.m && items[k + 1] && items[k + 1].c ? items[k + 1].c.h : 0;
      if (y + h + nx > A.BOTTOM && used) {
        pi++; used = 0;
        if (!an.pages[pi]) { const p = newPage(); p.paper = 'blank'; p.clips = []; p.months = []; an.pages.push(p); }
        const P = an.pages[pi]; P.clips = P.clips || []; P.months = P.months || []; y = P.anHead ? A.HEAD : A.TOPM;
      }
      const P = an.pages[pi]; P.clips = P.clips || []; P.months = P.months || [];
      const dy = y - it.y;
      if (it.m) { it.m.y = y; P.months.push(it.m); y += A.MONTH; }
      else {
        it.c.y = y; P.clips.push(it.c);
        for (const s of it.ink.strokes) { if (dy) { s.points = s.points.map(p => [p[0], +(p[1] + dy).toFixed(1), p[2]]); s.bb = bbox(s.points); } (P.strokes = P.strokes || []).push(s); }
        for (const t of it.ink.texts) { t.y += dy; (P.texts = P.texts || []).push(t); }
        for (const m of it.ink.images) { m.y += dy; (P.images = P.images || []).push(m); }
        y += it.c.h + A.GAP;
      }
      used++;
    });
    for (let i = an.pages.length - 1; i > 0; i--) {                 // only a page with nothing at all on it is dropped
      const p = an.pages[i];
      if (!(p.clips || []).length && !(p.months || []).length && !(p.strokes || []).length && !(p.texts || []).length && !(p.images || []).length && !p.anHead) an.pages.splice(i, 1); else break;
    }
  }
  function findClip(an, id) { for (let pi = 0; pi < an.pages.length; pi++) { const c = (an.pages[pi].clips || []).find(x => x.id === id); if (c) return { pi, pg: an.pages[pi], c }; } return null; }
  /* set one clip to size z (relative to the size it was sent at) */
  function resizeClip(id, z, opts = {}) {
    const an = FT() && FT().ensureAllNotes && S.notes.find(n => n.id === ANID()); if (!an) return false;
    const f = findClip(an, id); if (!f) return false;
    const { pg, c } = f, B = ensureBase(pg, c), [lo, hi] = zLimits(B);
    z = Math.max(lo, Math.min(hi, +z || 1));
    if (Math.abs(z - (c.z || 1)) < 0.005) { if (!opts.quiet) say(z >= hi - 0.005 ? 'That clip is as big as the page allows' : 'That clip is as small as it goes'); return false; }
    if (S.cur === an.id) pushHistory(); else pushHistoryMulti([an.id]);
    const shown = clipInk(pg, c, true), ids = new Set([...shown.strokes, ...shown.texts, ...shown.images].map(o => o.id));
    const bb = baseBox(B), A = AN();
    reflow(an, () => {
      c.z = +z.toFixed(4);
      const body1 = B.h1 != null ? Math.max(1, B.h1 - A.CARDHEAD - 22) : Math.max(46, bb.h + 6);
      c.h = Math.abs(c.z - 1) < 1e-4 && B.h1 != null ? B.h1 : Math.round(A.CARDHEAD + 22 + Math.max(40, body1 * c.z, bb.h * c.z - 8));
    });
    const P = findClip(an, id).pg, [ox, oy] = origin(c);              // redraw this clip's ink from the exact copy at its new place
    for (const s of B.strokes) if (ids.has(s.id)) { const q = copy(s); q.points = q.points.map(p => [+(ox + p[0] * z).toFixed(1), +(oy + p[1] * z).toFixed(1), p[2]]); q.width = +Math.max(0.5, (s.width || 2) * z).toFixed(2); q.bb = bbox(q.points); (P.strokes = P.strokes || []).push(q); }
    for (const t of B.texts) if (ids.has(t.id)) { const q = copy(t); q.x = ox + t.x * z; q.y = oy + t.y * z; q.size = Math.max(8, (t.size || 24) * z); (P.texts = P.texts || []).push(q); }
    for (const m of B.images) if (ids.has(m.id)) { const q = copy(m); q.x = ox + m.x * z; q.y = oy + m.y * z; q.w = m.w * z; q.h = m.h * z; (P.images = P.images || []).push(q); }
    an.updatedAt = Date.now(); saveNote(an, true); try { thumbCache.clear(); } catch (_) {}
    if (S.cur === an.id) { const sc = PAGES.scrollTop; buildPages(); PAGES.scrollTop = sc; }
    if (!opts.quiet) say('Clip size ' + Math.round(z * 100) + '%', 1400);
    return true;
  }
  const PAGES = document.getElementById('pages');
  function addResizeUI(pi) {
    const rec = pageEls[pi], n = curNote(); if (!rec || !rec.ov || !n || n.id !== ANID()) return;
    const pg = n.pages[pi], s = S.scale, A = AN();
    for (const c of pg.clips || []) {
      const z = c.z || 1, g = document.createElement('div'); g.className = 'fv-zoom'; g.dataset.clip = c.id;
      g.style.left = (A.X + A.W - 150) * s + 'px'; g.style.top = (c.y + 12) * s + 'px';
      g.innerHTML = '<button type="button" class="fv-ui fv-zbtn" data-z="out" aria-label="Make this clip smaller">−</button><span class="fv-zpct">' + Math.round(z * 100) + '%</span><button type="button" class="fv-ui fv-zbtn" data-z="in" aria-label="Make this clip bigger">＋</button>';
      rec.ov.append(g);
      const h = document.createElement('div'); h.className = 'fv-ui fv-rsz'; h.dataset.clip = c.id; h.setAttribute('role', 'button'); h.setAttribute('aria-label', 'Drag to resize this clip');
      h.style.left = (A.X + A.W) * s + 'px'; h.style.top = (c.y + c.h) * s + 'px'; rec.ov.append(h);
    }
  }
  PAGES.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.fv-zbtn'); if (!b) return;
    e.stopPropagation(); e.preventDefault();
    const id = b.closest('.fv-zoom').dataset.clip, an = S.notes.find(n => n.id === ANID()), f = an && findClip(an, id); if (!f) return;
    const z = f.c.z || 1; resizeClip(id, b.dataset.z === 'in' ? z * Z_STEP : z / Z_STEP);
  }, true);
  /* corner handle: drag with the Pencil (finger is ignored while page buttons are Pencil-only) */
  let drag = null;
  PAGES.addEventListener('pointerdown', e => {
    const h = e.target.closest && e.target.closest('.fv-rsz, .fv-zoom'); if (!h) return;
    e.stopPropagation(); if (!h.classList.contains('fv-rsz')) return;
    e.preventDefault();
    const an = S.notes.find(n => n.id === ANID()), f = an && findClip(an, h.dataset.clip); if (!f) return;
    const B = ensureBase(f.pg, f.c), bh = baseBox(B).h, z0 = f.c.z || 1, rec = pageEls[f.pi];
    const ghost = document.createElement('div'); ghost.className = 'fv-rsz-ghost'; rec.ov.append(ghost);
    drag = { pid: e.pointerId, id: f.c.id, y0: e.clientY, z0, z: z0, bh, c: f.c, ghost, lim: zLimits(B) };
    try { h.setPointerCapture(e.pointerId); } catch (_) {}
    paintGhost();
  }, true);
  function paintGhost() {
    const d = drag; if (!d) return; const A = AN(), s = S.scale;
    const hh = A.CARDHEAD + Math.max(46, d.bh * d.z + 6) + 22;
    Object.assign(d.ghost.style, { left: A.X * s + 'px', top: d.c.y * s + 'px', width: A.W * s + 'px', height: hh * s + 'px' });
    d.ghost.dataset.pct = Math.round(d.z * 100) + '%';
  }
  window.addEventListener('pointermove', e => {
    const d = drag; if (!d || e.pointerId !== d.pid) return;
    const dy = (e.clientY - d.y0) / S.scale, base = Math.max(30, d.bh * d.z0);
    d.z = Math.max(d.lim[0], Math.min(d.lim[1], d.z0 * (base + dy) / base));
    if (!d.raf) d.raf = requestAnimationFrame(() => { if (drag) { drag.raf = 0; paintGhost(); } });
  }, { passive: true });
  const endDrag = e => { const d = drag; if (!d || e.pointerId !== d.pid) return; drag = null; d.ghost.remove(); if (e.type === 'pointerup' && Math.abs(d.z - d.z0) > 0.01) resizeClip(d.id, d.z); };
  window.addEventListener('pointerup', endDrag); window.addEventListener('pointercancel', endDrag);
  { const _h = window.v7OverlayHook || (typeof v7OverlayHook === 'function' ? v7OverlayHook : null);
    if (_h) { const w = function (pi) { const r = _h.apply(this, arguments); try { const rec = pageEls[pi]; if (rec && rec.ov) { rec.ov.querySelectorAll('.fv-zoom, .fv-rsz, .fv-rsz-ghost').forEach(x => x.remove()); addResizeUI(pi); } } catch (_) {} return r; };
      try { v7OverlayHook = w; } catch (_) {} window.v7OverlayHook = w; } }

  /* ============================== 4. Idea Board — plain whiteboard ============================== */
  const FM = () => window.V21fm;
  const EXT = window.V21fmExt || (window.V21fmExt = {});
  EXT.simpleBoard = true;
  const isPros = f => !!(f && Array.isArray(f.cols) && f.cols.length === 2);
  const isMediaN = n => !!(n && n.kind && n.kind !== 'note' && n.media);
  /* one-time, additions-only conversion of an existing board */
  function simplify(fm) {
    if (!fm || fm.fvV >= 1) return false;
    fm.fvBackup = { at: Date.now(), from: VERSION, notes: copy(fm.notes || []), frames: copy(fm.frames || []), arrows: copy(fm.arrows || []), strokes: (fm.strokes || []).length };
    const hid = fm.fvHidden || (fm.fvHidden = { frames: [], notes: [], arrows: [] });
    const keepF = [], log = { frames: 0, media: 0, arrows: 0 };
    for (const f of fm.frames || []) { if (isPros(f)) keepF.push(f); else { hid.frames.push(f); log.frames++; } }
    fm.frames = keepF;
    for (const n of fm.notes || []) if (isMediaN(n) && !n.fvSticky) {   // photo / PDF / link / PDF clip / text card → a sticky that holds it
      n.fvSticky = true; n.color = (FM().COLORS || {})[n.color] ? n.color : 'yellow';
      n.w = Math.round(n.w + 16); n.h = Math.round(n.h + 60); log.media++;
    }
    const ids = new Set((fm.notes || []).map(n => n.id)), keepA = [];
    for (const a of fm.arrows || []) { if (ids.has(a.from) && ids.has(a.to)) keepA.push(a); else { hid.arrows.push(a); log.arrows++; } }
    fm.arrows = keepA;
    fm.fvV = 1; fm.fvLog = log;
    return true;
  }
  function simplifyNow(save) {
    try {
      const n = typeof ideaNote === 'function' ? ideaNote() : (S.notes || []).find(x => x.id === 'ideaboard');
      const pg = n && n.pages && n.pages[0]; if (!pg || !FM()) return false;
      if (typeof isSealed === 'function' && isSealed(n)) return false;
      if (!(pg.board && pg.board.fm && Array.isArray(pg.board.fm.notes))) return false;   // never create the board early — v21fm imports an older board on first open
      const fm = FM().migrate(pg);
      if (simplify(fm)) { if (save !== false) saveNote(n, true); try { (fm.notes || []).forEach(x => FM().invalidateNote(x.id)); FM().paintAll(); } catch (_) {} return true; }
    } catch (e) { console.warn('v21fv board', e); }
    return false;
  }
  /* toolbar: Pen · Eraser · Arrow · ⚖️ Pros/Cons · Undo · More, plus one big ＋ Sticky button */
  function trimChrome() {
    const root = $q('#ibHost .fm-root'); if (!root || root.dataset.fv === '1') return;
    root.dataset.fv = '1';
    root.querySelectorAll('.fm-tools [data-tool="lasso"], .fm-tools [data-tool="frame"], .fm-tools [data-tool="note"], #fmInsert, .fn-insert-pop, .fm-map, .fm-lasso-menu, .fm-clear, #fmFind, #fmHits').forEach(x => x.remove());
    root.querySelectorAll('.fm-overflow h3').forEach(h => { if (/Find/.test(h.textContent)) h.remove(); });
    if (FM() && !/^(pen|eraser|arrow)$/.test(FM().tool())) FM().setTool('pen');
    const tools = root.querySelector('.fm-tools'), anchor = root.querySelector('.fm-tools [data-tool="arrow"]');
    if (tools && !root.querySelector('#fvPros')) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'fm-tb fv-pros'; b.id = 'fvPros'; b.title = 'Add a Pros / Cons'; b.setAttribute('aria-label', 'Add a Pros / Cons');
      b.innerHTML = '<i class="fv-ic">⚖️</i><span>Pros/Cons</span>';
      b.addEventListener('click', () => { if (typeof EXT.insert === 'function') EXT.insert('proscons'); });
      (anchor ? anchor.after(b) : tools.append(b));
    }
    const stage = root.querySelector('.fm-stage');
    if (stage && !root.querySelector('#fvAddSticky')) {
      const f = document.createElement('button'); f.type = 'button'; f.id = 'fvAddSticky'; f.className = 'fv-fab'; f.setAttribute('aria-label', 'Add a sticky note');
      f.innerHTML = '<b>＋</b><span>Sticky</span>';
      f.addEventListener('click', addSticky);
      root.append(f);
    }
  }
  let cascade = 0;
  function addSticky() {
    const fm = FM(); if (!fm || !fm.isOpen()) return null;
    const vb = fm.viewBox(); cascade = (cascade + 1) % 6;
    const W = 220, H = 170;
    fm.pushUndo();
    const n = fm.addNote({ x: Math.round(vb.x + vb.w / 2 - W / 2 + cascade * 26), y: Math.round(vb.y + vb.h / 2 - H / 2 + cascade * 26), w: W, h: H });
    if (fm.ST && fm.ST.tool !== 'pen') fm.setTool('pen');
    fm.select(n.id); fm.scheduleSave();
    try { if (typeof actionToast === 'function') actionToast('🟨 Sticky added — write on it with Apple Pencil', 'Undo', () => fm.undo(), 3500); } catch (_) {}
    return n;
  }
  /* selection bar: sticky → 📷 Photo · 📄 PDF · 🔗 Link · Delete;  sticky with a file → Open · Delete;  Pros / Cons → Delete */
  EXT.selActions = function (kind, t) {
    const del = { k: 'del', label: 'Delete', cls: 'danger' };
    if (kind === 'frame') return isPros(t) ? [{ k: 'fvdelframe', label: 'Delete', cls: 'danger' }] : [];
    if (isMediaN(t)) return [{ k: 'open', label: t.kind === 'pdf' ? 'Open PDF' : t.kind === 'link' ? 'Open link' : t.kind === 'text' ? 'Open source' : t.kind === 'clip' ? 'Open source' : 'View photo' }, del];
    return [{ k: 'fvatt:photo', label: '📷 Photo' }, { k: 'fvatt:pdf', label: '📄 PDF' }, { k: 'fvatt:link', label: '🔗 Link' }, del];
  };
  const _selAction = EXT.selAction;
  EXT.selAction = function (k, t, kind) {
    if (/^fvatt:/.test(k)) { EXT.attachTo = { id: t.id, at: Date.now() }; if (typeof EXT.insert === 'function') EXT.insert(k.slice(6)); return true; }
    if (k === 'fvdelframe') {
      const fm = FM(), M = fm.model(); fm.pushUndo(); M.frames = M.frames.filter(f => f !== t); fm.ST.sel = null; fm.paintAll(); fm.scheduleSave();
      try { actionToast('Pros / Cons deleted', 'Undo', () => fm.undo(), 5000); } catch (_) {}
      return true;
    }
    if (kind === 'frame') return true;                               // no Make note / Open note any more
    if (k === 'todo' || k === 'remind' || k === 'saveimg' || k === 'addnote' || k === 'copytext') return true;
    return _selAction ? _selAction.apply(this, arguments) : false;
  };
  { const host = document.getElementById('ibHost');
    if (host) new MutationObserver(() => { if ($q('#ibHost .fm-root')) { simplifyNow(); trimChrome(); } }).observe(host, { childList: true }); }
  if (typeof qbOpen === 'function') { const _q = qbOpen; qbOpen = function () { const r = _q.apply(this, arguments); try { setTimeout(() => { simplifyNow(); trimChrome(); }, 0); } catch (_) {} return r; }; }

  /* boot: convert the stored board once (nothing deleted) */
  const whenReady = f => { if (window.__ready) return f(); const t = setInterval(() => { if (window.__ready) { clearInterval(t); f(); } }, 50); setTimeout(() => clearInterval(t), 20000); };
  whenReady(() => { simplifyNow(); trimChrome(); });

  window.V21fv = { version: VERSION, blockTouch, pencilOnly, setPencilOnly, stats, resizeClip, reflow, ensureBase, simplify, simplifyNow, addSticky, trimChrome };
})();

/* ======================= v21fv cleanup: 12 approved removals / merges =======================
   Features are hidden or moved, never deleted with data: existing stickers, section numbers and
   reminders stay exactly where they are and keep working; merged settings keep their values. */
(function () {
  'use strict';
  const $1 = (s, r = document) => r.querySelector(s);
  const CL = { applied: [] };
  const GONE = 'fv-gone';
  const hide = el => { if (el && !el.classList.contains(GONE)) { el.classList.add(GONE); el.setAttribute('aria-hidden', 'true'); } };

  /* 1 · 3 · 5 · 11 — ⋯ menu: no Idea Board (top bar has it), no Back up (⚙︎ Settings has it),
     no Lined/Grid/Blank (＋ Insert → Page… has it), no Today (🔔 panel → Today) */
  const MORE_DROP = /^(Idea Board|Today|Back up to Files \/ iCloud|Back up all notes)$/;
  if (typeof moreItems === 'function') {
    const _mi = moreItems;
    moreItems = function () {
      const r = _mi.apply(this, arguments);
      return (Array.isArray(r) ? r : []).map(sec => (sec && Array.isArray(sec.rows))
        ? Object.assign({}, sec, { rows: sec.rows.filter(it => !(it && (it.seg || MORE_DROP.test(it.l || '')))) }) : sec)
        .filter(sec => !(sec && Array.isArray(sec.rows) && !sec.rows.length));
    };
    CL.applied.push('more');
  }

  /* 1 · 2 · 6 · 9 · 10 · 12 — Settings */
  if (typeof settingsSections === 'function') {
    const _ss = settingsSections;
    settingsSections = function () {
      const secs = _ss.apply(this, arguments) || [], out = [];
      let boardLock = null;
      for (const sec0 of secs) {
        if (!sec0) continue;
        let sec = sec0, rows = (sec.rows || []).slice();
        const lab = r => (r && r.label) || '';
        if (sec.id === 'writing') rows = rows.filter(r => !/Draw with finger/.test(lab(r)));                  // 6: toolbar ☝️ Finger is the one switch
        if (sec.id === 'recording') rows = rows.filter(r => !/^📁 Recordings/.test(lab(r)));                  // 2: ⋯ → 📁 Recordings
        if (sec.id === 'storage') rows = rows.filter(r => !/Keep my notes on this device/.test(lab(r)));      // 12: asked automatically
        if (sec.id === 'quotes' || /^Idea Board$/.test(sec.h || '')) {                                       // 1 + 10
          boardLock = rows.find(r => /Lock the Idea Board|Idea Board lock|Unlock the Idea Board/i.test(lab(r))) || null;
          continue;
        }
        if (sec.id === 'ai') {                                                                               // 9: only "Connect" until connected
          const connected = rows[0] && !/Not connected/i.test(rows[0].sub || '');
          if (!connected) {
            const count = r => { const m = /\((\d+)/.exec(lab(r)); return m ? +m[1] : 0; };
            rows = rows.filter((r, i) => i === 0 || count(r) > 0);                                          // anything already saved stays reachable
            sec = Object.assign({}, sec, { note: 'Optional. Lasso ink, then ✨ Ask Grok works offline in a basic mode. Connect Grok for smarter answers — its other settings appear once it is connected.' });
          }
        }
        out.push(Object.assign({}, sec, { rows }));
      }
      if (boardLock) {
        const lk = out.find(s => s.id === 'lock');
        if (lk) lk.rows = lk.rows.concat([boardLock]);
        else out.push({ id: 'lock', h: 'Privacy & code lock', rows: [boardLock] });
      }
      return out;
    };
    CL.applied.push('settings');
  }

  /* 4 · 7 · 8 — ＋ Insert: no "1. Number", no ⋯ More (Sticker · Reminder); Page… no longer repeats Quote / To-Do */
  function slimInsert() {
    const m = $1('#insertMenu'); if (!m) return false;
    ['#insMore', '.ins-item[data-tool="section"]', '#stickerBtn', '#remindNoteBtn'].forEach(s => m.querySelectorAll(s).forEach(hide));
    const sm = m.querySelector('#insPage small'); if (sm) sm.textContent = 'Lined, grid, blank, meeting… and this note’s paper';
    const ip = m.querySelector('#insPage'); if (ip) ip.title = 'Add a page, or change this note’s paper (lined, grid, blank)';
    const ib = $1('#insertBtn'); if (ib) ib.title = 'Insert a task, quote sheet, daily to-do, photo, page or PDF';
    return true;
  }
  function slimLasso() { const b = document.getElementById('lassoSection'); if (b) hide(b); }          // 8: lasso "1. Number" too
  function dropNumberTool() { try { if (S.tool === 'section' && typeof selectTool === 'function') selectTool('pen'); } catch (_) {} }

  /* 4 · 5 — Add page picker: paper switch for this note; Quote sheet / Daily To-Do stay one tap in ＋ Insert */
  let pickOn = false, pickObs = null;
  function patchPicker() {
    const el = document.getElementById('ffPicker'); if (!el || el.hidden || !pickOn) return;
    el.querySelectorAll('[data-k="qsheet"], [data-k="todo"]').forEach(b => hide(b.parentElement && b.parentElement.querySelector('[data-k]') === b && b.parentElement.children.length <= 2 ? b.parentElement : b));
    if (el.querySelector('.fv-paper')) return;
    const n = curNote(); if (!n) return;
    const cur = n.paper || 'lined', box = document.createElement('div');
    box.className = 'fv-paper';
    box.innerHTML = '<span>This note’s paper</span><div class="mm-seg fv-paper-seg" role="group" aria-label="Paper">' +
      [['lined', 'Lined'], ['grid', 'Grid'], ['blank', 'Blank']].map(([k, l]) => '<button type="button" data-fvpaper="' + k + '" class="' + (cur === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>';
    box.addEventListener('click', ev => {
      const b = ev.target.closest('[data-fvpaper]'); ev.stopPropagation(); if (!b) return;
      setPaper(b.dataset.fvpaper);
      box.querySelectorAll('[data-fvpaper]').forEach(x => x.classList.toggle('on', x === b));
    });
    const h = el.querySelector('h2'); if (h) h.after(box); else el.firstElementChild && el.firstElementChild.prepend(box);
  }
  function setPaper(k) {                                                                            // same effect as the old ⋯ Lined / Grid / Blank
    const n = curNote(); if (!n || !/^(lined|grid|blank)$/.test(k)) return;
    n.paper = k; saveNote(n);
    for (let i = 0; i < pageEls.length; i++) try { renderPageInk(i); } catch (_) {}
  }
  if (typeof addPage === 'function') {
    const _ap = addPage;
    addPage = function (kind) {
      const picking = typeof kind !== 'string';
      if (picking) {
        pickOn = true;
        if (!pickObs) pickObs = new MutationObserver(() => patchPicker());
        pickObs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
        setTimeout(patchPicker, 0);
      }
      const r = _ap.apply(this, arguments);
      if (picking) Promise.resolve(r).catch(() => {}).then(() => { pickOn = false; pickObs && pickObs.disconnect(); });
      return r;
    };
    CL.applied.push('addPage');
  }

  /* 7 · 11 — 🔔 panel is the one place for Today and reminders */
  function bellPanel() {
    const seg = document.getElementById('filterSeg'); if (!seg || document.getElementById('fvRemindNote')) return;
    const b = document.createElement('button'); b.type = 'button'; b.id = 'fvRemindNote'; b.className = 'btn small fv-remind';
    b.textContent = '⏰ Remind me about this note';
    b.addEventListener('click', () => { const r = document.getElementById('remindNoteBtn'); if (r && curNote()) r.click(); });
    seg.after(b);
  }
  if (typeof renderSidebar === 'function') {
    const _rs = renderSidebar;
    renderSidebar = function () { const r = _rs.apply(this, arguments); document.querySelectorAll('#todayRow').forEach(hide); return r; };
  }

  function apply() { slimInsert(); slimLasso(); dropNumberTool(); bellPanel(); document.querySelectorAll('#todayRow').forEach(hide); }
  apply();
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#insertBtn')) slimInsert(); }, true);
  const t = setInterval(apply, 500); setTimeout(() => clearInterval(t), 8000);
  if (window.V21fv) Object.assign(window.V21fv, { cleanup: CL, setPaper, slimInsert });
})();
