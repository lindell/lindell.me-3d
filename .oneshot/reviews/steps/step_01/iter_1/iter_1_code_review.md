# Code Review — step_01 (Wave 1, Wave Iter 1 / Global Iter 1)

## Verdict
- **Status:** PASS_WITH_NITS
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 0
  - NORMAL: 0
  - NIT PICK: 2

## Findings

### CRITICAL
- None

### IMPORTANT
- None

### NORMAL
- None

### NIT PICK
- [N1] `src/scene/VaporwaveScene.ts:216-228,523-562`: `keyLight` (`castShadow = true`) is not stored and disposed in `VaporwaveScene.dispose()`, so `keyLight.shadow.map` (`WebGLRenderTarget`) is not explicitly freed on explicit teardown/unmount — Fix: store `private readonly keyLight: THREE.DirectionalLight` (and optionally `hemiLight`/`rimLight`) and call `this.keyLight.dispose()` in `dispose()`.
- [N2] `src/main.ts:53-56`: When `scene.loadAssets(...)` rejects and triggers `showFallback()`, `hud.dispose()` and `scene.dispose()` are not called, leaving the allocated WebGL renderer/targets and resize listeners alive behind `#webgl-fallback` — Fix: call `hud.dispose(); scene.dispose();` inside the `catch` block before `showFallback()`.

## Verification Notes
- **Specs & Metadata Inspected:** `.oneshot/specs/steps/step_01.md` (strictly respecting deferred features for Steps 03–05), `DESIGN.md`, `.oneshot/asset_metadata.json`, `references/rubric-code.md`.
- **Source & Config Inspected:** `package.json`, `tsconfig.json` (`strict: true`, `noUnusedLocals`, `noUnusedParameters`), `vite.config.ts` (`base: './'`), `index.html`, `src/main.ts`, `src/styles/main.css`, `src/debug/oneshotBridge.ts`, `src/ui/HudOverlay.ts`, `src/scene/VaporwaveScene.ts`, `src/scene/TerrainShader.ts`, `src/scene/SkySunShader.ts`, `src/scene/PixelCrtPass.ts`, `src/scene/TerminalBanner.ts`, `tests/test_boot.mjs`.
- **Rendering & Architecture Checks:**
  - `WebGLRenderer` uses `SRGBColorSpace`, `ACESFilmicToneMapping` (`1.05`), `PCFSoftShadowMap`, `Math.min(window.devicePixelRatio || 1, 2)`, resize handling, `webglcontextlost`/`webglcontextrestored`, and WebGL2 fallback.
  - Procedural `PMREMGenerator` sunset IBL configured and intermediate `envGeo`/`envMat`/`pmrem` disposed cleanly; directional shadow frustum tightly bounded (`±4.0m`, `1024×1024`, `bias: -0.0005`, `normalBias: 0.02`).
  - `PixelCrtPass` renders into an aspect-matched `NearestFilter` `WebGLRenderTarget` (`480×270` on `1280×720`, `HalfFloatType` when supported) without recreating render targets on resize, applying `#include <tonemapping_fragment>`, `#include <colorspace_fragment>`, 4×4 Bayer dithering, and ~11% horizontal CRT scanlines.
  - All 3 `.glb` models load via `import.meta.env.BASE_URL` with `+Z` forward orientation matching `.oneshot/asset_metadata.json`, `vaporwave_palm` seated at `getTerrainHeight(x, z)`, `floating_monolith` clear of terrain, and `ScreenSurface` bound to crisp `CanvasTexture` (`flipY = false`, `NearestFilter`, `SRGBColorSpace`, dirty-only redraw on blink change).
  - `#ui-overlay` uses `pointer-events: none` and `#hud-bar` uses `pointer-events: auto`; `window.__ONESHOT__` exposes the full Step 01 deterministic/state/metrics/view contract.
- **Suite & Logs Inspected (`.oneshot/reviews/steps/step_01/iter_1/`):**
  - `suite_summary.json`: `all_passed: true`, `passed_count: 2`, `failed_count: 0`, `flagged_logs: []`, zero fatal/leak/warning/fail lines.
  - `build.log`: `tsc --noEmit` and `vite build` passed cleanly in 638ms.
  - `smoke.log`: `Bridge ready: true`, `drawCalls=1 triangles=2 geometries=20 textures=4 loadedAssets=3`, `mean=121.41 variance=4965.9 is_blank=false`, `geometries 20->20, textures 4->4`, `SMOKE_PASS`.
  - `test_boot.log`: `TEST_BOOT_OK {"drawCalls":1,"triangles":2,"geometries":22,"textures":4}`, exit code 0, real CDP clicks on HUD pills verified, zero `consoleErrors`, `pageErrors`, or `networkFailures`.