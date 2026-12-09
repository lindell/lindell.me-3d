# Canonical Step Spec: `step_01` — `/tmp/secrets.txt` Trigger, Dark-Void Render Pipeline, `SecretsTrapController` & Warning Overlay

- **Feature ID:** `001_tmp_secrets_trap`
- **Step ID:** `step_01`
- **Step Flags:** `VISUAL_FIDELITY_GATE: false`, `MAJOR_VISUAL_STEP: false` (`max_w1 = 4`, `max_w2 = 3`, Standard Art Director Mode, up to `2` `[ASSET_REVISION]` escalations)
- **Relevant Concepts (MUST Inspect):**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/001_tmp_secrets_trap/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/001_tmp_secrets_trap/swallow_climax_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/hero_mockup.png`
- **Baseline Reference:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/001_tmp_secrets_trap/baseline/view_terminal.png`

---

## 1. Verbatim `STYLE_BRIEF`
- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room. During the `/tmp/secrets.txt` trap, the creature (`secrets_guardian.glb`) is ultra-simple and **part of the dark** — zero sculpted brows, zero lit outer face/lip outlines, rendered on the exact same uniform chunky nearest-neighbor low-res pixel grid + horizontal CRT scanlines as the rest of the world.
- **New Feature Accent Palette (Amber-Red Retro Danger Void):**
  - **Void Darkness:** Pitch-dark midnight void `#05020A`.
  - **Creature Outer Shell & Masking Eyelids:** Unlit/matte pitch-black `#05020A` (and `#08050E` studio base) so outer jaws and inward-slanted eyelids merge seamlessly into the void with zero bright rim or lit eyebrows.
  - **Glowing Square Eyes:** Piercing warning-amber bright core `#FFAA2B` transitioning cleanly in stepped pixel-friendly bands to fiery orange `#FF5E2B` and blood-red outer rim `#FF2A4B`, with cold tiny pitch-black square pupils `#05020A`.
  - **Shadowed Teeth (In the Dark):** Muted ash-lavender/bone tips (`#B8ACBE` max brightness on central front tips only) falling off sharply into dark shadowed violet-plum (`#4E3A4D` -> `#28182E` -> `#05020A`) toward roots and outer mouth corners — NEVER blinding white, emerging eerily out of the blackness.
  - **Throat Abyss:** Deep ominous dark blood-crimson inner throat gradient (`#3D0614` -> `#1F030A`) vanishing into pitch-black `#05020A` at the center depth.
  - **Warning Text (`"Are you trying to steal?!"`):** Stark glowing crimson `#FF2A4B` with subtle hot-red phosphor halo (`rgba(255, 42, 75, 0.55)`).

---

## 2. Scope & Deliverables
1. **Virtual Filesystem & Shell Command Trigger (`src/terminal/PortfolioContent.ts`, `src/terminal/ShellCommands.ts`):**
   - Extend `FileAction` union with `{ type: 'trigger_secrets_trap' }`.
   - Add `/tmp/secrets.txt` to `PORTFOLIO_FILES` (inside existing `/tmp` directory) with `action: { type: 'trigger_secrets_trap' }` and decoy content:
     ```text
     [CLASSIFIED // /tmp/secrets.txt]
     ACCESS LEVEL: RESTRICTED
     Nice try. Nothing to steal here.
     ```
   - Extend `ShellEvent` union with `{ type: 'secrets_trap' }`.
   - Handle `action.type === 'trigger_secrets_trap'` in `triggerFileAction()`: emit `{ type: 'secrets_trap' }` and return `[line('[ACCESSING /tmp/secrets.txt...]', 'error')]`.
   - Preserve exact action-on-view rules: `cat --raw /tmp/secrets.txt` and `cat /tmp/secrets.txt | grep ...` print the decoy text cleanly WITHOUT emitting `secrets_trap`.
   - Do NOT add `/tmp/secrets.txt` to `#help-drawer` (must stay exactly 12 chips).

2. **CameraRig State Extension (`src/scene/CameraRig.ts`):**
   - Extend `SceneMode` union with `'SECRETS_TRAP'`.
   - Add `setSecretsTrapActive(active: boolean)` (or `enterSecretsTrap()` / `exitSecretsTrap()`): cancels any active transition, disables `OrbitControls`, suspends `handleResize` camera snapping onto workstation presets while in `'SECRETS_TRAP'` (still updates projection matrix), and switches `mode` to `'SECRETS_TRAP'`.
   - Keep `CAMERA_PRESETS` and `ViewName` (`'intro_start' | 'terminal' | 'cv_view' | 'orbit'`) 100% untouched.

