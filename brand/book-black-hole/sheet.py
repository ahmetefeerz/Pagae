"""Contact sheet: every variant and the old icon, large and at real icon sizes."""
import os
from PIL import Image, ImageDraw, ImageFont
H = os.path.dirname(os.path.abspath(__file__))
rows = [('A · Mavi, yıldızın yerinde', 'icon-a-blue-small.png'), ('B · Amber, yıldızın yerinde', 'icon-b-amber-small.png'),
        ('Eski logo', '../old/web/icon_2048_fullbleed.png'),
        ('C · Mavi, kitabın arkasından doğuyor', 'icon-c-blue-rise.png'), ('D · Amber, kitabın arkasından doğuyor', 'icon-d-amber-rise.png')]
f = ImageFont.truetype('seguisb.ttf', 27)


def rnd(p, n):
    i = Image.open(p).convert('RGB').resize((n * 4, n * 4), 3)
    m = Image.new('L', i.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, n * 4 - 1, n * 4 - 1), n * 4 * .225, fill=255)
    i.putalpha(m)
    return i.resize((n, n), Image.LANCZOS)


s = Image.new('RGB', (1740, 1420), (23, 24, 28))
d = ImageDraw.Draw(s)
for k, (t, p) in enumerate(rows):
    x, y = 30 + k % 3 * 570, 30 + k // 3 * 695
    p = os.path.join(H, p)
    d.rounded_rectangle((x, y, x + 540, y + 665), 24, fill=(35, 37, 43))
    i = rnd(p, 430)
    s.paste(i, (x + 55, y + 24), i)
    d.text((x + 270, y + 484), t, font=f, fill=(238, 238, 238), anchor='mm')
    d.rounded_rectangle((x + 24, y + 520, x + 516, y + 645), 14, fill=(243, 241, 236))
    cx = x + 110
    for n in (96, 64, 48, 32):
        i = rnd(p, n)
        s.paste(i, (cx, y + 582 - n // 2), i)
        cx += n + 28
s.save(os.path.join(H, 'karsilastirma.png'))
