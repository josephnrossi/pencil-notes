/* Pencil Notes v21fr — Create Template list scroll + Duplicate/Rename; Idea Board
   lasso for cards, stickies and frames; page-jump pill; Duplicate quote; and
   finger-scroll polish on Settings, the Quote sheet, the PDF viewer and Create
   Template. Mid-stroke Pencil/eraser in the note editor is not touched.
   Resin Board and Sales Leads stay hidden. */
(function () {
  'use strict';
  const VERSION = 'v21fr';
  const HOLD_MS = 280;
  const SLOP = 12;
  const FN = () => window.V21fn;
  const ENTRY = { v: VERSION, d: 'Nov 2026', items: [
    'Create Template: the module list and the page preview scroll up and down with a finger or the trackpad. A fade appears when there’s more to see. Duplicate and Rename let you tweak a saved template without rebuilding it.',
    'Idea Board lasso now also selects sticky notes, photos, PDFs, links, clips and frames. Drag the selection to move them, or delete them in one Undo. Make note still works on the ink.',
    'A 2 / 5 pill in the top bar jumps you to any page in a multi-page note or quote. Hold-drag reorder and Add / Delete page are unchanged.',
    'Quote sheet: Duplicate clones the current quote — customer info, lines, typed values and ink — with a fresh number and date, as “Name (Copy)”.',
    'Settings, the template picker, the PDF viewer and Create Template all scroll smoothly with a finger, without fighting Apple Pencil writing or drag handles.'
  ] };
  function addChangelog() {
    const fn = FN();
    if (fn && Array.isArray(fn.CHANGELOG) && !fn.CHANGELOG.some(c => c.v === VERSION)) fn.CHANGELOG.unshift(ENTRY);
  }
  addChangelog();

  function palLabel(el) {
    const t = el.querySelector && el.querySelector('.ff-pal-copy > span');
    if (t && t.textContent.trim()) return t.textContent.trim();
    return (el.dataset && el.dataset.type) || 'Module';
  }

  function indexAt(clientY) {
    const ff = window.V21ff, page = document.getElementById('ffPage'), st = ff && ff.builderState && ff.builderState();
    if (!page || !st) return 0;
    const sc = parseFloat(page.dataset.sc || '1') || 1;
    const r = page.getBoundingClientRect();
    const y = (clientY - r.top) / sc;
    const L = ff.custLayout({ customTpl: { name: st.name, modules: st.modules, state: {} } });
    for (let i = 0; i < L.boxes.length; i++) {
      if (y < L.boxes[i].y + L.boxes[i].h / 2) return i;
    }
    return L.boxes.length;
  }

  function bindFriendlyDrag(el, info) {
    if (!el || el._frDrag) return;
    el._frDrag = true;
    let st = null, timer = null, ghost = null, started = false, scrolling = false;
    const clear = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      if (ghost) { ghost.remove(); ghost = null; }
      if (st) {
        try { el.releasePointerCapture(st.id); } catch (_) {}
      }
      started = false; st = null;
    };
    const spawnGhost = (e, label) => {
      ghost = document.createElement('div'); ghost.id = 'ffGhost'; ghost.textContent = label;
      document.body.append(ghost);
      ghost.style.left = (e.clientX + 8) + 'px';
      ghost.style.top = (e.clientY + 8) + 'px';
    };
    const startDrag = (e) => {
      if (!st) return;
      timer = null; started = true; scrolling = false;
      try { el.setPointerCapture(st.id); } catch (_) {}
      const label = info.kind === 'palette' ? (info.label || palLabel(el)) : 'Move';
      spawnGhost({ clientX: (e && e.clientX) || st.x, clientY: (e && e.clientY) || st.y }, label);
    };
    el.addEventListener('pointerdown', e => {
      if (e.target.closest && e.target.closest('[data-a], .ff-edit, input, .ff-pal-add, .fh-resize, button:not(.ff-pal-item)')) return;
      if (e.button && e.button !== 0) return;
      st = { x: e.clientX, y: e.clientY, id: e.pointerId, info: info, pen: e.pointerType === 'pen' };
      started = false; scrolling = false;
      /* Do not setPointerCapture here — that is what blocked scrolling. */
      timer = setTimeout(() => startDrag(e), HOLD_MS);
    });
    el.addEventListener('pointermove', e => {
      if (!st || e.pointerId !== st.id) return;
      if (ghost) {
        ghost.style.left = (e.clientX + 8) + 'px';
        ghost.style.top = (e.clientY + 8) + 'px';
      }
      if (started) return;
      const dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (Math.hypot(dx, dy) <= SLOP) return;
      if (timer) { clearTimeout(timer); timer = null; }
      /* Vertical finger/trackpad motion is a scroll, not a tap or a drag. */
      if (!st.pen && Math.abs(dy) >= Math.abs(dx) - 2) scrolling = true;
      else scrolling = true; /* any pre-hold move cancels the upcoming tap-to-add */
    });
    const finish = (e, dropped) => {
      if (!st || (e && e.pointerId !== st.id)) return;
      const was = started, scrolled = scrolling, inf = st.info;
      const cx = e ? e.clientX : st.x, cy = e ? e.clientY : st.y;
      clear();
      const ff = window.V21ff; if (!ff || !ff.builderState || !ff.builderState()) return;
      if (scrolled || !dropped) return;
      if (was) {
        const page = document.getElementById('ffPage'); if (!page) return;
        const r = page.getBoundingClientRect();
        if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return;
        const at = indexAt(cy);
        if (inf.kind === 'palette') ff.addModule(inf.type, at);
        else if (inf.kind === 'module') {
          const from = ff.builderState().modules.findIndex(m => m.id === inf.id);
          if (from >= 0) {
            let to = at;
            if (to > from) to -= 1;
            ff.reorderModule(from, to);
          }
        }
      } else if (inf.kind === 'palette') {
        ff.addModule(inf.type);
      }
    };
    el.addEventListener('pointerup', e => finish(e, true));
    el.addEventListener('pointercancel', e => finish(e, false));
  }

  function rebindItem(el, info) {
    if (!el) return el;
    if (el._frDrag) return el;
    const neu = el.cloneNode(true);
    el.replaceWith(neu);
    bindFriendlyDrag(neu, info);
    return neu;
  }

  function syncFades(shell, pal) {
    if (!shell || !pal) return;
    const moreUp = pal.scrollTop > 2;
    const moreDown = pal.scrollTop + pal.clientHeight < pal.scrollHeight - 2;
    shell.classList.toggle('ff-more-up', moreUp);
    shell.classList.toggle('ff-more-down', moreDown);
  }

  function shellPalette(root) {
    const pal = root.querySelector('.ff-pal');
    if (!pal) return null;
    let shell = pal.closest('.ff-pal-shell');
    if (!shell) {
      shell = document.createElement('div');
      shell.className = 'ff-pal-shell';
      pal.replaceWith(shell);
      shell.append(pal);
      shell.insertAdjacentHTML('beforeend',
        '<div class="ff-fade ff-fade-top" aria-hidden="true"></div>' +
        '<div class="ff-fade ff-fade-bot" aria-hidden="true"></div>');
      pal.addEventListener('scroll', () => syncFades(shell, pal), { passive: true });
      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(() => syncFades(shell, pal));
        ro.observe(pal);
        ro.observe(shell);
      }
    }
    requestAnimationFrame(() => syncFades(shell, pal));
    return pal;
  }

  function rebindPalette(root) {
    const pal = shellPalette(root);
    if (!pal) return;
    pal.querySelectorAll('.ff-pal-item').forEach(it => {
      rebindItem(it, { kind: 'palette', type: it.dataset.type, label: palLabel(it) });
    });
  }

  function rebindMods(root) {
    const page = root.querySelector('#ffPage'); if (!page) return;
    page.querySelectorAll('.ff-mod').forEach(mod => {
      rebindItem(mod, { kind: 'module', id: mod.dataset.id });
    });
  }

  function injectTplActions(el) {
    const bar = el.querySelector('.ff-b-bar'); if (!bar) return;
    if (!bar.querySelector('[data-a="duplicate"]')) {
      const save = bar.querySelector('[data-a="save"]');
      const d = document.createElement('button');
      d.type = 'button'; d.className = 'btn'; d.dataset.a = 'duplicate'; d.textContent = 'Duplicate';
      d.title = 'Make a copy of this template';
      const r = document.createElement('button');
      r.type = 'button'; r.className = 'btn'; r.dataset.a = 'rename'; r.textContent = 'Rename';
      r.title = 'Rename this template';
      if (save) { bar.insertBefore(r, save); bar.insertBefore(d, save); }
      else { bar.append(r, d); }
    }
    if (!el._frTplActs) {
      el._frTplActs = true;
      el.addEventListener('click', ev => {
        const a = ev.target.closest && ev.target.closest('[data-a="duplicate"], [data-a="rename"]');
        if (!a || !el.contains(a)) return;
        ev.preventDefault(); ev.stopPropagation();
        if (a.dataset.a === 'duplicate') duplicateCurrentTemplate();
        else renameCurrentTemplate();
      }, true);
    }
  }
  function copyName(name) {
    name = String(name || 'Template').trim() || 'Template';
    return /\(Copy\)\s*$/i.test(name) ? name : name + ' (Copy)';
  }
  async function duplicateCurrentTemplate() {
    const ff = window.V21ff, st = ff && ff.builderState && ff.builderState();
    if (!ff || !st) return;
    if (!st.id) {
      st.name = copyName(st.name || 'Template');
      const inp = document.querySelector('#ffBuilder [data-k="name"]');
      if (inp) { inp.value = st.name; inp.dispatchEvent(new Event('input', { bubbles: true })); }
      try { toast('Name set to “' + st.name + '” — Save to keep the copy'); } catch (_) {}
      return;
    }
    const src = ff.getTemplate(st.id);
    const copy = await ff.duplicateTemplate(st.id);
    if (!copy) return;
    const want = copyName(src && src.name);
    if (copy.name !== want && ff.renameTemplate) await ff.renameTemplate(copy.id, want);
    const fresh = ff.getTemplate(copy.id) || copy;
    fresh.name = want;
    ff.openBuilder(fresh);
    try { toast('Template duplicated as “' + want + '”'); } catch (_) {}
  }
  function renameCurrentTemplate() {
    const ff = window.V21ff, st = ff && ff.builderState && ff.builderState();
    if (!ff || !st) return;
    const t = st.id ? ff.getTemplate(st.id) : { id: null, name: st.name || '' };
    openTplRename(t, name => {
      st.name = name; st.dirty = true;
      const inp = document.querySelector('#ffBuilder [data-k="name"]');
      if (inp) { inp.value = name; inp.dispatchEvent(new Event('input', { bubbles: true })); }
    });
  }
  function openTplRename(t, onOk) {
    let el = document.getElementById('ffRename');
    if (el) el.remove();
    el = document.createElement('div'); el.id = 'ffRename';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = '<div class="fh-ren-card"><h3>Rename template</h3><input type="text" maxlength="80" aria-label="Template name"><div class="fh-ren-acts"><button type="button" data-a="no">Cancel</button><button type="button" class="btn primary" data-a="ok">Rename</button></div></div>';
    document.body.append(el);
    const inp = el.querySelector('input'); inp.value = (t && t.name) || ''; inp.focus(); inp.select();
    const done = async ok => {
      const name = inp.value.trim();
      el.remove();
      if (!ok || !name) return;
      if (t && t.id && window.V21ff && V21ff.renameTemplate) await V21ff.renameTemplate(t.id, name);
      if (onOk) onOk(name);
    };
    el.addEventListener('click', ev => {
      if (ev.target === el) done(false);
      const a = ev.target.closest && ev.target.closest('[data-a]'); if (!a) return;
      done(a.dataset.a === 'ok');
    });
    inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') done(true); if (ev.key === 'Escape') done(false); });
  }
  function patchTemplateDuplicateName() {
    const ff = window.V21ff; if (!ff || !ff.duplicateTemplate || ff.duplicateTemplate._fr) return;
    const _d = ff.duplicateTemplate;
    ff.duplicateTemplate = async function (id) {
      const src = ff.getTemplate(id);
      const r = await _d.apply(this, arguments);
      if (r && src) {
        const want = copyName(src.name);
        if (r.name !== want && ff.renameTemplate) {
          await ff.renameTemplate(r.id, want);
          r.name = want;
        }
      }
      return r;
    };
    ff.duplicateTemplate._fr = true;
  }

  function fixBuilder(el) {
    if (!el) el = document.getElementById('ffBuilder');
    if (!el) return;
    rebindPalette(el);
    rebindMods(el);
    injectTplActions(el);
  }

  function installHooks() {
    const fh = window.V21fh;
    if (!fh || !fh.hooks) {
      /* v21fh should already be present; retry once on next tick if not. */
      setTimeout(installHooks, 0);
      return;
    }
    if (fh.hooks._frScroll) return;
    fh.hooks._frScroll = true;
    const prevHook = fh.hooks.hookBuilderEvents;
    fh.hooks.hookBuilderEvents = function (core, ctx, args) {
      const r = prevHook ? prevHook(core, ctx, args) : core.apply(ctx, args);
      fixBuilder(args && args[0]);
      return r;
    };
    const prevPaint = fh.hooks.paintBuilderPage;
    fh.hooks.paintBuilderPage = function (core, ctx, args) {
      const r = prevPaint ? prevPaint(core, ctx, args) : core.apply(ctx, args);
      requestAnimationFrame(() => {
        const el = document.getElementById('ffBuilder');
        if (el && !el.hidden) rebindMods(el);
      });
      return r;
    };
    const el = document.getElementById('ffBuilder');
    if (el && !el.hidden) fixBuilder(el);
    patchTemplateDuplicateName();
    installLasso();
    installPageJump();
    installQuoteDup();
  }

  /* ===================== 2. Idea Board lasso: notes, cards, frames ===================== */
  function ptInPoly(p, poly) {
    let n = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if (((a[1] > p[1]) !== (b[1] > p[1])) && (p[0] < (b[0] - a[0]) * (p[1] - a[1]) / ((b[1] - a[1]) || 1e-9) + a[0])) n++;
    }
    return n % 2 === 1;
  }
  function rectHitsPoly(x, y, w, h, poly) {
    const pts = [[x, y], [x + w, y], [x, y + h], [x + w, y + h], [x + w / 2, y + h / 2]];
    if (pts.some(p => ptInPoly(p, poly))) return true;
    // poly point inside the rect
    return (poly || []).some(p => p[0] >= x && p[0] <= x + w && p[1] >= y && p[1] <= y + h);
  }
  function enrichLasso(poly) {
    const fmApi = window.V21fm; if (!fmApi) return;
    const L = fmApi.ST.lasso; if (!L) return;
    const fm = fmApi.model(), p = poly || L.poly;
    L.noteIds = []; L.frameIds = [];
    (fm.notes || []).forEach(n => { if (rectHitsPoly(n.x, n.y, n.w, n.h, p)) L.noteIds.push(n.id); });
    (fm.frames || []).forEach(f => { if (rectHitsPoly(f.x, f.y - 22, f.w, f.h + 22, p)) L.frameIds.push(f.id); });
    const menu = document.querySelector('.fm-lasso-menu');
    if (menu) {
      const make = menu.querySelector('[data-lasso="make"]');
      if (make) make.hidden = !(L.ids && L.ids.length);
      let hint = menu.querySelector('.fr-lasso-hint');
      const nN = (L.noteIds || []).length, nF = (L.frameIds || []).length, nS = (L.ids || []).length;
      const bits = [];
      if (nS) bits.push(nS + (nS === 1 ? ' stroke' : ' strokes'));
      if (nN) bits.push(nN + (nN === 1 ? ' card' : ' cards'));
      if (nF) bits.push(nF + (nF === 1 ? ' frame' : ' frames'));
      if (bits.length) {
        if (!hint) { hint = document.createElement('span'); hint.className = 'fr-lasso-hint'; menu.prepend(hint); }
        hint.textContent = bits.join(' · ') + ' — drag to move';
      } else if (hint) hint.remove();
    }
  }
  function frPaintLasso(L) {
    const fmApi = window.V21fm; if (!fmApi || !L) return;
    const live = fmApi.liveCv && fmApi.liveCv(); const st = fmApi.stageEl && fmApi.stageEl();
    if (!live || !st) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const ctx = live.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const v = fmApi.view();
    ctx.clearRect(0, 0, st.clientWidth, st.clientHeight);
    ctx.save();
    ctx.translate(-v.x * v.s, -v.y * v.s);
    ctx.scale(v.s, v.s);
    const poly = L.poly || [];
    if (poly.length >= 2) {
      ctx.setLineDash([8 / v.s, 6 / v.s]);
      ctx.strokeStyle = '#4f46e5'; ctx.fillStyle = 'rgba(79,70,229,.08)'; ctx.lineWidth = 2 / v.s;
      ctx.beginPath(); ctx.moveTo(poly[0][0], poly[0][1]);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.setLineDash([5 / v.s, 4 / v.s]); ctx.strokeStyle = '#4f46e5'; ctx.lineWidth = 2 / v.s;
    const fm = fmApi.model();
    (L.noteIds || []).forEach(id => {
      const n = fm.notes.find(x => x.id === id); if (!n) return;
      ctx.strokeRect(n.x - 3, n.y - 3, n.w + 6, n.h + 6);
    });
    (L.frameIds || []).forEach(id => {
      const f = fm.frames.find(x => x.id === id); if (!f) return;
      ctx.strokeRect(f.x - 4, f.y - 24, f.w + 8, f.h + 28);
    });
    ctx.restore();
  }
  function hitLassoSel(wx, wy, L) {
    if (!L) return false;
    if (L.poly && L.poly.length >= 3 && ptInPoly([wx, wy], L.poly)) return true;
    const fm = window.V21fm.model();
    if ((L.noteIds || []).some(id => { const n = fm.notes.find(x => x.id === id); return n && wx >= n.x && wy >= n.y && wx <= n.x + n.w && wy <= n.y + n.h; })) return true;
    if ((L.frameIds || []).some(id => { const f = fm.frames.find(x => x.id === id); return f && wx >= f.x - 8 && wy >= f.y - 24 && wx <= f.x + f.w + 8 && wy <= f.y + f.h + 8; })) return true;
    return false;
  }
  function moveLassoGroup(dx, dy) {
    const fmApi = window.V21fm, L = fmApi.ST.lasso, fm = fmApi.model();
    if (!L) return;
    const frameSet = new Set(L.frameIds || []);
    const memberOf = id => fm.frames.some(f => frameSet.has(f.id) && (f.members || []).includes(id));
    (L.noteIds || []).forEach(id => {
      if (memberOf(id)) return;
      const n = fm.notes.find(x => x.id === id); if (!n) return;
      n.x += dx; n.y += dy;
      if (fmApi.invalidateNote) fmApi.invalidateNote(id);
    });
    (L.frameIds || []).forEach(id => {
      const f = fm.frames.find(x => x.id === id); if (!f) return;
      f.x += dx; f.y += dy;
      (f.members || []).forEach(mid => {
        const n = fm.notes.find(x => x.id === mid); if (!n) return;
        n.x += dx; n.y += dy;
        if (fmApi.invalidateNote) fmApi.invalidateNote(mid);
      });
    });
    (L.ids || []).forEach(id => {
      const s = (fm.strokes || []).find(x => x.id === id); if (!s) return;
      s.points = (s.points || []).map(p => { const q = p.slice(); q[0] += dx; q[1] += dy; return q; });
      s.bb = null;
    });
    if (L.poly) L.poly = L.poly.map(p => [p[0] + dx, p[1] + dy]);
  }
  function frLassoDelete() {
    const fmApi = window.V21fm, L = fmApi && fmApi.ST.lasso; if (!L) return;
    fmApi.pushUndo();
    const fm = fmApi.model();
    if (L.ids && L.ids.length) fm.strokes = (fm.strokes || []).filter(s => !L.ids.includes(s.id));
    if (L.noteIds && L.noteIds.length) {
      const gone = new Set(L.noteIds);
      fm.notes = fm.notes.filter(n => !gone.has(n.id));
      fm.arrows = (fm.arrows || []).filter(a => !gone.has(a.from) && !gone.has(a.to));
      (fm.frames || []).forEach(f => { if (f.members) f.members = f.members.filter(m => !gone.has(m)); });
    }
    if (L.frameIds && L.frameIds.length) {
      const goneF = new Set(L.frameIds);
      fm.frames = (fm.frames || []).filter(f => !goneF.has(f.id));
    }
    fmApi.ST.lasso = null;
    if (fmApi.hideLassoMenu) { /* showLassoMenu only */ }
    const menu = document.querySelector('.fm-lasso-menu'); if (menu) menu.hidden = true;
    fmApi.paintAll(); fmApi.scheduleSave();
    try { toast('Selection deleted', 1800); } catch (_) {}
  }
  let lassoMove = null;
  function installLasso() {
    const fmApi = window.V21fm; if (!fmApi || fmApi._frLasso) return;
    fmApi._frLasso = true;
    const _show = fmApi.showLassoMenu;
    fmApi.showLassoMenu = function (poly) {
      enrichLasso(poly);
      const r = _show.apply(this, arguments);
      frPaintLasso(fmApi.ST.lasso);
      return r;
    };
    const _toNote = fmApi.lassoToNote;
    if (_toNote) {
      fmApi.lassoToNote = function () {
        const L = fmApi.ST.lasso;
        if (L && !(L.ids && L.ids.length)) {
          try { toast('Make note works on ink — cards and frames stay on the board. Drag to move, or Delete.'); } catch (_) {}
          return;
        }
        return _toNote.apply(this, arguments);
      };
    }
    const _pa = fmApi.paintAll;
    fmApi.paintAll = function () {
      const r = _pa.apply(this, arguments);
      if (fmApi.strokeActive && fmApi.strokeActive()) return r;
      if (fmApi.ST && fmApi.ST.lasso) frPaintLasso(fmApi.ST.lasso);
      return r;
    };
    window.addEventListener('pointerdown', ev => {
      if (!fmApi.isOpen || !fmApi.isOpen()) return;
      if (fmApi.strokeActive && fmApi.strokeActive()) return;
      const L = fmApi.ST.lasso;
      if (!L || ev.button) return;
      if (ev.target && ev.target.closest && ev.target.closest('.fm-tools, .fm-overflow, .fm-lasso-menu, .fm-fit, .fm-map, .fm-sel-bar, .fm-resize, .fn-insert-pop')) return;
      const [wx, wy] = fmApi.screenToWorld(ev.clientX, ev.clientY);
      if (!hitLassoSel(wx, wy, L)) return;
      ev.preventDefault(); ev.stopPropagation();
      fmApi.pushUndo();
      lassoMove = { pid: ev.pointerId, x: wx, y: wy };
      const menu = document.querySelector('.fm-lasso-menu'); if (menu) menu.hidden = true;
    }, true);
    window.addEventListener('pointermove', ev => {
      if (!lassoMove || ev.pointerId !== lassoMove.pid) return;
      if (fmApi.strokeActive && fmApi.strokeActive()) return;
      const [wx, wy] = fmApi.screenToWorld(ev.clientX, ev.clientY);
      const dx = wx - lassoMove.x, dy = wy - lassoMove.y;
      if (dx || dy) { moveLassoGroup(dx, dy); lassoMove.x = wx; lassoMove.y = wy; fmApi.paintAll(); }
      ev.preventDefault();
    }, true);
    const endMove = ev => {
      if (!lassoMove || (ev && ev.pointerId !== lassoMove.pid)) return;
      lassoMove = null;
      fmApi.scheduleSave();
      fmApi.paintAll();
      if (fmApi.ST.lasso && fmApi.showLassoMenu) fmApi.showLassoMenu(fmApi.ST.lasso.poly);
    };
    window.addEventListener('pointerup', endMove, true);
    window.addEventListener('pointercancel', endMove, true);
    document.addEventListener('click', ev => {
      const a = ev.target.closest && ev.target.closest('.fm-lasso-menu [data-lasso="del"]');
      if (!a) return;
      ev.preventDefault(); ev.stopPropagation();
      frLassoDelete();
    }, true);
  }

  /* ===================== 3. Page jump pill ===================== */
  function pageCount() {
    const n = typeof curNote === 'function' ? curNote() : null;
    return n && n.pages ? n.pages.length : 0;
  }
  function updatePagePill() {
    const pill = document.getElementById('frPagePill'); if (!pill) return;
    const n = typeof curNote === 'function' ? curNote() : null;
    const total = n && n.pages ? n.pages.length : 0;
    if (!n || total < 2) { pill.hidden = true; closePageJump(); return; }
    pill.hidden = false;
    let cur = 0;
    try { if (window.V21eq && V21eq.visiblePage) cur = V21eq.visiblePage(); } catch (_) {}
    pill.textContent = (cur + 1) + ' / ' + total;
    pill.setAttribute('aria-label', 'Page ' + (cur + 1) + ' of ' + total + ' — jump to a page');
  }
  function closePageJump() {
    const w = document.getElementById('frPageJump'); if (w) w.hidden = true;
    const pill = document.getElementById('frPagePill'); if (pill) pill.setAttribute('aria-expanded', 'false');
  }
  function openPageJump() {
    const n = typeof curNote === 'function' ? curNote() : null; if (!n || n.pages.length < 2) return;
    let w = document.getElementById('frPageJump');
    if (!w) { w = document.createElement('div'); w.id = 'frPageJump'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', 'Jump to page'); document.body.append(w); }
    let cur = 0;
    try { if (window.V21eq && V21eq.visiblePage) cur = V21eq.visiblePage(); } catch (_) {}
    w.innerHTML = '<div class="fr-pj-head"><b>Jump to page</b><span>' + n.pages.length + ' pages</span><button type="button" data-pj="close" aria-label="Close">✕</button></div>' +
      '<div class="fr-pj-strip">' + n.pages.map((pg, i) => '<button type="button" class="fr-pj-item' + (i === cur ? ' cur' : '') + '" data-pj="' + i + '" aria-label="Page ' + (i + 1) + '"><img alt=""><span>' + (i + 1) + '</span></button>').join('') + '</div>' +
      '<button type="button" class="fr-pj-all" data-pj="all">See all pages…</button>';
    const pill = document.getElementById('frPagePill');
    const pr = pill ? pill.getBoundingClientRect() : { left: 16, bottom: 64, right: 80 };
    const tools = document.getElementById('toolbar');
    const toolBottom = tools && !tools.hidden ? tools.getBoundingClientRect().bottom : 0;
    w.hidden = false;
    w.style.left = '8px'; w.style.top = '0px';
    const wr = w.getBoundingClientRect();
    let left = Math.max(8, Math.min(pr.left, window.innerWidth - wr.width - 8));
    let top = Math.max(pr.bottom + 6, toolBottom + 8);
    if (top + wr.height > window.innerHeight - 8) top = Math.max(8, (pr.top || toolBottom) - wr.height - 6);
    w.style.left = Math.round(left) + 'px';
    w.style.top = Math.round(top) + 'px';
    if (pill) pill.setAttribute('aria-expanded', 'true');
    const strip = w.querySelector('.fr-pj-strip');
    const curBtn = w.querySelector('.fr-pj-item.cur');
    if (curBtn && strip) curBtn.scrollIntoView({ inline: 'center', block: 'nearest' });
    // fill thumbs lazily
    const thumbs = [...w.querySelectorAll('.fr-pj-item')];
    let i = 0;
    const pump = () => {
      const t0 = performance.now();
      while (i < thumbs.length && performance.now() - t0 < 8) {
        const b = thumbs[i++], pg = n.pages[+b.dataset.pj], img = b.querySelector('img');
        try {
          if (window.V21eq && typeof V21eq.visiblePage === 'function') {
            /* reuse eq's canvas if possible via drawPageContent */
          }
          const c = document.createElement('canvas'), W = 64, H = Math.round(W * (typeof PAGE_H === 'number' ? PAGE_H : 1430) / (typeof PAGE_W === 'number' ? PAGE_W : 1000));
          c.width = W * 2; c.height = H * 2;
          const ctx = c.getContext('2d');
          ctx.scale(c.width / (typeof PAGE_W === 'number' ? PAGE_W : 1000), c.height / (typeof PAGE_H === 'number' ? PAGE_H : 1430));
          if (typeof drawPageContent === 'function') drawPageContent(ctx, n, pg);
          img.src = c.toDataURL('image/jpeg', 0.7);
        } catch (_) {}
      }
      if (i < thumbs.length && !w.hidden) requestAnimationFrame(pump);
    };
    requestAnimationFrame(pump);
    w.onclick = ev => {
      if (ev.target.closest('[data-pj="close"]')) { closePageJump(); return; }
      if (ev.target.closest('[data-pj="all"]')) {
        closePageJump();
        try { if (window.V21eq && V21eq.openThumbs) V21eq.openThumbs(); } catch (_) {}
        return;
      }
      const b = ev.target.closest('[data-pj]'); if (!b || b.dataset.pj === 'close') return;
      const pi = +b.dataset.pj;
      closePageJump();
      try {
        if (window.V21eq && V21eq.jumpTo) V21eq.jumpTo(pi);
        else if (typeof scrollToPage === 'function') scrollToPage(pi);
      } catch (_) {}
      updatePagePill();
    };
  }
  function mountPagePill() {
    if (document.getElementById('frPagePill')) { updatePagePill(); return; }
    const title = document.getElementById('noteTitle'); if (!title) return;
    const pill = document.createElement('button');
    pill.id = 'frPagePill'; pill.type = 'button'; pill.hidden = true;
    pill.setAttribute('aria-expanded', 'false');
    title.after(pill);
    pill.addEventListener('click', ev => {
      ev.preventDefault(); ev.stopPropagation();
      const w = document.getElementById('frPageJump');
      if (w && !w.hidden) closePageJump(); else openPageJump();
    });
    document.addEventListener('pointerdown', ev => {
      const w = document.getElementById('frPageJump');
      if (!w || w.hidden) return;
      if (w.contains(ev.target) || ev.target.id === 'frPagePill') return;
      closePageJump();
    }, true);
    const pages = document.getElementById('pages');
    if (pages && !pages._frPill) {
      pages._frPill = true;
      pages.addEventListener('scroll', () => updatePagePill(), { passive: true });
    }
    updatePagePill();
  }
  function installPageJump() {
    if (document._frPageJump) return;
    document._frPageJump = true;
    const hook = (name, wrap) => {
      if (typeof window[name] !== 'function' || window[name]['_fr' + name]) return;
      const _f = window[name];
      window[name] = function () { const r = _f.apply(this, arguments); try { wrap(); } catch (_) {} return r; };
      window[name]['_fr' + name] = true;
    };
    hook('buildPages', () => { mountPagePill(); updatePagePill(); });
    hook('openNote', () => { closePageJump(); setTimeout(() => { mountPagePill(); updatePagePill(); }, 40); });
    mountPagePill();
    updatePagePill();
  }

  /* ===================== 4. Duplicate quote ===================== */
  function collectInk(pg, box) {
    const inR = (x, y) => x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
    const cy = s => { const pts = s.points || []; if (!pts.length) return 0; let y = 0; pts.forEach(p => y += p[1]); return y / pts.length; };
    const cx = s => { const pts = s.points || []; if (!pts.length) return 0; let x = 0; pts.forEach(p => x += p[0]); return x / pts.length; };
    const strokes = (pg.strokes || []).filter(s => inR(cx(s), cy(s))).map(s => JSON.parse(JSON.stringify(s)));
    const texts = (pg.texts || []).filter(t => inR(t.x, t.y)).map(t => JSON.parse(JSON.stringify(t)));
    const images = (pg.images || []).filter(im => inR((im.x || 0) + (im.w || 0) / 2, (im.y || 0) + (im.h || 0) / 2)).map(im => JSON.parse(JSON.stringify(im)));
    return { strokes, texts, images };
  }
  function placeInk(pg, pack, dy, newIdFn) {
    const nid = newIdFn || (p => (typeof uid === 'function' ? uid(p) : p + Math.random().toString(36).slice(2, 8)));
    (pack.strokes || []).forEach(s => {
      s.id = nid('s');
      s.points = (s.points || []).map(p => { const q = p.slice(); q[1] += dy; return q; });
      s.bb = null;
      pg.strokes = pg.strokes || []; pg.strokes.push(s);
    });
    (pack.texts || []).forEach(t => { t.id = nid('t'); t.y += dy; pg.texts = pg.texts || []; pg.texts.push(t); });
    (pack.images || []).forEach(im => { im.id = nid('im'); im.y = (im.y || 0) + dy; pg.images = pg.images || []; pg.images.push(im); });
  }
  function quoteLabel(q, n) {
    const typed = q && q.typed || {};
    const cust = typed.customer || typed.c || typed['customer:0'] || '';
    const name = String(cust || (n && n.title) || q.qnum || 'Quote').replace(/\s*\(Copy\)\s*$/i, '').trim() || 'Quote';
    return name + ' (Copy)';
  }
  function duplicateQuote(pi, id) {
    const ed = window.V21ed, em = window.V21em || window.V21en;
    const n = typeof curNote === 'function' ? curNote() : null;
    if (!ed || !n || !n.pages[pi] || !n.pages[pi].qsheet) return null;
    const pg = n.pages[pi], q = (pg.qsheet.quotes || []).find(x => x.id === id);
    if (!q) return null;
    const L = ed.qLayout(q);
    const ink = collectInk(pg, { x: L.x, y: L.y, w: L.w, h: L.h || ed.qH(q) });
    const r = ed.addQuote(pi);
    if (!r) return null;
    const npg = n.pages[r.pi], nq = npg.qsheet.quotes.find(x => x.id === r.id);
    if (!nq) return r;
    const keepId = nq.id, keepY = nq.y;
    const cloned = JSON.parse(JSON.stringify(q));
    delete cloned.id; delete cloned.y; delete cloned.qnum; delete cloned.date; delete cloned.dateEdited;
    Object.assign(nq, cloned, { id: keepId, y: keepY });
    if (em && em.todayStr) nq.date = em.todayStr(new Date());
    else nq.date = new Date().toLocaleDateString('en-US');
    nq.dateEdited = true;
    if (em && em.nextQnum) nq.qnum = em.nextQnum(new Date());
    else nq.qnum = 'Q-copy';
    const NL = ed.qLayout(nq);
    const dy = NL.y - L.y;
    placeInk(npg, ink, dy);
    try { if (em && em.ensureMeta) em.ensureMeta(nq, n, { fresh: false }); } catch (_) {}
    try { saveNote(n, true); } catch (_) {}
    try { if (typeof buildPages === 'function') buildPages(); } catch (_) {}
    try { if (window.V21eq && V21eq.jumpTo) V21eq.jumpTo(r.pi); } catch (_) {}
    const label = quoteLabel(q, n);
    try { toast('Duplicated as ' + (nq.qnum || label) + ' · ' + label, 2400); } catch (_) {}
    return { pi: r.pi, id: nq.id, qnum: nq.qnum, label, date: nq.date };
  }
  function installQuoteDup() {
    if (typeof v7OverlayHook === 'function' && !v7OverlayHook._frDup) {
      const _ov = v7OverlayHook;
      v7OverlayHook = function (pi) {
        const r = _ov.apply(this, arguments);
        try {
          const n = typeof curNote === 'function' ? curNote() : null;
          const rec = typeof pageEls !== 'undefined' && pageEls[pi];
          const pg = n && n.pages[pi];
          if (!rec || !pg || !pg.qsheet || !window.V21ed) return r;
          if (typeof sealed === 'function' ? sealed(n) : (typeof isSealed === 'function' && isSealed(n))) return r;
          rec.ov.querySelectorAll('.qs-dup').forEach(b => b.remove());
          const s = (typeof S !== 'undefined' && S.scale) || 1;
          (pg.qsheet.quotes || []).forEach((q, i) => {
            const L = V21ed.qLayout(q);
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'qs-ui qs-dup';
            b.dataset.q = q.id;
            b.textContent = 'Duplicate';
            b.title = 'Duplicate this quote with a fresh number and date';
            b.setAttribute('aria-label', 'Duplicate quote ' + (i + 1));
            b.style.left = ((L.x + L.w) * s - 188) + 'px';
            b.style.top = ((L.y + 4) * s) + 'px';
            rec.ov.append(b);
          });
        } catch (e) { console.warn('v21fr quote dup overlay', e); }
        return r;
      };
      v7OverlayHook._frDup = true;
    }
    if (!document._frQuoteDup) {
      document._frQuoteDup = true;
      const pages = document.getElementById('pages');
      if (pages) pages.addEventListener('click', ev => {
        const b = ev.target.closest && ev.target.closest('.qs-ui.qs-dup'); if (!b) return;
        ev.preventDefault(); ev.stopPropagation();
        const page = b.closest('.page[data-pi]'); if (!page) return;
        duplicateQuote(+page.dataset.pi, b.dataset.q);
      }, true);
    }
    try { if (typeof buildPages === 'function' && typeof curNote === 'function' && curNote()) buildPages(); } catch (_) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installHooks);
  else installHooks();

  window.V21fr = {
    version: VERSION, ENTRY, fixBuilder, shellPalette, syncFades, bindFriendlyDrag,
    duplicateCurrentTemplate, renameCurrentTemplate, copyName, openTplRename,
    enrichLasso, frLassoDelete, moveLassoGroup,
    updatePagePill, openPageJump, closePageJump, mountPagePill,
    duplicateQuote, quoteLabel
  };
})();
