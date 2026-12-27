/* v63: page changes without waiting. A page that comes on screen before its sharp picture is ready shows a quick small one at
 * once; the next page in the reading direction is drawn first; text layers wait until the pages hold still; pages far away give
 * their decoded pictures back to pdf.js; page colours (night, sepia...) are done with blend modes, checked here against the pixel
 * loop; the 3D book keeps a turning page free of texture uploads it does not need and never stalls the GPU per texture. */
const { test, assert } = require('../run');

test('page change: a far jump shows a quick picture at once, the sharp one follows; text layer comes when the page holds still', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'viewer' }); await open('pages40.pdf');
  await p.waitForFunction(() => Lumen.app.viewer.pages[0] && Lumen.app.viewer.pages[0].rendered, null, { timeout: 25000 });
  const seen = await p.evaluate(async () => {
    const v = Lumen.app.viewer, i = 30, pg = v.pages[i], log = []; v.goTo(i, false); const t0 = performance.now();
    while (performance.now() - t0 < 15000) {
      await new Promise((r) => requestAnimationFrame(r));
      const st = pg.canvas ? (pg.pre ? 'pre' : pg.rendered ? 'sharp' : '?') : 'none'; if (log[log.length - 1] !== st) log.push(st);
      if (st === 'sharp' && pg.textDone && pg.el.querySelector('.textLayer').firstChild) break;
    }
    return { log, text: !!pg.el.querySelector('.textLayer').firstChild, far: v.pages[0].canvas ? 'kept' : 'released', farText: v.pages[0].textDone };
  });
  assert(seen.log[0] === 'none' && seen.log.includes('pre') && seen.log[seen.log.length - 1] === 'sharp' && seen.log.indexOf('pre') < seen.log.indexOf('sharp'), 'quick picture first, then sharp: ' + seen.log.join(' > '));
  assert(seen.text, 'the text layer of the page on screen is built');
  assert(seen.far === 'released' && !seen.farText, 'a page far behind gives its picture and text back');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('page change: the next page in the reading direction is ready before it is reached; far pages are cleaned in pdf.js', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'viewer' }); await open('pages40.pdf');
  await p.waitForFunction(() => Lumen.app.viewer.pages[1] && Lumen.app.viewer.pages[1].rendered, null, { timeout: 25000 });
  const r = await p.evaluate(async () => {
    const v = Lumen.app.viewer, doc = v.api.doc, cleaned = new Set();
    for (let k = 1; k <= 40; k++) { const pg = await doc.getPage(k), c = pg.cleanup.bind(pg); pg.cleanup = (...a) => { cleaned.add(k - 1); return c(...a); }; }
    v.setLayout('single'); await new Promise((res) => setTimeout(res, 800)); const out = [];
    for (let i = 1; i <= 12; i++) {   // reading forward, one page a second
      v.goTo(i, false); await new Promise((res) => setTimeout(res, 1000)); const nx = v.pages[i + 1];
      out.push(!!(nx && nx.rendered));
    }
    v.goTo(11, false); await new Promise((res) => setTimeout(res, 300));
    const back = v.dir;
    return { readyNext: out.filter(Boolean).length, of: out.length, cleaned: [...cleaned].sort((a, b) => a - b), page0: !!v.pages[0].canvas, back };
  });
  assert(r.readyNext >= r.of - 1, 'the next page was sharp before the reader got there: ' + r.readyNext + '/' + r.of);
  assert(r.cleaned.includes(0) && !r.page0, 'page 1, now far behind, was released and cleaned in pdf.js: ' + JSON.stringify(r.cleaned));
  assert(r.back === -1, 'going back turns the reading direction round');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('page colours with blend modes match the pixel loop: text exact, paper tones exact, colours close; photos kept', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ mode: 'viewer' });
  const r = await p.evaluate(() => {
    const mk = () => { const c = document.createElement('canvas'); c.width = 600; c.height = 400; const g = c.getContext('2d');   // with alpha: grey letter edges; the coloured ones of Windows (ClearType) are no page of ours
      g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 400); g.fillStyle = '#333'; g.font = '18px serif'; for (let y = 30; y < 200; y += 22) g.fillText('Hücre zar protein enerji ölçüm gözlem', 10, y);
      const gr = g.createLinearGradient(0, 0, 600, 0); gr.addColorStop(0, '#e33'); gr.addColorStop(0.5, '#2a2'); gr.addColorStop(1, '#13f'); g.fillStyle = gr; g.fillRect(0, 220, 600, 60);
      g.fillStyle = '#c8a060'; g.fillRect(400, 300, 150, 80); return c; };
    const cmp = (a, b, y0, y1, x0 = 0, x1 = 600) => { const A = a.getContext('2d').getImageData(x0, y0, x1 - x0, y1 - y0).data, B = b.getContext('2d').getImageData(x0, y0, x1 - x0, y1 - y0).data; let mx = 0, sum = 0; for (let i = 0; i < A.length; i += 4) { const d = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])); mx = Math.max(mx, d); sum += d; } return { max: mx, mean: sum / (A.length / 4) }; };
    const opt = Lumen.pageTone.opt, out = {};
    for (const [th, ink] of [['night', null], ['oled', null], ['sepia', null], ['gray', null], ['paper', '#1a3c8a'], ['sepia', '#ffffff']]) {
      const a = mk(), b = mk(), photo = [[400, 300, 550, 380]]; opt.cpu = false; opt.pick = 'blend'; Lumen.pageTone(a, th, photo, ink); opt.cpu = true; Lumen.pageTone(b, th, photo, ink); opt.cpu = false;
      out[th + (ink || '')] = { text: cmp(a, b, 0, 200), colour: cmp(a, b, 220, 280), photo: cmp(a, b, 300, 380, 400, 550) };
    }
    const n = mk(); opt.pick = 'blend'; Lumen.pageTone(n, 'night', [[400, 300, 550, 380]], null); const ph = n.getContext('2d').getImageData(470, 340, 1, 1).data, bg = n.getContext('2d').getImageData(5, 395, 1, 1).data;
    opt.pick = ''; return { out, photoPx: [ph[0], ph[1], ph[2]], bgPx: [bg[0], bg[1], bg[2]] };
  });
  for (const [k, v] of Object.entries(r.out)) {
    assert(v.text.max <= 2, k + ': text the same as the pixel loop ' + JSON.stringify(v.text));
    assert(v.photo.max <= 2, k + ': photo area the same ' + JSON.stringify(v.photo));
    assert(/night|oled/.test(k) ? v.colour.mean < 25 : v.colour.max <= 2, k + ': colours ' + JSON.stringify(v.colour));
  }
  assert(Math.abs(r.photoPx[0] - 180) < 6 && Math.abs(r.photoPx[2] - 86) < 6, 'night: the photo is only dimmed ' + r.photoPx);
  assert(r.bgPx.every((c) => c < 20), 'night: white paper becomes the dark background ' + r.bgPx);
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('page colours: the quicker way is timed on the device and kept; night pages show at once with their photo areas read once', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'viewer' }); await open('pages40.pdf');
  await p.waitForFunction(() => Lumen.app.viewer.pages[0] && Lumen.app.viewer.pages[0].rendered, null, { timeout: 25000 });
  const r = await p.evaluate(async () => {
    const v = Lumen.app.viewer, opt = Lumen.pageTone.opt; opt.pick = ''; opt.cal.blend = []; opt.cal.cpu = [];
    const ops = new Map(), doc = v.api.doc; for (let k = 1; k <= 6; k++) { const pg = await doc.getPage(k), f = pg.getOperatorList.bind(pg); pg.getOperatorList = (...a) => { ops.set(k, (ops.get(k) || 0) + 1); return f(...a); }; }
    v.setTheme('night'); const t0 = performance.now(); await new Promise((res) => setTimeout(res, 300));
    while (!(v.pages[0].rendered && v.pages[0].theme.startsWith('night')) && performance.now() - t0 < 20000) await new Promise((res) => setTimeout(res, 50));
    v.setTheme('sepia'); await new Promise((res) => setTimeout(res, 1500)); v.setTheme('night'); await new Promise((res) => setTimeout(res, 2500));
    for (let k = 0; k < 6; k++) { const c = document.createElement('canvas'); c.width = 800; c.height = 1000; const g = c.getContext('2d', { alpha: false }); g.fillStyle = '#fff'; g.fillRect(0, 0, 800, 1000); Lumen.pageTone(c, 'sepia', null, null); }   // phone-sized pages
    return { pick: opt.pick, cal: [opt.cal.blend.length, opt.cal.cpu.length], ops: [...ops.values()], themed: v.pages[0].theme };
  });
  assert(r.pick === 'blend' || r.pick === 'cpu', 'a way was chosen after timing both: ' + JSON.stringify(r));
  assert(r.cal[0] >= 3 && r.cal[1] >= 3, 'both ways were timed ' + r.cal);
  assert(r.ops.every((n) => n === 1), 'photo areas are read once per page, not on every redraw: ' + r.ops);
  assert(r.themed.startsWith('night'), 'night tone applied');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('3D book: a jump shows a quick picture first; textures do not go up during a turn unless the turn shows them; no GPU stall per texture', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'book' }); await open('pages40.pdf');
  await p.waitForFunction(() => Lumen.app.mode === 'book' && Lumen.app.active().tex.size >= 2, null, { timeout: 30000 });
  const r = await p.evaluate(async () => {
    const R = Lumen.app.active(), gl = R.engine.gl, gp = gl.getParameter.bind(gl); let asks = 0; gl.getParameter = (...a) => { asks++; return gp(...a); };
    const placed = [], pl = R._place.bind(R); R._place = (i, c) => { placed.push({ i, h: c.height, turning: R.curl.active, shows: R._showsNow(i) }); return pl(i, c); };
    R.targetH = () => 1600;   // a phone-sized page, bigger than the quick picture
    R.goTo(24); const vis = R.visiblePages()[0], t0 = performance.now();
    while (performance.now() - t0 < 20000) { await new Promise((res) => setTimeout(res, 30)); const t = R.tex.get(vis); if (t && t.h >= 1280) break; }
    const first = placed.filter((x) => x.i === vis).map((x) => x.h);
    for (let k = 0; k < 4; k++) { R.go(true); await new Promise((res) => setTimeout(res, 1400)); }
    await new Promise((res) => setTimeout(res, 3000));
    return { first, bad: placed.filter((x) => x.turning && !x.shows).length, placed: placed.length, asks, held: R.held.length };
  });
  assert(r.first.length >= 2 && r.first[0] <= 600 && r.first[r.first.length - 1] >= 1280, 'quick picture, then the sharp one: ' + r.first);
  assert(r.bad === 0 && r.placed > 4, 'no texture for an unseen page was uploaded while a page turned: ' + JSON.stringify(r));
  assert(r.asks === 0, 'uploading textures asked the GPU nothing (no wait for it): ' + r.asks);
  assert(r.held === 0, 'textures held during turns went up afterwards');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
