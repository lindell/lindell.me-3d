# Code Review — step_03 (Wave 2, Wave Iter 1 / Global Iter 2)

## Verdict
- **Status:** PASS_WITH_NITS
- **Summary Counts:**
  - CRITICAL: 0
  - IMPORTANT: 0
  - NORMAL: 0
  - NIT PICK: 1

## Findings

### CRITICAL
- None

### IMPORTANT
- None

### NORMAL
- None

### NIT PICK
- [NP-01] `src/terminal/VirtualFs.ts:127-131`: `resolvePath(rawPath)` treats an empty trimmed string (`!input`) identically to `'~'` (`return HOME_DIR`), whereas `cd()` already handles empty arguments explicitly. Passing an explicit empty string to destructive/read operations (e.g., `rm -rf ""` while outside `/home/johan`) would resolve to `/home/johan` instead of failing with an invalid/missing path error. — Fix: Let `cd()` handle `'' -> HOME_DIR` and return an invalid/non-existent path (or empty-path error) when `rawPath.trim() === ''` in `resolvePath` / file operations.

## Verification Notes
- Inspected `.oneshot/specs/steps/step_03.md`, `DESIGN.md`, `references/rubric-code.md`, `.oneshot/asset_metadata.json`, `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/styles/main.css`, `src/main.ts`, `src/debug/oneshotBridge.ts`, `src/scene/VaporwaveScene.ts`, `src/scene/PixelCrtPass.ts`, `src/scene/SkySunShader.ts`, `src/scene/TerrainShader.ts`, `src/terminal/VirtualFs.ts`, `src/terminal/PortfolioContent.ts`, `src/terminal/ShellParser.ts`, `src/terminal/ShellCommands.ts`, `src/terminal/TerminalRenderer.ts`, `src/interaction/InputController.ts`, `src/ui/HudOverlay.ts`, `tests/test_boot.mjs`, `tests/test_step_02.mjs`, `tests/test_terminal.mjs`, and `tests/capture_step_03.mjs`.
- Inspected `.oneshot/reviews/steps/step_03/iter_2/suite_summary.json` (`all_passed: true`, `passed_count: 4`, `failed_count: 0`, `flagged_logs: []`) and logs `build.log`, `smoke.log`, `test_boot.log`, `test_step_02.log`, and `test_terminal.log`.
- Verified `tsc --noEmit` + `vite build` cleanly pass; `smoke.log` confirms `drawCalls=36`, `triangles=46978`, `is_blank=false`, and `geometries 23->23, textures 5->5` across `reset()`; `test_boot.mjs`, `test_step_02.mjs`, and `test_terminal.mjs` all pass with zero console, page, network, or GPU leak errors.
- Confirmed `VirtualFs`, `ShellParser`, `ShellCommands` (including action-on-view rules for `cv.html` / `*.url` / `*.md` and pipe/raw bypass), `TerminalRenderer` (dirty-flagged `CanvasTexture`, 40x16 layout, 200-line scrollback, 530ms cursor blink), `InputController` (real DOM `#terminal-input`, line editing, history, Tab completion, `Ctrl+C`/`Ctrl+L`, wheel/`Shift+PgUp`/`PgDn`, `-0.004m` keyboard dip & LED pulse), and `window.__ONESHOT__` bridge parity, while respecting Step 04/05 deferred items.
