# Feature `001_tmp_secrets_trap`: `/tmp/secrets.txt` Dark Guardian Trap Easter Egg

## 1. Feature Summary & Scope
- **Feature ID:** `001_tmp_secrets_trap`
- **Category:** New Interactive Feature & 3D Content (Hidden Terminal Easter Egg + New Low-Poly Blender Creature + Procedural Ominous Audio)
- **Elevator Pitch:** Seeds a hidden `/tmp/secrets.txt` file into the virtual Linux filesystem; running `cat` or `open` on it triggers a `9.4s` cinematic horror-vaporwave trap where the entire screen slowly fades to pitch-black darkness, ominous procedural music starts, a pair of menacing pixelated glowing square eyes materialize and blink 3 times while `"Are you trying to steal?!"` appears and disappears, and then a giant shadowy low-poly mouth opens beneath the eyes and lunges forward to swallow the camera (eyes and jaws together) before automatically rebooting back to the workstation with a cheeky terminal log.
- **Base Site Reference:** [DESIGN.md](../../../DESIGN.md)
- **Rendering Pipeline:** `3D (Blender -> public/assets/models/secrets_guardian.glb)` rendered through the existing full-screen low-res pixelation + CRT scanline WebGL pass (`PixelCrtPass`) + pixel-crisp crimson warning text overlay + procedural Web Audio API ominous score.
- **Requires Pure Visual Fidelity Gate:** `Yes` (`VISUAL_FIDELITY_GATE: true`)

---

## 2. Visual Direction, Style Continuity & Approved Concept Art
*(Note: `iterate-three` passes this verbatim Style Brief to every visual asset and implementation subagent.)*
- **Style Continuity:** `STYLE_BRIEF + Explicit Delta below` (Strict preservation of the existing minimal low-resolution vaporwave pixelation + CRT scanline aesthetic during normal operation, extended with an explicit **Amber-Red Retro Danger** dark-void palette & lighting delta during the `/tmp/secrets.txt` trap sequence.)
- **STYLE_BRIEF (Effective for this Feature):**
  - **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room. During the `/tmp/secrets.txt` trap, the creature (`secrets_guardian.glb`) is ultra-simple and **part of the dark** — zero sculpted brows, zero lit outer face/lip outlines, rendered on the exact same uniform chunky nearest-neighbor low-res pixel grid + horizontal CRT scanlines as the rest of the world.
  - **Color Palette:**
    - **Existing Base Palette (Preserved Verbatim):**
      - Sky Gradient (Default `vaporwave`): Top zenith `#FF4FA0` -> mid sky `#FF7EB6` -> warm horizon haze `#F8A9C2`.
      - Vaporwave Sun: Upper disc `#FFE46B` -> lower horizon glow `#FF9B54`.
      - Checkered Terrain: Foreground `#230A3B` / `#B832D6` / `#7C1FA8` -> distant `#7AE582` / `#3B8675` / `#2A194D`.
      - Workstation Hardware: Warm beige-grey CRT casing `#B8B4AC` (shaded `#9E9A92`), keyboard `#D6D0C4` / `#8E8A82`, matte lavender pedestal `#8B6CE0`, recessed bezel `#5E5B56`.
      - CRT Terminal Screen: `#0D0618` glass, `#6CFFCC` prompt/cursor, `#FF7EB6` header, `#F0E6FF` output, `#B49BFF` dirs, `#FF6E8A` errors.
      - Distant Landmarks: Palm `#4C2468`, floating monolith `#6D54A8` / `#4A347E`.
    - **New Feature Accent Palette (Amber-Red Retro Danger Void):**
      - **Void Darkness:** Pitch-dark midnight void `#05020A`.
      - **Creature Outer Shell & Masking Eyelids:** Unlit/matte pitch-black `#05020A` (and `#08050E` studio base) so outer jaws and inward-slanted eyelids merge seamlessly into the void with zero bright rim or lit eyebrows.
      - **Glowing Square Eyes:** Piercing warning-amber bright core `#FFAA2B` transitioning cleanly in stepped pixel-friendly bands to fiery orange `#FF5E2B` and blood-red outer rim `#FF2A4B`, with cold tiny pitch-black square pupils `#05020A`.
      - **Shadowed Teeth (In the Dark):** Muted ash-lavender/bone tips (`#B8ACBE` max brightness on central front tips only) falling off sharply into dark shadowed violet-plum (`#4E3A4D` -> `#28182E` -> `#05020A`) toward roots and outer mouth corners — NEVER blinding white, emerging eerily out of the blackness.
      - **Throat Abyss:** Deep ominous dark blood-crimson inner throat gradient (`#3D0614` -> `#1F030A`) vanishing into pitch-black `#05020A` at the center depth.
      - **Warning Text (`"Are you trying to steal?!"`):** Stark glowing crimson `#FF2A4B` with subtle hot-red phosphor halo (`rgba(255, 42, 75, 0.55)`).
  - **Lighting, Shadows & IBL Character:**
    - Base scene lighting (warm sunset directional `#FFE4CC`, cool magenta-lavender hemisphere `#FFDCEB`/`#583896`, cool violet rim `#9B7BFF`, PMREM IBL, horizon fog) remains 100% unchanged outside the trap.
    - During the trap, full-screen darkness fade dims the base 3D world and high-res CRT screen smoothly to `#05020A` while the `secrets_guardian` renders in its own dark void stage (or isolated dark lighting pass: zero bright ambient/IBL spillover onto the black jaw shell, a single tightly falloff-limited subtle dim blood-crimson interior point light `#991028` inside the throat/mouth cavity illuminating ONLY the inner facets of the shadowed teeth and throat abyss so the outer jaw remains invisible in the dark, plus unlit/emissive eye irises).
  - **Material, Shader & Post-Processing Look-Dev Strategy:**
    - `THREE.SRGBColorSpace` with `THREE.ACESFilmicToneMapping` (exposure `1.05`).
    - `PixelCrtPass` drives the entire trap rendering so both the glowing square eyes AND the shadowed low-poly jaws/teeth are rendered into the exact same low-resolution `WebGLRenderTarget` (`480x270` default, or active `low`/`mid`/`high` preset) and composited with identical nearest-neighbor pixel blocks, 4×4 Bayer dithering, and `~11%` horizontal CRT scanlines.
    - Pass 3 (the selective high-res CRT screen overlay) receives a `uDarkness` uniform (`0.0 -> 1.0`) so the CRT monitor text fades smoothly into `#05020A` in perfect sync with the low-res world fade during Phase 1 (`0.0s -> 2.4s`), and is skipped while `uDarkness >= 0.999` so zero terminal bleed ever appears behind the creature.
    - Eye iris material uses a sharp pixel-stepped/radial-square emissive texture (`NearestFilter`, `SRGBColorSpace`, `toneMapped: false`) so the amber-to-crimson glow and tiny black square pupil look crisp and blocky through the low-res pixel pass.
  - **Typography & UI Overlay Aesthetic:**
    - Existing `#hud-bar` and `#help-drawer` styling remains unchanged; during the trap sequence `#hud-bar` and `#help-drawer` smoothly fade out (`opacity: 0`, `pointer-events: none`) so the viewport is pure dark immersion.
    - Warning text `"Are you trying to steal?!"` renders in crisp retro pixel-monospace matching the site's `PixelFont` bitmap aesthetic in glowing crimson `#FF2A4B` with subtle red phosphor glow and horizontal scanline integration, centered cleanly in the lower third beneath the eyes on both desktop (`1280x720`) and mobile (`390x844`).
  - **Camera, Framing, Negative Space & Proportions:**
    - Base camera presets (`intro_start`, `terminal`, `cv_view`, `orbit`) remain 100% unchanged.
    - During the trap, the creature spawns directly aligned in front of the active camera (or camera transitions cleanly into a dedicated head-on void framing aligned with `secrets_guardian`), with generous oppressive black negative space around the eyes during Phase 2 (`hero_mockup.png` framing: eyes spanning ~28–32% of viewport width centered at ~44% height from top; `"Are you trying to steal?!"` centered at ~80% height from top) before both eyes and giant gaping jaws rush forward to fill >90% of viewport height and engulf the camera lens (`swallow_climax_mockup.png` framing).
