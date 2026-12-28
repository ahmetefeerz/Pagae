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
 * How large paper may look (4.8): whatever the camera does, no page fills the screen. The book keeps its distance when one comes closer and at last steps
 * aside; small pages stop growing at a small share of the screen and fade before they reach the eye.
 * Without pages (4.8): paper = false. All of it is drawn into the hole; afterwards nothing of it is computed or drawn.
 * Lengths in M, the hole in the middle, z = its axis; everything is turned so that the camera stands at azimuth 0. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), DIR = 'assets/efai/', RAD = Math.PI / 180, TAU = 2 * Math.PI, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  /** fan: leaves of the book that are drawn one by one, from block to block; way, last: how long a sheet is on its way and in its spiral, counted in
   *  leaves; loose: sheets on their way (two of three leaves go): the same on every level, for they are what one sees. orbit: small pages; ms:
   *  samples for a point. Nothing is built anew when the level changes */
  const BOOK = { fan: 19, way: 44, last: 20, loose: 44 }, LEVEL = { ultra: { ...BOOK, orbit: 6400, ms: 4 }, high: { ...BOOK, orbit: 4200, ms: 4 }, balanced: { ...BOOK, orbit: 2800, ms: 2 }, performance: { ...BOOK, orbit: 1700, ms: 2 } };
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
  /** All sheets of the book and of the stream. One law of turning, one shape, and paper that never stretches: a sheet is a row of short straight pieces
   *  whose angles come from the law, so it bends but keeps its length. n is the number of a leaf, x = head - n its age counted in leaves.
   *
   *  In the book the bound edge stays in the gutter. A leaf lies on the right block, lifts at its free edge, stands, falls over with the free edge
   *  behind, and comes to rest on the left block. Every third leaf goes that way; it waits a moment until the two before it are out of its way.
   *  The other two are pulled: at REL the binding lets go and the sheet slides out of the gutter in the direction it stands in, shape and angle
   *  going on from exactly where they were. Only when its bound edge is higher than a standing leaf does it lean over and drift along the stream.
   *  Everything depends on head alone, so the same way leads back: when head goes down, sheets sink into the gutter and lie down on the block. */
  const LEAF_V = (head, q) => head + SEEN + RND + `
#define FAN ${q.fan.toFixed(1)}
#define WAY ${q.way.toFixed(1)}
#define LAST ${q.last.toFixed(1)}
#define REL -0.5
precision highp sampler2DArray;
in vec2 a_at; uniform sampler2DArray u_flap, u_flapN; uniform vec3 u_book, u_bx, u_by, u_bz, u_p0, u_p1, u_p2, u_p3; uniform float u_head, u_open, u_time, u_drop, u_front, u_spread, u_arc[17], u_pull, u_soft, u_room, u_gone, u_wild; uniform vec2 u_free; uniform vec4 u_join; uniform vec3 u_run, u_shift;
out vec3 v_p, v_n; out vec2 v_uv; out vec4 v_k; flat out float v_id;
/** how far a leaf of age x has turned: 0 on the right block, 1 on the left. u_soft: 1 = many leaves stand at a time; small = one leaf turns, the others
 *  lie, as when somebody reads */
float turned(float x, float third){ x /= u_soft; x -= third * 0.75 * exp(-(x - 0.1) * (x - 0.1) / 2.56); return 0.5 + 0.5 * tanh(x / 2.8); }
/** the angle of the paper at the distance s from the bound edge. At rest it is the measured surface of the block (book.py). A lifted leaf is held by the
 *  binding, so it leaves the gutter steeply and bends over; its free edge is ahead while it rises and behind while it falls */
float slope(float s, float q, float v){ float w = 4.0 * q * (1.0 - q), e = clamp(q + (0.38 * (1.0 - 2.0 * q) + 0.10 * v) * s * w, 0.0, 1.0), l = 36.0 * exp(-s * s / 0.0484), t = 1.0 - s, held = 44.0 * t * t * (1.0 - 2.0 * q) * smoothstep(0.0, 0.12, min(q, 1.0 - q)); return radians(mix(l, 180.0 - l, e) + held); }
void main(){
  float i = float(gl_InstanceID), n, x; bool fly = i >= FAN; if (fly) { float j = i - FAN; n = 3.0 * (floor((u_head - REL) / 3.0) - floor(j * 0.5)) + 1.0 - mod(j, 2.0); x = u_head - n; } else { n = floor(u_head) + 0.5 * (FAN - 1.0) - i; x = u_head - n; }
  float third = step(1.5, mod(n, 3.0)), k = x - REL; bool off = third < 0.5 && k > 0.0 && n >= u_free.x && n < u_free.y; /* u_free: only these leaves may leave the binding */ vec4 h = h4(mod(n, 4096.0) + 517.0), g = h4(mod(n, 4096.0) * 1.7 + 91.0); float v = a_at.y - 0.5, S = length(u_bx); v_uv = a_at; v_id = floor(h.x * 3.999);
  if (fly != off) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); v_p = v_n = vec3(0.0); v_k = vec4(0.0); return; }
  // how a sheet moves in the air, from the cloth solver. One wave runs through all of them: neighbours bend alike, so they never touch
  float fr = mod(u_time * 8.0 + n * 3.0, 64.0), f0 = floor(fr), f1 = mod(f0 + 1.0, 64.0); ivec2 at = ivec2(a_at * vec2(12.0, 16.0) + 0.5); vec3 s = mix(texelFetch(u_flap, ivec3(at, int(f0)), 0).xyz, texelFetch(u_flap, ivec3(at, int(f1)), 0).xyz, fr - f0); vec2 sn = mix(texelFetch(u_flapN, ivec3(at, int(f0)), 0).xy, texelFetch(u_flapN, ivec3(at, int(f1)), 0).xy, fr - f0);
  float q = off ? 0.4116 + 0.080 * (1.0 - exp(-k * 2.2)) : turned(x, third); float loose = off ? ease(1.5, 10.0, k) : 0.0, w4 = 4.0 * q * (1.0 - q); q += 0.010 * w4 * sin(u_time * 0.8 + n * 0.9) * (off ? exp(-k) : 1.0) * smoothstep(0.0, 0.2, w4);
  // the shape: 10 pieces from the bound edge to this point, and where the middle of the sheet is
  float u = mix(a_at.x, clamp(s.x + 0.5, -0.02, 1.02), loose), y = mix(v * 1.4, s.y, loose), leanTo = off ? ease(1.7, 12.0, k) : 0.0, mid = slope(0.5, q, 0.0), arc = mix(0.95, 0.35, ease(0.3, 0.9, k / WAY)), bow = ease(2.0, 8.0, k); vec2 b = vec2(0.0), m = vec2(0.0); float du = u * 0.1, th = 0.0;
  for (int j = 0; j < 11; j++) { float c = j < 10 ? (float(j) + 0.5) * du : u; th = slope(c, q, v); if (off) th = mix(th, mid + arc * (0.5 - c), bow); if (u_open < 0.999) th = mix(1.5708 + (th - 1.5708) * 0.06, th, u_open); if (j < 10) b += vec2(cos(th), sin(th)) * du; }
  if (off) for (int j = 0; j < 6; j++) { float c = (float(j) + 0.5) / 12.0, t = mix(slope(c, q, 0.0), mid + arc * (0.5 - c), bow); m += vec2(cos(t), sin(t)) / 12.0; }
  vec2 tan2 = vec2(cos(th), sin(th)), nor2 = vec2(-tan2.y, tan2.x), root = vec2(mix(0.004, -0.004, q), 0.047); float flap = off ? mix(0.16 * u * u, 0.75, ease(2.0, 14.0, k)) : 0.16 * u * u * w4 * u_open * (1.0 + 1.6 * u_pull * smoothstep(0.5, 0.95, w4)); vec3 X, XN;
  float inside = mix(0.34, 1.0, ease(0.0, 0.45, u)), burn = 0.0, gone = 0.0, sideA, sideB;
  // light between leaves: the narrower the gap to the neighbour, the less gets in
  { float ga = smoothstep(0.0, 0.17, turned(x + 1.0, step(1.5, mod(n - 1.0, 3.0))) - q), gb = smoothstep(0.0, 0.17, q - turned(x - 1.0, step(1.5, mod(n + 1.0, 3.0)))); float rim = u * u * u * 0.35; sideA = mix(0.40 + 0.60 * ga, 1.0, rim) * inside; sideB = mix(0.40 + 0.60 * gb, 1.0, rim) * inside; }
  if (!off) {
    vec2 z = root + b + nor2 * s.z * flap; X = u_book + z.x * u_bx + y * u_by + z.y * u_bz; vec3 nl = vec3(nor2.x, 0.0, nor2.y) + flap * (sn.x * vec3(tan2.x, 0.0, tan2.y) + vec3(0.0, sn.y, 0.0)); XN = normalize(nl.x * u_bx + nl.y * u_by + nl.z * u_bz); gone = 1.0 - u_drop;
  } else {
    // the way of its middle: u_run = steady pace, the jump out of the gutter, the acceleration towards the hole (in lengths of a page)
    float xw = min(k / WAY, 1.0), k2 = max(k - WAY, 0.0), yy = k2 / LAST, far = ease(0.10, 0.60, xw), sl = u_run.x * k * k / (k + 0.6) + u_run.y * ease(0.0, 2.4, k) + u_run.z * xw * xw * xw; vec3 c, T;
    if (k2 <= 0.0) { float at16 = clamp(sl / u_join.w, 0.0, 1.0) * 16.0; int i0 = int(min(floor(at16), 15.0)); float o = mix(u_arc[i0], u_arc[i0 + 1], at16 - float(i0)), r = 1.0 - o; c = r * r * r * u_p0 + 3.0 * r * r * o * u_p1 + 3.0 * r * o * o * u_p2 + o * o * o * u_p3; T = 3.0 * r * r * (u_p1 - u_p0) + 6.0 * r * o * (u_p2 - u_p1) + 3.0 * o * o * (u_p3 - u_p2); }
    else { float w0 = (u_run.x + 3.0 * u_run.z / WAY) * S / u_join.x, f = u_join.y + w0 * k2 + max(5.4 - w0 * LAST, 0.0) * yy * yy, r = u_join.x * (1.0 - 0.42 * yy * yy); c = vec3(cos(f) * r, sin(f) * r, u_join.z * (1.0 - yy * yy) * (1.0 - yy * yy)); T = vec3(-sin(f), cos(f), -0.02); }
    T = normalize(T); vec3 ex = u_bx / S, ey = u_by / S, ez = u_bz / S;
    vec2 slip = root + m + sl * vec2(cos(mid), sin(mid)) - vec2(0.15 * ease(0.0, 2.2, k), 0.547 + sl); c += (slip.x * u_bx + slip.y * u_bz) * (1.0 - ease(3.0, 10.0, k));
    c += u_shift * (1.0 - ease(0.0, 16.0, k)); /* the book is on its way: a sheet leaves it where it is now */
    c += ((h.xyz - 0.5) * vec3(1.0, 1.0, 1.3) + 0.35 * vec3(sin(u_time * 0.31 + h.x * 9.0), cos(u_time * 0.27 + h.y * 9.0), sin(u_time * 0.23 + h.z * 9.0))) * S * u_spread * mix(0.05, 0.30, far) * loose;
    // u_wild (the first opening): the sheets leave the file and tumble one by one; they get small sooner, so there is air between them
    float wk = u_wild * ease(1.2, 9.0, k); c += (h.wyz - 0.5) * vec3(2.6, 2.6, 2.2) * S * wk * (1.0 - 0.75 * ease(0.6, 1.0, xw)) + (g.x - 0.5) * 1.4 * S * wk * T;
    // it keeps the bearing it had in the book and leans over; far out it lies down into the plane of the disk
    float lean = mid - 0.80 * leanTo, into = ease(0.18, 0.80, xw); vec3 U = cos(lean) * ex + sin(lean) * ez, V = ey; U = normalize(mix(U, T, into)); V = mix(V, normalize(cross(vec3(0.0, 0.0, 1.0), T)), into); V = normalize(V - U * dot(U, V));
    float roll = loose * ((0.06 + 0.34 * far) * sin(n * 0.40 + u_time * 0.33) + (g.x - 0.5) * 1.1 * far * far), pitch = -0.42 * leanTo * (1.0 - into) + loose * ((0.05 + 0.40 * far) * sin(n * 0.31 - u_time * 0.27 + 1.0) + (g.w - 0.5) * 1.2 * far * far); roll += wk * ((g.y - 0.5) * 5.0 + sin(u_time * (0.5 + g.z) + g.w * 6.3) * 0.9); pitch += wk * ((h.w - 0.5) * 3.6 + cos(u_time * (0.4 + h.x) + h.y * 6.3) * 0.7); U = turn(U, V, roll); V = turn(V, U, pitch); vec3 W = cross(U, V);
    // the bent shape, turned so that its middle lies along U
    vec2 z = b - m; float cm = cos(mid), sm = sin(mid); vec2 l = vec2(z.x * cm + z.y * sm, z.y * cm - z.x * sm), t2 = vec2(tan2.x * cm + tan2.y * sm, tan2.y * cm - tan2.x * sm); l += vec2(-t2.y, t2.x) * s.z * flap; float size = mix(1.0, 0.17, ease(0.08, 0.92, xw)) * (1.0 - 0.55 * ease(0.2, 1.0, yy)) * (1.0 - ease(0.80, 1.0, yy)); size *= 1.0 - 0.52 * wk * (1.0 - ease(0.35, 0.9, xw));
    X = c + S * size * (U * l.x + W * l.y + V * y); vec3 nl = vec3(-t2.y, 0.0, t2.x) + min(flap, 1.0) * (sn.x * vec3(t2.x, 0.0, t2.y) + vec3(0.0, sn.y, 0.0)); XN = normalize(U * nl.x + V * nl.y + W * nl.z); float out1 = ease(0.0, 2.0, k); sideA = mix(sideA, 1.0, out1); sideB = mix(sideB, 1.0, out1); burn = ease(0.35, 0.95, yy);
    // sheets the measuring wave has reached, sheets that would stand before everything, and sheets that would look larger than u_room (share of the shorter side)
    float wave = ease(u_front, u_front - 7.0, length(X)); gone = max(gone, wave); burn = max(burn, sin(3.14159 * wave)); gone = max(gone, (1.0 - u_drop) * (1.0 - ease(2.0, 9.0, k))); float away = distance(X, eye()); gone = max(gone, 1.0 - ease(3.0, 8.0, away)); gone = max(gone, ease(u_room, u_room * 1.7, S * size * 1.4 / (away * u_px * min(u_size.x, u_size.y))) * ease(3.0, 9.0, k)); gone = max(gone, u_gone);
  }
  float far2, ok; vec3 dir = seen(X, far2, ok); gl_Position = gone > 0.985 ? vec4(2.0, 2.0, 2.0, 1.0) : place(dir, far2); v_p = X; v_n = XN; v_k = vec4(sideA, burn, ok * (1.0 - gone), sideB);
}`;
  const LEAF_F = (head, color) => head + LIT(color) + `
in vec3 v_p, v_n; in vec2 v_uv; in vec4 v_k; flat in float v_id; uniform sampler2D u_paper; uniform vec3 u_eyeAt; uniform float u_ms; out vec4 o;
void main(){
  float tile = gl_FrontFacing ? v_id : mod(v_id + 1.0, 4.0); vec2 uv = vec2(gl_FrontFacing ? v_uv.x : 1.0 - v_uv.x, 1.0 - v_uv.y); if (!gl_FrontFacing) uv.x = 1.0 - uv.x, uv.x = 1.0 - uv.x; uv = clamp(uv, 0.004, 0.996); vec4 t = texture(u_paper, (uv + vec2(mod(tile, 2.0), floor(tile / 2.0))) * 0.5);
  float cover = u_ms > 1.0 ? clamp((t.a - 0.5) / max(fwidth(t.a), 0.02) + 0.5, 0.0, 1.0) : step(0.5, t.a); cover *= v_k.z; if (cover < 0.02) discard;
  vec3 a = paint(t.rgb * t.rgb), n = normalize(v_n), e = normalize(u_eyeAt - v_p); float r = length(v_p), open = dot(n, e) < 0.0 ? v_k.w : v_k.x; vec3 l = -v_p / r; if (dot(n, e) < 0.0) n = -n; float nl = dot(n, l), front = max(nl, 0.0), back = max(-nl, 0.0), graze = pow(1.0 - abs(dot(n, e)), 4.0);
  vec3 H = lamp(r), warm = tint(mix(mix(vec3(1.0, 0.74, 0.48), vec3(1.0), u_mono), vec3(1.0, 0.86, 0.70), u_ice)); float up = toward(v_p); H *= up * 1.25; float key = 0.5 + 0.5 * dot(n, u_key); key = 0.13 + 1.05 * key * key * key; /* a wide soft light from the camera's side: paper is never black */
  vec3 c = a * (H * (front + 0.12) + H * back * 0.62 * warm * mix(1.0, a.r * 1.2, 0.5) + u_lamp.z * key * up * tint(mix(mix(vec3(1.0, 0.83, 0.62), vec3(0.97, 0.985, 1.0), u_mono), vec3(1.0, 0.90, 0.78), u_ice)) + u_lamp.w * heat(0.5)) * open;
  // light creeps through the thin torn rim
  vec2 rim = clamp(min(v_uv, 1.0 - v_uv), 0.0, 1.0); /* samples at the rim of a triangle can lie outside of it */ float thin = exp(-min(rim.x + (v_uv.x < 0.5 ? 1.0 : 0.0), rim.y) * 42.0); c += H * warm * a * thin * (0.55 + back) * 0.95 * open;
  c += H * graze * 0.10 * (front + back) * open; c += heat(0.72 + 0.25 * v_k.y) * v_k.y * v_k.y * 1.6; c = clamp(c, 0.0, 16.0); float vis = before(v_p, sign(u_eyeAt.z)); o = vec4(c * vis * u_bright, vis) * cover;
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
  float up = toward(v_p); vec3 H = lamp(r) * up * 1.25, K = up * u_lamp.z * tint(mix(mix(vec3(1.0, 0.83, 0.62), vec3(0.97, 0.985, 1.0), u_mono), vec3(1.0, 0.90, 0.78), u_ice)); float nl = max(dot(n, l), 0.0), nk = dot(n, u_key) * 0.5 + 0.5; nk = 0.11 + 0.95 * nk * nk * nk;
  // under the rising leaves it is darker
  float under = v_k.x > 0.5 ? mix(0.42, 1.0, smoothstep(0.35, 1.0, v_k.y)) : 1.0; vec3 h1 = normalize(l + e), h2 = normalize(u_key + e); float f = 0.04 + 0.96 * pow(1.0 - max(dot(n, e), 0.0), 5.0) * (1.0 - rough * 0.7);
  vec3 c = a * (H * (nl + 0.10) + K * nk + u_lamp.w * heat(0.5)) * ao * under; c += (H * nl * ggx(max(dot(n, h1), 0.0), rough) + K * max(dot(n, u_key), 0.0) * ggx(max(dot(n, h2), 0.0), rough) * 0.6) * (0.035 + f * 0.30) * ao * under; c += H * f * 0.05 * ao;
  c = clamp(c, 0.0, 16.0); float vis = before(v_p, sign(u_eyeAt.z)); o = vec4(c * vis * u_bright, vis) * v_k.z;
}`;
  const SWARM_V = (head) => head + SEEN + RND + `
in vec2 a_at; uniform float u_az, u_time, u_count, u_fill, u_front, u_spin, u_act, u_dpr, u_big, u_speed, u_memo, u_fall, u_most; uniform vec4 u_way, u_stir; uniform vec3 u_hand; out vec3 v_p, v_n; out vec2 v_uv; out vec4 v_k; flat out vec2 v_id;
void main(){
  // 4.7, told by efworld.js. u_way: pulled in, wider, tidier, pages kept for this talk; u_stir: strays, a change of lanes, a ring of light [ln r, strength]; u_hand: a finger (x, y, strength).
  // The pace of a page follows from the orbit it has at rest, so none of this ever makes it jump. The first twelve are the kept ones: one ring, evenly spaced
  float i = float(gl_InstanceID - 12); bool kept = i < 0.0; vec4 h = h4(i + 3.0), g = h4(i * 1.31 + 777.0), w = h4(i * 2.17 + 4001.0);
  // lanes: pages keep company, with gaps in between; a tenth of them strays far from the plane
  float lane = floor(h.x * 13.0), r = 6.6 + 29.0 * pow((lane + 0.5 + (0.8 * (h.y - 0.5) + 0.25 * (h.z - 0.5)) * (1.0 - 0.72 * u_way.z)) / 13.0, 1.45), sp = 3.2 / (r * sqrt(r) + u_spin) * u_speed, f0 = h.z * 6.28318, f = f0 + 0.35 * sin(f0 * 3.0 + lane * 2.1), inc = (w.x - 0.5) * (w.y > 0.90 ? 1.25 : 0.30) + (w.x > 0.5 ? 0.05 : -0.05), node = w.z * 6.28318 + lane * 0.7; if (kept) { r = 10.4; sp = 3.2 / (r * sqrt(r) + u_spin); f = f0 = (i + 12.0) * 2.39996 + u_memo; inc = 0.24; node = u_memo * 1.7; }
  else { inc *= 1.0 - 0.72 * u_way.z; inc += u_stir.x * (w.y > 0.86 ? 0.75 : 0.0) * sin(h.w * 40.0); }
  f += sp * u_time; if (!kept) { r *= 1.0 + 0.20 * (u_way.y - 0.15); r += u_stir.y * 2.6 * sin(lane * 2.1 + h.w * 5.0) * step(0.55, g.x); r = mix(r, 5.9 + (r - 5.9) * (0.62 - 0.34 * h.w), u_way.x); }
  // drawn in, all of them (4.8): the inner ones first, slowly, then faster and faster, around the hole and down
  float fl = 0.0; if (u_fall > 0.0) { fl = clamp((u_fall - 0.40 * smoothstep(6.0, 38.0, r) - 0.18 * h.y) / 0.42, 0.0, 1.0); r = 1.8 + (r - 1.8) * pow(1.0 - fl * fl, 0.67); f += 1.9 * fl * fl + 4.2 * fl * fl * fl * fl * fl; inc *= 1.0 - 0.75 * fl; }
  float ring = (log(r) - u_stir.z) / 0.13; ring = u_stir.w * exp(-ring * ring); float q = f - node; vec3 c = r * vec3(cos(q), sin(q) * cos(inc), sin(q) * sin(inc)); float nd = node - u_az, cn = cos(nd), sn = sin(nd); c = vec3(cn * c.x - sn * c.y, sn * c.x + cn * c.y, c.z); c.z += kept ? 0.0 : (1.0 - fl) * (g.w - 0.5) * 0.5 * (1.0 - 0.7 * u_way.z) + ring * 0.8 * (h.y - 0.3);
  float grow = smoothstep(g.z, g.z + 0.04, u_fill * 1.05), wave = ease(u_front, u_front - 5.0, r), size = mix(0.10, 0.36, g.x * g.x * g.x) * (w.w > 0.97 ? 2.2 : 1.0) * mix(1.0, 0.80, smoothstep(12.0, 34.0, r)) * u_big * grow * smoothstep(0.0, 0.10, 1.0 - wave); if (kept) size = 0.40 * u_big * ease(i + 12.0, i + 13.0, u_way.w) * smoothstep(0.0, 0.10, 1.0 - wave) * step(0.01, u_fill);
  // never large on the screen: it grows up to u_most of the shorter side and no further, and what would have been far larger fades
  size *= 1.0 - smoothstep(0.90, 1.0, fl); float over = size * 1.4 / (max(distance(c, eye()), 0.5) * u_px * min(u_size.x, u_size.y)) / u_most; size *= tanh(over) / max(over, 1e-3);
  // it turns around itself, each around another axis
  vec3 ax = normalize(g.xyz - 0.5 + 1e-3); float an = u_time * (0.35 + 1.1 * h.w) * (g.y > 0.5 ? 1.0 : -1.0) + h.y * 40.0; vec3 U = turn(normalize(cross(ax, vec3(0.3, 0.2, 0.93))), ax, an), W = normalize(turn(cross(U, ax), U, 0.6 * sin(an * 0.7))), V = cross(W, U); float x = a_at.x - 0.5, y = a_at.y - 0.5, bend = 0.55 * sin(u_time * (0.8 + g.w) + h.x * 30.0) + 0.5 * (g.z - 0.5);
  vec3 X = c + size * (U * x + V * y * 1.4 + W * bend * (x * x - 0.08) * 1.9); if (fl > 0.0) { vec3 up = c / r; X += up * dot(X - c, up) * 2.4 * smoothstep(9.0, 2.5, r) * fl; } v_n = normalize(W - U * bend * 3.8 * x); float far, ok, farC, okC; vec3 d = seen(X, far, ok), dc = seen(c, farC, okC);
  // behind the hole the bending of light draws a page out into a long blade: its corners stay near its middle
  { vec3 off = d - dc; float l = length(off), top = 1.25 * size / farC; if (l > top) d = normalize(dc + off * (top / l)); } gl_Position = size < 0.004 || ok < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : place(d, far);
  if (u_hand.z > 0.001) { vec2 to = gl_Position.xy / gl_Position.w - u_hand.xy, k = vec2(u_size.x / u_size.y, 1.0); float l = length(to * k); gl_Position.xy += to / max(l, 0.02) * gl_Position.w * u_hand.z * 0.11 * exp(-l * l * 16.0) * (g.y > 0.88 ? -1.5 : 1.0); }   // most make room for the finger, a few come along
  vec3 vel = normalize(cross(vec3(0.0, 0.0, 1.0), c)); float beta = 1.0 / sqrt(max(r - 2.0, 2.0)), to = dot(vel, normalize(eye() - c)), dop = pow(sqrt(1.0 - beta * beta) / (1.0 - beta * to), 3.0), near = smoothstep(2.4, 6.0, far) * (1.0 - smoothstep(1.8, 4.2, over)); if (fl > 0.0) dop *= mix(1.0, sqrt(clamp(1.0 - 2.0 / r, 0.0, 1.0)), fl);
  v_p = X; v_uv = a_at; v_k = vec4(dop, sin(3.14159 * wave) + (w.w < 0.045 ? 0.55 : 0.0) * (0.6 + 0.4 * sin(u_time * 0.9 + h.y * 20.0)) * grow + u_act * 0.25 * step(0.85, g.y) + ring * 0.9 + 0.5 * sin(3.14159 * fl) * step(0.4, g.x) + (kept ? 0.42 + 0.10 * sin(u_time * 0.6 + i) : 0.0), ok * near, size * 0.9 / (far * u_px)); v_id = vec2(floor(h.w * 3.999), g.y);
}`;
  const SWARM_F = (head, color) => head + LIT(color) + `
in vec3 v_p, v_n; in vec2 v_uv; in vec4 v_k; flat in vec2 v_id; uniform sampler2D u_paper; uniform vec3 u_eyeAt; out vec4 o;
void main(){
  vec4 t = texture(u_paper, (clamp(v_uv, 0.02, 0.98) + vec2(mod(v_id.x, 2.0), floor(v_id.x / 2.0))) * 0.5); float cover = v_k.z * (v_k.w > 9.0 ? smoothstep(0.35, 0.65, t.a) : 1.0); if (cover < 0.02) discard;
  vec3 a = paint(t.rgb * t.rgb), n = normalize(v_n), e = normalize(u_eyeAt - v_p); float r = length(v_p); vec3 l = -v_p / r; if (dot(n, e) < 0.0) n = -n; float nl = dot(n, l), front = max(nl, 0.0), back = max(-nl, 0.0); vec3 H = lamp(r) * v_k.x * min(1.5, pow(16.0 / r, 1.1)), warm = tint(mix(mix(vec3(1.0, 0.74, 0.48), vec3(1.0), u_mono), vec3(1.0, 0.86, 0.70), u_ice));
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
  const STAGE = { tall: { r: 58, incl: 13, fov: 42, cx: 0.5, cy: 0.27, at: [0.49, 0.675], far: 19, size: 3.75, rise: 1.05, yaw: -0.05, roll: 0.25 }, wide: { r: 58, incl: 13, fov: 40, cx: 0.60, cy: 0.40, at: [0.23, 0.70], far: 20, size: 3.6, rise: 1.05, yaw: -0.05, roll: 0.25 } };
  function stage(w, h, over) {
    const s = Object.assign({}, STAGE[w > h ? 'wide' : 'tall'], over), k = Math.min(w, h) / (2 * Math.tan(s.fov * RAD / 2)), x = Math.sin(s.incl * RAD), c = Math.cos(s.incl * RAD), eye = mul([c, 0, x], s.r), F = [-c, 0, -x], tip = s.tip || 0 /* the camera leans */, R = around([0, 1, 0], [c, 0, x], tip), U = around([-x, 0, c], [c, 0, x], tip), d = unit(add(add(F, R, (s.at[0] - s.cx) * w / k), U, -(s.at[1] - s.cy) * h / k)), p = add(eye, d, s.far);
    // rise: how far it lies back (0: it looks at the camera, 1.57: one sees its edge), then turned on its back and leaned in the picture
    let Z = unit(add(mul(d, -Math.cos(s.rise)), U, Math.sin(s.rise))), Y = unit(add(U, Z, -dot(U, Z))); Y = around(Y, Z, s.yaw); Y = around(Y, d, s.roll); Z = around(Z, d, s.roll); const X = cross(Y, Z); return { p, X, Y, Z, size: s.size, R, U, F, deep: dot(add(p, eye, -1), F) };
  }

  /** away: how far the book itself is on its way into the hole · fall: the small pages · loose: how freely the book floats · soft: see turned() · to: from this leaf on none leaves the book */
  const MOST = 0.032, QUIET = { away: 0, fall: 0, loose: 0, wild: 0, bow: 0, soft: 1, to: 1e9 };

  class Pages {
    /** s: the Space it belongs to; prog: its program maker; head, color: shader text shared with it */
    constructor(s, kit) {
      this.s = s; this.kit = kit; this.gl = s.gl; this.ok = false; this.set = { book: 1, stream: 1, orbit: 1, pace: 1, orbitPace: 1, spread: 1, lamp: 1, pull: 0, wide: 0.15, order: 0, kept: 0, memo: 0, stray: 0, move: 0, wave: 0, waveK: 0, hand: [0, 0, 0] }; this.now = { book: 0, stream: 0, orbit: 0 }; this.open = 1; this.front = -20; this.fill = 1; this.first = -1e6; /* leaves before this one stay in the binding */ this.head = 40; this.clock = 0; this.orbitT = 300; this.extra = false; /* the lines of the simulation are drawn into this layer too */ this.lag = null; this.sink = true; this.tall = null; this.level = s.level; this.there = 1; /* paper: are there to be pages at all? left: how far they are on their way into the hole; born: how far they are back */ this.paper = true; this.left = 0; this.born = 1; this.tell = Object.assign({}, QUIET); /* what a story asks for (eftale.js) */
      this.ready = load().then((f) => { if (s.gone) return false; this.data = f; return this.build(); });
    }
    get q() { return LEVEL[this.level]; }
    /** how many small pages there are to be: the level, less what the scene leaves out just now, times what the reader wants */
    get most() { return Math.min(LEVEL.ultra.orbit, this.q.orbit * (1 - 0.5 * (this.s.wantCut || 0)) * (this.set.many === undefined ? 1 : this.set.many)); }
    /** the programs first, and nothing else until the driver has finished them: any question to it in between would wait for them */
    build() {
      const gl = this.gl, { program, linked, HEAD, COLOR } = this.kit, q = this.q; if (this.s.lost) return Promise.resolve(false); this.ok = false; const V = (t) => t.replace(/^#version.*\n/, '#version 300 es\n');
      this.pLeaf = program(gl, V(LEAF_V(HEAD, q)), LEAF_F(HEAD, COLOR), ['a_at']); this.pBook = program(gl, BOOK_V(HEAD), BOOK_F(HEAD, COLOR), ['a_pos', 'a_shut', 'a_n', 'a_t', 'a_uv']); this.pSwarm = program(gl, SWARM_V(HEAD), SWARM_F(HEAD, COLOR), ['a_at']);
      const mine = [this.pLeaf, this.pBook, this.pSwarm]; return linked(gl, mine).then(() => { if (this.s.lost || this.s.gone || this.pLeaf !== mine[0]) return this.ok; for (const p of mine) p.check(); this.fillUp(); return (this.ok = true); });
    }
    /** shapes and pictures of the book and the pages */
    fillUp() {
      const gl = this.gl, [bk, fl, paper, skin, relief] = this.data;
      this.bufs = []; const buf = (t, d) => { const b = gl.createBuffer(); this.bufs.push(b); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; }, grid = (c, r) => { const v = gl.createVertexArray(), p = [], x = []; for (let j = 0; j < r; j++) for (let i = 0; i < c; i++) p.push(i / (c - 1), j / (r - 1)); for (let j = 0; j < r - 1; j++) for (let i = 0; i < c - 1; i++) { const a = j * c + i; x.push(a, a + 1, a + c + 1, a, a + c + 1, a + c); } gl.bindVertexArray(v); buf(gl.ARRAY_BUFFER, new Float32Array(p)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(x)); return { v, n: x.length }; };
      this.gLeaf = grid(13, 17); this.gSmall = grid(4, 2); const b = read.book(bk), v = gl.createVertexArray(); gl.bindVertexArray(v); buf(gl.ARRAY_BUFFER, b.pos); for (const [i, o] of [[0, 0], [1, 8]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.SHORT, true, 16, o); } buf(gl.ARRAY_BUFFER, b.dir); for (const [i, o] of [[2, 0], [3, 4]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.BYTE, true, 8, o); } buf(gl.ARRAY_BUFFER, b.uv); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 2, gl.UNSIGNED_SHORT, true, 0, 0); buf(gl.ELEMENT_ARRAY_BUFFER, b.ix); this.gBook = { v, n: b.m }; gl.bindVertexArray(null);
      const tex = (t, min, mag, f) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(t, x); gl.texParameteri(t, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(t, gl.TEXTURE_MAG_FILTER, mag); gl.texParameteri(t, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(t, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); f(); return x; }, img = (im) => tex(gl.TEXTURE_2D, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameterf(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, 4); });
      const f = read.flap(fl), A = gl.TEXTURE_2D_ARRAY; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); this.tex = [img(paper), img(skin), img(relief), tex(A, gl.NEAREST, gl.NEAREST, () => gl.texImage3D(A, 0, gl.RGBA16F, f.c, f.r, f.n, 0, gl.RGBA, gl.FLOAT, f.pos)), tex(A, gl.NEAREST, gl.NEAREST, () => gl.texImage3D(A, 0, gl.RG8_SNORM, f.c, f.r, f.n, 0, gl.RG, gl.BYTE, f.nor))]; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      this.made = this.level; this.w = 0; if (gl.getError() && !gl.isContextLost()) console.info('Efai pages: a graphics error while building');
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
    /** pages, or none: they are drawn into the hole, or they gather again. now: without the way there */
    setPaper(on, now) { if (this.paper === !!on) return; this.paper = !!on; if (now) { this.left = on ? 0 : 1; this.born = 1; } }
    get hidden() { return !this.paper && this.left >= 1; }
    /** how much of the book is there for this camera: it steps aside when the camera is about to pass it. The camera stands at azimuth 0 */
    _depth() { const st = this.st, P = this.s.pose, x = P.incl * RAD, F = [-Math.cos(x), 0, -Math.sin(x)], p = spinZ(st.p, (this.lag === null ? P.az : this.lag) - P.az); return { F, d: (dot(p, F) + P.r) / st.deep }; }
    /** time goes on. dt in seconds; set.pace: leaves (below 0 they go back into the book), set.orbitPace: small pages */
    step(dt) {
      const S = this.set, N = this.now, k = 1 - Math.exp(-dt * 1.6); for (const n of ['book', 'stream', 'orbit']) { N[n] += (S[n] - N[n]) * k; if (Math.abs(N[n] - S[n]) < 0.004) N[n] = S[n]; } if (!this.paper) this.left = Math.min(1, this.left + dt / 2.3); else if (this.left >= 1) { this.left = 0; this.born = 0; N.book = N.stream = 0; } else if (this.left > 0) this.left = Math.max(0, this.left - dt / 1.1); if (this.born < 1) this.born = Math.min(1, this.born + dt / 2.6); const p = S.pace + (S.pace > 0 ? 9 * this.left : 0), most = this.most; this.many = this.many ? this.many + (most - this.many) * (1 - Math.exp(-dt * 1.8)) : most; this.clock += dt * (0.4 + 0.6 * Math.min(Math.abs(p), 2.5)); this.head += dt * 0.72 * p * (this.open > 0.6 ? 1 : 0); this.orbitT += dt * S.orbitPace; this.kept = (this.kept || 0) + (S.kept - (this.kept || 0)) * (1 - Math.exp(-dt * 0.9));
      const az = this.s.pose.az; if (this.lag === null) this.lag = az; else if (this.hold) this.lag = this.hold === 'free' ? this.lag : az; else { const d = az - this.lag, lim = 0.16; this.lag += d * (1 - Math.exp(-dt * 0.55)); if (az - this.lag > lim) this.lag = az - lim; if (az - this.lag < -lim) this.lag = az + lim; }
    }
    /** any of it to be seen? */
    get on() { return this.ok && (this.extra || !this.hidden && (this.now.book > 0.004 || this.now.stream > 0.004 || this.now.orbit > 0.004)); }
    /** everything is at its goal at once (for a still picture) */
    settle() { this.left = this.paper ? 0 : 1; this.born = 1; this.many = this.most; this.kept = this.set.kept; Object.assign(this.now, { book: this.set.book, stream: this.set.stream, orbit: this.set.orbit }); if (!this.hold) this.lag = this.s.pose.az; }
    /** the length of the curve p0 .. p3, and in arc[] which of its numbers belongs to each sixteenth of the length: so sheets move at an even pace */
    way(p0, p1, p2, p3) {
      const N = 64, d = this.arcs || (this.arcs = new Float32Array(N + 1)), arc = this.arc || (this.arc = new Float32Array(17)); let a = p0[0], b = p0[1], c = p0[2]; for (let i = 1; i <= N; i++) { const t = i / N, r = 1 - t, A = r * r * r, B = 3 * r * r * t, C = 3 * r * t * t, D = t * t * t, x = A * p0[0] + B * p1[0] + C * p2[0] + D * p3[0], y = A * p0[1] + B * p1[1] + C * p2[1] + D * p3[1], z = A * p0[2] + B * p1[2] + C * p2[2] + D * p3[2]; d[i] = d[i - 1] + Math.hypot(x - a, y - b, z - c); a = x; b = y; c = z; }
      for (let i = 1, j = 0; i <= 16; i++) { const g = d[N] * i / 16; while (j < N - 1 && d[j + 1] < g) j++; arc[i] = (j + clamp((g - d[j]) / (d[j + 1] - d[j] || 1), 0, 1)) / N; } return d[N];
    }
    draw(c, matter) {
      const gl = this.gl, s = this.s, w = s.w, h = s.h, q = this.q, P = c.P, G = this.tell, none = this.hidden; let N = this.now; if (s.lost || !this.ok) return null; this.size(w, h); const key = w + 'x' + h; if (this.tall !== key) { this.tall = key; this.st = stage(w, h, this.over); }
      // the camera comes closer: the book draws back before it, so that it never looks more than a little larger than in its own picture; then it sinks away
      const deep = this._depth(), keep = deep.d >= 1 ? 0 : this.st.deep * (0.86 + 0.14 * Math.exp((deep.d - 1) / 0.14) - deep.d); this.there = sm(0.06, 0.36, deep.d) * (1 - sm(0.90, 0.985, Math.max(G.away, Math.pow(this.left, 2.2)))); N = { book: none ? 0 : N.book * this.there, stream: none ? 0 : N.stream, orbit: none ? 0 : N.orbit };
      // the book in the frame of the camera: it stays behind a little when the camera turns, and floats
      const T = this.clock, st = this.st, da = (this.lag === null ? P.az : this.lag) - P.az, lo = G.loose, bob = 0.10 * st.size * (1 + 2.2 * lo) * Math.sin(T * 0.42), lean = 0.045 * (1 + 3.4 * lo) * Math.sin(T * 0.31 + 1), nod = 0.035 * (1 + 3 * lo) * Math.sin(T * 0.37) - 0.30 * lo, shut = 1 - this.open; let X = st.X, Y = st.Y, Z = st.Z; const tw = (v) => around(around(v, st.Y, lean - shut * 1.15), st.X, nod + shut * 0.30); X = spinZ(tw(X), da); Y = spinZ(tw(Y), da); Z = spinZ(tw(Z), da); let at = spinZ(add(add(st.p, st.U, bob + 0.30 * st.size * lo - (1 - N.book) * st.size * 0.8 * (this.sink ? 1 : 0)), st.F, shut * 1.5 + st.size * 0.5 * lo), da), sz = st.size; if (keep) at = add(at, deep.F, keep);
      // the way of the pages: out of the book, once around the edge, into the orbit on the side that comes towards the camera
      const rj = 14.5, fj = -0.62 + da * 0.6, J = [rj * Math.cos(fj), rj * Math.sin(fj), 1.1 * (P.incl < 0 ? -1 : 1)], tj = [-Math.sin(fj), Math.cos(fj), 0], p0 = add(at, Z, 0.547 * sz), rt = spinZ(st.R, da), p1 = add(add(p0, Z, 4.2 * sz), rt, (1.2 + G.bow) * sz), p2 = add(add(J, tj, -17), [0, 0, 1], -1.5), len1 = this.way(p0, p1, p2, J) / sz, run = 0.25, pop = 0.60, rush = Math.max(0, len1 - pop - run * q.way * q.way / (q.way + 0.6)), whole = pop + rush + run * q.way * q.way / (q.way + 0.6);
      // the book itself is drawn in (4.8): the way of its pages, once around the hole and down, tumbling, and drawn out by the tide
      const go = Math.max(G.away, Math.pow(this.left, 2.2)); let shift = [0, 0, 0]; if (go > 0 && N.book > 0) {
        const cut = 0.62; let pos, turnZ = 0; if (go < cut) { const a16 = go / cut * 16, i = Math.min(15, Math.floor(a16)), o = mix(this.arc[i], this.arc[i + 1], a16 - i), q1 = 1 - o; pos = add(add(add(mul(p0, q1 * q1 * q1), p1, 3 * q1 * q1 * o), p2, 3 * q1 * o * o), J, o * o * o); }
        else { const y = (go - cut) / (1 - cut), r = 1.9 + (rj - 1.9) * Math.pow(1 - y * y, 0.67), f = fj + 1.5 * y + 3.4 * y * y * y; turnZ = f - fj; pos = [r * Math.cos(f), r * Math.sin(f), J[2] * (1 - y) * (1 - y)]; }
        const far = len(pos), up = unit(pos), tide = 1 - sm(3.5, 14, far), ax = unit(add(add(mul(X, 0.45), Y, 0.85), Z, 0.25)), an = 0.5 * go + 3.6 * go * go, bend = (v) => { v = spinZ(around(v, ax, an), turnZ); const k = dot(v, up); return add(mul(v, 1 - 0.45 * tide), up, k * (0.45 + 1.7) * tide); };
        X = bend(X); Y = bend(Y); Z = bend(Z); sz *= (1 - 0.50 * (1 - sm(6, 24, far))) * (1 - 0.30 * sm(0.12, 0.6, go)) * (1 - 0.55 * sm(0.74, 1, go)); at = add(pos, Z, -0.547 * sz); shift = add(pos, p0, -1);
      }
      const eye = [P.r * c.s, 0, P.r * c.x], cam = c.m, kd = unit([-0.62, -0.62, 0.48]), kl = [cam[0] * kd[0] + cam[3] * kd[1] * -1 - cam[6] * kd[2], cam[1] * kd[0] + cam[4] * kd[1] * -1 - cam[7] * kd[2], cam[2] * kd[0] + cam[5] * kd[1] * -1 - cam[8] * kd[2]], keyL = unit([kl[0] * c.s + kl[1] * c.x, kl[2], kl[0] * c.x - kl[1] * c.s]); const dpr = Math.max(1, Math.min(w, h) / 400);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND);
      const common = (p) => { gl.useProgram(p.p); const U = p.u; s._cam(U, c, w, h); gl.uniform2f(U('u_size'), w, h); gl.uniform1f(U('u_lens'), s.lens); gl.uniform1f(U('u_mono'), s.mono * (1 - s.glass)); gl.uniform1f(U('u_ice'), s.ice); gl.uniform1f(U('u_own'), s.own); gl.uniform3fv(U('u_pal[0]'), s.pal); gl.uniform3f(U('u_eyeAt'), ...eye); s._bind(U, 'u_matter', 0, matter); gl.uniform4f(U('u_lamp'), 3.1 * this.set.lamp * (1 + 0.8 * s.pulse), 0.75, 0.92, 0.02); gl.uniform3f(U('u_key'), ...keyL); gl.uniform1f(U('u_bright'), 1); gl.uniform4f(U('u_from'), ...at, sz); gl.uniform1f(U('u_time'), T); gl.uniform1f(U('u_open'), this.open); gl.uniform1f(U('u_front'), this.front); return U; };
      const book = (U) => { gl.uniform3f(U('u_book'), ...at); gl.uniform3f(U('u_bx'), ...mul(X, sz)); gl.uniform3f(U('u_by'), ...mul(Y, sz)); gl.uniform3f(U('u_bz'), ...mul(Z, sz)); };
      const sheets = this.sheets = (U) => { gl.uniform3f(U('u_p0'), ...p0); gl.uniform3f(U('u_p1'), ...p1); gl.uniform3f(U('u_p2'), ...p2); gl.uniform3f(U('u_p3'), ...J); gl.uniform4f(U('u_join'), rj, fj, J[2], whole); gl.uniform3f(U('u_run'), run, pop, rush); gl.uniform1fv(U('u_arc[0]'), this.arc); gl.uniform1f(U('u_pull'), this.set.pull || 0); gl.uniform1f(U('u_head'), this.head); gl.uniform2f(U('u_free'), this.first, G.to); gl.uniform1f(U('u_soft'), G.soft); gl.uniform1f(U('u_wild'), G.wild); gl.uniform3f(U('u_shift'), ...shift); gl.uniform1f(U('u_room'), mix(0.10, 0.42, this.there)); gl.uniform1f(U('u_gone'), sm(0.62, 0.95, this.left)); gl.uniform1f(U('u_drop'), N.book); gl.uniform1f(U('u_spread'), this.set.spread); };
      if (N.book > 0.004) { const U = common(this.pBook); book(U); gl.uniform1f(U('u_drop'), N.book); s._bind(U, 'u_skin', 1, this.tex[1]); s._bind(U, 'u_relief', 2, this.tex[2]); gl.bindVertexArray(this.gBook.v); gl.drawElements(gl.TRIANGLES, this.gBook.n, gl.UNSIGNED_SHORT, 0); }
      if (N.book > 0.004 || (N.stream > 0.004 && this.front < 60)) {
        const U = common(this.pLeaf); book(U); const arr = (n, i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.uniform1i(U(n), i); }; s._bind(U, 'u_paper', 1, this.tex[0]); arr('u_flap', 3, this.tex[3]); arr('u_flapN', 4, this.tex[4]); sheets(U); gl.uniform1f(U('u_ms'), this.ms);
        if (this.ms) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.bindVertexArray(this.gLeaf.v); gl.drawElementsInstanced(gl.TRIANGLES, this.gLeaf.n, gl.UNSIGNED_SHORT, 0, N.stream > 0.004 ? Math.round(q.fan + q.loose * N.stream) : q.fan); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      }
      if (N.orbit > 0.004 && this.front < 45) { const U = common(this.pSwarm); gl.uniform1f(U('u_time'), this.orbitT); gl.uniform1f(U('u_az'), P.az % TAU); gl.uniform1f(U('u_fill'), this.fill * N.orbit * this.born); gl.uniform1f(U('u_fall'), Math.max(G.fall, this.left)); gl.uniform1f(U('u_most'), MOST); gl.uniform1f(U('u_spin'), s.spin); gl.uniform1f(U('u_act'), s.act); gl.uniform1f(U('u_big'), 1.0 + 0.35 * sm(40, 90, P.r)); gl.uniform1f(U('u_speed'), 1); { const S = this.set; gl.uniform4f(U('u_way'), S.pull, S.wide, S.order, this.kept || 0); gl.uniform4f(U('u_stir'), S.stray, S.move, S.wave, S.waveK); gl.uniform1f(U('u_memo'), S.memo); gl.uniform3f(U('u_hand'), ...S.hand); } s._bind(U, 'u_paper', 1, this.tex[0]); gl.bindVertexArray(this.gSmall.v); gl.drawElementsInstanced(gl.TRIANGLES, this.gSmall.n, gl.UNSIGNED_SHORT, 0, 12 + Math.round(this.many)); }
      if (this.more) this.more(c, common);
      gl.disable(gl.DEPTH_TEST); if (this.ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fr); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fb); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); } else { gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]); }
      gl.bindVertexArray(s.tri); return this.out;
    }
  }
  Pages.MOST = MOST; Pages.QUIET = QUIET; Pages.LEVEL = LEVEL; Pages.stage = stage; Pages.STAGE = STAGE; Pages.GLSL = { SEEN, RND, LEAF_V }; Pages.read = read; L.EfaiPages = Pages; void mix;
})();
