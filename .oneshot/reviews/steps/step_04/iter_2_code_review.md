# Code Review — step_04 (Wave 1, Wave Iter 2 / Global Iter 2)

## Verdict
- **Status:** PASS
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 0
  - NORMAL: 0
  - NIT PICK: 0

## Findings

### CRITICAL
- None

### IMPORTANT
- None

### NORMAL
- None

### NIT PICK
- None

## Verification Notes
- **Modified Source & Test Files Inspected:**
  - `src/scene/CameraRig.ts` — Updated `cv_view` (`pos: [-0.75, 1.14, 0.45]`, `target: [-2.42, 1.14, -1.37]`, `fov: 36`) and `orbit` (`pos: [-0.2, 1.04, 4.05]`, `target: [-1.1, 0.88, 0.0]`, `fov: 53`) presets while preserving `terminal` and `intro_start`; `OrbitControls.maxPolarAngle` raised to `89°` so the low-angle `orbit` preset (`~87.8°` polar angle) is not clamped upward on `orbitControls.update()`.
  - `src/scene/TerrainShader.ts` — Lowered `monoLeftHill` (`1.45`) and `leftFarSweep` (`1.35`) multipliers cleanly while keeping `getTerrainHeight` deterministic.
  - `src/scene/VaporwaveScene.ts` — Tuned `FloatingMonolith_Main` placement (`[-13.2, max(3.65, terrainY + 2.35), -7.2]`, `scale: 0.6`), retaining full terrain clearance across hover oscillation (`±0.28m`) and clean disposal.
  - `src/scene/FloatingCvView.ts` & `src/styles/main.css` — Added `.cv-inner` inside `#cv-floating-frame` for the gradient border frame, tuned scale (`0.00178`) and levitation tilt (`yaw 2.2°`, `pitch -0.45°`, `roll 0.35°`), and added `.hud-pill:disabled` styling; pointer-events hygiene (`none` when hidden, `auto` only in `CV_VIEW`) and `frameElement.contains(target)` backdrop dismissal remain intact.
  - `tests/test_step_02.mjs`, `tests/test_camera_cv.mjs`, `tests/capture_step_04.mjs` — Updated `orbit` pull-back assertion (`cameraPosition[2] > 3.5` for `z = 4.05`), updated projected CRT raycast hover/click coordinates (`(843, 363)`), and added `waitFrames(12)` before `view_intro_start.png` capture; real CDP drag, raycast hover/click, and keyboard/DOM assertions remain unweakened.
- **Verification Artifacts Inspected (`/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/steps/step_04/iter_2/`):**
  - `suite_summary.json`: `all_passed: true`, `passed_count: 5`, `failed_count: 0`, `flagged_logs: []`.
  - `build.log`: `tsc --noEmit` and `vite build` succeeded cleanly.
  - `smoke.log`: `SMOKE_PASS` (`mean=125.7`, `variance=3957.72`, `is_blank=false`, `geometries 25->25`, `textures 5->5`).
  - `test_step_02.log` (`TEST_STEP_02_OK`), `test_camera_cv.log` (`TEST_CAMERA_CV_OK`), `capture_step_04.log` (`CAPTURE_SCRIPT_OK`), `test_boot.log`, and `test_terminal.log`: All passed with zero console/page/network errors or GPU leaks.
