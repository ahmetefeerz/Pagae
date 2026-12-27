"""The brand board's "3D Book Identity": a night-blue cloth cover with the P ribbon in gold foil, and an open copy with the ribbon between its pages.
blender -b --factory-startup -P brand_book.py -- mark.svg out.blend out.png"""
import bpy, sys, math
from mathutils import Vector as V
svg, blend, png = sys.argv[sys.argv.index('--') + 1:]; S = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def mat(n, rgb, rough=.6, metal=0., bump=0., scale=300):
    m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if bump:
        w = t.nodes.new('ShaderNodeTexNoise'); w.inputs['Scale'].default_value = scale; w.inputs['Detail'].default_value = 3; k = t.nodes.new('ShaderNodeBump'); k.inputs['Strength'].default_value = bump; k.inputs['Distance'].default_value = .004; c = t.nodes.new('ShaderNodeTexCoord'); t.links.new(c.outputs['Object'], w.inputs['Vector']); t.links.new(w.outputs['Fac'], k.inputs['Height']); t.links.new(k.outputs['Normal'], b.inputs['Normal'])
    return m
cloth = mat('Night cloth', (.016, .021, .085), .75, 0, .5, 420); gold = mat('Gold foil', (.90, .54, .18), .46, .72, .10, 90); deep = mat('Gold fold', (.36, .15, .03), .5, .6); paper = mat('Paper', (.86, .79, .66), .85, 0, .05); table = mat('Table', (.010, .012, .024), .6, 0, .02, 30)
def box(n, size, loc, m, r=.01, par=None):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.name = n; o.scale = size; bpy.ops.object.transform_apply(scale=True); o.location = loc; b = o.modifiers.new('Edge', 'BEVEL'); b.width = r; b.segments = 4; o.data.materials.append(m); o.parent = par; bpy.ops.object.shade_smooth(); return o
W, H, T = 1.5, 2.2, .3
root = bpy.data.objects.new('Closed book', None); S.collection.objects.link(root)
for z in (0, T): box('Board', (W, H, .045), (0, 0, z), cloth, .018, root)
box('Spine', (.05, H, T + .045), (-W / 2, 0, T / 2), cloth, .022, root); pg = box('Pages', (W - .09, H - .1, T - .05), (-.02, 0, T / 2), paper, .006, root)
t = paper.copy(); t.name = 'Page edges'; n = t.node_tree; wv = n.nodes.new('ShaderNodeTexWave'); wv.bands_direction = 'Z'; wv.inputs['Scale'].default_value = 34; wv.inputs['Distortion'].default_value = .6; c = n.nodes.new('ShaderNodeTexCoord'); r = n.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = (.52, .44, .32, 1); r.color_ramp.elements[1].color = (.9, .83, .69, 1); n.links.new(c.outputs['Object'], wv.inputs['Vector']); n.links.new(wv.outputs['Fac'], r.inputs['Fac']); n.links.new(r.outputs[0], n.nodes['Principled BSDF'].inputs['Base Color']); pg.data.materials[0] = t
bpy.ops.preferences.addon_enable(module='io_curve_svg'); before = set(bpy.data.objects); bpy.ops.import_curve.svg(filepath=svg); new = [o for o in bpy.data.objects if o not in before and o.type == 'CURVE']
new.sort(key=lambda o: -(o.dimensions.x * o.dimensions.y)); bpy.data.objects.remove(new[0]); marks = new[1:]
k = 1.0 / max(marks[0].dimensions.y, 1e-6) * 1.0; lo = [min((o.matrix_world @ V(c))[i] for o in marks for c in o.bound_box) for i in (0, 1)]; hi = [max((o.matrix_world @ V(c))[i] for o in marks for c in o.bound_box) for i in (0, 1)]
from mathutils.geometry import tessellate_polygon
for i, o in enumerate(marks):   # the outline as points, filled here: the import's own fill leaves holes in the bowl of the P
    ring = []
    for sp in o.data.splines:
        q = sp.bezier_points; one = []
        for a in range(len(q)):
            c, d = q[a], q[(a + 1) % len(q)]
            for u in [t / 12 for t in range(12)]: one.append(o.matrix_world @ (c.co * (1 - u) ** 3 + c.handle_right * 3 * u * (1 - u) ** 2 + d.handle_left * 3 * u * u * (1 - u) + d.co * u ** 3))
        ring.append([V(((v.x - (lo[0] + hi[0]) / 2) * k + .03, (v.y - (lo[1] + hi[1]) / 2) * k + .12, 0)) for n, v in enumerate(one) if (v - one[n - 1]).length > 1e-6])
    vs = [v for r_ in ring for v in r_]; me = bpy.data.meshes.new('P ribbon'); me.from_pydata(vs, [], tessellate_polygon(ring)); me.materials.append(gold if i == 0 else deep); m = bpy.data.objects.new('P ribbon %d' % i, me); S.collection.objects.link(m); m.location.z = T + .0262 + i * .002; m.parent = root; bpy.data.objects.remove(o)
