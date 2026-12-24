// Writes every final asset of the Pagae identity from geometry.mjs:   node brand/final/tools/build_final.mjs
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mark, small24, small16, wordmark, WORD_W, variant } from './geometry.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = fileURLToPath(new URL('..', import.meta.url)), repo = out + '../../';
const put = (p, s) => { mkdirSync((out + p).replace(/[^/\\]*$/, ''), { recursive: true }); writeFileSync(out + p, s); };
export const COL = { cream: '#F6E9D7', gold: '#F2BE73', ink: '#1B2145', amber: '#C07C1C', top: '#343E84', bottom: '#1E2450', night: '#0B0C10', paper: '#FBF7F0' };
const DARK = [COL.cream, COL.gold], LIGHT = [COL.ink, COL.amber], n2 = (v) => +v.toFixed(2);
const lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return ((x + 0.05) / (y + 0.05)).toFixed(2); };
const P = (fill, d) => `  <path fill="${fill}" d="${d}"/>\n`, svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">\n${defs}${body}</svg>\n`;
const two = ([a, b], [l, r]) => P(a, l) + P(b, r);
const browser = await chromium.launch(), pg = await browser.newPage({ deviceScaleFactor: 1 });

// ---- optical centre (halfway between the box centre and the centre of area) and reach of the mark
const O = await pg.evaluate((ds) => { const N = 1000, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.scale(N / 100, N / 100); for (const d of ds) g.fill(new Path2D(d)); const im = g.getImageData(0, 0, N, N).data; let m = 0, mx = 0, my = 0, x0 = N, x1 = 0, y0 = N, y1 = 0; const on = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = im[(y * N + x) * 4 + 3]; if (!v) continue; m += v; mx += v * x; my += v * y; if (v > 127) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); on.push([x, y]); } }
  const cx = ((x0 + x1) / 2 + mx / m) / 2, cy = ((y0 + y1) / 2 + my / m) / 2; let r = 0; for (const [x, y] of on) r = Math.max(r, Math.hypot(x + 0.5 - cx, y + 0.5 - cy)); return { cx: cx / 10, cy: cy / 10, r: r / 10, box: [x0, y0, x1, y1].map((v) => v / 10) }; }, mark());
/** the mark centred at (cx, cy) with its farthest point [r] away */
const centred = (cx, cy, r) => { const k = r / O.r; return mark(k, cx - O.cx * k, cy - O.cy * k); };
const ground = (w, h = w) => `  <defs>\n    <linearGradient id="g" x2="0" y2="1"><stop stop-color="${COL.top}"/><stop offset="1" stop-color="${COL.bottom}"/></linearGradient>\n  </defs>\n`;
const full = (w, h = w) => `  <path fill="url(#g)" d="M0 0H${w}V${h}H0Z"/>\n`;

// ---- svg
const S = {}; const sv = (n, s) => { S[n] = s; put(`svg/${n}.svg`, s); };
const sym = mark(1, -1, 2.5);                                   // the mark on a 100 x 100 field
sv('symbol', svg(100, 100, two(DARK, sym))); sv('symbol-light', svg(100, 100, two(LIGHT, sym)));
sv('symbol-mono-black', svg(100, 100, two(['#000', '#000'], sym))); sv('symbol-mono-white', svg(100, 100, two(['#FFF', '#FFF'], sym)));
sv('symbol-small', svg(24, 24, two(DARK, small24()))); sv('symbol-small-light', svg(24, 24, two(LIGHT, small24())));
const word = (c, k, x, y) => wordmark(k, x, y).map((d) => P(c, d)).join('');
const hor = (c) => svg(350, 104, two(c, mark(1, 1, 4.5)) + word(c[0], 0.4, 130, 22.6)), ver = (c) => svg(240, 214, two(c, mark(1.3, 53.7, 2)) + word(c[0], 0.36, n2((240 - WORD_W * 0.36) / 2), 141));
sv('lockup-horizontal', hor(DARK)); sv('lockup-horizontal-light', hor(LIGHT)); sv('lockup-vertical', ver(DARK)); sv('lockup-vertical-light', ver(LIGHT));
const wm = (c) => svg(544, 200, word(c, 1, 4, 2)); sv('wordmark', wm(COL.cream)); sv('wordmark-light', wm(COL.ink));

