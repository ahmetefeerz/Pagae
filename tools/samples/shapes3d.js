/* The two models that are made from plain geometry instead of Blender: media/dna.glb and media/bridge.glb.
 *   node tools/samples/shapes3d.js
 * Every node is one layer (one colour), so the documents can show and hide it by name. Lengths of the DNA are true to B-DNA: 10.5 base
 * pairs a turn, 0.34 nm from one to the next, 2 nm wide, and a minor groove of about 130 degrees. */
'use strict';
const fs = require('fs'), path = require('path'), TAU = Math.PI * 2;
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** collects triangles of one colour */
class Mesh {
  constructor(name, color, o = {}) { Object.assign(this, { name, color, o, p: [], n: [], i: [] }); }
  v(p, n) { this.p.push(...p); this.n.push(...n); return this.p.length / 3 - 1; }
  /** a round bar along the points; several points make one smooth tube */
  tube(pts, r, seg = 8, closed = true) {
    let up = Math.abs(unit(sub(pts[1], pts[0]))[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const rings = [];
    pts.forEach((c, k) => { const t = unit(sub(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(k - 1, 0)])), s = unit(cross(t, up)), u = cross(s, t); up = u; const ring = []; for (let j = 0; j < seg; j++) { const a = TAU * j / seg, n = add(s.map((q) => q * Math.cos(a)), u, Math.sin(a)); ring.push(this.v(add(c, n, r), n)); } rings.push(ring); });
    for (let k = 0; k + 1 < rings.length; k++) for (let j = 0; j < seg; j++) { const a = rings[k][j], b = rings[k][(j + 1) % seg], c = rings[k + 1][j], d = rings[k + 1][(j + 1) % seg]; this.i.push(a, b, c, b, d, c); }
    if (closed) for (const [k, f] of [[0, -1], [pts.length - 1, 1]]) { const t = unit(sub(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(k - 1, 0)])).map((q) => q * f), m = this.v(pts[k], t), ring = rings[k].map((q) => this.v(this.p.slice(q * 3, q * 3 + 3), t)); for (let j = 0; j < seg; j++) f > 0 ? this.i.push(m, ring[j], ring[(j + 1) % seg]) : this.i.push(m, ring[(j + 1) % seg], ring[j]); }
    return this;
  }
  ball(c, r, seg = 10) { const h = seg >> 1, at = []; for (let a = 0; a <= h; a++) { at.push([]); for (let b = 0; b <= seg; b++) { const f = Math.PI * a / h, g = TAU * b / seg, n = [Math.sin(f) * Math.cos(g), Math.cos(f), Math.sin(f) * Math.sin(g)]; at[a].push(this.v(add(c, n, r), n)); } } for (let a = 0; a < h; a++) for (let b = 0; b < seg; b++) this.i.push(at[a][b], at[a][b + 1], at[a + 1][b], at[a][b + 1], at[a + 1][b + 1], at[a + 1][b]); return this; }
  box(c, s) { for (const [ax, f] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const n = [0, 0, 0]; n[ax] = f; const u = [0, 0, 0], v = [0, 0, 0]; u[(ax + 1) % 3] = 1; v[(ax + 2) % 3] = f; const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => this.v(c.map((w, k) => w + (n[k] + u[k] * a + v[k] * b) * s[k] / 2), n)); this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]); } return this; }
}
const lin = (h) => [1, 3, 5].map((k) => { const v = parseInt(h.slice(k, k + 2), 16) / 255; return +(v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).toFixed(4); });
function glb(file, meshes) {
  const g = { asset: { version: '2.0', generator: 'Pagae shapes3d.js' }, scene: 0, scenes: [{ nodes: meshes.map((_, k) => k) }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] }, parts = []; let at = 0;
  const put = (buf, target) => { g.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: buf.length, target }); const pad = (4 - buf.length % 4) % 4; parts.push(buf, Buffer.alloc(pad)); at += buf.length + pad; return g.bufferViews.length - 1; };
  for (const m of meshes) {
    const n = m.p.length / 3; if (n > 65535) throw new Error(m.name + ' has too many points'); const lo = [0, 1, 2].map((k) => Infinity), hi = lo.map((x) => -x), p = new Float32Array(m.p); for (let k = 0; k < p.length; k++) { lo[k % 3] = Math.min(lo[k % 3], p[k]); hi[k % 3] = Math.max(hi[k % 3], p[k]); }
    const a = g.accessors.length; g.accessors.push({ bufferView: put(Buffer.from(p.buffer), 34962), componentType: 5126, count: n, type: 'VEC3', min: lo, max: hi }, { bufferView: put(Buffer.from(new Float32Array(m.n.map((v) => +v.toFixed(3))).buffer), 34962), componentType: 5126, count: n, type: 'VEC3' }, { bufferView: put(Buffer.from(new Uint16Array(m.i).buffer), 34963), componentType: 5123, count: m.i.length, type: 'SCALAR' });
    g.materials.push({ name: m.name, pbrMetallicRoughness: { baseColorFactor: [...lin(m.color), 1], metallicFactor: m.o.metal || 0, roughnessFactor: m.o.rough || 0.45 } }); g.meshes.push({ primitives: [{ attributes: { POSITION: a, NORMAL: a + 1 }, indices: a + 2, material: g.materials.length - 1 }] }); g.nodes.push({ name: m.name, mesh: g.meshes.length - 1 });
  }
  g.buffers.push({ byteLength: at }); let j = Buffer.from(JSON.stringify(g)); j = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]); const head = Buffer.alloc(20), mid = Buffer.alloc(8); head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + j.length + at, 8); head.writeUInt32LE(j.length, 12); head.write('JSON', 16); mid.writeUInt32LE(at, 0); mid.write('BIN\0', 4);
  const out = path.join(__dirname, 'media', file); fs.writeFileSync(out, Buffer.concat([head, j, mid, ...parts])); console.log(file, (fs.statSync(out).size / 1024).toFixed(0) + ' KB', meshes.reduce((s, m) => s + m.i.length / 3, 0) + ' triangles', meshes.map((m) => m.name).join(', '));
}

