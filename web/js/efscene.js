/* Pagae 4.2 - the scene behind Efai: a black hole with a thick, lit, turning disk and a camera that really moves.
 *
 * What is physics and what is not. The light paths are exact Schwarzschild orbits (Rs = 1) read from the table the Blender scene
 * uses (assets/efai/geodesic.bin); so are the size of the shadow, the shift and beaming of the disk's light, and the way the disk
 * shows above and below the hole. The clouds in the disk, its thickness, the haze and the colours are art direction.
 *
 * The disk is a wedge with a constant opening angle. On an orbit in a plane the angle where the ray enters and leaves that wedge
 * has a closed form, so a pixel spends its samples only inside the matter; each sample reads one radius from the table. Matter
 * glows, takes light away, and is lit from the hot inner edge (with a shadow from the matter in between): that gives the relief.
 *
 * A frame: scene (HDR, smaller than the screen) -> steadied over time -> bloom -> film curve, grain, vignette -> falling dust.
 * Two palettes, 'mono' (black, silver, white) and 'cinema' (ember, amber, white-hot), blend into each other through one number.
 * The interface is the one of blackhole.js, which still draws the open-book pages and the sample book. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), DIR = 'assets/efai/';
  /** steps: samples in one passage through the disk; pass: how many passages (pictures of the disk) are drawn; mp: millions of
   *  scene pixels at most; bloom: levels; fps while nothing is touched */
  const LEVEL = {
    ultra: { steps: 16, soft: 0.35, pass: 3, scale: 0.90, mp: 1.30, bloom: 6, points: 760, plasma: 2048, fps: 60 },
    high: { steps: 11, soft: 0.35, pass: 3, scale: 0.72, mp: 0.72, bloom: 6, points: 520, plasma: 2048, fps: 30 },
    balanced: { steps: 8, soft: 0.70, pass: 2, scale: 0.56, mp: 0.40, bloom: 5, points: 280, plasma: 1024, fps: 30 },
    performance: { steps: 7, soft: 1.00, pass: 2, scale: 0.46, mp: 0.24, bloom: 4, points: 110, plasma: 1024, fps: 24 },
  };
  const ORDER = ['ultra', 'high', 'balanced', 'performance'];
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define RIN 3.0
#define ROUT 17.0
#define LR0 0.9932518
#define LR1 2.9101743
#define BC 2.5980762
#define PI 3.14159265
#define TAU 6.28318531
`;
  const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
  // t: 0 the cold rim ... 1 the hottest matter. Linear light.
  const COLOR = `
uniform float u_mono;
vec3 heat(float t){
  vec3 c = mix(vec3(0.050, 0.0075, 0.0022), vec3(0.42, 0.070, 0.014), smoothstep(0.0, 0.30, t));
  c = mix(c, vec3(1.0, 0.335, 0.085), smoothstep(0.26, 0.58, t)); c = mix(c, vec3(1.0, 0.70, 0.40), smoothstep(0.52, 0.80, t)); c = mix(c, vec3(0.93, 0.95, 1.0), smoothstep(0.80, 1.12, t));
  float m = mix(0.030, 0.98, smoothstep(0.02, 0.98, t)); m = mix(m, dot(c, vec3(0.30, 0.55, 0.15)), 0.30);
  return mix(c, m * vec3(0.972, 0.987, 1.0), u_mono);
}
`;
  const CAMERA = `
uniform vec2 u_center; uniform float u_scale, u_dist, u_incl, u_roll, u_az;
void camera(out vec3 e1, out vec3 fw, out vec3 rt, out vec3 up){ float c = cos(u_incl); e1 = vec3(c * cos(u_az), sin(u_incl), c * sin(u_az)); fw = -e1; rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0))); up = cross(rt, fw); }
vec2 turn(vec2 q){ float c = cos(u_roll), s = sin(u_roll); return vec2(c * q.x - s * q.y, s * q.x + c * q.y); }
`;
  const SCENE = (q) => HEAD + `#define STEPS ${q.steps}