- **Explicit Visual Delta:**
  - Introduces the **Amber-Red Retro Danger** dark-void palette (`#05020A` void, `#FFAA2B`->`#FF2A4B` glowing square eyes, `#B8ACBE`->`#28182E` shadowed teeth, `#3D0614`->`#05020A` throat abyss, `#FF2A4B` crimson pixel-monospace warning text) exclusively while the `/tmp/secrets.txt` trap sequence is active. Outside the trap, the site matches `DESIGN.md` Section 2 with zero visual regression.

### Approved Concept Images
- **Feature Hero Mockup (Eyes + Warning Text in the Dark):** [hero_mockup.png](../../../concepts/features/001_tmp_secrets_trap/hero_mockup.png) — Establishes the exact pitch-black `#05020A` void, ultra-simple inward-slanted glowing amber-to-crimson pixelated square eyes with tiny black square pupils (zero lit eyebrows or frames), generous dark negative space, centered glowing crimson pixel-monospace `"Are you trying to steal?!"`, and uniform low-res pixelation + horizontal CRT scanlines.
- **Swallow Climax Mockup (Giant Mouth + Eyes Lunging):** [swallow_climax_mockup.png](../../../concepts/features/001_tmp_secrets_trap/swallow_climax_mockup.png) — Establishes the exact climax framing where the same glaring pixelated square eyes loom in the upper third while huge jagged shadowed ash-lavender teeth (`#B8ACBE` tips fading into `#28182E`/`#05020A` roots) open around a dim dark blood-crimson throat abyss with zero outer lip outline and uniform chunky pixelation across eyes and teeth alike.
- **Blender 3D Subject Sheet (`secrets_guardian`):** [secrets_guardian.png](../../../concepts/features/001_tmp_secrets_trap/secrets_guardian.png) — Clean 3-view studio turnaround (front ortho, front 3/4 lunge, side 3/4 hinge profile) specifying the flat-shaded low-poly matte pitch-black (`#08050E`/`#05020A`) jaw arches and slanted eyelid shutters, glowing pixelated square eyes, tapered faceted wedge teeth, and stepped octagonal crimson-to-black receding throat tunnel.
- **Base Site Anchor Concepts:** [concepts/hero_mockup.png](../../../concepts/hero_mockup.png), [concepts/environment_style.png](../../../concepts/environment_style.png), [concepts/hero_subject.png](../../../concepts/hero_subject.png)

