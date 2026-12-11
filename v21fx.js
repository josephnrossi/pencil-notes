/* v21fx — calculators answer every press.
   Calculators: the floating 🧮 Calculator (top bar) and the Calculator block on custom-template pages.
   What was wrong:
   1. Calculator block on a page: the page overlay lets taps pass through (pointer-events: none) and the block never turned
      them back on, so every tap landed on the ink canvas underneath — no key ever responded, and the Pencil wrote on top of it.
   2. Finger taps were dropped whenever another finger was already touching the screen (a resting palm, or a second finger
      typing fast): click is only sent when the last finger lifts, and it goes to the wrong place.
   3. The rounded corners of each key were not part of the key, and the 6–8px gaps between keys were dead, so taps near a
      key's corner or edge did nothing.
   4. The invisible 44px resize grip in the bottom-right corner covered about a third of the "=" key.
   5. v21fv "page buttons: Pencil only" ignored finger taps on the page Calculator block's keys.
   Now every key acts on pointerdown, per pointer (finger, Pencil or mouse), so the key under the touch point is the one
   pressed, presses register while a palm rests, and fast repeats all count. Gaps and corners belong to the nearest key.
   The grip is a small corner that no longer covers "=". Calculator keys accept finger and Pencil. */
(() => {
  'use strict';
  const VERSION = 'v21fx';
  const ENTRY = { v: VERSION, d: 'Dec 2026', items: [
    '🧮 Calculator fixed: every key answers the first press, with a finger or Apple Pencil — including the Calculator block on a page, which did not respond at all.',
    'Finger taps count even while your palm or another finger rests on the screen, fast repeated taps all count, and taps near a key’s edge or corner press the nearest key.',
    'The resize corner no longer covers part of the "=" key. Keys flash when pressed.'
  ] };
  try { const fn = window.V21fn; if (fn && fn.CHANGELOG && !fn.CHANGELOG.some(c => c.v === VERSION)) fn.CHANGELOG.unshift(ENTRY); } catch (_) {}

  const STATS = { press: 0, finger: 0, pen: 0, mouse: 0, gap: 0, palm: 0, secondFinger: 0 };
  const active = new Map();          // pointerId → { btn, root }
  const swallowClick = new WeakMap(); // root → time until which the click that follows a handled press is swallowed

  const visible = el => el && el.getClientRects().length > 0;
  function keyAt(root, x, y) {
    /* the key under the point, else the nearest key of the keypad (gaps, rounded corners, keypad padding) */
    const grid = root.querySelector('.fh-calc-keys'); if (!visible(grid)) return null;
    const g = grid.getBoundingClientRect();
    const pad = 10;
    if (x < g.left - pad || x > g.right + pad || y < g.top - pad || y > g.bottom + pad) return null;
    let best = null, bd = Infinity;
    for (const b of grid.querySelectorAll('button[data-k]')) {
      const r = b.getBoundingClientRect();
      const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      const d = Math.hypot(dx, dy);
      if (d === 0) return { btn: b, gap: false };
      if (d < bd) { bd = d; best = b; }
    }
    return best && bd <= 14 ? { btn: best, gap: true } : null;
  }
  function otherButton(t) {
    /* non-key controls inside the calculator (Copy, S/M/L, close, mode, history, board-math controls) */
    return t && t.closest ? t.closest('.fh-calc button, .fh-calc [role="button"], .fh-calc input, .fh-calc select, .fh-calc label') : null;
  }
  function flash(b) {
    b.classList.add('fx-press'); clearTimeout(b._fxT);
    b._fxT = setTimeout(() => b.classList.remove('fx-press'), 160);
  }
  let firing = null;
  function fire(b) {
    firing = b;
    try { b.click(); } catch (_) {}        // runs the calculator's own click handlers (keys, history, Copy…)
    firing = null;
  }

  window.addEventListener('pointerdown', e => {
    const root = e.target && e.target.closest && e.target.closest('.fh-calc'); if (!root) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('.fh-calc-resize')) return;                 // the corner grip keeps its own drag
    if (e.target.closest('.fh-calc-head') && !otherButton(e.target)) return;   // header drag
    const hit = keyAt(root, e.clientX, e.clientY);
    const btn = hit ? hit.btn : otherButton(e.target);
    if (!btn || btn.matches('input, select, textarea')) return;
    e.stopPropagation();                  // never a page stroke / hold
    active.set(e.pointerId, { btn, root });
    flash(btn);
    STATS.press++; STATS[e.pointerType === 'pen' ? 'pen' : e.pointerType === 'touch' ? 'finger' : 'mouse']++;
    if (hit && hit.gap) STATS.gap++;
    if (e.pointerType === 'touch' && !e.isPrimary) STATS.secondFinger++;
    fire(btn);
    swallowClick.set(root, performance.now() + 1500);
  }, true);

  const end = e => {
    const a = active.get(e.pointerId); if (!a) return;
    active.delete(e.pointerId);
    swallowClick.set(a.root, performance.now() + 700);
  };
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', e => { end(e); }, true);

  /* the click a browser sends after the press (and the stray click some browsers send to the palm's spot when the last
     finger lifts) must not press anything a second time */
  window.addEventListener('click', e => {
    const root = e.target && e.target.closest && e.target.closest('.fh-calc'); if (!root) return;
    if (!e.isTrusted || (firing && (e.target === firing || firing.contains(e.target)))) return;   // our own press, or code calling .click()
    const until = swallowClick.get(root) || 0;
    if (performance.now() > until) return;
    if (!keyAt(root, e.clientX, e.clientY) && !otherButton(e.target)) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (!active.size) swallowClick.set(root, 0);
  }, true);

  window.V21fx = { version: VERSION, stats: STATS, keyAt };
})();
