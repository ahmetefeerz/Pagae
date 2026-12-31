# Pagae 5.2.0 (102) — Akıcılık · Son rapor

Durum: **sürüm adayı**. Dal: `feature/pagae-5.2-fluidity`, başlangıç noktası `checkpoint/5.1.0`. 31 Aralık 2026: dal GitHub'a gönderildi, 102 (5.2.0) Play Console'da üretim için Google incelemesine gönderildi.

## 1. Titreme ve siyah kare: bulunan nedenler

| Neden | Düzeltme |
|---|---|
| Tuvalin boyutuna yeniden değer atamak resmi siler; yeni çizim bir kare sonra geliyordu | Boyut aynıysa dokunulmaz, değiştiyse aynı anda yeniden çizilir (`engine.js`, `reader.js`) |
| Hareket başlayınca ve bitince çözünürlük değişiyordu | Dururken ve hareket ederken aynı çözünürlük |
| Kalite düzeyi sayfa dönerken değişebiliyordu | Değişim sayfa durgunken tek adımda yapılır (`gfx.js`) |
| Elle seçilen düzey kendiliğinden düşüyor ve öyle kaydediliyordu | Elle seçilen düzey hiç değişmez; Otomatik düzeyde ölçüm penceresi, bekleme süreleri ve ısı için ayrı eşik var |
| Telefonda kaydırırken sayfa yığını her karede yeniden kuruluyordu | Yığın yalnızca yer değiştirir |
| Ekran kartı bağlantısı koparsa raf boş kalabiliyordu | Sahne yeniden kurulur; arka plandan dönüşte yeniden çizilir |

Isı koruması duruyor. Doku, gölge, yansıma, animasyon süresi ve çözünürlük azaltılmadı.

## 2. Hız, bellek, pil
- Shader değerleri yalnızca değişince gönderilir, matris dizisi yeniden kullanılır.
- Artık beklenmeyen PDF çizimi yarıda kesilir. Ön hazırlık okuma yönüne göre sıralanır.
- Efai yanıtı akarken yalnızca değişen bölüm yenilenir. Uzakta kalan eski mesajlar çizilmez.
- Android bellek uyarısı verince (`onTrimMemory`) ekranda olmayan sahneler ve sayfa resimleri bırakılır.
- Kitaplığın ikinci kopyası, sayfa dönerken bekler.
- Sayfa sesi 20 saniye kullanılmayınca ses motoru uyur.

**Ölçüm (yalnızca bu bilgisayarda, Node):** kâğıt fiziğinin bir adımı 121 noktada ortanca 0,50 / 0,55 / 0,65 ms (normal / yüksek / ultra), en yavaş %1'lik dilim en çok 0,8 ms. Telefonda kare süresi, bellek ve pil ölçülmedi; bu yüzden "şu kadar hızlandı" denemez.

### Kara delik sahnesi
Kullanıcı bildirimi: yakınlaştırma ve harekette, en çok Zümrüt Uçurum'da kasma.

**Bulunan darboğazlar**
- Karenin yaklaşık %70'i ışın izlemede, bunun yaklaşık %80'i diskin içindeki madde örneklerinde geçiyordu (ışın başına ortalama 12–40 örnek). Maliyet doku okumadan çok matematikti.
- Zamana ve yarıçapa bağlı aynı sayılar her örnekte yeniden hesaplanıyordu.
- Yük ayarı 48 kare bekliyor, sonra yavaşça tepki veriyordu; parmak hareketi bittiğinde ancak devreye giriyordu.
- 60 kare sınırı 90 Hz ekranda her iki görüntüden birini atlıyor, 45 kareye düşürüyordu.

**Yapılanlar**
- Sıcaklık renkleri ve yarıçapa bağlı değerler 1024 × 4'lük bir tabloya, yalnızca renk ya da delik değişince yazılır. Zamana bağlı olanlar kare başına bir kez hesaplanır.
- Örnekler yalnızca maddenin içine ve görüntüye katkısı olan yere konur.
- Yıldız olmayan noktada arkadaki gaz dokusu okunmaz.
- Kare kare tepki veren hız ayarı: önce ışın sayısı, o da yetmezse son geçişin çözünürlüğü geçici olarak azalır (hareket sırasında en az %62, dururken %85 genişlik). Telefon yetişince geri çıkar. Grafik düzeyleri, efektler ve dokular aynıdır.

