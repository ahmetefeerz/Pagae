"""Render real PDF pages from the test fixtures into PNG textures for the Blender book (page_01.png ...).
Usage: uv run --with pymupdf python make_page_textures.py <pdf> <outdir> [height_px]"""
import sys, os
import pymupdf
pdf, out = sys.argv[1], sys.argv[2]
h = int(sys.argv[3]) if len(sys.argv) > 3 else 1600
os.makedirs(out, exist_ok=True)
doc = pymupdf.open(pdf)
for i, page in enumerate(doc):
    z = h / page.rect.height
    page.get_pixmap(matrix=pymupdf.Matrix(z, z), alpha=False).save(os.path.join(out, f"page_{i + 1:02d}.png"))
    print("page", i + 1, round(page.rect.width * z), "x", h)
