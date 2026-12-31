/* Pagae 4.7 - the sky behind Efai, in the Efai tab, in SPACE and in the panel inside a book: which of the three themes it wears, how
 * fine it is drawn, where the camera stands in each part of a talk, and when it must not draw at all. efspace.js only draws,
 * efcam.js only moves the camera, efmotion.js only reads the phone's attitude, efworld.js knows what is going on in the app; here they come together.
 * Whatever changes with a question or an answer comes from the one world: the scene, the camera and the sound never decide for themselves.
 * Theme and quality are the reader's choice (menu of the Efai tab, SPACE, or Settings) and are kept on the phone. */
(() => {
  'use strict';
  const L = window.Lumen, A = L.app, T = (en, tr) => L.i18n.t(en, tr), root = document.documentElement, DIR = 'assets/efai/', RAD = Math.PI / 180;
  const ORDER = ['ultra', 'high', 'balanced', 'performance'], PLAIN = ['mono', 'cinema', 'blue'], C = L.EfaiCosmos, IDS = PLAIN.concat(C.IDS);
  const NAMES = () => ({ auto: T('Automatic', 'Otomatik'), ultra: 'Ultra', high: T('High', 'Yüksek'), balanced: T('Balanced', 'Dengeli'), performance: T('Performance', 'Performans') });
  const S = { theme: A.store.get('efaiTheme', 'mono'), quality: A.store.get('efaiQuality', 'auto'), found: A.store.get('efaiFound', ''), /* the scientific look of the Cosmic Collection */ truth: !!A.store.get('efaiTruth', false) }, all = new Set();
  if (!IDS.includes(S.theme)) S.theme = 'mono'; if (S.quality !== 'auto' && !ORDER.includes(S.quality)) S.quality = 'auto';
  /** the scene of the Cosmic Collection that is chosen, or null; what the engine takes as its theme; where its camera stands */
  let lab = false; /* SPACE is in its scientific mode */ const sober = () => S.truth || lab;
  const scene = () => C.get(S.theme), look = () => scene() || S.theme, aim = () => { const p = scene(), v = p && C.viewOf(p, sober()); L.EfaiCam.aim(v); return v; }; aim();
  const WKEY = 'efaiWorld', FIRST = Object.assign({}, L.EfaiWorld.DEFAULTS, { dyn: true, scale: 1, bloom: 1, motes: 1, pages: 1, /* paper: a book and pages at all? (4.8) */ paper: true, /* tale: the opening story at every start */ tale: false, /* spread: the colours of a scene of the Cosmic Collection in the whole app */ spread: true, film: 'auto', mic: true, sendSpoken: false, autoRead: false }), wset = Object.assign({}, FIRST, A.store.get(WKEY, {})), kept = A.store.get('efaiSeed', null);
  /** the one state of the surroundings, for every place Efai is seen in */
  const world = new L.EfaiWorld({ seed: (kept && kept.seed) || 1 + Math.floor(Math.random() * 9973) }); world.set = wset; if (kept) world.load(kept, (Date.now() - (kept.at || Date.now())) / 1000);
  const calm = () => !!wset.still || !!(L.a11y && L.a11y.reduceMotion) || root.classList.contains('rm') || matchMedia('(prefers-reduced-motion:reduce)').matches;
  /** automatic: a first guess from the memory of the phone and the name of its graphics chip; what the phone could not keep up with is remembered */
  let chip = A.store.get('efaiChip', ''); const weak = (n) => /adreno \(tm\) (?:[345]\d\d|6[01]\d)\b|mali-(?:t|4|g[357][12]\b)|powervr|videocore/i.test(n);
  function chipOf(gl) { try { const x = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); if (n && n !== chip) { chip = n; A.store.set('efaiChip', n); } } catch (e) { /* unknown */ } }
  const guess = () => { const m = navigator.deviceMemory || 4, i = (m >= 6 ? 1 : m >= 3 ? 2 : 3) + (weak(chip) ? 1 : 0), g = ORDER[Math.min(3, i)]; return ORDER.includes(S.found) && ORDER.indexOf(S.found) > ORDER.indexOf(g) ? S.found : g; };
  const level = () => (S.quality === 'auto' ? guess() : S.quality);
  const paint = () => { root.dataset.ef = S.theme; if (scene()) root.dataset.cosmos = wset.spread ? 'on' : 'off'; else delete root.dataset.cosmos; if (L.skins && L.skins.tint) L.skins.tint(scene() && wset.spread ? L.EfaiAtlas.accent(S.theme) : null); root.dataset.efp = wset.paper ? 'on' : 'off'; if (L.efaiTab) L.efaiTab.bars(); }; paint();

  /** words and buttons take the new colours in the dark moment of a journey, together with the scene */
  let due = false; const dress = (now) => { if (!due) return; due = false; if (!now) { root.classList.add('skin-shift'); setTimeout(() => root.classList.remove('skin-shift'), 520); } paint(); };
  function setTheme(id) { id = IDS.includes(id) ? id : 'mono'; if (id === S.theme) return; S.theme = id; A.store.set('efaiTheme', id); due = true; aim(); all.forEach((s) => s.retheme()); if (![...all].some((s) => s.go)) dress(true); else setTimeout(() => dress(), 12000); document.dispatchEvent(new CustomEvent('efai-theme', { detail: id })); }
  /** scientific (true) or cinematic: how the scenes of the Cosmic Collection are shown */
  function setTruth(v) { if (S.truth === !!v) return; S.truth = !!v; A.store.set('efaiTruth', S.truth); aim(); all.forEach((s) => s.relook()); document.dispatchEvent(new CustomEvent('efai-theme', { detail: S.theme })); }
  function setLab(v) { if (lab === !!v) return; const was = sober(); lab = !!v; if (sober() !== was) { aim(); all.forEach((s) => s.relook(true)); } }
  function setQuality(id) { S.quality = ORDER.includes(id) ? id : 'auto'; A.store.set('efaiQuality', S.quality); if (id === 'auto') { S.found = ''; A.store.set('efaiFound', ''); } all.forEach((s) => s.requality()); }

  /** where the hole stands on the screen. wide: the screen is wider than high */
  const PLACE = { hello: (w) => [0.5, w ? 0.34 : 0.25], typing: (w) => [0.5, w ? 0.30 : 0.215], talk: (w) => [0.5, w ? 0.30 : 0.20], dive: (w) => [0.5, w ? 0.40 : 0.36] };

  // ---- looking around by turning the phone ------------------------------------------------------------------------------------------
  const M = L.EfaiMotion, MKEY = 'efaiMotion', mset = Object.assign({}, M.DEFAULTS, { pull: true, pullK: 0.5, touch: true, buzz: false }, A.store.get(MKEY, {})), motion = new M(mset); motion.set = mset;
  function setMotion(k, v) { mset[k] = v; A.store.set(MKEY, mset); if (k === 'profile' || k === 'on') motion.wake(); all.forEach((s) => s.run()); }

  // ---- the one clock of the world -------------------------------------------------------------------------------------------------------
  /** the sky that is drawn moves the world on with every picture; when none is, a slow clock does, as long as something is still changing or can be heard */
  let stepped = 0, clock = 0; const beat = (dt, blind) => { stepped = performance.now(); world.seen = !blind; const v = world.step(dt); if (sound) sound.follow(v); return v; };
  function tick() { if (document.hidden) { clearInterval(clock); clock = 0; return; } if (performance.now() - stepped > 160) beat(0.125, true); if ([...all].some((s) => s.running) || !world.still) return; clearInterval(clock); clock = 0; }
  const wake = () => { if (!clock && !document.hidden) clock = setInterval(tick, 125); }; world.on(wake);
  const remember = () => A.store.set('efaiSeed', Object.assign(world.save(), { at: Date.now() })); if (!kept) remember();
  document.addEventListener('visibilitychange', () => { world.emit(document.hidden ? 'APPLICATION_PAUSED' : 'APPLICATION_RESUMED'); if (document.hidden) remember(); });
  /** the sound of the surroundings (efsound.js). It lives as long as something moves on the screen of Efai. Who had the old background sound switched off keeps the quiet;
   *  so does who has switched off the page sound */
  const S0 = A.store.get(L.EfaiSound.KEY, null), old = A.store.get(MKEY, {}).sound, sset = Object.assign({}, L.EfaiSound.DEFAULTS, S0 || { on: old === undefined ? A.store.get('sound', true) !== false : !!old }); if (!S0) A.store.set(L.EfaiSound.KEY, sset);
  const sound = new L.EfaiSound({ set: sset, place: () => (scene() ? S.theme : ''), store: (s) => A.store.set(L.EfaiSound.KEY, s), world, stand: () => { const s = [...all].find((x) => x.running && x.o.visible()); if (!s) return null; const p = s.cam.pose(); return [1 - Math.min(1, Math.max(0, Math.log(p.r / 7) / 2.6)), -Math.sin((p.yaw || 0) * Math.PI / 180) * 2.2 + ((p.cx || 0.5) - 0.5) * 0.8]; }, seen: () => [...all].some((s) => s.o.visible() && !s.failed && (s.running || performance.now() - (s.ranAt || -1e9) < 6000)) }); L.efaiSound = sound;
  /** a choice of the reader about motion, light and pace. All of it works at once */
  function setWorld(k, v) { if (k === 'paper' && wset.paper === v) return; wset[k] = v; A.store.set(WKEY, wset); if (k === 'spread') paint(); if (k === 'paper') { paint(); world.emit('PAGES_CHANGED', { on: v }); all.forEach((s) => { if (s.film) s.film.run(); s.settle(3600); }); document.dispatchEvent(new CustomEvent('efai-pages', { detail: v })); } if (k === 'film' || k === 'still') all.forEach((s) => s.revive()); if (k === 'scale' || k === 'dyn') all.forEach((s) => { s.load = 0; s.limit = 0; if (s.bh && !s.bh.lost) { s.bh.setShare(1, 0); s.refit(); } }); world.emit('VISUAL_MODE_CHANGED', { key: k }); all.forEach((s) => { s.settle(1600); s.run(); if (calm()) s.still(); }); }
  /** a phone that is hot, or saves its battery, gets fewer pictures a second and not a coarser one. Android: 0 cool .. 3 severe .. 6 shutdown. 0: nothing to spare */
  let spare = 0, spareAt = -1e9; function care() { if (performance.now() - spareAt < 15000) return spare; spareAt = performance.now(); let n = null; try { const N = window.LumenNative; if (N && N.deviceInfo) n = JSON.parse(N.deviceInfo()); } catch (e) { /* an older app */ } spare = !n ? 0 : n.thermal >= 4 ? 20 : n.thermal >= 3 || n.saver === true ? 30 : 0; return spare; }
  setInterval(() => { const was = spare, on = [...all].filter((s) => s.running); if (on.length && care() !== was) on.forEach((s) => s.run()); }, 20000);
  /** how a phone that falls behind is helped: [what is seen last is left out, share of the rays]. The size of the picture is never the first thing to go */
  const HELP = [[0, 1], [0.5, 1], [1, 1], [1, 0.82], [1, 0.66], [1, 0.52], [1, 0.40]];

  class Sky {
    /** host: the element that gets the class has-bh; o.pages: false leaves out the book and the pages; o.visible(), o.talk() say what is on the screen; o.space(): null, or { cx, cy, fold }
     *  while SPACE is open; o.lift: how much higher the hole stands (a panel has a lower top) */
    constructor(canvas, host, o) {
      this.c = canvas; this.host = host; this.o = Object.assign({ space: () => null }, o); this.bh = null; this.failed = false; this.world = world; this.until = 0; this.level = level(); this.load = 0; this.slim = 1; this.gaps = []; this.good = 0; this.hand = [0, 0, 0]; this.reach = 0; world.on((e, s, d) => this.hear(e, s, d));
      this.tale = new L.EfaiTale(); this.sim = { on: {}, map: 0, pace: 1 }; this.cam = new L.EfaiCam({ view: 'observer', seed: 1 + Math.floor(Math.random() * 97) }); all.add(this); document.addEventListener('visibilitychange', () => this.run());
    }
    get running() { return !!(this.bh && this.bh.running); }
    get space() { return this.o.space(); }
    /** a question is on its way; its answer is being written; the reader is typing */
    get wait() { return world.state === 'intake' || world.state === 'thinking'; }
    get write() { return world.state === 'arrival' || world.state === 'answer'; }
    get typing() { return world.state === 'typing'; }
    /** how lively the matter is to be (0: at rest) */
    get wantAct() { return calm() || !(world.busy || this.typing) ? 0 : world.goals().glow; }
    get share() { return HELP[this.load][1]; }
    fail(e) { this.failed = true; this.waiting = []; if (this.told || this.ontale) { this.told = null; if (this.ontale) this.ontale('off'); } this.host.classList.remove('has-bh'); this.host.classList.add('no-bh'); if (e) console.info('Efai: film (' + e.message + ')'); if (!this.film && L.EfaiFilm) this.film = new L.EfaiFilm(this.c.parentElement, { theme: () => S.theme, bare: () => !wset.paper && !scene(), visible: () => this.o.visible(), calm }); if (this.film) this.film.run(); }
    /** measure and, the first time, make the scene. The canvas keeps the height it had without the keyboard, so nothing is squashed */
    fit(kb) {
      if (this.failed && this.film) this.film.run(); if (this.failed || !this.o.visible()) return; if (wset.film === 'always') { this.byChoice = true; this.fail(); return; } const box = this.c.parentElement, w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; this.kb = !!kb; if (kb && this.bh && !this.bh.lost) { this.run(); return; }
      try {
        if (!this.bh || this.bh.lost) {
          if (this.bh) { const n = document.createElement('canvas'); n.id = this.c.id; this.c.replaceWith(n); this.c = n; }
          this.wide = w > h; this.place(true); const b = this.bh = new L.EfaiSpace(this.c, { level: this.level, theme: look(), truth: sober(), pose: this.cam.pose(), pages: this.o.pages !== false && wset.paper }); chipOf(b.gl); this.go = null; this.home(true); b.pose = this.cam.pose(); const built = scene() ? b.setScene(scene()).catch((e) => this.plain(e)) : null; if (this.o.pages !== false && L.EfaiSim) { b.sim = new L.EfaiSim(b); b.onpagesready = (ok) => { if (b !== this.bh || !ok) return; this.scene(); const w = this.waiting || []; this.waiting = []; for (const f of w) f(); if (calm() || !b.running) this.still1(); }; } this.gaps = []; if (this.look) this.look(b);
          b.onstep = (dt, gap) => this.step(dt, gap); b.onrestore = () => this.run(); b.ready.then((ok) => (built && ok ? built.then(() => { b.draw(); return ok; }) : ok)).then((ok) => { if (b !== this.bh) return; if (ok) { this.host.classList.add('has-bh'); this.refit(); if (calm()) this.still(); this.run(); } else if (!b.gone) { b.destroy(); this.fail(); } });
        }
        this.refit(); this.run();
      } catch (e) { this.fail(e); }
    }
    refit() {
      const b = this.bh, box = this.c.parentElement, w = box.clientWidth, h = box.clientHeight; if (!b || b.lost || !w || !h) return; const q = L.EfaiSpace.LEVEL[this.level], d = Math.min((devicePixelRatio || 1) * Math.max(1, wset.scale), Math.min(q.dpr, Math.sqrt(q.max * 1e6 / (w * h))) * wset.scale * this.slim), W = Math.round(w * d), H = Math.round(h * d), c = b.canvas; c.style.height = h + 'px'; this.wide = w > h;
      if (Math.abs(c.width - W) > 2 || Math.abs(c.height - H) > 2) { c.width = W; c.height = H; b.resize(); this.place(true); if (calm()) this.still(); else { b.pose = this.cam.pose(); b.draw(); } }
    }
    /** fn runs as soon as the book and the pages can be drawn */
    withPages(fn) { const b = this.bh; if (b && !b.lost && b.pages && b.pages.ok) fn(); else (this.waiting = this.waiting || []).push(fn); }
    /** which parts of the scene are there: pages in orbit everywhere, the book and what leaves it only in SPACE and in the first opening. Without pages nothing of them
     *  is even loaded, except for the simulation, whose lines are drawn in their layer */
    scene(now) {
      const b = this.bh, m = b && b.sim, p = b && b.pages, sp = this.space, bk = sp || this.tale.opening ? 1 : 0; if (!m) return; if (!b.pages && (wset.paper || (sp && sp.mode === 'science'))) { b.addPages(); if (b.pages) b.pages.setPaper(wset.paper, true); } const v = this.tale.v, still = calm(); m.book = bk; m.open = still ? 1 : v.open; m.map = this.sim.map; m.long = this.level === 'performance' ? 3.6 : 5.6; for (const k of L.EfaiSim.KINDS) m.set(k, this.sim.on[k] === undefined ? L.EfaiSim.ON[k] : this.sim.on[k]);
      const want = sp && sp.mode === 'science' ? 1 : 0; if (m.want !== want) m.go(want, now || still || !b.running); else if (now || still) m.go(want, true); if (!p) return;
      p.setPaper(wset.paper, now || still); p.set.orbit = 1; p.set.stream = bk; p.set.pace = still ? 0 : this.flow; p.set.many = wset.pages * (b.cast && b.cast.prof.bare ? 0.35 : 1); /* a hole that has nothing to eat stays nearly alone */ p.set.memo = (world.conv.seed % 628) / 100; p.set.kept = this.tale.playing ? 0 : world.kept; p.fill = still ? 1 : v.fill; p.hold = sp && sp.mode === 'free' ? 'free' : null; if (now || still) p.settle();
    }
    /** the pace of the leaves: the story has its own, afterwards the world says it (below 0 they go back into the book) */
    get flow() { const p = this.tale.v.pace; return this.tale.opening ? p : this.tale.playing ? p : p > 1.02 ? p : p * world.v.flow; }
    /** the first opening of Efai (eftale.js): somebody reads, the pages wake up, and the hole takes all of it. ontale(what): 'on', 'light' when the words may come back, 'off' */
    opening() {
      const b = this.bh, p = b && b.pages; if (!wset.paper || !p || !p.ok || calm() || this.space || this.cam.trip || this.wait || this.write || this.failed) return false; const V = L.EfaiCam.VIEWS.observer, h = PLACE.hello(this.wide); this.cam.path = null; this.cam.view = 'observer'; this.cam.home = Object.assign({}, V);
      if (b.cast || scene()) b.setScene(null); this.cam.tilt = 0; /* the story is told with the plain hole; the chosen one comes at its end */ this.tale.begin(this.wide, { r: V.r, incl: V.incl, fov: V.fov, cx: h[0], cy: h[1] - (this.o.lift || 0), az: this.cam.s.az }); this.told = { light: false, parts: {}, look: 1 }; p.over = L.EfaiTale.SCENE[this.wide ? 'wide' : 'tall']; p.tall = null; p.sink = false; this.tl = 0; this.tale.v.open = 0; this.tale.v.fill = 0.001; b.sim.go(0, true); this.scene(true); /* its clock waits for the first real picture, and a stutter while the phone prepares the scene costs time, not a piece of the story */ const f0 = b.frames; this.cam.drive = (dt) => this.tale.step(b.buf && b.frames > f0 + 1 ? Math.min(dt, 0.05) : 0); this.cam.step(0); this.tell(0); if (this.ontale) this.ontale('on'); this.run(); return true;
    }
    /** one step of the first opening, or of what is left of it when it was left early: nothing hangs in the air, what was falling falls to its end */
    tell(dt) {
      const t = this.told; if (!t) return; const b = this.bh, p = b.pages, show = (k) => { t.look = k; b.glass = k; b.calmSky = 0.5 * k; b.mono = b.wantMono + (1 - b.wantMono) * k; b.ice = b.wantIce + (0.6 - b.wantIce) * k; b.own = b.wantOwn * (1 - k); }, T = this.tale, Q = L.EfaiPages.QUIET, F = L.EfaiTale.FIRST, part = (n) => { if (!t.parts[n]) { t.parts[n] = true; world.emit('TALE_PART', { part: n }); } };
      if (T.opening) { const s = T.now || L.EfaiTale.first(0, this.wide, T.home); p.head = s.head; p.first = s.first; Object.assign(p.tell, s.tell); show(s.look); p.now.book = p.now.stream = 1; if (T.t > F.FALL) part('fall'); if (T.t > F.GONE) part('gone'); if (T.t > F.GONE + 0.3 && !t.light) { t.light = true; if (this.ontale) this.ontale('light'); } return; }
      if (!t.over) { t.over = true; T.now = null; if (p.first > 1e8) p.first = Math.floor(p.head) + 1; if (!t.light && this.ontale) this.ontale('light'); if (this.ontale) this.ontale('off'); this.scene(); }
      const g = p.tell, e = Math.exp(-dt * 2.2); show(t.look > 0.004 ? t.look * Math.exp(-dt * 2.6) : 0); g.loose *= e; g.soft = 1 - (1 - g.soft) * e; if (g.away > 0) { g.away = Math.min(1, g.away + dt * 0.9); if (g.away >= 1) { g.away = 0; p.now.book = p.now.stream = 0; } } if (g.fall > 0) { T.v.fill = Math.max(T.v.fill, 0.9); g.fall = Math.min(1, g.fall + dt * 0.8); if (g.fall >= 1) { g.fall = 0; T.v.fill = 0.001; T.lag = 0.55; } }
      if (!t.look && p.now.book < 0.004 && !g.away && !g.fall && g.loose < 0.004 && g.soft > 0.996) { Object.assign(g, Q); p.over = null; p.tall = null; p.sink = true; p.first = -1e6; T.lag = 1.4; this.told = null; if (scene()) this.retheme(); }
    }
    /** the story of the book, or the slow journey through the finished scene. Both give way to a finger */
    story() { const b = this.bh, p = b && b.pages; if (!wset.paper || !p || !p.ok || calm() || this.cam.trip) return false; this.cam.path = null; this.tale.play(this.wide, this.cam.s.az); p.head = 40; p.first = 41; /* no sheet has left the book yet */ this.tale.v.open = 0; this.tale.v.fill = 0.001; b.sim.go(0, true); this.scene(true); this.cam.drive = (dt) => this.tale.step(dt); this.run(); return true; }
    tour() { const c = this.cam, s = c.s; if (calm() || !wset.camera || c.trip || c.drive || c.path) return; this.tale.tour(this.wide, { r: c.r, incl: s.incl, fov: s.fov, cx: s.cx, cy: s.cy, az: s.az }, !wset.paper); c.drive = (dt) => this.tale.step(dt); }
    /** at the end of the story at once */
    skip() { if (this.go) this.go.skip(); else if (this.tale.opening) { this.tale.stop(); this.cam.drive = null; this.cam.go('observer', 1.5); } else if (this.tale.playing) { this.tale.stop(); this.cam.drive = null; this.cam.go('cinema', 1.2); } else this.cam.skip(); }
    /** one more picture of a scene that stands still */
    still1() { if (calm() || this.failed) this.still(); else if (this.bh) { if (this.bh.pages) this.bh.pages.settle(); this.bh.draw(); } }
    place(now) { const s = this.space, k = this.wait ? 'dive' : this.o.talk() ? 'talk' : this.typing || this.kb ? 'typing' : 'hello', p = s ? [s.cx, s.cy] : PLACE[k](this.wide); this.cam.layout(p[0], p[1] - (s ? 0 : this.o.lift || 0) + (this.view && !s ? this.view.cy || 0 : 0), 1, now); }
    /** how far the horizon leans; in the simulation and in the free flight it is level */
    lean3() { const sp = this.space; return this.view && !this.tale.opening && !(sp && sp.mode !== 'cinema') ? this.view.roll || 0 : 0; }
    /** the place the camera calls home belongs to the scene. now: at once, without a way there */
    home(now) {
      const p = scene(), c = this.cam; this.view = p && C.viewOf(p, sober()); if (this.bh) this.bh.wantTruth = p && sober() ? 1 : 0; c.tilt = this.lean3(); if (now) this.place(true); if (c.view === 'observer' || c.view === 'cinema') { const v = L.EfaiCam.VIEWS[c.view]; if (now) { c.home = Object.assign({}, v); Object.assign(c.w, { q: Math.log(v.r), incl: v.incl, fov: v.fov }); c.trip = c.path = null; c.settle(); } }
    }
    /** a finished still picture from where the camera is */
    still() { const b = this.bh; if (!b || b.lost) return; this.cam.calm = calm(); this.cam.s.cx = this.cam.w.cx; this.cam.s.cy = this.cam.w.cy; this.cam.s.roll = this.cam.tilt; b.pose = this.cam.pose(); this.scene(true); b.still(); if (this.onframe) this.onframe(0); }
    /** it turns only while there is something to see: the welcome screen, SPACE, a question on its way (the camera travels, the matter
     *  speeds up), the answer as it is written, and the moment in which the camera settles on its new orbit */
    run() {
      const b = this.bh; if (!b || b.lost) return; setTimeout(() => sound.check()); const talk = this.o.talk(), sp = this.space, still = calm(), now = performance.now(); if (this.last !== undefined && this.last !== talk && talk && !this.wait && !this.write && now > this.until) this.settle(2600);
      const low = this.level === 'performance', on = this.o.visible() && !document.hidden, go = on && !this.failed && (still ? !!sp && now < this.until : !(this.kb && low) && (!!sp || !talk || this.wait || (this.write && !low) || now < this.until || !!this.cam.trip || !!this.go || this.tale.opening)); // a journey is always finished, however slow the phone
      this.place(); this.cam.calm = still; this.cam.tilt = this.lean3(); this.cam.reading = !!(this.kb || (sp && sp.reading)); this.cam.pull.on = mset.pull; this.cam.pull.k = mset.pullK; this.cam.fixed = !wset.camera; this.cam.tight = !!(sp && sp.mode === 'cinema'); /* there the book has to stay in the picture */ world.weak = this.level === 'performance' || this.load > 1; if (sp) world.emit(sp.reading ? 'READING_STARTED' : 'READING_STOPPED'); else if (world.reading) world.emit('READING_STOPPED'); this.cam.drift = sp && sp.mode === 'free' ? 0 : sp && sp.mode === 'science' ? 0.12 : 0.35 * (scene() ? scene().mood.drift : 1); b.pace = still ? 0 : sp && sp.mode === 'science' ? this.sim.pace : b.cast ? b.cast.prof.mood.pace : 1; this.scene();
      const full = low && !this.lean && (this.cam.trip || this.cam.held || this.wait || this.tale.opening) ? 60 : L.EfaiSpace.LEVEL[this.level].fps; b.fps = Math.min(care() || 999, this.write && !sp ? Math.min(24, full) : sp && sp.reading ? Math.min(30, full) : full);
      if (go) { if (!b.running) { this.gaps = []; b.start(); } } else if (b.running || (on && still && this.last !== talk)) { b.stop(); b.pulse = b.wave[1] = 0; if (on) { if (still) this.still(); else b.draw(); } }
      if (go && mset.on && (sp || !talk) && !this.kb) { if (M.phone.start()) this.sensing = true; } else if (this.sensing) { this.sensing = false; if (![...all].some((s) => s.sensing)) M.phone.stop(); motion.wake(); } this.last = talk;
    }
    /** one frame: the phone's attitude, the camera, the matter, and how the phone keeps up */
    step(dt, gap) {
      const b = this.bh, c = this.cam, w = beat(dt); this.ranAt = stepped; this.dress(w);
      if (this.sensing) { motion.step(M.phone.read(), dt, (screen.orientation && screen.orientation.angle) || 0, this.kb || c.reading || this.fingers > 1); c.look.yaw = motion.yaw * RAD; c.look.pitch = motion.pitch * RAD; } else if (c.look.yaw || c.look.pitch) { const e = Math.exp(-dt / 0.9); c.look.yaw *= e; c.look.pitch *= e; if (Math.hypot(c.look.yaw, c.look.pitch) < 1e-4) c.look.yaw = c.look.pitch = 0; }
      if (this.tale.mode && !c.drive) this.tale.stop(); const far = !!c.trip, p = c.step(dt); if (!c.drive) this.tale.step(dt); if (b.sim && this.o.pages !== false) { const v = this.tale.v; b.sim.open = v.open; if (b.pages) { b.pages.fill = v.fill; b.pages.set.pace = this.flow; b.pages.set.kept = this.tale.playing ? 0 : world.kept; this.tell(dt); } } this.tl = this.tale.opening ? 0 : (this.tl === undefined ? 1 : this.tl) + (1 - (this.tl === undefined ? 1 : this.tl)) * (1 - Math.exp(-dt * 1.4)); if (far && !c.trip) this.settle(900); // the head moves a little with the look: what is near passes in front of what is far
      p.az += p.yaw * 0.10; p.incl = Math.max(-88, Math.min(88, p.incl + p.pitch / RAD * 0.12)); { const own = c.held || this.tale.opening || (this.space && this.space.mode === 'science') ? 0 : 1; this.near = (this.near || 0) + (own - (this.near || 0)) * (1 - Math.exp(-dt * 2)); const n = this.near; p.r = Math.max(3.2, Math.min(190, p.r * (1 + (wset.dist - 1) * this.tl) * (1 - 0.085 * w.lean * n + 0.007 * w.breathe * n))); p.incl += 0.35 * w.breathe * n * (Math.abs(p.incl) < 80 ? 1 : 0); } if (this.go) this.fly(dt, p); b.pose = p; if (gap && !this.go) this.keepUp(gap); if (this.onframe) this.onframe(dt); if (this.until && performance.now() > this.until && calm()) { this.until = 0; setTimeout(() => this.run()); }
    }
    /** the numbers of the world, handed to those who draw */
    dress(w) {
      const b = this.bh, p = b.pages; b.act = Math.max(0, w.glow + 0.45 * w.voice); b.ring = Math.max(0, w.ring + 0.9 * w.voice); b.energy = w.light * (b.cast && b.cast.prof.mood.swell && !this.space ? 1 + b.cast.prof.mood.swell * C.breath(b.t, 2) : 1); b.speed = Math.max(0.05, 1 + (w.disk - 1) * (w.disk > 1 ? 0.10 + 0.90 * Math.max(0, Math.min(1, (b.pose.r - 9) / 34)) : 1)); /* near the disk everything already rushes past: faster still, and the eye sees only grain */ b.wave[0] = w.wave; b.wave[1] = w.waveK; b.wind = w.wind; b.haze = w.dust; b.dawn = w.dawn; b.bloomK = wset.bloom; b.moteK = wset.motes; if (w.pulse > b.pulse + 0.05) b.flash(w.pulse); if (!p) return; const S = p.set;
      S.orbitPace = Math.max(0.05, w.orbit); S.pull = Math.max(0, w.pull); S.wide = w.wide; S.order = Math.max(0, w.order); S.stray = w.stray; S.move = w.move; S.wave = w.wave; S.waveK = w.waveK; const k = this.reach; this.hand[2] += (k - this.hand[2]) * (k > this.hand[2] ? 0.18 : 0.045); if (this.hand[2] < 0.002) this.hand[2] = 0; S.hand = this.hand;
    }
    /** a finger on the sky: the small pages near it make room */
    feelAt(x, y, k) { const r = this.c.getBoundingClientRect(); if (!r.width) return; this.hand[0] = (x - r.left) / r.width * 2 - 1; this.hand[1] = 1 - (y - r.top) / r.height * 2; this.reach = wset.touch ? k : 0; }
    /** goes on for at least so long; a longer time that was asked for before stays */
    settle(ms) { this.until = Math.max(this.until || 0, performance.now() + ms); clearTimeout(this.dt); this.dt = setTimeout(() => this.run(), this.until - performance.now() + 40); }
    /** with "remove animations" SPACE moves only under the finger */
    poke(ms) { if (calm()) { this.settle(ms || 900); this.run(); } }
    /** what the world says. The camera goes in when a question has left and comes out with the first words, an error or a stop; never otherwise */
    hear(e, s, d) {
      if (e !== 'STATE' || !this.o.visible()) return; const c = this.cam;
      if (s === 'intake' || (s === 'thinking' && d.was !== 'intake')) { if (!calm() && wset.camera && world.profile.cam > 0.05) { c.ask(world.profile.cam * (wset.cine ? 1 : Math.min(1, 0.4 + 0.6 * wset.presence))); if (this.space) this.tale.stop(); } }
      else if (c.trip && !this.wait) c.answer(); if (s === 'done' || s === 'error') this.settle(s === 'done' ? 9000 : 5400); /* until the numbers are back at rest: what stands still then is a calm picture */ this.run();
    }
    /** the truth of the talk: a question is on its way; its answer is being written. What was not told as an event yet becomes one */
    state(wait, write) {
      if (wait) { if (!this.wait) world.emit('USER_MESSAGE_SUBMITTED', {}); } else if (write) { if (this.wait) world.emit('AI_FIRST_TOKEN_RECEIVED'); else world.sync(false, true); } else if (world.busy) world.emit('AI_RESPONSE_COMPLETED'); this.run();
    }
    /** type: a key was pressed; part: a piece of the answer came; done: the answer is complete */
    feel(what, n) {
      if (what === 'type') world.emit('USER_TYPING'); else if (what === 'part') this.world.emit('AI_RESPONSE_STREAMING', { length: n || 0 }); else if (what === 'done' && world.busy) world.emit('AI_RESPONSE_COMPLETED');
    }
    /** the real time between pictures decides (HELP): first dust, sparks and small pages that are seen last, then fewer rays in fine steps, then the next lower level.
     *  It takes a step back only after a long good stretch, and a step that was too much is not tried again for some minutes, so nothing swings to and fro */
    keepUp(gap) {
      if (gap > 400) { this.gaps = []; return; } const g = this.gaps; g.push(gap); if (g.length < 48) return; const s = g.slice(8).sort((a, b) => a - b), med = s[s.length >> 1]; this.gaps = []; this.pace = med; if (!wset.dyn && med < 120) return; this.best = Math.min(this.best || 99, med); const aim = Math.max(1000 / this.bh.fps, this.best, 8);
      if (med > aim * 1.35 && med > 18) { this.good = 0; this.limit = this.load; this.limitT = performance.now(); if (med > 60) this.load = Math.min(HELP.length - 1, this.load + 1); if (this.load < HELP.length - 1) { this.load++; this.help(); } else this.slow(med); }
      else if (med < aim * 1.1 && this.load > 0 && ++this.good > 14) { this.good = 0; const free = performance.now() - (this.limitT || 0) > 180000; if (this.load - 1 > this.limit || free) { this.load--; this.help(); } }
    }
    help() { const [cut, share] = HELP[this.load]; this.bh.setShare(share, cut); world.emit('PERFORMANCE_PROFILE_CHANGED', { level: this.level, load: this.load }); }
    /** a phone that cannot keep the pace gets the next lower level, and at last a still picture. A level the reader chose stays */
    slow(gap) {
      if (S.quality !== 'auto' || this.cam.trip || this.cam.held || this.go || this.tale.opening) return; /* 5.2: a level chosen by hand is never left, and none changes on the way somewhere: only the rays give way, softly (HELP) */ const i = ORDER.indexOf(this.level); this.limit = 0; this.limitT = 0; this.good = 0;
      if (i < ORDER.length - 1) { this.level = ORDER[i + 1]; this.load = 0; this.bh.setShare(1, 0); if (S.quality === 'auto') { S.found = this.level; A.store.set('efaiFound', S.found); } this.bh.setLevel(this.level); this.refit(); this.run(); }
      else if (!this.lean) { this.lean = true; this.run(); }   // 30 pictures a second also while the camera travels
      else if (this.slim > 0.85) { this.slim = 0.8; this.load = 2; this.help(); this.refit(); }   // only now a coarser picture
      else if (gap > 90 && !this.space && wset.film !== 'never') { this.slowed = true; this.bh.destroy(); this.fail(new Error('too slow: ' + Math.round(gap) + ' ms')); }
    }
    /** the new theme. Between two scenes the camera travels (eftravel.js); without motion, or where nobody looks, they simply change. While the story of the book is told it waits */
    retheme() {
      const b = this.bh, to = scene(), seen = this.o.visible(); if (this.failed && this.film) this.film.run(); if (!b || b.lost) return; if (this.told || this.tale.opening) { if (!to) b.setTheme(S.theme); return; }
      const same = !to && !b.cast && !this.go, done = () => { this.scene(); if (!seen) return; if (calm() || this.failed) this.still(); else { this.settle(2600); this.run(); } };
      if (same) { b.setTheme(S.theme, !b.running && !seen); this.home(); if (!seen) return; if (calm() || this.failed) this.still(); else { this.settle(1600); this.run(); } return; }
      if (calm() || !seen || this.failed || !b.running && this.o.talk()) { b.setScene(to).then((ok) => { if (!ok || b !== this.bh) return; b.setTheme(look(), true); this.home(true); done(); }).catch((e) => this.plain(e)); return; }
      if (this.tale.playing) this.tale.stop(); this.cam.drive = this.cam.path = null; const go = this.go = new L.EfaiTravel(this.go ? -this.go.side : 1); this.host.classList.add('ef-trav'); world.emit('VISUAL_MODE_CHANGED', { travel: 'away' }); this.settle(9000); this.run();
      b.setScene(to, () => go.ready()).then((ok) => { if (b !== this.bh || this.go !== go) return; if (!ok) { this.land(); return; } b.setTheme(look(), true); b.truth = to && sober() ? 1 : 0; this.home(true); this.scene(); dress(); go.arrive(); world.emit('VISUAL_MODE_CHANGED', { travel: 'here' }); this.settle(4200); }).catch((e) => { this.land(); this.plain(e); });
    }
    /** what the journey does to this frame: p is the place of the camera */
    fly(dt, p) { const g = this.go, v = g.step(dt), b = this.bh; p.r = Math.max(4.2, Math.min(190, p.r * v.near)); p.fov = Math.max(20, Math.min(96, p.fov + v.wide)); p.roll = (p.roll || 0) + v.roll; p.az += v.az; b.energy *= v.light; b.wind += v.wind; b.haze = Math.max(b.haze, 0.6 * v.pull); if (b.pages) b.pages.set.pull = Math.max(b.pages.set.pull, v.pull); if (g.done) this.land(); }
    land() { this.go = null; dress(); this.host.classList.remove('ef-trav'); this.gaps = []; }
    /** a phone that cannot build the scene keeps the hole it has, in the colours of the scene, and says so in the log */
    plain(e) { console.info('Efai scene: ' + e.message); const b = this.bh; if (!b || b.lost) return; b.setTheme(look(), true); this.home(true); this.run(); return true; }
    /** cinematic or scientific: the camera goes to the other place, the light follows by itself */
    relook(keep) { const b = this.bh; if (!b || b.lost || !scene()) return; this.home(); const c = this.cam; if (keep) { /* SPACE moves the camera itself */ if (calm()) { b.truth = b.wantTruth; this.still(); } else this.run(); return; } if (c.view === 'observer' || c.view === 'cinema') { if (calm()) { this.home(true); b.truth = b.wantTruth; } else if (!c.trip && this.o.visible()) c.go(c.view, 2.4); else this.home(true); } if (!this.o.visible()) return; if (calm()) this.still(); else { this.settle(3600); this.run(); } }
    requality() {
      this.level = level(); this.load = 0; this.slim = 1; this.lean = false; this.limit = 0; if (this.slowed) { this.slowed = false; this.revive(true); return; }   // another level was picked: it gets its chance
      if (this.bh && !this.bh.lost) { if (this.host.classList.contains('has-bh')) this.failed = false; this.bh.setLevel(this.level); this.bh.setShare(1, 0); this.refit(); this.run(); if (calm()) this.still(); } }
    /** the film instead of the scene, or the scene again: a choice in the settings */
    revive(force) { if (wset.film === 'always') { if (!this.failed && this.bh) { this.byChoice = true; this.host.classList.remove('has-bh'); this.bh.destroy(); this.fail(); } return; } if (!force && !this.byChoice) return; this.byChoice = this.failed = false; if (this.film) { this.film.destroy(); this.film = null; } this.host.classList.remove('no-bh'); if (this.bh) this.bh.lost = true; this.fit(); }
    /** the phone needs memory: a scene nobody sees goes at once */
    trim() { if (this.o.visible()) return; clearTimeout(this.away); if (this.bh && !this.bh.lost) { this.host.classList.remove('has-bh'); this.bh.destroy(); } }
    /** a while after it went out of sight the graphics memory is given back; until then coming back needs no new shaders */
    show(v) { clearTimeout(this.away); if (this.film) this.film.run(); if (v) requestAnimationFrame(() => this.fit()); else { this.run(); this.away = setTimeout(() => { if (!this.o.visible() && this.bh) { this.host.classList.remove('has-bh'); this.bh.destroy(); } }, 45000); } }
    /** one finger turns the camera around the hole, two come nearer or go away; on the welcome screen one finger on the empty sky.
     *  tap(x, y): called for a touch that did not move */
    touch(box, o) {
      o = o || {}; const at = new Map(); let gap = 0, last = 0, far = 0, t0 = 0; const side = () => Math.min(innerWidth, innerHeight), span = () => { const [a, b] = [...at.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
      const free = (e) => this.bh && !this.bh.lost && !this.failed && !o.space === !this.space && (o.space ? mset.touch || at.size : this.running && !this.o.talk() && e.isPrimary) && !e.target.closest('button,a,input,textarea,select');
      box.addEventListener('pointerdown', (e) => { if (!free(e) || at.size > 1) return; at.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.fingers = at.size; if (this.space) { try { box.setPointerCapture(e.pointerId); } catch (er) { /* a finger that is gone again */ } } if (at.size === 1) { far = 0; t0 = e.timeStamp; this.cam.hold(); this.feelAt(e.clientX, e.clientY, 1); world.emit('USER_TOUCH'); } else gap = span(); last = e.timeStamp; this.poke(); });
      box.addEventListener('pointermove', (e) => { const p = at.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y, dt = Math.max(0.001, (e.timeStamp - last) / 1000); p.x = e.clientX; p.y = e.clientY; far += Math.hypot(dx, dy); if (at.size === 1) { last = e.timeStamp; this.feelAt(e.clientX, e.clientY, far > 30 ? 0.45 : 1); if (far > 6) this.cam.drag(dx / side(), dy / side(), dt); } else { const g = span(); if (gap > 20 && g > 20) this.cam.zoom(g / gap); gap = g; this.cam.drag(dx / side() / 2, dy / side() / 2, 0); } this.poke(); });
      const up = (e) => { if (!at.delete(e.pointerId)) return; this.fingers = at.size; if (at.size) return; if (e.timeStamp - last > 90) this.cam.spin = this.cam.lift = 0; this.cam.drop(); this.reach = 0; this.poke(1400); if (far < 8 && e.timeStamp - t0 < 400 && e.type === 'pointerup') world.emit('USER_TOUCH', { tap: true }); if (o.tap && far < 8 && e.timeStamp - t0 < 400 && e.type === 'pointerup') o.tap(e.clientX, e.clientY); }; for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, up);
      if (o.wheel) box.addEventListener('wheel', (e) => { if (!this.space) return; e.preventDefault(); this.cam.zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016))); this.poke(); }, { passive: false });
    }
  }

  /** everything about the surroundings as it was at the start; theme and quality are not touched */
  function resetWorld() { setWorld('paper', FIRST.paper); for (const k in FIRST) wset[k] = FIRST[k]; A.store.set(WKEY, wset); Object.assign(sset, L.EfaiSound.DEFAULTS, { on: sset.on }); A.store.set(L.EfaiSound.KEY, sset); sound.change('profile', sset.profile); setWorld('scale', wset.scale); setWorld('film', wset.film); }
  L.efaiSky = { Sky, trim: () => { for (const s of all) s.trim(); }, ORDER, PLAIN, IDS, calm, resetWorld, scene, setTruth, setLab, get truth() { return S.truth; }, setTheme, setQuality, level, setMotion, motion, world, wset, setWorld, sound, sset, NAMES, guess, care: (now) => { if (now) spareAt = -1e9; return care(); }, get theme() { return S.theme; }, get quality() { return S.quality; } };
})();
