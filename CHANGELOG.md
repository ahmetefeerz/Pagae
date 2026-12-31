# Pagae — Değişiklik günlüğü

## 5.2.0 (versionCode 102) — Akıcılık

### Görüntü
- Sayfa çevirirken, animasyonlarda ve kalite değişiminde görüntünün bir anlığına boşalıp geri gelmesinin nedenleri giderildi. Çözünürlük artık hareket başlayınca düşmüyor.
- Elle seçilen grafik düzeyi kendiliğinden değişmez. Otomatik düzey, tek bir yavaş kareye bakmaz; sürekli yavaşlıkta, sayfa durgunken geçer.
- Raftaki 3B kitaplar ekran kartı bağlantısı koparsa kendini yeniden kurar.

### Kara delik
- Yakınlaştırma ve döndürme akıcılaştı. Aynı görüntü daha az işlemle çiziliyor; en çok Zümrüt Uçurum gibi ağır sahnelerde fark eder.
- Telefon yetişemezse çizim yükü saniyenin küçük bir bölümünde, hareket sırasında ve geçici olarak azalır. Telefon rahatlayınca kendiliğinden geri gelir. Seçtiğin grafik düzeyi değişmez.
- Telefonunun yetişebildiği hız hatırlanır; Efai her açılışta ya da sahne değişince yeniden takılarak başlamaz.
- Yakınlaştırırken diskteki gaz, uzaklığına göre taşınır ve arkasında iz bırakmaz.
- 90 Hz ekranlarda kareler artık 45'e düşürülmüyor.
- Olay ufku daha siyah, ışık halkası daha belirgin. Zümrüt'ün rengi derinleşti, fışkırmaların içinde sarmal iplikler var.

### Hız ve bellek
- Ekran kartına yalnızca değişen değerler gönderilir. Telefonda çevirirken kitabın sayfa yığını her karede yeniden kurulmaz.
- Artık beklenmeyen PDF sayfasının çizimi yarıda kesilir; önce okuduğun yöndeki sayfalar hazırlanır.
- Efai'nin uzun yanıtlarında yalnızca değişen bölüm yeniden çizilir.
- Telefonun belleği azalınca ekranda olmayan sahneler ve sayfa resimleri hemen bırakılır.

### Ses
- Sayfa sesi artık ekrandaki kâğıdı izliyor: tutuş, sürtünme, bükülme, hava ve iniş kâğıdın hızına ve yerine göre oluşur. Kâğıt durunca ses de susar.
- Efai'nin ortam sesi kameranın uzaklığına ve yönüne göre değişir. Ses ayarında iki yeni tını var: Derin uzay ve Yaşayan kütüphane.
- Sesli okuma kısaltmaları, sıra sayılarını ve baş harfleri cümle sonu sanmaz; paragraf arasında kısa bir nefes verir.

### Düzeltme
- Bir işareti silince, ondan yapılmış ve hiç sorulmamış kart da desteden çıkar. Geri alınca kart da döner. Yanıtladığın kartlar kalır.
- Başka uygulamadan dosya açınca Pagae'nin ikinci bir kopyası çalışmaz; dosya açık olan Pagae'ye gider. Bellek kullanımı azalır, iki kopya aynı kitaplığa yazamaz.
- Uygulama hızlı açıldığında rafta düz kapak görünmesi ve "Okumaya devam et" şeridinin eksik kalması giderildi.
- Okuma ayarlarındaki "Ekranı açık tut" düğmesi artık gerçek durumu gösterir.
- Yanıt ile kitap farklı dildeyse Pagae en yakın cümleyi gösterir ve bunun bir tahmin olduğunu söyler.

## 5.1.0 (versionCode 101) — Güven ve Hatırlama

### Kitaplığın ikinci kopyası
- Kitapların, okuma yerlerin, vurguların, notların, kartların ve ayarların telefonda ayrı bir yerde ikinci kopyası tutulur. İnternete hiçbir şey gitmez.
- Ana depo zarar görürse Pagae açılışta fark eder, eksik olanı geri getirir ve bunu söyler.
- Sildiğin kitap ikinci kopyadan da silinir. Oturum bilgisi ve Efai hakları kopyalanmaz.
- Ayarlar → Kitaplık ve yedek bölümünde kopyanın tamam olup olmadığı yazar.

### Cevabın cümlesi
- Efai'nin cevabındaki sayfa düğmesine dokununca kitap o sayfaya gider ve cevabın dayandığı cümle aydınlanır. Düz görünümde de 3B kitapta da çalışır.
- Cümle telefonda aranır. Bulunamazsa Pagae bunu açıkça söyler.
- Çalışma modundaki "sayfada gör" düğmesi de aynı şeyi yapar.

### Bunu hatırlat
- Bir cümleyi ya da sözcüğü işaretle, tekrar düğmesine dokun: boşluk doldurma kartı kitabın destesine girer. İnternet gerekmez.

### Dosyadan açılış
- Başka uygulamadan dosya açınca açılış filmi ve tanıtım araya girmez. Normal açılışta film aynen durur.

### Düzeltme
- İşaretleme çubuğu dar ekranda iki sıraya ayrıldı; renk noktaları ezilmiyor, düğmeler parmağa göre.

## 5.0.0 (versionCode 100) — Kozmik Koleksiyon

### On kara delik
- Gerçek gök cisimlerinden yola çıkan on yeni yer: M87*, Cygnus X-1, Sagittarius A*, TON 618, GRS 1915+105, V404 Cygni, 3C 273, Centaurus A, Gaia BH1 ve OJ 287.
- Her birinin kendi diski, ışığı, kamerası, hareketi ve sesi var: Cygnus X-1'in yanında mavi bir yıldız, V404 Cygni'nin önünde toz üzerinde büyüyen ışık halkaları, OJ 287'de iki kara delik. Gaia BH1'in diski yok.
- Monokrom, Sinematik ve Mavi olduğu gibi duruyor.

