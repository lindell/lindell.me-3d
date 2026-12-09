# Canonical Step Spec: `step_02` — Pure Visual Fidelity Gate (`VISUAL_FIDELITY_GATE: true`)

- **Feature ID:** `003_speaker_dial`
- **Step ID:** `step_02`
- **Title:** Pure Visual Fidelity Gate: 3D Speaker Proportions, Grounding, LED/Dial Look-Dev & Motion Polish
- **VISUAL_FIDELITY_GATE:** `true`
- **MAJOR_VISUAL_STEP:** `true`
- **FINAL_STEP:** `false`
- **Tier:** Visual Fidelity Gate (`max_w1: 6`, `max_w2: 6`, **Brutal Art Director Mode on BOTH Wave 1 and Wave 2**, up to 4 Blender `[ASSET_REVISION: retro_speaker]` escalations permitted)
- **Review Directory:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/003_speaker_dial/reviews/steps/step_02/`

## Scoped Concept & Baseline Targets
- **Feature Concept Art (Primary Visual Ground Truth):**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/003_speaker_dial/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/003_speaker_dial/retro_speaker.png`
- **Baseline Reference (Zero-Regression Check):**
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/003_speaker_dial/baseline/view_terminal.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/003_speaker_dial/baseline/view_mobile.png`
- **Capture Script:** `/home/lindell/DevZone/lindell_me_3d/tests/capture_feat_003_speaker_dial.mjs` (plus `speaker_dial_toggle.mp4` via `make_video.py`)
- **Visual Comparisons:**
  - `comparison_vs_concept.png`: `concepts/features/003_speaker_dial/hero_mockup.png` vs `feat_terminal_off.png`
  - `comparison_before_after.png`: `.oneshot/features/003_speaker_dial/baseline/view_terminal.png` vs `feat_terminal_off.png`

## Verbatim Effective `STYLE_BRIEF`
- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room.
- **Color Palette:**
  - **Workstation & Speaker Hardware:** Warm beige-grey CRT & speaker casing `#B8B4AC` (shaded `#9E9A92`, runtime-tuned `#C6C1B8` / `#ABA69E` to match `retro_workstation.glb` seamlessly), matte lavender-purple stepped pedestal `#8B6CE0`, dark recessed bezel/grille frame `#5E5B56`, deep grille slot recess `#1E1629`, dark rubber feet `#3B3834`.
  - **Speaker Indicator LED Accents:**
    - **OFF / Muted State:** Vivid retro red emissive LED `#FF3B5C` (unlit base `#2B060D`, additive halo `#FF4D6D`).
    - **ON / Playing State:** Bright mint-green emissive LED `#00FF98` / `#48FFB2` (unlit base `#021A0D`, additive halo `#48FFB2`).
- **Camera & Framing:**
  - Desktop `1280x720`: CRT monitor centered at ~78–82% height; `retro_speaker.glb` sits cleanly on the right side of the lavender pedestal upper deck at `[0.545, 0.420, 0.035]`, rotated `-8°` (`-0.14 rad`) inward toward the viewer, cleanly below the glowing yellow-peach sun with a crisp gap (`~0.032m`) between the CRT right edge and speaker left face. Top-right sky is 100% clear of HUD pills.
  - Mobile `390x844`: `MOBILE_TERMINAL_PRESET` keeps both the full CRT monitor and the 3D speaker on the right pedestal 100% inside the viewport with comfortable touch target size (`>= 44×60px`) and zero clipping.

## Deliverables (Pure Visual Fidelity Gate — ZERO New Interactive Features!)
1. **Pixel-Level Composition & Hardware Cohesion Match (`5/5 MATCH` vs. `hero_mockup.png` and `retro_speaker.png`):**
   - Compare live `feat_terminal_off.png` side-by-side against `concepts/features/003_speaker_dial/hero_mockup.png` and `baseline/view_terminal.png`.
   - Tune ONLY visual parameters (speaker position/yaw/scale micro-calibration, material color/roughness balance against `CRT_MonitorBody`, dial indicator groove contrast at `480x270`, LED lens emissive intensity & `SpeakerLED_Halo` size/opacity/color for both red OFF and mint-green ON, shadow casting/grounding on the lavender pedestal, mobile `390x844` framing) — AND escalate `[ASSET_REVISION: retro_speaker]` if Blender geometry/proportions/bevels/grille louvers/dial groove contrast need refinement to achieve `5/5 MATCH`.
2. **Motion Fidelity Audit (`speaker_dial_toggle.mp4`):**
   - Inspect `speaker_dial_toggle.mp4` frame-by-frame to verify the `0.32s` mechanical-detent spring overshoot (`+145° -> overshoot past -45° -> snap to -45°`, and reverse), `0.16s` inward axial press recoil (`-0.0045m`), and `0.18s` red <-> green LED crossfade + detent flash read clearly and punchily through `PixelCrtPass` (`480x270`) with zero clipping, wobble, or back-gap.
3. **Zero Regressions vs. `baseline/`:**
   - Verify CRT screen clarity, `PowerLED` glow, sky gradient, sun disc, checkered terrain, palm, monolith, and lighting match `baseline/view_terminal.png` with zero unintended shifts.
   - Verify `feat_orbit_rear_speaker.png` confirms a completely plain, smooth chamfered speaker back face and flush pedestal contact with zero overhang.
   - Verify `feat_mobile_off.png` and `feat_mobile_on.png` show both CRT + speaker 100% inside `390x844` with crisp red -> green LED feedback.

## Out-of-Scope / Deferred
- **ZERO new interactive features, shell commands, or UI elements.**
- Do NOT write `tests/test_feat_003_speaker_dial.mjs` yet (deferred to `step_03`).
- Do NOT touch existing `.glb` assets (`retro_workstation.glb`, `vaporwave_palm.glb`, `floating_monolith.glb`, `secrets_guardian.glb`) or desktop `CAMERA_PRESETS`.

## Backwards-Compatibility Guardrails
- All existing `tests/test_*.mjs` remain 100% green in `--smoke-suite`.
- Zero WebGL leaks or console/page errors.
