# Pagae 5.1.0 (101) — Güven ve Hatırlama

Tarih: 30 Aralık 2026 · Dal: `feature/pagae-5.1-memory` · Efai'nin modeline ve sunucusuna dokunulmadı. Yeni kütüphane ve yeni Android izni yok.

## Ne geldi
| Özellik | Nasıl çalışır | Kod |
|---|---|---|
| İkinci kopya | Web deposu kaynak olmaya devam eder. Kayıtlar, notlar ve ayarlar Room'a, kitap dosyaları `files/books` altına kopyalanır. Açılışta iki taraf karşılaştırılır, eksik olan geri konur | `web/js/vault.js`, `data/Vault.kt` |
| Cevabın cümlesi | Atıftan önceki iddia, sayfanın cümleleriyle telefonda eşleştirilir. Eşleşme yoksa yalnız sayfa açılır ve bu söylenir | `web/js/evidence.js` |
| Bunu hatırlat | İşaretlenen cümleden boşluk doldurma kartı | `web/js/remember.js` |
| Dosyadan açılış | Film, tanıtım ve boş raf görüntüsü atlanır | `MainActivity.kt`, `onboard.js` |
| İşaretleme çubuğu | 640 noktadan dar ekranda iki sıra | `web/css/app.css` |

## Kopyanın kuralları
- Oturum, Efai anahtarı ve haklar kopyalanmaz. Kullanıcının sildiği, kopyadan da silinir.
- Kitap dosyaları iki kez yer kaplar. Telefonda en az 300 MB boş kalmayacaksa kopya alınmaz ve Ayarlar'da yazar.
- Geri konan kitap dosyası SHA-256 ile denetlenir; tutmazsa konmaz.
- Kopyalanmayanlar: sayfa metni önbelleği ve üretilmiş kapak resimleri (yeniden oluşur), kullanıcının kendi masa temaları.
- İkinci kopya telefonun içindedir. Telefon kaybolursa ya da uygulama silinirse korumaz; onun için "Kitaplığı dışa aktar" gerekir.

## Emülatörde denenen (Android 16)
- 5.0.0 üstüne kurulum başarılı. Kurulumdan önce kitaplık boştu; dolu bir 5.0.0 kitaplığı üstüne kurulum bu turda denenmedi.
- Dosyalar uygulamasından PDF açma: film yok, kitap açıldı.
- 20 rastgele sert kapatma: bozulma 0, kayıp 0.
- Veritabanı dosyası iki kez elle bozuldu. Sistem depoyu sildi, Pagae kitapları (1, sonra 2) geri getirdi ve kullanıcıya söyledi.

## Bilinen sınırlar
- Gerçek telefonda denenmedi; açılış hızı, pil ve kare süresi ölçülmedi.
- Cümle bulma, kitap ile cevap farklı dildeyse çoğu zaman bulamaz.
- Vurgu silinince kartı destede kalır.

## Testler
- Kotlin birim testleri: 172 test, 0 hata, 2 atlandı.
- Web testleri: **tam takım tamamlanmadı.** Son kodla 35 test çalıştı, 35'i geçti; kalanlar çalıştırılmadı, çünkü test takımı bilgisayarın belleğini doldurduğu için durduruldu. Yeni özelliklerin testleri ayrıca çalıştırıldı ve geçti.
- `tests/run.js` artık tek tarayıcıyla çalışır, takılan testi 3 dakikada bırakır, boş bellek 5 GB altına inince durur ve kaldığı yerden sürdürülebilir.
- Play Store'a yüklenmedi. Yüklemeden önce kalan web testleri çalıştırılmalı.
