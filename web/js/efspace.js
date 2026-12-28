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
 * A frame: rays (HDR, smaller than the screen; second target: where the ray ends) -> put together over time, moved along with the
 * camera -> bloom -> film curve, with the stars drawn at full sharpness through the bent directions -> dust near the camera.
 * Lengths are in M = half a Schwarzschild radius. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), K = L.kerr, DIR = 'assets/efai/', RAD = Math.PI / 180;
  /** turn: angle of one step along the ray; steps: at most (a ray needs 13 to 29 on average; only the few that circle close to the ring
   *  of light need the limit, and cut short they would make the shadow too large); sub: samples of the matter in one step; layers: sheets of single
   *  sparks; scale, mp: size of the ray picture; up: how much finer the picture put together over time is; stars: shells of stars */
  const LEVEL = {
    ultra: { turn: 0.16, steps: 112, sub: 5, layers: 3, scale: 0.80, mp: 1.10, up: 1.45, bloom: 6, stars: 4, motes: 420, tex: 2048, fps: 120 },
    high: { turn: 0.20, steps: 90, sub: 4, layers: 3, scale: 0.60, mp: 0.55, up: 1.5, bloom: 6, stars: 4, motes: 300, tex: 2048, fps: 60 },
    balanced: { turn: 0.23, steps: 78, sub: 3, layers: 2, scale: 0.46, mp: 0.28, up: 1.5, bloom: 5, stars: 3, motes: 180, tex: 1024, fps: 60 },
    performance: { turn: 0.26, steps: 68, sub: 2, layers: 1, scale: 0.36, mp: 0.15, up: 1.5, bloom: 4, stars: 3, motes: 80, tex: 1024, fps: 30 },
  };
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
uniform float u_mono, u_ice;
vec3 heat(float t){
  vec3 c = mix(vec3(0.050, 0.0075, 0.0022), vec3(0.42, 0.070, 0.014), smoothstep(0.0, 0.30, t));
  c = mix(c, vec3(1.0, 0.335, 0.085), smoothstep(0.26, 0.58, t)); c = mix(c, vec3(1.0, 0.70, 0.40), smoothstep(0.52, 0.80, t)); c = mix(c, vec3(0.93, 0.95, 1.0), smoothstep(0.80, 1.12, t));
  float m = mix(0.045, 0.98, smoothstep(0.02, 0.98, t)); m = mix(m, dot(c, vec3(0.30, 0.55, 0.15)), 0.25);
  // blue: the same heat as the other two, told from indigo to ice
  vec3 b = mix(vec3(0.0030, 0.0090, 0.050), vec3(0.012, 0.075, 0.40), smoothstep(0.0, 0.30, t)); b = mix(b, vec3(0.070, 0.33, 1.0), smoothstep(0.26, 0.58, t)); b = mix(b, vec3(0.40, 0.73, 1.0), smoothstep(0.52, 0.80, t)); b = mix(b, vec3(0.90, 0.96, 1.0), smoothstep(0.80, 1.12, t));
  return mix(mix(c, m * vec3(0.972, 0.987, 1.0), u_mono), b, u_ice);
}
`;
  /** the camera: u_cam turns a direction on the screen (right, up, ahead) into the local one (out, down, along the turn); u_eye =
   *  (r, cos, sin of the polar angle, spin) */
  const CAM = `
uniform mat3 u_cam; uniform vec4 u_eye; uniform vec2 u_mid; uniform float u_px;
vec3 look(vec2 at){ vec2 q = (at - u_mid) * u_px; return u_cam * normalize(vec3(q, 1.0)); }
vec3 space(vec3 d){ return vec3(d.x * u_eye.z + d.y * u_eye.y, d.z, d.x * u_eye.y - d.y * u_eye.z); }
`;
  const RAYS = (q) => HEAD + `#define STEPS ${q.steps}
