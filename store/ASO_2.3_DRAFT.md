# Play listing draft for 2.3 (EN + TR) — for review, not yet in `listing.py`

Why: the current title sells only "PDF & EPUB reader", and Play's "similar apps" for Pagae are language-learning apps. The draft leads with the three things only Pagae combines: the 3D book, linked notes, and an AI that cites pages. Character limits are checked against Play's limits (title 30, short 80, full 4000).

Once approved: put the texts into `store/listing.py`, translate them for the other 11 languages, and run `python store/listing.py` (it checks the limits).

## English (en-US)

**Title (27/30):** `Pagae: 3D Books, Notes & AI`

**Short description (78/80):** `Read PDFs as real 3D books, take linked notes and study with an AI that cites.`

**Full description, first lines (what Play shows before "More"):**

> Pagae turns your PDFs, EPUBs and Office files into real books you can hold, and keeps your notes and an AI study helper right beside the page.
>
> • Turn pages in a realistic 3D book, or switch to a classic viewer
> • Quote any passage into your notebook with a link back to its page
> • Ask Efai about a page or a chapter: every answer shows the pages it came from
> • Make flashcards and practice exams from your own book
> • No account. Your books and notes stay on your phone.

Keep the existing sections below these lines. Add a **NOTEBOOK** section before "NOTES AND HIGHLIGHTS":

> NOTEBOOK
> • Pages and subpages, [[links]] between notes and backlinks
> • Headings, lists, to-dos, tables, callouts, code, pictures, files and voice notes
> • 15 templates, from lecture notes to a weekly planner
> • Page history: go back to an earlier version of any page
> • Export to PDF, HTML, Markdown, text or pictures

## Türkçe (tr-TR)

**Başlık (26/30):** `Pagae: 3D Kitap, Not ve YZ`

**Kısa açıklama (79/80):** `PDF'leri 3D kitap gibi oku, sayfaya bağlı not al, kaynak gösteren YZ ile çalış.`

**Uzun açıklamanın ilk satırları:**

> Pagae; PDF, EPUB ve Office dosyalarını elinde tutabileceğin gerçek kitaplara çevirir, notlarını ve yapay zekâ çalışma yardımcını sayfanın hemen yanında tutar.
>
> • Gerçekçi bir 3D kitapta sayfa çevir ya da klasik görünüme geç
> • Herhangi bir paragrafı, sayfasına bağlantıyla not defterine al
> • Efai'ye bir sayfayı ya da bölümü sor: her cevap hangi sayfalardan geldiğini gösterir
> • Kendi kitabından bilgi kartı ve deneme sınavı üret
> • Hesap yok. Kitapların ve notların telefonunda kalır.

Add a **NOT DEFTERİ** section in the same way:

> NOT DEFTERİ
> • Sayfalar ve alt sayfalar, notlar arası [[bağlantılar]] ve geri bağlantılar
> • Başlıklar, listeler, yapılacaklar, tablolar, bilgi kutuları, kod, resim, dosya ve ses notları
> • Ders notundan haftalık plana 15 şablon
> • Sayfa geçmişi: herhangi bir sayfanın önceki sürümüne dön
> • PDF, HTML, Markdown, metin ya da resim olarak dışa aktar

## Other listing changes

| Item | Recommendation | Why |
|---|---|---|
| Category | Test **Education** against **Books & Reference** with a store listing experiment before switching | Study features match Education searches; a switch resets category ranking |
| Screenshot order | 1 3D book · 2 notes beside the page · 3 Efai with page citations · 4 flashcards / exam · 5 scanner | The first two screenshots carry most of the conversion |
| Feature graphic | The 3D book with a note card and a citation chip, and the line "Read. Note. Understand." | Shows the combination, not just the reader |
| Data safety | Explain in the privacy policy and the description that location data is the ads SDK's coarse location (from the IP address), not GPS | The "Location shared" badge otherwise contradicts "your books stay on your phone" |
| Reviews | After the 3rd finished study session, ask for a rating once with the Play In-App Review API (not more often) | Zero ratings today; ratings drive conversion |
