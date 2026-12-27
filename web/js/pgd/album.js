/* Pagae 4.3 - photo albums, the part without a screen: what a photo tells about itself (date, place, sharpness, likeness), which photos to take,
 * how they lie on a page, and the fifteen designs. An album is an ordinary .pagae document with doc.album; everything made here stays editable.
 * Nothing here changes a photo file. All looking at photos happens on the phone. */
(() => {
  'use strict';
  const L = window.Lumen, P = L.pgd, X = P.text, T = (en, tr) => L.i18n.t(en, tr), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lang = () => document.documentElement.lang || 'en', cv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const bytes = async (b, a = 0, z = b.size) => new Uint8Array(await b.slice(a, z).arrayBuffer()), tag = (u, o, n) => String.fromCharCode(...u.subarray(o, o + n));

  // ---- what the file says: size, turn, date, place -----------------------------------------------------------------------------------------------
  function tiff(u, s, end) {   // the EXIF block that starts at s
    const v = new DataView(u.buffer, u.byteOffset, u.byteLength), le = tag(u, s, 2) === 'II', u16 = (o) => v.getUint16(o, le), u32 = (o) => v.getUint32(o, le), out = {}, SZ = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8]; if (!le && tag(u, s, 2) !== 'MM') return out;
    const dir = (o, f) => { o += s; if (o < s || o + 2 > end) return; const n = Math.min(200, u16(o)); for (let i = 0; i < n; i++) { const e = o + 2 + i * 12; if (e + 12 > end) return; const ty = u16(e + 2), c = u32(e + 4), len = (SZ[ty] || 1) * c, at = len <= 4 ? e + 8 : s + u32(e + 8); if (at < s || at + len > end) continue; f(u16(e), ty, c, at); } };
    const str = (at, c) => tag(u, at, Math.min(c, 40)).replace(/\0.*$/, ''), rat = (at) => u32(at) / (u32(at + 4) || 1), wall = (t) => { const m = /^(\d{4}):(\d\d):(\d\d)[ T](\d\d):(\d\d):(\d\d)/.exec(t || ''); if (!m || +m[1] < 1900 || !+m[2]) return 0; return Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]); }; let sub = 0, gps = 0, made = '';
    try {
      dir(u32(s + 4), (t, ty, c, at) => { if (t === 0x112) out.turn = u16(at); else if (t === 0x8769) sub = u32(at); else if (t === 0x8825) gps = u32(at); });
      if (sub) dir(sub, (t, ty, c, at) => { if (t === 0x9003) made = str(at, c) || made; else if (t === 0x9004 && !made) made = str(at, c); }); if (made) out.when = wall(made);
      if (gps) { const g = {}; dir(gps, (t, ty, c, at) => { if (t === 1 || t === 3) g[t] = str(at, 2); else if ((t === 2 || t === 4) && ty === 5 && c === 3) g[t] = rat(at) + rat(at + 8) / 60 + rat(at + 16) / 3600; }); const la = g[1] === 'S' ? -g[2] : g[2], lo = g[3] === 'W' ? -g[4] : g[4]; if (isFinite(la) && isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180 && (la || lo)) out.geo = [Math.round(la * 1e5) / 1e5, Math.round(lo * 1e5) / 1e5]; }
    } catch (e) { /* a damaged block: what was read counts */ } return out;
  }
  /** { type, w, h, turn, when, geo, parts } of a photo file. when is the camera's own clock, kept as if it were UTC; 0 = the file does not say. */
  async function exif(blob) {
    const u = await bytes(blob, 0, Math.min(blob.size, 786432)), v = new DataView(u.buffer), o = { type: '', w: 0, h: 0, turn: 1, when: 0, geo: null, parts: [] };
    if (u[0] === 0xff && u[1] === 0xd8) {
      o.type = 'jpeg'; let i = 2; while (i + 4 <= u.length) { if (u[i] !== 0xff) break; const m = u[i + 1]; if (m === 0xff) { i++; continue; } if (m === 0xda) { o.scan = i; break; } if (m === 0xd9 || (m >= 0xd0 && m <= 0xd8)) { i += 2; continue; } const n = v.getUint16(i + 2) + 2, id = tag(u, i + 4, Math.min(12, u.length - i - 4)); o.parts.push([i, n, m, id]); if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) { o.h = v.getUint16(i + 5); o.w = v.getUint16(i + 7); } else if (m === 0xe1 && id.startsWith('Exif')) Object.assign(o, tiff(u, i + 10, Math.min(u.length, i + n))); i += n; }
    } else if (u[0] === 0x89 && tag(u, 1, 3) === 'PNG') { o.type = 'png'; o.w = v.getUint32(16); o.h = v.getUint32(20); let i = 8; while (i + 12 <= u.length) { const n = v.getUint32(i), t = tag(u, i + 4, 4); if (t === 'eXIf') Object.assign(o, tiff(u, i + 8, Math.min(u.length, i + 8 + n))); if (t === 'IDAT') break; i += n + 12; } }
    else if (tag(u, 0, 4) === 'RIFF' && tag(u, 8, 4) === 'WEBP') { o.type = 'webp'; const t = tag(u, 12, 4); if (t === 'VP8X') { o.w = 1 + (u[24] | u[25] << 8 | u[26] << 16); o.h = 1 + (u[27] | u[28] << 8 | u[29] << 16); } else if (t === 'VP8 ') { o.w = v.getUint16(26, true) & 0x3fff; o.h = v.getUint16(28, true) & 0x3fff; } else if (t === 'VP8L') { const b = v.getUint32(21, true); o.w = (b & 0x3fff) + 1; o.h = ((b >> 14) & 0x3fff) + 1; } }
    if (o.turn > 4) [o.w, o.h] = [o.h, o.w]; if (!(o.turn >= 1 && o.turn <= 8)) o.turn = 1; return o;
  }
  /** a camera's file name with a day and a time in it (IMG_20260512_143005) is as good as the camera's clock; a day alone is not */
  const nameTime = (n) => { const m = /(?:^|[^\d])(20\d\d)[-_.]?([01]\d)[-_.]?([0-3]\d)[-_ .T]+([0-2]\d)[-_.h]?([0-5]\d)[-_.m]?([0-5]\d)/.exec(n || ''); if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31 || +m[4] > 23) return 0; return Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]); };

  /** the same picture without what the camera wrote beside it: place, date, device, the maker's notes and small copies. The pixels are not touched. */
  async function clean(blob) {
    const o = await exif(blob);
    if (o.type === 'jpeg' && o.scan) {
      const out = [blob.slice(0, 2)]; if (o.turn > 1) out.push(new Uint8Array([0xff, 0xe1, 0, 34, 69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, o.turn, 0, 0, 0, 0, 0, 0]));
      for (const [i, n, m, id] of o.parts) { if (m === 0xe1 || m === 0xed || m === 0xfe || (m >= 0xe3 && m <= 0xec) || m === 0xef || (m === 0xe2 && !id.startsWith('ICC_PROFILE'))) continue; out.push(blob.slice(i, i + n)); }
      // behind the end of the picture a phone may keep a film or a second picture, with their own place and date
      const u = await bytes(blob, o.scan); let i = 0, end = u.length; const v = new DataView(u.buffer); while (i + 1 < u.length) { if (u[i] !== 0xff) { i++; continue; } const m = u[i + 1]; if (m === 0 || m === 0xff || (m >= 0xd0 && m <= 0xd7)) { i += m === 0xff ? 1 : 2; continue; } if (m === 0xd9) { end = i + 2; break; } if (i + 4 > u.length) break; i += 2 + v.getUint16(i + 2); }
      out.push(blob.slice(o.scan, o.scan + end)); return new Blob(out, { type: 'image/jpeg' });
    }
    if (o.type === 'png') { const out = [blob.slice(0, 8)]; let i = 8; while (i + 12 <= blob.size) { const h = await bytes(blob, i, i + 8), n = new DataView(h.buffer).getUint32(0), t = tag(h, 4, 4); if (!/^(eXIf|tEXt|iTXt|zTXt|tIME)$/.test(t)) out.push(blob.slice(i, i + n + 12)); i += n + 12; if (t === 'IEND') break; } return new Blob(out, { type: 'image/png' }); }
    if (o.type === 'webp') { const out = []; let i = 12, size = 4; while (i + 8 <= blob.size) { const h = await bytes(blob, i, i + 9), t = tag(h, 0, 4), n = new DataView(h.buffer).getUint32(4, true), m = 8 + n + (n & 1); if (t === 'VP8X') { const x = await bytes(blob, i, i + m); x[8] &= ~0x0c; out.push(x); size += m; } else if (t !== 'EXIF' && t !== 'XMP ') { out.push(blob.slice(i, i + m)); size += m; } i += m; } const r = new Uint8Array(12); r.set([82, 73, 70, 70]); new DataView(r.buffer).setUint32(4, size, true); r.set([87, 69, 66, 80], 8); return new Blob([r, ...out], { type: 'image/webp' }); }
    return blob;
  }
  /** a film without its place: the box that holds the camera's notes is emptied, nothing moves */
  async function cleanFilm(blob) {
    const out = []; let i = 0, done = 0; const zero = async (a, z, top) => { const u = await bytes(blob, a, z), v = new DataView(u.buffer); const walk = (s, e) => { while (s + 8 <= e) { const n = v.getUint32(s), t = tag(u, s + 4, 4); if (n < 8 || s + n > e) return; if (t === 'udta' || (t === 'meta' && s > top)) { u.fill(0, s + 8, s + n); u.set([102, 114, 101, 101], s + 4); } else if (t === 'trak') walk(s + 8, s + n); s += n; } }; walk(8, u.length); return u; };
    while (i + 8 <= blob.size) { const h = await bytes(blob, i, Math.min(blob.size, i + 16)), v = new DataView(h.buffer); let n = v.getUint32(0); const t = tag(h, 4, 4); if (n === 1 && h.length === 16) n = Number(v.getBigUint64(8)); if (n === 0) n = blob.size - i; if (n < 8) break; if (t === 'moov' && n < 64e6) { out.push(blob.slice(done, i), await zero(i, i + n, 0)); done = i + n; } i += n; }
    out.push(blob.slice(done)); return new Blob(out, { type: blob.type });
  }

  // ---- what the picture shows --------------------------------------------------------------------------------------------------------------------
  /** looks at one photo: { w, h, ar, when, geo, sharp, light, q, hash, hue, foc, col, thumb, flags }. Throws when the file is no picture this phone can read. */
  async function look(blob, name = '') {
    const x = await exif(blob), big = Math.max(x.w, x.h), opt = big > 700 ? (x.w >= x.h ? { resizeWidth: 640, resizeQuality: 'medium' } : { resizeHeight: 640, resizeQuality: 'medium' }) : undefined, b = opt ? await createImageBitmap(blob, opt) : await createImageBitmap(blob);
    if (!x.w) { x.w = b.width; x.h = b.height; } const k = Math.min(1, 512 / Math.max(b.width, b.height)), w = Math.max(8, Math.round(b.width * k)), h = Math.max(8, Math.round(b.height * k)), c = cv(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, w, h);
    const t = cv(360 * Math.min(1, w / h), 360 * Math.min(1, h / w)), tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(b, 0, 0, t.width, t.height); if (b.close) b.close(); const thumb = await new Promise((r) => t.toBlob(r, 'image/jpeg', 0.8));
    return Object.assign({ name, w: x.w, h: x.h, ar: x.w / x.h, when: x.when || nameTime(name), geo: x.geo, thumb }, weighUp(g.getImageData(0, 0, w, h).data, w, h, Math.max(x.w, x.h)));
  }
  function weighUp(d, w, h, side) {
    const n = w * h, Y = new Float32Array(n), skin = new Uint8Array(n); let sum = 0, sq = 0, dark = 0, bright = 0, r = 0, gr = 0, bl = 0; const bins = new Float32Array(12), cr = new Float32Array(36);
    for (let i = 0, j = 0; i < n; i++, j += 4) { const R = d[j], G = d[j + 1], B = d[j + 2], y = 0.299 * R + 0.587 * G + 0.114 * B, mx = Math.max(R, G, B), mn = Math.min(R, G, B), s = mx - mn; Y[i] = y; sum += y; sq += y * y; if (y < 16) dark++; if (y > 246) bright++; r += R; gr += G; bl += B; if (R > 95 && G > 40 && B > 20 && s > 15 && R - G > 12 && R > B && y < 235) skin[i] = 1; if (s > 38 && y > 40 && y < 225) { const u = (mx === R ? ((G - B) / s + 6) % 6 : mx === G ? (B - R) / s + 2 : (R - G) / s + 4) * 2 | 0; bins[u] += s; cr[u * 3] += R * s; cr[u * 3 + 1] += G * s; cr[u * 3 + 2] += B * s; } }
    const mean = sum / n, dev = Math.sqrt(Math.max(0, sq / n - mean * mean)), GX = 12, GY = 12, lap = new Float64Array(GX * GY), l2 = new Float64Array(GX * GY), cnt = new Uint32Array(GX * GY), sk = new Float64Array(GX * GY);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, e = 4 * Y[i] - Y[i - 1] - Y[i + 1] - Y[i - w] - Y[i + w], c = Math.floor(y / h * GY) * GX + Math.floor(x / w * GX); lap[c] += e; l2[c] += e * e; cnt[c]++; sk[c] += skin[i]; }
    // sharp somewhere is sharp: a portrait before a soft background is not a blurred photo
    const vars = Array.from(lap, (v, c) => (cnt[c] ? l2[c] / cnt[c] - (v / cnt[c]) ** 2 : 0)), order = vars.slice().sort((a, b) => b - a), top = (order[4] + order[8] + order[14]) / 3, sharp = clamp(Math.log2(1 + top / Math.max(60, dev * dev * 0.06)) / 6);
    let fx = 0, fy = 0, fw = 0; const vm = order[0] || 1; for (let c = 0; c < GX * GY; c++) { const x = (c % GX + 0.5) / GX, y = (Math.floor(c / GX) + 0.5) / GY, m = Math.exp(-((x - 0.5) ** 2 + (y - 0.45) ** 2) * 3.2), q = (Math.sqrt(vars[c] / vm) * 0.6 + (cnt[c] ? sk[c] / cnt[c] : 0) * 1.4) * m; const z = q * q; fx += x * z; fy += y * z; fw += z; }
    const dh = []; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const av = (cx) => { let s = 0, m = 0; for (let yy = Math.floor(y * h / 8); yy < Math.floor((y + 1) * h / 8); yy += 2) for (let xx = Math.floor(cx * w / 9); xx < Math.floor((cx + 1) * w / 9); xx += 2) { s += Y[yy * w + xx]; m++; } return m ? s / m : 0; }; dh.push(av(x) < av(x + 1) ? 1 : 0); }
    let hue = 0; for (let i = 1; i < 12; i++) if (bins[i] > bins[hue]) hue = i; const hex = (...v) => '#' + v.map((q) => clamp(Math.round(q), 0, 255).toString(16).padStart(2, '0')).join(''), col = bins[hue] > n * 0.6 ? hex(cr[hue * 3] / bins[hue], cr[hue * 3 + 1] / bins[hue], cr[hue * 3 + 2] / bins[hue]) : '', light = mean / 255;
    const flags = []; if (sharp < 0.045 && dev > 9) flags.push('blur'); if (light < 0.11 && dark > n * 0.5) flags.push('dark'); if (light > 0.93 || bright > n * 0.62) flags.push('bright'); if (side < 640) flags.push('small');
    const q = clamp(0.5 * sharp + 0.28 * clamp(dev / 60) + 0.22 * (1 - Math.abs(light - 0.48) * 1.7) - (flags.includes('small') ? 0.2 : 0)); return { sharp, light, q, hash: dh.join(''), col, avg: hex(r / n, gr / n, bl / n), foc: fw ? [clamp(fx / fw, 0.2, 0.8), clamp(fy / fw, 0.22, 0.75)].map((v) => Math.round(v * 1000) / 1000) : undefined, flags };
  }
  const apart = (a, b) => { let n = 0; for (let i = 0; i < 64; i++) if (a[i] !== b[i]) n++; return n; }, far = (a, b) => { let n = 0; for (const i of [1, 3, 5]) n += Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)); return n; };
  /** photos of the same moment: sets .set (number of the group) and .best (true for the one to take) */
  function group(ph) {
    const heads = []; for (const p of ph) { if (!p.hash) continue; const h = heads.find((q) => { const d = apart(p.hash, q.hash), near = p.when && q.when && Math.abs(p.when - q.when) < 90000, alike = Math.abs(Math.log(p.ar / q.ar)) < 0.15; return alike && ((d <= 5 && far(p.avg, q.avg) < 40) || (near && d <= 13 && far(p.avg, q.avg) < 70)); }); if (h) h.all.push(p); else heads.push({ hash: p.hash, when: p.when, ar: p.ar, avg: p.avg, all: [p] }); }
    let n = 0; for (const h of heads) { const best = h.all.reduce((a, b) => (b.q > a.q + 0.02 ? b : a)); if (h.all.length > 1) n++; for (const p of h.all) { p.set = h.all.length > 1 ? n : 0; p.best = p === best; } } return n;
  }
  const WHY = { same: () => T('Very like another photo that is sharper', 'Daha net bir fotoğrafa çok benziyor'), blur: () => T('Looks blurred', 'Bulanık görünüyor'), dark: () => T('Very dark', 'Çok karanlık'), bright: () => T('Overexposed', 'Aşırı parlak'), small: () => T('Low resolution', 'Düşük çözünürlük'), many: () => T('Left out to keep the album short', 'Albüm kısa kalsın diye ayrıldı') };
  /** which photos to take. Nothing is thrown away: what stays out is listed with the reason, and can be added again. */
  function choose(ph, max = 0) {
    group(ph); const out = []; let use = ph.filter((p) => { if (p.keep) return true; if (p.skip) { out.push([p, 'you']); return false; } if (p.set && !p.best) { out.push([p, 'same']); return false; } return true; }); const bad = use.filter((p) => !p.keep && (p.flags || []).some((f) => f !== 'small'));
    if (use.length - bad.length >= Math.max(4, ph.length * 0.4)) { for (const p of bad) out.push([p, p.flags.find((f) => f !== 'small')]); use = use.filter((p) => !bad.includes(p)); }
    if (max && use.length > max) { const days = chapters(use), left = new Set(); let over = use.length - max; while (over > 0) { const d = days.map((x) => x.items.filter((p) => !left.has(p) && !p.keep)).sort((a, b) => b.length - a.length)[0]; if (!d || !d.length) break; const w = d.reduce((a, b) => (b.q < a.q ? b : a)); left.add(w); out.push([w, 'many']); over--; } use = use.filter((p) => !left.has(p)); }
    return { use, out: out.map(([p, w]) => ({ p, w, why: WHY[w] ? WHY[w]() : T('You left it out', 'Sen çıkardın') })) };
  }
  const byTime = (ph) => ph.map((p, i) => [p, i]).sort((a, b) => (a[0].when && b[0].when ? a[0].when - b[0].when : 0) || a[1] - b[1]).map((x) => x[0]);
  const fmt = (t, o) => { try { return new Date(t).toLocaleDateString(lang(), Object.assign({ timeZone: 'UTC' }, o)); } catch (e) { return new Date(t).toISOString().slice(0, 10); } };
  const dayText = (t) => fmt(t, { day: 'numeric', month: 'long', year: 'numeric' });
  function span(a, b) { if (!a) return ''; if (!b || dayText(a) === dayText(b)) return dayText(a); try { return new Intl.DateTimeFormat(lang(), { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).formatRange(new Date(a), new Date(b)); } catch (e) { return dayText(a) + ' – ' + dayText(b); } }
  /** photos in parts, by day (a night belongs to the evening before) or, over a longer time, by month or year. Photos without a date stay together; no date is made up. */
  function chapters(ph, trip) {
    const dated = byTime(ph.filter((p) => p.when)), rest = ph.filter((p) => !p.when), night = 4 * 36e5; if (!dated.length) return [{ t: '', items: rest, from: 0, to: 0 }];
    const cut = (f) => { const m = new Map(); for (const p of dated) { const k = f(p.when - night); if (!m.has(k)) m.set(k, []); m.get(k).push(p); } return [...m.values()]; }; let kind = 'day', parts = cut((t) => Math.floor(t / 864e5)); if (parts.length > 14) { kind = 'month'; parts = cut((t) => new Date(t).toISOString().slice(0, 7)); } if (parts.length > 24) { kind = 'year'; parts = cut((t) => new Date(t).getUTCFullYear()); }
    const N = parts.length, out = parts.map((items, i) => { const from = items[0].when, to = items[items.length - 1].when, d = kind === 'day' ? fmt(from - night, { day: 'numeric', month: 'long' }) : kind === 'month' ? fmt(from, { month: 'long', year: 'numeric' }) : fmt(from, { year: 'numeric' }); return { t: kind === 'day' && trip && N > 2 ? (i === 0 ? T('First day', 'İlk gün') : i === N - 1 ? T('Last day', 'Son gün') : T('Day {0}', '{0}. gün').replace('{0}', i + 1)) : d, d: kind === 'day' && trip && N > 2 ? d : '', items, from, to, kind }; });
    if (rest.length) out.push({ t: T('Without a date', 'Tarihi bilinmeyenler'), items: rest, from: 0, to: 0, undated: true }); return out;
  }

  // ---- how photos share a space ---------------------------------------------------------------------------------------------------------------------
  /** all ways to cut a rectangle once and again so that the photos keep their order; the best ones lose the least of every photo */
  function trees(ar) {
    const n = ar.length, memo = new Map(), get = (i, j) => { const k = i * 32 + j; if (memo.has(k)) return memo.get(k); let out = []; if (j - i === 1) out = [{ a: ar[i], i }]; else { const seen = new Set(); for (let m = i + 1; m < j; m++) for (const l of get(i, m)) for (const r of get(m, j)) for (const h of [1, 0]) { if (l.h === h && l.l) continue; const a = h ? l.a + r.a : 1 / (1 / l.a + 1 / r.a), key = h + ':' + a.toFixed(3) + ':' + m; if (seen.has(key)) continue; seen.add(key); out.push({ a, h, l, r }); } if (out.length > 160) { const s = Math.ceil(out.length / 160); out = out.filter((_, q) => q % s === 0); } } memo.set(k, out); return out; }; return get(0, n);
  }
  function lay(t, x, y, w, h, gap, out) { if (t.i !== undefined) { out[t.i] = [x, y, w, h]; return out; } if (t.h) { const a = (w - gap) * t.l.a / (t.l.a + t.r.a); lay(t.l, x, y, a, h, gap, out); lay(t.r, x + a + gap, y, w - gap - a, h, gap, out); } else { const a = (h - gap) * (1 / t.l.a) / (1 / t.l.a + 1 / t.r.a); lay(t.l, x, y, w, a, gap, out); lay(t.r, x, y + a + gap, w, h - gap - a, gap, out); } return out; }
  /** the [want] best arrangements of photos with the shapes [ar] in a box, as lists of [x, y, w, h]; hero = the photo that should be the largest */
  function arrange(ar, x, y, w, h, gap = 6, hero = -1, want = 1) {
    const n = ar.length; if (!n) return []; if (n > 9) { const cols = Math.ceil(Math.sqrt(n * w / h)), rows = Math.ceil(n / cols), out = []; for (let i = 0; i < n; i++) { const r = Math.floor(i / cols), c = r === rows - 1 ? n - cols * (rows - 1) : cols, cw = (w - gap * (c - 1)) / c, ch = (h - gap * (rows - 1)) / rows; out.push([x + (i - r * cols) * (cw + gap), y + r * (ch + gap), cw, ch]); } return [out]; }
    const box = w / h, all = trees(ar.map((a) => clamp(a, 0.42, 2.6))).map((t) => { const b = lay(t, x, y, w, h, gap, []), area = b.map((q) => q[2] * q[3]), sum = w * h; let s = 0; b.forEach((q, i) => { s += Math.abs(Math.log(q[2] / q[3] / ar[i])) * 1.4 / n; const slim = Math.min(q[2], q[3]) / Math.min(w, h); if (slim < 0.2) s += (0.2 - slim) * 6; }); s += Math.max(0, 0.45 / n - Math.min(...area) / sum) * 3; if (hero >= 0) s += (Math.max(...area) - area[hero]) / sum * 2.2; return { s: s + Math.abs(Math.log(t.a / box)) * 0.1, b }; }).sort((a, b) => a.s - b.s);
    const out = []; for (const c of all) { if (!out.some((o) => o.every((q, i) => Math.abs(q[0] - c.b[i][0]) + Math.abs(q[1] - c.b[i][1]) + Math.abs(q[2] - c.b[i][2]) < w * 0.12))) out.push(c.b); if (out.length >= want) break; } return out;
  }

  P.album = { exif, nameTime, clean, cleanFilm, look, group, choose, chapters, byTime, span, dayText, fmt, arrange, WHY, clamp };
})();
