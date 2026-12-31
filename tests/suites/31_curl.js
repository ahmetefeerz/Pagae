/* 3.0: a real leaf turns (web/js/leaf.js, simulated paper from tools/leaf). It keeps its length, it starts and lands exactly as a
 * resting page, it shades the pages beside and below it, it moves the same at 60, 90 and 120 Hz, it follows the finger, and fewer
 * pixels are used only while something moves. */
const { test, assert } = require('../run');

test('page turn: the leaf keeps the length of the sheet and never dips through the book', async ({ boot }) => {
  const { ctx, p } = await boot({});
  const r = await p.evaluate(() => { const { shape, NU, NV, K } = Lumen.Leaf, c = new Float32Array(NU * NV * 3); let lo = 9, hi = 0, low = 0;
    const b = (t, n) => { const m = n - 3, x = Math.min(1, t) * m, i = Math.min(Math.floor(x), m - 1), f = x - i; return [i, [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6]]; };
    for (const v of [0.05, 0.12, 0.5, 0.7, 0.95]) for (let k = 0; k <= 40; k++) { shape(c, k / 40, v);
      for (const y of [0, 0.5, 1]) { const [j, bv] = b(y, NV); let len = 0, last = null;
        for (let s = 0; s <= 60; s++) { const [i, bu] = b(s / 60, NU); let x = 0, z = 0; for (let q = 0; q < 4; q++) for (let w = 0; w < 4; w++) { const o = ((i + q) * NV + j + w) * 3; x += bu[q] * bv[w] * c[o]; z += bu[q] * bv[w] * c[o + 2]; } if (last) len += Math.hypot(x - last[0], z - last[1]); last = [x, z]; low = Math.min(low, z); }
        lo = Math.min(lo, len); hi = Math.max(hi, len); } }
    return { lo, hi, low }; });
  assert(r.lo > 0.94 && r.hi < 1.05 && r.low > -0.04, JSON.stringify(r)); await ctx.close();
});

