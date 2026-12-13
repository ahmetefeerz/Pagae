#!/usr/bin/env node
/* Runs the web scanner's own image code (web/js/scan.js: page corners, perspective warp, the box blur and the per-pixel
 * clean-up of "enhance") on fixed synthetic pictures and writes what it produces, so the Kotlin port (scan/ScanCore.kt) can be
 * compared value by value (android/app/src/test/resources/scan_golden.json).
 * The canvas is replaced by plain arrays: pictures are made at the size detect() works at (260 px on the long side), so its
 * drawImage is an exact copy; the blur detect() asks the canvas for is done by the Android side before the shared part. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');

// ---- a canvas made of arrays ---------------------------------------------------------------------------------------
class Ctx {
  constructor(c) { this.c = c; this.filter = 'none'; this.imageSmoothingQuality = 'low'; }
  buf() { const c = this.c; if (!c._b || c._b.length !== c.width * c.height * 4) c._b = new Uint8ClampedArray(c.width * c.height * 4); return c._b; }
  drawImage(src, x, y, w, h) { if (x || y || w !== src.width || h !== src.height || w !== this.c.width || h !== this.c.height) throw new Error('only 1:1 copies here'); this.buf().set(src.getContext('2d').buf()); }
  getImageData(x, y, w, h) { if (x || y || w !== this.c.width || h !== this.c.height) throw new Error('whole canvas only'); return { data: new Uint8ClampedArray(this.buf()), width: w, height: h }; }
  createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; }
  putImageData(img) { this.buf().set(img.data); }
  translate() {} rotate() {}
}
class Canvas { constructor() { this.width = 1; this.height = 1; this._ctx = new Ctx(this); } getContext() { return this._ctx; } }
global.document = { createElement: () => new Canvas(), getElementById: () => null, addEventListener() {}, baseURI: 'http://x/' };
global.window = { Lumen: { app: { esc: (s) => s, hooks: {} }, i18n: { code: () => 'en', t: (e) => e }, kv: { getItem: () => null } } };
const src = fs.readFileSync(path.join(root, 'web/js/scan.js'), 'utf8');
require(path.join(root, 'web/js/scan.js')); const S = global.window.Lumen.scan;
// the two pieces scan.js does not export, taken from its text as they are
const boxSrc = src.match(/function box\(d, w, h, r\) \{.*\}\n/)[0];
const box = new Function(boxSrc + '; return box;')();
const loopSrc = src.match(/(for \(let i = 0; i < d\.length; i \+= 4\) \{\n[\s\S]*?\n    \})\n    g\.putImageData\(img, 0, 0\); return c;/)[1];
const pixels = new Function('d', 'b', 'mode', loopSrc + '; return d;');

// ---- fixed pictures --------------------------------------------------------------------------------------------------
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
function canvasOf(w, h, fill) { const c = new Canvas(); c.width = w; c.height = h; const b = c.getContext('2d').buf(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = fill(x, y), i = (y * w + x) * 4; b[i] = v[0]; b[i + 1] = v[1]; b[i + 2] = v[2]; b[i + 3] = 255; } return c; }
const inside = (q, x, y) => { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], cr = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]); if (cr === 0) continue; if (s === 0) s = Math.sign(cr); else if (Math.sign(cr) !== s) return false; } return true; };
function page(w, h, q, opt) { // a light page (with lines of "text") on a darker table, a little noise and a shadow across
  const P = q.map(([x, y]) => [x * w, y * h]);
  return canvasOf(w, h, (x, y) => { const n = (rnd() - 0.5) * 18, sh = opt.shadow ? 40 * x / w : 0;
    if (inside(P, x + 0.5, y + 0.5)) { const line = opt.text && (Math.floor(y / 6) % 3 === 0) && x % 23 < 17 ? 120 : 0; const v = (opt.page || 222) - line - sh + n; return [v, v - 4, v - 10]; }
    const t = (opt.table || 70) + 10 * Math.sin(x / 9) + n - sh * 0.5; return [t + 10, t, t - 6]; });
}
const toB64 = (c) => Buffer.from(c.getContext('2d').buf()).toString('base64');
const out = { detect: [], warp: [], box: [], pixels: [] };
const det = [
  ['tilted page', 260, 195, [[0.18, 0.12], [0.84, 0.2], [0.78, 0.9], [0.12, 0.82]], { text: true }],
  ['page in perspective', 195, 260, [[0.3, 0.1], [0.72, 0.12], [0.92, 0.94], [0.06, 0.9]], { text: true, shadow: true }],
  ['dark page on a light table', 260, 180, [[0.2, 0.2], [0.8, 0.18], [0.82, 0.85], [0.18, 0.8]], { page: 60, table: 210 }],
  ['no page', 260, 200, [[0, 0], [0, 0], [0, 0], [0, 0]], {}],
  ['a page too small', 260, 200, [[0.45, 0.45], [0.55, 0.45], [0.55, 0.55], [0.45, 0.55]], {}],
  ['page filling the photo', 200, 260, [[-0.1, -0.1], [1.1, -0.1], [1.1, 1.1], [-0.1, 1.1]], { text: true }],
];
for (const [name, w, h, q, opt] of det) { const c = page(w, h, q, opt); out.detect.push({ name, w, h, rgba: toB64(c), corners: S.detect(c) }); }
// warp: a coloured pattern, several shapes, sizes and paper ratios
const pat = canvasOf(150, 110, (x, y) => [(x * 7 + y * 3) % 256, (x * x + y * 5) % 256, ((x ^ y) * 11) % 256]);
for (const [q, max, ratio] of [[[[0.1, 0.1], [0.9, 0.05], [0.95, 0.9], [0.05, 0.95]], 120, 0], [[[0.03, 0.03], [0.97, 0.03], [0.97, 0.97], [0.03, 0.97]], 2000, 0], [[[0.2, 0.3], [0.7, 0.1], [0.9, 0.8], [0.3, 0.9]], 64, 210 / 297], [[[0.5, 0.2], [0.9, 0.5], [0.5, 0.8], [0.1, 0.5]], 90, 16 / 9]]) {
  const r = S.warp(pat, q, max, ratio); out.warp.push({ q, max, ratio, w: r.width, h: r.height, rgba: toB64(r) });
}
out.warpSrc = { w: pat.width, h: pat.height, rgba: toB64(pat) };
for (const [w, h, r] of [[20, 14, 2], [9, 31, 1], [33, 8, 3]]) { const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < d.length; i++) d[i] = Math.floor(rnd() * 256); const inp = Buffer.from(d).toString('base64'); box(d, w, h, r); out.box.push({ w, h, r, in: inp, out: Buffer.from(d).toString('base64') }); }
for (const mode of ['auto', 'color', 'bw']) { const n = 900, d = new Uint8ClampedArray(n * 4), b = new Uint8ClampedArray(n * 4); for (let i = 0; i < d.length; i++) { d[i] = Math.floor(rnd() * 256); b[i] = Math.floor(rnd() * 256); } for (let i = 0; i < n; i += 37) { b[i * 4] = 10; b[i * 4 + 1] = 0; } const inp = Buffer.from(d).toString('base64'); pixels(d, b, mode); out.pixels.push({ mode, in: inp, bg: Buffer.from(b).toString('base64'), out: Buffer.from(d).toString('base64') }); }
const dst = path.join(root, 'android/app/src/test/resources/scan_golden.json'); fs.writeFileSync(dst, JSON.stringify(out));
console.log('wrote', dst, '-', out.detect.map((d) => d.name + ': ' + (d.corners ? d.corners.map((p) => p.map((v) => v.toFixed(3)).join(',')).join(' ') : 'none')).join(' | ')); process.exit(0);