---

## 3. Interaction, UI & Behavioral Specification
- **Trigger / Entry Point:**
  - Hidden file `/tmp/secrets.txt` seeded in `PORTFOLIO_FILES` inside the already-existing `/tmp` directory (discoverable organically via `ls /`, `ls /tmp`, `cd /tmp && ls`, `find /`, `tree /`, etc. — intentionally NOT listed in `#help-drawer`).
  - Running `cat /tmp/secrets.txt`, `open /tmp/secrets.txt`, `xdg-open /tmp/secrets.txt` (or relative `cat secrets.txt` / `open secrets.txt` from `/tmp`) when NOT piped and NOT invoked with `--raw` emits `{ type: 'secrets_trap' }` and immediately starts the trap sequence.
  - **Action-on-View Pipeline Preservation:** Running `cat --raw /tmp/secrets.txt` or piping `cat /tmp/secrets.txt | grep ...` does NOT trigger the trap; it outputs the decoy plain-text content cleanly to stdout:
    ```text
    [CLASSIFIED // /tmp/secrets.txt]
    ACCESS LEVEL: RESTRICTED
    Nice try. Nothing to steal here.
    ```
  - Triggering `cat /tmp/secrets.txt` when already in `SECRETS_TRAP` mode is a safe no-op. If triggered from `ORBIT` or `CV_VIEW` (e.g., via `window.__ONESHOT__.runCommand('cat /tmp/secrets.txt')`), `FloatingCvView` immediately hides and `OrbitControls` disables before Phase 1 begins.
