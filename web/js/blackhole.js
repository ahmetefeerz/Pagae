/* Pagae 3.0 - the black hole behind Efai. The light paths are physics (Schwarzschild, Rs = 1; the same model as the owner's EfAi
 * app and efeerzurum.com.tr), the colours of the disk are art.
 *
 * Bending light is expensive, but the camera stands still: so every pixel's path is followed ONCE, when the size is known, and
 * stored (where the ray meets the disk the first and the second time, how fast that matter moves, which stars it ends at).
 * A frame then only looks the turning plasma up at those places: two texture reads per pixel, cheap on any phone. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {});
  const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
  const COMMON = `#version 300 es
precision highp float; precision highp int;
const float PERIOD = 90.0, R_IN = 3.0, R_OUT = 13.0, PI = 3.14159265;
`;
  const TRACE = COMMON + `
uniform vec2 u_size, u_center; uniform float u_scale, u_dist, u_incl, u_roll, u_stars;
layout(location=0) out vec4 h1; layout(location=1) out vec4 h2; layout(location=2) out vec4 sky;
float hash(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 hash3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float noise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y), mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z); }
vec3 stars(vec3 d){
  vec3 c = vec3(0.0);
  for (int l = 0; l < 3; l++) { float s = 46.0 + float(l) * 48.0; vec3 q = d * s + float(l) * 41.0, i = floor(q), h = hash3(i); float dist = length(fract(q) - (0.2 + 0.6 * h));
    float b = pow(hash(i + 17.0), 17.0 - float(l) * 4.0), r = max(0.05 + 0.10 * b, u_scale * s * 0.9); c += smoothstep(r, 0.0, dist) * (0.10 + 2.6 * b) * mix(vec3(0.66, 0.80, 1.0), vec3(1.0, 0.86, 0.72), h.z * h.z); }
  float m = noise(d * 2.2 + 3.0) * 0.6 + noise(d * 5.0) * 0.28 + noise(d * 11.0) * 0.12, band = exp(-pow(dot(d, normalize(vec3(0.35, 0.8, 0.45))), 2.0) * 5.0);
  return c * u_stars + vec3(0.020, 0.045, 0.115) * pow(m, 2.0) * (0.35 + 1.1 * band);
}
void main(){
  vec2 pc = (gl_FragCoord.xy - u_center) * u_scale; float cr = cos(u_roll), sr = sin(u_roll); pc = mat2(cr, -sr, sr, cr) * pc;
  vec3 cam = u_dist * vec3(0.0, sin(u_incl), cos(u_incl)), fw = -normalize(cam), rt = vec3(1.0, 0.0, 0.0), up = cross(rt, fw), rd = normalize(fw + rt * pc.x + up * pc.y);
  // a static observer at a finite distance: the tangential part of the direction is stretched by 1/sqrt(1 - Rs/r)
  vec3 e1 = cam / u_dist; float vr = dot(rd, e1); vec3 v = vr * e1 + (rd - vr * e1) / sqrt(1.0 - 1.0 / u_dist), L = cross(cam, v); float hh = dot(L, L), b = sqrt(hh), bc = 2.5980762;
  vec3 p = cam; vec4 a = vec4(0.0), c = vec4(0.0); int n = 0; bool fell = false;
  { float R = 18.0, va = dot(v, v), b0 = dot(p, v), q = b0 * b0 - va * (dot(p, p) - R * R); if (q > 0.0 && b0 < 0.0) p += v * ((-b0 - sqrt(q)) / va); else if (q <= 0.0) p += v * (-b0 / va); }
  float r2 = dot(p, p); vec3 g = -1.5 * hh * p / (r2 * r2 * sqrt(r2));
  for (int i = 0; i < 420; i++) {
    float r = length(p); if (r < 1.0 || (r < 2.7 && b < bc && dot(p, v) < 0.0)) { fell = true; break; }
    float dt = clamp(0.030 * r, 0.02, 0.6); vec3 vh = v + g * (0.5 * dt), q = p + vh * dt; float q2 = dot(q, q); vec3 gn = -1.5 * hh * q / (q2 * q2 * sqrt(q2)), w = vh + gn * (0.5 * dt);
    if (p.y * q.y < 0.0) { vec3 h = mix(p, q, p.y / (p.y - q.y)); float rr = length(h.xz);
      if (rr > R_IN * 0.9 && rr < R_OUT) { float om = sqrt(0.5 / (rr * rr * rr)), z = sqrt(max(1.0 - 1.5 / rr, 0.02)) / max(1.0 - om * L.y, 0.05); vec4 o = vec4(rr, h.x / rr, h.z / rr, z); if (n == 0) a = o; else if (n == 1) c = o; n++; } }
    p = q; v = w; g = gn; if (r > 18.5 && dot(p, v) > 0.0) break;
  }
  float px = u_scale * u_dist * 1.2, out_ = smoothstep(bc - px, bc + px, b);
  h1 = a; h2 = c; vec3 s = fell ? vec3(0.0) : stars(normalize(v)) * out_ * smoothstep(bc * 1.02, bc * 1.4, b);
  sky = vec4(sqrt(clamp(s, 0.0, 1.0)), smoothstep(bc * 1.01, bc * 1.18, b));
}`;
  const DRAW = COMMON + `
uniform sampler2D u_h1, u_h2, u_sky, u_noise; uniform float u_time, u_energy, u_warm, u_alpha, u_px; out vec4 o;
vec3 stops(float t, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e){ return t < 0.25 ? mix(a, b, t * 4.0) : t < 0.5 ? mix(b, c, t * 4.0 - 1.0) : t < 0.75 ? mix(c, d, t * 4.0 - 2.0) : mix(d, e, min(t * 4.0 - 3.0, 1.0)); }
vec4 disk(vec4 h, float lod){
  float r = h.x; if (r < 1.0) return vec4(0.0);
  float ph = atan(h.z, h.y) / (2.0 * PI), om = 1.7 * pow(r, -1.5) / (2.0 * PI), x = R_IN / r, u = log(r) * 0.62;   // Keplerian: the inner rings overtake the outer ones
  // left alone, that shear would wind the pattern up into ever finer rings: two copies, half a period apart, take turns
  float c0 = u_time / PERIOD, c1 = c0 + 0.5, k0 = fract(c0), k1 = fract(c1), w = 1.0 - abs(2.0 * k0 - 1.0);
  vec2 A = textureLod(u_noise, vec2(u + 0.37 * floor(c0), ph + om * PERIOD * (k0 - 0.35)), lod).rg, B = textureLod(u_noise, vec2(u + 0.5 + 0.37 * floor(c1), ph + om * PERIOD * (k1 - 0.35)), lod).rg;
  vec2 n = clamp(0.5 + ((A - 0.5) * w + (B - 0.5) * (1.0 - w)) / sqrt(w * w + (1.0 - w) * (1.0 - w)), 0.0, 1.0); float f = smoothstep(0.30, 0.86, n.r * 0.62 + n.g * 0.52);
  float T = 2.05 * pow(x, 0.75) * pow(max(1.0 - sqrt(x * 0.985), 0.0), 0.25), edge = smoothstep(R_IN * 0.9, R_IN * 1.12, r) * (1.0 - smoothstep(R_OUT * 0.55, R_OUT, r)), z = h.w, beam = z * z * z * z;
  float t = clamp(pow(T, 1.7) * mix(0.50, 0.98, f) * (0.42 + 0.50 * z), 0.0, 1.0);
  vec3 c = mix(stops(t, vec3(0.003, 0.010, 0.045), vec3(0.012, 0.055, 0.34), vec3(0.085, 0.31, 0.95), vec3(0.52, 0.77, 1.0), vec3(1.0, 0.99, 0.97)), stops(t, vec3(0.030, 0.004, 0.002), vec3(0.24, 0.022, 0.006), vec3(0.86, 0.20, 0.030), vec3(1.0, 0.62, 0.24), vec3(1.0, 0.97, 0.90)), u_warm);
  float a = clamp(edge * (0.16 + 0.86 * f), 0.0, 0.95); return vec4(c * (0.16 + 1.15 * T * T) * beam * (0.30 + 0.95 * f) * u_energy * a, a);
}
void main(){
  ivec2 q = ivec2(gl_FragCoord.xy); vec4 a = texelFetch(u_h1, q, 0), b = texelFetch(u_h2, q, 0), s = texelFetch(u_sky, q, 0);
  vec4 d = disk(a, u_px), e = disk(b, u_px + 1.0) * s.a; vec3 c = d.rgb + (1.0 - d.a) * (e.rgb + (1.0 - e.a) * s.rgb * s.rgb);
  c *= 1.05; c = clamp(c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0); c = pow(c, vec3(1.0 / 2.2)); float m = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); o = vec4(c * u_alpha + (m - 0.5) / 255.0, 1.0);
}`;
  /** streaks of plasma: two layers of noise, long along the orbit, closing on themselves around it */
  function plasma(W, H) {
    const d = new Uint8Array(W * H * 2), R = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 974634777); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }, sm = (t) => t * t * (3 - 2 * t);
    const lat = (u, v, nu, nv, s) => { const x = u * nu, y = v * nv, i = Math.floor(x), j = Math.floor(y), a = sm(x - i), b = sm(y - j), i0 = i % nu, i1 = (i + 1) % nu, j0 = j % nv, j1 = (j + 1) % nv; return (R(i0, j0, s) * (1 - a) + R(i1, j0, s) * a) * (1 - b) + (R(i0, j1, s) * (1 - a) + R(i1, j1, s) * a) * b; };
    for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x / W, v = y / H, w = u + 0.035 * (lat(u, v, 5, 9, 9) - 0.5); d[k++] = 255 * (0.5 * lat(w % 1, v, 14, 7, 1) + 0.3 * lat(w % 1, v, 37, 15, 2) + 0.2 * lat(w % 1, v, 88, 26, 3)); d[k++] = 255 * (0.55 * lat(w % 1, v, 52, 11, 4) + 0.45 * lat(w % 1, v, 121, 30, 5)); }
    return d;
  }
  function program(gl, vs, fs) {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('black hole: ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('black hole: ' + gl.getProgramInfoLog(p)); const u = {}; return { p, u: (n) => (n in u ? u[n] : (u[n] = gl.getUniformLocation(p, n))) };
  }
  /** view: cx, cy (centre, share of the canvas from the left / top), r (radius of the shadow, share of the smaller side), incl, roll (degrees), dist (Rs), warm 0..1, stars */
  const VIEW = { cx: 0.5, cy: 0.5, r: 0.16, incl: 9, roll: -9, dist: 30, warm: 0, stars: 1 };
  class BlackHole {
    constructor(canvas, view) {
      this.canvas = canvas; this.view = Object.assign({}, VIEW, view); this.energy = 1; this.want = 1; this.alpha = 1; this.t = 40; this.raf = 0; this.last = 0; this.fps = 30; this.cost = 0; this.lost = false;
      const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false }); if (!gl) throw new Error('no WebGL2');
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.stop(); }); canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this._init(); this.resize(true); this.draw(); if (this.onrestore) this.onrestore(); });
      this._init();
    }
    _init() {
      const gl = this.gl; if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('no float targets');
      this.trace = program(gl, VERT, TRACE); this.pass = program(gl, VERT, DRAW); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const n = this.noise = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, n); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texStorage2D(gl.TEXTURE_2D, 9, gl.RG8, 256, 256); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 256, gl.RG, gl.UNSIGNED_BYTE, plasma(256, 256)); gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      this.maps = null; this.w = this.h = 0;
    }
    /** follows the light for every pixel (once per size) */
    resize(force) {
      const gl = this.gl, c = this.canvas, w = Math.max(16, c.width), h = Math.max(16, c.height); if (this.lost || (!force && w === this.w && h === this.h)) return; this.w = w; this.h = h;
      if (this.maps) { this.maps.t.forEach((t) => gl.deleteTexture(t)); gl.deleteFramebuffer(this.maps.f); }
      const f = gl.createFramebuffer(), t = [gl.RGBA16F, gl.RGBA16F, gl.RGBA8].map((fmt, i) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, x); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0); return x; });
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]); this.maps = { f, t };
      const v = this.view, U = this.trace.u, rad = Math.PI / 180, shadow = 2.598 * Math.sqrt(1 - 1 / v.dist) / v.dist; this.scale = shadow / (v.r * Math.min(w, h)); gl.useProgram(this.trace.p);
      gl.uniform2f(U('u_size'), w, h); gl.uniform2f(U('u_center'), v.cx * w, (1 - v.cy) * h); gl.uniform1f(U('u_scale'), this.scale); gl.uniform1f(U('u_dist'), v.dist); gl.uniform1f(U('u_incl'), v.incl * rad); gl.uniform1f(U('u_roll'), v.roll * rad); gl.uniform1f(U('u_stars'), v.stars);
      // in bands, so that a slow phone does not hold the screen for the whole of it
      gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); const n = Math.max(1, Math.ceil(w * h / 90000)); for (let i = 0; i < n; i++) { const y = Math.floor(h * i / n); gl.scissor(0, y, w, Math.floor(h * (i + 1) / n) - y); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); } gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    draw() {
      const gl = this.gl; if (this.lost || !this.maps) return; const U = this.pass.u; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h); gl.useProgram(this.pass.p);
      [...this.maps.t, this.noise].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(U(['u_h1', 'u_h2', 'u_sky', 'u_noise'][i]), i); });
      gl.uniform1f(U('u_time'), this.t); gl.uniform1f(U('u_energy'), this.energy); gl.uniform1f(U('u_warm'), this.view.warm); gl.uniform1f(U('u_alpha'), this.alpha); gl.uniform1f(U('u_px'), Math.max(0, Math.log2(this.scale * this.view.dist * 256 * 0.16))); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    start() {
      if (this.raf || this.lost) return; this.last = 0; let prev = 0;
      const tick = (now) => { this.raf = requestAnimationFrame(tick); if (now - prev < 1000 / this.fps - 4) return; const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0; prev = this.last = now; this.energy += (this.want - this.energy) * (1 - Math.exp(-dt * 2.2)); this.t += dt * (0.55 + 0.9 * Math.max(0, this.energy - 1)); this.draw(); };
      this.raf = requestAnimationFrame(tick);
    }
    stop() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
    get running() { return !!this.raf; }
    destroy() { this.stop(); const x = this.gl.getExtension('WEBGL_lose_context'); if (x && !this.lost) x.loseContext(); this.lost = true; }
  }
  L.BlackHole = BlackHole;
})();
