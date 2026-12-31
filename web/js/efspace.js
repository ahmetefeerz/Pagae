/* Pagae 4.4 - Efai SPACE: a rotating black hole one can fly around, drawn live in WebGL 2.
 *
 * Every pixel follows its own ray of light backwards through the Kerr metric (the equations are explained in efkerr.js; the integrator
 * here is the same one, Runge-Kutta-Nystrom of fourth order, about 15 steps for a ray). While the ray crosses the matter around the
 * hole it collects light: a real volume, so it can be seen from above, from the side, from inside it, and behind the hole.
 *
 * Physics: the light paths, the shadow, the ring of light, all pictures of the disk, the inner edge (ISCO), the speed of the matter
 * (Kepler orbits), Doppler shift, beaming and redshift, the bending of the stars. Simplified: matter does not move while its light
 * is on the way; light that is scattered more than once is left out. Art: the shapes of the clouds, their thickness, the palette, and
 * that the matter thins out close to the camera.
 *
 * A frame: rays (HDR, fewer than the screen has points; second target: where the ray ends) -> put together over time, moved along with the
 * camera -> bloom -> film curve, with the stars drawn at full sharpness through the bent directions -> dust near the camera.
 *
 * Sharp at every level (4.7): the number of rays and the number of points of the picture are two different budgets. The picture that is put
 * together over time is nearly as fine as the screen on every level; the rays are spread over it, each frame in other places, and they
 * stand closest around the hole (aim). So a level with few rays needs some pictures more until everything is fine, and is not blurred.
 * The number of rays can change from one picture to the next (setShare) and nothing is allocated or compiled anew for it; between two
 * levels all numbers glide.
 * Lengths are in M = half a Schwarzschild radius. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), K = L.kerr, DIR = 'assets/efai/', RAD = Math.PI / 180;
  /** turn: angle of one step along the ray; steps: at most (a ray needs 13 to 29 on average; only the few that circle close to the ring
   *  of light need the limit, and cut short they would make the shadow too large); sub: samples of the matter in one step; layers: sheets of single
   *  sparks; stars: shells of stars; motes: dust. These come first when something has to give way.
   *  dpr, max: how fine the picture on the screen is (points for a CSS pixel, and at most, in millions); hist: the picture put together over time, as a
   *  share of that; mp: rays, in millions; aim: how closely they stand around the hole (smaller = closer) */
  const LEVEL = {
    ultra: { turn: 0.16, steps: 112, sub: 5, layers: 3, dpr: 2.25, max: 3.4, hist: 1, mp: 0.75, aim: 2.0, stars: 4, motes: 420, fps: 120 },
    high: { turn: 0.20, steps: 90, sub: 4, layers: 3, dpr: 2, max: 2.4, hist: 0.90, mp: 0.36, aim: 1.3, stars: 4, motes: 300, fps: 60 },
    balanced: { turn: 0.23, steps: 78, sub: 3, layers: 3, dpr: 1.75, max: 1.7, hist: 0.90, mp: 0.17, aim: 0.8, stars: 4, motes: 200, fps: 60 },
    performance: { turn: 0.26, steps: 68, sub: 3, layers: 3, dpr: 1.5, max: 1.15, hist: 0.90, mp: 0.075, aim: 0.7, stars: 3, motes: 110, fps: 30 },
  };
  /** what glides from one level to the next */
  const GLIDE = ['turn', 'steps', 'sub', 'layers', 'stars', 'motes', 'aim'], MOST = { steps: 112, sub: 5, layers: 3, stars: 4 }, LEAST = 0.40;
  const ORDER = ['ultra', 'high', 'balanced', 'performance'], ROUT = 40, SHELLS = [0, 1500, 620, 280];
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
#define ROUT ${ROUT.toFixed(1)}
#define LR0 0.1823216
#define LRS 3.5553481
#define PI 3.14159265
#define TAU 6.28318531
`;
  const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
  // t: 0 the cold rim ... 1 the hottest matter. Linear light.
  const COLOR = `
uniform float u_mono, u_ice, u_own; uniform vec3 u_pal[5]; // u_own: 0 = the three themes of Efai, 1 = the five colours of a scene (efcosmos.js)
vec3 heat(float t){
  if (u_own > 0.999) { vec3 q = mix(u_pal[0], u_pal[1], smoothstep(0.0, 0.30, t)); q = mix(q, u_pal[2], smoothstep(0.26, 0.58, t)); q = mix(q, u_pal[3], smoothstep(0.52, 0.80, t)); return mix(q, u_pal[4], smoothstep(0.80, 1.12, t)); }
  vec3 c = mix(vec3(0.050, 0.0075, 0.0022), vec3(0.42, 0.070, 0.014), smoothstep(0.0, 0.30, t));
  c = mix(c, vec3(1.0, 0.335, 0.085), smoothstep(0.26, 0.58, t)); c = mix(c, vec3(1.0, 0.70, 0.40), smoothstep(0.52, 0.80, t)); c = mix(c, vec3(0.93, 0.95, 1.0), smoothstep(0.80, 1.12, t));
  float m = mix(0.045, 0.98, smoothstep(0.02, 0.98, t)); m = mix(m, dot(c, vec3(0.30, 0.55, 0.15)), 0.25);
  // blue: the same heat as the other two, told from indigo to ice
  vec3 b = mix(vec3(0.0030, 0.0090, 0.050), vec3(0.012, 0.075, 0.40), smoothstep(0.0, 0.30, t)); b = mix(b, vec3(0.070, 0.33, 1.0), smoothstep(0.26, 0.58, t)); b = mix(b, vec3(0.40, 0.73, 1.0), smoothstep(0.52, 0.80, t)); b = mix(b, vec3(0.90, 0.96, 1.0), smoothstep(0.80, 1.12, t));
  c = mix(mix(c, m * vec3(0.972, 0.987, 1.0), u_mono), b, u_ice);
  if (u_own > 0.0) { vec3 q = mix(u_pal[0], u_pal[1], smoothstep(0.0, 0.30, t)); q = mix(q, u_pal[2], smoothstep(0.26, 0.58, t)); q = mix(q, u_pal[3], smoothstep(0.52, 0.80, t)); q = mix(q, u_pal[4], smoothstep(0.80, 1.12, t)); c = mix(c, q, u_own); }
  return c;
}
// the light of a lamp in the colour of the scene
vec3 tint(vec3 c){ if (u_own <= 0.0) return c; vec3 q = u_pal[3] / max(max(u_pal[3].r, max(u_pal[3].g, u_pal[3].b)), 1e-3); return mix(c, mix(vec3(1.0), q, 0.62), u_own); }
`;
  /** the camera: u_cam turns a direction on the screen (right, up, ahead) into the local one (out, down, along the turn); u_eye =
   *  (r, cos, sin of the polar angle, spin) */
  const CAM = `
