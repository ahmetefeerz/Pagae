/* Lumen 0.10 - AI translation: the selected text or the page being read, shown side by side with the original (never replacing it).
 * Uses the same Efai proxy as the chat. Paragraphs are sent in numbered groups and the reply is checked to have the same count. */
(function () {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), esc = A.esc;
  const uiTr = () => L.i18n.code() === 'tr';
  const T = (en, tr) => L.i18n.t(en, tr);
  const LANGS = [['tr', 'Türkçe', 'Turkish'], ['en', 'English', 'English'], ['de', 'Deutsch', 'German'], ['fr', 'Français', 'French'], ['es', 'Español', 'Spanish'], ['it', 'Italiano', 'Italian'], ['pt', 'Português', 'Portuguese'], ['ru', 'Русский', 'Russian'], ['ar', 'العربية', 'Arabic'], ['zh', '中文', 'Chinese (Simplified)'], ['ja', '日本語', 'Japanese'], ['ko', '한국어', 'Korean'], ['nl', 'Nederlands', 'Dutch'], ['pl', 'Polski', 'Polish'], ['hi', 'हिन्दी', 'Hindi']];
  const cfg = () => { try { return Object.assign({ to: (() => { const c = L.i18n.code(); return c === 'en' ? 'tr' : (LANGS.some((x) => x[0] === c) ? c : 'en'); })(), model: 'openai/gpt-oss-20b' }, JSON.parse(localStorage.getItem('lumen.tr.cfg') || '{}')); } catch (e) { return { to: 'tr', model: 'openai/gpt-oss-20b' }; } };
  const cfgSet = (o) => { try { localStorage.setItem('lumen.tr.cfg', JSON.stringify(Object.assign(cfg(), o))); } catch (e) { /* ignore */ } };
  const st = { src: null, page: null, text: '', paras: [], out: null, busy: false, ctl: null, kind: 'text', epoch: 0 };
  const cacheKey = () => 'lumen.tr.' + (A.current && A.current.id);
  const cacheGet = (k) => { try { return (JSON.parse(L.kv.getItem(cacheKey()) || '{}'))[k] || null; } catch (e) { return null; } };
  const cachePut = (k, v) => { try { const m = JSON.parse(L.kv.getItem(cacheKey()) || '{}'); m[k] = v; const ks = Object.keys(m); if (ks.length > 40) delete m[ks[0]]; L.kv.setItem(cacheKey(), JSON.stringify(m)); } catch (e) { /* full */ } };

  /** lines of a PDF page -> paragraphs (a line that ends a sentence and is clearly short ends the paragraph) */
  function paragraphs(text) {
    const lines = text.split('\n').map((s) => s.trim()).filter(Boolean); if (!lines.length) return []; const mx = Math.max(...lines.map((l) => l.length)), out = []; let cur = '';
    lines.forEach((l, i) => { if (!cur && l.length < mx * 0.55 && l.split(' ').length <= 9 && !/[.,;:!?]$/.test(l) && i < lines.length - 1 && /^[\p{Lu}\d]/u.test(lines[i + 1])) { out.push(l); return; } const bullet = /^(?:\d{1,3}[.)]|[•\-–*])\s/.test(l); if (cur && bullet) { out.push(cur); cur = ''; } cur += (cur ? ' ' : '') + l; if (/[.!?…:]["”’)]?$/.test(l) && l.length < mx * 0.78) { out.push(cur); cur = ''; } });
    if (cur) out.push(cur); const merged = []; for (const p of out) { if (merged.length && p.length < 25 && !/[.!?]$/.test(merged[merged.length - 1])) merged[merged.length - 1] += ' ' + p; else merged.push(p); } return merged;
  }
  function groups(paras) { const g = []; let cur = [], n = 0; paras.forEach((p, i) => { if (cur.length && n + p.length > 1700) { g.push(cur); cur = []; n = 0; } cur.push(i); n += p.length; }); if (cur.length) g.push(cur); return g; }
  const SYS = (lang) => `You are a professional translator. Translate every numbered paragraph into ${lang}. Keep the meaning, tone, names, numbers, units, formulas and list markers; do not summarise, explain or add anything. Reply with ONLY JSON {"t":["...","..."]} with exactly as many strings as paragraphs, in the same order.`;

  async function run(force) {
    if (st.busy) return; const c = cfg(), lang = LANGS.find((x) => x[0] === c.to), key = st.kind === 'page' ? 'p' + st.page + '|' + c.to + '|' + c.model.slice(-3) : '';
    if (!force && key) { const hit = cacheGet(key); if (hit && hit.length === st.paras.length) { st.out = hit; return draw(); } }
    const d = L.Efai.detectLang(st.text); if (d && d === c.to) { st.out = null; $('tr-out').innerHTML = `<p class="note">${T('This text is already in ' + lang[2] + '.', 'Bu metin zaten ' + lang[1] + ' dilinde.')}</p>`; return; }
    if (A.efaiCfg().mode === 'device') { $('tr-out').innerHTML = `<p class="note">${T('Efai is in on-device mode. Choose Groq Cloud in Settings to translate.', 'Efai cihaz içi modda. Çeviri için Ayarlar’dan Groq Cloud’u seç.')}</p>`; return; }
    st.busy = true; st.ctl = new AbortController(); const act = L.Efai.newAct(), ep = st.epoch, out = new Array(st.paras.length).fill(''), gs = groups(st.paras); st.out = out; draw(); let done = 0;
    try {
      for (const g of gs) {
        if (ep !== st.epoch) return; $('tr-status').textContent = T(`Translating… ${done + 1}/${gs.length}`, `Çevriliyor… ${done + 1}/${gs.length}`);
        const chars = g.reduce((a, i) => a + st.paras[i].length, 0); let got = null;
        for (let t = 0; t < 2 && !got; t++) {
          const reply = await L.Efai.groqChat({ model: c.model, system: SYS(lang[2]), messages: [{ role: 'user', content: JSON.stringify({ p: g.map((i) => st.paras[i]) }) }], signal: st.ctl.signal, act, maxTokens: Math.min(1500, Math.round(chars / 2.2) + 250), temperature: 0.1, effort: c.model.endsWith('120b') ? 'medium' : 'low' });
          const j = L.StudyCore.parseJson(reply); if (j && Array.isArray(j.t) && j.t.length === g.length && j.t.every((x) => typeof x === 'string')) got = j.t; else if (t === 1 && g.length === 1) got = [reply.replace(/^\{?\s*"t"\s*:\s*\[?\s*"?|"?\s*\]?\s*\}?$/g, '')];
        }
        if (!got) { // paragraphs came back out of step: translate the group as one block instead
          const reply = await L.Efai.groqChat({ model: c.model, system: `Translate the user's text into ${lang[2]}. Keep names, numbers and formulas. Reply with the translation only.`, messages: [{ role: 'user', content: g.map((i) => st.paras[i]).join('\n\n') }], signal: st.ctl.signal, act, maxTokens: Math.min(1500, Math.round(chars / 2) + 250), temperature: 0.1 });
          const parts = reply.split(/\n{2,}/); got = parts.length === g.length ? parts : [reply].concat(new Array(g.length - 1).fill(''));
        }
        g.forEach((i, k) => { out[i] = got[k].trim(); }); done++; draw();
      }
      if (key) cachePut(key, out);
    } catch (e) { if (e.name !== 'AbortError') { $('tr-status').textContent = ''; A.toast(e.message, 3600); } }
    st.busy = false; st.ctl = null; if (ep === st.epoch) { $('tr-status').textContent = ''; draw(); }
  }
  function draw() {
    const o = st.out; if (!o) return; $('tr-out').innerHTML = st.paras.map((p, i) => `<div class="tr-pair"><p class="tr-src">${esc(p)}</p><p class="tr-dst ${o[i] ? '' : 'wait'}">${o[i] ? esc(o[i]) : '…'}</p></div>`).join('') + `<p class="note">${T('AI translation is approximate. The original page is never changed.', 'Yapay zekâ çevirisi yaklaşıktır. Orijinal sayfa asla değişmez.')}</p>`;
  }
  function setup() {
    const sh = $('tr-sheet'); sh.querySelector('h2').textContent = T('Translate', 'Çeviri'); const tb = $('tr-tabs').querySelectorAll('button'); tb[0].textContent = T('Selection', 'Seçili metin'); tb[1].textContent = T('This page', 'Bu sayfa');
    const mb = $('tr-model').querySelectorAll('button'); mb[0].textContent = T('Fast', 'Hızlı'); mb[1].textContent = T('Best', 'Kaliteli'); sh.querySelector('.tr-ctl label').firstChild.textContent = T('Language', 'Dil') + ' '; $('tr-copy').textContent = T('Copy', 'Kopyala'); $('tr-share').textContent = T('Share', 'Paylaş'); $('tr-redo').textContent = T('Translate again', 'Yeniden çevir');
    const c = cfg(); $('tr-lang').innerHTML = LANGS.map((l) => `<option value="${l[0]}" ${l[0] === c.to ? 'selected' : ''}>${l[1]}</option>`).join('');
    $('tr-model').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === c.model)); $('tr-tabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === st.kind));
    $('tr-pager').classList.toggle('hidden', st.kind !== 'page'); $('tr-page').textContent = st.kind === 'page' ? T('Page {0}', 'Sayfa {0}').replace('{0}', st.page + 1) : '';
  }
  async function loadPage(p) {
    const c = A.active(); if (!c || !c.src) return; st.page = Math.max(0, Math.min(c.src.count - 1, p)); let t = ''; try { t = await c.src.text(st.page); } catch (e) { /* none */ }
    st.text = t; st.paras = paragraphs(t); st.out = null; setup(); if (!st.paras.length) { $('tr-out').innerHTML = `<p class="note">${T('This page has no readable text.', 'Bu sayfada okunabilir metin yok.')}</p>`; return; } $('tr-out').innerHTML = `<div class="tr-pair"><p class="tr-src">${esc(st.paras.join('\n\n')).slice(0, 600)}…</p></div>`; run(false);
  }
  function openText(text) {
    st.epoch++; if (st.ctl) st.ctl.abort(); st.busy = false; st.kind = 'text'; st.text = text; st.paras = text.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean); if (!st.paras.length) return;
    $('tr-sheet').classList.remove('hidden'); $('opts-sheet').classList.add('hidden'); setup(); run(false);
  }
  function openPage() { const c = A.active(); if (!c || !c.src) return; if (c.src.type !== 'pdf') { A.toast(T('Translation needs a PDF with text.', 'Çeviri için metinli bir PDF gerekir.')); return; } st.epoch++; if (st.ctl) st.ctl.abort(); st.busy = false; st.kind = 'page'; const p = c.visiblePages ? c.visiblePages()[0] || 0 : 0; $('tr-sheet').classList.remove('hidden'); $('opts-sheet').classList.add('hidden'); loadPage(p); }
  $('o-translate').onclick = openPage;
  $('hl-tr').addEventListener('click', () => { const t = (A.hlSelectionText && A.hlSelectionText()) || ''; if (t) { document.getElementById('hl-x').click(); openText(t); } });
  $('tr-close').onclick = () => { st.epoch++; if (st.ctl) st.ctl.abort(); st.busy = false; $('tr-sheet').classList.add('hidden'); };
  $('tr-sheet').addEventListener('click', (e) => { if (e.target === $('tr-sheet')) $('tr-close').click(); });
  $('tr-lang').onchange = (e) => { cfgSet({ to: e.target.value }); if (st.paras.length) { st.epoch++; if (st.ctl) st.ctl.abort(); st.busy = false; run(false); } };
  $('tr-model').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; cfgSet({ model: b.dataset.v }); setup(); if (st.paras.length) { st.epoch++; if (st.ctl) st.ctl.abort(); st.busy = false; run(false); } });
  $('tr-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.k === 'page') openPage(); });
  $('tr-prev').onclick = () => { st.epoch++; if (st.ctl) st.ctl.abort(); st.busy = false; loadPage(st.page - 1); };
  $('tr-next').onclick = () => { st.epoch++; if (st.ctl) st.ctl.abort(); st.busy = false; loadPage(st.page + 1); };
  $('tr-redo').onclick = () => { if (st.paras.length) { st.epoch++; if (st.ctl) st.ctl.abort(); st.busy = false; run(true); } };
  const joined = () => (st.out || []).filter(Boolean).join('\n\n');
  $('tr-copy').onclick = () => { const t = joined(); if (!t) return; if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => A.toast(T('Copied', 'Kopyalandı'), 1200)).catch(() => A.toast(T('Copy is not available here.', 'Kopyalama burada kullanılamıyor.'))); };
  $('tr-share').onclick = () => { const t = joined(); if (!t) return; try { if (window.LumenNative && window.LumenNative.shareText) { window.LumenNative.shareText('translation', t); return; } } catch (e) { /* fall through */ } $('tr-copy').click(); };
  const prevClosed = A.hooks.closed; A.hooks.closed = () => { if (prevClosed) prevClosed(); st.epoch++; if (st.ctl) st.ctl.abort(); st.busy = false; $('tr-sheet').classList.add('hidden'); };
  L.translate = { openText, openPage, paragraphs, onBack() { if ($('tr-sheet').classList.contains('hidden')) return false; $('tr-close').click(); return true; } };
})();
