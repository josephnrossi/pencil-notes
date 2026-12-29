/* Pencil Notes v21gf — meeting Notes lines on/off · Quote “Send PDF” removed · simpler template builder.
   1. Meeting template: a small “Lines: On / Off” switch on the right of the “Notes” heading shows or hides the ruled lines in the Notes area.
      Default is On (how it looks today). The choice is saved on the page (pg.bg.notesOff). Only the printed lines change — handwriting, text and
      action items are never touched or moved. The switch answers finger and Apple Pencil; a palm-sized touch (>= 72 px) is ignored.
      The line drawing itself is skipped in v21ep.js (drawMeeting) when pg.bg.notesOff is set.
   2. Quote template: the 📤 Send PDF button on each quote is removed (v21fn.js / v21fn.css). ⋯ → Export as PDF still exports the whole note.
   3. Create Your Own Template builder: the module list shows 8 clear modules first — Header / Title, Date, Lines, Grid, Checklist, Notes box, Table,
      Heading / label. The other 15 modules (overlapping variants such as Two-column lines, Sketch box, Dot grid, Numbered list, Quote-style table…)
      move into a collapsed “More modules” group, so existing templates that use them still open, render and can still add them.
      Tap a module to add it; press and hold, then drag to place or reorder (unchanged, works with Pencil and finger).
   Never deletes IndexedDB data. */
