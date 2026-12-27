"""Reference picture of Efai SPACE, path by path, with Blender's Cycles (made with Blender 5.3).

    blender -b --factory-startup -P tools/efai_space/reference.py -- <output folder> <pose as JSON> [--save]

Pose: {"name", "r", "incl", "az", "fov", "spin", "t", "theme": 0 mono | 1 cinema | 2 blue, "w", "h", "samples", "dot"}.
Writes <name>.exr and <name>.f32 (linear light, no bloom, no film curve) and, with --save, <name>.blend with the finished scene and a compositor
(bloom, AgX) to look around in, and <name>_graded.png. It starts from an empty file; no existing .blend is opened or changed. The output folder must hold
plasma.png from plasma.py and puff.pgm from compare.js."""
import bpy, json, math, os, sys

args = sys.argv[sys.argv.index('--') + 1:]; out = os.path.abspath(args[0]); here = os.path.dirname(os.path.abspath(__file__))
P = dict(name='reference', r=50, incl=10, az=0.6, fov=42, spin=0.6, t=120, theme=1, w=360, h=640, samples=48, turn=0.05, sub=6); P.update(json.loads(args[1]))
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.shading_system = True; cy.samples = P['samples']; cy.use_adaptive_sampling = False; cy.use_denoising = False; cy.max_bounces = 0; cy.pixel_filter_type = 'BLACKMAN_HARRIS'; cy.filter_width = 1.5
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = P['w'], P['h'], 100

a = P['spin']; z1 = 1 + (1 - a * a) ** (1 / 3) * ((1 + a) ** (1 / 3) + (1 - a) ** (1 / 3)); z2 = math.sqrt(3 * a * a + z1 * z1); isco = 3 + z2 - math.sqrt((3 - z1) * (3 + z1 + 2 * z2))
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=100); ball = bpy.context.object; ball.name = 'Bent light (Kerr)'
mat = bpy.data.materials.new('Kerr disk'); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear(); text = bpy.data.texts.load(os.path.join(here, 'kerr_disk.osl')); sh = nt.nodes.new('ShaderNodeScript'); sh.mode = 'INTERNAL'; sh.script = text
o = nt.nodes.new('ShaderNodeOutputMaterial')
if not sh.inputs: sys.exit('the OSL shader did not compile')
# the maps as they are, no colour space and no mixing with the fourth channel
import numpy as np
im = bpy.data.images.load(os.path.join(out, 'plasma.png')); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; w, h = im.size; px = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(-1, 4)
def flat(name, rgb):
    i = bpy.data.images.new(name, w, h, alpha=False, float_buffer=True, is_data=True); b = np.ones((w * h, 4), np.float32); b[:, :3] = rgb; i.pixels.foreach_set(b.ravel()); i.filepath_raw = os.path.join(out, name + '.exr'); i.file_format = 'OPEN_EXR'; i.save(); return i.filepath_raw
rgb, alpha = flat('plasma_rgb', px[:, :3]), flat('plasma_a', px[:, 3:4])
val = dict(plasma_rgb=rgb, plasma_a=alpha, puffs=os.path.join(out, 'puff.pgm'), spin=a, r0=P['r'], incl=P['incl'], az=P['az'], when=P['t'], rin=isco, theme=P['theme'], turn=P['turn'], sub=P['sub'], dot_size=P.get('dot', 2 * math.tan(math.radians(P['fov'] / 2)) / min(P['w'], P['h'])))
for k, v in val.items(): sh.inputs[k].default_value = v
nt.links.new(sh.outputs[0], o.inputs[0]); ball.data.materials.append(mat)
cd = bpy.data.cameras.new('Observer'); cam = bpy.data.objects.new('Observer', cd); sc.collection.objects.link(cam); sc.camera = cam; cd.sensor_fit = 'HORIZONTAL' if P['w'] <= P['h'] else 'VERTICAL'; cd.angle = math.radians(P['fov']); cd.clip_end = 1000
sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'; sc.render.filepath = os.path.join(out, P['name'] + '.exr')
bpy.ops.render.render(write_still=True)
r = bpy.data.images.load(sc.render.filepath); r.colorspace_settings.name = 'Linear Rec.709'; b = np.empty(P['w'] * P['h'] * 4, np.float32); r.pixels.foreach_get(b); b.reshape(P['h'], P['w'], 4)[::-1, :, :3].copy().tofile(os.path.join(out, P['name'] + '.f32')); bpy.data.images.remove(r)
if '--save' in args:
    # for looking around: glare in the compositor and Blender's own AgX. The numbers above are taken before both
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - High Contrast'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_depth = '16'; sc.render.filepath = os.path.join(out, P['name'] + '_graded.png')
    ng = bpy.data.node_groups.new('Glare', 'CompositorNodeTree'); ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor'); r, gl, o2 = ng.nodes.new('CompositorNodeRLayers'), ng.nodes.new('CompositorNodeGlare'), ng.nodes.new('NodeGroupOutput')
    for k, v in (('Type', 'Bloom'), ('Threshold', 1.2), ('Strength', 0.22), ('Size', 0.6)):
        if k in gl.inputs: gl.inputs[k].default_value = v
    ng.links.new(r.outputs['Image'], gl.inputs['Image']); ng.links.new(gl.outputs['Image'], o2.inputs[0]); sc.compositing_node_group = ng
    bpy.ops.render.render(write_still=True); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, P['name'] + '.blend'))
