# Efai SPACE: the black hole behind Efai (4.4.0)

A rotating black hole that the reader can fly around, drawn live in WebGL 2. The same scene stands behind the Efai tab, the panel inside a
book and SPACE, the room for exploring. `blackhole.js` still draws the pages of `.pagae` documents ([SHARED_BLACK_HOLE.md](SHARED_BLACK_HOLE.md)).

| File | Role |
|---|---|
| `web/js/efkerr.js` | The numbers: ISCO, photon orbits, light paths, edge of the shadow, shift. Pure functions, used by the scene, the panel and the tests |
| `web/js/efspace.js` | The renderer |
| `web/js/efcam.js` | The camera: orbit, zoom, places, the journey after a question |
| `web/js/efmotion.js`, `MotionSensor.kt` | Looking around by turning the phone |
| `web/js/efaisky.js` | Themes, levels, when to draw and when not |
| `web/js/efspaceui.js` | SPACE: ways of looking, points, facts, model, settings, Efai as a guide |
| `tools/efai_space/` | The disk's texture, the path-traced reference in Blender, the comparison |

## A frame

1. **Rays.** Each ray of light is followed backwards through the Kerr metric (Runge-Kutta-Nyström, 4th order, 13 to 29 steps on average) and
   collects light from the matter it crosses. HDR, smaller than the screen. A second target keeps where the ray ends.
2. **Over time.** Every frame looks from a slightly different place inside the pixel; the older picture is moved along with the camera.
3. **Bloom**, then the film curve (AgX). Stars are drawn here, at full sharpness, through the bent directions. 4. **Dust** near the camera.

## What is what

| From the equations of general relativity | Modelled on simulations | Simplified | Art |
|---|---|---|---|
| Light paths, shadow, photon ring, every image of the disk, ISCO, speed of the matter, Doppler shift, beaming, redshift, bent stars, frame dragging | A thin, uneven, swirling disk, hotter inside | Matter stands still while its light travels; no multiple scattering; limited number of steps | Colours, shapes of the clouds, brightness, thinner gas near the camera, places of the stars, the journey, the sound |

The app shows the same table under "What is real here?". No institution has checked the model.

## Checked against a path tracer

`tools/efai_space/reference.py` builds the scene in an empty Blender file: an OSL shader on Cycles with its own steps, about three times
finer than Ultra, no history and no smaller picture. No existing `.blend` is opened.

![Cycles left, live right, three views](img/efai-space-reference.jpg)

| View (300 × 440, level Ultra) | Mean difference (of 255) | After a blur of 2 points | Correlation | Mean brightness, reference / live |
|---|---|---|---|---|
| Cinematic, 50 M, 10° | 2.99 | 2.25 | 0.983 | 0.085 / 0.083 |
| Monochrome, 26 M, 32° | 5.88 | 4.35 | 0.988 | 0.352 / 0.349 |
| Blue, 13 M, 8° | 5.31 | 4.15 | 0.991 | 0.239 / 0.235 |

The reference found two faults, both corrected: the live texture was too soft, and `sin()` as a source of chance gave each graphics chip another
picture. A test (`49_efai_space.js`) compares the drawn shadow with the edge from the equations for five cases up to a spin of 0.95. It found
that rays circling close to the ring were cut short, which made the shadow up to 8 % too large.

## Why this way of following light

| Method | For | Against | Here |
|---|---|---|---|
| Ray by ray on the GPU | Right from every place, also inside the disk; spin can change live | Costs most | **Used** |
| Table of light paths | Cheap | Kerr needs too many dimensions for a free camera; one table per spin | 4.2 and 4.3 (no spin) |
| Lensing map for one camera | Cheapest | Camera cannot move | Up to 4.1, and still in book pages |
| Bending formula in screen space | Very cheap | Wrong near the ring, no second image of the disk | No |
| Different resolutions | Saves most of the cost | Needs history over time | **Used**: rays small, stars at full size |

## Why this renderer

| | For | Against |
|---|---|---|
| **WebGL 2 in the app's WebView (kept)** | Runs on OpenGL ES 3 or Vulkan underneath, no extra size, same page as the chat, same code in tests | No compute shaders, no timing of the GPU |
| Vulkan or OpenGL ES in Kotlin/C++ | Compute, full control, variable rate shading | A second surface under the WebView, native code for four processor types, two renderers to keep |
| Filament | Good materials | Made for meshes and lamps; this scene has neither, its ray shader would be the same |
| Unity, Unreal, Godot | Tools | Tens of megabytes and a second app loop for one full-screen shader |

The cost lies in the ray shader, and that shader would be the same everywhere. This is a judgement from the way the scene is built: no second
engine was built and timed. WebGPU was not used: nothing here needs compute shaders, and a WebGL 2 version would have to stay beside it.

## Levels

| Level | Angle of a step | Samples per step | Ray picture at most | Sheets of sparks | Frames per second at most |
|---|---|---|---|---|---|
| Ultra | 0.16 | 5 | 1.10 M points | 3 | 120 |
| High | 0.20 | 4 | 0.55 M | 3 | 60 |
| Balanced | 0.23 | 3 | 0.28 M | 2 | 60 |
| Performance | 0.26 | 2 | 0.15 M | 1 | 30 |

