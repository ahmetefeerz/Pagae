# Pagae 2.2 — Kararlar

| # | Karar | Neden | Alternatif |
|---|---|---|---|
| D1 | Otomatik kapaklar **telefonda prosedürel** çizilir (12 stil, palet, tipografi), bir görüntü üretim modeliyle yapılmaz. | APK'ya anahtar konmaz; kitap içeriği dışarı gönderilmez. Maliyet sıfırdır, çevrimdışı ve anında çalışır. Sonuç her zaman okunabilir olur (kontrast kontrolü). | Bulut görüntü modeli: hem maliyetli hem gizlilik/onay gerektirir, sunucuda anahtar ve kota ister. İleride isteğe bağlı eklenebilir. |
| D2 | Tasarım `rec.design` / `dThumb*` alanlarında saklanır; `thumb*` (orijinal) hiç değişmez. `coverMode` hangisinin gösterileceğini seçer. | Orijinale dönüş kayıpsızdır; geçiş gerekmez. | Orijinalin üzerine yazmak geri dönüşü bozardı. |
| D3 | Asistan önce yerel kural tabanlıdır (TR/EN); Efai isteğe bağlıdır ve yalnızca künye ile talimatı gönderir. Yanıt `sanitize` ile doğrulanır. | Gizlilik ve maliyet: çoğu talimat ağ olmadan çalışır. | Her şeyi LLM'e göndermek daha yavaş olurdu ve bozuk JSON riski taşırdı. |
| D4 | Çökme günlüğü localStorage'a yazılır (`lumen.nbj.<id>`, en fazla 1,5 MB, 250 ms erteleme). | IndexedDB kaydı async ve ağırdır; günlük her tuş vuruşunda ucuz olmalıdır. Kotayı aşan büyük defterler atlanır. | Yalnızca IndexedDB otomatik kaydı: son 1–2 sn'lik değişiklik kaybolabilirdi. |
| D5 | Okumadan nota: her kitap için **tek bir** not defteri (`nbBook`), `#book:id:sayfa` iç bağlantısıyla. | Notlar dağılmaz; bağlantı kitabı doğru sayfada açar. Kitap silinse de not kalır. | Her alıntıya yeni defter açmak dağınıklık yaratırdı. |
| D6 | Efai not asistanı her zaman **önizleme → onay → ekle** sırasıyla çalışır ve tek geri alma adımıdır. | Kullanıcı verisine izinsiz dokunulmaz. | Doğrudan ekleme: yanlış/uzun çıktılar notu bozardı. |
| D7 | Tarayıcı çıktısı için üç açık hedef sunulur (kütüphane / İndirilenler / klasör seç). | Kullanıcılar "kaydet" ile "seç" arasında dosyanın nereye gittiğini bilemiyordu. | Tek "Kaydet" düğmesi: aynı karışıklık sürerdi. |
| D8 | Mevcut mimari korundu (WebView + Kotlin köprüsü); yeni modüller ayrı dosyalarda (`studio.js`, `nbclip.js`). | Kör yeniden yazım yapılmaz; regresyon riski düşük tutulur. | Compose'a geçiş: 2.2 kapsamının dışında. |
| D9 | Ayrı bir el yazısı yeniden tasarımı, ses yeniden adlandırma ve slash-komut genişletmesi **bu sürümde yapılmadı**. | Zaman bütçesi Kitap Stüdyosu ve Not defteri 2.0'ın sağlamlığına harcandı. Yarım özellik yayınlanmaz. | — |