### Gözlemevi
- Kara delikleri tam ekranda gezip seçtiğin yeni ekran. Başta yalnızca adı, türü ve biliniyorsa kütlesi görünür; ayrıntılar, belirsizlikler ve kaynaklar bir dokunuş uzakta.
- **Sinematik** ve **Bilimsel** görünüm. Bilimsel görünümde ışık sakindir, kamera bilindiği ölçüde Dünya'nın yönünde durur.
- Bulunduğun yeri "Keşfet" ile SPACE'te döndürüp yakınlaştırabilirsin.

### Yolculuk
- Bir kara delikten ötekine kamera dalarak geçer, uzaktan çıkar. Işık bir kez kısılır, bir kez geri gelir. İstediğin an atlanır.
- Seçtiğin yerin renkleri düğmelere ve işaretlere de yansır; istemezsen kapatılır. Kitap sayfalarının rengi değişmez.
- Açık bir kitap varken sayfan kapanmaz, seçim Efai'de seni bekler.

### Kozmik rehber
- Kara delikleri telefonunun sesiyle anlatır: kısa, normal, uzun ya da yalnızca metin. Türkçe ve İngilizce.
- Başlangıçta kapalıdır. Açarsan her yeri yalnızca ilk gidişinde tanıtır.
- Efai konuşurken, mikrofon açıkken, çağrıda, başka bir uygulama ses çalarken ve kitap açıkken susar.

### Pil ve ısı
- Telefon ısındığında ya da pil tasarrufundayken saniyedeki kare sayısı düşer, netlik düşmez.

## 4.8.0 (versionCode 99) — Açılış hikâyesi ve sayfasız Efai

### Efai'nin ilk açılışı
- Üstte örnek videodaki kara delik, altta kitap. Kitap açılır ve sayfa sayfa okunur; sonra sayfalar kendiliğinden, gitgide hızlanarak döner.
- Kitap ağırlığını kaybedip süzülür, sayfaları tek tek kopar. Sonunda kitabı ve bütün sayfaları kara delik çeker.
- Kitabı yutan kara delik, seçtiğin temanın renklerine bürünür.
- Bir kez oynar. "Atla", yazmaya başlamak ya da geri tuşu hemen bitirir; soru göndermek için beklenmez. Ayarlardan yeniden oynatılabilir veya her açılışta oynaması istenebilir. "Hareketi azalt" açıkken oynamaz.

### Sayfasız Efai
- Gökyüzündeki yeni düğme kitabı ve sayfaları tek dokunuşla açar, kapatır. Kapatınca sayfalar kara deliğe düşer, açınca yeniden toplanır.
- Aynı düğme SPACE'te, Efai menüsünde ve ayarlarda da var; seçim her yerde aynıdır ve saklanır.
- Kapalıyken sayfalar yüklenmez ve çizilmez.
- Sahneyi canlı çizemeyen telefonlar için sayfasız filmler ve resimler eklendi.

### Düzeltmeler
- Yakınlaşınca bazı sayfalar ekranda dev gibi görünüyordu. Artık hiçbir sayfa belirli bir boyun üstüne çıkmıyor; kitap da kameradan geri çekiliyor.
- Kara deliğin arkasındaki sayfalar ışık bükülmesiyle uzun bıçaklara dönüşmüyor.

## 4.7.0 (versionCode 98) — Yaşayan kara delik

### Üç ritim
- Efai'nin çevresi artık yaşıyor. Boştayken evren nefes alıyor, soru gelince her şeyi içine çekiyor, yanıtla birlikte daha geniş ve sakin bir denge buluyor.
- Görüntü, ses ve kamera tek bir merkezden yönetiliyor. Yanıt geldiğinde çalışma sesi de biter, kamera yanlış anda yaklaşmaz.
- Arada bir kendiliğinden küçük bir şey oluyor: bir dalga, bir toz esintisi, yolunu değiştiren bir sayfa. Okurken ve yazarken hiç olmuyor.
- Bu görüntü bir yanıtın hazırlandığını gösterir; modelin ne düşündüğünü göstermez.

### Kitap ve sayfalar
- Sayfaların kitaptan ayrılışı baştan yapıldı. Yapraklar ciltte tutunuyor, cildin çevresinde kalkıyor, boyları değişmeden bükülüp kopuyor.
- Açılış filmi ve yedek filmler yeni sayfalarla yeniden çekildi.
- Her yanıt için kara deliğin yakınında bir sayfa kalıyor (en çok on iki). Yalnızca sayısı tutulur.

### Netlik
- Performans düzeyi artık bulanık değil: daha çok noktayla çiziliyor. Telefon zorlanınca önce ince tozlar azalıyor, netlik en son düşüyor.
- Diske yakın bakışta görülen ince kumlanma giderildi.

### Ses ve konuşma
- Telefonda üretilen yeni ortam sesi: beş katman, beş tını. Yalnızca dokunduktan sonra başlar; telefon sessizdeyken, başka bir şey çalarken ve çağrıda susar. Gökyüzündeki düğmeyle anında kapanır.
- Soruyu Pagae'den çıkmadan sesle sorabilirsin. Yanıtlar istersen sesli okunur; disk sesin ritmine uyar.

