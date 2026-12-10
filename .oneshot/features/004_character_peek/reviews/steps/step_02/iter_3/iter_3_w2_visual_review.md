# Visual Review — step_02 (Wave 2, Wave Iter 1 / Global Iter 3)

## Verdict
- **Status:** NEEDS_FIX
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 2
  - NORMAL: 4
  - NIT PICK: 0

## Findings

### CRITICAL
- None

### IMPORTANT
- [V1] `[ASSET_REVISION: johan_avatar]` `comparison_vs_concept.png`, `feat_avatar_closeup.png`, `feat_orbit_rear_peek.png`, `feat_mobile_peek_top.png`: Under Brutal Art Director Mode, Johan's head and hair silhouette drift noticeably from `hero_mockup.png` and `johan_avatar.png`. In the concept art, Johan has a wider, rounder vinyl-toy head with a broad brow and a wide, lower tousled sweep of golden-brown hair; in the live renders, `HeadMesh` is visibly narrower horizontally while the upper hair crown rises into a tall, narrow peak (`minY = 33.9px` on desktop, `4.3px` on mobile), with a small dark overhang crease above the viewer's-left temple (`feat_avatar_closeup.png`) and an abrupt horizontal step at the rear nape (`feat_orbit_rear_peek.png`). — Fix: In `assets_src/johan_avatar/build.py`, widen `HeadMesh` (`~+12–15%` X width across cheeks/brow), lower and broaden the upper tousled hair spikes so they sweep across the full brow width instead of peaking into a narrow cone, close the dark crease above the left temple, and blend the rear hairline smoothly down toward the nape per `johan_avatar.png`.
- [V2] `[ASSET_REVISION: johan_avatar]` `comparison_vs_concept.png`, `feat_avatar_closeup.png`, `character_peek_wave.mp4`: The waving hand (`ArmRightForearm`) reads as a small, stubby, edge-on knob/fist without a clear thumb silhouette, and the waving arm sits tighter/lower against the torso than the joyful open-palm wave in `hero_mockup.png` and `johan_avatar.png` (where a broader, flatter open-palm mitten faces the camera at chest/chin height with a distinct thumb oriented inward toward the CRT). — Fix: In `assets_src/johan_avatar/build.py`, enlarge (`~1.15–1.20x`) and flatten the mitten hand on `ArmRightForearm` (and `ArmLeftForearm`) into a clear paddle-like open palm with a distinct splayed thumb pointing inward toward the CRT when raised; then tune `DESKTOP_PEEK_POSE` (`armRightRotZ`, `armRightRotY`, `armRightForearmRotZ`, `armRightForearmRotY`) in `src/scene/CharacterPeekController.ts` so the open palm faces the viewer squarely in the left negative space.

### NORMAL
- [V3] `[ASSET_REVISION: johan_avatar]` `comparison_vs_concept.png`, `feat_avatar_closeup.png`, `feat_mobile_peek_top.png`: In the live `480x270` CRT renders, the lower beard facets crush into dark mahogany brown and the coral mouth interior (`#A8444A`) dominates as a large red oval beneath a thin white bar, whereas `hero_mockup.png` and `johan_avatar.png` read immediately as a bright, wide white toothy grin framed by a warmer sandy-ginger beard (`#A35D30`). — Fix: In `assets_src/johan_avatar/build.py`, make the white teeth arc taller/wider and slightly recess/trim the lower coral mouth interior so the bright smile dominates cleanly through `480x270` pixelation, and brighten the beard albedo / soften downward chin facet tilt so it retains warm sandy-ginger value under `VaporwaveScene` lighting.
- [V4] `[ASSET_REVISION: johan_avatar]` `feat_avatar_closeup.png`, `feat_orbit_rear_peek.png`, `comparison_vs_concept.png`: `GlassesFrame` has overly chunky front rims and pale mustard-tan shading compared to the sleeker rounded-panto keyhole-bridge honey-amber frames (`#D49540`) in `hero_mockup.png` and `johan_avatar.png`, and in `feat_orbit_rear_peek.png` the right temple arm protrudes slightly outward away from the side of the head rather than resting flush over the ear. — Fix: In `assets_src/johan_avatar/build.py`, slim the front rim cross-section (`~15–20%` thinner) for cleaner eye/brow spacing, enrich the warm honey-amber frame color/satin specular (`roughness: 0.22–0.26`), and tuck the temple arms flush over the ears.
- [V5] `[ASSET_REVISION: johan_avatar]` `comparison_vs_concept.png`, `feat_avatar_closeup.png`: The Nordic fair-isle band in `tex_johan_sweater.png` reads as oversized chunky brown diamond blobs across the chest rather than the crisp, finer geometric fair-isle band in `hero_mockup.png` and `johan_avatar.png`, and the shaded torso side reads slightly cool/greyish. — Fix: In `assets_src/johan_avatar/build.py` (`generate_sweater_texture`), increase horizontal pattern repeat density (`~18–20` crisp repeats instead of `14`) with finer stitch blocks and a slightly brighter warm-cream base (`#F5EFE2`) so the sweater band reads delicately and luminously through `480x270` CRT pixelation.
- [V6] `feat_mobile_peek_top.png`, `feat_terminal_peek_wave.png`, `capture_manifest.json`: On `390x844` mobile, `mobileWaveBounds.minY` is `4.3` px—leaving almost zero pink-sky margin above Johan's hair at the top viewport edge—and on desktop, `DESKTOP_PEEK_POSE` needs minor post-asset re-tuning once the wider head and lower hair crown are applied so head scale and proximity to the CRT left bezel match `hero_mockup.png` 1:1. — Fix: In `src/scene/CharacterPeekController.ts`, slightly lower `MOBILE_PEEK_POSE.posY` (around `0.58–0.60` after the hair crown revision) so `~25–40px` of open pink sky remains above his hair while keeping shoulders/arm clear above the CRT top bezel, and re-tune `DESKTOP_PEEK_POSE` (`posX`, `scale`, `torsoRotZ`) to match `hero_mockup.png`.

