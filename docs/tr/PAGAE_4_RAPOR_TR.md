# Pagae 4.1.0 (92) — Sonuç raporu

*27 Aralık 2026. 4.0.0 (88) ayrı yayımlanmadı, içindeki her şey bu sürümde. Karşılaştırma tabanı 3.1.0 (87).*

Ayrıntılar: [UX denetimi](../UX_AUDIT_4.0.md) · [`.pagae` biçimi](../PAGAE_FORMAT.md) · [Güvenlik ve performans](../PAGAE_SECURITY_PERFORMANCE.md) · [Kapak hizmeti](../COVER_SERVICE.md)

## 1. İlk kullanıcı deneyimi

3.1.0 yeni bir Android kullanıcısıyla, emülatörde baştan sona kullanıldı. Sayfa çevirme, Efai sekmesi ve örnek kitap kaliteli duruyordu. Ancak bunlara giden yol uzundu: önce film, sonra 11 sayfalık tanıtım, ardından 7 sekme ve aynı işi yapan birden fazla düğme geliyordu. Pagae'nin belge de *oluşturabildiği* hiçbir yerde görünmüyordu.

## 2. Başlıca UX/UI sorunları

Denetimde 17 bulgu çıktı, hepsi giderildi. En ağır olanlar:

- Raftaki ilk ekrana varmak 13 dokunuş sürüyordu.
- Alt menüde 7 sekme vardı. Profil bir panel açtığı için yanlış sekme seçili kalıyordu.
- Sıfırdan biçimli belge oluşturmanın yolu yoktu.
- "Nasıl okumak istersin?" her kitapta yeniden soruluyordu.
- Tanıtımda seçilen dil, uygulama kapanıp açılana kadar yazılara yansımıyordu.
- Açık temalardaki gri yazılar WCAG AA karşıtlık sınırının altındaydı.

## 3. Teknik sorunlar

Hepsi kullanırken ya da kod incelemesinde bulundu ve düzeltildi:

- Uygulama kapanmadan hemen önce eklenen resim kayboluyordu.
- Depolama doluyken geri getirilen değişiklikler, kayıt başarısız olsa da siliniyordu.
- Pagae açılırken başka uygulamadan gönderilen dosya açılmıyordu.
- Otomatik arayüz çevirisi belgenin kendi sözcüklerini de çeviriyordu ("Heart" → "Kalp").
- Bozuk belge, eski sürümleri dururken açılamıyordu.
- Kendi kapağı olan kitaplar (örneğin Kara Delikler) rafta otomatik bir tasarımla görünüyordu. 4.1.0'da kitap kendi kapağıyla kalıyor.
- Telefon kayıt sırasında kapanırsa bozulan tek bir kitap kaydı bütün rafı boş gösteriyordu. Eski sürümlerde de vardı; emülatör ani kapatılınca ortaya çıktı. Bozuk kayıt artık kitabın dosyasından yeniden hazırlanıyor.

## 4. Yeniden tasarlanan ekranlar

Tanıtım, ana sayfa, alt menü, kitaplık (boş ve dolu), okuyucu araçları, kitap içindeki Efai paneli, çalışma ekranı. Yeni ekranlar: Oluştur, `.pagae` düzenleyicisi ve oynatıcısı, kitap menüsündeki Kapak.

## 5. Değişen akışlar

| İş | 3.1.0 | 4.x |
|---|---|---|
| İlk açılış → raf | 13 dokunuş | 4 |
| Raftan kitap açmak (ikinci kitaptan sonra) | 2 | 1 |
| Yeni biçimli belge | yok | 2 |
| Boş kitaplıkta çalışmaya başlamak | dosyasız olmuyor | 3 |

## 6. Yeniden yazılan ve yeni modüller

| Modül | Neden |
|---|---|
| `web/js/pgd/` (15 dosya) | `.pagae` biçimi, düzenleyici, zaman çizelgesi, oynatıcı, içe ve dışa aktarma. Yüklemesi belge açılana kadar bekler |
| `web/js/hub.js` | Yeni ana sayfa ve Oluştur sekmesi |
| `web/js/toolicons.js`, `web/js/tourart.js`, `TourArt.kt` | Simgeli araç ızgarası; her dilde doğru, yazısız tanıtım çizimleri |
| `web/js/covers.js` | Kapak kuyruğu, kitabı örnekleme, kapak yazılarının dizgisi |
| `proxy_server/api/cover.js`, `_cover.js` | Gemini anahtarı uygulamaya konmasın diye sunucu tarafı |

Sayfa çevirme motoru, PDF ve EPUB okuyucuları yeniden yazılmadı.

## 7. İncelenen GitHub projeleri

