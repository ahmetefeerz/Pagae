/* Pagae 4.0 - the .pagae document format: reading, checking and writing (docs/PAGAE_FORMAT.md is the standard).
 *  - A file is data. Everything read from it is rebuilt from a list of known fields, so what is not known cannot act.
 *  - Media is stored, not compressed: a save writes the small JSON parts again and points at the old media bytes.
 *  - No DOM and no app code in here, except for rebuilding SVG pictures: the same file runs in a page, a worker or a test. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), P = (L.pgd = L.pgd || {});
  const TYPE = 'application/vnd.pagae.document', VERSION = 1, MB = 1048576;
  const MAX = { entries: 5000, json: 32 * MB, asset: 512 * MB, file: 2048 * MB, pages: 2000, objs: 400, tracks: 400, paras: 20000, text: 200000, keys: 200, rows: 400, cols: 40, pts: 4000 };
  const T = (en, tr) => (L.i18n ? L.i18n.t(en, tr) : en);
  const fail = (kind, msg) => Object.assign(new Error(msg), { pgd: kind, kind });
  const uid = (p) => p + Date.now().toString(36).slice(-6) + Math.random().toString(36).slice(2, 7);

  // ---- media types: what a file may hold, and how its first bytes must look ------------------------------------------------
  const at = (u, o, s) => { for (let i = 0; i < s.length; i++) if (u[o + i] !== s.charCodeAt(i)) return false; return true; };
  const isMp4 = (u) => at(u, 4, 'ftyp');
  const MEDIA = {
    'image/png': ['images', 'png', (u) => u[0] === 0x89 && at(u, 1, 'PNG')], 'image/jpeg': ['images', 'jpg', (u) => u[0] === 0xff && u[1] === 0xd8],
    'image/webp': ['images', 'webp', (u) => at(u, 0, 'RIFF') && at(u, 8, 'WEBP')], 'image/gif': ['images', 'gif', (u) => at(u, 0, 'GIF8')],
    'image/svg+xml': ['images', 'svg', (u) => /^\s*(<\?xml|<!--|<svg)/i.test(String.fromCharCode(...u.subarray(u[0] === 0xef ? 3 : 0, 64)))],
    'video/mp4': ['videos', 'mp4', isMp4], 'video/webm': ['videos', 'webm', (u) => u[0] === 0x1a && u[1] === 0x45 && u[2] === 0xdf && u[3] === 0xa3],
    'audio/mpeg': ['audio', 'mp3', (u) => at(u, 0, 'ID3') || (u[0] === 0xff && (u[1] & 0xe0) === 0xe0)], 'audio/mp4': ['audio', 'm4a', isMp4],
    'audio/aac': ['audio', 'aac', (u) => (u[0] === 0xff && (u[1] & 0xf6) === 0xf0) || at(u, 0, 'ADIF')], 'audio/wav': ['audio', 'wav', (u) => at(u, 0, 'RIFF') && at(u, 8, 'WAVE')],
    'audio/webm': ['audio', 'weba', (u) => u[0] === 0x1a && u[1] === 0x45], 'audio/ogg': ['audio', 'ogg', (u) => at(u, 0, 'OggS')],
    'model/gltf-binary': ['models', 'glb', (u) => at(u, 0, 'glTF')],
    'font/ttf': ['fonts', 'ttf', (u) => (u[0] === 0 && u[1] === 1 && u[2] === 0) || at(u, 0, 'true')], 'font/otf': ['fonts', 'otf', (u) => at(u, 0, 'OTTO')], 'font/woff2': ['fonts', 'woff2', (u) => at(u, 0, 'wOF2')],
  };
  const ALIAS = { 'image/jpg': 'image/jpeg', 'audio/mp3': 'audio/mpeg', 'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav', 'audio/x-m4a': 'audio/mp4', 'audio/m4a': 'audio/mp4', 'video/quicktime': 'video/mp4' };
  /** the media type of some bytes: the name or the declared type only decides between types that begin the same way */
  function mediaType(u8, said, name) {
    said = ALIAS[said] || said || ''; if (MEDIA[said] && MEDIA[said][2](u8)) return said;
    const ext = ((/\.([a-z0-9]{2,5})$/i.exec(name || '') || [])[1] || '').toLowerCase(), hits = Object.keys(MEDIA).filter((t) => MEDIA[t][2](u8));
    if (!hits.length) return ''; return hits.find((t) => MEDIA[t][1] === ext) || hits[0];
  }

  // ---- hashing ---------------------------------------------------------------------------------------------------------------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crcStep = (c, u8) => { for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return c; };
  /** CRC-32 of a Blob, read in pieces so that a long video is never in memory at once */
  async function crcOf(blob) { let c = 0xffffffff; for (let o = 0; o < blob.size; o += 4 * MB) c = crcStep(c, new Uint8Array(await blob.slice(o, o + 4 * MB).arrayBuffer())); return (c ^ 0xffffffff) >>> 0; }
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  const subtle = () => (window.crypto && crypto.subtle) || null;
  /** SHA-256 of bytes or of a Blob. Large media is hashed as a list of 8 MB pieces ("p:" in front), again to spare memory. */
  async function sha(data) {
    const s = subtle(); if (!s) return '';
    if (!(data instanceof Blob)) return hex(await s.digest('SHA-256', data));
    if (data.size <= 8 * MB) return hex(await s.digest('SHA-256', await data.arrayBuffer()));
    const all = []; for (let o = 0; o < data.size; o += 8 * MB) all.push(...new Uint8Array(await s.digest('SHA-256', await data.slice(o, o + 8 * MB).arrayBuffer())));
    return 'p:' + hex(await s.digest('SHA-256', new Uint8Array(all)));
  }

  // ---- ZIP ---------------------------------------------------------------------------------------------------------------------
  const enc = new TextEncoder();
  async function deflate(u8) { if (typeof CompressionStream !== 'function') return null; try { const s = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw')); return new Uint8Array(await new Response(s).arrayBuffer()); } catch (e) { return null; } }
  /** entries: [{ name, data: Uint8Array | Blob, crc?, pack? }] -> Blob. Blobs are referred to, not copied. */
  async function zipWrite(entries) {
    const parts = [], dir = []; let off = 0;
    for (const e of entries) {
      const name = enc.encode(e.name), size = e.data.size !== undefined ? e.data.size : e.data.length, crc = e.crc !== undefined ? e.crc : e.data instanceof Blob ? await crcOf(e.data) : (crcStep(0xffffffff, e.data) ^ 0xffffffff) >>> 0;
      const small = e.pack && !(e.data instanceof Blob) ? await deflate(e.data) : null, use = small && small.length < size ? small : e.data, csize = use.size !== undefined ? use.size : use.length, method = use === small ? 8 : 0;
      const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(8, method, true); h.setUint16(12, 0x5a21, true); h.setUint32(14, crc, true); h.setUint32(18, csize, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true);
      const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(10, method, true); c.setUint16(14, 0x5a21, true); c.setUint32(16, crc, true); c.setUint32(20, csize, true); c.setUint32(24, size, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      parts.push(h.buffer, name, use); dir.push(c.buffer, name); off += 30 + name.length + csize;
      if (off > MAX.file) throw fail('big', T('The document is larger than 2 GB. Remove a video or make it smaller.', 'Belge 2 GB sınırını aşıyor. Bir videoyu çıkar ya da küçült.'));
    }
    const len = dir.reduce((a, x) => a + (x.byteLength !== undefined ? x.byteLength : x.length), 0), z = new DataView(new ArrayBuffer(22));
    z.setUint32(0, 0x06054b50, true); z.setUint16(8, entries.length, true); z.setUint16(10, entries.length, true); z.setUint32(12, len, true); z.setUint32(16, off, true);
    return new Blob([...parts, ...dir, z.buffer], { type: TYPE });
  }
  /** the directory of a .pagae file: Map name -> { method, crc, csize, size, off }. Strict on purpose; see §7 of the standard. */
  async function zipRead(blob) {
    if (blob.size > MAX.file) throw fail('big', T('This document is too large to open.', 'Bu belge açılamayacak kadar büyük.'));
    const from = Math.max(0, blob.size - 65557), t = new DataView(await blob.slice(from).arrayBuffer()); let e = t.byteLength - 22; while (e >= 0 && t.getUint32(e, true) !== 0x06054b50) e--;
    const bad = () => fail('damaged', T('This document is damaged or was not downloaded completely.', 'Bu belge bozuk ya da tamamı indirilmemiş.'));
    if (e < 0) throw bad(); const n = t.getUint16(e + 10, true), len = t.getUint32(e + 12, true), off = t.getUint32(e + 16, true);
    if (n > MAX.entries || len > 16 * MB) throw fail('unsafe', T('This document has too many parts to open safely.', 'Bu belge güvenle açılamayacak kadar çok parça içeriyor.')); if (off + len > blob.size) throw bad();
    const d = new DataView(await blob.slice(off, off + len).arrayBuffer()), out = new Map(), dec = new TextDecoder(); let p = 0;
    for (let i = 0; i < n; i++) {
      if (p + 46 > len || d.getUint32(p, true) !== 0x02014b50) throw bad(); const nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), name = dec.decode(new Uint8Array(d.buffer, p + 46, Math.min(nl, len - p - 46)));
      const x = { method: d.getUint16(p + 10, true), crc: d.getUint32(p + 16, true), csize: d.getUint32(p + 20, true), size: d.getUint32(p + 24, true), off: d.getUint32(p + 42, true) };
      if (!name || /(^\/|\\|(^|\/)\.\.(\/|$)|\u0000|^[a-z]:)/i.test(name) || out.has(name)) throw fail('unsafe', T('This document has unsafe file names inside and was not opened.', 'Bu belgenin içinde güvenli olmayan dosya adları var; açılmadı.'));
      if (x.off + 30 + x.csize > blob.size) throw bad(); out.set(name, x); p += 46 + nl + xl + cl;
    }
    return out;
  }
  async function entryBlob(blob, x, type) { const h = new DataView(await blob.slice(x.off, x.off + 30).arrayBuffer()); if (h.byteLength < 30 || h.getUint32(0, true) !== 0x04034b50) throw fail('damaged', 'Damaged entry'); const at0 = x.off + 30 + h.getUint16(26, true) + h.getUint16(28, true); return blob.slice(at0, at0 + x.csize, type || ''); }
  const broken = () => fail('damaged', T('This document is damaged and could not be read.', 'Bu belge bozuk; okunamadı.'));
  /** a JSON part, unpacked with a counter: it stops at the limit whatever the directory claims */
  async function entryBytes(blob, x, max) {
    const raw = await entryBlob(blob, x); if (x.method === 0) { if (raw.size > max) throw fail('unsafe', 'Too large'); return new Uint8Array(await raw.arrayBuffer()); } if (x.method !== 8) throw fail('damaged', 'Unknown compression');
    if (typeof DecompressionStream !== 'function') { const z = await (await L.zip()).loadAsync(blob); const f = Object.values(z.files).find((q) => q._data && q._data.crc32 === (x.crc | 0)); if (!f || x.size > max) throw fail('damaged', 'Damaged entry'); return f.async('uint8array'); }
    const rd = raw.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read().catch(() => { throw broken(); }); if (done) break; n += value.length; if (n > max) { rd.cancel().catch(() => {}); throw fail('unsafe', T('A part of this document unpacks to an unsafe size, so it was not opened.', 'Bu belgenin bir bölümü güvenli olmayan bir boyuta açılıyor; bu yüzden açılmadı.')); } parts.push(value); }
    const out = new Uint8Array(n); let o = 0; for (const q of parts) { out.set(q, o); o += q.length; } return out;
  }

  /** how many bytes a packed part really holds; throws beyond [max]. Nothing is kept. */
  async function weigh(blob, x, max) {
    if (typeof DecompressionStream !== 'function') { if (x.size > max) throw fail('unsafe', 'Too large'); return x.size; }
    const rd = (await entryBlob(blob, x)).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(); let n = 0;
    for (;;) { const { done, value } = await rd.read().catch(() => { throw broken(); }); if (done) return n; n += value.length; if (n > max) { rd.cancel().catch(() => {}); throw fail('unsafe', T('This file is far too large when unpacked and was not opened.', 'Bu dosya açılınca aşırı büyüyor; açılmadı.')); } }
  }

  // ---- SVG: rebuilt from a list --------------------------------------------------------------------------------------------------
  const SVG_EL = new Set('svg g path rect circle ellipse line polyline polygon text tspan defs linearGradient radialGradient stop clipPath mask title desc symbol use pattern marker filter feGaussianBlur feOffset feMerge feMergeNode feColorMatrix feFlood feComposite feBlend'.split(' '));
  const SVG_AT = /^(xmlns|id|class|d|x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|fx|fy|dx|dy|width|height|viewBox|points|transform|fill|stroke|opacity|offset|rotate|version|preserveAspectRatio|gradientUnits|gradientTransform|spreadMethod|clipPathUnits|maskUnits|patternUnits|patternTransform|orient|refX|refY|markerWidth|markerHeight|stdDeviation|in|in2|result|type|values|mode|operator|k[1-4]|((fill|stroke|stop|flood|font|text|letter|word|color|clip|paint|vector|dominant|alignment|baseline|marker)-[a-z-]+))$/;
  /** a safe copy of an SVG text, or '' when it is not one */
  function cleanSvg(text) {
    if (text.length > 8 * MB || /<!ENTITY/i.test(text)) return ''; const src = new DOMParser().parseFromString(text, 'image/svg+xml'), root = src.documentElement; if (!root || root.localName !== 'svg' || src.getElementsByTagName('parsererror').length) return '';
    const NS = 'http://www.w3.org/2000/svg', doc = document.implementation.createDocument(NS, 'svg', null); let n = 0;
    const copy = (from, to) => {
      for (const a of [...from.attributes]) {
        const v = a.value; if (a.name === 'href' || a.name === 'xlink:href') { if (/^#[\w.-]+$/.test(v)) to.setAttribute('href', v); continue; }
        if (!SVG_AT.test(a.name) || /javascript:|expression\(|@import/i.test(v) || /url\(\s*['"]?(?!#)/i.test(v)) continue; if (a.name !== 'xmlns') to.setAttribute(a.name, v);
      }
      if (from.hasAttribute('style')) for (const s of from.getAttribute('style').split(';')) { const k = s.indexOf(':'), name = s.slice(0, k).trim(), v = s.slice(k + 1).trim(); if (k > 0 && SVG_AT.test(name) && !/url\(\s*['"]?(?!#)|expression|javascript/i.test(v)) to.setAttribute(name, v); }
      for (const c of [...from.childNodes]) { if (c.nodeType === 3) to.appendChild(doc.createTextNode(c.nodeValue)); else if (c.nodeType === 1 && SVG_EL.has(c.localName) && n++ < 20000) { const e = doc.createElementNS(NS, c.localName); copy(c, e); to.appendChild(e); } }
    };
    copy(root, doc.documentElement); return new XMLSerializer().serializeToString(doc);
  }

  // ---- checking a document: every field is read by name ------------------------------------------------------------------------------
  const num = (v, a, b, d) => { v = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? +v : NaN; return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
  const opt = (v, a, b) => num(v, a, b, undefined);
  const str = (v, n) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '').slice(0, n).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const pick = (v, list, d) => (list.includes(v) ? v : d);
  const color = (v) => (typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v) ? (v.length === 4 ? '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3] : v).toLowerCase() : undefined);
  const id = (v) => (typeof v === 'string' && /^[\w@.-]{1,64}$/.test(v) && v !== '__proto__' ? v : '');
  const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const bool = (v) => (v === true || v === 1 ? true : undefined);
  const link = (v) => { v = str(v, 2000).trim(); if (/^#[\w.-]{1,64}$/.test(v)) return v; if (/^mailto:[^\s<>"]+@[^\s<>"]+$/i.test(v)) return v; try { const u = new URL(v); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : ''; } catch (e) { return ''; } };
  /** without the empty fields, so that files stay small */
  const lean = (o) => { for (const k in o) if (o[k] === undefined || o[k] === '' || (Array.isArray(o[k]) && !o[k].length)) delete o[k]; return o; };

  const PARA = 'p title sub h1 h2 h3 quote li ol todo code cap hr br tbl img bib'.split(' '), FONTS = ['sans', 'serif', 'mono', 'display'];
  const TYPES = 'text image video audio model shape ink table chart quiz card fold spot form fx map gallery'.split(' ');
  const SHAPES = 'rect oval tri star hex arrow line heart bubble poly'.split(' '), FX = 'stars dust snow sparks bubbles confetti'.split(' ');
  // photo albums (4.3): how a photo is cut out, framed and toned; the surfaces of an album's cover
  const MASKS = 'oval circle round arch heart hex star tri torn stamp slant blob'.split(' '), FRAMES = 'white thin polaroid passe gold film tape corners shadow'.split(' '), TONES = 'bw sepia warm cool fade vivid noir film'.split(' '), COVERS = 'leather cloth matte gloss premium'.split(' ');
  const KINDS = 'fade slide scale rotate turn3d zoom reveal type stagger path morph pulse shake float spin glow count keys'.split(' ');
  const TRANS = 'none fade slide zoom flip parallax morph custom'.split(' '), EASE = 'linear in out inout back bounce elastic'.split(' ');
  const DO = 'play media goto next prev show hide toggle info link efai clip layer'.split(' '), ON = 'page with after tap media near'.split(' ');

  const run = (r) => { if (typeof r === 'string') r = { t: r }; r = obj(r); return lean({ t: str(r.t, 20000), b: bool(r.b), i: bool(r.i), u: bool(r.u), s: bool(r.s), c: color(r.c), hl: color(r.hl), f: pick(r.f, FONTS), z: opt(r.z, 4, 200), a: r.a ? link(r.a) : undefined, v: pick(r.v, ['sup', 'sub']), n: str(r.n, 2000), q: id(r.q) }); };
  const runs = (v) => (typeof v === 'string' ? [{ t: str(v, 20000) }] : list(v, 2000).map(run).filter((r) => r.t || r.n || r.q));
  const cell = (c) => { if (typeof c === 'string' || typeof c === 'number') c = { r: String(c) }; c = obj(c); return lean({ r: runs(c.r), al: pick(c.al, ['left', 'center', 'right']), bg: color(c.bg) }); };
  const rows = (v) => { const a = list(v, MAX.rows).map((r) => list(r, MAX.cols).map(cell)), w = Math.max(1, ...a.map((r) => r.length)); for (const r of a) while (r.length < w) r.push({}); return a; };
  const para = (p, C) => {
    if (typeof p === 'string') p = { r: p }; p = obj(p); const k = pick(p.k, PARA, 'p');
    const o = { k, r: runs(p.r), al: pick(p.al, ['left', 'center', 'right', 'justify']), ind: opt(p.ind, 0, 8), lh: opt(p.lh, 0.8, 4), sb: opt(p.sb, 0, 200), sa: opt(p.sa, 0, 200), done: bool(p.done) };
    if (k === 'tbl') { o.rows = rows(p.rows); o.head = bool(p.head); o.cw = list(p.cw, MAX.cols).map((x) => num(x, 0.01, 1000, 1)); if (!o.rows.length) return null; }
    if (k === 'img') { o.a = C.ref(p.a); o.w = num(p.w, 0.05, 1, 1); o.ar = num(p.ar, 0.05, 20, 1.5); o.alt = str(p.alt, 500); if (!o.a) return null; }
    return lean(o);
  };
  const paras = (v, C) => (typeof v === 'string' ? v.slice(0, 4e6).split('\n', MAX.paras).map((t) => ({ k: 'p', r: [{ t: str(t, 20000) }] })) : list(v, MAX.paras).map((p) => para(p, C)).filter(Boolean));
  const style = (s) => { s = obj(s); return lean({ fill: color(s.fill), fill2: color(s.fill2), ang: opt(s.ang, -360, 360), stroke: color(s.stroke), sw: opt(s.sw, 0, 60), rad: opt(s.rad, 0, 400), sh: opt(s.sh, 0, 60), pad: opt(s.pad, 0, 200), c: color(s.c), z: opt(s.z, 4, 200) }); };
  const action = (a, C) => {
    a = obj(a); const o = { on: 'tap', do: pick(a.do, DO), to: id(a.to), v: str(a.v, 4000) }; if (!o.do) return null;
    if (o.do === 'link') { o.v = link(o.v); if (!/^(https?|mailto):/.test(o.v)) return null; } if (['play', 'media', 'goto', 'show', 'hide', 'toggle', 'clip'].includes(o.do) && !o.to) return null; C.n++; return lean(o);
  };
  const vec = (v, n, a, b) => { const x = list(v, n).map((q) => num(q, a, b, 0)); return x.length === n ? x : null; };
  const KEYF = (k) => { k = obj(k); return lean({ t: num(k.t, 0, 1, 0), x: opt(k.x, -9999, 9999), y: opt(k.y, -9999, 9999), s: opt(k.s, 0, 50), r: opt(k.r, -3600, 3600), rx: opt(k.rx, -3600, 3600), ry: opt(k.ry, -3600, 3600), o: opt(k.o, 0, 1), e: ease(k.e) }); };
  const ease = (e) => (Array.isArray(e) ? vec(e, 4, -4, 4) || undefined : pick(e, EASE));
  const keys = (v) => { const a = list(v, MAX.keys).map(KEYF).sort((x, y) => x.t - y.t); return a.length > 1 ? a : undefined; };

  /** a picture and what an album may do with it. The media file itself is never changed: a cut, a tone or a frame is only written down. */
  function photo(b, o, C) {
    b.a = C.ref(o.a); b.fit = pick(o.fit, ['cover', 'contain']); const c = vec(o.crop, 4, 0, 1), a = obj(o.adj), g = vec(o.geo, 2, -180, 180);
    if (c && c[2] >= 0.02 && c[3] >= 0.02) { c[2] = Math.min(c[2], 1 - c[0]); c[3] = Math.min(c[3], 1 - c[1]); if (c[2] > 0.01 && c[3] > 0.01 && (c[2] < 0.999 || c[3] < 0.999)) b.crop = c.map((v) => Math.round(v * 1e4) / 1e4); }
    b.foc = vec(o.foc, 2, 0, 1) || undefined; b.flip = bool(o.flip); b.mask = pick(o.mask, MASKS); b.frame = pick(o.frame, FRAMES); b.tone = pick(o.tone, TONES); b.cap = str(o.cap, 300); b.when = opt(o.when, 0, 8.6e15); if (g && Math.abs(g[0]) <= 90 && (g[0] || g[1])) b.geo = g;
    const adj = lean({ b: opt(a.b, -1, 1) || undefined, c: opt(a.c, -1, 1) || undefined, s: opt(a.s, -1, 1) || undefined }); if (Object.keys(adj).length) b.adj = adj;
  }
  /** what makes a document a photo album: its template, its cover and the way it plays by itself */
  function album(v, C) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined; const c = obj(v.cover);
    return lean({ v: num(v.v, 1, 1e6, 1), tpl: id(v.tpl), made: id(v.made), cover: lean({ mat: pick(c.mat, COVERS, 'matte'), hard: c.hard !== false, c: color(c.c), ink: color(c.ink), paper: color(c.paper) }), sec: opt(v.sec, 1, 120), music: C.ref(v.music), vol: opt(v.vol, 0, 1), rest: (() => { const r = list(v.rest, 2000).map((q) => { q = obj(q); const b = lean({ a: C.ref(q.a), film: bool(q.film), poster: C.ref(q.poster), foc: vec(q.foc, 2, 0, 1) || undefined, when: opt(q.when, 0, 8.6e15), cap: str(q.cap, 300) || undefined }), g = vec(q.geo, 2, -180, 180); if (g && Math.abs(g[0]) <= 90) b.geo = g; return b.a ? b : null; }).filter(Boolean); return r.length ? r : undefined; })(), chap: list(v.chap, 200).map((q) => { q = obj(q); return id(q.p) ? lean({ p: q.p, t: str(q.t, 200), from: opt(q.from, 0, 8.6e15), to: opt(q.to, 0, 8.6e15) }) : null; }).filter(Boolean) });
  }

  function object(o, C) {
    o = obj(o); let oid = id(o.id); if (!oid || oid[0] === '@' || C.ids.has(oid)) oid = uid('o'); C.ids.add(oid);
    const type = str(o.type, 40), W = C.w, b = { id: oid, type, x: num(o.x, -9999, 9999, 40), y: num(o.y, -9999, 9999, 40), w: num(o.w, 1, 9999, W / 2), h: num(o.h, 1, 9999, 80), rot: opt(o.rot, -3600, 3600), op: opt(o.op, 0, 1), name: str(o.name, 80), hidden: bool(o.hidden), lock: bool(o.lock), alt: str(o.alt, 1000), grp: id(o.grp), depth: opt(o.depth, -1, 1), st: style(o.st), role: id(o.role), act: list(o.act, 12).map((a) => action(a, C)).filter(Boolean) };
    if (!Object.keys(b.st).length) delete b.st; const s = (k, n) => str(o[k], n);
    switch (type) {
      case 'text': if (id(o.flow) && C.stories.has(o.flow)) b.flow = o.flow; else b.paras = paras(o.paras !== undefined ? o.paras : o.text, C); b.cols = opt(o.cols, 1, 6); b.gap = opt(o.gap, 0, 200); b.va = pick(o.va, ['top', 'mid', 'bot']); break;
      case 'image': photo(b, o, C); break;
      case 'gallery': b.items = list(o.items, 60).map((q) => { q = obj(q); const z = { a: C.ref(q.a), t: str(q.t, 300), foc: vec(q.foc, 2, 0, 1) || undefined }; return z.a ? lean(z) : null; }).filter(Boolean); b.every = num(o.every, 1, 60, 4); b.fit = pick(o.fit, ['cover', 'contain']); break;
      case 'map': b.pts = list(o.pts, 500).map((q) => { q = obj(q); const la = num(q.la, -90, 90), lo = num(q.lo, -180, 180); return la === undefined || lo === undefined ? null : lean({ la, lo, t: str(q.t, 120), to: id(q.to) }); }).filter(Boolean); b.line = bool(o.line); break;
      case 'video': Object.assign(b, { a: C.ref(o.a), poster: C.ref(o.poster), auto: bool(o.auto), loop: bool(o.loop), mute: bool(o.mute), ctl: o.ctl === false ? false : undefined, from: opt(o.from, 0, 86400), to: opt(o.to, 0, 86400), fit: pick(o.fit, ['cover', 'contain']), vol: opt(o.vol, 0, 1) }); break;
      case 'audio': Object.assign(b, { a: C.ref(o.a), auto: bool(o.auto), loop: bool(o.loop), title: s('title', 200), vol: opt(o.vol, 0, 1), say: s('say', 8000) }); break;
      case 'model': { const v = obj(o.view); Object.assign(b, { a: C.ref(o.a), builtin: pick(o.builtin, ['blackhole']), view: { yaw: num(v.yaw, -3600, 3600, 30), pitch: num(v.pitch, -89, 89, 15), dist: num(v.dist, 0.2, 20, 1) }, spin: opt(o.spin, -720, 720), clip: s('clip', 120), still: C.ref(o.still),
        spots: list(o.spots, 60).map((q) => { q = obj(q); const p = vec(q.p, 3, -1e4, 1e4); return p ? { id: id(q.id) || uid('s'), p, t: str(q.t, 200), d: str(q.d, 3000) } : null; }).filter(Boolean),
        layers: list(o.layers, 40).map((q) => { q = obj(q); return q.n ? { n: str(q.n, 120), t: str(q.t, 120), on: q.on !== false } : null; }).filter(Boolean) }); break; }
      case 'shape': b.shape = pick(o.shape, SHAPES, 'rect'); if (b.shape === 'poly') b.pts = list(o.pts, MAX.pts).map((q) => num(q, 0, 1, 0)); break;
      case 'ink': b.lines = list(o.lines, 2000).map((l) => { l = obj(l); return { c: color(l.c) || '#1d1f24', w: num(l.w, 0.2, 80, 2), p: list(l.p, MAX.pts).map((q) => num(q, -9999, 9999, 0)) }; }).filter((l) => l.p.length > 1); break;
      case 'table': b.rows = rows(o.rows); if (!b.rows.length) b.rows = [[{}, {}], [{}, {}]]; b.cw = list(o.cw, MAX.cols).map((x) => num(x, 0.01, 1000, 1)); b.head = bool(o.head); b.sort = bool(o.sort); break;
      case 'chart': b.chart = pick(o.chart, ['bar', 'line', 'pie', 'donut'], 'bar'); b.labels = list(o.labels, 60).map((x) => str(x, 80)); b.series = list(o.series, 8).map((q) => { q = obj(q); return lean({ n: str(q.n, 80), c: color(q.c), v: list(q.v, 60).map((x) => num(x, -1e12, 1e12, 0)) }); }); b.title = s('title', 160); break;
      case 'quiz': b.q = s('q', 1000); b.opts = list(o.opts, 8).map((x) => str(x, 400)).filter(Boolean); b.ok = num(o.ok, 0, Math.max(0, b.opts.length - 1), 0) | 0; b.why = s('why', 2000); if (b.opts.length < 2) return null; break;
      case 'card': case 'fold': b.t = s('t', 300); b.d = s('d', 8000); b.open = bool(o.open); break;
      case 'spot': break;
      case 'form': b.label = s('label', 400); b.kind = pick(o.kind, ['text', 'check', 'choice'], 'text'); b.opts = list(o.opts, 20).map((x) => str(x, 200)).filter(Boolean); break;
      case 'fx': b.fx = pick(o.fx, FX, 'stars'); b.n = num(o.n, 1, 400, 80) | 0; b.c = color(o.c); b.seed = num(o.seed, 0, 1e6, 7) | 0; b.speed = num(o.speed, 0, 10, 1); break;
      default: { C.unknown.add(type || '?'); let raw = '{}'; try { raw = JSON.stringify(o.raw && typeof o.raw === 'object' ? o.raw : o); } catch (e) { /* not data */ } if (raw.length > 100000) return null; b.raw = JSON.parse(raw); delete b.act; }
    }
    return lean(b);
  }
  function track(t, C) {
    t = obj(t); const to = id(t.to), kind = pick(t.kind, KINDS); if (!kind || !(to === '@cam' || C.ids.has(to))) return null;
    const p = obj(t.p), o = { id: id(t.id) || uid('t'), to, kind, on: pick(t.on, ON, 'page'), ref: id(t.ref), delay: num(t.delay, 0, 3600, 0), dur: num(t.dur, 0.01, 3600, 0.6), ease: ease(t.ease), rep: opt(t.rep, 0, 1000), yoyo: bool(t.yoyo), keys: keys(t.keys) };
    o.p = lean({ out: bool(p.out), dir: pick(p.dir, ['l', 'r', 'u', 'd']), dist: opt(p.dist, -9999, 9999), s: opt(p.s, 0, 50), deg: opt(p.deg, -3600, 3600), by: pick(p.by, ['line', 'word', 'char']), gap: opt(p.gap, 0, 10), eff: pick(p.eff, ['fade', 'slide', 'scale']), pts: Array.isArray(p.pts) ? list(p.pts, MAX.pts).map((q) => num(q, -9999, 9999, 0)) : undefined, turn: bool(p.turn), shape: pick(p.shape, SHAPES), c: color(p.c), from: opt(p.from, -1e12, 1e12), val: opt(p.val, -1e12, 1e12), dec: opt(p.dec, 0, 6), pre: str(p.pre, 20), post: str(p.post, 20), amp: opt(p.amp, 0, 1000), axis: pick(p.axis, ['x', 'y']) });
    if (kind === 'keys' && !o.keys) return null; if (kind === 'path' && !(o.p.pts && o.p.pts.length > 3)) return null; if (!Object.keys(o.p).length) delete o.p; return lean(o);
  }
  function page(p, C, pg) {
    p = obj(p); let pid = id(p.id); if (!pid || C.pageIds.has(pid)) pid = uid('p'); C.pageIds.add(pid); C.ids = new Set(); const w = opt(p.w, 60, 4000), h = opt(p.h, 60, 4000); C.w = w || pg.w;
    const o = { id: pid, w, h, name: str(p.name, 120), lay: id(p.lay), dur: opt(p.dur, 0, 3600), auto: p.auto === false ? false : undefined }, bg = obj(p.bg), tr = obj(p.trans);
    o.bg = lean({ c: color(bg.c), c2: color(bg.c2), ang: opt(bg.ang, -360, 360), a: C.ref(bg.a), fit: pick(bg.fit, ['cover', 'contain']), op: opt(bg.op, 0, 1) }); if (!Object.keys(o.bg).length) delete o.bg;
    if (pick(tr.type, TRANS) && tr.type !== 'none') { o.trans = lean({ type: tr.type, dur: num(tr.dur, 0.1, 5, 0.6), dir: pick(tr.dir, ['l', 'r', 'u', 'd']), keys: keys(tr.keys) }); if (tr.type === 'custom' && !o.trans.keys) delete o.trans; }
    o.objs = list(p.objs, MAX.objs).map((x) => object(x, C)).filter(Boolean); o.tracks = list(p.tracks, MAX.tracks).map((t) => track(t, C)).filter(Boolean); o.noHF = bool(p.noHF); return lean(o);
  }
  /** a clean copy of [raw]. assets: the ids that may be referred to (null = any, for a document that is still being made).
   *  Returns { doc, dropped: number of references that lead nowhere, unknown: [object types this version does not know] } */
  function check(raw, assets) {
    raw = obj(raw); const C = { ids: new Set(), pageIds: new Set(), stories: new Set(), unknown: new Set(), dropped: 0, n: 0, w: 420, ref: (a) => { a = id(a); if (!a) return undefined; if (assets && !(a in assets)) { C.dropped++; return undefined; } return a; } };
    const pr = obj(raw.page), th = obj(raw.theme), m = vec(pr.m, 4, 0, 1000), hf = (v) => { v = obj(v); const o = lean({ l: str(v.l, 200), c: str(v.c, 200), r: str(v.r, 200) }); return Object.keys(o).length ? o : undefined; };
    const doc = { page: { w: num(pr.w, 60, 4000, 420), h: num(pr.h, 60, 4000, 595), m: m || [48, 44, 52, 44] }, theme: { bg: color(th.bg) || '#ffffff', ink: color(th.ink) || '#1d1f24', accent: color(th.accent) || '#2a6df4', font: pick(th.font, FONTS, 'sans'), size: num(th.size, 5, 60, 11.5) }, head: hf(raw.head), foot: hf(raw.foot) };
    const st = obj(raw.stories); doc.stories = {}; for (const k of Object.keys(st).slice(0, 200)) if (id(k)) { C.stories.add(k); doc.stories[k] = paras(st[k], C); }
    doc.sources = list(raw.sources, 1000).map((q) => { q = obj(q); return id(q.id) ? lean({ id: q.id, t: str(q.t, 1000), a: q.a ? link(q.a) : '' }) : null; }).filter(Boolean);
    doc.pages = list(raw.pages, MAX.pages).map((p) => page(p, C, doc.page)); if (!doc.pages.length) doc.pages.push({ id: uid('p'), objs: [], tracks: [] });
    for (const p of doc.pages) { p.objs = p.objs || []; p.tracks = p.tracks || []; }
    doc.album = album(raw.album, C); const play = obj(raw.play); doc.play = { auto: play.auto !== false }; if (play.sound === true) doc.play.sound = true;
    return { doc: lean(doc), dropped: C.dropped, unknown: [...C.unknown] };
  }

  // ---- the document in memory: { id, title, author, lang, created, modified, doc, assets: { id: { type, size, sha256, crc, blob, … } } } --------
  const MIGRATE = {};   // from version n to n + 1: (document) => document
  const features = (d) => { const f = new Set(); if (d.doc.album) f.add('album'); for (const p of d.doc.pages) { if (p.tracks.length) f.add('anim'); for (const o of p.objs) if (!['text', 'image', 'shape', 'table'].includes(o.type)) f.add(o.type); } return [...f].sort(); };
  const assetInfo = (a) => lean({ path: a.path, type: a.type, size: a.size, sha256: a.sha256, crc: a.crc, w: a.w, h: a.h, dur: a.dur, anim: a.anim, name: a.name });
  /** every asset id the document points at */
  function used(doc) { const s = new Set(), add = (a) => a && s.add(a), par = (v) => { for (const p of v || []) add(p.a); }; if (doc.album) { add(doc.album.music); for (const q of doc.album.rest || []) { add(q.a); add(q.poster); } } for (const k in doc.stories) par(doc.stories[k]); for (const p of doc.pages) { if (p.bg) add(p.bg.a); for (const o of p.objs) { add(o.a); add(o.poster); add(o.still); par(o.paras); for (const q of o.items || []) add(q.a); } } return s; }

  /** alt: a document kept elsewhere, used in place of a damaged document.json (the media still come from the file) */
  async function open(blob, alt) {
    const dir = await zipRead(blob), get = async (n, max) => { const x = dir.get(n); if (!x) throw fail('damaged', T('This document is damaged: a part of it is missing.', 'Bu belge bozuk: bir bölümü eksik.')); return entryBytes(blob, x, max); };
    const json = (u8) => { try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(u8)); } catch (e) { throw fail('damaged', T('This document is damaged and could not be read.', 'Bu belge bozuk; okunamadı.')); } };
    const man = obj(json(await get('manifest.json', 4 * MB))); if (man.format !== 'pagae') throw fail('damaged', T('This is not a Pagae document.', 'Bu bir Pagae belgesi değil.'));
    if (num(man.minReader, 1, 1e6, 1) > VERSION) throw fail('newer', T('This document was made with a newer Pagae. Update the app to open it.', 'Bu belge daha yeni bir Pagae ile hazırlanmış. Açmak için uygulamayı güncelle.'));
    const bytes = alt ? null : await get('document.json', MAX.json), want = str(obj(man.document).sha256, 80), warn = []; if (bytes && want && subtle() && want !== await sha(bytes)) warn.push('hash');
    let raw = alt || json(bytes); for (let v = num(man.version, 1, 1e6, 1); v < VERSION; v++) if (MIGRATE[v]) raw = MIGRATE[v](raw);
    const assets = {}, lost = [];
    for (const [k, a0] of Object.entries(obj(man.assets)).slice(0, MAX.entries)) {
      const a = obj(a0), type = ALIAS[a.type] || a.type, def = MEDIA[type], path = str(a.path, 200), x = dir.get(path); if (!id(k)) continue;
      if (!def || !x || x.method !== 0 || x.size !== x.csize || x.size > MAX.asset || !/^assets\/(images|videos|audio|models|fonts)\/[\w.-]+$/.test(path)) { lost.push(k); continue; }
      let b = await entryBlob(blob, x, type); const head = new Uint8Array(await b.slice(0, 64).arrayBuffer()); if (!def[2](head)) { lost.push(k); continue; }
      assets[k] = lean({ path, type, size: x.size, sha256: str(a.sha256, 80), crc: x.crc, w: opt(a.w, 0, 1e5), h: opt(a.h, 0, 1e5), dur: opt(a.dur, 0, 1e6), anim: bool(a.anim), name: str(a.name, 200) }); if (type === 'image/svg+xml') { const s0 = x.size < 8 * MB ? await b.text() : '', s = s0 && cleanSvg(s0); if (!s) { delete assets[k]; lost.push(k); continue; } if (s !== s0) { b = new Blob([s], { type }); assets[k].size = b.size; delete assets[k].crc; delete assets[k].sha256; } } assets[k].blob = b;
    }
    const c = check(raw, assets);
    return { id: id(man.id) || uid('d'), title: str(man.title, 200), author: str(man.author, 200), lang: /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(man.lang || '') ? man.lang : '', created: num(man.created, 0, 8.6e15, 0), modified: num(man.modified, 0, 8.6e15, 0), generator: str(man.generator, 80), version: num(man.version, 1, 1e6, 1), doc: c.doc, assets, report: { lost, dropped: c.dropped, unknown: c.unknown, newer: num(man.version, 1, 1e6, 1) > VERSION, warn } };
  }
  /** compares the media with its hashes; returns the ids that do not match (done after opening, in the background) */
  async function verify(d) { const bad = []; if (!subtle()) return bad; for (const k of used(d.doc)) { const a = d.assets[k]; if (a && a.sha256 && a.blob) { let h = ''; try { h = await sha(a.blob); } catch (e) { h = 'unreadable'; } if (h !== a.sha256) bad.push(k); } } return bad; }

  /** o.keep: ids of media that no page uses now but an earlier version does (only for the library's own copy) */
  async function save(d, thumb, o = {}) {
    const c = check(d.doc, d.assets), keep = new Set([...used(c.doc), ...(o.keep || [])]), assets = {}, media = [];
    for (const k of keep) { const a = d.assets[k]; if (!a || !a.blob) continue; const def = MEDIA[a.type]; if (!def) continue; a.path = `assets/${def[0]}/${k}.${def[1]}`; a.size = a.blob.size; if (a.crc === undefined) a.crc = await crcOf(a.blob); if (!a.sha256) a.sha256 = await sha(a.blob); assets[k] = assetInfo(a); media.push({ name: a.path, data: a.blob, crc: a.crc }); }
    // an object this version does not know is written as it came, moved where the reader put it: a newer app reads it in full
    const plain = (k, v) => (v && typeof v === 'object' && v.raw && !TYPES.includes(v.type) ? Object.assign({}, v.raw, { id: v.id, type: v.type, x: v.x, y: v.y, w: v.w, h: v.h }) : v), body = enc.encode(JSON.stringify(c.doc, plain)), man = { format: 'pagae', kind: c.doc.album ? 'album' : undefined, version: VERSION, minReader: 1, id: d.id || uid('d'), title: str(d.title, 200), author: str(d.author, 200), lang: d.lang || '', created: d.created || Date.now(), modified: d.modified || Date.now(), generator: 'Pagae ' + (L.VERSION || ''), features: features({ doc: c.doc }), document: { sha256: await sha(body) }, assets };
    const parts = [{ name: 'mimetype', data: enc.encode(TYPE) }, { name: 'manifest.json', data: enc.encode(JSON.stringify(man)), pack: true }, { name: 'document.json', data: body, pack: true }]; if (thumb) parts.push({ name: 'thumbnails/cover.webp', data: thumb });
    return zipWrite(parts.concat(media));
  }
  /** true when the file says at its very start that it is one of ours; otherwise its directory is asked (a repacked file) */
  async function sniff(blob) {
    const s = new TextDecoder('latin1').decode(await blob.slice(0, 38 + TYPE.length).arrayBuffer()); if (s.slice(0, 2) !== 'PK') return false; if (s.slice(30) === 'mimetype' + TYPE) return true; if (s.slice(30, 38) === 'mimetype') return false;
    try { const dir = await zipRead(blob); if (!dir.has('manifest.json') || !dir.has('document.json')) return false; return /"format"\s*:\s*"pagae"/.test(new TextDecoder().decode(await entryBytes(blob, dir.get('manifest.json'), 4 * MB))); } catch (e) { return false; }
  }
  /** puts a media file into the document; returns its id. An SVG is cleaned first. The same file is kept once. */
  async function addAsset(d, blob, name, more = {}) {
    if (blob.size > MAX.asset) throw fail('big', T('This file is larger than 512 MB. Make it smaller and try again.', 'Bu dosya 512 MB sınırını aşıyor. Küçültüp yeniden dene.'));
    let type = mediaType(new Uint8Array(await blob.slice(0, 64).arrayBuffer()), blob.type, name); if (!type) throw fail('type', T('This kind of file cannot be used in a document. Use PNG, JPEG, WebP, GIF, SVG, MP4, WebM, MP3, M4A, AAC, WAV or GLB.', 'Bu dosya türü belgede kullanılamaz. PNG, JPEG, WebP, GIF, SVG, MP4, WebM, MP3, M4A, AAC, WAV ya da GLB kullan.'));
    if (more.as && MEDIA[more.as] && MEDIA[more.as][2](new Uint8Array(await blob.slice(0, 64).arrayBuffer()))) type = more.as;
    if (type === 'image/svg+xml') { const s = cleanSvg(await blob.text()); if (!s) throw fail('type', T('This SVG picture could not be read.', 'Bu SVG resmi okunamadı.')); blob = new Blob([s], { type }); }
    if (type === 'image/gif') more = Object.assign({ anim: true }, more); else if (type === 'image/webp') { const h = new Uint8Array(await blob.slice(0, 32).arrayBuffer()); if (at(h, 12, 'VP8X') && h[20] & 2) more = Object.assign({ anim: true }, more); }
    const sha256 = await sha(blob); if (sha256) for (const k in d.assets) if (d.assets[k].sha256 === sha256 && d.assets[k].type === type) return k;
    const k = uid('a'); d.assets[k] = Object.assign({ type, size: blob.size, sha256, name: str(name, 200), blob: blob.type === type ? blob : blob.slice(0, blob.size, type) }, lean({ w: more.w, h: more.h, dur: more.dur, anim: more.anim })); return k;
  }
  const create = (title, doc) => ({ id: uid('d'), title: title || '', author: '', lang: (document.documentElement.lang || 'en').slice(0, 5), created: Date.now(), modified: Date.now(), doc: check(doc || {}, null).doc, assets: {}, report: { lost: [], dropped: 0, unknown: [], warn: [] } });

  Object.assign(P, { TYPE, EXT: 'pagae', VERSION, MAX, MEDIA, SHAPES, KINDS, TRANS, EASE, FX, FONTS, TYPES, MASKS, FRAMES, TONES, COVERS, uid, open, save, sniff, verify, check, create, addAsset, used, mediaType, cleanSvg, features, fail, _zip: { zipWrite, zipRead, entryBytes, crcOf, weigh } });
  /** where the program's own files are (a document exported as one web page has them inside) */
  P.file = P.file || ((n) => new URL(n, document.baseURI).href);
  const loaded = {}, js = (f) => (loaded[f] = loaded[f] || new Promise((res, rej) => { const s = document.createElement('script'); s.src = P.file('js/pgd/' + f + '.js'); s.onload = res; s.onerror = () => { delete loaded[f]; rej(new Error('Could not load ' + f)); }; document.head.appendChild(s); }));
  /** the rest of the document code is only loaded when a document is opened */
  P.need = async (...names) => { for (const n of ['layout', 'anim', 'draw', ...names]) await js(n); return P; };
})();
