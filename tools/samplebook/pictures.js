#!/usr/bin/env node
/* Draws the pictures of the sample book:  node tools/samplebook/pictures.js <work folder> [name ...]
 * Still pictures and the frames of the moving ones go to the work folder as PNG; pack.py makes the WebP files from them. */
'use strict';
const path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..', '..'); let pw; try { pw = require('playwright'); } catch (e) { pw = require(path.join(ROOT, 'node_modules', 'playwright')); }
const W = process.argv[2], only = process.argv.slice(3); if (!W) { console.error('work folder?'); process.exit(1); }
const PAGE = [1000, 1515];
const CLIPS = { lens: { s: 'lens', w: 720, h: 450, n: 90, u: { z: 1.15 } }, fall: { s: 'fall', w: 720, h: 450, n: 110, u: { z: 1 } }, wave: { s: 'wave', w: 720, h: 450, n: 40, u: { z: 1.5, cy: 0.52 } }, clocks: { s: 'clocks', w: 720, h: 360, n: 72, u: {} }, infall: { s: 'infall', w: 720, h: 270, n: 90, u: {} } };
const STILLS = { // chapter pages: [scene or black hole view, picture size]
  o1: ['bh', PAGE, { cx: 0.5, cy: 0.36, r: 0.17, incl: 8, roll: -14, dist: 30, warm: 1 }], o2: ['fall', PAGE, { t: 0.66, cx: 0.5, cy: 0.62, z: 1.35 }], o3: ['bh', PAGE, { cx: 0.88, cy: 0.33, r: 0.46, incl: 4, roll: -20, dist: 24, warm: 1 }],
  o4: ['bh', PAGE, { cx: 0.5, cy: 0.35, r: 0.15, incl: 34, roll: -24, dist: 30, warm: 1 }], o5: ['lens', PAGE, { t: 0.512, cx: 0.5, cy: 0.62, z: 1.35 }], o6: ['bh', PAGE, { cx: 0.12, cy: 0.40, r: 0.40, incl: 72, roll: 0, dist: 30, warm: 1 }],
  o7: ['wave', PAGE, { t: 0.15, cx: 0.5, cy: 0.60, z: 2.3 }], o8: ['bh', PAGE, { cx: 0.5, cy: 0.36, r: 0.20, incl: 0.5, roll: -8, dist: 60, warm: 1, energy: 0.05 }], o9: ['bh', PAGE, { cx: 0.5, cy: 0.36, r: 0.17, incl: 9, roll: -9, dist: 30, warm: 0 }],
  cover: ['bh', [1320, 2000], { cx: 0.5, cy: 0.47, r: 0.185, incl: 7, roll: -17, dist: 30, warm: 1 }], disk: ['bh', [1200, 750], { cx: 0.5, cy: 0.5, r: 0.15, incl: 9, roll: -9, dist: 30, warm: 1 }], o9wide: ['bh', [1200, 750], { cx: 0.5, cy: 0.5, r: 0.16, incl: 9, roll: -9, dist: 30, warm: 0 }], disktop: ['bh', [1200, 750], { cx: 0.5, cy: 0.5, r: 0.13, incl: 60, roll: 0, dist: 30, warm: 1 }] };
(async () => {
  fs.mkdirSync(W, { recursive: true }); const b = await pw.chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const run = async (name, w, h, us, scene, file) => { const p = await b.newPage(); p.on('pageerror', (e) => console.error(name, e.message)); await p.route('http://pagae.test/**', (q) => { const u = new URL(q.request().url()).pathname; return u === '/' ? q.fulfill({ contentType: 'text/html', body: '<canvas id="c"></canvas>' }) : q.fulfill({ path: path.join(ROOT, 'web', u) }); }); await p.goto('http://pagae.test/'); await p.addScriptTag({ path: path.join(ROOT, 'web', 'js', 'blackhole.js') }); await p.addScriptTag({ path: path.join(__dirname, 'scenes.js') });
    for (let i = 0; i < us.length; i++) { const url = await p.evaluate(async ([s, w2, h2, u]) => { const c = document.getElementById('c'); if (c.width !== w2) { c.width = w2; c.height = h2; } if (s === 'bh') { const x = window.__b || (window.__b = new Lumen.BlackHole(c, u, 'still')); if (!(await x.ready)) throw new Error('baked files'); if (u.energy) x.energy = u.energy; x.resize(true); x.draw(); } else window.scene(s, c, u); return c.toDataURL('image/png'); }, [scene, w, h, us[i]]); fs.writeFileSync(file(i), Buffer.from(url.split(',')[1], 'base64')); }
    await p.close(); console.log(name, us.length); };
  const jobs = []; for (const [n, c] of Object.entries(CLIPS)) if (!only.length || only.includes(n)) { const d = path.join(W, n); fs.mkdirSync(d, { recursive: true }); const N = only.includes('probe') ? 0 : c.n; jobs.push(() => run(n, c.w, c.h, Array.from({ length: N }, (_, i) => Object.assign({}, c.u, { t: i / N })), c.s, (i) => path.join(d, String(i).padStart(3, '0') + '.png'))); }
  for (const [n, [s, [w, h], u]] of Object.entries(STILLS)) if (!only.length || only.includes(n)) jobs.push(() => run(n, w, h, [u], s, () => path.join(W, n + '.png')));
  let k = 0; await Promise.all([0, 1, 2].map(async () => { while (k < jobs.length) await jobs[k++](); })); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
