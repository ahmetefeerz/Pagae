/* Pagae 1.2 - small helpers around the Android bridge (LumenNative):
 *  - L.native.sendFile(blob, name, mime, action): share / print / save a file of any size. The bytes go over in 768 KB base64
 *    chunks into a cache file, so a 100 MB PDF never becomes one giant string in memory.
 *  - L.native.openUrl(url): web links open in the phone's browser, never inside the app (the bridge stays private).
 * In a normal browser (desktop build, tests) it falls back to the Web Share API or a download. */
(function () {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), N = () => window.LumenNative;
  if (L.i18n) L.i18n.first();
  L.VERSION = '4.8.0';
  const CHUNK = 768 * 1024; // multiple of 3, so every chunk is clean base64
  const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  async function sendFile(blob, name, mime, action = 'share', onProgress) {
    const n = N();
    if (n && n.fileBegin) {
      if (!blob || !blob.size) throw new Error('The file is empty.');            // never hand an empty file to Android (0 KB shares)
      const id = n.fileBegin(name); if (!id) throw new Error('Could not prepare the file.');
      for (let o = 0; o < blob.size; o += CHUNK) {
        const ok = n.fileChunk(id, b64(await blob.slice(o, o + CHUNK).arrayBuffer())); if (!ok) throw new Error('Not enough space to prepare the file.');
        if (onProgress) onProgress(Math.min(1, (o + CHUNK) / blob.size)); if ((o / CHUNK) % 8 === 7) await new Promise((r) => setTimeout(r, 0));
      }
      if (n.fileSize && n.fileSize(id) !== blob.size) throw new Error('The file was not written completely. Try again.');   // every byte arrived
      n.fileEnd(id, mime || 'application/octet-stream', action); return true;
    }
    if (action === 'print') { const u = URL.createObjectURL(blob), w = window.open(u); if (w) setTimeout(() => { try { w.print(); } catch (e) { /* ignore */ } }, 800); return true; }
    try { const f = new File([blob], name, { type: mime }); if (action === 'share' && navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return true; } } catch (e) { if (e && e.name === 'AbortError') return false; }
    const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); return true;
  }
  /** several files in one Android share (ACTION_SEND_MULTIPLE), e.g. the photos of an album. files: [{ blob, name }] with unique names */
  async function sendFiles(files, mime, onProgress) {
    const n = N();
    if (n && n.fileBegin && n.filesEnd) {
      const ids = [];
      for (let k = 0; k < files.length; k++) {
        const f = files[k], id = n.fileBegin(f.name); if (!id) throw new Error('Could not prepare the file.');
        for (let o = 0; o < f.blob.size; o += CHUNK) { if (!n.fileChunk(id, b64(await f.blob.slice(o, o + CHUNK).arrayBuffer()))) throw new Error('Not enough space to prepare the file.'); await new Promise((r) => setTimeout(r, 0)); }
        if (!f.blob.size || (n.fileSize && n.fileSize(id) !== f.blob.size)) throw new Error('The file was not written completely. Try again.');
        ids.push(id); if (onProgress) onProgress((k + 1) / files.length);
      }
      n.filesEnd(JSON.stringify(ids), mime || '*/*'); return true;
    }
    try { const fs = files.map((f) => new File([f.blob], f.name, { type: f.blob.type || mime })); if (navigator.canShare && navigator.canShare({ files: fs })) { await navigator.share({ files: fs }); return true; } } catch (e) { if (e && e.name === 'AbortError') return false; }
    for (const f of files) await sendFile(f.blob, f.name, f.blob.type || mime, 'save'); return true;
  }
  function openUrl(url) {
    const u = String(url || ''); if (!/^(https?:|mailto:)/i.test(u)) return false;
    const n = N(); if (n && n.openUrl) { n.openUrl(u); return true; }
    const w = window.__pagaeOpen ? window.__pagaeOpen.call(window, u, '_blank', 'noopener') : null; return !!w;
  }
  // every window.open in the app goes to the system browser on Android
  window.__pagaeOpen = window.open;
  window.open = function (url, target, features) { if (N() && N().openUrl) { openUrl(url); return null; } return window.__pagaeOpen.call(window, url, target, features); };
  L.native = { sendFile, sendFiles, openUrl, get android() { return !!(N() && N().fileBegin); } };
})();
