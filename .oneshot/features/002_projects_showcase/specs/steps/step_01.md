# Step 01 — Core Projects Showcase: Code128B Barcode Clock, FloatingProjectsView, CameraRig `PROJECTS_VIEW`, VirtualFs/Shell Triggers & Help Drawer

- **Feature ID:** `002_projects_showcase`
- **Step ID:** `step_01`
- **VISUAL_FIDELITY_GATE:** `false`
- **MAJOR_VISUAL_STEP:** `false`
- **FINAL_STEP:** `false`
- **Review Caps:** `max_w1 = 4`, `max_w2 = 3`, Standard Art Director Mode (`Wave 2` mandatory)
- **Relevant Concepts:**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/002_projects_showcase/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/cv_floating_view.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/hero_mockup.png`
- **Baseline Directory:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/002_projects_showcase/baseline`

---

## 1. Effective STYLE_BRIEF (Verbatim from `FEATURE.md` Section 2)

- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world (`480x270` default `PixelCrtPass`). The 3D floating project cards composite crisply above the WebGL canvas via `CSS3DRenderer` without pixelation so titles, descriptions, links, and the live CODE128 barcode clock stay razor-sharp and scannable while the rolling checkered hills, pink sunset sky, and giant sun behind and between the cards remain authentically pixelated with horizontal scanlines.
- **Color Palette:**
  - **3D World (Unchanged from `DESIGN.md` Section 2):** Sky `#FF4FA0` -> `#FF7EB6` -> `#F8A9C2`, Vaporwave Sun `#FFE46B` -> `#FF9B54`, Checkered Terrain near `#230A3B`/`#B832D6`/`#7C1FA8` to distant `#7AE582`/`#3B8675`/`#2A194D` (adapts automatically across `vaporwave`, `midnight`, and `sunset` palettes).
  - **Floating Project Cards (Dark Midnight-Violet Harmony):** Card interior `#0D0618` / `rgba(13, 6, 24, 0.94)`, primary headings `#F0E6FF`, body copy `#D8CCF0`, subtle footer link text `#B49BFF`, external link arrow `↗` in `#6CFFCC` (on `JsBarcode`) or `#FF7EB6` / `#B49BFF` (on sibling cards).
  - **Card Luminous Borders & Glows:**
    - `JsBarcode` Hero Card: Crisp `1.5px` mint `#6CFFCC` border with luminous mint outer halo (`box-shadow: 0 0 18px rgba(108, 255, 204, 0.55), 0 0 36px rgba(108, 255, 204, 0.28)`), mint pill badge `JS · LIBRARY` (`#6CFFCC` fill with `#0D0618` bold text), and crisp high-contrast `#F7F4FF` white-lavender barcode strip housing pure `#0D0618` black CODE128 bars + `● LIVE CLOCK` mint pill indicator.
    - `multi-gitter`, `sr-restored`, `Home Assistant` Cards: Crisp `1.5px` pink-to-lavender gradient border (`linear-gradient(135deg, #FF7EB6 0%, #B77BFF 55%, #8B6CE0 100%)`) with matching soft outer neon halo (`box-shadow: 0 0 16px rgba(255, 126, 182, 0.45), 0 0 32px rgba(139, 108, 224, 0.34)`), pastel category pills (`GO · CLI` in `#B49BFF`, `WEB · RSS` in `#FF7EB6`, `PYTHON · HA` in `#B49BFF`), and crisp inline hover highlight (`border-color: #6CFFCC`, subtle upward hover lift).
  - **Standalone `CLOSE · ESC` Pill:** Deep `#0D0618` pill with `1px solid rgba(255, 126, 182, 0.65)` and soft glow, centered cleanly beneath the 4-card constellation, flipping to `#6CFFCC` border/text on hover/focus.
