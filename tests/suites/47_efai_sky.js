/* 4.2: the scene behind Efai. Two themes and four levels the reader can choose, the camera of a talk, and when nothing may be drawn. */
const { test, assert } = require('../run');
const H = { 'access-control-allow-origin': '*' };
const service = (wait) => async (r) => {
  const u = r.request().url(); if (u.endsWith('/v1/status')) return r.fulfill({ headers: H, json: { configured: true, roles: { a: 1, b: 1, c: 1, d: 1 } } }); if (u.endsWith('/v1/session')) return r.fulfill({ headers: H, json: { token: 't', expiresAtEpochSec: Date.now() / 1000 + 3600 } });
  await new Promise((z) => setTimeout(z, wait)); return r.fulfill({ headers: Object.assign({ 'content-type': 'text/event-stream' }, H), body: 'event: meta\ndata: {"modelRole":"fast"}\n\nevent: delta\ndata: {"text":"Kısa yanıt."}\n\nevent: done\ndata: {}\n\n' }).catch(() => {});
};
const begin = async (boot, o = {}) => { const x = await boot(Object.assign({ ai: service(o.wait || 0), ls: Object.assign({ 'pagae.efai.ok': '1', 'lumen.aiok': '1' }, o.ls) }, o)); x.p.setDefaultTimeout(9000); return x; };
const enter = (p) => p.evaluate(() => Lumen.hub.setTab('efai')), hole = (p, f) => p.evaluate(`(${f})(Lumen.efaiTab.hole)`);
const drawn = (p) => p.waitForFunction(() => document.getElementById('ef').classList.contains('has-bh'));

test('Efai sky: both themes are chosen in the interface, change the page and the scene, and are kept', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot); await enter(p); await drawn(p);
  const col = () => p.evaluate(() => [document.documentElement.dataset.ef, Lumen.efaiTab.hole.wantMono, getComputedStyle(document.getElementById('ef')).getPropertyValue('--accent').trim(), getComputedStyle(document.getElementById('ef')).backgroundColor]);
  const a = await col(); assert(a[0] === 'mono' && a[1] === 1, 'monochrome first ' + a); await p.click('.ef-look'); await p.click('#ef-menu [data-th=cinema]'); const b = await col(); assert(b[0] === 'cinema' && b[1] === 0 && a[2] !== b[2] && a[3] !== b[3], 'cinematic ' + b);
  await p.click('#ef-menu [data-ql=balanced]'); assert(await hole(p, '(h) => h.level') === 'balanced', 'the level is used at once'); assert(await p.evaluate(() => Lumen.app.store.get('efaiTheme') === 'cinema' && Lumen.app.store.get('efaiQuality') === 'balanced'), 'kept');
  await p.evaluate(() => document.querySelector('.ef-scrim').click()); await p.click('#ef [data-x=more]'); await p.click('#ef-menu button:has-text("Tema ve kalite")'); assert(await p.evaluate(() => document.querySelector('#ef-menu [data-th=cinema]').getAttribute('aria-checked') === 'true'), 'also in the menu');
  await p.reload(); await p.waitForFunction(() => window.Lumen && Lumen.efaiSky); assert(await p.evaluate(() => Lumen.efaiSky.theme === 'cinema' && document.documentElement.dataset.ef === 'cinema' && Lumen.efaiSky.level() === 'balanced'), 'after a restart'); assert(!errors.length, errors.join()); await ctx.close();
});

test('Efai sky: every level draws in both themes without a graphics error', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot); await enter(p); await drawn(p);
  const r = await p.evaluate(() => { const h = Lumen.efaiTab.hole, gl = h.gl, out = []; h.stop(); while (gl.getError()); for (const l of Lumen.efaiSky.ORDER) for (const t of ['mono', 'cinema']) { h.setLevel(l); h.setTheme(t, true); h.still(2); const w = h.w, n = h.h, px = new Uint8Array(w * 4); let sum = [0, 0, 0]; for (let y = 0; y < n; y += 40) { gl.readPixels(0, y, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let i = 0; i < px.length; i += 4) { sum[0] += px[i]; sum[2] += px[i + 2]; } } out.push([l, t, gl.getError(), sum[0], sum[2]]); } return out; });
  for (const [l, t, e, red, blue] of r) assert(e === 0 && red > 1000 && (t === 'mono' ? Math.abs(red - blue) < red * 0.12 : red > blue * 1.5), [l, t, e, red, blue].join()); assert(!errors.length, errors.join()); await ctx.close();
});

