"""The book of the Home screen: a bound book whose cover opens at its hinge, one loose leaf, and the shadow it throws on the ground.

    blender -b --factory-startup -P tools/home_shelf/book.py -- web/assets/home [PREVIEW.png]

Writes book.glb and shadow.webp and keeps the scene in tools/home_shelf/scenes/book.blend.
Seen from the front in Blender: x to the right (0 = hinge), z up, the front cover looks towards -y. The app stretches the model a little to
the shape of each cover. The colour of a corner carries numbers, not a colour: red = light that reaches it (ambient occlusion, baked by
Cycles), green = 1 where it is paper, 0 where it is cloth. The app gives the cloth the colour of the cover."""
import math, os, sys
import bpy, bmesh
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(args[0]); PREVIEW = os.path.abspath(args[1]) if len(args) > 1 else None
os.makedirs(OUT, exist_ok=True)
W, H, T, BOARD, HINGE = 0.68, 1.0, 0.115, 0.011, 0.020

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = bpy.context.scene


def obj(name, bm, paper):
    """a mesh of the scene; every corner knows whether it is paper"""
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    for c in me.color_attributes['Color'].data:
        c.color = (1, 1.0 if paper else 0.0, 0, 1)
    me.color_attributes.active_color = me.color_attributes['Color']
    return o


def board(x0, x1, y, name):
    """a cover board with soft edges; its uv is the picture of the cover, straight from the front"""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((x0 + (v.co.x + 0.5) * (x1 - x0), y + v.co.y * BOARD, (v.co.z + 0.5) * H))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.0042, segments=3, profile=0.6, affect='EDGES')
    uv = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        for l in f.loops:
            l[uv].uv = ((l.vert.co.x - x0) / (x1 - x0), l.vert.co.z / H)
    return obj(name, bm, False)


def sweep(points, z0, z1, name, paper, nz=1):
    """a closed outline (x, y), drawn up from z0 to z1, with lids"""
    bm = bmesh.new(); rings = []
    for k in range(nz + 1):
        z = z0 + (z1 - z0) * k / nz
        rings.append([bm.verts.new((x, y, z)) for x, y in points])
    n = len(points)
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    uv = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        for l in f.loops:
            l[uv].uv = (l.vert.co.x / W, l.vert.co.z / H)
    return obj(name, bm, paper)


inner = T / 2 - BOARD
front = board(HINGE + 0.012, W, -(T / 2 - BOARD / 2), 'Front')
back = board(HINGE + 0.012, W, T / 2 - BOARD / 2, 'Back')

# the spine: cloth around a rounded back, with the two grooves in which the boards turn
arc = []
N = 18
for i in range(N + 1):
    t = -math.pi / 2 + math.pi * i / N
    arc.append((HINGE - 0.034 * math.cos(t) - 0.004, (T / 2 - 0.002) * math.sin(t)))
groove = lambda s: [(HINGE + 0.004, s * (T / 2 - 0.006)), (HINGE + 0.014, s * (T / 2 - 0.003))]
outside = [groove(-1)[1], groove(-1)[0]] + arc + groove(1)
th = 0.006
inside = []
for i, (x, y) in enumerate(outside):
    a, b = Vector(outside[max(i - 1, 0)]), Vector(outside[min(i + 1, len(outside) - 1)])
    d = (b - a).normalized(); inside.append((x + d.y * th, y - d.x * th))
spine = sweep(outside + inside[::-1], 0, H, 'Spine', False)

# the block of pages: rounded at the back, hollow at the fore edge, a little smaller than the boards
pts = []
M = 14
yb = inner - 0.0005
for i in range(M + 1):
    v = -1 + 2 * i / M; pts.append((W - 0.020 - 0.013 * (1 - v * v), v * yb))
for i in range(M + 1):
    v = 1 - 2 * i / M; pts.append((HINGE - 0.012 - 0.012 * (1 - v * v) + 0.012, v * yb))
pages = sweep(pts, 0.016, H - 0.016, 'Pages', True, 2)

for o in (back, spine, pages, front):
    for p in o.data.polygons:
        p.use_smooth = True
    m = o.modifiers.new('n', 'EDGE_SPLIT'); m.split_angle = math.radians(38)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.modifier_apply(modifier='n'); o.select_set(False)

# the light in the corners, baked by Cycles. The front cover stands open meanwhile, as the pages are seen when it is open
sc.render.engine = 'CYCLES'; sc.cycles.samples = 96; sc.cycles.device = 'CPU'
if not sc.world:
    sc.world = bpy.data.worlds.new('w')
sc.world.light_settings.distance = 0.12
mat = bpy.data.materials.new('m'); mat.use_nodes = True
for o in (back, spine, pages, front):
    o.data.materials.append(mat)
front.hide_render = True
for o in (back, spine, pages):
    keep = [c.color[1] for c in o.data.color_attributes['Color'].data]
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    for c, g in zip(o.data.color_attributes['Color'].data, keep):
        c.color = (c.color[0], g, 0, 1)
front.hide_render = False

