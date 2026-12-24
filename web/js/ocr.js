/* Lumen 0.11 - text recognition (OCR) for scanned PDFs, fully on the phone (Tesseract compiled to WebAssembly, Turkish + English
 * data bundled in the app). Recognised text is kept per book and plugged into src.text(i), so search, Efai, study mode,
 * translation and reading mode all work on scanned pages afterwards. Nothing is uploaded. */
(function () {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), tick = () => new Promise((r) => setTimeout(r, 0));
  const uiTr = () => L.i18n.code() === 'tr';
  const T = (en, tr) => L.i18n.t(en, tr);
  const st = { src: null, rec: null, map: {}, busy: false, ctl: null, lang: 'tur+eng' };
  const Ocr = { clean: (t) => String(t || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim() };
  const key = () => 'lumen.ocr.' + st.rec.id;
  const load = () => { try { const d = JSON.parse(L.kv.getItem(key()) || 'null'); return d && d.v === 1 ? d.pages : {}; } catch (e) { return {}; } };
  const persist = () => { try { L.kv.setItem(key(), JSON.stringify({ v: 1, pages: st.map })); L.kv.big.del('txt.' + st.rec.id); return true; } catch (e) { A.toast(T('Storage is full: recognised text could not be saved.', 'Depolama dolu: tanınan metin kaydedilemedi.')); return false; } };
  let tessPromise = null;
  const loadTess = () => tessPromise || (tessPromise = new Promise((res, rej) => { const s = document.createElement('script'); s.src = new URL('vendor/ocr/tesseract.min.js', document.baseURI).href; s.onload = () => res(window.Tesseract); s.onerror = () => rej(new Error('OCR files are missing')); document.head.appendChild(s); }));

  /** make src.text(i) fall back to the recognised text when a page has no text of its own */
  function wrap(src) {
    if (src._ocrWrap || src.type !== 'pdf') return; src._ocrWrap = true; const orig = src.text.bind(src);
    src.text = async (i) => { let t = ''; try { t = await orig(i); } catch (e) { /* none */ } if (t && t.replace(/\s+/g, '').length > 25) return t; return (st.src === src && st.map[i]) || t || ''; };
  }
  const simd = () => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; } };
  const have = () => Object.keys(st.map).length;
  const refreshUsers = () => { if (A.chat) { A.chat.state.idx = null; A.chat.state.building = null; } if (L.study) L.study.state.pages = null; };

  async function run(list, lang, ctl) {
    // on the phone: native Tesseract (several times faster, same Turkish + English data); here only when the app has it
    const nat = L.nativeShell && L.nativeShell.ocrNative;
    if (nat) {
      let got = 0; const t1 = Date.now(); status(T('Starting the text engine…', 'Metin motoru başlatılıyor…'), 0);
      const r = await nat(list, lang, ctl.signal, (i, text) => { st.map[i] = Ocr.clean(text); got++; if (got % 3 === 0) persist();
        status(T(`Recognised ${got} of ${list.length} pages`, `${list.length} sayfadan ${got} tanesi tanındı`) + eta(got, list.length, t1), got / list.length); });
      if (r !== null) { persist(); return r; }
    }
    const Tess = await loadTess(), base = new URL('vendor/ocr/', document.baseURI).href; let worker;
    status(T('Starting the text engine…', 'Metin motoru başlatılıyor…'));
    worker = await Tess.createWorker(lang.split('+'), 1, { workerPath: base + 'worker.min.js', corePath: base + (simd() ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js'), langPath: base + 'lang', gzip: false, workerBlobURL: false, cacheMethod: 'none' });
    let done = 0; const t0 = Date.now();
    try {
      for (const i of list) {
        if (ctl.signal.aborted) break; status(T(`Recognising page ${i + 1} (${done + 1} of ${list.length})`, `Sayfa ${i + 1} tanınıyor (${done + 1} / ${list.length})`) + eta(done, list.length, t0), (done / list.length));
        const c = await st.src.render(i, 2000); const r = await worker.recognize(c); c.width = c.height = 0;
        const text = (r.data.text || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim(); st.map[i] = text; done++; if (done % 3 === 0) persist(); await tick();
      }
    } finally { persist(); try { await worker.terminate(); } catch (e) { /* ignore */ } }
    return done;
  }
  const eta = (d, n, t0) => (d >= 2 ? ' · ' + T('about {0} min left', 'yaklaşık {0} dk kaldı').replace('{0}', Math.max(1, Math.round(((Date.now() - t0) / d) * (n - d) / 60000))) : '');
  function status(msg, frac) { const m = $('oc-msg'); if (m) m.textContent = msg; const b = $('oc-bar'); if (b && frac != null) b.style.width = Math.round(frac * 100) + '%'; }

  function paint() {
    if (!st.src) return; const n = st.src.count, h = have();
    $('oc-title').textContent = T('Text recognition (OCR)', 'Metin tanıma (OCR)');
    $('oc-info').textContent = T(`${h} of ${n} pages have recognised text. It runs on your phone, works offline and nothing is uploaded. Expect roughly 5-15 seconds per page.`, `${n} sayfadan ${h} tanesi tanındı. Telefonunda çalışır, internetsiz de çalışır, hiçbir şey yüklenmez. Sayfa başına yaklaşık 5-15 saniye sürer.`);
    $('oc-lang').innerHTML = [['tur+eng', 'Türkçe + English'], ['eng', 'English'], ['tur', 'Türkçe']].map(([v, l]) => `<option value="${v}" ${v === st.lang ? 'selected' : ''}>${l}</option>`).join('');
    $('oc-page').textContent = T('Recognise this page', 'Bu sayfayı tanı'); $('oc-all').textContent = T(`Recognise all pages (${n - h > 0 ? n - h : n})`, `Tüm sayfaları tanı (${n - h > 0 ? n - h : n})`); $('oc-stop').textContent = T('Stop', 'Durdur'); $('oc-clear').textContent = T('Remove recognised text', 'Tanınan metni sil');
    $('oc-page').disabled = $('oc-all').disabled = st.busy; $('oc-stop').classList.toggle('hidden', !st.busy); $('oc-clear').classList.toggle('hidden', !h || st.busy); $('oc-prog').classList.toggle('hidden', !st.busy);
  }
  async function start(all) {
    if (st.busy || !st.src) return; const c = A.active(), cur = c && c.visiblePages ? c.visiblePages()[0] || 0 : 0;
    const list = all ? [...Array(st.src.count).keys()].filter((i) => !(i in st.map)) : [cur]; if (!list.length) { A.toast(T('Every page is already recognised.', 'Tüm sayfalar zaten tanındı.')); return; }
    st.busy = true; st.ctl = new AbortController(); paint(); const rec = st.rec;
    try { const n = await run(list, st.lang, st.ctl); refreshUsers(); if (st.rec === rec) A.toast(T(`${n} pages recognised.`, `${n} sayfa tanındı.`), 2600); }
    catch (e) { A.toast(T('Text recognition failed: {0}', 'Metin tanıma başarısız: {0}').replace('{0}', () => e.message), 4200); }
    st.busy = false; st.ctl = null; if (st.rec === rec) { paint(); status(''); }
  }
  function open() {
    const c = A.active(); if (!c || !c.src || c.src.type !== 'pdf') { A.toast(T('Text recognition works on PDFs.', 'Metin tanıma PDF’lerde çalışır.')); return; }
    ['opts-sheet', 'study-sheet'].forEach((id) => $(id).classList.add('hidden')); $('ocr-sheet').classList.remove('hidden'); paint();
  }
  function attach(src, rec) { st.src = src; st.rec = rec; st.map = load(); wrap(src); }
  $('o-ocr').onclick = open;
  $('oc-close').onclick = () => $('ocr-sheet').classList.add('hidden');
  $('ocr-sheet').addEventListener('click', (e) => { if (e.target === $('ocr-sheet')) $('oc-close').click(); });
  $('oc-lang').onchange = (e) => { st.lang = e.target.value; };
  $('oc-page').onclick = () => start(false); $('oc-all').onclick = () => start(true); $('oc-stop').onclick = () => { if (st.ctl) st.ctl.abort(); };
  $('oc-clear').onclick = async () => { if (await L.confirmSheet(T('Remove the recognised text of this book?', 'Bu kitabın tanınan metni silinsin mi?'), T('Remove', 'Sil'))) { st.map = {}; try { L.kv.removeItem(key()); } catch (e) { /* ignore */ } refreshUsers(); paint(); } };
  const prevOpened = A.hooks.opened; A.hooks.opened = (src, rec, m) => { if (prevOpened) prevOpened(src, rec, m); attach(src, rec); };
  const prevClosed = A.hooks.closed; A.hooks.closed = () => { if (prevClosed) prevClosed(); if (st.ctl) st.ctl.abort(); st.src = st.rec = null; st.map = {}; st.busy = false; $('ocr-sheet').classList.add('hidden'); };
  L.ocr = { open, state: st, count: have, onBack() { if ($('ocr-sheet').classList.contains('hidden')) return false; $('oc-close').click(); return true; } };
})();
