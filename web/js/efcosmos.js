/* Pagae 5.0 - Cosmic Collection: the ten black holes. This file says what each of them looks like and how it moves; efspace.js draws it with the parts of
 * efmodules.js, efaisky.js puts it behind Efai. What is known about them, with sources, is in efatlas.js; how they sound in efsound.js.
 *
 * A profile:
 *   pal     five colours from the cold rim to the hottest matter (chosen by art, not the light one would see)
 *   parts   which parts of efmodules.js, defs: their numbers; both are compiled in
 *   disk    numbers of the disk that are compiled in (BASE in efspace.js)
 *   k       factors that can change while it runs (FLAT in efspace.js); film: colours of stars and clouds, saturation
 *   spin    how fast the hole turns (0 .. 0.98). Where it is not known well the note in efatlas.js says so
 *   view    where the camera stands: r in M, incl in degrees, fov, roll in radians
 *   earth   how high above the disk one stands when one looks from the Earth, in degrees, where it is known (the scientific look; efatlas.js says how well)
 *   mood    how it moves: camera drift, pace of the matter, swell: how much the light breathes, events: how often something happens
 *   actor   what moves besides the disk. step(dt, s) writes the uniforms u
 * Distances and sizes are not to scale: a companion star or a second hole would be a point far outside the picture. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), TAU = 2 * Math.PI, sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const lin = (h, k) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2) * (k || 1)), pal = (...c) => c.map((x) => (Array.isArray(x) ? lin(x[0], x[1]) : lin(x)));
  /** the same row of chances every time: a scene does not depend on Math.random, so a test sees what a reader sees */
  const dice = (seed) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
  /** a place on a tilted orbit, seen in the frame of the rays (which turns with the camera) */
  const place = (r, th, tilt, node, az) => { const x = r * Math.cos(th), y = r * Math.sin(th) * Math.cos(tilt), z = r * Math.sin(th) * Math.sin(tilt), a = node - az, c = Math.cos(a), s = Math.sin(a); return [c * x - s * y, s * x + c * y, z]; };
  const breath = (t, seed) => 0.5 * Math.sin(t * 0.61 + seed) + 0.3 * Math.sin(t * 1.43 + seed * 2.1) + 0.2 * Math.sin(t * 2.9 + seed * 0.7);

  /** bright spots that are born, run around with the matter and fade (Sagittarius A*) */
  const spots = (o) => () => { const rnd = dice(o.seed), u = { 'u_spot[0]': new Float32Array(12) }, S = [0, 1, 2].map((i) => ({ at: 0, r: 7, k: 0, life: 6, t: -i * o.gap })); let turn = 0;
    return { u, step(dt, s) { const v = u['u_spot[0]'], go = 1 + 0.8 * Math.max(0, s.act); turn += dt; S.forEach((p, i) => { p.t += dt * go; if (p.t > p.life + (p.rest || 0)) { p.t = 0; p.r = o.r0 + (o.r1 - o.r0) * rnd(); p.life = o.life * (0.7 + 0.7 * rnd()); p.rest = o.gap * rnd(); p.at = rnd() * TAU; p.k = 0.55 + 0.45 * rnd(); } const w = o.rate / (Math.pow(p.r, 1.5) + s.spin); p.at += w * dt * go * (s.speed || 1); const e = p.t > 0 && p.t < p.life && p.k ? Math.pow(Math.sin(Math.PI * p.t / p.life), 1.5) * p.k : 0; v[i * 4] = p.at % TAU; v[i * 4 + 1] = Math.log(p.r); v[i * 4 + 2] = e * o.k; v[i * 4 + 3] = 0.35 + 0.8 * p.t / p.life; }); } }; };
  /** a companion star, and where its gas arrives. It runs on its orbit when the reader turns the scene; left alone it glides back to where it can be seen (at: angle from
   *  the camera, sway: how far it swings around that place) */
  const mate = (o) => () => { let th = null, c = 0; const u = { u_mate: [0, 0, 0, o.size] }; if (o.flow) u.u_flow = 0; return { u, step(dt, s) { c += dt * TAU / o.period; const goal = s.pose.az + o.at + o.sway * Math.sin(c); if (th === null) th = goal; { let d = (goal - th) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; th += d * (1 - Math.exp(-dt / 9)); } const p = place(o.r, th, 0, 0, s.pose.az); u.u_mate = [p[0], p[1], (o.lift || 0) * Math.sin(c * 0.7 + 1), o.size * (1 + 0.006 * Math.sin(s.t * 0.8))]; if (o.flow) u.u_flow = th % TAU; } }; };

  const P = {
    /** 01: thick, heavy torus of gold; one side holds more. Seen from half above, so that it is a crescent and not a line */
    m87: { no: 1, pal: pal('#1c0701', ['#ff4500', 0.55], '#ff7900', '#ffb347', '#ffe5a0'), parts: ['lean'], defs: { LEAN_AT: 2.2, LEAN_A: 0.85 }, disk: { THICK: 2.7, YMAX: 0.50, RO1: 2.55, RO2: 3.35, CLOUDS: 1.25, THREADS: 0.30, HAZE: 7.0, DOPPLER: 1.15, RATE: 1.9, TORN: 1.35, SPARKS: 0.22 },
      k: { gain: 1.15, bloom: 1.35, sheets: 0.35, band: 0.25, stars: 0.75, motes: 0.8 }, film: { starC: [1.1, 0.92, 0.72], gasC: [1.1, 0.75, 0.45], crown: [1, 0.72, 0.38], sat: 1.20 }, spin: 0.9, earth: 73, view: { r: 46, incl: 33, fov: 42, roll: -0.14 }, mood: { drift: 0.55, pace: 0.8, swell: 0.05 } },
    /** 02: razor thin sheets that one can look through, a bright rim, the blue star and the bow of gas from it */
    cygnus: { no: 2, pal: pal('#020818', '#071a52', '#005bff', '#00bfff', '#eafbff'), parts: ['star', 'stream'], defs: { STAR_C: [0.62, 0.80, 1.0], STAR_S: 3.4, STREAM: 0.8, STREAM_R: 3.22 }, disk: { THICK: 0.55, RO1: 2.45, RO2: 2.95, FAR: 3.3, THREADS: 1.6, HAZE: 0.4, RATE: 4.4, SPARKS: 0.9, HOTT: 0.72 },
      k: { gain: 1.25, glass: 0.55, crown: 0.75, band: 0.35, stars: 0.9, motes: 1.2 }, film: { starC: [0.86, 0.95, 1.1], gasC: [0.45, 0.7, 1.25], crown: [0.36, 0.70, 1.3], sat: 1.22 }, spin: 0.95, earth: 62, view: { r: 62, incl: 15, fov: 44, roll: -0.10 }, mood: { drift: 1.0, pace: 1.25, swell: 0.03 }, actor: mate({ r: 26, at: 1.95, sway: 0.28, period: 120, size: 5.2, flow: true }) },
    /** 03: a small, dense ring seen from high above, with flares that run around in it, in front of the stars of the Milky Way */
    sgra: { no: 3, pal: pal('#0c0220', ['#5a1fa8', 0.8], ['#b04bd8', 0.9], '#ff9a3c', '#ffe2b0'), parts: ['hot', 'veil'], defs: { VEIL_A: [0.32, 0.12, 0.55], VEIL_B: [0.85, 0.42, 0.16], VEIL: 0.055 }, disk: { THICK: 1.5, YMAX: 0.32, RO1: 1.95, RO2: 2.62, CLOUDS: 1.1, THREADS: 0.8, HAZE: 3.2, EDGE: 0, RATE: 3.4, TORN: 1.5, SPARKS: 0.7, HOTT: 0.92 },
      k: { gain: 1.35, bloom: 1.25, sheets: 0.55, band: 2.3, stars: 1.6 }, film: { starC: [1.02, 0.95, 1.0], gasC: [1.05, 0.72, 0.95], crown: [0.8, 0.5, 1.0], sat: 1.18 }, spin: 0.8, earth: 60, view: { r: 40, incl: 56, fov: 42, roll: 0.2 }, mood: { drift: 0.8, pace: 1.0, swell: 0.12 }, actor: spots({ seed: 91, gap: 4, r0: 6, r1: 10.5, life: 9, rate: 3.4, k: 1.0 }) },
    /** 04: seen from low above a disk that fills the whole picture; heavy layers, everything slow */
    ton: { no: 4, pal: pal('#0b0805', ['#8a6a3e', 0.7], '#d9b476', '#f5e2bd', '#fffaf0'), parts: ['veil', 'arms'], defs: { VEIL_A: [0.52, 0.42, 0.28], VEIL_B: [0.80, 0.74, 0.66], VEIL: 0.075, ARMS: 2, ARM_P: 2.2, ARM_A: 0.35, ARM_W: 0.02 }, disk: { THICK: 1.35, YMAX: 0.28, CLOUDS: 1.4, THREADS: 1.0, HAZE: 2.0, EDGE: 0.25, DOPPLER: 0.7, RATE: 1.0, SPARKS: 0.6 },
      k: { gain: 1.1, heat: 1.12, bloom: 1.5, band: 0.2, stars: 0.6, motes: 1.5 }, film: { starC: [1.05, 1.0, 0.92], gasC: [1.0, 0.86, 0.66], crown: [1, 0.9, 0.72], sat: 1.06 }, spin: 0.6, view: { r: 24, incl: 7, fov: 58, roll: 0.05 }, mood: { drift: 0.3, pace: 0.55, swell: 0.02 } },
    /** 05: tight, fast spiral; the inner disk empties and fills again, and each time the jets grow stronger */
    grs: { no: 5, pal: pal('#120103', ['#6b0a1c', 0.9], '#e01b2c', '#ff6a45', '#ffd9c6'), parts: ['jet', 'arms', 'gap'], defs: { JET_W: 0.60, JET_K: 0.24, JET_L: 38, JET_UP: 1.0, JET_DOWN: 0.55, JET_EDGE: 0, JET_KNOT: 0.8, JET_V: 5.5, JET_LIGHT: 1.7, ARMS: 3, ARM_P: 5.2, ARM_A: 0.75, ARM_W: 0.30 }, disk: { THICK: 0.8, RO1: 2.6, RO2: 3.05, THREADS: 1.3, RATE: 5.6, DOPPLER: 1.1, SPARKS: 0.45, CLOUDS: 1.4, HAZE: 2.0 },
      k: { gain: 2.0, sheets: 0.8, bloom: 1.3, band: 0.25, stars: 0.8, motes: 1.3 }, film: { starC: [1.05, 0.9, 0.86], gasC: [1.15, 0.5, 0.45], crown: [1, 0.35, 0.28], sat: 1.22 }, spin: 0.98, earth: 30, view: { r: 48, incl: 27, fov: 46, roll: 0.34 }, mood: { drift: 1.5, pace: 1.5, swell: 0.06 },
      actor: () => { const u = { u_jet: 0.6, u_gap: 1 }; let c = 3; return { u, step(dt) { c = (c + dt / 15) % 1; const empty = sm(0.55, 0.64, c) * (1 - sm(0.66, 1, c)); u.u_gap = 1 + 1.7 * empty; u.u_jet = 0.65 + 0.75 * sm(0.60, 0.70, c) * (1 - sm(0.72, 0.98, c)); } }; } },
    /** 06: a soft disk, and far in front of it rings of light on sheets of dust, growing and fading */
    v404: { no: 6, pal: pal('#0d0214', ['#5b1a7a', 0.8], '#c22fb0', '#f08ad8', '#fff0fb'), parts: ['echo', 'arms'], defs: { ECHO: 0.42, ECHO_A: [0.95, 0.34, 0.85], ECHO_B: [0.48, 0.36, 1.0], ARMS: 1, ARM_P: 3.4, ARM_A: 0.55, ARM_W: 0.08 }, disk: { THICK: 1.0, RO1: 2.35, RO2: 2.95, CLOUDS: 0.9, HAZE: 2.4, DOPPLER: 0.8, RATE: 2.2, SPARKS: 0.45 },
      k: { gain: 1.5, bloom: 1.4, sheets: 0.6, band: 0.3, stars: 0.85, motes: 1.8 }, film: { starC: [1.0, 0.9, 1.06], gasC: [0.95, 0.5, 1.15], crown: [0.9, 0.5, 1.0], sat: 1.16 }, spin: 0.9, earth: 25, view: { r: 72, incl: 24, fov: 42, roll: 0.16 }, mood: { drift: 0.6, pace: 0.8, swell: 0.10 },
      actor: () => { const u = { u_echo: [0.62, 0.30, -1] }, PER = 42; let c = 0.62; return { u, step(dt, s) { c += dt / PER; const a = (k) => { const x = c - k / 3; return x < 0 ? -1 : x % 1; }; u.u_echo = [a(0), a(1), a(2)]; const young = Math.min(...u.u_echo.map((x) => (x < 0 ? 9 : x))); s.k.light = 1 + 0.28 * Math.exp(-young * 22) * sm(0, 0.02, young); } }; } },
    /** 07: a small, blinding heart and one very long beam across the picture */
    quasar: { no: 7, pal: pal('#010c10', '#034650', ['#0fa8ad', 0.95], '#63f0ea', '#f4ffff'), parts: ['jet'], defs: { JET_W: 0.50, JET_K: 0.115, JET_L: 95, JET_UP: 1.5, JET_DOWN: 0.03, JET_EDGE: 0, JET_KNOT: 0.95, JET_V: 2.6, JET_LIGHT: 1.05 }, disk: { THICK: 0.9, RO1: 2.45, RO2: 3.0, CLOUDS: 1.3, HAZE: 1.8, EDGE: 0.4, RATE: 3.0, SPARKS: 0.25 },
      k: { gain: 2.9, heat: 1.25, bloom: 1.9, band: 0.15, stars: 0.7, motes: 1.4 }, film: { starC: [0.9, 1.0, 1.05], gasC: [0.4, 0.95, 1.0], crown: [0.5, 1.0, 1.0], sat: 1.14 }, spin: 0.9, earth: 78, view: { r: 88, incl: 21, fov: 46, roll: 0.72, cy: 0.05 }, mood: { drift: 0.5, pace: 1.0, swell: 0.03 },
      actor: () => { const u = { u_jet: 1 }; return { u, step(dt, s) { u.u_jet = 1 + 0.10 * breath(s.t * 0.4, 1.3) + 0.35 * Math.max(0, s.act); } }; } },
    /** 08: dark lanes of dust cut the disk in two; two jets, bright at their edges and hollow */
    cena: { no: 8, pal: pal('#010a07', '#044a34', ['#0fae72', 1.0], '#5ce6ae', '#ecfff5'), parts: ['dust', 'jet'], defs: { DUST: 1.5, DUST_H: 0.075, DUST_IN: 2.1, JET_W: 0.9, JET_K: 0.30, JET_L: 50, JET_UP: 1.0, JET_DOWN: 0.72, JET_EDGE: 1, JET_KNOT: 0.26, JET_V: 1.7, JET_LIGHT: 1.0 }, disk: { THICK: 1.5, YMAX: 0.30, CLOUDS: 1.1, HAZE: 3.0, EDGE: 0.6, RATE: 2.0, TORN: 1.2, SPARKS: 0.4 },
      k: { gain: 1.75, bloom: 1.35, sheets: 0.85, band: 0.35, stars: 0.75, motes: 1.4 }, film: { starC: [0.95, 1.04, 0.96], gasC: [0.45, 1.0, 0.72], crown: [0.5, 1.0, 0.75], sat: 1.24 }, spin: 0.7, earth: 45, view: { r: 66, incl: 9, fov: 48, roll: -0.55 }, mood: { drift: 0.5, pace: 0.75, swell: 0.06 },
      actor: () => { const u = { u_jet: 1 }; return { u, step(dt, s) { u.u_jet = 1 + 0.14 * breath(s.t * 0.33, 4.1) + 0.3 * Math.max(0, s.act); } }; } },
    /** 09: no disk at all. Only the bent light of the stars behind it, and once in a while its companion */
    gaia: { no: 9, bare: true, pal: pal('#040404', '#2a2c30', '#85888e', '#c9ccd2', '#ffffff'), parts: ['star'], defs: { STAR_C: [1.0, 0.95, 0.88], STAR_S: 2.4 }, disk: { CLOUDS: 0, THREADS: 0, HAZE: 0, SPARKS: 0, RO1: 1.2, RO2: 1.3 }, k: { gain: 1, bloom: 0.9, crown: 0.09, band: 1.5, stars: 2.3, motes: 0.10 }, film: { starC: [1.0, 1.0, 1.0], gasC: [0.80, 0.86, 0.95], crown: [1, 1, 1], sat: 0.65 },
      spin: 0.1, earth: 37, view: { r: 34, incl: 8, fov: 46, roll: 0 }, mood: { drift: 0.45, pace: 0.6, swell: 0 }, actor: mate({ r: 24, at: 2.45, sway: 0.9, period: 210, size: 1.3, lift: 7 }) },
    /** 10: two centres. The small hole swings around the big one on a tilted ellipse and passes its disk twice in each turn */
    oj: { no: 10, pal: pal('#030a1c', '#06337a', '#1f7dff', '#6fd6ff', '#f2fbff'), parts: ['pair', 'hot'], defs: { PAIR_LIGHT: 2.6 }, macros: 'vec3 PAIR_C(float t){ return mix(mix(vec3(0.20, 0.028, 0.004), vec3(1.0, 0.26, 0.035), smoothstep(0.15, 0.65, t)), vec3(1.0, 0.76, 0.42), smoothstep(0.6, 1.05, t)); }\n', disk: { THICK: 0.9, RO1: 2.35, RO2: 2.80, HAZE: 1.4, RATE: 3.0, HOTT: 0.95, SPARKS: 0.5 },
      k: { gain: 1.15, band: 0.3, stars: 0.9 }, film: { starC: [1, 1, 1], gasC: [0.6, 0.78, 1.1], crown: [0.5, 0.75, 1.1], sat: 1.22 }, spin: 0, view: { r: 62, incl: 22, fov: 46, roll: -0.08 }, mood: { drift: 0.8, pace: 1.0, swell: 0.05 },
      actor: () => { const u = { u_two: [0, 0, 0, 0.42], u_twoN: [0, 0, 1], 'u_spot[0]': new Float32Array(12) }, A = 23, E = 0.22, T = 58, tilt = 0.62; let M = 1.1, z0 = 0, hit = 9, at = 0, ra = 14;
        return { u, step(dt, s) { M = (M + dt * TAU / T) % TAU; let q = M; for (let i = 0; i < 5; i++) q = M + E * Math.sin(q); const r = A * (1 - E * Math.cos(q)), th = 2 * Math.atan2(Math.sqrt(1 + E) * Math.sin(q / 2), Math.sqrt(1 - E) * Math.cos(q / 2)), p = place(r, th + 0.7, tilt, M * 0.02, s.pose.az); u.u_two = [p[0], p[1], p[2], 0.42]; const nz = place(1, 0.9 + s.t * 0.01, 1.15, 0.4, s.pose.az), l = Math.hypot(nz[0], nz[1], 0.75); u.u_twoN = [nz[0] / l, nz[1] / l, 0.75 / l];
          hit += dt; if (z0 * p[2] < 0 && dt > 0) { hit = 0; ra = Math.min(r * 0.86, 17); at = Math.atan2(p[1], p[0]) + s.pose.az; } z0 = p[2]; const v = u['u_spot[0]'], e = hit < 8 ? sm(0, 0.8, hit) * Math.exp(-hit * 0.55) : 0; at += dt * 3.0 / Math.pow(ra, 1.5); v[0] = at % TAU; v[1] = Math.log(ra); v[2] = 1.5 * e; v[3] = 0.4 + 0.1 * hit; } }; } },
  };
  const IDS = Object.keys(P); for (const id of IDS) { P[id].id = id; P[id].mood = Object.assign({ drift: 1, pace: 1, swell: 0 }, P[id].mood); }
  /** where the camera stands: the composed view, or in the scientific look the height above the disk that we have from the Earth, with a level horizon */
  const viewOf = (p, truth) => (truth ? Object.assign({}, p.view, { roll: 0, cy: 0 }, p.earth ? { incl: p.earth } : null) : p.view);
  L.EfaiCosmos = { P, IDS, viewOf, get: (id) => P[id] || null, breath, place, lin };
})();