Automatic starts from the memory of the phone. When frames come late the ray picture first shrinks in small steps, then the next level is taken,
and it is remembered. A level the reader chose is left only when the picture really stutters, and only for that visit.

**It does not draw** when another tab or app is in front, a book is open, or a talk rests; with reduced motion it shows one finished picture and moves
only under the finger. After 20 s out of sight the graphics memory is given back.

## Turning the phone

Off until the reader switches it on. `TYPE_GAME_ROTATION_VECTOR` (no compass, no permission), smoothed on the sphere, with a dead zone and a soft limit.
It turns the view; it does not claim to know where the phone is in the room. After a pause the attitude of that moment is the new straight ahead. The sensor
runs only while the scene can be seen. Its values are neither stored nor sent.

## Before and after

![4.3 and 4.4, same camera, cinematic and monochrome](img/efai-space-before-after.jpg)

In 4.2 and 4.3 the light paths came from a table for a hole that does not turn. The disk was a wedge filled with 7 to 16 samples of one stretched picture, so it looked like
smeared fog without single grains, and there was no way to fly around it. The left picture of each pair is the app itself, the right one the scene alone.

![The journey after a question](img/efai-space-journey.jpg)

## Measured on a PC (RTX 4060), not on a phone

Level High, 390 × 844 at 1.5 points per pixel, during the journey: 16.6 ms for half of the frames, 17.6 ms or less for 95 %, 18.0 ms or less for 99 %, longest
94 ms (includes taking the pictures). A frame of Ultra at 540 × 1170 takes about 2 ms. No phone has been measured yet.

# 4.5: the book, the pages and the two worlds

What was found before the work: the scene of 4.4 was a correct black hole without a story. Its disk was gas only, the scientific view was the same
picture with labels, and the opening of the app was an older film of another book that passed through the app's busy main thread.

| File | What it does |
|---|---|
| `web/js/efpages.js` | the book and thousands of pages, drawn with instancing into the same picture as the black hole. Orbits come from Kerr's equations; the bending comes from a cloth simulation (`flutter.bin`) |
| `web/js/efsim.js` | the scientific simulation: test particles on geodesics, tilted and turning ellipses, the plunge inside the ISCO. `Lumen.kerrOrbit` holds the mathematics |
| `web/js/eftale.js` | the story and its camera: closed book, open book, first page, orbit |
| `web/js/effilm.js` | films and stills of the same scene for phones that cannot draw it |
| `web/js/bookmatter.js` | paper and binding of the 3D reader |
| `web/js/homestage.js` | the shelf on Home (`tools/home_shelf`) |
| `android/.../lightbook/OpeningFilm.kt` | plays the opening film on a surface and a thread of its own |

`space.sim.m` goes from 0 (cinematic) to 1 (scientific); everything between is the transition. How many pages are drawn depends on the level
(`EfaiPages.STAGE`). What the pages do is physics for their orbits and art for their number, size and light: "What is real here?" in the app says so.

## The opening

The film of 4.4 was a TextureView: each picture had to pass through the main thread, which is busy while the web view starts. Measured on the emulator
at a cold start, three times each, as the time between pictures that reached the screen:

| | film starts after | longest gap in the film |
|---|---|---|
| 4.4.0 | 764, 732, 1511 ms | 434, 468, 533 ms |
| 4.5.0 | 309, 274, 305 ms | 59, 60, 87 ms |

The emulator has no hardware decoder, so it shows the small film of 30 pictures a second. No real phone was measured.

# 4.7: the living surroundings

One engine knows what is going on; everything else only listens. No part of the scene, the camera or the sound follows the talk by itself.

| File | What it does |
|---|---|
| `web/js/efworld.js` | the state engine. Real events of the app come in (`EVENTS`), exactly one state follows (`idle typing intake thinking arrival answer done error`), and from it the goals of all numbers of the surroundings. Numbers glide on critically damped springs, solved exactly, so 30, 60 and 120 pictures a second give the same way. Also: six ways of working, nine kinds of questions, ten small events by seed. No drawing, sound, page or network: it runs in node |
| `web/js/efaisky.js` | hands the numbers to the scene and the camera, watches the pace of the phone |
| `web/js/efsound.js` | the sound, made while it plays (Web Audio, no recordings): ambient, interaction, work, reply; it steps back while somebody speaks |
| `web/js/efvoice.js` | listening and reading aloud inside the app |
| `web/js/efset.js` | all settings of Efai in one place |
| `SceneAudio.kt` | audio focus, silent switch, headphones pulled out |
| `VoiceInput.kt` | the phone's own speech recogniser: words and loudness, never the sound |

**Three rhythms.** At rest the universe breathes; a question makes it draw everything in; the answer lets it find a wider balance. This shows that an
answer is being worked out, not what the model thinks. A request is never held back for a movement.

