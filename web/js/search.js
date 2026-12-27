/* Full-text search over a pdf.js document + outline / page-label helpers.
 * The per-page text is cached as items (one per text-layer span) so matches can be mapped back to the spans on screen. */
(function () {
  'use strict';
  const L = (window.Lumen = window.Lumen || {});

  class PdfSearch {
    constructor(doc) { this.doc = doc; this.cache = new Map(); this.gen = 0; }
    /** text of page i: { text, starts[] (offset of every non-empty item), n } */
    async page(i) {
      if (this.cache.has(i)) return this.cache.get(i);
      const pg = await this.doc.getPage(i + 1), tc = await pg.getTextContent({ includeMarkedContent: false });
      let text = ''; const starts = [];
      for (const it of tc.items) {
        if (typeof it.str !== 'string' || !it.str.length) continue;
        starts.push(text.length); text += it.str; if (it.hasEOL) text += ' ';
      }
      const r = { text, starts, n: starts.length }; this.cache.set(i, r); return r;
    }
    static regex(q, o) {
      const esc = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+').replace(/i\u0307|[iıIİ]/g, (c) => (o.cs ? c : '(?:i\u0307|[iıIİ])')); if (!esc) return null;   // letter case in Turkish: İ is the capital of i, I of ı
      const src = o.word ? `(?<![\\p{L}\\p{N}_])${esc}(?![\\p{L}\\p{N}_])` : esc;
      try { return new RegExp(src, 'gu' + (o.cs ? '' : 'i')); } catch (e) { return null; }
    }
    /** search the given pages (default: all). onProgress({done,total,found}); returns matches [{page, start, len, snippet}] (max 600) */
    async run(query, opts = {}, onProgress = null, pages = null) {
      const gen = ++this.gen, re = PdfSearch.regex(query, opts); if (!re) return [];
      const list = pages || Array.from({ length: this.doc.numPages }, (_, i) => i), out = []; let done = 0;
      for (const i of list) {
        if (gen !== this.gen) return null; // superseded by a newer search
        let t; try { t = await this.page(i); } catch (e) { t = { text: '', starts: [], n: 0 }; }
        re.lastIndex = 0; let m;
        while ((m = re.exec(t.text)) && out.length < 600) {
          if (!m[0].length) { re.lastIndex++; continue; }
          const a = Math.max(0, m.index - 36), b = Math.min(t.text.length, m.index + m[0].length + 56);
          out.push({ page: i, start: m.index, len: m[0].length, snippet: { pre: (a > 0 ? '…' : '') + t.text.slice(a, m.index), hit: m[0], post: t.text.slice(m.index + m[0].length, b) + (b < t.text.length ? '…' : '') } });
        }
        done++; if (onProgress && (done % 4 === 0 || done === list.length)) onProgress({ done, total: list.length, found: out.length });
        if (done % 6 === 0) await new Promise((r) => setTimeout(r, 0));
        if (out.length >= 600) break;
      }
      return gen === this.gen ? out : null;
    }
    cancel() { this.gen++; }
    /** true when the document has (almost) no extractable text -> scanned pages */
    async hasText(sample = 6) {
      const n = this.doc.numPages, idx = [...new Set(Array.from({ length: Math.min(sample, n) }, (_, k) => Math.floor(k * n / Math.min(sample, n))))];
      let chars = 0; for (const i of idx) { try { chars += (await this.page(i)).text.trim().length; } catch (e) { /* ignore */ } }
      return chars > 40;
    }
  }

  /** flattened outline: [{title, page, depth}] (page may be -1 when a destination cannot be resolved) */
  async function loadOutline(doc) {
    let tree = null; try { tree = await doc.getOutline(); } catch (e) { /* none */ }
    if (!tree || !tree.length) return [];
    const out = [];
    async function pageOf(dest) {
      try {
        let d = dest; if (typeof d === 'string') d = await doc.getDestination(d); if (!Array.isArray(d)) return -1;
        const ref = d[0]; if (typeof ref === 'object' && ref !== null) return await doc.getPageIndex(ref);
        return Number.isInteger(ref) ? ref : -1;
      } catch (e) { return -1; }
    }
    async function walk(items, depth) {
      for (const it of items) {
        if (out.length > 2000) return;
        out.push({ title: (it.title || '').trim() || '(untitled)', page: await pageOf(it.dest), depth, url: it.url || null });
        if (it.items && it.items.length) await walk(it.items, depth + 1);
      }
    }
    await walk(tree, 0); return out;
  }
  async function loadLabels(doc) { try { return await doc.getPageLabels(); } catch (e) { return null; } }

  L.PdfSearch = PdfSearch; L.loadOutline = loadOutline; L.loadLabels = loadLabels;
})();
