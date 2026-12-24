# Extracts the few glyph outlines used by wordmarks from installed OFL fonts into glyphs.json (y down, 1000 units per em).
#   Inter SemiBold            - SIL OFL 1.1 (The Inter Project Authors)
#   Linux Libertine G Display - dual licence GPL + SIL OFL 1.1, used here under the OFL (Philipp H. Poll)
import json, os, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
DIRS = ["C:/Windows/Fonts/", os.environ.get("LOCALAPPDATA", "") + "/Microsoft/Windows/Fonts/"]
def font(n): return TTFont(next(d + n for d in DIRS if os.path.exists(d + n)))
out = {}
for key, fn, chars in [("inter", "Inter-SemiBold.ttf", "Page"), ("libertine", "LinLibertine_DR_G.ttf", "PAGEage")]:
    f = font(fn); gs = f.getGlyphSet(); cm = f.getBestCmap(); k = 1000 / f["head"].unitsPerEm; out[key] = {}
    for c in chars:
        g = cm[ord(c)]; p = SVGPathPen(gs, ntos=lambda v: ("%.1f" % v).rstrip("0").rstrip(".")); gs[g].draw(TransformPen(p, (k, 0, 0, -k, 0, 0)))
        out[key][c] = [p.getCommands(), round(gs[g].width * k, 1)]
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "glyphs.json"), "w"), indent=0)
print({k: list(v) for k, v in out.items()})
