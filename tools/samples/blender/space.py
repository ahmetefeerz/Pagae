"""Saturn with rings, a moon and a probe (invented design), and pictures of the Sun and planets. Units: 1 = 60 268 km (Saturn's equator) in the Saturn scene.
blender -b --factory-startup -P space.py -- [test|glb|stills|film]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
scene = reset(); bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'; TMP = bpy.app.tempdir
def image(name, a, alpha=False):
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=alpha); p = np.ones((h, w, 4), 'f4'); p[..., :a.shape[2]] = a; im.pixels.foreach_set(p[::-1].ravel()); im.file_format = 'PNG' if alpha else 'JPEG'; f = os.path.join(TMP, name + ('.png' if alpha else '.jpg')); im.filepath_raw = f; im.save(quality=88) if not alpha else im.save(); im = bpy.data.images.load(f); im.pack(); return im
def ramp(t, stops): ts = [s[0] for s in stops]; return np.stack([np.interp(t, ts, [int(s[1][1 + 2 * k:3 + 2 * k], 16) / 255 for s in stops]) for k in range(3)], -1)
def wave(x, n, seed, lo=6, hi=90): r = np.random.default_rng(seed); return sum(np.sin(x * r.uniform(lo, hi) + r.uniform(0, 6.3)) * r.uniform(0.3, 1) for _ in range(n)) / n
# ---- the rings, from the published edges of the C, B and A rings (thousand km from the middle)
RAD = 60.268; R0, R1 = 74.5, 136.8
def ring_profile(n=1024):
    k = np.linspace(R0, R1, n); w = wave(k, 14, 4, 0.8, 9); f = wave(k, 10, 9, 9, 24); a = np.where(k < 92, 0.16 + 0.10 * (k - 74.5) / 17.5 + 0.10 * w, np.where(k < 117.5, 0.90 + 0.10 * w, np.where(k < 122.2, 0.07 + 0.06 * w, 0.68 + 0.09 * w))) + 0.05 * f
    a = np.where((k > 133.4) & (k < 133.8), 0.05, a); a *= np.clip((k - R0) / 0.7, 0, 1) * np.clip((R1 - k) / 0.4, 0, 1); a = np.clip(a, 0, 0.98); v = np.clip(np.where(k < 92, 0.50, np.where(k < 117.5, 0.86, 0.72)) + 0.12 * w + 0.05 * f, 0, 1); c = ramp(v, [(0, '#3b332b'), (0.5, '#8d7b66'), (0.75, '#c8b393'), (1, '#f1e2c6')]); return np.concatenate([c, a[:, None]], 1)
def saturn():
    H, W = 512, 1024; lat = np.linspace(1, -1, H)[:, None] * math.pi / 2; lon = np.linspace(0, 2 * math.pi, W, endpoint=False)[None]; s = np.sin(lat) + 0.0035 * np.sin(lon * 5 + 14 * lat) * np.cos(lat) + 0.002 * np.sin(lon * 13 + 40 * lat); t = 0.52 + 0.22 * wave(s, 9, 2, 5, 26) + 0.10 * wave(s, 12, 7, 40, 120) - 0.28 * np.abs(s) ** 2.2; c = ramp(np.clip(t, 0, 1), [(0, '#8a7350'), (0.3, '#b89a68'), (0.5, '#d9bd88'), (0.7, '#ecd6a6'), (1, '#f8ecd0')]); pole = np.clip((np.abs(s) - 0.86) / 0.12, 0, 1)[..., None]; c = c * (1 - 0.45 * pole) + np.array([0.55, 0.52, 0.42]) * 0.45 * pole
    for y0, d in ((-0.16, 0.42), (-0.235, 0.30), (-0.27, 0.12)): c *= (1 - d * np.exp(-((s - y0) / 0.020) ** 2))[..., None]   # the shadow of the rings, a little south of the equator
    n, m = 64, 40; V, F, UV = [], [], []
    for j in range(m + 1):
        for i in range(n + 1): a, b = 2 * math.pi * i / n, math.pi * j / m; V.append((math.sin(b) * math.cos(a), math.sin(b) * math.sin(a), 0.902 * math.cos(b))); UV.append((i / n, 1 - j / m))
    for j in range(m):
        for i in range(n): q = [j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1]; F.append(q[1:] if j == 0 else q[:3] if j == m - 1 else q)
    P = new('Saturn', V, F); uvs(P, UV); put(P, textured('saturn', image('saturn', np.clip(c, 0, 1)), 0.75))
    p = ring_profile(); n = 160; V, F, UV = [], [], []
    for i in range(n + 1):
        a = 2 * math.pi * i / n
        for k, r in ((0, R0), (1, R1)): V.append((r / RAD * math.cos(a), r / RAD * math.sin(a), 0)); UV.append((0.0005 + 0.999 * k, 0.5))
    for i in range(n): F.append([2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2])
    R = new('Rings', V, F); uvs(R, UV); im = image('rings', np.repeat(p[None], 4, 0), True); m = textured('rings', im, 0.9, True); put(R, m); return P, R
def uvs(o, UV): l = o.data.uv_layers.new(name='UV'); l.data.foreach_set('uv', [c for f in o.data.loops for c in UV[f.vertex_index]])
def textured(name, im, rough, alpha=False):
    m = mat(name, '#ffffff', rough, double=alpha); t = m.node_tree; b = t.nodes['Principled BSDF']; x = t.nodes.new('ShaderNodeTexImage'); x.image = im; x.extension = 'EXTEND'; t.links.new(x.outputs[0], b.inputs['Base Color']); b.inputs['Specular IOR Level'].default_value = 0.15
    if alpha: t.links.new(x.outputs[1], b.inputs['Alpha']); m.surface_render_method = 'BLENDED'
    return m
def box(name, size, at=(0, 0, 0), bevel=0.0, seg=2):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at); o = bpy.context.object; o.name = name; o.scale = size; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.harden_normals = False; bake(o)
    return o
def cyl(a, b, r, n=10, name='c'): return sweep(name, [a, b], r, n, up=(0.3, 0.9, 0.1))
def lathe(name, prof, n=40):
    V, F = [], []; m = len(prof)
    for i in range(n):
        for r, z in prof: V.append((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z))
    for i in range(n):
        for j in range(m - 1): F.append([i * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + j + 1, i * m + j + 1])
    return new(name, V, F)
def probe():
    """units: metres; +z is where the dish looks"""
    foil, white, dark, steel, cell, frame, red = mat('foil', '#d9a13c', 0.32, 1.0), mat('white', '#eef0f2', 0.45, double=True), mat('dark', '#23262c', 0.5, 0.3), mat('steel', '#b9bec6', 0.3, 0.9), mat('cell', '#16264f', 0.22, 0.35, coat=0.6), mat('frame', '#c9ced6', 0.35, 0.8), mat('lens', '#7fb4ff', 0.1, 0.2, emit='#5f9dff', power=0.6); A = []
    def a(o, m): put(o, m); A.append(o); return o
    b = lathe('bus', [(0.0, -1.1), (1.02, -1.1), (1.1, -1.02), (1.1, 1.02), (1.02, 1.1), (0.0, 1.1)], 8); shade(b, False); a(b, foil)
    for k in range(8):
        w = math.pi / 8 + k * math.pi / 4; o = box('p', (0.05, 0.62, 1.5 if k % 2 else 0.9), (1.045, 0, 0), 0.02, 1); o.data.transform(__import__('mathutils').Matrix.Rotation(w, 4, 'Z')); shade(o, False); a(o, dark if k % 2 else steel)
    a(lathe('dish', [(2.3 * t, 1.75 + 0.62 * t * t) for t in np.linspace(0.06, 1, 12)] + [(2.34, 2.37), (2.30, 2.33)] + [(2.26 * t, 1.69 + 0.62 * t * t) for t in np.linspace(1, 0.06, 8)], 48), white); a(cyl((0, 0, 1.0), (0, 0, 1.76), 0.42, 16), steel); a(cyl((0, 0, 1.75), (0, 0, 2.15), 0.2, 16), dark); a(lathe('sub', [(0.0, 3.32), (0.34, 3.38), (0.36, 3.42), (0.0, 3.44)], 20), white)
    for k in range(3): w = 2 * math.pi * k / 3; a(cyl((1.55 * math.cos(w), 1.55 * math.sin(w), 2.03), (0.24 * math.cos(w), 0.24 * math.sin(w), 3.4), 0.03, 6), steel)
    for s in (1, -1):
        a(cyl((0, s * 1.0, 0), (0, s * 2.1, 0), 0.07, 8), steel)
        for q in range(3):
            y = s * (3.25 + q * 2.42); a(box('f', (2.2, 2.3, 0.05), (0, y, 0), 0.015, 1), frame); shade(A[-1], False)
            for i in range(6):
                for j in range(6): o = box('c', (0.325, 0.345, 0.02), ((i - 2.5) * 0.352, y + (j - 2.5) * 0.37, 0.03)); shade(o, False); a(o, cell)
            if q < 2: a(cyl((-0.6, y + s * 1.13, 0), (-0.6, y + s * 1.3, 0), 0.05, 6), steel); a(cyl((0.6, y + s * 1.13, 0), (0.6, y + s * 1.3, 0), 0.05, 6), steel)
    for i in range(9): z = i * 0.62; a(cyl((-1.05 - z, 0.1 * (-1) ** i, -0.5), (-1.05 - z - 0.62, -0.1 * (-1) ** i, -0.5), 0.025, 5), steel)
    a(cyl((-1.0, 0.1, -0.5), (-6.6, 0.1, -0.5), 0.022, 5), steel); a(cyl((-1.0, -0.1, -0.5), (-6.6, -0.1, -0.5), 0.022, 5), steel); a(box('mag', (0.34, 0.3, 0.3), (-6.75, 0, -0.5), 0.05), white)
    a(cyl((0.75, 0.35, -0.8), (1.9, 0.35, -0.8), 0.26, 18), white); a(cyl((1.86, 0.35, -0.8), (1.93, 0.35, -0.8), 0.21, 18), red); a(cyl((0.75, -0.3, -0.75), (1.55, -0.3, -0.75), 0.17, 14), dark); a(cyl((1.5, -0.3, -0.75), (1.57, -0.3, -0.75), 0.13, 14), red)
    a(lathe('noz', [(0.14, -1.1), (0.16, -1.25), (0.42, -1.75), (0.40, -1.75), (0.13, -1.27)], 24), dark)
    for sx in (1, -1):
        for sy in (1, -1): a(cyl((sx * 0.6, sy * 0.6, -1.05), (sx * 0.72, sy * 0.72, -1.3), 0.07, 8), steel)
    o = join('Probe', A); print('PART Probe', count(o)); return o
def rock(name, r, color, n=5, seed=3):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=n, radius=1); o = bpy.context.object; o.name = name; co = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3); g = np.random.default_rng(seed); h = np.ones(len(co))
    for _ in range(46): c = g.normal(size=3); c /= np.linalg.norm(c); s = g.uniform(0.05, 0.26) ** 1.2; d = np.arccos(np.clip(co @ c, -1, 1)) / s; h += s * (np.where(d < 1, 0.16 * (d ** 2 - 1) , 0) + 0.05 * np.exp(-((d - 1.05) / 0.16) ** 2))
    o.data.vertices.foreach_set('co', (co * h[:, None] * r).ravel()); o.data.update(); shade(o); put(o, mat(name, color, 0.9)); return o
def scene_saturn():
    P, R = saturn(); pr = probe(); pr.data.transform(__import__('mathutils').Matrix.Scale(0.052, 4)); mo = rock('Moon', 0.11, '#b9aa92', 4); out = [P, R]; turns = [(P, 1, 0)]
    for o, name, rad, tilt, ph in ((pr, 'ProbeOrbit', 2.62, 20, 200), (mo, 'MoonOrbit', 3.0, 3, 40)):
        e = bpy.data.objects.new(name, None); scene.collection.objects.link(e); e.rotation_mode = 'XYZ'; o.parent = e; o.location = (rad * math.cos(math.radians(ph)), rad * math.sin(math.radians(ph)), 0); out += [e, o]; t = bpy.data.objects.new(name + 'Plane', None); scene.collection.objects.link(t); t.rotation_euler = (math.radians(tilt), 0, 0); e.parent = t; out.append(t); turns.append((e, 2 if o is pr else 1, 0))
    pr.rotation_euler = (math.radians(62), math.radians(20), math.radians(30)); return P, R, pr, mo, out, turns
F = 480   # 20 seconds
def orbit(turns):
    for o, n, z in turns: track(o, 'Orbit', [(1 + F * k // 24, (0, 0, math.radians(z + 360 * n * k / 24))) for k in range(25)], 'rotation_euler')

# ---- shader worlds for the still pictures ------------------------------------------------------------------------------------------------------
class Nodes:
    def __init__(self, name): self.m = bpy.data.materials.new(name); self.m.use_nodes = True; self.t = self.m.node_tree; self.b = self.t.nodes['Principled BSDF']; self.c = self.n('ShaderNodeTexCoord').outputs['Object']
    def n(self, k, **p):
        x = self.t.nodes.new(k)
        for a, v in p.items(): setattr(x, a, v)
        return x
    def l(self, a, b): self.t.links.new(a, b)
    def noise(self, scale, detail=8, rough=0.55, dist=0.0, stretch=(1, 1, 1), co=None, off=(0, 0, 0)):
        m = self.n('ShaderNodeMapping'); m.inputs['Scale'].default_value = stretch; m.inputs['Location'].default_value = off; self.l(co or self.c, m.inputs[0]); x = self.n('ShaderNodeTexNoise'); self.l(m.outputs[0], x.inputs['Vector']); x.inputs['Scale'].default_value = scale; x.inputs['Detail'].default_value = detail; x.inputs['Roughness'].default_value = rough; x.inputs['Distortion'].default_value = dist; return x.outputs[0]
    def math(self, op, a, b=None):
        x = self.n('ShaderNodeMath', operation=op)
        for i, v in enumerate((a, b)):
            if v is None: continue
            if isinstance(v, (int, float)): x.inputs[i].default_value = v
            else: self.l(v, x.inputs[i])
        return x.outputs[0]
    def ramp(self, f, stops):
        x = self.n('ShaderNodeValToRGB'); e = x.color_ramp.elements
        while len(e) < len(stops): e.new(0.5)
        for i, (p, c) in enumerate(stops): e[i].position = p; e[i].color = tuple(lin(c)) + (1,)
        self.l(f, x.inputs[0]); return x.outputs[0]
    def mix(self, f, a, b):
        x = self.n('ShaderNodeMix', data_type='RGBA')
        for i, v in ((0, f), (6, a), (7, b)):
            if isinstance(v, str): x.inputs[i].default_value = tuple(lin(v)) + (1,)
            elif isinstance(v, (int, float)): x.inputs[i].default_value = v
            else: self.l(v, x.inputs[i])
        return x.outputs[2]
    def bump(self, h, s=0.4, d=0.02): x = self.n('ShaderNodeBump'); x.inputs['Strength'].default_value = s; x.inputs['Distance'].default_value = d; self.l(h, x.inputs['Height']); self.l(x.outputs[0], self.b.inputs['Normal'])
    def z(self): x = self.n('ShaderNodeSeparateXYZ'); self.l(self.c, x.inputs[0]); return x.outputs
def ball(m, r=1.0): bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=r); o = bpy.context.object; shade(o); put(o, m); return o
def air(color, r, power): 
    n = Nodes('air'); t = n.t; t.nodes.remove(n.b); lw = n.n('ShaderNodeLayerWeight'); lw.inputs[0].default_value = 0.5; f = n.math('SUBTRACT', 1.0, lw.outputs['Facing']); e = n.n('ShaderNodeBsdfTranslucent'); e.inputs[0].default_value = tuple(lin(color)) + (1,); d = n.n('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = tuple(lin(color)) + (1,); tr = n.n('ShaderNodeBsdfTransparent'); mx = n.n('ShaderNodeMixShader'); k = n.math('MULTIPLY', n.math('POWER', f, 1.0), 4.0); edge = n.math('MINIMUM', k, 1.0); rim = n.math('MULTIPLY', n.math('POWER', lw.outputs['Facing'], 2.2), edge); n.l(n.math('MULTIPLY', rim, power), mx.inputs[0]); n.l(tr.outputs[0], mx.inputs[1]); n.l(d.outputs[0], mx.inputs[2]); n.l(mx.outputs[0], t.nodes['Material Output'].inputs[0]); return ball(n.m, r)
def m_jupiter():
    n = Nodes('jupiter'); z = n.z()[2]; w = n.noise(2.2, 6, 0.6, 1.2, (1, 1, 5)); w2 = n.noise(7, 8, 0.6, 2.2, (1, 1, 3.2)); s = n.math('ADD', n.math('ADD', z, n.math('MULTIPLY', n.math('SUBTRACT', w, 0.5), 0.10)), n.math('MULTIPLY', n.math('SUBTRACT', w2, 0.5), 0.075)); f = n.math('ADD', n.math('MULTIPLY', s, 0.5), 0.5)
    c = n.ramp(f, [(0.0, '#6d6a6a'), (0.12, '#8d8177'), (0.20, '#cdbfa6'), (0.25, '#a47d5c'), (0.30, '#e6d8bd'), (0.365, '#d9c19a'), (0.385, '#8f5535'), (0.44, '#b0764e'), (0.462, '#efe3cb'), (0.53, '#f6eedd'), (0.555, '#a9683f'), (0.60, '#8a4a2c'), (0.635, '#d9bd93'), (0.70, '#efe4cc'), (0.74, '#b18a66'), (0.79, '#d8c8ab'), (0.88, '#94867a'), (1.0, '#66646a')])
    p = n.n('ShaderNodeMapping', vector_type='POINT'); a = math.radians(-68); la = math.radians(-22); q = (math.cos(la) * math.cos(a), math.cos(la) * math.sin(a), math.sin(la)); vs = n.n('ShaderNodeVectorMath', operation='SUBTRACT'); n.l(n.c, vs.inputs[0]); vs.inputs[1].default_value = q; sc = n.n('ShaderNodeVectorMath', operation='MULTIPLY'); n.l(vs.outputs[0], sc.inputs[0]); sc.inputs[1].default_value = (4.4, 4.4, 9.0); ln = n.n('ShaderNodeVectorMath', operation='LENGTH'); n.l(sc.outputs[0], ln.inputs[0]); d = n.math('ADD', ln.outputs['Value'], n.math('MULTIPLY', n.math('SUBTRACT', w2, 0.5), 0.16)); g = n.n('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); n.l(d, g.inputs[0]); g.inputs[1].default_value = 1.15; g.inputs[2].default_value = 0.8; h = n.n('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); n.l(d, h.inputs[0]); h.inputs[1].default_value = 1.75; h.inputs[2].default_value = 1.2
    c = n.mix(h.outputs[0], c, '#f0e6d2'); c = n.mix(g.outputs[0], c, '#b4532f'); n.l(c, n.b.inputs['Base Color']); n.b.inputs['Roughness'].default_value = 0.8; n.b.inputs['Specular IOR Level'].default_value = 0.1; return n.m
def m_mars():
    n = Nodes('mars'); z = n.z()[2]; a = n.noise(1.7, 12, 0.62, 0.4, off=(3.1, 0.4, 1.2)); b = n.noise(9, 12, 0.65); c = n.ramp(n.math('ADD', n.math('MULTIPLY', a, 0.8), n.math('MULTIPLY', b, 0.2)), [(0.36, '#4a2c20'), (0.44, '#7b4128'), (0.52, '#b5643a'), (0.62, '#cf8450'), (0.75, '#e0a877')]); cap = n.math('ADD', z, n.math('MULTIPLY', n.math('SUBTRACT', b, 0.5), 0.22)); g = n.n('ShaderNodeMapRange'); n.l(cap, g.inputs[0]); g.inputs[1].default_value = 0.90; g.inputs[2].default_value = 0.935; g2 = n.n('ShaderNodeMapRange'); n.l(cap, g2.inputs[0]); g2.inputs[1].default_value = -0.95; g2.inputs[2].default_value = -0.98; c = n.mix(g.outputs[0], c, '#f3ece6'); c = n.mix(g2.outputs[0], c, '#f3ece6'); n.l(c, n.b.inputs['Base Color']); n.b.inputs['Roughness'].default_value = 0.95; n.b.inputs['Specular IOR Level'].default_value = 0.05
    v = n.n('ShaderNodeTexVoronoi', feature='SMOOTH_F1'); v.inputs['Scale'].default_value = 7; n.l(n.c, v.inputs['Vector']); n.bump(n.math('ADD', n.math('MULTIPLY', b, 0.8), n.math('MULTIPLY', n.math('MINIMUM', v.outputs[0], 0.35), 1.2)), 0.5, 0.05); return n.m
def m_earth():
    n = Nodes('earth'); z = n.z()[2]; a = n.noise(1.5, 14, 0.58, 0.3, off=(7.3, 2.2, 4.4)); b = n.noise(6, 10, 0.6); land = n.n('ShaderNodeMapRange'); n.l(a, land.inputs[0]); land.inputs[1].default_value = 0.525; land.inputs[2].default_value = 0.54; g = n.ramp(b, [(0.35, '#2f4a26'), (0.5, '#5d6b3a'), (0.62, '#9c8455'), (0.75, '#b9a57c')]); sea = n.ramp(a, [(0.35, '#041a3c'), (0.52, '#0b3f73')]); c = n.mix(land.outputs[0], sea, g); q = n.noise(2.6, 14, 0.62, 1.5, (1, 1, 1.9), off=(1, 5, 2)); cl = n.n('ShaderNodeMapRange'); n.l(q, cl.inputs[0]); cl.inputs[1].default_value = 0.49; cl.inputs[2].default_value = 0.68; ice = n.n('ShaderNodeMapRange'); n.l(n.math('ADD', n.math('ABSOLUTE', z), n.math('MULTIPLY', b, 0.1)), ice.inputs[0]); ice.inputs[1].default_value = 0.955; ice.inputs[2].default_value = 0.985; c = n.mix(n.math('MAXIMUM', cl.outputs[0], ice.outputs[0]), c, '#f4f7fa'); n.l(c, n.b.inputs['Base Color']); n.l(n.math('ADD', 0.28, n.math('MULTIPLY', n.math('MAXIMUM', cl.outputs[0], land.outputs[0]), 0.65)), n.b.inputs['Roughness']); n.bump(n.math('ADD', q, n.math('MULTIPLY', a, 0.3)), 0.25, 0.03); return n.m
def m_sun():
    n = Nodes('sun'); a = n.noise(26, 6, 0.6, 1.0); b = n.noise(3.2, 9, 0.62, 1.4); f = n.math('ADD', n.math('MULTIPLY', a, 0.45), n.math('MULTIPLY', b, 0.55)); c = n.ramp(f, [(0.36, '#a62a05'), (0.44, '#ec6a0c'), (0.52, '#ffa726'), (0.62, '#ffd873'), (0.75, '#fff6d6')]); lw = n.n('ShaderNodeLayerWeight'); lw.inputs[0].default_value = 0.35; e = n.math('SUBTRACT', 1.15, n.math('MULTIPLY', lw.outputs['Facing'], 0.75)); em = n.b.inputs['Emission Color']; n.l(c, em); n.l(e, n.b.inputs['Emission Strength']); n.b.inputs['Base Color'].default_value = (0, 0, 0, 1); n.b.inputs['Specular IOR Level'].default_value = 0; return n.m
def sunlamp(d, e=5.0): l = bpy.data.lights.new('S', 'SUN'); l.energy = e; l.angle = 0.01; o = bpy.data.objects.new('S', l); o.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler(); scene.collection.objects.link(o); return o
def stars(power=1.0):
    w = world('#02030a', 1.0); t = w.node_tree; c = t.nodes.new('ShaderNodeTexCoord'); out = t.nodes['Background'].inputs[0]; v = t.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 170; t.links.new(c.outputs['Generated'], v.inputs['Vector']); r = t.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = 0.10; r.inputs[2].default_value = 0.0; t.links.new(v.outputs['Distance'], r.inputs[0]); s = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(v.outputs['Color'], s.inputs[0]); p = t.nodes.new('ShaderNodeMath'); p.operation = 'POWER'; p.inputs[1].default_value = 9; t.links.new(s.outputs[0], p.inputs[0]); q = t.nodes.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; t.links.new(r.outputs[0], q.inputs[0]); t.links.new(p.outputs[0], q.inputs[1]); k = t.nodes.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = 7 * power; t.links.new(q.outputs[0], k.inputs[0]); cm = t.nodes.new('ShaderNodeCombineColor'); [t.links.new(k.outputs[0], cm.inputs[i]) for i in range(3)]; t.links.new(cm.outputs[0], out)
def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def planets(size, smp):
    gpu(smp); scene.view_settings.look = 'None'; scene.view_settings.view_transform = 'Standard'
    for name, m, tilt, d, a in (('sun', m_sun, 7, None, None), ('earth', m_earth, 23, (1.0, 0.35, -0.25), ('#6db4ff', 1.018, 0.85)), ('mars', m_mars, 25, (0.8, 0.9, -0.35), ('#e7b18a', 1.012, 0.35)), ('jupiter', m_jupiter, 3, (0.7, 1.0, -0.2), None)):
        clear(); world('#000000', 0); o = ball(m()); o.rotation_euler = (math.radians(8), math.radians(-tilt), 0); 
        if name == 'jupiter': o.scale = (1, 1, 0.935)
        if d: sunlamp(d, 5)
        if a: air(*a[:1], a[1], a[2])
        camera((0, -9.2, 0), (0, 0, 0), 150); shot(OUT + f'/{name}.png', size, size, True)
if 'planets' in ARGS: planets(420, 48)
if 'stills' in ARGS: planets(1000, 160)
if any(a in ARGS for a in ('test', 'glb', 'stills', 'film', 'filmtest')):
    clear(); P, R, pr, mo, out, turns = scene_saturn(); orbit(turns); print('TOTAL', sum(count(o) for o in out if o.type == 'MESH'))
if 'glb' in ARGS: glb(OUT + '/saturn.glb', out, dim=dict(saturn=0.5, rings=0.55, foil=0.8)); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'blender', 'saturn.blend'), compress=True)
def lit(): sunlamp((0.95, 0.75, -0.42), 5.0); f = sunlamp((-0.6, 0.5, 0.3), 0.10)
if 'test' in ARGS or 'stills' in ARGS:
    T = 'test' in ARGS; gpu(48 if T else 160); scene.view_settings.look = 'None'; scene.view_settings.view_transform = 'Standard'; world('#0a0f1c', 0.25); lit(); scene.frame_set(1); pr.hide_render = mo.hide_render = True; W, H = (900, 500) if T else (1600, 900); camera((1.5, -11.5, 3.0), (0, 0, 0), 82); shot(OUT + ('/_s1.png' if T else '/saturn.png'), W, H, True)
    pr.hide_render = False; R.hide_render = P.hide_render = True; c = pr.matrix_world.translation; ax = pr.matrix_world.to_3x3().normalized(); camera(c + ax @ Vector((1.15, -0.42, 0.62)) * 2.35, c, 72); light('pf', c + ax @ Vector((1.4, 0.8, 0.2)), c, 1.2, 1.6, '#cfe0ff'); light('pk', c + ax @ Vector((0.6, -1.4, 1.6)), c, 0.8, 2.2, '#fff2dd'); shot(OUT + ('/_s2.png' if T else '/probe.png'), W, H, True)
if 'film' in ARGS or 'filmtest' in ARGS:
    gpu(40); scene.view_settings.look = 'None'; scene.view_settings.view_transform = 'Standard'; stars(); lit(); P.hide_render = R.hide_render = mo.hide_render = pr.hide_render = False; cam = camera((0, 0, 0), (0, 0, 1), 34)
    for t in bpy.data.objects:
        if t.animation_data: 
            for k in list(t.animation_data.nla_tracks): t.animation_data.nla_tracks.remove(k)
    pr.parent = None; pr.rotation_mode = 'XYZ'; N = 132
    for f in range(1, N + 1, 6):
        k = (f - 1) / (N - 1); e = k * k * (3 - 2 * k); cam.location = (-4.6 + 3.2 * k, -5.2 - 0.6 * e, 0.62 + 1.25 * e); aim(cam, (0.1 - 0.2 * e, 0, 0.0)); cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = (Vector((0.15, 0, 0.0)) - cam.location).to_track_quat('-Z', 'Y'); cam.keyframe_insert('location', frame=f); cam.keyframe_insert('rotation_quaternion', frame=f); pr.location = (-3.25 + 2.3 * k, -3.55 + 0.35 * k, 0.40 + 0.28 * k); pr.rotation_euler = (math.radians(58), math.radians(18 + 10 * k), math.radians(20 + 26 * k)); pr.keyframe_insert('location', frame=f); pr.keyframe_insert('rotation_euler', frame=f)
    pr.scale = (0.9,) * 3; pr.visible_shadow = False   # a probe of this size would be a point: the picture is not to scale
    if 'filmtest' in ARGS:
        for i, f in enumerate((1, 66, 131)): scene.frame_set(f); shot(OUT + f'/_f{i}.png', 640, 360)
    else: film(OUT + '/saturn.mp4', 1280, 720, 1, N - 5, 1700)
