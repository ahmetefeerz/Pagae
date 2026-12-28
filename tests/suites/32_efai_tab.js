/* 3.0: the Efai tab (a client of the Efai service of efeerzurum.com.tr) and the new questions inside books. The service is a stand-in
 * that speaks its protocol; no request leaves the computer. */
const { test, assert } = require('../run');
const H = { 'access-control-allow-origin': '*' };
const sse = (parts, end = 'event: done\ndata: {}\n\n') => 'event: meta\ndata: {"modelRole":"fast"}\n\n' + parts.map((t) => 'event: delta\ndata: ' + JSON.stringify({ text: t }) + '\n\n').join('') + end;
function service(o = {}) {
  const st = { chats: [], sessions: 0, other: [], reply: () => 'Kısa **yanıt**.', status: 200, wait: 0 };
  st.handler = async (r) => {
    const q = r.request(), u = q.url();
    if (!u.includes('efai-proxy')) { st.other.push(q.postDataJSON()); return r.fulfill({ headers: H, json: { choices: [{ message: { content: 'Resimde iki kişi var.' } }] } }); }
    if (u.endsWith('/v1/status')) return r.fulfill({ headers: H, json: { configured: true, roles: { a: 1, b: 1, c: 1, d: 1 } } });
    if (u.endsWith('/v1/session')) { st.sessions++; st.install = q.postDataJSON().installId; return r.fulfill({ headers: H, json: { token: 'tok' + st.sessions, expiresAtEpochSec: Date.now() / 1000 + 3600 } }); }
    const b = q.postDataJSON(); st.chats.push(Object.assign({ auth: q.headers().authorization }, b));
    if (o.expire && st.chats.length === 1) return r.fulfill({ status: 401, headers: H, json: { code: 'UNAUTHORIZED' } });
    if (st.status !== 200) return r.fulfill({ status: st.status, headers: H, json: { code: st.code, message: 'x' } });
    if (st.wait) await new Promise((z) => setTimeout(z, st.wait));
    return r.fulfill({ headers: Object.assign({ 'content-type': 'text/event-stream' }, H), body: sse([].concat(st.reply(b))) }).catch(() => {});
  };
  return st;
}
const enter = (p) => p.evaluate(() => { Lumen.hub.setTab('efai'); });
const say = async (p, t) => { await p.fill('#ef-in', t); await p.click('#ef-send'); };
const idle = (p) => p.waitForFunction(() => !Lumen.efaiTab.state.busy);
const start = async (boot, sv, o = {}) => { const x = await boot(Object.assign({ ai: sv.handler, ls: { 'pagae.efai.ok': '1', 'lumen.aiok': '1' } }, o)); x.p.setDefaultTimeout(8000); return x; };

test('Efai tab: a question is answered, shown formatted, named, kept, and still there after a restart', async ({ boot }) => {
  const sv = service(); const { ctx, p, errors } = await start(boot, sv); await enter(p); await p.waitForFunction(() => document.querySelector('.ef-conn').dataset.s === 'connected');
  await say(p, 'Kara delikler nasıl oluşur?'); await idle(p);
  const r = await p.evaluate(() => ({ html: document.querySelector('.ef-msg.ai .md').innerHTML, n: document.querySelectorAll('.ef-msg').length, title: Lumen.efaiWeb.convs.all()[0].title, follow: document.querySelectorAll('.ef-follow button').length }));
  assert(/<(b|strong)>yanıt/.test(r.html) && r.n === 2 && r.title === 'Kara delikler nasıl oluşur?' && r.follow === 3, JSON.stringify(r));
  const c = sv.chats[0]; assert(c.stream && c.task === 'chat' && c.tier === 'fast' && c.messages.length === 1 && c.auth === 'Bearer tok1' && sv.install.length >= 16, JSON.stringify(c));
  await p.click('.ef-follow [data-k=shorter]'); await idle(p); assert(sv.chats[1].task === 'shorter' && sv.chats[1].messages.length === 3 && sv.sessions === 1, 'follow-up carries the talk');
  await p.waitForTimeout(150); await p.reload(); await p.waitForFunction(() => window.Lumen && Lumen.hub && Lumen.kv); await p.evaluate(() => Lumen.kv.ready); await enter(p); await p.click('.ef-bar [data-x=side]'); await p.click('.ef-item');
  assert(await p.evaluate(() => document.querySelectorAll('.ef-msg').length) === 4, 'conversation came back'); assert(!errors.length, errors.join('; ')); await ctx.close();
});