### Ayarlar
- Efai ayarları tek yerde: tema, kalite, hareket ve ses hemen görünür; ayrıntılar dört başlıkta açılır. Tek düğmeyle başlangıç değerlerine dönülür.
- Hareket için dört seçenek: Sakin, Sinematik, Dinamik, Odak.

### Akıcılık ve düzeltmeler
- Efai ilk açılırken uygulama artık ekran kartı sürücüsünü beklemiyor.
- Sekmeler arasında kısa ve yönü belli bir geçiş var. "Hareketi azalt" açıkken yok.
- Çok yavaş telefonlarda canlı sahneden filme geçiş yeniden çalışıyor.
- 4.6'nın elle tutulur simgeleri de Play'e ilk kez bu sürümle geliyor.

## 4.6.0 (versionCode 97) — Elle tutulur arayüz (ara sürüm)

- Uygulamanın simgeleri artık birer nesne: Blender'da modellenmiş 68 küçük 3D simge. Ana sayfa, Oluştur, Araçlar, Ayarlar, Profil, Not defterleri ve Efai menüleri aynı dili konuşuyor.
- Simgeler dört malzemeden yapıldı: seramik, saten metal, kâğıt ve temanın vurgu rengi. Renkleri seçtiğin temaya, gövdeleri açık ya da koyu görünüme uyuyor.
- Alt çubuktaki sekmeler seçilince bir kez hareket ediyor: evin kapısı açılıyor, raftan kitap çıkıyor, kalem satırı yazıyor, kara deliğin maddesi dönüyor. Boştayken hiçbir şey çizilmiyor.
- Efai'nin işareti yenilendi: yıldız yerine ışığı büken bir kara delik ve onu saran madde.
- Butonlar basınca aşağı iniyor, bırakınca geri geliyor; seçili düğme yerinden yükseliyor, anahtarların topuzu parmağın altında esniyor. Kopyala düğmesi işi bitince kendi üstünde onay gösteriyor.
- Yeni ayar: Genel > Dokunma hissi (telefonunun dokunma ayarına uyar).
- Hareketi azalt açıkken renk ve ışık yanıt verir, hiçbir şey yer değiştirmez.
- Bu sürüm Play'e gönderilmedi; kapsamlı testleri 4.7 ile birlikte yapılacak.

## 4.5.0 (versionCode 96) — Kitaptan kara deliğe

### Kara delik ve kitap
- Kara deliğin çevresinde artık bir kitabın kopan sayfaları dönüyor. Kitap açılıyor, sayfalar yükselip bükülerek yörüngeye giriyor.
- Kitap, kâğıt ve cilt Blender'da modellendi; sayfaların uçuşu orada hesaplandı, telefonda canlı çiziliyor.
- İki ayrı görünüm var: film gibi sinematik görünüm ve denklemlerle çalışan bilimsel simülasyon. Aralarında sinematik geçiş yapılıyor.
- Sahneyi canlı çizemeyen telefonlar için aynı sahneden çekilmiş kısa filmler var.
- 3D kitap okuyucuda kâğıt ve cilt yüzeyleri daha gerçekçi. Yazının netliği korunuyor.
- Parmakla tutulan bir sayfa, Otomatik kalitede artık boşuna yeniden çizilmiyor (pil).

### Açılış
- Açılış baştan yapıldı: kitap açılır, sayfaları kara deliğe uçar, kamera gölgenin içine dalar, kitapların karanlıktan çıkar.
- Film artık uygulamanın yüklenmesinden bağımsız oynuyor. Emülatörde eski sürümde yarım saniyeye varan donmalar ölçülmüştü; yenisinde en uzun gecikme 87 ms.
- Donanımı yetmeyen telefonlarda aynı filmin küçük ve düzenli bir kopyası oynar.

### Ana sayfa
- Son kitapların 3D bir rafta duruyor. Parmağınla kaydırırsın, kitaplar dönüp eğilir; dokununca kapak açılır ve kitap açılmaya başlar.
- Kaydırma telefonun kendi kaydırmasıdır; durduğunda hiçbir şey çizilmez. 3D çizemeyen telefonda aynı raf düz kapaklarla çalışır.
- Kitaplığında kitap varsa uygulama Ana sayfa ile açılır. En son Kitaplık'ta kaldıysan Kitaplık ile açılır.
- Ana sayfaya dönünce kaldığın yer korunur. Sekmeye ikinci dokunuş başa götürür.

## 4.4.0 (versionCode 95) — Efai SPACE

### Yeni kara delik
- Dönen bir kara delik (Kerr modeli) telefonda canlı çizilir. Işığın yolu, gölge, foton halkası ve diskin bütün görüntüleri denklemlerden gelir.
- Disk artık düz bir halka değil; içinden geçilebilen, katmanlı ve parçalı bir gaz. Tek tek seçilen parıltılar, derinlikli ve seyrek yıldızlar var.
- Üç tema: Monokrom, Sinematik ve Mavi.

### SPACE
- Efai sekmesindeki "SPACE'i keşfet" ile açılır. Tek parmak çevirir, iki parmak yaklaştırır, çift dokunuş içine girer.
- Sinematik, Bilimsel ve Serbest görünüm; altı hazır bakış noktası, tam ekran ve sıfırlama.
- Bilimsel görünümde olay ufku, foton halkası, en iç kararlı yörünge gibi noktalar adlarıyla durur; dokununca açıklaması açılır.
- Bilimsel model: dönme ve kütle değiştikçe yarıçaplar, yörünge süresi ve zamanın akışı yeniden hesaplanır.
- "Burada ne gerçek?" bölümü neyin denklemden, neyin sadeleştirmeden, neyin sanattan geldiğini söyler.
- Sohbet sahnenin üstünde açılır. Efai anlattığı yeri sahnede gösterebilir.
- İstersen telefonu çevirerek etrafa bakarsın (kapalı başlar). Sensör verisi saklanmaz, gönderilmez.

