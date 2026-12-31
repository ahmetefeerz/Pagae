/* Pagae 5.1 - from a highlight to a card in two taps. The marked words become a sentence with a gap, made on the phone; the card
 * joins the book's own deck, comes back on the deck's days, and leads back to the sentence it was taken from. */
(() => {
  'use strict';
  const L = window.Lumen, A = L.app, $ = (id) => document.getElementById(id), T = (en, tr) => L.i18n.t(en, tr), GAP = '_____';
  const LOW = new Set('about after also because been before being between could does each from have into itself more most other over should some such than that their them then there these they this those through under very were what when where which while will with would your ancak ayrıca aynı bazı belki beri bile birçok bunun bütün çünkü daha değil diğer fakat gibi göre hangi hatta hem henüz için içinde ile ise kadar kendi nasıl neden olan olarak oldu olduğu olmak olup onun önce sadece sonra şekilde tarafından üzere üzerinde veya yalnız yani zaman aber auch dass dieser durch eine einer nicht oder sein sind werden wird pour dans avec cette sont plus para como esta este entre desde sobre'.split(' '));
  const tidy = (s) => String(s || '').replace(/\u00ad/g, '').replace(/([\p{L}])-\s+(?=\p{Ll})/gu, '$1').replace(/\s+/g, ' ').trim();
  /** the words worth asking for, best first: numbers with a meaning, names, then long words */
  function keys(s) {
    const out = [], re = /[\p{L}\p{N}][\p{L}\p{N}’'.,-]*[\p{L}\p{N}]|\p{N}/gu; let m;
    while ((m = re.exec(s))) { const w = m[0], low = w.toLocaleLowerCase('tr'); if (LOW.has(low)) continue; const digit = /\d/.test(w), name = m.index > 0 && /^\p{Lu}/u.test(w) && !/[.!?:]\s*["“«(]?$/.test(s.slice(0, m.index)); if (!digit && w.length < 4) continue; out.push({ w, i: m.index, v: (digit ? 9 : 0) + (name ? 7 : 0) + Math.min(w.length, 14) * 0.7 }); }
    return out.sort((a, b) => b.v - a.v);
  }
  /** {f, b, qt}: the sentence with a gap, the missing words, and the sentence itself; null when there is nothing to ask */
  function card(marked, pageText) {
    let s = tidy(marked), hide = ''; if (!s) return null; const page = tidy(pageText);
    if (s.split(' ').length <= 4) {   // a word or a name was marked: its sentence asks for it
      const low = s.toLocaleLowerCase('tr'), hit = L.evidence.sentences(page).map((x) => page.substr(x.start, x.len)).find((x) => x.toLocaleLowerCase('tr').includes(low) && x.length > s.length + 15); if (!hit) return null; hide = hit.substr(hit.toLocaleLowerCase('tr').indexOf(low), s.length); s = hit;
    }
    if (s.length > 280) { const x = L.evidence.sentences(s)[0]; s = x && x.len <= 280 ? s.substr(x.start, x.len) : s.slice(0, s.lastIndexOf(' ', 279)); }
    if (!hide) { const k = keys(s)[0]; if (!k) return null; hide = k.w.replace(/[.,]+$/, ''); }
    const at = s.indexOf(hide); if (at < 0 || s.length - hide.length < 8) return null; return { f: s.slice(0, at) + GAP + s.slice(at + hide.length), b: hide, qt: s };
  }
  async function make() {
    const text = A.hlSelectionText(), page = A.hlSelectionPage(), src = A.active() && A.active().src, fresh = A.selection && A.selection(); if (!text || page == null || !L.study) return;
    let whole = ''; try { whole = src && src.text ? await src.text(page) : ''; } catch (e) { /* the marked words alone */ }
    const c = card(text, whole); if (!c) { A.toast(T('Mark a sentence, or a word inside one, to make a card.', 'Kart için bir cümleyi ya da cümle içindeki bir sözcüğü işaretle.'), 3200); return; }
    let hl = A.hlSelectionId ? A.hlSelectionId() : null; if (fresh && A.annots) fresh.pages.forEach((p, k) => { const a = A.annots.add({ page: p.page, type: 'hl', color: 'yellow', rects: p.rects, text: k === 0 ? fresh.text.slice(0, 400) : '' }); if (!k) hl = a.id; });   // the mark stays in the book, so the card has a place
    const n = L.study.addCards([Object.assign(c, { p: page }, hl ? { hl } : {})], 'hl'); $('hl-x').click();
    A.toast(n ? T('You will be asked about this. Card saved.', 'Bunu sana yeniden soracağım. Kart kaydedildi.') : T('This card is already in your deck.', 'Bu kart zaten destende.'), 4200, { label: T('Open the deck', 'Desteyi aç'), run: () => L.study.open() });
  }
  { const b = $('hl-mem'); if (b) b.onclick = make; }
  L.remember = { card, keys, make };
})();
