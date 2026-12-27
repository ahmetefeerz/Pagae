"""Path-traced reference of the scene behind Efai (Blender 5.3, Cycles with OptiX and OSL).

    blender -b --factory-startup -P tools/efai_scene/cycles_reference.py -- <builder.py> <output folder>

<builder.py> is efeerzurum-site/blender/build_gargantua.py. It is read, never changed, and its .blend is not opened: the scene is
built again in an empty file. What this picture proves is geometry: every ray is bent by the OSL shader with its own integrator (RK4),
so the edge of the shadow, the upper arc and the lower picture of the disk can be laid over a frame of web/js/efscene.js
(4.2 and 4.3; the scene of 4.4 has its own reference in tools/efai_space).
The disk here is a thin sheet; the live scene gives it thickness, so the clouds are not expected to match."""
import bpy, math, os, sys

builder, out = sys.argv[sys.argv.index('--') + 1:][:2]
src = open(builder, encoding='utf-8').read()
g = {'__name__': 'gargantua', '__file__': builder}
exec(compile(src, builder, 'exec'), g)

# the two palettes of COLOR in efscene.js, as ramps in linear light
RAMP = {
    'mono': [(0.0, (0.028, 0.029, 0.030)), (0.30, (0.17, 0.172, 0.175)), (0.58, (0.46, 0.467, 0.473)), (0.80, (0.76, 0.77, 0.78)), (1.0, (0.96, 0.975, 0.985))],
    'cinema': [(0.0, (0.050, 0.0075, 0.0022)), (0.30, (0.42, 0.070, 0.014)), (0.58, (1.0, 0.335, 0.085)), (0.80, (1.0, 0.70, 0.40)), (1.0, (0.95, 0.88, 0.80))],
}
W, H, SHADOW, DIST, INCL, ROLL, CY = 824, 1740, 0.15, 24.0, 8.0, -12.0, 0.25   # the welcome view of efaisky.js
sn = 1.5 * math.sqrt(3) / DIST * math.sqrt(1 - 1 / DIST); focal = SHADOW * W / (sn / math.sqrt(1 - sn * sn))
g['VIEWS']['efai'] = (DIST, INCL, 0.0, ROLL, math.degrees(2 * math.atan(H / 2 / focal)))
for name, ramp in RAMP.items():
    g['palette'] = lambda b, t, ramp=ramp: b.ramp(t, ramp)
    g['clear'](); g['setup'](W, H, 96); g['horizon'](); g['disk'](); g['lens'](); cam = g['camera']('efai'); cam.data.shift_y = CY - 0.5
    w = bpy.data.worlds.new('black'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0; bpy.context.scene.world = w
    bpy.context.scene.render.filepath = os.path.join(out, f'cycles_{name}.png'); bpy.ops.render.render(write_still=True)
