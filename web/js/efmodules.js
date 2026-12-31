/* Pagae 5.0 - Cosmic Collection: the parts a black hole can have besides its disk. Each is a piece of shader code that efspace.js puts
 * into its ray tracer or its film pass, only for the scene that names it (efcosmos.js). A scene without a part pays nothing for it.
 *
 * All of them work on the bent ray itself: a jet, a star or a second hole is therefore seen bent, doubled and cut off by the hole like
 * the disk. They are inspired by what is known of the objects; sizes and distances are not to scale (docs/COSMIC_SOURCES.md).
 *
 * step:  runs for every step of a ray. p0, p1: its two ends (M, z along the axis of rotation), u, v, n, m: the ray, col, tr: light so far and
 *        how much still gets through, w: turn by the spinning space.
 * grain: runs for every sample of the matter; r, lr, phi, y: where. It may change mass (factor on what is there), hotter (more light of it) and more (matter that is
 *        there because of this part)
 * kick:  after a step, may bend the ray.
 * film:  in the last pass, where the picture is as fine as the screen.
 * flat:  what is the same for the whole picture, { name: [type, how to work it out] }. It is worked out once for a frame, before the rays start (5.2).
 * none:  true where the part certainly adds nothing to a sample; without it no sample is left out early. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {});
  const ERF = `float erf1(float x){ float t = abs(x), k = 1.0 + t * (0.278393 + t * (0.230389 + t * (0.000972 + t * 0.078108))); k *= k; return sign(x) * (1.0 - 1.0 / (k * k)); }
// light of a round beam along z with the width W, collected on the straight piece p0 .. p0 + d. The integral is exact for a constant W
float beam(vec3 p0, vec3 d, float W){ float A = max(dot(d.xy, d.xy), 1e-6), s0 = -dot(p0.xy, d.xy) / A, c = max(dot(p0.xy, p0.xy) - s0 * s0 * A, 0.0) / (W * W); if (c > 9.0) return 0.0; float q = sqrt(A) / W; return length(d) * exp(-c) * 0.886 / q * (erf1((1.0 - s0) * q) + erf1(s0 * q)); }
`;
  const M = {
    /** two jets along the axis. JET_W: width at the foot, JET_K: how it opens, JET_L: length (M), JET_UP, JET_DOWN: light of the near and the far one,
     *  JET_EDGE: brighter at its edges (Centaurus A), JET_KNOT: knots that travel outwards, JET_V: their speed */
    jet: { head: ERF + 'uniform float u_jet;\n#define JET_FAR (3.02 * (JET_W + JET_K * pow(JET_L * 1.2, 0.62))) /* nowhere is the beam wider: a ray that stays outside needs no more than this look */\n', flat: { J0: ['vec3', 'heat(0.62)'], J1: ['vec3', 'heat(mix(1.02, 0.91, JET_EDGE))'] /* a hollow beam shines in the colour of the scene, a full one is white inside */ }, step: `
    { vec3 d = p1 - p0; float A = max(dot(d.xy, d.xy), 1e-6), s0 = clamp(-dot(p0.xy, d.xy) / A, 0.0, 1.0), z0 = p0.z + s0 * d.z, az0 = abs(z0); vec2 by = p0.xy + s0 * d.xy;
      if (dot(by, by) < JET_FAR * JET_FAR && az0 > 1.5 && az0 < JET_L * 1.2 && tr > 0.01) { float W = JET_W + JET_K * pow(az0, 0.62), b1 = beam(p0, d, W);
        if (b1 > 1e-4) { float side = z0 > 0.0 ? JET_UP : JET_DOWN, core = beam(p0, d, W * 0.30), hull = b1 - 1.10 * beam(p0, d, W * 0.72), off = length(p0.xy - dot(p0.xy, d.xy) / A * d.xy) / W, run = az0 - JET_V * u_time, tw = atan(p0.y + s0 * d.y, p0.x + s0 * d.x);
          float kn = row1(run * 0.16 + (z0 > 0.0 ? 0.0 : 31.0)) * 0.65 + row1(run * 0.47 + 9.0) * 0.35, knot = mix(1.0, 0.25 + 3.4 * kn * kn * kn, JET_KNOT * (1.0 - 0.92 * smoothstep(0.38, 0.72, abs(d.z) / length(d)))) /* along the beam many knots lie behind one another and blend */, wa = textureLod(u_puff, vec3(tw * 0.31831 + az0 * 0.05, run * 0.055, az0 * 0.021), 0.0).r, wb = textureLod(u_puff, vec3(tw * 0.95493 + az0 * 0.11, run * 0.030, az0 * 0.013 + 0.4), 0.0).r, wisp = 0.30 + 0.75 * wa + 1.55 * wb * wb * wa; // 5.2: long threads that wind around the beam
          float fall = smoothstep(1.5, 6.0, az0) * exp(-az0 / (JET_L * 0.42)) * (1.0 - smoothstep(JET_L * 0.7, JET_L * 1.2, az0)), lit = mix(b1 * 0.35 + core * 1.6, hull * 3.4 + core * 0.45, JET_EDGE) / W;
          col += tr * u_jet * side * fall * knot * wisp * lit * mix(J0, J1, mix(exp(-off * off * 7.0), smoothstep(0.3, 1.1, off) * 0.35, JET_EDGE)) * JET_LIGHT; } } }
` },
    /** the other star of the pair. STAR_R: radius, STAR_D: distance from the hole, STAR_T: speed on its way, STAR_I: tilt of the way, STAR_C: colour, STAR_S: how strong */
    star: { head: `uniform vec4 u_mate; // place in the frame of the ray (without the turn of space), radius
`, step: `
    if (tr > 0.01) { float cw = cos(w), sw = sin(w); vec3 c0 = vec3(cw * u_mate.x + sw * u_mate.y, -sw * u_mate.x + cw * u_mate.y, u_mate.z), d = p1 - p0, e = p0 - c0; float dl2 = max(dot(d, d), 1e-6), s0 = clamp(-dot(e, d) / dl2, 0.0, 1.0), rr = length(e + s0 * d) / u_mate.w;
      if (rr < 5.0) { float t0 = -dot(e, d) / dl2, hh = sqrt(max(1.0 - rr * rr, 0.0)) * u_mate.w / sqrt(dl2), th0 = t0 - hh; vec3 C = STAR_C;
        float tx = t0 + hh; if (rr < 1.0 && th0 <= 1.0 && tx > 0.0) { th0 = max(th0, 0.0); vec3 q = (e + th0 * d) / u_mate.w; float mu = sqrt(max(1.0 - rr * rr, 0.0)), gr = textureLod(u_puff, q * 1.9 + u_time * 0.002, 0.0).r * 0.6 + textureLod(u_puff, q * 5.3 - u_time * 0.003, 0.0).r * 0.4; col += tr * C * STAR_S * (0.30 + 0.70 * mu) * (0.72 + 0.56 * gr); tr = 0.0; }
        else if (s0 > 0.0 && s0 < 1.0) col += tr * C * STAR_S * (exp(-(rr - 1.0) * 9.0) * 0.30 + 0.018 / (0.3 + rr * rr)) * step(1.0, rr); } }
` },
    /** gas that flows from the star to the outer edge of the disk in a narrow bow. u_flow: angle of the star */
    stream: { head: `uniform float u_flow;
`, grain: `
        { float x0 = STREAM_R - lr, at = u_flow - 1.9 * x0, dp = abs(mod(phi - at + PI, TAU) - PI), bow = exp(-dp * dp / (0.0035 + 0.07 * x0 * x0)) * smoothstep(STREAM_R - 0.95, STREAM_R - 0.55, lr) * (1.0 - smoothstep(STREAM_R - 0.05, STREAM_R + 0.04, lr)) * exp(-y * y * 420.0); more += bow * (0.12 + 1.3 * c.b * c.b) * STREAM; }
` },
    /** bright places that run around close to the hole and are drawn out into short arcs (flares near Sagittarius A*) */
    hot: { head: `uniform vec4 u_spot[3]; // angle, ln r, strength, length
`, grain: `
        for (int e = 0; e < 3; e++) { vec4 q = u_spot[e]; if (q.z < 0.004) continue; float dp = mod(phi - q.x + PI, TAU) - PI, dr = (lr - q.y) / 0.050, tail = dp < 0.0 ? dp / (0.55 * q.w) : dp / 0.10; float g0 = exp(-dr * dr * (1.0 + 0.8 * smoothstep(0.0, -1.0, dp)) - tail * tail - y * y * 90.0) * q.z * (0.35 + 1.3 * c.b); more += 0.17 * g0; hotter += 2.4 * g0; }
` },
    /** the disk is a spiral: ARMS arms, ARM_P: how tightly wound, ARM_A: how strong, ARM_W: their own slow turn */
    arms: { none: 'true', grain: `
        { float s0 = 0.5 + 0.5 * cos(ARMS * (phi - ARM_W * u_time) + ARM_P * lr); s0 *= s0; mass *= mix(1.0, 0.12 + 1.9 * s0, ARM_A * smoothstep(1.9, 2.5, lr)); hotter += 0.5 * ARM_A * s0 * smoothstep(1.9, 2.6, lr); }
` },
    /** one side of the ring holds more matter than the other (M87*) */
    lean: { none: 'true', grain: `
        { float s0 = 0.5 + 0.5 * cos(phi - LEAN_AT - 0.012 * u_time); mass *= mix(1.0, 0.35 + 1.3 * s0, LEAN_A); hotter += 0.45 * LEAN_A * s0; }
` },
    /** cold dust around the disk that swallows light (Centaurus A). DUST: how dense */
    dust: { flat: { D0: ['vec3', 'heat(0.30)'], DT: ['float', 'orbit(22.0) * u_time'] }, none: '(lr < DUST_IN || abs(y) > 0.085 + 2.7 * DUST_H)', grain: `
        if (lr > DUST_IN) { float dz = (y - 0.055 * sin(phi + 0.6) - 0.03 * sin(2.0 * phi + 2.0)) / DUST_H, b0 = smoothstep(DUST_IN, DUST_IN + 0.42, lr) * (1.0 - smoothstep(3.45, 3.66, lr)) * exp(-dz * dz); if (b0 > 0.0012) { vec3 dp3 = vec3((phi - DT) * 9.0 / TAU, lr * 3.6, y * 5.5); float f0 = textureLod(u_puff, dp3 * 0.33, 0.0).r * 0.55 + textureLod(u_puff, dp3 * 1.1, 0.0).r * 0.45, f1 = smoothstep(0.34, 0.68, f0) * b0;
          float t0 = f1 * DUST * dl * veil * keep; col += tr * D0 * hot * (0.4 + 0.8 * f0) * 0.35 * (1.0 - exp(-t0 * 0.7)); tr *= exp(-t0); } }
` },
    /** the inner part of the disk empties and fills again (GRS 1915+105). u_gap: where it begins, as a multiple of the inner edge */
    gap: { head: `uniform float u_gap;
`, none: 'true', grain: `
        { float e0 = smoothstep(u_gap * 0.94, u_gap * 1.10, r / u_rin); mass *= mix(0.02, 1.0, e0); hotter += exp(-pow((r / u_rin - u_gap * 1.08) / 0.16, 2.0)) * 1.6 * smoothstep(1.02, 1.3, u_gap); }
` },
    /** a second, smaller hole (OJ 287). Each of the two bends the light by itself and the two are added up: good while they are far apart, and not a solution
     *  of Einstein's equations. The first hole must not rotate here (spin 0). u_two: place and mass, u_twoN: axis of its small disk */
    pair: { head: `uniform vec4 u_two; uniform vec3 u_twoN;
`, step: `
    if (tr > 0.01) { vec3 d = p1 - p0, e = p0 - u_two.xyz; float D = max(length(d), 1e-4); vec3 dn = d / D; float s0 = clamp(-dot(e, dn) / D, 0.0, 1.0), b = length(e + s0 * d), M2 = u_two.w;
      // its small, bright disk: a plane through its middle
      float f0 = dot(e, u_twoN), f1 = f0 + dot(d, u_twoN); if (f0 * f1 < 0.0) { vec3 q = e + d * (f0 / (f0 - f1)); float rq = length(q) / M2; if (rq > 2.9 && rq < 12.5) { vec3 a1 = normalize(cross(u_twoN, vec3(0.31, 0.95, 0.05))), a2 = cross(u_twoN, a1); float ph = atan(dot(q, a2), dot(q, a1)), wv = 1.9 / (rq * sqrt(rq)), l0 = log(rq), str = row1(l0 * 19.0) * 0.6 + row1(l0 * 47.0 + 5.0) * 0.4, cl = textureLod(u_plasma, vec2((ph - wv * u_time * 1.6) / TAU, fract(l0 * 0.55 + 0.2)), 1.5).b; vec3 vel = cross(u_twoN, q / max(length(q), 1e-4)); float be = 0.95 / sqrt(rq), dop = 1.0 / max(1.0 + dot(vel, dn) * be, 0.35), rim2 = smoothstep(2.9, 3.6, rq) * (1.0 - smoothstep(7.0, 12.5, rq)), a0 = rim2 * (0.35 + 0.9 * str * cl);
            col += tr * PAIR_C(3.4 / rq) * rim2 * (0.12 + 3.4 * str * str * (0.35 + cl)) * dop * dop * dop * (4.2 / rq) * PAIR_LIGHT; tr *= 1.0 - min(a0 * 0.75, 0.9); } }
      if (b < 2.75 * M2 && s0 < 1.0) { tr = 0.0; break; } }
`, kick: `
    { vec3 at = n / u, e = u_two.xyz - at; vec3 V = -v / (u * u) * n + m / u; float VL = length(V); vec3 dn = V / max(VL, 1e-5); float seg = h * VL, x1 = -dot(e, dn), x0 = x1 - seg; vec3 side = e + x1 * dn; float b2 = max(dot(side, side), 1.0 * u_two.w * u_two.w), b = sqrt(b2);
      // the share of the bending 4 M / b that belongs to this piece of the way
      float al2 = 2.0 * u_two.w / b * (x1 / sqrt(x1 * x1 + b2) - x0 / sqrt(x0 * x0 + b2)); al2 *= 1.0 + 1.6 * u_two.w / b; if (al2 > 1e-5) { vec3 V2 = VL * normalize(dn + side / b * min(al2, 1.2)); float vr = dot(V2, n); v = -u * u * vr; m = u * (V2 - vr * n); K = max(dot(m, m), 1e-6); l = -(n.x * m.y - n.y * m.x); k1 = -K; k2 = 3.0 * K * u_lens; h = u_turn / sqrt(K + 20.0); } }
` },
    /** light echoes: rings on sheets of dust far in front of the hole, much nearer to us. They are NOT around the horizon; they grow while the light arrives over
     *  longer and longer ways. u_echo: age of the last three outbursts (0 .. 1), below 0: none */
    echo: { filmHead: `uniform vec3 u_echo;
`, film: `
  { vec2 e0 = (gl_FragCoord.xy - u_mid) / min(u_size.x, u_size.y); float r0 = length(e0), an = atan(e0.y, e0.x); vec3 add = vec3(0.0);
    for (int k = 0; k < 3; k++) { float age = k == 0 ? u_echo.x : k == 1 ? u_echo.y : u_echo.z; if (age < 0.0 || age > 1.0) continue; float life = smoothstep(0.0, 0.10, age) * pow(1.0 - age, 1.4);
      for (int j = 0; j < 4; j++) { float R = 1.05 * sqrt(age) * (0.42 + 0.235 * float(j)), wd = 0.0030 + 0.007 * float(j == 1) + 0.010 * age, x = (r0 - R) / wd; if (abs(x) > 5.0) continue; vec3 at = vec3(e0 * (2.1 + 0.4 * float(j)), 0.17 * float(j) + 0.05 * float(k)); float dust = textureLod(u_puff, at, 0.0).r * 0.6 + textureLod(u_puff, at * 3.7 + 0.3, 0.0).r * 0.4; float lum = (x < 0.0 ? 0.75 * exp(-x * x * 0.30) + 0.25 * exp(x * 0.7) : exp(-x * x * 2.2)) * mix(0.10, 1.0, smoothstep(0.22, 0.86, dust + 0.14 * sin(an + float(j) * 1.9) + 0.08 * sin(an * 3.0 + float(k) * 2.4))); add += lum * life * mix(ECHO_A, ECHO_B, float(j) / 3.0) * (1.1 - 0.17 * float(j)); } }
    c += add * ECHO * u_show.x; }
` },
    /** large faint clouds far behind everything (the glowing gas around TON 618; the starry middle of the Milky Way) */
    veil: { film: `
  if (open > 0.003) { vec3 p = az * end; float n1 = textureLod(u_puff, p * 0.55 + 0.2, 0.0).r, n2 = textureLod(u_puff, p * 1.45 + n1 * 0.35, 0.0).r, n3 = textureLod(u_puff, p * 4.2 + 0.6, 0.0).r, f = smoothstep(0.42, 0.92, n1 * 0.50 + n2 * 0.34 + n3 * 0.24); light += (mix(VEIL_A, VEIL_B, n2) * f * f * (0.35 + 0.9 * n3)) * VEIL * (1.0 - 0.8 * u_true); }
` },
  };
  /** the pieces for the shaders of one scene: { rays: {head, flat, step, grain, none, kick, defs}, film: {head, body, defs} } */
  function build(names, defs) {
    const o = { flat: {}, head: '', step: '', grain: '', kick: '', filmHead: '', film: '' }; for (const n of names || []) { const m = M[n]; if (!m) throw new Error('no part ' + n); Object.assign(o.flat, m.flat); for (const k in o) if (k !== 'flat' && m[k]) o[k] += (o[k].includes(m[k]) ? '' : m[k]); }
    o.none = (names || []).filter((n) => M[n].grain).map((n) => M[n].none || 'false').join(' && '); const num = (v) => (Array.isArray(v) ? `vec3(${v.map((x) => x.toFixed(4)).join(', ')})` : typeof v === 'number' ? v.toFixed(4) : v); o.defs = Object.entries(defs || {}).map(([k, v]) => `#define ${k} ${num(v)}\n`).join(''); return o;
  }
  L.EfaiModules = { M, build };
})();
