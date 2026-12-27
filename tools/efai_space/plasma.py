"""Plasma of the disk behind Efai: four maps in one picture, made by letting a shearing, swirling flow carry ink.

    python tools/efai_space/plasma.py <output folder> [width]        -> plasma.png; as lossy WebP it is web/assets/efai/space.webp

x = azimuth (wraps round), y = log of the radius from 1.2 M to 42 M. Everything here is art made with physics in mind: the shear is
that of matter on Kepler orbits, the swirls are divergence-free (curl) noise, but it is not the result of a plasma simulation.
  R  clouds: where there is matter at all (evened out: the value is the share of the map that is darker)
  G  threads: thin bright filaments
  B  grain: fine structure inside a cloud
  A  height: how far above or below the middle a cloud sits"""
import sys, numpy as np
from scipy import ndimage as nd
from PIL import Image

out, W = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 2048
H = W // 2; LY = np.log(42 / 1.2); LX = 2 * np.pi; rng = np.random.default_rng(20261227)
ky, kx = np.meshgrid(np.fft.fftfreq(2 * H, LY / H) * 2 * np.pi, np.fft.rfftfreq(W, LX / W) * 2 * np.pi, indexing='ij'); k = np.hypot(kx, ky)

def noise(lo, hi, slope=1.6, squeeze=1.0):
    """random field with detail between the wave numbers lo and hi; squeeze > 1 draws it out along the azimuth"""
    q = np.hypot(kx * squeeze, ky); amp = np.where((q > lo) & (q < hi), np.maximum(q, 1e-3) ** -slope, 0) * np.exp(-(q / hi) ** 4)
    f = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((2 * H, W))) * amp, s=(2 * H, W))[:H]; return (f - f.mean()) / f.std()

def even(f): r = np.empty(f.size, np.float32); r[np.argsort(f, axis=None)] = np.linspace(0, 1, f.size, dtype=np.float32); return r.reshape(f.shape)

yy, xx = np.meshgrid(np.arange(H, dtype=np.float32), np.arange(W, dtype=np.float32), indexing='ij'); PX = W / LX
def carry(f, vx, vy, dt, n, feed=None, rate=0.0):
    for i in range(n):
        x, y = xx - vx * dt * PX, np.clip(yy - vy * dt * PX, 0, H - 1)
        f = nd.map_coordinates(np.pad(f, ((0, 0), (3, 3)), mode='wrap'), [y, (x % W) + 3], order=1, mode='nearest')
        if feed is not None: f = f * (1 - rate) + feed * rate
    return (f - f.mean()) / f.std()

def swirl(lo, hi, amp):
    p = noise(lo, hi, 2.2); dy, dx = np.gradient(p, 1 / PX); s = np.hypot(dx, dy).std(); return dy / s * amp, -dx / s * amp

lr = yy / H * LY; shear = -(lr - LY / 2) * 1.5   # trailing: the inside runs ahead (sign: the texture turns towards +x)
v1, v2 = swirl(1.5, 9, 0.16), swirl(6, 40, 0.07); vx, vy = v1[0] + v2[0], v1[1] + v2[1]
base = noise(1.2, 14, 1.7); clouds = carry(base, vx + shear * 0.55, vy, 0.05, 18)
ink = noise(3, 60, 1.15, 0.45); thr = carry(ink, vx * 1.5 + shear * 0.75, vy * 1.5, 0.04, 34, ink, 0.015)
ink2 = noise(9, 160, 1.05, 0.5); thr2 = carry(ink2, vx * 1.3 + shear * 0.7, vy * 1.3, 0.03, 22, ink2, 0.02)
grain = carry(noise(14, 300, 1.0, 0.6), vx + shear * 0.6, vy, 0.03, 14); height = carry(noise(1.0, 10, 1.9), vx + shear * 0.4, vy, 0.05, 12)
line = lambda f, w: np.exp(-(f / w) ** 2)                                     # where the ink changes sign: threads
patch = even(nd.gaussian_filter(noise(2.0, 12, 1.5), 2, mode=('nearest', 'wrap'))); threads = line(thr, 0.13) * np.clip(patch * 1.6 - 0.35, 0, 1) + 0.75 * line(thr2, 0.11) * np.clip(1.35 - patch * 1.7, 0, 1)
threads = nd.gaussian_filter(threads, 0.6 * W / 2048, mode=('nearest', 'wrap')); threads /= np.percentile(threads, 99.7)
g = 0.5 + 0.19 * (0.62 * grain + 0.55 * thr2); h = 0.5 + 0.17 * height
im = np.stack([even(clouds + 0.22 * grain + 0.25 * thr), np.clip(threads, 0, 1), np.clip(g, 0, 1), np.clip(h, 0, 1)], -1)
im = (im * 255 + 0.5).astype(np.uint8); Image.fromarray(im, 'RGBA').save(f'{out}/plasma.png')
for i, c in enumerate('rgba'): Image.fromarray(im[..., i]).save(f'{out}/view_{c}.png')
