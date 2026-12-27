/* 2.1: graphics presets, honest "running now" line, adaptive scaling that keeps the user's choice, diagnostics, seamless cover hand-over. */
const { test, assert } = require('../run');
const PDF = 'Kuantum Fiziğine Giriş.pdf';
test('graphics: Ultra is selectable and is not reported as unavailable; presets differ; slow turns keep the choice', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'book' }); await open(PDF);
  await p.waitForFunction(() => !Lumen.app.reader.cv && !Lumen.app.reader.curl.busy, null, { timeout: 25000 });
  await p.evaluate(() => Lumen.qs.open()); assert(await p.isVisible('#qs-q [data-q="ultra"]'), 'quality is in the reading settings');
  await p.click('#qs-q [data-q="ultra"]');
  let s = await p.evaluate(() => ({ note: document.getElementById('q-note').textContent, qs: document.getElementById('qs-qnote').textContent, a: Lumen.gfx.active(), stored: JSON.parse(localStorage.getItem('lumen.quality')), on: document.querySelector('#qs-q .on').dataset.q }));
  assert(s.stored === 'ultra' && s.on === 'ultra' && s.a.profile === 'ultra', 'ultra applied ' + JSON.stringify(s.a));
  assert(!/Unavailable|kullanılamıyor/i.test(s.note + s.qs) && /Ultra/.test(s.qs), 'no false "unavailable": ' + s.qs);
  const sizes = {}; for (const q of ['low', 'normal', 'high', 'ultra']) sizes[q] = await p.evaluate((q) => { const r = Lumen.app.reader; r.setQuality(q); const a = Lumen.gfx.active(); return { px: a.width * a.height, prof: a.profile, refl: Lumen.gfx.feature('reflection') }; }, q);
  assert(sizes.low.px <= sizes.high.px && sizes.high.px < sizes.ultra.px && sizes.low.prof === 'low' && sizes.normal.prof === 'normal' && !sizes.low.refl && sizes.high.refl, 'each preset changes what is drawn ' + JSON.stringify(sizes));
  // twenty-odd slow frames during a turn: fewer pixels, same selection, reason listed
  const ad = await p.evaluate(() => { const r = Lumen.app.reader; r.setQuality('ultra'); const w0 = r.canvas.width; const cu = r.curl; Object.defineProperty(cu, 'active', { get: () => true, configurable: true }); for (let i = 0; i < 80; i++) { Lumen.gfx.state.lastD = 60; r._adapt(60, 0.06); } delete cu.active; const a = Lumen.gfx.active(); return { w0, w1: r.canvas.width, a, sel: Lumen.gfx.state.selected }; });
  assert(ad.w1 < ad.w0 && ad.sel === 'ultra' && ad.a.profile === 'ultra' && ad.a.fallbacks.some((f) => f.code === 'scale'), 'adaptive scaling first, choice kept ' + JSON.stringify(ad));
  // a 120 Hz screen: frames of 14 ms are late there although they would be fine at 60 Hz; what was learned is kept for the next book
  const hz = await p.evaluate(() => { localStorage.removeItem('lumen.gfxfit2'); const r = Lumen.app.reader, g = Lumen.gfx; r.setQuality('ultra'); g.state.native = { hz: 120 }; g.state.frames.length = 0; for (let i = 0; i < 100; i++) g.state.frames.push(i % 2 ? 8.3 : 4.1); const w0 = r.canvas.width, cu = r.curl; Object.defineProperty(cu, 'active', { get: () => true, configurable: true });
    for (let i = 0; i < 60; i++) { g.state.lastD = i % 3 ? 8.3 : 14; r._adapt(8, 0.004); } const w1 = r.canvas.width; for (let i = 0; i < 200; i++) { g.state.lastD = 8.3; r._adapt(8, 0.004); } const w2 = r.canvas.width; delete cu.active;
    r.setQuality('ultra'); const w3 = r.canvas.width, prof = g.active().profile; g.forget(); r.setQuality('ultra'); return { budget: g.budget(), w0, w1, w2, w3, w4: r.canvas.width, prof }; });
  assert(hz.budget >= 7.6 && hz.budget < 8.4 && hz.w1 < hz.w0 && hz.w2 === hz.w1 && hz.w3 === hz.w1 && hz.w4 === hz.w0 && hz.prof === 'ultra', 'judged at the screen\'s own rate, stops when smooth, remembered, reset by hand ' + JSON.stringify(hz));
  // 1.8: Auto starts at Balanced (Lite on a software renderer) and then follows the page turns it measures
  const auto = await p.evaluate(() => { localStorage.removeItem('lumen.gfxAuto3'); Lumen.app.reader.setQuality('auto'); const c = Lumen.gfx.caps(); return { want: !c.webgl2 || c.software ? 'lite' : 'normal', a: Lumen.gfx.active() }; });
  assert(auto.a.selected === 'auto' && auto.a.preset === auto.want, 'auto starts where it should ' + JSON.stringify(auto));
  await p.evaluate(() => { Lumen.qs.close(); Lumen.gfx.openDiag(); }); const dg = await p.textContent('#diag-body');
  assert(/Curl profile/.test(dg) && /GPU/.test(dg) && /MSAA/.test(dg) && /Render size/.test(dg), 'diagnostics list the renderer state');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('cover opening hands over to the reading frame without a visible jump', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'book' });
  await p.evaluate(() => { Lumen.Reader.prototype.__oc = Lumen.Reader.prototype.openCover; Lumen.Reader.prototype.openCover = function () { return false; }; }); await open(PDF);
  await p.waitForFunction(() => Lumen.app.reader.cv && Lumen.app.reader.cvArt, null, { timeout: 25000 });
  const diff = await p.evaluate(async () => {
    const r = Lumen.app.reader, gl = r.engine.gl, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const grab = () => { r.frame(); const b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
    const cmp = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n++; return n / (w * h); };
    const at = (t) => { r.cv = { side: 'front', t, target: t, sweep: 2 }; r._cvPose(); return grab(); };
    const closed = at(0), mid = at(0.6), near = at(0.995); r.cv = null; r.focusPos = r.focusTarget = r.focus; const open = grab();
    return { handover: cmp(near, open), moved: cmp(closed, mid), bend0: (at(0), r.engine.bend), bend1: (r.cv = null, r.frame(), r.engine.bend) };
  });
  assert(diff.handover < 0.004, 'last animation frame equals the reading frame (differing pixels: ' + (diff.handover * 100).toFixed(3) + '%)');
  assert(diff.moved > 0.05 && diff.bend0 === 0 && diff.bend1 > 0, 'pages lie flat when closed and curve as the book opens ' + JSON.stringify(diff));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('the lamp follows the phone: leaning moves the light on the page and desk; with the setting off nothing moves', async ({ boot }) => {
  const { ctx, p, open, errors } = await boot({ mode: 'book' }); await p.evaluate(() => localStorage.setItem('lumen.tips', '{"off":1}'));   // before the book opens: a tip that fades out over the page would change the pictures
  await open('Kuantum Fiziğine Giriş.pdf'); await p.waitForFunction(() => Lumen.app.reader && Lumen.app.reader.src && !Lumen.app.reader.cv, null, { timeout: 40000 });
  await p.evaluate(() => Lumen.app.reader.setQuality('high')); await p.waitForTimeout(1500);
  const clip = { x: 20, y: 240, width: 300, height: 200 };                 // paper only: no buttons, no tips
  const pose = async (x, y, on) => { await p.evaluate(([x, y, on]) => { const t = Lumen.bookcover.tilt; t.have = true; t.x = t.tx = x; t.y = t.ty = y; Lumen.bookcover.cfg.tilt = on; Lumen.app.reader.requestFrame(); }, [x, y, on]); await p.waitForTimeout(500); return (await p.screenshot({ clip })).toString('base64'); };
  assert(await p.evaluate(() => Lumen.gfxLamp.on()), 'the moving light is on in the High preset');
  await pose(0.2, 0.2, true); await p.waitForTimeout(2500);                 // let page pictures and tips settle first
  const rest = await pose(0, 0, true), right = await pose(0.9, 0.7, true), left = await pose(-0.9, -0.7, true), again = await pose(0, 0, true);
  assert(rest !== right && right !== left && rest !== left, 'leaning changes the light on the page'); assert(rest === again, 'the same lean gives the same picture');
  const offA = await pose(0.9, 0.7, false), offB = await pose(-0.9, -0.7, false); assert(offA === offB, 'switched off, the light does not move'); assert(offA !== right, 'and the lamp pool is gone');
  // light shafts have their own switch and strength in the graphics settings
  const withShafts = await pose(0.4, 0.3, true); await p.evaluate(() => Lumen.bookcover.set({ shafts: false })); const noShafts = await pose(0.4, 0.3, true);
  await p.evaluate(() => Lumen.bookcover.set({ shafts: true, shaftK: 1.5 })); const strong = await pose(0.4, 0.3, true);
  assert(withShafts !== noShafts && strong !== withShafts && strong !== noShafts, 'the switch removes the shafts and the slider changes their strength');
  assert(await p.evaluate(() => { Lumen.qs && 0; return document.getElementById('qs-shafts') && document.getElementById('qs-shaftk').max === '150'; }), 'the controls exist in the quick settings');
  await p.evaluate(() => Lumen.bookcover.set({ shafts: true, shaftK: 0.5 }));
  // in the app the lean comes from the phone's own accelerometer, sent by the shell; from then on browser events are ignored
  const fed = await p.evaluate(() => { const t = Lumen.bookcover.tilt; Lumen.bookcover.cfg.tilt = true; t.source = ''; Lumen.bookcover.feed(13, 55); const a = { src: t.source, tx: t.tx, ty: t.ty }; window.dispatchEvent(Object.assign(new Event('deviceorientation'), { gamma: -26, beta: 10 })); return Object.assign(a, { after: t.tx }); });
  assert(fed.src === 'app' && Math.abs(fed.tx - 0.5) < 1e-6 && Math.abs(fed.ty - 0.5) < 1e-6 && fed.after === fed.tx, 'the app feed sets the lamp and wins over browser events ' + JSON.stringify(fed));
  await p.evaluate(() => { Lumen.bookcover.cfg.tilt = true; Lumen.app.reader.setQuality('low'); }); await p.waitForTimeout(1200);
  assert(!(await p.evaluate(() => Lumen.gfxLamp.on())), 'the battery saver preset has no moving light');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