// --- DNA: 1 unit = 1 nm
{
  const seq = 'ATGGCTTACGATCCGTAAGCTG', N = seq.length, rise = 0.34, turn = TAU / 10.5, R = 0.94, groove = 130 * Math.PI / 180, y0 = -(N - 1) * rise / 2, pt = (k, s, r = R) => { const a = -(k * turn + (s ? groove : 0)); return [r * Math.cos(a), y0 + k * rise, r * Math.sin(a)]; };
  const s1 = new Mesh('Strand1', '#2f6fd0'), s2 = new Mesh('Strand2', '#7b4fc4'), sugar = new Mesh('Sugars', '#c3ccd8'), B = { A: new Mesh('A', '#e2483d'), T: new Mesh('T', '#f2b233'), G: new Mesh('G', '#2fa36b'), C: new Mesh('C', '#3aa7c9') }, bond = new Mesh('Bonds', '#f4f6fa', { rough: 0.7 }), pair = { A: 'T', T: 'A', G: 'C', C: 'G' };
  [s1, s2].forEach((m, s) => { const pts = []; for (let k = -0.6; k <= N - 0.4 + 1e-6; k += 0.2) pts.push(pt(k, s)); m.tube(pts, 0.1, 8); });
  for (let k = 0; k < N; k++) { const a = pt(k, 0), b = pt(k, 1), big = 'AG'.includes(seq[k]), cut = big ? 0.56 : 0.4, m1 = add(a, sub(b, a), cut), m2 = add(a, sub(b, a), cut + 0.05); sugar.ball(a, 0.135, 8); sugar.ball(b, 0.135, 8); B[seq[k]].tube([a, m1], 0.075, 7); B[pair[seq[k]]].tube([m2, b], 0.075, 7);
    const n = 'GC'.includes(seq[k]) ? 3 : 2, d = unit(sub(b, a)), side = unit(cross(d, [0, 1, 0])); for (let q = 0; q < n; q++) { const o = side.map((v) => v * (q - (n - 1) / 2) * 0.05); bond.tube([add(m1, o), add(m2, o)], 0.012, 4, false); } }
  glb('dna.glb', [s1, s2, sugar, B.A, B.T, B.G, B.C, bond]);
}
// --- a suspension bridge: 1 unit = 100 m, main span 10, side spans 3.4
{
  const S = 5, E = 8.4, W = 0.24, top = 1.55, deckY = 0.28, low = deckY + 0.09, sag = top - low, y = (x) => { const a = Math.abs(x); if (a <= S) return low + sag * (x / S) ** 2; const u = (a - S) / (E - S); return top + (deckY - top) * u - 0.22 * u * (1 - u) * 2; };
  const deck = new Mesh('Deck', '#5b6675', { rough: 0.7 }), road = new Mesh('Road', '#39414c', { rough: 0.9 }), towers = new Mesh('Towers', '#c8402f'), cables = new Mesh('Cables', '#e9b03b'), hang = new Mesh('Hangers', '#b9c2cd'), anchor = new Mesh('Anchors', '#9b8f80', { rough: 0.9 }), water = new Mesh('Water', '#3f86b5', { rough: 0.25 });
  deck.box([0, deckY - 0.035, 0], [E * 2, 0.07, W * 2 + 0.14]); road.box([0, deckY + 0.006, 0], [E * 2, 0.012, W * 2 - 0.08]);
  for (const s of [-1, 1]) { for (const z of [-W, W]) towers.box([s * S, (top - 0.5) / 2 + 0.02, z], [0.13, top + 0.5 + 0.06, 0.1]); for (const h of [0.12, 0.85, 1.42]) towers.box([s * S, h, 0], [0.1, 0.1, W * 2]); anchor.box([s * (E + 0.14), deckY - 0.28, 0], [0.7, 0.62, 0.86]); anchor.box([s * S, -0.44, 0], [0.5, 0.16, 0.86]); }
  for (const z of [-W, W]) { const pts = []; for (let x = -E; x <= E + 1e-6; x += 0.2) pts.push([x, y(x), z]); cables.tube(pts, 0.03, 7); for (let x = -8; x <= 8.01; x += 0.25) if (Math.abs(Math.abs(x) - S) > 0.1 && y(x) > deckY + 0.05) hang.tube([[x, deckY, z], [x, y(x), z]], 0.009, 4, false); }
  water.box([0, -0.5, 0], [E * 2 + 1.4, 0.03, 3.2]); glb('bridge.glb', [deck, road, towers, cables, hang, anchor, water]);
}
