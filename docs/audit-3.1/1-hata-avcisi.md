# Pagae 3.0.0 (85, b6e6cdd) - Hata Avcısı Raporu

Ortam: web testleri Playwright + headless Chromium (swiftshader, 360x640, dış sunucular engelli); cihaz testleri emulator-5554 (Android 36, 1080x2400) üzerinde kurulu release 3.0.0. Kaynak dosyalarda değişiklik yapılmadı. Hiçbir bulgu düzeltilmedi ("Düzeltildi mi": HAYIR, hepsi için). Kanıt klasörü: scratchpad/agents/bug/. Yollar scratchpad/audit köküne göredir. `B` = android/app/src/main/kotlin/com/ahmetefe/lumen.

## A. Veri kaybı

### B1 - CONFIRMED - P0 - Native 3B kitap (önizleme): uygulama kapatılırsa okuma sayfası kaybolur
- Adımlar: PDF aç, native PDF motoru + "Native 3D book" ile aç (sayfa 2 kayıtlı), sayfa 3'e geç, `am force-stop`, yeniden aç, `db.all()`.
- Beklenen: sayfa 3. Olan: kayıtlı `last` = 1 (sayfa 2).
- Sebep: konum ve işaretler yalnız `finish()` sonucu ile web tarafına dönüyor (B/book/BookActivity.kt:208); onPause/onStop'ta kalıcı yazım yok, onSaveInstanceState yalnız sayfayı tutuyor (:191).
- Öneri: onStop'ta (ve her sayfa/işaret değişiminde) sayfa + işaretleri yerel dosyaya atomik yaz, açılışta web tarafına aktar.
- Kanıt: n0.png, n1.png, oturum çıktısı. Kapsam: yalnız Tanılama'dan native motoru açanlar (varsayılan kapalı).
- Aynı yol nedeniyle native kitapta yapılan vurgu/notların da kaybolması: SUSPECTED (vurgu ile denenmedi).

### B2 - CONFIRMED - P1 - Efai: "düzenle ve yeniden gönder" sonraki mesajları hemen siliyor
- Adımlar: 4 mesajlı sohbet, ilk kullanıcı mesajında düzenle'ye dokun, hiçbir şey gönderme, sayfayı yenile.
- Beklenen: gönderene kadar sohbet korunur. Olan: sohbetin tamamı kalıcı olarak silindi ([4] -> []), onay yok.
- Sebep: web/js/efaitab.js:210 (`messages.slice(0,i)` + `convs.remove`).
- Öneri: kesmeyi gönderme anında yap; vazgeçme yolu ver.
- Kanıt: misc2.js, misc2.log, efai_edit.png.

### B3 - SUSPECTED - P1 - Office Studio: kayıt web tarafında başarısız olursa taslak çoktan silinmiş
- B/ui/OfficeStudioActivity.kt:138 taslağı, web/js/nativeshell.js `nativeStudioBack` -> web/js/app.js:131 `replaceBlob` sonucu bilinmeden siliyor. Kota dolu / dosya açılamazsa "Could not save" çıkar, düzenlemeler taslaktan geri gelmez.
- Öneri: taslağı yalnız web onayından sonra sil. Yeniden üretilmedi (depolama doldurulmadı).

## B. Sayfa çevirme ve ses (öncelik b)

### B4 - CONFIRMED - P1 - İptal edilen dokunma sayfayı çeviriyor (web 3B kitap, cihazda)
- Adımlar: sayfa 2, `input motionevent DOWN 960 1300; MOVE 800; MOVE 500; CANCEL`.
- Beklenen: sayfa 2. Olan: sayfa 3, ses yok.
- Sebep: web/js/reader.js:547-552 `_cancel` -> `curl.finishDrag()` (iptali bırakma gibi sayıyor).
- Öneri: iptalde her zaman geri yaylan (commit etme). Kanıt: sound.log satır D (tarayıcı) ve emülatör çıktısı.

### B5 - CONFIRMED - P1 - İptal edilen dokunma native kitapta sayfayı çeviriyor ve ses çalıyor
- Adımlar: native kitap sayfa 2, DOWN 960 -> MOVE 900 (yalnız 60 px) -> CANCEL.
- Olan: sayfa 3'e geçti ve yeni AudioTrack oluşturuldu (dumpsys audio, 19:01:08).
- Sebep: B/book/BookView.kt:86 iptalde `pointerUp(j, 0.0, 0.0, true)` çağırıyor; B/book/BookRenderer.kt:571-589 bu (0,0) noktasına `dragTo` yapıyor, yani dev bir sola çekme.
- Öneri: `cancelled` ise dragTo ve ses yok, sayfayı geri bırak. 2.5.0'da da var. Kanıt: n0.png, n1.png.

