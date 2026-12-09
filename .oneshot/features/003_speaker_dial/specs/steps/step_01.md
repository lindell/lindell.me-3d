# Canonical Step Spec: `step_01` — HUD Removal, 3D Retro Speaker, Dial Animation, Audio & Shell Parity

- **Feature ID:** `003_speaker_dial`
- **Step ID:** `step_01`
- **Title:** Remove Top HUD Bar, Integrate 3D Retro Speaker, Dial Animation, Audio & Authorized Test Updates
- **VISUAL_FIDELITY_GATE:** `false`
- **MAJOR_VISUAL_STEP:** `false`
- **FINAL_STEP:** `false`
- **Tier:** Routine Implementation Step (`max_w1: 4`, `max_w2: 3`)
- **Review Directory:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/003_speaker_dial/reviews/steps/step_01/`

## Scoped Concept & Baseline Targets
- **Feature Concept Art:**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/003_speaker_dial/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/003_speaker_dial/retro_speaker.png`
- **Baseline Reference:**
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/003_speaker_dial/baseline/view_terminal.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/003_speaker_dial/baseline/view_mobile.png`
- **Capture Script to Create & Run:** `/home/lindell/DevZone/lindell_me_3d/tests/capture_feat_003_speaker_dial.mjs`
- **Visual Comparisons:**
  - `comparison_vs_concept.png`: `concepts/features/003_speaker_dial/hero_mockup.png` vs `feat_terminal_off.png`
  - `comparison_before_after.png`: `.oneshot/features/003_speaker_dial/baseline/view_terminal.png` vs `feat_terminal_off.png`

## Verbatim Effective `STYLE_BRIEF`
- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room.
- **Color Palette:**
  - **Sky Gradient (Default `vaporwave`):** Top zenith `#FF4FA0` -> mid sky `#FF7EB6` -> warm horizon haze `#F8A9C2`.
  - **Workstation & Speaker Hardware:** Warm beige-grey CRT & speaker casing `#B8B4AC` (shaded `#9E9A92`, runtime-tuned `#C6C1B8` / `#ABA69E` to match `retro_workstation.glb` seamlessly), dark recessed bezel/grille frame `#5E5B56`, deep grille slot recess `#1E1629`, dark rubber feet `#3B3834`.
  - **Speaker Indicator LED Accents:**
    - **OFF / Muted State:** Vivid retro red emissive LED `#FF3B5C` (unlit base `#2B060D`, additive halo `#FF4D6D` -> `rgba(255, 42, 75, 0)`).
    - **ON / Playing State:** Bright mint-green emissive LED `#00FF98` / `#48FFB2` (unlit base `#021A0D`, additive halo `#48FFB2` -> `rgba(0, 232, 138, 0)`).
- **Lighting & Post-Processing:** Keep existing lights, `PMREMGenerator` IBL (`0.24`), fog (`#F78FBD`, 43..86), `ACESFilmicToneMapping` (`1.05`), and `PixelCrtPass` (`480x270` default) 100% untouched.

## Verbatim Effective `AUDIO_STYLE_BRIEF`
- Subtle, nostalgic late-80s lo-fi vaporwave ambient soundscape paired with crisp tactile retro-computer micro-SFX—100% procedurally synthesized via Web Audio API. Starts **muted** on initial load and unlocks/toggles cleanly via the 3D retro speaker dial (or `audio` terminal command / accessible toggle).
- **`dial_click`:** Tactile mechanical rotary switch detent snap: crisp bandpass-filtered noise click (`2.8kHz`, `Q=3.2`, `12ms`) layered with a woody/plastic detent body thump (`420Hz -> 180Hz` triangle drop on ON; slightly lower `260Hz -> 105Hz` on OFF). Duration `32ms`, Peak `-11 dBFS`. Plays before a tracked `65ms` `ctx.suspend()` grace when turning OFF (cancelled cleanly on re-enable or `dispose()`) so both ON and OFF clicks are distinctly audible.

## Deliverables (In Scope)
1. **Remove Top-Right HUD Bar & Help Drawer:**
   - `index.html`: Remove `<nav id="hud-bar">...</nav>` completely. Add `<button id="speaker-a11y-toggle" type="button" class="sr-only" data-action="speaker-toggle" aria-pressed="false" aria-label="Enable speaker audio">Enable speaker audio</button>` inside `#ui-overlay`.
   - Delete `src/ui/HelpDrawer.ts`.
   - `src/ui/HudOverlay.ts`: Remove `orbitBtn`, `helpBtn`, `audioBtn`, and `HelpDrawer` wiring; retain `TerminalA11yLinks`, `palette` dataset syncing, `body.is-secrets-trap` class syncing, and bind `#speaker-a11y-toggle` to `scene.toggleAudio()` (ignoring clicks while `mode === 'SECRETS_TRAP'`, syncing `aria-pressed`, `aria-label`, textContent, and `disabled` during trap, returning focus cleanly).
   - `src/styles/main.css`: Remove `#hud-bar`, `.hud-pill`, `#help-drawer`, `.help-drawer-*`, `.help-chip*`, and unused `--hud-*` vars/media rules; tighten `#projects-mobile-layer` top inset from `52px` to `12px`; add `body.is-secrets-trap #speaker-a11y-toggle { pointer-events: none; }`.