#define SUB ${q.sub}
#define LAYERS ${q.layers}
#define TURN ${q.turn.toFixed(3)}
` + COLOR + CAM + `
uniform sampler2D u_plasma; uniform sampler3D u_puff;
uniform vec4 u_obs, u_obs2, u_show; uniform vec2 u_jit; uniform float u_front, u_map, u_rich, u_time, u_rin, u_seed, u_act, u_pulse, u_bias, u_gain, u_lens, u_heat, u_az;
layout(location = 0) out vec4 o; layout(location = 1) out vec4 o2;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float h1(float n){ n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); } // no sine: it differs from one graphics chip to the next
vec3 h3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float row1(float x){ float i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); return mix(h1(i + 7.0), h1(i + 8.0), f); }
// one zone of the flow. Matter runs on Kepler orbits; two pictures of it take turns, so it is always sheared and never wound up.
vec4 flow(float phi, float v, float w, float w0, float P, float lod, float id){
  float c = u_time / P, f1 = fract(c), f2 = fract(c + 0.5), k1 = floor(c), k2 = floor(c + 0.5), a = phi - w0 * u_time, d = w - w0;
  vec4 A = textureLod(u_plasma, vec2((a - d * f1 * P) / TAU + h1(k1 + id), v), lod), B = textureLod(u_plasma, vec2((a - d * f2 * P) / TAU + h1(k2 + id + 7.7), v), lod);
  float g1 = 1.0 - abs(2.0 * f1 - 1.0), g2 = 1.0 - g1; vec4 m = A * g1 + B * g2; return clamp(mix(vec4(0.5, m.g, 0.5, 0.5), m, vec4(1.0 + 0.9 * min(g1, g2), 1.0, 1.0 + 0.6 * min(g1, g2), 1.0)), 0.0, 1.0);
}
#define RATE 3.2
// the simulation (efsim.js): the same disk as a thin plane that is coloured by a number and not by its light.
// 0: temperature (its share of the highest one), 1: shift of the light, 2: speed of the matter as a share of the speed of light
vec3 scale(float x, float kind){
  if (kind < 0.5 || kind > 1.5) return heat(0.06 + 0.98 * pow(x, 1.25)) * mix(0.10, 1.0, x * x);
  float t = clamp((x - 1.0) * 2.1, -1.0, 1.0), k = smoothstep(0.0, 1.0, abs(t)); vec3 c = mix(vec3(0.085, 0.090, 0.10), t > 0.0 ? vec3(0.10, 0.42, 1.0) : vec3(1.0, 0.17, 0.045), k) * (0.75 + 0.55 * k); return mix(c, vec3(dot(c, vec3(0.32, 0.56, 0.12))) * 1.15, u_mono * 0.35);
}
float orbit(float r){ return RATE / (r * sqrt(r) + u_eye.w); }
vec4 matter(float phi, float lr, float r, float lod){
  float v = (lr - LR0) / LRS, w = orbit(r), z = smoothstep(1.95, 2.35, lr); vec4 m = vec4(0.0);
  if (z < 1.0) m += (1.0 - z) * flow(phi, v, w, orbit(4.6), 9.0, lod, 0.0); if (z > 0.0) m += z * flow(phi, v, w, orbit(17.0), 46.0, lod, 3.3); return m;
}
void main(){
  vec3 d = look(gl_FragCoord.xy + u_jit); float a = u_eye.w, a2 = a * a, al = u_lens * a2, r0 = u_eye.x, x0 = u_eye.y, s0 = u_eye.z;
  // the light that arrives from this direction: energy far away, l = Lz / E, q = Carter / E^2. u_obs = lapse, omega, girth, sqrt(S)
  float E = u_obs.x - u_obs.y * u_obs.z * d.z, l = -u_obs.z * d.z / E, th = u_obs.w * d.y / E, q = th * th - a2 * x0 * x0 + l * l * x0 * x0 / (s0 * s0), K = max(q + l * l, 1e-6);
  float u = 1.0 / r0, v = -u_obs2.x * d.x / E, w = 0.0, k1 = u_lens * a2 - K, k2 = u_lens * 3.0 * ((l - a) * (l - a) + q), k3 = -2.0 * u_lens * a2 * q, h = TURN / sqrt(K + 20.0), hole = 0.98 / u_obs2.y;
  vec3 n = vec3(s0, 0.0, x0), m = vec3(th * x0, -l / s0, -th * s0), col = vec3(0.0); float tr = 1.0, len = 0.0, noise = ign(gl_FragCoord.xy + 5.588238 * u_seed), free = 0.0, seen = 0.0, uin = 1.02 / u_rin, uout = 1.0 / ROUT; vec3 core = heat(0.96);
  for (int i = 0; i < STEPS; i++) {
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
          float fp = clamp(log2(max(u_px * len * us * 326.0 * 1.4, 0.02)), 0.0, 6.0); vec4 c = matter(phi, lr, r, fp); vec3 val = (scale(mix(x, xq, 0.72), u_map) * (0.42 + 0.62 * c.b + 0.9 * c.g * c.g) + scale(x, u_map) * 0.9 * smoothstep(0.90, 0.97, qf) * smoothstep(1.0, 0.985, qf)) * smoothstep(uin / 1.02, uin * 0.93, us) * (1.0 - smoothstep(3.30, 3.66, lr) * 0.9);
          float cov = u_show.x * done * 0.80 * (1.0 - smoothstep(3.25, 3.66, lr)); col += tr * (val * cov * 0.85 + heat(0.80) * edge * (0.25 + 2.0 * c.b * c.b + 1.2 * c.g) * u_show.x); tr *= 1.0 - cov;
        }
      }
    }
    float lo = min(u, u1), hi = max(u, u1), zmin = z * n1.z < 0.0 ? 0.0 : min(abs(z), abs(n1.z));
    if (zmin < 0.20 && hi > uout && lo < uin && tr > 0.015 && u_show.x > 0.0) { float real = 1.0;
      if (z * n1.z < 0.0) seen += 1.0; float su = u1 - u - h * v; vec3 sn = n1 - n - h * m; float keep = u_show.x;
      if (1.0 / hi > u_front - 3.0) for (int j = 0; j < SUB; j++) {
        float s = (float(j) + noise) / float(SUB), us = u + s * (h * v + s * su); vec3 ns = n + s * (h * m + s * sn); if (us < uout || us > uin) continue; float y = ns.z; if (abs(y) > 0.21) continue;
        float r = 1.0 / us, lr = log(r), phi = atan(ns.y, ns.x) + u_az + mix(w, w1, s), vs = v + s * (h * g1), dl = h / float(SUB) / us * sqrt(vs * vs + K * us * us), tilt = abs(m.z + s * h * F1.z) * h / float(SUB) / max(dl, 1e-5);
        // way: how far this piece of matter is from the eye (M). Matter that is all around the camera is thin for it, so one flies through
        // wisps and not into a wall
        float way = len + s * h * sqrt(v * v + K * u * u) / (u * u), veil = smoothstep(0.6, 9.0, way); veil = veil * veil * 0.985 + 0.015; float raw = log2(max(u_px * (len + s * dl * r * float(SUB)) * us / max(tilt, 0.22) * 326.0, 0.02)) + max(seen - 1.0, 0.0) * 0.8 - u_bias, lod = clamp(raw, 0.0, 6.0);
        // what lies above another piece of matter is a different piece: the picture leans with the height and is torn by noise in space
        vec3 pp = vec3((phi - orbit(9.0) * u_time) * 3.0 / TAU * 4.0, lr * 2.4, y * 9.0 + u_time * 0.006); float puff = textureLod(u_puff, pp, clamp(lod - 1.0, 0.0, 4.0)).r; float lean = y * 1.5 + (puff - 0.5) * 0.10; lr += lean; phi += y * 1.1 + (puff - 0.5) * 0.07;
        vec4 c = matter(phi, lr, r, lod); lr -= lean; float out1 = smoothstep(2.1, 3.62, lr), hot = u_rin * us;
        float fine = 1.0 - smoothstep(0.6, 3.2, lod);
        if (fine > 0.02) { float vv = (lr - LR0) / LRS, dd = orbit(r) - orbit(lr < 2.15 ? 4.6 : 17.0), P = lr < 2.15 ? 9.0 : 46.0, ph = fract(u_time / P); vec4 t = textureLod(u_plasma, vec2((phi - orbit(lr < 2.15 ? 4.6 : 17.0) * u_time - dd * (ph > 0.5 ? ph - 0.5 : ph) * P) * 3.0 / TAU + (ph > 0.5 ? 0.5 : 0.0), fract(vv * 2.7 + 0.13)), lod + 1.5); fine *= 1.0 - pow(abs(4.0 * abs(ph - 0.5) - 1.0), 6.0); c.b = mix(c.b, clamp(c.b * 0.62 + t.b * 0.55 - 0.08, 0.0, 1.0), fine); c.g = mix(c.g, clamp(c.g * 0.8 + t.g * 0.45, 0.0, 1.0), fine); c.r = clamp(c.r + (t.r - 0.5) * 0.26 * fine, 0.0, 1.0); }
        // 1. clouds: torn, more of them inside, islands outside. 2. threads. 3. a thin haze above and below
        if (lod < 1.3) { float g = textureLod(u_puff, vec3(pp.x * 5.0, pp.y * 6.0, pp.z * 4.0 + lr * 3.0), 0.0).r - 0.5, k = 1.0 - smoothstep(0.2, 1.3, lod); c.b = clamp(c.b + g * 0.55 * k, 0.0, 1.0); c.r = clamp(c.r + g * 0.34 * k, 0.0, 1.0); }
        // so close that the picture of the flow is larger than its own points: a third, finer one, torn by noise in space
        float grain = 1.0 - smoothstep(-2.6, 0.2, raw);
        if (grain > 0.02) { float wz = orbit(exp(floor(lr * 5.0 + 0.5) / 5.0)); vec4 t = textureLod(u_plasma, vec2((phi - wz * u_time) * 11.0 / TAU + (puff - 0.5) * 0.20, fract(lr * 2.3 + (puff - 0.5) * 0.16)), max(raw + 3.2, 0.0)); float g = textureLod(u_puff, vec3((phi - wz * u_time) * 9.0, lr * 26.0, y * 60.0), 0.0).r; c.b = clamp(c.b + ((t.b - 0.42) * 0.85 + (g - 0.5) * 0.5) * grain, 0.0, 1.0); c.r = clamp(c.r + ((t.r - 0.5) * 0.55 + (g - 0.55) * 0.7) * grain, 0.0, 1.0); c.g *= mix(1.0, 0.4 + 1.2 * t.g, grain); }
        // 4.5: many thin sheets of flow, each a little hotter or darker than its neighbour. They lie along the orbits, so they are never wound up
        float thin = exp2(raw) / 326.0, lw = lr + 0.014 * sin(2.0 * (phi - orbit(12.0) * u_time) + lr * 5.0) + (c.r - 0.5) * 0.030, sheet = 0.5; { float a1 = 1.0 - smoothstep(0.35, 1.1, thin * 24.0), a2 = 1.0 - smoothstep(0.35, 1.1, thin * 61.0), a3 = 1.0 - smoothstep(0.35, 1.1, thin * 150.0); sheet += (row1(lw * 24.0) - 0.5) * 0.62 * a1 + (row1(lw * 61.0) - 0.5) * 0.52 * a2 + (row1(lw * 150.0 + 40.0) - 0.5) * 0.42 * a3; }
        float edge2 = smoothstep(2.72, 3.45, lr), sheets = mix(1.0, 0.035 + 9.0 * pow(clamp(sheet, 0.0, 1.0), 4.2), u_rich);
        float cover = mix(0.56, 0.06, pow(out1, 0.75)) * mix(0.60, 1.0, smoothstep(5.0, 30.0, way)), body = smoothstep(1.0 - cover, 1.0 - cover + 0.22, c.r - (1.0 - puff) * 0.20 - (0.5 - c.b) * 0.42), hgt = (0.030 + 0.085 * c.r * c.b + 0.02 * out1), yc = (c.a - 0.5) * 0.10, e1 = (y - yc) / hgt;
        float cloud = body * (0.30 + 1.4 * c.b * c.b) * exp(-e1 * e1), e2 = (y - yc * 1.3 - (c.b - 0.5) * 0.05) / 0.024, thread = c.g * exp(-e2 * e2) * smoothstep(0.02, 0.4, c.r + 0.25 - out1 * 0.3), e3 = y / 0.115, haze = 0.016 * exp(-e3 * e3) * puff * puff * (0.3 + c.r) * (1.0 - out1 * 0.8);
        float rim = smoothstep(uin, uin * 0.86, us) * (1.0 - smoothstep(3.25, 3.66, lr)), rho = (cloud * mix(1.0, (0.35 + 0.9 * sheet) * (1.0 - 0.62 * edge2), u_rich) + haze * (1.0 - 0.7 * u_rich * edge2) + 0.35 * thread) * rim * veil; real = smoothstep(u_front - 3.0, u_front, r); rho *= real; if (rho + thread * veil * real < 0.002) continue;
        // the matter's own light: temperature of a thin disk, shift and beaming from its orbit
        float us15 = us * sqrt(us), g = sqrt(max(1.0 - 3.0 * us + 2.0 * a * us15, 0.02)) / (1.0 + a * us15) / max(1.0 - l * us15 / (1.0 + a * us15), 0.12); g = mix(1.0, g, u_show.y);
        float T = 2.0503 * pow(hot, 0.75) * pow(max(1.0 - sqrt(min(hot, 1.0)), 0.0), 0.25), t = u_heat * pow(T, 1.35) * (0.40 + 0.58 * g) * (0.72 + 0.40 * c.b), T3 = T * T * T;
        vec3 glow = heat(t) * T3 * mix(0.35, 1.0, smoothstep(0.10, 0.45, hot)) * ((0.05 + 4.2 * c.b * c.b * c.b * c.b) * (cloud + haze) + 5.0 * thread * rim) * (1.0 + 0.8 * u_act * c.b + 1.6 * u_pulse * T) * sheets * mix(1.0, (1.95 - 0.95 * u_mono) * (1.0 - 0.80 * edge2), u_rich);
        // a cooler light on the innermost and the outermost bands (cinematic theme only; art, not temperature)
        float cool = u_rich * (1.0 - u_mono) * (1.0 - u_ice) * (0.78 * smoothstep(2.62, 3.20, lr) * smoothstep(0.35, 0.65, c.a + (sheet - 0.5) * 0.8) + 0.62 * smoothstep(0.62, 0.80, hot) * smoothstep(0.42, 0.62, sheet)); glow = mix(glow, dot(glow, vec3(0.42, 0.42, 0.16)) * vec3(0.16, 0.72, 2.10), min(cool * 1.15, 0.96));
        // light from the hot inside, dimmed by what stands in between: gives the clouds a lit and a dark side
        float block = textureLod(u_plasma, vec2((phi - orbit(max(r, 5.0)) * u_time) / TAU + 0.31, (lr - 0.10 - LR0) / LRS), lod + 1.6).r, sh = exp(-4.2 * max(block - 0.30, 0.0)) * (0.10 + 0.9 * c.b * c.b) * (0.35 + 0.65 * clamp(e1 * 0.8 + 0.5, 0.0, 1.0));
        vec3 lit = mix(core, heat(0.62), 0.25 + 0.5 * out1) * hot * hot * sh * 1.25 * (cloud + haze * 1.5) * (1.0 + 0.9 * u_pulse) * mix(1.0, (0.30 + 1.0 * sheet) * (1.0 - 0.80 * edge2) * (1.0 - 0.35 * u_mono), u_rich); lit = mix(lit, dot(lit, vec3(0.4, 0.4, 0.2)) * vec3(0.25, 0.75, 1.8), u_rich * (1.0 - u_mono) * (1.0 - u_ice) * edge2 * 0.85);
        float g3 = g * g * g, tau = rho * dl * 26.0; col += tr * keep * veil * real * (glow + lit) * g3 * dl * 26.0 * u_gain * (1.0 - exp(-tau)) / max(tau, 1e-4); tr *= mix(1.0, exp(-tau), keep);
      }
      // single sparks in thin sheets: each row runs on its own orbit, so neighbours drift apart. Found by the ray itself, therefore bent
      // like everything else
      for (int k = 0; k < LAYERS; k++) {
        float yk = (float(k) - float(LAYERS - 1) * 0.5) * 0.055, za = z - yk, zb = n1.z - yk; if (za * zb >= 0.0 || seen > 2.5) continue; float s = za / (za - zb), us = u + s * (h * v + s * su); s += (yk - (z + s * (h * m.z + s * sn.z))) / (h * m.z + 2.0 * s * sn.z); us = u + s * (h * v + s * su); if (us < uout || us > uin * 0.96) continue;
        vec3 ns = n + s * (h * m + s * sn); float r = 1.0 / us, lr = log(r), row = lr * 17.0 + float(k) * 0.37, ri = floor(row), rc = exp((ri + 0.5 - float(k) * 0.37) / 17.0), wd = orbit(rc) * u_time, ca = (atan(ns.y, ns.x) + u_az + mix(w, w1, s) - wd) / TAU * 46.0 + h1(ri + float(k) * 31.0) * 46.0, ci = floor(ca); vec3 hs = h3(vec2(mod(ci, 46.0) + float(k) * 50.0, ri + 200.0));
        float out1 = smoothstep(2.0, 3.6, lr); if (hs.z > mix(0.80, 0.34, out1)) continue; vec2 off = vec2(ca - ci - 0.2 - 0.6 * hs.x, row - ri - 0.2 - 0.6 * hs.y) * vec2(TAU / 46.0, 1.0 / 17.0);
        vec3 dir = normalize(vec3(-l, -(v + s * h * g1) / us, m.z + s * h * F1.z)), D = vec3(off * vec2(0.36, 1.0), 0.0); D -= dir * dot(D, dir); float sz = 0.0024, fp = u_px * (len + h * s * sqrt(v * v + K * u * u) / (u * u)) * us * 0.60, si = max(min(sz, fp * 1.9), fp), e = exp(-dot(D, D) / (si * si)); if (e < 0.004) continue;
        float hb = fract(hs.z * 57.0), us15 = us * sqrt(us), g = sqrt(max(1.0 - 3.0 * us + 2.0 * a * us15, 0.02)) / (1.0 + a * us15) / max(1.0 - l * us15 / (1.0 + a * us15), 0.12); g = mix(1.0, g, u_show.y); float hot = u_rin * us, T = pow(hot, 0.45);
        col += tr * keep * heat(min(0.45 + 0.6 * T, 1.0)) * e * (0.08 + 6.0 * pow(hb, 12.0)) * T * min(1.0, sz * 3.2 / si) * (seen > 1.5 ? 0.35 : 1.0) * smoothstep(1.5, 7.0, len + h * s * sqrt(v * v + K * u * u) / (u * u)) * mix(1.0, g * g * g, 0.7) * u_gain * 1.7 * (1.0 + 1.5 * u_act) * mix(1.0, 0.45, smoothstep(u_front, u_front - 3.0, r));
      }
    }
    float vq = v + h / 6.0 * (g1 + 4.0 * g2 + g3); vec3 mq = m + h / 6.0 * (F1 + 4.0 * F2 + F3);
    if (part < 1.0) { n = normalize(mix(n, n1, part)); w = mix(w, w1, part); free = 1.0; break; }
    len += h * sqrt(v * v + K * u * u) / (u * u1); u = u1; v = vq; n = n1; m = mq; w = w1; if (u >= hole) { tr = 0.0; break; }
  }
  float cw = cos(w), sw = sin(w); n = vec3(cw * n.x - sw * n.y, sw * n.x + cw * n.y, n.z);
  o = vec4(min(col, vec3(60.0)), free > 0.5 ? tr : 0.0); o2 = vec4(free > 0.5 ? n - space(d) : vec3(0.0), free);
}`;
  // put together over time. The older picture is moved along with the camera: a direction next to the hole stays the same direction
  const STEADY = HEAD + CAM + `
