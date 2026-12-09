# Summary — Feature `002_projects_showcase`: 90° Right Floating Projects Showcase with Live JsBarcode Clock

## 1. Shipped Feature Overview
Implemented the symmetric **90° right floating projects showcase (`PROJECTS_VIEW`)** extending Johan Lindell's vaporwave 3D portfolio workstation without modifying any Blender `.glb` assets or adding external dependencies:

- **90° Right Camera Preset & State Machine ([CameraRig.ts](../../../src/scene/CameraRig.ts), [VaporwaveScene.ts](../../../src/scene/VaporwaveScene.ts)):**
  - Added `PROJECTS_VIEW` to `SceneMode` and calibrated `projects_view` (`pos: [1.37, 1.07, 0.42]`, `target: [1.51, 1.11, -2.06]`, `fov: 36`) so the CRT monitor, keyboard, palm, and monolith glide cleanly off-screen left while the giant glowing vaporwave sun peeks prominently behind the upper-right `multi-gitter` card.
  - Smooth `0.85s` `cubicInOut` pan-in and pan-out transitions with procedural `cam_whoosh` SFX, `Escape` / `CLOSE · ESC` / backdrop-click dismissal back to `TERMINAL` with `#terminal-input` focus restoration, and strict mutual exclusivity with `CV_VIEW`, `ORBIT`, and `SECRETS_TRAP`.
  - Preserved `window.__ONESHOT__.getViews()` returning `['intro_start', 'terminal', 'cv_view', 'orbit']` verbatim while supporting `setView('projects_view')` and surfacing `projectsVisible` & `barcodeClockText` via `getState()`.
- **4 Independently Floating 3D Project Cards & Responsive Mobile Stack ([FloatingProjectsView.ts](../../../src/scene/FloatingProjectsView.ts), [main.css](../../../src/styles/main.css)):**
  - Desktop (`aspect >= 0.85`): 5 independent `CSS3DObject` elements (`scale = 0.00192`, `z-index: 10`) hovering over the pixelated scanline 3D world with individual static 3D perspective tilts, asynchronous `3.0s` harmonic levitation bob, and `0.28s` pan-in reveal choreography:
    1. **`JsBarcode`** (`JS · LIBRARY`, luminous mint `#6CFFCC` border & halo, live updating CODE128B SVG barcode clock + `● LIVE CLOCK` pill) -> `https://github.com/lindell/JsBarcode`
    2. **`multi-gitter`** (`GO · CLI`, pink-lavender gradient border & halo) -> `https://github.com/lindell/multi-gitter`
    3. **`sr-restored`** (`WEB · RSS`, pink-lavender gradient border & halo, `github.com/lindell/sr-restored ↗`) -> `https://github.com/lindell/sr-restored`
    4. **`Home Assistant`** (`PYTHON · HA`, pink-lavender gradient border & halo, distinct `SVT Play ↗` and `TV4 Play ↗` pills) -> `https://github.com/lindell/home-assistant-svt-play` & `https://github.com/lindell/home-assistant-tv4-play`
    5. **Standalone `CLOSE · ESC` pill** centered below the constellation.
  - Mobile Portrait (`aspect < 0.85`, e.g., `390x844`): Seamlessly reparents the same 5 interactive elements into `#projects-mobile-layer` (`z-index: 15`, vertically scrollable centered card stack beneath `#hud-bar` with transparent backdrop margins and zero horizontal overflow).
  - Full keyboard accessibility (`Tab`/`Shift+Tab`/`Enter`/`Space`, `:focus-visible`, inactive `tabindex="-1"`/`aria-hidden="true"`, active-element blur before hiding) and `prefers-reduced-motion: reduce` support.
- **Zero-Dependency ISO/IEC 15417 Code 128B Live Barcode Clock ([Code128Barcode.ts](../../../src/ui/Code128Barcode.ts)):**
  - Pure TypeScript Code 128B encoder (`Start B = 104`, ASCII `32..126`, weighted modulo-103 checksum, `Stop = 106` 13-module termination, `10`-module quiet zones) rendering crisp `#0D0618` SVG `<rect>` bars on `#F7F4FF` backing.
  - Tick updates driven cleanly inside `FloatingProjectsView.update(...)` (zero stray `setInterval` timers), with deterministic `16:29:12` base stepping cleanly per second under `window.__ONESHOT__.setDeterministic(true)`.
- **Virtual Filesystem, Action-on-View Shell Triggers & `[HELP]` Drawer ([PortfolioContent.ts](../../../src/terminal/PortfolioContent.ts), [ShellCommands.ts](../../../src/terminal/ShellCommands.ts), [HelpDrawer.ts](../../../src/ui/HelpDrawer.ts)):**
  - Populated `~/projects/` with `jsbarcode.md`, `multi-gitter.md`, `sr-restored.md`, and `home-assistant.md` (all with `action: { type: 'open_projects', projectId }`, triggering a brief `1.2s` `.is-focused-project` highlight pulse when opened by file or CRT click).
  - Added built-in `projects` command (`BUILTIN_COMMANDS`, `MAN_PAGES`, `help`, tab-completion) and directory action-on-view handling for `cat projects` / `open projects` while keeping `ls projects`, `cd projects`, `cat --raw projects/...`, and piped `cat projects/... | grep ...` strictly in-terminal.
  - Replaced the 4th chip in `#help-drawer` with `{ cmd: 'projects', label: 'projects', hint: 'float projects' }` (preserving exact `12` chips).

