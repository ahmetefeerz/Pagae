# The shared Efai black hole

> **Since 4.2.0** the Efai tab and the reader's Efai panel no longer use this drawing. They have their own scene; since 4.4.0 it is a
> rotating black hole with three themes one can fly around: see [EFAI_SCENE.md](EFAI_SCENE.md). This page still describes the black hole inside `.pagae` documents, the sample book and
> the site.

One Blender source, three products. Nobody draws a new black hole: every platform reads maps made from the same scene.

![Site chat, site showcase, EfAi Android, Pagae Efai tab, Pagae book page](img/kara-delik-karsilastirma.png)

## Source

| File | Role |
|---|---|
| `efeerzurum-site/blender/gargantua.blend` (sha256 `dd664a1e…12596a0f21`) + `build_gargantua.py` | **Main source.** Plasma, sky and matter maps are baked from it. |
| `Pagae_Blender_Lab` | Source of the geodesic (light path) table of the EfAi Android app. |
| `tools/efai/export.py` | Turns the main source's maps into Pagae's `web/assets/efai/`. |

The `.blend` file was not changed. Pagae only reads its output.

## Same shape, two palettes

The shape (Schwarzschild light paths, disc, photon ring, tilt) is the same everywhere. The colours were already split and are kept:
the site chat and Pagae are **blue**, the site's `/efai/` showcase and the EfAi app are **amber**. Changing either would change the look of a
product that was not to be touched. The EfAi app's camera is also closer than the others'.

## Levels in Pagae

| Level | Where | What changes |
|---|---|---|
| premium | Efai tab, 6 GB of memory or more | 2048 plasma map, 700 falling points, slow camera breath, 30 fps |
| middle | Efai tab on a modest phone | 1024 map, 300 points, 30 fps |
| light | a book page is open; Efai tab under 3 GB | 512 map, no points, no breath, 20–24 fps |
| still | reduced motion | one frame |

When frames come too late, the Efai tab first lowers its resolution, then drops to light, then keeps a still background.

The light path of each pixel is traced once into a map; a frame only looks up textures. Drawing stops when it is not visible.

## Measured (this PC, RTX 4060; not a phone)

| | bake | per frame |
|---|---|---|
| premium 1920×1080 | 10.4 ms | 0.19 ms |
| premium 1090×620 | 4.6 ms | 0.09 ms |
| light | 3 ms | 0.03 ms |

## Formats compared

| Format | Files | Memory when decoded | Verdict |
|---|---|---|---|
| **Baked maps + shader** | 169 KB + 27 KB script | the maps only | **used**: sharp at any size, loops without a seam |
| Frame sequence, light 760×428, 8 s at 24 fps | 5.6 MB WebP | 250 MB | too heavy |
| Frame sequence, premium 1080×2100, 8 s at 30 fps | 21 MB WebP | 2,177 MB | impossible on a phone |
| GLB / mesh with LOD | not made | – | rejected: light bending depends on the view, a mesh cannot hold it (see EfAi's `docs/BLACK_HOLE_MODEL.md`) |

Video was not encoded: there is no video encoder on this machine. It would share the fixed size and the seam of the frame sequence.