uniform sampler2D u_new, u_old; uniform mat3 u_was; uniform vec4 u_wasMid; uniform vec2 u_jit, u_size, u_rays; uniform float u_keep, u_grow; out vec4 o;
vec3 pack(vec3 c){ return c / (1.0 + max(c.r, max(c.g, c.b))); } vec3 open(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.015); }
void main(){
  vec2 f = u_rays / u_size, p = gl_FragCoord.xy * f, c = p - u_jit; ivec2 i = ivec2(floor(c)), e = ivec2(u_rays) - 1; vec4 s = vec4(0.0), q = vec4(0.0), near = vec4(0.0); float wn = 0.0, best = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 j = i + ivec2(x, y); vec4 t = texelFetch(u_new, clamp(j, ivec2(0), e), 0); t.rgb = pack(t.rgb); s += t; q += t * t; vec2 dd = c - vec2(j) - 0.5; float w = exp(-2.2 * dot(dd, dd)); near += t * w; wn += w; best = max(best, w); }
  near /= wn; s /= 9.0; vec4 dv = sqrt(max(q / 9.0 - s * s, 0.0)) * 1.35 + 0.0015;
  vec3 d = look(gl_FragCoord.xy); d.yz *= u_grow; vec3 b = transpose(u_was) * d; vec2 at = b.xy / max(b.z, 1e-3) / u_wasMid.z + u_wasMid.xy; float ok = b.z > 0.05 && all(greaterThan(at, vec2(0.45))) && all(lessThan(at, u_size - 0.45)) ? 1.0 : 0.0;
  vec4 h = textureLod(u_old, at / u_size, 0.0); h.rgb = pack(h.rgb); h = clamp(h, s - dv, s + dv); float k = u_keep * ok; k = 1.0 - (1.0 - k) * mix(1.0, 0.35 + 0.95 * best, step(0.01, k)); vec4 r = mix(near, h, clamp(k, 0.0, 0.97)); o = vec4(open(r.rgb), r.a);
}`;
  const DOWN = HEAD + `
