"""Reference and live scene side by side, and how far apart they are.

    python tools/efai_space/compare.py <output folder> <width> <height> <name> [<name> ...]        reads <name>.f32 and <name>_ultra.f32

Both go through the same film curve (the one of FILM in efspace.js, without bloom, grain and the darker corners). Left the reference,
right the live scene. Numbers: mean difference of the finished pictures (0 .. 255), the same after both were blurred by 2 points (so
only shapes and brightness count, not single grains), and the correlation of their brightness."""
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

def film(c, mono, ice):
    A = np.array([[0.842479, 0.0784336, 0.0792237], [0.0423283, 0.878469, 0.0791661], [0.0423756, 0.0784336, 0.879142]]); B = np.array([[1.19688, -0.0980209, -0.0990297], [-0.0528969, 1.1519, -0.0989612], [-0.0529716, -0.0980435, 1.15107]])
    c = np.maximum(c * (1.875 if mono else 1.25), 1e-7) @ A.T; c = np.clip((np.log2(c) + 12.47393) / 16.5, 0, 1); x2 = c * c; x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232; c = c @ B.T
    l = (c @ [0.2126, 0.7152, 0.0722])[..., None]; c = np.maximum(l + (c - l) * (1.22 if ice else 1.0 if mono else 1.32), 0) ** (1.78 if mono else 1.62); return np.clip(np.maximum(c - 0.0035, 0) * 1.0035, 0, 1)

out, w, h = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); rows = []
for name in sys.argv[4:]:
    mono, ice = 'mono' in name, 'blue' in name; a, b = (film(np.fromfile(f'{out}/{name}{e}.f32', np.float32).reshape(h, w, 3).astype(float), mono, ice) for e in ('', '_ultra')); d = lambda x, y: np.abs(x - y).mean() * 255
    g = lambda x: gaussian_filter(x, (2, 2, 0)); print(f'{name}: difference {d(a, b):.2f} of 255, shapes {d(g(a), g(b)):.2f}, correlation {np.corrcoef(a.mean(-1).ravel(), b.mean(-1).ravel())[0, 1]:.4f}, brightness {a.mean():.4f} / {b.mean():.4f}'); rows.append(np.concatenate([a, np.ones((h, 4, 3)) * 0.25, b], 1))
Image.fromarray((np.concatenate(rows, 1) * 255 + 0.5).astype(np.uint8)).save(f'{out}/compare.png')
