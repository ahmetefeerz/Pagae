# The scene behind Efai (4.2.0)

One scene, two themes, drawn live in WebGL 2 by `web/js/efscene.js`. `web/js/efaisky.js` decides what it wears, where the camera stands
and when nothing may be drawn. The older `blackhole.js` still draws the open-book pages and the sample book.

![Cycles reference and live scene, both themes](img/efai-scene-reference.jpg)

*Left to right: Cycles, live, Cycles, live. Same camera: distance 24 Rs, 8° above the disk, 12° roll.*

## What is physics, what is art

| Physically computed | Art direction |
|---|---|
| Light paths: exact Schwarzschild orbits from `geodesic.bin` | Clouds and threads of the disk |
| Size and shape of the shadow, the arcs, the ring of light | Thickness of the disk (a wedge), its self-shadow |
| Doppler shift and beaming of the disk | Both palettes, bloom, film curve, grain |

It is physically inspired, not a scientific simulation.

## Checked against a path tracer

`tools/efai_scene/cycles_reference.py` builds the site's scene again in an empty Blender file (the `.blend` is not opened) and renders it
with Cycles, whose light bending is a separate integrator. Radius of the shadow on its upper side, at 824 × 1740:

| Theory | Cycles | Live scene |
|---|---|---|
| 123.6 px | 124.5 px | 123.0 px |

The disk in Blender is a thin sheet, so its clouds do not match and are not meant to.

## What was wrong with the older scenes

![EfAi Android, Pagae 4.1, Pagae 4.2 in both themes](img/efai-scene-before-after.jpg)

EfAi for Android, the website and Pagae 4.1 all draw an infinitely thin disk. From the side it is a line, and it can neither shade itself nor
hide what is behind it. Pagae's camera also stood still, because the paths were traced once for one place. The website and the EfAi app were
used as references only and were not changed. Their pictures are not from the same camera angle.

## Levels

| Level | Samples per passage | Pictures of the disk | Scene pixels at most | Points | Frames per second |
|---|---|---|---|---|---|
| Ultra | 16 | 3 | 1.30 M | 760 | 60 |
| High | 11 | 3 | 0.72 M | 520 | 30 |
| Balanced | 7 | 2 | 0.40 M | 280 | 30 |
| Performance | 5 | 2 | 0.20 M | 110 | 24 |

Automatic starts from the memory of the phone (6 GB: High, 3 GB: Balanced, less: Performance), steps down when frames come late, and
remembers it. A level the reader chose is left only below about 26 frames per second, and only for that visit.

## When it does not draw

Another tab or app in front, a book open, a finished talk (about 3 s after the answer), reduced motion (one finished still picture), and at the
Performance level also while an answer is written or the keyboard is open. 20 s out of sight the graphics memory is given back.

## Measured on a PC (RTX 4060), not on a phone

At 519 × 1153 scene pixels: High 0.45–0.54 ms, Ultra about 0.75 ms, Performance about 0.18 ms for a frame. No phone has been measured yet.
