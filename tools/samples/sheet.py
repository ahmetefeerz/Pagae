"""Contact sheet of test renders on a dark ground: python sheet.py out.jpg a.png b.png ... (width=2200)"""
import sys
from PIL import Image
ims = [Image.open(p).convert('RGBA') for p in sys.argv[2:]]; h = max(i.height for i in ims); s = Image.new('RGB', (sum(i.width for i in ims), h), (28, 34, 48)); x = 0
for i in ims: s.paste(i, (x, 0), i); x += i.width
s.thumbnail((2200, 1400)); s.save(sys.argv[1], quality=88)