#define PASSES ${q.pass}
` + COLOR + CAMERA + `
uniform sampler2D u_orbit, u_rows, u_plasma, u_haze; uniform vec4 u_lut; uniform vec2 u_n, u_jit; uniform float u_time, u_act, u_pulse, u_voice, u_seed, u_bias, u_fog;
out vec4 o;
#define SLAB 0.075
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// the clouds of the disk, turning. The inner rings overtake the outer ones; two short phases take turns so that nothing winds up.
vec3 clouds(float lr, float phi, float r, float lod){
  const float P = 17.0; float v = (lr - LR0) / (LR1 - LR0), w0 = 0.115, dw = 1.75 * pow(r, -1.5) - w0, a = phi - w0 * u_time, f = fract(u_time / P), p1 = f - 0.5, p2 = fract(f + 0.5) - 0.5, w1 = 1.0 - 2.0 * abs(p1), w2 = 1.0 - 2.0 * abs(p2);
  vec3 A = textureLod(u_plasma, vec2((a - dw * p1 * P) / TAU, v), lod).rgb, B = textureLod(u_plasma, vec2((a - dw * p2 * P) / TAU + 0.41, v), lod).rgb;
  return clamp(mix(vec3(0.5), (A * w1 + B * w2) / (w1 + w2), 1.0 + 0.85 * min(w1, w2)), 0.0, 1.0);
}
float mass(vec3 n){ return n.r * 0.55 + n.g * 0.60 + n.b * 0.42; }
void main(){
  vec2 pc = turn((gl_FragCoord.xy + u_jit - u_center) * u_scale); vec3 e1, fw, rt, up; camera(e1, fw, rt, up);
  vec3 rd = normalize(fw + rt * pc.x + up * pc.y);
  // a still observer at a finite distance: the tangential part of the direction is stretched by 1/sqrt(1 - Rs/r)
  float vr = dot(rd, e1), fo = sqrt(1.0 - 1.0 / u_dist); vec3 v = vr * e1 + (rd - vr * e1) / fo, M = cross(e1, v) * u_dist; float b = max(length(M), 2e-3), lz = -M.y, pxB = u_scale * u_dist / fo;
  vec3 e2 = cross(M / b, e1); bool cap = b < BC; float ld = log(1.0 + abs(b - BC) / u_lut.w), x = cap ? u_lut.z * (1.0 - ld / log(1.0 + BC / u_lut.w)) : u_lut.z + (1.0 - u_lut.z) * min(ld / log(1.0 + (u_lut.y - BC) / u_lut.w), 1.0);
  x *= u_n.x - 1.0; float last = floor(u_lut.z * (u_n.x - 1.0)); x = cap ? min(x, last) : max(x, last + 1.0); // rows of caught and of free light are never mixed
  int ri = int(x); vec4 row = mix(texelFetch(u_rows, ivec2(ri, 0), 0), texelFetch(u_rows, ivec2(min(ri + 1, int(u_n.x) - 1), 0), 0), x - float(ri));
  float uE = row.x, psE = row.y, s0 = row.z, rowT = (x + 0.5) / u_n.x, cs = (u_n.y - 1.0) / u_n.y, co = 0.5 / u_n.y, end = (cap ? psE : 2.0 * psE) - s0, ib = 1.0 / (b * b);
  float A = e1.y, B = e2.y, C = max(sqrt(A * A + B * B), 1e-4), ph1 = mod(atan(-A, B), PI), w = asin(min(SLAB / C, 1.0)), noise = ign(gl_FragCoord.xy + 5.588238 * u_seed);
  vec3 col = vec3(0.0); float tr = 1.0; vec3 core = heat(0.97);
  for (int i = 0; i < PASSES; i++) {
    float c = ph1 + float(i) * PI; if (max(c - w, 0.01) >= end || tr < 0.02) break;
    // later pictures of the disk crowd the edge of the shadow; they fade there so the edge stays round
    float keep = i == 0 ? 1.0 : smoothstep(BC * 1.004, BC * (i == 1 ? 1.10 : 1.02), b);
    for (int j = 0; j < STEPS; j++) {
      // the samples stand closer together near the middle of the disk, where the matter is
      float a = (float(j) + noise) * 2.0 / float(STEPS) - 1.0, ph = c + w * a * (0.30 + 0.70 * a * a), d = w * (0.30 + 2.10 * a * a) * 2.0 / float(STEPS), sg = s0 + ph; if (ph < 0.01) continue; if (ph > end) break; float sf = sg <= psE ? sg : 2.0 * psE - sg, u = max(uE * textureLod(u_orbit, vec2(sf / psE * cs + co, rowT), 0.0).r, 1e-3), r = 1.0 / u; if (r < RIN * 0.94 || r > ROUT) continue;
      float cp = cos(ph), sp = sin(ph), y = (A * cp + B * sp) / SLAB, u3 = u * u * u, ds = d * sqrt(ib + u3) / (u * u), dl = d * sqrt(max(ib - u * u + u3, 0.0)) / u, lr = log(r); vec3 h = cp * e1 + sp * e2; float phi = atan(-h.z, h.x) + y * 0.055;
      float lod = clamp(log2(max(max(pxB / r * 150.0, dl * 70.0), 1.0)) + float(i) * 0.9 - u_bias, 0.0, 6.0); vec3 n = clouds(lr + y * 0.018, phi, r, lod); vec2 fq = vec2((phi - 0.115 * u_time) / TAU * 3.0 + y * 0.03, (lr - LR0) / (LR1 - LR0) * 4.3 + 0.37 + n.r * 0.05); vec3 f2 = textureLod(u_plasma, fq, min(lod + 1.9, 7.0)).rgb; n.gb = clamp(n.gb + (f2.gb - 0.5) * vec2(0.75, 0.9), 0.0, 1.2);
      float m = mass(n), q = RIN / r, rim = smoothstep(RIN * 0.94, RIN * 1.16, r), far = smoothstep(ROUT * 0.30, ROUT, r), top = (0.16 + 0.84 * n.r * (0.45 + 0.55 * n.g)) * (0.45 + 0.55 * smoothstep(RIN, 9.0, r)), pr = y / top, rho = exp(-pr * pr * 1.7) * max(0.03 + m * m * m * 1.15 - far * 0.70, 0.0) * rim * (1.0 - far * far); if (rho < 0.002) continue;
      float g = sqrt(max(1.0 - 1.5 * u, 0.01)) / max(1.0 - sqrt(0.5 * u3) * lz, 0.2), T = 2.0503 * pow(q, 0.75) * pow(max(1.0 - sqrt(min(q, 1.0)), 0.0), 0.25), g3 = g * g * g, tau = rho * ds * u * 19.0 * keep;
      // own light: hot inside, fading out; the bright threads are hotter
      float t = pow(T, 1.7) * (0.34 + 0.62 * g) * (0.66 + 0.42 * n.g); vec3 e = heat(t) * pow(T, 3.0) * (0.10 + 2.6 * n.g * n.g * n.g + 2.2 * n.b * n.b * n.b * n.g) * 3.6 * (1.0 + 0.55 * u_act * n.b + 1.5 * u_pulse * T);
      // light from the inner edge, dimmed by the matter it has to cross: the relief of the clouds
      float mi = mass(textureLod(u_plasma, vec2((phi - 0.115 * u_time) / TAU + 0.004, (lr - 0.085 - LR0) / (LR1 - LR0)), lod + 1.3).rgb), sh = exp(-4.2 * max(mi - 0.40, 0.0) * exp(-pr * pr * 0.8)); vec3 sc = mix(core, heat(0.60), 0.45 * far + 0.25) * q * sqrt(q) * sh * (0.35 + 0.65 * abs(y)) * (0.35 + 0.9 * n.g) * 0.40;
      vec3 S = (e + sc * (1.0 + 0.35 * u_voice + 0.9 * u_pulse)) * g3; float k = 1.0 - exp(-tau); col += tr * k * S; tr *= 1.0 - k;
    }
  }
  // all further pictures lie closer together than a pixel at the edge of the shadow: one thread of light for them
  float wr = max(pxB * 0.85, 0.011), xr = (b - BC - wr * 0.7) / wr, gr = 0.81240384 / max(1.0 - 0.105 * lz, 0.3); col += tr * heat(min(0.64 + 0.30 * gr, 1.05)) * exp(-xr * xr) * min(1.0, 0.045 / wr + 0.22) * min(gr * gr * gr, 2.4) * 1.9 * (1.0 + 0.6 * u_voice + 1.4 * u_pulse + 0.4 * u_act);
  // behind: no stars, only thin matter far away, bent around the hole
  float free = cap ? 0.0 : smoothstep(0.4, 3.0, (b - BC) / pxB);
  if (free > 0.0 && tr > 0.02) {
    vec3 dir = cos(end) * e1 + sin(end) * e2; float sq = clamp(log2(1.0 + 14.0 / max(b - BC, 0.02)), 0.0, 5.0); vec2 uv = vec2(atan(dir.z, dir.x) / TAU + 0.5, asin(clamp(dir.y, -1.0, 1.0)) / PI + 0.5);
    float a = dot(textureLod(u_haze, uv, 1.2 + sq * 0.8).rgb, vec3(0.34, 0.33, 0.33)), f = dot(textureLod(u_haze, uv * vec2(1.0, 0.9) + vec2(u_time * 0.00035, 0.06), 3.4).rgb, vec3(0.34, 0.33, 0.33)); a = max(a - 0.105, 0.0); f = max(f - 0.10, 0.0);
    col += tr * free * mix(vec3(1.0, 0.60, 0.36), vec3(0.94, 0.97, 1.0), u_mono) * (a * a * 1.5 + a * 0.10 + f * 0.07) * u_fog * smoothstep(BC * 1.2, BC * 3.6, b) * (0.35 + 1.1 / (1.0 + b * b * 0.010));
  }
  o = vec4(min(col, vec3(40.0)), 1.0 - tr * (1.0 - smoothstep(-1.0, 1.0, (b - BC) / pxB)));
}`;
  // steadied over time: the samples move a little every frame; what the neighbours do not explain is thrown away
  const STEADY = HEAD + `
