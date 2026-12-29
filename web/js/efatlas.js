/* Pagae 5.0 - Cosmic Collection: what is known about the ten black holes, and what is only made up for the picture. No drawing and no sound here.
 * How they look is in efcosmos.js, how they sound in efsound.js, what the guide says in assets/efai/guide-<language>.json.
 *
 * Every number has a source (src) and the day it was looked up (CHECKED); docs/COSMIC_SOURCES.md has the longer list. mass: { v: value or [from, to], e: [plus, minus], u: unit }.
 * What the sources do not agree on is said in "open". A number that is not safe to say is left out instead of being rounded into a fact. */
(() => {
  'use strict';
  const L = (window.Lumen = window.Lumen || {}), T = (en, tr) => (L.i18n ? L.i18n.t(en, tr) : en), CHECKED = '2026-12-29';
  const KIND = () => ({ big: T('Supermassive black hole', 'Süper kütleli kara delik'), pair: T('Stellar black hole with a companion star', 'Eş yıldızı olan yıldız kütleli kara delik'), quasar: T('Supermassive black hole, quasar', 'Süper kütleli kara delik, kuasar'), micro: T('Stellar black hole, microquasar', 'Yıldız kütleli kara delik, mikrokuasar'), radio: T('Supermassive black hole, radio galaxy', 'Süper kütleli kara delik, radyo galaksisi'), calm: T('Dormant stellar black hole', 'Uykuda yıldız kütleli kara delik'), two: T('Candidate for two black holes', 'İkili kara delik adayı') });
  /** say: how the name is spoken; the accent is [colour, second colour, text on it] for a dark and for a light surface */
  const D = {
    m87: { name: 'M87*', kind: 'big', mass: { v: 6.5, e: [0.7, 0.7], u: 1e9 }, ly: 55e6, swatch: ['#100503', '#ff4500', '#ff7900', '#ffb347', '#ffe5a0'], accent: { dark: ['#ffb347', '#ff7900', '#1d0c02'], light: ['#a34400', '#7c3300', '#ffffff'] },
      sub: () => T('The Golden Horizon', 'Altın Ufuk'),
      about: () => T('It sits in the middle of the giant galaxy Messier 87. In 2019 its shadow became the first picture of a black hole.', 'Dev galaksi Messier 87’nin merkezinde durur. 2019’da gölgesi, bir kara deliğin ilk görüntüsü oldu.'),
      look: () => T('A thick, heavy ring of golden plasma that is brighter on one side', 'Bir yanı daha parlak, kalın ve ağır bir altın plazma halkası'),
      open: () => T('Its jet points almost at us, about 17 degrees off. The real picture was made with radio waves, so its orange is a chosen colour too.', 'Fışkırması neredeyse bize dönüktür, arada yaklaşık 17 derece vardır. Gerçek görüntü radyo dalgalarıyla çekildi, oradaki turuncu da seçilmiş bir renktir.'),
      src: [['Event Horizon Telescope, 2019', 'https://iopscience.iop.org/article/10.3847/2041-8213/ab0ec7'], ['EHT, 2019: mass', 'https://iopscience.iop.org/article/10.3847/2041-8213/ab1141'], ['NASA', 'https://science.nasa.gov/resource/first-image-of-a-black-hole/'], ['Mertens et al., 2016: angle of the jet', 'https://arxiv.org/abs/1608.05063']] },
    cygnus: { name: 'Cygnus X-1', kind: 'pair', mass: { v: 21.2, e: [2.2, 2.2], u: 1 }, ly: 7200, swatch: ['#071a52', '#005bff', '#00bfff', '#8fefff', '#eafbff'], accent: { dark: ['#7cc8ff', '#2f8bff', '#03132b'], light: ['#0a55c4', '#083f94', '#ffffff'] },
      sub: () => T('The Blue Singularity', 'Mavi Tekillik'),
      about: () => T('It draws gas from a massive blue star next to it. The gas grows so hot on its way in that it shines in X-rays.', 'Hemen yanındaki büyük mavi yıldızdan gaz çeker. Gaz içeri akarken öyle ısınır ki X ışınlarıyla parlar.'),
      look: () => T('A disk as thin as glass, a blue star and the stream of gas between them', 'Cam gibi ince bir disk, mavi bir yıldız ve aralarında akan gaz'),
      open: () => T('A study from 2025 finds a lower mass of about 17.5 Suns. The star stands much closer here than it really does.', '2025 tarihli bir çalışma daha düşük bir kütle buluyor: yaklaşık 17,5 Güneş. Yıldız burada gerçekte olduğundan çok daha yakında duruyor.'),
      src: [['Miller-Jones et al., 2021', 'https://arxiv.org/abs/2102.09091'], ['Ramachandran et al., 2025', 'https://arxiv.org/abs/2504.05885']] },
    sgra: { name: 'Sagittarius A*', kind: 'big', mass: { v: 4.3, u: 1e6 }, ly: 27000, swatch: ['#1a0838', '#5a1fa8', '#b04bd8', '#ff9a3c', '#ffe2b0'], accent: { dark: ['#d9a2ff', '#a45cf0', '#1a0533'], light: ['#7327b5', '#571b8c', '#ffffff'] },
      sub: () => T('Heart of the Milky Way', 'Samanyolu’nun Kalbi'),
      about: () => T('The black hole in the middle of our own galaxy. Stars that circle it gave it away, and in 2022 it was seen in a picture.', 'Kendi galaksimizin merkezindeki kara delik. Çevresinde dönen yıldızlar onu ele verdi, 2022’de de görüntüsü yayımlandı.'),
      look: () => T('A small, dense ring with bright spots that run around it, in front of a sky full of stars', 'Yıldız dolu bir göğün önünde, çevresinde parlak noktaların koştuğu küçük ve yoğun bir halka'),
      open: () => T('The angle from which we see it is not settled. Most models that fit look at it from well above the disk.', 'Onu hangi açıdan gördüğümüz kesin değil. Gözlemlere uyan modellerin çoğu diske yukarıdan bakar.'),
      src: [['ESO, 2022', 'https://www.eso.org/public/news/eso2208/'], ['MPE, 2023: flares', 'https://www.mpe.mpg.de/7968905/news20231025'], ['EHT, 2022: shadow', 'https://arxiv.org/abs/2311.08680']] },
    ton: { name: 'TON 618', kind: 'quasar', mass: { v: [40, 66], u: 1e9 }, swatch: ['#0b0805', '#8a6a3e', '#d9b476', '#f5e2bd', '#fffaf0'], accent: { dark: ['#ecd3a4', '#c39a5c', '#1c1305'], light: ['#7d5a22', '#5f4316', '#ffffff'] },
      sub: () => T('The Cosmic Titan', 'Kozmik Dev'),
      about: () => T('A quasar whose black hole is among the heaviest known. Its light left long before the Earth existed.', 'Bilinen en ağır kara deliklerden birini barındıran bir kuasar. Işığı, Dünya daha yokken yola çıktı.'),
      look: () => T('A huge disk in slow layers that fills the whole view', 'Bütün görüşü kaplayan, ağır ağır dönen katmanlı dev bir disk'),
      open: () => T('The mass is an estimate from the light of moving gas, not a measurement: 66 billion Suns in 2004, about 40 billion in 2019.', 'Kütle bir ölçüm değil, hareketli gazın ışığından çıkarılan bir tahmindir: 2004’te 66 milyar, 2019’da yaklaşık 40 milyar Güneş.'),
      src: [['Shemmer et al., 2004', 'https://arxiv.org/abs/astro-ph/0406559'], ['Ge et al., 2019', 'https://arxiv.org/abs/1903.08830']] },
    grs: { name: 'GRS 1915+105', kind: 'micro', mass: { v: 12.4, e: [2.0, 1.8], u: 1 }, ly: 28000, swatch: ['#3a0610', '#6b0a1c', '#e01b2c', '#ff6a45', '#ffd9c6'], accent: { dark: ['#ff8d78', '#e8404a', '#2a0406'], light: ['#b01622', '#870f19', '#ffffff'] },
      sub: () => T('The Relativistic Engine', 'Rölativistik Motor'),
      about: () => T('Its inner disk empties and fills again, and each time it throws out jets at more than half the speed of light.', 'İç diski boşalıp yeniden dolar, her seferinde ışığın yarısından hızlı fışkırmalar saçar.'),
      look: () => T('A tight, fast spiral and two jets that flare up again and again', 'Sıkı ve hızlı bir sarmal, tekrar tekrar canlanan iki fışkırma'),
      open: () => T('The jets only seem faster than light, because they come towards us. It turns very fast; how fast exactly is still discussed.', 'Fışkırmalar yalnızca ışıktan hızlı görünür, çünkü bize doğru gelirler. Çok hızlı döner; tam hızı hâlâ tartışılıyor.'),
      src: [['Reid et al., 2014', 'https://arxiv.org/abs/1409.2453'], ['Reid & Miller-Jones, 2023: distance', 'https://arxiv.org/abs/2309.15027']] },
    v404: { name: 'V404 Cygni', kind: 'pair', mass: { v: 9, u: 1 }, ly: 7800, swatch: ['#2a0a3c', '#5b1a7a', '#c22fb0', '#f08ad8', '#fff0fb'], accent: { dark: ['#f3a3e6', '#c64fc0', '#2a0628'], light: ['#97237f', '#731a61', '#ffffff'] },
      sub: () => T('The Echo of Darkness', 'Karanlığın Yankısı'),
      about: () => T('In June 2015 it flared up after 26 quiet years. Its X-rays then lit up sheets of dust on their way to us, as rings that grew.', '26 sessiz yılın ardından Haziran 2015’te patladı. X ışınları bize gelirken yol üstündeki toz katmanlarını aydınlattı, büyüyen halkalar gibi.'),
      look: () => T('A soft disk, and in front of it rings of light on distant dust', 'Yumuşak bir disk ve önünde, uzaktaki toz üzerinde ışık halkaları'),
      open: () => T('The rings are not around the hole. They are light on dust clouds between it and us, far away from it.', 'Halkalar kara deliğin çevresinde değildir. Onunla aramızdaki, ondan çok uzak toz bulutlarına düşen ışıktır.'),
      src: [['Heinz et al., 2016', 'https://arxiv.org/abs/1605.01648'], ['Chandra', 'https://chandra.harvard.edu/photo/2021/v404cyg/']] },
    quasar: { name: '3C 273', kind: 'quasar', mass: { v: 260, e: [110, 110], u: 1e6 }, ly: 2.5e9, swatch: ['#023038', '#034650', '#0fa8ad', '#63f0ea', '#f4ffff'], accent: { dark: ['#6fe9e4', '#1fb4b8', '#02201f'], light: ['#00686d', '#004f53', '#ffffff'] },
      sub: () => T('The Quasar Beacon', 'Kuasar Feneri'),
      about: () => T('The first object that was understood to be a quasar, in 1963. Its hole outshines the galaxy around it and sends out a very long jet.', '1963’te kuasar olduğu anlaşılan ilk gökcismi. Kara deliği, içinde durduğu galaksiyi ışığıyla bastırır ve çok uzun bir fışkırma gönderir.'),
      look: () => T('A small, blinding heart and one long beam across the view', 'Küçük ve göz kamaştıran bir çekirdek, görüşü boydan boya geçen tek bir ışın'),
      open: () => T('There are probably two jets; the one that comes towards us looks much brighter. We see it from almost straight above, about 12 degrees off.', 'Büyük olasılıkla iki fışkırma var; bize doğru gelen çok daha parlak görünüyor. Ona neredeyse tam tepeden, yaklaşık 12 derece farkla bakıyoruz.'),
      src: [['NASA, Hubble', 'https://science.nasa.gov/asset/hubble/quasar-3c-273-2/'], ['MPE, GRAVITY, 2018', 'https://www.mpe.mpg.de/6966658/news20181129'], ['Zhang et al., 2019', 'https://arxiv.org/abs/1811.03812']] },
    cena: { name: 'Centaurus A', kind: 'radio', mass: { v: 55, u: 1e6 }, ly: 12e6, swatch: ['#04261c', '#05402f', '#12a06b', '#7fecc0', '#effff6'], accent: { dark: ['#86e8bd', '#2fb57f', '#03210f'], light: ['#0b6b46', '#085236', '#ffffff'] },
      sub: () => T('The Emerald Abyss', 'Zümrüt Uçurum'),
      about: () => T('A nearby galaxy with a dark belt of dust. Jets from its centre blow up clouds of radio light that look wider in the sky than the Moon.', 'Koyu bir toz kuşağı olan yakın bir galaksi. Merkezinden çıkan fışkırmalar, gökyüzünde Ay’dan geniş yer kaplayan radyo bulutları şişirir.'),
      look: () => T('Dark lanes of dust across the disk and two hollow jets with bright edges', 'Diski kesen koyu toz şeritleri ve kenarları parlak, içi boş iki fışkırma'),
      open: () => T('Green is an artistic choice; nobody sees it in this colour. The angle of the jet is disputed, between about 12 and 80 degrees.', 'Yeşil sanatsal bir seçimdir, gerçekte bu renkte görülmez. Fışkırmanın açısı tartışmalı: yaklaşık 12 ile 80 derece arası.'),
      src: [['MPIfR, EHT, 2021', 'https://www.mpifr-bonn.mpg.de/pressreleases/2021/8'], ['CfA', 'https://www.cfa.harvard.edu/news/eht-pinpoints-dark-heart-nearest-radio-galaxy'], ['Müller et al., 2014: angle', 'https://arxiv.org/abs/1407.0162']] },
    gaia: { name: 'Gaia BH1', kind: 'calm', mass: { v: 9.6, u: 1 }, ly: 1560, swatch: ['#000000', '#2a2c30', '#85888e', '#c9ccd2', '#ffffff'], accent: { dark: ['#d5d8de', '#9da2ab', '#0b0c0e'], light: ['#43474f', '#2f3238', '#ffffff'] },
      sub: () => T('The Silent Void', 'Sessiz Boşluk'),
      about: () => T('One of the nearest black holes known. It swallows almost nothing and stays dark; only the swaying path of its star gave it away.', 'Bilinen en yakın kara deliklerden biri. Neredeyse hiçbir şey yutmaz ve karanlık kalır; onu yalnızca yıldızının salınan yolu ele verdi.'),
      look: () => T('No disk at all: only the bent light of the stars behind it', 'Disk yok: yalnızca arkasındaki yıldızların bükülen ışığı'),
      open: () => T('Its Sun-like star needs about 186 days for one orbit and is far outside this view. The mass differs a little from study to study.', 'Güneş benzeri yıldızı bir turu yaklaşık 186 günde tamamlar ve bu görüntünün çok dışındadır. Kütlesi çalışmadan çalışmaya biraz değişir.'),
      src: [['El-Badry et al., 2022', 'https://arxiv.org/abs/2209.06833'], ['ESA, Gaia', 'https://www.cosmos.esa.int/web/gaia/iow_20221104']] },
    oj: { name: 'OJ 287', kind: 'two', swatch: ['#06337a', '#1f7dff', '#6fd6ff', '#ff8a3c', '#ffd08a'], accent: { dark: ['#8ec5ff', '#ff9a4d', '#041226'], light: ['#1557b8', '#a34a0a', '#ffffff'] },
      sub: () => T('The Binary Paradox', 'İkili Paradoks'),
      about: () => T('A distant galaxy core that brightens about every 12 years. One explanation: a second black hole that breaks through the disk of the first.', 'Yaklaşık 12 yılda bir parlayan uzak bir galaksi çekirdeği. Bir açıklamaya göre ikinci bir kara delik, birincinin diskini delip geçiyor.'),
      look: () => T('Two holes, one blue and large, one amber and small, on a tilted path', 'Eğik bir yolda iki kara delik: biri mavi ve büyük, öteki kehribar ve küçük'),
      open: () => T('An artistic simulation after a model, not a confirmed picture. In that model the masses are 18 billion and 150 million Suns; others find only about 100 million, and a flare predicted for 2022 was not seen.', 'Bir modele dayanan sanatsal simülasyondur, doğrulanmış bir görüntü değildir. O modelde kütleler 18 milyar ve 150 milyon Güneş’tir; başka çalışmalar yalnızca yaklaşık 100 milyon bulur, 2022 için öngörülen parlama da görülmedi.'),
      src: [['Valtonen et al., 2023', 'https://ui.adsabs.harvard.edu/abs/2023MNRAS.525.1153V/abstract'], ['Komossa et al., 2023', 'https://arxiv.org/abs/2302.11646'], ['NASA/JPL', 'https://www.jpl.nasa.gov/news/spitzer-telescope-reveals-the-precise-timing-of-a-black-hole-dance/']] },
  };
  /** what is always true, for every scene */
  const RULES = () => [T('No light comes from inside a black hole. The colours belong to the matter around it and are chosen, not measured.', 'Bir kara deliğin içinden ışık çıkmaz. Renkler çevresindeki maddeye aittir; ölçülmemiş, seçilmiştir.'), T('How light bends is calculated from Einstein’s equations for a rotating hole. Disk, jets and stars are drawn after what is known, and their sizes and distances are not to scale.', 'Işığın bükülmesi, dönen bir kara delik için Einstein’ın denklemlerinden hesaplanır. Disk, fışkırmalar ve yıldızlar bilinenlere göre çizilmiştir; boyutları ve uzaklıkları ölçekli değildir.'), T('The sound is made up. Ordinary sound does not travel through empty space.', 'Ses kurgudur. Sıradan ses boş uzayda yayılmaz.')];
  const num = (v, d) => { try { return new Intl.NumberFormat(L.i18n ? L.i18n.code() : 'en', { maximumFractionDigits: d === undefined ? (v < 100 ? 1 : 0) : d }).format(v); } catch (e) { return String(v); } };
  const unit = (u) => (u === 1e9 ? ' ' + T('billion', 'milyar') : u === 1e6 ? ' ' + T('million', 'milyon') : ''), suns = () => T('suns', 'Güneş');
  /** "6.5 ± 0.7 billion suns"; '' where no number is safe to say */
  function mass(id) { const m = D[id] && D[id].mass; if (!m) return ''; const v = Array.isArray(m.v) ? num(m.v[0]) + '–' + num(m.v[1]) : (m.e ? '' : '≈ ') + num(m.v), e = !m.e ? '' : m.e[0] === m.e[1] ? ' ± ' + num(m.e[0]) : ' (+' + num(m.e[0]) + ' / −' + num(m.e[1]) + ')'; return v + e + unit(m.u) + ' ' + suns(); }
  function far(id) { const l = D[id] && D[id].ly; if (!l) return ''; const [v, u] = l >= 1e9 ? [l / 1e9, 1e9] : l >= 1e6 ? [l / 1e6, 1e6] : [l, 1]; return '≈ ' + num(v) + unit(u) + ' ' + T('light-years', 'ışık yılı'); }
  /** one number for the model of SPACE (efspaceui.js), in suns */
  const suns1 = (id) => { const m = D[id] && D[id].mass; return m ? (Array.isArray(m.v) ? Math.sqrt(m.v[0] * m.v[1]) : m.v) * m.u : null; };
  function get(id) { const d = D[id]; if (!d) return null; return { id, name: d.name, sub: d.sub(), kind: KIND()[d.kind], mass: mass(id), far: far(id), about: d.about(), look: d.look(), open: d.open(), swatch: d.swatch, src: d.src, checked: CHECKED }; }
  L.EfaiAtlas = { D, IDS: Object.keys(D), CHECKED, get, mass, far, suns: suns1, RULES, accent: (id) => (D[id] ? D[id].accent : null) };
})();
