/* 4.4: SPACE. The numbers of the black hole, the picture against the numbers, the camera, turning the phone, and the room itself. */
const { test, assert } = require('../run');
const H = { 'access-control-allow-origin': '*' }, near = (a, b, e, m) => assert(Math.abs(a - b) <= e, `${m}: ${a}, expected ${b}`);
const service = (wait, text) => async (r) => {
  const u = r.request().url(); if (u.endsWith('/v1/status')) return r.fulfill({ headers: H, json: { configured: true, roles: { a: 1, b: 1, c: 1, d: 1 } } }); if (u.endsWith('/v1/session')) return r.fulfill({ headers: H, json: { token: 't', expiresAtEpochSec: Date.now() / 1000 + 3600 } });
  await new Promise((z) => setTimeout(z, wait)); return r.fulfill({ headers: Object.assign({ 'content-type': 'text/event-stream' }, H), body: `event: meta\ndata: {"modelRole":"fast"}\n\nevent: delta\ndata: ${JSON.stringify({ text })}\n\nevent: done\ndata: {}\n\n` }).catch(() => {});
};
const begin = async (boot, o = {}) => { const x = await boot(Object.assign({ ai: service(o.wait || 0, o.text || 'Kısa yanıt.') }, o, { ls: Object.assign({ 'pagae.efai.ok': '1', 'lumen.aiok': '1', 'lumen.efaiSpaceSeen': '1' }, o.ls) })); x.p.setDefaultTimeout(9000); return x; };
const enter = async (p, space) => { await p.evaluate(() => Lumen.hub.setTab('efai')); await p.waitForFunction(() => document.getElementById('ef').classList.contains('has-bh')); if (space !== false) { await p.click('.ef-door-sp'); await p.waitForSelector('.sp-tools'); } };
const cam = (p, f) => p.evaluate(`(${f})(Lumen.efaiTab.sky.cam)`);

test('SPACE physics: known values of the Kerr metric, light bent by the right angle', async ({ boot }) => {
  const { ctx, p } = await begin(boot); const r = await p.evaluate(() => {
    const K = Lumen.kerr, bend = (b) => { const r = 1e5, s = Math.asin(b * Math.sqrt(1 - 2 / r) / r), t = K.trace(0, r, 0, [-Math.cos(s), 0, Math.sin(s)], { step: 0.02, max: 1e6 }); const p = Math.abs(Math.atan2(t.n[1], t.n[0])); return 2 * Math.PI - p; };
    return { isco: [0, 0.5, 0.9].map(K.isco), ph: [K.photon(0, 1), K.photon(0.9, 1), K.photon(0.9, -1)], hor: K.horizon(0.6), bend: bend(100) - Math.PI + 100 / 1e5, unit: K.unit(4.3e6).rs, front: K.shift(0.6, 8, 5), back: K.shift(0.6, 8, -5) };
  });
  near(r.isco[0], 6, 1e-6, 'ISCO, no spin'); near(r.isco[1], 4.2330, 1e-3, 'ISCO, 0.5'); near(r.isco[2], 2.3209, 1e-3, 'ISCO, 0.9'); near(r.ph[0], 3, 1e-6, 'circle of light'); near(r.ph[1], 1.5578, 1e-3, 'with the turn'); near(r.ph[2], 3.9103, 1e-3, 'against it'); near(r.hor, 1.8, 1e-9, 'horizon');
  near(r.bend, 4 / 100 + 15 * Math.PI / 4 / 1e4 + 128 / 3 / 1e6, 1e-5, 'angle of the bending'); near(r.unit / 1e6, 12.7, 0.05, 'Schwarzschild radius of 4.3 million suns'); assert(r.front > 1 && r.back < 0.7, 'the side that comes nearer is shifted to the blue'); await ctx.close();
});

