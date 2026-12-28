/* Pagae 4.5 - Efai: the book in front of the black hole, the pages that leave it, and the thousands that circle the hole.
 *
 * Three systems, each with its own amount and pace, drawn into one layer with the camera and the light of efspace.js:
 *   book     the old book (tools/efai_universe/book.py): covers, leaves that rise one after another, opening and closing
 *   stream   a page has one number, its life. 0 .. FAN it is a leaf of the book, then it lets go, flies along a curve, is caught by the
 *            hole, spirals in and burns. Leaf and flying page are the same sheet, so nothing is swapped when it comes off
 *   orbit    small pages on Kepler orbits; they need no data, everything about a page follows from its number
 * How a loose sheet bends comes from Blender's cloth solver (flutter.py) and is played on the graphics chip.
 *
 * Bending of light: a page is drawn where it is seen, not where it is. Beloborodov's formula (2002) gives the way of the light from the page
 * to the camera without following it: better than 1 % from 6 M outwards for a hole that does not turn. The spin is left out here, and so is the
 * second, faint picture of a page. The light on the paper, the size of the pages and the book itself are art.
 * Lengths in M, the hole in the middle, z = its axis; everything is turned so that the camera stands at azimuth 0. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), DIR = 'assets/efai/', RAD = Math.PI / 180, TAU = 2 * Math.PI, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  /** fan: leaves that are rising, way: pages on their way, last: pages that spiral in; left: leaves on the other side: the same on every level, for they
   *  are what one sees. orbit: small pages; ms: samples for a point. Nothing is built anew when the level changes */
  const BOOK = { fan: 15, way: 34, last: 14, left: 8 }, LEVEL = { ultra: { ...BOOK, orbit: 6400, ms: 4 }, high: { ...BOOK, orbit: 4200, ms: 4 }, balanced: { ...BOOK, orbit: 2800, ms: 2 }, performance: { ...BOOK, orbit: 1700, ms: 2 } };
  /** the camera of this frame, and where a thing is seen */
  const SEEN = `
uniform mat3 u_cam; uniform vec4 u_eye; uniform vec2 u_mid, u_size; uniform float u_px, u_lens;
vec3 eye(){ return u_eye.x * vec3(u_eye.z, 0.0, u_eye.y); }
/** p: a place. Gives the direction in which it is seen; far: how far it is; ok: 0 when its light ends in the hole */
vec3 seen(vec3 p, out float far, out float ok){
  vec3 c = eye(), v = p - c; far = max(length(v), 1e-3); v /= far; float r = max(length(p), 2.2), r0 = u_eye.x; vec3 n = p / r, h = -c / r0; float k = 1.0 - 2.0 * u_lens / r, ca = 1.0 - (1.0 + dot(n, v)) * k, b = r * sqrt(max(1.0 - ca * ca, 0.0) / k);
  float ct = dot(v, h); ok = ca > 0.0 ? 1.0 : smoothstep(4.95, 5.6, mix(9.0, b, u_lens)); if (ct < 0.05) return v; vec3 e = v - ct * h; float el = length(e); if (el < 1e-5) return v; float st = min(b * sqrt(1.0 - 2.0 * u_lens / max(r0, 3.0)) / r0, 0.9999);
  return normalize(mix(v, sqrt(1.0 - st * st) * h + st * e / el, smoothstep(0.05, 0.30, ct)));
}
vec4 place(vec3 d, float far){ vec3 q = transpose(u_cam) * vec3(d.x * u_eye.z + d.z * u_eye.y, d.x * u_eye.y - d.z * u_eye.z, d.y); float w = far * q.z; return vec4((q.xy / u_px + u_mid * q.z) / u_size * 2.0 * far - w, w * 1.0015 - 0.40, w); }
`;
  const RND = `
float h1(float n){ n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); }
vec4 h4(float n){ vec4 p = fract(vec4(n) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); p += dot(p, p.wzxy + 33.33); return fract((p.xxyz + p.yzzw) * p.zywx); }
float ease(float a, float b, float v){ float t = clamp((v - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
vec3 turn(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
`;
  /** what a page looks like in the light of the hole. The hot inside is the lamp; paper lets a part of it through, warmer than it came */
  const LIT = (color) => color + `
uniform sampler2D u_matter; uniform vec4 u_lamp; uniform vec3 u_key; uniform float u_bright, u_alpha; uniform vec2 u_size, u_hue;
vec3 paint(vec3 a){ float g = dot(a, vec3(0.30, 0.59, 0.11)); return mix(a, vec3(g) * vec3(1.01, 1.0, 0.985), u_mono * 0.94); }
/** lamp of the hole at distance r, from its near side */
vec3 lamp(float r){ return heat(0.92) * u_lamp.x * pow(12.0 / max(r, 7.0), u_lamp.y); }
/** the end of the book that points to the hole stands in more light than the end that points away */
uniform vec4 u_from; float toward(vec3 p){ return mix(0.30, 1.0, smoothstep(-0.85, 0.75, dot(p - u_from.xyz, normalize(-u_from.xyz)) / u_from.w)); }
/** what stands before the page: matter of the disk, when page and camera are on different sides of it */
float before(vec3 p, float up){ float r = length(p), side = p.z * up / r; float front = smoothstep(-0.05, 0.05, side); return front > 0.99 || r > 44.0 ? 1.0 : mix(textureLod(u_matter, gl_FragCoord.xy / u_size, 0.0).a, 1.0, front); }
`;
  const LEAF_V = (head, q) => head + SEEN + RND + `
#define FAN ${q.fan.toFixed(1)}
#define WAY ${q.way.toFixed(1)}
#define LAST ${q.last.toFixed(1)}
precision highp sampler2DArray;
in vec2 a_at; uniform sampler2DArray u_flap, u_flapN; uniform vec3 u_book, u_bx, u_by, u_bz, u_p1, u_p2, u_p3; uniform float u_head, u_first, u_open, u_left, u_time, u_rate, u_shed, u_front, u_drop, u_spread; uniform vec4 u_join;
out vec3 v_p, v_n; out vec2 v_uv; out vec4 v_k; flat out float v_id;
vec3 leafAt(float u, float v, float a, float d, out vec3 t){ vec3 p = vec3(0.0); float du = u / 5.0; for (int i = 0; i < 5; i++) { float w = (float(i) + 0.5) * du, f = a + d * (1.0 - w) * (1.0 - w); p += vec3(cos(f), 0.0, sin(f)) * du; } float f = a + d * (1.0 - u) * (1.0 - u); t = vec3(cos(f), 0.0, sin(f)); p.y = v * 1.4; return p; }
void main(){
  float go = fract(u_head), life = float(gl_InstanceID) + go, id = float(gl_InstanceID) - floor(u_head); if (u_left > 0.5) { life = 0.0; id = float(gl_InstanceID) + 900.0; } vec4 h = h4(id + 517.0), g = h4(id * 1.7 + 91.0); float u = a_at.x, v = a_at.y - 0.5; v_uv = a_at; v_id = floor(h.x * 3.999);
  // the bending of a loose sheet at this moment
  float fr = mod(u_time * (7.0 + 5.0 * h.y) + h.z * 64.0, 64.0), f0 = floor(fr), f1 = mod(f0 + 1.0, 64.0); ivec2 at = ivec2(a_at * vec2(12.0, 16.0) + 0.5); vec3 s = mix(texelFetch(u_flap, ivec3(at, int(f0)), 0).xyz, texelFetch(u_flap, ivec3(at, int(f1)), 0).xyz, fr - f0); vec2 sn = mix(texelFetch(u_flapN, ivec3(at, int(f0)), 0).xy, texelFetch(u_flapN, ivec3(at, int(f1)), 0).xy, fr - f0); vec3 nn = vec3(sn, sqrt(max(1.0 - dot(sn, sn), 0.02)));
  vec3 P, N; float k = life - FAN, burn = 0.0, shade = 1.0, part = 0.0, size = 1.0;
  // a leaf of the book: it lies on the right, rises, stands
  float rise = u_left > 0.5 ? (float(gl_InstanceID) + 0.7) / u_left : clamp(life / FAN, 0.0, 1.0), a, d; vec3 t;
  if (u_left > 0.5) { a = mix(170.0, 112.0, pow(rise, 1.25)) + 1.6 * sin(u_time * (0.5 + 0.4 * h.y) + h.z * 6.3); d = -mix(58.0, 16.0, rise); } else { float e = pow(rise, 1.30); a = mix(6.0, 97.0, e) + (1.5 + 2.0 * e) * sin(u_time * (0.7 + 0.5 * h.y) + h.z * 6.3) * (1.0 - ease(FAN - 1.5, FAN, life)); d = mix(62.0, 6.0, rise); }
  a = mix(90.0 + (a - 90.0) * 0.06, a, u_open); d *= u_open; float lag = (v + 0.5) * 7.0 * sin(rise * 3.1) * (u_left > 0.5 ? -1.0 : 1.0) * u_open; vec3 b = leafAt(u, v, (a + lag * u) * 0.0174533, d * 0.0174533, t); b.z += 0.022; b.x += (u_left > 0.5 ? -1.0 : 1.0) * 0.012 * (1.0 - rise); b += s.z * 0.16 * u * u * ease(0.0, 0.5, rise) * vec3(-t.z, 0.0, t.x) * u_open;
  vec3 bn = normalize(vec3(-t.z, 0.0, t.x) + 0.10 * vec3(0.0, nn.y, 0.0)); float inside = mix(0.30, 1.0, ease(0.0, 0.62, u)); mat3 B = mat3(u_bx, u_by, u_bz); float S = length(u_bx); vec3 X = u_book + B * b, XN = normalize(B * bn);
  if (k > 0.0 && u_left < 0.5) {
    // on its way: a cubic curve out of the book into the orbit, then a spiral
    float x = k / WAY, y = max(x - 1.0, 0.0) * WAY / LAST; vec3 c, T; vec3 p0 = u_book + B * vec3(-0.03, 0.0, 0.54);
    if (x < 1.0) { float q = mix(x, x * x * (1.6 - 0.6 * x), 0.30), w = 1.0 - q; c = w * w * w * p0 + 3.0 * w * w * q * u_p1 + 3.0 * w * q * q * u_p2 + q * q * q * u_p3; T = 3.0 * w * w * (u_p1 - p0) + 6.0 * w * q * (u_p2 - u_p1) + 3.0 * q * q * (u_p3 - u_p2); }
    else { float f = u_join.y + y * 5.4, r = u_join.x * (1.0 - 0.42 * y); c = vec3(cos(f) * r, sin(f) * r, u_join.z * (1.0 - y) * (1.0 - y)); T = vec3(-sin(f), cos(f), -0.05); }
    T = normalize(T); vec3 A = normalize(eye() - c); size = (1.0 - (1.0 - u_join.w) * (1.0 - exp(-3.0 * min(x, 1.0))) / 0.9502) * (1.0 - 0.55 * ease(0.2, 1.0, y)); float loose = ease(0.5, 9.0, k), far = ease(0.05, 0.5, x);
    c += ((h.xyz - 0.5) * vec3(1.0, 1.0, 1.3) + 0.35 * vec3(sin(u_time * 0.31 + h.x * 9.0), cos(u_time * 0.27 + h.y * 9.0), sin(u_time * 0.23 + h.z * 9.0))) * S * u_spread * 0.36 * loose * mix(1.0, 0.35, ease(0.6, 1.0, x));
    // the sheet starts as it stood in the book, then follows the stream like a tile, tumbling more and more
    vec3 V = normalize(cross(T, A)), U = normalize(turn(T, V, -1.08 + 0.24 * sin(id * 1.9))); float tum = (g.x - 0.5) * 1.5 * far + (0.16 + 0.75 * far) * sin(u_time * (0.23 + 0.30 * g.y) + g.z * 6.3) * loose + ease(1.0, 2.2, x) * u_time * 0.3 * (g.x - 0.5);
    U = turn(U, V, tum); V = turn(V, U, (g.w - 0.5) * 0.75 * loose + 0.22 * sin(u_time * 0.37 + g.x * 6.3) * loose); vec3 U0 = normalize(B * vec3(cos(1.693), 0.0, sin(1.693))), V0 = normalize(u_by); if (dot(U, U0) < -0.2) { U = -U; } if (dot(V, V0) < -0.2) { V = -V; } float in0 = ease(0.0, 7.0, k);
    U = normalize(mix(U0, U, in0)); V = mix(V0, V, in0); V = normalize(V - U * dot(U, V)); vec3 W = cross(U, V); vec3 fly = c + S * size * (U * s.x + V * s.y + W * s.z * mix(0.4, 1.25, loose)), fn = normalize(U * nn.x + V * nn.y + W * nn.z); float off = ease(0.0, 1.3, k);
    X = mix(X, fly, off); XN = normalize(mix(XN * sign(dot(XN, fn) + 1e-4), fn, off)); inside = mix(inside, 1.0, off); burn = ease(0.35, 0.95, y); size *= 1.0 - ease(0.80, 1.0, y); if (y > 0.80) X = mix(c, X, 1.0 - ease(0.80, 1.0, y)); part = ease(0.0, 4.0, k);
  }
  // pages that did not exist yet, and pages the measuring wave has reached
  float r = length(X), gone = 0.0; if (u_left < 0.5 && k > 0.0) { if (id > u_first) gone = 1.0; float wave = ease(u_front, u_front - 7.0, r); gone = max(gone, wave); burn = max(burn, sin(3.14159 * wave)); gone = max(gone, (1.0 - u_drop) * (1.0 - ease(2.0, 9.0, k))); gone = max(gone, 1.0 - ease(3.0, 8.0, distance(X, eye()))); /* too close to the camera it would stand before everything */ } else gone = max(gone, 1.0 - u_drop);
  float far2, ok; vec3 dir = seen(X, far2, ok); gl_Position = gone > 0.985 ? vec4(2.0, 2.0, 2.0, 1.0) : place(dir, far2); v_p = X; v_n = XN; v_k = vec4(inside, burn, ok * (1.0 - gone) * (u_left < 0.5 && k <= 0.0 ? u_drop : 1.0), part);
}`;
  const LEAF_F = (head, color) => head + LIT(color) + `
in vec3 v_p, v_n; in vec2 v_uv; in vec4 v_k; flat in float v_id; uniform sampler2D u_paper; uniform vec3 u_eyeAt; uniform float u_ms; out vec4 o;
void main(){
  float tile = gl_FrontFacing ? v_id : mod(v_id + 1.0, 4.0); vec2 uv = vec2(gl_FrontFacing ? v_uv.x : 1.0 - v_uv.x, 1.0 - v_uv.y); if (!gl_FrontFacing) uv.x = 1.0 - uv.x, uv.x = 1.0 - uv.x; uv = clamp(uv, 0.004, 0.996); vec4 t = texture(u_paper, (uv + vec2(mod(tile, 2.0), floor(tile / 2.0))) * 0.5);
  float cover = u_ms > 1.0 ? clamp((t.a - 0.5) / max(fwidth(t.a), 0.02) + 0.5, 0.0, 1.0) : step(0.5, t.a); cover *= v_k.z; if (cover < 0.02) discard;
  vec3 a = paint(t.rgb * t.rgb), n = normalize(v_n), e = normalize(u_eyeAt - v_p); float r = length(v_p); vec3 l = -v_p / r; if (dot(n, e) < 0.0) n = -n; float nl = dot(n, l), front = max(nl, 0.0), back = max(-nl, 0.0), graze = pow(1.0 - abs(dot(n, e)), 4.0);
  vec3 H = lamp(r), warm = mix(mix(vec3(1.0, 0.74, 0.48), vec3(1.0), u_mono), vec3(1.0, 0.86, 0.70), u_ice); float up = toward(v_p); H *= up * 1.25; float key = max(0.5 + 0.5 * dot(n, u_key), 0.0); key = key * key * key * key;
  vec3 c = a * (H * (front + 0.12) + H * back * 0.72 * warm * mix(1.0, a.r * 1.2, 0.5) + u_lamp.z * key * up * mix(mix(vec3(1.0, 0.83, 0.62), vec3(0.97, 0.985, 1.0), u_mono), vec3(1.0, 0.90, 0.78), u_ice) + u_lamp.w * heat(0.5)) * mix(0.18, 1.0, v_k.x) * v_k.x;
  // light creeps through the thin torn rim
  vec2 rim = clamp(min(v_uv, 1.0 - v_uv), 0.0, 1.0); /* samples at the rim of a triangle can lie outside of it */ float thin = exp(-min(rim.x + (v_uv.x < 0.5 ? 1.0 : 0.0), rim.y) * 42.0); c += H * warm * a * thin * (0.55 + back) * 0.95 * v_k.x;
  c += H * graze * 0.10 * (front + back) * v_k.x; c += heat(0.72 + 0.25 * v_k.y) * v_k.y * v_k.y * 1.6; c = clamp(c, 0.0, 16.0); float vis = before(v_p, sign(u_eyeAt.z)); o = vec4(c * vis * u_bright, vis) * cover;
}`;
  const BOOK_V = (head) => head + SEEN + `
in vec4 a_pos, a_shut; in vec4 a_n, a_t; in vec2 a_uv; uniform vec3 u_book, u_bx, u_by, u_bz; uniform float u_open, u_drop; out vec3 v_p, v_n, v_t, v_b; out vec2 v_uv; out vec4 v_k;
void main(){
  float part = floor(a_pos.w * 32767.0 + 0.5), hand = part < 0.5 ? 0.0 : mod(part, 2.0) > 0.5 ? -1.0 : 1.0, m = 1.0 - u_open; vec3 p = mix(a_shut.xyz, a_pos.xyz, u_open) * 1.25, n = a_n.xyz, t = a_t.xyz; float in1 = part > 2.5 ? 1.0 : 0.0;
  // shut: both halves turn up around the edges of the back
  if (hand != 0.0) { float an = m * 1.5708 * hand, c = cos(an), s = sin(an); vec2 o = vec2(hand * 0.078, -0.045); p.xz -= o; p.xz = vec2(c * p.x - s * p.z, s * p.x + c * p.z); p.xz += o; p.x += hand * m * 0.085; n.xz = vec2(c * n.x - s * n.z, s * n.x + c * n.z); t.xz = vec2(c * t.x - s * t.z, s * t.x + c * t.z); } else { float f = m; p.x *= 1.0 + 0.55 * f; }
  mat3 B = mat3(u_bx, u_by, u_bz); vec3 X = u_book + B * p; float far, ok; vec3 d = seen(X, far, ok); gl_Position = u_drop < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : place(d, far); v_p = X; v_n = normalize(B * n); v_t = normalize(B * t); v_b = cross(v_n, v_t) * sign(a_shut.w); v_uv = a_uv; v_k = vec4(in1, abs(p.x), ok * u_drop, u_open);
}`;
  const BOOK_F = (head, color) => head + LIT(color) + `
in vec3 v_p, v_n, v_t, v_b; in vec2 v_uv; in vec4 v_k; uniform sampler2D u_skin, u_relief; uniform vec3 u_eyeAt; out vec4 o;
float ggx(float nh, float r){ float a = r * r, d = nh * nh * (a * a - 1.0) + 1.0; return a * a / (3.14159 * d * d); }
void main(){
  vec4 s = texture(u_skin, v_uv); vec3 q = texture(u_relief, v_uv).rgb, a = paint(s.rgb * s.rgb), nm = vec3(q.xy * 2.0 - 1.0, 0.0); nm.z = sqrt(max(1.0 - dot(nm.xy, nm.xy), 0.05)); vec3 n = normalize(nm.x * normalize(v_t) + nm.y * normalize(v_b) + nm.z * normalize(v_n)), e = normalize(u_eyeAt - v_p); float r = length(v_p), rough = clamp(q.z * 2.0, 0.16, 1.0), ao = s.a * s.a; vec3 l = -v_p / r;
  float up = toward(v_p); vec3 H = lamp(r) * up * 1.25, K = up * u_lamp.z * mix(mix(vec3(1.0, 0.83, 0.62), vec3(0.97, 0.985, 1.0), u_mono), vec3(1.0, 0.90, 0.78), u_ice); float nl = max(dot(n, l), 0.0), nk = max(dot(n, u_key) * 0.5 + 0.5, 0.0); nk *= nk * nk;
  // under the rising leaves it is darker
  float under = v_k.x > 0.5 ? mix(0.42, 1.0, smoothstep(0.35, 1.0, v_k.y)) : 1.0; vec3 h1 = normalize(l + e), h2 = normalize(u_key + e); float f = 0.04 + 0.96 * pow(1.0 - max(dot(n, e), 0.0), 5.0) * (1.0 - rough * 0.7);
  vec3 c = a * (H * (nl + 0.10) + K * nk + u_lamp.w * heat(0.5)) * ao * under; c += (H * nl * ggx(max(dot(n, h1), 0.0), rough) + K * max(dot(n, u_key), 0.0) * ggx(max(dot(n, h2), 0.0), rough) * 0.6) * (0.035 + f * 0.30) * ao * under; c += H * f * 0.05 * ao;
  c = clamp(c, 0.0, 16.0); float vis = before(v_p, sign(u_eyeAt.z)); o = vec4(c * vis * u_bright, vis) * v_k.z;
}`;
  const SWARM_V = (head) => head + SEEN + RND + `
in vec2 a_at; uniform float u_az, u_time, u_count, u_fill, u_front, u_spin, u_act, u_dpr, u_big, u_speed; out vec3 v_p, v_n; out vec2 v_uv; out vec4 v_k; flat out vec2 v_id;
void main(){
  float i = float(gl_InstanceID); vec4 h = h4(i + 3.0), g = h4(i * 1.31 + 777.0), w = h4(i * 2.17 + 4001.0);
  // lanes: pages keep company, with gaps in between; a tenth of them strays far from the plane
  float lane = floor(h.x * 13.0), r = 6.6 + 29.0 * pow((lane + 0.5 + 0.8 * (h.y - 0.5) + 0.25 * (h.z - 0.5)) / 13.0, 1.45), sp = 3.2 / (r * sqrt(r) + u_spin) * u_speed, f0 = h.z * 6.28318, f = f0 + 0.35 * sin(f0 * 3.0 + lane * 2.1), inc = (w.x - 0.5) * (w.y > 0.90 ? 1.25 : 0.30) + (w.x > 0.5 ? 0.05 : -0.05), node = w.z * 6.28318 + lane * 0.7;
  f += sp * u_time; float q = f - node; vec3 c = r * vec3(cos(q), sin(q) * cos(inc), sin(q) * sin(inc)); float nd = node - u_az, cn = cos(nd), sn = sin(nd); c = vec3(cn * c.x - sn * c.y, sn * c.x + cn * c.y, c.z); c.z += (g.w - 0.5) * 0.5;
  float grow = smoothstep(g.z, g.z + 0.04, u_fill * 1.05), wave = ease(u_front, u_front - 5.0, r), size = mix(0.10, 0.36, g.x * g.x * g.x) * (w.w > 0.97 ? 2.2 : 1.0) * mix(1.0, 0.80, smoothstep(12.0, 34.0, r)) * u_big * grow * smoothstep(0.0, 0.10, 1.0 - wave);
  // it turns around itself, each around another axis
  vec3 ax = normalize(g.xyz - 0.5 + 1e-3); float an = u_time * (0.35 + 1.1 * h.w) * (g.y > 0.5 ? 1.0 : -1.0) + h.y * 40.0; vec3 U = turn(normalize(cross(ax, vec3(0.3, 0.2, 0.93))), ax, an), W = normalize(turn(cross(U, ax), U, 0.6 * sin(an * 0.7))), V = cross(W, U); float x = a_at.x - 0.5, y = a_at.y - 0.5, bend = 0.55 * sin(u_time * (0.8 + g.w) + h.x * 30.0) + 0.5 * (g.z - 0.5);
  vec3 X = c + size * (U * x + V * y * 1.4 + W * bend * (x * x - 0.08) * 1.9); v_n = normalize(W - U * bend * 3.8 * x); float far, ok; vec3 d = seen(X, far, ok); gl_Position = size < 0.004 || ok < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : place(d, far);
  vec3 vel = normalize(cross(vec3(0.0, 0.0, 1.0), c)); float beta = 1.0 / sqrt(max(r - 2.0, 2.0)), to = dot(vel, normalize(eye() - c)), dop = pow(sqrt(1.0 - beta * beta) / (1.0 - beta * to), 3.0), near = smoothstep(1.2, 4.0, far);
  v_p = X; v_uv = a_at; v_k = vec4(dop, sin(3.14159 * wave) + (w.w < 0.045 ? 0.55 : 0.0) * (0.6 + 0.4 * sin(u_time * 0.9 + h.y * 20.0)) * grow + u_act * 0.25 * step(0.85, g.y), ok * near, size * 0.9 / (far * u_px)); v_id = vec2(floor(h.w * 3.999), g.y);
}`;
  const SWARM_F = (head, color) => head + LIT(color) + `
in vec3 v_p, v_n; in vec2 v_uv; in vec4 v_k; flat in vec2 v_id; uniform sampler2D u_paper; uniform vec3 u_eyeAt; out vec4 o;
void main(){
  vec4 t = texture(u_paper, (clamp(v_uv, 0.02, 0.98) + vec2(mod(v_id.x, 2.0), floor(v_id.x / 2.0))) * 0.5); float cover = v_k.z * (v_k.w > 9.0 ? smoothstep(0.35, 0.65, t.a) : 1.0); if (cover < 0.02) discard;
  vec3 a = paint(t.rgb * t.rgb), n = normalize(v_n), e = normalize(u_eyeAt - v_p); float r = length(v_p); vec3 l = -v_p / r; if (dot(n, e) < 0.0) n = -n; float nl = dot(n, l), front = max(nl, 0.0), back = max(-nl, 0.0); vec3 H = lamp(r) * v_k.x * min(1.5, pow(16.0 / r, 1.1)), warm = mix(mix(vec3(1.0, 0.74, 0.48), vec3(1.0), u_mono), vec3(1.0, 0.86, 0.70), u_ice);
  vec3 c = a * (H * (front + 0.10) + H * back * 0.5 * warm + u_lamp.z * 0.035 + u_lamp.w * heat(0.5)); c += heat(0.86) * (max(v_k.y, 0.0) * 1.35 + pow(max(dot(reflect(-l, n), e), 0.0), 24.0) * 1.2 * v_k.x * smoothstep(40.0, 10.0, r)); c = clamp(c, 0.0, 16.0); float vis = before(v_p, sign(u_eyeAt.z)); o = vec4(c * vis * u_bright, vis) * cover;
}`;

  // ---- files ------------------------------------------------------------------------------------------------------------------
  const bytes = async (f) => { const r = await fetch(DIR + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r.arrayBuffer(); }, picture = async (f, w) => { const b = new Blob([await bytes(f)], { type: 'image/webp' }), o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }; return createImageBitmap(b, w ? Object.assign({ resizeWidth: w, resizeHeight: w, resizeQuality: 'high' }, o) : o); };
  let files = null; const load = () => files || (files = Promise.all([bytes('book.bin'), bytes('flutter.bin'), picture('paper.webp'), picture('book.webp'), picture('book-surface.webp')]).catch((e) => { files = null; throw e; }));
  const read = {
    book(b) { const v = new DataView(b), n = v.getUint32(4, true), m = v.getUint32(8, true); return { n, m, pos: new Int16Array(b, 16, n * 8), dir: new Int8Array(b, 16 + n * 16, n * 8), uv: new Uint16Array(b, 16 + n * 24, n * 2), ix: new Uint16Array(b, 16 + n * 28, m) }; },
    flap(b) { const v = new DataView(b), c = v.getUint16(4, true), r = v.getUint16(6, true), n = v.getUint16(8, true), k = v.getFloat32(12, true) / 32767, N = c * r * n, p = new Int16Array(b, 16, N * 3), q = new Int8Array(b, 16 + N * 6, N * 2), pos = new Float32Array(N * 4); for (let i = 0; i < N; i++) { pos[i * 4] = p[i * 3] * k; pos[i * 4 + 1] = p[i * 3 + 1] * k; pos[i * 4 + 2] = p[i * 3 + 2] * k; } return { c, r, n, pos, nor: q }; },
  };

  // ---- small vectors --------------------------------------------------------------------------------------------------------------
  const add = (a, b, k) => a.map((v, i) => v + b[i] * (k === undefined ? 1 : k)), mul = (a, k) => a.map((v) => v * k), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a), unit = (a) => mul(a, 1 / (len(a) || 1)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], around = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), x = cross(k, v), d = dot(k, v) * (1 - c); return v.map((q, i) => q * c + x[i] * s + k[i] * d); }, spinZ = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]]; };

  /** where the book floats: chosen once for the picture the camera opens with, afterwards it is a thing in space. wide: a wide screen */
  const STAGE = { tall: { r: 58, incl: 13, fov: 42, cx: 0.5, cy: 0.27, at: [0.49, 0.675], far: 19, size: 3.75 }, wide: { r: 58, incl: 13, fov: 40, cx: 0.60, cy: 0.40, at: [0.23, 0.70], far: 20, size: 3.6 } };
  function stage(w, h, over) {
    const s = Object.assign({}, STAGE[w > h ? 'wide' : 'tall'], over), k = Math.min(w, h) / (2 * Math.tan(s.fov * RAD / 2)), x = Math.sin(s.incl * RAD), c = Math.cos(s.incl * RAD), eye = mul([c, 0, x], s.r), F = [-c, 0, -x], R = [0, 1, 0], U = [-x, 0, c], d = unit(add(add(F, R, (s.at[0] - s.cx) * w / k), U, -(s.at[1] - s.cy) * h / k)), p = add(eye, d, s.far);
    // the book looks at the camera from below and leans a little
    let Z = unit(add(mul(d, -0.80), U, 0.60)), Y = unit(add(U, Z, -dot(U, Z))); Y = around(Y, Z, 0.20); Z = around(Z, Y, -0.10); const X = cross(Y, Z); return { p, X, Y, Z, size: s.size, R, U, F };
  }

  class Pages {
    /** s: the Space it belongs to; prog: its program maker; head, color: shader text shared with it */
    constructor(s, kit) {
      this.s = s; this.kit = kit; this.gl = s.gl; this.ok = false; this.set = { book: 1, stream: 1, orbit: 1, pace: 1, orbitPace: 1, spread: 1, lamp: 1 }; this.now = { book: 0, stream: 0, orbit: 0 }; this.open = 1; this.front = -20; this.fill = 1; this.first = 1e6; this.head = 40; this.clock = 0; this.orbitT = 300; this.extra = false; /* the lines of the simulation are drawn into this layer too */ this.lag = null; this.sink = true; this.tall = null; this.level = s.level;
      this.ready = load().then((f) => { if (s.gone) return false; this.data = f; this.build(); return this.ok; });
    }
    get q() { return LEVEL[this.level]; }
    /** how many small pages there are to be: the level, less what the scene leaves out just now, times what the reader wants */
    get most() { return Math.min(LEVEL.ultra.orbit, this.q.orbit * (1 - 0.5 * (this.s.wantCut || 0)) * (this.set.many === undefined ? 1 : this.set.many)); }
    build() {
      const gl = this.gl, { program, HEAD, COLOR } = this.kit, q = this.q, [bk, fl, paper, skin, relief] = this.data; if (this.s.lost) return; this.ok = false; const V = (t) => t.replace(/^#version.*\n/, '#version 300 es\n');
      this.pLeaf = program(gl, V(LEAF_V(HEAD, q)), LEAF_F(HEAD, COLOR), ['a_at']); this.pBook = program(gl, BOOK_V(HEAD), BOOK_F(HEAD, COLOR), ['a_pos', 'a_shut', 'a_n', 'a_t', 'a_uv']); this.pSwarm = program(gl, SWARM_V(HEAD), SWARM_F(HEAD, COLOR), ['a_at']); for (const p of [this.pLeaf, this.pBook, this.pSwarm]) p.check();
      this.bufs = []; const buf = (t, d) => { const b = gl.createBuffer(); this.bufs.push(b); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; }, grid = (c, r) => { const v = gl.createVertexArray(), p = [], x = []; for (let j = 0; j < r; j++) for (let i = 0; i < c; i++) p.push(i / (c - 1), j / (r - 1)); for (let j = 0; j < r - 1; j++) for (let i = 0; i < c - 1; i++) { const a = j * c + i; x.push(a, a + 1, a + c + 1, a, a + c + 1, a + c); } gl.bindVertexArray(v); buf(gl.ARRAY_BUFFER, new Float32Array(p)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(x)); return { v, n: x.length }; };
      this.gLeaf = grid(13, 17); this.gSmall = grid(4, 2); const b = read.book(bk), v = gl.createVertexArray(); gl.bindVertexArray(v); buf(gl.ARRAY_BUFFER, b.pos); for (const [i, o] of [[0, 0], [1, 8]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.SHORT, true, 16, o); } buf(gl.ARRAY_BUFFER, b.dir); for (const [i, o] of [[2, 0], [3, 4]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.BYTE, true, 8, o); } buf(gl.ARRAY_BUFFER, b.uv); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 2, gl.UNSIGNED_SHORT, true, 0, 0); buf(gl.ELEMENT_ARRAY_BUFFER, b.ix); this.gBook = { v, n: b.m }; gl.bindVertexArray(null);
      const tex = (t, min, mag, f) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(t, x); gl.texParameteri(t, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(t, gl.TEXTURE_MAG_FILTER, mag); gl.texParameteri(t, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(t, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); f(); return x; }, img = (im) => tex(gl.TEXTURE_2D, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameterf(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, 4); });
      const f = read.flap(fl), A = gl.TEXTURE_2D_ARRAY; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); this.tex = [img(paper), img(skin), img(relief), tex(A, gl.NEAREST, gl.NEAREST, () => gl.texImage3D(A, 0, gl.RGBA16F, f.c, f.r, f.n, 0, gl.RGBA, gl.FLOAT, f.pos)), tex(A, gl.NEAREST, gl.NEAREST, () => gl.texImage3D(A, 0, gl.RG8_SNORM, f.c, f.r, f.n, 0, gl.RG, gl.BYTE, f.nor))]; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      this.made = this.level; this.w = 0; this.ok = true; if (gl.getError() && !gl.isContextLost()) console.info('Efai pages: a graphics error while building');
    }
    /** another level: the layer gets its samples with the next picture, the small pages come or go one by one (step) */
    setLevel(l) { if (!LEVEL[l] || l === this.level) return; this.level = l; this.made = l; this.w = 0; }
    free() { const gl = this.gl; for (const f of [this.fb, this.fr]) if (f) gl.deleteFramebuffer(f); for (const r of [this.rc, this.rd]) if (r) gl.deleteRenderbuffer(r); if (this.out) gl.deleteTexture(this.out); this.fb = this.fr = this.rc = this.rd = this.out = null; this.w = 0; }
    /** the layer: as fine as the screen, several samples to a point, with depth */
    size(w, h) {
      const gl = this.gl; if (w === this.w && h === this.h) return; if (this.fb) this.free(); this.w = w; this.h = h; const most = this.q.ms ? Math.max(0, ...(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) || [0])) : 0, ms = this.ms = Math.min(this.q.ms, most); this.many = this.many || this.q.orbit;
      const rb = (f) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); if (ms) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, f, w, h); else gl.renderbufferStorage(gl.RENDERBUFFER, f, w, h); return r; }; const t = this.out = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      this.rd = rb(gl.DEPTH_COMPONENT24); this.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.rd);
      if (ms) { this.rc = rb(gl.RGBA16F); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.rc); this.fr = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fr); } gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) throw new Error('page layer');
    }
    /** time goes on. dt in seconds; act: how lively it is (0 .. 1) */
    step(dt, act) {
      const S = this.set, N = this.now, k = 1 - Math.exp(-dt * 1.6); for (const n of ['book', 'stream', 'orbit']) { N[n] += (S[n] - N[n]) * k; if (Math.abs(N[n] - S[n]) < 0.004) N[n] = S[n]; } const p = S.pace * (1 + 1.2 * act), most = this.most; this.many = this.many ? this.many + (most - this.many) * (1 - Math.exp(-dt * 1.8)) : most; this.clock += dt * (0.4 + 0.6 * Math.min(p, 2.5)); this.head += dt * 0.92 * p * (this.open > 0.6 ? 1 : 0); this.orbitT += dt * S.orbitPace * (1 + 1.5 * act);
      const az = this.s.pose.az; if (this.lag === null) this.lag = az; else if (this.hold) this.lag = this.hold === 'free' ? this.lag : az; else { const d = az - this.lag, lim = 0.16; this.lag += d * (1 - Math.exp(-dt * 0.55)); if (az - this.lag > lim) this.lag = az - lim; if (az - this.lag < -lim) this.lag = az + lim; }
    }
    /** any of it to be seen? */
    get on() { return this.ok && (this.extra || this.now.book > 0.004 || this.now.stream > 0.004 || this.now.orbit > 0.004); }
    /** everything is at its goal at once (for a still picture) */
    settle() { this.many = this.most; Object.assign(this.now, { book: this.set.book, stream: this.set.stream, orbit: this.set.orbit }); if (!this.hold) this.lag = this.s.pose.az; }
    draw(c, matter) {
      const gl = this.gl, s = this.s, w = s.w, h = s.h, q = this.q, P = c.P, N = this.now; if (s.lost || !this.ok) return null; this.size(w, h); const key = w + 'x' + h; if (this.tall !== key) { this.tall = key; this.st = stage(w, h, this.over); }
      // the book in the frame of the camera: it stays behind a little when the camera turns, and floats
      const T = this.clock, st = this.st, da = (this.lag === null ? P.az : this.lag) - P.az, bob = 0.10 * st.size * Math.sin(T * 0.42), lean = 0.045 * Math.sin(T * 0.31 + 1), nod = 0.035 * Math.sin(T * 0.37), shut = 1 - this.open; let X = st.X, Y = st.Y, Z = st.Z; const tw = (v) => around(around(v, st.Y, lean - shut * 1.15), st.X, nod + shut * 0.30); X = spinZ(tw(X), da); Y = spinZ(tw(Y), da); Z = spinZ(tw(Z), da); const at = spinZ(add(add(st.p, st.U, bob - (1 - N.book) * st.size * 0.8 * (this.sink ? 1 : 0)), st.F, shut * 1.5), da), sz = st.size;
      // the way of the pages: out of the book, once around the edge, into the orbit on the side that comes towards the camera
      const rj = 14.5, fj = -0.62 + da * 0.6, J = [rj * Math.cos(fj), rj * Math.sin(fj), 1.1 * (P.incl < 0 ? -1 : 1)], tj = [-Math.sin(fj), Math.cos(fj), 0], p0 = add(at, Z, 0.54 * sz), up = spinZ(st.U, da), rt = spinZ(st.R, da), p1 = add(add(p0, Z, 1.1 * sz), add(up, rt, 1.25), 1.15 * sz), p2 = add(add(J, tj, -17), [0, 0, 1], -1.5);
      const eye = [P.r * c.s, 0, P.r * c.x], cam = c.m, kd = unit([-0.62, -0.62, 0.48]), kl = [cam[0] * kd[0] + cam[3] * kd[1] * -1 - cam[6] * kd[2], cam[1] * kd[0] + cam[4] * kd[1] * -1 - cam[7] * kd[2], cam[2] * kd[0] + cam[5] * kd[1] * -1 - cam[8] * kd[2]], keyL = unit([kl[0] * c.s + kl[1] * c.x, kl[2], kl[0] * c.x - kl[1] * c.s]); const dpr = Math.max(1, Math.min(w, h) / 400);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND);
      const common = (p) => { gl.useProgram(p.p); const U = p.u; s._cam(U, c, w, h); gl.uniform2f(U('u_size'), w, h); gl.uniform1f(U('u_lens'), s.lens); gl.uniform1f(U('u_mono'), s.mono); gl.uniform1f(U('u_ice'), s.ice); gl.uniform3f(U('u_eyeAt'), ...eye); s._bind(U, 'u_matter', 0, matter); gl.uniform4f(U('u_lamp'), 3.1 * this.set.lamp * (1 + 0.8 * s.pulse), 0.75, 0.92, 0.02); gl.uniform3f(U('u_key'), ...keyL); gl.uniform1f(U('u_bright'), 1); gl.uniform4f(U('u_from'), ...at, sz); gl.uniform1f(U('u_time'), T); gl.uniform1f(U('u_open'), this.open); gl.uniform1f(U('u_front'), this.front); return U; };
      const book = (U) => { gl.uniform3f(U('u_book'), ...at); gl.uniform3f(U('u_bx'), ...mul(X, sz)); gl.uniform3f(U('u_by'), ...mul(Y, sz)); gl.uniform3f(U('u_bz'), ...mul(Z, sz)); };
      if (N.book > 0.004) { const U = common(this.pBook); book(U); gl.uniform1f(U('u_drop'), N.book); s._bind(U, 'u_skin', 1, this.tex[1]); s._bind(U, 'u_relief', 2, this.tex[2]); gl.bindVertexArray(this.gBook.v); gl.drawElements(gl.TRIANGLES, this.gBook.n, gl.UNSIGNED_SHORT, 0); }
      if (N.book > 0.004 || (N.stream > 0.004 && this.front < 60)) {
        const U = common(this.pLeaf); book(U); const arr = (n, i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.uniform1i(U(n), i); }; s._bind(U, 'u_paper', 1, this.tex[0]); arr('u_flap', 3, this.tex[3]); arr('u_flapN', 4, this.tex[4]); gl.uniform3f(U('u_p1'), ...p1); gl.uniform3f(U('u_p2'), ...p2); gl.uniform3f(U('u_p3'), ...J); gl.uniform4f(U('u_join'), rj, fj, J[2], 0.17); gl.uniform1f(U('u_head'), this.head); gl.uniform1f(U('u_first'), this.first); gl.uniform1f(U('u_drop'), N.book); gl.uniform1f(U('u_spread'), this.set.spread); gl.uniform1f(U('u_ms'), this.ms);
        if (this.ms) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.bindVertexArray(this.gLeaf.v); gl.uniform1f(U('u_left'), 0); gl.drawElementsInstanced(gl.TRIANGLES, this.gLeaf.n, gl.UNSIGNED_SHORT, 0, N.stream > 0.004 ? Math.round(q.fan + (q.way + q.last) * N.stream) : q.fan); if (N.book > 0.004) { gl.uniform1f(U('u_left'), q.left); gl.drawElementsInstanced(gl.TRIANGLES, this.gLeaf.n, gl.UNSIGNED_SHORT, 0, q.left); } gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      }
      if (N.orbit > 0.004 && this.front < 45) { const U = common(this.pSwarm); gl.uniform1f(U('u_time'), this.orbitT); gl.uniform1f(U('u_az'), P.az % TAU); gl.uniform1f(U('u_fill'), this.fill * N.orbit); gl.uniform1f(U('u_spin'), s.spin); gl.uniform1f(U('u_act'), s.act); gl.uniform1f(U('u_big'), 1.0 + 0.35 * sm(40, 90, P.r)); gl.uniform1f(U('u_speed'), 1); s._bind(U, 'u_paper', 1, this.tex[0]); gl.bindVertexArray(this.gSmall.v); gl.drawElementsInstanced(gl.TRIANGLES, this.gSmall.n, gl.UNSIGNED_SHORT, 0, Math.round(this.many)); }
      if (this.more) this.more(c, common);
      gl.disable(gl.DEPTH_TEST); if (this.ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fr); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fb); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); } else { gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]); }
      gl.bindVertexArray(s.tri); return this.out;
    }
  }
  Pages.LEVEL = LEVEL; Pages.stage = stage; Pages.STAGE = STAGE; Pages.GLSL = { SEEN, RND }; Pages.read = read; L.EfaiPages = Pages; void mix;
})();
