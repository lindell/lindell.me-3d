# Feature `003_speaker_dial`: Remove Top HUD Bar & Add 3D Retro Speaker Audio Dial

## 1. Feature Summary & Scope
- **Feature ID:** `003_speaker_dial`
- **Category:** Interactive Feature + New 3D Content + UI Simplification
- **Elevator Pitch:** Remove the floating top-right HUD pill bar (`LOOK AROUND`, `HELP`, `AUDIO`) and `#help-drawer` so the upper sunset sky stays completely uncluttered, and introduce a chunky low-poly 1980s 3D desktop speaker (`retro_speaker.glb`) resting on the right side of the lavender pedestal beside the CRT monitor. Clicking or tapping the 3D speaker smoothly turns its rotary dial with a punchy mechanical-detent spring-overshoot animation, triggers a crisp detent click SFX, toggles the vaporwave audio/music on or off, and transitions its glowing indicator LED between red (muted/OFF) and bright mint-green (playing/ON).
- **Base Site Reference:** [DESIGN.md](../../../DESIGN.md)
- **Rendering Pipeline:** `3D (Blender -> public/assets/models/retro_speaker.glb)` + Three.js raycast interaction, procedural dial/LED animation, low-res CRT post-pass, and procedural Web Audio API
- **Requires Pure Visual Fidelity Gate:** `Yes` (`VISUAL_FIDELITY_GATE: true`)

---

## 2. Visual Direction, Style Continuity & Approved Concept Art
*(Note: `iterate-three` passes this verbatim Style Brief to every visual asset and implementation subagent.)*
- **Style Continuity:** `Strict match to existing DESIGN.md Section 2 STYLE_BRIEF` (with red/green speaker LED indicator accents and removal of top-right HUD pill bar).
- **STYLE_BRIEF (Effective for this Feature):**
  - **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room.
  - **Color Palette:**
    - **Sky Gradient (Default `vaporwave`):** Top zenith `#FF4FA0` -> mid sky `#FF7EB6` -> warm horizon haze `#F8A9C2` (subtle horizontal gradient banding).
    - **Vaporwave Sun:** Upper disc `#FFE46B` -> lower horizon glow `#FF9B54`.
    - **Checkered Terrain (Near/Foreground):** Deep dark violet `#230A3B` alternating with vivid magenta-purple `#B832D6` and mid violet `#7C1FA8`.
    - **Checkered Terrain (Mid/Distant Hills):** Acid lime-green `#7AE582`, retro teal-green `#3B8675`, and dark indigo `#2A194D` transitioning smoothly over distance with a warm sunset tint band along the transition ridge.
    - **Workstation & Speaker Hardware:** Warm beige-grey CRT & speaker casing `#B8B4AC` (shaded `#9E9A92`, runtime-tuned `#C6C1B8` / `#ABA69E` to match `retro_workstation.glb` seamlessly), slightly warmer beige mechanical keyboard `#D6D0C4` with muted grey modifier keycaps `#8E8A82`, matte lavender-purple stepped pedestal `#8B6CE0` (shaded `#6E4FC2`), dark recessed bezel/grille frame `#5E5B56`, deep grille slot recess `#1E1629`, dark rubber feet `#3B3834`.
    - **Speaker Indicator LED Accents:**
      - **OFF / Muted State:** Vivid retro red emissive LED `#FF3B5C` (unlit base `#2B060D`, additive halo `#FF4D6D` -> `rgba(255, 42, 75, 0)`).
      - **ON / Playing State:** Bright mint-green emissive LED `#00FF98` / `#48FFB2` (unlit base `#021A0D`, additive halo matching `PowerLED_Halo` `#48FFB2` -> `rgba(0, 232, 138, 0)`).
    - **CRT Terminal Screen:** Deep midnight-violet glass `#0D0618`, bright mint-cyan prompt & cursor `#6CFFCC`, soft pink headers/highlights `#FF7EB6`, crisp off-white/lavender output `#F0E6FF`, soft violet directory labels `#B49BFF`, muted error coral `#FF6E8A`.
    - **Distant Landmarks:** Dark sunset-violet palm silhouette `#4C2468`, faceted matte lavender-indigo floating octahedron monolith `#6D54A8` / `#4A347E`.
  - **Lighting, Shadows & IBL Character:**
    - Soft warm sunset key directional light from right-rear-above (`#FFE4CC`, intensity `2.22`, casting crisp soft-edged shadows onto the lavender pedestal, keyboard, and 3D speaker).
    - Cool magenta-lavender hemisphere fill (`sky: #FFDCEB`, `ground: #583896`, intensity `0.80`) plus subtle cool violet rim light (`#9B7BFF`, intensity `0.58`) separating the warm-grey CRT and speaker bevels from the pink sky.
    - Existing procedural `PMREMGenerator` environment map (`environmentIntensity: 0.24`) and horizon fog (`#F78FBD`, near `43`, far `86`).
  - **Material, Shader & Post-Processing Look-Dev Strategy:**
    - `THREE.SRGBColorSpace` with `THREE.ACESFilmicToneMapping` (exposure `1.05`).
    - `retro_speaker.glb` uses clean Principled BSDF matte-satin plastic (`roughness: 0.62–0.68`, `metallic: 0.0`, flat hard-edged low-poly shading with crisp `0.006m–0.008m` chamfers), zero high-resolution textures, and matches `applyWorkstationMaterialTuning()` color balance (`#C6C1B8` body, `#ABA69E` shaded accents) so it belongs to the exact same 1980s hardware family as `retro_workstation.glb`.
    - Rendered inside the main Three.js scene through `PixelCrtPass` (`480x270` default `mid`, `low = 320x180`, `high = 640x360`) so the speaker, dial, and red/green LED receive authentic nearest-neighbor pixelation and horizontal CRT scanlines identically to the CRT monitor.
  - **Typography & UI Overlay Aesthetic:**
    - Zero top-bar HUD overlays in the live viewport — the top-right pink sunset sky is completely clear.
    - Existing floating CV frame (`#cv-floating-frame`), floating Projects cards (`#projects-css3d-layer` / `#projects-mobile-layer`), and `#secrets-warning-layer` remain visually unchanged.
  - **Camera, Framing, Negative Space & Proportions:**
    - Desktop `1280x720` (`terminal` preset untouched: `pos: [0.0, 0.91, 1.52]`, `target: [0.0, 0.822, 0.0]`, `fov: 42`): CRT monitor remains centered at ~78–82% viewport height, and `retro_speaker.glb` sits cleanly on the right side of the lavender pedestal upper deck at `[0.545, 0.420, 0.035]`, rotated `-8°` (`-0.14 rad`) inward toward the viewer, cleanly below the glowing yellow-peach sun with a crisp gap (`~0.032m`) between the CRT right edge and the speaker left face.
    - Mobile portrait `390x844` (`aspect < 0.85`): `MOBILE_TERMINAL_PRESET` adjusts from `pos: [0.0, 1.15, 2.58], target: [0.0, 0.72, 0.0], fov: 46` to `pos: [0.06, 1.12, 3.16], target: [0.06, 0.72, 0.0], fov: 46` so both the full CRT monitor and the 3D speaker on the right pedestal stay 100% inside the `390x844` frame with comfortable touch target size (`>= 44x44px`) and zero clipping.
