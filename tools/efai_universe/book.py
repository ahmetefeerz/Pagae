"""The old book in front of Efai's black hole: modelled, painted and baked from nothing (no older .blend is opened).
  blender -b --factory-startup -P book.py -- OUTDIR SCENE.blend [texture size]
Page = 1 wide, 1.4 high. x across, y up the page, z out of the open book; the gutter is x = 0.
Parts (kept in the mesh, the app turns them to close the book): 0 spine, 1 left board, 2 right board, 3 left leaves, 4 right leaves.
Writes book.bin (positions, normals, uv, part, the shape of the leaves when the book is shut), book-colour.png and book-surface.png
(normal x, normal y, roughness, shade), and book.glb for other programs."""
import bpy, bmesh, sys, math, os, struct, numpy as np
from mathutils import noise, Vector
a = sys.argv[sys.argv.index('--') + 1:]; OUT, BLEND = a[:2]; SIZE = int(a[2]) if len(a) > 2 else 2048; os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; PW, PH, TH = 1.0, 1.4, .17   # page, thickness of one half
BW, BH, BT, HINGE = 1.075, 1.50, .034, .135                                                             # board, its thickness, half the back

def obj(name, verts, faces, part, smooth=True):
    m = bpy.data.meshes.new(name); m.from_pydata(verts, [], faces); m.validate(); o = bpy.data.objects.new(name, m); sc.collection.objects.link(o); o['part'] = part
    b = bmesh.new(); b.from_mesh(m); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(m); b.free()
    for p in m.polygons: p.use_smooth = smooth
    return o
def soft(o, w, seg=3):
    d = o.modifiers.new('b', 'BEVEL'); d.width = w; d.segments = seg; d.limit_method = 'ANGLE'; d.angle_limit = .6; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='b')
