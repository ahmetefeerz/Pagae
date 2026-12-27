# AGENT 4 - Performans, güvenlik ve mimari raporu (Pagae 3.0.0 / b6e6cdd)

Kaynak dosyalarda değişiklik yapılmadı. Sunucu testleri yalnızca yerel PHP kopyasında yapıldı; canlı siteye istek gönderilmedi.
Emülatör sayıları telefon sayısı değildir. Yollar: `audit/` = 3.0.0 kaynak kopyası.

## Kısa sonuç
- Tek acil konu: içe aktarılan not defteri dosyası, Pagae içinde native köprülere erişen kod çalıştırıyor (G1, cihazda doğrulandı).
- Performans tarafında acil bir darboğaz ölçülmedi: yaprak matematiği çok ucuz, dururken ve ekrandan çıkınca çizim duruyor.
- Native'e taşıma gerektiren ölçülmüş bir darboğaz yok.

## Bulgular

### G1 - P1 - DOĞRULANDI - Not defteri içe aktarmada kalıcı XSS
- Ekran: Notlar / not defteri editörü; dışarıdan dosya açma.
- Adımlar: (1) `node mkdev.js` ile `proof.pagae-notebook` üret (blok metninde `<img src=x onerror=...>`). (2) `adb push` ile Download'a koy. (3) `am start -a android.intent.action.VIEW -d content://media/external/file/<id> -t application/zip --grant-read-uri-permission -p com.ahmetefe.pagae`.
- Beklenen: metin, metin olarak görünür. Olan: kod çalıştı ve `LumenNative=object secretGet=function netOpen=function PagaePdf=object` yazdı.
- Etki: script `secretGet` ile hesap oturum jetonunu okuyabilir, `fileEnd` ile Download'a dosya yazabilir, `openUrl`/uzak istek ile veri çıkarabilir. Jeton okuma ve dışarı gönderme özellikle DENENMEDİ.
- Neden: `audit/web/js/nbcore.js:138-149` (unpack temizlemiyor; `sanitize` yalnız paketlemede, :127); `audit/web/js/nbedit.js:208,231` ham innerHTML; `audit/web/index.html` içinde CSP yok; `MainActivity.kt:206-207` köprüler sayfanın tamamına açık.
- Öneri: unpack() içinde `b.x`, `rows`, `m.t`, `m.b` alanlarını sanitize et, id/att alanlarını `[a-z0-9]` ile sınırla veya kaçışla; yedek geri yüklemeye de uygula (bu yol DENENMEDİ); ardından `script-src 'self'` CSP ekle (satır içi handler var mı önce tara).
- Kanıt: `xss_device.png`, `mkdev.js`, `proof.pagae-notebook`, `nbxss.js`, `nbxss.png`.

### G2 - P2 - DOĞRULANDI - Ayrılmış kullanıcı adı koruması aşılıyor
- `me/edit` isteğine `email=<moderatör adresi>` eklenince onaysız kullanıcı `pagae_destek` adını ve "Pagae Destek" görünen adını aldı (200; `mod:false`). E-postasız istek 422 `handle_taken`.
- Neden: `public/api/pagae/index.php:33,64` (handle_in istek gövdesindeki e-postaya güveniyor). Öneri: oturumdaki hesabın e-postasını kullan.
- Kanıt: `secprobe.mjs`, `secprobe.log` (S1).

### G3 - P2 - DOĞRULANDI - Onaysız hesap büyük veri depolayabiliyor
- Onaysız hesapla `chats/push`: 72 sohbet, yaklaşık 27 MB kabul edildi, DB 38,5 MB oldu. Koda göre sınır 400 x 400 KB (hesap başına yaklaşık 152 MB).
- Neden: `index.php:170-178` (`need_sync`, `need_ok` değil). Öneri: e-posta onayı iste, hesap başına toplam bayt kotası koy. Kanıt: S2.

### G4 - P3 (P2 düşünülebilir) - DOĞRULANDI - Kurbanın girişi başkası tarafından kilitlenebiliyor
- Yabancıdan 11 yanlış denemeden sonra doğru parolayla kullanıcı adından giriş 429 `slow_down`. Neden: `index.php:45-50` (sayaç yalnız kimliğe bağlı). Öneri: IP+kimlik birlikte, gecikmeli artış. Kanıt: S6.

