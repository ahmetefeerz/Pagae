"""Refreshed Pagae logo: the same book and star as 2.5.0 on a clean background.

Changes against brand/old: the faint inner frame and the noise of the background are gone,
the star is redrawn sharp in the same place, the drawing sits in the middle of the icon.

python build.py          master and previews only
python build.py apply    also writes the app, web, store and account page files
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OLD = os.path.join(HERE, '..', 'old', 'web', 'icon_2048_fullbleed.png')
N = 2048
DROP = 66                                  # down shift that centres the drawing
STAR = (711, 540, 160, 172)                # centre and half sizes in the old icon


def cut_book():
    a = np.asarray(Image.open(OLD).convert('RGB')).astype(float)
    lab, _ = nd.label(a[..., 0] > 46)
    size = np.bincount(lab.ravel())
    size[0] = 0
    m = nd.binary_opening(nd.binary_fill_holes(lab == size.argmax()), iterations=2)
    core = nd.binary_erosion(m, iterations=5)
    i = nd.distance_transform_edt(~core, return_distances=False, return_indices=True)
    a = np.where(core[..., None], a, a[i[0], i[1]])
    alpha = np.clip(nd.gaussian_filter(m.astype(float), 2.2) * 1.5 - .3, 0, 1)
    return np.roll(a / 255., DROP, 0), np.roll(alpha, DROP, 0)


def star():
    cx, cy, a, b = STAR
    y, x = np.mgrid[0:N, 0:N].astype(float)
    x, y = np.abs(x - cx) / a, np.abs(y - cy - DROP) / b
    d = (x ** .5 + y ** .5)
    return np.clip(nd.gaussian_filter((d < 1).astype(float), 1.4), 0, 1), y


def master():
    y, x = np.mgrid[0:N, 0:N] / N
    top, low = np.array([28, 33, 70.]), np.array([12, 15, 40.])
    img = top + (low - top) * np.clip(y * 1.05, 0, 1)[..., None]
    img = np.clip(img * (1.1 - .26 * np.hypot(x - .5, y - .42))[..., None], 0, 255) / 255.
    book, m = cut_book()
    s, _ = star()
    gold = np.array([255, 212, 146]) / 255.
    glow = nd.gaussian_filter(s, 26) * .55 + nd.gaussian_filter(s, 80) * .5
    img = img + glow[..., None] * np.array([1., .66, .28]) * .62
    shadow = nd.shift(nd.gaussian_filter(m, 36), (46, 0), order=0)
    img = img * (1 - .6 * shadow[..., None])
    img = img * (1 - s[..., None]) + gold * s[..., None]
    return np.clip(img * (1 - m[..., None]) + book * m[..., None], 0, 1), np.maximum(s, m)


def rounded(im, n, radius=.225):
    im = im.resize((n * 4, n * 4), Image.LANCZOS).convert('RGBA')
    k = Image.new('L', im.size, 0)
    ImageDraw.Draw(k).rounded_rectangle((0, 0, n * 4 - 1, n * 4 - 1), n * 4 * radius, fill=255)
    im.putalpha(k)
    return im.resize((n, n), Image.LANCZOS)


if __name__ == '__main__':
    arr, _ = master()
    full = Image.fromarray((arr * 255 + .5).astype('uint8'))
    full.save(f'{HERE}/icon_2048_fullbleed.png')
    full.resize((512, 512), Image.LANCZOS).save(f'{HERE}/icon_512.png', optimize=True)
    # adaptive icon: 108 dp canvas, the drawing takes the same share as before
    side = int(N * 402 / 640)
    pad = np.zeros((N, N, 3))
    big = full.resize((side, side), Image.LANCZOS)
    e = np.asarray(big).astype(float)
    o = (N - side) // 2
    pad = np.pad(e, ((o, N - side - o), (o, N - side - o), (0, 0)), mode='edge')
    ys = np.linspace(0, 1, N)[:, None, None]
    col = np.concatenate([np.repeat(e[:1, :, :].mean(1, keepdims=True), o, 0), e[:, :8].mean(1, keepdims=True),
                          np.repeat(e[-1:, :, :].mean(1, keepdims=True), N - side - o, 0)], 0)
    flat = np.repeat(nd.gaussian_filter1d(col, 60, axis=0, mode='nearest'), N, 1)
    # fade from the drawing to the plain gradient so no edge shows
    yy, xx = np.mgrid[0:side, 0:side] / side - .5
    w = np.clip((.5 - np.maximum(np.abs(xx), np.abs(yy))) / .055, 0, 1)
    w = np.pad(w * w * (3 - 2 * w), ((o, N - side - o), (o, N - side - o)))[..., None]
    bg = Image.fromarray(np.clip(pad * w + flat * (1 - w) + .5, 0, 255).astype('uint8'))
    bg.resize((432, 432), Image.LANCZOS).save(f'{HERE}/ic_launcher_bg.png', optimize=True)
    if 'apply' in sys.argv:
        res = f'{ROOT}/android/app/src/main/res'
        bg.resize((432, 432), Image.LANCZOS).save(f'{res}/drawable-nodpi/ic_launcher_bg.png', optimize=True)
        rounded(full, 256).save(f'{res}/drawable-nodpi/tour_logo.png', optimize=True)
        for d, n in (('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)):
            rounded(full, n).save(f'{res}/mipmap-{d}/ic_launcher.png', optimize=True)
        rounded(full, 256).save(f'{ROOT}/web/icon.png', optimize=True)
