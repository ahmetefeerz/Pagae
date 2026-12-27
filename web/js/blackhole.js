/* Pagae 3.1 - Efai's black hole: the same one as on efeerzurum.com.tr. The plasma, the sky and the falling matter are baked from
 * one Blender scene (efeerzurum-site/blender/gargantua.blend, see tools/efai/export.py and assets/efai/source.json); the camera,
 * the size of the disk, its turning and its colours follow the site's shader. The light paths are physics (Schwarzschild, Rs = 1).
 *
 * Bending light is expensive, but the camera stands still: so every pixel's path is followed ONCE, when the size is known, and
 * stored (where the ray meets the disk the first and the second time, how fast that matter moves, which stars it ends at, the
 * photon ring). The soft glow around the disk is baked then too. A frame only looks the turning plasma up at those places.
 *
 * Two levels: 'premium' for the Efai tab (sharp plasma, glow, falling matter, a slow breath of the camera) and 'light' for a page
 * of an open book (small textures, no matter, a lower pace). Both show the same hole; 'middle' is the tab on a modest phone and
 * 'still' makes the pictures of the sample book. A phone that cannot keep the pace says so through onslow. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), DIR = 'assets/efai/';
  const LEVEL = { premium: { plasma: 2048, points: 700, glow: 1, breath: 1, fps: 30 }, middle: { plasma: 1024, points: 300, glow: 1, breath: 1, fps: 30 }, light: { plasma: 512, points: 0, glow: 1, breath: 0, fps: 24 }, still: { plasma: 2048, points: 0, glow: 1, breath: 0, fps: 0 } };
  const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
  const COMMON = `#version 300 es
precision highp float; precision highp int;
#define RIN 3.0
#define ROUT 18.0
#define LR0 0.9932518
#define LR1 2.9101743
#define BC 2.5980762
#define PI 3.14159265
#define TAU 6.28318531
`;
  // t: 0 the cold outer edge ... 1 the hottest inner part (linear colour, the ramp of the Blender scene)
  const COLOR = `
uniform float u_warm;
vec3 stops(float t, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e){ vec3 o = mix(a, b, smoothstep(0.0, 0.26, t)); o = mix(o, c, smoothstep(0.26, 0.55, t)); o = mix(o, d, smoothstep(0.55, 0.80, t)); return mix(o, e, smoothstep(0.80, 1.0, t)); }
vec3 heat(float t){
  vec3 c = stops(t, vec3(0.003, 0.010, 0.045), vec3(0.012, 0.055, 0.34), vec3(0.085, 0.31, 0.95), vec3(0.52, 0.77, 1.0), vec3(1.0, 0.99, 0.97));
  return u_warm < 0.01 ? c : mix(c, stops(t, vec3(0.030, 0.004, 0.002), vec3(0.24, 0.022, 0.006), vec3(0.86, 0.20, 0.030), vec3(1.0, 0.62, 0.24), vec3(1.0, 0.97, 0.90)), u_warm);
}
vec3 tone(vec3 c){ // ACES, partly in a form that keeps the hue: bright plasma stays blue-white instead of washing out
  vec3 a = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); float m = max(max(c.r, c.g), max(c.b, 1e-4));
  return pow(clamp(mix(a, c * ((m * (2.51 * m + 0.03)) / (m * (2.43 * m + 0.59) + 0.14)) / m, 0.30), 0.0, 1.0), vec3(1.0 / 2.2));
}
`;
  const CAMERA = `
uniform vec2 u_center; uniform float u_scale, u_dist, u_incl, u_roll;
void camera(out vec3 e1, out vec3 fw, out vec3 rt, out vec3 up){ e1 = vec3(cos(u_incl), sin(u_incl), 0.0); fw = -e1; rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0))); up = cross(rt, fw); }
`;
  const TRACE = COMMON + CAMERA + `
uniform sampler2D u_nebula; uniform float u_stars;
layout(location=0) out vec4 h1; layout(location=1) out vec4 h2; layout(location=2) out vec4 sky; layout(location=3) out vec4 ring;
vec3 hash3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
vec3 stars(vec3 d, float fw, float scale, float dens, float size){
  vec3 a = abs(d); vec2 uv; float face;
  if (a.x > a.y && a.x > a.z) { uv = d.yz / a.x; face = d.x > 0.0 ? 1.0 : 2.0; } else if (a.y > a.z) { uv = d.xz / a.y; face = d.y > 0.0 ? 3.0 : 4.0; } else { uv = d.xy / a.z; face = d.z > 0.0 ? 5.0 : 6.0; }
  vec2 p = uv * scale, cell = floor(p); vec3 h = hash3(vec3(cell, face * 17.0 + scale)); if (h.x > dens) return vec3(0.0);
  float r0 = max(size, fw * scale * 0.9), s = smoothstep(r0, 0.0, length(p - cell - 0.25 - 0.5 * h.yz)), m = fract(h.y * 57.3); m *= m * m;
  return mix(vec3(1.0, 0.86, 0.72), vec3(0.72, 0.84, 1.0), smoothstep(0.1, 0.6, h.z)) * s * (0.10 + 2.6 * m) * min(1.0, pow(size / r0, 1.4));
}
vec4 hit(vec3 h, float lz){ float r = length(h.xz); return vec4(r, h.x / r, -h.z / r, sqrt(max(1.0 - 1.5 / r, 0.01)) / max(1.0 - sqrt(0.5 / (r * r * r)) * lz, 0.2)); }
void main(){
  vec2 pc = (gl_FragCoord.xy - u_center) * u_scale; float cr = cos(u_roll), sr = sin(u_roll); pc = vec2(cr * pc.x - sr * pc.y, sr * pc.x + cr * pc.y);
  vec3 e1, fw, rt, up; camera(e1, fw, rt, up); vec3 cam = u_dist * e1, rd = normalize(fw + rt * pc.x + up * pc.y);
  // a static observer at a finite distance: the tangential part of the direction is stretched by 1/sqrt(1 - Rs/r)
  float vr = dot(rd, e1); vec3 v = vr * e1 + (rd - vr * e1) / sqrt(1.0 - 1.0 / u_dist), M = cross(cam, v); float hh = dot(M, M), b = sqrt(hh), pxB = max(length(vec2(dFdx(b), dFdy(b))), 1e-5), lz = -M.y;
  vec3 p = cam; vec4 a = vec4(0.0), c = vec4(0.0); int n = 0; bool fell = false;
  { float R = 21.0, va = dot(v, v), b0 = dot(p, v), q = b0 * b0 - va * (dot(p, p) - R * R); if (q > 0.0 && b0 < 0.0) p += v * ((-b0 - sqrt(q)) / va); else if (q <= 0.0) p += v * (-b0 / va); }
  float r2 = dot(p, p); vec3 g = -1.5 * hh * p / (r2 * r2 * sqrt(r2));
  for (int i = 0; i < 460; i++) {
    float r = length(p); if (r < 1.0 || (r < 2.7 && b < BC && dot(p, v) < 0.0)) { fell = true; break; }
    float dt = clamp(0.030 * r, 0.02, 0.6); vec3 vh = v + g * (0.5 * dt), q = p + vh * dt; float q2 = dot(q, q); vec3 gn = -1.5 * hh * q / (q2 * q2 * sqrt(q2)), w = vh + gn * (0.5 * dt);
    if (p.y * q.y < 0.0) { vec3 h = mix(p, q, p.y / (p.y - q.y)); if (n == 0) a = hit(h, lz); else if (n == 1) c = hit(h, lz); n++; }
    p = q; v = w; g = gn; if (r > 21.5 && dot(p, v) > 0.0) break;
  }
  // how much of the disk one pixel covers: grazing light covers more, and the picture that went round the hole is squeezed
  float ay = abs(e1.y), foot = u_dist * u_scale / max(ay * 0.55 + 0.10, 0.12), l2 = log(max(c.x, 1.0)), sq = length(vec2(dFdx(l2), dFdy(l2)));
  float lodA = clamp(log2(max(foot / max(a.x, 1.0) * 146.0, 1.0)), 0.0, 6.0), lodB = clamp(log2(max(max(foot / max(c.x, 1.0), sq * 1.8) * 146.0, 1.0)), 0.0, 6.0);
  if (a.x < RIN * 0.97 || a.x > ROUT) a = vec4(0.0); if (c.x < RIN * 0.97 || c.x > ROUT) c = vec4(0.0);
  h1 = a; h2 = c;
  // the third picture of the disk and all after it pile up at the edge of the shadow, thinner than a pixel: one line for them all
  float wr = max(pxB * 0.85, 0.010), x = (b - BC - wr * 0.7) / wr, gr = 0.81240384 / max(1.0 - 0.105 * lz, 0.3);
  ring = vec4(exp(-x * x) * min(1.0, 0.045 / wr + 0.25), gr * 0.5, fell ? 1.0 : 0.0, fell ? 1.0 : smoothstep(0.6, 4.0, (b - BC) / pxB));
  vec3 s = vec3(0.0); vec3 d = normalize(v); float f = min(length(fwidth(d)), 1.5);
  if (!fell) {
    s = (stars(d, f, 46.0, 0.13, 0.055) * 1.25 + stars(d, f, 86.0, 0.15, 0.075) * 0.75 + stars(d, f, 24.0, 0.05, 0.030) * 1.7) * u_stars;
    s += pow(textureLod(u_nebula, vec2(atan(d.z, d.x) / TAU + 0.5, asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5), clamp(log2(f * 260.0), 0.0, 6.0)).rgb, vec3(2.2)) * 0.62;
  }
  sky = vec4(sqrt(clamp(s * 0.5, 0.0, 1.0)), (floor(lodA * 2.5) * 16.0 + floor(lodB * 2.5)) / 255.0);
}`;
  // the light of the disk at a stored place; MEAN: the plasma averaged over a turn, for the baked glow
  const DISK = COLOR + `
uniform sampler2D u_h1, u_h2, u_sky, u_ring, u_plasma; uniform float u_time, u_act, u_pulse, u_voice, u_bias;
vec3 plasma(float r, float phi, float lod){
#ifdef MEAN
  return textureLod(u_plasma, vec2(phi / TAU, (log(r) - LR0) / (LR1 - LR0)), 5.0).rgb;
#else
  // the pattern turns as a whole; the Keplerian difference (the inner rings overtake the outer ones) is applied in two short
  // phases that take turns, so the streaks never wind up into rings
  const float P = 13.0; float v = (log(r) - LR0) / (LR1 - LR0), w0 = 0.13878, dw = 2.3 * pow(r, -1.5) - w0, a = phi - w0 * u_time, f1 = fract(u_time / P), p1 = f1 - 0.5, p2 = fract(f1 + 0.5) - 0.5;
  vec3 A = textureLod(u_plasma, vec2((a - dw * p1 * P) / TAU, v), lod).rgb, B = textureLod(u_plasma, vec2((a - dw * p2 * P) / TAU + 0.41, v), lod).rgb; float w1 = 1.0 - 2.0 * abs(p1), w2 = 1.0 - 2.0 * abs(p2);
  return clamp(mix(vec3(0.5), (A * w1 + B * w2) / (w1 + w2), 1.0 + 0.9 * min(w1, w2)), 0.0, 1.0);
#endif
}
vec4 disk(vec4 h, float lod){
  float r = h.x; if (r < 1.0) return vec4(0.0);
  vec3 n = plasma(r, atan(h.z, h.y), lod); float dens = 0.16 + n.r * 0.42 + n.g * 0.55 + n.b * 0.45, q = RIN / r, g = h.w, T = 2.0503 * pow(q, 0.75) * pow(max(1.0 - sqrt(min(q, 1.0)), 0.0), 0.25);
  float edge = smoothstep(RIN * 0.97, RIN * 1.12, r) * (1.0 - smoothstep(ROUT * 0.42, ROUT, r)), t = min(pow(T, 1.9) * (0.30 + 0.62 * g) * (0.62 + 0.45 * n.g), 1.0);
  float l = (pow(T, 3.4) * g * g * g * (0.06 + 1.30 * pow(dens, 2.9)) * 4.4 + 0.045 * dens * dens * T) * (1.0 + 0.45 * u_act * n.b * T + 1.1 * u_pulse * T);
  vec3 c = heat(t); c = mix(c, vec3(1.0, 0.55, 0.22) * dot(c, vec3(0.5)), 0.34 * (1.0 - u_warm) * smoothstep(0.72, 0.45, g) * smoothstep(0.35, 0.8, T));
  return vec4(c * l, min(edge * (0.30 + 0.70 * (1.0 - smoothstep(6.0, ROUT, r))) * (0.62 + 0.95 * dens), 0.992));
}
/** the light of one pixel, and in a: how much of the glow may fall there (the inside of the hole stays black) */
vec4 light(ivec2 q, float sk){
  vec4 a = texelFetch(u_h1, q, 0), b = texelFetch(u_h2, q, 0), s = texelFetch(u_sky, q, 0), k = texelFetch(u_ring, q, 0); float l = floor(s.a * 255.0 + 0.5), la = floor(l / 16.0);
  vec4 d = disk(a, max(la / 2.5 - u_bias, 0.0)); vec3 c = d.rgb * d.a; float tr = 1.0 - d.a;
  if (b.x > 1.0) { vec4 e = disk(b, max((l - la * 16.0) / 2.5 - u_bias, 0.0)); e.a *= k.a; c += tr * e.rgb * e.a; tr *= 1.0 - e.a; }
  if (k.r > 0.004) { float gr = k.g * 2.0; c += tr * heat(min(0.62 + 0.30 * gr, 1.0)) * k.r * min(gr * gr * gr, 2.4) * 2.3 * (1.0 + 0.5 * u_voice + 0.9 * u_pulse + 0.35 * u_act); }
  return vec4(c + tr * s.rgb * s.rgb * 2.0 * sk, k.b > 0.5 ? 1.0 - tr : 1.0);
}
`;
  const DRAW = (glow) => COMMON + (glow ? '#define GLOW\n' : '') + DISK + `