- **Lighting, Shadows & IBL Character:** 100% preserved from `DESIGN.md` Section 2 (`ACESFilmicToneMapping` exposure `1.05`, `SRGBColorSpace`, warm sunset directional key + magenta-lavender hemisphere + cool violet rim + procedural PMREM IBL).
- **Material, Shader & Post-Processing Look-Dev Strategy:** 100% preserved (`PixelCrtPass` renders the WebGL sunset/sun/checkered terrain; `FloatingProjectsView` composites cleanly above WebGL at `z-index: 10`, matching `#cv-css3d-layer`, with zero pixelation on cards/barcode).
- **Typography & UI Overlay Aesthetic:** Crisp system monospace stack (`var(--font-mono)`), bold card titles (`18px`), clean `12.5px` body copy (`line-height: 1.45`), uppercase `9.5px` pill badges (`letter-spacing: 0.07em`), and `#hud-bar` top-right pills (`LOOK AROUND`, `HELP`, `AUDIO`) unchanged in the upper-right sky safe zone.
- **Camera, Framing, Negative Space & Proportions:**
  - Desktop `1280x720`: Camera glides smoothly right past the CRT workstation (`pos: [1.45, 1.14, 0.40]`, `target: [1.65, 1.14, -2.06]`, `fov: 36`) so the CRT monitor, keyboard, palm, and monolith are completely off-screen to the left, the giant glowing yellow-peach vaporwave sun peeks prominently behind the upper-right `multi-gitter` card (~68% across from left), and the **4 independently floating cards** form a spacious, slightly angled 2×2 spatial constellation (~56% viewport width × ~64% viewport height including the standalone `CLOSE · ESC` pill) with open pink sky, sun glow, and checkered hills clearly visible between and around all 4 cards.

> **Important Authorized Copy Delta vs `hero_mockup.png`:** Per `FEATURE.md` Section 3.2, the `sr-restored` card footer displays `github.com/lindell/sr-restored ↗` and opens `https://github.com/lindell/sr-restored` (instead of `sr-restored.se ↗` shown in the concept image).

---

## 2. Scope & Deliverables

### A. Pure TypeScript ISO/IEC 15417 Code 128B Encoder (`src/ui/Code128Barcode.ts`)
- Zero external dependencies.
- Implement the complete ISO/IEC 15417 **Code 128B** symbol table (values `0..106`: ASCII `32..126` mapped to codes `0..94`, Start Code B = `104`, Stop = `106` with 13-module bar/space termination `2331112`).
- Compute weighted modulo-103 checksum: `(104 + sum((i + 1) * codeValue[i])) % 103`.
- Include `10`-module quiet zones on both left and right ends.
- Export `encodeCode128B(text: string): { modules: string; totalModules: number; checksum: number; values: number[] }` and `renderCode128Svg(text: string, options?: { height?: number; barColor?: string; ariaLabel?: string }): string` (or DOM SVG builder using safe `document.createElementNS` — avoid untrusted `innerHTML`).
- Validate that `16:29:12` and `16:29:13` produce valid, distinct bar `<rect>` geometries with exact total module width (`10 + 11 + 8*11 + 11 + 13 + 10 = 143` modules).

### B. `CameraRig` Extension (`src/scene/CameraRig.ts`)
- Extend `SceneMode` union to `'LOADING' | 'INTRO' | 'TERMINAL' | 'CV_VIEW' | 'PROJECTS_VIEW' | 'ORBIT' | 'SECRETS_TRAP'`.
- Add `projects_view` camera preset (`pos: [1.45, 1.14, 0.40]`, `target: [1.65, 1.14, -2.06]`, `fov: 36`).
- **CRITICAL Invariant:** Keep `getViews()` returning `['intro_start', 'terminal', 'cv_view', 'orbit']` verbatim! Export a `PROJECTS_VIEW_PRESET` or extend `CameraPresetName = ViewName | 'projects_view'` so `CAMERA_PRESETS` / `setView('projects_view')` works seamlessly while `ViewName` / `getViews()` remains 100% backwards compatible.
- Support `transitionTo('projects_view', 0.85)` (`cubicInOut`) and `snapToView('projects_view')`, plus `handleResize()` preserving `projects_view` cleanly.

