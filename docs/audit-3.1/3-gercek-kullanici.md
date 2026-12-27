# Pagae 3.0.0 (85) - Gerçek kullanıcı ve özellik keşfi (Agent 3)

Ortam: emulator-5554 (Android 36, 1080x2400, hareketle gezinme), kurulu release APK, temiz veri (pm clear). Girdi yalnızca adb dokunuş/kaydırma ve ekran klavyesi. Çalışmanın büyük kısmı Türkçe, ikinci kısmı İngilizce (en-US uygulama dili). Koordinat notu: ekran görüntüleri 540x1200'e küçültülmüştür (cihaz = x2). Kanıtların hepsi `agents/user/shots/` altındadır. Canlı Efai isteği: 4 kullanıcı işlemi (Açıkla, Özetle, Efai sekmesinde 1 soru, 1 kez soru üretimi).

Dil uygulama bazlı ayarlandı ve sonunda tr-TR bırakıldı (başlangıçta boştu).

Genel puan: **6/10**. Okuma, çizgi roman, Efai sekmesi, Çalışma modu ve kara delik görünümü iyi. DOCX düzenleyici metni bozuyor (P0); birkaç temel işlev gizli veya yanlış davranıyor.

## 1. Bulgular

### U-01 | CONFIRMED | P0 | Office / DOCX düzenleyici: yazılan metin ters ve satır başına yazılıyor
- Adımlar: Dosya ekle > Kitap veya belge > rapor.docx > Düzenle > "Proje Raporu" başlığının sonuna dokun > ekran klavyesinden a, b, c yaz > Kaydet > uygulamayı kapat/aç > Düzenle.
- Beklenen: "Proje Raporuabc". Gerçek: "cbProje Raporua". İlk harf doğru yere gider, imleç sonra 0'a atlar, kalan harfler başa ters sırayla eklenir. Kaydediliyor ve yeniden açılışta duruyor (veri bozulması). 3 kez tekrarlandı (2 TR, 1 EN, ayrı alanlar ve ayrı dosya). XLSX formül alanı ve PPTX kutusu doğru çalışıyor.
- Neden: `android/app/src/main/kotlin/com/ahmetefe/lumen/ui/OfficeStudioActivity.kt:318` `var tf by remember(p.index, p.text) { mutableStateOf(TextFieldValue(p.text)) }`. Her tuşta `p.text` değişiyor, `TextFieldValue` sıfırdan kuruluyor, imleç 0 oluyor.
- 2.5.0: aynı satır ea83f4f içinde de var (`git show`), yani Play kullanıcıları da büyük olasılıkla etkileniyor; 2.5.0 çalıştırılmadı.
- Öneri: `remember(p.index)`; dışarıdan gelen metni yalnızca `tf.text != p.text` ise, seçimi koruyarak (`tf.copy(text=p.text)`) eşitle. Test: art arda 3 karakter yazıp sırayı doğrula.
- Kanıt: 132_typed, 135_kbd, 137_title_kbd, 140_persist, 205_en_docx_typed.

### U-02 | CONFIRMED | P1 | Kitap içi Efai: Türkçe arayüzde hızlı eylemler İngilizce yanıt veriyor
- Adımlar: Türkçe PDF > Sor > "Açıkla" veya "Özetle". Beklenen Türkçe, gerçek İngilizce (2/2). Efai sekmesindeki Türkçe soru Türkçe yanıtlandı.
- Neden: hızlı eylemlerin istemi İngilizce sabit metin (`web/js/chat.js:31`), dil seçimi bu istemden yapılıyor (`chat.js:22-23`, `chat.js:292` `lang(q)`), sonuç "Answer in English.".
- Öneri: hazır eylemlerde dili arayüz veya belge dilinden belirle; `lang()` yalnızca kullanıcının yazdığı soruya uygulansın.
- Not: aynı satırlar 2.5.0'da da var (ea83f4f chat.js:23). Kanıt: 063_answer, 064_answer_top, 065_summary.

### U-03 | CONFIRMED | P1 | 3B kitap: gece kâğıdı çizgi roman resimlerini ters çeviriyor
- Adımlar: PDF'de Okuma ayarları > Gece Siyahı ("Tüm belgeler") > manga EPUB > Çizgi roman seçenekleri > 3B kitap olarak aç.
- Gerçek: resimler negatife benziyor (beyaz rakam siyah, kırmızı pembe, beyaz balon siyah). Kâğıdı beyaza alınca düzeliyor. 2B çizgi roman görüntüleyicide sorun yok. "Görseller bozuk" şikâyetinin olası bir kaynağı.
- Neden: SUSPECTED, gece teması görsel ağırlıklı sayfaya da uygulanıyor; satır bulunamadı.
- Öneri: CBZ ve resim sayfalarında renk tersleme uygulanmasın, yalnız kısılsın.
- Kanıt: 121_3dmanga, 125_3dswL, 128_white.

