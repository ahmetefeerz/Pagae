"""Four sheets of old printed paper for the pages around Efai's black hole: colour + outline (alpha).
All words and drawings are made here; the typeface is Liberation Serif (SIL Open Font License).
  python paper.py OUT.png [size of the whole atlas, 2 x 2 sheets]"""
import sys, math, numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
FONT = Path(__file__).resolve().parents[2] / 'web/vendor/fonts'
W, H = 1000, 1400                      # one sheet while drawing; squeezed to a square cell at the end
rng = np.random.default_rng(1915)

def noise(w, h, cell, seed):           # soft value noise, 0..1
    r = np.random.default_rng(seed); a = r.random((max(2, h // cell + 3), max(2, w // cell + 3))) * 255
    im = Image.fromarray(a.astype('uint8')).resize((int(a.shape[1] * cell), int(a.shape[0] * cell)), Image.BICUBIC)
    return np.asarray(im, float)[:h, :w] / 255
def fbm(w, h, cell, seed, n=4):
    s = np.zeros((h, w)); g = .5; t = 0
    for i in range(n):
        c = max(2, cell >> i); s += g * noise(w, h, c, seed + i); t += g; g *= .5
    return s / t
F = lambda n, s: ImageFont.truetype(str(FONT / f'LiberationSerif-{n}.ttf'), s)
TEXT = [
 "Işık en kısa yolu arar. Boş uzayda bu yol bir doğrudur; ağır bir cismin yanında ise yol eğilir. Eğilen şey ışık değildir: ışığın içinden geçtiği uzay eğilir, ışık yalnızca onu izler. ",
 "A reader turns a page and the page is gone. Somewhere a star does the same: it falls behind the dark disk, and for a moment its light arrives twice, once from each side. ",
 "Bir kara deliğin çevresinde dönen her tanecik, kendi yılını yaşar. İçeridekinin yılı kısa, dışarıdakinin uzundur. Halkalar bu yüzden kayar, düğümler çözülür, izler iplik gibi uzar. ",
 "What falls in keeps its story, but we can no longer read it. The horizon is not a wall. It is the last page from which a letter can still be sent. ",
 "Kitap açıldığında sayfalar arasındaki hava yer değiştirir. Küçük bir rüzgârdır bu; ama yeterince hafif olan her şeyi yerinden kaldırır. ",
]
def para(d, x, y, w, size, words, lines, ink, indent=True):
    f = F('Regular', size); i = 0; first = indent
    for _ in range(lines):
        row, room = [], w - (size * 1.6 if first else 0)
        while d.textlength(' '.join(row + [words[i % len(words)]]), font=f) < room: row.append(words[i % len(words)]); i += 1
        full = sum(d.textlength(t, font=f) for t in row); gap = (room - full) / max(1, len(row) - 1); cx = x + (size * 1.6 if first else 0)
        if _ == lines - 1: gap = size * .27; row = row[:max(3, len(row) * 2 // 3)]
        for t in row: d.text((cx, y), t, font=f, fill=ink); cx += d.textlength(t, font=f) + gap
        y += int(size * 1.36); first = False
    return y
def sheet(k):
    ink = Image.new('L', (W, H), 0); d = ImageDraw.Draw(ink); words = ' '.join(TEXT[k % 5:] + TEXT[:k % 5]).split(); x, w = 130, 740; c = 220
    d.text((W / 2, 78), ['IŞIĞIN YOLU', 'ORBITS', 'UFUK', 'NOTES'][k], font=F('Italic', 30), fill=c, anchor='mm'); d.text((W / 2, H - 70), str([128, 213, 299, 47][k]), font=F('Regular', 28), fill=c, anchor='mm')
    if k == 0:
        d.text((W / 2, 200), 'VII', font=F('Bold', 64), fill=c, anchor='mm'); d.line((430, 252, 570, 252), fill=c, width=3); y = para(d, x, 300, w, 31, words, 12, c); para(d, x, y + 8, w, 31, words[40:], 11, c)
    if k == 1:                          # ellipses that turn: the orbit near a mass
        y = para(d, x, 140, w, 31, words, 7, c); cx, cy = W / 2, y + 225; p = []
        for t in np.linspace(0, 2 * math.pi * 7, 1800): r = 178 * (1 - .55 ** 2) / (1 + .55 * math.cos(t * .86)); p.append((cx + r * math.cos(t), cy + r * math.sin(t) * .92))
        d.line(p, fill=c, width=3); d.ellipse((cx - 13, cy - 13, cx + 13, cy + 13), fill=c); d.text((cx + 0, cy + 300), 'Fig. 4   r = a(1 − e²) / (1 + e cos kφ)', font=F('Italic', 28), fill=c, anchor='mm'); para(d, x, cy + 335, w, 31, words[30:], 7, c)
    if k == 2:                          # rays of light around the hole
        cx, cy = W / 2, 430
        for b in np.linspace(-280, 280, 15):
            u, v, q = 1 / 4000, 0, []; L = abs(b) / 40 + 1e-6; r0 = 340 / 40; X, Y = -r0 * 1.02, b / 40; P = [(X, Y)]; vx, vy = 1., 0.
            for _ in range(900):
                r = math.hypot(X, Y)
                if r < 1.05 or r > 12: break
                h2 = (X * vy - Y * vx) ** 2; s = .02; ax, ay = -1.5 * h2 * X / r ** 5, -1.5 * h2 * Y / r ** 5; vx += ax * s; vy += ay * s; X += vx * s; Y += vy * s; P.append((X, Y))
            d.line([(cx + a * 40, cy + b2 * 40) for a, b2 in P], fill=c, width=3)
        d.ellipse((cx - 42, cy - 42, cx + 42, cy + 42), fill=255); y = para(d, x, 760, w, 31, words, 6, c); d.text((W / 2, y + 48), 'ds² = −(1 − 2M/r) dt² + dr² / (1 − 2M/r) + r² dΩ²', font=F('Italic', 33), fill=c, anchor='mm'); para(d, x, y + 105, w, 31, words[25:], 4, c)
    if k == 3: y = para(d, x, 180, w, 34, words, 9, c); d.line((x, y + 40, x + w, y + 40), fill=120, width=2); para(d, x, y + 70, w, 26, words[20:], 6, 190)
    ink = np.asarray(ink.filter(ImageFilter.GaussianBlur(.8)), float) / 255; ink *= .72 + .4 * fbm(W, H, 60, 50 + k)
    # paper: cream, clouds of age, darker towards the rim, a few brown spots, fibres
    v, u = np.mgrid[0:H, 0:W]; e = np.minimum(np.minimum(u, W - 1 - u), np.minimum(v, H - 1 - v)); cl = fbm(W, H, 320, 100 + k * 9, 5); rim = np.exp(-e / 60.) * (.45 + 1.1 * fbm(W, H, 90, 300 + k)); rim += .8 * np.exp(-e / 14.)
    a = np.array([.905, .835, .690]) * (1 - .16 * (cl - .5)[..., None] * np.array([.7, 1., 1.5])); brown = np.array([.60, .41, .22]); m = np.clip(rim * .62, 0, .85)[..., None]; a = a * (1 - m) + brown * m
    sp = np.clip((fbm(W, H, 40, 700 + k, 3) - .77) * 7, 0, 1)[..., None] * .26; a = a * (1 - sp) + np.array([.55, .36, .18]) * sp; a *= 1 + (rng.random((H, W)) - .5)[..., None] * .035 + (noise(W, H, 3, 900 + k) - .5)[..., None] * .05
    a = a * (1 - ink[..., None]) + np.array([.115, .085, .062]) * ink[..., None]
    # torn rim: a slow wave and a fine tear; the side of the spine is cut, not torn
    t1, t2 = fbm(W, H, 110, 500 + k, 5), fbm(W, H, 16, 600 + k, 3); cut = 3 + 34 * np.clip(t1 - .33, 0, 1) + 9 * t2; e2 = np.minimum(np.minimum(u + 40, W - 1 - u), np.minimum(v, H - 1 - v)); al = np.clip((e2 - cut) / 1.6 + .5, 0, 1); lite = np.exp(-np.clip(e2 - cut, 0, None) / 3.5) * .30; a = a * (1 - lite[..., None]) + np.array([.97, .93, .84]) * lite[..., None]
    return Image.fromarray((np.dstack([np.clip(a, 0, 1), al]) * 255 + .5).astype('uint8'), 'RGBA')
if __name__ == '__main__':
    S = int(sys.argv[2]) if len(sys.argv) > 2 else 1024; c = S // 2; o = Image.new('RGBA', (S, S))
    for k in range(4): o.paste(sheet(k).resize((c, c), Image.LANCZOS), (k % 2 * c, k // 2 * c))
    # colour runs on under the clear parts, so that smaller sizes of the picture have no dark seam
    a = np.asarray(o).astype(float); rgb, al = a[..., :3], a[..., 3:] / 255; f, w = rgb * al, al.copy()
    for r in (2, 6, 14): im = [np.asarray(Image.fromarray(x).filter(ImageFilter.GaussianBlur(r))) for x in (f.astype('uint8')[..., 0], f.astype('uint8')[..., 1], f.astype('uint8')[..., 2])]; wb = np.asarray(Image.fromarray((w[..., 0] * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r)), float) / 255; fill = np.dstack(im) / np.maximum(wb, .02)[..., None]; k = (w < .5) & (wb[..., None] > .02); f = np.where(k, fill, np.where(w > 0, f / np.maximum(w, .01), 0)); w = np.where(k, 1, w); f = f * w
    Image.fromarray(np.dstack([np.clip(f, 0, 255), al[..., 0] * 255]).astype('uint8'), 'RGBA').save(sys.argv[1]); print(sys.argv[1], o.size)
