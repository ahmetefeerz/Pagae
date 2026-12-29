# Pagae 5.0.0 (versionCode 100) — rapor

*29 Aralık 2026. Karşılaştırma tabanı 4.8.0 (99). Teknik ayrıntı: [Efai sahnesi](../EFAI_SCENE.md) · Bilgi kaynakları: [COSMIC_SOURCES](../COSMIC_SOURCES.md)*

## 1. İncelenen
- `Pagae kara delik story.mp4` (243 kare, 768 × 1344). Videoda yalnızca mavi-beyaz kara delik var, **turuncu bir kara delik yok**. Cygnus X-1 videodan yola
  çıktı, M87* ise istek metnindeki tariften çizildi.
- On gök cismi için kaynaklar (29 Aralık 2026). Çoğu, makalelerin özetlerinden ve arama sonuçlarından okundu; makalelerin tamamı okunmadı.
- Mevcut Efai motoru. İkinci bir motor eklenmedi.

## 2. Yeni yapılan
- **On sahne** (`efmodules.js`, `efcosmos.js`): fışkırma, eş yıldız ve gaz akışı, dönen parlak noktalar, toz şeritleri, ışık yankıları, ikinci kara delik. Renkler
  kaldırıldığında da birbirinden ayrılıyorlar.
- **On ses** (`efsound.js`): tamamı telefonda üretilir.
- **Gözlemevi** (`efobserve.js`), **yolculuk** (`eftravel.js`), **kozmik rehber** (`efguide.js`, Türkçe ve İngilizce metinler), **bilgi atlası** (`efatlas.js`).
- On kısa film ve on resim (4,4 MB), motorun kendisinden çekildi.
- 95 yeni metin, 13 dilde.
- Pil tasarrufunda ve telefon ısınınca saniyede en çok 30, çok ısınınca 20 kare; netlik aynı kalır.

## 3. Bilimsel dürüstlük
- Işığın bükülmesi, dönen kara delik için (Kerr) hesaplanır. Disk bulutları, fışkırmalar, yıldızlar ve aralarındaki uzaklıklar çizimdir.
- Renkler seçilmiştir. Centaurus A'nın yeşili sanatsal, OJ 287 modele dayanan bir simülasyon, TON 618'in kütlesi tahmin olarak belirtilir.
- V404 Cygni'nin halkaları uzaktaki toz üzerinde ışık olarak anlatılır. Uzayda sıradan sesin yayılmadığı yazar.

## 4. Ölçümler
**Gerçek telefonda ölçüm yapılmadı.** Bilgisayar: RTX 4060, bir karenin süresi (ms), sayfalarla, 412 × 915 ekran.

| Düzey | Sinematik (eski tema) | On sahne |
|---|---|---|
| Ultra | 4,08 | 3,70 – 4,26 |
| Yüksek | 1,86 | 0,91 – 2,38 |
| Dengeli | 0,99 | 0,80 – 1,34 |
| Performans | 0,77 | 0,63 – 0,98 |

Tek ölçümdür. Eski üç tema 4.8.0 ile piksel piksel aynı (fark 0).

**Paket boyu**

| | 4.8.0 | 5.0.0 | Fark |
|---|---|---|---|
| AAB | 70.024.535 B | 74.500.714 B | +4,5 MB |
| APK | 77.634.677 B | 82.109.815 B | +4,5 MB |

Artış filmlerden, resimlerden ve metinlerden geliyor. Kullanıcının indireceği boyutu Play belirler.

## 5. Yolda bulunan hatalar
- Efai menüsünden açılan gözlemevinde geri tuşu önce alttaki menüyü kapatıyordu. Artık önce gözlemevini kapatıyor.
- Fışkırmalar, ekseni boyunca bakınca düz kenarlı bloklar gibi görünüyordu.
- Renkler yolculuk başlar başlamaz değişiyordu; artık en karanlık anda sahneyle birlikte değişiyor.

## 6. Testler
| Ne | Sonuç |
|---|---|
| `node tests/run.js` (gerçek ekran kartıyla) | 347 geçti, 1 kaldı (377 sn). Kalan, 4.4.0’dan beri bilinen “3D book: a point of the page…” testi: 1,5 yerine 2,17 piksel, yalnızca gerçek ekran kartında |
| Bunların içinde yeni: `54_cosmic.js` | 14 test |
| `cover`, `proxy`, `report` testleri | hepsi geçti |
| `gradlew test` | 169 test, 0 hata, 2 atlandı |
| `lintRelease`, `bundleRelease`, `assembleRelease` | başarılı |
| Eksik çeviri | 0 (13 dil) |
| Emülatör (Android 16) | 4.8.0'ın üstüne kuruldu, kitaplar yerinde; gözlemevi, telefonun Türkçe sesiyle rehber, yolculuk, SPACE, yeniden açılış ve uygulamadan çıkınca susma denendi; çökme kaydı yok |

Bilgisayarda ayrıca: Arapça, Almanca, yatay ekran ve azaltılmış hareketle gözlemevi.

## 7. Kalan sınırlar
- Gerçek telefonda deneme yapılmadı: akıcılık, ısınma, pil ve seslerin kulaktan dengesi görülmedi.
- Yeni bir sahne ilk kez hazırlanırken telefon bekletebilir. Bu sırada eski sahne çizilmeye devam eder; süre telefonda ölçülmedi.
- Rehber Türkçe ve İngilizce konuşur, sesi telefonun metin okuma motorundan gelir. Öteki dillerde İngilizce duyulur.
- `credits.test.js` bir Redis sunucusu istediği için koşulmadı.
