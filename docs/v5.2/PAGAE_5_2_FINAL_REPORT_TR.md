# Pagae 5.2.0 (102) — Akıcılık · Son rapor

Durum: **sürüm adayı**. Dal: `feature/pagae-5.2-fluidity`, başlangıç noktası `checkpoint/5.1.0`. GitHub'a gönderilmedi, Play'e yüklenmedi.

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

## 3. Rust / yerel kod
Eklenmedi. Fizik adımı 60 Hz'de 16,7 ms, 120 Hz'de 8,3 ms olan kare süresinin küçük bir bölümü. Ayrı bir yerel modül, taşıma maliyeti ve paket boyutu getirir; ölçüm bunu haklı çıkarmıyor.

## 4. Ses
- **Sayfa:** ses, ekrandaki kâğıdın hareketinden üretilir (sürtünme, bükülme, hava, iniş). İnce, normal, parlak ve ağır kâğıt ayrıdır. İniş sesi, görüntü ve titreşimle aynı ana denk gelecek şekilde önceden hesaplanır. Kâğıt durunca ses susar.
- **Efai:** ortam sesi kameranın uzaklığına ve yönüne göre süzülür ve yer değiştirir. Bu bir sanatsal seslendirmedir, bir kara deliğin kaydı ya da bilimsel ses karşılığı değildir.
- **Sesli okuma:** kısaltma, sıra sayısı ve baş harfler cümle sonu sayılmaz; paragraf arasında kısa durak vardır. Konuşurken sayfa sesi geri çekilir.
- **Yeni tınılar:** Efai → Görünüm → Ses → Tını altında "Derin uzay" ve "Yaşayan kütüphane". Varsayılan değişmedi.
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

Model uygulamada yoktur ve telefonda müzik üretilmez. Parça akıtılarak çalınır, sonu başına 6 saniyede karışır. Araç `_audio_lab/` klasöründe, uygulamanın ve deponun dışındadır.

## 5. Beceriler
- **Kitchen UI:** bu adla güvenilir biçimde tanınabilen bir beceri bulunamadı. Benzer adlı "kitchen sink" paketi başka bir şey olduğu için kurulmadı. Güvenilir seçenekler: Anthropic `frontend-design`, Addy Osmani `frontend-ui-engineering`, `ibelick/ui-skills`.
- Projede zaten bulunan tasarım, hareket, sayfa animasyonu ve çeviri becerilerinin kurallarına uyuldu. Yeni beceri kurulmadı, mevcut Claude ayarlarına dokunulmadı.

## 6. Eski sorunlar
| Sorun | Durum |
|---|---|
| 3B kitapta nokta sapması | İlgili test bu bilgisayarda geçti, sınırı değiştirilmedi. Son ses değişikliklerinden önce çalıştı |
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
<!-- SMOKE -->

## 9. Bilinen sınırlar
- Gerçek telefonda denenmedi; 90/120 Hz, ısı ve pil ölçülmedi.
- Tam test takımı bu sürümde çalıştırılmadı. Değişen testler (`08_gfx`, `18_v18`, `31_curl`) yazıldı, hepsi birlikte çalıştırılmadı.
- Paket, iki müzik parçası nedeniyle yaklaşık 1,8 MB büyür.

## 10. Dosyalar
<!-- FILES -->
