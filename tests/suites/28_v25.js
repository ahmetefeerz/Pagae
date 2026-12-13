/* Pagae 2.5: desk themes baked in Blender (experimental/blender-pipeline) and the Efai context upgrade
 * (neighbouring pages, the last exchange for follow-ups, speed kept only on the phone). */
const { test, assert } = require('../run');
const fs = require('fs'), path = require('path');

const PDF = 'Kuantum Fiziğine Giriş.pdf';
const DESKS = ['desk-walnut', 'desk-oak', 'desk-espresso', 'desk-matte', 'desk-marble', 'desk-neutral'];

function aiStub(log) {
  return async (route) => {
    const r = route.request(); if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    const body = JSON.parse(r.postData() || '{}'); log.push({ body });
    const text = 'Stub answer ' + log.length + ' [p.1]';
    if (body.stream) return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' }, body: `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n` });
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ choices: [{ message: { content: text } }] }) });
  };
}

test('V25: every desk theme has its picture in the app, small enough for the APK, and the old themes are all still there', async ({ boot }) => {
  for (const id of DESKS) {
    const f = path.join(__dirname, '..', '..', 'web', 'assets', 'desk', id.slice(5) + '.webp');
    assert(fs.existsSync(f), 'picture for ' + id); const n = fs.statSync(f).size; assert(n > 1000 && n < 150000, id + ' size ' + n);
    assert(fs.readFileSync(f).slice(8, 12).toString() === 'WEBP', id + ' is a WebP file');
  }
  const { ctx, p, errors } = await boot({ lang: 'en' });
  const ids = await p.evaluate(() => Lumen.THEMES.map((t) => t.id + (t.desk ? ':d' : '')));
  for (const id of ['walnut', 'midnight', 'forest', 'rosewood', 'slate', 'parchment', 'ocean', 'neon']) assert(ids.includes(id), 'gradient theme kept: ' + id);
  for (const id of DESKS) assert(ids.includes(id + ':d'), 'desk theme: ' + id);
  assert(await p.evaluate(() => Lumen.THEME_DEFAULT.id) === 'walnut', 'the default stays the same');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('V25: choosing a desk theme puts its picture behind the book; the swatch shows it; going back to a colour theme removes it', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ lang: 'en' }); await open(PDF);
  const has3d = await p.evaluate(() => !!(Lumen.app.reader && Lumen.app.reader.engine));
  if (has3d) {
    await p.evaluate(() => document.querySelector('#btn-settings').click()); await p.waitForTimeout(300);
    const sw = await p.evaluate(() => { const b = document.querySelector('#themes [data-theme="desk-marble"] .pv'); return b ? b.style.backgroundImage : ''; });
    assert(/assets\/desk\/marble\.webp/.test(sw), 'swatch shows the desk: ' + sw);
    await p.evaluate(() => document.querySelector('#themes [data-theme="desk-marble"]').click());
    await p.waitForFunction(() => Lumen.app.reader.engine.theme.id === 'desk-marble' && !!Lumen.app.reader.engine.bgTex, null, { timeout: 5000 });
    const e = await p.evaluate(() => ({ asp: Lumen.app.reader.engine.bgAspect, dim: Lumen.app.reader.engine.theme.dim, saved: Lumen.app.store.get('theme', '') }));
    assert(e.asp === 1 && e.dim < 0.3 && e.saved === 'desk-marble', 'desk picture loaded and saved ' + JSON.stringify(e));
    await p.evaluate(() => document.querySelector('#themes [data-theme="forest"]').click());
    await p.waitForFunction(() => Lumen.app.reader.engine.theme.id === 'forest', null, { timeout: 5000 });
    assert(await p.evaluate(() => Lumen.app.reader.engine.bgTex === null), 'colour theme has no picture');
  } else {
    // the scrolling viewer opens first on some setups: the theme is still saved and is used when 3D Book Mode opens
    const ok = await p.evaluate(async () => { const t = Lumen.THEMES.find((x) => x.id === 'desk-oak'); const b = await Lumen.deskPicture(t); const r = !!b && b.width === 1024 && b.height === 1024; if (b && b.close) b.close(); return r; });
    assert(ok, 'the desk picture decodes to 1024 x 1024');
  }
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('V25: when a desk picture cannot be loaded the theme still applies with its colours (the old look is the fallback)', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ lang: 'en' });
  await p.route(/assets\/desk\//, (r) => r.fulfill({ status: 404, body: '' }));
  const none = await p.evaluate(async () => Lumen.deskPicture(Lumen.THEMES.find((x) => x.id === 'desk-walnut')));
  assert(none === null, 'no picture: null, no exception');
  await open(PDF);
  if (await p.evaluate(() => !!(Lumen.app.reader && Lumen.app.reader.engine))) {
    await p.evaluate(() => { document.querySelector('#btn-settings').click(); document.querySelector('#themes [data-theme="desk-walnut"]').click(); });
    await p.waitForFunction(() => Lumen.app.reader.engine.theme.id === 'desk-walnut', null, { timeout: 5000 });
    assert(await p.evaluate(() => Lumen.app.reader.engine.bgTex === null), 'gradient fallback');
  }
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('V25: the native 3D book gets the desk picture of a built-in desk theme as a WebP data URL before it opens', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ lang: 'en' });
  const r = await p.evaluate(async () => {
    const got = []; window.LumenNative = Object.assign(window.LumenNative || {}, { nativeBookBg: (u, d) => got.push([String(u).slice(0, 23), d, String(u).length]) });
    Lumen.app.store.set('theme', 'desk-espresso');
    const t = Lumen.THEMES.find((x) => x.id === 'desk-espresso'), res = await fetch(t.desk), b = await res.blob();
    return { type: b.type || 'image/webp', n: b.size, hasHook: typeof window.LumenNative.nativeBookBg === 'function' };
  });
  assert(r.hasHook && r.n > 1000, 'desk picture served ' + JSON.stringify(r));
  const d = await p.evaluate(async () => { const x = await Lumen.nativeShell.deskPicture(Lumen.THEMES.find((t) => t.id === 'desk-espresso')); return x && { head: x.url.slice(0, 23), n: x.url.length, dim: x.dim }; });
  assert(d && d.head === 'data:image/webp;base64,' && d.n > 1000 && d.n < 4000000 && d.dim === 0.12, 'desk picture as a WebP data URL the native side accepts: ' + JSON.stringify(d));
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'web', 'js', 'nativeshell.js'), 'utf8');
  assert(/deskPicture\(desk\)\.then/.test(src) && /data:image\\\/\(webp\|jpeg\|png\)/.test(src), 'openBook sends desk pictures, only as an image data URL');
  const kt = fs.readFileSync(path.join(__dirname, '..', '..', 'android', 'app', 'src', 'main', 'kotlin', 'com', 'ahmetefe', 'lumen', 'MainActivity.kt'), 'utf8');
  assert(/webp/.test(kt.slice(kt.indexOf('fun nativeBookBg'), kt.indexOf('fun nativeBookBg') + 1500)), 'the Android side accepts WebP');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('V25: Efai "this page" sends the page plus the end of the page before and the start of the next, marked as context only', async ({ boot }) => {
  const log = []; const { ctx, p, errors, open } = await boot({ ai: aiStub(log), ls: { 'lumen.aiok': '1' } }); await open(PDF);
  await p.evaluate(() => { const a = Lumen.app; if (a.mode === 'viewer') a.viewer.goTo(2, true); else if (a.reader) a.reader.goTo(2); }); await p.waitForTimeout(900);
  const cur = await p.evaluate(() => { const c = Lumen.app.active(); return c && c.visiblePages ? c.visiblePages()[0] : 0; });
  await p.evaluate(() => Lumen.app.chat.open()); await p.waitForTimeout(200);
  await p.click('#ch-quick button[data-a="summary"]'); await p.waitForTimeout(1500);
  assert(log.length === 1, 'one call, got ' + log.length);
  const u = log[0].body.messages.slice(-1)[0].content, pg = cur + 1;
  assert(new RegExp('\\[p\\.' + pg + '\\] ').test(u), 'the page itself: p.' + pg + ' ' + u.slice(0, 120));
  if (cur > 0) assert(new RegExp('\\[p\\.' + (pg - 1) + '\\] \\(context only\\)').test(u), 'end of the previous page');
  assert(new RegExp('\\[p\\.' + (pg + 1) + '\\] \\(context only\\)').test(u), 'start of the next page');
  assert(/context only/.test(log[0].body.messages[0].content), 'the system prompt explains context-only parts');
  assert(u.length < 12000, 'still bounded: ' + u.length);
  // a follow-up carries the last question and answer, so "shorter" knows what it refers to
  await p.click('#ch-quick button[data-a="simplify"]'); await p.waitForTimeout(1500);
  const m = log[1].body.messages; assert(m.length === 4 && m[1].role === 'user' && m[2].role === 'assistant' && /Stub answer 1/.test(m[2].content), 'prior pair sent: ' + m.map((x) => x.role).join(','));
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('V25: Efai speed is measured on the phone only and shown in Settings; Clear empties it', async ({ boot }) => {
  const log = []; const { ctx, p, errors } = await boot({ ai: aiStub(log), ls: { 'lumen.aiok': '1' }, lang: 'en' });
  await p.evaluate(async () => { for (let i = 0; i < 3; i++) await Lumen.Efai.groqChat({ model: 'openai/gpt-oss-20b', system: 's', messages: [{ role: 'user', content: 'q' + i }], onDelta: () => {} }); });
  const s = await p.evaluate(() => Lumen.Efai.usage.summary());
  assert(s.calls === 3 && s.ok === 3 && s.failed === 0 && s.p50 >= 0 && s.p95 >= s.p50 && s.tokIn > 0, 'summary ' + JSON.stringify(s));
  const rec = await p.evaluate(() => Lumen.Efai.usage.all()[0]); assert(!('q0' in rec) && !JSON.stringify(rec).includes('q0'), 'no question text is kept');
  await p.evaluate(() => document.querySelector('#btn-settings').click()); await p.waitForTimeout(300);
  const t = await p.evaluate(() => ({ hid: document.getElementById('e-usage').classList.contains('hidden'), t: document.getElementById('e-usage-t').textContent }));
  assert(!t.hid && /3 answers/.test(t.t) && /Kept only on this phone/.test(t.t), 'shown: ' + JSON.stringify(t));
  await p.evaluate(() => document.getElementById('e-usage-clear').click());
  assert(await p.evaluate(() => Lumen.Efai.usage.all().length === 0 && document.getElementById('e-usage').classList.contains('hidden')), 'cleared');
  // a failed call is recorded as failed, and an aborted one is not recorded
  await p.route(/vercel\.app/, (r) => r.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  await p.evaluate(async () => { try { await Lumen.Efai.groqChat({ model: 'openai/gpt-oss-20b', system: 's', messages: [{ role: 'user', content: 'x' }] }); } catch (e) { /* expected */ } });
  assert(await p.evaluate(() => Lumen.Efai.usage.summary().failed) === 1, 'failure counted');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('V25: every new line is translated in all 12 languages', async () => {
  global.window = global.window || {}; window.Lumen = window.Lumen || {}; global.Lumen = window.Lumen;
  const C = ['tr', 'de', 'fr', 'es', 'pt', 'it', 'ru', 'ar', 'zh', 'ja', 'ko', 'hi'];
  for (const c of C) { delete require.cache[require.resolve('../../web/js/i18n/' + c + '.js')]; require('../../web/js/i18n/' + c + '.js'); }
  const d = window.Lumen.i18nData, keys = ['Walnut Desk', 'Oak Desk', 'Espresso Desk', 'Black Matte Desk', 'White Marble', 'Linen Desk', 'Clear', 'On this phone: {0} answers, usually {1} s (slowest {2} s), first words after {3} s. Kept only on this phone.'];
  const miss = []; for (const c of C) for (const k of keys) { const v = d[c] && d[c][k]; if (!v || (k.includes('{3}') && !/\{0\}.*\{1\}.*\{2\}.*\{3\}|\{3\}/.test(v))) miss.push(c + ':' + k.slice(0, 20)); }
  assert(!miss.length, 'missing ' + miss.join(', '));
});
