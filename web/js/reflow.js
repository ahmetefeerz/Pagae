/* Lumen 0.8 - Reading mode: an alternative, reflowed text view of a PDF (the PDF itself is never changed), with typography
 * controls, themes, auto-scroll, paragraph navigation and text-to-speech. Paragraphs are estimated from the layout of the
 * text, so the view says when the structure is a guess. */
(function () {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), tts = L.tts;
  const chain = (name, fn) => { const o = A.hooks[name]; A.hooks[name] = (...a) => { if (o) o(...a); fn(...a); }; };
  const median = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
  const SENT_END = /[.!?…:;"”’')\]]$/;

  // ------------------------------------------------------------------------ extraction
  function columnsOf(items, W) {
    const real = items.filter((i) => i.s.trim()); if (real.length < 30) return 1;
    const lo = W * 0.49, hi = W * 0.51; let cross = 0, left = 0, right = 0;
    for (const i of real) { if (i.x < hi && i.x + i.w > lo) cross++; else if (i.x + i.w <= lo) left++; else right++; }
    return cross / real.length < 0.04 && left / real.length > 0.25 && right / real.length > 0.25 ? 2 : 1;
  }
  function buildLines(items) {
    const arr = items.filter((i) => i.s.length).sort((a, b) => b.y - a.y || a.x - b.x), lines = [];
    for (const it of arr) {
      const ln = lines[lines.length - 1];
      if (ln && Math.abs(ln.y - it.y) <= Math.max(it.fs, ln.fs) * 0.45) { ln.items.push(it); ln.fs = Math.max(ln.fs, it.fs); } else lines.push({ y: it.y, fs: it.fs, items: [it] });
    }
    for (const l of lines) {
      l.items.sort((a, b) => a.x - b.x); let t = '', end = null;
      for (const it of l.items) { if (end !== null && it.x - end > it.fs * 0.12 && !/\s$/.test(t) && !/^\s/.test(it.s)) t += ' '; t += it.s; end = it.x + it.w; }
      l.text = t.replace(/\s+/g, ' ').trim(); l.x0 = l.items[0].x; l.x1 = Math.max(...l.items.map((i) => i.x + i.w));
    }
    return lines.filter((l) => l.text);
  }
  function bodySize(lines) { const m = new Map(); for (const l of lines) { const k = Math.round(l.fs * 2) / 2; m.set(k, (m.get(k) || 0) + l.text.length); } let best = 10, n = 0; for (const [k, v] of m) if (v > n) { n = v; best = k; } return best; }
  /** lines of one column -> paragraphs [{t, h, edge}] */
  function paragraphsOf(lines, body, H) {
    const out = []; if (!lines.length) return out;
    const gaps = []; for (let i = 1; i < lines.length; i++) { const g = lines[i - 1].y - lines[i].y; if (g > 0) gaps.push(g); }
    const med = median(gaps) || body * 1.2, left = median(lines.map((l) => l.x0)), right = Math.max(...lines.map((l) => l.x1));
    let cur = null;
    const level = (l) => (l.fs > body * 1.15 && l.text.length < 160 ? (l.fs > body * 1.6 ? 1 : l.fs > body * 1.3 ? 2 : 3) : 0);
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i], h = level(l), prev = lines[i - 1], edge = l.y > H * 0.94 || l.y < H * 0.06;
      let brk = !cur || cur.h !== h || !!cur.edge !== edge;
      if (!brk && !h) {
        const gap = prev.y - l.y;
        if (gap > med * 1.5) brk = true;
        else if (l.x0 > left + body * 1.2 && SENT_END.test(cur.t)) brk = true;
        else if (prev.x1 < left + (right - left) * 0.72 && SENT_END.test(cur.t) && l.x0 <= left + body * 0.6 && /^[A-ZÇĞİÖŞÜ0-9•\-–"“(]/.test(l.text)) brk = true;
      } else if (!brk && h && prev.y - l.y > l.fs * 1.9) brk = true;
      if (brk) { cur = { t: l.text, h, edge, y: l.y }; out.push(cur); continue; }
      if (/[A-Za-zÇĞİÖŞÜçğıöşü]-$/.test(cur.t) && /^[a-zçğıöşü]/.test(l.text)) cur.t = cur.t.slice(0, -1) + l.text; else cur.t += ' ' + l.text;
    }
    return out;
  }
  async function extractPage(doc, i) {
    const pg = await doc.getPage(i + 1), vp = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent({ includeMarkedContent: false });
    const items = [];
    for (const it of tc.items) {
      if (typeof it.str !== 'string') continue; const t = it.transform; if (Math.abs(t[1]) > Math.abs(t[0]) * 0.5) continue; // skip vertical/rotated text (margins, watermarks)
      items.push({ s: it.str, x: t[4], y: t[5], w: it.width, fs: Math.hypot(t[0], t[1]) || it.height || 10 });
    }
    const W = vp.width, H = vp.height, cols = columnsOf(items, W), groups = cols === 2 ? [items.filter((i2) => i2.x + i2.w / 2 < W / 2), items.filter((i2) => i2.x + i2.w / 2 >= W / 2)] : [items];
    const all = groups.map(buildLines), chars = all.reduce((n, g) => n + g.reduce((m, l) => m + l.text.length, 0), 0);
    return { groups: all, cols, words: Math.round(chars / 5.8), W, H };
  }
  const parasOf = (pg, body) => { const out = []; for (const lines of pg.groups) for (const p of paragraphsOf(lines, body, pg.H)) out.push(p); return out; };
  const docBody = (pages) => bodySize([].concat(...pages.map((pg) => [].concat(...pg.groups))));

  /** whole document -> { paras:[{p,t,h}], pages:[...], profile } (headers/footers and page numbers removed) */
  async function extractAll(doc, onProgress, shouldStop) {
    const n = doc.numPages, pages = [];
    for (let i = 0; i < n; i++) {
      if (shouldStop()) return null;
      try { pages.push(await extractPage(doc, i)); } catch (e) { pages.push({ groups: [], cols: 1, words: 0, W: 1, H: 1 }); }
      if (i % 3 === 2) { onProgress(i + 1, n); await new Promise((r) => setTimeout(r, 0)); }
    }
    const bodyFs = docBody(pages); for (const pg of pages) pg.paras = parasOf(pg, bodyFs);
    const key = (t) => t.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim(), count = new Map();
    for (const pg of pages) { const seen = new Set(); for (const p of pg.paras) if (p.edge) { const k = key(p.t); if (!seen.has(k)) { seen.add(k); count.set(k, (count.get(k) || 0) + 1); } } }
    const need = Math.max(3, Math.round(n * 0.35)), numRe = /^(page\s*)?[-–—\s]*\d{1,4}[-–—\s]*(\/\s*\d+)?$|^[ivxlc]{1,6}$/i;
    const paras = [];
    pages.forEach((pg, pi) => { for (const p of pg.paras) { if (p.edge && (numRe.test(p.t.trim()) || (count.get(key(p.t)) || 0) >= need)) continue; paras.push({ p: pi, t: p.t, h: p.h }); } });
    // a paragraph that runs over a page break is joined back together
    const merged = [];
    for (const p of paras) {
      const prev = merged[merged.length - 1];
      if (prev && !prev.h && !p.h && p.p === prev.p + 1 && !SENT_END.test(prev.t) && /^[a-zçğıöşü]/.test(p.t)) { prev.t = /[A-Za-zÇĞİÖŞÜçğıöşü]-$/.test(prev.t) ? prev.t.slice(0, -1) + p.t : prev.t + ' ' + p.t; continue; }
      merged.push(Object.assign({}, p));
    }
    return { paras: merged, pages };
  }

  // ------------------------------------------------------------------------ document type hint
  async function profileOf(doc) {
    const n = doc.numPages, idx = [...new Set(Array.from({ length: Math.min(7, n) }, (_, k) => Math.floor(k * n / Math.min(7, n))))];
    let words = 0, land = 0, two = 0, clause = 0, got = 0;
    for (const i of idx) {
      try {
        const r = await extractPage(doc, i); r.paras = parasOf(r, docBody([r])); got++; words += r.words; if (r.W > r.H) land++; if (r.cols === 2) two++;
        clause += r.paras.filter((p) => /^(\d+(\.\d+)*[.)]?|article|section|madde|bölüm|clause)\s/i.test(p.t)).length;
      } catch (e) { /* skip page */ }
    }
    if (!got) return { kind: 'unknown' };
    const avg = words / got;
    if (avg < 3) return { kind: 'scanned', note: 'This PDF has no text layer (scanned images), so reading mode cannot rebuild it. OCR is planned for a later version.' };
    if (land / got > 0.6 && avg < 130) return { kind: 'slides', note: 'Looks like a presentation. The page view suits it best; reading mode lists the text of each slide.' };
    if (two / got >= 0.5) return { kind: 'paper', note: 'Looks like a two-column paper. Reading mode puts the columns in reading order.' };
    if (clause / got >= 5) return { kind: 'contract', note: 'Looks like a contract. Use Contents for the sections; reading mode makes long clauses easier to read.' };
    if (avg >= 230) return { kind: 'book', note: 'Looks like a book or a long text. Reading mode is recommended.' };
    return { kind: 'mixed', note: 'Reading mode rebuilds the text so it fits your screen. The original pages stay unchanged.' };
  }

  // ------------------------------------------------------------------------ settings
  const THEMES = { light: ['#ffffff', '#1d1d1f'], sepia: ['#f4ecd8', '#3b3226'], dark: ['#14161d', '#d9dce6'], black: ['#000000', '#c4c7d1'] };
  const FONTS = { serif: 'Georgia,"Noto Serif","Times New Roman",serif', sans: 'system-ui,-apple-system,Roboto,"Segoe UI",sans-serif', mono: 'ui-monospace,"Roboto Mono",Menlo,monospace', readable: 'Verdana,Tahoma,"DejaVu Sans",sans-serif' };
  const DEF = { font: 'serif', size: 20, lh: 1.7, ps: 0.9, width: 56, align: 'left', theme: 'sepia', bg: '#f4ecd8', fg: '#3b3226', speed: 40, rate: 1, pitch: 1, voice: '', follow: true };
  let cfg = Object.assign({}, DEF, A.store.get('rf.cfg', {}));
  const saveCfg = () => A.store.set('rf.cfg', cfg);

  // ------------------------------------------------------------------------ state
  let src = null, rec = null, doc = null, data = null, prof = null, busy = 0, token = 0;
  let els = [], cur = 0, speaking = -1, speakState = 'off' /* off|playing|paused */, auto = false, autoRaf = 0, saveT = 0;
  const body = () => $('rf-body'), art = () => $('rf-art');
  const isOpen = () => !$('rf').classList.contains('hidden');
  const label = (p) => String(p + 1);

  function applyStyle() {
    const r = $('rf').style, th = THEMES[cfg.theme] || [cfg.bg, cfg.fg], dark = cfg.theme === 'dark' || cfg.theme === 'black';
    r.setProperty('--rf-bg', th[0]); r.setProperty('--rf-fg', cfg.theme === 'custom' ? cfg.fg : th[1]);
    if (cfg.theme === 'custom') r.setProperty('--rf-bg', cfg.bg);
    r.setProperty('--rf-font', FONTS[cfg.font] || FONTS.serif); r.setProperty('--rf-size', cfg.size + 'px'); r.setProperty('--rf-lh', cfg.lh);
    r.setProperty('--rf-ps', cfg.ps + 'em'); r.setProperty('--rf-w', cfg.width >= 80 ? '100%' : cfg.width + 'ch'); r.setProperty('--rf-align', cfg.align);
    $('rf').classList.toggle('rf-dark', dark || (cfg.theme === 'custom' && lum(cfg.bg) < 0.4));
    const dim = lum(cfg.theme === 'custom' ? cfg.bg : th[0]) < 0.4 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.09)'; r.setProperty('--rf-soft', dim);
  }
  function lum(hex) { const m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return 1; const n = parseInt(m[1], 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }

  // ------------------------------------------------------------------------ rendering
  function render() {
    const a = art(); a.replaceChildren(); els = []; const frag = document.createDocumentFragment();
    if (prof && prof.note) { const h = document.createElement('p'); h.className = 'rf-hint'; h.textContent = prof.note + ' The text order and paragraphs are estimated from the page layout.'; frag.appendChild(h); }
    let lastPage = -1;
    data.paras.forEach((p, i) => {
      if (p.p !== lastPage) { lastPage = p.p; const m = document.createElement('div'); m.className = 'rf-pm'; m.textContent = 'Page ' + label(p.p); m.dataset.p = p.p; frag.appendChild(m); }
      const e = document.createElement(p.h ? 'h' + (p.h + 1) : 'p'); e.textContent = p.t; e.dataset.i = i; if (p.h) e.className = 'rf-h'; frag.appendChild(e); els.push(e);
    });
    a.appendChild(frag);
  }
  function topIndex() {
    const b = body(), y = b.scrollTop + 8; let lo = 0, hi = els.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (els[mid].offsetTop + els[mid].offsetHeight < y) lo = mid + 1; else hi = mid; }
    return lo;
  }
  function updateProg() {
    if (!els.length || !data) return; cur = topIndex(); const pct = els.length > 1 ? cur / (els.length - 1) : 0, p = data.paras[cur].p;
    $('rf-page').textContent = `Page ${label(p)} of ${doc.numPages} · ${Math.round(pct * 100)}%`; $('rf-fill').style.width = pct * 100 + '%';
    const s = $('rf-scrub'); if (document.activeElement !== s) s.value = Math.round(pct * 1000);
    clearTimeout(saveT); saveT = setTimeout(() => { if (rec) A.store.set('rf.pos.' + rec.id, { i: cur, n: els.length }); }, 600);
  }
  function scrollToIndex(i, smooth) { const e = els[Math.max(0, Math.min(els.length - 1, i))]; if (e) body().scrollTo({ top: e.offsetTop - 70, behavior: smooth ? 'smooth' : 'auto' }); }

  // ------------------------------------------------------------------------ open / close
  const goPage = (i) => { if (A.mode === 'viewer') A.viewer.goTo(i, false); else if (A.reader) A.reader.goTo(i); };
  const curPage = () => (A.mode === 'viewer' ? A.viewer.current : (A.reader && A.reader.visiblePages()[0]) || 0);

  async function open() {
    if (!src || src.type !== 'pdf') return A.toast('Reading mode works with PDF files.');
    const my = ++token; $('rf').classList.remove('hidden'); $('opts-sheet').classList.add('hidden'); applyStyle(); syncUI();
    if (!data || data.docId !== rec.id) {
      data = null; art().replaceChildren(); $('rf-load').classList.remove('hidden'); $('rf-load-t').textContent = 'Preparing the text…'; $('rf-load-b').style.width = '0%';
      const res = await extractAll(doc, (d, n) => { if (my === token) { $('rf-load-t').textContent = `Preparing the text… ${d} / ${n}`; $('rf-load-b').style.width = (d / n * 100) + '%'; } }, () => my !== token);
      if (!res || my !== token) return; $('rf-load').classList.add('hidden');
      res.docId = rec.id; data = res;
      if (res.paras.length < 3) { $('rf-art').innerHTML = ''; const p = document.createElement('p'); p.className = 'rf-hint'; p.textContent = 'There is not enough text in this PDF to rebuild it. It may be made of scanned images. Use the page view instead.'; art().appendChild(p); return; }
      if (!prof) prof = await profileOf(doc).catch(() => null);
      render();
    }
    // start where the reader was: saved reading-mode position, else the page that is on screen now
    const pg = curPage(), saved = A.store.get('rf.pos.' + rec.id, null);
    let start = data.paras.findIndex((p) => p.p >= pg); if (start < 0) start = data.paras.length - 1;
    if (saved && saved.n === data.paras.length && saved.i >= 0 && Math.abs((data.paras[saved.i] || { p: 0 }).p - pg) <= 1) start = saved.i;
    requestAnimationFrame(() => { scrollToIndex(start, false); updateProg(); });
    $('rf-bars').classList.remove('off');
  }
  function close() {
    stopSpeak(); setAuto(false); token++;
    if (data && els.length && isOpen()) { const p = data.paras[topIndex()].p; try { goPage(p); } catch (e) { /* ignore */ } }
    $('rf').classList.add('hidden'); $('rf-set').classList.add('hidden');
  }

  // ------------------------------------------------------------------------ auto-scroll
  function setAuto(on) {
    auto = on && isOpen(); cancelAnimationFrame(autoRaf); $('rf-auto').setAttribute('aria-pressed', String(auto)); $('rf-auto').classList.toggle('on', auto);
    if (!auto) return; $('rf-bars').classList.add('off'); let last = performance.now(), acc = 0;
    const step = (t) => {
      if (!auto) return; const dt = Math.min(0.1, (t - last) / 1000); last = t; acc += cfg.speed * dt; const b = body();
      if (acc >= 1) { const px = Math.floor(acc); acc -= px; b.scrollTop += px; }
      if (b.scrollTop + b.clientHeight >= b.scrollHeight - 2) { setAuto(false); A.toast('End of the text.'); return; }
      autoRaf = requestAnimationFrame(step);
    };
    autoRaf = requestAnimationFrame(step);
  }

  // ------------------------------------------------------------------------ speaking
  function markSpeaking(i) { if (els[speaking] && speaking !== i) els[speaking].classList.remove('rf-say'); speaking = i; if (els[i]) { els[i].classList.add('rf-say'); if (cfg.follow) els[i].scrollIntoView({ block: 'center', behavior: 'smooth' }); } }
  function syncPlay() { const on = speakState === 'playing'; $('rf-play').setAttribute('aria-label', on ? 'Pause reading aloud' : 'Read aloud'); $('rf-play').classList.toggle('on', speakState !== 'off'); $('rf-play').querySelector('use').setAttribute('href', on ? '#i-pause' : '#i-play'); }
  let runId = 0;
  async function speakFrom(i) {
    if (!tts.available()) return A.toast('This device has no speech engine.');
    setAuto(false); const my = ++runId; speakState = 'playing'; syncPlay();
    for (let k = i; k < els.length; k++) {
      if (my !== runId) return; markSpeaking(k); const txt = data.paras[k].t;
      let r; try { r = await tts.speak(txt, { lang: cfg.voice ? '' : tts.guess(txt), voice: cfg.voice, rate: cfg.rate, pitch: cfg.pitch }); } catch (e) { if (my === runId) { speakState = 'off'; syncPlay(); A.toast(e.message || 'Speech failed.'); } return; }
      if (r === 'stopped' || my !== runId) return;
    }
    if (my === runId) { speakState = 'off'; syncPlay(); markSpeaking(-1); A.toast('Finished reading.'); }
  }
  function pauseSpeak() { runId++; tts.stop(); speakState = 'paused'; syncPlay(); }
  function stopSpeak() { runId++; tts.stop(); speakState = 'off'; if (els.length) markSpeaking(-1); if (isOpen()) syncPlay(); }
  function jump(d) { const base = speaking >= 0 ? speaking : topIndex(), to = Math.max(0, Math.min(els.length - 1, base + d)); if (speakState === 'playing') speakFrom(to); else { markSpeaking(to); speaking = to; scrollToIndex(to, true); if (speakState === 'paused') { /* resume point moves */ } } }
  $('rf-play').onclick = () => { if (speakState === 'playing') pauseSpeak(); else speakFrom(speaking >= 0 && speakState === 'paused' ? speaking : topIndex()); };
  $('rf-prev').onclick = () => jump(-1); $('rf-next').onclick = () => jump(1);

  // ------------------------------------------------------------------------ UI wiring
  function syncUI() {
    const q = (sel) => document.querySelectorAll(sel);
    q('#rf-font button').forEach((b) => b.classList.toggle('on', b.dataset.v === cfg.font)); q('#rf-align button').forEach((b) => b.classList.toggle('on', b.dataset.v === cfg.align));
    q('#rf-themes button').forEach((b) => b.classList.toggle('on', b.dataset.v === cfg.theme));
    for (const [id, k] of [['rf-size', 'size'], ['rf-lh', 'lh'], ['rf-ps', 'ps'], ['rf-width', 'width'], ['rf-speed', 'speed'], ['rf-rate', 'rate'], ['rf-pitch', 'pitch']]) $(id).value = cfg[k];
    $('rf-size-v').textContent = cfg.size + ' px'; $('rf-lh-v').textContent = cfg.lh.toFixed(2); $('rf-ps-v').textContent = cfg.ps.toFixed(1) + ' em'; $('rf-width-v').textContent = cfg.width >= 80 ? 'Full' : cfg.width + ' ch';
    $('rf-speed-v').textContent = cfg.speed + ' px/s'; $('rf-rate-v').textContent = cfg.rate.toFixed(1) + '×'; $('rf-pitch-v').textContent = cfg.pitch.toFixed(1);
    $('rf-bg').value = cfg.bg; $('rf-fg').value = cfg.fg; $('rf-follow').checked = !!cfg.follow; $('rf-custom').classList.toggle('hidden', cfg.theme !== 'custom'); syncPlay();
  }
  const keepPlace = (fn) => { const i = els.length ? topIndex() : 0; fn(); if (els.length) requestAnimationFrame(() => { scrollToIndex(i, false); updateProg(); }); };
  for (const [id, k, isNum] of [['rf-size', 'size', 1], ['rf-lh', 'lh', 1], ['rf-ps', 'ps', 1], ['rf-width', 'width', 1], ['rf-speed', 'speed', 1], ['rf-rate', 'rate', 1], ['rf-pitch', 'pitch', 1]]) {
    $(id).addEventListener('input', (e) => { keepPlace(() => { cfg[k] = isNum ? Number(e.target.value) : e.target.value; applyStyle(); syncUI(); saveCfg(); }); });
  }
  $('rf-font').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) keepPlace(() => { cfg.font = b.dataset.v; applyStyle(); syncUI(); saveCfg(); }); });
  $('rf-align').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) keepPlace(() => { cfg.align = b.dataset.v; applyStyle(); syncUI(); saveCfg(); }); });
  $('rf-themes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { cfg.theme = b.dataset.v; applyStyle(); syncUI(); saveCfg(); } });
  for (const [id, k] of [['rf-bg', 'bg'], ['rf-fg', 'fg']]) $(id).addEventListener('input', (e) => { cfg[k] = e.target.value; cfg.theme = 'custom'; applyStyle(); syncUI(); saveCfg(); });
  $('rf-follow').onchange = (e) => { cfg.follow = e.target.checked; saveCfg(); };
  $('rf-reset').onclick = () => { cfg = Object.assign({}, DEF); saveCfg(); keepPlace(() => { applyStyle(); syncUI(); }); };
  let voicesLoaded = false;
  async function loadVoices() {
    if (voicesLoaded) return; voicesLoaded = true; const sel = $('rf-voice'), v = await tts.voices();
    sel.innerHTML = '<option value="">Automatic (by the language of the text)</option>';
    v.sort((a, b) => (b.o - a.o) || a.l.localeCompare(b.l)).forEach((x) => { const o = document.createElement('option'); o.value = x.n; o.textContent = `${x.l} · ${x.n}${x.o ? '' : ' (online)'}`; sel.appendChild(o); });
    sel.value = cfg.voice; if (sel.value !== cfg.voice) cfg.voice = '';
    $('rf-voice-note').textContent = v.length ? '' : 'No voices were found. Install a text-to-speech voice in Android settings.';
  }
  $('rf-voice').onchange = (e) => { cfg.voice = e.target.value; saveCfg(); if (speakState === 'playing') speakFrom(speaking); };
  $('rf-test').onclick = () => { tts.stop(); tts.speak('Pagae reading mode. Merhaba, bu bir ses denemesidir.', { lang: cfg.voice ? '' : '', voice: cfg.voice, rate: cfg.rate, pitch: cfg.pitch }).catch((e) => A.toast(e.message)); };
  $('rf-open-set').onclick = () => { $('rf-set').classList.remove('hidden'); syncUI(); loadVoices(); };
  $('rf-set-close').onclick = () => $('rf-set').classList.add('hidden');
  $('rf-set').addEventListener('click', (e) => { if (e.target === $('rf-set')) $('rf-set').classList.add('hidden'); });
  $('rf-close').onclick = close;
  $('rf-auto').onclick = () => setAuto(!auto);
  body().addEventListener('scroll', () => { if (!body()._r) body()._r = requestAnimationFrame(() => { body()._r = 0; updateProg(); }); }, { passive: true });
  body().addEventListener('touchstart', () => { if (auto) setAuto(false); }, { passive: true });
  $('rf-scrub').addEventListener('input', (e) => { if (els.length) scrollToIndex(Math.round(Number(e.target.value) / 1000 * (els.length - 1)), false); });
  // a tap on text: while reading aloud it moves the voice there, otherwise it shows/hides the bars
  art().addEventListener('click', (e) => {
    if (getSelection && String(getSelection()).length) return; const t = e.target.closest('[data-i]');
    if (t && speakState === 'playing') { speakFrom(Number(t.dataset.i)); return; }
    $('rf-bars').classList.toggle('off');
  });
  // page jump chips: tapping a page marker returns to the PDF page
  art().addEventListener('dblclick', (e) => { const m = e.target.closest('.rf-pm'); if (m) { close(); goPage(Number(m.dataset.p)); } });

  // ------------------------------------------------------------------------ hooks / entry
  chain('opened', (s, r) => {
    src = s; rec = r; doc = s.type === 'pdf' ? s.pdf.doc : null; data = null; els = []; speaking = -1; prof = null; token++; stopSpeak(); setAuto(false); $('rf').classList.add('hidden');
    $('o-reflow').classList.toggle('hidden', !doc); $('o-reflow-d').textContent = 'Rebuilds the text for your screen: font, spacing, themes, auto-scroll and read aloud. The PDF itself stays unchanged.';
    if (doc) { const my = token; profileOf(doc).then((p) => { if (my === token) { prof = p; if (p && p.note) $('o-reflow-d').textContent = p.note; } }).catch(() => { /* hint only */ }); }
  });
  chain('closed', () => { stopSpeak(); setAuto(false); token++; $('rf').classList.add('hidden'); $('rf-set').classList.add('hidden'); src = rec = doc = data = null; els = []; speaking = -1; });
  $('o-reflow').onclick = () => { const N = L.nativeShell && L.nativeShell.openReading; if (!N) return open(); $('opts-sheet').classList.add('hidden'); N().then((ok) => { if (!ok) open(); }, () => open()); };   // native reading mode on the phone
  L.reflow = { open, close, isOpen, page: () => (data && els.length ? data.paras[Math.min(topIndex(), data.paras.length - 1)].p : 0), busy: () => auto || speakState === 'playing', get paras() { return data ? data.paras : null; }, extractAll, profileOf };
})();
