/* v21fu — Daily To-Do, refined
   1. ONE combined to-do list (no separate Top 3 / Tasks boxes).
   2. A much larger Notes field (14 ruled lines to start, ＋ / － four lines at a time).
   3. No Tomorrow section.
   4. The list and the notes flow onto extra To-Do pages when they grow past one page — the same idea as the Quote template:
      ＋ pushes whatever no longer fits onto the next page (made for you), with its handwriting; － pulls it back.
   5. Old To-Do pages are migrated in place the first time they are opened / loaded:
        · every item (with its handwriting, ticks and “forwarded” marks) becomes a row of the one list, in the old order (empty rows are dropped, 10 rows minimum);
        · the old Notes lines keep their handwriting; the old Tomorrow box is removed and its handwriting is NOT shown — it is kept in the per-note backup;
        · old continuation pages fold into the new flow;
        · a full copy of the old pages is kept on the note (note.fuBackup) and no IndexedDB record is ever deleted.
   Data: pg.todo2 = { v:2, head, rows:[{id,done,doneAt,fwd?}], nl, marks? }.  The old pg.todo / pg.todoCont are never written again, so the older To-Do layers
   (v21ee / v21ff / v21fh / v21fj / v21fl) simply do not see these pages.
   Pencil / eraser / ink pipeline (v21fs): untouched — this file draws the page background and DOM controls only. */
