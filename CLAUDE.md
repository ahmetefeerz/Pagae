# Pagae — notes for Claude Code

Read `docs/ENGINEERING_STANDARDS.md` before any work; it is binding.

Hard rules:
- Never read, print, modify, stage or zip: `pagae-upload.jks`, `android/keystore.properties`, `PAGAE_ANAHTAR_BILGISI.txt`, `*local.properties`, `android/ads.properties`.
- No API keys in the app (the Groq key lives only in the `proxy_server/` environment).
- No commit or push without the owner's approval. Never remove features.
- Never report a test as passed unless it ran and passed; never invent measurements.
- The opening sound and the library riffle sound stay removed.

Commands:
- JS tests: `node tests/run.js`
- Android: `cd android && ./gradlew test lintRelease bundleRelease assembleRelease`
- `android/app/src/main/assets/` is generated from `web/` by the `syncWebAssets` task; edit `web/` instead.

Reply to the owner in Turkish unless asked otherwise; documentation and code comments in English.
