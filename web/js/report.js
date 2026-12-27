/* Pagae 2.0 - "Report" under every Efai answer (Google Play asks AI apps for an in-app way to flag an answer).
 * What is sent: the reason, the first 600 characters of the answer, the app version and the anonymous install id.
 * Not sent: the document, the question, or anything else. If the server cannot be reached the report waits on the phone
 * and goes out with the next one. */
(() => {
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr);
  const URL_ = 'https://lumen-efai-proxy-ahmetefeerz.vercel.app/api/report', QK = 'lumen.reports';
  let target = '';
  const queue = () => { try { return JSON.parse(localStorage.getItem(QK) || '[]'); } catch (e) { return []; } };
  const setQueue = (q) => { try { localStorage.setItem(QK, JSON.stringify(q.slice(-20))); } catch (e) { /* ignore */ } };
  async function flush() {
    const q = queue(); if (!q.length) return true; const left = [];
    for (const r of q) { try { const res = await fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(r) }); if (!res.ok && res.status !== 400) left.push(r); } catch (e) { left.push(r); } }
    setQueue(left); return !left.length;
  }
  const ICON = '<svg viewBox="0 0 24 24"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>';
  function decorate(root) { for (const m of root.querySelectorAll('.msg.bot:not(.err):not(.hello)')) { if (m.querySelector('.rep-btn') || m.querySelector('.efai-think') || !m.textContent.trim()) continue; const b = document.createElement('button'); b.className = 'rep-btn'; b.type = 'button'; b.innerHTML = ICON + '<span>' + A.esc(T('Report', 'Bildir')) + '</span>'; m.appendChild(b); } }
  const msgs = $('ch-msgs');
  if (msgs) { new MutationObserver(() => decorate(msgs)).observe(msgs, { childList: true, subtree: true }); msgs.addEventListener('click', (e) => { const b = e.target.closest('.rep-btn'); if (!b) return; const m = b.closest('.msg'), c = m.cloneNode(true); c.querySelectorAll('button').forEach((x) => x.remove()); target = c.textContent.trim().slice(0, 600); $('rep-sheet').classList.remove('hidden'); }); }
  { const eb = $('efai-body'), copy = $('efai-copy'); if (eb && copy && copy.parentNode) { const b = document.createElement('button'); b.className = 'btn ghost small'; b.id = 'efai-report'; b.textContent = T('Report', 'Bildir'); copy.parentNode.insertBefore(b, copy.nextSibling); b.onclick = () => { target = eb.innerText.trim().slice(0, 600); if (target) $('rep-sheet').classList.remove('hidden'); }; } }
  $('rep-close').onclick = () => $('rep-sheet').classList.add('hidden');
  $('rep-sheet').addEventListener('click', (e) => { if (e.target === $('rep-sheet')) $('rep-sheet').classList.add('hidden'); });
  $('rep-list').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return; $('rep-sheet').classList.add('hidden');
    const q = queue(); q.push({ reason: b.dataset.r, answer: target, v: L.VERSION || '', id: L.installId ? L.installId() : '', model: (A.efaiCfg && A.efaiCfg().mode) || '', at: new Date().toISOString() }); setQueue(q);
    const ok = await flush();
    A.toast(ok ? T('Thank you. Your report was sent.', 'Teşekkürler. Bildirimin gönderildi.') : T('Thank you. The report is saved and will be sent when the server is reachable.', 'Teşekkürler. Bildirim kaydedildi; sunucuya ulaşılınca gönderilecek.'), 3600);
  };
  const ob = window.__lumenBack; window.__lumenBack = () => { if (!$('rep-sheet').classList.contains('hidden')) { $('rep-sheet').classList.add('hidden'); return true; } return ob ? ob() : false; };
  /** the report sheet for an answer shown elsewhere (the Efai tab) */
  const open = (text) => { target = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 600); $('rep-sheet').classList.remove('hidden'); };
  L.report = { flush, queue, open };
})();
