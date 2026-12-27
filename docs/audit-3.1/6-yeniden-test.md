# Pagae 3.1.0 yeniden testi (emulator-5554, 26.12.2026)

Release uygulama (güncellenmiş, veri korunmuş) ve `.dev` (devtools). Betik ve görüntüler: test klasörü. Proje dosyaları değiştirilmedi; canlı servise istek/soru gönderilmedi.

| Madde | Sonuç | Kanıt |
|---|---|---|
| A güncelleme: kitaplar, okuma yeri, işaretler | PASS | release: 10 kitap, %67 ve %15 konum, "2 işaret · 1 not" duruyor |
| A güncelleme: ayarlar | NOT TESTED | güncellemeden önce ayar değiştirilmemişti |
| Açılışta arayüz dili | **FAIL** | TR arayüzde "All · 10", "Favorites", "10 pages" (release + dev, 3/3 soğuk açılış) |
| B1 normal çevirme | PASS | düğme, sürükleme, kenar dokunuşu: 1 indeks = 1 ses |
| B2 yarıda bırakma (6 biçim, pointercancel dahil) | PASS | indeks 0, ses 0 |
| B3 ilk/son sayfa | PASS | indeks 0, ses 0 |
| B4 hızlı art arda | PASS | 8x go(): 1 çevirme 1 ses; 6 kaydırma: 2/2 |
| B5 ileri/geri x3 | PASS | 6/6 |
| B6 animasyon sırasında dokunuş, ikinci parmak | PASS | 2/2, 2/2, 0/0 |
| B7 yavaş sayfa (2,5 s) | PASS | 1/1 |
| B8 ses kapalı/açık | PASS | kapalı: 0 ses kaynağı; açık: 1 çevirme sesi |
| B9 arka plan ve dönüş (native HOME, sürüklerken dahil) | PASS | pointercancel, indeks 0, ses 0; sonraki kaydırma çalışıyor |
| B10 başarısız sayfa | PASS | indeks değişti, 1 ses, "Sayfa 33: qa fail" bildirimi |
| C tutma: köşe alt/üst, kenar, sayfa ortası | PASS | çözücü koordinatından hata 0,0 css px (ekran pikselinden değil); görüntüde yer işareti sapması yaklaşık 10 cihaz px içinde |
| C bırakma iki yönde, sıçrama | PASS | dönüş ve tamamlama; kare başı ilerleme en çok 0,115 |
| QA-01 çoklu seçim çubuğu | PASS | 5/5 düğme üstte, alt menü gizli |
| QA-02 kitap içi arama İ/ı | PASS | `PdfSearch.regex` cihazda: inşaat, INŞAAT, istanbul, IŞIK, ÇALIŞMASI eşleşti (arayüzden değil) |
| QA-03 kitaplık araması | PASS | KUANTUM FİZİĞİNE, EFAİ, DERİNLİKLERİ bulundu |
| QA-04/05 sesler | PASS | B2 |
| QA-06 atlama kuyruğu | PASS (sınırlı) | 40 sayfada 20 atlama: kuyruk en çok 8, sonda 6 doku |
| QA-07 WebGL bağlam kaybı | PASS | kayıp ve geri gelme sonrası sayfalar çiziliyor |
| QA-08 force-stop | PASS (not) | 0,3 s sonra konum kayıtlı; kaydırmanın hemen ardından (0 s) son hareket kayboluyor |
| QA-09 kesik EPUB | PASS | "Bu dosya yarım inmiş görünüyor..." |
| QA-10 yazı tipi 2.0 | PASS (küçük) | alt menü yalnız etkin etiket ("Kita…"), çipler kesik, "Dosya ekle" kartı örtüyor |
| QA-11 web zaman aşımı | NOT TESTED | kodda 40 s (`net.js` `within`); asılı sunucu denenmedi |
| E DOCX'e tam cümle, imleç | PASS | cümle tek seferde, imleç sonda |
| E Office düzenleyicide kaydet ve kitapta görme | PASS | "Kitaplığında kaydedildi", metin kitapta |
| E Office kitabında kalemle düzenleyici | **FAIL** | okuma çubuğu kalemi (`.js-oedit`) docx/xlsx'te hep gizli; yuvarlak kalem çizim paleti açıyor |
| E küçük XLSX okunur mu | PASS (sınırda) | hücreler okunuyor, yazı küçük |
| E kenardan çekme, sayfanın alt 200 dp'si | PASS | iki kenar: sayfa döndü, kitap açık |
| E kenardan çekme, sayfanın üst/orta kısmı | **FAIL** | sağ kenar y=1200 ve 700 (cihaz px): geri hareketi, kitap kapandı |
| E yuvarlak düğmeler sayfayı örtmüyor | PASS | dikey ve yatayda sayfanın dışında |
| E Notlar sekmesi kitap işaretleri | PASS | "Kuantum Fiziğine Giriş 2 işaret · 1 not" |
| F native 3B kitap: açılış, çevirme, tutma, geri | PASS | BookActivity; yaprak parmakla kalkıp geri döndü; çökme yok |
| F "PDF'leri yeni 3B kitapta aç" otomatik açılış | NOT TESTED | motor kapalıyken anahtar açıldı, sonra elle `s-nbook` ile açıldı; otomatik yol doğrulanamadı |
| F native tutma sırasında siyah bant | SUSPECTED | tek karede sağ/alt siyah şerit (`rt/native_hold_black.png`), 2,5 s beklemede yok; emülatör |
| G Efai | PASS | kara delik çiziliyor; 20 sekme değişimi; başka sekmede ve arka planda 0 çizim; dönüşte sürüyor |
| H çökme/ANR, WebView hataları | PASS | FATAL/ANR 0, crash tamponunda uygulama 0, betik istisnası görülmedi |

