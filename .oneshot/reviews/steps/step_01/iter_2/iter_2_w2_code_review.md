# Code Review — step_01 (Wave 2, Wave Iter 1 / Global Iter 2)

## Verdict
- **Status:** NEEDS_FIX
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 0
  - NORMAL: 1
  - NIT PICK: 0

## Findings

### CRITICAL
- None

### IMPORTANT
- None

### NORMAL
- [N1] `src/scene/PixelCrtPass.ts:162-169` & `src/scene/VaporwaveScene.ts:483-490`: `PixelCrtPass.render()` executes `this.renderer.render(scene, camera)` followed by `this.renderer.render(this.quadScene, this.quadCamera)` while `renderer.info.autoReset` remains at its default `true`. Because Three.js resets `renderer.info.render` at the start of every `render()` call, the quad composite pass overwrites the 3D scene pass stats, causing `window.__ONESHOT__.getMetrics()` to always report `drawCalls: 1` and `triangles: 2` (observed in both `smoke.log` and `test_boot.log`) instead of the actual 3D scene draw calls and triangle counts, weakening `test_boot.mjs`'s `drawCalls > 0` check. — Fix: Set `this.renderer.info.autoReset = false` in `PixelCrtPass` / `VaporwaveScene` initialization and call `this.renderer.info.reset()` once at the beginning of `PixelCrtPass.render()` before rendering `scene`, so `getMetrics()` accurately aggregates draw calls and triangles across both passes.

### NIT PICK
- None

## Verification Notes
- Inspected `.oneshot/specs/steps/step_01.md`, `DESIGN.md`, `references/rubric-code.md`, and `.oneshot/asset_metadata.json`.
- Inspected `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.ts`, `src/styles/main.css`, `src/ui/HudOverlay.ts`, `src/debug/oneshotBridge.ts`, `src/scene/VaporwaveScene.ts`, `src/scene/TerrainShader.ts`, `src/scene/SkySunShader.ts`, `src/scene/PixelCrtPass.ts`, `src/scene/TerminalBanner.ts`, and `tests/test_boot.mjs`.
- Inspected `.oneshot/reviews/steps/step_01/iter_2/suite_summary.json` (`all_passed: true`, `flagged_logs: []`), `build.log` (`tsc --noEmit` and `vite build` clean), `smoke.log` (`SMOKE_PASS`, `geometries 20->20`, `textures 4->4`, `drawCalls=1 triangles=2`), and `test_boot.log` (`TEST_BOOT_OK`, `drawCalls: 1, triangles: 2`).
- Verified strict TypeScript config, `BASE_URL` `.glb` asset paths, `SRGBColorSpace` + `ACESFilmicToneMapping` (exposure `1.05`) + `PMREMGenerator` IBL, model bounds/orientations against `.oneshot/asset_metadata.json`, GPU disposal across `reset()` and `dispose()`, `#ui-overlay` pointer-events hygiene, and adherence to Step 01's deferred-features list.