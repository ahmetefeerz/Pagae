/* Book sources: PDF (pdf.js) and CBZ (JSZip). Each exposes { title, count, aspect, render(i, targetH) -> canvas }. */
(function () {
  'use strict';
  const L = (window.Lumen = window.Lumen || {});
  let pdfjsPromise = null;
  function loadPdfjs() {
    if (!pdfjsPromise) {
      pdfjsPromise = import(new URL('vendor/pdf.min.mjs', document.baseURI).href).then((m) => {
        m.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', document.baseURI).href;
        return m;
      });
    }
    return pdfjsPromise;
  }

  const pwCache = new WeakMap(); // password for a protected PDF, kept in memory only for this Blob object (never stored)
  async function openPdf(blob) {
    const pdfjs = await loadPdfjs();
    const data = new Uint8Array(await blob.arrayBuffer());
    let locked = false, cancelled = false, tried = null; const task = pdfjs.getDocument({ data, isEvalSupported: false });
    task.onPassword = async (update, reason) => {
      locked = true; const known = pwCache.get(blob); if (known && reason !== 2) { tried = known; update(known); return; }
      const pw = L.askPassword ? await L.askPassword(reason === 2) : null; tried = pw; // reason 2 = the last password was wrong
      if (pw === null || pw === undefined) { cancelled = true; try { task.destroy(); } catch (e) { /* ignore */ } return; } update(pw);
    };
    let doc; try { doc = await task.promise; if (locked && tried) pwCache.set(blob, tried); } catch (e) { if (cancelled) { const err = new Error('This PDF is password protected.'); err.cancelled = true; throw err; } throw e; }
    /** makes sure the book's own fonts of this page are loaded: drawing the page does it, but the native engine may have drawn it instead */
    const pageFonts = async (page, tc) => { const have = new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, ''))); if (tc.items.some((it) => it.str && it.fontName && !have.has(it.fontName))) await page.getOperatorList().catch(() => {}); };
    const wordCache = new Map(), first = await doc.getPage(1), v = first.getViewport({ scale: 1 });
    // native page pictures (Kotlin PdfEngine): attached in the background; until it is ready, and whenever it cannot draw a page, pdf.js draws
    const nat = { h: null, closed: false }; if (L.nativePdf && L.nativePdf.enabled() && !locked) new Promise((r) => setTimeout(r, 900)).then(() => (nat.closed ? null : L.nativePdf.attach(blob))).then((h) => { if (h && h.pages === doc.numPages && !nat.closed) nat.h = h; else if (h) L.nativePdf.close(h); });
    return {
      type: 'pdf', locked, count: doc.numPages, aspect: v.width / v.height, pdf: { doc, pdfjs, nat },
      /** job (optional): gets { task } while pdf.js draws, so that a page nobody waits for any more can be stopped */
      async render(i, targetH, job) {
        const page = await doc.getPage(i + 1), base = page.getViewport({ scale: 1 });
        const scale = Math.max(0.2, targetH / base.height), vp = page.getViewport({ scale });
        if (nat.h && nat.h.doc) { const w = Math.round(vp.width), hh = Math.round(vp.height); if (L.nativePdf.sameShape(nat.h, i, w, hh)) { const nc = await L.nativePdf.render(nat.h, i, w, hh); if (nc) return nc; } }
        const t0 = performance.now();
        const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const task = page.render({ canvasContext: c.getContext('2d', { alpha: false }), viewport: vp, background: '#ffffff' }); if (job) job.task = task;
        try { await task.promise; } catch (e) { c.width = c.height = 1; throw e; } finally { if (job) job.task = null; }
        if (L.nativePdf) L.nativePdf.noteJs(performance.now() - t0);
        return c;
      },
      async text(i) {
        const page = await doc.getPage(i + 1), tc = await page.getTextContent(); let out = '';
        for (const it of tc.items) { out += it.str; out += it.hasEOL ? '\n' : ' '; }
        return out.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
      },
      /** word boxes of page i in page fractions: [{t, x, y, w, h, ln}] in reading order (used to select text in the 3D book) */
      async words(i) {
        if (!wordCache.has(i)) wordCache.set(i, (async () => {
          const page = await doc.getPage(i + 1), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent(), out = [], g = document.createElement('canvas').getContext('2d'); await pageFonts(page, tc); let ln = -1, lastY = null, lastH = 1;
          for (const it of tc.items) {
            if (!it.str || !it.str.trim()) continue; const m = it.transform, v = vp.transform;
            const a = v[0] * m[0] + v[2] * m[1], b = v[1] * m[0] + v[3] * m[1], c = v[0] * m[2] + v[2] * m[3], d = v[1] * m[2] + v[3] * m[3];
            const e = v[0] * m[4] + v[2] * m[5] + v[4], f = v[1] * m[4] + v[3] * m[5] + v[5];
            if (Math.abs(b) > Math.abs(a) * 0.2) continue; // rotated text is skipped
            const h = Math.hypot(c, d), wTot = (it.width || it.str.length * h * 0.5) * (vp.scale || 1), n = it.str.length;
            if (lastY === null || Math.abs(f - lastY) > Math.max(lastH, h) * 0.5) ln++; lastY = f; lastH = h;
            // where a word begins inside its line: by the widths of the letters before it (3.1). Counting letters put the edge of a
            // highlight inside a word whenever narrow and wide letters were mixed. pdf.js registers the book's own font under it.fontName.
            const fam = (tc.styles && tc.styles[it.fontName] && tc.styles[it.fontName].fontFamily) || 'serif'; g.font = `100px "${it.fontName}", ${fam}`; const full = g.measureText(it.str).width;
            const at = (k) => (full > 0 ? g.measureText(it.str.slice(0, k)).width / full : k / n), re = /\S+/g; let mt;
            while ((mt = re.exec(it.str))) {
              const x0 = e + wTot * at(mt.index), x1 = e + wTot * at(mt.index + mt[0].length);
              out.push({ t: mt[0], x: x0 / vp.width, y: (f - h * 0.84) / vp.height, w: (x1 - x0) / vp.width, h: (h * 1.06) / vp.height, ln });
            }
          }
          return out;
        })().catch(() => []));
        return wordCache.get(i);
      },
      /** the book let go of page i: pdf.js may drop what it decoded for it (a scanned page holds a full-size picture) */
      release(i) { doc.getPage(i + 1).then((pg) => pg.cleanup()).catch(() => {}); },
      async meta() { try { const m = await doc.getMetadata(); return m && m.info ? m.info : {}; } catch (e) { return {}; } },
      async close() { nat.closed = true; if (nat.h && L.nativePdf) L.nativePdf.close(nat.h); nat.h = null; try { await doc.destroy(); } catch (e) { /* ignore */ } },
    };
  }

  const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }), T = (en, tr) => (L.i18n ? L.i18n.t(en, tr) : en);
  /** a comic archive: its pictures in natural order, each read from the file when it is drawn */
  async function openCbz(blob, zip) {
    zip = zip || await L.zipfs.open(blob);
    const names = zip.names.filter((n) => /\.(jpe?g|jpe|jfif|png|webp|gif|bmp|avif)$/i.test(n) && !/(^|\/)\./.test(n)).sort(natural);
    if (!names.length) throw new Error(T('No images found in this archive.', 'Bu arşivde resim bulunamadı.'));
    const sizes = new Map(), decode = async (n, maxW) => { const b = await zip.blob(n); if (maxW) try { return await createImageBitmap(b, { resizeWidth: maxW, resizeQuality: 'high' }); } catch (e) { /* no resize option */ } return createImageBitmap(b); };
    const size = async (i) => { if (!sizes.has(i)) { const n = names[i]; let s = null; try { s = L.epub._test.imgSize(await zip.head(n, 65536)) || L.epub._test.imgSize(await zip.bytes(n)); if (!s) { const b = await decode(n); s = [b.width, b.height]; b.close && b.close(); } } catch (e) { s = null; } sizes.set(i, s); } return sizes.get(i); };
    const look = []; for (let k = 0; k < Math.min(names.length, 9); k++) { const s = await size(Math.floor(k * names.length / Math.min(names.length, 9))); if (s) look.push(s[0] / s[1]); }
    if (!look.length) throw new Error(T('The pictures of this comic could not be read. The file is probably damaged.', 'Bu çizgi romanın resimleri okunamadı. Dosya büyük olasılıkla bozuk.'));
    look.sort((a, b) => a - b); const tall = look.filter((a) => a <= 1.05), pick = tall.length ? tall : look, aspect = Math.max(0.5, Math.min(1.5, pick[pick.length >> 1]));
    let rtl = false; try { rtl = /<Manga>\s*YesAndRightToLeft/i.test(await zip.text('ComicInfo.xml')); } catch (e) { /* no comic info */ }
    const broken = [];
    return {
      type: 'cbz', comic: true, count: names.length, aspect, rtl, broken, recovered: zip.recovered, cut: zip.recovered,
      async plate(i) { const s = await size(i); return s ? { size: s, blob: () => zip.blob(names[i]), bitmap: (maxW) => decode(names[i], s[0] > maxW ? maxW : 0) } : null; },
      async render(i, targetH) {
        const s = await size(i), c = document.createElement('canvas'); c.height = Math.max(1, Math.round(targetH)); c.width = Math.max(1, Math.round(c.height * aspect));
        const g = c.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        let b = null; if (s) try { const w = Math.round(s[0] * Math.min(c.width / s[0], c.height / s[1])); b = await decode(names[i], w < s[0] * 0.8 ? Math.max(1, w) : 0); } catch (e) { b = null; }
        if (!b) { if (!broken.includes(names[i])) broken.push(names[i]); g.fillStyle = '#7a7264'; g.textAlign = 'center'; g.font = `${Math.round(c.height * 0.026)}px system-ui, sans-serif`; g.fillText(T('This page is damaged in the file', 'Bu sayfa dosyada bozuk'), c.width / 2, c.height / 2, c.width * 0.9); return c; }
        const k = Math.min(c.width / b.width, c.height / b.height), w = b.width * k, h = b.height * k; g.drawImage(b, (c.width - w) / 2, (c.height - h) / 2, w, h); b.close && b.close(); return c;
      },
      async text() { return ''; },
      async words() { return []; },
      async close() {},
    };
  }

  L.openBook = async function (blob, name) {
    const isPdf = /\.pdf$/i.test(name || '') || blob.type === 'application/pdf';
    const head = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
    const sig = String.fromCharCode(...head);
    if (isPdf || sig.startsWith('%PDF')) return openPdf(blob);
    if (head[0] === 0x50 && head[1] === 0x4b && L.pgd && await L.pgd.sniff(blob)) return L.pgd.source(await L.pgd.open(blob));   // 4.0: a Pagae document
    if (head[0] === 0x50 && head[1] === 0x4b) { const zip = await L.zipfs.open(blob); if (L.epub) { const ep = await L.epub.detect(blob, zip); if (ep) return ep; } if (L.nb) { const nb = await L.nb.detect(blob); if (nb) return nb; } if (L.album) { const a = await L.album.detect(blob); if (a) return a; } if (L.officeFormats && zip.has('[Content_Types].xml')) { const o = await L.officeFormats.detect(blob, name); if (o) return o; } return openCbz(blob, zip); }
    if (sig.startsWith('Rar!') || sig.startsWith('7z\xbc\xaf')) throw new Error(T('RAR and 7z comics (CBR, CB7) cannot be opened. Convert the file to CBZ or EPUB and add it again.', 'RAR ve 7z çizgi romanlar (CBR, CB7) açılamıyor. Dosyayı CBZ ya da EPUB yapıp yeniden ekle.'));
    if (head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0) throw new Error(T('This is an old Office file (.doc, .xls or .ppt). Save it as .docx, .xlsx or .pptx, or as PDF, and open it again.', 'Bu eski bir Office dosyası (.doc, .xls ya da .ppt). .docx, .xlsx, .pptx ya da PDF olarak kaydedip yeniden aç.'));
    const e = new Error(T('Unsupported file. Use PAGAE, PDF, EPUB, CBZ, DOCX, XLSX or PPTX.', 'Bu dosya türü desteklenmiyor. PAGAE, PDF, EPUB, CBZ, DOCX, XLSX ya da PPTX kullan.')); e.unsupported = true; throw e;
  };
})();
