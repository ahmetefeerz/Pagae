# Pagae 2.2 product audit

*Date: 2026-12-13 · Scope: source of 2.2.0 (81), public web and Play presence, competitor research.*
*Method: source reading, the JS regression suite, the public Play listing, web search. Not done: physical-device testing, Play Console review export (the browser bridge was not connected), Play Console vitals.*

## 1. Executive summary

Pagae is far more complete than its market presence suggests. It already has a block notebook with nested pages, wiki links, backlinks, slash commands, Markdown shortcuts, a crash journal and six export formats. It has page-cited AI answers, a scanner with OCR, Office editing and a WebGL 2 book renderer. In those areas the gap to "Notion level" is mostly **discoverability and a few missing block types**, not missing foundations.

The real gaps are:

1. **Nobody can find Pagae.** It has 10+ installs and no ratings. A search for "Pagae" returns a Brazilian loan app ("Pagaê") and the Nigerian fintech "Paga". The only Pagae web page lives under a personal domain, is Turkish only, and its structured data describes EFAI, not Pagae.
2. **The Play listing sells a PDF reader.** The title is "PDF & EPUB Reader", the category is Books & Reference, and Play's "similar apps" are language-learning apps. Notebook 2.0, Book Studio and the AI study flow are not in the title or the first lines.
3. **Efai's unit economics are unproven.** One action may make up to 12 model calls, and five credits are granted per rewarded ad. At December 2026 Groq prices, a heavy action can cost more than one ad view earns (see §6).
4. **The notebook has no version history.** The crash journal protects the last unsaved edit, but nothing protects against "I deleted half the page yesterday". For a notes app, this matters more than any new block type.

## 2. What exists today (verified in source)

| Area | Implementation | Key files |
|---|---|---|
| PDF reader | PDF.js in the WebView + native PdfBox text with positions; viewer and 3D book modes; search, TOC, bookmarks, progress | `web/js/viewer.js`, `reader.js`, `nativepdf.js`, `android/.../PdfEngine.kt` |
| 3D book / page flip | Own WebGL 2 renderer, Lite / Auto / High / Ultra presets, two-page spread, room themes | `engine.js`, `shaders.js`, `gfx.js`, `lightbook.js` |
| Notebook | One content model rendered by both the classic editor and the 3D book. Blocks: p, h1–h3, bulleted, numbered and indented lists, to-do, quote, code, table, divider, image, file, audio, web link, sub-page. Slash menu, Markdown shortcuts, `[[wiki links]]` + backlinks, nested pages, folders, tags, favourites, recent, trash, 15 templates, undo, a 250 ms crash journal | `nbcore.js`, `nbedit.js`, `nbhub.js`, `nbclip.js` |
| Notebook export | PDF, PNG, JPG, Markdown, TXT, `.pagae` | `nbhub.js` |
| Reading → notes | "Add to my notes" quotes selected text with a `#book:id:page` link back | `nbclip.js` |
| Efai | Page / section / range Q&A with `[p.N]` citations, explain, simplify, summarise, note assistant with preview, consent and a character count | `chat.js`, `efai.js`, `efaimd.js`, `proxy_server/` |
| Study | Questions, flashcards, exams, spaced repetition, progress | `study.js`, `study_core.js` |
| Scanner | CameraX with live outline, corner adjustment, paper sizes, native Tesseract OCR, three explicit save targets | `scan.js`, `android/.../scan/` |
| Office | DOCX via mammoth, XLSX/PPTX views, editing, read as a book | `office.js`, `docview.js` |
| Settings | 18 sections, collapsed by default, with search across all languages | `setnav.js`, `index.html` |
| Monetization | Rewarded ads for Efai credits (server-verified SSV), one library banner, UMP consent, one-time tips via Play Billing | `credits.js`, `proxy_server/api/_credits.js`, `ssv.js` |

## 3. Findings by feature

Severity: **P0** breaks trust or data · **P1** blocks growth or competitiveness · **P2** quality · **P3** vision.

