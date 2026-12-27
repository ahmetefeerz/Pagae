# Pagae 4.0 UX audit

*Date: 2026-12-27. Build looked at: 3.1.0 (87), release APK, on an Android emulator (1080×2400, 420 dpi) with a brand-new Android user and with a library of ten files. No physical phone was connected.*
*Method: every main screen was opened and used as a first-time reader, checked against Nielsen's ten heuristics, then traced to its source.*

## First impression

The page turn, the Efai tab and the sample book feel premium. The way to them does not: a film, an eleven-page tour, seven tabs and three buttons for the same action come first, and nothing on the way says that Pagae can also *create* documents.

## Findings

Severity: P0 data loss or blocked · P1 a main journey is badly hurt · P2 usability, speed or visual quality · P3 detail. All were reproduced every time. No P0 was found. The last column says what was done and how it was checked: **E** on the emulator, **T** by a test in `tests/suites/39_ux4.js`, **S** by looking at screenshots at 360×800 (Turkish dark, Arabic light, English, large text).

| # | Screen | What the reader meets | Why it is not enough | Sev | Change in 4.0 | Status |
|---|---|---|---|---|---|---|
| U1 | First run | A film, then an **11-page** tour: 13 taps before the shelf | Memory load; most people skip and then know nothing | P1 | 4 pages: welcome and language, read, understand, create. The full tour stays in Settings and in Profile | Done · E T S |
| U2 | First run | Tour pictures are thumb-sized, in Turkish for every language, and show the 2.x interface | They cannot be read and are wrong for 12 of 13 languages | P2 | Drawn illustrations without text | Done · E T S |
| U3 | Bottom bar | **7 tabs** (labels 11 px); Profile opens a sheet, so the wrong tab stays lit | Consistency; Material and Apple both stop at 5; targets are 51 dp wide | P1 | 5 tabs: Home, Library, Efai, Create, Pejo. Profile is the picture at the top left, Study is on Home and in Create | Done · E T S |
| U4 | Library | Add a file is there twice, Scan twice, Profile twice; "Support us" is the first thing on an empty shelf | Competing buttons; asking for money before giving anything | P1 | One add button per state; Support us only once there are books | Done · E T S |
| U5 | Everywhere | There is **no way to make a document**; the Office editor only opens existing files | A main feature that cannot be found | P1 | Create tab, and "+" lists everything that can be added or made | Done · E T S (the editor itself is described in `PAGAE_FORMAT.md`) |
| U6 | Opening a book | "How do you want to read?" for **every** book | Two taps and a decision each time | P1 | Asked once; "Remember my choice" is on. Every book can still switch, and Settings can bring the question back | Done · E T |
| U7 | Reader tools | 25+ text cards in one long list, no icons | Recognition is slow; six screens of scrolling | P2 | Icon grid by group, the last used tools first, search kept | Done · E T S |
| U8 | Efai in a book | A plain sheet that looks unlike the Efai tab; a "New Efai screen (trial)" button; Report under Efai's own greeting; "sent to Groq" | Two different Efais; unfinished wording in a finished product | P2 | The black-hole look, one Efai; trial entry moved to Settings; Report only under answers; plain wording | Done · E T S; an answer from the live service was not part of this check |
| U9 | Efai tab | The quick chips are cut off by the message box on a 1080×2400 phone | Looks broken | P2 | The welcome block scrolls clear of the box | Done · S |
| U10 | Study, empty | One "Add a file" button, although a sample book is on the phone | Dead end | P2 | Offers the sample book | Done · E T S |
| U11 | Home, empty | One button and an empty "Workspaces" box | Does not show what Pagae can do | P2 | Quick actions: open, new document, scan, notebook, study | Done · E T S |
| U12 | Study mode text | "made from this PDF" in an EPUB | Wrong word | P3 | "this book" | Done · S |
| U13 | Study → sample book | "How do you want to read?" came in the way of studying, and closing it asked again | Two questions the reader did not raise | P1 | Books opened to study or to ask Efai go straight there. Found while testing the new build | Done · T E |
| U14 | Light looks | Grey text on cards had a contrast of 4.29:1 (Paper) | Below the 4.5:1 of WCAG AA | P2 | Darker grey in Paper, Ivory and Candy, on the web side and in the native screens | Done · S (measured) |
| U15 | Top bars, shelf chips, sort list | Targets of 34 to 42 px | Below 48 dp | P2 | 48 px where there is room, never under 42 × 48 in the reader's bar | Done · S (measured) |
| U16 | Right to left | In Arabic the text of cards was left aligned and the tour's Skip lay on the page number | Looks broken | P2 | Text follows the direction of the language | Done · S |
| U17 | Language | A language picked in the welcome changed the direction and the setting, but the texts stayed in the old language until the app was opened again | The first choice a new reader makes looks broken | P1 | The dictionary is fetched before the page changes, and open pages are drawn again; the native tour is laid out right to left in Arabic. Found while testing the new build; 3.1.0 had it too | Done · T E |

