# Pagae 3.1.0 — Kalite raporu (2026-12-27, bu makine)

3.0.0 yayımlanmadı; 3.1.0 onun yerini alır. Bulgular ve durumları: [docs/audit-3.1](audit-3.1/README.md).

## Testler
- Web, tam koşu (`node tests/run.js --jobs 3`, PHP 8.4): **229 passed, 0 failed** (327 s). Önceki koşularda ara sıra kalan `page hold` testi yük değil gerçek hataydı (R-3); düzeltildi.
- `./gradlew test lintRelease bundleRelease assembleRelease`: başarılı. 158 birim testi, 0 başarısız, 2 atlandı. Lint: 0 hata, 138 uyarı.
- Hesap sunucusu testleri: 14 passed, 0 failed (PHP 8.4). Düzeltilmiş sunucu dosyaları **canlıya henüz yüklenmedi**.
- Bağımsız yeniden test (öykünücü): 10 ses senaryosu, sayfa tutma, güncelleme ve kullanıcı bulguları; [ayrıntı](audit-3.1/6-yeniden-test.md).

## Paket
- versionCode **87**, versionName **3.1.0**, targetSdk 36; izinler 3.0.0 ile aynı. İmza SHA-256 `73e9f307…952129c`: yayındaki 2.5.0 ile aynı.
- APK 55.525.830 B (3.0.0: 55.119.428 B, +0,41 MB); AAB 47.906.008 B (3.0.0: 47.487.700 B, +0,42 MB).
- Pakette `gsk_` anahtarı, sahibin kişisel adresi, imza dosyası ve Google test reklam kimliği yok.
- 3.0.0'ın üzerine kuruldu; kitaplar, okuma yeri ve işaretler korundu.

## Öykünücü ölçümleri (efai36, Android 16, 60 Hz, 4 çekirdek; yeni başlatılmış) — telefon sonucu değildir
Aynı adımlar, aynı oturum, imzalı sürüm paketleri. Ölçümler 86 kodlu pakette yapıldı; 87'de logo ve sayfa tutma düzeltmesi değişti, yeniden ölçülmedi:

| | 3.0.0 | 3.1.0 |
|---|---|---|
| 6 sayfa çevirme, 3 tur: kare p50 | 17 / 17 / 16 ms | 17 / 17 / 17 ms |
| p95 | 18 / 19 / 18 ms | 20 / 18 / 23 ms |
| p99 | 18 / 25 / 18 ms | 24 / 18 / 29 ms |
| geciken kare | %3,2 / 2,2 / 2,1 | %3,2 / 2,4 / 3,2 |
| işlemci, çevirirken (uygulama + sayfa süreci; 100 = 1 çekirdek) | 22,5 + 12 | 24,5 + 12 |
| 18 çevirme sonrası bellek (PSS, uygulama + sayfa süreci), 2 kez | 325 / 347 MB | 314 / 308 MB |
| soğuk açılış | 988 / 469 / 499 ms | 574 / 556 / 475 / 496 / 549 / 487 ms |

Sayfa artık elde canlı çözülüyor; bunun kare süresine etkisi ortancada yok, %95'lik dilimde 0–5 ms.

| Kara delik (3.1.0) | kare hızı | kare p50 / p95 | işlemci |
|---|---|---|---|
| Efai sekmesi, hafif düzey (öykünücünün belleği az) | 20/sn | 16 / 18 ms | 9,3 + 4,3 |
| Kitap sayfası, zayıf cihaz hızı | 15/sn | 17 / 18 ms | 10,0 + 4,6 |
| Kitap sayfası, canlı resim yokken | 0 | – | 1,0 + 0,3 |

Uzun süre açık kalmış öykünücüde aynı 3.0.0 paketi 150 ms kare veriyordu; o tur sayılmadı, öykünücü yeniden başlatıldı.

