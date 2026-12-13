#!/usr/bin/env python3
"""Pagae's Google Play store listing in the app's 13 languages (1.8.2).
Run it to check Play's limits (title 30, short description 80, full description 4000 characters) and to write
store/listing/<play locale>.txt, one file per language, ready to paste into Play Console > Main store listing."""
import os, sys

L = {}

L['en-US'] = dict(
title="Pagae: PDF & EPUB Book Reader",
short="Read PDF, EPUB and Office files as a real 3D book. Highlight, take notes, study.",
full="""Pagae opens your PDFs, EPUB books, comics and Word, Excel and PowerPoint files as a real open book with 3D page turns, or in a classic scrolling view when you just need the page.

3D BOOK READING
• Grab a corner and turn the page: realistic curl, light and shadow
• Two-page spread when you turn the phone sideways, large on tablets
• Room themes, your own colours and background, optional page-turn sound
• Lite and Auto graphics keep page turns smooth on older phones

PDF, EPUB AND OFFICE
• PDF reader with search, table of contents, bookmarks and reading progress
• EPUB reader: text size, line spacing, margins, font and paper (sepia, night)
• Open and edit Word, Excel and PowerPoint files, then read them as a book
• Comics (CBZ) and photo albums

NOTES AND HIGHLIGHTS
• Highlight text in colour, even in the 3D book
• Pen, pencil, highlighter, eraser and sticky notes
• Shapes, stamps and Cornell notes; undo and redo

STUDY MODE
• Questions, flashcards and exams made from your book
• Spaced repetition and learning progress
• Read aloud

EFAI: AI STUDY HELPER
• Summarise a page, explain a passage, ask questions about your book
• Shows the pages each answer comes from
• Optional: your text is sent only when you ask Efai something

DOCUMENT SCANNER
• Scan with the camera or from the gallery and adjust the corners
• Paper sizes from A4 to receipts
• OCR turns scans into searchable PDFs

13 LANGUAGES
English, Turkish, German, French, Spanish, Portuguese, Italian, Russian, Arabic, Chinese, Japanese, Korean and Hindi.

PRIVACY
• No account or sign-up needed
• Your books stay on your device
• Only the permissions it needs

Designed and written by Ahmet Efe Erzurum.""")

L['tr-TR'] = dict(
title="Pagae: PDF ve EPUB Okuyucu",
short="PDF, EPUB ve Office dosyalarını gerçek bir 3D kitap gibi oku, not al, çalış.",
full="""Pagae; PDF'lerini, EPUB kitaplarını, çizgi romanlarını ve Word, Excel, PowerPoint dosyalarını 3D sayfa çevirmeli gerçek, açık bir kitap gibi açar. Yalnızca sayfaya bakmak istediğinde klasik kaydırmalı görünüm de hazır.

3D KİTAP OKUMA
• Köşeden tut ve sayfayı çevir: gerçekçi kıvrım, ışık ve gölge
• Telefonu yan çevirince çift sayfa, tablette büyük görünüm
• Oda temaları, kendi renklerin ve arka planın, isteğe bağlı sayfa sesi
• Lite ve Otomatik grafik eski telefonlarda bile akıcı çevirme sağlar

PDF, EPUB VE OFFICE
• Arama, içindekiler, yer imleri ve okuma ilerlemesiyle PDF okuyucu
• EPUB okuyucu: yazı boyutu, satır aralığı, kenar boşluğu, yazı tipi ve kâğıt (sepya, gece)
• Word, Excel ve PowerPoint dosyalarını aç, düzenle, sonra kitap gibi oku
• Çizgi roman (CBZ) ve fotoğraf albümü

NOT VE VURGULAR
• 3D kitapta bile metni renkli vurgula
• Kalem, kurşun kalem, fosforlu kalem, silgi ve yapışkan not
• Şekiller, damgalar ve Cornell not düzeni; geri al ve yinele

ÇALIŞMA MODU
• Kitabından soru, bilgi kartı ve sınav üretir
• Aralıklı tekrar ve öğrenme ilerlemesi
• Sesli okuma

EFAİ: YAPAY ZEKÂ ÇALIŞMA YARDIMCISI
• Sayfayı özetle, bir bölümü açıkla, kitabına soru sor
• Her cevabın hangi sayfalardan geldiğini gösterir
• İsteğe bağlı: metin yalnızca Efai'ye bir şey sorduğunda gönderilir

BELGE TARAYICI
• Kamerayla ya da galeriden tara, köşeleri ayarla
• A4'ten fişe kadar kâğıt boyutları
• OCR ile taranan belge aranabilir PDF olur

13 DİL
Türkçe, İngilizce, Almanca, Fransızca, İspanyolca, Portekizce, İtalyanca, Rusça, Arapça, Çince, Japonca, Korece ve Hintçe.

GİZLİLİK
• Hesap ya da üyelik gerekmez
• Kitapların cihazında kalır
• Yalnızca gereken izinler

Ahmet Efe Erzurum tarafından tasarlandı ve yazıldı.""")

