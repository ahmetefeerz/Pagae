/* Lumen 0.13 - colours: single accent colours, full multi-colour looks (UI + the 3D room), and a custom colour. */
(function () {
  'use strict';
  const L = window.Lumen, $ = (id) => document.getElementById(id);
  const DARK = { bg: '#0b0c10', panel: '#14161d', panel2: '#1b1e27', line: '#262a35', text: '#f1f2f6', dim: '#a2a7b5', on: '#fff' };
  const ACC = [
    { id: 'indigo', n: 'Indigo', a: '#7482f5', b: '#5a67d6' }, { id: 'rose', n: 'Rose', a: '#f472b6', b: '#db4f95' }, { id: 'cherry', n: 'Cherry', a: '#e5365a', b: '#b8203f' },
    { id: 'wood', n: 'Wood', a: '#c68a4e', b: '#9a6232' }, { id: 'aqua', n: 'Aqua', a: '#22d3ee', b: '#0ea5c4', on: '#06222a' }, { id: 'floria', n: 'Floria', a: '#c58bff', b: '#f08fc0' },
    { id: 'mint', n: 'Mint', a: '#34d399', b: '#10a875', on: '#052a1d' }, { id: 'sunset', n: 'Sunset', a: '#fb923c', b: '#e5533d', on: '#2a1204' }, { id: 'gold', n: 'Gold', a: '#eab308', b: '#c28f00', on: '#241a00' },
    { id: 'sky', n: 'Sky', a: '#4da3ff', b: '#2b7ddb' }, { id: 'lilac', n: 'Lilac', a: '#a78bfa', b: '#7c5de0' }, { id: 'steel', n: 'Steel', a: '#94a3b8', b: '#64748b', on: '#0b1018' },
  ];
  const LOOK = [
    { id: 'mannish', n: 'Midnight', d: 'Deep navy and steel blue', a: '#4f8cff', b: '#2f5fc4', ui: { bg: '#0a0d12', panel: '#121821', panel2: '#192130', line: '#222c3b' }, room: 'slate', sw: ['#0a0d12', '#4f8cff', '#8a97a8'] },
    { id: 'childish', n: 'Candy', d: 'Bright, sunny and playful', a: '#ff6fa8', b: '#ff9f1c', ui: { bg: '#fff6e8', panel: '#ffffff', panel2: '#ffeccf', line: '#f2d9b6', text: '#2c2150', dim: '#6a5d87' }, on: '#fff', room: 'neon', light: true, sw: ['#fff6e8', '#ff6fa8', '#5ad1ff'] },
    { id: 'woman', n: 'Blossom', d: 'Soft pink, mauve and plum', a: '#f08fc0', b: '#b58cf0', ui: { bg: '#150f19', panel: '#1f1625', panel2: '#2a1d32', line: '#3a2a44' }, room: 'rosewood', sw: ['#150f19', '#f08fc0', '#d9b8ff'] },
    { id: 'forest', n: 'Forest', d: 'Moss, bark and calm green', a: '#5fcf8d', b: '#b08a4e', ui: { bg: '#0a100c', panel: '#121b15', panel2: '#192520', line: '#243329' }, room: 'forest', on: '#06220f', sw: ['#0a100c', '#5fcf8d', '#b08a4e'] },
    { id: 'coffee', n: 'Coffee', d: 'Espresso, wood and cream', a: '#d29a5c', b: '#8d5a2b', ui: { bg: '#120d0a', panel: '#1c1511', panel2: '#271d17', line: '#3a2c22' }, room: 'walnut', on: '#241505', sw: ['#120d0a', '#d29a5c', '#f1e2c8'] },
    { id: 'paper', n: 'Paper', d: 'Light, calm and ink blue', a: '#3b5bdb', b: '#2b44a8', ui: { bg: '#f6f2ea', panel: '#fffdf8', panel2: '#eee7d9', line: '#ddd3bf', text: '#22212a', dim: '#64616f' }, on: '#fff', room: 'parchment', light: true, sw: ['#f6f2ea', '#3b5bdb', '#22212a'] },
    { id: 'aurora', n: 'Aurora', d: 'Teal into violet, glowing', a: '#4de0c4', b: '#a78bfa', ui: { bg: '#080f14', panel: '#101b22', panel2: '#17262f', line: '#223642' }, room: 'ocean', on: '#04201a', sw: ['#080f14', '#4de0c4', '#a78bfa'] },
    { id: 'editorial', n: 'Editorial', d: 'Charcoal, cream type and ink red', a: '#e0574a', b: '#b8392f', ui: { bg: '#111012', panel: '#1a191c', panel2: '#232126', line: '#33303a', text: '#f3eee4', dim: '#aaa39a' }, room: 'walnut', on: '#fff', sw: ['#111012',  '#e0574a',  '#f3eee4'] },
    { id: 'ivory', n: 'Ivory', d: 'Warm cream pages and sepia ink', a: '#9a5b2e', b: '#7a4420', ui: { bg: '#f7f1e3', panel: '#fffaf0', panel2: '#efe5d0', line: '#e0d3b8', text: '#2b241c', dim: '#6b5f50' }, room: 'parchment', on: '#fff', light: true, sw: ['#f7f1e3',  '#9a5b2e',  '#2b241c'] },
    { id: 'graphite', n: 'Graphite', d: 'Quiet greys for long sessions', a: '#a9b4c2', b: '#7d8898', ui: { bg: '#121314', panel: '#1b1c1e', panel2: '#242528', line: '#323438', text: '#eceef1', dim: '#9da2a9' }, room: 'slate', on: '#0d1015', sw: ['#121314',  '#a9b4c2',  '#5b616a'] },
    { id: 'oceanic', n: 'Ocean', d: 'Deep sea blue and sea glass', a: '#3cc8d8', b: '#2a86c4', ui: { bg: '#06121a', panel: '#0d1c26', panel2: '#132733', line: '#1e3644' }, room: 'ocean', on: '#022028', sw: ['#06121a',  '#3cc8d8',  '#8fe3d4'] },
    { id: 'cyber', n: 'Cyber', d: 'Black, magenta and acid', a: '#ff3df0', b: '#35f2ff', ui: { bg: '#07050d', panel: '#110b1d', panel2: '#190f2b', line: '#2c1b4a' }, room: 'neon', on: '#1a0020', sw: ['#07050d', '#ff3df0', '#35f2ff'] },
  ];
  const KEY = 'lumen.skin', hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const lum = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const shade = (h, k) => '#' + hexRgb(h).map((v) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0')).join('');
  // first launch: a colourful look (teal into violet) instead of plain indigo; the reading room follows it unless the user already picked one
  let cur = { kind: 'look', id: 'aurora' }, fresh = true;
  try { const sv = JSON.parse(localStorage.getItem(KEY)); if (sv) { cur = sv; fresh = false; } } catch (e) { /* default */ }
  try { if (fresh && localStorage.getItem('lumen.theme') === null) localStorage.setItem('lumen.theme', JSON.stringify('ocean')); } catch (e) { /* private mode */ }
  const rootStyle = document.documentElement.style;
  /** the accent of a cosmic scene of Efai over the reader's own colours: { dark: [a, b, on], light: [a, b, on] } or null. It is never saved as the reader's choice */
  let over = null; const tint = (t) => { if (JSON.stringify(t) === JSON.stringify(over)) return; over = t; apply(cur, false, false); };
  const ALLV = ['--bg', '--panel', '--panel2', '--line', '--text', '--dim', '--accent', '--accent2', '--accent-rgb', '--on-accent'];
  function apply(c, save = true, room = true) {
    let ui = DARK, a, b, on, roomId = null, light = false;
    if (c.kind === 'look') { const k = LOOK.find((x) => x.id === c.id) || LOOK[0]; ui = Object.assign({}, DARK, k.ui); a = k.a; b = k.b; on = k.on || '#fff'; roomId = k.room; light = !!k.light; }
    else if (c.kind === 'custom') { a = c.hex || '#7482f5'; b = shade(a, 0.82); on = lum(hexRgb(a)) > 0.62 ? '#10121a' : '#fff'; }
    else { const k = ACC.find((x) => x.id === c.id) || ACC[0]; a = k.a; b = k.b; on = k.on || '#fff'; }
    const o = over && (light ? over.light : over.dark); if (o) [a, b, on] = o;
    const v = { '--bg': ui.bg, '--panel': ui.panel, '--panel2': ui.panel2, '--line': ui.line, '--text': ui.text, '--dim': ui.dim, '--accent': a, '--accent2': b, '--accent-rgb': hexRgb(a).join(','), '--on-accent': on };
    const de = document.documentElement; if (save && !matchMedia('(prefers-reduced-motion: reduce)').matches) { de.classList.add('skin-shift'); clearTimeout(apply.t); apply.t = setTimeout(() => de.classList.remove('skin-shift'), 460); }   // a soft cross-fade, only while switching
    for (const k of ALLV) rootStyle.setProperty(k, v[k]);
    document.documentElement.classList.toggle('light-ui', light); const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = ui.bg;
    try { window.LumenNative && window.LumenNative.setBarColor && window.LumenNative.setBarColor(ui.bg, light); } catch (e) { /* not in the app */ }
    try { window.LumenNative && window.LumenNative.setSkin && window.LumenNative.setSkin(JSON.stringify(o ? Object.assign({}, c, { tint: o }) : c)); } catch (e) { /* older app */ }
    cur = c; if (save) try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* private mode */ }
    if (room && roomId && L.app && L.app.applyTheme) L.app.applyTheme(roomId);
    paint();
  }
  const same = (k, id) => cur.kind === k && cur.id === id;
  function paint() {
    const box = $('skin-box'); if (!box) return;
    box.innerHTML = `<h4>Accent colour</h4><div class="sk-row">${ACC.map((k) => `<button class="sk-dot${same('acc', k.id) ? ' on' : ''}" data-k="acc" data-id="${k.id}" style="background:linear-gradient(135deg,${k.a},${k.b})" aria-label="${k.n}" title="${k.n}"></button>`).join('')}<label class="sk-dot sk-pick${cur.kind === 'custom' ? ' on' : ''}" title="Custom colour"${cur.kind === 'custom' ? ` style="background:${cur.hex}"` : ''}><input id="skin-custom" type="color" value="${cur.hex || '#7482f5'}" aria-label="Custom colour"><b>+</b></label></div>` +
      `<p class="note sk-name">${cur.kind === 'acc' ? (ACC.find((x) => x.id === cur.id) || {}).n : cur.kind === 'custom' ? 'Custom ' + cur.hex : (LOOK.find((x) => x.id === cur.id) || {}).n + ' look'}</p>` +
      `<h4>Looks <small>colours for the whole app and the room around your book</small></h4><div class="sk-looks">${LOOK.map((k) => `<button class="sk-look${same('look', k.id) ? ' on' : ''}" data-k="look" data-id="${k.id}"><span class="sk-sw">${k.sw.map((c) => `<i style="background:${c}"></i>`).join('')}</span><b>${k.n}</b><em>${k.d}</em></button>`).join('')}</div>`;
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('.sk-dot[data-id],.sk-look'); if (b) apply({ kind: b.dataset.k, id: b.dataset.id }); });
  document.addEventListener('input', (e) => { if (e.target.id === 'skin-custom') apply({ kind: 'custom', id: 'custom', hex: e.target.value }, true, false); });
  apply(cur, false, false); // before the app code runs: no flash of the default colours
  window.addEventListener('DOMContentLoaded', paint); L.skins = { apply, tint, list: { ACC, LOOK }, get current() { return cur; } };
})();

