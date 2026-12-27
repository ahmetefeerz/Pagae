# Pagae 4.3.0 (94) — 3D albüm raporu

*27 Aralık 2026. Karşılaştırma tabanı 4.2.0 (93). Ayrıntılar: [Albümler](../ALBUMS.md) · [`.pagae` biçimi](../PAGAE_FORMAT.md) · [Sunucu](../PAGAE_HUB.md)*

## 1. Ne yapıldı

- **Albümlerim** ve adım adım albüm sihirbazı: fotoğraf, video, slayt (PPTX, PDF, DOCX), eski Pagae albümü, boş tasarım ya da Efai'ye yazılan bir cümle.
- Fotoğraflar telefonda incelenir. Neredeyse aynı, bulanık ve çok karanlık olanlar ayrılır, silinmez. Tarihi olmayan fotoğrafa tarih uydurulmaz.
- 15 tasarım, beş kapak malzemesi, sert ya da yumuşak cilt; hepsi sonradan değişir.
- Düzenleyicide kırpma, maske, çerçeve, ton, düzen, grup, harita, gün sayfası, müzik ve anlatım.
- Kitap, düz sayfa, sunum ve müzikli sinema görünümü.
- Dışa aktarma: .pagae, PDF, PowerPoint, Word, PNG, JPEG, MP4, ZIP, anı kartı, 3D açılan web sayfası.
- Bağlantı ve QR ile paylaşım, izinler, süre, yorum, birlikte düzenleme ve sürüm geçmişi.

## 2. Mimari

İkinci bir motor ya da yeni bir dosya uzantısı eklenmedi. Albüm, içinde `album` bölümü olan bir `.pagae` belgesidir ve mevcut sayfa çevirme motoruyla açılır. Özgün fotoğraflar yalnızca okunur.

## 3. Ölçüm (bilgisayarda, telefonda değil)

500 fotoğraf, 6,75 megapiksel, toplam 118 MB:

| İş | Süre |
|---|---|
| Fotoğrafları inceleme | 62 sn |
| Albümü oluşturma (139 sayfa, 94 MB) | 1,1 sn |
| Yeniden açma | 0,4 sn |
| Sayfa çevirme, kare süresi ortanca / p95 | 16,7 / 16,7 ms |

## 4. Henüz açık olmayan ve denenmemiş olanlar

- **Bağlantı, QR ve web albümü sunucu ister.** Sunucu kodu yerelde sınandı, yayına alınmadı. O zamana kadar uygulama bunu söyler ve web sayfası dosyasını önerir.
- Gerçek telefonda ölçüm yapılmadı.
- HEIC fotoğraflar yalnızca telefonun WebView'ı açabiliyorsa okunur.
- İki kişi birbirinin yazdığını canlı görmez; sürümler değiş tokuş edilir.

## Son kontroller (27 Aralık 2026)

- Tam JS test takımı: 294 geçti, 1 kaldı (419 sn, dört parça aynı anda). Kalan test "page hold: the touched point stays under the finger" yalnızca bilgisayar yüklüyken bekleme süresini aştı; tek başına üç denemede üç kez geçti.
- Kotlin: 158 test, 2 atlandı, 0 hata. Sürüm derlemesi ve lint başarılı.
- Emülatör (Android 16): paket eskisinin üzerine kuruldu, kitaplık korundu. Ana sayfadaki örnek belge tek dokunuşla açıldı. Fotoğraf seçiciden alınan 10 saniyelik video, 3D kitabın sayfasında oynadı ve sayfa çevirip dönünce yeniden çalıştı.
- Gerçek telefonda denenmedi.