L['de-DE'] = dict(
title="Pagae: PDF & EPUB Reader",
short="PDF, EPUB und Office-Dateien wie ein echtes 3D-Buch lesen, markieren, lernen.",
full="""Pagae öffnet deine PDFs, EPUB-Bücher, Comics sowie Word-, Excel- und PowerPoint-Dateien als echtes, aufgeschlagenes Buch mit 3D-Umblättern. Wenn du nur die Seite brauchst, gibt es die klassische Scrollansicht.

3D-BUCH LESEN
• Ecke greifen und umblättern: realistische Wölbung, Licht und Schatten
• Doppelseite im Querformat, groß auf Tablets
• Raumthemen, eigene Farben und Hintergründe, optionaler Blättersound
• Lite- und Auto-Grafik halten das Blättern auch auf älteren Handys flüssig

PDF, EPUB UND OFFICE
• PDF-Reader mit Suche, Inhaltsverzeichnis, Lesezeichen und Lesefortschritt
• EPUB-Reader: Schriftgröße, Zeilenabstand, Ränder, Schrift und Papier (Sepia, Nacht)
• Word-, Excel- und PowerPoint-Dateien öffnen, bearbeiten und als Buch lesen
• Comics (CBZ) und Fotoalben

NOTIZEN UND MARKIERUNGEN
• Text farbig markieren, sogar im 3D-Buch
• Stift, Bleistift, Textmarker, Radierer und Haftnotizen
• Formen, Stempel und Cornell-Notizen; Rückgängig und Wiederholen

LERNMODUS
• Fragen, Karteikarten und Prüfungen aus deinem Buch
• Wiederholung in Abständen und Lernfortschritt
• Vorlesen

EFAI: KI-LERNHILFE
• Seite zusammenfassen, Abschnitt erklären, Fragen zum Buch stellen
• Zeigt, aus welchen Seiten jede Antwort stammt
• Optional: Text wird nur gesendet, wenn du Efai etwas fragst

DOKUMENTSCANNER
• Mit der Kamera oder aus der Galerie scannen und Ecken anpassen
• Papierformate von A4 bis Kassenbon
• OCR macht Scans zu durchsuchbaren PDFs

13 SPRACHEN
Deutsch, Englisch, Türkisch, Französisch, Spanisch, Portugiesisch, Italienisch, Russisch, Arabisch, Chinesisch, Japanisch, Koreanisch und Hindi.

DATENSCHUTZ
• Kein Konto und keine Anmeldung nötig
• Deine Bücher bleiben auf deinem Gerät
• Nur die nötigen Berechtigungen

Entworfen und geschrieben von Ahmet Efe Erzurum.""")

L['fr-FR'] = dict(
title="Pagae : lecteur PDF et EPUB",
short="Lisez PDF, EPUB et fichiers Office comme un vrai livre 3D. Surlignez, révisez.",
full="""Pagae ouvre vos PDF, livres EPUB, BD et fichiers Word, Excel et PowerPoint comme un vrai livre ouvert, avec des pages qui se tournent en 3D. Une vue classique à défilement est aussi là quand vous voulez seulement la page.

LECTURE EN LIVRE 3D
• Saisissez un coin et tournez la page : courbure, lumière et ombres réalistes
• Double page à l'horizontale, grand affichage sur tablette
• Thèmes de pièce, vos couleurs et fonds, son de page en option
• Graphismes Lite et Auto pour des pages fluides même sur un ancien téléphone

PDF, EPUB ET OFFICE
• Lecteur PDF avec recherche, table des matières, signets et progression
• Lecteur EPUB : taille du texte, interligne, marges, police et papier (sépia, nuit)
• Ouvrez et modifiez Word, Excel et PowerPoint, puis lisez-les comme un livre
• BD (CBZ) et albums photo

NOTES ET SURLIGNAGES
• Surlignez le texte en couleur, même dans le livre 3D
• Stylo, crayon, surligneur, gomme et notes adhésives
• Formes, tampons et notes Cornell ; annuler et rétablir

MODE RÉVISION
• Questions, fiches et examens créés à partir de votre livre
• Répétition espacée et suivi des progrès
• Lecture à voix haute

EFAI : ASSISTANT D'ÉTUDE IA
• Résumez une page, expliquez un passage, posez des questions sur votre livre
• Indique les pages d'où vient chaque réponse
• Facultatif : le texte n'est envoyé que lorsque vous interrogez Efai

SCANNER DE DOCUMENTS
• Numérisez avec l'appareil photo ou depuis la galerie et ajustez les coins
• Formats du A4 au ticket de caisse
• L'OCR rend les numérisations consultables en PDF

13 LANGUES
Français, anglais, turc, allemand, espagnol, portugais, italien, russe, arabe, chinois, japonais, coréen et hindi.

CONFIDENTIALITÉ
• Aucun compte ni inscription
• Vos livres restent sur votre appareil
• Uniquement les autorisations nécessaires

Conçu et écrit par Ahmet Efe Erzurum.""")

