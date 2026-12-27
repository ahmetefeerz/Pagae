# QA ve stres testi raporu - Pagae 3.0.0 (b6e6cdd), 26.12.2026

Kapsam: web katmanı (headless Chrome, SwiftShader, CDP dokunma; denetim kopyası salt okunur), JVM birim testleri, emulator-5554 (Android 36 x86_64) üzerinde kurulu release uygulama. Gerçek cihaz testi yok. Yollar `scratchpad/agents/qa/` köküne göredir. İzlenen hiçbir kaynak dosya değiştirilmedi.

## 1. Mevcut test takımları (bir kez koşuldu)

| Takım | Sonuç |
|---|---|
| Web (`node tests/run.js --jobs 3`, PAGAE_HUB_SRC yok) | 185 geçti, 2 kaldı, 209,7 s; 34_social koşmadı (`web_suite.log`) |
| 34_social (PAGAE_HUB_SRC ayarlı) | 5 geçti, 0 kaldı, 9,4 s (`web_social.log`) |
| Web toplam | 190 geçti, 2 kaldı |
| JVM `testDebugUnitTest --rerun --no-build-cache` | 42 sınıf, 155 test, 0 hata, 2 atlandı (canlı servis testleri) (`gradle_test2.log`) |

Kalan iki web testi:
- **"page colours with blend modes match the pixel loop" (gece, fark 17): test kaynaklı.** `{alpha:false}` tuvalde Windows ClearType alt piksel yumuşatması, "metin" bölgesinde renkli saçak pikseller üretiyor (12472 renkli piksel). Gri yumuşatmayla en büyük fark 0-1 (`tone.js`, `tone_gray.js`). Üründe yalnız çok doygun renklerde küçük fark var; test renk alanlarında buna zaten izin veriyor. Öneri: testte metin tuvalini alpha'lı (gri AA) çiz.
- **"voice recording without a microphone ... quick note adds a page" (TypeError 'title'): kararsız test.** Tek başına 3/3 geçti (`web_voice.log`). `tests/suites/23_notebook.js:131-132` sabit 900 ms bekliyor; 3 paralel işte yetmiyor. Öneri: koşul bekle.

## 2. Bulgular

### QA-01 - Çoklu seçim çubuğu alt menünün altında kalıyor - CONFIRMED - P1
- Modül: Kitaplık, çoklu seçim.
- Adımlar: kitaplıkta bir kitaba uzun bas.
- Beklenen: seçim çubuğu (kapat, tümünü seç, favori, koleksiyon, sil) kullanılabilir.
- Gerçekleşen: beş düğmenin beşi de `#bnav` ile örtülü; 360x640, 412x915, 800x360'ta aynı. Emülatörde de çubuk menünün arkasında. Geri tuşu seçimden çıkarıyor; tek kitap silme üç nokta menüsünden çalışıyor.
- Neden: `web/css/app.css:215` `.sel-bar{z-index:12;bottom:...14px}` ile `app.css:700` `.bnav{z-index:12}` eşit; `bnav` DOM'da sonra geliyor (`index.html:46` ve `:58`), üstte kalıyor. `.selecting` durumunda `bnav` gizlenmiyor.
- Öneri: `body`/`#library.selecting` iken `.bnav` gizle veya `.sel-bar` için z-index ve alt boşluk ver; test ekle (`elementFromPoint`).
- 2.5.0: aynı CSS kuralları ve DOM sırası var (kod okuma); çalıştırılamadı (harness açılışı zaman aşımı). Regresyon olup olmadığı SUSPECTED: muhtemelen değil.
- Kanıt: `selbar.js`, `shots/selbar_360.png`, `selbar_412.png`, `selbar_800.png`, `emu/longpress_native.png`.

