"""Fast look at desk surfaces only: blender -b --python wood_probe.py -- <out_dir> <id> [<id> ...] [key=value ...] (overrides preset values)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, pagae_scene as P
a = sys.argv[sys.argv.index("--") + 1:]
out, ids = a[0], [x for x in a[1:] if "=" not in x]
ov = dict(x.split("=") for x in a[1:] if "=" in x)
parts = P.build_scene({})
for n in ("board_l", "board_r", "spine", "block_l", "block_r", "turn"):
    parts[n].hide_render = True
for n in ("HeadbandTop", "HeadbandTail"):
    bpy.data.objects[n].hide_render = True
cd = bpy.data.cameras.new("probe"); cam = bpy.data.objects.new("probe", cd); bpy.context.scene.collection.objects.link(cam)
cam.location = (0, 0, 1); cd.type = "ORTHO"; cd.ortho_scale = 0.62
P.apply_lighting(parts, parts["presets"]["lighting"]["studio"])
for i in ids:
    p = dict(parts["presets"]["desk"][i]); p.update({k: float(v) for k, v in ov.items()})
    P.apply_desk(parts, p); P.render_setup(res=(512, 512), samples=24); P.render(os.path.join(out, i + ".png"), "probe")
