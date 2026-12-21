/* Pencil Notes v21gd — multi-page notes: jump to the first or last page in one tap.
   Extends the v21fr page pill ("2 / 5") in the top bar into one small group:  [ ⇤ First | 2 / 5 | Last ⇥ ]
   - The pill in the middle still opens the page-jump strip, as before.
   - ⇤ First jumps to page 1, Last ⇥ jumps to the last page of the current note (uses the same jump as the page strip).
   - First is hidden while you are on page 1, Last while you are on the last page (their space is kept, so nothing shifts).
   - The whole group is hidden on single-page notes.
   - Finger and Apple Pencil taps both work; a palm-sized touch (>= 72 px, the v21gb palm threshold) is ignored.
   Never deletes IndexedDB data. */
(() => {
  'use strict';
  const VERSION = 'v21gd';
  const PALM_PX = 72;
  const ENTRY = { v: VERSION, d: 'Dec 2026', items: [
    'Multi-page notes: jump to the first or last page in one tap — ⇤ First and Last ⇥ sit beside the page pill in the top bar.'
  ] };
  const addEntry = () => { try { const fn = window.V21fn; if (fn && fn.CHANGELOG && !fn.CHANGELOG.some(c => c.v === VERSION)) fn.CHANGELOG.unshift(ENTRY); } catch (_) {} };
  addEntry();

  const css = document.createElement('style'); css.id = 'v21gd-css';
  css.textContent = `
#gdPageNav { display: inline-flex; align-items: stretch; flex: 0 0 auto; margin: 0 4px; border: 1px solid var(--line, #e5e5ea);
  border-radius: 11px; background: var(--surface2, #f3f3f6); overflow: hidden; }
#gdPageNav[hidden] { display: none !important; }
#gdPageNav #frPagePill { margin: 0; border: 0; border-radius: 0; background: transparent; min-height: 36px; }
#gdPageNav #frPagePill[aria-expanded="true"] { background: var(--accent, #4f46e5); color: #fff; }
.gd-jump { flex: 0 0 auto; min-width: 40px; min-height: 36px; padding: 0 9px; border: 0; background: transparent; color: var(--accent, #4f46e5);
  font: 700 13px/1 -apple-system, system-ui, sans-serif; white-space: nowrap; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
.gd-jump.gd-first { border-right: 1px solid var(--line, #e5e5ea); }
.gd-jump.gd-last { border-left: 1px solid var(--line, #e5e5ea); }
.gd-jump:active { background: rgba(79,70,229,.14); }
.gd-jump.gd-off { visibility: hidden; pointer-events: none; }
@media (max-width: 600px) { .gd-jump { padding: 0 7px; min-width: 34px; } .gd-jump .gd-word { display: none; } }
`;
  document.head.append(css);

  const note = () => (typeof curNote === 'function' ? curNote() : null);
  const curPage = () => { try { if (window.V21eq && V21eq.visiblePage) return V21eq.visiblePage(); } catch (_) {} return 0; };

  function ensure() {
    const pill = document.getElementById('frPagePill'); if (!pill) return null;
    let nav = document.getElementById('gdPageNav');
    if (!nav) {
      nav = document.createElement('div'); nav.id = 'gdPageNav'; nav.setAttribute('role', 'group'); nav.setAttribute('aria-label', 'Pages'); nav.hidden = true;
      const mk = (cls, label, aria) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'gd-jump ' + cls; b.innerHTML = label; b.setAttribute('aria-label', aria); b.title = aria; return b; };
      nav.append(mk('gd-first', '⇤ <span class="gd-word">First</span>', 'Jump to first page'), mk('gd-last', '<span class="gd-word">Last</span> ⇥', 'Jump to last page'));
      bind(nav);
    }
    if (pill.parentNode !== nav) { pill.parentNode.insertBefore(nav, pill); nav.insertBefore(pill, nav.querySelector('.gd-last')); }
    return nav;
  }

  function update() {
    const nav = ensure(); if (!nav) return;
    const pill = document.getElementById('frPagePill');
    const n = note(), total = n && n.pages ? n.pages.length : 0;
    const show = !!n && total >= 2 && pill && !pill.hidden;
    nav.hidden = !show;
    if (!show) return;
    const cur = Math.max(0, Math.min(total - 1, curPage()));
    const f = nav.querySelector('.gd-first'), l = nav.querySelector('.gd-last');
    f.classList.toggle('gd-off', cur <= 0); f.setAttribute('aria-hidden', cur <= 0 ? 'true' : 'false'); f.tabIndex = cur <= 0 ? -1 : 0;
    l.classList.toggle('gd-off', cur >= total - 1); l.setAttribute('aria-hidden', cur >= total - 1 ? 'true' : 'false'); l.tabIndex = cur >= total - 1 ? -1 : 0;
  }

  function jump(where) {
    const n = note(); if (!n || !n.pages || n.pages.length < 2) return;
    const pi = where === 'first' ? 0 : n.pages.length - 1;
    try { const w = document.getElementById('frPageJump'); if (w) w.hidden = true; } catch (_) {}
    try {
      if (window.V21eq && V21eq.jumpTo) V21eq.jumpTo(pi);
      else if (typeof scrollToPage === 'function') scrollToPage(pi);
    } catch (_) {}
    try { if (window.V21fr && V21fr.updatePagePill) V21fr.updatePagePill(); } catch (_) {}
    update();
    requestAnimationFrame(update);
  }

  function bind(nav) {
    if (nav._gd) return; nav._gd = true;
    const btnOf = t => t && t.closest ? t.closest('.gd-jump') : null;
    let press = null, handledAt = -1e9, palmAt = -1e9;
    nav.addEventListener('pointerdown', e => {
      const b = btnOf(e.target); if (!b) return;
      if (e.pointerType === 'touch' && Math.max(e.width || 0, e.height || 0) >= PALM_PX) { press = null; palmAt = performance.now(); e.preventDefault(); return; }
      press = { id: e.pointerId, b, x: e.clientX, y: e.clientY };
    }, true);
    nav.addEventListener('pointerup', e => {
      const p = press; press = null;
      if (!p || p.id !== e.pointerId) return;
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 14) return;       // a drag, not a tap
      if (btnOf(e.target) !== p.b || p.b.classList.contains('gd-off')) return;
      handledAt = performance.now();
      e.preventDefault();
      jump(p.b.classList.contains('gd-first') ? 'first' : 'last');
    }, true);
    nav.addEventListener('pointercancel', () => { press = null; }, true);
    nav.addEventListener('click', e => {
      const b = btnOf(e.target); if (!b) return;
      e.preventDefault(); e.stopPropagation();
      if (performance.now() - handledAt < 700) return;
      if (performance.now() - palmAt < 1200) return;                       // the click that follows a palm touch                     // already handled on pointerup
      jump(b.classList.contains('gd-first') ? 'first' : 'last');
    }, true);
    nav.addEventListener('keydown', e => {
      const b = btnOf(e.target); if (!b || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault(); jump(b.classList.contains('gd-first') ? 'first' : 'last');
    });
  }

  // keep in sync: the pill text is updated by v21fr on scroll / rebuild / open
  const pages = document.getElementById('pages');
  if (pages) pages.addEventListener('scroll', () => update(), { passive: true });
  const hook = name => {
    if (typeof window[name] !== 'function' || window[name]._gd) return;
    const _f = window[name];
    window[name] = function () { const r = _f.apply(this, arguments); try { update(); } catch (_) {} return r; };
    window[name]._gd = true;
  };
  const start = () => {
    addEntry();
    hook('buildPages'); hook('openNote');
    const pill = document.getElementById('frPagePill');
    if (pill && window.MutationObserver) new MutationObserver(() => update()).observe(pill, { attributes: true, attributeFilter: ['hidden'], childList: true, characterData: true, subtree: true });
    // v21fr mounts the pill lazily; watch the top bar until it appears
    const tb = document.getElementById('topbar');
    if (tb && window.MutationObserver) new MutationObserver(() => { if (!document.getElementById('gdPageNav') || !document.getElementById('gdPageNav').contains(document.getElementById('frPagePill'))) update(); }).observe(tb, { childList: true, subtree: true });
    update();
  };
  if (window.__ready) start();
  else { const t0 = Date.now(); const iv = setInterval(() => { if (window.__ready || Date.now() - t0 > 15000) { clearInterval(iv); start(); } }, 80); }
  window.addEventListener('resize', () => update());
  window.V21gd = { version: VERSION, update, jump };
})();
