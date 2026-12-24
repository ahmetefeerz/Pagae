#!/usr/bin/env node
/* Numbers produced by the JavaScript book core (web/js/core.js, leaf.js), written to android/app/src/test/resources/book_golden.json.
 * BookMathTest runs the Kotlin port with the same inputs and must get the same numbers.   Run: node tools/export_book_golden.js */
'use strict';
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
global.window = { Lumen: { Engine: function () {} }, LUMEN_SHADERS: null }; global.performance = { now: () => 0 };
for (const f of ['shaders', 'shaders_ext', 'core', 'leafdata', 'leaf']) require(path.join(root, 'web/js', f + '.js'));
const L = global.window.Lumen, out = { camera: [], thickness: [], side: [], front: [], curl: [] };
const sum = (a) => { let s = 0, w = 0; for (let i = 0; i < a.length; i++) { s += a[i]; w += a[i] * ((i % 97) + 1); } return [a.length, s, w]; };
for (const [vw, vh, ref, zoom, tx, ty] of [[1080, 2340, [38, 175, 1004, 1990], 1, 0, 0], [2340, 1080, [82, 81, 2176, 918], 1, 0, 0], [720, 1280, [25, 96, 670, 1088], 2.5, 0.3, -0.2]]) {
  const c = new L.BookCamera(); c.zoom = zoom; c.tx = tx; c.ty = ty; const m = c.update(vw, vh, ref);
  out.camera.push({ vw, vh, ref, zoom, tx, ty, m, project: [[100, 200], [vw / 2, vh / 2], [vw - 50, vh - 80]].map(([x, y]) => c.project(x, y)), unproject: [[10, 20], [vw / 2, vh / 3], [vw - 5, vh - 9]].map(([x, y]) => c.unproject(x, y)) });
}
for (const [p, n, h] of [[0, 4, 1000], [0.5, 200, 1500], [1, 900, 800], [0.13, 37, 2000]]) { const t = L.Stack.thickness(p, n, h); out.thickness.push({ p, n, h, left: t.left, right: t.right, sheets: L.Stack.sheetCount(t.right) }); }
for (const a of [[900, 120, 1400, 96.5, 1, 1400, 0.062, 0.707, 12, 48], [80, 60, 900, 14.2, -1, 900, 0.062, 0.75, 7, 48], [500, 10, 700, 0.5, 1, 700, 0.062, 0.7, 7, 48], [300, 90, 1100, 40, -1, 1100, 0, 0.66, 7, 24]]) {
  const m = L.Stack.buildSide(...a); out.side.push({ a, v: m ? sum(m.vertices) : null, i: m ? sum(m.indices) : null, g: m ? sum(m.grow) : null, head: m ? Array.from(m.vertices.slice(0, 24)) : null, tail: m ? Array.from(m.vertices.slice(-16)) : null });
}
for (const a of [[100, 1500, 1300, 800, 12, 90, 1100, 0.062, 0.707, 7, 96, null], [100, 1500, 1300, 800, 60, 60, 1100, 0.062, 0.707, 7, 48, [800, 1500]], [0, 900, 700, 450, 0.2, 0.3, 600, 0.062, 0.75, 7, 96, null]]) {
  const m = L.Stack.buildFront(...a); out.front.push({ a, v: m ? sum(m.vertices) : null, i: m ? sum(m.indices) : null, g: m ? sum(m.grow) : null, head: m ? Array.from(m.vertices.slice(0, 24)) : null, tail: m ? Array.from(m.vertices.slice(-16)) : null });
}
// scripted page turns: every step lists what was done and what the controller answered
const P = (c) => { const p = c.params(); if (!p) return null; let s = 0, w = 0; for (let i = 0; i < p.c.length; i++) { s += p.c[i]; w += p.c[i] * ((i % 97) + 1); } return [p.p, p.w0, p.w1, p.dir, p.aspect, p.on, c.settled, c.pan === null ? -1 : c.pan, ...p.edge, s, w]; };
for (const sc of ['complete', 'snap', 'flick', 'left', 'auto']) {
  const c = new L.LeafController(), steps = [], asp = 0.707; let now = 10;
  const rec = (op, ev) => steps.push({ op, state: c.state, progress: c.a.progress, ev: ev || null, p: P(c) });
  const edgeRight = sc !== 'left', y0 = sc === 'left' ? 0.2 : 0.86;
  if (sc === 'auto') { c.autoTurn(true, asp, true); rec(['auto', 1, asp, 1]); }
  else {
    c.beginDrag(edgeRight, y0, asp, edgeRight, false, now); rec(['begin', edgeRight ? 1 : 0, y0, asp, edgeRight ? 1 : 0]);
    const n = sc === 'snap' ? 6 : 14, far = sc === 'snap' ? 0.12 : sc === 'flick' ? 0.2 : 0.75, dtm = sc === 'flick' ? 0.004 : 0.016;
    for (let i = 1; i <= n; i++) { now += dtm; const f = i / n, x = edgeRight ? asp - far * asp * 2 * f : far * asp * 2 * f, y = y0 - 0.15 * f * (edgeRight ? 1 : -1); c.dragTo([x, y], now); rec(['drag', x, y, now]); const ev = c.update(dtm); rec(['update', dtm], ev); }
    const r = c.finishDrag(); steps.push({ op: ['finish'], state: c.state, progress: c.a.progress, ev: r, p: P(c) });
  }
  for (let i = 0; i < 120 && c.active; i++) { const dt = i % 3 === 0 ? 0.008 : 0.0167; const ev = c.update(dt); rec(['update', dt], ev); }
  out.curl.push({ sc, steps });
}
const dst = path.join(root, 'android/app/src/test/resources'); fs.mkdirSync(dst, { recursive: true });
fs.writeFileSync(path.join(dst, 'book_golden.json'), JSON.stringify(out));
console.log('golden:', out.camera.length, 'cameras,', out.side.length + out.front.length, 'meshes,', out.curl.length, 'page turns,', out.curl.reduce((a, c) => a + c.steps.length, 0), 'steps');
