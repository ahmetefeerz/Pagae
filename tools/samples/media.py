"""Pictures from the Blender renders: WebP with alpha, the glow of the Sun, the beating heart as animated WebP and GIF, a short tone as WAV.
python tools/samples/media.py (after media.sh)"""
import glob, math, os, struct, wave
from PIL import Image, ImageFilter, ImageChops
M = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'media'); p = lambda n: os.path.join(M, n)
def crop(im, pad=6): b = im.getbbox(); return im.crop((max(0, b[0] - pad), max(0, b[1] - pad), min(im.width, b[2] + pad), min(im.height, b[3] + pad)))
def webp(src, size, q=84, name=None, cut=True):
    im = Image.open(p(src + '.png')).convert('RGBA'); im = crop(im) if cut else im; im.thumbnail((size, size), Image.LANCZOS); out = p((name or src) + '.webp'); im.save(out, quality=q, method=6, alpha_quality=88); print(os.path.basename(out), im.size, os.path.getsize(out) // 1024, 'KB')
for a in (('anatomy', 900, 84), ('heart', 640, 84), ('station', 900, 86), ('station_open', 860, 84), ('earth', 720, 80), ('mars', 620, 78), ('jupiter', 820, 82), ('saturn', 1100, 84)):
    if os.path.exists(p(a[0] + '.png')): webp(*a)
if os.path.exists(p('sun.png')):   # the glow around the disc
    s = crop(Image.open(p('sun.png')).convert('RGBA'), 0).resize((600, 600), Image.LANCZOS); W = 900; o = Image.new('RGBA', (W, W), (0, 0, 0, 0)); px = o.load()
    for y in range(W):
        for x in range(W):
            d = math.hypot(x - W / 2 + 0.5, y - W / 2 + 0.5) / 300; a = 0 if d > 1.5 else 0.85 * max(0, (1.5 - max(d, 0.98)) / 0.52) ** 2.6; px[x, y] = (255, int(150 + 60 * a), int(40 + 70 * a), int(255 * a))
    o.alpha_composite(s, (150, 150)); o.save(p('sun.webp'), quality=80, method=6); print('sun.webp', os.path.getsize(p('sun.webp')) // 1024, 'KB')
F = [Image.open(f).convert('RGBA') for f in sorted(glob.glob(p('beat/*.png')))]
if F:
    boxes = [f.getbbox() for f in F]; b = (min(x[0] for x in boxes), min(x[1] for x in boxes), max(x[2] for x in boxes), max(x[3] for x in boxes)); F = [f.crop(b) for f in F]; [f.thumbnail((420, 420), Image.LANCZOS) for f in F]
    F[0].save(p('beat.webp'), save_all=True, append_images=F[1:], duration=83, loop=0, quality=72, method=6, minimize_size=True); print('beat.webp', F[0].size, len(F), os.path.getsize(p('beat.webp')) // 1024, 'KB')
    G = []
    for f in F: g = Image.new('RGB', f.size, (255, 255, 255)); g.paste(f, (0, 0), f); g.thumbnail((140, 140)); G.append(g.quantize(48))
    G[0].save(p('beat.gif'), save_all=True, append_images=G[1:], duration=83, loop=0); print('beat.gif', os.path.getsize(p('beat.gif')) // 1024, 'KB')
with wave.open(p('tone.wav'), 'wb') as w:   # two soft notes, one second
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(11025); n = 11025; w.writeframes(b''.join(struct.pack('<h', int(9000 * math.sin(math.pi * i / n) ** 0.5 * math.sin(2 * math.pi * (392 if i < n / 2 else 523.25) * i / 11025) * (1 - i / n))) for i in range(n)))