## Ölçülmeyen ve denenmeyen
- **Gerçek telefon** (bağlı değildi): 90/120 Hz, ısınma, pil, gerçek GPU ve bellek. Zengin kara delik düzeyi yalnız bu bilgisayarda ölçüldü (kare başı 0,19 ms, RTX 4060).
- Yanıt vermeyen sunucu (QA-11) canlı denenmedi, yalnız otomatik testte. XLSX düzenleyip kaydetme ve yerel kitabın sesi elle denenmedi.

---

# Pagae 3.0.0 — Kalite raporu (2026-12-24, bu makine)

## Kapsam
Blender'dan alınan yaprak hareketi (web ve yerel kitap), EPUB ve çizgi roman okuyucusu, Efai sekmesi, pakete gömülü örnek kitap, isteğe bağlı hesap ve topluluk, yeni logo, ekran düzeltmeleri. Ayrıntı: `CHANGELOG.md`, `docs/tr/PAGAE_3_ANALIZ_VE_PLAN.md`, `docs/PAGAE_HUB.md`, `brand/`.

## Web testleri
- Son kodla tam koşu `node tests/run.js --jobs 4` (PHP 8.4 ile, hesap/topluluk testleri dahil) → **194 passed, 1 failed** (176,5 s).
- Önceki koşularda iki test (`PDF conversions`, `Notebook: search`) bilgisayar yük altındayken zaman aşımına uğradı; tek başına ve son tam koşuda geçti.
- Bilinen hata: `page colours … pixel loop`, gece kâğıdı (max 17 / ortalama 0,29). Yayındaki 2.5.0 kodu (ea83f4f) aynı makinede aynı sayılarla kalıyor.
- Testlerin bulduğu ve düzeltilen kusur: küçük ekranda boş rafın "Son silinenler" düğmesi "Geri al" çubuğunun altında kalıyordu.
- Elle karşılaştırmada bulunan gerileme: yeni motor, 2.5.0'da etkisiz kalan kapak parlamasını açınca açık renkli kapaklar soluyordu. Işık dengelendi (web ve yerel kitap), bunu yakalayan bir test eklendi.
- Bilerek değişen beklentiler: Ekle menüsünde örnek kitap; EPUB'ların kendi adıyla görünmesi; sürüm numarası.
- Ana ekranlarda otomatik denetim (360–390 px, Türkçe, koyu görünüm): adsız düğme yok, düz zeminli düğmelerde 4,5:1 altında yazı yok. Ekran okuyucuyla elle deneme yapılmadı.

## Sunucu testleri
- `tests/pagae-hub.test.mjs` (efeerzurum-site): 13 passed, 0 failed (PHP 8.4). Aynı kod daha önce PHP 7.4 ile de 13/13 geçti.
- `tests/proxy.test.js`, `tests/report.test.js`: all passed. `credits.test.js` bu turda çalıştırılmadı (yerel redis gerekir).
- Hesap ve topluluk sunucusu **canlıda değil**; canlı sunucuda, gerçek e-posta gönderimiyle ve MySQL ile denenmedi.

## Android
- `./gradlew test lintRelease bundleRelease assembleRelease` (JDK 27) → **BUILD SUCCESSFUL**. 155 birim testi, 0 başarısız, 2 atlandı. Lint: 0 hata, 137 uyarı.
- versionCode **85**, versionName **3.0.0**, targetSdk 36. İmza SHA-256 `73e9f307…952129c`: 2.5.0 ile aynı Play yükleme anahtarı.
- APK 55.119.428 B (2.5.0: 49.712.119 B, +5,4 MB); AAB 47.487.700 B (2.5.0: 42.079.723 B, +5,4 MB). Artışın 5,3 MB'si örnek kitap.
- Yeni Gradle bağımlılığı eklenmedi. `gsk_` anahtarı ve Google test reklam kimliği pakette yok.
- İmzalı APK emülatörde 2.5.0'ın üzerine kuruldu: kitap ve okuma yeri korundu, çökme yok. 3D kitapta sayfa çevirme, Efai sekmesi ve Ana sayfa bu paketin bir önceki derlemesinde denendi; son derleme açılış ve çökme için denetlendi.

