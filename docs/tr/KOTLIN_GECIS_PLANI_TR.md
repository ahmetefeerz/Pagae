# Pagae — Kotlin geçiş planı, özellik envanteri ve grafik mimarisi

Bu belge iki istemin (Kotlin'e geçiş + üst düzey 3D kitap motoru) 1. ve 2. adımıdır: mevcut ürünün envanteri, mimari karar ve aşamalı plan. Sonunda bu turda **gerçekten yapılan** ilk Kotlin adımı (K1) ve dürüst durumu yer alır.

## 1. Mevcut ürün (koddan çıkarıldı)

- **Platform:** yalnızca Android (minSdk 24, targetSdk 36). Paket `com.ahmetefe.pagae`.
- **Kabuk:** tamamı Kotlin (K2'den beri): `MainActivity.kt`, `FileIo.kt`, `Speech.kt`, `PdfEngine.kt`. Java dosyası kalmadı.
- **Uygulamanın kendisi:** WebView içinde 58 JavaScript modülü, yaklaşık 880 KB kaynak. Arayüz HTML/CSS, 13 dil.
- **PDF:** pdf.js (çizim, metin, arama, bağlantı, parola). Düzenleme: pdf-lib. Office: kendi ayrıştırıcılar + mammoth. OCR: Tesseract (WASM).
- **3B kitap:** WebGL2 üzerinde kendi motorumuz (`engine.js`, `reader.js`, `bookcover.js`, `gfx.js`, GLSL gölgelendiriciler). Sayfa kıvrımı gerçek ağ deformasyonu.
- **Veri:** IndexedDB (`lumen`: `books` + `files`; `pagae-kv`: notlar, desteler, tanınan metin), localStorage (ayarlar).
- **Efai:** Vercel üzerindeki vekil sunucu üzerinden Groq; anahtar uygulamada yok.
- **Testler:** 43 tarayıcı testi + vekil sunucu testleri.

## 2. Özellik envanteri ve geçiş kontrol listesi

Durum: ☐ taşınmadı (JS'te çalışıyor) · ◐ kısmen Kotlin · ☑ Kotlin'de.

| # | Özellik (bugünkü davranış) | Bugünkü yer | Kotlin karşılığı | Aşama | Durum |
|---|---|---|---|---|---|
| 1 | Açılış, karşılama turu, ipuçları | `onboard.js`, `guide.js` | Compose ekranları | K4 | ☐ |
| 2 | Kitaplık: raf, son okunanlar, arama, sıralama, koleksiyon/çalışma alanları, alt gezinme | `library.js`, `hub.js`, `app.js` | Compose + Room | K4 | ☐ |
| 3 | Dosya ekleme: seçici, paylaş/birlikte aç, boyutu bilinmeyen dosyalar, doğrulama, hata türleri | `app.js`, `FileIo.kt` | SAF + `ImportRepository` | K2 | ◐ (kopyalama ve hata türleri Kotlin'de; doğrulama JS'te) |
| 4 | PDF sayfa çizimi | pdf.js | `PdfEngine.kt` (PDFium) | **K1** | ◐ (deneysel, varsayılan kapalı) |
| 5 | PDF görüntüleyici: sürekli/tek/çift sayfa, sığdırma kipleri, yakınlaştırma, döndürme, tam ekran, çift dokunma seçenekleri | `viewer.js`, `vview.js` | Compose + karo çizimi | K3 | ◐ (yakınlaştırmada keskin bölge çizimi yapıldı; ekran hâlâ JS) |
| 6 | 3B kitap: kapak, sırt, yığın, kıvrım, sürükle/dokun/ses tuşu/klavye, odak (tek sayfa) ve çift sayfa | `reader.js`, `engine.js`, `bookcover.js` | `GLSurfaceView` + Kotlin motoru | K5 | ☐ |
| 7 | Grafik düzeyleri, otomatik seçim, uyarlamalı çözünürlük, termal, tanılama | `gfx.js` | `GraphicsConfig` | K5 | ☐ |
| 8 | Kâğıt renkleri, gece temaları, okuma odası arka planı, belgeye özel ayar | `paper.js`, `themes.js`, `skins.js`, `prefs.js` | DataStore + tema | K4 | ☐ |
| 9 | Arama (belge içi), içindekiler, küçük resimler, sayfaya git | `search.js`, `nav.js` | PDFium metin + Compose | K3 | ☐ |
| 10 | Metin seçme/kopyalama, vurgu, altı çizili, çizim, yapışkan not, metin kutusu, imza, resim | `annots.js`, `notes.js`, `textbox.js`, `penfx.js`, `selmove.js` | Compose katmanı + Room | K3 | ☐ |
| 11 | PDF araçları: birleştir, böl, sıkıştır, resme/metne çevir, düzleştir, karart, sayfa ekle | `pdftools.js`, `pdfplus.js` | PdfBox-Android ya da pdf-lib'i koru | K6 | ☐ |
| 12 | Tarama (kamera), OCR | `scan.js`, `ocr.js` | CameraX + ML Kit | K6 | ☐ |
| 13 | Yeniden akış (reflow), odak okuma, sesli okuma, çeviri | `reflow.js`, `focus.js`, `tts.js`, `translate.js` | Compose + TextToSpeech | K6 | ☐ |
| 14 | Office: DOCX / XLSX / PPTX görüntüleme | `office.js`, `docview.js` | Ayrıştırıcıyı koru (WebView adası) ya da POI | K6 | ☐ |
| 15 | Efai: bağlamlar, sohbet, kaynak sayfa, görsel, çoklu belge, bildir, görünüm | `efai.js`, `chat.js`, `multidoc.js`, `report.js`, `efailook.js` | Ktor/OkHttp + Compose | K4 | ☐ |
| 16 | Çalışma: kartlar, testler, sınav, aralıklı tekrar, kavram haritası, ilerleme | `study.js`, `study_core.js`, `conceptmap.js` | Kotlin mantık + Compose | K4 | ☐ |
| 17 | Yedekleme/geri yükleme, paylaş/yazdır/kaydet | `backup.js`, `MainActivity.kt` | Kotlin | K2 | ◐ (paylaş/yazdır/kaydet Kotlin'de; yedek dosyası JS'te) |
| 18 | 13 dil, erişilebilirlik, hareketi azalt | `i18n.js`, `a11y.js` | `strings.xml` (dışa aktarım betiğiyle) | K4 | ☐ |
| 19 | Parolalı / bozuk / boş dosya durumları | `sources.js`, `app.js` | `PdfRepository` hata türleri | K3 | ☐ |
| 20 | Kullanıcı verisinin taşınması (kitaplar, notlar, desteler, konum, ayarlar) | IndexedDB + localStorage | Room/DataStore'a tek seferlik, geri alınabilir aktarım | **K4'e alındı** | ☐ |

Kural: bir satır ☑ olmadan JavaScript karşılığı silinmez. Her aşamadan sonra uygulama çalışır ve yayınlanabilir kalır.

## 3. Mimari karar

**Hedef:** Kotlin, tek etkinlik, Jetpack Compose arayüz; 3B kitap için `GLSurfaceView` üzerinde OpenGL ES 3.x; PDF için platformun PDFium'u.

**Neden "hepsini birden yeniden yaz" değil:** 58 modül ve 20 özellik ailesinin tek seferde yeniden yazımı aylar sürer ve her özelliğin gerileme riski vardır. İstemin kendi kuralı da bu: aşamalı ilerle, her aşamada davranışı koru. Bu yüzden "boğma" (strangler) deseni: Kotlin modülleri köprünün arkasında devreye girer, WebView ekranları tek tek yerel ekranlarla değişir.

**Sınırlar (hedef paket yapısı):** `pdf/` (çizim, metin, hata türleri) · `book/` (geometri, kıvrım, malzeme, ışık, gölge, animasyon durumu) · `gfx/` (yetenek algılama, ön ayarlar, uyarlama) · `data/` (Room, DataStore, taşıma) · `import/` · `ai/` · `study/` · `ui/` (Compose).

**Bağımlılık gerekçeleri**
- **PDF çizimi — `android.graphics.pdf.PdfRenderer`:** platformun parçası (ek lisans ve boyut yok), PDFium tabanlı, bölge + matris çizimi destekler. Eksikleri: metin/arama/bağlantı ve parola yalnızca Android 15+ (`LoadParams`, `PdfRendererPreV` geri taşıması API 31+). Bu yüzden metin işleri K3'e kadar pdf.js'te kalır; K3'te `androidx.pdf` ya da PDFium sarmalayıcısı değerlendirilecek (Apache-2.0/BSD).
- **Grafik API — OpenGL ES 3.x:** minSdk 24'te her cihazda var, Kotlin'den doğrudan kullanılır, mevcut GLSL gölgelendiricilerimiz neredeyse aynen taşınır, MSAA için çoklu örneklemeli FBO verir. **Vulkan** bu sahne için (bir kitap, birkaç yüz üçgen, birkaç doku) ölçülebilir kazanç getirmez; sürücü çeşitliliği ve bakım maliyeti yüksektir. Seçilmedi.
- **Oyun motoru (Unity/Filament):** Filament (Apache-2.0) fiziksel tabanlı ışık, gölge haritası ve IBL'yi hazır verir; K5'te değerlendirilecek tek aday. APK'ya ~3–5 MB ekler; kıvrım ağı için özel köşe gölgelendiricisi gerekir. Karar K5'in başında bir prototiple verilecek.

## 4. Grafik hedefi için dürüst çerçeve

"It Takes Two / GTA VI kalitesi" bir yön olarak alındı: fiziksel tabanlı malzeme, yumuşak temas gölgesi, tutarlı ışık. Telefonda, okuma uygulamasında, 120 Hz'de gerçekçi olan şunlardır:

| Teknik | Karar | Not |
|---|---|---|
| Kıvrım deformasyonu | GPU köşe gölgelendiricisinde (bugünkü gibi), kalınlık ve arka yüz tonu ile | Mevcut matematik taşınır |
| Kenar yumuşatma | 4x MSAA yalnız geometri için; sayfa dokusu ayrı örneklenir, **TAA yok** (metinde hayalet yapar) | Düzey başına ayarlanabilir olacak |
| Gölge | Kitap→zemin ve kalkan sayfa→karşı sayfa için tek küçük gölge haritası + PCF; düşük düzeyde analitik gölge | Bugün analitik |
| Ortam örtülmesi | Cilt/sırt çevresinde pişirilmiş (baked) AO; ekran alanı AO yok (beyaz sayfayı kirletir) | |
| Yansıma | Kapakta küçük ortam küp haritası (IBL) + pürüzlülük; sayfada yalnız hafif saten parlama; **SSR yok** (bu sahnede titrer) | Bugün yordamsal ortam |
| Sayfa netliği | Yakınlaştırmaya göre **karo** (tile) çizimi; sabit tek doku yok | K3 + K5 |
| Işın izleme, küresel aydınlatma | Yok | Mobilde bu iş için gerekçesi yok |

Bunların hiçbiri bu turda yapılmadı; K5'in kapsamıdır.

## 5. Aşamalar

| Aşama | İçerik | Bağımlılık | Risk | Kaba süre* |
|---|---|---|---|---|
| **K1** | Kotlin araç zinciri + yerel PDF sayfa çizimi (köprü arkasında, geri düşüşlü) | — | Düşük | **Bu tur — yapıldı** |
| K2 | `MainActivity` → Kotlin; içe aktarma/paylaşım/yedek Kotlin'de; Room/DataStore şeması + IndexedDB'den geri alınabilir taşıma | K1 | Orta (veri) | 1–2 hafta |
| K3 | Yerel PDF görüntüleyici: karo çizimi, metin/arama/seçim, açıklamalar | K1, K2 | Yüksek | 3–5 hafta |
| K4 | Compose arayüz: kitaplık, ayarlar, Efai, çalışma; 13 dil | K2 | Orta | 4–6 hafta — **temel atıldı (bkz. 8)** |
| K5 | Kotlin 3B kitap motoru (OpenGL ES 3 / Filament prototipi), gölge haritası, IBL, MSAA FBO | K3 | Yüksek | 4–6 hafta — **çalışan ilk sürüm (bkz. 8)** |
| K6 | PDF araçları, tarama + ML Kit, Office, reflow, TTS; WebView'ın kaldırılması | K3–K5 | Orta | 3–5 hafta |

\* Tek geliştirici + bu tür oturumlarla tahmindir, taahhüt değildir.

## 6. K1 — bu turda yapılan

- Projeye Kotlin eklendi (Kotlin 2.1.20, AGP 8.10.1; R8 açık derleme başarılı).
- **`PdfEngine.kt`:** PDFium (`PdfRenderer`) ile sayfa çizimi. Baytlar uygulamanın özel önbelleğine parça parça kopyalanır, tamamlanınca açılır; en çok 2 belge açık tutulur; çizim WebView'ın arka plan iş parçacığında yapılır (arayüz kilitlenmez); piksel üst sınırı var; her hata (parolalı, bozuk, bellek) hata koduyla döner. Görüntü ham RGBA olarak aktarılır (kodlama/çözme yok). Dosya adı ya da içerik günlüğe yazılmaz.
- **`nativepdf.js`:** köprü; kitap dokuları, küçük resimler ve görüntüleyici sayfaları önce yerel motora sorar. Yerel taraf başarısız olursa ya da sayfanın en-boy oranı pdf.js ile uyuşmazsa **o sayfa** pdf.js ile çizilir. Parolalı PDF'ler ve kullanıcı döndürmesi pdf.js'te kalır.
- **Ayar:** Ayarlar → "Yerel PDF motoru (deneysel)". **Varsayılan kapalı**; cihazda ölçülene kadar böyle kalacak.
- **Tanılama:** panelde "PDF engine" satırı: hangi motor, iki motorun sayfa başına ortalama süresi, geri düşüş sayısı ve son hata.
- **Test:** 43/43 (yeni: yerel motor benzetimi — kullanım, bayt sayısı, hata ve biçim uyuşmazlığında geri düşüş).

**Doğrulanmayanlar:** `PdfEngine.kt` yalnızca derlendi; Android üzerinde hiç çalıştırılmadı (bu ortamda PDFium yok). Hız kazancı **ölçülmedi**. Yakınlaştırmadaki keskinlik bu adımla değişmedi (üst sınır hâlâ 4096 piksel; karo çizimi K3'te).

## 7. K2 ve K3 — yapılanlar ve bilinçli olarak ertelenenler

### K2 (kabuk)
- **`MainActivity.java` → Kotlin.** 626 satırlık kabuk dört dosyaya ayrıldı: `MainActivity.kt` (yaşam döngüsü, WebView, sistem çubukları, tam ekran, yön, tuşlar), `FileIo.kt` (başka uygulamalardan gelen dosyalar, önbellek klasörleri, `.part` + yeniden adlandırma, bilinmeyen boyut), `Speech.kt` (sesli okuma), `PdfEngine.kt`. Davranış satır satır korundu; köprüdeki 22 yöntemin adı ve imzası aynı. Sayfadan `null` gelebilecek her parametre artık güvenli (Kotlin'de istisna yerine sessizce geri döner).
- İçe aktarma hataları türlü hale geldi (`ImportFailure`, `ImportResult`).
- R8 açık yayın derlemesinde köprü yöntemlerinin hepsinin korunduğu doğrulandı.

**Ertelenen — veri tabanının Room'a taşınması (K4'e alındı).** Gerekçe: kitaplığı, notları ve desteleri okuyan kod hâlâ JavaScript. Veriyi şimdi Room'a taşımak, JavaScript'in her okuma/yazmayı köprüden yapması demek: kullanıcı verisine dokunan büyük bir değişiklik, karşılığında görünür bir kazanç yok ve cihazda denenemiyor. Doğru an, bu veriyi okuyacak Compose ekranlarının geldiği K4. O zaman tek seferlik, geri alınabilir aktarım yapılacak.

### K3 (PDF keskinliği)
- **Neden bulanıktı (koddan):** görüntüleyici her sayfayı en çok 11 megapiksellik tek resim olarak çiziyordu. 391 CSS piksel genişliğinde, 3,25x yoğunluklu bir ekranda bu sınır yaklaşık 2,2x yakınlaştırmada doluyor; 5x'te resim 2,3 kat gerilerek gösteriliyordu. Ayrıca ekran yoğunluğu 3 ile sınırlıydı (3,25x ekranda 1x'te bile %8 yumuşaklık).
- **Çözüm — görünen bölgenin yeniden çizimi:** tüm sayfa resmi yetmediğinde, ekranda görünen bölüm (kenarlarda küçük payla) ekranın gerçek çözünürlüğünde yeniden çizilip sayfanın üzerine yerleştirilir. Kaydırınca ve yakınlaştırınca 0,17 sn sonra yenilenir; gerekmediğinde kaldırılır. Bellek bir ekranlık kalır (üst sınır 8 megapiksel). Gece temaları ve mürekkep rengi bu katmana da uygulanır. Metin seçimi, arama vurguları, bağlantılar ve notlar ayrı katmanlar olduğu için etkilenmez.
- İki motorla da çalışır: pdf.js (görünüm kaydırmalı çizim) ve `PdfEngine.kt` (yeni bölge parametreleri: `x, y, tw, th`).
- Yoğunluk sınırı 3 → 4.
- **Ölçüm (masaüstü testi, 3x yoğunluk, 5x yakınlaştırma):** tüm sayfa resmi 2789×3944 (ekran pikselinin 0,48'i yoğunlukta); bölge katmanı ekran pikseliyle 1:1. Karşılaştırma görüntüsü: `pagae_yakinlastirma_netlik.png`. Otomatik test: yoğunluk, ekranı kaplama, bellek sınırı, kaydırmayı izleme, 1x'te kaldırılma.

**K3'te yapılmayanlar**
- Yerel metin/arama/seçim: Android'in PDF motoru bunları yalnız Android 15+ sürümünde veriyor; pdf.js'te kalıyor.
- 3B kitap modunda yakınlaştırma: sayfa dokusu hâlâ en çok 4096 piksel; bölge dokusu K5'in işi.
- Görüntüleyici ekranının kendisi (Compose) ve açıklama katmanları hâlâ JavaScript.
- Yerel motorun bölge çizimi yalnızca derlendi; Android'de çalıştırılmadı.

## 8. K4 ve K5 — yapılanlar, ölçülenler ve kalanlar

Bu iki aşamanın tamamı haftalar süren işlerdir (bkz. 5). Bu turda ikisinin de **çalışan, emülatörde denenmiş ilk dilimi** yapıldı; ikisi de uygulamada "önizleme" olarak duruyor ve varsayılan akışa dokunmuyor. Web uygulaması her şeyin asıl kaynağı olmaya devam ediyor.

### Önce: K1–K3 kodu ilk kez Android üzerinde çalıştırıldı
Bu ortama Android emülatörü kuruldu (Android 7 ve Android 14, yazılım GPU'su). Daha önce "yalnızca derlendi" diye bildirilen Kotlin kodu artık cihaz içi testlerle çalıştırılıyor (`ShellTest`, 8 test).
- **Gerçek bir çökme bulundu ve kapatıldı:** Android 7'de PDFium, PDF olmayan bir dosyayı reddettikten sonra açılan sonraki belgede yerel kodda çöküyordu (SIGSEGV). `PdfEngine.kt` üç önlem aldı: dosya PDFium'a verilmeden önce başlık ve `%%EOF` denetimi; Android 11 altında bir ret sonrası motorun o oturum için kapanması; çizim sırasında uygulama kapanırsa motorun kendini kapatıp ayarlarda bunu söylemesi.
- Uygulama kabuğu (başlatma, döndürme, geri), dosya kuralları ve PDF çizimi (tam sayfa ve bölge çiziminin piksel piksel uyumu) testle doğrulandı.

### K5 — Kotlin + OpenGL ES 3 kitap (önizleme)
- **`book/BookMath.kt`:** kamera, sayfa yığını geometrisi ve sayfa çevirme fiziği saf Kotlin'e taşındı. JavaScript motorunun ürettiği değerlerle karşılaştıran test: 3 kamera durumu, 7 yığın ağı, 15 sayfa çevirme / 647 adım — hepsi birebir.
- **Gölgelendiriciler:** web motorundaki 12 GLSL dosyası çalışma zamanı yamalarıyla birlikte `tools/export_shaders.js` ile dışa aktarılıp aynen kullanılıyor (tek kaynak).
- **`book/BookRenderer.kt`, `BookView.kt`, `BookActivity.kt`, `GlKit.kt`:** masa ve ışık, yumuşak gölgeler, kapak tahtası, sayfa yığını kenarları, duran sayfalar ve kıvrılan sayfa; sürükleyerek ve dokunarak çevirme, ses tuşları, dikeyde tek sayfa / yatayda çift sayfa, 4x MSAA isteği (yoksa MSAA'sız), yalnız hareket varken çizim. Sayfalar `PdfEngine` ile arka planda çizilip doku olarak yükleniyor.
- **Giriş:** Ayarlar → "Yerel 3B kitap (önizleme)". Yerel PDF motoru açık olmalı. Geri dönünce okuyucu kaldığın sayfaya gider.
- **Doğrulama (emülatör):** sahne çiziliyor, sayfa ileri ve geri çevriliyor (ekran görüntüleri: `pagae_k5_*.png`).

**K5'te henüz olmayanlar (web motorunda var):** kapanan kapak ve kapaktan ilk sayfaya geçiş, masa yansıması, eğim ışığı, kâğıt renkleri/gece temaları, yakınlaştırma, seçim/not/vurgu, grafik ön ayarlarının uyarlamalı çözünürlüğü, masa/ortam seçimi, gölge haritası ve IBL. PDF dışı kaynaklar (EPUB, Office, çizgi roman) yerel kitapta açılmaz.

### K4 — Compose + Room + DataStore (önizleme)
- **Araç zinciri:** Jetpack Compose (Material 3), Room (KSP ile) ve DataStore projeye eklendi; R8 açık yayın derlemesi başarılı. APK 29,0 → 30,3 MB.
- **`data/Library.kt`:** kitaplık listesinin yerel kopyası (Room). Web uygulaması listeyi (başlık, tür, sayfa, ilerleme, küçük kapak) köprüden gönderir; **kitap dosyaları kopyalanmaz**. Gelen veri güvenilmez sayılır: alanlar sınırlanır, yinelenen/bozuk satırlar atılır, kapak yalnızca küçük bir JPEG/PNG/WebP ise saklanır. Bu veritabanı silinse hiçbir şey kaybolmaz — taşımanın "geri alınabilir ilk adımı" budur.
- **`ui/LibraryActivity.kt`:** Compose kitaplık ekranı: kapaklı ızgara, ilerleme çubuğu, arama, sıralama (son okunan / başlık / ilerleme; seçim DataStore'da kalır), boş durumlar, uygulamanın dili. Kitaba dokununca Pagae o kitabı açar.
- **13 dil:** `tools/export_strings.js`, yerel ekranların metinlerini web uygulamasının çevirilerinden Android kaynaklarına yazar (tek çeviri kaynağı; eksik çeviri varsa derleme öncesi bildirir).
- **Giriş:** Ayarlar → "Yerel kitaplık (önizleme)".
- **Doğrulama:** birim testleri (liste kuralları, arama, sıralama) ve emülatörde uçtan uca test (veritabanına yazma, Türkçe ekran, dokunarak kitap seçme).

**K4'te henüz olmayanlar:** ayarlar, Efai, çalışma (kartlar/quiz), notlar, içe aktarma, PDF araçları ve görüntüleyici ekranları hâlâ web tarafında. Notlar, desteler ve ayarlar Room/DataStore'a taşınmadı. Yerel kitaplıkta klasör, etiket, silme, yeniden adlandırma yok. Açık tema ve tablet düzeni ayrıca ele alınmadı.

### Ölçülmeyenler (dürüst liste)
- Emülatör yazılım GPU'su kullanır: **kare süreleri gerçek telefon için hiçbir şey söylemez**, MSAA da emülatörde yok. Yerel kitabın 120 Hz davranışı, pil ve ısı yalnız gerçek cihazda ölçülebilir (etikete uzun basınca çözünürlük, MSAA ve kare süreleri görünür).
- Yerel kitap ve yerel kitaplık gerçek telefonda hiç denenmedi.
- **Android 14 emülatörü:** yerel kitap ve yerel kitaplık testleri Android 14'te ayrı ayrı geçti; ancak 8 testin birlikte koştuğu bir turda süreç çöktü ve emülatör sonrasında kararsızlaştığı için (sistem süreci yeniden başlıyor) nedeni incelenemedi, tekrar da üretilemedi. 8 testin tamamı Android 7 emülatöründe geçiyor. Bu açık bir sorudur; iki ekran da bu yüzden önizleme olarak kalıyor.
- Android 7 emülatöründeki sistem WebView'ı çok eski (sürüm 52) olduğu için web arayüzü orada çalışmıyor; yayın APK'sinin ayarlardan yerel ekranlara giden yolu bu yüzden uçtan uca denenemedi (köprü yöntemlerinin ve Room sınıflarının R8 sonrası APK'de durduğu ayrıca doğrulandı).

## 9. Çok oturumlu yol haritası ve K5-B (bu tur)

Karar (kullanıcı): kalan fazlar **sırayla, birden çok oturumda** bitirilecek; her oturum sonunda çalışan bir sürüm ve dürüst durum raporu verilecek.

| Sıra | İş | Durum |
|---|---|---|
| K5-A | Yerel kitabın temeli: sahne, sayfa çevirme | Bitti (bölüm 8); gerçek telefonda sorunsuz açıldı (kullanıcı bildirimi, ölçüm verisi yok) |
| **K5-B** | **Görünüm eşitliği, yakınlaştırma, uyarlamalı çözünürlük, okuma çubuğu** | **Bu tur — bitti** |
| K5-C | Kapanan kapak ve kapaktan ilk sayfaya geçiş, masa yansıması, eğim ışığı | Bitti (bölüm 10); oda resmi K5-D'ye kaldı |
| K5-D | Yerel kitapta metin seçip vurgulama, PDF'leri varsayılan olarak yerel kitapta açma, oda resimli temalar (bölüm 20) | Bitti |
| K4-B | Yerel kitaplık gerçek olur (ekleme, silme, klasör), ayarlar ekranı | Sonra |
| K4-C | Ayarlar (16), çalışma modu (17), açıklamalar (18), Efai sohbeti (19) bitti; Efai'nin resim/seçim/sayfa aralığı bağlamları ve Room'a veri taşıma K6'ya | Büyük ölçüde bitti |
| K6 | WebView'ın kaldırılması, tam test ve yayın | En son |

### K5-B'de yapılanlar
- **Görünüm okuyucudan gelir (`BookLook.kt`):** masa teması (iç/dış/parıltı renkleri, kapak bezi), kâğıt tonu (Sıcak, Vintage, Sepya, Gri, Gece, Kömür, OLED), mürekkep rengi, parlaklık, doku, animasyon hızı ve hareketi azalt ayarı. Web okuyucudaki o anki ayarlar köprüden gönderilir; yerel kitap aynı görünümle açılır. Kâğıt tonu web'deki hesapla aynıdır (gece kâğıtlarında açıklık ters çevrilir, renk korunur).
- **Yakınlaştırma:** iki parmakla ve çift dokunuşla (2,6×, en çok 5×), kaydırma kitabın dışına taşmaz; yakınlaşınca görünen sayfa daha yüksek çözünürlükte yeniden çizilir (GPU sınırına kadar, en çok 4096 px yükseklik). Sayfa çevirince yakınlaştırma kapanır.
- **Uyarlamalı çözünürlük (`RenderScale`):** grafik ön ayarı bir tavan koyar (Düşük 2,6 MP, Dengeli 4,6, Yüksek 7, Ultra 9,5); telefon kendi ekran hızını tutturamazsa 60 karelik pencerelerle adım adım düşer (1 → 0,9 → 0,82 → 0,74 → 0,66 → 0,6) ve bulunan adım ön ayar + ekran boyutu başına hatırlanır. Sayfa resimleri tam ekran çözünürlüğüne göre çizilmeye devam eder, yani metin netliği düşmez.
- **Okuma çubuğu:** ortaya dokununca üstte geri/başlık/yakınlaştırmayı sıfırla, altta sayfa kaydırıcısı ve "12 / 240". Kaydırma ile sayfa çevirme, boşluk/ok/ses tuşları. Ekran okuyucu için etiketler ve sayfa duyurusu; 48 dp dokunma hedefleri; çentik ve sistem çubuklarına göre boşluk.
- **Dil:** yerel kitabın metinleri de uygulamanın dilinde (13 dil).

### Doğrulama
- Birim testleri 12/12 (yeni: görünüm ayrıştırma, kâğıt tonları, parlaklık, çözünürlük adımları, yakınlaştırma sınırları).
- Cihaz içi 9/9 test, Android 7 emülatörü: sayfa çevirme, kaydırıcı atlaması, yakınlaştırma ve geri dönüş, gece kâğıdı + masa teması, hareketi azalt.
- Tarayıcı testleri: görünümün köprüden doğru gönderildiği (varsayılan, gece kâğıdı, mürekkep rengi).

### Bilinen sınırlar
- Uyarlamalı çözünürlüğün gerçek telefondaki davranışı ölçülmedi (emülatör yazılım GPU'su). Etikete uzun basınca çözünürlük, adım, MSAA ve kare süreleri görünür.
- Oda resmi olan özel masa temalarında yalnız renkler gelir, resim gelmez. Kitap başına farklı sayfa boyutu olan PDF'lerde tüm sayfalar ilk sayfanın oranıyla çizilir.
- Yerel kitapta yapılan yakınlaştırma/sayfa dışındaki hiçbir şey web okuyucuya geri yazılmaz (yalnız sayfa numarası döner).
- Android 14 emülatöründeki açıklanamayan tek çökme (bölüm 8) hâlâ açık soru; emülatör o sürümde kararsız olduğu için bu tur yeniden denenemedi.

## 10. K5-C — kapanan kapak, yansıma, eğim ışığı

- **Kapak (`CoverArt.kt`):** kitap başına bir kez telefonda çizilir: beş deri renginden biri (kitabın kimliğinden seçilir, aynı kitap hep aynı deriyi giyer; web'deki FNV-1a karmasıyla aynı), altın varak çerçeve, Pagae işareti, her uzunlukta ve yazıda başlığı kutusuna sığdıran yerleşim (önce boşluklardan böl, sonra küçült, sonra uzun kelimeyi tirele, en son üç nokta; Çince/Japonca/Korece harf arası bölünür), arkada yapımcı notu (uygulamanın dilinde). Gölgelendirici web motorununkiyle aynı dosyadır (`tools/export_shaders.js` artık kapak gölgelendiricisini de dışa aktarır).
- **Açılış/kapanış (`drawOpening`):** kapalı kitaptan açık kitaba tek kesintisiz sahne; kapak sırtı üzerinde gerçek 3B döner, sayfa bloğu düzden kavisliye geçer, sonunda her parça okuma karesindekiyle aynı yerdedir. Kitap ilk sayfadan açıldığında kapalı başlar ve 1,5 sn sonra kendisi açılır (dokununca hemen). İlk sayfadan geri, son sayfadan ileri gidince kitap kapanır; doğru yöne dokununca yeniden açılır. Hareketi azalt açıksa sallanma yok.
- **Ciltçi ayrıntıları:** sırt altında ipek kurdele, üstte şiraze.
- **Masa yansıması:** sayfaların masadaki yumuşak aynası (Pil tasarrufu ön ayarında kapalı; web'deki kapak ayarları — açık/kapalı, yansıma, eğim, malzeme, yansıma gücü — köprüden gelir).
- **Eğim ışığı (`Tilt`):** ivmeölçerden telefonun eğimi; küçük titremeler yok sayılır, ışık yumuşakça yeni yerine kayar; hem sayfa ışığını hem kapaktaki parlamayı hareket ettirir. Yalnız kitap ekrandayken dinlenir.

### Doğrulama
- Birim testleri 22/22 (yeni: başlık sığdırma 7 durum, deri seçimi ve karma, eğim filtresi, ön ayar kuralları).
- Cihaz içi 9/9 (Android 7 emülatörü): kitap kapalı başlayıp kendisi açılıyor; ilk sayfadan geri gidince ön kapak kapanıyor ve kapakta altın varak görülüyor; yanlış yön kapağı açmıyor; son sayfadan ileri gidince arka kapak kapanıyor; yeniden açılınca sayfa korunuyor. Ekran görüntüleri: `pagae_k5c_*.png`.

### Bilinen sınırlar
- **Eğim ışığı emülatörde denenemedi** (sensör yok); yön ve işaret web'deki tarayıcı açılarına göre hesaplandı, gerçek telefonda ters dönüyorsa tek satırlık düzeltmedir — lütfen dene.
- Kapak yazı tipi Android'in serif yazı tipidir; web'deki Georgia ile birebir aynı değildir.
- Kapak açılırken parmakla sürükleme yok (web'de de yok): dokunma ya da komutla açılır.
- Oda resmi olan özel temalarda kapak yansıması resmi değil stüdyo ışığını yansıtır.

## 11. Telefonu izleyen ışık — yeniden tasarım (versionCode 43)

Kullanıcı bildirimi: "Işık pek belli olmuyor." Neden: eski tasarım yalnızca ışığın yönünü değiştiriyordu; düz duran kâğıtta bu neredeyse hiç fark yaratmaz. Yeni tasarım tek bir kaynaktan (`gfx.js` içindeki gölgelendirici yaması) hem web okuyucuya hem yerel kitaba gider:

- **Kâğıtta:** sayfanın üzerinde gezinen sıcak bir ışık havuzu; lambaya doğru yumuşak bir geçiş; sayfanın lambayı yansıttığı yerde kayan geniş, saten bir parlama bandı; lambadan uzak köşede hafif gölge; cilt oluğunda lambaya sırtını dönen sayfa daha koyu; yandan vuran ışıkta kâğıt liflerinin hafif kabartısı.
- **Masada:** lamba ışığının masadaki havuzu telefonla birlikte kayar ve daha geniştir; kitabın gölgeleri lambanın tersine düşer; kapak tahtasının pahı lambanın geldiği yandan aydınlanır.
- **Kapakta:** parlama ve altın varaktaki ışıltı daha geniş bir alanda gezer.
- **Duyarlılık:** yaklaşık 26° eğim lambayı sonuna kadar taşır (önce 35°). Titreme filtresi aynı.
- Ayar kapalıyken ya da Pil tasarrufu ön ayarında her şey eskisiyle birebir aynıdır. Metin karşıtlığı: sayfa parlaklığı en çok yaklaşık ±%12 oynar.

Doğrulama: tarayıcı testi (eğim sayfadaki ışığı değiştiriyor, ayar kapalıyken değiştirmiyor, Pil tasarrufunda kapalı); yerel kitapta yeni gölgelendiriciler Android 7 emülatöründe derlenip çalıştı (9/9). **Gerçek sensörle hareketin yönü ve hissi yalnız telefonda görülebilir.**

Not (kullanıcı tanılaması): gönderilen tanılama çıktısı web okuyucuya aitti ("PDF engine: pdf.js … native switched off"); yerel 3B kitap, yerel PDF motoru kapalıyken açılamaz. Kapağın kendiliğinden açılması yalnız kitap **ilk sayfasından** açıldığında olur; başka sayfadan devam eden kitap kapaksız açılır, elle kapatılan kapak kapalı kalır.

## 12. Eğim sensörü uygulamadan okunuyor + K5-D ilk dilim: yerel kitapta arama (versionCode 44)

### Işık neden hiç görünmüyordu
Kullanıcı ikinci kez "hareket halindeki yansımaları göremiyorum" dedi. En olası neden tasarım değil, **veri**: web okuyucu eğimi tarayıcının `deviceorientation` olayından bekliyordu ve WebView bu olayı her telefonda sayfaya vermiyor. Tanılama panelindeki "tilt light: on" satırı yalnızca ayarın açık olduğunu gösteriyordu, sensörden veri geldiğini değil.
- **Düzeltme:** eğim artık uygulamanın kendisinde ivmeölçerden okunup sayfaya gönderiliyor (`LumenNative.tilt` → `Lumen.bookcover.feed`). Yalnız kitap açıkken, yalnız eğim gerçekten değişince; uygulama arka plana geçince durur. Tarayıcı olayı yedek olarak kalır.
- **Tanılama:** panelde yeni satır "Tilt sensor": veri geliyor mu, kaynağı (uygulama ivmeölçeri / tarayıcı), kaç okuma, lambanın o anki yeri.
- Işık biraz daha güçlendirildi (parlama bandı ve ışık havuzunun gezindiği alan).
- **Hâlâ ölçülmedi:** gerçek telefonda sensör verisinin geldiği. Yeni satır bunu ilk bakışta gösterir.

### K5-D ilk dilim: yerel kitapta arama
- **`BookSearch.kt` (saf Kotlin):** sonuçlar okuma sırasında, şu anki eşleşme, sonraki/önceki (başa sarar), boyanacak kutular.
- **Metin kaynağı:** platformun PDF metin arayüzü (`PdfRenderer.Page.searchText`, **Android 15 ve üstü**). Daha eski Android'de yerel kitapta arama yoktur; kullanıcıya ana okuyucunun aramasını kullanması söylenir.
- **Gösterim:** eşleşmeler sayfa resmine boyanır, yani sayfa kıvrılırken onunla birlikte kıvrılır; şu anki eşleşme turuncu, diğerleri sarı. Üst çubukta arama düğmesi, alan, "3 / 17", önceki/sonraki.
- **Doğrulama:** birim testleri 25/25; cihaz içi 9/9 (Android 7 emülatörü): kutuların sayfada görünüp temizlenince kaybolduğu ve eski Android'de aramanın düzgünce reddedildiği.
- **Denenemeyen:** asıl metin araması (Android 15+ gerekir; bu ortamda o sürümün emülatörü kararsız). Kutuların koordinat sistemi belgeye göre yazıldı (sayfa noktaları, sol üst köşe); telefonda kutular kaymış görünürse düzeltmesi küçüktür.

### K5-D'de kalanlar
Metin seçimi, vurgu ve notlar (web tarafındaki notlarla aynı veri), sesli okuma, oda resimli temalar; ardından yerel kitabın PDF'lerde varsayılan olması.

## 13. Işık huzmeleri, kare düşmeleri, kayan seçim, yerel kitapta sesli okuma (versionCode 45)

Telefon ölçümü (kullanıcı, build 44): **eğim sensörü artık çalışıyor** ("app accelerometer · 1352 readings"). Bildirimler: yansımalar güzel ama kare düşüyor; güneş ışığı huzmeleri isteniyor (esin: alçak güneşin ağaçların arasından süzülmesi); metin seçiminde mavi kutular kaymış.

### Işık huzmeleri (web okuyucu + yerel kitap, tek gölgelendirici)
- Sahnenin en üstüne eklenen (toplamalı) bir geçiş: ekranın hemen dışındaki lambadan yelpaze gibi açılan geniş ve ince altın huzmeler, lambanın yanında yumuşak bir hale, huzmelerin içinde ışığı yakalayan toz zerreleri. Telefon eğildikçe kaynak kayar, huzmeler birbirinin üzerinden geçer, zerreler paralaksla oynar.
- Kâğıttaki ışık havuzu daha altın tonda.
- Güç ön ayara bağlı (Dengeli 0,10 · Yüksek 0,15 · Ultra 0,18); Pil tasarrufunda ve eğim ışığı kapalıyken yok. Özgün bir tasarımdır; hiçbir oyunun görseli ya da kodu kullanılmadı.

### Kare düşmeleri
- Kâğıt kabartısı için eklenen iki ek doku araması kaldırıldı; aynı etki zaten hesaplanan dokunun eğiminden (`dFdx/dFdy`) alınıyor.
- Yalnız ışık hareket ederken sahne saniyede en çok 60 kez yeniden çiziliyor (önce 120): daha dengeli, daha serin. Sayfa çevirme tam hızda kalır.
- **Ölçülmedi:** bunun telefondaki etkisi. Ultra ön ayarda süper örnekleme + 4x MSAA açık; düşme sürerse uyarlamalı çözünürlük devreye girer ya da Yüksek ön ayar önerilir.

### Kayan metin seçimi
- Neden (büyük olasılıkla): WebView'ın 8 piksellik en küçük yazı boyutu sınırı. PDF üzerindeki görünmez metin katmanı sayfa küçükken bu sınırın altında kalıyor, ölçüler kırpılmış boyutla alınıyor, yakınlaştırınca seçim kutuları kayıyordu. Sınır 1 piksele indirildi.
- Bitişik parçaların üst üste bindiği yerlerdeki koyu şeritler giderildi (katman tek saydamlıkla boyanıyor).
- **Doğrulanamadı:** masaüstü tarayıcıda bu sınır olmadığı için hata burada üretilemedi; telefonda bakılmalı.

### K5-D ikinci dilim: yerel kitapta sesli okuma
- **`ReadAloud.kt` (saf Kotlin):** sayfa metnini cümlelere böler (satır sonlarını ve tirelenmiş kelimeleri onarır, çok uzun cümleyi virgül/boşluktan keser), yeri tutar, sayfa bitince haber verir.
- Üst çubukta ▶: sayfanın metni telefonun konuşma motoruyla okunur, sayfa bitince kitap kendisi çevrilir; metinsiz sayfalar atlanır; uygulama arka plana geçince durur. Metin kaynağı platform arayüzü (**Android 15+**); eskisinde ana okuyucuya yönlendirir.
- Doğrulama: birim testleri 29/29; cihaz içi 9/9 (Android 7 emülatörü; yeni gölgelendiriciler orada da derlendi). **Gerçek sesli okuma hiç çalıştırılmadı** (Android 15+ ve konuşma motoru gerekir).

### K5-D'de kalanlar
Metin seçimi, vurgu ve notlar; oda resimli temalar; yerel kitabın PDF'lerde varsayılan olması.

## 14. Işık huzmesi ayarı + K5-D üçüncü dilim: okuyucunun işaretleri yerel kitapta (versionCode 46)

Telefon bildirimi (build 45): huzmeler hoş ama fazla; kare düzeni daha iyi; seçim kutuları artık yerinde.

- **Işık huzmeleri ayarı:** Hızlı ayarlar → "Işık huzmeleri" anahtarı ve "Güç" kaydırıcısı (%10–%150). Varsayılan güç yarıya indirildi (%50). Telefonu izleyen ışık kapalıyken kaydırıcı soluk durur. Ayar yerel kitaba da gider.
- **İşaretler yerel kitapta (`BookAnnots.kt`):** web okuyucuda yapılan vurgular, alt/üst çizgiler, kalem çizimleri, şekiller ve not iğneleri kitapla birlikte gönderilir ve sayfa resmine boyanır (sayfayla birlikte kıvrılır). Vurgular açık kâğıtta çarpma, gece kâğıdında ekran karışımıyla — web'deki gibi. Çizimler web'in ürettiği yol verisinden çizilir, yani tüm şekil türleri aynıdır. Gelen liste güvenilmez sayılır (tür, renk, sayı ve boyut denetlenir).
- Yerel kitap salt gösterir; yeni işaret yapmak hâlâ web okuyucuda (kitap modunda zaten metin seçimi yoktu; seçim ve vurgulama PDF görünümündedir ve K4'te taşınacak).
- Doğrulama: birim testleri 31/31; cihaz içi 9/9 (yeşil vurgu, kırmızı kalem ve not iğnesi sayfada); tarayıcı testleri (ayar anahtarı ve kaydırıcı huzmeleri değiştiriyor; işaretlerin kısa biçimi).
- Bulunan ve düzeltilen hata: ilk denemede vurgular çok koyu çıkıyordu (saydamlık çarpma karışımıyla yanlış birleşiyordu); emülatör ekran görüntüsünde yakalandı.

### K5 durumu
K5-A/B/C tamam; K5-D: arama, sesli okuma, işaretlerin gösterimi tamam. Kalan: oda resimli temalar ve "PDF'lerde kitap modu yerel okuyucuyla açılsın" seçeneği (önce telefonda arama/sesli okuma/işaretlerin doğrulanması gerekir). Sıradaki büyük iş: **K4-B** — yerel kitaplığın gerçek olması ve ayarlar ekranı.

## 15. K4-B: yerel kitaplık artık işlem yapıyor (versionCode 47)

- **Raflar:** Tümü, Favoriler ve kullanıcının kendi koleksiyonları (web kitaplığındaki `fav`, `colls`, `deleted` alanları artık kopyada da var). Son silinenler hiçbir rafta görünmez.
- **Kitap menüsü** (basılı tut, karttaki ⋮ ya da ekran okuyucu eylemi): Aç, Favorilere ekle/kaldır, Yeniden adlandır, Sil (30 günlüğüne Son silinenler'e taşır; "Geri al" çubuğu çıkar).
- **Kitap ekle:** sistemin dosya seçicisi açılır; seçilen dosya uygulamanın mevcut içe aktarma hattından geçer (aynı denetimler, aynı hata mesajları).
- **Veri akışı (`LibraryOps`):** web uygulaması hâlâ kitaplığın sahibi. Yerel ekranda yapılanlar "şu kitap şu durumda olsun" biçiminde bir işlem listesine yazılır (aç/kapa değil, durum), ekran kapanınca web tarafına verilir ve gerçek kitaplığa uygulanır. Liste iki kez uygulansa da sonuç değişmez. Yerel kopya anında güncellenir; bir sonraki açılışta web'den yeniden eşitlenir. Kitap dosyalarına dokunulmaz.
- **Doğrulama:** birim testleri 33/33 (raflar, işlem listesi, başlık kuralları); tarayıcı testi (işlemler gerçek kitaplığa ulaşıyor, tekrar uygulanınca değişmiyor, bozuk girdi yok sayılıyor, kitap dosyası sağlam); cihaz içi 9/9 (Android 7 emülatörü: favori yıldızı, koleksiyon rafı, silinmiş kitabın gizlenmesi, veritabanı işlemleri, dokunarak kitap seçme).
- **Emülatörde denenemeyenler:** menünün ve yeniden adlandırma penceresinin parmakla kullanımı (testler veritabanı ve işlem listesi düzeyinde), dosya seçiciyle gerçek içe aktarma, işlemlerin ekran kapanınca web tarafına ulaşması (iki uç ayrı ayrı test edildi, aradaki köprü yalnız telefonda çalışır).
- **Bir test koşusu notu:** emülatörde aynı anda iki test koşusu çakıştığında bir kez sayfa çevirme testi, bir kez de dokunma testi düştü; tek başına temiz koşuda 9/9.
- **Kalanlar (K4):** koleksiyon oluşturma/düzenleme, çoklu seçim, dosya bilgisi, paylaş; ayarlar, Efai, çalışma ve notlar ekranları; verinin Room'a asıl taşınması (K6 ile birlikte).

## 16. Telefonda bulunan kitaplık sorunları + K4-C ilk dilim: yerel ayarlar ekranı (versionCode 48)

### Kullanıcı bildirimi (build 47)
"Geri alma yok ve böyle bir ekranda kaldı, yazılar da iç içe." Ekran görüntüsü: web kitaplığında "Tümü · 0", üst üste binmiş iki boş durum yazısı.

- **İç içe yazılar (web, eskiden beri vardı):** bütün kitaplar Son silinenler'deyken hem "Rafınız boş" hem "Bu koleksiyon boş" aynı anda çiziliyordu. Artık tek boş durum var ve altında **"Son silinenler · n"** düğmesi çıkıyor (çip sırasında ekran dışında kalıyordu; geri dönüş yolu görünmüyordu).
- **Geri alma:** yerel raftan silip dönünce web tarafında 9 saniye duran **"Son silinenler'e taşındı — Geri al"** çubuğu eklendi. Yerel ekrandaki geri alma çubuğu alta sabitlendi, vurgulu renkte, 20 saniye duruyor. Yerel kitaplığa **"Son silinenler · n"** rafı ve "Geri yükle" eklendi.
- **Bu turda emülatörde elle bulunan iki hata daha:** (1) yerel kitaplık açılır açılmaz ya da bir menü kapanınca arama alanı odaklanıp **klavye açılıyordu**; odak artık ekranın kendisinde duruyor, klavye yalnız alana dokununca açılıyor. (2) Geri alma çubuğu 10 saniyede kayboluyordu; yavaş kullanımda yetmiyordu.
- **İlk kez parmakla doğrulandı (emülatör, adb ile):** basılı tut → menü → Sil → çubuk → Geri al → kitap rafta, "Son silinenler" çipi kayboldu. Ekran görüntüleri: `pagae_k4b_menu_sil_gerial.png`.

### K4-C ilk dilim: yerel ayarlar ekranı
- **`SettingsModel.kt` (saf Kotlin):** ayarların kopyası ve değişiklik listesi (her ayar için son değer; başlangıca dönen değişiklik listeden düşer; sunulmayan dil/ön ayar seçilemez).
- **`SettingsActivity.kt` (Compose):** Dil (Otomatik + 13 dil), Grafik kalitesi (Otomatik / Pil tasarrufu / Dengeli / Yüksek / Ultra), Kapanan kapak, Masadaki yansıma, Işık telefonu izler, Işık huzmeleri + Güç kaydırıcısı, Yerel PDF motoru. Anahtarlar tek dokunma hedefi (ekran okuyucuda "anahtar" rolü), 13 dil.
- **Veri akışı:** kitaplıktaki gibi — web ayarların sahibi; değişiklikler ekran kapanınca geri verilir ve web'in kendi ayar kapılarından uygulanır (dil değişimi, ön ayar düğmesi, kapak ayarları, PDF motoru). Geçersiz değerler yok sayılır.
- **Giriş:** Ayarlar → "Yerel ayarlar (önizleme)".
- **Doğrulama:** birim testleri 36/36; tarayıcı testi (geçerli değişiklikler uygulanıyor, geçersizler yok sayılıyor); cihaz içi 11/11 (Android 7 emülatörü; ayarlar ekranı Türkçe açılıyor). Emülatörde bulunan hata: ekran ilk çipin odağı yüzünden başlığından kaymış açılıyordu — düzeltildi.
- **Denenmeyen:** ayarlar ekranındaki anahtarların parmakla kullanımı ve değişikliklerin telefonda web tarafına ulaşması.
- **Yerel ayarlarda henüz olmayanlar:** tema/masa, kâğıt, okuma ayarları, hesap/profil, yedekleme, erişilebilirlik seçenekleri — web ayarlarında duruyor.

## 17. K4-C ikinci dilim: yerel çalışma modu (versionCode 49)

- **`study/StudyCore.kt` (saf Kotlin, Compose'suz):** web'deki aralıklı tekrarın birebir karşılığı — kutu/vade hesabı (`grade`), sayımlar, konu başarıları, oturum kurma (vadesi gelenler → yeniler → zayıf konular, sınavda karışık), kısa cevabı anahtar kelimelerle kontrol, `StudySession` (çoktan seçmeli / doğru-yanlış, kart, yazılı cevap; tekrar modunda yanlış soru oturum sonuna bir kez daha eklenir; sınavda doğru/yanlış gösterilmez).
- **Eşlik kanıtı:** `tools/export_study_golden.js` web kodunu aynı tohumla çalıştırıp 27 oturum, 15 not verme ve 8 kısa cevap üretir (`study_golden.json`); `StudyCoreTest` Kotlin'in bunları birebir tekrarladığını doğrular (9/9).
- **`ui/StudyActivity.kt` (Compose):** desteler; destenin sayıları (tekrar zamanı / yeni / öğrenildi), Tekrar et, Kartlar, Sınav (10/20/40), konu süzgeci ve başarı yüzdeleri; oturum ekranı; sonuç (yüzde, süre, gözden geçirilecek yanlışlar). 13 dil, ekran okuyucu için başlıklar ve canlı bölgeler.
- **Veri akışı:** desteler web'den parça parça gelir (büyük olabilir), ekran kapanınca yalnız değişen kartlar ve oturum geçmişi geri verilir (`op: item` / `op: hist`), web kendi saklama yolundan uygular. Yapay zekâyla soru yazma web'de kaldı.
- **Giriş:** Ayarlar → "Yerel çalışma modu (önizleme)".

### Emülatörde parmakla bulunan hata
Oturumda dokunmalar ekranı güncellemiyordu ("Cevabı göster", şık seçme). Sebep: oturum nesnesi düz bir Kotlin nesnesi (JVM'de test edilebilsin diye Compose'suz); ekranı yeniden çizdirmek için verilen kullanılmayan "sürüm" parametresini Compose derleyicisi atlama kontrolüne hiç katmıyor. Çözüm: adım `key(oturum, sayaç)` içinde çiziliyor, her değişiklikte sayaç artıyor. Ayrıca: cevaptan sonra "Sonraki"/notlar küçük ekranda kendiliğinden görünür alana kaydırılıyor; dört not düğmesi genişliği eşit paylaşıyor (dar ekranda "Kolay" taşıyordu).

### Doğrulama
- **Elle, emülatörde (Android 7, adb dokunuşlarıyla):** kart çevir → "İyi"; yazılı cevap → "Doğru görünüyor" → "Doğru"; çoktan seçmelide yanlış şık → kırmızı/yeşil + açıklama, soru sona eklendi (3/4 → 3/5); doğru-yanlış; tekrar edilen soru doğru → Bitir → %75, gözden geçir listesi; sınav modu (seçim yalnız işaretleniyor, sonuç %50). Kapanınca geri verilen değişiklik listesi kayıtta görüldü: 4 kart + 1 geçmiş satırı, kutu/vade değerleri doğru.
- Birim testleri, tarayıcı testleri ve cihaz içi testler: bölüm sonundaki sürüm notunda.
- **Denenmeyen:** telefonda gerçek destelerle; değişikliklerin telefonda web tarafına ulaşması (tarayıcı testinde aynı işlem listesi uygulanıyor).

## 18. K4-C üçüncü dilim: yerel açıklamalar ekranı (versionCode 50)

- **`notes/NotesCore.kt` (saf Kotlin):** okuyucunun açık kitaptaki işaretleri (vurgu, altı çizili, üstü çizili, yapışkan not, kalem çizimi, şekil); web listesinin süzgeçleri (tür, renk, arama), gruplama (sayfa / renk / tarih), Markdown dışa aktarma, cihaz üstü özet (`Summary`, web'deki `Efai.summarizeLocal`'ın satır satır karşılığı) ve değişikliklerin son-durum listesi (`NotesEdits`: silinenler + son metni/rengi değişen notlar; geri alma).
- **Eşlik kanıtı:** `tools/export_notes_golden.js` web özetleyicisini 7 metin × 3 uzunlukta çalıştırır (`notes_golden.json`); `NotesCoreTest` cümle bölmeyi, seçilen cümleleri, anahtar kelimeleri ve dili birebir karşılaştırır (6/6).
- **Web'den daha iyi olan bir yer:** arama Türkçeye duyarlı katlamayla yapılıyor ("ISIK" → "Işık", "BELİRSİZLİK" → "belirsizlik"). Web listesi yalnız küçük harfe çeviriyordu; büyük İ hiç eşleşmiyordu.
- **`ui/NotesActivity.kt` (Compose):** arama, tür ve renk çipleri (renkler okuyucunun anlamlarıyla: Önemli, Dikkat…), gruplama, öğe sayısı; satırda tür · sayfa · anlam, metin (üstü çizili/altı çizili biçimiyle), çöp kutusu → "Açıklama silindi — Geri al" çubuğu (20 sn); nota dokununca düzenleme (metin, 5 renk, Sil, Sayfaya git, Kaydet); başka işarete dokununca o sayfaya gidilir; "Vurguları özetle" (cihaz üstü) ve "Not olarak paylaş" (Android paylaşım menüsü, Markdown).
- **Veri akışı:** web işaretlerin sahibi; ekrana kalem noktaları olmadan küçük bir kopya gider. Kapanınca `del` / `upd` listesi ve gidilecek sayfa döner; web bunları **tek bir geri alma adımı** olarak uygular (okuyucuda bir kez "Geri al" bütün yerel oturumu geri alır). Not olmayan işaretin metni, geçersiz renk, boş metin yok sayılır; aynı liste iki kez uygulanırsa hiçbir şey değişmez.
- **Giriş:** okuyucuda Açıklamalar listesi → "Yerel açıklamalar (önizleme)".

### Emülatörde parmakla bulunan ve düzeltilen
- Not düzenlerken klavye açılınca "Kaydet" klavyenin altında kalıyordu → bütün düğmeler metin alanının hemen altına alındı.
- Türkçe tür adları fiildi ("Vurgula", "Altını çiz") → "Vurgu", "Altı çizili"; "Geri Al" → "Geri al".
- Arama kutusunun yer tutucusu iki satıra taşıyordu; siyah renk çizgisi koyu zeminde görünmüyordu.

### Doğrulama
- **Elle, emülatörde (Android 7, adb):** "ISIK" araması → yalnız "Işık yalnızca bir dalgadır."; silme → çubuk → Geri al; not düzenleme (metin + mavi) → liste ve renk çipleri güncellendi; çizimi silme; özet (2 madde + anahtar kelimeler); paylaşım menüsü açıldı (Markdown başlığı kayıtta görüldü); vurguya dokununca ekran kapandı. Geri verilen: `[{"op":"del","id":"a3"},{"op":"upd","id":"a2","text":"Sınavda kesin çıkar tekrar","color":"blue"}]|5`. Hiçbir şey değişmeden kapanınca boş liste.
- Birim, tarayıcı ve cihaz içi testler: sürüm notunda.
- **Denenmeyen:** telefonda gerçek bir kitapla uçtan uca (dönüşte web'in değişiklikleri uygulayıp sayfaya gitmesi tarayıcı testinde doğrulandı).

## 19. K4-C dördüncü dilim: yerel Efai sohbeti (versionCode 51)

### Güvenlik (değişmedi, yeniden doğrulandı)
- Groq anahtarı yalnız Vercel'deki proxy'de. Kotlin istemcisi de web gibi proxy'ye gider: WebView'ın origin'i, web uygulamasının ürettiği kurulum kimliği ve sürüm başlıkları; proxy'nin kurulum/IP/gün sınırları aynen geçerli. APK'da `gsk_` 0.
- Claude seçilmişse okuyucunun **kendi** anahtarı yalnız bellekte tutulur, ekran kapanınca bırakılır; Groq modunda ekrana hiç gönderilmez (tarayıcı testi bunu denetliyor).
- Bulut onayı: web'deki "Efai yanıtlamadan önce" onayı yerel ekranda da soruluyor; "Telefonda tut" denirse ekran cihaz içi moda geçer ve web'de de Efai modu "cihaz" olur.

### Yapılanlar
- **`efai/EfaiCore.kt`:** web'deki katlama, dil tahmini, arama terimleri, BM25 pasaj dizini (`DocIndex`) ve bir soru için pasaj seçme (`gather`) satır satır Kotlin'de. JavaScript'in `\s` sınıfı birebir tanımlandı (Java'nınki yalnız ASCII), `/iu` düzenli ifadeleri `(?iu)` ile.
- **Eşlik kanıtı:** `tools/export_efai_golden.js` web kodunu (chat.js'deki `gather` dâhil) iki kitapta çalıştırır; `EfaiCoreTest` katlamayı, dili, terimleri, pasaj kesimini, 30 aramayı, 6 dağıtımı ve **120 soru-bağlam toplamasını** birebir karşılaştırır.
- **`efai/EfaiClient.kt`:** proxy'ye akışlı (SSE) istek, Claude'a doğrudan istek; hata kodları web'deki gibi sınıflandırılıyor (günlük telefon kotası, herkesin günlük sınırı, dakikalık sınır, sunucu yok, metin çok uzun, boş yanıt, internet yok). "Durdur" açık bağlantıyı anında keser.
- **`efai/EfaiSession.kt`:** chat.js `ask()` adım adım: telefonda arama → soru kitabın dilinde değilse modelden arama kelimeleri → pasajlar → (bulut yoksa en yakın pasajlar) → son 4 satır bağlam olarak → akışlı yanıt → atıflar yalnız gönderilen sayfalardan. Başarısız soru konuşmada iz bırakmaz.
- **Web'den iyi olan:** akış sırasında yarım gelen atıf ("[p.1") da gizleniyor; web'de bir an görünüyordu.
- **`ui/EfaiActivity.kt` (Compose):** konuşma balonları, kalın yazı, metin içinde dokunulabilir sayfa atıfları ve "Kullanılan sayfalar" çipleri (dokununca kitapta o sayfa), token bilgisi, Kopyala; hazır sorular (Kitabı özetle, Ana kavramlar, Sonuçlar, Basitçe anlat, Bu sayfayı özetle) ve **"Hangi sayfalarda?"** (yapay zekâsız, telefonda); Gönder/Durdur; sohbeti temizle; klavye açıkken giriş alanı klavyenin üstünde.
- **Veri akışı:** web, kitabın sayfa metnini "Efai'ye sor"un zaten tuttuğu önbellekten (yoksa bir kez çıkarıp önbelleğe yazarak) parça parça gönderir; konuşma web'in kitap başına sakladığı yerden gelir ve kapanınca yenisi oraya yazılır (açık Efai paneli de güncellenir). Sayfaya dokunulduysa kitap o sayfaya gider.
- **Giriş:** "Efai'ye sor" paneli → "Yerel Efai (önizleme)".
- **Henüz web panelinde kalanlar:** resim/grafik analizi (görsel model), seçili metin, sayfa aralığı/bölüm bağlamları, birden çok kitap, kart kaydetme.

### Doğrulama
- **Canlı sunucuyla:** Kotlin istemcisi gerçek proxy'ye bir soru gönderdi (JVM'de, `PAGAE_LIVE=1`): yanıt 48 parça hâlinde aktı, yalnız gönderilen sayfayı ([p.2]) gösterdi.
- **Emülatörde elle (Android 7):** geçmiş konuşma atıflarla göründü; cihaz içi modda soru → en yakın pasaj; "Hangi sayfalarda?" ("dalga" → s.2 ve s.4, katlamalı arama); sayfa çipine dokununca ekran kapandı ve geri verilenler doğru çıktı. Bulut modunda onay penceresi → İzin ver → (emülatörün internet erişimi yok) "Efai'ye ulaşılamadı… Tekrar dene"; soru konuşmadan geri alındı; onay "yes" olarak geri verildi.
- Birim, tarayıcı ve cihaz içi testler: sürüm notunda.
- **Denenmeyen:** telefonda gerçek internetle yerel ekrandan yanıt akışı (protokol canlı sunucuyla JVM'de doğrulandı; Android'in HttpURLConnection'ı Origin başlığına izin verir, masaüstü Java vermez — test bu yüzden özel ayarla çalışıyor).

## 20. K5-D: yerel kitapta metin seçimi, varsayılan açılış, oda resmi (versionCode 52)

### Metin seçip işaretlemek (Android 15+)
- **Uzun basış** bir kelimeyi seçer (titreşimle); parmak kaldırmadan sürüklemek seçimi uzatır; sonra iki tutamaç uçları ayarlar. Kitap seçim sırasında kımıldamaz; uzun basıştan önce başlamış sayfa kaldırma bırakılır.
- **Çubuk:** dört anlam rengi (vurgu), altını çiz, üstünü çiz, kopyala. İşaret **hemen** sayfa resmine boyanır (kâğıtla birlikte bükülür), alttaki "Vurgulandı · Geri al" 5 saniye geri almaya izin verir. Geri tuşu önce seçimi kapatır.
- **Nasıl:** Android 15'in `PdfRenderer.Page.selectContent` işlevi metni seçer; uçlar kelime başına/sonuna yaslanır (platform harf düzeyinde seçer: "elirsizlik" gibi yarım kelimeler oluyordu, emülatörde görüldü ve düzeltildi). Kutular satır satır birleştirilir (web'in `mergeRects` kuralı; web'in tek geçişte bıraktığı, sırasız gelen kutuların ayrı kalması burada birleştirme tekrar edilerek giderildi).
- **Ekrandan sayfaya:** seçim başlarken kitabın o anki kamerası ve açık sayfaların masadaki yerleri dondurulur (`PageMap`); parmak noktası sayfa noktasına, seçim kutuları perspektifli dörtgenlere çevrilir.
- **Okuyucuya dönüş:** kitap kapanınca yapılan işaretler web'in kendi biçiminde (`page, type, color, rects, text`) döner ve **tek geri alma adımı** olarak eklenir; geçersiz renk/tür/kutu atlanır, aynı liste iki kez gelirse bir kez eklenir.
- Android 14 ve öncesinde uzun basış bir kez "Android 15 gerekir" der.

### PDF'leri varsayılan olarak yerel kitapta açmak
- Ayarlar → "PDF'leri yerel 3D kitapta aç" anahtarı. Açıkken kitap modunda açılan bir PDF (yerel PDF motoru açıksa) yerel kitaba geçer; kaydırmalı görüntüleyici etkilenmez.

### Oda resimli temalar
- Resimli özel tema seçiliyse resim (en fazla 1600 px JPEG) kitapla birlikte gider: masada arka plan olarak, temanın karartmasıyla; parlak kapakta yansır. Kitap görüntüleyicide açıkken de seçili tema kullanılır (önceden varsayılan tema gidiyordu).

### Dizeler
- Yerel ekran dizelerinde dile özel düzeltmeler artık **anahtar başına** uygulanıyor; önceden aynı İngilizce metni paylaşan anahtarlara da sızıyordu ("Highlight" bir düğmede fiil, listede isim).

### Doğrulama
- **Android 15 emülatöründe (yeni kuruldu):** cihaz içi test uzun basış → "Belirsizlik" kelimesi; sürükleme → "Belirsizlik ilkesine göre konum ve momentum"; yeşil vurgu → sayfa resminde tam o satırda (ekran görüntüsü); kapanınca 1 işaret geri verildi. Emülatör çok yavaş olduğu için uygulamanın arka plan ANR'ı yüzünden öldürülmemesi için test sırasında hata ayıklama uygulaması olarak işaretlendi.
- Android 7 emülatöründe tüm cihaz içi testler (18) geçti; birim 66 (1'i canlı sunucu testi, kapalı), tarayıcı 46/46.
- **Denenmeyen:** gerçek telefonda tutamaçlarla seçim ayarı ve çubuk konumu (yalnız kod yolu test edildi); oda resmi yalnız tarayıcı testinde (resmin gönderildiği) doğrulandı, yerel kitapta görüntüsü telefonda görülmeli.

## 21. K6 — ayrıntılı plan (son faz)

### 21.1 Amaç ve bitiş ölçütü
K6'nın sonunda uygulama **WebView olmadan** açılır ve çalışır: kitaplık, PDF görüntüleyici, 3D kitap, işaretler, araçlar, tarama/OCR, okuma modu, Office, Efai ve çalışma modu Kotlin'dedir; kullanıcının mevcut verisi (kitaplar, notlar, desteler, konumlar, ayarlar) kayıpsız taşınmıştır. Bölüm 2'deki tablonun her satırı ☑ olmadan hiçbir JavaScript modülü silinmez.

### 21.2 Değişmeyen kurallar
- Her dilim **tek bir versionCode**: çalışan, imzalı, yayınlanabilir APK/AAB; birim + tarayıcı + cihaz içi testler; dürüst rapor (ne denendi, ne yalnız emülatörde, ne denenmedi).
- **Eşlik önce:** bir web özelliği Kotlin'e taşınırken web kodu aynı girdilerle çalıştırılıp "altın" çıktılar üretilir ve Kotlin bunları birebir tekrarlar (K4–K5'te yapıldığı gibi). Web'den iyi olan yerler ayrıca belirtilir.
- **Güvenlik:** Groq anahtarı yalnız Vercel'de; her derlemede `gsk_` = 0; anahtar deposu ve gizli dosyalar git'e/zip'e girmez; yeni kütüphaneler lisans ve izin açısından incelenir; ağ yalnız proxy ve (kullanıcı seçerse) Anthropic.
- **Asıl dosyaya dokunulmaz:** araçların her sonucu yeni kitap olur (bugünkü davranış).
- Geçiş süresince web uygulaması verinin sahibi kalır; sahiplik yalnız K6-G'de, doğrulanmış ve geri alınabilir bir aktarımla Kotlin'e geçer.

### 21.3 Dilimler (sırayla)

| Dilim | İçerik | Yeni bağımlılık | Hedef versionCode |
|---|---|---|---|
| **K6-A** ✅ (bölüm 22) | Her Android sürümünde PDF metni: metin + karakter konumları (Android 15+ platform, öncesinde PdfBox-Android). Yerel kitapta arama, sesli okuma ve metin seçimi Android 7–14'te de çalışır. Metin önbelleği. | PdfBox-Android (Apache-2.0) | 53 |
| **K6-B** ✅ (bölüm 23) | PDF araçları Kotlin'de: sayfa al/sil/böl/birleştir/döndür/taşı/boş sayfa ekle, başka PDF'ten sayfa ekle, belirli sayfalardan böl, belge özellikleri, temizle, karartma (gerçek silme: sayfa yeniden resim olarak), form doldurma + düzleştirme, ekler, sıkıştırma, resme/metne çevir, işaretleri PDF'e işleme. Compose araç ekranı; sonuç yeni kitap olarak kitaplığa. | (K6-A'daki PdfBox) | 54 |
| **K6-C** ✅ (bölüm 24) | Tarama ve OCR: CameraX ile çekim, kenar bulma + perspektif düzeltme + temizleme (scan.js'in Kotlin karşılığı, eşlik testli), imza, aranabilir PDF (görünmez metin katmanı). Taranmış PDF'lere OCR. Tesseract (WebAssembly, 18 MB) yerine **ML Kit metin tanıma, cihaza gömülü model** (Google Play Hizmetleri gerekmez, Türkçe harfler dahil). | CameraX, ML Kit text-recognition (bundled) | 55 |
| **K6-D** ✅ (bölüm 25) | Okuma modu (reflow: paragraf tahmini, yazı/aralık/tema ayarları, otomatik kaydırma), sesli okuma (cümle vurgusu, hız/perde/ses seçimi), odak okuma, çeviri (Efai proxy'si üzerinden, paragraf sayısı denetimli). | — | 56 |
| **K6-E** ✅ (bölüm 26) | Office: DOCX / XLSX / PPTX için Kotlin okuyucular (XmlPullParser + zip), Compose görünümü, arama, Efai'ye bağlam, sunum modu, PDF'e/CSV'ye dışa aktarma. mammoth.js ve kendi JS okuyucularımız Playwright içinde çalıştırılarak altın çıktılar üretilir. | — | 57 |
| **K6-F1** ✅ (bölüm 27) | Yerel PDF görüntüleyici (K3'ün tamamlanması): sürekli/tek/çift sayfa, sığdır kipleri, yakınlaştırmada keskin karolar, döndürme, içindekiler, küçük resimler, sayfaya git, arama. | — | 58 |
| **K6-F2** ✅ (bölüm 28) | İşaret araçları yerelde (görüntüleyici + 3D kitap): kalem/vurgulayıcı kalem/silgi, şekiller (dikdörtgen, daire, çizgi, ok, şablona yaslama), yapışkan not, metin kutusu, imza ve resim, geri al/yinele, düzenleme seçimi. | — | 59 |
| **K6-F3** ◐ (bölüm 29, 31) | Kalan ekranlar: ana sayfa/hub, açılış turu, kavram haritası, karşılaştırma, şablonlar, yedekle/geri yükle, ses efektleri, görünüm (skins), Efai'nin resim/seçim/sayfa aralığı/çoklu belge bağlamları ve "bildir". | — | 60 |
| **K6-G** ✅ (bölüm 30–31) | Veri taşıma: IndexedDB + localStorage → Room + DataStore. Tek seferlik, sayımlarla doğrulanan, eski veriyi silmeden; başarısızlıkta web'e geri dönülür. Kitap dosyaları uygulamanın özel klasörüne. Bu noktadan sonra veri sahibi Kotlin. | — | 61 |
| **K6-H** ◐ (bölüm 31) | Yerel kabuk: ana sayfa, kitaplık, kitap açma, ayarların uygulama bölümleri, yedekle/geri yükle, metin tanıma — uygulama artık Kotlin'de açılıyor. Web kodu yalnız **tek seferlik veri devri** ve yedek yol olarak duruyor; telefonda devrin doğrulanmasından sonraki sürümde `web/`, `androidx.webkit` ve Tesseract-WASM varlıkları silinecek. | — (azalır) | 58 |

### 21.4 Her dilimin ayrıntısı

**K6-A — Metin motoru**
- `text/TextEngine.kt`: `pageText(i)`, `chars(i)` (karakter + kutu), `search(i, q)`, `select(i, a, b)`, `word(i, p)`. Android 15+: `PdfRenderer` (bugünkü yol). Öncesi: PdfBox-Android `PDFTextStripper` alt sınıfı `TextPosition`'lardan karakter kutuları çıkarır; seçim ve arama bu kutular üzerinde Kotlin'de yapılır (kelime sınırları, satır birleştirme `BookSelect` ile).
- Önbellek: sayfa metni ve kutuları dosya başına (özet anahtar) `files/text/` altında sıkıştırılmış; büyük kitaplarda arka planda doldurulur.
- Testler: pdftotext/pymupdf ile örnek PDF'lerden altın metin + kelime kutuları; JVM'de PdfBox (Android olmayan PdfBox sürümüyle aynı çıkarım) ve cihazda iki yol karşılaştırılır. Türkçe harfler, iki sütunlu sayfa, döndürülmüş sayfa, metinsiz (taranmış) sayfa.
- Kabul: Android 7 emülatöründe yerel kitapta arama + sesli okuma + uzun basışla seçim çalışır.
- Risk: PdfBox büyük kitaplarda yavaş/bellek → sayfa sayfa, iş parçacığında, iptal edilebilir; APK ~+3 MB.

**K6-B — PDF araçları**
- `tools/PdfTools.kt` (saf, test edilebilir) + Compose `ToolsActivity`. Sayfa aralığı ayrıştırıcısı web'deki ile eşlik testli ("1-3, 7", "5 2" gibi girişler ve hata iletileri).
- Karartma: eşleşmeler K6-A ile bulunur; etkilenen sayfalar yüksek çözünürlükte resme çevrilip siyah kutular basılır ve sayfa resim olarak yeniden yazılır (metin gerçekten yok olur); öbür sayfalar dokunulmadan kalır. Doğrulama: karartılmış sözcük sonuç PDF'te aranınca bulunmaz.
- Sıkıştırma: gömülü resimler yeniden JPEG olarak, üç güç düzeyi; sonuç büyükse kullanıcıya söylenir.
- İşaretleri PDF'e işleme ("düzleştir"): vurgular, çizimler, metin kutuları, imzalar, notlar.
- Sonuç kitaplığa: geçişte web'in içe aktarma yoluna dosya olarak verilir (K6-G'den sonra doğrudan Room'a).
- Kabul: her araç için JVM testi (sayfa sayısı, sıra, döndürme, metin, form değerleri) + cihazda iki araç elle.

**K6-C — Tarama ve OCR**
- CameraX (önizleme + yüksek çözünürlüklü çekim), galeri/dosyadan resim; sayfa listesi, sıralama, kırpma tutamaçları, filtreler (renkli/gri/siyah-beyaz/belge).
- Kenar bulma ve perspektif: scan.js'in algoritması Kotlin'de, aynı test resimleriyle altın köşe noktaları.
- OCR: ML Kit gömülü Latin modeli; sonuç kelime kutularıyla → PdfBox ile görünmez metin katmanı (aranabilir PDF), taranmış kitaplarda sayfa metni önbelleğe (arama, Efai, çalışma modu, okuma modu bunu kullanır).
- Tesseract varlıkları K6-H'de silinir (~14 MB küçülme beklenir).
- Emülatör: sanal sahne kamerasıyla çekim denenebilir; gerçek belge fotoğrafı ile kalite telefonda doğrulanmalı.
- Risk: ML Kit'in Türkçe doğruluğu Tesseract `tur`'dan farklı olabilir → aynı örneklerle karakter hata oranı ölçülüp rapora yazılır; kötü çıkarsa Tesseract'ın yerel (JNI) sürümü yedek plan.

**K6-D — Okuma modu, sesli okuma, odak, çeviri**
- reflow.js paragraf tahmini (satır aralığı, girinti, başlık boyutu) Kotlin'de, altın paragraflarla.
- Compose okuma ekranı: yazı tipi/boyut/satır aralığı/genişlik/hizalama/tema, otomatik kaydırma, paragraf atlama, konum hatırlama.
- Sesli okuma: TextToSpeech, cümle vurgusu, takip, hız/perde/ses; ekran kapalıyken devam (ön plan hizmeti + medya bildirimi).
- Çeviri: translate.js'in numaralı paragraf grupları ve sayı denetimi; proxy ile; yan yana görünüm.

**K6-E — Office**
- DOCX: paragraf/başlık/liste/tablo/kalın-italik/bağlantı/resim → kendi belge modelimiz → Compose. XLSX: paylaşılan dizeler, tarih biçimleri, birden çok sayfa, son kayıtlı formül değeri. PPTX: metin kutuları ve resimler konumlarıyla, slayt slayt Canvas'a.
- Eşlik: web okuyucuları Playwright'ta örnek dosyalarla çalıştırılır (metin ve yapı altın çıktıları).
- Dışa aktarma: `PdfDocument` ile basitleştirilmiş PDF; tablo → CSV.

**K6-F1/F2/F3 — kalan ekranlar**
- Görüntüleyici: `LazyColumn` + karo çizimi, yakınlaştırmada yalnız görünen bölge yüksek çözünürlükte (K1'deki bölge çizimi), içindekiler (PdfBox outline), küçük resim şeridi.
- İşaret araçları: web'deki veri biçimi aynen korunur (`ink`, `shape`, `note`, `text`, `img`), böylece K6-G öncesi ve sonrası aynı veriyi okur; çizim yumuşatma ve şablona yaslama penfx.js/reader.js'ten eşlikli.
- Diğer ekranlar web'deki davranışla birebir; her biri için kısa elle kontrol listesi.

**K6-G — Veri taşıma**
- Kaynak: IndexedDB (kitap kayıtları + dosyalar, notlar, desteler, metin önbelleği, temalar) ve localStorage (ayarlar). WebView son kez açılır, veri parça parça ve sayılarak Kotlin'e aktarılır (bugünkü kitaplık/çalışma köprüleri gibi).
- Doğrulama: her kitap için bayt sayısı + özet, kayıt sayıları; uyuşmazlıkta aktarım geri alınır ve web açık kalır. Eski veri ilk sürümde silinmez (bir sonraki sürümde, kullanıcı onayıyla).
- Testler: sentetik büyük kitaplık (yüzlerce kitap, binlerce not) ile emülatörde.

**K6-H — WebView'ın kaldırılması ve tam test**
- `MainActivity` yerel kabuğa döner; `web/`, pdf.js, pdf-lib, mammoth, Tesseract, fontkit ve `androidx.webkit` çıkar; `minifyEnabled` + kaynak küçültme. APK boyutu önce/sonra ölçülür.
- İzinler: kamera (yalnız taramada, çalışma anında), ağ; gereksizler çıkar. Play veri güvenliği formu güncel hâle getirilir.
- **Tam test turu:** birim (tüm çekirdekler), cihaz içi (Android 7 ve Android 15 emülatörleri), uçtan uca senaryolar (dosya ekle → oku → işaretle → araç → tarama → Efai → çalışma → yedekle/geri yükle → yeniden kur), erişilebilirlik (TalkBack, büyük yazı), 13 dil ekran görüntüsü taraması, performans (açılış süresi, 120 Hz'de kare süreleri, bellek), bozuk/parolalı/boş dosyalar. Telefonda yapılacak elle kontrol listesi ayrıca verilir.

### 21.5 Sıra gerekçesi
K6-A diğer her şeyin temeli (araçlar, karartma, OCR katmanı, okuma modu metni ister ve eski Android'lerde metin yoktu). Araçlar ve tarama kullanıcıya hemen yarar sağlar ve en çok JS kütüphanesini (pdf-lib, Tesseract) gereksiz kılar. Görüntüleyici ve işaret araçları en büyük iş olduğu için temel taşlardan sonra gelir. Veri taşıma ancak her ekran yerel olduğunda anlamlıdır; WebView en son çıkar.

### 21.6 Riskler ve önlemler
- **Emülatör sınırları:** Android 15 emülatörü KVM'siz çok yavaş (bölüm 20). Ağır testler Android 7'de, metin/seçim gibi Android 15'e özgü olanlar yeni emülatörde; kamera ve gerçek performans telefonda.
- **APK boyutu:** PdfBox (+~3 MB) ve ML Kit (+~4 MB) eklenir, Tesseract (−18 MB ham) ve web varlıkları çıkar; her dilimde ölçülür.
- **Kapsam:** K6-F en büyük dilim; gerekirse daha küçük sürümlere bölünür, sıra korunur.
- **Veri kaybı:** K6-G'de silmeden kopyalama, sayım/özet doğrulaması, geri dönüş yolu.

### 21.7 Kullanıcıdan beklenenler (değişmedi)
Vercel proxy'yi Production'a almak, Groq anahtarını yenilemek, `pagae-upload.jks`'yi yedeklemek, Play veri güvenliğini güncellemek (K6-C'de kamera, K6-H'de son hâli); her dilimden sonra telefonda kısa elle kontrol.

## 22. K6-A: her Android sürümünde PDF metni (versionCode 53)

### Yapılanlar
- **`text/TextLayout.kt` (saf Kotlin):** karakter kutularından satırlar ve kelimeler, parmak altındaki kelime, iki nokta arası seçim (kelimelere yaslanmış, satır sonlarıyla), Türkçeye duyarlı katlamalı arama (büyük/küçük harf, aksan, İ/ı fark etmez; kelimeler satır sonunu aşabilir).
- **`text/PdfBoxText.kt`:** Android 14 ve öncesinde metni PdfBox-Android okur (karakter başına kutu; yükseklik yazı tipinin üst/alt uzunluklarından). Kitap başına tek açık belge, bellekte geçici dosyayla; sayfalar okununca bellekte (24 sayfa) ve diskte (sıkıştırılmış, kitap başına, satır/kelime yapısıyla) saklanır, kitap bir kez okunur.
- **`PdfEngine`:** `searchPage`, `pageText`, `select` artık her sürümde çalışır: Android 15+ platform, öncesi PdfBox; `textSupported` her sürümde doğru. Böylece yerel 3D kitapta **arama, sesli okuma ve uzun basışla metin seçip vurgulama Android 7–14'te de** çalışır (önceden yalnız Android 15+).
- **Boyut:** PdfBox'un getirdiği BouncyCastle'ın kullanılmayan kuantum-sonrası tabloları ve sertifika iletileri (~8 MB) paketten çıkarıldı; APK 30,8 → 32,8 MB (+2 MB).
- **Küçültülmüş derlemenin cihazda testi (yeni):** `minified` derleme türü, sürümle aynı R8 küçültmesini yapar ama hata ayıklama imzalıdır; cihaz içi testler buna karşı çalışır (`gradle -PpagaeTest=minified`). Testlerin kullandığı ama uygulamanın kullanmadığı üyeler yalnız bu türde tutulur (yeniden adlandırma yine yapılır). Böylece R8'in PdfBox'ı veya Compose'u bozması yayından önce yakalanır.

### Doğrulama
- **Bağımsız okuyucuyla karşılaştırma:** PyMuPDF iki test PDF'inin 7 sayfasından karakterleri ve kelimeleri çıkarır (`tools/export_text_golden.py`; iki sütunlu Türkçe sayfa, başlık, boş sayfa, yatay sayfa). JVM'de `TextLayoutTest` (4/4): aynı kelimeler, seçimler ve arama sonuçları. **Android 7 emülatöründe** PdfBox'ın kendisi: 7 sayfanın hepsinde PyMuPDF ile aynı kelimeler, her kelimenin konumu %1,2 içinde; ikinci okuma disk önbelleğinden, sonuç aynı.
- Android 7'de yerel kitapta uzun basış → "Belirsizlik"; sürükleme → "Belirsizlik ilkesine göre konum ve momentum"; yeşil vurgu sayfada; 1 işaret geri verildi (bu test önceden Android 7'de atlanıyordu).
- Tüm cihaz içi testler (19) hem normal hem **küçültülmüş** derlemede geçti; birim 70 (1 canlı sunucu testi kapalı), tarayıcı 46/46.
- **Denenmeyen:** çok büyük kitaplarda (yüzlerce sayfa) PdfBox'ın ilk okuma süresi eski telefonlarda ölçülmedi; şifreli PDF'ler PdfBox ile denenmedi (web/platform yolu değişmedi).

## 23. K6-B: PDF araçları Kotlin'de (versionCode 54)

### Yapılanlar
- **`tools/ToolCore.kt` (saf Kotlin, JVM'de test edilir):** sayfa aralığı okuma (`1-3, 5`, "son", ters aralık, tekrarlar), taşıma ve bölme hedefleri, metin kaydırma, SVG kalem yolunu (M/L/C/Z ve göreli komutlar) PDF çizimine çevirme. Hatalar türüyle döner (okunamadı / aralık dışı / taşınamaz), ekranda dile göre yazılır.
- **`tools/PdfTools.kt` (PdfBox-Android):** 18 araç — sayfa al, sayfa sil, eşit böl, şuradan böl, birleştir (iki kitabın içindekiler tablosu korunur), başka PDF'ten sayfa ekle, döndür, boş sayfa ekle, sayfa taşı, PDF dışa aktar (vurgu/altı çizili/üstü çizili, kalem yolları, not iğneleri, metin kutuları Türkçe karakterle, resimler sayfaya işlenir), belge özellikleri (başlık, yazar, konu, anahtar kelimeler; yazı tipleri, ek sayısı), temizle (meta veri, ekler, JavaScript, yer imleri), **karartma** (kelimeler arama gibi bulunur — büyük/küçük harf, aksan, İ/ı fark etmez — artı e-posta, telefon, 11 haneli no, IBAN kalıpları; eşleşen her sayfa 2× çözünürlükte resme çevrilir, siyah kutular çizilir, metin katmanı tamamen gider), form doldurma (Unicode yazı tipi gömülür; istenirse düzleştirilir), ekleri çıkarma, sıkıştırma (fotoğraflar yeniden JPEG), sayfaları resme çevirme (ZIP), metne çevirme (sayfa başlıklarıyla). Orijinal kitap hiç değişmez; sonuç yeni kitap veya paylaşılacak dosyadır. Şifreli PDF'ler reddedilir.
- **`ui/ToolsActivity.kt`:** Compose araç ekranı; her aracın açıklaması, girişleri ve sonucu; iş arka planda, ilerleme ve iptal ile. Yeni kitaplar ekran kapanınca kitaplığa eklenir (en son yapılan açılır); ZIP/metin/ek dosyaları paylaşma penceresiyle gönderilir.
- **Köprü:** `LumenNative.nativeTools(data, lang)`; web, kitabı yerel motorun açık belgesi olarak (yoksa parça parça geçici kopya) ve okuyucunun metin kutusu/resim işaretlerini gönderir; dönüşte geçici kopya kapatılır, yeni dosyalar `__lumenAdd` ile kitaplığa girer. Dosya adı denetlenir (yalnız gelen klasörü). Web'deki PDF araçları sayfasında "Yerel araçlar" kapısı.

### Doğrulama
- JVM: `ToolCoreTest` 4/4 (aralıklar, taşıma, kaydırma, SVG yolu); birim toplam 74 (1 canlı sunucu testi kapalı).
- **Android 7 emülatöründe** `pdfTools_make_new_books_and_files`: her araç gerçek dosyalarda çalıştırıldı, sonuçlar PdfBox ile geri okundu — sayfa sayıları, döndürme, metin, birleştirmede 2 içindekiler girdisi, form değerleri ("Şule Çağlar", onay kutusu), düzleştirme sonrası alan kalmaması, ek içeriği, temizlik sonrası başlık ve eklerin yokluğu, sıkıştırmada %20'den fazla küçülme, karartmada 3 yer / 2 sayfa ve metnin gerçekten silinmesi, resim ZIP'i, metin çıktısı, işaretlerin işlenmesi.
- Elle: araç ekranında "Sayfa al → 1" ve "Karart → zeytin + E-posta" çalıştırıldı; iki yeni kitap geri verildi.
- Bulunan ve düzeltilen hata: karartmada "zeytin" aranınca "ZEYTİN" bulunmuyordu (Java'nın büyük/küçük harf eşlemesi İ'yi i saymaz); kelimeler artık okuyucunun aramasıyla aynı katlamayla bulunuyor.
- Tüm cihaz içi testler (22) hem normal hem **küçültülmüş** derlemede geçti; tarayıcı 46/46 (yerel araç kapısı testi eklendi), vekil ve rapor testleri geçti.
- **Denenmeyen:** yüzlerce sayfalık kitaplarda süre ve bellek eski telefonda ölçülmedi; XFA formları (yalnız AcroForm destekli); taranmış sayfalarda karartma metin bulamaz (OCR K6-C'de).

## 24. K6-C: yerel tarayıcı ve metin tanıma (K6-D ile birlikte versionCode 56'da yayımlandı)

### Yapılanlar
- **`scan/ScanCore.kt` (saf Kotlin):** web tarayıcısının (scan.js) resim işleri birebir: sayfa köşelerini bulma (Otsu eşiği, en büyük leke, uç noktalar), perspektif düzeltme (aynı homografi ve çift doğrusal örnekleme), döndürme, iki geçişli kutu bulanıklığı ve gölge temizleme formülü (belge / renkli / siyah-beyaz / orijinal). **Ek:** sayfa masadan açık değilse (koyu kapak, koyu masa) masa, fotoğrafın kenarından küçük renk adımlarıyla "büyütülür"; ulaşılamayan bölge sayfadır (kenar tabanlı yedek).
- **Eşlik testi:** `tools/export_scan_golden.js`, scan.js'in kendi kodunu (kanvas dizilerle taklit edilerek) sabit resimlerde çalıştırır; `ScanCoreTest` köşeleri 1e-12 içinde, düzeltilmiş resmi **piksel piksel** aynı, bulanıklığı ve temizlemeyi bayt bayt aynı buluyor (6/6). Telefonda çalışan hızlı yol (`pixelsArgb`, ışık haritasının platformla büyütülmesi) aynı formülü kullanır, test ikisinin aynı olduğunu doğrular.
- **Metin tanıma: Tesseract (yerel, çok iş parçacıklı).** Plan ML Kit diyordu; aynı resimlerde ölçüldü: ML Kit Türkçe "ı"yı sık kaçırdı (toplam CER %4,3, iki sütunlu sayfada %5,8), Tesseract + uygulamanın zaten taşıdığı tur+eng verisi daha iyiydi (%3,8; o sayfada %0). Bu yüzden **Tesseract4Android 4.7.0** (Apache-2.0, JitPack) kullanılıyor; dil verisi web OCR'ın dosyalarından bir kez kopyalanır (ek indirme yok). Yerel sürüm WebAssembly'den birkaç kat hızlı. Metin içermeyen resimlerde motor sayfa başına 3 dakika sonra durdurulur (telefonda yazılı bir sayfa birkaç saniye sürer).
- **`scan/ScanPdf.kt`:** her sayfa JPEG resim + tanınan kelimeler **görünmez metin** olarak tam yerlerinde (yazı boyutu kutu yüksekliğinden, yatay ölçek kutu genişliğinden) → aranabilir, seçilebilir, sesli okunabilir PDF.
- **`ui/ScanActivity.kt` (Compose + CameraX):** kamera (canlı sayfa çerçevesi, sayfa sabit durunca otomatik çekim, ışık), galeriden çoklu seçim; sayfa düzenleme (köşe ve kenar tutamaçları, parmak altını büyüten büyüteç, sayfa bul / tam fotoğraf, döndürme, görünüm, kağıt şekli A4/Letter/A5/kimlik/fiş/kare/16:9, sırayı değiştirme, silme, önizleme); imza (çizip kaydet, sayfada yerini ve boyutunu seç; web tarayıcısının kayıtlı imzası bir kez aktarılır); PDF oluşturma (ad, metin tanıma, dil, ilerleme, durdur); sonuç kitaplığa eklenir, Aç / Paylaş. Koyu sayfalar (kapak, fotoğraf) "orijinal" görünümle başlar, yoksa soluk çıkardı. Oturum uygulama süreci boyunca korunur.
- **Köprüler:** `nativeScan(data, lang)` (REQ 80; web'deki tarama düğmesi artık yerel tarayıcıyı açar, yoksa web'inkini); `ocrPages(doc, pages, lang)` / `ocrStop(id)`: web'deki "Metin tanıma (OCR)" sayfası telefonda yerel Tesseract'ı kullanır, sayfa metinleri `Lumen.nativeOcrPage` ile web'in sakladığı yere gelir (arama, Efai, çalışma modu aynen kullanır).
- **İzin:** kamera (yalnız tarayıcıda, açılırken sorulur); `android.hardware.camera` zorunlu değil.

### Doğrulama
- JVM: birim toplam 80 (ScanCoreTest 5 + hızlı yol 1).
- **Android 7 emülatöründe:** yazılı Türkçe sayfalarda tanıma — sayfa kelimelerinin %98,8–100'ü doğru okundu (bir sayfadaki fazlalık, sayfa metninde olmayan grafik etiketleri); eğik duran, gölgeli bir sayfa fotoğrafı: köşeler %2 içinde bulundu, düzeltildi, temizlendi, CER %0,3; aranabilir PDF'te bir kelime arandı ve tam resimdeki yerinde bulundu; koyu kapak fotoğrafı yedek yöntemle bulundu; gürültü resmi zaman sınırında durdu; OCR köprüsü uygulamanın içinden çalıştırıldı ve sayfa metni web tarafına geldi.
- Elle (emülatör): tarayıcı listesi, düzenleme (köşe sürükleme + büyüteç, önizleme), emülatör kamerasıyla çekim, PDF oluşturma ve "Aç" ile kitabın geri verilmesi.
- **Denenmeyen / yalnız telefonda doğrulanabilir:** gerçek kamera ve gerçek belge fotoğrafları (emülatör kamerası bir dama tahtası gösterir), canlı çerçevenin ve otomatik çekimin gerçek sahnede davranışı, telefondaki hız (emülatörde sayfa başına 1–2 dakika; telefonda saniyeler beklenir), ahşap desenli masa gibi zor arka planlar.

## 25. K6-D: yerel okuma modu, arka planda sesli okuma, çeviri, odak (versionCode 56)

### Yapılanlar
- **`reading/ReflowCore.kt` (saf Kotlin):** web okuma modunun (reflow.js) metin kurma adımları birebir: satırlar, tek/iki sütun, paragraflar ve başlık düzeyleri, tire ile bölünmüş kelimeler, tekrar eden üst/alt bilgiler ve sayfa numaralarının atılması, sayfa sonunda bölünen paragrafın birleştirilmesi, belge türü tahmini (kitap / makale / sunum / sözleşme / taranmış / karışık).
- **Eşlik testi:** `tools/export_reflow_golden.js` web kodunu (pdf.js'in verdiği biçimde sentetik belgelerle: başlıklı ve tireli bir kitap, iki sütunlu makale, sunum, sözleşme, taranmış) çalıştırır; `ReflowCoreTest` her paragrafı, sütun sayısını, kelime tahminini ve türü **aynı** buluyor. `SpeechTest`: sesli okumanın parçalama ve dil tahmini tts.js ile aynı.
- **`reading/ReflowText.kt`:** sayfa metin parçaları PdfBox ile (her Android sürümü), pdf.js'in koordinat düzeninde; taranmış sayfalar web'in sakladığı OCR metniyle. Sonuç kitap başına önbellekte.
- **`reading/ReadAloudService.kt`:** ön plan hizmeti olarak sesli okuma — **ekran kapalıyken ve uygulama arka plandayken sürer**; medya bildirimi (önceki / duraklat / sonraki / durdur; kilit ekranı ve kulaklık düğmeleri MediaSession ile), telefon gelince veya başka ses çalınca duraklar, kısa kesintiden sonra devam eder. Metin yaklaşık cümle cümle okunur; okunan paragraf ve **okunan cümle** ekranda vurgulanır, ekran sesi takip eder. Hız, ton, ses seçimi.
- **`ui/ReadingActivity.kt` (Compose):** tema (açık/sepya/koyu/siyah), yazı tipi, boyut, satır ve paragraf aralığı, satır genişliği, hizalama, otomatik kaydırma, ilerleme ve kaydırıcı, paragraf atlama, konum hatırlama; **çeviri** (14 dil, hızlı/kaliteli; Efai proxy'si üzerinden, numaralı gruplar, sayı denetimi, yanlışsa bir kez daha, sonra blok olarak — web ile aynı yöntem; çeviri her paragrafın altında); **odak modu** (15/25/45/60 dk, ekran açık kalır, süre bitince mola önerisi, mola sonrası yeni tur). Okuma süresi (yalnız etkin okunan saniyeler, sayfa başına) web'in okuma istatistiklerine eklenir.
- **Köprü:** `nativeReading(data, lang)` (REQ 81); web'deki "Okuma modu" düğmesi yerel ekranı açar (yoksa web'inkini). Dönüşte ayarlar (denetlenerek), konum, ulaşılan sayfa, çeviri tercihi ve okuma süresi web'e işlenir (`Lumen.nativeReadingBack`, `L.focus.addTime`).
- **İzinler:** ön plan hizmeti (medya), bildirim (Android 13+'ta ilk sesli okumada sorulur), uyanık tutma (sesli okuma sırasında).

### Doğrulama
- JVM: birim toplam 85 (2 canlı test kapalı). **Canlı proxy ile çeviri** (PAGAE_LIVE=1): üç Türkçe paragraf doğru İngilizceye çevrildi, sayılar tuttu.
- **Android 7 emülatöründe:** örnek PDF'ten başlık ("Belirsizlik İlkesi") ve paragraflar doğru, sayfa numarası yok, iki sütunlu sayfada sol sütun önce; okuma ekranı açılan sayfadan başladı, ayarlar ve konum geri verildi; sesli okuma başladı, bildirim göründü, **ekran kapatıldıktan 45 sn sonra bildirim bir sonraki paragrafa geçmişti** (okuma sürüyordu); görünüm ve çeviri panelleri elle açıldı.
- Tarayıcı 46/46 (okuma kapısı testi eklendi: giden veri, dönen ayarların denetimi, başka kitabın sonucunun reddi).
- **Denenmeyen:** telefonda Türkçe sesle okuma (emülatörde yalnız Pico motoru var), kulaklık/kilit ekranı düğmeleri, gerçek bir çağrıda duraklama, çevirinin uygulama içinden çalışması (emülatörün interneti yok; aynı kod JVM'den canlı proxy ile denendi), çok büyük kitaplarda metin kurma süresi.

## 26. K6-E: yerel Office görüntüleyici (versionCode 56)

### Yapılanlar
- **`office/OfficeXml.kt`:** Office dosyası zip olarak; parçalar DTD'siz ve dış varlıksız XML olarak okunur (XXE kapalı), boyutlar sınırlı; ilişkiler (rels) yolları web'deki gibi çözülür.
- **`office/OfficeXlsx.kt`:** web Excel okuyucusunun birebir karşılığı: paylaşılan/satır içi metinler, mantıksal, hata, sayılar (10 basamağa yuvarlanıp JavaScript'in yazdığı gibi), stil ile tarih (yerleşik ve özel biçimler, 1904 sistemi; Android 7'de çalışsın diye kendi takvim hesabı), 5000 satır / 80 sütun sınırı; arama/Efai metni; CSV (RFC 4180).
- **`office/OfficePptx.kt`:** web PowerPoint okuyucusunun birebir karşılığı: kutular ve resimler yerlerinde, konumsuz yer tutucular düzen/asıl slayttan, yazı boyutu/kalın/italik/renk, madde ve düzeyler, dolgu ve arka plan.
- **`office/OfficeDocx.kt`:** Word için kendi okuyucumuz (web'de mammoth.js): stil adlarından başlıklar (Heading 1-6, Title, Subtitle ve Türkçe adları), kalın/italik/altı çizili/üstü çizili/üst-alt simge, dış bağlantılar (yalnız http/https/mailto), madde ve numaralı listeler (numaralandırma tanımlarından; stilin taşıdığı numaralandırma da), tablolar, resimler, sayfa sonları; Efai/arama için web'deki gibi bölümler.
- **`office/OfficeDraw.kt`:** tek slayt çizicisi (ekran, küçük resim ve PDF aynı kodu kullanır; sığmayan metin küçültülür) ve PDF dışa aktarma: Word A4 sayfalarda biçimli metin + tablo + resim, Excel yatay A4 ızgara (sığmayan sütunlar sonraki sayfalara), PowerPoint her slayt bir sayfa.
- **`ui/OfficeActivity.kt` (Compose):** Word akan metin (başlıklar, biçimler, tıklanabilir bağlantılar, listeler, kaydırılabilir tablolar, resimler); Excel sabit başlıklı ızgara ve sayfa sekmeleri, sayılar sağa yaslı; PowerPoint slayt sayfalama, küçük resim şeridi, **sunum modu** (siyah zemin, dokun/kaydır, ekran açık); üçünde de Türkçe katlamalı arama (eşleşme sayısı, önceki/sonraki, vurgu); PDF/CSV paylaşma; "Efai" web'in Efai'sini bu belgeyle açar.
- **Köprü:** dosya parça parça kopyalanır (`officeBegin/officeChunk/officeEnd`, en çok 300 MB, yalnız uygulamanın office klasörü, 6 saatlik eski kopyalar silinir), `nativeOffice` (REQ 82). Web'deki belge menüsünde "Yerel görüntüleyici" kapısı.

### Doğrulama
- **Eşlik:** `tools/make_office_fixtures.py` Türkçe içerikli docx/xlsx/pptx üretir; `tools/export_office_golden.js` web okuyucularını Chromium'da çalıştırır. `OfficeTest` (3/3): Excel her hücre ve sayfa metni **aynı**; PowerPoint her kutu (EMU), paragraf, düzey, madde, koşu (metin/boyut/kalın/italik/renk) **aynı**; Word blokları mammoth'un çıktısıyla **aynı** (başlık düzeyleri, paragraflar, kalın/italik kümeleri, madde/numaralı listeler, tablo hücreleri, resim), bölüm başlıkları aynı. Tek bilinçli fark: mammoth altı çiziliyi atar, biz koruyoruz.
- **Android 7 emülatöründe:** üç dosya yerel ekranda açıldı (ekran görüntüleri), PDF dışa aktarmaları geri okundu (Word metni, Excel hücreleri, 3 slaytlık 720 pt'lik PDF ve slayt metinleri), office klasörü dışındaki dosya reddedildi.
- Tarayıcı: Office kapısı testi (dosyanın tamamı parça parça gitti, Efai dönüşü).
- **Denenmeyen:** çok büyük çalışma kitapları/belgelerde bellek, karmaşık Word düzenleri (metin kutuları, sütunlar, dipnotlar — gösterilmez), SmartArt/grafik/video (gösterilmez), şifreli Office dosyaları (açılamaz uyarısı).

## 27. K6-F1: yerel PDF görüntüleyici (versionCode 56)

### Yapılanlar
- **`viewer/ViewerLayout.kt` (saf Kotlin):** sayfa yerleşimi — sürekli (alt alta), tek sayfa (ekran ekran), iki sayfa (kapak tek, sonra yan yana çiftler); genişliğe veya sayfaya sığdırma; çeyrek dönüşler; dönmüş sayfada kutuların (arama eşleşmeleri) yeri.
- **`viewer/PdfPagesView.kt` (Android View, 120 Hz kaydırma için Compose dışında):** iki parmakla ve çift dokunmayla 8 kata kadar yakınlaştırma, fırlatma, sayfalı kiplerde sayfaya/çifte oturma. Her sayfa bir kez ekran boyutunda çizilir (bellek sınırlı önbellek); yakınlaştırınca görünen bölge yakınlaştırma düzeyinde **keskin karolarla** yeniden çizilir (√2 basamaklı düzeyler, 512 px karolar), böylece her yakınlaştırmada metin net, dev bitmapler yok. Çizim tek işçi iş parçacığında, önce görünen sayfalar, sonra komşular. Gece kipi (ters renk), arama eşleşmeleri ve geçerli eşleşme vurgusu.
- **`PdfEngine.renderTile`:** sayfanın bir bölümünü istenen ölçekte ve dönüşte çizer (PdfRenderer matrisiyle).
- **`viewer/PdfOutline.kt`:** PDF'in yer imlerinden içindekiler (düzey ve sayfa), PdfBox ile.
- **`ui/ViewerActivity.kt` (Compose):** üst/alt çubuklar (dokununca gizlenir), arama (her sayfa sırayla, eşleşmeler geldikçe; önceki/sonraki, sayfa numarası), içindekiler, küçük resim ızgarası, sayfaya git, kip/sığdırma/döndürme/gece seçenekleri (hatırlanır), sayfa kaydırıcısı. Kapanınca ulaşılan sayfa okuyucuya döner.
- **Köprü:** `nativeViewer(data, lang)` (REQ 83); seçenekler menüsünde "Yerel görüntüleyici (önizleme)" kapısı (yalnız PDF'lerde).

### Doğrulama
- JVM: `ViewerLayoutTest` 3/3 (sürekli, sayfalı ve çift kipler, sığdırma, dönmüş kutular).
- **Android 7 emülatöründe:** açılan sayfadan başladı (3. sayfa), sayfa beyaz ve metin koyu çizildi (ekran görüntüsü), iki sayfa + 90° kipine geçti (görüntü), sürekli kipte 4. sayfaya gidip geri dönünce okuyucuya "3" (0 tabanlı) verildi.
- **Denenmeyen:** telefonda 120 Hz akıcılık ve yakınlaştırmada karoların gelme hızı; çok büyük (yüzlerce sayfa) PDF'lerde bellek; şifreli PDF'ler (motor açamaz, web görüntüleyici kalır).

## 28. K6-F2: yerel görüntüleyicide işaret araçları (versionCode 57)

### Yapılanlar
- **Veri biçimi aynen korundu:** yerel görüntüleyici web okuyucunun kendi işaretlerini (`hl`, `ul`, `st`, `note`, `ink`, `shape`, `text`) olduğu gibi alır, aynı biçimde yenilerini yapar. Böylece K6-G'den önce ve sonra aynı veri okunur.
- **`annot/AnnotGeom.kt` (saf Kotlin, web ile eşlikli):** kalem yolu (yumuşatılmış eğri), şekil yolları (dikdörtgen, elips, çizgi, ok), kalem/fosforlu kalınlık-saydamlık kuralları, nokta-çizgi uzaklığı, çizim sadeleştirme. Altın çıktılar `tools/export_annot_golden.js` ile web kodundan üretilir.
- **`annot/AnnotPaint.kt`:** işaretleri Canvas'a çizen tek ressam; yerel kitap okuyucu (`BookRenderer`) da artık bunu kullanır.
- **`annot/AnnotEdit.kt`:** işaret listesi, ekle/sil/güncelle, gruplu geri al/yinele, isabet bulma, taşıma. Okuyucuya dönerken yalnız **net değişiklik** gider: eklenenler, silinen ve değişen web işaretleri. Eylem `do` alanındadır (`op` işaretin kendi saydamlığıdır).
- **`viewer/ViewerMarks.kt`:** araçlar — kalem, fosforlu kalem, silgi, dikdörtgen, elips, çizgi, ok, not, metin kutusu; metin seçimi (sayfa metninden, satırlar birleştirilerek) → 4 renkte vurgu, altı çizili, üstü çizili, kopyala; seçili işareti yeniden renklendirme, taşıma, silme, metnini düzenleme; geri al/yinele.
- **`ui/ViewerActivity.kt`:** ✎ düğmesi araç çubuğunu açar; seçim ve seçili işaret için kayan çubuklar; not/metin yazma penceresi. Üst çubukta arama/içindekiler/kalem çizilmiş simgelerle (başlığa yer kalır).
- **Şablonlar (`annot/Templates.kt`, templates.js ile eşlikli):** 29 hazır şablon (işaretler, şekiller, sayfa düzenleri: onay, yıldız, kalp, ok, ızgara, tablo, Cornell notları, zihin haritası…). Dokununca varsayılan boyutta, sürükleyince istenen boyutta yerleşir; web'deki gibi `shape: "tpl:<id>"` işareti olarak saklanır. Web'de yapılmış şablon işaretleri artık yerel görüntüleyicide ve 3D kitapta da çizilir (önceden atlanıyordu).
- **Otomatik şekil:** kalemle kabaca çizilen çizgi/oval/kutu temiz şekle döner (web'in `recognize` algoritmasıyla birebir).
- **Resim ve imza:** galeriden resim (en çok 1100 px'e küçültülür, saydamsa PNG, değilse JPEG) ve parmakla imza (web imza pediyle aynı koyu mavi mürekkep) ya da uygulamada kayıtlı imza; web'deki `img` işareti biçiminde. Taşınabilir, silinebilir.
- **Web tarafı (`nativeshell.js`):** `openViewer` işaretleri gönderir (gizliler hariç, boyut sınırlı); `nativeViewerBack({page, ops})` her işareti **yalnız bilinen alanlardan, sınırları denetlenerek yeniden kurar** (tür, renk listesi, 0–1 koordinatlar, kalınlık, uzunluk sınırları; sayfa sayısı) ve hepsini **tek geri alma adımı** olarak uygular. Bilinmeyen alanlar ve türler düşer.

### Doğrulama
- JVM: `AnnotGeomTest` 2/2 (web altın çıktılarıyla), `AnnotEditTest` 1/1, `TemplatesTest` 2/2 (29 şablonun yolları üç kutuda, varsayılan kutular ve otomatik şekil kararları web çıktısıyla birebir).
- Tarayıcı: yerel görüntüleyici dönüşü testi — iyi değişiklikler (kalem, ok, metin, `tpl:star`, PNG resim) tek adımda geldi; kötü renk/sayfa/tür/kalınlık, bilinmeyen şablon ve `javascript:` resim kaynağı düştü, bilinmeyen alanlar (`onclick`, `evil`) silindi, tek Geri Al tüm ziyareti geri aldı.
- Android 7 emülatöründe cihaz testi: web işaretleri sayfada çizildi, parmakla (dokunma olaylarıyla) çizilen kalem izi işarete dönüştü, yeniden renklendirme/silme/geri al/yinele sonrası okuyucuya tam olarak `add:ink, del:w1, upd:w2` döndü. Elle: araç çubuğu, kalem ve fosforlu kalem çizimi ekran görüntüleriyle kontrol edildi.
- **Denenmeyen:** telefonda kalemle/parmakla çizimin 120 Hz'de akıcılığı; avuç içi reddi (yok); çok işaretli (binlerce) sayfalarda hız; galeriden resim seçme ve imza pedi yalnız derlendi ve birim düzeyinde denendi, emülatörde elle denenmedi.
- **Kapsam notu:** çizim araçları yerel görüntüleyicide. Yerel 3D kitap bütün işaretleri (çizimler, şekiller, şablonlar dahil) gösterir ve metin işaretleri yapar; 3D kitabın üzerine kalemle çizmek için görüntüleyiciye geçilir (web'de de çizim görüntüleyici kipindedir).

## 29. K6-F3 (1. kısım): karşılaştırma, kavram haritası, görünüm, sayfa sesi, tanıtım turu, Efai bağlamları ve "Bildir" (versionCode 57)

### Yapılanlar
- **`insight/CompareCore.kt` (compare.js ile eşlikli):** iki PDF'i cümle cümle karşılaştırma (aynı cümle bölme kuralı, aynı anahtar, en uzun ortak alt dizi). **`insight/ConceptCore.kt` (conceptmap.js ile eşlikli):** kavram haritası — kelime sıklığı × nadirlik, Türkçede ilk 5 harf kökü, sayfa paylaşımına göre bağlar, 320 adımlık kuvvet yerleşimi. Yerleşim sayıları web ile **birebir** çıksın diye V8'in `Math.hypot` algoritması (`JsMath.kt`) ve `StrictMath` kullanıldı. Kullanıcının düzenlemeleri (eklenen/silinen/yeniden adlandırılan/taşınan fikirler, bağlar) web'in sakladığı biçimde.
- **`ui/InsightActivity.kt`:** karşılaştırma ekranı (benzerlik yüzdesi, "B'de yeni / Yalnızca A'da" sekmeleri, sayfa numaralı cümleler, özeti paylaş) ve kavram haritası (3 stil, düzenleme kipi: sürükle, yeni fikir, adlandır, bağla/bağı kaldır, sil, sıfırla; PNG olarak paylaş; bir fikre dokununca kitapta aranır). Web'in seçici listesi kitabı seçer, iki belge de yerel motora kopyalanır, dönüşte kapatılır. Düzenlemeler dönüşte yalnız bilinen alanlardan yeniden kurulup saklanır.
- **`ui/Skin.kt` — görünüm:** skins.js'in 12 vurgu rengi, 8 "görünüm" (Gece Yarısı, Şeker, Çiçek, Orman, Kahve, Kâğıt, Aurora, Siber) ve özel renk; açık görünümlerde (Şeker, Kâğıt) açık Material şeması. **Tüm yerel ekranlar** artık bu renkleri kullanıyor (önceden her ekranda sabit indigo). Web seçimi değişince köprüyle (`setSkin`) iletilir; yerel Ayarlar'da da seçilebilir.
- **`book/PageSound.kt` — sayfa sesi:** sound.js'in sentezleyicisi Kotlin'de (ses dosyası yok): kalkma tıkı, sürtünme (çatırtılı bant gürültüsü), hava hışırtısı (kayan alçak geçiren), iniş sesi; yöne göre stereo kaydırma, küçük oda yankısı, kompresör. Yerel 3D kitapta sayfa çevrilirken çalar; Ayarlar'dan aç/kapa, kâğıt türü (karışık/yumuşak/hışırtılı/ağır) ve ses düzeyi.
- **`ui/TourActivity.kt` — tanıtım turu:** hoş geldin, özellik seçimi, seçilen her özellik için resimli sayfa, son sayfa; kaydırma ve düğmeler, atlanabilir. Resimler `res/drawable-nodpi`'ye alındı (K6-H'de web varlıkları silinince de kalsın). Ayarlar'da "Tanıtım turunu yeniden izle".
- **Efai bağlamları (`EfaiSession.askCtx/vision`, chat.js ile aynı akış):** seçim / bu sayfa / bölüm (PDF içindekilerinden, en çok 30 sayfa) / sayfa aralığı / tüm belge; Anla–Analiz–Çalış sekmelerinde web'in eylemleri (Açıkla, Sadeleştir, Özetle, Örnek ver, Çevir; Görseli analiz et, Grafiği yorumla, Tablo, Formül, Önemli bilgiler; Test, Kartlar, Ana kavramlar, Tekrar notu, Çalışma modu). Metin katmanı olmayan sayfa bulutta otomatik olarak **resim olarak** okunur (sayfa yerel motorla 1500 px JPEG çizilir, proxy'nin izin verdiği görsel modele gider). "Kartlar" yanıtındaki Soru/Cevap çiftleri tek dokunuşla kitabın çalışma destesine eklenir.
- **"Bildir" (`efai/EfaiReport.kt`):** her bulut yanıtının altında; neden + yanıtın ilk 600 karakteri + sürüm + anonim kurulum kimliği + mod gönderilir (belge ve soru gönderilmez); sunucuya ulaşılamazsa telefonda bekler, sonrakiyle gider. Google Play'in yapay zekâ uygulamalarından istediği uygulama içi bildirim yolu.

### Doğrulama
- JVM: `InsightCoreTest` 3/3 (karşılaştırma ve kavram haritası web çıktısıyla — fikirler, konumlar 1e-9 hassasiyetle, bağlar, düzenlemeler), `PageSoundTest`, `EfaiReportTest`, `EfaiCardsTest`, `EfaiSessionTest` (bağlam: yalnız seçilen sayfanın metni gider; seçim; boş sayfada resme geçiş; görsel istekte `image_url` ve görsel model; cihaz içi modda istek yok), `SettingsModelTest` (ses, renk, tur). Toplam 104 birim testi.
- Tarayıcı: karşılaştırma/harita köprüsü (doğru kitaplar gider, düzenlemeler denetlenip saklanır, seçilen fikir aranır, istenmemiş sonuç yok sayılır).
- Android 7 emülatöründe: karşılaştırma (%100 aynı) ve kavram haritası ekran görüntüleriyle, tanıtım turu kaydırma ve dönüşüyle.
- **Denenmeyen:** sayfa sesinin telefonda nasıl duyulduğu (emülatörde ses kapalı); Efai'nin resimli (görsel model) yanıtı canlı proxy ile denenmedi; özel renk kaydırıcısı ve açık görünümlerin bütün ekranlarda okunaklılığı yalnız kısmen.
- **K6-F3'te kalanlar (K6-G'ye bağlı):** ana sayfa/hub, yedekle/geri yükle ve birden çok kitapla Efai, verinin Kotlin'e geçmesini gerektiriyor; K6-G ile birlikte yapılacak.

## 30. K6-G (hazırlık, kapalı): verinin Kotlin'e devri — altyapı hazır, henüz tetiklenmiyor

- **`data/Store.kt` (Room sürüm 3):** `records` (web'in kitap kayıtları, aynen), `bookfiles` (dosya yolu, boyut, SHA-256; dosyalar `files/books/` altında, adları kimlikten türetilmiş özetler — kimlik asla dosya yolu olarak kullanılmaz), `kv` (web ayarları `ls:lumen.*` ve web veri deposu `kv:lumen.*`, aynı anahtarlarla), `themes`. Bir veritabanı satırı 2 MB imleç sınırını aşmasın diye 300 bin karakterden uzun değerler parçalara bölünür. Sürüm 2'deki tablo yalnız aynaydı; 2→3 geçişinde yeniden kurulur, sürüm 3'ten sonra veritabanı **hiç silinmez**.
- **`data/Migrate.kt`:** tek seferlik devir. Web önce ne kadar veri geleceğini bildirir; kayıtlar, dosyalar (700 KB'lık parçalar), veri girdileri ve temalar gelir. **Her dosyanın SHA-256'sını web kendi kopyasından hesaplar, telefon gelen baytlardan; eşleşmezse devir durur.** Sonda bütün sayılar karşılaştırılır; hepsi tutarsa tek veritabanı işleminde yazılır, dosyalar yerine taşınır. En küçük uyuşmazlıkta hiçbir şey değişmez, web kendi verisiyle çalışmaya devam eder. Web verisi hiçbir koşulda silinmez.
- **`web/js/migrate.js`:** IndexedDB kitapları ve dosyaları, `pagae-kv` deposu, `lumen.*` ayarları ve özel temalar (resimleri veri URL'si olarak). Telefon istemedikçe (`migWanted`) çalışmaz.
- **`shell/Shell.kt`, `shell/MarkCheck.kt`:** devirden sonra yerel ekranların veri işleri (dosya ekleme: PDF/CBZ/DOCX/XLSX/PPTX türü baytlardan anlaşılır, sayfa sayısı ve kapak; işaretler ve web'deki doğrulamanın birebir Kotlin karşılığı; ayarlar; kalıcı silme).
- **Neden kapalı:** devirden sonra veri sahibi Kotlin olur; web arayüzü o andan sonra çalışmaya devam ederse iki kopya ayrışır. Bu yüzden devir, K6-H'nin yerel kabuğu (ana sayfa/kitaplık + kitap açma akışlarının web'siz çalışması) hazır olunca **aynı sürümde** açılacak (`MainActivity.MIGRATE_ENABLED`).
- **Doğrulama:** cihaz testi (30 kitap, 5 dosya 0,6–2,6 MB, 2001 veri girdisi, 3 milyon karakterlik parçalı değer, 1 tema): hepsi doğru yazıldı, SHA-256'lar tuttu, kayıtlarda bayt yok, ara klasör temizlendi; eksik kayıt ve yanlış özet reddedildi ve var olan veri değişmedi; bilinmeyen kitaba dosya ve `lumen.` dışı ayar anahtarı reddedildi. Tarayıcı testi: iki kitap, parçalı gönderilen 900 bin karakterlik not, deste, ayar ve resimli tema eksiksiz geldi; yanlış özette devir durdu ve web hiçbir şey kaybetmedi.

## 31. K6-H: uygulama artık Kotlin'de açılıyor (versionCode 58)

### Akış
- **İlk açılış:** `MainActivity` önce bakar: veri daha önce devredildiyse ya da telefonda hiç web verisi yoksa (yeni kurulum) doğrudan **yerel ana sayfa** (`HomeActivity`) açılır. Web verisi olan bir telefonda (v57'den güncelleme) web sayfası bir kez açılır, K6-G'deki doğrulamalı devri yapar (`migrate.js` → `Migrator`), başarılı olursa yerel ana sayfaya geçer. Devir başarısız olursa hiçbir şey kaybolmaz; web uygulaması eskisi gibi çalışır ve bir sonraki açılışta yeniden dener. Web verisi silinmez.
- **`shell/Host.kt` — koordinatör:** bir kitabı doğru ekranda açar (PDF: okuyucunun seçimine göre 3D kitap veya görüntüleyici; çizgi roman: 3D kitap; Office: Office görüntüleyici), kitabın diğer ekranlarını (Efai, açıklamalar, çalışma, okuma modu, araçlar, karşılaştırma, kavram haritası, metin tanıma, ayarlar, tarayıcı, tur) depodaki veriyle açar ve dönen sonucu web'in doğruladığı kurallarla saklar. Kitap ekranları açılmadan önce o ana kadarki işaretler depoya yazılır, dönüşte yeniden okunur.
- **`ui/HomeActivity.kt`:** bugünkü okuma süresi / hedef, seri, tekrar zamanı gelen kartlar, kaldığın yerden devam, hızlı işlemler (dosya ekle, tara, çalışma), son açılanlar; alt gezinme (Ana sayfa, Kitaplık, Çalışma, Ayarlar); paylaşılan / "birlikte aç" dosyalar doğrudan kitaplığa.
- **Ayarlar (uygulama bölümleri):** PDF'lerin nerede açılacağı, kâğıt (8 renk) ve sayfa parlaklığı, masa teması (8), Efai modu (Groq bulut / Claude / cihazda), Groq modeli, Claude anahtarı (şifre alanı; ekranda hiç gösterilmez) ve modeli, **Yedekle / Geri yükle**. Web motoru anahtarı ve "önizleme" notu yerel uygulamada gizli.
- **`shell/Backup.kt`:** web'in `backup.js` biçimi (zip: `pagae-backup.json` + `books/<id>.bin`), yani iki taraf da birbirinin yedeğini açar. JSON akış hâlinde yazılır/okunur (büyük kitaplıkta bellek taşmaz). Geri yükleme var olan hiçbir kitabı, notu, ayarı ezmez; zip içindeki adlar asla dosya yolu olarak kullanılmaz; 2 GB'tan büyük girdi reddedilir. **Güvenlik:** okuyucunun Claude anahtarı (`lumen.efaiKey`) ve kurulum kimliği yedeğe yazılmaz ve yedekten alınmaz (web'in yedeği anahtarı da yazıyordu; yerelde kapatıldı). Yalnız `lumen.` ile başlayan veri ve ayar anahtarları alınır.
- **`shell/BookOcr.kt` — metin tanıma:** "Metin tanı" (görüntüleyici ve 3D kitap menüsü): bu sayfa / metni olmayan tüm sayfalar / tanınan metni sil; ilerleme, kalan süre tahmini, Durdur. Sayfa 2000 px çizilir, Tesseract telefonda okur; sonuç web'in kaydıyla aynı yerde (`lumen.ocr.<id>`), Efai/çalışma/okuma modu kendi metni olmayan sayfada (25 görünür karakter kuralı, web ile aynı) bunu kullanır.

### Doğrulama
- Cihaz testi `NativeShellTest` (Android 7 emülatörü): dosya ekleme (PDF + CBZ doğal sıralama, kapak, SHA-256; desteklenmeyen ve bozuk dosya reddi), işaret ekleme/düzenleme/silme kuralları (yanlış sayfa ve bilinmeyen tür reddedilir, sayfa değiştirilemez), ayar işlemleri (liste dışı değerler yok sayılır), **yedek → silme → geri yükleme** (bayt bayt aynı dosya, notlar, ayarlar; Claude anahtarı yedekte yok ve geri gelmez; ikinci geri yükleme hiçbir şeyi değiştirmez; yedek olmayan / kötü adlı zip reddedilir), Tesseract ile gerçek sayfa okuma, ana sayfa → görüntüleyici → 3D kitap → çizgi roman açma akışı, ayarlar ekranının ekran görüntüleri. Toplam cihaz paketi (ShellTest + NativeShellTest) Android 7 emülatöründe geçti.
- **Uçtan uca devir testi** (`h_web_library_moves_to_the_native_app`: web sayfasına kitap+not+ayar konur, uygulama yeniden açılınca gerçek köprüyle devredilir, yerel ana sayfa açılır, sonraki açılış doğrudan yerel) yazıldı ama **emülatörde çalıştırılamadı**: Android 7'nin yerleşik WebView'i (Chrome 51) web uygulamasını hiç çalıştıramıyor; Android 14 emülatöründe (donanım hızlandırma yok) WebView'in sayfa işlemi her ~90 saniyede bir çöküyor. Test bu yüzden yalnız gerçek cihazda çalışacak şekilde işaretlendi. Devrin iki yarısı ayrı ayrı doğrulandı: web tarafı tarayıcı testinde (her kitap, bayt, veri, ayar, tema; bozuk sağlama toplamı hiçbir şeyi değiştirmiyor), Kotlin tarafı cihaz testinde (`migrator_takes_over_only_what_was_announced_and_checked`).
- **Bu denemelerin bulduğu iki gerçek hata düzeltildi:** (1) WebView'in sayfa işlemi çökerse (telefon belleği geri aldığında da olur) **uygulamanın tamamı kapanıyordu** — artık `onRenderProcessGone` sayfayı yeniden başlatıyor (2 dakikada en çok 3 kez, sonra bir uyarıyla kapanıyor; veri diskte, hiçbir şey kaybolmuyor). (2) Android 14 "../" içeren zip adlarını kendisi reddediyor ve bu bir `ZipException` olarak yedek geri yüklemeden dışarı sızıyordu — artık "bu bir yedek değil" olarak temiz biçimde reddediliyor (Android 14'te test edildi).
- **Denenmeyen:** gerçek telefonda v57 → v58 güncellemesi ve devir (yukarıya bak); büyük (yüzlerce kitaplık) bir kitaplığın devir süresi; SAF ile yedeğin Google Drive gibi bulut sağlayıcılara yazılması.
- **K6-H'de kalan:** web varlıklarının ve `androidx.webkit`'in silinmesi (devrin telefonda doğrulanmasından sonraki sürüm), birden çok kitapla Efai.

## 32. Derleme araçları: AGP 9.3.3, R8 tam mod raporu, temel profil (versionCode 58)

- Play Console'un gösterdiği "DEX optimizasyonu: Düşük, kod karartma %1, R8 yapılandırması: —" bilgisi **eski bir paketten** (800 KB DEX — Kotlin ekranlarından önceki sürümler) geliyor; v57'de bile sınıfların %95'i karartılmıştı. "R8 yapılandırması —" ise Play'in okuduğu R8 raporunu AGP 8 üretmediği içindi.
- **AGP 8.10 → 9.3.3**, Gradle 9.5 (artık projede `gradlew` sarmalayıcısı var), Kotlin 2.3.21 (AGP'nin yerleşik Kotlin'i; `kotlin-android` eklentisi kaldırıldı), KSP 2.3.14. Groovy DSL atama sözdizimine geçti (Gradle 10 uyarısı yok).
- **R8:** tam mod (ProGuard uyumluluğu kapalı), optimize edilmiş kaynak küçültme açık. Pakete giren `r8.json`: karartılamayan **%3,6**, optimize edilemeyen %6,1, küçültülemeyen %5,5 (yani sırasıyla %96,4 / %93,9 / %94,5 serbest). R8 yapılandırma analiz raporu (`configanalyzer`) üretiliyor. Çökme izleri için yalnız satır numaraları tutuluyor; kaynak dosya alanına R8 eşleme kimliği yazıyor (Play izleri yüklenen `mapping.txt` ile eşliyor).
- **Temel profil (`baseline-prof.txt` + `profileinstaller`):** ana sayfa, kitaplık, kitap açma, 3D kitap ve görüntüleyici kodu kurulumda önceden derlenir; profil AAB'ye (`BUNDLE-METADATA/.../baseline.prof`) ve APK'ya giriyor. Başlangıç profili ile DEX düzeni optimizasyonu denendi; elle yazılmış profil AGP tarafından kullanılmadı (Macrobenchmark eklentisi gerekiyor), bu yüzden eklenmedi.
- DEX: 4,65 MB → 4,48 MB.

## 33. v59: "Bu dosya açılamadı. Bozuk olabilir." hatası (versionCode 59)

- **Belirti (telefonda, v58):** PDF eklerken ya da açarken bir süre bekleyip "Bu dosya açılamadı. Bozuk olabilir." diyordu.
- **Kök neden:** PDF motoru (`PdfEngine.init`) yalnız web sayfasının yolunda, `MainActivity` içinde başlatılıyordu. v58'de uygulama doğrudan yerel ana sayfada açılınca bu satıra hiç ulaşılmıyordu. Motor başlamamış olunca her PDF "açılamadı" sayılıyordu. Güncellemeden sonraki ilk açılışta web yolu çalıştığı için o oturumda sorun görünmüyor, sonraki açılışlarda başlıyordu. Cihaz testleri motoru kendileri başlattığı için hatayı yakalayamadı.
- **Düzeltme:**
  - Motor artık uygulama sınıfında (`PagaeApp`) başlıyor, yani hangi ekran ilk açılırsa açılsın hazır. Android uygulamayı bellekten atıp bir ekranı geri getirdiğinde de çalışıyor.
  - `PdfEngine.ensure` ikinci bir güvenlik ağı olarak ekleme ve açmadan önce çağrılıyor.
  - **Testin kendisi düzeltildi:** `a0_the_pdf_engine_starts_with_the_app` motoru hiç başlatmadan kontrol ediyor. Uygulama sınıfı çıkarıldığında testin başarısız olduğu (`off`) emülatörde doğrulandı.
- **Aynı yolda bulunan iki risk de kapatıldı:**
  - *Kalıcı "motor kapalı":* Motor, PDF çizerken uygulama ölürse kendini koruma için kapanıyordu. Web'de pdf.js'e geçiliyordu, yerelde ise geçilecek bir motor yok; her PDF "bozuk" görünürdü ve bunu açacak bir düğme yoktu. Artık Android 11+ son kapanışın gerçekten bir yerel çökme olup olmadığına bakıyor; sistemin uygulamayı kapatması (bellek, kaydırıp kapatma) sayılmıyor. Motor duraklatıldıysa "PDF motoru duraklatıldı — Aç ve tekrar dene" penceresi çıkıyor.
  - *Fazla katı PDF kontrolü:* Son "%%EOF" işaretinin dosyanın son 2 KB'ında olması şartı vardı. Gerçek dosyaların bir kısmı (e-posta programlarının eklediği baytlar) bu yüzden reddedilebiliyordu. Bu kontrol artık yalnız Android 10 ve öncesinde, 64 KB içinde aranıyor. Sondaki baytlarıyla birlikte test edildi.
- **Ek:** Seçilen dosya artık iki kez kopyalanmıyor (geçici kopya kitaplık klasörüne taşınıyor), büyük dosyalarda ekleme daha hızlı.

## 33. Düzeltme: "Bu dosya açılamadı. Bozuk olabilir." (versionCode 59)

**Bildirilen:** v58'de bir PDF açılırken bir süre bekleyip bu hatayı veriyordu (Android 16, Xiaomi). Web uygulaması (pdf.js) aynı dosyaları açıyordu; yerel uygulama yalnız platformun PDF çizicisine (PdfRenderer) güveniyordu ve onun reddettiği dosyaya başka yol denemiyordu.

**Yapılanlar**
- **`PdfRepair`:** Çizici bir dosyayı reddederse PdfBox dosyayı okur ve uygulamanın özel klasörüne okunabilir bir kopya yazar. Bu yol şunları kapsar: yalnız sahip parolasıyla şifrelenmiş (herkesin okuyabildiği) dosyalar, bozuk/eksik çapraz başvuru tablosu, başlıktan önce ya da sondan sonra fazladan bayt. Kopya bir kez yapılır, sonra hızlıca açılır. Kitaplıktaki asıl dosya hiç değişmez (araçlar, yedek ve paylaşma onu kullanır). Kitap silinince kopya da silinir.
- **Parolalı PDF:** Artık parola soruluyor; yanlış parolada tekrar soruluyor. Parola hiçbir yere kaydedilmiyor, her açılışta yeniden soruluyor.
- **"Açılıyor…" paneli:** Açma yarım saniyeden uzun sürerse gösteriliyor; ekran artık donmuş gibi görünmüyor.
- **Hata kodu:** Dosya yine de açılamazsa iletinin sonunda kısa bir kod var (ör. `SecurityException`, `header`), böylece bir sonraki bildirim nedeni söylüyor.
- **Başlık kuralı:** `%PDF-` artık ilk 1 KB içinde herhangi bir yerde olabilir (pdf.js gibi). Önceden yalnız ilk baytta aranıyordu; başında BOM ya da boşluk olan PDF'ler "desteklenmiyor" sayılıyordu.
- **Android 7–10:** Bu sürümlerde çizicinin bir reddi motoru o çalışma boyunca kapatıyor (koruma 2). Bu yüzden şifreli ya da biçimi şüpheli dosyalar doğrudan kopya yoluna gidiyor.

**Doğrulama:** Cihaz testi `i_pdfs_the_renderer_refuses_still_open` Android 7 emülatöründe geçti. Test 6 sorunlu dosya üretiyor: AES-256 ve RC4 sahip parolalı, başında fazladan bayt, sonunda 70 KB fazladan bayt, bozuk `startxref`, kullanıcı parolalı. Her biri kitaplığa eklenip kapak ve sayfa sayısıyla açılıyor. Parolalı dosya parolasız ve yanlış parolayla açılmıyor, doğru parolayla açılıyor, kapatıldıktan sonra yeniden parola istiyor.
**Bilinmeyen:** Kullanıcının telefonundaki dosyanın asıl nedeni (dosyayı görmedim). Neden yukarıdakilerden biriyse düzeldi; değilse yeni ileti nedeni bir kodla söyleyecek.

## 34. Geri dönüş: v57 arayüzü yeniden uygulama (versionCode 60)

**Kullanıcının telefondaki değerlendirmesi (v58/v59):**
- PDF açılırken neyle açılacağı (3D kitap / görüntüleyici) sorulmuyor.
- Düğmeler eski Android görünümünde.
- Görüntüleyicide sayfalar beyaz kalıyor.
- 3D kitapta başlıklarda sorun var.
- Sonuç: "v57 sorunsuzdu ve grafiksel olarak hoştu."

**Karar:** K6-H'nin yerel ana sayfası **v57'nin web arayüzü kalitesine ulaşmadan varsayılan yapıldı. Bu bir hataydı.**
- v60'ta uygulama yeniden v57'nin arayüzüyle açılıyor; kitaplığın sahibi yine web uygulaması.
- Yerel ana sayfa kodu duruyor ama kapalı (`Store.nativeShell`, varsayılan kapalı). Ayarlardan açılan bir seçenek bile yok.
- Yerel kabuk, v57 ile ekran ekran yan yana karşılaştırılıp eşleşmeden yeniden açılmayacak.

**v58/v59'da yapılan değişikliklerin geri verilmesi (`HandBack` + `web/js/handback.js`):** Telefondaki v58/v59 değişiklikleri ilk açılışta bir kez web uygulamasına geri aktarılıyor:
- yerelde eklenen kitaplar (bayt bayt, SHA-256 denetimli),
- her kitap kaydı (son sayfa, açılma zamanı…),
- devirden sonra yazılan veri ve ayarlar (yalnız `lumen.*`),
- yerelde yapılan temalar.

Kurallar:
- Hiçbir şey silinmiyor. v58/v59'da silinen bir kitap web'de yeniden görünebilir.
- Bozuk bir dosya hiçbir şey eklemiyor; ertesi açılışta yeniden deneniyor.

**v57'ye göre korunan iyileştirmeler:**
- AGP 9.3.3 / R8 tam mod / temel profil (Play Console uyarıları).
- WebView'in sayfa işlemi çöktüğünde uygulamanın kapanmaması.
- Yedekte Claude anahtarının yazılmaması.
- Android 14'te kötü adlı zip'in temiz reddi.
- Platform çizicisinin reddettiği PDF'lerin PdfBox kopyasıyla açılması (§33). Bu yol yalnız yerel ekranlarda (3D kitap, görüntüleyici, araçlar) kullanılıyor.

**Bu sürümde düzeltilen gerçek hatalar:**
- **Görüntüleyicide beyaz sayfalar:** Motor aynı anda en çok 2 belge açık tutuyordu ve fazlasında en eskisini kapatıyordu. Kapanan belgeyi gösteren ekran o andan sonra hep boş (beyaz) sayfa çiziyordu. Yerel kabukta içe aktarma ve yan ekranlar ek belgeler açtığı için bu sık oluyordu. Artık dosyadan açılmış bir belge yer açmak için kapatılsa bile anahtarı geçerli kalıyor ve ekran çizdiği anda yeniden açılıyor; sınır 3. Cihaz testi `k_documents_closed_for_room_open_again` ile doğrulandı.
- **Geniş (yatay) kitaplarda kapak:** Logo yalnız genişliğe göre ölçeklendiği için "PAGAE" yazısının üstüne biniyordu. Artık yüksekliğe göre de sınırlı.

**Doğrulama:**
- Tarayıcı testi `give-back…` geçti: yerelde eklenen kitap tüm baytlarıyla geliyor, son sayfa ve not telefondaki gibi oluyor, `lumen.*` dışı anahtar alınmıyor, bozuk sağlama toplamında hiçbir şey eklenmiyor, ikinci çalıştırma hiçbir şeyi değiştirmiyor.
- Cihaz testi `j_…` geçti: devirden sonra değişen veriler sunuluyor, devir anında yazılanlar sunulmuyor, dosya baytları aynı; uygulama açılınca web arayüzünde kalıyor.

**Denenmeyen:** Telefonda v59 → v60 geri aktarımı (Android 7 emülatörünün WebView'i web uygulamasını çalıştıramıyor).

## 35. v1.0 temizlik ve boyut sürümü (versionCode 61)

**Silinen ölü kod.** v60'ta kapatılan yerel ana sayfa katmanının tamamı kaldırıldı; git geçmişinde (`871c6d1`) duruyor.
- Kaldırılan dosyalar: `shell/` (Host, Shell, Feeds, Backup, BookOcr, MarkCheck), `HomeActivity`, `BookPicker`, `data/Migrate.kt`, `web/js/migrate.js`.
- Görüntüleyici, 3D kitap, ayarlar ve Office ekranlarındaki "yerel uygulama modu" dalları kaldırıldı; bu dosyalar v57 hâline döndü.
- DataStore bağımlılığı kaldırıldı. Kitaplık sıralama tercihi artık SharedPreferences'ta; eski tercih bir kez "son açılan"a döner.
- 102 kullanılmayan metin anahtarı silindi (784 → 682).
- Testlerden de karşılıkları silindi: `NativeShellTest`, göç testleri.

**Kalanlar.** Geri aktarım (`HandBack` + `handback.js`) yalnız v58/v59 kurulu telefonlar için kaldı.

**Boyut.** Ölçümler aşağıdaki "Ölçüm" bölümünde (v60 → v1.0).
- WebAssembly Tesseract (2 çekirdek + JS, ~7,9 MB ham) APK'dan çıkarıldı. Uygulama metni zaten yerel Tesseract ile, aynı dil verisiyle okuyor; `web/` tarayıcı testleri için dosyaları tutuyor.
- 13 karşılama kılavuzunun görselleri yeniden sıkıştırıldı: 14,1 MB → 8,6 MB. Göz kontrolünde farkı görünmüyor; 150 dpi kesit karşılaştırıldı.
- Release'te 32-bit x86 kütüphaneleri yok. arm64, armv7 ve x86_64 kalıyor; debug derlemeleri dördünü de tutuyor.
- Sürüm damgaları (`META-INF/*.version`) ve korutin hata ayıklayıcı tablosu paketlenmiyor.
- `mjs`/`wasm` artık sıkıştırılmadan saklanmıyor.

**Play uyumu ve hatalar.**
- **16 KB bellek sayfası:** Tesseract4Android 4.7.0'ın yerel kütüphaneleri 4 KB hizalıydı. Play, Android 15+ hedefleyen güncellemelerde 16 KB destek istiyor. 4.8.0'a geçildi; tüm `.so` dosyaları `0x4000` hizalı (readelf ile doğrulandı).
- **Dil bölmesi kapalı:** Pagae dili uygulama içinden seçtiriyor. Play yalnız telefonun dillerini yüklediğinde, seçilen dildeki yerel ekran metinleri eksik kalabiliyordu (lint `AppBundleLocaleChanges`). `bundle.language.enableSplit = false`.
- **3D kitapta Geri (Android 13+ / hedef 36):** Metin seçiliyken Geri, seçimi temizlemek yerine kitabı kapatıyordu, çünkü `onBackPressed` artık çağrılmıyor. `OnBackInvokedCallback` eklendi.
- **Platform çizicisinin reddettiği PDF'ler:** Web uygulamasının yerel ekranlara verdiği kopya (3D kitap, görüntüleyici, araçlar) artık PdfBox ile okunabilir hâle getirilip açılıyor. Kapsanan durumlar: sahip parolalı şifreleme, başta/sonda fazladan bayt, bozuk `startxref`. Kullanıcı parolalı dosya "protected" olarak bildiriliyor.
- **Beyaz sayfa düzeltmesinin kapsamı:** Web'den gelen belgeler de park ediliyor; dosyası yer açmak için kapatıldığında silinmiyor, belge yeniden açılıyor.
- **Sayfa işleminin yeniden başlaması:** WebView'in sayfa işlemi öldüğünde, yerel bir ekran öndeyse sayfa ancak uygulamaya dönülünce yeniden başlıyor. Önceden bu durumda açık kitabın belgesi kapanıyordu.
- **Küçük düzeltmeler:** Kaynak dosyalarının ortasındaki BOM karakterleri `\uFEFF` kaçışına çevrildi. Kesik ekran (`windowLayoutInDisplayCutoutMode`) `values-v27`'ye taşındı. Yazı biçimi bayrakları düzeltildi. Lint: **0 hata**.

**Ölçüm (gerçek dosyalardan; Play'in indirme boyutu değil):** Raporda verildi; aynı sayılar `ANDROID_REHBERI_TR.md` v61 girdisinde.

## 36. Office belgeleri Pagae sayfası olarak, düzeltme ekranı, yakınlaştırma kayması (versionCode 62, sürüm 1.1)

**Yakınlaştırınca kayma.**
- Web görüntüleyici (`web/js/viewer.js`):
  - Yakınlaştırma artık parmakların altındaki sayfa noktasına bağlı (`_anchor` / `_toAnchor`). Eski doğrusal kaydırma hesabı, sayfa aralıkları ve ortalama yüzünden bırakınca belgeyi kaydırıyordu.
  - Kıstırma sırasında tarayıcının kendi kaydırması ve savurması kapalı.
  - Bir parmak kalınca o dokunuş bitene kadar sayfa kaymıyor.
- Yerel görüntüleyici (`PdfPagesView`): yakınlaştırılan dokunuşta kalan parmağın kaydırması ve savurma yok sayılıyor.

**Word / Excel / PowerPoint, Pagae sayfaları olarak.**
- `office/OfficePages.kt` belgeyi telefonda gerçek metinli bir PDF'e diziyor:
  - Word: A4 sayfa; başlıklar, iki yana yaslı paragraflar, asılı liste işaretleri, çizgili tablolar, resimler, sayfa numarası.
  - Excel: yatay sayfa; her sayfada sütun harfleri ve satır numaraları, sayılar sağa yaslı.
  - PowerPoint: slayt başına bir sayfa. Gövde yer tutucuları madde işaretlerini ana slayttan alıyor.
- Web uygulaması bu sayfaları her PDF gibi açıyor: kitap/görüntüleyici seçimi, 3D kitap, net yakınlaştırma, vurgu, arama, Efai, çalışma modu, PDF araçları.
- Kayıt türü (`docx`/`xlsx`/`pptx`) değişmiyor. İşaretler kitabın kimliğine bağlı.
- Sayfalar `cacheDir/opages` altında kitap + boyut + düzen sürümü adıyla tutuluyor (`OfficeRenditions`). İkinci açılış anında; en fazla 16 dosya / 256 MB tutuluyor.
- Sayfa hazırlanamazsa veya yerel köprü yoksa (tarayıcı testleri) eski basit görünüm (`docview.js`) açılıyor.
- "Belge görünümü" seçeneği slayt gösterisi ve CSV için hâlâ var. Oradan "Sayfa görünümü" ile geri dönülüyor.

**Düzeltme ekranı (`OfficeEditActivity` + `office/OfficeEdit.kt`).**
- Seçenekler → "Metni düzelt".
- Her Word paragrafı, slayt metin kutusu paragrafı ve dolu Excel hücresi bir satır. Arama, başlık/slayt/sayfa grupları, değişiklik işareti ve tek tek geri alma var.
- Kaydet, belgenin kendi XML'ini değiştirip **yeni bir kopya** yapıyor ("… (düzeltildi).docx"). Kopya kütüphaneye eklenip açılıyor; asıl dosya değişmiyor.
- Değişen paragraf ilk parçasının biçimini koruyor. Hücre sayı gibi okunuyorsa sayı, değilse metin olarak yazılıyor ("1.234,5" → 1234.5). Mantıksal hücre mantıksal kalıyor.
- Formül, hata ve tarih hücreleri kilitli.
- Dokunulmayan zip girdileri bayt bayt aynı kopyalanıyor (testle doğrulandı).

**Köprüler (MainActivity).**
- `officePagesUrl(key)` ve `officePagesStart(path, key)`: tek iş parçacığı; sonuç `Lumen.officePagesDone` ile dönüyor.
- `officeEdit(path, title, lang)`: REQ 86, sonuç `addBooks` ile.
- Yol yalnız `cacheDir/office` içinde kabul ediliyor; anahtar `[A-Za-z0-9_-]{1,80}`.
- Sayfalar `/opages/` yolundan `WebViewAssetLoader` ile veriliyor.

**Testler.**
- JVM `OfficeEditTest` (6): düzeltme, bayt bayt koruma, sayı/metin/mantıksal hücre, formül/hata kilidi, ortak metinler, sayı okuma.
- Cihaz `OfficeOnPhoneTest` (4):
  - Sayfa boyutları ve PdfBox ile çıkarılan gerçek metin.
  - Önbellek adları ve temizliği.
  - Android'in XML yazıcısıyla düzeltme.
  - Düzeltme ekranının görüntüsü ve kaydı.
- Tarayıcı `13_officepages.js` (3): taklit telefonla DOCX → görüntüleyici, yakınlaştırma noktası sabit, ikinci açılışta yeniden dizme yok; PPTX → 3D kitap, seçenekler, belge görünümü ve geri dönüş; dizme hatasında basit görünüm.

**Ölçüm (gerçek dosyalardan; Play'in indirme boyutu değil).**
- APK: 47.831.175 → 47.891.483 bayt (+60 KB). Artışın kaynağı: dex +21 KB, web dosyaları +9 KB, test dışı yeni kod.
- AAB: 35.990.755 → 36.057.365 bayt (+67 KB).
- arm64 tahmini: 25,1 MB sıkıştırılmış, 49,1 MB açılmış (v61: 49,0).
- Yeni bağımlılık yok. Sayfa düzeni Android'in kendi `PdfDocument` ve `StaticLayout` sınıflarıyla yapılıyor.


## 37. Sayfa değiştirirken bekleme (versionCode 63, sürüm 1.2)

**Sorun.** Sayfa değişince yeni sayfa bir süre boş kalıyor veya geç netleşiyordu; geçiş anında kare takılmaları oluyordu.
Ölçülen sebepler:
- Metin katmanı (seçim, arama işaretleri) her sayfa çizilir çizilmez kuruluyordu. Ana iş parçacığındaki en pahalı iş buydu ve tam geçiş anına denk geliyordu.
- Sepya/gece gibi renk tonları sayfanın tüm piksellerini JavaScript'e okuyup (`getImageData`) geri yazıyordu.
- Gece tonu, fotoğraf alanlarını bulmak için sayfayı her çizimde pdf.js'e yeniden ayrıştırtıyordu.
- Hızlı sayfa geçişinde bir sonraki sayfa hazır değilse ekranda boş sayfa kalıyordu.
- 3D kitapta her doku yüklemesinden sonra `gl.getParameter` çağrısı GPU'nun işini bitirmesini bekletiyordu.

**Web görüntüleyici (`web/js/viewer.js`).**
- Çizim sırası yeniden düzenlendi:
  1. Ekrandaki sayfa; boşsa önce hızlı küçük resmi.
  2. Okuma yönündeki bir sonraki sayfa, net.
  3. İleriki üç sayfa ile geriki bir sayfanın hızlı küçük resimleri (netliğin üçte biri, piksellerin dokuzda biri).
  4. Yakındaki diğer sayfalar, net.
- Okuma yönü kaydırmadan çıkarılıyor; ileri giderken ileri, geri giderken geri bakılıyor.
- Metin katmanları sayfalar 200 ms durunca kuruluyor; önce ekrandaki sayfa, sonra yakındakiler, birer birer.
- `_drawHl` artık sayfa boyunu ölçmek için düzen hesaplatmıyor (sayfanın bilinen en-boy oranı kullanılıyor). Sayfa yükseklikleri konumlarla birlikte önbellekte.
- Uzaktaki sayfalar bırakılırken `page.cleanup()` çağrılıyor (pdf.js'in kendi görüntüleyicisinin yaptığı gibi).
- Renk tonları tuvalin kendi karışım kiplerinden yapılıyor: `multiply`, `lighter`, `difference`, `color`. Sayfa JavaScript'e okunmuyor.
  - Sepya, gri ve mürekkep renkleri piksel döngüsüyle aynı (en fazla 1 fark).
  - Gecede metin ve gri tonlar aynı. Doygun renklerde `color` kipi tonu koruyarak kırpıyor; kanal kanal kırpmadan biraz farklı (ortalama fark 3/255).
  - Hangi yolun daha hızlı olduğu telefona göre değişiyor (GPU tuvali olup olmaması). İlk üç büyük sayfa iki yolla da ölçülüyor, oturumun geri kalanında hızlı olan kullanılıyor.
  - Piksel döngüsü yedek olarak ve testlerde karşılaştırma ölçüsü olarak duruyor.
- Fotoğraf alanları sayfa ve döndürme başına bir kez okunuyor (`_rects`).

**3D kitap (`reader.js`, `engine.js`, `sources.js`).**
- Ekrandaki sayfanın dokusu yoksa (atlama, çok hızlı çevirme) önce 600 px yüksekliğinde hızlı bir resim, sonra net olanı.
- Sayfa çevrilirken, o çevirmede görünmeyen sayfaların dokuları GPU'ya gönderilmiyor. Çevirme bitince her karede birer birer gönderiliyor.
- Anizotropi üst sınırı bir kez soruluyor; doku başına `getParameter` (GPU'yu bekletme) kalktı.
- Kitabın bıraktığı sayfalar için `release(i)` → `page.cleanup()`.

**Ölçüm.**
- Ortam: `tests/bench/pageturn.js`; Chromium, 393×851 CSS px, DPR 2,75, işlemci 8 kat yavaşlatılmış (taranmış gece testinde 4 kat).
- Bu sayılar sürümleri karşılaştırmak içindir, telefonun gerçek milisaniyesi değildir.
- Ölçüm dosyaları `tests/bench/make_heavy_pdf.py` ve `make_scan_pdf.py` ile üretildi:
  - Ders kitabı benzeri: 60 sayfa, iki sütun yoğun metin, vektör grafik, her üç sayfada bir fotoğraf.
  - Taranmış kitap: 300 dpi tam sayfa JPEG.
- Her ayar 3 kez çalıştırıldı.
- "Boş" = sayfaya gelindiğinde hiç resim yok. "En kötü kare" = her geçişteki en uzun kare aralığının ortancası.

| Durum | Boş geçiş (v62 → v63) | En kötü kare ortancası |
|---|---|---|
| Ders kitabı, tek sayfa, kâğıt, 400 ms'de bir sayfa | 0/48 → 0/48 | 144 → 105 ms |
| Ders kitabı, tek sayfa, sepya | 0/48 → 1/48 | 409 → 133 ms |
| Ders kitabı, sürekli kaydırma, 250 ms'de bir sayfa | 13/60 → 7/60 | 141 → 87 ms |
| Taranmış, tek sayfa, gece, 500 ms'de bir | 27/42 → 22/42 | 235 → 225 ms |
| Taranmış, sürekli, kâğıt, 300 ms'de bir | 34/54 → 31/54 | 221 → 204 ms |

- Taranmış kitaplarda sınır pdf.js'in JPEG çözmesi (JavaScript). Küçük resim de tam çözme istiyor, o yüzden kazanç az.
- Taranmış kitaplar için asıl çözüm, yerel PDF motoru (Android PDFium). Ayarlar'da var ama gerçek telefonda ölçülene kadar varsayılan kapalı.
- Bellek: taranmış 28 sayfa okunduktan sonra tarayıcı süreçlerinin toplamında anlamlı fark ölçülmedi (1684 / 1757 MB, gürültü içinde).

**Testler.** Tarayıcı `14_pageturn.js` (5):
- Uzak atlamada önce hızlı resim, sonra net resim; metin katmanı sonradan geliyor; uzak sayfa bırakılıyor.
- Okurken bir sonraki sayfa önceden net; geri dönünce yön dönüyor; bırakılan sayfa pdf.js'te temizleniyor.
- Karışım kipiyle ton ile piksel döngüsü karşılaştırması (metin, fotoğraf, renk).
- Ton yolunun ölçülüp seçilmesi; fotoğraf alanlarının bir kez okunması.
- 3D kitapta hızlı resim, çevirme sırasında gereksiz doku yüklenmemesi, doku başına `getParameter` olmaması.

Fixture: `tests/fixtures/pages40.pdf` (40 sayfa; uygulamaya girmiyor).

## 38. Gelir modeli, Efai soru hakları, ışıklı kitap (versionCode 64, sürüm 1.3)

**Kararlar (kullanıcının).**
- Soru hakları sunucuda doğrulanır.
- FOSS sürümü şimdilik yok.
- İlk kurulumda 5 hak hediye edilir ve bu belirgin gösterilir.
- Tüm Efai istekleri hak harcar.
- Kütüphane banner'ı her zaman açıktır; kapatma anahtarı yok.

**Sunucu (`proxy_server/api/`).**
- `_credits.js`: bakiye Upstash Redis'te tutulur, her install id için bir kayıt.
  - Her değişiklik tek bir Lua betiğidir. Bu yüzden eşzamanlı istekler bakiyeyi sıfırın altına düşüremez, hiçbir şey iki kez sayılmaz.
  - İlk görüşte 5 hak hediye edilir; bir IP günde en fazla 3 hediye alabilir.
  - Bir işlem (`x-pagae-act`) tek hak harcar. İşlem başına en fazla 12 çağrı ve 15 dakika geçerlidir; uzun işler yeni bir kimlikle sürer.
  - Model yanıt veremezse hak iade edilir; tekrar deneme yine yalnız bir hak harcar.
- `chat.js`: hakkı Groq'a gitmeden alır. Hak yoksa 402 döner, model çağrılmaz. Hak deposu çökerse Efai açık kalır.
- `credits.js`: bakiyeyi ve geçmişi okur (aynı origin ve id kuralları).
- `ssv.js`: AdMob'un sunucu tarafı doğrulaması.
  - Google'ın ECDSA anahtarlarıyla imza kontrolü yapılır; anahtarlar 12 saat önbellekte tutulur.
  - `transaction_id` başına bir kez tam 5 hak eklenir.
  - `ADMOB_REWARDED_UNIT` verilirse başka reklam birimleri reddedilir.
- Upstash bağlı değilken haklar uygulanmaz ve Efai eskisi gibi çalışır.
- Bilinen sınır: install id telefonda üretiliyor. Uygulama verisini silen biri yeni hediye alabilir (IP başına günde 3 ile sınırlı).

**Web.**
- `credits.js`: hak göstergesi ("EFAI SORU HAKKI: n", hediye simgesi), hak bitince kart ve "5 Hak Kazan", geçmiş sayfası, kişiselleştirilmiş reklam anahtarı (varsayılan kapalı: `npa=1`).
  - Kütüphane banner'ı yerel AdMob görünümüdür; sayfa yalnız konum bildirir. Bir sayfa (sheet) açıkken, başka sekmede veya klavye açıkken gizlenir. Reklam gelmezse yer ayrılmaz.
  - Buy Me a Coffee bağlantısının tek yeri: `web/js/credits.js` içindeki `COFFEE_URL` (boşken düğmeler "bağlantı henüz eklenmedi" der).
- `efai.js` `groqChat`: `act` ile işlem kimliği gönderir, `x-pagae-credits` başlığından bakiyeyi okur. 402 `credits` ise hak kartı açılır; 402 `action` ise yeni bir kimlikle bir kez daha denenir.
- Sohbetin anahtar kelime çağrısıyla cevabı, bir çevirinin parçaları, test üretme ve çözme birer işlemdir.
- `lightbook.js`: kütüphane ekrana gelince uygulamaya "hazır" der. Ayarlar → Ses'e iki anahtar ekler: Açılış ışığı ve Açılış sesi.

**Android.**
- `ads/Ads.kt`: UMP onayı, sonra MobileAds (arka planda, ilk ihtiyaçta).
  - Ödüllü reklam önceden yüklenir; SSV userId = install id.
  - "earned" ancak sonuna kadar izlenip kapatılınca döner; her reklamın tam bir sonucu olur.
  - Adaptif kütüphane banner'ı, 90 saniyede bir yeniden dener.
  - Gerçek kimlikler `android/ads.properties` dosyasından okunur (git dışı); dosya yoksa Google'ın test kimlikleri kullanılır (`BuildConfig.ADS_TEST`).
- `efai/Credits.kt` ve `EfaiClient`: işlem kimliği, `CREDITS` hatası, bakiye. Yerel Efai ekranında hak göstergesi ve "5 Hak Kazan" var.
- `lightbook/`: Pagae'nin ışıklı kitabı.
  - `LightBookScene`: zaman çizelgesi (JVM'de test edilir).
  - `LightBookRenderer`: OpenGL ES 3.0. Kumaş kapak, krem forzaçlar, lif dokulu boş sayfalar, sayfa kenarı çizgileri, sabit eğrilikli serbest yapraklar, oluğa dalan sayfa kemeri. Hacimsel ışık yarım çözünürlükte ray-march ile hesaplanır ve iki yönde bulanıklaştırılır, ekran karışımıyla eklenir.
  - `LightBookView`: TextureView ve kendi GL iş parçacığı. Hareket saate bağlıdır (60/90/120 Hz). İlk 20 kare 24 ms'yi aşarsa hafif sürüme geçer.
  - `LightSound`: sesler dosya olmadan, telefonda sentezlenir.
  - `LightBook`: açılış ve ödül. Dokunuşla geçilir. Sistemde animasyonlar kapalıysa sade bir solma kullanılır. Uygulama hazır değilse ışık nefes alarak bekler (en fazla 6 sn).
- Açılış: 3,0 sn (ilk kurulumda ışık biraz daha uzun kalır, toplam yine 3,0 sn). Ses varsayılan kapalı. Telefon sessiz veya titreşimdeyse ses hiç çalmaz.
- Ödül: 2,0 sn (ilk ödül 2,3 sn); "+5" ve "Efai Soru Hakkı Kazandın" yazısı, hafif bir dokunsal geri bildirim. Yalnızca sunucu hakları ekledikten sonra oynar.

**Kapak.**
- `bookcover.js` `coverLayout`/`checkLayout`: logonun yüksekliği artık kapak genişliğiyle değil, çerçeve ile "PAGAE" yazısı arasındaki boşlukla sınırlı.
- Geniş kapaklarda (slayt sayfaları, yatay PDF) logo yazının, çizginin ve çerçevenin üstüne taşıyordu. A4 kapaklar aynı kaldı.
- Kullanıcının referans görseli gelmediği için bunun o sorun olduğu doğrulanmadı.

**Testler.**
- `tests/credits.test.js`: 22 kontrol, gerçek Redis'te Lua betikleri. Hediye, işlem, iade, eşzamanlılık (20 soru / 5 hak → tam 5), SSV imzası ve tekrarı, IP sınırı, depo çökmesi.
- `15_credits.js`: 7 tarayıcı testi.
- `LightBookSceneTest`: 6 JVM testi.
- `LightBookOnPhoneTest`: 3 cihaz testi. Gerçek GL ES 3 sürücüsünde shader derleme ve kareler (files/lb_*.png).

## 39. Açılış filmi, tur çakışması, Play üzerinden destek, kapalı kitabın sığması (versionCode 65, sürüm 1.4)

**Kullanıcının bildirdikleri.**
- İlk açılışta ışıklı kitap ile tanıtım turu üst üste biniyordu.
- Sol sayfa yığınının altında "barkod" gibi çizgiler görünüyordu; sayfalar gri ve donuktu.
- Açılışta hafif kasma vardı ("telefondan telefona kasmasın").
- Kahve desteği bağlantıyla değil, Google Play'in kendi ödemesiyle olmalı.
- Geniş bir belgenin kapalı kitabında logo büyük duruyordu ve kitap ekranın sağından taşıyordu.

**Kasma: canlı çizim yerine önceden çekilmiş film.**
- Işıklı kitap artık telefonda her açılışta çizilmiyor. Aynı sahne (`LightBookScene` + `LightBookRenderer`) bir kez, geliştirici makinesinde kare kare çekilip H.264 videoya dönüştürülüyor: `res/raw/intro.mp4` ve `res/raw/reward.mp4`.
- Telefonda `MediaPlayer` + `TextureView` ile oynatılıyor. Çözme donanımda yapılıyor; CPU ve GPU yükü telefondan telefona neredeyse aynı. Hacimsel ışık bu yüzden tam çözünürlükte ve 40 adımla hesaplanabildi (telefonda yarım çözünürlük gerekiyordu).
- `LightBookView` (canlı GL) ve kullanılmayan `LightBook.lite()` silindi.
- Film nasıl yeniden çekilir: `ADB=… tools/make_intro_film.sh intro reward`. Emülatörde veya telefonda debug uygulaması ve test APK'sı kurulu olmalı. `IntroFilmTest` yalnız `-e film 1` ile çalışır; normal test koşusunda atlanır.
- Film 720x1560, H.264 High 4.0. İlk sürüm 1080x2340 idi; Android 7'nin yazılım çözücüsü 2048 pikselden büyük videoyu reddetti (emülatörde release denemesinde görüldü: `SoftAVCDec: Unsupported resolution`), açılış hiç oynamadan geçildi. Yumuşak ışık büyütülünce gözle görülür bir şey kaybetmiyor; iki film toplam 0,55 MB.
- Portrede film ekranı doldurur (ortadan kırpılır); yatayda sığdırılır, kenarlar filmin arka plan rengiyle (`#0C0C0E`) dolar.
- Uygulama hazır olmadan film biterse son kare bekletilir, hazır olunca 450 ms'de solar. Dokununca 280 ms'de solar. Güvenlik süresi 7 sn.
- Ödül filminde "+5" ve "Efai Soru Hakkı Kazandın" yazıları filmin üstünde yerel `TextView` olarak çiziliyor; böylece dile göre değişebiliyor.

**Çizgiler ve donuk sayfalar.**
- Sayfa kenarındaki sinüs çizgileri kaldırıldı; yerine hafif bir gürültü dokusu geldi.
- Kağıt rengi ve ana ışık daha aydınlık.
- Asıl neden: sayfa yüzü cilt yerinde hafifçe kıvrılıyor, ama sayfa bloğunun ön ve yan yüzlerinin üst kenarı düz kalıyordu. Kıvrık sayfa ile düz kenar arasında ince bir yarık açılıyor, içinden bloğun iç yüzleri koyu lekeler halinde görünüyordu ("barkod"). Artık yan yüzlerin o kenarı da sayfayla birlikte kıvrılıyor (`face(..., edgeY)`, gölgelendiricide `aDip = 2`: konum kayar, normal korunur). Ön/arka yüzler 20 yerine 40 parçaya bölündü ki kıvrımı izleyebilsin.
- Yerine oturmuş serbest yapraklar da artık çizilmiyor (sayfanın üstünde aynı yerde ikinci bir yüzey oluşturuyorlardı).

**Tur çakışması.**
- `MainActivity.nativeTour` turu yalnız açılış ekrandan kalktıktan sonra başlatır (`intro?.onGone(go) ?: go()`).

**Destek: Google Play Faturalandırma.**
- `ads/Tips.kt`, `com.android.billingclient:billing:8.3.0`. Beş tüketilebilir ürün: `pagae_tip_1` … `pagae_tip_5`.
- Google Play kullanıcının istediği tutarı yazmasına izin vermez. Ödeme ancak Play Console'da önceden oluşturulan ürünlerle alınabilir. Bu yüzden sabit kademeler var; Play her kademeyi kullanıcının kendi para biriminde gösterir.
- Satın alma hemen tüketilir: aynı kademe tekrar verilebilir ve onaylanmadığı için iade edilmez. Uygulamada hiçbir şey açmaz.
- Web: `credits.js` destek bloğu fiyatları uygulamadan ister. Yalnızca destek ekranı gösterildiğinde Play'e sorulur (açılışta Play'e bağlanılmaz). Buy Me a Coffee bağlantısı ve `COFFEE_URL` kaldırıldı.
- Köprüler: `tipList()` → `Lumen.support._tips(json)`, `tipBuy(id)` → `Lumen.support._tipDone("thanks"|"cancelled"|"pending"|"failed")`.

**Kapak.**
- Logo sınırı (v64) geniş kapakta doğrulandı: 1,66 oranlı bir kapakta logo, "PAGAE" yazısı ve çizgi ayrı duruyor. Kullanıcının fotoğrafı v64'ten önceydi.
- Kapalı kitap portrede sayfa genişliğinin %84'ü kadar çiziliyor ve açılırken tam boya büyüyor (`CLOSED_FIT`, `RP.layout`). Kapak tahtası, sayfa bloğu ve kameraya doğru kalkış eklenince eskiden ekranın sağından taşıyordu.

**Testler.**
- `15_credits.js` destek testi: Play yokken uyarı ve dış bağlantı yok; ayarlarda blok var ama Play'e sorulmuyor; profilden açılınca fiyatlar geliyor, dokununca doğru ürün satın alınıyor, teşekkür mesajı çıkıyor; ürün yoksa bunu söylüyor.
- `LightBookOnPhoneTest.films_play_here`: iki film telefonda gerçekten oynatılır (ilk kare çizilir, çözücü hatası yok, süre 1,5–3 sn). Eski 1080x2340 filmle Android 7 emülatöründe bu test başarısız oluyor, 720x1560 ile geçiyor.
- `intro_frames` ölçüm alanı, uçan yaprakların en üst noktasının üstüne alındı (daha aydınlık kağıt eski alanı dolduruyordu).

**Boyut (v64 → v65).** APK 50,23 → 50,88 MB (+0,65), AAB 40,51 → 41,33 MB (+0,82). Filmler 0,55 MB, Play Faturalandırma kitaplığı ve kodu dex'e +0,21 MB. İndirme boyutu Play Console'da görülür; bu sayılar dosya boyutu.

## 40. Açılış filmi uygulama yerleşince başlıyor (versionCode 66, sürüm 1.4.1)

**Kullanıcı:** "İlk açılışta hâlâ bir kasma hissi var; gerekirse 0,5–1 saniye sonra gelsin."

**Neden:** Film `TextureView` ile uygulamanın kendi penceresinde çiziliyor. Video donanımda çözülse de her kare ekrana uygulamanın ana iş parçacığı üzerinden geçiyor. Soğuk açılışın ilk anlarında ana iş parçacığı web görünümünü ve kitaplığı kuruyor. Emülatörde `Choreographer: Skipped 101–281 frames` görüldü. Film tam bu sırada başladığı için kare atlıyordu.

**Çözüm (`LightBook.whenCalm`):**
- Film hazırlanır ama kendi karanlık ilk karesinde bekler.
- Başlaması için iki koşul gerekir: açılıştan en az 600 ms geçmiş olmalı (`CALM_MIN`) ve ana iş parçacığı art arda 8 kareyi zamanında vermiş olmalı (`CALM_FRAMES`). Ekranın tazeleme hızı ölçülerek bulunur, 60–144 Hz hepsi doğru sayılır.
- En geç 1500 ms'de film yine de başlar (`CALM_MAX`).
- Ses efektleri filmin başlangıcına göre zamanlanır. "Geç"e dokunmak bekleme sırasında da çalışır.

**Ölçüm (emülatör, 3 soğuk açılış):** Film açılıştan 3368, 1789 ve 1749 ms sonra başladı. Her seferinde, ana iş parçacığındaki büyük takılma bittikten hemen sonra. Emülatör çok yavaş; telefonda bu süre 0,6–1 sn civarında olmalı. Bu, telefonda ölçülmedi.

**Testler:** Cihaz debug paketi 51/51, JVM 116/116. Release emülatörde açıldı.

## 41. Signature Intro 3.0: yıldızlar, temaya göre kapak, kapakta Pagae imzası (versionCode 67, sürüm 1.5)

**İstek:** "PAGAE SIGNATURE INTRO 3.0". Yıldızlar yalnız kitap açılırken çıkacak, kapak rengi temaya göre olacak, kapakta küçük ve zarif bir "Pagae" yazısı olacak. Mevcut akıcılık bozulmayacak.

**Neden mevcut performans korunuyor:** Açılış v1.4'ten beri önceden çekilmiş bir video. Yıldızlar, parçacıklar, kapak rengi ve imza filmin içine çiziliyor. Telefonda çalışan kod aynı kaldı (aynı `MediaPlayer` + `TextureView`, aynı 720x1560 H.264 High 4.0). Yeni grafik motoru, kitaplık ya da canlı çizim yok. Telefonun yükü filmin bit hızı kadar; o da düştü (aşağıda).

**Sahne (`LightBookRenderer`, yalnız film çekilirken çalışır):**
- *Yıldızlar.* Arka plan geçişinde tek döngüde 22 yıldız çiziliyor; ayrı bir katman ya da doku yok.
  - Yerleşim sabit ve tohumlu (`placeStars`): çoğu kitabın üstünde, birkaçı yanlarda, üçü ışığın içinde.
  - Her yıldızın bir eşiği var. Kitap kapalıyken `Frame.stars` 0; kapak açıldıkça (`0,25 × openAmt`) ve ışık yükseldikçe (`0,9 × light`) artıyor. Işığa yakın olanlar önce beliriyor.
  - Görünüm: sıcak beyazdan şampanyaya küçük bir çekirdek ve çok hafif bir hale. Uzaktakiler küçük ve sönük.
  - Yaklaşık üçte biri yavaşça parlıyor, gerisi sabit. Yakın olanlar çok az yukarı kayıyor (derinlik hissi).
  - Son ışık genişlemesinde (`widen`) ışığın içinde kayboluyorlar. Ödül filminde yıldız yok.
- *Mikro parçacıklar.* Işık sütununun içinde 10 küçük toz zerresi yavaşça yükselip sönüyor. Yalnız ışık varken görünüyorlar.
- *Kapak rengi (`Cover`).*
  - `NIGHT` (koyu temalar): Pagae'nin okuyucudaki kendi kitap kapağının gece laciverti, şampanya varak imza.
  - `IVORY` (açık temalar): fildişi/taş rengi kumaş, mat baskı imza.
  - Arka plan her iki temada da karanlık ve sakin.
- *İmza.*
  - Ön kapağın dış yüzü için yeni bir malzeme (`FRONT = 5`). "PAGAE" ince, geniş aralıklı büyük harflerle bir kez küçük bir dokuya (512x96, R8, mipmap'li) yazılıyor.
  - Kapağın alt kısmında, kabartma çerçevenin içinde; kapak genişliğinin %27'si.
  - Lacivertte varak, ışığı metal gibi yakalıyor. Fildişinde bastırılmış mat baskı; açık zeminde okunması için normal kalınlıkta.
  - Kabartma hissi doku türevinden geliyor. Doku dalın dışında örnekleniyor; ilk denemede dal içinde örneklenince mipmap düzeyi yanlış seçildi ve kutunun kenarında çizgi çıktı.
- *Sayfalar* boş kaldı: yazı, harf, işaret yok. İmza yalnız ön kapakta.

**Tema seçimi (`MainActivity` → `LightBook.intro`).**
- `Skin.light` (Paper, Candy gibi açık görünümler) ise `intro_light.mp4`, değilse `intro.mp4` oynuyor.
- Yeni bir tema ailesi eklemek için: `Cover` listesine bir giriş ekle, `tools/make_intro_film.sh <ad>` ile çek, `LightBook.intro`'da seç.
- Açılış uygulama başında bir kez oynadığı için oynarken tema değişmez; "tema değişiminde yumuşak geçiş" açılışta gerekmiyor.

**Zamanlama:** Değişmedi. Toplam 3,0 sn; film 2,57 sn, son 0,45 sn'yi uygulama soldurur. Kapak 0,4 sn'de açılmaya başlar. İlk yıldızlar kapak yarı açıkken gelir; 1,7 sn'de neredeyse hepsi görünür; ~2,4 sn'den sonra ışığın içinde kaybolur.

**Ses:** Değişmedi (kapak, sayfa, ışık; varsayılan kapalı, ayarlardan açılır).

**Testler.**
- `LightBookSceneTest.stars_only_while_the_book_opens_and_the_light_rises` (JVM): kapalıyken her karede 0; açılırken az; ışıkla birlikte çoğu; teslimden önce 0; 3 sn sınırı; ödülde yok.
- `LightBookOnPhoneTest.intro_frames` (cihaz): 0,35 sn'de kitabın üstündeki sol bölgede hiç yıldız yok; 1,9 sn'de var.
- `LightBookOnPhoneTest.films_play_here` artık üç filmi de (`intro`, `intro_light`, `reward`) gerçekten oynatıyor.

**Ölçümler (önce v1.4.1 → sonra v1.5).**

Filmler:
- Koyu açılış: 330 → 289 KB; bit hızı 1,03 → 0,90 Mbit/s.
- Açık açılış: 302 KB (0,94 Mbit/s).
- Ödül: 222 → 170 KB; bit hızı 1,04 → 0,79 Mbit/s.
- Tek iş parçacıklı çözme süresi, beş denemenin en iyisi: 0,370 s (eski) → 0,371 s (yeni koyu), 0,356 s (açık). Yani çözme yükü aynı.

Emülatörde release, 4 soğuk açılış:
| | v1.4.1 | v1.5 |
|---|---|---|
| Açılış süresi | 3334–4764 ms | 3028–4028 ms |
| Film başlangıcı (açılıştan sonra) | 1865–2390 ms | 1922–2569 ms |
| PSS bellek | 54,8–60,1 MB | 57,9–65,0 MB |

- Bu emülatör (yazılımsal GPU, 2 çekirdek) her kareyi "janky" sayıyor. Kare süresi ve FPS anlamlı değil; değerler gürültü aralığında.
- Telefonda ölçülmedi.

Boyut: APK 50,884 → 51,093 MB (+209 KB), AAB 41,327 → 41,532 MB (+205 KB). Neredeyse tamamı ikinci açılış filmi; diğer iki film küçüldü.

**Emülatörde görülemeyen:** Emülatörün yazılımsal çözücüsü filmi ancak birkaç kare gösterebiliyor. Açık tema filmi bu yüzden dosyanın kendisinden (kare kare) ve oynatma testiyle doğrulandı; ekranda akarken görülmedi.


## 42. Kullanıcı geri bildirimi: biçimine göre paylaşma, ayarlarda bölümler ve arama, rahatsız etmeyen yakınlaştırma göstergesi, fotoğraf albümleri (versionCode 68, sürüm 1.6)

**Kural:** Hiçbir özellik silinmedi. Taşınan her ayar aynı kimlikle (aynı `id`, aynı saklanan anahtar) yeni yerinde çalışıyor; saklanan değerler değişmedi, göç gerekmedi.

**1. Paylaşma "yalnız CBZ" (kök neden, kodda doğrulandı).**
- Okuyucunun hızlı ayarlarındaki *Paylaş* (`qs.js`) PDF olmayan her kitabı `<ad>.cbz` adıyla ve `application/vnd.comicbook+zip` türüyle gönderiyordu. Word/Excel/PowerPoint dosyaları baytları değişmeden ama yanlış uzantıyla gidiyor, alan uygulama açamıyordu. Kitaplık menüsündeki paylaşma doğruydu; iki yol farklı kod kullanıyordu.
- Paylaşılan dosya adlarında Latin dışı harfler `_` oluyordu (`FileIo.safeName` yalnız ASCII kabul ediyordu): "Fiziğe Giriş.pdf" → "Fizi_e Giri_.pdf".
- Düzeltme: tek bir modül, `web/js/share.js`. Kitap her zaman **kendi biçiminde** gider (pdf, cbz, docx, xlsx, pptx; ad ve MIME doğru). Dönüştürülmüş kopya yalnız asıl dosyanın **yanında** sunulur:
  - Office: "Asıl dosya (.docx)" + "PDF olarak" (Pagae'nin dizdiği sayfalar; yalnız telefon dizebiliyorsa).
  - PDF (açık kitapta işaret varsa): "Vurgularım ve notlarımla" → mevcut *PDF dışa aktar* aracına götürür.
  - Albüm: "Fotoğrafları paylaş" (asıl baytlar, albüm sırasıyla, `ACTION_SEND_MULTIPLE`) + "PDF olarak paylaş".
  - Tek seçenek varsa sayfa açılmaz, doğrudan paylaşılır (PDF, CBZ).
- Kitaplık menüsü artık biçimi söylüyor ("Kendi biçiminde: Word").
- `FileIo.safeName` her alfabedeki harfi koruyor; yol ve denetim karakterleri yine çıkıyor.
- Yeni köprü `filesEnd(ids, mime)`: birden çok dosya, `ClipData` ile her biri için okuma izni.
- CBZ artık başka uygulamadan *Paylaş* ile de alınabiliyor.

**2. Ayarlar karmaşık.**
- Önce: 12 başlıklı, ~40 denetimli tek uzun sayfa. Erişilebilirlik, tanıtım turu ve varsayılan PDF uygulaması Ayarlar'da değil, yalnız bir kitap açıkken ulaşılan okuma seçeneklerindeydi (kodları Ayarlar'ı kapatıyordu: yanlış yere düşmüşlerdi).
- Sonra (`index.html`, `web/js/setnav.js`):
  - Arama kutusu: ayarın adında, açıklamasında ve seçeneklerinde arar; uygulamanın dilinde çalışır (Türkçe "kontrast" → Yüksek kontrast). Bulunan bölüm açılır; arama silinince bölümler eski hâline döner.
  - Altı bölüm, dokununca açılır (`<details>`, klavye ve ekran okuyucu yerleşik): **Temel** (açık gelir: dil, tam ekran, tema, renkler), **Okuma ve PDF dosyaları**, **3D kitap ve ses**, **Efai**, **Erişilebilirlik ve yardım**, **Kitaplık ve yedek**. Destek ve Hakkında her zaman görünür.
  - Okuma seçeneklerindeki eski yerde bir bağlantı kaldı: "Erişilebilirlik ve yardım" → Ayarlar'ı o bölümde açar.
  - Bağlamsal hızlı ayarlar (okuyucu içi, 1.2'den beri) aynen duruyor.

**3. Yakınlaştırma yüzdesi yazının üstünde kalıyor.**
- Kök neden: `zoom-chip` yakınlaştırma %100 değilken **sürekli** görünüyordu, sayfanın alt ortasında, metnin üstünde.
- Sonra: yalnız yakınlaştırma değişirken üst kenarda (başlık çubuğunun altında) çıkar, son değişiklikten 1,2 sn sonra solar (opaklık 0, dokunmayı da bırakır). Okuyucu çubukları açılınca "%100'e dön" düğmesi olarak çubuklarla birlikte görünür, çubuklarla gizlenir. Hareketi azalt açıksa geçiş animasyonsuz. Ekran okuyucu etiketi: "Yakınlaştırma %180. %100'e dönmek için dokun."

**4. Fotoğraf albümleri, kitap olarak (`web/js/album.js`).**
- Yeni kitap türü `album`: PDF ya da CBZ'ye çevrilmiyor. Tek dosyada saklanıyor: **sıkıştırmasız ZIP**, içinde fotoğraflar bayt bayt aynı + `pagae-album.json` (başlık, sıra, kapak, açıklamalar, boyutlar).
- ZIP JSZip'siz yazılıp okunuyor; hiçbir şey belleğe bütün olarak alınmıyor: yazarken asıl fotoğraf Blob'ları başlıkların yanına konuyor (CRC 4 MB dilimlerle), okurken her fotoğraf saklı Blob'un bir dilimi. Bir sayfa yalnız kendi fotoğrafını, çizildiği boyuta yakın çözüyor (`createImageBitmap` `resize*`); EXIF yönü çözücüden.
- Sayfa: sıcak kâğıt, ince beyaz baskı kenarlı fotoğraf ve yumuşak gölge, altında italik açıklama (3:4 sayfa). 3D kitap, sayfa çevirme, yakınlaştırma, ses, ilerleme mevcut okuyucudan.
- 3D kapak: albümün kapak fotoğrafı deri kapağa altın çerçeveyle yerleşiyor, başlık altında, "Fotoğraf albümü" yazısı. Fotoğrafın altında deri dokusu yok.
- Oluşturma: *Ekle* düğmesi artık seçenek sunuyor (Kitap/belge · Fotoğraf albümü · Belge tara). Galeriden çoklu seçim (izin istemez; sistem seçicisi), ad, kapak (★), sıra (◀ ▶), açıklama, çıkar, tarihe göre sırala.
- Galeriden *Paylaş* → Pagae: seçilen fotoğraflarla yeni albüm açılıyor (`SEND`/`SEND_MULTIPLE image/*`, en çok 300). *Dosya ekle* ile seçilen tek fotoğraf da albüm başlatıyor.
- Kitaplık: "ALBÜM · 24 fotoğraf", "Fotoğraf albümleri" filtresi, "Albümü düzenle". Düzenleme aynı kitabı değiştiriyor (kimlik, ilerleme korunur); yeni dosya önce yedek bir anahtara yazılıyor, eski dosya ancak yenisi kendi başına okunabilir olunca bırakılıyor; hata olursa albüm eski hâlinde kalıyor.
- Gizlilik: fotoğraflar yalnız telefonda; Efai'ye gitmiyor; albümden çıkarmak galeriye dokunmuyor. Yeni izin yok.
- Desteklenmeyen: HEIC (WebView çözemiyor) atlanıp sayısı söyleniyor. Albümler 3D kitapta açılıyor (PDF görüntüleyici PDF içindir).

**Çeviri.** 72 yeni metin 12 dilde (`web/js/i18n/*.js`), yerel `share_make_album` dahil. Arapçada bölüm oku sağdan sola.

**Denetimde bulunan ciddi sorun: v1.4–v1.5 paketleri eski web arayüzünü taşıyordu.** `web/` klasörü uygulamaya (`android/app/src/main/assets`) elle kopyalanıyordu; 24 Kasım'dan sonra kopyalanmadı. v1.5 APK'sının içinde `L.VERSION = '1.3'`, Buy Me a Coffee bağlantısı vardı; Play bahşiş ekranı ve `CLOSED_FIT` yoktu. Yerel değişiklikler (açılış filmi vb.) paketlerdeydi. Artık `app/build.gradle`'daki `syncWebAssets` (Gradle `Sync`) her derlemeden önce `web/`'i kopyalıyor; bu sürüm v1.4–1.6'nın tüm web değişikliklerini taşıyor.

**Ayrıntı ve öneriler:** Proje belgesi `V16_UX_DENETIMI.md` (yolculuklar, sezgisel puanlar, uygulanmayan öneriler).

**Testler.**
- Tarayıcı `16_v16.js` (5 yeni): biçimine göre paylaşma (okuyucudan DOCX → `.docx`; kitaplıktan CBZ → `.cbz`, Türkçe ad korunur; PDF aynı SHA-256); yakınlaştırma göstergesi (yakınlaştırırken üstte, 1,7 sn sonra opaklık 0 ve dokunulamaz, çubuklarla geri gelir, %100'e döndürür); Ayarlar (35 ayar kimliği yerinde, 6 bölüm, Türkçe arama, bulunamadı notu, arama silinince eski hâl, taşınan ayar çalışıyor, okuma seçeneklerinden bağlantı); albüm (oluşturma, sıralama, kapak, açıklama, 3D kitapta açılma, kâğıt + fotoğraf pikselleri, JSZip ile CRC denetimi, fotoğrafların asıl SHA-256'ları ve sırası, PDF 3 sayfa, yerinde düzenleme, geçici kayıt kalmıyor, kitaplık etiketi ve filtre); *Ekle* seçenekleri ve fotoğrafla albüm başlatma.
- Tüm tarayıcı paketi: **68 geçti, 0 kaldı** (öncesi 63/63).
- JVM: **117 test, 0 hata** (2 atlanan, öncekiyle aynı).
- Cihaz (Android 7 emülatörü): **52/52 geçti**, ölümcül sinyal 0. Yeni `ShellTest.gallery_photos_are_accepted_and_copied_apart` (galeriden SEND/SEND_MULTIPLE ve CBZ Pagae'ye ulaşıyor; aynı anda 5 kopya 5 ayrı dosya) ve `fileIo_rules`'a Türkçe dosya adı denetimi.
- Release: lint 0 hata (107 uyarı, önceki gibi). Emülatörde release açıldı, çökme yok, `versionCode=68`, `1.6`.
- APK ve AAB'de `gsk_` anahtarı yok.

**Ölçüm (gerçek dosyalardan; Play'in indirme boyutu değil).** APK 51.092.871 → 51.139.016 bayt (+46 KB), AAB 41.532.065 → 41.583.257 bayt (+51 KB). Artış yeni web dosyaları (album.js 25,6 KB, share.js 6,0 KB, setnav.js 3,5 KB ham), çeviriler ve v1.4–1.5'in pakete girmemiş web değişiklikleri. Yeni bağımlılık yok.

**Performans.** Yakınlaştırma göstergesi yalnız CSS opaklığı (yerleşim değişmiyor). Albüm sayfası yalnız kendi fotoğrafını, çizildiği boyutta çözüyor; hiçbir fotoğraf belleğe tam boyut alınmıyor (oluştururken ölçü için bir kez çözülüp önizleme yapılıyor). Albüm dosyası yazılırken fotoğraflar kopyalanmıyor, Blob olarak birleşiyor. Telefonda kare süresi ve bellek ölçülmedi.

**Denenmeyen.** Gerçek telefonda: galeriden paylaşma, çoklu dosya paylaşımı (`ACTION_SEND_MULTIPLE` alıcı uygulamalarla), albümün 3D kitabı, Office "PDF olarak" paylaşımı. Android 7 emülatörünün WebView'i web uygulamasını çalıştıramıyor; web tarafı tarayıcı testleriyle doğrulandı.

## 43. Tarayıcıda kenar orta noktaları serbest: kıvrık sayfayı izleyen eğri kenarlar (versionCode 69, sürüm 1.6.1)

**Sorun (kullanıcı, telefonda):** Fotoğraftan taramada kenarın orta noktası kendi başına taşınamıyordu. Sürüklenince bütün kenar kayıyordu, iki uçtaki köşelere bağlıydı. Elde tutulan, kıvrılmış bir kâğıdın eğri kenarı izlenemiyordu.

**Çözüm.**
- Her kenarın orta noktası artık serbest. Çekince o kenar bir eğri olur (orta noktadan geçen ikinci derece Bézier), köşeler yerinde kalır. Saklanan değer `ScanPage.bend`: her kenar için orta noktanın düz çizgiden ne kadar çekildiği (fotoğrafın oranı cinsinden). Sıfır, düz kenar demek.
- Eski davranış kaybolmadı: noktalardan uzakta **çizginin kendisi** sürüklenirse bütün kenar kayar.
- Yeni düğme "Kenarları düzelt" (yalnız bir kenar eğriyken görünür). "Sayfa bul" ve "Tam fotoğraf" eğrileri sıfırlar.
- Çerçevenin altında kısa bir ipucu, ekran okuyucu metni güncellendi; 13 dil.

**Düzleştirme (`ScanCore.warp`).**
- Perspektif eşlemesinin üstüne her kenarın düzeltmesi ekleniyor: `4 s (1 − s) · bend`, iç kısımda dört kenarın düzeltmesi Coons yamasıyla harmanlanıyor (köşelerde sıfır).
- `s`, perspektif eşlemesinin o kenarda bulduğu noktanın kenar boyunca oranı. Bu sayede kesimin sınırı ekranda çizilen eğrinin tam üstünden geçiyor.
- Kenar uzunlukları eğri boyunca ölçülüyor, sayfanın oranı korunuyor.
- Eğri yoksa eski kod yolu bayt bayt aynı: web tarayıcısıyla piksel eşitliği testleri değişmeden geçiyor.
- `ScanCore.sane(q, bend)`: orta noktalar fotoğrafın dışına çıkamaz ve çerçeve kendini kesemez; geçersiz sürükleme bırakılınca geri alınıyor.

**Testler.**
- JVM `curved_edges_follow_a_bent_page`: ortası 40 px sarkan bir sayfada düz kesim üst kenardaki koyu zemini alıyor, eğri kesim almıyor. Eğri yokken çıktı eskisiyle aynı piksel. Geçersiz çerçeveler reddediliyor. Eğri kenar daha uzun ölçülüyor.
- Emülatörde elle sınandı (adb ile sürükleme): orta nokta tek başına hareket ediyor, köşeler yerinde kalıyor; çizgiyi sürüklemek bütün kenarı taşıyor; önizleme eğriye göre düzleştiriyor.

**Sınır.** Web tarayıcısında (`web/js/scan.js`, yalnız tarayıcıda kullanılıyor) bu değişiklik yok; telefondaki tarayıcı yerel.

## 4.5.0: açılış filmi kendi yüzeyinde

- `OpeningFilm.kt` eski `TextureView` oynatıcının yerini aldı. Film bir `SurfaceView` üzerinde ve kendi iş parçacığında oynuyor; ana iş parçacığı web görünümünü kurarken film etkilenmiyor.
- `intro.mp4` ve `intro_light.mp4` kaldırıldı. Yerlerine `opening.mp4` (896×1936, 60 fps), `opening_wide.mp4` (1280×752, 60 fps) ve `opening_small.mp4` (540×1168, 30 fps) geldi. Küçük film, donanım çözücüsü yetmeyen ya da belleği az telefonlarda seçiliyor.
- Film `web` tarafındaki sahneden çekiliyor: `tools/efai_universe/opening.sh`. Eski `make_intro_film.sh` yalnızca ödül filmini üretiyor.
- `LumenNative.openingShows()` filmin hâlâ önde olup olmadığını söylüyor, film bırakınca `Lumen.onOpened()` çağrılıyor; Ana sayfadaki kitaplar o anda karanlıktan çıkıyor.
- JVM testi: `OpeningFilmTest` (film seçimi ve ekrana oturması). Cihaz testi: `LightBookOnPhoneTest.films_play_here` dört filmi de oynatır.
