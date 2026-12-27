/* Faz 1: reading settings panel, per-document prefs, Efai panel (context, consent, vision, install id), avatar, PDF links,
 * persistent page text. AI calls are answered by a local stub - no real AI quota is used here. */
const { test, assert } = require('../run');
const PDF = 'Kuantum Fiziğine Giriş.pdf', PDF2 = 'Modern Mimarlık.pdf';

/** stub of the Efai proxy: records requests, answers with a short SSE stream */
function aiStub(log) {
  return async (route) => {
    const r = route.request(); if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    const body = JSON.parse(r.postData() || '{}'); log.push({ url: r.url(), headers: r.headers(), body });
    const text = 'Stub answer [p.' + (log.length) + ']';
    if (body.stream) return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' }, body: `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n` });
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ choices: [{ message: { content: text } }] }) });
  };
}

test('options button opens the reading settings panel; paper choice applies at once', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open(PDF);
  await p.evaluate(() => document.querySelector('#v-top .js-opts').click());
  assert(await p.isVisible('#qs-sheet'), 'panel visible'); assert(await p.isVisible('#qs-layout'), 'viewer section visible');
  await p.click('#qs-papers button[data-p="night"]'); await p.waitForTimeout(500);
  assert(await p.evaluate(() => Lumen.app.viewer.theme) === 'night', 'night theme applied');
  await p.click('#qs-all'); assert(await p.isVisible('#opts-sheet'), 'all options reachable');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('"Only this document" keeps the look for one book only', async ({ boot }) => {
  const { ctx, p, open } = await boot(); await open(PDF);
  await p.evaluate(() => document.querySelector('#v-top .js-opts').click());
  await p.click('#qs-scope button[data-s="doc"]'); await p.click('#qs-papers button[data-p="sepia"]'); await p.click('#qs-layout button[data-l="two"]'); await p.waitForTimeout(400);
  const a = await p.evaluate(() => ({ t: Lumen.app.viewer.theme, l: Lumen.app.viewer.layout, id: Lumen.app.current.id }));
  assert(a.t === 'sepia' && a.l === 'two', 'applied to A: ' + JSON.stringify(a));
  await p.evaluate(() => document.getElementById('v-back').click()); await p.waitForTimeout(800); await open(PDF2);
  const b = await p.evaluate(() => ({ t: Lumen.app.viewer.theme, l: Lumen.app.viewer.layout }));
  assert(b.t !== 'sepia' && b.l === 'cont', 'B keeps defaults: ' + JSON.stringify(b));
  await p.evaluate(() => document.getElementById('v-back').click()); await p.waitForTimeout(800);
  await p.evaluate((id) => Lumen.app.openFromLibrary(id), a.id); await p.waitForTimeout(1500);
  const c = await p.evaluate(() => ({ t: Lumen.app.viewer.theme, l: Lumen.app.viewer.layout }));
  assert(c.t === 'sepia' && c.l === 'two', 'A remembered: ' + JSON.stringify(c)); await ctx.close();
});

test('double-tap can be set to do nothing', async ({ boot }) => {
  const { ctx, p, open } = await boot(); await open(PDF);
  await p.evaluate(() => Lumen.prefs.set('dbltap', 'off'));
  await p.evaluate(() => { const v = Lumen.app.viewer, r = v.scroll.getBoundingClientRect(); v._tap(r.left + 150, r.top + 300); v._tap(r.left + 150, r.top + 300); });
  assert(!(await p.evaluate(() => Lumen.vview.on)), 'not full screen'); await ctx.close();
});

test('Efai panel: consent first, then page context with install id', async ({ boot }) => {
  const log = []; const { ctx, p, errors, open } = await boot({ ai: aiStub(log) }); await open(PDF);
  await p.evaluate(() => document.querySelector('#v-top .js-efai').click()); await p.waitForTimeout(400);
  assert(await p.isVisible('#chat-sheet'), 'panel open');
  assert(await p.evaluate(() => Lumen.app.chat.state.ctx.kind) === 'page', 'page context by default');
  await p.click('#ch-quick button[data-a="summary"]'); await p.waitForSelector('#aic-sheet', { state: 'visible', timeout: 5000 }).catch(() => {});
  assert(await p.isVisible('#aic-sheet'), 'consent sheet shown'); assert(log.length === 0, 'nothing sent before consent');
  await p.click('#aic-yes'); await p.waitForTimeout(1500);
  assert(log.length === 1, 'one request after consent, got ' + log.length);
  const req = log[0]; assert(/^[a-z0-9-]{16,64}$/i.test(req.headers['x-pagae-id'] || ''), 'install id header'); assert(req.headers['x-pagae-v'] === /VERSION = '([^']+)'/.exec(require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'web', 'js', 'native.js'), 'utf8'))[1], 'version header');
  const user = req.body.messages[req.body.messages.length - 1].content; assert(/Document text \(sayfa 1\)/.test(user) && /\[p\.1\]/.test(user), 'page text sent: ' + user.slice(0, 80));
  assert(user.length < 12000, 'bounded size');
  assert(/Stub answer/.test(await p.textContent('#ch-msgs')), 'answer shown'); assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Efai panel: declining consent keeps Efai on the phone', async ({ boot }) => {
  const log = []; const { ctx, p, open } = await boot({ ai: aiStub(log) }); await open(PDF);
  await p.evaluate(() => Lumen.app.chat.open()); await p.click('#ch-quick button[data-a="explain"]'); await p.waitForTimeout(300);
  await p.click('#aic-no'); await p.waitForTimeout(500);
  assert(log.length === 0, 'nothing sent'); assert(await p.evaluate(() => Lumen.app.efaiCfg().mode) === 'device', 'mode device'); await ctx.close();
});