(() => {
  const VERSION = 'v21fu';
  const ENTRY = { v: VERSION, d: 'Dec 2026', items: [
    'Daily To-Do is now ONE combined list — the separate Top 3 and Tasks boxes are merged (old pages are converted for you, handwriting and ticks kept).',
    'A much bigger Notes field, with ＋ to add four more lines. The Tomorrow box is gone; anything you had written there stays saved in a hidden backup of the old page (it is not shown on the new page).',
    'When the list or notes grow past one page, the To-Do continues on the next page automatically (like the Quote sheet). ➜ Forward unfinished, hold-to-forward, All Notes and Undo all work across the pages.'] };
  try { const fn = window.V21fn; if (fn && fn.CHANGELOG && !fn.CHANGELOG.some(c => c.v === VERSION)) fn.CHANGELOG.unshift(ENTRY); } catch (_) {}
  window.V21fu = window.V21fu || {};
  window.V21fu.version = VERSION;

  /* ------------------------------------------------------------------ constants / helpers */
  const K = { X: 40, W: 920, TOP: 104, CTOP: 80, HEAD: 36, ROW: 48, ADD: 36, GAP: 16, NLH: 40, NHEAD: 36, NPAD: 12, BOX: 26, DEF_ROWS: 10, DEF_NOTES: 14, STEP: 4, MINN: 4 };
  /* v21fv: row geometry is stored per To-Do (todo2.g). g:2 = larger writing rows / note lines and more room between the checkbox and the writing.
     Pages made before v21fv keep g:1 so their handwriting stays exactly on its lines. */
  const G1 = { g: 1, ROW: 48, NLH: 40, BOX: 26, WX: 62, DEF_NOTES: 14 }, G2 = { g: 2, ROW: 56, NLH: 44, BOX: 28, WX: 74, DEF_NOTES: 12 };
  const MET = t => (t && t.g === 2 ? G2 : G1);
  const LIMIT = () => PAGE_H - 24;
  const $q = (s, r) => (r || document).querySelector(s);
  const FONTF = () => (typeof FONT === 'string' ? FONT : '-apple-system, system-ui, sans-serif');
  const clone = o => JSON.parse(JSON.stringify(o));
  const sealed = n => { try { return !n || (typeof isSealed === 'function' && isSealed(n)); } catch (_) { return false; } };
  const dark = () => { try { return typeof isDark === 'function' && !!isDark(); } catch (_) { return false; } };
  const newRow = () => ({ id: uid('tr'), done: false });
  const isPage = pg => !!(pg && pg.todo2);
  const sbb = s => (s.bb && s.bb.length ? s.bb : bbox(s.points));
  const scy = s => { const b = sbb(s); return (b[1] + b[3]) / 2; };
  const tcy = t => t.y + 10;
  const hasInk = k => !!(k && (k.strokes.length || k.texts.length));
  function pal() {
    const d = dark();
    return { paper: d ? '#1f1f23' : '#fffdf8', box: d ? 'rgba(255,255,255,.03)' : '#ffffff', block: d ? 'rgba(255,255,255,.015)' : 'rgba(250,249,245,1)', edge: d ? 'rgba(200,200,220,.26)' : 'rgba(60,60,80,.24)',
      rule: d ? 'rgba(200,200,220,.20)' : 'rgba(60,60,80,.20)', gray: d ? 'rgba(200,200,215,.62)' : 'rgba(70,70,90,.6)', ink: d ? '#e6e6ea' : '#1d1d1f', accent: d ? '#8b85ff' : '#4f46e5' };
  }
  const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
  function lab(ctx, c, t, x, y, size = 12) { ctx.fillStyle = c.gray; ctx.font = `700 ${size}px ${FONTF()}`; if ('letterSpacing' in ctx) ctx.letterSpacing = '1.4px'; ctx.fillText(String(t).toUpperCase(), x, y); if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'; }

  /* ------------------------------------------------------------------ model: chains of To-Do pages + layout */
  function chainBounds(n, pi) {
    const P = n.pages; if (!isPage(P[pi])) return null;
    let a = pi; while (a > 0 && !P[a].todo2.head && isPage(P[a - 1])) a--;
    let b = pi; while (b + 1 < P.length && isPage(P[b + 1]) && !P[b + 1].todo2.head) b++;
    return [a, b];
  }
  function layoutOne(pg, f) {
    const t = pg.todo2, M = MET(t), L = { pg, pi: f.pi, M, head: !!t.head, rows: [], list: null, notes: null, lines: [], isLastList: !!f.isLastList, firstNotes: !!f.firstNotes, lastNotes: !!f.lastNotes, rowOff: f.rowOff, lineOff: f.lineOff, marks: [] };
    let y = t.head ? K.TOP : K.CTOP;
    L.date = t.head ? { x: K.X + K.W - 330, y: 26, w: 330, h: 58 } : null;
    if (t.rows.length) {
      const list = { key: 'list', label: 'To-Do', x: K.X, y, w: K.W, h: K.HEAD + t.rows.length * M.ROW + K.ADD };
      L.list = list;
      L.rows = t.rows.map((r, i) => ({ i, gi: f.rowOff + i, id: r.id, item: r, y: list.y + K.HEAD + i * M.ROW, h: M.ROW,
        check: { x: list.x + 22, y: list.y + K.HEAD + i * M.ROW + (M.ROW - M.BOX) / 2 }, write: { x: list.x + M.WX, y: list.y + K.HEAD + i * M.ROW, w: list.w - M.WX - 12, h: M.ROW } }));
      L.add = { x: list.x + 14, y: list.y + K.HEAD + t.rows.length * M.ROW };
      y = list.y + list.h + K.GAP;
    }
    if ((t.nl | 0) > 0) {
      const box = { key: 'notes', label: f.firstNotes ? 'Notes' : 'Notes (continued)', x: K.X, y, w: K.W, h: K.NHEAD + t.nl * M.NLH + K.NPAD };
      L.notes = box;
      for (let j = 0; j < t.nl; j++) L.lines.push({ j, gi: f.lineOff + j, y: box.y + K.NHEAD + j * M.NLH, h: M.NLH });
      y = box.y + box.h;
    }
    L.bottom = y;
    for (const m of f.marks || []) { const ln = L.lines.find(l => l.gi === m.line); if (ln) L.marks.push({ line: m.line, label: m.label, y: ln.y }); }
    return L;
  }
  function layoutChain(n, a, b) {
    const P = n.pages; let rowOff = 0, lineOff = 0, lastList = -1, firstNotes = -1, lastNotes = -1;
    for (let k = a; k <= b; k++) { const t = P[k].todo2; if (t.rows.length) lastList = k; if ((t.nl | 0) > 0) { if (firstNotes < 0) firstNotes = k; lastNotes = k; } }
    const marks = (P[a].todo2.marks) || [], out = [];
    for (let k = a; k <= b; k++) {
      const t = P[k].todo2;
      out.push(layoutOne(P[k], { pi: k, rowOff, lineOff, isLastList: k === lastList, firstNotes: k === firstNotes, lastNotes: k === lastNotes, marks }));
      rowOff += t.rows.length; lineOff += t.nl | 0;
    }
    return out;
  }
  function layoutPage(n, pi) { const cb = chainBounds(n, pi); if (!cb) return null; return layoutChain(n, cb[0], cb[1]).find(L => L.pi === pi) || null; }
  const rowBands = L => L.rows.map((R, i) => ({ id: R.id, y: R.y, y0: i === 0 ? L.list.y : R.y, y1: i === L.rows.length - 1 ? L.list.y + L.list.h : R.y + R.h }));
  const lineBands = L => L.lines.map((ln, j) => ({ gi: ln.gi, y: ln.y, y0: j === 0 ? L.notes.y : ln.y, y1: j === L.lines.length - 1 ? L.notes.y + L.notes.h : ln.y + ln.h }));
  /* all rows of a chain, flat, with their page + band (used by Forward unfinished and the sticky → To-Do helper) */
  function rowEntries(n, pi) {
    const cb = chainBounds(n, pi); if (!cb) return [];
    const out = [];
    for (const L of layoutChain(n, cb[0], cb[1])) for (const R of L.rows) out.push({ pi: L.pi, pg: L.pg, gi: R.gi, item: R.item, R, L, band: { x: 0, y: R.y, w: PAGE_W, h: R.h } });
    return out;
  }
  function inkInBand(pg, band) {
    const y0 = band.y, y1 = band.y + band.h;
    return { strokes: (pg.strokes || []).filter(s => s.points && s.points.length && scy(s) >= y0 && scy(s) < y1), texts: (pg.texts || []).filter(t => tcy(t) >= y0 && tcy(t) < y1) };
  }

  /* ------------------------------------------------------------------ flow engine (rows + notes lines → pages, ink travels with its row / line) */
  function planPages(nRows, nl, M = G1) {
    const out = [], lim = LIMIT(); let ri = 0, li = 0, first = true;
    do {
      let y = first ? K.TOP : K.CTOP; const pl = { r0: ri, r1: ri, nl: 0 };
      if (ri < nRows) {
        const k = Math.min(nRows - ri, Math.max(1, Math.floor((lim - y - K.HEAD - K.ADD) / M.ROW)));
        pl.r1 = ri + k; ri += k; y += K.HEAD + k * M.ROW + K.ADD + K.GAP;
      }
      if (ri >= nRows && li < nl) {
        const lines = Math.floor((lim - y - K.NHEAD - K.NPAD) / M.NLH), empty = pl.r1 === pl.r0;
        if (lines >= K.MINN || (empty && lines >= 1)) { let c = Math.min(lines, nl - li);
          const rest = nl - li - c;
          if (rest > 0 && rest < K.MINN) c = (nl - li) - K.MINN;                                 // never leave a 1–3 line stub on the next page
          if (c >= K.MINN || (empty && c >= 1)) { pl.nl = c; li += c; } }
      }
      out.push(pl); first = false;
    } while (ri < nRows || li < nl);
    return out;
  }
  function takeBand(pg, y0, y1) {
    const ink = { strokes: [], texts: [], pg };
    pg.strokes = (pg.strokes || []).filter(s => { if (s.points && s.points.length && scy(s) >= y0 && scy(s) < y1) { ink.strokes.push(s); return false; } return true; });
    pg.texts = (pg.texts || []).filter(t => { if (tcy(t) >= y0 && tcy(t) < y1) { ink.texts.push(t); return false; } return true; });
    return ink;
  }
  function putInk(pg, ink, dy) {
    for (const s of ink.strokes) { if (dy) { s.points = s.points.map(p => { const q = p.slice(); q[1] = +(q[1] + dy).toFixed(1); return q; }); s.bb = bbox(s.points); } pg.strokes.push(s); }
    for (const t of ink.texts) { if (dy) t.y = +(t.y + dy).toFixed(1); pg.texts.push(t); }
  }
  function snapshot(n, a, b) {
    const rowInk = new Map(), lineInk = new Map();
    for (const L of layoutChain(n, a, b)) {
      for (const B of rowBands(L)) rowInk.set(B.id, Object.assign(takeBand(L.pg, B.y0, B.y1), { y: B.y }));
      for (const B of lineBands(L)) lineInk.set(B.gi, Object.assign(takeBand(L.pg, B.y0, B.y1), { y: B.y }));
    }
    return { rowInk, lineInk };
  }
  const hasContent = pg => !!((pg.strokes || []).length || (pg.texts || []).length || (pg.images || []).length || (pg.tasks || []).length || (pg.sections || []).length || (pg.labels || []).length || pg.bg || pg.qsheet);
  /* lay rows + nl onto pages a.. (existing chain pages are reused, extra pages are made, empty leftovers are dropped) and put the ink back */
  function applyFlow(n, a, b, rows, nl, marks, snap) {
    const P = n.pages, M = MET(P[a] && P[a].todo2), old = P.slice(a, b + 1), plan = planPages(rows.length, nl, M), gx = M === G2 ? { g: 2 } : {};
    plan.forEach((pl, i) => {
      let pg = old[i];
      if (!pg) { pg = newPage(); pg.paper = 'blank'; P.splice(a + i, 0, pg); }
      pg.paper = 'blank';
      pg.todo2 = Object.assign({ v: 2, head: i === 0, rows: rows.slice(pl.r0, pl.r1), nl: pl.nl }, gx);
      if (i === 0 && marks && marks.length) pg.todo2.marks = marks;
    });
    for (let i = plan.length; i < old.length; i++) {
      const pg = old[i];
      if (hasContent(pg)) pg.todo2 = Object.assign({ v: 2, head: false, rows: [], nl: 0 }, gx);                       // never drop a page that still has anything on it
      else { const ix = P.indexOf(pg); if (ix >= 0) P.splice(ix, 1); }
    }
    let b2 = a; while (b2 + 1 < P.length && isPage(P[b2 + 1]) && !P[b2 + 1].todo2.head) b2++;
    const Ls = layoutChain(n, a, b2), placed = new Set();
    for (const L of Ls) {
      for (const R of L.rows) { const k = snap.rowInk.get(R.id); if (k) { putInk(L.pg, k, R.y - k.y); placed.add(k); } }
      for (const ln of L.lines) { const k = snap.lineInk.get(ln.gi); if (k) { putInk(L.pg, k, ln.y - k.y); placed.add(k); } }
    }
    for (const k of [...snap.rowInk.values(), ...snap.lineInk.values()]) {                       // safety net: anything not placed goes back where it came from
      if (placed.has(k) || !hasInk(k)) continue;
      putInk(P.includes(k.pg) ? k.pg : P[a], k, 0);
    }
    return { a, b: b2, pages: plan.length };
  }
  const gather = (n, a, b) => { const rows = []; let nl = 0; for (let k = a; k <= b; k++) { rows.push(...n.pages[k].todo2.rows); nl += n.pages[k].todo2.nl | 0; } return { rows, nl, marks: (n.pages[a].todo2.marks || []).slice() }; };

  /* raw operations (no history, no rendering) — also used by Forward and the sticky helper */
  function addRowsRaw(n, pi, k = 1) {
    const cb = chainBounds(n, pi); if (!cb) return null; const [a, b] = cb, g = gather(n, a, b), snap = snapshot(n, a, b);
    for (let i = 0; i < k; i++) g.rows.push(newRow());
    return applyFlow(n, a, b, g.rows, g.nl, g.marks, snap);
  }
  function removeRowRaw(n, id, dropInk) {
    for (let pi = 0; pi < n.pages.length; pi++) { const pg = n.pages[pi]; if (!isPage(pg) || !pg.todo2.rows.some(r => r.id === id)) continue;
      const [a, b] = chainBounds(n, pi), g = gather(n, a, b); if (g.rows.length <= 1) return null;
      const snap = snapshot(n, a, b); if (dropInk) snap.rowInk.delete(id);
      return applyFlow(n, a, b, g.rows.filter(r => r.id !== id), g.nl, g.marks, snap); }
    return null;
  }
  function setNotesRaw(n, pi, nl, dropTail) {
    const cb = chainBounds(n, pi); if (!cb) return null; const [a, b] = cb, g = gather(n, a, b), snap = snapshot(n, a, b);
    if (dropTail) for (const gi of [...snap.lineInk.keys()]) if (gi >= nl) snap.lineInk.delete(gi);
    return applyFlow(n, a, b, g.rows, nl, g.marks.filter(m => m.line < nl), snap);
  }
  function freshRows() { return Array.from({ length: K.DEF_ROWS }, newRow); }
  function freshPage() { const pg = newPage(); pg.paper = 'blank'; pg.todo2 = { v: 2, g: 2, head: true, rows: freshRows(), nl: G2.DEF_NOTES }; return pg; }   // v21fv: new To-Dos use the larger rows

  /* ------------------------------------------------------------------ user actions (one Undo step each) */
  const toastMsg = (m, ms) => { try { toast(m, ms); } catch (_) {} };
  function guard() { const n = curNote(); if (!n) return null; if (sealed(n)) { toastMsg('🔒 Unlock the note first'); return null; } return n; }
  function refresh(n, a, b, countBefore) {
    try { thumbCache.clear(); } catch (_) {}
    if (n.pages.length !== countBefore) { const st = $q('#pages').scrollTop; buildPages(); $q('#pages').scrollTop = st; return; }
    for (let k = a; k <= b; k++) { try { ensureAlive(k); renderPageInk(k); renderOverlay(k); } catch (_) {} }
  }
  function userOp(n, pi, fn, msg) {
    const cb = chainBounds(n, pi); if (!cb) return null;
    const before = n.pages.length; pushHistory();
    const r = fn(); if (!r) { try { S.undo.pop(); updateUndo(); } catch (_) {} return null; }
    saveNote(n, true); refresh(n, r.a, r.b, before);
    const grew = n.pages.length - before;
    if (msg || grew) actionToast(msg ? msg(grew) : (grew > 0 ? 'Continued on a new page' : 'Pages tidied'), 'Undo', () => restore(S.undo, S.redo), 5200);
    return r;
  }
  function addTask(pi) {
    const n = guard(); if (!n) return false;
    return !!userOp(n, pi, () => addRowsRaw(n, pi, 1), g => (g > 0 ? '＋ Task added — the rest moved to a new page' : null));
  }
  function removeTask(pi, id, force) {
    const n = guard(); if (!n) return false; const pg = n.pages[pi]; if (!isPage(pg)) return false;
    const ent = rowEntries(n, pi).find(e => e.item.id === id); if (!ent) return false;
    if (rowEntries(n, pi).length <= 1) { toastMsg('The list keeps at least one line'); return false; }
    if (!force && hasInk(inkInBand(ent.pg, ent.band))) { actionSheet('This line has handwriting', [{ label: '🗑 Remove the line and its handwriting', danger: true, fn: () => removeTask(pi, id, true) }]); return false; }
    return !!userOp(n, pi, () => removeRowRaw(n, id, true), () => '－ Line removed');
  }
  function addNotes(pi, k = K.STEP) {
    const n = guard(); if (!n) return false; const cb = chainBounds(n, pi); if (!cb) return false;
    const nl = gather(n, cb[0], cb[1]).nl + k;
    return !!userOp(n, pi, () => setNotesRaw(n, pi, nl, false), g => (g > 0 ? '＋ Notes continue on a new page' : null));
  }
  function removeNotes(pi, k = K.STEP, force) {
    const n = guard(); if (!n) return false; const cb = chainBounds(n, pi); if (!cb) return false;
    const g = gather(n, cb[0], cb[1]), target = Math.max(K.MINN, g.nl - k);
    if (target >= g.nl) { toastMsg('Notes keep at least ' + K.MINN + ' lines'); return false; }
    let any = false; const Ls = layoutChain(n, cb[0], cb[1]);
    for (const L of Ls) for (const B of lineBands(L)) if (B.gi >= target && hasInk(inkInBand(L.pg, { y: B.y0, h: B.y1 - B.y0 }))) any = true;
    if (any && !force) { actionSheet('The last note lines have handwriting', [{ label: '🗑 Remove the lines and their handwriting', danger: true, fn: () => removeNotes(pi, k, true) }]); return false; }
    return !!userOp(n, pi, () => setNotesRaw(n, pi, target, true), () => '－ Note lines removed');
  }
  function toggle(pi, id) {
    const n = guard(); if (!n) return; const ent = rowEntries(n, pi).find(e => e.item.id === id); if (!ent) return;
    pushHistory(); ent.item.done = !ent.item.done; ent.item.doneAt = ent.item.done ? Date.now() : null; saveNote(n, true); renderOverlay(ent.pi);
  }

  /* ------------------------------------------------------------------ drawing (background) */
  function paint(ctx, L) {
    const c = pal(), f = FONTF(), t = L.pg.todo2;
    ctx.save(); ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = c.paper; ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    if (L.head) {
      ctx.fillStyle = c.ink; ctx.font = '700 32px ' + f; ctx.fillText('Daily To-Do', K.X + 4, 62);
      ctx.strokeStyle = c.edge; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(K.X, 90); ctx.lineTo(K.X + K.W, 90); ctx.stroke();
      lab(ctx, c, 'Date', L.date.x + 2, L.date.y + 16);
      ctx.strokeStyle = c.rule; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(L.date.x + 56, L.date.y + L.date.h - 12); ctx.lineTo(L.date.x + L.date.w, L.date.y + L.date.h - 12); ctx.stroke();
    } else {
      ctx.fillStyle = c.gray; ctx.font = '700 20px ' + f; ctx.fillText('Daily To-Do · continued', K.X + 4, 52);
      ctx.strokeStyle = c.edge; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(K.X, 64); ctx.lineTo(K.X + K.W, 64); ctx.stroke();
    }
    const box = (b, fill) => { rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.fillStyle = fill || c.box; ctx.fill(); ctx.strokeStyle = c.edge; ctx.lineWidth = 1.2; ctx.stroke(); };
    if (L.list) {
      box(L.list, c.block); lab(ctx, c, L.list.label, L.list.x + 14, L.list.y + 23, 13);
      for (const R of L.rows) {
        rr(ctx, R.check.x, R.check.y, L.M.BOX, L.M.BOX, 6); ctx.strokeStyle = c.gray; ctx.lineWidth = 2; ctx.stroke();
        ctx.strokeStyle = c.rule; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(R.write.x, R.y + R.h - 10); ctx.lineTo(R.write.x + R.write.w, R.y + R.h - 10); ctx.stroke();
      }
    }
    if (L.notes) {
      box(L.notes); lab(ctx, c, L.notes.label, L.notes.x + 14, L.notes.y + 23, 13);
      ctx.strokeStyle = c.rule; ctx.lineWidth = 1.2; ctx.beginPath();
      for (const ln of L.lines) { const yy = ln.y + ln.h - 6; ctx.moveTo(L.notes.x + 14, yy); ctx.lineTo(L.notes.x + L.notes.w - 14, yy); }
      ctx.stroke();
      for (const m of L.marks) {                                                                   // “Moved from Tomorrow”: its own line, so it never sits on handwriting
        ctx.save(); ctx.fillStyle = c.accent; ctx.globalAlpha = .9; ctx.font = '700 12px ' + f; if ('letterSpacing' in ctx) ctx.letterSpacing = '1px';
        const txt = String(m.label).toUpperCase(), tw = ctx.measureText(txt).width; ctx.fillText(txt, L.notes.x + 16, m.y + 26); if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
        ctx.strokeStyle = c.accent; ctx.globalAlpha = .45; ctx.lineWidth = 1.5; ctx.setLineDash([7, 5]); ctx.beginPath(); ctx.moveTo(L.notes.x + 28 + tw, m.y + 22); ctx.lineTo(L.notes.x + L.notes.w - 14, m.y + 22); ctx.stroke(); ctx.restore();
      }
    }
    ctx.restore();
  }
  const bgCache = new Map(); let bgEpoch = 0;
  const bgDrop = cv => { const e = bgCache.get(cv); if (e) { e.cv.width = e.cv.height = 0; bgCache.delete(cv); } };
  document.addEventListener('load', e => { if (e.target && e.target.tagName === 'IMG') bgEpoch++; }, true);
  try { document.fonts && document.fonts.addEventListener('loadingdone', () => { bgEpoch++; }); } catch (_) {}
  if (typeof buildPages === 'function') { const _bp0 = buildPages; buildPages = function () { for (const k of [...bgCache.keys()]) bgDrop(k); return _bp0.apply(this, arguments); }; }
  function drawBg(ctx, note, pg) {
    const pi = note && note.pages ? note.pages.indexOf(pg) : -1;
    const L = pi >= 0 ? layoutPage(note, pi) : layoutOne(pg, { pi: -1, rowOff: 0, lineOff: 0, isLastList: true, firstNotes: true, lastNotes: true, marks: pg.todo2.marks });
    if (!L) return;
    const cv = ctx && ctx.canvas;
    const isPageCv = cv && cv.parentElement && cv.parentElement.classList && cv.parentElement.classList.contains('page') && !cv.classList.contains('live');
    if (!isPageCv || (document.fonts && document.fonts.status !== 'loaded')) return paint(ctx, L);
    const sig = [bgEpoch, cv.width, cv.height, S.scale, dark() ? 1 : 0, typeof renderLight !== 'undefined' && renderLight ? 1 : 0, pg.id, L.head ? 1 : 0, L.rows.length, L.rowOff, L.lines.length, L.lineOff, L.isLastList ? 1 : 0, L.firstNotes ? 1 : 0, JSON.stringify(L.marks)].join('|');
    let ent = bgCache.get(cv);
    if (!ent || ent.sig !== sig) {
      const off = (ent && ent.cv) || document.createElement('canvas'); off.width = cv.width; off.height = cv.height;
      const oc = off.getContext('2d'); oc.setTransform(ctx.getTransform()); paint(oc, L);
      bgCache.delete(cv); bgCache.set(cv, { sig, cv: off }); while (bgCache.size > 2) bgDrop(bgCache.keys().next().value);
      ent = bgCache.get(cv);
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(ent.cv, 0, 0); ctx.restore();
  }
  { const _dpb = drawPageBackground;
    drawPageBackground = function (ctx, note, pg) { const r = _dpb.apply(this, arguments); if (pg && pg.todo2) { try { drawBg(ctx, note, pg); } catch (e) { console.warn('v21fu draw', e); } } return r; }; }
  { const _doe = typeof drawOverlaysForExport === 'function' ? drawOverlaysForExport : null;                                   // PDF export: ticks
    if (_doe) drawOverlaysForExport = function (ctx, pg, note) {
      const r = _doe.apply(this, arguments);
      try { if (pg && pg.todo2 && note) { const pi = note.pages.indexOf(pg), L = pi >= 0 ? layoutPage(note, pi) : null;
        if (L) for (const R of L.rows) if (R.item.done) { ctx.save(); rr(ctx, R.check.x, R.check.y, L.M.BOX, L.M.BOX, 6); ctx.fillStyle = '#22a55a'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.beginPath(); ctx.moveTo(R.check.x + 6, R.check.y + 13); ctx.lineTo(R.check.x + 11, R.check.y + 19); ctx.lineTo(R.check.x + 20, R.check.y + 7); ctx.stroke();
          ctx.strokeStyle = 'rgba(34,165,90,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(R.write.x, R.y + R.h * 0.62); ctx.lineTo(R.write.x + R.write.w, R.y + R.h * 0.62); ctx.stroke(); ctx.restore(); } } } catch (e) { console.warn('v21fu export', e); }
      return r; }; }

  /* ------------------------------------------------------------------ on-page controls (DOM, never ink) */
  function addUI(pi) {
    const rec = pageEls[pi], n = curNote(); if (!rec || !rec.ov || !n) return;
    rec.ov.querySelectorAll('.fu-ui').forEach(x => x.remove());
    const pg = n.pages[pi]; if (!isPage(pg) || sealed(n)) return;
    const L = layoutPage(n, pi); if (!L) return;
    const s = S.scale, total = rowEntries(n, pi).length;
    const mk = (cls, txt, x, y, attrs) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'fu-ui ' + cls; b.style.left = x * s + 'px'; b.style.top = y * s + 'px'; if (txt != null) b.textContent = txt; for (const k in attrs || {}) b.setAttribute(k, attrs[k]); rec.ov.append(b); return b; };
    for (const R of L.rows) {
      const done = !!R.item.done;
      const c = mk('fu-check' + (done ? ' on' : ''), done ? '✓' : '', R.check.x + L.M.BOX / 2, R.check.y + L.M.BOX / 2, { 'data-act': 'check', 'data-id': R.id, role: 'checkbox', 'aria-checked': String(done), 'aria-label': 'Task ' + (R.gi + 1) });
      c.style.setProperty('--box', L.M.BOX * s + 'px');
      if (done) { const st = mk('fu-strike', null, R.write.x, R.y + R.h * 0.62, {}); st.style.width = R.write.w * s + 'px'; st.setAttribute('aria-hidden', 'true'); st.tabIndex = -1; }
      if (total > 1) mk('fu-del', '−', 50, R.y + R.h / 2, { 'data-act': 'del', 'data-id': R.id, title: 'Remove this line', 'aria-label': 'Remove task line ' + (R.gi + 1) });
    }
    if (L.list && L.isLastList) mk('fu-pill fu-addtask', '＋ Task', L.list.x + L.list.w - 12, L.list.y + 6, { 'data-act': 'addtask', title: 'Add a task line', 'aria-label': 'Add a task line' });
    if (L.notes && L.lastNotes) {
      mk('fu-pill fu-addnotes', '＋ ' + K.STEP + ' lines', L.notes.x + L.notes.w - 12, L.notes.y + 6, { 'data-act': 'addnotes', title: 'Add four note lines', 'aria-label': 'Add four note lines' });
      mk('fu-pill fu-rmnotes', '−', L.notes.x + L.notes.w - 118, L.notes.y + 6, { 'data-act': 'rmnotes', title: 'Remove the last four note lines', 'aria-label': 'Remove the last four note lines' });
    }
  }
  { const _h = v7OverlayHook;
    v7OverlayHook = function (pi) { const r = _h.apply(this, arguments); try { addUI(pi); } catch (e) { console.warn('v21fu overlay', e); } return r; }; }
  const pgIndexOf = el => { const p = el.closest('.page[data-pi]'); return p ? +p.dataset.pi : -1; };
  PAGES.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('.fu-ui')) e.stopPropagation(); }, true);
  PAGES.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.fu-ui'); if (!b || b.classList.contains('fu-strike')) return;
    e.stopPropagation(); e.preventDefault(); const pi = pgIndexOf(b), act = b.dataset.act; if (pi < 0) return;
    if (act === 'check') { toggle(pi, b.dataset.id); }
    else if (act === 'del') removeTask(pi, b.dataset.id);
    else if (act === 'addtask') addTask(pi);
    else if (act === 'addnotes') addNotes(pi);
    else if (act === 'rmnotes') removeNotes(pi);
  }, true);

  /* ------------------------------------------------------------------ migration of old To-Do pages */
  const legacyKind = pg => (!pg || pg.todo2 ? null : !pg.qsheet && pg.todo ? 'origin' : pg.todoCont ? 'cont' : null);
  function legacyParts(pg) {
    const D = (window.V21ee && V21ee.TD) || { ROW: 48, HEAD: 36, NOTE_LH: 40 };
    const groups = [], res = { groups, notes: null, tom: null };
    const mkGroup = (box, rowsL, items) => { if (box && rowsL && rowsL.length) groups.push({ box, rows: rowsL.map((R, i) => ({ R, item: items[i] })).filter(x => x.item) }); };
    if (pg.todo) {
      const t = pg.todo, L = V21ff.layoutTodo(t);
      mkGroup(L.pri, L.priRows, t.pri || []); mkGroup(L.tasks, L.rows, t.rows || []);
      if (L.notes) res.notes = { box: L.notes, n: V21ff.notesCount(t) };
      if (L.tomorrow) res.tom = { box: L.tomorrow, n: V21ff.tmrCount(t) };
    } else if (pg.todoCont) {
      const t = pg.todoCont, L = V21fl.layoutFlow(pg); if (!L) return res;
      if (V21fl.isFlow(pg)) {
        mkGroup(L.pri, L.priRows, t.pri || []); mkGroup(L.tasks, L.rows, t.rows || []);
        if (L.notes) res.notes = { box: L.notes, n: t.notesLines | 0 };
        if (L.tomorrow) res.tom = { box: L.tomorrow, n: t.tmrLines | 0 };
      } else if (L.sec === 'pri' || L.sec === 'tasks') mkGroup(L.box, L.rows, L.list || []);
      else if (L.sec === 'notes') res.notes = { box: L.box, n: L.lineN };
      else if (L.sec === 'tomorrow') res.tom = { box: L.box, n: L.lineN };
    }
    res.D = D; return res;
  }
  const legacyInkOnPage = pg => !!((pg.strokes || []).length || (pg.texts || []).length);
  /* migrate every legacy To-Do chain in the note → returns true if anything changed */
  function migrateNote(n) {
    if (!n || sealed(n) || !Array.isArray(n.pages)) return false;
    if (!n.pages.some(p => legacyKind(p))) return false;
    const before = JSON.stringify(n.pages); let changed = false;
    try {
      for (let guardN = 0; guardN < 60; guardN++) {
        const P = n.pages, oi = P.findIndex(p => legacyKind(p) === 'origin');
        let ci = -1;
        if (oi < 0) ci = P.findIndex(p => legacyKind(p) === 'cont');                                  // continuation page whose origin is gone: treat it as its own chain
        if (oi < 0 && ci < 0) break;
        const O = P[oi >= 0 ? oi : ci];
        const conts = oi >= 0 ? P.filter(p => legacyKind(p) === 'cont' && p.todoCont.of === O.id) : [];
        const segs = [O, ...conts];
        const backup = { at: Date.now(), from: 'v21fu', pages: clone(segs) };
        const D = K;
        const rowsB = [], notesB = [], tomB = [];
        let anyDone = false;
        for (const pg of segs) {
          const parts = legacyParts(pg);
          for (const g of parts.groups) g.rows.forEach((x, i) => {
            const R = x.R, y0 = i === 0 ? g.box.y : R.y, y1 = i === g.rows.length - 1 ? g.box.y + g.box.h : R.y + D.ROW;
            const ink = Object.assign(takeBand(pg, y0, y1), { y: R.y });
            const item = clone(x.item); if (item.done || item.fwd) anyDone = true;
            rowsB.push({ item, ink });
          });
          const lines = (part, into) => { if (!part) return; const bx = part.box;
            for (let j = 0; j < part.n; j++) { const ly = bx.y + 36 + j * 40, y0 = j === 0 ? bx.y : ly, y1 = j === part.n - 1 ? bx.y + bx.h : ly + 40; into.push(Object.assign(takeBand(pg, y0, y1), { y: ly })); } };
          lines(parts.notes, notesB); lines(parts.tom, tomB);
        }
        const pristine = !anyDone && !rowsB.some(r => hasInk(r.ink)) && !notesB.some(hasInk) && !tomB.some(hasInk) && !segs.some(legacyInkOnPage);
        let rows, nl, marks = [];
        const snap = { rowInk: new Map(), lineInk: new Map() };
        if (pristine) { rows = freshRows(); nl = G2.DEF_NOTES; }
        else {
          const kept = rowsB.filter(r => r.item.done || r.item.fwd || hasInk(r.ink));
          rows = kept.map(r => { snap.rowInk.set(r.item.id, r.ink); return r.item; });
          while (rows.length < K.DEF_ROWS) rows.push(newRow());
          // Old Tomorrow ink is NOT shown on the migrated page (Joseph: “remove tomorrow section and just keep notes and to do”).
          // It is kept, untouched, in the per-note backup (n.fuBackup) — nothing is deleted from storage.
          const lines = notesB;
          lines.forEach((k, gi) => { snap.lineInk.set(gi, k); });
          nl = Math.max(G2.DEF_NOTES, lines.length + 1);
        }
        // put the chain's pages together, right after the origin, as the new flow
        const idx = P.indexOf(O); for (const c of conts) { const ix = P.indexOf(c); if (ix >= 0) P.splice(ix, 1); } P.splice(idx + 1, 0, ...conts);
        delete O.todo; for (const c of conts) delete c.todoCont; delete O.todoCont;
        O.paper = 'blank'; O.todo2 = { v: 2, g: 2, head: true, rows: [], nl: 0 }; for (const c of conts) { c.paper = 'blank'; c.todo2 = { v: 2, g: 2, head: false, rows: [], nl: 0 }; }   // v21fv: a page migrated now gets the larger rows (its ink is placed by row)
        for (const k of [...snap.rowInk.values(), ...snap.lineInk.values()]) if (!k.pg) k.pg = O;
        applyFlow(n, idx, idx + conts.length, rows, nl, marks, snap);
        (n.fuBackup = n.fuBackup || []).push(backup);
        changed = true;
      }
    } catch (e) {
      console.warn('v21fu migration failed — note left as it was', e);
      try { n.pages = JSON.parse(before); } catch (_) {}
      return false;
    }
    return changed;
  }
  /* an Insert → Quote sheet / Daily To-Do made on a To-Do page must not mix the two page kinds */
  function sanitize(n) {
    let ch = false;
    for (const pg of n.pages) {                                                                     // v21fu never shipped: drop any “Moved from Tomorrow” caption left by an earlier v21fu build (ink itself untouched)
      if (pg.todo2 && pg.todo2.marks && pg.todo2.marks.length) { delete pg.todo2.marks; ch = true; }
    }
    for (let i = 0; i < n.pages.length; i++) {                                                      // a chain must start with its head page (e.g. page 1 of it was deleted)
      const pg = n.pages[i];
      if (isPage(pg) && !pg.todo2.head && !(i > 0 && isPage(n.pages[i - 1]))) { try { const [a, b] = chainBounds(n, i), g = gather(n, a, b), snap = snapshot(n, a, b); pg.todo2.head = true; applyFlow(n, a, b, g.rows.length ? g.rows : freshRows(), g.nl, g.marks, snap); ch = true; } catch (e) { console.warn('v21fu head', e); } }
    }
    for (let i = 0; i < n.pages.length; i++) {
      const pg = n.pages[i];
      if (pg.todo2 && pg.qsheet) { const p = newPage(); p.paper = 'blank'; p.qsheet = pg.qsheet; delete pg.qsheet; n.pages.splice(i + 1, 0, p); ch = true; }
      if (pg.todo2 && pg.todo) { delete pg.todo; n.pages.splice(i + 1, 0, freshPage()); ch = true; }
    }
    return ch;
  }
  { const _bp = buildPages;
    buildPages = function () { try { const n = curNote(); if (n && !sealed(n)) { const b = sanitize(n), a = migrateNote(n); if (a || b) saveNote(n, true); } } catch (e) { console.warn('v21fu pre-build', e); } return _bp.apply(this, arguments); }; }
  const whenReady = f => { if (window.__ready) return f(); const t = setInterval(() => { if (window.__ready) { clearInterval(t); f(); } }, 50); setTimeout(() => clearInterval(t), 20000); };
  whenReady(() => {
    let any = false;
    for (const n of S.notes || []) { try { if (migrateNote(n)) { saveNote(n, true); any = true; } } catch (e) { console.warn('v21fu startup migration', e); } }
    if (any) { try { buildPages(); renderSidebar(); } catch (_) {} }
  });

  /* ------------------------------------------------------------------ helper for “send a sticky to today’s To-Do” (v21fo) */
  function freeRow(note) {
    const bandEmpty = (pg, band) => !hasInk(inkInBand(pg, band));
    for (let pi = note.pages.length - 1; pi >= 0; pi--) {
      if (!isPage(note.pages[pi])) continue;
      const found = rowEntries(note, pi).find(e => !e.item.done && !e.item.fwd && bandEmpty(e.pg, e.band));
      if (found) return { pi: found.pi, pg: found.pg, r: { y: found.R.y, h: found.R.h, write: found.R.write } };
      addRowsRaw(note, pi, 1);
      const ents = rowEntries(note, pi), last = ents[ents.length - 1];
      return { pi: last.pi, pg: last.pg, r: { y: last.R.y, h: last.R.h, write: last.R.write } };
    }
    const pg = freshPage(); note.pages.push(pg);
    const L = layoutPage(note, note.pages.length - 1), R = L.rows[0];
    return { pi: note.pages.length - 1, pg, r: { y: R.y, h: R.h, write: R.write } };
  }

  Object.assign(window.V21fu, { K, G1, G2, MET, isPage, chainBounds, layoutChain, layoutPage, rowEntries, inkInBand, addRowsRaw, removeRowRaw, setNotesRaw, applyFlow, planPages, freshPage, freshRows,
    addTask, removeTask, addNotes, removeNotes, toggle, migrateNote, sanitize, freeRow, hasInk, drawBg });
})();
