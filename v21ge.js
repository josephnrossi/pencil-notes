/* Pencil Notes v21ge — Daily To-Do: the printed DATE label and line at the top right of the page are removed.
   The drawing itself is removed in paint() in v21fu.js. It is part of the page background, so existing To-Do pages lose the printed
   date line too; nothing stored on a page changes, and any handwriting or text already written on that line stays exactly where it is.
   Left as they were: the note title in the top bar (e.g. “Daily To-Do — Dec 21, 2026”) and the optional Date field on custom templates.
   Never deletes IndexedDB data. */
(() => {
  'use strict';
  const VERSION = 'v21ge';
  const ENTRY = { v: VERSION, d: 'Dec 2026', items: [
    'Daily To-Do: the DATE line at the top right of the template is removed.'
  ] };
  const add = () => { try { const fn = window.V21fn; if (fn && fn.CHANGELOG && !fn.CHANGELOG.some(c => c.v === VERSION)) fn.CHANGELOG.unshift(ENTRY); } catch (_) {} };
  add();
  if (!window.__ready) { const t0 = Date.now(); const iv = setInterval(() => { if (window.__ready || Date.now() - t0 > 15000) { clearInterval(iv); add(); } }, 100); }
  window.V21ge = { version: VERSION };
})();
