/* Faz 2 (chapters, several books) + Faz 3 (study platform). AI is a local stub. */
const { test, assert } = require('../run');
const PDF = 'Kuantum Fiziğine Giriş.pdf', PDF2 = 'Modern Mimarlık.pdf';

/** stub: chat answers + study generation JSON whose quotes come from the excerpt it received */
function stub(log) {
  return async (route) => {
    const r = route.request(); if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    const body = JSON.parse(r.postData() || '{}'); log.push(body); const user = String((body.messages.slice(-1)[0] || {}).content || '');
    let text;
    const ex = /"""\n([\s\S]*?)\n"""/.exec(user);
    if (ex) { const t = ex[1].replace(/\s+/g, ' '), q = t.slice(0, 60).trim(), q2 = t.slice(20, 90).trim();
      text = JSON.stringify({ topic: 'Test konusu', mcq: [], cards: [{ f: 'Kart ön yüzü bir', b: 'Kart arka yüzü', quote: q }], tf: [{ s: 'Bu ifade metne göre doğrudur ve test içindir', v: true, e: 'açıklama', quote: q }], sa: [{ q: 'Kısa cevaplı test sorusu nedir?', a: 'enerji üretimi', k: ['enerji'], quote: q2 }] }); }
    else if (/Several|Books:\n/.test(user)) { const m = [...user.matchAll(/\[(B\d) p\.(\d+)\]/g)]; text = 'Karşılaştırma: ' + m.slice(0, 2).map((x) => `[${x[1]} p.${x[2]}]`).join(' ') + ' [B9 p.99]'; }
    else if (/flashcards/i.test(user)) text = 'Q: Kuantum nedir? / A: Enerjinin paketler hâlinde olması.\nQ: Foton nedir? / A: Işık parçacığı.';
    else text = 'Cevap [p.1]';
    if (body.stream) return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' }, body: `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n` });
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ choices: [{ message: { content: text } }] }) });
  };
}

test('Efai chapter context uses the table of contents', async ({ boot }) => {
  const log = []; const { ctx, p, open } = await boot({ ai: stub(log), ls: { 'lumen.aiok': '1' } }); await open('biology.pdf');
  await p.evaluate(() => Lumen.app.chat.open({ kind: 'page' })); await p.click('#ch-ctx button[data-c="chap"]'); await p.waitForSelector('#ch-chap button');
  const n = await p.evaluate(() => document.querySelectorAll('#ch-chap button').length); assert(n === 3, 'three chapters, got ' + n);
  await p.click('#ch-chap button[data-i="1"]'); await p.click('#ch-quick button[data-a="summary"]'); await p.waitForTimeout(1500);
  const u = log[0].messages.slice(-1)[0].content; assert(/Chapter Two/.test(u) && /\[p\.3\]/.test(u) && /\[p\.4\]/.test(u) && !/\[p\.5\]/.test(u) && !/\[p\.1\]/.test(u), 'only pages 3-4: ' + u.slice(0, 120)); await ctx.close();
});

test('Efai across several books: passages from each, references open the book', async ({ boot }) => {
  const log = []; const { ctx, p, open } = await boot({ ai: stub(log), ls: { 'lumen.aiok': '1' } });
  await open(PDF2); await p.evaluate(() => document.getElementById('v-back').click()); await p.waitForTimeout(700); await open(PDF);
  const ids = await p.evaluate(async () => (await Lumen.app.db.all()).map((b) => b.id));
  await p.evaluate((ids) => { Lumen.multidoc.chosen = ids; Lumen.app.chat.open(); Lumen.app.chat.state.ctx = { kind: 'multi' }; Lumen.app.chat.renderCtx(); }, ids);
  await p.click('#ch-quick button[data-a="compare"]'); await p.waitForFunction(() => document.querySelectorAll('#ch-msgs .cite.book').length > 0, null, { timeout: 30000 });
  const u = log[0].messages.slice(-1)[0].content; assert(/\[B1 p\.\d+\]/.test(u) && /\[B2 p\.\d+\]/.test(u), 'both books sent'); assert(u.length < 16000, 'bounded');
  const cites = await p.evaluate(() => [...document.querySelectorAll('#ch-msgs .cite.book')].map((b) => b.textContent));
  assert(cites.length === 2 && !cites.some((c) => /p\.99/.test(c)), 'invented reference dropped: ' + cites);
  const target = await p.evaluate(() => { const b = [...document.querySelectorAll('#ch-msgs .cite.book')].find((x) => !x.textContent.startsWith('Kuantum')); return b ? b.textContent : null; });
  if (target) { await p.evaluate((t) => [...document.querySelectorAll('#ch-msgs .cite.book')].find((x) => x.textContent === t).click(), target); await p.waitForTimeout(2500); assert(/Mimarl/.test(await p.evaluate(() => Lumen.app.current.title)), 'opened the other book'); }
  await ctx.close();
});

