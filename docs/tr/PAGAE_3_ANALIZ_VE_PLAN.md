# Pagae dönüşümü — analiz ve uygulama planı

Tarih: 2026-12-24 · İncelenen sürüm: 2.5.0 (84), `ea83f4f` · Çalışma dalı: `feature/pagae-2.0`

"Pagae 2.0" ürün adıdır. Mağazada 2.5.0 yayında olduğundan yeni paket **3.0.0 (85)** olacaktır; Play daha küçük bir sürüm kodunu kabul etmez.

Bu belgede yalnızca okunan kod ve çalıştırılan testler yer alır. Ölçülmeyen şeyler "ölçülmedi" diye yazılmıştır.

## 1. Mevcut mimari

| Katman | Ne var | Yer |
|---|---|---|
| Arayüz | WebView içinde ~12.900 satır JavaScript; tek sayfa, alt gezinme çubuğu (Ana sayfa, Kitaplık, Notlar, Efai, Çalış, Profil) | `web/` |
| Yerel kabuk | ~15.500 satır Kotlin (Compose, Room, PdfBox, CameraX, Tesseract) | `android/app/src/main/kotlin` |
| Kitap kaynakları | PDF (pdf.js + yerel PdfEngine), EPUB, CBZ, Office, albüm, not defteri. Hepsi aynı arayüzü verir: `count, aspect, render, text, words` | `sources.js`, `epub.js`, `album.js` |
| 3B kitap | WebGL 2 motoru (`engine.js`, `shaders.js`), okuyucu (`reader.js`); ayrıca Kotlin/OpenGL ES ön izlemesi (`BookRenderer.kt`) | |
| Depo | IndexedDB (kitap dosyaları, `kv`), localStorage (ayarlar), Room (yerel ekranların kopyası) | `kv.js`, `data/` |
| Efai (Pagae) | Kendi Vercel proxy'si, kredi + ödüllü reklam | `efai.js`, `chat.js`, `proxy_server/` |
| Efai (site ve EfAi uygulaması) | `efai-proxy.vercel.app`, protokol v1: `/v1/session`, `/v1/chat` (SSE), `/v1/status`, `/v1/speech` | `EfAi/proxy-vercel`, `efeerzurum-site/src/efai` |
| Site | cPanel üzerinde statik React + küçük PHP uçları | `efeerzurum-site/` |

**Hesap sistemi hiçbir yerde yok.** Ne sitede ne Efai'de kullanıcı kaydı, veritabanı veya sohbet eşitlemesi bulunuyor; site sohbetleri yalnızca tarayıcıda duruyor. Bu yüzden "mevcut hesapları koruma" konusu yok; hesap katmanı sıfırdan kurulacak.

## 2. Kritik hatalar

### 2.1 EPUB: boş sayfa ve garip metin (yeniden üretildi)

Gerçek dosyalarda görülen kusurları taklit eden 30 kitaplık bir set hazırlandı (`tests/epub_cases.js`). 2.5.0'da **30 kitabın 21'i başarısız**.

