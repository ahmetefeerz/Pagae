# Efai — improvements in 2.5

Status labels: **Tested** = automated test ran and passed · **Implemented, not tested on a device** · **Planned** · **Already present**.

| Improvement | Where | Status |
|---|---|---|
| "This page" also sends the end of the previous page and the start of the next one (about 700 characters each), marked `(context only)`. The page itself keeps most of the 8,500-character budget. | `chat.js` `ctxParts` | Tested (`28_v25.js`) |
| The system prompt explains context-only parts. If a task is ambiguous, the answer states in one line how it was read. | `chat.js` `CTX_SYSTEM` | Tested (the prompt content) |
| Context actions (Explain, Simplify, Quiz…) send the last complete question and answer, so follow-ups know what they refer to. Only a full user/assistant pair is sent, which both Groq and Claude accept. | `chat.js` `askCtx` | Tested |
| Efai speed on this phone: the last 100 calls (time to first text, total time, characters in and out, ok/failed, model) are kept in `localStorage` only. Settings → Efai shows "usually X s, slowest Y s, first words after Z s" with a Clear button. Question text is never stored. | `efai.js` `usage`, `app.js`, `index.html` | Tested |
| Failed calls are recorded as failed; user cancels (abort) are not recorded. | `efai.js` `groqChat` | Tested |
| The text is in all 12 languages. | `web/js/i18n/*` | Tested |
| Spaced repetition, weak-topic first, exam mode | `study_core.js` | Already present (Leitner, 7 boxes) |
| Page citations that only link to pages actually sent | `chat.js` | Already present |
| Streaming answers | `efai.js` / proxy | Already present |
| In-reader access without Settings (top-bar Efai, floating Ask button, selection → Ask Efai) | `index.html` | Already present |

Nothing was removed. The proxy, the credit system and the native Efai screen are unchanged.

## Measurements

Latency now gets recorded on users' phones and stays there. **No live-model latency was measured in this round.** The automated tests use a stubbed proxy, so their timings say nothing about Groq.

## Planned (not done)

1. Library-wide questions across all books (PRODUCT_AUDIT F11), using the existing per-book BM25 indexes.
2. An evaluation set of about 20 questions with known pages, run by hand against the live proxy to compare 20B and 120B for faithfulness and citation accuracy.
3. One shared prompt definition for the web and native Efai clients.
4. Optional embedding search for paraphrased questions, only if it can run on the device without a large download.
