# The page hold and curl engine (3.1)

The 3.0 engine (a leaf recorded in Blender) stays for free turns. While a finger holds the page, a small cloth is solved live:
`web/js/leafsim.js`, and its twin `book/LeafSheet.kt` in the native book.

| Stage | How |
|---|---|
| 1 Touch anchor | The finger is cast onto the paper; the exact (u, v) point is kept, not the nearest corner. |
| 2 Grab constraint | That point is an exact constraint of the solver, so it cannot slip. It closes over 0.2 s (`TAKE`) so the paper does not jump. |
| 3 Mesh | A 10×10 solver grid drives the finer drawn mesh. The mesh is **not** adaptive: a solver step costs under a millisecond, so weak phones lower the drawing resolution instead. |
| 4 Localized crease | The paper gets a natural curvature where the finger presses; the fold starts there and spreads. |
| 5 Bending | Thin-plate bending with the stiffness of 80 g/m² paper; edges keep their length while the sheet turns freely. |
| 6 Light | Normals come from the solved surface; the gutter and the underside darken. |
| 7 Contact shadow | The distance to the page below softens the shadow. |
| 8 Release | The speed at release and the position decide between turning and falling back; both start from the held shape. |
| 9 Paper | Thickness, grain and look-through follow the chosen paper. |
| 10 Validation | Compared with a fine reference solution and with Blender cloth. |

## Measured against a fine reference (`tools/leaf/hold.py`)

- Slip of the held point while the grip closes: 2.5e-3 → **3e-4** page widths.
- Mean shape deviation: edge hold **3.9–4.2 %** (was 4.9 %), middle hold about **3.3 %** of the page width.
- Corner hold deviates about 20 %. A pulled corner has two stable shapes (a dog-ear, or the whole sheet lifting) and the two solvers can pick
  different ones. This is not a precision claim.
- One phone step costs 0.3–0.8 ms in Node on this PC.

## Sound

`reader.js _commitTurn()` is the only place where a leaf changes the page number, and the only place that asks for the page sound. A cancelled pull, the first
and last page, an interrupted animation and a page in the background therefore cannot make a sound. Changing the focus between the two pages of
one spread in portrait turns no leaf and is silent; so are the cover and the reduced-motion page change.

## Blender

`experimental/blender-pipeline/scenes/page_hold_papers.blend` holds light 60, book 80, thick 160 and stiff 300 g/m² sheets, each held at the corner, the
edge and the middle, next to Blender's own cloth and a geometry-nodes roll. Only the 80 g/m² stiffness is a measured value; the others are estimated from
thickness³. The app does not need Blender.

Skills and sources used: `premium-page-animation`, `premium-audio-design` and `performance-first-android` (this repository's own skills), the
MifBlender add-on with its local handbook, and Blender's bundled Python API. No third-party code or skill was downloaded.

## Known limits

- Android gives an app at most 200 dp of each screen edge. The bottom corners of the page are covered; higher up an edge pull is still "back", so the
  book asks once more before closing (Android 14+).
- Not measured on a real phone in this round.

## Line of sight (2026-12-27)

The finger is on the glass and the paper is above the book, so the held point is searched along the line of sight. The search halves an interval 16 times. The older version repeated `z = put(z)` four times; in 410 of 8,750 sampled finger places it swung between two heights and left the paper beside the finger. The new one settled in all of them (`tests/suites/35_hold_sound.js`, same change in `LeafSheet.kt`).

Finger places are kept in drawn pixels. When the renderer lowers its resolution while a finger is down, `Reader._rescaled` scales them and refreshes the camera before the next touch is read.
