/* Lumen 0.9 - Focus mode and reading statistics. Everything stays on this device. Time is counted only while you are actually
 * reading (touching, scrolling, turning pages, auto-scroll or read aloud) - an open page alone is never counted as reading. */
(function () {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), esc = A.esc;
  const chain = (name, fn) => { const o = A.hooks[name]; A.hooks[name] = (...a) => { if (o) o(...a); fn(...a); }; };
  const IDLE = 90 * 1000, KEY = 'stats.v1', SET = 'stats.set';
  const dayKey = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const mins = (s) => (s < 60 ? Math.max(0, Math.round(s)) + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : Math.floor(s / 3600) + ' h ' + Math.round((s % 3600) / 60) + ' min');
  const mm = (s) => String(Math.floor(Math.max(0, s) / 60)).padStart(2, '0') + ':' + String(Math.max(0, Math.floor(s % 60))).padStart(2, '0');

  let db = A.store.get(KEY, null); if (!db || typeof db !== 'object') db = {}; db.days = db.days || {}; db.sessions = db.sessions || []; db.books = db.books || {};
  let S = Object.assign({ on: true, goalMin: 20, goalPages: 0, focusMin: 25, breakMin: 5 }, A.store.get(SET, {}));
  const saveSet = () => A.store.set(SET, S);
  const persist = () => { try { A.store.set(KEY, db); } catch (e) { /* storage full: stats are best effort */ } };
  // a session that was cut off (app killed) is kept
  if (db.live && db.live.act >= 10) { db.sessions.push(Object.assign({}, db.live, { end: db.live.last || db.live.start })); } db.live = null; db.sessions = db.sessions.slice(-400); persist();

  // ------------------------------------------------------------------ tracking
  let sess = null, rec = null, lastAct = 0, lastPage = -1, seen = null, saveAt = 0, timer = 0;
  const pageNow = () => {
    if (L.reflow && L.reflow.isOpen()) return L.reflow.page();
    if (A.mode === 'viewer' && A.viewer) return A.viewer.current || 0;
    if (A.reader) { const v = A.reader.visiblePages(); return v && v.length ? v[0] : 0; } return 0;
  };
  const touch = () => { lastAct = Date.now(); };
  for (const ev of ['pointerdown', 'touchstart', 'keydown', 'wheel']) document.addEventListener(ev, touch, { passive: true, capture: true });
  document.addEventListener('scroll', touch, { passive: true, capture: true });
  const bookRec = () => { let b = db.books[rec.id]; if (!b) b = db.books[rec.id] = { t: rec.title, n: rec.count || 0, far: 0, pg: {} }; b.t = rec.title; b.n = rec.count || b.n; return b; };
  const dayRec = () => { const k = dayKey(); return db.days[k] || (db.days[k] = { sec: 0, pages: 0 }); };

  function start(r) {
    rec = r; if (!S.on) { sess = null; return; }
    sess = { id: 's' + Date.now().toString(36), book: r.id, title: r.title, start: Date.now(), act: 0, pages: 0, focus: false, last: Date.now() }; seen = new Set(); lastPage = -1; touch();
    clearInterval(timer); timer = setInterval(tick, 1000);
  }
  function finish() {
    if (!fc) { clearInterval(timer); timer = 0; }
    if (sess && sess.act >= 10) { sess.end = Date.now(); db.sessions.push(sess); db.sessions = db.sessions.slice(-400); }
    sess = null; db.live = null; persist(); rec = null;
  }
  function visit(p) {
    const b = bookRec(), e = b.pg[p] || (b.pg[p] = [0, 0]); e[0]++; b.far = Math.max(b.far, p + 1);
    if (!seen.has(p)) { seen.add(p); sess.pages++; dayRec().pages++; checkGoal(); }
  }
  function tick() {
    const now = Date.now(); if (fc) focusTick(now);
    if (!S.on || !sess || !rec) return;
    const active = !document.hidden && (now - lastAct < IDLE || (L.reflow && L.reflow.busy && L.reflow.busy()));
    const pg = pageNow(); if (pg !== lastPage) { if (active) { visit(pg); } lastPage = pg; touch(); }
    if (active) {
      sess.act++; sess.last = now; dayRec().sec++; const e = bookRec().pg[pg]; if (e) e[1]++; checkGoal();
    }
    if (now - saveAt > 15000) { saveAt = now; db.live = sess; persist(); }
  }
  function checkGoal() {
    const d = dayRec(); if (d.hit) return;
    if (S.goalMin > 0 && d.sec >= S.goalMin * 60) { d.hit = 1; A.toast('Daily reading goal reached: ' + S.goalMin + ' min. Well done.'); }
    else if (S.goalMin === 0 && S.goalPages > 0 && d.pages >= S.goalPages) { d.hit = 1; A.toast('Daily page goal reached.'); }
  }
  chain('opened', (s, r) => { if (sess) finish(); start(r); });
  chain('closed', () => { endFocus(true); if (sess) finish(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && sess) { db.live = sess; persist(); } });
  window.addEventListener('pagehide', () => { if (sess) { db.live = sess; persist(); } });

  // ------------------------------------------------------------------ focus mode
  let fc = null; // { state:'run'|'pause'|'break'|'done', end:ms, left:s, len:s }
  const hud = () => $('fc-hud');
  function setAwake(on) { try { window.LumenNative && window.LumenNative.keepAwake(on); } catch (e) { /* not in the app */ } }
  function startFocus(min) {
    if (!rec) return; if (!sess) { start(rec); }
    if (sess) sess.focus = true; if (!timer) timer = setInterval(tick, 1000); fc = { state: 'run', len: min * 60, left: min * 60, at: Date.now() };
    document.body.classList.add('focus'); hud().classList.remove('hidden'); setAwake(true); $('fc-sheet').classList.add('hidden'); drawHud();
  }
  function endFocus(silent) {
    if (!fc) return; fc = null; document.body.classList.remove('focus'); hud().classList.add('hidden'); $('fc-sheet').classList.add('hidden');
    if (L.applyAwake) L.applyAwake();
    if (!silent) A.toast('Focus session ended.');
  }
  function focusTick(now) {
    if (!fc) return; const dt = (now - fc.at) / 1000; fc.at = now;
    if (fc.state === 'run' || fc.state === 'break') fc.left -= dt;
    if (fc.left <= 0 && (fc.state === 'run' || fc.state === 'break')) {
      if (fc.state === 'run') { fc.state = 'done'; showSheet('break-due'); } else { fc.state = 'done'; showSheet('break-over'); }
    }
    drawHud();
  }
  function drawHud() {
    if (!fc) return; const frac = fc.len ? Math.max(0, Math.min(1, fc.left / fc.len)) : 0;
    $('fc-time').textContent = fc.state === 'done' ? 'Time' : mm(fc.left);
    $('fc-lab').textContent = fc.state === 'break' ? 'Break' : fc.state === 'pause' ? 'Paused' : fc.state === 'done' ? '' : 'Focus';
    $('fc-arc').style.strokeDashoffset = String(100 * (1 - frac)); hud().classList.toggle('brk', fc.state === 'break');
  }
  function showSheet(kind) {
    const sh = $('fc-sheet'), t = $('fc-title'), p = $('fc-text'), box = $('fc-actions'); sh.classList.remove('hidden'); box.innerHTML = '';
    const btn = (label, cls, fn) => { const b = document.createElement('button'); b.className = 'btn ' + cls; b.textContent = label; b.onclick = fn; box.appendChild(b); return b; };
    $('fc-chips').classList.toggle('hidden', kind !== 'start');
    if (kind === 'start') {
      t.textContent = 'Focus mode'; p.textContent = 'Full-screen reading with a timer. Everything else is hidden until the time is up. Reading time is counted only while you are really reading.';
      const chips = $('fc-chips'); chips.innerHTML = ''; for (const m of [15, 25, 45, 60]) { const c = document.createElement('button'); c.className = 'chip'; c.textContent = m + ' min'; c.setAttribute('aria-pressed', String(m === S.focusMin)); c.onclick = () => { S.focusMin = m; saveSet(); chips.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', String(x === c))); }; chips.appendChild(c); }
      btn('Start focusing', 'primary', () => startFocus(S.focusMin)); btn('Reading statistics', 'ghost', () => { sh.classList.add('hidden'); openStats(); });
    } else if (kind === 'running') {
      t.textContent = fc.state === 'break' ? 'On a break' : 'Focus session'; p.textContent = (fc.state === 'pause' ? 'Paused. ' : '') + mm(fc.left) + ' left.';
      btn(fc.state === 'pause' ? 'Resume' : 'Pause', 'primary', () => { if (fc.state === 'pause') { fc.state = 'run'; fc.at = Date.now(); } else if (fc.state === 'run') fc.state = 'pause'; sh.classList.add('hidden'); drawHud(); });
      btn('Add 5 minutes', 'ghost', () => { fc.left += 300; fc.len += 300; if (fc.state === 'done') fc.state = 'run'; sh.classList.add('hidden'); drawHud(); });
      btn('End focus mode', 'ghost', () => endFocus(false)); btn('Back to reading', 'ghost', () => sh.classList.add('hidden'));
    } else if (kind === 'break-due') {
      t.textContent = 'Time for a break'; p.textContent = `You focused for ${Math.round(fc.len / 60)} minutes. Rest your eyes for ${S.breakMin} minutes: look far away, stretch, drink some water.`;
      btn('Start a ' + S.breakMin + ' minute break', 'primary', () => { fc.state = 'break'; fc.len = S.breakMin * 60; fc.left = fc.len; fc.at = Date.now(); sh.classList.add('hidden'); drawHud(); });
      btn('Keep reading 10 more minutes', 'ghost', () => { fc.state = 'run'; fc.len = 600; fc.left = 600; fc.at = Date.now(); sh.classList.add('hidden'); drawHud(); }); btn('End focus mode', 'ghost', () => endFocus(false));
    } else if (kind === 'break-over') {
      t.textContent = 'Break is over'; p.textContent = 'Ready for another focus session?';
      btn('Focus for ' + S.focusMin + ' minutes', 'primary', () => { fc.state = 'run'; fc.len = S.focusMin * 60; fc.left = fc.len; fc.at = Date.now(); sh.classList.add('hidden'); drawHud(); }); btn('End focus mode', 'ghost', () => endFocus(false));
    }
  }
  $('o-focus').onclick = () => { if (!rec) return; $('opts-sheet').classList.add('hidden'); if (fc) showSheet('running'); else showSheet('start'); };
  $('fc-hud').onclick = () => showSheet('running');
  $('fc-close').onclick = () => $('fc-sheet').classList.add('hidden');
  $('fc-sheet').addEventListener('click', (e) => { if (e.target === $('fc-sheet')) $('fc-sheet').classList.add('hidden'); });

  // ------------------------------------------------------------------ statistics screen
  let tab = 'over';
  const totalDays = (n) => { const out = []; for (let i = n - 1; i >= 0; i--) { const t = new Date(); t.setDate(t.getDate() - i); const k = dayKey(t.getTime()); out.push({ k, d: t, sec: (db.days[k] || {}).sec || 0, pages: (db.days[k] || {}).pages || 0 }); } return out; };
  function streak() { let n = 0; const t = new Date(); if (((db.days[dayKey(t.getTime())] || {}).sec || 0) < 120) t.setDate(t.getDate() - 1); for (;;) { if (((db.days[dayKey(t.getTime())] || {}).sec || 0) >= 120) { n++; t.setDate(t.getDate() - 1); } else break; if (n > 3650) break; } return n; }
  function ring(frac, big, small) {
    const f = Math.max(0, Math.min(1, frac)); return `<div class="st-ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" class="trk"/><circle cx="60" cy="60" r="50" class="val" pathLength="100" style="stroke-dasharray:${(f * 100).toFixed(1)} 100"/></svg><div><b>${big}</b><span>${small}</span></div></div>`;
  }
  function bars(days) {
    const max = Math.max(S.goalMin * 60 || 0, ...days.map((d) => d.sec), 600), W = 300, H = 110, bw = W / days.length;
    const g = S.goalMin ? `<line x1="0" x2="${W}" y1="${(H - 16 - (S.goalMin * 60 / max) * (H - 28)).toFixed(1)}" y2="${(H - 16 - (S.goalMin * 60 / max) * (H - 28)).toFixed(1)}" class="goal"/>` : '';
    const b = days.map((d, i) => { const h = Math.max(d.sec ? 3 : 0, (d.sec / max) * (H - 28)); return `<rect x="${(i * bw + bw * 0.16).toFixed(1)}" y="${(H - 16 - h).toFixed(1)}" width="${(bw * 0.68).toFixed(1)}" height="${h.toFixed(1)}" rx="3" class="${i === days.length - 1 ? 'today' : ''}"><title>${d.k}: ${mins(d.sec)}</title></rect>`; }).join('');
    const lab = days.map((d, i) => (days.length <= 14 || i % 2 === 0 ? `<text x="${(i * bw + bw / 2).toFixed(1)}" y="${H - 3}" text-anchor="middle">${'SMTWTFS'[d.d.getDay()]}</text>` : '')).join('');
    return `<svg class="st-bars" viewBox="0 0 ${W} ${H}" role="img" aria-label="Minutes read per day">${g}${b}${lab}</svg>`;
  }
  function overview() {
    const days = totalDays(14), today = days[days.length - 1], week = days.slice(-7).reduce((n, d) => n + d.sec, 0), act = days.filter((d) => d.sec > 0).length;
    const frac = S.goalMin ? today.sec / (S.goalMin * 60) : (S.goalPages ? today.pages / S.goalPages : 0);
    const bk = Object.entries(db.books).filter(([, b]) => b.n).sort((a, b) => (b[1].far / b[1].n) - (a[1].far / a[1].n)).slice(0, 6);
    const done = Object.values(db.books).filter((b) => b.n && b.far >= b.n * 0.95).length;
    const ses = db.sessions.slice(-8).reverse();
    return `<div class="st-top">${ring(frac, mins(today.sec), S.goalMin ? 'of ' + S.goalMin + ' min today' : 'read today')}<div class="st-kpis"><div><b>${streak()}</b><span>day streak</span></div><div><b>${today.pages}</b><span>pages today</span></div><div><b>${mins(week)}</b><span>this week</span></div></div></div>
      <h3>Last 14 days</h3>${bars(days)}<p class="note">${act} of the last 14 days with reading. A streak day needs at least 2 minutes of real reading.</p>
      <h3>Books</h3>${bk.length ? bk.map(([id, b]) => `<div class="st-book"><span>${esc(b.t)}</span><i><u style="width:${Math.min(100, Math.round(b.far / b.n * 100))}%"></u></i><em>${Math.min(100, Math.round(b.far / b.n * 100))}%</em></div>`).join('') : '<p class="note">Read a book to see your progress here.</p>'}
      <p class="note">${done} finished (furthest page reached, not proof of reading).</p>
      <h3>Recent sessions</h3>${ses.length ? ses.map((s) => `<div class="st-row"><div><b>${esc(s.title)}</b><span>${new Date(s.start).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} · ${new Date(s.start).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}${s.focus ? ' · Focus' : ''}</span></div><div class="r">${mins(s.act)}<span>${esc(L.i18n.t('Pages: {0}', '{0} sayfa').replace('{0}', s.pages))}</span></div></div>`).join('') : '<p class="note">No sessions yet.</p>'}`;
  }
  function thisBook() {
    if (!rec) return '<p class="note">Open a book, then come back here to see which of its pages you read most.</p>';
    const b = db.books[rec.id], n = rec.count || (b && b.n) || 0; if (!b || !n) return '<p class="note">No reading time recorded for this book yet.</p>';
    const pg = b.pg, ann = new Set(A.annots ? A.annots.all().map((a) => a.page) : []), maxT = Math.max(1, ...Object.values(pg).map((e) => e[1])), bin = Math.max(1, Math.ceil(n / 400)), cells = [];
    for (let i = 0; i < n; i += bin) { let t = 0, v = 0, an = false; for (let k = i; k < Math.min(n, i + bin); k++) { const e = pg[k]; if (e) { t += e[1]; v += e[0]; } if (ann.has(k)) an = true; } const a = t ? 0.18 + 0.82 * Math.sqrt(t / (maxT * bin)) : 0; cells.push(`<button class="hm${v ? ' v' : ''}${an ? ' an' : ''}" data-p="${i}" style="--a:${a.toFixed(2)}" aria-label="${esc(L.i18n.t('Page {0}', 'Sayfa {0}').replace('{0}', i + 1))}: ${mins(t)}, ${esc(L.i18n.t('Visits: {0}', '{0} kez açıldı').replace('{0}', v))}${an ? ', ' + esc(L.i18n.t('has notes or highlights', 'not ya da vurgu var')) : ''}"></button>`); }
    const rows = Object.entries(pg).map(([p, e]) => ({ p: +p, v: e[0], t: e[1] })), top = (arr, f) => arr.filter(f).slice(0, 5);
    const li = (r) => `<button class="st-li" data-p="${r.p}"><b>Page ${r.p + 1}</b><span>${esc(L.i18n.t('Visits: {0}', '{0} kez açıldı').replace('{0}', r.v))} · ${mins(r.t)}</span></button>`;
    const byV = rows.slice().sort((a, c) => c.v - a.v || c.t - a.t), byT = rows.slice().sort((a, c) => c.t - a.t), rev = rows.filter((r) => r.v >= 2).sort((a, c) => c.v - a.v);
    const tot = rows.reduce((s, r) => s + r.t, 0);
    return `<p class="note" style="margin-top:0">${mins(tot)} read · furthest page ${b.far} of ${n} (${Math.min(100, Math.round(b.far / n * 100))}%)</p>
      <div class="hm-grid" role="group" aria-label="Page heatmap">${cells.join('')}</div>
      <p class="note"><span class="lg a"></span> more time <span class="lg b"></span> opened, little time <span class="lg c"></span> has highlights or notes. Tap a square to go to that page${bin > 1 ? ` (each square is ${bin} pages)` : ''}.</p>
      <h3>Most time</h3>${byT.slice(0, 5).map(li).join('') || '<p class="note">Nothing yet.</p>'}
      <h3>Revisited pages</h3>${top(rev, () => true).map(li).join('') || '<p class="note">You have not returned to any page yet.</p>'}
      <h3>Most visits</h3>${byV.slice(0, 5).map(li).join('') || '<p class="note">Nothing yet.</p>'}
      <button id="st-del-book" class="btn ghost">Delete this book's reading history</button>`;
  }
  function settingsTab() {
    return `<label class="row switch"><div><strong>Track reading statistics</strong><p>Stored only on this phone. Turn off to stop recording.</p></div><input id="st-on" type="checkbox" ${S.on ? 'checked' : ''}></label>
      <label class="row rng"><span>Daily goal</span><input id="st-goal" type="range" min="0" max="180" step="5" value="${S.goalMin}"><b id="st-goal-v">${S.goalMin ? S.goalMin + ' min' : 'Off'}</b></label>
      <label class="row rng"><span>Page target</span><input id="st-pg" type="range" min="0" max="100" step="5" value="${S.goalPages}"><b id="st-pg-v">${S.goalPages ? S.goalPages + ' pages' : 'Off'}</b></label>
      <label class="row rng"><span>Focus length</span><input id="st-fm" type="range" min="10" max="90" step="5" value="${S.focusMin}"><b id="st-fm-v">${S.focusMin} min</b></label>
      <label class="row rng"><span>Break length</span><input id="st-bm" type="range" min="3" max="20" step="1" value="${S.breakMin}"><b id="st-bm-v">${S.breakMin} min</b></label>
      <p class="note">The goal counts minutes of real reading. With the goal off, the page target is used.</p>
      <button id="st-del" class="btn ghost danger-t">Delete all reading history</button>`;
  }
  function renderStats() {
    const box = $('st-body'); box.innerHTML = tab === 'over' ? overview() : tab === 'book' ? thisBook() : settingsTab();
    document.querySelectorAll('#st-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    if (tab === 'set') {
      $('st-on').onchange = (e) => { S.on = e.target.checked; saveSet(); if (!S.on && sess) { clearInterval(timer); sess = null; } else if (S.on && rec && !sess) start(rec); };
      for (const [id, k, f] of [['st-goal', 'goalMin', (v) => (v ? v + ' min' : 'Off')], ['st-pg', 'goalPages', (v) => (v ? v + ' pages' : 'Off')], ['st-fm', 'focusMin', (v) => v + ' min'], ['st-bm', 'breakMin', (v) => v + ' min']]) $(id).oninput = (e) => { S[k] = Number(e.target.value); $(id + '-v').textContent = f(S[k]); saveSet(); };
      $('st-del').onclick = async () => { if (await L.confirmSheet('Delete all reading statistics, sessions and page history? Your books, highlights and notes are not touched.', 'Delete history')) { db = { days: {}, sessions: [], books: {}, live: null }; if (sess) { sess = Object.assign({}, sess, { act: 0, pages: 0 }); seen = new Set(); lastPage = -1; } persist(); renderStats(); A.toast('Reading history deleted.'); } };
    }
    if (tab === 'book' && $('st-del-book')) $('st-del-book').onclick = async () => { if (rec && await L.confirmSheet('Delete the reading history of this book?', 'Delete')) { delete db.books[rec.id]; db.sessions = db.sessions.filter((s) => s.book !== rec.id); persist(); renderStats(); } };
  }
  function openStats(t) { tab = t || tab; $('st-sheet').classList.remove('hidden'); renderStats(); }
  $('st-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; renderStats(); } });
  $('st-close').onclick = () => $('st-sheet').classList.add('hidden');
  $('st-sheet').addEventListener('click', (e) => { if (e.target === $('st-sheet')) $('st-close').onclick(); });
  $('st-body').addEventListener('click', (e) => {
    const b = e.target.closest('[data-p]'); if (!b || !rec) return; const p = Number(b.dataset.p); $('st-sheet').classList.add('hidden');
    try { if (L.reflow && L.reflow.isOpen()) L.reflow.close(); if (A.mode === 'viewer') A.viewer.goTo(p, true); else A.reader.goTo(p); } catch (err) { /* ignore */ }
  });
  $('o-stats').onclick = () => { $('opts-sheet').classList.add('hidden'); openStats(rec ? 'book' : 'over'); };
  $('btn-stats').onclick = () => openStats('over');

  L.focus = {
    get active() { return !!fc; },
    onBack() { if (fc && $('fc-sheet').classList.contains('hidden')) { showSheet('running'); return true; } return false; },
    openStats, data: () => db,
    /** reading time counted by a native screen (seconds, and seconds per page) added to today, the open book and the session */
    addTime(sec, pg) {
      sec = Math.floor(Number(sec) || 0); if (!S.on || !rec || sec <= 0) return 0; sec = Math.min(sec, 6 * 3600);
      dayRec().sec += sec; if (sess) { sess.act += sec; sess.last = Date.now(); } const b = bookRec();
      for (const k of Object.keys(pg || {})) { const p = Number(k), v = Math.floor(Number(pg[k]) || 0); if (!Number.isInteger(p) || p < 0 || p > 100000 || v <= 0) continue;
        if (sess && seen && !seen.has(p)) visit(p); const e = b.pg[p] || (b.pg[p] = [1, 0]); e[1] += Math.min(v, sec); b.far = Math.max(b.far, p + 1); }
      persist(); checkGoal(); return sec;
    }
  };
})();