test('page turn: the leaf starts and lands without a jump, at every quality and in both directions; it shades the other page', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'book' }); await p.setViewportSize({ width: 600, height: 340 }); await open('pages40.pdf'); await p.waitForTimeout(2500);
  for (const q of ['lite', 'low', 'normal', 'high', 'ultra']) for (const fwd of q === 'high' ? [true, false] : [true]) {
    const a = await p.evaluate(([q, fwd]) => { const r = Lumen.app.reader, c = r.curl, e = r.engine, gl = e.gl; r.setQuality(q); r.goTo(12); const rq = r.requestFrame; r.requestFrame = () => {}; r.animMul = 1; r.texFor = () => e.blank;   // blank paper: only shape and light
      const grab = () => { r.frame(); const px = new Uint8Array(e.vw * e.vh * 4); gl.readPixels(0, 0, e.vw, e.vh, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
      const mean = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length * 4 / 3; };
      const rest = grab(); r.turn(fwd); const start = mean(rest, grab()); c.p = 0.4; const mid = grab(); c.p = 0.9999; const last = grab(), f = r.slot.forward; c.cancel(); r.slot = null; r.cur += f ? 2 : -2; const land = mean(last, grab()); r.cur -= f ? 2 : -2;
      const lay = r.layout(), y = e.vh - Math.round(e.vh * 0.5), at = (k) => (y * e.vw + Math.round(e.camera.project(k, lay.y + lay.ph * 0.5)[0])) * 4, k = at(lay.rects[fwd ? 1 : 0][0] + lay.pw * (fwd ? 0.93 : 0.07));
      r.requestFrame = rq; delete r.texFor; return { q: e.effective, start, land, shade: mid[k] / rest[k], moved: mean(mid, rest) }; }, [q, fwd]);
    assert(a.q === q, 'quality ' + q + ' runs: ' + a.q); assert(a.start < 0.5 && a.land < 0.5, q + ': no jump ' + JSON.stringify(a)); assert(a.moved > 3, q + ': the leaf is really drawn'); assert(a.shade < 0.93, q + ': the page below is in shadow ' + JSON.stringify(a));
  }
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('page turn: the same motion at 60, 90 and 120 Hz, the leaf is under the finger, and a short pull lets it fall back', async ({ boot }) => {
  const { ctx, p } = await boot({});
  const r = await p.evaluate(() => { const at = [60, 90, 120].map((hz) => { const c = new Lumen.LeafController('high'); c.autoTurn(true, 0.7, true); const out = []; for (let i = 1; i <= Math.round(hz * 0.6); i++) { c.update(1 / hz); if (i % (hz / 30) === 0) out.push(c.p); } return out; });
    let d = 0; for (let i = 0; i < at[0].length; i++) d = Math.max(d, Math.abs(at[0][i] - at[2][i]), Math.abs(at[0][i] - at[1][i]));
    const c = new Lumen.LeafController('high'), off = []; c.beginDrag(true, 0.8, 0.7, true); let t = 0; for (const x of [0.99, 0.7, 0.4, 0.1, -0.3, -0.6]) { for (let i = 0; i < 40; i++) { t += 1 / 120; c.dragTo([x * 0.7, 0.8], t); c.update(1 / 120); } off.push(Math.abs(Lumen.Leaf.edgeAt(Lumen.Leaf.shape(new Float32Array(c.c.length), c.p, c.v), c.v)[0] - x)); }
    const far = c.finishDrag(); c.cancel(); c.beginDrag(true, 0.8, 0.7, true); t = 0; for (let i = 0; i < 40; i++) { t += 1 / 120; c.dragTo([(0.98 - 0.15 * Math.min(1, i / 20)) * 0.7, 0.8], t); c.update(1 / 120); } const short = c.finishDrag(); let ev = null, n = 0; while (!ev && n++ < 200) ev = c.update(1 / 120);
    return { d, off: Math.max(...off), far, short, ev, p: c.p }; });
  assert(r.d < 0.02, 'largest difference between the refresh rates: ' + r.d); assert(r.off < 0.03, 'the edge is under the finger: ' + JSON.stringify(r)); assert(r.far === 'complete' && r.short === 'snap' && r.ev === 'snapped' && r.p === 0, JSON.stringify(r)); await ctx.close();
});

test('page turn: the picture has the same size at rest and in motion, and is never empty after a new size', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'book' }); await open('pages40.pdf'); await p.waitForTimeout(1500);
  const r = await p.evaluate(async () => {
    const r = Lumen.app.reader, g = Lumen.gfx, st = g.state, e = r.engine, wait = (ms) => new Promise((res) => setTimeout(res, ms)); r.setQuality('normal'); const full = e.vw, seen = new Set();
    let sizes = 0; const oR = e.resize; e.resize = function (...a) { const n = oR.apply(this, a); if (n) sizes++; return n; };
    r.goTo(5); await wait(300); r.turn(true); r.setQuality('high'); const asked = st.pend, during = st.preset; for (let i = 0; i < 12; i++) { if (r.curl.active) seen.add(e.vw + ':' + st.preset); await wait(30); }
    for (let i = 0; i < 40 && (st.pend || r.curl.active); i++) await wait(100); const after = st.preset; r.setQuality('normal'); sizes = 0; r.resize(); r.resize(); const same = sizes;
    // a new size and the picture in it come in one piece
    const px = () => { const gl = e.gl, b = new Uint8Array(4); gl.readPixels(e.vw >> 1, e.vh >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); return b[0] + b[1] + b[2]; };
    r.canvas.style.width = '80%'; r.resize(); const lit = px(), now = e.vw; r.canvas.style.width = ''; r.resize(); return { full, now, lit, asked, during, after, same, seen: [...seen] };
  });
  assert(r.asked === 'high' && r.during === 'normal' && r.after === 'high', 'a level chosen during a turn waits until the page has landed ' + JSON.stringify(r));
  assert(r.seen.every((s) => s === r.full + ':normal'), 'nothing changes while the page is in the air ' + JSON.stringify(r));
  assert(r.same === 0 && r.now < r.full && r.lit > 60, 'an unchanged size is left alone; a new one is drawn at once ' + JSON.stringify(r));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('page turn: leaving out the covered middle of the table, the shadows and the cover board changes nothing one can see', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'book' }); await open('pages40.pdf'); await p.waitForTimeout(2000);
  const run = () => p.evaluate(() => {
    const r = Lumen.app.reader, c = r.curl, e = r.engine, gl = e.gl, out = []; r.setQuality('normal');
    const grab = () => { r.frame(); const px = new Uint8Array(e.vw * e.vh * 4); gl.readPixels(0, 0, e.vw, e.vh, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    const both = (name) => { let parts = 0; const q = e.quad.draw.bind(e.quad); e.quad.draw = () => { parts++; q(); }; const a = grab(), ring = parts; parts = 0;
      e._ring = function (p, x, y, w, h, z, proj) { return this._quad(p, x, y, w, h, z, proj); }; const b = grab(), whole = parts; delete e._ring; delete e.quad.draw;
      let max = 0, n = 0, bb = [1e9, 1e9, -1, -1]; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > max) max = d; if (d > 3) { n++; const x = (i >> 2) % e.vw, y = e.vh - 1 - Math.floor((i >> 2) / e.vw); bb = [Math.min(bb[0], x), Math.min(bb[1], y), Math.max(bb[2], x), Math.max(bb[3], y)]; } } out.push({ name, max, n, ring, whole, bb, vw: e.vw, vh: e.vh, rects: r.layout().rects }); };
    r.goTo(4); both('rest'); r.turn(true); c.p = 0.3; both('turning'); c.cancel(); r.slot = null;
    r.zoom = r.zoomT = 1.7; r.pan = [0.12, -0.08]; r.panT = r.pan.slice(); both('zoomed'); r.zoom = r.zoomT = 0.8; r.pan = [0, 0]; r.panT = [0, 0]; both('small'); r.zoom = r.zoomT = 1; r.goTo(0); both('first'); return out;
  });
  const res = [...await run()]; await p.setViewportSize({ width: 900, height: 480 }); await p.waitForTimeout(1200); res.push(...await run());
  for (const x of res) { assert(x.ring > x.whole, x.name + ': the middle really is left out'); assert(x.n / (x.vw * x.vh) < (process.env.PAGAE_GPU ? 2e-4 : 2e-3), JSON.stringify(x))   /* the software renderer of the tests rounds a thin strip differently; on a phone GPU the largest difference is 1/255 */; }
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