uniform sampler2D u_glow; uniform vec2 u_size; uniform float u_energy, u_alpha; out vec4 o;
void main(){
  vec4 s = light(ivec2(gl_FragCoord.xy), 1.0); vec3 c = s.rgb;
#ifdef GLOW
  c += textureLod(u_glow, gl_FragCoord.xy / u_size, 0.0).rgb * mix(0.10, 1.0, s.a) * (1.0 + 0.45 * u_act + 0.8 * u_pulse + 0.35 * u_voice);
#endif
  c = tone(c * 1.12 * u_energy); float m = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); o = vec4(c * u_alpha + (m - 0.5) / 255.0, 1.0);
}`;
  // the glow, baked once: a quarter of the size, the plasma averaged, then its own smaller copies (mip levels) added up
  const SEED = COMMON + '#define MEAN\n' + DISK + `
out vec4 o; void main(){ o = vec4(min(light(ivec2(gl_FragCoord.xy * 4.0), 0.0).rgb, vec3(24.0)), 1.0); }`;
  const BLUR = COMMON + `
uniform sampler2D u_glow; uniform vec2 u_size; uniform float u_base; out vec4 o;
vec3 tap(float l){ vec2 q = gl_FragCoord.xy / u_size, px = exp2(l) / u_size * 0.75; return (textureLod(u_glow, q + px * vec2(1.0, 0.35), l).rgb + textureLod(u_glow, q + px * vec2(-0.35, 1.0), l).rgb + textureLod(u_glow, q + px * vec2(-1.0, -0.35), l).rgb + textureLod(u_glow, q + px * vec2(0.35, -1.0), l).rgb) * 0.25; }
void main(){ o = vec4(tap(max(u_base, 0.0)) * 0.040 + tap(max(1.6 + u_base, 0.0)) * 0.034 + tap(3.2 + u_base) * 0.026 + tap(4.6 + u_base) * 0.015, 1.0); }`;
  // matter that falls in: every point winds down to the disk, faster and hotter on its way, drawn as a soft streak
  const POINT_V = COMMON + COLOR + CAMERA + `
