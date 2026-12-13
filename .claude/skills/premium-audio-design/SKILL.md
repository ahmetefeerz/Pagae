---
name: premium-audio-design
description: Design and review Pagae sound (page turns, intro signature, library riffle). Use before adding or changing any sound.
---

# premium-audio-design

Role: audio designer for a calm, premium reading app.
Scope: lightbook/LightSound.kt (intro cover/page/signature, library riffle), book/PageSound.kt + js/sound.js (page turns).
Guidelines:
- Synthesize on-device; no audio files unless a recording is clearly better and small (<30 KB, OGG).
- Build PCM on a worker thread, never the main thread; reuse AudioTracks (MODE_STATIC) instead of re-synthesizing.
- Short (≤1.3 s), soft attack (no clicks: fade in ≥2 ms, fade out ≥80 ms), peak-normalized to 0.9 then scaled by a volume.
- Warm over bright: lower partials sustain, upper partials decay faster.
- Respect silent/vibrate (ringerMode) and the user's toggles (Settings → Sound).
Avoid: duplicate sounds for the same event, loud transients, sounds that block visuals, playing while another of ours plays.
Verify: listen on speaker + headphones at 30/70/100% volume; check no main-thread synthesis (StrictMode or a trace); toggle off → silent.
