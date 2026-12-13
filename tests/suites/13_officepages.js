/* v62: Word / Excel / PowerPoint as Pagae pages (laid out by the phone, stubbed here with a real PDF), zoom that stays where
 * the fingers are, the 3D book for Office files, the correction screen door and the simple view as a fallback. */
const { test, assert } = require('../run');

/** a phone that lays Office files out: the pages are a real PDF from the app's own guides */
async function stubPhone(p, o = {}) {
  await p.evaluate((o) => {
    const st = window.__op = { up: {}, starts: [], edits: [], urls: 0 };
    window.LumenNative = Object.assign(window.LumenNative || {}, {
      officeBegin: (t) => { const id = 'U' + Object.keys(st.up).length; st.up[id] = { t, n: 0 }; return id; },
      officeChunk: (id, b64) => { if (!st.up[id]) return false; st.up[id].n += atob(b64).length; return true; },
      officeEnd: (id, size) => (st.up[id] && st.up[id].n === size ? '/cache/office/' + id + '.' + st.up[id].t : ''),
      officePagesUrl: (key) => { st.urls++; return st.made && st.made[key] ? st.made[key] : ''; },
      officePagesStart: (path, key) => { st.starts.push([path, key]); setTimeout(() => { if (o.fail) Lumen.officePagesDone(key, '', 'IOException'); else { (st.made = st.made || {})[key] = '/guide/guide_en.pdf'; Lumen.officePagesDone(key, '/guide/guide_en.pdf', ''); } }, 120); return true; },
      officeEdit: (path, title, lang) => { st.edits.push([path, title, lang]); return true; },
    });
  }, o);
}

test('Office as pages: DOCX opens in the PDF viewer, zooms, and the second open needs no new layout', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await stubPhone(p); await open('rapor.docx');
  await p.waitForFunction(() => Lumen.app.mode === 'viewer' && Lumen.app.viewer && Lumen.app.viewer.pages && Lumen.app.viewer.pages.length > 0, null, { timeout: 20000 });
  const st = await p.evaluate(() => ({ starts: window.__op.starts.length, key: window.__op.starts[0][1], path: window.__op.starts[0][0], type: Lumen.app.active().src.type, rec: Lumen.app.current.type, count: Lumen.app.current.count, pages: Lumen.app.viewer.pages.length }));
  assert(st.starts === 1 && /^b[A-Za-z0-9_-]+-\d+$/.test(st.key) && /\.docx$/.test(st.path), 'one layout of the docx: ' + JSON.stringify(st));
  assert(st.type === 'pdf' && st.rec === 'docx' && st.count === st.pages, 'pages shown, record stays docx: ' + JSON.stringify(st));
  // zoom keeps the point under the fingers in place (the page drift after a pinch)
  const z = await p.evaluate(async () => { const v = Lumen.app.viewer, r = v.scroll.getBoundingClientRect(), cx = r.left + r.width * 0.7, cy = r.top + r.height * 0.6;
    const a = v._anchor(cx, cy); v.setZoom(2.2, cx, cy); await new Promise((res) => setTimeout(res, 50)); const b = v.pages[a.i].el.getBoundingClientRect();
    return { zoom: v.zoom, dx: Math.abs(b.left + a.fx * b.width - cx), dy: Math.abs(b.top + a.fy * b.height - cy) }; });
  assert(Math.abs(z.zoom - 2.2) < 0.01 && z.dx < 2 && z.dy < 2, 'zoom anchored: ' + JSON.stringify(z));
  // back to the library and open again: the kept pages are used
  await p.evaluate(() => Lumen.app.closeReader()); await p.evaluate(async () => Lumen.app.openFromLibrary((await Lumen.app.db.all())[0].id));
  await p.waitForFunction(() => Lumen.app.mode === 'viewer' && Lumen.app.viewer && Lumen.app.viewer.pages.length > 0, null, { timeout: 20000 });
  assert(await p.evaluate(() => window.__op.starts.length) === 1, 'no second layout');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Office as pages: PPTX in the 3D book; options offer correction and the simple view, and back to pages', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot({ mode: 'book' }); await stubPhone(p); await open('sunum.pptx');
  await p.waitForFunction(() => Lumen.app.mode === 'book' && Lumen.app.active().src && Lumen.app.active().src.count > 0, null, { timeout: 20000 });
  await p.evaluate(() => Lumen.app.openOpts());
  const vis = await p.evaluate(() => ({ edit: !document.getElementById('o-oedit').classList.contains('hidden'), doc: !document.getElementById('o-odoc').classList.contains('hidden'), sw: !document.getElementById('o-switch').classList.contains('hidden') }));
  assert(vis.edit && vis.doc && vis.sw, 'office options: ' + JSON.stringify(vis));
  await p.click('#o-oedit'); await p.waitForFunction(() => window.__op.edits.length === 1, null, { timeout: 10000 });
  const ed = await p.evaluate(() => window.__op.edits[0]); assert(/\.pptx$/.test(ed[0]) && ed[1] === 'sunum' && /^[a-z]{2}/.test(ed[2]), 'edit door: ' + JSON.stringify(ed));
  await p.evaluate(() => Lumen.app.openOpts()); await p.click('#o-switch');
  await p.waitForFunction(() => Lumen.app.mode === 'viewer' && Lumen.app.viewer && Lumen.app.viewer.pages.length > 0, null, { timeout: 20000 });
  await p.evaluate(() => Lumen.app.openOpts()); await p.click('#o-odoc');
  await p.waitForFunction(() => Lumen.app.mode === 'doc', null, { timeout: 20000 }); assert(await p.isVisible('#docview'), 'simple view');
  await p.click('#dv-more'); assert(await p.isVisible('#dvm-pages'), 'pages door in the simple view'); await p.click('#dvm-pages');
  await p.waitForFunction(() => Lumen.app.mode === 'viewer' || Lumen.app.mode === 'book', null, { timeout: 20000 });
  assert(await p.evaluate(() => window.__op.starts.length) === 1, 'pages made once');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});

test('Office as pages: a phone that cannot lay the file out falls back to the simple view', async ({ boot }) => {
  const { ctx, p, errors, open } = await boot(); await stubPhone(p, { fail: true }); await open('tablo.xlsx');
  await p.waitForFunction(() => Lumen.app.mode === 'doc', null, { timeout: 20000 }); assert(await p.isVisible('#docview'), 'simple view');
  assert(!errors.length, errors.join(' | ')); await ctx.close();
});
