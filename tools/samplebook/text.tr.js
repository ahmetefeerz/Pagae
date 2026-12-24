/* The text of the sample book in Turkish. The helpers (fig, ask, card, table, svg) come from build.js. [n] points to the list of sources. */
'use strict';
module.exports = ({ fig, ask, card, table, svg }) => ({
  lang: 'tr', title: 'Kara Delikler: Evrenin Derinlikleri ve Efai Intelligence', short: 'Kara Delikler', creator: 'Pagae · Efai Intelligence',
  cover: ['KARA', 'DELİKLER', 'Evrenin derinlikleri ve Efai Intelligence', 'PAGAE ÖRNEK KİTAP'], contents: 'İçindekiler', chapter: 'BÖLÜM', cardName: 'Bilgi kartı', askName: 'Efai’ye sor',
  labels: {
    anatomy: ['Olay ufku', '1 rₛ', 'Foton küresi', '1,5 rₛ', 'En içteki kararlı yörünge', '3 rₛ', 'Yığılma diski', 'Gölgenin kenarı 2,6 rₛ'],
    rays: ['Uzaktan geçen ışık: hafifçe bükülür', 'Yakından geçen ışık: geri döner', 'Çok yaklaşan ışık: yutulur'],
    size: ['Merkür’ün yörüngesi', 'Neptün’ün yörüngesi', 'M87* olay ufku', 'Sgr A* olay ufku', 'Neptün’ün yörüngesiyle karşılaştırma', 'Merkür’ün yörüngesiyle karşılaştırma'],
    time: ['Merkezden uzaklık (rₛ)', 'Saatin hızı', 'Uzaktaki saat = 1'], wave: ['Yaklaşma', 'Birleşme', 'Durulma', 'Zaman'],
    efai: ['Sen', 'Sorun ve seçtiğin sayfa', 'Pagae', 'Yalnızca gereken bölüm', 'Efai', 'Yanıt ve sayfa numarası'], star: ['Hidrojen', 'Helyum', 'Karbon', 'Neon', 'Oksijen', 'Silisyum', 'Demir çekirdek'],
  },
  front: `<h1>Bu kitap nasıl okunur?</h1>
<p>Bu, Pagae ile gelen küçük bir ansiklopedi. Kara deliklerin nasıl doğduğunu, ışığı ve zamanı nasıl büktüğünü, onları nasıl gördüğümüzü ve henüz neyi bilmediğimizi anlatıyor. İnternet olmadan da okunur; bütün metin ve resimler telefonunda.</p>
<p>Bazı resimler <b>hareketlidir</b>. Üzerine dokununca durur, yeniden dokununca oynar. Sayfayı çevirirken ve uygulama arka plandayken kendiliğinden dururlar.</p>
<p>Çerçeveli sorular <b>Efai noktalarıdır</b>. Birine dokunduğunda soru Efai penceresine yazılır; göndermek sana kalır. Aşağıdakiyle deneyebilirsin.</p>
${ask('Bu kitapta neler anlatılıyor? Kısaca özetle ve nereden başlamamı önerirsin?', 'Bu kitapta neler var, nereden başlamalıyım?')}
<p>Metindeki köşeli parantezli sayılar, kitabın sonundaki kaynak listesini gösterir. Ölçülmüş değerler ölçüm belirsizliğiyle, tahminler ise tahmin olarak yazıldı.</p>`,
  chapters: [
    { title: 'Işığın kaçamadığı yer', lead: 'Bir düşünce deneyinden, fotoğrafı çekilen bir gökcismine', body: `
<h2>Kara delik nedir?</h2>
<p>Kara delik, kütlenin öyle küçük bir hacme sıkıştığı bir uzay bölgesidir ki sınırını geçen hiçbir şey, ışık bile, geri dönemez. Bu sınıra <b>olay ufku</b> denir. Ufuk katı bir yüzey değildir; üzerinde duracak bir yer yoktur. Uzay-zamanda, geçişin tek yönlü olduğu bir sınırdır.</p>
<p>Yaygın sanının aksine kara delikler çevrelerini elektrik süpürgesi gibi emmez. Güneş’in yerine bugün aynı kütlede bir kara delik koyabilseydik Dünya aynı yörüngede dönmeyi sürdürürdü; yalnızca hava çok soğuk ve karanlık olurdu. Kütleçekiminin olağanüstü hale geldiği yer, kara deliğin hemen yakınıdır.</p>
<h2>İki yüz yıllık bir fikir</h2>
<p>1783’te İngiliz din adamı ve doğa bilimci John Michell, yeterince büyük ve yoğun bir yıldızın ışığının kendi çekiminden kurtulamayacağını hesapladı. Pierre-Simon Laplace 1796’da benzer bir düşünceyi yazdı. Işığın doğası daha iyi anlaşılınca fikir uzun süre unutuldu.</p>
<p>Einstein 1915’te genel göreliliği tamamladı. Birkaç hafta sonra Karl Schwarzschild, savaş cephesinde görevliyken bu denklemlerin ilk kesin çözümünü buldu [1]. Çözüm, bugün onun adıyla andığımız yarıçapı içeriyordu. Robert Oppenheimer ile Hartland Snyder 1939’da çöken bir yıldızın kendini dış dünyadan nasıl ayıracağını gösterdi [2]. Roger Penrose 1965’te, belirli koşullar sağlandığında çöküşün bir tekillikle sonuçlanmasının kaçınılmaz olduğunu kanıtladı [3].</p>
<h2>Kuramdan gözleme</h2>
<p>Kuğu takımyıldızındaki Cygnus X-1, geniş kabul gören ilk kara delik oldu; kütlesi yaklaşık 21 Güneş kütlesidir [4]. Samanyolu’nun merkezindeki Sagittarius A* çevresinde dolanan yıldızlar onlarca yıl izlendi ve ortadaki görünmez cismin kütlesi 4,30 milyon Güneş kütlesi olarak ölçüldü [5]. Reinhard Genzel ve Andrea Ghez bu çalışmalarıyla, Roger Penrose da kuramsal kanıtıyla 2020 Nobel Fizik Ödülü’nü paylaştı.</p>
<p>10 Nisan 2019’da ise bir kara deliğin gölgesinin ilk görüntüsü yayımlandı. O görüntünün hikâyesi beşinci bölümde.</p>
${ask('Güneş’in yerine aynı kütlede bir kara delik konsaydı Dünya’ya ne olurdu? Adım adım anlat.', 'Güneş bir kara delik olsaydı ne olurdu?')}
${card(['<b>Tanım:</b> kaçış hızının ışık hızına ulaştığı, geri dönüşü olmayan bölge', '<b>Sınırı:</b> olay ufku; madde değil, geometri', '<b>İlk kesin çözüm:</b> Karl Schwarzschild, 1916’da yayımlandı', '<b>İlk görüntü:</b> M87*, 10 Nisan 2019'])}` },
    { title: 'Bir yıldızın son günü', lead: 'Kara delikler nasıl doğar?', body: `
<h2>Dengede bir ateş</h2>
<p>Bir yıldız, milyonlarca yıl süren bir dengedir. Kütleçekimi onu içeri doğru sıkıştırır, çekirdeğindeki füzyonun ürettiği enerji ise dışarı doğru iter. Hidrojen tükendiğinde çekirdek büzülür, ısınır ve sıradaki elementi yakmaya başlar: helyum, karbon, neon, oksijen, silisyum.</p>
${fig('star', 'Çökmeden hemen önceki dev yıldızın kesiti', 'Çöküşten hemen önce dev bir yıldız. Kabukların sırası doğrudur; kalınlıkları ölçekli değildir, gerçek çekirdek çok daha küçüktür.', { svg: 'star' })}
<p>Her aşama öncekinden hızlıdır. Güneş’in yaklaşık 25 katı kütledeki bir yıldızda hidrojen milyonlarca yıl, karbon birkaç yüzyıl, silisyum ise yaklaşık bir gün yeter [6]. Sonunda çekirdekte demir birikir. Demiri birleştirmek enerji vermez, enerji ister. Ateş söner.</p>
<h2>Çöküş</h2>
<p>Demir çekirdek yaklaşık 1,4 Güneş kütlesini, yani <b>Chandrasekhar sınırını</b> aşınca elektronların basıncı onu artık taşıyamaz. Çekirdek bir saniyeden kısa sürede, saniyede on binlerce kilometre hızla çöker.</p>
${fig('fall', 'Dev bir yıldızın çöküşü, patlaması ve geride kalan kara delik', 'Çöküş, süpernova ve geride kalan kara delik. Bu bir canlandırmadır: gerçekte çöküş saniyeler, kalıntının yayılması yüzyıllar sürer.', { move: 1 })}
<p>Bundan sonrası kütleye bağlıdır. Çekirdek bir <b>nötron yıldızı</b> olarak ayakta kalabilir. Nötron yıldızlarının taşıyabileceği en büyük kütle kesin bilinmiyor; tahminler iki ile üç Güneş kütlesi arasında. Bu sınır aşılırsa bilinen hiçbir kuvvet çöküşü durduramaz ve bir kara delik doğar. Bazı yıldızların parlak bir patlama olmadan, sessizce çöktüğü de düşünülüyor.</p>
<h2>Üç boy kara delik</h2>
${table(['Tür', 'Kütle (Güneş = 1)', 'Örnek'], [['Yıldız kütleli', 'yaklaşık 3 – 100', 'Gaia BH3: 33'], ['Orta kütleli', '100 – 100 000', 'Az sayıda aday'], ['Süper kütleli', '100 000 – milyarlarca', 'Sgr A*: 4,3 milyon']])}
<p>Gaia BH3, yaklaşık 2000 ışık yılı uzakta, eşinden madde çekmeyen sessiz bir kara deliktir. Onu yalnızca eş yıldızının gökyüzündeki küçük salınımı ele verdi [7].</p>
<p>Süper kütleli kara deliklerin nasıl bu kadar çabuk büyüdüğü hâlâ açık bir sorudur. James Webb Uzay Teleskobu ve Chandra gözlemleri, evren yaklaşık 470 milyon yaşındayken bile büyük kara deliklerin var olduğuna işaret ediyor [8].</p>
${ask('Neden demir çekirdekte füzyon durunca yıldız çöker? Bağlanma enerjisini basit bir örnekle açıkla.', 'Neden demir yıldızın sonu oluyor?')}
${card(['<b>Chandrasekhar sınırı:</b> yaklaşık 1,4 Güneş kütlesi', '<b>Silisyum yanması:</b> yaklaşık bir gün', '<b>Çekirdeğin çöküşü:</b> bir saniyeden kısa', '<b>Galaksimizin merkezi:</b> 4,30 milyon Güneş kütlesi'])}` },
    { title: 'Olay ufku', lead: 'Geri dönüşün olmadığı çizgi', body: `
<h2>Bir yarıçap, bir formül</h2>
<p>Dönmeyen bir kara deliğin ufkunun yarıçapı yalnızca kütlesine bağlıdır:</p>
<p class="f">r<sub>s</sub> = 2GM / c²</p>
<p>G kütleçekim sabiti, M kütle, c ise ışık hızıdır. Sonuç şaşırtıcı derecede yalındır: her bir Güneş kütlesi için yaklaşık 3 kilometre. Kütle iki katına çıkarsa yarıçap da iki katına çıkar.</p>
${table(['Cisim', 'Kütle (Güneş = 1)', 'Schwarzschild yarıçapı'], [['Dünya', '0,000003', '9 milimetre'], ['Güneş', '1', '2,95 kilometre'], ['Gaia BH3', '33', '97 kilometre'], ['Sgr A*', '4,3 milyon', '12,7 milyon kilometre'], ['M87*', '6,5 milyar', '19 milyar kilometre']])}
<p>Dünya ve Güneş kara deliğe dönüşmez; tablo yalnızca ne kadar sıkıştırılmaları gerektiğini gösterir.</p>
<h2>Kara deliğin çevresi</h2>
${svg('anatomy', 'Kara deliğin çevresindeki bölgeler, ölçekli', 'Dönmeyen bir kara deliğin çevresi, ölçekli. rₛ Schwarzschild yarıçapıdır.')}
<p><b>Foton küresi</b>nde (1,5 r<sub>s</sub>) ışık bir çember üzerinde dolanabilir, ama bu yörünge kararsızdır: en küçük sapma onu ya içeri ya dışarı gönderir. Maddenin kararlı biçimde dönebileceği en iç yörünge 3 r<sub>s</sub>’dedir. Daha içeride her şey hızla düşer.</p>
<h2>Uzaktan bakan ne görür?</h2>
<p>Kara deliğe düşen bir lambayı güvenli bir uzaklıktan izlediğini düşün. Lamba saniyede bir yanıp sönsün. Yaklaştıkça sinyallerin arası açılır, ışık kızarır ve soluklaşır. Ufku geçişini hiçbir zaman görmezsin; görüntü ufkun hemen dışında donar ve kararıp kaybolur.</p>
${fig('infall', 'Kara deliğe düşen bir ışık kaynağının uzaktan görünüşü', 'Düşen bir ışığın uzaktan görünüşü. Noktalar, ışığın kendi saatine göre eşit aralıklarla bırakıldı. Konum ve kızarma genel görelilikten hesaplandı.', { move: 1 })}
<p>Lambayla birlikte düşen biri ise ufukta özel bir şey fark etmez. Sonlu bir sürede geçer ve merkeze doğru yolculuğu kaçınılmaz hale gelir.</p>
<h2>Uzayıp incelmek</h2>
<p>Ayaklarına etki eden çekim, başına etki edenden güçlüyse vücut uzar. Buna <b>spagettileşme</b> denir. On Güneş kütleli bir kara deliğin ufkunda iki metrelik bir insanın başı ile ayağı arasındaki fark, Dünya’daki çekimin milyonlarca katıdır. Sagittarius A*’nın ufkunda ise bu fark Dünya’daki çekimin yaklaşık on binde biridir: büyük bir kara deliğin ufkunu hiçbir şey hissetmeden geçebilirdin.</p>
${ask('Neden büyük bir kara deliğin ufkunda gelgit kuvveti daha zayıf? Formül kullanarak ama basitçe anlat.', 'Büyük kara delikler neden daha “nazik”?')}
${card(['<b>Schwarzschild yarıçapı:</b> 2GM / c², Güneş kütlesi başına 2,95 km', '<b>Foton küresi:</b> 1,5 rₛ', '<b>En içteki kararlı yörünge:</b> 3 rₛ', '<b>Dönen kara delikler:</b> Roy Kerr’in 1963 çözümüyle tanımlanır; ufukları daha küçüktür'])}` },
    { title: 'Yığılma diski', lead: 'Karanlığın çevresindeki en parlak ateş', body: `
<h2>Düşen madde neden parlar?</h2>
<p>Kara delik ışık yaymaz, ama çevresi evrenin en parlak yerlerinden biri olabilir. Yaklaşan gazın neredeyse her zaman biraz dönüşü vardır; bu yüzden doğrudan içeri düşmez, bir <b>disk</b> oluşturur. İç halkalar dıştakilerden hızlı döner. Manyetik alanların yol açtığı çalkantı ve sürtünme gazı milyonlarca dereceye kadar ısıtır.</p>
${fig('disk', 'Bir kara delik ve yığılma diski', 'Canlı görüntü: ışığın yolları Schwarzschild geometrisinden hesaplanır, plazmanın renkleri sanatsaldır. Diskin arkası, kütleçekimi ışığı büktüğü için deliğin üstünde ve altında görünür.', { live: 'cx=0.5 cy=0.5 r=0.15 incl=9 roll=-9 dist=30 warm=1' })}
<h2>Evrenin en verimli motoru</h2>
<p>Hidrojen füzyonu, kütlenin yaklaşık yüzde 0,7’sini enerjiye çevirir. Dönmeyen bir kara deliğe diskten düşen maddede bu oran yüzde 5,7’ye, en hızlı dönen kara deliklerde kuramsal olarak yaklaşık yüzde 42’ye çıkar.</p>
${table(['Süreç', 'Enerjiye dönen kütle'], [['Hidrojen füzyonu', '% 0,7'], ['Dönmeyen kara delik', '% 5,7'], ['En hızlı dönen kara delik', '% 42’ye kadar']])}
<p>Bu yüzden bazı galaksilerin merkezi, galaksinin bütün yıldızlarından parlaktır. Bunlara <b>kuasar</b> diyoruz.</p>
<h2>Neden bir taraf daha parlak?</h2>
<p>Diskin iç kısmında gaz ışık hızına yakın hızlarda döner. Bize doğru gelen taraftaki ışık güçlenir ve maviye kayar, uzaklaşan taraftaki zayıflar. Yukarıdaki görüntüdeki dengesiz parlaklığın nedeni bu <b>göreli ışınlama</b>dır. Aynı asimetri M87*’nin gerçek görüntüsünde de görülür [9].</p>
<h2>Fışkırmalar</h2>
<p>Bazı kara delikler, yakalayamadıkları maddeyi kutuplarından ışık hızına yakın iki ince demet halinde fırlatır. M87 galaksisinin fışkırması yaklaşık 5000 ışık yılı uzunluğundadır. Bu gücün, kara deliğin dönüşü ile onu saran manyetik alanlardan geldiği düşünülüyor; ayrıntılar hâlâ araştırılıyor.</p>
${fig('disktop', 'Yığılma diskinin yukarıdan görünüşü', 'Aynı disk, 60 derece yukarıdan. İç halkalar dıştakileri sürekli geride bırakır.', { live: 'cx=0.5 cy=0.5 r=0.13 incl=60 roll=0 dist=30 warm=1' })}
${ask('Yığılma diskindeki göreli ışınlamayı (Doppler etkisi) günlük hayattan bir benzetmeyle açıkla.', 'Diskin bir yanı neden daha parlak?')}
${card(['<b>Kuasar:</b> hızla beslenen süper kütleli bir kara delik', '<b>Verim:</b> hidrojen füzyonunun 8 – 60 katı', '<b>Isı kaynağı:</b> dönüş enerjisi, çalkantı ve sürtünme', '<b>M87 fışkırması:</b> yaklaşık 5000 ışık yılı'])}` },
    { title: 'Işığın bükülmesi', lead: 'Kütleçekimi bir mercek gibi çalışır', body: `
<h2>Eğri uzayda dümdüz gitmek</h2>
<p>Genel göreliliğe göre kütle uzay-zamanı eğer, ışık da bu eğri geometride olabilecek en düz yolu izler. Uzaktan bakınca bu yol bükülmüş görünür. 29 Mayıs 1919’daki Güneş tutulmasında Arthur Eddington ve arkadaşları, Güneş’in yanından geçen yıldız ışığının Einstein’ın öngördüğü kadar, yani kenarda 1,75 yay saniyesi, saptığını bildirdi [10].</p>
${fig('funnel', 'Kara deliğin çevresindeki uzayın eğriliği', 'Flamm paraboloidi: dönmeyen bir kara deliğin dışındaki uzayın gerçek eğriliği. Turuncu halka olay ufkudur. Derinlik uzayda bir yön değildir; yalnızca eğriliği gösterir.')}
<p>Kara deliğin yakınında sapma çok daha büyüktür.</p>
${svg('rays', 'Kara deliğin yanından geçen ışık ışınları', 'Bir kara deliğin yanından geçen ışınlar. Yollar Schwarzschild geometrisinde adım adım hesaplandı.')}
<h2>Einstein halkaları</h2>
<p>Uzaktaki bir galaksi, bir kütle ve biz aynı doğrultuya gelirsek galaksinin ışığı kütlenin çevresinden dolanarak bize ulaşır ve bir halka görürüz. Astronomlar bu <b>kütleçekimsel merceklenmeyi</b> başka türlü göremeyecekleri kadar uzak galaksileri incelemek için kullanır.</p>
${fig('lens', 'Bir kara deliğin arkasından geçen galaksi', 'Bir galaksi kara deliğin arkasından geçiyor. Her ışığın yolu ayrı ayrı hesaplandı; tam hizada bir Einstein halkası oluşur.', { move: 1 })}
<h2>Bir gölgenin fotoğrafı</h2>
<p>Olay Ufku Teleskobu, dünyanın dört bir yanındaki radyo teleskoplarını birlikte çalıştırır. Nisan 2017’de sekiz teleskop M87 galaksisinin merkezine baktı. İki yıl süren çözümlemenin sonunda 42 ± 3 mikroyay saniyesi çapında parlak bir halka ve ortasında bir karanlık ortaya çıktı. Bundan hesaplanan kütle 6,5 ± 0,7 milyar Güneş kütlesidir [9]. O açı, Ay’a bırakılmış sekiz santimetrelik bir portakalın Dünya’dan görünen boyu kadardır.</p>
<p>Mayıs 2022’de aynı ekip kendi galaksimizin merkezindeki Sagittarius A*’yı gösterdi: 51,8 ± 2,3 mikroyay saniyelik bir halka [11]. İki kara deliğin kütleleri arasında bin kattan fazla fark var, ama görüntüleri genel göreliliğin beklediği gibi birbirine benziyor.</p>
${svg('size', 'M87* ve Sgr A* olay ufuklarının Güneş Sistemi ile karşılaştırması', 'İki dev, Güneş Sistemi’nin yanında. Her bölme kendi içinde ölçeklidir.')}
${ask('Olay Ufku Teleskobu nasıl çalışıyor? Dünya büyüklüğünde bir teleskop ne demek?', 'Dünya boyunda teleskop nasıl yapılır?')}
${card(['<b>1919:</b> yıldız ışığının sapması ölçüldü', '<b>M87* halkası:</b> 42 ± 3 mikroyay saniyesi', '<b>Sgr A* halkası:</b> 51,8 ± 2,3 mikroyay saniyesi', '<b>Gölgenin çapı:</b> yaklaşık 5,2 rₛ; ufkun kendisinden büyüktür'])}` },
    { title: 'Zamanın yavaşladığı yer', lead: 'Aynı saat, iki farklı zaman', body: `
<h2>Kütle, saatleri yavaşlatır</h2>
<p>Güçlü bir çekim alanındaki saat, uzaktaki bir saate göre yavaş işler. Bozulduğu için değil: orada zaman gerçekten daha yavaş akar. Bir kara deliğin yakınında asılı duran bir saatin hızı şöyle bulunur:</p>
<p class="f">hız = √(1 − r<sub>s</sub> / r)</p>
${fig('clocks', 'Kara deliğin yakınındaki ve uzağındaki iki saat', 'Turuncu saat 1,125 rₛ uzaklıkta asılı, mavi saat çok uzakta. Mavi saat üç tur atarken turuncu saat bir tur atar.', { move: 1 })}
${table(['Uzaklık', 'Saatin hızı', 'Orada 1 saat, uzakta…'], [['10 rₛ', '0,95', '1 saat 3 dakika'], ['3 rₛ', '0,82', '1 saat 13 dakika'], ['2 rₛ', '0,71', '1 saat 25 dakika'], ['1,125 rₛ', '0,33', '3 saat'], ['1,01 rₛ', '0,10', 'yaklaşık 10 saat']])}
<p>Bu değerler asılı duran bir saat içindir. Yörüngede dönen bir saat, hızı nedeniyle daha da yavaş işler.</p>
${svg('time', 'Uzaklığa göre saatin hızı', 'Ufka yaklaştıkça saatin hızı sıfıra iner.')}
<h2>Bu, telefonunda da oluyor</h2>
<p>GPS uydularındaki saatler, Dünya’nın çekimi orada daha zayıf olduğu için günde yaklaşık 45 mikrosaniye ileri gider; uyduların hızı ise onları yaklaşık 7 mikrosaniye geri bırakır. Net fark günde yaklaşık 38 mikrosaniyedir [12]. Düzeltilmeseydi konum hatası her gün kilometrelerce büyürdü.</p>
<p>Etki laboratuvarda da ölçüldü. Robert Pound ve Glen Rebka 1960’ta, bir kulenin tepesi ile dibi arasındaki 22,5 metrede bile ışığın frekansının değiştiğini gösterdi [13].</p>
<h2>Kim haklı?</h2>
<p>İki gözlemci de. Yakındaki kişi kendi saatinde hiçbir tuhaflık görmez; uzaktakini hızlı görür. Uzaktaki ise yakındakini yavaş görür. Buluştuklarında yakında kalan gerçekten daha az yaşlanmıştır.</p>
${ask('Bir astronot 2 rₛ uzaklıkta bir yıl asılı kalırsa Dünya’da kaç yıl geçer? Formülle hesapla ve adımları göster.', 'Bir yıl orada, kaç yıl burada?')}
${card(['<b>1,125 rₛ’de:</b> saat üçte bir hızla işler', '<b>GPS düzeltmesi:</b> günde yaklaşık 38 mikrosaniye', '<b>İlk laboratuvar ölçümü:</b> Pound ve Rebka, 1960', '<b>Ufukta:</b> uzaktan bakan için saat durur'])}` },
    { title: 'Uzay-zamanın titreşimi', lead: 'Kara delikleri dinlemek', body: `
<h2>Bir dalga geçti</h2>
<p>14 Eylül 2015’te ABD’deki iki LIGO dedektörü, saniyenin beşte biri kadar süren bir titreşim kaydetti. Yaklaşık 1,3 milyar ışık yılı uzakta 36 ve 29 Güneş kütleli iki kara delik birleşmişti. Geriye 62 Güneş kütleli tek bir kara delik kaldı. Aradaki yaklaşık üç Güneş kütlesi <b>kütleçekim dalgası</b> olarak yayıldı [14].</p>
${fig('wave', 'Birbirinin çevresinde dönen iki kara delik ve yaydıkları dalgalar', 'Birbirinin çevresinde dönen iki kara delik. Dalgalar iki kollu bir sarmal olarak yayılır. Yükseklikler görülebilsin diye çok abartıldı.', { move: 1 })}
<p>Dalga Dünya’ya ulaştığında uzunlukları yaklaşık 10<sup>21</sup>’de bir oranında değiştirdi. LIGO’nun dört kilometrelik kollarında bu, bir protonun çapının dört yüzde biri kadardır.</p>
<h2>Yaklaşma, birleşme, durulma</h2>
${svg('wave', 'Bir birleşmenin kütleçekim dalgası sinyali', 'Bir birleşme sinyalinin biçimi. Yaklaşma bölümü iki kütlenin hareketinden, durulma sönen bir titreşimden hesaplanan basitleştirilmiş bir modeldir.')}
<p>Kara delikler yaklaştıkça daha hızlı döner; sinyalin hem frekansı hem şiddeti artar. Birleşmeden sonra yeni kara delik, vurulmuş bir çan gibi kısa süre titreşip durulur. Bu titreşim yalnızca kütleye ve dönüşe bağlıdır.</p>
<h2>Hawking haklıydı</h2>
<p>Stephen Hawking 1971’de kara deliklerin toplam ufuk alanının azalamayacağını öne sürdü. 14 Ocak 2025’te kaydedilen <b>GW250114</b>, o güne kadarki en net sinyaldi. 33,6 ve 32,2 Güneş kütleli iki kara deliğin birleşmesinde son alanın başlangıçtaki toplamdan büyük olduğu yüksek güvenle gösterildi [15].</p>
<p>LIGO, Virgo ve KAGRA’nın Ocak 2024’e kadarki gözlemleri kapsayan kataloğunda 218 aday olay var [16]. İlk sinyalden bu yana kara delik birleşmeleri tek tek haber olmaktan çıkıp bir nüfus sayımına dönüştü.</p>
${ask('LIGO bir protondan küçük değişimi nasıl ölçebiliyor? İnterferometreyi basitçe anlat.', 'LIGO bu kadar küçük bir şeyi nasıl ölçüyor?')}
${card(['<b>İlk sinyal:</b> GW150914, 14 Eylül 2015', '<b>Enerjiye dönen kütle:</b> yaklaşık 3 Güneş kütlesi', '<b>Dalgaların hızı:</b> ışık hızı', '<b>Katalogdaki aday sayısı:</b> 218 (GWTC-4.0)'])}` },
    { title: 'Bilmediklerimiz', lead: 'Tekillik, Hawking ışınımı ve kayıp bilgi', body: `
<h2>Denklemlerin sustuğu yer</h2>
<p>Genel görelilik, kara deliğin merkezinde yoğunluğun ve eğriliğin sonsuza gittiği bir <b>tekillik</b> öngörür. Fizikçilerin çoğu bunu gerçek bir nesne olarak değil, kuramın kendi sınırına dayandığının işareti olarak görür. Orada kuantum etkileri önemli olmalıdır, ama kütleçekimi ile kuantum mekaniğini birleştiren, deneyle doğrulanmış bir kuramımız henüz yok.</p>
<h2>Kara delikler tam kara değil</h2>
<p>Hawking 1974’te, kuantum etkileri hesaba katılınca kara deliklerin çok zayıf bir ısı ışınımı yayması gerektiğini gösterdi [17]. Kütle küçüldükçe sıcaklık artar:</p>
<p class="f">T ≈ 6 × 10<sup>−8</sup> K × (Güneş kütlesi / M)</p>
<p>Güneş kütleli bir kara delik için bu, evreni dolduran 2,7 kelvinlik fon ışınımından on milyonlarca kat soğuktur. Böyle bir kara delik bugün kaybettiğinden çok daha fazlasını soğurur. Uzayda tek başına kalsa buharlaşması yaklaşık 10<sup>67</sup> yıl sürerdi. Hawking ışınımı hiçbir kara delikte doğrudan gözlenmedi.</p>
<h2>Bilgi nereye gidiyor?</h2>
<p>Kuantum mekaniğine göre bilgi yok olmaz. Kara delik tamamen buharlaşırsa içine düşenlerin bilgisi ne olur? Bu <b>bilgi paradoksu</b> elli yıldır tartışılıyor. Son yıllardaki hesaplar bilginin ışınımla geri çıktığına işaret ediyor; bunun nasıl gerçekleştiği konusunda uzlaşma yok.</p>
<h2>Açık sorular</h2>
<ul><li>İlk süper kütleli kara delikler nasıl bu kadar çabuk büyüdü?</li><li>Orta kütleli kara delikler nerede?</li><li>Merkezde tekillik yerine ne var?</li><li>Fışkırmaları tam olarak ne çalıştırıyor?</li><li>Büyük Patlama’dan kalma, çok küçük kara delikler var mı?</li></ul>
<p>Bu listenin kısa olmaması iyi haber. Bir bilimin canlı olduğu, yanıtlarından çok sorularından anlaşılır.</p>
${ask('Kara delik bilgi paradoksunu lise düzeyinde anlat. Hangi noktalar kanıtlanmış, hangileri tartışmalı?', 'Bilgi paradoksu nedir, neresi kesin?')}
${card(['<b>Gözlendi:</b> gölge, yıldız yörüngeleri, birleşme dalgaları', '<b>Hesaplandı, gözlenmedi:</b> Hawking ışınımı', '<b>Bilinmiyor:</b> tekilliğin yerinde ne olduğu', '<b>Buharlaşma süresi:</b> Güneş kütlesi için yaklaşık 10<sup>67</sup> yıl'])}` },
    { title: 'Efai ile okumak', lead: 'Sorularını yanında taşıyan bir okuma', body: `
<h2>Efai nedir?</h2>
<p>Efai, Pagae’nin içindeki yapay zekâ yardımcısıdır. Bir kitabı senin yerine okumaz; okurken takıldığın yerde yanında olur. Bir paragrafı sadeleştirir, bir formülü adım adım açar, bir kavramı benzetmeyle anlatır, bölümden soru çıkarır.</p>
<h2>Arka planda ne olur?</h2>
${svg('efai', 'Bir sorunun Pagae’den Efai’ye yolculuğu', 'Bir sorunun yolu. Kitabın tamamı gönderilmez.')}
<p>Bir şey sorduğunda Pagae sorunla ilgili bölümü telefonda bulur ve yalnızca onu gönderir. Yanıt gelirken okumaya devam edebilirsin. Yanıtlar dayandığı sayfanın numarasını gösterir; numaraya dokununca o sayfaya gidersin.</p>
<h2>Efai yanılabilir</h2>
<p>Yapay zekâ modelleri inandırıcı ama yanlış cümleler kurabilir. Önemli bir bilgi için şunları yap:</p>
<ul><li>Gösterdiği sayfayı aç ve kendi gözünle oku.</li><li>Sayı ve tarihleri kaynağından doğrula. Bu kitabın kaynakları bir sonraki sayfada.</li><li>Emin değilsen “Bunu nereden biliyorsun?” diye sor.</li></ul>
<h2>İyi soru, iyi yanıt</h2>
${table(['Bunun yerine', 'Bunu dene'], [['Kara delik nedir?', 'Olay ufkunu 12 yaşındaki birine anlat'], ['Bu formül ne?', 'Bu formülde M iki katına çıkarsa ne olur?'], ['Özetle', 'Bu bölümü üç maddede özetle, bir soru sor']])}
${fig('o9wide', 'Efai’nin kara deliği', 'Efai sekmesindeki kara delik. Aynı hesap, soğuk renklerle; ışığın yolları gerçek, renkler sanatsaldır.', { live: 'cx=0.5 cy=0.5 r=0.16 incl=9 roll=-9 dist=30 warm=0' })}
${ask('Bu kitaptan bana beş soruluk kısa bir sınav hazırla. Yanıtları sonda ver.', 'Beni bu kitaptan sınav yap')}
${card(['<b>Gönderilen:</b> sorun ve ilgili bölüm; kitabın tamamı değil', '<b>İzin:</b> ilk kullanımda sorulur', '<b>Yanıtlar:</b> sayfa numarasıyla gelir, denetlenebilir', '<b>Bu kitap:</b> internet olmadan da okunur'])}` },
  ],
  quizName: 'Kendini sına', quiz: [["Olay ufku bir yüzey midir?", "Güneş bir kara deliğe dönüşse Dünya içine düşer miydi?", "Samanyolu’nun merkezindeki kara deliğin kütlesi nasıl ölçüldü?"], ["Yıldızın çekirdeği neden demirde durur?", "Chandrasekhar sınırı aşılınca ne olur?", "Sessiz bir kara delik nasıl bulunabilir?"], ["Kütle iki katına çıkarsa ufuk kaç katına çıkar?", "Düşen lamba uzaktan nasıl görünür, lambayla düşen ne görür?", "Hangi kara deliğin ufkunu hissetmeden geçebilirsin?"], ["Işık yaymayan bir cismin çevresi neden parlar?", "Diskin arkası neden deliğin üstünde görünür?", "Yığılma, füzyondan kaç kat verimli olabilir?"], ["Einstein halkası ne zaman oluşur?", "Gölge neden ufuktan büyük görünür?", "M87* ile Sgr A* görüntüleri neden benziyor?"], ["2 rₛ uzaklıkta bir gün, uzakta kaç saat eder?", "GPS saatleri neden düzeltilir?", "Yakındaki kişi kendi saatinde bir tuhaflık görür mü?"], ["Birleşmede kaybolan üç Güneş kütlesi nereye gitti?", "Sinyal neden sonunda hızlanır?", "GW250114 hangi öngörüyü sınadı?"], ["Tekillik neden bir uyarı işareti sayılır?", "Hangi kara delik daha sıcaktır: büyük mü, küçük mü?", "Hawking ışınımı gözlendi mi?"], ["Pagae, Efai’ye kitabın ne kadarını gönderir?", "Efai’nin yanıtını nasıl denetlersin?", "İyi bir soru neyi belirtir?"]],
  glossaryTitle: 'Sözlük', glossary: [['Chandrasekhar sınırı', 'Bir beyaz cücenin ya da yıldız çekirdeğinin elektron basıncıyla taşıyabileceği en büyük kütle; yaklaşık 1,4 Güneş kütlesi.'], ['Foton küresi', 'Işığın çember biçiminde dolanabildiği, kararsız uzaklık.'], ['Işık yılı', 'Işığın bir yılda aldığı yol; yaklaşık 9,46 trilyon kilometre.'], ['Kütleçekim dalgası', 'Hızlanan kütlelerin uzay-zamanda yaydığı, ışık hızıyla giden titreşim.'], ['Mikroyay saniyesi', 'Bir derecenin 3,6 milyarda biri.'], ['Nötron yıldızı', 'Neredeyse tümüyle nötronlardan oluşan, şehir büyüklüğünde çökmüş yıldız.'], ['Olay ufku', 'Ötesinden hiçbir sinyalin dışarı ulaşamadığı sınır.'], ['Schwarzschild yarıçapı (rₛ)', 'Dönmeyen bir kara deliğin ufkunun yarıçapı.'], ['Tekillik', 'Genel göreliliğe göre eğriliğin sonsuza gittiği yer.'], ['Yığılma diski', 'Kara deliğe doğru sarmal çizerek düşen maddenin oluşturduğu disk.']],
  sourcesTitle: 'Kaynaklar', notesTitle: 'Görseller hakkında',
  notes: `<p>Bu kitaptaki bütün resimler Pagae için üretildi; hazır fotoğraf kullanılmadı. Kara delik görüntülerinde, merceklenme animasyonunda ve ışın çiziminde ışığın yolu Schwarzschild geometrisinde hesaplandı. Plazmanın renkleri ve parlaklığı sanatsaldır. Çöküş animasyonu ile dalga yüzeyi canlandırmadır. Yıldız kesiti ve Flamm paraboloidi Blender ile hazırlandı.</p><p>Metin Aralık 2026’da gözden geçirildi. Kara delik araştırmaları hızlı ilerliyor; yeni ölçümler buradaki sayıları değiştirebilir.</p>`,
});