uniform mat3 u_cam; uniform vec4 u_eye; uniform vec2 u_mid; uniform float u_px;
// the rays stand closer where the hole is. u_a0: centre and width (shares of the picture), u_a1: start and length; both ways are exact
uniform vec4 u_a0, u_a1;
vec2 toPicture(vec2 t){ return u_a0.xy + u_a0.zw * sinh(u_a1.xy + t * u_a1.zw); }
vec2 toRays(vec2 s){ return (asinh((s - u_a0.xy) / u_a0.zw) - u_a1.xy) / u_a1.zw; }
vec3 look(vec2 at){ vec2 q = (at - u_mid) * u_px; return u_cam * normalize(vec3(q, 1.0)); }
vec3 space(vec3 d){ return vec3(d.x * u_eye.z + d.y * u_eye.y, d.z, d.x * u_eye.y - d.y * u_eye.z); }
`;
  /** the numbers of the disk that are compiled in. BASE is the disk of the three themes of Efai; a scene of the Cosmic Collection changes some (efcosmos.js).
   *  THICK: height of the matter; YMAX: nothing is looked for above it; RO1, RO2: where it ends (ln r); CLOUDS, THREADS, HAZE: how much of each; EDGE: how dark the
   *  outer part is; DOPPLER: how much light the motion adds and takes; RATE: pace of the orbits; TORN: how torn the clouds are; SPARKS: single sparks */
  const BASE = { THICK: 1, YMAX: 0.21, RO1: 3.25, RO2: 3.66, CLOUDS: 1, THREADS: 1, HAZE: 1, EDGE: 1, DOPPLER: 1, RATE: 3.2, TORN: 1, SPARKS: 1, HOTT: 0.85, MAXL: 60 };
  const NONE = { head: '', flat: {}, none: '', step: '', grain: '', kick: '', filmHead: '', film: '', defs: '' }, num = (o) => Object.entries(o).map(([k, v]) => `#define ${k} ${Number(v).toFixed(4)}\n`).join('');
  /** 5.2: what depends only on the moment is worked out once for a frame, in the vertex program of the rays, and handed over as it is: not for every ray, and not for
   *  every one of its samples. ZI, ZO: the two zones of the flow: x how far it has turned, y its own speed, z, w the age of its two pictures; .._h: where these two are cut out and how much
   *  the first one counts; .._f: contrast */
  const FLATS = Object.assign({ W96: ['vec3', 'heat(0.96)'], W62: ['vec3', 'heat(0.62)'], WHOT: ['vec3', 'heat(HOTT)'], AT: ['vec3', 'vec3(orbit(9.0), orbit(12.0), 0.0) * u_time'] }, ...[['I', '4.6', '9.0', '0.0'], ['O', '17.0', '46.0', '3.3']].map(([n, r, P, id]) => ({ ['Z' + n]: ['vec4', `vec4(orbit(${r}) * u_time, orbit(${r}), fract(u_time / ${P}) * ${P}, fract(u_time / ${P} + 0.5) * ${P})`],
    ['Z' + n + '_h']: ['vec4', `vec4(h1(floor(u_time / ${P}) + ${id}), h1(floor(u_time / ${P} + 0.5) + ${id} + 7.7), 1.0 - abs(2.0 * fract(u_time / ${P}) - 1.0), 0.0)`], ['Z' + n + '_f']: ['vec4', `vec4(1.0, 0.0, 1.0, 0.0) + vec4(0.9, 1.0, 0.6, 1.0) * vec4(vec3(0.5 - abs(0.5 - abs(2.0 * fract(u_time / ${P}) - 1.0))), 1.0).xwxw`],
    ['Z' + n + '_t']: ['vec3', `vec3((fract(u_time / ${P}) > 0.5 ? fract(u_time / ${P}) - 0.5 : fract(u_time / ${P})) * ${P}, fract(u_time / ${P}) > 0.5 ? 0.5 : 0.0, 1.0 - pow(abs(4.0 * abs(fract(u_time / ${P}) - 0.5) - 1.0), 6.0))`] }))), flats = (X, way) => Object.entries(Object.assign({}, FLATS, X.flat)).map(([n, [t]]) => `flat ${way} ${t} ${n};\n`).join('');
  const HASH = `float h1(float n){ n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); } // no sine: it differs from one graphics chip to the next
float orbit(float r){ return RATE / (r * sqrt(r) + u_eye.w); }
`;
  /** 5.2: the table. What depends on the heat alone or on the distance alone is written into a small picture, 1024 points wide, when the colours or the hole change, and read from
   *  there: the same numbers as before for one look instead of some hundred steps of arithmetic for every sample. Rows: 0 heat(t), t = 0 .. 1.25; 1 a value for each cell of row1();
   *  2 light, temperature, heat of the disk at ln r = 0 .. 4; 3 how far out, cover of the clouds, darkness of the outer part, soft ends */
  /** the refresh times of the screens there are (ms), and the fewest rays, as a share of the level, that a hurry may leave. Below HURRY down to
   *  LAST the last pass gives way too: it is drawn a little smaller and enlarged, down to COARSE of the width while the camera moves and to CALM when it stands. Both come back by themselves */
  const BEAT = [16.67, 11.11, 8.33, 6.94], HURRY = 0.34, LAST = 0.17, COARSE = 0.62, CALM = 0.85, KNOWN = {}; // KNOWN: what each level could keep up with on this device, so that a scene does not begin with late pictures every time
  /** how many of the rays are left out as soon as the camera moves, before any picture is late: the start of a zoom is where a phone would stumble. The eye follows the movement, and the
   *  pictures before give what is missing. And a screen with 90 or 120 pictures a second gets the same rays a second as one with 60 (even), put together over the same time */
  const EASE = 0.3;
  const TABLE = 1024, LUT = HEAD + COLOR + `uniform float u_rin, u_heat; uniform vec4 u_disk; out vec4 o; // EDGE, RO1, RO2, inner end
float h1(float n){ n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); }
void main(){ float x = floor(gl_FragCoord.x) / ${TABLE - 1}.0; int row = int(gl_FragCoord.y);
  if (row == 0) { o = vec4(heat(x * 1.25), 1.0); return; } if (row == 1) { o = vec4(h1(floor(gl_FragCoord.x) + 7.0)); return; }
  float lr = x * 4.0, us = exp(-lr), hot = u_rin * us, T = 2.0503 * pow(hot, 0.75) * pow(max(1.0 - sqrt(min(hot, 1.0)), 0.0), 0.25), out1 = smoothstep(2.1, 3.62, lr);
  o = row == 2 ? vec4(T * T * T * mix(0.35, 1.0, smoothstep(0.10, 0.45, hot)), u_heat * pow(T, 1.35), T, 0.0) : vec4(out1, mix(0.56, 0.06, pow(out1, 0.75)), u_disk.x * smoothstep(2.72, 3.45, lr), smoothstep(u_disk.w, u_disk.w * 0.86, us) * (1.0 - smoothstep(u_disk.y, u_disk.z, lr))); }`;
  const RAYS_V = (X, D) => HEAD + num(Object.assign({}, BASE, D)) + X.defs + COLOR + 'uniform vec4 u_eye; uniform float u_time; in vec2 p;\n' + HASH + flats(X, 'out') + 'void main(){ gl_Position = vec4(p, 0.0, 1.0);\n' + Object.entries(Object.assign({}, FLATS, X.flat)).map(([n, [, v]]) => `  ${n} = ${v};\n`).join('') + '}';
  const RAYS = (X, D) => HEAD + num(Object.assign({}, BASE, D)) + X.defs + `#define STEPS ${MOST.steps}
#define SUB ${MOST.sub}
#define LAYERS ${MOST.layers}
` + COLOR + CAM + `
uniform sampler2D u_plasma, u_table; uniform sampler3D u_puff;
vec4 table(float x, float row){ return textureLod(u_table, vec2((clamp(x, 0.0, 1.0) * ${TABLE - 1}.0 + 0.5) / ${TABLE}.0, (row + 0.5) / 4.0), 0.0); }
#define heat(t) table((t) / 1.25, 0.0).rgb
uniform float u_cool;
uniform vec4 u_obs, u_obs2, u_show; uniform vec2 u_jit, u_rays, u_full; uniform int u_steps; uniform float u_sub, u_turn, u_layers, u_foot, u_fine, u_less, u_front, u_map, u_rich, u_time, u_rin, u_seed, u_act, u_pulse, u_bias, u_gain, u_lens, u_az, u_ring, u_few, u_glass; uniform vec2 u_wave;
layout(location = 0) out vec4 o; layout(location = 1) out vec4 o2;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
${HASH}${flats(X, 'in')}vec3 h3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float row1(float x){ float i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); return textureLod(u_table, vec2((i + f + 0.5) / ${TABLE}.0, 1.5 / 4.0), 0.0).r; }
// one zone of the flow. Matter runs on Kepler orbits; two pictures of it take turns, so it is always sheared and never wound up.
vec4 flow(float phi, float v, float w, vec4 Z, vec4 H, vec4 F, float lod){
  float a = phi - Z.x, d = w - Z.y; vec4 m = mix(textureLod(u_plasma, vec2((a - d * Z.w) / TAU + H.y, v), lod), textureLod(u_plasma, vec2((a - d * Z.z) / TAU + H.x, v), lod), H.z);
  return clamp(mix(vec4(0.5, m.g, 0.5, 0.5), m, F), 0.0, 1.0);
}
// the simulation (efsim.js): the same disk as a thin plane that is coloured by a number and not by its light.
// 0: temperature (its share of the highest one), 1: shift of the light, 2: speed of the matter as a share of the speed of light
vec3 scale(float x, float kind){
  if (kind < 0.5 || kind > 1.5) return heat(0.06 + 0.98 * pow(x, 1.25)) * mix(0.10, 1.0, x * x);
  float t = clamp((x - 1.0) * 2.1, -1.0, 1.0), k = smoothstep(0.0, 1.0, abs(t)); vec3 c = mix(vec3(0.085, 0.090, 0.10), t > 0.0 ? vec3(0.10, 0.42, 1.0) : vec3(1.0, 0.17, 0.045), k) * (0.75 + 0.55 * k); return mix(c, vec3(dot(c, vec3(0.32, 0.56, 0.12))) * 1.15, u_mono * 0.35);
}
vec4 matter(float phi, float lr, float r, float lod){
  float v = (lr - LR0) / LRS, w = orbit(r), z = smoothstep(1.95, 2.35, lr); vec4 m = vec4(0.0);
  if (z < 1.0) m += (1.0 - z) * flow(phi, v, w, ZI, ZI_h, ZI_f, lod); if (z > 0.0) m += z * flow(phi, v, w, ZO, ZO_h, ZO_f, lod); return m;
}
${X.head}void main(){
  vec3 d = look(toPicture((gl_FragCoord.xy + u_jit) / u_rays) * u_full); float a = u_eye.w, a2 = a * a, al = u_lens * a2, r0 = u_eye.x, x0 = u_eye.y, s0 = u_eye.z;
  // the light that arrives from this direction: energy far away, l = Lz / E, q = Carter / E^2. u_obs = lapse, omega, girth, sqrt(S)
  float E = u_obs.x - u_obs.y * u_obs.z * d.z, l = -u_obs.z * d.z / E, th = u_obs.w * d.y / E, q = th * th - a2 * x0 * x0 + l * l * x0 * x0 / (s0 * s0), K = max(q + l * l, 1e-6);
  float u = 1.0 / r0, v = -u_obs2.x * d.x / E, w = 0.0, k1 = u_lens * a2 - K, k2 = u_lens * 3.0 * ((l - a) * (l - a) + q), k3 = -2.0 * u_lens * a2 * q, h = u_turn / sqrt(K + 20.0), hole = 0.98 / u_obs2.y;
  vec3 n = vec3(s0, 0.0, x0), m = vec3(th * x0, -l / s0, -th * s0), col = vec3(0.0); float tr = 1.0, len = 0.0, noise = ign(gl_FragCoord.xy + 5.588238 * u_seed), free = 0.0, seen = 0.0, wd = 0.0, wt = 1e-5, nsub = u_sub, uin = 1.02 / u_rin, uout = ${D && (D.FAR || D.RO2) < 3.6 ? `exp(-${(D.FAR || D.RO2).toFixed(3)})` : '1.0 / ROUT'};
  for (int i = 0; i < STEPS; i++) { if (i >= u_steps) break;
    float g1 = u * (k1 + u * (k2 + u * k3)), z = n.z, f = -(K + 2.0 * al * z * z); vec3 F1 = f * n + vec3(0.0, 0.0, al * z);
    float ua = u + h * (0.5 * v + 0.125 * h * g1), g2 = ua * (k1 + ua * (k2 + ua * k3)); vec3 na = n + h * (0.5 * m + 0.125 * h * F1); f = -(K + 2.0 * al * na.z * na.z); vec3 F2 = f * na + vec3(0.0, 0.0, al * na.z);
    float ub = u + h * (v + 0.5 * h * g2), g3 = ub * (k1 + ub * (k2 + ub * k3)); vec3 nb = n + h * (m + 0.5 * h * F2); f = -(K + 2.0 * al * nb.z * nb.z); vec3 F3 = f * nb + vec3(0.0, 0.0, al * nb.z);
    float u1 = u + h * (v + h / 6.0 * (g1 + 2.0 * g2)), part = 1.0; vec3 n1 = n + h * (m + h / 6.0 * (F1 + 2.0 * F2)); float uc = min(ua, 0.6), w1 = w - u_lens * h * a * uc * (2.0 - a * l * uc) / (1.0 - 2.0 * uc + a2 * uc * uc);
    if (u1 <= 0.0) part = u / (u - u1);
    // does this step touch the matter?
    if (u_front > 0.0 && z * n1.z < 0.0 && tr > 0.01) {
      float s = z / (z - n1.z), su = u1 - u - h * v; vec3 sn = n1 - n - h * m; s -= (z + s * (h * m.z + s * sn.z)) / (h * m.z + 2.0 * s * sn.z); float us = u + s * (h * v + s * su);
      if (us > uout && us < uin / 1.02) {
        vec3 ns = n + s * (h * m + s * sn); float r = 1.0 / us, lr = log(r), done = smoothstep(u_front, u_front - 3.0, r), edge = (r - u_front) / 0.38, us15 = us * sqrt(us), phi = atan(ns.y, ns.x) + u_az + mix(w, w1, s), hot = u_rin * us; edge = exp(-edge * edge);
        if (done + edge > 0.01) {
          float g = sqrt(max(1.0 - 3.0 * us + 2.0 * a * us15, 0.0)) / (1.0 + a * us15) / max(1.0 - l * us15 / (1.0 + a * us15), 0.12), T = 2.0503 * pow(hot, 0.75) * pow(max(1.0 - sqrt(min(hot, 1.0)), 0.0), 0.25), dl2 = r * r - 2.0 * r + a2, be = (r * r - 2.0 * a * sqrt(r) + a2) / (sqrt(dl2) * (r * sqrt(r) + a));
          float x = u_map < 0.5 ? T : u_map < 1.5 ? g : clamp(be * 1.55, 0.0, 1.0), steps = u_map < 0.5 ? 12.0 : u_map < 1.5 ? 12.0 : 16.0, q0 = x * steps, qf = fract(q0), xq = (floor(q0) + smoothstep(0.92, 1.0, qf)) / steps + 0.5 / steps;
          float fp = clamp(log2(max(u_foot * len * us * 326.0 * 1.4, 0.02)), 0.0, 6.0); vec4 c = matter(phi, lr, r, fp); vec3 val = (scale(mix(x, xq, 0.72), u_map) * (0.42 + 0.62 * c.b + 0.9 * c.g * c.g) + scale(x, u_map) * 0.9 * smoothstep(0.90, 0.97, qf) * smoothstep(1.0, 0.985, qf)) * smoothstep(uin / 1.02, uin * 0.93, us) * (1.0 - smoothstep(3.30, 3.66, lr) * 0.9);
          float cov = u_show.x * done * 0.80 * (1.0 - smoothstep(3.25, 3.66, lr)); col += tr * (val * cov * 0.85 + heat(0.80) * edge * (0.25 + 2.0 * c.b * c.b + 1.2 * c.g) * u_show.x); tr *= 1.0 - cov;
        }
      }
    }
${X.step ? `    { float ue = max(u1, 0.0025); vec3 p0 = n / u, p1 = mix(n, n1, u1 < 0.0025 ? clamp((u - ue) / max(u - u1, 1e-6), 0.0, 1.0) : 1.0) / ue;${X.step}    }
` : ''}    float lo = min(u, u1), hi = max(u, u1), zmin = z * n1.z < 0.0 ? 0.0 : min(abs(z), abs(n1.z));
    if (zmin < YMAX - 0.01 && hi > uout && lo < uin && tr > 0.015 && u_show.x > 0.0) { float real = 1.0;
      if (z * n1.z < 0.0) seen += 1.0; float su = u1 - u - h * v; vec3 sn = n1 - n - h * m; float keep = u_show.x;
      // 5.2: only the piece of the step that lies inside the matter is looked at, so no sample falls into empty space. And samples go where they are seen: few for the dark
      // outer part, for what is behind dense matter, for what is seen a second time and for the thin veil right before the eye
      float sa = 0.0, sb = 1.0, dz = n1.z - z, du = u1 - u; if (abs(dz) > 1e-5) { float q0 = (-YMAX - 0.004 - z) / dz, q1 = (YMAX + 0.004 - z) / dz; sa = max(sa, min(q0, q1)); sb = min(sb, max(q0, q1)); }
      if (abs(du) > 1e-6) { float q0 = (uout - u) / du, q1 = (uin - u) / du; if (u < uout) sa = max(sa, q0 - 0.05); if (u1 < uout) sb = min(sb, q0 + 0.05); if (u > uin) sa = max(sa, q1 - 0.05); if (u1 > uin) sb = min(sb, q1 + 0.05); }
      float span = sb - sa, many = clamp(ceil(nsub * min(span * 1.5, 1.0) * mix(0.35, 1.0, smoothstep(0.08, 0.50, u_rin * 0.5 * (lo + hi))) * mix(0.4, 1.0, smoothstep(1.0, 9.0, len + 0.5 * h * sqrt(v * v + K * u * u) / (u * u1))) * mix(0.45, 1.0, smoothstep(0.02, 0.60, tr)) * (seen > 1.5 ? 0.6 : 1.0) - 0.25), 1.0, float(SUB)), sm = 0.5 * (sa + sb); vec2 nm = (n + sm * (h * m + sm * sn)).xy; float phm = atan(nm.y, nm.x) + u_az;
      if (span > 0.0 && 1.0 / hi > u_front - 3.0) for (int j = 0; j < SUB; j++) { if (float(j) >= many) break;
        float s = sa + (float(j) + noise) / many * span, us = u + s * (h * v + s * su); vec3 ns = n + s * (h * m + s * sn); if (us < uout || us > uin) continue; float y = ns.z; if (abs(y) > YMAX) continue;
        float ta = (nm.x * ns.y - nm.y * ns.x) / max(dot(nm, ns.xy), 1e-4); // the angle from the middle of the step: small, so three terms are exact
        float r = 1.0 / us, lr = log(r), phi = phm + ta * (1.0 - ta * ta * (0.33333 - 0.2 * ta * ta)) + mix(w, w1, s), vs = v + s * (h * g1), path = h / us * sqrt(vs * vs + K * us * us), dl = path * span / many, tilt = abs(m.z + s * h * F1.z) * h / max(path, 1e-5);
        // way: how far this piece of matter is from the eye (M). Matter that is all around the camera is thin for it, so one flies through
        // wisps and not into a wall
        float way = len + s * h * sqrt(v * v + K * u * u) / (u * u), veil = smoothstep(0.6, 9.0, way); veil = veil * veil * 0.985 + 0.015; float raw = log2(max(u_foot * (len + s * path * r) * us / max(tilt, 0.22) * 326.0, 0.02)) + max(seen - 1.0, 0.0) * 0.8 - u_bias, lod = clamp(raw, 0.0, 6.0);
        // what lies above another piece of matter is a different piece: the picture leans with the height and is torn by noise in space
        vec3 pp = vec3((phi - AT.x) * 12.0 / TAU, lr * 2.4, y * 9.0 + u_time * 0.006); float puff = textureLod(u_puff, pp, clamp(lod - 1.0, 0.0, 4.0)).r; float lean = y * 1.5 + (puff - 0.5) * 0.10; lr += lean; phi += y * 1.1 + (puff - 0.5) * 0.07;
        vec4 c = matter(phi, lr, r, lod); lr -= lean; vec4 q3 = table(lr / 4.0, 3.0); float out1 = q3.x, hot = u_rin * us;
        float fine = 1.0 - smoothstep(0.6, 3.2, lod), rough = raw + max(u_few - 0.5, 0.0) * 0.55, grain = 1.0 - smoothstep(-2.6, 0.2, raw + u_few);   // grain: u_few: with few rays (low levels) this finest layer would only be noise
        float cover = q3.y * mix(0.60, 1.0, smoothstep(5.0, 30.0, way)), yc = (c.a - 0.5) * 0.10 * THICK, e3 = y / (0.115 * THICK), hz = HAZE * 0.016 * exp(-e3 * e3) * puff * puff * (1.0 - out1 * 0.8);
${X.grain && X.none.includes('false') ? '' : `        // 5.2: a gap between the clouds is known before the fine layers are read: the most they could still add is not enough for a cloud here
        if (grain <= 0.02${X.none ? ' && ' + X.none : ''}) { float cr = min(c.r + 0.13 * fine + (rough < 1.3 ? 0.17 : 0.0), 1.0), cb = min(mix(c.b, c.b * 0.62 + 0.47, fine) + (rough < 1.3 ? 0.28 : 0.0), 1.0); if (cr - (1.0 - puff) * 0.20 * TORN - (0.5 - cb) * 0.42 * TORN <= 1.0 - cover && abs(y - yc * 1.3) > 0.025 + 0.058 * THICK && hz * (0.3 + cr) * veil * ${X.grain ? '2.2' : '1.0'} < 0.002) continue; }