3. **Dark-Void & Darkness Fade Rendering Hook (`src/scene/PixelCrtPass.ts`):**
   - Add uniforms `uWorldDarkness` (`0.0..1.0`, default `0.0`) and `uBlackout` (`0.0..1.0`, default `0.0`) to `CRT_FRAGMENT_SHADER`, and `uWorldDarkness` (`0.0..1.0`, default `0.0`) to `SCREEN_OVERLAY_FRAGMENT_SHADER` (mixing cleanly toward `#05020A` pitch-black void).
   - Add `setDarkness(worldDarkness: number, blackout: number)` and `setVoidOverlay(voidScene: THREE.Scene, voidCamera: THREE.Camera, isActive: () => boolean)` (or pass optional void scene into `render()`).
   - **Exact Render Order inside `PixelCrtPass.render()`:**
     - **Pass 1:** Render base 3D `scene` into `this.renderTarget` (when `uWorldDarkness < 0.999`; if `uWorldDarkness >= 0.999`, clear `this.renderTarget` directly to `#05020A`!).
     - **Pass 1B (Void Guardian Overlay into the EXACT same low-res `this.renderTarget`!):** When `voidScene` is active (during `EYES_WARNING` and `MOUTH_SWALLOW`), clear depth buffer on `this.renderTarget` (`autoClear = false; clearDepth();`) and render `(voidScene, voidCamera)` directly into `this.renderTarget`!
       - Wait — make sure `uWorldDarkness` darkens ONLY the base world (Pass 1) BEFORE Pass 1B renders the guardian, OR even simpler: during `DARKENING` (`0.0 -> 2.4s`), `voidScene` is NOT active and `CRT_FRAGMENT_SHADER` fades `tDiffuse` toward `#05020A` via `uWorldDarkness`. At `t >= 2.4s` (`uWorldDarkness == 1.0`), Pass 1 skips rendering the base world and just clears `this.renderTarget` to `#05020A` (linear `(0.0015, 0.0006, 0.003)`), Pass 1B renders `voidScene` cleanly into `this.renderTarget` at full brightness, and Pass 2 (`CRT_FRAGMENT_SHADER`) does NOT multiply `voidScene` by `uWorldDarkness` — instead it applies `uBlackout` (`0 -> 1` toward `#05020A`), nearest-neighbor pixelation, 4×4 Bayer dithering, and `11%` horizontal CRT scanlines!
       - Let's verify that! If `uWorldDarkness` is applied in Pass 2 only when `voidOverlayActive == false` (i.e. `uFadeWorld = voidOverlayActive ? 0.0 : uWorldDarkness`), and when `voidOverlayActive == true` Pass 1 clears `this.renderTarget` to `#05020A` and renders `voidScene` into `this.renderTarget`, then:
         - At `t = 0.0 -> 2.4s`: `voidOverlayActive = false`, `uFadeWorld` eases `0 -> 1`, base world + Pass 3 CRT screen fade smoothly to `#05020A` in exact sync!
         - At `t = 2.4 -> 8.4s`: `voidOverlayActive = true`, Pass 1 clears `this.renderTarget` to `#05020A`, Pass 1B renders `secrets_guardian` into `this.renderTarget`, Pass 2 applies pixelation + scanlines + `uBlackout`, Pass 3 is skipped (`uWorldDarkness >= 0.999`)!
         - At `t = 8.4 -> 9.4s` (`BLACKOUT`): `uBlackout = 1.0`, viewport is pure `#05020A`!
         - At `t >= 9.4s` (Auto-Reboot): `voidOverlayActive = false`, `uBlackout = 0.0`, `uWorldDarkness` eases `1.0 -> 0.0` over `0.45s` while `cameraRig.startIntroSwoop()` swoops back into `TERMINAL`!
       - That is completely seamless, zero extra render targets (zero extra GPU textures!), zero Z-fighting against the workstation, and 100% uniform chunky pixelation + CRT scanlines across both eyes and jaws!

