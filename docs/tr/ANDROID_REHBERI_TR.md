# Lumen Android (APK) – kurulum ve derleme rehberi

Lumen'in Android sürümü, masaüstü sürümle **aynı kitap motorunu** (aynı GLSL shader'ları, aynı curl mantığı,
sayfa yığınları, kapak, gölgeler) WebGL2 üzerinden çalıştırır. Uygulama, Android WebView içinde çalışan
küçük bir yerel kabuktur (`com.ahmetefe.lumen`). Python kodu Android'de çalışmadığı için arayüz ve motor
JavaScript'e taşındı; masaüstü kodu (PySide6) olduğu gibi duruyor.

## Telefona kurma
1. `Lumen-0.3.0-prototype.apk` dosyasını telefona gönder (USB, Drive, Telegram vb.).
2. Dosyaya dokun. "Bilinmeyen kaynaklardan yükleme" izni isterse **İzin ver**'i aç (yalnızca bu kez / bu uygulama için).
3. **Yükle** → **Aç**.
4. Kütüphanede **Add book** ile bir PDF veya CBZ seç. Kitap telefonda saklanır (internet gerekmez).
   Dosya yöneticisinden bir PDF'e dokunup **Lumen ile aç** da çalışır.

## Kullanım
- **Dikey ekran:** açık kitabın tek sayfasına yakınlaşılır. Sola kaydırma / sağ kenara dokunma = sonraki, sağa = önceki.
  Odaklı sayfanın dış kenarından **sürükleyerek** sayfayı kıvır. Soldaki sayfaya geçerken kamera kayar.
- **Yatay ekran:** iki sayfa birden görünür; iki kenardan da sürükleyerek çevirebilirsin.
- Ortaya dokununca üst/alt çubuklar açılır-kapanır. Alttaki çubukla sayfaya atlanır.
- **Ayarlar** (kaydırıcı simgesi): Low / Normal / High kalite, sayfa sesi, **About**.
  Yavaş cihazlarda uygulama kaliteyi kendisi düşürür.

