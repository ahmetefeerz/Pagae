/* Pagae 2.1 - graphics quality: one source of truth for what the user picked, what the phone can do and what is really running.
 *
 *   selected   what the user chose: auto | low (Battery saver) | normal (Balanced) | high | ultra
 *   preset     what "auto" resolved to (same as selected otherwise)
 *   active     what the renderer is doing right now: curl profile, render size, features, and every fallback with its reason
 *
 * Rules: capability, not device names, decides. Ultra is never hidden: if one part of it cannot run, that part falls back and the
 * reason is listed. When page turns are slow the renderer first draws fewer pixels, and only then simplifies the page curl; the
 * user's choice is never changed behind their back. A hot phone gives the extra pixels back until it cools down.
 * A hidden diagnostics panel (tap the version in Settings five times) shows all of it, with frame times. */
(() => {
  'use strict';
  const L = window.Lumen, RP = L.Reader.prototype, EP = L.Engine.prototype, SH = window.LUMEN_SHADERS;
  const T = (en, tr) => (L.i18n ? L.i18n.t(en, tr) : en), $ = (id) => document.getElementById(id);

  // ---- an "ultra" curl profile: the high shader on a denser mesh, deeper shadows, finer paper
  if (L.PROFILES && !L.PROFILES.ultra) {
    L.PROFILES.ultra = Object.assign({}, L.PROFILES.high, { mesh_u: 192, mesh_v: 160, shadow: 0.68, specular: 0.18, grain: 0.014, smoothing: 0.006 });
  }
  // ---- the light on resting pages can move a little with the phone (same brightness on flat paper, so text contrast is unchanged)
  { const a = 'const vec3 KEY_LIGHT = vec3(-0.3244, -0.4867, 0.8111);'; if (SH.flat_f.indexOf(a) >= 0) SH.flat_f = SH.flat_f.replace(a, 'uniform vec3 u_key;\n#define KEY_LIGHT u_key'); }
  // ---- 1.8: "lite", the lightest page turn: the low shader on a coarse mesh, no shine, no grain, no self shadow
  if (L.PROFILES && !L.PROFILES.lite && L.PROFILES.low) {
    L.PROFILES.lite = Object.assign({}, L.PROFILES.low, { mesh_u: 28, mesh_v: 18, specular: 0, fresnel: 0, grain: 0, self_shadow: false, advanced_shadow: false });
  }
  // ---- the lamp follows the phone (u_tl: lean -1..1, u_tla: 0 off / 1 on). On the paper: a warm pool of light that drifts over the
  //      sheet, a slow gradient toward the lamp, the gutter shaded deeper on the page turned away from it, and the paper's
  //      relief showing under raking light. On the desk: the pool of lamplight moves, the book's shadows fall away from the
  //      lamp, and the bevel of the cover board is lit from the lamp's side. With u_tla = 0 everything is exactly as before.
  { const tone = 'vec3 tone = vec3(0.945, 0.915, 0.850);', uni = 'uniform vec3 u_paper;';
    const add = `// lamp that follows the phone
    float sx = (spine < 0.5) ? 1.0 : -1.0;                                   // +1: this page lies right of the spine
    vec2 lp = vec2(-0.16, -0.20) + u_tl * vec2(0.46, 0.44);                  // lamp centre over the sheet (rest: upper left)
    float pool = exp(-dot(pv - lp, pv - lp) / 0.30);
    light *= 1.0 + u_tla * (0.160 * pool - 0.070 + 0.110 * dot(pv, u_tl));
    light *= 1.0 - u_tla * u_spine_strength * 0.17 * sx * u_tl.x * (mid + 0.6 * falloff);
    // satin sheen: a broad soft band where the sheet mirrors the lamp, sliding across the page as the phone leans
    float sb = dot(pv - lp * 0.55, normalize(vec2(0.80, 0.60)));
    light *= 1.0 + u_tla * 0.075 * exp(-sb * sb / 0.016) * (0.45 + 0.55 * length(u_tl));
    // the far corner of the sheet falls into shade
    light *= 1.0 - u_tla * 0.055 * smoothstep(0.35, 0.95, length(pv - lp));
    light *= 1.0 + u_tla * 7.0 * u_grain * dot(vec2(dFdx(pgv), dFdy(pgv)), u_tl);      // relief: the slope of the grain already looked up above
    ` + tone + `
    tone *= mix(vec3(1.0), vec3(1.035, 1.004, 0.940), u_tla * pool);          // low golden light`;
    const grainLine = 'light *= 1.0 + 2.0 * u_grain * paper_grain(uv);';
    for (const k of Object.keys(SH)) { const f = SH[k]; if (typeof f !== 'string' || f.indexOf(tone) < 0 || f.indexOf('u_tla') >= 0 || f.indexOf(uni) < 0 || f.indexOf(grainLine) < 0) continue; SH[k] = f.replace(grainLine, 'float pgv = paper_grain(uv); light *= 1.0 + 2.0 * u_grain * pgv;').replace(tone, add).replace(uni, uni + '\nuniform vec2 u_tl;\nuniform float u_tla;'); }
    let d = SH.decor_f;
    if (d && d.indexOf('u_tla') < 0) {
      d = d.replace('uniform float u_blur;', 'uniform float u_blur;\nuniform vec2 u_tl;\nuniform float u_tla;')
        .replace('vec2 lq = (v_uv - vec2(0.30, 0.16)) * vec2(1.0, 1.15);', 'vec2 lq = (v_uv - vec2(0.30, 0.16) - u_tla * u_tl * vec2(0.34, 0.30)) * vec2(1.0, 1.15);')
        .replace('col += u_env_glow * (0.60 - 0.42 * float(u_use_bg)) * exp(-dot(lq, lq) * 5.0);', 'col += u_env_glow * (0.60 + 0.30 * u_tla - 0.42 * float(u_use_bg)) * exp(-dot(lq, lq) * 5.0);\n        col += (u_env_inner * 0.50 + u_env_glow * 0.25) * u_tla * (1.0 - float(u_use_bg)) * exp(-dot(lq, lq) * 2.2);     // the wide spill of the lamp on the desk')
        .replace('cloth *= 1.0 + bevel * 0.60 * dot(gdir, vec2(-0.55, -0.83));', 'cloth *= 1.0 + bevel * 0.60 * dot(gdir, normalize(vec2(-0.55, -0.83) + u_tla * u_tl * vec2(0.95, 0.95)));')
        .replace('vec2 p = (v_uv - 0.5) * u_size;\n        vec2 q = abs(p) - u_rect_half;', 'vec2 p = (v_uv - 0.5) * u_size + u_tla * u_tl * vec2(1.35, 1.10) * u_blur;      // shadows fall away from the lamp\n        vec2 q = abs(p) - u_rect_half;');
      // shafts of low golden light through the dust of the room (drawn last, added to the picture): beams fanning out from the
      // lamp just outside the screen, a soft halo near it, and motes that catch the light. All of it slides as the phone leans.
      d = d.replace('void main() {', `float sh_hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
    if (u_mode == 5) {
        vec2 asp = vec2(u_size.x / max(u_size.y, 1.0), 1.0);
        vec2 src = (vec2(0.08, -0.20) + u_tl * vec2(0.62, 0.16)) * asp;
        vec2 dv = v_uv * asp - src; float r = length(dv); float a = atan(dv.x, dv.y);
        float b1 = 0.5 + 0.5 * sin(a * 8.0 + u_tl.x * 2.1 + 1.3);
        float b2 = 0.5 + 0.5 * sin(a * 21.0 - u_tl.x * 3.4 + u_tl.y * 1.7);
        float b3 = 0.5 + 0.5 * sin(a * 47.0 + u_tl.y * 3.9 + 0.7);
        float beams = b1 * b1 * 0.52 + b2 * b2 * b2 * 0.32 + b3 * b3 * b3 * b3 * 0.16;
        float reach = exp(-r * 1.25) * smoothstep(0.0, 0.30, dv.y + 0.22);
        float halo = exp(-r * r * 2.6);
        vec2 mp = v_uv * asp * 46.0 + u_tl * vec2(3.0, 2.0); vec2 cell = floor(mp); float hsh = sh_hash(cell);
        vec2 mo = fract(mp) - 0.5 - (vec2(sh_hash(cell + 3.1), sh_hash(cell + 7.7)) - 0.5) * 0.6;
        float mote = step(0.972, hsh) * smoothstep(0.10, 0.0, length(mo)) * (0.5 + 0.5 * beams);
        float amt = u_strength * (beams * reach * 0.62 + halo * 0.42 + mote * reach * 1.6);
        vec3 gold = mix(vec3(1.0, 0.80, 0.50), vec3(1.0, 0.93, 0.76), halo);
        f_color = vec4(gold * amt, 0.0);
        return;
    }`);
      SH.decor_f = d;
    } }
  // ---- the edges of the page block take the colour of the chosen paper (warm, sepia, grey, night...)
  { const a = 'paper *= 0.994 + 0.012 * h;'; if (SH.stack_f.indexOf(a) >= 0 && SH.stack_f.indexOf('u_tint') < 0) SH.stack_f = SH.stack_f.replace(a, a + ' paper *= u_tint;').replace('uniform float u_thick;', 'uniform vec3 u_tint;\nuniform float u_thick;'); }
  function paperTint() { const P = L.paper; if (!P || !P.config || !P.PAPERS) return [1, 1, 1]; const c = P.config, d = P.PAPERS.find((x) => x.id === c.paper); return d && d.edge && (c.set || c.paper !== 'classic') ? d.edge : [1, 1, 1]; }
  const oStacks = EP._drawStacks; EP._drawStacks = function (...a) { this.stackProg.use().set('u_tint', paperTint()); return oStacks.apply(this, a); };
  const KEY0 = [-0.3244, -0.4867, 0.8111];
  const oDrawPage = EP.drawPage;
  EP.drawPage = function (d) {
    const t = L.bookcover && L.bookcover.tilt, on = t && t.have && feature('tilt') && L.bookcover.cfg.tilt; let k = KEY0;
    if (on) { const x = KEY0[0] + 0.30 * t.x * fx.tilt, y = KEY0[1] + 0.22 * t.y * fx.tilt, z = KEY0[2], n = Math.hypot(x, y, z); k = [x / n, y / n, z / n]; }
    const f = this.flat.use(); f.set('u_key', k); this._key = k; f.set('u_tl', lamp.tl()); f.set('u_tla', lamp.k()); return oDrawPage.call(this, d);
  };
  /** the lamp: where the phone's lean puts it, and whether the moving light is allowed (setting + graphics preset) */
  const lamp = { on: () => !!(feature('tilt') && L.bookcover && L.bookcover.cfg.tilt), k: () => (lamp.on() ? fx.tilt : 0), tl: () => { const t = L.bookcover && L.bookcover.tilt; return t && t.have ? [t.x, t.y] : [0, 0]; } };
  function lampOn(e) { const tl = lamp.tl(), a = lamp.k(); e.decor.use().set('u_tl', tl); e.decor.set('u_tla', a); for (const q in e.curlProgs) { const p = e.curlProgs[q].use(); p.set('u_tl', tl); p.set('u_tla', a); } }
  for (const name of ['drawBookDecor', 'drawOpening', 'drawCurl']) { const o = EP[name]; if (o) EP[name] = function (...a) { lampOn(this); return o.apply(this, a); }; }
  /** light shafts over the finished picture (additive). Strength follows the graphics preset; off with the moving light. */
  const SHAFTS = { normal: 0.10, high: 0.15, ultra: 0.18 };
  EP.drawShafts = function () {
    const c = L.bookcover.cfg, k = (SHAFTS[st.preset] || SHAFTS[fx.shaftFrom] || 0) * fx.shafts * (c.shafts === false ? 0 : Math.max(0, Math.min(1.5, c.shaftK == null ? 0.5 : +c.shaftK))); if (!k || !lamp.on() || fx.tilt <= 0.001 || !this.vw) return; const gl = this.gl, p = this.decor.use();
    p.set('u_mode', 5); p.set('u_strength', k); p.set('u_tl', lamp.tl()); p.set('u_tla', 1);
    gl.blendFunc(gl.ONE, gl.ONE); this._quad(p, 0, 0, this.vw, this.vh, 0, M4o(this.vw, this.vh)); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
  };
  const M4o = (w, h) => L.M4.ortho(0, w, h, 0, -4000, 4000);
  { const oF = RP.frame; RP.frame = function () { const r = oF.apply(this, arguments); if (this.src && this.engine && this.engine.vw) this.engine.drawShafts(); return r; }; }
  L.gfxLamp = lamp;

  // ---- presets: every line here changes something that is drawn
  const PRESETS = {
    low: { profile: 'low', dprCap: 1.5, mp: 2.6, ss: 1, reflection: false, tilt: false },
    normal: { profile: 'normal', dprCap: 2.5, mp: 4.6, ss: 1, reflection: true, tilt: true },
    high: { profile: 'high', dprCap: 3.5, mp: 7, ss: 1, reflection: true, tilt: true },
    ultra: { profile: 'ultra', dprCap: 4, mp: 9.5, ss: 1.3, reflection: true, tilt: true },
    lite: { profile: 'lite', dprCap: 1.35, mp: 1.3, ss: 1, reflection: false, tilt: false, fxaa: true },
  };
  const ORDER = ['ultra', 'high', 'normal', 'low', 'lite'], SCALES = [1, 0.9, 0.82, 0.74, 0.66, 0.6];
  const st = { selected: 'auto', preset: 'high', scaleStep: 0, profileDrop: 0, fallbacks: [], thermal: 0, hot: false, frames: [], caps: null, native: null, told: false };
  const preset = () => { try { document.documentElement.dataset.gfx = st.preset; } catch (e) { /* no DOM */ } return PRESETS[st.preset] || PRESETS.normal; };
  function feature(name) { const p = preset(); return name === 'reflection' ? (p.reflection || fx.refl > 0.001) : name === 'tilt' ? (p.tilt || fx.tilt > 0.001) : true; }
  // ---- 1.8: a level change is not a jump: the table reflection, the moving light and the light shafts fade in 0.6 s
  const fx = { refl: 1, tilt: 1, shafts: 1, shaftFrom: null };
  function fxTargets() { const p = preset(); return { refl: p.reflection ? 1 : 0, tilt: p.tilt ? 1 : 0, shafts: SHAFTS[st.preset] ? 1 : 0 }; }
  function fxSnap() { const t = fxTargets(); fx.refl = t.refl; fx.tilt = t.tilt; fx.shafts = t.shafts; fx.shaftFrom = null; }
  /** one step of the fades; true while something is still fading */
  function fxStep(dt) {
    const t = fxTargets(), k = Math.min(1, Math.max(0, dt) / 0.6); let moving = false;
    for (const n of ['refl', 'tilt', 'shafts']) { const d = t[n] - fx[n]; if (Math.abs(d) > 0.001) { fx[n] += Math.sign(d) * Math.min(Math.abs(d), k); moving = true; } else fx[n] = t[n]; }
    if (!moving) fx.shaftFrom = null; return moving;
  }
  { const oR = EP.drawReflection; if (oR) EP.drawReflection = function (rects, texs, gap, alphas) { const a = fx.refl; if (a >= 0.999) return oR.call(this, rects, texs, gap, alphas); return oR.call(this, rects, texs, gap, rects.map((_, i) => (alphas ? alphas[i] : 1) * a)); }; }

  // ---- what this phone can do
  function nativeInfo() { try { const n = window.LumenNative; if (n && n.deviceInfo) return JSON.parse(n.deviceInfo()); } catch (e) { /* older shell */ } return null; }
  function caps(gl) {
    if (st.caps && (!gl || st.caps.fromReader)) return st.caps;
    let own = null; if (!gl) { try { own = document.createElement('canvas'); gl = own.getContext('webgl2'); } catch (e) { gl = null; } }
    const c = { webgl2: !!gl, fromReader: !own && !!gl, renderer: '', vendor: '', maxTex: 0, samples: 0, cores: navigator.hardwareConcurrency || 0, memGb: navigator.deviceMemory || 0, dpr: window.devicePixelRatio || 1, screen: [screen.width, screen.height] };
    if (gl) {
      try { const x = gl.getExtension('WEBGL_debug_renderer_info'); c.renderer = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); c.vendor = String(gl.getParameter(x ? x.UNMASKED_VENDOR_WEBGL : gl.VENDOR) || ''); } catch (e) { /* hidden */ }
      c.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0; c.aniso = !!gl.getExtension('EXT_texture_filter_anisotropic');
      try { c.samples = gl.getContextAttributes().antialias ? gl.getParameter(gl.SAMPLES) : 0; } catch (e) { /* ignore */ }
      c.software = /swiftshader|llvmpipe|software/i.test(c.renderer);
      if (own) { const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }
    }
    st.native = st.native || nativeInfo(); if (st.native && st.native.ramMb) c.ramGb = Math.round(st.native.ramMb / 102.4) / 10;
    st.caps = c; return c;
  }
  /** "auto": memory, cores and the GPU's limits decide (never a model name) */
  function autoPick() {
    const c = caps(), ram = c.ramGb || c.memGb || 4, lowRam = !!(st.native && st.native.lowRam);
    if (!c.webgl2 || c.software || lowRam || ram < 3 || (c.cores && c.cores < 6)) return 'low';
    if (ram >= 11 && c.cores >= 8 && c.maxTex >= 8192) return 'ultra';   // deviceMemory stops at 8, so this needs the real figure from the app shell
    if (ram >= 6 && c.cores >= 8 && c.maxTex >= 4096) return 'high';
    return 'normal';
  }

  // ---- applying a choice
  function note(code, text) { if (!st.fallbacks.some((f) => f.code === code)) st.fallbacks.push({ code, text }); }
  // what was learned about this phone: how far each preset had to be scaled down to keep the screen's own frame rate.
  // Remembered between books so the first page turns are not rough again; forgotten when the user picks a level by hand.
  const FIT = 'lumen.gfxfit2';   // 'gfxfit' (2.1.1 - 1.0 build 36) was learned from a wrong frame clock and is ignored
  const fitGet = () => { try { return JSON.parse(localStorage.getItem(FIT) || '{}'); } catch (e) { return {}; } };
  const fitSet = (preset, step) => { try { const f = fitGet(); f[preset] = step; localStorage.setItem(FIT, JSON.stringify(f)); } catch (e) { /* ignore */ } };
  function forget() { try { localStorage.removeItem(FIT); } catch (e) { /* ignore */ } }
  /** the time one frame takes when nothing is late on this screen: measured, so a 120 Hz panel that the WebView drives at 60 is judged at 60 */
  function budget() { const hz = st.native && st.native.hz ? st.native.hz : 0, floor = hz ? 920 / hz : 6.5, f = st.frames; if (f.length >= 40) { const q = f.slice().sort((x, y) => x - y); return Math.max(floor, q[Math.floor(q.length * 0.1)]); } return hz ? 1000 / hz : 16.7; }   // never below what the screen can physically show
  RP.setQuality = function (q) {
    if (!PRESETS[q] && q !== 'auto') q = 'auto';
    st.selected = q; st.preset = q === 'auto' ? autoStart() : q; st.pend = null; st.aframes = []; st.scaleStep = 0; st.profileDrop = 0; st.fallbacks = []; st.told = false; this.slowCount = 0; this.frameMs = 16; st.win = 0; st.late = 0; st.frames.length = 0;
    { const k = Math.min(SCALES.length - 1, fitGet()[st.preset] | 0); if (k > 0) { st.scaleStep = k; st.told = true; note('scale', SCALE_NOTE()); } }
    caps(this.engine.gl); applyProfile(this); fxSnap(); this.requested = q; applyThermal(this, true); this.resize(); this.frame(); return this.engine.effective;
  };
  function applyProfile(r) {
    r.engine.lite = st.preset === 'lite'; liteUi();
    const want = ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(preset().profile) + st.profileDrop)], eff = r.engine.setQuality(want);
    r.curl.setQuality(eff || 'low');
    if (eff !== want) note('shader', T('The page-curl shader of this level did not compile on this GPU; the next one is used.', 'Bu düzeyin sayfa kıvrımı gölgelendiricisi bu GPU\'da derlenemedi; bir alttaki kullanılıyor.'));
  }
  RP.resize = function () {
    const p = preset(), r = this.canvas.getBoundingClientRect(), dev = window.devicePixelRatio || 1; let d = Math.min(dev * p.ss, p.dprCap);
    if (st.hot && p.ss > 1) d = Math.min(dev, p.dprCap);
    d *= st.still ? 1 : SCALES[st.scaleStep]; const px = r.width * r.height * d * d, cap = p.mp * 1e6; if (px > cap) d *= Math.sqrt(cap / px);
    const max = this.engine.maxTex || 4096, lim = max / Math.max(r.width, r.height, 1); if (d > lim) { d = lim; note('maxtex', T('The picture is limited by the largest texture this GPU supports.', 'Görüntü, bu GPU\'nun desteklediği en büyük doku boyutuyla sınırlı.')); }
    const from = this.dpr; this.dpr = Math.max(0.75, d); this.dprCap = this.dpr;
    this.engine.resize(Math.round(r.width * this.dpr), Math.round(r.height * this.dpr)); this._rescaled(from); this.requestFrame(); if (this.src) this.ensureTextures();
  };
  const SCALE_NOTE = () => T('Drawn with fewer pixels so page turns keep this screen\'s full frame rate.', 'Sayfa çevirme bu ekranın tam kare hızında kalsın diye daha az pikselle çiziliyor.');
  /** Page turns that miss the screen's rhythm: fewer pixels first, a simpler curl only when turns are really slow.
   *  Judged against the frame time this screen really delivers (8.3 ms at 120 Hz, 16.7 at 60), in windows of 60 moving frames:
   *  more than a fifth of them late -> one step down. The chosen preset stays selected. */
  RP._adapt = function (cpu, dt) {
    if (!this.curl.active || !this.engine.effective) { this.slowCount = 0; return; }
    const ms = st.lastD; if (!ms || ms > 250) return;               // the real time between two frames; nothing to judge on the first frame after a pause
    this.frameMs = (this.frameMs || 16) + (ms - (this.frameMs || 16)) * 0.15;
    st.win++; if (ms > budget() * 1.5) st.late++;
    let changed = false;
    if (st.win >= 60) {
      const bad = st.late / st.win > 0.2; st.win = 0; st.late = 0;
      if (bad && st.scaleStep < SCALES.length - 1) { st.scaleStep++; fitSet(st.preset, st.scaleStep); note('scale', SCALE_NOTE()); this.resize(); changed = true; }
    }
    if (!changed && st.selected !== 'auto' && st.scaleStep >= SCALES.length - 1 && this.frameMs > 34 && ++this.slowCount > 20 && this.engine.effective !== 'low' && this.engine.effective !== 'lite') {   // Auto changes the level itself (analyze)
      this.slowCount = 0; this.frameMs = 16; st.profileDrop++; applyProfile(this); changed = true;
      note('curl', T('Page turns were still slow, so a simpler page curl is used.', 'Sayfa çevirme hâlâ yavaştı; daha sade bir sayfa kıvrımı kullanılıyor.'));
    }
    if (!changed) return;
    if (!st.told && st.selected !== 'auto') { st.told = true; this.ev.quality && this.ev.quality(this.engine.effective, false); }   // Auto stays quiet
    if (L.gfx.onChange) L.gfx.onChange();
  };
  // ---- heat (Android reports 0 none .. 3 severe .. 6 shutdown)
  function applyThermal(r, quiet) {
    const n = nativeInfo(); if (n) st.native = n; const t = n && typeof n.thermal === 'number' ? n.thermal : 0; st.thermal = t;
    const hot = t >= 3; if (hot === st.hot) return; st.hot = hot;
    if (hot) { note('thermal', T('The phone is hot, so extra resolution is paused until it cools down.', 'Telefon ısındı; soğuyana kadar ek çözünürlük duraklatıldı.')); if (st.scaleStep < 1) st.scaleStep = 1; }
    else { st.fallbacks = st.fallbacks.filter((f) => f.code !== 'thermal'); }
    if (!quiet && r) { r.resize(); if (L.gfx.onChange) L.gfx.onChange(); }
  }
  setInterval(() => { const r = L.app && L.app.reader; if (r && r.src && !document.hidden && window.LumenNative && window.LumenNative.deviceInfo) applyThermal(r, false); }, 20000);

  // ---- 3.0: fewer pixels only while something moves. A book that lies still is drawn at the preset's full resolution again, so
  //      a slower phone never reads softer text than its screen can show. The first touch goes back to the moving size.
  const busyNow = (r) => r.curl.active || !!r.gest || !!(r.cv && r.cv.t !== r.cv.target) || r.pts.size > 0;
  function goStill(r) {
    clearTimeout(st.stillT); if (st.still || !st.scaleStep || st.hot) return;
    st.stillT = setTimeout(() => { if (st.still || !st.scaleStep || st.hot || !r.src || busyNow(r)) return; st.still = true; r.resize(); r.frame(); }, 260);
  }
  function goMoving(r) { clearTimeout(st.stillT); if (!st.still) return; st.still = false; if (st.scaleStep) { r.resize(); r.frame(); } }
  for (const n of ['_down', 'turn']) { const o = RP[n]; RP[n] = function (...a) { if (this.src) goMoving(this); return o.apply(this, a); }; }

  // ---- frame times while something moves (a ring of the last 240 intervals)
  const oTick = RP._tick;
  // The time between two frames is taken from the frame clock itself. (The reader's own "last" is reset to the current time
  // whenever its loop restarts - on a touch, say - so the first interval after that is a fraction of a frame and must not count.)
  RP._tick = function (now) {
    const prev = st.tickT, moving = this.curl.active || !!this.cv || !!this.gest, d = prev ? now - prev : 0; st.tickT = now; st.lastD = d > 0 && d < 250 ? d : 0;
    const fading = fxStep(st.lastD ? st.lastD / 1000 : 0.016);
    oTick.call(this, now); if (!this.running) { st.tickT = 0; goStill(this); }
    if (moving && st.lastD) { st.frames.push(st.lastD); if (st.frames.length > 240) st.frames.shift(); if (st.selected === 'auto') { st.aframes.push(st.lastD); analyze(); } }
    // a new level (Auto) waits for a calm moment: no page turning, no cover moving, no finger on the book, no zoom animation
    if (st.pend && !this.curl.active && !(this.cv && this.cv.t !== this.cv.target) && !this.gest && Math.abs(this.zoomT - this.zoom) < 0.002) applyPending(this);
    if ((fading || (st.pend && !(this.curl.active && this.curl.still))) && !this.running) this.requestFrame();   // a page held still waits without frames: it moves again before it lands
  };
  // ---- Auto (1.8): starts at Balanced, then the phone's real page turns decide - one step at a time, up or down, quietly.
  const AUTO = 'lumen.gfxAuto3', LADDER = ['lite', 'low', 'normal', 'high', 'ultra'];
  function autoGet() { try { const a = JSON.parse(localStorage.getItem(AUTO) || 'null'); return a && typeof a === 'object' ? a : null; } catch (e) { return null; } }
  function autoSet(a) { try { localStorage.setItem(AUTO, JSON.stringify(a)); } catch (e) { /* private mode */ } }
  function autoStart() {
    const a = autoGet(); if (a && PRESETS[a.p]) return a.p;
    const c = caps(); if (!c.webgl2 || c.software) return 'lite'; if (st.native && st.native.lowRam) return 'low';
    return 'normal';
  }
  /** judged over 90 moving frames against the frame time this screen really delivers; a level that was too slow twice is not tried again */
  function analyze() {
    if (st.selected !== 'auto' || st.pend || st.aframes.length < 90) return;
    const f = st.aframes; st.aframes = []; const b = budget(), q = f.slice().sort((x, y) => x - y), p90 = q[Math.floor(q.length * 0.9)], late = f.filter((v) => v > b * 1.5).length / f.length;
    const i = LADDER.indexOf(st.preset), a = autoGet() || { p: st.preset, bad: {} }; a.bad = a.bad || {}; let next = null;
    if (late > 0.2 || p90 > b * 2.2) { a.bad[st.preset] = (a.bad[st.preset] || 0) + 1; if (i > 0) next = LADDER[i - 1]; }
    else if (late < 0.04 && p90 < b * 1.25) { const cap = LADDER.indexOf(autoPick()); if (i >= 0 && i < cap && (a.bad[LADDER[i + 1]] || 0) < 2) next = LADDER[i + 1]; }
    st.lastAuto = { late: Math.round(late * 100), p90: Math.round(p90 * 10) / 10, budget: Math.round(b * 10) / 10, from: st.preset, to: next };
    if (next) { a.p = next; st.pend = next; } else a.p = st.preset; autoSet(a);
  }
  function applyPending(r) {
    const p = st.pend; st.pend = null; if (!PRESETS[p] || p === st.preset) return;
    fx.shaftFrom = SHAFTS[st.preset] ? st.preset : null;    // light shafts fade out with the strength they had
    st.preset = p; st.profileDrop = 0; st.scaleStep = Math.min(SCALES.length - 1, fitGet()[p] | 0); st.frames.length = 0; r.slowCount = 0; r.frameMs = 16;
    applyProfile(r); r.resize(); if (L.gfx.onChange) L.gfx.onChange();
  }
  /** the interface follows the graphics level: no background blur behind bars and buttons at Lite / Battery saver */
  function liteUi() { const on = st.preset === 'lite' || st.preset === 'low'; document.documentElement.classList.toggle('gfx-lite', on); }
  // ---- FXAA: Lite draws into its own picture and smooths the edges in one cheap pass (also used when the canvas has no MSAA)
  const FX_V = '#version 300 es\nout vec2 v_uv;\nvoid main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); v_uv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }';
  const FX_F = `#version 300 es
precision mediump float;
uniform sampler2D u_tex; uniform vec2 u_px; in vec2 v_uv; out vec4 o;
void main() {
  vec3 nw = texture(u_tex, v_uv + vec2(-1.0, -1.0) * u_px).rgb, ne = texture(u_tex, v_uv + vec2(1.0, -1.0) * u_px).rgb;
  vec3 sw = texture(u_tex, v_uv + vec2(-1.0, 1.0) * u_px).rgb, se = texture(u_tex, v_uv + vec2(1.0, 1.0) * u_px).rgb, m = texture(u_tex, v_uv).rgb;
  vec3 W = vec3(0.299, 0.587, 0.114); float lNW = dot(nw, W), lNE = dot(ne, W), lSW = dot(sw, W), lSE = dot(se, W), lM = dot(m, W);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  if (lMax - lMin < max(0.0312, lMax * 0.125)) { o = vec4(m, 1.0); return; }
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float red = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125), rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
  dir = clamp(dir * rcp, vec2(-8.0), vec2(8.0)) * u_px;
  vec3 a = 0.5 * (texture(u_tex, v_uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture(u_tex, v_uv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture(u_tex, v_uv - dir * 0.5).rgb + texture(u_tex, v_uv + dir * 0.5).rgb);
  float lB = dot(b, W); o = vec4((lB < lMin || lB > lMax) ? a : b, 1.0);
}`;
  EP.fxaaBegin = function () {
    const gl = this.gl;
    if (!this._fx) {
      const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      try { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, FX_V)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FX_F)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
        this._fx = { p, tex: gl.createTexture(), fb: gl.createFramebuffer(), vao: gl.createVertexArray(), w: 0, h: 0, uTex: gl.getUniformLocation(p, 'u_tex'), uPx: gl.getUniformLocation(p, 'u_px') };
      } catch (e) { console.warn('fxaa', e); this._fx = { broken: true }; note('fxaa', T('Edge smoothing (FXAA) is not available on this GPU.', 'Kenar yumuşatma (FXAA) bu GPU\'da kullanılamıyor.')); }
    }
    const f = this._fx; if (f.broken) return false;
    if (f.w !== this.vw || f.h !== this.vh) {
      gl.bindTexture(gl.TEXTURE_2D, f.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.vw, this.vh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, f.tex, 0);
      f.depth = f.depth || gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, f.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, this.vw, this.vh); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, f.depth);   // the turning leaf can hang over itself
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); f.broken = true; return false; }
      f.w = this.vw; f.h = this.vh;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb); gl.viewport(0, 0, this.vw, this.vh); this._fxOn = true; return true;
  };
  EP.fxaaEnd = function () {
    if (!this._fxOn) return; this._fxOn = false; const gl = this.gl, f = this._fx;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.vw, this.vh); gl.disable(gl.BLEND);
    gl.useProgram(f.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, f.tex); gl.uniform1i(f.uTex, 0); gl.uniform2f(f.uPx, 1 / this.vw, 1 / this.vh);
    gl.bindVertexArray(f.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
  };
  function fxaaWanted(e) { return !!(e && e.vw > 1 && (preset().fxaa || !e.ctxAA)); }
  { const oF = RP.frame; RP.frame = function () { const e = this.engine; if (!fxaaWanted(e) || !e.fxaaBegin()) return oF.apply(this, arguments); try { return oF.apply(this, arguments); } finally { e.fxaaEnd(); } }; }
  // the WebGL canvas is made before any book opens: without MSAA when the last decision (or the choice) is Lite
  { let q = null; try { q = JSON.parse(localStorage.getItem('lumen.quality') || 'null'); } catch (e) { q = null; } const a = autoGet(); if (q === 'lite' || ((!q || q === 'auto') && a && a.p === 'lite')) L.glAA = false; }
  function frameStats() {
    const f = st.frames.slice().sort((a, b) => a - b); if (f.length < 8) return null;
    const med = f[f.length >> 1], avg = f.reduce((a, b) => a + b, 0) / f.length;
    return { n: f.length, avg, med, p95: f[Math.floor(f.length * 0.95)], worst: f[f.length - 1], dropped: f.filter((v) => v > med * 1.6).length };
  }

  // ---- what is running, in words
  function active() {
    const r = L.app && L.app.reader, e = r && r.engine, p = preset(), c = caps(e && e.gl);
    return { selected: st.selected, preset: st.preset, profile: e ? e.effective : null, width: e ? e.vw : 0, height: e ? e.vh : 0, dpr: r ? r.dpr : 0, scale: SCALES[st.scaleStep], supersample: p.ss > 1 && !st.hot && st.scaleStep === 0,
      msaa: e && e.ctxAA ? (c.samples || 0) : 0, fxaa: !!(e && fxaaWanted(e) && !(e._fx && e._fx.broken)), reflection: p.reflection && !!(L.bookcover && L.bookcover.cfg.reflect), tilt: p.tilt && !!(L.bookcover && L.bookcover.cfg.tilt), selfShadow: !!(e && e.effective && L.PROFILES[e.effective].self_shadow), thermal: st.thermal, fallbacks: st.fallbacks.slice() };
  }
  const NAMES = () => ({ auto: T('Auto', 'Otomatik'), low: T('Battery saver', 'Pil tasarrufu'), normal: T('Balanced', 'Dengeli'), high: T('High', 'Yüksek'), ultra: 'Ultra', lite: 'Lite' });
  const DESCS = () => ({
    auto: T('Starts at Balanced and quietly moves to the level at which this phone turns pages smoothly.', 'Dengeli\'den başlar ve bu telefonun sayfaları akıcı çevirdiği düzeye sessizce geçer.'),
    lite: T('For older phones: the lightest page turn, fewer pixels, edges smoothed by FXAA only. No reflection, moving light or light shafts.', 'Eski telefonlar için: en hafif sayfa çevirme, daha az piksel, kenarlar yalnız FXAA ile yumuşatılır. Yansıma, hareketli ışık ve ışık huzmesi yok.'),
    low: T('Simple page curl, fewer pixels, no table reflection or moving light. Lowest battery use.', 'Sade sayfa kıvrımı, daha az piksel, masa yansıması ve hareketli ışık yok. En az pil kullanımı.'),
    normal: T('Curved pages with moving shadows, table reflection and light that follows the phone.', 'Hareketli gölgeli kavisli sayfalar, masa yansıması ve telefonu izleyen ışık.'),
    high: T('Finer page curl with paper grain and self-shadowing, drawn at the screen\'s full sharpness.', 'Kâğıt dokulu ve kendi gölgesi olan daha ince sayfa kıvrımı; ekranın tam keskinliğinde çizilir.'),
    ultra: T('The finest page mesh and deepest shadows, drawn above screen resolution for the smoothest edges. Uses the most battery.', 'En ince sayfa ağı ve en derin gölgeler; en pürüzsüz kenarlar için ekran çözünürlüğünün üstünde çizilir. En çok pili kullanır.'),
  });
  function summary() {
    const a = active(), n = NAMES(); if (!a.profile) return st.selected === 'auto' ? T('Auto will choose: ', 'Otomatik seçecek: ') + n[st.preset] : '';
    const prof = { low: n.low, normal: n.normal, high: n.high, ultra: 'Ultra', lite: 'Lite' }[a.profile] || a.profile;
    let s = T('Running now: ', 'Şu an çalışan: ') + (st.selected === 'auto' ? n.auto + ' → ' + n[st.preset] + ' · ' : '') + prof + ' · ' + a.width + '×' + a.height + (a.msaa ? ' · ' + a.msaa + 'x MSAA' : '') + (a.fxaa ? ' · FXAA' : '');
    for (const f of a.fallbacks) s += '\n' + f.text;
    return s;
  }

  // ---- diagnostics (for the developer; opened by five taps on the version)
  function report() {
    const a = active(), c = caps(), n = st.native || {}, fs = frameStats(), mem = performance.memory;
    const rows = [['Selected', a.selected], ['Preset', a.preset], ['Curl profile', a.profile || '-'], ['Render size', a.width + ' x ' + a.height + ' (dpr ' + (a.dpr || 0).toFixed(2) + ', scale ' + a.scale + ')'], ['Supersampling', a.supersample ? 'on' : 'off'],
      ['Tilt sensor', (() => { const t = L.bookcover && L.bookcover.tilt; return !t ? 'n/a' : t.have ? (t.source === 'app' ? 'app accelerometer' : 'browser events') + ' · ' + t.n + ' readings · lamp ' + t.x.toFixed(2) + ', ' + t.y.toFixed(2) : (t.on ? 'listening, no reading yet' : 'not listening (open a book in book mode)'); })()],
      ['MSAA samples', a.msaa], ['Edge smoothing', a.msaa ? a.msaa + 'x MSAA' : a.fxaa ? 'FXAA' : 'none'], ['Auto', st.selected !== 'auto' ? 'off' : st.preset + (st.pend ? ' → ' + st.pend + ' (waiting for a calm moment)' : '') + (st.lastAuto ? ' · last check: p90 ' + st.lastAuto.p90 + ' ms, late ' + st.lastAuto.late + '%, budget ' + st.lastAuto.budget + ' ms' : ' · measuring')], ['Reflection / tilt light / self shadow', [a.reflection, a.tilt, a.selfShadow].map((v) => (v ? 'on' : 'off')).join(' / ')],
      ['GPU', (c.vendor + ' ' + c.renderer).trim() || 'hidden by the browser'], ['API', c.webgl2 ? 'WebGL 2 (OpenGL ES 3)' : 'none'], ['Max texture', c.maxTex], ['Anisotropic', c.aniso ? 'yes' : 'no'],
      ['Cores / memory', c.cores + ' / ' + (c.ramGb ? c.ramGb + ' GB (system)' : (c.memGb || '?') + ' GB (browser, capped at 8)')], ['Screen', c.screen.join(' x ') + ' @' + c.dpr + 'x' + (n.hz ? ', ' + Math.round(n.hz) + ' Hz' : '')],
      ['Device', n.model ? n.maker + ' ' + n.model + ' · Android ' + n.release + ' (API ' + n.sdk + ')' : 'not reported (browser)'], ['Frame budget', budget().toFixed(1) + ' ms'], ['Thermal', typeof n.thermal === 'number' ? n.thermal + ' (0 none .. 3 severe)' : 'not reported'],
      ['Frames (while moving)', fs ? fs.n + ' frames · avg ' + fs.avg.toFixed(1) + ' ms · median ' + fs.med.toFixed(1) + ' · p95 ' + fs.p95.toFixed(1) + ' · worst ' + fs.worst.toFixed(1) + ' · late ' + fs.dropped : 'turn a few pages first'],
      ['PDF engine', (() => { const n = L.nativePdf && L.nativePdf.stats(); if (!n) return 'pdf.js'; const avg = (o) => (o.n ? (o.ms / o.n).toFixed(0) + ' ms/page x' + o.n : 'no pages yet'); return (n.enabled ? 'native (Android PDFium) + pdf.js fallback' : n.supported ? 'pdf.js (native available, switched off)' : 'pdf.js (native not available here)') + ' | pdf.js: ' + avg(n.js) + ' | native: ' + avg(n.nat) + (n.engine ? ' (engine ' + n.engine.avgMs.toFixed(0) + ' ms)' : '') + (n.fallbacks ? ' | fallbacks ' + n.fallbacks + ' (' + n.lastError + ')' : '') + (n.off ? ' | off: ' + n.off : ''); })()], ['JS memory', mem ? Math.round(mem.usedJSHeapSize / 1048576) + ' / ' + Math.round(mem.jsHeapSizeLimit / 1048576) + ' MB' : 'not reported'], ['App', 'Pagae ' + (L.VERSION || '')]];
    for (const f of a.fallbacks) rows.push(['Fallback: ' + f.code, f.text]);
    return rows;
  }
  function openDiag() {
    const sh = $('diag-sheet'); if (!sh) return; const esc = L.app.esc, rows = report();
    $('diag-body').innerHTML = rows.map(([k, v]) => `<div class="dg-r"><span>${esc(String(k))}</span><b>${esc(String(v))}</b></div>`).join('');
    sh.classList.remove('hidden');
  }
  function wire() {
    const sh = $('diag-sheet'); if (!sh) return;
    { const row = $('s-npdf-row'), box = $('s-npdf'), N = L.nativePdf; if (row && box && N && N.present()) { const note = $('s-npdf-note'), paint = () => { const off = N.offReason(); box.checked = N.wanted() && !off; if (note) { note.textContent = off === 'crashed' ? T('Switched off by itself: the app closed while this engine was drawing a PDF. You can switch it on again.', 'Kendiliğinden kapandı: bu motor bir PDF çizerken uygulama kapanmıştı. Yeniden açabilirsin.') : ''; note.classList.toggle('hidden', !note.textContent); } }; row.classList.remove('hidden'); paint(); box.onchange = () => { N.set(box.checked); paint(); }; } }
    $('diag-close').onclick = () => sh.classList.add('hidden'); sh.addEventListener('click', (e) => { if (e.target === sh) sh.classList.add('hidden'); });
    $('diag-refresh').onclick = openDiag;
    $('diag-copy').onclick = async () => { const txt = report().map(([k, v]) => k + ': ' + v).join('\n'); try { await navigator.clipboard.writeText(txt); L.app.toast(T('Copied.', 'Kopyalandı.')); } catch (e) { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); L.app.toast(T('Copied.', 'Kopyalandı.')); } catch (e2) { /* ignore */ } ta.remove(); } };
    const ver = $('about-ver'); if (ver && L.VERSION) ver.textContent = 'Pagae · v' + L.VERSION;   // 2.0: the real version, not the 1.0 placeholder
    let taps = 0, tm = 0; if (ver) ver.addEventListener('click', () => { clearTimeout(tm); tm = setTimeout(() => { taps = 0; }, 1600); if (++taps >= 5) { taps = 0; openDiag(); } });
    const ob = window.__lumenBack; window.__lumenBack = () => { if (!sh.classList.contains('hidden')) { sh.classList.add('hidden'); return true; } return ob ? ob() : false; };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();

  L.gfx = { paperTint, PRESETS, state: st, caps, autoPick, feature, active, summary, report, frameStats, names: NAMES, descs: DESCS, openDiag, forget, budget, autoGet, analyze, LADDER, fx, onChange: null };
})();