### U-04 | CONFIRMED | P1 | 3B kitap sağdan sola okuma yönünü yok sayıyor
- Adımlar: page-progression-direction="rtl" EPUB. 2B görüntüleyicide sağa kaydırma ileri gider (doğru). "3B kitap olarak aç" sonrası sağa kaydırma geri gidip kapağa döner, sola kaydırma 2. sayfaya gider.
- Neden: `web/js/reader.js` ve `web/js/engine.js` içinde hiç "rtl" geçmiyor (rtl yalnız comic.js, comicui.js, app.js).
- Öneri: 3B motora yön desteği ekle ya da RTL kitapta 3B seçeneğini gizle/uyar.
- Ayrıca kapakta "Fotoğraf albümü" yazıyor (çizgi roman için yanlış, P3).
- Kanıt: 115-117, 122_3dmanga_next, 125_3dswL.

### U-05 | CONFIRMED | P1 (keşfedilebilirlik) | Office "Düzenle" yalnızca "Nasıl okumak istersin?" penceresinde
- Kitaplık ⋮ menüsünde (tamamı kaydırıldı) Düzenle yok; belge görüntüleyicinin ayar menüsünde yok; Araçlar listesinin görülen üst kısmında yok. Seçici üzerinden yeni eklenen tablo.xlsx pencere sormadan doğrudan görüntüleyicide açıldı.
- "Seçimimi hatırla" açılırsa pencere gelmeyeceği için düzenleme yolu kaybolabilir (SUSPECTED, anahtar açılıp denenmedi).
- Öneri: ⋮ menüsüne ve görüntüleyici üst çubuğuna "Düzenle" ekle.
- Kanıt: 130_docx, 142_xmenu, 143_xopts, 147_more2.

### U-06 | CONFIRMED | P2 | Sayfayı dış kenarından tutmak Android "geri" hareketini tetikliyor, kitaptan çıkılıyor
- Adımlar: 3B kitap, x≈505/540 (cihazda 1010/1080) noktasından sola sürükle. Geri oku belirdi (h4_edge); tekrarında kitaplığa dönüldü (h6_edgeswipe).
- Neden: kitap yüzeyinde `setSystemGestureExclusionRects` yok (depoda eşleşme bulunamadı). Not: sistem dikey kenarda dışlamayı 200dp ile sınırlar.
- Öneri: sayfa kenarına dışlama dikdörtgeni ya da sayfayı kenardan biraz içeride konumlandır. Kanıt: holds1.png, h6_edgeswipe.

### U-07 | CONFIRMED | P2 | Kalem düğmesi sayfanın sağ alt köşesinin üstünde
- Alt köşeden tutunca sayfa değil kalem düğmesi sürükleniyor (h2_bot). "Sor" düğmesi de sol altta, çizgi romanda alt metni örtüyor (102_cbz).
- Öneri: düğmeleri sayfa dışına al veya köşede sayfa hareketine öncelik ver.

### U-08 | CONFIRMED | P2 | Uygulama metinlerinde İngilizce kalıntılar (Türkçe arayüz)
- "New note · page 2" (`web/js/notes.js:72`), "4 results on 3 sayfa" (`web/js/nav.js:56`), arama sonucu "Page 2", ⋮ > Sil altında "Moves it to Recently deleted for 30 days." (`web/js/library.js:135`), Ayarlar > Dil "Automatic (Türkçe)", tur 9. sayfa görselinde "Paper & page look".
- Bozuk Türkçe: "Pagae'yi PDF uygulamanız yap mı?" (`web/js/i18n/tr.js`; öneri "Pagae varsayılan PDF uygulaman olsun mu?"), "Tarafından tasarlandı ve yazıldı Ahmet Efe Erzurum", sen/siz karışık (Araçlar açıklamaları).
- Kanıt: note.png, 071_results, 147_more2, 046_noteplaced, 022_book.

### U-09 | CONFIRMED | P2 | Metin seçimi mavi kutusu seçilen kelimeden aşağı kayık, vurgu ilk harfi kaçırıyor
- 3B kitapta iki ayrı seçimde kutu satırın altında; sarı vurgu "düzenlemek" kelimesinde "d" harfini dışarıda bıraktı. Kanıt: 041_zoom, 042_zoom, pen.png.

### U-10 | CONFIRMED | P2 | İlk kitap açılışını "varsayılan PDF uygulaması" penceresi kesiyor
- Kitap daha açılırken alttan pencere geliyor. Öneri: 2.-3. okumadan sonra veya kitaplıkta göster. Kanıt: 022_book.

