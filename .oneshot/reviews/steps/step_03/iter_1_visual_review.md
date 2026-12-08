# Visual Review — step_03 (Wave 1, Wave Iter 1 / Global Iter 1)

## Verdict
- **Status:** NEEDS_FIX
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 1
  - NORMAL: 0
  - NIT PICK: 1

## Findings

### CRITICAL
- None

### IMPORTANT
- **[TERM-FONT-01] `terminal_boot.png`, `terminal_neofetch.png`, `terminal_tree_pipe.png`, `terminal_about.png` (and `terminal_typing.mp4`):** CRT terminal typography has regressed in crispness, stroke solidity, and luminance compared to Step 02 (`step_02/iter_2/comparison_vs_concept.png`) and `concepts/hero_mockup.png`. Because `TerminalRenderer.ts` renders `600 13px DejaVu Sans Mono` at `368×266` (`PAD_X = 14`, `CELL_W = 8.5`, `START_Y = 13`, `LINE_STEP = 15`), the ~1.2px vector strokes thin to ~0.5px when downsampled ~2.4× onto the ~154×111px CRT glass in the `480×270` WebGL pass. This causes uneven/broken glyph stems (`j`, `l`, `i`, `a`, `n`, `$`), dimmed prompt/header contrast, fragmented tree box-drawing lines (`├──`, `└──`), tight descender-to-ascender crowding (`multi-gitter` nearly touching `https://lindell.me` in `terminal_about.png`), and smeared, barely legible characters in dense screens (`Host: RetroCRT-88`, `Loc: Stockholm, SE`, `Role: SWE @ Google`, `OSS: multi-gitter,`, `johan@lindell.me` in `terminal_neofetch.png`; `linkedin.url`, `multi-gitter.md` in `terminal_tree_pipe.png`). — **Fix:** In `/home/lindell/DevZone/lindell_me_3d/src/terminal/TerminalRenderer.ts`, maximize usable cell space (`PAD_X` ~6–8, `CELL_W` ~8.8–9.0, `START_Y` ~8–10, `LINE_STEP` ~15.5) and make every glyph stroke solid at `480×270` (e.g., use a crisp pixel-aligned bitmap glyph font or bolder/taller `700 15px–16px` monospace with subtle same-color `strokeText` reinforcement `lineWidth ~0.6–0.8`, render box-drawing characters `├`/`└`/`─`/`│` with solid `fillRect` segments, and tune pre-ACES `prompt`/`header` brightness to match `#6CFFCC`/`#FF7EB6` in `concepts/hero_mockup.png` without descenders touching the next row).

### NORMAL
- None

### NIT PICK
- **[NEOFETCH-WRAP-01] `terminal_neofetch.png`:** In `neofetch`, `OSS: multi-gitter, JsBarcode` wraps `JsBarcode` unindented to the left margin of the info column (`OSS:` column) and the bottom base line of the ASCII CRT monitor (`/__________ /`) has an extra space before `/`. — **Fix:** Align the ASCII CRT base (`/__________/`) and either indent/shorten the `OSS:` value so it aligns cleanly in the right-hand info column.

## Verification Notes
- **Aesthetic Fidelity Scorecard:**
  - Lighting, Shadows, IBL & Atmosphere: MATCH
  - Color Harmony, Tone Mapping & Value Contrast: CLOSE
  - Camera Composition, Framing & Proportions: MATCH
  - Material Richness & Tactility: MATCH
  - Assembled Silhouette, UI Typography & Craft: DRIFT
- **Inspected:**
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/specs/steps/step_03.md`
  - `/home/lindell/.gemini/config/skills/oneshot-three/references/rubric-visual.md`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/steps/step_03/iter_1/comparison_vs_concept.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/steps/step_03/iter_1/capture_manifest.json` (`1280×720`, `480×270` render target, `60 fps`, `0` console/page/network errors)
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/steps/step_03/iter_1/video_manifest.json` (`32` frames, `is_frozen: false`, `is_blank: false`, `warnings: []`)
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/steps/step_03/iter_1/terminal_boot.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/steps/step_03/iter_1/terminal_neofetch.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/steps/step_03/iter_1/terminal_tree_pipe.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/steps/step_03/iter_1/terminal_about.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/steps/step_03/iter_1/terminal_typing.mp4` (verified live typing, `neofetch` & `ls -la` execution, cursor tracking, keyboard micro-dip, and PowerLED pulse with zero animation glitches).
- **Deferred items respected:** `INTRO` swoop, `CSS3DRenderer` CV, `OrbitControls`, live `palette`/`crt` switching, `[HELP]` drawer, Web Audio, and `390×844` mobile layout tuning remain cleanly out of scope for `step_03`.