test('Study: true/false and short-answer questions, difficulty, page range', async ({ boot }) => {
  const log = []; const { ctx, p, errors, open } = await boot({ ai: stub(log), ls: { 'lumen.aiok': '1', 'lumen.study.cfg': JSON.stringify({ types: ['tf', 'sa', 'cards'], diff: 3, model: 'openai/gpt-oss-20b' }) } }); await open(PDF);
  await p.evaluate(() => Lumen.study.open()); await p.waitForSelector('[data-a="gen"]', { timeout: 30000 });
  await p.fill('#sd-range', '1-6'); await p.click('[data-a="gen"]'); await p.waitForFunction(() => { const d = Lumen.study.state.deck; return d && d.items.some((x) => x.t === 's'); }, null, { timeout: 60000 });
  const gen = log.find((b) => /"""/.test(String(b.messages.slice(-1)[0].content))); const u = gen.messages.slice(-1)[0].content;
  assert(/true\/false/.test(u) && /short-answer/.test(u) && /Difficulty: hard/.test(u) && !/multiple-choice questions/.test(u), 'prompt follows the options');
  const d = await p.evaluate(() => Lumen.study.state.deck.items.map((x) => x.kind || x.t)); assert(d.includes('tf') && d.includes('s') && d.includes('c'), 'kinds: ' + d);
  await p.waitForSelector('[data-a="short"]'); await p.click('[data-a="short"]'); await p.waitForSelector('#sd-ans');
  await p.fill('#sd-ans', 'hücrede enerji üretir'); await p.click('[data-a="check"]'); assert(/Doğru görünüyor|Looks right/.test(await p.textContent('#sd-body')), 'keyword check');
  await p.click('[data-a="rate"][data-v="2"]'); await p.waitForTimeout(300);
  assert((await p.evaluate(() => (Lumen.study.state.deck.hist || []).length)) === 1, 'history saved'); assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Study: own cards, progress screen, Efai cards saved to the deck', async ({ boot }) => {
  const log = []; const { ctx, p, open } = await boot({ ai: stub(log), ls: { 'lumen.aiok': '1' } }); await open(PDF);
  await p.evaluate(() => Lumen.app.chat.open()); await p.click('#ch-tabs button[data-t="study"]'); await p.click('#ch-quick button[data-a="cards"]');
  await p.waitForSelector('#ch-msgs .msg.bot .btn.small', { timeout: 15000 }); await p.click('#ch-msgs .msg.bot .btn.small');
  assert(/2/.test(await p.textContent('#ch-msgs .msg.bot .btn.small')), 'two cards saved');
  await p.evaluate(() => document.getElementById('chat-sheet').classList.add('hidden')); await p.evaluate(() => Lumen.study.open()); await p.waitForSelector('[data-a="add"]', { timeout: 30000 });
  await p.click('[data-a="add"]'); await p.fill('#sd-f', 'Planck sabiti'); await p.fill('#sd-b', '6.626e-34 J·s'); await p.click('[data-a="savecard"]');
  const mine = await p.evaluate(() => Lumen.study.state.deck.items.filter((x) => x.src === 'me' || x.src === 'efai').length); assert(mine === 3, 'own + efai cards: ' + mine);
  await p.click('[data-a="home"]'); await p.click('[data-a="stats"]'); await p.waitForSelector('#sd-alldecks .sd-deck', { timeout: 5000 });
  assert(/Öneri|Recommendation/.test(await p.textContent('#sd-body')), 'progress screen'); await ctx.close();
});
