/* Pagae 4.2 - the sky behind Efai, in the Efai tab and in the panel inside a book: which of the two themes it wears, how fine it is
 * drawn, where the camera stands in each part of a talk, and when it must not draw at all. efscene.js only draws.
 * Theme and quality are the reader's choice (menu of the Efai tab, or Settings) and are kept on the phone. */
(() => {
  'use strict';
  const L = window.Lumen, A = L.app, T = (en, tr) => L.i18n.t(en, tr), root = document.documentElement, DIR = 'assets/efai/';
  const ORDER = ['ultra', 'high', 'balanced', 'performance'];
  const THEMES = () => [['mono', T('Monochrome', 'Monokrom'), T('Black, silver and white', 'Siyah, gümüş ve beyaz')], ['cinema', T('Cinematic', 'Sinematik'), T('Ember, amber and white heat', 'Kor, amber ve beyaz ısı')]];
  const NAMES = () => ({ auto: T('Automatic', 'Otomatik'), ultra: 'Ultra', high: T('High', 'Yüksek'), balanced: T('Balanced', 'Dengeli'), performance: T('Performance', 'Performans') });
  const S = { theme: A.store.get('efaiTheme', 'mono'), quality: A.store.get('efaiQuality', 'auto'), found: A.store.get('efaiFound', '') }, all = new Set();
  if (S.theme !== 'cinema') S.theme = 'mono'; if (S.quality !== 'auto' && !ORDER.includes(S.quality)) S.quality = 'auto';
  const calm = () => !!(L.a11y && L.a11y.reduceMotion) || root.classList.contains('rm') || matchMedia('(prefers-reduced-motion:reduce)').matches;
  /** automatic: a first guess from the memory of the phone; what the phone could not keep up with is remembered */
  const guess = () => { const m = navigator.deviceMemory || 4, g = m >= 6 ? 'high' : m >= 3 ? 'balanced' : 'performance'; return ORDER.includes(S.found) && ORDER.indexOf(S.found) > ORDER.indexOf(g) ? S.found : g; };
  const level = () => (S.quality === 'auto' ? guess() : S.quality), DPR = { ultra: 2, high: 1.75, balanced: 1.35, performance: 1 };
  const paint = () => { root.dataset.ef = S.theme; if (L.efaiTab) L.efaiTab.bars(); }; paint();

  function setTheme(id) { S.theme = id === 'cinema' ? 'cinema' : 'mono'; A.store.set('efaiTheme', S.theme); paint(); all.forEach((s) => s.retheme()); }
  function setQuality(id) { S.quality = ORDER.includes(id) ? id : 'auto'; A.store.set('efaiQuality', S.quality); if (id === 'auto') { S.found = ''; A.store.set('efaiFound', ''); } all.forEach((s) => s.requality()); }

  /** where the camera stands. wide: the screen is wider than high */
  const POSE = {
    hello: (w) => (w ? { cx: 0.5, cy: 0.34, r: 0.13, dist: 24, fog: 1 } : { cx: 0.5, cy: 0.25, r: 0.15, dist: 24, fog: 1 }),
    typing: (w) => (w ? { cx: 0.5, cy: 0.30, r: 0.12, dist: 21, fog: 1 } : { cx: 0.5, cy: 0.215, r: 0.125, dist: 21, fog: 1 }),
    talk: (w) => (w ? { cx: 0.5, cy: 0.30, r: 0.10, dist: 30, fog: 0.8 } : { cx: 0.5, cy: 0.20, r: 0.10, dist: 30, fog: 0.8 }),
    dive: (w) => (w ? { cx: 0.5, cy: 0.42, r: 0.25, dist: 13, fog: 1.2 } : { cx: 0.5, cy: 0.5, r: 0.25, dist: 13, fog: 1.2 }),
  };
  // every answer ends on another orbit; the order is fixed, so nothing jumps about at random
  const ORBIT = [{ incl: 8, roll: -12 }, { incl: 13, roll: 9 }, { incl: 5.5, roll: -5 }, { incl: 17, roll: -16 }, { incl: 10, roll: 14 }];

  class Sky {
    /** host: the element that gets the class has-bh; o.visible(), o.talk() say what is on the screen; o.lift: how much higher the hole
     *  stands (a panel has a lower top) */
    constructor(canvas, host, o) { this.c = canvas; this.host = host; this.o = o; this.bh = null; this.failed = false; this.wait = this.write = this.typing = false; this.until = 0; this.orbit = 0; this.level = level(); this.bare = false; all.add(this); document.addEventListener('visibilitychange', () => this.run()); }
    get running() { return !!(this.bh && this.bh.running); }
    fail(e) { this.failed = true; this.host.classList.remove('has-bh'); this.host.classList.add('no-bh'); if (e) console.info('Efai: still picture (' + e.message + ')'); }
    /** measure and, the first time, make the scene. The canvas keeps the height it had without the keyboard, so nothing is squashed */
    fit(kb) {
      if (this.failed || !this.o.visible()) return; const box = this.c.parentElement, w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; this.kb = !!kb; if (kb && this.bh && !this.bh.lost) { this.run(); return; }
      try {
        if (!this.bh || this.bh.lost) {
          if (this.bh) { const n = document.createElement('canvas'); n.id = this.c.id; this.c.replaceWith(n); this.c = n; }
          this.wide = w > h; const b = this.bh = new L.EfaiScene(this.c, Object.assign(this.pose(), ORBIT[this.orbit]), this.level, S.theme); if (this.bare) b.q.points = 0;
          b.onrestore = () => this.run(); b.onslow = (gap) => this.slow(gap); b.ready.then((ok) => { if (b !== this.bh) return; if (ok) { this.host.classList.add('has-bh'); if (calm()) b.still(); this.run(); } else if (!b.gone) { b.destroy(); this.fail(); } });
        }
        const d = Math.min(devicePixelRatio || 1, DPR[this.level]), W = Math.round(w * d), H = Math.round(h * d), c = this.bh.canvas; c.style.height = h + 'px'; this.wide = w > h;
        if (Math.abs(c.width - W) > 2 || Math.abs(c.height - H) > 2) { c.width = W; c.height = H; this.bh.resize(); this.bh.go(this.pose(), true); if (calm()) this.bh.still(); else this.bh.draw(); } this.run();
      } catch (e) { this.fail(e); }
    }
    pose() { const k = this.wait ? 'dive' : this.o.talk() ? 'talk' : this.typing || this.kb ? 'typing' : 'hello', p = POSE[k](this.wide); if (this.o.lift) p.cy -= this.o.lift; return p; }
    /** it turns only while there is something to see: the welcome screen, a question on its way (the camera dives, the disk speeds up),
     *  the answer as it is written, and the moment in which the camera settles on its new orbit */
    run() {
      const b = this.bh; if (!b || b.lost) return; const talk = this.o.talk(); if (this.last !== undefined && this.last !== talk && talk && !this.wait && !this.write && performance.now() > this.until) this.settle(2600); const low = this.level === 'performance', on = this.o.visible() && !document.hidden, go = on && !calm() && !this.failed && !(this.kb && low) && (!talk || this.wait || (this.write && !low) || performance.now() < this.until);
      b.go(Object.assign(this.pose(), ORBIT[this.orbit])); b.want = this.wait ? 1.18 : 1; b.wantAct = this.wait ? 1 : this.write ? 0.4 : this.typing ? 0.3 : 0; b.fps = this.write ? Math.min(24, b.q.fps) : b.q.fps;
      if (go) { if (!b.running) b.start(); } else if (b.running || (on && calm() && this.last !== talk)) { b.stop(); b.energy = 1; b.act = b.wantAct = b.pulse = 0; if (on) { if (calm()) b.still(); else b.draw(); } } this.last = talk;
    }
    settle(ms) { this.until = performance.now() + ms; clearTimeout(this.dt); this.dt = setTimeout(() => this.run(), ms + 40); }
    /** wait: a question is on its way; write: its answer is being written. The end of the wait puts the camera on the next orbit,
     *  whatever came of the question: an answer, an error or a stop */
    state(wait, write) {
      wait = !!wait; write = !!write; const was = this.wait || this.write; if (this.wait && !wait) { this.orbit = (this.orbit + 1) % ORBIT.length; if (write && this.bh) this.bh.flash(0.8); } if (wait) this.typing = false; this.wait = wait; this.write = write; if (was && !wait && !write) this.settle(3000); this.run();
    }
    /** type: a key was pressed; part: a piece of the answer came; done: the answer is complete */
    feel(what) {
      const b = this.bh;
      if (what === 'type') { const was = this.typing; clearTimeout(this.tt); this.typing = true; this.tt = setTimeout(() => { this.typing = false; this.run(); }, 1400); if (was) return; }
      else if (what === 'part') { const t = performance.now(); if (t - (this.pt || 0) < 420) return; this.pt = t; if (b) b.flash(0.35); return; }
      else if (what === 'done') { if (b) b.flash(0.9); this.settle(3000); }
      this.run();
    }
    /** a phone that cannot keep the pace gets the next lower level, then no dust, and at last a still picture. A level the reader chose
     *  is only left when the picture really stutters, and only for this visit */
    slow(gap) {
      if (S.quality !== 'auto' && gap < 38) return; const i = ORDER.indexOf(this.level);
      if (i < ORDER.length - 1) { this.level = ORDER[i + 1]; if (S.quality === 'auto') { S.found = this.level; A.store.set('efaiFound', S.found); } this.bh.setLevel(this.level); this.fit(this.kb); this.run(); }
      else if (!this.bare) { this.bare = true; this.bh.q.points = 0; } else { this.failed = true; this.bh.stop(); this.bh.act = this.bh.pulse = 0; this.bh.draw(); }
    }
    retheme() { const b = this.bh; if (!b || b.lost) return; b.setTheme(S.theme, !b.running && !this.o.visible()); if (!this.o.visible()) return; if (calm() || this.failed) b.still(); else { this.settle(1600); this.run(); } }
    requality() { this.level = level(); this.bare = false; if (this.bh && !this.bh.lost) { if (this.host.classList.contains('has-bh')) this.failed = false; this.bh.setLevel(this.level); this.bh.q.points = L.EfaiScene.LEVEL[this.level].points; this.fit(); if (calm()) this.bh.still(); } }
    /** 20 s after it went out of sight the graphics memory is given back */
    show(v) { clearTimeout(this.away); if (v) requestAnimationFrame(() => this.fit()); else { this.run(); this.away = setTimeout(() => { if (!this.o.visible() && this.bh) { this.host.classList.remove('has-bh'); this.bh.destroy(); } }, 20000); } }
    /** one finger on the empty sky turns the camera around the hole */
    touch(box) {
      let id = null, x = 0, y = 0; const free = (e) => this.running && !this.o.talk() && e.isPrimary && !e.target.closest('button,a,input,textarea');
      box.addEventListener('pointerdown', (e) => { if (!free(e)) return; id = e.pointerId; x = e.clientX; y = e.clientY; });
      box.addEventListener('pointermove', (e) => { if (e.pointerId !== id || !this.bh || this.bh.lost) return; const w = innerWidth, h = innerHeight; this.bh.drag((e.clientX - x) / w, (e.clientY - y) / h); x = e.clientX; y = e.clientY; });
      const up = (e) => { if (e.pointerId !== id) return; id = null; if (this.bh) this.bh.drop(); }; for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, up);
    }
  }

  /** the two choices, drawn into any element: Settings and the menu of the Efai tab show the same */
  function picker(box) {
    const e = A.esc, N = NAMES(), draw = () => {
      box.innerHTML = `<div class="efp-themes" role="radiogroup" aria-label="${e(T('Theme of the black hole', 'Kara deliğin teması'))}">${THEMES().map(([id, n, d]) => `<button type="button" role="radio" aria-checked="${id === S.theme}" data-th="${id}" class="${id === S.theme ? 'on' : ''}"><i style="background-image:url(${DIR}still-${id}.webp)"></i><b>${e(n)}</b><em>${e(d)}</em></button>`).join('')}</div>
<p class="efp-h">${e(T('Quality of the black hole', 'Kara deliğin kalitesi'))}</p><div class="efp-q" role="radiogroup" aria-label="${e(T('Quality of the black hole', 'Kara deliğin kalitesi'))}">${['auto', ...ORDER].map((q) => `<button type="button" role="radio" aria-checked="${q === S.quality}" data-ql="${q}" class="${q === S.quality ? 'on' : ''}">${e(N[q])}</button>`).join('')}</div>
<p class="efp-n">${e(S.quality === 'auto' ? T('Chosen for this phone: {0}. It steps down when the picture slows.', 'Bu telefon için seçilen: {0}. Görüntü yavaşlarsa bir basamak iner.').replace('{0}', N[level()]) : T('Higher levels look finer and use more battery.', 'Yüksek düzeyler daha ince görünür, daha çok pil kullanır.'))}</p>`;
    };
    draw(); box.onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; const th = b.dataset.th, q = b.dataset.ql; if (th) setTheme(th); else if (q) setQuality(q); else return; draw(); const f = box.querySelector(th ? `[data-th="${th}"]` : `[data-ql="${q}"]`); if (f) f.focus({ preventScroll: true }); };
  }
  const st = document.getElementById('e-sky'); if (st) { picker(st); const s = st.closest('details'); if (s) s.addEventListener('toggle', () => picker(st)); }

  L.efaiSky = { Sky, ORDER, picker, calm, setTheme, setQuality, level, get theme() { return S.theme; }, get quality() { return S.quality; } };
})();