// 3.0: the engine began to apply four-part uniforms, which switched the cover's shine on for the first time; a pale cover washed out
test('closed book: the shine never washes a cover out, pale or dark, and the material choice still shows', async ({ boot }) => {
  for (const file of ['biology.pdf', 'Kuantum Fiziğine Giriş.pdf']) {
    const { ctx, p, errors, open } = await boot({ mode: 'book' }); await open(file);
    const r = await p.evaluate(async () => {
      const r = Lumen.app.reader, wait = (ms) => new Promise((x) => setTimeout(x, ms)); for (let i = 0; i < 200 && !r.cvArt; i++) await wait(50);
      for (let i = 0; i < 100 && r.cv; i++) await wait(50); await wait(300);   // the book opens by itself first
      r.goTo(0); r.closeCover('front'); for (let i = 0; i < 100 && !(r.cv && r.cv.t === 0); i++) await wait(50); await wait(1500);   // the camera slides over to the cover
      const gl = r.engine.gl, W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, grab = (o) => { Lumen.bookcover.set(o); r.frame(); const b = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
      const x0 = Math.round(W * 0.3), x1 = Math.round(W * 0.7), y0 = Math.round(H * 0.35), y1 = Math.round(H * 0.68), diff = (a, b) => { let s = 0, n = 0; for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const i = (y * W + x) * 4; s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); n += 3; } return s / n; };
      const plain = grab({ material: 'leather', reflectK: 0 }), leather = grab({ reflectK: 1 }), gloss = grab({ material: 'gloss', reflectK: 1 }); Lumen.bookcover.set({ material: 'leather', reflectK: 1 });
      let sum = 0; for (let i = 0; i < plain.length; i += 401) sum += plain[i]; return { t: r.cv && r.cv.t, leather: diff(plain, leather), gloss: diff(plain, gloss), sum };
    });
    assert(r.t === 0 && r.sum > 0 && r.leather > 0 && r.leather < 10 && r.gloss > r.leather && r.gloss < 40, file + ' ' + JSON.stringify(r)); assert(!errors.length, errors.join(' | ')); await ctx.close();
  }
});