## Emülatör (efai36, Android 16, 60 Hz; test paketi) — telefon sonucu değildir
- Soğuk açılış `am start -W`: 1521 ms (tek ölçüm).
- 3D kitapta 10 sayfa çevirme, kare aralığı ortanca / %99: ultra 16,7 / 33,3 ms; yüksek 16,7 / 33,3 ms; normal 16,7 / 33,3 ms. Ultra'da en uzun kare 66,6 ms.
- `dumpsys gfxinfo` aynı süre için 1670 karenin 286'sını (%17,1) takılmış sayıyor, %90: 40 ms. Emülatörün grafik çeviri katmanı da bu süreye dahil.
- Bellek (TOTAL PSS): 187 MB.
- Oturum saklama: yazılan değer geri okundu, uygulama klasöründe açık metin olarak bulunmadı, silinince gitti. Başka ad kabul edilmedi.
- Dış görsel yükleme ve Efai hizmetine bağlanma çalıştı. Topluluk sunucusu yayında olmadığı için sekme gizli kaldı.

## Telefon (Xiaomi 17T, 120 Hz)
- Yeni yaprak hareketi telefonda **ölçülmedi**: telefon bu aşamada bağlı değildi.
- Eldeki telefon ölçümleri eski kıvrılma hareketine ait. Yalnızca görünmeyen katmanları çizmemenin etkisi, ultra kalitede 10 çevirme: ortalama kare 9,9 → 8,8 ms, geciken kare 72/479 → 25/540, GPU 10,81 → 8,05 ms.

---

# Pagae 2.5.0 — Kalite raporu (2026-12-14, bu makine)

## Kapsam
- Blender'da hazırlanan altı masa teması: web ve yerel 3D kitapta arka plan resmi olarak kullanılıyor.
- Efai bağlam iyileştirmeleri: komşu sayfalar, son soru-cevap, telefonda tutulan hız özeti.
- Ayrıntılar: `experimental/blender-pipeline/README.md`, `docs/EFAI_ANALYSIS.md`, `docs/EFAI_IMPROVEMENTS.md`.

## Testler (gerçekten çalıştırıldı)
- Yeni süit `tests/suites/28_v25.js` → **7 passed**. Kapsadığı akışlar:
  - masa WebP dosyalarının boyutu ve biçimi; eski 8 temanın ve varsayılanın korunması;
  - masa seçilince arka plan dokusunun yüklenmesi ve renk temasına dönünce kalkması;
  - resim gelmezse (404) renk temasına geri düşülmesi;
  - yerel kitaba WebP data URL'in gitmesi;
  - Efai "bu sayfa" isteğine önceki ve sonraki sayfa parçalarının "context only" diye eklenmesi; devam isteğinde son soru-cevap çiftinin gönderilmesi;
  - hız özeti: soru metni saklanmıyor, Temizle çalışıyor, başarısız çağrı sayılıyor;
  - yeni metinlerin 12 dilde bulunması.
- Tam koşu `node tests/run.js` → **126 passed, 1 failed** (373,0 s). Başarısız test `page colours … pixel loop`. 2.3 ve 2.4'teki başlangıç hatasıyla birebir aynı (max 17 / mean 0,29); ortama bağlı, bu sürümün değişikliğinden değil.
- `node tests/proxy.test.js`, `node tests/report.test.js` → all passed.
- `node tests/credits.test.js` **çalıştırılamadı**: yerel `redis-server` gerekiyor ve bu makinede yok (CI de bu testi çalıştırmıyor). Proxy kodu bu sürümde değişmedi.

