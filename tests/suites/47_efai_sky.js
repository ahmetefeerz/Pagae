/* 4.2, 4.4: the scene behind Efai. Three themes and four levels the reader can choose, the camera of a talk, and when nothing may be drawn. */
const { test, assert } = require('../run');
const H = { 'access-control-allow-origin': '*' };
const service = (wait) => async (r) => {
  const u = r.request().url(); if (u.endsWith('/v1/status')) return r.fulfill({ headers: H, json: { configured: true, roles: { a: 1, b: 1, c: 1, d: 1 } } }); if (u.endsWith('/v1/session')) return r.fulfill({ headers: H, json: { token: 't', expiresAtEpochSec: Date.now() / 1000 + 3600 } });
  await new Promise((z) => setTimeout(z, wait)); return r.fulfill({ headers: Object.assign({ 'content-type': 'text/event-stream' }, H), body: 'event: meta\ndata: {"modelRole":"fast"}\n\nevent: delta\ndata: {"text":"Kısa yanıt."}\n\nevent: done\ndata: {}\n\n' }).catch(() => {});
};
const begin = async (boot, o = {}) => { const x = await boot(Object.assign({ ai: service(o.wait || 0), ls: Object.assign({ 'pagae.efai.ok': '1', 'lumen.aiok': '1' }, o.ls) }, o)); x.p.setDefaultTimeout(9000); return x; };
const enter = (p) => p.evaluate(() => Lumen.hub.setTab('efai')), hole = (p, f) => p.evaluate(`(${f})(Lumen.efaiTab.sky.bh)`), cam = (p, f) => p.evaluate(`(${f})(Lumen.efaiTab.sky.cam)`);
const drawn = (p) => p.waitForFunction(() => document.getElementById('ef').classList.contains('has-bh'));

test('Efai sky: the three themes are chosen in the interface, change the page and the scene, and are kept', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot); await enter(p); await drawn(p);
  const col = () => p.evaluate(() => [document.documentElement.dataset.ef, Lumen.efaiTab.sky.bh.wantMono, Lumen.efaiTab.sky.bh.wantIce, getComputedStyle(document.getElementById('ef')).getPropertyValue('--accent').trim(), getComputedStyle(document.getElementById('ef')).backgroundColor]);
  const a = await col(); assert(a[0] === 'mono' && a[1] === 1, 'monochrome first ' + a); await p.click('.ef-look'); await p.click('#ef-menu [data-th=cinema]'); const b = await col(); assert(b[0] === 'cinema' && b[1] === 0 && a[3] !== b[3] && a[4] !== b[4], 'cinematic ' + b); await p.click('#ef-menu [data-th=blue]'); const c = await col(); assert(c[0] === 'blue' && c[1] === 0 && c[2] === 1 && c[3] !== a[3] && c[3] !== b[3], 'blue ' + c); await p.click('#ef-menu [data-th=cinema]');
  await p.click('#ef-menu [data-ql=balanced]'); assert(await hole(p, '(h) => h.level') === 'balanced', 'the level is used at once'); assert(await p.evaluate(() => Lumen.app.store.get('efaiTheme') === 'cinema' && Lumen.app.store.get('efaiQuality') === 'balanced'), 'kept');
  await p.evaluate(() => document.querySelector('.ef-scrim').click()); await p.click('#ef [data-x=more]'); await p.click('#ef-menu button:has-text("Tema ve kalite")'); assert(await p.evaluate(() => document.querySelector('#ef-menu [data-th=cinema]').getAttribute('aria-checked') === 'true'), 'also in the menu');
  await p.reload(); await p.waitForFunction(() => window.Lumen && Lumen.efaiSky); assert(await p.evaluate(() => Lumen.efaiSky.theme === 'cinema' && document.documentElement.dataset.ef === 'cinema' && Lumen.efaiSky.level() === 'balanced'), 'after a restart'); assert(!errors.length, errors.join()); await ctx.close();
});

test('Efai sky: every level draws in the three themes without a graphics error', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot); await enter(p); await drawn(p);
  const r = await p.evaluate(() => { const h = Lumen.efaiTab.sky.bh, gl = h.gl, out = []; h.stop(); while (gl.getError()); for (const l of Lumen.efaiSky.ORDER) for (const t of ['mono', 'cinema', 'blue']) { h.setLevel(l); h.setTheme(t, true); h.still(2); const w = h.w, n = h.h, px = new Uint8Array(w * 4); let sum = [0, 0, 0]; for (let y = 0; y < n; y += 40) { gl.readPixels(0, y, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let i = 0; i < px.length; i += 4) { sum[0] += px[i]; sum[2] += px[i + 2]; } } out.push([l, t, gl.getError(), sum[0], sum[2]]); } return out; });
  for (const [l, t, e, red, blue] of r) assert(e === 0 && red + blue > 2000 && (t === 'mono' ? Math.abs(red - blue) < red * 0.12 : t === 'blue' ? blue > red * 1.5 : red > blue * 1.15), [l, t, e, red, blue].join()); assert(!errors.length, errors.join()); await ctx.close();
});

test('Efai sky: a question makes the camera dive, the answer puts it on another orbit, then it rests', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot, { wait: 4500 }); await enter(p); await drawn(p); const at = await cam(p, '(c) => c.pose()'); assert(at.r > 30, 'far away first ' + at.r);
  await p.fill('#ef-in', 'Merhaba'); await p.click('#ef-send'); await p.waitForFunction(() => Lumen.efaiTab.sky.cam.pose().r < 20); await p.waitForFunction(() => !Lumen.efaiTab.state.busy);
  await p.waitForFunction(() => !Lumen.efaiTab.sky.cam.trip && !Lumen.efaiTab.sky.running, null, { timeout: 20000 }); const end = await cam(p, '(c) => c.pose()'); assert(end.r > 25 && Math.abs(end.az - at.az) > 0.2, 'another orbit ' + JSON.stringify([at, end])); assert(!errors.length, errors.join()); await ctx.close();
});

