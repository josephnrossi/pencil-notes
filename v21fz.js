/* v21fz — Idea Board clean-up (13 items on top of v21fy).
   - Fingers can use a sticky's pop-up bar (Photo, PDF, Link, Color, Delete).
   - Tapping an arrow selects it and shows Delete (it is no longer deleted by the tap itself).
   - Holding Apple Pencil still on a sticky selects it.
   - After an arrow is drawn, the tool goes back to Pen.
   - One small one-time hint: one finger moves the board, even when the swipe starts on a sticky.
   - Note color is on the sticky's pop-up bar. Redo sits next to Undo. The More tooltip no longer mentions Find notes.
   - Dragging a sticky starts faster (only its area is repainted) and the sharp redraw after a pan / drag waits until idle.
   - Settings: clearer wording for the Pencil-only page buttons switch (same behaviour).
   Nothing stored is deleted. */
(() => {
  'use strict';
  const VERSION = 'v21fz';
  const ENTRY = { v: VERSION, d: 'Dec 2026', items: [
    'Idea Board: fingers can use a sticky’s pop-up bar, which now also has Note color. Tapping an arrow selects it and shows Delete instead of deleting it right away.',
    'Idea Board: hold Apple Pencil still on a sticky to select it. After you draw an arrow, the tool goes back to Pen. Redo is next to Undo.',
    'Idea Board: dragging a sticky starts and ends sooner, and the board sharpens after a pan without a pause. A small hint explains that one finger moves the board.',
    'Settings: clearer wording for “Page buttons: Apple Pencil only” (it works the same).'
  ] };
  try { const fn = window.V21fn; if (fn && fn.CHANGELOG && !fn.CHANGELOG.some(c => c.v === VERSION)) fn.CHANGELOG.unshift(ENTRY); } catch (_) {}

  const FM = () => window.V21fm;
  const $q = s => document.querySelector(s);

  /* ---------- item 4: back to Pen after an arrow ---------- */
  function afterArrow() {
    const fm = FM(); if (!fm) return;
    if (fm.tool() === 'arrow') fm.setTool('pen');
  }

  /* ---------- items 5 + 6: one-time hint ---------- */
  const HINT_KEY = 'fzBoardPanHint';
  let hintEl = null, hintT = 0, seen = false;
  try { seen = localStorage.getItem(HINT_KEY) === '1'; } catch (_) {}
  function hideHint() { if (hintT) { clearTimeout(hintT); hintT = 0; } if (hintEl) { hintEl.classList.remove('show'); } }
  function showHint() {
    if (seen) return;
    const st = FM() && FM().stageEl(); if (!st) return;
    seen = true; try { localStorage.setItem(HINT_KEY, '1'); } catch (_) {}
    if (!hintEl) {
      hintEl = document.createElement('div'); hintEl.className = 'fz-hint'; hintEl.setAttribute('role', 'status');
      hintEl.textContent = '☝️ One finger moves the board — even if the swipe starts on a sticky. Hold a finger or the Pencil on a sticky to move or select it.';
    }
    if (hintEl.parentNode !== st) st.appendChild(hintEl);
    requestAnimationFrame(() => hintEl.classList.add('show'));
    hintT = setTimeout(hideHint, 5200);
  }
  // show once, shortly after the Idea Board is first opened on this iPad
  function watchOpen() {
    const host = document.getElementById('ibHost'); if (!host) return;
    const check = () => { if (!seen && FM() && FM().isOpen() && !host.hidden) setTimeout(showHint, 900); };
    new MutationObserver(check).observe(host, { attributes: true, attributeFilter: ['hidden'], childList: true });
    if (typeof qbOpen === 'function' && !qbOpen._fz) { const _q = qbOpen; qbOpen = function () { const r = _q.apply(this, arguments); try { setTimeout(check, 50); } catch (_) {} return r; }; qbOpen._fz = true; }
    setTimeout(check, 1500);
  }
  // hide the hint as soon as the Pencil writes or a finger touches the board
  window.addEventListener('pointerdown', e => { if (hintEl && hintEl.classList.contains('show') && e.target && e.target.closest && e.target.closest('.fm-stage')) hideHint(); }, true);

  /* ---------- item 11: overview map stays hidden ---------- */
  function hideMap() { document.querySelectorAll('#ibHost .fm-map').forEach(m => m.remove()); }
  { const host = document.getElementById('ibHost'); if (host) new MutationObserver(hideMap).observe(host, { childList: true, subtree: true }); }

  function boot() { watchOpen(); hideMap(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  window.V21fz = { version: VERSION, afterArrow, showHint, hintSeen: () => seen, resetHint: () => { seen = false; try { localStorage.removeItem(HINT_KEY); } catch (_) {} } };
})();
