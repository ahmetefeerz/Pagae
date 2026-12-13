# Pagae 2.3.0 — Kalite raporu (2026-12-13, bu makine)

## Başlangıç ölçümü (değişiklikten önce, 2.2.0 kaynağı)
- `node tests/run.js` → **110 passed, 2 failed** (413,1 s).
  1. `"Close the book" in reading settings, cover switch, Ultra quality`: waitForFunction zaman aşımı (20 s).
  2. `page colours with blend modes match the pixel loop`: night, max 17 / mean 0,29.
- Bu iki hata kaynakta değişiklik yokken de oluştu. Önceki makinede sonuç 112/0'dı. İkisi de ortama bağlı görünüyor (headless GPU, Chromium sürümü).

## 2.3.0 sonrası
- Yeni süit `tests/suites/26_notebook3.js` → **3 passed, 0 failed**. Kapsadığı akışlar:
  - bilgi kutusu: ekleme, simge değiştirme, geri alma, kayıt, 3D kitap düzeni, Markdown gidiş-dönüş, TXT;
  - sayfa geçmişi: 10 dakika kuralı, sürüm sayısı, çökme günlüğünde geçmiş olmaması, sayfa menüsünden geri yükleme, geri alma, eski not defteri;
  - HTML dışa aktarma: tek parça dosya, temizlenmiş içerik, gömülü resim.
- Tam koşu `node tests/run.js` → **113 passed, 2 failed** (432,4 s).
  - "Close the book … Ultra" bu koşuda geçti.
  - `page colours … pixel loop` başlangıçtaki hatayla birebir aynı (max 17 / mean 0,29). Bu değişiklikten kaynaklanmıyor.
  - Yeni hata: "every new line is translated in all 12 languages". Sebebi, 2.3 çevirilerinin dil dosyalarına ayrı bir `Object.assign` satırı olarak eklenmesiydi; test bu dosyaları tek JSON olarak okuyor. Çeviriler ana sözlüğe taşındı ve test tekrar çalıştırıldı: **1 passed**.
- Sürüm 2.3.0'a yükseltildi. "About shows the real version (2.3.0)" testi güncellendi ve tekrar çalıştırıldı: **1 passed**.

## Android (bu makine)
- JDK: `C:\Users\AhmetEfe\.jdks\openjdk-27`. IntelliJ JBR'de `jlink` olmadığı için derleme orada `JdkImageTransform` adımında duruyordu.
- İlk `./gradlew test lintRelease` → 153 testten **5'i başarısız** (`OfficeEditTest`). Sebep: `OfficeEdit.save` geçici dosyayı `File.renameTo` ile hedefe taşıyor. Android'de (Linux) bu, var olan dosyanın üzerine yazar; Windows'ta yazamaz, testler de hedef dosyayı önceden oluşturuyor. Düzeltme: rename başarısız olursa üzerine kopyalanıyor. Android'deki yol değişmedi.
- Tekrar `./gradlew test lintRelease` → **EXIT 0**: 153 test, 0 başarısız, 2 atlandı; release lint geçti.
- `./gradlew bundleRelease assembleRelease` → **EXIT 0**. Gerçek upload anahtarı bu makinede olmadığı için paketler bu makinede üretilmiş **yerel test anahtarıyla** imzalandı (CN=Pagae local test build). Bu paketler Play'e yüklenemez ve Play'den kurulu sürümün üzerine güncelleme olarak kurulamaz.
- aapt2: `com.ahmetefe.pagae`, versionCode **82**, versionName **2.3.0**, compileSdk 36.
- İmza SHA-256 (APK ve AAB): `9e4576057d71ba92ae33ea8af4babe6d377af6ed5c5a7889f9672e89ddcfc543`.
- APK 49.568.788 B, AAB 41.937.280 B. 2.2.0'a göre sırasıyla −166.968 B ve −416.628 B küçük. Bu fark büyük olasılıkla farklı araç zincirinden (JDK 27, bu makinedeki AGP/R8 önbelleği) geliyor; bir optimizasyon iddiası değildir.
- APK içeriği: `nbedit.js` (sayfa geçmişi), `nbcore.js` (`toHtml`), `native.js` 2.3.0. Gerçek `gsk_` anahtarı yok.
- Emülatör (AVD efai36, Android 16, x86_64), release APK:
  - Kurulum başarılı; soğuk açılış `am start -W` TotalTime 6556 ms (emülatör, cihaz ölçümü değildir).
  - Akış: tur atlandı → Notlar → Hızlı not → `/call` menüsünde "Callout" çıktı → bilgi kutusu eklendi, metin yazıldı → simgeye dokununca 💡'dan ⚠️'ya geçti, renk değişti → 3D kitap görünümünde kutu ve simge çizildi.
  - Pagae'ye ait çökme ya da ANR kaydı yok. Sistemin Digital Wellbeing uygulaması bir kez "yanıt vermiyor" uyarısı verdi; bu emülatöre ait.
