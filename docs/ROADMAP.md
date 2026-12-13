# Pagae roadmap — from reader to study workspace

**Positioning (target):** *Pagae is an intelligent digital workspace that combines realistic book reading, advanced note-taking, AI-powered learning and document productivity in one offline-first place.*

**Principles:** no feature removal, no data-format break (every change reads old notebooks), local-first by default, no new library without a size and maintenance justification, and every change behind the JS and Android gates. Evidence for each item is in [`PRODUCT_AUDIT.md`](PRODUCT_AUDIT.md).

Effort: S ≤ 2 days · M ≤ 1 week · L ≤ 3 weeks · XL > 3 weeks (one developer).

## UX: decluttering (2.4, from user feedback that the interface is confusing)

- Reader top bar: 7 icons → 4 (Search, Efai, Tools, Reading options); drawing, highlights and study moved into Tools.
- Tools sheet: one flat list of 25+ options → 5 categories (Mark up & study · Reading & view · Document & PDF tools · Your reading · Settings).
- Empty library: tip cards no longer cover the empty-shelf guide.
- Next: the library's add actions (header Scan, empty-state buttons and the floating Add button) could be merged; the reading-settings panel could fold its advanced 3D controls.

## P0 — trust and data

| ID | Item | User value | Effort | Dependencies / risk | Test | Status |
|---|---|---|---|---|---|---|
| R1 | **Notebook page version history**: snapshots on save (throttled, bounded), list and restore, and restore is itself undoable | Nobody loses a paragraph they deleted yesterday | M | Notebook file grows; needs a hard cap and an old-format reader | JS suite: snapshot, cap, restore, old notebook opens | 2.3 (this branch) |
| R2 | Re-baseline the failing Ultra / close-book test on a GPU-backed runner; fix or document as environment-only | A green gate is trustworthy | S | Needs GPU or emulator | `tests/run.js` | open |

## P1 — growth and competitiveness

| ID | Item | User value | Effort | Dependencies / risk | Test | Status |
|---|---|---|---|---|---|---|
| R3 | **Brand site**: an English and Turkish Pagae product page with a `SoftwareApplication` schema, `hreflang`, FAQ schema and its own OG image. Medium term, a brand domain (`pagae.co` or `getpagae.com` are available) with 301s from the current page | People who search "Pagae" find the app, not a loan app | M | Domain purchase is the owner's decision; Search Console needs the owner's Google account | Lighthouse SEO and a11y; a structured-data validator; built HTML checked in tests | 2.3: page fixes prepared |
| R4 | **ASO rewrite**: title "Pagae: 3D Books, Notes & AI Study", short description led by notes and AI, first 3 lines of the full description, screenshot order (book → notes → Efai → study → scanner), category test (Education vs Books & Reference) | Converts the few visitors Play sends | S | A category change resets ranking signals; test with a store listing experiment first | Play Console experiments | 2.3: texts drafted in `store/listing/` |
| R5 | **Efai cost guard rails**: count credits by model-cost weight (120B / long actions cost more), cap calls per action by action type, cache identical page summaries per install, log cost per action (no content) | Efai stays free-to-try without running a loss | M | Server-only change; must not break old app versions | `tests/proxy.test.js`, `tests/credits.test.js` | open |
| R6 | **Notebook blocks**: callout (done in 2.3), toggle, math (KaTeX would add ~300 KB, so evaluate MathML first), H4 | Notion-style pages | S each | Renderer, Markdown and the 3D book view must all learn each type | JS suite per block | callout: 2.3 · toggle, math, H4: open |
| R7 | **Export: HTML (done in 2.3) and DOCX** (jszip is already bundled; write a minimal WordprocessingML) | Notes are portable | S / M | — | Golden export tests | HTML: 2.3 · DOCX: done in 2.4 (read back by mammoth in the suite) |
| R8 | **Ask my library / notes**: Efai retrieval across notebooks and books with citations, using a local keyword index (no embeddings server) | "Where did I read about X?" | L | Index size and battery: build incrementally and idle-only | Retrieval golden tests | open |

## P2 — quality

