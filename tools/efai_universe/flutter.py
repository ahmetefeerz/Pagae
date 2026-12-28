"""How a loose sheet of paper moves in weak air: Blender's cloth solver, then only the bending is kept.
  blender -b --factory-startup -P flutter.py -- OUT.bin SCENE.blend
A stiff sheet (1 x 1.4) is held by nothing, pushed by slow turbulence and a wind that turns. Of every frame the best fitting rigid
motion is taken out, because the scene in the app decides where a page flies and how it tumbles. The end runs into the beginning.
File: 'PGFL', u16 columns, u16 rows, u16 frames, u16 0, f32 scale, then i16 x, y, z for every point (row by row), then i8 nx, ny."""
import bpy, sys, math, struct, numpy as np
from mathutils import noise, Vector
OUT, BLEND = sys.argv[sys.argv.index('--') + 1:][:2]; C, R, N, JOIN, WARM = 13, 17, 64, 20, 50
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.frame_start, sc.frame_end = 1, WARM + (N + JOIN) * 2 + 4; sc.gravity = (0, 0, 0)
K = 2; c, r = (C - 1) * K + 1, (R - 1) * K + 1; v = [((i / (c - 1) - .5), (j / (r - 1) - .5) * 1.4, .02 * noise.noise(Vector((i * .13, j * .11, 3)))) for j in range(r) for i in range(c)]; f = [(j * c + i, j * c + i + 1, (j + 1) * c + i + 1, (j + 1) * c + i) for j in range(r - 1) for i in range(c - 1)]
m = bpy.data.meshes.new('Sheet'); m.from_pydata(v, [], f); o = bpy.data.objects.new('Sheet', m); sc.collection.objects.link(o)
s = o.modifiers.new('Cloth', 'CLOTH').settings; s.quality = 12; s.mass = .10; s.air_damping = 1.2; s.tension_stiffness = s.compression_stiffness = s.shear_stiffness = 60; s.bending_model = 'ANGULAR'; s.bending_stiffness = .3; s.bending_damping = .6; s.tension_damping = s.compression_damping = s.shear_damping = 12
o.modifiers['Cloth'].collision_settings.use_collision = False; pc = o.modifiers['Cloth'].point_cache; pc.frame_start, pc.frame_end = 1, sc.frame_end
def field(kind, strength, loc=(0, 0, 0), rot=(0, 0, 0), **k):
    bpy.ops.object.effector_add(type=kind, location=loc, rotation=rot); e = bpy.context.object; e.field.strength = strength
    for a, b in k.items(): setattr(e.field, a, b)
    return e
field('TURBULENCE', 120, size=.9, flow=.4, noise=.0, seed=11); w = field('WIND', 60, (0, 0, -2), flow=.6); field('HARMONIC', 4, rest_length=0., harmonic_damping=.4)
for k in range(0, sc.frame_end + 24, 24): w.rotation_euler = (1.0 * math.sin(k * .031), .8 * math.cos(k * .023), 0); w.keyframe_insert('rotation_euler', frame=k + 1); w.field.strength = 60 * (1 + .7 * math.sin(k * .05 + 1)); w.keyframe_insert('field.strength', frame=k + 1)
flat = np.array([(v[j * K * c + i * K][0], v[j * K * c + i * K][1], 0) for j in range(R) for i in range(C)]); keep = []; dg = bpy.context.evaluated_depsgraph_get()
for fr in range(1, sc.frame_end + 1):
    sc.frame_set(fr)
    if fr <= WARM or (fr - WARM) % 2: continue
    e = o.evaluated_get(dg); me = e.to_mesh(); p = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', p); p = p.reshape(-1, 3); q = np.array([p[j * K * c + i * K] for j in range(R) for i in range(C)]); e.to_mesh_clear()
    q = q - q.mean(0); U, S, V = np.linalg.svd(q.T @ flat); D = np.diag([1, 1, np.sign(np.linalg.det(U @ V))]); keep.append(q @ (U @ D @ V)); 
    if len(keep) == N + JOIN: break
P = np.array(keep); print('frames', len(P), 'depth', np.abs(P[..., 2]).max().round(3), 'step', np.abs(np.diff(P, axis=0)).max().round(4))
for i in range(JOIN): t = (i + 1) / (JOIN + 1); t = t * t * (3 - 2 * t); P[i] = P[N + i] * (1 - t) + P[i] * t
P = P[:N]; print('join', np.abs(P[0] - P[-1]).max().round(4), 'stretch', (np.linalg.norm(np.diff(P.reshape(N, R, C, 3), axis=2), axis=-1).mean() * (C - 1)).round(4))
G = P.reshape(N, R, C, 3); n = np.cross(np.gradient(G, axis=2), np.gradient(G, axis=1)); n /= np.linalg.norm(n, axis=-1, keepdims=True); k = 1.0
with open(OUT, 'wb') as h: h.write(b'PGFL' + struct.pack('<4Hf', C, R, N, 0, k)); h.write((np.clip(G / k, -1, 1) * 32767).round().astype('<i2').tobytes()); h.write((n[..., :2] * 127).round().astype('i1').tobytes())
import os; print(OUT, os.path.getsize(OUT)); bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True)