uniform sampler2D u_new, u_old; uniform float u_keep, u_soft; out vec4 o;
vec3 pack(vec3 c){ return c / (1.0 + max(c.r, max(c.g, c.b))); } vec3 open(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.02); }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), e = textureSize(u_new, 0) - 1; vec4 c = texelFetch(u_new, p, 0); vec3 m = pack(c.rgb), s = m, q = m * m; float al = c.a;
  for (int i = 0; i < 8; i++) { ivec2 d = ivec2(i < 3 ? i - 1 : i < 5 ? (i - 3) * 2 - 1 : i - 6, i < 3 ? -1 : i < 5 ? 0 : 1); vec3 t = pack(texelFetch(u_new, clamp(p + d, ivec2(0), e), 0).rgb); s += t; q += t * t; }
  s /= 9.0; vec3 dv = sqrt(max(q / 9.0 - s * s, 0.0)) * 1.5 + 0.002; vec4 h = texelFetch(u_old, p, 0); vec3 k = clamp(pack(h.rgb), s - dv, s + dv); o = vec4(open(mix(mix(m, s, u_soft), k, u_keep)), mix(al, h.a, u_keep));
}`;
  const DOWN = HEAD + `
uniform sampler2D u_src; uniform vec2 u_px; uniform float u_first; out vec4 o;
void main(){ vec2 q = gl_FragCoord.xy * 2.0 * u_px; vec3 c = textureLod(u_src, q, 0.0).rgb * 4.0; for (int i = 0; i < 4; i++) c += textureLod(u_src, q + u_px * vec2(i < 2 ? -1.0 : 1.0, (i & 1) == 0 ? -1.0 : 1.0), 0.0).rgb; c *= 0.125; if (u_first > 0.5) c = min(c, vec3(9.0)); o = vec4(c, 1.0); }`;
  const RAISE = HEAD + `