def leaves(side):
    """half of the leaves: the top runs down into the gutter, the front edge leans the way opened paper does"""
    nx, ny = 26, 14; top, shut = [], []
    for i in range(nx + 1):
        s = i / nx; hump = 1 - math.exp(-s * 6.2); z = .012 + TH * hump * (1 - .10 * s ** 3); x = .006 + s * PW * (1 - .012 * hump); top.append((x, z)); shut.append((HINGE * .0 + s * PW + .006, .012 + TH))
    V, F, S = [], [], []; f = lambda i, j, k: k * (nx + 1) * (ny + 1) + j * (nx + 1) + i
    for k in range(2):
        for j in range(ny + 1):
            for i in range(nx + 1):
                x, z = top[i]; y = (j / ny - .5) * PH; w = .006 * noise.noise(Vector((x * 2 + side * 7, y * 2, 1))) * min(1, x * 3); lean = .05 * (z / TH) * (i / nx) ** 6
                V.append((side * (x - lean if k else x + .0), y, (z + w) if k else .004)); S.append((side * (shut[i][0]), y, (shut[i][1] + w * .3) if k else .004))
    for j in range(ny):
        for i in range(nx): F.append((f(i, j, 1), f(i + 1, j, 1), f(i + 1, j + 1, 1), f(i, j + 1, 1)))   # the underside lies on the board, nobody sees it
    for i in range(nx): F += [(f(i, 0, 0), f(i + 1, 0, 0), f(i + 1, 0, 1), f(i, 0, 1)), (f(i + 1, ny, 0), f(i, ny, 0), f(i, ny, 1), f(i + 1, ny, 1))]
    for j in range(ny): F += [(f(nx, j, 0), f(nx, j + 1, 0), f(nx, j + 1, 1), f(nx, j, 1)), (f(0, j + 1, 0), f(0, j, 0), f(0, j, 1), f(0, j + 1, 1))]
    o = obj('Leaves L' if side < 0 else 'Leaves R', V, F, 3 if side < 0 else 4); at = o.data.attributes.new('shut', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', np.array(S, 'f').ravel())
    for p in o.data.polygons: p.use_smooth = abs(p.normal.z) > .5
    return o
def board(side):
    """leather over board: corners knocked round, edges not quite straight"""
    n, m = 14, 18; x0, x1 = .075, BW + .03; V, F = [], []; f = lambda i, j, k: k * (n + 1) * (m + 1) + j * (n + 1) + i
    for k in range(2):
        for j in range(m + 1):
            for i in range(n + 1):
                u, v = i / n, j / m; x, y = x0 + (x1 - x0) * u, (v - .5) * BH; c = max(0, u - .93) / .07 * max(0, abs(v - .5) - .44) / .06; x -= .035 * c; y -= math.copysign(.04 * c, y); e = .004 * noise.noise(Vector((x * 5, y * 5, side * 3 + 9)))
                if i in (0, n) or j in (0, m): x += e; y += e
                bow = -.012 * (u ** 2) + .006 * noise.noise(Vector((x * 1.4, y * 1.4, side))); V.append((side * x, y, bow - (BT if k == 0 else 0)))
    for j in range(m):
        for i in range(n): F += [(f(i, j, 1), f(i + 1, j, 1), f(i + 1, j + 1, 1), f(i, j + 1, 1)), (f(i, j, 0), f(i, j + 1, 0), f(i + 1, j + 1, 0), f(i + 1, j, 0))]
    for i in range(n): F += [(f(i, 0, 0), f(i + 1, 0, 0), f(i + 1, 0, 1), f(i, 0, 1)), (f(i + 1, m, 0), f(i, m, 0), f(i, m, 1), f(i + 1, m, 1))]
    for j in range(m): F += [(f(n, j, 0), f(n, j + 1, 0), f(n, j + 1, 1), f(n, j, 1)), (f(0, j + 1, 0), f(0, j, 0), f(0, j, 1), f(0, j + 1, 1))]
    o = obj('Board L' if side < 0 else 'Board R', V, F, 1 if side < 0 else 2); soft(o, .011); return o
def spine():
    """the back, seen from below the open book: a flat arch with five raised bands"""
    n, m = 16, 60; V, F = [], []; f = lambda i, j, k: k * (n + 1) * (m + 1) + j * (n + 1) + i
    for k in range(2):
        for j in range(m + 1):
            for i in range(n + 1):
                t = (i / n - .5) * 2; v = j / m; band = sum(math.exp(-((v - q) / .013) ** 2) for q in (.14, .32, .50, .68, .86)); x = t * .098; z = -.030 - .034 * (1 - t * t) - (.015 * band * (1 - t ** 4) if k == 0 else -.016); V.append((x, (v - .5) * BH * .994, z))
    for j in range(m):
        for i in range(n): F += [(f(i, j, 1), f(i + 1, j, 1), f(i + 1, j + 1, 1), f(i, j + 1, 1)), (f(i, j, 0), f(i, j + 1, 0), f(i + 1, j + 1, 0), f(i + 1, j, 0))]
    for i in range(n): F += [(f(i, 0, 0), f(i + 1, 0, 0), f(i + 1, 0, 1), f(i, 0, 1)), (f(i + 1, m, 0), f(i, m, 0), f(i, m, 1), f(i + 1, m, 1))]
    for j in range(m): F += [(f(n, j, 0), f(n, j + 1, 0), f(n, j + 1, 1), f(n, j, 1)), (f(0, j + 1, 0), f(0, j, 0), f(0, j, 1), f(0, j + 1, 1))]
    return obj('Back', V, F, 0)

# ---- materials: what is painted here is baked into two pictures
class G:                                    # small helper for shader nodes
    def __init__(s, name): s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.t.nodes.clear(); s.o = s.t.nodes.new('ShaderNodeOutputMaterial'); s.b = s.t.nodes.new('ShaderNodeBsdfPrincipled'); s.t.links.new(s.b.outputs[0], s.o.inputs[0]); s.c = s.t.nodes.new('ShaderNodeNewGeometry'); s.tc = s.t.nodes.new('ShaderNodeTexCoord')
    def n(s, k, inp=None, **p):
        x = s.t.nodes.new('ShaderNode' + k)
        for q, v in p.items(): setattr(x, q, v)
        for q, v in (inp or {}).items():
            if hasattr(v, 'node') or hasattr(v, 'links'): s.t.links.new(v, x.inputs[q])
            else: x.inputs[q].default_value = v
        return x
    def math(s, op, a, b=0.): return s.n('Math', {0: a, 1: b}, operation=op).outputs[0]
    def ramp(s, f, stops):
        r = s.n('ValToRGB', {0: f}); e = r.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for q, (p, c) in zip(e, stops): q.position = p; q.color = (*c, 1) if len(c) == 3 else (c[0],) * 3 + (1,)
        return r.outputs[0]
    def mix(s, f, a, b, mode='MIX'): x = s.n('Mix', {0: f}, data_type='RGBA', blend_type=mode); s.t.links.new(a, x.inputs[6]) if hasattr(a, 'links') else setattr(x.inputs[6], 'default_value', a); s.t.links.new(b, x.inputs[7]) if hasattr(b, 'links') else setattr(x.inputs[7], 'default_value', b); return x.outputs[2]
    def noise(s, scale, detail=6, rough=.55, vec=None, dist=0.): return s.n('TexNoise', {'Scale': scale, 'Detail': detail, 'Roughness': rough, 'Distortion': dist, 'Vector': vec or s.tc.outputs['Object']}).outputs[0]
def leather():
    g = G('Worn leather'); V = g.tc.outputs['Object']; big, mid, fine = g.noise(1.6, 4), g.noise(9, 8, .65), g.noise(60, 4)
    cell = g.n('TexVoronoi', {'Scale': 95., 'Vector': V}, feature='DISTANCE_TO_EDGE').outputs[0]; pore = g.ramp(cell, [(0, (0,)), (.10, (1,))]); crease = g.n('TexVoronoi', {'Scale': 7., 'Vector': g.n('VectorMath', {0: V, 1: g.n('TexNoise', {'Scale': 5., 'Vector': V}).outputs[1]}, operation='ADD').outputs[0]}, feature='DISTANCE_TO_EDGE').outputs[0]; crack = g.ramp(crease, [(0, (0,)), (.018, (1,))])
    edge = g.ramp(g.n('NewGeometry').outputs['Pointiness'], [(.50, (0,)), (.60, (1,))]); wear = g.ramp(g.math('ADD', g.math('MULTIPLY', edge, 1.25), g.math('MULTIPLY', mid, .72)), [(.62, (0,)), (.98, (1,))]); base = g.ramp(big, [(.25, (.009, .013, .022)), (.55, (.020, .030, .050)), (.8, (.040, .050, .070))]); rub = g.ramp(mid, [(.5, (0,)), (.85, (.42,))])
    col = g.mix(rub, base, (.115, .098, .080, 1)); col = g.mix(wear, col, g.ramp(fine, [(.3, (.17, .105, .055)), (.75, (.36, .245, .140))])); col = g.mix(g.math('MULTIPLY', g.math('SUBTRACT', 1., crack), .55), col, (.008, .006, .005, 1))
    # a gilded double line along the rim of the boards, mostly rubbed off
    xyz = g.n('SeparateXYZ', {0: V}); ax, ay = g.math('ABSOLUTE', xyz.outputs[0]), g.math('ABSOLUTE', xyz.outputs[1]); dx, dy = g.math('SUBTRACT', BW + .03, ax), g.math('SUBTRACT', BH / 2, ay); d = g.math('MINIMUM', g.math('MINIMUM', dx, dy), g.math('SUBTRACT', ax, .075)); ln = lambda at, w: g.math('LESS_THAN', g.math('ABSOLUTE', g.math('SUBTRACT', d, at)), w)
    gold = g.math('MULTIPLY', g.math('MAXIMUM', ln(.085, .0035), ln(.105, .0016)), g.math('MULTIPLY', g.ramp(g.noise(14, 6), [(.42, (0,)), (.56, (.9,))]), g.math('GREATER_THAN', ax, .10))); col = g.mix(gold, col, (.52, .34, .12, 1))
    rough = g.mix(gold, g.ramp(g.math('ADD', g.math('MULTIPLY', mid, .5), g.math('MULTIPLY', wear, .3)), [(.15, (.42,)), (.7, (.80,))]), (.30, .30, .30, 1)); h = g.math('ADD', g.math('ADD', g.math('MULTIPLY', pore, .30), g.math('MULTIPLY', crack, .9)), g.math('ADD', g.math('MULTIPLY', mid, .8), g.math('MULTIPLY', gold, -.35)))
    b = g.n('Bump', {'Strength': .75, 'Distance': .010, 'Height': h}); g.t.links.new(b.outputs[0], g.b.inputs['Normal']); g.t.links.new(col, g.b.inputs['Base Color']); g.t.links.new(rough, g.b.inputs['Roughness']); return g.m
def paper():
    """the sides show single sheets: thin lines across the thickness, some proud, some short, dirt in between; the top is a printed page"""
    g = G('Leaves'); V = g.tc.outputs['Object']; xyz = g.n('SeparateXYZ', {0: V}); up = g.math('ABSOLUTE', g.n('SeparateXYZ', {0: g.c.outputs['Normal']}).outputs[2]); side = g.math('LESS_THAN', up, .6)
    wob = g.math('ADD', xyz.outputs[2], g.math('MULTIPLY', g.noise(3.2, 3), .030)); z1 = g.n('CombineXYZ', {0: g.math('MULTIPLY', xyz.outputs[0], .7), 1: g.math('MULTIPLY', xyz.outputs[1], .7), 2: g.math('MULTIPLY', wob, 120.)}).outputs[0]; z2 = g.n('CombineXYZ', {0: g.math('MULTIPLY', xyz.outputs[0], 5.), 1: g.math('MULTIPLY', xyz.outputs[1], 5.), 2: g.math('MULTIPLY', wob, 260.)}).outputs[0]; s1, s2 = g.noise(1., 2, .5, z1), g.noise(1., 3, .6, z2); lines = g.math('ADD', g.math('MULTIPLY', s1, .6), g.math('MULTIPLY', s2, .4)); cloud = g.noise(2.6, 5)
    edge = g.ramp(lines, [(.30, (.055, .032, .017)), (.44, (.27, .175, .095)), (.56, (.50, .365, .215)), (.72, (.72, .575, .385))]); edge = g.mix(g.ramp(cloud, [(.4, (0,)), (.75, (.6,))]), edge, (.21, .125, .062, 1), 'MULTIPLY')
    img = g.n('TexImage'); img.image = bpy.data.images.load(PAPER); img.image.colorspace_settings.name = 'sRGB'; sg = g.math('GREATER_THAN', xyz.outputs[0], 0.); u = g.math('FRACT', g.math('MULTIPLY', xyz.outputs[0], .9999)); uu = g.math('ADD', g.math('MULTIPLY', g.math('ADD', g.math('MULTIPLY', u, .92), .03), .5), g.math('MULTIPLY', sg, .5)); vv = g.math('ADD', g.math('MULTIPLY', g.math('ADD', g.math('MULTIPLY', xyz.outputs[1], .93 / PH), .5), .5), g.math('MULTIPLY', sg, .5)); g.t.links.new(g.n('CombineXYZ', {0: uu, 1: vv}).outputs[0], img.inputs[0])
    col = g.mix(side, img.outputs[0], edge); h = g.math('MULTIPLY', lines, g.math('MULTIPLY', side, 1.6)); b = g.n('Bump', {'Strength': .8, 'Distance': .012, 'Height': g.math('ADD', h, g.math('MULTIPLY', g.noise(30, 4), .10))}); g.t.links.new(b.outputs[0], g.b.inputs['Normal']); g.t.links.new(col, g.b.inputs['Base Color']); g.b.inputs['Roughness'].default_value = .88; return g.m
PAPER = os.path.join(OUT, 'paper2k.png'); L, P = leather(), paper(); parts = [spine(), board(-1), board(1), leaves(-1), leaves(1)]
for o in parts: o.data.materials.append(P if o['part'] > 2 else L)
for o in parts:                                                           # the part travels with every point; then one mesh
    at = o.data.attributes.new('part', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.full(len(o.data.vertices), o['part'], 'f'))
    if 'shut' not in o.data.attributes: q = o.data.attributes.new('shut', 'FLOAT_VECTOR', 'POINT'); c = np.empty(len(o.data.vertices) * 3, 'f'); o.data.vertices.foreach_get('co', c); q.data.foreach_set('vector', c)
bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); B = bpy.context.object; B.name = 'Efai book'; me = B.data
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.05, island_margin=.004, area_weight=0.); bpy.ops.object.mode_set(mode='OBJECT')
# ---- baking
sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = False
try: pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices(); [setattr(d, 'use', True) for d in pr.devices]; sc.cycles.device = 'GPU'
except Exception as e: print('CPU', e)
def bake(kind, name, lin=True, **k):
    im = bpy.data.images.new(name, SIZE, SIZE, float_buffer=True); im.colorspace_settings.name = 'Non-Color' if lin else 'sRGB'
    for m in (L, P): n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
    bpy.ops.object.bake(type=kind, margin=10, **k); a = np.empty(SIZE * SIZE * 4, 'f'); im.pixels.foreach_get(a); return a.reshape(SIZE, SIZE, 4)[::-1]
