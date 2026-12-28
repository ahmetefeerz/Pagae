# The shelf of the Home screen (4.5)

    blender -b --factory-startup -P tools/home_shelf/book.py -- web/assets/home [PREVIEW.png]

makes `web/assets/home/book.glb` (a bound book: body, a cover on its hinge, one loose leaf with a bend) and `shadow.webp` (baked by Cycles), and keeps
`scenes/book.blend`. The colours of the corners are numbers: red = ambient occlusion, green = paper. The app gives the cloth the colour of each cover.

`web/js/homestage.js` draws it with the three.js bundle that `.pagae` pages already use. The strip under the finger is an ordinary scroller
(`.hs-rail`); the scene only follows it, and draws nothing while it stands still.
