/* PDF editor objects: text boxes and inserted pictures / signatures.
   Objects are normal annotations (type 'text' / 'img') so they get undo / redo, autosave, the annotation list, the 3D book
   textures and the "Notes -> PDF" export for free. Geometry is stored per page: x, y = top-left corner and w = width, all as a
   fraction of the page; text size is in the same 1000-unit space the pen strokes use, so everything scales with the page. */
(() => {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en) => L.i18n.t(en);
  const FONT = { sans: 'PgSans', serif: 'PgSerif', mono: 'PgMono' }, FILE = { sans: 'LiberationSans', serif: 'LiberationSerif', mono: 'LiberationMono' };
  const COLORS = ['#111111', '#d92d20', '#1d4ed8', '#15803d', '#b45309', '#7e22ce', '#ffffff'];
  const LH = 1.25, KEY = 'lumen.tbdef', SIG = 'lumen.sig';
  L.ANNOT_TYPES.text = 'Text'; L.ANNOT_TYPES.img = 'Image';
  let def = { font: 'sans', size: 22, b: 0, i: 0, u: 0, color: '#111111', align: 'left' };
  try { Object.assign(def, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* defaults */ }
  const saveDef = () => { try { localStorage.setItem(KEY, JSON.stringify(def)); } catch (e) { /* ignore */ } };
  let sel = null, editId = null, drag = null, tap = null, fresh = null;
  const V = () => (A.mode === 'viewer' ? A.viewer : null), AN = () => A.annots;
  const isObj = (a) => a && (a.type === 'text' || a.type === 'img');

  // ---- shared geometry (viewer, book texture, PDF) ------------------------------------------------
  /** wrap text into lines; measure(str) -> width in the same unit as maxW */
  function wrap(txt, measure, maxW) {
    const out = [];
    for (const para of String(txt).split('\n')) {
      let line = '';
      for (const w of para.split(/(\s+)/)) {
        if (!w) continue; const t = line + w;
        if (measure(t.trimEnd()) <= maxW || !line.trim()) { line = t; while (measure(line) > maxW && line.length > 1) { let k = line.length - 1; while (k > 1 && measure(line.slice(0, k)) > maxW) k--; out.push(line.slice(0, k)); line = line.slice(k); } }
        else { out.push(line.trimEnd()); line = w.trimStart(); }
      }
      out.push(line.trimEnd());
    }
    return out;
  }
  const fkey = (a) => a.font + (a.b ? 'B' : '') + (a.i ? 'I' : '');
  const css = (a) => `font-family:${FONT[a.font] || FONT.sans},sans-serif;font-weight:${a.b ? 700 : 400};font-style:${a.i ? 'italic' : 'normal'};text-decoration:${a.u ? 'underline' : 'none'};color:${a.color};text-align:${a.align || 'left'}`;

  // ---- 3D book texture ----------------------------------------------------------------------------------
  const imgs = new Map();
  function imgOf(a) {
    let m = imgs.get(a.id); if (m && m.src === a.src) return m.el.complete ? m.el : null;
    const el = new Image(); el.onload = () => { if (A.reader && A.mode === 'book') A.reader.refreshPage(a.page); }; el.src = a.src; imgs.set(a.id, { src: a.src, el }); return el.complete ? el : null;
  }
  function paint(g, a, W, H) {
    g.save(); g.globalCompositeOperation = 'source-over'; const x = a.x * W, y = a.y * H, w = a.w * W;
    if (a.type === 'img') { const im = imgOf(a); if (im) { const h = w * (a.asp || 1); g.translate(x + w / 2, y + h / 2); g.rotate((a.rot || 0) * Math.PI / 180); g.drawImage(im, -w / 2, -h / 2, w, h); } g.restore(); return; }
    const px = a.size * W / 1000; g.font = `${a.i ? 'italic ' : ''}${a.b ? 'bold ' : ''}${px}px ${FONT[a.font] || FONT.sans}`; g.textBaseline = 'alphabetic'; g.fillStyle = a.color;
    const lines = wrap(a.txt || '', (s) => g.measureText(s).width, w), h = lines.length * px * LH;
    g.translate(x + w / 2, y + h / 2); g.rotate((a.rot || 0) * Math.PI / 180);
    lines.forEach((ln, k) => { const lw = g.measureText(ln).width, lx = a.align === 'center' ? (w - lw) / 2 : a.align === 'right' ? w - lw : 0, ly = k * px * LH + px * (LH + 0.8) / 2 - h / 2 - px * 0.12; g.fillText(ln, lx - w / 2, ly); if (a.u && ln) g.fillRect(lx - w / 2, ly + px * 0.1, lw, Math.max(1, px * 0.06)); });
    g.restore();
  }

  // ---- PDF export ------------------------------------------------------------------------------------------------
  async function loadScript(src) { await new Promise((res, rej) => { const s = document.createElement('script'); s.src = new URL(src, document.baseURI).href; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); }); }
  /** embed the font variants the given annotations need; returns { key: PDFFont } */
  async function pdfFonts(doc, lib, items) {
    const need = [...new Set(items.filter((a) => a.type === 'text').map(fkey))], out = {}; if (!need.length) return out;
    if (!window.fontkit) await loadScript('vendor/fontkit.umd.min.js'); doc.registerFontkit(window.fontkit);
    for (const k of need) { const fam = k.replace(/[BI]+$/, ''), st = k.slice(fam.length), name = FILE[fam] + '-' + (st === 'BI' ? 'BoldItalic' : st === 'B' ? 'Bold' : st === 'I' ? 'Italic' : 'Regular') + '.ttf'; out[k] = await doc.embedFont(await (await fetch(new URL('vendor/fonts/' + name, document.baseURI).href)).arrayBuffer(), { subset: true }); }
    return out;
  }
  const hex = (lib, h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h) || [0, '111111'], n = parseInt(m[1], 16); return lib.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
  /** draw one text / image object onto a pdf-lib page. W, H = page size in points; X0, Y0 = crop-box origin */
  async function toPdf(doc, lib, pg, a, W, H, X0, Y0, fonts) {
    const th = (a.rot || 0) * Math.PI / 180, co = Math.cos(th), si = Math.sin(th);
    const place = (cx, cy, u, v) => ({ x: X0 + cx + u * co - v * si, y: Y0 + H - (cy + u * si + v * co) }); // centre (page pts, y down) + local offset (u right, v down)
    if (a.type === 'img') {
      const m = /^data:image\/(png|jpe?g);base64,(.*)$/.exec(a.src || ''); if (!m) throw new Error('image');
      const bin = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)), im = m[1] === 'png' ? await doc.embedPng(bin) : await doc.embedJpg(bin);
      const w = a.w * W, h = w * (a.asp || 1), p = place((a.x * W) + w / 2, (a.y * H) + h / 2, -w / 2, h / 2); pg.drawImage(im, { x: p.x, y: p.y, width: w, height: h, rotate: lib.degrees(-(a.rot || 0)) }); return;
    }
    const font = fonts[fkey(a)]; if (!font) throw new Error('font'); const sz = a.size * W / 1000, w = a.w * W, lines = wrap(a.txt || '', (s) => font.widthOfTextAtSize(s, sz), w), h = lines.length * sz * LH, cx = a.x * W + w / 2, cy = a.y * H + h / 2, col = hex(lib, a.color);
    lines.forEach((ln, k) => {
      if (!ln) return; const lw = font.widthOfTextAtSize(ln, sz), lx = a.align === 'center' ? (w - lw) / 2 : a.align === 'right' ? w - lw : 0, base = k * sz * LH + sz * (LH + 0.8) / 2 - sz * 0.12;
      const p = place(cx, cy, lx - w / 2, base - h / 2); pg.drawText(ln, { x: p.x, y: p.y, size: sz, font, color: col, rotate: lib.degrees(-(a.rot || 0)) });
      if (a.u) { const q = place(cx, cy, lx - w / 2 + lw, base - h / 2 + sz * 0.1); pg.drawLine({ start: { x: place(cx, cy, lx - w / 2, base - h / 2 + sz * 0.1).x, y: place(cx, cy, lx - w / 2, base - h / 2 + sz * 0.1).y }, end: q, thickness: Math.max(0.5, sz * 0.06), color: col }); }
    });
  }

  // ---- DOM objects in the PDF viewer ----------------------------------------------------------------------
  function build(a) {
    const d = document.createElement('div'); d.className = 'ob ' + (a.type === 'img' ? 'im' : 'tb'); d.dataset.id = a.id;
    const h = a.type === 'img' ? ` height:auto;` : '';
    d.style.cssText = `left:${a.x * 100}%;top:${a.y * 100}%;width:${a.w * 100}%;transform:rotate(${a.rot || 0}deg);${h}`;
    if (a.type === 'img') { const im = new Image(); im.src = a.src; im.draggable = false; im.alt = ''; d.appendChild(im); }
    else { d.style.cssText += `;font-size:calc(var(--pwn) * ${(a.size / 1000).toFixed(5)}px);line-height:${LH};` + css(a); d.textContent = a.txt || ''; }
    if (a.id === sel) decorate(d);
    return d;
  }
  function decorate(d) { d.classList.add('sel'); if (!d.querySelector('.rz')) d.insertAdjacentHTML('beforeend', '<i class="rt" aria-hidden="true"></i><i class="rz" aria-hidden="true"></i>'); }
  function render(viewer, i, el) {
    let layer = el.querySelector('.tbl'); if (!layer) { layer = document.createElement('div'); layer.className = 'tbl'; el.appendChild(layer); }
    for (const c of [...layer.children]) if (!c.classList.contains('editing')) c.remove();
    if (!viewer.annots) return; for (const a of viewer.annots.forPage(i)) if (isObj(a) && a.id !== editId) layer.appendChild(build(a));
  }
  const find = (id) => (AN() ? AN().items.find((x) => x.id === id) : null);
  const pageOf = (n) => n.closest('.vp');
  const rerender = (pg) => { const v = V(); if (v) v._drawHl(pg); };
  function select(id) { const old = sel; sel = id; const v = V(); if (v) { if (old) { const a = find(old); if (a) rerender(a.page); } if (id) { const a = find(id); if (a) rerender(a.page); } } bar(); }

  // pointer handling (delegated on the page stack)
  function onDown(e) {
    const v = V(); if (!v || v.tool !== 'text' || !e.isPrimary) return;
    const ob = e.target.closest && e.target.closest('.ob'), el = e.target.closest && e.target.closest('.vp');
    if (ob && ob.classList.contains('editing')) return;
    if (!el || el.classList.contains('vp-gap')) return;
    if (ob) {
      commitEdit(); const id = ob.dataset.id, a = find(id); if (!a) return; e.preventDefault(); const was = sel === id; if (!was) select(id);
      const node = el.querySelector(`.ob[data-id="${id}"]`) || ob, r = el.getBoundingClientRect(), t = e.target.classList;
      drag = { id, el, node, mode: t.contains('rz') ? 'rz' : t.contains('rt') ? 'rt' : 'move', a0: JSON.parse(JSON.stringify(a)), sx: e.clientX, sy: e.clientY, r, was, moved: false, pid: e.pointerId, patch: null };
      try { v.pagesEl.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } return;
    }
    tap = { x: e.clientX, y: e.clientY, t: performance.now(), el };
  }
  function onMove(e) {
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 9) tap = null;
    const d = drag; if (!d || e.pointerId !== d.pid) return; e.preventDefault();
    const dx = (e.clientX - d.sx) / d.r.width, dy = (e.clientY - d.sy) / d.r.height, a = d.a0, n = d.node; if (Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) > 4) d.moved = true; if (!d.moved) return;
    if (d.mode === 'move') { d.patch = { x: clamp(a.x + dx, -0.2, 1.1 - a.w * 0.3), y: clamp(a.y + dy, -0.1, 1.05) }; n.style.left = d.patch.x * 100 + '%'; n.style.top = d.patch.y * 100 + '%'; }
    else if (d.mode === 'rz') { const w = clamp(a.w + dx, 0.06, 1.2); d.patch = { w }; n.style.width = w * 100 + '%'; }
    else { const cx = d.r.left + (a.x + a.w / 2) * d.r.width, bh = n.offsetHeight / d.r.height, cy = d.r.top + (a.y + bh / 2) * d.r.height; let ang = Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI + 90; ang = ((ang + 540) % 360) - 180; if (Math.abs(ang) < 4) ang = 0; if (Math.abs(Math.abs(ang) - 90) < 4) ang = Math.sign(ang) * 90; d.patch = { rot: Math.round(ang) }; n.style.transform = `rotate(${d.patch.rot}deg)`; }
  }
  function onUp(e) {
    const d = drag; if (d && e.pointerId === d.pid) {
      drag = null; if (d.moved && d.patch) AN().update(d.id, d.patch); else if (!d.moved && d.was && find(d.id) && find(d.id).type === 'text') startEdit(d.id);
      bar(); return;
    }
    const t = tap; tap = null; const v = V(); if (!t || !v || v.tool !== 'text' || performance.now() - t.t > 450) return;
    if (editId || fresh) { commitEdit(); return; } if (sel) { select(null); return; }
    const i = parseInt(t.el.dataset.i, 10), pt = v._pagePt(e, t.el); startEdit(null, { page: i, x: clamp(pt[0] - 0.03, 0, 0.7), y: clamp(pt[1] - 0.012, 0, 0.95), el: t.el });
  }
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  // ---- editing ---------------------------------------------------------------------------------------------------
  function startEdit(id, nw) {
    const v = V(); if (!v) return; commitEdit(); let el, a;
    if (id) { a = find(id); if (!a) return; sel = id; editId = id; el = v.pages[a.page].el; }
    else { fresh = Object.assign({ type: 'text', page: nw.page, x: nw.x, y: nw.y, w: Math.min(0.5, 0.94 - nw.x), rot: 0, txt: '' }, def); editId = 'new'; a = fresh; el = nw.el; sel = null; }
    let layer = el.querySelector('.tbl'); if (!layer) { render(v, a.page, el); layer = el.querySelector('.tbl'); }
    if (id) rerender(a.page); const node = id ? (layer.querySelector(`.ob[data-id="${id}"]`) || null) : null;
    let n = node; if (!n) { n = build(Object.assign({ id: 'new' }, a)); layer.appendChild(n); } n.classList.add('editing'); n.dataset.id = id || 'new';
    n.contentEditable = 'plaintext-only'; if (n.contentEditable !== 'plaintext-only') n.contentEditable = 'true'; n.spellcheck = false; n.textContent = a.txt || ''; n.querySelectorAll('.rz,.rt').forEach((x) => x.remove());
    n.focus(); const r = document.createRange(); r.selectNodeContents(n); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    n.onblur = () => setTimeout(() => { if (editId && !document.activeElement.closest('#tx-bar')) commitEdit(); }, 120);
    n.onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); commitEdit(); } };
    bar();
  }
  function commitEdit() {
    if (!editId) return; const id = editId, v = V(); editId = null; const was = fresh; fresh = null;
    const node = v && v.pagesEl.querySelector(`.ob.editing`); let txt = node ? node.innerText.replace(/\n+$/, '') : ''; if (node) { node.onblur = null; node.contentEditable = 'false'; }
    if (was) { if (txt.trim()) { const a = AN().add(Object.assign(was, { txt, text: txt })); sel = a.id; } else { if (node) node.remove(); sel = null; } }
    else { const a = find(id); if (a) { if (!txt.trim()) { sel = null; AN().remove(id); } else if (txt !== a.txt) AN().update(id, { txt, text: txt }); else if (v) v._drawHl(a.page); } }
    if (v) v.refreshHighlights(); bar();
  }

  // ---- format bar -------------------------------------------------------------------------------------------------
  function cur() { return editId === 'new' ? fresh : (sel ? find(sel) : null); }
  function bar() {
    const v = V(), on = !!(v && v.tool === 'text'), b = $('tx-bar'); if (!b) return; b.classList.toggle('hidden', !on); if (v) v.root.classList.toggle('obj-on', on); if (!on) return;
    const a = cur(), isT = !a || a.type === 'text', src = a && a.type === 'text' ? a : def;
    b.classList.toggle('imgsel', !!a && a.type === 'img');
    for (const x of b.querySelectorAll('[data-f]')) x.classList.toggle('on', x.dataset.f === src.font);
    for (const x of b.querySelectorAll('[data-s]')) x.classList.toggle('on', !!src[x.dataset.s]);
    { const al = b.querySelector('#tx-al path'); if (al) al.setAttribute('d', { left: 'M4 6h16M4 10h10M4 14h16M4 18h10', center: 'M4 6h16M7 10h10M4 14h16M7 18h10', right: 'M4 6h16M10 10h10M4 14h16M10 18h10' }[src.align || 'left']); }
    { const db = $('draw-bar'); if (db) b.style.bottom = (db.offsetHeight + 2) + 'px'; }
    for (const x of b.querySelectorAll('.tdot')) x.classList.toggle('on', x.dataset.c === src.color);
    $('tx-size').textContent = Math.round(src.size * 612 / 1000 * 10) / 10 + ' pt'; $('tx-del').disabled = !a || editId === 'new'; $('tx-hint').textContent = a ? '' : T('Tap the page to type. Tap a text to move, resize or turn it.');
    for (const x of b.querySelectorAll('.t-only')) x.classList.toggle('hidden', !isT);
  }
  function fmt(patch) {
    const a = cur(); const text = !a || a.type === 'text';
    if (text) { Object.assign(def, patch); saveDef(); }
    if (!a) return bar();
    if (editId === 'new') { Object.assign(a, patch); const n = $('viewer').querySelector('.ob.editing'); if (n) { Object.assign(n.style, {}); n.style.cssText = n.style.cssText.replace(/font-size:[^;]+;?/, '') + `;font-size:calc(var(--pwn) * ${(a.size / 1000).toFixed(5)}px);` + css(a); } return bar(); }
    const n = $('viewer').querySelector(`.ob[data-id="${a.id}"]`); AN().update(a.id, patch);
    if (editId === a.id && n) { const na = find(a.id); n.style.cssText = n.style.cssText.replace(/font-size:[^;]+;?/, '') + `;font-size:calc(var(--pwn) * ${(na.size / 1000).toFixed(5)}px);` + css(na); n.style.transform = `rotate(${na.rot || 0}deg)`; }
    bar();
  }
  function buildBar() {
    const b = $('tx-bar'); if (!b || b.dataset.built) return; b.dataset.built = '1';
    b.innerHTML = `<div class="trow t-only"><div class="seg2">${['sans', 'serif', 'mono'].map((f) => `<button data-f="${f}" class="f-${f}">${f === 'sans' ? 'Sans' : f === 'serif' ? 'Serif' : 'Mono'}</button>`).join('')}</div>
      <button id="tx-m" class="dt" aria-label="Smaller text">A−</button><span id="tx-size" class="tsize">16 pt</span><button id="tx-p" class="dt" aria-label="Larger text">A+</button>
      <button data-s="b" class="dt" aria-label="Bold"><b>B</b></button><button data-s="i" class="dt" aria-label="Italic"><i>I</i></button><button data-s="u" class="dt" aria-label="Underline"><u>U</u></button></div>
      <div class="trow"><div class="tdots t-only">${COLORS.map((c) => `<button class="tdot" data-c="${c}" style="--c:${c}" aria-label="Colour ${c}"></button>`).join('')}</div>
      <button id="tx-al" class="dt t-only" aria-label="Alignment"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 10h10M4 14h16M4 18h10"/></svg></button><button id="tx-rl" class="dt" aria-label="Turn left"><svg viewBox="0 0 24 24"><path d="M5 9a8 8 0 1 1-1 6M5 4v5h5"/></svg></button><button id="tx-rr" class="dt" aria-label="Turn right"><svg viewBox="0 0 24 24"><path d="M19 9a8 8 0 1 0 1 6M19 4v5h-5"/></svg></button>
      <button id="tx-del" class="dt" aria-label="Delete"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg></button></div><p id="tx-hint" class="thint"></p>`;
    b.addEventListener('pointerdown', (e) => { if (!e.target.closest('select')) e.preventDefault(); });
    b.addEventListener('click', (e) => {
      const t = e.target.closest('button'); if (!t) return; const a = cur(), src = a && a.type === 'text' ? a : def;
      if (t.dataset.f) return fmt({ font: t.dataset.f }); if (t.dataset.s) return fmt({ [t.dataset.s]: src[t.dataset.s] ? 0 : 1 }); if (t.id === 'tx-al') return fmt({ align: { left: 'center', center: 'right', right: 'left' }[src.align || 'left'] }); if (t.dataset.c) return fmt({ color: t.dataset.c });
      if (t.id === 'tx-m') return fmt({ size: clamp(Math.round(src.size - 2), 8, 120) }); if (t.id === 'tx-p') return fmt({ size: clamp(Math.round(src.size + 2), 8, 120) });
      if (t.id === 'tx-rl' || t.id === 'tx-rr') { if (a && editId !== 'new') fmt({ rot: ((Math.round(((a.rot || 0) + (t.id === 'tx-rl' ? -15 : 15)) / 15) * 15 + 540) % 360) - 180 }); return; }
      if (t.id === 'tx-del' && a && editId !== 'new') { const id = a.id; sel = null; editId = null; AN().remove(id); bar(); }
    });
  }

  // ---- pictures and signatures -------------------------------------------------------------------------------
  const shrink = (file, max) => new Promise((res, rej) => {
    const im = new Image(), u = URL.createObjectURL(file); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); const png = file.type === 'image/png'; res({ src: c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.86), asp: c.height / c.width }); }; im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('image')); }; im.src = u;
  });
  function place(src, asp, w) {
    const v = V(); if (!v || !AN()) return; commitEdit(); const a = AN().add({ type: 'img', page: v.cur, x: (1 - w) / 2, y: 0.3, w, asp, rot: 0, src });
    sel = a.id; const t = document.querySelector('#draw-bar [data-t="text"]'); if (t && v.tool !== 'text') t.click(); v._drawHl(a.page); bar(); const n = v.pagesEl.querySelector(`.ob[data-id="${a.id}"]`); if (n) n.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  async function pickImage() {
    const f = await new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => res(i.files[0] || null); i.oncancel = () => res(null); i.click(); }); if (!f) return;
    try { const r = await shrink(f, 1100); place(r.src, r.asp, 0.4); } catch (e) { A.toast(T('Could not read that picture.')); }
  }
  // signature pad
  let pad = null;
  function openSig() {
    const s = $('sig-sheet'), c = $('sig-pad'), g = c.getContext('2d'); s.classList.remove('hidden'); c.width = 600; c.height = 240; g.clearRect(0, 0, 600, 240); pad = { ink: '#0b1f6b', pts: 0 };
    let saved = null; try { saved = L.kv.getItem(SIG); } catch (e) { /* ignore */ } $('sig-saved').classList.toggle('hidden', !saved);
  }
  function sigInit() {
    const c = $('sig-pad'); if (!c) return; let down = false, last = null;
    const pt = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * 600 / r.width, (e.clientY - r.top) * 240 / r.height]; };
    c.addEventListener('pointerdown', (e) => { down = true; last = pt(e); c.setPointerCapture(e.pointerId); e.preventDefault(); });
    c.addEventListener('pointermove', (e) => { if (!down) return; const p = pt(e), g = c.getContext('2d'); g.strokeStyle = pad.ink; g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(p[0], p[1]); g.stroke(); last = p; pad.pts++; e.preventDefault(); });
    c.addEventListener('pointerup', () => { down = false; }); c.addEventListener('pointercancel', () => { down = false; });
    $('sig-clear').onclick = () => { c.getContext('2d').clearRect(0, 0, 600, 240); pad.pts = 0; };
    $('sig-close').onclick = () => $('sig-sheet').classList.add('hidden');
    for (const b of document.querySelectorAll('#sig-ink button')) b.onclick = () => { pad.ink = b.dataset.c; for (const x of document.querySelectorAll('#sig-ink button')) x.classList.toggle('on', x === b); };
    $('sig-use').onclick = () => {
      if (!pad.pts) return A.toast(T('Sign inside the box first.'));
      const g = c.getContext('2d'), d = g.getImageData(0, 0, 600, 240).data; let x0 = 600, y0 = 240, x1 = 0, y1 = 0;
      for (let y = 0; y < 240; y++) for (let x = 0; x < 600; x++) if (d[(y * 600 + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const m = 8; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(599, x1 + m); y1 = Math.min(239, y1 + m); const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
      const src = o.toDataURL('image/png'); try { L.kv.setItem(SIG, JSON.stringify({ src, asp: o.height / o.width })); } catch (e) { /* ignore */ }
      $('sig-sheet').classList.add('hidden'); place(src, o.height / o.width, 0.3);
    };
    $('sig-saved').onclick = () => { try { const s = JSON.parse(L.kv.getItem(SIG)); $('sig-sheet').classList.add('hidden'); place(s.src, s.asp, 0.3); } catch (e) { A.toast(T('No saved signature.')); } };
    $('sig-sheet').addEventListener('click', (e) => { if (e.target === $('sig-sheet')) $('sig-close').click(); });
  }

  // ---- wiring ----------------------------------------------------------------------------------------------------------
  function wire() {
    const v = A.viewer; if (!v || v._tbWired) return; v._tbWired = true; const p = v.pagesEl;
    p.addEventListener('pointerdown', onDown, true); p.addEventListener('pointermove', onMove, true); p.addEventListener('pointerup', onUp, true); p.addEventListener('pointercancel', () => { drag = null; tap = null; });
  }
  const chain = (name, fn) => { const o = A.hooks[name]; A.hooks[name] = (...a) => { if (o) o(...a); fn(...a); }; };
  chain('opened', () => { const di = $('dr-insert'); if (di) di.classList.toggle('hidden', A.mode !== 'viewer'); sel = null; editId = null; fresh = null; document.fonts && document.fonts.load('16px PgSans'); if (A.mode === 'viewer') { wire(); const v = A.viewer; for (let i = 0; i < v.pages.length; i++) if (A.annots && A.annots.forPage(i).some(isObj)) v._drawHl(i); } });
  chain('closed', () => { sel = null; editId = null; fresh = null; bar(); });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#draw-bar [data-t],#dr-done'); if (!b) return;
    if (b.dataset && b.dataset.t !== 'text' || b.id === 'dr-done') { commitEdit(); sel = null; }
    setTimeout(() => { const v = V(); if (v) { const a = AN(); if (v.tool !== 'text' && a) for (const i of v.pages.keys()) if (a.forPage(i).some(isObj)) v._drawHl(i); } bar(); }, 30);
  }, true);
  buildBar(); sigInit();
  const act = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  act('ed-image', pickImage); act('ed-sign', openSig);
  L.TB = { paint, render, toPdf, pdfFonts, wrap, isObj, commit: commitEdit, get editing() { return !!editId; } };
})();
