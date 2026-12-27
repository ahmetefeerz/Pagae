"""Contact sheet of the pages that build.js --look wrote: python look.py blackholes.tr s 6 0.72"""
import glob, os, sys
from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'media', 'look'); f = sorted(glob.glob(os.path.join(D, f'{sys.argv[1]}.*{sys.argv[2]}.jpg'))); f = f[int(sys.argv[5]) if len(sys.argv) > 5 else 0:int(sys.argv[6]) if len(sys.argv) > 6 else None]; n, k = int(sys.argv[3]), float(sys.argv[4]); I = [Image.open(x) for x in f]; w, h = int(I[0].width * k), int(I[0].height * k); s = Image.new('RGB', ((w + 10) * n, (h + 10) * -(-len(I) // n)), (90, 90, 100))
for i, im in enumerate(I): s.paste(im.resize((w, h), Image.LANCZOS), ((i % n) * (w + 10), (i // n) * (h + 10)))
s.save(os.path.join(D, '_a.jpg'), quality=90)
