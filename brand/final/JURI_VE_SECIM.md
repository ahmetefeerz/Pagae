# Jüri sonucu ve seçim

Dokuz konsept, üç bağımsız değerlendirici tarafından 100'er puan üzerinden değerlendirildi (toplam 300).

| Sıra | Konsept | Marka | UX | Ürün | Toplam |
|---|---|---|---|---|---|
| 1 | **05 Işık Aralığı** | 78 | 84 | 79 | **241** |
| 2 | 03 Yaprak P | 82 | 79 | 70 | 231 |
| 3 | 02 Aralanan Disk | 76 | 72 | 62 | 210 |
| 4 | 01 Kalkan Sayfa | 63 | 62 | 75 | 200 |
| 5 | 08 Aralık | 67 | 66 | 65 | 198 |
| 6 | 04 Æ Bitişiği | 67 | 69 | 61 | 197 |
| 7 | 07 Jenson p | 62 | 63 | 56 | 181 |
| 8 | 09 Sayfa Yıldızı | 61 | 60 | 58 | 179 |
| 9 | 06 Girdap | 49 | 48 | 41 | 138 |

## Neden 05

UX ve ürün değerlendirmesinde en yüksek puanı, toplamda da birinciliği aldı. Eski logonun kitabını ve yıldızını tek işarette birleştiriyor, küçük boyda biçimini koruyor.

Oy birliği yoktu: marka değerlendiricisi 03'ü birinci sıraya koydu. 05'i, haç gibi okunması giderilirse kabul etti.

## Ne birleştirildi

- **05'ten:** iki sayfa ve aralarındaki boşluktan doğan yıldız.
- **01'den:** kalkan sağ sayfa ve hafif eğik dış kenar. Uygulamanın asıl hareketi olan sayfa çevirme böylece işarete girdi.

## Neler düzeltildi

| Sorun | Çözüm |
|---|---|
| Haç, artı | Üst kenarlar sırta doğru iniyor, sağ sayfa kalkıyor. Yıldız kısa ve dolgun; alt kolu üst kolundan uzun değil |
| Pencere, karo | Dış köşe yuvarlaklığı yarıya indi, alt kenarlar tek yayla sırta iniyor |
| Kelebek, yapboz | Sol ve sağ sayfa artık ayna görüntüsü değil |
| Hazır yapay zekâ parıltısı | Yıldız çizilmiyor, yalnızca boşluk; üst ve alt uçları sırt aralığına karışıyor |
| Koyu duvar kâğıdında kaybolma | Zemin `#2A326A → #141833` yerine `#343E84 → #1E2450` |
| Küçük boyda kapanan aralık | 24 dp ve 16 px için ayrı çizimler |

## Varyantlar

Dört birleşim çizildi; yalın 05 ve yalın 01 ile 16, 24, 48 ve 192 pikselde ve 5 × 6 kalabalık ana ekranda karşılaştırıldı (`variants.png`).

- **A:** seçilenle aynı kalkış, daha ince yıldız.
- **B (seçilen):** en dolgun yıldız. 24 pikselde en belirgin olan; 192 pikselde kavisleri en akıcı olan.
- **C:** daha az kalkan sayfa. Durgun, 05'e fazla yakın.
- **D:** açık uçlu yıldız. Baklava dilimine yaklaşıyor.

B, yalın 05'ten daha iyi: ilk bakışta kitap olarak okunuyor ve küçük boyda silüeti düz bir kareye dönmüyor. Bu karar tasarımcının gözle değerlendirmesidir; kullanıcı testi yapılmadı.

## Kalan riskler

- Dört köşeli boşluk, yapay zekâ ürünlerinin parıltısını hâlâ bir ölçüde çağrıştırır.
- Yakından bakıldığında iki parça "R" ve ters "R" benzeri harf biçimleri olarak görülebilir.
- Açık kitap kategorisi kalabalıktır; ayırt eden, boşluktaki yıldız ve renk ikilisidir.
- Tescil araştırması yapılmadı.
