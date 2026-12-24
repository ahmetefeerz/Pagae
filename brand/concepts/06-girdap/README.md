# 06 · Girdap

**Yön:** Derinlik ve katman

**Fikir.** Sayfalar üst üste konur, her biri bir öncekinin içinde 20° döner ve karanlık bir merkeze iner: içine çekildiğin kitap ve Efai'nin kara deliği.

**Gerekçe.** Derinlik gölgeyle değil, dönüş ve renk basamağıyla kurulur. Uygulamanın çivit vurgu rengini marka işaretine taşıyan tek konsept.

**Renkler.** Koyu zemin: Kâğıt `#F6E9D7`, altın `#F2BE73`, çivit `#5562D9`, gece `#141833`. Açık zemin: mürekkep `#1B2145`, koyu altın `#B87318`, çivit `#5562D9`. Simge zemini: gece `#2A326A` → `#141833`.

**Geometri.** Her kare bir öncekine teğet olacak şekilde küçülür: oran 1 / (cos 20° + sin 20°). Köşe yarıçapı kenarın %17'si. Tek renk sürümü 3 katmana sadeleşir. Simgede işaret 51 × 51 dp; merkezden en uzak nokta 32,5 dp (güvenli sınır 33 dp).

**Kelime logosu.** Özel çizim (tek çember modülü, çizgi 22/100).

**Küçük boy (gerçek piksel, gözle).** 16 px: kaldı · 24 px: sınırda · 32 px: geçti · 48 px: geçti.

**Benzerlik riski.** Dönen iç içe kareler kamera diyaframı, fotoğraf ve blokzincir markalarında sık görülür; geometrik bir klasik olduğundan tek başına korunması zor olabilir.

**Zayıf yanlar.** 24 pikselde katmanlar birbirine karışır, 16 pikselde yalnızca koyu merkezli bir leke kalır. Monokrom sürüm renkli sürümden farklı görünür. Kitap anlamı dolaylıdır.

**Dosyalar.** `symbol.svg` ve `lockup.svg` koyu zemin içindir; açık zeminde `symbol-light.svg` ve `lockup-light.svg` kullanılır. `symbol-mono.svg` tek renk, `icon.svg` 108 × 108 uyarlanabilir simge görünümü, `icon-mono.svg` temalı simge katmanı. Test sayfası: `../../tests/06-girdap.png`.
