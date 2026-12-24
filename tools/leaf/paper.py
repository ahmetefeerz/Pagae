"""A real leaf of a book, simulated: 80 g/m2 paper bound at the spine, lifted by a hand, let go, falling onto the other block.

Runs inside Blender (blender -b -P paper.py -- key=value ...) or any Python with numpy. Blender's own cloth solver blows up at
the stiffness of paper, so the sheet is solved here with projective dynamics: edges keep their length, bending is the thin
plate energy with the bending stiffness of real paper, gravity, air drag and the air squeezed out under a landing sheet.

Units: the page is 1 wide (0.147 m), time in seconds, mass per area 1 (0.08 kg/m2). So g = 9.81 / 0.147 and the bending
stiffness follows from G = w L^3 / D = 4.99 (D = 5e-4 N m). `test=1` checks a clamped sheet against the exact elastica."""
import sys, math
import numpy as np

ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
A = dict(a.split('=', 1) for a in ARGV if '=' in a)
G_REAL = 9.81 / 0.147
GAMMA = 0.785 * 0.147 ** 3 / 5e-4
BEND = 0.062                      # height of the crest of a resting page, in page heights (engine.js: bend)


def rest_curve(x, h):
    """height of a resting page at distance x from the spine (page widths), page height h (page widths); as in the shaders"""
    d = np.abs(x) / h; o = np.clip((1 - np.abs(x)) / h, 0, None)
    return h * BEND * ((1 - np.exp(-d / 0.07)) - 0.9 * d * d - 0.42 * np.exp(-o / 0.04))


class Sheet:
    def __init__(s, nx=22, ny=26, h=1 / 0.7, dt=1 / 960, gamma=GAMMA, inertia=1.5):
        s.nx, s.ny, s.h, s.dt = nx, ny, h, dt
        u = np.linspace(0, 1, nx + 1); v = np.linspace(0, h, ny + 1); s.id = lambda i, j: i * (ny + 1) + j; s.N = (nx + 1) * (ny + 1)
        dx, dy = 1 / nx, h / ny; s.u, s.v = u, v
        w1 = np.ones(nx + 1); w1[[0, -1]] = .5; w2 = np.ones(ny + 1); w2[[0, -1]] = .5; s.area = (w1[:, None] * w2[None] * dx * dy).ravel()
        s.mass = s.area * inertia       # the air that moves with the sheet adds to its inertia, not to its weight
        e = []
        for i in range(nx + 1):
            for j in range(ny + 1):
                if i < nx: e.append((s.id(i, j), s.id(i + 1, j), dx))
                if j < ny: e.append((s.id(i, j), s.id(i, j + 1), dy))
                if i < nx and j < ny: q = math.hypot(dx, dy); e += [(s.id(i, j), s.id(i + 1, j + 1), q), (s.id(i + 1, j), s.id(i, j + 1), q)]
        s.a = np.array([k[0] for k in e]); s.b = np.array([k[1] for k in e]); s.l = np.array([k[2] for k in e]); s.k = 6.0e4
        D = G_REAL / gamma; K = np.zeros((s.N, s.N))   # thin plate: D/2 (w_xx + w_yy)^2 + D (1 - nu)(w_xy^2 - w_xx w_yy), nu 0.3
        rows = []
        for i in range(nx + 1):
            for j in range(ny + 1):
                ar = s.area[s.id(i, j)]; xx = np.zeros(s.N); yy = np.zeros(s.N)
                if 0 < i < nx: xx[[s.id(i - 1, j), s.id(i, j), s.id(i + 1, j)]] = np.array([1, -2, 1]) / dx ** 2
                if 0 < j < ny: yy[[s.id(i, j - 1), s.id(i, j), s.id(i, j + 1)]] = np.array([1, -2, 1]) / dy ** 2
                K += D * ar * (np.outer(xx, xx) + np.outer(yy, yy) + 0.3 * (np.outer(xx, yy) + np.outer(yy, xx)))
        for i in range(nx):
            for j in range(ny):
                xy = np.zeros(s.N); xy[[s.id(i, j), s.id(i + 1, j), s.id(i, j + 1), s.id(i + 1, j + 1)]] = np.array([1, -1, -1, 1]) / (dx * dy)
                K += D * dx * dy * 2 * 0.7 * np.outer(xy, xy)
        s.K = K; Lp = np.zeros((s.N, s.N)); np.add.at(Lp, (s.a, s.a), s.k); np.add.at(Lp, (s.b, s.b), s.k); np.add.at(Lp, (s.a, s.b), -s.k); np.add.at(Lp, (s.b, s.a), -s.k); s.Lp = Lp
        s.x = np.zeros((s.N, 3)); s.vel = np.zeros((s.N, 3)); s.pins = {}

    def pin(s, ids, k=2.0e5):
        s.pid = np.array(ids, int); s.pk = k; M = np.diag(s.mass / s.dt ** 2) + s.K + s.Lp + 0.0
        M[s.pid, s.pid] += k; s.inv = np.linalg.inv(M)

    def normals(s):
        P = s.x.reshape(s.nx + 1, s.ny + 1, 3); a = np.gradient(P, axis=0); b = np.gradient(P, axis=1); n = np.cross(a, b); return (n / np.linalg.norm(n, axis=2, keepdims=True)).reshape(-1, 3)

    def step(s, goal, floor=None, drag=1.8, iters=14, damp=0.0):
        n = s.normals(); vn = (s.vel * n).sum(1); c = drag * np.abs(vn)
        if floor is not None: gap = np.clip(s.x[:, 2] - floor(s.x[:, 0]), 0, None); c = c * (1 + 0.10 / (gap + 0.03)) ** 1.5 * 1.0
        f = np.minimum(c * s.dt / 1.5, 0.9); v = s.vel - n * (vn * f)[:, None]
        v[:, 2] -= G_REAL * s.dt * (s.area / s.mass); v *= 1 - damp * s.dt
        y = s.x + v * s.dt; q = y.copy(); rhs0 = y * (s.mass / s.dt ** 2)[:, None]; rhs0[s.pid] += s.pk * goal
        for _ in range(iters):
            d = q[s.b] - q[s.a]; d *= (s.l / np.linalg.norm(d, axis=1))[:, None] * s.k; r = rhs0.copy(); np.add.at(r, s.b, d); np.add.at(r, s.a, -d); q = s.inv @ r
            if floor is not None: z = floor(q[:, 0]); q[:, 2] = np.maximum(q[:, 2], z)
        s.vel = (q - s.x) / s.dt; s.x = q
        if floor is not None:                       # a sheet that touches the block stays on it and does not slide freely
            t = q[:, 2] <= floor(q[:, 0]) + 1e-5; s.vel[t] *= [0.6, 0.6, 0.0]


