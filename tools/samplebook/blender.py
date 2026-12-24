"""Two pictures of the sample book, rendered in Blender (headless):
   blender -b --factory-startup -P tools/samplebook/blender.py -- <work folder> star|funnel
   star   - a massive star just before its collapse, cut open: shells of ever heavier elements around an iron core.
            The order of the shells is right, their thickness is not to scale (the core is far smaller).
   funnel - Flamm's paraboloid z = 2 sqrt(Rs (r - Rs)): the exact shape of the equatorial plane outside a hole that does not spin."""
import bpy, math, sys, os

out, what = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = 'CYCLES'
S.cycles.samples = 96
S.cycles.use_denoising = True
try:
    pref = bpy.context.preferences.addons['cycles'].preferences
    pref.compute_device_type = 'OPTIX'
    pref.get_devices()
    for d in pref.devices:
        d.use = d.type != 'CPU'
    S.cycles.device = 'GPU'
except Exception as e:
    print('CPU render:', e)
S.view_settings.view_transform = 'AgX'
S.render.film_transparent = False
W = bpy.data.worlds.new('w')
S.world = W
W.use_nodes = True
W.node_tree.nodes['Background'].inputs[0].default_value = (0.0012, 0.002, 0.005, 1)


def mat(name, col, emit=0.0, rough=0.6, noise=None, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Emission Color'].default_value = (*col, 1)
    b.inputs['Emission Strength'].default_value = emit
    b.inputs['Alpha'].default_value = alpha
    if noise:
        c2, scale = noise
        t, r, g = n.new('ShaderNodeTexNoise'), n.new('ShaderNodeValToRGB'), n.new('ShaderNodeNewGeometry')
        t.inputs['Scale'].default_value = scale
        t.inputs['Detail'].default_value = 9
        t.inputs['Roughness'].default_value = 0.62
        r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = 0.36, 0.66
        r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (*c2, 1), (*col, 1)
        l.new(g.outputs['Position'], t.inputs['Vector'])
        l.new(t.outputs['Fac'], r.inputs['Fac'])
        l.new(r.outputs['Color'], b.inputs['Base Color'])
        l.new(r.outputs['Color'], b.inputs['Emission Color'])
    return m


def camera(loc, at, lens):
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    S.collection.objects.link(c)
    c.location = loc
    c.data.lens = lens
    e = bpy.data.objects.new('at', None)
    S.collection.objects.link(e)
    e.location = at
    k = c.constraints.new('TRACK_TO')
    k.target = e
    k.track_axis, k.up_axis = 'TRACK_NEGATIVE_Z', 'UP_Y'
    S.camera = c


def light(loc, power, size, col=(1, 1, 1)):
    o = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA'))
    S.collection.objects.link(o)
    o.location = loc
    o.data.energy, o.data.size, o.data.color = power, size, col
    o.rotation_euler = (-o.location).to_track_quat('-Z', 'Y').to_euler()


if what == 'star':
    S.render.resolution_x, S.render.resolution_y = 1200, 900
    # outside in: hydrogen, helium, carbon, neon, oxygen, silicon, iron
    shells = [(2.0, (1.0, 0.16, 0.035), (0.45, 0.03, 0.008), 1.1), (1.55, (1.0, 0.36, 0.06), (0.7, 0.14, 0.02), 1.3), (1.22, (1.0, 0.58, 0.13), (0.8, 0.3, 0.04), 1.5), (0.95, (1.0, 0.78, 0.30), (0.85, 0.5, 0.1), 1.7), (0.71, (1.0, 0.92, 0.62), (0.9, 0.7, 0.3), 2.0), (0.48, (0.82, 0.92, 1.0), (0.55, 0.7, 0.95), 2.4), (0.27, (0.42, 0.62, 1.0), (0.2, 0.35, 0.9), 4.0)]
    cut = None
    for i, (r, c, c2, e) in enumerate(shells):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=192, ring_count=96)
        o = bpy.context.object
        bpy.ops.object.shade_smooth()
        o.data.materials.append(mat('s%d' % i, c, e * 0.34, 0.8, (c2, 2.2 + i * 1.3)))
        if i < 6:  # an eighth is taken out, a little less of every deeper shell, so that each one shows its edge
            s = 3.0
            bpy.ops.mesh.primitive_cube_add(size=s)
            q = bpy.context.object
            k = 0.0
            q.location = (s / 2 + k, -s / 2 - k, s / 2 + k)
            q.hide_render = True
            b = o.modifiers.new('cut', 'BOOLEAN')
            b.operation, b.object, b.solver = 'DIFFERENCE', q, 'EXACT'
            q.data.materials.append(o.data.materials[0])
            # each shell is a real shell: hollow it with the next one
            bpy.ops.mesh.primitive_uv_sphere_add(radius=shells[i + 1][0] * 1.002, segments=192, ring_count=96)
            h = bpy.context.object
            h.hide_render = True
            h.data.materials.append(o.data.materials[0])
            b = o.modifiers.new('hollow', 'BOOLEAN')
            b.operation, b.object, b.solver = 'DIFFERENCE', h, 'EXACT'
    camera((5.2, -6.4, 4.3), (0.0, 0.0, 0.0), 54)
    S.view_settings.view_transform = 'Standard'
    S.view_settings.exposure = -0.35
    light((6, -5, 7), 260, 5, (1, 0.93, 0.85))
    light((-6, -3, 2), 90, 5, (0.5, 0.65, 1))
