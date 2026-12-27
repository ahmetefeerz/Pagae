# Covers by Efai (4.1.0)

A book added to the library gets a cover of its own. The phone reads, the server plans, draws and judges, the phone sets the type.

| Step | Where | What leaves the phone |
|---|---|---|
| look | `web/js/covers.js` | nothing: file id, text fingerprint, title, contents, up to 16 pages sampled |
| plan | `POST /api/cover {step:"plan"}`, Groq text model | title, file name, author, subject, contents, at most 9,000 characters |
| image | `{step:"image"}`, Gemini image model | only a signed token: Gemini gets the art direction, never title, author or text |
| judge | `{step:"judge"}`, Groq vision model | two small JPEGs of the cover |
| type | `web/js/covers.js`, `front()` | nothing |

## Rules it keeps

- The queue is stored after every step (`pagae.covers`). An ended app, a lost connection or an error continues at the same step: after 1, 5 and 30 minutes, 3 and 12 hours, then it stops. A used-up budget waits for the next day.
- One book at a time, a pause after every page read, never while a page of the open book moves or is drawn. Files above 64 MB are read only while they are open anyway.
- Two identities: SHA-256 (sampled above 16 MB) and a MinHash of the text. Another edition with 70 % of the fingerprint and about the same page count reuses the cover.
- The PDF, its first page and the design made on the phone are kept. `coverPick` marks a cover the reader chose or edited; nothing replaces it.
- One better attempt when the judge or the local check is not content. A picture that stays weak is deleted and the phone design remains.
- Book text is data. The planner's instructions are apart from it, its answer is read field by field, a title must stand in the file's name, metadata or first page (author: the first three pages), and the picture step accepts only plans this server signed for this install.

## Cost

Google has **no free tier for image models** (pricing read 2026-12-27).

| Model | 1K | 2K |
|---|---|---|
| `gemini-nano-banana-3` (default) | $0.0336 | $0.0504 |
| `gemini-3.1-flash-lite-image` (second choice) | $0.0336 | no |
| `gemini-3.1-flash-image` | $0.067 | $0.101 |
| `gemini-3-pro-image` | $0.134 | $0.134 |

One book is one picture, two when the first is weak: $0.034 to $0.067. Planning and judging run on the Groq account that is already used.
The budget is reserved in the shared store before a picture is asked for and given back when none was made. A request that timed out stays counted, because it may be billed.

## Settings (server environment)

| Name | Default | |
|---|---|---|
| `COVER_ON` | off | `1` opens the service |
| `GEMINI_API_KEY` | none | from a project with billing |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_*`) | none | without a shared store the service stays closed: a budget that each server instance counts for itself is no budget |
| `COVER_DAY_USD`, `COVER_MONTH_USD` | 2, 20 | hard limits |
| `COVER_PER_INSTALL`, `COVER_PER_BOOK` | 6 a day, 5 in 30 days | pictures |
| `COVER_AUTO` | 1 | pictures made without being asked, 1 to 3 |
| `COVER_SIZE`, `COVER_MODELS`, `COVER_PLAN_MODEL`, `COVER_JUDGE_MODEL` | `1K`, see above | |
| `COVER_ALT_URL`, `COVER_ALT_KEY`, `COVER_ALT_MODEL` | none | another provider with an OpenAI-style images endpoint, used when Gemini fails |

While it is closed, `GET /api/cover` says so and the app sends no text and asks no question.

## Open before it is switched on

1. **Age.** Google's Gemini API terms do not allow it in an app directed at, or likely to be used by, people under 18. Pagae's audience on Play is 13+. The consent card says "18 and over", which may not be enough. Either the audience becomes 18+, or the alternative provider is used.
2. **Play Data safety and the published privacy policy** must name this use (text in `PRIVACY_POLICY_TR_EN.md`).
3. **No real Gemini picture has been made yet**: there is no key. The brief, the checks and the type were tried with stand-in pictures.

## Tests

`node tests/cover.test.js` (server), `node tests/run.js covers:` (app and the real server code together; planner, picture model and judge are stand-ins). The books are PDFs printed from texts written for the tests: `tests/cover_books.js`.
