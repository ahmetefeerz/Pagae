# Pagae Blender pipeline (experimental)

This is a Blender scene of the Pagae book on a desk: configurable desk materials, paper tones, cover materials, lighting, thickness and a page-turn animation.
Its first product result is **six desk themes in the app (2.5.0)**, baked from this scene.
Nothing in the app's renderer was replaced. The web WebGL book and the native Kotlin book are unchanged, and the eight original colour themes are still the default and the fallback.

Status labels: **Completed** · **Tested** · **Implemented, not tested on a device** · **Planned** · **Blocked**.

## 1. Tools and MCP

| Item | Result | Status |
|---|---|---|
| Blender 5.3.1 | `winget install BlenderFoundation.Blender` (official Blender Foundation package, GPL). `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`. Cycles GPU: RTX 4060 Laptop via OptiX. | Completed |
| MifBlender (`mifblender-mcp` 1.5.5, PyPI) | Source checked before install: github.com/mifsopo1/MifBlender. Licences: add-on MIT; server under its own free, non-OSI licence; companion book CC BY-NC-ND. It writes only to its temp folder, `run_python` is on by default, and it uses port 8792. Installed with `uvx mifblender-mcp@1.5.5 setup --yes --clients claude-code`. The add-on reported "add-on 1.5.5 enabled and verified". The automatic Claude Code registration failed (`claude` is not on PATH), so the server was added to `~/.claude.json` by hand (backup: `~/.claude.json.bak-before-blender-mcp`). | Completed |
| MifBlender verification | Over MCP (`mcp/mcp_smoke.py`): initialize answered "mifblender 1.5.5" with 3 tools (`find_tools`, `run_python`, `mif_call`, 741 tools on demand). It created a cube, a plane, a material and assignment, an area light and a camera, then rendered an EEVEE still in 4.68 s. All calls returned `ok: true`, and the image was inspected: `renders/mcp_test_mifblender.jpg`. | Tested |
| mcp-for-blender 2.5.2 (`ahujasid/blender-mcp`, GPL-3.0) | The PyPI `blender-mcp` 2.0.0 is only a wrapper, so the real package `mcp-for-blender==2.5.2` was pinned instead. Telemetry is off via `DISABLE_TELEMETRY=true`. The add-on is installed with `mcp/install_mcp_for_blender.py` and uses port 9876. | Completed |
| mcp-for-blender verification | Server "MCP for Blender 1.30.0" with 12 tools, add-on protocol 19 confirmed. `execute_blender_code` built a test scene and rendered with EEVEE; `get_scene_info` listed the objects. Image: `renders/mcp_test_blendermcp.jpg`. | Tested |

The production scene is built by plain Blender Python scripts (`scripts/`), not through MCP. That keeps it reproducible with only `blender -b`. MCP was used for the verification and is available for interactive work.

## 2. The scene (`scripts/pagae_scene.py`, `scenes/pagae_book_environment.blend`)

- **Book**:
  - A 148 × 210 mm page with 160 leaves of 0.09 mm each.
  - Boards 2.6 mm thick with bevelled edges, a curved spine and headbands.
  - The page blocks arch up and dip into the gutter like a real open book.
  - The page edges carry fine leaf lines.
- **Paper**:
  - Real PDF pages are used as textures (`make_page_textures.py`, pages of `Kuantum Fiziğine Giriş.pdf`).
  - Paper is two-sided with about 10% translucency, fibre mottling and bump.
  - Tones (white, ivory, sepia, cool) match the app's `PAPER_TONES`.
- **Page turn**: a 64 × 18 grid driven by tangent-angle integration with a diagonal lag, so the top corner leads. It is baked as 36 shape keys over frames 1–73, and `set_turn(parts, t)` poses any moment.
- **Desk material**: a single master material (`PagaeDesk`) with procedural wood, marble and matte branches. Every preset only sets values, and nothing is rebuilt. The six presets are walnut, oak, espresso, black matte, white marble and neutral linen, in `presets/desk_presets.json`; add your own by adding an entry.
- **Lighting**: three presets: warm (3500 K), studio (4800 K) and daylight (6200 K). Defined in `presets/look_presets.json`.
- **Covers**: five covers: walnut, midnight and forest cloth; rosewood and black leather.
- **Thickness**: thin, middle and thick.
- **Cameras**: app_top, hero, low, edge and turn_side.

