/* Builds web/samples/<name>.<language>.pagae from docs/*.js and media/ with the app's own document code, and checks every page.
 *   node tools/samples/build.js [name …] [--look]     --look also writes pictures of every page (still and in motion) to media/look
 * Exit code 1 when something overflows, overlaps, leaves the page or has too little contrast. */
'use strict';
const fs = require('fs'), path = require('path'), { use, put, ROOT, MEDIA } = require('./page.js');
const args = process.argv.slice(2), LOOK = args.includes('--look'), names = args.filter((a) => a[0] !== '-'), ALL = names.length ? names : ['blackholes', 'anatomy', 'space', 'business', 'lesson', 'engineering', 'medicine', 'science', 'nature', 'sport'];
use(async (p) => {
  for (const f of ['kit', ...ALL]) await p.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'docs', f + '.js'), 'utf8') }); let bad = 0, total = 0; const rows = [];
  for (const name of ALL) for (const lang of ['tr', 'en']) {
    const r = await p.evaluate(async ({ name, lang, LOOK }) => {
      const P = Lumen.pgd, X = P.text, d = await SAMPLES[name](KIT(lang)), doc = d.doc, faults = []; await X.fonts(doc);
      // --- checks: nothing cut off, nothing outside the page, no two texts on each other, enough contrast
      const plain = P.draw.plain, lum = (c) => { const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }, ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      doc.pages.forEach((pg, pi) => {
        const W = pg.w || doc.page.w, H = pg.h || doc.page.h, say = (o, t) => faults.push(`page ${pi + 1} ${o.id} (${o.type}): ${t}`), boxes = [];
        for (const o of pg.objs) {
          const th = X.themeOf(doc, o); let h = null, w = o.w, top = o.y;
          if (o.type === 'text') { const f = X.frame(doc, o), pad = (o.st && o.st.pad) || 0; h = f.h + 2 * pad; if (f.end) say(o, `text does not fit: ${o.h} is too low, needs ${Math.ceil(X.frame(doc, o, true).h + 2 * pad)}`); const lines = f.runs.map((q) => q.x + X.width(q.st, q.t)); if (Math.max(0, ...lines) > o.w + 1) say(o, 'a word is wider than its box'); w = Math.max(0, ...lines) + pad; const free = o.h - h; if (o.va === 'mid' && !(o.st && o.st.fill)) top += Math.max(0, free / 2);
            const bg = (o.st && o.st.fill) || null; const under = pg.objs.slice(0, pg.objs.indexOf(o)).reverse().find((q) => (q.type === 'shape' && (q.shape || 'rect') === 'rect' || q.type === 'chart') && q.st && q.st.fill && q.x <= o.x && q.y <= o.y && q.x + q.w >= o.x + o.w && q.y + q.h >= o.y + o.h); const grounds = bg ? [bg] : under ? [under.st.fill, under.st.fill2] : [(pg.bg && pg.bg.c) || doc.theme.bg, pg.bg && pg.bg.c2]; for (const g of grounds.filter(Boolean)) for (const q of f.runs) { const c = ratio(q.st.c.slice(0, 7), g.slice(0, 7)); if (c < 4.5 && q.t.trim()) { say(o, `contrast ${c.toFixed(1)} : 1 for “${q.t.slice(0, 20)}”`); break; } } }
          else if (o.type === 'table') h = X.table(o, o.w, th, X.ctxOf(doc), o.st && o.st.z).h;
          else if (o.type === 'quiz') { let y = plain(null, th, o.q, 12, 10, o.w - 24, 12, { b: true }) + 6; for (const s of o.opts) y = plain(null, th, s, 38, y + 6, o.w - 64, 11) + 12; h = y; }
          else if (o.type === 'card' || o.type === 'fold') h = plain(null, th, o.d, 12, plain(null, th, (o.type === 'fold' ? '▾  ' : '') + o.t, 12, 9, o.w - 24, 12, { b: true }) + 3, o.w - 24, 10.5) + 6;
          if (h !== null && h > o.h + 0.6) say(o, `content is ${Math.ceil(h)} high, the box ${o.h}`);
          if (h !== null) { if (o.x < 0 || o.y < 0 || o.x + o.w > W + 0.5 || o.y + o.h > H + 0.5) say(o, 'leaves the page'); if (!/^l\d$/.test(o.id) || pg.id !== 'x') boxes.push({ o, x: o.x, y: top, w: o.type === 'text' && !(o.st && o.st.fill) ? w : o.w, h: o.type === 'text' && !(o.st && o.st.fill) ? h : o.h }); }
          else if (['quiz', 'chart', 'audio', 'video', 'model'].includes(o.type) && !(o.w >= W)) boxes.push({ o, x: o.x, y: o.y, w: o.w, h: o.h });
        }
        for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) { const A = boxes[a], B = boxes[b], x = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x), y = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y); if (x > 1.5 && y > 2.5) say(A.o, `lies on ${B.o.id} (${Math.round(x)} × ${Math.round(y)})`); }
      });
      // --- the cover picture, the file, and what reading it again costs
      const res = new P.draw.Res(d), cover = await P.draw.page(res, 0, { k: 480 / Math.max(doc.page.w, doc.page.h), still: true }), thumb = await new Promise((r) => cover.toBlob(r, 'image/webp', 0.8)), file = await P.save(d, thumb), look = [];
      if (LOOK) for (let i = 0; i < doc.pages.length; i++) { const L0 = P.anim.length(doc.pages[i]), k = doc.page.w > 600 ? 1 : 1.35; for (const S of [{ still: true }, { t: Math.min(1.1, L0 * 0.4) }]) { const c = await P.draw.page(res, i, Object.assign({ k, film: !S.still }, S)); look.push(c.toDataURL('image/jpeg', 0.88).split(',')[1]); } }
      res.close && res.close(); const t0 = performance.now(), again = await P.open(file), open = performance.now() - t0; await X.fonts(again.doc); const r2 = new P.draw.Res(again); await P.draw.page(r2, 0, { k: 2, still: true }); const first = performance.now() - t0; r2.close && r2.close(); if (again.report.lost.length || again.report.dropped) faults.push('media lost on reading'); if ((await P.verify(again)).length) faults.push('hashes differ');
      return { b64: await b64(file), faults, look, open, first, pages: doc.pages.length, tracks: doc.pages.reduce((a, q) => a + q.tracks.length, 0), json: JSON.stringify(doc).length, media: Object.values(d.assets).map((a) => `${a.name} ${Math.round(a.size / 1024)}K`).join(', ') };
    }, { name, lang, LOOK });
    const size = put(path.join(ROOT, 'web/samples', `${name}.${lang}.pagae`), r.b64); total += size; rows.push({ file: `${name}.${lang}.pagae`, bytes: size, pages: r.pages, tracks: r.tracks, openMs: Math.round(r.open), firstPageMs: Math.round(r.first) }); console.log(`${name}.${lang}.pagae  ${(size / 1048576).toFixed(2)} MB  ${r.pages} pages  ${r.tracks} tracks  text and layout ${Math.round(r.json / 1024)} KB  read ${Math.round(r.open)} ms, first page after ${Math.round(r.first)} ms`); if (lang === 'tr') console.log('   ' + r.media); for (const f of r.faults) { bad++; console.log('   !! ' + f); }
    r.look.forEach((q, i) => put(path.join(MEDIA, 'look', `${name}.${lang}.${String((i >> 1) + 1).padStart(2, '0')}${i % 2 ? 'm' : 's'}.jpg`), q));
  }
  console.log(`all: ${(total / 1048576).toFixed(2)} MB, ${bad} faults`); { const f = path.join(__dirname, 'measured.json'), was = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).filter((q) => !rows.some((r) => r.file === q.file)) : []; fs.writeFileSync(f, JSON.stringify([...was, ...rows], null, 1) + '\n'); } if (bad) process.exitCode = 1;
}, { gpu: !process.env.NOGPU }).catch((e) => { console.error(e); process.exit(1); });
