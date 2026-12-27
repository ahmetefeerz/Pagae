/* Pagae - doors to the native (Kotlin) screens that are being built next to the web app:
 *   - the native 3D book (Kotlin + OpenGL ES) for the book that is open, when the native PDF engine drew it;
 *   - the native library (Compose), fed by a copy of the library list.
 * Both are previews: the web app stays the source of truth. The library copy holds titles, progress and small covers only,
 * never the books themselves; it lives in the app's private storage and can be thrown away without losing anything. */
(() => {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), N = () => window.LumenNative, T = (en, tr) => (L.i18n ? L.i18n.t(en, tr) : en);
  const has = (name) => { try { return !!(N() && typeof N()[name] === 'function'); } catch (e) { return false; } };

  // ---- native book ------------------------------------------------------------------------------
  function openBook() {
    const c = A.active && A.active(), nat = c && c.src && c.src.pdf && c.src.pdf.nat, rec = A.current;
    if (!rec || !c || !c.src || c.src.type !== 'pdf') { A.toast(T('Open a PDF first.', 'Önce bir PDF aç.')); return false; }
    if (!nat || !nat.h || !nat.h.doc) { A.toast(T('Switch on the native PDF engine and open the book again first.', 'Önce yerel PDF motorunu aç ve kitabı yeniden aç.'), 6000); return false; }
    try { if (has('nativeBookMarks')) N().nativeBookMarks(JSON.stringify(marks(c.src))); } catch (e) { /* the book opens without them */ }
    const go = () => { try { return !!N().nativeBook(nat.h.doc, rec.last || 0, JSON.stringify(look(rec))); } catch (e) { return false; } };
    // the theme chosen in the reader (also when the book is open in the scrolling viewer, where no 3D engine runs)
    const eng = A.reader && A.reader.engine && A.reader.engine.theme, tid = (eng && eng.id) || (A.store && A.store.get('theme', '')) || '';
    if (has('nativeBookBg')) { try { N().nativeBookBg('', 0); } catch (e) { /* none */ } }
    const desk = (L.THEMES || []).find((t) => t.id === tid && t.desk);
    if (desk && has('nativeBookBg')) {                                                                     // 2.5: a built-in desk theme sends its desk picture the same way
      deskPicture(desk).then((r) => { if (r) { try { N().nativeBookBg(r.url, r.dim); } catch (e) { /* the book opens without it */ } } go(); }, go);
      return true;
    }
    if (tid && !(L.THEMES || []).some((t) => t.id === tid) && has('nativeBookBg') && L.customThemes) {           // a custom theme may carry a room picture: it goes along first
      roomPicture(tid).then((r) => { if (r) { try { N().nativeBookBg(r.url, r.dim); } catch (e) { /* the book opens without it */ } } go(); }, go);
      return true;
    }
    return go();
  }
  /** the desk picture of a built-in desk theme as a WebP data URL (the native side accepts jpeg/png/webp) */
  async function deskPicture(t) {
    const r = await fetch(t.desk); if (!r.ok) return null;
    const blob = new Blob([await r.blob()], { type: 'image/webp' });   // the asset loader may not know .webp on older Android: name the type
    const url = await new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = rej; f.readAsDataURL(blob); });
    return /^data:image\/(webp|jpeg|png);base64,/.test(url) ? { url, dim: t.dim } : null;
  }
  /** the picture of a custom theme as a JPEG data URL, at most 1600 px on its long side, and its dimming (null when the theme has none) */
  async function roomPicture(id) {
    const all = await L.customThemes.all(); const t = all.find((x) => x && x.id === id); if (!t || !t.image) return null;
    const bmp = await createImageBitmap(t.image); const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); if (bmp.close) bmp.close();
    return { url: c.toDataURL('image/jpeg', 0.86), dim: Math.max(0, Math.min(0.9, t.dim == null ? 0.3 : +t.dim)) };
  }
  /** the highlights, underlines, pen strokes, shapes and note pins of the open book, in the short form the native book draws */
  function marks(src) {
    const an = A.annots, out = []; if (!an || !an.items) return out; let size = 0;
    const asp = () => (src && src.aspect > 0 ? 1 / src.aspect : 1.414);        // page height / width, the frame drawings are stored in
    for (const a of an.items) {
      if (!a || a._hide || typeof a.page !== 'number') continue; const c = (L.HL_COLORS && L.HL_COLORS[a.color]) || (/^#[0-9a-f]{6}$/i.test(a.color || '') ? a.color : '#fde047'); let o = null;
      if (a.rects && (a.type === 'hl' || a.type === 'ul' || a.type === 'st')) o = { p: a.page, k: a.type, c, r: a.rects.map((r) => r.map((v) => Math.round(v * 1e4) / 1e4)) };
      else if (a.type === 'ink' || a.type === 'shape') { try { const s = L.Annots.strokeOf(a); o = { p: a.page, k: 'path', c, d: L.Annots.dOf(a, asp(a.page)), w: s.w, op: s.op, cap: s.cap, dash: s.dash, hi: !!s.hi }; } catch (e) { o = null; } }
      else if (a.type === 'note') o = { p: a.page, k: 'pin', c, x: a.x, y: a.y };
      if (!o) continue; size += JSON.stringify(o).length; if (size > 2500000 || out.length >= 4000) break; out.push(o);
    }
    return out;
  }
  /** how the book looks right now in the web reader: desk theme, paper tone, brightness, grain, animation speed, quality */
  function look(rec) {
    const o = { quality: 'high', title: String((rec && rec.title) || '').slice(0, 200), lang: document.documentElement.lang || 'en' };
    try { const p = L.gfx && L.gfx.active().preset; if (p === 'low' || p === 'normal' || p === 'high' || p === 'ultra') o.quality = p; else if (p === 'lite') o.quality = 'low'; } catch (e) { /* default */ }   // the native book has no Lite: its lightest is low
    try { const sid = A.store && A.store.get('theme', ''), th = (A.reader && A.reader.engine && A.reader.engine.theme) || (L.THEMES || []).find((t) => t.id === sid) || L.THEME_DEFAULT; if (th && th.env) { o.env = { inner: th.env.inner, outer: th.env.outer, glow: th.env.glow }; o.cloth = th.cloth; o.paper = th.paper; } } catch (e) { /* default */ }
    try {
      const P = L.paper, c = P && P.config;
      if (c && c.set) {
        const def = P.PAPERS.find((x) => x.id === c.paper), key = c.paper === 'classic' ? 'paper' : c.paper, hex = /^#?([0-9a-f]{6})$/i.exec(c.ink || ''), ink = hex ? [parseInt(hex[1].slice(0, 2), 16), parseInt(hex[1].slice(2, 4), 16), parseInt(hex[1].slice(4, 6), 16)] : null;
        let t = L.TONES && L.TONES[key]; if (t && !t.bg) t = ink ? { bg: [255, 255, 255], fg: ink } : null; else if (t && ink) t = { bg: t.bg, fg: ink, inv: t.inv };
        if (t) o.tone = { bg: t.bg, fg: t.fg, inv: !!t.inv };
        if (def && def.edge) o.edge = def.edge;
        o.bright = Math.max(0.3, Math.min(1, (c.bright || 100) / 100)); o.grain = ({ none: 0, normal: 1, rough: 2.2 })[c.grain]; o.anim = ({ calm: 1.6, normal: 1, rich: 0.75 })[c.anim];
        if (o.grain == null) o.grain = 1; if (o.anim == null) o.anim = 1;
      }
    } catch (e) { /* default */ }
    try { const c = L.bookcover && L.bookcover.cfg; if (c) o.cover = { on: !!c.on, reflect: !!c.reflect, tilt: !!c.tilt, reflectK: c.reflectK == null ? 1 : +c.reflectK, material: String(c.material || 'leather'), shafts: c.shafts !== false, shaftK: c.shaftK == null ? 0.5 : +c.shaftK }; } catch (e) { /* default */ }
    o.id = String((rec && rec.id) || '');
    try { const st = A.store; if (st) o.sound = { on: st.get('sound', true) !== false, style: String(st.get('soundStyle', 'auto')), volume: Math.max(0, Math.min(1, +st.get('soundVol', 0.7) || 0)) }; } catch (e) { /* default */ }
    o.reduceMotion = document.documentElement.classList.contains('rm') || !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    return o;
  }
  /** marks made in the native book ([{op:'add', page, type, color, rects, text}]): added as one undo step; odd entries are skipped */
  function applyBookMarks(list) {
    const an = A.annots, count = (A.active && A.active() && A.active().src && A.active().src.count) || 0; let n = 0;
    if (!an || !Array.isArray(list)) return 0;
    const unit = (v) => typeof v === 'number' && isFinite(v) && v >= 0 && v <= 1;
    if (an.begin) an.begin();
    try {
      for (const o of list.slice(0, 2000)) {
        if (!o || o.op !== 'add' || !Number.isInteger(o.page) || o.page < 0 || (count && o.page >= count) || !['hl', 'ul', 'st'].includes(o.type) || !(L.TEXT_COLORS || []).includes(o.color) || !Array.isArray(o.rects)) continue;
        const rects = o.rects.slice(0, 400).filter((r) => Array.isArray(r) && r.length === 4 && r.every(unit) && r[2] > 0 && r[3] > 0).map((r) => r.map((v) => Math.round(v * 1e4) / 1e4));
        if (!rects.length) continue;
        const text = typeof o.text === 'string' ? o.text.slice(0, 400) : '';
        // the same mark twice (the list handed back again) is added once
        if (an.items.some((a) => a.page === o.page && a.type === o.type && a.color === o.color && a.text === text && JSON.stringify(a.rects) === JSON.stringify(rects))) continue;
        an.add({ page: o.page, type: o.type, color: o.color, rects, text }); n++;
      }
    } finally { if (an.end) an.end(); }
    return n;
  }
  L.nativeBookBack = (page, ops) => {
    let n = 0; try { if (ops) n = applyBookMarks(typeof ops === 'string' ? JSON.parse(ops) : ops); } catch (e) { n = 0; }
    try { if (A.current && page >= 0 && A.jumpTo) A.jumpTo(page, false); } catch (e) { /* ignore */ }
    try { if (A.current && has('nativeBookPending')) N().nativeBookPending(String(A.current.id), true); } catch (e) { /* taken again next time: the same marks are added once */ }
    return n;
  };
  /** the app was ended while this book was open in the native book: the page and the marks it had left are taken over */
  function takePending(rec) {
    if (!rec || !has('nativeBookPending')) return; let o = null; try { o = JSON.parse(N().nativeBookPending(String(rec.id), false) || 'null'); } catch (e) { o = null; }
    if (o && Number.isInteger(o.page) && o.page >= 0) L.nativeBookBack(Math.min(o.page, Math.max(0, (rec.count || 1) - 1)), Array.isArray(o.ops) ? o.ops : null);
  }
  // ---- open PDFs in the native book by default -----------------------------------------------------
  const AUTO = 'pagae.nbookAuto';
  const autoOn = () => { try { return localStorage.getItem(AUTO) === '1'; } catch (e) { return false; } };
  function setAuto(on) { try { localStorage.setItem(AUTO, on ? '1' : '0'); } catch (e) { /* private mode */ } const b = $('s-nbook-auto'); if (b) { b.setAttribute('aria-checked', on ? 'true' : 'false'); b.classList.toggle('on', on); } }
  /** a PDF just opened in book mode: if the reader asked for it, the native book takes over (once per opening) */
  function autoOpen(src, rec, mode) {
    if (!autoOn() || !has('nativeBook') || !rec || rec.type !== 'pdf' || mode !== 'book') return false;
    const nat = src && src.pdf && src.pdf.nat; if (!nat || !nat.h || !nat.h.doc) return false;
    setTimeout(() => { if (A.current === rec) openBook(); }, 350); return true;
  }

  // ---- native library ---------------------------------------------------------------------------
  /** the library list as the native side stores it; covers above ~60 KB are left out (the native card draws a plain one) */
  async function snapshot() {
    const books = await A.db.all();
    return books.map((b) => ({ id: String(b.id), title: String(b.title || ''), type: String(b.type || ''), pages: b.count | 0, last: b.last | 0, opened: +b.opened || 0, added: +b.added || +b.created || 0, fav: !!b.fav, deleted: +b.deleted || 0, colls: Array.isArray(b.colls) ? b.colls.map(String) : [],
      thumb: typeof b.thumb === 'string' && b.thumb.startsWith('data:image/') && b.thumb.length < 80000 ? b.thumb : '' }));
  }
  async function sync() {
    if (!has('libBegin')) return -1;
    try { const list = await snapshot(), id = N().libBegin(); const s = JSON.stringify(list); for (let o = 0; o < s.length; o += 200000) N().libChunk(id, s.slice(o, o + 200000)); return N().libEnd(id); } catch (e) { return -1; }
  }
  async function openLibrary() {
    if (!has('nativeLibrary')) return false; const n = await sync(); if (n < 0) { A.toast(T('The native library could not be prepared.', 'Yerel kitaplık hazırlanamadı.')); return false; }
    const lang = document.documentElement.lang || 'en'; try { return !!N().nativeLibrary(String(lang)); } catch (e) { return false; }
  }
  /** what was done on the native shelf: each entry says what the book should be afterwards, so applying it twice is harmless */
  async function applyOps(list) {
    let n = 0; if (!Array.isArray(list)) return 0;
    for (const o of list.slice(0, 500)) {
      if (!o || typeof o.id !== 'string') continue; const b = await A.db.get(o.id); if (!b) continue; const before = JSON.stringify([b.title, !!b.fav, b.deleted || 0]);
      if (o.op === 'rename' && typeof o.title === 'string') { const t = o.title.trim().replace(/\s+/g, ' ').slice(0, 120); if (t) b.title = t; }
      else if (o.op === 'fav') b.fav = !!o.value;
      else if (o.op === 'trash') b.deleted = +o.at > 0 ? +o.at : Date.now();
      else if (o.op === 'restore') delete b.deleted;
      else continue;
      if (JSON.stringify([b.title, !!b.fav, b.deleted || 0]) !== before) { await A.db.put(b); n++; }
    }
    if (n && A.renderShelf) A.renderShelf();
    const gone = list.filter((o) => o && o.op === 'trash').map((o) => o.id).filter((id) => !list.some((o) => o && o.op === 'restore' && o.id === id));
    if (gone.length) undoBar(gone);
    return n;
  }
  /** a bar that stays for a while after books were deleted on the native shelf: one tap puts them back */
  function undoBar(ids) {
    let bar = $('nl-undo'); if (!bar) { bar = document.createElement('div'); bar.id = 'nl-undo'; bar.className = 'nl-undo'; bar.setAttribute('role', 'status'); document.body.appendChild(bar); }
    bar.innerHTML = '<span></span><button type="button" class="btn small"></button>'; bar.firstChild.textContent = T('Moved to Recently deleted', 'Son silinenler’e taşındı'); bar.lastChild.textContent = T('Undo', 'Geri al');
    // while it shows, the empty shelf's buttons move up above it (on a small phone the bar would sit on "Recently deleted")
    const show = (on) => { bar.classList.toggle('hidden', !on); document.body.classList.toggle('nl-undo-on', on); };
    show(true); clearTimeout(undoBar.t); undoBar.t = setTimeout(() => show(false), 9000);
    bar.lastChild.onclick = async () => { clearTimeout(undoBar.t); show(false); await applyOps(ids.map((id) => ({ op: 'restore', id }))); };
  }
  L.nativeLibraryOps = (json) => { try { return applyOps(typeof json === 'string' ? JSON.parse(json) : json); } catch (e) { return Promise.resolve(0); } };
  L.nativeLibraryPick = (id) => { try { if (id) A.openFromLibrary(String(id)); } catch (e) { /* ignore */ } };

  // ---- native settings ---------------------------------------------------------------------------
  /** the graphics preset the reader chose (the marked button of the web settings; it is stored even while no book is open) */
  const chosenPreset = () => { const b = document.querySelector('#q-seg button.on'); return (b && b.dataset.q) || (L.gfx && L.gfx.state.selected) || 'auto'; };
  /** the settings the native screen shows, as they are right now */
  function settings() {
    const c = (L.bookcover && L.bookcover.cfg) || {}, P = L.nativePdf;
    return { lang: (L.i18n && L.i18n.pref()) || 'auto', languages: (L.i18n && L.i18n.LANGS) || [], preset: chosenPreset(), cover: c.on !== false, reflect: c.reflect !== false, tilt: c.tilt !== false,
      shafts: c.shafts !== false, shaftK: c.shaftK == null ? 0.5 : +c.shaftK, nativePdf: !!(P && P.wanted()), nativePdfAvailable: !!(P && P.supported()),
      sound: A.store ? A.store.get('sound', true) !== false : true, soundStyle: A.store ? String(A.store.get('soundStyle', 'auto')) : 'auto', soundVol: A.store ? +A.store.get('soundVol', 0.7) : 0.7, skin: L.skins ? L.skins.current : null,
      pdfMode: A.store ? String(A.store.get('pdfMode', 'ask')) : 'ask', officeMode: A.store ? String(A.store.get('officeMode', 'ask')) : 'ask', officeAvailable: has('officeStudio') && has('officeBegin') };
  }
  /** changes made on the native settings screen: [{k, v}] - each one goes through the same door the web settings use */
  function applySettings(list) {
    let n = 0; if (!Array.isArray(list)) return 0;
    for (const o of list.slice(0, 40)) {
      if (!o || typeof o.k !== 'string') continue; const v = o.v;
      try {
        if (o.k === 'lang' && typeof v === 'string' && (v === 'auto' || L.i18n.LANGS.some((x) => x[0] === v))) { L.i18n.set(v); n++; }
        else if (o.k === 'preset' && ['auto', 'low', 'normal', 'high', 'ultra', 'lite'].includes(v)) { const b = document.querySelector('#q-seg button[data-q="' + v + '"]'); if (b) { b.click(); n++; } }
        else if (o.k === 'cover' && typeof v === 'boolean') { L.bookcover.set({ on: v }); n++; }
        else if ((o.k === 'reflect' || o.k === 'tilt' || o.k === 'shafts') && typeof v === 'boolean') { L.bookcover.set({ [o.k]: v }); n++; }
        else if (o.k === 'shaftK' && typeof v === 'number' && v >= 0.1 && v <= 1.5) { L.bookcover.set({ shaftK: v }); n++; }
        else if (o.k === 'nativePdf' && typeof v === 'boolean' && L.nativePdf && L.nativePdf.supported()) { L.nativePdf.set(v); n++; }
        else if (o.k === 'sound' && typeof v === 'boolean') { A.store.set('sound', v); const el = document.getElementById('sound'); if (el) el.checked = v; n++; }
        else if (o.k === 'soundStyle' && (L.SOUND_STYLES || ['auto', 'soft', 'crisp', 'heavy']).includes(v)) { A.store.set('soundStyle', v); const seg = document.getElementById('s-seg'); if (seg) for (const b of seg.children) b.classList.toggle('on', b.dataset.s === v); n++; }
        else if (o.k === 'pdfMode' && ['ask', 'book', 'viewer'].includes(v)) { A.store.set('pdfMode', v); document.querySelectorAll('#m-seg button').forEach((b) => b.classList.toggle('on', b.dataset.m === v)); n++; }
        else if (o.k === 'officeMode' && ['ask', 'edit', 'book', 'viewer'].includes(v)) { A.store.set('officeMode', v); document.querySelectorAll('#om-seg button').forEach((b) => b.classList.toggle('on', b.dataset.m === v)); n++; }
        else if (o.k === 'soundVol' && typeof v === 'number' && v >= 0 && v <= 1) { A.store.set('soundVol', v); const el = document.getElementById('s-vol'); if (el) el.value = Math.round(v * 100); n++; }
        else if (o.k === 'skin' && v && typeof v === 'object' && L.skins && ['look', 'acc', 'custom'].includes(v.kind) && typeof v.id === 'string' && (v.kind !== 'custom' || /^#[0-9a-f]{6}$/i.test(v.hex || ''))) { L.skins.apply(v.kind === 'custom' ? { kind: 'custom', id: 'custom', hex: v.hex } : { kind: v.kind, id: v.id.slice(0, 20) }); n++; }
        else if (o.k === 'tour' && v === true && L.onboard) { try { localStorage.setItem('lumen.tips', '{}'); } catch (e) { /* ignore */ } setTimeout(() => L.onboard.start(), 300); n++; }
      } catch (e) { /* one bad entry does not stop the rest */ }
    }
    return n;
  }
  L.nativeSettingsOps = (json) => { try { return applySettings(typeof json === 'string' ? JSON.parse(json) : json); } catch (e) { return 0; } };
  function openSettings() { if (!has('nativeSettings')) return false; try { return !!N().nativeSettings(JSON.stringify(settings()), document.documentElement.lang || 'en'); } catch (e) { return false; } }

  // ---- native study mode -------------------------------------------------------------------------
  /** every deck with something to study, with the book's title: [{book, title, kind, items}] */
  async function decks() {
    const out = []; if (!L.kv) return out; await L.kv.ready; const books = new Map((await A.db.all()).filter((b) => !b.deleted).map((b) => [String(b.id), b]));
    for (const k of L.kv.keys('lumen.study.')) { if (k === 'lumen.study.cfg') continue; const id = k.slice(12), b = books.get(id); if (!b) continue; let d = null; try { d = JSON.parse(L.kv.getItem(k)); } catch (e) { d = null; }
      if (d && d.v === 1 && Array.isArray(d.items) && d.items.length) out.push({ book: id, title: String(b.title || ''), kind: String(d.kind || ''), items: d.items }); }
    return out;
  }
  /** what a native study session changed: where each item now stands (values, so applying it twice is harmless) and a history line per session */
  function applyStudy(list) {
    let n = 0; if (!Array.isArray(list) || !L.kv) return 0; const open = new Map(), deckOf = (book) => { if (!open.has(book)) { let d = null; try { d = JSON.parse(L.kv.getItem('lumen.study.' + book) || 'null'); } catch (e) { d = null; } open.set(book, d && d.v === 1 && Array.isArray(d.items) ? d : null); } return open.get(book); };
    const int = (v, lo, hi) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : null), seen = new Set();
    for (const o of list.slice(0, 20000)) {
      if (!o || typeof o.book !== 'string') continue; const d = deckOf(o.book); if (!d) continue;
      if (o.op === 'item' && typeof o.id === 'string') {
        const it = d.items.find((x) => x.id === o.id), v = { box: int(o.box, 0, 6), n: int(o.n, 0, 1e6), ok: int(o.ok, 0, 1e6), bad: int(o.bad, 0, 1e6), due: int(o.due, 0, 9e15), last: int(o.last, 0, 9e15) };
        if (!it || Object.values(v).some((x) => x == null)) continue; if ((it.last || 0) > v.last) continue;                  // the web app answered this item more recently: keep that
        if (['box', 'n', 'ok', 'bad', 'due', 'last'].some((k) => (it[k] || 0) !== v[k])) { Object.assign(it, v); d._dirty = true; n++; }
      } else if (o.op === 'hist') {
        const h = { t: int(o.t, 0, 9e15), m: o.m === 'exam' ? 'exam' : 'study', n: int(o.n, 0, 1e5), ok: int(o.ok, 0, 1e5), secs: int(o.secs, 0, 1e7) }; if (h.t == null || h.n == null || h.ok == null || h.secs == null || !h.n) continue;
        const key = o.book + '|' + h.t; if (seen.has(key) || (d.hist || []).some((x) => x.t === h.t)) continue; seen.add(key); d.hist = (d.hist || []).concat([h]).slice(-120); d._dirty = true; n++;
      }
    }
    for (const [book, d] of open) if (d && d._dirty) { delete d._dirty; try { L.kv.setItem('lumen.study.' + book, JSON.stringify(d)); } catch (e) { /* storage full: the web app says so when it saves itself */ } }
    return n;
  }
  L.nativeStudyOps = (json) => { try { return applyStudy(typeof json === 'string' ? JSON.parse(json) : json); } catch (e) { return 0; } };
  /** the study screen closed: collect what it changed (in pieces) and apply it */
  L.nativeStudyBack = () => { try { let s = '', part; while ((part = N().studyTake(s.length, 200000))) { s += part; if (s.length > 24e6) break; } N().studyTake(-1, 1000); return L.nativeStudyOps(s); } catch (e) { return 0; } };
  async function openStudy() {
    if (!has('nativeStudy') || !has('studyBegin')) return false;
    try { const list = await decks(), s = JSON.stringify(list), id = N().studyBegin(); for (let o = 0; o < s.length; o += 200000) if (!N().studyChunk(id, s.slice(o, o + 200000))) return false;
      return !!N().nativeStudy(id, A.current ? String(A.current.id) : '', document.documentElement.lang || 'en'); } catch (e) { return false; }
  }

  // ---- native annotation list --------------------------------------------------------------------
  const NOTE_COLORS = ['yellow', 'green', 'red', 'blue', 'pink'];
  /** the open book's marks for the native list: what each is and where, without pen points or picture data */
  function notesData() {
    const an = A.annots; if (!an || !A.current) return null; const meanings = {};
    for (const c of (L.TEXT_COLORS || [])) meanings[c] = L.meaning ? L.meaning(c) : '';
    const items = an.all().map((a) => ({ id: String(a.id), page: a.page, type: a.type, color: a.color || 'yellow', text: typeof a.text === 'string' ? a.text.slice(0, 20000) : '', t: a.t || 0, tool: a.tool || '', shape: a.shape || '' }));
    return { book: String(A.current.id), title: A.current.title || '', pages: (A.mode === 'viewer' ? A.viewer && A.viewer.count : A.reader && A.reader.count) || A.current.pages || 0, items, hex: L.HL_COLORS || {}, meanings };
  }
  /** what the native list changed: [{op:'del', id}] and [{op:'upd', id, text, color}] for notes; applying it twice is harmless */
  function applyNotes(list) {
    const an = A.annots; let n = 0; if (!an || !Array.isArray(list)) return 0;
    if (an.begin) an.begin();
    try {
      for (const o of list.slice(0, 20000)) {
        if (!o || typeof o.id !== 'string') continue; const a = an.items.find((x) => String(x.id) === o.id); if (!a) continue;
        if (o.op === 'del') { an.remove(a.id); n++; }
        else if (o.op === 'upd' && a.type === 'note' && typeof o.text === 'string' && o.text.trim() && NOTE_COLORS.includes(o.color)) {
          const text = o.text.trim().slice(0, 20000); if (a.text !== text || a.color !== o.color) { an.update(a.id, { text, color: o.color }); n++; }
        }
      }
    } finally { if (an.end) an.end(); }
    return n;
  }
  L.nativeNotesOps = (json) => { try { return applyNotes(typeof json === 'string' ? JSON.parse(json) : json); } catch (e) { return 0; } };
  /** the native list closed: apply what it changed, then go to the page the reader tapped (if any) */
  L.nativeNotesBack = (ops, page) => {
    const n = ops ? L.nativeNotesOps(ops) : 0; const p = +page;
    if (Number.isInteger(p) && p >= 0) { try { if (A.jumpTo) A.jumpTo(p, true); else if (A.mode === 'viewer') A.viewer.goTo(p, true); else if (A.reader) A.reader.goTo(p); } catch (e) { /* the book may have closed */ } }
    return n;
  };
  function openNotes() { if (!has('nativeNotes')) return false; const d = notesData(); if (!d) return false; try { return !!N().nativeNotes(JSON.stringify(d), document.documentElement.lang || 'en'); } catch (e) { return false; } }

  // ---- native Efai --------------------------------------------------------------------------------
  /** the open book's text page by page: the same cache "Ask Efai" keeps (a book is read only once), filled in where missing */
  async function efaiPages(progress) {
    const c = A.active(), src = c && c.src, rec = A.current; if (!src || !rec || !src.text) return null;
    const key = 'txt.' + rec.id; let cache = null, fresh = 0;
    try { const x = await L.kv.big.get(key); if (x && x.n === src.count && Array.isArray(x.p)) cache = x.p; } catch (e) { cache = null; }
    if (!cache) cache = new Array(src.count).fill(null);
    for (let i = 0; i < src.count; i++) { if (cache[i] == null) { let t = ''; try { t = await src.text(i); } catch (e) { t = ''; } cache[i] = t || ''; fresh++; if (progress && i % 8 === 0) progress(i + 1, src.count); } }
    if (fresh) { try { await L.kv.big.put(key, { n: src.count, p: cache, at: Date.now() }); } catch (e) { /* the cache is a convenience */ } }
    return cache;
  }
  const UI_LANG = { tr: 'Turkish', de: 'German', fr: 'French', es: 'Spanish', pt: 'Portuguese', it: 'Italian', ru: 'Russian', ar: 'Arabic', zh: 'Chinese', ja: 'Japanese', ko: 'Korean', hi: 'Hindi' };
  /** everything the native Efai screen needs: the book's text, where the reader is, the conversation, the Efai settings (no Groq key exists in the app) */
  async function efaiData(progress) {
    const rec = A.current, c = A.active(); if (!rec || !c) return null; const pages = await efaiPages(progress); if (!pages) return null;
    const cfg = A.efaiCfg ? A.efaiCfg() : { mode: 'groq' }; let hist = []; try { hist = JSON.parse(L.kv.getItem('lumen.chat.' + rec.id) || '[]'); } catch (e) { hist = []; }
    let consent = false; try { consent = localStorage.getItem('lumen.aiok') === '1'; } catch (e) { consent = true; }
    const page = c.visiblePages ? (c.visiblePages()[0] || 0) : 0, code = (L.i18n && L.i18n.code && L.i18n.code()) || 'en';
    const cs = A.chat && A.chat.state, sel = cs && cs.sel && typeof cs.sel.text === 'string' ? { text: cs.sel.text.slice(0, 20000), page: Number.isInteger(cs.sel.page) ? cs.sel.page : page } : null;
    const ctx = cs && cs.ctx && ['sel', 'page'].includes(cs.ctx.kind) ? cs.ctx.kind : 'doc'; let doc = ''; try { if (c.src && c.src.type === 'pdf') doc = await toolsDoc(); } catch (e) { doc = ''; }
    return { book: String(rec.id), title: rec.title || '', pages, page, hist: Array.isArray(hist) ? hist.slice(-30) : [], mode: cfg.mode, groqModel: cfg.groqModel, lang: cfg.lang || 'auto', sel, ctx, doc,
      claudeKey: cfg.mode === 'claude' ? (cfg.key || '') : '', claudeModel: cfg.model || '', consent, installId: L.installId ? L.installId() : '', version: L.VERSION || '', uiLang: UI_LANG[code] || 'English' };
  }
  /** what the native Efai screen handed back: the conversation (stored where "Ask Efai" keeps it), the reader's cloud choice, a page to go to */
  function applyEfai(o) {
    L.nativeToolsBack(); if (!o || typeof o !== 'object') return 0; let n = 0; const rec = A.current;
    if (Array.isArray(o.hist) && typeof o.book === 'string' && o.book) {
      const clean = o.hist.filter((m) => m && (m.role === 'user' || m.role === 'bot') && typeof m.text === 'string' && m.text).slice(-30).map((m) => { const x = { role: m.role, text: m.text.slice(0, 40000) }; for (const k of ['pages', 'cited']) if (Array.isArray(m[k])) x[k] = m[k].filter((v) => Number.isInteger(v) && v > 0).slice(0, 200); if (m.offline === true) x.offline = true; if (Number.isInteger(m.tokens) && m.tokens > 0) x.tokens = m.tokens; return x; });
      try { L.kv.setItem('lumen.chat.' + o.book, JSON.stringify(clean)); n++; } catch (e) { /* full */ }
      if (A.chat && A.chat.state && A.chat.state.rec && String(A.chat.state.rec.id) === o.book) A.chat.state.hist = clean;
    }
    if (o.consent === 'yes') { try { localStorage.setItem('lumen.aiok', '1'); } catch (e) { /* ignore */ } n++; }
    else if (o.consent === 'no' && A.store) { A.store.set('efaiMode', 'device'); n++; }
    if (Array.isArray(o.cards) && rec && String(rec.id) === o.book && L.study && L.study.addCards) {
      const cards = o.cards.filter((c) => c && typeof c.f === 'string' && typeof c.b === 'string' && c.f.trim() && c.b.trim()).slice(0, 200).map((c) => ({ f: c.f.trim().slice(0, 500), b: c.b.trim().slice(0, 1500), p: Number.isInteger(c.p) && c.p >= 0 ? c.p : null }));
      if (cards.length) { try { L.study.addCards(cards, 'efai'); n++; } catch (e) { /* deck unavailable */ } }
    }
    if (o.study === true && rec && String(rec.id) === o.book) { setTimeout(() => { const sb = document.getElementById('o-study'); if (sb) sb.click(); }, 200); n++; }
    const p = +o.page; if (Number.isInteger(p) && p >= 0 && rec && String(rec.id) === o.book) { try { if (A.jumpTo) A.jumpTo(p, true); else if (A.mode === 'viewer') A.viewer.goTo(p, true); else if (A.reader) A.reader.goTo(p); } catch (e) { /* closed */ } }
    return n;
  }
  L.nativeEfaiOps = (json) => { try { return applyEfai(typeof json === 'string' ? JSON.parse(json) : json); } catch (e) { return 0; } };
  L.nativeEfaiBack = () => { try { const s = N().efaiTake(); return s ? L.nativeEfaiOps(s) : 0; } catch (e) { return 0; } };
  async function openEfai() {
    if (!has('nativeEfai') || !has('efaiBegin')) return false;
    try {
      let shown = false; const d = await efaiData((i, n) => { if (A.toast && (!shown || i % 40 === 1)) { shown = true; A.toast(L.i18n ? L.i18n.t('Preparing the book for Efai…') + ' ' + i + ' / ' + n : 'Preparing… ' + i + ' / ' + n, 1500); } }); if (!d) return false;
      const s = JSON.stringify(d), id = N().efaiBegin(); for (let o = 0; o < s.length; o += 200000) if (!N().efaiChunk(id, s.slice(o, o + 200000))) return false;
      return !!N().nativeEfai(id, document.documentElement.lang || 'en');
    } catch (e) { return false; }
  }

  // ---- native PDF tools ---------------------------------------------------------------------------
  const P = () => window.PagaePdf;
  let temps = [];
  /** copies a book file to the native PDF engine (in pieces); its id, or '' (closed again by nativeToolsBack) */
  async function copyDoc(blob) {
    if (!blob || !P() || !P().available || !P().available()) return '';
    const b64 = (buf) => { const u = new Uint8Array(buf); let x = ''; for (let i = 0; i < u.length; i += 0x8000) x += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(x); };
    let id = ''; try { id = P().begin(); if (!id) return '';
      for (let o = 0; o < blob.size; o += 700000) if (!P().chunk(id, b64(await blob.slice(o, o + 700000).arrayBuffer()))) { P().abort(id); return ''; }
      const r = JSON.parse(P().end(id, blob.size)); if (!r.ok) return ''; temps.push(r.doc); return r.doc;
    } catch (e) { try { if (id) P().abort(id); } catch (e2) { /* ignore */ } return ''; }
  }
  /** a document the native engine has open: the book's own when the engine drew it, else a temporary copy (closed afterwards) */
  async function toolsDoc() {
    const c = A.active && A.active(), nat = c && c.src && c.src.pdf && c.src.pdf.nat; if (nat && nat.h && nat.h.doc) return nat.h.doc;
    if (!P() || !P().available || !P().available()) return '';
    const rec = A.current; return copyDoc(rec && A.pdfBlob ? await A.pdfBlob(rec) : null);
  }
  /** everything the tools need besides the file: the reader's marks for "Export PDF" (text boxes and pictures whole) */
  function toolMarks(src) {
    const out = marks(src), an = A.annots; let size = JSON.stringify(out).length;
    if (an && an.items) for (const a of an.items) { if (!a || (a.type !== 'text' && a.type !== 'img')) continue; const o = Object.assign({}, a, { k: a.type, p: a.page }); size += JSON.stringify(o).length; if (size > 5000000) break; out.push(o); }
    return out;
  }
  async function openTools(tool) {
    if (!has('nativeTools')) return false; const c = A.active && A.active(), rec = A.current;
    if (!rec || !c || !c.src || c.src.type !== 'pdf') { A.toast(T('PDF tools work on PDFs.', 'PDF araçları PDF’lerde çalışır.')); return false; }
    if (rec.locked) { A.toast(T('Password-protected PDFs cannot be edited here.', 'Şifreli PDF’ler burada düzenlenemez.')); return false; }
    const doc = await toolsDoc(); if (!doc) { A.toast(T('The native PDF engine is not available on this phone.', 'Yerel PDF motoru bu telefonda kullanılamıyor.')); return false; }
    try { return !!N().nativeTools(JSON.stringify({ doc, title: rec.title || 'book', tool: tool || '', marks: toolMarks(c.src), colors: L.HL_COLORS || {} }), document.documentElement.lang || 'en'); } catch (e) { return false; }
  }
  /** the tools closed: a temporary copy of the book is let go */
  L.nativeToolsBack = () => { const t = temps; temps = []; for (const d of t) { try { P().close(d); } catch (e) { /* gone */ } } };
  /** a new book made by the native tools: added to the library ([open] opens it) */
  window.__lumenAdd = async (path, name, open) => { try { if (L.kv) await L.kv.ready; const blob = await (await fetch(path)).blob(); await A.importBlob(blob, name || 'book', { open: !!open, copy: true }); /* made by Pagae's own tools: always a book of its own */ } catch (e) { A.toast(L.i18n.t('Could not open the shared file.', 'Paylaşılan dosya açılamadı.')); } };

  // ---- native PDF viewer --------------------------------------------------------------------------
  async function openViewer() {
    if (!has('nativeViewer')) return false; const c = A.active(), rec = A.current; if (!rec || !c || !c.src || c.src.type !== 'pdf') return false;
    const doc = await toolsDoc(); if (!doc) return false;
    const page = A.mode === 'viewer' && A.viewer ? A.viewer.current || 0 : (c.visiblePages ? (c.visiblePages()[0] || 0) : 0);
    // the marks go over as the reader stores them (pictures left out when the list would be too large)
    const items = []; let size = 0; for (const a of (A.annots && A.annots.items) || []) { if (!a || a._hide || typeof a.page !== 'number') continue; const j = JSON.stringify(a); if (size + j.length > 6000000) continue; size += j.length; items.push(a); }
    let sig = null; try { const v = L.kv && L.kv.getItem('lumen.sig'); if (typeof v === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(v) && v.length < 600000) sig = v; } catch (e) { /* none */ }
    try { return !!N().nativeViewer(JSON.stringify({ doc, title: rec.title || '', page, items, sig }), document.documentElement.lang || 'en'); } catch (e) { return false; }
  }
  // ---- native compare and concept map --------------------------------------------------------------------------------
  let insightBook = null;
  const lang = () => document.documentElement.lang || 'en';
  /** compares the open PDF with another book of the library on the native screen */
  async function openCompare(otherId) {
    if (!has('nativeInsight')) return false; const rec = A.current, c = A.active(); if (!rec || !c || !c.src || c.src.type !== 'pdf') return false;
    const a = await toolsDoc(); if (!a) return false; const other = await A.db.get(otherId); const b = other && other.blob ? await copyDoc(other.blob) : '';
    if (b) try { insightBook = String(rec.id); if (N().nativeInsight(JSON.stringify({ mode: 'compare', a: { doc: a, title: rec.title || '' }, b: { doc: b, title: other.title || '' } }), lang())) return true; } catch (e) { /* web fallback */ }
    L.nativeToolsBack(); return false;
  }
  const mapKey = (id) => 'lumen.cmap.' + id;
  /** the open PDF's concept map on the native screen, with the user's edits of it */
  async function openMap() {
    if (!has('nativeInsight')) return false; const rec = A.current, c = A.active(); if (!rec || !c || !c.src || c.src.type !== 'pdf') return false;
    const a = await toolsDoc(); if (!a) return false; let ov = null; try { ov = JSON.parse(localStorage.getItem(mapKey(rec.id)) || 'null'); } catch (e) { ov = null; }
    try { insightBook = String(rec.id); if (N().nativeInsight(JSON.stringify({ mode: 'cmap', a: { doc: a, title: rec.title || '' }, ov: ov && typeof ov === 'object' ? ov : null }), lang())) return true; } catch (e) { /* web fallback */ }
    L.nativeToolsBack(); return false;
  }
  /** the map edits as the web stores them, rebuilt from known fields only */
  function cleanMapEdits(o) {
    const s = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : ''), num = (v) => typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(1400, v)) : null, id = (v) => /^(k|m):[\p{L}\p{N}_-]{1,40}$/u.test(v || '');
    const out = { add: [], links: [], unlink: [], del: [], ren: {}, pos: {} };
    for (const m of (Array.isArray(o.add) ? o.add : []).slice(0, 100)) { if (m && id(m.id) && m.id.startsWith('m:') && s(m.label, 28) && num(m.x) !== null && num(m.y) !== null) out.add.push({ id: m.id, label: s(m.label, 28), x: num(m.x), y: num(m.y) }); }
    for (const p of (Array.isArray(o.links) ? o.links : []).slice(0, 300)) if (Array.isArray(p) && p.length === 2 && id(p[0]) && id(p[1])) out.links.push([p[0], p[1]]);
    for (const k of (Array.isArray(o.unlink) ? o.unlink : []).slice(0, 300)) if (typeof k === 'string' && k.split('|').length === 2 && k.split('|').every(id)) out.unlink.push(k);
    for (const k of (Array.isArray(o.del) ? o.del : []).slice(0, 300)) if (id(k)) out.del.push(k);
    if (o.ren && typeof o.ren === 'object') for (const k of Object.keys(o.ren).slice(0, 300)) if (id(k) && s(o.ren[k], 28)) out.ren[k] = s(o.ren[k], 28);
    if (o.pos && typeof o.pos === 'object') for (const k of Object.keys(o.pos).slice(0, 300)) { const p = o.pos[k]; if (id(k) && Array.isArray(p) && num(p[0]) !== null && num(p[1]) !== null) out.pos[k] = [Math.round(num(p[0])), Math.round(num(p[1]))]; }
    return out;
  }
  L.nativeInsightBack = (json) => { L.nativeToolsBack(); let o = null; try { o = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { o = null; } const book = insightBook; insightBook = null; if (!o || typeof o !== 'object') return 0;
    let n = 0; const rec = A.current; if (!rec || String(rec.id) !== book) return 0;
    if (o.mode === 'cmap' && o.ov && typeof o.ov === 'object') { try { localStorage.setItem(mapKey(rec.id), JSON.stringify(cleanMapEdits(o.ov))); n++; } catch (e) { /* storage full */ } }
    if (typeof o.find === 'string' && o.find.trim() && A.search && A.search.run) { A.search.run(o.find.trim().slice(0, 60)); if (A.search.openNav) A.search.openNav(); n++; }
    return n; };
  /** marks made, changed or deleted in the native viewer, checked and applied as one undo step */
  function applyViewerOps(list) {
    const an = A.annots, count = (A.active && A.active() && A.active().src && A.active().src.count) || 0; if (!an || !Array.isArray(list)) return 0;
    const unit = (v) => typeof v === 'number' && isFinite(v) && v >= 0 && v <= 1, pair = (p) => Array.isArray(p) && p.length === 2 && p.every(unit), r4 = (v) => Math.round(v * 1e4) / 1e4;
    const named = (c, set) => (set || Object.keys(L.HL_COLORS || {})).includes(c), hex = (c) => /^#[0-9a-f]{6}$/i.test(c || '');
    const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : ''), look = (o) => ({ op: typeof o.op === 'number' && o.op > 0.05 && o.op <= 1 ? o.op : 1, dash: !!o.dash, text: '' });
    const clean = (o) => {
      if (!o || !Number.isInteger(o.page) || o.page < 0 || (count && o.page >= count)) return null; const t = o.type;
      if (['hl', 'ul', 'st'].includes(t)) { if (!named(o.color, L.TEXT_COLORS) || !Array.isArray(o.rects)) return null; const rects = o.rects.slice(0, 400).filter((r) => Array.isArray(r) && r.length === 4 && r.every(unit) && r[2] > 0 && r[3] > 0).map((r) => r.map(r4)); return rects.length ? { page: o.page, type: t, color: o.color, rects, text: str(o.text, 400) } : null; }
      if (t === 'ink') { if (!['pen', 'pencil', 'hi'].includes(o.tool) || !named(o.color) || !(o.w > 0.0003 && o.w < 0.05) || !Array.isArray(o.pts)) return null; const pts = o.pts.slice(0, 5000).filter(pair).map((p) => p.map(r4)); return pts.length ? Object.assign({ page: o.page, type: 'ink', tool: o.tool, w: o.w, color: o.color, pts }, look(o)) : null; }
      if (t === 'shape') { if (!(['rect', 'ellipse', 'line', 'arrow'].includes(o.shape) || (L.TPL && typeof o.shape === 'string' && L.TPL.isTpl(o.shape) && L.TPL.T[o.shape.slice(4)])) || !named(o.color) || !(o.w > 0.0003 && o.w < 0.05) || !pair(o.a) || !pair(o.b)) return null; return Object.assign({ page: o.page, type: 'shape', shape: o.shape, a: o.a.map(r4), b: o.b.map(r4), w: o.w, color: o.color }, look(o)); }
      if (t === 'note') { if (!unit(o.x) || !unit(o.y) || !named(o.color, L.TEXT_COLORS)) return null; return { page: o.page, type: 'note', x: r4(o.x), y: r4(o.y), text: str(o.text, 4000), color: o.color }; }
      if (t === 'img') { if (!unit(o.x) || !unit(o.y) || !(o.w > 0.02 && o.w <= 1) || !(o.asp > 0.02 && o.asp < 50) || typeof o.src !== 'string' || o.src.length > 4000000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(o.src)) return null; return { page: o.page, type: 'img', x: r4(o.x), y: r4(o.y), w: o.w, asp: o.asp, rot: 0, src: o.src }; }
      if (t === 'text') { if (!unit(o.x) || !unit(o.y) || !(o.w > 0.02 && o.w <= 1) || !hex(o.color) || !(o.size >= 6 && o.size <= 200)) return null; return { page: o.page, type: 'text', x: r4(o.x), y: r4(o.y), w: o.w, rot: 0, txt: str(o.txt, 4000), font: ['sans', 'serif', 'mono'].includes(o.font) ? o.font : 'sans', size: o.size, b: o.b ? 1 : 0, i: o.i ? 1 : 0, u: o.u ? 1 : 0, color: o.color, align: ['left', 'center', 'right'].includes(o.align) ? o.align : 'left' }; }
      return null;
    };
    let n = 0; if (an.begin) an.begin();
    try {
      for (const o of list.slice(0, 3000)) {
        if (!o) continue;
        if (o.do === 'add') { const a = clean(o); if (a) { an.add(a); n++; } }
        else if (o.do === 'del' && typeof o.id === 'string' && an.items.some((x) => x.id === o.id)) { an.remove(o.id); n++; }
        else if (o.do === 'upd' && typeof o.id === 'string' && o.patch && typeof o.patch === 'object') {
          const cur = an.items.find((x) => x.id === o.id); if (!cur) continue; const p = o.patch, ok = {};
          if ('color' in p && (cur.type === 'text' ? hex(p.color) : named(p.color, ['hl', 'ul', 'st', 'note'].includes(cur.type) ? L.TEXT_COLORS : null))) ok.color = p.color;
          if ('text' in p && cur.type === 'note') ok.text = str(p.text, 4000); if ('txt' in p && cur.type === 'text') ok.txt = str(p.txt, 4000);
          if (cur.type === 'text' && p.size >= 6 && p.size <= 200) ok.size = p.size;
          if ((cur.type === 'note' || cur.type === 'text' || cur.type === 'img') && unit(p.x) && unit(p.y)) { ok.x = r4(p.x); ok.y = r4(p.y); }
          if (cur.type === 'ink' && Array.isArray(p.pts)) { const pts = p.pts.slice(0, 5000).filter(pair).map((q) => q.map(r4)); if (pts.length) ok.pts = pts; }
          if (cur.type === 'shape' && pair(p.a) && pair(p.b)) { ok.a = p.a.map(r4); ok.b = p.b.map(r4); }
          if (Object.keys(ok).length) { an.update(o.id, ok); n++; }
        }
      }
    } finally { if (an.end) an.end(); }
    return n;
  }
  /** the native viewer closed on a page: the reader goes there */
  L.nativeViewerBack = (json) => { L.nativeToolsBack(); let o = null; try { o = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { o = null; } if (!o || typeof o !== 'object') return 0;
    let n = Array.isArray(o.ops) ? applyViewerOps(o.ops) : 0; const c = A.active(); const p = Number(o.page);
    if (Number.isInteger(p) && p >= 0 && c && c.src && p < c.src.count) { try { if (A.mode === 'viewer') A.viewer.goTo(p, false); else if (A.reader) A.reader.goTo(p); n++; } catch (e) { /* stay */ } }
    return n; };

  // ---- native Office viewer -----------------------------------------------------------------------
  /** copies the open Word / Excel / PowerPoint file to the app (in pieces) and opens the native viewer on it */
  async function openOffice() {
    if (!has('nativeOffice') || !has('officeBegin')) return false; const rec = A.current, c = A.active(); if (!rec || !c || !c.src || !['docx', 'xlsx', 'pptx'].includes(c.src.type)) return false;
    const full = await A.db.get(rec.id), path = await officeUpload(full && full.blob, c.src.type); if (!path) return false;
    try { return !!N().nativeOffice(path, rec.title || '', document.documentElement.lang || 'en'); } catch (e) { return false; }
  }
  /** copies a Word / Excel / PowerPoint file to the app in pieces; its path there, or '' */
  async function officeUpload(blob, type) {
    if (!blob || !blob.size || !has('officeBegin') || !['docx', 'xlsx', 'pptx'].includes(type)) return '';
    const b64 = (buf) => { const u = new Uint8Array(buf); let x = ''; for (let i = 0; i < u.length; i += 0x8000) x += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(x); };
    try { const id = N().officeBegin(type); if (!id) return '';
      for (let o = 0; o < blob.size; o += 700000) if (!N().officeChunk(id, b64(await blob.slice(o, o + 700000).arrayBuffer()))) return '';
      return N().officeEnd(id, blob.size) || '';
    } catch (e) { return ''; }
  }
  // ---- Office files as Pagae pages ---------------------------------------------------------------
  const pageJobs = new Map(), pageWait = new Map();
  /** the phone finished laying out an Office file (url of the pages, or the reason it could not) */
  L.officePagesDone = (key, url, err) => { const r = pageWait.get(key); if (r) { pageWait.delete(key); r({ url: url || '', err: err || (url ? '' : 'failed') }); } return 1; };
  /** the Office book [rec] (its file [blob]) as Pagae pages: a PDF made on the phone once and kept in its cache; null when this phone cannot */
  function officePages(rec, blob) {
    if (!has('officePagesStart') || !has('officePagesUrl') || !has('officeBegin') || !rec || !blob) return Promise.resolve(null);
    const key = ('b' + String(rec.id)).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 56) + '-' + blob.size + '-' + (rec.rev || 0) + (rec.type === 'xlsx' && rec.fit ? '-fit' : '');
    if (pageJobs.has(key)) return pageJobs.get(key);
    const job = (async () => {
      let url = ''; try { url = N().officePagesUrl(key) || ''; } catch (e) { url = ''; }
      if (!url) {
        const path = await officeUpload(blob, rec.type); if (!path) return null;
        const done = new Promise((res) => { pageWait.set(key, res); setTimeout(() => { if (pageWait.get(key) === res) { pageWait.delete(key); res({ url: '', err: 'timeout' }); } }, 300000); });
        if (!N().officePagesStart(path, key)) { pageWait.delete(key); return null; }
        const r = await done; if (!r.url) throw new Error(r.err); url = r.url;
      }
      const res = await fetch(url); if (!res.ok) throw new Error('pages ' + res.status);
      return new Blob([await res.blob()], { type: 'application/pdf' });
    })();
    pageJobs.set(key, job); job.finally(() => pageJobs.delete(key)).catch(() => {});
    return job;
  }
  /** opens the native text correction screen on the open Office book; the corrected copy comes back as a new book */
  async function officeEdit(rec) {
    if (!has('officeEdit') || !rec || !['docx', 'xlsx', 'pptx'].includes(rec.type)) return false;
    const full = await A.db.get(rec.id), path = await officeUpload(full && full.blob, rec.type); if (!path) return false;
    try { return !!N().officeEdit(path, rec.title || '', document.documentElement.lang || 'en'); } catch (e) { return false; }
  }
  /** opens the native Office editor on the open Office book; every save comes back through L.nativeStudioBack and replaces the book's bytes */
  async function officeStudio(rec) {
    if (!has('officeStudio') || !rec || !['docx', 'xlsx', 'pptx'].includes(rec.type)) return false;
    const full = await A.db.get(rec.id), path = await officeUpload(full && full.blob, rec.type); if (!path) return false;
    try { return !!N().officeStudio(path, rec.title || '', String(rec.id), document.documentElement.lang || 'en'); } catch (e) { return false; }
  }
  /** the editor saved: {id, path, name[, copy][, op]}; the file is in the app's incoming folder (only plain file names are taken).
   *  It takes the book's place, or with copy it is added beside it as a new book; op "book" / "viewer" then opens the book that way
   *  ({id, op} alone: nothing changed, only open it) */
  L.nativeStudioBack = async (json) => {
    try { const o = JSON.parse(json); if (!o || typeof o.id !== 'string') return 0;
      const op = o.op === 'book' || o.op === 'viewer' ? o.op : null, t = (k) => (L.i18n ? L.i18n.t(k) : k);
      if (o.path != null && !/^[A-Za-z0-9._-]+$/.test(o.path)) return 0;
      if (o.path) {
        const blob = await (await fetch('/incoming/' + o.path)).blob();
        if (o.copy) { const nid = await A.importBlob(blob, String(o.name || o.path).replace(/[\\/]/g, '_'), { open: false }); if (!nid) return 0; if (A.toast) A.toast(t('A copy was saved in your library.')); return 1; }
        const ok = await A.replaceBlob(o.id, blob); if (!ok) { if (A.toast) A.toast(t('Could not save the file.')); return 0; }
        try { if (has('officeSaved')) N().officeSaved(o.id, o.path); } catch (e) { /* the draft stays: harmless */ }
        if (!op && A.toast) A.toast(t('Saved in your library.'));
      } else if (!op) return 0;
      if (op) { const rec = await A.db.get(o.id); if (!rec) return 0; await A.openBook(rec, { mode: op }); }
      return 1; } catch (e) { return 0; }
  };
  /** the native viewer closed; "efai" asks for Efai on this document */
  L.nativeOfficeBack = (op) => { if (op === 'efai') { if (A.chat) A.chat.open(); return 1; } return 0; };

  // ---- native reading mode ------------------------------------------------------------------------
  /** opens native reading mode for the open PDF: its settings and position, recognised text of scanned pages, translation and Efai choices */
  async function openReading() {
    if (!has('nativeReading')) return false; const c = A.active(), rec = A.current; if (!rec || !c || !c.src || c.src.type !== 'pdf') return false;
    const doc = await toolsDoc(); if (!doc) return false;
    let ocr = {}; try { const d = JSON.parse(L.kv.getItem('lumen.ocr.' + rec.id) || 'null'); if (d && d.v === 1 && d.pages) ocr = d.pages; } catch (e) { ocr = {}; }
    let tr = {}; try { tr = JSON.parse(localStorage.getItem('lumen.tr.cfg') || '{}'); } catch (e) { tr = {}; }
    const cfg = A.efaiCfg ? A.efaiCfg() : { mode: 'groq' };
    let fs = {}; try { fs = A.store.get('stats.set', {}) || {}; } catch (e) { fs = {}; }
    const page = A.mode === 'viewer' && A.viewer ? A.viewer.current || 0 : (c.visiblePages ? (c.visiblePages()[0] || 0) : 0);
    const data = { doc, book: String(rec.id), title: rec.title || '', page, cfg: A.store.get('rf.cfg', {}), pos: A.store.get('rf.pos.' + rec.id, null), ocr,
      tr: { to: tr.to || '', model: tr.model || '' }, efai: { mode: cfg.mode, installId: L.installId ? L.installId() : '', version: L.VERSION || '' },
      focus: { on: fs.on !== false, focusMin: fs.focusMin || 25, breakMin: fs.breakMin || 5 } };
    try { return !!N().nativeReading(JSON.stringify(data), document.documentElement.lang || 'en'); } catch (e) { return false; }
  }
  /** what native reading mode handed back: settings, position, the page reached, the reading time */
  function applyReading(o) {
    if (!o || typeof o !== 'object') return 0; const rec = A.current; if (!rec || String(rec.id) !== o.book) return 0; let n = 0;
    if (o.cfg && typeof o.cfg === 'object') { const cur = A.store.get('rf.cfg', {}), c = o.cfg, ok = {};
      if (['serif', 'sans', 'mono', 'readable'].includes(c.font)) ok.font = c.font; if (['light', 'sepia', 'dark', 'black', 'custom'].includes(c.theme)) ok.theme = c.theme; if (['left', 'justify'].includes(c.align)) ok.align = c.align;
      for (const [k, lo, hi] of [['size', 12, 40], ['lh', 1.1, 2.6], ['ps', 0, 3], ['width', 30, 100], ['speed', 5, 200], ['rate', 0.4, 3], ['pitch', 0.5, 2]]) if (typeof c[k] === 'number' && c[k] >= lo && c[k] <= hi) ok[k] = c[k];
      for (const k of ['bg', 'fg']) if (/^#[0-9a-f]{6}$/i.test(c[k] || '')) ok[k] = c[k]; if (typeof c.voice === 'string' && c.voice.length < 200) ok.voice = c.voice; if (typeof c.follow === 'boolean') ok.follow = c.follow;
      A.store.set('rf.cfg', Object.assign({}, cur, ok)); n++; }
    if (o.pos && Number.isInteger(o.pos.i) && Number.isInteger(o.pos.n) && o.pos.i >= 0 && o.pos.i < o.pos.n) { A.store.set('rf.pos.' + rec.id, { i: o.pos.i, n: o.pos.n }); n++; }
    if (o.tr && typeof o.tr === 'object') { try { const t = JSON.parse(localStorage.getItem('lumen.tr.cfg') || '{}'); if (/^[a-z]{2}$/.test(o.tr.to || '')) t.to = o.tr.to; if (/^openai\/gpt-oss-(20|120)b$/.test(o.tr.model || '')) t.model = o.tr.model; localStorage.setItem('lumen.tr.cfg', JSON.stringify(t)); } catch (e) { /* no storage */ } }
    if (L.focus && L.focus.addTime && o.sec > 0) { if (L.focus.addTime(o.sec, o.pg || {})) n++; }
    const c = A.active(); if (Number.isInteger(o.page) && o.page >= 0 && c && c.src && o.page < c.src.count) { try { if (A.mode === 'viewer') A.viewer.goTo(o.page, false); else if (A.reader) A.reader.goTo(o.page); n++; } catch (e) { /* stay */ } }
    L.nativeToolsBack(); return n;
  }
  L.nativeReadingBack = (json) => { let o = null; try { o = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { o = null; } return applyReading(o); };

  // ---- native scanner and text recognition --------------------------------------------------------
  /** the native scanner (live page outline, Tesseract on the phone); the web scanner's saved signature goes over once */
  function openScan() {
    if (!has('nativeScan')) return false; let sig = ''; try { sig = (L.kv && L.kv.getItem('lumen.sig')) || ''; } catch (e) { sig = ''; }
    try { return !!N().nativeScan(JSON.stringify({ sig: /^data:image\/png;base64,/.test(sig) && sig.length < 3000000 ? sig : '', ocrLang: (L.ocr && L.ocr.state && L.ocr.state.lang) || 'tur+eng' }), document.documentElement.lang || 'en'); } catch (e) { return false; }
  }
  const ocrJobs = {};
  L.nativeOcrPage = (id, i, text) => { const j = ocrJobs[id]; if (j && Number.isInteger(i) && i >= 0) j.page(i, String(text || '')); };
  L.nativeOcrDone = (id, n, err) => { const j = ocrJobs[id]; if (j) { delete ocrJobs[id]; j.done(n | 0, String(err || '')); } };
  /** recognises [list] pages of the open book on the phone; [onPage](page, text) as each is read. Null when the app cannot (the web engine is used then). */
  async function ocrNative(list, lang, signal, onPage) {
    if (!has('ocrPages')) return null; const doc = await toolsDoc(); if (!doc) return null;
    if (signal && signal.aborted) { L.nativeToolsBack(); return 0; }   // Stop was tapped while the book was being handed over: nothing is started
    return new Promise((res, rej) => {
      let id = ''; try { id = N().ocrPages(doc, JSON.stringify(list), lang); } catch (e) { id = ''; }
      if (!id) { L.nativeToolsBack(); res(null); return; }
      ocrJobs[id] = { page: onPage, done: (n, err) => { L.nativeToolsBack(); if (err && !n) rej(new Error(err)); else res(n); } };
      if (signal) signal.addEventListener('abort', () => { try { N().ocrStop(id); } catch (e) { /* gone */ } }, { once: true });
    });
  }

  function wire() {
    const nv = $('o-nview'); if (nv && has('nativeViewer')) { const c = A.active(); nv.classList.toggle('hidden', !(c && c.src && c.src.type === 'pdf')); nv.onclick = async () => { $('opts-sheet').classList.add('hidden'); if (!(await openViewer())) A.toast(T('The native viewer could not open this file.', 'Yerel görüntüleyici bu dosyayı açamadı.')); }; }
    const dn = $('dvm-native'); if (dn && has('nativeOffice')) { dn.classList.remove('hidden'); dn.onclick = async () => { $('dv-sheet').classList.add('hidden'); if (!(await openOffice())) A.toast(T('The native viewer could not open this file.', 'Yerel görüntüleyici bu dosyayı açamadı.')); }; }
    const b = $('s-nbook'), l = $('s-nlib'), s = $('s-nset');
    const pn = $('pt-native'); if (pn && has('nativeTools')) { pn.classList.remove('hidden'); pn.onclick = async () => { pn.disabled = true; try { if (await openTools(L.pdftools && L.pdftools.st ? L.pdftools.st.act : '')) $('pt-sheet').classList.add('hidden'); } finally { pn.disabled = false; } }; }
    const ce = $('ch-native'); if (ce && has('nativeEfai')) { ce.classList.remove('hidden'); ce.onclick = async () => { if (!A.current) { A.toast(T('Open a book first, then come back here.', 'Önce bir kitap aç, sonra buraya dön.'), 3200); return; } ce.disabled = true; try { if (await openEfai()) $('sheet').classList.add('hidden'); } finally { ce.disabled = false; } }; }
    const an = $('an-native'); if (an && has('nativeNotes')) { an.classList.remove('hidden'); an.onclick = () => { if (openNotes()) $('an-sheet').classList.add('hidden'); }; }
    const sd = $('s-nstudy'); if (sd && has('nativeStudy')) { sd.classList.remove('hidden'); sd.onclick = () => { openStudy(); }; }
    if (s && has('nativeSettings')) { s.classList.remove('hidden'); s.onclick = () => { openSettings(); }; }
    if (b && has('nativeBook')) { b.classList.remove('hidden'); b.onclick = () => { openBook(); }; }
    const ab = $('s-nbook-auto'); if (ab && has('nativeBook')) { ab.classList.remove('hidden'); setAuto(autoOn()); ab.onclick = () => setAuto(!autoOn()); }
    if (l && has('nativeLibrary') && has('libBegin')) { l.classList.remove('hidden'); l.onclick = () => { openLibrary(); }; }
  }
  if (A.hooks && !A.hooks.__nbook) { const po = A.hooks.opened; A.hooks.opened = (...a) => { if (po) po(...a); takePending(a[1]); const nv = $('o-nview'); if (nv) nv.classList.toggle('hidden', !(has('nativeViewer') && a[0] && a[0].type === 'pdf')); try { autoOpen(...a); } catch (e) { /* the web book stays */ } }; A.hooks.__nbook = true; }
  L.nativeShell = { officePages, officeEdit, canEditOffice: () => has('officeEdit') && has('officeBegin'), officeStudio, canStudio: () => has('officeStudio') && has('officeBegin'), openCompare, openMap, cleanMapEdits, copyDoc, applyViewerOps, openViewer, openOffice, openReading, applyReading, openScan, ocrNative, toolsDoc, toolMarks, openTools, roomPicture, deskPicture, applyBookMarks, autoOpen, setAuto, efaiPages, efaiData, applyEfai, openEfai, notesData, applyNotes, openNotes, decks, applyStudy, openStudy, chosenPreset, settings, applySettings, openSettings, applyOps, openBook, look, marks, openLibrary, snapshot, sync, wire };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
