/* Pagae 4.5 - the shelf of the Home screen: the books of the reader, standing in space, turned with the finger.
 *
 * The models come from Blender (tools/home_shelf/book.py), three.js draws them (the bundle that .pagae pages already use, loaded only now).
 * What makes it smooth:
 *   - the finger moves an ordinary, invisible scroller (.hs-rail) over the picture. Throwing, stopping and snapping are the phone's own, so they
 *     feel like every other list, and pages behind keep scrolling whatever this file does; the scene only follows it
 *   - nothing is drawn while nothing moves: no loop runs on a resting screen
 *   - covers are decoded away from the main thread and given to the graphics card one per picture, never during a throw
 *   - if pictures come late the scene gets coarser, and in the end gives way to the plain card, which is always there underneath
 * The card with title, page and "Continue" stays ordinary HTML; it shows the book in the middle. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k, ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, out = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 4);
  const FOV = 27, DPR = [2.25, 1.6, 1.15], NEAR = 3.25, TALL = 0.68, SHOWN = 4.2, LAND = 1.35;
  const calm = () => document.documentElement.classList.contains('rm') || matchMedia('(prefers-reduced-motion:reduce)').matches;
  const url = (n) => new URL(n, document.baseURI).href;

  // light in the space of the screen: a cover keeps the colours it has everywhere else in the app
  const BOOK_V = `attribute vec4 color; attribute vec3 bend; uniform float u_bend; varying vec3 v_n, v_p; varying vec2 v_uv, v_k; varying vec3 v_o;
void main(){ v_uv = uv; v_k = color.rg; v_o = position; vec4 p = modelViewMatrix * vec4(position + bend * u_bend, 1.0); v_p = p.xyz; v_n = normalMatrix * normal; gl_Position = projectionMatrix * p; }`;
  const BOOK_F = `uniform sampler2D u_map; uniform vec3 u_cloth, u_tint; uniform float u_cover, u_lit, u_mirror, u_ready, u_leaf; varying vec3 v_n, v_p, v_o; varying vec2 v_uv, v_k;
float hash(float x) { return fract(sin(x * 91.7) * 4371.3); }
/* a printed page from a distance: a heading and paragraphs whose last lines are short */
float print(vec2 p) { float r = (0.86 - p.y) * 27.0, l = floor(r), f = fract(r), w = max(fwidth(r), 0.001), last = step(0.72, hash(l + 3.0)), end = mix(0.87, 0.30 + 0.45 * hash(l), last), on = step(0.13, p.x) * step(p.x, end) * step(0.0, l) * step(l, 20.0) * step(0.5, abs(l - 1.0)); float ink = smoothstep(0.30 - w, 0.30 + w, f) * (1.0 - smoothstep(0.62 - w, 0.62 + w, f)); float word = 0.55 + 0.45 * step(0.16, fract(p.x * (15.0 + 5.0 * hash(l * 1.7)) + hash(l))); return on * ink * word * clamp(1.5 - w * 1.6, 0.0, 1.0); }
void main(){
  vec3 n = normalize(v_n), e = normalize(-v_p), l = normalize(vec3(-0.42, 0.62, 0.78)), h = normalize(l + e); if (u_mirror > 0.5) { l.y = -l.y; h = normalize(l + e); }
  vec3 base = u_cloth; float gloss = 0.10, inside = step(v_o.z, 0.0);
  if (u_cover > 0.5) { vec2 q = v_uv; vec3 pic = texture2D(u_map, q).rgb; base = mix(u_cloth, pic, u_ready); base = mix(base, vec3(0.90, 0.87, 0.80), inside * step(0.004, q.x)); gloss = 0.22 * (1.0 - inside); base *= 1.0 - 0.30 * exp(-abs(q.x - 0.028) * 120.0) * (1.0 - inside); }
  else if (u_leaf > 0.5) { n = gl_FrontFacing ? n : -n; vec2 q = gl_FrontFacing ? v_uv : vec2(1.0 - v_uv.x, v_uv.y); base = vec3(0.955, 0.925, 0.86) * (1.0 - 0.62 * print(q)); base *= 1.0 - 0.28 * exp(-v_uv.x * 14.0); gloss = 0.0; }
  else if (v_k.g > 0.5 && v_o.z > 0.0445) { base = vec3(0.955, 0.925, 0.86) * (1.0 - 0.62 * print(vec2((v_o.x - 0.02) / 0.63, v_uv.y))); base *= 1.0 - 0.34 * exp(-max(v_o.x - 0.01, 0.0) * 17.0); gloss = 0.0; }
  else if (v_k.g > 0.5) { float t = v_o.z * 330.0, w = fwidth(t); base = vec3(0.94, 0.905, 0.83) * (1.0 - 0.17 * (0.5 + 0.5 * sin(t * 6.2832 * 0.5)) * clamp(1.2 - w, 0.0, 1.0)); gloss = 0.0; }
  float d = dot(n, l), lit = 0.60 + 0.44 * clamp(d * 0.72 + 0.28, 0.0, 1.0), s = pow(max(dot(n, h), 0.0), 34.0) * gloss, rim = pow(1.0 - max(dot(n, e), 0.0), 3.0) * 0.16;
  vec3 c = base * lit * mix(0.42, 1.0, v_k.r) * u_lit + vec3(1.0, 0.96, 0.90) * s * u_lit + u_tint * rim * u_lit;
  float a = 1.0; if (u_mirror > 0.5) { a = 0.26 * pow(clamp(1.0 - v_o.y * 2.1, 0.0, 1.0), 1.6); }
  gl_FragColor = vec4(c, a);
}`;
  // a little light behind the books, so that dark covers do not sink into a dark page
  const GLOW_F = 'uniform vec3 u_tint; uniform float u_a; varying vec2 v_uv; void main(){ vec2 p = v_uv * 2.0 - 1.0; float g = pow(max(1.0 - length(p), 0.0), 2.0), n = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - 0.5; gl_FragColor = vec4(mix(u_tint, vec3(1.0), 0.45), clamp(g * u_a + n * 0.006 * step(0.002, g), 0.0, 1.0)); }';
  const SHADE_F = 'uniform sampler2D u_map; uniform float u_a; varying vec2 v_uv; void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, texture2D(u_map, v_uv).r * u_a); }', SHADE_V = 'varying vec2 v_uv; void main(){ v_uv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  // the pages that come out of the dark with the books: one draw, everything from the time and one random number per page
  const LEAF_V = `attribute vec4 a_r; uniform float u_t; varying float v_a, v_l; varying vec2 v_uv;
