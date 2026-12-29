"""Cuts the pictures of film.js into a loop without a seam and writes the films and the still pictures of the app.

    blender -b --factory-startup -P tools/efai_universe/film.py -- FRAMES_DIR [kbit/s] [theme] [stills] [size=80]

One theme per process lets the three run side by side."""
import os, sys
import bpy

args = sys.argv[sys.argv.index('--') + 1:]
SRC, RATE = os.path.abspath(args[0]), int(args[1]) if len(args) > 1 else 760
SIZE = next((int(a[5:]) for a in args[2:] if a.startswith('size=')), 100)   # per cent; the ten cosmic scenes are 432 x 768
ONLY = [a for a in args[2:] if a != 'stills' and not a.startswith('size=')]
STILLS = 'stills' in args                                      # only the still pictures
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'web', 'assets', 'efai')
FPS, SEC, EXTRA = 24, 10, 2
LOOP, OVER = SEC * FPS, EXTRA * FPS

for theme in ONLY or sorted(os.listdir(SRC)):
    folder = os.path.join(SRC, theme)
    files = sorted(f for f in os.listdir(folder) if f.endswith('.png'))
    assert len(files) == LOOP + OVER, (theme, len(files))
    sc = bpy.data.scenes.new(theme)
    bpy.context.window.scene = sc
    sc.view_settings.view_transform = 'Standard'                   # the pictures are finished: nothing may be graded again
    r = sc.render
    r.fps, sc.frame_start, sc.frame_end = FPS, 1, LOOP
    first = bpy.data.images.load(os.path.join(folder, files[0]))
    r.resolution_x, r.resolution_y, r.resolution_percentage = first.size[0], first.size[1], SIZE
    se = sc.sequence_editor_create()

    def strip(name, names, start, channel):
        s = se.strips.new_image(name, os.path.join(folder, names[0]), channel, start)
        for f in names[1:]:
            s.elements.append(f)
        s.frame_final_duration = len(names)
        return s

    # the loop ends where the extra seconds begin; those lie over its start and fade out there
    strip('loop', files[:LOOP], 1, 1)
    tail = strip('tail', files[LOOP:], 1, 2)
    tail.blend_type = 'ALPHA_OVER'
    for k in range(OVER + 1):
        t = k / OVER
        tail.blend_alpha = 1 - t * t * (3 - 2 * t)
        tail.keyframe_insert('blend_alpha', frame=1 + k)
    # the still picture is the first one of the film, so that the film starts without a jump
    f = r.image_settings
    f.file_format, f.quality = 'WEBP', 82
    bpy.data.images.load(os.path.join(folder, files[LOOP])).save_render(os.path.join(OUT, f'still-{theme}.webp'), scene=sc)
    if STILLS:
        continue
    if hasattr(f, 'media_type'):
        f.media_type = 'VIDEO'
    f.file_format = 'FFMPEG'
    r.ffmpeg.format, r.ffmpeg.codec, r.ffmpeg.audio_codec = 'WEBM', 'WEBM', 'NONE'
    r.ffmpeg.constant_rate_factor, r.ffmpeg.ffmpeg_preset, r.ffmpeg.gopsize = 'NONE', 'GOOD', LOOP
    r.ffmpeg.video_bitrate, r.ffmpeg.maxrate, r.ffmpeg.minrate = RATE, RATE * 3, 0
    r.filepath, r.use_file_extension = os.path.join(OUT, f'film-{theme}.webm'), False
    bpy.ops.render.render(animation=True, scene=sc.name)
    print('film', theme, os.path.getsize(os.path.join(OUT, f'film-{theme}.webm')))