### QA-02 - Kitap içi arama Türkçe İ/ı büyük-küçük eşleşmesini yapmıyor - CONFIRMED - P2
- Adımlar: Türkçe PDF aç, ara. Metinde İnşaat 12, İstanbul 126, ışık 151, çalışması 12 kez geçiyor.
- Beklenen: büyük-küçük harften bağımsız bulma.
- Gerçekleşen: "inşaat", "INŞAAT", "istanbul", "IŞIK", "ÇALIŞMASI" 0 sonuç; "İnşaat", "İNŞAAT", "İstanbul", "ışık", "çalışması" bulunuyor.
- Neden: `web/js/search.js:23` `new RegExp(src,'giu')`; Unicode basit katlama İ↔i ve I↔ı eşlemiyor.
- Öneri: sorgu ve metni Türkçe katlama ile normalize et (yerelde `text/TextLayout.kt:40` `foldChar` var).
- Kanıt: `sc.js search`, `results_search.json`.

### QA-03 - Kitaplık araması Türkçe büyük harfle bulamıyor - CONFIRMED - P2
- Başlık "Türkçe İŞIK ğüşöç çalışması (1)". "ÇALIŞMASI", "IŞIK", "işık", "MİMARLIK" bulmuyor; "çalışması", "İŞIK", "mimarlık" buluyor. "calismasi" (aksansız) da bulmuyor (küçük).
- Neden: `web/js/library.js:45` (ve `:112` tümünü seç) yerelsiz `toLowerCase()`.
- Öneri: `toLocaleLowerCase('tr')` + İ/ı katlaması. `data/Library.kt:141-142` aynı kalıbı kullanıyor (SUSPECTED, çalıştırılmadı).
- Kanıt: `results_library.json`.

### QA-04 - Geri bırakılan sayfa ses çalıyor, sayfa değişmiyor - CONFIRMED (web) / SUSPECTED (native) - P2
- Yarım sürükle-bırak ve kısa yavaş sürükleme: sayfa aynı, 1 hafif ses (beklenen 0).
- Neden: `web/js/reader.js:527` `_up`, `d === 'snap'` dalında da `_sound` çağrılıyor. Native: `BookRenderer.kt:589` aynı mantık (kod okuma).
- Öneri: geri dönüşte ses çalma; sesi sayfa indeksi kesinleşince ver.
- Kanıt: `snd.js land`, `results_sound_land.json`.

### QA-05 - `pointercancel` ile tamamlanan çevirme sessiz - CONFIRMED (web) - P3
- Neredeyse karşıya sürükleyip sistem iptali: sayfa çevriliyor, 0 ses (beklenen 1).
- Neden: `web/js/reader.js:547` `_cancel` yalnız `curl.finishDrag()`. Native ikinci parmak yolu `BookRenderer.kt:542` benzer (SUSPECTED).

### QA-06 - 3B kitapta kaydırıcıyla atlayınca bayat doku kuyruğu birikiyor - CONFIRMED - P2
- 200 sayfalık PDF'te kaydırıcıyı sürükle: aynı anda 147 doku tutuldu (pencere yaklaşık 10); güncel sayfa 503 ms sonra netleşti. 120 görüntü sayfalı PDF'te 40 atlama: kuyrukta 112 bayat iş, yaklaşık 4 s.
- Neden: `web/js/reader.js:64` `ensureTextures` kuyruğa ekliyor, atlamada budamıyor; `:78` `_pump` hepsini çiziyor; tahliye yalnız sonraki `ensureTextures` çağrısında.
- Öneri: atlamada kuyruğu temizle, `_place` içinde pencere dışını yükleme.
- Telefon çözünürlüğünde GPU bellek etkisi ölçülmedi. Kanıt: `queue.js`.

### QA-07 - WebGL bağlamı kaybolunca 3B kitap siyah kalıyor - CONFIRMED (zorla kayıp) - P2
- `WEBGL_lose_context` ile kayıp: ekran siyah; kitabı kapatıp açmak da düzeltmiyor (`isContextLost` true).
- Neden: `web/js/reader.js` / `engine.js` içinde `webglcontextlost/restored` işleyicisi yok (yalnız `blackhole.js:86`).
- Gerçek cihazda görülme sıklığı ölçülmedi. Kanıt: `ctxlost.js`, `shots/context_restored.png`.