else:
    S.render.resolution_x, S.render.resolution_y = 1200, 800
    N, M, R = 120, 144, 9.0
    v, f = [], []
    for i in range(N + 1):
        r = 1 + (R - 1) * (i / N) ** 2
        z = 2 * math.sqrt(max(r - 1, 0)) - 2 * math.sqrt(R - 1)
        for j in range(M):
            a = 2 * math.pi * j / M
            v.append((r * math.cos(a), r * math.sin(a), z))
    for i in range(N):
        for j in range(M):
            f.append((i * M + j, i * M + (j + 1) % M, (i + 1) * M + (j + 1) % M, (i + 1) * M + j))
    me = bpy.data.meshes.new('flamm')
    me.from_pydata(v, [], f)
    me.shade_smooth()
    o = bpy.data.objects.new('flamm', me)
    S.collection.objects.link(o)
    me.materials.append(mat('surface', (0.010, 0.045, 0.19), 0.10, 0.75))

    def line(pts, r, m, cyclic):
        c = bpy.data.curves.new('c', 'CURVE')
        c.dimensions, c.bevel_depth, c.bevel_resolution = '3D', r, 2
        s = c.splines.new('POLY')
        s.points.add(len(pts) - 1)
        for p, q in zip(s.points, pts):
            p.co = (*q, 1)
        s.use_cyclic_u = cyclic
        x = bpy.data.objects.new('c', c)
        S.collection.objects.link(x)
        c.materials.append(m)
    z = lambda r: 2 * math.sqrt(max(r - 1, 0)) - 2 * math.sqrt(R - 1) + 0.012
    blue, hot = mat('grid', (0.25, 0.55, 1.0), 1.6), mat('edge', (1.0, 0.42, 0.10), 9.0)
    for k in range(24):
        a = 2 * math.pi * k / 24
        line([((1 + (R - 1) * (i / 60) ** 2) * math.cos(a), (1 + (R - 1) * (i / 60) ** 2) * math.sin(a), z(1 + (R - 1) * (i / 60) ** 2)) for i in range(61)], 0.011, blue, False)
    for r in (1.5, 2, 3, 4, 5, 6, 7, 8, 9):
        line([(r * math.cos(2 * math.pi * i / 160), r * math.sin(2 * math.pi * i / 160), z(r)) for i in range(160)], 0.011, blue, True)
    line([(math.cos(2 * math.pi * i / 160), math.sin(2 * math.pi * i / 160), z(1)) for i in range(160)], 0.05, hot, True)
    bpy.ops.mesh.primitive_circle_add(vertices=128, radius=1.0, fill_type='NGON', location=(0, 0, z(1) - 0.02))
    bpy.context.object.data.materials.append(mat('black', (0, 0, 0), 0, 1))
    camera((0, -19.5, 13.0), (0, 0, -2.3), 40)
    light((-8, -4, 9), 900, 8, (0.75, 0.86, 1))
    light((7, 6, 5), 260, 8, (1, 0.7, 0.5))

S.render.image_settings.file_format = 'PNG'
S.render.filepath = os.path.join(out, what + '.png')
bpy.ops.render.render(write_still=True)