test('Efai sky: the keyboard does not squash the picture, a finger turns the camera, and nothing is drawn out of sight', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot); await enter(p); await drawn(p); const size = () => p.evaluate(() => { const c = document.getElementById('ef-bh'), b = c.getBoundingClientRect(); return [c.width / c.height, b.width / b.height, b.height]; });
  const a = await size(), v = p.viewportSize(); await p.focus('#ef-in'); await p.setViewportSize({ width: v.width, height: Math.round(v.height * 0.6) }); await p.waitForFunction(() => document.body.classList.contains('ef-kb')); await p.waitForTimeout(400); const b = await size(); assert(Math.abs(b[0] - b[1]) < 0.01 && Math.abs(a[2] - b[2]) < 2, 'the same picture ' + [a, b].join(' | '));
  await p.setViewportSize(v); await p.evaluate(() => document.activeElement.blur()); await p.waitForFunction(() => !document.body.classList.contains('ef-kb') && Lumen.efaiTab.sky.running); const x = await cam(p, '(c) => c.s.az'); await p.mouse.move(200, 150); await p.mouse.down(); await p.mouse.move(280, 150, { steps: 5 }); await p.mouse.up(); await p.waitForFunction((x) => Math.abs(Lumen.efaiTab.sky.cam.s.az - x) > 0.2, x);
  await p.evaluate(() => Lumen.hub.setTab('library')); const n = await hole(p, '(h) => h.frames'); await p.waitForTimeout(500); assert(await hole(p, '(h) => h.frames') === n && !await hole(p, '(h) => h.running'), 'no frame out of sight'); assert(!errors.length, errors.join()); await ctx.close();
});

test('Efai sky: without WebGL a film of the theme stands in, SPACE shows it with the facts, and the talk works', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot); await p.evaluate(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl2/.test(k) && this.id === 'ef-bh' ? null : g.call(this, k, ...a); }; }); await enter(p); await p.waitForFunction(() => document.getElementById('ef').classList.contains('no-bh'));
  assert(await p.evaluate(() => getComputedStyle(document.querySelector('.ef-sky'), '::before').backgroundImage.includes('still-mono.webp')), 'the picture'); await p.waitForFunction(() => { const v = document.querySelector('.ef-sky .ef-film'); return v && /film-mono/.test(v.src) && v.classList.contains('on') && v.currentTime > 0.1 && v.muted && v.loop; });
  await p.click('.ef-door-sp'); await p.waitForSelector('.ef-reel'); const reel = await p.evaluate(() => [document.querySelector('.er-top p').textContent, document.querySelectorAll('.er-cards article').length, Lumen.efaiSpaceUi.on]); assert(/canlı çiz/.test(reel[0]) && reel[1] === 8 && !reel[2], 'says that it is a film ' + reel); assert(await p.evaluate(() => window.__lumenBack() && !Lumen.efaiFilm.on && document.getElementById('ef').classList.contains('no-bh')), 'the back button closes it');
  await p.evaluate(() => Lumen.hub.setTab('library')); await p.waitForFunction(() => document.querySelector('.ef-film').paused); await enter(p); await p.waitForFunction(() => !document.querySelector('.ef-film').paused); await p.fill('#ef-in', 'Merhaba'); await p.click('#ef-send'); await p.waitForSelector('.ef-msg.ai .md'); assert(!errors.length, errors.join()); await ctx.close();
});

test('Efai sky: reduced motion shows a finished still picture, and a chosen level is kept on a short stutter', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot, { ls: { 'lumen.efaiQuality': '"high"' } }); await p.emulateMedia({ reducedMotion: 'reduce' }); await enter(p); await drawn(p); assert(!await hole(p, '(h) => h.running') && await hole(p, '(h) => h.frames') >= 10, 'still, and steadied'); 
  await p.evaluate(() => Lumen.efaiTab.sky.slow(30)); assert(await hole(p, '(h) => h.level') === 'high', 'the choice stays'); await p.evaluate(() => Lumen.efaiTab.sky.slow(50)); assert(await hole(p, '(h) => h.level') === 'balanced' && await p.evaluate(() => Lumen.efaiSky.quality === 'high'), 'a real stutter lowers this visit only'); assert(!errors.length, errors.join()); await ctx.close();
});

test('Efai sky: the system bars follow the scene and go back to the app colour', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot); await p.evaluate(() => { window.LumenNative = Object.assign(window.LumenNative || {}, { setBarColor: (h, l) => { window.__bar = h + '/' + l; } }); });
  const own = await p.evaluate(() => document.querySelector('meta[name=theme-color]').content + '/' + document.documentElement.classList.contains('light-ui')), at = () => p.evaluate(() => window.__bar);
  await enter(p); await drawn(p); assert(await at() === '#0b0b0d/false', 'silver ' + await at()); await p.evaluate(() => Lumen.efaiSky.setTheme('cinema')); assert(await at() === '#110905/false', 'ember ' + await at());
  await p.evaluate(() => Lumen.hub.setTab('library')); assert(await at() === own, 'back ' + await at() + ' ' + own); assert(!errors.length, errors.join()); await ctx.close();
});
