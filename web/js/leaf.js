/* Pagae 3.1 - a real leaf turns. The motion is not drawn by hand: a sheet of 80 g paper, bound at the spine, was simulated with its
 * real weight and stiffness, lifted, let go and falling through air onto the other block (tools/leaf). leafdata.js holds that
 * surface over time; here it is played (tap, key), scrubbed by the finger (drag) and lit.
 *  - LeafController: where in the turn the leaf is. The native book has the same one (Leaf.kt). While a finger holds the page the
 *    paper is solved live (leafsim.js), held at the very point that was touched; let go, it flows back into the simulated turn.
 *  - the leaf shader: one mesh, both sides, exactly the resting page at the start and at the end, so nothing jumps.
 *  - the light on the pages below: the shadow the lamp throws past the edge of the leaf and the sky it hides. */
(() => {
  'use strict';
  const L = window.Lumen, D = L.LEAF_DATA, SH = window.LUMEN_SHADERS, S = L.CurlState, smooth = L.smoothstep;
  const NU = D.nu, NV = D.nv, K = D.k, N3 = NU * NV * 3, EDGE = 9, SG = L.LeafSheet.grid, NI = SG.NI, NJ = SG.NJ, X3 = SG.N * 3, CU = NI + 2, CV = NJ + 2, C3 = CU * CV * 3, clamp = (v, a, b) => Math.min(Math.max(v, a), b), lerp = (a, b, t) => a + (b - a) * t;
  const TAB = (() => { const b = atob(D.data), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); const q = new Int16Array(u.buffer), f = new Float32Array(q.length); for (let i = 0; i < q.length; i++) f[i] = q[i] * D.scale; return f; })();
  const row = new Array(NV);
  function basis(t, n) { const m = n - 3, x = clamp(t, 0, 1) * m, i = Math.min(Math.floor(x), m - 1), f = x - i; return [i, [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6]]; }

  /** the control points at phase p (0 the page lies still .. 1 it has landed) for a leaf held at height v (0 top .. 1 bottom) */
  function shape(out, p, v) {
    const x = clamp(p, 0, 1) * (K - 1), k = Math.min(Math.floor(x), K - 2), f = x - k, side = v - 0.5, w = clamp(Math.abs(side) / 0.38, 0, 1), flip = side < 0;
    const f2 = f * f, f3 = f2 * f, h = [(-f3 + 2 * f2 - f) / 2, (3 * f3 - 5 * f2 + 2) / 2, (-3 * f3 + 4 * f2 + f) / 2, (f3 - f2) / 2], ks = [Math.max(0, k - 1), k, k + 1, Math.min(K - 1, k + 2)];
    out.fill(0);
    for (let g = 0; g < 2; g++) {
      const wg = g ? 1 - w : w; if (wg <= 0) continue;
      for (let q = 0; q < 4; q++) {
        const c = wg * h[q]; if (!c) continue; const o = (g * K + ks[q]) * N3;
        for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = (i * NV + j) * 3, b = o + (i * NV + (flip ? NV - 1 - j : j)) * 3; out[a] += c * TAB[b]; out[a + 1] += (flip ? -c : c) * TAB[b + 1]; out[a + 2] += c * TAB[b + 2]; }
      }
    }
    return out;
  }
  // The table has ${NU} x ${NV} control points, the paper in the hand NI x NJ nodes. Both are shown as one spline with CU x CV control points
  // that passes through the nodes: FIT turns nodes into control points, UP the table into control points, AT the table into nodes.
  const rows = (n, m) => { const B = new Float32Array(n * m); for (let i = 0; i < n; i++) { const [k, b] = basis(i / (n - 1), m); for (let q = 0; q < 4; q++) B[i * m + k + q] = b[q]; } return B; };
  function fit(n) {   // natural cubic spline through n nodes: (c0 + 4 c1 + c2) / 6 = node, no curvature at the ends
    const m = n + 2, A = Array.from({ length: m }, () => new Float64Array(2 * m)); for (let i = 0; i < n; i++) { A[i + 1][i] = A[i + 1][i + 2] = 1 / 6; A[i + 1][i + 1] = 4 / 6; } A[0][0] = A[0][2] = A[m - 1][m - 1] = A[m - 1][m - 3] = 1; A[0][1] = A[m - 1][m - 2] = -2;
    for (let i = 0; i < m; i++) A[i][m + i] = 1;
    for (let k = 0; k < m; k++) { let p = k; for (let i = k; i < m; i++) if (Math.abs(A[i][k]) > Math.abs(A[p][k])) p = i; [A[k], A[p]] = [A[p], A[k]]; const d = A[k][k]; for (let j = 0; j < 2 * m; j++) A[k][j] /= d; for (let i = 0; i < m; i++) if (i !== k && A[i][k]) { const f = A[i][k]; for (let j = 0; j < 2 * m; j++) A[i][j] -= f * A[k][j]; } }
    const R = new Float32Array(m * n); for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) R[i * n + j] = A[i][m + j + 1]; return R;
  }
  const mul = (a, b, n, k, m) => { const o = new Float32Array(n * m); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { let t = 0; for (let q = 0; q < k; q++) t += a[i * k + q] * b[q * m + j]; o[i * m + j] = t; } return o; };
  const ATU = rows(NI, NU), ATV = rows(NJ, NV), FU = fit(NI), FV = fit(NJ), UPU = mul(FU, ATU, CU, NI, NU), UPV = mul(FV, ATV, CV, NJ, NV), tmp = new Float32Array(CU * NJ * 3);
  /** out = U . src . V^T for every coordinate: a surface resampled in both directions */
  function both(out, src, U, V, n, k, m, l) {
    for (let i = 0; i < n; i++) for (let j = 0; j < l; j++) { let a = 0, b = 0, c = 0; for (let q = 0; q < k; q++) { const w = U[i * k + q], o = (q * l + j) * 3; if (w) { a += w * src[o]; b += w * src[o + 1]; c += w * src[o + 2]; } } const o = (i * l + j) * 3; tmp[o] = a; tmp[o + 1] = b; tmp[o + 2] = c; }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { let a = 0, b = 0, c = 0; for (let q = 0; q < l; q++) { const w = V[j * l + q], o = (i * l + q) * 3; if (w) { a += w * tmp[o]; b += w * tmp[o + 1]; c += w * tmp[o + 2]; } } const o = (i * m + j) * 3; out[o] = a; out[o + 1] = b; out[o + 2] = c; }
    return out;
  }
  /** x, y shift and z of the table's leaf at the material point (u, v) */
  function pointAt(c, u, v, out) { const [i, bu] = basis(u, NU), [j, bv] = basis(v, NV); out[0] = out[1] = out[2] = 0; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { const w = bu[a] * bv[b], o = ((i + a) * NV + j + b) * 3; out[0] += w * c[o]; out[1] += w * c[o + 1]; out[2] += w * c[o + 2]; } return out; }
  /** x and z of the free edge at height v */
  function edgeAt(c, v) { const [j, b] = basis(v, NV); let x = 0, z = 0; for (let q = 0; q < 3; q++) { const wu = q === 1 ? 4 / 6 : 1 / 6; for (let r = 0; r < 4; r++) { const a = ((NU - 3 + q) * NV + j + r) * 3; x += wu * b[r] * c[a]; z += wu * b[r] * c[a + 2]; } } return [x, z]; }

  const FLICK = 1.8, COMPLETE = 0.30, SECONDS = D.seconds, SOFT = 0.10;   // SOFT: over the last tenth the air under the sheet lets it down
  const LIFT = 0.62, CURL = 7.5, EASE = 15;   // how taut a hand keeps the sheet, the curvature under the finger (1 / page widths), how fast the paper leaves the hand (1 / s)
  const Q_ITER = { ultra: 12, high: 10, normal: 9, low: 7, lite: 6 };
  class LeafController {
    constructor(quality = 'high') {
      this.a = { state: S.IDLE, progress: 0, forward: true }; this.aspect = 1; this.edgeRight = true; this.p = 0; this.v = 0.82; this.duration = SECONDS; this.t = 0; this.velocity = 0; this.setQuality(quality);
      this.c = new Float32Array(N3); this.c0 = new Float32Array(N3); this.c1 = new Float32Array(N3); this.edge = new Float32Array(EDGE * 2); this.sv = -1; this.xs = new Float32Array(K);
      this.out = new Float32Array(C3); this.u0 = new Float32Array(C3); this.u1 = new Float32Array(C3); this.n = new Float32Array(X3); this.res = new Float32Array(X3); this.rv = new Float32Array(X3); this.rc = new Float32Array(C3); this.gu = 1; this.gv = 0.82; this.pt3 = [0, 0, 0];
      this.sheet = null; this.live = false; this.free = false; this.press = 0; this.cost = 0; this.slow = 0; this.solver = true;
    }
    setQuality(q) { this.quality = q; this.profile = L.PROFILES[q] || L.PROFILES.normal; }
    /** true while the paper under a finger that does not move has come to rest: there is nothing new to draw */
    get still() { return this.a.state === S.DRAGGING && this.live && this.sheet.speed < 0.02 && Math.abs(this.pt - this.p) < 1e-3 && this.press > 0.99; }
    get state() { return this.a.state; }
    get active() { return this.a.state !== S.IDLE; }
    get busy() { return this.a.state === S.DRAGGING || this.a.state === S.SNAPPING || this.a.state === S.COMPLETING; }
    /** what depends on the height the leaf is held at: its first and last shape, and where its edge is at each moment */
    _hold(v) {
      v = clamp(v, 0.04, 0.96); if (Math.abs(v - this.sv) < 0.004) return; this.sv = v; shape(this.c0, 0, v); shape(this.c1, 1, v); both(this.u0, this.c0, UPU, UPV, CU, NU, CV, NV); both(this.u1, this.c1, UPU, UPV, CU, NU, CV, NV);
      let last = 9; for (let k = 0; k < K; k++) { const x = Math.min(pointAt(shape(this.c, k / (K - 1), v), this.gu, v, this.pt3)[0], last - 1e-4); this.xs[k] = last = x; }
    }
    /** the moment of the turn at which the held point of the paper is at x (page widths from the spine, beyond it negative) */
    _phaseAt(x) { const e = this.xs; if (x >= e[0]) return 0; let a = 0, b = K - 1; if (x <= e[b]) return 1; while (b - a > 1) { const m = (a + b) >> 1; if (e[m] > x) a = m; else b = m; } return (a + (e[a] - x) / (e[a] - e[b])) / (K - 1); }
    _fromSpine(x) { return (this.edgeRight ? x : this.aspect - x) / Math.max(this.aspect, 1e-6); }
    /** a finger takes the page at height y (page heights) and, if known, at x (as in dragTo) */
    beginDrag(edgeRight, y, aspect, forward, x = null) {
      this.turns = (this.turns || 0) + 1; this.aspect = aspect; this.edgeRight = edgeRight; Object.assign(this.a, { state: S.DRAGGING, progress: 0, forward }); this.p = this.pt = this.pv = 0; this.velocity = this.speed = 0; this.start = null; this.last = null; this.sv = -1; this.v = clamp(y, 0.04, 0.96); this.live = this.free = false; this.press = 0; this.duration = SECONDS;
      this.gu = x === null ? 1 : clamp(this._fromSpine(x), 0.12, 1); this.gv = clamp(y, 0, 1); this._hold(this.v);
      if (x === null || !this.solver) return; if (!this.sheet) this.sheet = new L.LeafSheet(); this.sheet.iters = Q_ITER[this.quality] || 9;
      this.h = 1 / Math.max(aspect, 0.2); this._nodes(this.n, this.c0); this.sheet.grab(this.n, this.h, this.gu, this.gv); this.live = true;
    }
    /** the table's leaf as nodes of the sheet: y becomes a place (page widths) */
    _nodes(out, c) { both(out, c, ATU, ATV, NI, NU, NJ, NV); for (let i = 0; i < NI; i++) for (let j = 0; j < NJ; j++) { const o = (i * NJ + j) * 3 + 1; out[o] = (out[o] + j / (NJ - 1)) * this.h; } return out; }
    dragTo(point, now = performance.now() / 1000) {
      const a = this.a; if (a.state !== S.DRAGGING) return; const x = this._fromSpine(point[0]);
      if (this.start === null) this.start = this.live ? this.gu : clamp(x, 0.25, 1);
      const u0 = this.start, travel = u0 - x, f = Math.min(x, u0);
      if (this.last) { const dt = now - this.last[0]; if (dt > 1e-4) { const inst = (travel - this.last[1]) / dt; this.velocity = lerp(this.velocity, inst, 0.5); } }
      this.last = [now, travel]; a.progress = clamp(travel, 0, 1);
      // the finger holds the paper where it went down. point[2], point[3]: how far the line of sight moves per page height above the book
      if (this.live) { const g = this.edgeRight ? 1 : -1; this.sheet.move(x, point[1] * this.h, LIFT, CURL, [g * (point[2] || 0) * this.zScale, (point[3] || 0) * this.zScale]); this.pt = Math.min(this._phaseAt(this.sheet.want[0]), 0.97); }
      else this.pt = Math.min(this._phaseAt(f + (1 - u0) * (f + 1) / (u0 + 1)), 0.97);
    }
    /** the finger leaves; back: the touch was taken away (a call, a system gesture), so the page only goes back */
    finishDrag(back) {
      const a = this.a; if (a.state !== S.DRAGGING) return 'none';
      const ok = !back && ((a.progress >= COMPLETE && this.velocity > -FLICK) || (this.velocity >= FLICK && a.progress > 0.05));
      if (this.live) { // the paper leaves the hand with the speed it has and flows into the turn (or back)
        const s = this.sheet, k = 1 / Math.max(this.dtp || 1 / 60, 1e-3); this._nodes(this.n, shape(this.c, this.p, this.v)); for (let i = 0; i < X3; i++) this.res[i] = s.x[i] - this.n[i];
        this._nodes(this.n, shape(this.c, clamp(this.p + this.pv * (this.dtp || 1 / 60), 0, 1), this.v)); for (let i = 0; i < X3; i++) this.rv[i] = clamp(s.v[i] - (this.n[i] - (s.x[i] - this.res[i])) * k, -9, 9);
        this.live = false; this.free = true;
      }
      if (ok) this._complete(clamp(this.pv * SECONDS, 0, 2.2)); else { a.state = S.SNAPPING; this.t = 0; this.from = this.p; this.duration = 0.22 + 0.24 * Math.sqrt(clamp(this.p, 0, 1)); this.v0 = clamp(this.pv / Math.max(this.p, 0.05), -12, 6); }
      return ok ? 'complete' : 'snap';
    }
    _complete(rate) { this.a.state = S.COMPLETING; this.rate = rate; this.t = 0; this.p0 = this.p; this.duration = Math.max(0.12, (1 - this.p) * SECONDS + 0.12); }
    autoTurn(edgeRight, aspect, forward, _fade, y = 0.82) { this.beginDrag(edgeRight, y, aspect, forward); this._complete(1); }
    cancel() { this.live = this.free = false; this.press = 0; this.a.state = S.IDLE; this.a.progress = 0; this.p = this.pt = this.pv = 0; }
    update(dt) {
      dt = clamp(dt, 0, 0.1); const a = this.a; let ev = null, was = this.p;
      if (a.state === S.DRAGGING) {
        this.p += (this.pt - this.p) * (1 - Math.exp(-dt / 0.022)); this.press += (1 - this.press) * (1 - Math.exp(-dt / 0.06)); if (dt > 0) this.dtp = dt;
        if (this.live) { // the solver gives way by itself on a device that cannot afford it: fewer passes, then the plain simulated turn
          const t = performance.now(); if (this.sheet.update(dt)) { // only lasting slowness counts, not one late frame while the code is still being compiled
            const ms = performance.now() - t; this.cost += (Math.min(ms, 12) - this.cost) * 0.1; this.slow = ms > 5 ? this.slow + 1 : 0;
            if (this.slow >= 12) { this.slow = 0; if (this.sheet.iters > 5) this.sheet.iters--; else if (this.cost > 7) this.solver = false; }
          }
        }
        if (dt > 0) this.pv += ((this.p - was) / dt - this.pv) * (1 - Math.exp(-dt / 0.05));
      } else if (a.state === S.COMPLETING) {
        this.t += dt; this.rate += (1 - this.rate) * (1 - Math.exp(-dt / 0.09)); this.p = Math.min(1, this.p + this.rate * clamp((1 - this.p) / SOFT, 0.1, 1) * dt / SECONDS); a.progress = Math.max(a.progress, this.p);
        if (this.p >= 1) { this.cancel(); ev = 'completed'; }
      } else if (a.state === S.SNAPPING) {
        this.t += dt; const om = 6.6 / this.duration, s = clamp((1 + (this.v0 + om) * this.t) * Math.exp(-om * this.t), 0, 1.2); this.p = Math.min(0.97, this.from * s); if (this.t >= this.duration || s < 0.002) { this.cancel(); ev = 'snapped'; }
      }
      if (this.free && a.state !== S.DRAGGING) {
        this.press *= Math.exp(-dt / 0.05); const w = EASE, e = Math.exp(-w * dt); for (let i = 0; i < X3; i++) { const r = this.res[i], b = this.rv[i] + w * r; this.res[i] = (r + b * dt) * e; this.rv[i] = (this.rv[i] - w * b * dt) * e; }   // critically damped
      }
      return ev;
    }
    /** seconds until the leaf has landed */
    get left() { return this.a.state === S.COMPLETING ? Math.max(this.duration - this.t, 0) : 0; }
    get zScale() { return Math.min(1, 0.58 / (0.95 * this.aspect)); }
    /** how much of the leaf already belongs to the block it lands on */
    get settled() { return this.a.state === S.COMPLETING ? smooth(0.66, 1, this.p) : 0; }
    /** 0..1: how far the view has moved over to the other page while the leaf completes its turn */
    get pan() { return this.a.state === S.COMPLETING ? smooth(0, 1, clamp((this.p - this.p0) / Math.max(0.92 - this.p0, 0.05), 0, 1)) : null; }
    /** nodes (y a place, or a difference of places) as control points (y a shift in page heights) */
    _control(out, x, place) { both(out, x, FU, FV, CU, NI, CV, NJ); for (let i = 0; i < CU; i++) for (let j = 0; j < CV; j++) { const o = (i * CV + j) * 3 + 1; out[o] = out[o] / this.h - (place ? (j - 1) / (NJ - 1) : 0); } return out; }
    /** the outline the leaf shows to the light: for each height on the page how far it reaches from the spine, and how high it is there */
    _outline(c) {
      const e = this.edge, g = this.edgeRight ? 1 : -1, y = [], x = [], z = [];
      for (let j = 1; j < CV - 1; j++) { let bx = -9, by = 0, bz = 0; for (let i = CU >> 1; i < CU - 1; i++) { const o = (i * CV + j) * 3, X = c[o]; if (X > bx) { bx = X; by = (j - 1) / (NJ - 1) + c[o + 1]; bz = c[o + 2]; } } x.push(bx); y.push(by); z.push(bz); }
      for (let k = 0; k < EDGE; k++) { const v = k / (EDGE - 1); let j = 0; while (j < y.length - 2 && y[j + 1] < v) j++; const f = clamp((v - y[j]) / Math.max(y[j + 1] - y[j], 1e-3), 0, 1); e[k * 2] = lerp(x[j], x[j + 1], f) * this.aspect * g; e[k * 2 + 1] = Math.max(0, lerp(z[j], z[j + 1], f)) * this.aspect; }
    }
    params() {
      if (this.a.state === S.IDLE) return null; const p = this.p, c = this.out, w0 = 1 - smooth(0, 0.22, p), w1 = smooth(0.62, 1, p), c0 = this.u0, c1 = this.u1;
      if (this.live) this._control(c, this.sheet.x, true); else { both(c, shape(this.c, p, this.v), UPU, UPV, CU, NU, CV, NV); if (this.free) { this._control(this.rc, this.res, false); for (let i = 0; i < C3; i++) c[i] += this.rc[i]; } }
      this._outline(c); for (let i = 0; i < C3; i++) c[i] -= w0 * c0[i] + w1 * c1[i];   // what is left is the way the leaf differs from the two resting pages
      return { p, c, w0, w1, edge: this.edge, grip: [this.edgeRight ? this.gu : 1 - this.gu, this.gv, this.live || this.free ? this.press : 0], dir: this.edgeRight ? 1 : -1, aspect: this.aspect, on: smooth(0, 0.10, p) * (1 - smooth(0.86, 1, p)), land: w1 };
    }
  }
  L.LeafController = LeafController; L.Leaf = { shape, edgeAt, shaders, NU, NV, K, CU, CV, seconds: SECONDS };

  // ---------------------------------------------------------------- the light on the pages under and beside the leaf
  // Distances are in page heights from the spine. The leaf runs from the spine to its edge (u_lf[]: x, height). A point sees the
  // sky down to that edge, and the lamp (upper left) unless it is in the leaf's shadow, which is softer the higher the edge is.
  const LIGHT = `uniform vec2 u_lf[${EDGE}];
uniform float u_lf_k;           // strength, 0: no leaf is turning
vec2 leaf_edge(float v) { float t = clamp(v, 0.0, 1.0) * ${(EDGE - 1).toFixed(1)}; int i = int(min(t, ${(EDGE - 2).toFixed(1)})); return mix(u_lf[i], u_lf[i + 1], t - float(i)); }
float leaf_light(vec2 uv) {
    if (u_lf_k <= 0.0) return 1.0;
    float g = u_spine < 0.5 ? 1.0 : -1.0, a = abs(uv.x - u_spine) * u_page_aspect; vec2 e = leaf_edge(uv.y);
    float d = a - g * e.x, vis = 0.5 + 0.5 * d / max(length(vec2(d, e.y)), 1e-4);
    vec2 s = leaf_edge(uv.y - 0.6 * e.y); float w = 0.012 + 0.30 * s.y, sh = (1.0 - smoothstep(-w, w, a - g * s.x - g * 0.4 * s.y)) * smoothstep(0.0, 0.05, s.y);
    float lamp = u_diffuse * 0.8111, all = u_ambient + lamp;
    return 1.0 - u_lf_k * (lamp / all * 0.85 * sh + u_ambient / all * 0.72 * (1.0 - vis));
}

void main() {`;
  { let f = SH.flat_f; const call = 'f_color = vec4(sampled.rgb * u_brightness * book_tone(v_uv) * lit,';
    if (f.split(call).length === 2 && f.split('void main() {').length === 2) SH.flat_f = f.replace('void main() {', () => LIGHT).replace(call, () => 'f_color = vec4(sampled.rgb * u_brightness * leaf_light(v_uv) * book_tone(v_uv) * lit,'); else console.warn('leaf: page light patch skipped'); }

  // ---------------------------------------------------------------- the leaf itself
  function shaders() {
    const v0 = SH.flat_v, head = v0.slice(0, v0.indexOf('in vec2 in_pos;'));
    const vert = head + `in vec2 in_pos;
in vec2 in_uv;
uniform mat4 u_mvp;               // origin at the spine, page heights
uniform vec2 u_dist;              // nearest and farthest distance to the eye, px
uniform vec3 u_c[${CU * CV}];
uniform vec3 u_grip;              // where the page is held (uv) and how firmly
uniform vec4 u_leaf;              // dir (1: the right page turns), weight of the page it was, of the page it becomes, height scale
out vec2 v_uv;
out vec3 v_normal;
out float v_hollow;               // curvature of the sheet towards its front, 1 / page heights
void bs(float t, float n, out int i, out vec4 b, out vec4 d, out vec4 e) {
    float m = n - 3.0, x = clamp(t, 0.0, 1.0) * m, k = min(floor(x), m - 1.0), f = x - k, g = 1.0 - f; i = int(k);
    b = vec4(g * g * g, 3.0 * f * f * f - 6.0 * f * f + 4.0, -3.0 * f * f * f + 3.0 * f * f + 3.0 * f + 1.0, f * f * f) / 6.0;
    d = vec4(-g * g, 3.0 * f * f - 4.0 * f, -3.0 * f * f + 2.0 * f + 1.0, f * f) * 0.5 * m; e = vec4(g, 3.0 * f - 2.0, 1.0 - 3.0 * f, f) * m * m;
}
// the same number of vertices, but closer together where the page is held
float near(float t, float c, float k) { float d = t - c, s = d < 0.0 ? c : 1.0 - c; if (s < 1e-4) return t; float q = abs(d) / s; return c + sign(d) * s * mix(q, q * q, 0.45 * k); }
void main() {
    vec2 at = vec2(near(in_uv.x, u_grip.x, u_grip.z), near(in_uv.y, u_grip.y, u_grip.z)); v_uv = at; float dir = u_leaf.x, u = dir > 0.0 ? at.x : 1.0 - at.x, A = u_page_aspect; int iu, iv; vec4 bu, du, eu, bv, dv, ev;
    bs(u, ${CU}.0, iu, bu, du, eu); bs(at.y, ${CV}.0, iv, bv, dv, ev); vec3 P = vec3(0.0), Pu = vec3(0.0), Pv = vec3(0.0), Cu = vec3(0.0), Cv = vec3(0.0);
    for (int a = 0; a < 4; a++) { vec3 r = vec3(0.0), s = vec3(0.0), t = vec3(0.0); for (int b = 0; b < 4; b++) { vec3 c = u_c[(iu + a) * ${CV} + iv + b]; r += bv[b] * c; s += dv[b] * c; t += ev[b] * c; } P += bu[a] * r; Pu += du[a] * r; Pv += bu[a] * s; Cu += eu[a] * r; Cv += bu[a] * t; }
    vec3 k = vec3(A, 1.0, A), rest = bend_surface(at); P *= k; Pu *= k; Pv *= k;   // the simulation is in page widths across and up, page heights along
    float w = u_leaf.y + u_leaf.z, dw = u_leaf.y - u_leaf.z;
    P += vec3(dw * u * A, at.y, w * rest.x); Pu += vec3(dw * A, 0.0, w * rest.y * A * dir); Pv += vec3(0.0, 1.0, w * rest.z);
    v_normal = normalize(cross(vec3(Pu.x, Pu.y * dir, Pu.z * dir), vec3(Pv.x * dir, Pv.y, Pv.z)));
    vec3 bent = (Cu / (A * A) + Cv) * k; v_hollow = dot(vec3(bent.x * dir, bent.yz), v_normal);
    gl_Position = u_mvp * vec4(P.x * dir, P.y, P.z * mix(u_leaf.w, 1.0, min(w, 1.0)), 1.0);
    gl_Position.z = ((u_dist.x + u_dist.y) * gl_Position.w - 2.0 * u_dist.x * u_dist.y) / (u_dist.y - u_dist.x);   // the book camera has no depth of its own
}
`;
    let f = SH.flat_f; const seed = 'uniform float u_seed;', stack = 'uniform float u_stack;', cut = f.indexOf('void main() {'); if (cut < 0 || f.indexOf(seed) < 0 || f.indexOf(stack) < 0) throw new Error('page shader has changed');
    f = f.slice(0, cut).replace(seed, 'uniform vec2 u_seeds;\nfloat u_seed;').replace(stack, 'uniform vec2 u_stacks;\nfloat u_stack;');
    const frag = f + `uniform sampler2D u_back;
uniform float u_has_back;
uniform float u_on;               // 0 at rest .. 1 in the air
uniform float u_specular;
uniform vec3 u_grip;
in float v_hollow;
void main() {
    bool front = gl_FrontFacing; vec3 n = normalize(v_normal); if (!front) n = -n;
    vec2 uv = front ? v_uv : vec2(1.0 - v_uv.x, v_uv.y); float spine = front ? u_spine : 1.0 - u_spine; u_seed = front ? u_seeds.x : u_seeds.y; u_stack = front ? u_stacks.x : u_stacks.y;
    vec3 a = texture(u_texture, v_uv).rgb, b = u_has_back > 0.5 ? texture(u_back, vec2(1.0 - v_uv.x, v_uv.y)).rgb : vec3(0.985, 0.972, 0.945);
    vec3 page = front ? a : b, other = front ? b : a; float full = u_ambient + u_diffuse * KEY_LIGHT.z, nl = dot(n, KEY_LIGHT), rest = (u_ambient + u_diffuse * max(nl, 0.0)) / full;
    float sky = 0.5 + 0.5 * n.z, air = (u_ambient * (sky + (1.0 - sky) * 0.82) + u_diffuse * max(nl, 0.0)) / full;      // the open sky, and light thrown back by the pages below
    float hollow = front ? v_hollow : -v_hollow; air *= 1.0 - u_on * clamp(hollow * 0.016, -0.03, 0.20);                    // a fold keeps the light of the room out of its hollow side
    { vec2 d = (v_uv - u_grip.xy) * vec2(u_page_aspect, 1.0); air *= 1.0 - 0.16 * u_grip.z * u_on * exp(-dot(d, d) / 0.0011); }   // the finger that rests on it
    vec3 through = other * vec3(1.0, 0.93, 0.80) * (u_diffuse / full * 0.42 * max(-nl, 0.0));                            // the lamp behind the paper
    vec3 c = page * book_tone_s(uv, spine) * (mix(rest, air, u_on) + through * u_on);
    vec3 h = normalize(KEY_LIGHT + vec3(0.0, 0.0, 1.0)); c += u_on * u_specular * 0.35 * max(pow(max(dot(n, h), 0.0), 40.0) - pow(h.z, 40.0), 0.0);
    float e = min(min(uv.y, 1.0 - uv.y), (u_spine < 0.5 ? 1.0 - v_uv.x : v_uv.x) * u_page_aspect); c = mix(c, vec3(0.97, 0.945, 0.885) * mix(rest, air, 0.6), 0.55 * u_on * (1.0 - smoothstep(0.0006, 0.0030, e)));   // the cut edge
    float al = corner_alpha(v_uv) * u_alpha; if (al < 0.02) discard; f_color = vec4(clamp(c, 0.0, 1.0), al);
}
`;
    return { vert, frag };
  }

  const EP = L.Engine.prototype, M4 = L.M4;
  /** every quality uses the same leaf; the presets differ in light, grain and resolution. It is compiled once. */
  EP.setQuality = function (q) {
    this.quality = q; const order = ['ultra', 'high', 'normal', 'low', 'lite'], i = order.indexOf(q);
    if (!this.curlProgs.leaf) { try { let s = shaders(); if (L.leafPatch) s = L.leafPatch(s); this.curlProgs.leaf = new this.flat.constructor(this.gl, s.vert, s.frag, ['in_pos', 'in_uv'], 'leaf'); } catch (e) { console.warn('leaf unavailable: ' + e.message); this.effective = null; return null; } }
    return (this.effective = i < 0 ? 'high' : q);
  };
  /** light of the turning leaf on a resting page (engine.drawPage) */
  EP.leafLight = function (p, cast) { const k = p.u.u_lf && cast && cast.params, prof = L.PROFILES[this.effective || 'normal']; p.set('u_lf_k', k ? Math.min(1, prof.shadow / 0.62) * (prof.advanced_shadow ? 1 : 0.8) : 0); if (k) this.gl.uniform2fv(p.u.u_lf.loc, k.edge); };
  EP.drawCurl = function (c) {
    const page = c.page, k = c.params, gl = this.gl; if (!this.effective) { this.drawPage(page); return false; }
    if (c.underlay) this.drawPage({ ...c.underlay, cast: { params: k } });
    const p = this.curlProgs.leaf.use(), prof = L.PROFILES[this.effective], b = c.back, sx = page.x + (k.dir > 0 ? 0 : page.w);
    p.mvp(M4.mul(this.projection(), M4.mul(M4.translation(sx, page.y), M4.scale(page.h, page.h, page.h))));
    const eye = Math.max(this.camera.distance, 0.2) * this.vh; p.set('u_dist', [eye * 0.15, eye * 2.5]); gl.uniform3fv(p.u.u_c.loc, k.c); p.set('u_grip', k.grip); p.set('u_leaf', [k.dir, k.w0, k.w1, Math.min(1, 0.58 / (0.95 * k.aspect))]);
    p.set('u_bend', this.bend); p.set('u_spine', page.spine); p.set('u_page_aspect', k.aspect); p.set('u_spine_strength', page.spineStrength); p.set('u_seeds', [page.seed, b ? b.seed : 3]); p.set('u_stacks', [page.stack, b ? b.stack : 0]);
    p.set('u_ambient', prof.ambient); p.set('u_diffuse', prof.diffuse); p.set('u_specular', prof.specular); p.set('u_grain', prof.grain * (this.grainMul == null ? 1 : this.grainMul)); p.set('u_paper', this.photoPaper || this.edgeTone || this.theme.paper);
    p.set('u_on', k.on); p.set('u_alpha', page.alpha ?? 1); p.set('u_brightness', 1); p.set('u_texture', 0); p.set('u_back', 1); p.set('u_has_back', b ? 1 : 0); p.set('u_key', this.keyLight);
    if (b) this.bind(b.tex, 1); this.bind(page.tex, 0);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); this.flatMesh.draw(); gl.disable(gl.DEPTH_TEST); gl.activeTexture(gl.TEXTURE0); return true;
  };
})();