### Soru yolculuğu
- Soru gönderince kamera kara deliğe dalar, yanıt gelince yeni bir yörüngeye çıkar. Yanıtı bekletmez, atlanabilir; azaltılmış harekette yapılmaz.

### Kalite
- Ultra, Yüksek, Dengeli, Performans ve Otomatik; görüntü yavaşlarsa kendiliğinden hafifler.

## 4.3.0 (versionCode 94) — 3D fotoğraf albümleri

### Albüm yapmak
- Fotoğraflardan, videolardan, slaytlardan (PPTX, PDF, DOCX), eski Pagae albümünden, boş tasarımdan ya da Efai'ye yazdığın bir cümleden.
- Fotoğraflar telefonunda incelenir: neredeyse aynı, bulanık ve çok karanlık olanlar ayrılır, silinmez. Tarihine göre bölümlere ayrılır; tarihi olmayana tarih uydurulmaz.
- On beş tasarım; hepsi sonradan değiştirilebilir. Fotoğraflar ve yazılar yerinde kalır.
- Deri, kumaş, mat, parlak ve premium kapak; sert ya da yumuşak cilt.

### Bakmak ve düzenlemek
- Sayfaları elle çevrilen 3D kitap, düz sayfalar, sunum, müzikli sinema modu, küçük sayfalar.
- Düzenleyicide kırpma, maskeler, çerçeveler, tonlar, sayfa düzenleri, gruplar, harita, gün sayfası, müzik ve anlatım.
- Kaydedilmemiş değişiklik uygulama kapansa da kaybolmaz; önceki sürümlere dönülebilir.

### Paylaşmak
- Dosya olarak: .pagae, PDF, PowerPoint, Word, PNG, JPEG, MP4, ZIP, anı kartı ve tarayıcıda 3D açılan web sayfası.
- Bağlantı ve QR kod: herkese kapalı başlar; kim açabilir, ne yapabilir, ne kadar sürer sen seçersin. Birlikte düzenleme, yorum, fotoğraf ekleme, çakışma uyarısı ve sürüm geçmişi vardır. (Sunucu tarafı yayına alınana kadar uygulama bağlantıların henüz açık olmadığını söyler.)
- Paylaşılan kopyada kamera bilgisi ve ayırdığın fotoğraflar yoktur; yerler ve saatler sen istersen kalır.

### Düzeltmeler
- Tam ekran pencerelerin arkasında kalan uyarılar öne alındı.
- Videolar 3D kitabın sayfasında dokununca oynar; sayfa çevrilince susar, bitince resmine döner.
- Telefonda fotoğraf seçerken videolar da seçilebilir.
- Efai albüm taslağını uygulamanın dilinde yazar; alınamayan dosyalar nedeniyle birlikte gösterilir.
- 10 örnek belge (Kara Delikler dahil) doğrudan ana sayfada ve boş kitaplıkta; kapağına dokununca açılır.
- Uzun albüm adları bütün kapaklarda eksiksiz görünür; tasarım adları 13 dilde.

## 4.2.0 (versionCode 93) — Efai'nin yeni kara deliği

### İki tema
- Efai'nin arkasındaki kara delik sıfırdan yazıldı. **Monokrom** (siyah, gümüş, beyaz; ilk açılışta gelen) ve **Sinematik** (kor, amber, beyaz ısı).
- Temayı Efai ekranındaki yuvarlak düğmeden, sağ üstteki menüden ya da Ayarlar'dan seçersin; seçimin saklanır. Yazılar, düğmeler ve kitap içindeki Efai paneli de temaya uyar.
- Disk artık düz bir halka değil: kalınlığı, bulutları, kendi gölgesi var. Yıldız yağmuru, gezegen ve mavi-mor parıltı yok.
- Kamera gerçekten hareket eder: soru gönderince deliğe yaklaşır, yanıt gelince başka bir yörüngeye oturur. Parmağınla da çevirebilirsin.

### Dört kalite düzeyi
- Ultra, Yüksek, Dengeli, Performans ve telefonuna göre seçen Otomatik. Görüntü yavaşlarsa kendiliğinden bir basamak iner.
- Ekranda görünmediğinde, sohbet beklerken ve hareket azaltma açıkken çizim durur.
- Klavye açılınca görüntü artık sıkışmaz.
- Telefonun üst ve alt çubukları Efai ekranında sahnenin rengini alır.
- WebGL olmayan telefonlarda aynı sahnenin durağan resmi görünür.

### Küçük ekler
- Oluştur sekmesinde “Örnek belgeler” satırı.

## 4.1.0 (versionCode 92) — Kitabını tanıyan kapak

4.0.0 yayımlanmadı; içindeki her şey bu sürümde.

### Beş yeni örnek belge
- Her dal için bir tane: Köprüler Nasıl Ayakta Durur? (mühendislik, 3D köprü), Kalbin Elektriği (tıp, EKG okuma), DNA: Yaşamın Yazısı (bilim, 3D çift sarmal), Maddenin Halleri (fen, deney sayfalı), Sporun Bilimi (spor, gerçek zamanlı yarış).
- Türkçe ve İngilizce; hepsi hareketli, testli ve kaynakçalı. Kendi belgen gibi değiştirebilirsin.

