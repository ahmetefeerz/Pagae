/* The phone's own sheet (web/js/leafsim.js) held at a corner, at the edge and in the middle of the page: writes the way of the hand and the
 * shape the phone draws, so that hold.py can solve the same pull on a fine sheet and compare. node tools/leaf/hold_path.js out.json [leafsim.js] */
const fs = require('fs'), path = require('path'); global.window = { Lumen: {} };
new Function('window', fs.readFileSync(process.argv[3] || path.join(__dirname, '../../web/js/leafsim.js'), 'utf8'))(global.window);
const { LeafSheet } = global.window.Lumen, { NX, NJ, N, DT, rest } = LeafSheet.grid, h = 1 / 0.7, out = { h, dt: DT, nx: NX, ny: NJ - 1, cases: {} };
for (const [name, u, v, dx, dy] of [['corner', 0.97, 0.95, 0.75, -0.18], ['edge', 0.97, 0.5, 0.75, 0], ['middle', 0.55, 0.5, 0.4, 0]]) {
  const x0 = new Float32Array(N * 3); let s = 0, X = 0; const at = []; for (let i = 0; i <= NX; i++) { while (s < i / NX) { const d = 1e-4; s += Math.hypot(d, rest(X + d, h) - rest(X, h)); X += d; } at.push(X); }
  for (let n = 0; n < N; n++) { const i = Math.floor(n / NJ), j = n % NJ; x0[n * 3] = at[i]; x0[n * 3 + 1] = j / (NJ - 1) * h; x0[n * 3 + 2] = rest(at[i], h); }
  const m = new LeafSheet(); m.grab(x0, h, u, v); const hand = [], shape = [], p = [0, 0, 0]; let worst = 0; m.at(p); const sx = p[0], sy = p[1], t0 = process.hrtime.bigint(), T = 72;
  for (let k = 1; k <= T; k++) { const e = Math.min(1, k / 54), q = e * e * (3 - 2 * e); m.move(sx - dx * q, sy + dy * h * q, 0.62, 7.5, [0, 0]); m.step(); m.at(p); hand.push(Array.from(m.goal)); worst = Math.max(worst, Math.hypot(p[0] - m.goal[0], p[1] - m.goal[1], p[2] - m.goal[2])); if (k % 4 === 0) shape.push(Array.from(m.x, (a) => +a.toFixed(5))); }
  out.cases[name] = { u, v, hand, shape, slip: worst, ms: Number(process.hrtime.bigint() - t0) / 1e6 / T };
}
fs.writeFileSync(process.argv[2], JSON.stringify(out)); for (const [k, c] of Object.entries(out.cases)) console.log(k, 'slip off the finger', c.slip.toExponential(2), 'page widths;', c.ms.toFixed(3), 'ms per step');
