/* Pagae 4.4 - the sky behind Efai, in the Efai tab, in SPACE and in the panel inside a book: which of the three themes it wears, how
 * fine it is drawn, where the camera stands in each part of a talk, and when it must not draw at all. efspace.js only draws,
 * efcam.js only moves the camera, efmotion.js only reads the phone's attitude; here they come together.
 * Theme and quality are the reader's choice (menu of the Efai tab, SPACE, or Settings) and are kept on the phone. */
(() => {
  'use strict';
  const L = window.Lumen, A = L.app, T = (en, tr) => L.i18n.t(en, tr), root = document.documentElement, DIR = 'assets/efai/', RAD = Math.PI / 180;
  const ORDER = ['ultra', 'high', 'balanced', 'performance'], IDS = ['mono', 'cinema', 'blue'];
  const THEMES = () => [['mono', T('Monochrome', 'Monokrom'), T('Black, silver and white', 'Siyah, gümüş ve beyaz')], ['cinema', T('Cinematic', 'Sinematik'), T('Ember, amber and white heat', 'Kor, amber ve beyaz ısı')], ['blue', T('Blue', 'Mavi'), T('Indigo, cobalt and ice', 'Çivit, kobalt ve buz')]];
  const NAMES = () => ({ auto: T('Automatic', 'Otomatik'), ultra: 'Ultra', high: T('High', 'Yüksek'), balanced: T('Balanced', 'Dengeli'), performance: T('Performance', 'Performans') });
  const S = { theme: A.store.get('efaiTheme', 'mono'), quality: A.store.get('efaiQuality', 'auto'), found: A.store.get('efaiFound', '') }, all = new Set();
  if (!IDS.includes(S.theme)) S.theme = 'mono'; if (S.quality !== 'auto' && !ORDER.includes(S.quality)) S.quality = 'auto';
  const calm = () => !!(L.a11y && L.a11y.reduceMotion) || root.classList.contains('rm') || matchMedia('(prefers-reduced-motion:reduce)').matches;
  /** automatic: a first guess from the memory of the phone; what the phone could not keep up with is remembered */
  const guess = () => { const m = navigator.deviceMemory || 4, g = m >= 6 ? 'high' : m >= 3 ? 'balanced' : 'performance'; return ORDER.includes(S.found) && ORDER.indexOf(S.found) > ORDER.indexOf(g) ? S.found : g; };
  const level = () => (S.quality === 'auto' ? guess() : S.quality), DPR = { ultra: 2, high: 1.75, balanced: 1.35, performance: 1 };
  const paint = () => { root.dataset.ef = S.theme; if (L.efaiTab) L.efaiTab.bars(); }; paint();

  function setTheme(id) { S.theme = IDS.includes(id) ? id : 'mono'; A.store.set('efaiTheme', S.theme); paint(); all.forEach((s) => s.retheme()); }
  function setQuality(id) { S.quality = ORDER.includes(id) ? id : 'auto'; A.store.set('efaiQuality', S.quality); if (id === 'auto') { S.found = ''; A.store.set('efaiFound', ''); } all.forEach((s) => s.requality()); }

  /** where the hole stands on the screen. wide: the screen is wider than high */
  const PLACE = { hello: (w) => [0.5, w ? 0.34 : 0.25], typing: (w) => [0.5, w ? 0.30 : 0.215], talk: (w) => [0.5, w ? 0.30 : 0.20], dive: (w) => [0.5, w ? 0.40 : 0.36] };

  // ---- looking around by turning the phone ------------------------------------------------------------------------------------------
  const M = L.EfaiMotion, MKEY = 'efaiMotion', mset = Object.assign({}, M.DEFAULTS, { pull: true, pullK: 0.5, touch: true, sound: false, buzz: false }, A.store.get(MKEY, {})), motion = new M(mset); motion.set = mset;
  function setMotion(k, v) { mset[k] = v; A.store.set(MKEY, mset); if (k === 'profile' || k === 'on') motion.wake(); all.forEach((s) => s.run()); }

  class Sky {
    /** host: the element that gets the class has-bh; o.pages: false leaves out the book and the pages; o.visible(), o.talk() say what is on the screen; o.space(): null, or { cx, cy, fold }
     *  while SPACE is open; o.lift: how much higher the hole stands (a panel has a lower top) */
    constructor(canvas, host, o) {
      this.c = canvas; this.host = host; this.o = Object.assign({ space: () => null }, o); this.bh = null; this.failed = false; this.wait = this.write = this.typing = false; this.until = 0; this.level = level(); this.share = 1; this.gaps = []; this.good = 0;
      this.tale = new L.EfaiTale(); this.sim = { on: {}, map: 0, pace: 1 }; this.cam = new L.EfaiCam({ view: 'observer', seed: 1 + Math.floor(Math.random() * 97) }); all.add(this); document.addEventListener('visibilitychange', () => this.run());
    }
    get running() { return !!(this.bh && this.bh.running); }
    get space() { return this.o.space(); }
    fail(e) { this.failed = true; this.host.classList.remove('has-bh'); this.host.classList.add('no-bh'); if (e) console.info('Efai: film (' + e.message + ')'); if (!this.film && L.EfaiFilm) this.film = new L.EfaiFilm(this.c.parentElement, { theme: () => S.theme, visible: () => this.o.visible(), calm }); if (this.film) this.film.run(); }
    /** measure and, the first time, make the scene. The canvas keeps the height it had without the keyboard, so nothing is squashed */
    fit(kb) {
      if (this.failed && this.film) this.film.run(); if (this.failed || !this.o.visible()) return; const box = this.c.parentElement, w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; this.kb = !!kb; if (kb && this.bh && !this.bh.lost) { this.run(); return; }
      try {
        if (!this.bh || this.bh.lost) {
          if (this.bh) { const n = document.createElement('canvas'); n.id = this.c.id; this.c.replaceWith(n); this.c = n; }
          this.wide = w > h; this.place(true); const b = this.bh = new L.EfaiSpace(this.c, { level: this.level, theme: S.theme, pose: this.cam.pose(), pages: this.o.pages !== false }); if (this.o.pages !== false && L.EfaiSim) { b.sim = new L.EfaiSim(b); b.onpagesready = (ok) => { if (b !== this.bh || !ok) return; this.scene(); if (this.onpages) this.onpages(); if (calm() || !b.running) this.still1(); }; } this.gaps = []; if (this.look) this.look(b);
          b.onstep = (dt, gap) => this.step(dt, gap); b.onrestore = () => this.run(); b.ready.then((ok) => { if (b !== this.bh) return; if (ok) { this.host.classList.add('has-bh'); this.refit(); if (calm()) this.still(); this.run(); } else if (!b.gone) { b.destroy(); this.fail(); } });
        }
        this.refit(); this.run();
      } catch (e) { this.fail(e); }
    }
    refit() {
      const b = this.bh, box = this.c.parentElement, w = box.clientWidth, h = box.clientHeight; if (!b || b.lost || !w || !h) return; const d = Math.min(devicePixelRatio || 1, DPR[this.level]), W = Math.round(w * d), H = Math.round(h * d), c = b.canvas; c.style.height = h + 'px'; this.wide = w > h;
      if (Math.abs(c.width - W) > 2 || Math.abs(c.height - H) > 2) { c.width = W; c.height = H; b.resize(); this.place(true); if (calm()) this.still(); else { b.pose = this.cam.pose(); b.draw(); } }
    }
    /** which parts of the scene are there: pages in orbit everywhere, the book and what leaves it only in SPACE */
    scene(now) {
      const b = this.bh, m = b && b.sim, p = b && b.pages, sp = this.space, show = b && b.show.pages !== 0 ? 1 : 0; if (!m) return; const v = this.tale.v, still = calm(); m.book = sp ? show : 0; m.open = still ? 1 : v.open; m.map = this.sim.map; m.long = this.level === 'performance' ? 3.6 : 5.6; for (const k of L.EfaiSim.KINDS) m.set(k, this.sim.on[k] === undefined ? L.EfaiSim.ON[k] : this.sim.on[k]);
      const want = sp && sp.mode === 'science' ? 1 : 0; if (m.want !== want) m.go(want, now || still || !b.running); else if (now || still) m.go(want, true); if (!p) return;
      p.set.orbit = show; p.set.stream = sp ? show : 0; p.set.pace = still ? 0 : v.pace; p.fill = still ? 1 : v.fill; p.hold = sp && sp.mode === 'free' ? 'free' : null; if (now || still) p.settle();
    }
    /** the story of the book, or the slow journey through the finished scene. Both give way to a finger */
    story() { const b = this.bh, p = b && b.pages; if (!p || !p.ok || calm() || this.cam.trip) return false; const q = p.q; this.cam.path = null; this.tale.play(this.wide, this.cam.s.az); p.head = q.fan * 0.35; p.first = q.fan - Math.floor(p.head); this.tale.v.open = 0; this.tale.v.fill = 0.001; b.sim.go(0, true); this.scene(true); this.cam.drive = (dt) => this.tale.step(dt); this.run(); return true; }
    tour() { const c = this.cam, s = c.s; if (calm() || c.trip || c.drive || c.path) return; this.tale.tour(this.wide, { r: c.r, incl: s.incl, fov: s.fov, cx: s.cx, cy: s.cy, az: s.az }); c.drive = (dt) => this.tale.step(dt); }
    /** at the end of the story at once */
    skip() { if (this.tale.playing) { this.tale.stop(); this.cam.drive = null; this.cam.go('cinema', 1.2); } else this.cam.skip(); }
    /** one more picture of a scene that stands still */
    still1() { if (calm() || this.failed) this.still(); else if (this.bh) { this.bh.pages.settle(); this.bh.draw(); } }
    place(now) { const s = this.space, k = this.wait ? 'dive' : this.o.talk() ? 'talk' : this.typing || this.kb ? 'typing' : 'hello', p = s ? [s.cx, s.cy] : PLACE[k](this.wide); this.cam.layout(p[0], p[1] - (s ? 0 : this.o.lift || 0), 1, now); }
    /** a finished still picture from where the camera is */
    still() { const b = this.bh; if (!b || b.lost) return; this.cam.calm = calm(); this.cam.s.cx = this.cam.w.cx; this.cam.s.cy = this.cam.w.cy; b.pose = this.cam.pose(); this.scene(true); b.still(); if (this.onframe) this.onframe(0); }
    /** it turns only while there is something to see: the welcome screen, SPACE, a question on its way (the camera travels, the matter
     *  speeds up), the answer as it is written, and the moment in which the camera settles on its new orbit */
    run() {
      const b = this.bh; if (!b || b.lost) return; const talk = this.o.talk(), sp = this.space, still = calm(), now = performance.now(); if (this.last !== undefined && this.last !== talk && talk && !this.wait && !this.write && now > this.until) this.settle(2600);
      const low = this.level === 'performance', on = this.o.visible() && !document.hidden, go = on && !this.failed && (still ? !!sp && now < this.until : !(this.kb && low) && (!!sp || !talk || this.wait || (this.write && !low) || now < this.until || !!this.cam.trip)); // a journey is always finished, however slow the phone
      this.place(); this.cam.calm = still; this.cam.reading = !!(this.kb || (sp && sp.reading)); this.cam.pull.on = mset.pull; this.cam.pull.k = mset.pullK; this.cam.drift = sp && sp.mode === 'free' ? 0 : sp && sp.mode === 'science' ? 0.12 : 0.35; b.pace = still ? 0 : sp && sp.mode === 'science' ? this.sim.pace : 1; this.scene();
      this.wantAct = still ? 0 : this.wait ? 1 : this.write ? 0.4 : this.typing ? 0.3 : 0; const full = L.EfaiSpace.LEVEL[this.level].fps; b.fps = this.write && !sp ? Math.min(24, full) : sp && sp.reading ? Math.min(30, full) : full;
      if (go) { if (!b.running) { this.gaps = []; b.start(); } } else if (b.running || (on && still && this.last !== talk)) { b.stop(); b.energy = 1; b.act = b.pulse = 0; if (on) { if (still) this.still(); else b.draw(); } }
      if (go && mset.on && (sp || !talk) && !this.kb) { if (M.phone.start()) this.sensing = true; } else if (this.sensing) { this.sensing = false; if (![...all].some((s) => s.sensing)) M.phone.stop(); motion.wake(); } this.last = talk;
    }
    /** one frame: the phone's attitude, the camera, the matter, and how the phone keeps up */
    step(dt, gap) {
      const b = this.bh, c = this.cam, k = 1 - Math.exp(-dt * (this.wantAct > b.act ? 1.9 : 1.3)); b.act += ((this.wantAct || 0) - b.act) * k; if (b.act < 0.003 && !this.wantAct) b.act = 0; const want = this.wait ? 1.16 : 1; b.energy += (want - b.energy) * (1 - Math.exp(-dt * 2.2));
      if (this.sensing) { motion.step(M.phone.read(), dt, (screen.orientation && screen.orientation.angle) || 0, this.kb || c.reading || this.fingers > 1); c.look.yaw = motion.yaw * RAD; c.look.pitch = motion.pitch * RAD; } else if (c.look.yaw || c.look.pitch) { const e = Math.exp(-dt / 0.9); c.look.yaw *= e; c.look.pitch *= e; if (Math.hypot(c.look.yaw, c.look.pitch) < 1e-4) c.look.yaw = c.look.pitch = 0; }
      if (this.tale.mode && !c.drive) this.tale.stop(); const far = !!c.trip, p = c.step(dt); if (!c.drive) this.tale.step(dt); if (b.sim && this.o.pages !== false) { const v = this.tale.v; b.sim.open = v.open; if (b.pages) { b.pages.fill = v.fill; b.pages.set.pace = v.pace; } } if (far && !c.trip) this.settle(900); // the head moves a little with the look: what is near passes in front of what is far
      p.az += p.yaw * 0.10; p.incl = Math.max(-88, Math.min(88, p.incl + p.pitch / RAD * 0.12)); b.pose = p; if (gap) this.keepUp(gap); if (this.onframe) this.onframe(dt); if (this.until && performance.now() > this.until && calm()) { this.until = 0; setTimeout(() => this.run()); }
    }
    settle(ms) { this.until = performance.now() + ms; clearTimeout(this.dt); this.dt = setTimeout(() => this.run(), ms + 40); }
    /** with "remove animations" SPACE moves only under the finger */
    poke(ms) { if (calm()) { this.settle(ms || 900); this.run(); } }
    /** wait: a question is on its way; write: its answer is being written. The first words, an error or a stop: the camera comes out */
    state(wait, write) {
      wait = !!wait; write = !!write; const was = this.wait || this.write; if (this.wait && !wait) { this.cam.answer(); if (write && this.bh) this.bh.flash(0.8); } if (wait) { this.typing = false; if (!this.wait && !calm()) this.cam.ask(); } this.wait = wait; this.write = write; if (was && !wait && !write) this.settle(this.cam.trip ? 4200 : 3000); this.run();
    }
    /** type: a key was pressed; part: a piece of the answer came; done: the answer is complete */
    feel(what) {
      const b = this.bh;
      if (what === 'type') { const was = this.typing; clearTimeout(this.tt); this.typing = true; this.tt = setTimeout(() => { this.typing = false; this.run(); }, 1400); if (was) return; }
      else if (what === 'part') { const t = performance.now(); if (t - (this.pt || 0) < 420) return; this.pt = t; if (b) b.flash(0.35); return; }
      else if (what === 'done') { if (b) b.flash(0.9); this.settle(this.cam.trip ? 4200 : 3000); }
      this.run();
    }
    /** the real time between pictures decides. First the ray picture gets smaller in fine steps nobody sees, then the next lower level;
     *  it only grows again after a long good stretch, and not back to a size that was too much */
    keepUp(gap) {
      if (gap > 400) { this.gaps = []; return; } const g = this.gaps; g.push(gap); if (g.length < 48) return; const s = g.slice(8).sort((a, b) => a - b), med = s[s.length >> 1]; this.gaps = []; this.best = Math.min(this.best || 99, med); const aim = Math.max(1000 / this.bh.fps, this.best, 8);
      if (med > aim * 1.35 && med > 18) { this.good = 0; this.limit = this.share; if (this.share > 0.52) { this.share *= 0.8; this.bh.setShare(this.share); } else this.slow(med); }
      else if (med < aim * 1.1 && this.share < 1 && ++this.good > 14) { this.good = 0; const up = this.share / 0.8; if (!this.limit || up < this.limit - 0.01) { this.share = Math.min(1, up); this.bh.setShare(this.share); } }
    }
    /** a phone that cannot keep the pace gets the next lower level, and at last a still picture. A level the reader chose is only left
     *  when the picture really stutters, and only for this visit */
    slow(gap) {
      if (S.quality !== 'auto' && gap < 38) return; const i = ORDER.indexOf(this.level); this.limit = 0; this.good = 0;
      if (i < ORDER.length - 1) { this.level = ORDER[i + 1]; this.share = 1; if (S.quality === 'auto') { S.found = this.level; A.store.set('efaiFound', S.found); } this.bh.setLevel(this.level); this.refit(); this.run(); }
      else if (gap > 90 && !this.space) { this.slowed = true; this.bh.destroy(); this.fail(new Error('too slow: ' + Math.round(gap) + ' ms')); }
    }
    retheme() { const b = this.bh; if (this.failed && this.film) this.film.run(); if (!b || b.lost) return; b.setTheme(S.theme, !b.running && !this.o.visible()); if (!this.o.visible()) return; if (calm() || this.failed) this.still(); else { this.settle(1600); this.run(); } }
    requality() {
      this.level = level(); this.share = 1; this.limit = 0; if (this.slowed) { this.slowed = this.failed = false; if (this.film) { this.film.destroy(); this.film = null; } this.host.classList.remove('no-bh'); this.fit(); return; }   // another level was picked: it gets its chance
      if (this.bh && !this.bh.lost) { if (this.host.classList.contains('has-bh')) this.failed = false; this.bh.setLevel(this.level); this.bh.setShare(1); this.refit(); this.run(); if (calm()) this.still(); } }
    /** 20 s after it went out of sight the graphics memory is given back */
    show(v) { clearTimeout(this.away); if (this.film) this.film.run(); if (v) requestAnimationFrame(() => this.fit()); else { this.run(); this.away = setTimeout(() => { if (!this.o.visible() && this.bh) { this.host.classList.remove('has-bh'); this.bh.destroy(); } }, 20000); } }
    /** one finger turns the camera around the hole, two come nearer or go away; on the welcome screen one finger on the empty sky.
     *  tap(x, y): called for a touch that did not move */
    touch(box, o) {
      o = o || {}; const at = new Map(); let gap = 0, last = 0, far = 0, t0 = 0; const side = () => Math.min(innerWidth, innerHeight), span = () => { const [a, b] = [...at.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
      const free = (e) => this.bh && !this.bh.lost && !this.failed && !o.space === !this.space && (o.space ? mset.touch || at.size : this.running && !this.o.talk() && e.isPrimary) && !e.target.closest('button,a,input,textarea,select');
      box.addEventListener('pointerdown', (e) => { if (!free(e) || at.size > 1) return; at.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.fingers = at.size; if (this.space) { try { box.setPointerCapture(e.pointerId); } catch (er) { /* a finger that is gone again */ } } if (at.size === 1) { far = 0; t0 = e.timeStamp; this.cam.hold(); } else gap = span(); last = e.timeStamp; this.poke(); });
      box.addEventListener('pointermove', (e) => { const p = at.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y, dt = Math.max(0.001, (e.timeStamp - last) / 1000); p.x = e.clientX; p.y = e.clientY; far += Math.hypot(dx, dy); if (at.size === 1) { last = e.timeStamp; if (far > 6) this.cam.drag(dx / side(), dy / side(), dt); } else { const g = span(); if (gap > 20 && g > 20) this.cam.zoom(g / gap); gap = g; this.cam.drag(dx / side() / 2, dy / side() / 2, 0); } this.poke(); });
      const up = (e) => { if (!at.delete(e.pointerId)) return; this.fingers = at.size; if (at.size) return; if (e.timeStamp - last > 90) this.cam.spin = this.cam.lift = 0; this.cam.drop(); this.poke(1400); if (o.tap && far < 8 && e.timeStamp - t0 < 400 && e.type === 'pointerup') o.tap(e.clientX, e.clientY); }; for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, up);
      if (o.wheel) box.addEventListener('wheel', (e) => { if (!this.space) return; e.preventDefault(); this.cam.zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016))); this.poke(); }, { passive: false });
    }
  }

  /** the two choices, drawn into any element: Settings, the menu of the Efai tab and SPACE show the same */
  function picker(box) {
    const e = A.esc, N = NAMES(), draw = () => {
      box.innerHTML = `<div class="efp-themes" role="radiogroup" aria-label="${e(T('Theme of the black hole', 'Kara deliğin teması'))}">${THEMES().map(([id, n, d]) => `<button type="button" role="radio" aria-checked="${id === S.theme}" data-th="${id}" class="${id === S.theme ? 'on' : ''}"><i style="background-image:url(${DIR}still-${id}.webp)"></i><b>${e(n)}</b><em>${e(d)}</em></button>`).join('')}</div>
<p class="efp-h">${e(T('Quality of the black hole', 'Kara deliğin kalitesi'))}</p><div class="efp-q" role="radiogroup" aria-label="${e(T('Quality of the black hole', 'Kara deliğin kalitesi'))}">${['auto', ...ORDER].map((q) => `<button type="button" role="radio" aria-checked="${q === S.quality}" data-ql="${q}" class="${q === S.quality ? 'on' : ''}">${e(N[q])}</button>`).join('')}</div>
<p class="efp-n">${e(S.quality === 'auto' ? T('Chosen for this phone: {0}. It steps down when the picture slows.', 'Bu telefon için seçilen: {0}. Görüntü yavaşlarsa bir basamak iner.').replace('{0}', N[level()]) : T('Higher levels look finer and use more battery.', 'Yüksek düzeyler daha ince görünür, daha çok pil kullanır.'))}</p>`;
    };
    draw(); box.onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; const th = b.dataset.th, q = b.dataset.ql; if (th) setTheme(th); else if (q) setQuality(q); else return; draw(); const f = box.querySelector(th ? `[data-th="${th}"]` : `[data-ql="${q}"]`); if (f) f.focus({ preventScroll: true }); };
  }
  const st = document.getElementById('e-sky'); if (st) { picker(st); const s = st.closest('details'); if (s) s.addEventListener('toggle', () => picker(st)); }

  L.efaiSky = { Sky, ORDER, picker, calm, setTheme, setQuality, level, setMotion, motion, get theme() { return S.theme; }, get quality() { return S.quality; } };
})();