test('Efai panel: selection and page-range contexts send only that text', async ({ boot }) => {
  const log = []; const { ctx, p, open } = await boot({ ai: aiStub(log), ls: { 'lumen.aiok': '1' } }); await open(PDF);
  await p.evaluate(() => Lumen.app.chat.open({ sel: 'Kuantum dolanıklığı iki parçacığın ortak durumudur.', kind: 'sel' })); await p.waitForTimeout(200);
  await p.click('#ch-quick button[data-a="simplify"]'); await p.waitForTimeout(1200);
  const u1 = log[0].body.messages.slice(-1)[0].content; assert(/Selected text/.test(u1) && /dolanıklığı/.test(u1) && u1.length < 1200, 'selection only');
  await p.click('#ch-ctx button[data-c="range"]'); await p.fill('#ch-rin', '2-3'); await p.click('#ch-rgo'); await p.waitForTimeout(200);
  await p.click('#ch-tabs button[data-t="study"]'); await p.click('#ch-quick button[data-a="concepts"]'); await p.waitForTimeout(1500);
  const u2 = log[1].body.messages.slice(-1)[0].content; assert(/\[p\.2\]/.test(u2) && /\[p\.3\]/.test(u2) && !/\[p\.1\]/.test(u2) && !/\[p\.4\]/.test(u2), 'pages 2-3 only'); await ctx.close();
});

test('Efai vision: a page picture goes to the vision model', async ({ boot }) => {
  const log = []; const { ctx, p, open } = await boot({ ai: aiStub(log), ls: { 'lumen.aiok': '1' } }); await open(PDF);
  await p.evaluate(() => Lumen.app.chat.open()); await p.click('#ch-tabs button[data-t="analyze"]'); await p.click('#ch-quick button[data-a="chart"]'); for (let i = 0; i < 100 && !log.length; i++) await p.waitForTimeout(150); await p.waitForTimeout(300);
  assert(log.length === 1, 'one request'); const b = log[0].body, parts = b.messages.slice(-1)[0].content;
  assert(b.model === 'qwen/qwen3.8-27b', 'vision model'); assert(Array.isArray(parts) && parts.some((x) => x.type === 'image_url' && /^data:image\/jpeg;base64,/.test(x.image_url.url)), 'image attached');
  assert(parts.find((x) => x.type === 'image_url').image_url.url.length < 2000000, 'image under proxy limit'); await ctx.close();
});

