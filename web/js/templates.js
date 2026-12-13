/* Lumen ready-made templates: stamps and layouts you can drop on a page while reading (checkmarks, stars, arrows, grids, tables,
 * Cornell notes...). Each one is a vector path inside the drag box, stored as a normal "shape" annotation (shape: 'tpl:<id>'), so it
 * draws in the PDF viewer and on the 3D book, can be erased/undone/exported like any other mark. Also: "Auto shape" turns a rough
 * hand-drawn line, circle or box into a clean one. */
(function () {
  'use strict';
  const L = window.Lumen;
  const K = 0.5523;
  const poly = (n, rot, r = 0.46, r2 = 0) => { const p = []; const m = r2 ? n * 2 : n; for (let k = 0; k < m; k++) { const a = rot + (k * 2 * Math.PI) / m, rr = r2 && k % 2 ? r2 : r; p.push([0.5 + rr * Math.cos(a), 0.5 + rr * Math.sin(a)]); } return 'M' + p.map((q) => q.join(' ')).join('L') + 'Z'; };
  const circ = (cx, cy, r) => `M${cx} ${cy - r}C${cx + r * K} ${cy - r} ${cx + r} ${cy - r * K} ${cx + r} ${cy}C${cx + r} ${cy + r * K} ${cx + r * K} ${cy + r} ${cx} ${cy + r}C${cx - r * K} ${cy + r} ${cx - r} ${cy + r * K} ${cx - r} ${cy}C${cx - r} ${cy - r * K} ${cx - r * K} ${cy - r} ${cx} ${cy - r}Z`;
  const rect = (x0, y0, x1, y1) => `M${x0} ${y0}L${x1} ${y0}L${x1} ${y1}L${x0} ${y1}Z`;
  const lines = (n, x0 = 0, x1 = 1, y0 = 0.1, y1 = 0.95) => Array.from({ length: n }, (_, k) => { const y = y0 + ((y1 - y0) * k) / (n - 1 || 1); return `M${x0} ${y}L${x1} ${y}`; }).join('');
  // id: [label, group, keep square?, unit path (0..1 box)]
  const T = {
    check: ['Check', 'marks', 1, 'M.12 .55L.38 .8L.88 .22'],
    cross: ['Cross', 'marks', 1, 'M.15 .15L.85 .85M.85 .15L.15 .85'],
    star: ['Star', 'marks', 1, poly(5, -Math.PI / 2, 0.5, 0.21)],
    heart: ['Heart', 'marks', 1, 'M.5 .9C.1 .6 .04 .3 .24 .17C.4 .08 .5 .22 .5 .3C.5 .22 .6 .08 .76 .17C.96 .3 .9 .6 .5 .9Z'],
    question: ['Question', 'marks', 1, 'M.3 .3C.3 .04 .75 .04 .75 .3C.75 .5 .5 .5 .5 .68M.5 .88L.5 .89'],
    exclaim: ['Important', 'marks', 1, 'M.5 .08L.5 .66M.5 .9L.5 .91'],
    arrow: ['Arrow', 'marks', 1, 'M.05 .5L.92 .5M.62 .2L.94 .5L.62 .8'],
    dbl: ['Both ways', 'marks', 1, 'M.1 .5L.9 .5M.3 .25L.08 .5L.3 .75M.7 .25L.92 .5L.7 .75'],
    curve: ['Curved arrow', 'marks', 1, 'M.1 .82Q.2 .15 .85 .28M.6 .08L.88 .28L.66 .52'],
    flag: ['Flag', 'marks', 1, 'M.2 .95L.2 .08L.85 .26L.2 .5'],
    ribbon: ['Bookmark', 'marks', 1, 'M.25 .05L.75 .05L.75 .95L.5 .72L.25 .95Z'],
    bubble: ['Comment', 'marks', 1, 'M.08 .12L.92 .12L.92 .68L.46 .68L.26 .9L.3 .68L.08 .68Z'],
    triangle: ['Triangle', 'shapes', 1, 'M.5 .08L.95 .9L.05 .9Z'],
    diamond: ['Diamond', 'shapes', 1, 'M.5 .05L.95 .5L.5 .95L.05 .5Z'],
    pentagon: ['Pentagon', 'shapes', 1, poly(5, -Math.PI / 2)],
    hexagon: ['Hexagon', 'shapes', 1, poly(6, 0)],
    octagon: ['Octagon', 'shapes', 1, poly(8, Math.PI / 8)],
    plus: ['Plus', 'shapes', 1, 'M.5 .08L.5 .92M.08 .5L.92 .5'],
    ring: ['Target', 'shapes', 1, circ(0.5, 0.5, 0.45) + circ(0.5, 0.5, 0.24) + 'M.5 .5L.5 .51'],
    brace: ['Brace', 'shapes', 1, 'M.62 .05Q.4 .05 .4 .25L.4 .4Q.4 .5 .22 .5Q.4 .5 .4 .6L.4 .75Q.4 .95 .62 .95'],
    grid2: ['2 × 2 grid', 'layouts', 0, rect(0, 0, 1, 1) + 'M.5 0L.5 1M0 .5L1 .5'],
    grid3: ['3 × 3 grid', 'layouts', 0, rect(0, 0, 1, 1) + 'M.333 0L.333 1M.667 0L.667 1M0 .333L1 .333M0 .667L1 .667'],
    table: ['Table', 'layouts', 0, rect(0, 0, 1, 1) + 'M.333 0L.333 1M.667 0L.667 1M0 .2L1 .2M0 .4L1 .4M0 .6L1 .6M0 .8L1 .8'],
    list: ['Checklist', 'layouts', 0, [0.1, 0.34, 0.58, 0.82].map((y) => rect(0, y - 0.07, 0.1, y + 0.07).replace(/(\d)([ML])/g, '$1$2') + `M.18 ${y}L1 ${y}`).join('')],
    ruled: ['Ruled lines', 'layouts', 0, lines(8)],
    cornell: ['Cornell notes', 'layouts', 0, rect(0, 0, 1, 1) + 'M.3 0L.3 .8M0 .8L1 .8'],
    frame: ['Double frame', 'layouts', 0, rect(0, 0, 1, 1) + rect(0.04, 0.05, 0.96, 0.95)],
    compare: ['Compare (A | B)', 'layouts', 0, rect(0, 0, 1, 1) + 'M.5 0L.5 1M0 .16L1 .16'],
    mind: ['Mind map', 'layouts', 0, circ(0.5, 0.5, 0.13) + circ(0.12, 0.16, 0.09) + circ(0.88, 0.16, 0.09) + circ(0.12, 0.84, 0.09) + circ(0.88, 0.84, 0.09) + 'M.4 .42L.2 .23M.6 .42L.8 .23M.4 .58L.2 .77M.6 .58L.8 .77'],
  };
  const GROUPS = [['marks', 'Marks'], ['shapes', 'Shapes'], ['layouts', 'Layouts']];
  const ids = () => Object.keys(T);
  const num = /-?\d*\.?\d+/g;

  /** the path (in the annotation 1000-unit space) of template `name` inside the box (x0,y0)-(x1,y1) */
  function path(name, x0, y0, x1, y1) {
    const t = T[name.replace(/^tpl:/, '')]; if (!t) return '';
    let w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), ox = Math.min(x0, x1), oy = Math.min(y0, y1);
    if (t[2]) { const s = Math.min(w, h); ox += (w - s) / 2; oy += (h - s) / 2; w = h = s; }
    let i = 0; const f = (n) => Math.round(n * 10) / 10;
    return t[3].replace(num, (m) => { const v = parseFloat(m), r = i % 2 === 0 ? ox + v * w : oy + v * h; i++; return f(r); });
  }
  /** corners (page fractions) for a template dropped with a tap at pt = [x, y] */
  function defaultBox(name, pt, asp) {
    const t = T[name.replace(/^tpl:/, '')], wU = t && t[2] ? 0.2 : 0.62, hU = t && t[2] ? 0.2 : 0.42, fh = hU / asp;
    let x = pt[0] - wU / 2, y = pt[1] - fh / 2; x = Math.max(0.01, Math.min(0.99 - wU, x)); y = Math.max(0.01, Math.min(0.99 - fh, y));
    return [[x, y], [x + wU, y + fh]];
  }
  const isTpl = (t) => typeof t === 'string' && t.startsWith('tpl:');
  const label = (name) => { const t = T[String(name).replace(/^tpl:/, '')]; return t ? t[0] : ''; };

  // ---- auto shape: clean up a rough pen stroke ---------------------------------------------------------------
  function recognize(pts, asp) {
    if (!pts || pts.length < 8) return null;
    const P = pts.map(([x, y]) => [x, y * asp]); let len = 0; for (let k = 1; k < P.length; k++) len += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
    const f = P[0], l = P[P.length - 1], chord = Math.hypot(l[0] - f[0], l[1] - f[1]); if (len < 0.06) return null;
    let x0 = 9, y0 = 9, x1 = -9, y1 = -9; for (const [x, y] of P) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const w = x1 - x0, h = y1 - y0, back = (q) => [q[0], q[1] / asp];
    // straight line
    let dev = 0; for (const [x, y] of P) { const d = Math.abs((l[0] - f[0]) * (f[1] - y) - (f[0] - x) * (l[1] - f[1])) / (chord || 1); dev = Math.max(dev, d); }
    if (chord > 0.9 * len && dev < 0.035 * Math.max(chord, 0.1)) return { shape: 'line', a: back(f), b: back(l) };
    if (chord > 0.28 * len || w < 0.04 || h < 0.04) return null; // not closed
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = w / 2, ry = h / 2; let eRes = 0, rRes = 0;
    for (const [x, y] of P) { eRes += Math.abs(Math.hypot((x - cx) / rx, (y - cy) / ry) - 1); rRes += Math.min(Math.abs(x - x0), Math.abs(x - x1), Math.abs(y - y0), Math.abs(y - y1)) / Math.min(w, h); }
    eRes /= P.length; rRes /= P.length;
    const best = eRes < rRes ? ['ellipse', eRes] : ['rect', rRes];
    if (best[1] > (best[0] === 'ellipse' ? 0.16 : 0.1)) return null;
    return { shape: best[0], a: back([x0, y0]), b: back([x1, y1]) };
  }

  L.TPL = { T, GROUPS, ids, path, defaultBox, isTpl, label, recognize };

  // ---- picker sheet -----------------------------------------------------------------------------------------
  function ready() {
    const A = L.app, $ = (id) => document.getElementById(id); if (!A || !$('tpl-sheet')) return;
    const tr = (s) => (L.i18n ? L.i18n.t(s) : s); let grp = 'marks';
    const thumb = (id) => `<svg viewBox="-6 -6 112 112" aria-hidden="true"><path d="${path(id, 0, 0, 100, 100)}" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    function render() {
      $('tpl-tabs').innerHTML = GROUPS.map(([k, n]) => `<button data-g="${k}" class="${k === grp ? 'on' : ''}">${tr(n)}</button>`).join('');
      $('tpl-grid').innerHTML = ids().filter((id) => T[id][1] === grp).map((id) => `<button class="tpl-it" data-id="${id}" aria-label="${T[id][0]}">${thumb(id)}<span>${tr(T[id][0])}</span></button>`).join('');
    }
    $('tpl-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { grp = b.dataset.g; render(); } });
    $('tpl-grid').addEventListener('click', (e) => { const b = e.target.closest('.tpl-it'); if (!b) return; $('tpl-sheet').classList.add('hidden'); if (A.notes) A.notes.setTool('tpl:' + b.dataset.id); A.toast(tr('Tap the page to place it, or drag to choose its size.'), 3200); });
    $('tpl-close').onclick = () => $('tpl-sheet').classList.add('hidden');
    $('tpl-sheet').addEventListener('click', (e) => { if (e.target === $('tpl-sheet')) $('tpl-sheet').classList.add('hidden'); });
    const open = $('dr-tpl'); if (open) open.onclick = () => { render(); $('tpl-sheet').classList.remove('hidden'); };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(ready, 0)); else setTimeout(ready, 0);
})();