in vec3 a_at; in vec2 a_meta; uniform vec2 u_size; uniform float u_time, u_act, u_shadow, u_dpr; out vec3 col; out vec2 dir, sz; out float ps; vec3 e1, fw, rt, up;
vec3 world(float k){ float r0 = a_at.x * 32.0, r = mix(r0, RIN * 1.02, pow(k, 1.7)), w = a_at.y * TAU + 4.4 * log(max(r0, RIN) / r) + k * 1.3; return vec3(r * cos(w), (a_at.z * 2.0 - 1.0) * r * (1.0 - k * 0.85), -r * sin(w)); }
vec2 onto(vec3 p, out float z){
  vec3 q = p - e1 * u_dist; z = dot(q, fw); vec2 s = vec2(dot(q, rt), dot(q, up)) / max(z, 0.05); float far = z - u_dist;
  if (far > 0.0) { float te = 2.0 * far / (u_dist * z), be = length(s); s *= 0.5 * (be + sqrt(be * be + 4.0 * te)) / max(be, 1e-4); }
  s /= u_scale; float cr = cos(u_roll), sr = sin(u_roll); return vec2(cr * s.x + sr * s.y, -sr * s.x + cr * s.y);
}
void main(){
  camera(e1, fw, rt, up); float seed = a_meta.x, T = 26.0 + 30.0 * fract(seed * 5.7), k = fract(seed * 7.13 + u_time / T), z, z0; vec3 p = world(k); vec2 s = onto(p, z), s0 = onto(world(max(k - 0.35 / T, 0.0)), z0), d = s - s0; float l = length(d), r = length(p);
  float thick = clamp(a_meta.y * 0.1 / max(z, 0.1) / u_scale * 0.44, 0.7, 2.6) * u_dpr, len = clamp(l * 2.2, thick, 46.0 * u_dpr); dir = l > 1e-3 ? d / l : vec2(1.0, 0.0); sz = vec2(len, thick); ps = len + thick * 2.0 + 2.0; gl_PointSize = ps;
  gl_Position = vec4((s + u_center) / u_size * 2.0 - 1.0, 0.0, 1.0); float a = smoothstep(0.0, 0.12, k) * smoothstep(1.0, 0.86, k) * smoothstep(0.8, 3.0, z); a *= z > u_dist ? smoothstep(1.02, 1.25, length(s) / u_shadow) : 1.0;
  float hot = clamp(1.25 - log(r / RIN) / 1.9, 0.0, 1.0); col = heat(0.42 + 0.5 * hot) * a * (0.05 + 0.55 * hot * hot) * (0.4 + 0.6 * fract(seed * 13.1)) * (1.0 + 0.8 * u_act); if (a < 0.002) gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
}`;
  const POINT_F = COMMON + `
