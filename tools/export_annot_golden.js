#!/usr/bin/env node
/* Runs the web reader's drawing geometry (web/js/annots.js: Annots.pathD, dOf, strokeOf) on fixed strokes and shapes, for
 * annot/AnnotGeom.kt (android/app/src/test/resources/annot_golden.json). */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
global.window = { Lumen: { kv: { getItem: () => null } } }; global.localStorage = { getItem: () => null, setItem() {} };
require(path.join(root, 'web/js/annots.js')); const A = global.window.Lumen.Annots;
let seed = 3; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const out = { paths: [], shapes: [], strokes: [] };
for (const n of [1, 2, 3, 7, 40]) { const pts = Array.from({ length: n }, () => [Math.round(rnd() * 1e4) / 1e4, Math.round(rnd() * 1e4) / 1e4]); for (const asp of [1.414, 0.707]) out.paths.push({ pts, asp, d: A.pathD(pts, asp) }); }
for (const shape of ['rect', 'ellipse', 'line', 'arrow']) for (const [a, b, w] of [[[0.1, 0.2], [0.6, 0.5], 0.003], [[0.7, 0.8], [0.2, 0.1], 0.006]]) out.shapes.push({ shape, a, b, w, asp: 1.3, d: A.dOf({ type: 'shape', shape, a, b, w }, 1.3) });
for (const a of [{ type: 'ink', tool: 'pen', w: 0.003 }, { type: 'ink', tool: 'hi', w: 0.004 }, { type: 'ink', tool: 'pencil', w: 0.002, dash: true }, { type: 'shape', w: 0.005, op: 0.5 }]) out.strokes.push({ a, s: A.strokeOf(a) });
fs.writeFileSync(path.join(root, 'android/app/src/test/resources/annot_golden.json'), JSON.stringify(out)); console.log('ok', out.paths.length, out.shapes.length);