### QA-08 - Son çevirme, süreç hemen ölürse kayboluyor - CONFIRMED - P3
- Web: çevirmeden 0 ve 150 ms sonra yeniden yükleme: kayıtlı sayfa eski (viewer ve kitap); 600 ms sonra korunuyor.
- Emülatör: kaydırmadan hemen ve 0,8 s sonra `force-stop`: 6'da kaldı; 2,0 s sonra: 7 kaydedildi (`emu/kd2_*.png`). HOME + `am kill` sonrası konum korunuyor.
- Neden: `web/js/app.js:343` 600 ms debounce; `pagehide`/`visibilitychange` boşaltması yok.

### QA-09 - Yarım (kesik) EPUB uyarısız açılıyor - CONFIRMED - P3
- Dosyanın yarısı: 750 yerine 465 sayfa, hiçbir uyarı yok.
- Neden: `web/js/zipfs.js:103` `recovered` işareti kullanıcıya gösterilmiyor. Kanıt: `shots/broken_kirik_kesik_epub.png`.

### QA-10 - Büyük yazı tipinde (2.0) yerleşim sıkışıyor - CONFIRMED (emülatör) - P3
- Alt menü etiketleri birbirine değiyor, arama ipucu ve çipler kesiliyor, "Dosya ekle" kart başlığını örtüyor. 1.3'te sorun görülmedi. Kanıt: `emu/sheet3.png`, `emu/font20.png`.

### QA-11 - Giriş, yanıt vermeyen sunucuda süresiz bekliyor (web) - CONFIRMED - P3
- 35 s sonra düğme hâlâ pasif, hata yok. Neden: `web/js/net.js:26` `viaFetch` zaman aşımsız. Native `Net.kt:35` 60 s okuma sınırı var (koşulmadı). Efai web'de de 45 s'de "Düşünüyor" + Durdur (native 90 s).

### Küçük notlar (P3)
- Aynı dosya ikinci kez eklenince uyarısız kopya oluşuyor (CONFIRMED).
- Bozuk dosya mesajında İngilizce parça: "Bu dosya açılamadı: Unsupported file..." (CONFIRMED). Kaynak metin `web/js/sources.js:112`.
- Sayfa yüklenemezse boş sayfaya çevriliyor, hata bildirimi ve 1 ses var (CONFIRMED, `shots/sound_failed_load.png`).
- Monkey sırasında logcat'te "RENDER WARNING: there is no texture bound to the unit 2" yinelendi (CONFIRMED log, görsel etkisi görülmedi; `emu/logcat_monkey.txt`).

## 3. Sayfa çevirme sesi tablosu (web 3B kitap, yatay)

| Senaryo | Beklenen ses | Çalan | Sonuç |
|---|---|---|---|
| Düğmeyle normal çevirme | 1 | 1 | PASS |
| Tam sürükleme | 1 | 1 | PASS |
| Yarım sürükle, geri bırak | 0 | 1 | FAIL (QA-04) |
| Kısa yavaş sürükleme, geri dönüş | 0 | 1 | FAIL (QA-04) |
| Ortada pointercancel | 0 | 0 | PASS |
| Sona yakın pointercancel (sayfa döndü) | 1 | 0 | FAIL (QA-05) |
| İlk sayfada geri (kapak kapanır) | 1 | 1 | PASS |
| Kapalı kapağı kaydırarak açma | 1 | 1 | PASS |
| Son sayfada ileri (kapak) | 1 | 1 | PASS |
| Kapak kapalıyken sınırlar, düğme ve sürükleme (4 durum) | 0 | 0 | PASS |
| 30 ms arayla 5 komut (tek çift sayfa ilerledi) | 1 | 1 | PASS |
| İleri, geri | 2 | 2 | PASS |
| Animasyon sırasında ikinci hareket (tek çevirme) | 1 | 1 | PASS |
| Sürüklerken ikinci parmak | 0 | 0 | PASS |
| Kaydırıcıyla atlama | 0 | 0 | PASS |
| Ses kapalı (normal, yarım) / ses seviyesi 0 | 0 | 0 duyulan | PASS |
| Arka plana al, dön (görünürlük taklidi) | 0 | 0 | PASS |
| Dönüşten sonra ilk çevirme | 1 | 1 | PASS |
| Yavaş sayfa yükleme (2,5 s) | 1 | 1 | PASS |
| Başarısız sayfa yükleme (indeks değişti) | 1 | 1 | PASS (boş sayfa notu) |