test('SPACE picture: the drawn shadow has the edge that the equations give', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot, { ls: { 'lumen.efaiQuality': '"high"' } }); await enter(p, false);
  const out = await p.evaluate(() => {
    const L = Lumen, h = L.efaiTab.sky.bh, gl = h.gl, K = L.kerr, out = []; h.stop(); h.show.disk = 0;
    for (const [a, r, incl, fov] of [[0, 40, 8, 30], [0.6, 40, 8, 30], [0.95, 30, 4, 34], [0.6, 12, 40, 80], [0.95, 9, -60, 95]]) {
      h.spin = a; h.pose = Object.assign({}, L.EfaiSpace.POSE, { r, incl, fov }); h.draw(); const R = h.buf.raw, px = new Float32Array(R.w * R.h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, R.f); gl.readBuffer(gl.COLOR_ATTACHMENT1); gl.readPixels(0, 0, R.w, R.h, gl.RGBA, gl.FLOAT, px); gl.readBuffer(gl.COLOR_ATTACHMENT0);
      const m = L.EfaiSpace.basis(0, 0, 0), k = 2 * Math.tan(fov * Math.PI / 360) / Math.min(R.w, R.h), dot = (d, i) => d[0] * m[i] + d[1] * m[i + 1] + d[2] * m[i + 2], E = K.edge(a, r, Math.sin(incl * Math.PI / 180), 240).map((d) => [R.w / 2 + dot(d, 0) / dot(d, 6) / k, R.h / 2 + dot(d, 3) / dot(d, 6) / k]);
      const inside = (x, y) => { let c = false; for (let i = 0, j = E.length - 1; i < E.length; j = i++) if ((E[i][1] > y) !== (E[j][1] > y) && x < (E[j][0] - E[i][0]) * (y - E[i][1]) / (E[j][1] - E[i][1]) + E[i][0]) c = !c; return c; }; let want = 0, drawn = 0, wrong = 0, girth = 0; for (let i = 0; i < E.length; i++) { const q = E[(i + 1) % E.length]; girth += Math.hypot(q[0] - E[i][0], q[1] - E[i][1]); }
      for (let y = 0; y < R.h; y++) for (let x = 0; x < R.w; x++) { const s = px[(y * R.w + x) * 4 + 3] < 0.5, t = inside(x + 0.5, y + 0.5); want += t; drawn += s; wrong += s !== t; } out.push({ a, r, incl, want, drawn, off: wrong / girth });
    } return { out, err: gl.getError() };
  });
  assert(out.err === 0, 'no graphics error'); for (const o of out.out) { assert(o.want > 300, 'the shadow is on the picture ' + JSON.stringify(o)); assert(o.off < 1.2, 'the edge is off by more than a point of the ray picture ' + JSON.stringify(o)); near(o.drawn / o.want, 1, 0.05, 'size ' + JSON.stringify(o)); } assert(!errors.length, errors.join()); await ctx.close();
});

test('SPACE: opens over the same scene, three ways of looking, points and panels, the back button step by step', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot); await enter(p); const same = await p.evaluate(() => (window.__h = Lumen.efaiTab.sky.bh, true)); assert(same, 'scene');
  await p.click('[data-m=science]'); await p.waitForFunction(() => document.querySelectorAll('.sp-dot:not(.off)').length >= 4); await p.waitForTimeout(2600);
  const box = await p.evaluate(() => { const r = [...document.querySelectorAll('.sp-dot:not(.off):not(.mute) span')].map((s) => s.getBoundingClientRect()); let hit = 0; r.forEach((a, i) => r.slice(i + 1).forEach((b) => { if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) hit++; })); return { n: r.length, hit, out: r.filter((a) => a.left < 0 || a.right > innerWidth).length }; }); assert(box.n >= 3 && box.hit === 0 && box.out === 0, 'labels do not lie on each other ' + JSON.stringify(box));
  await p.click('.sp-dot[data-p=horizon] i'); await p.waitForFunction(() => /Olay Ufku/.test(document.querySelector('.sp-sheet h2, .sp-sheet header, .sp-sheet').textContent)); const back = () => p.evaluate(() => window.__lumenBack()), state = () => p.evaluate(() => [Lumen.efaiSpaceUi.on, !document.querySelector('.sp-sheet').classList.contains('hidden')].join());
  assert(await state() === 'true,true', 'open'); assert(await back() && await state() === 'true,true', 'first the list of the points'); assert(await back() && await state() === 'true,false', 'then no panel'); assert(await back() && await p.evaluate(() => !Lumen.efaiSpaceUi.on), 'then SPACE'); assert(await p.evaluate(() => Lumen.efaiTab.sky.bh === window.__h && !window.__h.lost), 'the scene was never loaded again'); assert(!errors.length, errors.join()); await ctx.close();
});

test('SPACE model: the sliders change the numbers and the picture, and go back to the start', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot); await enter(p); await p.click('[data-s=model]'); const set = (k, v) => p.evaluate(([k, v]) => { const i = [...document.querySelectorAll('.sp-sheet input[type=range]')].find((x) => x.dataset.r === k || x.name === k || x.id.endsWith(k)); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); return Lumen.efaiTab.sky.bh.spin; }, [k, v]), text = () => p.evaluate(() => document.querySelector('.sp-sheet').textContent);
  const a = await text(); near(await set('spin', 0.9), 0.9, 1e-6, 'spin of the scene'); const b = await text(); assert(a !== b, 'the numbers follow'); await set('spin', 0); assert(/Schwarzschild/.test(await text()), 'the other solution is named'); await p.click('.sp-sheet [data-s=again], .sp-sheet [data-s=undo], .sp-sheet button:has-text("Başlangıç")'); near(await p.evaluate(() => Lumen.efaiTab.sky.bh.spin), 0.6, 1e-6, 'start value'); assert(!errors.length, errors.join()); await ctx.close();
});

