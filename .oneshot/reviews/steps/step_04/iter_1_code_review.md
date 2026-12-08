# Code Review — step_04 (Wave 1, Wave Iter 1 / Global Iter 1)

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
- **Specs & Ground Truth Inspected:**
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/specs/steps/step_04.md` (plus `step_01.md`, `step_02.md`, `step_03.md` for baseline continuity)
  - `/home/lindell/DevZone/lindell_me_3d/DESIGN.md`
  - `/home/lindell/.gemini/config/skills/oneshot-three/references/rubric-code.md`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/asset_metadata.json` (`forward_axis_three: "+Z"` verified across `retro_workstation`, `vaporwave_palm`, `floating_monolith`)
- **Source & Config Files Inspected:**
  - `index.html`, `package.json`, `tsconfig.json` (`strict: true`, `noUnusedLocals`, `noUnusedParameters`), `vite.config.ts` (`base: './'`)
  - `src/main.ts`, `src/styles/main.css`
  - `src/scene/CameraRig.ts` — Preserves Step 02 calibrated `intro_start`, `terminal`, `cv_view`, and `orbit` presets; implements `LOADING -> INTRO -> TERMINAL <-> CV_VIEW / ORBIT` state machine, `1.35s` quartic ease-out intro swoop, `0.85s` cubic ease-in-out `CV_VIEW` pan and `ORBIT` entry, `0.75s` return to `TERMINAL`, and `OrbitControls` (`dampingFactor: 0.06`, `minDistance: 2.0`, `maxDistance: 14.0`, `minPolarAngle: 15°`, `maxPolarAngle: 82°`, `enablePan: false`).
  - `src/scene/FloatingCvView.ts` — Synchronized Three.js `CSS3DRenderer` + `CSS3DObject` (`#cv-floating-frame`) with `±0.025m` levitation bob, subtle floating tilt, dark-violet header (`lindell.me — CV`, `OPEN FULL`, `CLOSE · ESC`), direct live `<iframe src="https://lindell.me" title="Johan Lindell CV">` (no offline fallback), and clean pointer-events hygiene (`pointer-events: none` on `#cv-css3d-layer` and `#cv-floating-frame` whenever not in `CV_VIEW`; `z-index: 10` below `#ui-overlay` `z-index: 20`).
  - `src/interaction/RaycastController.ts` & `src/interaction/InputController.ts` — Hover `cursor: pointer` on CRT monitor meshes in `ORBIT`, drag-threshold (`6px`) click return to `TERMINAL`, `Esc` / backdrop / `CLOSE · ESC` dismissal restoring `#terminal-input` focus.
  - `src/scene/VaporwaveScene.ts`, `src/scene/PixelCrtPass.ts`, `src/scene/SkySunShader.ts`, `src/scene/TerrainShader.ts`, `src/ui/HudOverlay.ts`, `src/debug/oneshotBridge.ts`, `src/terminal/` — Clean `SRGBColorSpace` + `ACESFilmicToneMapping` (exposure `1.05`), `PMREMGenerator` IBL, clamped `dt`, `Math.min(devicePixelRatio, 2)`, `import.meta.env.BASE_URL` asset paths, action-on-view `window.open(..., '_blank', 'noopener,noreferrer')` and `mailto:` handling, complete GPU/DOM/listener disposal, and zero `any` casts.
- **Test & Build Logs Inspected (`/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/steps/step_04/iter_1/`):**
  - `suite_summary.json`: `all_passed: true`, `passed_count: 5`, `failed_count: 0`, `flagged_logs: []`.
  - `build.log`: `tsc --noEmit` and `vite build` succeeded cleanly.
  - `smoke.log`: `SMOKE_PASS` with active WebGL2 rendering (`mean=125.44`, `variance=3969`, `is_blank=false`), `geometries 25->25`, `textures 5->5`, zero errors.
  - `test_boot.log`, `test_step_02.log`, `test_terminal.log`, `test_camera_cv.log`, `capture_step_04.log`: All passed cleanly with real browser CDP interactions (`tests/test_camera_cv.mjs` covers swoop curve, live `cv` / `open cv.html` / `cat cv.html` triggers, `Esc` / button / backdrop close + focus restoration, `CV_VIEW -> ORBIT`, mouse drag orbit, CRT hover cursor + raycast click return, external URLs + `mailto:`, and repeated `reset()` GPU leak checks).
