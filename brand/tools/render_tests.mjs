// Real-use test sheets for every concept: node brand/tools/render_tests.mjs [01 02 ...]   (no arguments: all + overview)
// Reads concepts/*/{icon,icon-mono,symbol,symbol-light,symbol-mono,lockup,lockup-light}.svg; writes tests/NN-slug.png and tests/overview.png.
// True-size renders (16/24/32/48 px) are real Chromium rasterisations at device scale 1, then enlarged with nearest neighbour.
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url)), only = process.argv.slice(2);
const dirs = readdirSync(root + 'concepts').filter((d) => /^\d\d-/.test(d)).sort();
const uri = (s) => 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64');
const png = (p) => 'data:image/png;base64,' + readFileSync(p).toString('base64');
const browser = await chromium.launch();
const small = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: 200, height: 200 } });
/** rasterises an image at exactly n x n px; crop: show the middle 72/108 of an adaptive icon (what a launcher shows) */
async function raster(src, n, bg, crop, radius = 0) {
  const m = crop ? n * 1.5 : n, o = crop ? -n * 0.25 : 0;
  await small.setContent(`<body style="margin:0;background:transparent"><div id="x" style="position:relative;width:${n}px;height:${n}px;overflow:hidden;background:${bg || 'transparent'};border-radius:${radius * n}px"><img src="${src}" style="position:absolute;left:${o}px;top:${o}px;width:${m}px;height:${m}px;object-fit:contain"></div>`);
  await small.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth));
  return 'data:image/png;base64,' + (await small.locator('#x').screenshot({ omitBackground: true })).toString('base64');
}
const load = (d) => { const r = (n) => readFileSync(`${root}concepts/${d}/${n}.svg`, 'utf8'); const mono = r('icon-mono'), sm = r('symbol-mono'); const tint = (s, c) => uri(s.replace(/#000/g, c));
  return { d, icon: uri(r('icon')), mono: (c) => tint(mono, c), smono: (c) => tint(sm, c), sym: uri(r('symbol')), symL: uri(r('symbol-light')), lock: uri(r('lockup')), lockL: uri(r('lockup-light')) }; };

// ---- neutral neighbours (own simple drawings, no real brands)
const nb = (bg, body) => `<svg viewBox="0 0 48 48" width="100%" height="100%"><rect width="48" height="48" fill="${bg}"/>${body}</svg>`;
const NB = [nb('#2E7D5B', '<path d="M15 14h5l3 7-3 2a16 16 0 0 0 6 6l2-3 7 3v5c0 2-14 2-20-8-2-4-2-12 0-12Z" fill="#fff"/>'), nb('#fff', '<rect x="11" y="15" width="26" height="19" rx="3" fill="#4A7BD0"/><path d="M12 17l12 9 12-9" stroke="#fff" stroke-width="2.500" fill="none"/>'),
  nb('#3A3F47', '<rect x="11" y="16" width="26" height="18" rx="4" fill="#E8EAED"/><circle cx="24" cy="25" r="6" fill="#3A3F47"/>'), nb('#F4B740', '<circle cx="24" cy="24" r="12" fill="#fff"/><path d="M24 17v7l5 3" stroke="#3A3F47" stroke-width="2.500" fill="none"/>'),
  nb('#C9493C', '<path d="M19 15l14 9-14 9z" fill="#fff"/>'), nb('#E9EDF2', '<rect x="13" y="13" width="22" height="22" rx="4" fill="#fff" stroke="#7A8796" stroke-width="2"/><path d="M13 20h22" stroke="#C9493C" stroke-width="4"/>')];
const MASK = { circle: '50%', squircle: '36%/36%', square: '20%' };
const ic = (src, dp, r, lbl = '') => `<div class="app"><div class="m" style="width:${dp}px;height:${dp}px;border-radius:${r}"><img src="${src}" style="width:150%;height:150%;margin:-25%"></div><i>${lbl}</i></div>`;
const nei = (k, dp, r) => `<div class="app"><div class="m" style="width:${dp}px;height:${dp}px;border-radius:${r}">${NB[k]}</div><i>${['Telefon', 'Posta', 'Kamera', 'Saat', 'Video', 'Takvim'][k]}</i></div>`;
const home = (c, dark) => `<div class="home ${dark ? 'hd' : 'hl'}">${Object.entries(MASK).map(([, r], i) => `<div class="row">${nei(i * 2, 48, r)}${ic(c.icon, 48, r, 'Pagae')}${nei(i * 2 + 1, 48, r)}${nei((i * 2 + 3) % 6, 48, r)}</div>`).join('')}</div>`;
const themed = (c, bg, fg) => `<div class="m" style="width:48px;height:48px;border-radius:50%;background:${bg}"><img src="${c.mono(fg)}" style="width:150%;height:150%;margin:-25%"></div>`;
const CSS = `*{box-sizing:border-box}body{margin:0;background:#E7E8EC;color:#22252E;font:12px "Segoe UI",sans-serif;width:1240px;padding:18px}h1{font-size:20px;margin:0 0 12px}h2{font-size:11px;font-weight:600;margin:0 0 7px;color:#555B69}
.g{display:grid;grid-template-columns:repeat(12,1fr);gap:12px}.c{background:#fff;border-radius:10px;padding:11px;overflow:hidden}.m{overflow:hidden;position:relative;flex:none}.m img{display:block;max-width:none}.m svg{display:block}
.app{display:flex;flex-direction:column;align-items:center;gap:4px;width:62px}.app i{font:10px "Segoe UI";font-style:normal}.home{border-radius:10px;padding:14px 10px;display:grid;gap:12px}.row{display:flex;justify-content:space-around}
.hl{background:linear-gradient(160deg,#F3E3D0,#CFE0EA 55%,#B9CFD6);color:#1d2733}.hd{background:linear-gradient(160deg,#26313B,#12171E 60%,#2B2030);color:#fff}
.px{display:flex;align-items:flex-end;gap:12px}.px div{text-align:center;font-size:10px;color:#666}.px img{display:block;margin:0 auto 3px}.nn{image-rendering:pixelated}
.phone{width:180px;height:372px;border-radius:24px;border:5px solid #0a0a0c;position:relative;display:grid;place-items:center;overflow:hidden}.phone .s{width:144px;height:144px;border-radius:0;clip-path:circle(33.4%);position:relative}
.hdr{display:flex;align-items:center;gap:26px;border-radius:8px;padding:0 18px;height:58px;font-size:13px}.hdr img{height:36px}.hdr b{margin-left:auto;padding:7px 14px;border-radius:99px;font-weight:600}`;
async function sheet(c) {
  const t = {}; for (const n of [16, 24, 32, 48]) { t['i' + n] = await raster(c.icon, n, '', true, 0.22); t['w' + n] = await raster(c.smono('#ffffff'), n, '#15171C'); t['b' + n] = await raster(c.smono('#000000'), n, '#ffffff'); }
  const px = (k) => `<div class="px">${[16, 24, 32, 48].map((n) => `<div><img src="${t[k + n]}" width="${n}" height="${n}">${n}px</div>`).join('')}</div>`;
  const big = (k) => `<div class="px" style="margin-top:8px">${[16, 24, 32].map((n) => `<div><img class="nn" src="${t[k + n]}" width="96" height="96">${n}px büyütülmüş</div>`).join('')}</div>`;
  const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1240, height: 900 } });
  const card = (span, title, body, st = '') => `<div class="c" style="grid-column:span ${span};${st}"><h2>${title}</h2>${body}</div>`;
  await page.setContent(`<style>${CSS}</style><h1>${c.d}</h1><div class="g">
  ${card(4, 'Android ana ekran, açık duvar kâğıdı, 48 dp (daire, squircle, yuvarlak kare)', home(c, false))}${card(4, 'Android ana ekran, koyu duvar kâğıdı, 48 dp', home(c, true))}
  ${card(4, 'Temalı (monokrom) simge, 48 dp', `<div style="display:flex;gap:10px;margin-bottom:10px">${[['#D7E3FF', '#0B3B7A'], ['#FFDDB3', '#5B3A00'], ['#CDEBCF', '#12502A'], ['#2A3A55', '#C3D5FF'], ['#4A2F18', '#FFDCB8']].map(([b, f]) => themed(c, b, f)).join('')}</div><h2>Bildirim: durum çubuğu 24 dp ve bildirim kartı</h2><div style="background:#15171C;border-radius:8px;padding:6px 10px;display:flex;align-items:center;gap:8px;color:#fff;margin-bottom:8px"><span>21:47</span><img src="${c.smono('#ffffff')}" width="24" height="24"><span style="margin-left:auto">%82</span></div><div style="background:#262A33;border-radius:14px;padding:10px;display:flex;gap:10px;align-items:center;color:#E9EBF0"><div style="width:32px;height:32px;border-radius:50%;background:#F2BE73;display:grid;place-items:center"><img src="${c.smono('#141833')}" width="20" height="20"></div><div><b>Pagae</b> · şimdi<br><span style="color:#AEB4C2">Sesli okuma sürüyor, bölüm 3</span></div></div>`)}
  ${card(6, 'Uygulama simgesi, gerçek piksel ve en yakın komşu büyütme', px('i') + big('i'))}${card(6, 'Bildirim silüeti (beyaz, koyu zemin), gerçek piksel ve büyütme', px('w') + big('w'))}
  ${card(4, 'Açılış ekranı (Android 12+ 288 dp simge, 192 dp daire maske)', `<div style="display:flex;gap:10px;justify-content:center">${[['#0B0C10', c.sym], ['#FAF6EF', c.symL]].map(([b, s]) => `<div class="phone" style="background:${b}"><div class="s" style="display:grid;place-items:center"><img src="${s}" width="68" height="68"></div></div>`).join('')}</div>`)}
  <div style="grid-column:span 8;display:grid;gap:12px;align-content:start">
  ${card(1, 'Web sitesi üst çubuğu', `<div class="hdr" style="background:#0B0C10;color:#C9CDD8;margin-bottom:8px"><img src="${c.lock}"><span>Özellikler</span><span>Efai</span><span>Topluluk</span><b style="background:#F2BE73;color:#141833">İndir</b></div><div class="hdr" style="background:#fff;border:1px solid #E2E4EA;color:#474D5C"><img src="${c.lockL}"><span>Özellikler</span><span>Efai</span><span>Topluluk</span><b style="background:#1B2145;color:#fff">İndir</b></div>`)}
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><div class="c" style="background:#141833"><h2 style="color:#9aa">Koyu tema</h2><img src="${c.lock}" style="height:84px;max-width:100%;display:block;margin:12px auto"></div><div class="c" style="background:#FBF7F0"><h2>Açık tema</h2><img src="${c.lockL}" style="height:84px;max-width:100%;display:block;margin:12px auto"></div>
  <div class="c"><h2>Siyah / beyaz</h2><div style="display:flex;gap:10px"><div style="background:#fff;border:1px solid #ddd;padding:12px"><img src="${c.smono('#000000')}" height="92"></div><div style="background:#000;padding:12px"><img src="${c.smono('#ffffff')}" height="92"></div></div></div>
  <div class="c"><h2>Yuvarlak profil görseli 96 / 40 / 24 px</h2><div style="display:flex;gap:14px;align-items:center">${[96, 40, 24].map((n) => `<div class="m" style="width:${n}px;height:${n}px;border-radius:50%"><img src="${c.icon}" style="width:150%;height:150%;margin:-25%"></div>`).join('')}</div></div></div></div>
  ${card(6, 'Büyük boy', `<div style="background:#141833;border-radius:8px;display:grid;place-items:center;height:330px"><img src="${c.sym}" height="270"></div>`)}
  ${card(6, 'Paylaşım görseli 1200 × 630 (küçültülmüş)', `<div style="height:0;padding-bottom:52.5%;position:relative;border-radius:8px;overflow:hidden;background:linear-gradient(150deg,#2A326A,#141833)"><div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px"><img src="${c.lock}" style="height:104px"><span style="color:#C9BFAF;font-size:17px;letter-spacing:.02em">Oku. Anla. Üret.</span></div></div>`)}
  </div>`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth));
  await page.screenshot({ path: `${root}tests/${c.d}.png`, fullPage: true }); await page.close(); console.log('sheet', c.d);
}
async function overview() {
  const rows = []; const curIcon = png(root + '../docs/brand/icon_512.png'), curFull = png(root + '../android/app/src/main/res/drawable-nodpi/ic_launcher_bg.png'), curMono = png(root + '../android/app/src/main/res/drawable-nodpi/ic_launcher_mono.png');
  const cells = async (icon, mono, crop) => { const a = {}; for (const n of [48, 24]) { a['i' + n] = await raster(icon, n, '', crop, 0.22); a['m' + n] = await raster(mono, n, '#15171C', crop === 'cur' ? 'cur' : false); } return a; };
  rows.push(['MEVCUT LOGO (referans)', curFull, await cells(curFull, curMono, 'cur'), `<img src="${curIcon}" height="86" style="border-radius:20px">`, '']);
  for (const d of dirs) { const c = load(d); rows.push([d, c.icon, await cells(c.icon, c.smono('#ffffff'), true), `<img src="${c.lock}" height="66">`, `<img src="${c.lockL}" height="50">`]); }
  const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1360, height: 900 } });
  const im = (s, n, k = 1) => `<img src="${s}" class="nn" width="${n * k}" height="${n * k}">`;
  await page.setContent(`<style>${CSS} body{width:1360px}table{border-collapse:separate;border-spacing:0 8px;width:100%}td,th{padding:8px 12px;background:#fff;text-align:center}th{font-size:11px;color:#555B69}td:first-child{text-align:left;font-weight:600;width:130px}.k{background:#141833}td img{vertical-align:middle}</style><h1>Pagae logo konseptleri, aynı koşullarda</h1><table><tr><th>Konsept</th><th>Büyük (simge)</th><th>48 px</th><th>24 px</th><th>48 px → 96</th><th>24 px → 96</th><th>Silüet 48 / 24</th><th>24 px → 96</th><th>Koyu zemin</th><th>Açık zemin</th></tr>${rows.map(([n, i, a, l, w]) => `<tr><td>${n}</td><td><div class="m" style="width:112px;height:112px;border-radius:25px;margin:auto"><img src="${i}" style="width:150%;height:150%;margin:-25%"></div></td><td>${im(a.i48, 48)}</td><td>${im(a.i24, 24)}</td><td>${im(a.i48, 48, 2)}</td><td>${im(a.i24, 24, 4)}</td><td>${im(a.m48, 48)} ${im(a.m24, 24)}</td><td>${im(a.m24, 24, 4)}</td><td class="k">${l}</td><td>${w}</td></tr>`).join('')}</table>`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth));
  await page.screenshot({ path: root + 'tests/overview.png', fullPage: true }); await page.close(); console.log('overview');
}
for (const d of dirs) if (!only.length || only.includes(d.slice(0, 2))) await sheet(load(d));
if (!only.length || only.includes('overview')) await overview();
await browser.close();