### Efai kapakları
- Eklediğin PDF'ye, kitabın konusuna göre kendiliğinden bir kapak hazırlanır. İlk seferde bir kez izin sorulur, sonra bir şey yapman gerekmez.
- Üç ayrı tasarım yaklaşımı var: Yayınevi, Sinematik, Minimal. En uygunu rafa konur, diğerlerini istersen hazırlatırsın.
- Başlık ve yazar resme çizdirilmez; Pagae gerçek yazı tipiyle dizer. Türkçe harfler ve uzun başlıklar doğru çıkar.
- İnternet kesilirse ya da uygulama kapanırsa kaldığı yerden sürer. Aynı kitabın başka bir dosyası için yeniden çizilmez.
- Kitap menüsünde “Kapak”: orijinal, telefonda yapılan ve Efai tasarımları arasında geçiş, yeniden tasarlama, resim olarak kaydetme. Senin seçtiğin kapağın üstüne yazılmaz.
- PDF dosyası gönderilmez. Şifreli dosyalar ve fatura gibi kişisel görünen belgeler atlanır.
- Hizmet sunucuda açılana kadar kapaklar eskisi gibi telefonda yapılır.
- Düzeltme: kendi kapağı olan kitap (Kara Delikler örnek kitabı gibi) artık rafta ve ana sayfada kendi kapağıyla kalır. Kapağı daha önce kendiliğinden değişmiş kitaplara bir kez geri verilir; senin seçtiğin kapağa dokunulmaz.
- Düzeltme: telefon tam kayıt sırasında kapanırsa bir kitabın bilgisi bozulabiliyor ve bütün raf boş görünüyordu. Artık yalnız o kitap dosyasından yeniden hazırlanır, diğerleri ve notlar yerinde kalır. Kayıtlar diske yazılmadan tamamlanmış sayılmaz.
- Düzeltme: kitap metin tanımaya hazırlanırken “Durdur”a basılırsa tanıma artık hiç başlamaz; eskiden arka planda sürüyordu.
- Düzeltme: telefon bir an takılırken çekilen sayfa artık parmağı izler; bazen uzun basma sanılıyordu.

## 4.0.0 (versionCode 88) — Kendi belgeni yap: .pagae

### Yeni belge biçimi: `.pagae`
- Tek dosyada yazı, resim, tablo, grafik, şekil, çizim, video, ses, 3D model, animasyon, bilgi noktası, form ve test. Biçim herkese açık yazıldı: `docs/PAGAE_FORMAT.md`.
- Dosyadaki hiçbir şey kod çalıştıramaz. SVG çizimleri yeniden kurulur, bağlantılar sorulmadan açılmaz, bozuk ya da daha yeni sürüm dosyalar açıklamasıyla karşılanır.
- Uygulama kaydederken kapanırsa son yazdıkların geri gelir. Eski sürümlere dönebilirsin.

### Düzenleyici
- Üç bölüm: Belge, Hareket, Önizleme. Alt çubuk seçtiğin şeye göre değişir.
- Metin sayfadan sayfaya akar; başlık, liste, tablo, dipnot, kaynakça, üst ve alt bilgi, sayfa numarası var.
- Zaman çizelgesi, 18 hareket türü, anahtar kareler, yol çizme, sayfa geçişleri.
- PDF, Word, PowerPoint, resim, video, ses ve başka `.pagae` dosyaları içeri alınır.

### Efai ile üretim
- Konuyu yaz; Efai sayfaları hazırlasın. Seçtiğin bir şeyi sözle değiştirebilirsin; önce önizleme görürsün, istemezsen geri alırsın.

### Dışa aktarma
- PDF (sabit ya da medya ekli), Word, PowerPoint, MP4, tek dosyalık web sayfası, resimler. Neyin kaybolacağı önceden yazılır.

### Örnek belgeler
- Kara Delikler, İnsan Vücudu (3D katmanlar), Işığın Yolculuğu, Solmera One (kurgusal şirket), Fotosentez.

### Arayüz
- Tanıtım 11 sayfadan 4’e indi. Alt menü 7 sekmeden 5’e: Ana sayfa, Kitaplık, Efai, Oluştur, Pejo. Profil sol üstte.
- Ana sayfada kaldığın kitap ve hızlı düğmeler var. “Nasıl okumak istersin?” yalnız bir kez sorulur.
- Okuyucu araçları simgeli bir ızgara. Kitaptaki Efai paneli, Efai sekmesiyle aynı kara delik görünümünde.

### Düzeltilenler
- Tanıtımda seçilen dil hemen uygulanır. Arapçada yazılar sağa yaslanır.
- Başka uygulamadan gönderilen dosya, Pagae daha açılırken gelirse de alınır.
- Açılışta kitaplar yüklenirken “Rafın boş” yazısı görünmez.
- Açık temalarda gri yazıların karşıtlığı artırıldı; küçük düğmeler büyütüldü.

## 3.1.0 (versionCode 87) — Parmağın altında kalan sayfa, tek ses, ortak kara delik

3.0.0 yayımlanmadı; içindeki her şey bu sürümde. Logo eski kitap ve yıldızdır, tazelendi: arka plandaki iç çerçeve izi gitti, yıldız keskinleşti, çizim ortalandı.

### Sayfayı tutma ve çevirme
- Sayfa tam dokunduğun noktadan tutulur: köşe, kenar ya da sayfanın ortası. Kâğıt canlı çözülür, tutulan nokta parmaktan kaymaz.
- Bazı konumlarda kâğıt parmaktan birkaç piksel ayrı kalıyordu; artık her konumda parmağın altında.
- Tutuş yumuşak başlar. Önceden kâğıt ilk anda yukarı sıçrayıp elin önüne geçiyordu; bu, Blender referansıyla karşılaştırırken bulundu.
- Sayfa ile alttaki kâğıt yığını arasında görünen mavi noktalar gitti.
- Ses yalnızca sayfa numarası gerçekten değişince ve bir kez çalar. Vazgeçilen çekiş, ilk ve son sayfa, kesilen hareket ve arka plan sessizdir.

