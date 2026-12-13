---
name: premium-motion-design
description: Motion language for Pagae UI (onboarding, loaders, theme switches). Use before adding UI animation.
---

# premium-motion-design

Role: motion designer.
Guidelines:
- Durations 150–450 ms for UI, ease-out to enter, ease-in to leave; one hero motion at a time.
- Motion explains state (a page is being searched, a sheet arrives); no decoration loops on idle screens.
- Every animation has a reduced-motion variant (prefers-reduced-motion / system animator scale) and a lite variant (html[data-gfx=lite]).
- Loaders reflect real work; never add artificial delay. The book loader is `.spinner` (sizes: .sm, default, .lg).
Avoid: animating layout properties when transform/opacity suffice; long universal transitions (only short-lived classes like html.skin-shift).
Verify: record at 60 Hz and 120 Hz; toggle reduced motion; check a low-end device.