uniform sampler2D u_src; uniform vec2 u_one; uniform float u_first; out vec4 o;
void main(){ vec2 q = gl_FragCoord.xy * 2.0 * u_one; vec3 c = textureLod(u_src, q, 0.0).rgb * 4.0; for (int i = 0; i < 4; i++) c += textureLod(u_src, q + u_one * vec2(i < 2 ? -1.0 : 1.0, (i & 1) == 0 ? -1.0 : 1.0), 0.0).rgb; c *= 0.125; if (u_first > 0.5) c = min(c, vec3(9.0)); o = vec4(c, 1.0); }`;
  const RAISE = HEAD + `
uniform sampler2D u_src; uniform vec2 u_one, u_out; uniform float u_mul; out vec4 o;
void main(){ vec2 q = gl_FragCoord.xy / u_out; vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 d = vec2(i < 2 ? -1.0 : 1.0, (i & 1) == 0 ? -1.0 : 1.0) * u_one; c += textureLod(u_src, q + d, 0.0).rgb * 2.0 + textureLod(u_src, q + vec2(d.x, 0.0) * (d.y > 0.0 ? 2.0 : 0.0) + vec2(0.0, d.y) * (d.y > 0.0 ? 0.0 : 2.0), 0.0).rgb; } o = vec4(c / 12.0 * u_mul, 1.0); }`;
  const FILM = (q) => HEAD + `#define SHELLS ${q.stars}
