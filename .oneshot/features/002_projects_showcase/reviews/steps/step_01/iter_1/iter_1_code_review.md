# Code Review — step_01 (Wave 1, Wave Iter 1 / Global Iter 1)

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
- **Specs & Rubrics Inspected:**
  - `.oneshot/features/002_projects_showcase/specs/steps/step_01.md`
  - `.oneshot/features/002_projects_showcase/FEATURE.md`
  - `.oneshot/features/002_projects_showcase/feature_asset_metadata.json`
  - `DESIGN.md`
  - `rubric-code.md` and `iterative-review-addendum.md`
- **Source & Test Files Inspected:**
  - `src/ui/Code128Barcode.ts`: Zero-dependency ISO/IEC 15417 Code 128B encoder (`0..106` symbol table, Start Code B `104`, weighted mod-103 checksum, Stop `106` 13-module pattern, 10-module left/right quiet zones) and safe DOM SVG builder (`document.createElementNS` + `replaceChildren`, zero `innerHTML`).
  - `src/scene/CameraRig.ts`: Extends `SceneMode` with `'PROJECTS_VIEW'`, exports `PROJECTS_VIEW_PRESET` (`pos: [1.45, 1.14, 0.4]`, `target: [1.65, 1.14, -2.06]`, `fov: 36`), extends `CameraPresetName = ViewName | 'projects_view'` while preserving `ViewName` (`'intro_start' | 'terminal' | 'cv_view' | 'orbit'`), and supports `transitionToProjectsView()` / `snapToProjectsView()` / `handleResize()`.
  - `src/scene/FloatingProjectsView.ts`: Implements the 4 independently floating `CSS3DObject` project cards + standalone `CLOSE · ESC` pill on desktop (`aspect >= 0.85`), responsive vertically scrollable `#projects-mobile-layer` on mobile (`aspect < 0.85`) reusing the exact 5 DOM nodes to avoid duplicate selectors/listeners, `update()`-driven live CODE128 clock (deterministic `16:29:12` -> `step(1.0)` -> `16:29:13`), `1.2s` `.is-focused-project` highlight timer, `prefers-reduced-motion` support, semantic `<a target="_blank" rel="noopener noreferrer">` / `<div role="link">` + `<button>` a11y with `tabIndex` / `aria-hidden` gating, and clean `dispose()`. (Note: vertical `FLOATING_ITEM_SPECS` offsets were nudged by `0.010–0.012m` vs. `step_01.md` draft numbers for spacing; final art-direction tuning is scoped to Step 02.)
  - `src/terminal/PortfolioContent.ts`, `src/terminal/ShellCommands.ts`, `src/ui/HelpDrawer.ts`, `src/terminal/VirtualFs.ts`: Adds `sr-restored.md` and `home-assistant.md`, updates `jsbarcode.md` and `multi-gitter.md` to `action: { type: 'open_projects', projectId }`, adds `projects` command/man/help entry, handles `cat`/`open` on `/home/johan/projects` while keeping `ls projects`, `cd projects`, `cat --raw`, and piped `cat | grep` strictly in-terminal, and replaces the 4th `#help-drawer` chip with `{ cmd: 'projects', label: 'projects', hint: 'float projects' }` (12 chips total).
  - `src/scene/VaporwaveScene.ts`, `src/debug/oneshotBridge.ts`, `src/ui/HudOverlay.ts`, `src/styles/main.css`, `src/main.ts`: Integrates `openProjectsView`, `closeProjectsView`, `Escape` dismissal, mutual exclusivity across `CV_VIEW`/`ORBIT`/`SECRETS_TRAP`/`reboot`/`reset()`, `executeHelpChipCommand`, `setDeterministic`, `getState()` (`projectsVisible`, `barcodeClockText`), `getViews()` invariance (`['intro_start', 'terminal', 'cv_view', 'orbit']`), `dispose()`, and desktop/mobile CSS3D styling. Pre-existing working-tree clickable-terminal changes (`InputController.ts`, `RaycastController.ts`, `TerminalRenderer.ts`, `TerminalA11yLinks.ts`, `test_clickable_terminal.mjs`) present in `step_diff.patch` / `untracked_files.txt` integrate cleanly and pass `test_clickable_terminal.mjs`.
  - `tests/test_feat_002_projects_showcase.mjs`, `tests/capture_feat_002_projects_showcase.mjs`, and authorized updates in `tests/test_terminal.mjs` and `tests/test_camera_cv.mjs`.
- **Logs & Suite Summary Inspected (`reviews/steps/step_01/iter_1/`):**
  - `build.log`: `tsc --noEmit` (`strict: true`) and `vite build` passed cleanly (`34 modules`, `756ms`, zero errors).
  - `smoke.log`: `SMOKE_PASS` (`drawCalls=50`, `triangles=52808`, `geometries 25->25`, `textures 5->5`, `is_blank=false`, zero errors).
  - `suite_summary.json`: `all_passed: true`, `passed_count: 10`, `failed_count: 0`, `flagged_logs: []` across `smoke.log`, `test_boot.log`, `test_camera_cv.log`, `test_clickable_terminal.log`, `test_e2e_showcase.log`, `test_feat_001_tmp_secrets_trap.log`, `test_feat_002_projects_showcase.log`, `test_interactions.log`, `test_step_02.log`, and `test_terminal.log`. Zero `PAGE_ERROR`, `CONSOLE_ERROR`, `NETWORK_ERROR`, `CONSOLE_WARNING`, or `GPU_MEMORY_LEAK`.
