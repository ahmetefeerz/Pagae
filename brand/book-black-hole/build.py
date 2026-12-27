"""Old Pagae book with the EFAI black hole in place of the star.

python build.py [size]          every variant, default 2048
python build.py [size] <name>   one variant
"""
import os
import pickle
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = os.path.dirname(os.path.abspath(__file__))
OLD = os.path.join(HERE, '..', 'old', 'web', 'icon_2048_fullbleed.png')
N = int(sys.argv[1]) if len(sys.argv) > 1 else 2048
K = N / 2048
R_IN, R_OUT = 2.45, 7.6          # disk edges in Schwarzschild radii
ELEV, ROLL = np.radians(10.5), np.radians(-9)
HALF = 8.2                       # half width of the picture, same unit

PAL = {
    'blue': [(0, (8, 22, 120)), (.3, (24, 78, 226)), (.62, (84, 172, 255)), (1, (232, 246, 255))],
    'amber': [(0, (110, 34, 6)), (.35, (226, 110, 26)), (.65, (255, 190, 98)), (1, (255, 247, 226))],
}


def trace(w=1500, h=940, steps=420):
    """Light paths around the hole. Returns the disk crossings and the captured rays."""
    s = 2 * HALF / w
    x, y = np.meshgrid((np.arange(w) - w / 2 + .5) * s, (h / 2 - np.arange(h) - .5) * s)
    x, y = x * np.cos(ROLL) + y * np.sin(ROLL), -x * np.sin(ROLL) + y * np.cos(ROLL)
    D = 24.0
    fwd = np.array([0, np.cos(ELEV), -np.sin(ELEV)])
    up = np.array([0, np.sin(ELEV), np.cos(ELEV)])
    p = (-D * fwd)[None, :] + x.reshape(-1, 1) * np.array([1., 0, 0]) + y.reshape(-1, 1) * up
    v = np.repeat(fwd[None, :], p.shape[0], 0)
    h2 = (np.cross(p, v) ** 2).sum(1)
    n = p.shape[0]
    alive = np.arange(n)
    caught = np.zeros(n, bool)
    hits = []
    near = np.full(n, 99.)
    acc = lambda q, k: -1.5 * k[:, None] * q / ((q * q).sum(1) ** 2.5)[:, None]
    for _ in range(steps):
        q, u, k = p[alive], v[alive], h2[alive]
        r = np.sqrt((q * q).sum(1))
        dt = np.clip(.09 * r, .02, 1.2)[:, None]
        a = acc(q, k)
        qm, um = q + u * dt / 2, u + a * dt / 2
        q2, u2 = q + um * dt, u + acc(qm, k) * dt
        cross = q[:, 2] * q2[:, 2] < 0
        if cross.any():
            f = (q[cross, 2] / (q[cross, 2] - q2[cross, 2]))[:, None]
            c = q[cross] + (q2[cross] - q[cross]) * f
            rr = np.hypot(c[:, 0], c[:, 1])
            ok = (rr > R_IN * .9) & (rr < R_OUT * 1.05)
            hits.append((alive[cross][ok], rr[ok], np.arctan2(c[ok, 1], c[ok, 0])))
        p[alive], v[alive] = q2, u2
        r2 = np.sqrt((q2 * q2).sum(1))
        near[alive] = np.minimum(near[alive], r2)
        dead = r2 < 1.02
        caught[alive[dead]] = True
        out = (r2 > D + 2) & ((q2 * u2).sum(1) > 0)
        alive = alive[~(dead | out)]
        if not len(alive):
            break
    caught[alive] = True
    return w, h, hits, caught, near


def shade(tr, pal, streaks=.2):
    w, h, hits, caught, near = tr
    rng = np.random.default_rng(7)
    rings = nd.gaussian_filter1d(rng.standard_normal(4000), 9)
    rings = rings / rings.std()
    col, tra = np.zeros((w * h, 3)), np.ones(w * h)
    ks = np.array([k for k, _ in PAL[pal]])
    cs = np.array([c for _, c in PAL[pal]]) / 255.
    for idx, r, ph in hits:
        t = np.clip((r - R_IN) / (R_OUT - R_IN), 0, 1)
        edge = np.clip((r - R_IN * .94) / .3, 0, 1) * np.clip((R_OUT - r) / 3.6, 0, 1) ** 1.5
        rr = r + .12 * np.sin(ph * 2 + 1) + .05 * ph
        st = 1 + streaks * np.interp((rr * 420) % 3999, np.arange(4000), rings) * .5
        beam = 1 + .32 * -np.cos(ph)
        heat = np.clip((1 - t) ** 1.25 * beam * st, 0, 1)
        c = np.stack([np.interp(heat, ks, cs[:, i]) for i in range(3)], 1)
        a = np.clip(edge * (.45 + .75 * heat), 0, .97)
        col[idx] += (tra[idx] * a)[:, None] * c * (.75 + .5 * heat)[:, None]
        tra[idx] *= 1 - a
    # thin photon ring at the edge of the shadow
    ring = np.exp(-((near - 1.5) / .035) ** 2) * ~caught
    col += (tra * ring)[:, None] * cs[-1]
    # the gap between the shadow and the disk is dark, not see-through
    gap = np.clip((near - 1.5) / 1.1, 0, 1)
    alpha = 1 - tra * ~caught * (.12 + .88 * gap)
    return np.dstack([col.reshape(h, w, 3), alpha.reshape(h, w)])