4. **Dedicated `SecretsTrapController` (`src/scene/SecretsTrapController.ts`):**
   - Owns its isolated dark-void `THREE.Scene` (`background = new THREE.Color('#05020A')`, zero `environment` IBL, zero bright ambient light), its own dedicated `THREE.PerspectiveCamera` synced to viewport aspect/FOV, the loaded `secrets_guardian.glb` root, and a single tight internal blood-crimson throat `THREE.PointLight('#991028', 0, 2.2, 2.0)` positioned inside the mouth cavity to illuminate ONLY the inner facets of the shadowed teeth and `ThroatAbyss` when the jaws open.
   - Binds all 9 named nodes from `secrets_guardian.glb` (`EyeLeft`, `EyeRight`, `EyelidUpperLeft`, `EyelidUpperRight`, `EyelidLowerLeft`, `EyelidLowerRight`, `UpperJaw`, `LowerJaw`, `ThroatAbyss`) and stores their exact initial rest positions/rotations and eye emissive material references (configuring eye textures with `NearestFilter`, `generateMipmaps = false`, `SRGBColorSpace`, and `toneMapped = false` on the eye material so `#FFAA2B` / `#FF5E2B` / `#FF2A4B` glow cleanly without ACES desaturation!).
   - Implements exact deterministic `9.4s` timeline (`SecretsTrapPhase = 'IDLE' | 'DARKENING' | 'EYES_WARNING' | 'MOUTH_SWALLOW' | 'BLACKOUT'`):
     - **`DARKENING` (`0.00 -> 2.40s`):** `worldDarkness` cubic smoothstep `0 -> 1`; subtle dread creep on main camera (`z` drifts `-0.08m`, disabled under `prefers-reduced-motion`).
     - **`EYES_WARNING` (`2.40 -> 6.80s`):**
       - `UpperJaw`, `LowerJaw`, `ThroatAbyss` hidden (`visible = false`), throat light intensity `0`.
       - Eyes materialize (`2.40 -> 3.00s`, emissive intensity / opacity fade `0 -> 1`) with slow drift closer (`distance: 3.1m -> 2.55m` desktop; `3.8m -> 3.2m` mobile portrait `aspect < 0.85`).
       - **3 Menacing Blinks** at `t = 3.30s`, `4.60s`, `5.80s` (`0.07s` snap shut, `0.04s` hold, `0.07s` snap open = `0.18s` total): moves `EyelidUpperLeft/Right` down and `EyelidLowerLeft/Right` up to 100% occlude `EyeLeft/Right`.
       - **Warning Text (`"Are you trying to steal?!"`)**: fades in `3.20 -> 3.55s`, holds `3.55 -> 5.95s`, fades out `5.95 -> 6.45s` (`opacity = 0` from `6.45 -> 6.80s` so only glaring eyes remain before mouth opens).
     - **`MOUTH_SWALLOW` (`6.80 -> 8.40s`):**
       - At `t = 6.80s`: unhide `UpperJaw`, `LowerJaw`, `ThroatAbyss`.
       - `6.80 -> 7.30s` (`0.50s` cubic ease-out): hinge `UpperJaw.rotation.x` `0° -> -24°` (`-0.4189 rad`), `LowerJaw.rotation.x` `0° -> +36°` (`+0.6283 rad`), fade internal crimson throat `PointLight` intensity `0 -> target`.
       - `7.30 -> 8.20s` (`0.90s` exponential ease-in `u^2.4`): entire guardian (eyes + gaping jaws together!) lunges from `2.55m -> 0.18m` (mobile `3.2m -> 0.24m`), void camera FOV widens `42° -> 58°` (mobile `46° -> 62°`, skipped under `prefers-reduced-motion`), subtle high-tension micro-shake (`±0.015m`, deterministic sine harmonics, disabled under `prefers-reduced-motion`).
       - `8.10 -> 8.40s` (`0.30s`): `UpperJaw` & `LowerJaw` snap rapidly back toward `0°`; `blackout` slams `0 -> 1.0` cleanly by `t = 8.25s`.
     - **`BLACKOUT` (`8.40 -> 9.40s`):** `blackout = 1.0`, guardian hidden and reset to rest transforms.
     - **`t >= 9.40s` (Auto-Reboot):** Triggers completion callback -> exits `SECRETS_TRAP`, restores `#hud-bar`, begins `0.45s` darkness lift (`worldDarkness: 1.0 -> 0.0`), appends `[CONNECTION RESET BY GUARDIAN] Nice try.` to terminal, and calls `cameraRig.startIntroSwoop()` (or snaps to `TERMINAL` under `prefers-reduced-motion`) with terminal focus restored.
   - Renders `"Are you trying to steal?!"` once at initialization onto `#secrets-warning-canvas` using `drawPixelGlyph` from `src/terminal/PixelFont.ts` in `#FF2A4B` with crisp nearest-neighbor scaling (`image-rendering: pixelated`), red phosphor drop-shadow, and subtle horizontal scanlines.
   - Exposes `reset()` and `dispose()` with zero leaked geometries/materials/textures.

