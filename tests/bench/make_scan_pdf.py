"""Writes a scanned-book-like PDF: every page is one 300 dpi A4 picture (greyscale JPEG of text lines), the most common
heavy PDF students have. Usage: python3 make_scan_pdf.py out.pdf [pages]"""
import io, random, sys
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
from PIL import Image, ImageDraw, ImageFilter, ImageFont

out, pages = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 40
random.seed(3); font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf', 34)
WORDS = 'hücre zar protein enerji mitokondri çekirdek ribozom sentez taşınım dalga parçacık kuantum olasılık ölçüm gözlem deney'.split()
c = canvas.Canvas(out, pagesize=A4); W, H = A4
for p in range(pages):
    im = Image.new('L', (2480, 3508), 236); d = ImageDraw.Draw(im); y = 220
    while y < 3300:
        x = 200
        while x < 2200:
            w = random.choice(WORDS); d.text((x, y), w, font=font, fill=random.randint(20, 60)); x += d.textlength(w + ' ', font=font)
        y += 52
    im = im.rotate(random.uniform(-0.6, 0.6), fillcolor=236).filter(ImageFilter.GaussianBlur(0.6))
    b = io.BytesIO(); im.save(b, 'JPEG', quality=80); b.seek(0)
    c.drawImage(ImageReader(b), 0, 0, W, H); c.showPage()
c.save()
