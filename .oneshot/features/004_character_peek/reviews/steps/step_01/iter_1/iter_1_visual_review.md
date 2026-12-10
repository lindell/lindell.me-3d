# Visual Review — step_01 (Wave 1, Wave Iter 1 / Global Iter 1)

## Verdict
- **Status:** NEEDS_FIX
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 1
  - NORMAL: 2
  - NIT PICK: 0

## Findings

### CRITICAL
- None

### IMPORTANT
- `[V01]` `feat_mobile_peek_top.png` (Mobile `390x844@2x`): Johan sits too low behind the CRT monitor (`MOBILE_PEEK_POSE` has `posY: 0.28`, `posX: 0.06`, `armRightRotZ: -0.7`), so his Nordic fair-isle chest stripe, right shoulder, and waving elbow/forearm remain clipped behind the grey CRT top bezel (only his head, collar, a narrow cream chest strip, and the tip of his waving hand appear), while `mobileWaveBounds.minX` sits at `4.9px` against the left viewport edge. — Fix: In `/home/lindell/DevZone/lindell_me_3d/src/scene/CharacterPeekController.ts`, raise `MOBILE_PEEK_POSE.posY` (e.g. `~0.42–0.46`) and nudge `MOBILE_PEEK_POSE.posX` slightly right (e.g. `~0.08–0.12`) alongside the raised waving arm angles so Johan's head, glasses, upper Nordic sweater band, and full waving forearm/hand sit cleanly above the CRT top bezel in the open pink sky with comfortable viewport margins (`minX >= 18px`, `minY >= 30px`).

### NORMAL
- `[V02]` `feat_terminal_peek_wave.png`, `feat_avatar_closeup.png`, `feat_mobile_peek_top.png`: The waving arm pose (`armRightRotZ: -0.8`, `armRightRotX: 0.18`, `armRightForearmRotZ: -1.8` in `CharacterPeekController.ts`) angles the upper arm downward-left, holds the hand too low at chest height instead of cheek/ear height, and leaves the mitten hand turned **edge-on** to the camera rather than presenting an open front-facing palm as in `hero_mockup.png` and `johan_avatar.png`. — Fix: In `/home/lindell/DevZone/lindell_me_3d/src/scene/CharacterPeekController.ts`, raise the upper arm higher (e.g. `armRightRotZ ~ -1.20` to `-1.35`), open the elbow bend (`armRightForearmRotZ ~ -1.05` to `-1.25`), and add forearm/arm Y-axis rotation (`armRightForearmRotY` / `armRightRotY` in `CharacterPose` and `applyPose`) so the broad mitten palm and angled thumb face `+Z` toward the viewer at cheek/ear height.
- `[V03]` `feat_terminal_peek_wave.png`, `comparison_vs_concept.png`: Desktop `DESKTOP_PEEK_POSE` (`posX: -0.73`, `torsoRotZ: 0.18`) places Johan slightly too far left and upright relative to the CRT monitor—exposing a vertical gap and lower torso/leg sliver between his neck/inner shoulder and the CRT left bezel, pushing his hair close to the top edge (`desktopWaveBounds.minY: 33.5px`), and pushing his waving hand right up to the left viewport edge (`desktopWaveBounds.minX: 5.7px`). — Fix: In `/home/lindell/DevZone/lindell_me_3d/src/scene/CharacterPeekController.ts`, tuck `DESKTOP_PEEK_POSE.posX` inward toward the CRT bezel (e.g. `~ -0.60` to `-0.65`) and increase `torsoRotZ` lean (e.g. `~ 0.22–0.26`, subtly tuning `posY`/`posZ` if needed) so his lower torso tucks seamlessly behind the CRT edge, his head sits close to the monitor's top-left corner with comfortable top headroom (`minY >= 48px`), and his waving hand stays comfortably inside the frame (`minX >= 28px`) matching `hero_mockup.png`.

### NIT PICK
- None

## Verification Notes
- **Aesthetic Fidelity Scorecard (Standard Art Director Mode):**
  - Lighting, Shadows, IBL & Atmosphere: `MATCH` — Zero regression vs. `baseline/view_terminal.png`; `johan_avatar.glb` integrates cleanly with scene lighting, `ACESFilmicToneMapping`, `PixelCrtPass` (`480x270`), grounded floor shadow, and zero shadow cast from `GlassesLenses`.
  - Color Harmony, Tone Mapping & Value Contrast: `MATCH` — Sweater cream/taupe, ginger beard, golden-brown hair, honey-amber frames, and slate pants harmonize cleanly with the vaporwave palette and `hero_mockup.png`.
  - Camera Composition, Framing & Proportions: `DRIFT` — Desktop peek sits slightly too far left/high with `minX: 5.7px` / `minY: 33.5px`, and mobile portrait peek clips the upper sweater and waving forearm behind the CRT top bezel with `minX: 4.9px` (`[V01]`, `[V03]`).
  - Material Richness & Tactility: `MATCH` — Flat-shaded low-poly facets, translucent lenses over crisp steel-blue oval eyes, and Nordic knit fair-isle texture read clearly at `480x270`.
  - Assembled Silhouette, UI Typography & Craft: `DRIFT` — Terminal text (`cat about.txt`, `hi`), grounding at `Y = 0.0` in `feat_orbit_rear_peek.png`, and `johan_avatar.glb` character craft match cleanly, but the waving arm angle and edge-on hand orientation drift from `hero_mockup.png` (`[V02]`).
- **Inspected Files:**
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_01/iter_1/comparison_vs_concept.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_01/iter_1/comparison_before_after.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_01/iter_1/capture_manifest.json` (`consoleErrors: []`, `pageErrors: []`, `networkFailures: []`, `desktopWaveBounds`, `mobileWaveBounds`)
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_01/iter_1/feat_terminal_idle.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_01/iter_1/feat_terminal_peek_wave.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_01/iter_1/feat_avatar_closeup.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_01/iter_1/feat_orbit_rear_peek.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_01/iter_1/feat_mobile_peek_top.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_01/iter_1/video_manifest.json` (`115` frames, `30.0` fps, `mean_frame_diff: 0.002632`, `static_frame_pairs: 0`, `is_frozen: false`, `is_blank: false`)
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/reviews/steps/step_01/iter_1/character_peek_wave.mp4` (smooth `PEEK_IN` -> `WAVING` -> `PEEK_OUT` -> clean idle terminal with zero bind-pose pops or frozen frames)
  - Concepts & baselines: `hero_mockup.png`, `johan_avatar.png`, `baseline/view_terminal.png`, `baseline/view_mobile.png`