`}        if (fine > 0.02) { bool in1 = lr < 2.15; float vv = (lr - LR0) / LRS, dd = orbit(r) - (in1 ? ZI.y : ZO.y); vec3 zt = in1 ? ZI_t : ZO_t; vec4 t = textureLod(u_plasma, vec2((phi - (in1 ? ZI.x : ZO.x) - dd * zt.x) * 3.0 / TAU + zt.y, fract(vv * 2.7 + 0.13)), lod + 1.5); fine *= zt.z; c.b = mix(c.b, clamp(c.b * 0.62 + t.b * 0.55 - 0.08, 0.0, 1.0), fine); c.g = mix(c.g, clamp(c.g * 0.8 + t.g * 0.45, 0.0, 1.0), fine); c.r = clamp(c.r + (t.r - 0.5) * 0.26 * fine, 0.0, 1.0); }
        // 1. clouds: torn, more of them inside, islands outside. 2. threads. 3. a thin haze above and below
        if (rough < 1.3) { float g = textureLod(u_puff, vec3(pp.x * 5.0, pp.y * 6.0, pp.z * 4.0 + lr * 3.0), 0.0).r - 0.5, k = 1.0 - smoothstep(0.2, 1.3, rough); c.b = clamp(c.b + g * 0.55 * k, 0.0, 1.0); c.r = clamp(c.r + g * 0.34 * k, 0.0, 1.0); }
        // so close that the picture of the flow is larger than its own points: a third, finer one, torn by noise in space
        if (grain > 0.02) { float wz = orbit(exp(floor(lr * 5.0 + 0.5) / 5.0)); vec4 t = textureLod(u_plasma, vec2((phi - wz * u_time) * 11.0 / TAU + (puff - 0.5) * 0.20, fract(lr * 2.3 + (puff - 0.5) * 0.16)), max(raw + 3.2 + u_few, 0.0)); float g = textureLod(u_puff, vec3((phi - wz * u_time) * 9.0, lr * 26.0, y * 60.0), 0.0).r; c.b = clamp(c.b + ((t.b - 0.42) * 0.85 + (g - 0.5) * 0.5) * grain, 0.0, 1.0); c.r = clamp(c.r + ((t.r - 0.5) * 0.55 + (g - 0.55) * 0.7) * grain, 0.0, 1.0); c.g *= mix(1.0, 0.4 + 1.2 * t.g, grain); }
        // 4.5: many thin sheets of flow, each a little hotter or darker than its neighbour. They lie along the orbits, so they are never wound up
        float thin = exp2(raw) / 326.0, lw = lr + 0.014 * sin(2.0 * (phi - AT.y) + lr * 5.0) + (c.r - 0.5) * 0.030, sheet = 0.5, lost = 0.0; { float a1 = 1.0 - smoothstep(0.35, 1.1, thin * 24.0), a2 = 1.0 - smoothstep(0.35, 1.1, thin * 61.0), a3 = 1.0 - smoothstep(0.35, 1.1, thin * 150.0); if (a1 > 0.0) sheet += (row1(lw * 24.0) - 0.5) * 0.62 * a1; if (a2 > 0.0) sheet += (row1(lw * 61.0) - 0.5) * 0.52 * a2; if (a3 > 0.0) sheet += (row1(lw * 150.0 + 40.0) - 0.5) * 0.42 * a3;
          // sheets too thin for this picture still shine: what they would add on average on the finest level is added evenly, so no level is darker than another
          if (u_less > 1.02) { vec3 fa = 1.0 - smoothstep(vec3(0.35), vec3(1.1), thin / u_less * vec3(24.0, 61.0, 150.0)); lost = dot(fa * fa - vec3(a1 * a1, a2 * a2, a3 * a3), vec3(0.0331, 0.0233, 0.0152)); } }
        float sh1 = clamp(sheet, 0.0, 1.0), sh2 = sh1 * sh1, edge2 = q3.z, sheets = mix(1.0, 0.035 + 9.0 * (sh2 * sh2 * (0.66 + 0.42 * sh1 - 0.08 * sh2) + lost), u_rich); // the power 4.2
        float body = smoothstep(1.0 - cover, 1.0 - cover + 0.22, c.r - (1.0 - puff) * 0.20 * TORN - (0.5 - c.b) * 0.42 * TORN), hgt = (0.030 + 0.085 * c.r * c.b + 0.02 * out1) * THICK, e1 = (y - yc) / hgt;
        float cloud = body * (0.30 + 1.4 * c.b * c.b) * exp(-e1 * e1), e2 = (y - yc * 1.3 - (c.b - 0.5) * 0.05) / (0.024 * THICK), thread = c.g * exp(-e2 * e2) * smoothstep(0.02, 0.4, c.r + 0.25 - out1 * 0.3), haze = hz * (0.3 + c.r);${D ? ' cloud *= CLOUDS; thread *= THREADS;' : ''}${X.grain ? ` float mass = 1.0, more = 0.0, hotter = 0.0;${X.grain}        cloud *= mass; thread *= mass; haze *= mass;` : ''}${D && D.RO2 < 3.6 ? ' { float cut = 1.0 - smoothstep(RO1, RO2, lr); cloud *= cut; thread *= cut; haze *= cut; }' : ''}
        float rim = q3.w, rho = (cloud * mix(1.0, (0.35 + 0.9 * sheet) * (1.0 - 0.62 * edge2), u_rich) + haze * (1.0 - 0.7 * u_rich * edge2) + 0.35 * thread) * ${X.grain ? '(rim + more / max(cloud + haze + 0.35 * thread, 1e-4))' : 'rim'} * veil; real = smoothstep(u_front - 3.0, u_front, r); rho *= real; if (u_glass > 0.0) rho *= 1.0 - u_glass * (1.0 - (0.10 + 1.25 * pow(sh1, 2.6)) * (1.0 - smoothstep(2.45, 3.12, lr))); if (rho + thread * veil * real < 0.002) continue;
        // the matter's own light: temperature of a thin disk, shift and beaming from its orbit
        float us15 = us * sqrt(us), g = sqrt(max(1.0 - 3.0 * us + 2.0 * a * us15, 0.02)) / (1.0 + a * us15) / max(1.0 - l * us15 / (1.0 + a * us15), 0.12); g = mix(1.0, g, DOPPLER * u_show.y * (1.0 - 0.72 * u_glass)); // u_glass: the disk of the example film, thin and clear: one sees the hole through it
        vec4 q2 = table(lr / 4.0, 2.0); float T = q2.z, t = q2.y * (0.40 + 0.58 * g) * (0.72 + 0.40 * c.b);
        // 4.7: a ring of light on its way through the disk (efworld.js)
        float run = 0.0; if (u_wave.y > 0.0) { run = (lr - u_wave.x) / 0.17; run = 2.2 * exp(-run * run); }
        vec3 glow = heat(t) * q2.x * ((0.05 + 4.2 * c.b * c.b * c.b * c.b) * (cloud + haze) + 5.0 * thread * rim) * (1.0 + 0.8 * u_act * c.b + 1.6 * u_pulse * T + u_wave.y * run) * (seen > 1.5 ? 1.30 + 1.5 * u_ring : 1.0) * sheets * mix(1.0, (1.95 - 0.95 * u_mono) * (1.0 - 0.80 * edge2), u_rich);${X.grain ? ' glow = glow * (1.0 + hotter) + WHOT * more * 1.6;' : ''}
        // a cooler light on the innermost and the outermost bands (cinematic theme only; art, not temperature)
        if (u_cool > 0.0) { float cool = u_cool * (0.78 * smoothstep(2.62, 3.20, lr) * smoothstep(0.35, 0.65, c.a + (sheet - 0.5) * 0.8) + 0.62 * smoothstep(0.62, 0.80, hot) * smoothstep(0.42, 0.62, sheet)); glow = mix(glow, dot(glow, vec3(0.42, 0.42, 0.16)) * vec3(0.16, 0.72, 2.10), min(cool * 1.15, 0.96)); }
        // light from the hot inside, dimmed by what stands in between: gives the clouds a lit and a dark side
        float block = hot < 0.06 ? 0.5 : textureLod(u_plasma, vec2((phi - orbit(max(r, 5.0)) * u_time) / TAU + 0.31, (lr - 0.10 - LR0) / LRS), lod + 1.6).r, /* that far out this light is under one part in 250 */ sh = exp(-4.2 * max(block - 0.30, 0.0)) * (0.10 + 0.9 * c.b * c.b) * (0.35 + 0.65 * clamp(e1 * 0.8 + 0.5, 0.0, 1.0));
        vec3 lit = mix(W96, W62, 0.25 + 0.5 * out1) * hot * hot * sh * 1.25 * (cloud + haze * 1.5) * (1.0 + 0.9 * u_pulse + 0.8 * u_wave.y * run) * mix(1.0, (0.30 + 1.0 * sheet) * (1.0 - 0.80 * edge2) * (1.0 - 0.35 * u_mono), u_rich); if (u_cool > 0.0) lit = mix(lit, dot(lit, vec3(0.4, 0.4, 0.2)) * vec3(0.25, 0.75, 1.8), u_cool * edge2 * 0.85);
        float g3 = g * g * g * (1.0 - 0.50 * u_glass), tau = rho * dl * 26.0, thru = exp(-tau), sees = tr * dot(glow + lit, vec3(1.0)) * g3 * dl; wd += sees * way; wt += sees; col += tr * keep * veil * real * (glow + lit) * g3 * dl * 26.0 * u_gain * (1.0 - thru) / max(tau, 1e-4); tr *= mix(1.0, u_glass > 0.0 ? exp(-tau * (1.0 - 0.80 * u_glass)) : thru, keep);
      }
      // single sparks in thin sheets: each row runs on its own orbit, so neighbours drift apart. Found by the ray itself, therefore bent
      // like everything else
      for (int k = 0; k < LAYERS; k++) { float on = clamp(u_layers - float(k), 0.0, 1.0); if (on <= 0.0) break;
        float yk = (k == 0 ? 0.0 : k == 1 ? -1.0 : 1.0) * 0.055, za = z - yk, zb = n1.z - yk; if (za * zb >= 0.0 || seen > 2.5) continue; float s = za / (za - zb), us = u + s * (h * v + s * su); s += (yk - (z + s * (h * m.z + s * sn.z))) / (h * m.z + 2.0 * s * sn.z); us = u + s * (h * v + s * su); if (us < uout || us > uin * 0.96) continue;
        vec3 ns = n + s * (h * m + s * sn); float r = 1.0 / us, lr = log(r), row = lr * 17.0 + float(k) * 0.37, ri = floor(row), rc = exp((ri + 0.5 - float(k) * 0.37) / 17.0), wd = orbit(rc) * u_time, ca = (atan(ns.y, ns.x) + u_az + mix(w, w1, s) - wd) / TAU * 46.0 + h1(ri + float(k) * 31.0) * 46.0, ci = floor(ca); vec3 hs = h3(vec2(mod(ci, 46.0) + float(k) * 50.0, ri + 200.0));
        float out1 = smoothstep(2.0, 3.6, lr); if (hs.z > mix(0.80, 0.34, out1)) continue; vec2 off = vec2(ca - ci - 0.2 - 0.6 * hs.x, row - ri - 0.2 - 0.6 * hs.y) * vec2(TAU / 46.0, 1.0 / 17.0);
        vec3 dir = normalize(vec3(-l, -(v + s * h * g1) / us, m.z + s * h * F1.z)), D = vec3(off * vec2(0.36, 1.0), 0.0); D -= dir * dot(D, dir); float sz = 0.0024, fp = u_fine * (len + h * s * sqrt(v * v + K * u * u) / (u * u)) * us * 0.60, si = max(min(sz, fp * 1.9), fp), e = exp(-dot(D, D) / (si * si)); if (e < 0.004) continue;
        float hb = fract(hs.z * 57.0), us15 = us * sqrt(us), g = sqrt(max(1.0 - 3.0 * us + 2.0 * a * us15, 0.02)) / (1.0 + a * us15) / max(1.0 - l * us15 / (1.0 + a * us15), 0.12); g = mix(1.0, g, u_show.y); float hot = u_rin * us, T = pow(hot, 0.45);
        col += SPARKS * on * tr * keep * heat(min(0.45 + 0.6 * T, 1.0)) * e * (0.08 + 6.0 * pow(hb, 12.0)) * T * (1.0 - u_glass * smoothstep(2.5, 3.2, lr)) * min(1.0, sz * 3.2 / si) * (seen > 1.5 ? 0.35 : 1.0) * smoothstep(1.5, 7.0, len + h * s * sqrt(v * v + K * u * u) / (u * u)) * mix(1.0, g * g * g, 0.7) * u_gain * 1.7 * (1.0 + 1.5 * u_act) * mix(1.0, 0.45, smoothstep(u_front, u_front - 3.0, r));
      }
    }
    float vq = v + h / 6.0 * (g1 + 4.0 * g2 + g3); vec3 mq = m + h / 6.0 * (F1 + 4.0 * F2 + F3);
    if (part < 1.0) { n = normalize(mix(n, n1, part)); w = mix(w, w1, part); free = 1.0; break; }
    len += h * sqrt(v * v + K * u * u) / (u * u1); u = u1; v = vq; n = n1; m = mq; w = w1; if (u >= hole) { tr = 0.0; break; }
${X.kick}  }
  float cw = cos(w), sw = sin(w); n = vec3(cw * n.x - sw * n.y, sw * n.x + cw * n.y, n.z);
  o = vec4(${X.step ? 'clamp(col, vec3(0.0), vec3(MAXL))' : 'min(col, vec3(MAXL))'}, free > 0.5 ? tr : 0.0); o2 = vec4(free > 0.5 ? n - space(d) : vec3(0.0), (free > 0.5 ? 0.51 : 0.0) + 0.48 * (wt > 2e-5 ? min(wd / wt / r0, 1.0) : 1.0)); // w: above a half when the light got away, and in each half how far off the matter is that this ray sees (share of the way to the hole)
}`;
  // put together over time. The older picture is moved along with the camera: a direction next to the hole stays the same direction
  const STEADY = HEAD + CAM + `
uniform sampler2D u_new, u_old, u_ends; uniform vec3 u_from; uniform mat3 u_was; uniform vec4 u_wasMid; uniform vec2 u_jit, u_size, u_rays; uniform float u_keep, u_grow, u_loose; out vec4 o;
// 0.3: a bright grain cannot spoil the average, and the average is still not darker than the light that came
vec3 pack(vec3 c){ return c / (1.0 + 0.3 * max(c.r, max(c.g, c.b))); } vec3 open(vec3 c){ return c / max(1.0 - 0.3 * max(c.r, max(c.g, c.b)), 0.015); }
// the older picture is moved a little every time: read with a cubic, or it would get softer each time
vec4 older(vec2 at){
  vec2 t = floor(at - 0.5) + 0.5, f = at - t, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2, a = (t - 1.0) / u_size, b = (t + w2 / w12) / u_size, c = (t + 2.0) / u_size;
  vec4 r = textureLod(u_old, b, 0.0) * w12.x * w12.y + textureLod(u_old, vec2(a.x, b.y), 0.0) * w0.x * w12.y + textureLod(u_old, vec2(c.x, b.y), 0.0) * w3.x * w12.y + textureLod(u_old, vec2(b.x, a.y), 0.0) * w12.x * w0.y + textureLod(u_old, vec2(b.x, c.y), 0.0) * w12.x * w3.y;
  return max(r / (w12.x * w12.y + w0.x * w12.y + w3.x * w12.y + w12.x * w0.y + w12.x * w3.y), vec4(0.0));
}
void main(){
  // far: how many points of this picture lie between two rays, here
  vec2 at0 = gl_FragCoord.xy / u_size, x = (at0 - u_a0.xy) / u_a0.zw, far = max(u_a0.zw * sqrt(1.0 + x * x) * u_a1.zw * u_size / u_rays, vec2(0.6)), c = toRays(at0) * u_rays - u_jit; ivec2 i = ivec2(floor(c)), e = ivec2(u_rays) - 1; vec4 s = vec4(0.0), q = vec4(0.0), near = vec4(0.0); float wn = 0.0, best = 0.0; vec2 kw = max(vec2(2.2), 0.98 * min(far * far, vec2(5.8)));
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 j = i + ivec2(x, y); vec4 t = texelFetch(u_new, clamp(j, ivec2(0), e), 0); t.rgb = pack(t.rgb); s += t; q += t * t; vec2 dd = c - vec2(j) - 0.5; float w = exp(-dot(kw, dd * dd)) + 1e-5; near += t * w; wn += w; dd *= max(far, vec2(1.0)); best = max(best, exp(-0.8 * dot(dd, dd))); }
  near /= wn; s /= 9.0; vec4 dv = sqrt(max(q / 9.0 - s * s, 0.0)) * u_loose + 0.0015;
  // 5.2: where was this seen in the picture before? What is far, the hole and everything bent around it, grows as the hole does. Matter in front of it is nearer and passes faster: the
  // ray says how far off it is, so its place in space is known and where the camera of the picture before saw it (that it also runs on its orbit is not to be seen: its streaks lie along the orbit)
  vec3 d = look(gl_FragCoord.xy), dg = vec3(d.x, d.yz * u_grow); float D = 1.0, front = 0.0;
  if (u_from.x > 0.0) { // only while the camera moves. Read from the four rays around, and only where they agree: at an edge the picture would tear into little squares
    vec2 m = c - 0.5, f = fract(m); ivec2 k = ivec2(floor(m)); vec4 t = vec4(texelFetch(u_ends, clamp(k, ivec2(0), e), 0).w, texelFetch(u_ends, clamp(k + ivec2(1, 0), ivec2(0), e), 0).w, texelFetch(u_ends, clamp(k + ivec2(0, 1), ivec2(0), e), 0).w, texelFetch(u_ends, clamp(k + 1, ivec2(0), e), 0).w); t = (t - step(0.5, t) * 0.51) / 0.48;
    D = mix(mix(t.x, t.y, f.x), mix(t.z, t.w, f.x), f.y); front = (1.0 - smoothstep(0.80, 0.97, D)) * (1.0 - smoothstep(0.01, 0.05, max(max(t.x, t.y), max(t.z, t.w)) - min(min(t.x, t.y), min(t.z, t.w)))); }
  if (front > 0.0) { vec3 p = space(D * u_eye.x * d + vec3(u_eye.x, 0.0, 0.0)), g = vec3(p.x * u_from.z + p.z * u_from.y - u_from.x, p.x * u_from.y - p.z * u_from.z, p.y); dg = mix(dg / length(dg), g / max(length(g), 1e-3), front); }
  vec3 b = transpose(u_was) * dg; vec2 at = b.xy / max(b.z, 1e-3) / u_wasMid.z + u_wasMid.xy; float ok = b.z > 0.05 && all(greaterThan(at, vec2(0.45))) && all(lessThan(at, u_size - 0.45)) ? 1.0 : 0.0;
  // a ray that fell right on this point counts much, one that passed at a distance hardly counts
  vec4 h = older(at); h.rgb = pack(h.rgb); h = clamp(h, s - dv, s + dv); float few = clamp(max(far.x, far.y) - 1.0, 0.0, 2.0), k = u_keep * ok; k = 1.0 - (1.0 - k) * mix(1.0, mix(0.45, 0.10, min(few, 1.0)) + best * (0.9 + 0.2 * few), step(0.01, k)); vec4 r = mix(near, h, clamp(k, 0.0, 0.985)); o = vec4(open(r.rgb), r.a);
}`;
  const DOWN = HEAD + `
uniform sampler2D u_src; uniform vec2 u_one; uniform float u_first; out vec4 o;
void main(){ vec2 q = gl_FragCoord.xy * 2.0 * u_one; vec3 c = textureLod(u_src, q, 0.0).rgb * 4.0; for (int i = 0; i < 4; i++) c += textureLod(u_src, q + u_one * vec2(i < 2 ? -1.0 : 1.0, (i & 1) == 0 ? -1.0 : 1.0), 0.0).rgb; c *= 0.125; if (u_first > 0.5) c = min(c, vec3(9.0)); o = vec4(c, 1.0); }`;
  const RAISE = HEAD + `
uniform sampler2D u_src; uniform vec2 u_one, u_out; uniform float u_mul; out vec4 o;
void main(){ vec2 q = gl_FragCoord.xy / u_out; vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 d = vec2(i < 2 ? -1.0 : 1.0, (i & 1) == 0 ? -1.0 : 1.0) * u_one; c += textureLod(u_src, q + d, 0.0).rgb * 2.0 + textureLod(u_src, q + vec2(d.x, 0.0) * (d.y > 0.0 ? 2.0 : 0.0) + vec2(0.0, d.y) * (d.y > 0.0 ? 0.0 : 2.0), 0.0).rgb; } o = vec4(c / 12.0 * u_mul, 1.0); }`;
  // 5.2: the soft light of the sky, gas and the band of the galaxy. Nothing in it is finer than a few points, so it is worked out for one point in nine and read by the film
  const AIR = HEAD + CAM + `
uniform sampler2D u_ends, u_sky; uniform sampler3D u_puff; uniform vec4 u_show; uniform vec2 u_size, u_rays; uniform float u_mono, u_ice, u_own, u_az, u_rich; uniform vec3 u_gasC; out vec4 o;
float gas(vec3 d, float lod){ return dot(textureLod(u_sky, vec2(atan(d.y, d.x) / TAU + 0.5, asin(clamp(d.z, -1.0, 1.0)) / PI + 0.5), lod).rgb, vec3(0.34, 0.33, 0.33)); }
const vec3 POLE = vec3(0.2549, -0.8569, 0.4480);
void main(){
  vec2 q = gl_FragCoord.xy / u_size; vec3 flat0 = space(look(gl_FragCoord.xy));
  vec2 x = toRays(q) * u_rays - 0.5; ivec2 i = ivec2(floor(x)), e = ivec2(u_rays) - 1; vec2 f = x - vec2(i); vec4 z = vec4(0.0); for (int k = 0; k < 4; k++) { ivec2 b = ivec2(k & 1, k >> 1); vec4 t = texelFetch(u_ends, clamp(i + b, ivec2(0), e), 0); t.w = step(0.5, t.w); z += vec4(t.xyz * t.w, t.w) * mix(1.0 - f.x, f.x, float(b.x)) * mix(1.0 - f.y, f.y, float(b.y)); }
  vec3 end = normalize(flat0 + z.xyz / max(z.w, 1e-3)); float cz = cos(u_az), sz = sin(u_az); mat3 az = mat3(cz, sz, 0.0, -sz, cz, 0.0, 0.0, 0.0, 1.0);
  vec3 p = az * end; float ga = max(gas(p, 1.5) - 0.12, 0.0), gb = max(gas(p.yzx, 3.2) - 0.10, 0.0); vec3 light = mix(mix(vec3(1.0, 0.66, 0.44), vec3(0.94, 0.97, 1.0), u_mono), vec3(0.26, 0.52, 1.0), u_ice) * mix(vec3(1.0), u_gasC, u_own) * (ga * ga * 0.55 + ga * 0.030 + gb * 0.022) * u_show.w;
    if (u_rich > 0.0) { // the band of a galaxy: clouds of light with lanes of dust in the middle
      float l = dot(p, POLE), n1 = textureLod(u_puff, p * 0.90, 0.0).r, n2 = textureLod(u_puff, p * 2.3 + 0.37, 0.0).r, n3 = textureLod(u_puff, p * 6.1 + 0.11, 0.0).r, n4 = textureLod(u_puff, p * 15.0 + 0.71, 0.0).r, f = n1 * 0.42 + n2 * 0.28 + n3 * 0.18 + n4 * 0.12, lw = l + (n1 - 0.5) * 0.20 + (n2 - 0.5) * 0.10, wide = exp(-lw * lw * 15.0), core = exp(-lw * lw * 95.0);
      float lane = smoothstep(0.40, 0.66, n2 * 0.40 + n3 * 0.36 + n4 * 0.24 + 0.20 * exp(-pow(lw * 9.0, 2.0))) * exp(-pow((lw + (n1 - 0.5) * 0.10) * 6.0, 2.0)), lum = (wide * 0.030 + core * 0.085) * smoothstep(0.30, 0.78, f) * (0.35 + 1.3 * n3 * n3 + 0.9 * n4 * n4) * (1.0 - 0.93 * lane);
      vec3 hue = mix(mix(vec3(0.55, 0.72, 1.15), vec3(1.10, 0.80, 0.55), clamp(core * 1.2 + (n1 - 0.5), 0.0, 1.0)), vec3(0.95, 0.98, 1.02), u_mono); hue = mix(hue, vec3(0.38, 0.62, 1.15), u_ice * 0.85) * mix(vec3(1.0), u_gasC, u_own); light += hue * lum * 2.6 * u_show.w * u_rich; }
  o = vec4(light, 1.0);
}`;
  const FILM = (X) => HEAD + X.defs + `#define SHELLS ${MOST.stars}
` + CAM + `
uniform sampler2D u_scene, u_bloom, u_ends, u_sky, u_pages, u_air; uniform sampler3D u_puff; uniform vec4 u_shell, u_show; uniform vec2 u_size, u_spx, u_rays; uniform float u_true, u_mono, u_ice, u_energy, u_alpha, u_grain, u_bl, u_dpr, u_blue, u_time, u_az, u_star, u_grid, u_rich, u_shells, u_glass, u_own, u_sat; uniform vec3 u_rim, u_starC, u_gasC, u_crown; out vec4 o;
${X.filmHead}
// AgX, the short polynomial form; its low contrast is taken back by a power, so black stays black and white rolls off
vec3 agx(vec3 c){
  c = mat3(0.842479, 0.0423283, 0.0423756, 0.0784336, 0.878469, 0.0784336, 0.0792237, 0.0791661, 0.879142) * max(c, vec3(1e-7)); c = clamp((log2(c) + 12.47393) / 16.5, 0.0, 1.0); vec3 x2 = c * c, x4 = x2 * x2;
  c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
  return mat3(1.19688, -0.0528969, -0.0529716, -0.0980209, 1.1519, -0.0980435, -0.0990297, -0.0989612, 1.15107) * c;
}
vec4 smoothTap(vec2 q){ // Catmull-Rom in five taps: a smaller picture is drawn larger without going soft
  vec2 s = 1.0 / u_spx, x = q * s, t = floor(x - 0.5) + 0.5, f = x - t, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2, a = (t - 1.0) * u_spx, b = (t + w2 / w12) * u_spx, c = (t + 2.0) * u_spx;
  vec4 r = textureLod(u_scene, b, 0.0) * w12.x * w12.y + textureLod(u_scene, vec2(a.x, b.y), 0.0) * w0.x * w12.y + textureLod(u_scene, vec2(c.x, b.y), 0.0) * w3.x * w12.y + textureLod(u_scene, vec2(b.x, a.y), 0.0) * w12.x * w0.y + textureLod(u_scene, vec2(b.x, c.y), 0.0) * w12.x * w3.y;
  return max(r / (w12.x * w12.y + w0.x * w12.y + w3.x * w12.y + w12.x * w0.y + w12.x * w3.y), vec4(0.0));
}
vec4 h4(vec3 p){ vec4 q = fract(vec4(p.xyzx) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
float gas(vec3 d, float lod){ return dot(textureLod(u_sky, vec2(atan(d.y, d.x) / TAU + 0.5, asin(clamp(d.z, -1.0, 1.0)) / PI + 0.5), lod).rgb, vec3(0.34, 0.33, 0.33)); }
// one shell of stars: a grid on the faces of a cube, at most one star in a cell. Its picture is round on the screen however strongly
// the light is bent; its strength follows the size of the picture (magnification)
const vec3 POLE = vec3(0.2549, -0.8569, 0.4480);
float band(vec3 p){ float l = dot(p, POLE) + (gas(p.zxy, 4.0) - 0.22) * 0.22; return exp(-l * l * 34.0); }
float shell(vec3 d, vec3 dx, vec3 dy, float N, float seed, float share, float size, out float hue){
  vec3 a = abs(d); float f = a.x > a.y && a.x > a.z ? 0.0 : a.y > a.z ? 1.0 : 2.0, s; vec2 uv; if (f < 0.5) { s = sign(d.x); uv = d.yz / a.x; } else if (f < 1.5) { s = sign(d.y); uv = d.xz / a.y; } else { s = sign(d.z); uv = d.xy / a.z; } hue = 0.5;
  vec2 c = (uv * 0.5 + 0.5) * N, i = floor(c); vec4 h = h4(vec3(i, f * 2.0 + s + seed * 13.0)); vec2 p = (i + 0.2 + 0.6 * h.xy) / N * 2.0 - 1.0; vec3 t = f < 0.5 ? vec3(s, p) : f < 1.5 ? vec3(p.x, s, p.y) : vec3(p, s); t = normalize(t);
  float A = dot(dx, dx), B = dot(dx, dy), C = dot(dy, dy), D = max(A * C - B * B, 1e-20); vec3 e = t - d; float k = fract(h.z * 91.7), mag = k * k; mag *= mag * k; float sg = size * (0.52 + 0.55 * mag); if (dot(e, e) > 90.0 * sg * sg * (A + C)) return 0.0; vec2 g = vec2(dot(dx, e), dot(dy, e)), px = vec2(C * g.x - B * g.y, A * g.y - B * g.x) / D; float r2 = dot(px, px) / (sg * sg); hue = h.w; if (r2 > 90.0) return 0.0; // 5.2: no star near this point: that is so nearly everywhere, and it is known before anything is read
  // voids and groups: the haze far away decides how many stars there are
  float many = smoothstep(0.10, 0.34, gas(t, 5.0)); if (h.z > share * (0.10 + 1.5 * many * many + 2.4 * u_rich * band(t))) return 0.0;
  float cell = 2.0 / N, foot = sqrt(max(A, C)), fade = (1.0 - smoothstep(0.05, 0.16, foot * sg * 2.5 / cell)) * (1.0 - smoothstep(2.0, 6.0, foot / u_px)), grow = clamp(u_px * u_px / sqrt(D), 0.25, 3.0); return (exp(-r2) + 0.030 * mag * exp(-r2 * 0.09)) * (0.05 + 0.10 * k + 1.5 * mag) * fade * grow;
}
void main(){
  vec2 q = gl_FragCoord.xy / u_size; vec4 s = smoothTap(q); vec3 c = s.rgb; vec3 d = look(gl_FragCoord.xy), flat0 = space(d);
  // where the ray ends: read from the ray picture, but only from rays that got away
  vec2 x = toRays(q) * u_rays - 0.5; ivec2 i = ivec2(floor(x)), e = ivec2(u_rays) - 1; vec2 f = x - vec2(i); vec4 z = vec4(0.0); for (int k = 0; k < 4; k++) { ivec2 b = ivec2(k & 1, k >> 1); vec4 t = texelFetch(u_ends, clamp(i + b, ivec2(0), e), 0); t.w = step(0.5, t.w); z += vec4(t.xyz * t.w, t.w) * mix(1.0 - f.x, f.x, float(b.x)) * mix(1.0 - f.y, f.y, float(b.y)); }
  float whole = smoothstep(0.93, 0.999, z.w), open = smoothstep(0.35, 0.9, z.w) * clamp(s.a, 0.0, 1.0); vec3 end = normalize(flat0 + z.xyz / max(z.w, 1e-3));
  float cz = cos(u_az), sz = sin(u_az); vec3 E0 = vec3(u_eye.z, 0.0, u_eye.y), N0 = cross(E0, flat0); float b = length(N0) * u_eye.x / max(sqrt(1.0 - 2.0 / u_eye.x), 0.2); vec3 side = length(N0) > 1e-4 ? normalize(cross(end, N0)) * b : vec3(0.0); vec3 light = vec3(0.0), ex = dFdx(end), ey = dFdy(end), sx = dFdx(side), sy = dFdy(side); mat3 az = mat3(cz, sz, 0.0, -sz, cz, 0.0, 0.0, 0.0, 1.0); // slopes are taken outside the loop: inside it some drivers return zero
  if (open > 0.003) for (int k = 0; k < SHELLS; k++) { float on = clamp(u_shells - float(k), 0.0, 1.0); if (on <= 0.0) break;
    float R = k == 0 ? 1e9 : k == 1 ? u_shell.y : k == 2 ? u_shell.z : u_shell.w; vec3 p = az * normalize(end - side / R); float hue, m = shell(p, az * (ex - sx / R), az * (ey - sy / R), k == 0 ? 96.0 : k == 1 ? 50.0 : k == 2 ? 26.0 : 13.0, float(k), k == 0 ? 0.42 : k == 1 ? 0.36 : k == 2 ? 0.34 : 0.36, u_dpr * (k == 0 ? 0.80 : k == 1 ? 0.95 : k == 2 ? 1.15 : 1.4), hue);
    light += on * m * mix(mix(vec3(1.0, 0.80, 0.62), vec3(0.80, 0.90, 1.0), hue), mix(vec3(0.965, 0.985, 1.0), vec3(0.78, 0.89, 1.0), u_ice), 0.25 + 0.75 * max(u_mono, u_ice * 0.8)) * mix(vec3(1.0), u_starC, u_own) * (k == 0 ? 0.55 : k == 1 ? 0.8 : k == 2 ? 1.0 : 1.25);
  }
  if (open > 0.003) light = light * u_star + textureLod(u_air, q, 0.0).rgb;
${X.film}  if (u_grid > 0.0 && open > 0.003) { vec3 p = az * end; vec2 g = vec2(atan(p.y, p.x), asin(clamp(p.z, -1.0, 1.0))) / (PI / 12.0), e = vec2(length(vec2(dFdx(p.x) * -p.y + dFdx(p.y) * p.x, dFdy(p.x) * -p.y + dFdy(p.y) * p.x)) / max(1.0 - p.z * p.z, 0.02), length(vec2(dFdx(p.z), dFdy(p.z))) / sqrt(max(1.0 - p.z * p.z, 0.02))) / (PI / 12.0) + 1e-5, k = 1.0 - smoothstep(vec2(0.6), vec2(1.7), abs(fract(g - 0.5) - 0.5) / e / max(1.0, u_dpr * 0.6)); k *= 1.0 - smoothstep(0.10, 0.34, e); c += max(k.x * smoothstep(1.55, 1.35, abs(g.y) * PI / 12.0), k.y) * 0.16 * open * u_grid * vec3(0.80, 0.90, 1.0); }
  if (u_glass > 0.0) { // the crown of light around the hole, as in the example film. b: how far from the middle of the shadow this ray would pass (M). Art, not a computed light
    vec2 h = vec2(d.z, -d.y) * u_eye.x / max(sqrt(1.0 - 2.0 / u_eye.x), 0.2) - u_rim.xy; float b = length(h) / u_rim.z - 1.0, up = smoothstep(-0.75, 0.55, h.y / max(length(h), 1e-3)); vec3 ice = mix(vec3(1.0, 0.86, 0.66), vec3(0.42, 0.70, 1.25), max(u_ice, 0.6 * u_mono)); ice = mix(ice, u_crown, u_own);
    c += u_glass * ice * (b > 0.0 ? (exp(-b * 11.0) * 2.6 + exp(-b * 3.4) * 0.34) * mix(0.10, 1.0, up) + exp(-b * b * 2200.0) * mix(0.5, 1.6, up) : exp(-b * b * 1500.0) * mix(0.5, 1.6, up)); }
  c += light * open * whole * u_show.z * u_blue * (1.0 - 0.5 * u_glass); vec4 pg = textureLod(u_pages, q, 0.0); c = c * (1.0 - pg.a) + pg.rgb; { // 5.2: the glow of the disk is scattered in the eye, not in the hole: where a ray fell in and nothing shines in front, most of it stays away, and black is black
    float fell = (1.0 - smoothstep(0.0, 0.5, z.w)) * (1.0 - smoothstep(0.02, 0.45, max(s.r, max(s.g, s.b)))) * (1.0 - pg.a); c += textureLod(u_bloom, q, 0.0).rgb * u_bl * (1.0 - 0.62 * fell); }
  c *= u_energy * (1.0 + 0.5 * u_mono); c = agx(c * 1.25); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(l + (c - l) * mix(mix(mix(1.32, 1.0, u_mono), 1.22, u_ice), u_sat, u_own), 0.0); c = pow(c, vec3(mix(1.62, 1.78, u_mono))); c = max(c - 0.0035, 0.0) * 1.0035;
  vec2 v = (gl_FragCoord.xy - 0.5 * u_size) / max(u_size.x, u_size.y); c *= 1.0 - 0.34 * smoothstep(0.32, 0.72, length(v)); float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy + u_grain * 61.7, vec2(0.06711056, 0.00583715)))) - 0.5;
  c += u_glass * mix(vec3(0.0, 0.006, 0.050), u_crown * 0.030, u_own) * (1.0 - l); c += n * (0.0045 + 0.012 * l * (1.0 - l)); o = vec4(clamp(c, 0.0, 1.0) * u_alpha, 1.0);
}`;
  // dust close to the camera. It fills a box that travels with it (a grain that leaves on one side comes in on the other), so it
  // passes by quickly while the stars stand almost still. Too near the camera for the bending to be seen, and left out behind the hole
  const MOTE_V = HEAD + COLOR + CAM + `
in vec4 a_at; uniform vec2 u_size; uniform vec3 u_pos; uniform float u_time, u_act, u_dpr, u_box, u_alpha; out float k; out vec3 col;
void main(){
  vec3 h = a_at.xyz, p = (fract(h - u_pos / u_box + vec3(0.004, 0.003, 0.002) * u_time * (a_at.w - 0.5)) - 0.5) * u_box; float cs = u_eye.y, sn = u_eye.z; vec3 q = transpose(u_cam) * vec3(p.x * sn + p.z * cs, p.x * cs - p.z * sn, p.y);
  float dist = length(p), r = length(p + vec3(sn, 0.0, cs) * u_eye.x), z = q.z; gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 1.0; k = 0.0; col = vec3(0.0); if (z < 0.02 * u_box || r < 3.0) return; { vec3 b = vec3(0.0, 0.0, 1.0); vec3 t = transpose(u_cam) * vec3(-1.0, 0.0, 0.0); if (dot(normalize(q), t) > sqrt(max(1.0 - 36.0 / (u_eye.x * u_eye.x), 0.0)) || u_eye.x < 6.5) return; }
  float near = clamp(1.0 - dist / (0.16 * u_box), 0.0, 1.0), sz = clamp(0.0011 * u_box / z / u_px * (0.5 + a_at.w), 0.8 * u_dpr, 2.6 * u_dpr); vec2 at = q.xy / z / u_px + u_mid; gl_Position = vec4(at / u_size * 2.0 - 1.0, 0.0, 1.0); gl_PointSize = sz * 2.0 + 1.0;
  float fade = smoothstep(0.5, 0.34, dist / u_box) * smoothstep(0.02, 0.07, dist / u_box), base = u_dpr * u_dpr / (sz * sz); k = 1.0 / sz; col = heat(0.86) * fade * (0.05 + 0.32 * pow(fract(a_at.w * 7.3), 4.0)) * min(1.0, base * 1.7) * (1.0 + 0.8 * u_act);
}`;
  const MOTE_F = HEAD + `in float k; in vec3 col; uniform float u_alpha; out vec4 o; void main(){ vec2 d = (gl_PointCoord - 0.5) * 2.0; float e = exp(-dot(d, d) * 3.2); if (e < 0.05) discard; o = vec4(pow(col * e, vec3(1.0 / 2.2)) * u_alpha, 0.0); }`;

  // ---- files, read once and shared -------------------------------------------------------------------------------------------
  const got = {}, keep = (k, f) => (got[k] = got[k] || f().catch((e) => { delete got[k]; throw e; }));
  const picture = (f, w) => keep(f + w, async () => { const r = await fetch(DIR + f); if (!r.ok) throw new Error(f + ' ' + r.status); const b = await r.blob(), o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }; return createImageBitmap(b, w ? Object.assign({ resizeWidth: w, resizeHeight: w / 2, resizeQuality: 'high' }, o) : o); });
  /** soft noise in space that repeats: three octaves of value noise, 48 cells a side */
  const puff = () => { const N = 48, out = new Uint8Array(N * N * N), rnd = (() => { let s = 77; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })(), oct = [6, 12, 24].map((c) => ({ c, v: Float32Array.from({ length: c * c * c }, rnd) })), sm = (t) => t * t * (3 - 2 * t);
    for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { let s = 0, g = 0.58; for (const { c, v } of oct) { const X = x / N * c, Y = y / N * c, Z = z / N * c, xi = X | 0, yi = Y | 0, zi = Z | 0, fx = sm(X - xi), fy = sm(Y - yi), fz = sm(Z - zi), at = (a, b, d) => v[((zi + d) % c * c + (yi + b) % c) * c + (xi + a) % c], l = (a, b, t) => a + (b - a) * t; s += g * l(l(l(at(0, 0, 0), at(1, 0, 0), fx), l(at(0, 1, 0), at(1, 1, 0), fx), fy), l(l(at(0, 0, 1), at(1, 0, 1), fx), l(at(0, 1, 1), at(1, 1, 1), fx), fy), fz); g *= 0.5; } out[i] = Math.max(0, Math.min(255, ((s / 1.015 - 0.5) * 1.9 + 0.5) * 255)); } return { N, out }; };

  function program(gl, vs, fs, at) {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); gl.deleteShader(h); }
    (at || ['p']).forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); const u = {};
    return { p, u: (n) => (n in u ? u[n] : (u[n] = gl.getUniformLocation(p, n))), check() { if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('Efai space: ' + (gl.getAttachedShaders(p).map((h) => gl.getShaderInfoLog(h)).join(' ') || gl.getProgramInfoLog(p))); } };
  }
  /** resolves when the driver has finished these programs. It works on them beside the app; asking for the result too early would hold everything up until
   *  then (more than a second on a slow phone). A driver that cannot say how far it is gets asked for one program at a time, with room for touches in between */
  const linked = (gl, list) => new Promise((ok) => {
    const x = gl.getExtension('KHR_parallel_shader_compile'), left = list.slice(), end = performance.now() + 12000;
    const go = () => { if (gl.isContextLost()) { ok(); return; } if (x) while (left.length && (gl.getProgramParameter(left[0].p, x.COMPLETION_STATUS_KHR) || performance.now() > end)) left.shift(); else if (left.length) left.shift().check(); if (left.length) setTimeout(go, 12); else ok(); }; go();
  });
  /** columns right, up, ahead of the camera in the local directions (out, down, along). yaw to the right, pitch up, roll: radians */
  function basis(yaw, pitch, roll) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll), F = [-cy * cp, -sp, sy * cp], R = [sy, 0, cy], U = [cy * sp, -cp, -sy * sp];
    const r = R.map((v, i) => v * cr + U[i] * sr), u = U.map((v, i) => v * cr - R[i] * sr); return new Float32Array([...r, ...u, ...F]);
  }
  /** factors of a scene on top of what the world says: heat, gain, light, bloom, stars, band of the galaxy, dust, how strongly the sheets of flow show, inner edge */
  const FLAT = { heat: 1, gain: 1, light: 1, bloom: 1, stars: 1, band: 1, motes: 1, sheets: 1, glass: 0, crown: 0, rin: 1 };
  /** r: distance in M; incl: degrees above the disk; az, yaw, pitch, roll: radians; fov: degrees across the smaller side; cx, cy: where
   *  the hole stands on the screen when the camera looks straight at it (shares from the left and the top) */
  const POSE = { r: 52, incl: 11, az: 0.6, yaw: 0, pitch: 0, roll: 0, fov: 42, cx: 0.5, cy: 0.5 };

  class Space {
    constructor(canvas, o) {
      o = o || {}; this.canvas = canvas; this.level = LEVEL[o.level] ? o.level : 'high'; this.q = LEVEL[this.level]; this.m = Object.assign({}, this.q); this.share = this.wantShare = 1; /* of the rays */ this.cut = this.wantCut = 0; /* 0 .. 1: how much of what is seen last is left out */ this.aimed = true; /* 5.2, the pace: share of the rays right now, up to where it may go, how much the camera moves */ this.rush = this.top = this.even = 1; this.move = 0; this.calls = []; this.beat = 0; this.tex0 = (navigator.deviceMemory || 4) < 3 ? 1024 : 2048; this.fps = this.q.fps; this.pose = Object.assign({}, POSE, o.pose); this.spin = this.spin0 = o.spin === undefined ? 0.6 : o.spin;
      this.cast = null; this.own = this.wantOwn = 0; this.pal = new Float32Array(15); this.wantPal = this.pal.slice(); this.look3 = { starC: [1, 1, 1], gasC: [1, 1, 1], crown: [1, 1, 1], sat: 1.2 }; this.k = Object.assign({}, FLAT); /* 0 .. 1: the sober look of a scene (scientific mode): no crown, little glow, pale colours */ this.truth = this.wantTruth = o.truth ? 1 : 0; this.setTheme(o.theme, true); this.energy = 1; this.alpha = 1; this.act = 0; this.pulse = 0; /* 4.7, told by efworld.js: speed of the matter, light of the ring, a ring of light in the disk [ln r, how strong], wind and light in the dust, a glow far away, amount of bloom and of dust */ this.speed = 1; this.ring = 0; this.wave = [0, 0]; this.wind = 0; this.gust = 0; this.haze = 0; this.dawn = 0; this.bloomK = 1; this.moteK = 1; /* 0 .. 1: the clear disk and the crown of light of the example film (the first opening) */ this.glass = 0; this.rimAt = [2.0, 5.2]; this.t = 120; this.pages = null; this.wantPages = !!o.pages && !!L.EfaiPages; this.show = { disk: 1, shift: 1, stars: 1, gas: 1, grid: 0 }; this.lens = 1; this.heat = 1; this.rich = 1; /* 0: the matter of 4.4, as in the path-traced reference */ this.pace = 1; this.sim = null; this.front = -30; this.map = 0; this.calmSky = 0; this.kick = 0; /* the four of efsim.js */ this.raf = 0; this.n = 0; this.frames = 0; this.lost = false; this.img = null; this.times = [];
      const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }); if (!gl) throw new Error('no WebGL2');
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.stop(); }); canvas.addEventListener('webglcontextrestored', () => { if (this.gone) return; this.lost = false; this._init(); this.resize(true); this.draw(); if (this.onrestore) this.onrestore(); });
      this._init();
      /** true once the files are in and the first picture is drawn; false when they could not be read */
      this.ready = Promise.all([picture('space.webp', this.tex0), picture('sky.webp', 0), linked(gl, this.all)]).then((r) => { if (this.gone) return false; this.img = r; if (!this.lost) { for (const p of this.all) p.check(); this._textures(); this.resize(true); this.draw(); } if (this.wantPages) this.addPages(); return true; }).catch((e) => { console.info('Efai space: ' + e.message); this.failed = true; return false; });
    }
    _init() {
      const gl = this.gl; if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no float targets'); gl.getExtension('OES_texture_float_linear');
      this.rays = program(gl, RAYS_V(NONE), RAYS(NONE)); this.steady = program(gl, VERT, STEADY); this.film = program(gl, VERT, FILM(NONE)); this.air = program(gl, VERT, AIR); this.down = program(gl, VERT, DOWN); this.raise = program(gl, VERT, RAISE); this.dust = program(gl, MOTE_V, MOTE_F, ['a_at']); this.lut = program(gl, VERT, LUT); this.table = null; this.all = [this.lut, this.rays, this.steady, this.air, this.film, this.down, this.raise, this.dust];
      { const c = this.cast; this.cast = null; this.wait = null; if (c) this.setScene(c.prof); /* the context was lost: the scene is built again */ } const b = gl.createBuffer(); this.tri = gl.createVertexArray(); gl.bindVertexArray(this.tri); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      let s = 4711; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, at = Float32Array.from({ length: LEVEL.ultra.motes * 4 }, rnd), d = gl.createBuffer(); this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, d); gl.bufferData(gl.ARRAY_BUFFER, at, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(this.tri);
      this.buf = null; this.tex = null; this.w = this.h = 0; const e = this.none = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); if (this.img) this._textures(); if (this.pages && this.pages.data) { this.pages.ok = false; this.pages.fb = this.pages.fr = this.pages.rc = this.pages.rd = this.pages.out = null; this.pages.build(); } if (this.sim) this.sim.lose();
    }
    /** the book and the pages (efpages.js) come after the first picture, so that nobody waits for them */
    addPages() { if (this.pages || this.gone || !L.EfaiPages) return this.pagesReady || Promise.resolve(false); const p = this.pages = new L.EfaiPages(this, { program, linked, HEAD, COLOR }); if (this.onpages) this.onpages(p); this.pagesReady = p.ready.then((ok) => { if (ok && !this.running && !this.gone && !this.lost) this.draw(); if (this.onpagesready) this.onpagesready(ok); return ok; }).catch((e) => { console.info('Efai pages: ' + e.message); p.ok = false; return false; }); return this.pagesReady; }
    _textures() {
      const gl = this.gl, make = (target, min, s, w, f) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(target, x); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, s], [gl.TEXTURE_WRAP_T, w], [gl.TEXTURE_WRAP_R, gl.REPEAT]]) gl.texParameteri(target, k, v); f(); gl.generateMipmap(target); return x; }, M = gl.LINEAR_MIPMAP_LINEAR, img = (im) => () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im), p = got.puff || (got.puff = puff());
      this.tex = [make(gl.TEXTURE_2D, M, gl.REPEAT, gl.CLAMP_TO_EDGE, img(this.img[0])), make(gl.TEXTURE_3D, M, gl.REPEAT, gl.REPEAT, () => { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, p.N, p.N, p.N, 0, gl.RED, gl.UNSIGNED_BYTE, p.out); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); }), make(gl.TEXTURE_2D, M, gl.REPEAT, gl.CLAMP_TO_EDGE, img(this.img[1]))];
    }
    _tex2(w, h, near) { const gl = this.gl, t = gl.createTexture(), m = near ? gl.NEAREST : gl.LINEAR; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, m], [gl.TEXTURE_MAG_FILTER, m], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; }
    _target(w, h, two) { const gl = this.gl, f = gl.createFramebuffer(), t = this._tex2(w, h, two), e = two ? this._tex2(w, h, true) : null; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (e) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, e, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); } return { t, e, f, w, h }; }
    _free() { const gl = this.gl; if (this.buf) for (const b of [this.buf.raw, this.buf.air, ...this.buf.hist, ...this.buf.bloom]) { gl.deleteTexture(b.t); if (b.e) gl.deleteTexture(b.e); gl.deleteFramebuffer(b.f); } if (this.buf && this.buf.last) { gl.deleteTexture(this.buf.last.t); gl.deleteFramebuffer(this.buf.last.f); } this.buf = null; }
    resize(force) {
      const gl = this.gl, c = this.canvas, w = Math.max(16, c.width), h = Math.max(16, c.height); if (this.lost || !this.tex || (!force && w === this.w && h === this.h)) return; const q = this.q, area = w * h, k = q.hist, hw = Math.max(8, Math.round(w * k)), hh = Math.max(8, Math.round(h * k)), s = Math.min(1, Math.sqrt(q.mp * 1e6 / area)), sw = Math.max(8, Math.round(w * s)), sh = Math.max(8, Math.round(h * s)), was = this.buf, same = was && Math.abs(this.w / this.h - w / h) < 0.02 * w / h && this.frames > 1;
      const bloom = []; for (let a = hw, b = hh; Math.min(a, b) > 14 && bloom.length < 8;) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); bloom.push(this._target(a, b)); } const buf = { raw: this._target(sw, sh, true), hist: [this._target(hw, hh), this._target(hw, hh)], bloom, air: this._target(Math.max(8, Math.round(w / 3)), Math.max(8, Math.round(h / 3))) };
      // the picture that is already there goes on in the new size: a change of level is not to be seen
      if (same) { const from = was.hist[this.n & 1]; for (const t of buf.hist) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.f); gl.blitFramebuffer(0, 0, from.w, from.h, 0, 0, hw, hh, gl.COLOR_BUFFER_BIT, gl.LINEAR); } this.share = Math.max(LEAST, Math.min(1, was.raw.w * was.raw.h * this.share / (sw * sh))); }
      this._free(); this.buf = buf; this.w = w; this.h = h; this.fresh = !same;
    }
    /** a change of level while it runs. Nothing is compiled; the numbers glide (step), the picture goes on */
    /** the pace this level kept the last time, also after the app was closed. Never below HURRY: the phone may only have been hot, and one step down is quickly made */
    _known() { const s = L.app && L.app.store, k = KNOWN[this.level] || (s && s.get && (s.get('efaiPace', null) || {})[this.level]) || 1; return Math.max(HURRY, Math.min(1, +k || 1)); }
    _learn() { if (this.frames < 90) return; const s = L.app && L.app.store, v = Math.round(this.rush * 100) / 100; if (KNOWN[this.level] === v) return; KNOWN[this.level] = v; if (s && s.set) s.set('efaiPace', Object.assign({}, s.get('efaiPace', null), KNOWN)); }
    setLevel(l) { if (!LEVEL[l] || l === this.level) return; if (this.raf) { this._learn(); /* as many rays as before, and from there up: not all of the finer level at once */ this.rush = Math.max(LAST, Math.min(1, this.rush * this.q.mp / LEVEL[l].mp)); this.top = 1; } this.level = l; this.q = LEVEL[l]; this.fps = this.q.fps; if (this.lost || !this.tex) return; if (this.pages) this.pages.setLevel(l); this.resize(true); if (!this.raf) this.arrive(); }
    /** share: how many of the rays of this level are drawn (0.4 .. 1); cut: how much of the dust, the sparks and the small pages is left out (0 .. 1) */
    setShare(s, cut) { this.wantShare = Math.max(LEAST, Math.min(1, s)); if (cut !== undefined) this.wantCut = Math.max(0, Math.min(1, cut)); if (!this.raf) this.arrive(); }
    /** everything that glides is at its goal */
    arrive() { if (!this.raf) this.rush = 1; this.move = 0; for (const k of GLIDE) this.m[k] = this.q[k]; this.share = this.wantShare; this.cut = this.wantCut; }
    glide(dt) { const e = 1 - Math.exp(-dt * 2.2), m = this.m, q = this.q; for (const k of GLIDE) if (m[k] !== q[k]) { m[k] += (q[k] - m[k]) * e; if (Math.abs(m[k] - q[k]) < 0.004 * (1 + q[k])) m[k] = q[k]; } for (const [k, w] of [['share', this.wantShare], ['cut', this.wantCut]]) { this[k] += (w - this[k]) * e; if (Math.abs(this[k] - w) < 0.004) this[k] = w; } }
    /** n: 'mono', 'cinema', 'blue' or a profile of the Cosmic Collection (its colours; its shape comes with setScene) */
    setTheme(n, now) {
      const own = n && n.pal ? n : null; this.wantMono = own || n === 'cinema' || n === 'blue' ? 0 : 1; this.wantIce = n === 'blue' ? 1 : 0; this.wantOwn = own ? 1 : 0; if (own) { this.wantPal = Float32Array.from(own.pal.flat()); if (this.own < 0.004) this.pal.set(this.wantPal); }
      if (now) { this.mono = this.wantMono; this.ice = this.wantIce; this.own = this.wantOwn; this.pal.set(this.wantPal); }
    }
    _shade(dt) { const e = 1 - Math.exp(-dt * 3.2), p = this.pal, w = this.wantPal; this.own += (this.wantOwn - this.own) * e; if (Math.abs(this.own - this.wantOwn) < 0.004) this.own = this.wantOwn; this.truth += (this.wantTruth - this.truth) * e; if (Math.abs(this.truth - this.wantTruth) < 0.004) this.truth = this.wantTruth; if (this.own) for (let i = 0; i < 15; i++) p[i] += (w[i] - p[i]) * e; }
    /** the scene of the Cosmic Collection (a profile of efcosmos.js), or null for the plain hole of the three themes. Only one is ever in memory. Its programs are built
     *  beside the running picture; until they are ready the old picture goes on. Resolves true when it is on the screen, false when another one was asked for meanwhile */
    setScene(prof, held) {
      const gl = this.gl, t = this.wait = {}; if (this.lost || this.gone) return Promise.resolve(false); const when = () => (typeof held === 'function' ? held() : held); /* held: called when the scene is built; it is put on when that promise is kept */ if (!prof) { if (!held) { this._cast(null); return Promise.resolve(true); } return Promise.resolve(when()).then(() => { if (this.wait !== t || this.gone || this.lost) return false; this._cast(null); return true; }); }
      if (this.cast && this.cast.prof === prof) return Promise.resolve(true); const X = Object.assign({}, NONE, L.EfaiModules.build(prof.parts, prof.defs)); if (prof.macros) X.head = prof.macros + X.head; const c = { prof, rays: program(gl, RAYS_V(X, prof.disk || {}), RAYS(X, prof.disk || {})), film: program(gl, VERT, FILM(X)), actor: prof.actor ? prof.actor() : null };
      const drop = () => { if (!gl.isContextLost()) { gl.deleteProgram(c.rays.p); gl.deleteProgram(c.film.p); } }; return linked(gl, [c.rays, c.film]).then(when).then(() => { if (this.wait !== t || this.gone || this.lost) { drop(); return false; } try { c.rays.check(); c.film.check(); } catch (e) { drop(); throw e; } this._cast(c); return true; });
    }
    _cast(c) { const gl = this.gl, was = this.cast; if (was && !gl.isContextLost()) { gl.deleteProgram(was.rays.p); gl.deleteProgram(was.film.p); } this.cast = c; const f = c ? c.prof : null; this.k = Object.assign({}, FLAT, f && f.k); this.look3 = Object.assign({ starC: [1, 1, 1], gasC: [1, 1, 1], crown: [1, 1, 1], sat: 1.2 }, f && f.film); this.spin = f && f.spin !== undefined ? f.spin : this.spin0; this.fresh = true; if (c && c.actor) c.actor.step(0, this); }
    /** the numbers of the scene as they are to be drawn now: in the scientific look what is only there for the eye steps back */
    _numbers() { const t = this.cast ? this.truth : 0, k = this.k; if (!t) return k; const m = (a, b) => a + (b - a) * t; return Object.assign({}, k, { bloom: m(k.bloom, Math.min(k.bloom, 1) * 0.6), crown: m(k.crown, 0), motes: m(k.motes, k.motes * 0.25), band: m(k.band, Math.min(k.band, 1)), stars: m(k.stars, Math.min(k.stars, 1.2)) }); }
    _tone(U) { const gl = this.gl; gl.uniform1f(U('u_mono'), this.mono); gl.uniform1f(U('u_ice'), this.ice); gl.uniform1f(U('u_own'), this.own); gl.uniform3fv(U('u_pal[0]'), this.pal); }
    /** what moves in a scene besides the disk: the places of a star or a second hole, bright spots, echoes */
    _act(U) { const a = this.cast && this.cast.actor; if (!a) return; const gl = this.gl; for (const n in a.u) { const v = a.u[n]; if (typeof v === 'number') gl.uniform1f(U(n), v); else if (v.length === 2) gl.uniform2f(U(n), v[0], v[1]); else if (v.length === 3) gl.uniform3f(U(n), v[0], v[1], v[2]); else if (n.endsWith('[0]')) gl.uniform4fv(U(n), v); else gl.uniform4f(U(n), v[0], v[1], v[2], v[3]); } }
    _use(p, target, w, h) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, w, h); gl.useProgram(p.p); return p.u; }
    /** 5.2: what is in the target will be drawn over completely. A phone draws in tiles and would first fetch the old picture from its memory for every pass */
    _over(n) { const gl = this.gl; gl.invalidateFramebuffer(gl.FRAMEBUFFER, n === 2 ? [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1] : [gl.COLOR_ATTACHMENT0]); }
    /** the table of this moment. Written again only when a number in it changed */
    _table(rin, heat) {
      const gl = this.gl, D = Object.assign({}, BASE, this.cast && this.cast.prof.disk), now = [this.mono, this.ice, this.own, rin, heat, D.EDGE, D.RO1, D.RO2, ...this.pal]; let t = this.table; if (t && now.every((v, i) => v === t.is[i])) return t.t;
      if (!t) { const x = this._target(TABLE, 4); gl.bindTexture(gl.TEXTURE_2D, x.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); t = this.table = x; } t.is = now;
      const U = this._use(this.lut, t.f, TABLE, 4); this._tone(U); gl.uniform1f(U('u_rin'), rin); gl.uniform1f(U('u_heat'), heat); gl.uniform4f(U('u_disk'), D.EDGE, D.RO1, D.RO2, 1.02 / rin); gl.drawArrays(gl.TRIANGLES, 0, 3); return t.t;
    }
    _bind(U, name, i, t, d3) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(d3 ? gl.TEXTURE_3D : gl.TEXTURE_2D, t); gl.uniform1i(U(name), i); }
    /** everything about the camera of this frame, for a picture w x h */
    _camera(P) { const x = Math.sin(P.incl * RAD), o = K.observer(this.spin, P.r, x); return { P, x, s: o.s, o, m: basis(P.yaw, P.pitch, P.roll), px: 2 * Math.tan(P.fov * RAD / 2) }; }
    _cam(U, c, w, h) { const gl = this.gl, k = Math.min(w, h); gl.uniformMatrix3fv(U('u_cam'), false, c.m); gl.uniform4f(U('u_eye'), c.P.r, c.x, c.s, this.spin); gl.uniform2f(U('u_mid'), c.P.cx * w, (1 - c.P.cy) * h); gl.uniform1f(U('u_px'), c.px / k); if (c.aim) { gl.uniform4f(U('u_a0'), ...c.aim[0]); gl.uniform4f(U('u_a1'), ...c.aim[1]); } }
    /** where the rays stand closer: around the hole, as high and as wide as what shines around it */
    _aim(c) {
      const w = this.w, h = this.h, k = Math.min(w, h), P = c.P, m = c.m, q = [-m[0], -m[3], -m[6]], f = 1 / c.px, a = Math.asinh, wide = [30, Math.max(8.5, 30 * Math.abs(c.x))], n = [k / w, k / h], mid = [P.cx, 1 - P.cy], o = [[], []];
      for (let i = 0; i < 2; i++) { const at = q[2] > 0.15 ? mid[i] + q[i] / q[2] * f * n[i] : mid[i], z = Math.max(-0.2, Math.min(1.2, at)), b = this.aimed && q[2] > 0.15 ? Math.max(0.07, Math.min(6, wide[i] / Math.max(P.r - 6, 3) * f * n[i] * this.m.aim)) : 40, s0 = a((0 - z) / b); o[0][i] = z; o[0][i + 2] = b; o[1][i] = s0; o[1][i + 2] = a((1 - z) / b) - s0; }
      return o;
    }
    draw() {
      const gl = this.gl, B = this.buf; if (this.lost || !B) return; const even = this.raf ? this.even : 1, calm = this.raf ? 1 - EASE * this.move : 1, rush = this.raf ? this.rush : 1; /* a picture that stands still has time for all its rays */ const X = this.cast, k0 = this._numbers(), c = this._camera(this.pose), P = c.P, a = B.raw, M = this.m, rk = Math.sqrt(Math.max(0.24, this.share * Math.max(HURRY, rush * even * calm))), rw = Math.max(8, Math.round(a.w * rk)), rh = Math.max(8, Math.round(a.h * rk)); c.aim = this._aim(c); const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3), rin = K.isco(this.spin) * k0.rin; gl.disable(gl.BLEND); gl.bindVertexArray(this.tri);
      // 1. the rays, every frame from a slightly different place inside the pixel
      const n = this.n++, turn = 32, H0 = B.hist[0], hk = Math.min(H0.w, H0.h), gap = Math.sqrt(H0.w * H0.h / (rw * rh) * c.aim[0][2] * c.aim[1][2] * c.aim[0][3] * c.aim[1][3]), foot = c.px / hk * Math.max(1, Math.pow(gap, 0.25)), hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }, jx = hal(n % turn + 1, 2) - 0.5, jy = hal(n % turn + 1, 3) - 0.5, S = this.show, table = this._table(rin, this.heat * k0.heat), rich = this.rich * k0.sheets; let U = this._use(X ? X.rays : this.rays, a.f, rw, rh); this._over(2); this._bind(U, 'u_table', 2, table); gl.uniform1f(U('u_cool'), (1 - this.own) * rich * (1 - this.mono) * (1 - this.ice)); this._cam(U, c, H0.w, H0.h); gl.uniform2f(U('u_rays'), rw, rh); gl.uniform2f(U('u_full'), H0.w, H0.h); gl.uniform1i(U('u_steps'), Math.round(M.steps)); gl.uniform1f(U('u_sub'), Math.max(1.8, (M.sub - this.cut * 1.2) * (1 - 0.30 * this.move * Math.min(1, (1 - this.rush) * 5)))); gl.uniform1f(U('u_turn'), M.turn); gl.uniform1f(U('u_layers'), Math.max(1, M.layers - this.cut * 1.5)); gl.uniform1f(U('u_foot'), foot); gl.uniform1f(U('u_less'), Math.max(1, foot / (c.px / (hk / (this.q.hist * this.q.dpr) * 2.25)))); gl.uniform1f(U('u_fine'), c.px / hk); gl.uniform1f(U('u_few'), 0.5 + 1.5 * Math.max(0, Math.log2(Math.max(1, gap)))); this._bind(U, 'u_plasma', 0, this.tex[0]); this._bind(U, 'u_puff', 1, this.tex[1], true);
      gl.uniform4f(U('u_obs'), c.o.lapse, c.o.omega, c.o.girth, Math.sqrt(c.o.S)); gl.uniform4f(U('u_obs2'), Math.sqrt(c.o.S * c.o.D) / (P.r * P.r), K.horizon(this.spin), 0, 0); gl.uniform4f(U('u_show'), S.disk, S.shift, S.stars, S.gas); gl.uniform2f(U('u_jit'), jx, jy); gl.uniform1f(U('u_time'), this.t); gl.uniform1f(U('u_rin'), rin); gl.uniform1f(U('u_seed'), n % 64); gl.uniform1f(U('u_act'), this.act); gl.uniform1f(U('u_pulse'), this.pulse * this.pulse + this.kick); gl.uniform1f(U('u_ring'), this.ring); gl.uniform2f(U('u_wave'), this.wave[0], this.wave[1]); gl.uniform1f(U('u_front'), this.front); gl.uniform1f(U('u_map'), this.map); gl.uniform1f(U('u_bias'), 0.8 + Math.log2(2048 / this.tex0) /* 0.8: closest to the path-traced reference, tools/efai_space */); this._tone(U); if (X) this._act(U); gl.uniform1f(U('u_lens'), this.lens); gl.uniform1f(U('u_az'), P.az % (2 * Math.PI)); gl.uniform1f(U('u_gain'), 1.7 * k0.gain); gl.uniform1f(U('u_rich'), rich); gl.uniform1f(U('u_glass'), Math.max(this.glass, k0.glass)); tri();
      // 2. put together over time
      const old = B.hist[n & 1], cur = B.hist[(n + 1) & 1], was = this.was || c, k = Math.min(cur.w, cur.h), size = (z) => { const q = Math.min(0.99, 5.2 / z.P.r); return q / Math.sqrt(1 - q * q); }; U = this._use(this.steady, cur.f, cur.w, cur.h); this._over(1); this._cam(U, c, cur.w, cur.h); this._bind(U, 'u_new', 0, a.t); this._bind(U, 'u_old', 1, old.t); this._bind(U, 'u_ends', 2, a.e); gl.uniform3f(U('u_from'), was.P.r === P.r && was.x === c.x ? 0 : was.P.r, was.x, was.s);
      gl.uniformMatrix3fv(U('u_was'), false, was.m); gl.uniform4f(U('u_wasMid'), was.P.cx * cur.w, (1 - was.P.cy) * cur.h, was.px / k, 0); gl.uniform2f(U('u_jit'), jx, jy); gl.uniform2f(U('u_size'), cur.w, cur.h); gl.uniform2f(U('u_rays'), rw, rh); gl.uniform1f(U('u_loose'), 1.35 + 0.9 * Math.max(0, Math.min(1, gap - 1))); gl.uniform1f(U('u_keep'), this.fresh ? 0 : 1 - 0.10 * even * (2 - calm)); gl.uniform1f(U('u_grow'), size(was) / size(c)); this.fresh = false; this.was = c; tri();
      // 3. book and pages, in their own layer; then bloom: down, then up, every level adding its own width
      const layer = this.pages && this.pages.on ? this.pages.draw(c, cur.t) : null;
      let src = cur; U = this._use(this.down, null, 1, 1); B.bloom.forEach((b, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); this._over(1); gl.viewport(0, 0, b.w, b.h); this._bind(U, 'u_src', 0, src.t); gl.uniform2f(U('u_one'), 1 / src.w, 1 / src.h); gl.uniform1f(U('u_first'), i ? 0 : 1); tri(); if (!i && layer) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this._bind(U, 'u_src', 0, layer); gl.uniform2f(U('u_one'), 0.5 / b.w, 0.5 / b.h); tri(); gl.disable(gl.BLEND); } src = b; });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); U = this._use(this.raise, null, 1, 1); for (let i = B.bloom.length - 1; i > 0; i--) { const f = B.bloom[i], b = B.bloom[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); this._bind(U, 'u_src', 0, f.t); gl.uniform2f(U('u_one'), 0.5 / f.w, 0.5 / f.h); gl.uniform2f(U('u_out'), b.w, b.h); gl.uniform1f(U('u_mul'), 0.84); tri(); } gl.disable(gl.BLEND);
      { const b = B.air, q = this.look3; U = this._use(this.air, b.f, b.w, b.h); this._over(1); this._cam(U, c, b.w, b.h); this._bind(U, 'u_ends', 2, a.e); this._bind(U, 'u_sky', 3, this.tex[2]); this._bind(U, 'u_puff', 5, this.tex[1], true); gl.uniform4f(U('u_show'), S.disk, S.shift, S.stars, S.gas); gl.uniform2f(U('u_size'), b.w, b.h); gl.uniform2f(U('u_rays'), rw, rh); gl.uniform1f(U('u_mono'), this.mono); gl.uniform1f(U('u_ice'), this.ice); gl.uniform1f(U('u_own'), this.own); gl.uniform1f(U('u_az'), P.az); gl.uniform1f(U('u_rich'), this.rich * k0.band * (1 - 0.92 * this.calmSky)); gl.uniform3f(U('u_gasC'), ...q.gasC); tri(); }
      // 4. the picture, with the stars
      const small = this.raf ? this.fine : 1, w = Math.round(this.w * small), h = Math.round(this.h * small), dpr = Math.max(small, Math.min(w, h) / 400); let last = null; if (small < 1) { if (!B.last) { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, this.w, this.h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); B.last = { t, f }; } last = B.last.f; } U = this._use(X ? X.film : this.film, last, w, h); if (last) this._over(1); this._bind(U, 'u_air', 6, B.air.t); this._cam(U, c, w, h); this._bind(U, 'u_scene', 0, cur.t); this._bind(U, 'u_bloom', 1, B.bloom[0].t); this._bind(U, 'u_ends', 2, a.e); this._bind(U, 'u_sky', 3, this.tex[2]); this._bind(U, 'u_pages', 4, layer || this.none); this._bind(U, 'u_puff', 5, this.tex[1], true); gl.uniform4f(U('u_shell'), ...SHELLS); gl.uniform4f(U('u_show'), S.disk, S.shift, S.stars, S.gas); gl.uniform2f(U('u_size'), w, h); gl.uniform2f(U('u_spx'), 1 / cur.w, 1 / cur.h); gl.uniform2f(U('u_rays'), rw, rh); gl.uniform1f(U('u_shells'), M.stars);
      gl.uniform1f(U('u_mono'), this.mono); gl.uniform1f(U('u_ice'), this.ice); gl.uniform1f(U('u_own'), this.own); { const q = this.look3; gl.uniform3f(U('u_starC'), ...q.starC); gl.uniform3f(U('u_gasC'), ...q.gasC); gl.uniform3f(U('u_crown'), ...q.crown); const t = X ? this.truth : 0; gl.uniform1f(U('u_sat'), q.sat * (1 - 0.42 * t)); gl.uniform1f(U('u_true'), t); if (X) this._act(U); } gl.uniform1f(U('u_energy'), this.energy * k0.light); gl.uniform1f(U('u_alpha'), this.alpha); gl.uniform1f(U('u_grain'), n % 16); gl.uniform1f(U('u_bl'), 0.030 * k0.bloom * this.bloomK * Math.pow(0.84, 6 - B.bloom.length)); gl.uniform1f(U('u_dpr'), dpr); gl.uniform1f(U('u_blue'), Math.min(3, Math.pow(1 / c.o.lapse, 2))); gl.uniform1f(U('u_time'), this.t); gl.uniform1f(U('u_az'), P.az); gl.uniform1f(U('u_star'), k0.stars * (1.5 - 0.7 * this.calmSky) * (1 + 0.45 * this.dawn)); gl.uniform1f(U('u_rich'), this.rich * k0.band * (1 - 0.92 * this.calmSky)); gl.uniform1f(U('u_grid'), S.grid); gl.uniform1f(U('u_glass'), Math.max(this.glass, k0.crown)); gl.uniform3f(U('u_rim'), this.rimAt[0] * this.spin * c.s, 0, this.rimAt[1]); tri();
      // 5. dust near the camera
      const motes = Math.min(LEVEL.ultra.motes, Math.round(M.motes * (1 - 0.75 * this.cut) * this.moteK * k0.motes)); if (motes && S.stars) { U = this._use(this.dust, last, w, h); gl.bindVertexArray(this.vao); this._cam(U, c, w, h); const ca = Math.cos(P.az), sa = Math.sin(P.az); gl.uniform3f(U('u_pos'), P.r * c.s * ca - 0.8 * this.gust, P.r * c.s * sa + 0.6 * this.gust, P.r * c.x + 0.15 * this.gust); gl.uniform2f(U('u_size'), w, h); gl.uniform1f(U('u_time'), this.t); gl.uniform1f(U('u_act'), this.act); gl.uniform1f(U('u_dpr'), dpr); gl.uniform1f(U('u_box'), Math.max(14, Math.min(60, P.r * 0.9))); gl.uniform1f(U('u_alpha'), this.alpha * S.stars * (1 - this.calmSky) * (1 + 0.9 * this.haze)); this._tone(U); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); gl.drawArrays(gl.POINTS, 0, motes); gl.disable(gl.BLEND); gl.bindVertexArray(this.tri); }
      if (last) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, last); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.blitFramebuffer(0, 0, w, h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.LINEAR); } this.frames++;
    }
    /** a still picture of full quality: the same moment drawn n times */
    still(n) { this.arrive(); if (this.pages) this.pages.settle(); this.mono = this.wantMono; this.ice = this.wantIce; this.own = this.wantOwn; this.truth = this.wantTruth; this.pal.set(this.wantPal); this.fresh = true; for (let i = 0; i < (n || 40); i++) this.draw(); }
    flash(k) { this.pulse = Math.max(this.pulse, k === undefined ? 1 : k); }
    /** 5.2: how long the screen takes for a picture. The tenth part of the shortest times between two calls: a phone that is late still shows its true pace now and then */
    _beat(now) { const r = this.calls, d = now - (this.called || now); this.called = now; if (d > 4 && d < 60) { r.push(d); if (r.length > 80) r.shift(); } if (r.length > 11 && !(r.length % 8) || !this.beat) { const s = r.slice().sort((a, b) => a - b)[Math.floor(r.length / 10)] || 16.67; this.beat = BEAT.reduce((a, b) => (Math.abs(b - s) < Math.abs(a - s) ? b : a)); } return this.beat; }
    /** how many pictures of the screen one of ours lasts. Always a whole number, or the movement would limp; a screen with 90 pictures a second gets 90 and not 45 */
    _hold() { const x = 1000 / this.fps / this.beat; return Math.max(1, this.fps >= 45 ? Math.round(x - 0.26) : Math.ceil(x - 0.2)); }
    /** 5.2: the fast half of keeping pace (the slow half is keepUp in efaisky.js). As soon as pictures come late the next ones are made of fewer rays; what is missing is put together over
     *  time, which nobody sees while the camera moves. When all come in time the rays return step by step, up to where it was too much before, and that is tried again only later */
    _pace(gap, aim) {
      if (gap > 260) { this.late = this.count = 0; return; } this.count++; if (gap > aim * 1.3) this.late++;
      if (this.late > 2 && this.late * 3 >= this.count) { if (this.rush > this.top * 0.97) { this.top = Math.max(LAST, this.rush * 0.92); this.topAt = this.called; } this.rush = Math.max(LAST, this.rush * (gap > aim * 3.2 ? 0.45 : gap > aim * 2.2 ? 0.62 : 0.82)); this.late = this.count = 0; }
      else if (this.count >= 24) { if (this.late < 2 && this.rush < 1) { if (this.called - (this.topAt || 0) > 9000) this.top = 1; this.rush = Math.min(this.top, 1, this.rush * (this.rush < 0.5 && !this.late ? 1.12 : 1.07)); } this.late = this.count = 0; }
    }
    /** the width of the last pass as a share of the screen, in steps, so that it does not swim */
    get fine() { if (this.rush >= HURRY) return 1; const k = (HURRY - this.rush) / (HURRY - LAST), low = CALM + (COARSE - CALM) * Math.min(1, this.move * 1.5); return Math.round((1 - (1 - low) * k) * 25) / 25; }
    /** 0 .. 1: how much the camera moves. Quickly up, slowly back */
    _moves(dt) { const a = this.pose, b = this.stood || a, v = (Math.abs(Math.log(a.r / b.r)) * 1.6 + Math.abs(a.incl - b.incl) * RAD + Math.abs(a.az - b.az) + Math.abs(a.fov - b.fov) * RAD) / Math.max(dt, 0.004), w = Math.max(0, Math.min(1, (v - 0.05) / 0.35)); this.stood = { r: a.r, incl: a.incl, az: a.az, fov: a.fov }; this.move += (w - this.move) * (1 - Math.exp(-dt * (w > this.move ? 14 : 3))); }
    start() {
      if (this.raf || this.lost || this.failed) return; this.last = 0; this.called = 0; this.late = this.count = 0; this.rush = Math.min(this.rush, this._known()); let prev = 0;
      const tick = (now) => { this.raf = requestAnimationFrame(tick); const beat = this._beat(now), aim = beat * this._hold(); if (now - prev < aim - beat * 0.5) return; const gap = this.last ? now - this.last : 0, dt = Math.min(0.1, gap / 1000); prev = this.last = now; this.even = Math.max(0.5, Math.min(1, aim / 16.67)); if (gap) { this.times.push(gap); if (this.times.length > 600) this.times.shift(); this._pace(gap, aim); }
        this.glide(dt); this.pulse *= Math.exp(-dt * 1.5); if (this.pulse < 0.004) this.pulse = 0; this.mono += (this.wantMono - this.mono) * (1 - Math.exp(-dt * 3.2)); if (Math.abs(this.mono - this.wantMono) < 0.002) this.mono = this.wantMono; this.ice += (this.wantIce - this.ice) * (1 - Math.exp(-dt * 3.2)); if (Math.abs(this.ice - this.wantIce) < 0.002) this.ice = this.wantIce; this._shade(dt); { const a = this.cast && this.cast.actor; if (a) a.step(dt * this.pace, this); } this.t += dt * this.pace * this.speed; this.gust += dt * this.wind; if (this.pages) this.pages.step(dt * this.pace); if (this.sim) this.sim.step(dt); if (this.onstep) this.onstep(dt, gap); if (!this.raf) return; this._moves(dt); this.draw(); };
      this.raf = requestAnimationFrame(tick);
    }
    stop() { if (this.raf) { cancelAnimationFrame(this.raf); this._learn(); } this.raf = 0; }
    get running() { return !!this.raf; }
    destroy() { this.gone = true; this.stop(); const x = this.gl.getExtension('WEBGL_lose_context'); if (x && !this.lost) x.loseContext(); this.lost = true; }
  }
  Space.LEVEL = LEVEL; Space.ORDER = ORDER; Space.POSE = POSE; Space.basis = basis; Space.ROUT = ROUT; Space.FLAT = FLAT; L.EfaiSpace = Space;
})();