// ---- rasters
const uri = (s) => 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64');
async function png(path, w, h, layers, bg) { // layers: [{ svg, x, y, w, h }]; bg: a CSS background, or none for transparency
  await pg.setViewportSize({ width: Math.max(w, 200), height: Math.max(h, 200) });
  await pg.setContent(`<body style="margin:0"><div id="x" style="position:relative;overflow:hidden;width:${w}px;height:${h}px;background:${bg || 'transparent'}">${layers.map((l) => `<img src="${uri(l.svg)}" style="position:absolute;left:${l.x || 0}px;top:${l.y || 0}px;width:${l.w || w}px;height:${l.h || h}px">`).join('')}</div>`);
  await pg.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth)); mkdirSync((out + path).replace(/[^/\\]*$/, ''), { recursive: true });
  await pg.locator('#x').screenshot({ path: out + path, omitBackground: !bg }); }
/** a full-bleed square with the ground; reach: distance of the mark's farthest point from the centre, as a share of the side */
const tile = (n, reach) => svg(n, n, full(n) + two(DARK, centred(n / 2, n / 2, n * reach)), ground(n));
/** a squircle (superellipse, exponent 5) with the ground, transparent outside */
const squircle = (n) => { const c = n / 2, p = Array.from({ length: 96 }, (_, i) => { const a = i / 96 * 2 * Math.PI, q = (v) => Math.sign(v) * Math.abs(v) ** 0.4; return `${n2(c + c * q(Math.cos(a)))} ${n2(c + c * q(Math.sin(a)))}`; }); return `M${p.join('L')}Z`; };
const iconTile = (n, reach, marks) => svg(n, n, `  <path fill="url(#g)" d="${squircle(n)}"/>\n` + two(DARK, marks || centred(n / 2, n / 2, n * reach)), ground(n));
const lg = `linear-gradient(${COL.top},${COL.bottom})`;
await png('png/symbol-1024.png', 1024, 1024, [{ svg: S.symbol }]); await png('png/symbol-light-1024.png', 1024, 1024, [{ svg: S['symbol-light'] }]);
for (const t of ['', '-light']) { await png(`png/lockup-horizontal${t}.png`, 2100, 624, [{ svg: S['lockup-horizontal' + t] }]); await png(`png/lockup-vertical${t}.png`, 1440, 1284, [{ svg: S['lockup-vertical' + t] }]); }
await png('png/social-1080.png', 1080, 1080, [{ svg: tile(1080, 0.37) }], COL.bottom);
await png('png/play-store-512.png', 512, 512, [{ svg: tile(512, 0.41) }], COL.bottom);
await png('png/og-1200x630.png', 1200, 630, [{ svg: S['lockup-horizontal'], x: 190, y: 193, w: 820, h: 244 }], lg);
for (const [t, bg, s] of [['dark', COL.night, 'symbol'], ['light', COL.paper, 'symbol-light']]) await png(`png/splash-1080x1920-${t}.png`, 1080, 1920, [{ svg: S[s], x: 360, y: 780, w: 360, h: 360 }], bg);
// web
const fav32 = iconTile(32, 0, small24(10 / 9, 2.778, 2.611)), fav16 = iconTile(16, 0, small16());
put('web/favicon.svg', fav32); await png('web/favicon-32.png', 32, 32, [{ svg: fav32 }]); await png('web/favicon-16.png', 16, 16, [{ svg: fav16 }]);
await png('web/apple-touch-180.png', 180, 180, [{ svg: tile(180, 0.41) }], COL.bottom);
for (const n of [192, 512]) await png(`web/icon-${n}.png`, n, n, [{ svg: iconTile(n, 0.42) }]);
await png('web/maskable-512.png', 512, 512, [{ svg: tile(512, 0.36) }], COL.bottom);