## 4. Senaryo tablosu

| Senaryo | Beklenen | Gerçekleşen | Sonuç |
|---|---|---|---|
| İlk açılış turu; atla, yeniden yükle | tur bir kez | öyle, hata yok | PASS |
| Boş kitaplık | boş durum | öyle | PASS |
| Türkçe karakterli dosya adı | ad korunur | korundu | PASS |
| Uzun emojili ad | taşma yok | 208 karakter, taşma yok | PASS |
| Kitaplık araması (Türkçe) | harf duyarsız | 4 sorgu boş | FAIL (QA-03) |
| Aynı dosyayı iki kez ekleme | uyarı | sessiz kopya | FAIL (P3) |
| Boş, rastgele, konteynersiz, boş spine, boş CBZ, sahte/bozuk PDF, bozuk EPUB | açık hata, eklenmez | öyle | PASS |
| Bozuk resimli CBZ | çökmez | 3 sayfa açıldı | PASS |
| Kesik EPUB | uyarı | uyarısız 465 sayfa | FAIL (QA-09) |
| 1500 sayfa PDF | akıcı | açılış 1110 ms, atlama 86 ms, heap 9,5→9,9 MB | PASS |
| 1500 sayfada arama | bulur | 1883 ms | PASS |
| 120 görüntülü PDF, viewer | açılır | 1781 ms, heap 9,2→9,5 MB | PASS |
| Aynı dosya, 3B kitapta 40 atlama | hızlı netleşme | yaklaşık 4 s | FAIL (QA-06) |
| EPUB 250 bölüm, 750 sayfa | açılır, İçindekiler | 2402 ms, heap 39,5 MB, 250 giriş, atlama doğru | PASS |
| Görsel ağırlıklı EPUB (60) | açılır | 2005 ms, heap 8,1 MB | PASS |
| CBZ 200 sayfa, 200+ çevirme | sorunsuz | heap 7,8→8 MB | PASS |
| 120 hızlı çevirme (viewer, kitap) | takılma ve sızıntı yok | 13,5→14,4 ve 14,1→15,8 MB | PASS |
| 35 aç-kapat (web) | heap sabit | 13→13,3 ve 14,3→14,7 MB, DOM sabit | PASS |
| Sayfa hafızası, kapat-aç | korunur | korundu | PASS |
| Çevirmeden hemen sonra öldürme | korunur | kayboldu | FAIL (QA-08) |
| Arka plan + `am kill` (emülatör) | korunur | Sayfa 6 korundu | PASS |
| Kitap içi arama (Türkçe) | harf duyarsız | 5 sorgu boş | FAIL (QA-02) |
| Regex karakterleriyle arama | hata yok | yok | PASS |
| Vurgu ve not, yeniden yükleme | kalır | kaldı | PASS |
| Gece kâğıdı (viewer, 3B) | kalıcı | kalıcı | PASS |
| Yakınlaştırma (kıstırma, çift dokunma) | çalışır | viewer 1-4-1; kitap 1-2,6-1 (viewer'da çift dokunma tasarım gereği tam ekran) | PASS |
| Döndürme ve 360x300 (web) | sayfa korunur | korundu | PASS |
| Döndürme x3 (emülatör) | sayfa korunur, çift sayfa | öyle (`emu/rot_small.png`) | PASS |
| Çoklu seçim | düğmeler kullanılır | örtülü | FAIL (QA-01) |
| Tek kitap silme + Geri Al | geri gelir | geldi | PASS |
| WebGL bağlam kaybı | toparlanır | siyah kaldı | FAIL (QA-07) |
| Efai çevrimdışı | mesaj + yeniden dene | öyle | PASS |
| Efai 500 | okunur hata | öyle (ekran görüntüsü) | PASS |
| Efai 429, 503, HTML yanıtı | okunur hata | kart göründü, metin tek tek doğrulanmadı | PASS (kısmi) |
| Efai 45 s askıda | iptal edilebilir | Durdur var | PASS |
| Kitap içinden soru, çevrimdışı | mesaj | mesaj + yeniden dene | PASS |
| Office docx/xlsx/pptx aç-kapat-aç | açılır | açıldı | PASS |
| Rastgele baytlı docx | açık hata | öyle | PASS |
| Ayarlar kalıcılığı, ayar araması, 320 px | çalışır | öyle | PASS |
| Profil (çıkış yapılmış), ad kalıcılığı, Sosyal çevrimdışı | çalışır | öyle | PASS |
| Giriş, asılı sunucu | hata verir | 35 s sonra yok | FAIL (QA-11) |
| Paylaşım | dosya paylaşılır | yalnız API varlığı bakıldı | NOT TESTED |
| Bildirimler | - | - | NOT TESTED |
| Reklam yer tutucusu | - | "Bizi destekle" bağlantısı görüldü; reklam davranışı denenmedi | NOT TESTED |
| Soğuk açılış x5 (`am start -W`) | - | 761, 747, 1100, 1433, 761 ms (ortanca 761) | ölçüm |
| VIEW intent ile PDF açma | açılır | açıldı (1108 ms) | PASS |
| `send-trim-memory` (RUNNING_CRITICAL, COMPLETE) | sürer | sayfa korundu, çevirme sürdü | PASS |
| Uçak modu: okuma ve kitaplık | sürer | sürdü | PASS |
| 32 aç-kapat (emülatör) | plato | PSS 89,9 → 101,6 → 104,2 → 105,5 → 105,8 MB; Java heap 6,0→10,5 MB; Activity 1, WebView 3 sabit. Her turda kitabın açıldığı ayrıca doğrulanmadı | PASS |
| Monkey 3000 olay, tohum 20261226, uçak modunda | çökme/ANR yok | 0 FATAL, 0 ANR, süreç ayakta | PASS |
| Font ölçeği 1.3 / 2.0 | okunur | 2.0 sıkışık | FAIL 2.0 (QA-10) |

## 5. Test edilmeyenler
- Gerçek cihaz (hiçbiri), 90/120 Hz, FPS/kare süresi, CPU/GPU ölçümü.
- Native `BookActivity` 3B kitap ve native ses (emülatörde açılan PDF/EPUB web okuyucusuydu); native ses bulguları yalnız kod okuması.
- Bölünmüş ekran (yalnız web'de küçük pencere), sistem fotoğraf/dosya seçicisi, paylaşım çıktısı, bildirimler, reklam, hesapla giriş, Pejo içeriği, canlı Efai (0 soru gönderildi).
- Yer imleri, EPUB okuma ayarları, büyük dosya ve CBZ'nin emülatörde yüklenmesi, gerçek düşük bellek baskısı.
- 2.5.0 ile karşılaştırmalı çalıştırma.

## 6. Emülatörde bırakılan durum
Uçak modu kapatıldı, font ölçeği 1.0, otomatik döndürme açık (başlangıç değeri kaydedilmemişti). `/sdcard/Download/qa_pages40.pdf` ve uygulama kitaplığındaki test kayıtları (monkey'nin eklemiş olabilecekleri dahil) duruyor. `emu` kilidi bırakıldı.
