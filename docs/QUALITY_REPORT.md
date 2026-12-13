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