### G5 - P3 - DOĞRULANDI - Kopyalanan yenileme jetonu sahibi atıyor, kopyayı bırakıyor
- İki kez döndürülünce gerçek sahip 401, kopyayı tutan 200. Neden: `_core.php:110-118` yalnız tek önceki jeton tutuluyor. Öneri: eski jeton ailesi kullanılırsa oturumun tamamını kapat. Kanıt: S5.

### G6 - P3 - DOĞRULANDI - Görünmeyen gönderiler için sızıntı/işlem
- Engellenen ve yabancı kullanıcı `post/unlike` ile takipçilere özel gönderinin beğeni sayısını alıyor (`index.php:116`, S3). Göremediği gönderinin yorumunu şikâyet edebiliyor; onaysız hesap şikâyet açabiliyor (`index.php:147-153`, S4). Öneri: ikisinde de `may_see` ve `need_ok`.

### G7 - P3 - DOĞRULANDI - Parola sıfırlama: kod iptali ve hesap numaralandırma
- Herhangi biri ikinci `auth/forgot` çağırınca ilk kod geçersiz oluyor (`_core.php:132-133`, S7).
- Yanlış kodda var olan adres `code_wrong`, olmayan `code_old` (`index.php:54-57`, S8). Posta çalışmazken var olan 503, olmayan 200 (`index.php:53`, `_core.php:142`, S9).
- Öneri: iki durumda aynı cevap; süresi dolmamış kodu koru.

### G8 - P3 - ŞÜPHELİ (yalnız kod okundu) - E-posta değişimi
- `index.php:71`: eski adrese bildirim yok, diğer oturumlar kapatılmıyor.

### G9 - P3 - ŞÜPHELİ (yalnız kod okundu, proxy çalıştırılmadı) - Efai kredi/limit
- `proxy_server/api/chat.js:80` kredi servisi hata verince istek yine yanıtlanıyor (fail-open). `:62` kurulum kimliğini istemci seçiyor (yeni kimlik yeni hediye; IP başına günde 3, `_credits.js:11`). Origin başlığı taklit edilebilir. Maliyet riski; öneri: KV yokken günlük toplam sınırı sıkılaştır, hata sayısını izle.

### G10 - P3 - ŞÜPHELİ - Zip bombası ve boyut sınırı
- `web/js/zipfs.js:56-66` tam okumada açılmış boyut sınırı yok (EPUB/CBZ bellek tükenebilir); `FileIo.kt:118` içe aktarmada boyut sınırı yok. Bombayla DENENMEDİ. Kotlin Office okuyucusu parça başına 64 MB sınırlı ve DTD kapalı (kodda).

### U1 - P2 - DOĞRULANDI - Ekran hiçbir yerde kapanmıyor
- Adım: uygulamayı aç, başlangıç/kitaplık ekranında `dumpsys window | grep KEEP_SCREEN_ON`.
- Beklenen: yalnız okurken uyanık. Olan: `mHoldScreenWindow=...MainActivity, fl=KEEP_SCREEN_ON`.
- Neden: `MainActivity.kt:133` pencere bayrağını açılışta koyuyor; `web/js/nav.js:146-148` "uyanık tut" varsayılanı açık ve her ekranda uyguluyor. Pil etkisi ölçülmedi.
- Öneri: bayrağı yalnız okuyucu açılırken ver, çıkınca kaldır.

### U2 - P3 - DOĞRULANDI - Web PDF bağlantısında Pagae seçenek olarak çıkıyor ama açamıyor
- `am start -a android.intent.action.VIEW -d https://example.com/ornek.pdf -t application/pdf -c android.intent.category.BROWSABLE -p com.ahmetefe.pagae` -> "Dosya şu an kullanılamıyor" mesajı.
- Neden: `AndroidManifest.xml:49-58` http/https şeması; `FileIo.importShared` yalnız ContentResolver kullanıyor. Öneri: http/https filtresini kaldır. Kanıt: `http_view.png`.

### U3 - P3 - DOĞRULANDI (ölçüm + kod) - Kalite seviyelerinin mesh ayarları kullanılmıyor
- Lite/Low/Normal/High/Ultra web motorunda aynı: kare başına 26 draw çağrısı, 22.119 üçgen, 60 vec3 uniform.
- Neden: `engine.js:67` sabit 64x40 mesh, `leaf.js:168-180` bunu kullanıyor; `core.js:93-101` ve `gfx.js:18,24` içindeki `mesh_u/mesh_v` ölü ayar. Kullanıcıya görünen hata değil; kalite yalnız piksel ve gölgelendirmeyi değiştiriyor. Öneri: ölü alanları sil veya gerçekten kullan. Kanıt: `perf2.log`.

