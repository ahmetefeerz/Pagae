#!/usr/bin/env node
/* Runs the web reader's templates (web/js/templates.js: path, defaultBox, recognize) on fixed boxes and strokes, for
 * annot/Templates.kt (android/app/src/test/resources/templates_golden.json). */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
global.window = { Lumen: {} }; global.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} }; global.setTimeout = () => 0;
require(path.join(root, 'web/js/templates.js')); const T = global.window.Lumen.TPL;
let seed = 5; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const out = { ids: T.ids().map((id) => [id, T.T[id][0], T.T[id][1], !!T.T[id][2]]), paths: [], boxes: [], shapes: [] };
for (const id of T.ids()) for (const b of [[0, 0, 100, 100], [120.5, 40.25, 610.75, 300.5], [700, 900, 300, 120]]) out.paths.push([id, b, T.path('tpl:' + id, ...b)]);
for (const id of ['star', 'grid3', 'nope']) for (const pt of [[0.5, 0.5], [0.02, 0.98], [0.97, 0.03]]) for (const asp of [1.414, 0.7]) out.boxes.push([id, pt, asp, T.defaultBox('tpl:' + id, pt, asp)]);
const jitter = (p, j) => p.map(([x, y]) => [x + (rnd() - 0.5) * j, y + (rnd() - 0.5) * j]);
const strokes = [];
strokes.push(jitter(Array.from({ length: 20 }, (_, k) => [0.1 + k * 0.03, 0.2 + k * 0.01]), 0.004));
strokes.push(jitter(Array.from({ length: 40 }, (_, k) => [0.5 + 0.2 * Math.cos(k / 39 * 2 * Math.PI), 0.4 + 0.1 * Math.sin(k / 39 * 2 * Math.PI)]), 0.01));
strokes.push(jitter([].concat(...[[0.2, 0.2, 0.6, 0.2], [0.6, 0.2, 0.6, 0.5], [0.6, 0.5, 0.2, 0.5], [0.2, 0.5, 0.2, 0.21]].map(([a, b, c, d]) => Array.from({ length: 10 }, (_, k) => [a + (c - a) * k / 9, b + (d - b) * k / 9]))), 0.006));
strokes.push(Array.from({ length: 30 }, () => [rnd(), rnd()]));
strokes.push([[0.1, 0.1], [0.11, 0.1], [0.12, 0.1], [0.13, 0.1], [0.14, 0.1], [0.15, 0.1], [0.16, 0.1], [0.17, 0.1]]);
strokes.push(Array.from({ length: 30 }, (_, k) => [0.3 + 0.2 * Math.sin(k / 5), 0.3 + k * 0.01]));
for (const s of strokes) for (const asp of [1.414, 1]) out.shapes.push([s, asp, T.recognize(s, asp)]);
fs.writeFileSync(path.join(root, 'android/app/src/test/resources/templates_golden.json'), JSON.stringify(out));
console.log('ok', out.paths.length, out.boxes.length, out.shapes.map((s) => (s[2] ? s[2].shape : '-')).join(' '));