| # | Area | Finding | Evidence | Sev |
|---|---|---|---|---|
| F1 | Brand / SEO | `efeerzurum.com.tr/pagae/` has no `SoftwareApplication` entry for Pagae; its JSON-LD graph lists only EFAI. It is Turkish only, with no `hreflang` and no English version | live HTML, 2026-12-13 | P1 |
| F2 | Brand | "Pagae" collides in search with *Pagaê* (Brazil, loans, Play + App Store) and *Paga* (Nigeria/US fintech). pagae.com, .app and .io are registered (none serves a site); pagae.co, .net, .org, getpagae.com and pagaeapp.com are free | web search; Vercel registry lookup | P1 |
| F3 | ASO | The title "PDF & EPUB Reader" omits notes and AI; the category is Books & Reference; Play clusters the app with language-learning apps; the short description does not mention notes or AI | public listing | P1 |
| F4 | ASO | The Data safety section shows **Location** collected and shared. This comes from the ads SDK, but it scares privacy-first users and contradicts the "your books stay on your device" message unless explained | public listing | P2 |
| F5 | Notebook | No **page version history**. The crash journal only covers edits not yet saved | `nbedit.js` journal, D4 | P0 |
| F6 | Notebook | Missing block types users expect from Notion-style editors: **callout**, toggle, math/LaTeX, columns, H4–H6, background colour | `nbcore.js` `TEXT_TYPES` | P1 |
| F7 | Notebook | Blocks are reordered only through a menu (Move up / Move down), with no drag handle | `nbedit.js` `moveBlock` | P2 |
| F8 | Notebook | No HTML or DOCX export. Notes leave Pagae as Markdown, TXT or PDF only | `nbhub.js` export sheet | P2 |
| F9 | Notebook | No databases (table / board / calendar views). This is a large feature, and the risk to the local-first, single-file format is real | — | P3 |
| F10 | Efai | Cost risk: one action may make up to `ACT_MAX = 12` calls of up to 30,000 characters and 3,200 output tokens each. 5 credits per rewarded ad | `_credits.js`, `chat.js` | P1 |
| F11 | Efai | No library-wide or notes-wide Q&A. Efai is scoped to one open document | `chat.js` | P2 |
| F12 | Sync | No cloud sync or cross-device continuity. Backup exists (`backup.js`). Any sync must not weaken the local-first promise | — | P3 |
| F13 | Tests | Baseline JS suite (2026-12-13, this machine): see §5. At least one Ultra-quality test fails in headless Chromium here | `tests/run.js` | P2 |
| F14 | Build | Release signing falls back to a prototype key whose password (`lumen-proto`) is written in `build.gradle`. It is not the Play upload key, but it is now public | `android/app/build.gradle:31` | P2 |
| F15 | Engineering | Large single-file modules (`nbedit.js` 72 KB, `studio.js` 72 KB, `app.js` 65 KB, `shaders.js` 65 KB, `nativeshell.js` 58 KB) with very long lines. Hard to review, but stable; split only with tests | `web/js` | P3 |

## 4. Competitive matrix

✔ strong · ◐ partial · ✖ none. Sources: public listings and 2026 reviews (linked in `docs/ROADMAP.md`). Competitor rows reflect public information as of December 2026 and should be re-checked before marketing use.

| Capability | Pagae | Notion | Obsidian | Goodnotes (Android) | Flexcil | Xodo | ReadEra | NotebookLM |
|---|---|---|---|---|---|---|---|---|
| PDF reading quality | ✔ | ✖ | ◐ | ◐ | ✔ | ✔ | ✔ | ✖ |
| Book-like 3D reading | **✔ unique** | ✖ | ✖ | ✖ | ✖ | ✖ | ✖ | ✖ |
| Block notebook | ✔ | ✔ | ✔ (Markdown) | ◐ | ◐ | ✖ | ✖ | ◐ |
| Handwriting on pages | ✔ | ✖ | ◐ plugin | ✔ | ✔ | ✔ | ✖ | ✖ |
| Quote from book → note with page link | ✔ | ✖ | ◐ | ◐ | ✔ | ✖ | ◐ | ✔ |
| AI with page citations | ✔ | ◐ | ◐ plugins | ◐ | ✖ | ◐ | ✖ | ✔ |
| Flashcards / exams from the book | ✔ | ✖ | ◐ plugins | ✖ | ✖ | ✖ | ✖ | ✔ |
| Scanner + OCR | ✔ | ✖ | ✖ | ◐ | ✖ | ✔ | ✖ | ✖ |
| Office files | ✔ | ✖ | ✖ | ✖ | ✖ | ◐ | ✔ view | ◐ |
| Works without an account | ✔ | ✖ | ✔ | ✖ | ✔ | ✔ | ✔ | ✖ |
| Version history | ✖ → planned | ✔ | ◐ plugin | ◐ | ✖ | ✖ | ✖ | ✖ |
| Cloud sync | ✖ | ✔ | paid | ✔ | ✔ | ✔ | ✖ | ✔ |
| Databases | ✖ | ✔ | ◐ plugin | ✖ | ✖ | ✖ | ✖ | ✖ |

**Where competitors hurt their users** (recurring 2026 complaints): Goodnotes on Android draws reports of input lag and of notes lost after re-login or sync. Notability's forced cloud migration drew missing-note complaints. Moon+ Reader's ads are widely called intrusive. NotebookLM requires an account and cloud upload.

**Pagae's defensible position:** *the only reader where the book, the notes and the AI tutor live in one offline-first place, with every AI answer pointing to its page.* Data safety (no account, no forced sync, version history) is a feature to market, not just an engineering property.

## 5. Test baseline (this machine, before any change)

Recorded in `docs/QUALITY_REPORT.md` once the run completes; see the 2026-12-13 section there.

## 6. Efai unit economics (estimate, not measured)

Assumptions: Groq December 2026 list prices from third-party trackers (gpt-oss-120b about $0.33 in / $0.71 out per million tokens; gpt-oss-20b about $0.17 / $0.36), about 4 characters per token. These prices must be checked against groq.com/pricing.

| Case | Input tokens | Output tokens | Calls | Cost per action |
|---|---|---|---|---|
| Typical question, 20B | 2,500 | 600 | 1 | ≈ $0.0006 |
| Typical question, 120B | 2,500 | 900 | 1 | ≈ $0.0015 |
| Long translation, 120B, worst case | 7,500 | 3,200 | 12 | ≈ $0.057 |

Five credits per rewarded ad means a single ad must pay for five actions. Rewarded-ad revenue per view in Turkey is typically a fraction of a cent to about one cent (no Pagae AdMob data was available). Typical use is likely covered; heavy multi-call actions are not. Recommended guard rails are in the roadmap (R5).