uniform sampler2D u_src; uniform vec2 u_px, u_out; uniform float u_gain; out vec4 o;
void main(){ vec2 q = gl_FragCoord.xy / u_out; vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 d = vec2(i < 2 ? -1.0 : 1.0, (i & 1) == 0 ? -1.0 : 1.0) * u_px; c += textureLod(u_src, q + d, 0.0).rgb * 2.0 + textureLod(u_src, q + vec2(d.x, 0.0) * (d.y > 0.0 ? 2.0 : 0.0) + vec2(0.0, d.y) * (d.y > 0.0 ? 0.0 : 2.0), 0.0).rgb; } o = vec4(c / 12.0 * u_gain, 1.0); }`;
  const FILM = HEAD + `
uniform sampler2D u_scene, u_bloom; uniform vec2 u_size, u_spx, u_center; uniform float u_mono, u_energy, u_alpha, u_grain, u_act, u_bl; out vec4 o;
// AgX, the short polynomial form; its low contrast is taken back by a power, so black stays black and white rolls off
vec3 agx(vec3 c){
  c = mat3(0.842479, 0.0423283, 0.0423756, 0.0784336, 0.878469, 0.0784336, 0.0792237, 0.0791661, 0.879142) * max(c, vec3(1e-7)); c = clamp((log2(c) + 12.47393) / 16.5, 0.0, 1.0); vec3 x2 = c * c, x4 = x2 * x2;
  c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
  return mat3(1.19688, -0.0528969, -0.0529716, -0.0980209, 1.1519, -0.0980435, -0.0990297, -0.0989612, 1.15107) * c;
}
vec4 smoothTap(vec2 q){ // Catmull-Rom in five taps: the smaller scene is drawn larger without going soft
  vec2 s = 1.0 / u_spx, x = q * s, t = floor(x - 0.5) + 0.5, f = x - t, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2, a = (t - 1.0) * u_spx, b = (t + w2 / w12) * u_spx, c = (t + 2.0) * u_spx;
  vec4 r = textureLod(u_scene, b, 0.0) * w12.x * w12.y + textureLod(u_scene, vec2(a.x, b.y), 0.0) * w0.x * w12.y + textureLod(u_scene, vec2(c.x, b.y), 0.0) * w3.x * w12.y + textureLod(u_scene, vec2(b.x, a.y), 0.0) * w12.x * w0.y + textureLod(u_scene, vec2(b.x, c.y), 0.0) * w12.x * w3.y;
  return max(r / (w12.x * w12.y + w0.x * w12.y + w3.x * w12.y + w12.x * w0.y + w12.x * w3.y), vec4(0.0));
}
void main(){
  vec2 q = gl_FragCoord.xy / u_size; vec4 s = smoothTap(q); vec3 c = s.rgb + textureLod(u_bloom, q, 0.0).rgb * mix(0.16, 1.0, s.a) * u_bl * (1.0 + 0.5 * u_act);
  c *= u_energy; c = agx(c * 1.25); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(l + (c - l) * mix(1.32, 1.0, u_mono), 0.0); c = pow(c, vec3(mix(1.42, 1.50, u_mono))); c = max(c - 0.0035, 0.0) * 1.0035;
  vec2 v = (gl_FragCoord.xy - u_center) / max(u_size.x, u_size.y); c *= 1.0 - 0.42 * smoothstep(0.30, 1.05, length(v)); float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy + u_grain * 61.7, vec2(0.06711056, 0.00583715)))) - 0.5;
  c += n * (0.004 + 0.016 * l * (1.0 - l)); o = vec4(clamp(c, 0.0, 1.0) * u_alpha, 1.0);
}`;
  // dust that winds down to the disk. Near the camera it is large, soft and faint; far away a fine streak.
  const DUST_V = HEAD + COLOR + CAMERA + `
