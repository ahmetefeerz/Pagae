/* Pagae 4.4 - the numbers of a rotating black hole (Kerr metric, mass M = 1, spin 0 <= a < 1). Pure functions, no drawing: the
 * renderer (efspace.js), the panel "Scientific model" and the tests share them.
 *
 * Light paths. With Mino time, u = 1/r and the unit vector n on the sphere, the null geodesics of Kerr become second-order equations
 * without square roots, turning points or poles (E = 1, l = Lz/E, q = Carter/E^2, K = q + l^2):
 *   u'' = -(K - a^2) u + 3 ((l - a)^2 + q) u^2 - 2 a^2 q u^3
 *   n'' = -(K + 2 a^2 nz^2) n + a^2 nz z
 *   w'  = a (2u - a l u^2) / (1 - 2u + a^2 u^2)        the extra turn of space around the axis (frame dragging)
 * The azimuth of Boyer-Lindquist is the angle of n plus w. For a = 0 this is Binet's equation of light. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), cbrt = Math.cbrt, sq = Math.sqrt;
  const horizon = (a) => 1 + sq(1 - a * a);
  /** innermost stable circular orbit, matter turning with the hole (Bardeen, Press, Teukolsky 1972) */
  const isco = (a) => { const z1 = 1 + cbrt(1 - a * a) * (cbrt(1 + a) + cbrt(1 - a)), z2 = sq(3 * a * a + z1 * z1); return 3 + z2 - sq((3 - z1) * (3 + z1 + 2 * z2)); };
  /** radius of the circular light path in the equatorial plane; s = 1 with the turn of the hole, -1 against it */
  const photon = (a, s) => 2 * (1 + Math.cos(2 / 3 * Math.acos(-(s || 1) * a)));
  /** a light path that can circle for ever at radius r: its l and q */
  const circle = (a, r) => (a < 1e-6 ? null : { l: -(r * r * r - 3 * r * r + a * a * r + a * a) / (a * (r - 1)), q: r * r * r * (4 * a * a - r * (r - 3) * (r - 3)) / (a * a * (r - 1) * (r - 1)) });
  /** the camera: an observer that turns with space (ZAMO) at radius r, x = cos of the polar angle */
  function observer(a, r, x) { const s2 = 1 - x * x, S = r * r + a * a * x * x, D = r * r - 2 * r + a * a, A = (r * r + a * a) * (r * r + a * a) - a * a * D * s2; return { S, D, A, s: sq(s2), lapse: sq(S * D / A), omega: 2 * a * r / A, girth: sq(A / S) * sq(s2) }; }
  /** l, q of the light that arrives from the local direction d = [out, down (growing polar angle), along the turn]; E: its energy far
   *  away when it is 1 at the camera */
  function light(a, r, x, d) { const o = observer(a, r, x), E = o.lapse - o.omega * o.girth * d[2], l = -o.girth * d[2] / E, t = sq(o.S) * d[1] / E, q = t * t - a * a * x * x + l * l * x * x / (1 - x * x); return { l, q, E, t, du: -sq(o.S * o.D) * d[0] / E / (r * r), s: o.s }; }
  /** follows light back from the camera. Returns { hit: 'hole' | 'sky', n, w, steps, cross: [{ u, phi }] } */
  function trace(a, r, x, d, o) {
    o = Object.assign({ step: 0.05, max: 4000 }, o); const c = light(a, r, x, d), { l, q } = c, K = q + l * l, a2 = a * a, k1 = -(K - a2), k2 = 3 * ((l - a) * (l - a) + q), k3 = -2 * a2 * q, h = o.step / sq(K + 20), end = 1 / horizon(a) * 0.98;
    let u = 1 / r, v = c.du, n = [c.s, 0, x], m = [c.t * x, -l / c.s, -c.t * c.s], w = 0; const cross = [], F = (n) => { const z = n[2], f = -(K + 2 * a2 * z * z); return [f * n[0], f * n[1], f * z + a2 * z]; }, G = (u) => u * (k1 + u * (k2 + u * k3)), W = (u) => -a * u * (2 - a * l * u) / (1 - 2 * u + a2 * u * u);
    for (let i = 0; i < o.max; i++) {
      // Runge-Kutta-Nystrom, fourth order, three evaluations
      const g1 = G(u), f1 = F(n), ua = u + h / 2 * v + h * h / 8 * g1, na = n.map((y, j) => y + h / 2 * m[j] + h * h / 8 * f1[j]), g2 = G(ua), f2 = F(na), ub = u + h * v + h * h / 2 * g2, nb = n.map((y, j) => y + h * m[j] + h * h / 2 * f2[j]), g3 = G(ub), f3 = F(nb);
      const u1 = u + h * v + h * h / 6 * (g1 + 2 * g2), n1 = n.map((y, j) => y + h * m[j] + h * h / 6 * (f1[j] + 2 * f2[j])); if (u1 >= end) return { hit: 'hole', n: n1, w, steps: i, cross, l, q, E: c.E };
      if (u1 <= 0) { const f = u / (u - u1); return { hit: 'sky', n: n.map((y, j) => y + (n1[j] - y) * f), w: w + W(0) * h * f, steps: i, cross, l, q, E: c.E }; }
      if (n[2] * n1[2] < 0) { const f = n[2] / (n[2] - n1[2]); cross.push({ u: u + (u1 - u) * f, phi: Math.atan2(n[1] + (n1[1] - n[1]) * f, n[0] + (n1[0] - n[0]) * f) + w + W(ua) * h * f }); }
      w += h / 6 * (W(u) + 4 * W(ua) + W(ub)); v += h / 6 * (g1 + 4 * g2 + g3); m = m.map((y, j) => y + h / 6 * (f1[j] + 4 * f2[j] + f3[j])); u = u1; n = n1;
    }
    return { hit: 'lost', n, w, steps: o.max, cross, l, q, E: c.E };
  }
  /** the edge of the shadow as the camera sees it: directions [out, down, along]. From the light paths that circle for ever */
  function edge(a, r, x, count) {
    const o = observer(a, r, x), out = [], N = count || 200; if (a < 1e-3) { const b = sq(27), sn = Math.min(1, b * sq(1 - 2 / r) / r), cs = (r < 3 ? 1 : -1) * sq(1 - sn * sn); for (let i = 0; i < N; i++) { const p = i / N * 2 * Math.PI; out.push([cs, sn * Math.sin(p), sn * Math.cos(p)]); } return out; }
    const r1 = photon(a, 1), r2 = photon(a, -1), up = [], dn = [];
    for (let i = 0; i <= N; i++) { const p = r1 + (r2 - r1) * (0.5 - 0.5 * Math.cos(Math.PI * i / N)), c = circle(a, p), T = c.q + a * a * x * x - c.l * c.l * x * x / (1 - x * x); if (T < 0) continue; const E = o.lapse / (1 - o.omega * c.l), f = -c.l * E / o.girth, t = sq(T) * E / sq(o.S), R = 1 - f * f - t * t, g = sq(Math.max(0, R)) * (r > p ? -1 : 1); up.push([g, -t, f]); dn.push([g, t, f]); }
    return up.concat(dn.reverse());
  }
  /** matter on a circular orbit in the plane: turns per time, and the shift of its light g = seen / sent (far away) */
  const turn = (a, r) => 1 / (r * sq(r) + a);
  const shift = (a, r, l) => { const u = 1 / r, W = turn(a, r); return sq(Math.max(1 - 3 * u + 2 * a * u * sq(u), 1e-6)) / (1 + a * u * sq(u)) / (1 - W * l); };
  /** mass in suns -> kilometres, seconds */
  const RS_KM = 2.95325008, unit = (suns) => ({ rs: RS_KM * suns, m: RS_KM * suns / 2, s: 4.92549095e-6 * suns });
  L.kerr = { horizon, isco, photon, circle, observer, light, trace, edge, turn, shift, unit };
})();
