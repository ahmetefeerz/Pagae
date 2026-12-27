/* Pagae 2.1 - notebooks: the data model, the file format, the layout for the book view, search, Markdown / text in and out.
 *
 * A notebook is a book of its own kind (type "notebook") in the library, so the shelf, favorites, collections, Recently deleted,
 * backup and sharing work for it as for any book. It is stored as one file: a ZIP without compression (the album writer) holding
 * "pagae-notebook.json" (pages, blocks, tags, recordings) and the attachments (pictures, files, recordings, imported PDF pages)
 * byte for byte under a/<id>. There is ONE content model: the classic editor edits it, and the 3D book / page viewer draw the very
 * same pages from it (render() below), so the two views can never drift apart. Handwriting made in the book or the viewer is a
 * normal annotation of the notebook (the same pens, highlighter, eraser, shapes and templates as for PDFs), kept per book page;
 * when pages are added, moved or grow, remapInk() moves every mark to the page it was written on.
 * Everything stays on the phone: no account, no cloud, no AI here. */
(() => {
  const L = window.Lumen, T = (en, tr) => L.i18n.t(en, tr);
  const MANIFEST = 'pagae-notebook.json', TYPE = 'application/x-pagae-notebook', KIND = 'pagae-notebook', ASPECT = 0.7071;
  const PW = 1000, PH = Math.round(PW / ASPECT), ML = 92, MR = 92, MT = 104, MB = 96, CW = PW - ML - MR;
  const IDX = 'lumen.nbidx', MAX_TEXT = 6000;
  const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const TEXT_TYPES = new Set(['p', 'h1', 'h2', 'h3', 'ul', 'ol', 'todo', 'quote', 'code', 'callout']);
  /** 2.3 callout: a tinted box with an icon; the icon is one of these (b.ic), the tint follows it */
  const CALLOUT_ICONS = ['💡', '⚠️', '✅', '❗', '📌', '❓'];
  const CALLOUT_TINT = { '💡': '#fff4d6', '⚠️': '#ffe9d6', '✅': '#dff5e3', '❗': '#fde0e0', '📌': '#e3ecfb', '❓': '#ece6fb' };
  const calloutIcon = (b) => (CALLOUT_ICONS.includes(b && b.ic) ? b.ic : CALLOUT_ICONS[0]);
  const PAPERS = ['lined', 'grid', 'dot', 'blank'];
  /** text colours (2.2): spans with class tc1..tc6 */
  const TEXT_COLORS = ['#d14343', '#e07b1a', '#2f9e44', '#1c7ed6', '#7048e8', '#868e96'];
  const FONTS = ['sans', 'serif', 'mono'];
  const COLORS = ['#3b5b8c', '#2f6f5e', '#8c3b4a', '#7a5a2e', '#5b4a8c', '#2e2f36', '#b8642a', '#4a7f9c'];

  // ---- inline text: a small safe subset of HTML ---------------------------------------------------------------------
  const KEEP = { SPAN: 'span', B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', S: 's', STRIKE: 's', DEL: 's', CODE: 'code', MARK: 'mark', A: 'a', BR: 'br' };
  const escH = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const okHref = (h) => /^(https?:|mailto:|#page:|#book:[\w-]+:\d+$)/i.test(String(h || '').trim());
  /** only b, i, u, s, code, mark, a (web, mail or a page of this notebook) and br survive; everything else keeps its text */
  function sanitize(html) {
    if (!html) return ''; if (!/[<&]/.test(html)) return escH(html);
    const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html'), root = doc.body.firstChild;
    const out = (n) => {
      if (n.nodeType === 3) return escH(n.nodeValue); if (n.nodeType !== 1) return '';
      const tag = KEEP[n.tagName], inner = Array.from(n.childNodes).map(out).join('');
      if (n.tagName === 'DIV' || n.tagName === 'P') return (n.previousSibling ? '<br>' : '') + inner;
      if (!tag) return inner; if (tag === 'br') return '<br>';
      if (n.tagName === 'SPAN') { const m = /\btc([1-6])\b/.exec(n.getAttribute('class') || ''); return m && inner ? `<span class="tc${m[1]}">${inner}</span>` : inner; }
      if (tag === 'a') { const h = n.getAttribute('href'); return okHref(h) ? `<a href="${escH(h.trim())}">${inner}</a>` : inner; }
      return inner ? `<${tag}>${inner}</${tag}>` : '';
    };
    return Array.from(root.childNodes).map(out).join('').replace(/(<br>)+$/, '');
  }
  function plain(html) { if (!html) return ''; if (!/[<&]/.test(html)) return html; const d = new DOMParser().parseFromString('<div>' + String(html).replace(/<br\s*\/?>/gi, '\n') + '</div>', 'text/html'); return d.body.textContent || ''; }

  // ---- the model ----------------------------------------------------------------------------------------------------
  const blk = (t, x = '', more) => Object.assign({ id: uid('k'), t, x }, more || {});
  const newPage = (title = '', blocks, more) => Object.assign({ id: uid('p'), title, parent: null, paper: null, bg: null, blocks: blocks && blocks.length ? blocks : [blk('p')], tags: [], pin: false, fav: false, created: Date.now(), updated: Date.now(), deleted: 0, audio: [] }, more || {});
  const today = () => new Date().toLocaleDateString(L.i18n.code ? L.i18n.code() : undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const TEMPLATES = {
    blank: { n: () => T('Blank', 'Boş'), pages: () => [newPage(T('Untitled page', 'Adsız sayfa'))] },
    meeting: { n: () => T('Meeting notes', 'Toplantı notları'), pages: () => [newPage(T('Meeting', 'Toplantı') + ' · ' + today(), [
      blk('h2', T('Attendees', 'Katılımcılar')), blk('ul', ''), blk('h2', T('Agenda', 'Gündem')), blk('ol', ''), blk('h2', T('Notes', 'Notlar')), blk('p', ''),
      blk('h2', T('Decisions', 'Kararlar')), blk('ul', ''), blk('h2', T('Action items', 'Yapılacaklar')), blk('todo', '')])] },
    lecture: { n: () => T('Lecture notes (Cornell)', 'Ders notu (Cornell)'), paper: 'lined', pages: () => [newPage(T('Lecture', 'Ders') + ' · ' + today(), [
      blk('h3', T('Course · Topic', 'Ders · Konu')), blk('h2', T('Key questions', 'Anahtar sorular')), blk('ul', ''), blk('h2', T('Notes', 'Notlar')), blk('p', ''),
      blk('h2', T('Summary', 'Özet')), blk('quote', T('Sum up the lecture in two or three sentences.', 'Dersi iki üç cümleyle özetle.'))])] },
    journal: { n: () => T('Journal', 'Günlük'), paper: 'lined', pages: () => [newPage(today(), [
      blk('h3', T('Grateful for', 'Minnettar olduklarım')), blk('ul', ''), blk('h3', T('Today', 'Bugün')), blk('p', ''), blk('h3', T('Tomorrow', 'Yarın')), blk('todo', '')])] },
    planner: { n: () => T('Weekly planner', 'Haftalık plan'), paper: 'grid', pages: () => {
      const days = [T('Monday', 'Pazartesi'), T('Tuesday', 'Salı'), T('Wednesday', 'Çarşamba'), T('Thursday', 'Perşembe'), T('Friday', 'Cuma'), T('Saturday', 'Cumartesi'), T('Sunday', 'Pazar')];
      return [newPage(T('This week', 'Bu hafta'), [blk('h2', T('Goals', 'Hedefler')), blk('todo', ''), ...days.flatMap((d) => [blk('h3', d), blk('todo', '')]), blk('h2', T('Notes', 'Notlar')), blk('p', '')])];
    } },
    minimal: { n: () => T('Minimalist', 'Minimalist'), paper: 'blank', pages: () => [newPage('', [blk('p', '')])] },
    course: { n: () => T('University lecture', 'Üniversite dersi'), paper: 'lined', pages: () => [newPage(T('Week 1', '1. hafta') + ' · ' + today(), [
      blk('h3', T('Course code · Lecturer', 'Ders kodu · Öğretim üyesi')), blk('h2', T('Learning outcomes', 'Öğrenme çıktıları')), blk('ul', ''), blk('h2', T('Lecture notes', 'Ders notları')), blk('p', ''),
      blk('h2', T('Definitions', 'Tanımlar')), blk('table', '', { rows: [[T('Term', 'Terim'), T('Meaning', 'Anlamı')], ['', ''], ['', '']] }), blk('h2', T('Questions to ask', 'Sorulacaklar')), blk('todo', ''), blk('h2', T('Reading', 'Okuma')), blk('ul', '')])] },
    math: { n: () => T('Mathematics', 'Matematik'), paper: 'grid', pages: () => [newPage(T('Topic', 'Konu'), [
      blk('h2', T('Definitions & theorems', 'Tanımlar ve teoremler')), blk('quote', ''), blk('h2', T('Formulas', 'Formüller')), blk('code', ''), blk('h2', T('Worked example', 'Çözümlü örnek')), blk('ol', ''),
      blk('h2', T('Practice', 'Alıştırmalar')), blk('todo', ''), blk('h2', T('Mistakes to avoid', 'Kaçınılacak hatalar')), blk('ul', '')])] },
    project: { n: () => T('Project plan', 'Proje planı'), pages: () => [newPage(T('Project', 'Proje'), [
      blk('h2', T('Goal', 'Amaç')), blk('p', ''), blk('h2', T('Milestones', 'Kilometre taşları')), blk('table', '', { rows: [[T('Milestone', 'Aşama'), T('Owner', 'Sorumlu'), T('Due', 'Tarih')], ['', '', ''], ['', '', '']] }),
      blk('h2', T('Tasks', 'Görevler')), blk('todo', ''), blk('todo', ''), blk('h2', T('Risks', 'Riskler')), blk('ul', ''), blk('h2', T('Resources', 'Kaynaklar')), blk('ul', '')])] },
    booksum: { n: () => T('Book summary', 'Kitap özeti'), pages: () => [newPage(T('Book summary', 'Kitap özeti'), [
      blk('h3', T('Title · Author', 'Kitap · Yazar')), blk('h2', T('In one sentence', 'Tek cümlede')), blk('quote', ''), blk('h2', T('Key ideas', 'Ana fikirler')), blk('ol', ''),
      blk('h2', T('Favourite quotes', 'Sevdiğim alıntılar')), blk('quote', ''), blk('h2', T('What I will apply', 'Uygulayacaklarım')), blk('todo', ''), blk('h2', T('Rating', 'Puan')), blk('p', '☆☆☆☆☆')])] },
    research: { n: () => T('Research notes', 'Araştırma notları'), pages: () => [newPage(T('Research', 'Araştırma'), [
      blk('h2', T('Research question', 'Araştırma sorusu')), blk('quote', ''), blk('h2', T('Hypothesis', 'Hipotez')), blk('p', ''), blk('h2', T('Sources', 'Kaynaklar')),
      blk('table', '', { rows: [[T('Source', 'Kaynak'), T('Finding', 'Bulgu'), T('Page', 'Sayfa')], ['', '', ''], ['', '', '']] }), blk('h2', T('Method', 'Yöntem')), blk('ol', ''), blk('h2', T('Findings', 'Bulgular')), blk('ul', ''), blk('h2', T('Next steps', 'Sonraki adımlar')), blk('todo', '')])] },
    lined: { n: () => T('Lined paper', 'Çizgili kâğıt'), paper: 'lined', pages: () => [newPage(T('Untitled page', 'Adsız sayfa'))] },
    grid: { n: () => T('Grid paper', 'Kareli kâğıt'), paper: 'grid', pages: () => [newPage(T('Untitled page', 'Adsız sayfa'))] },
    dotted: { n: () => T('Dotted paper', 'Noktalı kâğıt'), paper: 'dot', pages: () => [newPage(T('Untitled page', 'Adsız sayfa'))] },
    todo: { n: () => T('To-do list', 'Yapılacaklar listesi'), pages: () => [newPage(T('To do', 'Yapılacaklar'), [blk('todo', ''), blk('todo', ''), blk('todo', '')])] },
  };
  /** a new notebook: { title, template, paper, view, color } - every field optional */
  function create(o = {}) {
    const tpl = TEMPLATES[o.template] || TEMPLATES.blank;
    return { v: 1, kind: KIND, title: (o.title || '').trim() || T('Untitled notebook', 'Adsız not defteri'), color: COLORS.includes(o.color) ? o.color : COLORS[0], paper: PAPERS.includes(o.paper) ? o.paper : (tpl.paper || 'lined'), view: o.view === '3d' ? '3d' : 'classic', font: FONTS.includes(o.font) ? o.font : 'sans', created: Date.now(), pages: tpl.pages(), atts: {}, bookMap: [], stash: {}, _blobs: new Map(), _crc: new Map() };
  }
  /** a notebook that shows what the features do (offered once, on the empty Notes screen) */
  function sample() {
    const nb = create({ title: T('Welcome to notebooks', 'Not defterlerine hoş geldin'), color: COLORS[1] });
    const p2 = newPage(T('Lecture notes', 'Ders notları'), [blk('h2', T('Key questions', 'Anahtar sorular')), blk('ul', T('What is a cell membrane made of?', 'Hücre zarı neyden oluşur?')), blk('h2', T('Notes', 'Notlar')), blk('p', T('Write here, or open the book view and write by hand with a pen.', 'Buraya yaz ya da kitap görünümünü açıp kalemle elle yaz.'))], { tags: [T('biology', 'biyoloji')] });
    const p3 = newPage(T('To do', 'Yapılacaklar'), [blk('todo', T('Read chapter 3', '3. bölümü oku'), { ck: true }), blk('todo', T('Prepare for the quiz', 'Sınava hazırlan')), blk('todo', T('Ask the teacher about the project', 'Proje için öğretmene sor'))], { pin: true });
    nb.pages = [newPage(T('Start here', 'Buradan başla'), [
      blk('p', T('A notebook holds pages. Each page has text blocks you can add, move and change: headings, lists, to-dos, quotes, code, tables, pictures, files and voice recordings.', 'Bir not defteri sayfalardan oluşur. Her sayfada ekleyip taşıyabileceğin ve değiştirebileceğin bloklar vardır: başlıklar, listeler, yapılacaklar, alıntılar, kod, tablolar, resimler, dosyalar ve ses kayıtları.')),
      blk('h2', T('Try it', 'Dene')),
      blk('todo', T('Type / on an empty line to insert a block', 'Blok eklemek için boş satıra / yaz')),
      blk('todo', T('Tap the book icon to turn the pages in 3D and write by hand', '3B sayfa çevirmek ve elle yazmak için kitap simgesine dokun')),
      blk('todo', T('Link pages: ', 'Sayfaları bağla: ') + `<a href="#page:${p2.id}">${escH(p2.title)}</a>`),
      blk('quote', T('Everything is saved automatically on this phone.', 'Her şey bu telefonda otomatik kaydedilir.'))]), p2, p3];
    return nb;
  }
  const live = (nb) => nb.pages.filter((p) => !p.deleted);
  /** pages in reading order: every page followed by its subpages (depth first), the order the book and the page list use */
  function ordered(nb, withDeleted) {
    const ps = withDeleted ? nb.pages : live(nb), ids = new Set(ps.map((p) => p.id)), out = [], seen = new Set();
    const kids = (pid) => ps.filter((p) => (p.parent && ids.has(p.parent) ? p.parent : null) === pid);
    const walk = (pid, d) => { for (const p of kids(pid)) { if (seen.has(p.id)) continue; seen.add(p.id); out.push({ p, d }); walk(p.id, d + 1); } };
    walk(null, 0); return out;
  }
  const pageById = (nb, id) => nb.pages.find((p) => p.id === id) || null;

  // ---- the file ------------------------------------------------------------------------------------------------------
  const zip = () => { if (!L.album || !L.album._zip) throw new Error('zip'); return L.album._zip; };
  /** attachment ids the notebook still uses (pages in Recently deleted keep theirs, so they can come back whole) */
  function usedAtts(nb) {
    const u = new Set();
    for (const p of nb.pages) { if (p.bg) u.add(p.bg); for (const a of p.audio || []) u.add(a.att); for (const b of p.blocks) if (b.att) u.add(b.att); }
    return u;
  }
  function manifest(nb) {
    const used = usedAtts(nb), atts = {}; for (const id of Object.keys(nb.atts || {})) if (used.has(id) && nb._blobs.has(id)) atts[id] = nb.atts[id];
    const pages = nb.pages.map((p) => Object.assign({}, p, { blocks: p.blocks.map((b) => { const o = Object.assign({}, b); if (o.x) o.x = sanitize(o.x); if (o.rows) o.rows = o.rows.map((r) => r.map((c) => sanitize(c))); if (o.cap) o.cap = String(o.cap).slice(0, 300); return o; }) }));
    return { v: 1, kind: KIND, title: nb.title, color: nb.color, paper: nb.paper, view: nb.view, font: FONTS.includes(nb.font) ? nb.font : 'sans', book: nb.book || null, created: nb.created, pages, atts, bookMap: nb.bookMap || [], stash: nb.stash || {} };
  }
  async function pack(nb) {
    const m = manifest(nb), items = [{ path: MANIFEST, blob: new Blob([JSON.stringify(m)], { type: 'application/json' }) }];
    for (const id of Object.keys(m.atts)) { const b = nb._blobs.get(id); let c = nb._crc.get(id); if (c == null) { c = await zip().crc32(b); nb._crc.set(id, c); } items.push({ path: 'a/' + id, blob: b, crc: c }); }
    return zip().zipStore(items, null, TYPE);
  }
  async function isNotebook(blob) { try { const z = await zip().zipList(blob); return !!(z && z.has(MANIFEST)); } catch (e) { return false; } }
  /** A notebook file can come from anyone, and its text goes into the page as HTML: only what the editor itself could have written
   *  gets in. Ids keep letters, digits, - and _ (the same rule everywhere, so links between pages survive). */
  const cleanId = (v) => String(v == null ? '' : v).replace(/[^\w-]/g, '').slice(0, 64), num = (v) => (Number.isFinite(+v) ? +v : 0), text = (v, n) => String(v == null ? '' : v).slice(0, n);
  function clean(m) {
    const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []), obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
    m.title = text(m.title, 200); if (!/^#[0-9a-f]{3,8}$/i.test(m.color)) m.color = COLORS[0]; if (!PAPERS.includes(m.paper)) m.paper = 'lined';
    const block = (b) => {
      const o = Object.assign({}, b, { id: cleanId(b.id) || uid('k'), t: cleanId(b.t) || 'p' }); o.x = typeof b.x === 'string' ? sanitize(b.x) : '';
      if (b.ind != null) o.ind = Math.min(Math.max(Math.round(num(b.ind)), 0), 12); if (b.att != null) o.att = cleanId(b.att); if (b.pid != null) o.pid = cleanId(b.pid); if (b.cap != null) o.cap = text(b.cap, 300);
      if (b.url != null) o.url = okHref(b.url) ? text(b.url, 4000).trim() : ''; if (b.rows != null) o.rows = (Array.isArray(b.rows) ? b.rows : []).filter(Array.isArray).map((r) => r.map((c) => (typeof c === 'string' ? sanitize(c) : ''))); return o;
    };
    m.pages = list(m.pages).map((p) => Object.assign({}, p, { id: cleanId(p.id) || uid('p'), parent: p.parent ? cleanId(p.parent) : null, title: text(p.title, 200), tags: (Array.isArray(p.tags) ? p.tags : []).map((t) => text(t, 60)), blocks: list(p.blocks).map(block),
      audio: list(p.audio).map((r) => Object.assign({}, r, { att: cleanId(r.att), dur: num(r.dur), marks: list(r.marks).map((k) => ({ t: num(k.t), b: cleanId(k.b) })) })) }, p.bg ? { bg: cleanId(p.bg) } : {}));
    m.atts = Object.fromEntries(Object.entries(obj(m.atts)).filter(([, a]) => a && typeof a === 'object').map(([id, a]) => [cleanId(id), Object.assign({}, a, { from: id, name: text(a.name, 160), mime: text(a.mime, 100) })]));
    m.stash = obj(m.stash); m.bookMap = Array.isArray(m.bookMap) ? m.bookMap.filter(Array.isArray) : []; return m;
  }
  /** a stored notebook back into memory; the attachments become Blobs of their own (saving writes a new file that must not
   *  point into the old one) */
  async function unpack(blob) {
    const z = await zip().zipList(blob); if (!z || !z.has(MANIFEST)) return null;
    const mb = await zip().entry(blob, z.get(MANIFEST)); if (!mb) throw new Error(T('This notebook file is damaged.', 'Bu not defteri dosyası bozuk.'));
    let m; try { m = JSON.parse(await mb.text()); } catch (e) { throw new Error(T('This notebook file is damaged.', 'Bu not defteri dosyası bozuk.')); }
    if (!m || m.kind !== KIND || !Array.isArray(m.pages)) throw new Error(T('This notebook file is damaged.', 'Bu not defteri dosyası bozuk.'));
    const nb = Object.assign({ atts: {}, bookMap: [], stash: {} }, clean(m), { _blobs: new Map(), _crc: new Map() });
    for (const [id, a] of Object.entries(nb.atts)) { const ent = z.get('a/' + a.from); delete a.from; if (!ent) { delete nb.atts[id]; continue; } const s = await zip().entry(blob, ent, a.mime || ''); if (!s) continue; nb._blobs.set(id, new Blob([await s.arrayBuffer()], { type: a.mime || '' })); }
    for (const p of nb.pages) { p.blocks = Array.isArray(p.blocks) && p.blocks.length ? p.blocks : [blk('p')]; p.tags = p.tags || []; p.audio = p.audio || []; }
    if (!nb.pages.length) nb.pages.push(newPage(T('Untitled page', 'Adsız sayfa')));
    return nb;
  }
  /** adds a file to the notebook and returns its id */
  function attach(nb, blob, name, more) { const id = uid('f'); nb._blobs.set(id, blob); nb.atts[id] = Object.assign({ name: String(name || 'file').slice(0, 160), mime: blob.type || '', size: blob.size }, more || {}); return id; }

  // ---- layout: the pages as the book and the viewer show them ---------------------------------------------------------
  const FAM = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif', MONO = 'ui-monospace, "Roboto Mono", Menlo, monospace';
  const ST = {
    title: { s: 46, lh: 58, w: 700, a: 26 }, h1: { s: 38, lh: 50, w: 700, b: 22, a: 10 }, h2: { s: 31, lh: 42, w: 700, b: 18, a: 8 }, h3: { s: 26, lh: 36, w: 600, b: 14, a: 6 },
    p: { s: 24, lh: 36, w: 400, a: 8 }, ul: { s: 24, lh: 36, w: 400, a: 4 }, ol: { s: 24, lh: 36, w: 400, a: 4 }, todo: { s: 24, lh: 36, w: 400, a: 4 }, quote: { s: 24, lh: 36, w: 400, a: 10, it: 1 }, callout: { s: 24, lh: 36, w: 400, a: 14 }, code: { s: 20, lh: 30, w: 400, a: 12, mono: 1 },
  };
  const INK = '#22252b', DIM = '#7a7f89', LINK = '#2d5fb3';
  let mctx = null; const measure = () => (mctx || (mctx = document.createElement('canvas').getContext('2d')));
  const fontOf = (st, f) => `${f.i || st.it ? 'italic ' : ''}${f.b ? 700 : st.w} ${f.c ? Math.round(st.s * 0.9) : st.s}px ${f.c || st.mono ? MONO : FAM}`;
  /** inline HTML -> runs [{ s, f: { b, i, u, s, c, m, a } }] */
  function runs(html) {
    const out = []; if (!html) return out;
    if (!/[<&]/.test(html)) { out.push({ s: html, f: {} }); return out; }
    const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
    const walk = (n, f) => {
      if (n.nodeType === 3) { if (n.nodeValue) out.push({ s: n.nodeValue, f }); return; } if (n.nodeType !== 1) return;
      if (n.tagName === 'BR') { out.push({ s: '\n', f }); return; }
      const g = Object.assign({}, f), t = n.tagName; if (t === 'B' || t === 'STRONG') g.b = 1; else if (t === 'I' || t === 'EM') g.i = 1; else if (t === 'U') g.u = 1; else if (t === 'S' || t === 'DEL' || t === 'STRIKE') g.s = 1; else if (t === 'CODE') g.c = 1; else if (t === 'MARK') g.m = 1; else if (t === 'A') g.a = n.getAttribute('href') || ''; else if (t === 'SPAN') { const m = /\btc([1-6])\b/.exec(n.getAttribute('class') || ''); if (m) g.k = TEXT_COLORS[m[1] - 1]; }
      for (const k of n.childNodes) walk(k, g);
    };
    walk(doc.body.firstChild, {}); return out;
  }
  /** lays out text runs in a box: returns lines [{ toks: [{ s, x, w, f }], h }] */
  function wrap(rs, st, maxW) {
    const g = measure(), lines = [{ toks: [], w: 0 }];
    for (const r of rs) {
      g.font = fontOf(st, r.f); const parts = r.s.split(/(\n|\s+)/);
      for (const s of parts) {
        if (!s) continue; let line = lines[lines.length - 1];
        if (s === '\n') { lines.push({ toks: [], w: 0 }); continue; }
        if (/^\s+$/.test(s)) { if (!line.toks.length) continue; const w = g.measureText(' ').width; line.toks.push({ s: ' ', x: line.w, w, f: r.f, sp: 1 }); line.w += w; continue; }
        let w = g.measureText(s).width;
        if (line.w + w > maxW && line.toks.length) { while (line.toks.length && line.toks[line.toks.length - 1].sp) line.w -= line.toks.pop().w; line = { toks: [], w: 0 }; lines.push(line); }
        if (w > maxW) { // a very long word or URL: cut it
          let cur = ''; for (const ch of s) { const cw = g.measureText(cur + ch).width; if (cw > maxW - line.w && cur) { line.toks.push({ s: cur, x: line.w, w: g.measureText(cur).width, f: r.f }); line = { toks: [], w: 0 }; lines.push(line); cur = ch; } else cur += ch; }
          s && (w = g.measureText(cur).width); line.toks.push({ s: cur, x: line.w, w, f: r.f }); line.w += w; continue;
        }
        line.toks.push({ s, x: line.w, w, f: r.f }); line.w += w;
      }
    }
    return lines;
  }
  const fmtDur = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  /** every page of the notebook as book pages: { pages: [{ pid, sub, ops, words, text }], map: [[pid, n], ...] } */
  function layout(nb) {
    const out = [], map = []; let ln = 0;
    for (const { p } of ordered(nb)) {
      const start = out.length; let pg = null, y = 0;
      const page = (cont) => { pg = { pid: p.id, sub: out.length - start, ops: [], words: [], text: [] }; out.push(pg); y = MT; if (cont) { pg.ops.push({ k: 't', s: p.title || T('Untitled page', 'Adsız sayfa'), x: ML, y: MT - 50, f: `400 18px ${FAM}`, c: DIM }); } };
      const room = (h) => { if (y + h > PH - MB && y > MT + 1) page(true); };
      const textLines = (rs, st, x, maxW, color, extra) => {
        const lines = wrap(rs, st, maxW);
        for (const line of lines) {
          room(st.lh); const base = y + st.lh * 0.74; ln++;
          if (extra && extra.first) { extra.first(base); extra.first = null; }
          for (const tk of line.toks) {
            if (tk.sp) continue; const f = tk.f, c = f.a ? LINK : f.k || color;
            pg.ops.push({ k: 't', s: tk.s, x: x + tk.x, y: base, f: fontOf(st, f), c, u: f.u || f.a, st: f.s, m: f.m, w: tk.w, cb: f.c ? st.s * 0.9 : 0 });
            pg.words.push({ t: tk.s, x: (x + tk.x) / PW, y: (base - st.s * 0.82) / PH, w: tk.w / PW, h: (st.s * 1.08) / PH, ln });
          }
          pg.text.push(line.toks.map((t) => t.s).join('')); y += st.lh;
        }
        if (!lines.length || !lines[0].toks.length && lines.length === 1) { /* empty block: keeps its line */ }
      };
      if (p.bg && nb._blobs.has(p.bg)) { page(false); pg.ops.push({ k: 'bg', att: p.bg }); const hasText = p.blocks.some((b) => (b.x && plain(b.x).trim()) || !TEXT_TYPES.has(b.t)); if (!hasText) { map.push([p.id, out.length - start]); continue; } page(true); }
      else { page(false); textLines(runs(escH(p.title || T('Untitled page', 'Adsız sayfa'))), ST.title, ML, CW, INK); y += ST.title.a; if (p.tags && p.tags.length) { pg.ops.push({ k: 't', s: p.tags.map((t) => '#' + t).join('  '), x: ML, y: y + 4, f: `500 18px ${FAM}`, c: DIM }); y += 30; } }
      let num = 0;
      for (const b of p.blocks) {
        const st = ST[b.t] || ST.p; if (b.t !== 'ol') num = 0;
        if (TEXT_TYPES.has(b.t)) {
          const empty = !b.x || !plain(b.x).trim(); if (st.b) y += st.b;
          const ind = (b.ind || 0) * 36;
          if (b.t === 'code') {
            const lines = String(plain(b.x)).split('\n'), lh = st.lh, pad = 14; room(lh + pad * 2); const y0 = y; y += pad;
            const rect = { k: 'box', x: ML, y: y0, w: CW, h: 0, c: '#f1f2f5' }; pg.ops.push(rect); let curPg = pg;
            for (const l of lines) { const before = pg; textLines([{ s: l || ' ', f: {} }], st, ML + pad, CW - pad * 2, '#30343c'); if (pg !== before) curPg = null; }
            if (curPg === pg) rect.h = y - y0 + pad; else rect.h = 0; y += pad + st.a; continue;
          }
          if (empty && b.t === 'p') { y += st.lh * 0.6; continue; }
          let x = ML + ind, w = CW - ind; const firstMark = {};
          if (b.t === 'ul') { x += 34; w -= 34; firstMark.first = (base) => pg.ops.push({ k: 'dot', x: x - 20, y: base - st.s * 0.32, r: 4.5, c: INK }); }
          else if (b.t === 'ol') { num++; const n = num; x += 40; w -= 40; firstMark.first = (base) => pg.ops.push({ k: 't', s: n + '.', x: x - 38, y: base, f: `500 ${st.s}px ${FAM}`, c: INK }); }
          else if (b.t === 'todo') { x += 42; w -= 42; firstMark.first = (base) => pg.ops.push({ k: 'check', x: x - 40, y: base - st.s * 0.78, s: st.s * 0.86, on: !!b.ck }); }
          else if (b.t === 'quote') { x += 26; w -= 26; }
          let cbox = null;
          if (b.t === 'callout') { room(st.lh + 28); const ic = calloutIcon(b); cbox = { k: 'box', x: ML + ind, y, w: CW - ind, h: 0, c: CALLOUT_TINT[ic] }; pg.ops.push(cbox); y += 14; x += 56; w -= 72; firstMark.first = (base) => pg.ops.push({ k: 't', s: ic, x: x - 42, y: base, f: `400 ${st.s}px ${FAM}`, c: INK }); }
          const y0 = y, pg0 = pg;
          textLines(empty ? [{ s: ' ', f: {} }] : runs(b.x), st, x, w, b.t === 'todo' && b.ck ? DIM : b.t === 'quote' ? '#4a4f59' : INK, firstMark);
          if (cbox) { if (pg === pg0) cbox.h = y - cbox.y + 14; y += 14; }
          if (b.t === 'quote') pg.ops.push({ k: 'bar', x: ML + ind + 4, y: pg === pg0 ? y0 + 4 : MT, h: y - (pg === pg0 ? y0 : MT) - 8, c: '#c3c8d2' });
          y += st.a;
        } else if (b.t === 'hr') { room(30); pg.ops.push({ k: 'hr', x: ML, y: y + 14, w: CW }); y += 30; }
        else if (b.t === 'img' && b.att && nb._blobs.has(b.att)) {
          const a = nb.atts[b.att] || {}, nw = a.w || 800, nh = a.h || 600; let w = Math.min(CW, nw), h = (w * nh) / nw; const maxH = PH - MT - MB - 60; if (h > maxH) { h = maxH; w = (h * nw) / nh; }
          room(h + 16); pg.ops.push({ k: 'img', att: b.att, x: ML + (CW - w) / 2, y: y + 6, w, h }); y += h + 14;
          if (b.cap) textLines(runs(escH(b.cap)), { s: 19, lh: 28, w: 400, it: 1 }, ML, CW, DIM);
          y += 8;
        } else if (b.t === 'table' && b.rows && b.rows.length) {
          const cols = Math.max(1, ...b.rows.map((r) => r.length)), cw = CW / cols, tst = { s: 19, lh: 27, w: 400 }, pad = 10;
          y += 6;
          b.rows.forEach((r, ri) => {
            const cells = Array.from({ length: cols }, (_, ci) => wrap(runs(r[ci] || ''), ri === 0 ? Object.assign({}, tst, { w: 700 }) : tst, cw - pad * 2).slice(0, 6));
            const rh = Math.max(1, ...cells.map((c) => c.length)) * tst.lh + pad * 2; room(rh);
            pg.ops.push({ k: 'cell', x: ML, y, w: CW, h: rh, head: ri === 0, cols, cw });
            cells.forEach((c, ci) => c.forEach((line, li) => { const base = y + pad + li * tst.lh + tst.lh * 0.74; for (const tk of line.toks) if (!tk.sp) { pg.ops.push({ k: 't', s: tk.s, x: ML + ci * cw + pad + tk.x, y: base, f: fontOf(ri === 0 ? Object.assign({}, tst, { w: 700 }) : tst, tk.f), c: INK, w: tk.w }); pg.words.push({ t: tk.s, x: (ML + ci * cw + pad + tk.x) / PW, y: (base - tst.s * 0.82) / PH, w: tk.w / PW, h: tst.s * 1.08 / PH, ln: ++ln }); } pg.text.push(line.toks.map((t) => t.s).join('')); }));
            y += rh;
          });
          y += 14;
        } else if (b.t === 'file' || b.t === 'link' || b.t === 'audio' || b.t === 'page') {
          let label = '', sub = '', icon = '';
          if (b.t === 'file') { const a = nb.atts[b.att] || {}; label = a.name || T('File', 'Dosya'); sub = fmtSize(a.size); icon = 'file'; }
          else if (b.t === 'link') { label = b.x ? plain(b.x) : b.url || ''; sub = b.url || ''; icon = 'link'; }
          else if (b.t === 'audio') { const r = (p.audio || []).find((x) => x.att === b.att) || {}; label = T('Voice recording', 'Ses kaydı') + ' · ' + fmtDur(r.dur); sub = r.at ? new Date(r.at).toLocaleString() : ''; icon = 'audio'; }
          else { const q = pageById(nb, b.pid); if (!q || q.deleted) continue; label = q.title || T('Untitled page', 'Adsız sayfa'); sub = T('Subpage', 'Alt sayfa'); icon = 'page'; }
          room(70); pg.ops.push({ k: 'chip', x: ML, y: y + 4, w: Math.min(CW, 620), h: 60, icon, label, sub }); pg.text.push(label); y += 76;
        }
      }
      map.push([p.id, out.length - start]);
    }
    if (!out.length) { out.push({ pid: null, sub: 0, ops: [], words: [], text: [] }); }
    out.forEach((pg, i) => { pg.no = i + 1; pg.text = pg.text.join('\n'); });
    return { pages: out, map };
  }
  const fmtSize = (n) => (!n ? '' : n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB');

  // ---- drawing a page -------------------------------------------------------------------------------------------------
  const PAPER = '#fffdf7';
  function paper(g, kind, k) {
    g.fillStyle = PAPER; g.fillRect(0, 0, PW * k, PH * k);
    if (kind === 'lined') { g.fillStyle = '#c8d5e8'; for (let y = MT + 36; y < PH - MB + 30; y += 36) g.fillRect(0, (y - 9) * k, PW * k, Math.max(1, 1.4 * k)); g.fillStyle = '#efb7b7'; g.fillRect((ML - 22) * k, 0, Math.max(1, 1.6 * k), PH * k); }
    else if (kind === 'grid') { g.fillStyle = '#d6dfec'; for (let x = 0; x <= PW; x += 40) g.fillRect(x * k, 0, Math.max(1, k), PH * k); for (let y = 0; y <= PH; y += 40) g.fillRect(0, y * k, PW * k, Math.max(1, k)); }
    else if (kind === 'dot') { g.fillStyle = '#b9c3d3'; const r = Math.max(1, 2.2 * k); for (let x = 40; x < PW; x += 40) for (let y = 40; y < PH; y += 40) { g.beginPath(); g.arc(x * k, y * k, r, 0, 6.2832); g.fill(); } }
  }
  const ICON = {
    file: 'M7 3h7l5 5v13H7z M14 3v5h5', link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1 M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
    audio: 'M12 4a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3z M6 11a6 6 0 0 0 12 0 M12 17v3', page: 'M7 3h10v18H7z M10 8h4 M10 12h4',
  };
  function chip(g, op) {
    g.save(); g.fillStyle = '#f2f4f8'; g.strokeStyle = '#d9dee7'; g.lineWidth = 1.5; const r = 12;
    g.beginPath(); g.moveTo(op.x + r, op.y); g.arcTo(op.x + op.w, op.y, op.x + op.w, op.y + op.h, r); g.arcTo(op.x + op.w, op.y + op.h, op.x, op.y + op.h, r); g.arcTo(op.x, op.y + op.h, op.x, op.y, r); g.arcTo(op.x, op.y, op.x + op.w, op.y, r); g.closePath(); g.fill(); g.stroke();
    g.translate(op.x + 16, op.y + 16); g.scale(1.15, 1.15); g.strokeStyle = '#4a5160'; g.lineWidth = 1.8; g.lineCap = 'round'; g.lineJoin = 'round'; for (const d of ICON[op.icon].split(' M')) g.stroke(new Path2D(d[0] === 'M' ? d : 'M' + d)); g.restore();
    g.save(); g.fillStyle = INK; g.font = `600 21px ${FAM}`; const lab = clip(g, op.label, op.w - 80); g.fillText(lab, op.x + 64, op.y + 27); g.fillStyle = DIM; g.font = `400 16px ${FAM}`; g.fillText(clip(g, op.sub || '', op.w - 80), op.x + 64, op.y + 48); g.restore();
  }
  const clip = (g, s, w) => { s = String(s || ''); if (g.measureText(s).width <= w) return s; while (s.length > 1 && g.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; };

  /** a book source for the reader and the viewer, made from the notebook in memory */
  function source(nb) {
    let lay = layout(nb); const bms = new Map();
    const bitmap = async (att, px) => {
      const key = att + '@' + (px > 1100 ? 2 : 1); if (bms.has(key)) { const v = bms.get(key); bms.delete(key); bms.set(key, v); return v; }
      const blob = nb._blobs.get(att); if (!blob) return null; const a = nb.atts[att] || {}; const o = {};
      if (a.w && a.w > (px > 1100 ? 2200 : 1100)) { o.resizeWidth = px > 1100 ? 2200 : 1100; o.resizeQuality = 'high'; }
      let bm = null; try { bm = await createImageBitmap(blob, Object.assign({ imageOrientation: 'from-image' }, o)); } catch (e) { try { bm = await createImageBitmap(blob); } catch (x) { bm = null; } }
      bms.set(key, bm); while (bms.size > 10) { const [k0, v0] = bms.entries().next().value; bms.delete(k0); if (v0 && v0.close) v0.close(); }
      return bm;
    };
    return {
      type: 'notebook', aspect: ASPECT, nb,
      get count() { return lay.pages.length; },
      get map() { return lay.map; },
      relayout() { lay = layout(nb); return lay; },
      pageOf(pid) { let o = 0; for (const [id, n] of lay.map) { if (id === pid) return o; o += n; } return 0; },
      pidAt(i) { const p = lay.pages[i]; return p ? p.pid : null; },
      async render(i, targetH) {
        const pg = lay.pages[Math.max(0, Math.min(lay.pages.length - 1, i))], H = Math.max(16, Math.round(targetH)), W = Math.round(H * ASPECT), k = H / PH;
        const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
        const p = pg.pid && pageById(nb, pg.pid); paper(g, (p && p.paper) || nb.paper, k);
        g.save(); g.scale(k, k); g.textBaseline = 'alphabetic';
        for (const op of pg.ops) {
          if (op.k === 't') {
            g.font = op.f; if (op.m) { g.fillStyle = 'rgba(253,224,71,.55)'; g.fillRect(op.x - 1, op.y - 22, op.w + 2, 30); } if (op.cb) { g.fillStyle = '#eceef2'; g.fillRect(op.x - 2, op.y - op.cb * 0.85, op.w + 4, op.cb * 1.15); }
            g.fillStyle = op.c; g.fillText(op.s, op.x, op.y);
            if (op.u) g.fillRect(op.x, op.y + 3, op.w, 1.6); if (op.st) g.fillRect(op.x, op.y - 8, op.w, 1.8);
          } else if (op.k === 'bg') { const bm = await bitmap(op.att, H); if (bm) { const s = Math.min(PW / bm.width, PH / bm.height), w = bm.width * s, h = bm.height * s; g.fillStyle = '#fff'; g.fillRect((PW - w) / 2, (PH - h) / 2, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(bm, (PW - w) / 2, (PH - h) / 2, w, h); } }
          else if (op.k === 'img') { const bm = await bitmap(op.att, op.w * k); if (bm) { g.imageSmoothingQuality = 'high'; g.drawImage(bm, op.x, op.y, op.w, op.h); } else { g.fillStyle = '#eceef2'; g.fillRect(op.x, op.y, op.w, op.h); } }
          else if (op.k === 'dot') { g.fillStyle = op.c; g.beginPath(); g.arc(op.x, op.y, op.r, 0, 6.2832); g.fill(); }
          else if (op.k === 'check') { g.strokeStyle = op.on ? '#2f6f5e' : '#7a7f89'; g.lineWidth = 2.2; g.strokeRect(op.x, op.y, op.s, op.s); if (op.on) { g.fillStyle = '#2f6f5e'; g.fillRect(op.x, op.y, op.s, op.s); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(op.x + op.s * 0.22, op.y + op.s * 0.52); g.lineTo(op.x + op.s * 0.42, op.y + op.s * 0.72); g.lineTo(op.x + op.s * 0.8, op.y + op.s * 0.3); g.stroke(); } }
          else if (op.k === 'box') { if (op.h) { g.fillStyle = op.c; g.globalCompositeOperation = 'multiply'; g.fillRect(op.x, op.y, op.w, op.h); g.globalCompositeOperation = 'source-over'; } }
          else if (op.k === 'bar') { g.fillStyle = op.c; g.fillRect(op.x, op.y, 4, Math.max(0, op.h)); }
          else if (op.k === 'hr') { g.fillStyle = '#c9ced8'; g.fillRect(op.x, op.y, op.w, 2); }
          else if (op.k === 'cell') { g.strokeStyle = '#c9ced8'; g.lineWidth = 1.5; if (op.head) { g.fillStyle = '#eef1f6'; g.globalCompositeOperation = 'multiply'; g.fillRect(op.x, op.y, op.w, op.h); g.globalCompositeOperation = 'source-over'; } g.strokeRect(op.x, op.y, op.w, op.h); for (let c2 = 1; c2 < op.cols; c2++) { g.beginPath(); g.moveTo(op.x + c2 * op.cw, op.y); g.lineTo(op.x + c2 * op.cw, op.y + op.h); g.stroke(); } }
          else if (op.k === 'chip') chip(g, op);
        }
        if (!(p && p.bg && pg.sub === 0)) { g.fillStyle = DIM; g.font = `400 17px ${FAM}`; g.textAlign = 'center'; g.fillText(String(pg.no), PW / 2, PH - 44); }
        g.restore(); return c;
      },
      async text(i) { const p = lay.pages[i]; return p ? p.text : ''; },
      async words(i) { const p = lay.pages[i]; return p ? p.words : []; },
      close() { for (const v of bms.values()) if (v && v.close) v.close(); bms.clear(); },
    };
  }
  /** the cover shown on the shelf: the notebook colour, a spine and the title */
  function cover(nb, h = 360) {
    const W = Math.round(h * ASPECT), c = document.createElement('canvas'); c.width = W; c.height = h; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, W, h); gr.addColorStop(0, nb.color); gr.addColorStop(1, shade(nb.color, -0.28)); g.fillStyle = gr; g.fillRect(0, 0, W, h);
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, 0, W * 0.07, h); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(W * 0.07, 0, Math.max(1, W * 0.008), h);
    g.fillStyle = 'rgba(255,253,247,.94)'; const lx = W * 0.2, ly = h * 0.28, lw = W * 0.68, lh = h * 0.24; g.fillRect(lx, ly, lw, lh);
    g.fillStyle = '#22252b'; g.textAlign = 'center'; let fs = Math.round(h * 0.06); g.font = `700 ${fs}px ${FAM}`;
    const words = String(nb.title).split(/\s+/), lines = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > lw * 0.88 && cur) { lines.push(cur); cur = w; } else cur = t; } if (cur) lines.push(cur);
    const show = lines.slice(0, 3); if (lines.length > 3) show[2] = clip(g, show[2] + '…', lw * 0.88);
    show.forEach((l, i) => g.fillText(clip(g, l, lw * 0.9), lx + lw / 2, ly + lh / 2 + (i - (show.length - 1) / 2) * fs * 1.2 + fs * 0.35));
    g.fillStyle = 'rgba(255,255,255,.78)'; g.font = `500 ${Math.round(h * 0.035)}px ${FAM}`; g.fillText(T('{0} pages', '{0} sayfa').replace('{0}', live(nb).length), W * 0.535, h * 0.9);
    return c.toDataURL('image/jpeg', 0.85);
  }
  function shade(hex, f) { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, m = (v) => Math.max(0, Math.min(255, Math.round(v + (f < 0 ? v * f : (255 - v) * f)))); return '#' + ((1 << 24) | (m(r) << 16) | (m(g) << 8) | m(b)).toString(16).slice(1); }

  /** the handwriting (annotations, kept per book page) follows its note page when pages are added, moved, grow or shrink.
   *  Marks on a page that went to Recently deleted wait in nb.stash and come back with it. */
  function remapInk(bookId, nb, map) {
    const key = 'lumen.hl.' + bookId, old = nb.bookMap || []; let items = [];
    try { items = JSON.parse(L.kv.getItem(key) || '[]'); } catch (e) { items = []; }
    const same = old.length === map.length && old.every((x, i) => x[0] === map[i][0] && x[1] === map[i][1]);
    nb.stash = nb.stash || {}; const stashed = Object.keys(nb.stash).some((pid) => map.some((m) => m[0] === pid));
    if (same && !stashed) { nb.bookMap = map; return false; }
    const oldAt = []; old.forEach(([pid, n]) => { for (let s = 0; s < n; s++) oldAt.push([pid, s]); });
    const start = {}, cnt = {}; let o = 0; map.forEach(([pid, n]) => { start[pid] = o; cnt[pid] = n; o += n; });
    const out = [], total = o;
    for (const a of items) {
      if (!a || typeof a.page !== 'number') continue; const ref = oldAt[a.page] || (oldAt.length ? oldAt[oldAt.length - 1] : null);
      if (!ref) { out.push(Object.assign(a, { page: Math.min(a.page, Math.max(0, total - 1)) })); continue; }
      const [pid, s] = ref;
      if (pid in start) out.push(Object.assign(a, { page: start[pid] + Math.min(s, cnt[pid] - 1) }));
      else if (pageById(nb, pid)) (nb.stash[pid] = nb.stash[pid] || []).push(Object.assign(a, { sub: s }));
    }
    for (const pid of Object.keys(nb.stash)) {
      if (pid in start) { for (const a of nb.stash[pid]) { a.page = start[pid] + Math.min(a.sub || 0, cnt[pid] - 1); delete a.sub; out.push(a); } delete nb.stash[pid]; }
      else if (!pageById(nb, pid)) delete nb.stash[pid];
    }
    L.kv.setItem(key, JSON.stringify(out)); nb.bookMap = map; return true;
  }
  /** how many marks each note page has: { pid: n } */
  function inkCount(bookId, nb) {
    let items = []; try { items = JSON.parse(L.kv.getItem('lumen.hl.' + bookId) || '[]'); } catch (e) { /* none */ }
    const at = []; (nb.bookMap || []).forEach(([pid, n]) => { for (let s = 0; s < n; s++) at.push(pid); });
    const c = {}; for (const a of items) { const pid = at[a.page]; if (pid) c[pid] = (c[pid] || 0) + 1; } for (const [pid, l] of Object.entries(nb.stash || {})) c[pid] = (c[pid] || 0) + l.length; return c;
  }

  // ---- search ---------------------------------------------------------------------------------------------------------
  const readIdx = () => { try { return JSON.parse(L.kv.getItem(IDX) || '{}') || {}; } catch (e) { return {}; } };
  function pageText(nb, p) { const parts = []; for (const b of p.blocks) { if (b.x) parts.push(plain(b.x)); if (b.rows) parts.push(b.rows.map((r) => r.map(plain).join(' ')).join('\n')); if (b.cap) parts.push(b.cap); if (b.url) parts.push(b.url); } return parts.join('\n').replace(/\s+\n/g, '\n').trim(); }
  const linksOf = (p) => { const out = new Set(); for (const b of p.blocks) { if (b.t === 'page' && b.pid) out.add(b.pid); const re = /href="#page:([a-z0-9]+)"/gi; let m; while ((m = re.exec(b.x || ''))) out.add(m[1]); } return [...out]; };
  /** keeps the small search index of one notebook (title, text, tags, file names, links between pages) */
  function index(rec, nb) {
    const all = readIdx();
    all[rec.id] = { t: nb.title, c: nb.color, u: Date.now(), pages: nb.pages.map((p) => ({ id: p.id, t: p.title || '', x: pageText(nb, p).slice(0, MAX_TEXT), g: p.tags || [], f: p.blocks.filter((b) => b.att && nb.atts[b.att] && b.t !== 'audio').map((b) => nb.atts[b.att].name), l: linksOf(p), u: p.updated || 0, pin: !!p.pin, fav: !!p.fav, d: p.deleted ? 1 : 0, par: p.parent || null })) };
    L.kv.setItem(IDX, JSON.stringify(all));
  }
  function unindex(id) { const all = readIdx(); if (all[id]) { delete all[id]; L.kv.setItem(IDX, JSON.stringify(all)); } }
  const fold = (s) => String(s || '').toLocaleLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
  /** search every notebook (ids = the live notebooks of the library): [{ nb, nbTitle, pid, title, where, snippet, score }] */
  function search(q, ids) {
    const all = readIdx(), want = fold(q).trim(); if (!want) return [];
    const terms = want.split(/\s+/).filter(Boolean), out = [];
    for (const [nbId, n] of Object.entries(all)) {
      if (ids && !ids.has(nbId)) continue;
      for (const p of n.pages) {
        if (p.d) continue; const ft = fold(p.t), fx = fold(p.x), fg = p.g.map((t) => fold(t)), ff = p.f.map(fold), fn = fold(n.t);
        let score = 0, where = ''; let ok = true;
        for (const t of terms) {
          const tag = t.replace(/^#/, ''); let s = 0;
          if (ft.includes(t)) { s = 6; where = where || 'title'; } else if (fg.some((g) => g.includes(tag))) { s = 5; where = where || 'tag'; } else if (fx.includes(t)) { s = 3; where = where || 'text'; } else if (ff.some((f) => f.includes(t))) { s = 3; where = where || 'file'; } else if (fn.includes(t)) { s = 1; where = where || 'notebook'; }
          if (!s) { ok = false; break; } score += s;
        }
        if (!ok) continue;
        let snippet = ''; const at = fx.indexOf(terms[0]); if (at >= 0) { const a = Math.max(0, at - 40); snippet = (a ? '…' : '') + p.x.slice(a, at + 90).replace(/\s+/g, ' ') + '…'; }
        else if (where === 'file') snippet = p.f.find((f) => fold(f).includes(terms[0])) || ''; else if (where === 'tag') snippet = p.g.map((t) => '#' + t).join(' ');
        out.push({ nb: nbId, nbTitle: n.t, color: n.c, pid: p.id, title: p.t, where, snippet, score: score + (p.pin ? 1 : 0), u: p.u });
      }
    }
    return out.sort((a, b) => b.score - a.score || b.u - a.u).slice(0, 80);
  }
  function backlinks(nbId, pid) { const n = readIdx()[nbId]; if (!n) return []; return n.pages.filter((p) => !p.d && p.id !== pid && p.l.includes(pid)).map((p) => ({ id: p.id, t: p.t })); }
  function allPages(ids) { const out = []; for (const [nbId, n] of Object.entries(readIdx())) { if (ids && !ids.has(nbId)) continue; for (const p of n.pages) if (!p.d) out.push(Object.assign({ nb: nbId, nbTitle: n.t, color: n.c }, p)); } return out; }

  // ---- Markdown and plain text ------------------------------------------------------------------------------------------
  function mdInline(html) {
    if (!html) return ''; if (!/[<&]/.test(html)) return html.replace(/([*_`\[\]])/g, '\\$1');
    const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
    const w = (n) => { if (n.nodeType === 3) return n.nodeValue.replace(/([*_`\[\]])/g, '\\$1'); if (n.nodeType !== 1) return ''; const s = Array.from(n.childNodes).map(w).join(''), t = n.tagName;
      if (t === 'BR') return '  \n'; if (!s.trim()) return s; if (t === 'B' || t === 'STRONG') return `**${s}**`; if (t === 'I' || t === 'EM') return `*${s}*`; if (t === 'S' || t === 'DEL') return `~~${s}~~`; if (t === 'CODE') return '`' + n.textContent + '`'; if (t === 'U') return `<u>${s}</u>`; if (t === 'MARK') return `==${s}==`;
      if (t === 'A') { const h = n.getAttribute('href') || ''; return h.startsWith('#page:') ? `[[${s}]]` : `[${s}](${h})`; } return s; };
    return Array.from(doc.body.firstChild.childNodes).map(w).join('');
  }
  function toMarkdown(nb, pids) {
    const out = [], sel = pids ? new Set(pids) : null; let first = true;
    for (const { p, d } of ordered(nb)) {
      if (sel && !sel.has(p.id)) continue; if (!first) out.push(''); first = false;
      out.push('#'.repeat(Math.min(3, (sel && sel.size === 1 ? 0 : d) + 1)) + ' ' + (p.title || T('Untitled page', 'Adsız sayfa')));
      if (p.tags && p.tags.length) out.push(p.tags.map((t) => '#' + t.replace(/\s+/g, '-')).join(' '));
      out.push(''); let n = 0;
      for (const b of p.blocks) {
        const ind = '  '.repeat(b.ind || 0); if (b.t !== 'ol') n = 0;
        if (b.t === 'p') out.push(mdInline(b.x), ''); else if (b.t === 'h1') out.push('## ' + mdInline(b.x), ''); else if (b.t === 'h2') out.push('### ' + mdInline(b.x), ''); else if (b.t === 'h3') out.push('#### ' + mdInline(b.x), '');
        else if (b.t === 'ul') out.push(ind + '- ' + mdInline(b.x)); else if (b.t === 'ol') out.push(ind + (++n) + '. ' + mdInline(b.x)); else if (b.t === 'todo') out.push(ind + (b.ck ? '- [x] ' : '- [ ] ') + mdInline(b.x));
        else if (b.t === 'quote') out.push(...plain(b.x).split('\n').map((l) => '> ' + l), '');
        else if (b.t === 'callout') out.push(...plain(b.x).split('\n').map((l, k) => '> ' + (k ? '' : calloutIcon(b) + ' ') + l), ''); else if (b.t === 'code') out.push('```', plain(b.x), '```', ''); else if (b.t === 'hr') out.push('---', '');
        else if (b.t === 'table' && b.rows && b.rows.length) { const cols = Math.max(...b.rows.map((r) => r.length)); const row = (r) => '| ' + Array.from({ length: cols }, (_, i) => mdInline(r[i] || '').replace(/\|/g, '\\|')).join(' | ') + ' |'; out.push(row(b.rows[0]), '|' + ' --- |'.repeat(cols), ...b.rows.slice(1).map(row), ''); }
        else if (b.t === 'img') out.push(`![${(b.cap || (nb.atts[b.att] || {}).name || '').replace(/[\[\]]/g, '')}](${(nb.atts[b.att] || {}).name || 'image'})`, '');
        else if (b.t === 'file') out.push(`📎 ${(nb.atts[b.att] || {}).name || T('File', 'Dosya')}`, ''); else if (b.t === 'link') out.push(`[${plain(b.x) || b.url}](${b.url})`, '');
        else if (b.t === 'audio') { const r = (p.audio || []).find((x) => x.att === b.att) || {}; out.push(`🎙 ${T('Voice recording', 'Ses kaydı')} (${fmtDur(r.dur)})`, ''); }
        else if (b.t === 'page') { const q = pageById(nb, b.pid); if (q && !q.deleted) out.push(`[[${q.title}]]`, ''); }
        if (['ul', 'ol', 'todo'].includes(b.t)) { const nx = p.blocks[p.blocks.indexOf(b) + 1]; if (!nx || !['ul', 'ol', 'todo'].includes(nx.t)) out.push(''); }
      }
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }
  /** 2.3: the notebook (or some pages) as one self-contained HTML file that any browser or word processor opens. Typed text keeps
   *  its formatting; pictures are embedded; files and recordings are named; handwriting is not included (PDF export has it). */
  async function toHtml(nb, pids) {
    const sel = pids ? new Set(pids) : null, out = [], dataUrl = (b) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(''); r.readAsDataURL(b); });
    const inl = (x) => sanitize(x || '').replace(/href="#(page|book):[^"]*"/g, 'href="#"');
    for (const { p, d } of ordered(nb)) {
      if (sel && !sel.has(p.id)) continue;
      out.push(`<section class="page"><h${Math.min(3, (sel && sel.size === 1 ? 0 : d) + 1)}>${escH(p.title || T('Untitled page', 'Adsız sayfa'))}</h${Math.min(3, (sel && sel.size === 1 ? 0 : d) + 1)}>`);
      if (p.tags && p.tags.length) out.push(`<p class="tags">${p.tags.map((t) => '#' + escH(t)).join(' ')}</p>`);
      let list = null; const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
      for (const b of p.blocks) {
        const lt = b.t === 'ul' || b.t === 'todo' ? 'ul' : b.t === 'ol' ? 'ol' : null;
        if (lt !== list) { close(); if (lt) { out.push(`<${lt}>`); list = lt; } }
        const st = b.ind ? ` style="margin-left:${(b.ind | 0) * 1.5}em"` : '';
        if (b.t === 'p') out.push(`<p${st}>${inl(b.x) || '&nbsp;'}</p>`); else if (b.t === 'h1') out.push(`<h2>${inl(b.x)}</h2>`); else if (b.t === 'h2') out.push(`<h3>${inl(b.x)}</h3>`); else if (b.t === 'h3') out.push(`<h4>${inl(b.x)}</h4>`);
        else if (b.t === 'ul' || b.t === 'ol') out.push(`<li${st}>${inl(b.x)}</li>`); else if (b.t === 'todo') out.push(`<li class="todo"${st}>${b.ck ? '☑' : '☐'} ${inl(b.x)}</li>`);
        else if (b.t === 'quote') out.push(`<blockquote>${inl(b.x)}</blockquote>`); else if (b.t === 'callout') out.push(`<div class="callout" style="background:${CALLOUT_TINT[calloutIcon(b)]}"><span>${calloutIcon(b)}</span><div>${inl(b.x)}</div></div>`);
        else if (b.t === 'code') out.push(`<pre><code>${escH(plain(b.x))}</code></pre>`); else if (b.t === 'hr') out.push('<hr>');
        else if (b.t === 'table' && b.rows && b.rows.length) out.push(`<table>${b.rows.map((r, i) => `<tr>${r.map((c) => i ? `<td>${inl(c)}</td>` : `<th>${inl(c)}</th>`).join('')}</tr>`).join('')}</table>`);
        else if (b.t === 'img' && b.att && nb._blobs.has(b.att)) { const u = await dataUrl(nb._blobs.get(b.att)); if (u) out.push(`<figure><img src="${u}" alt="${escH(b.cap || '')}">${b.cap ? `<figcaption>${escH(b.cap)}</figcaption>` : ''}</figure>`); }
        else if (b.t === 'file') out.push(`<p>📎 ${escH((nb.atts[b.att] || {}).name || T('File', 'Dosya'))}</p>`);
        else if (b.t === 'link' && /^(https?:|mailto:)/i.test(b.url || '')) out.push(`<p>🔗 <a href="${escH(b.url)}">${escH(plain(b.x) || b.url)}</a></p>`);
        else if (b.t === 'audio') out.push(`<p>🎙 ${escH(T('Voice recording', 'Ses kaydı'))}</p>`);
        else if (b.t === 'page') { const q = pageById(nb, b.pid); if (q && !q.deleted) out.push(`<p>📄 ${escH(q.title || T('Untitled page', 'Adsız sayfa'))}</p>`); }
      }
      close(); out.push('</section>');
    }
    const css = 'body{font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;max-width:760px;margin:2em auto;padding:0 1em;color:#22252b}h1,h2,h3,h4{line-height:1.25}.tags{color:#7a7f89}blockquote{border-left:3px solid #c3c8d2;margin:1em 0;padding-left:1em;color:#4a4f59;font-style:italic}.callout{display:flex;gap:.6em;padding:.7em 1em;border-radius:8px;margin:1em 0}pre{background:#f1f2f5;padding:1em;border-radius:6px;overflow:auto}table{border-collapse:collapse}td,th{border:1px solid #d5d8de;padding:.3em .6em}img{max-width:100%}li.todo{list-style:none}section.page+section.page{border-top:1px solid #e3e5ea;margin-top:2em}';
    return `<!DOCTYPE html>\n<html lang="${escH((L.i18n.code && L.i18n.code()) || 'en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="generator" content="Pagae"><title>${escH(nb.title || 'Pagae')}</title><style>${css}</style></head><body>\n${out.join('\n')}\n</body></html>\n`;
  }
  /** 2.4: a Word document (.docx) written by hand as WordprocessingML: headings, inline marks and colours, lists, to-dos,
   * quotes, callouts, code, rules, tables, links and pictures. Pictures other than PNG/JPEG are converted to PNG. */
  async function toDocx(nb, pids) {
    const sel = pids ? new Set(pids) : null, escX = (s) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const rels = [], media = []; let rid = 10;
    const link = (url) => { const id = 'rId' + (++rid); rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escX(url)}" TargetMode="External"/>`); return id; };
    const run = (text, f) => {
      const pr = (f.b ? '<w:b/>' : '') + (f.i ? '<w:i/>' : '') + (f.u ? '<w:u w:val="single"/>' : '') + (f.s ? '<w:strike/>' : '') + (f.code ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>' : '') + (f.color ? `<w:color w:val="${f.color}"/>` : '') + (f.mark ? '<w:highlight w:val="yellow"/>' : '');
      return text.split('\n').map((t, k) => (k ? '<w:r><w:br/></w:r>' : '') + (t ? `<w:r>${pr ? '<w:rPr>' + pr + '</w:rPr>' : ''}<w:t xml:space="preserve">${escX(t)}</w:t></w:r>` : '')).join('');
    };
    /** sanitized inline HTML -> runs */
    const runs = (html, base) => {
      const s = sanitize(html || ''); if (!s) return '';
      const root = new DOMParser().parseFromString('<div>' + s + '</div>', 'text/html').body.firstChild;
      const walk = (n, f) => {
        if (n.nodeType === 3) return run(n.nodeValue, f); if (n.nodeType !== 1) return '';
        const t = n.tagName; if (t === 'BR') return '<w:r><w:br/></w:r>';
        const g = Object.assign({}, f); if (t === 'B') g.b = 1; else if (t === 'I') g.i = 1; else if (t === 'U') g.u = 1; else if (t === 'S') g.s = 1; else if (t === 'CODE') g.code = 1; else if (t === 'MARK') g.mark = 1;
        else if (t === 'SPAN') { const m = /\btc([1-6])\b/.exec(n.className || ''); if (m) g.color = TEXT_COLORS[m[1] - 1].slice(1); }
        const inner = Array.from(n.childNodes).map((c) => walk(c, g)).join('');
        if (t === 'A') { const h = n.getAttribute('href') || ''; if (/^(https?:|mailto:)/i.test(h)) return `<w:hyperlink r:id="${link(h)}">${Array.from(n.childNodes).map((c) => walk(c, Object.assign({}, g, { u: 1, color: '1C5FD6' }))).join('')}</w:hyperlink>`; }
        return inner;
      };
      return Array.from(root.childNodes).map((c) => walk(c, base || {})).join('');
    };
    const para = (body, pr) => `<w:p>${pr ? '<w:pPr>' + pr + '</w:pPr>' : ''}${body}</w:p>`;
    const ind = (b) => (b.ind ? `<w:ind w:left="${(b.ind | 0) * 425}"/>` : '');
    async function picture(blob, cap) {
      let b = blob, w = 0, h = 0;
      try { const bm = await createImageBitmap(blob); w = bm.width; h = bm.height;
        if (!/^image\/(png|jpe?g)$/i.test(blob.type || '')) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(bm, 0, 0); b = await new Promise((res) => c.toBlob(res, 'image/png')); }
        if (bm.close) bm.close(); } catch (e) { return ''; }
      if (!b || !w || !h) return '';
      const ext = /jpe?g/i.test(b.type) ? 'jpeg' : 'png', n = media.length + 1, id = 'rId' + (++rid), name = `image${n}.${ext}`;
      media.push({ path: 'word/media/' + name, blob: b }); rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${name}"/>`);
      const maxW = 5486400, cx = Math.min(maxW, w * 9525), cy = Math.round(cx * h / w);
      const g = `<w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}" descr="${escX(cap || '')}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
      return para(g, '<w:jc w:val="center"/>') + (cap ? para(run(cap, { i: 1 }), '<w:pStyle w:val="Caption"/><w:jc w:val="center"/>') : '');
    }
    const out = []; let first = true;
    for (const { p } of ordered(nb)) {
      if (sel && !sel.has(p.id)) continue;
      out.push(para(run(p.title || T('Untitled page', 'Adsız sayfa'), {}), '<w:pStyle w:val="Heading1"/>' + (first ? '' : '<w:pageBreakBefore/>'))); first = false;
      if (p.tags && p.tags.length) out.push(para(run(p.tags.map((t) => '#' + t).join(' '), { color: '7A7F89' })));
      let n = 0;
      for (const b of p.blocks) {
        if (b.t !== 'ol') n = 0;
        if (b.t === 'p') out.push(para(runs(b.x), ind(b)));
        else if (b.t === 'h1' || b.t === 'h2' || b.t === 'h3') out.push(para(runs(b.x), `<w:pStyle w:val="Heading${+b.t[1] + 1}"/>`));
        else if (b.t === 'ul') out.push(para(run('•\t', {}) + runs(b.x), `<w:tabs><w:tab w:val="left" w:pos="${(b.ind | 0) * 425 + 360}"/></w:tabs><w:ind w:left="${(b.ind | 0) * 425 + 360}" w:hanging="360"/>`));
        else if (b.t === 'ol') out.push(para(run(++n + '.\t', {}) + runs(b.x), `<w:tabs><w:tab w:val="left" w:pos="${(b.ind | 0) * 425 + 425}"/></w:tabs><w:ind w:left="${(b.ind | 0) * 425 + 425}" w:hanging="425"/>`));
        else if (b.t === 'todo') out.push(para(run((b.ck ? '☑' : '☐') + '\t', {}) + runs(b.x, b.ck ? { s: 1, color: '7A7F89' } : {}), `<w:tabs><w:tab w:val="left" w:pos="${(b.ind | 0) * 425 + 425}"/></w:tabs><w:ind w:left="${(b.ind | 0) * 425 + 425}" w:hanging="425"/>`));
        else if (b.t === 'quote') out.push(para(runs(b.x, { i: 1 }), '<w:pStyle w:val="Quote"/>'));
        else if (b.t === 'callout') out.push(para(run(calloutIcon(b) + '  ', {}) + runs(b.x), `<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="D9A400"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="${CALLOUT_TINT[calloutIcon(b)].slice(1)}"/><w:spacing w:before="120" w:after="120"/><w:ind w:left="170" w:right="170"/>`));
        else if (b.t === 'code') out.push(para(run(plain(b.x), { code: 1 }), '<w:shd w:val="clear" w:color="auto" w:fill="F1F3F5"/><w:spacing w:after="0"/>'));
        else if (b.t === 'hr') out.push(para('', '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="C3C8D0"/></w:pBdr>'));
        else if (b.t === 'table' && b.rows && b.rows.length) {
          const cols = Math.max(...b.rows.map((r) => r.length)), bd = '<w:top w:val="single" w:sz="4" w:color="C3C8D0"/><w:left w:val="single" w:sz="4" w:color="C3C8D0"/><w:bottom w:val="single" w:sz="4" w:color="C3C8D0"/><w:right w:val="single" w:sz="4" w:color="C3C8D0"/><w:insideH w:val="single" w:sz="4" w:color="C3C8D0"/><w:insideV w:val="single" w:sz="4" w:color="C3C8D0"/>';
          out.push(`<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${bd}</w:tblBorders></w:tblPr><w:tblGrid>${'<w:gridCol/>'.repeat(cols)}</w:tblGrid>${b.rows.map((r, i) => `<w:tr>${Array.from({ length: cols }, (_, k) => `<w:tc>${i ? '' : '<w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="F1F3F5"/></w:tcPr>'}${para(runs(r[k] || '', i ? {} : { b: 1 }))}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`, para(''));
        }
        else if (b.t === 'img' && b.att && nb._blobs.has(b.att)) out.push(await picture(nb._blobs.get(b.att), b.cap));
        else if (b.t === 'file') out.push(para(run('📎 ' + ((nb.atts[b.att] || {}).name || T('File', 'Dosya')), {})));
        else if (b.t === 'link' && /^(https?:|mailto:)/i.test(b.url || '')) out.push(para(run('🔗 ', {}) + `<w:hyperlink r:id="${link(b.url)}">${run(plain(b.x) || b.url, { u: 1, color: '1C5FD6' })}</w:hyperlink>`));
        else if (b.t === 'audio') out.push(para(run('🎙 ' + T('Voice recording', 'Ses kaydı'), { i: 1 })));
        else if (b.t === 'page') { const q = pageById(nb, b.pid); if (q && !q.deleted) out.push(para(run('📄 ' + (q.title || T('Untitled page', 'Adsız sayfa')), {}))); }
      }
    }
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
    const lang = escX((L.i18n.code && L.i18n.code()) || 'en');
    const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${W}><w:body>${out.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
    const hs = (id, name, sz, extra) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/>${extra || ''}</w:pPr><w:rPr><w:b/><w:sz w:val="${sz}"/></w:rPr></w:style>`;
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="${lang}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${hs('Heading1', 'heading 1', 36, '<w:outlineLvl w:val="0"/>')}${hs('Heading2', 'heading 2', 30, '<w:outlineLvl w:val="1"/>')}${hs('Heading3', 'heading 3', 26, '<w:outlineLvl w:val="2"/>')}${hs('Heading4', 'heading 4', 23, '<w:outlineLvl w:val="3"/>')}<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="C3C8D0"/></w:pBdr><w:ind w:left="284"/></w:pPr><w:rPr><w:color w:val="4A4F59"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:qFormat/><w:rPr><w:sz w:val="18"/><w:color w:val="7A7F89"/></w:rPr></w:style></w:styles>`;
    const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
    const root = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
    const drels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${rels.join('')}</Relationships>`;
    const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${escX(nb.title || '')}</dc:title><dc:creator>Pagae</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`;
    const x = (path, s) => ({ path, blob: new Blob([s], { type: 'application/xml' }) });
    return zip().zipStore([x('[Content_Types].xml', ct), x('_rels/.rels', root), x('word/document.xml', doc), x('word/styles.xml', styles), x('word/_rels/document.xml.rels', drels), x('docProps/core.xml', core), ...media], null, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  }
  function toText(nb, pids) {
    const out = [], sel = pids ? new Set(pids) : null;
    for (const { p, d } of ordered(nb)) {
      if (sel && !sel.has(p.id)) continue; out.push((d ? '  '.repeat(d) : '') + (p.title || T('Untitled page', 'Adsız sayfa')).toUpperCase(), ''); let n = 0;
      for (const b of p.blocks) { if (b.t !== 'ol') n = 0; const t = plain(b.x || '');
        if (b.t === 'ul') out.push('• ' + t); else if (b.t === 'ol') out.push((++n) + '. ' + t); else if (b.t === 'todo') out.push((b.ck ? '[x] ' : '[ ] ') + t); else if (b.t === 'quote') out.push('“' + t + '”'); else if (b.t === 'callout') out.push(calloutIcon(b) + ' ' + t); else if (b.t === 'hr') out.push('—————');
        else if (b.t === 'table' && b.rows) out.push(...b.rows.map((r) => r.map(plain).join('\t'))); else if (b.t === 'img') out.push('[' + (b.cap || T('Picture', 'Resim')) + ']'); else if (b.t === 'file') out.push('[' + ((nb.atts[b.att] || {}).name || T('File', 'Dosya')) + ']'); else if (b.t === 'link') out.push((plain(b.x) || '') + ' ' + (b.url || ''));
        else if (b.t === 'audio') out.push('[' + T('Voice recording', 'Ses kaydı') + ']'); else if (b.t === 'page') { const q = pageById(nb, b.pid); if (q && !q.deleted) out.push('→ ' + q.title); } else if (t || b.t === 'p') out.push(t); }
      out.push('', '');
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }
  /** Markdown or plain text -> a notebook. "# " lines start new pages; lists, to-dos, quotes, code, rules and tables become blocks */
  function fromMarkdown(text, title) {
    const nb = create({ title }); nb.pages = []; let page = null, inCode = null, table = null;
    const inl = (s) => sanitize(escH(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<i>$2</i>').replace(/~~(.+?)~~/g, '<s>$1</s>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/==(.+?)==/g, '<mark>$1</mark>')
      .replace(/\[([^\]]+)\]\((https?:[^)\s]+|mailto:[^)\s]+)\)/g, '<a href="$2">$1</a>').replace(/\\([*_`\[\]])/g, '$1'));
    const ensure = () => { if (!page) { page = newPage(nb.title, []); page.blocks = []; nb.pages.push(page); } return page; };
    const flushTable = () => { if (table) { ensure().blocks.push(blk('table', '', { rows: table })); table = null; } };
    for (const raw of String(text).replace(/\r\n?/g, '\n').split('\n')) {
      const line = raw.replace(/\s+$/, '');
      if (inCode !== null) { if (/^```/.test(line)) { ensure().blocks.push(blk('code', escH(inCode.join('\n')))); inCode = null; } else inCode.push(raw); continue; }
      if (/^```/.test(line)) { flushTable(); inCode = []; continue; }
      if (/^\s*\|.*\|\s*$/.test(line)) { if (/^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/.test(line)) continue; const cells = line.trim().slice(1, -1).split(/(?<!\\)\|/).map((c) => inl(c.trim())); (table = table || []).push(cells); continue; }
      flushTable(); let m;
      if ((m = /^#\s+(.*)$/.exec(line))) { page = newPage(m[1].trim(), []); page.blocks = []; nb.pages.push(page); continue; }
      if (!line.trim()) continue; const p = ensure();
      if ((m = /^(#{2,6})\s+(.*)$/.exec(line))) p.blocks.push(blk(m[1].length === 2 ? 'h1' : m[1].length === 3 ? 'h2' : 'h3', inl(m[2])));
      else if ((m = /^(\s*)[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(line))) p.blocks.push(blk('todo', inl(m[3]), { ck: m[2] !== ' ', ind: Math.min(3, Math.floor(m[1].length / 2)) }));
      else if ((m = /^(\s*)[-*+]\s+(.*)$/.exec(line))) p.blocks.push(blk('ul', inl(m[2]), { ind: Math.min(3, Math.floor(m[1].length / 2)) }));
      else if ((m = /^(\s*)\d+[.)]\s+(.*)$/.exec(line))) p.blocks.push(blk('ol', inl(m[2]), { ind: Math.min(3, Math.floor(m[1].length / 2)) }));
      else if ((m = /^>\s?(.*)$/.exec(line))) { const last = p.blocks[p.blocks.length - 1], ic = CALLOUT_ICONS.find((k) => m[1].startsWith(k + ' '));
        if (ic) p.blocks.push(blk('callout', inl(m[1].slice(ic.length + 1)), { ic })); else if (last && (last.t === 'quote' || last.t === 'callout')) last.x += '<br>' + inl(m[1]); else p.blocks.push(blk('quote', inl(m[1]))); }
      else if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) p.blocks.push(blk('hr'));
      else { const last = p.blocks[p.blocks.length - 1]; if (last && last.t === 'p' && last._cont) last.x += ' ' + inl(line.trim()); else p.blocks.push(Object.assign(blk('p', inl(line.trim())), { _cont: 1 })); }
    }
    if (inCode !== null) ensure().blocks.push(blk('code', escH(inCode.join('\n')))); flushTable();
    if (!nb.pages.length) ensure();
    for (const p of nb.pages) { p.blocks.forEach((b) => delete b._cont); if (!p.blocks.length) p.blocks.push(blk('p')); }
    // [[Page title]] links become links to those pages
    const byTitle = new Map(nb.pages.map((p) => [fold(p.title), p.id]));
    for (const p of nb.pages) for (const b of p.blocks) if (b.x && b.x.includes('[[')) b.x = b.x.replace(/\[\[([^\]]+)\]\]/g, (all, t) => { const id = byTitle.get(fold(plain(t))); return id ? `<a href="#page:${id}">${t}</a>` : all; });
    return nb;
  }
  /** plain text: paragraphs separated by blank lines; a first short line becomes the page title */
  function fromText(text, title) {
    const nb = create({ title }), body = String(text).replace(/\r\n?/g, '\n').trim(), paras = body ? body.split(/\n{2,}/) : [];
    nb.pages = [newPage(title || T('Untitled page', 'Adsız sayfa'), paras.length ? paras.map((s) => blk('p', escH(s).replace(/\n/g, '<br>'))) : null)];
    return nb;
  }

  L.nb = { toHtml, toDocx, TEXT_COLORS, CALLOUT_ICONS, CALLOUT_TINT, calloutIcon, FONTS, MANIFEST, TYPE, KIND, ASPECT, PW, PH, PAPERS, COLORS, TEMPLATES, TEXT_TYPES, uid, blk, newPage, create, sample, live, ordered, pageById, pack, unpack, isNotebook, attach, usedAtts, manifest, layout, source, cover, remapInk, inkCount, index, unindex, search, backlinks, allPages, pageText, sanitize, plain, escH, toMarkdown, toText, fromMarkdown, fromText, fmtDur, fmtSize, readIdx, fold };
  /** for L.openBook: a notebook file opens as its pages */
  L.nb.detect = async (blob) => { if (!(await isNotebook(blob))) return null; const nb = await unpack(blob); return nb ? source(nb) : null; };
})();
