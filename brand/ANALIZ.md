# Pagae logo analizi

Bu belge mevcut logoyu, nerelerde kullanıldığını ve araştırma notlarını toplar. Uygulama kodunda hiçbir şey değiştirilmedi.

## 1. Mevcut logo

**Sembol.** Lacivert zemin üzerinde gerçekçi bir açık kitap; sağ sayfası yukarı kalkıyor, sol üstte dört köşeli altın bir yıldız var. Kaynak yalnızca raster: `docs/brand/icon_2048_fullbleed.png` en büyük sürüm. Depoda vektör özgün dosya bulunamadı.

**Şekil dili.** Yumuşak yaylar, kâğıt dokusu, gölge ve çok katmanlı sayfa kenarı. Simge değil, küçük bir illüstrasyon.

**Palet.** Zemin `#151935` ile `#1A1F3D` arası (piksel ölçümü). Kitap krem, yıldız altın tonlarında. Uygulamanın kendi renkleri ayrı: zemin `#0B0C10`, vurgu `#7482F5` (`web/css/app.css:1`). Kapak folyosu altın.

**Tipografi.** Sabit bir kelime logosu yok. Uygulama sistem yazı tipini, kitap kapağı kalın serif büyük harf "PAGAE" yazısını, tanıtım görselleri ise bambaşka bir serif ve sans çiftini kullanıyor.

**Verdiği his.** Sıcak, gece okuması, biraz masalsı. Güven veriyor ama bir teknoloji markasından çok hazır bir kitap uygulaması görseli gibi duruyor.

### Korunmaya değer olanlar

- Lacivert, krem ve altın üçlüsü. Kırmızı, turuncu ve mavi ağırlıklı kategoride ayrışıyor.
- Kalkan sağ sayfa: uygulamanın gerçek özelliği olan 3B sayfa çevirmeyi anlatıyor.
- Yıldız/ışık: Efai'ye ve gece okumasına bağ kuruyor.

### Zayıf yanlar

- **24 pikselde** yıldız birkaç soluk piksele iniyor, sayfa kalınlıkları tek bir bej lekeye dönüyor. **32 pikselde** kitap okunuyor, kalkan sayfanın alt gölgesi çamurlaşıyor. **48 pikselde** kitap net, yıldız hâlâ küçük. (`tests/overview.png`, ilk satır.)
- Açık kitap, kategorinin en yaygın işareti. App Store taramasında krem kitabı ve kalkan sayfasıyla neredeyse aynı fikri kullanan bir "EPUB Reader" uygulaması görüldü.
- **Uyarlanabilir simge yanlış kurulmuş:** `ic_launcher_fg.png` tamamen saydam (alfa her yerde 0), bütün çizim arka plan katmanında. Bu yüzden katmanlar ayrı hareket edemez; zeminde yuvarlak kare bir hayalet çerçeve de görünüyor.
- Monokrom katman (`ic_launcher_mono.png`) kitabın gri tonlu kalıntılarını taşıyor. Temalı simgede bu gölgeler kirli duruyor.
- Bildirim simgesi (`ic_stat_read.xml`) ayrı bir kitap + ses dalgası çizimi; logoyla ortak dili yok.
- Yatay kilit, açık zemin sürümü ve vektör dosya yok.

## 2. Logonun kullanıldığı yerler (birleştirme listesi)

Satır numaraları 24.12.2026 tarihli çalışma kopyasına aittir. Başka bir çalışma aynı dosyaları düzenlediği için birleştirmeden önce yeniden aranmalı.

### Android

| Yer | Ne |
|---|---|
| `android/app/src/main/AndroidManifest.xml:22` | `android:icon="@mipmap/ic_launcher"`. `roundIcon` tanımlı değil. |
| `android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml:3-5` | Arka plan, ön plan ve monokrom katmanlar |
| `res/drawable-nodpi/ic_launcher_bg.png`, `ic_launcher_fg.png`, `ic_launcher_mono.png` | 432 × 432 katman görselleri |
| `res/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher.png` | Android 7 için eski tip simgeler, 48 / 72 / 96 / 144 / 192 px |
| `res/drawable-nodpi/tour_logo.png` ve `.../lumen/ui/TourActivity.kt:113` | Karşılama turu, 120 dp |
| `res/drawable/ic_stat_read.xml` ve `.../lumen/reading/ReadAloudService.kt:160` | Bildirim simgesi (logo değil, işlev çizimi) |
| `.../lumen/book/CoverArt.kt:80, 102, 108, 115` | `img/logo-mono.png` kitap kapağına altın folyo olarak basılıyor |
| `.../lumen/book/CoverArt.kt:109, 118` | Kapaktaki "PAGAE" ve sürüm yazısı |
| `.../lumen/lightbook/LightBookRenderer.kt:19-31, 70` | Açılış kitabının kapağındaki "PAGAE" yazısı ve renkleri |
| `res/raw/intro.mp4`, `intro_light.mp4` ve `.../lightbook/LightBook.kt:69` | Açılış filmi. Yazı değişirse film `tools/make_intro_film.sh` ile yeniden çekilmeli |
| `.../lumen/insight/ConceptPaint.kt:36` | Dışa aktarılan kavram görselindeki "PAGAE" |
| `res/values/styles.xml:5` | Pencere zemini `#0B0C10`. Özel açılış ekranı öznitelikleri yok; Android 12+ sistemi launcher simgesini kullanır |

