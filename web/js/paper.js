/* Paper & page look: eight paper colours (light, sepia and three dark ones), text colour, brightness, texture and page-turn feel.
   One choice drives both the PDF viewer and the 3D book. The choice is saved and applied to every PDF. */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en) => L.i18n.t(en), KEY = 'lumen.paper';
  const PAPERS = [
    { id: 'classic', n: 'Classic White', c: '#ffffff', edge: null }, { id: 'warm', n: 'Warm Paper', c: '#faf2e1', edge: [1, 0.96, 0.88] },
    { id: 'vintage', n: 'Vintage Paper', c: '#e9dbba', edge: [0.92, 0.84, 0.66] }, { id: 'sepia', n: 'Sepia', c: '#f3ead7', edge: [1, 0.925, 0.79] },
    { id: 'gray', n: 'Soft Gray', c: '#e4e6e9', edge: [0.88, 0.9, 0.93] }, { id: 'night', n: 'Night Black', c: '#0b0b0e', edge: [0.16, 0.16, 0.19] },
    { id: 'charcoal', n: 'Dark Charcoal', c: '#1e1f24', edge: [0.22, 0.22, 0.26] }, { id: 'oled', n: 'OLED Black', c: '#000000', edge: [0.05, 0.05, 0.06] },
  ];
  const INKS = ['#111111', '#1d3b8a', '#5b3a1a', '#e8e6df', '#f2d38a', '#9ad7c4'];
  const reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.documentElement.classList.contains('rm');
  let gcfg = { set: false, paper: 'classic', ink: '', bright: 100, grain: 'normal', anim: reduced ? 'calm' : 'normal' };
  try { Object.assign(gcfg, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* defaults */ }
  let cfg = Object.assign({}, gcfg), docOwn = false; // cfg = what this book shows: global look + this book's own paper (Pagae 1.2)
  const docPaper = () => (L.prefs && A.current ? L.prefs.docValue('paper') : null);
  const merge = () => { const d = docPaper(); docOwn = !!d; cfg = Object.assign({}, gcfg, d || {}, d ? { set: true } : {}); };
  const save = () => { if (L.prefs && L.prefs.docScope()) { const d = { paper: cfg.paper, ink: cfg.ink, bright: cfg.bright }; L.prefs.set('paper', d, 'doc'); docOwn = true; } else { Object.assign(gcfg, cfg); try { localStorage.setItem(KEY, JSON.stringify(gcfg)); } catch (e) { /* ignore */ } } };
  const GRAIN = { none: 0, normal: 1, rough: 2.2 }, ANIM = { calm: 1.6, normal: 1, rich: 0.75 };
  const isDark = (id) => id === 'night' || id === 'charcoal' || id === 'oled';
  function apply() {
    const r = A.reader, v = A.viewer, p = PAPERS.find((x) => x.id === cfg.paper) || PAPERS[0];
    if (r && r.engine) { r.engine.edgeTone = null; r.engine.grainMul = cfg.set ? GRAIN[cfg.grain] : 1; r.animMul = cfg.set ? ANIM[cfg.anim] : 1; if (A.mode === 'book' || r.src) { r.rerender(); r.requestFrame(); } }
    if (v) { v.root.style.setProperty('--paper-b', cfg.set ? String(cfg.bright / 100) : '1'); const t = cfg.paper === 'classic' ? 'paper' : cfg.paper; if (cfg.set) { if (docOwn) v.setTheme(t); else A.setVTheme(t); v.setInk(cfg.ink); } }
  }
  function paint() {
    $('pp-grid').innerHTML = PAPERS.map((p) => `<button class="pp-sw${cfg.paper === p.id && cfg.set ? ' on' : ''}" data-p="${p.id}" style="--c:${p.c}" aria-pressed="${cfg.paper === p.id && cfg.set}"><i></i><span>${T(p.n)}</span></button>`).join('');
    $('pp-ink').innerHTML = `<button class="auto${cfg.ink ? '' : ' on'}" data-i="">${T('Automatic')}</button>` + INKS.map((c) => `<button data-i="${c}" class="${cfg.ink === c ? 'on' : ''}" style="--c:${c}" aria-label="${c}"></button>`).join('');
    $('pp-bright').value = cfg.bright; $('pp-bv').textContent = cfg.bright + '%';
    for (const b of document.querySelectorAll('#pp-grain button')) b.classList.toggle('on', b.dataset.v === cfg.grain);
    for (const b of document.querySelectorAll('#pp-anim button')) b.classList.toggle('on', b.dataset.v === cfg.anim);
  }
  const change = (patch) => { Object.assign(cfg, patch, { set: true }); save(); apply(); paint(); };
  const sheet = $('paper-sheet');
  $('o-paper').onclick = () => { $('opts-sheet').classList.add('hidden'); paint(); sheet.classList.remove('hidden'); };
  $('pp-close').onclick = () => sheet.classList.add('hidden'); sheet.addEventListener('click', (e) => { if (e.target === sheet) $('pp-close').click(); });
  $('pp-grid').onclick = (e) => { const b = e.target.closest('button'); if (b) change({ paper: b.dataset.p }); };
  $('pp-ink').onclick = (e) => { const b = e.target.closest('button'); if (b) change({ ink: b.dataset.i }); };
  let bt = 0; $('pp-bright').oninput = (e) => { cfg.bright = +e.target.value; $('pp-bv').textContent = cfg.bright + '%'; cfg.set = true; save(); const v = A.viewer; if (v) v.root.style.setProperty('--paper-b', String(cfg.bright / 100)); clearTimeout(bt); bt = setTimeout(apply, 250); };
  $('pp-grain').onclick = (e) => { const b = e.target.closest('button'); if (b) change({ grain: b.dataset.v }); };
  $('pp-anim').onclick = (e) => { const b = e.target.closest('button'); if (b) change({ anim: b.dataset.v }); };
  $('pp-reset').onclick = () => { if (L.prefs && L.prefs.docScope()) { L.prefs.clearDoc('paper'); merge(); apply(); paint(); return; } gcfg = { set: false, paper: 'classic', ink: '', bright: 100, grain: 'normal', anim: reduced ? 'calm' : 'normal' }; cfg = Object.assign({}, gcfg); save(); if (A.viewer) { A.setVTheme('paper'); A.viewer.setInk(''); } apply(); paint(); };
  const po = A.hooks.opened; A.hooks.opened = (...a) => { if (po) po(...a); merge(); if (cfg.set) apply(); };
  const pc = A.hooks.closed; A.hooks.closed = (...a) => { if (pc) pc(...a); sheet.classList.add('hidden'); };
  const ob = window.__lumenBack; window.__lumenBack = () => { if (!sheet.classList.contains('hidden')) { sheet.classList.add('hidden'); return true; } return ob ? ob() : false; };
  /** [photos]: from photos(), where the page's pictures are; dark paper dims them and never turns them into negatives (3.1) */
  L.paper = { photos: (src, i) => (cfg.set && isDark(cfg.paper) && L.pagePhotos ? L.pagePhotos(src, i) : null), processBook(canvas, photos) {
    if (!cfg.set) return; if (cfg.paper !== 'classic' || cfg.ink) L.pageTone(canvas, cfg.paper === 'classic' ? 'paper' : cfg.paper, photos ? L.pxRects(photos, canvas.width, canvas.height) : null, cfg.ink);
    if (cfg.bright < 100) { const g = canvas.getContext('2d'), v = Math.round(255 * cfg.bright / 100); g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, 0, canvas.width, canvas.height); g.restore(); }
  }, get config() { return Object.assign({}, cfg); }, PAPERS, isDark, set: (patch) => change(patch), bright(v) { cfg.bright = v; cfg.set = true; save(); const vw = A.viewer; if (vw) vw.root.style.setProperty('--paper-b', String(v / 100)); clearTimeout(bt); bt = setTimeout(apply, 250); }, refresh() { merge(); apply(); } };
})();
