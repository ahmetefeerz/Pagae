# Pagae marka rehberi

Görsel sürüm: `brand-guide.html` veya `brand-guide.png`.

## Anlam

Açık bir kitap. Krem sayfa durur, altın sayfa çevrilmek üzere kalkar. Yıldız ayrı bir çizim değildir; iki sayfanın arasındaki boşluktan doğar. Işık, metnin içindedir.

İşaret iki parçadan oluşur ve iki renklidir. Üçüncü parça, ayrı yıldız veya ek renk yoktur.

## Hangi dosya nerede

| Kullanım | Dosya |
|---|---|
| Koyu zeminde sembol | `svg/symbol.svg`, `png/symbol-1024.png` |
| Açık zeminde sembol | `svg/symbol-light.svg`, `png/symbol-light-1024.png` |
| Tek renk baskı, damga, folyo | `svg/symbol-mono-black.svg`, `svg/symbol-mono-white.svg` |
| 24 dp ve altı | `svg/symbol-small.svg`, `svg/symbol-small-light.svg` |
| Üst çubuk, imza, sunum | `svg/lockup-horizontal.svg` (açık zemin: `-light`) |
| Kapak, dar alan | `svg/lockup-vertical.svg` (açık zemin: `-light`) |
| Yalnız isim | `svg/wordmark.svg` (açık zemin: `-light`) |
| Web | `web/` klasörü |
| Android | `android/res/` klasörü |
| Play Store simgesi | `png/play-store-512.png` |
| Profil ve bağlantı görselleri | `png/social-1080.png`, `png/og-1200x630.png` |

## Güvenli boşluk

Dört yanda sembol genişliğinin dörtte biri kadar boşluk bırakılır. Bu alana yazı, çizgi veya başka logo girmez.

## En küçük boy

| Sürüm | En küçük |
|---|---|
| Ana sembol | 32 px / 32 dp |
| Küçük çizim (`symbol-small`) | 20 px / 20 dp, en iyi 24 |
| Favicon | 16 px, yalnız `web/favicon-16.png` |
| Yatay logo | 28 px yükseklik |
| Dikey logo | 72 px yükseklik |

Ana sembol küçültülüp 24 dp'de kullanılmaz: sırt aralığı kapanır. Küçük çizimde aralık daha geniş, yıldız daha kalındır.

## Renkler

| Ad | Kod | RGB | Kullanım |
|---|---|---|---|
| Kâğıt | `#F6E9D7` | 246, 233, 215 | Sol sayfa ve isim, koyu zemin |
| Altın | `#F2BE73` | 242, 190, 115 | Sağ sayfa, koyu zemin |
| Mürekkep | `#1B2145` | 27, 33, 69 | Sol sayfa ve isim, açık zemin |
| Koyu altın | `#C07C1C` | 192, 124, 28 | Sağ sayfa, açık zemin |
| Gece | `#343E84` → `#1E2450` | 52, 62, 132 → 30, 36, 80 | Simge zemini, yukarıdan aşağıya |
| Uygulama siyahı | `#0B0C10` | 11, 12, 16 | Koyu açılış ekranı |
| Açık zemin | `#FBF7F0` | 251, 247, 240 | Açık açılış ekranı |

Kontrast oranları: kâğıt / gece üst 8,1; altın / gece üst 5,7; mürekkep / beyaz 15,6; koyu altın / beyaz 3,4. Koyu altın işaret için yeterlidir (3:1), normal boy metin için değildir (4,5:1).

## Yazı

- **İsim:** "Pagae" yazısı özel çizimdir. Tek çember modülünden kurulur, çizgi kalınlığı 24/100'dür. Klavyeden yazılıp yerine konmaz. P büyük, diğer harfler küçüktür.
- **Web ve tanıtım metni:** Inter (SIL Open Font License 1.1).
- **Uygulama arayüzü:** sistem yazı tipi.

## Uygulama simgesi

- Android'de zemin, ön plan ve monokrom ayrı vektör katmanlardır. İşaretin en uzak noktası merkezden 31,5 dp'dir; sınır 33 dp.
- Play Store dosyası tam karedir. Köşeyi ve gölgeyi Google Play ekler.
- Simgeye yazı, rozet, gölge, parlama veya çerçeve eklenmez.
- Bildirim simgesi beyaz ve saydam zeminlidir, küçük çizimi kullanır.

## Yanlış kullanımlar

- İşareti aynalamak. **Arapça gibi sağdan sola dillerde de çevrilmez;** Android'de `autoMirrored` açılmaz.
- Boşluğa ayrı bir yıldız veya ışık koymak.
- Sayfa renklerini değiştirmek, takas etmek veya renk geçişi vermek.
- Esnetmek, eğmek, döndürmek.
- Koyu zemin sürümünü açık zeminde kullanmak ya da tersi.
- Gölge, parlama, kontur eklemek; karmaşık fotoğrafın üzerine doğrudan koymak.
- Pagae işaretini Efai işaretiyle birleştirmek. Efai kendi işaretini kullanır.

## Hukuki not

Bu işaret için **tescil veya benzerlik araştırması yapılmamıştır.** Uluslararası kullanım ve marka başvurusundan önce bir marka vekiline danışılmalıdır.

## Yeniden üretme

```
node brand/final/tools/build_final.mjs     # svg, png, web, android
node brand/final/tools/build_sheets.mjs    # varyant, önce/sonra ve rehber sayfaları
```

Bütün ölçüler `tools/geometry.mjs` içindedir. SVG veya XML dosyaları elle düzenlenmez.