| Proje | Lisans | Kullanım |
|---|---|---|
| three.js | MIT | **Kullanıldı**: yalnızca 3D model olan sayfada yüklenen küçültülmüş parça |
| model-viewer, filament | Apache-2.0 | Kullanılmadı: gereksiz boyut |
| mediabunny, mp4-muxer | MPL-2.0, MIT | Kullanılmadı: Pagae'nin küçük yazıcısı yetiyor |
| PptxGenJS, docx, tiptap, ProseMirror | MIT | Kullanılmadı |
| lottie-web, anime.js, reveal.js, theatre | MIT, Apache-2.0 | Yalnızca fikir |
| readium, foliate-js, android-PageFlip | BSD-3, MIT, Apache-2.0 | Kullanılmadı |
| koreader | AGPL-3.0 | Lisansı uymadığı için koduna bakılmadı |

## 8. Eklenen bağımlılıklar

Yalnızca **three.js** (MIT, sıkıştırılmış 164 KB). `.pagae` sayfalarındaki 3D modeller için gerekli. Android tarafına yeni kütüphane eklenmedi.

## 9. Performans

Boş Android 16 emülatörü, imzalı sürüm paketleri:

| | 3.1.0 (87) | 4.0.0 (88) |
|---|---|---|
| Soğuk açılış, ortanca, ikinci tur | 731 ms | 734 ms |
| Açılış sonrası bellek (PSS), iki tur | 107 ve 121 MB | 119 ve 121 MB |

| Paket boyutu | 3.1.0 (87) | 4.1.0 (92) |
|---|---|---|
| APK | 55,5 MB | 60,7 MB |
| AAB | 47,9 MB | 53,1 MB |

Açılış süresi değişmedi. Boyut artışının çoğu on örnek belgeden geliyor. 4.1.0 için ayrı açılış ölçümü yapılmadı.

PC'de Chromium ile: 300 sayfalık belge 10–13 ms'de açılıyor, 13–17 ms'de kaydediliyor. Kapak hazırlığı kitap eklemeyi yavaşlatmıyor; hiçbir işlem arayüzü 50 ms'den uzun tutmuyor.

## 10. Testler ve kalan sorunlar

| Test | Sonuç |
|---|---|
| Web testleri (`node tests/run.js --jobs 2`), 92'nin kodu | 274 testin 273'ü geçti, 1'i kaldı |
| Kalan test ("Close the book"), düzeltilip yük altında 27 kez | 27/27 geçti |
| Kotlin birim testleri | 158 geçti, 0 hata |
| Android lint | 0 hata, 146 uyarı |
| Kapak, sunucu ve bildirim testleri | Hepsi geçti |
| Çeviri denetimi, 13 dil | Eksik anahtar yok |
| Örnek belge testleri | 2/2 |

Kalan testin nedeni testin kendisiydi: kapağın kapanmasının son karesinde dokunuyordu, uygulama ise dokunuşu kapanma bitince kabul ediyor. Uygulama kodu değişmedi. Düzeltmeden sonra bütün set yeniden koşulmadı.

Emülatörde 92 denendi: 89'un üzerine güncelleme (veriler duruyor), kitaplık, Efai, Oluştur, örnek listesi, Sporun Bilimi belgesi ve gerçek zamanlı yarış. Kayıtlarda çökme yok.

**Denenmeyenler**

- Gerçek telefon. Her şey Android 16 emülatöründe ve PC'deki Chromium'da denendi.
- Gerçek bir Gemini resmi: anahtar yok. Kapak planlama adımı canlı modelle denendi, resim ve resim değerlendirme adımları yalnızca taklit modellerle.
- Microsoft Office. Dışa aktarılan dosyalar LibreOffice ile açıldı.
- Kredi testi (`credits.test.js`): bu bilgisayarda Redis yok.
- Saatlerce kullanım, pil ve ısınma.

**Açık kalanlar**

- Efai kapakları kapalı. Açılması için faturalı Gemini anahtarı, ortak sayaç deposu ve sunucu dağıtımı gerekiyor: [kurulum](KAPAK_SERVISI_KURULUM_TR.md).
- Gemini API şartları 18 yaş altının kullanabileceği uygulamaları kabul etmiyor. Pagae'nin Play hedef kitlesi 13+. Bu çözülmeden hizmet açılmamalı.
- Efai'nin ürettiği belgelerde bilgi yanlış olabilir; uygulama bunu kullanıcıya söylüyor.

## 11. Paketler

`release/Pagae_4.1.0_92_play-upload-signed.apk`, `release/Pagae_4.1.0_92_play-upload-signed.aab`, `release/Pagae_4.1.0_kaynak.zip`. Paket adı, imza ve izinler değişmedi.