### C. 4-Card Spatial Constellation & Responsive Mobile Stack (`src/scene/FloatingProjectsView.ts` + `src/styles/main.css`)
- Define `ProjectCardId = 'jsbarcode' | 'multi-gitter' | 'sr-restored' | 'home-assistant'`.
- **Desktop (`aspect >= 0.85`):** Dedicated `#projects-css3d-layer` (`z-index: 10`, `pointer-events: none` when inactive, `pointer-events: auto` when visible) with 5 separate `CSS3DObject` elements anchored around `anchorPos = [1.65, 1.14, -2.06]` facing `cameraPos = [1.45, 1.14, 0.40]` via orthonormal basis (`right`, `up`, `forward`), `scale = 0.00192`:
  1. `project-card-jsbarcode` (`388px × 218px`, offset `(-0.395, +0.220, +0.020)`, tilt `(+2.6°, -0.5°, -0.45°)`, phase `0.00`, amp `±0.020m`) -> `https://github.com/lindell/JsBarcode`
  2. `project-card-multi-gitter` (`388px × 218px`, offset `(+0.395, +0.210, -0.010)`, tilt `(-2.3°, -0.5°, +0.40°)`, phase `1.35`, amp `±0.020m`) -> `https://github.com/lindell/multi-gitter`
  3. `project-card-sr-restored` (`388px × 186px`, offset `(-0.395, -0.205, +0.000)`, tilt `(+2.0°, +0.5°, +0.35°)`, phase `2.70`, amp `±0.018m`) -> `https://github.com/lindell/sr-restored`
  4. `project-card-home-assistant` (`388px × 186px`, offset `(+0.395, -0.205, +0.015)`, tilt `(-2.1°, +0.5°, -0.35°)`, phase `4.05`, amp `±0.018m`) -> card body & `SVT Play ↗` (`data-project-link="svt-play"`) -> `https://github.com/lindell/home-assistant-svt-play`; `TV4 Play ↗` (`data-project-link="tv4-play"`) -> `https://github.com/lindell/home-assistant-tv4-play`
  5. `projects-close-pill` (`132px × 34px`, offset `(0.000, -0.455, +0.030)`, tilt `(0, 0, 0)`, phase `0.65`, amp `±0.010m`, `data-action="close-projects"`) -> closes `PROJECTS_VIEW` back to `TERMINAL`.
- **Exact Card Copy & Attributes:**
  - `data-project-card="<id>"` on each card element; `data-action="close-projects"` on the close pill.
  - `JsBarcode ↗` (`JS · LIBRARY`): `"Barcode generator for browsers & Node.js."` + crisp `#F7F4FF` `.barcode-clock-box` with live CODE128 `<svg>` (`.barcode-clock-svg`), monospace `HH:MM:SS` readout (`.barcode-clock-time`), and `● LIVE CLOCK` pill (`.barcode-clock-live-pill`).
  - `multi-gitter ↗` (`GO · CLI`): `"Update multiple Git repositories in bulk with automated pull requests across GitHub, GitLab & Bitbucket."` + footer `github.com/lindell/multi-gitter ↗`.
  - `sr-restored ↗` (`WEB · RSS`): `"Restores open RSS podcast feeds for Sveriges Radio programs so you can listen in any podcast app."` + footer `github.com/lindell/sr-restored ↗`.
  - `Home Assistant ↗` (`PYTHON · HA`): `"Custom media player integrations for streaming Swedish TV directly in Home Assistant."` + two interactive pills `SVT Play ↗` (`data-project-link="svt-play"`) and `TV4 Play ↗` (`data-project-link="tv4-play"`).
- **Live Clock & Deterministic Mode:**
  - Zero `setInterval` timers — checked inside `update(dtSeconds, elapsedSeconds)` when visible, re-rendering SVG only when the `HH:MM:SS` string changes.
  - When deterministic mode is active (`setDeterministic(true)`), compute `16:29:12` + `Math.floor(deterministicElapsed)` (mod 86400s), resetting `deterministicElapsed = 0` when entering deterministic mode or on `reset()` so `setDeterministic(true)` + `step(0)` always renders `16:29:12`, and `step(1.0)` advances to `16:29:13` with updated SVG bar geometry!
  - Expose `getBarcodeClockText(): string`.
- **Mobile Portrait (`aspect < 0.85`):**
  - Hide `#projects-css3d-layer` and show `#projects-mobile-layer` (`position: fixed; inset: 54px 0 0 0; z-index: 15; overflow-y: auto; padding: 12px 16px 24px;`) containing the same 4 glowing cards stacked vertically (`max-width: 356px`, `gap: 14px`) + centered `CLOSE · ESC` pill, transparent background showing open vaporwave sky/sun/hills behind and between cards, zero horizontal overflow, tapping open margin/backdrop closes `PROJECTS_VIEW`.
  - IMPORTANT: Ensure the active DOM elements (desktop vs mobile) don't cause duplicate `[data-project-card]` / `[data-action="close-projects"]` selector ambiguity when hidden (either move the 5 card/pill elements between CSS3D wrappers and the mobile stack on layout mode switch, OR keep a single active set of elements!). Moving the same 5 DOM card/pill nodes cleanly between desktop `CSS3DObject` wrappers and `#projects-mobile-layer` guarantees single unique IDs/selectors, synced barcode SVG, and zero duplicate listeners!
