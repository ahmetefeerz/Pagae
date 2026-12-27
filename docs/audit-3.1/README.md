# Pagae 3.1 denetimi: ortak bulgu listesi

Beş ajan 3.0.0'ı (85) birbirinden bağımsız inceledi. Raporlar: [hata avcısı](1-hata-avcisi.md), [QA ve stres](2-qa-stres.md),
[gerçek kullanıcı](3-gercek-kullanici.md), [performans, güvenlik, mimari](4-performans-guvenlik-mimari.md), [marka](5-marka.md).
Düzeltmeleri, onları yazmayan QA ajanı yeniden denedi: [yeniden test](6-yeniden-test.md). Testler öykünücüde yapıldı; telefon bağlı değildi.

Öncelik: P0 veri kaybı ya da kullanılamaz özellik, P1 ana iş bozuk, P2 belirgin sorun, P3 küçük.

| Öncelik | Kod | Sorun | Durum |
|---|---|---|---|
| P0 | U-01 | Office düzenleyicide yazı ters ve satır başına yazılıyor | düzeltildi |
| P0 | B1 | Yerel 3D kitapta uygulama kapatılırsa okuma sayfası kayboluyor | düzeltildi |
| P1 | G1 | Not defteri içe aktarmada kalıcı betik çalıştırma açığı | düzeltildi |
| P1 | B4, B5 | Sistemin iptal ettiği dokunuş sayfayı çeviriyor | düzeltildi |
| P1 | B2 | Efai'de "düzenle ve yeniden gönder" sonraki mesajları siliyor | düzeltildi |
| P1 | B3 | Office kaydı başarısız olursa taslak silinmiş olabiliyor (şüpheli) | düzeltildi |
| P1 | QA-01 | Çoklu seçim çubuğu alt menünün altında kalıyor | düzeltildi |
| P1 | U-02 | Türkçe arayüzde Efai hızlı eylemleri İngilizce yanıtlıyor | düzeltildi |
| P1 | U-03 | Gece kâğıdı çizgi roman resimlerini negatife çeviriyor | düzeltildi |
| P1 | U-04 | 3D kitap sağdan sola okumayı yok sayıyor | düzeltildi |
| P1 | U-05 | Office düzenleme yalnız bir pencerede bulunuyor | düzeltildi; okuma çubuğundaki kalem yeniden testten sonra düzeldi |
| P2 | B6, B7, QA-04, QA-05 | Sayfa değişmeden ses ya da sessiz çevirme | düzeltildi |
| P2 | B8, B9, B10 | Boşluk tuşu sayfa çeviriyor; geri tuşu yanlış şeyi kapatıyor | düzeltildi |
| P2 | B11, B12, B13, B14 | Profil, ayarlar, çoklu belge sorma ve araçlar zor bulunuyor | düzeltildi |
| P2 | G2, G3, G4–G8 | Hesap sunucusu: ad koruması, onaysız depolama, kilitleme, jeton, sızıntı, sıfırlama | kodda düzeltildi, **canlı sunucuya henüz yüklenmedi** |
| P2 | U1 | Ekran hiçbir yerde kapanmıyor | düzeltildi |
| P2 | QA-02, QA-03 | Türkçe İ/ı araması çalışmıyor | düzeltildi |
| P2 | QA-06, QA-07 | Atlamada doku kuyruğu, ekran kartı bağlamı kaybında siyah kitap | düzeltildi |
| P2 | U-06 | Kenardan tutunca Android "geri" çalışıyor | köşeler korunuyor; üst bölümde kitap kapanmadan önce bir kez sorar (Android 14+) |
| P2 | U-07, U-09, U-10, U-11, U-12, U-13, U-14 | Kalem düğmesi, seçim kutusu, ilk açılış penceresi, notlar, çoklu dosya, deneme ekranları, küçük tablo | düzeltildi |
| P2 | U-08 | Türkçe arayüzde İngilizce kalıntılar | büyük bölümü düzeltildi, birkaç ara metin ve sen/siz karışıklığı duruyor |
| P2 | R-1 | Yeniden test: açılışta raf yazıları İngilizce (bu turda oluşan hata) | düzeltildi |
| P3 | QA-08 | Çevirmenin hemen ardından ölen uygulamada son sayfa | 0,3 sn sonrası korunuyor; aynı anda ölürse son sayfa kaybolur |
| P3 | QA-09, QA-11, U2, U4, U5, U-15 | Kesik EPUB, asılı sunucu, PDF bağlantısı, çözünürlük, doku yükleme, küçük arayüz işleri | düzeltildi |
| P3 | QA-10 | 2.0 yazı ölçeğinde sıkışma | taşma yok; bazı etiketler kısalıyor |
| P3 | G10 | Belleği dolduran sıkıştırılmış dosya | düzeltildi (bölüm başına 128 MB sınırı) |
| P3 | G9 | Kredi deposu çökerse Efai açık kalıyor | **bilinçli tercih**: günlük ve dakikalık sınırlar yine geçerli |
| P3 | R-2 | Gezinme sayfası açıkken kitap kapatılıp açılınca küçük resim kuyruğu sonsuz döngüye giriyor (3.0.0'da da vardı) | düzeltildi |
| P2 | R-3 | Tutulan sayfa bazı konumlarda parmaktan ayrılıyor: görüş çizgisi araması yaklaşık %5 konumda oturmuyor; ayrıca çözünürlük dokunuş sırasında düşünce parmağın yeri eski ölçekte kalıyor (2026-12-27; önceki koşularda yük sanılan `page hold` hatası buydu) | düzeltildi, iki otomatik test eklendi |
| P3 | U3 | Kullanılmayan kalite ayarları kodda duruyor | açık; kullanıcıya etkisi yok |
| – | S-1 | Yerel kitapta tek karede siyah şerit (şüpheli, tekrarlanmadı) | açık; yerel kitap varsayılan olarak kapalı |