## Android
- `./gradlew test lintRelease bundleRelease assembleRelease` (JDK 27; build.gradle önce JBR ile derlendi) → **BUILD SUCCESSFUL**. 153 birim testi, 0 başarısız, 2 atlandı.
- Son web düzeltmesinden sonra `bundleRelease assembleRelease` yeniden alındı → BUILD SUCCESSFUL. Düzeltme: WebP veri türü açıkça `image/webp` olarak veriliyor.
- aapt2: versionCode **84**, versionName **2.5.0**, targetSdk 36.
- İmza: CN=Ahmet Efe Erzurum, O=Pagae, C=TR; SHA-256 `73e9f307…952129c`, Play upload anahtarı.
- APK 49.712.119 B, AAB 42.079.723 B. APK, 2.4.0 Play APK'sına (49.604.232 B) göre +107.887 B; bunun 101.788 B'si masa WebP'leri.
- Pakette 6 masa WebP'si, `VERSION = '2.5.0'` ve WebP türü düzeltmesi var. `gsk_` = 0, dex'te Google test reklam kimliği yok.
- Emülatör (efai36, Android 16), release APK:
  - Kurulum başarılı; `am start -W` TotalTime 2932 ms (emülatör ölçümü).
  - PDF eklenip kitap modunda açıldı. Ayarlar → Görünüm'de masa temaları resimli olarak listelendi.
  - Meşe Masa seçilince masa kitabın arkasında göründü.
  - logcat'te FATAL/ANR yok.
- Fiziksel cihazda test **yapılmadı**. Masa temasıyla kare hızı ölçülmedi; maliyet, mevcut özel resimli temalarla aynı (arka plan pikseli başına bir doku örneği). Ayrı yerel `BookActivity` yolu emülatörde açılmadı.

## Blender
- 44 test render'ı tek koşuda alındı (Cycles OptiX, RTX 4060 Laptop): toplam 384 s, görüntü başına 4,9–16,6 s. Hepsi gözle incelendi.
- Ayrıca 25 karelik sayfa çevirme animasyonu ve `.blend` dosyası üretildi.
- MifBlender ve mcp-for-blender MCP üzerinden doğrulandı; ayrıntılar `experimental/blender-pipeline/README.md` içinde.

---

# Pagae 2.4.0 — Kalite raporu (2026-12-13, bu makine)

## Neden
Kullanıcılar arayüzü karışık buluyor. Ekran görüntüleriyle (360×640) bakıldığında en kalabalık yerler şunlardı:
- okuyucu üst çubuğu: 7 simge; kitap adı "bi…" diye iki harfe düşüyordu;
- tek listede 25'ten fazla seçenek bulunan "Okuma seçenekleri / tüm seçenekler" sayfası;
- boş kitaplıkta rehberin üstüne binen ipucu kartları.

Play Console'da yalnızca bir yorum var (5 yıldız). Karışıklık şikâyeti Play yorumlarından değil, uygulama sahibinin ilettiği geri bildirimden geliyor.

## Testler
- Yeni süit `tests/suites/27_v24.js` → **6 passed**. Kapsadığı akışlar:
  - üst çubukta 4 eylem kalması ve başlığın okunabilmesi;
  - Araçlar'daki 5 kategori; Araçlar'dan vurgular listesinin ve çizim modunun açılması; Okuma ayarları → tüm seçenekler yolunun korunması;
  - boş rafta ipucu kartı olmaması;
  - DOCX: 6 XML parçasının hepsinin geçerli olması, WebP resmin PNG'ye çevrilmesi, Pagae'nin kendi DOCX okuyucusu (mammoth) ile geri okunduğunda başlık, biçim, liste, yapılacak, bilgi kutusu, alıntı, kod, tablo, resim ve bağlantının yerinde olması, script içeriğinin temizlenmesi;
  - bloğu sürükleyerek taşıma, taşımanın tek Geri al adımı olması ve dokununca menünün açılması;
  - 13 yeni metnin 12 dilde bulunması.
- Tam koşu `node tests/run.js` → **118 passed, 2 failed** (375,5 s):
  1. `page colours … pixel loop`: 2.3'teki başlangıç hatasıyla birebir aynı (max 17 / mean 0,29); ortama bağlı.
  2. Yeni sürükleme testi: sürüklemeden sonra gelen tıklamayı yutan koruma 400 ms sürüyordu ve testin hemen ardından yaptığı gerçek dokunuşu da yuttu. Pencere 80 ms'ye indirildi. Ardından 2.4 süiti 3 kez art arda 6/6 geçti, not defteri süitleri **17 passed, 0 failed**. Tam koşu bu düzeltmeden sonra tekrarlanmadı.