L['es-ES'] = dict(
title="Pagae: lector de PDF y EPUB",
short="Lee PDF, EPUB y archivos de Office como un libro 3D real. Subraya y estudia.",
full="""Pagae abre tus PDF, libros EPUB, cómics y archivos de Word, Excel y PowerPoint como un libro abierto de verdad, con páginas que pasan en 3D. Si solo necesitas la página, tienes la vista clásica con desplazamiento.

LECTURA EN LIBRO 3D
• Coge una esquina y pasa la página: curvatura, luz y sombras realistas
• Doble página en horizontal y vista grande en tabletas
• Temas de sala, tus colores y fondos, sonido de página opcional
• Gráficos Lite y Auto para pasar páginas con fluidez incluso en móviles antiguos

PDF, EPUB Y OFFICE
• Lector de PDF con búsqueda, índice, marcadores y progreso de lectura
• Lector de EPUB: tamaño de texto, interlineado, márgenes, fuente y papel (sepia, noche)
• Abre y edita Word, Excel y PowerPoint, y luego léelos como un libro
• Cómics (CBZ) y álbumes de fotos

NOTAS Y SUBRAYADOS
• Subraya texto en color, incluso en el libro 3D
• Bolígrafo, lápiz, rotulador, goma y notas adhesivas
• Formas, sellos y notas Cornell; deshacer y rehacer

MODO ESTUDIO
• Preguntas, tarjetas y exámenes creados a partir de tu libro
• Repetición espaciada y progreso de aprendizaje
• Lectura en voz alta

EFAI: AYUDANTE DE ESTUDIO CON IA
• Resume una página, explica un pasaje, pregunta sobre tu libro
• Muestra de qué páginas sale cada respuesta
• Opcional: el texto solo se envía cuando le preguntas algo a Efai

ESCÁNER DE DOCUMENTOS
• Escanea con la cámara o desde la galería y ajusta las esquinas
• Tamaños de papel desde A4 hasta tiques
• El OCR convierte los escaneos en PDF con búsqueda

13 IDIOMAS
Español, inglés, turco, alemán, francés, portugués, italiano, ruso, árabe, chino, japonés, coreano e hindi.

PRIVACIDAD
• Sin cuenta ni registro
• Tus libros se quedan en tu dispositivo
• Solo los permisos necesarios

Diseñado y escrito por Ahmet Efe Erzurum.""")

L['it-IT'] = dict(
title="Pagae: lettore PDF ed EPUB",
short="Leggi PDF, EPUB e file Office come un vero libro 3D. Evidenzia e studia.",
full="""Pagae apre PDF, libri EPUB, fumetti e file Word, Excel e PowerPoint come un vero libro aperto, con pagine che si girano in 3D. Quando ti serve solo la pagina c'è la classica vista a scorrimento.

LETTURA IN LIBRO 3D
• Afferra un angolo e gira la pagina: curvatura, luce e ombre realistiche
• Doppia pagina in orizzontale, vista grande sui tablet
• Temi stanza, colori e sfondi personali, suono della pagina facoltativo
• Grafica Lite e Auto per pagine fluide anche sui telefoni meno recenti

PDF, EPUB E OFFICE
• Lettore PDF con ricerca, indice, segnalibri e avanzamento di lettura
• Lettore EPUB: dimensione del testo, interlinea, margini, carattere e carta (seppia, notte)
• Apri e modifica Word, Excel e PowerPoint, poi leggili come un libro
• Fumetti (CBZ) e album fotografici

NOTE ED EVIDENZIAZIONI
• Evidenzia il testo a colori, anche nel libro 3D
• Penna, matita, evidenziatore, gomma e note adesive
• Forme, timbri e note Cornell; annulla e ripeti

MODALITÀ STUDIO
• Domande, flashcard ed esami creati dal tuo libro
• Ripetizione dilazionata e progressi di apprendimento
• Lettura ad alta voce

EFAI: ASSISTENTE DI STUDIO IA
• Riassumi una pagina, spiega un passo, fai domande sul tuo libro
• Mostra da quali pagine viene ogni risposta
• Facoltativo: il testo viene inviato solo quando chiedi qualcosa a Efai

SCANNER DI DOCUMENTI
• Scansiona con la fotocamera o dalla galleria e regola gli angoli
• Formati carta dall'A4 agli scontrini
• L'OCR trasforma le scansioni in PDF ricercabili

13 LINGUE
Italiano, inglese, turco, tedesco, francese, spagnolo, portoghese, russo, arabo, cinese, giapponese, coreano e hindi.

PRIVACY
• Nessun account né registrazione
• I tuoi libri restano sul tuo dispositivo
• Solo le autorizzazioni necessarie

Progettato e scritto da Ahmet Efe Erzurum.""")

