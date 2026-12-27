/* Faz 5: bottom navigation, home, workspaces, study tab, tablet rail. */
const { test, assert } = require('../run');
test('bottom navigation: home shows continue reading and workspaces; library tab unchanged', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await open('Kuantum Fiziğine Giriş.pdf');
  await p.evaluate(() => { Lumen.app.viewer.goTo(3, false); }); await p.waitForTimeout(900); await p.evaluate(() => document.getElementById('v-back').click()); await p.waitForTimeout(800);
  assert(await p.isVisible('#bnav'), 'nav visible'); assert(await p.isVisible('#shelf'), 'library first');
  await p.click('#bnav button[data-t="home"]'); await p.waitForSelector('.hb-hero');
  assert(!(await p.isVisible('#shelf')), 'shelf hidden on home'); assert(/Kuantum/.test(await p.textContent('#hub')), 'continue reading');
  await p.click('#hub [data-go="newws"]'); await p.fill('#pr-in', 'Fizik'); await p.click('#pr-yes'); await p.waitForSelector('#hub [data-ws="Fizik"]');
  await p.click('#hub [data-ws="Fizik"]'); assert(await p.isVisible('#ws-bar'), 'workspace bar'); assert(/Fizik/.test(await p.textContent('#ws-bar')), 'name');
  await p.click('#bnav button[data-t="home"]'); await p.click('#hub .hb-due'); await p.waitForTimeout(400); assert(/Çalışma|Study/.test(await p.textContent('#hub h1')), 'study tab');
  await p.click('#bnav button[data-t="library"]'); assert(await p.isVisible('#shelf'), 'back to library');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
test('tablet width turns the bar into a side rail', async ({ browser, port }) => {
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 } }); const p = await ctx.newPage();
  await p.addInitScript(() => { localStorage.setItem('lumen.onboard', '{"v":1,"done":true}'); localStorage.setItem('lumen.guide', '1'); });
  await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForSelector('#bnav');
  const r = await p.evaluate(() => { const b = document.getElementById('bnav').getBoundingClientRect(); return { w: b.width, h: b.height }; }); assert(r.w < 120 && r.h > 600, 'rail ' + JSON.stringify(r)); await ctx.close();
});
