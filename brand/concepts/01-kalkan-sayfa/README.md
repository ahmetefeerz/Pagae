# 01 · Kalkan Sayfa

**Yön:** Mevcut logonun profesyonel evrimi

**Fikir.** Eski logodaki üç işaret (sol sayfa, kalkan sağ sayfa, altın yıldız) üç düz yüzeye indirildi; kalkan sayfanın altında açılan altın yüzey, altta kalan sayfayı ve ışığı aynı anda anlatır.

**Gerekçe.** Bugünkü kullanıcı simgeyi yeniden öğrenmek zorunda kalmaz. Eski raster resimdeki gölge, doku ve sayfa kalınlığı gitti; yıldız belirgin biçimde büyüdü, böylece 24 pikselde de seçiliyor.

**Renkler.** Koyu zemin: Kâğıt `#F6E9D7`, altın `#F2BE73`. Açık zemin: mürekkep `#1B2145`, koyu altın `#B87318`. Simge zemini: gece `#2A326A` → `#141833`.

**Geometri.** Üç sayfa parçası ortak bir sırttan (x = 50) doğar, aralıklar 5 birimdir. Yıldız dört içbükey yaydan oluşur. Simgede işaret 50,4 × 48,3 dp; merkezden en uzak nokta 32 dp (güvenli sınır 33 dp).

**Kelime logosu.** Inter SemiBold (SIL OFL 1.1), konturlara çevrildi.

**Küçük boy (gerçek piksel, gözle).** 16 px: sınırda · 24 px: geçti · 32 px: geçti · 48 px: geçti.

**Benzerlik riski.** Açık kitap, okuma uygulamalarında en çok kullanılan işarettir (Apple Books, Moon+ Reader, ReadEra ve App Store taramasındaki birçok genel EPUB okuyucu). Tek tek hiçbirinin kopyası değil, fakat ayırt ediciliği konseptler içinde en zayıf olanlardan.

**Zayıf yanlar.** En çok parçası olan işaretlerden biri; 16 pikselde altın yüzey ile sayfa arasındaki boşluk bulanıklaşıyor. Eğitim ve yayınevi logolarıyla aynı kategoride kalıyor.

**Dosyalar.** `symbol.svg` ve `lockup.svg` koyu zemin içindir; açık zeminde `symbol-light.svg` ve `lockup-light.svg` kullanılır. `symbol-mono.svg` tek renk, `icon.svg` 108 × 108 uyarlanabilir simge görünümü, `icon-mono.svg` temalı simge katmanı. Test sayfası: `../../tests/01-kalkan-sayfa.png`.
