// Small path kit: a closed outline of lines / cubic curves whose corners are rounded by trimming both sides and joining them with a circular arc.
const n2 = (v) => String(+v.toFixed(2));
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const split = (c, t) => { const [p0, p1, p2, p3] = c, a = lerp(p0, p1, t), b = lerp(p1, p2, t), d = lerp(p2, p3, t), e = lerp(a, b, t), f = lerp(b, d, t), g = lerp(e, f, t); return [[p0, a, e, g], [g, f, d, p3]]; };
const at = (c, t) => split(c, t)[0][3], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const cut = (c, r) => { let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (dist(at(c, m), c[0]) < r) lo = m; else hi = m; } return lo; };
/**
 * nodes: [{ p: [x, y], r: trim length of the corner, c: [c1, c2] control points of the curve that leaves this node (none: a line) }]
 * Returns an SVG path in absolute commands. [k, dx, dy]: scale, then shift.
 */
export function outline(nodes, k = 1, dx = 0, dy = 0) {
  const N = nodes.length, seg = nodes.map((a, i) => { const b = nodes[(i + 1) % N]; return a.c ? [a.p, a.c[0], a.c[1], b.p] : [a.p, lerp(a.p, b.p, 1 / 3), lerp(a.p, b.p, 2 / 3), b.p]; });
  const T = seg.map((s, i) => { const a = nodes[i].r || 0, b = nodes[(i + 1) % N].r || 0; let c = s; if (a) c = split(c, cut(c, a))[1]; if (b) { const rev = [...c].reverse(); c = split(c, 1 - cut(rev, b))[0]; } return c; });
  const P = (p) => `${n2(p[0] * k + dx)} ${n2(p[1] * k + dy)}`; let d = `M${P(T[0][0])}`;
  T.forEach((s, i) => { const nx = T[(i + 1) % N], nd = nodes[(i + 1) % N]; d += nodes[i].c ? `C${P(s[1])} ${P(s[2])} ${P(s[3])}` : `L${P(s[3])}`;
    if (nd.r) { const u = [nd.p[0] - s[3][0], nd.p[1] - s[3][1]], v = [nx[0][0] - nd.p[0], nx[0][1] - nd.p[1]], f = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v))))) || 0.01, h = (4 / 3) * Math.tan(f / 4) / Math.tan(f / 2), a = lerp(s[3], nd.p, h), b = lerp(nx[0], nd.p, h); d += `C${P(a)} ${P(b)} ${P(nx[0])}`; } });
  return d + 'Z';
}
