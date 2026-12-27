"""Human trunk and head with separate organs. Units are centimetres; +x is the body's own left (the viewer's right), -y is the front.
blender -b --factory-startup -P anatomy.py -- [test|glb|stills|film]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
scene = reset(); FAST = 'fast' in ARGS; q = 1.5 if FAST else 1.0
M = {k: mat(k, v[0], **v[1]) for k, v in dict(
    bone=('#efe3c8', dict(rough=0.55, sss=0.1)), cart=('#b9cdd6', dict(rough=0.35)), skin=('#e8b594', dict(rough=0.45, alpha=0.2)), lung=('#e59a94', dict(rough=0.42, sss=0.15)), heart=('#a8262a', dict(rough=0.28, coat=0.5, sss=0.1)),
    artery=('#d23a33', dict(rough=0.3, coat=0.4)), vein=('#3f63b0', dict(rough=0.3, coat=0.4)), liver=('#7f2b22', dict(rough=0.25, coat=0.6)), gall=('#5f8f3a', dict(rough=0.25, coat=0.6)), stomach=('#e2907c', dict(rough=0.32, coat=0.4)), gut=('#e8a48c', dict(rough=0.34, coat=0.35)), colon=('#c9766a', dict(rough=0.36, coat=0.35)),
    kidney=('#8e3a30', dict(rough=0.28, coat=0.5)), spleen=('#6d2740', dict(rough=0.3, coat=0.5)), pancreas=('#e6bd78', dict(rough=0.4)), dia=('#b5564c', dict(rough=0.45, double=True)), airway=('#cfe0e2', dict(rough=0.35)), bladder=('#d9a86a', dict(rough=0.35, coat=0.3)), brain=('#e2b1ae', dict(rough=0.35, coat=0.35))).items()}
for k, m in M.items():
    if k != 'skin': wire_tint(m)
parts = {}
def keep(name, objs, piv=None, **t):
    for o, m in objs: put(o, M[m]) if m else None
    o = join(name, [x[0] for x in objs]); tint(o, samples=10 if FAST else 24, **t)
    if piv: pivot(o, piv)
    parts[name] = o; print('PART', name, count(o), flush=True); return o

# ---- the spine: a curve, and one vertebra on every step ---------------------------------------------------------------------------------
SP = [(8, 7.2), (14, 4.6), (20, 3.6), (26, 4.6), (34, 7.0), (42, 8.0), (50, 6.6), (56, 4.2), (62, 3.0), (69, 3.6)]
def spy(z): zs, ys = zip(*SP); p = spline([(0, y, zz) for zz, y in SP], 10); return float(np.interp(z, [a[2] for a in p], [a[1] for a in p]))
VZ = [12.4, 16.2, 19.9, 23.4, 26.7] + [29.7 + i * 2.28 for i in range(12)] + [57.0 + i * 1.95 for i in range(7)]   # L5..L1, T12..T1, C7..C1
def vertebra(z, i):
    lum, cer = i < 5, i > 16; r = 2.35 - 0.05 * i if lum else 1.95 - 0.055 * (i - 5) if not cer else 1.15; h = 2.7 - 0.06 * i if lum else 1.75 - 0.03 * (i - 5) if not cer else 1.15; y = spy(z); g = Grid((-4.6, y - 3.2, z - 3.6), (4.6, y + 6.4, z + 2.4), 0.27 * q)
    x2 = np.sqrt((g.X / 1.12) ** 2 + (g.Y - y) ** 2) - r * (1 - 0.10 * np.cos((g.Z - z) / h * math.pi)); g.add(smax(x2, np.abs(g.Z - z) - h / 2, 0.35))
    g.add(g.tube([(-1.2, y + r * 0.7, z + 0.2), (-1.35, y + r + 1.2, z), (0, y + r + 2.0, z - 0.2), (1.35, y + r + 1.2, z), (1.2, y + r * 0.7, z + 0.2)], 0.5 if not cer else 0.35), 0.4)
    tl = 3.9 if lum else 3.2 if not cer else 2.1; g.add(np.minimum(g.cap((1.2, y + r + 0.7, z), (tl, y + r + (0.9 if lum else 2.0), z + 0.3), 0.5, 0.36), g.cap((-1.2, y + r + 0.7, z), (-tl, y + r + (0.9 if lum else 2.0), z + 0.3), 0.5, 0.36)), 0.4)
    drop = 0.5 if lum or cer else 2.3; L = 2.6 if lum else 2.1 if not cer else 1.3; g.add(g.cap((0, y + r + 1.7, z - 0.1), (0, y + r + 1.7 + L, z - drop), 0.5, 0.42 if lum else 0.33), 0.35); return g.mesh('v', 360 if not cer else 230)
def smax(a, b, k): return -smin(-a, -b, k)
def spine():
    out = [(vertebra(z, i), 'bone') for i, z in enumerate(VZ)]
    for i in range(len(VZ) - 1):
        a, b = VZ[i], VZ[i + 1]; z = (a + b) / 2; r = (2.3 if i < 5 else 1.75 if i < 16 else 1.05); y = spy(z); o = sweep('d', [(0, y, z - 0.45), (0, y, z), (0, y, z + 0.45)], [r * 0.95, r * 1.02, r * 0.95], 14); out.append((o, 'cart'))
    return out
# ---- ribs: from the spine round to the breastbone ------------------------------------------------------------------------------------------
HALF = [6.4, 9.2, 11.0, 12.2, 13.0, 13.5, 13.8, 13.8, 13.5, 12.9, 11.8, 10.2]
def rib_path(i, side):
    z0 = VZ[16 - i]; a = HALF[i]; y0 = spy(z0) + 1.2; yf = -1.2 - 0.62 * min(i, 7) - (0.9 if i > 2 else 0); b = (y0 + 2.2 - yf) / 2; yc = yf + b; drop = [3.4, 5.2, 6.6, 7.6, 8.4, 9.0, 9.6, 9.8, 9.6, 8.8, 5.6, 3.6][i]; stop = [2.72, 2.62, 2.58, 2.55, 2.50, 2.42, 2.34, 2.24, 2.12, 1.98, 1.55, 1.15][i]; P = []
    for k in range(20):
        w = 0.16 + (stop - 0.16) * k / 19; u = w / math.pi; P.append((side * (a * math.sin(w) ** 0.92 + 0.9 * (1 - u)), yc + b * math.cos(w), z0 + 0.4 - drop * (u ** 1.15) * 1.18))
    return P
STER = [(-6.0, 48.2), (-6.9, 44.0), (-7.4, 40.0), (-7.5, 36.4), (-7.2, 33.4)]
def ster_y(z): return float(np.interp(z, [s[1] for s in STER][::-1], [s[0] for s in STER][::-1]))
def ribs():
    out = []; ends = {}
    for side in (1, -1):
        for i in range(12):
            P = rib_path(i, side); r = [0.55 if i else 0.62] * len(P); r[0] = 0.62; r[1] = 0.5; o = sweep('r', P, [x * (0.96 if i < 10 else 0.8) for x in r], 7, 0.55, up=(0, 0, 1)); out.append((o, 'bone')); ends[(i, side)] = P[-1]
        for i in range(10):
            e = np.array(ends[(i, side)]); sz = [48.0, 45.9, 43.4, 41.1, 39.0, 37.1, 35.7][i] if i < 7 else None
            if sz is not None: t = np.array((side * (1.9 if i else 2.4), ster_y(sz) - 0.05, sz)); m1 = e + (e - np.array(rib_path(i, side)[-3])) * 0.9 * (0.6 + 0.12 * i); m2 = t + np.array((side * (0.9 + 0.35 * i), 0.1, -0.35 * i)); C = spline([e, (m1 * 0.55 + m2 * 0.45), m2, t], 5)
            else: up_ = np.array(ends[(i - 1, side)]); tgt = up_ * 0.62 + np.array((side * 5.0, ster_y(35) + 0.8, 34.0 - (i - 7) * 1.2)) * 0.38; tgt = tgt + np.array((0, 0, -0.9)); C = spline([e, e * 0.45 + tgt * 0.55 + np.array((0, -0.5, -0.5)), tgt], 6)
            out.append((sweep('c', C[::2] + ([C[-1]] if len(C) % 2 == 0 else []), 0.56, 7, 0.62), 'cart'))
    g = Grid((-4, -10, 30), (4, -2.5, 52), 0.25 * q); w = np.interp(g.Z, [33.4, 35, 38, 45, 46.4, 49.5, 51], [1.0, 1.7, 2.0, 1.55, 2.5, 3.3, 2.9]); yy = np.interp(g.Z, [33.4, 36.4, 40, 44, 48.2, 50.6], [-7.2, -7.5, -7.4, -6.9, -6.0, -5.2]); d = smax(np.sqrt((g.X / 1.0) ** 2 + 0.01) - w, np.abs(g.Y - yy) - 0.55, 0.5); g.add(smax(smax(d, g.Z - 50.4 - 0.05 * g.X ** 2, 0.4), 34.0 - g.Z, 0.5)); g.add(g.cap((0, -7.2, 34.4), (0, -6.6, 31.6), 0.75, 0.3), 0.5); out.append((g.mesh('st', 1500), 'bone')); return out
def girdle():
    out = []
    for s in (1, -1):
        out.append((sweep('cl', spline([(s * 2.6, -5.0, 50.4), (s * 7, -5.6, 51.6), (s * 12, -2.6, 52.4), (s * 16.4, 1.0, 52.6)], 7), [0.95 - 0.25 * math.sin(math.pi * k / 21) for k in range(22)], 9, 0.85), 'bone'))
        g = Grid((3, -2, 33), (21, 13, 55), 0.32 * q); a, b, c = (np.array(v, float) for v in ((7.2, 10.7, 51.0), (8.4, 11.9, 35.2), (16.2, 5.0, 49.6))); n = np.cross(b - a, c - a); n /= np.linalg.norm(n); P = np.stack([g.X, g.Y, g.Z], -1); h = (P - a) @ n; Q = P - h[..., None] * n; d = np.full(g.X.shape, -1e3)
        for u, v, w in ((a, b, c), (b, c, a), (c, a, b)): e = np.cross(v - u, n); e /= np.linalg.norm(e); e = e if (w - u) @ e < 0 else -e; d = smax(d, (Q - u) @ e, 1.2)
        bend = 0.05 * ((P - (a + b + c) / 3) ** 2).sum(-1) ** 0.5 - 0.25; g.add(smax(d, np.abs(h + bend) - 0.28, 0.3)); g.add(np.minimum(g.tube([a, b], 0.42), g.tube([c, b], 0.45)), 0.4); g.add(g.tube([(7.6, 10.6, 48.4), (12, 9.6, 50.6), (15.6, 6.6, 53.0), (17.4, 3.2, 53.0)], [0.4, 0.75, 0.8, 0.7]), 0.5); g.add(g.ell((16.8, 3.6, 49.2), (1.1, 1.7, 2.1)), 0.6); g.add(g.tube([(15.8, 3.2, 51.4), (15.4, 0.6, 51.4)], 0.55), 0.5); o = g.mesh('sc', 1700)
        h = Grid((14, -3, 34), (24, 9, 54), 0.33 * q); h.add(h.ell((18.6, 2.6, 49.4), (2.3, 2.3, 2.3))); h.add(h.ell((19.9, 1.6, 48.8), (1.4, 1.5, 1.8)), 0.6); h.add(h.cap((19.4, 2.6, 47), (20.6, 2.8, 35), 1.35, 1.1), 0.9); h.f = smax(h.f, 36.2 - h.Z, 0.1); o2 = h.mesh('hu', 1100)
        for x in (o, o2):
            if s < 0: x.data.transform(__import__('mathutils').Matrix.Diagonal((-1, 1, 1, 1))); x.data.flip_normals()
            out.append((x, 'bone'))
    return out
def pelvis():
    g = Grid((-16, -9, -6), (16, 13, 18), 0.36 * q); ax = np.abs(g.X)
    m = g.both()   # both sides at once: the field of |x|
    bowl = lambda y, zz: 14.2 * math.sqrt(max(0.02, 1 - (y / 13) ** 2 - ((zz - 17) / 14) ** 2)); g.f = smax(np.abs(m.ell((0, 0, 17), (14.2, 13, 14))) - 0.42, m.ell((11.0, 2.0, 9.6), (6.2, 8.0, 6.6)), 0.5)
    g.add(m.tube([(5.0, 8.6, 10.2), (7.6, 6.6, 5.2), (8.6, 1.6, 2.2)], [1.4, 1.5, 1.9]), 1.0); g.add(m.ell((9.2, -0.4, 1.2), (2.9, 3.1, 3.1)), 0.8); g.add(m.tube([(8.0, -2.4, 2.2), (4.2, -5.6, 0.8), (0.9, -6.2, -0.6)], [1.25, 0.95, 1.35]), 0.7); g.add(m.tube([(1.3, -6.0, -1.6), (4.0, -3.0, -4.4), (6.4, 1.4, -4.6), (8.0, 2.0, -0.6)], [0.9, 0.85, 1.55, 1.5]), 0.7); crest = m.tube(spline([(6.2, 9.4, 11.4)] + [(bowl(y, zz), y, zz) for y, zz in ((8.4, 13.8), (5.6, 15.7), (1.6, 16.2), (-2.4, 14.6), (-5.0, 11.8), (-5.8, 9.6))], 5), 0.68); g.add(crest, 0.7); g.cut(m.ell((11.6, -0.8, 0.8), (2.5, 2.5, 2.5)), 0.25)
    out = [(g.mesh('pe', 4600, smooth=2), 'bone')]
    s = Grid((-6, 2, -6), (6, 14, 14), 0.3 * q); t = np.clip((s.Z + 4) / 15, 0, 1); yy = 9.8 + 1.6 * np.sin(t * math.pi) - 3.6 * np.clip(t - 0.75, 0, 1) * 4 * 0.5 - 1.4 * (1 - t) ** 2 * 1.4; hw = 0.7 + 4.4 * t ** 1.1; s.f = smax(smax(np.abs(s.X) - hw, np.abs(s.Y - yy) - (0.5 + 1.5 * t), 0.9), np.abs(s.Z - 3.4) - 7.6, 0.8)
    for zz in (8.0, 5.6, 3.5, 1.7):
        for sg in (1, -1): s.cut(s.cap((sg * (0.9 + 0.17 * zz), 0, zz), (sg * (0.9 + 0.17 * zz), 14, zz), 0.36), 0.2)
    out.append((s.mesh('sa', 1700), 'bone'))
    for sg in (1, -1):
        f = Grid((8, -5, -17), (18, 6, 6), 0.36 * q); f.add(f.ell((11.4, -0.8, 0.8), (2.35, 2.35, 2.35))); f.add(f.cap((11.8, -0.8, 0.6), (15.2, 0.2, -2.4), 1.35, 1.5), 0.7); f.add(f.ell((15.6, 0.6, -2.0), (1.5, 1.9, 2.3)), 0.8); f.add(f.cap((15.0, 0.2, -4), (13.4, 0.2, -20), 1.6, 1.4), 0.9); f.f = smax(f.f, -15.0 - f.Z, 0.1); o = f.mesh('fe', 1100)
        if sg < 0: o.data.transform(__import__('mathutils').Matrix.Diagonal((-1, 1, 1, 1))); o.data.flip_normals()
        out.append((o, 'bone'))
    return out
def skull():
    g = Grid((-9, -13, 60), (9, 11, 87), 0.25 * q); ax = np.abs(g.X); m = g.both(); z = 76.4
    g.add(g.ell((0, 0.6, z + 1.0), (7.1, 9.0, 7.3))); g.add(g.ell((0, -4.4, z + 0.2), (5.9, 4.6, 5.8)), 1.6); g.add(g.ell((0, -5.4, z - 6.0), (4.3, 3.9, 4.8)), 1.2); g.add(m.tube([(0.6, -9.0, z - 0.9), (3.2, -9.0, z - 0.2), (5.7, -6.9, z - 1.2)], [0.6, 0.62, 0.6]), 0.6); g.add(g.ell((0, 1.6, z - 3.6), (4.9, 6.4, 3.2)), 1.2); g.add(m.ell((5.0, 2.4, z - 5.2), (1.2, 1.6, 2.3)), 1.0)
    g.cut(m.ell((3.05, -9.0, z - 2.9), (1.95, 3.6, 1.75), (0, 0, -10)), 0.35); g.cut(m.ell((0.55, -9.6, z - 5.9), (0.75, 2.6, 1.5), (0, 14, 0)), 0.25); g.cut(m.ell((7.2, -4.6, z - 2.4), (1.5, 2.9, 3.0)), 0.7); g.cut(m.ell((4.4, -4.0, z - 9.2), (1.2, 3.4, 3.2)), 0.6); g.add(m.tube([(4.9, -7.0, z - 4.6), (6.1, -4.8, z - 4.7), (6.6, -2.0, z - 4.5), (6.3, 1.4, z - 4.0)], [1.0, 0.7, 0.55, 0.7]), 0.6); g.add(g.tube([(0, -9.5, z - 3.3), (0, -10.2, z - 4.6)], [0.55, 0.4]), 0.35); out = [(g.mesh('sk', 4600, smooth=1), 'bone')]
    j = Grid((-7, -12, 60), (7, 2, 74), 0.24 * q); ax = np.abs(j.X); n = j.both()
    j.add(n.tube([(0, -10.0, z - 12.2), (2.2, -9.6, z - 12.2), (4.3, -6.6, z - 11.6), (5.6, -2.6, z - 10.6)], [1.15, 1.05, 1.0, 1.0]), 0.3); j.add(n.tube([(0, -9.7, z - 11.0), (2.3, -9.0, z - 10.8), (4.2, -6.2, z - 10.4)], 0.62), 0.5); j.add(n.tube([(5.6, -2.6, z - 10.4), (5.9, -0.9, z - 5.6)], [1.05, 0.7]), 0.6); j.add(n.tube([(5.5, -3.2, z - 10.0), (5.6, -3.4, z - 5.8)], [0.8, 0.45]), 0.6); out.append((j.mesh('ja', 2000, smooth=1), 'bone'))
    for up_, zc, ry in ((1, z - 8.95, 0.0), (0, z - 10.0, 0.25)):   # teeth: small blocks along the arch
        V = []
        for k in range(14):
            w = (k - 6.5) / 6.5 * 1.28; x, y = 3.55 * math.sin(w), -5.6 - (4.1 - ry) * math.cos(w); sz = 0.40 + 0.12 * abs(k - 6.5) / 6.5
            bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, zc)); o = bpy.context.object; o.scale = (sz * 0.94 * 1.05, 0.42, 1.05); o.rotation_euler = (0, 0, math.atan2(x * 0.9, -(y + 5.6) + 0.001)); b = o.modifiers.new('b', 'BEVEL'); b.width = 0.16; b.segments = 1; bpy.ops.object.transform_apply(scale=True, rotation=True, location=True); bake(o); shade(o); V.append(o)
        out.append((join('te', V), 'bone'))
    return out
def skeleton(): keep('Skeleton', spine() + ribs() + girdle() + pelvis() + skull(), size=3.0, amp=0.05, ao=0.45, reach=2.2)

# ---- chest ------------------------------------------------------------------------------------------------------------------------------------
HC = (1.7, -2.6, 38.6)   # middle of the heart
def dome(g, off=0.0): return g.Z - (36.0 + off - 0.055 * ((np.sqrt(g.X ** 2 + 5) - 5.5) ** 2) - 0.055 * (g.Y - 0.5) ** 2 + np.where(g.X < 0, 0.9, 0) * np.clip(np.abs(g.X) / 4, 0, 1))
def lungs():
    out = []
    for s in (1, -1):
        g = Grid((-14, -10, 24), (14, 12, 56), 0.32 * q); c = s * 6.9; g.add(g.ell((c, 1.2, 39.0), (5.6, 7.7, 14.6))); g.add(g.ell((s * 4.9, 2.0, 48.0), (3.6, 4.6, 6.4)), 1.6); g.add(g.ell((s * 7.8, 3.0, 34.5), (5.0, 7.0, 7.0)), 1.6); g.f = smax(g.f, -dome(g, 0.35), 0.45)
        g.cut(g.ell((HC[0] + 0.4, HC[1] - 0.6, HC[2] - 0.2), (5.9, 5.4, 6.8)), 0.6); g.cut(g.cap((0, 6, 20), (0, 5, 56), 3.0), 0.7); g.cut(g.cap((0, -1, 42), (0, 0, 56), 2.0), 0.6); g.f = smax(g.f, 1.0 - s * g.X, 0.5)
        n = np.array((0, 0.62, 0.78)); d = g.Y * n[1] + g.Z * n[2] - (0 * n[1] + 37.6 * n[2]); g.f = g.f + 0.75 * np.exp(-(d / 0.42) ** 2)   # the oblique fissure
        if s < 0: d2 = g.Z - 41.2 - 0.05 * g.Y; g.f = g.f + 0.7 * np.exp(-(d2 / 0.42) ** 2) * np.clip(d / 0.6, 0, 1)
        g.noise(0.07, 2.2, 5); out.append((g.mesh('l', 4000), 'lung'))
    keep('Lungs', out, piv=(0, 3, 44), size=1.5, amp=0.16, ao=0.3)
def heart():
    x, y, z = HC; g = Grid((x - 7, y - 6.5, z - 7.5), (x + 8, y + 6.5, z + 7), 0.2 * q)
    g.add(g.ell((x + 1.4, y - 0.7, z - 1.2), (3.3, 3.2, 4.7), (0, -38, 0))); g.add(g.ell((x - 0.9, y - 1.3, z - 0.9), (3.1, 2.7, 3.9), (0, -22, 0)), 0.9); g.add(g.ell((x - 3.0, y + 0.2, z + 1.5), (2.2, 2.3, 2.7)), 0.7); g.add(g.ell((x + 0.6, y + 2.5, z + 1.9), (3.0, 1.9, 2.1)), 0.8); g.add(g.ell((x + 2.7, y - 0.3, z + 2.9), (1.25, 1.5, 0.95), (0, 25, 0)), 0.5); g.add(g.ell((x - 2.2, y - 1.8, z + 2.6), (1.4, 1.1, 1.3)), 0.5); g.noise(0.05, 1.6, 2); body = g.f.copy(); H = g.mesh('h', 5600)
    def on(pts):   # keeps a line on the surface of the muscle
        out = []
        for p in pts:
            p = np.array(p, float); c = np.array((x + 0.6, y + 0.2, z - 0.4)); d = p - c; d /= np.linalg.norm(d); t = 7.0
            while t > 0.5:
                w = c + d * t; i = np.round((w - g.lo) / g.step).astype(int)
                if (i >= 0).all() and (i < body.shape).all() and body[tuple(i)] < 0.02: break
                t -= 0.05
            out.append(c + d * (t + 0.05))
        return out
    art = [[(x + 1.0, y - 6, z + 2.6), (x + 0.9, y - 6, z + 0.8), (x + 1.6, y - 6, z - 1.4), (x + 2.6, y - 6, z - 3.4), (x + 3.8, y - 5, z - 5.4)], [(x + 1.2, y - 6, z + 0.2), (x + 2.8, y - 5, z - 0.8), (x + 4.6, y - 3.4, z - 2.4)], [(x - 1.2, y - 6, z + 2.4), (x - 2.6, y - 6, z + 0.9), (x - 3.6, y - 5, z - 0.8), (x - 2.8, y - 5, z - 2.6), (x - 0.6, y - 5, z - 4.6)], [(x - 2.9, y - 6, z - 0.2), (x - 1.8, y - 6, z - 1.8), (x - 0.2, y - 6, z - 3.2)]]
    objs = [(H, 'heart')] + [(sweep('ca', on(spline(p, 9)), [0.19 - 0.09 * k / (9 * (len(p) - 1)) for k in range(9 * (len(p) - 1) + 1)], 6), 'artery') for p in art]
    objs += [(sweep('cv', on([np.array(a) + (0.42, 0, -0.1) for a in spline(art[0], 9)]), [0.17 - 0.08 * k / 36 for k in range(37)], 6), 'vein')]
    keep('Heart', objs, piv=(x + 0.3, y + 0.4, z), size=1.4, amp=0.1, ao=0.35)
def vessels():
    x, y, z = HC; A = []
    def t(name, p, r, m, n=10, k=6): P = spline(p, k); R = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(r)), r); A.append((sweep(name, P, list(R), n), m))
    t('ao', [(x - 0.6, y - 0.4, z + 2.2), (x - 1.5, y - 0.8, z + 5.0), (x - 1.3, y + 0.6, z + 7.4), (x - 0.4, y + 3.0, z + 8.5), (x + 0.4, y + 5.8, z + 7.2), (x + 0.4, y + 7.0, z + 3.5), (0.9, 5.0, 33), (0.7, 2.9, 27), (0.6, 0.8, 21), (0.4, 0.9, 16.2)], [1.45, 1.4, 1.3, 1.2, 1.1, 1.05, 1.0, 0.95, 0.9, 0.85], 'artery', 14)
    for s in (1, -1): t('il', [(0.4 + s * 0.2, 0.9, 16.6), (s * 2.4, 1.6, 12.6), (s * 5.2, -1.6, 7.6), (s * 8.8, -5.0, 2.2), (s * 9.4, -4.8, -6), (s * 9.6, -4.0, -14.2)], [0.7, 0.65, 0.55, 0.5, 0.48, 0.45], 'artery', 9, 6); t('iv', [(-0.8 + s * 0.2, 1.8, 15.8), (s * 2.0 - 0.4, 2.6, 11.8), (s * 4.6, -0.6, 7.0), (s * 8.0, -4.6, 1.8), (s * 8.4, -4.2, -6), (s * 8.7, -3.4, -14.2)], [0.75, 0.7, 0.6, 0.55, 0.52, 0.5], 'vein', 9, 6); t('ra', [(0.6, 1.0, 21.6), (s * 3, 2.6, 21.8), (s * 5.4, 4.2, 21.6 + (s > 0) * 0.9)], [0.42, 0.36, 0.33], 'artery', 8, 5); t('rv', [(-0.9, 1.9, 20.9), (s * 3, 2.0, 21.0), (s * 5.4, 3.6, 20.8 + (s > 0) * 0.9)], [0.45, 0.4, 0.36], 'vein', 8, 5)
    for s, x0 in ((1, x - 0.1), (-1, x - 1.4)): t('cc', [(x0, y + 1.7 + (s > 0) * 0.8, z + 8.2), (s * 2.0, -0.6, 51.4), (s * 2.9, 0.2, 57), (s * 3.3, 0.2, 63), (s * 3.6, 0.6, 68)], [0.6, 0.5, 0.46, 0.42, 0.38], 'artery', 9, 6); t('ju', [(s * 3.0 - 0.6, -2.2, 49.4), (s * 4.1, -1.4, 53), (s * 4.3, -0.5, 59), (s * 4.5, 0.4, 67.6)], [0.75, 0.6, 0.52, 0.45], 'vein', 9, 6); t('sa', [(s * 2.2, -0.8, 51.2), (s * 7, -1.2, 53.0), (s * 12.4, 0.4, 51.2), (s * 17.4, 0.6, 46), (s * 18.4, 0.8, 37)], [0.55, 0.5, 0.45, 0.38, 0.33], 'artery', 9, 6); t('sv', [(s * 3.0 - 0.6, -2.4, 49.6), (s * 7.4, -2.6, 51.4), (s * 12.4, -0.6, 49.6), (s * 16.8, -0.2, 45), (s * 17.8, 0.0, 37)], [0.65, 0.58, 0.5, 0.42, 0.36], 'vein', 9, 6)
    t('br', [(2.4, -2.3, 49.7), (0, -3.2, 48.4), (-2.4, -2.2, 47.0)], [0.75, 0.8, 0.85], 'vein', 10, 6); t('sc', [(-3.5, -2.3, 49.6), (-2.6, -2.2, 47), (x - 3.4, y + 0.3, z + 5.4), (x - 3.2, y + 0.3, z + 2.4)], [0.8, 1.0, 1.05, 1.1], 'vein'); t('ic', [(x - 3.0, y + 1.0, z - 0.6), (-1.6, -0.6, 35.6), (-1.5, 1.0, 31), (-1.2, 1.9, 25), (-1.0, 1.6, 20), (-0.8, 1.8, 15.6)], [1.1, 1.1, 1.05, 1.0, 0.95, 0.9], 'vein')
    t('pt', [(x + 0.7, y - 1.7, z + 1.8), (x + 1.1, y - 1.2, z + 4.0), (x + 0.9, y + 1.0, z + 5.5)], [1.25, 1.2, 1.05], 'vein'); t('pl', [(x + 0.7, y + 0.8, z + 5.4), (x + 2.8, y + 2.2, z + 5.3), (x + 4.6, y + 3.2, z + 4.6)], [0.85, 0.75, 0.6], 'vein', 10, 6); t('pr', [(x + 0.9, y + 0.9, z + 5.4), (x - 2.0, y + 2.2, z + 5.0), (x - 6.0, y + 3.2, z + 4.0)], [0.85, 0.75, 0.6], 'vein', 10, 6)
    for s in (1, -1):
        for dz in (0.9, 2.6): t('pv', [(x + 0.6 + s * 2.2, y + 3.3, z + dz), (x + 0.6 + s * 4.6, y + 4.2, z + dz + 0.3 * (dz - 1.7))], [0.6, 0.5], 'artery', 8, 4)
    keep('Vessels', A, size=3, amp=0.05, ao=0.3, reach=2)
def airways():
    A = []; P = spline([(0, -0.4, 61.6), (0, 0.6, 56), (0, 1.6, 50), (0, 2.2, 45.4)], 40); R = [0.98 + 0.13 * (0.5 + 0.5 * math.cos(k * 2 * math.pi / 6)) for k in range(len(P))]; A.append((sweep('tr', P, R, 11), 'airway'))
    def br(p, d, r, L, depth, seed):
        e = p + d * L; mid = p + d * L * 0.5 + seed.normal(size=3) * 0.12 * L * 0.3; A.append((sweep('b', spline([p, mid, e], 4), list(np.linspace(r, r * 0.8, 9)), 8 if depth > 1 else 6), 'airway'))
        if depth == 0: return
        for sg in (1, -1): a = np.cross(d, seed.normal(size=3)); a /= np.linalg.norm(a); v = d + a * 0.55 * sg; v /= np.linalg.norm(v); br(e, v, r * 0.72, L * 0.74, depth - 1, seed)
    for s in (1, -1):
        r = np.random.default_rng(4 + s); c = np.array((0, 2.2, 45.6)); e = np.array((s * 4.6, 3.2, 41.8 if s > 0 else 41.2)); A.append((sweep('mb', spline([c, c * 0.5 + e * 0.5 + np.array((0, 0, 0.3)), e], 8), list(np.linspace(0.85, 0.66, 17)), 11), 'airway'))
        for v in ((s * 0.5, -0.45, 0.75), (s * 0.8, -0.35, -0.2), (s * 0.35, 0.35, -0.9)): v = np.array(v); br(e, v / np.linalg.norm(v), 0.44, 3.4, 2, r)
    g = Grid((-3.4, -4.6, 59.6), (3.4, 2.6, 67), 0.2 * q); th = 2.05 - 0.10 * (g.Z - 62); V = np.sqrt((g.X * 0.95) ** 2 + (g.Y + 0.6) ** 2) - th; prow = g.ell((0, -2.5, 63.8), (0.75, 1.0, 1.7)); g.f = smax(smin(V, prow, 0.5), np.abs(g.Z - 63.4) - 2.6, 0.5); g.cut(g.ell((0, 0.4, 66.5), (1.3, 1.4, 2.2)), 0.2); A.append((g.mesh('lx', 1100), 'cart')); keep('Airways', A, size=1.2, amp=0.05, ao=0.3, reach=1.5)
def diaphragm():
    n, m = 48, 16; V, F = [], []
    for r in range(m + 1):
        for a in range(n):
            w = 2 * math.pi * a / n; k = (r / m) ** 0.8; ex, ey = 12.9 * k, (8.0 if math.sin(w) < 0 else 7.6) * k; x, y = ex * math.cos(w), ey * math.sin(w) + 0.4; e = max(0.0, k - 0.45) / 0.55; z = 35.7 - 0.048 * (math.sqrt(x * x + 5) - 5.0) ** 2 - 0.045 * (y - 0.5) ** 2 + (0.8 if x < 0 else 0) * min(1, abs(x) / 4) - (8 + 4.25 * math.sin(w) - 1.25 * math.sin(w) ** 2) * e ** 2.2; V.append((x, y, z))
    for r in range(m):
        for a in range(n): F.append([r * n + a, r * n + (a + 1) % n, (r + 1) * n + (a + 1) % n, (r + 1) * n + a])
    o = new('Diaphragm', V, [f[::-1] for f in F]); keep('Diaphragm', [(o, 'dia')], piv=(0, 0, 30), size=2.5, amp=0.12, ao=0)
# ---- belly ------------------------------------------------------------------------------------------------------------------------------------
def liver():
    g = Grid((-14, -9, 18), (8, 9, 38), 0.27 * q); g.add(g.ell((-5.8, 0.2, 30.2), (7.6, 7.0, 6.2))); g.add(g.ell((0.8, -2.8, 32.0), (6.2, 4.0, 3.0), (0, 10, 0)), 2.0); g.f = smax(g.f, dome(g, -0.75), 0.6); n = np.array((-0.50, -0.42, 0.76)); d = -((g.X + 4) * n[0] + g.Y * n[1] + (g.Z - 27.2) * n[2]); g.f = smax(g.f, d, 0.9); g.cut(g.ell((-3.4, 6.4, 28), (3.2, 4.2, 6)), 0.9); d = np.abs(g.X + 0.6 + 0.12 * (g.Z - 30)); g.f = np.maximum(g.f, np.where(g.Y < 1, 0.12 - d + np.clip(-g.f - 0.45, 0, 9), -1e3)); L = g.mesh('li', 4200)
    b = Grid((-9, -9, 21), (-2, 0, 30), 0.2 * q); b.add(b.ell((-5.4, -4.9, 25.2), (1.25, 1.4, 2.7), (-22, 8, 0))); b.add(b.tube([(-5.0, -4.0, 27.6), (-3.6, -2.4, 28.4), (-2.4, -0.6, 27.6)], [0.5, 0.32, 0.3]), 0.4); keep('Liver', [(L, 'liver'), (b.mesh('gb', 800), 'gall')], piv=(-4, 0, 34), size=1.6, amp=0.10, ao=0.3)
def stomach():
    A = []; A.append((sweep('oe', spline([(0, 2.4, 60), (0.2, 3.6, 52), (0.2, 4.6, 44), (0.9, 3.8, 37.6), (2.2, 1.0, 33.6)], 8), 0.62, 9), 'stomach')); g = Grid((-5, -7, 19), (11, 6, 38), 0.23 * q); P = spline([(5.6, 0.6, 33.0), (5.7, 0.0, 30.6), (5.2, -1.2, 27.8), (3.4, -2.2, 25.2), (0.8, -2.4, 24.2), (-1.6, -1.9, 25.4)], 7); R = np.interp(np.linspace(0, 1, len(P)), [0, 0.25, 0.5, 0.7, 0.87, 1], [2.75, 2.7, 2.45, 2.0, 1.35, 0.85]); g.add(g.tube(P, list(R))); g.add(g.cap((2.2, 1.0, 33.4), (3.8, 0.7, 32.4), 0.7, 1.1), 0.8); g.noise(0.06, 1.8, 8); A.append((g.mesh('st', 4200, smooth=1), 'stomach')); keep('Stomach', A, piv=(4, 0, 28), size=1.4, amp=0.12, ao=0.25)
def small_things():
    g = Grid((-5, -3, 20), (13, 7, 32), 0.22 * q); P = spline([(-3.0, -0.2, 23.6), (-0.6, -0.4, 24.4), (3, 0.6, 25.4), (6.6, 2.6, 27.0), (9.0, 4.0, 28.2)], 6); g.add(g.tube(P, list(np.interp(np.linspace(0, 1, len(P)), [0, 0.2, 0.6, 1], [1.5, 1.15, 0.95, 0.6])))); g.noise(0.2, 1.1, 6); keep('Pancreas', [(g.mesh('pa', 1500), 'pancreas')], size=0.9, amp=0.14, ao=0.3)
    g = Grid((5, -2, 24), (15, 9, 36), 0.24 * q); g.add(g.ell((10.2, 4.2, 30.2), (1.9, 3.5, 4.5), (-24, -10, 0))); g.cut(g.ell((7.6, 2.6, 29.8), (1.9, 2.4, 3.2)), 0.8); keep('Spleen', [(g.mesh('sp', 1300), 'spleen')], size=1.5, amp=0.1, ao=0.2)
def kidneys():
    A = []
    for s, z in ((1, 23.0), (-1, 21.9)):
        g = Grid((2, 0, z - 7), (12, 9, z + 7), 0.22 * q); g.add(g.ell((6.7, 5.0, z), (2.4, 1.8, 4.5), (0, 12, 0))); g.cut(g.ell((4.0, 4.4, z - 0.2), (1.45, 1.6, 1.5)), 0.9); g.noise(0.05, 1.6, 4); o = g.mesh('k', 1500); u = Grid((2, -5, 2), (10, 8, z + 3), 0.3 * q); u = sweep('u', spline([(5.4, 4.5, z - 0.2), (4.3, 4.1, z - 2.6), (3.5, 2.7, 15), (4.4, 2.2, 9), (3.4, -0.6, 5.0), (1.8, -1.9, 3.6)], 6), [0.62, 0.3] + [0.24] * 29, 7); ad = Grid((3, 1, z + 2), (10, 8, z + 8), 0.22 * q); ad.add(ad.ell((5.6, 4.7, z + 4.9), (1.7, 0.7, 1.1), (0, 24, 0))); ad = ad.mesh('ad', 260)
        for x in (o, u, ad):
            if s < 0: x.data.transform(__import__('mathutils').Matrix.Diagonal((-1, 1, 1, 1))); x.data.flip_normals()
        A += [(o, 'kidney'), (u, 'pancreas'), (ad, 'pancreas')]
    g = Grid((-5, -7, -2), (5, 3, 7), 0.24 * q); g.add(g.ell((0, -2.6, 2.4), (3.1, 2.6, 2.5))); g.add(g.ell((0, -3.6, 3.4), (2.0, 1.6, 1.8)), 1.0); g.add(g.cap((0, -2.6, 1), (0, -2.8, -1.6), 1.1, 0.5), 0.8); A.append((g.mesh('bl', 1000), 'bladder')); keep('Kidneys', A, size=1.6, amp=0.1, ao=0.25)
def coil(n, r):
    """the small bowel: a tube of n centimetres that is pushed apart from itself inside the belly until its loops lie side by side"""
    rng = np.random.default_rng(21); k = np.arange(n); T = k / n; P = np.stack([5.4 * np.sin(k * 0.62 + 0.9 * np.sin(k * 0.05)), -2.4 + 2.6 * np.sin(k * 0.11 + 1), 19.0 - 13.0 * T + 1.2 * np.sin(k * 0.31)], 1) + rng.normal(size=(n, 3)) * 0.35; C, R = np.array((0.1, -2.5, 12.6)), np.array((6.9, 3.5, 7.2)); far = np.abs(k[:, None] - k[None]) > 3
    for it in range(900):
        D = P[:, None] - P[None]; L = np.sqrt((D ** 2).sum(-1)) + 1e-6; want = 2 * r * 0.97; F = np.where(far & (L < want), (want - L) / L, 0)[..., None] * D; mv = 0.32 * F.sum(1); e = P[1:] - P[:-1]; l = np.linalg.norm(e, axis=1)[:, None]; c = 0.4 * (l - 0.92) / l * e; mv[:-1] += c; mv[1:] -= c; mv[1:-1] += 0.16 * ((P[2:] + P[:-2]) / 2 - P[1:-1]); q0 = (P - C) / R; m = np.sqrt((q0 ** 2).sum(1)); out = m > 1; mv[out] -= ((P - C) * (1 - 1 / m)[:, None])[out] * 0.6; P = P + np.clip(mv, -0.4, 0.4)
    return sweep('sm', spline(list(P), 2), [r + 0.05 * math.sin(i * 0.8) for i in range(2 * (n - 1) + 1)], 8)
def intestines():
    # the large bowel: a frame with pouches; the small bowel folds inside it
    P = spline([(-8.2, -1.6, 7.6), (-8.9, -1.4, 10.6), (-9.3, -0.6, 15), (-9.4, 0.0, 19.4), (-8.6, -1.6, 21.9), (-5.2, -4.4, 21.2), (0, -5.4, 19.9), (5.2, -4.2, 21.4), (8.8, -0.6, 24.4), (9.8, 1.2, 23.6), (9.9, 0.6, 19), (9.5, 0.0, 13.6), (8.6, -1.0, 9.2), (5.8, -2.2, 6.2), (3.0, -0.2, 7.2), (1.2, 3.4, 7.6), (0.2, 6.2, 5.0), (0, 6.2, 0.6), (0, 5.0, -3.2)], 24); L = np.concatenate([[0], np.cumsum([np.linalg.norm(P[i + 1] - P[i]) for i in range(len(P) - 1)])]); u = L / L[-1]; base = np.interp(u, [0, 0.008, 0.02, 0.045, 0.3, 0.6, 0.8, 0.9, 1], [0.5, 1.25, 1.75, 2.0, 1.75, 1.45, 1.2, 1.35, 1.0]); R = base * (0.90 + 0.17 * np.abs(np.sin(L * math.pi / 2.1)) ** 0.7)
    big = sweep('co', P[::2], list(R[::2]), 11); g = sweep('ap', spline([(-7.6, -1.7, 8.6), (-7.0, -2.0, 6.2), (-6.0, -1.6, 4.4)], 5), [0.42] * 10 + [0.3], 7)
    small = coil(300, 1.02)
    duo = spline([(-1.6, -1.9, 25.4), (-3.4, -1.0, 25.8), (-4.6, 0.6, 23.6), (-4.2, 0.9, 19.8), (-1.6, 0.2, 18.8), (2.4, 0.0, 20.0), (4.8, -1.6, 20.0), (5.6, -2.9, 19.4)], 5); du = sweep('du', duo, 1.15, 10)
    keep('Intestines', [(big, 'colon'), (g, 'colon'), (small, 'gut'), (du, 'gut')], piv=(0, 0, 15), size=1.2, amp=0.12, ao=0.55, reach=2.2)
def brain():
    g = Grid((-7, -9, 68), (7, 10, 85), 0.2 * q); z = 77.4; g.add(g.ell((0, 0.4, z + 0.6), (6.0, 7.9, 5.6))); g.f = smax(g.f, 73.6 + 0.10 * (g.Y - 1) - g.Z, 1.4); g.add(g.ell((0, 5.0, 72.8), (4.4, 2.9, 2.3)), 0.25); g.add(g.cap((0, 2.0, 74.8), (0, 3.2, 69.6), 1.35, 0.9), 0.4)
    top = g.Z > 73.4 + 0.1 * g.Y; w = 0
    r = np.random.default_rng(9)   # folds: a labyrinth made by warping one set of stripes with another
    a = np.sin(g.X * 1.5 + 1.7 * np.sin(g.Y * 0.9 + 1.0) + 1.2 * np.sin(g.Z * 1.1)) + np.sin(g.Y * 1.7 + 1.9 * np.sin(g.X * 0.8 + 2.0) + 1.1 * np.sin(g.Z * 0.9 + 1)) + np.sin(g.Z * 1.6 + 1.6 * np.sin(g.X * 1.0) + 1.3 * np.sin(g.Y * 0.8 + 3)); g.f = g.f + np.where(top, 0.42 * np.exp(-(a / 0.42) ** 2), 0.09 * np.sin(g.Z * 7) ** 2 * (g.Y > 2)); g.f = np.maximum(g.f, np.where(top, 0.16 - np.abs(g.X) + np.clip(-g.f - 1.6, 0, 9), -1e3)); keep('Brain', [(g.mesh('br', 6200), 'brain')], size=2, amp=0.06, ao=0.55, reach=1.4)
def skin():
    g = Grid((-27, -17, -18), (27, 18, 93), 0.55 * q); ax = np.abs(g.X); m = g.both()
    zs = [-20, -10, -4, 2, 8, 14, 20, 26, 32, 38, 44, 48, 51, 54]; hw = [9, 15.5, 18.0, 18.6, 17.6, 15.6, 14.6, 15.2, 16.2, 17.0, 17.2, 16.4, 14.6, 11.0]; hd = [7, 10.0, 11.0, 11.6, 11.2, 10.2, 9.8, 10.2, 11.0, 11.4, 11.2, 10.2, 8.8, 7.2]; cy = [0, 0.4, 1.0, 1.4, 1.4, 0.4, -0.2, 0.2, 0.8, 1.2, 1.8, 2.2, 2.4, 2.6]; a, b, c = (np.interp(g.Z, zs, v) for v in (hw, hd, cy)); k0 = ((ax / a) ** 2.5 + (np.abs(g.Y - c) / b) ** 2.5) ** (1 / 2.5); g.f = (k0 - 1) * np.minimum(a, b) * 0.9; g.f = smax(smax(g.f, g.Z - 54, 3), -8 - g.Z, 1)
    g.add(m.ell((18.0, 2.2, 48.8), (5.0, 5.4, 5.4)), 3.0); g.add(m.cap((19.6, 2.4, 47), (21.2, 2.8, 32), 4.9, 4.3), 2.0); g.add(m.ell((8.0, -6.6, 41.6), (7.0, 4.2, 5.6)), 3.0); g.add(m.cap((6, 4.5, 52), (3, 3.6, 60), 4.6, 4.6), 3.4); g.add(g.cap((0, 2.6, 52), (0, 1.0, 68), 6.0, 5.7), 2.4); g.add(m.cap((9.4, 0.4, 0), (9.2, 0.4, -20), 8.6, 7.6), 2.2)
    z = 76.4; g.add(g.ell((0, 0.7, z + 1.2), (8.0, 9.9, 8.6)), 1.0); g.add(g.ell((0, -3.0, z - 5.6), (6.0, 7.4, 7.8)), 2.4); g.add(g.ell((0, -8.4, z - 11.6), (2.4, 2.4, 1.9)), 1.8); g.add(g.tube([(0, -10.0, z - 1.4), (0, -11.9, z - 5.2)], [0.7, 1.2]), 1.0); g.add(m.ell((0.7, -10.0, z - 8.8), (1.9, 1.3, 0.9)), 0.9); g.cut(m.ell((3.3, -10.9, z - 2.4), (1.9, 1.6, 1.3)), 1.4); g.add(m.ell((8.1, 1.2, z - 3.2), (0.8, 1.9, 3.1), (12, 0, 0)), 0.5); g.f = smax(smax(g.f, -15.4 - g.Z, 0.5), np.where((ax > 15) & (g.Z > 20), 35.2 - g.Z, -99), 0.4); g.f = np.where((ax > 17.2) & (g.Z < 35) & (g.Z > 16), 5, g.f); o = g.mesh('Skin', 5200, smooth=3); put(o, M['skin']); parts['Skin'] = o; print('PART Skin', count(o))

BUILD = dict(sk=skeleton, lu=lungs, he=heart, ve=vessels, ai=airways, di=diaphragm, li=liver, st=stomach, sm=small_things, ki=kidneys, gu=intestines, br=brain, skin=skin)
only = [a[5:].split(',') for a in ARGS if a.startswith('only=')]
for k, f in BUILD.items():
    if not only or k in only[0]: f()
print('TOTAL', sum(count(o) for o in parts.values()), 'triangles', flush=True)

# ---- motion: 24 frames a second; a beat takes 20 frames (72 a minute), a breath 100 frames ---------------------------------------------------------
def beats(o, clip, n):
    if not o: return
    K = []
    for i in range(n): f = 1 + i * 20; K += [(f, (1, 1, 1)), (f + 3, (1.03, 1.03, 1.03)), (f + 6, (0.925, 0.925, 0.94)), (f + 10, (0.945, 0.945, 0.96)), (f + 15, (1, 1, 1))]
    track(o, clip, K + [(1 + n * 20, (1, 1, 1))], 'scale')
def breath(clip):
    for name, s, d in (('Lungs', (1.045, 1.06, 1.035), 0), ('Diaphragm', (1, 1, 0.80), -0.3), ('Liver', None, -1.0), ('Stomach', None, -0.9)):
        o = parts.get(name)
        if not o: continue
        p = tuple(o.location)
        if s: track(o, clip, [(1, (1, 1, 1)), (40, s), (48, s), (101, (1, 1, 1))], 'scale')
        if d: track(o, clip, [(1, p), (40, (p[0], p[1], p[2] + d)), (48, (p[0], p[1], p[2] + d)), (101, p)], 'location')
        o.location = p; o.scale = (1, 1, 1)
beats(parts.get('Heart'), 'Life', 5); breath('Life'); beats(parts.get('Heart'), 'Heartbeat', 1); breath('Breathing')
for o in parts.values():
    if o.animation_data:
        for t in o.animation_data.nla_tracks: t.mute = t.name != 'Life'

# ---- pictures ------------------------------------------------------------------------------------------------------------------------------------------
def studio(): world('#8fa3bf', 0.35); light('Key', (-60, -95, 95), (0, 0, 42), 60, 120000, '#fff3e4'); light('Rim', (80, 70, 80), (0, 0, 45), 50, 130000, '#bcd4ff'); light('Fill', (75, -85, 20), (0, 0, 35), 80, 32000, '#dfe9ff')
def show(names):
    for n, o in parts.items(): o.hide_render = n not in names
if 'test' in ARGS:
    s = gpu(24); studio(); cam = camera((0, -190, 38), (0, 0, 38), 60); ALL = list(parts)
    show([n for n in ALL if n != 'Skin']); shot(OUT + '/_t1.png', 560, 860, True); show([n for n in ALL if n not in ('Skeleton', 'Skin')]); shot(OUT + '/_t2.png', 560, 860, True); cam.location = (-120, -145, 52); aim(cam, (0, 0, 38)); show(ALL); shot(OUT + '/_t3.png', 560, 860, True); cam.location = (105, 150, 50); aim(cam, (0, 0, 38)); show(['Skeleton']); shot(OUT + '/_t4.png', 560, 860, True)
if 'glb' in ARGS:
    glb(OUT + '/anatomy.glb', list(parts.values()), dim={k: 0.62 if k in ('bone', 'airway', 'cart') else 0.8 for k in M if k != 'skin'}); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'blender', 'anatomy.blend'), compress=True)
if 'stills' in ARGS:
    s = gpu(160); studio(); cam = camera((-70, -175, 50), (0, 0, 38.5), 62); show(list(parts)); shot(OUT + '/anatomy.png', 1000, 1400, True); show([n for n in parts if n in ('Heart', 'Vessels')]); cam.location = (HC[0] - 14, -62, HC[2] + 12); aim(cam, (HC[0], 0, HC[2] + 1.5)); cam.data.lens = 85; shot(OUT + '/heart.png', 1000, 1000, True)
if 'beat' in ARGS:   # one heart beat as frames, for the animated picture
    s = gpu(72); studio(); show(['Heart']); cam = camera((HC[0] - 14, -62, HC[2] + 12), (HC[0], 0, HC[2] - 0.2), 105)
    for t in parts['Heart'].animation_data.nla_tracks: t.mute = t.name != 'Heartbeat'
    os.makedirs(OUT + '/beat', exist_ok=True)
    for f in range(1, 21, 2): s.frame_set(f); shot(OUT + f'/beat/{f:02d}.png', 560, 560, True)
if 'film' in ARGS:
    s = gpu(48); studio(); world('#0d1526', 1.0); cam = camera((0, -118, 44), (0, 0, 41), 60); show([n for n in parts if n != 'Skin' and n != 'Brain']); piv = bpy.data.objects.new('P', None); s.collection.objects.link(piv); piv.location = (0, 0, 41); bpy.context.view_layer.update(); cam.parent = piv; cam.matrix_parent_inverse = piv.matrix_world.inverted()
    for f, a in ((1, -34), (121, 34)): piv.rotation_euler = (0, 0, math.radians(a)); piv.keyframe_insert('rotation_euler', frame=f)
    film(OUT + '/anatomy.mp4', 1280, 720, 1, 120, 1500)
