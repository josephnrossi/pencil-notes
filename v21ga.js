/* v21ga — Idea Board: one page at a time (no infinite board), fast and steady.
   - Each board is a fixed page the size of the screen. No pan, no pinch-zoom, no auto-fit, nothing keeps re-adjusting.
   - "+ Page" adds a blank page; ‹ › (or the 1 / 2 counter) moves between pages. An empty extra page can be removed.
   - Older boards: everything already on the board becomes Page 1, untouched. If it reached past the screen, Page 1 is
     shown fitted so all of it is still visible. Nothing is moved, resized or deleted.
   - Pages are kept in the same Idea Board record (board.fm = the open page, board.gaPages = the others).
   - Undo / Redo is per page. Touches that iOS never finishes no longer freeze the board (v21fm self-heal).
   Never deletes IndexedDB data. */
(() => {
  'use strict';
  const VERSION = 'v21ga';
  const ENTRY = { v: VERSION, d: 'Dec 2026', items: [
    'Idea Board is now one page at a time instead of an endless board, so it no longer keeps re-adjusting and stays quick.',
    'Tap “+ Page” for a fresh blank page and use ‹ › to move between pages. An empty extra page can be removed.',
    'Everything on your existing board is kept on Page 1.',
    'Fixed: the board could freeze or start zooming by itself after a swipe from the edge of the screen or switching apps.'
  ] };
  try { const fn = window.V21fn; if (fn && fn.CHANGELOG && !fn.CHANGELOG.some(c => c.v === VERSION)) fn.CHANGELOG.unshift(ENTRY); } catch (_) {}

  const EXT = window.V21fmExt || (window.V21fmExt = {});
  EXT.paged = true;
  const FM = () => window.V21fm;
  const MIN_W = 600, MIN_H = 700, PAD = 24;
  const stats = window.__gaPageStats || (window.__gaPageStats = { switches: 0, lastSwitchMs: 0, adds: 0, removes: 0 });
  const undoByPage = new Map();
  const ideaN = () => (typeof ideaNote === 'function' ? ideaNote() : ((window.S && S.notes) || []).find(n => n && n.id === 'ideaboard'));
  const ideaPg = () => { const n = ideaN(); return n && n.pages && n.pages[0] ? n.pages[0] : null; };
  const pid = () => 'pg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const isEmpty = fm => !fm || (!(fm.notes || []).length && !(fm.arrows || []).length && !(fm.frames || []).length && !(fm.strokes || []).length);

  function stageSize() {
    const st = FM() && FM().stageEl();
    const w = st && st.clientWidth, h = st && st.clientHeight;
    return { w: Math.max(MIN_W, Math.round(w || 820)), h: Math.max(MIN_H, Math.round(h || 1060)) };
  }
  // content box of a page model (world units), or null when empty
  function contentBox(fm) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const bump = (x, y, w, h) => { if (!isFinite(x) || !isFinite(y)) return; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + (w || 0)); y1 = Math.max(y1, y + (h || 0)); };
    (fm.notes || []).forEach(n => bump(n.x, n.y, n.w, n.h));
    (fm.frames || []).forEach(f => bump(f.x, f.y - 26, f.w, f.h + 26));
    const sb = FM().strokeBox;
    (fm.strokes || []).forEach(s => { try { const b = sb(s); if (b && (b[2] > b[0] || b[3] > b[1])) bump(b[0], b[1], b[2] - b[0], b[3] - b[1]); } catch (_) {} });
    return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  /* The page rectangle. A new page = the screen. An older board keeps every item where it is: the page simply
     reaches far enough to hold all of it (shown fitted, so nothing is out of reach). Computed once, then fixed. */
  function pageRectFor(fm, size) {
    const r = { x: 0, y: 0, w: size.w, h: size.h };
    const b = contentBox(fm);
    if (!b) return r;
    const x0 = Math.min(r.x, b.x - PAD), y0 = Math.min(r.y, b.y - PAD);
    const x1 = Math.max(r.x + r.w, b.x + b.w + PAD), y1 = Math.max(r.y + r.h, b.y + b.h + PAD);
    let w = x1 - x0, h = y1 - y0;
    // keep the screen's shape so the fitted page fills the screen
    const ar = size.w / size.h;
    if (w / h > ar) h = w / ar; else w = h * ar;
    return { x: Math.floor(x0), y: Math.floor(y0), w: Math.ceil(w), h: Math.ceil(h), fitted: (w > size.w + 1 || h > size.h + 1) ? 1 : undefined };
  }

  /* make sure the board record has pages; never removes anything */
  function ensurePages() {
    const pg = ideaPg(); if (!pg || !FM()) return null;
    const fm = FM().migrate(pg);   // v21fm migration (non-destructive) — fm is the open page
    const b = pg.board;
    let changed = false;
    if (!b.gaSize) { b.gaSize = stageSize(); changed = true; }
    if (!Array.isArray(b.gaPages) || !b.gaPages.length) { b.gaPages = [null]; b.gaIndex = 0; changed = true; }
    // exactly one empty slot marks where the open page sits
    let slots = b.gaPages.map((p, i) => (p ? -1 : i)).filter(i => i >= 0);
    if (!slots.length) { const at = Math.max(0, Math.min(b.gaPages.length, b.gaIndex | 0)); b.gaPages.splice(at, 0, null); changed = true; }
    else if (slots.length > 1) { const keep = slots.includes(b.gaIndex) ? b.gaIndex : slots[0]; b.gaPages = b.gaPages.filter((p, i) => p || i === keep); changed = true; }
    const idx = b.gaPages.indexOf(null);
    if (b.gaIndex !== idx) { b.gaIndex = idx; changed = true; }
    // a board with a single, still-empty page takes the current screen size (nothing on it can move)
    if (b.gaPages.length === 1 && isEmpty(fm) && fm.gaPage && !fm.gaPage.fitted) {
      const z = stageSize();
      if (z.w !== b.gaSize.w || z.h !== b.gaSize.h || fm.gaPage.w !== z.w || fm.gaPage.h !== z.h) { b.gaSize = z; fm.gaPage = { x: 0, y: 0, w: z.w, h: z.h }; changed = true; }
    }
    if (!fm.gaId) { fm.gaId = pid(); changed = true; }
    if (!fm.gaPage) { fm.gaPage = pageRectFor(fm, b.gaSize); changed = true; }
    if (changed) { try { FM().scheduleSave(); } catch (_) {} }
    return b;
  }

  function count() { const pg = ideaPg(); return pg && pg.board && pg.board.gaPages ? pg.board.gaPages.length : 1; }
  function index() { const pg = ideaPg(); return pg && pg.board && pg.board.gaPages ? pg.board.gaIndex : 0; }

  function busy() { const fm = FM(); return !fm || fm.strokeActive() || (fm.NAV && fm.NAV.drag); }
  function afterSwap(b) {
    const fm = FM(), M = b.fm;
    if (!M.gaId) M.gaId = pid();
    if (!M.gaPage) M.gaPage = pageRectFor(M, b.gaSize || stageSize());
    if (typeof fm.setUndoState === 'function') fm.setUndoState(undoByPage.get(M.gaId) || { stack: [], redo: [] });
    fm.ST.sel = null; fm.ST.lasso = null;
    const hs = document.getElementById('ibHost'); if (hs) hs.querySelectorAll('.fm-sel-bar, .fm-resize').forEach(x => { x.hidden = true; });
    if (typeof fm.resetPageCaches === 'function') fm.resetPageCaches();
    if (typeof fm.applyPageView === 'function') fm.applyPageView();
    if (typeof fm.flushPaint === 'function') fm.flushPaint(); else if (typeof fm.paintAll === 'function') fm.paintAll();
    fm.scheduleSave();
    renderBar();
  }
  function go(i) {
    const b = ensurePages(); if (!b) return false;
    if (i < 0 || i >= b.gaPages.length || i === b.gaIndex) return false;
    const fm = FM();
    if ((busy() || (fm.ST.g || fm.ST.ptrs.size)) && typeof fm.healPointers === 'function') fm.healPointers('page');
    const t0 = performance.now();
    if (typeof fm.undoState === 'function') undoByPage.set(b.fm.gaId, fm.undoState());
    b.gaPages[b.gaIndex] = b.fm;
    b.fm = b.gaPages[i];
    b.gaPages[i] = null;
    b.gaIndex = i;
    afterSwap(b);
    stats.switches++; stats.lastSwitchMs = +(performance.now() - t0).toFixed(1);
    return true;
  }
  function addPage() {
    const b = ensurePages(); if (!b) return false;
    const size = b.gaSize || stageSize();
    const page = { v: 1, notes: [], arrows: [], frames: [], strokes: [], gaId: pid(), gaPage: { x: 0, y: 0, w: size.w, h: size.h }, gaAt: Date.now() };
    b.gaPages.push(page);
    stats.adds++;
    go(b.gaPages.length - 1);
    try { if (typeof toast === 'function') toast('Page ' + (b.gaIndex + 1) + ' added', 1400); } catch (_) {}
    return true;
  }
  // only a page with nothing on it can be removed (no data can be lost)
  function removeEmptyPage() {
    const b = ensurePages(); if (!b || b.gaPages.length < 2 || !isEmpty(b.fm)) return false;
    if (busy()) return false;
    const fm = FM(), gone = b.fm, at = b.gaIndex, next = Math.max(0, at - 1);
    b.gaPages.splice(at, 1);           // the open page's slot (it is empty)
    b.fm = b.gaPages[next]; b.gaPages[next] = null; b.gaIndex = next;
    undoByPage.delete(gone.gaId);
    stats.removes++;
    afterSwap(b);
    try { if (typeof toast === 'function') toast('Empty page removed', 1400); } catch (_) {}
    return true;
  }

  /* ---------- page bar ---------- */
  let lastDown = { palm: false, t: 0 }, lastAct = 0, palmAt = 0;
  function ensureBar() {
    const root = document.querySelector('#ibHost .fm-root'); if (!root) return null;
    let bar = root.querySelector('.ga-pagebar');
    if (bar) return bar;
    bar = document.createElement('div');
    bar.className = 'ga-pagebar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Pages');
    bar.innerHTML = '<button type="button" class="ga-prev" aria-label="Previous page">‹</button>' +
      '<span class="ga-count" aria-live="polite">1 / 1</span>' +
      '<button type="button" class="ga-next" aria-label="Next page">›</button>' +
      '<button type="button" class="ga-add" aria-label="Add a blank page"><b>＋</b> Page</button>' +
      '<button type="button" class="ga-del" aria-label="Remove this empty page" hidden>Remove</button>';
    // v21gb: iPad fingers report 40–60 px contacts, so the v21ga "palm" test (>= 40 px) swallowed every finger tap.
    // Finger and Pencil both press these buttons; only a really broad contact (resting palm, >= 72 px) is ignored.
    // The button acts on pointerup (iPad Safari can drop the click after a touch), the click is only a fallback.
    const act = btn => {
      if (!btn || btn.disabled || btn.hidden) return;
      if (Date.now() - lastAct < 350) return;   // a double tap does not add two pages
      lastAct = Date.now();
      try {
        if (btn.classList.contains('ga-prev')) go(index() - 1);
        else if (btn.classList.contains('ga-next')) go(index() + 1);
        else if (btn.classList.contains('ga-add')) addPage();
        else if (btn.classList.contains('ga-del')) removeEmptyPage();
      } catch (err) { console.warn('v21gb page bar', err); try { if (typeof toast === 'function') toast('Could not change page — reopen the app to finish updating', 2600); } catch (_) {} }
      renderBar();
    };
    bar.addEventListener('pointerdown', e => {
      const btn = e.target.closest('button');
      lastDown = { palm: e.pointerType === 'touch' && Math.max(e.width || 0, e.height || 0) >= 72, t: Date.now(), id: e.pointerId, btn, x: e.clientX, y: e.clientY };
      if (lastDown.palm) palmAt = Date.now();
      e.stopPropagation();
    });
    bar.addEventListener('pointerup', e => {
      e.stopPropagation();
      const d = lastDown; lastDown = { palm: false, t: 0 };
      if (!d.btn || d.id !== e.pointerId || d.palm) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 24) return;   // slid off: not a tap
      act(d.btn);
    });
    bar.addEventListener('pointercancel', () => { lastDown = { palm: false, t: 0 }; });
    bar.addEventListener('click', e => {
      const btn = e.target.closest('button'); if (!btn) return;
      e.preventDefault(); e.stopPropagation();
      if (Date.now() - palmAt < 1000) return;   // the click that follows a resting palm
      act(btn);   // keyboard / pointer-less click; a pointerup that already acted is caught by the 350 ms guard
    });
    root.append(bar);
    return bar;
  }
  function renderBar() {
    const bar = ensureBar(); if (!bar) return;
    const pg = ideaPg(), b = pg && pg.board;
    const n = b && b.gaPages ? b.gaPages.length : 1, i = b && b.gaPages ? b.gaIndex : 0;
    bar.querySelector('.ga-count').textContent = (i + 1) + ' / ' + n;
    const prev = bar.querySelector('.ga-prev'), next = bar.querySelector('.ga-next');
    prev.hidden = next.hidden = false;   // v21gb: always shown so "+ Page" never jumps sideways under the finger
    prev.disabled = i <= 0; next.disabled = i >= n - 1;
    bar.querySelector('.ga-del').hidden = !(n > 1 && b && isEmpty(b.fm));
  }
  let barT = 0;
  const renderSoon = () => { if (barT) return; barT = setTimeout(() => { barT = 0; if (FM() && FM().isOpen()) renderBar(); }, 60); };
  window.addEventListener('pointerup', renderSoon, true);
  window.addEventListener('click', renderSoon, true);

  /* v21fm calls this each time the board opens (after its DOM exists, before it paints) */
  EXT.beforeOpen = function () { ensurePages(); FM().applyPageView(); renderBar(); };

  /* a sticky that grows to fit its writing stops at the page edge */
  function wrapFy() {
    const fy = window.V21fy; if (!fy || fy._ga) return;
    const clampAfter = (orig, pick) => function () {
      const r = orig.apply(this, arguments);
      try { const n = pick.apply(null, arguments); if (n && FM().clampNote(n)) { FM().invalidateNote(n.id); FM().paintAll(); FM().scheduleSave(); } } catch (_) {}
      return r;
    };
    if (typeof fy.growAfterStroke === 'function') fy.growAfterStroke = clampAfter(fy.growAfterStroke, g => g && g.note && FM().noteById(g.note.id));
    if (typeof fy.afterAttach === 'function') fy.afterAttach = clampAfter(fy.afterAttach, n => n);
    fy._ga = true;
  }

  function boot() {
    wrapFy();
    try { if (FM() && FM().isOpen()) FM().open(); } catch (err) { console.warn('v21ga boot', err); }
  }
  if (window.__ready && window.V21fm) boot();
  else { const t0 = Date.now(); const iv = setInterval(() => { if ((window.__ready && window.V21fm) || Date.now() - t0 > 12000) { clearInterval(iv); boot(); } }, 50); }

  window.V21ga = { version: VERSION, go, next: () => go(index() + 1), prev: () => go(index() - 1), addPage, removeEmptyPage, count, index, ensurePages, renderBar, pageRectFor, contentBox, stats };
})();