(() => {
  'use strict';
  const VERSION = 'v21gf';
  const PALM_PX = 72;
  const ENTRY = { v: VERSION, d: 'Dec 2026', items: [
    'Meeting template: a Lines On / Off switch next to “Notes” shows or hides the note lines. Your handwriting stays.',
    'Quote template: the 📤 Send PDF button on each quote is removed (⋯ → Export as PDF still works).',
    'Create Your Own Template: a shorter list of clear modules (Header / Title, Date, Lines, Grid, Checklist, Notes box, Table, Heading); the rest are under “More modules”.'
  ] };
  const addEntry = () => { try { const fn = window.V21fn; if (fn && fn.CHANGELOG && !fn.CHANGELOG.some(c => c.v === VERSION)) fn.CHANGELOG.unshift(ENTRY); } catch (_) {} };
  addEntry();

  const css = document.createElement('style'); css.id = 'v21gf-css';
  css.textContent = `
.page .overlay .gf-lines { position: absolute; pointer-events: auto; touch-action: manipulation; display: inline-flex; align-items: center; justify-content: center;
  border: 1px solid #9ba8be; border-radius: 999px; background: var(--panel, #fff); color: var(--text, #263448); font-weight: 650; white-space: nowrap;
  -webkit-tap-highlight-color: transparent; cursor: pointer; user-select: none; -webkit-user-select: none; box-sizing: border-box; }
.page .overlay .gf-lines.off { color: #6b6b7a; border-style: dashed; }
#ffBuilder .gf-more { margin: 8px 4px 4px; }
#ffBuilder .gf-more > summary { cursor: pointer; list-style: none; padding: 9px 10px; border-radius: 10px; background: var(--surface2, #f1f1f5);
  font: 700 12px/1.2 -apple-system, system-ui, sans-serif; letter-spacing: .04em; text-transform: uppercase; color: var(--muted, #6b6b7a); }
#ffBuilder .gf-more > summary::-webkit-details-marker { display: none; }
#ffBuilder .gf-more > summary::before { content: '▸ '; }
#ffBuilder .gf-more[open] > summary::before { content: '▾ '; }
#ffBuilder .gf-more .ff-pal-group { margin-top: 8px; }
`;
  document.head.append(css);

  /* ---------------- 1. Meeting Notes lines toggle ---------------- */
  const isMeetingHead = pg => !!(pg && pg.bg && pg.bg.name === 'meeting' && !pg.bg.actionContinuation);
  const linesOn = pg => !(pg && pg.bg && pg.bg.notesOff);
  function redraw(pi) {
    try { if (typeof bgEpoch !== 'undefined') bgEpoch++; } catch (_) {}
    try { renderPageInk(pi); } catch (_) {}
    try { renderOverlay(pi); } catch (_) {}
  }
  function setLines(pi, on) {
    const n = curNote(); const pg = n && n.pages[pi]; if (!isMeetingHead(pg)) return;
    if (typeof sealed === 'function' && sealed(n)) { try { toast('🔒 Unlock the note first'); } catch (_) {} return; }
    if (linesOn(pg) === on) return;
    try { pushHistory(); } catch (_) {}
    if (on) delete pg.bg.notesOff; else pg.bg.notesOff = true;
    saveNote(n, true);
    redraw(pi);
  }
  function toggleLines(pi) { const n = curNote(); const pg = n && n.pages[pi]; if (pg) setLines(pi, !linesOn(pg)); }

  if (typeof v7OverlayHook === 'function') {
    const _ov = v7OverlayHook;
    v7OverlayHook = function (pi) {
      _ov.apply(this, arguments);
      try {
        const n = curNote(), rec = pageEls[pi], pg = n && n.pages[pi]; if (!rec || !rec.ov) return;
        rec.ov.querySelectorAll('.gf-lines').forEach(b => b.remove());
        if (!isMeetingHead(pg) || (typeof sealed === 'function' && sealed(n))) return;
        const s = S.scale, on = linesOn(pg);
        const b = document.createElement('div');
        b.className = 'gf-lines' + (on ? '' : ' off'); b.dataset.pi = String(pi);
        b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', on ? 'true' : 'false');
        b.setAttribute('aria-label', 'Notes lines ' + (on ? 'on' : 'off') + ' — tap to ' + (on ? 'hide' : 'show') + ' the lines');
        b.title = on ? 'Hide the note lines' : 'Show the note lines';
        b.innerHTML = '<span>Lines: ' + (on ? 'On' : 'Off') + '</span>';
        const w = 132, h = 40;
        Object.assign(b.style, { left: (940 - w) * s + 'px', top: (MEET_NOTES_TOP() - 12 - 30) * s + 'px', width: w * s + 'px', height: h * s + 'px', fontSize: Math.max(11, 16 * s) + 'px' });
        rec.ov.append(b);
      } catch (e) { console.warn('v21gf meeting lines', e); }
    };
  }
  const MEET_NOTES_TOP = () => (typeof MEET !== 'undefined' && MEET.notesTop) || 360;

  // finger + Pencil: act on pointerup (the v21fv “page buttons: Pencil only” rule ignores finger taps on page buttons, so the switch handles its own press)
  const PAGES = document.getElementById('pages');
  if (PAGES) {
    let press = null;
    PAGES.addEventListener('pointerdown', e => {
      const b = e.target.closest && e.target.closest('.gf-lines'); if (!b) { return; }
      e.stopPropagation();
      if (e.pointerType === 'touch' && Math.max(e.width || 0, e.height || 0) >= PALM_PX) { press = null; return; }
      press = { id: e.pointerId, b, x: e.clientX, y: e.clientY };
    }, true);
    PAGES.addEventListener('pointermove', e => { if (press && press.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 14) press = null; }, true);
    PAGES.addEventListener('pointerup', e => {
      const p = press; if (!p || p.id !== e.pointerId) return; press = null;
      e.stopPropagation(); e.preventDefault();
      const pi = +p.b.dataset.pi; toggleLines(pi);
    }, true);
    PAGES.addEventListener('pointercancel', () => { press = null; }, true);
    PAGES.addEventListener('click', e => { if (e.target.closest && e.target.closest('.gf-lines')) { e.stopPropagation(); e.preventDefault(); } }, true);
  }

  /* ---------------- 3. Builder: core modules first, the rest under “More modules” ---------------- */
  const CORE = [
    ['title', 'Header / Title'],
    ['datestrip', 'Date'],
    ['lines', 'Lines'],
    ['grid', 'Grid'],
    ['checklist', 'Checklist'],
    ['blank', 'Notes box'],
    ['table', 'Table'],
    ['heading', 'Heading / label']
  ];
  const CORE_TYPES = new Set(CORE.map(c => c[0]));
  function tidyBuilder() {
    const pal = document.querySelector('#ffBuilder .ff-pal'); if (!pal) return;
    const items = [...pal.querySelectorAll('.ff-pal-item')]; if (!items.length) return;
    const byType = new Map(items.map(it => [it.dataset.type, it]));
    let core = pal.querySelector('.gf-core');
    if (!core) { core = document.createElement('div'); core.className = 'gf-core'; }
    let more = pal.querySelector('details.gf-more');
    const wasOpen = more ? more.open : false;
    if (!more) { more = document.createElement('details'); more.className = 'gf-more'; more.innerHTML = '<summary></summary><div class="gf-more-body"></div>'; }
    more.open = wasOpen;
    const h3 = pal.querySelector('h3');
    const starters = pal.querySelector('.ff-starters');
    (starters || h3 || pal.firstElementChild).after(core);
    core.after(more);
    const body = more.querySelector('.gf-more-body');
    for (const [type, label] of CORE) {
      const it = byType.get(type); if (!it) continue;
      core.append(it);
      const name = it.querySelector('.ff-pal-copy > span'); if (name && name.textContent !== label) name.textContent = label;
    }
    // remaining items, keeping their group labels
    const groups = [...pal.querySelectorAll('.ff-pal-group')];
    const ordered = [...pal.children].filter(c => c.classList.contains('ff-pal-group') || c.classList.contains('ff-pal-item'));
    for (const c of ordered) {
      if (c.classList.contains('ff-pal-item') && CORE_TYPES.has(c.dataset.type)) continue;
      body.append(c);
    }
    // drop group labels that have no items after them
    [...body.querySelectorAll('.ff-pal-group')].forEach(g => { const nx = g.nextElementSibling; if (!nx || !nx.classList.contains('ff-pal-item')) g.remove(); });
    void groups;
    const rest = [...body.querySelectorAll('.ff-pal-item')].length;
    more.querySelector('summary').textContent = 'More modules (' + rest + ')';
    more.hidden = rest === 0;
    const hint = pal.querySelector('p.fine');
    if (hint) { hint.textContent = 'Tap a module (or its ＋) to add it. Press and hold, then drag to place it. Drag modules on the page to reorder them.'; pal.append(hint); }
  }
  const start = () => {
    addEntry();
    const b = document.body; let busy = false;
    if (window.MutationObserver) new MutationObserver(() => { if (busy) return; busy = true; try { tidyBuilder(); } catch (_) {} finally { setTimeout(() => { busy = false; }, 0); } }).observe(b, { childList: true, subtree: true });
    tidyBuilder();
  };
  if (window.__ready) start();
  else { const t0 = Date.now(); const iv = setInterval(() => { if (window.__ready || Date.now() - t0 > 15000) { clearInterval(iv); start(); } }, 80); }
  window.V21gf = { version: VERSION, setLines, toggleLines, linesOn, tidyBuilder, CORE };
})();