### Efai kara deliği
- Site, EfAi uygulaması ve Pagae aynı Blender kaynağını (`gargantua.blend`) kullanır. Dört düzey var: Efai sekmesinde zengin, orta güçteki telefonda orta, kitap sayfasında ve zayıf telefonda hafif, azaltılmış harekette duran.
- Görünmeyince çizim durur.

### Düzeltilenler
- Office düzenleyicide imleç yazarken başa dönmez. Küçük tablolar okunur boyda açılır, Office kitaplarında kalem düğmesi düzenleyiciyi açar.
- Sağdan sola okunan kitaplar 3D kitapta da sağdan sola çevrilir.
- Arama Türkçe büyük-küçük harfi (İ/i, I/ı) ve aksanları tanır.
- Son okunan sayfa uygulama aniden kapansa da kaybolmaz. Ekran kartı bağlamı kaybolunca kitap kendini toparlar.
- Yarım inmiş dosyalar açıklamasıyla açılır. Aynı dosya ikinci kez eklenmez.
- Seçim çubuğu alt menünün altında kalmaz; büyük yazı boyutunda menü taşmaz; "Sor" ve kalem düğmeleri sayfanın üstünü örtmez.
- Notlar sekmesi kitaplardaki işaretleri de gösterir. Deneme ekranlarının adları sade dille yazıldı.
- Uygulama her açılışta kitaplığı doğru dilde gösterir. Office kitaplarında düzenleme kalemi okuma çubuğunda görünür.
- Kitabın sayfasından başlayan geri kaydırması kitabı hemen kapatmaz, bir kez daha sorar (Android 14 ve üstü).
- Bir EPUB ya da çizgi roman, belleği dolduracak kadar büyüyen bir bölüm içeriyorsa açılması güvenle durdurulur.
- Not defterinde zararlı içerik çalıştırılamaz; uygulama yalnızca izinli adreslere bağlanır.

## 3.0.0 (versionCode 85) — Yeni sayfa hareketi, Efai sekmesi, EPUB ve çizgi roman, hesap

### 3D kitap
- **Sayfa hareketi Blender'da yapılan gerçek bir kâğıt yapraktan geliyor.** Kaldırma, kıvrılma, düşme ve yığına oturma tek hareket; sayfa yığına geçerken görüntü sıçramaz. Uygulama Blender'a bağımlı değil: hareket küçük bir veri dosyası olarak pakette.
- Web ve yerel 3D kitap aynı yaprağı kullanır.
- Kitabın arkasında kalan ve görünmeyen katmanlar artık çizilmiyor.
- Kapak malzemesi (deri, mat, parlak) ve parlaklık ayarı web kitabında da çalışıyor; önceden etkisizdi. Açık renkli kapaklar parlamada solmuyor.

### EPUB ve çizgi roman
- EPUB dosyaları bozuk paket, eksik içindekiler ve hatalı resimlere karşı dayanıklı; onarılabilen dosya açılır, açılamayan için nedeni söylenir.
- Yeni çizgi roman okuyucusu: CBZ ve resimlerden oluşan EPUB'lar için tek sayfa, çift sayfa ya da uzun şerit (webtoon); sağdan sola okuma; geniş taramaları iki sayfaya bölme. 3D kitapta açma seçeneği duruyor.
- EPUB kitapları kitaplıkta dosya adıyla değil kendi adıyla görünür.
- **Çalışma modu ve "bir dosyaya sor" artık EPUB ile de çalışır.**

### Efai
- **Efai sekmesi**: efeerzurum.com.tr'deki Efai ile aynı hizmet, aynı kara delik ve aynı görünüm. Sohbet geçmişi, kitap ekleme, akan yanıt, düzenleme ve yeniden deneme var.
- Kitap içi Efai bulunduğun sayfayla çalışmayı sürdürür.

### Pagae ile gelen kitap
- **Kara Delikler: Evrenin Derinlikleri ve Efai Intelligence**: hareketli resimleri olan, sayfadan Efai'ye soru sorulabilen, internetsiz okunan bir kitap. İstersen kaldırabilirsin.

### Hesap ve topluluk (isteğe bağlı)
- Okumak için hesap gerekmez. Sunucu açıldığında topluluk sekmesi belirir; o zamana kadar sekmede Profil durur.
- Kitaptan kısa alıntı ya da sayfanın bir parçasını kart olarak paylaşma, takip, beğeni, yorum, kaydetme, okuma listeleri, gizli hesap, engelleme ve bildirme.
- Kitap dosyası ve dosya adı hiçbir zaman gönderilmez. Alıntı ve kitap başına paylaşım sınırlarını sunucu uygular.
- Efai sohbetlerini cihazlar arasında eşitleme, yalnızca sen açarsan. Kopyalar şifreli saklanır, kapatınca silinir.
- Verilerini indirme ve hesabını silme uygulamada ve web sayfasında var.

### Görünüm
- **Yeni logo ve uygulama simgesi** ("Işık Aralığı"). Eski dosyalar `brand/old/` altında yedekte.
- Araçlar sayfasında arama kutusu var, en çok kullandığın araçlar üstte durur.
- Çalış sekmesi boşken kitaplarınla başlama önerir. Ana sayfada kitapların, çalışma alanlarının üstünde.
- Renkli düğmelerdeki yazılar daha okunaklı, küçük dokunma alanları büyütüldü.
- Çevrilmeden kalan metinler ve eski "Lumen" adları 12 dilde düzeltildi.