def elastica(G, n=800):
    lo, hi = -20., 0.
    def run(k, full=False):
        th = x = z = 0.; ds = 1 / n
        for i in range(n):
            th += ds * k; k += ds * G * (1 - i * ds) * math.cos(th); x += ds * math.cos(th); z += ds * math.sin(th)
        return (x, z) if full else k
    for _ in range(50): m = (lo + hi) / 2; lo, hi = (lo, m) if run(m) > 0 else (m, hi)
    return run(m, True)


def clamp_test():
    s = Sheet(nx=20, ny=8, h=0.4, dt=1 / 240); s.x[:, 0] = np.repeat(s.u, s.ny + 1); s.x[:, 1] = np.tile(s.v, s.nx + 1); ids = [s.id(i, j) for i in (0, 1) for j in range(s.ny + 1)]; s.pin(ids); g = s.x[ids].copy()
    for _ in range(700): s.step(g, drag=0, damp=9, iters=20)
    L = 1 - s.u[1]; k = s.x[s.id(s.nx, s.ny // 2)]; ex = elastica(GAMMA * L ** 3)
    print('LEAF clamped sheet: tip %.3f %.3f, exact %.3f %.3f' % ((k[0] - s.u[1]) / L, k[2] / L, *ex), flush=True)


def turn():
    v0 = float(A.get('v', .88)); T = float(A.get('T', .62)); rel = float(A.get('rel', .62)); h = 1 / float(A.get('aspect', .7)); lead = float(A.get('bow', .10))
    s = Sheet(h=h); fl = lambda x: rest_curve(np.clip(x, -1, 1), h)
    xs = np.linspace(0, 1.0, 4001); L = np.concatenate([[0], np.cumsum(np.hypot(np.diff(xs), np.diff(rest_curve(xs, h))))]); xr = np.interp(s.u, L, xs)
    s.x[:, 0] = np.repeat(xr, s.ny + 1); s.x[:, 1] = np.tile(s.v, s.nx + 1); s.x[:, 2] = fl(s.x[:, 0]); spine = [s.id(0, j) for j in range(s.ny + 1)]; sg = s.x[spine].copy()
    jg = int(round(v0 * s.ny)); hand = [s.id(s.nx, j) for j in range(max(0, jg - 1), min(s.ny, jg + 1) + 1)]; hg = s.x[hand].copy(); s.pin(spine + hand)
    mj = lambda u: u * u * u * (10 - 15 * u + 6 * u * u); F = [s.x.copy()]; total = T + float(A.get('fall', .55)); steps = int(total / s.dt); every = 8; let = None
    for n in range(1, steps + 1):
        t = n * s.dt; k = mj(min(1, t / T)); th = k * math.pi * .97
        if let is None and k >= rel: let = t; s.pin(spine)
        if let is None:
            R = xr[-1] * (1 - lead * math.sin(th)); g = hg.copy(); g[:, 0] = R * math.cos(th); g[:, 2] = hg[:, 2] * math.cos(th / 2) ** 2 + R * math.sin(th); g[:, 1] -= .06 * h * math.sin(th) * np.sign(v0 - .5) * (abs(v0 - .5) > .1); s.step(np.vstack([sg, g]), fl)
        else: s.step(sg, fl)
        if n % every == 0: F.append(s.x.copy())
    F = np.array(F).reshape(-1, s.nx + 1, s.ny + 1, 3); F[..., 1] /= h; t = np.arange(len(F)) * s.dt * every
    ln = np.linalg.norm(np.diff(F * [1, h, 1], axis=1), axis=3).sum(1); e = F[:, -1]; print('LEAF %s: %d frames, let go at %.2f s, length %.4f..%.4f, edge at the end x %.3f z %.3f' % (A.get('name', 'turn'), len(F), let or -1, ln.min(), ln.max(), e[-1, :, 0].mean(), e[-1, :, 2].mean()), flush=True)
    np.savez_compressed(A['out'], F=F, t=t, let=let or -1, h=h)


if __name__ == '__main__':
    clamp_test() if A.get('test') else turn()