## APK'yı kendin derlemek
Gerekenler: JDK 17+, Gradle 8+, Android SDK (platform 34, build-tools 34).
```
export ANDROID_HOME=/yol/android-sdk
cd android && ./gradlew assembleRelease bundleRelease   # çıktı: android/app/build/outputs/
```
Release imzası yalnızca `android/keystore.properties` dosyasından gelir (`storeFile`, `storePassword`, `keyAlias`,
`keyPassword`; dosya git'e girmez). Dosya yoksa release paketi imzasız çıkar; kaynakta yedek anahtar ya da şifre yoktur.
Play'e gidecek bir build için `android/ads.properties` da gerekir; o dosya eksikken upload anahtarıyla release derlenirse
build test reklam kimlikleriyle yayına çıkmasın diye durdurulur. Upload anahtarını kaybetme: kaybolursa Play Console'dan
"Yükleme anahtarını sıfırla" istenir.

## Dürüst notlar
- APK bu ortamda derlenip imzası doğrulandı, ancak **gerçek bir telefonda çalıştırılamadı** (emülatör/cihaz yok).
  Görüntüler ve etkileşim, telefon boyutunda bir Chromium'da (yazılım WebGL) denendi.
- Gerçek cihaz hızı (FPS) ölçülmedi. WebGL2 gerekir (Android 8+ ve güncel WebView'lü hemen her telefon).
- Sayfa sesi ve titreşim cihazda denenmedi. Kütüphane yalnızca bu telefondaki kitapları saklar (bulut yok).


---

## Sürüm 0.3.0 – Yenilikler

**Sayfa/arka plan temaları.** Ayarlar → *Theme*: 8 hazır tema (Walnut, Midnight, Forest, Rosewood, Slate, Parchment, Ocean, Neon). **Custom** kutusuyla kendi temanı ekle: galeriden bir resim seç (arka plan olur), karartma ve "Soft focus" (bulanıklaştırma) ayarla, parlama/kenar/kapak renklerini ve kâğıt tonunu (White/Ivory/Sepia/Cool) seç, canlı önizlemeye bak, kaydet. Özel temalar telefonda saklanır; × ile silinir.

**Efai (sayfa özeti).** Okuma ekranında üst çubuktaki ✦ düğmesi, o an görünen sayfaların özetini gösterir.
- *On device* (varsayılan): sayfadaki anahtar cümleleri ve terimleri seçer; internet gerekmez, hiçbir veri telefondan çıkmaz. Bu bir "çıkarımsal" özettir (yapay zekâ gibi yeniden yazmaz).
- *With Claude*: Ayarlar → Efai bölümüne **kendi Anthropic API anahtarını** yazarsın; sayfa metni (metni olmayan çizgi roman/tarama sayfalarında sayfa görüntüsü) Anthropic'e gönderilir ve gerçek bir yapay zekâ özeti döner. Anahtar yalnızca bu telefonda saklanır, uygulamanın içinde hazır anahtar yoktur. Bunun için uygulamaya artık INTERNET izni eklendi. Anahtar hatalıysa/internet yoksa Efai otomatik olarak cihaz içi özete döner.

**Sayfa sesi.** İlk açılışta **açık**. Her çevirmede kâğıt sürtünmesi, hava ve iniş sesi rastgele değişir; yön ses panına yansır. Ayarlar → *Page sound*: açma/kapama, ses seviyesi, stil (Auto/Soft/Crisp/Heavy), "Test" düğmesi.

> Not: Yukarıdakiler Android/web sürümünde. Masaüstü (.exe) sürümüne henüz taşınmadı. Eklediğin PDF.js belirtimindeki notlar/form/erişilebilirlik gibi bölümler sonraki aşamalar için yol haritası; bu sürümde yok.


---

## Sürüm 0.3.0 – Yenilikler

**Açılışta mod seçimi.** Bir PDF'e dokununca "Nasıl okumak istersin?" sayfası çıkar; iki seçenek örnek görselleriyle gösterilir:
- **Kitap** – açık kitap, gerçek sayfa çevirme, gölge ve ses.
- **PDF görüntüleyici** – kesintisiz kaydırma, çimdikle yakınlaştırma, gece teması, vurgular.

"Remember my choice" ile seçimi hatırlatabilirsin; sonradan Ayarlar → *PDF files → Open PDFs as* bölümünden *Ask me / Book / Viewer* diye değiştirilir. Okurken sağ üstteki ayar simgesi (Reading options) → *Switch to…* ile aynı yerden diğer moda geçersin. Çizgi roman (CBZ) dosyaları her zaman kitap görünümünde açılır.

**PDF görüntüleyici ve Night teması.** Siyah sayfa, yumuşak beyaz yazı; fotoğraflar kendi renginde kalır (yalnızca biraz kısılır), renkli grafikler okunur biçimde açılır. *Paper* (normal) ve *Sepia* temaları da var. Tema Reading options veya Ayarlar'dan değişir.

**Yakınlaştırma.** Kitap görünümünde ve görüntüleyicide iki parmakla yakınlaştır/uzaklaştır, tek parmakla gez, ortaya çift dokunarak yakınlaştır/geri dön. Köşedeki yüzde kutusuna dokunmak %100'e döndürür. Kitapta yakınlaşınca sayfalar daha yüksek çözünürlükte yeniden çizilir; sayfa çevirme %100'de çalışır.

**Vurgulama (highlight).** PDF görüntüleyicide bir kelimeye basılı tut, sürükleyerek seç, çıkan çubuktan renk seç (sarı/yeşil/mavi/pembe); **U** düğmesi altını çizer. Vurguya dokununca rengi değişir veya silinir. Üst çubuktaki işaretleyici simgesi tüm vurguların listesini açar; satıra dokunmak o sayfaya götürür. Vurgular kitap görünümünde de sayfaların üzerinde görünür. Vurgu *oluşturmak* şimdilik görüntüleyicide yapılır.

**Salt okuma modu.** Reading options → *Read-only mode*: tüm arayüz gizlenir; yalnızca sayfa değiştirebilirsin (kitapta sağ/sol kenara dokun veya kaydır, görüntüleyicide kenara dokun veya kaydır). Yakınlaştırma, seçme, vurgu kapalıdır. Çıkmak için köşedeki **kilit simgesine basılı tut**.

**Efai logosu.** Özet düğmesi artık sadeleştirilmiş Efai logosunu (E + yıldız) kullanır.

## Sürüm 0.4.0 – Yenilikler (Faz 1: okuma, arama, gezinme)

- **Arama (büyütec simgesi, üst çubuk):** PDF içinde tam metin arama. "Aa" büyük/küçük harf, "Whole word" tam kelime. Sonuç listesi sayfa numarası ve bağlamla gelir; sonuca dokununca sayfaya gider. Alttaki ▲ ▼ ile sonuçlar arasında gezilir. Son 8 arama geçmişte tutulur. PDF viewer'da bulunan kelimeler sayfa üzerinde turuncu işaretlenir; kitap görünümünde sadece sayfaya gidilir, kelime işaretlenmez.
- **İçindekiler, sayfalar, yer imleri:** Okuma seçenekleri > "Contents, pages & bookmarks". İçindekiler (PDF'te varsa), sayfa küçük resimleri, kendi yer imlerin ve "sayfaya git" kutusu. Sayfa etiketleri (i, ii, 1…) PDF'te varsa gösterilir.
- **Sayfa döndürme (PDF viewer):** Okuma seçenekleri > "Rotate pages". Tüm belge 90°'lik adımlarla döner, kitap başına hatırlanır. Döndürülmüşken yeni highlight eklenemez ve eski işaretler gizlenir.
- **Ekranı açık tut:** Okuma seçeneklerinde anahtar (varsayılan açık).
- Taranmış (metni olmayan) PDF'lerde arama uyarı verir; OCR sonraki sürümde.

## Sürüm 0.5.0 – Yenilikler (Faz 2: not alma sistemi)

- **Çizim araçları (PDF viewer, üst çubuktaki dalga simgesi):** Kalem, kurşun kalem, fosforlu kalem, silgi, yapışkan not, dikdörtgen, daire, çizgi, ok. Renk, kalınlık (S/M/L), saydamlık ve kesikli çizgi seçilebilir. Geri al / yinele düğmeleri var; silgiyle sürükleyip sildiklerin tek adımda geri alınır. Çizerken kaydırmak için "el" aracını seç. İki parmakla yakınlaştırma çizim araçları açıkken de çalışır.
- **Metin işaretleme:** Metni seçince renk çubuğunda vurgu, altı çizgi ve üstü çizili seçenekleri çıkar. Renkler: sarı = Önemli, yeşil = Öğrenildi, kırmızı = Dikkat, mavi = Sonra araştır. Anlamları Ayarlar > "Highlight colours" bölümünden değiştirebilirsin.
- **Yapışkan not:** Not aracıyla sayfaya dokun, yaz, renk seç. Notun simgesine dokununca düzenlenir.
- **Anotasyon listesi (kalem simgesi):** Türe ve renge göre filtre, arama, sayfa/renk/tarihe göre gruplama. Birine dokununca sayfasına gider. "Summarize highlights" işaretlediğin metinlerden telefonda özet çıkarır.
- **Dışa aktarma:** "Share as notes" notlarını metin (Markdown) olarak paylaşma menüsüne verir. "Export backup" JSON yedeği paylaşır; "Import backup" ile aynı kitaba geri yüklenir (bunun için yedeği .json dosyası olarak kaydetmen gerekir).
- Tüm işaretler kitap görünümündeki sayfalarda da görünür, ama oradan yeni işaret eklenmez.

## Sürüm 0.6.0 – Yenilikler (Faz 3: doküman yönetimi)

- **Kütüphane:** Arama kutusu, sıralama (son açılan, ad, eklenme tarihi, boyut) ve filtre çipleri (Tümü, Favoriler, kendi koleksiyonların, Son silinenler).
- **Kitap menüsü (kapağın köşesindeki ⋮):** Aç, favori, koleksiyonlar, yeniden adlandır, dosya bilgisi (boyut, sayfa, tarihler, PDF'in yazar/üretici bilgileri), dosyayı paylaş, sil.
- **Koleksiyonlar:** "+ Collection" ile oluştur, ⋮ > Collections ile kitapları içine koy. Bir kitap birden fazla koleksiyonda olabilir.
- **Çoklu seçim:** Bir kapağa basılı tut. Seçilenleri favorile, koleksiyona ekle ya da sil.
- **Son silinenler:** Silinen kitaplar 30 gün bu bölümde bekler; geri getirilebilir ya da kalıcı silinir. Kalıcı silmede işaretlerin ve yer imleri de silinir.
- **Şifreli PDF:** Şifre sorulur. Şifre hiçbir yere kaydedilmez, kitap her açılışta tekrar sorar. Şifreli kitabın kapağı boş kalır (gizlilik için küçük resim kaydedilmez).
- Not: "Dosyayı paylaş" Android'in paylaşma menüsünü kullanır (40 MB'a kadar).

## Sürüm 0.7.0 – Yenilikler (Faz 4: Efai + Groq Cloud)

- **Efai artık Groq Cloud kullanıyor (varsayılan).** Model Groq'un sunucularında çalışır, telefon sadece birkaç paragraf metin gönderir; bu yüzden telefonu yormaz. Varsayılan model küçük ve hızlı **Llama 3.1 8B Instant**; istersen Ayarlar'dan daha güçlü Llama 3.3 70B seçebilirsin.
- **Kurulum:** console.groq.com adresinden ücretsiz bir API anahtarı al (gsk_ ile başlar). Lumen > Ayarlar > Efai > Groq Cloud alanına yapıştır. Anahtar yalnızca telefonda saklanır, uygulamanın içinde hazır bir anahtar yoktur. Anahtar girilmezse Efai telefon içi özet moduna düşer.
- **Sayfa özeti ve "Explain simply":** Efai düğmesine bas; sayfanın özetini ya da yeni başlayan biri için sade anlatımını alırsın.
- **Ask about this book (kitaba soru sor):** Soruna göre kitaptan ilgili paragraflar telefonda bulunur (arama telefonda yapılır), yalnızca bunlar Groq'a gönderilir (soru başına yaklaşık 2 bin token). Cevaplar [p.N] ile sayfa gösterir; sadece gerçekten gönderilen sayfalar tıklanabilir link olur, modelin uydurduğu sayfa numaraları silinir. "Kitapta bulamadım" cevabı ve "Outside the book:" ayrımı vardır. Hazır sorular: bu sayfayı özetle, kitabı özetle, ana kavramlar, sonuçlar, sade anlat. "Explain page 15" gibi sorular o sayfayı kullanır.
- Konuşma kitap başına telefonda saklanır; çöp kutusu simgesiyle silinir. Gönder düğmesi sırasında "Stop" ile iptal, hata olursa "Try again".
- Groq ücretsiz katmanının dakikalık sınırı vardır; aşılırsa Efai bunu açıkça söyler.

## 0.7.1 – Efai anahtarı sunucuda (güvenlik)
- Groq anahtarı artık uygulamada YOK. Uygulama `https://lumen-efai-proxy-ahmetefeerz.vercel.app/api/chat` adresine bağlanır; anahtar yalnızca Vercel'de "sensitive" ortam değişkeni (`GROQ_API_KEY`) olarak durur.
- Proxy: yalnızca izinli modeller (gpt-oss-20b / 120b), en çok 30 bin karakter, en çok 700 çıktı tokeni, IP başına dakikada 20 istek, yalnızca uygulamanın origin'inden gelen istekler.
- Kaynak: `proxy_server/` klasörü. Değiştirirsen Vercel'e yeniden yükle.
- Ayarlar'da anahtar kutusu kaldırıldı; Efai kutudan çıktığı gibi çalışır.

## 0.8.0 – Okuma modu ve sesli okuma
- **Nereden açılır:** PDF açıkken "Reading options" → **Reading mode**. PDF'in kendisi değişmez; bu, metnin ekrana göre yeniden dizildiği ayrı bir görünümdür. Geri okun seni PDF'te okuduğun sayfaya götürür.
- **Yeniden akış:** Paragraflar, başlıklar, kelime bölmeleri (tire), sayfa başlığı/altbilgisi ve sayfa numaraları sayfa düzeninden *tahmin edilir*; ekranda da böyle yazar. İki sütunlu makalelerde sütunlar sırayla okunur. Sayfa sonunda bölünen paragraflar birleştirilir.
- **Belge türü önerisi:** Kitap, iki sütunlu makale, sunum, sözleşme ya da taranmış PDF algılanır ve seçenekler ekranında önerilir.
- **Ayarlar (Aa):** yazı tipi, boyut, satır aralığı, paragraf aralığı, metin genişliği, hizalama, Light/Sepia/Dark/Black/özel renk, otomatik kaydırma hızı, ses/hız/ton. Ayarlar telefonda saklanır. Okuma konumu kitap başına saklanır.
- **Otomatik kaydırma:** alttaki ok düğmesi; ekrana dokununca durur.
- **Sesli okuma:** Android'in kendi konuşma motoru (TextToSpeech) kullanılır. Oynat/duraklat, önceki/sonraki paragraf, okunan paragraf vurgulanır ve takip edilir, okurken bir paragrafa dokunursan ses oraya geçer. Dil metinden tahmin edilir (Türkçe/İngilizce vb.), istersen listeden ses seç. Ses yoksa Android ayarlarından bir TTS sesi kur.
- **Sınırlar:** Ekran kapanınca/uygulama arka plana gidince okuma bir sonraki paragrafta durabilir. Sesli komutlar, sohbet cevaplarını sesli okuma ve OCR henüz yok. Taranmış (metinsiz) PDF'lerde okuma modu yeniden akış yapamaz.

## 0.9.0 – Kitap görünümü cilası, odak modu, okuma istatistikleri
**Kitap görünümü (imza kısım)**
- Sayfa bloğu (kitabın kalınlığı): artık daha kalın ve her yaprağın kenarı kesintisiz, ince çizgi olarak görünür. Önceki sürümdeki kesik kesik çizgiler (yaprak kenarlarının pikselde kayması) giderildi. Yaprak sayısı kalınlığa göre artar. Kapağa doğru koyulaşma, kapaktan yansıyan sıcak ışık ve üstteki yaprak uçlarında lamba parıltısı eklendi.
- Kağıt ışığı: ciltte ince temas çizgisi ve geniş gölge, kıvrılan kağıdın lambayı yakalayan ince parlama çizgisi, sayfa tepesinde yumuşak parlaklık, sayfa kenarlarında hafif kararma ve en kenarda ince ışık, gölgelerde kapaktan yansıyan sıcaklık. Aynı ışık, sayfa çevrilirken de kullanılır, bu yüzden çevirme başlarken sıçrama olmaz.
- Masa ve kapak: sol üstten gelen lamba ışığı havuzu, çok katmanlı gölge (geniş, orta, ince temas gölgesi), kapak kenarında eğimli ışık ve deri doku.
- Bu değişiklikler yalnızca Android/web sürümünde; masaüstü .exe'ye dokunulmadı. Kod: `js/shaders_ext.js` (ışık ve malzeme), `js/core.js` (sayfa bloğu), `js/engine.js` (gölgeler).

**Odak modu**
- Seçenekler → **Focus mode**. 15/25/45/60 dakikalık süre seç; ekran tamamen sadeleşir, köşede küçük bir zamanlayıcı kalır. Zamanlayıcıya dokunarak duraklat, 5 dakika ekle ya da bitir. Süre dolunca mola önerilir (varsayılan 5 dk), mola bitince yeni oturum önerilir. Geri tuşu, odak sırasında seçenekleri açar.

**Okuma istatistikleri** (ana ekranda sağ üstteki grafik simgesi, ya da Seçenekler → Reading statistics)
- Bugünkü süre ve günlük hedef halkası, seri (günde en az 2 dakika gerçek okuma), bugün okunan sayfa, haftalık süre, son 14 gün grafiği, kitap bazında ilerleme, son oturumlar.
- **Bu kitap:** sayfa ısı haritası (okuma süresine göre), vurgu/not olan sayfalar sarı çerçeveli, en çok süre geçirilen, tekrar ziyaret edilen ve en çok açılan sayfalar. Bir kareye dokununca o sayfaya gidersin.
- **Dürüst ölçüm:** Süre yalnızca okurken sayılır (dokunma, kaydırma, sayfa çevirme, otomatik kaydırma, sesli okuma). 90 saniye hareketsizlik ya da ekran kapalıyken sayılmaz. Sadece sayfanın açık olması okuma sayılmaz. "Bitirildi" ifadesi ulaşılan en uzak sayfaya dayanır.
- **Gizlilik:** Her şey yalnızca telefonda tutulur. Ayarlar sekmesinden takibi kapatabilir, hedefleri değiştirebilir, tüm geçmişi (ya da tek bir kitabın geçmişini) silebilirsin. Kitapların, vurguların ve notların silinmez.

## 0.9.1 – Efai Türkçe düzeltmeleri

**Sorun:** Türkçe soru sorunca cevap gelmiyordu. Nedenleri: (1) arama Türkçe eklere ("fenerinde", "yağmuru") ve ç/ğ/ı/ö/ş/ü harflerine duyarlıydı; (2) İngilizce kitapta Türkçe soru hiçbir kelimeyle eşleşmeyip "bulamadım" hatasına düşüyordu; (3) "bu sayfa", "sayfa 3", "özetle" gibi Türkçe ifadeler tam tanınmıyordu.

**Yapılanlar**
- Kitabın dili otomatik algılanır (Türkçe/İngilizce); Türkçe kitapta kelimeler harf düzeyinde sadeleştirilir (aksan farkı yok, ek-kök ayrımı için ilk 5 harf).
- Soru ile kitabın dili farklıysa (ör. Türkçe soru, İngilizce kitap) Efai önce soruyu kitabın diline çevrilmiş anahtar kelimelere çevirir (küçük, ucuz bir istek), sonra arar.
- Hiçbir şey bulunamazsa artık hata yok: okuduğun sayfa ve kitabın genel özeti modele verilir; kitapta yoksa Türkçe "bulunamadı" der.
- Yanıt dili: Ayarlar'daki dil sabitse o, "otomatik"te sorunun dili. Sistem komutu, alıntıların başka dilde olabileceğini bilir; [p.N] atıfları korunur.
- "bu sayfayı özetle", "sayfa 3 ne anlatıyor", "2. sayfada ne var", "kitabı özetle", "ana kavramlar" gibi Türkçe kalıplar tanınır.
- Telefon dili Türkçeyse (veya Ayarlar'da Türkçe seçiliyse) sohbet ekranı Türkçe: hızlı sorular, durum mesajları, hatalar.

**Test:** Türkçe ve İngilizce örnek PDF'lerle, gerçek proxy üzerinden uçtan uca denendi (Türkçe/İngilizce sorular, kitapta olmayan soru). Gerçek telefonda ve uzun/gerçek kitaplarda cevap kalitesi ayrıca denenmeli.

## 0.10.0 – Çalışma modu ve AI çeviri

**Nasıl açılır:** PDF açıkken ⚙ (okuma seçenekleri) → **Çalışma modu**, ya da Efai penceresindeki "Çalışma modu" düğmesi. Çeviri: seçenekler → **Bu sayfayı çevir**, ya da metni seçince çıkan çubuktaki çeviri simgesi.

**Çalışma modu – nasıl düşünüldü:** "Çok güçlü model" yerine "doğru işi doğru yere" yaklaşımı. Yapay zekâ kısa tutulur, denetlenir, sonuçlar telefonda saklanır.
1. **Belge türü telefonda anlaşılır** (ücretsiz): soru bankası / ders metni / slayt / taranmış.
2. **Soru bankası PDF'i** (1. soru, A–E şıkları, "Cevap Anahtarı"): sorular ve anahtar **telefonda ayrıştırılır, yapay zekâ kullanılmaz**. Çok testli kitaplar (numaralar 1'e dönünce) ayrı "Test k" konuları olur; "Çözüm:" metinleri açıklama olarak alınır; şekil/tablo içeren sorular işaretlenir ve ilgili sayfaya götürür. Anahtarı olmayan sorular için istersen **"Yapay zekâ ile çöz"** (cevap "AI" etiketiyle gösterilir, yanlış olabilir).
3. **Ders metni/slayt**: kitap bölümlere ayrılır (içindekiler, kaynakça, sayı yığını sayfalar atılır), en bilgi dolu bölümler seçilir (tanım, kural, formül ipuçlarına göre), her bölüm için tek istekte 2–3 çoktan seçmeli soru + 2–3 bilgi kartı üretilir, 12'şer bölüm (Daha fazla soru ile devam). Model: **Hızlı 20B** veya **En kaliteli 120B**.
4. **Doğruluk denetimi (telefonda):** her öğe, kitaptan **birebir alıntı** içermek zorundadır; alıntı bölüm metninde bulunmazsa soru atılır. Ayrıca: şık sayısı/benzersizliği, "hepsi/hiçbiri", sorunun cevabı vermesi, tekrar eden sorular, yanlış dilde yazılan sorular elenir. Şıklar telefonda karıştırılır (modelin B/C eğilimi yok olur).
5. **Çalışma:** Leitner kutuları (1-3-7-16-35-80 gün), yanlışlar oturum sonunda tekrar sorulur; **Kartlar**; **Sınav** (10/20/40, isteğe bağlı süre ≈ soru başı 70 sn, sonuçta konu bazlı analiz, yanlışlar + doğru cevap + sayfa bağlantısı, "Yanlışları tekrar çöz"); konu filtresi (en zayıf konular üstte). **Sonuç kartı** (PNG) paylaşılabilir.
6. **Gizlilik/kota:** deste yalnızca telefonda (localStorage `lumen.study.<kitap>`); yapay zekâya yalnızca sorulara çevrilen bölüm gidiyor. Ücretsiz kota dolunca otomatik bekler ve devam eder.

**AI çeviri:** seçili metin veya sayfa → 14 dil, **orijinalin yanında paragraf paragraf** (asla üzerine yazmaz), Hızlı/Kaliteli, sayfa sayfa ilerleme, sayfa çevirileri önbelleğe alınır, kopyala/paylaş. Çeviri yaklaşıktır.

**Sunucu:** proxy güncellendi (uzun JSON yanıtları ve 'medium' düşünme seviyesi; dakikada 30 istek/IP). Anahtar yine yalnızca Vercel'de.

**Bilinen sınırlar:** taranmış PDF'ler için OCR yok; farklı biçimli soru bankalarında (ör. şıklar tablo/iki sütun) ayrıştırma hatalı olabilir; yapay zekâ kotası ücretsiz katmandır, çok kullanıcıda ücretli plana geçilmeli; her şey gerçek telefonda denenmeli.

---

## 0.11.0 — OCR, PDF araçları, belge analizi, alıntı kartı, Play hazırlığı

**Yeni**
- **Taranmış PDF'ler için OCR** (cihaz içinde, Tesseract; Türkçe + İngilizce). Seçenekler → "OCR". Okunan metin kitaba kaydedilir; arama, Efai, Çalışma modu ve Çeviri artık taranmış sayfalarda da çalışır.
- **PDF araçları**: sayfa çıkar / sil / böl / döndür / birleştir. Sonuç kitaplığa *yeni kitap* olarak eklenir, orijinal bozulmaz. Aralık yazımı: `1-3, 7, 10-`, `tek`, `çift`.
- **Belge analizi**: tür, dil, kelime sayısı, tahmini okuma süresi, içindekiler, anahtar kavramlar, sağlık uyarıları.
- **Alıntı kartı**: seçtiğin metinden 1080×1350 paylaşılabilir kart (Gece / Kâğıt / Aurora). Sosyal medya için tasarlandı.
- **Çalışma modu sonuç kartı** paylaşılabilir.
- **Android 16 uyumu**: targetSdk 36, kenardan kenara çizim, tahmini geri hareketi.
- **AAB** (Play Store formatı) artık APK ile birlikte üretiliyor.

**Gerçek yayın anahtarı** (Play için şart): `PLAY_STORE_GUIDE_TR.md` içindeki adımlarla `keytool` ile anahtar üret, `android/keystore.properties` dosyasına yaz, `./build_apk.sh` çalıştır. Dosya yoksa prototip anahtar kullanılır (Play'e YÜKLENMEZ).

**Bilinen sınırlar (gerçek cihazda henüz denenmedi)**
- OCR hızı/kalitesi ve bellek kullanımı telefonda; masaüstü tarayıcıda sayfa başına ≈1 sn.
- TTS arka planda durur; mola hatırlatıcısı titreşim/bildirim vermez.
- Efai ücretsiz Groq kotasına bağlı; çok kullanıcıda 429 görülebilir (uygulama bekleyip yeniden dener).
- Sütunlu / tablolu soru bankası PDF'lerinde ayrıştırma hatası olabilir.
- APK ≈ 10–11 MB (OCR dil verisi dahil).

## 0.11.1 — Üst çubuk çakışması + Okuma özeti
- **Düzeltme:** durum çubuğu (saat/pil) ile uygulama üst barının çakışması giderildi; sistem boşlukları artık uygulamanın kök görünümüne uygulanıyor.
- **Tam ekran:** Seçenekler → "Full screen" ile durum çubuğu gizlenir; ekranın üstünden kaydırınca geçici görünür.
- **Okuma özeti kartı:** Seçenekler → "Reading summary card": son 7 gün dakika/sayfa/seri/aktif gün + günlük grafik, 3 stil, paylaşılabilir PNG.
- Not: Bu düzeltmeyi gerçek telefonda ben deneyemedim; çakışma sürerse ekran görüntüsü + Android sürümünü gönder.

## 0.12.0 — Kavram haritası + Notlu PDF
- **Kavram haritası** (Seçenekler → "Concept map"): kitabın ana kavramlarını cihazda çıkarır (yapay zekâ/internet gerekmez), birlikte geçtikleri sayfalara göre bağlar ve harita çizer. Bir kavrama dokun → kitapta arar. 3 stil, PNG olarak paylaş. Çok sayfalı kitaplarda (>300 sayfa) sayfaları örnekler.
- **Notlu PDF** (PDF araçları → "Notes→PDF"): vurgu, altçizgi, üstü çizgi, çizim ve not işaretlerini yeni bir PDF'e işler; her uygulamada açılır. Döndürülmüş sayfalar atlanır; not metinleri PDF'e yazılmaz (yalnızca işaret).
- Sınırlar: kavram çıkarımı frekans tabanlı; Türkçede kökler 5 harfe indirgenir, bazen genel kelime çıkabilir. Gerçek cihazda denenmedi.

## 0.13.0 — Renkler, PDF tarayıcı, imza, harita düzenleme
- **Renkler** (Ayarlar → Colours): 12 tekli vurgu rengi (Indigo, Rose, Cherry, Wood, Aqua, Floria, Mint, Sunset, Gold, Sky, Lilac, Steel) + istediğin rengi seçtiğin "+" düğmesi. **Looks** (çok renkli temalar): Mannish, Childish (açık, şeker renkli), Woman gaze, Forest, Coffee, Paper (açık), Aurora, Cyber. Bir Look seçince uygulamanın tüm renkleri ve 3B kitabın etrafındaki oda da değişir. Seçim hatırlanır; durum çubuğu ikon rengi açık/koyu temaya uyar.
- **Belge tarayıcı** (kitaplık üst çubuğundaki tarama simgesi): kamerayla çek ya da galeriden birden çok fotoğraf seç → kenarları otomatik bulur (köşeleri sürükleyerek düzeltebilirsin), perspektifi düzeltir, gölgeyi temizler; filtreler: Belge / Renkli / Siyah-beyaz / Orijinal; döndürme; önizleme. **PDF oluştur**: sayfaları tek PDF yapar ve isteğe bağlı OCR ile **seçilebilir, aranabilir metin katmanı** ekler (Türkçe+İngilizce). Paylaş ya da Lumen'de aç.
- **İmza**: parmakla imzanı çiz (yalnızca telefonda saklanır), taranan sayfaya ya da herhangi bir PDF'e yerleştir (Seçenekler → "Sign this PDF"; yeni, imzalı kitap olarak kaydedilir). Dijital sertifikalı (hukuki e-imza) değildir; görsel imzadır.
- **Kavram haritası düzenleme** (haritada "Edit"): fikir ekle, sürükleyip taşı, adlandır, iki fikri bağla/bağı kaldır, sil; kitap başına kaydedilir.
- Sınırlar (gerçek cihazda denenmedi): kamera uygulaması/izin davranışı cihaza göre değişir; OCR süresi sayfa başına birkaç sn (telefonda daha uzun olabilir); çok eğik/ışıksız fotoğraflarda kenarı elle düzeltmek gerekebilir; döndürülmüş PDF sayfalarına imza atılamaz.

---

## 0.14.0 — Dil desteği, yatayda tam ekran, PDF karşılaştırma

**Yeni**
- **Yatayda otomatik tam ekran:** Telefon yan çevrilince durum çubuğu ve gezinme çubuğu gizlenir (kenardan kaydırınca geçici görünür).
- **Tam ekran ayarı:** Ayarlar → Ekran → "Tam ekran" ve PDF okurken Okuma seçenekleri → "Tam ekran". İkisi senkron çalışır.
- **13 dilde arayüz:** English, Türkçe, Deutsch, Français, Español, Português, Italiano, Русский, العربية (sağdan sola), 中文, 日本語, 한국어, हिन्दी. Ayarlar → Dil: "Otomatik" (telefon dili) ya da elle seçim.
- **Efai** soruyu hangi dilde sorarsanız o dilde cevap verir; Çeviri aracının varsayılan hedefi arayüz dilidir.
- **Geri dön hapı:** 2+ sayfa atlayınca "önceki sayfaya dön" düğmesi 9 sn görünür.
- **PDF karşılaştırma:** Okuma seçenekleri → "Compare": kütüphaneden ikinci PDF seçilir; benzerlik yüzdesi, "B'de yeni" ve "yalnız A'da" cümleleri listelenir, özet paylaşılır.

**Dürüst sınırlar**
- Yatay/tam ekran, durum çubuğu düzeltmesi, kamera ile tarama ve OCR hızı gerçek telefonda henüz denenmedi; sorun görürseniz bildirin.
- Çeviriler yapay zekâ ile üretildi ve arayüzün sabit metinlerini kapsar; bazı dinamik metinler İngilizce kalabilir. Arapça (RTL) düzeni gerçek cihazda kontrol edilmeli.
- Prototip anahtarıyla imzalı sürüm Play Store için değildir; gerçek yükleme anahtarınızı kullanın.

## 0.14.1
- **Tam ekranda üstteki siyah boşluk:** çentik (notch) boşluğu artık tam ekranda bırakılmıyor; içerik ekranın en üstüne kadar uzanıyor. (Gerçek telefonda denenmedi.)
- **Dil seçici:** Ana Ayarlar'ın en üstüne taşındı (önceden yanlış sayfadaydı) ve kitaplık başlığına 🌐 düğmesi eklendi.
- **Hakkında:** "yeni nesil PDF okuyucu" tanıtımı ve "Ahmet Efe Erzurum tarafından tasarlandı ve yazıldı" ifadesi; yeni metinler 13 dile çevrildi.

## 0.15.0 — Kitap görünümünde seçme ve çizme
- **Metin seçme (3D kitap):** Bir kelimeye basılı tutup sürükleyin; seçim mavi görünür, altta renk çubuğu çıkar (vurgula, altını çiz, üstünü çiz, kopyala, çevir, Efai). Taranmış (metinsiz) sayfalarda "seçilebilir metin yok" uyarısı çıkar.
- **Çizim / yazı (3D kitap):** Üst çubuktaki kalem simgesi → kalem, kurşun kalem, fosforlu, silgi, şekiller, yapışkan not. Çizimler sayfanın dokusuna işlendiği için sayfa kıvrılırken çizgi sayfayla birlikte eğilir. Çizim sırasında ‹ › düğmeleriyle sayfa çevrilir.
- **Tablet kalemi:** Kalem algılanınca parmak yalnızca yakınlaştırır/kaydırır (avuç içi çizim yapmaz); çizgiler PDF görünümüyle aynı kayıt biçimini kullanır, iki görünüm arasında birbirini görür.
- Notlarım listesi ve dışa aktarma iki görünümde de aynı. Gerçek tablette kalem basıncı henüz kullanılmıyor (sabit kalınlık).
- Dürüst sınır: kod bilgisayardaki sahte dokunmatikle test edildi; gerçek kalemle/tabletle denenmedi.

## 0.16.0 — Hazır kalıplar ve otomatik şekil
- **Hazır kalıplar:** Çizim çubuğunda ⭐ düğmesi (hem PDF hem 3D kitap görünümünde). 30 kalıp, 3 sekme:
  - **İşaretler:** onay, çarpı, yıldız, kalp, soru, önemli, oklar, bayrak, yer imi, yorum balonu.
  - **Şekiller:** üçgen, eşkenar dörtgen, beşgen, altıgen, sekizgen, artı, hedef, küme ayracı (hepsi simetrik).
  - **Düzenler:** 2×2 / 3×3 ızgara, tablo, kontrol listesi, çizgili sayfa, Cornell not düzeni, çift çerçeve, karşılaştırma (A | B), zihin haritası.
  - Kullanım: kalıbı seç → sayfaya dokun (hazır boyutta yerleşir) ya da sürükleyerek boyutunu seç. Kalem rengini/kalınlığını kullanır; silgi, geri alma, Notlarım listesi ve dışa aktarma ile uyumlu.
- **Otomatik şekil:** Çizim çubuğundaki yeni düğme açıkken elle çizilen kaba bir çizgi, daire veya dikdörtgen düzgün şekle çevrilir (fosforlu kalemde çalışmaz).
- Sınır: kalıp yerleştirdikten sonra taşıma/yeniden boyutlandırma yok; silip yeniden yerleştirin (sıradaki iş). Kodlar bilgisayarda sahte dokunmayla denendi.

## 0.17.0 — Taşıma/boyutlandırma, profesyonel tarayıcı, kamera uyumu, kalem animasyonu
- **Seç, taşı, boyutlandır:** Çizim çubuğunda yeni "seç" aracı (hem PDF hem 3D kitap). Çizime, şekle veya nota dokun → kutu + 8 tutamaç çıkar; sürükle = taşı, tutamaç = boyutlandır, kırmızı daire = sil. Geri al çalışır.
- **PDF tarayıcı (daha profesyonel):** Kâğıt boyutu kalıpları (A4, A5, Letter, Kimlik kartı, Fiş, Kare) – seçince köşeler o orana kilitlenir; **Simetrik** (karşı kenar birlikte hareket eder), **Yapış** (kenarlara/ortaya/dik açıya mıknatıs + kılavuz çizgiler), **Düzelt** (dikdörtgene çevir), büyüteç, dikey/yatay çevir ve "tüm sayfalarda aynı filtre/boyut".
- **Kamera uyumu:** Ayarlar → "Düğmeleri kameradan uzak tut" (açık) + "Ekstra üst boşluk" (0/10/20/30). Telefon çentik/kamera bilgisini bildirirse üst düğmeler otomatik kayar; bildirmezse ekstra boşluğu elle artırın.
- **Kitapta kalem düğmesi:** 3D kitap açıkken sağ altta kalem düğmesi; dokununca çizim çubuğu açılır. Çubukta sayfa ileri/geri düğmeleri var.
- **3D çizim:** Çizgiler sayfa dokusuna işlenir; sayfa kıvrılırken çizgi de sayfayla birlikte eğilir. Kalemde parlak (camsı) mürekkep ve gölge.
- **Kalem animasyonu:** Dolma kalem, kurşun kalem, fosforlu ve silgi sayfanın üstünde süzülür, çizerken sayfaya konar, gölgesi sayfada görünür. Çizim çubuğundaki ✨ düğmesinden veya Ayarlar → "Animasyonlu kalem" ile açılıp kapanır (kapalıysa en sade/hızlı).

**Dürüst sınırlar**
- Hepsi bilgisayarda sahte dokunmatik/kalemle test edildi; gerçek telefon/tablette denenmedi. Özellikle kamera uyumu cihazın bildirdiği bilgiye bağlı.
- Boyutlandırma tutamaçları kodda var, testte yalnızca taşıma doğrulandı.
- Kalem basıncı kullanılmıyor (sabit kalınlık). Animasyon düşük güçlü telefonda yavaşsa kapatın.
- Spesifikasyondaki şunlar YOK: sesli komutlar, klasör tarama, bölünmüş ekran notları, 6 sekmeli ana gezinme.
- Prototip anahtarı Play Store için değildir.

## 0.18.0 — Orijinal PDF görünümü, döndürme kilidi, ilerleme çizgisi
- **PDF görünümü varsayılan olarak orijinal renkte** açılır (siyah tema yok). Koyu ve sepya tema isteğe bağlı: okuma seçenekleri → "PDF görünümü teması".
- **Otomatik döndürme:** Uygulama artık telefonun otomatik döndürme ayarına uyar (eskiden kilitliyken de dönüyordu). Kilitliyse ekranın solunda küçük bir **döndür düğmesi** çıkar; basınca dikey/yatay arasında geçer. Otomatik döndürme açıksa düğme çıkmaz, sisteme dokunulmaz.
- **Okuma ilerleme çizgisi:** Ekranın altında ince çizgi (PDF ve 3D kitap).
- **Çeviri düzeltmeleri:** "Sayfa 1 / 3", "%50 okundu", "Tümü · 6", "4 sayfa" gibi dinamik yazılar artık çevriliyor.
- **Mağaza:** `store/listing.py` (13 dilde başlık, kısa/uzun açıklama, sürüm notu; `python3 store/listing.py` sınırları denetler ve `store/listing/` dosyalarını yazar) ve `store/shots.js` (13 dilde ekran görüntüleri → `store/shots/<dil>/`).

**Dürüst sınırlar**
- Döndür düğmesi ve kilit tespiti gerçek telefonda denenmedi (bilgisayarda simüle edildi). Telefonda bir kez deneyip bildir.
- Mağaza görselleri bilgisayardaki test tarayıcısında, örnek PDF'lerle üretildi; Efai ve sınav yanıtları gerçek yapay zekâdan geldi. Gerçek cihaz ekran görüntüsü almak istersen aynı sahneleri telefonunda çekebilirsin.
- Spesifikasyondaki sesli komutlar, klasör tarama, bölünmüş ekran notları ve 6 sekmeli ana gezinme hâlâ yok.

## 0.19.0 — Pagae (yeniden adlandırma ve son cila)

- **Ad:** Lumen → **Pagae**. Paket adı `com.ahmetefe.pagae` oldu. Bu yüzden eski Lumen kurulumunun üstüne güncelleme olmaz; **temiz kurulum** yapılır (eski uygulamayı elle silebilirsin, kitaplar/notlar taşınmaz).
- **Logo:** Mevcut amblem korundu; kitap kapağı dokulu arka plan, dikişli altın çerçeve ve gutter'dan inen mercan renkli ayraç eklendi. Adaptive ve tek renkli (monochrome) simge dahil.
- **Sor düğmesi:** Kitap açıkken sol altta, her zaman görünen "✦ Sor" hapı (kalem düğmesinin simetriği). Sohbette hazır soru çipleri zaten vardı.
- **Öneriler:** Kütüphanenin üstünde "Okumaya devam et" kartı + günlük dönen ipuçları (kalem, kalıplar, çalışma modu, tarama, tema, dil…).
- **Destek / reklam:** Ayarlar'da "Bizi destekle" bölümü ve kütüphane altında küçük "♥ Bizi destekle" bağlantısı. **Henüz reklam SDK'sı yok**; dokununca "reklamlar henüz bağlı değil" mesajı çıkar. Köprü hazır: `MainActivity.adsReady()` / `showRewardedAd()` (şu an boş), JS tarafında `Lumen.ads`.
  - AdMob bağlamak için: (1) `play-services-ads` bağımlılığı, (2) manifeste AdMob App ID meta-data, (3) UMP onay formu, (4) Data safety'de reklam kimliği beyanı + `AD_ID` izni, (5) gizlilik politikasını güncelle, (6) `adsReady()`'i true yapıp ödüllü reklam sonunda `Lumen.ads._done(true)` çağır.
- Başlıktaki marka yazısı çevrilmez; dar ekranda taşma düzeltildi.

**Dürüst sınırlar:** Gerçek cihazda döndürme/çentik/kalem davranışı ve yeni simge launcher'da henüz test edilmedi (tarayıcıda kontrol edildi). Önceki istekte konuşulan "alan ekran görüntüsü, kenara dokunarak sayfa çevirme, otomatik kenar kırpma" gibi ek PDF özellikleri bu sürümde **yapılmadı**.

## 0.20.0 — Pagae

- **Ad:** Page Synth → **Pagae**. Paket adı `com.ahmetefe.pagae` (yine temiz kurulum gerekir; Play'e ilk yüklemeden önce son kez değişti).
- **Logo:** Gönderdiğin görsel birebir kullanıldı; beyaz kenarlar ve gölge temizlendi, lacivert zemin kenarlara kadar uzatıldı, 2048 px'e büyütülüp keskinleştirildi. Yuvarlak/kare/oval launcher maskelerinde kitap kesilmesin diye adaptive simgede güvenli alana yerleştirildi; Android 13+ tema simgesi (tek renk) de var.
- **Ana sayfa üst bar:** Sol üstte profil resmi (dokununca Profil: fotoğraf, ad, kitap/biten/okunan sayfa sayısı, Okuma istatistikleri, Dil, Ayarlar, Bizi destekle). Ortada tarama ikonlu arama çubuğu, sağda Ayarlar. Logo ve isim ana sayfadan kaldırıldı. Ad ve fotoğraf sadece telefonda tutulur.
- **Yüzen düğmeler (Efai/Sor, kalem, döndür):** Basılı tutup sürükle; bırakınca en yakın kenara yapışır ve yeri hatırlanır. Kısa dokunuş normal çalışır. Okuma seçenekleri → "Yüzen düğmeler → Sıfırla".
- **Döndürme düğmesi Android gibi:** Sadece otomatik döndürme kapalıyken VE telefonu yan çevirdiğinde 6 sn görünür (nabız efektiyle). Dokununca ekran telefonun tutuluş yönüne döner (sola/sağa yatık ayrımı dahil). Otomatik döndürme açıkken hiç görünmez.
- **Ses tuşlarıyla sayfa çevirme** (Okuma seçenekleri, varsayılan kapalı): ses kısma = sonraki, ses açma = önceki; sadece kitap açıkken.

**Dürüst sınırlar:** Sensörle döndürme önerisi ve ses tuşları gerçek telefonda test edilmedi (tarayıcıda simüle edildi). Sürükleme gerçek dokunmatik olaylarıyla (CDP) test edildi.

## 0.21.0 — Play iç test sürümü

- **Karşılama rehberi:** İlk açılışta (kütüphane boşken) 10 sayfalık resimli rehber, telefonun diline göre (13 dil) PDF olarak açılır. Düz görünüm, orijinal renk. Bir daha kendiliğinden açılmaz; Profil → "Karşılama rehberi" ile tekrar açılır, kitaplıkta da kalır.
- **Gerçek yükleme anahtarı:** `pagae-upload.jks` (şifre `PAGAE_ANAHTAR_BILGISI.txt` içinde). Bu sürümün APK/AAB'si bununla imzalı; eski deneme anahtarı artık kullanılmıyor. Play'e ilk yüklemede **Play Uygulama İmzalama**'yı açık bırak.
- **Play Console'a yükleme:** Test → Dahili test → Yeni sürüm → `Pagae-0.21.0.aab` yükle → test kullanıcılarını (e-posta listesi) ekle → bağlantıyı paylaş. Önce Gizlilik Politikası, Veri güvenliği ve içerik derecelendirme formlarını doldurman gerekir (`PLAY_STORE_GUIDE_TR.md`).
- **Sürüm:** versionCode 25, versionName 0.21.0. Her yeni yüklemede versionCode artmalı.

**Dürüst sınırlar:** Gerçek telefonda döndürme önerisi, ses tuşları, sürükleme ve çentik davranışı tarayıcıda simüle edildi, cihazda denenmedi: iç testte bunlara bak. Reklam SDK'sı yok (Bizi destekle şimdilik bilgi mesajı gösterir). Rehberin çevirileri yapay zekâ ile üretildi, ana dili konuşan biri gözden geçirmeli. Mağaza ekran görüntülerinin çoğu eski sürümden.

## 0.22.0
- Çalışma modu test ağırlıklı: önce "Test çöz", sonra sınav / tekrar / kartlar.
- PDF açıkken üst çubukta ayrı Çalışma modu butonu.
- Karşılama rehberi artık diğer PDF'ler gibi "Kitap mı / PDF görüntüleyici mi" diye sorar.
- Tema adları: Midnight, Candy, Blossom. İlk açılışta renkli Aurora görünümü.
- Play'e yüklerken versionCode 26.

## 0.23.0 (ilk güncelleme)
- "Birlikte aç" listesinde Pagae çıksın diye PDF filtreleri yenilendi (düz application/pdf, content/file/http(s), .pdf uzantılı octet-stream, Paylaş > Pagae).
- Android bir uygulamanın kendini varsayılan yapmasına izin vermez ve listedeki sırayı uygulama belirleyemez. Bu yüzden ilk PDF'inden sonra "Pagae PDF uygulaman olsun mu?" penceresi çıkar, "Ayarları aç" telefonun varsayılan uygulamalar ekranına götürür. Ayarlar > "Varsayılan PDF uygulaması" satırından tekrar açılır.
- Telefonda: Dosyalar'dan bir PDF'e dokun, Pagae'yi seç, "Her zaman"a bas. Sonra hep Pagae açılır.
- Hata düzeltme: ses seviyesi ayarı ile ses tuşuyla sayfa çevirme aynı kimliği paylaşıyordu, ayrıldı.
- Play'e yüklerken versionCode 27.

## 1.0.0 (tam sürüm)
Yeni: çift dokunuşla tam ekran, Görünüm ve yakınlaştırma (genişliğe/sayfaya sığdır, gerçek boyut, % kaydırıcı, sürekli / tek sayfa / çift sayfa + kapak), PDF düzenleyici (metin kutusu: yazı tipi, boyut, kalın/italik/altı çizili, renk, hizalama, taşıma, boyutlandırma, döndürme; resim ekleme; imza; boş sayfa ekleme; sayfa taşıma; PDF olarak dışa aktarma), 8 kâğıt teması (Night Black, Dark Charcoal ve OLED Black dahil) + metin rengi, parlaklık, doku, sayfa çevirme hızı, animasyonlu ilk açılış turu ve ilk kullanımda çıkan ipuçları, Ayarlar'da erişilebilirlik (hareketi azalt, büyük yazı, yüksek kontrast), klavye kısayolları (+ - 0 F [ ]).
Derleme: R8 açık (kod küçültme, optimizasyon, karartma, kaynak küçültme). classes.dex 800 KB → 72 KB, sınıf sayısı 1528 → 192. Play Console'a AAB ile birlikte mapping.txt otomatik gider.
Play'e yüklerken versionCode 28.


## 1.1.0 (versionCode 29) — pdfcraft'tan esinlenen PDF editör araçları

pdfcraft (github.com/storytold/pdfcraft, MIT veya Apache-2.0) Rust/WASM olduğu için kod kopyalanmadı; özellikler pdf-lib/pdf.js ile yeniden yazıldı. Ayarlar > PDF araçları içinde yeni sekmeler:

- **Sayfa ekle**: başka bir PDF'den (istediğin sayfaları) bu kitabın içinde seçtiğin yere ekler.
- **Şuradan böl**: "5, 12" yazarsan 1-5, 6-12 ve kalan parçalar olur.
- **Özellikler**: başlık, yazar, konu, anahtar kelime düzenleme; yazı tipleri ve ek sayısı görünür.
- **Temizle**: üstveri/XMP, gömülü dosyalar, betikler, yorumlar, bağlantılar, yer imleri.
- **Karart**: yazdığın kelime ya da kalıp (e-posta, telefon, 11 haneli no, IBAN) bulunur, kara kutu çizilir, eşleşen sayfa resme çevrilir (metin gerçekten silinir). Metin katmanı olmayan taranmış sayfalarda çalışmaz; iki satıra bölünmüş kelimeler kaçabilir, sonucu kontrol et.
- **Form doldur**: metin, onay kutusu, açılır liste, seçenek; Türkçe karakter destekli; istersen düzleştirir.
- **Ekler**: PDF'in içine gömülü dosyaları kaydet/paylaş.
- **Birleştir** artık her kaynak için bir yer imi ekler (kitapta yer imi yoksa).

Yapılmayanlar: şifre koyma (AES), dijital imza, katman aç/kapat, çok belgeli sekmeler, komut paleti, erişilebilirlik denetleyicisi, yazdırma, mevcut PDF metnini değiştirme.

## 1.2.0 (versionCode 30) — Faz 0 (güvenlik ve veri) + Faz 1 (okuyucu ve EFAI)

**Güvenlik ve veri (Faz 0)**
- WebView kilitlendi: uygulamanın içinde yalnızca kendi sayfalarımız açılır; web bağlantıları telefonun tarayıcısında açılır (`shouldOverrideUrlLoading`, `openUrl` köprüsü, `window.open` yönlendirmesi). Böylece `LumenNative` köprüsü başka bir siteye açılmaz.
- "Birlikte aç / Paylaş" ile gelen dosya artık ayrı bir iş parçacığında kopyalanıyor (büyük PDF'de donma/ANR riski kalktı). Her dosya ayrı adla kopyalanır, 1 saatten eski kopyalar silinir.
- Notlar, vurgular, OCR metni, desteler, sohbet geçmişi, çeviri önbelleği ve imzalar localStorage'dan IndexedDB'ye (`pagae-kv`) taşındı. İlk açılışta eski veriler kopyalanır, yedeği IndexedDB'de tutulur, sonra localStorage'dan silinir. Kayıt başarısız olursa kullanıcı uyarılır (artık sessiz kayıp yok).
- Android bulut yedeği ve cihazdan cihaza aktarım kapatıldı (`allowBackup=false`, `data_extraction_rules.xml`). Yerine **Ayarlar > Kütüphanen > Kütüphaneyi dışa aktar / Yedeği içe aktar** (zip; kitap dosyaları isteğe bağlı).
- Büyük dosya paylaşımı parça parça (768 KB) yapılıyor; 40 MB sınırı kalktı. **Yazdır** eklendi (kütüphane menüsü ve okuma ayarları).
- EFAI proxy'si: kurulum kimliği (rastgele, kişiye bağlı değil), dakika/gün sınırları, günlük toplam bütçe (`DAILY_LIMIT=4000`), görüntü yalnızca görsel modele (`qwen/qwen3.8-27b`), en çok 2 resim. Eski uygulama sürümleri kimliksiz de çalışır.
- Proje git deposu oldu; eski APK/AAB'ler projeden çıkarıldı (`/home/claude/pagae_builds_archive`). Testler: `node tests/run.js` (arayüz, 19 test) ve `node tests/proxy.test.js` (proxy, 9 test).

**Okuyucu ve EFAI (Faz 1)**
- Okuma seçenekleri düğmesi artık **Okuma ayarları** panelini açar: hızlı eylemler (tam ekran, kitap/PDF geçişi, ara, içindekiler, okuma modu, paylaş, yazdır, döndür), görünüm (8 kağıt, parlaklık, düzen, sığdırma), gezinme (ekran açık, ses tuşları, sayfa sesi, çift dokunma: tam ekran / yakınlaştır / hiçbir şey), gelişmiş (eski tüm araçlar listesi). **"Yalnız bu belge"** seçilirse kağıt, düzen, çift dokunma ve kitap/PDF modu yalnızca o kitap için saklanır.
- Tek tema sistemi: Ayarlar'daki Orijinal/Gece/Sepya artık kağıt seçimini değiştirir (iki ayrı sistem birbirini ezmiyor).
- **EFAI paneli**: üstteki EFAI düğmesi, yüzen düğme ve metin seçim çubuğundaki yeni EFAI düğmesi aynı paneli açar. Bağlam çipleri: Seçim / Bu sayfa / Sayfa aralığı (en çok 30) / Tüm belge. Eylem grupları: Anla (Açıkla, Sadeleştir, Özetle, Örnek ver, Çevir), Analiz (Görseli analiz et, Grafiği yorumla, Tabloyu açıkla, Formülü açıkla, Önemli bilgiler), Çalış (Test, Kartlar, Ana kavramlar, Tekrar notu, Çalışma modu). Yanıtlarda sayfa atıfları tıklanabilir.
- **Görsel analiz**: sayfanın resmi görsel modele gider (Groq `qwen/qwen3.8-27b`; Claude seçiliyse Claude). Taranmış sayfalar, grafikler, tablolar için.
- **Tek seferlik onay**: buluta ilk istekte ne gönderileceğini anlatan ekran çıkar. "Telefonda kalsın" denirse EFAI cihaz moduna geçer, hiçbir şey gönderilmez.
- **Kalıcı sayfa metni**: kitabın metni bir kez okunup saklanır; sonraki sorular kitabı yeniden okumaz. OCR yapılınca önbellek yenilenir.
- **EFAI görünümü** (Ayarlar): 7 hazır avatar (Klasik, Sade, Sevimli, Profesyonel, Kıvılcım, Kitap, Baykuş) + kendi resmin; yüzen düğmeyi gizle; sol/sağ.
- **PDF bağlantıları** tıklanabilir: içindekiler ve iç bağlantılar sayfaya gider, web bağlantıları tarayıcıda açılır.

## 1.3.0 (versionCode 31) — Faz 2, 3, 4, 5 + tanıtım turunda kaydırma

**Tanıtım turu**: sayfalar parmakla kaydırılarak geçiliyor (sayfa parmağı izler, hızlı fiske de çalışır, ilk ve son sayfada yaylanır), noktalara dokunarak atlanıyor, sol üstte "3 / 10" sayacı, ilk sayfalarda "Kaydırarak geçebilirsin" ipucu. Çipin üzerinden başlayan kaydırma çipi yanlışlıkla değiştirmez.

**Faz 2 – EFAI zekâsı**
- **Bölüm** bağlamı: PDF'in içindekilerinden bölüm seçilir; EFAI yalnızca o bölümün sayfalarını okur (uzun bölümde ilk 30 sayfa).
- **Birden çok kitap**: en çok 5 dosya seçilir (PDF, Word, PowerPoint, Excel). Her birinden soruya uyan bölümler telefonda bulunur, yalnızca onlar gönderilir. Eylemler: Karşılaştır, Ortak konular, Çelişkiler, Birleşik özet, Karşılaştırma tablosu, Hepsinden çalışma notu. Yanıttaki "Kitap adı, s.14" bağlantıları o kitabı o sayfada açar; uydurma atıflar gösterilmez.
- **Hangi sayfalarda?**: bir konu yazınca geçtiği sayfalar telefonda listelenir (yapay zekâ kullanmaz).

**Faz 3 – Çalışma platformu**
- Soru türleri: çoktan seçmeli, doğru/yanlış, kısa cevap, kart (istediğin kadarını seç). Zorluk: kolay / orta / zor. "Yalnızca bu sayfalar" ile sayfa aralığından soru.
- Kısa cevaplar telefonda anahtar kelimeyle denetlenir, sonra kendin puanlarsın.
- **Kendi kartını ekle** (ön/arka yüz, konu, kaynak sayfa) ve EFAI panelindeki "Kartlar" yanıtını tek dokunuşla desteye kaydet.
- **İlerleme ekranı**: oturum sayısı, doğru oranı, toplam dakika, gün serisi, son 14 oturumun grafiği, zayıf konular, tekrarlanan hatalar ("Bunları çalış"), öneri, tüm destelerin listesi.

**Faz 4 – Belgeler**
- **Word (.docx)**: okunur görünüm (başlıklar, listeler, resimler, tablolar), arama, metin seçip EFAI'ye sorma, **metni düzenleme** (değişiklikler "PDF olarak kaydet" ile saklanır; orijinal .docx değişmez), PDF'ye dönüştürme (sadeleştirilmiş düzen).
- **Excel (.xlsx)**: sayfa sekmeleri, değerler, tarihler, hücre arama, CSV olarak paylaşma, EFAI'ye "tabloyu açıkla". Formüller son kaydedilmiş değerini gösterir; düzenleme yok.
- **PowerPoint (.pptx)**: slaytlar yaklaşık görünümle (metin kutuları, resimler, yerleşim), **sunum modu** (tam ekran, dokun/kaydır), PDF'ye dönüştürme.
- Eski .doc/.xls/.ppt için açık uyarı. "Birlikte aç" listesine Word/Excel/PowerPoint eklendi.
- PDF araçlarına: **Resme çevir** (zip), **Metne çevir** (.txt), **Küçült** (fotoğrafları yeniden sıkıştırır, metin seçilebilir kalır).

**Faz 5 – Ekosistem**
- **Alt gezinme**: Ana sayfa / Kütüphane / Efai / Çalışma / Profil. Kütüphane eskisi gibi.
- **Ana sayfa**: okumaya devam et, bugünkü tekrar sayısı, çalışma alanları, son eklenenler.
- **Çalışma alanları**: koleksiyonlar artık çalışma alanı; üstte alan çubuğu ("Efai'ye sor" = alandaki dosyaların hepsine, "Çalış" = alanın desteleri).
- **Tablet**: 840 px üstünde alt çubuk sol kenar çubuğuna dönüşür, paneller ortada açılır, ızgaralar genişler.
- Senkronizasyon yapılmadı (hesap ve sunucu gerektirir; ayrı karar).

## 2.0.0 (versionCode 32) — Kapanabilen ciltli kitap, yeni grafikler, sadeleşen arayüz, "Bildir"

**Kitap (3B okuma modu)**
- Kitap artık **kapağı kapalı** açılır, yaklaşık 1,5 saniye sonra kapak sırtından dönerek kendiliğinden açılır. Kapalıyken dokunmak da açar.
- İlk sayfada geri gidersen kitap **ön kapağına**, son sayfada ileri gidersen **arka kapağına** kapanır. Okuma ayarlarındaki **"Kitabı kapat"** kutucuğu her yerden kapatır (ortadaysan kısa bir geçişle).
- Ön kapak: deri dokulu cilt, altın yaldızlı çerçeve, Pagae logosu ve kitabın adı. Renk her kitap için kimliğinden seçilir (5 deri tonu).
- Arka kapak: logo, **"Ahmet Efe tarafından yapılmıştır"**, "Sayfa sayfa, özenle tasarlandı ve geliştirildi." ve sürüm.
- Işık: kabartma (bump) aydınlatma, altın yaldızda parlama, ortam yansıması (okuma odası resmi seçiliyse onu yansıtır), açılışta kapağın üzerinden geçen ışık süpürmesi. **Telefonu eğince ışık kapağın üzerinde gezer** (kapatılabilir).
- Masada sayfaların yumuşak **yansıması** (kapatılabilir).
- **MSAA 4x** kenar yumuşatma (WebGL bağlamından; cihaz desteklemiyorsa sistem kendisi kapatır) + yeni **Ultra** kalite: High'ın her şeyi, üstüne ~1,4 kat çözünürlükte çizim (süper örnekleme, en çok ~9,5 MP). Telefon yavaş kalırsa önce bu ek çözünürlük, sonra kalite kendiliğinden düşer.
- Ayarlar (okuma ayarları paneli, yalnız kitap modunda): Kitap kapağı · Masa yansıması · Işık telefonu izlesin. "Hareketi azalt" açıkken kapak dönmez, kısa geçiş kullanılır.

**Arayüz**
- Tüm alt paneller yumuşak kayarak açılır; Ana sayfa / Çalışma / belge görünümü yumuşak belirir; düğmelerde basma tepkisi. "Hareketi azalt" bunları kapatır. Hiçbir ekran veya özellik kaldırılmadı.

**Efai**
- Her yapay zekâ cevabının altında **"Bildir"** (Google Play'in üretken yapay zekâ kuralı). Dört neden: yanlış/uydurma, zararlı, saldırgan, diğer.
  Gönderilen: neden + cevabın ilk 600 karakteri + sürüm + anonim kurulum kimliği. **Belge ve soru gönderilmez.** Sunucuya ulaşılamazsa telefonda bekler, sonraki bildirimde gider.
- Metin sorularında akıl yürütme düzeyi varsayılan olarak **düşük** (daha hızlı ve ucuz cevap; "derin" isteyen akışlar yine orta düzeyi ister).

**Senin yapman gerekenler (bu sürüm için)**
1. Vercel'de `proxy_server` klasörünü yeniden dağıt (içinde yeni `api/report.js` var) ve **Production'a yükselt**. Bunu yapmazsan "Bildir" çalışır görünür ama bildirimler telefonda bekler; Play incelemesinden önce yapılmalı.
   Bildirimleri okumak için: Vercel → proje → Logs → `PAGAE_REPORT` ara.
2. Play Console → Uygulama içeriği → **Veri güvenliği**: "Uygulama etkinliği / diğer kullanıcı içeriği" altında bildirilen cevap metnini ve cihaz/kurulum kimliğini beyan et. Gizlilik politikasına bir satır ekle: "Bir cevabı bildirdiğinde neden ve cevabın ilk bölümü geliştiriciye gönderilir."
3. `Pagae-2.0.0.aab` dosyasını yükle (versionCode 32).

**Dürüst sınırlar**
- Bu sürüm de **gerçek telefonda denenmedi**; testler masaüstü Chromium'da yazılım (SwiftShader) çizimiyle yapıldı. Kapak animasyonunun akıcılığı, Ultra'nın ısınma/pil etkisi ve eğim sensörü gerçek cihazda görülmeli. Kasarsa: kalite High/Normal, yansıma ve kapak ayarlardan kapatılabilir.
- Yansımalar gerçek zamanlı ışın izleme değil; kapakta ortam haritası + masa üstünde ayna kopyası tekniğidir.
- Eğimle ışık, Android WebView'ın `deviceorientation` olayına bağlı; sensörü olmayan cihazda ışık sabit kalır.
- iOS paketi yok: `.ipa` üretmek için Mac + Xcode + Apple Developer hesabı gerekir; bu ortamda derlenemez.

## 2.1.0 (versionCode 33) — Kesintisiz kapak açılışı, gerçek Ultra, güvenilir PDF ekleme

**Kapaktan ilk sayfaya tek sürekli hareket**
- Neden kopuk görünüyordu: açılış boyunca kitap keskin köşeli düz dörtgenlerle çiziliyor, animasyon bitince tek karede yuvarlak köşeli, sırtta kavisli, kenarları yelpaze gibi açılan "okuma" çizimine geçiliyordu.
- Şimdi: kapalı kitap, açılan kitap ve açık kitap **aynı geometriyle** çizilir. Sayfa kavisi (kapalıyken düz, açıldıkça artar), köşe yarıçapı, sayfa yığını, cilt tahtasının kenar payları, gölgeler ve sırt gölgesi tek bir ilerleme değeriyle sürekli değişir. Kapağın iç yüzü, üstündeki ince sayfa yığını ve ilk sayfa kapakla birlikte döner; cilt tahtasının iki yarısı ek yeri olmadan birleşir.
- Ölçüm (masaüstü testi): animasyonun son karesi ile okuma karesi arasında değişen piksel oranı %0,4'ün altında (testte otomatik denetleniyor).

**Grafik kalitesi**
- Ultra'nın "bu GPU'da kullanılamıyor" görünmesinin nedeni bir hataydı: Ultra içeride High profiliyle çalışıyor, ayar ekranı da "etkin profil seçilenden farklı" görünce her cihazda bu notu yazıyordu. Cihaz listesi ya da GPU denetimi yoktu. Düzeltildi; Ultra artık kendi profili (daha sık sayfa ağı, daha derin gölge, ekran çözünürlüğünün üstünde çizim).
- Düzeyler: **Otomatik · Pil tasarrufu · Dengeli · Yüksek · Ultra**. Her biri gerçekten bir şeyi değiştirir (kıvrım profili, piksel sayısı, masa yansıması, telefonu izleyen ışık). Otomatik; bellek, çekirdek sayısı ve GPU sınırlarına bakar, cihaz adına değil.
- Seçimin altında **"Şu an çalışan: …"** satırı: etkin profil, çizim boyutu, MSAA ve varsa geri düşen efekt ile nedeni.
- Sayfa çevirme yavaşlarsa önce piksel sayısı kademeli azalır, en son kıvrım sadeleşir. **Seçimin değiştirilmez.** Telefon ısınınca (Android termal durumu ≥ 3) ek çözünürlük soğuyana kadar duraklar.
- Aynı seçici artık okuma ayarları panelinde de var (kitaptan çıkmadan, anında).
- Yeni: **Kapak malzemesi** (Deri / Mat / Parlak) ve **Parlaklık** kaydırıcısı.
- Eğim ışığı: sensör artık filtreli (ölü bölge + yumuşatma), açık kitapta sayfa ışığına da hafifçe yansır, telefon sabitken çizim durur, kitap kapalıyken sensör dinlenmez. Düz kâğıtta parlaklık değişmez; metin kontrastı aynı kalır.
- **Tanılama paneli:** Ayarlar → Hakkında'da sürüm yazısına **5 kez dokun**. GPU, çizim boyutu, MSAA, kare süreleri (ortalama / medyan / p95 / en kötü), bellek, termal durum ve geri düşüşler. "Kopyala" ile bana gönderebilirsin.

**Kapak yazısı**
- Başlık artık ölçülerek sığdırılır: önce satırlara bölünür, sonra orantılı küçülür, en son çok uzun kelimeler bölünür; hiçbir zaman yatay sıkıştırılmaz. Çince/Japonca/Korece karakter arasından bölünür, Arapça sağdan sola yazılır, dosya adlarındaki alt çizgiler boşluk sayılır. Satırlar dengelenir.

**PDF ekleme ve "0 KB"**
- Neden: boyut, dosya sağlayıcının bildirdiği meta veriden alınıyordu (bulut sürücüleri ve sohbet uygulamaları "bilinmiyor" diyebilir) ve dosya okunup doğrulanmadan kitaplığa yazılıyordu.
- Şimdi: sağlayıcı boyutu bilmiyorsa dosya önce akışla uygulamanın önbelleğine kopyalanır (önce `.part`, tamamlanınca yeniden adlandırılır). Dosya okunur, türü doğrulanır, kaydedilir ve **geri okunarak** denetlenir; yarım dosya kitaplığa girmez. Boyut = gerçekten okunan bayt sayısı; bilinmiyorsa "Bilinmiyor" yazar, asla 0 KB değil.
- Ayrı mesajlar: boş dosya, okunamıyor, şu an kullanılamıyor, izin yok, eksik kopya, bozuk PDF, kitaplıktaki dosyası kayıp.
- Eski sürümlerde yarım eklenmiş kitaplar: açmayı denediğinde "dosyası eksik ya da boş; kaldırıp yeniden ekle" der. Kurtarılamazlar, çünkü baytlar hiç kaydedilmemiş.
- **Veritabanı:** kitabın baytları artık kayıttan ayrı bir depoda. Okuma konumu kaydedilirken PDF yeniden yazılmıyor. Eski kitaplar toplu taşınmaz; her biri bir sonraki kaydında kendiliğinden taşınır (dolu diskte kitaplık bozulmasın diye).

**Dürüst sınırlar**
- Gerçek cihazda (Xiaomi 17 dahil) **denenmedi**. Kare süresi, ısınma ve pil rakamlarım yok; bunları tanılama panelinden senin göndereceğin değerlerle görebiliriz. 90/120 Hz davranışı da cihazda doğrulanmalı.
- Sağlayıcının boyut bildirmediği dosyalar için yazdığım kopyalama yolu ve yeni `deviceInfo` köprüsü yalnızca derlendi; Android üzerinde çalıştırılmadı.
- MSAA düzeyi WebView'ın verdiği kadardır (testte 4x); ön ayara göre değiştirilemiyor.
- Sayfa çevirme kıvrımının kendisine dokunulmadı (mevcut ağ deformasyonu ve hareketli gölgeleri korunuyor); bu turda ek gölge türü eklenmedi.
- Yansımalar ışın izleme değil; ortam haritası + ayna kopyası.
- EFAI (taranmış PDF / kaynak sayfa bağlantıları) ve genel tasarım sistemi gözden geçirmesi bu sürümde yok.

## 2.1.1 (versionCode 34) — Ultra'da 120 Hz takılması

Gerçek cihaz ölçümü (Xiaomi 2602DPT53G, Mali-G720 MC8, 120 Hz, Android 16):
- **Yüksek** (1170×2352): medyan 8,3 ms, p95 8,4 ms, 240 karede 4 geç. Kusursuz 120 Hz.
- **Ultra** (1561×3136): medyan 8,4 ms, p95 25,0 ms, 240 karede 94 geç. Kare hızı 120/60/40 arasında gidip geliyordu.

Neden: otomatik hafifletme eşiği 34 ms'ye (30 kare/sn altı) sabitti; 120 Hz ekranda kaçan kareleri hiç görmüyordu.

Düzeltme: eşik artık ekranın **gerçekten verdiği** kare süresine göre ölçülüyor (120 Hz'de 8,3 ms, 60 Hz'de 16,7 ms). Sayfa çevirirken 60 karelik pencerede karelerin beşte birinden fazlası geç kalırsa çizim çözünürlüğü bir kademe düşer (1 → 0,9 → 0,82 → 0,74 → 0,66 → 0,6); akıcı olunca durur. Seçim Ultra kalır, Ultra'nın ağı ve gölgeleri kalır. Öğrenilen kademe sonraki kitaplarda hatırlanır; kalite düğmesine elle bastığında sıfırlanır ve yeniden ölçülür. Kıvrımın sadeleşmesi yalnızca eskisi gibi gerçekten yavaş (30 kare/sn altı) cihazlarda olur. Tanılama paneline "Frame budget" satırı eklendi.

Sınır: bu düzeltmenin kendisi cihazda henüz ölçülmedi; Ultra'da birkaç sayfa çevirdikten sonra tanılama çıktısı beklenen sonucu (daha düşük çizim boyutu, p95 ≈ 8–9 ms) göstermeli.

## v1.0 (versionCode 35) — İlk tam sürüm

Bu sürüm, 2.1.1'in üzerine gelen son rötuşlarla **"1.0"** adını taşır. Play Console sürüm **adına** değil **versionCode**'a bakar; 35 > 34 olduğu için yükleme sorunsuzdur (ad geriye gitmiş görünür, bu serbesttir).

**Kitap modeli**
- **Sayfa yığını kâğıt rengini izler:** Sıcak, Sepya, Gri, Gece, Kömür, OLED kâğıt seçilince kitabın kenarlarındaki yığın da o tona döner.
- **Eğimli kenar:** yığın artık dik bir duvar değil; alttaki yapraklar daha dışarı çıkar, eğim hafif yuvarlaktır, yapraklar küçük formalar (dikiş demetleri) halinde durur.
- **Alt ve üst:** yukarıdan bakışa uygun olarak yalnızca ince bir şerit (alt sayfa kenarı ve cilt payı küçültüldü, kaldırılmadı).
- **Sayfa kavisi** biraz artırıldı (sırttan yükselip kenara doğru inen yay).
- **Ciltçi ayrıntıları:** sırtın altından sarkan kısa ipek ayraç ve üstte küçük şiraze; kapak özelliği açıkken görünür.

**Efai**
- **Yeni Efai işareti:** tek çizgide çizilmiş, açık kitabın kenarını andıran bir "E" ve dört köşeli yıldız. Her yerde (düğmeler, paneller, "Sor" hapı) aynı işaret.
- **Efai'nin görünümü:** Ayarlar → Efai'de beş renk stili (Aurora, Gün batımı, Orman, Okyanus, İnci).
- **Taranmış sayfalar:** "Bu sayfa" bağlamında soru sorduğunda sayfada metin katmanı yoksa (tarama, fotoğraf) Efai artık "metin yok" demek yerine sayfaya **resim olarak** bakıp yanıtlar (bulut gerekir; "Telefonda" modunda eski uyarı sürer).
- Efai düşünürken paneldeki işaret hafifçe nabız atar ("Hareketi azalt" kapatır).

**Dürüst sınırlar**
- Bu sürümdeki model değişiklikleri (eğimli yığın, kavis, ayraç) ve Efai eklemeleri gerçek cihazda **denenmedi**; masaüstü testlerinden ve ekran görüntülerinden geçti.
- 2.1.1'deki 120 Hz düzeltmesi de hâlâ cihaz ölçümü bekliyor (Ultra'da birkaç sayfa çevir → tanılama çıktısı).
- Referans görseldeki kitap ciltsiz (softcover) bir modeldir; Pagae'nin kitabı sert kapaklı kalıyor. Alınanlar: eğimli sayfa kenarı, sayfa yayı, alt/üstte ince şerit, yumuşak zemin gölgesi.
- Sayfa çevirme kıvrımının kendisi, ML Kit OCR ve AI Gateway bu sürümde de değişmedi/yok. iOS paketi yok.

## v1.0 — yayın derlemesi (versionCode 36)

Önceki v1.0 (35) üzerine, yayın öncesi son değişiklikler. Play'e **bu** dosyayı yükle: `Pagae-1.0.aab` (versionCode 36).

- **Efai işareti senin logondan:** gümüş halka, mavi yörünge ve dört köşeli yıldız. Düğmelerde, panellerde, "Sor" hapında ve Efai görünüm seçeneklerinde (yörüngenin rengi değişir) aynı işaret.
- **Karşılama turu yeniden yazıldı:** "çift dokun tam ekran" gibi sıradan sayfalar kalktı. Yeni sayfalar: kapaklı gerçek kitap · Efai kitabından yanıtlar · okuduğunu çalışmaya çevir · Word/Excel/PowerPoint · PDF düzenle ve dönüştür · göze uygun kâğıt · sayfada kalan notlar · alttaki hızlı PDF görüntüleyici. Tur görselleri güncel uygulamadan alındı.
- **İlk açılış ipuçları** da değişti: "çift dokun" ipucu yerine Efai'yi ve okuma ayarlarını gösteren ipuçları; bir panel açıkken ipucu çıkmaz.
- **Dar telefonlarda** okuyucunun üst çubuğunda kitap adı artık sığıyor (eskiden "K.." olarak kesiliyordu).
- **Çalış sekmesinden desteye girme:** kitabın gerçekten açılması bekleniyor (sabit 0,7 sn yerine); yavaş telefonda ya da büyük dosyada çalışma paneli artık kaçmıyor.

**Mağaza görselleri** (gerçek uygulamadan): `pagae_store_1…6.png` (1080×1920), `pagae_feature_graphic.png` (1024×500). Reklam videosu için `PAGAE_HIGGSFIELD_REKLAM_PAKETI.md`.

**Dürüst sınırlar:** bu derlemedeki değişiklikler gerçek cihazda denenmedi. Mağaza görselleri masaüstünde yazılım çizimiyle 720×1280 alınıp büyütüldü; telefondan alınmış ekran görüntüleri daha keskin olur. Video ve yapay zekâ görselleri bu oturumda üretilemedi (Higgsfield bağlantısı yalnızca okuma).

## v1.0 — versionCode 37: kare saati düzeltmesi

Cihaz çıktısı (Ultra): "Frame budget: 4.0 ms", ölçek 0,66, çizim 1030×2070. 120 Hz ekranda kare 8,3 ms sürer; 4 ms imkânsızdır.

Neden: kare aralığını okuyucunun kendi sayacından alıyordum. O sayaç, çizim döngüsü her yeniden başladığında (örneğin dokunuşta) "şimdi"ye sıfırlanıyor; sonraki ilk aralık karenin bir kesri çıkıyor. Bu kısa değerler "ekranın en iyi kare süresi" sanıldı, bütçe 4 ms'ye düştü, normal 8,3 ms'lik kareler "geç" sayıldı ve Ultra gereksiz yere Yüksek'in de altına ölçeklendi.

Düzeltme: kare aralığı artık yalnızca kare saatinin kendi zaman damgalarından alınıyor; duraklamadan sonraki ilk kare sayılmıyor. Bütçe, ekranın yenileme hızının verdiği sürenin altına inemiyor. Yanlış öğrenilen ölçek atıldı (yeni kayıt anahtarı); Ultra tam çözünürlükten yeniden başlar ve bu kez doğru saatle ölçülür.

Play'e yükleyeceğin dosya: `Pagae-1.0.aab` (versionCode **37**).

## v1.0 — versionCode 38: ilk Kotlin modülü (yerel PDF motoru, deneysel)

Ayrıntılı plan, özellik envanteri ve grafik mimarisi: `KOTLIN_GECIS_PLANI_TR.md`.

- Projeye Kotlin eklendi. İlk modül `PdfEngine.kt`: PDF sayfalarını Android'in kendi PDF motoruyla (PDFium) çizer.
- **Varsayılan kapalı.** Açmak için: Ayarlar → "Yerel PDF motoru (deneysel)". Sonraki açtığın kitapta geçerli olur.
- Yerel motor bir sayfayı çizemezse ya da sayfa biçimi uyuşmazsa o sayfa eskisi gibi pdf.js ile çizilir. Parolalı PDF'ler pdf.js'te kalır. Metin seçme, arama ve bağlantılar değişmedi.
- Tanılama panelinde yeni "PDF engine" satırı iki motorun sayfa başına süresini gösterir.

**Senden beklenen ölçüm:** ayarı aç → büyük bir PDF aç → 20–30 sayfa gez → tanılamayı kopyala. Sonra ayarı kapatıp aynısını yap. "pdf.js: … ms/page" ile "native: … ms/page" karşılaştırması, bu modülün gerçekten hızlandırıp hızlandırmadığını gösterecek.

**Dürüst sınırlar:** Kotlin modülü yalnızca derlendi, Android'de hiç çalıştırılmadı. Hız kazancı ölçülmedi. Uygulamanın geri kalanı hâlâ JavaScript; tam geçiş `KOTLIN_GECIS_PLANI_TR.md` içindeki K2–K6 aşamalarıdır. 3B grafik motorunda bu turda değişiklik yok.

## v1.0 — versionCode 39: K2 (Kotlin kabuk) ve K3 (yakınlaştırmada keskinlik)

- **Kabuk artık tamamen Kotlin** (`MainActivity.kt`, `FileIo.kt`, `Speech.kt`, `PdfEngine.kt`); Java dosyası kalmadı. Davranış aynı olmalı.
- **Yakınlaştırınca bulanıklık giderildi (PDF görüntüleyici):** görünen bölüm ekranın gerçek çözünürlüğünde yeniden çiziliyor. Varsayılan olarak açık, ayar gerektirmiyor. Örnek: `pagae_yakinlastirma_netlik.png`.
- Ayrıntı ve ertelenenler: `KOTLIN_GECIS_PLANI_TR.md`, bölüm 7.

**Telefonda kontrol listesi (kabuk yeniden yazıldığı için hepsi önemli):**
1. Uygulama açılıyor, kitaplık geliyor.
2. + ile PDF ekleme; başka uygulamadan "Birlikte aç" ve "Paylaş → Pagae".
3. Paylaş, Yazdır, Cihaza kaydet.
4. Tam ekran, yatay çevirme, geri tuşu, ses tuşlarıyla sayfa çevirme.
5. Sesli okuma; kamera ile tarama.
6. PDF görüntüleyicide 4–5x yakınlaştır: yazı 0,2 sn içinde keskinleşmeli; kaydırınca yeni bölge de keskinleşmeli.
Bir şey çalışmazsa hangisi olduğunu yaz; kabuğun önceki (Java) sürümü 38 numaralı derlemede duruyor.

**Dürüst sınırlar:** Kotlin kabuk yalnızca derlendi ve yayın derlemesinde köprü yöntemleri doğrulandı; Android'de çalıştırılmadı. Yakınlaştırma düzeltmesi masaüstü tarayıcıda ölçüldü. 3B kitap modunda yakınlaştırma keskinliği değişmedi. Veri tabanı taşıması K4'e alındı (gerekçesi planda).

## v1.0 — versionCode 40: K4 ve K5'in ilk dilimleri (önizleme) + PDF motoru çökme önlemleri

- **Yerel PDF motoru:** emülatörde bulunan bir çökme yolu kapatıldı (PDF olmayan dosya PDFium'a verilmez; eski Android'de ret sonrası motor kapanır; çizim sırasında kapanma olursa motor kendini kapatır ve Ayarlar'da bildirir). Motor hâlâ varsayılan olarak kapalı.
- **Yerel 3B kitap (önizleme):** Ayarlar → Yerel PDF motorunu aç → kitabı yeniden aç → "Yerel 3B kitap (önizleme)". Kotlin + OpenGL ES 3. Yalnızca sayfa çevirme var.
- **Yerel kitaplık (önizleme):** Ayarlar → "Yerel kitaplık (önizleme)". Compose + Room. Kitaplar yerinde kalır.
- Yeni araçlar: `tools/export_shaders.js`, `tools/export_book_golden.js`, `tools/export_strings.js`.
- Testler: tarayıcı 45/45, vekil ve bildirim testleri, JVM birim testleri (kitap matematiği + kitaplık kuralları), cihaz içi 8 test (Android 7 emülatörü).
- Ayrıntı ve eksikler: `KOTLIN_GECIS_PLANI_TR.md` bölüm 8.

## v1.0 — versionCode 41: yerel kitap K5-B

- Yerel 3B kitap artık okuyucunun görünümüyle açılır (masa teması, kâğıt tonu, mürekkep, parlaklık, doku, animasyon hızı).
- İki parmakla / çift dokunuşla yakınlaştırma; yakınlaşınca sayfa daha net yeniden çizilir.
- Grafik ön ayarına göre çözünürlük tavanı ve kare kaçırınca kademeli düşüş.
- Ortaya dokununca okuma çubuğu: geri, başlık, sayfa kaydırıcısı.
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 9.

## v1.0 — versionCode 42: yerel kitap K5-C

- Yerel 3B kitap artık kapalı başlar ve kendisi açılır; ilk/son sayfanın ötesine gidince kapanır (deri kapak, altın varak başlık, arka kapak notu).
- Masa yansıması, kurdele ve şiraze; telefonun eğimini izleyen ışık.
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 10.

## v1.0 — versionCode 43: telefonu izleyen ışık yeniden tasarlandı

- Işık artık belirgin: sayfada gezen ışık havuzu ve saten parlama, masada kayan lamba ışığı, lambanın tersine düşen gölgeler. Web okuyucu ve yerel kitap aynı gölgelendiriciyi kullanır.
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 11.

## v1.0 — versionCode 44

- Eğim artık uygulamanın ivmeölçerinden okunuyor (WebView her telefonda sensör olayı vermiyor); tanılama panelinde "Tilt sensor" satırı.
- Yerel 3B kitapta arama (Android 15+): eşleşmeler sayfaya boyanır.
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 12.

## v1.0 — versionCode 45

- Işık huzmeleri ve toz zerreleri (web okuyucu + yerel kitap); ışık hareketinde daha az iş (kare düşmelerine karşı).
- Metin seçimindeki kayma için WebView en küçük yazı boyutu sınırı kaldırıldı; seçimdeki koyu şeritler giderildi.
- Yerel 3B kitapta sesli okuma (Android 15+).
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 13.

## v1.0 — versionCode 46

- Hızlı ayarlarda "Işık huzmeleri" anahtarı ve güç kaydırıcısı; varsayılan güç yarıya indi.
- Yerel 3B kitap, web okuyucudaki vurguları, çizimleri ve not iğnelerini gösterir.
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 14.

## v1.0 — versionCode 47

- Yerel kitaplık: Favoriler ve koleksiyon rafları; basılı tutunca Aç / Favori / Yeniden adlandır / Sil (geri alınabilir); "Kitap ekle".
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 15.

## v1.0 — versionCode 48

- Kitaplık: bütün kitaplar silinince tek boş durum + "Son silinenler" düğmesi; yerel raftan silince dönüşte "Geri al" çubuğu; yerel kitaplıkta "Son silinenler" rafı; klavyenin kendiliğinden açılması giderildi.
- Yeni: "Yerel ayarlar (önizleme)" ekranı.
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 16.

## v1.0 — versionCode 49

- Yeni: "Yerel çalışma modu (önizleme)" — desteler, tekrar, kartlar, sınav, konu süzgeci, sonuç ekranı; web ile aynı aralıklı tekrar.
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 17.

## v1.0 — versionCode 50

- Yeni: "Yerel açıklamalar (önizleme)" — açık kitabın vurguları, notları ve çizimleri; süzgeçler, Türkçeye duyarlı arama, gruplama, not düzenleme, geri alınabilir silme, cihaz üstü özet, Markdown paylaşımı.
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 18.

## v1.0 — versionCode 51

- Yeni: "Yerel Efai (önizleme)" — kitap hakkında soru-cevap; telefonda bölüm arama, akışlı yanıt, dokunulabilir sayfa atıfları, hazır sorular, "Hangi sayfalarda?", onay penceresi. Anahtar yine yalnız sunucuda.
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 19.

## v1.0 — versionCode 52

- Yeni: yerel 3D kitapta metin seçimi (uzun bas, sürükle, tutamaçlar) ve vurgu/altını çiz/üstünü çiz/kopyala — Android 15+; işaretler okuyucuya geri döner.
- Yeni: Ayarlar → "PDF'leri yerel 3D kitapta aç".
- Yeni: resimli özel temalar yerel kitapta da görünür.
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 20.

## v1.0 — versionCode 53

- Yerel 3D kitapta arama, sesli okuma ve metin seçip vurgulama artık Android 7–14'te de çalışıyor (PdfBox ile).
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 22.

## v1.0 — versionCode 54

- Yeni: yerel PDF araçları (PDF araçları → "Yerel araçlar"): sayfa al/sil/böl/birleştir/döndür/taşı, sayfa ekle, karartma, form doldurma, ekler, sıkıştırma, resme/metne çevirme, işaretleri PDF'e işleme. Sonuçlar yeni kitap olarak kitaplığa eklenir.
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 23.

## v1.6.1 — versionCode 69 (tarayıcıda serbest orta noktalar)
- Taramada kenarın orta noktası artık kendi başına taşınıyor: çekince kenar eğrilir, elde kıvrılan sayfanın kenarını izler; köşeler yerinde kalır. Bütün kenarı taşımak için çizginin kendisini sürükle. "Kenarları düzelt" eğrileri sıfırlar.
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 43.

## v1.6 — versionCode 68 (kullanıcı geri bildirimi, fotoğraf albümleri)
- Paylaş artık kitabı kendi biçiminde gönderiyor (Word → .docx, CBZ → .cbz, PDF → .pdf); daha önce okuyucudan paylaşılan PDF dışı her şey ".cbz" gidiyordu. Office için "PDF olarak", albüm için "Fotoğrafları paylaş" / "PDF olarak paylaş" ek seçenek. Dosya adlarında Türkçe harfler korunuyor.
- Ayarlar: arama kutusu ve dokununca açılan altı bölüm. Hiçbir ayar kaldırılmadı; Erişilebilirlik, tanıtım turu ve varsayılan PDF uygulaması artık Ayarlar'da (okuma seçeneklerinde bağlantısı var).
- Yakınlaştırma yüzdesi yalnız yakınlaştırırken üstte görünüyor ve solar; metnin üstünde kalmıyor.
- Yeni: fotoğraf albümleri. Ekle → Fotoğraf albümü ya da galeriden Paylaş → Pagae. 3D kitapta açılır, kapakta kapak fotoğrafı. Sıra, kapak, açıklama, düzenleme; fotoğraflar telefonda kalır, galeriye dokunulmaz.
- Düzeltme: v1.4–1.5 paketlerine web arayüzünün eski kopyası girmişti (Play bahşiş ekranı yoktu, Buy Me a Coffee bağlantısı vardı). Gradle artık her derlemede `web/`'i kendisi kopyalıyor.
- İzin değişikliği yok. Play veri güvenliği: albüm fotoğrafları cihazdan çıkmıyor; formda değişiklik gerekmiyor.
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 42 (v1.6 kullanıcı denetimi: Proje belgesi `V16_UX_DENETIMI.md`).

## v1.4 — versionCode 65 (akıcı açılış, Play üzerinden destek)
- Işıklı kitap artık önceden çekilmiş bir film olarak oynuyor. Video donanımda çözüldüğü için her telefonda aynı akıcılıkta; kasma yok.
- Sayfa yığınındaki çizgiler kaldırıldı, sayfalar daha aydınlık.
- İlk açılışta tanıtım turu, ışıklı kitap bittikten sonra başlıyor.
- "Pagae'ye Kahve Ismarla" artık Google Play ödemesiyle: kullanıcı beş kademeden birini seçiyor. Google Play serbest tutar girmeye izin vermiyor; bu yüzden kademeler sabit.
- Kapalı 3D kitap geniş belgelerde artık ekrandan taşmıyor.
- Boyut, v64'e göre: APK 50,23 → 50,88 MB, AAB 40,51 → 41,33 MB.

**Yayından önce:**
1. Play Console → Para kazanma → Uygulama içi ürünler: beş tüketilebilir ürün oluştur. Kimlikler tam olarak şunlar olmalı:
   - `pagae_tip_1` — örnek 25 TL
   - `pagae_tip_2` — örnek 50 TL
   - `pagae_tip_3` — örnek 100 TL
   - `pagae_tip_4` — örnek 250 TL
   - `pagae_tip_5` — örnek 500 TL
   Fiyatları sen belirlersin. Ürün adı "Pagae'ye kahve" gibi olabilir. Ürünleri etkinleştir.
2. Play Console → Ödeme profili: satıcı hesabı (ödeme profili) kurulu olmalı; yoksa ürün oluşturulamaz.
3. Faturalandırma yalnız Play'den yüklenen sürümde çalışır. Önce dahili test kanalına yükle ve kendini "lisans test kullanıcısı" yap (Ayarlar → Lisans testi). Böylece gerçek para çekilmeden denenir.
4. Veri güvenliği: uygulama satın alma bilgisini hiçbir yere göndermiyor; ödemeyi Google Play yürütüyor. Formu doldururken "Satın alma geçmişi" sorusunu Google'ın güncel açıklamasına göre kontrol et.
5. v1.3'teki AdMob adımları hâlâ geçerli (`android/ads.properties` yoksa test reklamları kullanılır).

## v1.3 — versionCode 64 (gelir modeli, Efai soru hakları, ışıklı kitap)
- Efai: her istek 1 soru hakkı kullanır. İlk kurulumda 5 hak hediye edilir. Haklar bitince kısa bir ödüllü reklamla 5 hak daha kazanılır; hakları sunucu, Google'ın imzalı bildirimiyle ekler.
- Kütüphanenin altında küçük bir AdMob banner'ı var. Okuma ekranında, 3D kitapta, Efai'de ve ayarlarda reklam yok.
- Profil ve Ayarlar'da "Pagae'ye Kahve Ismarla" (Buy Me a Coffee) var. Bağlantı `web/js/credits.js` → `COFFEE_URL` içinde.
- Her oturum ışıklı kitapla açılıyor (3 sn, dokununca geçilir; Ayarlar → Ses'ten kapatılabilir).
- Geniş kapaklarda logonun yazının üstüne binmesi düzeltildi.

**Yayından önce yapılması gerekenler:**
1. Vercel → proje → Storage → Upstash Redis'i bağla. `UPSTASH_REDIS_REST_URL` ve `UPSTASH_REDIS_REST_TOKEN` (ya da `KV_REST_API_*`) kendiliğinden eklenir.
2. Proxy'yi Production'a al (yeni dosyalar: `api/_credits.js`, `api/credits.js`, `api/ssv.js`).
3. AdMob'da uygulamayı ve iki reklam birimini oluştur: Ödüllü (ödül 5, birim adı "questions") ve Banner.
   - Ödüllü birimde Sunucu tarafı doğrulama URL'si: `https://lumen-efai-proxy-ahmetefeerz.vercel.app/api/ssv`
   - İstersen Vercel'e `ADMOB_REWARDED_UNIT` ekle.
4. `android/ads.properties` dosyasını oluştur (git'e girmez):
   ```
   admob.appId=ca-app-pub-XXXXXXXX~YYYYYYYY
   admob.rewarded=ca-app-pub-XXXXXXXX/ZZZZZZZZ
   admob.banner=ca-app-pub-XXXXXXXX/WWWWWWWW
   ```
   Bu dosya yoksa derleme Google'ın test reklamlarını kullanır.
5. AdMob → Gizlilik ve mesajlar: GDPR mesajını yayımla (UMP formu buradan gelir).
6. Play Console:
   - "Reklam içerir: Evet".
   - Veri güvenliği: Reklam kimliği ve cihaz kimlikleri reklam için toplanıp Google ile paylaşılıyor.
   - Hedef kitle 13+ (çocuklar dahil edilmeyecek).
   - İçerik derecelendirmesini güncelle.

## v1.2 — versionCode 63 (sayfa geçişi)
- PDF'te sayfa değiştirirken yeni sayfa boş kalmıyor: o an net resmi hazır değilse hızlı küçük bir resmi gösteriliyor, net olanı hemen ardından geliyor.
- Okuma yönündeki bir sonraki sayfa önceden net çiziliyor.
- Geçiş anındaki takılmalar azaldı: metin katmanı sayfa durunca kuruluyor; sepya/gece tonları sayfayı JavaScript'e okumadan, tuvalin kendi karışım kipleriyle yapılıyor.
- 3D kitap: atlamada önce hızlı resim; çevirme sırasında gereksiz doku yüklenmiyor; doku başına GPU bekletmesi kalktı.
- Boyut, v62'ye göre: APK +3 KB, AAB +3 KB. Kotlin kodu değişmedi.
- Ayrıntı ve ölçümler: `KOTLIN_GECIS_PLANI_TR.md` bölüm 37.

## v1.1 — versionCode 62 (Office sayfaları, düzeltme, yakınlaştırma)
- PDF görüntüleyicide yakınlaştırıp bırakınca sayfa artık kaymıyor. Web ve yerel görüntüleyicide de: yakınlaştırma parmakların altındaki noktada kalıyor.
- Word, Excel ve PowerPoint belgeleri Pagae'nin kendi sayfa düzeniyle açılıyor:
  - PDF görüntüleyicide net yakınlaştırma ve uzaklaştırma.
  - 3D kitap görünümü.
  - Vurgu, arama, Efai, çalışma modu.
  - Sayfalar telefonda bir kez hazırlanıyor, sonraki açılışlar anında.
- Yeni: Seçenekler → "Metni düzelt". Paragrafları, slayt yazılarını ve hücreleri düzeltip yeni bir kopya olarak kaydediyor; asıl dosya değişmiyor. Formül, tarih ve hata hücreleri kilitli.
- "Belge görünümü" (slayt gösterisi, CSV) seçeneklerde duruyor.
- Boyut, v61'e göre:
  - APK: 47,83 MB → 47,89 MB.
  - AAB: 35,99 MB → 36,06 MB.
  - arm64 tahmini değişmedi: 25,1 MB sıkıştırılmış.
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 36.

## v1.0 — versionCode 61 (temizlik, boyut, Play uyumu)
- Boyut, v60'a göre:
  - Evrensel APK: 65,0 MB → 47,8 MB.
  - AAB: 45,4 MB → 36,0 MB.
  - arm64 telefona giden dosyalar (AAB'den hesaplandı; Play'in indirme boyutu değil): sıkıştırılmış 31,0 MB → 25,1 MB, açılmış 62,4 MB → 49,0 MB.
- Neler çıkarıldı:
  - Kullanılmayan WebAssembly OCR motoru.
  - Kılavuz görselleri yeniden sıkıştırıldı.
  - 32-bit x86 kütüphaneleri.
  - DataStore.
  - v58/v59'un kapatılmış yerel ana sayfa kodu ve kullanılmayan 102 metin.
- Play uyumu ve düzeltmeler:
  - Tüm yerel kütüphaneler 16 KB hizalı (Tesseract4Android 4.8.0).
  - Dil bölmesi kapalı: uygulama içinde seçilen dil her zaman eksiksiz.
  - 3D kitapta Android 13+ Geri tuşu seçimi temizliyor.
  - Platformun açamadığı PDF'ler yerel ekranlarda da açılıyor.
  - Lint: 0 hata.

## v1.0 — versionCode 60 (v57 arayüzüne dönüş)
- Uygulama yeniden v57'nin arayüzüyle açılıyor (PDF açarken 3D kitap / görüntüleyici sorusu, v57'nin düğmeleri ve görünümü). v58/v59'da telefonda yapılan değişiklikler (eklenen kitaplar, son sayfalar, notlar, ayarlar) ilk açılışta bir kez geri aktarılıyor; hiçbir şey silinmiyor.
- Düzeltme: görüntüleyicide sayfaların beyaz kalması; geniş kitaplarda kapakta logonun "PAGAE" yazısını örtmesi.
- Korunanlar: AGP 9.3.3 + R8 tam mod + temel profil, WebView sayfa işlemi çökünce uygulamanın kapanmaması, yedekte Claude anahtarının olmaması.

## v1.0 — versionCode 59 (düzeltme)
- PDF eklerken ve açarken çıkan "Bu dosya açılamadı. Bozuk olabilir." hatası düzeltildi (PDF motoru yerel uygulamada başlatılmıyordu).
- PDF motoru bir çökmeden sonra duraklatılırsa artık "Aç ve tekrar dene" seçeneği çıkıyor; sistemin uygulamayı kapatması çökme sayılmıyor (Android 11+).
- Sonunda fazladan bayt taşıyan PDF'ler artık açılıyor; büyük dosyalar daha hızlı ekleniyor.

## v1.0 — versionCode 59 (PDF açma düzeltmesi)
- Platformun PDF çizicisinin reddettiği dosyalar (sahip parolalı şifreleme, bozuk çapraz başvuru tablosu, başta/sonda fazladan bayt) artık okunabilir bir kopya üzerinden açılıyor. Parolalı PDF'ler parola soruyor. Uzun açılışlarda "Açılıyor…" paneli var. Hâlâ açılmayan dosyada iletinin sonunda kısa bir hata kodu gösteriliyor.

## v1.0 — versionCode 58 (K6-H + AGP 9.3.3)
- Uygulama artık doğrudan yerel (Kotlin) ana sayfada açılıyor. v57'den güncelleyen telefonda web kitaplığı ilk açılışta bir kez, her dosyanın SHA-256'sı doğrulanarak aktarılır; başarısız olursa web uygulaması eskisi gibi çalışır.
- Yeni: Ayarlar'da okuma (PDF'ler nerede açılsın, kâğıt, parlaklık, masa teması), Efai modu/modeli/Claude anahtarı, **Yedekle / Geri yükle** (Claude anahtarı yedeğe yazılmaz); kitap menüsünde **Metin tanı**.
- Derleme: AGP 9.3.3 + Gradle 9.5 (`android/gradlew`), Kotlin 2.3.21, R8 tam mod; temel profil. Derlemek için: `ANDROID_HOME=… ./build_apk.sh`.

## v1.0 — versionCode 57 (K6-F2 + K6-F3 1. kısım)

- Yeni: yerel görüntüleyicide işaret araçları (✎): kalem, fosforlu kalem, silgi, şekiller, 29 şablon, otomatik şekil, yapışkan not, metin kutusu, resim ve imza; metin seçip vurgulama/altını/üstünü çizme; seçili işareti taşıma/renk/silme; geri al/yinele. Hepsi web okuyucuya tek geri alma adımı olarak döner.
- Yeni: yerel karşılaştırma (iki PDF, cümle cümle) ve kavram haritası (düzenlenebilir, PNG paylaşılır).
- Yeni: renkler (vurgu rengi, 8 görünüm, özel renk) artık bütün yerel ekranlarda; yerel Ayarlar'dan da seçilir.
- Yeni: yerel 3D kitapta sentezlenmiş sayfa çevirme sesi (Ayarlar → Sayfa sesi).
- Yeni: yerel tanıtım turu (ilk açılış ve Ayarlar → Tanıtım turunu yeniden izle).
- Yeni: yerel Efai'de bağlam seçimi (seçim / bu sayfa / bölüm / sayfa aralığı / tüm belge), Anla–Analiz–Çalış eylemleri, taranmış sayfayı resim olarak okuma, kartları desteye ekleme ve her yanıtta "Bildir".
- İzin değişikliği yok. Play veri güvenliği: "Bildir" gönderimi (neden + yanıtın ilk 600 karakteri + anonim kimlik) zaten web sürümünde vardı; formda "Uygulama etkileşimleri / Diğer kullanıcı içeriği" olarak belirtilmiş olmalı.
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 28–29.

## v1.0 — versionCode 56 (K6-C + K6-D + K6-E + K6-F1)

- Yeni: yerel belge tarayıcı (Tara düğmesi): canlı sayfa çerçeveli kamera ve otomatik çekim, galeriden seçme, köşe düzeltme (büyüteçli), gölge temizleme, imza, aranabilir PDF.
- Metin tanıma (OCR) artık telefonda yerel Tesseract ile çalışıyor (web sürümünden birkaç kat hızlı); taranmış kitaplarda da.
- Yeni izin: kamera (yalnız tarayıcı açıldığında sorulur). Play veri güvenliği formunda kamera kullanımı belirtilmeli (görüntüler cihazdan çıkmaz).
- Yeni: yerel okuma modu — tema, yazı, aralıklar, otomatik kaydırma; sesli okuma ekran kapalıyken de sürer (medya bildirimi), okunan cümle vurgulanır; sayfa çevirisi; odak modu.
- Yeni izinler: bildirim (Android 13+, ilk sesli okumada sorulur), ön plan hizmeti (sesli okuma için).
- Yeni: yerel Office görüntüleyici (belge menüsü → Yerel görüntüleyici): Word, Excel, PowerPoint; arama, PDF/CSV paylaşma, sunum modu.
- Yeni: yerel PDF görüntüleyici (Seçenekler → Yerel görüntüleyici): sürekli/tek/çift sayfa, keskin yakınlaştırma, içindekiler, küçük resimler, arama, gece kipi.
- Ayrıntı: `KOTLIN_GECIS_PLANI_TR.md` bölüm 24–27.

## 1.8.2 (73): reklamlar kaldırıldı

- AdMob ve UMP (onay formu) SDK'ları uygulamadan çıkarıldı; `AD_ID` izni de yok. `ads/Ads.kt` aynı çağrıları "kapalı" yanıtıyla korur, ekranlar değişmedi. Yukarıdaki AdMob adımları yalnız reklam yeniden eklenirse geçerlidir (1.8.1'deki kod git geçmişinde).
- Play Console'da güncellenecek beyanlar:
  - Uygulama içeriği → Reklamlar: "Hayır, uygulamam reklam içermiyor".
  - Uygulama içeriği → Reklam kimliği: "Hayır" (uygulama reklam kimliği kullanmıyor).
  - Veri güvenliği: reklam kimliği / cihaz kimliği "reklam" amaçlı toplama ve Google ile paylaşma satırlarını kaldır.
- Efai soru hakları: reklamla kazanma kapalı; ilk kurulum hediyesi ve sunucudaki haklar aynen çalışır.
- Mağaza: `store/listing.py` (13 dil metin + sürüm notu), `store/shots.js` (13 dil ekran görüntüsü).