## Task steps, before and after

Counted from a cold first start or from the library, one tap or swipe each, by doing it on the emulator with a new Android user.

| Task | 3.1.0 | 4.0 |
|---|---|---|
| First start → shelf, reading every tour page | 13 | 4 (the film plays by itself; Skip is on every page but the last) |
| Open a book from the shelf (2nd book onwards) | 2 | 1 (the very first book: 2, because the question is asked once) |
| Make a new formatted document | not possible | 2 (Create, then a kind) |
| Find Study with an empty library → something to study | not possible without a file | 3 (Home, Study, "Try it with the sample book") |

## Found while using the finished build

From use on the emulator and from two independent code reviews, 2026-12-27. All are fixed; all but the native tour and the P3 row have an automatic test.

| Class | What happened | Cause | Change |
|---|---|---|---|
| P0 | A picture added just before the app was ended was lost, while the words came back | the journal kept words and layout only | new media are kept beside the journal until the file holds them |
| P0 | With full storage, restored changes were thrown away after a failed save | the journal was dropped whatever the save said | it is dropped only after a good save; the reader is told |
| P1 | A file sent from another app while Pagae was starting failed to open | the document code was not loaded yet | the import waits for the page |
| P1 | Words of a document were translated ("Heart" became "Kalp") | the automatic interface translation walked into the page | documents are left out of it |
| P1 | A damaged document could not be opened although earlier versions were kept | nothing used them | the newest one that opens is shown, the file is not written over |
| P1 | An 8 page lesson from Efai arrived with 3 pages | server limits, and a plan that was too short | it waits and goes on; a short plan is asked for again |
| P2 | Quick page turns were swallowed | a turn blocked the next one | the running turn is finished at once |
| P2 | After "Play as a film" calm reading stayed off | the choice was overwritten | it is put back |
| P2 | "Your shelf is empty" flashed at the start | shown before the books were read | hidden until they are |
| P2 | The native tour forgot its choices when dark mode or text size changed, and moved although animations are off in the phone | not saved, not asked | both are respected |
| P3 | Small bar buttons (38 px), no focus return after the tour, a stale page counter | – | 44 px, focus goes back, the counter follows |

## Open-source projects looked at

Licence and last activity were read from the GitHub API on 2026-12-27.

| Project | Licence | Last push | Used? |
|---|---|---|---|
| mrdoob/three.js | MIT | 2026-12-26 | **Yes**, a 164 KB (gzip) part of it, for GLB models on `.pagae` pages. Loaded only when a page has one |
| google/model-viewer | Apache-2.0 | 2026-12-23 | No: three.js plus a web component we do not need |
| google/filament | Apache-2.0 | 2026-12-23 | No: native only, several MB per ABI, and the format must also open in a browser |
| Vanilagy/mediabunny, mp4-muxer | MPL-2.0, MIT | 2026-12, 2025-09 | No code: one H.264 + AAC track needs a small box writer, so Pagae has its own |
| gitbrent/PptxGenJS | MIT | 2025-11-28 | No: it cannot write animation timings, which is the point here |
| dolanmiu/docx | MIT | 2026-12-24 | No: Pagae already writes WordprocessingML for notebooks |
| ueberdosis/tiptap, ProseMirror | MIT | 2026-12, archived | No: 250 KB+ for what the story editor needs; ProseMirror's repository is archived |
| airbnb/lottie-web, anime.js, reveal.js | MIT | 2025-09, 2026-12, 2026-09 | Ideas only (stagger, auto-animate). The engine must be a pure function of time so that video export matches the screen |
| theatre-js/theatre | Apache-2.0 | 2024-08-14 | Idea only (sequence editor); not maintained |
| readium/kotlin-toolkit, foliate-js | BSD-3, MIT | 2026-12, 2026-05 | No: the EPUB reader already covers their cases |
| eschao/android-PageFlip | Apache-2.0 | 2024-04-11 | No: Pagae's leaf engine is ahead of it |
| koreader/koreader | AGPL-3.0 | 2026-12-26 | **Not read for code**: the licence does not fit a closed app |
