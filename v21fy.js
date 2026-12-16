/* v21fy — Idea Board: easier to move around, stickies of any size, clear arrowheads.
   - One finger pans the board; a finger swipe no longer does nothing. Finger hold-drag still moves a sticky, the Pencil still writes.
   - A resting palm no longer turns a finger drag into a pinch-zoom.
   - Pan, pinch, sticky drag and resize slide a cached picture instead of repainting the whole board on every move.
   - Stickies have no maximum size, grow to fit their handwriting, title and attachment, and have a bigger corner handle.
   - Every arrow ends in a clear arrowhead.
   Nothing is deleted: growing a sticky only changes its width and height. */
(() => {
  'use strict';
  const VERSION = 'v21fy';
  const ENTRY = { v: VERSION, d: 'Dec 2026', items: [
    'Idea Board: one finger now pans the board, and panning, pinching, dragging and resizing stickies follow your finger smoothly.',
    'Sticky notes can be any size. A sticky grows by itself to fit what you write on it, its title, or the photo, PDF or link inside it. The corner resize handle is bigger.',
    'Every arrow now ends in a clear arrowhead, including arrows on older boards.',
    'Idea Board fixes: the More menu no longer hits an error, and Undo brings back a deleted arrow.'
  ] };
  try { const fn = window.V21fn; if (fn && fn.CHANGELOG && !fn.CHANGELOG.some(c => c.v === VERSION)) fn.CHANGELOG.unshift(ENTRY); } catch (_) {}

  const FM = () => window.V21fm;
  const PAD = 18, STRIP = 44;
  const isMediaSticky = n => !!(n && n.kind && n.kind !== 'note' && n.media);

  function mediaRoom(n) { return { w: Math.max(20, n.w - 16), h: Math.max(20, n.h - 16 - STRIP) }; }
  /* when a photo / PDF / link is put into a sticky, remember how much room it had so later fits do not shrink it */
  function markAttach(n) { if (n && !n.fyMediaRect) { n.fyMediaRect = mediaRoom(n); n.fyFit = 1; } }
  function afterAttach(n) { if (!n) return; n.fyFit = 1; if (!n.fyMediaRect) n.fyMediaRect = mediaRoom(n); if (fitSticky(n)) { FM().paintAll(); FM().scheduleSave(); } }

  /* how big a sticky needs to be to show everything on it (never shrinks) */
  function needed(n) {
    let w = 0, h = 0;
    const fm = FM();
    const y0 = n.title || (n.titleInk && n.titleInk.length) ? 28 : 8;
    const bump = (s, oy) => { const b = fm.strokeBox ? fm.strokeBox(s) : null; if (!b) return; w = Math.max(w, b[2] + PAD); h = Math.max(h, b[3] + oy + PAD); };
    (n.strokes || []).forEach(s => bump(s, isMediaSticky(n) ? 8 : y0));
    (n.titleInk || []).forEach(s => bump(s, 4));
    if (n.title) {
      try { const c = needed._c || (needed._c = document.createElement('canvas').getContext('2d')); c.font = '700 14px -apple-system, system-ui, sans-serif'; w = Math.max(w, c.measureText(n.title).width + 12 + 20); } catch (_) {}
    }
    if (isMediaSticky(n) && n.fvSticky && !n.fyAttFit) {
      // the attachment was drawn scaled into the room the sticky had: keep it at least that big, and a little writing strip below
      const r = n.fyMediaRect || mediaRoom(n);
      w = Math.max(w, r.w + 16);
      h = Math.max(h, r.h + 16 + STRIP);
    }
    return { w: Math.ceil(w), h: Math.ceil(h) };
  }
  function fitSticky(n, force) {
    if (!n || (!force && !n.fyFit)) return false;
    const q = needed(n);
    let changed = false;
    if (q.w > n.w + 0.5) { n.w = q.w; changed = true; }
    if (q.h > n.h + 0.5) { n.h = q.h; changed = true; }
    if (changed) FM().invalidateNote(n.id);
    return changed;
  }
  /* after a stroke on a sticky ends: if the handwriting ran past the sticky's edge, the sticky grows to fit it */
  function growAfterStroke(g) {
    const fm = FM(); if (!fm || !g || !g.stroke || !g.note) return false;
    const n = fm.noteById(g.note.id); if (!n) return false;
    if (isMediaSticky(n) && n.fvSticky && !n.fyMediaRect) n.fyMediaRect = mediaRoom(n);   // an older attachment sticky: remember its room now
    const before = sizeOf(n);
    n.fyFit = 1;
    if (!fitSticky(n)) { if (!before.fyFit) delete n.fyFit; return false; }
    const c = lastCmd(); if (c && c.typ === 'addStroke' && c.noteId === n.id) { c.fySizes = [{ id: n.id, before, after: sizeOf(n) }]; }
    fm.paintAll(); fm.scheduleSave();
    return true;
  }

  /* Undo / Redo: a sticky that grew to fit its content goes back to its earlier size together with the content.
     The size change rides on the same undo step as the stroke / attachment, so one Undo still undoes one action. */
  const sizeOf = n => ({ w: n.w, h: n.h, fyFit: n.fyFit ? 1 : 0, fyAttFit: n.fyAttFit ? 1 : 0, fyMediaRect: n.fyMediaRect ? { w: n.fyMediaRect.w, h: n.fyMediaRect.h } : null });
  function setSize(n, z) {
    if (!n || !z) return;
    n.w = z.w; n.h = z.h;
    if (z.fyFit) n.fyFit = 1; else delete n.fyFit;
    if (z.fyAttFit) n.fyAttFit = 1; else delete n.fyAttFit;
    if (z.fyMediaRect) n.fyMediaRect = { w: z.fyMediaRect.w, h: z.fyMediaRect.h }; else delete n.fyMediaRect;
    FM().invalidateNote(n.id);
  }
  function lastCmd() { const fm = FM(); try { const st = fm.undoStack ? fm.undoStack() : null; return st && st.length ? st[st.length - 1] : null; } catch (_) { return null; } }
  function tagLast(id, before) { const c = lastCmd(); if (c && !c.fySizes) c.fySizes = [{ id, before, after: null }]; return c; }
  function settleLast(c, n) { if (c && c.fySizes && n) c.fySizes[0].after = sizeOf(n); }

  /* Undo / Redo / resize / delete of the attachment: a resized-by-hand sticky is marked so it does not snap back */
  function afterUndoRedo(cmd, dir) {
    const fm = FM(); if (!fm || !cmd) return;
    let touched = false;
    if (cmd.fySizes) {
      cmd.fySizes.forEach(z => { const n = fm.noteById(z.id); if (!n) return; setSize(n, dir === 'undo' ? z.before : (z.after || sizeOf(n))); touched = true; });
    }
    if (cmd.typ === 'snap') {   // a full snapshot restores sizes; re-fit grown stickies to whatever content came back
      (fm.model().notes || []).forEach(n => { if (n.fyFit && fitSticky(n)) touched = true; });
    }
    if (touched) { fm.paintAll(); fm.scheduleSave(); }
  }
  function afterResize(id) {
    const fm = FM(), n = fm && fm.noteById(id); if (!n) return;
    if (isMediaSticky(n) && n.fvSticky) { n.fyMediaRect = mediaRoom(n); n.fyAttFit = 1; }   // the attachment follows a hand resize
  }
  window.V21fy = { version: VERSION, needed, fitSticky, growAfterStroke, markAttach, afterAttach, afterUndoRedo, afterResize, sizeOf };
})();
