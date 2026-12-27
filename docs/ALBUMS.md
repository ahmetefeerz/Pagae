# 3D photo albums (4.3)

An album is a `.pagae` document with an `album` block (`PAGAE_FORMAT.md`). There is no second file type and no second engine: the pages are drawn by `pgd/draw.js`, the 3D book is the reader's own page-curl engine with a binding from `bookcover.js`.

## Modules (`web/js/pgd/`, loaded when needed)

| File | Does |
|---|---|
| `album.js` | reads photos (size, EXIF time and place, sharpness, likeness), sets near copies aside, groups by day |
| `albumtpl.js` | the fifteen designs and the page layouts; building and restyling |
| `albumui.js` | My Albums and the steps of making one |
| `albumedit.js` | what the document editor gains for albums: crop, masks, frames, groups, layouts, music |
| `albumai.js` | Efai as designer |
| `albumshare.js`, `qr.js` | links, rights, people, comments, conflicts; the QR code |
| `map.js` | world map from Natural Earth coastlines, offline |
| `webbook.js` | the 3D book for the browser, used by the web page file and by the web album |

## Rules

- **Originals.** The gallery is only read. An album keeps the bytes of the photos; above 60 photos it keeps copies of 2560 pixels and says so before the album is made.
- **Memory.** Photos are decoded for the pages near the open one and released again. Media is written once; saving a change rewrites the JSON only.
- **No invented facts.** A photo without a time goes under "Without a date"; one without a place is not on the map.
- **Efai** gets a list of photos (date, shape) and, only with the answer "Yes" on that screen, copies of 300 pixels. Its answer is a plan in a fixed schema that is checked field by field; it cannot name a file or an address. The result is a draft. The album changes when the user takes it, and the state before is kept as an earlier version. If the answer does not come, the draft follows dates and shapes and says so.
- **Crash safety.** The editor writes a journal 300 ms after a change and the file after 1.6 s; the journal wins on the next start.

## Sharing

A file needs no server. A link does: `api/pagae/_album.php` and the page `pagae-album/` (built by `node tools/web_album.js <folder>` from the app's own modules and `webalbum/`).

- Private until the owner asks for a link. The link holds 256 random bits after the `#`, so it is not sent in the address and does not reach server logs. The server stores only its keyed hash.
- The copy is cleaned first (`P.exp.clean`): pictures are written again without EXIF, left-out photos are not in it, places and hours only by choice.
- Upload in parts of 3 MB with a SHA-256 each; an interrupted upload goes on where it stopped. The album is visible only after the last part.
- Rights: off, invited, link, public; view or edit; download, copy and comments separately; an end date. Each change holds at once. Turning downloads off removes the button; it cannot stop a picture of the screen, and the app says that.
- Every change names the version it is based on. If somebody was faster the server refuses, and the app offers to take the newer one (the own version stays as a copy) or to send its own (the other stays in the history). The server keeps three versions.
- Photos from others wait until the owner places them.

## Tests

`tests/suites/48_albums.js` (the sharing tests need PHP, see `PAGAE_HUB.md`), `efeerzurum-site/tests/pagae-albums.test.mjs`.

Measured on 2026-12-27 on a Windows PC with a GPU, in Chromium at 1.5x, with 500 JPEG photos of 6.75 megapixels (118 MB): looking through them 62 s (124 ms a photo), making the album 1.1 s (139 pages, 94 MB), opening it again 0.4 s, page turns 16.7 ms median and 16.7 ms p95 frame time, about 24 MB JavaScript heap. No figures from a phone yet.

## Not covered

- HEIC photos are read only where the system's WebView can decode them; otherwise the photo is named as not readable.
- Two people do not see each other type; they exchange versions.