- **Focus Pulse, Reveal Animation, Reduced Motion & A11y:**
  - Reveal ramps `0 -> 1` at `3.2/s` with `-0.10m` vertical rise, `1 -> 0` at `4.5/s` on close (instant under `prefers-reduced-motion: reduce`; bob & dynamic sway disabled under reduced motion).
  - Passing `focusProjectId` applies `.is-focused-project` for `1.2s` (tracked via `update()` elapsed timer — zero stray `setTimeout` leaks).
  - Semantic interactive elements (`tabindex="0"` when visible, `tabindex="-1"` / `aria-hidden="true"` when inactive; Enter/Space activation; crisp `:focus-visible` mint outline; `stopPropagation()` on card/pill clicks so backdrop click does not dismiss).

### D. VirtualFs, ShellCommands & HelpDrawer (`src/terminal/PortfolioContent.ts`, `src/terminal/ShellCommands.ts`, `src/ui/HelpDrawer.ts`)
- `PortfolioContent.ts`:
  - Add `export type ProjectCardId = 'jsbarcode' | 'multi-gitter' | 'sr-restored' | 'home-assistant';`
  - Add `{ type: 'open_projects'; projectId?: ProjectCardId }` to `FileAction`.
  - Update `multi-gitter.md` and `jsbarcode.md` to use `action: { type: 'open_projects', projectId }` (keeping rich markdown `content` including `CODE128` in `jsbarcode.md` and `https://github.com/lindell/multi-gitter` in `multi-gitter.md`).
  - Add `/home/johan/projects/sr-restored.md` (`action: { type: 'open_projects', projectId: 'sr-restored' }`) and `/home/johan/projects/home-assistant.md` (`action: { type: 'open_projects', projectId: 'home-assistant' }`).
- `ShellCommands.ts`:
  - Add `{ type: 'open_projects'; projectId?: ProjectCardId }` to `ShellEvent`.
  - Add `'projects'` to `BUILTIN_COMMANDS`, `MAN_PAGES`, `DIRECT_RUN_HELP_COMMANDS`, and `help` output.
  - Handle `'projects'` command -> emit `{ type: 'open_projects' }` and print `[PROJECTS] Opening floating projects showcase...`.
  - In `runCat(...)`: when `!isStreamedOut && !rawMode` and target resolves to `/home/johan/projects` directory -> emit `{ type: 'open_projects' }` and print `[PROJECTS] Opening floating projects showcase...` instead of `Is a directory`.
  - In `runOpen(...)`: when target resolves to `/home/johan/projects` directory -> emit `{ type: 'open_projects' }` and print `[PROJECTS] Opening floating projects showcase...` instead of `runLs`.
  - In `triggerFileAction(...)`: handle `action.type === 'open_projects'` -> emit `{ type: 'open_projects', projectId: action.projectId }` and print `[PROJECTS] Opening floating projects showcase...`.
  - Keep `ls projects`, `cd projects`, `tree`, `find`, `cat --raw projects/...`, and piped `cat projects/... | grep ...` strictly in-terminal without emitting `open_projects`.
- `HelpDrawer.ts`:
  - Replace 4th chip `{ cmd: 'ls projects', label: 'ls projects', hint: 'repos' }` with `{ cmd: 'projects', label: 'projects', hint: 'float projects' }` (exact 12 chips total).

### E. Scene Integration & Bridge (`src/scene/VaporwaveScene.ts`, `src/debug/oneshotBridge.ts`)
- Instantiate `FloatingProjectsView` alongside `FloatingCvView` (with `onClose: () => this.closeProjectsView()`, `onCardHover/Click: () => this.playUiTick()`).
- Add `openProjectsView(projectId?: ProjectCardId)` and `closeProjectsView()` methods:
  - `openProjectsView`: closes `floatingCvView` if visible, clears `helpOpen`, resets cursor, transitions camera to `'projects_view'` over `0.85s`, shows `floatingProjectsView` (`setVisible(true, false, projectId)`), plays `cam_whoosh`, fires `stateChangeListener`.
  - `closeProjectsView`: hides `floatingProjectsView`, transitions camera to `'terminal'` over `0.85s`, plays `cam_whoosh`, focuses `#terminal-input`, fires `stateChangeListener`.
