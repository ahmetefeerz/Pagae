# Pagae 4.4.0 (95) — Efai SPACE raporu

*27 Aralık 2026. Karşılaştırma tabanı 4.3.0 (94). Teknik ayrıntı: [Efai SPACE](../EFAI_SCENE.md)*

## 1. Yeni grafik mimarisi

Efai sekmesi, kitap içindeki Efai paneli ve SPACE aynı sahneyi kullanır. Her ışın Kerr uzayında geriye doğru izlenir, geçtiği maddeden ışık toplar. Kareler zaman içinde birleştirilir; ardından ışık taşması ve film eğrisi uygulanır. Yıldızlar tam çözünürlükte, bükülmüş yönlerle çizilir.

Eskisi neden yetmiyordu: ışık yolları dönmeyen bir deliğin hazır tablosundan geliyordu, disk tek bir gerilmiş görüntünün 7–16 örneğiyle dolduruluyordu. Bu yüzden bulanık sis gibi görünüyor, taneler seçilmiyor ve çevresinde uçulamıyordu.

![Aynı kamera: 4.3 ve 4.4](../img/efai-space-before-after.jpg)

## 2. Blender hattı

`tools/efai_space/` klasörü disk dokusunu üretir, sahneyi boş bir Blender 5.3 dosyasında ayrı bir ışın çözücüyle (OSL, Cycles) kurar ve canlı görüntüyle karşılaştırır. Referans sahne `Pagae_Blender_Lab/Scenes/EfaiSpace/` klasöründedir. Mevcut hiçbir `.blend` dosyası açılmadı ya da değiştirilmedi.

## 3. Araçlar

| Araç | Durum |
|---|---|
| Blender 5.3 (Python, Cycles, OSL, kompozitör, OpenEXR) | Kuruluydu, referans için kullanıldı |
| Playwright + Chromium (WebGL 2, ANGLE) | Kuruluydu, testler ve ölçümler için kullanıldı |
| Android SDK, emülatör | Kuruluydu, derleme ve deneme için kullanıldı |
| Android GPU Inspector, RenderDoc, Vulkan SDK | Kurulmadı: çizim WebView içinde ve ölçülecek telefon bağlı değildi |

Yeni skill, eklenti ya da kütüphane kurulmadı.

## 4. Fizik modeli

| Denklemden gelen | Simülasyonlardan esinlenen | Sadeleştirilen | Sanat |
|---|---|---|---|
| Işık yolları, gölge, foton halkası, diskin bütün görüntüleri, en iç kararlı yörünge, maddenin hızı, Doppler ve kırmızıya kayma, yıldızların bükülmesi, uzayın sürüklenmesi | İnce, düzensiz, girdaplı ve içe doğru ısınan disk | Işık yoldayken madde durur; ışık birden çok kez saçılmaz; adım sayısı sınırlıdır | Renkler, bulut biçimleri, parlaklık, kameraya yakın gazın seyrelmesi, yıldızların yeri, soru yolculuğu, ses |

Aynı ayrım uygulamada "Burada ne gerçek?" başlığında durur. Modeli hiçbir kurum denetlemedi.

## 5. Parçacıklar

Diskteki parıltılar ayrı ayrı hücrelerdedir, kendi yarıçaplarının hızıyla döner ve ışınlarla birlikte bükülür. Performans düzeyinde 1, Dengeli'de 2, Yüksek ve Ultra'da 3 katman vardır. Kamera çevresindeki toz ayrıca çizilir.

## 6. Kamera

Tek parmak çevirir, iki parmak yaklaştırır, çift dokunuş içeri girer. Altı hazır bakış noktası var. Kamera hareketi kare hızından bağımsızdır ve deliğin içine giremez. Soru yolculuğu yanıtı bekletmez, atlanabilir. Telefonu çevirerek bakma kapalı başlar; sensör verisi saklanmaz ve gönderilmez.

## 7. Çizim motoru kararı

WebGL 2 korundu. İş yükü tek bir ışın gölgelendiricisinde; Vulkan, Filament, Unity, Unreal ya da Godot da aynı gölgelendiriciyi çalıştırırdı ve yanına ikinci bir motor, ek boyut ya da WebView altında ikinci bir yüzey getirirdi. **Bu bir mimari değerlendirmedir:** başka bir motor kurulup ölçülmedi. WebGPU denemesi de yapılmadı.

## 8–9. Gerçek telefon, GPU ve bellek

**Gerçek telefonda ölçüm yok**, çünkü bağlı bir telefon yoktu. Telefon için FPS, GPU, bellek ve ısınma değeri verilemiyor. Bilgisayarda (RTX 4060), Yüksek düzeyde, yolculuk sırasında:

| Ortanca | %95 | %99 | En uzun |
|---|---|---|---|
| 16,6 ms | 17,6 ms | 18,0 ms | 93,7 ms (ekran görüntüsü alınırken) |

## 10. Referansla karşılaştırma

| Görünüm | Ortalama fark (255 üzerinden) | Benzerlik (korelasyon) |
|---|---|---|
| Sinematik | 2,99 | 0,983 |
| Monokrom | 5,88 | 0,988 |
| Mavi | 5,31 | 0,991 |

Karşılaştırma iki hatayı ortaya çıkardı, ikisi de düzeltildi: doku fazla yumuşaktı ve rastgelelik her ekran kartında başka sonuç veriyordu. Ayrı bir test, hızlı dönen delikte gölgenin %8'e kadar büyük çizildiğini buldu; o da düzeltildi.

## 11. Olmayanlar ve açık kalanlar

- Gerçek telefon ölçümü, GPU profili ve ısınma testi yapılmadı.
- WebGPU ve başka motor denemesi yapılmadı.
- Işığın çoklu saçılması ve manyetik alan simülasyonu yok.
- Efai'nin fotoğrafa bakması için sunucu tarafının yayına alınması gerekiyor.

## Son kontroller

- Sürüm derlemesi ve lint: başarılı. Kotlin: 162 test, 2 atlandı, 0 hata.
- Tam JS takımı (468 sn, altı parça aynı anda, emülatör açıkken): 298 geçti, 6 kaldı. Kalan altısı tek tek çalıştırılınca geçti.
- Ara sunucu, kapak ve sorun bildirme testleri geçti. **Kredi testi çalışmadı:** bu bilgisayarda kurulu olmayan `redis-server` programını istiyor.
- Emülatör (Android 16): paket 4.3.0'ın üzerine kuruldu, kitaplık korundu. SPACE açıldı, kamera döndü, hareketle kontrol eğmeye doğru yönde yanıt verdi. Sistem kaydına göre sensör SPACE'ten çıkınca kapanıyor. Efai'ye gerçek bir soru soruldu; yolculuk oynadı, yanıt geldi ve anlatılan yer sahnede işaretlendi.
- Boyut: APK 61.958.475 bayt (+882.643), AAB 54.348.464 bayt (+886.211). Artışın çoğu yeni disk dokusu.
- Gerçek telefonda denenmedi.