test('Efai sky: a question makes the camera dive, the answer puts it on another orbit, then it rests', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot, { wait: 1800 }); await enter(p); await drawn(p); const roll = await hole(p, '(h) => h.view.roll');
  await p.fill('#ef-in', 'Merhaba'); await p.click('#ef-send'); await p.waitForFunction(() => Lumen.efaiTab.hole.view.dist === 13 && Lumen.efaiTab.hole.now.dist < 20); await p.waitForFunction(() => !Lumen.efaiTab.state.busy);
  assert(await hole(p, '(h) => h.view.dist') === 30 && await hole(p, '(h) => h.view.roll') !== roll, 'a new orbit, further away'); await p.waitForFunction(() => !Lumen.efaiTab.hole.running); assert(await p.evaluate(() => Math.abs(Lumen.efaiTab.hole.now.r - 0.10) < 0.02), 'it stopped where it should stand'); assert(!errors.length, errors.join()); await ctx.close();
});

test('Efai sky: the keyboard does not squash the picture, a finger turns the camera, and nothing is drawn out of sight', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot); await enter(p); await drawn(p); const size = () => p.evaluate(() => { const c = document.getElementById('ef-bh'), b = c.getBoundingClientRect(); return [c.width / c.height, b.width / b.height, b.height]; });
  const a = await size(), v = p.viewportSize(); await p.focus('#ef-in'); await p.setViewportSize({ width: v.width, height: Math.round(v.height * 0.6) }); await p.waitForFunction(() => document.body.classList.contains('ef-kb')); await p.waitForTimeout(400); const b = await size(); assert(Math.abs(b[0] - b[1]) < 0.01 && Math.abs(a[2] - b[2]) < 2, 'the same picture ' + [a, b].join(' | '));
  await p.setViewportSize(v); await p.evaluate(() => document.activeElement.blur()); await p.waitForFunction(() => !document.body.classList.contains('ef-kb') && Lumen.efaiTab.hole.running); const x = await hole(p, '(h) => h.look.x'); await p.mouse.move(200, 150); await p.mouse.down(); await p.mouse.move(280, 150, { steps: 5 }); await p.mouse.up(); assert(await hole(p, '(h) => h.look.x') > x + 0.2, 'turned by the finger');
  await p.evaluate(() => Lumen.hub.setTab('library')); const n = await hole(p, '(h) => h.frames'); await p.waitForTimeout(500); assert(await hole(p, '(h) => h.frames') === n && !await hole(p, '(h) => h.running'), 'no frame out of sight'); assert(!errors.length, errors.join()); await ctx.close();
});

test('Efai sky: without WebGL a still picture of the theme stands in, and the talk works', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot); await p.evaluate(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl2/.test(k) && this.id === 'ef-bh' ? null : g.call(this, k, ...a); }; }); await enter(p); await p.waitForFunction(() => document.getElementById('ef').classList.contains('no-bh'));
  assert(await p.evaluate(() => getComputedStyle(document.querySelector('.ef-sky'), '::before').backgroundImage.includes('still-mono.webp')), 'the picture'); await p.fill('#ef-in', 'Merhaba'); await p.click('#ef-send'); await p.waitForSelector('.ef-msg.ai .md'); assert(!errors.length, errors.join()); await ctx.close();
});

test('Efai sky: reduced motion shows a finished still picture, and a chosen level is kept on a short stutter', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot, { ls: { 'lumen.efaiQuality': '"high"' } }); await p.emulateMedia({ reducedMotion: 'reduce' }); await enter(p); await drawn(p); assert(!await hole(p, '(h) => h.running') && await hole(p, '(h) => h.frames') >= 10, 'still, and steadied'); 
  await p.evaluate(() => Lumen.efaiTab.hole.onslow(30)); assert(await hole(p, '(h) => h.level') === 'high', 'the choice stays'); await p.evaluate(() => Lumen.efaiTab.hole.onslow(50)); assert(await hole(p, '(h) => h.level') === 'balanced' && await p.evaluate(() => Lumen.efaiSky.quality === 'high'), 'a real stutter lowers this visit only'); assert(!errors.length, errors.join()); await ctx.close();
});

test('Efai sky: the system bars follow the scene and go back to the app colour', async ({ boot }) => {
  const { ctx, p, errors } = await begin(boot); await p.evaluate(() => { window.LumenNative = Object.assign(window.LumenNative || {}, { setBarColor: (h, l) => { window.__bar = h + '/' + l; } }); });
  const own = await p.evaluate(() => document.querySelector('meta[name=theme-color]').content + '/' + document.documentElement.classList.contains('light-ui')), at = () => p.evaluate(() => window.__bar);
  await enter(p); await drawn(p); assert(await at() === '#0b0b0d/false', 'silver ' + await at()); await p.evaluate(() => Lumen.efaiSky.setTheme('cinema')); assert(await at() === '#110905/false', 'ember ' + await at());
  await p.evaluate(() => Lumen.hub.setTab('library')); assert(await at() === own, 'back ' + await at() + ' ' + own); assert(!errors.length, errors.join()); await ctx.close();
});