col = bake('DIFFUSE', 'colour', pass_filter={'COLOR'}); nor = bake('NORMAL', 'normal'); rgh = bake('ROUGHNESS', 'rough'); sc.cycles.samples = 256; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .5; ao = bake('AO', 'shade')
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, None) ** (1 / 2.4) - .055)
def save(p, a): im = bpy.data.images.new('o', SIZE, SIZE, alpha=True); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; im.pixels.foreach_set(np.clip(a[::-1], 0, 1).astype('f').ravel()); im.filepath_raw = p; im.file_format = 'PNG'; im.save()
one = np.ones((SIZE, SIZE, 1)); save(os.path.join(OUT, 'book-colour.png'), np.dstack([srgb(col[..., :3]), one])); save(os.path.join(OUT, 'book-surface.png'), np.dstack([nor[..., 0], nor[..., 1], rgh[..., 0] * .5 + .0, one[..., 0]])); save(os.path.join(OUT, 'book-shade.png'), np.dstack([ao[..., 0]] * 3 + [one[..., 0]]))
# ---- the mesh for the app: tangent space is not needed, the normal of the picture is turned by the frame of the uv
me.calc_loop_triangles(); me.calc_tangents(); uv = me.uv_layers.active.data; co = [v.co for v in me.vertices]; part = me.attributes['part'].data; shut = me.attributes['shut'].data; seen, vs, ix = {}, [], []
for t in me.loop_triangles:
    for l in t.loops:
        lo = me.loops[l]; i = lo.vertex_index; n, tg = lo.normal, lo.tangent; k = (i, tuple(round(x, 3) for x in uv[l].uv), tuple(round(x, 2) for x in n))
        if k not in seen: seen[k] = len(vs); vs.append((*co[i], part[i].value, *shut[i].vector, lo.bitangent_sign, *n, 0, *tg, 0, *uv[l].uv))
        ix.append(seen[k])