test('SPACE camera: turns, comes near and goes far without a jump, never into the hole, at any rate of pictures', async ({ boot }) => {
  const { ctx, p } = await begin(boot); const r = await p.evaluate(() => {
    const run = (fps) => { const c = new Lumen.EfaiCam({ view: 'observer', seed: 3 }); c.layout(0.5, 0.5, 1, true); c.pull.on = false; c.drift = 0; let p = c.pose(), jump = 0, min = 1e9, max = 0; const go = (s) => { for (let i = 0; i < s * fps; i++) { const n = c.step(1 / fps); jump = Math.max(jump, Math.abs(Math.log(n.r / p.r)) * fps); min = Math.min(min, n.r); max = Math.max(max, n.r); p = Object.assign({}, n); } }; go(1); c.hold(); for (let i = 0; i < 12; i++) c.zoom(1.6); c.drop(); go(4); const close = p.r; c.hold(); for (let i = 0; i < 20; i++) c.zoom(0.6); c.drop(); go(4); const far = p.r; c.reset(); go(5); return { close, far, min, max, jump, end: p.r, incl: p.incl }; };
    return [30, 60, 120].map(run);
  });
  for (const x of r) { assert(x.min >= 3.1 && x.max <= 191, 'inside its limits ' + JSON.stringify(x)); assert(x.far / x.close > 15, 'a wide range ' + JSON.stringify(x)); assert(x.jump < 20, 'no jump (the whole range in one picture would be above 110) ' + JSON.stringify(x)); near(x.end / r[1].end, 1, 0.02, 'the same place at every rate'); } await ctx.close();
});

test('SPACE motion: off until wanted, turns the view the right way, no drift at rest, no jump after a pause', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot); await p.evaluate(() => { window.__q = [0, 0, 0, 1]; window.__log = []; window.LumenNative = Object.assign(window.LumenNative || {}, { motionHas: () => true, motionStart: () => (window.__log.push('start'), true), motionStop: () => window.__log.push('stop'), motionRead: () => window.__q.join(',') }); }); await enter(p);
  assert(await p.evaluate(() => !window.__log.includes('start')), 'the sensor rests until it is switched on'); await p.click('[data-s=set]'); await p.click('.sp-sheet :text-is("Hareketle kontrol")'); await p.waitForFunction(() => window.__log.includes('start')); await p.click('[data-s=shut]'); await p.waitForTimeout(500);
  const turn = (deg) => p.evaluate((deg) => { const a = deg * Math.PI / 360; window.__q = [0, Math.sin(a), 0, Math.cos(a)]; }, deg), yaw = () => cam(p, '(c) => c.look.yaw * 180 / Math.PI'); const rest = async () => { let a = await yaw(), n = 0; for (let i = 0; i < 40 && n < 2; i++) { await p.waitForTimeout(200); const b = await yaw(); n = Math.abs(b - a) < 0.05 ? n + 1 : 0; a = b; } assert(n === 2, 'the view comes to rest'); return a; };
  await turn(20); const y = await rest(); assert(Math.abs(y) > 3 && Math.abs(y) < 17, 'the view turned ' + y); await p.waitForTimeout(500); near(await yaw(), y, 0.1, 'and stands');
  await p.evaluate(() => Lumen.hub.setTab('library')); await p.waitForFunction(() => window.__log[window.__log.length - 1] === 'stop'); await turn(75); await p.evaluate(() => { const s = Lumen.efaiTab.sky, o = s.step.bind(s); window.__y = []; s.step = (...a) => { const r = o(...a); window.__y.push(s.cam.look.yaw * 180 / Math.PI); return r; }; Lumen.hub.setTab('efai'); }); await p.waitForFunction(() => window.__y.length > 12);
  const ys = await p.evaluate(() => window.__y); let hop = Math.abs(ys[0] - y); ys.forEach((v, i) => { if (i) hop = Math.max(hop, Math.abs(v - ys[i - 1])); }); assert(hop < 3, 'the phone was turned meanwhile: no jump, ' + hop); assert(!errors.length, errors.join()); await ctx.close();
});

