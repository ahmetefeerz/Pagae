/* Pagae 4.1 - covers that know the book.
 *
 * A book added to the library (or opened, when it was added before) gets a cover of its own, without a tap:
 *   look    on the phone: file id, a text fingerprint, title, contents, a few passages. Nothing is sent
 *   plan    the server's text model turns that into an art direction with three concepts (signed by the server)
 *   image   the server's Gemini model draws the best concept from the art direction alone; it never sees the book
 *   judge   a local check of the picture and a second model's look at the finished cover; one better attempt when it is weak
 *   done    the title and author are set here in real type, and the cover goes on the shelf
 * - The queue is stored after every step, so an ended app or a lost connection continues where it stopped.
 * - It works at walking pace: one book at a time, pauses between pages, never while a page is being turned.
 * - The PDF and its own first page are never touched. A cover the reader chose (or made in Book Studio) is never replaced.
 * - A book is known by its file and by its text: the same book, or another edition of the file, is not drawn twice.
 * - What leaves the phone needs the reader's one-time yes, and the server says whether the service is open at all. Protected files,
 *   short files and files that look personal (bills, statements, medical results) are left out.
 * The design itself is a Book Studio design (rec.design), so everything there keeps working on it. */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr), esc = A.esc;
  const API = 'https://lumen-efai-proxy-ahmetefeerz.vercel.app/api/cover', KEY = 'pagae.covers', KEEP = 60, MIN_PAGES = 12, DAY = 864e5;
  const WAIT = [60e3, 300e3, 1800e3, 108e5, 432e5];   // after a failed try: 1 min, 5 min, 30 min, 3 h, 12 h
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const cfg = { pace: 140, settle: 3500, max: 64 * 1048576 };   // the tests make it hurry; above [max] bytes a book is only read while it is open anyway

  // ---- what is remembered ---------------------------------------------------------------------------------------------------
  let db = null;   // { jobs: {bookId: job}, books: {ck: entry} }
  const store = () => { if (!db) { try { db = JSON.parse(L.kv.getItem(KEY) || 'null'); } catch (e) { db = null; } if (!db || db.v !== 1) db = { v: 1, jobs: {}, books: {} }; } return db; };
  function persist() { try { L.kv.setItem(KEY, JSON.stringify(store())); } catch (e) { console.warn('covers', e); } }
  const artKey = (ck, k) => 'lumen.cvr.' + ck + '.' + k;
  /** books not seen for longest are forgotten, their pictures with them; a cover that is on the shelf stays */
  async function tidy() {
    const d = store(), all = await A.db.all().catch(() => null); if (!all) return; const live = new Set(all.map((b) => b.id)), used = new Set(all.map((b) => b.coverOf).filter(Boolean));
    for (const id of Object.keys(d.jobs)) if (!live.has(id)) delete d.jobs[id];
    const old = Object.entries(d.books).filter(([ck]) => !used.has(ck)).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(KEEP); for (const [ck, e] of old) { for (const v of e.v || []) await L.kv.big.del(artKey(ck, v.k)); delete d.books[ck]; }
    persist();
  }

  // ---- may it run? ------------------------------------------------------------------------------------------------------------
  const wanted = () => A.store.get('autoCover', true) !== false && A.store.get('aiCover', null);   // null: not asked yet, true, false
  let svc = { on: null, auto: 1, at: 0 };
  async function service(force) {
    if (!force && svc.on !== null && Date.now() - svc.at < 6 * 3600e3) return svc;
    try { const r = await fetch(API, { method: 'GET', cache: 'no-store' }); if (r.status >= 500) throw new Error('down'); const j = r.ok ? await r.json() : {}; svc = { on: j.on === true, auto: clamp(+j.auto || 1, 1, 3), at: Date.now() }; }
    catch (e) { svc = { on: null, auto: 1, at: Date.now() }; }   // not reached: asked again at the next occasion
    return svc;
  }

  // ---- a look at the book, on the phone ---------------------------------------------------------------------------------------------
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  /** the id of a file: SHA-256 of all of it up to 16 MB, of its size and eight even samples of 256 KB beyond that (never the whole file in memory) */
  async function fileId(blob) {
    const n = blob.size; let part = blob; if (n > 16 * 1048576) { const s = 262144, ps = []; for (let i = 0; i < 8; i++) ps.push(blob.slice(Math.floor((n - s) * i / 7), Math.floor((n - s) * i / 7) + s)); part = new Blob([String(n), ...ps]); }
    return hex(await crypto.subtle.digest('SHA-256', await part.arrayBuffer())).slice(0, 20);
  }
  const fold = (s) => L.Efai.fold(String(s || '')), wordsOf = (s) => fold(s).match(/[\p{L}\p{N}]+/gu) || [];
  const mixh = (h, k) => { h = Math.imul(h ^ k, 0x9E3779B1); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA77); return (h ^ (h >>> 13)) >>> 0; };
  /** a fingerprint of the text (MinHash over groups of three words): two editions of one book are alike in most of the 24 numbers */
  function printOf(text) {
    const w = wordsOf(text).slice(0, 4000); if (w.length < 60) return null; const out = new Array(24).fill(0xFFFFFFFF);
    for (let i = 0; i + 2 < w.length; i++) { let h = 2166136261; const s = w[i] + ' ' + w[i + 1] + ' ' + w[i + 2]; for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619); for (let k = 0; k < 24; k++) { const x = mixh(h, k * 0x1B873593 + 7); if (x < out[k]) out[k] = x; } }
    return out;
  }
  const alike = (a, b) => (a && b ? a.reduce((n, x, i) => n + (x === b[i] ? 1 : 0), 0) / 24 : 0);
  /** the entry of a book that was drawn before: the same file, or the same text in about as many pages */
  function known(ck, print, count) { const B = store().books; if (B[ck]) return ck; for (const [k, e] of Object.entries(B)) if (alike(e.m, print) >= 0.7 && Math.abs((e.n || 0) - count) <= Math.max(6, count * 0.2)) return k; return null; }

  const PRIVATE = ['fatura', 'e fatura', 'e arsiv', 'dekont', 'hesap ozeti', 'ekstre', 'bordro', 'kimlik no', 'vergi no', 'vergi dairesi', 'epikriz', 'tahlil', 'recete', 'iban', 'hasta adi', 'ikametgah', 'adli sicil', 'pasaport', 'ozgecmis', 'invoice', 'bank statement', 'account number', 'payslip', 'pay slip', 'passport', 'medical record', 'patient name', 'date of birth', 'tax return', 'curriculum vitae', 'confidential', 'gizlidir'];
  /** bills, statements, results and papers with personal numbers: two such words at the front of a file that is no thick book */
  const looksPrivate = (text, count) => { if (count > 80) return false; const f = ' ' + wordsOf(text).slice(0, 1500).join(' ') + ' '; return PRIVATE.filter((w) => f.includes(' ' + w + ' ')).length >= 2; };
  /** what could name a person's account, number or address goes out of the passages before they are sent */
  const scrub = (s) => String(s || '').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, ' ').replace(/\b(?:https?:\/\/|www\.)\S+/gi, ' ').replace(/\bTR\d{2}[\d ]{10,30}\b/g, ' ').replace(/(?:\+?\d[\d ().-]{7,}\d)/g, ' ').replace(/\s+/g, ' ').trim();
  const JUNK = /^(untitled|adsiz|document|belge|microsoft word|scan|tarama|img|image|dsc|pdf|new|yeni|doc|output|print|book|kitap)?[\s\d_().-]*$/;

  const open = { id: null, src: null, at: 0 };   // the book on screen: its pages are read from the copy that is open
  /** is a page of the open book moving, or being drawn? */
  const reading = () => { const r = open.src && A.reader; return !!r && !!(r.busy || (r.queue && r.queue.length) || (r.curl && r.curl.active)); };
  /** the title page line by line, divided by " / ". The largest lines are one title, however often it was broken */
  async function titlePage(src, i, text) {
    const plain = text.replace(/\s*\n\s*/g, ' / '); let W = []; try { W = src.words ? await src.words(i) : []; } catch (e) { W = []; } if (!W.length || W.length > 400) return plain;
    const ls = []; for (const w of W) { const l = ls[ls.length - 1]; if (l && l.ln === w.ln) { l.t += ' ' + w.t; l.h = Math.max(l.h, w.h); } else ls.push({ ln: w.ln, t: w.t, h: w.h }); }
    const hs = ls.map((l) => l.h).sort((a, b) => a - b), top = hs[hs.length - 1], big = (l) => l.h > top * 0.9 && top > hs[0] * 1.25; return ls.reduce((s, l, k) => s + (k ? (big(l) && big(ls[k - 1]) ? ' ' : ' / ') : '') + l.t, '');
  }
  /** the passages: the first pages (title, contents, first chapter) and four places further in. Between two pages the reader has the phone */
  async function look(rec, src) {
    const n = src.count || rec.count || 1, first = [], later = [], put = async (i, into) => { let t = ''; try { t = (await src.text(i)) || ''; } catch (e) { t = ''; } if (t.trim()) into.push(into === first && !first.length ? await titlePage(src, i, t.trim()) : t.trim()); await sleep(cfg.pace); for (let k = 0; k < 25 && reading(); k++) await sleep(200); };
    let ocr = {}; try { const o = JSON.parse(L.kv.getItem('lumen.ocr.' + rec.id) || 'null'); ocr = (o && o.pages) || {}; } catch (e) { /* none */ }
    if (src.text) { for (let i = 0; i < Math.min(12, n); i++) await put(i, first); for (const k of [0.18, 0.34, 0.52, 0.72]) { const i = Math.floor(n * k); if (i >= 12 && i < n) await put(i, later); } }
    if (!first.length) for (const k of Object.keys(ocr).sort((a, b) => a - b).slice(0, 12)) first.push(String(ocr[k]));   // a scan whose text was recognised before
    let toc = []; try { toc = src.toc || (src.pdf && L.loadOutline ? await L.loadOutline(src.pdf.doc) : []) || []; } catch (e) { toc = []; }
    const h = await L.studio.hints(src, rec.title), head = first.join('\n'), private_ = looksPrivate(first.slice(0, 3).join('\n'), n);
    const text = scrub(first.slice(0, 4).map((t) => t.replace(/¶/g, ' ').slice(0, 1100)).concat(first.slice(4).map((t) => t.slice(0, 420)), later.map((t) => t.slice(0, 520))).join(' ¶ ')).slice(0, 8800);
    const lang = L.Efai.detectLang ? L.Efai.detectLang(text || rec.title) || '' : '';
    return { private: private_, print: printOf(head), thin: text.length < 80 && JUNK.test(fold(h.title || rec.title)), lang,
      book: { file: String(rec.title || '').slice(0, 160), title: h.title || rec.title, author: h.author || '', subject: scrub([h.subject, h.keywords].filter(Boolean).join(' · ')).slice(0, 300), lang, pages: n, toc: toc.map((o) => scrub(o.title)).filter(Boolean).slice(0, 40), text } };
  }

  // ---- the server ---------------------------------------------------------------------------------------------------------------
  class Stop extends Error { constructor(code, status) { super(code); this.code = code; this.status = status; } }
  async function ask(body, ms) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms); let r, j = null;
    try { r = await fetch(API, { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json', 'x-pagae-id': L.installId(), 'x-pagae-v': L.VERSION || '' }, body: JSON.stringify(body) }); try { j = await r.json(); } catch (e) { j = null; } }
    catch (e) { throw new Stop(navigator.onLine === false ? 'offline' : 'net', 0); } finally { clearTimeout(t); }
    if (!r.ok || !j) throw new Stop((j && j.error && j.error.code) || 'net', r.status); return j;
  }

  // ---- the picture ----------------------------------------------------------------------------------------------------------------
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, LIN = Array.from({ length: 256 }, (_, i) => lin(i));
  const lumOf = (h) => 0.2126 * LIN[parseInt(h.slice(1, 3), 16)] + 0.7152 * LIN[parseInt(h.slice(3, 5), 16)] + 0.0722 * LIN[parseInt(h.slice(5, 7), 16)], ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  /** brightness of a rectangle (fractions) of a canvas: average colour, the dark and bright ends, and how busy it is */
  function survey(c, x, y, w, h) {
    const o = document.createElement('canvas'); o.width = 48; o.height = Math.max(8, Math.min(72, Math.round(48 * (h * c.height) / (w * c.width)))); const g = o.getContext('2d', { willReadFrequently: true }); g.drawImage(c, x * c.width, y * c.height, w * c.width, h * c.height, 0, 0, o.width, o.height);
    const d = g.getImageData(0, 0, o.width, o.height).data, ls = [], N = o.width * o.height; let r = 0, gg = 0, b = 0, edge = 0; for (let i = 0; i < N; i++) { r += d[i * 4]; gg += d[i * 4 + 1]; b += d[i * 4 + 2]; ls.push(0.2126 * LIN[d[i * 4]] + 0.7152 * LIN[d[i * 4 + 1]] + 0.0722 * LIN[d[i * 4 + 2]]); }
    const s = ls.map((v) => Math.sqrt(v)); for (let i = 0; i < N; i++) { if ((i + 1) % o.width) edge += Math.abs(s[i] - s[i + 1]); if (i + o.width < N) edge += Math.abs(s[i] - s[i + o.width]); }
    const q = ls.slice().sort((a, b2) => a - b2), at = (k) => q[Math.min(N - 1, Math.floor(N * k))], m = s.reduce((a, v) => a + v, 0) / N;
    return { rgb: [r / N, gg / N, b / N], lo: at(0.04), hi: at(0.96), mid: at(0.5), busy: edge / N, dev: Math.sqrt(s.reduce((a, v) => a + (v - m) * (v - m), 0) / N) };
  }
  /** what a picture must have before anybody looks at it: content, no flat frame around it, a calm place for the title */
  function inspect(c) {
    const all = survey(c, 0, 0, 1, 1), top = survey(c, 0.08, 0.05, 0.84, 0.33), bot = survey(c, 0.08, 0.6, 0.84, 0.33), flaws = [];
    if (all.dev < 0.012 && all.busy < 0.004) flaws.push('blank'); if (Math.min(top.busy, bot.busy) > 0.11) flaws.push('space');
    return { flaws, zone: top.busy <= bot.busy ? 'top' : 'bottom', top: top.busy, bottom: bot.busy };
  }
  /** a flat border the model drew around its picture is cut off */
  function trim(bmp) {
    const W = bmp.width, H = bmp.height, c = document.createElement('canvas'); c.width = 120; c.height = Math.round(120 * H / W); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data, px = (x, y) => { const i = (y * c.width + x) * 4; return [d[i], d[i + 1], d[i + 2]]; }, near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 14;
    const flat = (pts) => pts.every((p) => near(p, pts[0])), row = (y) => Array.from({ length: c.width }, (_, x) => px(x, y)), col = (x) => Array.from({ length: c.height }, (_, y) => px(x, y)), k = px(0, 0), lim = Math.round(c.width * 0.12); let t = 0, b = 0, l = 0, r = 0;
    while (t < lim && flat(row(t)) && near(px(0, t), k)) t++; while (b < lim && flat(row(c.height - 1 - b)) && near(px(0, c.height - 1 - b), k)) b++; while (l < lim && flat(col(l)) && near(px(l, 0), k)) l++; while (r < lim && flat(col(c.width - 1 - r)) && near(px(c.width - 1 - r, 0), k)) r++;
    const s = W / c.width; return t && b && l && r && Math.max(t, b, l, r) < lim ? { x: (l + 1) * s, y: (t + 1) * s, w: W - (l + r + 2) * s, h: H - (t + b + 2) * s } : { x: 0, y: 0, w: W, h: H };
  }
  async function toCanvas(mime, data) {
    const bin = atob(data), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i); const bmp = await createImageBitmap(new Blob([u], { type: mime })), r = trim(bmp), k = Math.min(1, 1500 / r.h), c = document.createElement('canvas');
    c.width = Math.round(r.w * k); c.height = Math.round(r.h * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height); if (bmp.close) bmp.close(); return c;
  }

  // ---- the type on it ------------------------------------------------------------------------------------------------------------------
  let fontsP = null;
  /** Fraunces and Archivo, both already part of the app; other scripts (Cyrillic, Arabic, Chinese...) use the phone's own type */
  const fonts = () => fontsP || (fontsP = Promise.all([['PagaeSerif', 'books/blackholes/css/fraunces.woff2', '100 900', ''], ['PagaeSerif', 'books/blackholes/css/fraunces-ext.woff2', '100 900', 'U+0100-0130,U+0132-0151,U+0154-024F,U+1E00-1EFF'], ['PagaeSans', 'vendor/fonts/archivo-latin-wght-normal.woff2', '100 900', ''], ['PagaeSans', 'vendor/fonts/archivo-latin-ext-wght-normal.woff2', '100 900', 'U+0100-0130,U+0132-0151,U+0154-024F,U+1E00-1EFF']].map(async ([n, u, w, r]) => { try { const f = new FontFace(n, `url(${new URL(u, document.baseURI).href})`, r ? { weight: w, unicodeRange: r } : { weight: w }); await f.load(); document.fonts.add(f); } catch (e) { /* the phone's own type */ } })));
  const FACE = { serif: (w, s) => `${w} ${s}px PagaeSerif, "Noto Serif", Georgia, serif`, sans: (w, s) => `${w} ${s}px PagaeSans, Roboto, "Noto Sans", system-ui, sans-serif` };
  const LIT = new Set(['novel', 'history', 'romance', 'fantasy', 'poetry', 'philosophy', 'law', 'art', 'mystery', 'kids', 'general']);
  /** how the words are set: by concept and genre, so two books of one shelf do not look like one series */
  function recipe(s) {
    const a = s.art || {}, lit = LIT.has(a.genre || s.genre), odd = (s.seed >>> 3) % 2 === 1;
    if (a.kind === 'cinematic') return { face: lit ? 'serif' : 'sans', weight: lit ? 600 : 780, caps: true, track: lit ? 0.05 : 0.035, align: 'center', max: 10.4, lh: 1.04, rule: false };
    if (a.kind === 'minimal') return { face: odd ? 'sans' : 'serif', weight: odd ? 560 : 420, caps: false, track: -0.012, align: 'left', max: 8, lh: 1.1, rule: false };
    return { face: lit || odd ? 'serif' : 'sans', weight: lit ? 640 : 700, caps: false, track: -0.01, align: odd ? 'left' : 'center', max: 10.8, lh: 1.05, rule: true };
  }
  /** words in lines: the largest size that fits, then the lines made about equally long */
  function setType(g, text, font, w, h, max, min, lh, most, track) {
    const len = (t, sz) => g.measureText(t).width + track * sz * t.length, ws = []; g.font = font(max * 0.46);
    for (const x of String(text || '').split(/\s+/).filter(Boolean)) { const cs = [...x], n = Math.min(4, Math.ceil(len(x, max * 0.46) / (w * 0.94))), k = Math.ceil(cs.length / n); if (n < 2 || cs.length < 8) ws.push(x); else for (let i = 0; i < cs.length; i += k) ws.push(cs.slice(i, i + k).join('') + (i + k < cs.length && /\p{L}/u.test(cs[i + k]) && !/[\u3000-\u9fff]/.test(x) ? '-' : '')); }   // one word wider than the cover is divided
    const wrap = (sz, lim) => { g.font = font(sz); const out = []; let cur = ''; for (const x of ws) { const t = cur ? cur + ' ' + x : x; if (!cur || len(t, sz) <= lim) cur = t; else { out.push(cur); cur = x; } } if (cur) out.push(cur); return out; };
    let sz = max, ls = wrap(sz, w); const good = () => ls.length <= most && ls.length * sz * lh <= h && ls.every((l) => len(l, sz) <= w);
    while (!good() && sz > min) { sz = Math.max(min, sz * 0.95); ls = wrap(sz, w); }
    if (ls.length > most) { ls = ls.slice(0, most); ls[most - 1] = ls[most - 1].replace(/\s*\S*$/, '') + '…'; }
    g.font = font(sz); const wide = Math.max(1, ...ls.map((l) => len(l, sz))); if (wide > w) sz *= w / wide;
    if (ls.length > 1 && ls.length <= most) { let a = w * 0.4, b = w; for (let i = 0; i < 9; i++) { const m = (a + b) / 2, t = wrap(sz, m); if (t.length <= ls.length && t.every((l) => len(l, sz) <= w)) { b = m; ls = t; } else a = m; } }
    g.font = font(sz); return { size: sz, lines: ls, lh: sz * lh, h: ls.length * sz * lh, w: Math.max(0, ...ls.map((l) => len(l, sz))) };
  }
  /** ink for a place on the picture: the light or the dark one, whichever needs less help, and how strong the veil under it must be */
  function inkFor(z, light, dark) {
    const veil = (ink, end, to) => { for (let a = 0; a <= 0.86; a += 0.04) { const l = Math.pow(Math.pow(end, 1 / 2.2) * (1 - a) + (to ? a : 0), 2.2); if (ratio(lumOf(ink), l) >= 4.6) return a; } return 0.86; };
    const a = veil(light, z.hi, 0), b = veil(dark, z.lo, 1); return a <= b + 0.08 ? { ink: light, veil: a, white: false } : { ink: dark, veil: b, white: true };
  }
  function shade(g, W, H, y0, y1, up, k, rgb, white) {   // a veil in the picture's own tone, strongest behind the words
    if (k < 0.02) return; const c = rgb.map((v) => Math.round(white ? 255 - (255 - v) * 0.16 : v * 0.14)).join(','), gr = g.createLinearGradient(0, y0, 0, y1), a = (x) => `rgba(${c},${x.toFixed(3)})`;
    if (up) { gr.addColorStop(0, a(k)); gr.addColorStop(0.66, a(k)); gr.addColorStop(1, a(0)); } else { gr.addColorStop(0, a(0)); gr.addColorStop(0.34, a(k)); gr.addColorStop(1, a(k)); } g.fillStyle = gr; g.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0));
  }
  /** the front of a cover: the picture, and title, subtitle and author in type. Returns where the words are (for the tests) */
  function front(g, W, H, s, art) {
    const k = Math.max(W / art.width, H / art.height), dw = art.width * k, dh = art.height * k; g.imageSmoothingQuality = 'high'; g.drawImage(art, (W - dw) / 2, (H - dh) / 2, dw, dh);
    const R = Object.assign(recipe(s), { face: s.font === 'sans' ? 'sans' : 'serif', align: s.align === 'left' ? 'left' : 'center' }), u = H / 100, a = s.art || {}, up = a.zone !== 'bottom', M = W * 0.085, bw = W - 2 * M, F = (w) => (sz) => FACE[R.face](w, sz), lang = a.lang || undefined, caps = (t) => (R.caps ? String(t).toLocaleUpperCase(lang) : String(t));
    let title = String(s.title || ''), sub = String(s.subtitle || ''); if (!sub && title.length > 34) { const m = /^(.{6,60}?)\s*[:–—]\s+(.{6,})$/.exec(title); if (m) { title = m[1]; sub = m[2]; } }
    const left = R.align === 'left', rtl = /[\u0590-\u08ff]/.test(title), x = left ? (rtl ? W - M : M) : W / 2; g.textAlign = left ? (rtl ? 'right' : 'left') : 'center'; g.textBaseline = 'alphabetic'; try { g.direction = rtl ? 'rtl' : 'ltr'; } catch (e) { /* older WebView */ }
    const spaced = 'letterSpacing' in g, tr = (v) => { if (spaced) g.letterSpacing = v.toFixed(2) + 'px'; }; tr(0);
    const t = setType(g, caps(title), F(R.weight), bw, H * (sub ? 0.25 : 0.29), u * R.max * (s.titleScale || 1), u * 2.9, R.lh, 5, spaced ? R.track : 0), st = sub ? setType(g, sub, F(R.face === 'serif' ? 400 : 480), bw * 0.94, H * 0.075, u * 2.7, u * 1.7, 1.28, 3, 0) : null;
    const au = s.author ? setType(g, R.caps ? caps(s.author) : s.author, F(R.face === 'serif' ? 560 : 620), bw, H * 0.06, u * 3, u * 1.7, 1.2, 2, spaced && R.caps ? 0.1 : 0.01) : null;
    const gap = u * 1.8, block = t.h + (st ? gap + st.h : 0), aH = au ? au.h : 0, base = H * 0.945 - aH, y0 = up ? H * 0.07 : base - (au ? u * 3.6 : 0) - block, dark = '#15120f', light = '#fffaf2';
    const zt = survey(g.canvas, M / W, clamp(y0 / H, 0, 0.9), bw / W, clamp(block / H, 0.05, 0.5)), it = inkFor(zt, light, dark), za = au && up ? survey(g.canvas, M / W, base / H, bw / W, Math.max(0.03, aH / H)) : null, ia = za ? inkFor(za, light, dark) : it;
    if (up) { shade(g, W, H, 0, Math.min(H, y0 + block + H * 0.13), true, it.veil, zt.rgb, it.white); if (za) shade(g, W, H, base - H * 0.09, H, false, ia.veil, za.rgb, ia.white); } else shade(g, W, H, y0 - H * 0.13, H, false, it.veil, zt.rgb, it.white);
    const draw = (b, y, w, track, ink) => { g.font = F(w)(b.size); tr(track * b.size); g.fillStyle = ink; let yy = y + b.size * 0.8; for (const l of b.lines) { g.fillText(l, x + (left ? 0 : track * b.size / 2), yy); yy += b.lh; } tr(0); return { x: left ? (rtl ? x - b.w : x) : x - b.w / 2, y, w: b.w, h: b.h }; };
    const box = { title: draw(t, y0, R.weight, R.track, it.ink) }; if (st) box.subtitle = draw(st, y0 + t.h + gap, R.face === 'serif' ? 400 : 480, 0, it.ink); if (au) box.author = draw(au, base, R.face === 'serif' ? 560 : 620, R.caps ? 0.1 : 0.01, ia.ink);
    if (R.rule && au && !up) { g.fillStyle = it.ink; g.globalAlpha = 0.6; g.fillRect(left ? M : W / 2 - W * 0.05, base - u * 2, W * 0.1, Math.max(1, u * 0.18)); g.globalAlpha = 1; }
    const eff = (z, i) => { const end = i.white ? z.lo : z.hi, l = Math.pow(Math.pow(end, 1 / 2.2) * (1 - i.veil) + (i.white ? i.veil : 0), 2.2); return ratio(lumOf(i.ink), l); };
    return Object.assign(box, { contrast: Math.min(eff(zt, it), za ? eff(za, ia) : 99), veil: it.veil, zone: up ? 'top' : 'bottom', size: t.size });
  }

  // ---- on the shelf ------------------------------------------------------------------------------------------------------------------------
  /** changes a book's record, the open copy of it too (the reader writes that one back while reading) */
  async function patch(id, fn) { const live = A.current && A.current.id === id ? A.current : null, r = live || await A.db.get(id); if (!r) return null; await fn(r); await A.db.put(r); return r; }
  const toned = (pal) => { const S = L.studio, by = (pal || []).slice().sort((a, b) => lumOf(a) - lumOf(b)), bg = by[0] || '#22252b', hi = by[by.length - 1] || '#f2efe9'; return { bg, bg2: by[1] || bg, ink: S.readable(hi, bg), accent: by[Math.max(1, by.length - 2)] || hi }; };
  /** the design of variant [v] of entry [e]: a Book Studio design whose picture is the artwork */
  function specFor(rec, ck, v) {
    const e = store().books[ck], p = e.p || {}, c = (p.concepts || [])[v.c] || {}, own = rec.ownDesign || rec.design || {}, title = p.title || ((t) => t.charAt(0).toLocaleUpperCase(e.lang || undefined) + t.slice(1))(String(own.title || rec.title).replace(/[_\s]+/g, ' ').trim());
    const s = L.studio.design({ title, subtitle: p.subtitle || '', author: p.author || own.author || '' }, { genre: L.studio.GENRES.includes(p.genre) ? p.genre : undefined, source: 'ai' });
    const art = { kind: c.kind || 'editorial', zone: v.z || 'top', genre: p.genre || 'general', lang: e.lang || '' }, R = recipe({ art, seed: s.seed });
    return Object.assign(s, { font: R.face, align: R.align, aspect: own.aspect || 0.7, meta: own.meta, subtitle: p.subtitle || '', publisher: p.publisher || '', backText: own.backText || '', pal: c.palette && c.palette.length > 1 ? toned(c.palette) : s.pal, backMinimal: true, img: { front: '@' + ck + '.' + v.k, back: null }, imgLayout: 'art', art });
  }
  async function use(id, ck, v, byHand) {
    await fonts(); const r = await patch(id, async (rec) => { if (!rec.ownDesign && rec.design && rec.design.imgLayout !== 'art') rec.ownDesign = rec.design; await L.studio.apply(rec, specFor(rec, ck, v), { hist: false }); rec.coverOf = ck; if (byHand) rec.coverPick = 1; });
    if (r) await reveal(r); return r;
  }
  /** the new cover fades in over the old one on its card */
  async function reveal(rec) {
    const url = A.coverUrl(rec), b = L.library && L.library.books.find((x) => x.id === rec.id); if (b) for (const k of ['design', 'dThumb', 'dThumbHi', 'coverMode', 'coverOf', 'ownDesign', 'coverPick']) b[k] = rec[k];
    const el = document.querySelector(`#shelf .card[data-id="${rec.id}"] .cover`); if (!el) return; const n = document.createElement('i'); n.className = 'cv-new'; n.style.backgroundImage = `url(${url})`; el.prepend(n);
    const done = () => { el.style.backgroundImage = `url(${url})`; n.remove(); if (!el.querySelector('.dsgb') && rec.coverMode === 'design') { const d = document.createElement('span'); d.className = 'dsgb'; d.textContent = '✦'; d.title = T('Pagae design', 'Pagae tasarımı'); el.appendChild(d); } }; n.addEventListener('animationend', done, { once: true }); setTimeout(() => { if (n.isConnected) done(); }, 1400);
  }
  const LABEL = () => ({ look: T('Analysing the book', 'Analiz ediliyor'), plan: T('Analysing the book', 'Analiz ediliyor'), image: T('Preparing the cover', 'Kapak hazırlanıyor'), judge: T('Preparing the cover', 'Kapak hazırlanıyor'), again: T('Trying again', 'Tekrar deneniyor'), ready: T('Cover ready', 'Kapak hazır') });
  const shows = new Map();   // book id -> what its card says now
  const badge = (b) => { const k = shows.get(b.id); return k ? `<span class="cv-st${k === 'ready' ? ' ok' : ''}">${esc(LABEL()[k])}</span>` : ''; };
  function say(id, k) {
    if (k) shows.set(id, k); else shows.delete(id); const el = document.querySelector(`#shelf .card[data-id="${id}"] .cover`), o = el && el.querySelector('.cv-st'); if (o) o.remove(); if (el && k) el.insertAdjacentHTML('beforeend', badge({ id }));
    if (sheet.id === id) drawSheet(); if (k === 'ready') setTimeout(() => { if (shows.get(id) === 'ready') say(id, null); }, 3200);
  }

  // ---- the queue ------------------------------------------------------------------------------------------------------------------------------
  const mine = (rec) => !!(rec.coverPick || (rec.design && rec.design.source === 'user') || (rec.design && rec.coverMode === 'original'));   // the reader has chosen a cover
  /** does this book get a cover by itself? PDFs of a book's length, and EPUBs without a cover of their own */
  const fits = (rec, src) => !!rec && !rec.locked && !rec.deleted && !mine(rec) && !rec.coverOf && (rec.count || 0) >= MIN_PAGES && (rec.type === 'pdf' || (rec.type === 'epub' && !rec.comic && !(src && src.hasCover)));
  function enqueue(id, o = {}) { const d = store(), j = d.jobs[id]; if (j && !o.more && !o.again) { if (j.st === 'stop' && Date.now() > j.next) Object.assign(j, { st: j.ck && d.books[j.ck] && d.books[j.ck].tok ? 'image' : 'look', tries: 0, next: 0 }); persist(); return j; } d.jobs[id] = Object.assign({ st: 'look', tries: 0, next: 0, c: null, left: null, at: Date.now() }, o.job); persist(); return d.jobs[id]; }
  let running = false, timer = 0, held = new Map();
  const plan = (ms) => { clearTimeout(timer); timer = setTimeout(pump, clamp(ms, 0, 3600e3)); };
  const later = (j, code) => { j.tries++; if (j.tries > WAIT.length) { Object.assign(j, { st: 'stop', why: code, next: Date.now() + 3 * DAY }); delete j.book; return false; } j.next = Date.now() + WAIT[j.tries - 1]; return true; };
  const tomorrow = () => { const d = new Date(); d.setUTCHours(24, 5 + Math.floor(Math.random() * 25), 0, 0); return d.getTime(); };
  const waiting = () => Object.entries(store().jobs).filter(([, j]) => j.st !== 'done' && j.st !== 'stop');

  async function pump() {
    if (running) return; const ready = waiting().filter(([, j]) => j.next <= Date.now()); if (!ready.length) { const n = waiting().map(([, j]) => j.next); if (n.length) plan(Math.min(...n) - Date.now()); return; }
    if (wanted() === false) return; if (navigator.onLine === false) return;   // "online" wakes it
    running = true;
    try {
      const s = await service(); if (!s.on) { plan(s.on === null ? 300e3 : 3600e3); return; }
      if (wanted() !== true) { invite(); return; }
      const [id, j] = ready.sort((a, b) => (b[0] === open.id) - (a[0] === open.id) || (b[1].at || 0) - (a[1].at || 0))[0]; await work(id, j);
    } catch (e) { console.warn('covers', e); } finally { running = false; }
    if (waiting().length) plan(Math.max(300, Math.min(...waiting().map(([, j]) => j.next)) - Date.now()));
  }
  async function work(id, j) {
    const d = store(), end = (st, why) => { Object.assign(j, { st, why: why || '', next: st === 'stop' ? Date.now() + 3 * DAY : 0 }); delete j.book; };
    try {
      while (j.st !== 'done' && j.st !== 'stop' && j.next <= Date.now()) {
        if (wanted() !== true || navigator.onLine === false) return;
        say(id, j.tries ? 'again' : j.st); await STEP[j.st](id, j, d, end); j.tries = 0; persist();
      }
    } catch (e) {
      const c = e.code; if (!c) { console.warn('cover', e); later(j, 'error'); }
      else if (c === 'offline') j.next = Date.now() + 60e3; else if (c === 'off') { svc = { on: false, auto: 1, at: Date.now() }; j.next = Date.now() + 6 * 3600e3; }
      else if (c === 'budget' || c === 'phone') j.next = tomorrow(); else if (c === 'book') end(d.books[j.ck] && d.books[j.ck].v.length ? 'done' : 'stop', c);
      else if (c === 'token') { if (j.re) end('stop', c); else { j.re = 1; j.st = 'look'; if (d.books[j.ck]) d.books[j.ck].tok = ''; } }
      else if (c === 'blocked') { const e2 = d.books[j.ck], o = (e2 && e2.p.order) || [], n = o.find((x) => x !== j.c && !(j.no || []).includes(x)); j.no = (j.no || []).concat(j.c); if (n === undefined || j.no.length > 1 || j.hand) end(e2.v.length ? 'done' : 'stop', c); else Object.assign(j, { c: n, flaws: null, second: 0 }); }
      else later(j, c);
      persist();
    }
    if (j.st === 'done') say(id, shows.get(id) === 'ready' ? 'ready' : null); else say(id, j.st === 'stop' ? null : j.next > Date.now() ? (j.tries ? 'again' : null) : j.st);
  }
  const STEP = {
    async look(id, j, d, end) {
      const rec = A.current && A.current.id === id ? A.current : await A.db.get(id); if (!rec || !rec.blob || rec.deleted) { delete d.jobs[id]; end('done'); return; } if (!j.hand && mine(rec)) { end('done', 'mine'); return; }
      let src = null, own = false; const got = held.get(id); held.delete(id);
      if (open.id === id && open.src) { src = open.src; if (got && got !== src && got.close) got.close(); await sleep(Math.max(0, open.at + cfg.settle - Date.now())); if (open.id !== id) return; }   // the reader first
      else if (got) { src = got; own = true; } else if (rec.blob.size <= cfg.max) { src = await L.openBook(rec.blob, rec.title + '.' + rec.type); own = true; } else { j.next = Date.now() + DAY; return; }   // a very large book is read when it is open anyway
      let o; const ck = await fileId(rec.blob); try { o = await look(rec, src); } finally { if (own && src.close) src.close(); }
      const k = known(ck, o.print, rec.count || 1); j.ck = k || ck;
      if (k && d.books[k].v.length && !j.hand) { const e = d.books[k]; e.at = Date.now(); await finish(id, j, e); end('done', 'known'); return; }
      if (!j.hand && (o.private || o.thin)) { end('done', o.private ? 'private' : 'thin'); return; }
      d.books[j.ck] = Object.assign({ v: [] }, d.books[j.ck], { m: o.print, n: rec.count || 1, at: Date.now(), lang: o.lang }); j.book = o.book; j.st = 'plan';
    },
    async plan(id, j, d) {
      const e = d.books[j.ck]; if (!j.book || !e) { j.st = 'look'; return; } const r = await ask({ step: 'plan', ck: j.ck, book: j.book }, 50e3);
      if (!r.plan || !Array.isArray(r.plan.concepts) || !r.plan.concepts.length || !r.token) throw new Stop('plan'); const n = r.plan.concepts.length, order = (r.plan.order || []).filter((x) => Number.isInteger(x) && x >= 0 && x < n);
      e.p = Object.assign({}, r.plan, { order: order.length ? order : [0] }); e.tok = r.token; delete j.book;   // the passages are not kept once the plan is there
      if (j.c === null || j.c === undefined || j.c >= n) j.c = e.p.order[0]; if (j.left === null) j.left = Math.min(n, r.auto || 1) - 1; j.st = 'image';
    },
    async image(id, j, d) {
      const e = d.books[j.ck]; if (!e || !e.tok) { j.st = 'look'; return; } if (j.c === null || j.c === undefined) j.c = e.p.order[0];
      const r = await ask({ step: 'image', token: e.tok, concept: j.c, flaws: j.flaws || [] }, 75e3); let c; try { c = await toCanvas(r.mime, r.data); } catch (x) { throw new Stop('picture'); }
      const see = inspect(c), n = (e.n2 = (e.n2 || 0) + 1), k = j.c + '.' + n; if (see.flaws.includes('blank')) { if (j.second) throw new Stop('blocked'); j.second = 1; j.flaws = ['generic']; return; }
      if (!(await L.kv.big.put(artKey(j.ck, k), c.toDataURL('image/jpeg', 0.9)))) throw new Stop('storage');
      const want = (e.p.concepts[j.c] || {}).zone === 'bottom' ? 'bottom' : 'top', other = want === 'top' ? 'bottom' : 'top', z = see[want] > 0.05 && see[other] < see[want] * 0.6 ? other : want;   // the title goes where it was planned, unless the picture is much calmer elsewhere
      j.k = k; j.v = { k, c: j.c, z, s: 0, local: see.flaws }; j.st = 'judge';
    },
    async judge(id, j, d, end) {
      const e = d.books[j.ck], v = j.v; if (!e || !v) { j.st = 'image'; return; } await fonts();
      const rec = A.current && A.current.id === id ? A.current : await A.db.get(id); if (!rec) { delete d.jobs[id]; end('done'); return; }
      const im = await L.studio.artImage('@' + j.ck + '.' + v.k); if (!im) { j.st = 'image'; return; }
      const cv = document.createElement('canvas'); cv.height = 560; cv.width = Math.round(560 * 0.68); front(cv.getContext('2d', { willReadFrequently: true }), cv.width, cv.height, specFor(rec, j.ck, v), im); const ar = document.createElement('canvas'); ar.height = 480; ar.width = Math.round(480 * im.width / im.height); ar.getContext('2d').drawImage(im, 0, 0, ar.width, ar.height);
      let q = null; try { q = await ask({ step: 'judge', token: e.tok, concept: v.c, cover: cv.toDataURL('image/jpeg', 0.82), art: ar.toDataURL('image/jpeg', 0.8) }, 50e3); } catch (x) { if (x.code === 'offline' || (x.code !== 'token' && j.tries < 1)) throw x; }   // no judge after two tries: the local check decides
      const flaws = (q ? q.flaws : []).concat(v.local.filter((f) => !(q && q.flaws.includes(f)))).slice(0, 3), pass = q ? q.pass : !v.local.length; v.s = q ? q.score : v.local.length ? 5 : 6.5; v.bad = !!(q && (q.unsafe || (q.flaws || []).includes('text'))); delete v.local;
      e.v = e.v.filter((x) => x.k !== v.k).concat(v).slice(-8); e.at = Date.now();
      if (!pass && !j.second) { Object.assign(j, { second: 1, flaws: flaws.length ? flaws : ['generic'], st: 'image', v: null }); return; }   // one better attempt, never more
      const ofC = e.v.filter((x) => x.c === v.c && !x.bad).sort((a, b) => b.s - a.s)[0]; if (ofC && ofC.s >= 5) { for (const x of e.v.filter((y) => y.c === v.c && y !== ofC && y.bad)) { await L.kv.big.del(artKey(j.ck, x.k)); e.v.splice(e.v.indexOf(x), 1); } await finish(id, j, e, j.hand ? ofC : null); }
      else for (const x of e.v.filter((y) => y.c === v.c)) { await L.kv.big.del(artKey(j.ck, x.k)); e.v.splice(e.v.indexOf(x), 1); }   // not good enough: the cover made on the phone stays
      const more = j.left > 0 ? (e.p.order || []).find((x) => !e.v.some((y) => y.c === x) && x !== v.c) : undefined;
      if (more !== undefined) Object.assign(j, { c: more, left: j.left - 1, second: 0, flaws: null, v: null, st: 'image' }); else { j.v = null; end(e.v.length ? 'done' : 'stop', e.v.length ? '' : 'weak'); }
    },
  };
  /** the best picture of a book becomes its cover, unless the reader has chosen one in the meantime */
  async function finish(id, j, e, v) {
    const rec = A.current && A.current.id === id ? A.current : await A.db.get(id); if (!rec) return; if (!v) v = e.v.filter((x) => !x.bad).sort((a, b) => b.s - a.s)[0]; if (!v) return;
    if (!j.hand && (rec.coverPick || (rec.design && rec.design.source === 'user') || (rec.coverMode === 'original' && rec.design))) { say(id, null); return; }
    await use(id, j.ck, v, !!j.hand); say(id, 'ready'); if (open.id === id) A.toast(T('This book’s cover is ready.', 'Kitabın kapağı hazır.'), 2200);
  }

  // ---- when it starts ----------------------------------------------------------------------------------------------------------------------------
  /** the importer hands over the open source of a new book; true when it is kept (it is closed here after the look) */
  function take(rec, src) { if (wanted() === false || !fits(rec, src)) return false; enqueue(rec.id); plan(400); if (wanted() !== true || svc.on !== true || rec.size > cfg.max / 2 || held.size) return false; held.set(rec.id, src); setTimeout(() => { if (held.get(rec.id) === src) { held.delete(rec.id); if (src.close) src.close(); } }, 60e3); return true; }
  { const po = A.hooks.opened, pc = A.hooks.closed;
    A.hooks.opened = (src, rec, m) => { if (po) po(src, rec, m); Object.assign(open, { id: rec.id, src, at: Date.now() }); const j = store().jobs[rec.id]; if (wanted() === false || (!j && !fits(rec, src))) return; { const q = enqueue(rec.id); if (q.st === 'look' && !q.tries) q.next = 0; } plan(cfg.settle);
      if (wanted() === true && svc.on && (!j || (j.st !== 'done' && j.st !== 'stop')) && !told.has(rec.id)) { told.add(rec.id); setTimeout(() => { if (open.id === rec.id && shows.has(rec.id)) A.toast(T('This book’s cover is being prepared.', 'Kitabın kapağı hazırlanıyor.'), 2200); }, cfg.settle + 900); } };
    A.hooks.closed = () => { open.id = null; open.src = null; if (pc) pc(); plan(600); }; }
  const told = new Set(); addEventListener('online', () => { if (svc.on === null) svc.at = 0; for (const [, j] of waiting()) if (j.next > Date.now() && j.next < Date.now() + 9e5) j.next = 0; plan(1500); }); document.addEventListener('visibilitychange', () => { if (!document.hidden) plan(1500); });

  // ---- the one question ------------------------------------------------------------------------------------------------------------------------------
  /** once for the whole app, on the shelf, beside the books: it holds nothing up */
  function invite() {
    if ($('cv-ask') || wanted() !== null || !$('shelf')) return; const el = document.createElement('div'); el.id = 'cv-ask'; el.className = 'cv-ask'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', T('A cover for every book', 'Her kitaba özel kapak'));
    el.innerHTML = `<b>${esc(T('A cover for every book', 'Her kitaba özel kapak'))}</b><p>${esc(T('Efai can read what your books are about and design a cover for each, by itself. For this the title, the contents list and short passages go to Pagae’s server; the file does not, and the text is not stored. Protected files and papers that look personal, like bills, are left out. For readers aged 18 and over.', 'Efai kitaplarının konusunu anlayıp her birine kendiliğinden bir kapak tasarlayabilir. Bunun için kitabın adı, içindekiler listesi ve kısa bölümler Pagae sunucusuna gider; dosyanın kendisi gitmez, metin saklanmaz. Şifreli dosyalar ve fatura gibi kişisel görünen belgeler atlanır. 18 yaş ve üzeri içindir.'))}</p><div><button class="btn small primary" id="cv-yes">${esc(T('Design my covers', 'Kapakları tasarla'))}</button><button class="btn small ghost" id="cv-no">${esc(T('Only on this phone', 'Yalnızca telefonda'))}</button></div>`;
    $('shelf').before(el); $('cv-yes').onclick = () => { A.store.set('aiCover', true); el.remove(); plan(100); }; $('cv-no').onclick = () => { A.store.set('aiCover', false); el.remove(); A.toast(T('Covers are made on this phone. You can change this from a book’s ⋮ menu, under Cover.', 'Kapaklar bu telefonda yapılır. Bunu bir kitabın ⋮ menüsündeki Kapak bölümünden değiştirebilirsin.'), 4200); };
  }

  // ---- the cover sheet of a book ------------------------------------------------------------------------------------------------------------------------
  const sheet = { id: null };
  const kindName = (k) => ({ editorial: T('Publisher', 'Yayınevi'), cinematic: T('Cinematic', 'Sinematik'), minimal: T('Minimal', 'Minimal') }[k] || k);
  async function openSheet(id) { sheet.id = id; $('ls-title').textContent = T('Cover', 'Kapak'); $('ls-body').innerHTML = '<div id="cv-sheet"></div>'; $('lib-sheet').classList.remove('hidden'); await service(); await drawSheet(); }
  async function drawSheet() {
    const el = $('cv-sheet'), id = sheet.id; if (!el || !el.isConnected || $('lib-sheet').classList.contains('hidden')) { sheet.id = null; return; } const rec = await A.db.get(id); if (!rec || sheet.id !== id) return;
    const d = store(), j = d.jobs[id], ck = (j && j.ck) || rec.coverOf, e = ck && d.books[ck], vs = (e && e.v) || [], cur = rec.coverMode !== 'design' ? 'orig' : rec.design && rec.design.imgLayout === 'art' && rec.design.img.front && rec.design.img.front[0] === '@' ? rec.design.img.front.split('.').slice(1).join('.') : 'own', busy = j && j.st !== 'done' && j.st !== 'stop';
    const own = rec.ownDesign || (rec.design && rec.design.imgLayout !== 'art' ? rec.design : null), tile = (k, n, u) => `<button class="cv-tile${cur === k ? ' on' : ''}" data-cv="${esc(k)}" aria-pressed="${cur === k}"><canvas width="156" height="224"></canvas>${u ? `<img src="${u}" alt="">` : ''}<span>${esc(n)}</span></button>`;
    const can = wanted() !== false && svc.on && !rec.locked, st = busy ? LABEL()[shows.get(id) || 'image'] : j && j.why === 'private' ? T('This file looks personal, so nothing was sent.', 'Bu dosya kişisel görünüyor, bu yüzden hiçbir şey gönderilmedi.') : j && j.st === 'stop' ? T('No good cover could be made. The present one stays.', 'İyi bir kapak hazırlanamadı. Şimdiki kapak duruyor.') : svc.on === false ? T('Covers by Efai are not available right now. Covers made on this phone still work.', 'Efai kapakları şu an kullanılamıyor. Telefonda yapılan kapaklar çalışmaya devam ediyor.') : '';
    el.innerHTML = `<div class="cv-row">${rec.thumb ? tile('orig', T('Original', 'Orijinal'), rec.thumb) : ''}${own ? tile('own', T('Made on this phone', 'Telefonda yapılan')) : ''}${vs.map((v) => tile(v.k, kindName(((e.p.concepts || [])[v.c] || {}).kind))).join('')}</div>${st ? `<p class="note" id="cv-note" role="status">${esc(st)}</p>` : ''}
      <div class="nt-actions cv-acts">${can && !busy && vs.length && e.p && vs.length < e.p.concepts.length ? `<button class="sbtn" data-ca="more">${esc(T('Prepare the other designs', 'Diğer tasarımları hazırla'))}</button>` : ''}${can && !busy ? `<button class="sbtn" data-ca="again">${esc(vs.length ? T('Design again', 'Yeniden tasarla') : T('Design with Efai', 'Efai ile tasarla'))}</button>` : ''}<button class="sbtn" data-ca="save">${esc(T('Save as picture', 'Resim olarak kaydet'))}</button><button class="sbtn" data-ca="studio">${esc(T('Book Studio', 'Kitap Stüdyosu'))}</button></div>
      <label class="row switch"><div><strong>${esc(T('Covers by Efai for new books', 'Yeni kitaplara Efai kapağı'))}</strong><p>${esc(T('The title, the contents list and short passages go to the server, never the file.', 'Kitabın adı, içindekiler listesi ve kısa bölümler sunucuya gider, dosya asla gitmez.'))}</p></div><input type="checkbox" id="cv-auto" ${wanted() === true ? 'checked' : ''}></label>`;
    await fonts(); for (const b of el.querySelectorAll('[data-cv]')) { const k = b.dataset.cv, c = b.querySelector('canvas'); if (k === 'orig') { c.remove(); continue; } const s = k === 'own' ? own : specFor(rec, ck, vs.find((v) => v.k === k)); const im = await L.studio.images(id, s); c.getContext('2d').drawImage(L.studio.render(s, 'front', 156, 224, im), 0, 0); }
    el.querySelectorAll('[data-cv]').forEach((b) => { b.onclick = () => pick(id, b.dataset.cv); }); el.querySelectorAll('[data-ca]').forEach((b) => { b.onclick = () => act(id, b.dataset.ca); });
    $('cv-auto').onchange = (ev) => { A.store.set('aiCover', !!ev.target.checked); if (ev.target.checked) { const q = $('cv-ask'); if (q) q.remove(); if (A.store.get('autoCover', true) === false) A.store.set('autoCover', true); plan(200); } drawSheet(); };
  }
  /** the reader's choice: kept for good, nothing made later replaces it */
  async function pick(id, k) {
    const rec = await A.db.get(id), d = store(), ck = (d.jobs[id] && d.jobs[id].ck) || (rec && rec.coverOf); if (!rec) return; let r = null;
    if (k === 'orig') r = await patch(id, (x) => { x.coverMode = 'original'; x.coverPick = 1; }); else if (k === 'own') r = await patch(id, async (x) => { await L.studio.apply(x, x.ownDesign || x.design, { hist: false }); x.coverPick = 1; });
    else { const v = d.books[ck] && d.books[ck].v.find((x) => x.k === k); if (v) await use(id, ck, v, true); } if (r) await reveal(r); await drawSheet();
  }
  async function act(id, a) {
    const d = store(), rec = await A.db.get(id); if (!rec) return; const j = d.jobs[id] || {}, ck = j.ck || rec.coverOf, e = d.books[ck];
    if (a === 'studio') { $('lib-sheet').classList.add('hidden'); L.studio.open(id); return; } if (a === 'save') { exportPng(rec); return; }
    if (wanted() !== true) { $('lib-sheet').classList.add('hidden'); invite(); const q = $('cv-ask'); if (q) q.scrollIntoView({ block: 'center' }); return; }
    const has = e && e.tok && e.p, left = has ? e.p.order.filter((x) => !e.v.some((v) => v.c === x)) : [];
    if (a === 'more' && left.length) enqueue(id, { again: 1, job: { st: 'image', ck, c: left[0], left: left.length - 1, more: 1 } });
    else { const cur = rec.design && rec.design.art && has ? e.p.concepts.findIndex((c) => c.kind === rec.design.art.kind) : -1; enqueue(id, { again: 1, job: has ? { st: 'image', ck, c: cur >= 0 ? cur : e.p.order[0], left: 0, hand: 1, flaws: ['generic'] } : { st: 'look', hand: 1 } }); }
    say(id, 'image'); plan(50);
  }
  async function exportPng(rec) {
    try { let c; if (rec.coverMode === 'design' && rec.design) { const h = 1500, w = Math.round(h * (rec.design.aspect || 0.7)); await fonts(); c = L.studio.render(rec.design, 'front', w, h, await L.studio.images(rec.id, rec.design)); } else { const src = await L.openBook(rec.blob, rec.title + '.' + rec.type); c = await src.render(0, 1500); if (src.close) src.close(); }
      const blob = await new Promise((r) => c.toBlob(r, 'image/png')), name = String(rec.title || 'kapak').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) + ' - ' + T('Cover', 'Kapak') + '.png';
      if (L.native) await L.native.sendFile(blob, name, 'image/png', 'save'); else { const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = name; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 4000); }
    } catch (e) { console.warn(e); A.toast(T('The picture could not be saved.', 'Resim kaydedilemedi.'), 2600); }
  }

  L.covers = { take, _recipe: recipe, enqueue, badge, openSheet, front, fonts, inspect, trim, service, cfg, artKey, tidy, pump: () => plan(0), _test: { store, fits, mine, look, fileId, printOf, alike, known, looksPrivate, scrub, setType, survey, inkFor, waiting, get running() { return running; }, get svc() { return svc; }, set svc(v) { svc = v; } } };
  if (L.kv && L.kv.ready) L.kv.ready.then(() => { setTimeout(() => { tidy().catch(() => {}); plan(2500); }, 4000); });
})();
