"""Puts the solved holds (hold.py) into a .blend and renders a sheet of them.
blender -b --factory-startup -P hold_blend.py -- hold.npz path.json out.blend out.png
Collections: Paper (four papers x corner, edge, middle, moving), Phone (the shape the app draws), Cloth (Blender's cloth solver on the same
pull) and Roll (geometry nodes: the page as a cylinder, the way of the old engine)."""
import bpy, sys, json, math, numpy as np
a = sys.argv[sys.argv.index('--') + 1:]; Z = np.load(a[0]); J = json.load(open(a[1])); h = float(Z['h']); NX, NY = int(Z['nx']), int(Z['ny'])
S = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def col(n):
    c = bpy.data.collections.new(n); S.collection.children.link(c); return c
def mat(n, rgb, thin):
    m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = .82
    if 'Transmission Weight' in b.inputs: b.inputs['Subsurface Weight'].default_value = .12 if thin else 0
    nz = t.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 260; nz.inputs['Detail'].default_value = 6; bp = t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .08; bp.inputs['Distance'].default_value = .002
    t.links.new(nz.outputs['Fac'], bp.inputs['Height']); t.links.new(bp.outputs['Normal'], b.inputs['Normal']); return m
def sheet(name, c, F, nx, ny, m, at):      # F: frames x nodes x 3 -> a mesh with one key per frame
    f = [(i * (ny + 1) + j, (i + 1) * (ny + 1) + j, (i + 1) * (ny + 1) + j + 1, i * (ny + 1) + j + 1) for i in range(nx) for j in range(ny)]
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in F[0]], [], f); me.polygons.foreach_set('use_smooth', [True] * len(f)); me.materials.append(m); o = bpy.data.objects.new(name, me); c.objects.link(o); o.location = at; o.scale = (1, -1, 1)
    o.shape_key_add(name='rest')
    for k in range(1, len(F)):
        s = o.shape_key_add(name='f%02d' % k); s.data.foreach_set('co', np.asarray(F[k], np.float32).ravel())
        for fr, v in ((k * 4 - 4, 0), (k * 4, 1), (k * 4 + 4, 0)):
            if fr >= 0 and not (k == len(F) - 1 and fr > k * 4): s.value = v; s.keyframe_insert('value', frame=fr)
    d = o.modifiers.new('Smooth', 'SUBSURF'); d.levels = 1; d.render_levels = 2; return o
W = mat('Book paper', (.86, .82, .72), True); T = mat('Thick paper', (.80, .74, .62), False); B = mat('Phone', (.45, .68, .86), True); R = mat('Cloth', (.86, .55, .42), True); G = mat('Roll', (.6, .8, .55), True); D = mat('Table', (.035, .05, .07), False)
cases = list(J['cases']); papers = [k for k in ('light_60g', 'book_80g', 'thick_160g', 'stiff_300g')]; P = col('Paper')
X = lambda i: i * 1.75; Y = lambda i: -i * 2.3
for i, p in enumerate(papers):
    for j, c in enumerate(cases): sheet(p + ' ' + c, P, Z[p + '__' + c], NX, NY, T if p[0] in 'ts' else W, (X(i), Y(j), 0))
Q = col('Phone'); rest = np.array(J['cases'][cases[0]]['shape'][0]).reshape(-1, 3)
for j, c in enumerate(cases): sh = [np.array(s).reshape(-1, 3) for s in J['cases'][c]['shape']]; sheet('phone ' + c, Q, [sh[0]] + sh, J['nx'], J['ny'], B, (X(4), Y(j), 0))
# Blender's cloth: the same first frame, the spine and the held node pinned; an empty carries the held node along the hand's way
C = col('Cloth')
for j, c in enumerate(cases):
    F = Z['book_80g__' + c]; o = sheet('cloth ' + c, C, F[:1], NX, NY, R, (X(5), Y(j), 0)); o.shape_key_clear(); q = J['cases'][c]; n = round(q['u'] * NX) * (NY + 1) + round(q['v'] * NY); g = o.vertex_groups.new(name='pin'); g.add(list(range(NY + 1)) + [n], 1, 'ADD')
    e = bpy.data.objects.new('hand ' + c, None); C.objects.link(e); e.empty_display_size = .06; e.parent = o; k = o.vertex_groups.new(name='hand'); k.add([n], 1, 'ADD'); hk = o.modifiers.new('Hand', 'HOOK'); p0 = F[0][n]; e.location = p0; bpy.context.view_layer.update(); hk.object = e; hk.vertex_group = 'hand'; hk.matrix_inverse = e.matrix_world.inverted() @ o.matrix_world
    for t in range(len(F)): e.location = F[t][n]; e.keyframe_insert('location', frame=t * 4)
    m = o.modifiers.new('Cloth', 'CLOTH'); s = m.settings; s.quality = 12; s.mass = .08 * .0216 / (NX * NY) * 1000; s.tension_stiffness = s.compression_stiffness = 60; s.shear_stiffness = 40; s.bending_stiffness = 8; s.vertex_group_mass = 'pin'; m.point_cache.frame_end = 76
    while o.modifiers[0].name != 'Hand': o.modifiers.move(o.modifiers.find('Hand'), 0)
    o.modifiers.move(o.modifiers.find('Cloth'), 1)