test('Efai tab: an expired token is renewed once, errors read as sentences, and "Try again" works', async ({ boot }) => {
  const sv = service({ expire: true }); const { ctx, p } = await start(boot, sv); await enter(p); await say(p, 'Merhaba'); await idle(p);
  assert(sv.sessions === 2 && sv.chats[1].auth === 'Bearer tok2' && await p.$('.ef-msg.ai'), 'renewed');
  sv.status = 429; sv.code = 'QUOTA_EXHAUSTED'; await say(p, 'Tekrar'); await idle(p); const e = await p.textContent('.ef-err p'); assert(/kotası/.test(e), e);
  sv.status = 200; await p.click('.ef-err button'); await idle(p); assert(await p.evaluate(() => !document.querySelector('.ef-err') && Lumen.efaiTab.state.conv.messages.length) === 4, 'answered after the retry'); await ctx.close();
});

test('Efai tab: stop, answer again and edit change the conversation as expected', async ({ boot }) => {
  const sv = service(); let n = 0; sv.reply = () => 'Yanıt ' + (++n); const { ctx, p } = await start(boot, sv); await enter(p);
  sv.wait = 1500; await say(p, 'Uzun soru'); await p.waitForSelector('#ef-send.stop'); await p.click('#ef-send'); await idle(p);
  assert(await p.evaluate(() => Lumen.efaiTab.state.conv.messages.length === 1 && !document.querySelector('.ef-err')), 'stopped quietly'); sv.wait = 0;
  await p.click('[data-x=retry]'); await idle(p); await p.click('[data-x=again]'); await idle(p);
  assert(await p.evaluate(() => Lumen.efaiTab.state.conv.messages.map((m) => m.role).join()) === 'user,assistant', 'replaced, not added');
  await p.click('[data-x=edit]'); assert(await p.inputValue('#ef-in') === 'Uzun soru' && await p.evaluate(() => Lumen.efaiTab.state.conv.messages.length === 2), 'back in the box, and nothing is lost before it is sent'); await p.click('#ef-send'); await idle(p);
  assert(await p.evaluate(() => Lumen.efaiTab.state.conv.messages.map((m) => m.role).join()) === 'user,assistant', 'sending replaces the old answer'); await ctx.close();
});

test('Efai tab: conversations can be searched, pinned, renamed and deleted', async ({ boot }) => {
  const sv = service(); const { ctx, p } = await start(boot, sv); await enter(p);
  for (const q of ['Yıldızlar', 'Türkçe imla', 'Python döngüsü']) { await p.evaluate(() => Lumen.efaiTab.fresh()); await say(p, q); await idle(p); }
  const list = () => p.evaluate(() => [...document.querySelectorAll('.ef-item b')].map((b) => b.textContent)); await p.click('.ef-bar [data-x=side]'); await p.waitForSelector('.ef-item'); assert((await list()).length === 3, 'three');
  await p.fill('#ef-q', 'turkce'); await p.waitForFunction(() => document.querySelectorAll('.ef-item b').length < 3, null, { timeout: 5000 }).catch(() => {}); assert((await list()).join() === 'Türkçe imla', 'accents do not matter: ' + await list()); await p.fill('#ef-q', ''); await p.waitForFunction(() => document.querySelectorAll('.ef-item b').length === 3);
  const menu = async (i, t) => { await p.click(`.ef-lists li:nth-child(${i}) [data-x=cmenu]`); await p.click(`#ef-menu button:has-text("${t}")`); };
  await menu(3, 'Sabitle'); await p.waitForTimeout(100); await p.click('.ef-bar [data-x=side]'); await p.waitForSelector('.ef-side.open .ef-item'); assert((await list())[0] === 'Yıldızlar', 'pinned first'); await menu(2, 'Sil'); await p.click('.sheet:not(.hidden) .btn.primary, .sheet:not(.hidden) .btn.danger'); await p.waitForTimeout(150);
  assert(await p.evaluate(() => Lumen.efaiWeb.convs.all().length) === 2, 'deleted'); await ctx.close();
});

