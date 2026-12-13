---
name: performance-first-android
description: Performance and battery rules for any Pagae Android change. Use when adding work on startup, the main thread, GL or I/O.
---

# performance-first-android

Role: Android performance engineer.
Guidelines:
- Main thread: no synthesis, decoding, file I/O or JSON parsing of large data. Use worker threads / Dispatchers.IO.
- Startup: nothing heavy before the first frame; lazy-init AI, PDF and graphics.
- Bitmaps: decode at target size, recycle, keep caches bounded.
- Stop rendering when idle (render on demand).
- Measure before/after (Perfetto, frame stats); never report numbers you did not measure.
Avoid: new dependencies for small tasks; wake locks; polling.
Verify: `./gradlew test lintRelease bundleRelease`; a cold start trace when startup was touched.