in vec3 a_at; in vec2 a_meta; uniform vec2 u_size; uniform float u_time, u_act, u_shadow, u_dpr; out vec3 col; out vec2 dir, sz; out float ps, soft; vec3 e1, fw, rt, up;
vec3 world(float k){ float r0 = 6.0 + a_at.x * 26.0, r = mix(r0, RIN * 1.04, pow(k, 1.7)), w = a_at.y * TAU + 4.4 * log(max(r0, RIN) / r) + k * 1.3; return vec3(r * cos(w), (a_at.z * 2.0 - 1.0) * r * 0.62 * (1.0 - k * 0.9), -r * sin(w)); }
vec2 onto(vec3 p, out float z){
  vec3 q = p - e1 * u_dist; z = dot(q, fw); vec2 s = vec2(dot(q, rt), dot(q, up)) / max(z, 0.05); float far = z - u_dist;
  if (far > 0.0) { float te = 2.0 * far / (u_dist * z), be = length(s); s *= 0.5 * (be + sqrt(be * be + 4.0 * te)) / max(be, 1e-4); }
  float c = cos(u_roll), n = sin(u_roll); s /= u_scale; return vec2(c * s.x + n * s.y, -n * s.x + c * s.y);
}
void main(){
  camera(e1, fw, rt, up); float seed = a_meta.x, T = 34.0 + 38.0 * fract(seed * 5.7), k = fract(seed * 7.13 + u_time / T), z, z0; vec3 p = world(k); vec2 s = onto(p, z), s0 = onto(world(max(k - 0.32 / T, 0.0)), z0), d = s - s0; float l = length(d), r = length(p), near = clamp((u_dist * 0.62 - z) / (u_dist * 0.5), 0.0, 1.0);
  float thick = clamp(a_meta.y * 0.030 / max(z, 0.1) / u_scale, 0.75, 2.2) * u_dpr * (1.0 + near * near * 3.0), len = mix(clamp(l * 1.8, thick, 38.0 * u_dpr), thick, smoothstep(0.0, 0.25, near)); soft = near; dir = l > 1e-3 ? d / l : vec2(1.0, 0.0); sz = vec2(len, thick); ps = len + thick * 2.0 + 2.0; gl_PointSize = ps;
  gl_Position = vec4((s + u_center) / u_size * 2.0 - 1.0, 0.0, 1.0); float a = smoothstep(0.0, 0.14, k) * smoothstep(1.0, 0.86, k) * smoothstep(0.8, 3.0, z); a *= z > u_dist ? smoothstep(1.02, 1.25, length(s) / u_shadow) : 1.0;
  float hot = clamp(1.2 - log(r / RIN) / 1.8, 0.0, 1.0); col = heat(0.50 + 0.45 * hot) * a * (0.030 + 0.50 * hot * hot) * (0.35 + 0.65 * fract(seed * 13.1)) * (1.0 + 0.9 * u_act) * (1.0 - 0.80 * near); if (a < 0.002) gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
}`;
  const DUST_F = HEAD + `