5. **HTML/CSS & Scene Integration (`index.html`, `src/styles/main.css`, `src/ui/HudOverlay.ts`, `src/scene/VaporwaveScene.ts`):**
   - Add `<div id="secrets-warning-layer" aria-live="assertive" aria-hidden="true">` with `<canvas id="secrets-warning-canvas">` and `<span class="sr-only"></span>` inside `#ui-overlay` (`pointer-events: none`).
   - Add `body.is-secrets-trap` CSS rules smoothly hiding `#hud-bar` and `#help-drawer` (`opacity: 0; pointer-events: none; transition: opacity 600ms ease`) and responsive sizing for `#secrets-warning-layer` on desktop (`bottom: 14.5%`, `4x` scale) and mobile (`bottom: 18%`, `2x` scale, guaranteed `< 90%` viewport width).
   - Load `public/assets/models/secrets_guardian.glb` in `VaporwaveScene.loadAssets()` alongside the existing 3 models (`loadedAssets` includes `'secrets_guardian'`).
   - Wire `'secrets_trap'` shell event (no-op if already active; hides `FloatingCvView` & closes `helpOpen` if active), `Escape` abort during `'SECRETS_TRAP'` (logs `[CONNECTION ABORTED]` and cleanly restores `TERMINAL` + HUD + `worldDarkness = 0`), deterministic `step(dt)` + RAF stepping, `onResize()`, `reset()`, `dispose()`, and add `secretsTrapPhase` + `secretsTrapTime` to `getState()`.

6. **Initial Feature Tests & Capture Script (`tests/test_feat_001_tmp_secrets_trap.mjs`, `tests/capture_feat_001_tmp_secrets_trap.mjs`):**
   - Implement headless functional assertions for `/tmp/secrets.txt` discovery, safe `--raw`/pipe inspection, `cat`/`open` trigger, deterministic stepping across all phases (`DARKENING`, `EYES_WARNING`, mid-blink luminance drop, warning text vanish, `MOUTH_SWALLOW`, `BLACKOUT`, auto-reboot recovery), `Escape` abort, `prefers-reduced-motion`, mobile `390x844` layout, and 3× trap + `reset()` GPU memory leak check.
   - Implement `tests/capture_feat_001_tmp_secrets_trap.mjs` capturing all 7 desktop milestone screenshots (`feat_darkening_mid.png`, `feat_eyes_warning.png`, `feat_eyes_blink.png`, `feat_text_gone.png`, `feat_swallow_climax.png`, `feat_blackout.png`, `feat_post_reboot_terminal.png`), 2 mobile screenshots (`feat_mobile_eyes_warning.png`, `feat_mobile_swallow_climax.png`), resting `view_terminal.png` (for `comparison_before_after.png`), AND `_video_frames/secrets_trap_sequence/` (`10.8s` at 24fps or ~260 frames — wait: keep frame count smooth & fast in SwiftShader, e.g. `12fps` × `10.8s` = `130` frames or `15fps` = `162` frames? Let's check: `FEATURE.md` says `10.8s` at `24fps` or `12-24fps` — let's use `16fps` or `20fps`? Wait: `FEATURE.md` line 186 explicitly says `10.8s at 24fps` — let's check how fast SwiftShader captures frames: 1280x720 screenshots take ~150ms each, 260 frames would take ~40s, which is completely fine inside a 180s script! Even better, let's capture at `20fps` (~216 frames, ~30s) or `24fps` (~259 frames, ~35s) — let's stick to `24fps` for `10.8s` (259 frames) in `capture_feat_001_tmp_secrets_trap.mjs`, or verify runtime in local test!).

---

## 3. Out-of-Scope / Deferred (DO NOT Implement in Step 01)
- Procedural ominous Web Audio cues (`ominous_drone`, `ominous_blink_tick`, `ominous_jaw_swell`, `ominous_chomp` in `VaporwaveAudio.ts`) — deferred cleanly to `step_03`.
- Deep Brutal Art Director polish & Blender mesh revisions — dedicated to `step_02` (`VISUAL_FIDELITY_GATE: true`).

---

## 4. Backwards-Compatibility Guardrails
- `window.__ONESHOT__.getViews()` MUST remain `['intro_start', 'terminal', 'cv_view', 'orbit']`.
- `#help-drawer` MUST remain exactly 12 chips.
- `[AUDIO]` MUST start muted (`audioEnabled: false`).
- All 6 existing `tests/test_*.mjs` MUST pass untouched in `--smoke-suite`.
- Existing resting `terminal` visual appearance MUST have zero regression vs. `baseline/view_terminal.png`.