L['pt-BR'] = dict(
title="Pagae: leitor de PDF e EPUB",
short="Leia PDF, EPUB e arquivos do Office como um livro 3D real. Destaque e estude.",
full="""O Pagae abre seus PDFs, livros EPUB, quadrinhos e arquivos do Word, Excel e PowerPoint como um livro aberto de verdade, com páginas virando em 3D. Quando você só precisa da página, a visualização clássica com rolagem está lá.

LEITURA EM LIVRO 3D
• Pegue um canto e vire a página: curvatura, luz e sombras realistas
• Página dupla na horizontal e visualização grande em tablets
• Temas de ambiente, suas cores e fundos, som de página opcional
• Gráficos Lite e Auto mantêm a virada fluida até em celulares antigos

PDF, EPUB E OFFICE
• Leitor de PDF com busca, sumário, marcadores e progresso de leitura
• Leitor de EPUB: tamanho do texto, espaçamento, margens, fonte e papel (sépia, noite)
• Abra e edite Word, Excel e PowerPoint e depois leia como livro
• Quadrinhos (CBZ) e álbuns de fotos

NOTAS E DESTAQUES
• Destaque texto em cores, até no livro 3D
• Caneta, lápis, marca-texto, borracha e notas adesivas
• Formas, carimbos e notas Cornell; desfazer e refazer

MODO ESTUDO
• Perguntas, flashcards e provas criados a partir do seu livro
• Repetição espaçada e progresso de aprendizado
• Leitura em voz alta

EFAI: ASSISTENTE DE ESTUDO COM IA
• Resuma uma página, explique um trecho, faça perguntas sobre o livro
• Mostra de quais páginas vem cada resposta
• Opcional: o texto só é enviado quando você pergunta algo ao Efai

SCANNER DE DOCUMENTOS
• Digitalize com a câmera ou da galeria e ajuste os cantos
• Tamanhos de papel do A4 ao cupom
• O OCR transforma digitalizações em PDFs pesquisáveis

13 IDIOMAS
Português, inglês, turco, alemão, francês, espanhol, italiano, russo, árabe, chinês, japonês, coreano e hindi.

PRIVACIDADE
• Sem conta e sem cadastro
• Seus livros ficam no seu aparelho
• Só as permissões necessárias

Criado e escrito por Ahmet Efe Erzurum.""")

L['ru-RU'] = dict(
title="Pagae: читалка PDF и EPUB",
short="Читайте PDF, EPUB и файлы Office как настоящую 3D-книгу. Выделяйте и учитесь.",
full="""Pagae открывает PDF, книги EPUB, комиксы и файлы Word, Excel и PowerPoint как настоящую раскрытую книгу с 3D-перелистыванием. Если нужна просто страница, есть классический режим с прокруткой.

ЧТЕНИЕ В 3D-КНИГЕ
• Возьмитесь за угол и переверните страницу: реалистичный изгиб, свет и тени
• Разворот в горизонтальном положении, крупный вид на планшетах
• Темы комнаты, свои цвета и фоны, звук страницы по желанию
• Графика Lite и «Авто» сохраняет плавность даже на старых телефонах

PDF, EPUB И OFFICE
• Читалка PDF с поиском, оглавлением, закладками и прогрессом чтения
• Читалка EPUB: размер текста, интервал, поля, шрифт и бумага (сепия, ночь)
• Открывайте и редактируйте Word, Excel и PowerPoint, а потом читайте как книгу
• Комиксы (CBZ) и фотоальбомы

ЗАМЕТКИ И ВЫДЕЛЕНИЯ
• Цветные выделения текста, даже в 3D-книге
• Ручка, карандаш, маркер, ластик и стикеры
• Фигуры, штампы и заметки Корнелла; отмена и повтор

РЕЖИМ УЧЁБЫ
• Вопросы, карточки и тесты по вашей книге
• Интервальное повторение и прогресс обучения
• Чтение вслух

EFAI: ИИ-ПОМОЩНИК ДЛЯ УЧЁБЫ
• Кратко перескажет страницу, объяснит отрывок, ответит на вопросы по книге
• Показывает, с каких страниц взят каждый ответ
• По желанию: текст отправляется, только когда вы спрашиваете Efai

СКАНЕР ДОКУМЕНТОВ
• Сканируйте камерой или из галереи и подправляйте углы
• Форматы от A4 до чеков
• OCR превращает сканы в PDF с поиском

13 ЯЗЫКОВ
Русский, английский, турецкий, немецкий, французский, испанский, португальский, итальянский, арабский, китайский, японский, корейский и хинди.

КОНФИДЕНЦИАЛЬНОСТЬ
• Не нужен аккаунт и регистрация
• Книги остаются на вашем устройстве
• Только нужные разрешения

Создано и написано Ахметом Эфе Эрзурумом.""")

