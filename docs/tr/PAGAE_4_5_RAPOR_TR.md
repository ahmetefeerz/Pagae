# Pagae 4.5.0 (versionCode 96) — rapor

## 1. İncelenen
- 4.4.0'ın Efai sahnesi, 3D okuyucunun malzemeleri, açılış filmi, ana sayfa ve kitaplık kaydırması; bunların emülatör ve bilgisayar ölçümleri.
- Açılıştaki takılmanın nedeni: film `TextureView` üzerinde oynuyordu, her kare web görünümünü kuran meşgul ana iş parçacığından geçiyordu.

## 2. Yeni yapılan
- Kitap, kopan sayfalar, bilimsel simülasyon ve aralarındaki geçiş (`web/js/efpages.js`, `efsim.js`, `eftale.js`, `effilm.js`).
- 3D raf (`web/js/homestage.js`), açılış filmi ve oynatıcısı (`OpeningFilm.kt`).

## 3. Yeniden kurulan
- Kara deliğin çevresi, açılış, ana sayfanın üst bölümü, okuyucudaki kâğıt ve cilt yüzeyleri (`web/js/bookmatter.js`).

## 4. Varlıkların yeri
| Ne | Kaynak (Blender) | Uygulamadaki dosya |
|---|---|---|
| Kitap ve sayfalar | `tools/efai_universe/scenes/*.blend`, `book.py`, `flutter.py`, `paper.py` | `web/assets/efai/` |
| Açılış filmi | `tools/efai_universe/opening.sh` | `android/app/src/main/res/raw/opening*.mp4` |
| Raf kitabı | `tools/home_shelf/scenes/book.blend`, `book.py` | `web/assets/home/` |
| Kâğıt ve deri | `tools/book_matter/make.py` | `web/assets/book/` |
| Three.js paketi | `tools/three/entry.js` | `web/vendor/three.pagae.min.mjs` |

## 5. Ölçümler
Gerçek telefonda ölçüm yapılmadı. Emülatör: Android 16, 60 Hz. Bilgisayar: RTX 4060.

**Açılış (emülatör, soğuk başlangıç, üçer deneme)**

| | Film kaç ms sonra başlıyor | Filmdeki en uzun boşluk |
|---|---|---|
| 4.4.0 | 764, 732, 1511 | 434, 468, 533 ms |
| 4.5.0 | 309, 274, 305 | 59, 60, 87 ms |

**Efai sahnesi (bilgisayar, 585×1176, kare başına ms; yakın / uzak bakış)**

| Seviye | 4.4.0 | 4.5.0 sinematik | 4.5.0 bilimsel |
|---|---|---|---|
| Ultra | 2,20 / 1,18 | 2,95 / 1,56 | 0,71 / 0,64 |
| Yüksek | 0,95 / 0,65 | 1,36 / 0,89 | 0,55 / 0,50 |
| Dengeli | 0,67 / 0,45 | 0,99 / 0,60 | 0,40 / 0,38 |
| Performans | 0,35 / 0,37 | 0,64 / 0,39 | 0,32 / 0,31 |

Sinematik sahne kitap ve binlerce sayfa yüzünden 4.4.0'dan pahalıdır. Otomatik kalite yavaş telefonda seviyeyi düşürür.

**Okuyucu (bilgisayar, kare başına ms):** Normal 0,250 → 0,222, Yüksek 0,195 → 0,174, Ultra 0,324 → 0,278.

**Kaydırma (emülatör, 4.5.0, bilgisayar boştayken):** ana sayfa 218 karede %3,67 geç, raf 333 karede %0,30, kitaplık 87 karede %9,20; karelerin %99'u 18 ms ve altında. 4.4.0'ın emülatör değerleri bilgisayar meşgulken alındığı için karşılaştırma yapılmadı.

**Kaydırma (bilgisayar, işlemci 6 kat yavaşlatılmış, 150 kitap):** ana sayfada düşen kare 2 / 405, rafta yaklaşık %3, kitaplıkta 0; 50 ms'yi aşan iş yok.

**Boyut:** AAB 54,3 → 66,2 MB, APK 62,0 → 73,9 MB. Açılış filmleri 7,8 MB, kara delik filmleri 3,2 MB, kitap ve kâğıt dokuları 1,3 MB; eski filmlerin çıkması −0,6 MB.

## 6. Yolda bulunan hatalar
- Kapak açılışının son karesi okuma karesinden farklı ciltle çiziliyordu (yeni malzeme). Farklı piksel 3774'ten 104'e indi.
- Otomatik kalite sakin bir an beklerken parmakla tutulan sayfa sürekli yeniden çiziliyordu. 4.4.0'da da vardı, düzeltildi.

## 7. Testler
- `node tests/run.js` (gerçek ekran kartı, PHP ile): 313 geçti, 2 kaldı (bkz. 8). Kalan ikisi yazılımla çizimde geçti.
- `./gradlew test lintRelease bundleRelease assembleRelease`: başarılı. Kotlin: 165 test, 2 atlandı, 0 hata.
- `cover`, `proxy`, `report` testleri geçti; `tools/i18n_missing.js` boş döndü (13 dil tam).
- Emülatörde açılış, ana sayfa, kitaplık elle denendi; günlükte çökme yok.

## 8. Kalan sınırlar
- Gerçek telefon ölçümü yok: hız, ısı ve pil gerçek cihazda doğrulanmalı.
- Emülatörün kod çözücüsü filmin siyahlarını olduğundan açık gösteriyor. Filmin içindeki değerler doğru.
- Bilgisayarda gerçek ekran kartıyla iki test 4.4.0'da da kalıyor: "3D book: a point of the page…" (0,6 piksel fazla sapma) her seferinde, "the lamp follows the phone…" ara sıra. İkisi de yazılımla çizimde geçiyor.
- `tests/credits.test.js` çalıştırılmadı (redis-server yok).
- Sayfaların sayısı, boyu ve parlaklığı sanatsal seçimdir; yörüngeleri Kerr denklemlerinden gelir.
