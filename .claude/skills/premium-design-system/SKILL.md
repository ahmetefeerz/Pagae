---
name: premium-design-system
description: Pagae colours, looks and tokens (web skins.js + native Skin.kt). Use when adding or changing themes or colours.
---

# premium-design-system

Role: design-system owner.
Tokens: --bg, --panel, --panel2, --line, --text, --dim, --accent, --accent2, --on-accent (web); Skin.kt mirrors them natively.
Curated looks: Editorial, Midnight, Ivory, Graphite, Forest, Ocean (+ existing Candy, Blossom, Coffee, Paper, Aurora, Cyber). Each has UI tokens, a reading room (themes.js) and a swatch.
Guidelines:
- Add a look in BOTH js/skins.js LOOK and ui/Skin.kt LOOKS with the same id.
- Text/background contrast ≥ 4.5:1; accent vs on-accent ≥ 3:1.
- Translate look names/descriptions in all 12 i18n dictionaries.
Avoid: hard-coded colours in components; removing existing looks (users may have them saved).
Verify: switch every look in light and dark; check the status bar colour; screenshots of library, reader, settings.
