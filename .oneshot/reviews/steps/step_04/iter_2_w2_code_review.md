# Code Review — step_04 (Wave 2, Wave Iter 1 / Global Iter 2)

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
- **Specs & Manifests Inspected:**
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/specs/steps/step_04.md`
  - `/home/lindell/DevZone/lindell_me_3d/DESIGN.md`
  - `/home/lindell/.gemini/config/skills/oneshot-three/references/rubric-code.md`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/asset_metadata.json`
- **Source & Config Files Inspected:**
  - `index.html`, `package.json`, `tsconfig.json`, `vite.config.ts`, `src/main.ts`, `src/styles/main.css`, `src/debug/oneshotBridge.ts`, `src/ui/HudOverlay.ts`
  - `src/scene/CameraRig.ts`, `src/scene/FloatingCvView.ts`, `src/scene/VaporwaveScene.ts`, `src/scene/PixelCrtPass.ts`, `src/scene/SkySunShader.ts`, `src/scene/TerrainShader.ts`
  - `src/interaction/RaycastController.ts`, `src/interaction/InputController.ts`
  - `src/terminal/PortfolioContent.ts`, `src/terminal/ShellCommands.ts`, `src/terminal/ShellParser.ts`, `src/terminal/VirtualFs.ts`, `src/terminal/TerminalRenderer.ts`
- **Tests & Logs Inspected (`iter_2`):**
  - `suite_summary.json` (`all_passed: true`, `passed_count: 5`, `failed_count: 0`, `flagged_logs: []`)
  - `build.log` (`tsc --noEmit` + `vite build` clean, 25 modules, 710ms)
  - `smoke.log` (`mean=125.7 variance=3957.72 is_blank=false`, `geometries 25->25, textures 5->5`, `SMOKE_PASS`)
  - `test_boot.log` (`TEST_BOOT_OK {"drawCalls":36,"triangles":46978,"geometries":25,"textures":5}`)
  - `test_step_02.log` (`TEST_STEP_02_OK`)
  - `test_terminal.log` (`TEST_TERMINAL_OK`)
  - `test_camera_cv.log` (`TEST_CAMERA_CV_OK`)
  - `capture_step_04.log` (`CAPTURE_SCRIPT_OK`)
  - Test scripts: `tests/test_boot.mjs`, `tests/test_step_02.mjs`, `tests/test_terminal.mjs`, `tests/test_camera_cv.mjs`
- **Step 04 Parity Highlights:**
  - `CameraRig.ts` implements the full `LOADING -> INTRO -> TERMINAL <-> CV_VIEW / ORBIT` state machine, `1.35s` quartic ease-out (`1 - (1 - t)^4`) swoop from `intro_start` (`[0.0, 4.6, 38.0]`), `0.85s` cubic ease-in-out `cv_view` and `orbit` transitions, `0.75s` return to `terminal`, damped `OrbitControls` (`dampingFactor=0.06`, `minDistance=2.0`, `maxDistance=14.0`, `minPolarAngle=15°`, `maxPolarAngle=89°` calibrated to the eye-level `orbit` preset, `enablePan=false`), and `reboot` replay.
  - `FloatingCvView.ts` mounts `#cv-floating-frame` inside Three.js `CSS3DRenderer` (`#cv-css3d-layer`) synchronized to the WebGL camera with levitation bob (`±0.025m`), perspective tilt, `lindell.me — CV` header (`#0D0618` / `#F0E6FF`), `OPEN FULL` and `CLOSE · ESC` controls, and direct live `<iframe src="https://lindell.me" title="Johan Lindell CV">` (no offline fallback).
  - Pointer-events hygiene is clean (`#ui-overlay` and `#cv-css3d-layer` default to `pointer-events: none`; `#cv-css3d-layer` switches to `auto` only while `CV_VIEW` is visible, restoring `none` and `#terminal-input` focus on `Esc`, `CLOSE · ESC`, backdrop click, or `ORBIT` transition).
  - `RaycastController.ts` handles CRT monitor hover (`cursor: pointer`) and click-to-return in `ORBIT` mode while ignoring drag gestures (`> 6px`), and `VaporwaveScene.triggerExternalOpen` handles `window.open(..., '_blank', 'noopener,noreferrer')` and hidden `mailto:` anchor clicks for action-on-view files.
  - `tests/test_camera_cv.mjs` exercises real keyboard typing, `Escape` key presses, DOM button clicks, backdrop click, `OrbitControls` mouse drag, and CRT raycast hover/click, with zero console/page/network errors and zero GPU geometry/texture leaks across repeated transitions and `reset()`.
  - Deferred features (`palette`/`crt` switching, `[HELP]` drawer UI, mobile `390x844` polish, Web Audio) remain properly scoped for `step_05`.
