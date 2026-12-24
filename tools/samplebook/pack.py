"""WebP files of the sample book from the PNG files in the work folder:  python tools/samplebook/pack.py <work folder> [name ...]"""
import os, sys, glob, shutil
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'web', 'books', 'blackholes', 'img')
# moving: frames per second, quality, the frame shown on the page while nothing moves
MOVE = {'lens': (18, 62, 45), 'fall': (20, 52, 62), 'wave': (20, 50, 4), 'clocks': (18, 60, 24), 'infall': (18, 62, 50)}
STILL = {'cover': 80, 'disk': 80, 'disktop': 80, 'star': 82, 'funnel': 80, 'o9wide': 80, **{'o%d' % i: 72 for i in range(1, 10)}}


def move(a):
    w, n = a
    fps, q, k = MOVE[n]
    fr = [Image.open(f).convert('RGB') for f in sorted(glob.glob(os.path.join(w, n, '*.png')))]
    fr[0].save(os.path.join(OUT, n + '-move.webp'), save_all=True, append_images=fr[1:], duration=round(1000 / fps), loop=0, quality=q, method=5, minimize_size=False)
    fr[k].save(os.path.join(OUT, n + '.webp'), quality=84, method=6)
    return n, os.path.getsize(os.path.join(OUT, n + '-move.webp'))


def still(a):
    w, n = a
    Image.open(os.path.join(w, n + '.png')).convert('RGB').save(os.path.join(OUT, n + '.webp'), quality=STILL[n], method=6)
    return n, os.path.getsize(os.path.join(OUT, n + '.webp'))


if __name__ == '__main__':
    w, only = sys.argv[1], sys.argv[2:]
    os.makedirs(OUT, exist_ok=True)
    f = os.path.join(ROOT, '..', 'efeerzurum-site', 'node_modules', '@fontsource-variable', 'fraunces')
    css = os.path.join(OUT, '..', 'css')
    os.makedirs(css, exist_ok=True)
    for a, b in (('files/fraunces-latin-wght-normal.woff2', 'fraunces.woff2'), ('files/fraunces-latin-ext-wght-normal.woff2', 'fraunces-ext.woff2'), ('LICENSE', 'Fraunces-OFL.txt')):
        if os.path.exists(os.path.join(f, a)):
            shutil.copy(os.path.join(f, a), os.path.join(css, b))
    with ProcessPoolExecutor(6) as ex:
        jobs = [ex.submit(move, (w, n)) for n in MOVE if not only or n in only] + [ex.submit(still, (w, n)) for n in STILL if not only or n in only]
        r = [j.result() for j in jobs]
    print(r, 'total', sum(x[1] for x in r))
