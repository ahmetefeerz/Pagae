/* Small helpers the sample documents share. Runs inside the page, next to Lumen.pgd. K(lang) gives one set per language. */
window.SAMPLES = {}; window.KIT = (lang) => {
  const P = Lumen.pgd, L = (tr, en) => (lang === 'tr' ? tr : en), K = { P, L, lang };
  /** a paragraph; r may be a text, a run or a list of both */
  K.runs = (r) => { const a = [].concat(r).map((x) => (typeof x === 'string' ? { t: x } : x)); a.forEach((x, i) => { if (x.q && i && a[i - 1].t) a[i - 1] = Object.assign({}, a[i - 1], { t: a[i - 1].t.trimEnd() }); }); return a; };   // a source number stays with its word
  K.p = (k, r, o) => Object.assign({ k, r: K.runs(r) }, o);
  /** soft edges for a picture that brings its own dark ground */
  K.veil = (y, h, c, up) => ({ type: 'shape', shape: 'rect', x: 0, y, w: 420, h, st: up ? { fill: c + '00', fill2: c, ang: 90 } : { fill: c, fill2: c + '00', ang: 90 } });
  K.b = (t, o) => Object.assign({ t, b: true }, o); K.i = (t, o) => Object.assign({ t, i: true }, o); K.note = (n) => ({ t: '', n }); K.src = (q) => ({ t: '', q });
  /** a heading in the display face */
  K.head = (t, z, o = {}, po) => K.p('h1', [Object.assign({ t, f: 'display', z }, o)], Object.assign({ sb: 0, sa: 6, lh: 1.12 }, po));
  K.text = (x, y, w, h, paras, st, more) => Object.assign({ type: 'text', x, y, w, h, paras: [].concat(paras), st }, more);
  K.shape = (x, y, w, h, st, more) => Object.assign({ type: 'shape', shape: 'rect', x, y, w, h, st }, more);
  K.img = (a, x, y, w, h, alt, more) => Object.assign({ type: 'image', a, x, y, w, h, alt, fit: 'contain' }, more);
  let n = 0; K.tr = (to, kind, more) => Object.assign({ id: 'k' + n++, to, kind }, more);
  K.in = (to, delay = 0, more) => K.tr(to, 'fade', Object.assign({ delay, dur: 0.7, p: { dir: 'u', dist: 14 } }, more));
  /** a number that counts up: it stays hidden until it starts, because before that the finished number would show */
  K.count = (to, delay, dur, q) => [tr2(to, delay), K.tr(to, 'count', { delay, dur, p: q })]; const tr2 = (to, delay) => K.tr(to, 'fade', { delay, dur: 0.35 });
  K.make = (id, title, doc) => { const d = P.create(title, doc); d.id = id; d.author = 'Pagae'; d.lang = lang; d.created = d.modified = 1767225600000; return d; };
  K.set = (d, doc) => { const c = P.check(doc, d.assets); if (c.dropped || c.unknown.length) throw new Error(`references lost: ${c.dropped} ${c.unknown}`); d.doc = c.doc; return d; };
  K.add = async (d, name, more) => P.addAsset(d, await media(name), name, more);
  /** the first picture of a film, as its poster */
  K.poster = async (d, name, at = 0.05) => { const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(await media(name)); await new Promise((r, e) => { v.onloadeddata = r; v.onerror = () => e(new Error('no film ' + name)); }); v.currentTime = at; await new Promise((r) => (v.onseeked = r)); const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); const b = await new Promise((r) => c.toBlob(r, 'image/webp', 0.8)); return { poster: await P.addAsset(d, b, name + '.webp', { w: c.width, h: c.height }), dur: v.duration, w: c.width, h: c.height }; };
  // ---- what the five field documents (engineering, medicine, science, nature, sport) share -------------------------------------------------------
  /** a picture of a model as the app itself draws it, for devices that cannot show 3D */
  K.still = async (d, glb, view, w, h, more) => { const m = P.model.open(Object.assign({ view, clip: '' }, more), P.asset ? P.asset(d, glb) : d.assets[glb].blob); await m.ready; const c = document.createElement('canvas'); c.width = w; c.height = h; if (!m.draw(c.getContext('2d'), w, h, 0)) throw new Error('model not drawn'); m.close(); return P.addAsset(d, await new Promise((r) => c.toBlob(r, 'image/webp', 0.82)), 'still.webp', { w, h }); };
  K.ink = (id, x, y, w, h, lines, more) => Object.assign({ id, type: 'ink', x, y, w, h, lines: lines.map(([c, q, p]) => ({ c, w: q, p: p.map((v) => +v.toFixed(1)) })) }, more);
  K.oval = (id, x, y, r, c, more, st) => Object.assign({ id, type: 'shape', shape: 'oval', x: x - r, y: y - r, w: 2 * r, h: 2 * r, st: Object.assign({ fill: c }, st) }, more);
  /** an arrow from the point x, y; a: its direction in degrees, 0 = to the right, 90 = down */
  K.arrow = (id, x, y, len, a, c, more, wide = 12) => { const q = a * Math.PI / 180; return Object.assign({ id, type: 'shape', shape: 'arrow', x: x + Math.cos(q) * len / 2 - len / 2, y: y + Math.sin(q) * len / 2 - wide / 2, w: len, h: wide, rot: a || undefined, st: { fill: c } }, more); };
  /** a short label */
  K.lab = (x, y, w, t, o = {}, more) => K.text(x, y, w, o.h || 16, K.p('p', [{ t, z: o.z || 10, c: o.c, b: o.b, f: o.f }], { al: o.al, sa: 0, lh: 1.25 }), undefined, Object.assign({ va: o.va }, more));
  /** the look of one document: its headings, numbers, quiz page and last page */
  K.look = ({ ACC, DIM, SOFT, X = 44, CW = 332 }) => {
    const title = (n, t) => [K.text(X, 40, CW, 16, K.p('p', [{ t: n, f: 'display', b: true, z: 9.5, c: ACC }], { sa: 0 })), K.text(X, 56, CW, 34, K.head(t, 24), undefined, { id: 'h' })], hin = () => [K.tr('h', 'fade', { dur: 0.6, p: { dir: 'u', dist: 12 } })];
    const stat = (id, x, y, w, v, t, c) => [K.text(x, y, w, 40, K.p('p', [{ t: v, f: 'display', b: true, z: 25, c: c || ACC }], { sa: 0, lh: 1.15 }), undefined, { id }), K.text(x, y + 35, w, 32, K.p('p', [{ t, z: 10, c: DIM }], { sa: 0, lh: 1.3 }))];
    const btn = (id, x, y, w, t, act, on) => K.text(x, y, w, 32, K.p('p', [{ t, b: true, z: 11 }], { al: 'center', sa: 0 }), on ? { fill: ACC, c: '#ffffff', rad: 16, pad: 5 } : { fill: SOFT, rad: 16, pad: 5 }, { id, va: 'mid', act });
    const badge = (id, x, y, n, c) => K.text(x, y, 28, 28, K.p('p', [{ t: String(n), b: true, z: 12 }], { al: 'center', sa: 0, lh: 1.2 }), { fill: c || ACC, c: '#ffffff', rad: 14, pad: 5 }, { id, va: 'mid' });
    const quiz = (id, list) => ({ id, objs: [...title(L('KENDİNİ DENE', 'TEST YOURSELF'), L('Ne kadar hatırlıyorsun?', 'What do you remember?')), ...list.map(([q, opts, ok, why], k) => ({ id: 'q' + k, type: 'quiz', x: X, y: 98 + k * 148, w: CW, h: 136, q, opts, ok, why, st: { rad: 12, fill: SOFT } }))], tracks: [...hin(), ...list.map((_, k) => K.in('q' + k, 0.2 + k * 0.15))] });
    const end = (id, about, y = 330, h = 130) => ({ id, objs: [K.text(X, 48, CW, 34, K.head(L('Kaynaklar', 'Sources'), 24)), K.text(X, 94, CW, y - 104, K.p('bib', ''), { z: 10.5 }), K.text(X, y, CW, h, [K.p('h3', L('Bu belge hakkında', 'About this document'), { sb: 0 }), K.p('p', about, { sa: 0 })], { fill: SOFT, rad: 12, pad: 14 })] });
    const cells = (rows, right = 1) => rows.map((r) => r.map((t, k) => ({ r: K.runs(t), al: k >= right ? 'right' : undefined })));
    return { title, hin, stat, btn, badge, quiz, end, cells, X, CW };
  };
  return K;
};
