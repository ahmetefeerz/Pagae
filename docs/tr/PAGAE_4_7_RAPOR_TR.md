# Pagae 4.7.0 (versionCode 98) — rapor

*29 Aralık 2026. 4.6 (arayüz) ve 4.7'yi (yaşayan kara delik, kitap fiziği) birlikte anlatır. Karşılaştırma tabanı 4.5.0 (96).
Teknik ayrıntı: [Efai sahnesi](../EFAI_SCENE.md)*

## 1. İncelenen
- Efai sahnesi, kamera, ses ve sohbet olaylarının birbirini nasıl izlediği. Her biri yapay zekânın durumunu ayrı ayrı takip ediyordu.
- Sayfaların kitaptan ayrılışı. Yapraklar cilde bağlı değildi, kitabın çevresinde süzülüyor gibi duruyordu.
- Uygulamanın bütün simgeleri, düğmelerin dokunuşa yanıtı, sekme geçişleri.
- Referans video: yeni bir dosya gelmedi, `Pagae kara delik story.mp4` kullanıldı.

## 2. Yeni yapılan
- Merkezî durum motoru: `web/js/efworld.js`. Üç ritim, altı çalışma biçimi, dokuz soru türü, on küçük olay.
- Ses: `web/js/efsound.js`, `SceneAudio.kt`. Kayıt kullanılmaz, her şey telefonda üretilir.
- Uygulama içinde konuşma ve dinleme: `web/js/efvoice.js`, `VoiceInput.kt`.
- Efai ayar merkezi: `web/js/efset.js`.
- Blender'da modellenmiş 68 nesne simge ve düğmelerin dokunuş dili: `tools/objects/`, `web/js/feel.js`.

## 3. Yeniden kurulan
- Kitabın yaprakları (`web/js/efpages.js`): ciltte tutunan, boyu değişmeden bükülen, sonra kopan zincirler.
- Kalite düzeyleri ve telefon zorlanınca izlenen sıra. Çözünürlük en son düşer.
- Sahnenin açılışı: program derlemesi artık uygulamayı bekletmez.
- Açılış filmi ve yedek filmler.

## 4. Varlıkların yeri
| Ne | Kaynak | Uygulamadaki dosya |
|---|---|---|
| Kitap ve sayfa bükülmesi | `tools/efai_universe/scenes/book.blend`, `flutter.blend`, `book.py`, `flutter.py`, `paper.py` | `web/assets/efai/` |
| 68 simge | `tools/objects/objects.py`, `render.sh`, `sheet.py` | `web/img/obj/`, `web/css/objects.css` |
| Açılış filmi | `tools/efai_universe/opening.js`, `opening.sh` | `android/app/src/main/res/raw/opening*.mp4` |
| Yedek filmler | `tools/efai_universe/film.py` | `web/assets/efai/film-*.webm`, `still-*.webp` |
| Raf kitabı | `tools/home_shelf/scenes/book.blend`, `book.py` | `web/assets/home/book.glb` |
| Three.js paketi (raf ve örnek modeller) | `tools/three/entry.js` | `web/vendor/three.pagae.min.mjs` |

Kara delik Three.js ile değil, Pagae'nin kendi WebGL 2 motoruyla çizilir: `web/js/efspace.js`, `efpages.js`, `efsim.js`.

## 5. Ölçümler
**Gerçek telefonda ölçüm yapılmadı.** Emülatör: Android 16, 60 Hz. Bilgisayar: RTX 4060.

**Efai ilk açılırken ana iş parçacığının durduğu süre** (bilgisayar, 4 kat yavaşlatılmış işlemci)

| 4.5.0 | 4.7.0 |
|---|---|
| 2350–2714 ms | 102–155 ms |

Bu sırada dokunuşlar yanıt alır. Ekran kartı sürücüsü ilk çizimde görüntüyü yine de kısa süre tutabilir: OpenGL ile en uzun boşluk 283'ten 417 ms'ye
çıktı, Vulkan ile 117 ms'de kaldı, Direct3D 11 ile 1,6–3,2 s ölçüldü (Android'de kullanılmaz).

**Kaydırma** (emülatör, aynı gün, ardı ardına; geciken kare ve 99. yüzdelik)

| | 4.5.0 | 4.7.0 |
|---|---|---|
| Ana sayfa | %4,13 · 31 ms | %4,07 · 25 ms |
| Ana sayfa rafı | %0,30 · 19 ms | %0,60 · 26 ms |
| Kitaplık | %15,29 · 34 ms | %11,63 · 30 ms |

Tek ölçüm; farklar ölçüm oynaklığı içinde sayılmalı. Yavaşlama görülmedi.

**Açılış filmi** (emülatör, altı soğuk başlangıç): 267–451 ms sonra başladı. Film içindeki en uzun boşluk beş denemede 74 ms ve altında, kurulumdan
hemen sonraki ilk denemede 175 ms. İki denemede filmin bittiği anda son kare 184–187 ms durdu.

