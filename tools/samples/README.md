# Sample documents for the .pagae format

Everything here was made for Pagae: the 3D models are built by the Python scripts in `blender/` (no downloaded meshes, textures, fonts or
sounds), the pictures and films are rendered from them, the texts were written for these files. It is the project's own work and falls under
the licence of the repository. The facts in the documents name their sources on the last page of each document. The company "Solmera" is
invented, and so is every number in that deck. One document per field: `engineering`, `medicine`, `science`, `nature` (school science) and
`sport`; their drawings and curves are computed in the document source. `lesson` was written by Efai in the app and corrected by hand; `docs/lesson.js` lists what was changed. The anatomy model is simplified and is not medical material.

## What is where

| Path | What |
|---|---|
| `blender/*.py`, `blender/*.blend` | the sources of the models; the scripts write the `.blend` files |
| `shapes3d.js` | makes `media/dna.glb` and `media/bridge.glb` from plain geometry, without Blender |
| `media/` | GLB, WebP, GIF, MP4 and WAV files the documents and the test files use |
| `docs/kit.js`, `docs/<name>.js` | the documents, Turkish and English side by side |
| `build.js` | builds `web/samples/<name>.<tr or en>.pagae` and checks every page |
| `page.js` | opens `web/` in Playwright's Chromium, so the files are made by the app's own code; blocks every outside address |
| `shots.js`, `film.js`, `look.py` | pictures of single moments, of a film, contact sheets |
| `measured.json` | sizes and opening times of the last full build |

## Build

    sh tools/samples/media.sh            # only when a model changed: Blender 5.3, Python with Pillow and numpy, a GPU
    node tools/samples/build.js          # all twenty files; add names to build some, --look for pictures in media/look
    node tools/samples/share.js          # both languages share one set of media: <name>.pagae + <name>.tr.json + covers
    node tests/fixtures/pagae/make.js    # the test files

`build.js` ends with an error when text does not fit its box, objects leave the page, texts lie on each other, or text on a plain ground
has a contrast below 4.5 : 1. It cannot judge text on pictures: look at those pages. Use the GPU (the default): on the software renderer
the black hole picture can show a one pixel wide line down its middle when its width is odd.

## Models

| File | Triangles | Size | Clips | Layers |
|---|---|---|---|---|
| `anatomy.glb` | 123,317 | 2.09 MB | Life, Breathing, Heartbeat | Skin, Skeleton, Brain, Lungs, Airways, Heart, Vessels, Diaphragm, Liver, Stomach, Pancreas, Spleen, Kidneys, Intestines |
| `saturn.glb` | 13,240 | 0.42 MB | Orbit | Saturn, Rings, Moon, Probe |
| `dna.glb` | 8,072 | 0.18 MB | none | Strand1, Strand2, Sugars, A, T, G, C, Bonds |
| `bridge.glb` | 3,592 | 0.09 MB | none | Deck, Road, Towers, Cables, Hangers, Anchors, Water |
| `station.glb` | 14,088 | 0.35 MB | Open | Shell, Handle, Panel, Battery, Board |

Plain GLB: no Draco, Meshopt or KTX2; vertex colours in place of textures where possible, `KHR_mesh_quantization` for normals and colours.
A place in the model for an info spot: Blender's (x, y, z) is (x, z, −y) in the file.
