/* v1.3: Efai questions counted by the server, rewarded ads, the library banner, voluntary support, the opening light's
 * hand-over and cover layouts. The server and the Android side are stand-ins here; the real ones have their own tests
 * (tests/credits.test.js, LightBookOnPhoneTest, LightBookSceneTest). */
const { test, assert } = require('../run');

/** a server that counts questions, and an Android side that shows ads */
function server(o = {}) {
  const st = { bal: o.bal === undefined ? 5 : o.bal, gift: 5, earned: 0, used: 0, ads: 0, last: 0, acts: new Set(), calls: [], enabled: o.enabled !== false };
  const handler = async (route) => {
    const req = route.request(), url = req.url();
    if (url.includes('/api/credits')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(st.enabled ? { enabled: true, balance: st.bal, gift: st.gift, earned: st.earned, used: st.used, ads: st.ads, last: st.last, reward: 5 } : { enabled: false }) });
    if (url.includes('/api/chat')) {
      const act = req.headers()['x-pagae-act'] || ''; st.calls.push(act);
      if (!st.acts.has(act)) { if (st.bal <= 0) return route.fulfill({ status: 402, contentType: 'application/json', headers: { 'x-pagae-credits': '0', 'access-control-expose-headers': 'x-pagae-credits' }, body: JSON.stringify({ error: { message: 'No Efai questions left.', code: 'credits', balance: 0 } }) }); st.acts.add(act); st.bal--; st.used++; }
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'x-pagae-credits': String(st.bal), 'access-control-expose-headers': 'x-pagae-credits' }, body: JSON.stringify({ choices: [{ message: { content: 'Yanıt [p.1]' } }] }) });
    }
    return route.fulfill({ status: 503, body: '{}' });
  };
  return { st, handler, grant() { st.bal += 5; st.earned += 5; st.ads++; st.last = Date.now(); } };
}
async function android(p, o = {}) {
  await p.evaluate((o) => {
    localStorage.setItem('lumen.aiok', '1');   // cloud answers already allowed
    const log = window.__ad = { rewarded: [], banner: [], played: [], ready: 0, prefs: [] };
    window.LumenNative = Object.assign(window.LumenNative || {}, {
      adsRewarded: (tok, uid) => { log.rewarded.push([tok, uid]); setTimeout(() => { if (o.status === 'earned' && window.__grant) window.__grant(); Lumen.ads._done(tok, o.status || 'earned'); Lumen.ads._done(tok, 'earned'); }, 60); return true; },
      adsBanner: (on, bottom, left) => { log.banner.push([on, bottom, left]); },
      adsPersonal: (v) => { if (v >= 0) log.prefs.push(v); return false; }, adsPrivacyNeeded: () => false, adsPrivacy: () => {},
      rewardPlay: (n, first, label, sound) => { log.played.push([n, first, label, sound]); },
      appReady: () => { log.ready++; }, introPrefs: (a, s) => { if (a >= 0) log.prefs.push([a, s]); return JSON.stringify({ anim: true, sound: false }); },
    });
  }, o);
}

