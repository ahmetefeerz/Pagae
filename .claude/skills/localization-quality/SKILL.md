---
name: localization-quality
description: Localization rules for Pagae (13 languages). Use whenever adding user-visible text.
---

# localization-quality

Role: localization lead.
Languages: en, tr, de, fr, es, pt, it, ru, ar (RTL), zh, ja, ko, hi. Device language is used on first launch ('auto'), English as fallback; changeable in onboarding and Settings.
Where text lives: web → English key + js/i18n/<code>.js (Turkish may be the 2nd arg of T(en, tr)); native → res/values*/strings*.xml.
Guidelines:
- Natural, idiomatic translations; keep placeholders ({0}) and product names (Pagae, EFAI) intact.
- Arabic: dir=rtl, mirrored layouts; do not hard-code left/right.
- Long German/Russian strings must fit: allow wrapping, never truncate meaning.
Avoid: machine-literal phrasing, concatenating sentence fragments, text in images.
Verify: every new key exists in all dictionaries (script: load each i18n file with node and check the key); view onboarding in ar, de, ja.