- **Explicit Visual Delta (if any):**
  - Top-right HUD bar (`#hud-bar`: `LOOK AROUND`, `HELP`, `AUDIO`) and `#help-drawer` are completely removed from the viewport.
  - New 3D `retro_speaker.glb` sits on the right side of the lavender pedestal beside the CRT monitor with a prominent clickable rotary dial and red (OFF) / mint-green (ON) glowing LED.

### Approved Concept Images
- **Feature Hero Mockup:** [hero_mockup.png](../../../concepts/features/003_speaker_dial/hero_mockup.png) — Establishes the exact live desktop composition with the top-right HUD pills completely removed and the chunky 1980s beige-grey 3D speaker resting on the right side of the lavender pedestal (default muted/OFF state: dial pointing down-left at ~7 o'clock, glowing red LED).
- **3D Speaker Turnaround Sheet:** [retro_speaker.png](../../../concepts/features/003_speaker_dial/retro_speaker.png) — Clean 3-view Blender turnaround establishing exact low-poly geometry, chamfered casing, dark horizontal-slatted grille with recessed circular cone shadow, faceted octagonal/12-sided rotary dial with dark indicator groove (`~7 o'clock` OFF left view -> `~1:30` ON center view), circular red/green glowing LED, 4 subtle rubber feet pads, and a **completely plain, smooth chamfered back face** (zero rear grille/vents or jack panels to minimize polygon count).
- **Base Site Anchor Concepts:** [concepts/hero_mockup.png](../../../concepts/hero_mockup.png), [concepts/hero_subject.png](../../../concepts/hero_subject.png)

---

## 3. Interaction, UI & Behavioral Specification
- **Trigger / Entry Point:**
  1. **Direct 3D Click / Tap (Primary):** Clicking or tapping **anywhere on the 3D speaker** (`SpeakerBody`, `SpeakerDial`, or `SpeakerLED`) in `TERMINAL` or `ORBIT` mode toggles site audio ON/OFF (`audioEnabled: false <-> true`).
  2. **Terminal Command (Convenience Parity):** Running `audio` (or alias `music`) in the terminal:
     - `audio` (no args) prints current status (`Audio: ON` or `Audio: OFF`) and usage (`Usage: audio <on|off|toggle>`).
     - `audio on` / `audio off` / `audio toggle` sets audio state AND triggers the exact same 3D dial rotation, recoil, LED transition, and click SFX.
  3. **Accessible Keyboard Fallback:** Visually-hidden (`sr-only`) `<button id="speaker-a11y-toggle" data-action="speaker-toggle">` inside `#ui-overlay` allows keyboard-only / screen-reader users to toggle audio via `Enter`/`Space` with zero visual clutter on screen.

- **States, Presets & Numeric Parameters:**
  - **Initial State (on load & after `reset()`):**
    - `audioEnabled = false` (strictly muted on initial load to respect browser autoplay rules).
    - `speakerDialAngleDeg = 145` (`+145°` = `+2.5307 rad` around local `+Z`, pointer notch pointing down-left at ~7 o'clock, matching `hero_mockup.png` and `retro_speaker.png` left view).
    - `speakerLedState = 'red'` (`emissive: #FF3B5C`, `color: #2B060D`, `emissiveIntensity: 1.45`, halo tint `#FF4D6D`, halo opacity `0.85`).
  - **ON / Playing State:**
    - `audioEnabled = true` (`ambient_pad` playing + key/cmd/camera/UI SFX active).
    - `speakerDialAngleDeg = -45` (`-45°` = `-0.7854 rad` around local `+Z`, pointer notch pointing up-right at ~1:30, matching `retro_speaker.png` center view; total bold **`190°` clockwise sweep** from `+145°` to `-45°`).
    - `speakerLedState = 'green'` (`emissive: #00FF98`, `color: #021A0D`, `emissiveIntensity: 1.45 + 0.35 * sin(t * 2*PI/3.0 * 2.0)`, halo tint `#48FFB2`, halo opacity `0.85 + 0.15 * sin(...)` — synced cleanly to the 3.0s harmonic loop!).
  - **Impactful Mechanical-Detent Dial Animation (`duration = 0.32s`):**
    - **Rotation Curve (High-Torque Spring Overshoot / Mechanical Detent):**
      - Uses a punchy `easeOutBack` mechanical-detent curve with overshoot constant `c1 = 2.55` (`c3 = c1 + 1 = 3.55`):
        - `eased(t) = 1 + c3 * (t - 1)^3 + c1 * (t - 1)^2` for `t in [0, 1]`.
        - Reaches peak overshoot of ~`1.115` around `t ≈ 0.52` (`~21°` past the target angle: sweeps down to `-66°` before snapping decisively back into the `-45°` detent when turning ON; sweeps to `+166°` before snapping into `+145°` when turning OFF).
      - If clicked mid-transition, smoothly re-targets from the current live angle to the new target angle over a fresh `0.32s` detent curve (zero jarring snap or broken state).
    - **Axial Press-In Recoil (`duration = 0.16s`):**
      - On every toggle, `SpeakerDial` depresses inward along local `-Z` by **`-0.0045m`** (`peak at t = 0.04s`) and springs back smoothly to `0.0m` by `t = 0.16s` (`sin(PI * min(1, t/0.16))` weighted decay) so the knob feels physically pressed and clicked!
    - **LED Color Transition & Detent Switch Flash (`duration = 0.18s`):**
      - LED base color, emissive color, and additive `SpeakerLED_Halo` tint smoothly interpolate over `0.18s` (cubic ease-out) from RED (`#FF3B5C`) to GREEN (`#00FF98`) (or reverse when muting).
      - Right as the dial clicks past its mechanical detent (`t = 0.08s..0.22s`), LED `emissiveIntensity` spikes briefly with a crisp bell-curve flash (`+1.15` peak -> `~2.60` max intensity, halo scale pulses `1.0 -> 1.28 -> 1.0`) before settling into its steady/breathing level (`1.45`).
    - **Hover Feedback (Desktop Mouse):**
      - Hovering over the 3D speaker in `TERMINAL` or `ORBIT` mode sets `canvas.style.cursor = 'pointer'` and applies a subtle `+0.28` emissive boost on `SpeakerLED` (plus subtle `+8%` halo scale) so the speaker immediately communicates interactivity without cluttering the scene with tooltips or badges.
    - **`prefers-reduced-motion: reduce`:**
      - Immediately snaps `SpeakerDial` angle to target (`-45°` or `+145°`), skips axial recoil and flash spike, and switches `SpeakerLED` + halo color instantaneously (`0s`) between red and green while still toggling audio cleanly.
  - **Interaction During Special Modes:**
    - **`TERMINAL` mode:** Clicking the 3D speaker toggles audio and keeps focus on `#terminal-input` (on desktop) without triggering background blur or keyboard pop-up on mobile touch.
    - **`ORBIT` mode:** Clicking the 3D speaker toggles audio **without** exiting `ORBIT` mode (clicking the CRT monitor or keyboard still glides back to `TERMINAL` mode; pressing `Esc` still returns to `TERMINAL`).
    - **`SECRETS_TRAP` mode:** 3D speaker clicks and `#speaker-a11y-toggle` are ignored/disabled while `mode === 'SECRETS_TRAP'`; just like before, the trap's isolated ominous audio bus does not alter `audioEnabled` or the speaker dial/LED state (if audio was ON before the trap, `audioEnabled: true`, green LED, and `-45°` dial persist after auto-reboot!).
    - **`CV_VIEW` & `PROJECTS_VIEW`:** The speaker sits out of the 90°-left / 90°-right camera framing; backdrop clicks still close `CV_VIEW` / `PROJECTS_VIEW` cleanly.

- **Controls & Input Modes (Desktop + Mobile):**
  | Input / Control | Binding / Selector | Mobile / Touch | Behavior & Parameters |
  | :--- | :--- | :--- | :--- |
  | Toggle Audio (3D Speaker) | Click raycast on `retro_speaker` (`SpeakerBody`, `SpeakerDial`, `SpeakerLED`) | Tap on 3D speaker (`<= 12px` drag threshold) | Toggles `audioEnabled`; plays `0.32s` detent overshoot dial rotation (`+145° <-> -45°`), `0.16s` axial recoil, `0.18s` red <-> green LED transition + flash, and `dial_click` SFX. Works in `TERMINAL` and `ORBIT` modes without changing camera mode. |
  | Hover 3D Speaker | Mouse move over `retro_speaker` | N/A | Shows `cursor: pointer` and subtle LED hover highlight (`+0.28` emissive, `1.08x` halo scale). |
  | Terminal Audio Command | `audio [on\|off\|toggle]` / `music [...]` | Via mobile onscreen keyboard | Prints audio state or toggles audio + animates 3D speaker dial & LED identically to clicking the speaker. |
  | Keyboard A11y Toggle | `#speaker-a11y-toggle` (`[data-action="speaker-toggle"]`) | Screen reader tap | Visually hidden (`sr-only`), synced `aria-pressed` & `aria-label`, toggles audio + 3D speaker dial & LED. |
  | Orbit / Help Access | Terminal commands `look`, `orbit`, `help` + clickable terminal items (`help` underlined link in welcome banner) | Tap `help` on CRT screen or type via keyboard | Replaces removed top-bar `LOOK AROUND` and `HELP` pills cleanly; `Esc` still exits `ORBIT`, `CV_VIEW`, and `PROJECTS_VIEW`. |

- **HTML/CSS UI & Responsive Changes:**
  - **`index.html`:** Remove `<nav id="hud-bar">...</nav>` completely (all 3 pills: `LOOK AROUND`, `HELP`, `AUDIO`). Add `<button id="speaker-a11y-toggle" type="button" class="sr-only" data-action="speaker-toggle" aria-pressed="false" aria-label="Enable speaker audio">Enable speaker audio</button>` inside `#ui-overlay`.
  - **`src/ui/HudOverlay.ts`:** Remove all `orbitBtn`, `helpBtn`, `audioBtn`, and `HelpDrawer` wiring; retain `TerminalA11yLinks`, `palette` dataset syncing, `body.is-secrets-trap` class syncing, and bind `#speaker-a11y-toggle` to `scene.toggleAudio()`.
  - **`src/ui/HelpDrawer.ts`:** Remove file (no longer referenced anywhere).
  - **`src/styles/main.css`:** Remove `#hud-bar`, `.hud-pill`, `#help-drawer`, `.help-drawer-*`, and `.help-chip*` styles; tighten `#projects-mobile-layer` top inset from `52px` to `12px` since `#hud-bar` no longer occupies the top edge; disable `#speaker-a11y-toggle` during `body.is-secrets-trap`.

- **Lifecycle & GPU Reset Parity:**
  - `retro_speaker.glb` meshes, geometries, materials, and `SpeakerLED_Halo` `CanvasTexture` + `PlaneGeometry` + `MeshBasicMaterial` are registered in `loadedModels` / scene disposal list so `dispose()` frees 100% of GPU buffers and textures with zero leaks.
  - `window.__ONESHOT__.reset()` immediately resets `audioEnabled = false` (muting Web Audio), cancels any in-progress dial animation, snaps `SpeakerDial` to `+145°` (`zOffset = 0`), snaps `SpeakerLED` + halo to `'red'` (`emissiveIntensity = 1.45`), and clears speaker hover state.

---

## 4. Codebase Integration Map & Backwards Compatibility
### Files & Modules to Extend / Modify
- `assets_src/retro_speaker/build.py` *(new)* — Deterministic Blender Python generator creating `assets_src/retro_speaker/retro_speaker.blend` and exporting `public/assets/models/retro_speaker.glb` with named nodes `SpeakerBody`, `SpeakerDial` (local origin at shaft pivot!), `SpeakerLED`.
- `src/scene/SpeakerDialController.ts` *(new)* — Self-contained controller encapsulating `retro_speaker` binding, material tuning, `SpeakerLED_Halo` attachment, hover highlight, punchy `0.32s` mechanical-detent spring-overshoot rotation (`+145° <-> -45°`), `0.16s` axial recoil, `0.18s` red <-> green LED + halo transition + flash, `prefers-reduced-motion` instant snap, deterministic `update(dt, elapsed)`, `reset()`, and `dispose()`.
- `src/scene/VaporwaveScene.ts` — Load `retro_speaker.glb` in `loadAssets()`, position at `[0.545, 0.420, 0.035]` with `rotation.y = -0.14`, wire `SpeakerDialController`, register speaker meshes as `speakerHitTargets` in `RaycastController`, add `toggleAudio()`, handle `ShellEvent` `{ type: 'audio', action: 'on' | 'off' | 'toggle' }`, remove dead `executeHelpChipCommand()`/`helpOpen` mutation paths (keeping `helpOpen: false` in `getState()`), and expose `speakerDialAngleDeg`, `speakerLedState`, `speakerDialTransitioning` in `SceneStateSnapshot` and `'speaker_dial_turn'` in `activeAnimations`.
- `src/scene/CameraRig.ts` — Update ONLY `MOBILE_TERMINAL_PRESET` to `{ pos: [0.06, 1.12, 3.16], target: [0.06, 0.72, 0.0], fov: 46 }` so the 3D speaker is 100% visible & tappable on `390x844` mobile; keep all desktop presets (`intro_start`, `terminal`, `cv_view`, `projects_view`, `orbit`) 100% untouched.
- `src/interaction/RaycastController.ts` — Add `getSpeakerHitTargets`, `onSpeakerHoverChange(hovered: boolean)`, and `onSpeakerClick(isTouch: boolean)` with hit priority ahead of background/CRT clicks in both `TERMINAL` and `ORBIT` modes.
- `src/audio/VaporwaveAudio.ts` — Add `dial_click` to `AudioCueId` and `playDialClick(turningOn: boolean)` procedural detent snap SFX; on mute (`setEnabled(false)`), play `dial_click(false)` and delay `ctx.suspend()` by `65ms` (tracked timer cancelled cleanly on re-enable or `dispose()`) so the OFF detent click is crisply audible.
- `src/terminal/ShellCommands.ts` — Add `audio` (and `music` alias) built-in command + man page; update `help` output to note clicking the 3D speaker dial (or running `audio`) and running `look`/`orbit`.
- `index.html`, `src/ui/HudOverlay.ts`, `src/styles/main.css` — Remove `#hud-bar` and `#help-drawer` (delete `src/ui/HelpDrawer.ts`); wire `#speaker-a11y-toggle`.
- `src/debug/oneshotBridge.ts` — No breaking API changes; `getState()` automatically returns the extended speaker telemetry alongside existing fields (`helpOpen: false` preserved).

### Backwards Compatibility & Regression Guardrails
- **Untouched Assets & Presets:**
  - `public/assets/models/retro_workstation.glb`, `vaporwave_palm.glb`, `floating_monolith.glb`, and `secrets_guardian.glb` remain **100% untouched** (zero Blender revisions to existing models).
  - Desktop `CAMERA_PRESETS` (`intro_start`, `terminal`, `cv_view`, `projects_view`, `orbit`) and `window.__ONESHOT__.getViews()` (`['intro_start', 'terminal', 'cv_view', 'orbit']`) remain **100% untouched**.
  - All existing terminal commands, clickable terminal items (`tests/test_clickable_terminal.mjs`), `CV_VIEW`, `PROJECTS_VIEW`, `ORBIT` drag/CRT-click return, and `/tmp/secrets.txt` guardian trap remain fully functional.
- **Authorized Updates to Existing Tests (explicitly approved by user in Stage 2):**
  Because `#hud-bar` (`[data-action="orbit"]`, `[data-action="help"]`, `[data-action="audio"]`) and `#help-drawer` are intentionally removed, the following existing test scripts and capture helper MUST be updated to reflect the new design while preserving every other regression assertion:
  - `tests/test_boot.mjs` — Assert `#hud-bar` and `#help-drawer` are absent; verify `look` command enters `ORBIT` and clicking the 3D speaker (or `#speaker-a11y-toggle`) toggles `audioEnabled`.
  - `tests/test_camera_cv.mjs` — Replace `[data-action="orbit"]` pill clicks with `window.__ONESHOT__.runCommand('look')` / `setView('orbit')`; keep CV view, OrbitControls drag, and CRT raycast click-to-return assertions intact.
  - `tests/test_interactions.mjs` — Remove `#help-drawer` chip tests (assert `#hud-bar` and `#help-drawer` do not exist); verify `help` terminal output, `look`/`orbit` via terminal, audio toggle via 3D speaker click + `audio` command, and mobile `390x844` layout + clickable CRT/speaker interaction.
  - `tests/test_e2e_showcase.mjs` — Replace `[data-action="orbit"]` / `#hud-bar` / `#help-drawer` assertions with terminal `look` command, `#hud-bar === null`, `#speaker-a11y-toggle` a11y checks, and 3D speaker click verification.
  - `tests/test_feat_001_tmp_secrets_trap.mjs` — Remove `#hud-bar` opacity / `#help-drawer` chip count checks (assert both are absent); use 3D speaker click (or `audio on`/`off`) to test `audioEnabled: true` persistence across trap auto-reboot and verify speaker clicks are ignored during `SECRETS_TRAP`.
  - `tests/test_feat_002_projects_showcase.mjs` — Replace `[data-action="help"]` chip `projects` & `[data-action="orbit"]` pill clicks with terminal `projects` and `look` commands; keep all 4 project cards, CODE128B live barcode clock, mobile stack, and mutual-exclusivity checks intact.
  - `tests/capture_final_showcase.mjs` — Remove `#help-drawer` and `[data-action="orbit"]` clicks; use `setView('orbit')` and include 3D speaker ON state capture if appropriate.
  - `tests/test_terminal.mjs`, `tests/test_clickable_terminal.mjs`, `tests/test_step_02.mjs` — Keep green (only update `test_terminal.mjs` line ~305 if it reads `[data-action="orbit"]` pill label after `look` command).

---

## 5. Asset Delta Manifest (`create` vs. `revise`)

### 5.1 New Assets (`mode: create`)
| Asset ID | Type (`blender_3d` / `blender_2d` / `ui_2d` / `audio`) | Source Path | Export Path | Dimensions / Budget / Audio Tier | Sibling Refs & Modular Contracts | Acceptance Criteria |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `retro_speaker` | `blender_3d` | `assets_src/retro_speaker/build.py` -> `assets_src/retro_speaker/retro_speaker.blend` | `public/assets/models/retro_speaker.glb` | `0.165m W × 0.155m D × 0.275m H` (Y-up; origin `(0, 0, 0)` at bottom-center flush on rubber feet `Y = 0.0`); `forward_axis_three: "+Z"` (modeled facing Blender `-Y`); Soft/Hard tri budget: **`800 / 1,800` tris**; `.glb` web payload **`<= 100 KB`** | Matches `retro_workstation` hardware materials (`Mat_Speaker_Body` `#B8B4AC`, `Mat_Speaker_Shaded` `#9E9A92`, `Mat_Speaker_BezelDark` `#5E5B56`, `Mat_Speaker_Recess` `#1E1629`, `Mat_Speaker_Foot` `#3B3834`, `Mat_Speaker_LED` `#FF3B5C` emissive). **Strict Named Nodes:** `SpeakerBody` (chamfered cabinet + front slatted horizontal grille of 8–9 louvers + recessed circular cone shadow behind slats + 4 rubber feet + **plain smooth chamfered back face with zero vents/jacks**), `SpeakerDial` (12-sided faceted cylindrical knob with crisp recessed dark pointer groove oriented vertically toward `+Y` / 12 o'clock at `rotation.z = 0`, **local object origin strictly at the exact dial rotational shaft center** `(-0.024, 0.064, +0.0775)` in Three.js Y-up!), `SpeakerLED` (8-sided circular emissive lens at `(+0.046, 0.088, +0.0785)` in Three.js Y-up). | Matches [retro_speaker.png](../../../concepts/features/003_speaker_dial/retro_speaker.png) across front 3/4, front ortho, and clean plain back 3/4 views; zero open holes/flipped normals; `SpeakerDial` rotates cleanly around local Z with zero wobble; sits flush on `retro_workstation` pedestal upper deck (`Y = 0.420`) with zero clipping or overhang. |

### 5.2 Revised Existing Assets (`mode: revise`)
None — zero existing `.blend` / `.glb` assets are modified. `retro_workstation.glb`, `vaporwave_palm.glb`, `floating_monolith.glb`, and `secrets_guardian.glb` remain untouched.

---

## 6. Audio Specification Delta
- **AUDIO_STYLE_BRIEF (Effective for this Feature):** Subtle, nostalgic late-80s lo-fi vaporwave ambient soundscape paired with crisp tactile retro-computer micro-SFX—100% procedurally synthesized via Web Audio API (zero external audio file downloads). Starts **muted** on initial load and unlocks/toggles cleanly via the 3D retro speaker dial (or `audio` terminal command / accessible toggle).
- **New / Revised Audio Assets:**

| Sound ID | Trigger Event | Acoustic Character (Procedural Web Audio) | Duration | Peak Tier |
| :--- | :--- | :--- | :--- | :--- |
| `dial_click` | 3D speaker clicked / tapped or `audio on\|off\|toggle` executed | Tactile mechanical rotary switch detent snap: crisp bandpass-filtered noise click (`2.8kHz`, `Q=3.2`, `12ms`) layered with a woody/plastic detent body thump (`420Hz -> 180Hz` triangle drop on ON; slightly lower `260Hz -> 105Hz` on OFF). Plays before the `65ms` suspend grace when turning OFF so both ON and OFF clicks are distinctly heard. | `32 ms` | `-11 dBFS` |

---

## 7. Verification, Visual Comparison & Acceptance Criteria
- **New Headless Tests (`tests/test_feat_003_speaker_dial.mjs`):**
  1. **Top-Bar Removal & Clean Sky:** Assert `document.getElementById('hud-bar') === null`, `document.getElementById('help-drawer') === null`, and zero `[data-action="orbit|help|audio"]` buttons exist in DOM.
  2. **Initial Speaker State & Loaded Asset:** Assert `loadedAssets` includes `'retro_speaker'`, `audioEnabled === false`, `speakerLedState === 'red'`, `Math.abs(speakerDialAngleDeg - 145) < 1`, and `helpOpen === false`.
  3. **3D Speaker Hover & Click Toggle (Desktop `TERMINAL`):** Project 3D speaker center to screen coordinates, dispatch mouse move (assert `cursor === 'pointer'`), click to turn ON, step deterministically across `t = 0.0, 0.16s, 0.32s` asserting:
     - `audioEnabled === true`, `speakerLedState === 'green'`, `speakerDialTransitioning === true` mid-turn, **overshoot past `-45°` (angle `< -50°`)** around `t = 0.16s`, and settled cleanly at **`-45° ± 0.5°`** by `t = 0.36s`.
     - Click again to turn OFF: asserts `audioEnabled === false`, `speakerLedState === 'red'`, **overshoot past `+145°` (angle `> +150°`)** mid-turn, settled at **`+145° ± 0.5°`**.
  4. **3D Speaker Click in `ORBIT` Mode:** Enter `ORBIT` via `runCommand('look')`, project speaker in orbit camera, click speaker -> asserts `audioEnabled` toggles cleanly while `mode` stays `'ORBIT'` (does NOT kick user out of orbit).
  5. **Terminal `audio` Command Parity:** Run `audio on`, `audio`, `audio off`, `audio toggle` and verify terminal output + synchronized 3D speaker dial angle & LED color.
  6. **Accessible Keyboard Toggle & `SECRETS_TRAP` Guard:** Verify `#speaker-a11y-toggle` is visually hidden (`sr-only`), synced `aria-pressed`, toggles audio cleanly, and is ignored during `SECRETS_TRAP` (and `audioEnabled: true` persists across trap auto-reboot).
  7. **Mobile `390x844` Visibility & Touch Tap:** Resize to `390x844`, project `retro_speaker` bounding box into screen space -> assert 100% of speaker bounds fall inside `[0..390] × [0..844]` with bounding box width `>= 44px` and height `>= 60px`; dispatch real touch tap on speaker -> assert `audioEnabled` toggles cleanly without opening onscreen keyboard.
  8. **Reduced Motion & GPU Reset Parity:** Verify `prefers-reduced-motion: reduce` snaps dial angle instantaneously (`0s`); run `reset()` 3× and assert `audioEnabled === false`, `speakerLedState === 'red'`, `speakerDialAngleDeg === 145`, and zero geometry/texture/program leaks.
- **Feature Capture Script (`tests/capture_feat_003_speaker_dial.mjs`):**
  - Desktop `1280x720`:
    - `feat_terminal_off.png` (default muted state: clean sky, speaker on right pedestal with dial at ~7 o'clock and glowing red LED)
    - `feat_terminal_on.png` (playing state: dial rotated clockwise to ~1:30 and glowing mint-green LED)
    - `feat_speaker_closeup_off.png` & `feat_speaker_closeup_on.png` (tight grounding & detail closeups of `retro_speaker` resting flush on lavender pedestal beside CRT bezel)
    - `feat_orbit_rear_speaker.png` (orbit view verifying clean plain chamfered speaker back & pedestal grounding)
  - Mobile `390x844`:
    - `feat_mobile_off.png` & `feat_mobile_on.png` (proving full CRT + speaker visibility and red -> green LED change on portrait mobile)
  - Video Motion Capture (`_video_frames/speaker_dial_toggle/` -> `speaker_dial_toggle.mp4`):
    - Deterministic 30fps capture showing OFF (red LED, 7 o'clock) -> click -> punchy mechanical-detent overshoot rotation + recoil + red-to-green LED flash & settle -> hold ON -> click -> return rotation & green-to-red settle!
- **Visual Comparison Targets:**
  - `comparison_vs_concept.png`: Compare live `feat_terminal_off.png` against [concepts/features/003_speaker_dial/hero_mockup.png](../../../concepts/features/003_speaker_dial/hero_mockup.png)
  - `comparison_before_after.png`: Compare `.oneshot/features/003_speaker_dial/baseline/view_terminal.png` (with old top HUD bar, no speaker) against live `feat_terminal_off.png` (clean sky, new 3D speaker)
- **Living Spec Sync (`DESIGN.md`):**
  - Update Sections 1, 2, 3, 4, 5, 7, 8, 9, 10, and `Iteration History` in `DESIGN.md` during Phase 5 to document removal of `#hud-bar`/`#help-drawer`, addition of `retro_speaker.glb`, `SpeakerDialController.ts`, `dial_click` audio cue, `audio` shell command, updated `MOBILE_TERMINAL_PRESET`, and updated `window.__ONESHOT__.getState()` fields.

---

## 8. Explicit Out of Scope
- Continuous drag-to-adjust analog volume slider (clicking/toggling ON <-> OFF with the animated rotary dial is the exact scope; no multi-level volume dragging or mixer UI).
- Audio equalizer bars, spectrum visualizer, or track-selector/playlist switcher (existing procedural vaporwave `ambient_pad` + retro SFX remain the audio content).
- Second speaker on the left side of the monitor (single desktop speaker on the right side of the pedestal only, matching `hero_mockup.png`).
- Rear audio cables, plugs, vents, or rear buttons on `retro_speaker.glb` (explicitly kept plain chamfered back face to save polygons).
- Modifying `retro_workstation.glb` geometry, UVs, or desktop `terminal` / `cv_view` / `projects_view` / `orbit` camera presets.