test('Efai tab: a book comes along as passages, never as a whole, and only for this conversation', async ({ boot }) => {
  const sv = service(); const { ctx, p, open } = await start(boot, sv); await open('Kuantum Fiziğine Giriş.pdf'); await p.evaluate(() => Lumen.app.closeReader()); await enter(p);
  await p.click('.ef-row [data-x=add]'); await p.click('#ef-menu button:has-text("Kuantum")'); await p.waitForFunction(() => Lumen.efaiTab.state.doc && !Lumen.efaiTab.state.doc.loading); await say(p, 'Dalga fonksiyonu nedir?'); await idle(p);
  const c = sv.chats[0]; assert(c.attachment && /Kuantum/.test(c.attachment.name) && /\[p\.\d+\]/.test(c.attachment.text) && c.attachment.text.length <= 24000 && c.tier === 'fast', JSON.stringify(c).slice(0, 300));
  const cut = await p.evaluate(() => { const pages = Array.from({ length: 300 }, (_, i) => 'Sayfa metni ' + i + ' ' + 'sözcük '.repeat(300) + (i === 211 ? ' Zeynep feneri yaktı ve denize baktı.' : '')); const t = Lumen.efaiTab.passages({ pages }, [{ role: 'user', content: 'Zeynep feneri ne yaptı?' }]); return { n: t.length, hit: t.includes('Zeynep feneri yaktı') && t.includes('[p.212]') }; });
  assert(cut.n <= 23500 && cut.hit, JSON.stringify(cut)); await p.evaluate(() => Lumen.efaiTab.fresh()); await say(p, 'Merhaba'); await idle(p); assert(!sv.chats[1].attachment, 'a new conversation starts without it'); await ctx.close();
});

test('Efai tab: nothing is sent before permission, and refusing leaves the assistant inside books as it was', async ({ boot }) => {
  const sv = service(); const { ctx, p } = await start(boot, sv, { ls: {} }); await enter(p); await say(p, 'Merhaba'); await p.waitForSelector('#aic-sheet:not(.hidden)'); assert(/efeerzurum/.test(await p.textContent('#aic-prov')), 'names the service'); assert(!sv.chats.length && !sv.sessions, 'nothing sent');
  await p.click('#aic-no'); await idle(p); assert(await p.evaluate(() => Lumen.app.efaiCfg().mode) !== 'device' && !sv.chats.length, 'mode kept'); await p.click('.ef-err button'); await p.waitForSelector('#aic-sheet:not(.hidden)'); await p.click('#aic-yes'); await idle(p); assert(sv.chats.length === 1, 'sent after yes'); await ctx.close();
});

test('Efai tab: the event stream is read whole however it is cut, and the limits of the service are kept', async ({ boot }) => {
  const { ctx, p } = await start(boot, service());
  const r = await p.evaluate(() => { const raw = 'event: delta\r\ndata: {"text":"Işık"}\r\n\r\nevent: delta\ndata: {"text":" hızı\\n2"}\n\nevent: done\ndata: {}\n\n'; const outs = []; for (let k = 1; k < 9; k++) { let t = ''; const rd = Lumen.efaiWeb.reader((e, d) => { if (e === 'delta') t += d.text; }); for (let i = 0; i < raw.length; i += k) rd(raw.slice(i, i + k)); outs.push(t); }
    const f = Lumen.efaiWeb.fit(Array.from({ length: 60 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'x'.repeat(6000) }))); return { same: outs.every((t) => t === 'Işık hızı\n2'), n: f.length, sum: f.reduce((s, m) => s + m.content.length, 0), first: f[0].role, tier: [Lumen.efaiWeb.tierFor('auto', 'Merhaba'), Lumen.efaiWeb.tierFor('auto', 'İki algoritmayı karşılaştır'), Lumen.efaiWeb.tierFor('fast', 'kanıtla')].join() }; });
  assert(r.same && r.n <= 20 && r.sum <= 46000 && r.first === 'user' && r.tier === 'fast,deep,fast', JSON.stringify(r)); await ctx.close();
});

