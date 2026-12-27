/* Lumen 0.14 - interface languages. English strings are the keys; translations live in js/i18n/<code>.js (loaded before the app starts).
 * Static HTML and dynamic text are translated by a DOM pass + MutationObserver; module code uses L.i18n.t(). */
(function () {
  'use strict';
  const L = (window.Lumen = window.Lumen || {});
  const LANGS = [['en', 'English'], ['tr', 'Türkçe'], ['de', 'Deutsch'], ['fr', 'Français'], ['es', 'Español'], ['pt', 'Português'], ['it', 'Italiano'], ['ru', 'Русский'], ['ar', 'العربية'], ['zh', '中文'], ['ja', '日本語'], ['ko', '한국어'], ['hi', 'हिन्दी']];
  const KEY = 'lumen.lang', codes = LANGS.map((x) => x[0]);
  const sys = () => { const n = String(navigator.language || 'en').toLowerCase().slice(0, 2); return codes.includes(n) ? n : 'en'; };
  let pref = 'auto'; try { pref = localStorage.getItem(KEY) || 'auto'; } catch (e) { /* default */ }
  const code = () => (pref === 'auto' || !codes.includes(pref) ? sys() : pref);
  let cur = code(), dict = {}, pats = [], loaded = false;
  const norm = (s) => String(s).replace(/\s+/g, ' ').trim();
  function load(c) {
    dict = {}; pats = []; loaded = false; if (c === 'en') return;
    const d = (L.i18nData && L.i18nData[c]) || null; if (!d) return; dict = d; loaded = true;
    for (const k of Object.keys(d).sort((x, y) => y.length - x.length)) if (k.includes('{0}')) { const re = new RegExp('^' + k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\d+)\}/g, '(.+?)') + '$'); pats.push([re, d[k]]); }
  }
  function t(en, tr) {
    if (cur === 'en' || en == null) return en; if (cur === 'tr' && tr) return tr;
    if (!loaded && L.i18nData && L.i18nData[cur]) load(cur);   // asked before DOMContentLoaded (the first shelf): the dictionary is already here
    const k = norm(en); let v = dict[k]; if (v) return v;
    for (const [re, out] of pats) { const m = re.exec(k); if (m) return out.replace(/\{(\d+)\}/g, (_, i) => m[+i + 1]); }
    return tr && cur === 'tr' ? tr : en;
  }
  // ---- DOM pass ------------------------------------------------------------------------------------------------------
  const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'], SKIP = new Set(['SCRIPT', 'STYLE', 'CANVAS', 'TEXTAREA', 'INPUT', 'SELECT', 'CODE']);
  const skipEl = (el) => !el || SKIP.has(el.tagName) || (el.closest && el.closest('[data-no-i18n],#hl-list p,.sk-name,#lang-sel,.nt-body,#book-title,#v-title,#cx-title,#dv-title,#mode-title,.card .meta b,.hb-meta b,.sg.main b,.nv-toc-item,.sr-item'));
  function tx(node) {
    if (skipEl(node.parentElement)) return; const v = node.nodeValue; if (!v) return; const had = node.__en !== undefined && node.__tr === v; if (!had && !/[A-Za-z]{2}/.test(v)) return; const en = had ? node.__en : v, lead = /^\s*/.exec(en)[0], trail = /\s*$/.exec(en)[0];
    const out = cur === 'en' ? en : t(en.trim()); const res = out === en.trim() ? en : lead + out + trail;
    if (res !== v) { node.__en = en; node.__tr = res; node.nodeValue = res; } else if (!had) { node.__en = en; node.__tr = v; }
  }
  function at(el) { if (el.closest && el.closest('[data-no-i18n]')) return; for (const a of ATTRS) { const v = el.getAttribute && el.getAttribute(a); if (!v) continue; const k = '__en_' + a; const had = el[k] !== undefined && el[k + 't'] === v; const en = had ? el[k] : v; const out = cur === 'en' ? en : t(en); if (out !== v) { el[k] = en; el[k + 't'] = out; el.setAttribute(a, out); } else if (!had) { el[k] = en; el[k + 't'] = v; } } }
  function walk(root) {
    if (root.nodeType === 3) return tx(root); if (root.nodeType !== 1) return; if (root.tagName === 'SCRIPT' || root.tagName === 'STYLE') return; if (skipEl(root) && root !== document.body && !/^(INPUT|TEXTAREA|SELECT|CODE)$/.test(root.tagName)) return; at(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (n.nodeType === 3) tx(n); else if (n.tagName !== 'SCRIPT' && n.tagName !== 'STYLE') at(n); }
  }
  let busy = false; const mo = new MutationObserver((ms) => { if (busy || cur === 'en') return; busy = true; try { for (const m of ms) { if (m.type === 'characterData') tx(m.target); else if (m.type === 'attributes') at(m.target); else m.addedNodes.forEach((n) => walk(n)); } } finally { busy = false; } });
  function apply() { cur = code(); load(cur); const h = document.documentElement; h.lang = cur; h.dir = cur === 'ar' ? 'rtl' : 'ltr'; busy = true; try { walk(document.body); document.title = t('Lumen') } finally { busy = false; } }
  const show = () => { apply(); fillSel(); document.dispatchEvent(new CustomEvent('lumen-lang', { detail: cur })); };
  /** choose a language; its dictionary is fetched first when it is not here yet, so a page never ends up half translated. Resolves to the language in use */
  function set(p) {
    pref = p; const keep = () => { try { localStorage.setItem(KEY, pref); } catch (e) { /* private mode */ } }, need = code(); keep();
    if (need === 'en' || (L.i18nData && L.i18nData[need])) { show(); return Promise.resolve(cur); }
    return new Promise((done) => { const sc = document.createElement('script'), end = () => { if (code() === need) show(); done(cur); }; sc.src = 'js/i18n/' + need + '.js'; sc.onload = end; sc.onerror = () => { if (code() === need) { pref = 'en'; keep(); show(); } done(cur); }; document.head.appendChild(sc); });
  }
  function fillSel() { const s = document.getElementById('lang-sel'); if (!s) return; s.innerHTML = `<option value="auto">${t('Automatic')} (${(LANGS.find((x) => x[0] === sys()) || LANGS[0])[1]})</option>` + LANGS.map(([c, n]) => `<option value="${c}">${n}</option>`).join(''); s.value = pref; }
  const NAMES = { en: 'English', tr: 'Turkish', de: 'German', fr: 'French', es: 'Spanish', pt: 'Portuguese', it: 'Italian', ru: 'Russian', ar: 'Arabic', zh: 'Chinese', ja: 'Japanese', ko: 'Korean', hi: 'Hindi' };
  /** called by the first script after the dictionary: the buttons already on the page are translated before the first paint, not after the last script */
  function first() { if (cur === 'en' || !document.body) return; load(cur); document.documentElement.lang = cur; document.documentElement.dir = cur === 'ar' ? 'rtl' : 'ltr'; walk(document.body); }
  L.i18n = { first, name: () => NAMES[cur] || 'English', t, set, code, pref: () => pref, LANGS, apply };
  // load the dictionary of the current language synchronously (blocks parsing for a few ms) so the first paint is already translated
  if (cur !== 'en') { try { document.write('<script src="js/i18n/' + cur + '.js"><\/script>'); } catch (e) { /* ignore */ } }
  window.addEventListener('DOMContentLoaded', () => {
    fillSel(); const s = document.getElementById('lang-sel'); if (s) s.onchange = () => { set(s.value); };
    load(cur); document.documentElement.lang = cur; document.documentElement.dir = cur === 'ar' ? 'rtl' : 'ltr'; if (cur !== 'en') walk(document.body); mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  });
})();
