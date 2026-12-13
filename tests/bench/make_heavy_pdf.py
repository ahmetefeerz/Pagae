"""Writes a textbook-like PDF for page-turn timing: dense two-column text in an embedded font, a vector chart with
thousands of segments and a different photo on every third page. Usage: python3 make_heavy_pdf.py out.pdf [pages] [photo width px]"""
import io, math, random, sys
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from PIL import Image

out, pages = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 60
PW = int(sys.argv[3]) if len(sys.argv) > 3 else 1400
random.seed(7)
pdfmetrics.registerFont(TTFont('Body', '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'))
pdfmetrics.registerFont(TTFont('Head', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'))
WORDS = ('hücre zar protein enerji mitokondri çekirdek ribozom sentez taşınım dalga parçacık kuantum olasılık ölçüm '
         'gözlem deney kuram model veri analiz sonuç yöntem örnek denklem kuvvet hız ivme kütle sıcaklık basınç').split()
def photo(seed):
    w, h = PW, PW * 9 // 14
    im = Image.effect_noise((w, h), 40 + seed % 50).convert('RGB').rotate(seed % 360)
    grad = Image.linear_gradient('L').resize((w, h)).convert('RGB')
    im = Image.blend(im, grad, 0.6); b = io.BytesIO(); im.save(b, 'JPEG', quality=88); b.seek(0); return ImageReader(b)
c = canvas.Canvas(out, pagesize=A4); W, H = A4
for p in range(pages):
    c.setFont('Head', 15); c.drawString(50, H - 60, f'Bölüm {p // 8 + 1}.{p % 8 + 1} — Konu başlığı {p + 1}')
    colw, top = (W - 120) / 2, H - 90
    figure = p % 3 == 1; photo_pg = p % 3 == 2
    for col in range(2):
        x, y = 50 + col * (colw + 20), top
        bottom = 330 if (figure or photo_pg) and col == 0 else 60
        c.setFont('Body', 8.6)
        while y > bottom:
            line, wlen = [], 0
            while wlen < colw - 30:
                w = random.choice(WORDS); line.append(w); wlen += pdfmetrics.stringWidth(w + ' ', 'Body', 8.6)
            c.drawString(x, y, ' '.join(line)); y -= 10.6
    if figure:
        c.setLineWidth(0.4); c.rect(50, 70, colw, 240)
        for s in range(6):
            pth = c.beginPath(); pth.moveTo(55, 190)
            for k in range(700): pth.lineTo(55 + k * (colw - 10) / 700, 190 + 90 * math.sin(k / (17 + s * 5)) * math.exp(-k / 900) + random.uniform(-4, 4))
            c.setStrokeColorRGB(s / 6, 0.3, 1 - s / 6); c.drawPath(pth)
        c.setStrokeColorRGB(0, 0, 0)
    if photo_pg: c.drawImage(photo(p), 50, 70, colw, 240 * colw / colw * 0.9)
    c.setFont('Body', 8); c.drawCentredString(W / 2, 30, str(p + 1)); c.showPage()
c.save()