### B6 - CONFIRMED - P2 - Sayfa değişmeden ses (web)
- Kenarda 800 ms basılı tutup bırakma: sayfa 12->12, 1 ses. 30 px çekip geri yaylanma: 12->12, 1 ses.
- Sebep: web/js/reader.js:539-541 (`this._sound(..., d === 'snap')` geri yaylanmada da çalıyor). Native karşılığı B/book/BookRenderer.kt:589 (koddan; native'de ayrıca denenmedi).
- Öneri: ses yalnız sayfa indeksi gerçekten değişince (commit anında) ve bir kez. Kanıt: sound.js, sound.log (A, B).

### B7 - CONFIRMED - P3 - Ses çevirme başında çalıyor; tamamlanmayan çevirmede de duyuluyor
- `go; go; goTo(10)` art arda: sonuç 12->11, 1 ses (sound.log E). Sebep: web/js/reader.js:199 (ses turn() başında), native BookRenderer.kt:617.
- Kapak aç/kapa da sayfa indeksi değişmeden "sayfa" sesi çalıyor (web/js/bookcover.js:362,369; son sayfada ileri: 40->40, 1 ses - sound.log F). Kasıtlı kapak sesi olabilir; ürün kararı.
- Ses envanteri: web çevirme (reader.js:199, 541), web kapak (bookcover.js:362,369), ayar önizlemesi (app.js), native çevirme (BookRenderer.kt:589, 617), native ayar önizlemesi (SettingsActivity.kt), LightBook ışık/intro sesleri, not sesi oynatma (nbedit.js), sesli okuma (TTS). Son üçü test edilmedi. Sessiz modda PageSound: USAGE_ASSISTANCE_SONIFICATION kullanıyor, sistemin susturması beklenir; test sonuçsuz.

### B8 - CONFIRMED - P2 - Metin alanına yazarken boşluk tuşu arkadaki kitabın sayfasını çeviriyor
- 3B kitap açık, Araçlar -> "Araç ara" alanına "a b c" yaz: sayfa 11->13, alanda "abc" (boşluklar yutuldu).
- Sebep: web/js/reader.js:434 keydown girdi/sheet kontrolü yapmıyor (comic okuyucuda kontrol var).
- Öneri: hedef input/textarea/contenteditable ise veya sheet açıksa çık. Donanım klavyesi için kesin; Android yazılım klavyesinde NOT TESTED. Kanıt: misc2.log, space_turn.png.

## C. Gezinme

### B9 - CONFIRMED - P2 - EPUB "Metin ve sayfa" panelinde geri tuşu kitabı kapatıyor, panel ekranda kalıyor
- Adımlar: EPUB aç, Araçlar -> Metin ve sayfa, geri. Olan: kitaplık üstünde panel açık kalır.
- Sebep: web/js/app.js:697 sheet listesinde `ep-sheet` yok. Öneri: ekle. Kanıt: ep_back.png, back.log.
- Aynı taramada PDF/EPUB Araçlar menüsündeki diğer paneller geri tuşuyla düzgün kapandı.

### B10 - CONFIRMED - P2 - Profil panelinde geri tuşu uygulamadan çıkıyor
- `__lumenBack()` false dönüyor, panel açık; B/MainActivity.kt:848 false ise `finish()`. 2.5.0'da da aynı. `prof-sheet` app.js:697 listesinde yok. Kanıt: back3.log. Cihazda tuşla ayrıca denenmedi.

## D. "Menüleri bulamıyorum" envanteri (öncelik a)

Ölçüm: inv.js (2.5.0 = ea83f4f web, 3.0.0), inv.log, `250_*.png` / `300_*.png`.

| Özellik | 2.5.0 | 3.0.0 | Durum |
|---|---|---|---|
| Profil (alt sekme) | alt çubukta | Pejo açıksa sekme gizleniyor, yerine Pejo; yalnız sol üst avatar | TAŞINDI (B11) |
| Ayarlar, Tara, arama, Profil avatarı - Efai sekmesinde | üstte görünür | üst çubuk gizli | O SEKMEDE YOK (B12) |
| "Dosyaları seç ve sor" (çoklu belge) | Efai sekmesinde büyük düğme (sekme + 1) | Efai > + > "Birden çok kitabı karşılaştır" (sekme + 2); 2'den az EPUB dışı belge varsa hiç görünmez | DERİNLEŞTİ / GÖRÜNMEZ (B13) |
| Efai sekmesindeki "bir dosya aç" kitap listesi | görünür | + menüsünde | TAŞINDI |
| Araçlar menüsü ilk ekran (360x640) | 6 araç görünür | arama + 4 kısayol çipi sonrası 3 araç | DERİNLEŞTİ (B14); 23 aracın adı ve sırası aynı |
| İçindekiler/sayfalar/yer imleri | Araçlar içinde | ayrıca alt çubukta düğme | EKLENDİ |
| Ana sayfa | çalışma alanı + kitaplar | örnek kitap kartı eklendi | EKLENDİ |
| Ekle menüsü | - | "Örnek kitap" | EKLENDİ |
| Çizgi roman okuyucu ve ayarları | - | yeni | YENİ |
| Native 3B kitap/önizlemeler | Tanılama'ya bağlı, gizli | aynı | DEĞİŞMEDİ |

index.html farkı yalnız ekleme (+53, 0 silme): kaldırılan giriş noktası bulunmadı.

- B11 - CONFIRMED - P2 - Pejo açıkken alt çubuktaki Profil sekmesi kayboluyor. web/js/pejo.js:289. Emülatör: e0.png. Öneri: Profil sekmesini koru (Pejo'yu 7. yap ya da Pejo içinden değil, Profil yanında ver) veya bir kerelik yönlendirme göster.
- B12 - CONFIRMED - P2 - Efai sekmesinde üst çubuk gizli (web/css/efai.css:70; Pejo'da da web/css/pejo.css:69, koddan). Kanıt: 300_tab_efai.png / 250_tab_efai.png.
- B13 - CONFIRMED - P2 - Çoklu belge sorma girişi görünmez oldu. web/js/efaitab.js:192. Kanıt: multi_250.png, multi_300.png, epubmulti.log (yalnız EPUB ile test; "karşılaştır" maddesi koşulu koddan). Öneri: Efai karşılama ekranında görünür düğme; koşul sağlanmıyorsa devre dışı göster.
- B14 - CONFIRMED - P3 - Araçlar menüsünde çipler listeyi aşağı itiyor. Kanıt: inv.log, 250_tools.png / 300_tools.png.

## Elenen şüpheler
- EPUB'da 2.5.0 -> 3.0.0 güncellemesinde vurgu/konum kayması: YOK (isik.epub, 1.0 ve 1.2 boyut, tüm sayfa başları aynı; upgrade.log).
- Native kitapta sağ kenardan sola kaydırmanın sayfa çevirmesi: tam ekranda beklenen davranış, hata sayılmadı.

## Test EDİLMEYENLER
Gerçek telefon; Office açma-düzenleme-kaydetme (yalnız kod); çizgi roman görüntüleme ve geri tuşu (audit fixture'ında cbz yok); Efai canlı servis (0 soru gönderildi); Pejo hesap/gönderi; reklamlar; ReadAloudService/TTS ve arka plan sesi; LightBook intro/ışık sesleri; not ses kaydı; yedekleme/geri yükleme; depolama kotası; bellek/WebGL/bitmap/dosya tanıtıcısı sızıntıları; uzun süreli kullanım; iki parmakla çevirme; döndürme; Android 7-12. Dil: yalnız Türkçe arayüz.

Küçük, doğrulanmamış (SUSPECTED, P3): web/js/backup.js yalnız `lumen.` önekli localStorage anahtarlarını yedekliyor (`pagae.` anahtarları dışarıda); MainActivity "farklı kaydet" başarısız olursa hedef belgeyi siliyor, kullanıcı mevcut dosyayı seçtiyse o dosya gider (B/FileIo.kt saveTo).

## Emülatörde bıraktığım iz
Native PDF motoru test için açıldı ve geri kapatıldı; zil modu SILENT yapılıp NORMAL'e döndürüldü; uygulama force-stop edilip yeniden başlatıldı. Kilitler bırakıldı.
