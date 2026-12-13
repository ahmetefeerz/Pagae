/* Pagae 1.3: Efai question credits, rewarded ads, the library banner and voluntary support.
 * The balance lives on Pagae's server (see proxy_server/api/_credits.js): this file only shows it. A rewarded ad adds questions
 * when Google has told the server the ad was watched to the end; the app never adds them itself. */
(() => {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr), esc = A.esc;
  const API = 'https://lumen-efai-proxy-ahmetefeerz.vercel.app/api/credits', CACHE = 'lumen.credits', SEEN_GIFT = 'lumen.credits.giftSeen';
  const nat = () => window.LumenNative || null;
  const has = (fn) => { try { const n = nat(); return !!(n && typeof n[fn] === 'function'); } catch (e) { return false; } };

  // ---- the one place that decides which ads may show (a future Premium sets these, nothing else needs to change) -------
  /** Pagae 1.8: the app says whether this build shows ads at all (no ads with test units); older shells always did */
  const adsOn = () => { if (!has('adsOn')) return true; try { return !!nat().adsOn(); } catch (e) { return true; } };
  L.adPolicy = L.adPolicy || { banner: adsOn, rewarded: adsOn };

  // ---- ads (native AdMob; the web page only asks) ----------------------------------------------------------------------
  const pend = new Map(); let seq = 0;
  L.ads = {
    available: () => has('adsRewarded') && L.adPolicy.rewarded(),
    /** shows a rewarded ad: {status: 'earned' | 'closed' | 'noad' | 'failed' | 'unavailable'} */
    rewarded() {
      return new Promise((res) => {
        if (!has('adsRewarded')) return res({ status: 'unavailable' });
        const tok = 'r' + (++seq) + Date.now().toString(36); pend.set(tok, res);
        try { if (!nat().adsRewarded(tok, L.installId())) { pend.delete(tok); res({ status: 'unavailable' }); } } catch (e) { pend.delete(tok); res({ status: 'failed' }); }
      });
    },
    _done(tok, status, msg) { const r = pend.get(tok); if (r) { pend.delete(tok); r({ status, msg: msg || '' }); } },   // a second answer for one ad does nothing
    personal: (on) => { if (on === undefined) return has('adsPersonal') ? !!nat().adsPersonal(-1) : false; if (has('adsPersonal')) nat().adsPersonal(on ? 1 : 0); return on; },
    privacyNeeded: () => has('adsPrivacyNeeded') && !!nat().adsPrivacyNeeded(),
    privacy: () => { if (has('adsPrivacy')) nat().adsPrivacy(); },
  };

  // ---- credits ---------------------------------------------------------------------------------------------------------
  const C = { enabled: false, balance: null, gift: 0, earned: 0, used: 0, ads: 0, last: 0, since: 0, reward: 5 };
  try { Object.assign(C, JSON.parse(localStorage.getItem(CACHE) || '{}')); } catch (e) { /* first run */ }
  const subs = new Set();
  const emit = () => { try { localStorage.setItem(CACHE, JSON.stringify(C)); } catch (e) { /* full */ } paint(); for (const f of subs) { try { f(C); } catch (e) { /* a view went away */ } } };
  let inflight = null;
  function refresh() {
    if (inflight) return inflight;
    if (!nat()) return Promise.resolve(C);   // only the app's own page is answered by the server (its origin is checked)
    inflight = (async () => {
      try {
        const r = await fetch(API, { headers: { 'x-pagae-id': L.installId(), 'x-pagae-v': L.VERSION || '' } }); if (!r.ok) return C;
        const j = await r.json(); if (!j.enabled) { C.enabled = false; emit(); return C; }
        Object.assign(C, { enabled: true, balance: j.balance, gift: j.gift, earned: j.earned, used: j.used, ads: j.ads, last: j.last, since: j.since, reward: j.reward || 5 }); emit();
      } catch (e) { /* offline: the last known numbers stay */ } finally { inflight = null; }
      return C;
    })();
    return inflight;
  }
  /** the server said how many are left (header of an Efai answer) */
  function note(n) { const v = Number(n); if (!Number.isFinite(v) || n === null || n === '') return; const was = C.balance; C.enabled = true; C.balance = v; if (was !== null && v < was) C.used += was - v; emit(); }

  let earning = null;
  /** watch an ad for questions; resolves true when the server has added them */
  function earn() {
    if (earning) return earning;
    earning = (async () => {
      if (!L.ads.available()) { A.toast(T('Ads are available in the Play Store version of Pagae.', 'Reklamlar Pagae’nin Play Store sürümünde var.'), 3600); return false; }
      busy(true); const before = { ads: C.ads, bal: C.balance || 0 };
      try {
        const r = await L.ads.rewarded();
        if (r.status === 'closed') { A.toast(T('The ad was closed before the end, so no questions were added.', 'Reklam sonuna kadar izlenmediği için hak eklenmedi.'), 3600); return false; }
        if (r.status !== 'earned') { A.toast(r.status === 'noad' ? T('No ad is available right now. Please try again in a little while.', 'Şu an gösterilecek reklam yok. Biraz sonra tekrar dene.') : T('The ad could not be shown. Check your connection and try again.', 'Reklam gösterilemedi. Bağlantını kontrol edip tekrar dene.'), 3800); return false; }
        // Google tells the server; the questions count once the server has them (usually within a few seconds)
        busyText(T('Checking the reward…', 'Ödül doğrulanıyor…'));
        for (let k = 0; k < 18; k++) { await refresh(); if (C.ads > before.ads) { celebrate(C.balance - before.bal || C.reward, before.ads === 0); return true; } await new Promise((res) => setTimeout(res, 1500)); }
        A.toast(T('The reward is on its way: your questions will appear in a moment.', 'Ödülün yolda: hakların birazdan görünecek.'), 4200);
        late(before.ads); return false;
      } finally { busy(false); earning = null; }
    })();
    return earning;
  }
  function late(adsBefore) { let n = 0; const t = setInterval(async () => { await refresh(); if (C.ads > adsBefore) { clearInterval(t); celebrate(C.reward, adsBefore === 0); } else if (++n > 24) clearInterval(t); }, 5000); }
  /** the reward moment: the native little book (or a quiet web version), then the new count */
  function celebrate(n, first) {
    const shown = C.balance; if (has('rewardPlay')) { try { nat().rewardPlay(n, first ? 1 : 0, T('Efai questions earned', 'Efai Soru Hakkı Kazandın'), A.store && A.store.get('sound', true) === false ? 0 : 1); } catch (e) { /* the count still updates */ } }
    else A.toast('+' + n + ' ' + T('Efai questions earned', 'Efai Soru Hakkı Kazandın'), 3000);
    for (const el of document.querySelectorAll('.cr-pill b')) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
    paint(shown);
  }
  L.creditsRewardShown = () => paint();   // native: the animation ended

  // ---- views -----------------------------------------------------------------------------------------------------------
  const giftOpen = () => C.enabled && C.gift > 0 && C.earned === 0 && C.used < C.gift;
  const label = () => T('EFAI QUESTIONS', 'EFAI SORU HAKKI');
  function pill() {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'cr-pill hidden'; b.onclick = () => open();
    b.innerHTML = '<span class="cr-l"></span><b></b><i class="cr-gift hidden" aria-hidden="true">' + GIFT_SVG + '</i>'; return b;
  }
  const GIFT_SVG = '<svg viewBox="0 0 24 24"><path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1.5-3-5-3-5-1s3 1 5 1zm0 0c1.5-3 5-3 5-1s-3 1-5 1z"/></svg>';
  function paint() {
    for (const b of document.querySelectorAll('.cr-pill')) {
      b.classList.toggle('hidden', !C.enabled || C.balance === null);
      if (!C.enabled || C.balance === null) continue;
      b.querySelector('.cr-l').textContent = label() + ':'; b.querySelector('b').textContent = String(C.balance);
      b.classList.toggle('low', C.balance > 0 && C.balance <= 1); b.classList.toggle('zero', C.balance <= 0);
      b.querySelector('.cr-gift').classList.toggle('hidden', !giftOpen());
      b.setAttribute('aria-label', label() + ': ' + C.balance + (giftOpen() ? ' (' + T('welcome gift', 'hoş geldin hediyesi') + ')' : ''));
    }
    for (const el of document.querySelectorAll('.cr-out')) el.classList.toggle('hidden', !C.enabled || C.balance > 0);
    if (!$('cr-sheet').classList.contains('hidden')) fillSheet();
    const pr = $('pf-credits-n'); if (pr) pr.textContent = C.enabled && C.balance !== null ? String(C.balance) : '';
    const prRow = $('pf-credits'); if (prRow) prRow.classList.toggle('hidden', !C.enabled);
  }
  /** "no questions left" with the button, for any Efai view */
  function outCard() {
    const d = document.createElement('div'); d.className = 'cr-out' + (C.enabled && C.balance <= 0 ? '' : ' hidden');
    d.innerHTML = `<p>${esc(T('You have no Efai questions left. Watch a short ad to get 5 new questions.', 'Efai soru hakkın tükendi. Bir reklam izleyerek 5 yeni soru hakkı kazanabilirsin.'))}</p><button type="button" class="btn primary cr-earn">${esc(T('Get 5 questions', '5 Hak Kazan'))}</button>`;
    d.querySelector('.cr-earn').onclick = () => earn(); return d;
  }
  function busy(on) { for (const b of document.querySelectorAll('.cr-earn')) { b.disabled = on; b.classList.toggle('loading', on); if (!on) b.textContent = b.dataset.label || b.textContent; else { b.dataset.label = b.dataset.label || b.textContent; b.innerHTML = '<span class="spinner"></span>' + esc(T('Preparing the ad…', 'Reklam hazırlanıyor…')); } } }
  function busyText(s) { for (const b of document.querySelectorAll('.cr-earn.loading')) b.innerHTML = '<span class="spinner"></span>' + esc(s); }
  const when = (ms) => (ms ? new Date(ms).toLocaleDateString(L.i18n.code(), { day: 'numeric', month: 'long', year: 'numeric' }) : '—');
  function fillSheet() {
    const box = $('cr-body'); if (!box) return;
    if (!C.enabled) { box.innerHTML = `<p class="note">${esc(T('Efai questions are not counted right now.', 'Şu anda Efai soruları sayılmıyor.'))}</p>`; return; }
    const rows = [[T('Welcome gift', 'Hoş geldin hediyesi'), C.gift], [T('Earned with ads', 'Reklamla kazanılan'), C.earned], [T('Used', 'Kullanılan'), C.used], [T('Last earned', 'Son kazanma'), when(C.last)]];
    box.innerHTML = `<div class="cr-big"><b>${C.balance === null ? '—' : C.balance}</b><span>${esc(T('questions left', 'soru hakkı'))}</span></div>`
      + (giftOpen() ? `<p class="cr-giftline">${GIFT_SVG}<span>${esc(T('Your first 5 questions are a welcome gift.', 'İlk 5 soru hakkın hoş geldin hediyesi.'))}</span></p>` : '')
      + `<dl class="cr-rows">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(String(v))}</dd></div>`).join('')}</dl>`
      + `<p class="note">${esc(T('Every Efai request uses one question. If Efai cannot answer, the question is given back.', 'Her Efai isteği 1 hak kullanır. Efai yanıt veremezse hak geri verilir.'))}</p>`;
    const act = $('cr-earn-main'); act.classList.toggle('hidden', !L.ads.available());
    $('cr-noads').classList.toggle('hidden', L.ads.available() || has('adsRewarded'));   // in the app it is not "the Play Store version" note
    // the ad choices live in Settings → Privacy & ads (one place); this sheet only points there when there is a choice to make
    $('cr-adset').classList.toggle('hidden', !L.ads.privacyNeeded() && !(has('adsPersonal') && adsOn()));
  }
  function open() { A.closeSheets && A.closeSheets(); fillSheet(); $('cr-sheet').classList.remove('hidden'); refresh(); wireCoffee(); }
  function sheet() {
    const s = document.createElement('section'); s.id = 'cr-sheet'; s.className = 'sheet hidden'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true');
    s.setAttribute('aria-label', T('Efai questions', 'Efai soru hakları'));
    s.innerHTML = `<div class="sheet-card"><div class="sheet-head"><h2>${esc(T('Efai questions', 'Efai soru hakları'))}</h2><button class="icon-btn" id="cr-close" aria-label="${esc(T('Close', 'Kapat'))}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      <div id="cr-body"></div>
      <button id="cr-earn-main" type="button" class="btn primary cr-earn wide">${esc(T('Watch an ad – get 5 questions', 'Reklam İzle – 5 Soru Hakkı Kazan'))}</button>
      <p id="cr-noads" class="note hidden">${esc(T('Ads are available in the Play Store version of Pagae.', 'Reklamlar Pagae’nin Play Store sürümünde var.'))}</p>
      <button id="cr-adset" type="button" class="link-btn hidden">${esc(T('Ad settings: Settings → Privacy & ads', 'Reklam ayarları: Ayarlar → Gizlilik ve reklamlar'))}</button>
      <h3>${esc(T('Support Pagae', 'Pagae’yi destekle'))}</h3>${supportBlock()}</div>`;
    document.body.appendChild(s);
    s.addEventListener('click', (e) => { if (e.target === s) s.classList.add('hidden'); });
    $('cr-close').onclick = () => s.classList.add('hidden'); $('cr-earn-main').onclick = () => earn();
    $('cr-adset').onclick = () => { $('cr-sheet').classList.add('hidden'); if (L.settings) L.settings.open('privacy'); };
  }

  // ---- voluntary support: one-time tips through Google Play (Tips.kt). Play only takes amounts set up ahead in Play
  //      Console, so the reader picks one of a few; Play shows them in the reader's own currency. --------------------------
  const COFFEE_SVG = '<svg viewBox="0 0 24 24"><path d="M5 9h11v5a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M11 3v3M14 3v3"/></svg>';
  let tips = null;   // null: not asked yet; []: none from Play
  function supportBlock() {
    return `<div class="support"><p class="note">${esc(T('We spend time and care to make Pagae better. Your support helps the app grow, brings new features and helps the open-source community around it. It is always voluntary.', 'Pagae’yi daha iyi hale getirmek için zaman ve emek harcıyoruz. Desteğin, uygulamanın gelişmesine, yeni özelliklerin eklenmesine ve açık kaynak ekosisteminin büyümesine katkıda bulunur. Destek tamamen gönüllüdür.'))}</p>
      <p class="tip-head">${COFFEE_SVG}<span>${esc(T('Buy Pagae a coffee', 'Pagae’ye Kahve Ismarla'))}</span></p>
      <div class="tips" role="group" aria-label="${esc(T('Buy Pagae a coffee', 'Pagae’ye Kahve Ismarla'))}"></div>
      <p class="note tips-note">${esc(T('Paid safely through Google Play. Pick the amount you like; it gives nothing extra in the app.', 'Ödeme güvenle Google Play üzerinden yapılır. İstediğin tutarı seç; uygulamada ek bir şey açmaz.'))}</p></div>`;
  }
  function paintTips() {
    for (const box of document.querySelectorAll('.support .tips')) {
      if (!has('tipList')) { box.innerHTML = `<p class="note">${esc(T('Tips are available in the Play Store version of Pagae.', 'Destek Pagae’nin Play Store sürümünde var.'))}</p>`; continue; }
      if (tips === null) { box.innerHTML = '<span class="spinner"></span>'; continue; }
      if (!tips.length) { box.innerHTML = `<p class="note">${esc(T('The support options could not be loaded from Google Play right now.', 'Destek seçenekleri şu an Google Play’den yüklenemedi.'))}</p>`; continue; }
      box.innerHTML = tips.map((t) => `<button type="button" class="btn tip" data-tip="${esc(t.id)}">${esc(t.price)}</button>`).join('');
      for (const b of box.querySelectorAll('.tip')) b.onclick = () => { try { nat().tipBuy(b.dataset.tip); } catch (e) { /* gone */ } };
    }
  }
  function wireCoffee() { if (tips === null && has('tipList')) { try { nat().tipList(); } catch (e) { tips = []; } } paintTips(); }
  L.support = {
    block: supportBlock, wire: wireCoffee,
    _tips(json) { try { tips = JSON.parse(json) || []; } catch (e) { tips = []; } paintTips(); },
    _tipDone(st) {
      if (st === 'thanks') A.toast(T('Thank you! Your support helps Pagae grow.', 'Teşekkürler! Desteğin Pagae’nin büyümesine yardım ediyor.'), 3600);
      else if (st === 'pending') A.toast(T('The payment is waiting for approval; Google Play will tell you when it is done.', 'Ödeme onay bekliyor; tamamlanınca Google Play haber verir.'), 4200);
      else if (st === 'failed') A.toast(T('The payment could not be started. Please try again later.', 'Ödeme başlatılamadı. Lütfen sonra tekrar dene.'), 3600);
    },
  };

  // ---- the library banner (a native AdMob view over the page, just above the bottom bar) --------------------------------
  let bannerOn = false, bannerH = 0, bannerSched = 0;
  function wantBanner() {
    const lib = $('library'); if (!lib || lib.classList.contains('hidden') || A.current || !L.adPolicy.banner()) return false;
    if (L.hub && L.hub.tab !== 'library') return false;
    if (document.querySelector('.sheet:not(.hidden), .modal:not(.hidden), #sel-bar:not(.hidden), #onboard:not(.hidden)')) return false;   // a native view would cover them
    if (document.visibilityState !== 'visible' || (window.visualViewport && visualViewport.height < innerHeight * 0.75)) return false;   // keyboard
    return true;
  }
  function syncBanner() {
    bannerSched = 0; if (!has('adsBanner')) return; const w = wantBanner(), nav = $('bnav'), r = nav ? nav.getBoundingClientRect() : null;
    const rail = r && r.height > innerHeight * 0.5, sab = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sab')) || 0;   // tablets: the bar is a rail on the left
    const gap = Math.round(!r ? 6 : rail ? sab + 6 : Math.max(0, innerHeight - r.top) + 6), left = Math.round(rail ? r.right : 0), key = gap + ',' + left;
    if (w !== bannerOn || (w && key !== syncBanner.key)) { bannerOn = w; syncBanner.key = key; try { nat().adsBanner(w, gap, left); } catch (e) { /* native side gone */ } }
    document.documentElement.style.setProperty('--ad-bottom', (gap - 6) + 'px');
    document.body.classList.toggle('ad-on', bannerOn && bannerH > 0);
  }
  const queueBanner = () => { if (!bannerSched) bannerSched = requestAnimationFrame(syncBanner); };
  /** native: the banner's height in CSS px (0: nothing could be loaded, so no space is kept for it) */
  L.adsBannerSize = (h) => { bannerH = Math.max(0, Number(h) || 0); document.documentElement.style.setProperty('--ad-h', bannerH + 'px'); queueBanner(); };

  // ---- wiring ----------------------------------------------------------------------------------------------------------
  function mount() {
    sheet();
    for (const id of ['chat-sheet', 'efai-sheet']) { const head = document.querySelector('#' + id + ' .sheet-head'); if (head) head.querySelector('.efai-title').after(pill()); }
    const msgs = $('ch-msgs'); if (msgs) msgs.after(outCard());
    // profile: the balance and the coffee; settings: the support block replaces the old ad-for-support button
    const list = document.querySelector('#prof-sheet .pf-list');
    if (list) {
      const r = document.createElement('button'); r.id = 'pf-credits'; r.className = 'pf-row hidden';
      r.innerHTML = `<svg viewBox="0 0 100 100" class="pf-efai"><use href="#efai-mark"/></svg><span>${esc(T('Efai questions', 'Efai soru hakları'))}</span><em id="pf-credits-n"></em><b>›</b>`;
      r.onclick = () => { $('prof-sheet').classList.add('hidden'); open(); }; list.prepend(r);
      const c = document.createElement('button'); c.id = 'pf-coffee'; c.className = 'pf-row'; c.innerHTML = COFFEE_SVG + `<span>${esc(T('Buy Pagae a coffee', 'Pagae’ye Kahve Ismarla'))}</span><b>›</b>`;
      c.onclick = () => { $('prof-sheet').classList.add('hidden'); supportSheet(); }; const sup = $('pf-support'); if (sup) sup.replaceWith(c); else list.appendChild(c);
    }
    const old = document.querySelector('#sheet .support'); if (old) { old.outerHTML = supportBlock(); }
    const foot = $('foot-support'); if (foot) foot.onclick = () => supportSheet();
    { const st = $('btn-settings'); if (st) st.addEventListener('click', () => setTimeout(wireCoffee, 60)); const ps = $('pf-settings'); if (ps) ps.addEventListener('click', () => setTimeout(wireCoffee, 60)); }   // Play is asked only when the support is on screen
    const slot = $('ad-slot'); if (slot) { slot.classList.remove('hidden'); slot.innerHTML = `<span class="ad-label">${esc(T('Ad', 'Reklam'))}</span>`; }
    paint(); refresh();
    new MutationObserver(queueBanner).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
    addEventListener('resize', queueBanner); document.addEventListener('visibilitychange', () => { queueBanner(); if (document.visibilityState === 'visible') refresh(); });
    if (window.visualViewport) visualViewport.addEventListener('resize', queueBanner);
    queueBanner();
  }
  function supportSheet() {
    let s = $('sup-sheet');
    if (!s) {
      s = document.createElement('section'); s.id = 'sup-sheet'; s.className = 'sheet hidden'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true');
      s.innerHTML = `<div class="sheet-card"><div class="sheet-head"><h2>${esc(T('Support Pagae', 'Pagae’yi destekle'))}</h2><button class="icon-btn sup-x" aria-label="${esc(T('Close', 'Kapat'))}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>${supportBlock()}</div>`;
      document.body.appendChild(s); s.querySelector('.sup-x').onclick = () => s.classList.add('hidden'); s.addEventListener('click', (e) => { if (e.target === s) s.classList.add('hidden'); });
    }
    s.classList.remove('hidden'); wireCoffee();
  }
  L.support.open = supportSheet;
  /** the welcome gift, said once in the Efai chat */
  function giftNote() {
    if (!giftOpen()) return null; try { if (localStorage.getItem(SEEN_GIFT)) return null; localStorage.setItem(SEEN_GIFT, '1'); } catch (e) { return null; }
    const d = document.createElement('div'); d.className = 'cr-welcome'; d.innerHTML = GIFT_SVG + `<p><b>${esc(T('A welcome gift: 5 Efai questions', 'Hoş geldin hediyesi: 5 Efai soru hakkı'))}</b>${esc(T('Each question uses one. When they run out, a short ad brings 5 more.', 'Her soru 1 hak kullanır. Bitince kısa bir reklamla 5 hak daha kazanabilirsin.'))}</p>`;
    return d;
  }
  L.credits = { get state() { return C; }, refresh, note, earn, open, outCard, giftNote, on: (f) => { subs.add(f); return () => subs.delete(f); },
    /** an Efai call was refused for lack of questions */
    empty(balance) { C.enabled = true; C.balance = Math.max(0, Number(balance) || 0); emit(); if (!$('cr-sheet').classList.contains('hidden')) return; if (!document.querySelector('.cr-out:not(.hidden)') || $('chat-sheet').classList.contains('hidden')) open(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