// globe button in the library header: opens Settings straight at the language picker
(() => {
  const b = document.getElementById('btn-lang'); if (!b) return;
  b.onclick = () => { const s = document.getElementById('lang-sel'); if (window.Lumen.settings && s) { window.Lumen.settings.open(s); setTimeout(() => s.focus(), 140); return; } document.getElementById('btn-settings').click(); setTimeout(() => { if (s) { s.scrollIntoView({ block: 'center' }); s.focus(); } }, 120); };
})();

// camera-safe layout: the phone tells us how big the notch / punch-hole area is (full screen only); the top bars use it
(() => {
  const L = window.Lumen, root = document.documentElement; let raw = [0, 0, 0];
  const get = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } };
  function apply() {
    const on = get('lumen.camsafe', '1') === '1', extra = parseInt(get('lumen.camextra', '0'), 10) || 0;
    const t = (on ? raw[0] : 0) + extra, l = on ? raw[1] : 0, r = on ? raw[2] : 0;
    for (const [k, v] of [['--sat', t], ['--sal', l], ['--sar', r]]) { if (v > 0) root.style.setProperty(k, v + 'px'); else root.style.removeProperty(k); }
  }
  L.safe = (str) => { raw = String(str).split(',').map((n) => parseInt(n, 10) || 0); while (raw.length < 3) raw.push(0); apply(); };
  try { if (window.LumenNative && LumenNative.getSafe) L.safe(LumenNative.getSafe()); } catch (e) { /* ignore */ }
  const cb = document.getElementById('s-cam'), seg = document.getElementById('s-camx');
  if (cb) { cb.checked = get('lumen.camsafe', '1') === '1'; cb.onchange = () => { set('lumen.camsafe', cb.checked ? '1' : '0'); apply(); }; }
  const paint = () => { const v = get('lumen.camextra', '0'); if (seg) for (const b of seg.children) b.classList.toggle('on', b.dataset.v === v); };
  if (seg) seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; set('lumen.camextra', b.dataset.v); paint(); apply(); });
  paint(); apply(); L.safeApply = apply; L.safeSim = (a) => { raw = a; apply(); };
})();

// rotate suggestion, like Android's own: only while auto-rotate is locked AND the phone is held the other way. The native side
// watches the sensor and calls Lumen.rotHint(1/0). Tapping turns the screen to match; it hides itself after a few seconds.
(() => {
  const L = window.Lumen, b = document.getElementById('rot-btn'); if (!b) return;
  let t = 0;
  L.rotHint = (on) => { clearTimeout(t); b.classList.toggle('hidden', !on); b.classList.toggle('pulse', !!on); if (on) t = setTimeout(() => b.classList.add('hidden'), 6000); };
  b.onclick = () => { try { LumenNative.rotate(); } catch (e) { /* not in the app */ } L.rotHint(0); };
  L.rotSim = (s) => L.rotHint(s === 1 || s === '1' || /^1/.test(String(s)));
})();