test('Efai tab: requests go through the Android side when it is there, piece by piece', async ({ boot }) => {
  const { ctx, p } = await start(boot, service()); const r = await p.evaluate(async () => {
    const calls = []; window.LumenNative = Object.assign(window.LumenNative || {}, { netOpen: (id, base, path, m, h, b) => { calls.push([base, path, m]); setTimeout(() => { Lumen._net(id, 'head', '200'); Lumen._net(id, 'data', '{"a":'); Lumen._net(id, 'data', '1}'); Lumen._net(id, 'end', ''); }, 5); return true; }, netCancel: (id) => { calls.push(['cancel']); } });
    const bits = []; const x = await Lumen.net.request({ base: 'efai', path: '/v1/x', onText: (t) => bits.push(t) }); LumenNative.netOpen = (id) => { setTimeout(() => Lumen._net(id, 'fail', 'offline'), 5); return true; }; let off = false; try { await Lumen.net.request({ base: 'efai', path: '/v1/x' }); } catch (e) { off = e.offline; }
    LumenNative.netOpen = () => true; const ac = new AbortController(); setTimeout(() => ac.abort(), 10); let ab = ''; try { await Lumen.net.request({ base: 'efai', path: '/v1/x', signal: ac.signal }); } catch (e) { ab = e.name; } return { x, bits, off, ab, calls }; });
  assert(r.x.status === 200 && r.x.text === '{"a":1}' && r.bits.length === 2 && r.off && r.ab === 'AbortError' && r.calls[1][0] === 'cancel', JSON.stringify(r)); await ctx.close();
});

test('Efai: the black hole comes from the Blender scene the site uses, whole and unchanged', async () => {
  const fs = require('fs'), path = require('path'), sha = (f) => require('crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex'), D = path.join(__dirname, '..', '..', 'web', 'assets', 'efai'), s = JSON.parse(fs.readFileSync(path.join(D, 'source.json'), 'utf8'));
  for (const [f, x] of Object.entries(s.files)) assert(sha(path.join(D, f)) === x.sha256, f + ' is the exported file'); assert(Object.keys(s.files).length === 3 && Object.values(s.files).reduce((a, x) => a + x.bytes, 0) < 200000, 'small');
  const site = path.join(__dirname, '..', '..', '..', 'efeerzurum-site'); if (fs.existsSync(path.join(site, 'blender', 'gargantua.blend'))) { assert(sha(path.join(site, 'blender', 'gargantua.blend')) === s.source_sha256, 'the scene changed: run tools/efai/export.py'); assert(sha(path.join(site, 'public', 'space', 'plasma.webp')) === s.files['plasma.webp'].sha256, 'the same plasma as the site'); }
});