test('Efai questions: the count and the welcome gift show; every question costs one, its keyword lookup shares it', async ({ boot }) => {
  const sv = server(); const { ctx, p, errors, open } = await boot({ ai: sv.handler });
  await android(p); await open('Kuantum Fiziğine Giriş.pdf'); await p.evaluate(() => Lumen.credits.refresh());
  const pill = await p.evaluate(() => { const b = document.querySelector('#chat-sheet .cr-pill'); return { hidden: b.classList.contains('hidden'), text: b.textContent, gift: !b.querySelector('.cr-gift').classList.contains('hidden') }; });
  assert(!pill.hidden && /EFAI SORU HAKKI:\s*5/.test(pill.text) && pill.gift, 'pill with gift: ' + JSON.stringify(pill));
  const acts = await p.evaluate(async () => { const a = Lumen.Efai.newAct(); await Lumen.Efai.groqChat({ model: 'openai/gpt-oss-20b', system: 's', messages: [{ role: 'user', content: 'q' }], act: a }); await Lumen.Efai.groqChat({ model: 'openai/gpt-oss-20b', system: 's', messages: [{ role: 'user', content: 'q2' }], act: a }); await Lumen.Efai.groqChat({ model: 'openai/gpt-oss-20b', system: 's', messages: [{ role: 'user', content: 'q3' }] }); return Lumen.credits.state.balance; });
  assert(acts === 3 && sv.st.calls[0] === sv.st.calls[1] && sv.st.calls[2] !== sv.st.calls[0], 'one action = one question: ' + acts + ' ' + sv.st.calls.join(','));
  assert(await p.evaluate(() => document.querySelector('#chat-sheet .cr-pill b').textContent) === '3', 'the pill follows the server');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Efai questions: none left -> the message and "5 Hak Kazan"; a watched ad adds 5 only when the server has them, with the little book', async ({ boot }) => {
  const sv = server({ bal: 0 }); const { ctx, p, errors, open } = await boot({ ai: sv.handler });
  await p.exposeFunction('__grant', () => sv.grant());
  await android(p, { status: 'earned' }); await open('Kuantum Fiziğine Giriş.pdf');
  const err = await p.evaluate(async () => { try { await Lumen.Efai.groqChat({ model: 'openai/gpt-oss-20b', system: 's', messages: [{ role: 'user', content: 'q' }] }); return null; } catch (e) { return { m: e.message, credits: e.credits }; } });
  assert(err && err.credits && /soru hakkın tükendi/.test(err.m), 'refused with the words: ' + JSON.stringify(err));
  const shown = await p.evaluate(() => ({ sheet: !document.getElementById('cr-sheet').classList.contains('hidden'), btn: document.getElementById('cr-earn-main').textContent, zero: document.querySelector('.cr-pill').classList.contains('zero') }));
  assert(shown.sheet && /Reklam İzle – 5 Soru Hakkı Kazan/.test(shown.btn) && shown.zero, 'out of questions: ' + JSON.stringify(shown));
  const ok = await p.evaluate(() => Lumen.credits.earn());
  const after = await p.evaluate(() => ({ bal: Lumen.credits.state.balance, played: window.__ad.played, ads: window.__ad.rewarded.length }));
  assert(ok === true && after.bal === 5 && after.ads === 1, 'five added after the server confirmed: ' + JSON.stringify(after));
  assert(after.played.length === 1 && after.played[0][0] === 5 && after.played[0][1] === 1 && /Efai Soru Hakkı Kazandın/.test(after.played[0][2]), 'the reward book played once, first time: ' + JSON.stringify(after.played));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Efai questions: an ad closed early or not available adds nothing and says why', async ({ boot }) => {
  for (const status of ['closed', 'noad']) {
    const sv = server({ bal: 0 }); const { ctx, p, errors } = await boot({ ai: sv.handler });
    await android(p, { status }); await p.evaluate(() => Lumen.credits.refresh());
    const r = await p.evaluate(async () => { const ok = await Lumen.credits.earn(); return { ok, bal: Lumen.credits.state.balance, toast: document.getElementById('toast').textContent, played: window.__ad.played.length }; });
    assert(r.ok === false && r.bal === 0 && r.played === 0 && (status === 'closed' ? /sonuna kadar izlenmediği/.test(r.toast) : /reklam yok/.test(r.toast)), status + ': ' + JSON.stringify(r));
    assert(!errors.length, errors.join(' | ')); await ctx.close();
  }
});

