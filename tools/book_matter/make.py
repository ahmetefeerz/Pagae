"""The two relief maps of the 3D reader: paper fibres and leather grain. Tileable, grey, made from nothing but numbers.

    python tools/book_matter/make.py [OUT_DIR]          (numpy, Pillow; about ten seconds)

paper.webp    512 x 512: a few thousand curved fibres pressed into a felt, over the slow clouds of the pulp
leather.webp  512 x 512: grain cells (two sizes of Voronoi cells in one warped space), the creases between them, pores

Both are heights, not colours: web/js/bookmatter.js turns them into light, so they can never tint or blur what is printed."""
import os, sys
import numpy as np
from PIL import Image

N = 512
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', '..', 'web', 'assets', 'book')
fy, fx = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N, indexing='ij')
fr = np.hypot(fx, fy)


def band(seed, centre, width):
    """noise that repeats at the borders, with waves of about `centre` per tile"""
    r = np.random.default_rng(seed).standard_normal((N, N))
    f = np.fft.fft2(r) * np.exp(-((np.log(fr + 1e-6) - np.log(centre)) / width) ** 2)
    f[0, 0] = 0
    v = np.real(np.fft.ifft2(f))
    return v / v.std()


def blur(a, s):
    return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * fr / N * s) ** 2)))


def level(a, lo=0.4, hi=99.6):
    a0, a1 = np.percentile(a, [lo, hi])
    return np.clip((a - a0) / (a1 - a0), 0, 1)


def paper():
    r = np.random.default_rng(7)
    felt = np.zeros((N, N))
    for _ in range(5200):
        x, y, a = r.uniform(0, N), r.uniform(0, N), r.normal(0, 0.95)          # the wire of the machine lines fibres up a little
        steps, bend, w = int(r.uniform(26, 90)), r.normal(0, 0.028), r.uniform(0.35, 1.0)
        t = np.arange(steps)
        ang = a + bend * t
        xs, ys = x + np.cumsum(np.cos(ang)), y + np.cumsum(np.sin(ang))
        h = w * np.sin(np.pi * (t + 0.5) / steps) ** 0.5
        np.add.at(felt, (ys.astype(int) % N, xs.astype(int) % N), h)
    felt = blur(felt, 0.9) - blur(felt, 14)
    felt /= felt.std()
    return level(felt + 0.55 * band(3, 9, 0.6) + 0.35 * band(4, 90, 0.4))


def cells(seed, n, wx, wy):
    """nearest and second nearest of n points on the torus, for every (warped) pixel"""
    g = int(np.sqrt(n))
    r = np.random.default_rng(seed)
    p = (np.stack(np.meshgrid(np.arange(g), np.arange(g), indexing='ij'), -1) + 0.5 + r.uniform(-0.46, 0.46, (g, g, 2))) / g * N
    gy, gx = np.mgrid[0:N, 0:N].astype(float)
    gx, gy = (gx + wx) % N, (gy + wy) % N
    cy, cx = (gy / N * g).astype(int), (gx / N * g).astype(int)
    d1, d2 = np.full((N, N), 1e9), np.full((N, N), 1e9)
    for j in (-2, -1, 0, 1, 2):
        for i in (-2, -1, 0, 1, 2):
            q = p[(cy + j) % g, (cx + i) % g]
            dy, dx = np.abs(gy - q[..., 0]), np.abs(gx - q[..., 1])
            d = np.hypot(np.minimum(dy, N - dy), np.minimum(dx, N - dx))
            near = d < d1
            d2 = np.where(near, d1, np.minimum(d2, d))
            d1 = np.where(near, d, d1)
    return d1 / N * g, d2 / N * g


def leather():
    wx, wy = 5.0 * band(11, 7, 0.5) + 1.6 * band(12, 30, 0.5), 5.0 * band(13, 7, 0.5) + 1.6 * band(14, 30, 0.5)
    out = np.zeros((N, N))
    for seed, n, k in ((21, 26 ** 2, 1.0), (22, 52 ** 2, 0.42)):
        a, b = cells(seed, n, wx, wy)
        out += k * (np.clip((b - a) / 0.34, 0, 1) ** 0.6 - 0.35 * a ** 2)     # a pillow with a crease around it
    pores = np.clip(band(31, 120, 0.3) - 1.9, 0, None)
    return level(blur(out, 0.9) + 0.10 * band(32, 5, 0.6) + 0.05 * band(33, 150, 0.4) - 0.22 * blur(pores, 0.8))


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, make, q in (('paper', paper, 80), ('leather', leather, 82)):
        path = os.path.join(OUT, name + '.webp')
        Image.fromarray((make() * 255 + 0.5).astype(np.uint8)).save(path, quality=q, method=6)
        print(name, os.path.getsize(path))