test('SPACE motion: the four ways of feeling it, the dead zone and the inverted axes', async ({ boot }) => {
  const { ctx, p } = await begin(boot); const r = await p.evaluate(() => {
    const M = Lumen.EfaiMotion, q = (x, y) => { const n = Math.hypot(x, y) || 1, a = n * Math.PI / 360, s = Math.sin(a) / n; return n ? [x * s, y * s, 0, Math.cos(a)] : [0, 0, 0, 1]; }, run = (set, x, y, s) => { const m = new M(Object.assign({ on: true }, set)); m.step([0, 0, 0, 1], 0.016, 0); for (let i = 0; i < (s || 2) * 60; i++) m.step(q(x, y), 1 / 60, 0); return [m.yaw, m.pitch]; };
    let wob = 0; { const m = new M({ on: true, profile: 'natural' }); for (let i = 0; i < 300; i++) { m.step(q(Math.sin(i * 1.7) * 0.15, Math.cos(i * 2.3) * 0.15), 1 / 60, 0); wob = Math.max(wob, Math.abs(m.yaw), Math.abs(m.pitch)); } } const out = { wob }; for (const k of Object.keys(M.PROFILES)) out[k] = Math.abs(run({ profile: k }, 0, 20)[0]); out.a = run({ profile: 'precise' }, 0, 10)[0]; out.b = run({ profile: 'precise', invX: true }, 0, 10)[0]; out.s = Math.abs(run({ profile: 'precise', sense: 0.5 }, 0, 10)[0]); return out;
  });
  assert(r.wob < 0.02, 'a trembling hand does nothing ' + r.wob); assert(r.precise > r.natural && r.natural > r.cinematic && r.cinematic > r.reduced && r.reduced > 0, 'order of the feelings ' + JSON.stringify(r)); assert(Math.sign(r.a) === -Math.sign(r.b), 'inverted'); near(r.s, Math.abs(r.a) / 2, Math.abs(r.a) * 0.15, 'sensitivity'); await ctx.close();
});

test('SPACE and the talk: the question dives in, the answer guides the camera, its mark is not shown', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot, { wait: 1700, text: 'Olay ufku dönüşü olmayan sınırdır. [[show:horizon]] İçinden hiçbir şey çıkamaz.' }); await enter(p); await p.click('[data-s=chat]'); const r0 = await cam(p, '(c) => Math.exp(c.s.q)');
  await p.fill('#ef-in', 'Olay ufku nedir?'); await p.click('#ef-send'); await p.waitForFunction((r0) => Math.exp(Lumen.efaiTab.sky.cam.s.q) < r0 * 0.7, r0); await p.waitForFunction(() => !Lumen.efaiTab.state.busy); const t = await p.evaluate(() => document.querySelector('.ef-msg.ai').textContent); assert(/Olay ufku/.test(t) && !/\[\[|show:/.test(t), 'clean text ' + t);
  await p.waitForFunction(() => document.querySelector('.sp-dot[data-p=horizon]').classList.contains('lit')); assert(await p.evaluate(() => !/show:/.test(JSON.stringify(Lumen.efaiTab.state.conv.messages.filter((m) => m.role === 'assistant')))), 'nor kept'); assert(!errors.length, errors.join()); await ctx.close();
});

test('SPACE: reduced motion stands still without a journey, and a phone without WebGL is told so', async ({ boot }) => {
  const a = await begin(boot); await a.p.emulateMedia({ reducedMotion: 'reduce' }); await enter(a.p); await a.p.waitForTimeout(700); assert(!await a.p.evaluate(() => Lumen.efaiTab.sky.running), 'still'); await a.p.fill('#ef-in', 'Merhaba').catch(() => {}); assert(await cam(a.p, '(c) => !c.trip'), 'no journey'); assert(!a.errors.length, a.errors.join()); await a.ctx.close();
  const { ctx, p, errors } = await begin(boot); await p.evaluate(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl2/.test(k) && this.id === 'ef-bh' ? null : g.call(this, k, ...a); }; }); await p.evaluate(() => Lumen.hub.setTab('efai')); await p.waitForFunction(() => document.getElementById('ef').classList.contains('no-bh')); assert(!await p.isVisible('.ef-door-sp'), 'no door to a room that cannot be drawn'); await p.evaluate(() => Lumen.efaiSpaceUi.open({ el: document.getElementById('ef'), sky: Lumen.efaiTab.sky })); await p.waitForFunction(() => /canlı çiz/.test(document.body.textContent)); assert(!await p.evaluate(() => Lumen.efaiSpaceUi.on), 'not opened'); assert(!errors.length, errors.join()); await ctx.close();
});