def cut_book():
    a = np.asarray(Image.open(OLD).convert('RGB').resize((N, N), Image.LANCZOS)).astype(float)
    m = a[..., 0] > 46
    lab, _ = nd.label(m)
    size = np.bincount(lab.ravel())
    size[0] = 0
    m = nd.binary_fill_holes(lab == size.argmax())
    m = nd.binary_opening(m, iterations=max(1, round(2 * K)))
    core = nd.binary_erosion(m, iterations=max(2, round(5 * K)))
    i = nd.distance_transform_edt(~core, return_distances=False, return_indices=True)
    a = np.where(core[..., None], a, a[i[0], i[1]])
    return a / 255., np.clip(nd.gaussian_filter(m.astype(float), 1.8 * K) * 1.5 - .4, 0, 1)


def background():
    y, x = np.mgrid[0:N, 0:N] / N
    top, low = np.array([25, 30, 64]), np.array([10, 12, 33])
    g = (top + (low - top) * np.clip(y * 1.05, 0, 1)[..., None])
    g = g * (1.12 - .3 * np.hypot(x - .5, y - .42))[..., None]
    g += np.random.default_rng(1).normal(0, .6, (N, N, 1))     # hides banding
    return np.clip(g, 0, 255) / 255.


def place(img, hole, cx, cy, width, glow):
    k = width / hole.shape[1]
    s = np.clip(nd.zoom(hole, (k, k, 1), order=1), 0, None)
    H, W = s.shape[:2]
    lay = np.zeros((N, N, 4))
    x0, y0 = int(cx - W / 2), int(cy - H / 2)
    sx, sy = max(0, -x0), max(0, -y0)
    ex, ey = min(W, N - x0), min(H, N - y0)
    lay[y0 + sy:y0 + ey, x0 + sx:x0 + ex] = s[sy:ey, sx:ex]
    out = img * (1 - np.clip(lay[..., 3:], 0, 1)) + lay[..., :3]
    for sig, g in ((width * .02, .30), (width * .075, .38)):
        b = np.stack([nd.gaussian_filter(lay[..., i], sig) for i in range(3)], 2)
        keep = 1 - .85 * nd.gaussian_filter((lay[..., 3] > .98) & (lay[..., :3].sum(2) < .03), 3, output=float)
        out += b * g * glow * keep[..., None]
    return np.clip(out, 0, 1)


def compose(hole, cx, cy, width, glow, tint):
    cx, cy, width = cx * K, cy * K, width * K
    cy += DROP * K
    book, m = cut_book()
    d = round(DROP * K)
    book, m = np.roll(book, d, 0), np.roll(m, d, 0)
    img = place(background(), hole, cx, cy, width, glow)
    sh = nd.shift(nd.gaussian_filter(m, 34 * K), (42 * K, 0), order=0)
    img = img * (1 - .62 * sh[..., None])
    # light of the hole on the paper, fading with distance
    y, x = np.mgrid[0:N, 0:N]
    fall = np.exp(-(np.hypot(x - cx, y - cy) / (width * .62)) ** 2)[..., None]
    lit = np.clip(book * (1 + fall * (np.array(tint) - 1)), 0, 1)
    return img * (1 - m[..., None]) + lit * m[..., None]


DROP = 90        # the drawing sits this much lower than in the old icon
VARIANTS = {     # palette, centre x, y, width (2048 px grid), glow, light on the paper
    'a-blue-small': ('blue', 690, 500, 1080, 1.0, (.97, .99, 1.03)),
    'b-amber-small': ('amber', 690, 500, 1080, .85, (1.05, .99, .90)),
    'c-blue-rise': ('blue', 850, 590, 1800, 1.0, (.97, .99, 1.03)),
    'd-amber-rise': ('amber', 850, 590, 1800, .8, (1.05, .99, .88)),
}

if __name__ == '__main__':
    names = sys.argv[2:] or list(VARIANTS)
    cache = os.path.join(HERE, 'trace.pkl')
    if os.path.exists(cache):
        with open(cache, 'rb') as f:
            tr = pickle.load(f)
    else:
        tr = trace()
        with open(cache, 'wb') as f:
            pickle.dump(tr, f)
    for name in names:
        if name == 'trace':
            continue
        pal, *rest = VARIANTS[name]
        im = compose(shade(tr, pal), *rest)
        Image.fromarray((im * 255 + .5).astype('uint8')).save(f'{HERE}/icon-{name}.png')
