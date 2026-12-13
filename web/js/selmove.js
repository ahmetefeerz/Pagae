/* Lumen move/resize tool: tap a drawing, shape, template or sticky note to select it, then drag it to move, drag a handle to resize,
 * or tap the red x to delete it. Shared maths for the PDF viewer (DOM) and the 3D book (canvas overlay). One drag = one undo step. */
(function () {
  'use strict';
  const L = window.Lumen;
  const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  const Sel = {
    HANDLES,
    movable: (a) => !!a && !a.rects && (a.type === 'ink' || a.type === 'shape' || a.type === 'note'),
    /** padded box of a mark, as page fractions [x0, y0, x1, y1] */
    box(a, asp) {
      let b = L.Annots.bbox(a).slice(); if (a.type === 'note') return [a.x - 0.02, a.y - 0.02 / asp, a.x + 0.02, a.y + 0.02 / asp];
      const pad = ((a.w || 0.004) / 2 + 0.004); const px = pad, py = pad / asp;
      if (L.TPL && L.TPL.isTpl(a.shape)) { const [x0, y0, x1, y1] = b, w = (x1 - x0), h = (y1 - y0) * asp, s = Math.min(w, h); b = [(x0 + x1) / 2 - s / 2, (y0 + y1) / 2 - s / 2 / asp, (x0 + x1) / 2 + s / 2, (y0 + y1) / 2 + s / 2 / asp]; if (!L.TPL.T[a.shape.slice(4)][2]) b = L.Annots.bbox(a).slice(); }
      return [b[0] - px, b[1] - py, b[2] + px, b[3] + py];
    },
    /** screen hit test: r = { x0, y0, x1, y1 } in px; returns 'del' | a handle name | 'move' | null */
    hitPx(r, x, y, tol) {
      const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, pts = { nw: [r.x0, r.y0], n: [cx, r.y0], ne: [r.x1, r.y0], e: [r.x1, cy], se: [r.x1, r.y1], s: [cx, r.y1], sw: [r.x0, r.y1], w: [r.x0, cy], del: [r.x1 + 4, r.y0 - 30] };
      const mn = Math.min(r.x1 - r.x0, r.y1 - r.y0); tol = Math.min(tol, Math.max(10, mn * 0.38)); let best = null, bd = tol; for (const k of ['del', ...HANDLES]) { const d = Math.hypot(pts[k][0] - x, pts[k][1] - y); if (d < bd) { bd = d; best = k; } }
      if (best) return best; return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1 ? 'move' : null;
    },
    /** new box after dragging handle h by (dx, dy) page fractions (move for 'move') */
    drag(bb, h, dx, dy, asp) {
      let [x0, y0, x1, y1] = bb; const mw = 0.03, mh = 0.03 / asp;
      if (h === 'move') { x0 += dx; x1 += dx; y0 += dy; y1 += dy; const sx = Math.max(0, -x0) - Math.max(0, x1 - 1), sy = Math.max(0, -y0) - Math.max(0, y1 - 1); x0 += sx; x1 += sx; y0 += sy; y1 += sy; return [x0, y0, x1, y1]; }
      if (h.includes('w')) x0 = Math.min(x0 + dx, x1 - mw); if (h.includes('e')) x1 = Math.max(x1 + dx, x0 + mw);
      if (h.includes('n')) y0 = Math.min(y0 + dy, y1 - mh); if (h.includes('s')) y1 = Math.max(y1 + dy, y0 + mh);
      return [Math.max(-0.2, x0), Math.max(-0.2, y0), Math.min(1.2, x1), Math.min(1.2, y1)];
    },
    /** property patch that moves mark a from box `from` into box `to` */
    patch(a, from, to) {
      const r4 = (v) => Math.round(v * 10000) / 10000, fw = from[2] - from[0], fh = from[3] - from[1], tw = to[2] - to[0], th = to[3] - to[1];
      const mx = (x) => (fw < 1e-5 ? x + (to[0] - from[0]) : to[0] + ((x - from[0]) / fw) * tw), my = (y) => (fh < 1e-5 ? y + (to[1] - from[1]) : to[1] + ((y - from[1]) / fh) * th);
      if (a.type === 'note') return { x: r4((to[0] + to[2]) / 2), y: r4((to[1] + to[3]) / 2) };
      if (a.type === 'ink') return { pts: a.pts.map(([x, y]) => [r4(mx(x)), r4(my(y))]) };
      return { a: [r4(mx(a.a[0])), r4(my(a.a[1]))], b: [r4(mx(a.b[0])), r4(my(a.b[1]))] };
    },
  };
  L.Sel = Sel;
})();
