/* Pagae 1.8 - EPUB books (EPUB 2 and 3). The book is read from its own files (container, package, spine, table of contents)
 * and set into pages by Pagae's own small typesetter: headings, paragraphs, bold / italic, lists, quotes, tables as rows, pictures.
 * Because every page is a real page (render / text / words), the 3D book, the scrolling viewer, text selection, highlights,
 * search, bookmarks and Efai work as they do for PDFs. The original file is never changed or converted.
 * The reader's look (text size, line spacing, margins, font, paper) sets the pages again; the place in the book is kept by
 * position in the text, not by page number. Fixed-layout books show one picture page per spine item.
 * Not handled (yet): the book's own CSS, embedded fonts, vertical writing, footnote pop-ups. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {});
  const PW = 1000, ASPECT = 0.66, PH = Math.round(PW / ASPECT);
  const LOOK_KEY = 'lumen.epubLook';
  const LOOK0 = { size: 1, lh: 1.5, margin: 1, font: 'serif', theme: 'paper' };
  const FONTS = { serif: '"Noto Serif", Georgia, "Times New Roman", serif', sans: 'system-ui, Roboto, "Noto Sans", sans-serif' };
  const THEMES = { paper: { bg: '#fbf8f1', ink: '#1f1d1a', dim: '#8a8478', link: '#2f5d9e' }, sepia: { bg: '#f3e9d2', ink: '#3a2e20', dim: '#8f7a5c', link: '#7a4a1c' }, night: { bg: '#17181c', ink: '#d7d2c7', dim: '#77736b', link: '#8fb4e8' } };
  const OPS = 'http://www.idpf.org/2007/ops';

  function look() { try { return Object.assign({}, LOOK0, JSON.parse(localStorage.getItem(LOOK_KEY) || '{}')); } catch (e) { return Object.assign({}, LOOK0); } }
  function setLook(p) { const l = Object.assign(look(), p); l.size = Math.max(0.75, Math.min(1.8, +l.size || 1)); l.lh = Math.max(1.2, Math.min(2, +l.lh || 1.5)); l.margin = Math.max(0.5, Math.min(1.8, +l.margin || 1)); if (!FONTS[l.font]) l.font = 'serif'; if (!THEMES[l.theme]) l.theme = 'paper'; try { localStorage.setItem(LOOK_KEY, JSON.stringify(l)); } catch (e) { /* private mode */ } return l; }

  // ---- reading the package -----------------------------------------------------------------------------------------------
  const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
  const bad = (d) => !d || d.getElementsByTagName('parsererror').length > 0;
  function norm(p) { const out = []; for (const s of p.split('/')) { if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); } return out.join('/'); }
  const dirOf = (p) => p.replace(/[^/]*$/, '');
  const resolve = (base, href) => { const h = String(href || '').split('#')[0]; try { return norm(dirOf(base) + decodeURIComponent(h)); } catch (e) { return norm(dirOf(base) + h); } };
  const byLocal = (el, name) => (el ? [...el.getElementsByTagName('*')].filter((n) => n.localName === name) : []);

  /** is this zip an EPUB? (mimetype file, or a container that points at a package) */
  async function isEpub(zip) {
    const m = zip.file('mimetype'); if (m) { const t = (await m.async('string')).trim(); if (t === 'application/epub+zip') return true; }
    return !!zip.file('META-INF/container.xml') && !zip.file('word/document.xml');
  }
  async function readPackage(zip) {
    const c = zip.file('META-INF/container.xml'); if (!c) throw new Error('This EPUB has no container file.');
    const cd = xml(await c.async('string')), rf = byLocal(cd, 'rootfile')[0], opfPath = rf && rf.getAttribute('full-path'); if (!opfPath || !zip.file(opfPath)) throw new Error('This EPUB has no package file.');
    const od = xml(await zip.file(opfPath).async('string')); if (bad(od)) throw new Error('The package file of this EPUB is damaged.');
    const meta = byLocal(od, 'metadata')[0], text = (n) => { const e = byLocal(meta, n)[0]; return e ? e.textContent.trim() : ''; };
    const items = new Map(); for (const it of byLocal(od, 'item')) items.set(it.getAttribute('id'), { id: it.getAttribute('id'), path: resolve(opfPath, it.getAttribute('href')), type: it.getAttribute('media-type') || '', props: it.getAttribute('properties') || '' });
    const spineEl = byLocal(od, 'spine')[0], spine = byLocal(spineEl, 'itemref').filter((r) => r.getAttribute('linear') !== 'no').map((r) => items.get(r.getAttribute('idref'))).filter((it) => it && zip.file(it.path));
    let cover = null; for (const it of items.values()) if (/cover-image/.test(it.props)) cover = it.path;
    if (!cover) { const m = byLocal(meta, 'meta').find((e) => e.getAttribute('name') === 'cover'); const it = m && items.get(m.getAttribute('content')); if (it && /^image\//.test(it.type)) cover = it.path; }
    const fixed = byLocal(meta, 'meta').some((e) => e.getAttribute('property') === 'rendition:layout' && e.textContent.trim() === 'pre-paginated');
    const nav = [...items.values()].find((it) => /\bnav\b/.test(it.props)), ncxId = spineEl && spineEl.getAttribute('toc'), ncx = ncxId ? items.get(ncxId) : [...items.values()].find((it) => it.type === 'application/x-dtbncx+xml');
    return { opfPath, title: text('title'), author: text('creator'), lang: text('language'), rtl: (spineEl && spineEl.getAttribute('page-progression-direction')) === 'rtl', spine, cover, fixed, nav, ncx };
  }
  /** table of contents: [{title, path, frag, depth}] from the EPUB 3 nav document or the EPUB 2 NCX */
  async function readToc(zip, pkg) {
    const out = [];
    if (pkg.nav && zip.file(pkg.nav.path)) {
      const d = xml(await zip.file(pkg.nav.path).async('string'));
      if (!bad(d)) { const navs = byLocal(d, 'nav'), toc = navs.find((n) => (n.getAttributeNS(OPS, 'type') || n.getAttribute('epub:type') || '') === 'toc') || navs[0];
        const walk = (ol, depth) => { for (const li of [...(ol ? ol.children : [])].filter((n) => n.localName === 'li')) { const a = [...li.children].find((n) => n.localName === 'a' || n.localName === 'span'), sub = [...li.children].find((n) => n.localName === 'ol');
          if (a) { const href = a.getAttribute('href') || ''; out.push({ title: a.textContent.replace(/\s+/g, ' ').trim(), path: href ? resolve(pkg.nav.path, href) : '', frag: href.includes('#') ? href.split('#')[1] : '', depth }); }
          if (sub) walk(sub, depth + 1); } };
        if (toc) walk([...toc.children].find((n) => n.localName === 'ol'), 0); }
    }
    if (!out.length && pkg.ncx && zip.file(pkg.ncx.path)) {
      const d = xml(await zip.file(pkg.ncx.path).async('string'));
      if (!bad(d)) { const walk = (el, depth) => { for (const np of [...el.children].filter((n) => n.localName === 'navPoint')) { const lab = byLocal(np, 'text')[0], con = [...np.children].find((n) => n.localName === 'content'), src = con ? con.getAttribute('src') || '' : '';
          out.push({ title: lab ? lab.textContent.replace(/\s+/g, ' ').trim() : '', path: src ? resolve(pkg.ncx.path, src) : '', frag: src.includes('#') ? src.split('#')[1] : '', depth }); walk(np, depth + 1); } };
        const map = byLocal(d, 'navMap')[0]; if (map) walk(map, 0); }
    }
    return out.filter((t) => t.title);
  }

  // ---- chapters into blocks ----------------------------------------------------------------------------------------------
  const SKIP = new Set(['script', 'style', 'head', 'title', 'noscript', 'template', 'rt', 'rp', 'math']);
  const BLOCK = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'pre', 'section', 'article', 'header', 'footer', 'aside', 'figure', 'figcaption', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'ul', 'ol', 'dl', 'dt', 'dd', 'nav', 'main', 'body', 'center', 'address', 'hgroup', 'caption']);
  function parseChapter(src) {
    let d = new DOMParser().parseFromString(src, 'application/xhtml+xml');
    if (bad(d)) d = new DOMParser().parseFromString(src, 'text/html');
    return d.body || byLocal(d, 'body')[0] || d.documentElement;
  }
  /** blocks: {k:'t', runs, lvl, list, quote, pre, align, ids} | {k:'img', path} | {k:'hr'} */
  function blocksOf(body, path) {
    const out = []; let cur = null; const ids = [];
    const start = (o) => { flush(); cur = Object.assign({ k: 't', runs: [], lvl: 0, quote: 0, pre: false, align: '', ids: ids.splice(0) }, o); };
    const flush = () => { if (cur && cur.runs.some((r) => r.t.trim())) out.push(cur); else if (cur && cur.ids.length) ids.push(...cur.ids); cur = null; };
    const add = (t, st) => { if (!cur) start(st.block); const prev = cur.runs[cur.runs.length - 1]; if (prev && prev.b === st.b && prev.i === st.i && prev.sup === st.sup && prev.mono === st.mono && prev.link === st.link) prev.t += t; else cur.runs.push({ t, b: st.b, i: st.i, sup: st.sup, mono: st.mono, link: st.link }); };
    const walk = (n, st) => {
      if (n.nodeType === 3) { let t = n.nodeValue; if (!st.block.pre) t = t.replace(/\s+/g, ' '); if (t && (t.trim() || (cur && cur.runs.length))) add(t, st); return; }
      if (n.nodeType !== 1) return; const tag = (n.localName || '').toLowerCase(); if (SKIP.has(tag)) return;
      const id = n.getAttribute && n.getAttribute('id'); if (id) { if (cur) cur.ids.push(id); else ids.push(id); }
      if (tag === 'img' || tag === 'image') { const h = n.getAttribute('src') || n.getAttribute('href') || n.getAttributeNS('http://www.w3.org/1999/xlink', 'href'); if (h && !/^data:/i.test(h)) { flush(); out.push({ k: 'img', path: resolve(path, h), alt: n.getAttribute('alt') || '', ids: ids.splice(0) }); } return; }
      if (tag === 'svg') { for (const c of n.children) walk(c, st); return; }
      if (tag === 'br') { if (cur) add('\n', st); return; }
      if (tag === 'hr') { flush(); out.push({ k: 'hr' }); return; }
      const s = Object.assign({}, st);
      if (tag === 'b' || tag === 'strong' || /^h[1-6]$/.test(tag) || tag === 'th' || tag === 'dt') s.b = true;
      if (tag === 'i' || tag === 'em' || tag === 'cite' || tag === 'var') s.i = true;
      if (tag === 'sup' || tag === 'sub') s.sup = true;
      if (tag === 'code' || tag === 'kbd' || tag === 'samp' || tag === 'tt') s.mono = true;
      if (tag === 'a' && n.getAttribute('href')) s.link = true;
      if (tag === 'td' || tag === 'th') { if (cur && cur.runs.length) add('   ', s); for (const c of n.childNodes) walk(c, s); return; }
      if (BLOCK.has(tag)) {
        const b = Object.assign({}, st.block); s.block = b;
        if (/^h[1-6]$/.test(tag)) b.lvl = +tag[1];
        if (tag === 'blockquote') b.quote = (b.quote || 0) + 1;
        if (tag === 'pre') b.pre = true;
        if (tag === 'center' || tag === 'figcaption' || tag === 'caption') b.align = 'center';
        { const al = ((n.getAttribute('style') || '').match(/text-align\s*:\s*(center|right)/i) || [])[1]; if (al) b.align = al.toLowerCase(); }
        if (tag === 'ul' || tag === 'ol') { b.list = { ol: tag === 'ol', n: +(n.getAttribute('start') || 1), depth: ((st.block.list && st.block.list.depth) || 0) + 1 }; for (const c of n.childNodes) walk(c, s); flush(); return; }
        flush(); if (tag === 'li') { const lst = st.block.list || { ol: false, n: 1, depth: 1 }; start(Object.assign({}, b, { bullet: lst.ol ? (lst.n++) + '.' : (lst.depth > 1 ? '◦' : '•'), depth: lst.depth })); }
        for (const c of n.childNodes) walk(c, s); flush(); return;
      }
      for (const c of n.childNodes) walk(c, s);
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

  function typeset(chapters, imgs, lk, fixed) {
    const th = THEMES[lk.theme] || THEMES.paper, fam = FONTS[lk.font] || FONTS.serif, base = 33 * lk.size;
    const mx = 72 * lk.margin, top = 84 * lk.margin, bottom = PH - 96 * lk.margin, cw = PW - 2 * mx;
    const pages = []; let pg = null, y = 0, ln = 0, charPos = 0; const anchors = new Map(), chStart = [];
    const newPage = (ch) => { pg = { ops: [], words: [], text: [], ch, off: charPos }; pages.push(pg); y = top; ln = 0; };
    const fontOf = (r, size, blk) => `${r.i ? 'italic ' : ''}${r.b || blk.lvl ? '700 ' : '400 '}${Math.round(size * (r.sup ? 0.7 : r.mono ? 0.9 : 1) * 10) / 10}px ${r.mono || blk.pre ? 'monospace' : fam}`;
    chapters.forEach((ch, ci) => {
      // a chapter that is one picture (the cover, a plate) fills its page, as in a fixed-layout book
      const solo = !fixed && ch.blocks.filter((b) => b.k === 'img').length === 1 && ch.blocks.every((b) => b.k === 'img' || b.k === 'anchor');
      if (fixed || solo) { newPage(ci); chStart.push(pages.length - 1); const im = ch.blocks.find((b) => b.k === 'img'); if (im && imgs.get(im.path)) pg.ops.push({ k: 'img', path: im.path, x: 0, y: 0, w: PW, h: PH, fit: true }); else layoutBlocks(ch, ci); for (const b of ch.blocks) for (const id of b.ids || []) anchors.set(ch.path + '#' + id, pages.length - 1); return; }
      newPage(ci); chStart.push(pages.length - 1); layoutBlocks(ch, ci);
    });
    function layoutBlocks(ch, ci) {
      let prevKind = 'start';
      for (const b of ch.blocks) {
        for (const id of b.ids || []) anchors.set(ch.path + '#' + id, pages.length - 1);
        if (b.k === 'anchor') continue;
        if (b.k === 'hr') { if (y + base * 2 > bottom) { newPage(ci); continue; } y += base * 0.9; pg.ops.push({ k: 'hr', x: PW / 2 - cw * 0.12, y, w: cw * 0.24 }); y += base * 0.9; prevKind = 'hr'; continue; }
        if (b.k === 'img') {
          const sz = imgs.get(b.path); if (!sz) continue; const maxH = (bottom - top) * 0.92;
          let w = Math.min(cw, sz[0] * 1.6), h = w * sz[1] / Math.max(1, sz[0]); if (h > maxH) { h = maxH; w = h * sz[0] / Math.max(1, sz[1]); }
          if (y + h > bottom && y > top + 1) newPage(ci);
          pg.ops.push({ k: 'img', path: b.path, x: (PW - w) / 2, y, w, h }); y += h + base * 0.6; prevKind = 'img'; continue;
        }
        const lvl = b.lvl, size = lvl ? base * ([0, 1.75, 1.45, 1.25, 1.12, 1.05, 1][lvl] || 1) : (b.quote ? base * 0.95 : base);
        const lh = size * (lvl ? Math.min(lk.lh, 1.35) : lk.lh), indL = (b.quote ? 36 * b.quote : 0) + (b.bullet ? 34 + 26 * ((b.depth || 1) - 1) : 0), indR = b.quote ? 24 : 0;
        const avail = cw - indL - indR, align = b.align || (lvl || b.pre ? 'left' : 'justify');
        const firstIndent = !lvl && !b.bullet && !b.quote && !b.align && !b.pre && prevKind === 't' ? size * 1.3 : 0;
        const before = lvl ? size * (prevKind === 'start' ? 0.4 : 1.1) : (prevKind === 't' && !firstIndent ? size * 0.5 : size * 0.15);
        if (lvl && y + before + lh * 3 > bottom) newPage(ci); else if (y > top) y += before;
        if (y + lh > bottom) newPage(ci);
        const ps = pieces(b.runs); let i = 0, first = true, ended = false;
        if (b.bullet) pg.ops.push({ k: 't', x: mx + indL - 30, y: y + size, s: b.bullet, f: fontOf({ b: false, i: false }, size, b), c: th.ink, al: 'right' });
        while (i < ps.length) {
          if (ps[i].br) { i++; first = false; if (ended) ended = false; else y += lh; if (y + lh > bottom) newPage(ci); continue; }   // a break right after a full line only ends it
          const room = avail - (first ? firstIndent : 0); let j = i, wsum = 0, spaces = 0; const line = [];
          while (j < ps.length && !ps[j].br) { const p = ps[j], f = fontOf(p.r, size, b), w = width(f, p.t), sw = p.sp ? width(f, ' ') : 0;
            if (line.length && wsum + w > room) break;
            if (!line.length && w > room) { let cut = p.t.length; while (cut > 1 && width(f, p.t.slice(0, cut)) > room) cut--; ps.splice(j + 1, 0, { t: p.t.slice(cut), r: p.r, sp: p.sp }); p.t = p.t.slice(0, cut); p.sp = false; line.push({ p, f, w: width(f, p.t), sw: 0 }); wsum += line[line.length - 1].w; j++; break; }
            line.push({ p, f, w, sw }); wsum += w + sw; if (sw) spaces++; j++; }
          const last = j >= ps.length || ps[j].br; if (line.length && line[line.length - 1].sw) { wsum -= line[line.length - 1].sw; spaces--; }
          let x = mx + indL + (first ? firstIndent : 0), extra = 0;
          if (align === 'center') x += (room - wsum) / 2; else if (align === 'right') x += room - wsum; else if (align === 'justify' && !last && spaces > 0 && !lk.rtl) extra = Math.min((room - wsum) / spaces, size * 0.9);
          if (lk.rtl) x = mx + indR + Math.max(0, room - wsum);
          if (y + lh > bottom) newPage(ci);
          const baseY = y + size * 0.95 + (lh - size) / 2;
          for (const it of line) { const r = it.p.r, upY = r.sup ? -size * 0.33 : 0;
            pg.ops.push({ k: 't', x, y: baseY + upY, s: it.p.t, f: it.f, c: r.link ? th.link : th.ink });
            pg.words.push({ t: it.p.t, x: x / PW, y: (baseY - size * 0.84) / PH, w: it.w / PW, h: (size * 1.08) / PH, ln });
            pg.text.push(it.p.t + (it.sw ? ' ' : '')); charPos += it.p.t.length + (it.sw ? 1 : 0);
            x += it.w + it.sw + (it.sw ? extra : 0); }
          pg.text.push('\n'); ln++; y += lh; first = false; i = j; ended = true;
        }
        prevKind = lvl ? 'h' : 't'; if (b.bullet || b.quote) prevKind = 'li';
      }
    }
    pages.forEach((p, k) => { p.no = k + 1; });
    return { pages, anchors, chStart, theme: th, fam };
  }

  // ---- opening a book ----------------------------------------------------------------------------------------------------
  async function open(blob, zip) {
    zip = zip || await (await L.zip()).loadAsync(blob);
    const pkg = await readPackage(zip); if (!pkg.spine.length) throw new Error('This EPUB has no readable chapters.');
    const chapters = [];
    for (const it of pkg.spine) {
      if (!/html|xml/.test(it.type) && !/\.x?html?$/i.test(it.path)) { if (/^image\//.test(it.type)) chapters.push({ path: it.path, blocks: [{ k: 'img', path: it.path, ids: [] }] }); continue; }
      let blocks = []; try { blocks = blocksOf(parseChapter(await zip.file(it.path).async('string')), it.path); } catch (e) { console.warn('epub chapter', it.path, e); }
      chapters.push({ path: it.path, blocks });
    }
    // the cover first when the book does not start with a picture page
    if (pkg.cover && zip.file(pkg.cover)) { const c0 = chapters[0], firstImg = c0 && c0.blocks.length && c0.blocks.every((b) => b.k === 'img' || b.k === 'anchor'); if (!firstImg) chapters.unshift({ path: '#cover', blocks: [{ k: 'img', path: pkg.cover, ids: [] }] }); }
    const imgs = new Map(), blobs = new Map();
    for (const ch of chapters) for (const b of ch.blocks) if (b.k === 'img' && !imgs.has(b.path)) { const f = zip.file(b.path); if (!f) continue; try { const u8 = await f.async('uint8array'); let s = imgSize(u8); const bl = new Blob([u8]); if (!s) { const bm = await createImageBitmap(bl); s = [bm.width, bm.height]; bm.close && bm.close(); } imgs.set(b.path, s); blobs.set(b.path, bl); } catch (e) { /* a broken picture is left out */ } }
    const toc = await readToc(zip, pkg).catch(() => []);
    let lk = Object.assign(look(), { rtl: pkg.rtl }), set = typeset(chapters, imgs, lk, pkg.fixed);
    const bmps = new Map();   // decoded pictures, a few at a time
    async function bitmap(path, maxW) { const k = path + '@' + maxW; if (bmps.has(k)) return bmps.get(k); const bl = blobs.get(path); if (!bl) return null; let bm = null; try { const s = imgs.get(path); bm = s && s[0] > maxW ? await createImageBitmap(bl, { resizeWidth: maxW, resizeQuality: 'high' }) : await createImageBitmap(bl); } catch (e) { bm = null; } bmps.set(k, bm); while (bmps.size > 8) { const [k0, b0] = bmps.entries().next().value; if (b0 && b0.close) b0.close(); bmps.delete(k0); } return bm; }
    const tocPages = () => toc.map((t) => { let page = -1; if (t.path) { const ci = chapters.findIndex((c) => c.path === t.path); if (t.frag && set.anchors.has(t.path + '#' + t.frag)) page = set.anchors.get(t.path + '#' + t.frag); else if (ci >= 0) page = set.chStart[ci]; } return { title: t.title, page, depth: t.depth }; });
    const src = {
      type: 'epub', title: pkg.title, author: pkg.author, lang: pkg.lang, fixed: pkg.fixed, rtl: pkg.rtl,
      get count() { return set.pages.length; }, aspect: ASPECT,
      get toc() { return tocPages(); },
      async render(i, targetH) {
        const p = set.pages[i]; const h = Math.max(64, Math.round(targetH)), w = Math.round(h * ASPECT), k = h / PH;
        const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { alpha: false });
        g.fillStyle = set.theme.bg; g.fillRect(0, 0, w, h); if (!p) return c;
        g.textBaseline = 'alphabetic';
        for (const op of p.ops) {
          if (op.k === 't') { g.save(); g.scale(k, k); g.font = op.f; g.fillStyle = op.c; g.textAlign = op.al || 'left'; if (lk.rtl) g.direction = 'rtl'; g.fillText(op.s, op.x, op.y); g.restore(); }
          else if (op.k === 'hr') { g.fillStyle = set.theme.dim; g.fillRect(op.x * k, op.y * k, op.w * k, Math.max(1, 1.5 * k)); }
          else if (op.k === 'img') { const bm = await bitmap(op.path, Math.min(2048, Math.round(op.w * k * 1.2))); if (!bm) continue; let { x, y, w: iw, h: ih } = op;
            if (op.fit) { const s = Math.min(PW / bm.width, PH / bm.height); iw = bm.width * s; ih = bm.height * s; x = (PW - iw) / 2; y = (PH - ih) / 2; }
            g.imageSmoothingQuality = 'high'; g.drawImage(bm, x * k, y * k, iw * k, ih * k); }
        }
        if (!pkg.fixed && p.ops.some((o) => o.k === 't')) { g.save(); g.scale(k, k); g.font = `400 ${Math.round(24 * lk.size)}px ${set.fam}`; g.fillStyle = set.theme.dim; g.textAlign = 'center'; g.fillText(String(p.no), PW / 2, PH - 44 * lk.margin); g.restore(); }
        return c;
      },
      async text(i) { const p = set.pages[i]; return p ? p.text.join('').replace(/[ \t]+\n/g, '\n').trim() : ''; },
      async words(i) { const p = set.pages[i]; return p ? p.words : []; },
      async coverPhoto(maxW) { if (!pkg.cover) return null; return bitmap(pkg.cover, maxW || 720); },
      /** where page i starts in the text (keeps the place when the look changes) */
      offsetOf(i) { const p = set.pages[Math.max(0, Math.min(set.pages.length - 1, i))]; return p ? p.off : 0; },
      pageOfOffset(off) { const P = set.pages; let best = 0; for (let k = 1; k < P.length; k++) { if (P[k].off > off) break; if (P[k].off > P[best].off) best = k; } return best; },
      look: () => Object.assign({}, lk),
      /** '' for the default look, else what makes this layout different (highlights are kept per layout) */
      layoutKey() { const d = LOOK0; return lk.size === d.size && lk.lh === d.lh && lk.margin === d.margin && lk.font === d.font ? '' : '|' + [lk.size, lk.lh, lk.margin, lk.font].join('/'); },
      /** set the pages again with a new look; returns the page that holds the same place */
      relayout(patch, fromPage) { const off = src.offsetOf(fromPage || 0); lk = Object.assign(setLook(patch), { rtl: pkg.rtl }); set = typeset(chapters, imgs, lk, pkg.fixed); return src.pageOfOffset(off); },
      /** for search: page text as items, like pdf.js gives them */
      searchDoc: { get numPages() { return set.pages.length; }, async getPage(n) { const p = set.pages[n - 1]; return { getTextContent: async () => ({ items: (p ? p.words : []).map((w, k, a) => ({ str: w.t, hasEOL: !a[k + 1] || a[k + 1].ln !== w.ln })) }), cleanup() {} }; } },
      async meta() { return { Title: pkg.title, Author: pkg.author }; },
      close() { for (const b of bmps.values()) if (b && b.close) b.close(); bmps.clear(); },
    };
    return src;
  }
  async function detect(blob) { const zip = await (await L.zip()).loadAsync(blob); return (await isEpub(zip)) ? open(blob, zip) : null; }
  L.epub = { detect, open, look, setLook, THEMES, FONTS, _test: { blocksOf, parseChapter, typeset, imgSize, pieces } };
})();