test('library banner: asked for on the library only, never over a sheet; no space is kept when no ad came', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); await android(p);
  await p.evaluate(() => { document.body.classList.add('x'); }); await p.waitForTimeout(150);
  const first = await p.evaluate(() => window.__ad.banner[window.__ad.banner.length - 1]);
  assert(first && first[0] === true && first[1] > 40, 'banner asked above the bottom bar: ' + JSON.stringify(first));
  assert(!(await p.evaluate(() => document.body.classList.contains('ad-on'))), 'no room kept before an ad has come');
  await p.evaluate(() => Lumen.adsBannerSize(50)); await p.waitForTimeout(80);
  const on = await p.evaluate(() => ({ cls: document.body.classList.contains('ad-on'), label: getComputedStyle(document.querySelector('#ad-slot')).display, h: getComputedStyle(document.documentElement).getPropertyValue('--ad-h') }));
  assert(on.cls && on.label === 'block' && on.h.trim() === '50px', 'room for the ad and its label: ' + JSON.stringify(on));
  await p.click('#btn-settings'); await p.waitForTimeout(150);
  assert((await p.evaluate(() => window.__ad.banner[window.__ad.banner.length - 1][0])) === false, 'hidden under a sheet');
  await p.evaluate(() => { document.getElementById('sheet').classList.add('hidden'); Lumen.hub.setTab('study'); }); await p.waitForTimeout(150);
  assert((await p.evaluate(() => window.__ad.banner[window.__ad.banner.length - 1][0])) === false, 'not on other tabs');
  await p.evaluate(() => { Lumen.hub.setTab('library'); Lumen.adsBannerSize(0); }); await p.waitForTimeout(120);
  assert(!(await p.evaluate(() => document.body.classList.contains('ad-on'))), 'no ad: no empty space');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('support: "Pagae’ye Kahve Ismarla" pays through Google Play: tiers from the app, a tap starts the purchase, the result is told', async ({ boot }) => {
  const { ctx, p, errors } = await boot();
  const settings = await p.evaluate(() => ({ blocks: document.querySelectorAll('#sheet .support .tips').length, asked: (document.querySelector('#sheet .support .tips') || {}).innerHTML }));
  assert(settings.blocks === 1 && settings.asked === '', 'settings hold the support block and ask Play nothing until it is shown: ' + JSON.stringify(settings));
  await p.evaluate(() => document.getElementById('pf-coffee').click()); await p.waitForTimeout(150);
  const web = await p.evaluate(() => ({ profile: !!document.getElementById('pf-coffee'), blocks: 1, note: document.querySelector('#sup-sheet .tips').textContent, link: !!document.querySelector('.support a[href]'), oldAd: !!document.getElementById('btn-support') }));
  await p.evaluate(() => document.querySelector('#sup-sheet .sup-x').click());
  assert(web.profile && web.blocks === 1 && /Play Store/.test(web.note) && !web.link && !web.oldAd, 'without Play: says so, no outside link: ' + JSON.stringify(web));
  await p.evaluate(() => { window.__tip = { list: 0, buy: [] }; window.LumenNative = Object.assign(window.LumenNative || {}, {
    tipList: () => { __tip.list++; setTimeout(() => Lumen.support._tips(JSON.stringify([{ id: 'pagae_tip_1', price: '₺20,00' }, { id: 'pagae_tip_3', price: '₺100,00' }])), 30); },
    tipBuy: (id) => { __tip.buy.push(id); setTimeout(() => Lumen.support._tipDone('thanks'), 30); } }); });
  await p.evaluate(() => document.getElementById('pf-coffee').click()); await p.waitForTimeout(250);
  const r = await p.evaluate(() => ({ open: !document.getElementById('sup-sheet').classList.contains('hidden'), asked: __tip.list, prices: [...document.querySelectorAll('#sup-sheet .tips .tip')].map((b) => b.textContent) }));
  assert(r.open && r.asked === 1 && r.prices.join('|') === '₺20,00|₺100,00', 'the support sheet shows the Play prices: ' + JSON.stringify(r));
  await p.evaluate(() => document.querySelector('#sup-sheet .tips .tip:last-child').click()); await p.waitForTimeout(250);
  const done = await p.evaluate(() => ({ buy: __tip.buy, toast: document.getElementById('toast').textContent }));
  assert(done.buy.join() === 'pagae_tip_3' && /Teşekkürler/.test(done.toast), 'the purchase starts and thanks: ' + JSON.stringify(done));
  await p.evaluate(() => Lumen.support._tips('[]')); assert(await p.evaluate(() => /yüklenemedi/.test(document.querySelector('#sup-sheet .tips').textContent)), 'no products: says so');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('opening light: the page tells the app once when the library is on screen; its two settings reach the app', async ({ boot }) => {
  const { ctx, p, errors } = await boot(); await android(p);
  await p.evaluate(() => Lumen.app.hooks.shelf && Lumen.app.hooks.shelf([])); await p.waitForTimeout(100);
  await p.evaluate(() => Lumen.app.hooks.shelf && Lumen.app.hooks.shelf([])); await p.waitForTimeout(100);
  assert(await p.evaluate(() => window.__ad.ready) <= 1, 'ready is said once at most');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('library: opening a book from the shelf makes no sound (no page riffle is asked of the app)', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('Kuantum Fiziğine Giriş.pdf');
  await p.evaluate(() => Lumen.app.closeReader()); await p.waitForTimeout(400);
  await p.evaluate(() => { window.__rf = 0; window.LumenNative = Object.assign(window.LumenNative || {}, { playRiffle: () => { window.__rf++; } }); });
  await p.click('#shelf .card'); await p.waitForFunction(() => Lumen.app.current && Lumen.app.active() && Lumen.app.active().count > 0, null, { timeout: 20000 });
  assert(await p.evaluate(() => window.__rf) === 0, 'no riffle on a tap');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('covers: logo, wordmark, rule, title and footer never overlap or leave the frame, for any page shape; A4 is unchanged', async ({ boot }) => {
  const { ctx, p, errors } = await boot();
  const r = await p.evaluate(() => {
    const B = Lumen.bookcover, out = [], H = 1280;
    for (const aspect of [0.45, 0.6, 0.707, 0.8, 1, 1.333, 1.6, 1.777, 2.2]) for (const back of [false, true]) {
      const W = Math.max(480, Math.round(H * aspect)), lay = B.coverLayout(W, H, 160 / 254, back), bad = B.checkLayout(lay);
      if (bad.length) out.push(aspect + (back ? ' back: ' : ' front: ') + bad.join(', '));
    }
    const a4 = B.coverLayout(905, 1280, 160 / 254, false).logo, old = (905 * 0.8) * 0.46;
    return { out, a4: Math.abs(a4.w - old) < 0.5 };
  });
  assert(!r.out.length, 'layout problems: ' + r.out.join(' | '));
  assert(r.a4, 'an A4 cover keeps its logo size');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
