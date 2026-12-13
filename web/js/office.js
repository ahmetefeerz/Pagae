/* Pagae 1.3 - Office documents (Faz 4): view Word (.docx), Excel (.xlsx) and PowerPoint (.pptx) files.
 *  - DOCX: mammoth.js (BSD-2) turns the document into clean HTML. Complex layouts are simplified.
 *  - XLSX: our own small reader (cell values, shared strings, dates). Formulas show their last saved value; no editing.
 *  - PPTX: our own reader draws text boxes and pictures at their positions. An approximate view, not PowerPoint.
 * Each opened file becomes a "source" with count / text(i) / render(i) like PDFs, so library, search and Efai work with it.
 * Older binary formats (.doc, .xls, .ppt) are not supported. */
(() => {
  const L = (window.Lumen = window.Lumen || {});
  const NS = { a: 'http://schemas.openxmlformats.org/drawingml/2006/main', p: 'http://schemas.openxmlformats.org/presentationml/2006/main', r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', x: 'http://schemas.openxmlformats.org/spreadsheetml/2006/main' };
  const EMU_PT = 12700;
  const parse = (s) => new DOMParser().parseFromString(s, 'application/xml');
  const kids = (el, ns, name) => (el ? [...el.childNodes].filter((n) => n.nodeType === 1 && n.namespaceURI === ns && n.localName === name) : []);
  const kid = (el, ns, name) => kids(el, ns, name)[0] || null;
  const all = (el, ns, name) => (el ? [...el.getElementsByTagNameNS(ns, name)] : []);
  const loadScript = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); });
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  async function rels(zip, path) {
    const dir = path.replace(/[^/]+$/, ''), f = zip.file(dir + '_rels/' + path.slice(dir.length) + '.rels'), out = {}; if (!f) return out;
    for (const r of [...parse(await f.async('string')).getElementsByTagName('Relationship')]) { const t = r.getAttribute('Target') || ''; out[r.getAttribute('Id')] = { type: r.getAttribute('Type') || '', target: r.getAttribute('TargetMode') === 'External' ? t : norm(t.startsWith('/') ? t.slice(1) : dir + t), ext: r.getAttribute('TargetMode') === 'External' }; }
    return out;
  }
  function norm(p) { const out = []; for (const s of p.split('/')) { if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); } return out.join('/'); }
  /** a simple "cover" picture for the library, also used as the page picture of a section */
  function cover(kind, title, lines, h) {
    const w = Math.round(h * 0.72), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), col = { docx: '#2b6be4', xlsx: '#1f9d55', pptx: '#e8692c' }[kind] || '#666';
    g.fillStyle = '#fbfbfa'; g.fillRect(0, 0, w, h); g.fillStyle = col; g.fillRect(0, 0, w, h * 0.2);
    g.fillStyle = '#fff'; g.font = `700 ${Math.round(h * 0.075)}px system-ui,sans-serif`; g.fillText(kind.toUpperCase(), w * 0.08, h * 0.13);
    g.fillStyle = '#1d1f24'; g.font = `700 ${Math.round(h * 0.052)}px system-ui,sans-serif`; let y = h * 0.3; for (const ln of wrapText(g, title, w * 0.84).slice(0, 3)) { g.fillText(ln, w * 0.08, y); y += h * 0.065; }
    g.fillStyle = '#6a6f7b'; g.font = `${Math.round(h * 0.032)}px system-ui,sans-serif`; y += h * 0.03; for (const ln of wrapText(g, lines.join(' ').slice(0, 600), w * 0.84).slice(0, 14)) { if (y > h * 0.95) break; g.fillText(ln, w * 0.08, y); y += h * 0.045; }
    return c;
  }
  function wrapText(g, text, maxW) { const out = []; let line = ''; for (const w of String(text || '').split(/\s+/)) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; }

  // ---------------------------------------------------------------- DOCX
  async function openDocx(blob, title) {
    if (!window.mammoth) await loadScript('vendor/mammoth.browser.min.js');
    const res = await window.mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() }, { styleMap: ["p[style-name='Title'] => h1.doc-title:fresh", "p[style-name='Subtitle'] => h2.doc-sub:fresh", "p[style-name='Başlık'] => h1.doc-title:fresh", "p[style-name='Alt Başlık'] => h2.doc-sub:fresh"] });
    const box = document.createElement('div'); box.innerHTML = res.value;
    for (const a of box.querySelectorAll('a[href]')) { const h = a.getAttribute('href'); if (!/^(https?:|mailto:|#)/i.test(h)) a.removeAttribute('href'); else if (!h.startsWith('#')) a.setAttribute('data-ext', '1'); }
    for (const el of box.querySelectorAll('script,iframe,object,embed,style')) el.remove();
    for (const img of box.querySelectorAll('img')) { if (!/^data:image\//.test(img.getAttribute('src') || '')) img.remove(); else img.setAttribute('loading', 'lazy'); }
    // sections: split at headings so Efai can talk about "this part"
    const secs = []; let cur = { title: '', nodes: [] };
    for (const n of [...box.childNodes]) { if (n.nodeType === 1 && /^H[12]$/.test(n.tagName) && cur.nodes.length) { secs.push(cur); cur = { title: n.textContent.trim(), nodes: [] }; } else if (n.nodeType === 1 && /^H[12]$/.test(n.tagName)) cur.title = n.textContent.trim(); cur.nodes.push(n); }
    if (cur.nodes.length) secs.push(cur);
    // very long sections without headings are cut every ~6000 characters
    const out = []; for (const s of secs) { let part = { title: s.title, nodes: [], len: 0 }; for (const n of s.nodes) { part.nodes.push(n); part.len += (n.textContent || '').length; if (part.len > 6000) { out.push(part); part = { title: s.title, nodes: [], len: 0 }; } } if (part.nodes.length) out.push(part); }
    if (!out.length) out.push({ title: '', nodes: [] });
    const html = out.map((s, i) => `<section class="dv-sec" data-i="${i}">${s.nodes.map((n) => n.outerHTML || esc(n.textContent)).join('')}</section>`).join('');
    const texts = out.map((s) => s.nodes.map((n) => n.textContent || '').join('\n').trim());
    return { type: 'docx', count: out.length, html, titles: out.map((s) => s.title), warnings: (res.messages || []).length, text: async (i) => texts[i] || '', render: async (i, h) => cover('docx', title, [texts[i] || ''], h || 360), aspect: () => 0.72, close() {} };
  }

  // ---------------------------------------------------------------- XLSX (values only)
  const DATE_FMT = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57]);
  const colName = (n) => { let s = ''; n++; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const colIdx = (ref) => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };
  async function openXlsx(zip, title) {
    const wbPath = 'xl/workbook.xml', wb = parse(await zip.file(wbPath).async('string')), rl = await rels(zip, wbPath);
    const ssF = zip.file('xl/sharedStrings.xml'), shared = ssF ? kids(parse(await ssF.async('string')).documentElement, NS.x, 'si').map((si) => all(si, NS.x, 't').map((t) => t.textContent).join('')) : [];
    const stF = zip.file('xl/styles.xml'), dateStyle = []; let date1904 = false;
    const wbPr = all(wb, NS.x, 'workbookPr')[0]; if (wbPr && /^(1|true)$/.test(wbPr.getAttribute('date1904') || '')) date1904 = true;
    if (stF) { const st = parse(await stF.async('string')), custom = {}; for (const f of all(st, NS.x, 'numFmt')) custom[f.getAttribute('numFmtId')] = f.getAttribute('formatCode') || ''; const xfs = kid(st.documentElement, NS.x, 'cellXfs'); kids(xfs, NS.x, 'xf').forEach((xf, i) => { const id = +xf.getAttribute('numFmtId'); const code = custom[id] || ''; dateStyle[i] = DATE_FMT.has(id) || (/[dy]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]/g, '')) && !/^[#0.,%\s]*$/.test(code)); }); }
    const fmtDate = (v) => { const d = new Date(Math.round((v - (date1904 ? -1462 : 0) - 25569) * 864e5)); return isNaN(d) ? String(v) : (v % 1 ? d.toISOString().slice(0, 16).replace('T', ' ') : d.toISOString().slice(0, 10)); };
    const sheets = [];
    for (const s of all(wb, NS.x, 'sheet')) {
      const rid = s.getAttributeNS(NS.r, 'id'), path = rl[rid] && rl[rid].target, f = path && zip.file(path); if (!f) continue;
      const doc = parse(await f.async('string')), rows = []; let maxC = 0, truncated = false;
      for (const r of all(doc, NS.x, 'row')) {
        const ri = (+r.getAttribute('r') || rows.length + 1) - 1; if (ri >= 5000) { truncated = true; break; }
        const row = []; for (const c of kids(r, NS.x, 'c')) {
          const ref = c.getAttribute('r') || '', ci = ref ? colIdx(ref) : row.length; if (ci >= 80) { truncated = true; continue; }
          const t = c.getAttribute('t') || 'n', v = kid(c, NS.x, 'v'), raw = v ? v.textContent : ''; let val = '';
          if (t === 's') val = shared[+raw] || ''; else if (t === 'inlineStr') val = all(c, NS.x, 't').map((x) => x.textContent).join(''); else if (t === 'b') val = raw === '1' ? 'TRUE' : 'FALSE'; else if (t === 'str' || t === 'e') val = raw;
          else if (raw !== '') { const num = +raw; val = dateStyle[+c.getAttribute('s') || 0] && isFinite(num) ? fmtDate(num) : (isFinite(num) ? String(Math.round(num * 1e10) / 1e10) : raw); }
          row[ci] = val; maxC = Math.max(maxC, ci + 1);
        }
        rows[ri] = row;
      }
      sheets.push({ name: s.getAttribute('name') || 'Sheet', rows, cols: maxC, truncated });
    }
    if (!sheets.length) throw new Error('This workbook has no readable sheets.');
    const text = (i) => { const sh = sheets[i]; if (!sh) return ''; const out = []; let n = 0; for (let r = 0; r < sh.rows.length && n < 60000; r++) { const row = sh.rows[r]; if (!row) continue; const line = Array.from({ length: sh.cols }, (_, k) => row[k] || '').join('\t').replace(/\t+$/, ''); if (line) { out.push(line); n += line.length; } } return `Sheet "${sh.name}"\n` + out.join('\n'); };
    return { type: 'xlsx', count: sheets.length, sheets, colName, text: async (i) => text(i), render: async (i, h) => cover('xlsx', title, [text(i).split('\n').slice(1).join(' ').slice(0, 400)], h || 360), aspect: () => 0.72, close() {} };
  }

  // ---------------------------------------------------------------- PPTX (approximate)
  async function openPptx(zip, title) {
    const presPath = 'ppt/presentation.xml', pres = parse(await zip.file(presPath).async('string')), rl = await rels(zip, presPath);
    const sz = all(pres, NS.p, 'sldSz')[0], W = +(sz && sz.getAttribute('cx')) || 12192000, H = +(sz && sz.getAttribute('cy')) || 6858000;
    const urls = [], slides = [], phCache = new Map();
    const xfrmOf = (el) => { const sp = kid(el, NS.p, 'spPr') || kid(el, NS.p, 'grpSpPr'), x = sp && kid(sp, NS.a, 'xfrm'), off = x && kid(x, NS.a, 'off'), ext = x && kid(x, NS.a, 'ext'); return off && ext ? { x: +off.getAttribute('x'), y: +off.getAttribute('y'), w: +ext.getAttribute('cx'), h: +ext.getAttribute('cy'), rot: +(x.getAttribute('rot') || 0) / 60000 } : null; };
    const phOf = (el) => { const nv = kid(el, NS.p, 'nvSpPr'), pr = nv && kid(nv, NS.p, 'nvPr'), ph = pr && kid(pr, NS.p, 'ph'); return ph ? { type: ph.getAttribute('type') || 'body', idx: ph.getAttribute('idx') || '' } : null; };
    async function placeholders(path) { // layout / master placeholder boxes, so text without its own position lands in the right place
      if (phCache.has(path)) return phCache.get(path); const f = zip.file(path), map = { list: [] }; phCache.set(path, map); if (!f) return map;
      const d = parse(await f.async('string')); for (const sp of all(d, NS.p, 'sp')) { const ph = phOf(sp), x = xfrmOf(sp); if (ph && x) map.list.push({ ph, x }); }
      const r = await rels(zip, path); const up = Object.values(r).find((v) => /slideMaster$|slideLayout$/.test(v.type) && v.target !== path); if (up) map.up = await placeholders(up.target); return map;
    }
    const findPh = (map, ph) => { for (let m = map; m; m = m.up) { const hit = m.list.find((p) => (ph.idx && p.ph.idx === ph.idx) || p.ph.type === ph.type) || m.list.find((p) => (ph.type === 'ctrTitle' && p.ph.type === 'title') || (ph.type === 'subTitle' && p.ph.type === 'body')); if (hit) return hit.x; } return null; };
    const color = (el) => { const f = el && kid(el, NS.a, 'solidFill'), c = f && (kid(f, NS.a, 'srgbClr')); return c ? '#' + c.getAttribute('val') : ''; };
    const order = all(pres, NS.p, 'sldId').map((s) => rl[s.getAttributeNS(NS.r, 'id')]).filter(Boolean);
    for (const ref of order) {
      const f = zip.file(ref.target); if (!f) continue; const doc = parse(await f.async('string')), srl = await rels(zip, ref.target);
      const layout = Object.values(srl).find((v) => /slideLayout$/.test(v.type)), phs = layout ? await placeholders(layout.target) : { list: [] };
      const items = [], texts = []; let auto = 0;
      const bgEl = all(doc, NS.p, 'bg')[0], bg = bgEl ? color(all(bgEl, NS.p, 'bgPr')[0] || bgEl) : '';
      const walk = async (parent, dx, dy) => {
        for (const el of [...parent.childNodes].filter((n) => n.nodeType === 1)) {
          if (el.namespaceURI !== NS.p) continue;
          if (el.localName === 'grpSp') { await walk(el, dx, dy); continue; }
          let box = xfrmOf(el); if (!box && el.localName === 'sp') { const ph = phOf(el); if (ph) box = findPh(phs, ph); }
          if (el.localName === 'pic') {
            const bl = all(el, NS.a, 'blip')[0], rid = bl && bl.getAttributeNS(NS.r, 'embed'), tgt = rid && srl[rid] && srl[rid].target, mf = tgt && zip.file(tgt);
            if (mf && box && /\.(png|jpe?g|gif|webp|bmp)$/i.test(tgt)) { const b = await mf.async('blob'), mime = /png$/i.test(tgt) ? 'image/png' : /gif$/i.test(tgt) ? 'image/gif' : /webp$/i.test(tgt) ? 'image/webp' : 'image/jpeg', u = URL.createObjectURL(new Blob([b], { type: mime })); urls.push(u); items.push({ k: 'img', box, src: u, blob: b, mime }); }
            continue;
          }
          if (el.localName !== 'sp') continue;
          const tb = kid(el, NS.p, 'txBody'), fill = color(kid(el, NS.p, 'spPr')); if (!tb && !fill) continue;
          const paras = []; for (const p of kids(tb, NS.a, 'p')) { const runs = []; let lvl = 0; const ppr = kid(p, NS.a, 'pPr'); if (ppr) lvl = +(ppr.getAttribute('lvl') || 0);
            for (const r of [...p.childNodes].filter((n) => n.nodeType === 1 && (n.localName === 'r' || n.localName === 'fld' || n.localName === 'br'))) { if (r.localName === 'br') { runs.push({ t: '\n' }); continue; } const rp = kid(r, NS.a, 'rPr'), t = (kid(r, NS.a, 't') || {}).textContent || ''; runs.push({ t, sz: rp && rp.getAttribute('sz') ? +rp.getAttribute('sz') / 100 : 0, b: rp && rp.getAttribute('b') === '1', i: rp && rp.getAttribute('i') === '1', c: color(rp) }); }
            const bul = ppr && (kid(ppr, NS.a, 'buChar') || kid(ppr, NS.a, 'buAutoNum')); paras.push({ runs, lvl, bul: !!bul, algn: ppr ? ppr.getAttribute('algn') : '' }); }
          const ph = phOf(el), isTitle = ph && /^(title|ctrTitle)$/.test(ph.type);
          if (!box) { box = { x: W * 0.06, y: H * (0.08 + 0.18 * auto++), w: W * 0.88, h: H * 0.16 }; }
          const txt = paras.map((p) => p.runs.map((r) => r.t).join('')).join('\n').trim(); if (txt) texts.push(isTitle ? '# ' + txt : txt);
          items.push({ k: 'text', box, paras, title: isTitle, fill, def: isTitle ? 32 : 18 });
        }
      };
      const tree = all(doc, NS.p, 'spTree')[0]; if (tree) await walk(tree, 0, 0);
      slides.push({ items, text: texts.join('\n'), bg });
    }
    if (!slides.length) throw new Error('This presentation has no readable slides.');
    return { type: 'pptx', count: slides.length, slides, W, H, text: async (i) => (slides[i] ? `Slide ${i + 1}\n` + slides[i].text : ''), render: async (i, h) => cover('pptx', title, [slides[i] ? slides[i].text : ''], h || 360), aspect: () => 0.72, close() { urls.forEach((u) => URL.revokeObjectURL(u)); } };
  }

  /** zip files: Word / Excel / PowerPoint are zips too - look inside before treating it as a comic */
  async function detect(blob, name) {
    const zip = await (await L.zip()).loadAsync(blob);
    if (zip.file('word/document.xml')) return openDocx(blob, (name || '').replace(/\.\w+$/, ''));
    if (zip.file('xl/workbook.xml')) return openXlsx(zip, (name || '').replace(/\.\w+$/, ''));
    if (zip.file('ppt/presentation.xml')) return openPptx(zip, (name || '').replace(/\.\w+$/, ''));
    return null;
  }
  L.officeFormats = { detect, openDocx, openXlsx, openPptx, cover, TYPES: ['docx', 'xlsx', 'pptx'], esc };
})();
