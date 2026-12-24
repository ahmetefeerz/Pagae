// Writes concepts/NN-slug/{symbol,symbol-light,symbol-mono,lockup,lockup-light,icon}.svg from concepts.mjs, and tests/metrics.json.
//   node brand/tools/build_concepts.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CONCEPTS, DARK, LIGHT, PAPER } from './concepts.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url)), f = (n) => +n.toFixed(3);
const browser = await chromium.launch(), pg = await browser.newPage();
/** bounding box, optical centre and reach of a set of paths (sampled in the browser) */
const measure = (ds, scale = 1) => pg.evaluate(([ds, scale]) => {
  const NS = 'http://www.w3.org/2000/svg', svg = document.body.appendChild(document.createElementNS(NS, 'svg')), pts = [];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const d of ds) { const p = svg.appendChild(document.createElementNS(NS, 'path')); p.setAttribute('d', d); const L = p.getTotalLength(), b = p.getBBox();
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height);
    for (let i = 0; i < 1200; i++) { const q = p.getPointAtLength(L * i / 1200); pts.push([q.x, q.y]); } }
  svg.remove();
  // centre of area, from a 400 px raster of the mark
  const N = 400, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), k = N / Math.max(x1 - x0, y1 - y0); g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k); for (const d of ds) g.fill(new Path2D(d));
  const im = g.getImageData(0, 0, N, N).data; let m = 0, mx = 0, my = 0; for (let i = 0; i < N * N; i++) { const v = im[i * 4 + 3]; m += v; mx += v * (i % N); my += v * Math.floor(i / N); }
  // optical centre: halfway between the box centre and the centre of area; r = the farthest point from it
  const c = [((x0 + x1) / 2 + x0 + mx / m / k) / 2, ((y0 + y1) / 2 + y0 + my / m / k) / 2], r = Math.max(...pts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])));
  return { x: x0 * scale, y: y0 * scale, w: (x1 - x0) * scale, h: (y1 - y0) * scale, cx: c[0] * scale, cy: c[1] * scale, r: r * scale };
}, [ds, scale]);
const lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return +((x + 0.05) / (y + 0.05)).toFixed(2); };
const svg = (vb, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${defs}\n${body}\n</svg>\n`;
const metrics = {};
for (const c of CONCEPTS) {
  const dir = `${root}concepts/${c.id}-${c.slug}/`; mkdirSync(dir, { recursive: true });
  const box = await measure(c.shapes.map((s) => s[0]));
  const DK = { ...DARK, ...c.dark };
  const paint = (pal) => c.shapes.map(([d, role]) => `  <path fill="${pal[role]}" d="${d}"/>`).join('\n');
  const monoD = (c.mono || [c.shapes.map((s) => s[0]).join('')]).join(''), rule = c.evenodd ? ' fill-rule="evenodd"' : '';
  // symbol: the mark centred on a square field, 4% air
  const side = Math.max(box.w, box.h) * 1.08, vb = [box.x + box.w / 2 - side / 2, box.y + box.h / 2 - side / 2, side, side].map((n) => +n.toFixed(2)).join(' ');
  writeFileSync(dir + 'symbol.svg', svg(vb, paint(DK)));
  writeFileSync(dir + 'symbol-light.svg', svg(vb, paint(LIGHT)));
  writeFileSync(dir + 'symbol-mono.svg', svg(vb, `  <path fill="#000"${rule} d="${monoD}"/>`));
  // adaptive icon look: 108 x 108, mark inside the 66 dp safe circle
  const k = c.R / box.r, tx = 54 - box.cx * k + (c.dx || 0), ty = 54 - box.cy * k + (c.dy || 0), far = c.R + Math.hypot(c.dx || 0, c.dy || 0);
  const pal = c.bg === 'paper' ? LIGHT : DARK, icoPal = c.bg === 'paper' ? { ...LIGHT, gold: '#E3A046' } : DARK;
  const defs = c.bg === 'paper' ? `<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#FBF2E4"/><stop offset="1" stop-color="#F1E0C8"/></linearGradient></defs>`
    : `<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#2A326A"/><stop offset="1" stop-color="#141833"/></linearGradient></defs>`;
  const iconShapes = c.shapes.map(([d, role]) => `    <path fill="${role === 'night' ? '#141833' : icoPal[role]}" d="${d}"/>`).join('\n');
  writeFileSync(dir + 'icon.svg', svg('0 0 108 108', `  <path fill="url(#g)" d="M0 0h108v108H0z"/>\n  <g transform="translate(${f(tx)} ${f(ty)}) scale(${f(k)})">\n${iconShapes}\n  </g>`, defs));
  writeFileSync(dir + 'icon-mono.svg', svg('0 0 108 108', `  <path fill="#000"${rule} transform="translate(${f(tx)} ${f(ty)}) scale(${f(k)})" d="${monoD}"/>`));
  // lockup: x-height band centred on the symbol
  const H = 100, sk = H / box.h, xh = c.xh || 44, wk = xh / 100, gap = H * 0.26, sw = box.w * sk, W = sw + gap + c.word.w * wk;
  const wy = H / 2 - xh / 2, lock = (p) => `  <g transform="translate(${f(-box.x * sk)} ${f(-box.y * sk)}) scale(${f(sk)})">\n${c.shapes.map(([d, r]) => `    <path fill="${p[r]}" d="${d}"/>`).join('\n')}\n  </g>\n  <g transform="translate(${f(sw + gap)} ${f(wy)}) scale(${f(wk)})">\n${c.word.parts.map(([d, x, r, s, y, m]) => `    <path fill="${p[r]}" transform="${m || (s ? `translate(${f(x)} ${y}) scale(${s})` : `translate(${f(x)})`)}" d="${d}"/>`).join('\n')}\n  </g>`;
  const lvb = `-4 -8 ${f(W + 8)} 116`;
  writeFileSync(dir + 'lockup.svg', svg(lvb, lock(DK))); writeFileSync(dir + 'lockup-light.svg', svg(lvb, lock(LIGHT)));
  metrics[c.id] = { slug: c.slug, iconMarkRadiusDp: +far.toFixed(2), insideSafeZone66dp: far <= 33, markWidthDp: +(box.w * k).toFixed(1), markHeightDp: +(box.h * k).toFixed(1), aspect: +(box.w / box.h).toFixed(2), nodes: (monoD.match(/[A-Za-z]/g) || []).length,
    contrastOnGround: Object.fromEntries([...new Set(c.shapes.map((s) => s[1]))].map((r) => [r, { dark: contrast(DK[r], '#141833'), white: contrast(LIGHT[r], '#FFFFFF') }])), wordmark: c.font };
}
writeFileSync(root + 'tests/metrics.json', JSON.stringify(metrics, null, 1) + '\n');
for (const [k, m] of Object.entries(metrics)) console.log(k, m.slug, 'r', m.iconMarkRadiusDp, m.insideSafeZone66dp, m.markWidthDp + 'x' + m.markHeightDp, 'nodes', m.nodes, JSON.stringify(m.contrastOnGround));
await browser.close();