2. **Create `src/scene/SpeakerDialController.ts`:**
   - Self-contained controller for `retro_speaker.glb`:
     - Binds `SpeakerBody`, `SpeakerDial`, `SpeakerLED` from loaded glTF scene.
     - Applies hardware material tuning matching `retro_workstation.glb` (`Mat_Speaker_Body -> #C6C1B8`, `Mat_Speaker_Shaded -> #ABA69E`), sets `castShadow = true` and `receiveShadow = true` on speaker meshes (`SpeakerLED` does not cast shadow; `toneMapped = false` on `SpeakerLED` material).
     - Attaches additive `SpeakerLED_Halo` billboard/plane (`CanvasTexture` 32×32 white radial glow tinted dynamically via `material.color`, `blending: THREE.AdditiveBlending`, `depthWrite: false`, `toneMapped: false`) slightly proud of `SpeakerLED` local front face, registered for full GPU disposal.
     - **Angles & States:**
       - `OFF` (`audioEnabled = false`): `targetAngleDeg = 145` (`+2.5307 rad` around local `+Z`), LED red (`emissive: #FF3B5C`, `color: #2B060D`, `emissiveIntensity: 1.45`, halo color `#FF4D6D`, halo opacity `0.85`).
       - `ON` (`audioEnabled = true`): `targetAngleDeg = -45` (`-0.7854 rad` around local `+Z`), LED mint-green (`emissive: #00FF98`, `color: #021A0D`, `emissiveIntensity: 1.45 + 0.35 * sin(t * 2*PI/3.0 * 2.0)`, halo color `#48FFB2`, halo opacity `0.85 + 0.15 * sin(...)` synced to the 3.0s harmonic loop).
     - **Punchy Mechanical-Detent Spring-Overshoot Animation (`duration = 0.32s`):**
       - `easeOutBack` with `c1 = 2.55`, `c3 = 3.55`: `eased(t) = 1 + c3 * (t - 1)^3 + c1 * (t - 1)^2`.
       - Smoothly re-targets from current live angle if toggled mid-turn.
     - **Axial Press-In Recoil (`duration = 0.16s`):**
       - Depresses `SpeakerDial.position.z` from `restZ` by `-0.0045m` (peaking sharply around `t = 0.04s` and springing back smoothly to `0.0m` by `t = 0.16s`).
     - **LED Color Transition (`0.18s` cubic ease-out) & Detent Flash (`t = 0.08s..0.22s`):**
       - Interpolates LED base color, emissive color, and halo tint over `0.18s`; adds bell-curve `+1.15` emissive spike (`~2.60` peak) and halo scale pulse `1.0 -> 1.28 -> 1.0`.
     - **Hover Highlight:** `setHovered(boolean)` applies `+0.28` emissive boost and `1.08x` halo scale when hovered.
     - **`prefers-reduced-motion: reduce`:** Instant snap (`0s`) to target angle/color, zero recoil/flash/pulse.
     - Exposes `getHitTargets()`, `setAudioOn(on: boolean, instant?: boolean)`, `setHovered(hovered: boolean)`, `update(dt: number, elapsed: number)`, `getAngleDeg()`, `getLedState(): 'red' | 'green'`, `isTransitioning()`, `reset()`, `dispose()`.