## 2.5.0 (versionCode 84) — Gerçek masa yüzeyleri, daha bağlamlı Efai

### 3D kitap: masa temaları
- **Altı yeni masa**: Ceviz, Meşe, Espresso, Mat Siyah, Beyaz Mermer, Keten. Yüzeyler Blender'da (Cycles) prosedürel malzemelerle hazırlanıp 1024² WebP'ye işlendi; altısı birlikte yalnızca 116 KB tutuyor.
- Masa hem web 3D kitapta hem yerel 3D kitapta kitabın arkasında görünür. Renderer değişmedi; mevcut arka plan resmi yolu kullanılıyor.
- Sekiz eski renk teması aynen duruyor ve varsayılan yine Ceviz Çalışma Odası. Bir masa resmi yüklenemezse tema kendi renkleriyle açılır.
- Blender sahnesi, betikler, 44 test render'ı ve sayfa çevirme animasyonu `experimental/blender-pipeline/` altında.

### Efai
- **"Bu sayfa" artık sayfa sınırında kopmuyor**: Önceki sayfanın sonu ile sonraki sayfanın başı da "yalnızca bağlam" diye işaretlenip gönderiliyor. Böylece sayfa arasında bölünen cümleler ve formüller anlaşılıyor.
- **Devam soruları**: "Daha kısa", "Örnek ver" gibi eylemler son soru-cevabı da gönderir, böylece neyi kastettiğini bilir.
- Belirsiz bir istekte Efai, soruyu nasıl anladığını tek satırla söyler.
- **Ayarlar → Efai'de hız özeti**: Bu telefondaki son yanıtların genel süresi, en yavaşı ve ilk kelimelerin gelme süresi gösterilir. Yalnızca telefonda tutulur, soru metni hiç saklanmaz; "Temizle" ile silinir.
- Analiz ve iyileştirme raporları: `docs/EFAI_ANALYSIS.md`, `docs/EFAI_IMPROVEMENTS.md`.
- Yeni metinler 12 dilin hepsine eklendi.

## 2.4.0 (versionCode 83) — Daha sade okuyucu, Word dışa aktarma

### Arayüz: daha az karmaşa
- **Okuyucu üst çubuğu sadeleşti**: 7 simge yerine Ara, Efai, **Araçlar** ve Okuma ayarları kaldı. Kitap adı artık okunabiliyor (önce iki harfe düşüyordu).
- **Araçlar** sayfası kategorilere ayrıldı: *İşaretle ve çalış*, *Okuma ve görünüm*, *Belge ve PDF araçları*, *Okumaların*, *Ayarlar*. Önceden 25'ten fazla seçenek tek listedeydi. Hiçbir özellik kaldırılmadı: Çiz ve açıklama ekle, Vurgular ve notlar ve Çalışma modu artık bu sayfanın en üstünde. Vurgu sayısı rozeti Araçlar düğmesinde görünür. Okuma ayarları paneli aynı kaldı ve "tüm seçenekler" yine aynı sayfaya gider.
- **Boş kitaplıkta ipucu kartları gösterilmiyor**: Kartlar boş raf rehberinin üstüne biniyordu. Kitap eklenince kartlar geri gelir.
- İpuçları ve açıklama metinleri yeni yerleri gösterecek biçimde güncellendi.

