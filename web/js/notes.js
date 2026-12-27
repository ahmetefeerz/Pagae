/* Lumen 0.5 - annotation tools (pen, pencil, highlighter, eraser, shapes, sticky notes), undo/redo, the annotation list with
 * filters / grouping / search, colour meanings, summaries of highlights and export / import. Sits on top of L.app. */
(function () {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const show = (id) => $(id).classList.remove('hidden'), hide = (id) => $(id).classList.add('hidden');
  const chain = (name, fn) => { const o = A.hooks[name]; A.hooks[name] = (...a) => { if (o) o(...a); fn(...a); }; };
  const annots = () => A.annots, viewer = () => A.viewer;
  const typeName = (a) => (a.type === 'shape' ? { rect: 'Rectangle', ellipse: 'Circle', line: 'Line', arrow: 'Arrow' }[a.shape] || (L.TPL && L.TPL.label(a.shape)) || 'Shape' : a.type === 'ink' ? ({ pen: 'Pen', pencil: 'Pencil', hi: 'Highlighter pen' }[a.tool] || 'Drawing') : L.ANNOT_TYPES[a.type] || a.type);
  const meaningOf = (a) => (a.type === 'ink' || a.type === 'shape' ? '' : L.meaning(a.color));
  const colorName = (c) => L.meaning(c) || c[0].toUpperCase() + c.slice(1);

  // ---- tool bar ----------------------------------------------------------------------------------
  const st = { tool: 'pen', color: 'black', width: 4, op: 1, dash: false, auto: false, on: false };
  const SHAPES = ['rect', 'ellipse', 'line', 'arrow'];
  function buildColors() {
    $('dr-colors').innerHTML = L.DRAW_COLORS.map((c) => `<button class="dot${c === st.color ? ' on' : ''}" data-c="${c}" style="--c:${L.HL_COLORS[c]}" aria-label="${colorName(c)}"></button>`).join('') + '<input id="dr-op" type="range" min="25" max="100" value="100" aria-label="Opacity">';
    $('dr-op').value = String(Math.round(st.op * 100));
  }
  const target = () => (A.mode === 'book' ? A.reader : viewer());
  function push() { const t = target(); if (t) t.setTool(st.on ? st.tool : null, { color: st.color, width: st.width, op: st.op, dash: st.dash, auto: st.auto }); }
  function paintBar() {
    for (const b of document.querySelectorAll('#draw-bar [data-t]')) b.classList.toggle('on', b.dataset.t === st.tool);
    const drawing = st.tool !== 'hand' && st.tool !== 'eraser' && st.tool !== 'note' && st.tool !== 'sel' && st.tool !== 'text', shape = SHAPES.includes(st.tool) || (L.TPL && L.TPL.isTpl(st.tool));
    $('dr-shapes').classList.toggle('hidden', false); $('dr-colors').classList.toggle('hidden', !drawing && st.tool !== 'note');
    $('dr-w').classList.toggle('hidden', !drawing || st.tool === 'note'); $('dr-dash').classList.toggle('hidden', !shape);
    $('dr-op').classList.toggle('hidden', st.tool === 'note');
    for (const b of document.querySelectorAll('#dr-w button')) b.classList.toggle('on', parseInt(b.dataset.w, 10) === st.width);
    $('dr-dash').setAttribute('aria-pressed', String(st.dash)); $('dr-auto').setAttribute('aria-pressed', String(st.auto)); $('dr-tpl').classList.toggle('on', !!(L.TPL && L.TPL.isTpl(st.tool))); history();
  }
  function history() { const a = annots(); $('dr-undo').disabled = !(a && a.canUndo); $('dr-redo').disabled = !(a && a.canRedo); }
  function setTool(t) {
    st.tool = t; if (t === 'sel') A.toast('Tap a drawing, shape or note to select it. Drag to move, drag a handle to resize.', 3200);
    if (t === 'hi' && (st.color === 'black' || st.color === 'white')) st.color = 'yellow';
    if ((t === 'pen' || t === 'pencil') && st.color === 'yellow' && st.hiAuto) st.color = 'black';
    st.hiAuto = t === 'hi'; if (t === 'hi' && st.op === 1) st.op = 0.5; buildColors(); push(); paintBar();
  }
  function openDraw() {
    if (!target() || !A.mode) return;
    if (A.mode === 'viewer' && viewer().rot) return A.toast('Rotate the pages back to the original orientation to draw.', 3200);
    st.on = true; hide('hl-bar'); A.setChrome(false); show('draw-bar'); fab(); $('dr-pages').classList.toggle('hidden', A.mode !== 'book'); buildColors(); push(); paintBar(); pageLbl();
  }
  function fab() { const b = $('book-pen'); if (!b) return; const show = !!(A.current && A.mode === 'book' && !st.on); b.classList.toggle('hidden', !show); const q = $('ask-fab'); if (q) q.classList.toggle('hidden', !(A.current && !st.on)); rest(); }
  /** 3.1: where the round buttons wait when nobody has moved them: on the table under the page, not on its corners. While the bars are out they stand above the bars. */
  function rest() {
    let up = 118; const r = A.reader, h = $('bottom').classList.contains('off') ? 10 : $('bottom').offsetHeight + 6;
    if (A.mode === 'book' && r && r.src && r.mode === 'focus') { const l = r.layout(); up = Math.max(h, Math.min(118, Math.round(innerHeight - (l.y + l.ph) / r.dpr - 70))); }
    document.documentElement.style.setProperty('--fab-up', up + 'px');
  }
  /** 3.1: the outer edge of a page is where a leaf is taken, and Android reads a pull from there as "back". The bottom corners are kept for
   *  the book (the system allows 200 dp at each side); back still works from the rest of the edge. */
  let guard = '';
  function edge() {
    const N = window.LumenNative; if (!N || !N.edgeGuard) return; let a = 0, b = 0; const r = A.reader;
    if (A.current && A.mode === 'book' && r && r.src && r.layout) { const l = r.layout(); b = Math.round((l.y + l.ph) / r.dpr) + 8; a = b - 200; }
    const k = a + ':' + b; if (k === guard) return; guard = k; try { N.edgeGuard(a, b); } catch (e) { /* not in the app */ }
  }
  addEventListener('resize', () => setTimeout(() => { edge(); rest(); }, 200)); A.restFabs = rest;
  A.fab = fab; { const b = document.getElementById('book-pen'); if (b) b.onclick = openDraw; }
  function pageLbl() { fab(); edge(); const r = A.reader; if (A.mode === 'book' && r && r.src) $('dr-pg').textContent = r.pageNumber + ' / ' + (r.pages || r.count); }
  A.hooks.pageChanged = pageLbl;
  chain('opened', () => setTimeout(fab, 60)); chain('closed', () => setTimeout(() => { fab(); edge(); }, 0));
  function closeDraw() { st.on = false; setTimeout(fab, 0); if (viewer()) viewer().setTool(null); if (A.reader) A.reader.setTool(null); hide('draw-bar'); if (A.mode) A.setChrome(true); }
  for (const b of document.querySelectorAll('.js-draw')) b.onclick = openDraw;
  $('draw-bar').addEventListener('click', (e) => {
    const t = e.target.closest('[data-t]'); if (t) return setTool(t.dataset.t);
    const w = e.target.closest('#dr-w button'); if (w) { st.width = parseInt(w.dataset.w, 10); push(); return paintBar(); }
    const c = e.target.closest('#dr-colors .dot'); if (c) { st.color = c.dataset.c; buildColors(); push(); return; }
    if (e.target.closest('#dr-dash')) { st.dash = !st.dash; push(); return paintBar(); }
    if (e.target.closest('#dr-auto')) { st.auto = !st.auto; push(); paintBar(); return A.toast(st.auto ? 'Auto shape on: rough lines, circles and boxes are cleaned up.' : 'Auto shape off.', 2200); }
    if (e.target.closest('#dr-undo')) { annots() && annots().undo(); return; }
    if (e.target.closest('#dr-redo')) { annots() && annots().redo(); return; }
    if (e.target.closest('#dr-fx')) { L.PenFx.set(!L.PenFx.on); if (A.reader) A.reader.rerender(); return; }
    if (e.target.closest('#dr-prev')) { A.reader && A.reader.go(false); setTimeout(pageLbl, 600); return; }
    if (e.target.closest('#dr-next')) { A.reader && A.reader.go(true); setTimeout(pageLbl, 600); return; }
    if (e.target.closest('#dr-done')) closeDraw();
  });
  $('draw-bar').addEventListener('input', (e) => { if (e.target.id === 'dr-op') { st.op = parseInt(e.target.value, 10) / 100; push(); } });
  $('o-readonly') && $('o-readonly').addEventListener('click', () => { if (st.on) closeDraw(); });
  chain('opened', () => { if (st.on) closeDraw(); });
  chain('closed', () => { if (st.on) { st.on = false; hide('draw-bar'); } hide('note-sheet'); hide('an-sheet'); });

  // ---- sticky notes ------------------------------------------------------------------------------
  let noteCtx = null;
  function noteColors(sel) { $('nt-colors').innerHTML = L.TEXT_COLORS.concat(['pink']).map((c) => `<button class="dot${c === sel ? ' on' : ''}" data-c="${c}" style="--c:${L.HL_COLORS[c]}" aria-label="${colorName(c)}"></button>`).join(''); }
  function openNote(ctx) { noteCtx = ctx; $('nt-title').textContent = (ctx.a ? L.i18n.t('Note · page {0}', 'Not · sayfa {0}') : L.i18n.t('New note · page {0}', 'Yeni not · sayfa {0}')).replace('{0}', (ctx.a ? ctx.a.page : ctx.page) + 1); $('nt-text').value = ctx.a ? ctx.a.text || '' : ''; noteColors(ctx.color); $('nt-del').classList.toggle('hidden', !ctx.a); show('note-sheet'); setTimeout(() => $('nt-text').focus(), 150); }
  A.hooks.noteAt = (page, x, y) => openNote({ page, x, y, color: 'yellow' });
  A.hooks.noteOpen = (a) => openNote({ a, color: a.color });
  $('nt-colors').addEventListener('click', (e) => { const d = e.target.closest('.dot'); if (!d || !noteCtx) return; noteCtx.color = d.dataset.c; noteColors(noteCtx.color); });
  $('nt-close').onclick = () => hide('note-sheet');
  $('note-sheet').addEventListener('click', (e) => { if (e.target === $('note-sheet')) hide('note-sheet'); });
  $('nt-save').onclick = () => {
    const text = $('nt-text').value.trim(), c = noteCtx; hide('note-sheet'); if (!c || !annots()) return;
    if (c.a) annots().update(c.a.id, { text, color: c.color }); else if (text) annots().add({ page: c.page, type: 'note', x: Math.round(c.x * 10000) / 10000, y: Math.round(c.y * 10000) / 10000, color: c.color, text });
    else A.toast('Write something to save the note.', 1600);
  };
  $('nt-del').onclick = () => { if (noteCtx && noteCtx.a) annots().remove(noteCtx.a.id); hide('note-sheet'); };

  // ---- annotation list -----------------------------------------------------------------------------
  const F = { type: 'all', color: null, q: '', group: 'page' };
  const TYPES = [['all', 'All'], ['hl', 'Highlights'], ['ul', 'Underlines'], ['st', 'Strikethrough'], ['note', 'Notes'], ['draw', 'Drawings']];
  const matchType = (a) => F.type === 'all' || (F.type === 'draw' ? a.type === 'ink' || a.type === 'shape' : a.type === F.type);
  const filtered = () => (annots() ? annots().all() : []).filter((a) => matchType(a) && (!F.color || a.color === F.color) && (!F.q || ((a.text || '') + ' ' + typeName(a) + ' ' + colorName(a.color)).toLowerCase().includes(F.q)));
  const summary = (a) => a.text || (a.type === 'ink' || a.type === 'shape' ? typeName(a) : '(no text)');
  function renderList() {
    const all = annots() ? annots().all() : [], list = filtered(), used = [...new Set(all.map((a) => a.color))];
    $('an-types').innerHTML = TYPES.map(([k, n]) => `<button data-k="${k}" class="${F.type === k ? 'on' : ''}">${n}</button>`).join('');
    $('an-cols').innerHTML = used.length > 1 || F.color ? used.map((c) => `<button data-c="${c}" class="${F.color === c ? 'on' : ''}" style="--c:${L.HL_COLORS[c] || '#ccc'}"><i></i>${esc(colorName(c))}</button>`).join('') : '';
    $('an-count').textContent = list.length === all.length ? L.i18n.t('Items: {0}', '{0} öğe').replace('{0}', all.length) : `${list.length} of ${all.length}`;
    $('an-empty').textContent = list.length ? '' : (all.length ? 'Nothing matches these filters.' : 'No annotations yet. In the PDF viewer, select text to highlight it, or open Tools → Draw & annotate for pens, shapes and sticky notes.');
    const groups = new Map(), keyOf = (a) => (F.group === 'color' ? colorName(a.color) : F.group === 'date' ? new Date(a.t || 0).toLocaleDateString() : 'Page ' + (a.page + 1));
    const ord = F.group === 'date' ? list.slice().sort((a, b) => (b.t || 0) - (a.t || 0)) : F.group === 'color' ? list.slice().sort((a, b) => (a.color < b.color ? -1 : a.color > b.color ? 1 : a.page - b.page)) : list;
    for (const a of ord) { const k = keyOf(a); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(a); }
    $('an-list').innerHTML = [...groups].map(([k, items]) => `<div class="an-grp">${esc(k)}</div>` + items.map((a) => `<div class="hl-item" data-id="${a.id}" data-p="${a.page}" style="--c:${L.HL_COLORS[a.color] || L.HL_COLORS.yellow}"><i></i><div><small><b>${esc(typeName(a))}</b> · page ${a.page + 1}${meaningOf(a) ? ' · ' + esc(meaningOf(a)) : ''}</small>${a.text ? `<p>${esc(a.text)}</p>` : ''}</div><button data-del="${a.id}" aria-label="Delete"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg></button></div>`).join('')).join('');
    $('an-sumbox').classList.add('hidden');
  }
  const openList = () => { if (!annots()) return; renderList(); show('an-sheet'); };
  for (const b of document.querySelectorAll('.js-hl')) b.onclick = openList;
  chain('closed', () => { F.type = 'all'; F.color = null; F.q = ''; $('an-q').value = ''; });
  A.hooks.annotChange = () => { if (st.on) history(); if (!$('an-sheet').classList.contains('hidden')) renderList(); };
  $('an-close').onclick = () => hide('an-sheet');
  $('an-sheet').addEventListener('click', (e) => { if (e.target === $('an-sheet')) hide('an-sheet'); });
  $('an-types').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { F.type = b.dataset.k; renderList(); } });
  $('an-cols').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { F.color = F.color === b.dataset.c ? null : b.dataset.c; renderList(); } });
  $('an-group').onchange = (e) => { F.group = e.target.value; renderList(); };
  let qT = 0; $('an-q').addEventListener('input', (e) => { clearTimeout(qT); qT = setTimeout(() => { F.q = e.target.value.trim().toLowerCase(); renderList(); }, 140); });
  $('an-list').addEventListener('click', (e) => {
    const del = e.target.closest('[data-del]'); if (del) { e.stopPropagation(); annots().remove(del.dataset.del); return; }
    const it = e.target.closest('.hl-item'); if (!it) return; hide('an-sheet'); const p = parseInt(it.dataset.p, 10);
    if (A.jumpTo) A.jumpTo(p, true); else if (A.mode === 'viewer') viewer().goTo(p, true); else A.reader.goTo(p);
    const a = annots().items.find((x) => x.id === it.dataset.id); if (a && a.type === 'note' && A.mode === 'viewer') setTimeout(() => A.hooks.noteOpen(a), 500);
  });

  // ---- summaries, export, import --------------------------------------------------------------------
  $('an-sum').onclick = () => {
    const texts = filtered().filter((a) => a.text && a.type !== 'note').map((a) => a.text.replace(/\s+/g, ' ').trim()), box = $('an-sumbox');
    const joined = texts.join('. ').replace(/\.\s*\./g, '.'); box.classList.remove('hidden');
    if (joined.length < 60 || !L.Efai) { box.textContent = 'Highlight a few passages first - Efai needs a little text to summarize.'; return; }
    const r = L.Efai.summarizeLocal(joined, 5); if (!r) { box.textContent = 'Too little text to summarize.'; return; }
    box.innerHTML = '<strong>Key points from your highlights</strong><ul>' + r.bullets.map((b) => `<li>${esc(b)}</li>`).join('') + '</ul>' + (r.keywords.length ? '<div class="chips">' + r.keywords.map((k) => `<span class="chip">${esc(k)}</span>`).join('') + '</div>' : '') + '<p class="note">Built on this phone from the text you highlighted.</p>';
  };
  function markdown() {
    const rec = A.current, list = filtered(); const lines = [`# ${rec ? rec.title : 'Notes'}`, `_Pagae notes · ${new Date().toLocaleDateString()}_`, ''];
    let page = -1;
    for (const a of list.slice().sort((x, y) => x.page - y.page)) {
      if (a.page !== page) { page = a.page; lines.push('', `## Page ${page + 1}`); }
      const m = meaningOf(a), tag = m ? ` _[${m}]_` : '';
      if (a.type === 'note') lines.push(`- **Note:** ${a.text}${tag}`);
      else if (a.type === 'hl' || a.type === 'ul' || a.type === 'st') lines.push(`- ${a.type === 'st' ? '~~' : ''}“${a.text || '…'}”${a.type === 'st' ? '~~' : ''}${tag}`);
      else lines.push(`- (${typeName(a)})${tag}`);
    }
    return lines.join('\n');
  }
  function share(name, mime, text) {
    if (!text) return;
    try { if (window.LumenNative && window.LumenNative.shareText) { window.LumenNative.shareText(name, text); return; } } catch (e) { /* fall through */ }
    if (navigator.share) { navigator.share({ title: name, text }).catch(() => {}); return; }
    const url = URL.createObjectURL(new Blob([text], { type: mime })), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  $('an-md').onclick = () => { if (!filtered().length) return A.toast('Nothing to share yet.'); share((A.current ? A.current.title : 'lumen') + '-notes.md', 'text/markdown', markdown()); };
  $('an-json').onclick = () => { const a = annots(); if (!a || !a.items.length) return A.toast('Nothing to back up yet.'); share((A.current ? A.current.title : 'lumen') + '-annotations.json', 'application/json', JSON.stringify({ app: 'lumen', v: 1, book: A.current && A.current.title, pages: A.current && A.current.pages, items: a.items }, null, 1)); };
  $('an-imp').onclick = () => $('an-file').click();
  $('an-file').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const j = JSON.parse(await f.text()); if (!j || !Array.isArray(j.items)) throw new Error('not a Pagae backup'); const src = A.viewer && A.mode === 'viewer' ? A.viewer.count : A.reader && A.reader.count; const n = annots().merge(j.items, src || 0); A.toast(n ? L.i18n.t('Notes and highlights imported: {0}', 'İçe aktarılan not ve vurgu: {0}').replace('{0}', n) : 'Nothing new to import.'); }
    catch (err) { A.toast('Could not read that file: ' + err.message, 3600); }
  };
  // pasting a backup as text is not supported; the backup is shared as text from "Export" and saved as a .json file by the user.

  // ---- highlight colour meanings (Settings) -----------------------------------------------------------
  function buildMeanings() {
    $('meanings').innerHTML = L.TEXT_COLORS.map((c) => `<label style="--c:${L.HL_COLORS[c]}"><i></i><input data-c="${c}" maxlength="28" value="${esc(L.meaning(c))}" aria-label="Meaning of ${c}" placeholder="${esc(L.MEANING_DEFAULT[c])}"></label>`).join('');
  }
  buildMeanings();
  $('meanings').addEventListener('change', (e) => { const i = e.target.closest('input'); if (i) { L.setMeaning(i.dataset.c, i.value); if (!i.value.trim()) i.value = ''; } });
  A.notes = { openDraw, closeDraw, setTool, state: st, openList, renderList, filters: F, markdown };
})();
