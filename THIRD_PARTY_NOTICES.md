# Third-party notices

Pagae's own code is proprietary (see `LICENSE`). The components below are included or used under their own licenses, which continue to apply to them.

## Bundled in `web/vendor/`

| Component | Version | License |
|---|---|---|
| PDF.js (`pdf.min.mjs`, `pdf.worker.min.mjs`), Mozilla Foundation | see file header | Apache-2.0 |
| pdf-lib (`pdf-lib.min.js`) | see file header | MIT; contains tslib, Apache-2.0 |
| JSZip (`jszip.min.js`) | 3.10.1 | MIT or GPL-3.0 (used under MIT) |
| fontkit (`fontkit.umd.min.js`) | see file header | MIT |
| mammoth.js (`mammoth.browser.min.js`) | see file header | BSD-2-Clause (`mammoth.LICENSE.txt`) |
| tesseract.js and tesseract.js-core (`ocr/`) | see file headers | Apache-2.0 (`ocr/LICENSE-*.txt`) |
| Tesseract trained data (`ocr/lang/eng`, `tur`) | tessdata | Apache-2.0 |
| Liberation fonts (`fonts/Liberation*`) | 2.x | SIL Open Font License 1.1 |
| DejaVu Sans (`fonts/DejaVuSans.ttf`) | | Bitstream Vera / DejaVu free license |

Bundled in `web/js/pgd/map.js`: the coastline of Natural Earth 1:110m land (public domain), taken from world-atlas 2.0.2 (ISC, Copyright 2013-2019 Michael Bostock).

## Android dependencies (`android/app/build.gradle`)

| Component | License |
|---|---|
| AndroidX (WebKit, Compose, Activity, Fragment, Core, Room, CameraX, ProfileInstaller, Test) | Apache-2.0 |
| Kotlin, KSP | Apache-2.0 |
| PdfBox-Android (com.tom-roush) | Apache-2.0 |
| Tesseract4Android (adaptech-cz) | Apache-2.0 |
| Google Mobile Ads SDK, User Messaging Platform, Play Billing Library | Google APIs Terms of Service (proprietary) |
| JUnit 4 (tests only) | EPL-1.0 |
| org.json (tests only) | Public domain (JSON License variant) |

## Content

- The two musical beds in `web/assets/efai/sound/` were generated for Pagae on the developer's own computer with ACE-Step 1.5 (code and the `acestep-v15-turbo` weights are MIT licensed, Copyright (c) 2026 ACEStep). The model itself is not part of the app. Prompts, seeds and settings are in `docs/v5.2/PAGAE_5_2_FINAL_REPORT_TR.md`. All other sounds are synthesised on the phone.
- Sample books in `store/sample_books/` and test fixtures in `tests/fixtures/` were generated for this project (with ReportLab or the scripts `store/make_sample_epub.py` and `tools/make_*_fixtures.py`) for screenshots and tests.
- App icon and brand artwork (`docs/brand/`) are original and are not licensed for reuse.
