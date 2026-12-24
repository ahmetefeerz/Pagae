/* The moving and still scenes of the sample book. Runs in a page made by pictures.js; nothing here ships with the app.
 * What is computed and what is drawn freely is said at each scene (and in the book's own notes). */
(() => {
  'use strict';
  const HEAD = `#version 300 es
precision highp float; uniform vec2 R; uniform float T; out vec4 o; const float PI = 3.14159265;
float hash(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 hash3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float noise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y), mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
vec3 stars(vec3 d, float px){ vec3 c = vec3(0.0);
  for (int l = 0; l < 3; l++) { float s = 40.0 + float(l) * 44.0; vec3 q = d * s + float(l) * 41.0, i = floor(q), h = hash3(i); float dist = length(fract(q) - (0.2 + 0.6 * h)), b = pow(hash(i + 17.0), 15.0 - float(l) * 4.0), r = max(0.05 + 0.11 * b, px * s); c += smoothstep(r, 0.0, dist) * (0.10 + 2.6 * b) * mix(vec3(0.66, 0.80, 1.0), vec3(1.0, 0.86, 0.72), h.z * h.z); }
  float m = noise(d * 2.2 + 3.0) * 0.6 + noise(d * 5.0) * 0.28 + noise(d * 11.0) * 0.12; return c + vec3(0.020, 0.040, 0.10) * m * m; }
vec3 tone(vec3 c){ c = clamp(c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0); return pow(c, vec3(1.0 / 2.2)); }
`;
  // COMPUTED: every light path is followed through the Schwarzschild metric (Rs = 1). A galaxy far behind passes the hole.
  const LENS = HEAD + `
uniform vec2 C; uniform float Z;
vec3 galaxy(vec3 d, vec3 g){ vec3 e1 = normalize(cross(vec3(0,1,0), g)), e2 = cross(g, e1); if (dot(d, g) < 0.0) return vec3(0.0); vec2 u = vec2(dot(d, e1), dot(d, e2)) / 0.13; u = mat2(0.86, -0.5, 0.5, 0.86) * u; u.y *= 2.1; float r = length(u), a = atan(u.y, u.x);
  float arm = pow(0.5 + 0.5 * cos(2.0 * a - 5.2 * log(r + 0.09)), 1.6), n = noise(vec3(u * 9.0, 3.0)); return (vec3(1.0, 0.80, 0.55) * exp(-r * 9.0) * 3.2 + mix(vec3(0.95, 0.70, 0.55), vec3(0.45, 0.65, 1.15), smoothstep(0.1, 0.8, r)) * exp(-r * 3.1) * (0.30 + 1.5 * arm) * (0.55 + 0.9 * n)); }
void main(){ vec3 sum = vec3(0.0); float D = 40.0;
  for (int s = 0; s < 4; s++) { vec2 j = vec2(float(s & 1), float(s >> 1)) * 0.5 - 0.25, p2 = (gl_FragCoord.xy + j - C * R) / R.y * Z; vec3 cam = vec3(0, 0, D), rd = normalize(vec3(p2, -1.0));
  vec3 e = cam / D; float vr = dot(rd, e); vec3 v = vr * e + (rd - vr * e) / sqrt(1.0 - 1.0 / D), L = cross(cam, v); float hh = dot(L, L), b = sqrt(hh); vec3 p = cam; bool fell = false;
  for (int i = 0; i < 700; i++) { float r = length(p); if (r < 1.02 || (r < 2.7 && b < 2.598 && dot(p, v) < 0.0)) { fell = true; break; } if (r > 400.0 && dot(p, v) > 0.0) break; float dt = 0.035 * r; float r2 = r * r; vec3 g = -1.5 * hh * p / (r2 * r2 * r), vh = v + g * dt * 0.5, q = p + vh * dt; float q2 = dot(q, q); v = vh - 1.5 * hh * q / (q2 * q2 * sqrt(q2)) * dt * 0.5; p = q; }
  if (!fell) { vec3 d = normalize(v); float x = mix(-1.05, 1.05, T); vec3 g = normalize(vec3(x, 0.035, -1.0)); sum += stars(d, Z / R.y * 0.8) * smoothstep(2.6, 3.1, b) + galaxy(d, g); } }
  o = vec4(tone(sum * 0.30), 1.0); }`;
  // DRAWN: a massive star, its collapse, the explosion and the hole that stays. Sizes and times are not to scale.
  const FALL = HEAD + `
uniform vec2 C; uniform float Z;
void main(){ vec2 p = (gl_FragCoord.xy - C * R) / R.y * Z; float r = length(p), an = atan(p.y, p.x), px = Z / R.y; vec3 c = vec3(0.0);
  float shrink = smoothstep(0.28, 0.36, T), blast = clamp((T - 0.36) / 0.52, 0.0, 1.0), rs = 0.30 * (1.0 + 0.012 * sin(T * 40.0)) * (1.0 - 0.72 * shrink * shrink), hole = smoothstep(0.40, 0.55, T), rh = 0.055;
  vec2 q = p; if (hole > 0.0 && r > 1e-4) q = p * (1.0 - hole * rh * rh * 2.2 / (r * r)); c += stars(normalize(vec3(q, 1.4)), px * 0.8) * (r > rh ? 1.0 : 1.0 - hole) * 0.8;
  if (T < 0.40) { float a = 1.0 - smoothstep(0.36, 0.40, T); if (r < rs) { float z = sqrt(rs * rs - r * r) / rs; vec3 n = vec3(p / rs, z), m = vec3(n.x * cos(T * 2.4) + n.z * sin(T * 2.4), n.y, n.z * cos(T * 2.4) - n.x * sin(T * 2.4)); float g = fbm(m * 4.2 + T * 2.0), h = fbm(m * 11.0 - T * 3.0), lum = (0.35 + 0.65 * z) * (0.30 + 1.25 * g * g * 2.0 + 0.3 * h);
      vec3 col = mix(vec3(1.0, 0.22, 0.05), vec3(1.0, 0.72, 0.34), clamp(g * 1.5 - 0.25, 0.0, 1.0)); c = mix(c, col * lum * (1.7 + 7.0 * shrink), a * smoothstep(rs, rs - 2.0 * px, r)); }
    float cor = exp(-max(r - rs, 0.0) * 11.0) * smoothstep(rs - 3.0 * px, rs, r) * (0.6 + 0.8 * fbm(vec3(cos(an) * 3.0, sin(an) * 3.0, r * 5.0 - T * 3.0))); c += vec3(1.0, 0.30, 0.10) * cor * 0.9 * a * (1.0 + 2.0 * shrink); }
  float fl = exp(-pow((T - 0.375) / 0.022, 2.0)); c += vec3(0.85, 0.92, 1.0) * fl * (0.10 / (r * r + 0.012));
  if (blast > 0.0) { float R1 = 1.25 * pow(blast, 0.55), w = 0.05 + 0.20 * blast; vec3 k = vec3(p / max(R1, 0.05) * 2.6, 4.0); float f = fbm(k + 1.2 * fbm(k * 1.7)), g = fbm(k * 2.6 + 9.0), rr = r * (0.80 + 0.45 * f), shell = exp(-pow((rr - R1 * 0.72) / w, 2.0)), fil = pow(1.0 - abs(2.0 * g - 1.0), 7.0), fade = 1.0 - smoothstep(0.62, 1.0, blast);
    vec3 col = mix(vec3(0.25, 0.60, 1.25), vec3(1.25, 0.36, 0.16), smoothstep(0.30, 0.62, f + 0.25 * g)); c += col * (shell * (0.28 + 2.4 * fil) + 0.10 * f * smoothstep(R1, 0.0, rr)) * fade * (2.4 - 1.5 * blast); }
  c *= mix(1.0, smoothstep(rh - px, rh + px, r), hole); c += vec3(1.0, 0.74, 0.46) * hole * exp(-pow((r - rh * 1.09) / 0.0042, 2.0)) * (0.8 + 0.5 * sin(an - 0.6));
  c *= smoothstep(0.0, 0.05, T) * (1.0 - smoothstep(0.94, 1.0, T)); o = vec4(tone(c * 0.62), 1.0); }`;
  // DRAWN from the formula of the wave pattern of two bodies on a circular orbit (two arms, moving outwards). Heights are exaggerated.
  const WAVE = HEAD + `
uniform vec2 C; uniform float Z; const float K = 4.6;
vec2 A(){ float w = PI * T; return 0.42 * vec2(cos(w), sin(w)); }
float H(vec2 p){ vec2 a = A(); float r = length(p), h = -0.085 / (length(p - a) + 0.16) - 0.085 / (length(p + a) + 0.16); return h + 0.115 * smoothstep(0.55, 1.5, r) * sin(K * r + 2.0 * atan(p.y, p.x) - 2.0 * PI * T) / (0.55 + 0.42 * r); }
void main(){ vec3 sum = vec3(0.0); for (int s = 0; s < 4; s++) { vec2 j = vec2(float(s & 1), float(s >> 1)) * 0.5 - 0.25, u = (gl_FragCoord.xy + j - C * R) / R.y * Z; vec3 cam = vec3(0.0, 2.9, 5.0), f = normalize(vec3(0.0, -0.15, 0.0) - cam), rt = normalize(cross(f, vec3(0,1,0))), up = cross(rt, f), d = normalize(f * 1.75 + rt * u.x + up * u.y);
    vec3 c = stars(d, Z / R.y * 0.5) * 0.35 * smoothstep(-0.45, -0.1, d.y); vec2 a = A(); float best = 1e5; vec3 nb = vec3(0); for (int k = 0; k < 2; k++) { vec3 q = vec3(k == 0 ? a : -a, 0.0).xzy; q.y = -0.12; vec3 oc = cam - q; float b = dot(oc, d), e = b * b - dot(oc, oc) + 0.135 * 0.135; if (e > 0.0) { float t = -b - sqrt(e); if (t < best) { best = t; nb = normalize(cam + d * t - q); } } }
    float t = (0.45 - cam.y) / d.y, tp = t; bool hit = false; if (d.y < 0.0) for (int i = 0; i < 150; i++) { vec3 p = cam + d * t; if (p.y < H(p.xz)) { hit = true; break; } tp = t; t += max(0.012, (p.y - H(p.xz)) * 0.45); if (t > 16.0) break; }
    if (hit) { for (int i = 0; i < 8; i++) { float m = 0.5 * (t + tp); vec3 p = cam + d * m; if (p.y < H(p.xz)) t = m; else tp = m; } vec3 p = cam + d * t; float e = 0.01; vec3 n = normalize(vec3(H(p.xz - vec2(e, 0)) - H(p.xz + vec2(e, 0)), 2.0 * e, H(p.xz - vec2(0, e)) - H(p.xz + vec2(0, e)))); float h = H(p.xz), r = length(p.xz);
      vec2 g = abs(fract(p.xz * 3.2 + 0.5) - 0.5) / 3.2; float w = 0.0045 * t * 0.55, line = max(smoothstep(w, w * 0.25, g.x), smoothstep(w, w * 0.25, g.y)); vec3 base = mix(vec3(0.008, 0.026, 0.09), vec3(0.03, 0.13, 0.42), clamp(0.5 + h * 4.0, 0.0, 1.0)); float li = max(dot(n, normalize(vec3(-0.5, 0.75, 0.25))), 0.0), sp = pow(max(dot(reflect(d, n), normalize(vec3(-0.3, 0.6, -0.75))), 0.0), 26.0);
      vec3 s2 = base * (0.25 + 1.3 * li) + vec3(0.55, 0.75, 1.0) * sp * 0.32 + line * vec3(0.20, 0.48, 1.0) * (0.30 + 0.9 * li); float near = min(length(p.xz - a), length(p.xz + a)); s2 += vec3(1.0, 0.45, 0.13) * exp(-near * 5.2) * 0.85; c = mix(c, s2, smoothstep(5.6, 2.6, r)); }
    if (best < (hit ? t : 1e4)) c = vec3(1.0, 0.55, 0.22) * pow(1.0 - max(dot(nb, -d), 0.0), 3.2) * 1.8; sum += c; }
  o = vec4(tone(sum * 0.25 * 1.05), 1.0); }`;
  const P = {}; let gl = null;
  function shader(cv, src, u) {
    if (!gl) { gl = cv.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true }); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); }
    let p = P[src]; if (!p) { p = P[src] = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }'], [gl.FRAGMENT_SHADER, src]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); }
    gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(p); gl.uniform2f(gl.getUniformLocation(p, 'R'), cv.width, cv.height); gl.uniform1f(gl.getUniformLocation(p, 'T'), u.t); gl.uniform2f(gl.getUniformLocation(p, 'C'), u.cx, u.cy); gl.uniform1f(gl.getUniformLocation(p, 'Z'), u.z); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish();
  }
  // ---- drawn with a 2D canvas ------------------------------------------------------------------------------------------------
  const dark = (g, w, h) => { g.fillStyle = '#04060d'; g.fillRect(0, 0, w, h); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 260; i++) { const b = R(); g.fillStyle = `rgba(${200 + 55 * R() | 0},${215 + 30 * R() | 0},255,${0.10 + 0.6 * b ** 4})`; const z = (0.5 + 1.3 * b ** 6) * w / 1000; g.beginPath(); g.arc(R() * w, R() * h, z, 0, 7); g.fill(); } };
  const hole = (g, x, y, r) => { const d = g.createRadialGradient(x, y, r * 0.98, x, y, r * 2.1); d.addColorStop(0, 'rgba(255,196,120,.95)'); d.addColorStop(0.05, 'rgba(255,150,70,.60)'); d.addColorStop(0.3, 'rgba(210,80,30,.20)'); d.addColorStop(1, 'rgba(120,40,20,0)'); g.fillStyle = d; g.beginPath(); g.arc(x, y, r * 2.1, 0, 7); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  /** COMPUTED: a clock hovering at 1.125 Rs runs sqrt(1 - Rs/r) = 1/3 as fast as one far away: three turns against one */
  function clocks(cv, { t }) {
    const g = cv.getContext('2d'), w = cv.width, h = cv.height, k = w / 1000; dark(g, w, h); hole(g, 60 * k, h / 2, 190 * k);
    const clock = (x, y, r, a, rim, face, hand) => { const f = g.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r); f.addColorStop(0, face[0]); f.addColorStop(1, face[1]); g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.lineWidth = 7 * k; g.strokeStyle = rim; g.stroke();
      for (let i = 0; i < 60; i++) { const q = i * Math.PI / 30, m = i % 5 === 0; g.lineWidth = (m ? 5 : 2) * k; g.strokeStyle = m ? hand : 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(x + Math.sin(q) * r * 0.90, y - Math.cos(q) * r * 0.90); g.lineTo(x + Math.sin(q) * r * (m ? 0.78 : 0.85), y - Math.cos(q) * r * (m ? 0.78 : 0.85)); g.stroke(); }
      const s = r * 0.70; g.fillStyle = rim.replace('1)', '.20)'); g.beginPath(); g.moveTo(x, y); g.arc(x, y, s, -Math.PI / 2, -Math.PI / 2 + (a % (2 * Math.PI) || 0)); g.closePath(); g.fill(); g.lineCap = 'round'; g.lineWidth = 9 * k; g.strokeStyle = hand; g.beginPath(); g.moveTo(x - Math.sin(a) * r * 0.16, y + Math.cos(a) * r * 0.16); g.lineTo(x + Math.sin(a) * s, y - Math.cos(a) * s); g.stroke(); g.fillStyle = hand; g.beginPath(); g.arc(x, y, 11 * k, 0, 7); g.fill(); };
    clock(420 * k, h / 2, 125 * k, t * 2 * Math.PI, 'rgba(255,140,70,1)', ['#4a2114', '#1c0c08'], '#ffb98a'); clock(800 * k, h / 2, 150 * k, t * 6 * Math.PI, 'rgba(120,180,255,1)', ['#1b3358', '#0a1426'], '#dcebff');
  }
  /** COMPUTED: what a far observer sees of a lamp falling freely (from rest far away). Rain coordinates, Rs = 1:
   *  dr/dT = -r^-1/2; its light climbs at 1 - r^-1/2, so it arrives redshifted by g = 1 - r^-1/2 and ever later */
  const path = (() => { const out = []; let r = 7, T = 0, S = 0; const far = (x) => 1 / (1 - Math.sqrt(1 / x)); while (r > 1.00002) { const dr = Math.min(0.002, (r - 1) * 0.02); out.push([T + S, r, 1 - Math.sqrt(1 / r), T]); T += dr * Math.sqrt(r); S += dr * far(r); r -= dr; } return out; })();
  const atObs = (x) => { let a = 0, b = path.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (path[m][0] <= x) a = m; else b = m; } return path[a]; };
  const heat = (g) => { const K = 9000 * g, u = Math.max(0, Math.min(1, (K - 900) / 7600)); const st = [[70, 6, 2], [255, 60, 14], [255, 170, 80], [255, 240, 215], [205, 224, 255]], p = u * 4, i = Math.min(3, p | 0), f = p - i; return st[i].map((v, n) => Math.round(v + (st[i + 1][n] - v) * f)); };
  function infall(cv, { t }) {
    const g = cv.getContext('2d'), w = cv.width, h = cv.height, k = w / 1000, X = (r) => (60 + r * 128) * k, y = h / 2; dark(g, w, h);
    const a = Math.min(1, t / 0.06, (1 - t) / 0.06), obs = t * 31, now = atObs(obs); hole(g, 60 * k, y, 128 * k);
    g.setLineDash([3 * k, 9 * k]); g.strokeStyle = 'rgba(150,180,230,.35)'; g.lineWidth = 2 * k; g.beginPath(); g.moveTo(X(1), y); g.lineTo(X(7.2), y); g.stroke(); g.setLineDash([]);
    for (let q = 0; q * 1.0 <= now[3]; q++) { const i = path.find((z) => z[3] >= q); if (!i) break; const c = heat(i[2] * 1.35); g.fillStyle = `rgba(${c},${0.55 * a})`; g.beginPath(); g.arc(X(i[1]), y, 6 * k, 0, 7); g.fill(); }
    const c = heat(Math.min(1, now[2] * 1.45)), br = Math.min(1, (now[2] * 1.6) ** 1.1), x = X(now[1]), z = 86 * k, d = g.createRadialGradient(x, y, 0, x, y, z); d.addColorStop(0, `rgba(${c},${a * (0.12 + 0.88 * br)})`); d.addColorStop(0.16, `rgba(${c},${a * 0.7 * br})`); d.addColorStop(1, `rgba(${c},0)`); g.fillStyle = d; g.beginPath(); g.arc(x, y, z, 0, 7); g.fill();
  }
  window.scene = (name, cv, u) => { u = Object.assign({ t: 0, cx: 0.5, cy: 0.5, z: 1 }, u); ({ lens: () => shader(cv, LENS, u), fall: () => shader(cv, FALL, u), wave: () => shader(cv, WAVE, u), clocks: () => clocks(cv, u), infall: () => infall(cv, u) })[name](); };
  window.infallPath = path;
})();
