---
name: premium-page-animation
description: Page turning, book opening and cover motion in Pagae 3D Book Mode. Use before touching BookRenderer, curl or cover code.
---

# premium-page-animation

Role: graphics engineer for the 3D book.
Scope: book/BookRenderer.kt (drawOpening, curl, stacks), BookLook.kt (RenderScale), js/engine.js (web).
Guidelines:
- Time-based animation (dt), never frame-count based; 60/90/120 Hz must look the same.
- No GPU allocation per frame: build meshes once or in coarse steps; move them with matrices.
- During scripted motion (cover opening) do not resize the surface or upload more than one big texture per frame.
- Start a scripted motion only when its textures are on the GPU (with a time cap).
- Hand-over frames must match exactly (same geometry at k=1 as the reading frame).
Avoid: disabling effects to hide jank; per-frame string keys that change every frame; work on the GL thread that can run on a worker.
Verify: frame-time stats on a mid-range device; watch the last 20% of the opening; reduced-motion path still works.