test('Efai tab: the hole answers to waiting, to a written answer and to its end; a slow phone gets a lighter one', async ({ boot }) => {
  const sv = service(); const { ctx, p, errors } = await start(boot, sv); await enter(p); const on = (f, t) => p.waitForFunction(`(() => { const s = Lumen.efaiTab.sky; return !!(s && s.bh && (${f})); })()`, null, { timeout: t || 9000 }), is = (f) => p.evaluate(`(() => { const s = Lumen.efaiTab.sky; return !!(${f}); })()`); await on('s.running');
  assert(await is('s.wantAct === 0'), 'calm at rest'); sv.wait = 1200; await p.evaluate(() => { const w = Lumen.efaiSky.world; window.__f = 0; w.on((e) => { if (e === 'AI_RESPONSE_COMPLETED') window.__f = w.v.pulse; }); }); await say(p, 'Merhaba'); await on('s.bh.act > 0.3'); await idle(p); assert(await p.evaluate(() => window.__f >= 0.5), 'the end of an answer lights up'); await on("!s.running && Lumen.efaiSky.world.state === 'idle' && s.bh.act < 0.08", 20000);   // the picture that stays is a calm one
 
  await p.evaluate(() => Lumen.efaiTab.fresh()); await p.evaluate(() => { const s = Lumen.efaiTab.sky; for (let i = 0; i < 8 && s.level !== 'performance'; i++) s.slow(40); }); await on("s.level === 'performance' && s.bh.level === 'performance' && s.running"); const steps = await p.evaluate(() => { const s = Lumen.efaiTab.sky; let n = 0; while (!s.failed && n < 9) { s.slow(100); n++; } return n; }); assert(steps > 1 && steps < 5 && await is('!s.running && s.failed'), 'first fewer pictures and points, then the film ' + steps); assert(!errors.length, errors.join()); await ctx.close();
});

test('Efai tab: the black hole turns on the welcome screen only, and stands still with reduced motion', async ({ boot }) => {
  const sv = service(); const { ctx, p } = await start(boot, sv); await enter(p); const runs = (v, t) => p.waitForFunction((v) => { const s = Lumen.efaiTab.sky; return !!s && !!s.bh && s.running === v; }, v, { timeout: t || 9000 }); await runs(true);
  await say(p, 'Merhaba'); await idle(p); await runs(false, 15000); await p.evaluate(() => Lumen.efaiTab.fresh()); await runs(true);
  await p.evaluate(() => Lumen.hub.setTab('library')); await runs(false); await p.emulateMedia({ reducedMotion: 'reduce' }); await enter(p); await p.waitForFunction(() => document.getElementById('ef').classList.contains('has-bh')); await p.waitForTimeout(200);
  assert(!await p.evaluate(() => Lumen.efaiTab.sky.running), 'a still picture'); await ctx.close();
});

test('Efai in a book: "Who was this?" uses only the pages read so far, and the talk goes on in the Efai tab', async ({ boot }) => {
  const sv = service(); const { ctx, p, open } = await start(boot, sv); await open('Kuantum Fiziğine Giriş.pdf');
  const r = await p.evaluate(async () => { const idx = new Lumen.Efai.DocIndex(); ['Zeynep limana geldi ve feneri gördü.', 'Yağmur yağıyordu, kimse yoktu.', 'Zeynep aslında kaptanın kızıydı.'].forEach((t, i) => idx.addPage(i, t.repeat(3))); idx.finish(); const g = Lumen.app.chat.gather('Who is "Zeynep"?', idx, '', { upTo: 1, search: 'Zeynep' }); return { n: g.length, pages: g.map((x) => x.page), leak: g.some((x) => /kaptan/.test(x.text)) }; });
  assert(r.n && !r.leak && r.pages.every((x) => x <= 1), JSON.stringify(r));
  await p.evaluate(() => { const id = Lumen.app.current.id; Lumen.kv.setItem('lumen.chat.' + id, JSON.stringify([{ role: 'user', text: 'Bu ne?' }, { role: 'bot', text: 'Bir giriş kitabı.', pages: [1] }])); return Lumen.app.chat.open({ kind: 'doc' }); });
  await p.click('#ch-cont'); await p.waitForFunction(() => Lumen.efaiTab.state.on && Lumen.efaiTab.state.conv); assert(await p.evaluate(() => document.querySelectorAll('.ef-msg').length) === 2, 'the talk moved along');
  await say(p, 'Devam et'); await idle(p); assert(sv.chats[0].attachment && sv.chats[0].messages.length === 3, 'with the book at hand'); await ctx.close();
});
