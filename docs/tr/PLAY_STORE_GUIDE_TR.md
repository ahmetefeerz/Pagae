# Pagae — Play Store Yayın Rehberi

## 1. Hesap
- play.google.com/console → geliştirici hesabı (tek seferlik ücret; güncel tutarı konsolda doğrula).
- Kişisel hesaplarda yeni uygulama için **kapalı test** şartı olabilir (≈12 test kullanıcısı, 14 gün). Konsolda güncel şartı kontrol et.
- Hedef API 36 şartı: yeni uygulama/güncellemeler için 31 Ağustos 2026 sonrası gerekli — Pagae zaten targetSdk 36.

## 2. Gerçek yükleme anahtarı (bir kez)
```
keytool -genkeypair -v -keystore lumen-upload.jks -alias lumen -keyalg RSA -keysize 2048 -validity 10000
```
`android/keystore.properties`:
```
storeFile=../lumen-upload.jks
storePassword=...
keyAlias=lumen
keyPassword=...
```
Sonra `cd android && ANDROID_HOME=<sdk yolu> ./gradlew bundleRelease assembleRelease` → `android/app/build/outputs/bundle/release/app-release.aab` dosyasını Play Console'a yükle. **Anahtarı ve şifreleri yedekle, asla paylaşma.** Play App Signing'i aç.

## 3. Mağaza metni
**Ad:** Pagae — 3D Kitap & PDF Okuyucu
**Kısa (80):** PDF'lerini 3D kitap gibi oku; yapay zekâyla sor, çevir, soru çöz.
**Uzun:**
Pagae, PDF'lerini gerçek bir kitap gibi çevirdiğin 3D okuyucu. Üstüne:
• Efai: Kitabına Türkçe veya İngilizce soru sor, kaynak sayfalı cevap al
• Çalışma modu: PDF'inden ya da soru bankasından test, kart ve deneme sınavı; cevap anahtarını otomatik eşleştirir
• Çeviri: seçili metni veya sayfayı 14 dile çevir, yan yana oku
• OCR: taranmış PDF'leri aranabilir yap (cihaz içinde)
• PDF araçları: sayfa çıkar, sil, böl, döndür, birleştir
• Alıntı kartları: en sevdiğin cümleyi şık bir görsel olarak paylaş
• Vurgu, not, arama, TTS, odak modu
Okumak için hesap gerekmez; kitap dosyaların cihazında kalır. Ücretsizdir; okuma sırasında reklam çıkmaz.

**EN short:** Read PDFs like a 3D book; ask AI, translate, and study.

## 4. Veri güvenliği formu (önerilen cevaplar — kendi doğrula)
3.0.0 ile değişti; formu göndermeden önce `docs/PRIVACY_POLICY_TR_EN.md` ile karşılaştır.
- Yapay zekâ: soru ve ilgili metin/görsel yanıt için geçici işlenir (üçüncü taraf işleyici: Groq). İsteğe bağlı.
- Hesap (isteğe bağlı): e-posta adresi, kullanıcı adı, görünen ad, profil metni/resmi. Parola yalnızca özet olarak saklanır.
- Kullanıcı içeriği (isteğe bağlı): paylaşımlar, alıntı/sayfa kartları, yorumlar, listeler; eşitleme açılırsa Efai sohbetleri (sunucuda şifreli).
- Reklam: **Var** (AdMob). Reklam kimliği ve cihaz bilgisi Google tarafından işlenir.
- Aktarım şifreli: Evet. Silme isteği: **Evet**, uygulamadan ve `https://efeerzurum.com.tr/pagae-hesap/#delete` adresinden (sayfa yayına alındıktan sonra).
- Kullanıcı içeriği politikası: kurallar kabul ettirilir, içerik bildirilebilir, kişi engellenebilir, bildirimler incelenir.
- Hedef kitle: topluluk için en az 13 yaş.
- Gizlilik politikası URL'si zorunlu: `docs/PRIVACY_POLICY_TR_EN.md` içeriğini bir web sayfasına koy (ör. Vercel/GitHub Pages), e-posta alanını doldur.

## 5. Diğer
- İçerik derecelendirme anketi (kitap okuyucu → genelde herkes).
- Kategori: Kitaplar ve Naşir veya Verimlilik. Ekran görüntüleri: `store/shots/<dil>/` (4 dikey 1080×1920 + 1 yatay 1920×1080, 13 dil; `store/shots.js` ile yeniden üretilir). Mağaza metinleri: `store/listing/<dil>.txt`.
- İkon 512×512 ve öne çıkan görsel 1024×500 gerekir (henüz üretilmedi).
- Telif: örnek/gösterim PDF'lerinde başkasının eseri kullanma.

## 6. Güvenlik
- Groq anahtarı yalnızca Vercel ortam değişkeninde; APK/AAB'da yok (kontrol edildi). Sohbette paylaşılan anahtarı **yenile (rotate)**.
- Proxy: origin kontrolü + IP başı 30 istek/dk. Kullanıcı sayısı artarsa Groq ücretli plan/ek limit gerekir.