### NIT PICK
- None

## Verification Notes
- **Aesthetic Fidelity Scorecard:**
  - Lighting, Shadows, IBL & Atmosphere: CLOSE *(Zero global lighting/atmosphere regressions vs. `baseline/view_terminal.png` and `baseline/view_mobile.png`, which match 100%; minor dark value crush on `johan_avatar`'s lower beard and cool grey shadow cast on sweater torso.)*
  - Color Harmony, Tone Mapping & Value Contrast: CLOSE *(Harmonizes well with the vaporwave palette overall, but beard value is too dark, red mouth interior overpowers the white teeth grin, and glasses read pale tan rather than warm translucent honey-amber.)*
  - Camera Composition, Framing & Proportions: DRIFT *(Untouched `terminal` & `mobile` presets match baseline, and idle boot is 100% clean; however, Johan's head width-to-height proportions, tall hair peak, smaller/tighter waving arm, and tight `4.3px` mobile top margin drift from `hero_mockup.png` and framing balance.)*
  - Material Richness & Tactility: CLOSE *(Flat-shaded matte low-poly facets sit cleanly next to workstation/speaker, but sweater fair-isle pattern is overly chunky/blotchy and glasses acetate reads chalky rather than warm honey-amber.)*
  - Assembled Silhouette, UI Typography & Craft: DRIFT *(CRT terminal typography, layout, and baseline scene craft are `MATCH` with zero regressions, and sneakers sit grounded cleanly behind the pedestal in `feat_orbit_rear_peek.png`; however, Johan's tall hair silhouette, temple crease, rear hairline step, protruding eyeglass temple, and small edge-on fist-like waving mitten drift from `johan_avatar.png` and `hero_mockup.png`.)*
- **Inspected Files:**
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_02/iter_3/comparison_vs_concept.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_02/iter_3/comparison_before_after.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/004_character_peek/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/004_character_peek/johan_avatar.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/baseline/view_terminal.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/baseline/view_mobile.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_02/iter_3/capture_manifest.json`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_02/iter_3/video_manifest.json`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_02/iter_3/feat_terminal_idle.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_02/iter_3/feat_terminal_peek_wave.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_02/iter_3/feat_avatar_closeup.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_02/iter_3/feat_orbit_rear_peek.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_02/iter_3/feat_mobile_peek_top.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_02/iter_3/character_peek_wave.mp4` (`115` frames, `30.0fps`, smooth non-frozen `PEEK_IN -> WAVING -> PEEK_OUT` motion with zero clipping or idle regression)
  - `/home/lindell/DevZone/lindell_me_3d/src/scene/CharacterPeekController.ts` & `/home/lindell/DevZone/lindell_me_3d/assets_src/johan_avatar/build.py` (read-only parameter verification for exact fix guidance)