Run everything:
```
blender -b -noaudio --python scripts/build_and_render.py -- all --samples 96
blender -b -noaudio --python scripts/build_and_render.py -- turn_frames --samples 48
```

## 3. Renders (Cycles, OptiX, RTX 4060 Laptop) — Tested

All 44 test images were rendered in one run (`renders/timings.json`, 384 s in total, 4.9–16.6 s per image) and inspected:

| Set | Images | Folder | Contact sheet |
|---|---|---|---|
| Desk materials | 6 | `renders/desks` | `renders/sheets/desks.jpg` |
| Paper tones | 4 | `renders/papers` | `renders/sheets/papers.jpg` |
| Lighting | 3 | `renders/lighting` | `renders/sheets/lighting.jpg` |
| Covers | 5 | `renders/covers` | `renders/sheets/covers.jpg` |
| Cameras | 5 | `renders/cameras` | `renders/sheets/cameras.jpg` |
| Thickness | 3 | `renders/thickness` | `renders/sheets/thickness.jpg` |
| Page turn (5 moments × 3 views) | 15 | `renders/turn` | `renders/sheets/turn.jpg` |
| Page-turn animation | 25 frames | `renders/turn_frames` | `renders/turn_animation.gif` |
| Environment (hero, 1920 × 1200) | 1 | `renders/environment` | |
| Original look (app top view, hero) | 2 | `renders/original` | `renders/sheets/original.jpg` |
| Desk textures for the app (top view, 1024²) | 6 | `textures/desk` | `renders/sheets/desk_textures.jpg` |

Review notes:
- At t = 0.70 the thin strip below the turning page is the page's shadow on the desk.
- At t = 0.88 the lifted lower corner is the diagonal lag settling.
- Neither is a mesh error.

## 4. Android integration

Options compared:

| Option | Effort and risk | Verdict |
|---|---|---|
| Export glTF and render with Filament on the native side | A new renderer, about 3–5 MB of native libraries per ABI, and the page curl, PDF textures and annotations would all have to be rebuilt. High regression risk for Book Mode. | Not now |
| Load the Blender mesh into the existing WebGL / GL ES engines | The current curl is procedural and tuned for 60–120 Hz. A baked mesh would replace working, tested code. | Not now |
| **Bake desk surfaces to textures and feed them to the existing background-image path** | No engine change. The web engine (`u_use_bg`, decor mode 3) and the native `BookRenderer` (`nativeBookBg`) already draw a cover-fitted, vignetted background picture. | **Chosen and implemented** |

What was built (2.5.0):

- `web/assets/desk/*.webp` holds six WebP files at 1024², 116 KB in total.
- `themes.js` adds six built-in desk themes (`desk-walnut` … `desk-neutral`). Each has a picture, colours for the swatch and fallback, and a lower dim (0.12) because the lighting is already baked in.
- `app.js` loads the picture when a desk theme is chosen. If it cannot be loaded, the theme applies with its colours.
- `nativeshell.js` sends the picture to the native 3D book as a WebP data URL through the existing `nativeBookBg` call, which already accepted WebP.
- Theme names are translated into all 12 languages.
- Reading, PDF, gestures, the page curl, the Lite/Medium/Ultra quality modes and the original themes are untouched.

| Check | Status |
|---|---|
| Web 3D book with each desk theme (headless Chromium, SwiftShader). Screens: `renders/app/*.jpg`, sheet: `renders/sheets/app_desks.jpg`. Applying a theme took 12–26 ms there. | Tested |
| Fallback when the picture is missing (404) | Tested |
| Release APK on the emulator (AVD efai36, Android 16): the theme picker shows the desk swatches, and choosing Oak Desk puts the desk behind the book in the reader. No FATAL or ANR in logcat. Screens: `renders/app/emulator_release_*.jpg`. | Tested (emulator) |
| The separate native `BookActivity` path (`nativeBookBg`) receives the picture | Implemented, not tested on a device. The JS side (a WebP data URL) and the Kotlin regex were checked; the native-engine route was not opened on the emulator. |
| Frame rate with a desk picture | One extra texture sample per background pixel, the same as a custom picture theme already costs. Not measured on a device. |

## 5. Planned

- Bake ambient-occlusion contact shadows for the desk under the book (a second small texture).
- Cover materials from the Blender presets in the native book (cloth and leather normal maps).
- A glTF and Filament experiment in a separate branch, only if a measured visual gain justifies the size.
