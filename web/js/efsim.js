/* Pagae 4.5 - Efai: the scientific simulation. The same hole, measured instead of filmed.
 *
 *   L.kerrOrbit   paths of matter around a rotating hole, from the equations (numbers only, tested in 50_efai_universe.js)
 *   L.EfaiSim     the lines drawn from them, and the way from the cinematic picture to the simulation and back
 *
 * From the equations: circular orbits (light, ISCO), orbits that turn like a rosette, orbits that are tilted and wander with the spin, the plunge
 * from the ISCO, the speed of the matter, horizon and ergosphere; a particle runs along its path in the time of a far observer.
 * Only an illustration: the magnetic field. Its shape follows the usual sketch of a jet, nothing is solved for it.
 * Places are Boyer-Lindquist coordinates drawn as if they were ordinary ones, as everywhere in SPACE. Lengths in M. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), K = L.kerr, TAU = 2 * Math.PI, sq = Math.sqrt, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---- matter around the hole --------------------------------------------------------------------------------------------------------
  /** the radial potential of a particle of mass 1: R = 0 where it turns round */
  const radial = (a, E, l, Q, r) => { const P = E * (r * r + a * a) - a * l; return P * P - (r * r - 2 * r + a * a) * (r * r + (l - a * E) * (l - a * E) + Q); };
  /** energy and angular momentum of a circular orbit in the plane, with the spin */
  function circular(a, r) { const s = sq(r), d = sq(1 - 3 / r + 2 * a / (r * s)); return { E: (1 - 2 / r + a / (r * s)) / d, l: s * (1 - 2 * a / (r * s) + a * a / (r * r)) / d, Q: 0 }; }
  /** energy, angular momentum and Carter's constant of an orbit between r1 and r2 whose plane is tilted by about tilt (radians) */
  function between(a, r1, r2, tilt) {
    const k = Math.tan(tilt || 0) ** 2, c = circular(a, (r1 + r2) / 2); let E = c.E, l = c.l * Math.cos(tilt || 0);
    for (let i = 0; i < 40; i++) { const f = (e, m) => [radial(a, e, m, k * m * m, r1), radial(a, e, m, k * m * m, r2)], h = 1e-6, [A, B] = f(E, l), [a1, b1] = f(E + h, l), [a2, b2] = f(E, l + h), p = (a1 - A) / h, q = (a2 - A) / h, s = (b1 - B) / h, t = (b2 - B) / h, D = p * t - q * s; if (!D) return null; const dE = (A * t - B * q) / D, dl = (p * B - s * A) / D; E -= clamp(dE, -0.05, 0.05); l -= clamp(dl, -0.6, 0.6); if (Math.abs(dE) + Math.abs(dl) < 1e-12) break; }
    return Number.isFinite(E + l) && E < 1 ? { E, l, Q: k * l * l } : null;
  }
  /** follows a particle in Mino time: r'' = R'/2, th'' = Theta'/2, so there are no signs to change where it turns round.
   *  o: { r, th, ph, vr (sign and size of dr), vth, step, max, stop(state) }. Gives points [r, th, ph, t] */
  function follow(a, c, o) {
    const { E, l, Q } = c, a2 = a * a, R = (r) => radial(a, E, l, Q, r), dR = (r) => { const P = E * (r * r + a2) - a * l, k = (l - a * E) ** 2 + Q; return 4 * E * r * P - (2 * r - 2) * (r * r + k) - (r * r - 2 * r + a2) * 2 * r; }, T = (th) => { const x = Math.cos(th), s = Math.sin(th); return Q - x * x * (a2 * (1 - E * E) + l * l / (s * s)); }, dT = (th) => { const x = Math.cos(th), s = Math.sin(th); return 2 * x * s * (a2 * (1 - E * E) + l * l / (s * s)) + 2 * l * l * x * x * x / (s * s * s); };
    const D = (s) => { const [r, th] = s, S = Math.sin(th) ** 2, d = r * r - 2 * r + a2, P = E * (r * r + a2) - a * l; return [s[4], s[5], l / S - a * E + a * P / d, a * (l - a * E * S) + (r * r + a2) * P / d, dR(r) / 2, dT(th) / 2]; }, th0 = o.th === undefined ? Math.PI / 2 : o.th;
    let s = [o.r, th0, o.ph || 0, 0, (o.vr || 0) * sq(Math.max(R(o.r), 0)), (o.vth || 0) * sq(Math.max(T(th0), 0))]; if (o.push) s[4] = o.push; const out = [s.slice(0, 4)], add = (p, k, h) => p.map((v, i) => v + k[i] * h);
    for (let n = 0; n < (o.max || 4000); n++) { const h = (o.step || 0.05) / s[0], k1 = D(s), k2 = D(add(s, k1, h / 2)), k3 = D(add(s, k2, h / 2)), k4 = D(add(s, k3, h)); s = s.map((v, i) => v + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])); out.push(s.slice(0, 4)); if (o.stop && o.stop(s, n)) break; }
    return out;
  }
  /** speed of matter on a circular orbit, measured by somebody who turns with space there (share of the speed of light) */
  const speed = (a, r) => { const W = K.turn(a, r), o = K.observer(a, r, 0); return (W - o.omega) * o.girth / o.lapse; };
  /** the edge of the region in which nothing can stand still */
  const ergo = (a, th) => 1 + sq(1 - a * a * Math.cos(th) ** 2);
  L.kerrOrbit = { radial, circular, between, follow, speed, ergo };

  // ---- lines -----------------------------------------------------------------------------------------------------------------------------
  const KINDS = ['orbits', 'fall', 'speed', 'field', 'rings', 'ergo'], ON = { orbits: true, fall: true, speed: false, field: false, rings: true, ergo: false };
  const at = (r, th, ph) => [r * Math.sin(th) * Math.cos(ph), r * Math.sin(th) * Math.sin(ph), r * Math.cos(th)];
  /** all lines for a spin: [{ kind, pts: [[x, y, z, share of the time]], run (seconds a particle needs, 0: none), dash, w }] */
  function lines(a) {
    const out = [], H = Math.PI / 2, ring = (kind, r, o) => { const n = 168, pts = []; for (let i = 0; i <= n; i++) pts.push([...at(r, H, i / n * TAU), i / n]); out.push(Object.assign({ kind, pts, run: 0, dash: 0, w: 1 }, o)); };
    // one second of the picture is as long for the particles as for the gas (efspace.js: 3.2 M of time)
    const run = (M) => M / 3.2, isco = K.isco(a), hor = K.horizon(a), ph = K.photon(a, 1);
    for (const [r, o] of [[isco, { w: 1.5 }], [ph, { dash: 1, w: 1.1 }]]) ring('orbits', r, Object.assign({ run: run(TAU / K.turn(a, r)) }, o));
    const path = (kind, c, o, w) => { const p = follow(a, c, o), T = p[p.length - 1][3], keep = [], every = Math.max(1, Math.floor(p.length / 420)); p.forEach((q, i) => { if (i % every === 0 || i === p.length - 1) keep.push([...at(q[0], q[1], q[2]), q[3] / T]); }); out.push({ kind, pts: keep, run: run(T), dash: 0, w: w || 1 }); };
    const c1 = between(a, Math.max(isco + 3.5, 9), 25, 0.0001); if (c1) path('orbits', c1, { r: 25, vr: -1, step: 0.16, max: 2600, stop: (s) => s[2] > TAU * 2.6 }, 1);
    const c2 = between(a, 15, 18, 0.62); if (c2) path('orbits', c2, { r: 16.5, vr: 1, vth: 1, step: 0.16, max: 2600, stop: (s) => s[2] > TAU * 2 }, 1);
    // from the inner edge there is no way to stay: the energy and the momentum are those of the last stable orbit
    const ci = circular(a, isco); for (let k = 0; k < 5; k++) path('fall', ci, { r: isco - 0.05, ph: k / 5 * TAU, push: -0.05 * isco * isco, step: 0.035, max: 5000, stop: (s) => s[0] < hor + 0.04 }, 1.2);
    for (const r of [isco * 1.02, 8, 11, 15, 20, 26].filter((r, i, l) => !i || r > l[0] + 1)) { const v = speed(a, r), n = r < 9 ? 6 : 8, len = v * 7.5; for (let i = 0; i < n; i++) { const f = (i + (Math.round(r) % 2) / 2) / n * TAU, p = at(r, H, f), t = [-Math.sin(f), Math.cos(f)], q = [p[0] + t[0] * len, p[1] + t[1] * len], b = 0.24 * len, s = 0.12 * len, e = [Math.cos(f), Math.sin(f)]; out.push({ kind: 'speed', run: 0, dash: 0, w: 1.4, pts: [[p[0], p[1], 0.15, 0], [q[0], q[1], 0.15, 0.8], [q[0] - t[0] * b + e[0] * s, q[1] - t[1] * b + e[1] * s, 0.15, 1]] }); out.push({ kind: 'speed', run: 0, dash: 0, w: 1.4, pts: [[q[0], q[1], 0.15, 0.8], [q[0] - t[0] * b - e[0] * s, q[1] - t[1] * b - e[1] * s, 0.15, 1]] }); } }
    // illustration: lines through the hole open like a parabola and are wound up by its turning; a few start in the disk
    for (const up of [1, -1]) for (const [n, foot, bend] of [[6, 1.7, 1.35], [4, 7.0, 0.80]]) for (let i = 0; i < n; i++) { const pts = [], m = 70; for (let j = 0; j <= m; j++) { const s = j / m, z = 1.4 + 25 * s * (0.35 + 0.65 * s), w = foot * Math.pow(1 + z / 5.5, bend * 0.52), f = i / n * TAU - a * 2.1 * Math.log(1 + z / 4) - (foot > 5 ? 0.6 * s : 0); pts.push([w * Math.cos(f), w * Math.sin(f), up * (foot > 5 ? z - 1.35 : z), s]); } out.push({ kind: 'field', pts, run: 5.5, dash: 0, w: 0.9 }); }
    for (const r of [10, 20, 30, 40]) ring('rings', r, { w: 0.7 }); for (let i = 0; i < 12; i++) { const f = i / 12 * TAU; out.push({ kind: 'rings', run: 0, dash: 0, w: 0.6, pts: [10, 14, 18, 22, 26, 30, 35, 40].map((r, j) => [...at(r, H, f), j / 7]) }); }
    for (const th of [0.35, 0.7, 1.05, 1.32, H, Math.PI - 1.32, Math.PI - 1.05, Math.PI - 0.7, Math.PI - 0.35]) { const n = 48, r = ergo(a, th), pts = []; for (let i = 0; i <= n; i++) pts.push([...at(r, th, i / n * TAU), i / n]); out.push({ kind: 'ergo', pts, run: th === H ? run(TAU / (a / (2 * hor) || 1e9)) : 0, dash: 0, w: th === H ? 1.3 : 0.7 }); }
    for (let i = 0; i < 8; i++) { const pts = []; for (let j = 0; j <= 24; j++) { const th = 0.02 + j / 24 * (Math.PI - 0.04); pts.push([...at(ergo(a, th), th, i / 8 * TAU), j / 24]); } out.push({ kind: 'ergo', pts, run: 0, dash: 0, w: 0.6 }); } out.push({ kind: 'ergo', run: 0, dash: 0, w: 1.2, pts: [[0, 0, hor, 0], [0, 0, 11, 0.5]] }, { kind: 'ergo', run: 0, dash: 1, w: 0.8, pts: [[0, 0, -hor, 0], [0, 0, -11, 0.5]] });
    return out;
  }

  const LINE_V = (head) => head + L.EfaiPages.GLSL.SEEN + `
in vec2 a_at; in vec4 a_a, a_b, a_m; uniform float u_az, u_time, u_show, u_dpr; uniform float u_kind[6]; out vec4 v_c; out vec2 v_q; out float v_y, v_o; out vec3 v_p;
vec3 around(vec3 p){ float c = cos(u_az), s = sin(u_az); return vec3(c * p.x + s * p.y, c * p.y - s * p.x, p.z); }
void main(){
  int k = int(a_m.x + 0.5); float on = u_kind[k]; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); v_c = vec4(0.0); v_q = vec2(0.0); v_y = v_o = 0.0; v_p = vec3(0.0); if (on < 0.01) return;
  vec3 A = around(a_a.xyz), B = around(a_b.xyz); float fa, fb, oa, ob; vec3 da = seen(A, fa, oa), db = seen(B, fb, ob); vec4 pa = place(da, fa), pb = place(db, fb); if (pa.w < 0.3 || pb.w < 0.3) return; vec2 sa = pa.xy / pa.w * u_size * 0.5, sb = pb.xy / pb.w * u_size * 0.5, d = sb - sa; float n = length(d); if (n > 0.6 * u_size.y) return; d = n > 1e-3 ? d / n : vec2(1.0, 0.0);
  float t = mix(a_a.w, a_b.w, a_at.x), run = a_m.y, head = run > 0.0 ? fract(u_time / run + a_m.w) : -9.0, back = head < 0.0 ? 1.0 : fract(head - t + 1.0), per = n / max(a_b.w - a_a.w, 1e-6), shine = head < 0.0 ? 0.0 : exp(-back * 4.5);
  float line = u_dpr * (0.42 * abs(a_m.z) + 0.55 * shine) + 0.45, ball = u_dpr * 2.1, gap = head < 0.0 ? 1e4 : max(max(a_a.w - head, head - a_b.w), 0.0) * per, W = (gap < ball + 1.5 ? ball : line) + 1.5, over = gap < ball + 1.5 ? 1.0 : 0.0; vec4 p = mix(pa, pb, a_at.x); vec2 off = vec2(-d.y, d.x) * (a_at.y * 2.0 - 1.0) * W + d * (a_at.x * 2.0 - 1.0) * over; p.xy += off / (u_size * 0.5) * p.w; gl_Position = p; gl_Position.xy /= p.w; gl_Position.z /= p.w; gl_Position.w = 1.0;
  float drawn = smoothstep(t - 0.06, t + 0.02, u_show * 1.08), base = k == 4 ? 0.13 : k == 3 ? 0.20 * (1.0 - t * t) : k == 1 ? 0.10 : k == 0 ? 0.13 : k == 5 ? 0.30 : 0.55; if (k == 0 && a_m.z < 0.0) base = 0.45; if (k == 0 && a_m.z > 1.4) base = 0.50;
  v_c = vec4(float(k), (base + (k == 3 ? 0.35 : 0.75) * shine) * on * drawn * min(oa, ob), line, a_m.z < 0.0 ? 1.0 : 0.0); v_q = vec2(t, (a_at.y * 2.0 - 1.0) * W); v_y = head < 0.0 ? 1e4 : (t - head) * per + (a_at.x * 2.0 - 1.0) * over; v_p = mix(A, B, a_at.x); v_o = on * drawn * min(oa, ob);
}`;
  const LINE_F = (head, color) => head + color + `
in vec4 v_c; in vec2 v_q; in float v_y, v_o; in vec3 v_p; uniform sampler2D u_matter; uniform vec2 u_size; uniform vec3 u_eyeAt; uniform float u_ball; out vec4 o;
void main(){
  int k = int(v_c.x + 0.5); float a = v_c.y * smoothstep(v_c.z + 0.75, v_c.z - 0.75, abs(v_q.y)), ball = 0.0; if (v_c.w > 0.5) a *= smoothstep(0.35, 0.5, abs(fract(v_q.x * 48.0) - 0.5) * 2.0); ball = smoothstep(u_ball + 0.8, u_ball - 0.8, length(vec2(v_y, v_q.y))) * v_o * (v_c.x > 2.5 && v_c.x < 3.5 ? 0.45 : 1.0); a = max(a, ball); if (a < 0.004) discard;
  vec3 c = k == 0 ? vec3(0.62, 0.88, 1.0) : k == 1 ? vec3(1.0, 0.66, 0.34) : k == 2 ? vec3(0.60, 1.0, 0.80) : k == 3 ? vec3(0.66, 0.62, 1.0) : k == 4 ? vec3(0.70, 0.78, 0.90) : vec3(1.0, 0.86, 0.72); c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))) * 1.05, u_mono); c = mix(c, vec3(1.0), ball * 0.75);
  float r = length(v_p), side = v_p.z * sign(u_eyeAt.z) / max(r, 1.0), vis = mix(textureLod(u_matter, gl_FragCoord.xy / u_size, 0.0).a * 0.7 + 0.3, 1.0, smoothstep(-0.06, 0.02, side)); o = vec4(c * a * vis * mix(0.85, 1.5, ball), min(a, 1.0) * 0.55 * vis);
}`;

  class Sim {
    /** m: 0 the cinematic picture .. 1 the simulation. Everything on the screen is a function of m alone, so the way can be turned back at
     *  any moment without a jump; only the camera has its own path */
    constructor(space) { this.s = space; this.m = 0; this.want = 0; this.on = Object.assign({}, ON); this.now = {}; for (const k of KINDS) this.now[k] = 0; this.map = 0; this.book = 0; this.open = 1; this.spinOf = -1; this.long = 5.4; this.ready = false; }
    get busy() { return this.m !== this.want; }
    /** now: without the way (reduced motion, or a scene that is only just made) */
    go(v, now) { this.want = v ? 1 : 0; if (now) { this.m = this.want; for (const k of KINDS) this.now[k] = this.on[k] ? 1 : 0; this.apply(); } }
    set(k, v) { this.on[k] = !!v; }
    build() {
      const s = this.s, p = s.pages, gl = s.gl, { program, HEAD, COLOR } = p.kit; if (!this.prog) { this.prog = program(gl, LINE_V(HEAD), LINE_F(HEAD, COLOR), ['a_at', 'a_a', 'a_b', 'a_m']); this.prog.check(); }
      const a = Math.min(0.98, s.spin), data = []; lines(a).forEach((l, i) => { const k = KINDS.indexOf(l.kind), off = (i * 0.618034) % 1; for (let j = 0; j + 1 < l.pts.length; j++) data.push(...l.pts[j], ...l.pts[j + 1], k, l.run, l.dash ? -l.w : l.w, off); });
      const fresh = !this.vao; if (fresh) { this.vao = gl.createVertexArray(); this.vb = gl.createBuffer(); const q = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i + 1, 1); } }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW); this.n = data.length / 12; this.spinOf = s.spin; gl.bindVertexArray(null);
    }
    /** the graphics context was lost: all of it is gone */
    lose() { this.prog = this.vao = this.vb = null; this.spinOf = -1; }
    draw(c, common) {
      if (!(this.m > 0.45)) return; const s = this.s, gl = s.gl; if (!this.vao || Math.abs(this.spinOf - s.spin) > 0.004) this.build(); const U = common(this.prog); gl.uniform1f(U('u_time'), s.t); gl.uniform1f(U('u_az'), c.P.az % TAU); gl.uniform1f(U('u_show'), ease(0.52, 0.98, this.m)); gl.uniform1f(U('u_dpr'), Math.max(1, Math.min(s.w, s.h) / 400)); const dpr = Math.max(1, Math.min(s.w, s.h) / 400); gl.uniform1f(U('u_ball'), dpr * 2.1); gl.uniform1fv(U('u_kind[0]'), KINDS.map((k) => this.now[k]));
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n); gl.depthMask(true); gl.disable(gl.BLEND);
    }
    step(dt) {
      if (this.m !== this.want) { const d = dt / this.long; this.m = this.want > this.m ? Math.min(this.want, this.m + d) : Math.max(this.want, this.m - d * 1.15); }
      const k = 1 - Math.exp(-dt * 5); for (const n of KINDS) { this.now[n] += ((this.on[n] ? 1 : 0) - this.now[n]) * k; if (Math.abs(this.now[n] - (this.on[n] ? 1 : 0)) < 0.01) this.now[n] = this.on[n] ? 1 : 0; } this.apply();
    }
    /** what m means for each part of the picture. book, open: what the cinematic picture asks for */
    apply() {
      const m = this.m, s = this.s, p = s.pages, way = Math.sin(Math.PI * clamp(m, 0, 1)); s.front = m <= 0 ? -30 : mix(-1, 52, ease(0.10, 0.80, m)); s.calmSky = ease(0.25, 0.85, m); s.kick = this.busy ? 0.55 * way * way : 0; s.map = this.map;
      if (!p) return; p.front = m >= 1 ? 100 : s.front; p.extra = m > 0.45; p.set.lamp = 1 + 0.5 * way; p.open = this.open * (1 - ease(0.03, 0.34, m)); p.set.book = this.book * (1 - ease(0.26, 0.50, m)); if (this.busy) p.now.book = Math.min(p.now.book, p.set.book); if (!p.more) p.more = (c, f) => this.draw(c, f);
    }
  }
  /** the colour of a value as it appears on the screen (the shader's scale() and film curve), for the legend. Gives [r, g, b] 0 .. 255 */
  function colour(x, kind, mono, ice) {
    const st = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mx = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const heat = (t) => { let c = mx([0.050, 0.0075, 0.0022], [0.42, 0.070, 0.014], st(0, 0.30, t)); c = mx(c, [1, 0.335, 0.085], st(0.26, 0.58, t)); c = mx(c, [1, 0.70, 0.40], st(0.52, 0.80, t)); c = mx(c, [0.93, 0.95, 1], st(0.80, 1.12, t)); let m = mix(0.045, 0.98, st(0.02, 0.98, t)); m = mix(m, dot(c, [0.30, 0.55, 0.15]), 0.25); let b = mx([0.0030, 0.0090, 0.050], [0.012, 0.075, 0.40], st(0, 0.30, t)); b = mx(b, [0.070, 0.33, 1], st(0.26, 0.58, t)); b = mx(b, [0.40, 0.73, 1], st(0.52, 0.80, t)); b = mx(b, [0.90, 0.96, 1], st(0.80, 1.12, t)); return mx(mx(c, [0.972 * m, 0.987 * m, m], mono), b, ice); };
    let c; if (kind !== 1) c = heat(0.06 + 0.98 * Math.pow(x, 1.25)).map((v) => v * mix(0.10, 1, x * x)); else { const t = clamp((x - 1) * 2.1, -1, 1), k = st(0, 1, Math.abs(t)); c = mx([0.085, 0.090, 0.10], t > 0 ? [0.10, 0.42, 1] : [1, 0.17, 0.045], k).map((v) => v * (0.75 + 0.55 * k)); c = mx(c, [1, 1, 1].map(() => dot(c, [0.32, 0.56, 0.12]) * 1.15), mono * 0.35); }
    c = c.map((v) => v * 0.68 * (1 + 0.5 * mono) * 1.25); const M = [0.842479, 0.0423283, 0.0423756, 0.0784336, 0.878469, 0.0784336, 0.0792237, 0.0791661, 0.879142], O = [1.19688, -0.0528969, -0.0529716, -0.0980209, 1.1519, -0.0980435, -0.0990297, -0.0989612, 1.15107], mul = (m, v) => [0, 1, 2].map((r) => m[r] * v[0] + m[r + 3] * v[1] + m[r + 6] * v[2]);
    c = mul(M, c.map((v) => Math.max(v, 1e-7))).map((v) => { const y = clamp((Math.log2(v) + 12.47393) / 16.5, 0, 1), y2 = y * y, y4 = y2 * y2; return 15.5 * y4 * y2 - 40.14 * y4 * y + 31.96 * y4 - 6.868 * y2 * y + 0.4298 * y2 + 0.1191 * y - 0.00232; }); c = mul(O, c); const l = dot(c, [0.2126, 0.7152, 0.0722]), k = mix(mix(1.32, 1, mono), 1.22, ice); return c.map((v) => Math.round(255 * clamp(Math.pow(Math.max(l + (v - l) * k, 0), mix(1.62, 1.78, mono)), 0, 1)));
  }
  Sim.KINDS = KINDS; Sim.ON = ON; Sim.lines = lines; Sim.colour = colour; L.EfaiSim = Sim;
})();