mat3 turn(vec3 a, float g){ float c = cos(g), s = sin(g); a = normalize(a); return mat3(c + a.x * a.x * (1.0 - c), a.y * a.x * (1.0 - c) + a.z * s, a.z * a.x * (1.0 - c) - a.y * s, a.x * a.y * (1.0 - c) - a.z * s, c + a.y * a.y * (1.0 - c), a.z * a.y * (1.0 - c) + a.x * s, a.x * a.z * (1.0 - c) + a.y * s, a.y * a.z * (1.0 - c) - a.x * s, c + a.z * a.z * (1.0 - c)); }
void main(){
  v_uv = uv; float t = clamp((u_t - a_r.w * 0.45) / (0.75 + 0.5 * a_r.z), 0.0, 1.0), k = t * t, far = mix(-13.0, 4.6, k), g = a_r.x * 6.2832 + t * 2.4, w = (0.25 + 1.35 * a_r.y) * (0.25 + 0.75 * t);
  vec3 p = position; p.z += 0.045 * sin(p.x * 26.0 + u_t * 9.0 + a_r.x * 9.0); mat3 m = turn(a_r.xyz - 0.45, u_t * (2.0 + 4.0 * a_r.y) + a_r.z * 6.0); p = m * p; vec3 n = m * vec3(0.0, 0.0, 1.0);
  v_l = 0.55 + 0.45 * abs(dot(normalize(n), normalize(vec3(-0.4, 0.6, 0.7)))); v_a = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.80, 1.0, t)); gl_Position = projectionMatrix * viewMatrix * vec4(p + vec3(cos(g) * w, 0.52 + sin(g) * w * 0.8, far), 1.0); }`;
  const LEAF_F = 'varying float v_a, v_l; varying vec2 v_uv; void main(){ float r = step(0.14, v_uv.x) * step(v_uv.x, 0.86) * step(0.1, v_uv.y) * step(v_uv.y, 0.9) * step(0.5, fract(v_uv.y * 11.0)); gl_FragColor = vec4(vec3(0.95, 0.88, 0.74) * v_l * (1.0 - 0.26 * r), v_a); }';

  let S = null, making = null, bad = false, waits = false, first = true, sleepT = 0;
  const fit = () => { try { return !bad && document.documentElement.dataset.gfx !== 'lite' && !!window.WebGL2RenderingContext && !(navigator.deviceMemory && navigator.deviceMemory < 2) && L.app.store.get('homeStage', 1) !== 0; } catch (e) { return !bad; } };

  class Stage {
    async make() {
      const [H, glb, shade] = await Promise.all([import(url('vendor/three.pagae.min.mjs')), fetch(url('assets/home/book.glb')).then((r) => r.arrayBuffer()), this.picture(url('assets/home/shadow.webp'))]);
      const c = this.canvas = document.createElement('canvas'); c.className = 'hs-c'; c.setAttribute('aria-hidden', 'true'); this.H = H;
      this.r = new H.WebGLRenderer({ canvas: c, alpha: true, antialias: true, powerPreference: 'high-performance' }); this.r.setClearColor(0, 0); this.q = 0;
      c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; quit(this); });
      const g = await new Promise((ok, no) => new H.GLTFLoader().parse(glb, '', ok, no)); this.geo = {}; g.scene.traverse((n) => { if (n.isMesh) { const q = this.geo[n.name] = n.geometry, m = q.morphAttributes.position; q.userData.at = n.position.clone(); const z = q.attributes.position.clone(); if (m) z.array.set(m[0].array); else z.array.fill(0); q.setAttribute('bend', z); q.morphAttributes = {}; } });
      this.scene = new H.Scene(); this.eye = new H.PerspectiveCamera(FOV, 1, 0.1, 40); this.books = []; this.list = []; this.pos = this.vel = 0; this.lean = { x: 0, v: 0 }; this.flap = { x: 0, v: 0 }; this.up = 0; this.land = calm() ? 9 : 0; this.tint = new H.Color(0.3, 0.8, 0.7); this.tick = this.tick.bind(this); this.late = 0; this.seen = 0;
      this.none = new H.Texture(Object.assign(document.createElement('canvas'), { width: 1, height: 1 })); this.none.needsUpdate = true;
      const st = this.shade = new H.Texture(shade); st.flipY = false; st.colorSpace = H.NoColorSpace; st.needsUpdate = true;
      this.mShade = new H.ShaderMaterial({ vertexShader: SHADE_V, fragmentShader: SHADE_F, uniforms: { u_map: { value: st }, u_a: { value: 0.5 } }, transparent: true, depthWrite: false });
      this.glow = new H.Mesh(new H.PlaneGeometry(3.9, 2.2), new H.ShaderMaterial({ vertexShader: SHADE_V, fragmentShader: GLOW_F, uniforms: { u_tint: { value: this.tint }, u_a: { value: 0.2 } }, transparent: true, depthWrite: false })); this.glow.position.set(0, 0.34, -1.9); this.glow.renderOrder = -5; this.scene.add(this.glow);
      this.leaf = new H.Mesh(this.geo.Leaf, this.mat(false, false)); this.leaf.material.side = H.DoubleSide; this.leaf.material.uniforms.u_leaf.value = 1; this.leaf.position.copy(this.geo.Leaf.userData.at); this.leaf.frustumCulled = false; this.leaf.visible = false;
      this.gShade = new H.PlaneGeometry(1.36, 0.68); this.gShade.rotateX(-Math.PI / 2);
      const p = new H.PlaneGeometry(0.13, 0.18, 6, 1), G = new H.InstancedBufferGeometry(), n = 64, a = new Float32Array(n * 4); G.index = p.index; G.attributes.position = p.attributes.position; G.attributes.uv = p.attributes.uv; for (let i = 0; i < a.length; i++) a[i] = Math.random(); G.setAttribute('a_r', new H.InstancedBufferAttribute(a, 4)); G.instanceCount = n;
      this.leaves = new H.Mesh(G, new H.ShaderMaterial({ vertexShader: LEAF_V, fragmentShader: LEAF_F, uniforms: { u_t: { value: 0 } }, transparent: true, side: H.DoubleSide, depthWrite: false })); this.leaves.frustumCulled = false; this.leaves.renderOrder = 5; this.leaves.visible = false; this.scene.add(this.leaves);
      return this;
    }
    picture(src, tall) { const i = new Image(); i.decoding = 'async'; i.src = src; return i.decode().then(() => (tall ? createImageBitmap(i, { resizeHeight: Math.min(tall, i.naturalHeight), resizeWidth: Math.round(Math.min(tall, i.naturalHeight) * i.naturalWidth / i.naturalHeight), resizeQuality: 'high' }) : i)); }
    mat(cover, mirror) { const H = this.H; return new H.ShaderMaterial({ vertexShader: BOOK_V, fragmentShader: BOOK_F, uniforms: { u_map: { value: this.none }, u_cloth: { value: new H.Color(0.16, 0.17, 0.2) }, u_tint: { value: this.tint }, u_cover: { value: cover ? 1 : 0 }, u_lit: { value: 1 }, u_mirror: { value: mirror ? 1 : 0 }, u_ready: { value: 0 }, u_leaf: { value: 0 }, u_bend: { value: 0 } }, transparent: !!mirror, side: mirror ? H.DoubleSide : 0 }); }
    /** one book: cover on its hinge, body, shadow, and the same upside down for the floor */
    book(b) {
      const H = this.H, o = { b, g: new H.Group(), wide: TALL, mats: [], tex: null, ask: false, turn: 0 }, half = (mirror) => { const g = new H.Group(), front = new H.Mesh(this.geo.Front, this.mat(true, mirror)), body = new H.Mesh(this.geo.Body, this.mat(false, mirror)); front.position.copy(this.geo.Front.userData.at); g.add(front, body); for (const m of [front, body]) { m.matrixAutoUpdate = true; m.frustumCulled = false; if (mirror) m.renderOrder = -1; } o.mats.push(front.material, body.material); return { g, front }; };
      o.real = half(false); o.low = half(true); o.low.g.scale.y = -1; o.floor = new H.Mesh(this.gShade, this.mShade); o.floor.position.set(TALL / 2, 0.001, 0); o.floor.renderOrder = -2; o.g.add(o.real.g, o.low.g, o.floor); this.scene.add(o.g); return o;
    }
    drop(o) { if (this.leaf && this.leaf.parent === o.real.g) this.leaf.removeFromParent(); this.scene.remove(o.g); o.gone = true; for (const m of o.mats) m.dispose(); if (o.tex) { o.tex.dispose(); if (o.tex.image.close) o.tex.image.close(); } }
    /** the shelf and its books [{ id, title, art }]; a book that was there before keeps what it has */
    show(box, list) {
      this.box = box; this.rail = box.querySelector('.hs-rail'); if (this.canvas.parentElement !== box) box.insertBefore(this.canvas, box.firstChild);
      const old = new Map(this.books.map((o) => [o.b.id, o])); this.books = list.map((b) => { const o = old.get(b.id); if (o && o.b.art === b.art) { old.delete(b.id); o.b = b; return o; } return this.book(b); }); for (const o of old.values()) this.drop(o); this.list = list;
      const css = getComputedStyle(document.documentElement), hex = (css.getPropertyValue('--accent') || '').trim(), bg = getComputedStyle(document.body).backgroundColor.match(/\d+/g) || [0, 0, 0]; if (/^#[0-9a-f]{6}$/i.test(hex)) this.tint.setRGB(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)); this.light = (+bg[0] + +bg[1] + +bg[2]) / 3 > 128; this.mShade.uniforms.u_a.value = this.light ? 0.42 : 0.75;
      this.rail.addEventListener('scroll', this.tick0 = this.tick0 || (() => this.wake()), { passive: true }); this.hub = box.closest('.hub'); if (this.hub && this.hub !== this.hubOn) { this.hubOn = this.hub; this.hub.addEventListener('scroll', () => this.wake(), { passive: true }); }
      if (!this.ro) { this.ro = new ResizeObserver(() => this.size()); } this.ro.disconnect(); this.ro.observe(box); this.mid = -1; this.size(); this.feed();
    }
    size() {
      const b = this.box; if (!b || !b.clientWidth) return; const w = b.clientWidth, h = b.clientHeight, d = Math.min(window.devicePixelRatio || 1, DPR[this.q]); if (this.w !== w || this.h !== h || this.d !== d) { this.w = w; this.h = h; this.d = d; this.r.setPixelRatio(d); this.r.setSize(w, h, false); this.eye.aspect = w / h; this.eye.updateProjectionMatrix(); if (this.drawn) this.draw(); /* a new size empties the canvas: the picture goes in at once, or the shelf blinks */ }
      const kid = this.rail.firstElementChild; this.pitch = kid ? kid.offsetWidth : w * 0.5; this.read(); this.wake();
    }
    read() { const p = this.pitch ? clamp(this.rail.scrollLeft / this.pitch, -0.6, this.list.length - 0.4) : 0; return p; }
    /** covers, the nearest first: one at a time, never while the shelf moves */
    async feed() {
      if (this.feeding) return; this.feeding = true; try { for (;;) {
        const o = this.books.filter((x) => !x.ask && Math.abs(this.books.indexOf(x) - this.pos) < SHOWN + 1.5).sort((a, b) => Math.abs(this.books.indexOf(a) - this.pos) - Math.abs(this.books.indexOf(b) - this.pos))[0]; if (!o || this.gone) break; o.ask = true; let im = null; try { im = o.b.art ? await this.picture(o.b.art, 720) : null; } catch (e) { im = null; } if (!im) im = this.plain(o.b.title);
        while (Math.abs(this.vel) > 0.6 && !this.gone) await new Promise((r) => setTimeout(r, 60)); if (this.gone || o.gone) { if (im.close) im.close(); continue; }
        const H = this.H, t = new H.Texture(im); t.flipY = false; t.colorSpace = H.NoColorSpace; t.minFilter = H.LinearMipmapLinearFilter; t.magFilter = H.LinearFilter; t.anisotropy = Math.min(4, this.r.capabilities.getMaxAnisotropy()); t.needsUpdate = true; this.r.initTexture(t); o.tex = t; o.wide = clamp(im.width / im.height, 0.5, 1.5);
        const k = Object.assign(document.createElement('canvas'), { width: 4, height: 6 }).getContext('2d', { willReadFrequently: true }); k.drawImage(im, 0, 0, 4, 6); const p = k.getImageData(0, 0, 1, 6).data; let c = [0, 0, 0]; for (let i = 0; i < p.length; i += 4) for (let j = 0; j < 3; j++) c[j] += p[i + j] / 1530; c = c.map((v) => v * 0.9 + 0.015);
        for (const m of o.mats) { m.uniforms.u_map.value = t; m.uniforms.u_cloth.value.setRGB(...c); } o.fade = calm() ? 1 : 0; this.wake(); await new Promise((r) => requestAnimationFrame(r));
      } } finally { this.feeding = false; }
    }
    /** a cover for a book that has none: its title on cloth */
    plain(title) { const c = Object.assign(document.createElement('canvas'), { width: 340, height: 500 }), g = c.getContext('2d'); let h = 0; for (const x of title) h = (h * 31 + x.codePointAt(0)) % 360; g.fillStyle = `hsl(${h} 26% 24%)`; g.fillRect(0, 0, 340, 500); g.strokeStyle = 'rgba(255,240,210,.35)'; g.lineWidth = 2; g.strokeRect(22, 22, 296, 456); g.fillStyle = '#f3ead8'; g.font = '600 32px system-ui'; g.textAlign = 'center'; let y = 120, l = ''; for (const w of title.split(/\s+/).slice(0, 14)) { if (l && g.measureText(l + ' ' + w).width > 260) { g.fillText(l, 170, y, 270); y += 42; l = w; } else l = l ? l + ' ' + w : w; } g.fillText(l, 170, y, 270); return c; }
    wake() { if (this.on || this.gone || !this.box || !this.box.isConnected) return; this.on = true; this.was = 0; requestAnimationFrame(this.tick); }
    tick(now) {
      if (!this.on || this.gone) return; if (!this.box.isConnected || !this.box.offsetParent || this.hold) { this.on = false; return; }
      const gap = this.was ? now - this.was : 16.7, dt = Math.min(gap, 50) / 1000; if (this.was && !this.opening) this.watch(gap); this.was = now; const more = this.step(dt); this.draw(); if (more) requestAnimationFrame(this.tick); else { this.on = false; if (this.coarser) { this.coarser = false; this.q++; this.size(); } }   // never sharp to soft while the shelf moves
    }
    /** pictures that keep coming late: coarser, and in the end the plain card */
    watch(gap) { if (gap > 250) return; this.seen++; this.late += gap > 24 ? 1 : 0; if (this.seen < 50) return; const bad = this.late / this.seen; this.seen = this.late = 0; if (bad < 0.35) return; if (this.q < DPR.length - 1) this.coarser = true; else if (bad > 0.8) { this.poor = (this.poor || 0) + 1; if (this.poor > 2) quit(this, true); } }
    /** a spring that swings over a little (the covers have weight) */
    spring(o, w, f, damp, dt) { const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { o.v += ((w - o.x) * f * f - 2 * damp * f * o.v) * h; o.x += o.v * h; } return Math.abs(o.v) > 0.004 || Math.abs(w - o.x) > 0.0015; }
    step(dt) {
      const p = this.read(), still = calm(), v = dt > 0 ? (p - this.pos) / dt : 0; let more = false; this.vel += (v - this.vel) * (1 - Math.exp(-dt * 18)); if (Math.abs(p - this.pos) > 1e-4 || Math.abs(this.vel) > 0.01) more = true; this.pos = p; if (still) { this.vel = 0; this.lean.x = this.flap.x = 0; }
      else { more = this.spring(this.lean, clamp(this.vel, -7, 7), 13, 0.62, dt) || more; more = this.spring(this.flap, Math.min(Math.abs(this.vel), 6), 11, 0.42, dt) || more; }
      if (this.land < LAND + 0.4 && !this.hold) { this.land += dt; more = true; } const top = this.hub ? clamp(this.hub.scrollTop / Math.max(this.h, 1), 0, 1.1) : 0; if (Math.abs(top - this.up) > 1e-3) more = true; this.up = top; if (this.opening) { this.opening.t += dt; more = this.opening.t < 1.6; if (!more) this.opening = null; }
      for (const o of this.books) if (o.tex && o.fade < 1) { o.fade = Math.min(1, o.fade + dt * 5); more = true; } const m = clamp(Math.round(p), 0, this.list.length - 1); if (m !== this.mid && this.list.length) { this.mid = m; this.feed(); } return more;
    }
    place() {
      const n = this.books.length, up = this.up, op = this.opening, push = op ? ease(0, 0.9, op.t) : 0; this.eye.position.set(0, 0.66 + 0.75 * up, NEAR - 0.7 * push); this.eye.lookAt(0, 0.42 - 0.10 * up, 0);
      const lead = op ? op.i : clamp(Math.round(this.pos), 0, n - 1); this.leaf.visible = false; this.glow.material.uniforms.u_a.value = (this.light ? 0 : 0.17) * ease(0.2, 1.1, this.land);
      for (let i = 0; i < n; i++) {
        const o = this.books[i], d = i - this.pos, a = Math.min(Math.abs(d), 1), s = Math.sign(d), far = Math.max(Math.abs(d) - 1, 0); o.g.visible = Math.abs(d) < SHOWN; if (!o.g.visible) continue;
        const turned = a * a * (3 - 2 * a), k = out((this.land - 0.10 - Math.abs(d) * 0.09) / 0.95), w = o.wide / TALL, tall = o.wide > 0.8 ? 0.8 / o.wide : 1;
        let x = s * (0.80 * turned + 0.36 * far), y = 0, z = -0.62 * turned - 0.16 * far, ry = -s * turned * 0.98 + (1 - turned) * 0.20 - this.lean.x * 0.045, rz = -this.lean.x * 0.012, rx = -0.16 * up;
        if (k < 1) { const c = 1 - k; x = mix(x, s * 0.1, c); z -= 11 * c; y += 0.45 * c; ry += (s || 1) * 2.8 * c; rz += 0.5 * c * (s || 1); }
        const g = o.g, W = o.wide * tall; g.rotation.set(rx, ry, rz); g.scale.set(w * tall, tall, 1); g.position.set(x - Math.cos(ry) * W / 2, y, z + Math.sin(ry) * W / 2);
        const flap = Math.min(0.42, Math.max(0, this.flap.x) * 0.050 * (0.55 + 0.45 * a)) + (k < 1 ? 0.8 * (1 - k) : 0) + (op && i === op.i ? 2.35 * ease(0, 0.75, op.t) : 0); o.real.front.rotation.y = -flap; o.low.front.rotation.y = -flap;
        const lit = (1 - 0.30 * turned - 0.10 * Math.min(far, 2)) * (op && i !== op.i ? 1 - 0.7 * push : 1) * ease(0.0, 0.5, k); if (i === lead) { const f = this.leaf, mine = op && i === op.i; if (f.parent !== o.real.g) o.real.g.add(f); f.visible = flap > 0.02; f.rotation.y = mine ? -2.28 * ease(0.16, 0.98, op.t) : -flap * 0.6; f.material.uniforms.u_bend.value = mine ? 0.7 * Math.sin(Math.PI * ease(0.1, 1.0, op.t)) : 0; f.material.uniforms.u_lit.value = lit; }
        for (const m of o.mats) { m.uniforms.u_lit.value = lit; m.uniforms.u_ready.value = o.tex ? o.fade : 0; } o.floor.visible = o.low.g.visible = k > 0.85 && this.q < 2;
      }
      const fly = this.land < LAND && !calm() && this.land > 0; this.leaves.visible = fly; if (fly) this.leaves.material.uniforms.u_t.value = this.land;
    }
    draw() { if (this.lost || this.gone) return; this.place(); this.r.render(this.scene, this.eye); this.drawn = (this.drawn || 0) + 1; }
    /** everything is built and compiled before the film lets go, so that the first moving picture is on time */
    async warm() { this.place(); this.leaves.visible = true; for (const o of this.books) o.g.visible = true; try { await this.r.compileAsync(this.scene, this.eye); } catch (e) { /* the first picture compiles it */ } this.draw(); }
    arrive() { this.hold = false; if (!calm()) { this.land = 0; } this.wake(); }
    /** the book under this place of the screen; the ones in front first */
    hit(x) { const r = this.canvas.getBoundingClientRect(), v = new this.H.Vector3(); let best = -1, near = 9; for (let i = 0; i < this.books.length; i++) { const o = this.books[i], d = Math.abs(i - this.pos); if (!o.g.visible || d > near) continue; const e = [0, TALL].map((k) => { v.set(k, 0.5, 0); o.g.localToWorld(v); v.project(this.eye); return r.left + (v.x + 1) / 2 * r.width; }); if (x >= Math.min(...e) - 6 && x <= Math.max(...e) + 6) { best = i; near = d; } } return best; }
    /** the cover opens while the reader is being started; nothing waits for it */
    open(i) { if (calm() || this.opening) return; this.opening = { t: 0, i: i == null ? this.mid : i }; this.wake(); }
    free() { if (this.gone) return; this.gone = true; this.on = false; if (this.ro) this.ro.disconnect(); if (this.leaf) { this.leaf.removeFromParent(); this.leaf.material.dispose(); } if (this.glow) { this.glow.geometry.dispose(); this.glow.material.dispose(); } for (const o of this.books) this.drop(o); this.books = []; if (this.geo) for (const g of Object.values(this.geo)) g.dispose(); for (const x of [this.shade, this.none, this.mShade, this.gShade]) if (x) x.dispose(); if (this.leaves) { this.leaves.geometry.dispose(); this.leaves.material.dispose(); } this.r.dispose(); if (!this.lost) this.r.forceContextLoss(); this.canvas.remove(); }
  }
  /** this scene is given up; poor: this phone cannot draw it well, so it is not tried again */
  function quit(s, poor) { if (S !== s) return; S = null; const b = s.box; if (b && b.isConnected) { const sec = b.closest('.hs'), list = s.list; sec.classList.remove('live'); if (s.lost && !poor) comeBack(sec, list); } if (poor) { bad = true; try { L.app.store.set('homeStage', 0); } catch (e) { /* only for this time */ } } s.free(); }

  /** the phone took the drawing surface away (often while the app was in the background): the plain cards stand in until the shelf is built again */
  let tries = 0; function comeBack(sec, list) { if (++tries > 4) return; const go = () => { if (document.hidden) { document.addEventListener('visibilitychange', () => setTimeout(go, 300), { once: true }); return; } if (!S && !making && sec.isConnected && sec.offsetParent) mount(sec, list); }; setTimeout(go, 700); }

  /** puts the shelf into box (.hs) for these books. Gives true once it can be seen; until then, and if it cannot be, the plain card stands there */
  async function mount(sec, list) {
    clearTimeout(sleepT); if (!fit() || !list.length) return false; const box = sec.querySelector('.hs-stage'); if (S && S.box === box && S.list === list && sec.classList.contains('live')) { S.opening = null; S.wake(); return true; }
    try { if (!S) { making = making || new Stage().make().finally(() => { making = null; }); const s = await making; if (!S) S = s; } if (!sec.isConnected) return false; const s = S; if (first) s.hold = waits; sec.classList.add('live'); s.show(box, list); if (first) { first = false; await Promise.race([s.warm(), new Promise((r) => setTimeout(r, 900))]); if (!s.hold) s.arrive(); } else s.land = 9; s.wake(); return true; } catch (e) { console.info('home shelf: ' + (e && e.message)); bad = true; sec.classList.remove('live'); if (S) quit(S); return false; }
  }
  /** the page with the shelf was left: after a while its memory is given back */
  function rest() { clearTimeout(sleepT); sleepT = setTimeout(() => { if (S && !(S.box && S.box.isConnected && S.box.offsetParent)) { const s = S; S = null; s.free(); } }, 20000); }
  const trim = () => { if (S && !(S.box && S.box.isConnected && S.box.offsetParent)) { const s = S; S = null; s.free(); } };   // the phone needs memory: at once instead of after 20 s
  L.homeStage = { mount, rest, trim, fit, hit: (x) => (S && S.box && S.box.isConnected ? S.hit(x) : -1), open: (i) => { if (S) S.open(i); }, wait: (v) => { waits = v; }, arrive: () => { waits = false; if (S && S.hold) S.arrive(); }, get now() { return S; }, Stage };
})();
