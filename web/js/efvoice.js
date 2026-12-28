/* Pagae 4.7 - Efai: speaking and listening inside the app.
 *
 * Listening: the phone's own speech service turns speech into words (VoiceInput.kt). The page gets the words and one number, how loud it is right
 * now; the sound itself never comes here and nothing is kept. Reading aloud: tts.js speaks, and tells when it begins and with each new word.
 * Both are only told to the one world (efworld.js); the scene and the sound follow it. When speech ends, or is cut off, all of it ends at once. */
(() => {
  'use strict';
  const L = window.Lumen, A = L.app, T = (en, tr) => L.i18n.t(en, tr), world = () => L.efaiSky.world, N = () => window.LumenNative;
  const V = L.efaiVoice = {
    /** '' at rest, 'ask' on the way, 'hear' it listens, 'work' the last words are on their way */
    state: '', saying: 0, broken: false,
    get on() { return !!this.state; },
    /** can it listen without leaving the page? */
    can() { const n = N(); return !!(n && n.voiceStart && !this.broken && L.efaiSky.wset.mic !== false); },
    /** o.look(state), o.level(0..1), o.part(text): so far, o.text(text): all of it, o.fail(why, text): why it did not work. False: this phone cannot do it */
    listen(o) {
      if (!this.can() || this.on) return false; this.hush(); this.o = o; let ok = false; try { ok = N().voiceStart(L.i18n.code()); } catch (e) { /* an older app */ } if (!ok) { this.broken = true; this.o = null; return false; } this._to('ask'); return true;
    },
    /** the reader is done; the words still come */
    finish() { if (this.state === 'hear') { this._to('work'); this._deaf(); try { N().voiceFinish(); } catch (e) { this.stop(); } } else this.stop(); },
    /** at once, without words */
    stop() { if (!this.on) return; const o = this.o; this.o = null; this.state = ''; this._deaf(); clearTimeout(this.t); try { N().voiceStop(); } catch (e) { /* gone */ } if (o && o.look) o.look(''); },
    _deaf() { world().emit('VOICE_INPUT_STOPPED'); },
    _to(s) { this.state = s; clearTimeout(this.t); if (s) this.t = setTimeout(() => this.stop(), s === 'work' ? 9000 : 60000); if (this.o && this.o.look) this.o.look(s); },
    /** from the phone */
    _ev(ev, v) {
      const o = this.o; if (!o) return; if (ev === 'start') { this._to('hear'); world().emit('VOICE_INPUT_STARTED'); } else if (ev === 'level') { if (this.state !== 'hear') return; world().emit('VOICE_INPUT_LEVEL_CHANGED', { level: +v || 0 }); if (o.level) o.level(world().level); }
      else if (ev === 'part') { if (o.part) o.part(v); } else if (ev === 'end') { this._deaf(); if (this.state === 'hear') this._to('work'); }
      else if (ev === 'text' || ev === 'error') { this.o = null; this.state = ''; clearTimeout(this.t); this._deaf(); if (o.look) o.look(''); if (ev === 'text') o.text(v); else { if (v === 'failed') this.broken = true; o.fail(v, WHY(v)); } }
    },
    /** reads aloud; the scene moves with the rhythm of the words. Resolves 'done' or 'stopped', like tts.speak */
    async say(text, o) {
      const my = ++this.saying, w = world(); let on = false, k = 0; const heard = (ev) => { if (my !== this.saying) return; if (ev === 'start' && !on) { on = true; w.emit('VOICE_OUTPUT_STARTED'); } if (ev === 'start' || ev === 'word') w.emit('VOICE_OUTPUT_PROGRESS', { level: 0.55 + 0.35 * Math.abs(Math.sin(++k * 2.4)) }); };
      this.stop(); L.tts.heard.add(heard); try { return await L.tts.speak(text, o || {}); } finally { L.tts.heard.delete(heard); if (my === this.saying) w.emit('VOICE_OUTPUT_COMPLETED'); }
    },
    /** stops reading aloud */
    hush() { this.saying++; L.tts.stop(); world().emit('VOICE_OUTPUT_COMPLETED'); },
  };
  const WHY = (w) => (w === 'permission' ? T('Pagae may not use the microphone. You can allow it in the settings of your phone.', 'Pagae mikrofonu kullanamıyor. Telefonunun ayarlarından izin verebilirsin.') : w === 'none' ? T('I did not hear any words. Try again.', 'Bir söz duyamadım. Yeniden dene.') : w === 'network' ? T('Speech recognition needs a connection right now.', 'Konuşma tanıma şu anda bağlantı istiyor.') : T('Speech recognition did not work. Try again.', 'Konuşma tanıma çalışmadı. Yeniden dene.'));
  L._hear = (ev, v) => V._ev(ev, v);
  /* the question of the phone whether Pagae may listen hides the page for a moment: that is not leaving. Who did leave finds the microphone at rest again */
  document.addEventListener('visibilitychange', () => { if (V.state !== 'ask') { if (document.hidden) V.stop(); } else if (!document.hidden) { clearTimeout(V.t); V.t = setTimeout(() => V.stop(), 4000); } });
})();
