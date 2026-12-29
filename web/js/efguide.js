/* Pagae 5.0 - Cosmic Collection: the guide that tells about a black hole, calmly and only when asked.
 *
 * It reads finished texts (assets/efai/guide-<language>.json, so another language is one more file) with the voice of the phone. Nothing is sent, nothing costs anything and
 * it works without a network. It is off until the reader switches it on or presses play. Every sentence is shown while it is spoken; without a voice for the language, or in
 * the silent mode, the sentences come by themselves in the time it takes to read them.
 *
 * It steps back at once for everything else that speaks: Efai's voice, the microphone, a call, another player, a book that is opened. With a screen reader it never begins by
 * itself. An introduction that was heard once does not come again by itself (heard). */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), KEY = 'efaiGuide', FILES = ['tr', 'en'], LENGTHS = ['q', 's', 'd'];
  const DEFAULTS = { on: false, /* by itself at the first visit of a scene */ first: true, len: 's', vol: 0.9, silent: false, lang: 'auto', heard: {} };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  /** sentences of a paragraph; the texts write numbers as words, so a full stop always ends one */
  const split = (p) => (p.match(/[^.!?]+[.!?]+["”’)]*\s*|[^.!?]+$/g) || [p]).map((x) => x.trim()).filter(Boolean);
  const reg = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  /** how a sentence is spoken: names of the sky written so that a voice says them right */
  const spoken = (text, say) => (say || []).reduce((s, [a, b]) => s.replace(new RegExp(reg(a), 'g'), b), text);

  class Guide {
    /** o: { set, store(set), world, seen(): may it go on?, tts, native(), load(lang): Promise of the texts, code(): language of the app } */
    constructor(o) { this.o = o; this.set = o.set; this.heardBy = new Set(); this.texts = {}; this.id = ''; this.state = 'idle'; this.i = 0; this.rows = []; this.run = 0; this.focus = false; if (o.world) o.world.on((e) => { if (e === 'VOICE_INPUT_STARTED' || e === 'USER_MESSAGE_SUBMITTED' || e === 'APPLICATION_PAUSED' || e === 'READING_STARTED') this.yield(e); }); }
    on(fn) { this.heardBy.add(fn); return () => this.heardBy.delete(fn); }
    _tell() { for (const f of [...this.heardBy]) f(this); }
    change(k, v) { this.set[k] = v; this.o.store(this.set); if (k === 'on' && !v) this.stop(); this._tell(); }
    get lang() { const l = this.set.lang !== 'auto' ? this.set.lang : this.o.code(); return FILES.includes(l) ? l : 'en'; }
    async text() { const l = this.lang; if (!this.texts[l]) this.texts[l] = this.o.load(l).catch((e) => { delete this.texts[l]; throw e; }); return this.texts[l]; }
    /** the paragraphs of one length; the long one begins with the middle one */
    async script(id, len) { const t = await this.text(), x = t[id]; if (!x) return []; return len === 'q' ? [x.q] : len === 'd' ? x.s.concat(x.d) : x.s; }
    get playing() { return this.state === 'playing'; }
    get active() { return this.state !== 'idle'; }
    get line() { return this.rows[this.i] ? this.rows[this.i].t : ''; }
    /** auto: it begins by itself, so it has to ask politely */
    async play(id, len, auto) {
      len = LENGTHS.includes(len) ? len : this.set.len; const my = ++this.run; if (this.active) this._quiet(); let t, ps; try { t = await this.text(); ps = await this.script(id, len); } catch (e) { console.info('Efai guide: ' + e.message); return false; }
      if (my !== this.run || !ps.length) return false; this.id = id; this.len = len; this.say = t.say; this.tag = t.lang; this.rows = []; ps.forEach((p, n) => split(p).forEach((s, k) => this.rows.push({ t: s, p: n, first: !k }))); this.i = 0; this.auto = !!auto; this.novoice = false; return this._go(my);
    }
    async _go(my) {
      const o = this.o, W = o.world, N = o.native(); this.state = 'playing'; const loud = !this.set.silent && o.tts && o.tts.available(); if (loud) { if (W) W.emit('VOICE_OUTPUT_STARTED', { who: 'guide' }); if (N && N.guideStart && !this.focus) { this.focus = !!N.guideStart(!this.auto); if (!this.focus) { this._quiet(); this.state = this.auto ? 'idle' : 'paused'; this.why = 'busy'; this._tell(); return false; } } if (N && N.ttsVolume) N.ttsVolume(this.set.vol); }
      this.why = ''; if (!this.set.heard[this.id]) { this.set.heard[this.id] = 1; o.store(this.set); } this._tell();
      for (; this.i < this.rows.length; this.i++) {
        const r = this.rows[this.i]; if (this.i && r.first) await wait(620); else if (this.i) await wait(160); if (my !== this.run) return false; if (!o.seen()) { this.stop(); return false; } this._tell();
        if (loud && !this.novoice) { let done; try { done = await o.tts.speak(spoken(r.t, this.say), { lang: this.tag, rate: 0.92, pitch: 0.97, volume: this.set.vol, who: 'guide' }); } catch (e) { this.novoice = true; if (my === this.run) this._tell(); done = ''; } if (my !== this.run) return false; if (done === 'stopped') { this.yield('voice'); return false; } if (!this.novoice) continue; }
        await wait(1100 + r.t.length * 58); if (my !== this.run) return false;
      }
      this._quiet(); this.i = 0; this.state = 'idle'; this._tell(); return true;
    }
    _quiet() { const o = this.o; if (this.state === 'playing') { if (o.tts) o.tts.stop(); if (o.world) o.world.emit('VOICE_OUTPUT_COMPLETED'); } if (this.focus) { this.focus = false; const N = o.native(); try { if (N && N.guideStop) N.guideStop(); if (N && N.ttsVolume) N.ttsVolume(1); } catch (e) { /* an older app */ } } }
    pause(why) { if (!this.playing) return; this.run++; this._quiet(); this.state = 'paused'; this.why = why || ''; this._tell(); }
    resume() { if (this.state !== 'paused') return Promise.resolve(false); this.auto = false; return this._go(++this.run); }
    stop() { if (!this.active) return; this.run++; this._quiet(); this.state = 'idle'; this.i = 0; this.rows = []; this.id = ''; this._tell(); }
    replay() { const { id, len } = this; return id ? this.play(id, len) : Promise.resolve(false); }
    /** somebody more important speaks. What began by itself ends; what the reader asked for can be continued */
    yield(why) { if (!this.playing) return; if (this.auto) this.stop(); else this.pause(why); }
    /** from the phone: loss, duck, back, noisy (SceneAudio.kt) */
    hush(why) { if (why === 'back') { if (this.state === 'paused' && this.why === 'duck') this.resume(); return; } this.focus = why === 'duck' ? this.focus : false; if (why === 'duck') { if (this.playing) { this.run++; if (this.o.tts) this.o.tts.stop(); if (this.o.world) this.o.world.emit('VOICE_OUTPUT_COMPLETED'); this.state = 'paused'; this.why = 'duck'; this._tell(); } return; } this.yield(why); }
    /** a scene was chosen: the short introduction, once in a lifetime, and only if everything is quiet */
    visit(id) { const N = this.o.native(); if (!this.set.on || !this.set.first || this.set.heard[id] || this.active || !this.o.seen() || (this.o.world && (this.o.world.busy || this.o.world.mic || this.o.world.talk))) return false; try { if (N && N.screenReader && N.screenReader()) return false; } catch (e) { /* an older app */ } this.play(id, 'q', true); return true; }
  }
  Guide.DEFAULTS = DEFAULTS; Guide.KEY = KEY; Guide.split = split; Guide.spoken = spoken; Guide.FILES = FILES; L.EfaiGuide = Guide;
  if (!L.app || !L.efaiSky) return;

  // ---- in the app ------------------------------------------------------------------------------------------------------------------------------------
  const A = L.app, T = (en, tr) => L.i18n.t(en, tr), esc = A.esc, sky = L.efaiSky, S0 = A.store.get(KEY, {}), set = Object.assign({}, DEFAULTS, S0, { heard: Object.assign({}, S0.heard) });
  const seen = () => !document.hidden && !A.current && !!((L.efaiObserve && L.efaiObserve.on) || (L.efaiTab && L.efaiTab.state.on));
  const G = L.efaiGuide = new Guide({ set, store: (s) => A.store.set(KEY, s), world: sky.world, seen, tts: L.tts, native: () => window.LumenNative || null, code: () => L.i18n.code(), load: (l) => fetch(`assets/efai/guide-${l}.json`).then((r) => { if (!r.ok) throw new Error('guide ' + r.status); return r.json(); }) });
  const I = { play: 'M8 5.5v13l10.500-6.500z', pause: 'M8.500 6v12M15.500 6v12', again: 'M5 12a7 7 0 107-7H8M10.500 2.500L8 5l2.500 2.500', x: 'M6 6l12 12M18 6L6 18' }, svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"${k === 'play' ? ' class="full"' : ''}><path d="${I[k]}"/></svg>`;
  /** the bar with the subtitle: one for the whole app, there only while the guide is */
  let bar = null, last = '';
  function draw() {
    if (!G.active) { if (bar) { bar.remove(); bar = null; } last = ''; return; }
    if (!bar) { bar = document.createElement('section'); bar.className = 'gd ef-theme-scope'; bar.setAttribute('aria-label', T('Cosmic guide', 'Kozmik rehber')); bar.innerHTML = `<p class="gd-t" dir="auto"></p><i class="gd-p"><b></b></i><div><button type="button" data-g="toggle"></button><button type="button" data-g="again" aria-label="${esc(T('From the start', 'Baştan oynat'))}">${svg('again')}</button><span></span><button type="button" data-g="stop" aria-label="${esc(T('Stop', 'Durdur'))}">${svg('x')}</button></div>`; bar.addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (!b) return; const k = b.dataset.g; if (k === 'stop') G.stop(); else if (k === 'again') G.replay(); else if (G.playing) G.pause(); else G.resume(); }); document.body.append(bar); }
    const d = L.EfaiAtlas.get(G.id), ac = L.EfaiAtlas.accent(G.id), q = (s) => bar.querySelector(s), t = q('[data-g=toggle]'); if (last !== G.state) { last = G.state; t.innerHTML = svg(G.playing ? 'pause' : 'play'); t.setAttribute('aria-label', G.playing ? T('Pause', 'Duraklat') : T('Play', 'Oynat')); }
    if (ac) bar.style.setProperty('--accent', ac.dark[0]); q('.gd-t').textContent = G.why === 'busy' ? T('The guide waits: another sound has the speaker right now.', 'Rehber bekliyor: şu an hoparlörü başka bir ses kullanıyor.') : G.line; q('span').textContent = (d ? d.name : '') + (G.novoice ? ' · ' + T('no voice for this language, text only', 'bu dil için ses yok, yalnızca metin') : ''); q('.gd-p b').style.transform = `scaleX(${G.rows.length ? (G.i + 1) / G.rows.length : 0})`;
  }
  G.on(draw); sky.world.on((e, s, d) => { if (e === 'VISUAL_MODE_CHANGED' && d.travel === 'here' && sky.scene()) setTimeout(() => { if (sky.scene()) G.visit(sky.theme); }, 1800); });
  document.addEventListener('lumen-lang', () => { G.stop(); });
})();