**Ölçüm (bu bilgisayar, RTX 4060 Laptop, Vulkan; telefon değil)**

| Işın geçişi, "Yüksek" düzey | Önce | Sonra |
|---|---|---|
| Zümrüt, uzak | 1,48 ms | 0,97 ms |
| Zümrüt, orta | 2,44 ms | 1,70 ms |
| Zümrüt, çok yakın | 2,59 ms | 2,11 ms |
| Zümrüt, yukarıdan | 1,90 ms | 1,62 ms |

| Zayıf telefon taklidi (her çizim 16 kez) | Önce | Sonra |
|---|---|---|
| Yakınlaştırma | 22 kare/sn | 61 kare/sn |
| Döndürme | 21 kare/sn | 57 kare/sn |

Bu değerler bir telefonun kare hızı değildir; aynı yük altında iki sürümün oranını gösterir. İkinci tablodaki kazancın çoğu geçici olarak azalan çözünürlükten gelir.

**İkinci hız turu** (yukarıdakinin üstüne)
- Gökyüzünün yumuşak ışığı (gaz, galaksi kuşağı) ayrı, küçük bir geçişte hesaplanır; içinde birkaç noktadan ince ayrıntı yoktur. Son geçiş 0,63 ms'den 0,56 ms'ye indi.
- Telefonun her geçişten önce eski resmi bellekten boşuna okuması kapatıldı. Bu, telefon ekran kartlarına özgü bir yüktür; kazancı bu bilgisayarda ölçülemez.
- Telefonun yetişebildiği hız düzey düzey hatırlanır. Eskiden her sahne değişiminde ve her açılışta silinip takılarak yeniden öğreniliyordu.
- Kamera hızlanınca ışınlar kare gecikmeden önce en çok %30 azalır. Yakınlaştırırken diskteki gaz, uzaklığına göre taşınır.
- Sahne durunca resim artık her zaman tam ışınla çizilir. Önceden, hız ayarı devredeyken durursa eksik ışınla kalabiliyordu.

| Taklit yük | Yakınlaştırma, önceki tur | Yakınlaştırma, bu tur |
|---|---|---|
| Her çizim 6 kez | en yavaş %5 kare 20,8 ms, ışın %92 | 14 ms, ışın %100 |
| Her çizim 16 kez | 58 kare/sn | 58 kare/sn (ek kazanç yok) |

Durağan görüntü on sahne ve üç temada önceki turla karşılaştırıldı: ortalama fark 255 üzerinden en çok 0,8. Hareket hâlindeki kareler üç sahnede gözle karşılaştırıldı.

