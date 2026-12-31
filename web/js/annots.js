/* Annotations: highlight / underline / strikethrough, sticky notes, pen / pencil / highlighter strokes and shapes.
 * Stored per book on this device (localStorage). Everything is normalised to the page (x, y in 0..1), so marks line up in the
 * PDF viewer at any zoom and are painted onto the page textures of the 3D book. Drawing uses one path format (a 1000-unit wide
 * space, y scaled by the page aspect) so the viewer (SVG) and the book (canvas Path2D) render exactly the same marks. */
(function () {
  'use strict';
  const L = (window.Lumen = window.Lumen || {});
  L.HL_COLORS = { yellow: '#fde047', green: '#86efac', red: '#f87171', blue: '#93c5fd', pink: '#f9a8d4', black: '#26262b', white: '#fafafa' };
  L.TEXT_COLORS = ['yellow', 'green', 'red', 'blue'];           // the four meaning colours
  L.DRAW_COLORS = ['black', 'red', 'blue', 'green', 'yellow', 'white'];
  L.MEANING_DEFAULT = { yellow: 'Important', green: 'Learned', red: 'Needs attention', blue: 'Research later' };
  L.ANNOT_TYPES = { hl: 'Highlight', ul: 'Underline', st: 'Strikethrough', note: 'Note', ink: 'Drawing', shape: 'Shape' };
  const MKEY = 'lumen.meanings';
  L.meaning = (c) => { let m = {}; try { m = JSON.parse(localStorage.getItem(MKEY) || '{}'); } catch (e) { /* ignore */ } return (m[c] !== undefined ? m[c] : L.MEANING_DEFAULT[c]) || ''; };
  L.setMeaning = (c, t) => { let m = {}; try { m = JSON.parse(localStorage.getItem(MKEY) || '{}'); } catch (e) { /* ignore */ } m[c] = String(t || '').trim().slice(0, 28); try { localStorage.setItem(MKEY, JSON.stringify(m)); } catch (e) { /* ignore */ } };
  const KEY = (id) => 'lumen.hl.' + id;
  const col = (c) => L.HL_COLORS[c] || L.HL_COLORS.yellow;
  const f = (n) => Math.round(n * 10) / 10;

  // ---- geometry ------------------------------------------------------------------------------
  function pathD(pts, asp) { // smoothed freehand path in the 1000-unit space
    if (!pts.length) return '';
    const P = pts.map(([x, y]) => [x * 1000, y * 1000 * asp]);
    if (P.length === 1) return `M${f(P[0][0])} ${f(P[0][1])}l.01 0`;
    let d = `M${f(P[0][0])} ${f(P[0][1])}`;
    for (let i = 1; i < P.length - 1; i++) { const mx = (P[i][0] + P[i + 1][0]) / 2, my = (P[i][1] + P[i + 1][1]) / 2; d += `Q${f(P[i][0])} ${f(P[i][1])} ${f(mx)} ${f(my)}`; }
    const l = P[P.length - 1]; return d + `L${f(l[0])} ${f(l[1])}`;
  }
  function shapeD(a, asp) {
    if (typeof a.shape === 'string' && a.shape.startsWith('tpl:') && L.TPL) return L.TPL.path(a.shape, a.a[0] * 1000, a.a[1] * 1000 * asp, a.b[0] * 1000, a.b[1] * 1000 * asp);
    const [x0, y0] = [a.a[0] * 1000, a.a[1] * 1000 * asp], [x1, y1] = [a.b[0] * 1000, a.b[1] * 1000 * asp];
    if (a.shape === 'rect') return `M${f(x0)} ${f(y0)}H${f(x1)}V${f(y1)}H${f(x0)}Z`;
    if (a.shape === 'ellipse') { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.abs(x1 - x0) / 2, ry = Math.abs(y1 - y0) / 2; return `M${f(cx - rx)} ${f(cy)}a${f(rx)} ${f(ry)} 0 1 0 ${f(2 * rx)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-2 * rx)} 0Z`; }
    let d = `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`;
    if (a.shape === 'arrow') {
      const ang = Math.atan2(y1 - y0, x1 - x0), len = Math.max(14, a.w * 1000 * 5);
      for (const s of [-1, 1]) d += `M${f(x1)} ${f(y1)}L${f(x1 - len * Math.cos(ang + s * 0.5))} ${f(y1 - len * Math.sin(ang + s * 0.5))}`;
    }
    return d;
  }
  const strokeOf = (a) => {
    const hi = a.type === 'ink' && a.tool === 'hi', w = a.w * 1000 * (hi ? 3.2 : 1), op = a.op !== undefined ? a.op : (hi ? 0.38 : 1);
    return { w, op, hi, cap: hi ? 'butt' : 'round', dash: a.dash ? `${f(w * 3)} ${f(w * 2.4)}` : '' };
  };
  /** the path (d) of a drawing annotation */
  const dOf = (a, asp) => (a.type === 'ink' ? pathD(a.pts, asp) : shapeD(a, asp));
  /** SVG markup for one drawing annotation */
  function svgOf(a, asp, dark) {
    const s = strokeOf(a); let c = col(a.color);
    return `<path data-id="${a.id}" d="${dOf(a, asp)}" fill="none" stroke="${c}" stroke-width="${f(s.w)}" stroke-opacity="${s.op}" stroke-linecap="${s.cap}" stroke-linejoin="round"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}${s.hi ? ` style="mix-blend-mode:${dark ? 'screen' : 'multiply'}"` : ''}/>`;
  }
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy; let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  class Annots {
    constructor(bookId, onChange) {
      this.id = bookId; this.onChange = onChange || (() => {}); this.items = []; this.undoS = []; this.redoS = []; this._grp = null;
      try { this.items = JSON.parse(L.kv.getItem(KEY(bookId)) || '[]'); } catch (e) { this.items = []; }
      this.items = this.items.filter((a) => a && typeof a.page === 'number');
    }
    _save() { try { return L.kv.setItem(KEY(this.id), JSON.stringify(this.items)) !== false; } catch (e) { if (this.onFull) this.onFull(); return false; } }
    static bbox(a) {
      if (a.rects) { let x0 = 1, y0 = 1, x1 = 0, y1 = 0; for (const [x, y, w, h] of a.rects) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); } return [x0, y0, x1, y1]; }
      if (a.type === 'note') return [a.x - 0.02, a.y - 0.02, a.x + 0.02, a.y + 0.02];
      if (a.type === 'text' || a.type === 'img') return [a.x, a.y, a.x + a.w, a.y + (a.type === 'img' ? a.w * (a.asp || 1) * 0.7 : 0.04)];
      if (a.pts) { let x0 = 1, y0 = 1, x1 = 0, y1 = 0; for (const [x, y] of a.pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; }
      if (a.a && a.b) return [Math.min(a.a[0], a.b[0]), Math.min(a.a[1], a.b[1]), Math.max(a.a[0], a.b[0]), Math.max(a.a[1], a.b[1])];
      return [0, 0, 0, 0];
    }
    all() { return this.items.slice().sort((a, b) => a.page - b.page || Annots.bbox(a)[1] - Annots.bbox(b)[1]); }
    forPage(i) { return this.items.filter((a) => a.page === i); }
    get canUndo() { return this.undoS.length > 0; } get canRedo() { return this.redoS.length > 0; }

    // history: actions are grouped (e.g. one eraser drag = one undo step)
    begin() { this._grp = []; }
    end() { const g = this._grp; this._grp = null; if (g && g.length) this._commit(g); }
    _rec(act) { if (this._grp) this._grp.push(act); else this._commit([act]); }
    _commit(g) { this.undoS.push(g); if (this.undoS.length > 100) this.undoS.shift(); this.redoS = []; }
    add(a) { a.id = 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); a.t = Date.now(); this.items.push(a); this._save(); this._rec({ k: 'add', a }); this.onChange([a.page]); return a; }
    update(id, patch) {
      const a = this.items.find((x) => x.id === id); if (!a) return null; const before = {}; for (const k of Object.keys(patch)) before[k] = a[k];
      Object.assign(a, patch); this._save(); this._rec({ k: 'upd', id, before, after: Object.assign({}, patch) }); this.onChange([a.page]); return a;
    }
    /** fn(id, there): a mark was taken away, or an undo brought it back */
    _tell(id, there) { for (const f of Annots.watch) try { f(id, there); } catch (e) { console.warn('mark', e); } }
    remove(id) { const k = this.items.findIndex((x) => x.id === id); if (k < 0) return; const [a] = this.items.splice(k, 1); this._save(); this._tell(id, false); this._rec({ k: 'del', a, idx: k }); this.onChange([a.page]); }
    _apply(act, inv) {
      const pages = new Set();
      if (act.k === 'upd') { const a = this.items.find((x) => x.id === act.id); if (a) { Object.assign(a, inv ? act.before : act.after); pages.add(a.page); } return pages; }
      if ((act.k === 'add') !== inv) { // add (forward) or undo of a delete
        if (!this.items.some((x) => x.id === act.a.id)) { if (act.k === 'del') this.items.splice(Math.min(act.idx, this.items.length), 0, act.a); else this.items.push(act.a); this._tell(act.a.id, true); } pages.add(act.a.page);
      } else if (act.k === 'add' || act.k === 'del') { const k = this.items.findIndex((x) => x.id === act.a.id); if (k >= 0) { this.items.splice(k, 1); this._tell(act.a.id, false); } pages.add(act.a.page); }
      return pages;
    }
    undo() { const g = this.undoS.pop(); if (!g) return false; const pg = new Set(); for (let i = g.length - 1; i >= 0; i--) for (const p of this._apply(g[i], true)) pg.add(p); this.redoS.push(g); this._save(); this.onChange([...pg]); return true; }
    redo() { const g = this.redoS.pop(); if (!g) return false; const pg = new Set(); for (const a of g) for (const p of this._apply(a, false)) pg.add(p); this.undoS.push(g); this._save(); this.onChange([...pg]); return true; }
    clear() { const pages = [...new Set(this.items.map((a) => a.page))]; this.items = []; this.undoS = []; this.redoS = []; this._save(); this.onChange(pages); }
    /** merge imported annotations (from a Lumen export). Returns how many were new. */
    merge(list, pageCount) {
      let n = 0; const have = new Set(this.items.map((a) => a.id)), pages = new Set();
      for (const a of list || []) { if (!a || typeof a.page !== 'number' || a.page < 0 || (pageCount && a.page >= pageCount) || !a.type || !L.ANNOT_TYPES[a.type] || have.has(a.id)) continue; this.items.push(a); have.add(a.id); pages.add(a.page); n++; }
      if (n) { this._save(); this.onChange([...pages]); } return n;
    }
    static drop(bookId) { try { L.kv.removeItem(KEY(bookId)); } catch (e) { /* ignore */ } }

    /** ids of marks on page i near (x, y); r is the reach in page-width units; asp = page height / width */
    hit(i, x, y, asp, r = 0.02) {
      const out = [], X = x, Y = y * asp;
      for (const a of this.forPage(i)) {
        let d = Infinity;
        if (a.rects) { for (const [rx, ry, rw, rh] of a.rects) if (x >= rx - 0.004 && x <= rx + rw + 0.004 && y >= ry - 0.004 && y <= ry + rh + 0.004) { d = 0; break; } }
        else if (a.type === 'note') d = Math.hypot(X - a.x, Y - a.y * asp) - 0.012;
        else if (a.type === 'ink') { for (let k = 0; k < a.pts.length; k++) { const p = a.pts[k], q = a.pts[k + 1] || p; d = Math.min(d, segDist(X, Y, p[0], p[1] * asp, q[0], q[1] * asp) - a.w * (a.tool === 'hi' ? 1.6 : 0.5)); } }
        else if (a.type === 'shape') {
          const x0 = a.a[0], y0 = a.a[1] * asp, x1 = a.b[0], y1 = a.b[1] * asp;
          if (typeof a.shape === 'string' && a.shape.startsWith('tpl:')) d = X >= Math.min(x0, x1) - 0.01 && X <= Math.max(x0, x1) + 0.01 && Y >= Math.min(y0, y1) - 0.01 && Y <= Math.max(y0, y1) + 0.01 ? 0 : Infinity; else
          if (a.shape === 'rect') d = Math.min(segDist(X, Y, x0, y0, x1, y0), segDist(X, Y, x1, y0, x1, y1), segDist(X, Y, x1, y1, x0, y1), segDist(X, Y, x0, y1, x0, y0));
          else if (a.shape === 'ellipse') { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.max(Math.abs(x1 - x0) / 2, 1e-3), ry = Math.max(Math.abs(y1 - y0) / 2, 1e-3); d = Math.abs(Math.hypot((X - cx) / rx, (Y - cy) / ry) - 1) * Math.min(rx, ry); }
          else d = segDist(X, Y, x0, y0, x1, y1);
        }
        if (d <= r) out.push(a);
      }
      return out.reverse(); // topmost (latest) first
    }

    /** paint this page's marks onto a freshly rendered page canvas (used for the 3D book textures) */
    paint(i, canvas) {
      const list = this.forPage(i).filter((a) => !a._hide); if (!list.length) return;
      const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height, asp = H / W; g.save();
      for (const a of list) {
        const c = col(a.color);
        if (a.rects) {
          for (const [x, y, w, h] of a.rects) {
            if (a.type === 'ul') { g.globalCompositeOperation = 'source-over'; g.fillStyle = c; g.fillRect(x * W, (y + h) * H - Math.max(2, H * 0.0028), w * W, Math.max(2, H * 0.0028)); }
            else if (a.type === 'st') { g.globalCompositeOperation = 'source-over'; g.fillStyle = c; g.fillRect(x * W, (y + h * 0.55) * H - Math.max(1, H * 0.0014), w * W, Math.max(2, H * 0.0028)); }
            else { g.globalCompositeOperation = 'multiply'; g.fillStyle = c; g.fillRect(x * W, y * H, w * W, h * H); }
          }
        } else if (a.type === 'ink' || a.type === 'shape') {
          const s = strokeOf(a); g.save(); g.scale(W / 1000, W / 1000); g.globalCompositeOperation = s.hi ? 'multiply' : 'source-over'; g.globalAlpha = s.op;
          g.strokeStyle = c; g.lineWidth = s.w; g.lineCap = s.cap; g.lineJoin = 'round'; g.setLineDash(a.dash ? [s.w * 3, s.w * 2.4] : []);
          const pth = new Path2D(dOf(a, asp)), glossy = a.type === 'ink' && a.tool === 'pen' && L.PenFx && L.PenFx.on;
          if (glossy) { g.shadowColor = 'rgba(0,0,0,.30)'; g.shadowBlur = Math.max(1, W / 1000 * s.w * 0.55); g.shadowOffsetX = W / 1000 * s.w * 0.12; g.shadowOffsetY = W / 1000 * s.w * 0.22; }
          g.stroke(pth);
          if (glossy) { g.shadowColor = 'transparent'; g.globalAlpha = 0.22 * s.op; g.strokeStyle = '#ffffff'; g.lineWidth = s.w * 0.3; g.translate(-s.w * 0.14, -s.w * 0.14); g.stroke(pth); }
          g.restore();
        } else if (a.type === 'text' || a.type === 'img') { if (L.TB) L.TB.paint(g, a, W, H);
        } else if (a.type === 'note') {
          const r = W * 0.017, x = a.x * W, y = a.y * H; g.globalCompositeOperation = 'source-over';
          g.fillStyle = c; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = Math.max(1.5, W * 0.002);
          g.beginPath(); g.roundRect ? g.roundRect(x - r, y - r, r * 2, r * 2, r * 0.35) : g.rect(x - r, y - r, r * 2, r * 2); g.fill(); g.stroke();
          g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = Math.max(1.5, W * 0.0022); g.beginPath(); g.moveTo(x - r * 0.5, y - r * 0.2); g.lineTo(x + r * 0.5, y - r * 0.2); g.moveTo(x - r * 0.5, y + r * 0.25); g.lineTo(x + r * 0.25, y + r * 0.25); g.stroke();
        }
      }
      g.restore();
    }
  }
  Annots.pathD = pathD; Annots.dOf = dOf; Annots.svgOf = svgOf; Annots.strokeOf = strokeOf;

  /** merge the per-span client rects of a selection into one rectangle per text line */
  Annots.mergeRects = function (rects) {
    const rs = rects.filter((r) => r.width > 1 && r.height > 1).map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom })).sort((a, b) => a.t - b.t || a.l - b.l);
    const out = [];
    for (const r of rs) {
      const last = out.find((o) => { const ov = Math.min(o.b, r.b) - Math.max(o.t, r.t), mh = Math.min(o.b - o.t, r.b - r.t); return ov > mh * 0.55 && r.l <= o.r + (o.b - o.t) * 0.8 && r.r >= o.l - (o.b - o.t) * 0.8; });
      if (last) { last.l = Math.min(last.l, r.l); last.r = Math.max(last.r, r.r); last.t = Math.min(last.t, r.t); last.b = Math.max(last.b, r.b); }
      else out.push(r);
    }
    return out;
  };
  Annots.watch = new Set(); L.Annots = Annots;
})();