### Web

| Yer | Ne |
|---|---|
| `web/icon.png` | 256 × 256 yuvarlatılmış simge |
| `web/index.html:875` | `icon.png`, 56 px |
| `web/js/onboard.js:21` ve `web/css/app.css:565` | Karşılama ekranı, `.tr-logo` 96 px |
| `web/css/app.css:11-12, 433, 435` | `.brand` / `.logo`. Sınıfları kullanan işaretleme bulunamadı, büyük olasılıkla eski kural |
| `web/img/logo-mono.png` (254 × 160) ve `web/js/bookcover.js:81-82, 150, 178, 188` | WebGL kitap kapağı folyosu |
| `web/js/bookcover.js:118-144` | Logo oranına göre kapak yerleşimi. Yeni sembol kareye yakınsa bu düzen denetlenmeli |
| `web/js/bookcover.js:179` | Kapaktaki "PAGAE" yazısı |
| `web/css/app.css:26` | `.empty-book`, boş raftaki CSS kitap çizimi |
| `tests/suites/15_credits.js:127-139` | Kapakta logo yerleşimini sınayan test |

Web uygulamasında favicon veya manifest simgesi tanımı bulunamadı. `web/index.html:22` içindeki `#efai-mark` ve onu kullanan yerler Efai'ye aittir; bu işin kapsamında değiştirilmemeli.

### Belgeler ve dış kullanım

- `README.md:3`, `docs/brand/icon_512.png`; ayrıca `docs/brand/icon_1024_rounded.png` ve `icon_2048_fullbleed.png`.
- Play Console'daki mağaza simgesi ve öne çıkan görsel (bu çalışmada açılmadı).
- `efeerzurum-site` (yalnızca okundu, değiştirilemez): `src/content.ts:131, 227` → `/img/pagae-icon.png`. Site eski simgeyi göstermeye devam eder; karar sahibindir.

## 3. Araştırma notları

**Android uyarlanabilir simge** ([kaynak](https://developer.android.com/develop/ui/views/launch/icon_design_adaptive)). Katmanlar 108 × 108 dp. Logo en az 48, en çok 66 dp; her kenarda 18 dp maske ve hareket payı. Ön plan ve arka plan ayrı katman, vektör tercih edilir, gölge ve maske eklenmez. Android 16 QPR 2'den sonra monokrom katman vermeyen uygulamaların simgesini sistem kendisi temalar; kendi katmanımızı vermek sonucu bizim elimizde tutar.

**Google Play simgesi** ([kaynak](https://developer.android.com/distribute/google-play/resources/icon-design-specifications)). 512 × 512 px, 32 bit PNG, sRGB, en çok 1024 KB, tam kare. Köşeyi (%30 yarıçap) ve gölgeyi Play ekler; dosyada bulunmamalı.

**Açılış ekranı** ([kaynak](https://developer.android.com/develop/ui/views/launch/splash-screen)). Arka plansız simge 288 dp ve 192 dp çaplı daireye sığmalı; arka planlı simge 240 dp ve 160 dp daire. Simge vektör olmalı.

**Küçük boy** ([kaynak](https://dev.to/alphashark/what-makes-a-logo-work-at-16x16-pixels-c4i)). Arama özetine dayanan ortak öneri: önce en küçük boy için tasarla, ince çizgi ve gölgeyi at, bir iki yüksek kontrastlı renkle yetin.

**Goodreads örneği** ([kaynak](https://www.creativebloq.com/design/branding/goodreads-finally-has-a-new-logo-and-it-actually-looks-good)). 2025 yenilemesinde simge tek harfe (g) dayanıyor; tek harf yolu kategoride güçlü ama kalabalık.

**Kategori taraması.** App Store arama hizmetinden 16 sorguyla gelen 94 uygulama simgesine bakıldı (ABD mağazası, 24.12.2026; Google Play ayrıca taranmadı). Görülenler:

- Açık kitap en yaygın işaret: Apple Books, ReadEra, Moon+ Reader, Yomu ve çok sayıda genel EPUB okuyucu.
- Tek harf ikinci yol: Goodreads g, KyBook k, Wattpad W, Chirp c, Everand &.
- Kırmızı, turuncu ve mavi baskın. Lacivert, krem ve altın birlikteliği seyrek.
- Yapay zekâ ürünlerinde dört köşeli parıltı neredeyse standart; yıldızın olduğu gibi kullanılması bizi o gruba iter.

**İsim.** Web aramasında aynı yazılışla kayıtlı bir "Pagae" markası çıkmadı; yakın yazılışlar var (PAGEE, ABD başvurusu 99184844, sınıf 42; [kaynak](https://gleanmark.com/trademark/uspto-99184844)). Bu bir tescil araştırması değildir. Uluslararası kullanımdan önce logo ve isim için marka vekili araştırması gerekir.

Konseptlerdeki benzerlik riskleri bu taramaya ve genel marka bilgisine dayanır; görsel marka veri tabanlarında arama yapılmadı.
