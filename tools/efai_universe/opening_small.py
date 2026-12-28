"""The opening film for weak phones: 540 x 1168, 30 pictures a second, each the mean of two of the large film (so the motion blur stays whole).

    python tools/efai_universe/opening_small.py FRAMES_DIR SMALL_DIR"""
import glob, os, sys
import numpy as np
from PIL import Image

src, out = sys.argv[1:3]
os.makedirs(out, exist_ok=True)
files = sorted(glob.glob(os.path.join(src, '*.png')))
small = lambda f: np.asarray(Image.open(f).convert('RGB').resize((540, 1168), Image.LANCZOS), np.float32)
for i in range(0, len(files) - 1, 2):
    Image.fromarray(((small(files[i]) + small(files[i + 1])) / 2 + 0.5).astype('uint8')).save(os.path.join(out, f'{i // 2 + 1:04d}.png'), compress_level=1)