L['ar'] = dict(
title="Pagae: قارئ PDF وEPUB",
short="اقرأ ملفات PDF وEPUB وOffice ككتاب ثلاثي الأبعاد حقيقي، وظلّل وادرس.",
full="""يفتح Pagae ملفات PDF وكتب EPUB والقصص المصورة وملفات Word وExcel وPowerPoint ككتاب مفتوح حقيقي تُقلب صفحاته بتقنية ثلاثية الأبعاد. وعندما تحتاج الصفحة فقط، يتوفر العرض الكلاسيكي بالتمرير.

قراءة الكتاب ثلاثي الأبعاد
• أمسك الزاوية واقلب الصفحة: انحناء وضوء وظلال واقعية
• صفحتان متقابلتان عند تدوير الهاتف، وعرض كبير على الأجهزة اللوحية
• سمات للغرف، وألوانك وخلفياتك، وصوت قلب الصفحة اختياريًا
• رسومات Lite والوضع التلقائي تحافظ على سلاسة التقليب حتى على الهواتف القديمة

PDF وEPUB وOFFICE
• قارئ PDF مع البحث والفهرس والإشارات المرجعية وتقدم القراءة
• قارئ EPUB: حجم النص وتباعد الأسطر والهوامش والخط والورق (بني داكن، ليلي)
• افتح ملفات Word وExcel وPowerPoint وعدّلها ثم اقرأها ككتاب
• القصص المصورة (CBZ) وألبومات الصور

الملاحظات والتظليل
• ظلّل النص بالألوان حتى في الكتاب ثلاثي الأبعاد
• قلم حبر وقلم رصاص وقلم تظليل وممحاة وملاحظات لاصقة
• أشكال وأختام وملاحظات كورنيل؛ تراجع وإعادة

وضع الدراسة
• أسئلة وبطاقات تعليمية واختبارات من كتابك
• تكرار متباعد وتتبع تقدم التعلم
• القراءة بصوت عالٍ

EFAI: مساعد دراسة بالذكاء الاصطناعي
• لخّص صفحة، واشرح فقرة، واسأل عن كتابك
• يعرض الصفحات التي جاء منها كل جواب
• اختياري: لا يُرسل النص إلا عندما تسأل Efai

ماسح المستندات
• امسح بالكاميرا أو من المعرض واضبط الزوايا
• مقاسات ورق من A4 حتى الإيصالات
• يحوّل التعرف الضوئي على الحروف المستندات الممسوحة إلى ملفات PDF قابلة للبحث

13 لغة
العربية والإنجليزية والتركية والألمانية والفرنسية والإسبانية والبرتغالية والإيطالية والروسية والصينية واليابانية والكورية والهندية.

الخصوصية
• بلا حساب وبلا تسجيل
• تبقى كتبك على جهازك
• الأذونات الضرورية فقط

صممه وكتبه أحمد أفه أرضروم.""")

L['hi-IN'] = dict(
title="Pagae: PDF और EPUB रीडर",
short="PDF, EPUB और Office फ़ाइलें असली 3D किताब जैसी पढ़ें, हाइलाइट करें, पढ़ाई करें।",
full="""Pagae आपकी PDF, EPUB किताबें, कॉमिक्स और Word, Excel व PowerPoint फ़ाइलें 3D पन्ने पलटने वाली असली खुली किताब की तरह खोलता है। सिर्फ़ पन्ना देखना हो तो क्लासिक स्क्रॉल व्यू भी है।

3D किताब में पढ़ना
• कोना पकड़ें और पन्ना पलटें: असली जैसा मोड़, रोशनी और छाया
• फ़ोन तिरछा करने पर दो पन्ने, टैबलेट पर बड़ा दृश्य
• कमरे की थीम, अपने रंग और बैकग्राउंड, चाहें तो पन्ना पलटने की आवाज़
• Lite और Auto ग्राफ़िक्स पुराने फ़ोन पर भी पन्ने सहज पलटते हैं

PDF, EPUB और OFFICE
• खोज, विषय-सूची, बुकमार्क और पढ़ने की प्रगति के साथ PDF रीडर
• EPUB रीडर: टेक्स्ट का आकार, पंक्ति अंतर, हाशिये, फ़ॉन्ट और कागज़ (सेपिया, रात)
• Word, Excel और PowerPoint फ़ाइलें खोलें, बदलें और फिर किताब की तरह पढ़ें
• कॉमिक्स (CBZ) और फ़ोटो एल्बम

नोट्स और हाइलाइट
• 3D किताब में भी टेक्स्ट को रंगीन हाइलाइट करें
• पेन, पेंसिल, हाइलाइटर, रबर और स्टिकी नोट
• आकृतियाँ, स्टैम्प और Cornell नोट्स; पूर्ववत और फिर से करें

पढ़ाई मोड
• आपकी किताब से सवाल, फ़्लैशकार्ड और परीक्षा
• अंतराल पर दोहराव और सीखने की प्रगति
• ज़ोर से पढ़कर सुनाना

EFAI: AI पढ़ाई सहायक
• पन्ने का सार, किसी अंश की व्याख्या, किताब के बारे में सवाल
• हर जवाब किन पन्नों से आया, यह दिखाता है
• वैकल्पिक: टेक्स्ट तभी भेजा जाता है जब आप Efai से कुछ पूछते हैं

डॉक्यूमेंट स्कैनर
• कैमरे या गैलरी से स्कैन करें और कोने ठीक करें
• A4 से लेकर रसीद तक कागज़ के आकार
• OCR से स्कैन खोजने योग्य PDF बनते हैं

13 भाषाएँ
हिंदी, अंग्रेज़ी, तुर्की, जर्मन, फ़्रेंच, स्पैनिश, पुर्तगाली, इतालवी, रूसी, अरबी, चीनी, जापानी और कोरियाई।

निजता
• कोई खाता या साइन-अप ज़रूरी नहीं
• आपकी किताबें आपके डिवाइस पर रहती हैं
• सिर्फ़ ज़रूरी अनुमतियाँ

अहमत एफ़े एर्ज़ुरुम द्वारा डिज़ाइन और लिखा गया।""")

