"""The held page: the phone's pull solved again on a fine sheet, for three papers. python hold.py path.json out.npz
Papers: grammage and bending stiffness. 80 g/m2 is the paper of the app (D measured value used in paper.py); the others follow
from D ~ thickness^3 and are estimates, not measurements."""
import sys, json, numpy as np
sys.argv = sys.argv[:1] + sys.argv[1:]
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import paper as P
from concurrent.futures import ThreadPoolExecutor
os.environ.setdefault('OMP_NUM_THREADS', '2')
PAPERS = {'light_60g': (60, 2.1e-4), 'book_80g': (80, 5e-4), 'thick_160g': (160, 4.0e-3), 'stiff_300g': (300, 2.6e-2)}
J = json.load(open(sys.argv[1])); h = J['h']; NX, NY = 20, 24
def solve(paper, case):
    g, D = PAPERS[paper]; gamma = 9.81 * g / 1000 * 0.147 ** 3 / D; c = J['cases'][case]; s = P.Sheet(nx=NX, ny=NY, h=h, dt=1 / 480, gamma=gamma)
    fl = lambda x: P.rest_curve(np.clip(x, -1, 1), h); xs = np.linspace(0, 1, 4001); L = np.concatenate([[0], np.cumsum(np.hypot(np.diff(xs), np.diff(P.rest_curve(xs, h))))]); xr = np.interp(s.u, L, xs)
    s.x[:, 0] = np.repeat(xr, NY + 1); s.x[:, 1] = np.tile(s.v, NX + 1); s.x[:, 2] = fl(s.x[:, 0]); spine = [s.id(0, j) for j in range(NY + 1)]; sg = s.x[spine].copy()
    i, j = round(c['u'] * NX), round(c['v'] * NY); start = s.x[s.id(i, j)].copy(); s.pin(spine + [s.id(i, j)], k=2.0e7)
    F = [s.x.copy()]; prev = start; h0 = np.array(c['hand'][0]); shift = start - h0
    for k, w in enumerate(c['hand']):
        w = np.array(w) + shift * (1 - k / len(c['hand']))
        for q in range(4): s.step(np.vstack([sg, prev + (w - prev) * (q + 1) / 4]), fl, iters=30)
        prev = w
        if k % 4 == 3: F.append(s.x.copy())
    return np.array(F)
if __name__ == '__main__':
    jobs = [(p, c) for p in PAPERS for c in J['cases']]
    with ThreadPoolExecutor(4) as ex: R = list(ex.map(lambda a: solve(*a), jobs))
    out = {}
    for (p, c), F in zip(jobs, R):
        out[p + '__' + c] = F
        if p == 'book_80g':
            S = np.array(J['cases'][c]['shape']).reshape(-1, J['nx'] + 1, J['ny'] + 1, 3); f = F[1:].reshape(-1, NX + 1, NY + 1, 3)
            fi = f[:, ::2]; yy = np.linspace(0, 1, NY + 1); y2 = np.linspace(0, 1, J['ny'] + 1); g = np.stack([[[np.interp(y2, yy, fi[t, a, :, m]) for a in range(fi.shape[1])] for t in range(len(fi))] for m in range(3)], -1)
            d = np.linalg.norm(g - S, axis=-1); print('%s: phone against fine sheet, mean %.1f %%, 95th percentile %.1f %%, largest %.1f %% of the page width' % (c, 100 * d.mean(), 100 * np.percentile(d, 95), 100 * d.max()))
    np.savez_compressed(sys.argv[2], h=h, nx=NX, ny=NY, **out); print('solved', len(jobs))
