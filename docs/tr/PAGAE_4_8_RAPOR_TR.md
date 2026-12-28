# Pagae 4.8.0 (versionCode 99) — rapor

*29 Aralık 2026. Karşılaştırma tabanı 4.7.0 (98). Teknik ayrıntı: [Efai sahnesi](../EFAI_SCENE.md)*

## 1. İncelenen
- Yakınlaşınca dev görünen sayfalar. İki neden bulundu: kameranın yanından geçen sayfaların boyuna sınır yoktu, kara deliğin arkasındaki sayfalar da
  ışık bükülmesiyle uzun bıçaklara dönüşüyordu.
- `Pagae kara delik story.mp4` (243 kare, 768 × 1344). Kara delik üstte (0,52 · 0,24), gölgenin çapı genişliğin 0,23'ü, kitap altta (0,48 · 0,62).

## 2. Yeni yapılan
- **Açılış hikâyesi** (16 saniye, `web/js/eftale.js`): kitap açılır, iki sayfa okunur, sayfalar hızlanır, kopar, süzülür; sonunda kitabı ve sayfaları kara
  delik çeker. İlk açılışta bir kez oynar, istendiğinde yeniden oynatılır.
- **Örnek videodaki kara delik** (`web/js/efspace.js`, `glass`): ince ve saydam disk, gölgenin çevresinde ışık halesi. Yalnızca hikâyede kullanılır.
- **Tek tuşla sayfasız Efai**: gökyüzünde, SPACE'te, Efai menüsünde ve ayarlarda aynı düğme.
- Sayfasız yedek filmler ve resimler (üç tema).
- Altı yeni test: `tests/suites/53_efai_pages.js`.

## 3. Değişen
- Her sayfanın ekrandaki boyuna üst sınır; kitap kameradan geri çekilir ve kamera ulaşmadan kaybolur.
- Normal kara deliğin görüntüsü değişmedi: 4.7.0 ile piksel piksel karşılaştırıldı, üç temada en büyük fark 1/255.

## 4. Ölçümler
**Gerçek telefonda ölçüm yapılmadı.** Bilgisayar: RTX 4060; aynı anda emülatör de açıktı, bu yüzden değerler 4.7 raporundakilerle değil birbirleriyle
karşılaştırılmalı.

**Bir karenin süresi** (ms, sayfalarla, uzak · yakın)

| Düzey | 4.7.0 | 4.8.0 |
|---|---|---|
| Ultra | 6,50 · 8,45 | 7,10 · 8,95 |
| Yüksek | 3,04 · 3,48 | 3,32 · 3,79 |
| Dengeli | 1,68 · 1,73 | 1,73 · 1,82 |
| Performans | 0,93 · 0,92 | 0,98 · 0,97 |

4.8.0 yüzde 3 ile 9 daha pahalı. Tek ölçümdür.

**Paket boyu**

| | 4.7.0 | 4.8.0 | Fark |
|---|---|---|---|
| AAB | 67.212.772 B | 70.024.535 B | +2.811.763 B |
| APK | 74.823.598 B | 77.634.677 B | +2.811.079 B |

Artışın neredeyse tamamı sayfasız üç film ve üç resim (2,8 MB). İzinler ve imza sertifikası 4.7.0 ile aynı.

## 5. Yolda bulunan hatalar
- Hikâyenin saati, yavaş açılan telefonda ekran daha karanlıkken işlemeye başlıyordu. Artık ilk gerçek kareyi bekliyor.
- Yeni "Açılış hikâyesini şimdi oynat" düğmesi ayarlardaki sıfırlama düğmesiyle karışıyordu. Testte görüldü, düzeltildi.

## 6. Testler
| Ne | Sonuç |
|---|---|
| `node tests/run.js` (gerçek ekran kartıyla) | 333 geçti, 1 kaldı |
| `cover`, `proxy`, `report` testleri | hepsi geçti |
| `gradlew test` | 169 test, 0 hata, 2 atlanan |
| `lintRelease`, `bundleRelease`, `assembleRelease` | başarılı |
| Eksik çeviri | 0 (13 dil) |
| Emülatör (Android 16) | 4.7.0'ın üstüne kuruldu; hikâye, sayfa düğmesi, SPACE ve ikinci açılış denendi; çökme kaydı yok |

Kalan test ("3D book: a point of the page is found where the bent paper is really drawn") 4.4.0'dan beri yalnızca bilgisayarın ekran kartıyla düşüyor:
1,5 yerine 2,2 noktalık sapma.

Bilgisayarda ayrıca: üç tema, dikey ve geniş ekran, hikâyeyi üç ayrı anda atlama, hareket azaltılmış görünüm.

## 7. Kalan sınırlar
- Gerçek telefonda deneme yapılmadı: hikâyenin akıcılığı, ısınma ve pil görülmedi.
- Hale, hesaplanmış ışık değil çizimdir.
- Canlı sahneyi çizemeyen telefonlarda hikâye oynamaz; yedek film gösterilir.
- `credits.test.js` bir Redis sunucusu istediği için koşulmadı.
