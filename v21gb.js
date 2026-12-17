/* v21gb — Idea Board fixes for iPad (finger + Apple Pencil).
   - "+ Page" / ‹ › / Remove answer a normal finger tap again (v21ga treated any iPad fingertip >= 40 px as a palm) and
     act on pointerup, with click only as a fallback. The arrows stay in place so "+ Page" never jumps under the finger.
   - Stickies move again: a finger drag on a sticky moves it straight away (no hold needed on a page), the iPad
     capture hand-over no longer cancels the drag, and only a really broad contact (>= 72 px) counts as a palm.
   - If an update arrives half-loaded (old board engine with the new page bar), the app reloads once to finish it.
   Never deletes IndexedDB data. */
(() => {
  'use strict';
  const VERSION = 'v21gb';
  const ENTRY = { v: VERSION, d: 'Dec 2026', items: [
    'Fixed: “+ Page” and the ‹ › page arrows work with a finger tap again (and with Apple Pencil).',
    'Fixed: stickies move again — just drag one with your finger, no long press needed.',
    'Fixed: a resting palm no longer interrupts Apple Pencil writing on the Idea Board.'
  ] };
  try { const fn = window.V21fn; if (fn && fn.CHANGELOG && !fn.CHANGELOG.some(c => c.v === VERSION)) fn.CHANGELOG.unshift(ENTRY); } catch (_) {}
  // half-applied update guard: the paged board needs the v21ga/v21gb engine in v21fm.js
  function check() {
    const fm = window.V21fm; if (!fm) return;
    if (typeof fm.applyPageView === 'function' && typeof fm.setUndoState === 'function') return;
    let done = false; try { done = sessionStorage.getItem('gbReload') === '1'; sessionStorage.setItem('gbReload', '1'); } catch (_) { done = true; }
    if (done) return;
    try { if (typeof toast === 'function') toast('Finishing the update…', 1500); } catch (_) {}
    setTimeout(() => location.reload(), 1200);
  }
  if (window.__ready && window.V21fm) check();
  else { const t0 = Date.now(); const iv = setInterval(() => { if ((window.__ready && window.V21fm) || Date.now() - t0 > 12000) { clearInterval(iv); check(); } }, 100); }
  window.V21gb = { version: VERSION };
})();
