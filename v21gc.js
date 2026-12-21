/* Pencil Notes v21gc — calculator results show at most 9 decimal places.
   - Keypad Calculator (top-bar 🧮 and the Calculator block on a page): results, the expression line when a result is
     reused, ± / % / ⌫ after "=", Copy and the stored history now show at most 9 decimals, rounded (1 ÷ 3 = 0.333333333,
     10 ÷ 7 = 1.428571429). Trailing zeros are dropped (0.5 stays 0.5, 74.26 stays 74.26), never "-0", and large / tiny
     numbers no longer show as "1.000000e+12" / "1e-10".
   - A result that is reused (an operator, ± or % right after "=") continues from the value on screen, so what you see
     is what continues.
   - The Board mode (Area / Sheets / Price) already shows at most 2 decimals and is unchanged.
   The formatting itself lives in fmtNum() in v21fh.js. Never deletes IndexedDB data. */
(() => {
  'use strict';
  const VERSION = 'v21gc';
  const ENTRY = { v: VERSION, d: 'Dec 2026', items: [
    'Calculator: results now show at most 9 decimal places (1 ÷ 3 = 0.333333333), rounded, with no trailing zeros.'
  ] };
  try { const fn = window.V21fn; if (fn && fn.CHANGELOG && !fn.CHANGELOG.some(c => c.v === VERSION)) fn.CHANGELOG.unshift(ENTRY); } catch (_) {}
  window.V21gc = { version: VERSION };
})();
