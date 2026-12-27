"""A portable power station (an invented product). Units: centimetres. blender -b --factory-startup -P product.py -- [test|glb|stills|film]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
scene = reset()
def rbox(name, size, at=(0, 0, 0), r=1.0, seg=4, axis=None):
    """a box with round edges; axis='y' rounds only the edges that run along y"""
    import bmesh
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); [setattr(v, 'co', Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))) for v in bm.verts]
    if r: E = [e for e in bm.edges if axis is None or abs((e.verts[0].co - e.verts[1].co).normalized()['xyz'.index(axis)]) > 0.9]; bmesh.ops.bevel(bm, geom=E, offset=r, segments=seg, profile=0.5, affect='EDGES')
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); o.data.transform(__import__('mathutils').Matrix.Translation(at)); shade(o); flat(o); return o
def flat(o, a=0.6):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.shade_smooth_by_angle(angle=a)
    if o.modifiers: bake(o)
def cut(o, tools):
    for t in tools: m = o.modifiers.new('b', 'BOOLEAN'); m.object = t; m.operation = 'DIFFERENCE'; m.solver = 'EXACT'
    bake(o); [bpy.data.objects.remove(t) for t in tools]; flat(o); return o
def cyl(a, b, r, n=24): o = sweep('c', [a, b], r, n, up=(0.3, 0.9, 0.1) if abs(a[1] - b[1]) < 1 else (0, 0, 1)); flat(o); return o
def words(t, at, size, m, align='CENTER'):
    c = bpy.data.curves.new('t', 'FONT'); c.body = t; c.size = size; c.align_x = align; c.align_y = 'CENTER'; c.resolution_u = 2; c.extrude = 0.02; o = bpy.data.objects.new('t', c); scene.collection.objects.link(o); o.rotation_euler = (math.pi / 2, 0, 0); o.location = at; bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.transform(o.matrix_world); q = bpy.data.objects.new('t', me); scene.collection.objects.link(q); bpy.data.objects.remove(o); put(q, m); return q
W, D, H = 30, 20, 21
sh, dk, ac, gl, on, me_, cell, cap, pcb, chip, cop = mat('shell', '#e9ebee', 0.42), mat('graphite', '#262a31', 0.5), mat('accent', '#ff7a2f', 0.4), mat('screen', '#0a0e14', 0.12, coat=0.8), mat('lit', '#ffffff', 0.4, emit='#dff3ff', power=2.2), mat('steel', '#b8bec7', 0.28, 0.95), mat('cell', '#2f8f7a', 0.35, coat=0.3), mat('cap', '#d5d9de', 0.3, 0.9), mat('board', '#0f4a3a', 0.45), mat('chip', '#15171b', 0.4), mat('copper', '#c77b3f', 0.3, 0.9); ledm = mat('led', '#ffb27a', 0.4, emit='#ff8a3c', power=2.6); ok = mat('good', '#7ff0b2', 0.4, emit='#58e79a', power=2.0)
def shell():
    o = rbox('s', (W, D, H), (0, 0, H / 2), 3.2, 6); inner = rbox('i', (W - 1.6, D + 4, H - 1.6), (0, -2.8, H / 2), 2.4, 5, 'y'); cut(o, [inner]); vents = [rbox('v', (4, 0.42, 7.5), (s * W / 2, -5 + k * 1.5, H / 2 + 1), 0.2, 2) for s in (1, -1) for k in range(8)]; cut(o, vents); put(o, sh); A = [o]
    for s in (1, -1):
        for y in (-6, 6): A.append(put(rbox('f', (4, 2.6, 1.0), (s * 10, y, -0.3), 0.45, 3), dk))
    return join('Shell', A)
def handle():
    p = [(-10.4, 0, H - 0.4), (-10.4, 0, H + 2.4)] + [(-10.4 + 2.2 * (1 - math.cos(a)), 0, H + 2.4 + 2.2 * math.sin(a)) for a in np.linspace(0.3, math.pi / 2, 5)]; P = p + [(-x, y, z) for x, y, z in p[::-1]]; a = sweep('h', P, 1.15, 16, 1.0, up=(0, 1, 0)); put(a, dk); g = put(cyl((-5.6, 0, H + 4.6), (5.6, 0, H + 4.6), 1.42, 24), ac); A = [a, g]
    for s in (1, -1): A.append(put(rbox('b', (4.2, 4.6, 1.2), (s * 10.4, 0, H + 0.1), 0.5, 3), dk))
    return join('Handle', A)
def front():
    y = -D / 2 + 0.75; o = put(rbox('p', (W - 1.9, 1.3, H - 1.9), (0, y, H / 2), 2.3, 6, 'y'), dk); A = [o]; f = y - 0.65; A.append(put(rbox('bz', (12.6, 0.5, 6.4), (-6.2, f, 14.6), 0.24, 2), gl)); u = f - 0.27
    A += [words('87', (-9.4, u, 14.9), 4.4, on), words('%', (-6.35, u, 14.1), 1.9, on), words('W', (-0.8, u, 16.4), 1.0, on), words('640', (-2.7, u, 16.4), 1.5, on), words('5.2', (-3.0, u, 13.6), 1.5, ok), words('h', (-1.35, u, 13.4), 1.0, ok)]
    for k in range(10): A.append(put(rbox('g', (0.92, 0.1, 0.34), (-11.4 + k * 1.14, u, 12.1), 0), ok if k < 8 else chip))
    for x in (4.2, 10.0):   # wall sockets: a round well with two pins and two earth clips
        A.append(put(cyl((x, f + 0.1, 14.6), (x, f - 0.55, 14.6), 2.5, 40), sh)); A.append(put(cyl((x, f - 0.5, 14.6), (x, f - 0.62, 14.6), 2.02, 36), chip))
        for s in (1, -1): A.append(put(cyl((x + s * 0.95, f - 0.6, 14.6), (x + s * 0.95, f - 0.68, 14.6), 0.28, 12), me_)); A.append(put(rbox('e', (0.5, 0.2, 0.42), (x, f - 0.6, 14.6 + s * 1.86), 0), me_))
    for x in (-10.8, -7.9, -5.0): A.append(put(rbox('u', (2.1, 0.5, 1.15), (x, f, 8.6), 0.24, 3), me_)); A.append(put(rbox('u2', (1.5, 0.5, 0.42), (x, f - 0.1, 8.6), 0.2, 3), ac if x < -10 else chip))
    for x in (-10.8, -7.9, -5.0): A.append(put(rbox('c', (1.9, 0.5, 0.8), (x, f, 6.0), 0.24, 3), me_)); A.append(put(rbox('c2', (1.35, 0.5, 0.34), (x, f - 0.1, 6.0), 0.16, 3), chip))
    A.append(put(cyl((2.2, f + 0.1, 7.4), (2.2, f - 1.0, 7.4), 1.75, 40), me_)); A.append(put(cyl((2.2, f - 0.95, 7.4), (2.2, f - 1.06, 7.4), 1.35, 36), dk)); A.append(put(rbox('n', (0.22, 0.12, 0.8), (2.2, f - 1.08, 8.1), 0), ledm))
    for x in (6.4, 9.0, 11.6): A.append(put(cyl((x, f + 0.1, 7.4), (x, f - 0.35, 7.4), 0.92, 28), sh)); A.append(put(cyl((x, f - 0.3, 7.4), (x, f - 0.42, 7.4), 0.34, 16), ledm if x > 9 else ok if x < 9 else on))
    A.append(put(rbox('led', (23.0, 0.4, 0.42), (0, f - 0.02, 2.9), 0.18, 2), ledm)); return join('Panel', A)
def battery():
    A = [put(rbox('t', (22.6, 12.2, 0.9), (0, 1.6, 2.2), 0.35, 2), dk), put(rbox('t2', (22.6, 12.2, 0.9), (0, 1.6, 10.8), 0.35, 2), dk)]
    for i in range(8):
        for j in range(4): x, y = (i - 3.5) * 2.72, 1.6 + (j - 1.5) * 2.86; A.append(put(cyl((x, y, 2.6), (x, y, 10.6), 1.28, 16), cell)); A.append(put(cyl((x, y, 10.6), (x, y, 11.5), 0.62, 12), cap))
        if i % 2 == 0: A.append(put(rbox('bar', (3.6, 10.2, 0.16), ((i - 3) * 2.72, 1.6, 11.6), 0.06, 1), cop))
    return join('Battery', A)
def board():
    A = [put(rbox('b', (22.6, 12.2, 0.3), (0, 1.6, 13.4), 0.1, 1), pcb)]; r = np.random.default_rng(5)
    for x, y, w, d, h in ((-6, 1, 4.6, 4.6, 0.8), (6.8, 4.4, 3.2, 2.6, 0.7), (6.8, 0.2, 3.2, 2.6, 0.7)): A.append(put(rbox('k', (w, d, h), (x, y, 13.5 + h / 2), 0.12, 1), chip))
    for k in range(9): A.append(put(rbox('fin', (0.28, 5.6, 2.8), (-0.9 + k * 0.62, 2.0, 14.9), 0), me_))
    for x, y in ((-9.6, 5.6), (-7.0, 5.9), (-4.4, 5.9), (9.6, -2.4), (6.9, -2.6)): A.append(put(cyl((x, y, 13.5), (x, y, 16.2), 0.95, 20), chip)); A.append(put(cyl((x, y, 16.2), (x, y, 16.26), 0.8, 18), cap))
    A.append(put(sweep('coil', [(-6 + 1.6 * math.cos(a), -2.6 + 1.0 * math.sin(a) * 0.9, 14.6 + 0.75 * math.sin(a * 0 + 0)) for a in np.linspace(0, 2 * math.pi, 25)[:-1]], 0.62, 10, closed=True), cop))
    for _ in range(46): x, y = r.uniform(-10.6, 10.6), r.uniform(-4, 7.2); A.append(put(rbox('r', (0.5, 0.28, 0.2), (x, y, 13.62), 0), cap if r.random() < 0.5 else chip))
    return join('Board', A)
parts = {o.name: o for o in (shell(), handle(), front(), battery(), board())}
for k, o in parts.items(): print('PART', k, count(o))
print('TOTAL', sum(count(o) for o in parts.values()))
# 'Open' lifts the parts away from each other and closes them again; 'Closed' keeps still
MOVE = dict(Shell=(0, 0, 22), Handle=(0, 0, 27), Panel=(0, -17, 0), Battery=(0, 0, -1), Board=(0, 0, 2.4))
if 'glb' in ARGS: MOVE = {k: (x, y + 6, z - 12) for k, (x, y, z) in MOVE.items()}   # the reader turns the model about its closed middle: open it evenly around that point
def ease(t): return t * t * (3 - 2 * t)
for k, d in MOVE.items(): track(parts[k], 'Open', [(1, (0, 0, 0))] + [(1 + i * 4, tuple(c * ease(i / 11) for c in d)) for i in range(1, 12)] + [(93, d)] + [(93 + i * 4, tuple(c * (1 - ease(i / 11)) for c in d)) for i in range(1, 12)] + [(145, (0, 0, 0))], 'location'); parts[k].location = (0, 0, 0)
def studio(col='#c9d3e2', p=0.5): world(col, p); light('Key', (-46, -60, 62), (0, 0, 12), 40, 46000, '#fff4e8'); light('Rim', (52, 44, 50), (0, 0, 14), 34, 42000, '#cfe0ff'); light('Fill', (50, -60, 18), (0, 0, 10), 44, 12000)
S = 'stills' in ARGS
if 'glb' in ARGS: glb(OUT + '/station.glb', list(parts.values())); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'blender', 'station.blend'), compress=True)
if 'test' in ARGS or S:
    gpu(160 if S else 48); studio(); W_ = 1200 if S else 700; cam = camera((-52, -92, 42), (0, 0, 11.6), 82); scene.frame_set(1); shot(OUT + ('/station.png' if S else '/_p1.png'), W_, W_ * 9 // 10, True); scene.frame_set(60); cam.location = (-74, -112, 58); aim(cam, (0, -5, 23)); cam.data.lens = 55; shot(OUT + ('/station_open.png' if S else '/_p2.png'), W_, W_ * 9 // 10, True)
if 'film' in ARGS:
    gpu(48); studio('#101a2c', 1.0); fl = put(new('floor', [(-400, -400, -0.85), (400, -400, -0.85), (400, 400, -0.85), (-400, 400, -0.85)], [(0, 1, 2, 3)]), mat('floor', '#16223a', 0.35)); cam = camera((0, 0, 0), (0, 0, 1), 58)
    for f in range(1, 146, 6): a = math.radians(-128 + 46 * ease((f - 1) / 144)); cam.location = (112 * math.cos(a), 112 * math.sin(a), 44); cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = (Vector((0, -2, 17)) - cam.location).to_track_quat('-Z', 'Y'); cam.keyframe_insert('location', frame=f); cam.keyframe_insert('rotation_quaternion', frame=f)
    film(OUT + '/station.mp4', 1280, 720, 1, 144, 1300)