L['ja-JP'] = dict(
title="Pagae: PDF・EPUBリーダー",
short="PDF、EPUB、Officeファイルを本物の3D本のように読み、ハイライトして学習。",
full="""Pagaeは、PDF、EPUBの本、コミック、Word・Excel・PowerPointファイルを、3Dでページがめくれる本物の本のように開きます。ページだけを見たいときは、従来のスクロール表示も使えます。

3Dブックで読む
• 角をつかんでページをめくる：リアルな曲がり、光、影
• 横向きで見開き表示、タブレットでは大きく表示
• 部屋のテーマ、好きな色や背景、ページをめくる音（任意）
• LiteとAutoのグラフィックで古いスマホでもなめらか

PDF、EPUB、OFFICE
• 検索、目次、しおり、読書の進み具合に対応したPDFリーダー
• EPUBリーダー：文字サイズ、行間、余白、フォント、用紙（セピア、夜）
• Word・Excel・PowerPointを開いて編集し、本として読める
• コミック（CBZ）とフォトアルバム

メモとハイライト
• 3Dブックの中でも文字をカラーでハイライト
• ペン、鉛筆、蛍光ペン、消しゴム、付箋
• 図形、スタンプ、コーネル式ノート；元に戻す・やり直し

学習モード
• 本から問題、単語カード、テストを作成
• 間隔反復と学習の進み具合
• 読み上げ

EFAI：AI学習アシスタント
• ページの要約、文章の説明、本についての質問
• それぞれの答えがどのページから来たかを表示
• 任意：Efaiに質問したときだけテキストを送信

ドキュメントスキャナー
• カメラまたはギャラリーからスキャンし、角を調整
• A4からレシートまでの用紙サイズ
• OCRでスキャンを検索可能なPDFに

13言語
日本語、英語、トルコ語、ドイツ語、フランス語、スペイン語、ポルトガル語、イタリア語、ロシア語、アラビア語、中国語、韓国語、ヒンディー語。

プライバシー
• アカウント登録不要
• 本は端末の中に保存
• 必要な権限だけ

設計・開発：Ahmet Efe Erzurum""")

L['ko-KR'] = dict(
title="Pagae: PDF·EPUB 리더",
short="PDF, EPUB, Office 파일을 진짜 3D 책처럼 읽고, 하이라이트하고, 공부하세요.",
full="""Pagae는 PDF, EPUB 책, 만화, Word·Excel·PowerPoint 파일을 3D로 페이지가 넘어가는 진짜 펼친 책처럼 엽니다. 페이지만 보고 싶을 때는 기존 스크롤 보기도 있습니다.

3D 책으로 읽기
• 모서리를 잡고 페이지를 넘기세요: 사실적인 휘어짐, 빛과 그림자
• 가로로 돌리면 두 쪽 보기, 태블릿에서는 크게
• 방 테마, 나만의 색과 배경, 페이지 넘기는 소리(선택)
• Lite와 자동 그래픽으로 오래된 휴대폰에서도 부드럽게

PDF, EPUB, OFFICE
• 검색, 목차, 책갈피, 읽기 진행률을 지원하는 PDF 리더
• EPUB 리더: 글자 크기, 줄 간격, 여백, 글꼴, 종이(세피아, 야간)
• Word·Excel·PowerPoint를 열고 편집한 뒤 책처럼 읽기
• 만화(CBZ)와 사진 앨범

메모와 하이라이트
• 3D 책에서도 텍스트를 색으로 하이라이트
• 펜, 연필, 형광펜, 지우개, 메모지
• 도형, 스탬프, 코넬 노트; 실행 취소와 다시 실행

학습 모드
• 책에서 문제, 플래시카드, 시험 만들기
• 간격 반복과 학습 진행률
• 소리 내어 읽기

EFAI: AI 학습 도우미
• 페이지 요약, 구절 설명, 책에 대한 질문
• 각 답이 어느 페이지에서 왔는지 표시
• 선택 사항: Efai에게 물을 때만 텍스트를 보냅니다

문서 스캐너
• 카메라나 갤러리로 스캔하고 모서리 조정
• A4부터 영수증까지 용지 크기
• OCR로 스캔을 검색 가능한 PDF로

13개 언어
한국어, 영어, 터키어, 독일어, 프랑스어, 스페인어, 포르투갈어, 이탈리아어, 러시아어, 아랍어, 중국어, 일본어, 힌디어.

개인정보 보호
• 계정이나 가입 필요 없음
• 책은 기기에 저장
• 꼭 필요한 권한만

설계 및 개발: Ahmet Efe Erzurum""")

