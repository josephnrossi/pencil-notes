/* v21fw — completed To-Do rows get a clearly green line (v21fw.css). No data changes. */
(() => {
  'use strict';
  const VERSION = 'v21fw';
  const ENTRY = { v: VERSION, d: 'Dec 2026', items: [
    'Daily To-Do: the line across a completed item is now clearly green, the same green as the ticked checkbox, in both light and dark themes. Your handwriting keeps its own colour.'
  ] };
  try { const fn = window.V21fn; if (fn && fn.CHANGELOG && !fn.CHANGELOG.some(c => c.v === VERSION)) fn.CHANGELOG.unshift(ENTRY); } catch (_) {}
  window.V21fw = { version: VERSION };
})();
