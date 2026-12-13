#!/usr/bin/env node
/* Runs the web app's Office readers (web/js/office.js: mammoth.js for Word, its own readers for Excel and PowerPoint) in
 * Chromium on the test files (tests/fixtures/office, made by tools/make_office_fixtures.py) and writes what they produce, so
 * the Kotlin readers (office/*.kt) can be compared with them (android/app/src/test/resources/office_golden.json).
 * Word: mammoth's HTML as a list of blocks (headings, paragraphs, list items, tables, pictures). */
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), web = path.join(root, 'web'), fx = path.join(root, 'tests/fixtures/office');
const srv = http.createServer((q, r) => { const p = decodeURIComponent(q.url.split('?')[0]);
  if (p === '/') { r.setHeader('content-type', 'text/html'); return r.end('<!doctype html><meta charset="utf-8"><script src="vendor/jszip.min.js"></script><script src="js/office.js"></script>'); }
  const f = p.startsWith('/fx/') ? path.join(fx, p.slice(4)) : path.join(web, p); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); r.end(d); }); });
srv.listen(0, async () => {
  const port = srv.address().port, b = await chromium.launch(), p = await b.newPage(); await p.goto('http://127.0.0.1:' + port + '/');
  const out = await p.evaluate(async () => {
    const get = async (n) => (await fetch('/fx/' + n)).blob(), O = window.Lumen.officeFormats, res = {};
    const d = await O.detect(await get('metin.docx'), 'metin.docx'); const box = document.createElement('div'); box.innerHTML = d.html; const blocks = [];
    const txt = (el) => el.textContent.replace(/\s+/g, ' ').trim();
    const walk = (el) => { for (const n of el.children) { const t = n.tagName.toLowerCase();
      if (t === 'section') walk(n); else if (/^h[1-6]$/.test(t)) blocks.push({ k: t, t: txt(n) });
      else if (t === 'p') { if (n.querySelector('img')) blocks.push({ k: 'img' }); if (txt(n)) blocks.push({ k: 'p', t: txt(n), b: [...n.querySelectorAll('strong')].map(txt), i: [...n.querySelectorAll('em')].map(txt), u: [...n.querySelectorAll('u')].map(txt) }); }
      else if (t === 'ul' || t === 'ol') for (const li of n.children) blocks.push({ k: 'li', o: t === 'ol', t: txt(li) });
      else if (t === 'table') blocks.push({ k: 'table', rows: [...n.querySelectorAll('tr')].map((tr) => [...tr.children].map(txt)) }); } };
    walk(box); res.docx = { blocks, titles: d.titles, count: d.count, texts: await Promise.all([...Array(d.count).keys()].map((i) => d.text(i))) };
    const x = await O.detect(await get('tablo.xlsx'), 'tablo.xlsx'); res.xlsx = { sheets: x.sheets.map((s) => ({ name: s.name, cols: s.cols, truncated: s.truncated, rows: Array.from({ length: s.rows.length }, (_, r) => s.rows[r] ? Array.from({ length: s.cols }, (_, c) => s.rows[r][c] || '') : null) })), texts: await Promise.all(x.sheets.map((_, i) => x.text(i))) };
    const s = await O.detect(await get('sunum.pptx'), 'sunum.pptx'); res.pptx = { W: s.W, H: s.H, slides: s.slides.map((sl) => ({ bg: sl.bg, text: sl.text, items: sl.items.map((it) => it.k === 'img' ? { k: 'img', box: it.box, mime: it.mime } : { k: 'text', box: it.box, title: !!it.title, fill: it.fill, paras: it.paras }) })), texts: await Promise.all(s.slides.map((_, i) => s.text(i))) };
    return res;
  });
  const dst = path.join(root, 'android/app/src/test/resources/office_golden.json'); fs.writeFileSync(dst, JSON.stringify(out, null, 1));
  console.log('wrote', dst); console.log(out.docx.blocks.map((x) => x.k + ': ' + (x.t || (x.rows ? JSON.stringify(x.rows) : ''))).join('\n'));
  console.log(JSON.stringify(out.xlsx.sheets[0].rows)); console.log(out.pptx.slides.map((s) => s.items.map((i) => i.k + JSON.stringify(i.box)).join(' ')).join('\n'));
  await b.close(); srv.close();
});