3. **Integrate into `VaporwaveScene.ts`, `RaycastController.ts`, `CameraRig.ts`, `VaporwaveAudio.ts`, `ShellCommands.ts`:**
   - `VaporwaveScene.ts`:
     - Load `retro_speaker` (`${base}assets/models/retro_speaker.glb`) in `loadAssets()`, add to `loadedAssetNames`, `loadedModels`, and `screenOccluders` if relevant, place at `[0.545, 0.420, 0.035]` with `rotation.y = -0.14`, bind `SpeakerDialController`.
     - Add `toggleAudio()`, update `setAudioEnabled(enabled: boolean)` to drive `this.audio.setEnabled(enabled)` AND `this.speakerDial.setAudioOn(enabled)` (also ignoring toggles during `SECRETS_TRAP`), and update `reset()` to reset `audioEnabled = false` (`this.audio.setEnabled(false)` silently or reset cleanly) and `this.speakerDial.reset()`.
     - Remove dead `executeHelpChipCommand()` / `setHelpOpen()` mutation paths (keep `helpOpen: false` constant in `getState()` for backwards compatibility).
     - Add `speakerDialAngleDeg`, `speakerLedState`, `speakerDialTransitioning` to `SceneStateSnapshot`, and `'speaker_dial_turn'` to `activeAnimations` in `getMetrics()`.
     - Handle `ShellEvent` `{ type: 'audio', action: 'on' | 'off' | 'toggle' }` in `handleShellEvent()`.
     - Pass `audioEnabled: this.audioEnabled` into `executeShellCommand(...)`.
   - `RaycastController.ts`:
     - Add `getSpeakerHitTargets`, `onSpeakerHoverChange(hovered: boolean)`, `onSpeakerClick(isTouch: boolean)`.
     - Check speaker hit **ahead of** CRT/keyboard/background in both `TERMINAL` and `ORBIT` modes (pointer move sets `cursor = 'pointer'` + hover highlight; pointer leave / mode change clears hover cleanly).
     - In `ORBIT` mode, clicking the speaker calls `onSpeakerClick(isTouch)` WITHOUT returning to `TERMINAL`.
     - In `TERMINAL` mode, clicking the speaker calls `onSpeakerClick(isTouch)` (keeps focus on `#terminal-input` on desktop; does NOT pop onscreen keyboard on mobile touch).
   - `CameraRig.ts`:
     - Update mobile terminal framing (`viewName === 'terminal' && this.camera.aspect < 0.85`) to `MOBILE_TERMINAL_PRESET = { pos: [0.06, 1.12, 3.16], target: [0.06, 0.72, 0.0], fov: 46 }` (keep all desktop `CAMERA_PRESETS` 100% untouched!).
   - `VaporwaveAudio.ts`:
     - Add `'dial_click'` to `AudioCueId` and `playDialClick(turningOn: boolean)` matching `AUDIO_STYLE_BRIEF`.
     - On `setEnabled(true)`: cancel any pending mute-suspend timer, unlock/resume context, start ambient pad, play `dial_click(true)` (replacing the old `playUiTick(true)` on toggle).
     - On `setEnabled(false)`: stop ambient pad, play `dial_click(false)` cleanly BEFORE suspending `ctx` after a tracked `65ms` `window.setTimeout` (cancelled on re-enable, `stopOminousSequence`, or `dispose()`; do not play click on `reset()` if already disabled, or offer optional `silent` flag on `setEnabled(false, silent)` so `reset()` stays clean).
   - `ShellCommands.ts`:
     - Add `'audio'` and `'music'` to `BUILTIN_COMMANDS`, `MAN_PAGES`, and `help` output (`World: look audio palette crt reboot` + clickable speaker hint), and add `audioEnabled?: boolean` to `ShellExecutionContext`.
     - `audio` (no args) prints `Audio: ON` / `Audio: OFF` and `Usage: audio <on|off|toggle>` (with clickable `on`, `off`, `toggle` options!).
     - `audio on|off|toggle` emits `{ type: 'audio', action }` and prints `[AUDIO] Enabled` / `[AUDIO] Muted` / `[AUDIO] Toggled`.

4. **Authorized Existing Test Updates & New Feature Capture Script:**
   - Update existing tests explicitly authorized in `FEATURE.md` Section 4 (preserving ALL unrelated regression checks!):
     - `tests/test_boot.mjs`
     - `tests/test_camera_cv.mjs`
     - `tests/test_interactions.mjs`
     - `tests/test_e2e_showcase.mjs`
     - `tests/test_feat_001_tmp_secrets_trap.mjs`
     - `tests/test_feat_002_projects_showcase.mjs`
     - `tests/test_terminal.mjs` (only where it checks `[data-action="orbit"]` pill label if applicable)
   - Create `tests/capture_feat_003_speaker_dial.mjs` capturing:
     - `feat_terminal_off.png`, `feat_terminal_on.png`, `feat_speaker_closeup_off.png`, `feat_speaker_closeup_on.png`, `feat_orbit_rear_speaker.png`, `feat_mobile_off.png`, `feat_mobile_on.png`
     - Deterministic 30fps video frames in `_video_frames/speaker_dial_toggle/` (OFF hold -> click ON detent overshoot + recoil + red-to-green LED flash & settle -> ON hold -> click OFF detent return + green-to-red settle) for `make_video.py` -> `speaker_dial_toggle.mp4`!

## Out-of-Scope / Deferred
- Do NOT write `tests/test_feat_003_speaker_dial.mjs` or update `tests/capture_final_showcase.mjs` yet (deferred to `step_03`).
- Do NOT perform deep Brutal Art Director Blender/shader tweaks beyond clean initial assembly (dedicated `step_02` Fidelity Gate handles that).
- Do NOT touch `retro_workstation.glb`, `vaporwave_palm.glb`, `floating_monolith.glb`, `secrets_guardian.glb`, or desktop `CAMERA_PRESETS`.

## Backwards-Compatibility Guardrails
- ALL existing `tests/test_*.mjs` (including `test_clickable_terminal.mjs`, `test_step_02.mjs`, `test_terminal.mjs`, and the updated historical tests) MUST pass 100% in `--smoke-suite`.
- `window.__ONESHOT__.getViews()` remains `['intro_start', 'terminal', 'cv_view', 'orbit']`.
- `helpOpen` remains `false` in `getState()`.
- Zero WebGL geometry/texture/program leaks across `reset()` and `dispose()`.
