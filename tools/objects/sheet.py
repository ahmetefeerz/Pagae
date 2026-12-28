"""Makes the sheets of the app from the pictures of objects.py.

    python tools/objects/sheet.py RENDERS FILMS

web/img/obj/<body-d|body-l|accent>.webp hold all objects, moves-*.webp the short films (one row each), web/css/objects.css says where each one is.
The body is the picture without its accent; under the accent it goes on in the colour next to it, so that no light seam shows. The accent is the
shading of the accent parts alone, with their shape as alpha: the page multiplies it by the colour of the theme."""
import sys, os, re, glob
import numpy as np
from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); OUT = ROOT + '/web/img/obj'; COLS = 10
src = open(os.path.dirname(os.path.abspath(__file__)) + '/objects.py', encoding='utf8').read()
NAMES = sorted(re.findall(r'(\w+)=\w+', src[src.index('ALL = dict('):src.index('MOVES = ')])); MOVES = re.findall(r"'(\w+)'", re.search(r'MOVES = \((.*?)\)', src)[1])


def read(f):
    return np.asarray(Image.open(f).convert('RGBA')).astype(np.float32) / 255


def near(rgb, w, steps=3):
    """colour spread into the pixels that have none"""
    for _ in range(steps):
        s, n = np.zeros_like(rgb), np.zeros_like(w)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                s += np.roll(rgb * w[..., None], (dy, dx), (0, 1)); n += np.roll(w, (dy, dx), (0, 1))
        new = (w < 0.02) & (n > 0); rgb = np.where(new[..., None], s / np.maximum(n, 1e-6)[..., None], rgb); w = np.where(new, 0.5, w)
    return rgb, w > 0


def split(folder, tag, look):
    c, m = read(f'{folder}/{tag}_{look}.png'), read(f'{folder}/{tag}_mask.png'); k = np.clip(m[..., 0], 0, 1) * (m[..., 3] > 0); al = c[..., 3]
    pure_body, pure_acc = (k < 0.03) & (al > 0.02), (k > 0.97) & (al > 0.02)
    body, has = near(c[..., :3], pure_body.astype(np.float32), 4); acc, _ = near(c[..., :3], pure_acc.astype(np.float32), 4)
    b = np.dstack([body, np.where(has, al, 0)]); g = np.minimum(1, acc.mean(2) * 1.16); a = np.dstack([g, g, g, al * k]); return b, a


def save(im, name, q):
    Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{OUT}/{name}.webp', quality=q, alpha_quality=90, method=6); print(name, im.shape[1], 'x', im.shape[0], os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')


def grid(cells, cols):
    s = cells[0].shape[0]; rows = -(-len(cells) // cols); im = np.zeros((rows * s, cols * s, 4), np.float32)
    for i, c in enumerate(cells):
        y, x = i // cols * s, i % cols * s; im[y:y + s, x:x + s] = c
    return im


def main():
    still, films = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True); rows = -(-len(NAMES) // COLS)
    for look in 'dl':
        save(grid([split(still, n, look)[0] for n in NAMES], COLS), 'body-' + look, 84)
    save(grid([split(still, n, 'd')[1] for n in NAMES], COLS), 'accent', 84)
    n = len(glob.glob(f'{films}/{MOVES[0]}-*_d.png'))
    for look in 'dl':
        save(grid([split(films, f'{m}-{k:02d}', look)[0] for m in MOVES for k in range(1, n + 1)], n), 'moves-' + look, 80)
    save(grid([split(films, f'{m}-{k:02d}', 'd')[1] for m in MOVES for k in range(1, n + 1)], n), 'moves-accent', 80)
    pos = lambda i, k: f'{round(100 * i / (k - 1), 4):g}%'
    css = '/* Made by tools/objects/sheet.py. Do not edit. */\n:root{' + f'--ob-size:{COLS}00% {rows}00%;--om-size:{n}00% {len(MOVES)}00%;--om-n:{n - 1}' + '}\n'
    css += ''.join(f'.ob-{m}{{--op:{pos(i % COLS, COLS)} {pos(i // COLS, rows)}}}' + ('\n' if i % 6 == 5 else '') for i, m in enumerate(NAMES)) + '\n' + ''.join(f'.om-{m}{{--oy:{pos(i, len(MOVES))}}}' for i, m in enumerate(MOVES)) + '\n'
    open(ROOT + '/web/css/objects.css', 'w', encoding='utf8', newline='\n').write(css); print(len(NAMES), 'objects,', len(MOVES), 'films of', n)


main()
