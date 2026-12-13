#!/usr/bin/env python3
"""Writes the EPUB test books in tests/fixtures (Pagae 1.8): isik.epub (EPUB 3) and old.epub (EPUB 2). Pure standard library."""
import io, os, struct, zipfile, zlib

OUT = os.path.join(os.path.dirname(__file__), '..', 'tests', 'fixtures')

def png(w, h, rgb):
    raw = b''.join(b'\x00' + bytes(rgb) * w for _ in range(h))
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b'')

def cover():
    return png(60, 90, (40, 80, 200))   # blue, so the library card can be checked by colour

def book(path, files):
    with zipfile.ZipFile(path, 'w') as z:
        z.writestr(zipfile.ZipInfo('mimetype'), 'application/epub+zip')   # first and stored
        for name, data in files:
            z.writestr(name, data, compress_type=zipfile.ZIP_DEFLATED)

CONTAINER = '''<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'''

def xhtml(title, body):
    return f'''<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>{title}</title><style>p{{color:red}}</style><script>document.title='x'</script></head><body>{body}</body></html>'''

para = 'Işık yavaşça odaya doldu ve kitabın sayfaları altın rengine büründü. ' * 6

def isik():
    ch1 = xhtml('Bir', f'<h1 id="c1">Birinci Bölüm</h1><p>{para}</p><p><b>Kalın</b> ve <i>eğik</i> yazı, benzersizkelime1 burada.</p>' + ''.join(f'<p>{para}</p>' for _ in range(8)) + '<ul><li>Elma</li><li>Armut</li></ul><blockquote><p>Bir alıntı.</p></blockquote>')
    ch2 = xhtml('İki', f'<h1 id="c2">İkinci Bölüm</h1><p>{para}</p><figure><img src="../images/fig.png" alt="şekil"/><figcaption>Şekil 1</figcaption></figure><table><tr><th>Ad</th><th>Değer</th></tr><tr><td>a</td><td>1</td></tr></table><pre>kod satırı 1\n  kod satırı 2</pre><hr/><p>benzersizkelime2 ve 中文字符测试 日本語のテキスト</p>' + ''.join(f'<p>{para}</p>' for _ in range(6)))
    ch3 = xhtml('Üç', f'<h1 id="c3">Üçüncü Bölüm</h1><h2 id="c3a">Alt başlık</h2><p>{para} benzersizkelime3</p>' + ''.join(f'<p>{para}</p>' for _ in range(5)))
    nav = '''<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>İçindekiler</title></head><body><nav epub:type="toc"><ol><li><a href="ch1.xhtml">Birinci Bölüm</a></li><li><a href="text/ch2.xhtml">İkinci Bölüm</a></li><li><a href="ch3.xhtml#c3">Üçüncü Bölüm</a><ol><li><a href="ch3.xhtml#c3a">Alt başlık</a></li></ol></li></ol></nav></body></html>'''
    opf = '''<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">isik-1</dc:identifier><dc:title>Işığın Kitabı</dc:title><dc:creator>Pagae Test</dc:creator><dc:language>tr</dc:language><meta property="dcterms:modified">2026-12-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="cover" href="images/cover.png" media-type="image/png" properties="cover-image"/><item id="fig" href="images/fig.png" media-type="image/png"/><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/><item id="c3" href="ch3.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/><itemref idref="c2"/><itemref idref="c3"/></spine></package>'''
    book(os.path.join(OUT, 'isik.epub'), [('META-INF/container.xml', CONTAINER), ('OEBPS/content.opf', opf), ('OEBPS/nav.xhtml', nav), ('OEBPS/ch1.xhtml', ch1), ('OEBPS/text/ch2.xhtml', ch2), ('OEBPS/ch3.xhtml', ch3), ('OEBPS/images/cover.png', cover()), ('OEBPS/images/fig.png', png(120, 60, (200, 120, 40)))])

def old():
    a = xhtml('A', '<h1>Old A</h1>' + ''.join('<p>An old book with an NCX table of contents. zebracorn appears once here.</p>' if i == 2 else '<p>' + 'Plain old text for the second edition of the format. ' * 8 + '</p>' for i in range(6)))
    b = xhtml('B', '<h1>Old B</h1><p>Before.</p><h2 id="bb">Anchor heading</h2><p>' + 'After the anchor. ' * 30 + '</p>')
    ncx = '''<?xml version="1.0" encoding="utf-8"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head/><docTitle><text>Old</text></docTitle><navMap><navPoint id="n1" playOrder="1"><navLabel><text>Part A</text></navLabel><content src="a.html"/></navPoint><navPoint id="n2" playOrder="2"><navLabel><text>Part B anchor</text></navLabel><content src="b.html#bb"/></navPoint></navMap></ncx>'''
    opf = '''<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf"><dc:identifier id="id">old-1</dc:identifier><dc:title>Old Book</dc:title><dc:language>en</dc:language><meta name="cover" content="cv"/></metadata><manifest><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="cv" href="cover.png" media-type="image/png"/><item id="a" href="a.html" media-type="application/xhtml+xml"/><item id="b" href="b.html" media-type="application/xhtml+xml"/></manifest><spine toc="ncx"><itemref idref="a"/><itemref idref="b"/></spine></package>'''
    book(os.path.join(OUT, 'old.epub'), [('META-INF/container.xml', CONTAINER), ('OEBPS/content.opf', opf), ('OEBPS/toc.ncx', ncx), ('OEBPS/a.html', a), ('OEBPS/b.html', b), ('OEBPS/cover.png', png(60, 90, (30, 140, 60)))])

def broken():
    with zipfile.ZipFile(os.path.join(OUT, 'broken.epub'), 'w') as z:
        z.writestr(zipfile.ZipInfo('mimetype'), 'application/epub+zip')
        z.writestr('META-INF/container.xml', CONTAINER)   # points at a package that is not there

if __name__ == '__main__':
    isik(); old(); broken(); print('ok')
