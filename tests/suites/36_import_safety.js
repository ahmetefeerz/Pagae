/* 3.1: a notebook file can come from anyone. What it carries is shown as text, never run - neither by the page (the cleaner in
 * nbcore.js) nor, should something slip through one day, by the browser (the script policy in index.html). */
const { test, assert } = require('../run');

test('notebook import: script hidden in a file never runs; the text, links between pages and attachments survive', async ({ boot }) => {
  const { ctx, p, errors } = await boot({ mode: 'viewer' });
  const r = await p.evaluate(async () => {
    const N = Lumen.nb, evil = '<img src="x-none" onerror="window.__ran=(window.__ran||0)+1">hello <b>bold</b>', q = 'k"onfocus="window.__ran=9" autofocus="';
    const m = { v: 1, kind: N.KIND, title: evil, color: 'red;background:url(x)', paper: '"><script>', pages: [
      { id: 'p1', title: evil, tags: [evil, 7], blocks: [{ id: q, t: 'p', x: evil }, { id: 'k2', t: 'table', rows: [[evil, 5], 'no'] }, { id: 'k3', t: 'p" onclick="x', x: 'plain' }, { id: 'k4', t: 'link', x: 'site', url: 'javascript:window.__ran=3' }, { id: 'k5', t: 'page', pid: 'p2' }, { id: 'k6', t: 'p', x: '<a href="#page:p2">two</a>', ind: '1"onx' }, { id: 'k7', t: 'file', att: 'f1' }, null], audio: [{ att: '"><img src=x onerror=window.__ran=5>', dur: 4, marks: [{ t: '1"><img src=x onerror=window.__ran=6>', b: 'k3' }] }] },
      { id: 'p2', parent: 'p1', title: 'Two', blocks: 'none' }], atts: { f1: { name: 'a.txt', mime: 'text/plain' } } };
    const zip = Lumen.album._zip, file = await zip.zipStore([{ path: N.MANIFEST, blob: new Blob([JSON.stringify(m)]) }, { path: 'a/f1', blob: new Blob(['data']) }], null, N.TYPE), nb = await N.unpack(file);
    const back = await N.unpack(await N.pack(nb));   // our own file, read again, is the same
    return { nb: { color: nb.color, paper: nb.paper, pages: nb.pages }, att: await nb._blobs.get('f1').text(), same: JSON.stringify(nb.pages) === JSON.stringify(back.pages), csp: document.querySelector('meta[http-equiv="Content-Security-Policy"]').content };
  });
  const s = JSON.stringify(r.nb.pages), b = r.nb.pages[0].blocks; assert(b[0].x === 'hello <b>bold</b>' && b[1].rows[0][0] === 'hello <b>bold</b>', 'the text stays, the rest goes ' + s);
  assert(b.every((x) => /^[\w-]+$/.test(x.id) && /^[\w-]+$/.test(x.t)) && b[3].url === '' && b[5].ind === 0 && b[5].x.includes('#page:p2') && b[4].pid === 'p2' && r.nb.pages[1].parent === 'p1', 'ids, addresses and links ' + s);
  assert(/^#/.test(r.nb.color) && r.nb.paper === 'lined' && r.att === 'data' && r.same, 'colour, paper, attachment, and our own files come back unchanged');
  const ran = await p.evaluate(async () => { const d = document.createElement('div'); d.innerHTML = '<img src="x-none" onerror="window.__ran=1"><svg onload="window.__ran=2"></svg>'; document.body.append(d); await new Promise((q) => setTimeout(q, 500)); d.remove(); return window.__ran || 0; });
  assert(ran === 0 && !/unsafe-inline/.test(r.csp), 'the script policy stops code in page text: ' + ran); assert(!errors.length, errors.join(' | ')); await ctx.close();
});
