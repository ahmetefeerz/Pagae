# Objects: the 3D icons of Pagae

All icons that stand for a thing or a place are small 3D objects. They are modelled in `objects.py` (Blender 5.3, Cycles), nothing is downloaded.

    sh tools/objects/render.sh WORK_DIR      # about 5 minutes; then the sheets are made
    python tools/objects/sheet.py STILL FILM # only the sheets

| File | What |
|---|---|
| `objects.py` | the models, the four materials, the camera and the lamps |
| `sheet.py` | cuts body and accent apart, packs the sheets, writes `web/css/objects.css` |
| `web/img/obj/` | `body-d` (dark looks), `body-l` (light looks), `accent` (tinted by the page), `moves-*` (films of 12 pictures) |
| `web/css/feel.css`, `web/js/feel.js` | how they are shown and how buttons answer a finger |

Use one with `L.ob('book')` or `<x-ob class="ob-book" aria-hidden="true">`; the size is `--ob`, the accent is `--ob-tint` or the accent of the look.
Rules: an object always has words next to it; toolbars, close, back and other small controls keep their line drawings; an object never moves while nobody touches it.