## FAIL ayrıntıları
1. **Açılışta İngilizce raf metinleri (3.0.0 emülatör görüntülerinde Türkçeydi).** Adım: dil Türkçe, sistem en-US, uygulamayı kapatıp aç. `Lumen.i18n.t('All')` sonradan "Tümü" döndürüyor: ilk raf çizimi sözlük yüklenmeden yapılıyor. Şüpheli: `web/js/i18n.js:43-46` (`load(cur)` ancak DOMContentLoaded'da), `web/js/library.js:38`. Öneri: sözlükten hemen sonra `load`, veya DOMContentLoaded'da rafı yeniden çiz. Sistem dili Türkçe olan cihazda denenmedi.
2. **Okuma çubuğundaki düzenleme kalemi hiç görünmüyor.** Adım: DOCX/XLSX'i Kitap olarak aç. `isOffice`, `canStudio`, `canEditOffice` true, ama iki `.js-oedit` de `hidden`. Neden: `web/js/nav.js:21` `A.hooks.opened = ...` öncekini çağırmadan eziyor; `web/js/app.js:538`'deki sarmalayıcı kayboluyor.
3. **Kenar koruması yalnız sayfanın alt 200 dp'si.** `web/js/notes.js:56` (`a = b - 200`), `MainActivity.kt:429-431`. Android her kenarda en çok 200 dp dışlamaya izin veriyor; üst/orta bölgede geri hareketi kalıyor. Öneri: bandı sayfanın ortasına almak ve/veya geri tuşunda kitaptayken onay ya da tam ekran (immersive) kullanımı.

## Test edilmeyenler
Gerçek cihaz; ayarların güncellemede korunması; native ses ve native tutma hassasiyeti; otomatik native açılış; QA-11; XLSX düzenleyip kaydetme; sistem dili Türkçe iken dil hatası; FPS/bellek.

Bırakılan durum: iki uygulama kapalı, font 1.0, otomatik döndürme açık, rotation 0, `emu` kilidi bırakıldı. `.dev` uygulamasına test kitapları eklendi (kesik EPUB, DOCX, XLSX, PDF); `.dev` içinde pdfMode=book ve defpdf ayarı kaldı; native PDF motoru ve otomatik native kitap kapalı.

## İkinci yeniden test (yeni `.dev` derlemesi)
| Madde | Sonuç | Kanıt |
|---|---|---|
| 1 soğuk açılışta Türkçe raf | PASS | 3/3 (yükleme bitince): "Tümü · 7", "Favoriler", "N sayfa" |
| 1 not: ilk boyama | gözlem | DOMContentLoaded 5-12,5 s (emülatör); öncesinde alt menü ve arama İngilizce görünebiliyor |
| 2 DOCX/XLSX kalemi (Kitap + görüntüleyici) | PASS | 4/4 görünür, OfficeStudioActivity açılıyor; PDF'te 2/2 gizli |
| 3 kenardan geri, sağ/sol, y=700/1200 | PASS | 4/4: ilkinde bildirim, 3 s içinde ikincisinde kapanıyor; 3 s sonra yine yalnız bildirim |
| 3 KEYCODE_BACK; açık sayfa (arama, gezinme, hızlı ayar) | PASS | hemen kapandı; kaydırma yalnız sayfayı kapattı |
| 3 alt köşeden çekme | PASS | sağ 11→12, sol 11→10 |
| 4 tutma (köşe, dış kenar, orta) | PASS | beklemede hata ≤0,1 css px (çözücüden); köşede ilk karelerde ~10 px, sonra 0,1; görüntüde sıçrama yok |
| 4 ses | PASS | dönüşte 0, tamamlanan çevirmede 1 (3/3) |
| 5 simge ve açılış ekranı | PASS | "Pagae Dev" simgesi ve splash `brand/old/web` ile aynı (lacivert zeminde krem açık kitap, altın yıldız; mor/mavi parıltılı değil). `com.ahmetefe.pagae` (eski derleme) hâlâ 3.0 simgesinde |
| 6 FATAL/ANR | PASS | Pagae için 0; logdaki 3 ANR system_server/başlatıcı giriş pencereleri (emülatör) |
| 6 JS hatası | FAIL | `RangeError: Maximum call stack size exceeded`, `web/js/nav.js:113-125` `pumpThumbs`: gezinme sayfası açıkken kitap kapatılıp açılınca `src !== s` ve kuyruk dolu kalıp kendini sonsuz çağırıyor (3.0.0'da da var). Öneri: `finally` koşuluna `&& src === s` |

> Son not: 6. maddedeki JS hatası bu testten sonra düzeltildi (`nav.js pumpThumbs`). Otomatik testi eski kuralla kalıyor, yeni kuralla geçiyor. İlk boyamadaki İngilizce yazılar da ilk betikten hemen sonra çevriliyor.
