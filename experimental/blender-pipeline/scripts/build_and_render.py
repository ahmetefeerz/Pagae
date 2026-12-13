"""Builds the Pagae book environment and renders the test sets.

blender -b -noaudio --python build_and_render.py -- <job> [<job> ...] [--samples N] [--scale 0.5]
jobs: quick, save, original, desks, papers, lighting, covers, cameras, thickness, turn, environment, desk_textures, all
Writes renders/<job>/*.png, scenes/pagae_book_environment.blend and renders/timings.json (seconds per image).
"""
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import pagae_scene as P  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["quick"]
opt = {"samples": 96, "scale": 1.0}
jobs = []
i = 0
while i < len(argv):
    if argv[i].startswith("--"):
        opt[argv[i][2:]] = float(argv[i + 1]); i += 2
    else:
        jobs.append(argv[i]); i += 1
if "all" in jobs:
    jobs = ["original", "desks", "papers", "lighting", "covers", "cameras", "thickness", "turn", "environment", "desk_textures", "save"]

OUT = os.path.join(P.ROOT, "renders")
TIMES = os.path.join(OUT, "timings.json")
timings = json.load(open(TIMES)) if os.path.exists(TIMES) else {}


def res(w, h):
    k = opt["scale"]
    return (int(w * k), int(h * k))


def shot(job, name, cam, w=1600, h=1000):
    d = os.path.join(OUT, job)
    os.makedirs(d, exist_ok=True)
    P.render_setup(res=res(w, h), samples=int(opt["samples"]))
    t0 = time.time()
    path = P.render(os.path.join(d, name + ".png"), cam)
    timings[f"{job}/{name}"] = round(time.time() - t0, 2)
    print("RENDERED", path, timings[f"{job}/{name}"], "s", flush=True)


parts = P.build_scene({"desk": "walnut", "lighting": "warm", "paper": "ivory", "cover": "walnut", "progress": 0.35})
pr = parts["presets"]

for job in jobs:
    if job == "quick":
        shot("quick", "app_top", "app_top", 800, 500)
        shot("quick", "hero", "hero", 800, 500)
    elif job == "original":                       # the app's default look: walnut room, ivory paper, warm light
        shot(job, "app_top", "app_top"); shot(job, "hero", "hero")
    elif job == "desks":                          # one scene, only the desk material values change
        for did, p in pr["desk"].items():
            P.apply_desk(parts, p); shot(job, did, "hero")
        P.apply_desk(parts, pr["desk"]["walnut"])
    elif job == "papers":
        for pid, p in pr["paper"].items():
            P.apply_paper(parts, p); shot(job, pid, "app_top")
        P.apply_paper(parts, pr["paper"]["ivory"])
    elif job == "lighting":
        for lid, p in pr["lighting"].items():
            P.apply_lighting(parts, p); shot(job, lid, "hero")
        P.apply_lighting(parts, pr["lighting"]["warm"])
    elif job == "covers":
        for cid, p in pr["cover"].items():
            P.apply_cover(parts, p); shot(job, cid, "low")
        P.apply_cover(parts, pr["cover"]["walnut"])
    elif job == "cameras":
        for cam in P.CAMERAS:
            shot(job, cam, cam)
    elif job == "thickness":
        for k, v in pr["thickness"].items():
            if k == "doc":
                continue
            parts = P.set_thickness(parts, v); shot(job, k, "low")
        parts = P.set_thickness(parts, 0.35)
    elif job == "turn":                           # the turn from two angles, then the reader's view
        for t in (0.12, 0.3, 0.5, 0.7, 0.88):
            P.set_turn(parts, t)
            shot(job, f"side_{int(t * 100):02d}", "turn_side", 1200, 750)
            shot(job, f"hero_{int(t * 100):02d}", "hero", 1200, 750)
            shot(job, f"top_{int(t * 100):02d}", "app_top", 1200, 750)
        P.set_turn(parts, 0.0)
    elif job == "turn_frames":                    # every frame of the turn, for the animation strip
        for f in range(0, 25):
            P.set_turn(parts, f / 24)
            shot(job, f"f{f:02d}", "turn_side", 960, 600)
        P.set_turn(parts, 0.0)
    elif job == "environment":
        P.set_turn(parts, 0.42); shot(job, "reading_room", "hero", 1920, 1200); P.set_turn(parts, 0.0)
    elif job == "desk_textures":                  # top-down, book hidden: the pictures the app puts behind its book
        for n in ("board_l", "board_r", "spine", "block_l", "block_r", "turn"):
            parts[n].hide_render = True
        for n in ("HeadbandTop", "HeadbandTail"):
            bpy.data.objects[n].hide_render = True
        cd = bpy.data.cameras.new("desk_ortho")
        cam = bpy.data.objects.new("desk_ortho", cd)
        bpy.context.scene.collection.objects.link(cam)
        cam.location = (0, 0, 1.0)
        cd.type = "ORTHO"
        cd.ortho_scale = 0.62
        P.apply_lighting(parts, pr["lighting"]["studio"])
        sc = bpy.context.scene
        d = os.path.join(P.ROOT, "textures", "desk")
        os.makedirs(d, exist_ok=True)
        for did, p in pr["desk"].items():
            P.apply_desk(parts, p)
            P.render_setup(res=(1024, 1024), samples=int(opt["samples"]))
            sc.camera = cam
            sc.render.image_settings.file_format = "PNG"
            sc.render.filepath = os.path.join(d, did + ".png")
            bpy.ops.render.render(write_still=True)
            print("DESK", did, flush=True)
        for n in ("board_l", "board_r", "spine", "block_l", "block_r", "turn"):
            parts[n].hide_render = False
        for n in ("HeadbandTop", "HeadbandTail"):
            bpy.data.objects[n].hide_render = False
        P.apply_lighting(parts, pr["lighting"]["warm"])
        P.apply_desk(parts, pr["desk"]["walnut"])
    elif job == "save":
        P.set_turn(parts, 0.0)
        for kb in (parts["turn"].data.shape_keys.key_blocks if parts["turn"].data.shape_keys else []):
            kb.mute = False
        P.render_setup(samples=int(opt["samples"]))
        bpy.context.scene.camera = bpy.data.objects["hero"]
        path = os.path.join(P.ROOT, "scenes", "pagae_book_environment.blend")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
        print("SAVED", path, flush=True)

os.makedirs(OUT, exist_ok=True)
json.dump(timings, open(TIMES, "w"), indent=1)
