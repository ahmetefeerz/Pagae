/* Pagae 4.3 - QR codes for links: byte mode, error correction M, versions 1 to 10 (up to 213 bytes). Written from ISO/IEC 18004; no library.
 *   P.qr.matrix(text) -> rows of booleans          P.qr.canvas(text, size) -> a canvas with its quiet border */
(() => {
  'use strict';
  const P = window.Lumen.pgd, EC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BL = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5], ALL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346], AL = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256); for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x << 1 ^ (x & 128 ? 0x11d : 0); } const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
  /** Reed-Solomon remainder of [data] with n check bytes */
  function check(data, n) { let g = [1]; for (let i = 0; i < n; i++) { const h = new Array(g.length + 1).fill(0); g.forEach((c, j) => { h[j] ^= c; h[j + 1] ^= mul(c, EXP[i]); }); g = h; } const r = new Array(n).fill(0); for (const b of data) { const f = b ^ r.shift(); r.push(0); if (f) for (let j = 0; j < n; j++) r[j] ^= mul(g[j + 1], f); } return r; }
  function words(bytes, v) {
    const cap = ALL[v - 1] - EC[v - 1] * BL[v - 1], bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push(x >> i & 1); }; put(4, 4); put(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) put(b, 8); put(0, Math.min(4, cap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    const d = []; for (let i = 0; i < bits.length; i += 8) d.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let p = 0; d.length < cap; p ^= 1) d.push(p ? 0x11 : 0xec);
    const n = BL[v - 1], short = Math.floor(cap / n), long = cap % n, blocks = []; for (let i = 0, k = 0; i < n; i++) { const l = short + (i >= n - long ? 1 : 0), b = d.slice(k, k + l); k += l; blocks.push([b, check(b, EC[v - 1])]); }
    const out = []; for (let i = 0; i <= short; i++) for (const [b] of blocks) if (i < b.length) out.push(b[i]); for (let i = 0; i < EC[v - 1]; i++) for (const [, e] of blocks) out.push(e[i]); return out;
  }
  const MASK = [(r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => r * c % 2 + r * c % 3 === 0, (r, c) => (r * c % 2 + r * c % 3) % 2 === 0, (r, c) => ((r + c) % 2 + r * c % 3) % 2 === 0];
  const bch = (x, poly, n) => { let r = x << n; const top = 31 - Math.clz32(poly); for (let i = 31 - Math.clz32(r || 1); i >= top; i = 31 - Math.clz32(r || 1)) r ^= poly << (i - top); return x << n | r; };
  function matrix(text) {
    const bytes = new TextEncoder().encode(text); let v = 1; while (v <= 10 && bytes.length + (v < 10 ? 2 : 3) > ALL[v - 1] - EC[v - 1] * BL[v - 1]) v++; if (v > 10) throw new Error('too long for a QR code');
    const n = 17 + 4 * v, m = Array.from({ length: n }, () => new Array(n).fill(false)), fix = Array.from({ length: n }, () => new Array(n).fill(false)), set = (r, c, x) => { if (r >= 0 && c >= 0 && r < n && c < n) { m[r][c] = !!x; fix[r][c] = true; } };
    for (const [r0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]]) for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) { const d = Math.max(Math.abs(r - 3), Math.abs(c - 3)); set(r0 + r, c0 + c, d !== 2 && d < 4); }
    for (const r of AL[v - 1]) for (const c of AL[v - 1]) { if ((r === 6 && (c === 6 || c === n - 7)) || (c === 6 && r === n - 7)) continue; for (let a = -2; a < 3; a++) for (let b = -2; b < 3; b++) set(r + a, c + b, Math.max(Math.abs(a), Math.abs(b)) !== 1); }
    for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    const format = (k) => { const f = bch(k, 0x537, 10) ^ 0x5412, bit = (i) => f >> i & 1; for (let i = 0; i < 6; i++) set(i, 8, bit(i)); set(7, 8, bit(6)); set(8, 8, bit(7)); set(8, 7, bit(8)); for (let i = 9; i < 15; i++) set(8, 14 - i, bit(i)); for (let i = 0; i < 8; i++) set(8, n - 1 - i, bit(i)); for (let i = 8; i < 15; i++) set(n - 15 + i, 8, bit(i)); set(n - 8, 8, true); }; format(0);   // level M is 00, so the five bits are the mask
    if (v > 6) { const f = bch(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, b = Math.floor(i / 3); set(a, b, f >> i & 1); set(b, a, f >> i & 1); } }
    const w = words(bytes, v); let k = 0; for (let right = n - 1; right > 0; right -= 2) { if (right === 6) right = 5; const up = ((right + 1) & 2) === 0; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const c = right - j, r = up ? n - 1 - i : i; if (fix[r][c]) continue; m[r][c] = k < w.length * 8 && !!(w[k >> 3] >> (7 - (k & 7)) & 1); k++; } }
    // the mask that leaves the calmest picture
    const flip = (q) => { for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!fix[r][c] && MASK[q](r, c)) m[r][c] = !m[r][c]; };
    const cost = () => { let s = 0, dark = 0; const line = (get) => { for (let a = 0; a < n; a++) { let run = 1, h = ''; for (let b = 0; b < n; b++) { const x = get(a, b); h += x ? 1 : 0; if (b && x === get(a, b - 1)) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else run = 1; } for (const t of ['10111010000', '00001011101']) for (let i = h.indexOf(t); i >= 0; i = h.indexOf(t, i + 1)) s += 40; } }; line((a, b) => m[a][b]); line((a, b) => m[b][a]); for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { if (m[r][c]) dark++; if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) s += 3; } return s + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10; };
    let best = 0, low = Infinity; for (let q = 0; q < 8; q++) { flip(q); format(q); const s = cost(); if (s < low) { low = s; best = q; } flip(q); } flip(best); format(best); return m;
  }
  function canvas(text, size = 720) { const m = matrix(text), n = m.length + 8, k = Math.max(1, Math.floor(size / n)), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = n * k; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; m.forEach((r, y) => r.forEach((x, i) => { if (x) g.fillRect((i + 4) * k, (y + 4) * k, k, k); })); return c; }
  P.qr = { matrix, canvas };
})();