| ID | Item | Effort | Notes |
|---|---|---|---|
| R9 | Drag handle for block reordering (keep the menu for accessibility) | M | Done in 2.4: drag by the ⋮⋮ handle, one undo step; the menu keeps Move up / Move down for TalkBack |
| R10 | Data safety copy: explain that location is the ads SDK's coarse location and that no-ads tips remove the banner | S | Play Console declaration plus the privacy policy |
| R11 | Signing: remove the prototype fallback password from `build.gradle`; fail release builds without `keystore.properties` | S | Done in 2.4: no fallback key or password; without `keystore.properties` a release is unsigned; an upload-key build without `ads.properties` stops |
| R12 | CI: a GitHub Actions workflow for the JS suite, `./gradlew test lint` and an unsigned release build | M | Done in 2.4: `.github/workflows/ci.yml`. Headless WebGL limits still apply (see R2) |
| R13 | Split the largest modules (`nbedit.js`, `studio.js`, `app.js`) along existing seams, only under tests | L | Pure maintainability |

## P3 — vision

| ID | Item | Notes |
|---|---|---|
| R14 | Optional end-to-end encrypted sync (user's own Google Drive or WebDAV first, never a forced account) | Competitors lose trust on sync; do it last and do it right |
| R15 | Databases (table, board, calendar views over notebook pages with properties) | Needs a data-model RFC; keep the single-file notebook format |
| R16 | Pagae Plus: one-time purchase (no ads, more Efai credits, sync) plus an education price | Validate demand with the tip jar's numbers first |
| R17 | Voice notes → text, meeting mode | On-device speech first; cloud only with consent |

## 30 / 60 / 90 days

- **30 days (2.3):** R1 version history · R6 callout · R7 HTML export · R3 page fixes live (owner deploys) · R4 listing texts · R2 test baseline · Search Console set up by the owner.
- **60 days (2.4):** R5 Efai guard rails · R7 DOCX · R9 drag reorder · R10 data-safety copy · R12 CI · brand domain decision.
- **90 days (2.5):** R8 ask-my-library · R6 toggle and math · first blog articles (topics below) · Play listing experiment results → category decision · R16 pricing study.

## Content plan (search intent → page)

Each article must show real Pagae screens and teach something on its own, not just sell. EN and TR versions, each its own URL with `hreflang`.

1. *How to study a PDF textbook on your phone (and actually remember it)*: highlight → note → flashcards loop.
2. *Taking notes from a PDF without losing the page*: the "Add to my notes" page-link workflow.
3. *AI that cites its sources: how to check an AI study answer*: page citations, and why they matter.
4. *Digital vs paper notebook for university: an honest comparison.*
5. *Scanning lecture handouts into searchable PDFs.*
6. *Best free PDF readers for students in 2027*: an honest roundup that includes Pagae, with its limits.

## Sources used for competitor claims

- Goodnotes Android reviews and complaint analyses: [Play listing](https://play.google.com/store/apps/details?id=com.goodnotes.android.app), [appimp: note-taking complaints](https://appimp.app/markets/note-taking-apps), [appimp: handwriting apps](https://appimp.app/markets/handwriting-notes-app), [Kastoro](https://kastoro.ai/blog/goodnotes-alternatives/)
- Notability on Android: [Wikipedia](https://en.wikipedia.org/wiki/Notability_(application))
- PDF readers and ads: [bestappsforandroid](https://bestappsforandroid.com/best-pdf-reader-apps-for-android/), [Moon+ Reader listing](https://play.google.com/store/apps/details?id=com.flyersoft.moonreader), [Lectern](https://lecternreader.app/blog/ebook-reader-without-subscription-android)
- NotebookLM vs ChatGPT: [Tom's Guide](https://www.tomsguide.com/ai/chatgpt/i-tested-chatgpt-study-mode-vs-notebooklm-heres-which-one-came-out-on-top), [glasp](https://glasp.co/articles/notebooklm-vs-chatgpt-for-studying)
- Groq prices: [Groq blog](https://groq.com/blog/day-zero-support-for-openai-open-models), [PricingSaaS](https://pricingsaas.com/news/article/groq-raised-gpt-oss-120b-and-20b-token-prices)
- Name collisions: [Pagaê on Play](https://play.google.com/store/apps/details?id=br.com.premier.pagae), [Paga](https://apps.apple.com/us/app/paga/id1362357426)
