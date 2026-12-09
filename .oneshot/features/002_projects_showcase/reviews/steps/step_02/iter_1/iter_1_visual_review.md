# Visual Review — step_02 (Wave 1, Wave Iter 1 / Global Iter 1)

## Verdict
- **Status:** NEEDS_FIX
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 1
  - NORMAL: 5
  - NIT PICK: 0

## Findings

### CRITICAL
- None

### IMPORTANT
- **[CON-01] `view_projects_desktop.png` / `comparison_vs_concept.png`: Constellation horizontal centering, vertical headroom, row gap & sun framing drift vs. `hero_mockup.png`.**
  - Currently in `src/scene/FloatingProjectsView.ts` (`FLOATING_ITEM_SPECS`, `DESKTOP_CSS3D_SCALE = 0.00208`), X offsets `[-0.514, +0.320]` and close-pill X `-0.097` shift the entire 4-card constellation and `CLOSE · ESC` pill noticeably left of viewport center (~46.5% X instead of dead-center 50%), while tall `0.00208` scale + Y offsets `[+0.264, -0.244]` push `JsBarcode`/`multi-gitter` too high into the upper pink sky (~17% from top vs. ~21% in `hero_mockup.png`) and leave an excessively wide vertical gap between the top and bottom rows. Additionally, `PROJECTS_VIEW_PRESET` in `src/scene/CameraRig.ts` (`pos: [1.45, 1.14, 0.4], target: [1.59, 1.14, -2.06]`) frames the giant yellow-peach sun lower and more occluded behind `multi-gitter` than `hero_mockup.png` (where the sun's top arc rises near `multi-gitter`'s header/badge line and extends further right).
  - **Fix:**
    1. In `src/scene/CameraRig.ts`, refine `PROJECTS_VIEW_PRESET` slightly left and lower-to-higher pitch so the sun peeks prominently higher and further right behind `multi-gitter` while keeping all `TERMINAL`/left-side props completely off-screen: e.g., `pos: [1.36, 1.07, 0.42]`, `target: [1.44, 1.11, -2.06]`, `fov: 36`.
    2. In `src/scene/FloatingProjectsView.ts`, restore `DESKTOP_CSS3D_SCALE = 0.00192` and center all 5 `FLOATING_ITEM_SPECS` symmetrically around `X = 0` with matched top-row heights (`396x214` top row, `396x184` bottom row) and balanced ~21–23px equivalent gaps:
       - `project-card-jsbarcode`: `widthPx: 396, heightPx: 214, offset: [-0.402, 0.185, 0.02]`
       - `project-card-multi-gitter`: `widthPx: 396, heightPx: 214, offset: [0.402, 0.185, -0.01]`
       - `project-card-sr-restored`: `widthPx: 396, heightPx: 184, offset: [-0.402, -0.238, 0.0]`
       - `project-card-home-assistant`: `widthPx: 396, heightPx: 184, offset: [0.402, -0.238, 0.015]`
       - `projects-close-pill`: `widthPx: 132, heightPx: 32, offset: [0.0, -0.502, 0.03]`

### NORMAL
- **[CAR-01] `view_projects_desktop.png`: `JsBarcode` description wraps onto 2 lines and hangs 18px taller than `multi-gitter`.**
  - In `hero_mockup.png`, `"Barcode generator for browsers & Node.js."` fits cleanly on **1 single line**, and `JsBarcode` shares the exact same height and bottom edge alignment as `multi-gitter`. Currently `widthPx: 372` + `font-size: 13.5px` wraps the description onto 2 lines and forces `heightPx: 234` vs `216` on `multi-gitter`.
  - **Fix:** With `widthPx: 396` and `heightPx: 214` on both top-row cards (`FloatingProjectsView.ts`), set `.project-card-desc` to `font-size: 12.5px; line-height: 1.45;` (matching `STYLE_BRIEF`) and `.project-card` desktop padding to `16px 20px 15px` (with `.project-card--jsbarcode` `padding-bottom: 16px`), ensuring `"Barcode generator for browsers & Node.js."` fits cleanly on 1 line and both top-row cards align on the exact same bottom edge.
- **[BAR-01] `view_projects_desktop.png`, `view_projects_mobile.png`: `● LIVE CLOCK` pill protrudes outside the right edge of the white barcode box.**
  - Currently `.barcode-clock-live-pill` in `src/styles/main.css` uses `right: -10px; bottom: -11px;` (and `right: -10px; bottom: -12px;` on mobile), pushing it beyond the right border of `.barcode-clock-box`. In `hero_mockup.png`, the pill sits neatly aligned inside the right edge, straddling only the bottom border of the white rounded box.
  - **Fix:** Update `.barcode-clock-live-pill` in `src/styles/main.css` to `right: 6px; bottom: -9px; padding: 4px 9px; font-size: 9px; border: 1px solid rgba(108, 255, 204, 0.58); background: #0c2226;` (and matching `right: 6px; bottom: -9px;` inside `@media (max-width: 600px)`), and adjust `.barcode-clock-box` to `padding: 11px 22px 9px;`.