- `node tests/proxy.test.js`, `node tests/report.test.js` → all passed.

## Android
- Build betiğindeki her değişiklik, JDK 27 ile derlenirken "Unsupported class file major version 71" hatası veriyor. Önceki build'ler önbelleğe alınmış betiği kullanıyordu. Betik önce IntelliJ JBR (JDK 25) ile derlendi (`gradlew help`), ardından build JDK 27 ile alındı. CI JDK 21 kullanır.
- `./gradlew test lintRelease` → **EXIT 0**: 153 test, 0 başarısız, 2 atlandı.
- `bundleRelease assembleRelease`, yerel test anahtarıyla (enjekte imza) → **EXIT 0**. Sürükleme düzeltmesinden sonra yeniden derlendi; APK'da 80 ms koruma, `toDocx`, `js-tools` ve VERSION 2.4.0 var. `gsk_` anahtarı yok.
- aapt2: versionCode **83**, versionName **2.4.0**. İmza SHA-256: `9e4576057d71ba92ae33ea8af4babe6d377af6ed5c5a7889f9672e89ddcfc543` (test anahtarı, **Play için değil**).
- APK 49.580.368 B, AAB 41.948.860 B; 2.3.0'a göre sırasıyla +11.580 B ve +11.580 B.
- Bu build'de `android/ads.properties` olmadığı için Google'ın test reklam kimlikleri kullanıldı. Upload anahtarıyla alınan bir build bu durumda artık durur.
- Emülatör (efai36, Android 16), release APK:
  - Kurulum başarılı; `am start -W` TotalTime 2789 ms (emülatör ölçümü).
  - Boş kitaplıkta ipucu kartı görünmüyor.
  - 3D kitap açıldı. Üst çubukta Ara, Efai, Araçlar ve Okuma ayarları var; başlık tam okunuyor ("Pagae - Welcome guide").
  - Araçlar sayfası "Mark up & study" ve "Reading & view" kategorileriyle açıldı.
  - Pagae'ye ait FATAL/ANR kaydı yok.
  - Emülatörün kendisi `swiftshader_indirect` modunda bir kez Windows tarafında çöktü (segfault 139); `-gpu host` ile sorun olmadı.
- Fiziksel cihazda test **yapılmadı**. DOCX dosyası gerçek Word'de açılarak denenmedi; doğrulama XML geçerliliği ve mammoth ile yapıldı.

## Play build (upload anahtarı)
- Aynı kaynaktan `./gradlew --no-daemon bundleRelease assembleRelease` alındı (JDK 27, `ANDROID_HOME` ortam değişkeniyle; `local.properties` okunmadı) → **BUILD SUCCESSFUL**.
- İmza (keytool/apksigner): CN=Ahmet Efe Erzurum, O=Pagae, C=TR; SHA-256 `73:E9:F3…52:12:9C`, Play'deki upload anahtarıyla aynı.
- aapt2: versionCode **83**, versionName **2.4.0**. Dex/manifest'te Google test reklam kimliği yok; gerçek AdMob uygulama kimliği var. `gsk_` = 0.
- AAB 41.971.152 B (SHA-256 `1755b00d…91b3`), APK 49.604.232 B.
- Play Console üretim kanalına yüklendi: sürüm 83 (2.4.0) kabul edildi ve 2026-12-14'te incelemeye gönderildi. Play iki uyarı verdi, ikisi de engelleyici değil:
  1. Etkin eski bir sürümde AD_ID izni yok. 2.4.0 APK'sında `com.google.android.gms.permission.AD_ID` var.
  2. Yerel kod için hata ayıklama sembol dosyası yüklenmedi.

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