L['zh-CN'] = dict(
title="Pagae：PDF 和 EPUB 阅读器",
short="像真正的 3D 书一样阅读 PDF、EPUB 和 Office 文件，划重点，高效学习。",
full="""Pagae 把你的 PDF、EPUB 图书、漫画以及 Word、Excel、PowerPoint 文件变成一本真正打开的书，用 3D 效果翻页。只想看页面时，也可以使用经典的滚动视图。

3D 图书阅读
• 捏住页角翻页：逼真的弯曲、光线和阴影
• 横屏双页显示，平板上大屏呈现
• 房间主题、自定义颜色和背景，可选翻页音效
• 轻量（Lite）和自动图形设置，让旧手机也能流畅翻页

PDF、EPUB 和 OFFICE
• PDF 阅读器：搜索、目录、书签和阅读进度
• EPUB 阅读器：字号、行距、页边距、字体和纸张（棕褐、夜间）
• 打开并编辑 Word、Excel、PowerPoint 文件，再像书一样阅读
• 漫画（CBZ）和相册

笔记与高亮
• 即使在 3D 书中也能彩色高亮文字
• 钢笔、铅笔、荧光笔、橡皮擦和便签
• 图形、印章和康奈尔笔记；撤销和重做

学习模式
• 根据你的书生成问题、抽认卡和测验
• 间隔重复与学习进度
• 朗读

EFAI：AI 学习助手
• 总结页面、解释段落、就书中内容提问
• 显示每个答案来自哪些页面
• 可选：只有在你向 Efai 提问时才会发送文字

文档扫描
• 用相机或从相册扫描，并调整四角
• 从 A4 到小票的纸张尺寸
• OCR 让扫描件变成可搜索的 PDF

13 种语言
中文、英语、土耳其语、德语、法语、西班牙语、葡萄牙语、意大利语、俄语、阿拉伯语、日语、韩语和印地语。

隐私
• 无需账号或注册
• 你的书保存在设备上
• 只申请必要的权限

由 Ahmet Efe Erzurum 设计和开发""")