---

## 2. Before / After & Visual Verification Summary
- **Baseline Health (Phase 0):** `tsc --noEmit` + `vite build` passed; `9/9` cumulative tests green (`flagged_logs: []`); `geometries 25->25`, `textures 5->5`.
- **Final Showcase Verification (`final_showcase/`):**
  - TypeScript + Vite build: **PASSED** (`final_showcase/build.log`)
  - Cumulative Regression Suite (`MAIN` + 9 `tests/test_*.mjs`): **`10/10` PASSED**, `0` failed, `flagged_logs: []` (`final_showcase/suite_summary.json`)
  - GPU Lifecycle Reset Parity: `geometries 25->25`, `textures 5->5`, zero console/page/network errors
  - Visual & Motion Captures (`final_showcase/`):
    - [comparison_vs_concept.png](./final_showcase/comparison_vs_concept.png) — **5/5 MATCH** across all 5 Art Direction pillars (Wave 1 & Wave 2 Brutal Art Director Mode)
    - [comparison_before_after.png](./final_showcase/comparison_before_after.png) — Zero unintended visual regressions in base scene, lighting, shaders, or `#hud-bar`
    - [view_projects_desktop.png](./final_showcase/view_projects_desktop.png), [view_projects_clock_tick.png](./final_showcase/view_projects_clock_tick.png), [view_projects_midnight.png](./final_showcase/view_projects_midnight.png)
    - [view_projects_mobile.png](./final_showcase/view_projects_mobile.png), [view_projects_mobile_scrolled.png](./final_showcase/view_projects_mobile_scrolled.png)
    - [projects_pan.mp4](./final_showcase/projects_pan.mp4) (`124` frames @ `24fps`, `5.17s`, `is_frozen: false`, `is_blank: false`, `warnings: []`)

---

## 3. Asset & Implementation Iteration Tables

### Asset Delta Table
| Asset ID | Mode | Type | Status | Notes |
| :--- | :--- | :--- | :--- | :--- |
| *(None)* | - | - | Skipped | Zero new or modified Blender/2D/audio binary assets; all 4 existing `.glb` models untouched. |

### Implementation Step Table
| Step | Title | Fidelity Gate | Status | Wave 1 Iters | Wave 2 Iters | Global Iters | Final Visual Score |
| :--- | :--- | :---: | :--- | :---: | :---: | :---: | :--- |
| `step_01` | Core Projects Showcase, Code128B Clock, FloatingProjectsView, CameraRig & Shell Triggers | No | **PASSED** | 2 | 1 | 2 | 4 MATCH / 1 CLOSE (Standard) |
| `step_02` | Pure Visual Fidelity Gate: Constellation Composition, Glows, Barcode & Motion Polish | **Yes** | **PASSED** | 2 | 1 | 2 | **5/5 MATCH** (Brutal W1 + W2) |
| `step_03` | Edge-Case Hardening, Accessibility Polish & Full E2E Regression Matrix | Final | **PASSED** | 1 | 1 | 1 | **5/5 MATCH** (Brutal W2) |

---

## 4. Cumulative Regression Suite (`10/10` Passed)
1. `MAIN` (`smoke.log`) — WebGL2 boot, active rendering, zero errors, GPU reset parity (`geometries 25->25`, `textures 5->5`)
2. `tests/test_boot.mjs`
3. `tests/test_camera_cv.mjs` *(updated for authorized `open projects/*.md` -> `PROJECTS_VIEW` transition while keeping direct `window.open` checks on `links/*.url`)*
4. `tests/test_clickable_terminal.mjs`
5. `tests/test_e2e_showcase.mjs`
6. `tests/test_feat_001_tmp_secrets_trap.mjs`
7. `tests/test_feat_002_projects_showcase.mjs` *(new comprehensive E2E test suite covering trigger matrix, ISO/IEC 15417 Code 128B SVG bar decoding & `16:29:12 -> 16:29:13` live tick, click destinations, CRT click focus pulse, keyboard a11y, `prefers-reduced-motion`, mobile `390x844` & resize parity, rapid mode transitions, and GPU memory stability)*
8. `tests/test_interactions.mjs`
9. `tests/test_step_02.mjs`
10. `tests/test_terminal.mjs` *(updated for authorized `cat --raw` vs action-on-view `open_projects` triggers)*

---

## 5. Known Issues
- None (`0` unresolved findings across all code and visual reviews).

---

## 6. Launch & Build Commands
```bash
npm run dev      # Start Vite dev server
npm run build    # Production build to dist/
npm run preview  # Preview production dist/ bundle
```
