# Efai kapaklarını açma

Uygulama tarafı 4.1.0 ile hazır. Hizmet sen açana kadar kapalı kalır; o zamana kadar kapaklar telefonda yapılır.

1. **Yaş kararı.** Gemini API koşulları, 18 yaş altının kullanabileceği uygulamalarda kullanıma izin vermiyor. Pagae'nin Play hedef kitlesi 13+. Ya hedef kitleyi 18+ yap ya da başka bir resim sağlayıcısı kullan (`COVER_ALT_URL`, `COVER_ALT_KEY`, `COVER_ALT_MODEL`).
2. **Gemini anahtarı.** Google AI Studio'da faturalandırması açık bir projeden anahtar al. Resim modellerinin ücretsiz katmanı yok; resim başına 0,0336 dolar.
3. **Ortak sayaç deposu.** Vercel'de `lumen-efai-proxy` projesine Upstash Redis bağla. Bütçe sınırı burada tutulur; depo yoksa hizmet açılmaz.
4. **Ortam değişkenleri.** `GEMINI_API_KEY`, `COVER_ON=1`, istersen `COVER_DAY_USD` (varsayılan 2) ve `COVER_MONTH_USD` (varsayılan 20). Anahtarı yalnızca Vercel'e yaz.
5. **Dağıtım.** `proxy_server` klasörünü yayımla. `https://…/api/cover` adresi `"on":true` dönmeli.
6. **Gizlilik.** Yayımdaki politikaya `docs/PRIVACY_POLICY_TR_EN.md` içindeki “Efai kapakları” bölümünü ekle, Play'deki Veri güvenliği formunu güncelle.

Kapatmak için `COVER_ON` değerini silmen yeter; yapılmış kapaklar telefonda kalır.
