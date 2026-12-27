# Pagae Interactive Document (`.pagae`), format version 1

This is the technical standard of the format. The reference reader and writer is `web/js/pgd/`; nothing in the format depends on Android. (Notebooks keep their own, older `.pagae-notebook` files.)

## 1. Container

A ZIP file, media type `application/vnd.pagae.document`.

| Entry | Compression | Content |
|---|---|---|
| `mimetype` | stored, first entry | the ASCII text `application/vnd.pagae.document`, so the type can be read from the first 80 bytes |
| `manifest.json` | deflate | what the file is and what is in it |
| `document.json` | deflate | theme, stories, pages |
| `assets/<kind>/<id>.<ext>` | stored | media; `kind` is images, video, audio, models or fonts |
| `thumbnails/cover.webp` | stored | the first page |

Media is never recompressed and never copied into the JSON, so saving a text change in a 500 MB document rewrites a few KB and reuses the media bytes.

### manifest.json

```json
{ "format": "pagae", "version": 1, "minReader": 1, "id": "d…", "title": "…", "author": "", "lang": "en",
  "created": 0, "modified": 0, "generator": "Pagae 4.0.0", "features": ["anim", "video", "model"],
  "document": { "sha256": "…" },
  "assets": { "a1": { "path": "assets/images/a1.webp", "type": "image/webp", "size": 1, "sha256": "…", "w": 0, "h": 0, "dur": 0, "name": "sky.webp" } } }
```

### Versions

- `version` is the version that wrote the file, `minReader` the oldest reader that can show it. A reader older than `minReader` refuses and says so; between the two it opens the file and lists what it cannot show.
- An unknown object type is kept as it is, drawn as a labelled placeholder and written back unchanged.
- A new optional field does not raise `version`. A changed meaning does, and needs a step in `format.js` `MIGRATE`.

## 2. Document

```json
{ "page": { "w": 420, "h": 595, "m": [48, 44, 52, 44] },
  "theme": { "bg": "#ffffff", "ink": "#1d1f24", "accent": "#2a6df4", "font": "sans", "size": 11.5 },
  "head": { "l": "", "c": "", "r": "" }, "foot": { "l": "", "c": "{page}", "r": "" },
  "stories": { "s1": [ /* paragraphs */ ] }, "pages": [ /* pages */ ], "sources": [ { "id": "k1", "t": "Author, Title, year", "a": "https://…" } ],
  "play": { "auto": true } }
```

All lengths are points (1/72 inch), x to the right, y down, the origin at the page's top left. Times are seconds. Colours are `#rrggbb` or `#rrggbbaa`.

**Page**: `{ id, w?, h?, bg: { c, c2?, ang?, a?, fit? }, trans: { type, dur }, dur, objs: [], tracks: [] }`. `objs` is in drawing order. `dur` is the length of the page's timeline (0 = as long as its tracks need).

**Text** lives in paragraphs: `{ k, r: [run], al?, ind?, lh?, sb?, sa? }` with `k` one of `title sub h1 h2 h3 p quote li ol todo code cap hr br tbl img bib`. A run is `{ t, b?, i?, u?, s?, c?, hl?, f?, z?, a?, v?, n?, q? }`: text, bold, italic, underline, strike, colour, highlight, font, size, link, `sup`/`sub`, footnote text, source id.

A text object holds its own `paras`, or points at a story with `flow`. Frames with the same `flow` are filled one after the other, in page order; that is how a long document runs over its pages.

**Album** (4.3): a document with an `album` block is a photo album. It is the same file type and opens in every reader of version 1; one that does not know the block shows flat pages.

`album: { v, tpl, cover: { mat, hard, c, … }, chap: [{ p, t }], sec, vol, music, trans, rest: [{ a }] }`. `tpl` is the design it was made with, `mat` the material of the binding (leather, cloth, matte, gloss, premium), `chap` names the pages where chapters begin, `sec` the seconds per page when it plays by itself, `music` an audio asset, `rest` photos that were left out and are kept for later. Unknown or impossible values are removed when the file is opened (`P.check`).

Image and video objects may also carry `mask` (shape), `frame`, `tone`, `foc` (centre of the crop, 0…1), `cap` (caption), `when` (time taken, milliseconds) and `geo` (`[latitude, longitude]`). `when` and `geo` come only from the photo's own notes; they are never guessed. A `map` object shows the places. See `ALBUMS.md`.

## 3. Objects

Every object: `{ id, type, x, y, w, h, rot, op, name, hidden, lock, alt, depth, st: { fill, fill2, stroke, sw, rad, sh, pad }, act: [action] }`. `depth` (−1…1) is its distance for parallax.

