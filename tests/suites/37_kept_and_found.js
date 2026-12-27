/* 3.1: nothing is lost by accident, and the ways in are where people look for them. */
const { test, assert } = require('../run');

test('3D book: a touch the system takes away never turns the page and makes no sound', async ({ boot }) => {
  const { ctx, p, open, errors } = await boot({ mode: 'book' }); await open('pages40.pdf'); await p.waitForFunction(() => Lumen.app.reader && Lumen.app.reader.count === 40 && !Lumen.app.reader.cv, null, { timeout: 25000 });
  await p.evaluate(() => { const r = Lumen.app.reader; r.goTo(21); window.__s = 0; const t = r.ev.turnSound; r.ev.turnSound = (o) => { window.__s++; if (t) t(o); }; for (const q of document.querySelectorAll('#top,#bottom,.tip')) q.style.pointerEvents = 'none'; });
  await p.waitForTimeout(400); const at = await p.evaluate(() => Lumen.app.reader.shown), cdp = await ctx.newCDPSession(p), box = await p.evaluate(() => { const b = Lumen.app.reader.canvas.getBoundingClientRect(); return [b.width, b.height]; }), T = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x: box[0] * x, y: box[1] * 0.5 }] });
  await T('touchStart', 0.93); for (let i = 1; i <= 10; i++) { await T('touchMove', 0.93 - 0.065 * i); await p.waitForTimeout(16); } const held = await p.evaluate(() => Lumen.app.reader.curl.active); await T('touchCancel'); await p.waitForTimeout(1600);
  const r = await p.evaluate(() => ({ at: Lumen.app.reader.shown, s: window.__s, busy: Lumen.app.reader.curl.active })); assert(held, 'the page was really held'); assert(r.at === at && r.s === 0 && !r.busy, JSON.stringify({ before: at, ...r })); assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('3D book: a space typed in a field stays in the field; Back closes any sheet before the book', async ({ boot }) => {
  const { ctx, p, open } = await boot({ mode: 'book' }); await open('pages40.pdf'); await p.waitForFunction(() => Lumen.app.reader && Lumen.app.reader.count === 40 && !Lumen.app.reader.cv, null, { timeout: 25000 }); await p.evaluate(() => Lumen.app.reader.goTo(11));
  await p.evaluate(() => document.querySelector('#top .js-tools').click()); await p.focus('#ot-q'); const at = await p.evaluate(() => Lumen.app.reader.shown); await p.keyboard.type('a b c'); await p.waitForTimeout(900);
  const now = [await p.inputValue('#ot-q'), await p.evaluate(() => Lumen.app.reader.shown)]; assert(now[0] === 'a b c' && now[1] === at, 'typing leaves the book alone: ' + JSON.stringify([at, now]));
  const r = await p.evaluate(() => { const out = []; document.getElementById('opts-sheet').classList.add('hidden'); for (const s of document.querySelectorAll('.sheet')) { if (['cp-sheet', 'sc-sheet'].includes(s.id)) continue; s.classList.remove('hidden'); const done = window.__lumenBack(); if (!done || !s.classList.contains('hidden') || !Lumen.app.current) out.push(s.id); s.classList.add('hidden'); } return out; });
  assert(!r.length, 'Back left open or closed the book under: ' + r); await ctx.close();
});

test('Efai: editing a message loses nothing until it is sent; several books and settings can be reached', async ({ boot }) => {
  const { ctx, p } = await boot({}); await p.evaluate(() => { const c = Lumen.efaiWeb.convs.fresh(); c.title = 'x'; c.messages = [['user', 'one'], ['assistant', 'two'], ['user', 'three'], ['assistant', 'four']].map(([role, content]) => ({ role, content, at: 1 })); Lumen.efaiWeb.convs.put(c); Lumen.hub.setTab('efai'); });
  await p.waitForSelector('.ef-doors'); assert(await p.locator('.ef-doors button').count() === 2, 'two doors on the first screen');
  await p.click('.ef-doors [data-x=multi]'); await p.waitForTimeout(300); const said = await p.evaluate(() => document.getElementById('toast').textContent); assert(/two PDF|iki PDF/.test(said), 'it says what is missing: ' + said);
  await p.click('[data-x=side]'); await p.click('.ef-item'); await p.locator('[data-x=edit]').first().click(); const kept = () => p.evaluate(() => Lumen.efaiWeb.convs.all()[0].messages.length);
  assert(await p.inputValue('#ef-in') === 'one' && await kept() === 4, 'the conversation is whole while editing'); await p.click('[data-x=unedit]'); assert(await p.inputValue('#ef-in') === '' && await kept() === 4, 'and after changing one’s mind');
  await p.click('.ef-bar [data-x=more]'); const m = await p.locator('#ef-menu').innerText(); assert(/Settings|Ayarlar/.test(m) && /Profile|Profil/.test(m) && /Search|ara/.test(m), m); await ctx.close();
});

test('Awake: only an open book keeps the screen on', async ({ boot }) => {
  const { ctx, p, open } = await boot({ mode: 'viewer' }); const r = await p.evaluate(() => { window.__a = []; window.LumenNative = Object.assign(window.LumenNative || {}, { keepAwake: (v) => window.__a.push(v) }); Lumen.applyAwake(); return window.__a.slice(); }); assert(r.join() === 'false', 'library ' + r);
  await open('pages40.pdf'); await p.waitForFunction(() => window.__a.includes(true)); await p.evaluate(() => Lumen.app.closeReader()); await p.waitForFunction(() => window.__a[window.__a.length - 1] === false); await ctx.close();
});
