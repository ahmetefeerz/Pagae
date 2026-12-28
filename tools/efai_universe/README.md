# The book, the pages and the films of the Efai scene (4.5)

Everything here can be made again from these scripts. Needs Blender 5.3, node with the project's Playwright, Python 3 with numpy and Pillow. No other assets are used: all of it is modelled or computed here.

| Script | Makes | Used by |
|---|---|---|
| `paper.py` | `web/assets/efai/paper.webp`: old paper, its fibres, stains and torn edge | `web/js/efpages.js` |
| `flutter.py` | `web/assets/efai/flutter.bin`: how a sheet bends in the air (cloth simulation), `scenes/flutter.blend` | `efpages.js` |
| `book.py` | `web/assets/efai/book.bin`, `book.webp`, `book-surface.webp`, `scenes/book.blend`: the bound book with its open and closed shape | `efpages.js` |
| `film.js`, `film.py` | `web/assets/efai/film-*.webm`, `still-*.webp`: the scene, filmed from the app's own renderer, for phones that cannot draw it | `web/js/effilm.js` |
| `opening.sh` (`opening.js`, `opening_small.py`, `opening.py`, `mp4_colour.py`) | `android/app/src/main/res/raw/opening*.mp4`: the opening film of the app | `lightbook/OpeningFilm.kt` |
| `cycles_reference.py` | a path-traced picture of the book to compare the real-time one with | nobody, a check |

`opening.sh WORK_DIR` takes about two and a half minutes on a PC with a graphics card. The films are H.264 with at most level 4.2 and three
reference pictures, so that the decoder of an ordinary phone can play them; `mp4_colour.py` corrects a colour tag that Blender writes wrongly.