- **[TYP-01] `view_projects_desktop.png`: Card title, badge pill, and `CLOSE · ESC` pill proportions are slightly oversized/heavy vs. `hero_mockup.png`.**
  - Currently `.project-card-title` is `19.5px`, `.project-badge` is `10.5px` (`padding: 5px 11px`), `.project-card-footer` is `12px`, and `#projects-close-pill` is `158px × 40px` with `1.5px` heavy pink border; `hero_mockup.png` and `STYLE_BRIEF` specify sleeker proportions (`18px` title, `9.5px` pill badges, compact `132px × 32px` close pill).
  - **Fix:** In `src/styles/main.css`, refine `.project-card-title` to `font-size: 18px;`, `.project-card-arrow` to `font-size: 15.5px;`, `.project-badge` to `font-size: 9.5px; padding: 4px 10px; letter-spacing: 0.07em;`, `.project-card-footer` to `font-size: 11.5px;`, and `.projects-close-pill` to `border: 1px solid rgba(255, 126, 182, 0.72); font-size: 11px; letter-spacing: 0.08em;` (with mobile `#projects-mobile-layer .projects-close-pill` `width: 132px; height: 34px;`).
- **[GLW-01] `view_projects_desktop.png`, `view_projects_midnight.png`: Card border stroke (`2px`) and 3-layer outer shadow haze (`48px`) look slightly softer/bloomier than `hero_mockup.png`'s crisp `1.5px` luminous rim.**
  - In `hero_mockup.png`, each card's border reads as a razor-crisp `1.5px` neon rim with a tight, focused outer halo rather than a wide `48px` purple/mint haze.
  - **Fix:** In `src/styles/main.css`, change `.project-card` `border` from `2px solid transparent` to `1.5px solid transparent`, tighten `.project-card` `box-shadow` to `0 0 15px rgba(255, 126, 182, 0.48), 0 0 30px rgba(139, 108, 224, 0.34)`, and tighten `.project-card--jsbarcode` `box-shadow` to `0 0 16px rgba(108, 255, 204, 0.58), 0 0 32px rgba(108, 255, 204, 0.28)` (plus `.projects-close-pill` `box-shadow: 0 0 12px rgba(255, 126, 182, 0.42), 0 0 24px rgba(139, 108, 224, 0.28)`).
- **[MOT-01] `projects_pan.mp4` (`0.40s`): Check/polish card reveal overlap during the `0.85s` camera pan from `TERMINAL`.**
  - In `projects_pan.mp4` at `0.40s`, the floating project cards are already visibly revealed alongside the CRT monitor bezel while the camera is less than halfway through the `0.85s` pan (`revealProgress` ramps linearly at `3.2/s`, reaching `1.0` at `0.31s` — before the CRT monitor has even cleared the viewport!). In contrast, on the return pan (`4.40s`), the cards fade out swiftly and cleanly before the monitor dominates.
  - **Fix:** Slightly delay/smooth the open reveal (e.g., ramp `revealProgress` only after `cameraRig` passes ~35% of the transition or use a gentler delayed ease-in curve / `2.2/s` ramp from `t >= 0.25s`) so the cards glide into full luminance just as the CRT exits left, while still settling cleanly by `0.85s` (ensure `test_feat_002` deterministic capture/reveal timing remains unaffected when snapped or stepped past `0.85s`).

### NIT PICK
- None

## Verification Notes
- **Aesthetic Fidelity Scorecard (Brutal Art Director Mode):**
  - Lighting, Shadows, IBL & Atmosphere: `CLOSE` (3D world lighting/sky/CRT untouched and clean vs. `baseline/view_terminal.png`, but sun placement/glow prominence behind `multi-gitter` and card halo falloff deviate from `hero_mockup.png`)
  - Color Harmony, Tone Mapping & Value Contrast: `MATCH` (vaporwave & midnight palettes, `#0D0618` card interiors, `#6CFFCC`/`#FF7EB6`/`#B49BFF` accents, and `#F7F4FF` barcode strip match `STYLE_BRIEF` accurately)
  - Camera Composition, Framing & Proportions: `DRIFT` (constellation shifted left at ~46.5% X, oversized `0.00208` scale, excessive row gap, uneven top-row card heights, and lower sun framing vs. `hero_mockup.png`)
  - Material Richness & Tactility: `CLOSE` (`2px` border + `48px` outer glow slightly softens the crisp `1.5px` luminous rim in `hero_mockup.png`)
  - Assembled Silhouette, UI Typography & Craft: `CLOSE` (2-line wrap on `JsBarcode` description, protruding `● LIVE CLOCK` pill, oversized `158×40` close pill, and `0.40s` early reveal overlap during camera pan)
- **Baseline Regression Check:** `view_main.png` matches `baseline/view_terminal.png` with zero unintended drift in CRT workstation, lighting, exposure, sky, sun, palm, or `#hud-bar` (note: `comparison_before_after.png` compares `baseline/view_main.png` captured at `intro_start` against `iter_1/view_main.png` captured at `terminal`). Authorized copy `github.com/lindell/sr-restored ↗` verified and not flagged.
- **Inspected:** `comparison_vs_concept.png`, `comparison_before_after.png`, `hero_mockup.png`, `cv_floating_view.png`, `baseline/view_terminal.png`, `capture_manifest.json`, `video_manifest.json`, `view_projects_desktop.png`, `view_projects_midnight.png`, `view_projects_clock_tick.png`, `view_projects_mobile.png`, `view_projects_mobile_scrolled.png`, `view_main.png`, `projects_pan.mp4` (`124` frames, `0` warnings, `is_frozen: false`, live clock ticks `16:29:12` -> `16:29:15`).
