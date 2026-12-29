/* Lumen 0.8 - text-to-speech. Uses the Android TextToSpeech engine through the LumenNative bridge; falls back to the
 * browser's speechSynthesis (used by the desktop/web build). Text is spoken in short chunks so a stop is instant. */
(function () {
  'use strict';
  const L = (window.Lumen = window.Lumen || {});
  const native = () => (window.LumenNative && typeof window.LumenNative.ttsSpeak === 'function' ? window.LumenNative : null);
  const web = () => ('speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function');
  let seq = 0, tok = 0; const pending = new Map();

  /** split into pieces of at most `max` characters, at sentence ends when possible */
  function chunks(text, max = 360) {
    const out = [], parts = text.replace(/\s+/g, ' ').trim().match(/[^.!?…]+[.!?…]+["'”’)\]]*\s*|[^.!?…]+$/g) || [text];
    let cur = '';
    for (const p of parts) {
      if ((cur + p).length <= max) { cur += p; continue; }
      if (cur) out.push(cur.trim()); cur = '';
      if (p.length <= max) { cur = p; continue; }
      for (let i = 0; i < p.length; i += max) { const cut = p.slice(i, i + max), sp = i + max < p.length ? cut.lastIndexOf(' ') : -1; if (sp > max * 0.5) { out.push(cut.slice(0, sp).trim()); i -= max - sp - 1; } else out.push(cut.trim()); }
    }
    if (cur.trim()) out.push(cur.trim());
    return out.filter(Boolean);
  }

  /** best-effort language of a text, '' = let the engine use the device language */
  function guess(text) {
    const s = text.slice(0, 1500), n = (re) => (s.match(re) || []).length;
    if (n(/[ğüşıöçĞÜŞİÖÇ]/g) >= 2) return 'tr-TR';
    if (n(/[Ѐ-ӿ]/g) > 8) return 'ru-RU';
    if (n(/[؀-ۿ]/g) > 8) return 'ar';
    if (n(/[一-鿿]/g) > 8) return 'zh-CN';
    if (n(/[぀-ヿ]/g) > 8) return 'ja-JP';
    const w = s.toLowerCase().match(/[a-z']+/g) || [];
    if (w.length > 12) { const en = w.filter((x) => ['the', 'and', 'of', 'to', 'is', 'in', 'that', 'it', 'with', 'for', 'as', 'was'].includes(x)).length; if (en / w.length > 0.14) return 'en-US'; }
    return '';
  }

  const tell = (ev) => { for (const f of [...tts.heard]) f(ev); };
  function one(text, o) {
    return new Promise((res, rej) => {
      const id = 'u' + (++seq), n = native();
      if (n) { pending.set(id, { res, rej }); try { n.ttsSpeak(id, text, o.lang || '', o.voice || '', o.rate || 1, o.pitch || 1); } catch (e) { pending.delete(id); rej(e); } return; }
      const u = new SpeechSynthesisUtterance(text); if (o.lang) u.lang = o.lang; u.rate = o.rate || 1; u.pitch = o.pitch || 1; if (o.volume !== undefined) u.volume = o.volume;
      if (o.voice) { const v = speechSynthesis.getVoices().find((x) => x.name === o.voice); if (v) u.voice = v; }
      u.onstart = () => tell('start'); u.onboundary = () => tell('word'); u.onend = () => res('done'); u.onerror = (e) => (e.error === 'interrupted' || e.error === 'canceled' ? res('x') : rej(new Error(e.error || 'speech error')));
      speechSynthesis.speak(u);
    });
  }

  const tts = {
    available() { return !!native() || web(); },
    chunks, guess,
    /** fn('start' | 'word') while something is read aloud: when a piece begins, and with each new word where the engine tells it */
    heard: new Set(),
    /** speak `text`; resolves 'done' when finished or 'stopped' when stop() was called; rejects when the engine fails */
    async speak(text, o = {}) {
      if (o.who !== 'guide' && L.efaiGuide) L.efaiGuide.yield('voice');   // the guide of the Cosmic Collection steps back for everybody else
      const my = ++tok, parts = chunks(text); for (const [, p] of pending) p.res('x'); pending.clear();   // whoever spoke before is cut off by the engine and is told so
      for (const p of parts) { if (my !== tok) return 'stopped'; const r = await one(p, o); if (r === 'x' || my !== tok) return 'stopped'; }
      return my === tok ? 'done' : 'stopped';
    },
    stop() {
      tok++; for (const [, p] of pending) p.res('x'); pending.clear();
      const n = native(); try { if (n) n.ttsStop(); else if (web()) speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    },
    /** [{n,l,o}] name, language tag, offline? - empty when the engine has no voices yet */
    async voices() {
      const n = native();
      if (n) { for (let i = 0; i < 20 && !n.ttsReady(); i++) await new Promise((r) => setTimeout(r, 150)); try { return JSON.parse(n.ttsVoices()); } catch (e) { return []; } }
      if (web()) { let v = speechSynthesis.getVoices(); if (!v.length) await new Promise((r) => { speechSynthesis.onvoiceschanged = r; setTimeout(r, 600); }); v = speechSynthesis.getVoices(); return v.map((x) => ({ n: x.name, l: x.lang, o: x.localService })); }
      return [];
    },
    _ev(ev, id) { const p = pending.get(id); if (!p) return; if (ev === 'start' || ev === 'word') { tell(ev); return; } pending.delete(id); if (ev === 'done') p.res('done'); else if (ev === 'error') p.rej(new Error('The speech engine could not read this text.')); else pending.set(id, p); }
  };
  L.tts = tts;
})();
