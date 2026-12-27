/* Pagae 3.0 - the member's account (the one account of efeerzurum.com.tr/api/pagae), used by the community and by the optional copy
 * of Efai conversations between one's own devices. Reading never needs it.
 *   L.account.me                    -> the member or null            L.account.on(fn)  -> called when that changes
 *   L.account.call(name, data)      -> the answer, or an Error with .id (the server's) and a sentence as its message
 *   L.account.enter(answer)         -> keeps a new session           L.account.out()   -> signs out here
 * A password goes to the server once and is never kept. The session is kept encrypted by the phone (net/SecretStore.kt). */
(() => {
  'use strict';
  const L = window.Lumen, T = (en, tr) => L.i18n.t(en, tr), KEY = 'pagae.session';
  L.SOCIAL = 'Pejo';   // the working name of the community, in one place
  const S = { me: null, refresh: '', access: '', until: 0 }, subs = []; let going = null;
  const N = () => { const n = window.LumenNative; return n && typeof n.secretSet === 'function' ? n : null; };
  const read = () => { try { const n = N(); return JSON.parse((n ? n.secretGet('session') : localStorage.getItem(KEY)) || 'null'); } catch (e) { return null; } };
  function keep() {
    const v = S.refresh ? JSON.stringify({ refresh: S.refresh, me: S.me }) : '';
    try { const n = N(); if (n) n.secretSet('session', v); else if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) { /* signed in until the app closes */ }
  }
  const tell = () => { for (const f of subs) { try { f(S.me); } catch (e) { console.warn(e); } } };

  const min = (x) => Math.max(1, Math.ceil((x || 60) / 60));
  const TEXT = {
    offline: () => T('No connection. Check your internet and try again.', 'Bağlantı yok. İnternetini kontrol edip tekrar dene.'),
    server: () => T('Something went wrong on the server. Try again shortly.', 'Sunucuda bir sorun oluştu. Birazdan tekrar dene.'),
    closed: () => T('This part of Pagae is closed for maintenance.', 'Pagae’nin bu bölümü bakım için kapalı.'),
    signed_out: () => T('Sign in to continue.', 'Devam etmek için giriş yap.'),
    suspended: () => T('This account has been suspended because of the community rules.', 'Bu hesap topluluk kuralları nedeniyle askıya alındı.'),
    confirm_first: () => T('Confirm your email address first.', 'Önce e-posta adresini doğrula.'),
    login_wrong: () => T('The name or the password is not right.', 'Ad ya da parola doğru değil.'),
    email_bad: () => T('Enter a valid email address.', 'Geçerli bir e-posta adresi yaz.'),
    email_taken: () => T('There is already an account with this address.', 'Bu adresle açılmış bir hesap var.'),
    handle_bad: () => T('A username has 3 to 24 letters (a–z), digits, dots or underscores, and starts with a letter.', 'Kullanıcı adı 3–24 karakterdir; a–z harfleri, rakam, nokta ve alt çizgi içerebilir, harfle başlar.'),
    handle_taken: () => T('This username is taken.', 'Bu kullanıcı adı alınmış.'),
    name_empty: () => T('Write a name.', 'Bir ad yaz.'),
    pass_short: () => T('A password needs at least 8 characters.', 'Parola en az 8 karakter olmalı.'),
    pass_long: () => T('This password is too long.', 'Bu parola çok uzun.'),
    pass_weak: () => T('This password is too easy to guess. Choose another one.', 'Bu parola çok kolay tahmin edilir. Başka bir tane seç.'),
    pass_wrong: () => T('The current password is not right.', 'Mevcut parola doğru değil.'),
    agree: () => T('Accept the rules and confirm your age to open an account.', 'Hesap açmak için kuralları kabul et ve yaşını onayla.'),
    code_wrong: () => T('That code is not right.', 'Kod doğru değil.'),
    code_no: () => T('The code is wrong or has expired. Try again, or ask for a new one.', 'Kod doğru değil ya da süresi dolmuş. Yeniden dene veya yeni bir kod iste.'),
    code_old: () => T('This code is no longer valid. Ask for a new one.', 'Bu kod artık geçerli değil. Yeni bir kod iste.'),
    mail: () => T('The email could not be sent. Try again later.', 'E-posta gönderilemedi. Daha sonra tekrar dene.'),
    gone: () => T('This is no longer here.', 'Bu içerik artık yok.'),
    private: () => T('This account is private.', 'Bu hesap gizli.'),
    empty: () => T('Write something first.', 'Önce bir şey yaz.'),
    title_needed: () => T('Write the title first.', 'Önce başlığı yaz.'),
    rights: () => T('Confirm that you may share this passage.', 'Bu bölümü paylaşabileceğini onayla.'),
    links: () => T('There are too many links in this text.', 'Bu metinde çok fazla bağlantı var.'),
    twice: () => T('You have already sent this.', 'Bunu zaten gönderdin.'),
    book_quota: () => T('You have shared enough of this book for now. Short passages only: whole chapters may not be shared.', 'Bu kitaptan şimdilik yeterince paylaştın. Yalnızca kısa bölümler paylaşılabilir, tüm bölümler değil.'),
    day_full: () => T('You have reached today’s limit for posts.', 'Bugünkü paylaşım sınırına ulaştın.'),
    too_long: (x) => T('This text is too long (at most {0} characters).', 'Bu metin çok uzun (en fazla {0} karakter).').replace('{0}', x.max || ''),
    too_many: () => T('You cannot add any more.', 'Daha fazla ekleyemezsin.'),
    slow_down: (x) => T('Too many tries. Wait {0} min and try again.', 'Çok fazla deneme oldu. {0} dk bekleyip tekrar dene.').replace('{0}', min(x.wait)),
    album_gone: () => T('This album is not shared any more, or the link is wrong. Ask the person who sent it.', 'Bu albüm artık paylaşılmıyor ya da bağlantı hatalı. Gönderen kişiye sor.'),
    album_rights: () => T('The owner of the album does not allow this.', 'Albümün sahibi buna izin vermiyor.'), album_name: () => T('Write a name.', 'Bir ad yaz.'),
    album_removed: () => T('A moderator has closed this shared album.', 'Bir moderatör bu paylaşılan albümü kapattı.'),
    album_many: () => T('You have reached the number of shared albums. Delete one from the server first.', 'Paylaşılan albüm sayısı sınırına ulaştın. Önce birini sunucudan sil.'),
    album_date: () => T('This date is already over.', 'Bu tarih geçmiş.'),
    album_big: (x) => T('The album is too large for a link (at most {0} MB). Choose smaller photos, or send it as a file.', 'Albüm bağlantı için çok büyük (en fazla {0} MB). Daha küçük fotoğraf seç ya da dosya olarak gönder.').replace('{0}', x.max || 100),
    album_quota: (x) => T('Your space on the server is full ({0} MB). Delete a shared album first.', 'Sunucudaki alanın doldu ({0} MB). Önce paylaşılan bir albümü sil.').replace('{0}', x.max || 400),
    album_full: () => T('The server has no room just now. Send the album as a file, or try later.', 'Sunucuda şu an yer yok. Albümü dosya olarak gönder ya da sonra dene.'),
    album_part: () => T('A piece of the album did not arrive. Try again.', 'Albümün bir parçası ulaşmadı. Yeniden dene.'), album_bad: () => T('The album arrived damaged. Try again.', 'Albüm bozuk geldi. Yeniden dene.'),
    newer: () => T('Somebody has sent a newer version.', 'Biri daha yeni bir sürüm gönderdi.'),
    image_bad: () => T('This image could not be opened.', 'Bu görsel açılamadı.'), image_big: () => T('This picture is too large.', 'Bu görsel çok büyük.'),
  };
  function fail(id, more) { const e = new Error((TEXT[id] || TEXT.server)(more || {})); e.id = id; e.more = more || {}; return e; }
  const HEAD = 'x-pagae-token';   // some servers drop "authorization" before PHP sees it
  async function send(name, data, token, signal) {
    let r; try { r = await L.net.json({ base: 'hub', path: '/index.php?r=' + name, method: 'POST', headers: token ? { [HEAD]: token } : {}, data: data || {}, signal }); } catch (e) { if (e.name === 'AbortError') throw e; throw fail('offline'); }
    if (r.status === 200 && r.data && r.data.ok) return r.data;
    const x = r.data && r.data.error; throw fail(x ? x.id : r.status === 404 ? 'closed' : 'server', x);
  }
  function drop() { const was = !!S.me; Object.assign(S, { me: null, refresh: '', access: '', until: 0 }); keep(); if (was) tell(); }
  function session(t) { S.refresh = t.refresh; S.access = t.access; S.until = Date.now() + (t.expires - 90) * 1000; keep(); }
  /** a valid access token; several requests at once share one renewal */
  function access() {
    if (S.access && Date.now() < S.until) return Promise.resolve(S.access); if (!S.refresh) return Promise.resolve('');
    if (!going) { const was = S.refresh; going = send('auth/refresh', { refresh: was }).then((r) => { if (S.refresh === was) session(r.token); return S.access; }, (e) => { if ((e.id === 'signed_out' || e.id === 'suspended') && S.refresh === was) drop(); throw e; }).finally(() => { going = null; }); }
    return going;
  }
  async function call(name, data, o = {}) {
    let t = ''; try { t = await access(); } catch (e) { if (e.id !== 'signed_out') throw e; }
    try { const r = await send(name, data, t, o.signal); if (r.me) { S.me = r.me; keep(); tell(); } return r; }
    catch (e) {
      if (e.id === 'token_old' && S.refresh) { S.until = 0; return send(name, data, await access(), o.signal); }
      if (t && (e.id === 'suspended' || e.id === 'signed_out')) drop(); throw e;
    }
  }
  function enter(r) { S.me = r.me; session(r.token); tell(); return r.me; }
  async function out() { const r = S.refresh; drop(); if (r) try { await send('auth/logout', { refresh: r }); } catch (e) { /* the server ends it by itself after 60 days */ } }
  const device = () => { const m = /\(([^)]*)\)/.exec(navigator.userAgent), p = m ? m[1].split(';').map((x) => x.trim()) : []; return ('Pagae · ' + ((p.find((x) => /^Android/.test(x)) ? p[p.length - 1].replace(/\s*Build\/.*/, '') : '') || p[0] || 'Web')).slice(0, 60); };

  const was = read(); if (was && was.refresh) { S.refresh = was.refresh; S.me = was.me || null; }
  L.account = { get me() { return S.me; }, on(f) { subs.push(f); }, call, enter, out, drop, device, fail, img: (f) => L.net.base.hub + '/index.php?r=media&f=' + f };

  // ---- is the community open? asked at most once a day, without anything about the reader, so the tab appears only when it works ---
  const open = { get on() { return L.app.store.get('hubOpen', false) === true; } };
  L.account.open = open;
  L.account.ask = async (force) => { const st = L.app.store; if (!force && Date.now() - st.get('hubAsked', 0) < 864e5) return open.on; try { const r = await send('status'); st.set('hubOpen', !!r.open); st.set('hubAsked', Date.now()); } catch (e) { if (e.id !== 'offline') { st.set('hubOpen', false); st.set('hubAsked', Date.now()); } } tell(); return open.on; };
})();
