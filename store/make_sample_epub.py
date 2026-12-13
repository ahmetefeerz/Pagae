#!/usr/bin/env python3
"""The EPUB on the store screenshots: tests/fixtures/isik.epub with a designed cover (same style as the sample PDFs)."""
import io, os, zipfile
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, '..', 'tests', 'fixtures', 'isik.epub')
OUT = os.path.join(HERE, 'sample_books', 'Işığın Kitabı.epub')
F = '/usr/share/fonts/truetype/dejavu/'

def cover():
    W, H = 600, 900; im = Image.new('RGB', (W, H), (20, 52, 96)); d = ImageDraw.Draw(im)
    for y in range(H): c = int(18 + 40 * y / H); d.line([(0, y), (W, y)], fill=(c, 52 + c // 2, 110 + c))
    d.ellipse([300, -120, 760, 340], fill=(255, 196, 77)); d.ellipse([70, 560, 300, 790], fill=(255, 140, 90))
    t = ImageFont.truetype(F + 'DejaVuSans-Bold.ttf', 66); s = ImageFont.truetype(F + 'DejaVuSans.ttf', 28); a = ImageFont.truetype(F + 'DejaVuSans.ttf', 22)
    d.text((48, 360), 'Işığın', font=t, fill='white'); d.text((48, 440), 'Kitabı', font=t, fill='white')
    d.text((50, 530), 'Fizik ve renklerin hikâyesi', font=s, fill=(225, 232, 245)); d.text((50, 840), 'Ahmet Efe Erzurum', font=a, fill=(225, 232, 245))
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True); return b.getvalue()

with zipfile.ZipFile(SRC) as z, zipfile.ZipFile(OUT, 'w') as o:
    for i in z.infolist():
        data = cover() if i.filename.endswith('images/cover.png') else z.read(i.filename)
        o.writestr(i, data, compress_type=zipfile.ZIP_STORED if i.filename == 'mimetype' else zipfile.ZIP_DEFLATED)
print(OUT, os.path.getsize(OUT))