` + CAM + `
uniform sampler2D u_scene, u_bloom, u_ends, u_sky, u_pages; uniform sampler3D u_puff; uniform vec4 u_shell, u_show; uniform vec2 u_size, u_spx, u_rays; uniform float u_mono, u_ice, u_energy, u_alpha, u_grain, u_bl, u_dpr, u_blue, u_time, u_az, u_star, u_grid, u_rich; out vec4 o;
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
  // voids and groups: the haze far away decides how many stars there are
  float many = smoothstep(0.10, 0.34, gas(t, 5.0)); if (h.z > share * (0.10 + 1.5 * many * many + 2.4 * u_rich * band(t))) return 0.0;
  float A = dot(dx, dx), B = dot(dx, dy), C = dot(dy, dy), D = max(A * C - B * B, 1e-20); vec3 e = t - d; vec2 g = vec2(dot(dx, e), dot(dy, e)), px = vec2(C * g.x - B * g.y, A * g.y - B * g.x) / D; float k = fract(h.z * 91.7), mag = pow(k, 5.0), sg = size * (0.52 + 0.55 * mag), r2 = dot(px, px) / (sg * sg); hue = h.w;
  float cell = 2.0 / N, foot = sqrt(max(A, C)), fade = (1.0 - smoothstep(0.05, 0.16, foot * sg * 2.5 / cell)) * (1.0 - smoothstep(2.0, 6.0, foot / u_px)), grow = clamp(u_px * u_px / sqrt(D), 0.25, 3.0); return (exp(-r2) + 0.030 * mag * exp(-r2 * 0.09)) * (0.05 + 0.10 * k + 1.5 * mag) * fade * grow;
}
void main(){
  vec2 q = gl_FragCoord.xy / u_size; vec4 s = smoothTap(q); vec3 c = s.rgb; vec3 d = look(gl_FragCoord.xy), flat0 = space(d);
  // where the ray ends: read from the ray picture, but only from rays that got away
  vec2 x = q * u_rays - 0.5; ivec2 i = ivec2(floor(x)), e = ivec2(u_rays) - 1; vec2 f = x - vec2(i); vec4 z = vec4(0.0); for (int k = 0; k < 4; k++) { ivec2 b = ivec2(k & 1, k >> 1); vec4 t = texelFetch(u_ends, clamp(i + b, ivec2(0), e), 0); z += vec4(t.xyz * t.w, t.w) * mix(1.0 - f.x, f.x, float(b.x)) * mix(1.0 - f.y, f.y, float(b.y)); }
  float whole = smoothstep(0.93, 0.999, z.w), open = smoothstep(0.35, 0.9, z.w) * clamp(s.a, 0.0, 1.0); vec3 end = normalize(flat0 + z.xyz / max(z.w, 1e-3));
  float cz = cos(u_az), sz = sin(u_az); vec3 E0 = vec3(u_eye.z, 0.0, u_eye.y), N0 = cross(E0, flat0); float b = length(N0) * u_eye.x / max(sqrt(1.0 - 2.0 / u_eye.x), 0.2); vec3 side = length(N0) > 1e-4 ? normalize(cross(end, N0)) * b : vec3(0.0); vec3 light = vec3(0.0), ex = dFdx(end), ey = dFdy(end), sx = dFdx(side), sy = dFdy(side); mat3 az = mat3(cz, sz, 0.0, -sz, cz, 0.0, 0.0, 0.0, 1.0); // slopes are taken outside the loop: inside it some drivers return zero
  if (open > 0.003) for (int k = 0; k < SHELLS; k++) {
    float R = k == 0 ? 1e9 : k == 1 ? u_shell.y : k == 2 ? u_shell.z : u_shell.w; vec3 p = az * normalize(end - side / R); float hue, m = shell(p, az * (ex - sx / R), az * (ey - sy / R), k == 0 ? 96.0 : k == 1 ? 50.0 : k == 2 ? 26.0 : 13.0, float(k), k == 0 ? 0.42 : k == 1 ? 0.36 : k == 2 ? 0.34 : 0.36, u_dpr * (k == 0 ? 0.80 : k == 1 ? 0.95 : k == 2 ? 1.15 : 1.4), hue);
    light += m * mix(mix(vec3(1.0, 0.80, 0.62), vec3(0.80, 0.90, 1.0), hue), mix(vec3(0.965, 0.985, 1.0), vec3(0.78, 0.89, 1.0), u_ice), 0.25 + 0.75 * max(u_mono, u_ice * 0.8)) * (k == 0 ? 0.55 : k == 1 ? 0.8 : k == 2 ? 1.0 : 1.25);
  }
  if (open > 0.003) { vec3 p = az * end; float ga = max(gas(p, 1.5) - 0.12, 0.0), gb = max(gas(p.yzx, 3.2) - 0.10, 0.0); light = light * u_star + mix(mix(vec3(1.0, 0.66, 0.44), vec3(0.94, 0.97, 1.0), u_mono), vec3(0.26, 0.52, 1.0), u_ice) * (ga * ga * 0.55 + ga * 0.030 + gb * 0.022) * u_show.w;
    if (u_rich > 0.0) { // the band of a galaxy: clouds of light with lanes of dust in the middle
      float l = dot(p, POLE), n1 = textureLod(u_puff, p * 0.90, 0.0).r, n2 = textureLod(u_puff, p * 2.3 + 0.37, 0.0).r, n3 = textureLod(u_puff, p * 6.1 + 0.11, 0.0).r, n4 = textureLod(u_puff, p * 15.0 + 0.71, 0.0).r, f = n1 * 0.42 + n2 * 0.28 + n3 * 0.18 + n4 * 0.12, lw = l + (n1 - 0.5) * 0.20 + (n2 - 0.5) * 0.10, wide = exp(-lw * lw * 15.0), core = exp(-lw * lw * 95.0);
      float lane = smoothstep(0.40, 0.66, n2 * 0.40 + n3 * 0.36 + n4 * 0.24 + 0.20 * exp(-pow(lw * 9.0, 2.0))) * exp(-pow((lw + (n1 - 0.5) * 0.10) * 6.0, 2.0)), lum = (wide * 0.030 + core * 0.085) * smoothstep(0.30, 0.78, f) * (0.35 + 1.3 * n3 * n3 + 0.9 * n4 * n4) * (1.0 - 0.93 * lane);
      vec3 hue = mix(mix(vec3(0.55, 0.72, 1.15), vec3(1.10, 0.80, 0.55), clamp(core * 1.2 + (n1 - 0.5), 0.0, 1.0)), vec3(0.95, 0.98, 1.02), u_mono); hue = mix(hue, vec3(0.38, 0.62, 1.15), u_ice * 0.85); light += hue * lum * 2.6 * u_show.w * u_rich; } }
  if (u_grid > 0.0 && open > 0.003) { vec3 p = az * end; vec2 g = vec2(atan(p.y, p.x), asin(clamp(p.z, -1.0, 1.0))) / (PI / 12.0), e = vec2(length(vec2(dFdx(p.x) * -p.y + dFdx(p.y) * p.x, dFdy(p.x) * -p.y + dFdy(p.y) * p.x)) / max(1.0 - p.z * p.z, 0.02), length(vec2(dFdx(p.z), dFdy(p.z))) / sqrt(max(1.0 - p.z * p.z, 0.02))) / (PI / 12.0) + 1e-5, k = 1.0 - smoothstep(vec2(0.6), vec2(1.7), abs(fract(g - 0.5) - 0.5) / e / max(1.0, u_dpr * 0.6)); k *= 1.0 - smoothstep(0.10, 0.34, e); c += max(k.x * smoothstep(1.55, 1.35, abs(g.y) * PI / 12.0), k.y) * 0.16 * open * u_grid * vec3(0.80, 0.90, 1.0); }
  c += light * open * whole * u_show.z * u_blue; vec4 pg = textureLod(u_pages, q, 0.0); c = c * (1.0 - pg.a) + pg.rgb; c += textureLod(u_bloom, q, 0.0).rgb * u_bl;
  c *= u_energy * (1.0 + 0.5 * u_mono); c = agx(c * 1.25); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(l + (c - l) * mix(mix(1.32, 1.0, u_mono), 1.22, u_ice), 0.0); c = pow(c, vec3(mix(1.62, 1.78, u_mono))); c = max(c - 0.0035, 0.0) * 1.0035;
  vec2 v = (gl_FragCoord.xy - 0.5 * u_size) / max(u_size.x, u_size.y); c *= 1.0 - 0.34 * smoothstep(0.32, 0.72, length(v)); float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy + u_grain * 61.7, vec2(0.06711056, 0.00583715)))) - 0.5;
  c += n * (0.0045 + 0.012 * l * (1.0 - l)); o = vec4(clamp(c, 0.0, 1.0) * u_alpha, 1.0);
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
  /** columns right, up, ahead of the camera in the local directions (out, down, along). yaw to the right, pitch up, roll: radians */
  function basis(yaw, pitch, roll) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll), F = [-cy * cp, -sp, sy * cp], R = [sy, 0, cy], U = [cy * sp, -cp, -sy * sp];
    const r = R.map((v, i) => v * cr + U[i] * sr), u = U.map((v, i) => v * cr - R[i] * sr); return new Float32Array([...r, ...u, ...F]);
  }
  /** r: distance in M; incl: degrees above the disk; az, yaw, pitch, roll: radians; fov: degrees across the smaller side; cx, cy: where
   *  the hole stands on the screen when the camera looks straight at it (shares from the left and the top) */
  const POSE = { r: 52, incl: 11, az: 0.6, yaw: 0, pitch: 0, roll: 0, fov: 42, cx: 0.5, cy: 0.5 };

  class Space {
    constructor(canvas, o) {
      o = o || {}; this.canvas = canvas; this.level = LEVEL[o.level] ? o.level : 'high'; this.q = Object.assign({}, LEVEL[this.level]); this.fps = this.q.fps; this.pose = Object.assign({}, POSE, o.pose); this.spin = o.spin === undefined ? 0.6 : o.spin;
      this.setTheme(o.theme, true); this.energy = 1; this.alpha = 1; this.act = 0; this.pulse = 0; this.t = 120; this.pages = null; this.wantPages = !!o.pages && !!L.EfaiPages; this.show = { disk: 1, shift: 1, stars: 1, gas: 1, grid: 0 }; this.lens = 1; this.heat = 1; this.rich = 1; /* 0: the matter of 4.4, as in the path-traced reference */ this.pace = 1; this.sim = null; this.front = -30; this.map = 0; this.calmSky = 0; this.kick = 0; /* the four of efsim.js */ this.raf = 0; this.n = 0; this.frames = 0; this.lost = false; this.img = null; this.times = [];
      const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }); if (!gl) throw new Error('no WebGL2');
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.stop(); }); canvas.addEventListener('webglcontextrestored', () => { if (this.gone) return; this.lost = false; this._init(); this.resize(true); this.draw(); if (this.onrestore) this.onrestore(); });
      this._init();
      /** true once the files are in and the first picture is drawn; false when they could not be read */
      this.ready = Promise.all([picture('space.webp', this.q.tex), picture('sky.webp', 0)]).then((r) => { if (this.gone) return false; this.img = r; if (!this.lost) { for (const p of this.all) p.check(); this._textures(); this.resize(true); this.draw(); } if (this.wantPages) this.addPages(); return true; }).catch((e) => { console.info('Efai space: ' + e.message); this.failed = true; return false; });
    }
    _init() {
      const gl = this.gl; if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no float targets'); gl.getExtension('OES_texture_float_linear');
      this.rays = program(gl, VERT, RAYS(this.q)); this.steady = program(gl, VERT, STEADY); this.film = program(gl, VERT, FILM(this.q)); this.down = program(gl, VERT, DOWN); this.raise = program(gl, VERT, RAISE); this.dust = program(gl, MOTE_V, MOTE_F, ['a_at']); this.all = [this.rays, this.steady, this.film, this.down, this.raise, this.dust];
      const b = gl.createBuffer(); this.tri = gl.createVertexArray(); gl.bindVertexArray(this.tri); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      let s = 4711; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, at = Float32Array.from({ length: LEVEL.ultra.motes * 4 }, rnd), d = gl.createBuffer(); this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, d); gl.bufferData(gl.ARRAY_BUFFER, at, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(this.tri);
      this.buf = null; this.tex = null; this.w = this.h = 0; const e = this.none = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); if (this.img) this._textures(); if (this.pages && this.pages.data) { this.pages.ok = false; this.pages.fb = this.pages.fr = this.pages.rc = this.pages.rd = this.pages.out = null; this.pages.build(); } if (this.sim) this.sim.lose();
    }
    /** the book and the pages (efpages.js) come after the first picture, so that nobody waits for them */
    addPages() { if (this.pages || this.gone || !L.EfaiPages) return this.pagesReady || Promise.resolve(false); const p = this.pages = new L.EfaiPages(this, { program, HEAD, COLOR }); if (this.onpages) this.onpages(p); this.pagesReady = p.ready.then((ok) => { if (ok && !this.running && !this.gone && !this.lost) this.draw(); if (this.onpagesready) this.onpagesready(ok); return ok; }).catch((e) => { console.info('Efai pages: ' + e.message); p.ok = false; return false; }); return this.pagesReady; }
    _textures() {
      const gl = this.gl, make = (target, min, s, w, f) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(target, x); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, s], [gl.TEXTURE_WRAP_T, w], [gl.TEXTURE_WRAP_R, gl.REPEAT]]) gl.texParameteri(target, k, v); f(); gl.generateMipmap(target); return x; }, M = gl.LINEAR_MIPMAP_LINEAR, img = (im) => () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im), p = got.puff || (got.puff = puff());
      this.tex = [make(gl.TEXTURE_2D, M, gl.REPEAT, gl.CLAMP_TO_EDGE, img(this.img[0])), make(gl.TEXTURE_3D, M, gl.REPEAT, gl.REPEAT, () => { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, p.N, p.N, p.N, 0, gl.RED, gl.UNSIGNED_BYTE, p.out); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); }), make(gl.TEXTURE_2D, M, gl.REPEAT, gl.CLAMP_TO_EDGE, img(this.img[1]))];
    }
    _tex2(w, h, near) { const gl = this.gl, t = gl.createTexture(), m = near ? gl.NEAREST : gl.LINEAR; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, m], [gl.TEXTURE_MAG_FILTER, m], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; }
    _target(w, h, two) { const gl = this.gl, f = gl.createFramebuffer(), t = this._tex2(w, h, two), e = two ? this._tex2(w, h, true) : null; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (e) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, e, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); } return { t, e, f, w, h }; }
    _free() { const gl = this.gl; if (this.buf) for (const b of [this.buf.raw, ...this.buf.hist, ...this.buf.bloom]) { gl.deleteTexture(b.t); if (b.e) gl.deleteTexture(b.e); gl.deleteFramebuffer(b.f); } this.buf = null; }
    resize(force) {
      const c = this.canvas, w = Math.max(16, c.width), h = Math.max(16, c.height); if (this.lost || !this.tex || (!force && w === this.w && h === this.h)) return; this.w = w; this.h = h; this._free();
      const s = Math.min(this.q.scale, Math.sqrt(this.q.mp * 1e6 / (w * h))), sw = Math.max(8, Math.round(w * s)), sh = Math.max(8, Math.round(h * s)), up = Math.min(this.q.up, 1 / s), hw = Math.round(sw * up), hh = Math.round(sh * up), bloom = [];
      for (let i = 0, a = hw, b = hh; i < this.q.bloom && Math.min(a, b) > 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); bloom.push(this._target(a, b)); } this.buf = { raw: this._target(sw, sh, true), hist: [this._target(hw, hh), this._target(hw, hh)], bloom }; this.fresh = true;
    }
    /** a change of level while it runs; share: a finer step in between (0.5 .. 1 of the ray picture), for the automatic quality */
    setLevel(l) { if (!LEVEL[l] || l === this.level) return; const was = this.q, gl = this.gl; this.level = l; this.q = Object.assign({}, LEVEL[l]); this.fps = this.q.fps; if (this.lost || !this.tex) return; if (was.steps !== this.q.steps) { gl.deleteProgram(this.rays.p); this.rays = program(gl, VERT, RAYS(this.q)); this.rays.check(); } if (was.stars !== this.q.stars) { gl.deleteProgram(this.film.p); this.film = program(gl, VERT, FILM(this.q)); this.film.check(); } this.all = [this.rays, this.steady, this.film, this.down, this.raise, this.dust]; if (this.pages) this.pages.setLevel(l); this.resize(true); }
    setShare(s) { const b = LEVEL[this.level]; s = Math.max(0.35, Math.min(1, s)); if (Math.abs(this.q.mp - b.mp * s) < 1e-6) return; this.q.mp = b.mp * s; this.q.scale = b.scale * Math.sqrt(s); this.resize(true); }
    setTheme(n, now) { this.wantMono = n === 'cinema' || n === 'blue' ? 0 : 1; this.wantIce = n === 'blue' ? 1 : 0; if (now) { this.mono = this.wantMono; this.ice = this.wantIce; } }
    _use(p, target, w, h) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, w, h); gl.useProgram(p.p); return p.u; }
    _bind(U, name, i, t, d3) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(d3 ? gl.TEXTURE_3D : gl.TEXTURE_2D, t); gl.uniform1i(U(name), i); }
    /** everything about the camera of this frame, for a picture w x h */
    _camera(P) { const x = Math.sin(P.incl * RAD), o = K.observer(this.spin, P.r, x); return { P, x, s: o.s, o, m: basis(P.yaw, P.pitch, P.roll), px: 2 * Math.tan(P.fov * RAD / 2) }; }
    _cam(U, c, w, h) { const gl = this.gl, k = Math.min(w, h); gl.uniformMatrix3fv(U('u_cam'), false, c.m); gl.uniform4f(U('u_eye'), c.P.r, c.x, c.s, this.spin); gl.uniform2f(U('u_mid'), c.P.cx * w, (1 - c.P.cy) * h); gl.uniform1f(U('u_px'), c.px / k); }
    draw() {
      const gl = this.gl, B = this.buf; if (this.lost || !B) return; const c = this._camera(this.pose), P = c.P, a = B.raw, tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3), rin = K.isco(this.spin); gl.disable(gl.BLEND); gl.bindVertexArray(this.tri);
      // 1. the rays, every frame from a slightly different place inside the pixel
      const n = this.n++, hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }, jx = hal(n % 16 + 1, 2) - 0.5, jy = hal(n % 16 + 1, 3) - 0.5, S = this.show; let U = this._use(this.rays, a.f, a.w, a.h); this._cam(U, c, a.w, a.h); this._bind(U, 'u_plasma', 0, this.tex[0]); this._bind(U, 'u_puff', 1, this.tex[1], true);
      gl.uniform4f(U('u_obs'), c.o.lapse, c.o.omega, c.o.girth, Math.sqrt(c.o.S)); gl.uniform4f(U('u_obs2'), Math.sqrt(c.o.S * c.o.D) / (P.r * P.r), K.horizon(this.spin), 0, 0); gl.uniform4f(U('u_show'), S.disk, S.shift, S.stars, S.gas); gl.uniform2f(U('u_jit'), jx, jy); gl.uniform1f(U('u_time'), this.t); gl.uniform1f(U('u_rin'), rin); gl.uniform1f(U('u_seed'), n % 64); gl.uniform1f(U('u_act'), this.act); gl.uniform1f(U('u_pulse'), this.pulse * this.pulse + this.kick); gl.uniform1f(U('u_front'), this.front); gl.uniform1f(U('u_map'), this.map); gl.uniform1f(U('u_bias'), 0.8 + Math.log2(2048 / this.q.tex) /* 0.8: closest to the path-traced reference, tools/efai_space */); gl.uniform1f(U('u_mono'), this.mono); gl.uniform1f(U('u_ice'), this.ice); gl.uniform1f(U('u_lens'), this.lens); gl.uniform1f(U('u_heat'), this.heat); gl.uniform1f(U('u_az'), P.az % (2 * Math.PI)); gl.uniform1f(U('u_gain'), 1.7); gl.uniform1f(U('u_rich'), this.rich); tri();
      // 2. put together over time
      const old = B.hist[n & 1], cur = B.hist[(n + 1) & 1], was = this.was || c, k = Math.min(cur.w, cur.h), size = (z) => { const q = Math.min(0.99, 5.2 / z.P.r); return q / Math.sqrt(1 - q * q); }; U = this._use(this.steady, cur.f, cur.w, cur.h); this._cam(U, c, cur.w, cur.h); this._bind(U, 'u_new', 0, a.t); this._bind(U, 'u_old', 1, old.t);
      gl.uniformMatrix3fv(U('u_was'), false, was.m); gl.uniform4f(U('u_wasMid'), was.P.cx * cur.w, (1 - was.P.cy) * cur.h, was.px / k, 0); gl.uniform2f(U('u_jit'), jx, jy); gl.uniform2f(U('u_size'), cur.w, cur.h); gl.uniform2f(U('u_rays'), a.w, a.h); gl.uniform1f(U('u_keep'), this.fresh ? 0 : 0.90); gl.uniform1f(U('u_grow'), size(was) / size(c)); this.fresh = false; this.was = c; tri();
      // 3. book and pages, in their own layer; then bloom: down, then up, every level adding its own width
      const layer = this.pages && this.pages.on ? this.pages.draw(c, cur.t) : null;
      let src = cur; U = this._use(this.down, null, 1, 1); B.bloom.forEach((b, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); this._bind(U, 'u_src', 0, src.t); gl.uniform2f(U('u_one'), 1 / src.w, 1 / src.h); gl.uniform1f(U('u_first'), i ? 0 : 1); tri(); if (!i && layer) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this._bind(U, 'u_src', 0, layer); gl.uniform2f(U('u_one'), 0.5 / b.w, 0.5 / b.h); tri(); gl.disable(gl.BLEND); } src = b; });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); U = this._use(this.raise, null, 1, 1); for (let i = B.bloom.length - 1; i > 0; i--) { const f = B.bloom[i], b = B.bloom[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); this._bind(U, 'u_src', 0, f.t); gl.uniform2f(U('u_one'), 0.5 / f.w, 0.5 / f.h); gl.uniform2f(U('u_out'), b.w, b.h); gl.uniform1f(U('u_mul'), 0.84); tri(); } gl.disable(gl.BLEND);
      // 4. the picture, with the stars
      const w = this.w, h = this.h, dpr = Math.max(1, Math.min(w, h) / 400); U = this._use(this.film, null, w, h); this._cam(U, c, w, h); this._bind(U, 'u_scene', 0, cur.t); this._bind(U, 'u_bloom', 1, B.bloom[0].t); this._bind(U, 'u_ends', 2, a.e); this._bind(U, 'u_sky', 3, this.tex[2]); this._bind(U, 'u_pages', 4, layer || this.none); this._bind(U, 'u_puff', 5, this.tex[1], true); gl.uniform4f(U('u_shell'), ...SHELLS); gl.uniform4f(U('u_show'), S.disk, S.shift, S.stars, S.gas); gl.uniform2f(U('u_size'), w, h); gl.uniform2f(U('u_spx'), 1 / cur.w, 1 / cur.h); gl.uniform2f(U('u_rays'), a.w, a.h);
      gl.uniform1f(U('u_mono'), this.mono); gl.uniform1f(U('u_ice'), this.ice); gl.uniform1f(U('u_energy'), this.energy); gl.uniform1f(U('u_alpha'), this.alpha); gl.uniform1f(U('u_grain'), n % 16); gl.uniform1f(U('u_bl'), 0.030); gl.uniform1f(U('u_dpr'), dpr); gl.uniform1f(U('u_blue'), Math.min(3, Math.pow(1 / c.o.lapse, 2))); gl.uniform1f(U('u_time'), this.t); gl.uniform1f(U('u_az'), P.az); gl.uniform1f(U('u_star'), 1.5 - 0.7 * this.calmSky); gl.uniform1f(U('u_rich'), this.rich * (1 - 0.92 * this.calmSky)); gl.uniform1f(U('u_grid'), S.grid); tri();
      // 5. dust near the camera
      if (this.q.motes && S.stars) { U = this._use(this.dust, null, w, h); gl.bindVertexArray(this.vao); this._cam(U, c, w, h); const ca = Math.cos(P.az), sa = Math.sin(P.az); gl.uniform3f(U('u_pos'), P.r * c.s * ca, P.r * c.s * sa, P.r * c.x); gl.uniform2f(U('u_size'), w, h); gl.uniform1f(U('u_time'), this.t); gl.uniform1f(U('u_act'), this.act); gl.uniform1f(U('u_dpr'), dpr); gl.uniform1f(U('u_box'), Math.max(14, Math.min(60, P.r * 0.9))); gl.uniform1f(U('u_alpha'), this.alpha * S.stars * (1 - this.calmSky)); gl.uniform1f(U('u_mono'), this.mono); gl.uniform1f(U('u_ice'), this.ice); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); gl.drawArrays(gl.POINTS, 0, this.q.motes); gl.disable(gl.BLEND); gl.bindVertexArray(this.tri); } this.frames++;
    }
    /** a still picture of full quality: the same moment drawn n times */
    still(n) { if (this.pages) this.pages.settle(); this.mono = this.wantMono; this.ice = this.wantIce; this.fresh = true; for (let i = 0; i < (n || 20); i++) this.draw(); }
    flash(k) { this.pulse = Math.max(this.pulse, k === undefined ? 1 : k); }
    start() {
      if (this.raf || this.lost || this.failed) return; this.last = 0; let prev = 0;
      const tick = (now) => { this.raf = requestAnimationFrame(tick); if (now - prev < 1000 / this.fps - 3) return; const gap = this.last ? now - this.last : 0, dt = Math.min(0.1, gap / 1000); prev = this.last = now; if (gap) { this.times.push(gap); if (this.times.length > 600) this.times.shift(); }
        this.pulse *= Math.exp(-dt * 1.5); if (this.pulse < 0.004) this.pulse = 0; this.mono += (this.wantMono - this.mono) * (1 - Math.exp(-dt * 3.2)); if (Math.abs(this.mono - this.wantMono) < 0.002) this.mono = this.wantMono; this.ice += (this.wantIce - this.ice) * (1 - Math.exp(-dt * 3.2)); if (Math.abs(this.ice - this.wantIce) < 0.002) this.ice = this.wantIce; this.t += dt * this.pace * (1 + 1.5 * this.act); if (this.pages) this.pages.step(dt * this.pace, this.act); if (this.sim) this.sim.step(dt); if (this.onstep) this.onstep(dt, gap); if (!this.raf) return; this.draw(); };
      this.raf = requestAnimationFrame(tick);
    }
    stop() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
    get running() { return !!this.raf; }
    destroy() { this.gone = true; this.stop(); const x = this.gl.getExtension('WEBGL_lose_context'); if (x && !this.lost) x.loseContext(); this.lost = true; }
  }
  Space.LEVEL = LEVEL; Space.ORDER = ORDER; Space.POSE = POSE; Space.basis = basis; Space.ROUT = ROUT; L.EfaiSpace = Space;
})();
