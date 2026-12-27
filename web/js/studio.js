/* Pagae 2.2 - Book Studio: designed covers for books.
 *
 * - Analysis (on the phone, nothing leaves it): the title, the document's own metadata (author, subject, keywords) and a little
 *   text of the first page give a genre; the genre picks a style, a palette and a typeface. The same book always gets the same
 *   design (seeded), different books get different ones.
 * - Rendering: a design is a small JSON spec drawn on a canvas (front, back, spine) - no stock art, no fixed picture template.
 *   Every style has its own background, motif and type layout; the user's own photos can sit full-bleed, framed or on top.
 * - The original cover (the first-page thumbnail) is never touched: rec.thumb / rec.thumbHi stay, the design lives beside it
 *   (rec.design, rec.dThumb, rec.dThumbHi, rec.coverMode = 'design' | 'original'). A design is always labelled as a Pagae design.
 * - Photos are kept out of the library record (L.kv.big, per book, removed with the book); the spec only names them.
 * - Efai (cloud) is used only when the user asks for it, after the usual one-time consent, and only gets the title, author,
 *   genre and the instruction - never the book's text or the user's photos. A failed or unclear answer changes nothing.
 * - Book Studio: front / back / spine, styles, palettes, type, texts, photos, a design assistant that understands short
 *   instructions ("darker and mysterious", "back more minimal", "title smaller") and changes only the part named, undo / redo,
 *   hold-to-compare, history and "use the original cover". */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ASPECT = 0.7, HIST = 10, IMG_MAX = 1400;

  // ---- small helpers ----------------------------------------------------------------------------------------------------
  const hash = (s) => { let h = 2166136261; s = String(s || ''); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = (seed) => { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const fold = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
  const HEX = /^#[0-9a-f]{6}$/i;
  const toRgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const toHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, k) => { const x = toRgb(a), y = toRgb(b); return toHex(x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k); };
  const lum = (h) => { const c = toRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  /** the ink stays readable on its background: when the pair is too weak, the ink moves towards black or white */
  const readable = (ink, bg) => (contrast(ink, bg) >= 4.5 ? ink : contrast('#ffffff', bg) > contrast('#111111', bg) ? mix(ink, '#ffffff', 0.85) : mix(ink, '#111111', 0.85));
  const sat = (h, k) => { const [r, g, b] = toRgb(h), m = (r + g + b) / 3; return toHex(m + (r - m) * k, m + (g - m) * k, m + (b - m) * k); };
  const trLike = (s) => /[ğüşıöçİĞÜŞÖÇ]/.test(s || '') || (L.i18n && L.i18n.code && L.i18n.code() === 'tr');
  const upper = (s) => String(s || '').toLocaleUpperCase(trLike(s) ? 'tr' : undefined);

  // ---- analysis -----------------------------------------------------------------------------------------------------------
  const KW = {
    science: 'physics fizik chemistry kimya biology biyoloji science bilim cell hucre quantum kuantum molecule molekul atom evolution evrim genetic genetik astronomy astronomi laboratory laboratuvar ecology ekoloji',
    math: 'math mathematics matematik calculus kalkulus algebra cebir geometry geometri integral turev derivative statistics istatistik probability olasilik theorem teorem analysis analiz equation denklem linear lineer',
    tech: 'programming programlama software yazilim computer bilgisayar algorithm algoritma algorithms java python kotlin javascript data veri network database code kod linux android web machine learning yapay zeka artificial intelligence engineering muhendislik',
    history: 'history tarih empire imparatorluk war savas ottoman osmanli ancient antik century yuzyil revolution devrim civilization medeniyet dynasty hanedan',
    mystery: 'murder cinayet mystery gizem detective dedektif crime suc secret sir killer katil shadow golge dark karanlik thriller polisiye night gece',
    romance: 'love ask heart kalp romance sevgi kiss bride gelin wedding dugun sevgili romantic romantik',
    fantasy: 'dragon ejderha magic buyu wizard buyucu kingdom krallik sword kilic elf legend efsane prince prens witch cadi throne taht realm diyar',
    scifi: 'space uzay galaxy galaksi robot planet gezegen star yildiz future gelecek alien uzayli cyber siber mars time travel',
    kids: 'children cocuk cocuklar kids tale masal masallari fairy peri bunny tavsan bear ayi little kucuk abc storybook',
    philosophy: 'philosophy felsefe ethics etik mind zihin existence varolus truth hakikat plato aristotle nietzsche kant logic mantik meditations',
    business: 'business management yonetim marketing pazarlama economy ekonomi economics finance finans startup leadership liderlik strategy strateji sales satis investment yatirim accounting muhasebe',
    selfhelp: 'habit habits aliskanlik success basari mindset motivation motivasyon happiness mutluluk productivity verimlilik growth gelisim',
    poetry: 'poems siir siirler poetry verses dizeler sonnet sonnets',
    medicine: 'medicine tip anatomy anatomi health saglik clinical klinik disease hastalik pharmacology farmakoloji nursing hemsirelik surgery cerrahi physiology fizyoloji',
    law: 'law hukuk legal constitution anayasa court mahkeme contract sozlesme',
    art: 'art sanat design tasarim painting music muzik architecture mimari photography fotograf drawing cizim',
    lang: 'grammar dilbilgisi english ingilizce vocabulary kelime language dil dictionary sozluk deutsch almanca french fransizca ielts toefl yds',
    exam: 'exam sinav test yks kpss ales tyt ayt lgs deneme practice questions sorular soru',
  };
  const GENRE_KW = Object.fromEntries(Object.entries(KW).map(([g, s]) => [g, s.split(' ')]));
  const GENRES = Object.keys(KW).concat(['general']);
  /** the genre of a book from its title, metadata and a little of its first page; 'general' when nothing stands out */
  function genreOf(h) {
    const parts = [[h.title, 3], [h.subject, 2], [h.keywords, 2], [h.text, 1]], score = {};
    for (const [txt, w] of parts) {
      const f = ' ' + fold(txt).replace(/[^a-z0-9]+/g, ' ') + ' ';
      if (f.trim().length < 2) continue;
      for (const g of Object.keys(GENRE_KW)) for (const k of GENRE_KW[g]) if (f.includes(' ' + k + ' ') || (k.length > 5 && f.includes(' ' + k))) score[g] = (score[g] || 0) + w;
    }
    const best = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
    return best && best[1] >= 2 ? best[0] : 'general';
  }
  const PALS = {
    science: [['#0f3d5c', '#1c6e8c', '#f4f1e8', '#f2b134'], ['#1d2b3a', '#2f4858', '#e8f1f2', '#5ec2b7'], ['#f3efe6', '#e2dccf', '#1d2b3a', '#d1495b']],
    math: [['#1f2a44', '#30436b', '#f5f3ee', '#e9c46a'], ['#f6f1e7', '#e8dfcf', '#22303c', '#2a9d8f'], ['#2b2d42', '#3d405b', '#f4f1de', '#e07a5f']],
    tech: [['#0d1117', '#161b22', '#e6edf3', '#3fb950'], ['#101828', '#1d2939', '#f2f4f7', '#9b8afb'], ['#0b132b', '#1c2541', '#e0fbfc', '#5bc0be']],
    history: [['#5b3a1e', '#7a4e2a', '#f3e6cc', '#c9963c'], ['#3c2a21', '#5c4033', '#efe3c8', '#c8a26a'], ['#2c3e50', '#34495e', '#ecf0f1', '#c0a062']],
    mystery: [['#0e0e12', '#22222b', '#ece6da', '#c0303a'], ['#101418', '#232a31', '#d9d4c7', '#c9a227'], ['#121212', '#2a1f2d', '#efe9e1', '#a594d0']],
    romance: [['#f7d6d0', '#f1b5b0', '#5a2a3a', '#b8375c'], ['#fbe8e7', '#f4c9c7', '#4a2b3b', '#a8743f'], ['#5b1f3a', '#8b2f56', '#fbeef2', '#f5c0d0']],
    fantasy: [['#1b1036', '#3a1f5d', '#f3e9d2', '#d4af37'], ['#0f2e2a', '#1d4d45', '#f1ead8', '#c6a15b'], ['#2a0f12', '#4e1a20', '#f4e7d3', '#e0b04a']],
    scifi: [['#05070f', '#101a3a', '#e8f0ff', '#4cc9f0'], ['#0a0a1a', '#24123d', '#f0e9ff', '#f72585'], ['#06141b', '#11212d', '#e2e6e5', '#ff9f1c']],
    kids: [['#ffd166', '#ffb703', '#1d3557', '#d62857'], ['#8ecae6', '#219ebc', '#023047', '#ffb703'], ['#b8e0d2', '#95d5b2', '#1b4332', '#e63946']],
    philosophy: [['#ece7dc', '#ddd5c4', '#2b2a28', '#8c3b2e'], ['#22252b', '#33373f', '#e9e4d8', '#b89b5e'], ['#3b4a3f', '#556b5a', '#f1ede4', '#d9b26f']],
    business: [['#0b1f3a', '#14335c', '#f5f7fa', '#f4a261'], ['#f5f5f2', '#e6e6e1', '#111827', '#1d4ed8'], ['#1f1f1f', '#333333', '#fafafa', '#e63946']],
    selfhelp: [['#fef3e2', '#fde2c0', '#3d2c1e', '#d1563a'], ['#e9f5f2', '#cdeae2', '#1f3b36', '#1f7a70'], ['#fff8e7', '#ffe8b3', '#2d2a32', '#e5603f']],
    poetry: [['#efe9f4', '#ddd3e8', '#3b2f4a', '#8a5c9a'], ['#f2efe8', '#e3ddd1', '#2f3a33', '#5f7f5c'], ['#1e2a38', '#2e3f52', '#eef2f6', '#c8b6a6']],
    medicine: [['#eaf4f4', '#cce3de', '#0b3c49', '#c1272d'], ['#0b3c49', '#145d6e', '#f1faee', '#ef5b66'], ['#f8f9fa', '#e9ecef', '#1b263b', '#1f7a70']],
    law: [['#1c2331', '#2b3445', '#f2efe6', '#b8975a'], ['#4a1c1c', '#6b2a2a', '#f3ece0', '#c9a227'], ['#f3efe6', '#e6dfd1', '#1c2331', '#7a1f2b']],
    art: [['#f4f1ea', '#e9e2d3', '#1a1a1a', '#d62f3c'], ['#264653', '#2a9d8f', '#fefae0', '#e9c46a'], ['#3d0066', '#5c0099', '#fdf0ff', '#ffbd00']],
    lang: [['#1d3557', '#457b9d', '#f1faee', '#ff6b74'], ['#fdf6ec', '#f3e3c9', '#22333b', '#c8553d'], ['#2a9d8f', '#21867a', '#f8fff8', '#ffd29d']],
    exam: [['#123c69', '#1b5694', '#ffffff', '#ffc93c'], ['#f7f7f7', '#eaeaea', '#14213d', '#d68400'], ['#3a0ca3', '#4361ee', '#ffffff', '#ffb3d9']],
    general: [['#2f3e46', '#354f52', '#f1f1ec', '#cad2c5'], ['#f2efe9', '#e4ddd1', '#2b2b2b', '#b5525a'], ['#22223b', '#4a4e69', '#f2e9e4', '#c9ada7'], ['#283618', '#3b4a22', '#fefae0', '#dda15e']],
  };
  const STYLES = ['classic', 'modern', 'minimal', 'swiss', 'academic', 'noir', 'romance', 'fantasy', 'scifi', 'kids', 'tech', 'poetry'];
  const STYLE_OF = { science: 'academic', math: 'swiss', tech: 'tech', history: 'classic', mystery: 'noir', romance: 'romance', fantasy: 'fantasy', scifi: 'scifi', kids: 'kids', philosophy: 'minimal', business: 'swiss', selfhelp: 'modern', poetry: 'poetry', medicine: 'academic', law: 'classic', art: 'swiss', lang: 'modern', exam: 'modern' };
  const FONT_OF = { classic: 'serif', modern: 'sans', minimal: 'serif', swiss: 'sans', academic: 'serif', noir: 'condensed', romance: 'serif', fantasy: 'serif', scifi: 'sans', kids: 'rounded', tech: 'mono', poetry: 'serif' };
  const FONTS = {
    serif: (w, s) => `${w} ${s}px Georgia, "Noto Serif", "Times New Roman", serif`,
    sans: (w, s) => `${w} ${s}px system-ui, -apple-system, Roboto, "Noto Sans", "Segoe UI", sans-serif`,
    condensed: (w, s) => `${w} ${s}px "Roboto Condensed", "sans-serif-condensed", "Arial Narrow", system-ui, sans-serif`,
    mono: (w, s) => `${w} ${s}px ui-monospace, "Roboto Mono", "Droid Sans Mono", Menlo, monospace`,
    rounded: (w, s) => `${w} ${s}px "Nunito", "Varela Round", system-ui, Roboto, sans-serif`,
  };
  const STYLE_NAME = () => ({ classic: T('Classic', 'Klasik'), modern: T('Modern', 'Modern'), minimal: T('Minimal', 'Minimal'), swiss: T('Swiss', 'İsviçre'), academic: T('Academic', 'Akademik'), noir: T('Noir', 'Noir'), romance: T('Romance', 'Romantik'), fantasy: T('Fantasy', 'Fantastik'), scifi: T('Sci-fi', 'Bilim kurgu'), kids: T('Children', 'Çocuk'), tech: T('Technology', 'Teknoloji'), poetry: T('Poetry', 'Şiir') });
  const FONT_NAME = () => ({ serif: T('Serif', 'Tırnaklı'), sans: T('Sans', 'Tırnaksız'), condensed: T('Condensed', 'Dar'), mono: T('Typewriter', 'Daktilo'), rounded: T('Rounded', 'Yuvarlak') });
  const GENRE_NAME = () => ({ science: T('Science', 'Bilim'), math: T('Mathematics', 'Matematik'), tech: T('Technology', 'Teknoloji'), history: T('Historical', 'Tarih'), mystery: T('Mystery', 'Gizem'), romance: T('Romance', 'Romantik'), fantasy: T('Fantasy', 'Fantastik'), scifi: T('Sci-fi', 'Bilim kurgu'), kids: T('Children', 'Çocuk'), philosophy: T('Philosophy', 'Felsefe'), business: T('Business', 'İş dünyası'), selfhelp: T('Personal growth', 'Kişisel gelişim'), poetry: T('Poetry', 'Şiir'), medicine: T('Medicine', 'Tıp'), law: T('Law', 'Hukuk'), art: T('Art & design', 'Sanat ve tasarım'), lang: T('Languages', 'Diller'), exam: T('Exam prep', 'Sınav hazırlık'), general: T('General', 'Genel') });

  const clean = (t) => String(t || '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  /** a design spec for a book: every book gets its own, the same book always the same one */
  function design(h, o = {}) {
    const title = clean(h.title) || T('Untitled', 'Adsız'), genre = o.genre || genreOf(h), seed = o.seed != null ? o.seed : hash(title + '|' + (h.author || ''));
    const pals = PALS[genre] || PALS.general, p = pals[seed % pals.length];
    const style = o.style || STYLE_OF[genre] || ['modern', 'minimal', 'classic', 'swiss'][seed % 4];
    return {
      v: 1, genre, style, seed, font: FONT_OF[style] || 'serif', titleScale: 1, align: style === 'swiss' || style === 'tech' ? 'left' : 'center',
      pal: { bg: p[0], bg2: p[1], ink: p[2], accent: p[3] }, backPal: null, spinePal: null, backMinimal: false,
      title, subtitle: clean(h.subtitle).slice(0, 120), author: clean(h.author).slice(0, 80), publisher: '', backText: clean(h.subject).slice(0, 400),
      img: { front: null, back: null }, imgLayout: 'frame', source: o.source || 'auto', created: Date.now(),
    };
  }
  /** keeps only what a design may hold (used for every spec that comes from outside: Efai, a backup, an old record) */
  function sanitize(s, base) {
    const d = Object.assign({}, base || design({ title: (s && s.title) || '' }));
    if (!s || typeof s !== 'object') return d;
    if (STYLES.includes(s.style)) d.style = s.style; if (GENRES.includes(s.genre)) d.genre = s.genre; if (FONTS[s.font]) d.font = s.font;
    if (Number.isFinite(+s.seed)) d.seed = (+s.seed) >>> 0; if (Number.isFinite(+s.titleScale)) d.titleScale = Math.max(0.6, Math.min(1.6, +s.titleScale));
    if (s.align === 'left' || s.align === 'center') d.align = s.align; if (['full', 'frame', 'top', 'none', 'art'].includes(s.imgLayout)) d.imgLayout = s.imgLayout;
    if (s.art || d.imgLayout === 'art') { const a = s.art || {}, w = (v) => String(v || '').replace(/[^a-z-]/gi, '').slice(0, 14); d.art = { kind: w(a.kind) || 'editorial', zone: a.zone === 'bottom' ? 'bottom' : 'top', genre: w(a.genre) || 'general', lang: w(a.lang) }; }
    const pal = (p, fb) => { if (!p || typeof p !== 'object') return fb; const o = Object.assign({}, fb || d.pal); for (const k of ['bg', 'bg2', 'ink', 'accent']) if (HEX.test(p[k] || '')) o[k] = p[k].toLowerCase(); return o; };
    d.pal = pal(s.pal, d.pal); d.backPal = s.backPal ? pal(s.backPal, d.pal) : (s.backPal === null ? null : d.backPal); d.spinePal = s.spinePal ? pal(s.spinePal, d.pal) : (s.spinePal === null ? null : d.spinePal);
    if (typeof s.backMinimal === 'boolean') d.backMinimal = s.backMinimal;
    for (const [k, n] of [['title', 160], ['subtitle', 120], ['author', 80], ['publisher', 60], ['backText', 600]]) if (typeof s[k] === 'string') d[k] = s[k].replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
    if (s.img && typeof s.img === 'object') d.img = { front: typeof s.img.front === 'string' ? s.img.front.slice(0, 40) : null, back: typeof s.img.back === 'string' ? s.img.back.slice(0, 40) : null };
    if (['auto', 'ai', 'user'].includes(s.source)) d.source = s.source; if (Number.isFinite(+s.created)) d.created = +s.created;
    return d;
  }

  // ---- drawing ------------------------------------------------------------------------------------------------------------
  function fit(g, text, font, w, h, max, min, lh = 1.15, maxLines = 6) {
    const words = String(text || '').split(/\s+/).filter(Boolean); let size = max;
    const wrapAt = (sz) => { g.font = font(sz); const lines = []; let cur = '';
      for (const wd of words) { const t = cur ? cur + ' ' + wd : wd; if (g.measureText(t).width <= w || !cur) cur = t; else { lines.push(cur); cur = wd; } }
      if (cur) lines.push(cur); return lines; };
    for (; size >= min; size = Math.floor(size * 0.93)) { const ls = wrapAt(size); if (ls.length <= maxLines && ls.length * size * lh <= h && ls.every((l) => g.measureText(l).width <= w)) return { size, lines: ls, lh: size * lh }; }
    size = min; let ls = wrapAt(size); if (ls.length > maxLines) { ls = ls.slice(0, maxLines); ls[maxLines - 1] = ls[maxLines - 1].replace(/\s*\S*$/, '') + '…'; }
    // a single word wider than the box: shrink it to fit instead of running off the cover
    g.font = font(size); const widest = Math.max(...ls.map((l) => g.measureText(l).width), 1); if (widest > w) size = Math.max(6, Math.floor(size * w / widest));
    return { size, lines: ls, lh: size * lh };
  }
  function lines(g, f, x, y, align) { g.textAlign = align === 'left' ? 'left' : 'center'; let yy = y; for (const l of f.lines) { g.fillText(l, x, yy); yy += f.lh; } return yy; }
  function cover(g, img, x, y, w, h) { const s = Math.max(w / img.width, h / img.height), dw = img.width * s, dh = img.height * s; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); g.restore(); }
  function grad(g, W, H, a, b, angle = 1) { const gr = angle ? g.createLinearGradient(0, 0, W * 0.4, H) : g.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, H * 0.8); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  function grain(g, W, H, r, amt) { g.save(); g.globalAlpha = amt; for (let i = 0; i < 900; i++) { g.fillStyle = r() > 0.5 ? '#fff' : '#000'; g.fillRect(r() * W, r() * H, 1.4, 1.4); } g.restore(); }

  /** the background and motif of a style (no text): every style has its own look; r is the book's seeded random */
  function motif(g, W, H, s, p, r, quiet) {
    const st = s.style, u = H / 100;
    switch (st) {
      case 'classic': {
        grad(g, W, H, p.bg, p.bg2); g.strokeStyle = p.accent; g.lineWidth = u * 0.5; g.strokeRect(W * 0.07, H * 0.05, W * 0.86, H * 0.9); g.lineWidth = u * 0.18; g.strokeRect(W * 0.09, H * 0.065, W * 0.82, H * 0.87);
        if (!quiet) { g.fillStyle = p.accent; for (const [cx, cy] of [[0.09, 0.065], [0.91, 0.065], [0.09, 0.935], [0.91, 0.935]]) { g.beginPath(); g.arc(W * cx, H * cy, u * 0.9, 0, 7); g.fill(); } }
        break;
      }
      case 'modern': {
        g.fillStyle = p.bg; g.fillRect(0, 0, W, H); if (quiet) break;
        for (let i = 0; i < 4; i++) { g.globalAlpha = 0.18 + r() * 0.25; g.fillStyle = i % 2 ? p.accent : p.bg2; g.beginPath(); g.arc(W * (0.15 + r() * 0.8), H * (0.08 + r() * 0.45), W * (0.18 + r() * 0.35), 0, 7); g.fill(); }
        g.globalAlpha = 1; break;
      }
      case 'minimal': {
        g.fillStyle = p.bg; g.fillRect(0, 0, W, H); g.fillStyle = p.accent; g.fillRect(W * 0.12, H * 0.2, W * 0.12, u * 0.45); break;
      }
      case 'swiss': {
        g.fillStyle = p.bg; g.fillRect(0, 0, W, H); if (quiet) { g.fillStyle = p.accent; g.fillRect(0, 0, W, u * 1.2); break; }
        const cols = 6, cw = W / cols; g.fillStyle = p.accent; const n = 2 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) { const c = Math.floor(r() * cols), rw = 1 + Math.floor(r() * 2); g.globalAlpha = i ? 0.85 : 1; g.fillStyle = i % 2 ? p.bg2 : p.accent; g.fillRect(c * cw, H * (0.04 + r() * 0.3), cw * rw, H * (0.08 + r() * 0.22)); }
        g.globalAlpha = 1; g.fillStyle = p.ink; g.fillRect(W * 0.08, H * 0.56, W * 0.84, u * 0.35); break;
      }
      case 'academic': {
        g.fillStyle = p.bg; g.fillRect(0, 0, W, H); g.fillStyle = p.bg2; g.fillRect(0, 0, W, H * 0.34); g.fillStyle = p.accent; g.fillRect(0, H * 0.34, W, u * 0.8);
        if (!quiet) { g.strokeStyle = mix(p.bg2, p.ink, 0.25); g.lineWidth = u * 0.12; for (let x = 0; x < W; x += W / 14) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H * 0.34); g.stroke(); } for (let y = 0; y < H * 0.34; y += W / 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
          g.strokeStyle = p.accent; g.lineWidth = u * 0.4; g.beginPath(); for (let x = 0; x <= W; x += W / 60) { const y = H * 0.2 - Math.sin(x / W * Math.PI * (2 + r() * 0.01) + s.seed % 7) * H * 0.08 * (0.6 + 0.4 * Math.cos(x / W * 3)); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
        break;
      }
      case 'noir': {
        grad(g, W, H, p.bg2, p.bg, 0); if (quiet) break;
        g.globalAlpha = 0.16; g.fillStyle = p.ink; for (let i = 0; i < 7; i++) { const y = H * (0.1 + r() * 0.8); g.fillRect(0, y, W, u * (0.2 + r() * 1.6)); }
        g.globalAlpha = 0.9; g.fillStyle = p.accent; g.fillRect(W * 0.5 - u * 0.25, H * 0.12, u * 0.5, H * 0.2);
        const v = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)'); g.globalAlpha = 1; g.fillStyle = v; g.fillRect(0, 0, W, H); grain(g, W, H, r, 0.08);
        break;
      }
      case 'romance': {
        grad(g, W, H, p.bg, p.bg2); if (quiet) break;
        for (let i = 0; i < 14; i++) { const x = W * r(), y = H * (0.05 + r() * 0.55), rr = W * (0.03 + r() * 0.09); g.globalAlpha = 0.15 + r() * 0.2; g.fillStyle = r() > 0.5 ? p.accent : '#ffffff';
          g.beginPath(); for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; g.ellipse(x + Math.cos(a) * rr * 0.6, y + Math.sin(a) * rr * 0.6, rr * 0.55, rr * 0.3, a, 0, 7); } g.fill(); }
        g.globalAlpha = 1; break;
      }
      case 'fantasy': {
        grad(g, W, H, p.bg2, p.bg, 0); if (!quiet) { for (let i = 0; i < 160; i++) { g.globalAlpha = r() * 0.8; g.fillStyle = p.accent; const z = r() * u * 0.5; g.fillRect(W * r(), H * r() * 0.7, z, z); } }
        g.globalAlpha = 1; g.strokeStyle = p.accent; g.lineWidth = u * 0.35; const m = W * 0.06;
        g.beginPath(); g.moveTo(m, H * 0.12); g.quadraticCurveTo(m, m, W * 0.2, m); g.lineTo(W * 0.8, m); g.quadraticCurveTo(W - m, m, W - m, H * 0.12); g.lineTo(W - m, H * 0.88); g.quadraticCurveTo(W - m, H - m, W * 0.8, H - m); g.lineTo(W * 0.2, H - m); g.quadraticCurveTo(m, H - m, m, H * 0.88); g.closePath(); g.stroke();
        if (!quiet) { g.beginPath(); g.arc(W / 2, H * 0.3, W * 0.17, 0, 7); g.stroke(); g.beginPath(); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; g.moveTo(W / 2 + Math.cos(a) * W * 0.17, H * 0.3 + Math.sin(a) * W * 0.17); g.lineTo(W / 2 + Math.cos(a) * W * 0.24, H * 0.3 + Math.sin(a) * W * 0.24); } g.stroke(); }
        break;
      }
      case 'scifi': {
        g.fillStyle = p.bg; g.fillRect(0, 0, W, H); grad(g, W, H, 'rgba(0,0,0,0)', p.bg2, 0);
        for (let i = 0; i < (quiet ? 80 : 260); i++) { g.globalAlpha = r(); g.fillStyle = '#fff'; const z = r() < 0.06 ? u * 0.35 : u * 0.15; g.fillRect(W * r(), H * r(), z, z); }
        if (!quiet) { const cx = W * (0.3 + r() * 0.4), cy = H * 0.3, R = W * 0.22, pg = g.createRadialGradient(cx - R * 0.4, cy - R * 0.4, R * 0.1, cx, cy, R); pg.addColorStop(0, mix(p.accent, '#ffffff', 0.4)); pg.addColorStop(1, mix(p.accent, p.bg, 0.7));
          g.globalAlpha = 1; g.fillStyle = pg; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.strokeStyle = mix(p.accent, '#ffffff', 0.3); g.lineWidth = u * 0.4; g.beginPath(); g.ellipse(cx, cy, R * 1.7, R * 0.35, -0.3, 0, 7); g.stroke(); }
        g.globalAlpha = 1; break;
      }
      case 'kids': {
        g.fillStyle = p.bg; g.fillRect(0, 0, W, H); if (quiet) break;
        for (let i = 0; i < 18; i++) { g.globalAlpha = 0.5 + r() * 0.5; g.fillStyle = [p.accent, p.bg2, '#ffffff'][i % 3]; g.beginPath(); g.arc(W * r(), H * r(), W * (0.02 + r() * 0.06), 0, 7); g.fill(); }
        g.globalAlpha = 1; g.fillStyle = p.bg2; g.beginPath(); g.moveTo(0, H * 0.82); for (let x = 0; x <= W; x += W / 8) g.quadraticCurveTo(x + W / 16, H * (0.78 + r() * 0.03), x + W / 8, H * 0.82); g.lineTo(W, H); g.lineTo(0, H); g.fill();
        break;
      }
      case 'tech': {
        g.fillStyle = p.bg; g.fillRect(0, 0, W, H); g.strokeStyle = mix(p.bg, p.ink, 0.08); g.lineWidth = 1; for (let x = 0; x < W; x += W / 20) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += W / 20) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
        if (!quiet) { g.strokeStyle = p.accent; g.lineWidth = u * 0.35; g.fillStyle = p.accent; for (let i = 0; i < 9; i++) { let x = W * Math.round(r() * 20) / 20, y = H * (0.05 + r() * 0.42); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 3; k++) { if (r() > 0.5) x += W / 20 * (1 + Math.floor(r() * 3)); else y += W / 20 * (1 + Math.floor(r() * 2)); g.lineTo(x, y); } g.stroke(); g.beginPath(); g.arc(x, y, u * 0.7, 0, 7); g.fill(); } }
        break;
      }
      case 'poetry': {
        g.fillStyle = p.bg; g.fillRect(0, 0, W, H); if (quiet) break;
        for (let i = 0; i < 7; i++) { g.globalAlpha = 0.12 + r() * 0.12; g.fillStyle = i % 2 ? p.accent : p.bg2; g.beginPath(); const x = W * r(), y = H * (0.05 + r() * 0.5), rx = W * (0.15 + r() * 0.3); g.ellipse(x, y, rx, rx * (0.5 + r() * 0.5), r() * 3, 0, 7); g.fill(); }
        g.globalAlpha = 1; break;
      }
      default: g.fillStyle = p.bg; g.fillRect(0, 0, W, H);
    }
  }
  const palOf = (s, side) => (side === 'back' && s.backPal) || (side === 'spine' && s.spinePal) || s.pal;

  /** one side of a design onto a new canvas: side 'front' | 'back' | 'spine'; imgs = { front, back } as images or bitmaps */
  function render(s, side, W, H, imgs = {}) {
    const c = document.createElement('canvas'); c.width = Math.max(8, Math.round(W)); c.height = Math.max(8, Math.round(H)); W = c.width; H = c.height;
    const g = c.getContext('2d'), p = palOf(s, side), r = rng(s.seed + (side === 'back' ? 77 : side === 'spine' ? 191 : 0)), u = H / 100, F = FONTS[s.font] || FONTS.serif, ink = readable(p.ink, p.bg);
    const tt = ['noir', 'swiss', 'scifi', 'tech'].includes(s.style), titleText = tt ? upper(s.title) : s.title;
    g.textBaseline = 'alphabetic'; try { g.direction = /[֐-ࣿ]/.test(s.title) ? 'rtl' : 'ltr'; } catch (e) { /* older WebView */ }
    if (side === 'spine') {
      motif(g, W, H, s, p, r, true); g.fillStyle = ink; g.save(); g.translate(W / 2, H / 2); g.rotate(Math.PI / 2);
      const f = fit(g, titleText, (sz) => F('700', sz), H * 0.62, W * 0.7, W * 0.42, Math.max(6, W * 0.18), 1.1, 1); g.font = F('700', f.size); g.textAlign = 'center'; g.fillText(f.lines[0] || '', -H * 0.08, f.size * 0.35);
      if (s.author) { const fa = fit(g, s.author, (sz) => F('400', sz), H * 0.24, W * 0.5, W * 0.3, Math.max(5, W * 0.14), 1.1, 1); g.font = F('400', fa.size); g.globalAlpha = 0.85; g.fillText(fa.lines[0] || '', H * 0.33, fa.size * 0.35); }
      g.restore(); return c;
    }
    const photo = imgs[side];
    if (side === 'back') {
      motif(g, W, H, Object.assign({}, s, { style: s.backMinimal ? 'minimal' : s.style }), p, r, true);
      if (photo && s.imgLayout !== 'none') { const ph = H * 0.34; cover(g, photo, W * 0.1, H * 0.08, W * 0.8, ph); g.strokeStyle = p.accent; g.lineWidth = u * 0.3; g.strokeRect(W * 0.1, H * 0.08, W * 0.8, ph); }
      g.fillStyle = ink; const top = photo && s.imgLayout !== 'none' ? H * 0.5 : H * 0.14;
      const ft = fit(g, s.title, (sz) => F('700', sz), W * 0.76, H * 0.12, u * 4.2, u * 2.2, 1.15, 2); g.font = F('700', ft.size); let y = lines(g, ft, W / 2, top + ft.size, 'center');
      g.fillStyle = p.accent; g.fillRect(W / 2 - W * 0.06, y + u * 0.6, W * 0.12, u * 0.3); g.fillStyle = ink;
      if (s.backText) { const fb = fit(g, s.backText, (sz) => F('400', sz), W * 0.74, H * 0.34, u * 2.6, u * 1.6, 1.4, 12); g.font = F('400', fb.size); g.globalAlpha = 0.9; lines(g, fb, W / 2, y + u * 5 + fb.size, 'center'); g.globalAlpha = 1; }
      g.font = F('600', u * 2.2); g.textAlign = 'center'; if (s.author) g.fillText(s.author, W / 2, H * 0.86);
      g.globalAlpha = 0.6; g.font = F('400', u * 1.5); g.fillText((s.publisher ? s.publisher + ' · ' : '') + T('Pagae design', 'Pagae tasarımı'), W / 2, H * 0.93); g.globalAlpha = 1;
      return c;
    }
    // front
    if (s.imgLayout === 'art' && photo && L.covers) { L.covers.front(g, W, H, s, photo); return c; }   // 4.1: a picture made for this book, with its type set on it
    motif(g, W, H, s, p, r, false);
    let full = false, textTop = 0.55;
    if (photo && s.imgLayout !== 'none') {
      if (s.imgLayout === 'full') { cover(g, photo, 0, 0, W, H); const sh = g.createLinearGradient(0, H * 0.35, 0, H); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.72)'); g.fillStyle = sh; g.fillRect(0, 0, W, H); full = true; textTop = 0.6; }
      else if (s.imgLayout === 'top') { cover(g, photo, 0, 0, W, H * 0.56); g.fillStyle = p.accent; g.fillRect(0, H * 0.56, W, u * 0.8); textTop = 0.62; }
      else { const x = W * 0.14, y = H * 0.1, w = W * 0.72, h = H * 0.42; g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + u * 0.6, y + u * 0.8, w, h); cover(g, photo, x, y, w, h); g.strokeStyle = p.accent; g.lineWidth = u * 0.5; g.strokeRect(x, y, w, h); textTop = 0.57; }
    }
    const tInk = full ? '#ffffff' : ink, left = s.align === 'left', x0 = left ? W * 0.1 : W / 2, bw = W * (left ? 0.8 : 0.78);
    const layouts = { // where the title sits when there is no photo (fraction of the height): each style its own
      classic: [0.3, 0.32], modern: [0.5, 0.3], minimal: [0.26, 0.4], swiss: [0.6, 0.26], academic: [0.42, 0.3], noir: [0.4, 0.34], romance: [0.56, 0.26], fantasy: [0.5, 0.26], scifi: [0.56, 0.26], kids: [0.38, 0.34], tech: [0.56, 0.26], poetry: [0.42, 0.3] };
    let [ty, th] = layouts[s.style] || [0.4, 0.3]; if (photo && s.imgLayout !== 'none') { ty = textTop; th = 0.22; }
    const wt = s.style === 'minimal' || s.style === 'poetry' ? '400' : s.style === 'kids' ? '800' : '700', it = s.style === 'romance' || s.style === 'poetry' ? 'italic ' : '';
    const fn = (sz) => F(it + wt, sz), ft = fit(g, titleText, fn, bw, H * th, u * 9.5 * s.titleScale, u * 2.8 * Math.min(1, s.titleScale), tt ? 1.05 : 1.15, 5);
    try { g.letterSpacing = tt ? Math.round(ft.size * 0.04) + 'px' : '0px'; } catch (e) { /* older WebView */ }
    g.fillStyle = tInk; if (full) { g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = u; }
    g.font = fn(ft.size); let y = lines(g, ft, x0, H * ty + ft.size * 0.8, s.align);
    try { g.letterSpacing = '0px'; } catch (e) { /* ignore */ }
    if (s.subtitle) { const fs = fit(g, s.subtitle, (sz) => F('italic 400', sz), bw, H * 0.1, u * 2.8, u * 1.7, 1.25, 3); g.font = F('italic 400', fs.size); g.globalAlpha = 0.9; y = lines(g, fs, x0, y + fs.size * 0.4, s.align); g.globalAlpha = 1; }
    g.shadowBlur = 0; g.fillStyle = full ? '#ffffff' : p.accent; if (s.style !== 'swiss') g.fillRect(left ? x0 : x0 - W * 0.06, y + u * 0.2, W * 0.12, u * 0.35);
    g.fillStyle = tInk; if (full) g.shadowBlur = u * 0.6;
    if (s.author) { const fa = fit(g, s.author, (sz) => F('600', sz), bw, u * 6, u * 3, u * 1.8, 1.2, 2); g.font = F('600', fa.size); lines(g, fa, x0, s.style === 'classic' || s.style === 'fantasy' ? H * 0.82 : Math.max(y + u * 5, H * 0.86), s.align); }
    if (s.publisher) { g.font = F('400', u * 1.6); g.globalAlpha = 0.75; g.textAlign = left ? 'left' : 'center'; g.fillText(s.publisher, x0, H * 0.935); g.globalAlpha = 1; }
    g.shadowBlur = 0; return c;
  }

  // ---- photos -------------------------------------------------------------------------------------------------------------
  const imgKey = (id, k) => 'lumen.cov.' + id + '.' + k;
  const imgCache = new Map();
  async function loadImg(bookId, key) {
    if (!key) return null; const ck = bookId + '|' + key; if (imgCache.has(ck)) return imgCache.get(ck);
    const url = L.kv ? await L.kv.big.get(key[0] === '@' ? 'lumen.cvr.' + key.slice(1) : imgKey(bookId, key)) : null; if (!url) return null;   // '@': a picture that belongs to the book's content (covers.js), not to one copy of it
    const im = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
    if (im) { imgCache.set(ck, im); if (imgCache.size > 12) imgCache.delete(imgCache.keys().next().value); } return im;
  }
  async function imgsOf(bookId, s) { if (s.imgLayout === 'art' && L.covers) await L.covers.fonts(); return { front: await loadImg(bookId, s.img && s.img.front), back: await loadImg(bookId, s.img && s.img.back) }; }
  /** a picked photo, scaled down (at most 1400 px) and stored with the book; returns its key */
  async function storeImg(bookId, file) {
    const bmp = await createImageBitmap(file).catch(() => null); if (!bmp) throw new Error(T('This picture could not be read.', 'Bu resim okunamadı.'));
    const k = Math.min(1, IMG_MAX / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); if (bmp.close) bmp.close();
    const url = c.toDataURL('image/jpeg', 0.86), key = 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    if (!L.kv || !(await L.kv.big.put(imgKey(bookId, key), url))) throw new Error(T('Not enough storage for this picture.', 'Bu resim için yeterli depolama yok.'));
    return key;
  }
  /** photos no design of the book (the current one or its history) names any more are removed */
  async function gcImgs(rec) {
    if (!L.kv) return; const used = new Set(); for (const s of [rec.design, ...(rec.designHist || [])]) if (s && s.img) { if (s.img.front) used.add(s.img.front); if (s.img.back) used.add(s.img.back); }
    const pre = 'lumen.cov.' + rec.id + '.'; for (const k of await L.kv.big.keys()) if (String(k).startsWith(pre) && !used.has(String(k).slice(pre.length))) await L.kv.big.del(k);
  }

  // ---- the record -----------------------------------------------------------------------------------------------------------
  const autoOn = () => A.store.get('autoCover', true) !== false;
  /** cover thumbnails for the shelf: the design when it is chosen, else the original */
  async function thumbs(rec, s) { const im = await imgsOf(rec.id, s), a = s.aspect || ASPECT; const hi = render(s, 'front', Math.round(600 * a), 600, im), lo = render(s, 'front', Math.round(360 * a), 360, im); return { hi: hi.toDataURL('image/jpeg', 0.84), lo: lo.toDataURL('image/jpeg', 0.8) }; }
  /** puts a design on a record (history kept, thumbs drawn); does not write the record */
  async function apply(rec, s, o = {}) {
    if (rec.design && o.hist !== false && JSON.stringify(rec.design) !== JSON.stringify(s)) { rec.designHist = [rec.design].concat(rec.designHist || []).slice(0, HIST); }
    rec.design = s; const t = await thumbs(rec, s); rec.dThumb = t.lo; rec.dThumbHi = t.hi; if (o.mode !== false) rec.coverMode = 'design'; return rec;
  }
  /** a quick look at a newly added book (title, metadata, a little of the first page) - on the phone, at most ~0.8 s */
  async function hints(src, title) {
    const h = { title };
    const tmo = (p, ms) => Promise.race([p, new Promise((res) => setTimeout(() => res(null), ms))]);
    try { if (src && src.meta) { const m = await tmo(src.meta(), 500); if (m) { if (m.Title && String(m.Title).trim().length > 2 && !/^(untitled|microsoft word|document\d*|\w+\.(docx?|pdf))$/i.test(m.Title.trim())) h.title = String(m.Title).trim(); h.author = m.Author || ''; h.subject = m.Subject || ''; h.keywords = m.Keywords || ''; } } } catch (e) { /* metadata is optional */ }
    try { if (src && src.text && src.count) { const t = await tmo(src.text(0), 600); if (t) h.text = String(t).slice(0, 1500); } } catch (e) { /* text is optional */ }
    if (!h.title) h.title = title; return h;
  }
  /** is the first page a cover (a picture or a coloured board) and not a sheet of paper with words on it? */
  async function isPicture(url) {
    if (!url) return false; const im = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = url; }); if (!im) return false;
    const c = document.createElement('canvas'); c.width = 40; c.height = 56; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 40, 56); const d = g.getImageData(0, 0, 40, 56).data; let paper = 0; for (let i = 0; i < d.length; i += 4) if (Math.min(d[i], d[i + 1], d[i + 2]) > 178) paper++; return paper / 2240 < 0.4;
  }
  /** once per book from before 4.1: an automatic design that had taken the place of a real cover gives it back. What the reader chose stays */
  async function giveBack() {
    let n = 0; for (const b of await A.db.all()) {
      if (b.ownCover !== undefined || !b.design || b.design.source !== 'auto' || b.coverPick || b.coverMode !== 'design' || (A.current && A.current.id === b.id)) continue; const rec = await A.db.get(b.id); if (!rec) continue;
      const own = (rec.type === 'epub' && L.epub.hasCover ? await L.epub.hasCover(rec.blob).catch(() => false) : false) || await isPicture(rec.thumb), now = await A.db.get(b.id); if (!now || now.coverPick || (A.current && A.current.id === b.id)) continue;   // read again: the reader may have used it meanwhile
      now.ownCover = own ? 1 : 0; if (own) { now.coverMode = 'original'; n++; } await A.db.put(now); await new Promise((r) => setTimeout(r, 30));
    }
    if (n && !A.current) { await A.renderShelf(); if (L.hub && L.hub.tab === 'home') L.hub.home(); } return n;
  }
  /** called by the importer for a new book: a design when automatic covers are on (never for notebooks / albums / locked PDFs) */
  async function prepare(rec, src) {
    if (!autoOn() || !rec || rec.locked || rec.type === 'notebook' || rec.type === 'album') return false;
    try {
      const h = await hints(src, rec.title), s = L.studio.design(h);   // through the export so a failing generator can be tested
      let a = ASPECT; try { if (src && src.size) { const z = await src.size(0); if (z && z.w && z.h) a = Math.max(0.55, Math.min(0.85, z.w / z.h)); } } catch (e) { /* default aspect */ }
      s.aspect = a; s.meta = { title: h.title !== rec.title ? h.title : '', genre: s.genre };
      const own = !!src.hasCover || await isPicture(rec.thumb); rec.ownCover = own ? 1 : 0;   // 4.1: a book with a cover of its own keeps it; the design waits in the cover sheet
      await apply(rec, s, { hist: false, mode: !own }); if (own) rec.coverMode = 'original'; return true;
    } catch (e) { console.warn('auto cover', e); return false; }   // the original cover stays: never a blank one
  }

  // ---- the design assistant (on the phone) ----------------------------------------------------------------------------------
  const COLORS = { red: '#c0392b', kirmizi: '#c0392b', blue: '#2563eb', mavi: '#2563eb', navy: '#1b2a4a', lacivert: '#1b2a4a', green: '#2f855a', yesil: '#2f855a', gold: '#c9a227', altin: '#c9a227', purple: '#6b3fa0', mor: '#6b3fa0', black: '#121212', siyah: '#121212', white: '#f7f7f2', beyaz: '#f7f7f2', pink: '#e86a92', pembe: '#e86a92', orange: '#e8742c', turuncu: '#e8742c', teal: '#1f8a83', turkuaz: '#1f8a83', brown: '#6b4226', kahverengi: '#6b4226', grey: '#6b7280', gray: '#6b7280', gri: '#6b7280', yellow: '#e9c46a', sari: '#e9c46a', bordo: '#6d1a2b', burgundy: '#6d1a2b' };
  const STYLE_WORDS = { classic: 'classic klasik vintage retro eski', modern: 'modern', minimal: 'minimal minimalist sade', swiss: 'swiss isvicre geometric geometrik', academic: 'academic akademik', noir: 'noir mysterious gizemli dark-style polisiye', romance: 'romance romantic romantik', fantasy: 'fantasy fantastik epic epik', scifi: 'scifi sci-fi futuristic fütüristik futuristik', kids: 'kids children cocuk playful eglenceli', tech: 'tech technology teknoloji', poetry: 'poetry poetic siirsel siir' };
  /** understands short instructions in Turkish or English and changes only the part they name. Returns { spec, did[] } */
  function assist(s0, text) {
    const s = JSON.parse(JSON.stringify(s0)), f = ' ' + fold(text).replace(/[^a-z0-9#-]+/g, ' ') + ' ', has = (...w) => w.some((x) => f.includes(' ' + x) ), did = [];
    const target = has('arka', 'back') ? 'back' : has('sirt', 'spine') ? 'spine' : has('baslik', 'title', 'isim') ? 'title' : has('yazar', 'author') ? 'author' : has('alt baslik', 'subtitle') ? 'subtitle' : 'front';
    const palKey = target === 'back' ? 'backPal' : target === 'spine' ? 'spinePal' : 'pal';
    const getPal = () => { if (!s[palKey]) s[palKey] = Object.assign({}, s.pal); return s[palKey]; };
    const shift = (k) => { const p = getPal(); for (const c of ['bg', 'bg2']) p[c] = k < 0 ? mix(p[c], '#000000', -k) : mix(p[c], '#ffffff', k); p.ink = readable(p.ink, p.bg); };
    if (has('koyu', 'dark', 'darker', 'karanlik', 'gizemli', 'mysterious')) { shift(-0.35); did.push(T('darker colours', 'daha koyu renkler')); }
    if (has('acik', 'light', 'lighter', 'aydinlik', 'ferah')) { shift(0.35); did.push(T('lighter colours', 'daha açık renkler')); }
    if (has('canli', 'vibrant', 'vivid', 'renkli')) { const p = getPal(); p.accent = sat(p.accent, 1.5); p.bg2 = sat(p.bg2, 1.3); did.push(T('more vivid', 'daha canlı')); }
    if (has('pastel', 'soft', 'yumusak', 'soluk')) { const p = getPal(); for (const c of ['bg', 'bg2', 'accent']) p[c] = mix(sat(p[c], 0.6), '#ffffff', 0.25); p.ink = readable(p.ink, p.bg); did.push(T('softer colours', 'daha yumuşak renkler')); }
    if (target === 'back' && has('minimal', 'minimalist', 'sade', 'yalin', 'simple')) { s.backMinimal = true; did.push(T('minimal back cover', 'sade arka kapak')); }
    if (target === 'back' && has('desenli', 'pattern', 'zengin', 'detayli')) { s.backMinimal = false; did.push(T('patterned back cover', 'desenli arka kapak')); }
    if (target === 'front' || target === 'title') {
      for (const [st, words] of Object.entries(STYLE_WORDS)) if (words.split(' ').some((w) => has(w))) { if (st === 'minimal' && target !== 'front') continue; s.style = st; did.push(T('style: {0}', 'stil: {0}').replace('{0}', STYLE_NAME()[st])); break; }
    }
    const small = has('kucuk', 'smaller', 'small', 'kucult'), big = has('buyuk', 'bigger', 'larger', 'buyut', 'big');
    if (small || big) { s.titleScale = Math.max(0.6, Math.min(1.6, (s.titleScale || 1) * (small ? 0.85 : 1.18))); did.push(small ? T('smaller title', 'daha küçük başlık') : T('larger title', 'daha büyük başlık')); }
    if (has('sola', 'left')) { s.align = 'left'; did.push(T('left aligned', 'sola hizalı')); } if (has('ortala', 'center', 'centre', 'ortali')) { s.align = 'center'; did.push(T('centred', 'ortalı')); }
    if (has('serif', 'tirnakli', 'zarif', 'elegant')) { s.font = 'serif'; did.push(T('serif type', 'tırnaklı yazı')); } else if (has('sans', 'tirnaksiz', 'temiz', 'clean')) { s.font = 'sans'; did.push(T('sans type', 'tırnaksız yazı')); }
    else if (has('daktilo', 'typewriter', 'mono')) { s.font = 'mono'; did.push(T('typewriter type', 'daktilo yazı')); } else if (has('dar', 'condensed')) { s.font = 'condensed'; did.push(T('condensed type', 'dar yazı')); }
    const bgWord = has('arka plan', 'arkaplan', 'background', 'zemin');
    for (const [name, hex] of Object.entries(COLORS)) if (f.includes(' ' + name + ' ') || f.includes(' ' + name + 'a ') || f.includes(' ' + name + 'e ')) { const p = getPal(); if (bgWord) { p.bg = hex; p.bg2 = mix(hex, '#000000', 0.2); p.ink = readable(p.ink, p.bg); } else p.accent = hex; did.push((bgWord ? T('background', 'arka plan') : T('accent', 'vurgu')) + ': ' + name); break; }
    if (has('resmi kaldir', 'remove image', 'remove photo', 'fotografi kaldir', 'resimsiz')) { if (target === 'back') s.img.back = null; else s.img.front = null; did.push(T('picture removed', 'resim kaldırıldı')); }
    if (has('tam sayfa', 'full', 'tam kapak')) { s.imgLayout = 'full'; did.push(T('full-bleed picture', 'tam sayfa resim')); } else if (has('cerceve', 'frame', 'framed')) { s.imgLayout = 'frame'; did.push(T('framed picture', 'çerçeveli resim')); }
    if (has('baska', 'different', 'yenile', 'shuffle', 'karistir', 'another')) { s.seed = (s.seed * 7 + 13) >>> 0; did.push(T('new arrangement', 'yeni düzen')); }
    return { spec: did.length ? s : s0, did };
  }
  /** the same, by Efai (cloud, the user asked): it gets the title, author, genre, the current settings and the instruction */
  async function assistCloud(s0, text, signal) {
    if (!L.Efai || !L.Efai.groqChat) throw new Error(T('Efai is not available.', 'Efai kullanılamıyor.'));
    const cur = { style: s0.style, font: s0.font, titleScale: s0.titleScale, align: s0.align, pal: s0.pal, backPal: s0.backPal, spinePal: s0.spinePal, backMinimal: s0.backMinimal, subtitle: s0.subtitle };
    const sys = 'You are a book cover art director. Reply with ONE JSON object only, no prose. Allowed keys: style (one of ' + STYLES.join(', ') + '), font (serif, sans, condensed, mono, rounded), titleScale (0.6-1.6), align (left, center), pal / backPal / spinePal (objects with bg, bg2, ink, accent as #rrggbb), backMinimal (boolean), subtitle (short string), reseed (boolean). Change ONLY what the instruction asks for and only the part it names (front = pal, back = backPal, spine = spinePal). Keep the ink readable on bg.';
    const user = 'Book title: ' + s0.title.slice(0, 120) + '\nAuthor: ' + (s0.author || '-').slice(0, 60) + '\nGenre: ' + s0.genre + '\nCurrent: ' + JSON.stringify(cur) + '\nInstruction: ' + String(text).slice(0, 300);
    const out = await L.Efai.groqChat({ system: sys, messages: [{ role: 'user', content: user }], maxTokens: 400, temperature: 0.4, signal });
    const m = /\{[\s\S]*\}/.exec(out || ''); let j = null; try { j = m ? JSON.parse(m[0]) : null; } catch (e) { j = null; }
    if (!j || typeof j !== 'object') throw new Error(T('Efai did not return a design. Nothing was changed.', 'Efai bir tasarım döndürmedi. Hiçbir şey değiştirilmedi.'));
    const patch = {}; for (const k of ['style', 'font', 'titleScale', 'align', 'pal', 'backPal', 'spinePal', 'backMinimal', 'subtitle']) if (k in j) patch[k] = j[k];
    const s = sanitize(Object.assign({}, s0, patch, { img: s0.img }), s0); if (j.reseed) s.seed = (s.seed * 31 + 7) >>> 0; s.source = 'ai';
    for (const k of ['pal', 'backPal', 'spinePal']) if (s[k]) s[k].ink = readable(s[k].ink, s[k].bg);
    return s;
  }

  // ---- 3D book: the design as the boards of the closing cover (bookcover.js) ------------------------------------------------------
  async function art3d(rec, aspect) {
    if (!rec || rec.coverMode !== 'design') return null; let full = rec; if (!full.design) full = await A.db.get(rec.id).catch(() => null); const s = full && full.design; if (!s) return null;
    const H = 1280, W = Math.max(480, Math.round(H * aspect)), im = await imgsOf(rec.id, s);
    const side = (back) => {
      const alb = render(s, back ? 'back' : 'front', W, H, im), a = alb.getContext('2d'), sp = back ? W - W * 0.075 : W * 0.075;   // hinge groove next to the spine
      const hg = a.createLinearGradient(sp - W * 0.02, 0, sp + W * 0.02, 0); hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(0.5, 'rgba(0,0,0,.30)'); hg.addColorStop(1, 'rgba(0,0,0,0)'); a.fillStyle = hg; a.fillRect(sp - W * 0.02, 0, W * 0.04, H);
      const mask = document.createElement('canvas'); mask.width = W; mask.height = H; const m = mask.getContext('2d'); m.fillStyle = 'rgb(0,128,0)'; m.fillRect(0, 0, W, H);   // no foil, smooth board
      return { alb, mask };
    };
    const sp = s.spinePal || s.pal; return { front: side(false), back: side(true), color: [sp.bg, sp.bg2], W, H, designed: true };
  }

  // ---- Book Studio (the screen) ------------------------------------------------------------------------------------------------
  const ui = { rec: null, s: null, orig: null, undo: [], redo: [], side: 'front', tab: 'style', busy: false, ac: null, im: { front: null, back: null } };
  function build() {
    if ($('studio')) return;
    const el = document.createElement('section'); el.id = 'studio'; el.className = 'studio hidden'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Book Studio');
    el.innerHTML = `<header class="bs-top"><button class="icon-btn" id="bs-back" aria-label="${esc(T('Close', 'Kapat'))}"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h2>${esc(T('Book Studio', 'Kitap Stüdyosu'))}</h2>
      <button class="icon-btn" id="bs-undo" aria-label="${esc(T('Undo', 'Geri al'))}"><svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button><button class="icon-btn" id="bs-redo" aria-label="${esc(T('Redo', 'Yinele'))}"><svg viewBox="0 0 24 24"><path d="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3"/></svg></button>
      <button class="btn small primary" id="bs-save">${esc(T('Save', 'Kaydet'))}</button></header>
      <div class="bs-stage"><div class="bs-sides" role="tablist"><button data-sd="front" class="on">${esc(T('Front', 'Ön'))}</button><button data-sd="back">${esc(T('Back', 'Arka'))}</button><button data-sd="spine">${esc(T('Spine', 'Sırt'))}</button><button data-sd="set">${esc(T('All', 'Tümü'))}</button></div>
        <div class="bs-view"><canvas id="bs-cv" aria-label="${esc(T('Cover preview', 'Kapak önizlemesi'))}"></canvas></div>
        <div class="bs-badge" id="bs-badge"></div>
        <div class="bs-acts"><button class="sbtn" id="bs-cmp">${esc(T('Hold to compare', 'Karşılaştırmak için basılı tut'))}</button><button class="sbtn" id="bs-orig">${esc(T('Use original cover', 'Orijinal kapağı kullan'))}</button></div></div>
      <nav class="bs-tabs" role="tablist">${[['style', T('Style', 'Stil')], ['color', T('Colours', 'Renkler')], ['text', T('Text', 'Yazı')], ['image', T('Pictures', 'Resimler')], ['ai', T('Assistant', 'Asistan')], ['hist', T('History', 'Geçmiş')]].map(([k, n]) => `<button data-tb="${k}">${esc(n)}</button>`).join('')}</nav>
      <div class="bs-panel" id="bs-panel"></div><input type="file" id="bs-file" accept="image/*" hidden>`;
    document.body.appendChild(el);
    $('bs-back').onclick = () => close(); $('bs-save').onclick = () => save(); $('bs-undo').onclick = () => step(ui.undo, ui.redo); $('bs-redo').onclick = () => step(ui.redo, ui.undo);
    el.querySelector('.bs-sides').onclick = (e) => { const b = e.target.closest('[data-sd]'); if (!b) return; ui.side = b.dataset.sd; el.querySelectorAll('[data-sd]').forEach((x) => x.classList.toggle('on', x === b)); paint(); };
    el.querySelector('.bs-tabs').onclick = (e) => { const b = e.target.closest('[data-tb]'); if (b) { ui.tab = b.dataset.tb; panel(); } };
    const cmp = $('bs-cmp'), on = (v) => { ui.cmp = v; cmp.classList.toggle('on', v); paint(); };
    cmp.addEventListener('pointerdown', () => on(true)); for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) cmp.addEventListener(ev, () => { if (ui.cmp) on(false); });
    $('bs-orig').onclick = async () => { if (!ui.rec) return; ui.rec.coverMode = ui.rec.coverMode === 'original' ? 'design' : 'original'; ui.rec.coverPick = 1; if (ui.rec.coverMode === 'design' && !ui.rec.design) await apply(ui.rec, ui.s, { hist: false }); await A.db.put(ui.rec); A.toast(ui.rec.coverMode === 'original' ? T('The original cover is back on the shelf. Your design is kept.', 'Rafta yine orijinal kapak var. Tasarımın saklanıyor.') : T('The Pagae design is on the shelf.', 'Rafta Pagae tasarımı var.'), 2600); badge(); A.renderShelf(); };
    $('bs-file').onchange = async (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f || !ui.pick) return; const which = ui.pick; ui.pick = null; try { const k = await storeImg(ui.rec.id, f); change((s) => { s.img = Object.assign({}, s.img, { [which]: k }); if (s.imgLayout === 'none') s.imgLayout = 'frame'; }); await refreshImgs(); } catch (err) { A.toast(err.message, 3600); } };
  }
  const isOpen = () => !!$('studio') && !$('studio').classList.contains('hidden');
  /** opens Book Studio for a book (a record or an id) */
  async function open(recOrId) {
    build(); const id = typeof recOrId === 'string' ? recOrId : recOrId && recOrId.id; const rec = id ? await A.db.get(id).catch(() => null) : null;
    if (!rec) { A.toast(T('This book could not be opened.', 'Bu kitap açılamadı.')); return; }
    if (rec.type === 'notebook') { A.toast(T('Notebook covers are set in the notebook settings.', 'Not defteri kapakları defter ayarlarından belirlenir.'), 3000); return; }
    delete rec.blob; ui.rec = rec; ui.s = rec.design ? sanitize(rec.design, design({ title: rec.title })) : design({ title: rec.title }); if (rec.design && rec.design.aspect) ui.s.aspect = rec.design.aspect; if (rec.design && rec.design.meta) ui.s.meta = rec.design.meta;
    ui.orig = JSON.stringify(ui.s); ui.undo = []; ui.redo = []; ui.side = 'front'; ui.tab = 'style'; ui.cmp = false; ui.before = JSON.parse(ui.orig);
    await refreshImgs(); $('studio').classList.remove('hidden'); $('studio').querySelectorAll('[data-sd]').forEach((x) => x.classList.toggle('on', x.dataset.sd === 'front')); panel(); paint(); badge();
  }
  async function refreshImgs() { ui.im = ui.rec ? await imgsOf(ui.rec.id, ui.s) : {}; paint(); }
  async function close(force) {
    if (!isOpen()) return true; if (ui.ac) { ui.ac.abort(); ui.ac = null; }
    if (!force && JSON.stringify(ui.s) !== ui.orig && !(await L.confirmSheet(T('Leave without saving the cover?', 'Kapak kaydedilmeden çıkılsın mı?'), T('Leave', 'Çık')))) return false;
    $('studio').classList.add('hidden'); ui.rec = null; return true;
  }
  async function save() {
    if (!ui.rec || ui.busy) return; ui.busy = true; $('bs-save').disabled = true;
    try { const rec = await A.db.get(ui.rec.id); if (!rec) throw new Error('gone'); if (JSON.stringify(ui.s) !== ui.orig) { rec.coverPick = 1; if (ui.s.source === 'auto') ui.s.source = 'user'; }
      await apply(rec, Object.assign({}, ui.s, { created: Date.now() })); if (ui.s.title && ui.s.title !== rec.title && ui.titleEdited) rec.title = ui.s.title.slice(0, 120);
      await A.db.put(rec); await gcImgs(rec); ui.orig = JSON.stringify(ui.s); ui.rec = Object.assign(rec, { blob: undefined }); A.toast(T('Cover saved.', 'Kapak kaydedildi.'), 1600); A.renderShelf(); await close(true); }
    catch (e) { console.error(e); A.toast(T('The cover could not be saved. Free some storage and try again.', 'Kapak kaydedilemedi. Biraz yer açıp yeniden dene.'), 4200); }
    finally { ui.busy = false; $('bs-save').disabled = false; }
  }
  function change(fn, label) { const prev = JSON.stringify(ui.s), s = JSON.parse(prev); fn(s); if (JSON.stringify(s) === prev) return false; ui.undo.push(prev); if (ui.undo.length > 60) ui.undo.shift(); ui.redo = []; ui.before = JSON.parse(prev); ui.s = s; tbState(); paint(); if (label) A.toast(label, 1800); return true; }
  function step(from, to) { const v = from.pop(); if (!v) return; to.push(JSON.stringify(ui.s)); ui.s = JSON.parse(v); tbState(); refreshImgs(); panel(); }
  function tbState() { $('bs-undo').disabled = !ui.undo.length; $('bs-redo').disabled = !ui.redo.length; }
  function badge() { const b = $('bs-badge'); if (!b || !ui.rec) return; const src = { auto: T('made on this phone from the book\'s title and details', 'kitabın adı ve bilgilerinden bu telefonda yapıldı'), ai: T('designed with Efai', 'Efai ile tasarlandı'), user: T('edited by you', 'senin düzenlemen') }[ui.s.source] || '';
    b.textContent = T('Pagae design - not the original cover', 'Pagae tasarımı - orijinal kapak değil') + ' · ' + src + ' · ' + (GENRE_NAME()[ui.s.genre] || ''); $('bs-orig').textContent = ui.rec.coverMode === 'original' ? T('Show this design on the shelf', 'Bu tasarımı rafta göster') : T('Use original cover', 'Orijinal kapağı kullan'); tbState(); }
  function paint() {
    const cv = $('bs-cv'); if (!cv || !ui.s) return; const box = cv.parentElement.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), a = ui.s.aspect || ASPECT, s = ui.cmp && ui.before ? ui.before : ui.s;
    const bh = Math.max(200, Math.min(box.height || 360, 520)), bw = Math.max(160, box.width || 300); let w, h;
    if (ui.side === 'set') { const sw = 0.12; h = Math.min(bh, bw / (2 * a + sw)); w = h * (2 * a + sw); }
    else if (ui.side === 'spine') { h = bh; w = h * 0.12; } else { h = Math.min(bh, bw / a); w = h * a; }
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = Math.round(w) + 'px'; cv.style.height = Math.round(h) + 'px'; const g = cv.getContext('2d'), H = cv.height;
    if (ui.side === 'set') { const fw = Math.round(H * a), sw = Math.round(H * 0.12); g.drawImage(render(s, 'back', fw, H, ui.im), 0, 0); g.drawImage(render(s, 'spine', sw, H, ui.im), fw, 0); g.drawImage(render(s, 'front', fw, H, ui.im), fw + sw, 0); }
    else g.drawImage(render(s, ui.side, cv.width, H, ui.im), 0, 0);
  }
  const chip = (attr, v, label, on) => `<button class="bs-chip${on ? ' on' : ''}" data-${attr}="${esc(v)}">${label}</button>`;
  function panel() {
    const pn = $('bs-panel'), s = ui.s; if (!pn || !s) return; $('studio').querySelectorAll('[data-tb]').forEach((x) => { x.classList.toggle('on', x.dataset.tb === ui.tab); x.setAttribute('aria-selected', x.dataset.tb === ui.tab ? 'true' : 'false'); });
    const sn = STYLE_NAME(), fn = FONT_NAME();
    if (ui.tab === 'style') {
      pn.innerHTML = `<div class="bs-grid">${STYLES.map((k) => `<button class="bs-tpl${k === s.style ? ' on' : ''}" data-st="${k}"><canvas width="84" height="120" data-thumb="${k}"></canvas><span>${esc(sn[k])}</span></button>`).join('')}</div>
        <div class="bs-row"><button class="sbtn" id="bs-shuffle">${esc(T('New arrangement', 'Yeni düzen'))}</button><button class="sbtn" id="bs-reauto">${esc(T('Start over from the book', 'Kitaptan yeniden başla'))}</button><button class="sbtn" id="bs-efai">${esc(T('Design with Efai', 'Efai ile tasarla'))}</button></div>
        <label class="row switch"><div><strong>${esc(T('Automatic covers for new books', 'Yeni kitaplar için otomatik kapak'))}</strong><p>${esc(T('Made on this phone from the title and details. The original cover is always kept.', 'Ad ve bilgilerden bu telefonda yapılır. Orijinal kapak her zaman saklanır.'))}</p></div><input type="checkbox" id="bs-auto" ${autoOn() ? 'checked' : ''}></label>
        <button class="sbtn" id="bs-all">${esc(T('Design covers for all books without one', 'Tasarımı olmayan tüm kitaplara kapak yap'))}</button>`;
      requestAnimationFrame(() => pn.querySelectorAll('[data-thumb]').forEach((c) => { const t = Object.assign({}, s, { style: c.dataset.thumb, font: FONT_OF[c.dataset.thumb], img: { front: null, back: null } }); c.getContext('2d').drawImage(render(t, 'front', 84, 120, {}), 0, 0); }));
      pn.querySelectorAll('[data-st]').forEach((b) => { b.onclick = () => { change((x) => { x.style = b.dataset.st; if (x.imgLayout === 'art') x.imgLayout = 'full'; x.font = FONT_OF[x.style] || x.font; x.align = x.style === 'swiss' || x.style === 'tech' ? 'left' : 'center'; }); panel(); }; });
      $('bs-shuffle').onclick = () => change((x) => { x.seed = (x.seed * 7 + 13) >>> 0; });
      $('bs-reauto').onclick = async () => { const rec = await A.db.get(ui.rec.id); let h = { title: rec.title }; try { const src = await L.openBook(rec.blob, rec.title + '.' + rec.type); h = await hints(src, rec.title); if (src.close) src.close(); } catch (e) { /* title only */ } const d = design(h); change((x) => { const keep = { img: x.img, aspect: x.aspect }; Object.keys(x).forEach((k) => delete x[k]); Object.assign(x, d, keep); }); panel(); };
      $('bs-efai').onclick = () => cloud(T('Design a professional, fitting cover for this book.', 'Bu kitaba uygun, profesyonel bir kapak tasarla.'));
      $('bs-auto').onchange = (e) => { A.store.set('autoCover', !!e.target.checked); };
      $('bs-all').onclick = () => designAll();
    } else if (ui.tab === 'color') {
      const pals = [].concat(PALS[s.genre] || [], ...Object.values(PALS)).filter((p, i, a) => a.findIndex((q) => q.join() === p.join()) === i).slice(0, 24), part = ui.cpart || 'pal', P = (part === 'pal' ? s.pal : s[part]) || s.pal;
      pn.innerHTML = `<div class="bs-seg">${[['pal', T('Front', 'Ön')], ['backPal', T('Back', 'Arka')], ['spinePal', T('Spine', 'Sırt')]].map(([k, n]) => chip('cp', k, esc(n), k === part)).join('')}</div>
        <div class="bs-pals">${pals.map((p) => `<button class="bs-pal" data-pal="${p.join(',')}" aria-label="${esc(T('Palette', 'Palet'))}">${p.map((c) => `<i style="background:${c}"></i>`).join('')}</button>`).join('')}</div>
        <div class="bs-colors">${[['bg', T('Background', 'Arka plan')], ['bg2', T('Second colour', 'İkinci renk')], ['ink', T('Text', 'Yazı')], ['accent', T('Accent', 'Vurgu')]].map(([k, n]) => `<label>${esc(n)}<input type="color" data-col="${k}" value="${P[k]}"></label>`).join('')}</div>
        ${part !== 'pal' ? `<button class="sbtn" id="bs-same">${esc(T('Same as the front', 'Ön kapakla aynı'))}</button>` : ''}<p class="note" id="bs-ctr"></p>`;
      const ctr = () => { const Q = (part === 'pal' ? ui.s.pal : ui.s[part]) || ui.s.pal, k = contrast(Q.ink, Q.bg); $('bs-ctr').textContent = T('Text contrast: {0}:1', 'Yazı kontrastı: {0}:1').replace('{0}', k.toFixed(1)) + (k < 4.5 ? ' - ' + T('the text is lightened or darkened automatically so it stays readable', 'yazı okunur kalsın diye otomatik açılır ya da koyulaşır') : ''); };
      ctr(); pn.querySelectorAll('[data-cp]').forEach((b) => { b.onclick = () => { ui.cpart = b.dataset.cp; panel(); }; });
      pn.querySelectorAll('[data-pal]').forEach((b) => { b.onclick = () => { const [bg, bg2, ink, accent] = b.dataset.pal.split(','); change((x) => { x[part] = { bg, bg2, ink, accent }; }); panel(); }; });
      pn.querySelectorAll('[data-col]').forEach((i) => { i.oninput = () => { change((x) => { if (!x[part]) x[part] = Object.assign({}, x.pal); x[part][i.dataset.col] = i.value.toLowerCase(); }); ctr(); }; });
      if ($('bs-same')) $('bs-same').onclick = () => { change((x) => { x[part] = null; }); panel(); };
    } else if (ui.tab === 'text') {
      pn.innerHTML = `${[['title', T('Title', 'Başlık'), 160], ['subtitle', T('Subtitle', 'Alt başlık'), 120], ['author', T('Author', 'Yazar'), 80], ['publisher', T('Publisher or your own line', 'Yayınevi ya da kendi satırın'), 60]].map(([k, n, m]) => `<label class="bs-field">${esc(n)}<input data-tx="${k}" maxlength="${m}" value="${esc(s[k])}"></label>`).join('')}
        <label class="bs-field">${esc(T('Back cover text', 'Arka kapak yazısı'))}<textarea data-tx="backText" maxlength="600" rows="3">${esc(s.backText)}</textarea></label>
        <label class="row switch"><div><strong>${esc(T('Also rename the book', 'Kitabı da yeniden adlandır'))}</strong><p>${esc(T('Off: only the cover shows the new title.', 'Kapalı: yeni başlığı yalnızca kapak gösterir.'))}</p></div><input type="checkbox" id="bs-ren" ${ui.titleEdited ? 'checked' : ''}></label>
        <div class="bs-lbl">${esc(T('Typeface', 'Yazı tipi'))}</div><div class="bs-seg">${Object.keys(FONTS).map((k) => chip('fn', k, esc(fn[k]), k === s.font)).join('')}</div>
        <div class="bs-lbl">${esc(T('Title size', 'Başlık boyutu'))}</div><input type="range" id="bs-ts" min="60" max="160" value="${Math.round(s.titleScale * 100)}" aria-label="${esc(T('Title size', 'Başlık boyutu'))}">
        <div class="bs-lbl">${esc(T('Alignment', 'Hizalama'))}</div><div class="bs-seg">${chip('al', 'center', esc(T('Centre', 'Orta')), s.align === 'center')}${chip('al', 'left', esc(T('Left', 'Sol')), s.align === 'left')}</div>`;
      let tT = 0; pn.querySelectorAll('[data-tx]').forEach((i) => { i.oninput = () => { clearTimeout(tT); const v = i.value; tT = setTimeout(() => change((x) => { x[i.dataset.tx] = v; }), 220); }; });
      $('bs-ren').onchange = (e) => { ui.titleEdited = !!e.target.checked; };
      pn.querySelectorAll('[data-fn]').forEach((b) => { b.onclick = () => { change((x) => { x.font = b.dataset.fn; }); panel(); }; });
      pn.querySelectorAll('[data-al]').forEach((b) => { b.onclick = () => { change((x) => { x.align = b.dataset.al; }); panel(); }; });
      $('bs-ts').oninput = (e) => change((x) => { x.titleScale = (+e.target.value) / 100; });
    } else if (ui.tab === 'image') {
      const row = (k, n) => `<div class="bs-imgrow"><b>${esc(n)}</b><span>${s.img[k] ? esc(T('Picture set', 'Resim var')) : esc(T('No picture', 'Resim yok'))}</span><div class="bs-row"><button class="sbtn" data-ig="${k}">${esc(T('Gallery', 'Galeri'))}</button><button class="sbtn" data-cam="${k}">${esc(T('Camera', 'Kamera'))}</button>${k === 'front' ? `<button class="sbtn" data-pg="1">${esc(T('Original first page', 'Orijinal ilk sayfa'))}</button>` : ''}${s.img[k] ? `<button class="sbtn" data-rm="${k}">${esc(T('Remove', 'Kaldır'))}</button>` : ''}</div></div>`;
      pn.innerHTML = row('front', T('Front picture', 'Ön kapak resmi')) + row('back', T('Back picture', 'Arka kapak resmi')) + `<div class="bs-lbl">${esc(T('Picture layout', 'Resim yerleşimi'))}</div><div class="bs-seg">${[['frame', T('Framed', 'Çerçeveli')], ['full', T('Full cover', 'Tam kapak')], ...(s.art ? [['art', T('Efai cover', 'Efai kapağı')]] : []), ['top', T('Top half', 'Üst yarı')], ['none', T('Hidden', 'Gizli')]].map(([k, n]) => chip('lay', k, esc(n), s.imgLayout === k)).join('')}</div>
        <p class="note">${esc(T('Pictures stay on this phone with the book. They are never sent anywhere.', 'Resimler kitapla birlikte bu telefonda kalır. Hiçbir yere gönderilmez.'))}</p>`;
      const pick = (which, cam) => { const f = $('bs-file'); ui.pick = which; if (cam) f.setAttribute('capture', 'environment'); else f.removeAttribute('capture'); f.click(); };
      pn.querySelectorAll('[data-ig]').forEach((b) => { b.onclick = () => pick(b.dataset.ig, false); }); pn.querySelectorAll('[data-cam]').forEach((b) => { b.onclick = () => pick(b.dataset.cam, true); });
      pn.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = async () => { change((x) => { x.img = Object.assign({}, x.img, { [b.dataset.rm]: null }); }); await refreshImgs(); panel(); }; });
      pn.querySelectorAll('[data-lay]').forEach((b) => { b.onclick = () => { change((x) => { x.imgLayout = b.dataset.lay; }); panel(); }; });
      const pg = pn.querySelector('[data-pg]'); if (pg) pg.onclick = async () => { try { const rec = await A.db.get(ui.rec.id), src = await L.openBook(rec.blob, rec.title + '.' + rec.type); const c = await src.render(0, 1100); if (src.close) src.close(); const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.88)); const k = await storeImg(ui.rec.id, blob); change((x) => { x.img = Object.assign({}, x.img, { front: k }); if (x.imgLayout === 'none') x.imgLayout = 'frame'; }); await refreshImgs(); panel(); } catch (e) { A.toast(T('The first page could not be used.', 'İlk sayfa kullanılamadı.'), 3000); } };
    } else if (ui.tab === 'ai') {
      const ex = [T('darker and more mysterious', 'daha koyu ve gizemli'), T('back cover more minimal', 'arka kapak daha sade'), T('title smaller', 'başlık daha küçük'), T('gold accent', 'altın vurgu'), T('blue background', 'mavi arka plan'), T('different arrangement', 'başka bir düzen')];
      pn.innerHTML = `<p class="note">${esc(T('Say what to change. Only the part you name changes; Undo brings back the previous version.', 'Neyin değişeceğini yaz. Yalnızca belirttiğin kısım değişir; Geri al önceki hâlini geri getirir.'))}</p>
        <div class="bs-ask"><input id="bs-q" maxlength="300" placeholder="${esc(T('e.g. darker and more mysterious', 'ör. daha koyu ve gizemli'))}"><button class="btn small primary" id="bs-go">${esc(T('Apply', 'Uygula'))}</button></div>
        <div class="bs-ex">${ex.map((x) => `<button class="bs-chip" data-ex="${esc(x)}">${esc(x)}</button>`).join('')}</div>
        <button class="sbtn" id="bs-cloud">${esc(T('Ask Efai instead (uses the internet)', 'Bunun yerine Efai\'ye sor (internet kullanır)'))}</button>
        <p class="note">${esc(T('Apply works on this phone. Efai only receives the title, author, genre and your instruction - never the book or your pictures.', 'Uygula bu telefonda çalışır. Efai yalnızca başlığı, yazarı, türü ve talimatını alır - kitabı ya da resimlerini asla almaz.'))}</p><div id="bs-out" class="note"></div>`;
      const go = () => { const q = $('bs-q').value.trim(); if (!q) return; const r = assist(ui.s, q); if (!r.did.length) { $('bs-out').textContent = T('I did not understand that here. Try other words, or ask Efai.', 'Bunu burada anlayamadım. Başka sözcüklerle dene ya da Efai\'ye sor.'); return; } change(() => {}); ui.undo.pop(); const prev = JSON.stringify(ui.s); ui.undo.push(prev); ui.redo = []; ui.before = JSON.parse(prev); ui.s = r.spec; ui.s.source = ui.s.source === 'auto' ? 'user' : ui.s.source; tbState(); refreshImgs(); badge(); $('bs-out').textContent = T('Changed: {0}. Hold "compare" to see the difference.', 'Değişti: {0}. Farkı görmek için "karşılaştır"a basılı tut.').replace('{0}', r.did.join(', ')); };
      $('bs-go').onclick = go; $('bs-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      pn.querySelectorAll('[data-ex]').forEach((b) => { b.onclick = () => { $('bs-q').value = b.dataset.ex; go(); }; });
      $('bs-cloud').onclick = () => { const q = $('bs-q').value.trim(); if (!q) { A.toast(T('Write what to change first.', 'Önce neyin değişeceğini yaz.')); return; } cloud(q); };
    } else if (ui.tab === 'hist') {
      const hs = (ui.rec.designHist || []);
      pn.innerHTML = hs.length ? `<div class="bs-grid">${hs.map((h, i) => `<button class="bs-tpl" data-h="${i}"><canvas width="84" height="120" data-hh="${i}"></canvas><span>${esc(new Date(h.created || 0).toLocaleDateString())}</span></button>`).join('')}</div><p class="note">${esc(T('Tap an earlier design to bring it back (Save keeps it).', 'Önceki bir tasarımı geri getirmek için dokun (Kaydet saklar).'))}</p>` : `<p class="note">${esc(T('Earlier designs of this book appear here after you save a change.', 'Bir değişikliği kaydettiğinde bu kitabın önceki tasarımları burada görünür.'))}</p>`;
      requestAnimationFrame(async () => { for (const c of pn.querySelectorAll('[data-hh]')) { const h = sanitize(hs[+c.dataset.hh], ui.s); c.getContext('2d').drawImage(render(h, 'front', 84, 120, await imgsOf(ui.rec.id, h)), 0, 0); } });
      pn.querySelectorAll('[data-h]').forEach((b) => { b.onclick = async () => { const h = sanitize(hs[+b.dataset.h], ui.s); h.aspect = ui.s.aspect; change((x) => { Object.keys(x).forEach((k) => delete x[k]); Object.assign(x, h); }); await refreshImgs(); badge(); }; });
    }
  }
  async function cloud(q) {
    if (ui.busy) return; ui.busy = true; const out = $('bs-out'); if (out) out.textContent = T('Efai is designing…', 'Efai tasarlıyor…'); A.toast(T('Efai is designing…', 'Efai tasarlıyor…'), 1600);
    ui.ac = new AbortController();
    try { const s = await assistCloud(ui.s, q, ui.ac.signal); if (!ui.rec) return; s.aspect = ui.s.aspect; s.meta = ui.s.meta; if (change((x) => { Object.keys(x).forEach((k) => delete x[k]); Object.assign(x, s); })) { badge(); panel(); A.toast(T('Efai changed the design. Undo brings back the previous one.', 'Efai tasarımı değiştirdi. Geri al öncekini getirir.'), 3000); } else A.toast(T('Efai kept the design as it was.', 'Efai tasarımı olduğu gibi bıraktı.'), 2400); }
    catch (e) { if (e.name !== 'AbortError') { A.toast(e.message || T('Efai could not design now. Nothing was changed.', 'Efai şu an tasarlayamadı. Hiçbir şey değiştirilmedi.'), 4200); if (out) out.textContent = ''; } }
    finally { ui.busy = false; ui.ac = null; }
  }
  /** a design for every book that has none yet (on the phone, one at a time); originals stay */
  async function designAll() {
    const all = (await A.db.all()).filter((b) => !b.deleted && !b.design && !b.locked && b.type !== 'notebook' && b.type !== 'album'); if (!all.length) { A.toast(T('Every book already has a design.', 'Her kitabın zaten bir tasarımı var.'), 2400); return; }
    if (!(await L.confirmSheet(T('Make Pagae covers for {0} books? The original covers are kept and can be shown again any time.', '{0} kitap için Pagae kapağı yapılsın mı? Orijinal kapaklar saklanır, istediğin zaman yeniden gösterilebilir.').replace('{0}', all.length), T('Make covers', 'Kapak yap')))) return;
    let n = 0; for (const b of all) { try { const rec = await A.db.get(b.id); if (!rec || rec.design) continue; const s = design({ title: rec.title }); await apply(rec, s, { hist: false }); await A.db.put(rec); n++; } catch (e) { /* the next one */ } }
    A.toast(T('{0} covers made.', '{0} kapak yapıldı.').replace('{0}', n), 2400); A.renderShelf();
  }
  addEventListener('resize', () => { if (isOpen()) paint(); });
  const oldBack = window.__lumenBack; window.__lumenBack = () => { if (isOpen()) { close(); return true; } return oldBack ? oldBack() : false; };

  /** the cover the shelf shows for a book */
  A.coverUrl = (b, small) => (b && b.coverMode === 'design' && (small ? b.dThumb : b.dThumbHi || b.dThumb)) || (b ? (small ? b.thumb || b.thumbHi : b.thumbHi || b.thumb) || '' : '');
  L.studio = { isPicture, giveBack, genreOf, design, sanitize, render, assist, assistCloud, prepare, apply, hints, images: imgsOf, artImage: (k) => loadImg('', k), art3d, open, close, save, designAll, storeImg, gcImgs, STYLES, GENRES, FONTS, PALS, readable, contrast, get isOpen() { return isOpen(); }, get state() { return ui; }, get auto() { return autoOn(); } };
  if (L.kv && L.kv.ready) L.kv.ready.then(() => setTimeout(() => giveBack().catch((e) => console.warn('covers', e)), 300));
})();