- **States, Presets & Numeric Parameters (Exact `9.4s` Cinematic Timeline + Auto-Reboot):**
  - New `SceneMode` member: `'SECRETS_TRAP'` (added alongside `'LOADING' | 'INTRO' | 'TERMINAL' | 'CV_VIEW' | 'ORBIT'`).
  - Sub-phases (`SecretsTrapPhase = 'IDLE' | 'DARKENING' | 'EYES_WARNING' | 'MOUTH_SWALLOW' | 'BLACKOUT'`):

  | Sub-Phase | Time Window (`t` sec) | Duration | Exact Visual, Camera, Creature & Text Behavior |
  | :--- | :--- | :--- | :--- |
  | **Trigger Init** | `t = 0.00` | instant | Terminal echoes `[ACCESSING /tmp/secrets.txt...]` in muted/error tint. Input controller locks typing. `#hud-bar` and `#help-drawer` fade out (`opacity: 0`, `pointer-events: none`, `0.6s`). Ominous Web Audio unlocks & fades in. |
  | **`DARKENING`** | `0.00 -> 2.40` | `2.40s` | Full-screen `uWorldDarkness` eases smoothly `0.0 -> 1.0` (`smoothstep` cubic ease-in-out) across both the low-res world pass and high-res CRT screen pass, fading the entire vaporwave scene & CRT monitor slowly into pure pitch-black `#05020A`. Camera holds steady in `terminal` pose (`pos: [0, 0.91, 1.52]`, `fov: 42` desktop / `46` mobile) with subtle slow dread creep (`z` drifts `-0.08m`). |
  | **`EYES_WARNING`** | `2.40 -> 6.80` | `4.40s` | At `t = 2.40`, `secrets_guardian` enters visible void layer centered dead ahead of the camera (jaws completely closed & hidden/scaled to `0`, `ThroatAbyss` intensity `0`, teeth dark/hidden).<br>• **Eyes materialize (`2.40 -> 3.00`):** Eye emissive fade `0.0 -> 1.0` with slight ominous drift closer (`distance: 3.1m -> 2.55m` desktop; `3.8m -> 3.2m` mobile portrait so both eyes fit comfortably with generous dark margins).<br>• **3 Menacing Blinks:** Slanted pitch-black upper & lower eyelids (`EyelidUpperLeft/Right`, `EyelidLowerLeft/Right`) snap shut over `0.07s`, hold `0.04s`, snap open over `0.07s` (`0.18s` total per blink) at **`t = 3.30s`**, **`t = 4.60s`**, and **`t = 5.80s`**.<br>• **Warning Text (`"Are you trying to steal?!"`):** Fades/reveals crisply in glowing crimson pixel-monospace (`#FF2A4B`) from **`t = 3.20s -> 3.55s`** (`opacity: 0 -> 1`), holds visibly from **`3.55s -> 5.95s`** across the blinks, and fades completely out from **`5.95s -> 6.45s`** (`opacity: 1 -> 0`) so from `6.45s -> 6.80s` only the glaring square eyes remain in the pitch dark! |
  | **`MOUTH_SWALLOW`** | `6.80 -> 8.40` | `1.60s` | • **Mouth Reveal & Hinge Open (`6.80 -> 7.30`, `0.50s`):** Directly beneath the glaring eyes, `UpperJaw` and `LowerJaw` unhide and hinge wide open (`upperRotX: 0° -> -24°`, `lowerRotX: 0° -> +36°`, cubic ease-out) while the internal dark crimson throat point light fades `0.0 -> 1.0` (`#991028`, tight distance `2.2m`, decay `2`) revealing the shadowed ash-lavender teeth and deep crimson-to-black throat abyss (`swallow_climax_mockup.png` reached at `t ≈ 7.45s`).<br>• **Camera Swallow Lunge (`7.30 -> 8.20`, `0.90s`):** Entire `secrets_guardian` (eyes + gaping jaws TOGETHER) lunges rapidly forward toward the camera (`distance: 2.55m -> 0.18m`, exponential ease-in `t^2.4`), camera FOV widens dramatically (`42° -> 58°` desktop; `46° -> 62°` mobile) with subtle high-tension micro-shake (`±0.015m` disabled under `prefers-reduced-motion`).<br>• **Snap Shut / Swallow (`8.10 -> 8.40`, `0.30s`):** As the gaping mouth engulfs the camera viewport, `UpperJaw` and `LowerJaw` snap shut rapidly (`-> 0°`) while `uBlackoutOverlay` slams to `1.0` pitch-black `#05020A` at `t = 8.25s`, synced with the deep chomp impact SFX! |
  | **`BLACKOUT`** | `8.40 -> 9.40` | `1.00s` | Pure pitch-black `#05020A` silence / dying sub-bass tail (`1.00s` tense beat). `secrets_guardian` hides and resets its transforms. |
  | **Auto-Reboot Recovery** | `t >= 9.40` | `1.35s` swoop | Darkness lifts (`uWorldDarkness -> 0.0` over `0.45s`), `#hud-bar` restores (`opacity: 1`, `pointer-events: auto`), ominous audio stops cleanly (leaving `[AUDIO]` pill unchanged in whatever state the user had it), terminal appends `[CONNECTION RESET BY GUARDIAN] Nice try.` in error/header colors, and `cameraRig.startIntroSwoop()` launches the signature `1.35s` far-horizon swoop back into `TERMINAL` mode with keyboard focus automatically restored! |

- **Edge Cases & Reduced Motion (`prefers-reduced-motion: reduce`):**
  - Under `prefers-reduced-motion: reduce`, camera shake and sudden FOV punch are disabled, while the readable narrative beat progression (smooth fade to dark -> eyes appear + `"Are you trying to steal?!"` -> mouth opens -> brief blackout -> snap back to `TERMINAL` without swoop motion) still plays cleanly.
  - **Early Abort via `Esc`:** Pressing `Escape` during any active `SECRETS_TRAP` sub-phase immediately aborts the sequence, stops ominous audio cleanly, resets `uWorldDarkness = 0`, hides `secrets_guardian` and warning text, restores `#hud-bar`, logs `[CONNECTION ABORTED]` in the terminal, and snaps/glides cleanly back to `TERMINAL` mode with `#terminal-input` focused.
  - **Window Resize During Trap:** Resizing viewport between desktop (`1280x720`) and mobile (`390x844`) mid-trap seamlessly re-scales the guardian Z-distance (`desktop` vs `mobile` framing multiplier) and re-centers the warning text overlay with zero horizontal overflow or clipping.
- **Controls & Input Modes (Desktop + Mobile):**
  | Input / Control | Binding / Selector | Mobile / Touch | Behavior & Parameters |
  | :--- | :--- | :--- | :--- |
  | Trigger Trap | `cat /tmp/secrets.txt` or `open /tmp/secrets.txt` (or `cd /tmp` then `cat secrets.txt`) | Tap CRT -> type command + Enter | Starts `9.4s` `SECRETS_TRAP` sequence + ominous procedural audio |
  | Safe Raw / Pipe Inspection | `cat --raw /tmp/secrets.txt` or `cat /tmp/secrets.txt \| grep ...` | Same via terminal | Prints classified decoy text without triggering trap |
  | Abort Trap Early | `Escape` key | N/A (plays `9.4s` and auto-reboots cleanly) | Cleanly aborts trap, stops ominous music, restores HUD & returns to `TERMINAL` |
  | Blocked Inputs During Trap | Terminal typing, orbit drag, HUD pills | Same | Locked / `pointer-events: none` during active `SECRETS_TRAP` so user cannot glitch camera or type blindly into the void |