**Görüntü:** tablo görüntüyü değiştirmez (jetsiz M87'de ortalama parlaklık farkı eskisiyle aynı). Daha az örnek ölçülebilir ama gözle seçilemeyen bir gürültü ekler: 0–1 ölçeğinde en kötü durumda 0,018, önce 0,009. Ardından bilerek yapılanlar: gölgenin üstüne sızan ışıltı azaltıldı, ışık halkası %30 parlatıldı, Zümrüt'ün paleti derinleştirildi, fışkırmalara sarmal iplikler eklendi. On sahne ve üç tema tek tek çizilip bakıldı.

## 3. Rust / yerel kod
Eklenmedi. Fizik adımı 60 Hz'de 16,7 ms, 120 Hz'de 8,3 ms olan kare süresinin küçük bir bölümü. Ayrı bir yerel modül, taşıma maliyeti ve paket boyutu getirir; ölçüm bunu haklı çıkarmıyor.

## 4. Ses
- **Sayfa:** ses, ekrandaki kâğıdın hareketinden üretilir (sürtünme, bükülme, hava, iniş). İnce, normal, parlak ve ağır kâğıt ayrıdır. İniş sesi, görüntü ve titreşimle aynı ana denk gelecek şekilde önceden hesaplanır. Kâğıt durunca ses susar.
- **Efai:** ortam sesi kameranın uzaklığına ve yönüne göre süzülür ve yer değiştirir. Bu bir sanatsal seslendirmedir, bir kara deliğin kaydı ya da bilimsel ses karşılığı değildir.
- **Sesli okuma:** kısaltma, sıra sayısı ve baş harfler cümle sonu sayılmaz; paragraf arasında kısa durak vardır. Konuşurken sayfa sesi geri çekilir.
- **Yeni tınılar:** Efai → ⋯ → Kara delik → Ses → Tını altında "Derin uzay" ve "Yaşayan kütüphane". Varsayılan değişmedi.
- Karşılaştırma dosyaları `development/audio/comparison/` içinde (eski ve yeni sayfa sesi). Hangisinin daha iyi olduğuna kulak karar verir; dinleme değerlendirmesi yapılmadı.

### ACE-Step
| | |
|---|---|
| Araç | ACE-Step 1.5, işleme `2e59c9d0`, `acestep-v15-turbo`, dil modeli kullanılmadı |
| Lisans | Kod ve ağırlıklar MIT |
| Bilgisayar | RTX 4060 Laptop 8 GB; en çok 6,2 GB ekran belleği; 90 saniyelik parça 7–9 saniyede |
| Ayar | 8 adım, guidance 1.0, shift 3.0, 60 bpm, 48 kHz stereo |
| Üretilen | A–F adayları ve ek denemelerle toplam 13 parça |
| Seçilen | `A2` (tohum 520111) → `deep_space.ogg`, 88 sn, 914 KB · `D4` (tohum 520434) → `living_library.ogg`, 86 sn, 894 KB |

Elenenler: ilk A, telefon hoparlörünün çalamadığı kadar kalındı; ilk D adaylarında tıkırtı vardı. Seçim ölçüm ve spektrumla yapıldı. B, C, E ve F uygulamaya eklenmedi.

İstemler (ortak baş: *instrumental, beatless, no drums, no percussion, no vocals, slow evolving, soft dynamics, warm, clean, spacious, no melody hook*):
- **A2:** ambient pad, continuous sustained warm mid-range synth pads, choir-like air, distant shimmering harmonics, vast empty space, little bass, steady level (E minor)
- **D4:** warm ambient pad, sustained soft string ensemble and mellow synth, legato, seamless, smooth, slow chord changes, cozy, steady quiet level, no piano, no plucks, no attacks (F major)

Model uygulamada yoktur ve telefonda müzik üretilmez. Parça Efai'nin ses motorunun içinde 24 kHz'de açılır (yalnızca bu tını seçiliyken yaklaşık 16 MB bellek), sonu başına 6 saniyede karışır. Araç `_audio_lab/` klasöründe, uygulamanın ve deponun dışındadır.

## 5. Beceriler
- **Kitchen UI:** bu adla güvenilir biçimde tanınabilen bir beceri bulunamadı. Benzer adlı "kitchen sink" paketi başka bir şey olduğu için kurulmadı. Güvenilir seçenekler: Anthropic `frontend-design`, Addy Osmani `frontend-ui-engineering`, `ibelick/ui-skills`.
- Projede zaten bulunan tasarım, hareket, sayfa animasyonu ve çeviri becerilerinin kurallarına uyuldu. Yeni beceri kurulmadı, mevcut Claude ayarlarına dokunulmadı.

## 6. Eski sorunlar
| Sorun | Durum |
|---|---|
| 3B kitapta nokta sapması | İlgili test bu bilgisayarda geçti, sınırı değiştirilmedi. Son ses değişikliklerinden önce çalıştı |
| Başka uygulamadan dosya açınca ikinci kopya | Tek kopya çalışır. Bu değişiklik ilk hâliyle, Pagae kapalıyken dosya açınca çöküyordu; son denemede bulundu ve düzeltildi |
| Hızlı açılışta düz kapaklar, eksik "Okumaya devam et" | Raf, kapak kodu yüklenince yeniden çizilir |
| "Ekranı açık tut" düğmesi | Gerçek durumu gösterir |
| İşaret silinince kalan kart | Hiç sorulmamış kart işaretle birlikte gider, geri alınca döner. Yanıtlanan kart kalır |
| Yanıt ve kitap farklı dilde | En yakın cümle gösterilir ve tahmin olduğu yazılır |
| Yedekleme sırasında takılma | Kopyalama sayfa dönerken bekler |
| Uzun süre arka planda kalınca siyah ekran, kopan ekran kartı | Geri dönüşte yeniden çizilir, kopan sahne yeniden kurulur |
| İkinci kopyanın kapladığı yer | Bilerek korundu; azaltmak kurtarmayı zayıflatır |
| Güncellemeden sonra ayarlar | İkinci kopya yalnızca eksik ayarı geri koyar, var olanı ezmez |
| Atlanan 2 Kotlin testi, Redis isteyen `credits.test.js` | Değişmedi, bu sürümde çalıştırılmadı |

## 7. Arayüz
Yeni düğme ya da menü yok. Boş kitaplıkta örnek kart hizalandı. Örnek belge şeridi ve Pejo süzgeçleri ekran kenarına kadar uzanıyor.

## 8. Son deneme
Android 16 emülatörü, imzalı yayın paketi, eski sürümün üstüne kurulum. Gerçek telefon değildir. "Önceki derleme" notu, o maddenin son hız turundan önceki 5.2 paketinde denendiğini gösterir.

| Deneme | Sonuç |
|---|---|
| Güncelleme, açılış | Kuruldu, veriler korundu; açılış 0,5–0,7 sn |
| Pagae kapalıyken Dosyalar'dan kitap açma | Açıldı, tek kopya. İlk denemede çökmüştü, düzeltildi; iki dosyayla yinelendi |
| Pagae açıkken dosya açma | Aynı kopyada açıldı |
| Sayfa çevirme | 9 geri (28 → 19), 12 ileri (19 → 31); hepsi sayıldı |
| Hiç ara vermeden 90 ms'lik kaydırmalar | 8 kaydırmanın 2'si sayıldı (önceki derleme) |
| Hızlı yeniden açılışta kapaklar ve devam şeridi | İki açılışta da yerinde |
| Zümrüt, döndürme | 621 karede 1 takılma (%0,16), kare süresi ortanca 22 ms, %95 27 ms |
| Zümrüt, çift dokunup yakınlaştırma | 665 karede 3 takılma (%0,45), ortanca 20 ms, %95 28 ms |
| Kara delik kalitesi: Ultra, Performans, Yüksek, Otomatik | Geçti, siyah kare görülmedi |
| Kapatıp açma | Okuma yeri (31/40), kitaplık ve Zümrüt teması korundu |
| Efai ortam sesi, ayarlar ekranı | Çalıştı, çıkınca ses durdu (önceki derleme) |
| İki parmakla yakınlaştırma, sayfa sesinin kulakla dinlenmesi | Denenmedi |

## 9. Bilinen sınırlar
- Gerçek telefonda denenmedi; 90/120 Hz, ısı ve pil ölçülmedi.
- Kara deliğin beş testi son kodla gerçek ekran kartında geçti. "life of the scene" testi, işlemciyle çizilen varsayılan kipte bu bilgisayarda bu turdan önceki kodla da düşüyor (1,5 saniyede hiç kare gelmiyor); bu kipte geçmiş sayılmamalı.
- Zümrüt'ün gözlemevindeki önizleme filmi önceden çizilmiştir ve eski renkleri gösterir.
- Tam test takımı bu sürümde çalıştırılmadı. Değişen testler (`08_gfx`, `18_v18`, `31_curl`) yazıldı, hepsi birlikte çalıştırılmadı.
- Paket, iki müzik parçası nedeniyle yaklaşık 1,8 MB büyür.

## 10. Dosyalar
| Dosya | Boyut | SHA-256 |
|---|---|---|
| `release/Pagae_5.2.0_102_play-upload-signed.apk` | 80.1 MB | `582a6c750f9e691c…` |
| `release/Pagae_5.2.0_102_play-upload-signed.aab` | 72.8 MB | `01241678f01ff0f4…` |

Kaynak kod: `release/Pagae_5.2.0_kaynak.zip`. Dal: `feature/pagae-5.2-fluidity` (GitHub'da).
