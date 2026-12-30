/* Pagae 1.2 - library backup. Android cloud backup is switched off (books and notes never leave the phone on their own), so the
 * user moves a library with one file: Settings > Your library > Export library / Import backup.
 * The file is a plain zip: pagae-backup.json (book details, notes, decks, settings) + books/<id>.bin (optional). */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr);
  const MARK = 'pagae-backup.json';
  const msg = (t) => { $('bk-msg').textContent = t || ''; };
  const KEEP = ['pagae.efai.convs', 'pagae.comic', 'pagae.nbookAuto', 'pagae.tooluse', 'pagae.toollast'];   // never the sign-in or the keys of this phone
  const settings = () => { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && (k.startsWith('lumen.') || KEEP.includes(k))) o[k] = localStorage.getItem(k); } } catch (e) { /* ignore */ } return o; };
  let busy = false;
  async function exportLib() {
    if (busy) return; busy = true; const withFiles = $('bk-files').checked;
    try {
      await L.kv.ready; const all = await A.db.all(), books = all.filter((b) => !b.deleted), zip = new (await L.zip())(); let size = 0;
      const meta = books.map((b) => { const m = Object.assign({}, b); delete m.blob; m.hasFile = !!(withFiles && b.hasFile); return m; });
      zip.file(MARK, JSON.stringify({ v: 1, app: 'Pagae', at: new Date().toISOString(), books: meta, kv: L.kv.dump(), settings: settings() }));
      if (withFiles) for (const b of books) if (b.hasFile) { const full = await A.db.get(b.id); if (full && full.blob && full.blob.size) { zip.file('books/' + b.id + '.bin', full.blob); size += full.blob.size; } }
      msg(T(`Packing ${books.length} books…`, `${books.length} kitap paketleniyor…`));
      const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' }, (m) => msg(T(`Packing… ${Math.round(m.percent)}%`, `Paketleniyor… %${Math.round(m.percent)}`)));
      const day = new Date().toISOString().slice(0, 10);
      msg(T('Choose where to save it.', 'Nereye kaydedileceğini seç.'));
      await L.native.sendFile(blob, `Pagae-library-${day}.zip`, 'application/zip', 'save', (f) => msg(T(`Preparing… ${Math.round(f * 100)}%`, `Hazırlanıyor… %${Math.round(f * 100)}`)));
      msg(T(`Backup ready: ${books.length} books, ${(blob.size / 1048576).toFixed(1)} MB.`, `Yedek hazır: ${books.length} kitap, ${(blob.size / 1048576).toFixed(1)} MB.`));
    } catch (e) { msg(T('Export failed: {0}', 'Dışa aktarma başarısız: {0}').replace('{0}', () => e.message || e)); }
    busy = false;
  }
  async function importLib(file) {
    if (busy || !file) return; busy = true;
    try {
      msg(T('Reading the backup…', 'Yedek okunuyor…')); const zip = await (await L.zip()).loadAsync(file), j = zip.file(MARK);
      if (!j) throw new Error(T('This is not a Pagae backup file.', 'Bu bir Pagae yedek dosyası değil.'));
      const data = JSON.parse(await j.async('string')); if (!data || data.v !== 1 || !Array.isArray(data.books)) throw new Error(T('Unknown backup version.', 'Bilinmeyen yedek sürümü.'));
      const have = new Map((await A.db.all()).map((b) => [b.id, b])); let added = 0, kept = 0, missing = 0;
      for (const m of data.books) {
        const f = zip.file('books/' + m.id + '.bin'), cur = have.get(m.id);
        if (cur && cur.hasFile) { kept++; continue; } // never overwrite a book that is already here
        if (!f) { missing++; continue; }
        msg(T(`Restoring “${m.title}”…`, `“${m.title}” geri yükleniyor…`)); const blob = await f.async('blob'), rec = Object.assign({}, m, { blob }); delete rec.hasFile; await A.db.put(rec); added++;
      }
      await L.kv.ready; const kv = data.kv || {}; for (const k of Object.keys(kv)) if (L.kv.getItem(k) == null) L.kv.setItem(k, kv[k]); // existing notes win
      const st = data.settings || {}; for (const k of Object.keys(st)) { try { if (localStorage.getItem(k) == null) localStorage.setItem(k, st[k]); } catch (e) { /* ignore */ } }
      msg(T(`Imported ${added} books (${kept} were already here${missing ? `, ${missing} without a file` : ''}). Restarting…`, `${added} kitap içe aktarıldı (${kept} zaten vardı${missing ? `, ${missing} dosyasız` : ''}). Yeniden başlatılıyor…`));
      setTimeout(() => location.reload(), 1600);
    } catch (e) { msg(T('Import failed: {0}', 'İçe aktarma başarısız: {0}').replace('{0}', () => e.message || e)); }
    busy = false;
  }
  // 5.1: whether the phone's own second copy (vault.js) is complete
  { const d = $('sg-lib'), p = $('vt-line'); if (d && p) d.addEventListener('toggle', async () => { if (!d.open || !L.vault) return; const t = L.vault.line(await L.vault.status()); p.textContent = t; p.classList.toggle('hidden', !t); }); }
  $('bk-export').onclick = exportLib;
  $('bk-import').onclick = () => $('bk-file').click();
  $('bk-file').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; importLib(f); };
  L.backup = { exportLib, importLib };
})();
