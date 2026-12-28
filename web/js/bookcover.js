/* Pagae 2.0 - the book can close. A leather binding with the Pagae logo in gold foil on the front and a maker's note on the back,
 * lit with a moving specular highlight and an environment reflection (the reading room when a room picture is set); tilting the
 * phone moves the light. The cover swings open on its spine in real 3D. Also: a soft reflection of the pages on the table, and the
 * "ultra" quality step (4x MSAA from the GL context + supersampling).
 * Everything here is added around the existing engine and reader (prototype wrappers) - the page-curl code is untouched.
 *   reader.cv = { side: 'front' | 'back', t: 0 (closed) .. 1 (open), target }                                                   */
(() => {
  'use strict';
  const L = window.Lumen, M4 = L.M4, EP = L.Engine.prototype, RP = L.Reader.prototype;
  const T = (en, tr) => (L.i18n ? L.i18n.t(en, tr) : en);
  const KEY = 'lumen.cover';
  const cfg = { on: true, reflect: true, tilt: true, reflectK: 1, material: 'leather', shafts: true, shaftK: 0.5 };
  const MATERIALS = { leather: [0.22, 0.05, 0.05, 0.30, 38], matte: [0.07, 0.04, 0.02, 0.12, 18], gloss: [0.55, 0.08, 0.10, 0.55, 110], cloth: [0.02, 0.05, 0.01, 0.05, 8], premium: [0.24, 0.08, 0.05, 0.34, 46] }; // tight shine, broad shine, mirror, mirror at grazing angles, tightness
  try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* defaults */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* ignore */ } };
  const reduced = () => document.documentElement.classList.contains('rm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  // 1.8: a half sine. The old cubic spent the last fifth of the time on the last 3% of the swing, so the open cover seemed to
  // stop before it landed.
  const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, t)));
  const CLOSED_FIT = 0.84;   // size of the closed book against the open page in portrait (see RP.layout)

  // ---------------------------------------------------------------- shader
  const VS = `#version 300 es
precision highp float;
in vec2 in_pos; in vec2 in_uv;
uniform mat4 u_mvp; uniform mat4 u_model;
out vec2 v_uv; out vec3 v_pos;
void main() { v_uv = in_uv; vec4 w = u_model * vec4(in_pos, 0.0, 1.0); v_pos = w.xyz; gl_Position = u_mvp * vec4(in_pos, 0.0, 1.0); }`;
  const FS = `#version 300 es
precision highp float; precision highp sampler2D;
uniform int u_mode;            // 0 cover outside, 1 page on the inside, 2 table reflection, 3 plain board, 4 soft shadow
uniform sampler2D u_tex; uniform sampler2D u_mask; uniform sampler2D u_bg;
uniform int u_use_bg; uniform float u_flip; uniform float u_alpha; uniform float u_sweep; uniform float u_k;
uniform vec3 u_rr; uniform vec4 u_mat; uniform float u_matp; uniform vec3 u_n; uniform vec3 u_t; uniform vec3 u_eye; uniform vec3 u_light; uniform vec3 u_color; uniform vec2 u_px;
in vec2 v_uv; in vec3 v_pos; out vec4 f_color;
vec3 envMap(vec3 r) {                    // what the cover "sees": the room picture if there is one, else soft studio lights
  vec3 e = vec3(0.0);
  float win = smoothstep(0.55, 0.9, r.z) * (0.55 + 0.45 * smoothstep(-0.2, 0.5, -r.y));
  float strip = exp(-pow((r.x * 1.6 + r.y * 0.6 - 0.25 + u_sweep) / 0.22, 2.0));
  e += vec3(1.0, 0.96, 0.9) * (0.35 * win + 0.9 * strip);
  if (u_use_bg == 1) e += 0.9 * textureLod(u_bg, clamp(vec2(0.5) + r.xy * vec2(0.5, 0.5), 0.0, 1.0), 4.0).rgb;
  return e;
}
void main() {
  vec2 uv = vec2(mix(v_uv.x, 1.0 - v_uv.x, u_flip), v_uv.y);
  vec3 V = normalize(u_eye - v_pos), Lv = normalize(u_light - v_pos), N = normalize(u_n);
  if (u_mode == 4) { float e = max(u_k, 0.02); float a = u_alpha * (1.0 - smoothstep(0.0, e, v_uv.x)) * (0.6 + 0.4 * sin(3.14159 * v_uv.y)); f_color = vec4(0.0, 0.0, 0.0, a); return; }
  if (u_mode == 2) { vec3 c = textureLod(u_tex, vec2(v_uv.x, 1.0 - v_uv.y * u_k), 2.5).rgb; float a = u_alpha * pow(1.0 - v_uv.y, 2.2) * smoothstep(0.0, 0.06, v_uv.x) * smoothstep(1.0, 0.94, v_uv.x); f_color = vec4(c, a); return; }
  float dif = max(dot(N, Lv), 0.0);
  if (u_mode == 3) { f_color = vec4(u_color * (0.42 + 0.7 * dif), u_alpha); return; }
  if (u_mode == 1) { vec3 c = texture(u_tex, uv).rgb; f_color = vec4(c * (0.5 + 0.62 * dif), u_alpha); return; }
  // ---- leather + gold foil
  vec4 m = texture(u_mask, uv);
  float hx = texture(u_mask, uv + vec2(u_px.x, 0.0)).g - texture(u_mask, uv - vec2(u_px.x, 0.0)).g;
  float hy = texture(u_mask, uv + vec2(0.0, u_px.y)).g - texture(u_mask, uv - vec2(0.0, u_px.y)).g;
  float fx = texture(u_mask, uv + vec2(u_px.x * 2.0, 0.0)).r - texture(u_mask, uv - vec2(u_px.x * 2.0, 0.0)).r;
  float fy = texture(u_mask, uv + vec2(0.0, u_px.y * 2.0)).r - texture(u_mask, uv - vec2(0.0, u_px.y * 2.0)).r;
  float sx = mix(1.0, -1.0, u_flip);
  vec3 B = vec3(0.0, 1.0, 0.0);
  vec3 Nl = normalize(N - (hx * sx * u_t + hy * B) * 1.6 - (fx * sx * u_t + fy * B) * 1.1);
  vec3 H = normalize(Lv + V);
  float d2 = max(dot(Nl, Lv), 0.0), nh = max(dot(Nl, H), 0.0), nv = max(dot(Nl, V), 0.0);
  float fres = pow(1.0 - nv, 4.0);
  vec3 env = envMap(reflect(-V, Nl));
  vec3 alb = texture(u_tex, uv).rgb;
  // the shine lies over the printed cover like a varnish: strong on dark cloth, faint on a pale cover, so that a light design never washes out
  float pale = dot(textureLod(u_tex, uv, 7.0).rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 body = alb * (0.34 + 0.86 * d2), shine = vec3(1.0, 0.97, 0.92) * (u_mat.x * pow(nh, u_matp) + u_mat.y * pow(nh, 6.0)) + env * (u_mat.z + u_mat.w * fres);
  vec3 leather = body + shine * (0.12 + 0.88 * smoothstep(0.25, 1.1, dot(shine, vec3(0.3333)))) * mix(1.0, 0.10, smoothstep(0.10, 0.55, pale));
  vec3 gold = vec3(1.0, 0.78, 0.36);
  vec3 foil = gold * (0.22 + 0.5 * d2) + gold * env * 1.15 + vec3(1.0, 0.95, 0.8) * 0.9 * pow(nh, 90.0);
  vec3 c = mix(leather, foil, smoothstep(0.35, 0.75, m.r));
  float vig = smoothstep(1.25, 0.35, length((uv - 0.5) * vec2(1.0, 1.25)));
  // rounded outer corners, the same radius as the board under the pages (the hinge side stays square)
  vec2 cp = vec2((1.0 - v_uv.x) * u_rr.x, min(v_uv.y, 1.0 - v_uv.y) * u_rr.y); float ca = 1.0;
  if (u_rr.z > 0.0 && cp.x < u_rr.z && cp.y < u_rr.z) { float d = length(vec2(u_rr.z) - cp) - u_rr.z; float aa = max(fwidth(d), 1e-4); ca = 1.0 - smoothstep(-aa, aa, d); }
  f_color = vec4(c * (0.82 + 0.18 * vig), u_alpha * ca);
}`;
  // the board shader can draw one half of the full board (so the two halves of an opening book meet without a seam)
  { const S = window.LUMEN_SHADERS, a = 'vec2 q = abs(p) - (u_rect_half - vec2(u_blur));'; if (S && S.decor_f.indexOf(a) >= 0 && S.decor_f.indexOf('u_shift') < 0) S.decor_f = S.decor_f.replace(a, 'p.x += u_shift; ' + a).replace('uniform float u_blur;', 'uniform float u_blur;\nuniform float u_shift;'); }
  function prog(e) { if (!e._cvProg) { const P = e.flat.constructor; e._cvProg = new P(e.gl, VS, FS, ['in_pos', 'in_uv'], 'cover'); } return e._cvProg; }

  // ---------------------------------------------------------------- cover artwork (drawn once per book, on the phone)
  let logoP = null;
  const logo = () => logoP || (logoP = new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'img/logo-mono.png'; }));
  const LEATHERS = [['#16203f', '#0d1430'], ['#3a1218', '#240a0f'], ['#12322b', '#0a211c'], ['#2a2230', '#18131d'], ['#1d2a36', '#101a23']];
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  function wrap(g, text, maxW, maxLines) { const out = []; let line = ''; for (const w of String(text || '').split(/\s+/)) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; } if (line) out.push(line); if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] = out[maxLines - 1].replace(/.{0,2}$/, '…'); } return out; }
  // ---- fitting a title of any length and script into its box -------------------------------------------------------------
  // Order of preference: (1) wrap at spaces at the largest size, (2) smaller type, still breaking only at spaces, (3) the
  // smallest size with long words broken, (4) an ellipsis. Type is only ever scaled in proportion, never squeezed. Scripts
  // written without spaces (Chinese, Japanese, Korean) may break between any two characters. Lines are then evened out.
  const CJK = /[⺀-鿿가-힯豈-﫿＀-￯]/, RTL = /[֐-ࣿיִ-﷿ﹰ-ﻼ]/;
  const graphemes = (w) => { try { return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(w), (x) => x.segment); } catch (e) { return Array.from(w); } };
  function tokens(text) { const out = []; for (const w of String(text || '').trim().split(/\s+/)) { if (!w) continue; if (CJK.test(w)) graphemes(w).forEach((ch, i) => out.push({ t: ch, sp: i === 0 && out.length > 0 })); else out.push({ t: w, sp: out.length > 0 }); } return out; }
  function layout(g, toks, maxW, allowBreak) {
    const lines = []; let line = '', broke = false;
    const push = () => { if (line) lines.push(line); line = ''; };
    for (const k of toks) {
      const cand = line ? line + (k.sp ? ' ' : '') + k.t : k.t;
      if (g.measureText(cand).width <= maxW) { line = cand; continue; }
      push();
      if (g.measureText(k.t).width <= maxW) { line = k.t; continue; }
      if (!allowBreak) return null;                                   // a single word is wider than the box at this size
      broke = true; let part = ''; for (const ch of graphemes(k.t)) { if (part && g.measureText(part + ch + '-').width > maxW) { lines.push(part + (/[\p{L}]$/u.test(part) && !RTL.test(part) ? '-' : '')); part = ch; } else part += ch; } line = part;
    }
    push(); return { lines, broke };
  }
  /** returns { size, lines, lineH } for the font made by fontAt(size) */
  function fitText(g, text, o) {
    const toks = tokens(text), step = Math.max(1, Math.round(o.max * 0.045)); let best = null;
    const tryAt = (size, allowBreak) => { g.font = o.font(size); const r = layout(g, toks, o.w, allowBreak); if (!r) return null; return r.lines.length * size * o.lh <= o.h ? { size, lines: r.lines, lineH: size * o.lh } : null; };
    for (let size = o.max; size >= o.min && !best; size -= step) best = tryAt(size, false);
    for (let size = Math.round(o.min * 1.25); size >= o.min && !best; size -= step) best = tryAt(size, true);
    if (!best) { g.font = o.font(o.min); const r = layout(g, toks, o.w, true), n = Math.max(1, Math.floor(o.h / (o.min * o.lh))), lines = r.lines.slice(0, n); if (r.lines.length > n) { let last = lines[n - 1]; while (last.length > 1 && g.measureText(last + '…').width > o.w) last = graphemes(last).slice(0, -1).join(''); lines[n - 1] = last + '…'; } best = { size: o.min, lines, lineH: o.min * o.lh }; }
    // even out the lines: the narrowest box that still gives the same number of lines
    if (best.lines.length > 1 && !best.lines[best.lines.length - 1].endsWith('…')) { g.font = o.font(best.size); let lo = o.w * 0.45, hi = o.w, n = best.lines.length; for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2, r = layout(g, toks, mid, false); if (r && r.lines.length <= n) { hi = mid; best.lines = r.lines; } else lo = mid; } }
    g.font = o.font(best.size); return best;
  }
  /**
   * Where everything sits on a cover W x H (px) with a logo of [ratio] = height / width, as rectangles {x, y, w, h}. The logo's
   * size is limited by the space between the frame and the wordmark, not only by the cover's width: on wide covers (slides,
   * landscape PDFs) a width-only rule made it grow over the wordmark, the rule and the frame. [check] lists any overlap.
   */
  function coverLayout(W, H, ratio, back) {
    const x0 = back ? W * 0.07 : W * 0.13, x1 = back ? W * 0.87 : W * 0.93, cx = (x0 + x1) / 2, m = H * 0.055, inner = m + H * 0.012;
    const r = { frame: { x: x0, y: m, w: x1 - x0, h: H - 2 * m }, cx };
    if (!back) {
      let lw = (x1 - x0) * 0.46, lh = lw * ratio; if (lh > H * 0.164) { lh = H * 0.164; lw = lh / ratio; }   // A4 covers keep their old size
      r.logo = { x: cx - lw / 2, y: H * 0.2 - lh / 2, w: lw, h: lh };
      r.mark = { x: cx - W * 0.2, y: H * 0.32 - H * 0.03 * 0.74, w: W * 0.4, h: H * 0.03 * 0.74, base: H * 0.32 };
      r.rule = { x: cx - W * 0.12, y: H * 0.36, w: W * 0.24, h: H * 0.0022 };
      r.title = { x: cx - (x1 - x0) * 0.41, y: H * 0.405, w: (x1 - x0) * 0.82, h: H * 0.40 };
      r.foot = { x: cx - W * 0.05, y: H * 0.86, w: W * 0.1, h: H * 0.0022 };
      r.tag = { x: x0 + H * 0.02, y: H * 0.9 - H * 0.022 * 0.8, w: x1 - x0 - H * 0.04, h: H * 0.022, base: H * 0.9 };
    } else {
      let lw = (x1 - x0) * 0.26, lh = lw * ratio; if (lh > H * 0.13) { lh = H * 0.13; lw = lh / ratio; }
      r.logo = { x: cx - lw / 2, y: H * 0.36 - lh / 2, w: lw, h: lh };
      r.rule = { x: cx - W * 0.08, y: H * 0.46, w: W * 0.16, h: H * 0.0022 };
    }
    r.inside = { x: x0 + H * 0.012, y: inner, w: x1 - x0 - H * 0.024, h: H - 2 * inner };
    return r;
  }
  /** problems of a layout: pieces that overlap, or leave the inner frame */
  function checkLayout(r) {
    const out = [], hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h, inside = (a) => a.x >= r.inside.x - 0.5 && a.y >= r.inside.y - 0.5 && a.x + a.w <= r.inside.x + r.inside.w + 0.5 && a.y + a.h <= r.inside.y + r.inside.h + 0.5;
    const names = ['logo', 'mark', 'rule', 'title', 'foot', 'tag'].filter((k) => r[k]);
    for (let i = 0; i < names.length; i++) { if (!inside(r[names[i]])) out.push(names[i] + ' outside the frame'); for (let j = i + 1; j < names.length; j++) if (hit(r[names[i]], r[names[j]])) out.push(names[i] + ' overlaps ' + names[j]); }
    return out;
  }
  /** photo: an album's cover photo (ImageBitmap/canvas) - set into the front board in a gold frame instead of the logo */
  async function artwork(title, id, aspect, photo, label) {
    const H = 1280, W = Math.max(480, Math.round(H * aspect)), img = await logo(), pal = LEATHERS[hash(String(id || title)) % LEATHERS.length];
    const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
    const grainC = mk(); { // leather grain: soft noise at two scales + pores
      const g = grainC.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
      for (const [s, a] of [[5, 0.5], [2, 0.35]]) { const n = document.createElement('canvas'); n.width = Math.ceil(W / s); n.height = Math.ceil(H / s); const ng = n.getContext('2d'), id2 = ng.createImageData(n.width, n.height); let seed = hash(title + s); for (let i = 0; i < id2.data.length; i += 4) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; const v = seed >>> 24; id2.data[i] = id2.data[i + 1] = id2.data[i + 2] = v; id2.data[i + 3] = 255; } ng.putImageData(id2, 0, 0); g.globalAlpha = a; g.imageSmoothingEnabled = true; g.drawImage(n, 0, 0, W, H); }
      g.globalAlpha = 1;
    }
    const side = (back) => {
      const foil = mk(), f = foil.getContext('2d'), alb = mk(), a = alb.getContext('2d');
      const gr = a.createLinearGradient(0, 0, W, H); gr.addColorStop(0, pal[0]); gr.addColorStop(1, pal[1]); a.fillStyle = gr; a.fillRect(0, 0, W, H);
      const sp = back ? W - W * 0.075 : W * 0.075; // hinge groove next to the spine
      const hg = a.createLinearGradient(sp - W * 0.02, 0, sp + W * 0.02, 0); hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(0.5, 'rgba(0,0,0,.42)'); hg.addColorStop(1, 'rgba(0,0,0,0)'); a.fillStyle = hg; a.fillRect(sp - W * 0.02, 0, W * 0.04, H);
      f.fillStyle = '#000'; f.fillRect(0, 0, W, H); f.strokeStyle = '#fff'; f.fillStyle = '#fff'; f.textAlign = 'center';
      const x0 = back ? W * 0.07 : W * 0.13, x1 = back ? W * 0.87 : W * 0.93, cx = (x0 + x1) / 2, m = H * 0.055, lay = coverLayout(W, H, img ? img.height / img.width : 0.63, back);
      f.lineWidth = H * 0.0042; f.strokeRect(x0, m, x1 - x0, H - 2 * m); f.lineWidth = H * 0.0016; f.strokeRect(x0 + H * 0.012, m + H * 0.012, x1 - x0 - H * 0.024, H - 2 * m - H * 0.024);
      for (const [px, py] of [[x0, m], [x1, m], [x0, H - m], [x1, H - m]]) { f.beginPath(); f.arc(px + (px === x0 ? 1 : -1) * H * 0.03, py + (py === m ? 1 : -1) * H * 0.03, H * 0.006, 0, 7); f.fill(); }
      const serif = 'Georgia, "Times New Roman", serif';
      let win = null;
      if (!back && photo) {   // album: the cover photo, laid into the board with a gold frame; title below
        win = { x: x0 + (x1 - x0) * 0.1, y: H * 0.1, w: (x1 - x0) * 0.8, h: H * 0.5 };
        const s0 = Math.max(win.w / photo.width, win.h / photo.height); a.save(); a.beginPath(); a.rect(win.x, win.y, win.w, win.h); a.clip(); a.drawImage(photo, win.x + (win.w - photo.width * s0) / 2, win.y + (win.h - photo.height * s0) / 2, photo.width * s0, photo.height * s0); a.restore();
        f.lineWidth = H * 0.006; f.strokeRect(win.x - H * 0.006, win.y - H * 0.006, win.w + H * 0.012, win.h + H * 0.012);
        const fit = fitText(f, String(title || '').replace(/_+/g, ' '), { font: (sz) => `700 ${sz}px ${serif}`, max: Math.round(H * 0.052), min: Math.round(H * 0.022), lh: 1.22, w: (x1 - x0) * 0.8, h: H * 0.17 });
        try { f.direction = RTL.test(title) ? 'rtl' : 'ltr'; } catch (e) { /* older WebView */ }
        let y = H * 0.71 - (fit.lines.length - 1) * fit.lineH / 2; for (const ln of fit.lines) { f.fillText(ln, cx, y); y += fit.lineH; }
        try { f.direction = 'ltr'; } catch (e) { /* ignore */ }
        if (label) { f.fillRect(cx - W * 0.05, H * 0.86, W * 0.1, H * 0.0022); f.font = `italic ${Math.round(H * 0.022)}px ${serif}`; f.fillText(label, cx, H * 0.9); }
      } else if (!back) {
        if (img) f.drawImage(img, lay.logo.x, lay.logo.y, lay.logo.w, lay.logo.h);
        f.font = `600 ${Math.round(H * 0.03)}px ${serif}`; try { f.letterSpacing = Math.round(H * 0.014) + 'px'; } catch (e) { /* older WebView */ } f.fillText('PAGAE', cx + H * 0.007, H * 0.32);
        try { f.letterSpacing = '0px'; } catch (e) { /* ignore */ }
        f.fillRect(cx - W * 0.12, H * 0.36, W * 0.24, H * 0.0022);
        const fit = fitText(f, String(title || '').replace(/_+/g, ' '), { font: (sz) => `700 ${sz}px ${serif}`, max: Math.round(H * 0.06), min: Math.round(H * 0.024), lh: 1.24, w: (x1 - x0) * 0.82, h: H * 0.40 });
        try { f.direction = RTL.test(title) ? 'rtl' : 'ltr'; } catch (e) { /* older WebView */ }
        let y = H * 0.605 - (fit.lines.length - 1) * fit.lineH / 2; for (const ln of fit.lines) { f.fillText(ln, cx, y); y += fit.lineH; }
        try { f.direction = 'ltr'; } catch (e) { /* ignore */ }
        f.fillRect(cx - W * 0.05, H * 0.86, W * 0.1, H * 0.0022); f.font = `italic ${Math.round(H * 0.022)}px ${serif}`; f.fillText('Read · Understand · Create', cx, H * 0.9);
      } else {
        if (img) f.drawImage(img, lay.logo.x, lay.logo.y, lay.logo.w, lay.logo.h);
        f.fillRect(cx - W * 0.08, H * 0.46, W * 0.16, H * 0.0022);
        f.font = `600 ${Math.round(H * 0.034)}px ${serif}`; let y = H * 0.54; for (const ln of wrap(f, T('Made by Ahmet Efe', 'Ahmet Efe tarafından yapılmıştır'), (x1 - x0) * 0.8, 2)) { f.fillText(ln, cx, y); y += H * 0.044; }
        f.font = `italic ${Math.round(H * 0.024)}px ${serif}`; y += H * 0.012; for (const ln of wrap(f, T('Designed and built with care, page by page.', 'Sayfa sayfa, özenle tasarlandı ve geliştirildi.'), (x1 - x0) * 0.78, 3)) { f.fillText(ln, cx, y); y += H * 0.034; }
        f.font = `${Math.round(H * 0.02)}px ${serif}`; f.fillText('Pagae · ' + (L.VERSION || ''), cx, H * 0.88);
      }
      // gold tint in the albedo too, and the foil pressed slightly into the leather (mask: R foil, G height)
      a.globalCompositeOperation = 'source-over'; const tint = mk(), tg = tint.getContext('2d'); tg.drawImage(foil, 0, 0); tg.globalCompositeOperation = 'multiply'; tg.fillStyle = '#c9963c'; tg.fillRect(0, 0, W, H);
      a.globalCompositeOperation = 'screen'; a.drawImage(tint, 0, 0); a.globalCompositeOperation = 'source-over';
      const fd = f.getImageData(0, 0, W, H), gd = grainC.getContext('2d').getImageData(0, 0, W, H), o = fd.data, g2 = gd.data;
      for (let i = 0; i < o.length; i += 4) { const fo = o[i]; o[i + 1] = Math.max(0, g2[i] - fo * 0.25); o[i + 2] = 0; o[i + 3] = 255; }
      if (win) { const xa = Math.max(0, Math.floor(win.x)), xb = Math.min(W, Math.ceil(win.x + win.w)), ya = Math.max(0, Math.floor(win.y)), yb = Math.min(H, Math.ceil(win.y + win.h)); for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) o[(y * W + x) * 4 + 1] = 128; }   // the photo is smooth: no leather grain under it
      f.putImageData(fd, 0, 0); return { alb, mask: foil };
    };
    return { front: side(false), back: side(true), color: pal, W, H };
  }
  /** 4.3: the boards of an album. Its first page is printed on the front; the material decides the relief, the shine and what is pressed in foil. */
  function relief(mat, W, H, seed0) {   // heights 0..255 of the bare material, 128 = smooth
    const o = new Uint8ClampedArray(W * H).fill(128); if (mat === 'gloss') return o; let s = seed0 >>> 0; const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) >>> 24;
    if (mat === 'cloth' || mat === 'premium') { const n = mat === 'cloth' ? 6 : 4, a = mat === 'cloth' ? 78 : 34, t = Array.from({ length: n }, (_, i) => Math.sin(Math.PI * (i + 0.5) / n)), jx = Array.from({ length: Math.ceil(W / n) + 1 }, () => rnd() / 255 * 26 - 13), jy = Array.from({ length: Math.ceil(H / n) + 1 }, () => rnd() / 255 * 26 - 13); for (let y = 0; y < H; y++) { const cy = y / n | 0, ty = t[y % n]; for (let x = 0; x < W; x++) { const cx = x / n | 0, over = (cx + cy) & 1; o[y * W + x] = 128 + a * ((over ? ty : t[x % n]) - 0.62) + (over ? jy[cy] : jx[cx]) * a / 78; } } return o; }
    const k = mat === 'leather' ? 1 : 0.16; for (const [z, a] of [[5, 0.5], [2, 0.35]]) { const w = Math.ceil(W / z) + 2, h = Math.ceil(H / z) + 2, q = new Uint8Array(w * h); for (let i = 0; i < q.length; i++) q[i] = rnd(); for (let y = 0; y < H; y++) { const fy = y / z, y0 = fy | 0, v = fy - y0; for (let x = 0; x < W; x++) { const fx = x / z, x0 = fx | 0, u = fx - x0, i = y0 * w + x0, m = (q[i] * (1 - u) + q[i + 1] * u) * (1 - v) + (q[i + w] * (1 - u) + q[i + w + 1] * u) * v; o[y * W + x] += (m - 128) * a * k; } } } return o;
  }
  async function albumArt(source, aspect) {
    const H = 1280, W = Math.max(400, Math.min(1920, Math.round(H * aspect))), { mat, hard, c } = source.binding, side = async (back) => {
      const b = await source.board(back ? 'back' : 'front', W, H), alb = b.pic, a = alb.getContext('2d'), mask = document.createElement('canvas'); mask.width = W; mask.height = H; const h = relief(mat, W, H, hash(c + mat));
      const g = mask.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); if (b.foil) g.drawImage(b.foil, 0, 0, W, H); const id = g.getImageData(0, 0, W, H), o = id.data, fl = b.flat ? b.flat.getContext('2d').getImageData(0, 0, W, H).data : null;
      const weave = mat === 'cloth' || mat === 'premium', deep = mat === 'cloth' ? 0.0036 : 0.0022; let shade = null;
      { a.globalCompositeOperation = 'multiply'; a.fillStyle = '#e9e6e0'; a.fillRect(0, 0, W, H); a.globalCompositeOperation = 'source-over'; } const q = weave && (shade = a.getImageData(0, 0, W, H)).data; for (let i = 0, p = 0; p < h.length; i += 4, p++) { const f = o[i], bare = fl ? 1 - fl[i] / 255 : 1, v = 128 + (h[p] - 128) * bare; o[i + 1] = Math.max(0, v - f * 0.25); o[i + 2] = 0; o[i + 3] = 255; if (q && bare > 0) { const m = 1 + (h[p] - 140) * deep * bare; q[i] *= m; q[i + 1] *= m; q[i + 2] *= m; } }
      g.putImageData(id, 0, 0); if (shade) a.putImageData(shade, 0, 0); const sp = back ? W * 0.94 : W * 0.06, gw = W * (hard ? 0.018 : 0.006), hg = a.createLinearGradient(sp - gw, 0, sp + gw, 0); hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(0.45, `rgba(0,0,0,${hard ? 0.38 : 0.2})`); hg.addColorStop(0.7, 'rgba(255,255,255,.10)'); hg.addColorStop(1, 'rgba(255,255,255,0)'); a.fillStyle = hg; a.fillRect(sp - gw, 0, 2 * gw, H); return { alb, mask };
    }; const front = await side(false); await new Promise((r) => setTimeout(r)); return { front, back: await side(true), color: [c, c], W, H };
  }
  function hex3(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }

  // ---------------------------------------------------------------- light that follows the phone
  // The raw sensor is noisy, so: a dead band (small shakes are ignored), a low-pass towards the new value, and a loop that
  // only runs while the light is still moving. The listener exists only while a book is open in book mode.
  const tilt = { x: 0, y: 0, tx: 0, ty: 0, have: false, on: false, run: false, source: '', n: 0 };
  const tiltAllowed = () => cfg.tilt && !(L.gfx && L.gfx.feature && !L.gfx.feature('tilt'));
  function tiltStep(last) {
    requestAnimationFrame((now) => {
      const r = L.app && L.app.reader; if (!r || !r.src || !tiltAllowed() || document.hidden) { tilt.run = false; return; }
      const k = 1 - Math.exp(-Math.max(0, Math.min(0.1, (now - last) / 1000)) * 7), dx = tilt.tx - tilt.x, dy = tilt.ty - tilt.y;
      if (Math.abs(dx) + Math.abs(dy) < 0.004) { tilt.run = false; return; }
      tilt.x += dx * k; tilt.y += dy * k;
      if (now - (tilt.drawn || 0) >= 15.5) { tilt.drawn = now; r.requestFrame(); }   // the light alone is redrawn at most 60 times a second: steadier and cooler than chasing 120
      tiltStep(now);
    });
  }
  function onTilt(e) {
    if (e.gamma == null || !tiltAllowed()) return; if (tilt.source === 'app' && !e.app) return;   // the app's own sensor feed wins over the browser's
    tilt.have = true; tilt.n++; if (!tilt.source) tilt.source = 'browser';
    const land = window.innerWidth > window.innerHeight, g = land ? (e.beta || 0) : e.gamma, b = land ? -(e.gamma || 0) : (e.beta || 0) - 40;
    const nx = Math.max(-1, Math.min(1, g / 26)), ny = Math.max(-1, Math.min(1, b / 30));   // a lean of about 26 degrees carries the lamp all the way
    if (Math.abs(nx - tilt.tx) + Math.abs(ny - tilt.ty) < 0.03) return;   // dead band
    tilt.tx = nx; tilt.ty = ny; if (!tilt.run) { tilt.run = true; tiltStep(performance.now()); }
  }
  function tiltListen(on) {
    if (on === tilt.on) return; tilt.on = on;
    if (on) window.addEventListener('deviceorientation', onTilt, { passive: true }); else { window.removeEventListener('deviceorientation', onTilt); tilt.run = false; }
    try { const N = window.LumenNative; if (N && N.tilt) N.tilt(!!on); } catch (e) { /* the browser's events remain */ }   // in the app the phone's accelerometer is read natively
  }
  /** the app shell reports how the phone leans (degrees, as a browser would) */
  function feed(gamma, beta) { if (!tilt.on) return; tilt.source = 'app'; onTilt({ gamma: +gamma, beta: +beta, app: true }); }

  // ---------------------------------------------------------------- engine additions
  EP._cvQuad = function (p, model, mesh) { p.set('u_mvp', M4.gl(M4.mul(this.projection(), model))); p.set('u_model', M4.gl(model)); (mesh || this.quad).draw(); };
  EP._cvLights = function (p) {
    const d = (this.camera.distance || 2.1) * this.vh, pitch = (this.camera.pitch || 11) * Math.PI / 180;
    p.set('u_eye', [this.vw * 0.5, this.vh * 0.5 + Math.sin(pitch) * d, Math.cos(pitch) * d]);
    p.set('u_light', [this.vw * (0.18 + 0.62 * tilt.x), this.vh * (-0.15 + 0.55 * tilt.y), d * 0.75]);
    p.set('u_use_bg', this.bgTex ? 1 : 0); if (this.bgTex) { this.bind(this.bgTex, 2); p.set('u_bg', 2); }
    const m = MATERIALS[this.cvMat || cfg.material] || MATERIALS.leather, rk = Math.max(0, Math.min(2, cfg.reflectK)); p.set('u_mat', [m[0] * rk, m[1] * rk, m[2] * rk, m[3] * rk]); p.set('u_matp', m[4]);
  };
  const SHADOWS = (h, off) => [[Math.max(h * 0.110, 14), 0.40, h * 0.016, off * 1.9], [Math.max(h * 0.070, 10), 0.55, h * 0.010, off * 1.25], [Math.max(h * 0.012, 3), 0.80, h * 0.003, h * 0.006], [Math.max(h * 0.004, 1.5), 0.55, h * 0.001, h * 0.0025]];
  /** One continuous scene from the closed book (k = 0) to the open book (k = 1). At k = 1 every piece - shadows, board, page
   *  block, page curve, corner radius, margins - is exactly what the normal reading frame draws, so nothing changes shape when
   *  the animation hands over. g: see RP.frame. */
  EP.drawOpening = function (g) {
    const gl = this.gl, th = this.theme, hasBg = !!this.bgTex, ortho = M4.ortho(0, this.vw, this.vh, 0, -4000, 4000);
    const { x, y, w, h, pw, spineX, c, s, k, sgn } = g, ch = h + g.mTop + g.mBot, ov = h * 0.05, rr = h * 0.022 * g.sb;
    // ---- table, shadows under everything that is on it
    let p = this.decor.use();
    p.set('u_env_inner', th.env.inner); p.set('u_env_outer', th.env.outer); p.set('u_env_glow', th.env.glow); p.set('u_cloth', g.leather);
    p.set('u_use_bg', hasBg ? 1 : 0); p.set('u_bg_aspect', this.bgAspect); p.set('u_bg_dim', th.dim ?? 0.3); p.set('u_bg', 2); if (hasBg) this.bind(this.bgTex, 2);
    p.set('u_shift', 0); p.set('u_mode', 3); this._quad(p, 0, 0, this.vw, this.vh, 0, ortho);
    const uL = Math.min(x, spineX + Math.min(0, c) * pw), uR = Math.max(x + w, spineX + Math.max(0, c) * pw), width = uR - uL;
    p.set('u_mode', 0); p.set('u_rect_half', [width / 2, h / 2]);
    for (const [blur, strength, dx, dy] of SHADOWS(h, g.off)) { const mg = blur * 2.2; p.set('u_blur', blur); p.set('u_strength', strength); this._quad(p, uL - mg + dx, y - mg + dy, width + 2 * mg, h + 2 * mg); }
    // ---- the board under the page block: its far end is the spine while closed and slides out under the cover as it lands
    const k2 = Math.min(1, Math.max(0, (k - 0.5) * 2)), grow = k2 * k2 * (3 - 2 * k2), virtD = h * 0.012 + (pw + g.mCov - h * 0.012) * grow;
    const outer = sgn > 0 ? x + w + g.mBlock : x - g.mBlock, qa = spineX - sgn * Math.min(virtD, ov), va = spineX - sgn * virtD;
    const qx = Math.min(qa, outer), qw = Math.abs(outer - qa);
    p.set('u_mode', 2); p.set('u_rect_half', [Math.abs(outer - va) / 2, ch / 2]); p.set('u_blur', rr); p.set('u_shift', (qx + qw / 2) - (va + outer) / 2);
    this._quad(p, qx, y - g.mTop, qw, ch, g.zb); p.set('u_shift', 0);
    const rot = [c, 0, 0, 0, 0, 1, 0, 0, s * 0.42, 0, 1, 0, 0, 0, 0, 1], k3 = k * k * (3 - 2 * k);
    const boardBase = M4.mul(M4.translation(spineX, 0, 1 + (g.zb - 1) * k3), rot), pageBase = M4.mul(M4.translation(spineX, 0, 0), rot);
    const outsideUp = g.front ? g.th < Math.PI / 2 : g.th >= Math.PI / 2, cw = pw + g.mCov;
    // inside of the cover: the other half of the same board (drawn before the page block, which covers the overlap at the hinge)
    const lit = 0.58 + 0.42 * Math.pow(Math.abs(c), 0.7);
    if (!outsideUp) {
      const other = Math.abs(outer - spineX);
      p.set('u_mode', 2); p.set('u_cloth', g.inner.map((v) => v * lit)); p.set('u_rect_half', [(other + cw) / 2, ch / 2]); p.set('u_blur', rr);
      p.set('u_shift', (cw - ov) / 2 - (cw - other) / 2); p.set('u_size', [cw + ov, ch]); p.set('u_mir', c < 0 ? -1 : 1);
      p.mvp(M4.mul(this.projection(), M4.mul(boardBase, M4.mul(M4.translation(-ov, y - g.mTop), M4.scale(cw + ov, ch))))); this.quad.draw(); p.set('u_shift', 0);
      p.set('u_cloth', g.leather); p.set('u_mir', 1);
    }
    // ---- page block and its top page
    const S = L.Stack, bend = this.bend, farX = spineX - sgn * pw, blockX = spineX + sgn * pw, fl = Math.min(farX, blockX), fr = Math.max(farX, blockX), tl = sgn > 0 ? g.tCov : g.tBlock, tr = sgn > 0 ? g.tBlock : g.tCov;
    const key = [farX, y, h, spineX, g.tCov, g.tBlock, bend * 4000].map((v) => Math.round(v * 10) / 10).join('|');
    if (key !== this._cvStKey || !this.stacks.cvbfront) {
      for (const n of ['cvside', 'cvfront', 'cvbside', 'cvbfront']) { const o = this.stacks[n]; if (o) { gl.deleteVertexArray(o.vao); gl.deleteBuffer(o.vbo); gl.deleteBuffer(o.ibo); delete this.stacks[n]; } }
      this._cvStKey = key; this.stackKey = '';
      this._upStack('cvbside', S.buildSide(blockX, y, h, g.tBlock, sgn, h, bend, g.aspect, sgn > 0 ? 12 : 7));
      this._upStack('cvbfront', S.buildFront(fl, fr, y + h, spineX, tl, tr, h, bend, g.aspect, 7, 48, sgn > 0 ? [spineX, fr] : [fl, spineX]));
      this._upStack('cvside', S.buildSide(farX, y, h, g.tCov, -sgn, h, bend, g.aspect, sgn > 0 ? 7 : 12));
      this._upStack('cvfront', S.buildFront(fl, fr, y + h, spineX, tl, tr, h, bend, g.aspect, 7, 48, sgn > 0 ? [fl, spineX] : [spineX, fr]));
    }
    const stacks = (names, m) => { const sp = this.stackProg.use(); sp.set('u_ratio', [1, 1]); sp.set('u_tint', L.gfx && L.gfx.paperTint ? L.gfx.paperTint() : [1, 1, 1]); sp.mvp(m ? M4.mul(this.projection(), m) : this.projection()); sp.set('u_thick', Math.max(g.tBlock, g.tCov)); sp.set('u_spine_x', spineX); sp.set('u_page_h', h); for (const n of names) { const o = this.stacks[n]; if (o) { gl.bindVertexArray(o.vao); gl.drawElements(gl.TRIANGLES, o.n, gl.UNSIGNED_INT, 0); } } };
    stacks(['cvbfront', 'cvbside']);
    this.drawPage(g.blockPage);
    // ---- the cover
    const cp = prog(this).use(); this._cvLights(cp); cp.set('u_alpha', 1); cp.set('u_sweep', g.sweep || 0); cp.set('u_tex', 0); cp.set('u_mask', 1);
    if (Math.abs(c) > 0.02 && s > 0.02) { cp.set('u_mode', 4); cp.set('u_alpha', 0.42 * Math.sqrt(s)); cp.set('u_k', 1); this._cvQuad(cp, M4.mul(M4.translation(spineX, y, 0.5), M4.scale(c * pw * 1.08, h))); cp.set('u_alpha', 1); }
    if (outsideUp) {
      const a = g.art[g.front ? 'front' : 'back']; cp.set('u_mode', 0); cp.set('u_flip', c >= 0 ? 0 : 1); cp.set('u_px', [1 / g.art.W, 1 / g.art.H]); cp.set('u_rr', [cw, ch, rr]);
      cp.set('u_n', c >= 0 ? [-s, 0, Math.max(c, 1e-4)] : [s, 0, Math.max(-c, 1e-4)]); cp.set('u_t', [c, 0, s]);
      if (!a.texA) { a.texA = this.upload(a.alb); a.texM = this.upload(a.mask); }
      this.bind(a.texA, 0); this.bind(a.texM, 1); this._cvQuad(cp, M4.mul(boardBase, M4.mul(M4.translation(0, y - g.mTop), M4.scale(cw, ch))), this.flatMesh);
      gl.activeTexture(gl.TEXTURE0); return;
    }
    // the thin page block that lies on the inside of the cover, then its page
    stacks(['cvfront', 'cvside'], M4.mul(pageBase, M4.mul(M4.scale(-sgn, 1), M4.translation(-spineX, 0, 0))));
    const cpg = g.coverPage; cpg.brightness = lit; cpg.model = M4.mul(pageBase, g.front ? M4.mul(M4.translation(pw, y), M4.scale(-pw, h)) : M4.mul(M4.translation(0, y), M4.scale(pw, h)));
    this.drawPage(cpg); gl.activeTexture(gl.TEXTURE0);
  };
  /** binder's trim: a silk ribbon marker hanging out below the spine and a headband at its top. k fades them in with the opening. */
  EP.drawTrim = function (spineX, top, h, color, k) {
    if (k <= 0.02) return; const p = prog(this).use(); this._cvLights(p); p.set('u_mode', 3); p.set('u_k', 1); p.set('u_n', [0, 0, 1]); p.set('u_t', [1, 0, 0]);
    const rw = h * 0.012, dark = color.map((v) => v * 0.55);
    for (const [dx, w, len, tint, a] of [[rw * 0.55, rw, h * 0.036, dark, 0.85], [-rw * 0.2, rw, h * 0.046, color, 0.95]]) { p.set('u_color', tint); p.set('u_alpha', a * k); this._cvQuad(p, M4.mul(M4.translation(spineX + dx - w / 2, top + h - h * 0.004, 0.5), M4.scale(w, len * k))); }
    const bw = h * 0.016, bh = h * 0.0045; for (let i = 0; i < 4; i++) { p.set('u_color', i % 2 ? color.map((v) => v * 0.8) : [0.80, 0.77, 0.70]); p.set('u_alpha', 0.7 * k); this._cvQuad(p, M4.mul(M4.translation(spineX - bw / 2 + (bw / 4) * i, top - bh * 0.9, 0.5), M4.scale(bw / 4 + 0.5, bh))); }
    p.set('u_alpha', 1);
  };
  /** a soft mirror image of the pages on the table, below the book */
  EP.drawReflection = function (rects, texs, gap, alphas) {
    const p = prog(this).use(); p.set('u_mode', 2); p.set('u_tex', 0); p.set('u_k', 0.24); p.set('u_use_bg', 0);
    rects.forEach((r, i) => { const a = alphas ? alphas[i] : 1; if (!texs[i] || a <= 0.01) return; const hR = r[3] * 0.2; p.set('u_alpha', 0.2 * a * cfg.reflectK); this.bind(texs[i], 0); this._cvQuad(p, M4.mul(M4.translation(r[0], r[1] + r[3] + gap, -gap * 0.5), M4.scale(r[2], hR))); });
  };

  // ---------------------------------------------------------------- reader additions
  const oOpen = RP.open, oFrame = RP.frame, oLayout = RP.layout, oGo = RP._go, oDown = RP._down, oUp = RP._up, oReset = RP._reset;
  const RIBBON = [0.66, 0.12, 0.16];   // crimson silk: reads well on every leather
  const reflOk = () => !(L.gfx && L.gfx.feature && !L.gfx.feature('reflection'));
  const closed = (r) => !!(r.cv && r.cv.t < 0.999);
  function dropArt(r) { const a = r.cvArt; if (!a) return; for (const k of ['front', 'back']) { r.engine.free(a[k].texA); r.engine.free(a[k].texM); } r.cvArt = null; }
  RP._reset = function () { dropArt(this); tiltListen(false); if (this.engine) { this.engine.bendMul = 1; this.engine.board = null; this.engine.softBoard = false; this.engine.cvMat = ''; this.engine.photoPaper = null; } this.cv = null; if (this.canvas) this.canvas.style.opacity = ''; return oReset.call(this); };
  RP.open = async function (source, startPage = 0) {
    const hide = cfg.on && startPage === 0 && !reduced(), own = source && source.binding; if (hide) this.canvas.style.opacity = '0';
    try { await oOpen.call(this, source, startPage); } catch (e) { this.canvas.style.opacity = ''; throw e; } this.cv = null; if (source && source.photoPaper) this.engine.photoPaper = source.photoPaper;   // photo paper is white, whatever the paper of the room: photos keep their colours
    if (own) { this.engine.board = hex3(own.c); this.engine.softBoard = !own.hard; this.engine.cvMat = own.mat; }
    tiltListen(true);
    if (!cfg.on) return; const rec = L.app && L.app.current, ep = this.epoch;
    let art = null; try { let ph = null; if (own && source.board) art = await albumArt(source, this.aspect * 1.03).catch((e) => { console.warn('album cover', e); return null; }); if (ep !== this.epoch) return; if (!art && source && source.coverPhoto) ph = await source.coverPhoto(720).catch(() => null); if (ep !== this.epoch) return; if (!art && rec && rec.coverMode === 'design' && L.studio) art = await L.studio.art3d(rec, this.aspect * 1.03).catch(() => null); if (ep !== this.epoch) return; if (!art) art = await artwork(rec ? rec.title : '', rec ? rec.id : '', this.aspect * 1.03, ph, source.type === 'album' ? T('Photo album', 'Fotoğraf albümü') : source.comic ? T('Comic', 'Çizgi roman') : ''); if (ph && ph.close) ph.close(); } catch (e) { console.warn('cover art', e); } if (ep !== this.epoch) return; if (!art) { this.canvas.style.opacity = ''; return; }
    this.cvArt = art;
    if (startPage === 0 && !reduced()) { this.cv = { side: this._cvSide('front'), t: 0, target: 0, sweep: -1.2 }; this._cvPose(); this._cvRun(); setTimeout(() => { if (ep === this.epoch && this.cv && this.cv.t === 0) this.openCover(true); }, 1500); }
    this.frame(); this.canvas.style.opacity = ''; this.requestFrame();
  };
  RP._cvPose = function () { if (this.mode === 'focus' && this.cv && this.cv.t < 1) { const f = this.cv.side === 'front' ? 1 : 0; const k = ease(this.cv.t); this.focusPos = this.focusTarget = f + (this.focus - f) * k; } };
  RP._cvRun = function () {
    if (this._cvLoop) return; this._cvLoop = true; let last = performance.now();
    const step = (now) => {
      const cv = this.cv; if (!cv || !this.src) { this._cvLoop = false; return; }
      const dt = Math.max(0, Math.min(0.12, (now - last) / 1000)); last = now; /* the first frame's timestamp can be older than the moment the run started */ let busy = false;
      if (cv.t !== cv.target) { const d = dt / 0.95 * (this.animMul || 1); cv.t = cv.target > cv.t ? Math.min(cv.target, cv.t + d) : Math.max(cv.target, cv.t - d); busy = true; this._cvPose(); if (cv.t >= 1) { this.cv = null; this.focusPos = this.focusTarget = this.focus; const ep = this.epoch; setTimeout(() => { if (ep === this.epoch) this._emit(); }, 140); } }   // the page settles a moment before the bars and the rest react
      if (this.cv && cv.sweep < 1.2 && cv.t < 0.5) { cv.sweep += dt * 1.1; busy = true; }
      this.requestFrame(); if (busy) requestAnimationFrame(step); else this._cvLoop = false;
    };
    requestAnimationFrame(step);
  };
  /** fade the canvas out, change state, fade back in (used when the cover cannot swing because pages lie on both sides) */
  RP._cvFade = function (fn) { const c = this.canvas; c.style.transition = 'opacity .2s'; c.style.opacity = '0'; setTimeout(() => { fn(); this.frame(); c.style.opacity = '1'; setTimeout(() => { c.style.transition = ''; c.style.opacity = ''; }, 240); }, 210); };
  /** 'front' / 'back' cover <-> the side of the open book it lies on; a book read from right to left has its front cover at the other side */
  RP._cvSide = function (s) { return this.flip ? (s === 'front' ? 'back' : 'front') : s; };
  RP.closeCover = function (side) {
    if (!this.src || !this.cvArt || this.curl.busy) return false; if (this.cv && this.cv.target === 0) return true;
    side = this._cvSide(side || 'front'); this.clearSel && this.clearSel(); if (this.zoom > 1.02) this.resetZoom(true);
    const swing = !reduced() && (side === 'front' ? this.cur === 0 : !this.canNext);
    if (swing) { this.cv = { side, t: 1, target: 0, sweep: -1.2 }; this.cv.t = 0.999; this._cvRun(); }
    else this._cvFade(() => { this.cv = { side, t: 0, target: 0, sweep: -1.2 }; this._cvPose(); this._cvRun(); });
    this.ev.cover && this.ev.cover(true, this._cvSide(side)); return true;
  };
  /** [auto]: the cover swinging open by itself right after a book is opened makes no sound; a reader's own swipe or tap does */
  RP.openCover = function (auto) {
    const cv = this.cv; if (!cv || cv.target === 1) return false;
    const swing = !reduced() && (cv.side === 'front' ? this.cur === 0 : !this.canNext);
    if (swing) { cv.target = 1; this._cvRun(); } else this._cvFade(() => { this.cv = null; this.focusPos = this.focusTarget = this.focus; this._emit(); });
    this.ev.cover && this.ev.cover(false, this._cvSide(cv.side)); return true;
  };
  RP.layout = function () {
    const lay = oLayout.call(this), cv = this.cv;
    if (cv && cv.t < 1 && this.mode === 'spread') { const sh = (1 - ease(cv.t)) * lay.pw / 2 * (cv.side === 'front' ? -1 : 1); lay.rects = lay.rects.map((r) => [r[0] + sh, r[1], r[2], r[3], r[4]]); }
    else if (cv && cv.t < 1) {
      // the closed book is the page plus its boards, block edge and the lift towards the camera: on a narrow screen a page that
      // fills the width would push that past the edge, so the closed book sits a little smaller and grows to full size as it opens
      const W = this.engine.vw, H = this.engine.vh, s = CLOSED_FIT + (1 - CLOSED_FIT) * ease(cv.t), pw = lay.pw * s, ph = lay.ph * s;
      const xL = (W - pw) / 2 - this.focusPos * pw, y = H / 2 - ph / 2;
      Object.assign(lay, { pw, ph, y, rects: [[xL, y, pw, ph, 1], [xL + pw, y, pw, ph, 0]] });
    }
    return lay;
  };
  RP.frame = function () {
    const e = this.engine, cv = this.cv;
    if (this.ov) this.ov.style.visibility = cv && cv.t < 1 ? 'hidden' : '';
    const texOf = (i) => (i >= 0 && this.tex.get(i) ? this.tex.get(i).tex : null);
    if (!cv || cv.t >= 1 || !this.cvArt || !this.src) {
      e.bendMul = 1; oFrame.call(this);
      if (cfg.on && this.cvArt && this.src && e.vw && this.zoom < 1.02 && !this.gest) { const lay = this.layout(); e.drawTrim(lay.rects[1][0], lay.rects[0][1], lay.ph, RIBBON, 1); }
      if (cfg.reflect && reflOk() && this.src && e.vw && this.zoom < 1.02 && !this.gest) { const lay = this.layout(), th = L.Stack.thickness(this.readNow(), this.count, lay.ph), gap = lay.ph * 0.05 + 0.6 * Math.max(th.left, th.right), sl = this.slot, k = sl ? this.curl.settled : 0, old = [0, 1].map((s) => texOf(this.pageAt(s)));
        if (k < 1) e.drawReflection(lay.rects, old, gap, [1 - k, 1 - k]); if (k > 0) e.drawReflection(lay.rects, [0, 1].map((s) => texOf(s === sl.slotNo ? sl.under : sl.back)), gap, [k, k]);   // the mirror image changes over while the sheet lands
      }
      return;
    }
    if (!e.vw) return; e.clear(); const lay = this.layout(); e.ref = lay.ref; this._applyCamera();
    const front = cv.side === 'front', k = ease(cv.t), th = front ? k * Math.PI : (1 - k) * Math.PI, bs = front ? 1 : 0, rect = lay.rects[bs], [x, y, w, h] = rect;
    e.bendMul = k;   // the pages of a closed book lie flat; the gutter curve grows as the cover opens
    const read = this.cur / Math.max(this.count - 1, 1), tk = L.Stack.thickness(read, this.count, h), tBlock = front ? tk.right : tk.left, tCov = front ? tk.left : tk.right, tMax = Math.max(tk.left, tk.right);
    const mix = (a, b) => a + (b - a) * k, lc = hex3(this.cvArt.color[0]), cl = e.board || e.theme.cloth, sb = e.softBoard ? 0.3 : 1;
    const page = (slot, strength) => { const idx = this.pageAt(slot); return { tex: this.texFor(idx), x: lay.rects[slot][0], y, w: lay.pw, h, alpha: 1, brightness: 1, spine: slot === 1 ? 0 : 1, spineStrength: strength, stack: slot === 0 ? read : 1 - read, seed: ((idx % 7) + 7) % 7 }; };
    e.drawOpening({ front, k, th, c: Math.cos(th), s: Math.sin(th), sgn: front ? 1 : -1, x, y, w, h, pw: lay.pw, spineX: lay.rects[1][0], aspect: w / Math.max(h, 1e-6),
      tBlock, tCov, mBlock: mix(h * 0.014 * sb, h * 0.03 * sb + 0.5 * tBlock), mCov: mix(h * 0.014 * sb, h * 0.03 * sb + 0.5 * tCov), mTop: mix(h * 0.01 * sb, h * 0.012 * sb), mBot: mix(h * 0.014 * sb, h * 0.020 * sb + 0.26 * tMax), sb,
      zb: -h * 0.012 * sb - 0.9 * tMax, off: h * (0.014 + 0.012 * (1 - Math.abs(2 * read - 1))),
      leather: lc.map((v, i) => v * 0.9 + (cl[i] - v * 0.9) * k), inner: lc.map((v, i) => v * 1.25 + (cl[i] - v * 1.25) * k),
      art: this.flip ? Object.assign({}, this.cvArt, { front: this.cvArt.back, back: this.cvArt.front }) : this.cvArt, sweep: cv.sweep, blockPage: page(bs, k), coverPage: page(1 - bs, k) });
    e.drawTrim(lay.rects[1][0], y, h, RIBBON, Math.min(1, Math.max(0, (k - 0.55) * 2.6)));
    if (cfg.reflect && reflOk()) { const land = Math.min(1, Math.max(0, (k - 0.75) * 4)); e.drawReflection(lay.rects, [0, 1].map((s2) => texOf(this.pageAt(s2))), lay.ph * 0.05 + 0.6 * tMax, [0, 1].map((s2) => (s2 === bs ? 1 : land * land))); }
  };
  RP._go = function (forward) {
    if (closed(this)) { const cv = this.cv; if (cv.target === 0 && cv.t <= 0.001 && ((cv.side === 'front') === !!forward)) this.openCover(); return true; }
    const ok = oGo.call(this, forward);
    if (!ok && cfg.on && this.cvArt && this.src && !this.curl.busy) { if (!forward && !this.canPrev) return this.closeCover(this._cvSide('front')); if (forward && !this.canNext) return this.closeCover(this._cvSide('back')); }
    return ok;
  };
  RP._down = function (e) { if (closed(this)) { this._cvDown = e.pointerId; return; } return oDown.call(this, e); };
  RP._up = function (e) { if (this._cvDown != null) { const mine = this._cvDown === e.pointerId; if (mine) { this._cvDown = null; if (this.cv && this.cv.target === 0 && this.cv.t <= 0.001) this.openCover(); } return; } return oUp.call(this, e); };
  L.bookcover = { coverLayout, checkLayout, feed, cfg, set(patch) { Object.assign(cfg, patch); save(); const r = L.app && L.app.reader; if (r && r.src) { if (!cfg.on && r.cv) { r.cv = null; r.focusPos = r.focusTarget = r.focus; } r.requestFrame(); } }, artwork, fitText, tilt, MATERIALS, get msaa() { const r = L.app && L.app.reader; if (!r) return 0; const gl = r.engine.gl; return gl.getContextAttributes().antialias ? gl.getParameter(gl.SAMPLES) : 0; } };
})();
