/* Pagae web album, first script: what the shared document code expects of the app around it (web/js/app.js in the app itself). */
(() => {
  'use strict';
  const codes = ['en', 'tr', 'de', 'fr', 'es', 'pt', 'it', 'ru', 'ar', 'zh', 'ja', 'ko', 'hi'], n = String(navigator.language || 'en').toLowerCase().slice(0, 2), lang = codes.includes(n) ? n : 'en', mem = {}; let say = {};
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  window.Lumen = {
    VERSION: document.querySelector('base').getAttribute('href').split('/')[1],
    i18n: { lang, t: (en) => say[en] || en, async load() { if (lang === 'en') return; try { say = await (await fetch(`say/${lang}.json`)).json(); } catch (e) { /* English stays */ } } },
    app: { esc: (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';'), toast(m) { const t = document.getElementById('toast'); t.textContent = m; t.className = 'on'; clearTimeout(t.h); t.h = setTimeout(() => { t.className = ''; }, 4500); }, patchRec() {}, renderShelf() {}, store: { get: (k, v) => (k in mem ? mem[k] : v), set(k, v) { mem[k] = v; } } },
    kv: { getItem: () => null, setItem() {} }, native: { openUrl(u) { window.open(u, '_blank', 'noopener'); return true; } },
    tts: { speak: (t, o) => new Promise((ok, no) => { const u = new SpeechSynthesisUtterance(t); if (o && o.lang) u.lang = o.lang; u.onend = ok; u.onerror = no; speechSynthesis.speak(u); }), stop() { speechSynthesis.cancel(); } },
  };
})();
