/* Pagae 1.8 - EPUB books (EPUB 2 and 3). The book is read from its own files (container, package, spine, table of contents)
 * and set into pages by Pagae's own small typesetter: headings, paragraphs, bold / italic, lists, quotes, tables as rows, pictures.
 * Because every page is a real page (render / text / words), the 3D book, the scrolling viewer, text selection, highlights,
 * search, bookmarks and Efai work as they do for PDFs. The original file is never changed or converted.
 * The reader's look (text size, line spacing, margins, font, paper) sets the pages again; the place in the book is kept by
 * position in the text, not by page number. Fixed-layout books show one picture page per spine item.
 * 3.0: real books are rarely clean. Paths, encodings, XML errors, pictures set in CSS, drawings and wrapped or partly missing
 * packages are read as far as they can be; what cannot be read is said (DRM, missing pictures) instead of shown as an empty page.
 * Books of pictures are recognised as comics (src.comic) and keep the shape of their own pages. Pictures are read when drawn.
 * A book may ask for Pagae's richer page setting with <meta property="pagae:layout">rich</meta> (the sample book does): panels
 * behind an <aside>, small captions, page breaks from CSS, single designed pages between flowing ones
 * (rendition:layout-pre-paginated on an itemref), and things that live on the page (data-live, data-ask; see live.js). Every
 * other book keeps the page setting it has always had, so highlights stay where they are.
 * Not handled (yet): vertical writing, footnote pop-ups, embedded fonts in flowing text. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {});
  const PW = 1000, ASPECT = 0.66, PH = Math.round(PW / ASPECT);
  const LOOK_KEY = 'lumen.epubLook';
  const LOOK0 = { size: 1, lh: 1.5, margin: 1, font: 'serif', theme: 'paper' };
  const FONTS = { serif: '"Noto Serif", Georgia, "Times New Roman", serif', sans: 'system-ui, Roboto, "Noto Sans", sans-serif' };
  const THEMES = { paper: { bg: '#fbf8f1', ink: '#1f1d1a', dim: '#8a8478', link: '#2f5d9e', panel: '#efeadd' }, sepia: { bg: '#f3e9d2', ink: '#3a2e20', dim: '#8f7a5c', link: '#7a4a1c', panel: '#e8dabc' }, night: { bg: '#17181c', ink: '#d7d2c7', dim: '#77736b', link: '#8fb4e8', panel: '#23252d' } };
  const OPS = 'http://www.idpf.org/2007/ops';

  function look() { try { return Object.assign({}, LOOK0, JSON.parse(localStorage.getItem(LOOK_KEY) || '{}')); } catch (e) { return Object.assign({}, LOOK0); } }
  function setLook(p) { const l = Object.assign(look(), p); l.size = Math.max(0.75, Math.min(1.8, +l.size || 1)); l.lh = Math.max(1.2, Math.min(2, +l.lh || 1.5)); l.margin = Math.max(0.5, Math.min(1.8, +l.margin || 1)); if (!FONTS[l.font]) l.font = 'serif'; if (!THEMES[l.theme]) l.theme = 'paper'; try { localStorage.setItem(LOOK_KEY, JSON.stringify(l)); } catch (e) { /* private mode */ } return l; }

  // ---- reading the package -----------------------------------------------------------------------------------------------
  const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
  const bad = (d) => !d || !d.documentElement || d.getElementsByTagName('parsererror').length > 0;
  const T = (en, tr) => (L.i18n ? L.i18n.t(en, tr) : en);
  const err = (en, tr, extra) => Object.assign(new Error(T(en, tr)), { kind: 'epub' }, extra || {});
  function norm(p) { const out = []; for (const s of p.replace(/\\/g, '/').split('/')) { if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); } return out.join('/'); }
  const dirOf = (p) => p.replace(/[^/]*$/, '');
  const plain = (h) => { try { return decodeURIComponent(h); } catch (e) { return h; } };
  const resolve = (base, href) => { const h = plain(String(href || '').trim().split('#')[0].split('?')[0]); return norm(/^[\\/]/.test(h) ? h : dirOf(base) + h); };
  const nameIs = (n, name) => { const l = (n.localName || '').toLowerCase(); return l === name || l.endsWith(':' + name); };   // the lenient parser keeps "dc:title" as one name
  const byLocal = (el, name) => (el ? [...el.getElementsByTagName('*')].filter((n) => nameIs(n, name)) : []);
  const IMG = /\.(jpe?g|jpe|jfif|png|webp|gif|bmp|avif|svg)$/i, HTML = /\.(x?html?|xht)$/i, natural = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
  const isImg = (it) => /^image\//.test(it.type) || IMG.test(it.path), isSvg = (it) => /svg/.test(it.type) || /\.svg$/i.test(it.path);
  /** XML that real books get wrong: HTML entities, a bare "&" or "<" */
  const mend = (s) => s.replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);)/gi, '&amp;').replace(/<(?![\w!?/:])/g, '&lt;');
  function readXml(s) { let d = xml(s); if (bad(d)) d = xml(mend(s)); if (bad(d)) d = new DOMParser().parseFromString(s.replace(/<\?xml[^>]*\?>/i, ''), 'text/html'); return d; }

  /** is this zip an EPUB? (mimetype file, a container, or a package file; never a Word file) */
  async function isEpub(zip) {
    if (zip.has('word/document.xml') || zip.has('xl/workbook.xml') || zip.has('ppt/presentation.xml')) return false;
    const m = zip.find('mimetype'); if (m && /application\/epub\+zip/.test(await zip.text(m).catch(() => ''))) return true;
    return zip.has('META-INF/container.xml') || zip.names.some((n) => /\.opf$/i.test(n));
  }
  /** a book whose files are encrypted cannot be read by any reader but its shop's; scrambled fonts are harmless */
  async function checkDrm(zip, spine) {
    if (!zip.has('META-INF/encryption.xml')) return; const d = readXml(await zip.text('META-INF/encryption.xml')), locked = new Set();
    for (const e of byLocal(d, 'encrypteddata')) { const m = byLocal(e, 'encryptionmethod')[0], a = m ? m.getAttribute('Algorithm') || m.getAttribute('algorithm') || '' : ''; if (/idpf\.org\/2008\/embedding|adobe\.com\/pdf\/enc/i.test(a)) continue; for (const r of byLocal(e, 'cipherreference')) { const f = zip.find(resolve('', r.getAttribute('URI') || r.getAttribute('uri'))); if (f) locked.add(f); } }
    if (spine.some((it) => locked.has(it.path))) throw err('This book is protected by its shop (DRM). It can only be read in the app it was bought in.', 'Bu kitap satıcısı tarafından korunuyor (DRM). Yalnızca satın alındığı uygulamada okunabilir.', { drm: true });
  }
  async function readPackage(zip) {
    let opfPath = null;
    if (zip.has('META-INF/container.xml')) for (const r of byLocal(readXml(await zip.text('META-INF/container.xml')), 'rootfile')) { opfPath = opfPath || zip.find(r.getAttribute('full-path') || ''); }
    if (!opfPath) opfPath = zip.names.filter((n) => /\.opf$/i.test(n)).sort((a, b) => a.split('/').length - b.split('/').length || natural(a, b))[0] || null;
    const loose = (re) => zip.names.filter((n) => re.test(n) && !/(^|\/)(nav|toc|cover-?page)\.x?html?$/i.test(n)).sort(natural).map((n) => ({ id: n, path: n, type: L.zipfs.mimeOf(n) || 'application/xhtml+xml', props: '' }));
    if (!opfPath) { const spine = loose(HTML); if (!spine.length) throw err('This EPUB has no package file and no pages that could be read instead.', 'Bu EPUB\'un paket dosyası yok, yerine okunabilecek sayfa da bulunamadı.'); return { opfPath: '', title: '', author: '', lang: '', rtl: false, spine, all: spine, cover: null, fixed: false, nav: null, ncx: null, rebuilt: true }; }
    const od = readXml(await zip.text(opfPath)), meta = byLocal(od, 'metadata')[0] || od, text = (n) => { const e = byLocal(meta, n)[0]; return e ? (e.childNodes[0] && e.childNodes[0].nodeType === 3 ? e.childNodes[0].nodeValue : e.textContent).trim() : ''; };
    const items = new Map(); for (const it of byLocal(od, 'item')) { const want = resolve(opfPath, it.getAttribute('href')), id = it.getAttribute('id') || want; items.set(id, { id, path: zip.find(want) || want, ok: zip.has(want), type: (it.getAttribute('media-type') || '').toLowerCase(), props: it.getAttribute('properties') || '' }); }
    const all = [...items.values()], spineEl = byLocal(od, 'spine')[0], refs = byLocal(spineEl || od, 'itemref').map((r) => { const it = items.get(r.getAttribute('idref')); if (it && /rendition:layout-pre-paginated/.test(r.getAttribute('properties') || '')) it.solo = true; return { no: r.getAttribute('linear') === 'no', it }; }).filter((r) => r.it && r.it.ok);
    let spine = refs.filter((r) => !r.no).map((r) => r.it), rebuilt = false; if (!spine.length) spine = refs.map((r) => r.it);
    if (!spine.length) { rebuilt = true; spine = all.filter((it) => it.ok && (/html/.test(it.type) || HTML.test(it.path)) && !/\bnav\b/.test(it.props)); if (!spine.length) spine = loose(HTML); }
    let cover = null; for (const it of all) if (/cover-image/.test(it.props) && it.ok) cover = it.path;
    const metas = byLocal(meta, 'meta'), named = (n) => { const e = metas.find((m) => (m.getAttribute('name') || '').toLowerCase() === n); return e ? e.getAttribute('content') || '' : ''; };
    if (!cover) { const it = items.get(named('cover')); if (it && it.ok && isImg(it)) cover = it.path; }
    let fixed = metas.some((e) => e.getAttribute('property') === 'rendition:layout' && e.textContent.trim() === 'pre-paginated') || /^(true|yes)$/i.test(named('fixed-layout')) || /comic|children/i.test(named('book-type'));
    const apple = 'META-INF/com.apple.ibooks.display-options.xml'; if (!fixed && zip.has(apple)) fixed = /name\s*=\s*["']fixed-layout["'][^>]*>\s*true/i.test(await zip.text(apple).catch(() => ''));
    const rich = metas.some((e) => e.getAttribute('property') === 'pagae:layout' && e.textContent.trim() === 'rich');
    const nav = all.find((it) => /\bnav\b/.test(it.props)) || null, ncxId = spineEl && spineEl.getAttribute('toc'), ncx = (ncxId && items.get(ncxId)) || all.find((it) => it.type === 'application/x-dtbncx+xml' || /\.ncx$/i.test(it.path)) || null;
    const rtl = (spineEl && spineEl.getAttribute('page-progression-direction')) === 'rtl' || /rtl/i.test(named('primary-writing-mode'));
    return { opfPath, title: text('title'), author: text('creator'), lang: text('language'), rtl, spine, all, cover, fixed, rich, nav, ncx, rebuilt };
  }
  /** table of contents: [{title, path, frag, depth}] from the EPUB 3 nav document or the EPUB 2 NCX */
  async function readToc(zip, pkg) {
    const out = [], at = (base, href) => { const p = resolve(base, href); return zip.find(p) || p; };
    if (pkg.nav && zip.has(pkg.nav.path)) {
      const d = readXml(await zip.text(pkg.nav.path)), navs = byLocal(d, 'nav'), toc = navs.find((n) => (n.getAttributeNS(OPS, 'type') || n.getAttribute('epub:type') || '') === 'toc') || navs[0];
      const walk = (ol, depth) => { for (const li of [...(ol ? ol.children : [])].filter((n) => nameIs(n, 'li'))) { const a = [...li.children].find((n) => nameIs(n, 'a') || nameIs(n, 'span')), sub = [...li.children].find((n) => nameIs(n, 'ol'));
        if (a) { const href = a.getAttribute('href') || ''; out.push({ title: a.textContent.replace(/\s+/g, ' ').trim(), path: href ? at(pkg.nav.path, href) : '', frag: href.includes('#') ? plain(href.split('#')[1]) : '', depth }); }
        if (sub) walk(sub, depth + 1); } };
      if (toc) walk(byLocal(toc, 'ol')[0], 0);
    }
    if (!out.length && pkg.ncx && zip.has(pkg.ncx.path)) {
      const d = readXml(await zip.text(pkg.ncx.path));
      const walk = (el, depth) => { for (const np of [...el.children].filter((n) => nameIs(n, 'navpoint'))) { const lab = byLocal(np, 'text')[0], con = [...np.children].find((n) => nameIs(n, 'content')) || byLocal(np, 'content')[0], src = con ? con.getAttribute('src') || '' : '';
        out.push({ title: lab ? lab.textContent.replace(/\s+/g, ' ').trim() : '', path: src ? at(pkg.ncx.path, src) : '', frag: src.includes('#') ? plain(src.split('#')[1]) : '', depth }); walk(np, depth + 1); } };
      const map = byLocal(d, 'navmap')[0]; if (map) walk(map, 0);
    }
    return out.filter((t) => t.title);
  }

  // ---- chapters into blocks ----------------------------------------------------------------------------------------------
  const SKIP = new Set(['script', 'style', 'head', 'title', 'desc', 'metadata', 'noscript', 'template', 'rt', 'rp', 'math', 'audio', 'video', 'iframe', 'form', 'button', 'input', 'select', 'textarea']);
  const BLOCK = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'pre', 'section', 'article', 'header', 'footer', 'aside', 'figure', 'figcaption', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'ul', 'ol', 'dl', 'dt', 'dd', 'nav', 'main', 'body', 'center', 'address', 'hgroup', 'caption']);
  const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
  /** the document of one page, or null when the file is not a page at all (NCX, CSS, a page map). An XHTML page with an error is
   *  read by the HTML parser; "<title/>" must be closed for it first, or everything after it would be the title. */
  function parseDoc(src) {
    let d = new DOMParser().parseFromString(src, 'application/xhtml+xml');
    if (bad(d)) { if (!/<\s*(html|body|p|div|img|svg|h[1-6]|span|section)\b/i.test(src)) return null; d = new DOMParser().parseFromString(src.replace(/^\s*<\?xml[^>]*\?>/i, '').replace(/<([a-z][\w:-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/>/gi, (m, t, a) => (VOID.test(t) ? m : `<${t}${a}></${t}>`)), 'text/html'); }
    const r = (d.documentElement.localName || '').toLowerCase(); return r === 'html' || r === 'svg' || r === 'body' ? d : null;
  }
  const bodyOf = (d) => d.body || byLocal(d, 'body')[0] || d.documentElement;
  const parseChapter = (src) => { const d = parseDoc(src); return d ? bodyOf(d) : null; };

  /** the few things a page needs from its own CSS: what is hidden, pictures set as backgrounds, alignment, bold and italic */
  const urlIn = (v) => { const m = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/i.exec(v || ''); return m ? m[1] || m[2] || m[3] || '' : ''; };
  function declared(css, base) {
    const o = {}, g = (re) => (re.exec(css) || [])[1];
    if (/(?:^|;)\s*display\s*:\s*none/i.test(css) || /(?:^|;)\s*visibility\s*:\s*hidden/i.test(css)) o.hide = true; else if (/(?:^|;)\s*display\s*:/i.test(css)) o.hide = false;
    const bg = urlIn(g(/(?:^|;)\s*background(?:-image)?\s*:\s*([^;]*url\((?:"[^"]*"|'[^']*'|[^)]*)\)[^;]*)/i)); if (bg) o.bg = { href: bg, base };
    const al = g(/(?:^|;)\s*text-align\s*:\s*(\w+)/i); if (al) o.align = /center|right/i.test(al) ? al.toLowerCase() : '';
    const w = g(/(?:^|;)\s*font-weight\s*:\s*(\w+)/i); if (w) o.b = /bold/i.test(w) || +w >= 600; const st = g(/(?:^|;)\s*font-style\s*:\s*(\w+)/i); if (st) o.i = /italic|oblique/i.test(st);
    if (/(?:^|;)\s*(?:page-)?break-before\s*:\s*(?:page|always)/i.test(css)) o.brk = true; return o;
  }
  /** "selector { declarations }" pairs with something in them that matters here; @media screen is entered, print is not */
  function rulesOf(css, base) {
    const out = []; css = css.replace(/\/\*[\s\S]*?\*\//g, ''); let i = 0;
    const read = (end) => { while (i < end) { const o = css.indexOf('{', i); if (o < 0 || o >= end) return; const sel = css.slice(i, o).replace(/^[\s\S]*;/, '').trim(); let d = 1, c = o + 1; for (; c < css.length && d; c++) { if (css[c] === '{') d++; else if (css[c] === '}') d--; }
      if (sel[0] === '@') { if (/^@media/i.test(sel) && !/print/i.test(sel)) { i = o + 1; read(c - 1); } } else { const p = declared(css.slice(o + 1, c - 1), base); if (Object.keys(p).length) out.push([sel, p]); } i = c; } };
    read(css.length); return out;
  }
  function styleMap(doc, rules) {
    const m = new Map(); for (const [sel, p] of rules) { let els; try { els = doc.querySelectorAll(sel); } catch (e) { continue; } if (els.length > 20000) continue; for (const el of els) m.set(el, Object.assign(m.get(el) || {}, p)); } return m;
  }
  const bestSrc = (set) => String(set || '').split(/,\s+/).map((s) => s.trim().split(/\s+/)).filter((x) => x[0]).sort((a, b) => (parseFloat(b[1]) || 1) - (parseFloat(a[1]) || 1)).map((x) => x[0])[0] || '';
  const XL = 'http://www.w3.org/1999/xlink', hrefOf = (n) => n.getAttributeNS(XL, 'href') || n.getAttribute('xlink:href') || n.getAttribute('href') || '';

  /** blocks: {k:'t', runs, lvl, list, quote, pre, align, ids} | {k:'img', path} | {k:'svg', el} | {k:'hr'}
   *  o.css: element -> its declarations; o.base: where relative links start */
  function blocksOf(body, path, o = {}) {
    const css = o.css || new Map(), from = o.base || path;
    const out = []; let cur = null, panels = 0, brk = false; const ids = [];
    const start = (x) => { flush(); cur = Object.assign({ k: 't', runs: [], lvl: 0, quote: 0, pre: false, align: '', ids: ids.splice(0) }, x); if (brk) { cur.brk = true; brk = false; } };
    const flush = () => { if (cur && cur.runs.some((r) => r.t.trim())) out.push(cur); else if (cur && cur.ids.length) ids.push(...cur.ids); cur = null; };
    const add = (t, st) => { if (!cur) start(st.block); const prev = cur.runs[cur.runs.length - 1]; if (prev && prev.b === st.b && prev.i === st.i && prev.sup === st.sup && prev.sub === st.sub && prev.mono === st.mono && prev.link === st.link) prev.t += t; else cur.runs.push({ t, b: st.b, i: st.i, sup: st.sup, sub: st.sub, mono: st.mono, link: st.link }); };
    const pic = (href, base, alt, x) => { if (!href) return false; flush(); out.push(Object.assign({ k: 'img', path: /^data:/i.test(href) ? href : resolve(base, href), alt: alt || '', ids: ids.splice(0) }, x)); return true; };
    const walk = (n, st) => {
      if (n.nodeType === 3) { let t = n.nodeValue; if (!st.block.pre) t = t.replace(/\s+/g, ' '); if (t && (t.trim() || (cur && cur.runs.length))) add(t, st); return; }
      if (n.nodeType !== 1) return; const tag = (n.localName || '').toLowerCase(); if (SKIP.has(tag)) return;
      const c0 = css.get(n), inl = n.getAttribute('style'), c = inl ? Object.assign({}, c0, declared(inl, from)) : c0; if ((c && c.hide) || n.hasAttribute('hidden')) return;
      const id = n.getAttribute('id'); if (id) { if (cur) cur.ids.push(id); else ids.push(id); }
      if (tag === 'img') { const p = (n.parentNode && nameIs(n.parentNode, 'picture')) ? bestSrc((n.parentNode.querySelector('source') || n).getAttribute('srcset')) : ''; pic(n.getAttribute('src') || bestSrc(n.getAttribute('srcset')) || p || n.getAttribute('data-src'), from, n.getAttribute('alt'), o.rich ? { live: n.getAttribute('data-live') || '', move: n.getAttribute('data-move') ? resolve(from, n.getAttribute('data-move')) : '', view: n.getAttribute('data-view') || '', panel: st.block.panel } : null); return; }
      if (tag === 'image') { pic(n.getAttribute('src') || hrefOf(n), from, ''); return; }
      if (tag === 'object' || tag === 'embed') { const h = n.getAttribute('data') || n.getAttribute('src') || ''; if (/^image\//i.test(n.getAttribute('type') || '') || IMG.test(h.split(/[?#]/)[0]) || /^data:image/i.test(h)) { pic(h, from, ''); return; } }
      if (tag === 'svg') { const pics = byLocal(n, 'image'); if (n.querySelector('path,rect,circle,ellipse,polygon,polyline,line,text,use') && !(pics.length === 1 && !n.querySelector('path,text,circle,ellipse,polygon,polyline,line,use'))) { flush(); out.push({ k: 'svg', el: n, base: from, ids: ids.splice(0) }); } else for (const im of pics) walk(im, st); return; }
      if (c && c.bg) pic(c.bg.href, c.bg.base, n.getAttribute('aria-label'));
      if (tag === 'br') { if (cur) add('\n', st); return; }
      if (tag === 'hr') { flush(); out.push({ k: 'hr' }); return; }
      const s = Object.assign({}, st);
      if (tag === 'b' || tag === 'strong' || /^h[1-6]$/.test(tag) || tag === 'th' || tag === 'dt') s.b = true;
      if (tag === 'i' || tag === 'em' || tag === 'cite' || tag === 'var') s.i = true;
      if (tag === 'sup' || tag === 'sub') { s.sup = true; s.sub = tag === 'sub'; }
      if (tag === 'code' || tag === 'kbd' || tag === 'samp' || tag === 'tt') s.mono = true;
      if (tag === 'a' && n.getAttribute('href')) s.link = true;
      if (c && tag !== 'body') { if (c.b !== undefined) s.b = c.b; if (c.i !== undefined) s.i = c.i; }
      if (o.rich && tag === 'table') { flush(); const cell = (c1) => { const rs = [], go = (x, q) => { if (x.nodeType === 3) { const v = x.nodeValue.replace(/\s+/g, ' '); if (v.trim() || rs.length) rs.push({ t: v, b: q.b, i: q.i, sup: q.sup, sub: q.sub }); return; } if (x.nodeType !== 1) return; const g = (x.localName || '').toLowerCase(), z = Object.assign({}, q); if (g === 'b' || g === 'strong') z.b = true; if (g === 'i' || g === 'em') z.i = true; if (g === 'sup' || g === 'sub') { z.sup = true; z.sub = g === 'sub'; } for (const y of x.childNodes) go(y, z); }; go(c1, { b: (c1.localName || '') === 'th' }); return rs; };
        const rows = byLocal(n, 'tr').map((tr) => [...tr.children].filter((x) => nameIs(x, 'td') || nameIs(x, 'th')).map(cell)).filter((x) => x.length); if (rows.length) out.push({ k: 'table', rows, head: !!byLocal(n, 'thead').length, ids: ids.splice(0) }); return; }
      if (tag === 'td' || tag === 'th') { if (cur && cur.runs.length) add('   ', s); for (const x of n.childNodes) walk(x, s); return; }
      if (BLOCK.has(tag)) {
        const b = Object.assign({}, st.block); s.block = b;
        if (o.rich) { if (c && c.brk) { flush(); brk = true; } if (tag === 'aside') b.panel = ++panels; if (tag === 'figcaption') b.cap = true; const q = n.getAttribute('data-ask'); if (q) b.ask = q; }
        if (/^h[1-6]$/.test(tag)) b.lvl = +tag[1];
        if (tag === 'blockquote') b.quote = (b.quote || 0) + 1;
        if (tag === 'pre') b.pre = true;
        if (tag === 'center' || tag === 'figcaption' || tag === 'caption') b.align = 'center';
        if (c && c.align !== undefined && tag !== 'body') b.align = c.align;
        if (tag === 'ul' || tag === 'ol') { b.list = { ol: tag === 'ol', n: +(n.getAttribute('start') || 1), depth: ((st.block.list && st.block.list.depth) || 0) + 1 }; for (const x of n.childNodes) walk(x, s); flush(); return; }
        flush(); if (tag === 'li') { const lst = st.block.list || { ol: false, n: 1, depth: 1 }; start(Object.assign({}, b, { bullet: lst.ol ? (lst.n++) + '.' : (lst.depth > 1 ? '◦' : '•'), depth: lst.depth })); }
        for (const x of n.childNodes) walk(x, s); flush(); return;
      }
      for (const x of n.childNodes) walk(x, s);
    };
    walk(body, { b: false, i: false, sup: false, mono: false, link: false, block: { lvl: 0, quote: 0, pre: false, align: '' } }); flush();
    if (ids.length) out.push({ k: 'anchor', ids: ids.splice(0) });
    return out;
  }

  // ---- picture sizes from their headers (no decoding) ---------------------------------------------------------------------
  function imgSize(u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    try {
      if (u8[0] === 0x89 && u8[1] === 0x50) return [v.getUint32(16), v.getUint32(20)];
      if (u8[0] === 0x47 && u8[1] === 0x49) return [v.getUint16(6, true), v.getUint16(8, true)];
      if (u8[0] === 0xff && u8[1] === 0xd8) { let p = 2; while (p < u8.length - 9) { if (u8[p] !== 0xff) { p++; continue; } const m = u8[p + 1], len = v.getUint16(p + 2); if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [v.getUint16(p + 7), v.getUint16(p + 5)]; p += 2 + len; } }
      if (u8[0] === 0x52 && u8[8] === 0x57) { const f = String.fromCharCode(u8[12], u8[13], u8[14], u8[15]);
        if (f === 'VP8 ') return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff];
        if (f === 'VP8L') { const b = v.getUint32(21, true); return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1]; }
        if (f === 'VP8X') return [1 + (u8[24] | (u8[25] << 8) | (u8[26] << 16)), 1 + (u8[27] | (u8[28] << 8) | (u8[29] << 16))]; }
    } catch (e) { /* unknown */ }
    return null;
  }

  // ---- the typesetter ----------------------------------------------------------------------------------------------------
  const meas = document.createElement('canvas').getContext('2d'), mcache = new Map();
  function width(font, s) { const k = font + '\u0001' + s; let w = mcache.get(k); if (w === undefined) { if (meas.font !== font) meas.font = font; w = meas.measureText(s).width; if (mcache.size > 60000) mcache.clear(); mcache.set(k, w); } return w; }
  const CJK = /[　-鿿가-힯豈-﫿＀-￯]/;
  /** pieces: words with the space after them; CJK text breaks between characters */
  function pieces(runs) {
    const out = [];
    for (const r of runs) {
      const parts = r.t.split(/(\n| +)/);
      for (const p of parts) {
        if (!p) continue;
        if (p === '\n') { out.push({ br: true, r }); continue; }
        if (/^ +$/.test(p)) { if (out.length) out[out.length - 1].sp = true; continue; }
        if (CJK.test(p)) { for (const ch of p) out.push({ t: ch, r, sp: false, cjk: true }); continue; }
        out.push({ t: p, r, sp: false });
      }
    }
    return out;
  }

  /** a picture that is not in the file (or cannot be read) is shown as such, never as an empty page */
  function gone(g, x, y, w, h, k) {
    g.save(); g.fillStyle = 'rgba(127,120,105,.14)'; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(127,120,105,.75)'; g.lineWidth = Math.max(1, 2 * k); g.setLineDash([10 * k, 8 * k]); g.strokeRect(x + 6 * k, y + 6 * k, w - 12 * k, h - 12 * k);
    g.fillStyle = '#7a7264'; g.textAlign = 'center'; g.font = `${Math.round(28 * k)}px system-ui, sans-serif`; g.fillText(T('This picture is missing from the file', 'Bu resim dosyada yok'), x + w / 2, y + h / 2, w * 0.86); g.restore();
  }

  /** chapters: { path, blocks, plate: one picture fills the page, fxl: drawn as its own page } */
  function typeset(chapters, imgs, lk, aspect) {
    const PH = Math.round(PW / (aspect || ASPECT));
    const th = THEMES[lk.theme] || THEMES.paper, fam = FONTS[lk.font] || FONTS.serif, base = 33 * lk.size;
    const mx = 72 * lk.margin, top = 84 * lk.margin, bottom = PH - 96 * lk.margin, cw = PW - 2 * mx;
    let pages = []; let pg = null, y = 0, ln = 0, charPos = 0; let anchors = new Map(), chStart = [];
    let box = null;   // the panel being filled: { id, op }
    const newPage = (ch) => { const open = box; closeBox(); pg = { ops: [], words: [], text: [], ch, off: charPos, live: [] }; pages.push(pg); y = top; ln = 0; if (open) openBox(open.id); };
    const openBox = (id) => { const op = { k: 'box', x: mx - 20, y, w: cw + 40, h: 0 }; pg.ops.push(op); box = { id, op }; y += base * 0.55; };
    const closeBox = () => { if (!box) return; box.op.h = Math.min(bottom + 24, y + base * 0.6) - box.op.y; y = box.op.y + box.op.h + base * 0.5; box = null; };
    const fontOf = (r, size, blk) => `${r.i ? 'italic ' : ''}${r.b || blk.lvl ? '700 ' : '400 '}${Math.round(size * (r.sup ? 0.7 : r.mono ? 0.9 : 1) * 10) / 10}px ${r.mono || blk.pre ? 'monospace' : fam}`;
    chapters.forEach((ch, ci) => {
      // a chapter that is one picture (the cover, a plate) fills its page, as in a fixed-layout book
      const real = ch.blocks.filter((b) => b.k !== 'anchor'), im = real.length === 1 && real[0].k === 'img' ? real[0] : ch.plate ? real.find((b) => b.k === 'img') : null;
      if (im || ch.fxl) {
        newPage(ci); chStart.push(pages.length - 1); pg.ops.push(ch.fxl ? { k: 'fxl', ch } : imgs.get(im.path) ? { k: 'img', path: im.path, x: 0, y: 0, w: PW, h: PH, fit: true } : { k: 'gone', x: 0, y: 0, w: PW, h: PH });
        if (ch.fxl) { pg.live = ch.live || []; const t = ch.blocks.filter((b) => b.k === 't').map((b) => b.runs.map((r) => r.t).join('').trim()).join('\n'); pg.text.push(t); charPos += t.length; }
        for (const b of ch.blocks) for (const id of b.ids || []) anchors.set(ch.path + '#' + id, pages.length - 1); return;
      }
      newPage(ci); chStart.push(pages.length - 1); layoutBlocks(ch, ci);
    });
    /** rows of cells; columns share the width by their longest texts, every cell wraps on its own, a row stays on one page */
    function table(b, ci) {
      const size = base * 0.82, lh = size * 1.36, n = Math.max(...b.rows.map((r) => r.length)), gap = 26, room = cw - gap * (n - 1), blk = { lvl: 0 };
      const ps = b.rows.map((r) => r.map(pieces)), wOf = (p) => width(fontOf(p.r, size, blk), p.t) + (p.sp ? width(fontOf(p.r, size, blk), ' ') : 0);
      const want = Array.from({ length: n }, (_, c) => Math.max(60, ...ps.map((r) => (r[c] ? r[c].reduce((a, p) => a + wOf(p), 0) : 0)))), least = Array.from({ length: n }, (_, c) => Math.max(40, ...ps.flatMap((r) => (r[c] || []).map(wOf)))), sum = want.reduce((a, x) => a + x, 0);
      let col = want.map((w) => w * room / sum); if (sum > room) { const spare = room - least.reduce((a, x) => a + x, 0), more = want.map((w, c) => Math.max(0, w - least[c])), m = more.reduce((a, x) => a + x, 0) || 1; col = spare > 0 ? least.map((w, c) => w + spare * more[c] / m) : least.map((w) => w * room / (room - spare)); }
      if (y > top) y += base * 0.5;
      ps.forEach((r, ri) => {
        const cells = r.map((c, k) => { const lines = [[]]; let w = 0; for (const p of c) { const pw = wOf(p); if (w + pw - (p.sp ? width(fontOf(p.r, size, blk), ' ') : 0) > col[k] + 1 && lines[lines.length - 1].length) { lines.push([]); w = 0; } lines[lines.length - 1].push(p); w += pw; } return lines; }), h = Math.max(...cells.map((c) => c.length)) * lh + size * 0.55;
        if (y + h > bottom) newPage(ci); let x0 = mx;
        cells.forEach((lines, k) => { lines.forEach((line, li) => { let x = x0; const by = y + size * 0.25 + li * lh + size; for (const p of line) { const f = fontOf(p.r, size, blk), w = width(f, p.t); pg.ops.push({ k: 't', x, y: by + (p.r.sup ? (p.r.sub ? size * 0.16 : -size * 0.33) : 0), s: p.t, f, c: b.head && !ri ? th.dim : th.ink }); pg.words.push({ t: p.t, x: x / PW, y: (by - size * 0.84) / PH, w: w / PW, h: size * 1.08 / PH, ln }); pg.text.push(p.t + (p.sp ? ' ' : '')); charPos += p.t.length + (p.sp ? 1 : 0); x += wOf(p); } ln++; }); pg.text.push(k < cells.length - 1 ? ' | ' : '\n'); x0 += col[k] + gap; });
        y += h; pg.ops.push({ k: 'rule', x: mx, y: y - size * 0.1, w: cw, strong: b.head && !ri });
      });
      y += base * 0.8;
    }
    function layoutBlocks(ch, ci) {
      let prevKind = 'start', snap = null; const list = ch.blocks, picH = (b) => { const s = imgs.get(b.path); return s ? Math.min((bottom - top) * 0.92, Math.min(cw, s[0] * 1.6) * s[1] / Math.max(1, s[0])) : 0; };
      for (let bi = 0; bi <= list.length; bi++) {
        const b = list[bi];
        // a panel stays in one piece: when it ran over the end of the page it is set again from the top of a new one
        if (snap && (!b || b.panel !== snap.id)) { const s = snap; snap = null; if (pages.length > s.n && s.y > top + 1) { pages.length = s.n; pg = pages[s.n - 1]; pg.ops.length = s.ops; pg.words.length = s.words; pg.text.length = s.text; pg.live.length = s.live; y = s.y; ln = s.ln; charPos = s.pos; box = null; newPage(ci); bi = s.bi - 1; prevKind = 'start'; continue; } }
        if (!b) break; if (b.panel && !snap && !(box && box.id === b.panel)) snap = { id: b.panel, bi, n: pages.length, y, ln, pos: charPos, ops: pg.ops.length, words: pg.words.length, text: pg.text.length, live: pg.live.length };
        for (const id of b.ids || []) anchors.set(ch.path + '#' + id, pages.length - 1);
        if (b.k === 'anchor') continue;
        if (b.brk && y > top + 1) { closeBox(); newPage(ci); prevKind = 'start'; }
        if (box && box.id !== b.panel) closeBox(); if (b.panel && !box) { if (y + base * 5 > bottom) newPage(ci); else if (y > top) y += base * 0.7; openBox(b.panel); prevKind = 'start'; }
        if (b.k === 'hr') { if (y + base * 2 > bottom) { newPage(ci); continue; } y += base * 0.9; pg.ops.push({ k: 'hr', x: PW / 2 - cw * 0.12, y, w: cw * 0.24 }); y += base * 0.9; prevKind = 'hr'; continue; }
        if (b.k === 'table') { table(b, ci); prevKind = 'img'; continue; }
        if (b.k === 'img') {
          const sz = imgs.get(b.path); if (!sz) { const h = 150; if (y + h > bottom && y > top + 1) newPage(ci); pg.ops.push({ k: 'gone', x: mx, y, w: cw, h }); y += h + base * 0.6; prevKind = 'img'; continue; } const maxH = (bottom - top) * 0.92;
          let w = Math.min(cw, sz[0] * 1.6), h = w * sz[1] / Math.max(1, sz[0]); if (h > maxH) { h = maxH; w = h * sz[0] / Math.max(1, sz[1]); }
          if (lk.rich && y > top + 1 && prevKind !== 'img') y += base * 0.45; if (y + h > bottom && y > top + 1) newPage(ci);
          pg.ops.push({ k: 'img', path: b.path, x: (PW - w) / 2, y, w, h }); if (b.live || b.move) pg.live.push({ kind: b.live || 'move', path: b.move, view: b.view, r: [(PW - w) / 2 / PW, y / PH, w / PW, h / PH], alt: b.alt }); y += h + base * 0.6; prevKind = 'img'; continue;
        }
        const lvl = b.lvl, size = lvl ? base * ([0, 1.75, 1.45, 1.25, 1.12, 1.05, 1][lvl] || 1) : (b.quote ? base * 0.95 : b.cap ? base * 0.8 : base);
        const lh = size * (lvl ? Math.min(lk.lh, 1.35) : b.cap ? Math.min(lk.lh, 1.4) : lk.lh), indL = (b.ask ? 78 : 0) + (b.quote ? 36 * b.quote : 0) + (b.bullet ? 34 + 26 * ((b.depth || 1) - 1) + (b.panel ? 16 : 0) : 0), indR = (b.quote ? 24 : 0) + (b.ask ? 30 : 0);
        const avail = cw - indL - indR, align = b.ask ? 'left' : b.align || (lk.rich ? 'left' : '') || (lvl || b.pre ? 'left' : 'justify');
        const firstIndent = !b.ask && !lvl && !b.bullet && !b.quote && !b.align && !b.pre && prevKind === 't' ? size * 1.3 : 0;
        const before = lvl ? size * (prevKind === 'start' ? 0.4 : 1.1) : (prevKind === 't' && !firstIndent ? size * 0.5 : size * 0.15);
        const nx = lk.rich && lvl ? list[bi + 1] : null; if (lvl && y + before + (nx && nx.k === 'img' ? lh * 1.6 + picH(nx) : lh * 3) > bottom) { if (y > top + 1) newPage(ci); } else if (y > top) y += before;
        if (y + lh * (b.ask ? 3 : 1) > bottom) newPage(ci);
        const ps = pieces(b.runs); let i = 0, first = true, ended = false; const y0 = y, pg0 = pg, op0 = pg.ops.length;
        if (b.ask) { pg.ops.push({ k: 'ask', x: mx, y, w: cw, h: 0 }); y += base * 0.4; }
        if (b.bullet) pg.ops.push({ k: 't', x: mx + indL - 30, y: y + size, s: b.bullet, f: fontOf({ b: false, i: false }, size, b), c: th.ink, al: 'right' });
        while (i < ps.length) {
          if (ps[i].br) { i++; first = false; if (ended) ended = false; else y += lh; if (y + lh > bottom) newPage(ci); continue; }   // a break right after a full line only ends it
          const room = avail - (first ? firstIndent : 0); let j = i, wsum = 0, spaces = 0; const line = [];
          while (j < ps.length && !ps[j].br) { const p = ps[j], f = fontOf(p.r, size, b), w = width(f, p.t), sw = p.sp ? width(f, ' ') : 0;
            if (line.length && wsum + w > room) { if (lk.rich) while (line.length > 1 && !line[line.length - 1].sw && !line[line.length - 1].p.cjk) { const z = line.pop(); wsum -= z.w; j--; } break; }   // what is written together (10²¹, a word that is partly bold) stays together
            if (!line.length && w > room) { let cut = p.t.length; while (cut > 1 && width(f, p.t.slice(0, cut)) > room) cut--; ps.splice(j + 1, 0, { t: p.t.slice(cut), r: p.r, sp: p.sp }); p.t = p.t.slice(0, cut); p.sp = false; line.push({ p, f, w: width(f, p.t), sw: 0 }); wsum += line[line.length - 1].w; j++; break; }
            line.push({ p, f, w, sw }); wsum += w + sw; if (sw) spaces++; j++; }
          const last = j >= ps.length || ps[j].br; if (line.length && line[line.length - 1].sw) { wsum -= line[line.length - 1].sw; spaces--; }
          let x = mx + indL + (first ? firstIndent : 0), extra = 0;
          if (align === 'center') x += (room - wsum) / 2; else if (align === 'right') x += room - wsum; else if (align === 'justify' && !last && spaces > 0 && !lk.rtl) extra = Math.min((room - wsum) / spaces, size * 0.9);
          if (lk.rtl) x = mx + indR + Math.max(0, room - wsum);
          if (y + lh > bottom) newPage(ci);
          const baseY = y + size * 0.95 + (lh - size) / 2;
          for (const it of line) { const r = it.p.r, upY = r.sup ? (r.sub ? size * 0.16 : -size * 0.33) : 0;
            pg.ops.push({ k: 't', x, y: baseY + upY, s: it.p.t, f: it.f, c: r.link || b.ask ? th.link : b.cap ? th.dim : th.ink });
            pg.words.push({ t: it.p.t, x: x / PW, y: (baseY - size * 0.84) / PH, w: it.w / PW, h: (size * 1.08) / PH, ln });
            pg.text.push(it.p.t + (it.sw ? ' ' : '')); charPos += it.p.t.length + (it.sw ? 1 : 0);
            x += it.w + it.sw + (it.sw ? extra : 0); }
          pg.text.push('\n'); ln++; y += lh; first = false; i = j; ended = true;
        }
        if (b.ask) { const op = pg0.ops[op0]; op.h = (pg === pg0 ? y : bottom) + base * 0.4 - op.y; if (pg === pg0) y = op.y + op.h + base * 0.35; pg0.live.push({ kind: 'ask', q: b.ask, r: [op.x / PW, op.y / PH, op.w / PW, op.h / PH], alt: b.runs.map((x) => x.t).join('') }); }
        prevKind = lvl ? 'h' : 't'; if (b.bullet || b.quote || b.ask || b.cap) prevKind = 'li';
      }
      closeBox();
    }
    // a page with nothing on it (an empty or hidden chapter, a trailing line break) is not a page
    const to = []; let n = 0; for (const p of pages) { to.push(n); if (p.ops.length) n++; } const last = Math.max(0, n - 1), at = (i) => Math.min(last, to[i] === undefined ? last : to[i]);
    if (n < pages.length) { pages = pages.filter((p) => p.ops.length); anchors = new Map([...anchors].map(([id, i]) => [id, at(i)])); chStart = chStart.map(at); }
    pages.forEach((p, k) => { p.no = k + 1; });
    return { pages, anchors, chStart, theme: th, fam };
  }

  // ---- opening a book ----------------------------------------------------------------------------------------------------
  const HEAD = 65536, plainText = (ch) => ch.blocks.reduce((a, b) => (b.k === 't' ? a + b.runs.map((r) => r.t).join('') : a), '').replace(/\s+/g, ' ').trim();
  const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
  async function each(list, n, fn) { let k = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (k < list.length) { const i = k++; await fn(list[i], i); } })); }
  const dataUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  const picture = async (svg) => { const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await im.decode(); return im; };   // an SVG drawn as a picture: no scripts, no network

  async function open(blob, zip) {
    zip = zip || await L.zipfs.open(blob);
    const pkg = await readPackage(zip), lang = (pkg.lang || '').slice(0, 2).toLowerCase(); await checkDrm(zip, pkg.spine);
    const virt = new Map();   // pictures that are not files: data: pictures and drawings (key -> { blob } or { svg })
    const cssOf = new Map(), sheet = async (path) => { const f = zip.find(path); if (!f) return []; if (!cssOf.has(f)) cssOf.set(f, zip.text(f, lang).then((t) => rulesOf(t, f)).catch(() => [])); return cssOf.get(f); };
    let vn = 0; const own = (o) => { const k = '#v' + (++vn); virt.set(k, o); return k; };
    const inData = async (href, base) => { if (/^data:/i.test(href)) return href; const f = zip.find(resolve(base, href)); return f ? dataUrl(await zip.blob(f)) : ''; };
    /** a drawing as one self-contained SVG text: its size from width/height or viewBox, its pictures inside it */
    async function drawing(el, base) {
      const c = el.cloneNode(true), vb = (c.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number), num = (v) => (/^[\d.]+(px)?$/.test(String(v || '').trim()) ? parseFloat(v) : 0);
      const w = num(c.getAttribute('width')) || vb[2] || 600, h = num(c.getAttribute('height')) || vb[3] || w; if (!c.getAttribute('viewBox')) c.setAttribute('viewBox', `0 0 ${w} ${h}`);
      for (const im of byLocal(c, 'image')) { const u = await inData(hrefOf(im), base); im.removeAttributeNS(XL, 'href'); im.setAttribute('href', u); } c.setAttribute('width', w); c.setAttribute('height', h);
      return { svg: new XMLSerializer().serializeToString(c), size: [w, h] };
    }
    async function readChapter(it) {
      const ch = { path: it.path, blocks: [] };
      if (isImg(it)) { ch.blocks.push({ k: 'img', path: it.path, ids: [] }); return ch; }
      if (/ncx|css|javascript|font|smil|page-map|audio|video/.test(it.type) || /\.(ncx|css|js|smil|ttf|otf|woff2?)$/i.test(it.path)) return ch;
      const d = parseDoc(await zip.text(it.path, lang)); if (!d) return ch;
      const root = bodyOf(d); if (nameIs(root, 'svg')) { ch.blocks.push({ k: 'svg', el: root, base: it.path, ids: [] }); return ch; }
      const b = byLocal(d, 'base')[0], base = b && b.getAttribute('href') && !/^\w+:/.test(b.getAttribute('href')) ? resolve(it.path, b.getAttribute('href')) + (/\/$/.test(b.getAttribute('href')) ? '/' : '') : it.path, rules = [];
      for (const l of byLocal(d, 'link')) if (/stylesheet/i.test(l.getAttribute('rel') || '')) rules.push(...await sheet(resolve(base, l.getAttribute('href'))));
      for (const s of byLocal(d, 'style')) rules.push(...rulesOf(s.textContent, base));
      ch.blocks = blocksOf(root, it.path, { css: rules.length ? styleMap(d, rules) : null, base, rich: pkg.rich }); ch.base = base; ch.solo = !!(pkg.rich && it.solo);
      if (pkg.fixed || ch.solo) { const vp = (byLocal(d, 'meta').find((m) => m.getAttribute('name') === 'viewport') || { getAttribute: () => '' }).getAttribute('content') || ''; ch.doc = d; ch.vp = [+(/width\s*=\s*([\d.]+)/i.exec(vp) || [])[1] || 0, +(/height\s*=\s*([\d.]+)/i.exec(vp) || [])[1] || 0]; }
      return ch;
    }
    let chapters = new Array(pkg.spine.length);
    await each(pkg.spine, 6, async (it, i) => { try { chapters[i] = await readChapter(it); } catch (e) { if (e && e.zip === 'locked') throw e; console.warn('epub chapter', it.path, e); chapters[i] = { path: it.path, blocks: [], failed: true }; } chapters[i].nav = it === pkg.nav; });

    // every picture gets one name: the file it is, or a name of ours for data: pictures and drawings
    for (const ch of chapters) for (const b of ch.blocks) {
      if (b.k === 'svg') { const s = await drawing(b.el, b.base).catch(() => null); b.k = 'img'; b.path = s ? own(s) : 'drawing'; b.el = null; }
      else if (b.k === 'img') { if (/^data:/i.test(b.path)) { try { const r = await fetch(b.path); b.path = own({ blob: await r.blob() }); } catch (e) { b.path = 'data'; } } else b.path = zip.find(b.path) || b.path; }
    }
    const realPic = (p) => virt.has(p) || zip.has(p);
    // pages with nothing in them at all, but the package lists pictures: the pictures are the book
    if (!chapters.some((c) => c.blocks.some((b) => b.k === 't' || (b.k === 'img' && realPic(b.path))))) {
      const named = chapters.some((c) => c.blocks.some((b) => b.k === 'img')), list = pkg.all.filter((it) => it.ok && isImg(it)).map((it) => it.path); if (!list.length) list.push(...zip.names.filter((n) => IMG.test(n)).sort(natural));
      if (!list.length) throw named ? err('The pictures of this book are missing from the file. It was probably not downloaded completely; download it again.', 'Bu kitabın resimleri dosyanın içinde yok. Büyük olasılıkla tam indirilmemiş; yeniden indir.') : err('This EPUB has no readable chapters.', 'Bu EPUB\'da okunabilir bir bölüm yok.');
      chapters = list.map((p) => ({ path: p, blocks: [{ k: 'img', path: p, ids: [] }] }));
    }

    const imgs = new Map(), broken = [], paths = [...new Set(chapters.flatMap((c) => c.blocks.filter((b) => b.k === 'img').map((b) => b.path)).concat(pkg.cover ? [pkg.cover] : []))];
    await each(paths, 8, async (p) => {
      const v = virt.get(p); if (v && v.size) { imgs.set(p, v.size); return; } if (!v && !zip.has(p)) { broken.push(p); return; }
      try {
        const get = async (n) => (v ? new Uint8Array(await v.blob.arrayBuffer()) : n ? zip.head(p, n) : zip.bytes(p)); let u8 = await get(HEAD), s = imgSize(u8);
        if (!s && u8.length >= HEAD) { u8 = await get(0); s = imgSize(u8); }
        if (!s && /^\s*(?:<\?xml|<!--|<!DOCTYPE|<svg)/i.test(L.zipfs.decode(u8.subarray(0, 400)))) { const d = readXml(L.zipfs.decode(await get(0))), e = nameIs(d.documentElement, 'svg') ? d.documentElement : byLocal(d, 'svg')[0], dr = e && await drawing(e, p); if (dr) { virt.set(p, dr); s = dr.size; } }
        if (!s) { const bm = await createImageBitmap(new Blob([await get(0)])); s = [bm.width, bm.height]; bm.close && bm.close(); }
        if (!(s[0] > 0 && s[1] > 0)) throw new Error('no size'); imgs.set(p, s);
      } catch (e) { broken.push(p); }
    });

    // a comic (or a book of plates): nearly every page is a picture with hardly any text
    const full = chapters.filter((c) => c.blocks.some((b) => b.k !== 'anchor') && !c.nav), withPic = full.filter((c) => c.blocks.some((b) => b.k === 'img')), quiet = withPic.filter((c) => plainText(c).length <= 40);
    const comic = quiet.length >= (pkg.fixed ? 1 : 3) && quiet.length >= full.length * 0.7 && (pkg.fixed || withPic.length === quiet.length || quiet.length >= full.length * 0.85);
    if (comic) {
      const out = []; for (const c of chapters) { if (c.nav) continue; if (!quiet.includes(c)) { out.push(c); continue; } const seen = new Set(), ids = c.blocks.flatMap((b) => b.ids || []); let list = c.blocks.filter((b) => b.k === 'img' && !seen.has(b.path) && seen.add(b.path)); const big = list.filter((b) => { const s = imgs.get(b.path); return !s || Math.min(s[0], s[1]) >= 160; }); if (big.length) list = big; list.forEach((b, i) => out.push({ path: i ? c.path + '#' + i : c.path, base: c.base, plate: true, blocks: [{ k: 'img', path: b.path, ids: i ? [] : ids }] })); }
      chapters = out;
    } else if (pkg.fixed) for (const c of chapters) { const p = c.blocks.filter((b) => b.k === 'img'); if (p.length === 1 && plainText(c).length <= 12) c.plate = true; else if (c.doc && c.blocks.some((b) => b.k !== 'anchor')) c.fxl = true; }
    for (const c of chapters) if (c.solo && c.doc) { c.fxl = true;   // a designed page between flowing ones; what lives on it is placed by its own numbers (data-box="x y w h", in the page's pixels)
      c.live = [...c.doc.querySelectorAll('[data-box]')].map((e) => { const v = e.getAttribute('data-box').trim().split(/\s+/).map(Number), W = c.vp[0] || 1000, H = c.vp[1] || Math.round(W / ASPECT), m = e.getAttribute('data-move'); return { kind: e.getAttribute('data-ask') ? 'ask' : e.getAttribute('data-live') || 'move', q: e.getAttribute('data-ask') || '', path: m ? resolve(c.base, m) : '', view: e.getAttribute('data-view') || '', r: [v[0] / W, v[1] / H, v[2] / W, v[3] / H], alt: e.getAttribute('alt') || e.textContent.trim() }; }); }
    for (const c of chapters) if (!c.fxl) c.doc = null;
    // the cover first when the book does not start with a picture
    const c0 = chapters.find((c) => c.blocks.some((b) => b.k !== 'anchor')); if (pkg.cover && imgs.has(pkg.cover) && !comic && !pkg.fixed && !(c0 && c0.blocks.some((b) => b.k === 'img' && (b.path === pkg.cover || c0.blocks.every((x) => x.k !== 't'))))) chapters.unshift({ path: '#cover', plate: true, blocks: [{ k: 'img', path: pkg.cover, ids: [] }] });
    let aspect = ASPECT; if (comic || pkg.fixed) { const a = chapters.map((c) => { if (c.fxl && c.vp[0] && c.vp[1]) return c.vp[0] / c.vp[1]; const s = c.plate && imgs.get(c.blocks.find((b) => b.k === 'img').path); return s ? s[0] / s[1] : 0; }).filter(Boolean), tall = a.filter((x) => x <= 1.05); aspect = Math.max(0.5, Math.min(1.5, median(tall.length >= a.length * 0.3 ? tall : a) || ASPECT)); }

    const toc = await readToc(zip, pkg).catch(() => []);
    // no contents in the file: the headings the chapters start with are the contents
    if (!toc.length && !comic) for (const c of chapters) { const h = c.blocks.find((b) => b.k === 't' && b.runs.some((r) => r.t.trim())); if (h && h.lvl && h.lvl <= 3) toc.push({ title: h.runs.map((r) => r.t).join('').replace(/\s+/g, ' ').trim().slice(0, 120), path: c.path, frag: '', depth: 0 }); }
    let lk = Object.assign(look(), { rtl: pkg.rtl && !comic, rich: pkg.rich }), set = typeset(chapters, imgs, lk, aspect); const PH = Math.round(PW / aspect);
    if (!set.pages.length) throw err('This EPUB has no readable chapters.', 'Bu EPUB\'da okunabilir bir bölüm yok.');
    const bmps = new Map();   // decoded pictures, a few at a time
    const blobOf = async (p) => { const v = virt.get(p); return v ? v.blob || null : zip.blob(p); };
    async function bitmap(path, maxW) {
      const k = path + '@' + maxW; if (bmps.has(k)) return bmps.get(k); let bm = null; const s = imgs.get(path); if (!s) return null;
      try {
        const v = virt.get(path); if (v && v.svg) { const im = await picture(v.svg), f = maxW / s[0], c = document.createElement('canvas'); c.width = Math.max(1, Math.round(s[0] * f)); c.height = Math.max(1, Math.round(s[1] * f)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); bm = c; }
        else { const bl = await blobOf(path); bm = s[0] > maxW ? await createImageBitmap(bl, { resizeWidth: maxW, resizeQuality: 'high' }) : await createImageBitmap(bl); }
      } catch (e) { bm = null; }
      bmps.set(k, bm); const room = comic ? 4 : 8; while (bmps.size > room) { const [k0, b0] = bmps.entries().next().value; if (b0 && b0.close) b0.close(); bmps.delete(k0); } return bm;
    }
    /** a fixed-layout page with text over its pictures: the page itself, with its own CSS, drawn by the browser as one picture */
    async function fixedPage(ch) {
      if (ch.svg === undefined) {
        const [w, h] = ch.vp[0] && ch.vp[1] ? ch.vp : [1000, Math.round(1000 / aspect)], d = ch.doc.cloneNode(true); let budget = 24 * 1048576;
        const put = async (href, base) => { const u = await inData(href, base).catch(() => ''); budget -= u.length; return budget > 0 ? u : ''; };
        const cssUrls = async (t, base) => { const us = [...new Set([...t.matchAll(/url\(\s*(?:"[^"]*"|'[^']*'|[^)\s]*)\s*\)/gi)].map((m) => m[0]))]; for (const u of us) t = t.split(u).join(`url("${await put(urlIn(u), base)}")`); return t; };
        let css = ''; for (const l of byLocal(d, 'link')) if (/stylesheet/i.test(l.getAttribute('rel') || '')) { const f = zip.find(resolve(ch.base, l.getAttribute('href'))); if (f) css += await cssUrls(await zip.text(f, lang), f) + '\n'; }
        for (const s of byLocal(d, 'style')) css += await cssUrls(s.textContent, ch.base) + '\n';
        const body = bodyOf(d); for (const x of [...byLocal(body, 'script'), ...byLocal(body, 'iframe'), ...byLocal(body, 'style')]) x.remove();
        for (const im of byLocal(body, 'img')) { im.setAttribute('src', await put(im.getAttribute('src') || bestSrc(im.getAttribute('srcset')), ch.base)); im.removeAttribute('srcset'); }
        for (const im of byLocal(body, 'image')) { const u = await put(hrefOf(im), ch.base); im.removeAttributeNS(XL, 'href'); im.setAttribute('href', u); }
        for (const x of [...body.querySelectorAll('[style*="url("]')]) x.setAttribute('style', await cssUrls(x.getAttribute('style'), ch.base));
        const html = new XMLSerializer().serializeToString(body); ch.size = [w, h];
        ch.svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject x="0" y="0" width="${w}" height="${h}"><html xmlns="http://www.w3.org/1999/xhtml"><head><style>html,body{margin:0;padding:0}\n${css.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</style></head>${html}</html></foreignObject></svg>`;
      }
      const im = await picture(ch.svg); if (!/@font-face/.test(ch.svg)) return im;
      // the fonts inside such a picture are loaded when it is first painted: paint it small until it no longer changes
      const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = 100; c.height = Math.round(100 * ch.size[1] / ch.size[0]); let was = '', same = 0;
      for (let n = 0; n < 12 && same < 2; n++) { g.drawImage(im, 0, 0, c.width, c.height); const now = g.getImageData(0, 0, c.width, c.height).data.reduce((a, v, k) => (a * 31 + v * (k % 7 + 1)) >>> 0, 7); same = now === was ? same + 1 : 0; was = now; if (same < 2) await new Promise((z) => setTimeout(z, 25)); }
      return im;
    }
    const tocPages = () => toc.map((t) => { let page = -1; if (t.path) { const ci = chapters.findIndex((c) => c.path === t.path); if (t.frag && set.anchors.has(t.path + '#' + t.frag)) page = set.anchors.get(t.path + '#' + t.frag); else if (ci >= 0) page = set.chStart[ci]; } return { title: t.title, page, depth: t.depth }; });
    const src = {
      type: 'epub', title: pkg.title, author: pkg.author, lang: pkg.lang, fixed: pkg.fixed || comic, rtl: pkg.rtl, comic, broken, recovered: zip.recovered || pkg.rebuilt, cut: zip.recovered,
      get count() { return set.pages.length; }, aspect,
      get toc() { return tocPages(); },
      /** a picture page as it is in the file: { size: [w, h], bitmap(maxW) } or null for a page of text (used by the comic reader) */
      plate(i) { const p = set.pages[i], o = p && p.ops.length === 1 && p.ops[0].k === 'img' && p.ops[0].fit ? p.ops[0] : null, s = o && imgs.get(o.path); return s ? { size: s, blob: async () => { const v = virt.get(o.path); return v && v.svg ? new Blob([v.svg], { type: 'image/svg+xml' }) : blobOf(o.path); }, bitmap: (maxW) => bitmap(o.path, Math.min(maxW, Math.max(s[0], virt.has(o.path) ? maxW : 0))) } : null; },
      async render(i, targetH) {
        const p = set.pages[i]; const h = Math.max(64, Math.round(targetH)), w = Math.round(h * aspect), k = h / PH;
        const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { alpha: false });
        g.fillStyle = comic || pkg.fixed ? '#ffffff' : set.theme.bg; g.fillRect(0, 0, w, h); if (!p) return c;
        g.textBaseline = 'alphabetic';
        for (const op of p.ops) {
          if (op.k === 't') { g.save(); g.scale(k, k); g.font = op.f; g.fillStyle = op.c; g.textAlign = op.al || 'left'; if (lk.rtl) g.direction = 'rtl'; g.fillText(op.s, op.x, op.y); g.restore(); }
          else if (op.k === 'box') { g.fillStyle = set.theme.panel; g.beginPath(); g.roundRect(op.x * k, op.y * k, op.w * k, op.h * k, 22 * k); g.fill(); }
          else if (op.k === 'ask') { g.save(); g.scale(k, k); g.strokeStyle = set.theme.link; g.lineWidth = 2; g.beginPath(); g.roundRect(op.x, op.y, op.w, op.h, 20); g.stroke(); const cx = op.x + 42, cy = op.y + op.h / 2; g.fillStyle = set.theme.link; g.beginPath(); for (let a = 0; a < 8; a++) { const q = a * Math.PI / 4, d = a % 2 ? 4.5 : 16; g[a ? 'lineTo' : 'moveTo'](cx + Math.sin(q) * d, cy - Math.cos(q) * d); } g.closePath(); g.fill(); g.lineWidth = 2.5; g.beginPath(); g.ellipse(cx, cy, 23, 9, -0.5, 0, 7); g.stroke(); g.restore(); }
          else if (op.k === 'rule') { g.save(); g.globalAlpha = op.strong ? 0.9 : 0.35; g.fillStyle = set.theme.dim; g.fillRect(op.x * k, op.y * k, op.w * k, Math.max(1, (op.strong ? 2.5 : 1.5) * k)); g.restore(); }
          else if (op.k === 'hr') { g.fillStyle = set.theme.dim; g.fillRect(op.x * k, op.y * k, op.w * k, Math.max(1, 1.5 * k)); }
          else if (op.k === 'fxl') { let im = null; try { im = await fixedPage(op.ch); } catch (e) { console.warn('fixed page', e); } if (im) { const [fw, fh] = op.ch.size, s = Math.min(w / fw, h / fh); g.imageSmoothingQuality = 'high'; g.drawImage(im, (w - fw * s) / 2, (h - fh * s) / 2, fw * s, fh * s); } else gone(g, 0, 0, w, h, k); }
          else if (op.k === 'gone') gone(g, op.x * k, op.y * k, op.w * k, op.h * k, k);
          else if (op.k === 'img') { const bm = await bitmap(op.path, Math.min(4096, Math.round(op.w * k * 1.2))); let { x, y, w: iw, h: ih } = op; if (!bm) { gone(g, x * k, y * k, iw * k, ih * k, k); continue; }
            if (op.fit) { const s = Math.min(PW / bm.width, PH / bm.height); iw = bm.width * s; ih = bm.height * s; x = (PW - iw) / 2; y = (PH - ih) / 2; }
            g.imageSmoothingQuality = 'high'; g.drawImage(bm, x * k, y * k, iw * k, ih * k); }
        }
        if (!pkg.fixed && !comic && p.ops.some((o) => o.k === 't')) { g.save(); g.scale(k, k); g.font = `400 ${Math.round(24 * lk.size)}px ${set.fam}`; g.fillStyle = set.theme.dim; g.textAlign = 'center'; g.fillText(String(p.no), PW / 2, PH - 44 * lk.margin); g.restore(); }
        return c;
      },
      /** what lives on page i (animations, questions to Efai): [{ kind, r: [x, y, w, h] as fractions, path, q, alt }] */
      live(i) { const p = set.pages[i]; return (p && p.live) || []; },
      file: (path) => blobOf(zip.find(path) || path),
      async text(i) { const p = set.pages[i]; return p ? p.text.join('').replace(/[ \t]+\n/g, '\n').trim() : ''; },
      async words(i) { const p = set.pages[i]; return p ? p.words : []; },
      /** where pictures lie on page i, as fractions [x0, y0, x1, y1] */
      photos(i) { const p = set.pages[i]; return p ? p.ops.filter((o) => o.k === 'img').map((o) => [o.x / PW, o.y / PH, (o.x + o.w) / PW, (o.y + o.h) / PH]) : null; },
      hasCover: !!pkg.cover,
      async coverPhoto(maxW) { if (!pkg.cover) return null; return bitmap(pkg.cover, maxW || 720); },
      /** where page i starts in the text (keeps the place when the look changes) */
      offsetOf(i) { const p = set.pages[Math.max(0, Math.min(set.pages.length - 1, i))]; return p ? p.off : 0; },
      pageOfOffset(off) { const P = set.pages; let best = 0; for (let k = 1; k < P.length; k++) { if (P[k].off > off) break; if (P[k].off > P[best].off) best = k; } return best; },
      look: () => Object.assign({}, lk),
      /** '' for the default look, else what makes this layout different (highlights are kept per layout) */
      layoutKey() { const d = LOOK0; return lk.size === d.size && lk.lh === d.lh && lk.margin === d.margin && lk.font === d.font ? '' : '|' + [lk.size, lk.lh, lk.margin, lk.font].join('/'); },
      /** set the pages again with a new look; returns the page that holds the same place */
      relayout(patch, fromPage) { const off = src.offsetOf(fromPage || 0); lk = Object.assign(setLook(patch), { rtl: pkg.rtl && !comic, rich: pkg.rich }); set = typeset(chapters, imgs, lk, aspect); return src.pageOfOffset(off); },
      /** for search: page text as items, like pdf.js gives them */
      searchDoc: { get numPages() { return set.pages.length; }, async getPage(n) { const p = set.pages[n - 1]; return { getTextContent: async () => ({ items: (p ? p.words : []).map((w, k, a) => ({ str: w.t, hasEOL: !a[k + 1] || a[k + 1].ln !== w.ln })) }), cleanup() {} }; } },
      async meta() { return { Title: pkg.title, Author: pkg.author }; },
      close() { for (const b of bmps.values()) if (b && b.close) b.close(); bmps.clear(); },
    };
    return src;
  }
  async function detect(blob, zip) { zip = zip || await L.zipfs.open(blob); return (await isEpub(zip)) ? open(blob, zip) : null; }
  /** has the book a cover picture of its own? Reads the package file only, no page */
  const hasCover = async (blob) => { const zip = await L.zipfs.open(blob); return !!(await readPackage(zip)).cover; };
  L.epub = { detect, open, hasCover, look, setLook, THEMES, FONTS, _test: { blocksOf, parseChapter, typeset, imgSize, pieces } };
})();