- Wire `handleShellEvent` for `'open_projects'`.
- Wire `Escape` key handler in `VaporwaveScene` to call `closeProjectsView()` when `mode === 'PROJECTS_VIEW'`.
- Ensure mutual exclusivity: `openCvView()`, `enterOrbitMode()`, `returnToTerminal()`, `startRebootSwoop()`, `startSecretsTrap()`, `reset()` all cleanly hide `floatingProjectsView`.
- Update `executeHelpChipCommand(cmd)` so commands that open `PROJECTS_VIEW` (e.g., `projects`, `cat projects`, `open projects`) don't trigger a redundant `returnToTerminal()` before opening `PROJECTS_VIEW`, and running non-projects commands from `PROJECTS_VIEW` cleanly dismisses `PROJECTS_VIEW`.
- Update `setDeterministic(enabled)` to forward deterministic mode to `floatingProjectsView` (resetting deterministic clock offset to `0` so initial capture is `16:29:12`).
- Update `update()` (rAF & `step()`), `render()`, `onResize()`, `dispose()` to include `floatingProjectsView`.
- Update `SceneStateSnapshot` and `getState()` to include `projectsVisible: boolean` and `barcodeClockText: string`.
- Update `setView(name)` to accept `'projects_view'` (snapping camera & showing `floatingProjectsView` immediately) while `getViews()` strictly returns `['intro_start', 'terminal', 'cv_view', 'orbit']`.

### F. Tests & Capture Script
- Update authorized historical regression tests per `FEATURE.md` Section 4:
  - `tests/test_terminal.mjs` (lines 116–184): assert `cat --raw projects/multi-gitter.md` prints raw markdown without emitting `open_projects`, and assert `cat projects/multi-gitter.md`, `open projects/multi-gitter.md`, `cat projects`, `open projects`, `projects` emit `{ type: 'open_projects' }`.
  - `tests/test_camera_cv.mjs` (lines 276–288): keep `window.open` checks for `links/github.url`, `links/linkedin.url`, `links/email.url`, and update `open projects/multi-gitter.md` / `open projects/jsbarcode.md` assertions to verify `PROJECTS_VIEW` transition.
- Create `tests/test_feat_002_projects_showcase.mjs` verifying:
  - Terminal trigger matrix (`projects`, `cat projects`, `open projects`, `cat/open projects/*.md` -> `PROJECTS_VIEW`; `ls projects`, `cd projects`, `cat --raw`, piped `cat | grep` -> stays `TERMINAL`).
  - 4 independently floating cards + standalone `CLOSE · ESC` pill non-overlapping bounds at `1280x720`.
  - Live CODE128 barcode clock deterministic `16:29:12` -> `step(1.0)` -> `16:29:13` with SVG `<rect>` mutation & valid Code128 structure.
  - Exact `window.open` URLs for all 4 cards + both Home Assistant pills.
  - Dismissal (`Esc`, `CLOSE · ESC`, backdrop click), `[HELP]` chip `projects` from `TERMINAL`/`ORBIT`/`CV_VIEW`, `[LOOK AROUND]` from `PROJECTS_VIEW`, `cat /tmp/secrets.txt` hiding `PROJECTS_VIEW`.
  - Mobile `390x844` zero horizontal overflow + GPU reset parity (`geometries`/`textures`/`programs` invariant).
- Create `tests/capture_feat_002_projects_showcase.mjs` capturing:
  - `view_main.png` (desktop `TERMINAL` baseline-parity view for `comparison_before_after.png`)
  - `view_projects_desktop.png` (desktop `1280x720`, deterministic `16:29:12`, default `vaporwave` palette — primary concept comparison target!)
  - `view_projects_clock_tick.png` (after `+1s` showing `16:29:13`)
  - `view_projects_midnight.png` (`midnight` palette)
  - `view_projects_mobile.png` (`390x844` top of stack) & `view_projects_mobile_scrolled.png` (`390x844` scrolled to lower cards + `CLOSE · ESC`)
  - Motion clip `_video_frames/projects_pan/`: `TERMINAL` -> `0.85s` 90° right pan -> `3.0s` floating bob + live barcode ticking (`16:29:12` -> `16:29:13` -> `16:29:14`) -> `0.85s` pan back to `TERMINAL`.

---

## 3. Out-of-Scope / Deferred to Later Steps
- Fine-grained art-direction tuning against `hero_mockup.png` under Brutal Art Director Mode belongs to **Step 02 (`VISUAL_FIDELITY_GATE: true`)**.
- Deep edge-case/a11y stress hardening belongs to **Step 03**.
- Zero Blender `.glb` changes, zero external barcode CDN/npm dependencies.

---

## 4. Backwards-Compatibility Guardrails
- `window.__ONESHOT__.getViews()` MUST return `['intro_start', 'terminal', 'cv_view', 'orbit']`.
- `#help-drawer` MUST contain exactly `12` chips.
- All 4 `.glb` assets untouched; `CV_VIEW`, `ORBIT`, `SECRETS_TRAP`, `TERMINAL`, palettes, CRT presets, and clickable terminal `projects/` (`cd projects && ls`) MUST remain 100% green across `tests/test_*.mjs`.
