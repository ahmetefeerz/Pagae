# `.pagae`: security and performance, 4.0.0 (88)

State of 2026-12-27. Only what ran is listed; what did not is at the end.

## Security

| Threat | What happens | Proved by |
|---|---|---|
| Code in a file (script, event, `javascript:`) | there is nowhere to put it: every field is read by name, text is drawn as text, SVG is rebuilt from a list of allowed elements | `tests/suites/40_pagae_format.js`, files in `tests/fixtures/pagae` |
| Outside requests | none while a document is open; a link asks first | the same suite watches every request |
| ZIP bomb, forged sizes | parts are counted while unpacking, for `.pagae` and for imported DOCX and PPTX | "sizes a ZIP claims are not believed" |
| Path tricks, duplicate names | refused | fixtures |
| Media of another type | first bytes checked, dropped and listed | fixtures |
| Exported web page | opens with no network; its policy names its scripts by SHA-256 | `43_pagae_exchange.js` |
| Orders from Efai | only defined operations, checked like a file, shown before they count, undo | `44_pagae_ai.js` |
| App ended while editing | words and new media come back | suite 40 and 42; on the emulator, ended 0.9 s after an edit |
| Full storage | the good file stays, unsaved changes are kept | suite 40 |
| Damaged text part | the newest earlier version opens, the file is left as it is | suite 40 |

Two independent reviews of the code were made before release. They found 22 points; the real ones are fixed and listed in `UX_AUDIT_4.0.md`.
Kept on purpose: Pagae is offered for every ZIP file, because some file managers call comics (CBZ) that.

## Figures from Efai

A language model makes numbers up when a page layout asks for one. In a trial lesson it claimed that 70 % of the absorbed light ends up in glucose.
Charts and big numbers are therefore only offered to it when it works from a text you give, and its notes carry no figures. Facts can still be
wrong: the maker says so, and the sample lesson was corrected by hand (`tools/samples/docs/lesson.js` lists the changes).

## Performance

Measured on an empty Android 16 emulator (x86-64), release-signed packages, app stopped before every cold start. Two rounds of six cold
starts for each version; the emulator was still settling in the first round of 3.1.0, so the second round is the fair comparison.

| | 3.1.0 (87) | 4.0.0 (88) |
|---|---|---|
| Cold start, median, second round | 731 ms | 734 ms |
| Cold start, median, first round | 1,934 ms (just after boot) | 717 ms |
| Memory after start (PSS), two rounds | 107 and 121 MB | 119 and 121 MB |
| Signed APK | 55.5 MB | 60.3 MB |
| AAB | 47.9 MB | 52.7 MB |

So the new format costs no start time and no memory until a document is opened; the packages grew by 5.2 MB, most of it the ten samples.

In Chromium on a PC (software drawing): a 300-page document opens in 10 to 13 ms and saves in 13 to 17 ms. Playing the anatomy sample the
median frame is 16.7 ms (95 % under 16.8 ms) with one 550 ms hitch while the 3D model is first read; the black hole sample's worst frame is
50 ms. After the app is ended during work, the last edit is back within 0.9 s of typing.

## Not tested

- A physical phone. Everything above ran on an Android 16 emulator (x86-64) and in Chromium on a PC.
- Microsoft Office. Exports were opened with LibreOffice; slide animations were checked in the file, not watched in PowerPoint.
- Hours of continuous use, battery and heat.