test('page text is kept: the second Efai question does not re-read the book', async ({ boot }) => {
  const log = []; const { ctx, p, open } = await boot({ ai: aiStub(log), ls: { 'lumen.aiok': '1' } }); await open(PDF);
  await p.evaluate(() => Lumen.app.chat.open({ kind: 'doc' })); await p.evaluate(() => Lumen.app.chat.ask('kuantum nedir')); await p.waitForTimeout(2000);
  const c = await p.evaluate(async () => { const v = await Lumen.kv.big.get('txt.' + Lumen.app.current.id); return v && v.p.filter((x) => x != null).length; });
  assert(c > 0, 'page text cached: ' + c); await ctx.close();
});

test('Efai avatar can be changed and the floating button hidden', async ({ boot }) => {
  const { ctx, p } = await boot();
  await p.evaluate(() => { document.querySelector('#av-grid button[data-a="owl"]').click(); const f = document.getElementById('av-fab'); f.checked = false; f.dispatchEvent(new Event('change')); });
  const r = await p.evaluate(() => ({ sym: document.getElementById('efai-mark').innerHTML, nofab: document.body.classList.contains('no-fab'), saved: localStorage.getItem('lumen.efaiav') }));
  assert(/#f5b942/.test(r.sym), 'owl drawn'); assert(r.nofab, 'fab hidden'); assert(/owl/.test(r.saved), 'saved');
  await p.reload(); await p.waitForFunction(() => window.Lumen && Lumen.efaiAvatar);
  assert(/#f5b942/.test(await p.evaluate(() => document.getElementById('efai-mark').innerHTML)), 'kept after restart'); await ctx.close();
});

test('PDF links: internal link jumps, web link goes to the browser bridge', async ({ boot }) => {
  const { ctx, p, open } = await boot(); await open('links.pdf'); await p.waitForTimeout(1200);
  const n = await p.evaluate(() => document.querySelectorAll('.lk-a').length); assert(n === 2, 'two links, got ' + n);
  await p.evaluate(() => document.querySelectorAll('.lk-a')[0].click()); await p.waitForTimeout(900);
  assert(await p.evaluate(() => Lumen.app.viewer.cur) === 2, 'jumped to page 3');
  const got = await p.evaluate(() => { const g = []; window.LumenNative = { openUrl: (u) => g.push(u) }; document.querySelectorAll('.lk-a')[1].click(); delete window.LumenNative; return g; });
  assert(got[0] === 'https://example.com/', 'web link to browser: ' + got); await ctx.close();
});

test('an older proxy without the new CORS headers still answers (fallback)', async ({ boot }) => {
  let posts = 0;
  const old = async (route) => { const r = route.request(); if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' } }); posts++; return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' }, body: 'data: {"choices":[{"delta":{"content":"eski proxy cevabi"}}]}\n\ndata: [DONE]\n\n' }); };
  const { ctx, p, open } = await boot({ ai: old, ls: { 'lumen.aiok': '1' } }); await open(PDF);
  await p.evaluate(() => Lumen.app.chat.open()); await p.click('#ch-quick button[data-a="explain"]'); await p.waitForTimeout(2000);
  assert(/eski proxy cevabi/.test(await p.textContent('#ch-msgs')), 'answer via fallback'); assert(posts === 1, 'one real request'); await ctx.close();
});

test('"Which pages?" lists matching pages on the phone, no AI call', async ({ boot }) => {
  const log = []; const { ctx, p, open } = await boot({ ai: aiStub(log), ls: { 'lumen.aiok': '1' } }); await open(PDF);
  await p.evaluate(() => Lumen.app.chat.open({ kind: 'doc' })); await p.fill('#ch-in', 'kuantum'); await p.click('#ch-quick button[data-a="find"]'); await p.waitForTimeout(1500);
  const n = await p.evaluate(() => document.querySelectorAll('#ch-msgs .cite').length); assert(n > 0, 'pages listed'); assert(log.length === 0, 'no AI call'); await ctx.close();
});