in vec3 col; in vec2 dir, sz; in float ps; uniform float u_alpha; out vec4 o;
void main(){ vec2 d = (gl_PointCoord - 0.5) * vec2(1.0, -1.0) * ps; float x = dot(d, dir), y = dot(d, vec2(-dir.y, dir.x)), h = sz.x * 0.5, k = exp(-y * y / (sz.y * sz.y * 0.35)) * smoothstep(h, h * 0.2, abs(x)) * (0.55 + 0.45 * smoothstep(-h, h, x)); if (k < 0.004) discard;
  o = vec4(pow(min(col * k * clamp(sz.y * 2.2 / sz.x, 0.25, 1.0) * 1.8, vec3(1.0)), vec3(1.0 / 2.2)) * u_alpha * 0.8, 0.0); }`;

  // ---- the baked files, read once and shared by every hole -----------------------------------------------------------------
  const got = {};
  const picture = (f, w) => (got[f + w] = got[f + w] || (async () => { const r = await fetch(DIR + f); if (!r.ok) throw new Error(f + ' ' + r.status); const b = await r.blob(), o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' }; return w ? createImageBitmap(b, Object.assign({ resizeWidth: w, resizeHeight: w / 4, resizeQuality: 'high' }, o)) : createImageBitmap(b, o); })().catch((e) => { delete got[f + w]; throw e; }));
  const matter = () => (got.m = got.m || fetch(DIR + 'matter.bin').then((r) => { if (!r.ok) throw new Error('matter ' + r.status); return r.arrayBuffer(); }).catch((e) => { delete got.m; throw e; }));

  function program(gl, vs, fs, at) {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('black hole: ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); gl.deleteShader(h); }
    (at || ['p']).forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('black hole: ' + gl.getProgramInfoLog(p)); const u = {}; return { p, u: (n) => (n in u ? u[n] : (u[n] = gl.getUniformLocation(p, n))) };
  }
  /** view: cx, cy (centre, share of the canvas from the left / top), r (radius of the shadow, share of the smaller side), incl, roll (degrees), dist (Rs), warm 0..1, stars.
   *  The camera of the site and of the scene's main view is the default. */
  const VIEW = { cx: 0.5, cy: 0.5, r: 0.16, incl: 5.44, roll: -5.73, dist: 26, warm: 0, stars: 1 };
  const SLOT = ['u_h1', 'u_h2', 'u_sky', 'u_ring', 'u_plasma', 'u_glow'];
  class BlackHole {
    constructor(canvas, view, level) {
      this.canvas = canvas; this.view = Object.assign({}, VIEW, view); this.level = LEVEL[level] ? level : 'light'; this.q = LEVEL[this.level]; this.energy = 1; this.want = 1; this.alpha = 1; this.act = 0; this.wantAct = 0; this.pulse = 0; this.voice = 0; this.t = 40; this.raf = 0; this.last = 0; this.fps = this.q.fps; this.frames = 0; this.lost = false; this.img = null;
      const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false }); if (!gl) throw new Error('no WebGL2');
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.stop(); }); canvas.addEventListener('webglcontextrestored', () => { if (this.gone) return; this.lost = false; this._init(); this.resize(true); this.draw(); if (this.onrestore) this.onrestore(); });
      this._init();
      /** true once the baked files are in and the first picture is drawn; false when they could not be read */
      this.ready = Promise.all([picture('plasma.webp', this.q.plasma), picture('sky.webp', 0), this.q.points ? matter() : null]).then((r) => { if (this.gone) return false; this.img = r; if (!this.lost) { this._textures(); this.resize(true); this.draw(); } return true; }).catch((e) => { console.info('black hole: ' + e.message); this.failed = true; return false; });
    }
    _init() {
      const gl = this.gl; if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no float targets');
      this.trace = program(gl, VERT, TRACE); this.pass = program(gl, VERT, DRAW(this.q.glow)); if (this.q.glow) { this.seed = program(gl, VERT, SEED); this.blur = program(gl, VERT, BLUR); }
      const b = gl.createBuffer(); this.tri = gl.createVertexArray(); gl.bindVertexArray(this.tri); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.maps = this.glow = this.plasma = null; this.w = this.h = 0; if (this.img) this._textures();
    }
    _textures() {
      const gl = this.gl, tex = (im, mirror) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, mirror ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
      gl.activeTexture(gl.TEXTURE0); this.plasma = tex(this.img[0], true); this.nebula = tex(this.img[1], false);
      if (this.img[2]) { this.points = program(gl, POINT_V, POINT_F, ['a_at', 'a_meta']); const b = gl.createBuffer(); this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, this.img[2], gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, 10, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.UNSIGNED_SHORT, true, 10, 6); gl.bindVertexArray(this.tri); }
    }
    _cam(U) { const gl = this.gl, v = this.view, rad = Math.PI / 180; gl.uniform2f(U('u_center'), v.cx * this.w, (1 - v.cy) * this.h); gl.uniform1f(U('u_scale'), this.scale); gl.uniform1f(U('u_dist'), v.dist); gl.uniform1f(U('u_incl'), v.incl * rad); gl.uniform1f(U('u_roll'), v.roll * rad); }
    _bind(U, list) { const gl = this.gl; list.forEach((t, i) => { if (!t) return; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(U(SLOT[i]), i); }); }
    _target(fmt, w, h, levels) { const gl = this.gl, x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, x); gl.texStorage2D(gl.TEXTURE_2D, levels, fmt, w, h); const near = levels < 0; for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : near ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return x; }
    /** follows the light for every pixel (once per size); waits for the baked files */
    resize(force) {
      const gl = this.gl, c = this.canvas, w = Math.max(16, c.width), h = Math.max(16, c.height); if (this.lost || !this.plasma || (!force && w === this.w && h === this.h)) return; this.w = w; this.h = h; gl.bindVertexArray(this.tri); gl.disable(gl.BLEND);
      if (this.maps) { this.maps.t.forEach((t) => gl.deleteTexture(t)); gl.deleteFramebuffer(this.maps.f); }
      const f = gl.createFramebuffer(), t = [gl.RGBA16F, gl.RGBA16F, gl.RGBA8, gl.RGBA8].map((fmt, i) => { const x = this._target(fmt, w, h, 1); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0); return x; });
      gl.drawBuffers([0, 1, 2, 3].map((i) => gl.COLOR_ATTACHMENT0 + i)); this.maps = { f, t };
      const v = this.view, U = this.trace.u; this.shadow = 2.598 * Math.sqrt(1 - 1 / v.dist) / v.dist; this.scale = this.shadow / (v.r * Math.min(w, h)); gl.useProgram(this.trace.p); this._cam(U); gl.uniform1f(U('u_stars'), v.stars); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.nebula); gl.uniform1i(U('u_nebula'), 0);
      // in bands, so that a slow phone does not hold the screen for the whole of it
      gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); const n = Math.max(1, Math.ceil(w * h / 90000)); for (let i = 0; i < n; i++) { const y = Math.floor(h * i / n); gl.scissor(0, y, w, Math.floor(h * (i + 1) / n) - y); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); } gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (this.q.glow) this._glow();
    }
    _light(U, time) { const gl = this.gl; gl.uniform1f(U('u_time'), time); gl.uniform1f(U('u_warm'), this.view.warm); gl.uniform1f(U('u_bias'), Math.log2(2048 / this.q.plasma)); gl.uniform1f(U('u_act'), this.act); gl.uniform1f(U('u_pulse'), this.pulse * this.pulse); gl.uniform1f(U('u_voice'), this.voice); }
    _glow() {
      const gl = this.gl, w = Math.max(4, this.w >> 2), h = Math.max(4, this.h >> 2), src = this._target(gl.RGBA16F, w, h, 1 + Math.floor(Math.log2(Math.max(w, h)))), f = gl.createFramebuffer(); if (this.glow) gl.deleteTexture(this.glow); this.glow = this._target(gl.RGBA16F, w, h, 1);
      const act = this.act, pulse = this.pulse, voice = this.voice; this.act = this.pulse = this.voice = 0;
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, src, 0); gl.viewport(0, 0, w, h); gl.useProgram(this.seed.p); this._bind(this.seed.u, [...this.maps.t, this.plasma]); this._light(this.seed.u, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.glow, 0); gl.useProgram(this.blur.p); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, src); gl.generateMipmap(gl.TEXTURE_2D); gl.uniform1i(this.blur.u('u_glow'), 5); gl.uniform2f(this.blur.u('u_size'), w, h); gl.uniform1f(this.blur.u('u_base'), Math.log2(this.h / 720)); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(src); this.act = act; this.pulse = pulse; this.voice = voice;
    }
    draw() {
      const gl = this.gl; if (this.lost || !this.maps) return; const U = this.pass.u; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h); gl.disable(gl.BLEND); gl.bindVertexArray(this.tri); gl.useProgram(this.pass.p); this._bind(U, [...this.maps.t, this.plasma, this.glow]); this._light(U, this.t);
      gl.uniform2f(U('u_size'), this.w, this.h); gl.uniform1f(U('u_energy'), this.energy); gl.uniform1f(U('u_alpha'), this.alpha); gl.drawArrays(gl.TRIANGLES, 0, 3); this.frames++;
      if (this.points && this.q.points) { const P = this.points.u; gl.useProgram(this.points.p); gl.bindVertexArray(this.vao); this._cam(P); gl.uniform2f(P('u_size'), this.w, this.h); gl.uniform1f(P('u_time'), this.t); gl.uniform1f(P('u_act'), this.act); gl.uniform1f(P('u_warm'), this.view.warm); gl.uniform1f(P('u_alpha'), this.alpha); gl.uniform1f(P('u_shadow'), this.view.r * Math.min(this.w, this.h)); gl.uniform1f(P('u_dpr'), Math.max(1, this.h / 900)); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); gl.drawArrays(gl.POINTS, 0, this.q.points); gl.disable(gl.BLEND); gl.bindVertexArray(this.tri); }
    }
    /** one flash of the photon ring and the inner disk: an answer begins or is complete */
    flash(k) { this.pulse = Math.max(this.pulse, k === undefined ? 1 : k); }
    _step(dt) {
      this.energy += (this.want - this.energy) * (1 - Math.exp(-dt * 2.2)); this.act += (this.wantAct - this.act) * (1 - Math.exp(-dt * (this.wantAct > this.act ? 2.5 : 0.8))); this.pulse *= Math.exp(-dt * 1.7); if (this.pulse < 0.004) this.pulse = 0; this.t += dt * (1 + 0.7 * this.act);
      // the camera breathes: the hole draws it in a little and lets it go (the picture itself is moved, no light path changes)
      if (this.q.breath && this.canvas.style) { const v = this.view, s = 1 + 0.0175 * (1 - Math.cos(this.t * 0.23)) + 0.05 * this.act; this.canvas.style.transformOrigin = `${v.cx * 100}% ${v.cy * 100}%`; this.canvas.style.transform = `scale(${s.toFixed(4)})`; }
    }
    start() {
      if (this.raf || this.lost || this.failed) return; this.last = 0; let prev = 0;
      let n = 0, t0 = 0; const tick = (now) => { this.raf = requestAnimationFrame(tick); if (!n++) t0 = now; else if (n > 70) { const gap = (now - t0) / 70; n = 0; if (gap > 26 && this.onslow) { this.onslow(gap); if (!this.raf) return; } } if (now - prev < 1000 / this.fps - 4) return; const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0; prev = this.last = now; this._step(dt); this.draw(); };
      this.raf = requestAnimationFrame(tick);
    }
    stop() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
    get running() { return !!this.raf; }
    destroy() { this.gone = true; this.stop(); const x = this.gl.getExtension('WEBGL_lose_context'); if (x && !this.lost) x.loseContext(); this.lost = true; }
  }
  BlackHole.LEVEL = LEVEL; L.BlackHole = BlackHole;
})();
