# Efai — analysis (Pagae 2.5)

This review is based on the source: `web/js/chat.js`, `web/js/efai.js`, `web/js/study*.js`, `android/.../efai/*`, `ui/EfaiActivity.kt`, `proxy_server/api/*`.
It records what Efai does today, where it is weak, and what 2.5 changed.
Results for answer quality with a live model were **not measured** in this round. Every automated test uses a stubbed proxy.

## How it works

| # | Area | What the code does | Assessment |
|---|---|---|---|
| 1 | Architecture | The reader runs Efai in the WebView (`chat.js`, `efai.js`). The native Efai screen (`EfaiActivity`, Compose) has its own client (`EfaiClient`/`EfaiSession`). Both call one proxy (`proxy_server/api/chat.js`, Vercel). | Good separation. The proxy holds the Groq key; the APK has none. |
| 2 | Models | Text: `openai/gpt-oss-20b` (default) and `gpt-oss-120b`, both allow-listed on the server. Vision: `qwen/qwen3.8-27b`, from an env var. Claude only with the user's own key. | The allow-list is enforced server-side, so a client cannot pick a costly model. |
| 3 | Contexts | Selection, this page, a page range, a chapter from the PDF outline (at most 30 pages), the whole document (retrieval), and several books (`multidoc`). | Broad coverage. The active context is shown as chips. |
| 4 | Retrieval | On-device BM25 over passages of about 900 characters (`DocIndex`). Language detection; Turkish words reduced to a 5-letter prefix; accents folded. If nothing matches, the model writes search keywords. | Works offline and costs nothing. There is no semantic (embedding) search, so paraphrases rely on the keyword-expansion call. |
| 5 | Budget | At most 8,500 characters of book text per question (about 2,200 tokens). The proxy caps 30,000 characters and 40 messages. | Fits the free tier. Long chapters are cut to their first 30 pages, and the user is told. |
| 6 | Citations | Answers cite `[p.N]`. Only pages that were actually sent become tappable links; cited numbers are filtered against that set. | Strong defence against invented page numbers. |
| 7 | Grounding | The system prompt says to use only the given text, never cite pages that were not given, and to put outside knowledge on a line marked "Outside the document". | Good. The model may still paraphrase loosely; no automated faithfulness check exists. |
| 8 | Streaming | Server-sent events relayed by the proxy, shown live through `onDelta`. | Works for text. Vision answers also stream. |
| 9 | Conversation memory | Per-book history (last 30 messages) in local storage. Whole-book Q&A sent the last 4 turns; **context actions sent none before 2.5**. | Fixed in 2.5: context actions now send the last complete question and answer, so "shorter" or "another example" has a referent. |
| 10 | Page boundaries | "This page" sent only the page. A sentence or formula that starts on the previous page was cut. | Fixed in 2.5: the end of the previous page and the start of the next one go along, about 700 characters each, marked "(context only)". |
| 11 | Scanned pages | A page without a text layer automatically switches to the vision model. | Good fallback. |
| 12 | Offline mode | The "On device" mode gives an extractive summary (sentence scoring) and shows the passages it would have sent. | Honest: the UI says it cannot write answers. |
| 13 | Consent | A one-time consent sheet appears before anything leaves the phone. Declining keeps Efai on the device. | Covered by the tests in `02_faz1.js`. |
| 14 | Cost control | Credits: one action costs one question; failed calls are refunded; at most 12 calls per action. Per-install, per-IP and per-day limits; a global daily budget. | Solid. Risk F10 from `PRODUCT_AUDIT.md` (a cost spike during a traffic peak) is bounded by `DAILY_LIMIT`. |
| 15 | Error handling | 402, 429 (per minute / per phone / global), 413, 401/403/502 and offline each map to a clear message. Retry is the user's choice; drafts are kept. | Good. |
| 16 | Study system | `study_core.js`: generated questions are validated against quotes from the text (`quoteOK`). Leitner spaced repetition (boxes 0–6: 0, 1, 3, 7, 16, 35, 80 days); weak topics come first; exam mode; per-topic mastery. | Already adaptive. No rewrite needed in 2.5. |
| 17 | Answer language | Its own setting: same as the question, same as the app, or one of 14 languages. | Good. Language detection covers Turkish and English; others fall back to "same as the question". |
| 18 | Prompt injection | Document text goes into the user message. Efai has no tools and takes no actions, so injected text can only change the answer, not the app or data. | Low impact. Not filtered; acceptable for a reader. |
| 19 | Observability | Before 2.5 nothing measured latency or size, except a token estimate in the Q&A footer. | Added in 2.5: the last 100 calls are kept **on the phone only** (time to first text, total time, characters in and out, ok/failed; never the question text). Settings → Efai shows the median and the slowest. |
| 20 | Gaps (not done) | No library-wide question across all books (F11). No embedding search. No evaluation set with a live model. The native and web Efai clients duplicate some prompt logic. | Planned; see the end of `EFAI_IMPROVEMENTS.md`. |

## Risks

- **Quality cannot be proven offline.** The tests check what is sent and how answers are shown, not whether the answers are right. A small set of benchmark questions run against the live proxy would close this gap. It costs credits, so it is planned rather than automated.
- **Duplication.** Web and native Efai build prompts separately. A change to grounding rules has to be made in both places.
