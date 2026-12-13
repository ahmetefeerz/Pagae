"""Pagae book environment for Blender 5.3: an open book on a desk, built from code so every part is reproducible.

Everything is in metres. The book is centred on the origin, its spine along the Y axis, the desk top at z = 0.
Presets (desk, light, paper, cover, thickness) come from ../presets/*.json, the same files the app's desk themes
are generated from, and are applied to the live scene by changing node and light values: no rebuild.

Main entry points:
    build_scene(cfg)           -> dict of the scene's parts
    apply_desk(parts, preset)  -> desk material values only
    apply_lighting(parts, p), apply_paper(parts, p), apply_cover(parts, p)
    set_turn(parts, t)         -> page-turn pose 0..1 (also baked as shape keys for the timeline)
    set_thickness(parts, k)    -> rebuilds only the two page blocks (reading progress 0..1)
"""
import json
import math
import os

import bpy
import bmesh  # noqa: F401  (kept for interactive use from the MCP console)
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
PRESETS = os.path.join(ROOT, "presets")
TEX = os.path.join(ROOT, "textures")

PW, PH = 0.148, 0.210          # page width and height (A5)
LEAF = 0.00009                 # one leaf of 80 g/m2 paper
LEAVES = 160                   # a 320-page book
BOARD = 0.0026                 # cover board thickness
OVER = 0.004                   # board overhang past the page block
HINGE = 0.006                  # gap between spine and board
GUT = 0.0008                   # the sheets meet this close to the spine


def load_presets():
    with open(os.path.join(PRESETS, "desk_presets.json"), encoding="utf-8") as f:
        desk = {p["id"]: p for p in json.load(f)["presets"]}
    with open(os.path.join(PRESETS, "look_presets.json"), encoding="utf-8") as f:
        look = json.load(f)
    return {
        "desk": desk,
        "lighting": {p["id"]: p for p in look["lighting"]},
        "paper": {p["id"]: p for p in look["paper"]},
        "cover": {p["id"]: p for p in look["cover"]},
        "thickness": look["thickness"],
    }


# ---------------------------------------------------------------------------------------------------------------------
# helpers
def kelvin_rgb(k):
    """Approximate black-body colour (Tanner Helland's fit), normalised to its brightest channel."""
    t = k / 100.0
    r = 255 if t <= 66 else 329.698727446 * ((t - 60) ** -0.1332047592)
    g = 99.4708025861 * math.log(t) - 161.1195681661 if t <= 66 else 288.1221695283 * ((t - 60) ** -0.0755148492)
    b = 255 if t >= 66 else (0 if t <= 19 else 138.5177312231 * math.log(t - 10) - 305.0447927307)
    c = [max(0.0, min(255.0, v)) / 255.0 for v in (r, g, b)]
    m = max(c)
    return [v / m for v in c]


def new_material(name):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    try:
        m.use_nodes = True       # deprecated (always on) in 5.x, required before
    except Exception:
        pass
    m.node_tree.nodes.clear()
    return m


def node(nt, kind, loc=(0, 0), **props):
    n = nt.nodes.new(kind)
    n.location = loc
    for k, v in props.items():
        setattr(n, k, v)
    return n


def link(nt, a, b):
    nt.links.new(a, b)


def smooth(obj):
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))


def link_obj(obj, coll=None):
    (coll or bpy.context.scene.collection).objects.link(obj)
    return obj