- **HTML/CSS UI & Responsive Changes:**
  - Add a dedicated, non-interactive overlay container `<div id="secrets-warning-layer" aria-live="assertive" aria-hidden="true">` inside `#ui-overlay` (always `pointer-events: none`) containing a crisp pixel-art `<canvas id="secrets-warning-canvas">` (rendered with `image-rendering: pixelated` using the project's own `PixelFont.ts` 5×7 bitmap font in `#FF2A4B` with soft crimson phosphor drop-shadow and subtle horizontal scanlines) + screen-reader text span (`class="sr-only"`).
    - Desktop (`1280x720`): centered horizontally at `bottom: 14.5%` (matching `hero_mockup.png` vertical placement cleanly beneath the eyes), crisp `4x` integer pixel scale (`~540px` wide).
    - Mobile (`390x844`): centered horizontally at `bottom: 18%`, crisp `2x` integer pixel scale (`~270px` wide, guaranteed `< 90%` of `390px` width with zero overflow).
  - Add a CSS modifier class `body.is-secrets-trap` that smoothly fades `#hud-bar` and `#help-drawer` to `opacity: 0; pointer-events: none` during the trap and restores them immediately on exit/reset.
- **Lifecycle & GPU Reset Parity:**
  - `secrets_guardian.glb` is loaded once during `loadAssets()` (pre-warmed, hidden by default `visible = false`, zero per-trigger geometry/material allocations!).
  - `SecretsTrapController.reset()` and `VaporwaveScene.reset()` immediately cancel any active trap phase, reset `uWorldDarkness = 0`, `uBlackout = 0`, hide `secrets_guardian` and `#secrets-warning-layer`, remove `body.is-secrets-trap`, stop ominous audio nodes cleanly, restore base camera FOV/position, and leave GPU `geometries` and `textures` counts 100% identical before and after repeated trap + `reset()` cycles.
  - `SecretsTrapController.dispose()` disposes its dedicated dark-void scene lights/materials/canvas resources cleanly inside `VaporwaveScene.dispose()`.

---

## 4. Codebase Integration Map & Backwards Compatibility
### Files & Modules to Extend / Create
- `src/terminal/PortfolioContent.ts` — Add `{ type: 'trigger_secrets_trap' }` to `FileAction` union; add `/tmp/secrets.txt` entry to `PORTFOLIO_FILES` with `action: { type: 'trigger_secrets_trap' }` and classified decoy `content`.
- `src/terminal/ShellCommands.ts` — Add `{ type: 'secrets_trap' }` to `ShellEvent` union; handle `'trigger_secrets_trap'` in `triggerFileAction()` (emitting `{ type: 'secrets_trap' }` and returning `[ACCESSING /tmp/secrets.txt...]`).
- `src/scene/CameraRig.ts` — Extend `SceneMode` union with `'SECRETS_TRAP'`; expose clean helper `setSecretsTrapActive(active: boolean)` that disables `OrbitControls`, suspends active transitions while in `'SECRETS_TRAP'`, and keeps `CAMERA_PRESETS` and `ViewName` (`'intro_start' | 'terminal' | 'cv_view' | 'orbit'`) 100% untouched.
- `src/scene/PixelCrtPass.ts` — Add uniforms `uWorldDarkness` (`0..1`) and `uBlackout` (`0..1`) to both `CRT_FRAGMENT_SHADER` and `SCREEN_OVERLAY_FRAGMENT_SHADER`, plus optional secondary dark-void creature scene render hook (`renderVoidOverlayScene(voidScene, voidCamera)`) rendered into the SAME low-res `WebGLRenderTarget` right after darkening the world pass and BEFORE Pass 2 nearest-neighbor pixelation + Bayer dithering + CRT scanlines! *(This guarantees the base world dims smoothly to `#05020A`, the high-res CRT screen dims in exact sync, and `secrets_guardian.glb` renders on the EXACT same chunky low-res pixel grid + scanlines as the world with zero z-fighting against the workstation!)*
- `src/scene/SecretsTrapController.ts` *(new module)* — Encapsulates the isolated dark-void `THREE.Scene` holding `secrets_guardian.glb` + its internal dim blood-crimson mouth `PointLight`, exact `9.4s` deterministic timeline (`step(dt)`), 3 blink keyframes, jaw hinge articulation (`UpperJaw` / `LowerJaw`), eye emissive fade & lunge motion, camera FOV/shake modulation, `#secrets-warning-layer` pixel-font canvas rendering (`PixelFont.ts`), and `prefers-reduced-motion` / desktop+mobile framing adaptation.
- `src/audio/VaporwaveAudio.ts` — Add `startOminousSequence()`, `triggerOminousMouthSwell()`, `triggerOminousChomp()`, and `stopOminousSequence()` procedural Web Audio methods. Safely unlocks/creates `AudioContext` on user gesture even if `this.enabled === false` (using a dedicated trap bus connected to `ctx.destination` while temporarily ducking `padGraph` if `this.enabled === true`), then cleanly disconnects and restores state on stop/dispose without flipping `audioEnabled`.
- `src/scene/VaporwaveScene.ts` — Load `public/assets/models/secrets_guardian.glb` in `loadAssets()`, wire `SecretsTrapController`, handle `'secrets_trap'` shell event, wire `Escape` abort during `'SECRETS_TRAP'`, step `SecretsTrapController` inside both RAF loop and deterministic `step(dt)`, clean up in `reset()` and `dispose()`, and expose `secretsTrapPhase` and `secretsTrapTime` in `getState()`.
- `src/ui/HudOverlay.ts` & `src/styles/main.css` & `index.html` — Add `#secrets-warning-layer` + `#secrets-warning-canvas` + `.sr-only` text, `body.is-secrets-trap` HUD hide transition, and mobile `390x844` responsive sizing.
- `src/debug/oneshotBridge.ts` — Preserves all existing methods (`getViews()` stays `['intro_start', 'terminal', 'cv_view', 'orbit']`); `getState()` automatically reflects the new `secretsTrapPhase` and `secretsTrapTime` fields for deterministic stepping and testing.

### Backwards Compatibility & Regression Guardrails
- **Existing Views & Bridge Contract:** `window.__ONESHOT__.getViews()` MUST continue returning `['intro_start', 'terminal', 'cv_view', 'orbit']` verbatim (asserted by `tests/test_boot.mjs`).
- **Existing Assets Untouched:** `retro_workstation.glb`, `vaporwave_palm.glb`, and `floating_monolith.glb` are NOT modified (`revise: none`). `loadedAssets` continues to include all 3 plus `'secrets_guardian'`.
- **Existing UI & Audio Defaults:** `#help-drawer` MUST remain exactly 12 chips (asserted by `tests/test_interactions.mjs`); `[AUDIO]` MUST start muted (`audioEnabled: false`, `aria-pressed="false"`); `#ui-overlay` stays `pointer-events: none` and `#hud-bar` stays `pointer-events: auto` outside the trap.
- **Existing VirtualFS & Terminal Behavior:** Initial `ls` in `/home/johan` (`about.txt  cv.html  projects/  links/`), boot banner, `cat --raw` / pipe rules, and `reset()` restoring initial FS remain 100% unchanged.
- **All 6 Historical Regression Tests Must Pass Untouched:**
  - `tests/test_boot.mjs`
  - `tests/test_step_02.mjs`
  - `tests/test_terminal.mjs`
  - `tests/test_camera_cv.mjs`
  - `tests/test_interactions.mjs`
  - `tests/test_e2e_showcase.mjs`

---

## 5. Asset Delta Manifest (`create` vs. `revise`)

### 5.1 New Assets (`mode: create`)
| Asset ID | Type | Source Path | Export Path | Dimensions / Budget / Axis | Sibling Refs & Modular Contracts | Acceptance Criteria |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `secrets_guardian` | `blender_3d` | `assets_src/secrets_guardian/` (`build.py` + `.blend`) | `public/assets/models/secrets_guardian.glb` | `1.35m W × 1.15m D × 1.25m H` (centered geometric origin `(0, 0, 0)` between eyes & mouth hinge so scaling/lunging toward camera centers naturally); Soft `1,200` / Hard `3,000` tris; `.glb < 150 KB`; `forward_axis_three: "+Z"` (modeled facing Blender `-Y`) | Standalone void entity calibrated to `PerspectiveCamera(fov=42)` at `z = 2.55m -> 0.18m`. **Strict Named Nodes Contract:** `EyeLeft`, `EyeRight` (flat square glowing eye quads with crisp `32x32` pixel-stepped amber `#FFAA2B` -> orange `#FF5E2B` -> blood-red `#FF2A4B` gradient + central `#05020A` square pupil texture, `NearestFilter`, emissive); `EyelidUpperLeft`, `EyelidUpperRight` (pitch-black `#05020A` matte flat-shaded shutters pre-angled inward `~18°` over the top of each eye to create the angry slanted square silhouette via pure occlusion, pivoting/sliding downward for blinks); `EyelidLowerLeft`, `EyelidLowerRight` (matching lower pitch-black blink shutters); `UpperJaw` (rear-pivoted pitch-black matte `#05020A` angular horseshoe arch carrying 8–10 tapered low-poly triangular/diamond-wedge teeth with vertex-colored or gradient-textured ash-lavender tips `#B8ACBE` -> dark shadowed violet roots `#28182E` -> dimmer outer corner teeth `#4E3A4D`); `LowerJaw` (rear-pivoted pitch-black matte `#05020A` lower arch carrying matching lower row of tapered shadowed teeth); `ThroatAbyss` (receding stepped octagonal faceted tunnel behind jaws shaded dark blood-crimson `#3D0614` -> pitch-black `#05020A`). | Matches approved [secrets_guardian.png](../../../concepts/features/001_tmp_secrets_trap/secrets_guardian.png), [hero_mockup.png](../../../concepts/features/001_tmp_secrets_trap/hero_mockup.png), and [swallow_climax_mockup.png](../../../concepts/features/001_tmp_secrets_trap/swallow_climax_mockup.png): zero sculpted lit eyebrows or bright outer lips; pitch-black outer shell vanishes seamlessly in `#05020A` void; clean hinge pivots on `UpperJaw` & `LowerJaw` with zero self-intersection when closed (`0°`) or wide open (`-24° / +36°`); crisp low-poly flat shading; all required named nodes verified in `.oneshot/asset_metadata.json`. |

### 5.2 Revised Existing Assets (`mode: revise`)
None — zero existing `.blend` / `.glb` assets are modified.

---

## 6. Audio Specification Delta
- **AUDIO_STYLE_BRIEF (Effective for this Feature):** Extends `DESIGN.md` Section 8 (`100%` procedural Web Audio API, zero external audio files) with a dark, ominous lo-fi synth-horror sequence triggered exclusively by `/tmp/secrets.txt`. Unlocks `AudioContext` on the terminal `Enter` user gesture even when the `[AUDIO]` HUD toggle is OFF, ducks the ambient vaporwave pad cleanly if `[AUDIO]` is ON, and cleanly tears down all trap audio nodes on sequence completion, `Esc` abort, or `reset()` without altering the user's `[AUDIO]` pill state.
- **New Procedural Audio Cues (added to `src/audio/VaporwaveAudio.ts`):**

| Sound ID | Trigger Event | Acoustic Character (Procedural Web Audio) | Duration | Peak Tier |
| :--- | :--- | :--- | :--- | :--- |
| `ominous_drone` | Trap start (`t = 0.0s`) -> fades out at `t = 9.2s` | Deep detuned minor-2nd + tritone dark synth bass drone (`41.2Hz` E1 sawtooth + `43.65Hz` F1 triangle + `58.27Hz` Bb1 sine) routed through a slow-sweeping resonant low-pass filter (`90Hz -> 380Hz`, `Q = 2.8`) with subtle slow ominous heartbeat pulse LFO (`0.65Hz`) | `9.2s` (or until `Esc`/reset) | `-16 dBFS` |
| `ominous_blink_tick` | Each of the 3 eye blinks (`t = 3.3s, 4.6s, 5.8s`) | Quiet, eerie hollow low-mid wooden/glitch thud (`110Hz -> 55Hz` filtered triangle) underscoring each blink | `65 ms` | `-18 dBFS` |
| `ominous_jaw_swell` | Mouth open & lunge (`t = 6.8s -> 8.2s`) | Rising dissonant dark brass/sawtooth cluster (`82.4Hz` + `87.3Hz` + `116.5Hz`) with filter cutoff opening rapidly (`180Hz -> 1400Hz`) + rising filtered pink-noise void rush | `1.4s` | `-11 dBFS` |
| `ominous_chomp` | Jaws snap shut around camera (`t = 8.2s`) | Visceral low-end sub-boom (`95Hz -> 28Hz` sine drop) layered with short low-passed crunch noise burst (`500Hz` cutoff) decaying into tense blackout silence | `420 ms` | `-8 dBFS` |

---

## 7. Verification, Visual Comparison & Acceptance Criteria
- **New Headless Tests (`tests/test_feat_001_tmp_secrets_trap.mjs`):**
  1. Verifies `/tmp/secrets.txt` exists in `VirtualFs` (`ls /tmp`, `cd /tmp && ls`) and is NOT listed in `#help-drawer` (stays 12 chips).
  2. Verifies safe inspection: `cat --raw /tmp/secrets.txt` and `cat /tmp/secrets.txt | grep -i steal` return decoy classified text and do NOT emit `secrets_trap` or leave `TERMINAL` mode.
  3. Verifies both `cat /tmp/secrets.txt` and `open /tmp/secrets.txt` trigger `mode === 'SECRETS_TRAP'`, emit `lindell:shell-event` `{ type: 'secrets_trap' }`, fade `#hud-bar` (`opacity: 0` / `body.is-secrets-trap`), and lock terminal typing.
  4. Deterministically steps through the entire `9.4s` sequence (`setDeterministic(true)` + `step()`):
     - `t = 1.2s`: `secretsTrapPhase === 'DARKENING'`, sky/viewport luminance dimmed >40% relative to `terminal`.
     - `t = 3.6s`: `secretsTrapPhase === 'EYES_WARNING'`, `#secrets-warning-layer` visible with `"Are you trying to steal?!"`, central dark void pixels `#05020A`, bright amber-red eye pixels present in upper-center region.
     - `t = 3.38s` (mid-blink): eye region luminance drops sharply (proving eyelids close during blink!), then returns bright at `t = 3.6s`.
     - `t = 6.55s`: warning text has disappeared (`opacity === 0`), eyes still glowing in dark.
     - `t = 7.45s`: `secretsTrapPhase === 'MOUTH_SWALLOW'`, shadowed teeth & crimson throat pixels visible below eyes, jaws wide open and lunging closer.
     - `t = 8.6s`: `secretsTrapPhase === 'BLACKOUT'`, entire viewport pitch-black `#05020A`.
     - `t = 9.5s -> 10.9s`: auto-reboot triggers `INTRO` swoop -> lands cleanly in `TERMINAL` mode with `#hud-bar` restored, `[AUDIO]` pill unchanged (`false`), terminal buffer containing `CONNECTION RESET BY GUARDIAN`, and `#terminal-input` focused.
  5. Verifies `Escape` mid-trap (`t = 3.8s`) cleanly aborts back to `TERMINAL` with HUD restored and zero stuck darkness.
  6. Verifies `prefers-reduced-motion: reduce` completes the trap cleanly without camera shake and returns cleanly to `TERMINAL`.
  7. Verifies mobile `390x844` layout during `EYES_WARNING` and `MOUTH_SWALLOW` has zero horizontal overflow (`scrollWidth <= innerWidth`) and warning text fits inside viewport bounds.
  8. Verifies zero GPU memory leaks (`geometries` and `textures` counts identical before/after 3 full trap + `reset()` cycles) and zero console/page/network errors.
- **Feature Capture Script (`tests/capture_feat_001_tmp_secrets_trap.mjs`):**
  - Captures crisp deterministic screenshots on desktop `1280x720`:
    - `feat_darkening_mid.png` (`t = 1.3s`)
    - `feat_eyes_warning.png` (`t = 4.0s` — exact comparison target for `hero_mockup.png`!)
    - `feat_eyes_blink.png` (`t = 4.69s` — proves eyelids close cleanly)
    - `feat_text_gone.png` (`t = 6.55s` — proves `"Are you trying to steal?!"` disappears before mouth opens)
    - `feat_swallow_climax.png` (`t = 7.45s` — exact comparison target for `swallow_climax_mockup.png`!)
    - `feat_blackout.png` (`t = 8.6s`)
    - `feat_post_reboot_terminal.png` (`t = 10.9s` — back at workstation with guardian reset message)
  - Captures mobile `390x844` views:
    - `feat_mobile_eyes_warning.png` (`t = 4.0s`)
    - `feat_mobile_swallow_climax.png` (`t = 7.45s`)
  - Captures `_video_frames/secrets_trap_sequence/` (`10.8s` at 24fps) compiled into an MP4 motion clip showing the complete slow darkening -> blinking eyes + warning text -> text disappear -> giant mouth reveal & lunge -> blackout -> auto-reboot swoop!
- **Visual Comparison Targets:**
  - `comparison_vs_concept.png`: Side-by-side comparisons of live `feat_eyes_warning.png` vs. `concepts/features/001_tmp_secrets_trap/hero_mockup.png` AND live `feat_swallow_climax.png` vs. `concepts/features/001_tmp_secrets_trap/swallow_climax_mockup.png`.
  - `comparison_before_after.png`: Side-by-side comparison of `.oneshot/features/001_tmp_secrets_trap/baseline/` (`terminal` resting view before changes) vs. post-feature `terminal` view proving zero visual regression to the base vaporwave site.
- **Living Spec Sync (`DESIGN.md`):**
  - After verification passes in Phase 5 of `iterate-three`, sync `DESIGN.md` Sections 3 (Portfolio/Action-on-View files + `SECRETS_TRAP` state machine), 5 (new `secrets_guardian.glb` entity), 8 (new ominous procedural audio cues), 9 (Asset Catalog entry for `secrets_guardian`), and 10 (`SecretsTrapController.ts` + `getState()` fields).

---

## 8. Explicit Out of Scope
- Modifying any existing Blender `.glb` models (`retro_workstation.glb`, `vaporwave_palm.glb`, `floating_monolith.glb`).
- Adding `/tmp/secrets.txt` to the `#help-drawer` quick-command palette (it remains a pure hidden Easter egg).
- External `.mp3`/`.wav`/`.ogg` audio downloads or external CDN fonts (all ominous audio is 100% procedural Web Audio API; warning text uses the local `PixelFont.ts` bitmap renderer).
- Persistent browser storage (`localStorage` / cookies) tracking whether the user was caught, or additional horror files beyond `/tmp/secrets.txt`.
- Changing `window.__ONESHOT__.getViews()` or breaking any existing `tests/test_*.mjs` assertions.
