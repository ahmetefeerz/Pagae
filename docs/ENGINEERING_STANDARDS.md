# Pagae Engineering Standards

These are the permanent engineering rules for every change to Pagae: code, builds, tests, PDF and EPUB rendering, Book Mode, Efai, size and performance, security, Google Play releases, and reporting. They apply to people and to AI coding agents alike.

The short version: **Think. Inspect. Architect. Implement. Test. Profile. Optimize. Verify. Deliver.**

---

## 1. Engineering mindset
Before implementing anything:
1. Understand the existing architecture.
2. Read the relevant source. Never assume how existing code works.
3. Identify dependencies and side effects, and the app-wide impact.
4. List the regressions the change could cause.
5. Choose the simplest technically correct solution.
6. Implement incrementally, test, profile where relevant, and report.

Do not add a library when Android APIs or an existing dependency already solve the problem. Avoid unnecessary abstractions, duplicated logic, oversized classes and premature complexity.

## 2. Zero-regression policy
Existing behaviour is preserved. **Features are never removed** to make a change easier. Before changing a feature, find what depends on it; afterwards, verify those things still work. Areas that must not break: navigation, database migrations, PDF rendering, Book Mode, Efai, imports, Android sharing, localization, themes, reading progress, annotations and background work. Compiling is only the first check.

## 3. Build and test gate
Use the project's real Gradle configuration; check the task list instead of assuming tasks exist.

| Gate | Command |
|---|---|
| Web/JS test suite | `node tests/run.js` |
| Android unit tests | `./gradlew test` |
| Lint | `./gradlew lintRelease` |
| Release builds | `./gradlew bundleRelease assembleRelease` |

On a failure: find the root cause, decide whether the change caused it, fix it, rerun the affected tests, then rerun the full suite.

- Never hide, suppress or skip a failing test to get a green build.
- **Never report a test as passed if it was not run.** If device or emulator testing was not possible, say so.
- **Definition of Done:** implementation finished, relevant tests pass, build succeeds, no unresolved critical errors, existing behaviour preserved, performance impact considered, work documented.

## 4. APK/AAB size
Size is an engineering metric, but never at the cost of essential features.
- Ship the AAB and let Play optimize delivery (ABI, language, density splits).
- R8 code and resource shrinking on release, with narrow keep rules only. Validate the optimized release build, not just debug.
- Audit images, fonts, sounds, shaders and guides; remove duplicates; right-size compression.
- Every dependency must justify its size, native overhead and maintenance cost.
- Report per release: APK size, AAB size, largest contributors, delta vs the previous release. **Never invent a download size from the AAB file size**; use Play Console or bundle analysis numbers.

## 5. Low-level optimization
Optimize real binary and runtime characteristics (DEX, native libraries, resource tables, alignment, debug symbols, allocations, boxing, serialization). Never hand-edit compiled APK/AAB bytes, and never break signing, alignment or package metadata. Every low-level optimization must be measurable, reversible and validated.

## 6. Runtime performance
- **Startup:** minimal main-thread work; lazy-initialize Efai, PDF and graphics components.
- **Memory:** never load a whole PDF into RAM; bounded caches; release bitmaps and native resources; handle memory pressure.
- **CPU/GPU:** no needless redraws, idle rendering, repeated decoding or redundant queries.
- **Battery:** no unnecessary wake locks, sensors or background work; respect thermal state.

## 7. PDF and document engineering (core foundation)
- Render visible pages first with smart preloading; never render every page at full resolution.
- Smooth zoom and panning, fast navigation, correct reading-position restore.
- Must survive: very large, image-heavy, scanned, encrypted, corrupted and zero-byte files; cloud-backed content URIs; interrupted imports. **Unknown size is not the same as empty.** Original files are never modified.
- Improvements are measured (time to open, first-page latency, zoom response, memory), not claimed.

## 8. Graphics and 3D Book Mode
Keep the premium book experience; fix performance by optimizing the renderer, not by disabling what makes Pagae special. Watch mesh complexity, shaders, texture size, overdraw, draw calls and frame pacing. Animations must be frame-rate independent (60/90/120 Hz). Quality presets must reflect real differences.

## 9. Efai (AI assistant)
Efai must never slow or block the reader. Load AI components only when needed, cache reusable extraction, handle network errors and timeouts, respect consent. **No API keys or secrets in the app**: the Groq key lives only in the server-side proxy environment. Never claim a feature works offline unless it really does.

## 10. Google Play compliance
A local build is not proof of Play compliance. Before each production release, check current Play requirements and keep correct: application ID, versionCode/versionName, target SDK, signing, permissions (least privilege), Data safety, privacy policy, content rating, ads declarations. Release order: tests → lint → release build → inspect AAB (manifest, permissions, ABIs, version) → verify signing → test the release build on a device.

## 11. Security and privacy
Least-privilege permissions, safe content-URI and temp-file handling, no credentials in code or logs. Core reading stays local-first; any external AI processing is transparent and matches the privacy disclosures. No tracking without reviewing privacy and Play impact.

**Signing and secrets are never committed, zipped, printed or changed:** `pagae-upload.jks`, `android/keystore.properties`, `PAGAE_ANAHTAR_BILGISI.txt`, `*local.properties`, `android/ads.properties`. No commit or push without the owner's approval.

## 12. Data and storage
Versioned migrations with tests, no destructive migration without explicit approval, stable document IDs, safe annotation and progress storage. Originals stay separate from caches and generated files.

## 13. Code quality
Clear names, small cohesive functions, explicit error handling, testable logic, correct lifecycle handling. No dead code, leftover debug code, unexplained magic numbers, or placeholders presented as finished.

## 14. Automated quality gates
Where CI exists it enforces: tests, lint, release compilation, dependency checks, size reporting, manifest/permission inspection. A failed mandatory gate blocks a production release.

## 15. Size and performance budget
Keep a baseline (APK/AAB size, startup, first-page latency, frame time, memory, dependency count). Compare every significant release against it; if something grows or slows, find the cause and document whether it is justified.

## 16. Delivery report (end of every task)
1. Implementation Summary
2. Files Changed
3. Architecture Impact
4. Tests Executed (exact commands and real results)
5. Build Status
6. Performance Impact (measured only)
7. APK/AAB Impact
8. Google Play Compatibility
9. Known Limitations
10. Next Recommended Steps

## 17. Priority order
1. Data integrity and crash prevention
2. Core PDF reliability
3. Stability
4. Performance and memory
5. Security and privacy
6. Graphics quality
7. User experience
8. Size
9. Maintainability
10. New features

## 18. Product-specific standing rules
- The opening sound and the library "riffle" sound stay removed; do not bring them back.
- Every delivery is source zip + APK + AAB.
- The owner's personal email is never embedded in the app.