### U-11 | CONFIRMED | P2 | Kitapta alınan not/vurgu "Notlar" sekmesinde görünmüyor
- Sayfaya not ve vurgu ekledim; Notlar sekmesi "Henüz not defteri yok" diyor, kaydırınca da yok. Bunlar kitap > Araçlar (etiketsiz ızgara) > "Vurgular ve notlar" altında.
- Öneri: Notlar sekmesine "Kitaplardaki işaretlerin" bölümü. Kanıt: 181_notes, 184_notes2.

### U-12 | CONFIRMED | P2 | Dosya seçici tek dosya seçtiriyor
- Uzun basıp ikinci dosyaya dokununca hep "1 selected". `web/index.html:946` `#picker` üzerinde `multiple` yok (yerel taraf çoklu seçimi destekliyor: MainActivity.kt:691). Kanıt: 016_more, 017_sel.

### U-13 | CONFIRMED | P2 | Geliştirici önizlemeleri son kullanıcıya açık
- "Yerel görüntüleyici (ön izleme)", "Yerel 3B kitap (önizleme)", "Yerel Efai (önizleme)", "Hızlı · 20B / En kaliteli · 120B". Bir PDF için 3 ayrı okuyucu seçeneği kafa karıştırıyor. Kanıt: 055_tools2, 060_sor, 088_study_book.

### U-14 | CONFIRMED | P2 | XLSX görüntüleyicide tablo okunamayacak kadar küçük
- İki satırlık tablo sayfanın köşesinde minik; "genişliğe sığdır" seçili değil/yetmiyor (sığdırma seçenekleri denenmedi). Düzenleyici ise gayet okunaklı. Kanıt: 141_pk, 142_xmenu.

### U-15 | P3 (hepsi CONFIRMED)
- İpucu balonu gizli üst çubuktaki boş bir noktayı gösteriyor (032_book2).
- Deste boşken "Test çöz" ana düğme gibi yeşil, dokunma tepki vermiyor (kodda disabled, `web/js/study.js:138`) (089).
- Ayarlar > Bizi destekle: "Destek seçenekleri şu an Google Play'den yüklenemedi." dar sütuna kırılıyor (emülatörde faturalama yok; yerleşim yine de bozuk) (186).
- Portre tek sayfa görünümünde ileri çevirirken alttan 4. sayfa görünüp 3. sayfaya inilmesi şaşırtıyor (kitap fiziği olarak doğru, hata saymadım) (r_late_hold).
- "Bizi destekle" yazısı kitap ızgarasının üstünde yüzüyor.
- Profil "8 Kitap" ile kitaplık sayısı bir ara "Tümü · 7" farklıydı (SUSPECTED).
- İngilizce Efai'de üçüncü öneri giriş kutusunun arkasında kırpık (211_en_efai).
- Sayfa 3/4 iken alt kaydırıcı bir kez 0 konumunda görüldü (SUSPECTED, 207_en_kl).

## 2. Sayfa çevirme hissi (3B kitap)
| Tutuş | Gözlem | Kanıt |
|---|---|---|
| Üst köşe, yavaş, basılı | Üst köşe kalkıp kıvrılıyor; kıvrım kenarı parmağın belirgin sağında (yaklaşık 60-70 küçük-görüntü pikseli) | h1_top |
| Alt köşe (x 440) | Alt köşe içeri kıvrılıyor, köşeye duyarlı; kâğıt parmağın altında değil, geriden geliyor | h7_bot |
| Alt sağ köşe (x 495) | Kalem düğmesi sürükleniyor (U-07) | h2_bot |
| Orta | Sayfa hareket ediyor ama tutulan nokta parmağı izlemiyor; kenar parmaktan uzakta | h3_mid |
| Dış kenar (x 505) | Android geri hareketi (U-06) | h4_edge |
| Çapraz | Kıvrım eğimi parmağa uyuyor | h8_diag |
| Dikey | Sayfa oynamıyor | h9_up |
| Erken bırakma | Sayfa geri döndü | r_early |
| Geç bırakma | Çevirme tamamlandı | r_late |
| Geri yönde | Sol sayfa doğal biçimde geliyor, geri dönüş çalışıyor | back_hold |

Sonuç: görsel olarak gerçek kâğıt gibi; "parmağın tuttuğu yer elde kalıyor" hissi YOK. Ses duyulamadı.

## 3. Kara delik
Efai sekmesinde çok iyi görünüyor, yazının üstünde durmuyor, başlık ve öneriler rahat okunuyor (081). Kitap üstündeki panelde yalnız küçük ikon var, metni rahatsız etmiyor. Ancak panel sayfanın tamamına yakınını kapattığı için sorduğun parçayı okurken göremiyorsun; yanıt alanı ekranın yalnız yaklaşık üçte biri (062-065). Kare hızı ölçülmedi.

## 4. Kullanılabilirlik tablosu ("yardımsız bulunur ve kullanılır mı?")
Dokunuş sayısı kitaplıktan veya belirtilen ekrandan.