### Not defteri
- **Word (DOCX) dışa aktarma**: başlıklar, kalın/italik/altı çizili/üstü çizili/vurgu, yazı renkleri, madde ve numaralı listeler, yapılacaklar, alıntı, bilgi kutusu, kod, ayırıcı, tablo, web bağlantıları ve resimler (PNG/JPEG olmayanlar PNG'ye çevrilir) aktarılır. Word, Google Dokümanlar ve LibreOffice'te açılır. Yeni kütüphane eklenmedi; dosya elle yazılan WordprocessingML'dir.
- **Blokları sürükleyerek taşıma**: ⋮⋮ tutamacını sürükleyince blok yeni yerine gider; taşıma tek Geri al adımıdır. Tutamaca dokunmak yine blok menüsünü açar; menüdeki Yukarı/Aşağı taşı TalkBack için duruyor.

### Derleme ve güvenlik
- Kaynaktaki prototip imza yedeği ve açık şifresi kaldırıldı. Release imzası yalnızca `android/keystore.properties` dosyasından gelir.
- Gerçek upload anahtarıyla derlenen bir release'de `android/ads.properties` eksikse build durur. Böylece Play'e test reklam kimlikleriyle bir sürüm çıkamaz.
- GitHub Actions CI eklendi (`.github/workflows/ci.yml`): web testleri, proxy testleri, Android birim testleri, release lint ve imzasız release build.
- Yeni metinler 12 dilin hepsine eklendi.

## 2.3.0 (versionCode 82) — Not defteri: sürüm geçmişi, bilgi kutusu, HTML

### Not defteri
- **Sayfa geçmişi**: Bir sayfa değiştiğinde, sayfanın önceki hâli bir sürüm olarak not defteri dosyasında saklanır. En fazla 10 dakikada bir sürüm alınır. Her sayfa için en fazla 20 sürüm ve yaklaşık 200 KB tutulur. Sayfa menüsü → "Sayfa geçmişi" ekranında sürümler en yenisi üstte listelenir. Geri yükleme mevcut hâli de sürüm olarak saklar ve Geri al ile tek adımda geri alınır. Not defterinde artık bulunmayan resim ve dosyalar geri yüklenemez; kaç tane olduğu kullanıcıya söylenir.
- **Bilgi kutusu (callout)**: renkli, simgeli bir not, ipucu ya da uyarı bloğu. Simgeye dokununca 6 simge arasında geçilir (💡 ⚠️ ✅ ❗ 📌 ❓) ve renk simgeye göre değişir. 3D kitap görünümünde de çizilir. Markdown'a `> 💡 metin` biçiminde aktarılır ve geri okunur; TXT çıktısında da yer alır.
- **HTML dışa aktarma**: tek parça bir web sayfası. Resimler sayfanın içine gömülür; başlıklar, listeler, tablolar ve bilgi kutuları korunur. Her tarayıcıda ve Word'de açılır. İçerik temizlenir, uygulama içi bağlantılar dışarıda kırık bırakılmaz.
- Yeni metinler 12 dilin hepsine eklendi.
- Çökme günlüğü sayfa geçmişini taşımaz; geçmiş yalnızca kayıtlı dosyada tutulur. 2.3 öncesindeki not defterleri olduğu gibi açılır.

### Belgeler
- `docs/PRODUCT_AUDIT.md`: ürün denetimi ve rakip karşılaştırması.
- `docs/ROADMAP.md`: P0–P3 yol haritası ve 30/60/90 günlük plan.
- `store/ASO_2.3_DRAFT.md`: mağaza metni taslağı.

## 2.2.0 (versionCode 81) — "Project Ascension"

### Kitap Stüdyosu (yeni)
- Yeni içe aktarılan her kitaba varsayılan olarak türüne uygun bir **Pagae tasarımı** kapak verilir. Kapak telefonda, başlıktan/künyeden/ilk sayfa metninden prosedürel olarak çizilir; görüntü üreten bir yapay zekâ kullanılmaz.
- Tasarım her zaman "Pagae tasarımı — orijinal kapak değil" diye etiketlenir. Rafta ✦ rozeti vardır. **Orijinal kapak hiç silinmez** ve tek dokunuşla geri gelir.
- Üretim başarısız olursa içe aktarma yine çalışır ve orijinal kapak kalır; kapak hiçbir zaman boş olmaz.
- Editörde ön kapak, arka kapak, sırt, metinler (başlık, alt başlık, yazar, yayınevi satırı, arka metin), palet (otomatik okunabilirlik ve kontrast göstergesi), 4 yazı tipi, başlık boyutu ve hizası bulunur. Görseller galeriden, kameradan ya da kitabın ilk sayfasından eklenir.
- Doğal dilde (TR/EN) tasarım asistanı yalnızca adı geçen bölümü değiştirir; geri al, yinele, karşılaştır ve geçmişten geri yükle desteklenir.
- İsteğe bağlı Efai tasarımı yalnızca başlığı, yazarı, türü ve talimatı gönderir. Kitap ve görseller gönderilmez; gelen yanıt doğrulanır.
- 3D kitap modu kapak tahtalarında tasarımı kullanır.
- Ayarlar'da otomatik kapak açılıp kapatılabilir ve "Tasarımı olmayan tüm kitaplara kapak yap" seçeneği vardır.

### Not defteri 2.0
- Seçim balonu: kalın, italik, altı çizili, üstü çizili, vurgu, 6 yazı rengi (renk kaldırma dahil), bağlantı, sayfa bağlantısı ve ✦ Efai.
- Yazı tipi seçimi (sans, serif, mono); her not defterine ayrı kaydedilir.
- Çökme koruması: kaydedilmemiş düzenlemeler 250 ms içinde yerel günlüğe yazılır, uygulama kapanırsa bir sonraki açılışta geri yüklenir. Başarılı kayıttan sonra günlük silinir; eski günlükler yok sayılır.
- Yeni şablonlar: minimalist, üniversite dersi, matematik, proje planı, kitap özeti, araştırma, çizgili, kareli ve noktalı kâğıt. Toplam 15 şablon.
- **Okumadan nota**: okuyucudaki "Notlarıma ekle" düğmesi seçili metni kitabın kendi not defterine alıntı olarak ekler ve "Sayfa N" bağlantısı koyar. Bu bağlantıya dokunmak kitabı o sayfada açar. Kitap silinmişse bunu açıkça söyler.
- Ekle menüsünde **Hızlı not**: doğrudan boş bir sayfa açar.

### Efai not asistanı (yeni)
- Özetle, açıkla, ana noktalar, sınav soruları, kartlar, eksikler, başlıklarla düzenle, matematiği düzenle, çalışma planı.
- Yalnızca kullanıcı isteyince çalışır ve önce önizleme gösterir. "Ekle" denmedikçe notlar değişmez. Ekleme tek adımda geri alınır, yeni sayfa olarak da eklenebilir.
- Kaç karakterin gönderileceği önceden gösterilir. İlk kullanımda bir kez onay istenir. "Yalnızca telefonda" modunda asistan devre dışıdır.

### Kolay erişim ve tarayıcı
- Tarayıcı bitiş ekranı "Henüz hiçbir yere kaydedilmedi" der ve üç net seçenek sunar: Pagae kütüphaneme kaydet ve aç / Telefonun İndirilenler klasörü (Download/Pagae) / Klasör seç….

### Kütüphane
- "Okunacaklar" listesi (menüden ekle/çıkar, "Okunacaklar · N" çipi).
- Kapak menüsünden Kitap Stüdyosu açılır.
- Kitap silinirken bağlantılı not defterlerinin ve notların kaldığı, bağlantıların kitabın gittiğini söyleyeceği açıkça yazar.

### Diğer
- 221 yeni arayüz metni 12 dilde (tr, en, de, es, fr, it, pt, ru, ar, hi, ja, ko, zh).