// ---- android
const X = '<?xml version="1.0" encoding="utf-8"?>\n', NS = 'xmlns:android="http://schemas.android.com/apk/res/android"';
const vec = (dp, vp, body, extra = '') => `<vector ${NS}${extra}\n    android:width="${dp}dp" android:height="${dp}dp"\n    android:viewportWidth="${vp}" android:viewportHeight="${vp}">\n${body}</vector>\n`;
const vp = (c, d) => `    <path android:fillColor="${c}" android:pathData="${d}"/>\n`, vtwo = ([a, b], [l, r]) => vp(a, l) + vp(b, r);
const launcher = centred(54, 54, 31.5), R = 'android/res/';
put(R + 'drawable/ic_launcher_foreground.xml', X + '<!-- Pagae mark, inside the 66 dp safe circle -->\n' + vec(108, 108, vtwo(DARK, launcher)));
put(R + 'drawable/ic_launcher_monochrome.xml', X + '<!-- themed icon layer: the system tints it -->\n' + vec(108, 108, vtwo(['#FF000000', '#FF000000'], launcher)));
put(R + 'drawable/ic_launcher_background.xml', X + vec(108, 108, `    <path android:pathData="M0,0h108v108h-108z">\n        <aapt:attr name="android:fillColor">\n            <gradient android:type="linear" android:startX="54" android:startY="0" android:endX="54" android:endY="108"\n                android:startColor="${COL.top}" android:endColor="${COL.bottom}"/>\n        </aapt:attr>\n    </path>\n`, '\n    xmlns:aapt="http://schemas.android.com/aapt"'));
put(R + 'drawable/ic_notification.xml', X + '<!-- small drawing of the mark on the 24 dp grid (status bar, white on transparent) -->\n' + vec(24, 24, vtwo(['#FFFFFFFF', '#FFFFFFFF'], small24())));
const splash = centred(144, 144, 72);
put(R + 'drawable/ic_splash.xml', X + '<!-- Android 12 splash icon for a LIGHT window (#FBF7F0): 288 dp, mark well inside the 192 dp circle -->\n' + vec(288, 288, vtwo(LIGHT, splash)));
put(R + 'drawable-night/ic_splash.xml', X + '<!-- Android 12 splash icon for a DARK window (#0B0C10): 288 dp, mark well inside the 192 dp circle -->\n' + vec(288, 288, vtwo(DARK, splash)));
for (const f of ['ic_launcher', 'ic_launcher_round']) put(R + `mipmap-anydpi-v26/${f}.xml`, X + `<adaptive-icon ${NS}>\n    <background android:drawable="@drawable/ic_launcher_background"/>\n    <foreground android:drawable="@drawable/ic_launcher_foreground"/>\n    <monochrome android:drawable="@drawable/ic_launcher_monochrome"/>\n</adaptive-icon>\n`);
for (const [d, n] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) await png(`${R}mipmap-${d}/ic_launcher.png`, n, n, [{ svg: iconTile(n, 0.43) }]);

// ---- render the vector drawables back and compare them with the SVG geometry
const back = (f) => { const x = readFileSync(out + R + f, 'utf8'), w = x.match(/viewportWidth="(\d+)"/)[1], grad = x.match(/startColor="(#\w+)" android:endColor="(#\w+)"/);
  const css = (c) => (c.length === 9 ? '#' + c.slice(3) : c), paths = [...x.matchAll(/<path( android:fillColor="(#\w+)")? android:pathData="([^"]+)"/g)].map((m) => `<path fill="${m[2] ? css(m[2]) : 'url(#g)'}" d="${m[3]}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${w}">${grad ? `<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="54" y1="0" x2="54" y2="108"><stop stop-color="${grad[1]}"/><stop offset="1" stop-color="${grad[2]}"/></linearGradient></defs>` : ''}${paths}</svg>`; };
const V = Object.fromEntries(['ic_launcher_background', 'ic_launcher_foreground', 'ic_launcher_monochrome', 'ic_notification', 'ic_splash'].map((f) => [f, back(`drawable/${f}.xml`)])); V.ic_splash_night = back('drawable-night/ic_splash.xml');
const reach = await pg.evaluate(async ([list]) => { const o = {}; for (const [k, u, half] of list) { const im = new Image(); im.src = u; await im.decode(); const N = 864, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.drawImage(im, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data; let r = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (d[(y * N + x) * 4 + 3] > 127) r = Math.max(r, Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2)); o[k] = +(r / N * 2 * half).toFixed(2); } return o; }, [[['launcher (limit 33 dp)', uri(V.ic_launcher_foreground), 54], ['splash (limit 96 dp)', uri(V.ic_splash), 144]]]);
console.log('mark', O, '\nreach in dp, measured on the vector drawables', reach);
console.log('contrast', Object.entries({ 'cream/ground top': [COL.cream, COL.top], 'gold/ground top': [COL.gold, COL.top], 'cream/ground bottom': [COL.cream, COL.bottom], 'gold/#0B0C10': [COL.gold, COL.night], 'cream/#0B0C10': [COL.cream, COL.night], 'ink/white': [COL.ink, '#FFFFFF'], 'amber/white': [COL.amber, '#FFFFFF'], 'amber/paper': [COL.amber, COL.paper] }).map(([k, [a, b]]) => `${k} ${contrast(a, b)}`).join(' | '));
writeFileSync(out + 'tools/preview.json', JSON.stringify({ S, V: Object.fromEntries(Object.entries(V).map(([k, s]) => [k, s])), fav32, fav16, variants: Object.fromEntries(['A', 'B', 'C', 'D'].map((v) => [v, variant(v)])) }));
await browser.close();