# one leaf, its place at the hinge; the shape key bends it as a leaf bends when the cover pulls it along
LW = W - 0.034
bm = bmesh.new(); C, R = 12, 6
g = [[bm.verts.new((LW * i / C, 0, 0.018 + (H - 0.036) * j / R)) for i in range(C + 1)] for j in range(R + 1)]
for j in range(R):
    for i in range(C):
        bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]))
uv = bm.loops.layers.uv.new('UVMap')
for f in bm.faces:
    for l in f.loops:
        l[uv].uv = (l.vert.co.x / LW, l.vert.co.z / H)
leaf = obj('Leaf', bm, True)
leaf.data.materials.append(mat)
for p in leaf.data.polygons:
    p.use_smooth = True
leaf.shape_key_add(name='Basis'); k = leaf.shape_key_add(name='bend')
for v, d in zip(leaf.data.vertices, k.data):
    # the same length along a curve whose angle grows towards the free edge, a little more at the top corner
    n, s, x, y = 40, v.co.x / LW, 0.0, 0.0
    for q in range(n):
        u = s * (q + 0.5) / n; a = 1.15 * u ** 1.6 * (1 + 0.25 * (v.co.z / H - 0.5)); x += math.cos(a) * LW * s / n; y += math.sin(a) * LW * s / n
    d.co = (x, y, v.co.z)

# the shadow on the ground around the standing book: how much of the sky each point still sees
bpy.ops.mesh.primitive_plane_add(size=1); ground = bpy.context.object; ground.name = 'Ground'
ground.scale = (1.36, 0.68, 1); ground.location = (W / 2, 0, -0.0005)
im = bpy.data.images.new('shadow', 256, 128, float_buffer=True); gm = bpy.data.materials.new('g'); gm.use_nodes = True
node = gm.node_tree.nodes.new('ShaderNodeTexImage'); node.image = im; gm.node_tree.nodes.active = node; ground.data.materials.append(gm)
sc.world.light_settings.distance = 0.55; sc.cycles.samples = 512
leaf.hide_render = True
bpy.ops.object.select_all(action='DESELECT'); ground.select_set(True); bpy.context.view_layer.objects.active = ground
bpy.ops.object.bake(type='AO', margin=0)
px = list(im.pixels); out = bpy.data.images.new('out', 256, 128)
o2 = [0.0] * len(px)
for y in range(128):
    for x in range(256):
        i = (y * 256 + x) * 4; e = min(x, 255 - x) / 40, min(y, 127 - y) / 24
        s = max(0.0, 1 - px[i]) ** 0.6 * min(1, e[0]) * min(1, e[1]); o2[i] = o2[i + 1] = o2[i + 2] = s; o2[i + 3] = 1
out.pixels = o2
sc.view_settings.view_transform = 'Raw'
sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.quality = 86; sc.render.image_settings.color_mode = 'RGB'
out.save_render(os.path.join(OUT, 'shadow.webp'), scene=sc)

# one piece for everything that does not move: fewer things to draw
bpy.ops.object.select_all(action='DESELECT')
for o in (back, spine, pages):
    o.select_set(True)
bpy.context.view_layer.objects.active = back; bpy.ops.object.join(); back.name = back.data.name = 'Body'
# the cover and the leaf turn around the hinge
for o, y in ((front, -(T / 2 - BOARD)), (leaf, 0.0)):
    if o is front:
        o.data.transform(__import__('mathutils').Matrix.Translation((-HINGE, -y, 0))); o.location = (HINGE, y, 0)
    else:
        o.location = (HINGE, -(inner + 0.0), 0)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'scenes', 'book.blend'), compress=True)

bpy.ops.object.select_all(action='DESELECT')
for o in (front, back, leaf):
    o.select_set(True)
leaf.hide_render = False
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'book.glb'), export_format='GLB', use_selection=True, export_materials='NONE', export_animations=False, export_morph=True, export_morph_normal=True,
                          export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_yup=True)
for o in (front, back, leaf):
    print(o.name, len(o.data.vertices), 'corners', len(o.data.polygons), 'faces')
print('glb', os.path.getsize(os.path.join(OUT, 'book.glb')), 'shadow', os.path.getsize(os.path.join(OUT, 'shadow.webp')))

if PREVIEW:
    sc.view_settings.view_transform = 'AgX'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'
    front.rotation_euler.z = math.radians(-34); leaf.rotation_euler.z = math.radians(-14); leaf.data.shape_keys.key_blocks['bend'].value = -0.6 + 1.2
    bpy.ops.object.light_add(type='AREA', location=(-1.4, -2, 2)); l = bpy.context.object; l.data.energy = 60; l.data.size = 1.5; l.rotation_euler = (math.radians(50), 0, math.radians(-35))
    sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0.35, 0.37, 0.4, 1)
    bpy.ops.object.camera_add(location=(1.3, -2.6, 1.25)); c = bpy.context.object; c.rotation_euler = (Vector((0.3, 0, 0.48)) - c.location).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = 60; sc.camera = c
    sc.render.resolution_x, sc.render.resolution_y, sc.cycles.samples = 800, 800, 48
    sc.render.filepath = PREVIEW; bpy.ops.render.render(write_still=True)
