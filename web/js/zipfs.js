/* Pagae 3.0 - reading ZIP based books (EPUB, CBZ) in place.
 *  - The file is never loaded whole: the directory is read from the end of the Blob, each entry is a slice of it.
 *  - Names are found the way real books need it: other letter case, %-escapes, "\" for "/", a leading "/", a wrapping folder.
 *  - Text is decoded by what the bytes are (BOM, valid UTF-8, declared charset, Turkish code page), not by what a book claims.
 *  - A file cut short in a download is read entry by entry from its start (recovered = true).
 * Old WebViews without raw inflate use JSZip behind the same interface. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {});
  const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', jpe: 'image/jpeg', jfif: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif', svg: 'image/svg+xml', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' };
  const extOf = (n) => ((/\.([a-z0-9]{1,5})$/i.exec(n) || [])[1] || '').toLowerCase();
  const mimeOf = (n) => MIME[extOf(n)] || '';
  const fail = (kind, msg) => Object.assign(new Error(msg), { zip: kind });
  const T = (en, tr) => (L.i18n ? L.i18n.t(en, tr) : en);
  let rawInflate = null;
  const canInflate = () => { if (rawInflate === null) { try { rawInflate = typeof DecompressionStream === 'function' && !!new DecompressionStream('deflate-raw'); } catch (e) { rawInflate = false; } } return rawInflate; };

  // ---- text ------------------------------------------------------------------------------------------------------------
  function decode(u8, hint) {
    const dec = (enc, u) => { try { return new TextDecoder(enc).decode(u || u8); } catch (e) { return null; } };
    if (u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) return dec('utf-8');
    if (u8[0] === 0xFF && u8[1] === 0xFE) return dec('utf-16le');
    if (u8[0] === 0xFE && u8[1] === 0xFF) return dec('utf-16be');
    if (u8.length > 3 && u8[0] && !u8[1] && u8[2] && !u8[3]) return dec('utf-16le');
    if (u8.length > 3 && !u8[0] && u8[1] && !u8[2] && u8[3]) return dec('utf-16be');
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { /* not UTF-8 */ }
    const top = dec('latin1', u8.subarray(0, 1024)) || '', said = ((/encoding\s*=\s*["']([\w-]+)/i.exec(top) || /charset\s*=\s*["']?([\w-]+)/i.exec(top) || [])[1] || '').toLowerCase();
    if (said && !/^utf/.test(said)) { const s = dec(said === 'iso-8859-9' ? 'windows-1254' : said); if (s !== null) return s; }
    let bad = 0; const loose = dec('utf-8'); for (let i = 0; i < loose.length && bad < 1e6; i++) if (loose.charCodeAt(i) === 0xFFFD) bad++;
    if (bad * 200 < loose.length) return loose;   // UTF-8 with a few broken bytes
    return dec(hint === 'tr' || !hint ? 'windows-1254' : 'windows-1252');
  }

  // ---- names -----------------------------------------------------------------------------------------------------------
  const unesc = (p) => { try { return decodeURIComponent(p); } catch (e) { return p; } };
  const key = (p) => unesc(p).replace(/\\/g, '/').replace(/^\/+|^\.\//, '').normalize('NFC').toLowerCase();

  class Zip {
    constructor(entries, read) { this.entries = entries; this.read = read; this.names = [...entries.keys()]; this.recovered = false; this._k = null; this._b = null; }
    /** the stored name of [path], or null */
    find(path) {
      if (!path) return null; if (this.entries.has(path)) return path;
      if (!this._k) { this._k = new Map(); this._b = new Map(); for (const n of this.names) { const k = key(n), b = k.slice(k.lastIndexOf('/') + 1); if (!this._k.has(k)) this._k.set(k, n); (this._b.get(b) || this._b.set(b, []).get(b)).push([k, n]); } }
      const k = key(path), hit = this._k.get(k); if (hit) return hit;
      const same = this._b.get(k.slice(k.lastIndexOf('/') + 1)) || []; if (same.length === 1) return same[0][1];
      const tail = same.filter(([x]) => x.endsWith('/' + k) || k.endsWith('/' + x)); return tail.length === 1 ? tail[0][1] : null;
    }
    has(path) { return !!this.find(path); }
    async bytes(path) { const n = this.find(path); if (!n) throw fail('missing', 'Not in the file: ' + path); return this.read(this.entries.get(n), 0); }
    /** at least the first [n] bytes when the entry has them (picture headers) */
    async head(path, n) { const f = this.find(path); if (!f) throw fail('missing', 'Not in the file: ' + path); return this.read(this.entries.get(f), n); }
    async blob(path, type) { const n = this.find(path); return new Blob([await this.bytes(path)], { type: type || mimeOf(n || '') }); }
    async text(path, hint) { return decode(await this.bytes(path), hint); }
  }

  const MOST = 128 * 1048576;   // one part of a book never unpacks to more: a file made to fill the memory ends here (3.1)
  async function inflate(blob, limit) {
    const rd = blob.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; if (limit && n >= limit) { rd.cancel().catch(() => {}); break; } if (n > MOST) { rd.cancel().catch(() => {}); throw fail('damaged', T('A part of this file is too large to open safely.', 'Bu dosyanın bir bölümü güvenle açılamayacak kadar büyük.')); } }
    const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
  }
  function reader(blob) {
    return async (e, limit) => {
      if (e.enc) throw fail('locked', T('This file is protected with a password.', 'Bu dosya parolayla korunuyor.'));
      if (e.data == null) { const h = new DataView(await blob.slice(e.off, e.off + 30).arrayBuffer()); if (h.byteLength < 30 || h.getUint32(0, true) !== 0x04034b50) throw fail('damaged', 'Damaged entry'); e.data = e.off + 30 + h.getUint16(26, true) + h.getUint16(28, true); }
      if (e.method === 0) return new Uint8Array(await blob.slice(e.data, e.data + (limit ? Math.min(limit, e.csize) : e.csize)).arrayBuffer());
      if (e.method === 8) return inflate(blob.slice(e.data, e.data + e.csize), limit);
      throw fail('method', 'Unsupported compression');
    };
  }
  const nameOf = (u8, utf8) => { if (utf8) return new TextDecoder().decode(u8); try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { return new TextDecoder('windows-1254').decode(u8); } };
  const junk = (n) => !n || n.endsWith('/') || /(^|\/)(__MACOSX\/|\._|\.DS_Store|Thumbs\.db)/i.test(n);

  async function fromDirectory(blob) {
    if (blob.size < 22) return null; const at0 = Math.max(0, blob.size - 65557), tail = new DataView(await blob.slice(at0).arrayBuffer());
    let e = -1; for (let i = tail.byteLength - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { e = i; break; } if (e < 0) return null;
    const n = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true); let at = tail.getUint32(e + 16, true);
    if (n === 0xFFFF || at === 0xFFFFFFFF) return 'zip64'; const shift = at0 + e - size - at; if (shift > 0) at += shift; else if (shift < 0) return null;   // bytes put in front of the archive
    const d = new DataView(await blob.slice(at, at + size).arrayBuffer()), out = new Map(); let p = 0;
    for (let k = 0; k < n && p + 46 <= d.byteLength; k++) {
      if (d.getUint32(p, true) !== 0x02014b50) return null; const flags = d.getUint16(p + 8, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), csize = d.getUint32(p + 20, true), size2 = d.getUint32(p + 24, true), off = d.getUint32(p + 42, true);
      if (csize === 0xFFFFFFFF || off === 0xFFFFFFFF) return 'zip64';
      const name = nameOf(new Uint8Array(d.buffer, d.byteOffset + p + 46, nl), !!(flags & 0x800)).replace(/\\/g, '/'); if (!junk(name)) out.set(name, { off: off + Math.max(0, shift), csize, size: size2, method: d.getUint16(p + 10, true), enc: !!(flags & 1) }); p += 46 + nl + xl + cl;
    }
    return out;
  }
  /** no directory (a download that stopped early): walk the local headers from the start and keep every complete entry */
  async function fromStart(blob) {
    const out = new Map(); let p = 0;
    while (p + 30 <= blob.size) {
      const h = new DataView(await blob.slice(p, p + 30).arrayBuffer()); if (h.getUint32(0, true) !== 0x04034b50) break;
      const flags = h.getUint16(6, true), csize = h.getUint32(18, true), nl = h.getUint16(26, true), xl = h.getUint16(28, true), data = p + 30 + nl + xl;
      if (flags & 8 || data + csize > blob.size) break;   // size unknown, or the entry was cut
      const name = nameOf(new Uint8Array(await blob.slice(p + 30, p + 30 + nl).arrayBuffer()), !!(flags & 0x800)).replace(/\\/g, '/');
      if (!junk(name)) out.set(name, { off: p, data, csize, size: h.getUint32(22, true), method: h.getUint16(8, true), enc: !!(flags & 1) }); p = data + csize;
    }
    return out;
  }
  async function viaJSZip(blob) {
    const z = await (await L.zip()).loadAsync(blob), m = new Map(); for (const n of Object.keys(z.files)) if (!z.files[n].dir && !junk(n)) m.set(n.replace(/\\/g, '/'), { f: z.files[n] });
    return new Zip(m, async (e, limit) => { const u = await e.f.async('uint8array'); return limit ? u.subarray(0, limit) : u; });
  }
  async function open(blob) {
    let dir = await fromDirectory(blob).catch(() => null), recovered = false;
    if (dir === 'zip64') return viaJSZip(blob);
    if (!dir || !dir.size) { dir = await fromStart(blob); recovered = true; }
    if (!dir.size) throw fail('damaged', T('This file is damaged or was not downloaded completely. Download it again and add it once more.', 'Bu dosya bozuk ya da tam indirilmemiş. Yeniden indirip bir daha ekle.'));
    if (!canInflate() && [...dir.values()].some((e) => e.method === 8)) return viaJSZip(blob);
    const z = new Zip(dir, reader(blob)); z.recovered = recovered; return z;
  }
  L.zipfs = { open, decode, mimeOf, extOf };
})();
