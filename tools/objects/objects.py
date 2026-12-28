"""Pagae Objects: the 3D icons of the app, each a small thing one could pick up. Everything is modelled here, nothing is downloaded.

    blender -b --factory-startup -P tools/objects/objects.py -- OUT_DIR [NAME,NAME...] [PIXELS] [d|l|dl]

Four materials, the same for every object:
  c  ceramic, satin glaze: pewter on a dark screen (d), graphite on a light one (l), so that the shape always stands out
  m  satin metal: thin parts, rims
  p  paper: every sheet and page
  a  the accent. It is rendered as white ceramic; the app gives it the colour of the theme (see sheet.py)
and k, black glass, for lenses, and h, the hole itself, that gives no light back.
One camera, one set of lamps. OUT_DIR/<name>_<d|l>.png is the picture, <name>_mask.png says where the accent is."""
import bpy, math, sys, os
from mathutils import Vector, Matrix

R = math.radians
sc = bpy.context.scene


# ---- materials -------------------------------------------------------------------------------------------------------------------
def principled(name, col, rough, metal=0.0, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.22
    return m


MAT = {}
LOOK = {
    'd': dict(c=((0.36, 0.385, 0.44), 0.42, 0, 0.35), m=((0.80, 0.81, 0.84), 0.26, 1, 0), p=((0.86, 0.83, 0.76), 0.75, 0, 0), a=((0.80, 0.80, 0.80), 0.36, 0, 0.45), k=((0.006, 0.006, 0.008), 0.12, 0, 0.6), h=((0.0, 0.0, 0.0), 0.9, 0, 0)),
    'l': dict(c=((0.062, 0.067, 0.082), 0.40, 0, 0.35), m=((0.42, 0.43, 0.46), 0.30, 1, 0), p=((0.74, 0.71, 0.64), 0.75, 0, 0), a=((0.80, 0.80, 0.80), 0.36, 0, 0.45), k=((0.006, 0.006, 0.008), 0.12, 0, 0.6), h=((0.0, 0.0, 0.0), 0.9, 0, 0)),
}
for k in 'cmpakh':
    MAT[k] = principled(k, (0.5, 0.5, 0.5), 0.5)


def look(v):
    for k, (col, rough, metal, coat) in LOOK[v].items():
        b = MAT[k].node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Specular IOR Level'].default_value = 0 if k == 'h' else 0.5


# ---- shapes. x to the right, z up, y away from the eye. Sizes in units; an object fills about -1..1 ----------------------------------
PARTS = []


def done(o, mat, at=(0, 0, 0), rot=(0, 0, 0), smooth=True):
    o.data.materials.clear(); o.data.materials.append(MAT[mat]); o.rotation_euler = [R(a) for a in rot]; o.location = at
    if smooth and o.type == 'MESH':
        for f in o.data.polygons:
            f.use_smooth = True
    PARTS.append(o); return o


def box(w, h, d, mat, at=(0, 0, 0), rot=(0, 0, 0), r=0.06):
    """a rounded box, w wide, h high, d deep"""
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = (w, d, h); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new('b', 'BEVEL'); b.width = min(r, w * 0.49, h * 0.49, d * 0.49); b.segments = 5; b.limit_method = 'NONE'
    bpy.ops.object.modifier_apply(modifier='b'); w2 = o.modifiers.new('n', 'WEIGHTED_NORMAL'); w2.keep_sharp = False; return done(o, mat, at, rot)


def cyl(rad, depth, mat, at=(0, 0, 0), rot=(0, 0, 0), r=0.04, top=None, n=64):
    """a rounded cylinder along z; rot turns it"""
    if top is None:
        bpy.ops.mesh.primitive_cylinder_add(radius=rad, depth=depth, vertices=n)
    else:
        bpy.ops.mesh.primitive_cone_add(radius1=rad, radius2=top, depth=depth, vertices=n)
    o = bpy.context.object; b = o.modifiers.new('b', 'BEVEL'); b.width = r; b.segments = 4; b.angle_limit = R(50); b.limit_method = 'ANGLE'; bpy.ops.object.modifier_apply(modifier='b'); o.modifiers.new('n', 'WEIGHTED_NORMAL')
    return done(o, mat, at, rot)


def ball(rad, mat, at=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=rad, segments=64, ring_count=32); o = bpy.context.object; o.scale = scale; return done(o, mat, at)


def ring(rad, tube, mat, at=(0, 0, 0), rot=(0, 0, 0), flat=1.0):
    bpy.ops.mesh.primitive_torus_add(major_radius=rad, minor_radius=tube, major_segments=96, minor_segments=24); o = bpy.context.object; o.scale = (1, 1, flat); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return done(o, mat, at, rot)


def rounded(pts, rad):
    """the corners of a polygon made round. A point may bring its own radius: (x, z, r)"""
    out, n = [], len(pts)
    for i, p in enumerate(pts):
        a, b, c = Vector(pts[i - 1][:2]), Vector(p[:2]), Vector(pts[(i + 1) % n][:2]); r = p[2] if len(p) > 2 else rad
        u, v = (a - b), (c - b); lu, lv = u.length, v.length; u.normalize(); v.normalize(); ang = u.angle(v) if lu and lv else math.pi
        if r <= 0.001 or ang > math.pi - 0.02:
            out.append(b); continue
        t = min(r / math.tan(ang / 2), lu * 0.49, lv * 0.49); p0, p1 = b + u * t, b + v * t
        for k in range(9):
            s = k / 8; out.append(p0 * (1 - s) ** 2 + b * 2 * s * (1 - s) + p1 * s * s)
    return out


def plate(pts, depth, mat, at=(0, 0, 0), rot=(0, 0, 0), rad=0.08, bevel=0.03, holes=()):
    """a flat outline (x, z) with thickness and soft edges"""
    cu = bpy.data.curves.new('pl', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = max(0.001, depth / 2 - bevel); cu.bevel_depth = bevel; cu.bevel_resolution = 4; cu.offset = -bevel
    for ps in [rounded(pts, rad)] + [rounded(h, rad) for h in holes]:
        s = cu.splines.new('POLY'); s.points.add(len(ps) - 1); s.use_cyclic_u = True
        for q, v in zip(s.points, ps):
            q.co = (v[0], v[1], 0, 1)
    o = bpy.data.objects.new('pl', cu); sc.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.convert(target='MESH'); o = bpy.context.object
    o.data.transform(Matrix.Rotation(R(90), 4, 'X')); e = o.modifiers.new('e', 'EDGE_SPLIT'); e.split_angle = R(40); return done(o, mat, at, rot)


def tube(pts, rad, mat, at=(0, 0, 0), rot=(0, 0, 0), smooth=True):
    """a round line through points (x, y, z)"""
    cu = bpy.data.curves.new('tu', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = rad; cu.bevel_resolution = 8; cu.use_fill_caps = True; cu.resolution_u = 16
    s = cu.splines.new('BEZIER' if smooth else 'POLY')
    if smooth:
        s.bezier_points.add(len(pts) - 1)
        for q, v in zip(s.bezier_points, pts):
            q.co = v; q.handle_left_type = q.handle_right_type = 'AUTO'
    else:
        s.points.add(len(pts) - 1)
        for q, v in zip(s.points, pts):
            q.co = (*v, 1)
    o = bpy.data.objects.new('tu', cu); sc.collection.objects.link(o); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.convert(target='MESH'); o = done(bpy.context.object, mat, at, rot)
    M = Matrix.Translation(at) @ (Matrix.Rotation(R(rot[2]), 4, 'Z') @ Matrix.Rotation(R(rot[1]), 4, 'Y') @ Matrix.Rotation(R(rot[0]), 4, 'X'))
    for v in (pts[0], pts[-1]):
        ball(rad, mat, M @ Vector(v))
    return o


def page(w, h, mat, at=(0, 0, 0), rot=(0, 0, 0), bend=0.0, t=0.03, spine=True, n=24):
    """a sheet whose far edge rises: x from 0 (the spine) to w, y is the thickness; lies in the x-z plane"""
    vs, fs = [], []
    for i in range(n + 1):
        u = i / n; x = w * (math.sin(u * math.pi / 2 * 0.9) / math.sin(math.pi / 2 * 0.9) if bend else u); y = -bend * (math.sin(u * math.pi) * 0.75 + u * u * 0.35)
        for z in (0, h):
            vs += [(x, y, z), (x, y + t, z)]
    for i in range(n):
        a, b = i * 4, i * 4 + 4; fs += [(a, b, b + 2, a + 2), (a + 1, a + 3, b + 3, b + 1), (a, a + 1, b + 1, b), (a + 2, b + 2, b + 3, a + 3)]
    e = n * 4; fs += [(0, 2, 3, 1), (e, e + 1, e + 3, e + 2)]
    me = bpy.data.meshes.new('pg'); me.from_pydata(vs, [], fs); me.update(); o = bpy.data.objects.new('pg', me); sc.collection.objects.link(o); o.modifiers.new('e', 'EDGE_SPLIT').split_angle = R(40); return done(o, mat, at, rot)


def pencil(at, rot, s=1.0, mat='a'):
    """tip at the origin of the pencil, body along +z"""
    M = Matrix.Translation(at) @ (Matrix.Rotation(R(rot[1]), 4, 'Y') @ Matrix.Rotation(R(rot[0]), 4, 'X'))
    put = lambda z: M @ Vector((0, 0, z * s))
    cyl(0.03 * s, 0.12 * s, 'k', put(0.05), rot, 0.005, top=0.055 * s) if False else None
    cyl(0.025 * s, 0.30 * s, 'p', put(0.15), rot, 0.004, top=0.145 * s); cyl(0.145 * s, 0.95 * s, mat, put(0.77), rot, 0.02); cyl(0.152 * s, 0.14 * s, 'm', put(1.30), rot, 0.02); cyl(0.14 * s, 0.16 * s, 'c', put(1.44), rot, 0.06)


def sheet(w=1.05, h=1.4, at=(0, 0, 0), rot=(0, 0, 0), t=0.07, fold=0.0, mat='p'):
    if fold:
        f = fold; plate([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2 - f, 0.01), (w / 2 - f, h / 2, 0.01), (-w / 2, h / 2)], t, mat, at, rot, 0.10, 0.018)
        plate([(w / 2 - f, h / 2 - 0.01, 0.01), (w / 2 - f, h / 2 - f, 0.05), (w / 2 - 0.01, h / 2 - f, 0.01)], t * 0.7, 'm', (at[0], at[1] - t * 0.75, at[2]), rot, 0.02, 0.012)
    else:
        plate([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], t, mat, at, rot, 0.10, 0.018)


def bar(w, at, mat='a', h=0.11, d=0.09):
    box(w, h, d, mat, at, r=h * 0.45)


def arrow(z0, z1, mat='a', wing=0.42, w=0.25, d=0.30, y=0):
    """an arrow along z from z0 to its tip at z1 (always drawn downwards, then turned: Blender leaves a hole in the outline that points up)"""
    n = abs(z1 - z0); p = [(-w / 2, n), (-w / 2, wing), (-wing, wing), (0, 0), (wing, wing), (w / 2, wing), (w / 2, n)]
    plate(p, d, mat, (0, y, z1), (0, 180 if z1 > z0 else 0, 0), rad=0.05, bevel=0.035)


def tray(mat='c'):
    plate([(-0.85, 0.0), (-0.85, -0.72, 0.2), (0.85, -0.72, 0.2), (0.85, 0.0), (0.60, 0.0), (0.60, -0.47, 0.1), (-0.60, -0.47, 0.1), (-0.60, 0.0)], 0.5, mat, rad=0.09, bevel=0.05)


def bubble(w, h, mat, at, tail=1, d=0.34):
    a, b = w / 2, h / 2; t = [(tail * a * 0.62, -b), (tail * a * 0.62, -b - 0.30, 0.04), (tail * a * 0.12, -b)]
    p = [(-a, -b), *(t[::-1] if tail > 0 else t), (a, -b), (a, b), (-a, b)]
    plate(p, d, mat, at, rad=min(a, b) * 0.62, bevel=0.06)


def check(mat='a', at=(0, 0, 0), s=1.0, d=0.2):
    plate([(-0.42 * s, 0.02 * s), (-0.27 * s, 0.17 * s), (-0.09 * s, -0.02 * s), (0.30 * s, 0.38 * s), (0.45 * s, 0.23 * s), (-0.09 * s, -0.32 * s)], d, mat, at, rad=0.045 * s, bevel=0.03)


# ---- the objects -------------------------------------------------------------------------------------------------------------------
def home(t=0):
    plate([(-0.62, -0.78, 0.1), (0.62, -0.78, 0.1), (0.62, 0.12), (0, 0.66), (-0.62, 0.12)], 0.95, 'c', bevel=0.05)
    for s in (-1, 1):
        box(1.06, 0.17, 1.10, 'a', (s * 0.375, 0, 0.42), (0, s * 41, 0), 0.06)
    box(0.36, 0.62, 0.05, 'k', (0, -0.478, -0.44), r=0.02); o = box(0.34, 0.60, 0.05, 'p', (0, 0, 0), r=0.02)
    a = R(-78 * t); o.rotation_euler = (0, 0, a); o.location = (-0.17 + 0.17 * math.cos(a), -0.52 + 0.17 * math.sin(a), -0.44)
    box(0.17, 0.34, 0.17, 'm', (0.36, 0.1, 0.70), r=0.03)


def upright(w, h, d, mat, x, tilt=0, y=0, band=True, z0=-0.78):
    """a book standing with its spine to the eye"""
    c = Matrix.Translation((x, y, z0)) @ Matrix.Rotation(R(tilt), 4, 'Y'); at = lambda p: c @ Vector(p); q = (0, tilt, 0)
    box(w, h, d, mat, at((0, 0, h / 2)), q, 0.055); box(w * 0.66, h * 0.985, d * 0.9, 'p', at((0, 0.07, h / 2 + 0.028)), q, 0.02)
    if band:
        for z in (0.17, 0.83):
            box(w * 1.012, 0.055, 0.1, 'm', at((0, -d / 2 + 0.045, h * z)), q, 0.012)


def library(t=0):
    upright(0.40, 1.50, 1.0, 'c', -0.62 - 0.10 * t, -5 * t); upright(0.44, 1.30, 1.0, 'a', -0.16, 0, -0.32 * math.sin(t * math.pi)); upright(0.38, 1.46, 1.0, 'c', 0.44 + 0.08 * t, 13 + 5 * t)


def efai(t=0):
    """Efai: the hole, the thin ring of light round it, its light bent over the top, and the disc of its matter, one arm that winds in"""
    ball(0.47, 'h'); d = Vector((-0.42, -1, 0.40)).normalized(); face = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    o = ring(0.535, 0.040, 'm'); o.matrix_world = face
    pts = [(0.70 * math.cos(R(q)), 0.70 * math.sin(R(q)), 0) for q in range(2, 179, 11)]; n0 = len(PARTS); tube(pts, 0.055, 'a')
    for o in PARTS[n0:]:
        o.matrix_world = face @ o.matrix_world
    n = 120; vs, fs = [], []; a0 = 2.2 - math.pi * 2 * t
    for k in range(n + 1):
        u = k / n; an = a0 + u * math.pi * 2.16; w = min(1, u * 5 + 0.12) * (1 - 0.72 * u) * min(1, (1 - u) * 9 + 0.1); r1 = 1.05 - 0.17 * u; r0 = r1 - 0.40 * w - 0.03; z = 0.05 * (0.5 - u)
        for rr, zz in ((r0, z - 0.02), (r1, z - 0.045 * w - 0.012), (r1, z + 0.045 * w + 0.012), (r0, z + 0.02)):
            vs.append((rr * math.cos(an), rr * math.sin(an), zz))
    for k in range(n):
        for j in range(4):
            p, q = k * 4 + j, k * 4 + (j + 1) % 4; fs.append((p, q, q + 4, p + 4))
    fs += [(3, 2, 1, 0), (n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3)]
    me = bpy.data.meshes.new('e'); me.from_pydata(vs, [], fs); me.update(); o = bpy.data.objects.new('e', me); sc.collection.objects.link(o); m = o.modifiers.new('b', 'BEVEL'); m.width = 0.012; m.segments = 3; m.limit_method = 'ANGLE'; done(o, 'a', rot=(-4, 14, 0))


def create(t=0):
    sheet(1.16, 1.46, (-0.14, 0.10, -0.02), (0, -6, 0), 0.09); sheet(1.16, 1.46, (-0.08, 0.0, 0.0), (0, 0, 0), 0.09)
    x = -0.36 + 0.62 * t; z = -0.30 + 0.10 * math.sin(t * 9); w = 0.05 + 0.62 * t
    if t > 0.02:
        bar(w, (-0.36 + w / 2, -0.07, -0.34), 'a', 0.07, 0.05)
    bar(0.62, (-0.18, -0.07, 0.36), 'm', 0.08, 0.05); bar(0.44, (-0.27, -0.07, 0.14), 'm', 0.08, 0.05); pencil((x, -0.12, z), (16, 40, 0), 0.92)


def social(t=0):
    bubble(1.25, 0.86, 'c', (-0.24, 0.18, 0.30), -1); bubble(1.10, 0.74, 'a', (0.30, -0.22, -0.18 + 0.10 * math.sin(t * math.pi)), 1)
    for i in (-1, 0, 1):
        ball(0.07, 'p', (0.30 + i * 0.24, -0.40, -0.18 + 0.10 * math.sin(t * math.pi)))


def open_file():
    plate([(-0.90, -0.68), (0.90, -0.68), (0.90, 0.50), (0.02, 0.50), (-0.14, 0.70), (-0.90, 0.70)], 0.14, 'c', (0, 0.22, 0), rad=0.12)
    sheet(1.30, 1.02, (0.02, 0.10, 0.20), (0, 3, 0), 0.06); sheet(1.30, 1.02, (-0.02, 0.0, 0.12), (0, -2, 0), 0.06)
    plate([(-0.90, -0.68), (0.90, -0.68), (0.96, 0.26), (-0.96, 0.26)], 0.14, 'a', (0, -0.16, -0.02), (12, 0, 0), rad=0.12)


def doc():
    sheet(1.08, 1.42, (0.16, 0.22, 0.05), (0, 7, 0), 0.07); sheet(1.08, 1.42, (0.06, 0.10, 0.02), (0, 3, 0), 0.07); sheet(1.08, 1.42, (-0.06, -0.02, 0), (0, 0, 0), 0.07, 0.34)
    for z, w in ((0.10, 0.70), (-0.14, 0.70), (-0.38, 0.46)):
        bar(w, (-0.41 + w / 2, -0.08, z))


def blank():
    sheet(1.12, 1.46, (0.10, 0.12, 0.03), (0, 5, 0), 0.07); sheet(1.12, 1.46, (-0.03, 0, 0), (0, 0, 0), 0.08, 0.36); box(0.56, 0.15, 0.12, 'a', (-0.03, -0.09, -0.12), r=0.05); box(0.15, 0.56, 0.12, 'a', (-0.03, -0.09, -0.12), r=0.05)


def scan():
    sheet(0.92, 1.16, (0, 0.05, 0), (0, 0, 0), 0.07)
    for sx in (-1, 1):
        for sz in (-1, 1):
            plate([(sx * 0.86, sz * 0.86), (sx * 0.36, sz * 0.86), (sx * 0.36, sz * 0.70), (sx * 0.70, sz * 0.70), (sx * 0.70, sz * 0.36), (sx * 0.86, sz * 0.36)][::(1 if sx * sz < 0 else -1)], 0.18, 'c', (0, 0.02, 0), rad=0.05)
    box(1.62, 0.15, 0.20, 'a', (0, -0.10, 0), r=0.07)


def notebook():
    box(1.14, 1.50, 0.10, 'c', (0.06, 0.22, 0), r=0.05); box(1.06, 1.40, 0.24, 'p', (0.06, 0.06, 0), r=0.03); box(1.14, 1.50, 0.10, 'a', (0.06, -0.12, 0), r=0.05); box(0.58, 0.32, 0.05, 'p', (0.14, -0.18, 0.28), r=0.02)
    for z in (-0.50, -0.17, 0.17, 0.50):
        ring(0.17, 0.045, 'm', (-0.50, 0.03, z), (0, 0, 0))


def study():
    plate([(-0.98, 0), (0, -0.52), (0.98, 0), (0, 0.52)], 0.13, 'c', (0, 0, 0.30), (-90 + 14, 0, 0), rad=0.05); cyl(0.50, 0.46, 'c', (0, 0.0, -0.02), r=0.05, top=0.46)
    tube([(0, -0.1, 0.38), (0.45, -0.32, 0.34), (0.70, -0.42, 0.22), (0.72, -0.44, -0.12)], 0.035, 'a'); cyl(0.05, 0.10, 'm', (0.72, -0.44, -0.16), r=0.02); cyl(0.11, 0.34, 'a', (0.72, -0.44, -0.36), r=0.03, top=0.06); ball(0.075, 'a', (0, -0.08, 0.39))


def quick():
    plate([(0.16, 0.92), (-0.58, -0.12), (-0.08, -0.12), (-0.22, -0.92), (0.58, 0.20), (0.08, 0.20)], 0.36, 'a', rad=0.06, bevel=0.06)


def frame(w, h, y, rot, x=0, z=0, acc=True):
    box(w, h, 0.12, 'p', (x, y, z), (0, rot, 0), 0.05)


def album():
    box(1.48, 1.18, 0.10, 'c', (0.10, 0.24, 0.12), (0, 8, 0), 0.07); box(1.52, 1.20, 0.12, 'p', (-0.04, 0.0, -0.06), r=0.07); box(1.30, 0.98, 0.05, 'c', (-0.04, -0.055, -0.06), r=0.03)
    plate([(-0.64, -0.40, 0.02), (-0.20, 0.16), (0.08, -0.12), (0.26, 0.06), (0.60, -0.40, 0.02)], 0.09, 'a', (-0.04, -0.09, -0.10), rad=0.05, bevel=0.02); ball(0.12, 'm', (0.30, -0.10, 0.20), (1, 0.6, 1))


def book(t=0):
    """the open book: two boards, a swell of pages on each side, one leaf in the air"""
    q = -58
    M = Matrix.Rotation(R(q), 4, 'X')
    for s in (-1, 1):
        for i, (w, b) in enumerate(((0.90, 0.17), (0.885, 0.21), (0.87, 0.25), (0.85, 0.29))):
            o = page(w, 1.16, 'p', bend=b, t=0.035)
            o.matrix_world = Matrix.Translation((0, 0.02, -0.02)) @ M @ Matrix.Scale(s, 4, (1, 0, 0)) @ Matrix.Translation((0, -i * 0.045, -0.58))
        o = box(0.98, 1.28, 0.07, 'c', r=0.03); o.matrix_world = Matrix.Translation((0, 0.02, -0.02)) @ M @ Matrix.Translation((s * 0.50, 0.075, 0))
    o = page(0.80, 1.12, 'p', bend=0.42, t=0.03); ang = 52 + 92 * t
    o.matrix_world = Matrix.Translation((0, 0.02, -0.02)) @ M @ Matrix.Translation((0, -0.17, -0.56)) @ Matrix.Rotation(R(-ang), 4, 'Z')
    o = box(0.12, 1.62, 0.03, 'a', r=0.012); o.matrix_world = Matrix.Translation((0, 0.02, -0.02)) @ M @ Matrix.Translation((0.30, -0.42, -0.22))


def slides():
    box(1.72, 1.08, 0.13, 'c', (0, 0, 0.20), r=0.08); box(1.52, 0.88, 0.06, 'p', (0, -0.06, 0.20), r=0.04); cyl(0.05, 0.62, 'm', (0, 0.05, -0.55), r=0.02); box(0.86, 0.10, 0.36, 'm', (0, 0.05, -0.86), r=0.04)
    for x, h in ((-0.42, 0.30), (-0.05, 0.48), (0.32, 0.66)):
        box(0.24, h, 0.12, 'a', (x + 0.05, -0.12, -0.16 + h / 2), r=0.04)


def lesson():
    bubble(1.66, 1.16, 'c', (0, 0, 0.16), -1, 0.40); check('a', (0.0, -0.24, 0.14), 1.12, 0.18)


def film():
    box(1.62, 1.00, 0.34, 'c', (0, 0, -0.26), r=0.09); plate([(-0.20, 0.28), (-0.20, -0.28), (0.32, 0)], 0.14, 'a', (0, -0.22, -0.26), rad=0.06)
    box(1.62, 0.26, 0.34, 'c', (0.0, 0, 0.56), (0, -14, 0), 0.05)
    for i in range(4):
        plate([(-0.10, -0.12), (0.06, -0.12), (0.14, 0.12), (-0.02, 0.12)], 0.05, 'p', (-0.62 + i * 0.42, -0.18, 0.56 + (-0.62 + i * 0.42) * 0.25), (0, -14, 0), rad=0.01, bevel=0.01)


def imp():
    tray(); arrow(0.95, -0.28)


def export():
    tray(); arrow(-0.30, 0.95)


def download():
    box(1.50, 0.22, 0.60, 'c', (0, 0, -0.74), r=0.08); arrow(0.92, -0.48, w=0.30, wing=0.50, d=0.34)


def share():
    a, b, c = (-0.62, 0, 0), (0.55, 0, 0.60), (0.55, 0, -0.60)
    tube([a, b], 0.075, 'm', smooth=False); tube([a, c], 0.075, 'm', smooth=False); ball(0.31, 'a', a); ball(0.27, 'c', b); ball(0.27, 'c', c)


def search():
    ring(0.52, 0.13, 'c', (-0.16, 0, 0.18), (90, 0, 0)); cyl(0.47, 0.05, 'm', (-0.16, 0.02, 0.18), (90, 0, 0), 0.01); cyl(0.13, 0.72, 'a', (0.52, 0, -0.52), (0, -45, 0), 0.06); cyl(0.10, 0.18, 'm', (0.27, 0, -0.26), (0, -45, 0), 0.02)


def settings():
    n, p = 8, []
    for i in range(n):
        for da, r in ((-0.27, 0.70), (-0.17, 0.95), (0.17, 0.95), (0.27, 0.70)):
            a = 2 * math.pi * i / n + da * 1.05; p.append((r * math.sin(a), r * math.cos(a)))
    hole = [(0.36 * math.cos(a), 0.36 * math.sin(a), 0) for a in [2 * math.pi * k / 48 for k in range(48)]]
    plate(p[::-1], 0.42, 'c', rad=0.05, bevel=0.05, holes=[hole]); ring(0.36, 0.085, 'a', (0, -0.18, 0), (90, 0, 0)); cyl(0.36, 0.10, 'k', (0, 0.12, 0), (90, 0, 0), 0.01)


def profile():
    ball(0.40, 'c', (0, 0, 0.42)); plate([(-0.78, -0.80, 0.12), (0.78, -0.80, 0.12), (0.70, -0.26, 0.34), (0.34, -0.06, 0.2), (-0.34, -0.06, 0.2), (-0.70, -0.26, 0.34)], 0.52, 'a', rad=0.2, bevel=0.10)


def voice(t=0):
    for i, h in enumerate((0.46, 1.02, 1.62, 0.88, 0.40)):
        h2 = h * (1 - 0.45 * math.sin(t * math.pi * 2 + i * 1.3) ** 2 if t else 1); box(0.20, h2, 0.26, 'a' if i in (1, 2, 3) else 'c', (-0.72 + i * 0.36, 0, 0), r=0.10)


def mic():
    box(0.52, 1.02, 0.52, 'a', (0, 0, 0.36), r=0.255); tube([(-0.50, 0, 0.28), (-0.46, 0, -0.10), (0, 0, -0.40), (0.46, 0, -0.10), (0.50, 0, 0.28)], 0.06, 'm'); cyl(0.06, 0.34, 'm', (0, 0, -0.58), r=0.02); box(0.70, 0.12, 0.40, 'c', (0, 0, -0.80), r=0.05)
    for z in (0.28, 0.44, 0.60):
        box(0.54, 0.03, 0.54, 'c', (0, 0, z), r=0.013)


def camera():
    box(1.66, 1.08, 0.52, 'c', (0, 0, -0.10), r=0.14); box(0.62, 0.26, 0.44, 'c', (-0.05, 0, 0.50), r=0.08); cyl(0.40, 0.26, 'm', (0, -0.30, -0.10), (90, 0, 0), 0.04); cyl(0.32, 0.06, 'k', (0, -0.42, -0.10), (90, 0, 0), 0.02); ball(0.09, 'p', (-0.10, -0.42, 0.02), (1, 0.3, 1)); cyl(0.11, 0.12, 'a', (0.56, 0, 0.48), r=0.03)


def table():
    box(1.56, 1.34, 0.12, 'p', (0, 0.05, 0), r=0.08); box(1.56, 0.34, 0.16, 'c', (0, 0.0, 0.50), r=0.07)
    for i in range(3):
        for j in range(3):
            box(0.44, 0.24, 0.09, 'a' if (i, j) in ((0, 0), (1, 1), (2, 1), (1, 2)) else 'm', (-0.50 + i * 0.50, -0.05, 0.12 - j * 0.31), r=0.04)


def trash():
    cyl(0.50, 1.10, 'c', (0, 0, -0.26), r=0.06, top=0.62); cyl(0.70, 0.13, 'a', (0, -0.02, 0.42), (6, 0, 0), 0.05); tube([(-0.20, 0, 0.48), (-0.18, 0, 0.66), (0.18, 0, 0.66), (0.20, 0, 0.48)], 0.055, 'm')
    for x in (-0.26, 0, 0.26):
        box(0.07, 0.62, 0.06, 'm', (x, -0.50, -0.26), (6, x * 14, 0), 0.03)


def bookmark():
    sheet(1.10, 1.50, (0, 0.10, 0), (0, 0, 0), 0.10); plate([(-0.24, 0.90), (-0.24, -0.34, 0.03), (0, -0.12, 0.03), (0.24, -0.34, 0.03), (0.24, 0.90)], 0.13, 'a', (0.18, -0.05, 0), rad=0.04)
    bar(0.32, (-0.30, 0.03, -0.42), 'm', 0.08, 0.05); bar(0.70, (-0.11, 0.03, -0.58), 'm', 0.08, 0.05)


def palette():
    n = 40; p = [(0.92 * math.cos(2 * math.pi * k / n), 0.80 * math.sin(2 * math.pi * k / n), 0) for k in range(n)]; hole = [(0.42 + 0.17 * math.cos(2 * math.pi * k / 24), -0.36 + 0.15 * math.sin(2 * math.pi * k / 24), 0) for k in range(24)]
    plate(p, 0.20, 'c', rad=0, bevel=0.06, holes=[hole])
    for (x, z), m in zip(((-0.52, 0.02), (-0.30, 0.42), (0.18, 0.50), (0.58, 0.18), (-0.34, -0.40)), 'apama'):
        ball(0.16, m, (x, -0.10, z), (1, 0.55, 1))


def quality():
    """a cube of three layers, finer towards the top"""
    for z, m, k in ((-0.50, 'c', 1.0), (0.0, 'm', 1.0), (0.50, 'a', 1.0)):
        box(1.10 * k, 0.32, 1.10 * k, m, (0, 0, z), (0, 0, 45), 0.07)


def sound():
    plate([(-0.80, -0.26), (-0.42, -0.26), (0.06, -0.66), (0.06, 0.66), (-0.42, 0.26), (-0.80, 0.26)], 0.42, 'c', rad=0.07, bevel=0.06)
    for r, a in ((0.34, 42), (0.68, 46)):
        tube([(0.10 + r * math.cos(R(q)), 0, r * math.sin(R(q))) for q in (-a, -a / 2, 0, a / 2, a)], 0.075, 'a')


def access():
    ring(0.80, 0.075, 'c', rot=(90, 0, 0)); ball(0.14, 'a', (0, 0, 0.42)); tube([(-0.40, 0, 0.16), (0, -0.02, 0.12), (0.40, 0, 0.16)], 0.075, 'a'); tube([(0, 0, 0.12), (0, 0, -0.16)], 0.10, 'a', smooth=False); tube([(0, 0, -0.14), (-0.20, 0, -0.54)], 0.075, 'a', smooth=False); tube([(0, 0, -0.14), (0.20, 0, -0.54)], 0.075, 'a', smooth=False)


def shield():
    plate([(0, 0.92, 0.1), (-0.76, 0.62), (-0.72, -0.18, 0.4), (0, -0.92, 0.12), (0.72, -0.18, 0.4), (0.76, 0.62)], 0.34, 'c', rad=0.12, bevel=0.09); check('a', (0, -0.20, 0.04), 0.98, 0.16)


def gift():
    box(1.30, 0.90, 1.0, 'c', (0, 0, -0.34), r=0.07); box(1.46, 0.28, 1.14, 'c', (0, 0, 0.24), r=0.07); box(0.26, 0.92, 1.03, 'a', (0, 0, -0.34), r=0.03); box(0.26, 0.30, 1.17, 'a', (0, 0, 0.24), r=0.04)
    for s in (-1, 1):
        ring(0.24, 0.075, 'a', (s * 0.24, 0, 0.60), (90, s * 24, 0), 1.7)


def globe():
    ball(0.74, 'c'); ring(0.76, 0.05, 'a', rot=(0, 0, 0)); ring(0.76, 0.05, 'a', rot=(90, 0, 62)); ring(0.60, 0.035, 'm', (0, 0, 0.46)); ring(0.60, 0.035, 'm', (0, 0, -0.46))


def cloud():
    for x, z, r in ((-0.50, -0.10, 0.36), (0.02, 0.18, 0.52), (0.52, -0.08, 0.38)):
        ball(r, 'c', (x, 0, z), (1, 0.72, 1))
    box(1.50, 0.50, 0.52, 'c', (0, 0, -0.24), r=0.24); arrow(-0.92, 0.06, 'a', 0.30, 0.16, 0.2, -0.36)


def info():
    cyl(0.84, 0.30, 'c', rot=(90, 0, 0), r=0.10); ball(0.13, 'a', (0, -0.16, 0.38), (1, 0.7, 1)); box(0.22, 0.66, 0.18, 'a', (0, -0.16, -0.18), r=0.09)


def bell():
    pr = [(0.0, 0.62), (0.22, 0.60), (0.40, 0.42), (0.46, 0.10), (0.50, -0.20), (0.62, -0.44), (0.70, -0.56)]; n = 48; vs, fs = [], []
    for r, z in pr:
        vs += [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z) for k in range(n)]
    for i in range(len(pr) - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n; fs.append((a, a + n, b + n, b))
    me = bpy.data.meshes.new('bell'); me.from_pydata(vs, [], fs); me.update(); o = bpy.data.objects.new('bell', me); sc.collection.objects.link(o); o.modifiers.new('s', 'SOLIDIFY').thickness = 0.07; u = o.modifiers.new('u', 'SUBSURF'); u.render_levels = 2; done(o, 'c'); ring(0.70, 0.06, 'm', (0, 0, -0.57)); ball(0.18, 'a', (0, -0.05, -0.72)); ball(0.12, 'm', (0, 0, 0.70))


def clock():
    cyl(0.86, 0.32, 'c', rot=(90, 0, 0), r=0.09); cyl(0.68, 0.05, 'p', (0, -0.15, 0), (90, 0, 0), 0.01); box(0.11, 0.52, 0.08, 'a', (0, -0.20, 0.20), r=0.05); box(0.38, 0.11, 0.08, 'a', (0.15, -0.22, -0.01), r=0.05); ball(0.09, 'm', (0, -0.22, 0))


def newchat():
    bubble(1.62, 1.16, 'c', (0, 0, 0.16), -1, 0.40); box(0.66, 0.17, 0.16, 'a', (0, -0.24, 0.16), r=0.07); box(0.17, 0.66, 0.16, 'a', (0, -0.24, 0.16), r=0.07)


def drive():
    for z, m in ((-0.52, 'c'), (0.0, 'c'), (0.52, 'c')):
        cyl(0.74, 0.40, m, (0, 0, z), r=0.08); ball(0.07, 'a', (0.26, -0.70, z), (1, 0.6, 1)); box(0.40, 0.06, 0.05, 'm', (-0.18, -0.725, z), (0, 0, -8), 0.02)


def moon():
    """a lamp that is half day and half night: light and dark"""
    n = 40; out = [(0.80 * math.cos(a), 0.80 * math.sin(a), 0) for a in [math.pi / 2 + math.pi * k / n for k in range(n + 1)]]; other = [(0.80 * math.cos(a), 0.80 * math.sin(a), 0) for a in [-math.pi / 2 + math.pi * k / n for k in range(n + 1)]]
    plate(out, 0.34, 'c', (-0.02, 0, 0), rad=0, bevel=0.06); plate(other, 0.34, 'a', (0.02, 0, 0), rad=0, bevel=0.06)


def heart():
    p, last = [], None
    for k in range(720):                                                                    # evenly spaced, or the soft edge folds at the tip
        a = 2 * math.pi * k / 720; v = Vector((0.80 * math.sin(a) ** 3, 0.05 * (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a))))
        if last is None or (v - last).length > 0.085:
            p.append((v.x, v.y, 0.03)); last = v
    plate(p[::-1], 0.42, 'a', (0, 0, 0.06), rad=0.03, bevel=0.07)


def chart():
    box(1.70, 0.13, 0.62, 'c', (0, 0, -0.80), r=0.05)
    for x, h, m in ((-0.54, 0.62, 'c'), (0, 1.02, 'm'), (0.54, 1.46, 'a')):
        box(0.38, h, 0.40, m, (x, 0, -0.72 + h / 2), r=0.07)


def lock():
    box(1.16, 0.92, 0.46, 'c', (0, 0, -0.34), r=0.13); tube([(-0.34, 0, 0.08), (-0.34, 0, 0.42), (0, 0, 0.76), (0.34, 0, 0.42), (0.34, 0, 0.08)], 0.09, 'm'); cyl(0.13, 0.08, 'a', (0, -0.24, -0.26), (90, 0, 0), 0.02); box(0.10, 0.26, 0.08, 'a', (0, -0.24, -0.42), r=0.03)


def sample():
    """three covers fanned out: the sample documents"""
    box(0.90, 1.22, 0.10, 'c', (-0.34, 0.20, 0.0), (0, -14, 0), 0.06); box(0.90, 1.22, 0.10, 'p', (0.0, 0.06, 0.04), (0, 0, 0), 0.06); box(0.90, 1.22, 0.10, 'a', (0.34, -0.10, -0.02), (0, 14, 0), 0.06); ring(0.20, 0.05, 'm', (0.36, -0.17, 0.08), (90, 0, 0)); ball(0.12, 'k', (0.36, -0.15, 0.08))


def letter(ch, size, mat, at, rot=(0, 0, 0), d=0.12):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = ch; cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = d / 2; cu.bevel_depth = 0.02; cu.offset = 0.022
    o = bpy.data.objects.new('t', cu); sc.collection.objects.link(o); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.convert(target='MESH'); o = bpy.context.object
    o.data.transform(Matrix.Rotation(R(90), 4, 'X')); o.modifiers.new('e', 'EDGE_SPLIT').split_angle = R(40); return done(o, mat, at, rot)


def draw():
    tube([(-0.86, 0, -0.62), (-0.52, 0, -0.40), (-0.22, 0, -0.72), (0.16, 0, -0.50), (0.62, 0, -0.74)], 0.07, 'm'); pencil((-0.52, -0.06, -0.52), (10, 42, 0), 1.12)


def marker():
    bar(1.62, (0, 0.05, -0.74), 'a', 0.20, 0.10); M = Matrix.Translation((-0.34, -0.04, -0.62)) @ Matrix.Rotation(R(34), 4, 'Y'); q = (0, 34, 0); at = lambda z: M @ Vector((0, 0, z))
    plate([(-0.13, 0.0, 0.01), (0.13, 0.12, 0.01), (0.13, 0.30, 0.01), (-0.13, 0.30, 0.01)], 0.16, 'a', at(0), q, 0.02, 0.02); box(0.38, 0.30, 0.32, 'm', at(0.40), q, 0.05); box(0.52, 0.92, 0.42, 'c', at(1.02), q, 0.09); box(0.53, 0.14, 0.43, 'a', at(1.10), q, 0.05)


def translate():
    box(1.00, 1.00, 0.24, 'c', (-0.38, 0.16, 0.34), r=0.14); letter('A', 0.86, 'p', (-0.38, 0.02, 0.34)); box(0.98, 0.98, 0.24, 'a', (0.38, -0.20, -0.32), r=0.14); letter('\u042f', 0.80, 'p', (0.38, -0.34, -0.32))


def cmap():
    a, b, c = (0, 0, 0.58), (-0.60, 0, -0.50), (0.60, 0, -0.50); tube([a, b], 0.06, 'm', smooth=False); tube([a, c], 0.06, 'm', smooth=False); tube([b, c], 0.06, 'm', smooth=False); box(0.66, 0.50, 0.34, 'a', a, r=0.13); box(0.58, 0.46, 0.34, 'c', b, r=0.13); box(0.58, 0.46, 0.34, 'c', c, r=0.13)


def analyse():
    sheet(1.12, 1.46, (-0.20, 0.10, 0.06), (0, 0, 0), 0.08)
    for z, w in ((0.48, 0.70), (0.24, 0.70), (0.0, 0.42)):
        bar(w, (-0.56 + w / 2, 0.03, z), 'm', 0.09, 0.06)
    ring(0.33, 0.09, 'a', (0.28, -0.14, -0.26), (90, 0, 0)); cyl(0.29, 0.04, 'c', (0.28, -0.12, -0.26), (90, 0, 0), 0.01); cyl(0.09, 0.44, 'a', (0.68, -0.14, -0.66), (0, -45, 0), 0.04)


def swap():
    for z, s, m in ((0.36, 1, 'a'), (-0.36, -1, 'c')):
        n = len(PARTS); arrow(-0.80, 0.86, m, 0.40, 0.24, 0.28); o = PARTS[n]; o.rotation_euler = (0, R(180 + 90 * s), 0); o.location = (0.84 * s, 0, z)


def comic():
    box(1.60, 1.60, 0.10, 'c', (0, 0.10, 0), r=0.08)
    for x, z, w, h, m in ((-0.24, 0.40, 0.98, 0.64, 'p'), (0.52, 0.40, 0.42, 0.64, 'a'), (-0.48, -0.36, 0.50, 0.74, 'a'), (0.28, -0.36, 0.90, 0.74, 'p')):
        box(w, h, 0.10, m, (x, 0.02, z), r=0.03)
    bubble(0.56, 0.30, 'c', (-0.24, -0.08, 0.46), -1, 0.10); ball(0.15, 'c', (0.28, -0.06, -0.26), (1, 0.6, 1)); plate([(-0.05, -0.70, 0.02), (0.61, -0.70, 0.02), (0.50, -0.46), (0.06, -0.46)], 0.10, 'c', (0, -0.06, 0), rad=0.08)


def letters():
    letter('A', 1.75, 'c', (-0.36, 0, 0.0), d=0.34); letter('a', 1.35, 'a', (0.62, -0.06, -0.10), d=0.34)


def contents():
    box(1.40, 1.62, 0.10, 'p', (0, 0.08, 0), r=0.09)
    for i, m in enumerate('aaa'):
        z = 0.46 - i * 0.46; ball(0.10, m, (-0.46, -0.02, z), (1, 0.7, 1)); bar((0.74, 0.60, 0.70)[i], (-0.24 + (0.74, 0.60, 0.70)[i] / 2, -0.01, z), 'c', 0.13, 0.10)


def reflow():
    box(1.16, 1.66, 0.16, 'c', (0, 0.06, 0), r=0.15); box(0.98, 1.38, 0.06, 'p', (0, -0.03, 0.0), r=0.06)
    for i, w in enumerate((0.72, 0.72, 0.72, 0.40)):
        bar(w, (-0.36 + w / 2, -0.08, 0.42 - i * 0.28), 'a' if i == 1 else 'c', 0.12, 0.08)


def timer():
    cyl(0.74, 0.34, 'c', (0, 0, -0.12), (90, 0, 0), 0.10); cyl(0.57, 0.05, 'p', (0, -0.16, -0.12), (90, 0, 0), 0.01); box(0.20, 0.20, 0.20, 'm', (0, 0, 0.68), r=0.04); box(0.44, 0.15, 0.26, 'a', (0, 0, 0.82), r=0.06)
    n = 24; plate([(0, 0, 0)] + [(0.47 * math.sin(R(a)), 0.47 * math.cos(R(a)), 0) for a in [120 * k / n for k in range(n + 1)]][::1], 0.06, 'a', (0, -0.21, -0.12), rad=0, bevel=0.012)


def rotate():
    sheet(0.82, 1.06, (0, 0.05, 0), (0, 14, 0), 0.10); pts = [(0.86 * math.cos(R(q)), 0, 0.86 * math.sin(R(q))) for q in range(150, 391, 15)]; tube(pts, 0.085, 'a')
    a = R(150); plate([(-0.26, -0.02), (0.26, -0.02), (0, 0.34)], 0.24, 'a', (0.86 * math.cos(a), 0, 0.86 * math.sin(a)), (0, 62, 0), rad=0.04)


def wrench():
    sheet(1.08, 1.42, (-0.16, 0.14, 0.04), (0, 0, 0), 0.08, 0.32); bar(0.60, (-0.34, 0.07, 0.34), 'm', 0.09, 0.05); bar(0.44, (-0.42, 0.07, 0.10), 'm', 0.09, 0.05); n = 26; r, g = 0.36, 0.13
    head = [(r * math.sin(R(a)), r * math.cos(R(a)), 0) for a in [24 + (312 * k / n) for k in range(n + 1)]]; p = [h for h in head if not (abs(h[0]) < 0.13 and h[1] < 0)]; i = min(range(len(p)), key=lambda k: -p[k][0] * 0 + (abs(p[k][0]) if p[k][1] < 0 else 9))
    right = [h for h in p if h[0] > 0]; left = [h for h in p if h[0] <= 0]
    plate([(-g, 0.02, 0.04), (g, 0.02, 0.04)] + right + [(0.13, -1.06, 0.12), (-0.13, -1.06, 0.12)] + left, 0.22, 'a', (0.62, -0.16, 0.18), (0, 38, 0), rad=0.02, bevel=0.045)


def sign():
    box(1.72, 0.10, 0.70, 'c', (0, 0, -0.80), r=0.04); tube([(-0.72, -0.05, -0.50), (-0.46, -0.05, 0.02), (-0.36, -0.05, -0.52), (-0.10, -0.05, -0.16), (0.04, -0.05, -0.52), (0.24, -0.05, -0.40)], 0.055, 'm'); pencil((0.24, -0.08, -0.44), (12, 30, 0), 0.98)


def compare():
    for x, m, y in ((-0.44, 'c', 0.10), (0.44, 'a', -0.10)):
        sheet(0.80, 1.40, (x, y, 0), (0, 0, 0), 0.10)
        for i, w in enumerate((0.50, 0.50, 0.30)):
            bar(w, (x - 0.25 + w / 2, y - 0.09, 0.36 - i * 0.28), m, 0.11, 0.07)
    box(0.10, 1.80, 0.12, 'm', (0, -0.06, 0), r=0.04)


def summary():
    box(1.24, 1.66, 0.16, 'c', (0, 0.04, 0), (0, 6, 0), 0.16); q = 6
    for i, h in enumerate((0.34, 0.60, 0.46, 0.86)):
        box(0.18, h, 0.10, 'a', (-0.38 + i * 0.25, -0.08, -0.52 + h / 2), (0, q, 0), 0.05)
    ball(0.15, 'p', (-0.24, -0.06, 0.56), (1, 0.5, 1)); bar(0.44, (0.18, -0.06, 0.52), 'p', 0.10, 0.07)


def phone():
    box(0.98, 1.76, 0.18, 'c', r=0.16); box(0.82, 1.42, 0.05, 'k', (0, -0.09, 0.03), r=0.06); ring(0.22, 0.055, 'a', (0, -0.13, 0.03), (90, 0, 0))
    for i in range(8):
        a = R(45 * i); ball(0.045, 'a', (0.36 * math.cos(a), -0.13, 0.03 + 0.36 * math.sin(a)))


def sliders():
    for i, x in enumerate((0.34, -0.30, 0.10)):
        z = 0.56 - i * 0.56; box(1.66, 0.13, 0.13, 'm', (0, 0.02, z), r=0.06); box(0.26, 0.40, 0.34, 'a' if i != 1 else 'c', (x, -0.02, z), r=0.09)


def fixdoc():
    sheet(1.12, 1.46, (-0.12, 0.08, 0.04), (0, 0, 0), 0.08); bar(0.70, (-0.27, 0.01, 0.44), 'm', 0.10, 0.06); bar(0.50, (-0.37, 0.01, 0.18), 'm', 0.10, 0.06); cyl(0.46, 0.20, 'c', (0.34, -0.12, -0.40), (90, 0, 0), 0.05); check('a', (0.34, -0.25, -0.40), 0.62, 0.12)


def strip():
    for z, x in ((0.78, 0.0), (-0.02, 0.0), (-0.82, 0.0)):
        sheet(1.10, 0.70, (x, 0, z), (0, 0, 0), 0.09)
    bar(0.66, (-0.10, -0.07, 0.10), 'a'); bar(0.44, (-0.21, -0.07, -0.14), 'a'); bar(0.66, (-0.10, -0.07, 0.72), 'm'); bar(0.66, (-0.10, -0.07, -0.76), 'm')


ALL = dict(draw=draw, marker=marker, translate=translate, cmap=cmap, analyse=analyse, swap=swap, comic=comic, letters=letters, contents=contents, reflow=reflow, timer=timer, rotate=rotate, wrench=wrench, sign=sign, compare=compare, summary=summary, phone=phone, sliders=sliders, fixdoc=fixdoc, strip=strip,
           home=home, library=library, efai=efai, create=create, social=social, file=open_file, doc=doc, blank=blank, scan=scan, notebook=notebook, study=study, quick=quick, album=album, book=book, slides=slides, lesson=lesson, film=film,
           imp=imp, export=export, download=download, share=share, search=search, settings=settings, profile=profile, voice=voice, mic=mic, camera=camera, table=table, trash=trash, bookmark=bookmark, palette=palette, quality=quality,
           sound=sound, access=access, shield=shield, gift=gift, globe=globe, cloud=cloud, info=info, bell=bell, clock=clock, newchat=newchat, drive=drive, moon=moon, heart=heart, chart=chart, lock=lock, sample=sample)
MOVES = ('home', 'library', 'efai', 'create', 'social', 'book', 'voice')    # these have a short film for the moment they are chosen


# ---- studio ------------------------------------------------------------------------------------------------------------------------
def studio(px):
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 120; cam.data.sensor_width = 36
    d = Vector((-0.42, -1, 0.40)).normalized() * 8.0; cam.location = d; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()

    def lamp(at, size, power, col=(1, 1, 1)):
        l = bpy.data.lights.new('l', 'AREA'); l.size = size; l.energy = power; l.color = col; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = at; o.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    lamp((-3.4, -3.2, 5.0), 2.6, 420, (1, 0.985, 0.96)); lamp((4.6, -2.0, 1.2), 3.2, 90, (0.86, 0.92, 1)); lamp((1.5, 4.5, 3.6), 2.4, 330, (0.92, 0.95, 1)); lamp((-4.2, 1.0, 0.6), 1.2, 60)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.80, 0.9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.34
    r = sc.render; r.engine = 'CYCLES'; r.film_transparent = True; r.resolution_x = r.resolution_y = px; r.resolution_percentage = 100; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filter_size = 1.1
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; c = sc.cycles; c.samples = 80; c.use_denoising = True; c.max_bounces = 5
    p = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA'):
        try:
            p.compute_device_type = kind; p.get_devices(); [setattr(x, 'use', x.type != 'CPU') for x in p.devices]; c.device = 'GPU'; break
        except Exception:
            pass


FIT = {}


def fit(n, k):
    """each object fills the same part of its picture (a film keeps the framing of its first picture)"""
    cam = sc.camera
    if not k or k == 1:
        bpy.context.view_layer.update(); d = Vector((-0.42, -1, 0.40)).normalized(); q = (-d).to_track_quat('-Z', 'Y').to_matrix(); dg = bpy.context.evaluated_depsgraph_get(); lo, hi = Vector((9, 9)), Vector((-9, -9))
        for o in PARTS:
            e = o.evaluated_get(dg); m = e.to_mesh()
            for v in m.vertices:
                w = q.transposed() @ (e.matrix_world @ v.co); s = 8.0 / (8.0 - w.z)
                for i in (0, 1):
                    lo[i] = min(lo[i], w[i] * s); hi[i] = max(hi[i], w[i] * s)
            e.to_mesh_clear()
        size = max(hi.x - lo.x, hi.y - lo.y); area = math.sqrt((hi.x - lo.x) * (hi.y - lo.y)); FIT[n] = ((lo + hi) / 2, max(size / 0.93, area / 0.80) * (1.10 if k else 1))
    c, s = FIT[n]; cam.data.lens = 36 * 8.0 / s; cam.data.shift_x = c.x / s; cam.data.shift_y = c.y / s


def flat(name, v):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (v, v, v, 1); o = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(e.outputs[0], o.inputs[0]); return m


def main():
    a = sys.argv[sys.argv.index('--') + 1:]; out = a[0]; names = a[1].split(',') if len(a) > 1 and a[1] else list(ALL); px = int(a[2]) if len(a) > 2 else 144; looks = a[3] if len(a) > 3 else 'dl'; frames = int(a[4]) if len(a) > 4 else 0
    os.makedirs(out, exist_ok=True); studio(px); white, black = flat('W', 1), flat('B', 0)
    for n in names:
        for k in (range(1, frames) if frames else [None]):
            for o in PARTS:
                bpy.data.objects.remove(o)
            PARTS.clear(); t = 0 if k is None else k / (frames - 1); ALL[n](t) if k is not None else ALL[n](); tag = n if k is None else f'{n}-{k:02d}'
            fit(n, k)
            for v in looks:
                look(v); sc.cycles.samples = 80; sc.cycles.use_denoising = True; sc.render.filepath = f'{out}/{tag}_{v}.png'; bpy.ops.render.render(write_still=True)
            keep = [(o, o.data.materials[0]) for o in PARTS]
            for o, m in keep:
                o.data.materials[0] = white if m == MAT['a'] else black
            sc.cycles.samples = 16; sc.cycles.use_denoising = False; sc.render.filepath = f'{out}/{tag}_mask.png'; bpy.ops.render.render(write_still=True)
            for o, m in keep:
                o.data.materials[0] = m


main()
