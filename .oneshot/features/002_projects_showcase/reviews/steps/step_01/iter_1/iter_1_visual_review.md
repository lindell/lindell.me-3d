# Visual Review — step_01 (Wave 1, Wave Iter 1 / Global Iter 1)

## Verdict
- **Status:** NEEDS_FIX
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 0
  - NORMAL: 2
  - NIT PICK: 2

## Findings

### CRITICAL
- None

### IMPORTANT
- None

### NORMAL
- [VIS-M1] `view_projects_mobile.png`, `view_projects_mobile_scrolled.png`: On the `390x844` mobile layout, `#projects-mobile-layer` renders a bright gray native vertical scrollbar rail along the right viewport edge, and with `max-width: 356px` + `padding: 12px 16px 24px` (`overflow-x: hidden`), the cards' `32px–36px` outer neon `box-shadow` halos are visibly clipped against the scrollbar seam on the right and the container edge on the left. — Fix: In `src/styles/main.css` (`#projects-mobile-layer`), hide the native scrollbar track visually (`scrollbar-width: none; -ms-overflow-style: none;` plus `#projects-mobile-layer::-webkit-scrollbar { display: none; }`), widen horizontal breathing room to `padding: 14px 22px 28px`, and set `.projects-mobile-stack { max-width: 344px; }` so the mint and pink-lavender outer glows render cleanly without edge clipping.
- [VIS-M2] `view_projects_mobile.png`, `view_projects_mobile_scrolled.png`: At `390x844`, the `CLOSE · ESC` pill is sliced vertically in half at the bottom edge of the initial viewport (`y = 844`), and when scrolled (`view_projects_mobile_scrolled.png`), `JsBarcode` is abruptly hard-clipped along the `top: 54px` edge right across its description text just below `#hud-bar`. — Fix: In `src/styles/main.css`, apply a subtle top fade mask to `#projects-mobile-layer` (`inset: 48px 0 0 0; padding-top: 18px; -webkit-mask-image: linear-gradient(to bottom, transparent 0px, #000 18px, #000 100%); mask-image: linear-gradient(to bottom, transparent 0px, #000 18px, #000 100%);`) so scrolled cards fade smoothly beneath `#hud-bar`, and tighten `#projects-mobile-layer .project-card` `min-height` slightly (`148px`, and `188px` for `--jsbarcode`, or `gap: 12px` if full scrollability isn't reduced) while keeping the stack cleanly framed without mid-pill bottom clipping if adjusted or giving clean bottom clearance.

### NIT PICK
- [VIS-N1] `view_projects_desktop.png`, `view_projects_mobile.png` vs `concepts/features/002_projects_showcase/hero_mockup.png`: The `↗` external-link arrow glyphs (`.project-card-arrow` and `.project-card-footer-arrow`) render very small in `var(--font-mono)` compared to the crisp cap-height `↗` arrows in `hero_mockup.png`, appearing speck-sized at desktop CSS3D scale. — Fix: Style `.project-card-arrow` (`font-family: system-ui, -apple-system, sans-serif; font-size: 16px; line-height: 1;`) and `.project-card-footer-arrow` (`font-family: system-ui, -apple-system, sans-serif; font-size: 12.5px;`) or use a crisp inline SVG `↗` icon so the arrows match `hero_mockup.png` proportions.
- [VIS-N2] `comparison_vs_concept.png` (`view_projects_desktop.png` vs `concepts/features/002_projects_showcase/hero_mockup.png`): The `1.5px` pink-to-lavender gradient borders and outer `box-shadow` glows on `multi-gitter`, `sr-restored`, and `Home Assistant` appear slightly dimmer than in `hero_mockup.png`, and `.barcode-clock-box` has slightly narrower horizontal white quiet-zone padding (`18px` vs `22px–24px`) around the CODE128 bars. — Fix: Brighten the sibling card border gradient stops slightly (e.g., `#ff8ac0 0%, #c68aff 55%, #9a7dff 100%`) and outer glow (`0 0 18px rgba(255, 126, 182, 0.56), 0 0 36px rgba(139, 108, 224, 0.42)`), and widen `.barcode-clock-box` horizontal padding slightly (e.g., `10px 22px 7px`).

## Verification Notes
- **Aesthetic Fidelity Scorecard:**
  - Lighting, Shadows, IBL & Atmosphere: MATCH
  - Color Harmony, Tone Mapping & Value Contrast: CLOSE
  - Camera Composition, Framing & Proportions: MATCH
  - Material Richness & Tactility: CLOSE
  - Assembled Silhouette, UI Typography & Craft: DRIFT
- **Baseline Regression & Motion Audit:**
  - `comparison_before_after.png`: Note that `baseline/view_main.png` was captured at the distant `INTRO` camera while `step_01` `view_main.png` was captured at `TERMINAL` (matching `concepts/hero_mockup.png`); across all untouched 3D world elements (sky gradient, sun, checkered hills, palm silhouette, CRT monitor, keyboard, and `#hud-bar`), there are zero unintended regressions.
  - `projects_pan.mp4` (`124` frames, `5.167s` at `24fps`, `video_manifest.json` warnings `[]`, `is_frozen: false`, `is_blank: false`): Smooth `0.85s` camera pan from `TERMINAL` to `PROJECTS_VIEW`, organic multi-phase levitation bob across all 4 cards + `CLOSE · ESC`, crisp live CODE128 barcode + clock mutation (`16:29:12` -> `16:29:13` -> `16:29:14` -> `16:29:15`), and smooth `0.85s` return glide to `TERMINAL`.
  - `view_projects_clock_tick.png` confirms deterministic `16:29:13` CODE128 bar mutation; `view_projects_midnight.png` confirms harmonious `midnight` palette integration; `sr-restored` footer `github.com/lindell/sr-restored ↗` matches the authorized copy delta.
- **Inspected Files:**
  - `comparison_vs_concept.png`, `comparison_before_after.png`
  - `concepts/features/002_projects_showcase/hero_mockup.png`, `concepts/cv_floating_view.png`, `concepts/hero_mockup.png`
  - `capture_manifest.json`, `video_manifest.json`
  - `view_main.png`, `view_projects_desktop.png`, `view_projects_clock_tick.png`, `view_projects_midnight.png`, `view_projects_mobile.png`, `view_projects_mobile_scrolled.png`
  - `projects_pan.mp4`
