"""A two-second test film (160 x 90) for the test files. blender -b --factory-startup -P tiny.py"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
s = reset(); gpu(8, 'BLENDER_EEVEE'); world('#20304a', 1); light('k', (-4, -5, 6), (0, 0, 0), 4, 900); camera((0, -8, 2), (0, 0, 0), 50); bpy.ops.mesh.primitive_torus_add(major_radius=1.4, minor_radius=0.5); o = bpy.context.object; shade(o); put(o, mat('t', '#ff8a3c', 0.3))
for f, a in ((1, 0), (49, 360)): o.rotation_euler = (math.radians(a), math.radians(a / 2), 0); o.keyframe_insert('rotation_euler', frame=f)
film(OUT + '/tiny.mp4', 160, 90, 1, 48, 60)