def mesh_object(name, verts, faces, uvs=None, mats=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    if uvs is not None:
        uvl = me.uv_layers.new(name="UVMap")
        for poly in me.polygons:
            for li, vi in zip(poly.loop_indices, poly.vertices):
                uvl.data[li].uv = uvs[vi]
    if mats:
        for m in mats:
            me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    return ob


# ---------------------------------------------------------------------------------------------------------------------
# materials
def desk_material():
    """One master desk material; presets only change the DeskSurface group's input values."""
    m = new_material("PagaeDesk")
    nt = m.node_tree
    out = node(nt, "ShaderNodeOutputMaterial", (900, 0))
    bsdf = node(nt, "ShaderNodeBsdfPrincipled", (600, 0))
    link(nt, bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = node(nt, "ShaderNodeTexCoord", (-1400, 0))
    mp = node(nt, "ShaderNodeMapping", (-1200, 0))
    link(nt, tc.outputs["Object"], mp.inputs["Vector"])
    mp.inputs["Scale"].default_value = (0.12, 1.0, 1.0)      # wood grain runs along X, the desk's long side

    # the values a preset sets, gathered in Value / RGB nodes so they are easy to find and drive
    def val(name, v, loc):
        n = node(nt, "ShaderNodeValue", loc, label=name, name=name)
        n.outputs[0].default_value = v
        return n

    def rgb(name, c, loc):
        n = node(nt, "ShaderNodeRGB", loc, label=name, name=name)
        n.outputs[0].default_value = (*c, 1.0)
        return n

    v_scale = val("scale", 2.2, (-1400, -300))
    v_dist = val("distort", 6.0, (-1400, -400))
    v_pat = val("pattern", 0.0, (-1400, -500))
    v_rough = val("roughness", 0.42, (-1400, -600))
    v_coat = val("coat", 0.3, (-1400, -700))
    v_bump = val("bump", 0.25, (-1400, -800))
    c_dark = rgb("dark", (0.05, 0.03, 0.015), (-1400, 300))
    c_light = rgb("light", (0.2, 0.11, 0.05), (-1400, 500))

    # wood: the grain lines are bands bent by a slow domain warp (no two look alike), cathedral figure from a second,
    # coarser set, and fine stretched pores; the result is kept low in contrast like real sanded and oiled timber
    warp = node(nt, "ShaderNodeTexNoise", (-1150, 350))
    warp.inputs["Scale"].default_value = 2.4
    warp.inputs["Detail"].default_value = 5.0
    warp.inputs["Roughness"].default_value = 0.55
    link(nt, mp.outputs["Vector"], warp.inputs["Vector"])
    wsub = node(nt, "ShaderNodeVectorMath", (-1000, 350), operation="SUBTRACT")
    link(nt, warp.outputs["Color"], wsub.inputs[0]); wsub.inputs[1].default_value = (0.5, 0.5, 0.5)
    wsc = node(nt, "ShaderNodeVectorMath", (-1000, 250), operation="SCALE")
    link(nt, wsub.outputs["Vector"], wsc.inputs[0]); wsc.inputs["Scale"].default_value = 0.22
    wv = node(nt, "ShaderNodeVectorMath", (-1000, 150), operation="ADD")
    link(nt, mp.outputs["Vector"], wv.inputs[0]); link(nt, wsc.outputs["Vector"], wv.inputs[1])
    wave = node(nt, "ShaderNodeTexWave", (-900, 200), wave_type="BANDS", bands_direction="Y", wave_profile="SAW")
    wave.inputs["Detail"].default_value = 8.0
    wave.inputs["Detail Scale"].default_value = 2.2
    wave.inputs["Detail Roughness"].default_value = 0.65
    link(nt, wv.outputs["Vector"], wave.inputs["Vector"])
    link(nt, v_scale.outputs[0], wave.inputs["Scale"])
    link(nt, v_dist.outputs[0], wave.inputs["Distortion"])
    fig = node(nt, "ShaderNodeTexWave", (-900, 450), wave_type="RINGS", rings_direction="Y")
    fig.inputs["Scale"].default_value = 1.3
    fig.inputs["Distortion"].default_value = 3.0
    fig.inputs["Detail"].default_value = 4.0
    link(nt, wv.outputs["Vector"], fig.inputs["Vector"])
    pores = node(nt, "ShaderNodeTexNoise", (-900, -50))
    pores.inputs["Scale"].default_value = 420.0
    pores.inputs["Detail"].default_value = 2.0
    link(nt, wv.outputs["Vector"], pores.inputs["Vector"])
    g1 = node(nt, "ShaderNodeMath", (-700, 250), operation="MULTIPLY_ADD")    # grain * 0.55 + figure * 0.30
    link(nt, wave.outputs["Fac"], g1.inputs[0]); g1.inputs[1].default_value = 0.55
    g1b = node(nt, "ShaderNodeMath", (-700, 400), operation="MULTIPLY")
    link(nt, fig.outputs["Fac"], g1b.inputs[0]); g1b.inputs[1].default_value = 0.30
    link(nt, g1b.outputs[0], g1.inputs[2])
    wood = node(nt, "ShaderNodeMath", (-650, 150), operation="MULTIPLY_ADD")
    link(nt, pores.outputs["Fac"], wood.inputs[0]); wood.inputs[1].default_value = 0.22
    link(nt, g1.outputs[0], wood.inputs[2])
    wood_c = node(nt, "ShaderNodeMapRange", (-450, 150))
    link(nt, wood.outputs[0], wood_c.inputs["Value"])
    wood_c.inputs["From Min"].default_value = 0.15
    wood_c.inputs["From Max"].default_value = 0.95
    wood_c.inputs["To Min"].default_value = 0.0
    wood_c.inputs["To Max"].default_value = 1.0


    # marble: domain-warped noise sharpened into veins
    mnoise = node(nt, "ShaderNodeTexNoise", (-900, -300))
    mnoise.inputs["Detail"].default_value = 12.0
    mnoise.inputs["Roughness"].default_value = 0.62
    link(nt, tc.outputs["Object"], mnoise.inputs["Vector"])
    link(nt, v_scale.outputs[0], mnoise.inputs["Scale"])
    link(nt, v_dist.outputs[0], mnoise.inputs["Distortion"])
    # a vein is where the warped noise crosses 0.5: |n - 0.5| small -> dark line; a second, fainter set and a cloudy
    # variation keep the stone from looking printed. The result is 1 on clean stone and 0 in a vein.
    vd = node(nt, "ShaderNodeMath", (-700, -300), operation="SUBTRACT")
    link(nt, mnoise.outputs["Fac"], vd.inputs[0]); vd.inputs[1].default_value = 0.5
    va = node(nt, "ShaderNodeMath", (-600, -300), operation="ABSOLUTE")
    link(nt, vd.outputs[0], va.inputs[0])
    vein_s = node(nt, "ShaderNodeMapRange", (-450, -300))
    link(nt, va.outputs[0], vein_s.inputs["Value"])
    vein_s.inputs["From Min"].default_value = 0.0
    vein_s.inputs["From Max"].default_value = 0.018
    vein_s.inputs["To Min"].default_value = 0.25
    vein_s.inputs["To Max"].default_value = 1.0
    m2n = node(nt, "ShaderNodeTexNoise", (-900, -450))
    m2n.inputs["Scale"].default_value = 7.0
    m2n.inputs["Detail"].default_value = 10.0
    m2n.inputs["Distortion"].default_value = 1.2
    link(nt, tc.outputs["Object"], m2n.inputs["Vector"])
    vd2 = node(nt, "ShaderNodeMath", (-700, -450), operation="SUBTRACT")
    link(nt, m2n.outputs["Fac"], vd2.inputs[0]); vd2.inputs[1].default_value = 0.5
    va2 = node(nt, "ShaderNodeMath", (-600, -450), operation="ABSOLUTE")
    link(nt, vd2.outputs[0], va2.inputs[0])
    v2 = node(nt, "ShaderNodeMapRange", (-450, -450))
    link(nt, va2.outputs[0], v2.inputs["Value"])
    v2.inputs["From Max"].default_value = 0.012
    v2.inputs["To Min"].default_value = 0.72
    v2.inputs["To Max"].default_value = 1.0
    cloud = node(nt, "ShaderNodeMapRange", (-450, -550))
    link(nt, m2n.outputs["Fac"], cloud.inputs["Value"])
    cloud.inputs["To Min"].default_value = 0.90
    cloud.inputs["To Max"].default_value = 1.0
    vm1 = node(nt, "ShaderNodeMath", (-300, -350), operation="MULTIPLY")
    link(nt, vein_s.outputs["Result"], vm1.inputs[0]); link(nt, v2.outputs["Result"], vm1.inputs[1])
    vmar = node(nt, "ShaderNodeMath", (-200, -350), operation="MULTIPLY")
    link(nt, vm1.outputs[0], vmar.inputs[0]); link(nt, cloud.outputs["Result"], vmar.inputs[1])

    # matte: fine even noise
    fine = node(nt, "ShaderNodeTexNoise", (-900, -600))
    fine.inputs["Detail"].default_value = 4.0
    link(nt, tc.outputs["Object"], fine.inputs["Vector"])
    link(nt, v_scale.outputs[0], fine.inputs["Scale"])

    # choose the pattern: 0 wood, 1 marble, 2 matte
    is_m = node(nt, "ShaderNodeMath", (-450, -500), operation="COMPARE")
    link(nt, v_pat.outputs[0], is_m.inputs[0]); is_m.inputs[1].default_value = 1.0; is_m.inputs[2].default_value = 0.5
    is_f = node(nt, "ShaderNodeMath", (-450, -650), operation="COMPARE")
    link(nt, v_pat.outputs[0], is_f.inputs[0]); is_f.inputs[1].default_value = 2.0; is_f.inputs[2].default_value = 0.5
    mix1 = node(nt, "ShaderNodeMix", (-250, 0), data_type="FLOAT")
    link(nt, is_m.outputs[0], mix1.inputs["Factor"])
    link(nt, wood_c.outputs["Result"], mix1.inputs["A"])
    link(nt, vmar.outputs[0], mix1.inputs["B"])
    mix2 = node(nt, "ShaderNodeMix", (-50, 0), data_type="FLOAT")
    link(nt, is_f.outputs[0], mix2.inputs["Factor"])
    link(nt, mix1.outputs["Result"], mix2.inputs["A"])
    link(nt, fine.outputs["Fac"], mix2.inputs["B"])
    pat = node(nt, "ShaderNodeMath", (150, 150), operation="MULTIPLY")      # 0 dark .. 1 light for every pattern
    link(nt, mix2.outputs["Result"], pat.inputs[0]); pat.inputs[1].default_value = 1.0

    col = node(nt, "ShaderNodeMix", (350, 250), data_type="RGBA")
    link(nt, pat.outputs[0], col.inputs["Factor"])
    link(nt, c_dark.outputs[0], col.inputs["A"])
    link(nt, c_light.outputs[0], col.inputs["B"])
    link(nt, col.outputs["Result"], bsdf.inputs["Base Color"])

    # roughness varies a little with the grain (worn lighter wood is less glossy)
    rv = node(nt, "ShaderNodeMath", (350, -100), operation="MULTIPLY_ADD")
    link(nt, pat.outputs[0], rv.inputs[0]); rv.inputs[1].default_value = 0.12; link(nt, v_rough.outputs[0], rv.inputs[2])
    link(nt, rv.outputs[0], bsdf.inputs["Roughness"])
    link(nt, v_coat.outputs[0], bsdf.inputs["Coat Weight"])
    bsdf.inputs["Coat Roughness"].default_value = 0.08
    bump = node(nt, "ShaderNodeBump", (350, -350))
    bump.inputs["Distance"].default_value = 0.0004
    link(nt, v_bump.outputs[0], bump.inputs["Strength"])
    link(nt, pat.outputs[0], bump.inputs["Height"])
    link(nt, bump.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def apply_desk(parts, p):
    nt = parts["desk_mat"].node_tree
    for k in ("scale", "distort", "pattern", "roughness", "coat", "bump"):
        nt.nodes[k].outputs[0].default_value = float(p[k])
    nt.nodes["dark"].outputs[0].default_value = (*p["dark"], 1.0)
    nt.nodes["light"].outputs[0].default_value = (*p["light"], 1.0)
    parts["desk_id"] = p["id"]


def paper_material(name, img_front, img_back=None):
    """Paper: the printed page over a slightly translucent, fibrous sheet. Two images: front/back by face side."""
    m = new_material(name)
    nt = m.node_tree
    out = node(nt, "ShaderNodeOutputMaterial", (900, 0))
    bsdf = node(nt, "ShaderNodeBsdfPrincipled", (300, 100))
    bsdf.inputs["Roughness"].default_value = 0.82
    bsdf.inputs["Specular IOR Level"].default_value = 0.35
    bsdf.inputs["Sheen Weight"].default_value = 0.15
    tr = node(nt, "ShaderNodeBsdfTranslucent", (300, -250))
    mix = node(nt, "ShaderNodeMixShader", (650, 0))
    mix.inputs["Fac"].default_value = 0.10
    link(nt, bsdf.outputs["BSDF"], mix.inputs[1]); link(nt, tr.outputs["BSDF"], mix.inputs[2])
    link(nt, mix.outputs["Shader"], out.inputs["Surface"])

    uv = node(nt, "ShaderNodeUVMap", (-900, 0))
    t1 = node(nt, "ShaderNodeTexImage", (-650, 150), image=img_front, interpolation="Cubic")
    link(nt, uv.outputs["UV"], t1.inputs["Vector"])
    colour = t1.outputs["Color"]
    if img_back is not None:
        flip = node(nt, "ShaderNodeMapping", (-650, -150))
        link(nt, uv.outputs["UV"], flip.inputs["Vector"])
        flip.inputs["Location"].default_value = (1.0, 0.0, 0.0)
        flip.inputs["Scale"].default_value = (-1.0, 1.0, 1.0)            # the back of a sheet is mirrored left-right
        t2 = node(nt, "ShaderNodeTexImage", (-450, -150), image=img_back, interpolation="Cubic")
        link(nt, flip.outputs["Vector"], t2.inputs["Vector"])
        geo = node(nt, "ShaderNodeNewGeometry", (-450, 350))
        side = node(nt, "ShaderNodeMix", (-200, 150), data_type="RGBA")
        link(nt, geo.outputs["Backfacing"], side.inputs["Factor"])
        link(nt, t1.outputs["Color"], side.inputs["A"]); link(nt, t2.outputs["Color"], side.inputs["B"])
        colour = side.outputs["Result"]
    tint = node(nt, "ShaderNodeRGB", (-200, 400), name="paper_tint", label="paper_tint")
    tint.outputs[0].default_value = (1, 1, 1, 1)
    # fibres: a faint mottling and a micro bump
    fib = node(nt, "ShaderNodeTexNoise", (-450, 550))
    fib.inputs["Scale"].default_value = 900.0
    fib.inputs["Detail"].default_value = 6.0
    mott = node(nt, "ShaderNodeMapRange", (-200, 600))
    link(nt, fib.outputs["Fac"], mott.inputs["Value"])
    mott.inputs["To Min"].default_value = 0.965
    mott.inputs["To Max"].default_value = 1.0
    m1 = node(nt, "ShaderNodeMix", (50, 300), data_type="RGBA", blend_type="MULTIPLY")
    m1.inputs["Factor"].default_value = 1.0
    link(nt, colour, m1.inputs["A"]); link(nt, tint.outputs[0], m1.inputs["B"])
    m2 = node(nt, "ShaderNodeMix", (150, 450), data_type="RGBA", blend_type="MULTIPLY")
    m2.inputs["Factor"].default_value = 1.0
    link(nt, m1.outputs["Result"], m2.inputs["A"]); link(nt, mott.outputs["Result"], m2.inputs["B"])
    link(nt, m2.outputs["Result"], bsdf.inputs["Base Color"])
    link(nt, m1.outputs["Result"], tr.inputs["Color"])
    bump = node(nt, "ShaderNodeBump", (100, -400))
    bump.inputs["Strength"].default_value = 0.08
    bump.inputs["Distance"].default_value = 0.0002
    link(nt, fib.outputs["Fac"], bump.inputs["Height"])
    link(nt, bump.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def edge_material():
    """The stacked page edges: thin light and dark lines, one per leaf, slightly irregular."""
    m = new_material("PageEdges")
    nt = m.node_tree
    out = node(nt, "ShaderNodeOutputMaterial", (700, 0))
    bsdf = node(nt, "ShaderNodeBsdfPrincipled", (400, 0))
    bsdf.inputs["Roughness"].default_value = 0.9
    link(nt, bsdf.outputs["BSDF"], out.inputs["Surface"])
    tc = node(nt, "ShaderNodeTexCoord", (-700, 0))
    wave = node(nt, "ShaderNodeTexWave", (-450, 0), wave_type="BANDS", bands_direction="Z")
    wave.inputs["Scale"].default_value = 1.0 / (LEAF * 2.0) / 6.0
    wave.inputs["Distortion"].default_value = 1.5
    wave.inputs["Detail"].default_value = 2.0
    link(nt, tc.outputs["Object"], wave.inputs["Vector"])
    ramp = node(nt, "ShaderNodeMapRange", (-200, 0))
    link(nt, wave.outputs["Fac"], ramp.inputs["Value"])
    ramp.inputs["To Min"].default_value = 0.70
    ramp.inputs["To Max"].default_value = 0.95
    tint = node(nt, "ShaderNodeRGB", (-200, 250), name="paper_tint", label="paper_tint")
    tint.outputs[0].default_value = (0.97, 0.95, 0.90, 1)
    mul = node(nt, "ShaderNodeMix", (100, 100), data_type="RGBA", blend_type="MULTIPLY")
    mul.inputs["Factor"].default_value = 1.0
    link(nt, tint.outputs[0], mul.inputs["A"])
    link(nt, ramp.outputs["Result"], mul.inputs["B"])
    link(nt, mul.outputs["Result"], bsdf.inputs["Base Color"])
    bump = node(nt, "ShaderNodeBump", (100, -250))
    bump.inputs["Strength"].default_value = 0.4
    bump.inputs["Distance"].default_value = 0.0001
    link(nt, wave.outputs["Fac"], bump.inputs["Height"])
    link(nt, bump.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def cover_material():
    m = new_material("PagaeCover")
    nt = m.node_tree
    out = node(nt, "ShaderNodeOutputMaterial", (700, 0))
    bsdf = node(nt, "ShaderNodeBsdfPrincipled", (400, 0), name="bsdf")
    link(nt, bsdf.outputs["BSDF"], out.inputs["Surface"])
    c = node(nt, "ShaderNodeRGB", (-300, 200), name="cover_color", label="cover_color")
    c.outputs[0].default_value = (0.23, 0.15, 0.098, 1)
    tc = node(nt, "ShaderNodeTexCoord", (-700, -200))
    weave = node(nt, "ShaderNodeTexNoise", (-450, -200))
    weave.inputs["Scale"].default_value = 2200.0
    weave.inputs["Detail"].default_value = 3.0
    link(nt, tc.outputs["Object"], weave.inputs["Vector"])
    var = node(nt, "ShaderNodeMix", (100, 200), data_type="RGBA", blend_type="MULTIPLY")
    var.inputs["Factor"].default_value = 0.25
    link(nt, c.outputs[0], var.inputs["A"]); link(nt, weave.outputs["Color"], var.inputs["B"])
    link(nt, var.outputs["Result"], bsdf.inputs["Base Color"])
    bump = node(nt, "ShaderNodeBump", (100, -250))
    bump.inputs["Strength"].default_value = 0.3
    bump.inputs["Distance"].default_value = 0.0002
    link(nt, weave.outputs["Fac"], bump.inputs["Height"])
    link(nt, bump.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def apply_cover(parts, p):
    nt = parts["cover_mat"].node_tree
    nt.nodes["cover_color"].outputs[0].default_value = (*p["color"], 1)
    nt.nodes["bsdf"].inputs["Roughness"].default_value = p["roughness"]
    nt.nodes["bsdf"].inputs["Sheen Weight"].default_value = p["sheen"]
    parts["cover_id"] = p["id"]


def apply_paper(parts, p):
    for m in parts["paper_mats"]:
        n = m.node_tree.nodes.get("paper_tint")
        if n:
            n.outputs[0].default_value = (*p["tint"], 1)
    edge = parts["edge_mat"].node_tree.nodes["paper_tint"]
    edge.outputs[0].default_value = (p["tint"][0] * 0.97, p["tint"][1] * 0.95, p["tint"][2] * 0.90, 1)
    parts["paper_id"] = p["id"]


# ---------------------------------------------------------------------------------------------------------------------
# geometry
def top_profile(u, T):
    """Height of the top sheet above the board at u (0 gutter .. 1 fore-edge) for a page block of thickness T."""
    dip = 1.0 - math.exp(-u / 0.045)                       # all sheets run down into the gutter
    arch = (0.0035 + 0.22 * T) * math.sin(math.pi * min(u, 1.0)) ** 0.75 * (1.0 - 0.35 * u)
    return T * dip + arch * dip


def u_steps(n):
    return [(i / n) ** 1.7 for i in range(n + 1)]          # dense near the gutter, where the curve is


def page_block(name, side, T, mats, nx=56, ny=22):
    """A solid page block. side +1 right, -1 left. Faces: top (material 0, the page), sides (material 1, edges)."""
    us = u_steps(nx)
    ys = [-PH / 2 + PH * j / ny for j in range(ny + 1)]
    verts, uvs, faces, fmat = [], [], [], []
    z0 = BOARD
    # top grid
    for j, y in enumerate(ys):
        for i, u in enumerate(us):
            droop = -0.0006 * ((2 * y / PH) ** 2) * u                     # head and tail sag a hair
            verts.append((side * (GUT + u * (PW - GUT)), y, z0 + top_profile(u, T) + droop))
            uvs.append(((u if side > 0 else 1.0 - u), j / ny))
    top = lambda i, j: j * (nx + 1) + i
    for j in range(ny):
        for i in range(nx):
            a, b, c, d = top(i, j), top(i + 1, j), top(i + 1, j + 1), top(i, j + 1)
            faces.append((a, b, c, d) if side > 0 else (a, d, c, b)); fmat.append(0)
    # bottom copies on the board for the sides
    base = len(verts)
    for j, y in enumerate(ys):
        for i, u in enumerate(us):
            verts.append((verts[top(i, j)][0], y, z0)); uvs.append((0.0, 0.0))
    bot = lambda i, j: base + j * (nx + 1) + i
    # fore-edge (i = nx)
    for j in range(ny):
        q = (top(nx, j), bot(nx, j), bot(nx, j + 1), top(nx, j + 1))
        faces.append(q if side > 0 else q[::-1]); fmat.append(1)
    # head (j = ny) and tail (j = 0)
    for i in range(nx):
        q = (top(i, ny), top(i + 1, ny), bot(i + 1, ny), bot(i, ny))
        faces.append(q if side > 0 else q[::-1]); fmat.append(1)
        q = (top(i, 0), bot(i, 0), bot(i + 1, 0), top(i + 1, 0))
        faces.append(q if side > 0 else q[::-1]); fmat.append(1)
    ob = mesh_object(name, verts, faces, uvs, mats)
    ob.data.polygons.foreach_set("material_index", fmat)
    smooth(ob)
    return ob


def board(name, side, mat):
    w, h = PW + OVER - HINGE * 0.5, PH + 2 * OVER
    x0 = side * HINGE * 0.5
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    ob = bpy.context.object
    ob.name = name
    ob.scale = (w, h, BOARD)
    ob.location = (x0 + side * w / 2, 0.0, BOARD / 2)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bev = ob.modifiers.new("bevel", "BEVEL")
    bev.width = 0.0009
    bev.segments = 3
    ob.data.materials.append(mat)
    smooth(ob)
    return ob


def spine(mat, r=0.008):
    """The rounded spine under the gutter and two headbands."""
    n, verts, faces = 24, [], []
    for j, y in enumerate((-PH / 2 - OVER, PH / 2 + OVER)):
        for i in range(n + 1):
            a = math.pi + math.pi * i / n
            verts.append((r * math.cos(a), y, r * 0.6 * math.sin(a) + BOARD * 0.5))
    for i in range(n):
        faces.append((i, i + 1, n + 1 + i + 1, n + 1 + i))
    ob = mesh_object("Spine", verts, faces, mats=[mat])
    sol = ob.modifiers.new("solid", "SOLIDIFY")
    sol.thickness = BOARD
    smooth(ob)
    return ob


def headband(name, y, mat):
    bpy.ops.mesh.primitive_cylinder_add(radius=0.0016, depth=0.012, location=(0.0, y, BOARD + 0.0016), rotation=(0, math.pi / 2, 0))
    ob = bpy.context.object
    ob.name = name
    ob.data.materials.append(mat)
    smooth(ob)
    return ob


def turn_profile(t, v, rest_r, rest_l, n):
    """Arc-length positions (x, z) of the turning sheet at time t (0 lying right .. 1 lying left), row v (0 tail .. 1 head).

    The sheet is anchored in the gutter. Its tangent angle grows from the spine outward but the free edge lags behind
    (air and stiffness), which bends it; the lag peaks mid-turn and is a little stronger at the tail corner, the corner
    the reader lifts, so the curl runs diagonally. Near t = 0 and t = 1 the shape blends into the block it rests on."""
    e = t * t * (3 - 2 * t)
    theta = math.pi * e * (1.0 + 0.05 * (0.5 - v) * math.sin(math.pi * t))
    lag = 0.62 * math.sin(math.pi * t) * (1.0 + 0.30 * (0.5 - v))
    L = PW - GUT
    pts, x, z = [], HINGE * 0.5, BOARD
    ds = L / n
    for i in range(n + 1):
        s = i / n
        pts.append([x, z])
        phi = theta * (1.0 - lag * s ** 1.35)
        x += math.cos(phi) * ds
        z += math.sin(phi) * ds
    w0, w1 = (1 - e) ** 3, e ** 3
    for i in range(n + 1):                                   # settle onto the blocks at the ends of the turn
        pts[i][0] = pts[i][0] * (1 - w0 - w1) + rest_r[i][0] * w0 + rest_l[i][0] * w1 if (w0 + w1) > 1e-6 else pts[i][0]
        pts[i][1] = pts[i][1] * (1 - w0 - w1) + rest_r[i][1] * w0 + rest_l[i][1] * w1 if (w0 + w1) > 1e-6 else pts[i][1]
        pts[i][1] += 0.00025 * math.sin(math.pi * t)          # never inside the block it leaves
    return pts


def turning_page(mat, T_r, T_l, ns=64, nv=18):
    us = [i / ns for i in range(ns + 1)]
    rest_r = [[GUT + u * (PW - GUT), BOARD + top_profile(u, T_r) + 0.00012] for u in us]
    rest_l = [[-(GUT + u * (PW - GUT)), BOARD + top_profile(u, T_l) + 0.00012] for u in us]
    ys = [-PH / 2 + PH * j / nv for j in range(nv + 1)]

    def shape(t):
        out = []
        for j, y in enumerate(ys):
            pr = turn_profile(t, j / nv, rest_r, rest_l, ns)
            for i in range(ns + 1):
                out.append((pr[i][0], y, pr[i][1]))
        return out

    verts = shape(0.0)
    uvs = [(i / ns, j / nv) for j in range(nv + 1) for i in range(ns + 1)]
    faces = []
    for j in range(nv):
        for i in range(ns):
            a = j * (ns + 1) + i
            faces.append((a, a + 1, a + ns + 2, a + ns + 1))
    ob = mesh_object("TurningPage", verts, faces, uvs, [mat])
    smooth(ob)
    return ob, shape


def bake_turn(ob, shape, frames=72, keys=36, start=1):
    """Shape keys for the turn, one per step, keyed so the timeline plays the turn from frame start to start + frames."""
    ob.shape_key_clear()
    ob.shape_key_add(name="Basis", from_mix=False)
    step = frames / keys
    kbs = []
    for k in range(1, keys + 1):
        kb = ob.shape_key_add(name=f"turn_{k:02d}", from_mix=False)
        co = shape(k / keys)
        kb.data.foreach_set("co", [c for p in co for c in p])
        kbs.append(kb)
    for k, kb in enumerate(kbs, start=1):
        for f, v in ((start + (k - 1) * step, 0.0), (start + k * step, 1.0), (start + (k + 1) * step, 0.0)):
            kb.value = v
            kb.keyframe_insert("value", frame=int(round(f)))
        kb.value = 0.0
    sk = ob.data.shape_keys
    if sk.animation_data and sk.animation_data.action:
        try:
            for fc in sk.animation_data.action.fcurves:
                for kp in fc.keyframe_points:
                    kp.interpolation = "LINEAR"
        except Exception:
            pass                                             # layered actions (5.x): the keys stay as they are
    return kbs


def set_turn(parts, t):
    """Static pose for stills: writes the shape straight into the mesh (shape keys muted)."""
    ob, shape = parts["turn"], parts["turn_shape"]
    if ob.data.shape_keys:
        for kb in ob.data.shape_keys.key_blocks:
            kb.mute = True
    co = shape(max(0.0, min(1.0, t)))
    basis = ob.data.shape_keys.key_blocks[0] if ob.data.shape_keys else None
    target = basis.data if basis else ob.data.vertices
    target.foreach_set("co", [c for p in co for c in p])
    if basis:
        ob.data.vertices.foreach_set("co", [c for p in co for c in p])
    ob.data.update()
    ob.hide_render = t <= 0.0
    parts["turn_t"] = t


# ---------------------------------------------------------------------------------------------------------------------
# lights, world, cameras
def apply_lighting(parts, p):
    key, fill = parts["key"], parts["fill"]
    key.data.color = kelvin_rgb(p["key_kelvin"])
    key.data.energy = p["key_power"]
    fill.data.color = kelvin_rgb(p["fill_kelvin"])
    fill.data.energy = p["fill_power"]
    bg = bpy.context.scene.world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (*p["world_color"], 1)
    bg.inputs["Strength"].default_value = p["world"]
    parts["light_id"] = p["id"]


def make_world():
    w = bpy.data.worlds.get("PagaeRoom") or bpy.data.worlds.new("PagaeRoom")
    try:
        w.use_nodes = True
    except Exception:
        pass
    bpy.context.scene.world = w
    return w


def area(name, size, loc, target, shape="RECTANGLE", size_y=None):
    ld = bpy.data.lights.new(name, "AREA")
    ld.shape = shape
    ld.size = size
    ld.size_y = size_y or size
    ob = link_obj(bpy.data.objects.new(name, ld))
    ob.location = loc
    aim(ob, target)
    return ob


def aim(ob, target):
    d = Vector(target) - ob.location
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


CAMERAS = {
    # name: (location, target, lens mm, f-stop or None)
    "app_top": ((0.0, -0.055, 0.78), (0.0, 0.0, 0.0), 42, None),       # the reader's view: from above, a slight pitch
    "hero": ((0.30, -0.44, 0.30), (0.01, 0.01, 0.012), 55, 2.8),
    "low": ((0.46, -0.10, 0.055), (0.04, 0.02, 0.012), 50, 4.0),
    "edge": ((0.25, -0.20, 0.055), (0.145, -0.04, 0.008), 85, 2.0),
    "turn_side": ((0.02, -0.52, 0.16), (0.0, 0.0, 0.05), 50, 5.6),
}


def camera(name):
    loc, tgt, lens, fstop = CAMERAS[name]
    cd = bpy.data.cameras.get(name) or bpy.data.cameras.new(name)
    ob = bpy.data.objects.get(name) or link_obj(bpy.data.objects.new(name, cd))
    ob.location = loc
    aim(ob, tgt)
    cd.lens = lens
    cd.clip_start = 0.01
    cd.dof.use_dof = fstop is not None
    if fstop:
        cd.dof.aperture_fstop = fstop
        cd.dof.focus_distance = (Vector(loc) - Vector(tgt)).length
    return ob


# ---------------------------------------------------------------------------------------------------------------------
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def build_scene(cfg=None):
    cfg = cfg or {}
    pr = load_presets()
    clear()
    sc = bpy.context.scene
    sc.unit_settings.system = "METRIC"
    make_world()

    pages = os.path.join(TEX, "pages")
    img = lambda n: bpy.data.images.load(os.path.join(pages, f"page_{n:02d}.png"), check_existing=True)

    progress = cfg.get("progress", 0.35)
    T_l = max(LEAF * 4, LEAVES * LEAF * progress)
    T_r = max(LEAF * 4, LEAVES * LEAF * (1 - progress))

    parts = {"presets": pr, "progress": progress}
    parts["desk_mat"] = desk_material()
    parts["cover_mat"] = cover_material()
    parts["edge_mat"] = edge_material()
    m_left = paper_material("PaperLeft", img(2))
    m_right = paper_material("PaperRight", img(5))
    m_turn = paper_material("PaperTurn", img(3), img(4))
    parts["paper_mats"] = [m_left, m_right, m_turn]

    # desk: a slab with a softened edge, its top at z = 0
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, -0.015))
    desk = bpy.context.object
    desk.name = "Desk"
    desk.scale = (1.6, 1.0, 0.03)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bv = desk.modifiers.new("bevel", "BEVEL"); bv.width = 0.004; bv.segments = 4
    desk.data.materials.append(parts["desk_mat"])
    parts["desk"] = desk

    parts["board_l"] = board("BoardLeft", -1, parts["cover_mat"])
    parts["board_r"] = board("BoardRight", 1, parts["cover_mat"])
    parts["spine"] = link_obj(spine(parts["cover_mat"], max(0.006, (T_l + T_r) * 0.45)))
    band = new_material("Headband")
    bsdf = node(band.node_tree, "ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.42, 0.06, 0.05, 1)
    bsdf.inputs["Roughness"].default_value = 0.6
    o = node(band.node_tree, "ShaderNodeOutputMaterial", (300, 0))
    link(band.node_tree, bsdf.outputs["BSDF"], o.inputs["Surface"])
    headband("HeadbandTop", PH / 2 - 0.004, band)
    headband("HeadbandTail", -PH / 2 + 0.004, band)

    parts["block_l"] = link_obj(page_block("PagesLeft", -1, T_l, [m_left, parts["edge_mat"]]))
    parts["block_r"] = link_obj(page_block("PagesRight", 1, T_r, [m_right, parts["edge_mat"]]))
    tob, shape = turning_page(m_turn, T_r, T_l)
    parts["turn"] = link_obj(tob)
    parts["turn_shape"] = shape
    bake_turn(tob, shape)
    sc.frame_start, sc.frame_end = 1, 73

    parts["key"] = area("KeyLight", 0.55, (-0.78, 0.52, 0.62), (0.02, 0.0, 0.0), size_y=0.35)
    parts["fill"] = area("FillLight", 1.4, (0.55, -0.6, 0.9), (0.0, 0.0, 0.0))

    for name in CAMERAS:
        camera(name)
    sc.camera = bpy.data.objects["app_top"]

    apply_desk(parts, pr["desk"][cfg.get("desk", "walnut")])
    apply_lighting(parts, pr["lighting"][cfg.get("lighting", "warm")])
    apply_paper(parts, pr["paper"][cfg.get("paper", "ivory")])
    apply_cover(parts, pr["cover"][cfg.get("cover", "walnut")])
    set_turn(parts, cfg.get("turn", 0.0))
    return parts


def set_thickness(parts, progress):
    """Reading progress: rebuilds the two page blocks only (their materials and everything else stay)."""
    pr = parts["presets"]
    keep = {k: parts[k] for k in ("desk_id", "light_id", "paper_id", "cover_id")}
    cfg = dict(progress=progress, desk=keep["desk_id"], lighting=keep["light_id"], paper=keep["paper_id"], cover=keep["cover_id"], turn=parts.get("turn_t", 0.0))
    new = build_scene(cfg)
    new["presets"] = pr
    return new


def render_setup(engine="CYCLES", res=(1600, 1000), samples=96, gpu=True):
    sc = bpy.context.scene
    sc.render.engine = engine
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    try:
        sc.view_settings.view_transform = "AgX"
        sc.view_settings.look = "AgX - Medium High Contrast"
        sc.view_settings.exposure = -1.2
    except Exception:
        pass
    if engine == "CYCLES":
        sc.cycles.samples = samples
        sc.cycles.use_denoising = True
        sc.cycles.max_bounces = 8
        if gpu:
            prefs = bpy.context.preferences.addons["cycles"].preferences
            for t in ("OPTIX", "CUDA"):
                try:
                    prefs.compute_device_type = t
                    prefs.get_devices()
                    ok = False
                    for d in prefs.devices:
                        d.use = d.type == t
                        ok = ok or d.use
                    if ok:
                        sc.cycles.device = "GPU"
                        break
                except Exception:
                    continue


def render(path, cam=None):
    sc = bpy.context.scene
    if cam:
        sc.camera = bpy.data.objects[cam]
    sc.render.image_settings.file_format = "PNG"
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path
