"""Makes the opening film of the app from the pictures of opening.js: H.264, which every Android phone decodes in hardware.

    blender -b --factory-startup -P tools/efai_universe/opening.py -- FRAMES_DIR OUT.mp4 FPS CRF"""
import os, sys
import bpy

a = sys.argv[sys.argv.index('--') + 1:]
src, out, fps, crf = os.path.abspath(a[0]), os.path.abspath(a[1]), int(a[2]), a[3]
files = sorted(f for f in os.listdir(src) if f.endswith('.png'))
sc = bpy.context.scene
sc.view_settings.view_transform = 'Standard'                       # the pictures are finished: nothing may be graded again
r = sc.render
r.fps, sc.frame_start, sc.frame_end = fps, 1, len(files)
first = bpy.data.images.load(os.path.join(src, files[0]))
r.resolution_x, r.resolution_y, r.resolution_percentage = first.size[0], first.size[1], 100
s = sc.sequence_editor_create().strips.new_image('film', os.path.join(src, files[0]), 1, 1)
for f in files[1:]:
    s.elements.append(f)
s.frame_final_duration = len(files)
f = r.image_settings
if hasattr(f, 'media_type'):
    f.media_type = 'VIDEO'
f.file_format = 'FFMPEG'
g = r.ffmpeg
g.format, g.codec, g.audio_codec, g.ffmpeg_preset, g.gopsize = 'MPEG4', 'H264', 'NONE', 'GOOD', 60
g.constant_rate_factor = crf                                       # PERC_LOSSLESS, HIGH, MEDIUM ... ('BEST' would keep 16 pictures in memory, which is level 5.0: too much for many phones)
r.filepath, r.use_file_extension = out, False
bpy.ops.render.render(animation=True)
print('film', os.path.getsize(out))