def strip(n, pts, w, m, par=None):   # a ribbon through points (x, y, z), w wide across x
    me = bpy.data.meshes.new(n); vs = []; fs = []
    for i, p in enumerate(pts): vs += [(p[0] - w / 2, p[1], p[2]), (p[0] + w / 2, p[1], p[2])]; fs += [(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i)] if i else []
    me.from_pydata(vs, [], fs); o = bpy.data.objects.new(n, me); S.collection.objects.link(o); me.materials.append(m); s = o.modifiers.new('Thick', 'SOLIDIFY'); s.thickness = .006; me.polygons.foreach_set('use_smooth', [True] * len(fs)); o.parent = par; return o
strip('Ribbon', [(-.42, -H / 2 + .12, T / 2), (-.42, -H / 2 - .03, T / 2 - .01), (-.42, -H / 2 - .10, T / 2 - .06), (-.42, -H / 2 - .16, .03), (-.41, -H / 2 - .30, -.012), (-.38, -H / 2 - .52, -.014)], .12, gold, root)
root.rotation_euler = (0, 0, math.radians(13)); root.location = (-1.05, 0, .03)
# the open copy: two blocks with the resting curve of the app's page (engine: bend .062)
op = bpy.data.objects.new('Open book', None); S.collection.objects.link(op); box('Cover', (3.1, 2.24, .04), (0, 0, 0), cloth, .016, op); h = 1 / .7
def rest(x): d = abs(x) / h; o = max(1 - abs(x), 0) / h; return h * .062 * ((1 - math.exp(-d / .07)) - .9 * d * d - .42 * math.exp(-o / .04))
for sg in (-1, 1):
    N = 40; me = bpy.data.meshes.new('Block'); vs = []; fs = []
    for i in range(N + 1):
        x = i / N; z = .16 + rest(x) * 1.5
        for y in (-1.06, 1.06): vs += [(sg * x * 1.48, y, z), (sg * x * 1.48, y, .02)]
    for i in range(N): a = i * 4; fs += [(a, a + 2, a + 6, a + 4), (a + 1, a, a + 4, a + 5), (a + 2, a + 3, a + 7, a + 6)]
    e = N * 4; fs.append((e, e + 2, e + 3, e + 1)); me.from_pydata(vs, [], fs); me.polygons.foreach_set('use_smooth', [True] * len(fs)); o = bpy.data.objects.new('Block', me); S.collection.objects.link(o); me.materials.append(t); me.materials.append(paper)
    for p in me.polygons: p.material_index = 1 if p.index % 3 == 0 and p.index < 3 * N else 0
    o.modifiers.new('Edge', 'EDGE_SPLIT'); o.parent = op; ink = mat('Ink', (.09, .075, .06), .9)
    for l in range(15):
        y = .78 - l * .1; w = 1.0 if l % 5 != 4 else .6
        q = strip('Line', [(0, 0, 0)] * 2, .1, ink, op); q.data.clear_geometry(); n0 = 12; q.data.from_pydata([(sg * (.27 + w * i / n0) if sg > 0 else -(1.27 - w * i / n0), y + d, .163 + rest(abs((.27 + w * i / n0) if sg > 0 else (1.27 - w * i / n0)) / 1.48) * 1.5) for i in range(n0 + 1) for d in (0, .022)], [], [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n0)]); q.modifiers.clear()
strip('Ribbon open', [(.03, 1.05, .19), (.05, .4, .20), (.06, -.4, .20), (.07, -1.0, .19), (.075, -1.09, .15), (.08, -1.16, .03), (.09, -1.34, -.022), (.12, -1.55, -.024)], .11, gold, op)
op.location = (1.75, .35, .03); op.rotation_euler = (0, 0, math.radians(-9)); op.scale = (.82,) * 3
bpy.ops.mesh.primitive_plane_add(size=40); bpy.context.object.data.materials.append(table); bpy.context.object.name = 'Table'
def light(n, loc, e, sz, col, to=(0, 0, 0)):
    d = bpy.data.lights.new(n, 'AREA'); d.energy = e; d.size = sz; d.color = col; o = bpy.data.objects.new(n, d); S.collection.objects.link(o); o.location = loc; o.rotation_euler = (V(to) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
light('Key', (-3.2, 2.6, 3.6), 210, 1.6, (1, .87, .70)); light('Rim', (3.6, 3.4, 2.2), 120, 2.2, (.50, .58, 1)); light('Sky', (-.4, 5.2, 5.2), 90, 3.4, (1, .93, .84)); light('Soft', (0, -4, 4.5), 46, 4, (1, .95, .9))
S.world = S.world or bpy.data.worlds.new('World'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs[0].default_value = (.010, .012, .026, 1)
cam = bpy.data.cameras.new('Camera'); cam.lens = 50; o = bpy.data.objects.new('Camera', cam); S.collection.objects.link(o); o.location = (.45, -5.9, 5.0); tg = V((.45, -.1, .08)); o.rotation_euler = (tg - o.location).to_track_quat('-Z', 'Y').to_euler(); cam.dof.use_dof = True; cam.dof.focus_distance = (V((-.9, -.2, .3)) - o.location).length; cam.dof.aperture_fstop = 5.6; S.camera = o
S.render.engine = 'CYCLES'; S.cycles.samples = 96; S.cycles.use_denoising = True
try:
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    S.cycles.device = 'GPU'
except Exception as e: print('CPU', e)
S.render.resolution_x, S.render.resolution_y = 1090, 620; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True); S.render.filepath = png; bpy.ops.render.render(write_still=True); print('SAVED')