| Eylem | Dokunuş | Yardımsız? | Puan | Not |
|---|---|---|---|---|
| Tur / ilk açılış | 1 (Atla) veya 11 sayfa | Evet | 7 | 11 sayfa uzun; intro her açılışta |
| Kitap ekle | 3 (+ sistem seçicide klasör) | Evet | 8 | tek dosya |
| Kitap aç | 1-2 | Evet | 8 | mod sorusu net |
| Sayfa çevir | 1 | Evet | 7 | kenar çakışması |
| Yakınlaştır | çift dokunuş | İpucuyla | 8 | net; çizgi romanda kenar bölgesinde çift dokunuş sayfa çeviriyor |
| Menüyü açmak | 1 (ortaya) | İpucu gerekir | 6 | çubuk birkaç saniyede kayboluyor |
| Metin seç + vurgula | 2 | Uzun basmayı bilen | 7 | kayık seçim |
| Sayfaya not | 5 | Zor | 5 | araçlar etiketsiz ikon |
| Vurgu/not listesi | 3 | Zor | 4 | Notlar sekmesinde yok |
| Kitapta arama | 2 | Evet | 8 | |
| Gece kâğıdı | 3 | Orta | 6 | ayar ikonunun arkasında |
| İçindekiler | 2 | Evet | 7 | denenen dokunuşta çubuk gizlenmişti; liste açılışı DOĞRULANMADI |
| Araçlar (çeviri, OCR, PDF araçları) | 2 | Zor | 5 | etiketsiz ızgara; liste çok uzun (araması var) |
| Kitaptan Efai'ye sor | 1 | Evet | 8 | yanıt dili hatalı |
| Efai yeni sohbet / geçmiş | 3 / 2 | Evet | 8 | kitap içi sohbetler de listede |
| Çalışma modu, soru üret | 3 + kaydır | Orta | 6 | üret düğmesi ekranın altında |
| Office düzenle | 2 (yalnız pencerede) | Zor | 3 | U-01, U-05 |
| Çizgi roman seçenekleri / yön | 2 | Evet | 8 | |
| Çizgi romanı 3B aç | 4 | Zor | 4 | |
| Profil / dil | 1 / 2 | Orta | 7 | dil profil resminin arkasında |
| Ayarlar | 1 | Evet | 9 | aramalı |
| Pejo (topluluk) | 1 | Ad anlamsız | 6 | "Pejo"nun ne olduğu ikondan anlaşılmıyor |
| Giriş ekranı | 2 | Evet | 8 | yalnız görüntülendi |

**Zor bulunanlar:** Office Düzenle; kitaptaki vurgu/not listesi; araçlar (ızgara ikonu); okuma ayarları/gece (sürgü ikonu); gizli üst-alt çubuk; kalem araçları (yazısız); dil (profil resmi); Efai geçmişi (hamburger); çizgi romanı 3B açma; çizgi roman yönü/akışı.

## 5. Senaryo durumu
- A (PDF): ekleme, açma, çevirme, yakınlaştırma, seçim, vurgu, not, force-stop sonrası konum ve işaretler KORUNDU (048-050).
- B: CBZ ve RTL resimli EPUB 2B'de net, boş sayfa/anlamsız metin görülmedi. Metin EPUB (isik.epub) 3B'de Türkçe karakterlerle düzgün; kapağın düz mavi olması dosyanın kendi kapağı.
- C: yukarıda. Çalışma modu 5 Türkçe soru üretti, test açıldı.
- D: DOCX/XLSX/PPTX açıldı, düzenlendi, kaydedildi. DOCX ve PPTX yeniden açılışta kalıcı; XLSX yalnız kayıt iletisi ve editörde görüldü. Kaydetmeden çıkışta uyarı var (206).
- E: Pejo oturumsuz: Keşfet boş durum, arama ekranı açılıyor; zil, yazma düğmesi ve avatar giriş ekranına gidiyor. Hesap oluşturulmadı, paylaşım yapılmadı.

## 6. Test EDİLMEDİ
İki parmakla yakınlaştırma (adb ile yok); PDF görüntüleyici modu; yerel önizleme okuyucuları; fotoğraf albümü; belge tarama; not defteri/hızlı not oluşturma; içindekiler/yer imleri/küçük resimler; vurgu silme; yatay yön; gerçek cihaz; oturum açık hesap, paylaşım, bildirim; reklamlar (görülmedi); büyük/bozuk/parolalı PDF ve EPUB (broken.epub, corrupt.pdf, locked.pdf, photo.pdf, pages40.pdf, old.epub); resimli.epub (üretildi, açılmadı); dışa aktarma/paylaşma/yazdırma; sesli okuma; çeviri; kavram haritası; OCR; PDF araçları; yedekleme; diğer 11 dil; sesler; performans/kare hızı; 2.5.0 sürümünün çalıştırılması.