| `type` | Own fields |
|---|---|
| `text` | `paras` or `flow`, `cols`, `gap`, `va` (top, mid, bot) |
| `image` | `a` (asset), `fit` (cover, contain), `anim` (GIF and animated WebP play) |
| `video` | `a`, `poster`, `auto`, `loop`, `mute`, `ctl`, `from`, `to`, `fit`, `vol` |
| `audio` | `a`, `auto`, `loop`, `title`, `vol`, `say` (text for the phone's voice instead of a file) |
| `model` | `a` or `builtin`, `view: { yaw, pitch, dist }`, `spin` (degrees per second), `clip`, `spots: [{ id, p: [x,y,z], t, d }]`, `layers: [{ n, t, on }]`, `still` (asset shown on weak phones and in print) |
| `shape` | `shape` (rect, oval, tri, star, hex, arrow, line, heart, bubble, poly), `pts` |
| `ink` | `lines: [{ c, w, p: [x,y,…] }]` |
| `table` | `rows: [[cell]]`, `cw`, `head`, `sort` |
| `chart` | `chart` (bar, line, pie, donut), `labels`, `series: [{ n, v: [] }]` |
| `quiz` | `q`, `opts: [text]`, `ok` (index), `why` |
| `card`, `fold` | `t`, `d` (title, text), `open` |
| `spot` | an invisible area to tap; what it does is in `act` |
| `form` | `label`, `kind` (text, check, choice), `opts`; answers stay on the phone, not in the file |
| `fx` | `fx` (stars, dust, snow, sparks, bubbles, confetti), `n`, `c`, `seed`, `speed` |

## 4. Actions

`{ on: "tap", do, to?, v? }`. `do` is one of `play` (a track that waits for a tap), `media` (play or pause), `goto` (page id), `next`, `prev`, `show`, `hide`, `toggle`, `info` (`v` is the text), `link` (`https:` or `mailto:`, always asked first), `efai` (`v` is the question; it is put into the box, not sent), `clip` (a model's animation), `layer`. There are no scripts and no other actions; anything else is dropped when the file is read.

## 5. Animation

A page has tracks: `{ id, to, kind, on, ref?, delay, dur, ease, rep, yoyo, p: {…}, keys? }`.

- `to`: an object id, or `@cam` for the page's camera.
- `on`: `page` (from the page's start), `with` and `after` (the track `ref`, or the one before), `tap` (an object, or anywhere on the page), `media` (when the video or sound `ref` starts), `near` (when the object comes into view while zoomed).
- `kind`: `fade slide scale rotate turn3d zoom reveal type stagger path morph pulse shake float spin glow count keys`. `p.out` turns an entrance into an exit; `p.dir` is l, r, u or d.
- `keys` (for `kind: "keys"` and the camera): `[{ t, x, y, s, r, rx, ry, o, e }]`, `t` from 0 to 1 of `dur`, `x`/`y` in points from the object's own place.
- `ease`: `linear in out inout back bounce elastic` or `[x1, y1, x2, y2]`.

The state of an object is a **pure function of the page time and of the taps so far** (`anim.js` `pose`). The screen, the thumbnails, the PDF still and the video export call the same function, so they cannot disagree. An object with an entrance is hidden before it; one with an exit is hidden after it.

**Page transitions**: `none fade slide zoom flip parallax morph custom`. `morph` moves objects that have the same `id` or `name` on both pages from one place to the other. `custom` uses `keys` for the page as a whole.

**The still** of a page (PDF, book view, thumbnails, "calm" reading) is the state after every entrance has finished and before any exit begins.

## 6. Media rules

- At most 2 videos and 1 live 3D scene run at once; the others show their still.
- Leaving a page pauses its media and stops its animations and 3D; coming back starts the page's timeline again and leaves media where it was.
- Going to the background pauses everything; nothing starts by itself on return.
- Sound never starts by itself unless the document says so **and** the reader has pressed play once in this document.
- With "remove animations" on, or in calm reading, pages show their still and media waits for a tap.

## 7. Security

A file is data. It is read with these rules, and a file that breaks one is refused or cleaned; nothing in it is ever run.

| Risk | Rule |
|---|---|
| ZIP bomb | at most 5,000 entries; JSON parts at most 32 MB unpacked, counted while unpacking; media must be stored, so it cannot grow |
| Path tricks | only the exact names of §1; `..`, absolute paths and duplicates are refused |
| Wrong media | the first bytes must match the declared type, or the asset is dropped and listed |
| SVG | rebuilt from a list of drawing elements and attributes; no script, style, event, link, animation or outside reference; shown only as a picture |
| Web access | none. Links open only after a question, and only `https:`, `http:` and `mailto:` |
| Code | no scripts, no HTML, no expressions; text is always text |
| Exported web page | its content security policy names the player's scripts by SHA-256; no other script, no network |
| Imported DOCX/PPTX | the sizes the ZIP claims are not trusted: packed parts are counted while unpacking, 1 GB in all |
| Damage | SHA-256 of `document.json` and of every asset; a damaged asset shows a placeholder, a document whose text part cannot be read opens as the last good version kept on the phone, and one that was changed outside is opened with a notice |
| Size | 2,000 pages, 400 objects and 400 tracks per page, 512 MB per asset, 2 GB per file; numbers are clamped, text length is capped |

Saving writes the whole new file beside the old one, reads it back, and only then replaces it.

## 8. Export

| Target | Kept | Lost (the app says so before it starts) |
|---|---|---|
| PDF, still | page size, selectable text, embedded fonts, pictures, tables, shapes, links, page numbers | motion, media, 3D, interaction (the still is printed) |
| PDF with media | the same, and videos and sounds are attached to the file with an icon on the page | playback inside the page in most readers |
| DOCX | text, styles, lists, tables, pictures, footnotes | free placement, motion, media, 3D |
| PPTX | one slide per page, editable text, shapes, tables, pictures, video, sound; fade, slide, zoom, rotate, path and pulse timings; fade, slide and zoom transitions | reveal by letter, particles, 3D (a picture is used), quizzes |
| HTML | one file that plays in a browser without a network | – |
| MP4 | everything that moves, rendered frame by frame | interaction |
| Pictures | one PNG per page, or per frame | – |