# "What's new" for 1.8.2 (Play limit 500 characters)
NOTES = {
'en-US': "• EPUB books: read them as a 3D book or in the scrolling view, with text size, spacing, margins, font and paper\n• Lite and Auto graphics: smooth page turns on older phones\n• Smoother opening animation, larger on tablets and sideways\n• Sharper covers in the library\n• Word, Excel and PowerPoint editing improvements",
'tr-TR': "• EPUB kitaplar: 3D kitap ya da kaydırmalı görünümde; yazı boyutu, satır aralığı, kenar boşluğu, yazı tipi ve kâğıt ayarı\n• Lite ve Otomatik grafik: eski telefonlarda da akıcı sayfa çevirme\n• Daha akıcı açılış animasyonu, tablette ve yatayda daha büyük\n• Kitaplıkta daha net kapaklar\n• Word, Excel ve PowerPoint düzenleme iyileştirmeleri",
'de-DE': "• EPUB-Bücher: als 3D-Buch oder in der Scrollansicht, mit Schriftgröße, Abstand, Rändern, Schrift und Papier\n• Lite- und Auto-Grafik: flüssiges Blättern auch auf älteren Handys\n• Flüssigere Startanimation, größer auf Tablets und im Querformat\n• Schärfere Cover in der Bibliothek\n• Verbesserte Bearbeitung von Word, Excel und PowerPoint",
'fr-FR': "• Livres EPUB : en livre 3D ou en défilement, avec taille du texte, interligne, marges, police et papier\n• Graphismes Lite et Auto : pages fluides même sur un ancien téléphone\n• Animation d'ouverture plus fluide, plus grande sur tablette et à l'horizontale\n• Couvertures plus nettes dans la bibliothèque\n• Édition Word, Excel et PowerPoint améliorée",
'es-ES': "• Libros EPUB: como libro 3D o con desplazamiento, con tamaño de texto, interlineado, márgenes, fuente y papel\n• Gráficos Lite y Auto: páginas fluidas también en móviles antiguos\n• Animación de inicio más fluida y más grande en tabletas y en horizontal\n• Portadas más nítidas en la biblioteca\n• Mejoras al editar Word, Excel y PowerPoint",
'it-IT': "• Libri EPUB: come libro 3D o a scorrimento, con dimensione del testo, interlinea, margini, carattere e carta\n• Grafica Lite e Auto: pagine fluide anche sui telefoni meno recenti\n• Animazione di apertura più fluida, più grande su tablet e in orizzontale\n• Copertine più nitide nella libreria\n• Modifica di Word, Excel e PowerPoint migliorata",
'pt-BR': "• Livros EPUB: como livro 3D ou com rolagem, com tamanho do texto, espaçamento, margens, fonte e papel\n• Gráficos Lite e Auto: páginas fluidas até em celulares antigos\n• Animação de abertura mais fluida e maior em tablets e na horizontal\n• Capas mais nítidas na biblioteca\n• Edição de Word, Excel e PowerPoint melhorada",
'ru-RU': "• Книги EPUB: в виде 3D-книги или с прокруткой, с размером текста, интервалом, полями, шрифтом и бумагой\n• Графика Lite и «Авто»: плавное перелистывание даже на старых телефонах\n• Более плавная заставка, крупнее на планшетах и в горизонтальном режиме\n• Более чёткие обложки в библиотеке\n• Улучшено редактирование Word, Excel и PowerPoint",
'ar': "• كتب EPUB: ككتاب ثلاثي الأبعاد أو بالتمرير، مع حجم النص والتباعد والهوامش والخط والورق\n• رسومات Lite والوضع التلقائي: تقليب سلس حتى على الهواتف القديمة\n• رسوم افتتاحية أكثر سلاسة وأكبر على الأجهزة اللوحية وفي الوضع الأفقي\n• أغلفة أوضح في المكتبة\n• تحسينات في تحرير Word وExcel وPowerPoint",
'hi-IN': "• EPUB किताबें: 3D किताब या स्क्रॉल व्यू में, टेक्स्ट आकार, अंतर, हाशिये, फ़ॉन्ट और कागज़ के साथ\n• Lite और Auto ग्राफ़िक्स: पुराने फ़ोन पर भी सहज पन्ने\n• ज़्यादा सहज शुरुआती एनिमेशन, टैबलेट और तिरछे फ़ोन पर बड़ा\n• लाइब्रेरी में साफ़ कवर\n• Word, Excel और PowerPoint संपादन में सुधार",
'ja-JP': "• EPUBに対応：3Dの本またはスクロール表示で、文字サイズ・行間・余白・フォント・用紙を調整\n• LiteとAutoのグラフィックで古いスマホでもなめらか\n• 起動アニメーションがよりなめらかに、タブレットと横向きで大きく\n• 本棚の表紙がより鮮明に\n• Word・Excel・PowerPointの編集を改善",
'ko-KR': "• EPUB 지원: 3D 책 또는 스크롤 보기로, 글자 크기·간격·여백·글꼴·종이 조절\n• Lite와 자동 그래픽으로 오래된 휴대폰에서도 부드럽게\n• 더 부드러운 시작 애니메이션, 태블릿과 가로 화면에서 더 크게\n• 책장 표지가 더 선명하게\n• Word·Excel·PowerPoint 편집 개선",
'zh-CN': "• 支持 EPUB：以 3D 书或滚动视图阅读，可调字号、行距、页边距、字体和纸张\n• 轻量和自动图形：旧手机也能流畅翻页\n• 启动动画更流畅，平板和横屏下更大\n• 书架封面更清晰\n• 改进 Word、Excel 和 PowerPoint 编辑",
}

LIMITS = dict(title=30, short=80, full=4000)

def main():
    bad = 0; out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'listing'); os.makedirs(out, exist_ok=True)
    for loc, d in L.items():
        n = {k: len(d[k]) for k in LIMITS}
        over = [k for k in LIMITS if n[k] > LIMITS[k]] + (['notes'] if len(NOTES[loc]) > 500 else [])
        bad += len(over)
        print(f"{loc:6} title {n['title']:2}/30  short {n['short']:2}/80  full {n['full']:4}/4000" + f"  notes {len(NOTES[loc]):3}/500" + ("  OVER: " + ",".join(over) if over else ""))
        with open(os.path.join(out, loc + '.txt'), 'w', encoding='utf-8') as f:
            f.write(f"TITLE\n{d['title']}\n\nSHORT DESCRIPTION\n{d['short']}\n\nFULL DESCRIPTION\n{d['full']}\n\nWHAT'S NEW (1.8.2)\n{NOTES[loc]}\n")
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