# geometry nodes: a page rolled around a cylinder, no weight, no hand - what the engine did before 3.0
ng = bpy.data.node_groups.new('Page roll', 'GeometryNodeTree'); ng.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); ng.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
rs = ng.interface.new_socket('Line', in_out='INPUT', socket_type='NodeSocketFloat'); rs.default_value = .5; rr = ng.interface.new_socket('Radius', in_out='INPUT', socket_type='NodeSocketFloat'); rr.default_value = .16
N, Lk = ng.nodes, ng.links; I = N.new('NodeGroupInput'); O = N.new('NodeGroupOutput'); sp = N.new('GeometryNodeSetPosition'); po = N.new('GeometryNodeInputPosition'); se = N.new('ShaderNodeSeparateXYZ'); co = N.new('ShaderNodeCombineXYZ')
def M(op, x, y=None):
    m = N.new('ShaderNodeMath'); m.operation = op
    for i, v in enumerate((x, y)):
        if v is None: continue
        if isinstance(v, (int, float)): m.inputs[i].default_value = v
        else: Lk.new(v, m.inputs[i])
    return m.outputs[0]
Lk.new(po.outputs[0], se.inputs[0]); x, y = se.outputs[0], se.outputs[1]; l, r = I.outputs['Line'], I.outputs['Radius']; past = M('MAXIMUM', M('SUBTRACT', x, l), 0.); ang = M('MINIMUM', M('DIVIDE', past, r), math.pi); flat = M('SUBTRACT', past, M('MULTIPLY', ang, r))
nx_ = M('SUBTRACT', M('ADD', M('MINIMUM', x, l), M('MULTIPLY', M('SINE', ang), r)), flat); nz_ = M('MULTIPLY', M('SUBTRACT', 1., M('COSINE', ang)), r); Lk.new(nx_, co.inputs[0]); Lk.new(y, co.inputs[1]); Lk.new(nz_, co.inputs[2]); Lk.new(co.outputs[0], sp.inputs['Position']); Lk.new(I.outputs[0], sp.inputs['Geometry']); Lk.new(sp.outputs[0], O.inputs[0])
K = col('Roll'); u = np.linspace(0, 1, 41); v = np.linspace(0, h, 9); fl = np.array([(p, q, 0) for p in u for q in v]); o = sheet('roll', K, [fl], 40, 8, G, (X(6), Y(1), 0)); o.shape_key_clear(); gm = o.modifiers.new('Page roll', 'NODES'); gm.node_group = ng; o.modifiers.move(1, 0)
bpy.ops.mesh.primitive_plane_add(size=60, location=(4, -3, -.012)); bpy.context.object.data.materials.append(D); bpy.context.object.name = 'Table'
def text(s, x, y, size=.17):
    t = bpy.data.curves.new(s, 'FONT'); t.body = s; t.size = size; t.align_x = 'CENTER'; o = bpy.data.objects.new('label ' + s, t); S.collection.objects.link(o); o.location = (x, y, .001); m = bpy.data.materials.get('Label') or mat('Label', (.9, .9, .85), False); t.materials.append(m)
for i, s in enumerate(['60 g', '80 g (book)', '160 g', '300 g', 'Pagae, phone', 'Blender cloth', 'Roll (nodes)']): text(s, X(i) + .5, .18)
for n, loc, e, sz in (('Key', (-3, 5, 9), 1400, 3), ('Fill', (14, -8, 8), 420, 6)):
    d = bpy.data.lights.new(n, 'AREA'); d.energy = e; d.size = sz; o = bpy.data.objects.new(n, d); S.collection.objects.link(o); o.location = loc; o.rotation_euler = (-(__import__('mathutils').Vector(loc) - __import__('mathutils').Vector((5.7, -2.6, 0)))).to_track_quat('-Z', 'Y').to_euler()
cam = bpy.data.cameras.new('Camera'); cam.type = 'ORTHO'; cam.ortho_scale = 13.2; o = bpy.data.objects.new('Camera', cam); S.collection.objects.link(o); V = __import__('mathutils').Vector; tg = V((5.75, -2.9, .1)); o.location = tg + V((0, -8, 10)); o.rotation_euler = (tg - o.location).to_track_quat('-Z', 'Y').to_euler(); S.camera = o
S.frame_start, S.frame_end = 0, 72; S.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
S.render.resolution_x, S.render.resolution_y = 2000, 960; S.view_settings.view_transform = 'AgX'
if S.world is None: S.world = bpy.data.worlds.new('World')
S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs[0].default_value = (.05, .06, .08, 1)
for f in range(0, 41): S.frame_set(f)
dg = bpy.context.evaluated_depsgraph_get()
for c in cases:
    e = bpy.data.objects['cloth ' + c].evaluated_get(dg); z = np.array([v.co[:] for v in e.data.vertices]); print('CLOTH %s frame 40: highest %.2f, farthest %.2f, finite %s' % (c, z[:, 2].max(), np.abs(z).max(), np.isfinite(z).all()))
bpy.ops.wm.save_as_mainfile(filepath=a[2], compress=True); S.render.filepath = a[3]; bpy.ops.render.render(write_still=True); print('SAVED')