**Kinds of questions** are found on the phone by signs in the text itself. They change only the movement, are not stored, and say nothing about the reader.

**The sheets of the book** (`efpages.js`, `LEAF_V`): a leaf is a chain of short pieces that begins in the gutter. The law gives the angles, so a leaf
bends but keeps its length; its free edge is ahead while it rises and behind while it falls. Two of three let go and keep the shape they had at that
moment. `tests/lib/efai_sheets.js` reads the real shader's points back and measures it.

**When the phone falls behind** (`HELP`): first the finest dust and the last small pages, then a part of the rays, then the next lower level, then 30
pictures a second, only then a coarser picture, and at last the film. Performance is no longer a blurred picture.

**The start** (`linked()` in `efspace.js`): shader programs are built by the driver beside the app; they are only asked for their result when they are
ready (`KHR_parallel_shader_compile`), without the extension one at a time with room for touches in between.

# 4.8: sizes, the switch for the pages and the first opening

**Sizes.** A page in the orbit is limited to `MOST` (0.032) of the shorter side of the screen by a soft curve and fades where it would pass the camera (`SWARM_V`). A sheet that has left the book has the limit `u_room`. The book keeps its distance from the camera (`keep`), and it is gone before the camera reaches it (`there`). Behind the hole the corners of a page stay near the image of its middle, because light bending would otherwise draw it out into a blade.

**The switch.** `wset.paper` in `efaisky.js` is the only place. `setWorld('paper', v)` sends the event `PAGES_CHANGED` through the world engine, so picture and sound follow together. Off: `Pages.setPaper(false)` lets everything fall into the hole, then nothing of it is drawn; at a start with the pages off `efpages.js` data is not loaded, except for the simulation, whose lines use that layer. Phones with the film get `film-<theme>-bare.webm` and `still-<theme>-bare.webp`.

**The first opening** is `EfaiTale.first(t, wide, home)`: one function of the time that gives camera, place of the leaves, way of the book and of the small pages. Parts: read (two single pages), wake, free, drift, fall, gone, end. The place of the leaves is the integral of their speed, so it can be read at any moment. Its clock waits for the first real picture and never makes a step longer than 0.05 s.

**The look of the example film.** `Space.glass` (0 .. 1) makes the disk thin and clear and puts a crown of light around the shadow. Measured in `Pagae kara delik story.mp4` (768 x 1344, 243 pictures at 24 a second): shadow 0.23 of the width, middle at (0.52, 0.24), book around (0.48, 0.62). The crown is art, not computed light, and it is used in the story only. At `glass` 0 the shaders give the same picture as before.

# 5.0: the Cosmic Collection

Ten scenes after real objects, in the one engine that was already there. No second renderer was added.

| File | What it does |
|---|---|
| `web/js/efmodules.js` | building blocks of the shaders: jets, a companion star with its stream, hot spots, dust lanes, light echoes, a second hole. A block that a scene does not name is not compiled into it |
| `web/js/efcosmos.js` | the ten scenes: blocks, disk, colours, spin, camera, mood. Numbers only |
| `web/js/efatlas.js` | what is known: kind, mass, distance, what is uncertain, sources, date; accent colours |
| `web/js/eftravel.js` | the journey as a curve of numbers (camera, light, dust), without any drawing |
| `web/js/efguide.js`, `web/assets/efai/guide-<lang>.json` | the guide and its texts |
| `web/js/efobserve.js` | the observatory |
| `tools/efai_universe/film.js`, `film.py` | make the short films and stills of the observatory from the engine itself |
| `docs/COSMIC_SOURCES.md` | sources and what is made up |

**Loading.** `EfaiSpace.setScene(profile, held)` compiles the two programs of the next scene while the old one keeps drawing, puts them on when
`held` resolves, and deletes the old ones. So there is one scene in memory, and two only while one is being built. The observatory loads the
film of the scene that is looked at and gives the previous one back.

**Journey.** lean (while the next scene is built) → dive (0.85 s) → dark → rise (1.9 s). The light goes down once and comes back once; it never
gets brighter than normal. `skip()` works in every phase. With reduced motion, or where nobody looks, the scenes simply change.

**Scientific look.** `u_truth` 0..1: calmer light, less bloom, no crown, few motes, the camera at `earth` of the profile. SPACE uses it in its
scientific mode without touching the choice of the reader.

**Guide.** Priority, highest first: a call or another player (audio focus), the microphone, Efai's voice, an open book, a screen reader (it then
never begins by itself), the guide. What began by itself ends when something else speaks; what the reader asked for is paused and can go on.

**Heat and battery.** `efaiSky.care()`: with battery saver or thermal state 3 at most 30 pictures a second, from state 4 on 20. The resolution stays.

**A new scene** needs a profile in `efcosmos.js`, an entry in `efatlas.js`, a sound in `efsound.js` (PLACES), texts in every `guide-*.json`, colours in
`efai.css` (`:root[data-ef=<id>]`) and a film. `tests/suites/54_cosmic.js` fails when one of them is missing.