| Belirti | Kök neden (`web/js/epub.js`) |
|---|---|
| Çizgi romanda boş sayfa | Görsel CSS arka planı olarak verilmiş; kitabın CSS'i hiç okunmuyor |
| Boş sayfa | Yolun harf büyüklüğü farklı, `/` ile başlıyor, `\` içeriyor ya da `<base>` var; dosya bulunamıyor ve **sessizce atlanıyor** |
| Boş sayfa | `srcset`, `<object>`, `data:` görselleri ve SVG çizimleri desteklenmiyor |
| Boş sayfa | `<title/>` veya `<script/>` içeren XHTML'de `&nbsp;` varsa HTML ayrıştırıcıya düşülüyor; o da bütün bölümü başlığın içine yutuyor |
| Garip metin | `windows-1254` ve UTF-16 bölümler UTF-8 sanılıyor |
| Garip metin | DRM'li kitabın şifreli baytları metin diye gösteriliyor |
| Garip metin | Spine'daki NCX, CSS ve sayfa haritası dosyaları kitap metni sayılıyor; gizli (`display:none`) metinler görünüyor |
| Hiç açılmama | `container.xml` yok, klasörüyle ziplenmiş, OPF hafif bozuk, bütün öğeler `linear="no"` ya da spine boş |

Ek olarak kitaptaki **bütün görseller açılışta belleğe açılıyor**; büyük bir çizgi romanda bellek dolması riski var.

### 2.2 "Menüleri bulamıyorum"

1. **2.4.0'da araçlar taşındı.** Çiz, Vurgular ve Çalışma modu üst çubuktan Araçlar sayfasına alındı; kullanıcıya bunun nereye gittiğini gösteren bir şey yok.
2. **İpucu balonu asılı kalıyor.** Okuyucudaki ipucu, kitap kapanınca da kalıyor; kitaplığın ve Araçlar menüsünün üstünü kapatıyor. Ekran görüntüsüyle doğrulandı.
3. **İçindekiler gizli.** İçindekiler, sayfalar ve yer imleri ancak Araçlar'da 11. sırada.
4. Araçlar sayfasında 25'ten fazla seçenek var ama arama ve "sık kullandıkların" yok.

## 3. UX denetimi

| Önem | Sorun |
|---|---|
| P0 | EPUB/çizgi roman sessizce boş açılıyor (2.1) |
| P1 | Asılı kalan ipucu balonu (2.2) |
| P1 | İçindekiler ve taşınan araçlar zor bulunuyor (2.2) |
| P1 | Çizgi roman için ayrı bir okuma modu yok; CBZ yalnızca 3B kitapta açılıyor, sağdan sola okuma, dikey kaydırma ve çift sayfayı bölme yok |
| P1 | Efai sekmesi bir sohbet ekranı değil, bir açıklama ve dosya listesi; genel soru sorulamıyor, geçmiş yok |
| P2 | Kullanıcının kitap adı arayüz sözlüğünden geçip çevriliyor ("biology" → "biyoloji") |
| P2 | Metinlerde sen/siz karışık ("Rafınız boş", "Bir dosya ekle", "Belge tarayın") |
| P2 | Profil hem sol üstte hem alt çubukta; yedi giriş yeni bir sosyal alan için yer bırakmıyor |
| P3 | EPUB'da kullanılan "PDF görüntüleyici", "Bu PDF'den" gibi ifadeler |

## 4. Performans

- Çizgi roman/EPUB: bütün görsellerin açılışta yüklenmesi → gerektikçe okuma ile değişecek.
- `JSZip` dosyanın tamamını belleğe alıyor; `album.js` içinde dosyayı dilim dilim okuyan bir ZIP okuyucu zaten var ve ortak kullanılabilir.
- 3B motor: doku yüklemeleri hareket bitene kadar bekletiliyor, kalite yavaşlayınca düşüyor. Yapı sağlam; önce ölçülecek, sonra değiştirilecek.
- Bağlı telefon: Xiaomi 17T, Android 16, 12 GB RAM, 120 Hz. **Kare süresi henüz ölçülmedi.**

## 5. Güvenlik

- APK'da API anahtarı yok; anahtarlar yalnızca sunucuda. Bu korunacak.
- EPUB içeriği hiçbir zaman uygulama sayfasına HTML olarak eklenmiyor; betikler çalışmıyor. Yeni sabit düzen çizimi de yalıtılmış resim olarak yapılacak.
- Yeni hesap ve sosyal katman için bütün yetki kontrolü sunucuda olacak.

## 6. Teknoloji kararları

| Karar | Gerekçe |
|---|---|
| **OpenGL ES / WebGL 2 kalıyor, Vulkan yok** | Tek kitap için birkaç çizim çağrısı var; darboğaz çizim çağrısı değil doku yükleme. Vulkan minSdk 24 cihazlarda sürücü riski getirir, ölçülmüş bir kazancı yok. |
| **Rust yok** | Ölçülen bir CPU darboğazı yok. Üç ABI için ek ikili dosya ve bakım yükü getirir. |
| **Efai: tek altyapı `efai-proxy` v1** | Efai sekmesi site ile aynı sunucuya, aynı protokolle bağlanır. Kitap içi soru, `attachment` alanıyla yalnızca gereken sayfaları gönderir. Kredi/reklam akışı eski proxy'de korunur. |
| **Hesap ve sosyal: sitenin kendi sunucusunda PHP + PDO** | Aynı alan adı, ek ücret yok, e-posta gönderimi var. MySQL ve SQLite ile çalışan taşınabilir SQL. |
| **Parola: Argon2id/bcrypt yalnızca sunucuda; uygulamada yenilenen kısa ömürlü jeton** | Uygulama parola saklamaz. |
| **Örnek kitap: gerçek bir EPUB 3** | Kendi okuyucumuzla açılır; ayrı bir motor gerekmez, vurgular ve Efai doğal olarak çalışır. |

## 7. Güncellenecek ve yeni parçalar

- `web/js/zipfs.js` (yeni): dosyayı dilim dilim okuyan, yol toleranslı ZIP katmanı.
- `web/js/epub.js`: paket kurtarma, kodlama, CSS arka planları, SVG, DRM, eksik görsel bildirimi, tembel görsel yükleme.
- `web/js/comic.js` (yeni): çizgi roman okuyucusu; CBZ ve resimli EPUB aynı kaynağı kullanır.
- `web/js/efaichat.js` (yeni): Efai sekmesinde gerçek sohbet.
- `web/js/account.js`, `web/js/pejo.js` (yeni) ve sunucuda `api/v1/` uçları.
- Mevcut kitap, not ve vurgu kayıtlarının biçimi **değişmiyor**; yeni alanlar isteğe bağlı eklenir, eski kayıtlar olduğu gibi açılır.

## 8. Veritabanı planı (sunucu, yeni)

`users, sessions, password_resets, follows, blocks, posts, post_likes, post_saves, comments, reports, notifications, conversations, rate_limits`. Kitap dosyası, dosya yolu ve kitaplık listesi sunucuya **gönderilmez**. Sohbet eşitleme yalnızca kullanıcı açarsa çalışır; çakışmada mesajlar kimliğe göre birleştirilir, silme işareti kazanır.

## 9. Test stratejisi

1. JavaScript regresyonu (`node tests/run.js`) + yeni EPUB seti.
2. Kotlin birim testleri ve lint.
3. Sunucu uçları için yetki testleri: başkasının gönderisini silme, engellenen kullanıcı, süresi geçmiş jeton.
4. Gerçek telefon: mağazadaki uygulamaya dokunmamak için **ayrı paket adıyla** (`com.ahmetefe.pagae.dev`) yan yana kurulum. Mağaza imzası farklı olduğundan üstüne kurmak uygulamayı silmeyi gerektirir; bu yapılmayacak.
5. Emülatör sonuçları telefon sonuçlarından ayrı yazılır.

## 10. Fazlar

| Faz | İçerik | Bitti sayılması için |
|---|---|---|
| 1 | EPUB, çizgi roman, menüler, ipucu | 30/30 EPUB testi, eski testlerde gerileme yok |
| 2 | 3B motor | Telefonda önce/sonra kare süresi |
| 3 | Efai sohbeti ve kitap içi soru | Canlı sunucuda gerçek yanıt, iptal ve hata yolları |
| 4 | Kara delik kitabı | Çevrimdışı açılış, kaynakça, bellek ölçümü |
| 5 | Hesap ve Pejo | Sunucu yetki testleri, telefonda uçtan uca akış |
| 6 | Genel tasarım | Bütün ekranlar yeniden kontrol edilir |
| 7 | Yayın | İmzalı APK/AAB, kaynak zip, rapor |
