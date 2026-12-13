# Pagae — Değişiklik günlüğü

## 2.3.0 (versionCode 82) — Not defteri: sürüm geçmişi, bilgi kutusu, HTML

### Not defteri
- **Sayfa geçmişi**: Bir sayfa değiştiğinde, sayfanın önceki hâli bir sürüm olarak not defteri dosyasında saklanır. En fazla 10 dakikada bir sürüm alınır. Her sayfa için en fazla 20 sürüm ve yaklaşık 200 KB tutulur. Sayfa menüsü → "Sayfa geçmişi" ekranında sürümler en yenisi üstte listelenir. Geri yükleme mevcut hâli de sürüm olarak saklar ve Geri al ile tek adımda geri alınır. Not defterinde artık bulunmayan resim ve dosyalar geri yüklenemez; kaç tane olduğu kullanıcıya söylenir.
- **Bilgi kutusu (callout)**: renkli, simgeli bir not, ipucu ya da uyarı bloğu. Simgeye dokununca 6 simge arasında geçilir (💡 ⚠️ ✅ ❗ 📌 ❓) ve renk simgeye göre değişir. 3D kitap görünümünde de çizilir. Markdown'a `> 💡 metin` biçiminde aktarılır ve geri okunur; TXT çıktısında da yer alır.
- **HTML dışa aktarma**: tek parça bir web sayfası. Resimler sayfanın içine gömülür; başlıklar, listeler, tablolar ve bilgi kutuları korunur. Her tarayıcıda ve Word'de açılır. İçerik temizlenir, uygulama içi bağlantılar dışarıda kırık bırakılmaz.
- Yeni metinler 12 dilin hepsine eklendi.
- Çökme günlüğü sayfa geçmişini taşımaz; geçmiş yalnızca kayıtlı dosyada tutulur. 2.3 öncesindeki not defterleri olduğu gibi açılır.

### Belgeler
- `docs/PRODUCT_AUDIT.md`: ürün denetimi ve rakip karşılaştırması.
- `docs/ROADMAP.md`: P0–P3 yol haritası ve 30/60/90 günlük plan.
- `store/ASO_2.3_DRAFT.md`: mağaza metni taslağı.

## 2.2.0 (versionCode 81) — "Project Ascension"

### Kitap Stüdyosu (yeni)
- Yeni içe aktarılan her kitaba varsayılan olarak türüne uygun bir **Pagae tasarımı** kapak verilir. Kapak telefonda, başlıktan/künyeden/ilk sayfa metninden prosedürel olarak çizilir; görüntü üreten bir yapay zekâ kullanılmaz.
- Tasarım her zaman "Pagae tasarımı — orijinal kapak değil" diye etiketlenir. Rafta ✦ rozeti vardır. **Orijinal kapak hiç silinmez** ve tek dokunuşla geri gelir.
- Üretim başarısız olursa içe aktarma yine çalışır ve orijinal kapak kalır; kapak hiçbir zaman boş olmaz.
- Editörde ön kapak, arka kapak, sırt, metinler (başlık, alt başlık, yazar, yayınevi satırı, arka metin), palet (otomatik okunabilirlik ve kontrast göstergesi), 4 yazı tipi, başlık boyutu ve hizası bulunur. Görseller galeriden, kameradan ya da kitabın ilk sayfasından eklenir.
- Doğal dilde (TR/EN) tasarım asistanı yalnızca adı geçen bölümü değiştirir; geri al, yinele, karşılaştır ve geçmişten geri yükle desteklenir.
- İsteğe bağlı Efai tasarımı yalnızca başlığı, yazarı, türü ve talimatı gönderir. Kitap ve görseller gönderilmez; gelen yanıt doğrulanır.
- 3D kitap modu kapak tahtalarında tasarımı kullanır.
- Ayarlar'da otomatik kapak açılıp kapatılabilir ve "Tasarımı olmayan tüm kitaplara kapak yap" seçeneği vardır.

### Not defteri 2.0
- Seçim balonu: kalın, italik, altı çizili, üstü çizili, vurgu, 6 yazı rengi (renk kaldırma dahil), bağlantı, sayfa bağlantısı ve ✦ Efai.
- Yazı tipi seçimi (sans, serif, mono); her not defterine ayrı kaydedilir.
- Çökme koruması: kaydedilmemiş düzenlemeler 250 ms içinde yerel günlüğe yazılır, uygulama kapanırsa bir sonraki açılışta geri yüklenir. Başarılı kayıttan sonra günlük silinir; eski günlükler yok sayılır.
- Yeni şablonlar: minimalist, üniversite dersi, matematik, proje planı, kitap özeti, araştırma, çizgili, kareli ve noktalı kâğıt. Toplam 15 şablon.
- **Okumadan nota**: okuyucudaki "Notlarıma ekle" düğmesi seçili metni kitabın kendi not defterine alıntı olarak ekler ve "Sayfa N" bağlantısı koyar. Bu bağlantıya dokunmak kitabı o sayfada açar. Kitap silinmişse bunu açıkça söyler.
- Ekle menüsünde **Hızlı not**: doğrudan boş bir sayfa açar.

### Efai not asistanı (yeni)
- Özetle, açıkla, ana noktalar, sınav soruları, kartlar, eksikler, başlıklarla düzenle, matematiği düzenle, çalışma planı.
- Yalnızca kullanıcı isteyince çalışır ve önce önizleme gösterir. "Ekle" denmedikçe notlar değişmez. Ekleme tek adımda geri alınır, yeni sayfa olarak da eklenebilir.
- Kaç karakterin gönderileceği önceden gösterilir. İlk kullanımda bir kez onay istenir. "Yalnızca telefonda" modunda asistan devre dışıdır.

### Kolay erişim ve tarayıcı
- Tarayıcı bitiş ekranı "Henüz hiçbir yere kaydedilmedi" der ve üç net seçenek sunar: Pagae kütüphaneme kaydet ve aç / Telefonun İndirilenler klasörü (Download/Pagae) / Klasör seç….

### Kütüphane
- "Okunacaklar" listesi (menüden ekle/çıkar, "Okunacaklar · N" çipi).
- Kapak menüsünden Kitap Stüdyosu açılır.
- Kitap silinirken bağlantılı not defterlerinin ve notların kaldığı, bağlantıların kitabın gittiğini söyleyeceği açıkça yazar.

### Diğer
- 221 yeni arayüz metni 12 dilde (tr, en, de, es, fr, it, pt, ru, ar, hi, ja, ko, zh).
