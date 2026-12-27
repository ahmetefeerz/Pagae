/* Pagae 4.0 - 3D objects on a .pagae page: GLB models (three.js, loaded only now) and the built-in black hole.
 * All models share one WebGL context: it draws, the picture is copied to the page. So twenty models in a document cost one context, and
 * a model that is not in view costs nothing. A GLB may only use what is inside itself: outside addresses are refused. */
(() => {
  'use strict';
  const L = window.Lumen, P = L.pgd, T = (en, tr) => L.i18n.t(en, tr), RAD = Math.PI / 180, MAX_TRI = 1500000, clamp = P.anim.clamp;
  let three = null, stage = null;
  const load = () => (three = three || import(P.file('vendor/three.pagae.min.mjs')).catch((e) => { three = null; throw e; }));
  async function renderer() {
    const H = await load(); if (stage && !stage.lost) return stage;
    const c = document.createElement('canvas'), r = new H.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' }); r.outputColorSpace = H.SRGBColorSpace; r.toneMapping = H.ACESFilmicToneMapping; r.setPixelRatio(1);
    const pm = new H.PMREMGenerator(r), env = pm.fromScene(new H.RoomEnvironment(), 0.04).texture; pm.dispose(); const me = stage = { H, r, env, lost: false }; c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); me.lost = true; }); return stage;
  }
  class Glb {
    constructor(o, blob) { this.o = o; this.view = Object.assign({ yaw: 30, pitch: 15, dist: 1 }, o.view); this.ready = this._open(blob); this.t = 0; this.clip = o.clip || ''; this.clipAt = 0; this.tone = 0; }
    async _open(blob) {
      const S = await renderer(), H = S.H, man = new H.LoadingManager(); man.setURLModifier((u) => (/^(blob:|data:)/.test(u) ? u : 'data:,')); const buf = await blob.arrayBuffer();
      const g = await new Promise((res, rej) => new H.GLTFLoader(man).parse(buf, '', res, rej)); if (this.gone) return; let tri = 0; const names = new Set();
      g.scene.traverse((n) => { if (n.name) names.add(n.name); if (!n.isMesh) return; const q = n.geometry; tri += (q.index ? q.index.count : q.attributes.position ? q.attributes.position.count : 0) / 3; n.frustumCulled = !n.isSkinnedMesh; for (const m of [].concat(n.material)) for (const k of ['map', 'normalMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'aoMap']) { const x = m && m[k], im = x && x.image; if (im && Math.max(im.width, im.height) > 2048) { const s = 2048 / Math.max(im.width, im.height), c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); x.image = c; x.needsUpdate = true; } } });
      if (tri > MAX_TRI) throw P.fail('heavy', T('This 3D model has too many triangles for a phone. Reduce it in Blender (Decimate) and add it again.', 'Bu 3D model telefon için fazla ayrıntılı. Blender’da sadeleştirip (Decimate) yeniden ekle.')); if (!tri) throw P.fail('type', T('There is nothing to show in this 3D file.', 'Bu 3D dosyada gösterilecek bir şey yok.'));
      const box = new H.Box3().setFromObject(g.scene), mid = box.getCenter(new H.Vector3()), size = box.getSize(new H.Vector3()); this.rad = Math.max(1e-6, size.length() / 2); this.tri = Math.round(tri); this.names = [...names]; g.scene.position.sub(mid); this.mid = mid;
      this.scene = new H.Scene(); this.scene.environment = S.env; this.scene.add(g.scene); const sun = new H.DirectionalLight(0xffffff, 1.6); sun.position.set(2, 3, 4); this.scene.add(sun); this.root = g.scene; this.cam = new H.PerspectiveCamera(32, 1, this.rad / 50, this.rad * 60); this.clips = g.animations.map((a) => a.name || 'clip'); this.anims = g.animations; this.mix = g.animations.length ? new H.AnimationMixer(g.scene) : null; this.H = H; this.play(this.clip || '');
      for (const l of this.o.layers || []) this.layer(l.n, l.on);
    }
    /** starts the animation called [name] (the first one without a name) */
    play(name) { if (!this.mix) return false; const a = this.anims.find((x) => x.name === name) || (name ? null : this.anims[0]); if (!a) return false; this.mix.stopAllAction(); this.mix.clipAction(a).play(); this.clip = a.name; this.clipAt = this.t; return true; }
    layer(n, on) { this.root.traverse((x) => { if (x.name === n) x.visible = on; }); }
    _aim(w, h) { const v = this.view, y = (v.yaw + (this.o.spin || 0) * this.t) * RAD, p = clamp(v.pitch, -89, 89) * RAD, fit = Math.max(1, h / w), d = this.rad * 3.7 * clamp(v.dist, 0.2, 20) * fit; this.cam.aspect = w / h; this.cam.position.set(d * Math.sin(y) * Math.cos(p), d * Math.sin(p), d * Math.cos(y) * Math.cos(p)); this.cam.lookAt(0, 0, 0); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(); }
    /** draws the model at time t into ctx, in the box x, y, w, h (pixels of ctx) */
    draw(ctx, w, h, t) { if (!this.scene || !stage || stage.lost) return false; this.t = t; const W = Math.max(8, Math.round(w)), Hh = Math.max(8, Math.round(h)), r = stage.r, c = r.domElement; if (c.width !== W || c.height !== Hh) r.setSize(W, Hh, false); this._aim(W, Hh); if (this.mix) this.mix.setTime(Math.max(0, t - this.clipAt)); r.render(this.scene, this.cam); ctx.drawImage(c, 0, 0, W, Hh); return true; }
    /** where the points of interest are: [{ s, x, y (0..1), front }] */
    spots() { if (!this.cam) return []; const out = []; for (const s of this.o.spots || []) { const v = new this.H.Vector3(...s.p).sub(this.mid), front = v.clone().normalize().dot(this.cam.position.clone().normalize()) > -0.15; v.project(this.cam); out.push({ s, x: (v.x + 1) / 2, y: (1 - v.y) / 2, front }); } return out; }
    close() { this.gone = true; if (this.scene) this.scene.traverse((n) => { if (n.geometry) n.geometry.dispose(); for (const m of [].concat(n.material || [])) { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose && m.dispose(); } }); this.scene = null; }
  }
  /** Efai's black hole as an object that can be turned: its light paths are followed again for every new angle, small while a finger moves it */
  class Hole {
    constructor(o) { this.o = o; this.view = Object.assign({ yaw: 0, pitch: 9, dist: 1 }, o.view); this.c = document.createElement('canvas'); this.t = 0; this.names = []; this.clips = ['swing', 'flash']; this.clip = ''; this.clipAt = 0; this.ready = this._open(); this.key = ''; }
    async _open() { if (!L.BlackHole) throw new Error('no black hole'); this.c.width = this.c.height = 64; const b = this.b = new L.BlackHole(this.c, this._v(1), 'light'); if (!(await b.ready)) throw new Error('black hole files'); }
    _v(asp) { const p = clamp(Math.abs(this.view.pitch + (this.sw || 0)), 1, 86); return { cx: 0.5, cy: 0.5, r: clamp(0.17 / clamp(this.view.dist, 0.3, 4) * Math.min(1, asp), 0.03, 0.42), incl: p, roll: ((this.view.yaw % 360) - 30) / 6 }; }
    play(name) { this.clip = name || 'swing'; this.clipAt = this.t; if (this.b && this.clip === 'flash') this.b.flash(1); return true; }
    layer() { /* one body */ }
    draw(ctx, w, h, t) {
      if (!this.b || this.b.lost || !this.b.maps) return false; this.t = t; let busy = this.drag; this.sw = 0; if (this.clip === 'swing') { const k = (t - this.clipAt) / 7; if (k < 1 && k >= 0) { this.sw = 74 * Math.sin(k * Math.PI) ** 2; busy = true; } }
      const lim = busy ? 300 : 860, s = Math.min(1, lim / Math.max(w, h)), W = Math.max(16, Math.round(w * s)), H = Math.max(16, Math.round(h * s)), v = this._v(1), key = [W, H, v.r.toFixed(3), v.incl.toFixed(1), v.roll.toFixed(1)].join(); if (key !== this.key) { this.key = key; this.c.width = W; this.c.height = H; Object.assign(this.b.view, v); this.b.resize(true); }
      this.b.t = 40 + t * (this.o.spin === undefined ? 1 : Math.abs(this.o.spin) / 30); if (this.clip === 'flash') this.b.pulse = Math.exp(-Math.max(0, t - this.clipAt) * 1.2); this.b.draw(); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(this.c, 0, 0, w, h); return true;
    }
    /** for the hole a point is given in the picture's plane, in shadow radii */
    spots(w = 1, h = 1) { const r = this._v(1).r * Math.min(w, h), a = this._v(1).roll * RAD; return (this.o.spots || []).map((s) => { const x = s.p[0], y = -s.p[1]; return { s, x: 0.5 + (x * Math.cos(a) - y * Math.sin(a)) * r / w, y: 0.5 + (x * Math.sin(a) + y * Math.cos(a)) * r / h, front: true }; }); }
    close() { this.gone = true; if (this.b) this.b.destroy(); }
  }
  /** weak phones show the still picture until the reader asks for the model */
  const weak = () => (navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 4;
  P.model = { open: (o, blob) => (o.builtin === 'blackhole' ? new Hole(o) : new Glb(o, blob)), weak, drop() { if (stage) { stage.r.dispose(); const x = stage.r.getContext().getExtension('WEBGL_lose_context'); if (x) x.loseContext(); stage = null; } }, info: async (blob) => { const g = new Glb({}, blob); try { await g.ready; return { tri: g.tri, names: g.names, clips: g.clips, rad: g.rad, mid: g.mid.toArray() }; } finally { g.close(); } } };
})();