in vec3 col; in vec2 dir, sz; in float ps, soft; uniform float u_alpha; out vec4 o;
void main(){ vec2 d = (gl_PointCoord - 0.5) * vec2(1.0, -1.0) * ps; float x = dot(d, dir), y = dot(d, vec2(-dir.y, dir.x)), h = sz.x * 0.5, k = exp(-y * y / (sz.y * sz.y * 0.35)) * smoothstep(h, h * 0.2, abs(x)) * (0.55 + 0.45 * smoothstep(-h, h, x)); if (k < 0.004) discard;
  o = vec4(pow(min(col * k * clamp(sz.y * 2.2 / sz.x, 0.25, 1.0) * 1.7, vec3(1.0)), vec3(1.0 / 2.2)) * u_alpha * 0.75, 0.0); }`;

  // ---- the table of light paths ----------------------------------------------------------------------------------------------
  const BC = 1.5 * Math.sqrt(3), GX = [0.0950125098376374, 0.2816035507792589, 0.4580167776572274, 0.6178762444026438, 0.755404408355003, 0.8656312023878318, 0.9445750230732326, 0.9894009349916499], GW = [0.1894506104550685, 0.1826034150449236, 0.1691565193950025, 0.1495959888165767, 0.1246289712555339, 0.0951585116824928, 0.0622535239386479, 0.0271524594117541];
  function table(buf) {
    const v = new DataView(buf); if (v.getUint32(0, false) !== 0x4546474c || v.getInt32(4, true) !== 2) throw new Error('geodesic table');
    const nb = v.getInt32(8, true), nc = v.getInt32(12, true), f = (o) => v.getFloat32(o, true), t = { nb, nc, bmax: f(20), xc: f(24), d0: f(28), uE: new Float32Array(nb), ps: new Float32Array(nb), b: new Float32Array(nb) }; let o = 32;
    for (let i = 0; i < nb; i++) { t.uE[i] = f(o + i * 4); t.ps[i] = f(o + (nb + i) * 4); const x = i / (nb - 1); t.b[i] = i === 0 ? 1e-3 : x < t.xc ? BC - t.d0 * (Math.pow(1 + BC / t.d0, (t.xc - x) / t.xc) - 1) : BC + t.d0 * (Math.pow(1 + (t.bmax - BC) / t.d0, (x - t.xc) / (1 - t.xc)) - 1); }
    o += nb * 8; t.half = new Uint16Array(buf.slice(o, o + nb * nc * 2)); return t;
  }
  /** the angle light sweeps from far away to the camera at distance D, for every row; Gauss-Legendre, 16 points */
  function place(t, D, out) {
    for (let i = 0; i < t.nb; i++) {
      const b = t.b[i], uE = t.uE[i], cap = b < BC, u0 = Math.min(1 / D, uE), ib = 1 / (b * b), f = cap ? (u) => 1 / Math.sqrt(ib - u * u + u * u * u) : (s) => { const u = uE * (1 - s * s); return 2 * Math.sqrt(uE) / Math.sqrt(Math.max(uE * (1 - uE) - u * u - (uE - 1) * u, 1e-12)); };
      const lo = cap ? 0 : Math.sqrt(Math.max(0, 1 - u0 / uE)), hi = cap ? u0 : 1, c = (hi + lo) / 2, h = (hi - lo) / 2; let s = 0; for (let k = 0; k < 8; k++) s += GW[k] * (f(c + h * GX[k]) + f(c - h * GX[k]));
      out[i * 4] = uE; out[i * 4 + 1] = t.ps[i]; out[i * 4 + 2] = s * h;
    }
  }

  // ---- baked files, read once and shared -------------------------------------------------------------------------------------
  const got = {}, keep = (k, f) => (got[k] = got[k] || f().catch((e) => { delete got[k]; throw e; }));
  const bytes = (f) => keep(f, async () => { const r = await fetch(DIR + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r.arrayBuffer(); });
  const picture = (f, w) => keep(f + w, async () => { const b = new Blob([await bytes(f)], { type: 'image/webp' }), o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' }; return createImageBitmap(b, w ? Object.assign({ resizeWidth: w, resizeHeight: w / 4, resizeQuality: 'high' }, o) : o); });

  function program(gl, vs, fs, at) {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); gl.deleteShader(h); }
    (at || ['p']).forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('Efai scene: ' + (gl.getAttachedShaders(p).map((h) => gl.getShaderInfoLog(h)).join(' ') || gl.getProgramInfoLog(p))); const u = {}; return { p, u: (n) => (n in u ? u[n] : (u[n] = gl.getUniformLocation(p, n))) };
  }
  /** where the camera is: cx, cy (the hole on the canvas, share from the left / top), r (radius of the shadow, share of the
   *  smaller side), incl and roll in degrees, dist in Rs, drift 0..1 (how much it wanders by itself) */
  const VIEW = { cx: 0.5, cy: 0.25, r: 0.14, incl: 8, roll: -12, dist: 24, drift: 1, fog: 1 };
  const SLOT = ['u_orbit', 'u_rows', 'u_plasma', 'u_haze'], MOVES = ['cx', 'cy', 'r', 'incl', 'roll', 'dist', 'fog'], RAD = Math.PI / 180;
  class EfaiScene {
    constructor(canvas, view, level, theme) {
      this.canvas = canvas; this.view = Object.assign({}, VIEW, view); this.now = Object.assign({}, this.view); this.vel = {}; this.level = LEVEL[level] ? level : 'high'; this.q = Object.assign({}, LEVEL[this.level]); this.fps = this.q.fps;
      this.energy = 1; this.want = 1; this.alpha = 1; this.act = 0; this.wantAct = 0; this.pulse = 0; this.voice = 0; this.t = 40; this.clock = 0; this.az = 0.6; this.look = { x: 0, y: 0, vx: 0, vy: 0, held: false }; this.lean = { x: 0, y: 0 }; this.mono = this.wantMono = theme === 'cinema' ? 0 : 1;
      this.raf = 0; this.last = 0; this.frames = 0; this.n = 0; this.lost = false; this.img = null; this.cost = 0;
      const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }); if (!gl) throw new Error('no WebGL2');
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.stop(); }); canvas.addEventListener('webglcontextrestored', () => { if (this.gone) return; this.lost = false; this._init(); this.resize(true); this.draw(); if (this.onrestore) this.onrestore(); });
      this._init();
      /** true once the files are in and the first picture is drawn; false when they could not be read */
      this.ready = Promise.all([bytes('geodesic.bin'), picture('plasma.webp', this.q.plasma), picture('sky.webp', 0), bytes('matter.bin')]).then((r) => { if (this.gone) return false; this.img = [table(r[0]), r[1], r[2], r[3]]; if (!this.lost) { this._textures(); this.resize(true); this.draw(); } return true; }).catch((e) => { console.info('Efai scene: ' + e.message); this.failed = true; return false; });
    }
    _init() {
      const gl = this.gl; if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no float targets');
      this.scene = program(gl, VERT, SCENE(this.q)); this.steady = program(gl, VERT, STEADY); this.film = program(gl, VERT, FILM); this.down = program(gl, VERT, DOWN); this.raise = program(gl, VERT, RAISE);
      const b = gl.createBuffer(); this.tri = gl.createVertexArray(); gl.bindVertexArray(this.tri); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.buf = null; this.tex = null; this.w = this.h = 0; this.placed = 0; if (this.img) this._textures();
    }
    _textures() {
      const gl = this.gl, [t, plasma, haze, dust] = this.img, make = (min, mag, s, w, f) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, mag], [gl.TEXTURE_WRAP_S, s], [gl.TEXTURE_WRAP_T, w]]) gl.texParameteri(gl.TEXTURE_2D, k, v); f(); return x; };
      gl.activeTexture(gl.TEXTURE0); const C = gl.CLAMP_TO_EDGE, img = (im) => () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); };
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 2); this.rowData = new Float32Array(t.nb * 4);
      this.tex = [make(gl.LINEAR, gl.LINEAR, C, C, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, t.nc, t.nb, 0, gl.RED, gl.HALF_FLOAT, t.half)), make(gl.NEAREST, gl.NEAREST, C, C, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, t.nb, 1, 0, gl.RGBA, gl.FLOAT, null)), make(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT, gl.MIRRORED_REPEAT, img(plasma)), make(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT, C, img(haze))]; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); this.placed = 0;
      this.dust = program(gl, DUST_V, DUST_F, ['a_at', 'a_meta']); const b = gl.createBuffer(); this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, dust, gl.STATIC_DRAW); this.nDust = Math.floor(dust.byteLength / 10); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, 10, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.UNSIGNED_SHORT, true, 10, 6); gl.bindVertexArray(this.tri);
    }
    _target(w, h, near) { const gl = this.gl, t = gl.createTexture(), f = gl.createFramebuffer(), m = near ? gl.NEAREST : gl.LINEAR; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, m], [gl.TEXTURE_MAG_FILTER, m], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; }
    _free() { const gl = this.gl; if (this.buf) for (const b of [this.buf.raw, ...this.buf.hist, ...this.buf.bloom]) { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.f); } this.buf = null; }
    resize(force) {
      const c = this.canvas, w = Math.max(16, c.width), h = Math.max(16, c.height); if (this.lost || !this.tex || (!force && w === this.w && h === this.h)) return; this.w = w; this.h = h; this._free();
      const s = Math.min(this.q.scale, Math.sqrt(this.q.mp * 1e6 / (w * h))), sw = Math.max(8, Math.round(w * s)), sh = Math.max(8, Math.round(h * s)), bloom = []; for (let i = 0, a = sw, b = sh; i < this.q.bloom && Math.min(a, b) > 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); bloom.push(this._target(a, b)); }
      this.buf = { raw: this._target(sw, sh, true), hist: [this._target(sw, sh), this._target(sw, sh)], bloom }; this.fresh = true;
    }
    /** a change of level while it runs */
    setLevel(l) { if (!LEVEL[l] || l === this.level) return; const was = this.q; this.level = l; this.q = Object.assign({}, LEVEL[l]); this.fps = this.q.fps; if (this.lost || !this.tex) return; const gl = this.gl; if (was.steps !== this.q.steps || was.pass !== this.q.pass) { gl.deleteProgram(this.scene.p); this.scene = program(gl, VERT, SCENE(this.q)); } this.resize(true); }
    /** 'mono' or 'cinema'; now: without the blend */
    setTheme(n, now) { this.wantMono = n === 'cinema' ? 0 : 1; if (now) this.mono = this.wantMono; }
    /** the camera goes to another place; now: at once */
    go(view, now) { Object.assign(this.view, view); if (now) { Object.assign(this.now, this.view); this.vel = {}; this.fresh = true; } }
    /** the finger turns the camera around the hole; dx, dy in shares of the screen */
    drag(dx, dy) { const k = this.look; k.x += dx * 2.4; k.y = Math.max(-0.16, Math.min(0.62, k.y + dy * 1.3)); k.vx = dx * 2.4; k.held = true; }
    drop() { this.look.held = false; }
    _pose() {
      const n = this.now, t = this.clock, d = n.drift === undefined ? 1 : this.view.drift, s = (a, p) => Math.sin(t * a + p);
      return { cx: n.cx + this.lean.x * 0.012, cy: n.cy + this.lean.y * 0.008, r: n.r * (1 + d * 0.030 * s(0.113, 0.4) + 0.05 * this.act), dist: Math.max(6, n.dist * (1 + d * 0.045 * s(0.071, 1.9)) * (1 - 0.10 * this.act)), incl: Math.max(2.2, n.incl + d * 1.9 * s(0.083, 0) + this.look.y * 60 + this.lean.y * 1.4), roll: n.roll + d * 1.6 * s(0.059, 2.2) + this.lean.x * 1.6, az: this.az + this.look.x + this.lean.x * 0.05 };
    }
    _cam(U, P, w, h) { const gl = this.gl; gl.uniform2f(U('u_center'), P.cx * w, (1 - P.cy) * h); gl.uniform1f(U('u_scale'), this.shadow / (P.r * Math.min(w, h))); gl.uniform1f(U('u_dist'), P.dist); gl.uniform1f(U('u_incl'), Math.min(80, P.incl) * RAD); gl.uniform1f(U('u_roll'), P.roll * RAD); gl.uniform1f(U('u_az'), P.az); }
    _use(p, target, w, h) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, w, h); gl.useProgram(p.p); return p.u; }
    _tex(U, name, i, t) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(U(name), i); }
    draw() {
      const gl = this.gl, B = this.buf; if (this.lost || !B) return; const P = this.pose = this._pose(), t = this.img[0], a = B.raw, tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); gl.bindVertexArray(this.tri);
      const sn = Math.min(0.95, BC / P.dist * Math.sqrt(1 - 1 / P.dist)); this.shadow = sn / Math.sqrt(1 - sn * sn);
      if (Math.abs(P.dist - this.placed) > 1e-4) { this.placed = P.dist; place(t, P.dist, this.rowData); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex[1]); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, t.nb, 1, gl.RGBA, gl.FLOAT, this.rowData); }
      // 1. the scene, every frame from a slightly different place inside the pixel
      const n = this.n++, hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }; let U = this._use(this.scene, a.f, a.w, a.h); SLOT.forEach((s, i) => this._tex(U, s, i, this.tex[i])); this._cam(U, P, a.w, a.h);
      gl.uniform4f(U('u_lut'), BC, t.bmax, t.xc, t.d0); gl.uniform2f(U('u_n'), t.nb, t.nc); gl.uniform2f(U('u_jit'), hal(n % 8 + 1, 2) - 0.5, hal(n % 8 + 1, 3) - 0.5); gl.uniform1f(U('u_seed'), n % 64); gl.uniform1f(U('u_bias'), Math.log2(2048 / this.q.plasma)); gl.uniform1f(U('u_time'), this.t); gl.uniform1f(U('u_act'), this.act); gl.uniform1f(U('u_pulse'), this.pulse * this.pulse); gl.uniform1f(U('u_voice'), this.voice); gl.uniform1f(U('u_mono'), this.mono); gl.uniform1f(U('u_fog'), this.now.fog); tri();
      // 2. steadied
      const old = B.hist[n & 1], cur = B.hist[(n + 1) & 1]; U = this._use(this.steady, cur.f, cur.w, cur.h); this._tex(U, 'u_new', 0, a.t); this._tex(U, 'u_old', 1, old.t); gl.uniform1f(U('u_keep'), this.fresh ? 0 : 0.86); gl.uniform1f(U('u_soft'), this.q.soft); this.fresh = false; tri();
      // 3. bloom: down, then up, every level adding its own width
      let src = cur; U = this._use(this.down, null, 1, 1); B.bloom.forEach((b, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); this._tex(U, 'u_src', 0, src.t); gl.uniform2f(U('u_px'), 1 / src.w, 1 / src.h); gl.uniform1f(U('u_first'), i ? 0 : 1); tri(); src = b; });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); U = this._use(this.raise, null, 1, 1); for (let i = B.bloom.length - 1; i > 0; i--) { const f = B.bloom[i], b = B.bloom[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); this._tex(U, 'u_src', 0, f.t); gl.uniform2f(U('u_px'), 0.5 / f.w, 0.5 / f.h); gl.uniform2f(U('u_out'), b.w, b.h); gl.uniform1f(U('u_gain'), 0.86); tri(); } gl.disable(gl.BLEND);
      // 4. the picture
      const w = this.w, h = this.h; U = this._use(this.film, null, w, h); this._tex(U, 'u_scene', 0, cur.t); this._tex(U, 'u_bloom', 1, B.bloom[0].t); gl.uniform2f(U('u_size'), w, h); gl.uniform2f(U('u_spx'), 1 / cur.w, 1 / cur.h); gl.uniform2f(U('u_center'), P.cx * w, (1 - P.cy) * h); gl.uniform1f(U('u_mono'), this.mono); gl.uniform1f(U('u_energy'), this.energy); gl.uniform1f(U('u_alpha'), this.alpha); gl.uniform1f(U('u_grain'), n % 16); gl.uniform1f(U('u_act'), this.act); gl.uniform1f(U('u_bl'), 0.032); tri();
      // 5. dust
      const D = this.dust.u, N = Math.min(this.q.points, this.nDust); if (N) { gl.useProgram(this.dust.p); gl.bindVertexArray(this.vao); this._cam(D, P, w, h); gl.uniform2f(D('u_size'), w, h); gl.uniform1f(D('u_time'), this.t); gl.uniform1f(D('u_act'), this.act); gl.uniform1f(D('u_mono'), this.mono); gl.uniform1f(D('u_alpha'), this.alpha); gl.uniform1f(D('u_shadow'), P.r * Math.min(w, h)); gl.uniform1f(D('u_dpr'), Math.max(1, h / 900)); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); gl.drawArrays(gl.POINTS, 0, N); gl.disable(gl.BLEND); gl.bindVertexArray(this.tri); } this.frames++;
    }
    /** a still picture of full quality: the same moment drawn n times */
    still(n) { this.act = this.wantAct; this.mono = this.wantMono; Object.assign(this.now, this.view); this.fresh = true; for (let i = 0; i < (n || 14); i++) this.draw(); }
    /** one flash of the thread of light and the inner disk: an answer begins or is complete */
    flash(k) { this.pulse = Math.max(this.pulse, k === undefined ? 1 : k); }
    _step(dt) {
      const ease = (r) => 1 - Math.exp(-dt * r); this.energy += (this.want - this.energy) * ease(2.2); this.act += (this.wantAct - this.act) * ease(this.wantAct > this.act ? 1.9 : 1.3); this.pulse *= Math.exp(-dt * 1.5); if (this.pulse < 0.004) this.pulse = 0; this.mono += (this.wantMono - this.mono) * ease(3.2); if (Math.abs(this.mono - this.wantMono) < 0.002) this.mono = this.wantMono;
      this.clock += dt; this.t += dt * (1 + 1.5 * this.act); this.az += dt * 0.010 * (this.view.drift || 0); const k = this.look; if (!k.held) { k.x += k.vx * dt * 60; k.vx *= Math.exp(-dt * 3.2); k.y *= Math.exp(-dt * 0.35); }
      // the camera has mass: a damped spring to where it should be
      for (const m of MOVES) { const w = 2.1, v = this.vel[m] || 0, x = this.now[m] - this.view[m], a = -w * w * x - 2 * w * v; this.vel[m] = v + a * dt; this.now[m] += this.vel[m] * dt; }
    }
    start() {
      if (this.raf || this.lost || this.failed) return; this.last = 0; let prev = 0, n = 0, t0 = 0;
      const tick = (now) => { this.raf = requestAnimationFrame(tick); if (!n++) t0 = now; else if (n > 70) { const gap = (now - t0) / 70; n = 0; if (gap > 27 && this.onslow) { this.onslow(gap); if (!this.raf) return; } } if (now - prev < 1000 / (this.look.held ? 60 : this.fps) - 4) return; const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0; prev = this.last = now; this._step(dt); this.draw(); };
      this.raf = requestAnimationFrame(tick);
    }
    stop() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
    get running() { return !!this.raf; }
    destroy() { this.gone = true; this.stop(); const x = this.gl.getExtension('WEBGL_lose_context'); if (x && !this.lost) x.loseContext(); this.lost = true; }
  }
  EfaiScene.LEVEL = LEVEL; EfaiScene.ORDER = ORDER; L.EfaiScene = EfaiScene;
})();