### U4 - P3 - ŞÜPHELİ (yalnız kod) - Native kitapta çözünürlük bir daha yükselmiyor
- `book/BookLook.kt:114-117` yalnız aşağı iniyor (`calm` sayılıyor, kullanılmıyor); `book/BookView.kt:39-41` adım kalıcı saklanıyor. Geçici ısınma sonrası kalıcı bulanıklık olabilir. Web tarafında kalite elle seçilince sıfırlanıyor (`app.js:672`).

### U5 - P3 - ŞÜPHELİ (yalnız kod) - Native kitapta dönüş sırasında birden çok doku yükleme
- `book/BookRenderer.kt:185-191`: kapak animasyonu dışında hazır dokuların hepsi tek karede yükleniyor ve mipmap üretiliyor. Web tarafı hareket sırasında bekletiyor. Öneri: hareket sırasında kare başına 1. Native kitap ölçülmedi.

## Ölçümler

| Ne | Nasıl | Değer |
|---|---|---|
| Yaprak `shape()` / `params()` | Headless Chrome, bu PC | 0,004 / 0,006 ms (4x CPU yavaşlatmada 0,007 / 0,012) |
| `_hold()` (tutma yüksekliği değişince) | aynı | 0,028 ms (4x: 0,103) |
| Sürüklemede kare başı JS (`update`+`params`) | aynı | 0,029 ms (4x: 0,22); yaklaşık 5 KB ayırma |
| Kontrol noktası tablosu | `leafnode.js` | 10 x 6 nokta, 34 an |
| Çevirme karesi | Playwright, SwiftShader | 26 draw, 22.119 üçgen, canvas 531x1149 |
| Sayfa dokusu | aynı (40 sayfalık PDF) | en büyük 932x1280 (yaklaşık 4,8 MB, mipmap ile 6,4 MB) |
| Dururken çizim, 3 sn | rAF/draw sayacı | kitaplık 0/0; 3D kitap 1 rAF/0 draw; Efai'den ve kitaptan çıkınca 0/0 |
| Efai kara delik | aynı | 180 rAF, 90 draw / 3 sn (30 fps) |
| Soğuk açılış (TotalTime, 3 kez) | emülatör `am start -W` | 808 / 538 / 828 ms (intro filmi dahil değil) |
| 6 sayfa çevirme | emülatör `dumpsys gfxinfo` | 344 kare, %5,81 janky; p50 17, p90 24, p95 27, p99 34 ms; GPU p50 2, p95 17 ms |
| CPU çevirme sırasında | emülatör `top` (100 = 1 çekirdek) | uygulama %36-62, WebView renderer %27-38 |
| CPU dururken | aynı | kitaplık 0; kitap 0-7; arka planda 0 |
| CPU Efai sekmesi | aynı | uygulama %23, renderer %19 |
| PSS uygulama + renderer | emülatör `meminfo` | kitaplık 102+103 MB; kitap 104+169; çevirme sonrası 109+183; Efai 110+140; Efai'den 30 sn sonra 110+141 |
| Arka plan | `dumpsys power/sensorservice` | tutulan wakelock yok (size=0), Pagae sensör kaydı görülmedi |
| Kurulu APK (test derlemesi) | `adb pull` + zipfile | 55,1 MB, 3 ABI. arm64 cihaz payı tahminen 40 MB (diğer iki ABI çıkarılarak) |
| APK bileşenleri (sıkışık) | aynı | vendor 9,1; rehber PDF'leri 6,7; örnek kitap 5,3; dex 4,4; PdfBox kaynakları 1,6; JS 1,4; res/raw videolar 0,8 MB; native lib arm64 8,4 MB |

Notlar: emülatör grafik belleği raporlamıyor (Graphics 0), GPU belleği bilinmiyor. Renderer PSS kitaptan sonra başlangıca göre yaklaşık 38 MB yüksek kaldı; tek döngü olduğu için sızıntı sonucu çıkarılamaz. Ölçümler 4 sayfalık kitapta yapıldı.

## Güvenlik kontrolleri

