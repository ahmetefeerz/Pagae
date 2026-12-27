/* Pagae 3.1 - the leaf in the hand. While a finger holds the page, the paper is solved live: a sheet with the weight and the bending
 * stiffness of 80 g paper, bound at the spine, held at exactly the point that was touched. Same model as tools/leaf/paper.py (the
 * fine Blender reference), on a coarse grid that a phone solves in well under a millisecond.
 *  - projective dynamics: edges keep their length; bending is the thin-plate energy. The system matrix never changes, so it is
 *    inverted once per page format; the hand is an exact constraint on top (Schur complement), so the paper cannot slip off the finger;
 *  - where the finger presses, the paper has a natural curvature along the pull: the fold starts there and spreads over the sheet.
 * Units: page widths from the spine, seconds. Nodes are [i along the page width][j from top to bottom]. Twin: LeafSheet.kt. */
(() => {
  'use strict';
  const L = window.Lumen, NX = 10, NY = 10, NI = NX + 1, NJ = NY + 1, N = NI * NJ, F = N - NJ;   // F: nodes that are free (all but the spine)
  const G = 9.81 / 0.147, GAMMA = 0.785 * 0.147 ** 3 / 5e-4, D = G / GAMMA, NU = 0.3, KE = 6.0e4, DT = 1 / 120, INERTIA = 1.5, REACH = 0.96, TAKE = 0.2;
  const id = (i, j) => i * NJ + j, clamp = (v, a, b) => Math.min(Math.max(v, a), b);

  function invert(A, n) {   // symmetric positive definite, in place by Gauss-Jordan
    for (let k = 0; k < n; k++) {
      const p = 1 / A[k * n + k]; A[k * n + k] = 1;
      for (let j = 0; j < n; j++) A[k * n + j] *= p;
      for (let i = 0; i < n; i++) { if (i === k) continue; const f = A[i * n + k]; if (!f) continue; A[i * n + k] = 0; for (let j = 0; j < n; j++) A[i * n + j] -= f * A[k * n + j]; }
    }
    return A;
  }

  /** everything that depends only on the page format h (height in page widths) */
  function plate(h) {
    const dx = 1 / NX, dy = h / NY, area = new Float64Array(N), K = new Float64Array(N * N), ea = [], eb = [], el = [];
    for (let i = 0; i < NI; i++) for (let j = 0; j < NJ; j++) area[id(i, j)] = (i === 0 || i === NX ? 0.5 : 1) * (j === 0 || j === NY ? 0.5 : 1) * dx * dy;
    const edge = (a, b, l) => { ea.push(a); eb.push(b); el.push(l); }, q = Math.hypot(dx, dy);
    for (let i = 0; i < NI; i++) for (let j = 0; j < NJ; j++) { if (i < NX) edge(id(i, j), id(i + 1, j), dx); if (j < NY) edge(id(i, j), id(i, j + 1), dy); if (i < NX && j < NY) { edge(id(i, j), id(i + 1, j + 1), q); edge(id(i + 1, j), id(i, j + 1), q); } }
    const outer = (n1, w1, n2, w2, c) => { for (let a = 0; a < n1.length; a++) for (let b = 0; b < n2.length; b++) K[n1[a] * N + n2[b]] += c * w1[a] * w2[b]; };
    const xx = [1, -2, 1].map((v) => v / (dx * dx)), yy = [1, -2, 1].map((v) => v / (dy * dy)), xy = [1, -1, -1, 1].map((v) => v / (dx * dy));
    for (let i = 0; i < NI; i++) for (let j = 0; j < NJ; j++) {
      const c = D * area[id(i, j)], X = i > 0 && i < NX ? [id(i - 1, j), id(i, j), id(i + 1, j)] : [], Y = j > 0 && j < NY ? [id(i, j - 1), id(i, j), id(i, j + 1)] : [];
      outer(X, xx, X, xx, c); outer(Y, yy, Y, yy, c); if (X.length && Y.length) { outer(X, xx, Y, yy, c * NU); outer(Y, yy, X, xx, c * NU); }
      if (i < NX && j < NY) { const Q = [id(i, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1)]; outer(Q, xy, Q, xy, D * dx * dy * 2 * (1 - NU)); }
    }
    for (let e = 0; e < ea.length; e++) { const a = ea[e], b = eb[e]; K[a * N + a] += KE; K[b * N + b] += KE; K[a * N + b] -= KE; K[b * N + a] -= KE; }
    for (let a = 0; a < N; a++) K[a * N + a] += area[a] * INERTIA / (DT * DT);
    const A = new Float64Array(F * F), S = new Float64Array(F * NJ);
    for (let a = 0; a < F; a++) { for (let b = 0; b < F; b++) A[a * F + b] = K[(a + NJ) * N + b + NJ]; for (let s = 0; s < NJ; s++) S[a * NJ + s] = K[(a + NJ) * N + s]; }
    return { h, dx, dy, area, inv: Float32Array.from(invert(A, F)), S, ea: Uint16Array.from(ea), eb: Uint16Array.from(eb), el: Float32Array.from(el) };
  }
  let cached = null;
  const plateFor = (h) => (cached && Math.abs(cached.h - h) < 1e-4 ? cached : (cached = plate(h)));

  /** the height of a resting page at x (the shader's page, tools/leaf/paper.py rest_curve) */
  const BEND = 0.062;
  function rest(x, h) { const a = Math.abs(x), d = a / h, o = a < 1 ? (1 - a) / h : 0; return h * BEND * ((1 - Math.exp(-d / 0.07)) - 0.9 * d * d - 0.42 * Math.exp(-o / 0.04)); }

  class LeafSheet {
    constructor() {
      this.x = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.q = new Float32Array(N * 3); this.r = new Float32Array(N * 3); this.y = new Float32Array(N * 3); this.nrm = new Float32Array(N * 3);
      this.gn = new Uint16Array(4); this.gw = new Float32Array(4); this.W = new Float32Array(F); this.goal = new Float64Array(3); this.want = new Float64Array(3); this.fold = new Float64Array(3); this.iters = 9; this.acc = 0; this.held = false;
    }
    /** takes the resting leaf [x0] (nodes as this.x) of a page of height h, touched at material point (u, v), both 0..1 */
    grab(x0, h, u, v) {
      const P = (this.P = plateFor(h)); this.x.set(x0); this.v.fill(0); this.acc = 0; this.u = clamp(u, 0.12, 1); this.w = clamp(v, 0, 1); this.held = true; this.speed = 1; this.t = 0; this.reach = 1; this.last = null;
      const a = this.u * NX, b = this.w * NY, i = Math.min(Math.floor(a), NX - 1), j = Math.min(Math.floor(b), NY - 1), f = a - i, g = b - j;
      this.gn.set([id(i, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1)]); this.gw.set([(1 - f) * (1 - g), f * (1 - g), (1 - f) * g, f * g]);
      this.W.fill(0); for (let k = 0; k < 4; k++) { const m = this.gn[k] - NJ; if (m < 0) continue; for (let n = 0; n < F; n++) this.W[n] += this.gw[k] * P.inv[n * F + m]; }
      let s = 0; for (let k = 0; k < 4; k++) if (this.gn[k] >= NJ) s += this.gw[k] * this.W[this.gn[k] - NJ]; this.s = 1 / s;
      this.at(this.goal); this.want.set(this.goal);
      // where the finger presses: the nodes around it and how strongly the paper wants to curl there
      const R = 0.13; this.press = []; for (let n = NJ; n < N; n++) { const di = Math.floor(n / NJ) / NX - this.u, dj = (n % NJ) * P.dy - this.w * h, w = Math.exp(-(di * di + dj * dj) / (2 * R * R)); const ii = Math.floor(n / NJ), jj = n % NJ; if (w > 0.05 && ii < NX && jj > 0 && jj < NY) this.press.push([n, w]); }
    }
    /** where the held point of the paper is */
    at(out) { out[0] = out[1] = out[2] = 0; for (let k = 0; k < 4; k++) for (let c = 0; c < 3; c++) out[c] += this.gw[k] * this.x[this.gn[k] * 3 + c]; return out; }
    /** how far the paper lets the held point go at height y: the square of the largest distance from the spine line */
    span(y) { const h = this.P.h, y0 = this.w * h; let m = 9; for (let j = 0; j < NJ; j++) { const s = j * this.P.dy, d2 = this.u * this.u + (s - y0) * (s - y0); m = Math.min(m, d2 * this.reach * this.reach - (y - s) * (y - s)); } return m; }
    /** the hand moves to x, y (page widths); lift 0..1 is how taut it keeps the sheet; curl is the natural curvature under the finger */
    move(x, y, lift, curl, ray) {
      this.last = [x, y, lift, curl, ray]; const h = this.P.h, y0 = this.w * h, e = Math.min(this.t / TAKE, 1); let z = 0, X = x, Y = y, top = 0; const k = e * e * (3 - 2 * e); lift *= k; this.reach = 1 - (1 - REACH) * k;   // the fingers first take hold, then lift: without this the sheet is kicked up and runs ahead of the hand
      const put = (at) => {                                              // the finger is on the glass, the paper above the book: the point on the line of sight at this height
        X = x + ray[0] * at; Y = clamp(y + ray[1] * at, -0.35 * h, 1.35 * h); let m = this.span(Y);
        for (let t = 0; m < 1e-4 && t < 24; t++) { Y += (y0 - Y) * 0.2; m = this.span(Y); }                     // further than the paper reaches: it stays taut
        const r = Math.sqrt(Math.max(m, 1e-4)); X = clamp(X, -r, r); top = Math.sqrt(Math.max(r * r - X * X, 0)); return Math.max(rest(X, h), lift * top);
      };
      let lo = 0, hi = 1.2; for (let i = 0; i < 16; i++) { const at = (lo + hi) / 2; if (put(at) > at) lo = at; else hi = at; }   // halving always settles; repeating z = put(z) could swing for ever and leave the paper beside the finger
      put(lo); z = Math.max(rest(X, h), Math.min(lo, top));
      this.want[0] = X; this.want[1] = Y; this.want[2] = z;
      const dx = this.u - X, dy = y0 - Y, l = Math.hypot(dx, dy); if (l > 1e-3) { const k = curl * clamp(l / 0.45, 0, 1); this.fold[0] = k * dx * dx / (l * l); this.fold[1] = k * dy * dy / (l * l); this.fold[2] = k * dx * dy / (l * l); } else this.fold.fill(0);
    }
    normals() {
      const x = this.x, n = this.nrm;
      for (let i = 0; i < NI; i++) for (let j = 0; j < NJ; j++) {
        const a = id(Math.min(i + 1, NX), j) * 3, b = id(Math.max(i - 1, 0), j) * 3, c = id(i, Math.min(j + 1, NY)) * 3, d = id(i, Math.max(j - 1, 0)) * 3, o = id(i, j) * 3;
        const ux = x[a] - x[b], uy = x[a + 1] - x[b + 1], uz = x[a + 2] - x[b + 2], vx = x[c] - x[d], vy = x[c + 1] - x[d + 1], vz = x[c + 2] - x[d + 2];
        const p = uy * vz - uz * vy, q = uz * vx - ux * vz, r = ux * vy - uy * vx, l = 1 / Math.max(Math.hypot(p, q, r), 1e-9); n[o] = p * l; n[o + 1] = q * l; n[o + 2] = r * l;
      }
    }
    step() {
      this.t += DT; if (this.held && this.last && this.t < TAKE + 2 * DT) this.move(...this.last);   // the grip closes even when the finger rests
      const { x, v, q, r, y, nrm } = this, P = this.P, h = P.h, mdt = INERTIA / (DT * DT), inv = P.inv; this.normals();
      for (let c = 0; c < 3; c++) this.goal[c] += (this.want[c] - this.goal[c]) * 0.62;                          // a hand has no infinite acceleration
      for (let n = 0; n < N; n++) {
        const o = n * 3; let vn = v[o] * nrm[o] + v[o + 1] * nrm[o + 1] + v[o + 2] * nrm[o + 2]; const gap = Math.max(x[o + 2] - rest(x[o], h), 0), f = Math.min((1.8 * Math.abs(vn) * Math.pow(1 + 0.10 / (gap + 0.03), 1.5) + 2.2) * DT / INERTIA, 0.9); vn *= f;
        for (let c = 0; c < 3; c++) { v[o + c] = (v[o + c] - vn * nrm[o + c]) * 0.985; if (c === 2) v[o + 2] -= G * DT / INERTIA; q[o + c] = n < NJ ? x[o + c] : x[o + c] + v[o + c] * DT; y[o + c] = q[o + c] * P.area[n] * mdt; }
      }
      // the natural curvature under the finger, as a force along the normal of the sheet
      const [kx, ky, kxy] = this.fold; if (this.held && kx + ky > 1e-6) for (const [n, w] of this.press) {
        const c = D * P.area[n] * w, a = c * kx / (P.dx * P.dx), b = c * ky / (P.dy * P.dy), t = c * kxy * 0.5 / (P.dx * P.dy), o = n * 3;
        for (let e = 0; e < 3; e++) { const m = nrm[o + e]; y[(n - NJ) * 3 + e] += a * m; y[(n + NJ) * 3 + e] += a * m; y[(n - 1) * 3 + e] += b * m; y[(n + 1) * 3 + e] += b * m; y[o + e] -= 2 * (a + b) * m; y[(n + NJ + 1) * 3 + e] += t * m; y[(n - NJ - 1) * 3 + e] += t * m; y[(n + NJ - 1) * 3 + e] -= t * m; y[(n - NJ + 1) * 3 + e] -= t * m; }
      }
      const { ea, eb, el, S } = P, E = ea.length;
      for (let n = 0; n < F; n++) for (let c = 0; c < 3; c++) { let s = 0; for (let j = 0; j < NJ; j++) s += S[n * NJ + j] * x[j * 3 + c]; y[(n + NJ) * 3 + c] -= s; }
      for (let it = 0; it < this.iters; it++) {
        r.set(y);
        for (let e = 0; e < E; e++) { const a = ea[e] * 3, b = eb[e] * 3, d0 = q[b] - q[a], d1 = q[b + 1] - q[a + 1], d2 = q[b + 2] - q[a + 2], k = KE * el[e] / Math.sqrt(d0 * d0 + d1 * d1 + d2 * d2 + 1e-18); r[b] += d0 * k; r[b + 1] += d1 * k; r[b + 2] += d2 * k; r[a] -= d0 * k; r[a + 1] -= d1 * k; r[a + 2] -= d2 * k; }
        for (let n = 0; n < F; n++) { let a = 0, b = 0, c = 0; const m = n * F; for (let k = 0, o = NJ * 3; k < F; k++, o += 3) { const w = inv[m + k]; a += w * r[o]; b += w * r[o + 1]; c += w * r[o + 2]; } const o = (n + NJ) * 3; q[o] = a; q[o + 1] = b; q[o + 2] = c; }
        if (this.held) for (let c = 0; c < 3; c++) { let s = 0; for (let k = 0; k < 4; k++) s += this.gw[k] * q[this.gn[k] * 3 + c]; const f = (this.goal[c] - s) * this.s; for (let n = 0; n < F; n++) q[(n + NJ) * 3 + c] += this.W[n] * f; }
        for (let n = NJ; n < N; n++) { const z = rest(q[n * 3], h); if (q[n * 3 + 2] < z) q[n * 3 + 2] = z; }
      }
      this.v.fill(0, 0, NJ * 3);   // the bound edge does not move, or it would leave the hand with the speed gravity has given it
      let top = 0; for (let n = NJ; n < N; n++) { const o = n * 3, touch = q[o + 2] <= rest(q[o], h) + 1e-5; for (let c = 0; c < 3; c++) { const w = (q[o + c] - x[o + c]) / DT; v[o + c] = touch ? (c === 2 ? 0 : w * 0.6) : w; x[o + c] = q[o + c]; top = Math.max(top, Math.abs(w)); } }
      this.speed = top;
    }
    update(dt) { this.acc = Math.min(this.acc + dt, 4 * DT); let n = 0; while (this.acc >= DT * 0.999) { this.step(); this.acc -= DT; n++; } return n; }
  }
  L.LeafSheet = LeafSheet; L.LeafSheet.grid = { NX, NY, NI, NJ, N, DT, rest, plateFor };
})();
