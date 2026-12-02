/* v21ft — calculator without history · Forward unfinished To-Do items · 📥 All Notes
   1. Calculator: the earlier-calculations list is hidden (CSS, v21ft.css). `st.history` keeps being stored, nothing is deleted.
   2. To-Do pages get ➜ Forward unfinished (+ ▾ picker, press-and-hold a checkbox for one item). Copies the item's handwriting to the next
      day's To-Do (made with the app's own naming when missing), marks the source row "forwarded", ONE Undo for both pages.
   3. 📥 All Notes: one pinned document. Lasso → 📥 All Notes copies the ink as a dated clip with a link back; a month heading appears
      whenever clips cross into a new month. Ink is moved as-is — no OCR.
   Untouched: the v21fs ink pipeline (no pointer / render code here), IndexedDB records are never deleted, resin-data / sales-leads. */
(() => {
  const VERSION = 'v21ft';
  const ENTRY = { v: VERSION, d: 'Dec 2026', items: [
    'Calculator: your earlier calculations no longer show under the keys — just the current entry and result (they are still stored).',
    'To-Do pages: ➜ Forward unfinished copies every unchecked item, with its handwriting, to tomorrow’s To-Do (made for you if it is not there yet). ▾ picks a different To-Do. Press and hold a checkbox to forward just that item. One Undo.',
    'New 📥 All Notes at the top of the notebook list: lasso any handwriting → 📥 All Notes adds it as a dated clip with a link back to the page. A month heading (like “December 2026”) appears whenever the clips move into a new month.'] };
  const FN = () => window.V21fn;
  try { const fn = FN(); if (fn && fn.CHANGELOG && !fn.CHANGELOG.some(c => c.v === VERSION)) fn.CHANGELOG.unshift(ENTRY); } catch (_) {}
  window.V21ft = window.V21ft || {};
  window.V21ft.version = VERSION;

  const AN_ID = 'allnotes', AN_NB = '__allnotes';
  const $q = (s, r) => (r || document).querySelector(s);
  const E = () => window.V21ee;
  const pad = n => String(n).padStart(2, '0');
  const dayKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const monthKey = at => { const d = new Date(at); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
  const monthLabel = at => new Date(at).toLocaleDateString([], { month: 'long', year: 'numeric' });
  const dayShort = d => d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  const sealed = n => !n || (typeof isSealed === 'function' && isSealed(n));
  const isTodoPage = p => !!(p && p.todo);
  const isTodoNote = n => !!n && !n.system && n.id !== AN_ID && Array.isArray(n.pages) && n.pages.some(isTodoPage);
  const dark = () => { try { return typeof isDark === 'function' ? !!isDark() : false; } catch (_) { return false; } };
  const tick = ms => new Promise(r => setTimeout(r, ms));

  /* ========================= 2. Forward unfinished ========================= */
  function noteDate(n) { const d = n.todoDate ? new Date(n.todoDate + 'T12:00:00') : new Date(n.createdAt || Date.now()); d.setHours(12, 0, 0, 0); return d; }
  function nextDayInfo(src) {
    const d = noteDate(src); d.setDate(d.getDate() + 1);
    const t0 = new Date(); t0.setHours(12, 0, 0, 0); if (d < t0) d.setTime(t0.getTime());      // never forward into the past
    const key = dayKey(d);
    const hit = S.notes.filter(n => n !== src && isTodoNote(n) && dayKey(noteDate(n)) === key).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0] || null;
    const title = hit ? hit.title : window.V21fc.defaultNoteTitle('todo', d);
    const tmr = new Date(t0); tmr.setDate(tmr.getDate() + 1);
    const word = key === dayKey(t0) ? 'Today' : key === dayKey(tmr) ? 'Tomorrow' : dayShort(d);
    return { date: d, key, note: hit, title, word };
  }
  function entriesOf(pg) {
    const D = E().TD, t = pg.todo, L = E().tdLayout(t), out = [];
    L.priRows.forEach((R, i) => out.push({ kind: 'pri', i, item: t.pri[i], R }));
    L.rows.forEach((R, i) => out.push({ kind: 'row', i, item: t.rows[i], R }));
    out.forEach(e => { e.band = { x: D.X, y: e.R.y, w: D.W, h: D.ROW }; });
    return out;
  }
  const cen = s => { const b = s.bb || bbox(s.points); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
  const inBand = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  function inkIn(pg, band) {
    return { strokes: (pg.strokes || []).filter(s => s.points && s.points.length && inBand(band, ...cen(s))),
      texts: (pg.texts || []).filter(t => inBand(band, t.x + 4, t.y + 10)) };
  }
  const hasInk = k => k.strokes.length + k.texts.length > 0;
  const eligible = (pg, e) => !!e.item && !e.item.done && !e.item.fwd && hasInk(inkIn(pg, e.band));
  function unfinished(pg, onlyId) { return entriesOf(pg).filter(e => (!onlyId || e.item.id === onlyId) && eligible(pg, e)); }

  async function createTodoNoteFor(date, fromNote) {
    const nb = fromNote.notebookId;
    const r = createNote(nb, 'todo'); if (r && r.then) await r;
    const n = curNote(); if (!n || n === fromNote) return null;
    n.title = window.V21fc.defaultNoteTitle('todo', date); n.todoDate = dayKey(date);
    try { const inp = $q('#noteTitle'); if (inp) inp.value = n.title; } catch (_) {}
    saveNote(n, true);
    return n;
  }
  function freeEntry(tpg, kind) {
    return entriesOf(tpg).find(e => e.kind === kind && !e.item.done && !e.item.fwd && !hasInk(inkIn(tpg, e.band)));
  }
  function shiftBelow(tpg, y0, dy) {
    for (const s of tpg.strokes) if (cen(s)[1] > y0) { s.points = s.points.map(p => { const q = p.slice(); q[1] = +(q[1] + dy).toFixed(1); return q; }); s.bb = bbox(s.points); }
    for (const t of tpg.texts) if (t.y + 10 > y0) t.y += dy;
  }
  function cloneInto(tpg, ink, dy) {
    for (const s of ink.strokes) { const c = JSON.parse(JSON.stringify(s)); c.id = uid('s'); c.points = c.points.map(p => { const q = p.slice(); q[1] = +(q[1] + dy).toFixed(1); return q; }); c.bb = bbox(c.points); tpg.strokes.push(c); }
    for (const t of ink.texts) { const c = JSON.parse(JSON.stringify(t)); c.id = uid('x'); c.y = +(c.y + dy).toFixed(1); tpg.texts.push(c); }
  }
  function placeOne(tpg, spg, se) {
    const t = tpg.todo; let ent = freeEntry(tpg, se.kind === 'pri' ? 'pri' : 'row') || (se.kind === 'pri' ? freeEntry(tpg, 'row') : null);
    if (!ent) {                                                                                   // no empty row left: add one, page permitting
      const y0 = E().tdLayout(t).rowsBottom; t.rows.push({ id: uid('tr'), done: false });
      if (E().tdLayout(t).bottom > PAGE_H - 24) { t.rows.pop(); return false; }
      shiftBelow(tpg, y0 - 1, E().TD.ROW); ent = entriesOf(tpg).filter(e => e.kind === 'row').pop();
    }
    cloneInto(tpg, inkIn(spg, se.band), ent.R.y - se.R.y);
    return true;
  }
  /* The one entry point: copy → mark → one undo step spanning both pages. */
  async function forward(pi, opts = {}) {
    const src = curNote(), spg = src && src.pages[pi];
    if (!spg || !isTodoPage(spg)) return { count: 0, reason: 'not-todo' };
    if (sealed(src)) return { count: 0, reason: 'sealed' };
    const items = unfinished(spg, opts.only);
    if (!items.length) { toast(opts.only ? 'That item is empty, done or already forwarded' : 'Nothing to forward — every item is checked, empty or already forwarded', 2400); return { count: 0, reason: 'none' }; }
    let T = null, created = false;
    const info = nextDayInfo(src);
    if (opts.target && opts.target !== 'next') T = S.notes.find(n => n.id === opts.target) || null;
    else T = info.note;
    if (T && sealed(T)) { toast('🔒 Unlock that To-Do first'); return { count: 0, reason: 'sealed' }; }
    const srcId = src.id, scroll = PAGES.scrollTop;
    if (!T) { T = await createTodoNoteFor(info.date, src); created = true; if (!T) return { count: 0, reason: 'create' }; if (S.cur !== srcId) { openNote(srcId); await tick(30); PAGES.scrollTop = scroll; } }
    let tpg = T.pages.find(p => isTodoPage(p) && !p.qsheet);
    if (!tpg) { toast('That note has no To-Do page'); return { count: 0, reason: 'no-page' }; }
    if (S.cur !== srcId) { openNote(srcId); await tick(30); }
    pushHistoryMulti([T.id]);
    const mark = { to: T.id, title: T.title, at: Date.now() }; let done = 0, left = 0;
    for (const se of items) { if (placeOne(tpg, spg, se)) { se.item.fwd = mark; done++; } else left++; }
    if (!done) { try { S.undo.pop(); updateUndo(); } catch (_) {} toast('That To-Do page is full', 2400); return { count: 0, reason: 'full' }; }
    saveNote(src, true); saveNote(T, true);
    ensureAlive(pi); renderOverlay(pi);
    const msg = '➜ Forwarded ' + done + (done === 1 ? ' item' : ' items') + ' to “' + T.title + '”' + (created ? ' (new page)' : '') + (left ? ' · ' + left + ' did not fit' : '');
    actionToast(msg, 'Undo', () => { try { $q('#undoBtn').click(); } catch (_) {} }, 7000);
    return { count: done, left, noteId: T.id, created, title: T.title };
  }
  /* small picker: tomorrow first (preselected), other To-Do docs newest first */
  function pickTarget(src, heading) {
    return new Promise(resolve => {
      const info = nextDayInfo(src), wrap = modalWrap('ftPickWrap');
      const others = S.notes.filter(n => n !== src && isTodoNote(n) && n !== info.note && !sealed(n)).sort((a, b) => noteDate(b) - noteDate(a) || (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 14);
      const opts = [{ value: 'next', t: info.word + ' · ' + info.title, sub: info.note ? 'Already on your list' : 'Will be created for you' }]
        .concat(others.map(n => ({ value: n.id, t: n.title, sub: dayShort(noteDate(n)) })));
      let sel = 'next';
      wrap.innerHTML = '<div class="sheet pick-sheet ft-pick"><h3></h3><div class="pick-list"></div><div class="sheet-actions"><button class="btn" data-x="0">Cancel</button><button class="btn primary" data-x="1">➜ Forward</button></div></div>';
      $q('h3', wrap).textContent = heading;
      const list = $q('.pick-list', wrap);
      opts.forEach(o => { const b = document.createElement('button'); b.className = 'pick-item' + (o.value === sel ? ' sel' : ''); b.dataset.v = o.value; b.innerHTML = '<span></span><small></small>'; b.firstChild.textContent = o.t; b.lastChild.textContent = o.sub; list.append(b); });
      const close = v => { wrap.hidden = true; resolve(v); };
      wrap.onclick = e => {
        const it = e.target.closest('.pick-item'), x = e.target.closest('[data-x]');
        if (it) { sel = it.dataset.v; list.querySelectorAll('.pick-item').forEach(b => b.classList.toggle('sel', b === it)); return; }
        if (x) return close(x.dataset.x === '1' ? sel : null);
        if (e.target === wrap) close(null);
      };
      wrap.hidden = false;
    });
  }
  async function forwardChoose(pi, only) {
    const src = curNote(), spg = src && src.pages[pi]; if (!spg) return;
    const items = unfinished(spg, only);
    if (!items.length) return forward(pi, { only });
    const v = await pickTarget(src, only ? 'Forward this item to…' : 'Forward ' + items.length + (items.length === 1 ? ' unfinished item' : ' unfinished items') + ' to…');
    if (v) return forward(pi, { only, target: v });
  }
  function itemMenu(pi, itemId) {
    const src = curNote(), spg = src && src.pages[pi]; if (!spg) return;
    const e = entriesOf(spg).find(x => x.item.id === itemId); if (!e) return;
    if (e.item.fwd) return chipMenu(pi, itemId);
    if (!eligible(spg, e)) return toast(e.item.done ? 'That item is already done' : 'Write the item first, then hold the box to forward it', 2200);
    const info = nextDayInfo(src);
    actionSheet('Forward this item', [
      { label: '➜ ' + info.word + ' · ' + info.title, sub: info.note ? 'Add to that page' : 'Creates that page for you', fn: () => forward(pi, { only: itemId }) },
      { label: '📋 Another To-Do…', fn: () => forwardChoose(pi, itemId) }]);
  }
  function chipMenu(pi, itemId) {
    const src = curNote(), spg = src && src.pages[pi]; if (!spg) return;
    const e = entriesOf(spg).find(x => x.item.id === itemId); if (!e || !e.item.fwd) return;
    const f = e.item.fwd, tgt = S.notes.find(n => n.id === f.to);
    actionSheet('Forwarded', [
      ...(tgt ? [{ label: 'Open “' + tgt.title + '”', fn: () => openNote(tgt.id) }] : []),
      { label: '↺ Clear the forwarded mark', sub: 'Keeps the copy on the other page', fn: () => { pushHistory(); delete e.item.fwd; saveNote(src, true); renderOverlay(pi); } }]);
  }

  function addTodoUI(pi) {
    const rec = pageEls[pi], note = curNote(); if (!rec || !rec.ov) return;
    rec.ov.querySelectorAll('.ft-ui, .ft-wash').forEach(x => x.remove());
    const pg = note && note.pages[pi]; if (!pg || !isTodoPage(pg) || pg.qsheet || sealed(note)) return;
    const s = S.scale, mk = (cls, txt, x, y, extra) => { const b = document.createElement('button'); b.className = 'ft-ui ' + cls; b.type = 'button'; b.textContent = txt; b.style.left = x * s + 'px'; b.style.top = y * s + 'px'; if (extra) Object.assign(b.style, extra); rec.ov.append(b); return b; };
    const open = unfinished(pg).length;
    const f = mk('ft-fwd' + (open ? '' : ' idle'), '➜ Forward unfinished' + (open ? ' · ' + open : ''), 296, 40);
    f.dataset.act = 'fwd'; f.setAttribute('aria-label', 'Forward unfinished items to tomorrow');
    const p = mk('ft-fwdpick' + (open ? '' : ' idle'), '▾', 296, 40); p.dataset.act = 'pick'; p.setAttribute('aria-label', 'Choose which To-Do to forward to');
    requestAnimationFrame(() => { p.style.left = (f.offsetLeft + f.offsetWidth - 1) + 'px'; });
    for (const e of entriesOf(pg)) if (e.item.fwd) {
      const w = document.createElement('div'); w.className = 'ft-wash'; Object.assign(w.style, { left: (e.band.x + 56) * s + 'px', top: (e.band.y + 2) * s + 'px', width: (e.band.w - 56) * s + 'px', height: (e.band.h - 4) * s + 'px' }); rec.ov.append(w);
      const tgt = S.notes.find(n => n.id === e.item.fwd.to), d = tgt ? noteDate(tgt) : new Date(e.item.fwd.at);
      const c = mk('ft-chip', '➜ ' + d.toLocaleDateString([], { month: 'short', day: 'numeric' }), e.band.x + e.band.w - 8, e.band.y + e.band.h / 2); c.dataset.act = 'chip'; c.dataset.id = e.item.id;
    }
  }
  /* controls never become strokes; taps handled here */
  PAGES.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('.ft-ui')) e.stopPropagation(); }, true);
  let swallow = 0;
  PAGES.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.ft-ui'); if (!b) return;
    e.stopPropagation(); e.preventDefault(); if (Date.now() < swallow) return;
    const pg = b.closest('.page'), pi = pg ? pageEls.findIndex(r => r && r.el === pg) : currentPageIndex();
    const act = b.dataset.act;
    if (act === 'fwd') forward(pi); else if (act === 'pick') forwardChoose(pi);
    else if (act === 'chip') chipMenu(pi, b.dataset.id);
    else if (act === 'link') openClipSource(b.dataset.clip);
  }, true);
  /* press-and-hold a checkbox = forward just that item */
  { let hold = null;
    const cancel = () => { if (hold) { clearTimeout(hold.t); hold = null; } };
    PAGES.addEventListener('pointerdown', e => {
      const c = e.target.closest && e.target.closest('.td-check'); if (!c || e.button) return;
      const pg = c.closest('.page'), pi = pg ? pageEls.findIndex(r => r && r.el === pg) : -1; if (pi < 0) return;
      hold = { x: e.clientX, y: e.clientY, t: setTimeout(() => { hold = null; swallow = Date.now() + 700; c.dataset.ftHeld = '1'; itemMenu(pi, c.dataset.id || c.getAttribute('data-id')); }, 520) };
    }, true);
    PAGES.addEventListener('pointermove', e => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) cancel(); }, true);
    PAGES.addEventListener('pointerup', cancel, true); PAGES.addEventListener('pointercancel', cancel, true);
    PAGES.addEventListener('click', e => { const c = e.target.closest && e.target.closest('.td-check'); if (c && Date.now() < swallow) { e.stopPropagation(); e.preventDefault(); } }, true);
  }

  /* ========================= 3. 📥 All Notes ========================= */
  function allNotes() { return S.notes.find(n => n.id === AN_ID) || null; }
  function ensureAllNotes() {
    let n = allNotes(); if (n) return n;
    n = makeNote(AN_NB, '📥 All Notes'); n.id = AN_ID; n.system = 'allnotes'; n.order = 0; n.paper = 'blank';
    Object.assign(n.pages[0], { clips: [], months: [], anHead: true });
    S.notes.push(n); saveNote(n, true); return n;
  }
  const AN = { X: 60, W: 880, HEAD: 110, TOPM: 40, MONTH: 64, CARDHEAD: 58, GAP: 16, BOTTOM: PAGE_H - 40 };
  function lastClip(an) { for (let i = an.pages.length - 1; i >= 0; i--) { const c = (an.pages[i].clips || []).slice(-1)[0]; if (c) return c; } return null; }
  function inkBox(d) {
    let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity; const add = (x0, y0, x1, y1) => { a = Math.min(a, x0); b = Math.min(b, y0); c = Math.max(c, x1); e = Math.max(e, y1); };
    for (const s of d.strokes) { const q = s.bb || bbox(s.points); const w = (s.width || 2) / 2; add(q[0] - w, q[1] - w, q[2] + w, q[3] + w); }
    for (const t of d.texts) { const sz = t.size || 24; add(t.x, t.y, t.x + (t.w || Math.min(520, Math.max(60, (t.text || '').length * sz * 0.55))), t.y + sz * 1.4); }
    for (const im of d.images) add(im.x, im.y, im.x + im.w, im.y + im.h);
    return isFinite(a) ? [a, b, c, e] : null;
  }
  /* append one dated clip. data = copied ink {strokes,texts,images}; src = {note,page,title,pageNo,bb} */
  function appendClip(an, data, src, at) {
    const bb = inkBox(data); if (!bb) return null;
    const w = bb[2] - bb[0], h = bb[3] - bb[1], maxH = AN.BOTTOM - AN.TOPM - AN.MONTH - AN.CARDHEAD - 30;
    const sc = Math.min(1, AN.W / Math.max(1, w), maxH / Math.max(1, h)), ih = Math.max(46, h * sc);
    const card = AN.CARDHEAD + ih + 22, prev = lastClip(an), needDiv = !prev || monthKey(prev.at) !== monthKey(at);
    let pg = an.pages[an.pages.length - 1];
    const bottomOf = p => Math.max(p.anHead ? AN.HEAD : AN.TOPM, ...(p.clips || []).map(c => c.y + c.h + AN.GAP), ...(p.months || []).map(m => m.y + AN.MONTH));
    let y = bottomOf(pg);
    if (y + (needDiv ? AN.MONTH : 0) + card > AN.BOTTOM && (pg.clips || []).length) { pg = newPage(); pg.clips = []; pg.months = []; an.pages.push(pg); y = AN.TOPM; }
    pg.clips = pg.clips || []; pg.months = pg.months || [];
    if (needDiv) { pg.months.push({ id: uid('m'), y, label: monthLabel(at), key: monthKey(at) }); y += AN.MONTH; }
    const clip = { id: uid('c'), y, h: card, at, src };
    pg.clips.push(clip);
    const dx = AN.X + 10 - bb[0], dy = y + AN.CARDHEAD + 8 - bb[1], X = v => AN.X + 10 + (v - bb[0]) * sc, Y = v => y + AN.CARDHEAD + 8 + (v - bb[1]) * sc;
    for (const s of data.strokes) { const c = JSON.parse(JSON.stringify(s)); c.id = uid('s'); c.points = c.points.map(p => [+X(p[0]).toFixed(1), +Y(p[1]).toFixed(1), p[2]]); c.width = +((c.width || 2) * Math.max(.6, sc)).toFixed(2); c.bb = bbox(c.points); pg.strokes.push(c); }
    for (const t of data.texts) { const c = JSON.parse(JSON.stringify(t)); c.id = uid('x'); c.x = X(t.x); c.y = Y(t.y); c.size = Math.max(10, (t.size || 24) * sc); pg.texts.push(c); }
    for (const im of data.images) { const c = JSON.parse(JSON.stringify(im)); c.id = uid('i'); c.x = X(im.x); c.y = Y(im.y); c.w = im.w * sc; c.h = im.h * sc; (pg.images = pg.images || []).push(c); }
    return { clip, page: pg, pageIndex: an.pages.indexOf(pg), dx, dy };
  }
  /* Send the lasso selection (or {ids,texts,images}) from the open note. */
  function sendInk(sel, opts = {}) {
    const note = curNote(), pg = note && note.pages[sel.pi];
    if (!pg) return null;
    if (note.id === AN_ID) { toast('That is already in All Notes', 2000); return null; }
    const G = { strokes: sel.ids || [], texts: sel.texts || [], images: sel.images || [], tasks: [], sections: [] };
    const data = groupData(pg, G);
    if (!data.strokes.length && !data.texts.length && !data.images.length) { toast('Select some handwriting first'); return null; }
    const an = ensureAllNotes(); pushHistoryMulti([an.id]);
    const ib = inkBox(data), pad8 = 8;
    const res = appendClip(an, JSON.parse(JSON.stringify(data)), { note: note.id, page: pg.id, title: note.title, pageNo: sel.pi + 1, bb: ib ? [ib[0] - pad8, ib[1] - pad8, ib[2] + pad8, ib[3] + pad8] : null }, opts.at || Date.now());
    if (!res) { try { S.undo.pop(); } catch (_) {} return null; }
    saveNote(an, true);
    if (!opts.quiet) actionToast('📥 Added to All Notes', 'Undo', () => { try { $q('#undoBtn').click(); } catch (_) {} }, 6000);
    return { clip: res.clip, pageIndex: res.pageIndex };
  }
  function openAllNotes(toLast) {
    const an = ensureAllNotes(); if (S.cur !== an.id) openNote(an.id);
    if (typeof isDrawer === 'function' && isDrawer()) setSidebar(false);
    if (toLast) requestAnimationFrame(() => requestAnimationFrame(() => {
      const lc = lastClip(an); if (!lc) return; const pi = an.pages.findIndex(p => (p.clips || []).includes(lc)), r = pageEls[pi];
      if (!r) return; const bottom = r.el.offsetTop + (lc.y + lc.h + 24) * S.scale;
      PAGES.scrollTo({ top: bottom <= PAGES.clientHeight ? 0 : Math.max(0, r.el.offsetTop + (lc.y - 150) * S.scale), behavior: 'auto' });   // a short doc stays at the top
    }));
    return an;
  }
  function openClipSource(clipId) {
    const an = allNotes(); if (!an) return;
    let clip = null; for (const p of an.pages) for (const c of p.clips || []) if (c.id === clipId) clip = c; if (!clip) return;
    const src = S.notes.find(n => n.id === clip.src.note);
    if (!src || sealed(src)) return toast(src ? '🔒 Unlock that note first' : 'The page this came from is no longer there', 2400);
    const pg = src.pages.find(p => p.id === clip.src.page) || src.pages[Math.min(src.pages.length - 1, Math.max(0, (clip.src.pageNo || 1) - 1))];
    if (E() && E().openHit) E().openHit({ note: src, pg, bb: clip.src.bb }); else openNote(src.id);
  }
  /* page drawing: heading, month dividers, clip cards */
  function drawAN(ctx, pg) {
    const dk = dark(), ink = dk ? '#e8e8ee' : '#1c1c22', mute = dk ? '#9a9aa6' : '#6b6b78', card = dk ? 'rgba(255,255,255,.06)' : 'rgba(40,60,120,.045)', edge = dk ? 'rgba(255,255,255,.14)' : 'rgba(40,60,120,.16)', acc = '#4a6cf7';
    const F = '-apple-system, system-ui, "Segoe UI", sans-serif';
    ctx.save(); ctx.textBaseline = 'alphabetic';
    if (pg.anHead) { ctx.fillStyle = ink; ctx.font = '800 40px ' + F; ctx.fillText('📥 All Notes', AN.X, 72); ctx.fillStyle = mute; ctx.font = '500 16px ' + F; ctx.fillText('Everything you send here, newest at the bottom', AN.X + 2, 98); }
    for (const m of pg.months || []) {
      ctx.fillStyle = acc; ctx.font = '800 30px ' + F; ctx.fillText(m.label, AN.X, m.y + 34);
      ctx.fillStyle = acc; ctx.globalAlpha = .55; ctx.fillRect(AN.X, m.y + 44, AN.W, 2.5); ctx.globalAlpha = 1;
    }
    for (const c of pg.clips || []) {
      ctx.fillStyle = card; ctx.strokeStyle = edge; ctx.lineWidth = 1.5; ctx.beginPath(); (ctx.roundRect ? ctx.roundRect(AN.X, c.y, AN.W, c.h, 14) : ctx.rect(AN.X, c.y, AN.W, c.h)); ctx.fill(); ctx.stroke();
      const d = new Date(c.at);
      ctx.fillStyle = ink; ctx.font = '700 17px ' + F; ctx.fillText(d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) + ' · ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), AN.X + 16, c.y + 27);
      ctx.fillStyle = mute; ctx.font = '500 14px ' + F;
      let t = 'from ' + (c.src.title || 'a page') + (c.src.pageNo ? ' · p' + c.src.pageNo : ''); while (t.length > 8 && ctx.measureText(t).width > AN.W - 200) t = t.slice(0, -2);
      ctx.fillText(t, AN.X + 16, c.y + 48);
    }
    ctx.restore();
  }
  function addANUI(pi, note) {
    const rec = pageEls[pi]; if (!rec || !rec.ov) return;
    const pg = note.pages[pi], s = S.scale;
    for (const c of pg.clips || []) {
      const b = document.createElement('button'); b.className = 'ft-ui ft-link'; b.type = 'button'; b.textContent = '↗ Open page'; b.dataset.act = 'link'; b.dataset.clip = c.id;
      b.style.left = (AN.X + AN.W - 12) * s + 'px'; b.style.top = (c.y + 12) * s + 'px'; b.setAttribute('aria-label', 'Open the page this came from'); rec.ov.append(b);
    }
  }
  /* wrap the page overlay + background hooks (additive, no ink-path code) */
  { const _h = window.v7OverlayHook || (typeof v7OverlayHook === 'function' ? v7OverlayHook : null);
    if (_h) { const w = function (pi) { const r = _h.apply(this, arguments); try { const rec = pageEls[pi]; if (rec && rec.ov) { rec.ov.querySelectorAll('.ft-ui, .ft-wash').forEach(x => x.remove()); const n = curNote(); if (n && n.pages[pi]) { if (n.id === AN_ID) addANUI(pi, n); else if (isTodoPage(n.pages[pi])) addTodoUI(pi); } } } catch (_) {} return r; };
      try { v7OverlayHook = w; } catch (_) {} window.v7OverlayHook = w; } }
  { const _d = typeof drawPageBackground === 'function' ? drawPageBackground : null;
    if (_d) { try { drawPageBackground = function (ctx, note, pg) { const r = _d.apply(this, arguments); try { if (pg && (pg.clips || pg.months || pg.anHead)) drawAN(ctx, pg); } catch (_) {} return r; }; } catch (_) {} } }

  /* pinned row at the very top of the notebook list */
  function pinRow() {
    const box = $q('#notebookList'); if (!box || typeof S === 'undefined' || !S.notes) return;
    box.querySelectorAll('#allNotesRow').forEach(x => x.remove());
    const an = allNotes(), n = an ? an.pages.reduce((a, p) => a + (p.clips || []).length, 0) : 0, on = S.cur === AN_ID;
    const r = document.createElement('div'); r.id = 'allNotesRow'; r.className = 'ft-allrow' + (on ? ' active' : ''); r.setAttribute('role', 'button'); r.tabIndex = 0;
    r.innerHTML = '<span class="ft-ic">📥</span><span class="ft-nm">All Notes</span><span class="ft-ct"></span>'; r.querySelector('.ft-ct').textContent = n ? n + (n === 1 ? ' clip' : ' clips') : 'empty';
    box.prepend(r);
  }
  { const _rs = typeof renderSidebar === 'function' ? renderSidebar : null;
    if (_rs) renderSidebar = function () { const r = _rs.apply(this, arguments); try { pinRow(); } catch (_) {} return r; }; }
  { const box = $q('#notebookList');
    if (box) { const go = e => { const r = e.target.closest && e.target.closest('#allNotesRow'); if (!r) return; e.stopPropagation(); e.preventDefault(); openAllNotes(true); };
      box.addEventListener('click', go, true); box.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') go(e); }, true); } }
  /* All Notes can't be moved or deleted from its menu */
  { const _nm = typeof noteMenu === 'function' ? noteMenu : null;
    if (_nm) noteMenu = function (n) { if (n && n.id === AN_ID) return actionSheet('📥 All Notes', [{ label: '✎ Rename', fn: () => { const i = $q('#noteTitle'); if (i) { i.focus(); i.select(); } } }]); return _nm.apply(this, arguments); }; }

  /* lasso: 📥 All Notes */
  function wireLasso() {
    const m = $q('#lassoMenu'); if (!m || $q('#lassoAllNotes')) return;
    const b = document.createElement('button'); b.id = 'lassoAllNotes'; b.innerHTML = '📥 All Notes'; b.title = 'Copy the selected handwriting to the All Notes document'; b.setAttribute('aria-label', 'Send to All Notes');
    const anchor = $q('#lassoSend') || $q('#lassoTask'); if (anchor) anchor.after(b); else m.prepend(b);
    b.addEventListener('click', e => { e.stopPropagation(); const s = selection; if (!s) return; const r = sendInk(s); if (r) { hideLasso(); renderSidebar(); } });
  }
  wireLasso();

  Object.assign(window.V21ft, { forward, forwardChoose, nextDayInfo, unfinished, entriesOf, itemMenu, chipMenu, pickTarget, ensureAllNotes, sendInk, openAllNotes, appendClip, monthLabel, monthKey, openClipSource, AN, AN_ID });
  try { renderSidebar(); } catch (_) {}
})();
