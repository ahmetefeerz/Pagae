/* 2.0: closable book with a cover, Ultra quality, reporting an Efai answer, low reasoning effort by default. */
const { test, assert } = require('../run');
const PDF = 'Kuantum Fiziğine Giriş.pdf';
const cv = (p) => p.evaluate(() => { const r = Lumen.app.reader; return r.cv ? { side: r.cv.side, t: r.cv.t, target: r.cv.target } : null; });
test('book starts closed behind its cover, opens by itself, closes at both ends', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'book' }); await open(PDF);
  let c = await cv(p); assert(c && c.side === 'front', 'starts with the front cover: ' + JSON.stringify(c));
  assert(await p.evaluate(() => !!Lumen.app.reader.cvArt), 'cover artwork made');
  await p.waitForFunction(() => !Lumen.app.reader.cv, null, { timeout: 25000 });
  await p.evaluate(() => Lumen.app.reader.go(false)); await p.waitForFunction(() => Lumen.app.reader.cv && Lumen.app.reader.cv.t < 0.01, null, { timeout: 20000 });
  c = await cv(p); assert(c && c.side === 'front' && c.t < 0.01, 'going back on the first page closes the book: ' + JSON.stringify(c));
  await p.evaluate(() => Lumen.app.reader.go(true)); await p.waitForFunction(() => !Lumen.app.reader.cv, null, { timeout: 20000 });
  await p.evaluate(() => { const r = Lumen.app.reader; r.jump ? r.jump(r.count - 1) : r.goTo(r.count - 1); }); await p.waitForTimeout(1500);
  assert(await p.evaluate(() => !Lumen.app.reader.canNext), 'at the end');
  await p.evaluate(() => Lumen.app.reader.go(true)); await p.waitForFunction(() => Lumen.app.reader.cv && Lumen.app.reader.cv.t < 0.01, null, { timeout: 20000 });
  c = await cv(p); assert(c && c.side === 'back' && c.t < 0.01, 'going forward on the last page shows the back cover: ' + JSON.stringify(c));
  await p.evaluate(() => Lumen.app.reader.go(false)); await p.waitForFunction(() => !Lumen.app.reader.cv, null, { timeout: 20000 });
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('"Close the book" in reading settings, cover switch, Ultra quality', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'book' }); await open(PDF);
  await p.waitForFunction(() => !Lumen.app.reader.cv, null, { timeout: 25000 });
  await p.evaluate(() => { const r = Lumen.app.reader; r.jump ? r.jump(2) : r.goTo(2); }); await p.waitForTimeout(1200);
  await p.evaluate(() => Lumen.qs.open()); assert(await p.isVisible('#qs-tiles [data-q="closebook"]'), 'tile visible in book mode');
  await p.click('#qs-tiles [data-q="closebook"]'); await p.waitForFunction(() => Lumen.app.reader.cv && Lumen.app.reader.cv.t < 0.01, null, { timeout: 20000 });
  let c = await cv(p); assert(c && c.t < 0.01, 'closed from the middle: ' + JSON.stringify(c));
  const box = await p.evaluate(() => { const b = Lumen.app.reader.canvas.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  await p.mouse.click(box.x, box.y); await p.waitForFunction(() => !Lumen.app.reader.cv, null, { timeout: 20000 });
  await p.evaluate(() => Lumen.qs.open()); await p.evaluate(() => document.getElementById('qs-cover').click());
  assert(await p.evaluate(() => Lumen.bookcover.cfg.on === false && JSON.parse(localStorage.getItem('lumen.cover')).on === false), 'switch saved'); await p.evaluate(() => Lumen.qs.close());
  await p.evaluate(() => { const r = Lumen.app.reader; r.jump ? r.jump(0) : r.goTo(0); }); await p.waitForTimeout(900);
  await p.evaluate(() => Lumen.app.reader.go(false)); await p.waitForTimeout(600); assert(!(await cv(p)), 'no cover when switched off');
  const a = await p.evaluate(() => { const r = Lumen.app.reader, c = r.canvas; r.setQuality('high'); const w0 = c.width; r.setQuality('ultra'); return { w0, w1: c.width, act: Lumen.gfx.active() }; });
  assert(a.act.profile === 'ultra' && a.act.selected === 'ultra' && a.w1 > a.w0, 'ultra is its own profile and draws more pixels ' + JSON.stringify(a));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('Efai: every answer has Report; the report carries only the reason and the answer; effort is low by default', async ({ boot }) => {
  const log = [], reports = [];
  const ai = async (route) => {
    const r = route.request(), H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
    if (/\/api\/report/.test(r.url())) { reports.push(JSON.parse(r.postData())); return route.fulfill({ status: 200, headers: { ...H, 'content-type': 'application/json' }, body: '{"ok":true}' }); }
    const body = JSON.parse(r.postData() || '{}'); log.push(body); const text = 'Bu bir deneme cevabidir.';
    if (body.stream) return route.fulfill({ status: 200, headers: { ...H, 'content-type': 'text/event-stream' }, body: `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n` });
    return route.fulfill({ status: 200, headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ choices: [{ message: { content: text } }] }) });
  };
  const { ctx, p, errors, open } = await boot({ ai }); await p.evaluate(() => localStorage.setItem('lumen.aiok', '1')); await open(PDF);
  await p.evaluate(() => Lumen.app.chat.open()); await p.fill('#ch-in', 'Gizli sorum nedir?'); await p.click('#ch-send');
  await p.waitForSelector('#ch-msgs .msg.bot .rep-btn', { timeout: 15000 });
  assert(log.length && log[0].effort === 'low', 'effort low by default: ' + (log[0] && log[0].effort));
  await p.click('#ch-msgs .msg.bot .rep-btn'); await p.waitForSelector('#rep-sheet:not(.hidden)'); await p.click('#rep-list [data-r="wrong"]');
  await p.waitForFunction(() => document.getElementById('rep-sheet').classList.contains('hidden')); await p.waitForTimeout(600);
  assert(reports.length === 1, 'one report sent'); const r = reports[0];
  assert(r.reason === 'wrong' && /deneme cevabidir/.test(r.answer) && !/Rapor|Report|Bildir/.test(r.answer), 'reason + answer: ' + JSON.stringify(r));
  assert(!JSON.stringify(r).includes('Gizli sorum'), 'the question is not sent'); assert(Object.keys(r).sort().join() === 'answer,at,id,model,reason,v', 'only the documented fields: ' + Object.keys(r));
  assert(await p.evaluate(() => Lumen.report.queue().length === 0), 'queue emptied');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