| Kontrol | Yöntem | Sonuç |
|---|---|---|
| Hub test paketi | yerel PHP 8.4, `tests/pagae-hub.test.mjs` | 13/13 geçti (`hubtest.log`) |
| Başkasının oturum/gönderi/listesine erişim, mod yolları | `secprobe.mjs` | GEÇTİ (404/403/405) |
| Yabancı Origin, `_core.php`/`_lib.php` doğrudan çağrı | aynı | GEÇTİ (php -S; Apache .htaccess denenmedi) |
| Gizlilik/engel | aynı | G6 dışında sorun görülmedi |
| Parola, jeton saklama | kod | argon2id; jetonlar HMAC ile; telefonda Keystore AES-GCM (`net/SecretStore.kt`) |
| Yükleme doğrulama | kod | görsel çözülüp JPEG'e yeniden yazılıyor, boyut/piksel sınırlı (`_core.php:153-159`) |
| Pejo ve pagae-hesap XSS | kod | kaçış kullanılıyor, sorun görülmedi (tarayıcıda denenmedi) |
| DOCX/EPUB içeriği köprüye ulaşır mı | kod | mammoth çıktısı süzülüyor, EPUB canvas/SVG resmi; sorun görülmedi (zararlı dosyayla denenmedi) |
| Not defteri içe aktarma | cihaz | KALDI (G1) |
| Exported bileşen / FileProvider | manifest, kod | yalnız MainActivity; provider kapalı, paylaşım yalnız cache/shared |
| Yedekleme, cleartext, WebView debug | manifest, kod | yedek kapalı; cleartext açılmamış; debug açılmıyor |
| WebView dosya erişimi, gezinme | kod | dosya/content erişimi kapalı; yalnız kendi alan adı |
| Paket içinde anahtar | `rg` (web, android/src) | anahtar deseni bulunmadı |
| Release log | `rg Log.` | kitap adı/içeriği yazan satır görülmedi |
| AdMob SSV | kod | ECDSA doğrulaması var; canlı denenmedi |

## Mimari önerileri

| Öneri | Fayda | Maliyet |
|---|---|---|
| Tek HTML temizleme yolu + CSP (G1) | dosya kaynaklı kod çalıştırmayı kapatır | küçük (CSP için satır içi kod taraması) |
| Köprüyü daralt (`secretGet` yerine native'de jeton kullanan istek) | XSS olsa bile jeton çıkmaz | orta |
| http/https intent filtresi ve ölü mesh ayarlarını sil | daha az yanlış yol | çok küçük |
| Ekran açık bayrağını okuyucuya bağla | pil | küçük |
| Web ve native kitap/görüntüleyici/Office çiftleri için "hangisi asıl" kararı | bakım yükü ve sapma azalır | büyük; acil değil |
| 13 rehber PDF'i (6,7 MB) tek kaynaktan telefonda üret veya sıkıştır | indirme yaklaşık %15'e kadar küçülebilir (tahmin) | orta |
| Örnek kitap görsellerini (5,3 MB) küçült | indirme küçülür | küçük; görsel kalite kontrolü gerekir |
| Yaprak matematiğini native'e taşıma | yok: kare başı 0,2 ms altı | yapılmasın |

## Test edilmeyenler
- Gerçek telefon; GPU belleği; pil tüketimi; 90/120 Hz; ısınma ile kalite düşürme (web `_adapt` sentetik denemesi sonuçsuz kaldı, sayılmadı).
- Native kitap (`BookActivity`) kare süreleri (SurfaceFlinger ölçümü yapılmadı); `tests/bench/pageturn.js` ve büyük/görsel ağırlıklı PDF; OCR, kamera, sesli okuma servisi; uzun süreli bellek sızıntısı.
- MySQL yolu, Apache `.htaccess`, gerçek posta, proxy testleri, canlı sunucular.
- Zip bombası, zararlı DOCX/EPUB/CBZ, yedek geri yükleme ile XSS.
- Emülatörde başka ajanların bıraktığı veriyle ölçüldü (1 kitap). Kendi eklediğim kanıt not defteri "Son silinenler"e taşındı.
- Web test kilidi kuralı ilk `nbxss.js` çalıştırmasında bir kez ihlal edildi (kilit doluyken tek headless tarayıcı açıldı); sonraki çalıştırmalarda kilit alındı.