A = np.array(vs, 'f'); print('POINTS', len(A), 'TRIANGLES', len(ix) // 3, 'BOX', A[:, :3].min(0), A[:, :3].max(0))
with open(os.path.join(OUT, 'book.bin'), 'wb') as h:
    h.write(b'PGBK' + struct.pack('<IIf', len(A), len(ix), 1.25)); q = lambda x: (np.clip(x, -1, 1) * 32767).round().astype('<i2')
    h.write(np.hstack([q(A[:, :3] / 1.25), A[:, 3:4].round().astype('<i2'), q(A[:, 4:7] / 1.25), A[:, 7:8].round().astype('<i2')]).tobytes()); h.write(np.hstack([(A[:, 8:12] * 127), (A[:, 12:16] * 127)]).round().astype('i1').tobytes()); h.write((np.clip(np.stack([A[:, 16], 1 - A[:, 17]], 1), 0, 1) * 65535).round().astype('<u2').tobytes()); h.write(np.array(ix, '<u2').tobytes())
print('book.bin', os.path.getsize(os.path.join(OUT, 'book.bin')))
# ---- a look at it
bpy.ops.object.light_add(type='AREA', location=(-2.5, 2, 3)); k = bpy.context.object; k.data.energy = 160; k.data.size = 2; k.data.color = (1, .86, .68); k.rotation_euler = (Vector((0, 0, 0)) - k.location).to_track_quat('-Z', 'Y').to_euler(); bpy.ops.object.light_add(type='AREA', location=(1.5, 3, .6)); k = bpy.context.object; k.data.energy = 120; k.data.color = (.45, .62, 1); k.rotation_euler = (Vector((0, 0, 0)) - k.location).to_track_quat('-Z', 'Y').to_euler()
bpy.ops.object.camera_add(location=(.7, -3.2, 2.1)); c = bpy.context.object; c.rotation_euler = (Vector((0, 0, 0)) - c.location).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = 48; sc.camera = c; sc.render.resolution_x, sc.render.resolution_y = 1100, 800; sc.cycles.samples = 64; sc.cycles.use_denoising = True; sc.render.filepath = os.path.join(OUT, 'book_view.png'); bpy.ops.render.render(write_still=True)
bpy.ops.object.select_all(action='DESELECT'); B.select_set(True); bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'book.glb'), use_selection=True, export_format='GLB', export_image_format='WEBP'); bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True)
