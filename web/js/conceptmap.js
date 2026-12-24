/* Lumen 0.12 - concept map: the main ideas of a PDF and how they connect, computed on the device (no AI needed). */
(function () {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), tick = () => new Promise((r) => setTimeout(r, 0));
  const uiTr = () => L.i18n.code() === 'tr';
  const T = (en, tr) => L.i18n.t(en, tr);
  const XSTOP = new Set('aşağıdakilerden hangisi hangisidir kaçtır nedir nelerdir test soru sorusu cevap doğru geçer geçir kendi yoğun bulunur harcanmadan yapar yapılır yapan edilir edilen eder bulunan görülür görev sağlar sağlayan verir veren alır alan kullanılır kullanan denir denilir ifade ettiği ettiğinde diğerleri birçok herhangi başka büyük küçük farklı önemli temel genel özel yeni yine hala artık hep bunu şunu onun onlar hatta zaman kısım olması oluşur oluşan sahip olduğunda ise ile olarak olan olur oldu olduğu olması ancak ayrıca bunun bunlar şeklinde kadar sonra göre için gibi daha çok fazla diğer herhangi bazı yani veya ancak bile hem çünkü ise ile ama fakat ki bir iki üç dört beş her tüm ayrı arasında üzerinde içinde yoluyla sırasında tarafından there their which would could should about other these those into than then them also such very more most some only over after before between through while where when because being have been were what will can may one two three first second'.split(' '));
  const cm = { epoch: 0, nodes: [], edges: [], style: 0, hit: [], title: '', bookId: null, auto: null, ov: null, edit: false, sel: null, linking: false };
  const STY = [{ n: ['Night', 'Gece'], bg: ['#0f1226', '#2b1f55'], fg: '#fff', ed: 'rgba(170,180,255,.30)', nd: ['#7482f5', '#b48cff'] }, { n: ['Paper', 'Kâğıt'], bg: ['#f4ecd8', '#e6d9b8'], fg: '#2b2418', ed: 'rgba(90,70,30,.28)', nd: ['#a8742c', '#6b4a1a'] }, { n: ['Aurora', 'Aurora'], bg: ['#0b3b4a', '#7b2f7a'], fg: '#fff', ed: 'rgba(255,200,240,.30)', nd: ['#4de0c4', '#ff9ad8'] }];

  async function build(src, ep, note) {
    const pt = []; const n = src.count; const step = n > 300 ? Math.ceil(n / 300) : 1;
    for (let i = 0; i < n; i += step) { if (ep !== cm.epoch) return null; let t = ''; try { t = await src.text(i); } catch (e) { /* skip */ } pt.push(t); if (i % 6 === 0) { note(i, n); await tick(); } }
    const all = pt.join(' '), tr = L.Efai.detectLang(all.slice(0, 8000)) === 'tr', fold = L.Efai.fold;
    const stat = new Map(); // key -> {form:Map, tf, pages:Set}
    pt.forEach((t, pi) => { for (const w of (t.toLowerCase().match(/[\p{L}]{4,}/gu) || [])) { if (XSTOP.has(w)) continue; const f = fold(w); if (XSTOP.has(f)) continue; const k = tr ? f.slice(0, 5) : f.replace(/(ing|ed|es|s)$/, ''); if (k.length < 4) continue; let e = stat.get(k); if (!e) stat.set(k, e = { form: new Map(), tf: 0, pages: new Set() }); e.tf++; e.pages.add(pi); e.form.set(w, (e.form.get(w) || 0) + 1); } });
    const np = pt.length, cand = [...stat.entries()].filter(([, e]) => e.tf >= 2 && e.pages.size <= Math.max(2, np * 0.8)).map(([k, e]) => ({ k, tf: e.tf, df: e.pages.size, pages: e.pages, score: e.tf * Math.log(1 + np / e.pages.size) })).sort((a, b) => b.score - a.score).slice(0, 16);
    cand.forEach((c) => { const e = stat.get(c.k); c.label = [...e.form.entries()].sort((a, b) => b[1] - a[1])[0][0]; c.label = c.label[0].toUpperCase() + c.label.slice(1); });
    let edges = []; for (let i = 0; i < cand.length; i++) for (let j = i + 1; j < cand.length; j++) { let w = 0; for (const p of cand[i].pages) if (cand[j].pages.has(p)) w++; const j2 = w / (cand[i].pages.size + cand[j].pages.size - w); if (w >= 1 && j2 >= (np > 3 ? 0.25 : 0.4)) edges.push({ a: i, b: j, w: j2 }); }
    { const keep = new Set(), deg = new Array(cand.length).fill(0); for (const e of edges.sort((a, b) => b.w - a.w)) if (deg[e.a] < 3 && deg[e.b] < 3) { keep.add(e); deg[e.a]++; deg[e.b]++; } edges = edges.filter((e) => keep.has(e)); }
    // force layout
    const W = 1080, H = 1350, nodes = cand.map((c, i) => ({ c, x: W / 2 + Math.cos(i * 2.4) * 260, y: 700 + Math.sin(i * 2.4) * 300, vx: 0, vy: 0, r: 34 + Math.min(40, c.score / cand[0].score * 40) }));
    for (let it = 0; it < 320; it++) {
      for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) { const a = nodes[i], b = nodes[j]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, min = a.r + b.r + 150, f = d < min * 2.5 ? (min * min) / (d * d) * 5 : 0; if (Math.abs(dy) < 70) f *= 1.6; dx /= d; dy /= d; a.vx -= dx * f; a.vy -= dy * f; b.vx += dx * f; b.vy += dy * f; }
      for (const e of edges) { const a = nodes[e.a], b = nodes[e.b]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = (d - 300) * 0.012 * (0.5 + e.w); dx /= d; dy /= d; a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f; }
      for (const a of nodes) { a.vx += (W / 2 - a.x) * 0.004; a.vy += (760 - a.y) * 0.004; a.x += Math.max(-30, Math.min(30, a.vx)); a.y += Math.max(-30, Math.min(30, a.vy)); a.vx *= 0.6; a.vy *= 0.6; const hw = Math.max(a.r, a.c.label.length * 15); a.x = Math.max(hw + 40, Math.min(W - hw - 40, a.x)); a.y = Math.max(a.r + 250, Math.min(H - a.r - 190, a.y)); }
    }
    return { nodes, edges };
  }

  // ---- manual edits (per book): added ideas, renames, moves, deletions and links --------------------------------------
  const okey = () => 'lumen.cmap.' + cm.bookId;
  const loadOv = () => { try { const o = JSON.parse(localStorage.getItem(okey())); if (o && typeof o === 'object') return Object.assign({ add: [], links: [], unlink: [], del: [], ren: {}, pos: {} }, o); } catch (e) { /* none */ } return { add: [], links: [], unlink: [], del: [], ren: {}, pos: {} }; };
  const saveOv = () => { try { localStorage.setItem(okey(), JSON.stringify(cm.ov)); } catch (e) { A.toast(T('Could not save (storage full).', 'Kaydedilemedi (depolama dolu).')); } };
  const ekey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  function assemble() {
    const ov = cm.ov, base = cm.auto; const nodes = [];
    for (const n of base.nodes) { const id = 'k:' + n.c.k; if (ov.del.includes(id)) continue; const p = ov.pos[id]; nodes.push({ id, c: { label: ov.ren[id] || n.c.label, k: n.c.k }, x: p ? p[0] : n.x, y: p ? p[1] : n.y, r: n.r, auto: true }); }
    for (const m of ov.add) { if (ov.del.includes(m.id)) continue; const p = ov.pos[m.id]; nodes.push({ id: m.id, c: { label: ov.ren[m.id] || m.label, k: '' }, x: p ? p[0] : m.x, y: p ? p[1] : m.y, r: 46, manual: true }); }
    const idx = new Map(nodes.map((n, i) => [n.id, i])), edges = [], seen = new Set();
    for (const e of base.edges) { const a = 'k:' + base.nodes[e.a].c.k, b = 'k:' + base.nodes[e.b].c.k; if (!idx.has(a) || !idx.has(b) || ov.unlink.includes(ekey(a, b))) continue; seen.add(ekey(a, b)); edges.push({ a: idx.get(a), b: idx.get(b), w: e.w }); }
    for (const [a, b] of ov.links) { if (!idx.has(a) || !idx.has(b) || seen.has(ekey(a, b))) continue; seen.add(ekey(a, b)); edges.push({ a: idx.get(a), b: idx.get(b), w: 0.6, manual: true }); }
    cm.nodes = nodes; cm.edges = edges; if (cm.sel && !idx.has(cm.sel)) cm.sel = null;
  }
  function draw(cv, s, title, ui) {
    const x = cv.getContext('2d'), W = cv.width, H = cv.height, S = STY[s], sans = 'system-ui,sans-serif'; const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, S.bg[0]); g.addColorStop(1, S.bg[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.textAlign = 'left'; x.fillStyle = S.fg; x.globalAlpha = 0.7; x.font = `700 34px ${sans}`; x.fillText(T('CONCEPT MAP', 'KAVRAM HARİTASI'), 80, 120); x.globalAlpha = 1;
    x.font = `italic 54px Georgia,serif`; let t = (title || '').replace(/\.pdf$/i, ''); while (x.measureText(t).width > W - 160 && t.length > 8) t = t.slice(0, -2) + '…'; x.fillText(t, 80, 195);
    x.strokeStyle = S.ed; for (const e of cm.edges) { const a = cm.nodes[e.a], b = cm.nodes[e.b]; x.lineWidth = 2 + e.w * 8; if (e.manual) x.setLineDash([22, 14]); else x.setLineDash([]); x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke(); } x.setLineDash([]);
    cm.hit = []; for (const n of cm.nodes) {
      const gr = x.createLinearGradient(n.x - n.r, n.y - n.r, n.x + n.r, n.y + n.r); gr.addColorStop(0, n.manual ? S.nd[1] : S.nd[0]); gr.addColorStop(1, n.manual ? S.nd[0] : S.nd[1]); x.fillStyle = gr; x.beginPath(); x.arc(n.x, n.y, n.r, 0, 7); x.fill();
      if (ui && cm.sel === n.id) { x.lineWidth = 8; x.strokeStyle = S.fg; x.beginPath(); x.arc(n.x, n.y, n.r + 10, 0, 7); x.stroke(); }
      const fs = Math.round(26 + n.r / 3); x.font = `700 ${fs}px ${sans}`; x.textAlign = 'center'; x.fillStyle = S.fg; x.lineWidth = 6; x.strokeStyle = s === 1 ? 'rgba(244,236,216,.9)' : 'rgba(10,10,25,.55)'; x.strokeText(n.c.label, n.x, n.y + n.r + fs + 4); x.fillText(n.c.label, n.x, n.y + n.r + fs + 4); cm.hit.push(n);
    }
    x.textAlign = 'left'; x.font = `700 34px ${sans}`; x.globalAlpha = 0.75; x.fillStyle = S.fg; x.fillText('PAGAE', 80, H - 60); x.globalAlpha = 1;
  }
  function tools() {
    const sel = cm.nodes.find((n) => n.id === cm.sel), b = (a, label, on) => `<button class="chip${on ? ' on' : ''}" data-a="${a}">${label}</button>`;
    $('cm-edit').textContent = cm.edit ? T('Done', 'Bitti') : T('Edit', 'Düzenle'); $('cm-edit').classList.toggle('on', cm.edit);
    $('cm-tools').classList.toggle('hidden', !cm.edit);
    if (!cm.edit) return;
    $('cm-tools').innerHTML = `<div class="cm-add"><input id="cm-new" type="text" maxlength="28" placeholder="${T('New idea…', 'Yeni fikir…')}"><button class="chip on" data-a="add">${T('Add', 'Ekle')}</button></div>` +
      (sel ? `<div class="cm-sel"><b>${esc(sel.c.label)}</b>${b('find', T('Find in book', 'Kitapta bul'))}${b('ren', T('Rename', 'Adlandır'))}${b('link', cm.linking ? T('Tap another idea…', 'Başka fikre dokun…') : T('Link to…', 'Bağla…'), cm.linking)}${b('del', T('Delete', 'Sil'))}</div>` : `<p class="note">${T('Drag ideas to move them. Tap one to rename, link or delete it.', 'Fikirleri sürükleyip taşı. Adlandırmak, bağlamak ya da silmek için dokun.')}</p>`) +
      `<button class="chip" data-a="reset">${T('Reset my edits', 'Düzenlemelerimi sıfırla')}</button>`;
  }
  const esc = A.esc;
  function paint() { assemble(); draw($('cm-canvas'), cm.style, cm.title, cm.edit); $('cm-styles').innerHTML = STY.map((s, i) => `<button data-i="${i}" class="${i === cm.style ? 'on' : ''}">${s.n[uiTr() ? 1 : 0]}</button>`).join(''); tools(); }
  async function open() {
    const c = A.active(), rec = A.current; if (!c || !c.src || c.src.type !== 'pdf') { A.toast(T('Concept map works on PDFs.', 'Kavram haritası PDF’lerde çalışır.')); return; }
    if (L.nativeShell && L.nativeShell.openMap && await L.nativeShell.openMap().catch(() => false)) { $('opts-sheet').classList.add('hidden'); return; }
    $('opts-sheet').classList.add('hidden'); const sh = $('cm-sheet'); sh.classList.remove('hidden'); $('cm-title').textContent = T('Concept map', 'Kavram haritası'); $('cm-share').textContent = T('Share', 'Paylaş'); $('cm-wait').classList.remove('hidden'); $('cm-view').classList.add('hidden'); $('cm-note').textContent = T('Reading the document…', 'Belge okunuyor…');
    cm.bookId = rec ? rec.id : 'x'; cm.edit = false; cm.sel = null; cm.linking = false;
    const ep = ++cm.epoch, r = await build(c.src, ep, (i, n) => { $('cm-note').textContent = T(`Reading the document… ${i + 1} of ${n}`, `Belge okunuyor… ${i + 1} / ${n}`); });
    if (!r || ep !== cm.epoch) return; cm.ov = loadOv(); if (r.nodes.length < 3 && !cm.ov.add.length) { $('cm-note').textContent = T('Not enough text to map. Scanned? Try OCR first.', 'Haritalamak için yeterli metin yok. Taranmış mı? Önce OCR dene.'); return; }
    cm.auto = r; cm.title = rec ? rec.title : ''; $('cm-wait').classList.add('hidden'); $('cm-view').classList.remove('hidden'); paint();
  }
  const pt = (e) => { const cv = $('cm-canvas'), r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * cv.width, (e.clientY - r.top) / r.height * cv.height]; };
  const pick = (px, py) => { let best = null, bd = 1e9; for (const n of cm.nodes) { const d = Math.hypot(n.x - px, n.y - py); if (d < n.r + 50 && d < bd) { best = n; bd = d; } } return best; };
  let drag = null;
  $('cm-canvas').addEventListener('pointerdown', (e) => { if (!cm.edit) return; const [px, py] = pt(e), n = pick(px, py); if (n) { drag = { n, sx: px, sy: py, moved: false, ox: n.x, oy: n.y }; $('cm-canvas').setPointerCapture(e.pointerId); } });
  $('cm-canvas').addEventListener('pointermove', (e) => { if (!drag) return; const [px, py] = pt(e); if (!drag.moved && Math.hypot(px - drag.sx, py - drag.sy) < 14) return; drag.moved = true; drag.n.x = Math.max(60, Math.min(1020, drag.ox + px - drag.sx)); drag.n.y = Math.max(240, Math.min(1230, drag.oy + py - drag.sy)); draw($('cm-canvas'), cm.style, cm.title, true); });
  $('cm-canvas').addEventListener('pointerup', () => { if (!drag) return; const d = drag; drag = null; if (d.moved) { cm.ov.pos[d.n.id] = [Math.round(d.n.x), Math.round(d.n.y)]; saveOv(); } else d.tap = true; if (!d.moved) nodeTap(d.n); });
  function nodeTap(n) {
    if (cm.linking && cm.sel && n.id !== cm.sel) { const k = ekey(cm.sel, n.id), ov = cm.ov, i = ov.links.findIndex(([a, b]) => ekey(a, b) === k), has = cm.edges.some((e) => ekey(cm.nodes[e.a].id, cm.nodes[e.b].id) === k);
      if (has) { if (i >= 0) ov.links.splice(i, 1); else ov.unlink.push(k); } else { ov.unlink = ov.unlink.filter((x) => x !== k); ov.links.push([cm.sel, n.id]); } cm.linking = false; saveOv(); paint(); return; }
    cm.sel = cm.sel === n.id ? null : n.id; cm.linking = false; paint();
  }
  $('cm-canvas').addEventListener('click', (e) => {
    const [px, py] = pt(e), n = pick(px, py);
    if (cm.edit) { if (!n && !drag) { cm.sel = null; cm.linking = false; paint(); } return; }
    if (n) { $('cm-close').click(); if (A.search && A.search.run) { A.search.run(n.c.label); if (A.search.openNav) A.search.openNav(); } }
  });
  $('cm-edit').onclick = () => { cm.edit = !cm.edit; cm.sel = null; cm.linking = false; paint(); };
  $('cm-tools').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, ov = cm.ov, sel = cm.nodes.find((n) => n.id === cm.sel);
    if (a === 'add') { const inp = $('cm-new'), v = inp.value.trim().replace(/\s+/g, ' '); if (!v) { inp.focus(); return; } const id = 'm:' + Date.now().toString(36); ov.add.push({ id, label: v, x: 540 + (Math.random() - 0.5) * 300, y: 760 + (Math.random() - 0.5) * 300 }); cm.sel = id; saveOv(); paint(); }
    else if (a === 'del' && sel) { ov.del.push(sel.id); if (sel.manual) { ov.add = ov.add.filter((m) => m.id !== sel.id); ov.del = ov.del.filter((x) => x !== sel.id); } ov.links = ov.links.filter(([p, q]) => p !== sel.id && q !== sel.id); cm.sel = null; saveOv(); paint(); }
    else if (a === 'ren' && sel) { const v = await L.promptSheet(T('Rename idea', 'Fikri adlandır'), sel.c.label, T('Save', 'Kaydet')); if (v) { ov.ren[sel.id] = v.slice(0, 28); saveOv(); paint(); } }
    else if (a === 'link' && sel) { cm.linking = !cm.linking; paint(); }
    else if (a === 'find' && sel) { $('cm-close').click(); if (A.search && A.search.run) { A.search.run(sel.c.label); if (A.search.openNav) A.search.openNav(); } }
    else if (a === 'reset') { if (await L.confirmSheet(T('Remove all your edits to this map?', 'Bu haritadaki tüm düzenlemelerin silinsin mi?'), T('Reset', 'Sıfırla'))) { cm.ov = { add: [], links: [], unlink: [], del: [], ren: {}, pos: {} }; saveOv(); cm.sel = null; paint(); } }
  });
  $('cm-tools').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'cm-new') { e.preventDefault(); $('cm-tools').querySelector('[data-a=add]').click(); } });
  $('o-cmap').onclick = open;
  $('cm-close').onclick = () => { cm.epoch++; $('cm-sheet').classList.add('hidden'); };
  $('cm-sheet').addEventListener('click', (e) => { if (e.target === $('cm-sheet')) $('cm-close').click(); });
  $('cm-styles').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { cm.style = +b.dataset.i; paint(); } });
  $('cm-share').onclick = async () => {
    const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350; draw(cv, cm.style, cm.title, false); const blob = await new Promise((r) => cv.toBlob(r, 'image/png')); if (!blob) return; const name = 'pagae-map.png';
    if (window.LumenNative && window.LumenNative.shareFile) { const b64 = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); }); try { window.LumenNative.shareFile(name, 'image/png', b64); return; } catch (e) { /* fall back */ } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const prevClosed = A.hooks.closed; A.hooks.closed = () => { if (prevClosed) prevClosed(); cm.epoch++; $('cm-sheet').classList.add('hidden'); };
  L.cmap = { open, state: cm, onBack() { if (!$('cm-sheet').classList.contains('hidden')) { $('cm-close').click(); return true; } return false; } };
})();