- Fiziksel cihazda test **yapılmadı**.

# Pagae 2.2.0 — Kalite raporu

## Testler (gerçekten çalıştırıldı)
- `node tests/run.js` (Playwright, Chromium, 360×640) → **112 passed, 0 failed** (369,6 s).
  - Yeni süitler: `24_studio.js` (6) ve `25_notebook2.js` (6).
  - Güncellenen 2 eski test: About sürümü artık 2.2.0; Ekle menüsünde artık "quick" seçeneği var.
- `./gradlew --offline -q test lintRelease bundleRelease assembleRelease` → **EXIT 0**. Kotlin birim testleri ve release lint geçti; fatal lint hatası yok. Lint raporu 134 uyarı ya da bilgi kaydı içeriyor.
- i18n: `ext.py` eksik anahtar sayısı **0**. 221 yeni anahtar 12 dilde eklendi.

## Tam koşuda bulunan regresyonlar (düzeltildi)
1. `studio.js prepare()`: bir yorum, alttaki `let a = ASPECT` satırını yutmuştu. Ortaya çıkan ReferenceError yakalandığı için otomatik kapak sessizce kapanıyordu. Satır düzeltildi; Studio testleri 6/6 geçiyor.
2. `16_v16` Ekle seçenekleri testi yeni "Hızlı not" seçeneğine göre güncellendi.

## Yapı çıktıları
| | 2.1.0 | 2.2.0 | Fark |
|---|---|---|---|
| APK | 49.647.298 B | 49.735.756 B | +88.458 B (~+86 KB) |
| AAB | 42.265.246 B | 42.353.908 B | +88.662 B (~+87 KB) |

- aapt2: `com.ahmetefe.pagae`, versionCode **81**, versionName **2.2.0**, compileSdk 36.
- İmza: APK (apksigner) ve AAB (keytool) sertifikası SHA-256 `73e9f30778bacef7513ad54a47cc70733366fe3b113b491aa1a05a6ef952129c`. Önceki sürümlerle aynı yükleme anahtarı kullanıldı.
- Gizli bilgi taraması: APK ve AAB'de `gsk_` = 0. Kaynak ZIP'te gerçek anahtar yok; geçen 8 eşleşmenin hepsi tek başına "gsk_" önekidir. Bunlar anahtarın sızmadığını doğrulayan testlerde (`10_native.js`, `EfaiSessionTest.kt`), kurulum rehberlerinde ve bu raporda geçer; arkasında anahtar karakteri yoktur. 2.1.0 ZIP'inde de aynı 7 eşleşme vardı.
- İndirme ve kurulum boyutu Play Console verisi olmadan **tahmin edilmedi**.

## Gizlilik ve güvenlik
- Kapak üretimi tamamen telefonda yapılır; ağ kullanılmaz.
- Efai kapak tasarımı yalnızca başlığı, yazarı, türü ve talimatı gönderir.
- Efai not asistanı yalnızca kullanıcı isteyince, bir kez onay alındıktan sonra, en fazla 6000 karakter gönderir; önce önizleme gösterir.
- APK'da API anahtarı yok; Groq anahtarı yalnızca Vercel ortam değişkeninde.

## Test edilmeyenler (dürüstçe)
- **Gerçek cihaz testi yapılmadı.** Bütün testler masaüstü Chromium'da, mobil görünüm boyutunda koştu. WebView, kamera, SAF klasör seçici ve İndirilenler'e kaydetme gerçek telefonda doğrulanmadı.
- Performans ölçümleri (kapak üretim süresi, kare süresi, bellek) cihazda yapılmadı.
- Ekran okuyucuyla erişilebilirlik testi yapılmadı. Yalnızca aria etiketleri ve kontrast kontrolü kodda var.
