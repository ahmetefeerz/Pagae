/* Pagae 4.0 - setting the text of a .pagae document: paragraphs -> lines -> frames, over as many pages as it needs. The result is a list of
 * placed pieces in points. The screen, the pictures and the PDF all draw that same list, with the same fonts (Liberation, OFL). */
(() => {
  'use strict';
  const P = window.Lumen.pgd, FILES = { sans: 'LiberationSans', serif: 'LiberationSerif', mono: 'LiberationMono' }, FAM = { sans: 'PgSans', serif: 'PgSerif', mono: 'PgMono', display: 'PgDisplay' };
  const REST = ', "Noto Sans", system-ui, sans-serif', faces = new Map();
  const faceFile = (f, b, i) => FILES[f] + '-' + (b && i ? 'BoldItalic' : b ? 'Bold' : i ? 'Italic' : 'Regular') + '.ttf';
  function face(f, b, i) {
    const key = f + (b ? 'b' : '') + (i ? 'i' : ''); if (faces.has(key)) return faces.get(key); const url = (n) => `url(${P.file('vendor/fonts/' + n)})`;
    const list = f === 'display' ? [['archivo-latin-wght-normal.woff2', 'U+0-FF,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212'], ['archivo-latin-ext-wght-normal.woff2', 'U+100-130,U+132-151,U+154-2BA,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20CF']].map(([n, r]) => new FontFace(FAM.display, url(n), { weight: '100 900', unicodeRange: r })) : [new FontFace(FAM[f], url(faceFile(f, b, i)), { weight: b ? '700' : '400', style: i ? 'italic' : 'normal' })];
    const p = Promise.all(list.map((x) => { document.fonts.add(x); return x.load(); })).catch(() => {}); faces.set(key, p); return p;
  }

  // ---- styles ----------------------------------------------------------------------------------------------------------------------------
  const KIND = { p: { z: 1, sa: 0.55 }, title: { z: 2.5, b: 1, sa: 0.5, lh: 1.12, nt: 1 }, sub: { z: 1.4, sa: 1, dim: 1, lh: 1.25 }, h1: { z: 1.9, b: 1, sb: 0.9, sa: 0.5, lh: 1.18, nt: 1 }, h2: { z: 1.45, b: 1, sb: 0.8, sa: 0.4, lh: 1.22, nt: 1 }, h3: { z: 1.18, b: 1, sb: 0.6, sa: 0.3, lh: 1.28, nt: 1 }, quote: { z: 1.05, i: 1, sa: 0.7, pad: 16, bar: 1 }, li: { z: 1, sa: 0.25, pad: 16, mark: 1 }, ol: { z: 1, sa: 0.25, pad: 19, mark: 1 }, todo: { z: 1, sa: 0.3, pad: 19, mark: 1 }, code: { z: 0.88, f: 'mono', sa: 0.6, pad: 8, box: 1, lh: 1.35 }, cap: { z: 0.82, dim: 1, al: 'center', sa: 0.8 }, hr: { z: 1, sa: 0.8 }, br: { z: 1 }, tbl: { z: 0.95, sa: 0.8 }, img: { z: 1, sa: 0.6 }, bib: { z: 0.92, sa: 0.4 } };
  const mixc = (a, b, k) => { const f = (s, i) => parseInt(s.slice(i, i + 2), 16), h = (v) => Math.round(v).toString(16).padStart(2, '0'); return '#' + [1, 3, 5].map((i) => h(f(a, i) + (f(b, i) - f(a, i)) * k)).join(''); };
  const css = (s) => `${s.i ? 'italic ' : ''}${s.b ? 700 : s.f === 'display' ? 500 : 400} ${s.z}px ${FAM[s.f]}${REST}`;
  const G = document.createElement('canvas').getContext('2d'), wc = new Map(); let last = '';
  function width(st, t) { const f = st.css; let m = wc.get(f); if (!m) { if (wc.size > 200) wc.clear(); wc.set(f, (m = new Map())); } let w = m.get(t); if (w === undefined) { if (last !== f) { G.font = f; last = f; } w = G.measureText(t).width; if (m.size > 6000) m.clear(); m.set(t, w); } return w; }
  /** the finished style of a run inside a paragraph kind; th = theme with optional overrides (c, z) of the object */
  function styleOf(kind, r, th) {
    const k = KIND[kind] || KIND.p, st = { f: r.f || k.f || th.font, b: r.b || k.b ? 1 : 0, i: (r.i ? 1 : 0) ^ (k.i ? 1 : 0), z: r.z || (th.z || th.size) * k.z, c: r.c || (r.a || r.q ? th.accent : k.dim ? mixc(th.ink, th.bg, 0.38) : th.ink) };
    if (r.v) { st.z *= 0.66; st.dy = r.v === 'sup' ? -0.42 : 0.18; } if (r.u || r.a) st.u = 1; if (r.s) st.s = 1; if (r.hl) st.hl = r.hl; if (r.a) st.a = r.a; st.css = css(st); return st;
  }
  const CJK = /[\u1100-\u11ff\u2e80-\u9fff\ua960-\ua97f\uac00-\ud7ff\uf900-\ufaff\uff00-\uffef]/, RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/, STRONG = /[A-Za-z\u00c0-\u058f\u0900-\u1fff\u3040-\u9fff\uac00-\ud7a3]/;
  const isRtl = (t) => { for (const c of t) { if (RTL.test(c)) return true; if (STRONG.test(c)) return false; } return false; };
  /** pieces that may stand on different lines; ci is the place in the paragraph's text */
  function pieces(p, th, X) {
    const out = []; let ci = 0;
    for (const r of p.r || []) {
      const st = styleOf(p.k, r, th); let t = r.t || '';
      for (const m of t.matchAll(/\n|[^\S\n]+|[^\s]+/g)) { const s = m[0], at = ci + m.index; if (s === '\n') out.push({ nl: 1, t: '', ci: at, st, w: 0 }); else if (/^\s/.test(s)) out.push({ sp: 1, t: s.replace(/\t/g, '    '), ci: at, st, w: width(st, s.replace(/\t/g, '    ')) }); else if (CJK.test(s)) { let o = 0; for (const c of s) { out.push({ t: c, ci: at + o, st, w: width(st, c), cj: 1 }); o += c.length; } } else out.push({ t: s, ci: at, st, w: width(st, s) }); }
      ci += t.length;
      if (r.n) { const n = X.note(r); const s2 = styleOf(p.k, { t: '', v: 'sup', c: th.accent }, th); out.push({ t: String(n.no), ci, st: s2, w: width(s2, String(n.no)), stick: 1, gen: 1, note: n }); }
      if (r.q) { const s2 = styleOf(p.k, { q: r.q }, th), s = `[${X.cite(r.q)}]`; out.push({ t: s, ci, st: s2, w: width(s2, s), stick: 1, gen: 1 }); }
    }
    // two runs without a space between them are one word: "seen[1]." or a bold half of a word is never torn apart
    for (let i = 1; i < out.length; i++) { const a = out[i - 1], b = out[i]; if (!b.sp && !b.nl && !b.stick && !a.sp && !a.nl && !a.cj && !b.cj) b.stick = 1; } return out;
  }
  /** the lines of paragraph [p] from character [from] on, for a column [W] points wide */
  function lines(p, from, W, th, X) {
    const k = KIND[p.k] || KIND.p, ps = pieces(p, th, X).filter((x) => (x.gen && from ? x.ci > from : x.ci >= from)), base = styleOf(p.k, {}, th), LH = p.lh || k.lh || 1.45, out = []; let cur = [], w = 0;
    const text = (p.r || []).map((r) => r.t || '').join(''), rtl = isRtl(text);
    const flush = (hard) => { while (cur.length && cur[cur.length - 1].sp) cur.pop(); const z = Math.max(base.z * (cur.length ? 0 : 1), ...cur.map((x) => (x.st.dy ? x.st.z * 1.2 : x.st.z))) || base.z; const end = cur.length ? cur[cur.length - 1].ci + (cur[cur.length - 1].gen ? 0 : cur[cur.length - 1].t.length) : 0; out.push({ p: cur, w: cur.reduce((a, x) => a + x.w, 0), z, h: z * LH, hard, rtl, from: cur.length ? cur[0].ci : from, end }); cur = []; w = 0; };
    for (let i = 0; i < ps.length; i++) {
      const x = ps[i]; if (x.nl) { flush(true); out[out.length - 1].end = Math.max(out[out.length - 1].end, x.ci + 1); continue; } if (x.sp && !cur.length && (out.length || from)) continue;
      let need = x.w; if (!x.sp) for (let j = i + 1; j < ps.length && ps[j].stick; j++) need += ps[j].w;
      if (w + (x.stick ? x.w : need) > W + 0.01 && !x.sp && cur.some((c) => !c.sp)) flush(false);
      if (x.w > W && !x.sp) { let s = '', o = 0; for (const c of x.t) { if (s && width(x.st, s + c) > W - w) { cur.push({ t: s, ci: x.ci + o, st: x.st, w: width(x.st, s) }); o += s.length; s = ''; flush(false); } s += c; } if (s) { const q = { t: s, ci: x.ci + o, st: x.st, w: width(x.st, s) }; cur.push(q); w = cur.reduce((a, y) => a + y.w, 0); } continue; }
      cur.push(x); w += x.w;
    }
    flush(true); if (out.length) { const e = out[out.length - 1]; e.end = Math.max(e.end, text.length); } return out;
  }

  /** a table laid out in width W: { h, rows: [{ y, h }], runs, rects } */
  function table(t, W, th, X, size) {
    const n = t.rows[0].length, cw = t.cw && t.cw.length === n ? t.cw : Array(n).fill(1), sum = cw.reduce((a, b) => a + b, 0), xs = [0]; for (const c of cw) xs.push(xs[xs.length - 1] + W * c / sum);
    const out = { runs: [], rects: [], rows: [], h: 0, xs }, pad = Math.min(7, W / n / 8), line = mixc(th.ink, th.bg, 0.8), t2 = Object.assign({}, th, { z: size || (th.z || th.size) * 0.93 }); let y = 0;
    t.rows.forEach((row, ri) => {
      const hd = t.head && ri === 0, cells = row.map((c, ci) => { const p = { k: 'p', r: (c.r || []).map((r) => (hd ? Object.assign({ b: true }, r) : r)) }; return { c, ls: lines(p, 0, Math.max(8, xs[ci + 1] - xs[ci] - 2 * pad), t2, X) }; }), h = Math.max(...cells.map((c) => c.ls.reduce((a, l) => a + l.h, 0))) + 2 * pad;
      if (hd) out.rects.push({ x: 0, y, w: W, h, c: mixc(th.accent, th.bg, 0.86) });
      cells.forEach(({ c, ls }, ci) => { const x0 = xs[ci], w0 = xs[ci + 1] - x0; if (c.bg) out.rects.push({ x: x0, y, w: w0, h, c: c.bg }); let yy = y + pad; for (const l of ls) { place(l, x0 + pad, yy, w0 - 2 * pad, c.al || 'left', out.runs, -1); yy += l.h; } });
      out.rows.push({ y, h }); y += h; out.rects.push({ x: 0, y: y - 0.4, w: W, h: 0.8, c: line });
    });
    out.rects.push({ x: 0, y: 0, w: W, h: 0.8, c: line }); for (let i = 0; i <= n; i++) out.rects.push({ x: Math.min(xs[i], W - 0.8), y: 0, w: 0.8, h: y, c: line }); out.h = y; return out;
  }
  /** puts one line at x, y into [out] as runs { x, y (baseline), t, w, st, ci, pi } ; neighbours of one style are joined */
  function place(l, x, y, W, al, out, pi) {
    al = al || (l.rtl ? 'right' : 'left'); const just = al === 'justify' && !l.hard, gaps = just ? l.p.filter((q) => q.sp).length : 0, add = gaps ? (W - l.w) / gaps : 0, base = y + l.h / 2 + l.z * 0.35; let cx = al === 'center' ? x + (W - l.w) / 2 : al === 'right' || (al === 'justify' && l.rtl && !just) ? x + W - l.w : x, cur = null;
    const seq = []; for (const q of l.p) { if (cur && cur.st === q.st && !(just && (q.sp || cur.sp)) && !q.note) { cur.t += q.t; cur.w += q.w; } else { cur = { t: q.t, w: q.w + (q.sp ? add : 0), st: q.st, ci: q.ci, sp: q.sp, note: q.note }; seq.push(cur); } }
    const order = l.rtl ? seq.slice().reverse() : seq; for (const q of order) { out.push({ x: cx, y: base + (q.st.dy || 0) * l.z, t: q.t, w: q.w, st: q.st, ci: q.ci, pi, rtl: l.rtl, h: l.h, top: y }); cx += q.w; }
  }
  const ordinals = (ps) => { const n = [], c = []; ps.forEach((p, i) => { const d = Math.min(8, p.ind || 0); if (p.k === 'ol') { c.length = d + 1; c[d] = (c[d] || 0) + 1; n[i] = c[d]; } else if (p.k !== 'li' || !d) c.length = p.k === 'li' ? Math.min(c.length, d + 1) : 0; }); return n; };

  /** fills one frame from cursor cur = { pi, ci, row } -> { runs, rects, imgs, end: cursor | null, h, notes } */
  function fill(ps, cur, W, H, th, X, o = {}) {
    const cols = o.cols || 1, gap = o.gap || 18, cw = (W - gap * (cols - 1)) / cols, out = { runs: [], rects: [], imgs: [], end: null, h: 0, start: Object.assign({}, cur) }, ord = X.ord || (X.ord = ordinals(ps)), note = Object.assign({}, th, { z: (th.z || th.size) * 0.76 }); let { pi, ci, row = 0 } = cur;
    for (let col = 0; col < cols && pi < ps.length; col++) {
      const x0 = col * (cw + gap); let end0 = 0, y = 0, notes = [], nh = 0, full = false; const free = () => H - nh;
      while (pi < ps.length && !full) {
        const p = ps[pi], k = KIND[p.k] || KIND.p, z = (th.z || th.size), pad = (k.pad || 0) * z / 11.5 + (p.ind || 0) * 15 * z / 11.5, sb = y > 0 && !ci ? (p.sb !== undefined ? p.sb : (k.sb || 0) * z) : 0, sa = p.sa !== undefined ? p.sa : (k.sa || 0) * z;
        if (p.k === 'br') { pi++; ci = 0; if (y > 0 || col > 0) full = true; continue; }
        if (p.k === 'hr') { if (y + 14 > free() && y > 0) { full = true; break; } out.rects.push({ x: x0, y: y + 7, w: cw, h: 0.8, c: mixc(th.ink, th.bg, 0.7) }); y += 14 + sa; pi++; continue; }
        if (p.k === 'img') { let iw = cw * (p.w || 1), ih = iw / (p.ar || 1.5); if (ih > H) { ih = H; iw = ih * (p.ar || 1.5); } if (y + sb + ih > free() + 0.5 && y > 0) { full = true; break; } y += sb; out.imgs.push({ a: p.a, alt: p.alt, x: x0 + (cw - iw) / 2, y, w: iw, h: ih, pi }); y += ih; end0 = y; y += sa; pi++; continue; }
        if (p.k === 'tbl') { const t = table(p, cw, th, X), from = row ? t.rows[row].y : 0, hh = p.head && row ? t.rows[0].h : 0; let r = row; while (r < t.rows.length && y + sb + hh + t.rows[r].y + t.rows[r].h - from <= free() + 0.5) r++; if (p.head && !row && r === 1 && t.rows.length > 1 && y > 0) r = 0; if (r === row && y > 0) { full = true; break; } if (r === row) r++; const to = t.rows[r - 1].y + t.rows[r - 1].h; y += sb; if (hh) { for (const q of t.rects) if (q.y < hh - 1) out.rects.push(Object.assign({}, q, { x: q.x + x0, y: q.y + y, h: Math.min(q.h, hh) })); for (const q of t.runs) if (q.y < hh) out.runs.push(Object.assign({}, q, { x: q.x + x0, y: q.y + y, top: q.top + y, pi })); y += hh; } for (const q of t.rects) if (q.y >= from - 1 && q.y < to + 0.5) out.rects.push(Object.assign({}, q, { x: q.x + x0, y: q.y - from + y, h: Math.min(q.h, to - q.y + 0.8) })); else if (q.y < from && q.y + q.h > from) out.rects.push(Object.assign({}, q, { x: q.x + x0, y, h: Math.min(q.y + q.h, to) - from })); for (const q of t.runs) if (q.y > from && q.y < to) out.runs.push(Object.assign(q, { x: q.x + x0, y: q.y - from + y, top: q.top - from + y, pi })); y += to - from; if (r < t.rows.length) { row = r; full = true; } else { row = 0; pi++; end0 = y; y += sa; } continue; }
        const par = p.k === 'bib' ? null : p, set = par ? lines(par, ci, cw - pad, th, X) : X.sources.flatMap((s, i) => lines({ k: 'bib', r: [{ t: `[${i + 1}] ` + (s.t || '') + (s.a ? ' ' : '') }, ...(s.a ? [{ t: s.a, a: s.a }] : [])] }, 0, cw - pad, th, X)); y += sb; const top = y; let i = p.k === 'bib' ? ci : 0, first = !ci, laid = 0;
        for (; i < set.length; i++) {
          const l = set[i], ns = l.p.filter((q) => q.note).map((q) => q.note).filter((n) => !notes.includes(n)); let extra = 0; for (const n of ns) { n.ls = n.ls || lines({ k: 'p', r: [{ t: n.no + '  ', b: true }, { t: n.t }] }, 0, cw, note, X); extra += n.ls.reduce((a, q) => a + q.h, 0) + (notes.length || extra ? 0 : 7); }
          const orphan = k.nt && i === set.length - 1 && pi + 1 < ps.length ? z * 2.4 : 0;   // a heading does not stay alone at the bottom
          if (y + l.h + extra + orphan > free() + 0.5 && (y > 0 || laid) && (out.runs.length || laid || y > 0)) { full = true; break; }
          nh += extra; notes.push(...ns); const rtlPad = l.rtl ? 0 : pad; place(l, x0 + rtlPad, y, cw - pad, p.al || k.al, out.runs, pi);
          if (first && k.mark) { const mk = p.k === 'ol' ? ord[pi] + '.' : p.k === 'li' ? ['•', '◦', '▪'][(p.ind || 0) % 3] : '', st = styleOf('p', { c: p.k === 'ol' ? undefined : th.accent, z: (p.r[0] && p.r[0].z) || undefined }, th), mw = width(st, mk || ' '), mx = l.rtl ? x0 + cw - pad + 5 : x0 + pad - mw - 5; if (mk) out.runs.push({ x: mx, y: y + l.h / 2 + l.z * 0.35, t: mk, w: mw, st, ci: -1, pi, mark: 1, h: l.h, top: y }); else { const s = z * 0.82; out.rects.push({ x: l.rtl ? x0 + cw - s : x0 + pad - s - 6, y: y + (l.h - s) / 2, w: s, h: s, c: p.done ? th.accent : mixc(th.ink, th.bg, 0.55), box: !p.done, tick: !!p.done, pi }); } }
          first = false; laid++; y += l.h; ci = l.end;
        }
        if (k.bar) out.rects.push({ x: x0 + pad - 12 * z / 11.5, y: top + 1, w: 2.4, h: y - top - 2, c: th.accent, under: 1 }); if (k.box) out.rects.push({ x: x0, y: top - 4, w: cw, h: y - top + 8, c: mixc(th.ink, th.bg, 0.93), rad: 4, under: 1 });
        if (full) { end0 = y; if (p.k === 'bib') ci = i; if (!laid && !out.runs.some((r) => r.pi === pi)) ci = cur.pi === pi ? cur.ci : 0; } else { pi++; ci = 0; end0 = y; y += sa; }
      }
      if (notes.length) { let ny = H - nh + 4; out.rects.push({ x: x0, y: ny - 2, w: Math.min(80, cw / 3), h: 0.6, c: mixc(th.ink, th.bg, 0.5) }); ny += 3; for (const n of notes) for (const l of n.ls) { place(l, x0, ny, cw, 'left', out.runs, -2); ny += l.h; } y = end0 = H; }
      out.h = Math.max(out.h, Math.min(end0 || y, H + 400)); if (pi >= ps.length) break;
    }
    if (pi < ps.length) out.end = { pi, ci, row }; return out;
  }

  // ---- a whole document ---------------------------------------------------------------------------------------------------------------------------
  const themeOf = (doc, o) => { const t = Object.assign({}, doc.theme), s = (o && o.st) || {}; if (s.c) t.ink = s.c.slice(0, 7); if (s.z) t.z = s.z; if (s.fill && s.fill.length === 7) t.bg = s.fill; return t; };
  const ctxOf = (doc) => { const src = doc.sources || [], notes = new Map(); let n = 0; return { sources: src, cite: (q) => { const i = src.findIndex((s) => s.id === q); return i < 0 ? '?' : i + 1; }, note: (r) => { if (!notes.has(r)) notes.set(r, { no: ++n, t: r.n }); return notes.get(r); } }; };
  const inner = (o) => { const pad = (o.st && o.st.pad) || 0; return [Math.max(4, o.w - 2 * pad), Math.max(4, o.h - 2 * pad), pad]; };
  /** the text of one frame with its own paragraphs */
  function frame(doc, o, tall) { const [w, h] = inner(o); return fill(o.paras || [], { pi: 0, ci: 0 }, w, tall ? 1e6 : h, themeOf(doc, o), ctxOf(doc), o); }
  /** stories run through their frames: { frames: Map(object id -> layout), over: { story: cursor } } */
  function flows(doc) {
    const by = new Map(), out = { frames: new Map(), over: {}, first: {} }; for (const p of doc.pages) for (const o of p.objs) if (o.type === 'text' && o.flow) (by.get(o.flow) || by.set(o.flow, []).get(o.flow)).push(o);
    for (const [s, fr] of by) { const ps = doc.stories[s] || [], X = ctxOf(doc); let cur = { pi: 0, ci: 0 }; for (const o of fr) { if (!cur) { out.frames.set(o.id, { runs: [], rects: [], imgs: [], end: null, h: 0, empty: true }); continue; } const [w, h] = inner(o), l = fill(ps, cur, w, h, themeOf(doc, o), X, o); out.frames.set(o.id, l); cur = l.end; } out.over[s] = cur; }
    return out;
  }
  /** loads the font files the document uses, before anything is measured */
  /** the faces a document uses, as 'family,bold,italic' */
  function needs(doc) {
    const need = new Set(), base = doc.theme.font, add = (f, b, i) => need.add([f || base, b ? 1 : 0, i ? 1 : 0].join()); add(); add(base, 1);
    const par = (ps) => { for (const p of ps || []) { const k = KIND[p.k] || {}; if (k.f || k.b || k.i) add(k.f, k.b, k.i); for (const r of p.r || []) add(r.f || k.f, r.b || k.b, (r.i ? 1 : 0) ^ (k.i ? 1 : 0)); for (const row of p.rows || []) for (const c of row) for (const r of c.r || []) { add(r.f, r.b, r.i); add(r.f, 1, r.i); } } };
    for (const s in doc.stories) par(doc.stories[s]); for (const p of doc.pages) for (const o of p.objs) { par(o.paras); if (o.rows) par([o]); } return [...need];
  }
  async function fonts(doc) {
    const before = faces.size; await Promise.all(needs(doc).map((x) => { const [f, b, i] = x.split(','); return f === 'display' ? face(f) : face(f, +b, +i); })); if (faces.size !== before) { wc.clear(); last = ''; }
  }
  const textOf = (ps) => (ps || []).map((p) => (p.k === 'tbl' ? p.rows.map((r) => r.map((c) => (c.r || []).map((x) => x.t || '').join('')).join('\t')).join('\n') : (p.r || []).map((r) => r.t || '').join(''))).join('\n');
  P.text = { KIND, FAM, fonts, needs, faceFile, styleOf, css, width, lines, fill, frame, flows, table, themeOf, ctxOf, inner, textOf, mixc, isRtl, place };
})();