**Bir karenin süresi** (bilgisayar, ms, uzak bakış | yakın bakış)

| Düzey | 4.5.0 | 4.7.0 |
|---|---|---|
| Ultra | 4,00 · 6,56 | 4,09 · 5,22 |
| Yüksek | 1,71 · 2,35 | 1,81 · 2,19 |
| Dengeli | 0,83 · 1,10 | 1,02 · 1,04 |
| Performans | 0,34 · 0,46 | 0,58 · 0,62 |

Performans düzeyi daha pahalı oldu, çünkü artık 412×855 yerine 618×1283 noktayla çiziliyor. Ultra'ya göre hata 22,1'den 12,3'e indi.

**Uzun kullanım** (bilgisayar; 240 sekme değişimi, 16 soru, 12 kez SPACE): bellek 7,2 → 7,8 MB, ekran kartı nesnelerinin sayısı hiç değişmedi, tek çizim
döngüsü çalıştı, hata yok.

**Yapraklar** (150 kare): boy 0,965–1,004; cilt kenarı oluktan en çok 0,004 sayfa uzakta; iki yaprağın köşesi 1536 çiftin 27'sinde hafifçe birbirine değiyor.

**Ses**: dinlenirken −30,7 dB, çalışırken −21,3 dB, tepe −9,4 dB.

**Bellek** (emülatör, Efai sekmesi açık, üç sürecin toplam PSS değeri): 258 MB. 4.5.0 ile aynı koşulda karşılaştırılmadı.

**Paket boyu**

| | 4.5.0 | 4.7.0 | Fark |
|---|---|---|---|
| AAB | 66.248.793 B | 67.212.772 B | +963.979 B |
| APK | 73.862.080 B | 74.823.598 B | +961.518 B |

Artışın çoğu 68 simgenin resimleri (640 KB) ve daha hareketli açılış filmleri (268 KB). İzinler ve imza sertifikası 4.5.0 ile aynı.

Play Console'a göre yeni yüklemenin indirme boyu 53,5 MB; yayındaki 4.4.0'a göre 12,8 MB fazla. Bu üç sürümün toplamıdır. Play bunun için engelleyici
olmayan bir uyarı verdi.

## 6. Yolda bulunan hatalar
- Mikrofon izni ilk kez verildiğinde telefon dinliyor, ekran bunu göstermiyordu. Düzeltildi, testi eklendi.
- Açılış filminde hiçbir sayfa kitaptan ayrılmıyordu. Film yeniden çekildi.
- Çok yavaş telefon canlı sahneden filme hiç geçemiyordu. Düzeltildi.
- ş, ö, ç ve Kiril harfleriyle başlayan sözcükler soru türü bulunurken görülmüyordu. Düzeltildi.
- Ayarlardaki kaydırıcıların ekran okuyucu için adı yoktu. Eklendi.

## 7. Testler
| Ne | Sonuç |
|---|---|
| `node tests/run.js` (gerçek ekran kartıyla) | 327 geçti, 1 kaldı |
| `cover`, `proxy`, `report` testleri | hepsi geçti |
| `gradlew test` | 169 test, 0 hata, 2 atlanan |
| `lintRelease`, `bundleRelease`, `assembleRelease` | başarılı |
| Eksik çeviri | 0 (13 dil) |
| Emülatör | 4.5.0'ın üstüne kuruldu, kitaplar ve albümler yerinde; çökme ve donma kaydı yok |

Kalan test ("3D book: a point of the page is found where the bent paper is really drawn") 4.4.0'dan beri yalnızca bilgisayarın ekran kartıyla düşüyor:
1,5 yerine 2,2 noktalık sapma. Yazılımla çizimde geçiyor.

Emülatörde denenenler: açılış, sekmeler, 3D raf, Efai'ye soru ve yanıt, ortam sesi ve ses odağı, mikrofon izni, ayarlar, SPACE'in sinematik ve bilimsel
görünümü, etkileşimli belge, 3D albüm. Bilgisayarda ayrıca: hareket azaltılmış görünüm, geniş ekran, yedek film.

## 8. Kalan sınırlar
- Gerçek telefonda deneme yapılmadı: açılışın ilk saniyesi, ısınma, pil ve sesin hoparlördeki dengesi görülmedi.
- Konuşma tanıma emülatörde başladı ve doğru bitti, ama emülatörde konuşan biri olmadığı için söz tanıma denenmedi.
- Konuşma tanımanın varlığı ve internet gerektirip gerektirmediği telefona bağlıdır.
- `credits.test.js` bir Redis sunucusu istediği için koşulmadı.
- Gizlilik metnine mikrofon paragrafı eklendi; yayımlanan Google belgesinin de aynı biçimde güncellenmesi gerekir.
