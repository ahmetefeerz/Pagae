<div align="center">

<img src="docs/brand/icon_512.png" width="112" alt="Pagae app icon">

# Pagae

### Your PDFs become books you can hold.

A PDF, EPUB, comic and Office reader for Android that renders documents as a real **3D book** and pairs it with a notebook, a document scanner, a cover studio and **Efai**, an AI study assistant that shows the page behind every answer.

[![Google Play](https://img.shields.io/badge/Google_Play-Live-34A853?logo=googleplay&logoColor=white)](https://play.google.com/store/apps/details?id=com.ahmetefe.pagae)
![Version](https://img.shields.io/badge/version-5.0.0_(100)-6E56CF)
![Android](https://img.shields.io/badge/Android-7.0%2B_·_target_SDK_36-3DDC84?logo=android&logoColor=white)
![Kotlin](https://img.shields.io/badge/Kotlin-Compose_·_Room-7F52FF?logo=kotlin&logoColor=white)
![WebGL2](https://img.shields.io/badge/WebGL_2-custom_page_renderer-990000?logo=webgl&logoColor=white)
![Languages](https://img.shields.io/badge/UI-13_languages-0EA5E9)

<br>

<img src="web/img/tour/book.webp" width="200" alt="3D book mode with a designed cover">&nbsp;
<img src="web/img/tour/notes.webp" width="200" alt="Pen and highlighter directly on the 3D page">&nbsp;
<img src="web/img/tour/efai.webp" width="200" alt="Efai answers with page citations">&nbsp;
<img src="web/img/tour/study.webp" width="200" alt="Study mode">

</div>

---

## What makes Pagae different

Most mobile readers show a PDF as a flat scrolling image. Pagae is built on the opposite idea: **reading should feel like a book, and studying should happen inside it.**

| | Typical reader | Pagae |
|---|---|---|
| **Page** | Flat scroll or a 2D slide | A real-time **WebGL 2 book**: grab a corner, the page curls with light and shadow; two-page spread in landscape |
| **Notes** | Annotations in a separate layer or app | Pen, highlighter and sticky notes **on the 3D page**, plus a full notebook. Quote a passage with **"Add to my notes"** and it links back to the page it came from |
| **AI** | A chat box that sends the whole file | **Efai** sends only the pages you choose, **cites the page** each answer came from, and always shows a preview before anything changes your notes |
| **Covers** | Whatever the file has | **Book Studio** designs a cover **on the phone**, with no image model and no upload. The original cover is never deleted |
| **Privacy** | Account, cloud sync, trackers | Reading needs no account (one is optional, for the community and chat sync). Book files stay on the device. The API key lives only on the server, never in the app |

### Engineering highlights
- **Custom page renderer.** A purpose-built WebGL 2 page-curl engine (`web/js/engine.js`, `shaders.js`, `gfx.js`) with Lite / Auto / High / Ultra graphics presets, so page turns stay smooth on older phones.
- **Hybrid architecture with a measured migration path.** The UI runs as web code in an Android WebView. Performance-critical work is moving into native Kotlin: PDF text with positions through PdfBox, Room for the library, CameraX plus native multi-threaded Tesseract for OCR, and Compose screens. Each moved part is checked against the JavaScript engine's own output with **golden-file tests** (`tools/export_*_golden.js` → `android/app/src/test`).
- **Abuse-resistant AI proxy.** Efai calls go through a small serverless proxy (`proxy_server/`). It checks the request origin, rate-limits per install, per IP and per day, enforces a global daily budget, allows only listed models, caps request size and refunds credits when a model call fails. The app holds no secret.
- **Crash-safe notebook.** Unsaved edits are written to a local journal within 250 ms and restored after a crash (see [`docs/DECISIONS.md`](docs/DECISIONS.md)).
- **Survives bad input.** Corrupt, encrypted, zero-byte and 40-page PDFs, broken EPUBs, and Office files are part of the test fixtures.

## Features

<details open>
<summary><b>Reading</b></summary>

- 3D Book Mode with realistic page curl, two-page spread in landscape, room themes and custom colours
- Classic viewer with search, table of contents, bookmarks and reading-position restore
- EPUB: text size, line spacing, margins, typefaces, sepia and night paper
- Word, Excel and PowerPoint: open, edit, and read them as a book
- Comics (CBZ) and photo albums; read-aloud (TTS)
</details>

<details>
<summary><b>Notes and Notebook 2.0</b></summary>

- Pen, pencil, highlighter, eraser, shapes, stamps, sticky notes, Cornell notes; undo and redo
- Rich-text notebook: selection toolbar, 6 colours, sans, serif and mono typefaces, 15 templates
- "Add to my notes" while reading: quotes go into the book's notebook with a tappable **Page N** link
- Crash-safe autosave journal
</details>

<details>
<summary><b>Study and Efai</b></summary>

- Questions, flashcards and exams generated from your book, with spaced repetition and progress tracking
- Efai: explain, simplify, summarise, analyse, ask about a page, a section or a page range. Answers cite their pages
- Efai note assistant: summaries, key points, quiz questions, flashcards, study plans. It **previews first** and tells you exactly how many characters will be sent
- "On-device only" mode turns every network AI feature off
</details>

<details>
<summary><b>Scanner, Book Studio and library</b></summary>

- Camera or gallery scanning, corner adjustment, paper sizes from A4 to receipts, OCR to searchable PDF (Turkish and English)
- Save scans to the Pagae library, the phone's Downloads/Pagae folder or a folder you pick
- Book Studio: front, back and spine editor with palettes, contrast check, 4 typefaces, photos, and a natural-language design assistant (TR/EN) with undo, redo and history
- Library with a "To read" list, designed covers marked ✦, and an original-cover toggle
- 13 UI languages: EN, TR, DE, FR, ES, PT, IT, RU, AR, ZH, JA, KO, HI
</details>

## Architecture

```mermaid
flowchart LR
  subgraph Device["Android device"]
    direction TB
    UI["Web UI · web/<br/>HTML/CSS/JS modules"]
    GL["WebGL 2 book renderer<br/>engine.js · shaders.js"]
    Bridge{{"JS ↔ Kotlin bridge<br/>LumenNative · PagaePdf"}}
    K["Kotlin shell · android/<br/>PdfBox · CameraX · Tesseract<br/>Room · Compose · Billing"]
    S[("Local storage<br/>IndexedDB · Room · files")]
    UI --- GL
    UI <--> Bridge <--> K
    UI --> S
    K --> S
  end
  UI -- "only the pages the user picks" --> P["Efai proxy · proxy_server/<br/>Vercel serverless<br/>origin check · rate limits · model allowlist"]
  P -- "server-side key" --> G["Groq API"]
```

Web assets are copied into the APK at build time by the `syncWebAssets` Gradle task (`android/app/src/main/assets/` is generated and not in git). Local files are served through `WebViewAssetLoader`.

## Repository layout

| Path | Contents |
|---|---|
| `web/` | The app UI and reader engine (`js/`, `css/`, `i18n/`, vendored libraries in `vendor/`) |
| `android/` | Gradle project: Kotlin shell, native PDF, OCR, scanner, Room, Compose screens, unit and instrumented tests |
| `proxy_server/` | Efai serverless proxy (Vercel) |
| `tests/` | Playwright regression suite (`suites/`), fixtures, benchmarks, proxy unit tests |
| `tools/` | Golden-file exporters, shader and fixture generators, native string tables |
| `store/` | Play listing text in 13 languages, screenshot generator, generated sample books |
| `docs/` | Decisions, quality report, privacy policy, engineering standards, Turkish guides (`docs/tr/`) |

## Building and testing

**Requirements:** JDK 17+, Android SDK (compileSdk 36), Node.js 18+ for the web test suite.

```bash
# Web regression suite (headless Chromium, 360×640 phone viewport)
npm install --no-save playwright && npx playwright install chromium
node tests/run.js

# Android: unit tests, lint and release builds
cd android
./gradlew test lintRelease bundleRelease assembleRelease
```

Release signing reads `android/keystore.properties`, and real AdMob IDs come from `android/ads.properties`. Neither file is in the repository. Without `ads.properties` the build uses Google's public **test** ad IDs, so a build from this repository can never show real ads. Store signing is described in [`docs/tr/PLAY_STORE_GUIDE_TR.md`](docs/tr/PLAY_STORE_GUIDE_TR.md).

The Efai proxy needs `GROQ_API_KEY` set in the Vercel project's environment (see [`proxy_server/.env.example`](proxy_server/.env.example)). It is never placed in the app.

## Quality

Last recorded gate for 2.2.0 ([`docs/QUALITY_REPORT.md`](docs/QUALITY_REPORT.md)):

- `node tests/run.js` → **112 passed, 0 failed**
- `./gradlew test lintRelease bundleRelease assembleRelease` → **exit 0**, no fatal lint errors
- i18n: 0 missing keys across 13 languages
- Secret scan: no API keys in the APK, the AAB or the sources

The report also lists what was **not** tested: no physical-device run and no screen-reader pass for this release.

## Privacy

Reading needs no account. Books, notes and progress stay on the device; an optional account adds the community and an opt-in, encrypted copy of Efai chats. Network AI features run only when the user asks, send only the selected text, and can be switched off entirely. Full policy: [`docs/PRIVACY_POLICY_TR_EN.md`](docs/PRIVACY_POLICY_TR_EN.md).

## License

**Copyright © 2026 Ahmet Efe Erzurum. All rights reserved.** The source is published for reading and portfolio purposes; it is not open source. See [`LICENSE`](LICENSE). Third-party components keep their own licenses: see [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

---

<div align="center">

Designed and built by **Ahmet Efe Erzurum** · [efeerzurum.com.tr](https://efeerzurum.com.tr) · [LinkedIn](https://www.linkedin.com/in/ahmetefeerzurum)

<sub>🇹🇷 Pagae; PDF, EPUB ve Office dosyalarını gerçek bir 3D kitap gibi açan, not defteri, belge tarayıcı, kapak stüdyosu ve sayfa kaynaklı yanıt veren yapay zekâ çalışma asistanı Efai'yi bir araya getiren bir Android okuyucusudur.</sub>

</div>
