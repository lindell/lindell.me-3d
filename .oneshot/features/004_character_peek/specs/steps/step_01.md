# Canonical Step Spec: `step_01` — Shell Triggers, Lazy-Load Pipeline & Character Peek Controller

## 1. Step Metadata
- **Feature ID:** `004_character_peek`
- **Step ID:** `step_01`
- **Title:** Shell Triggers, Lazy-Load Pipeline & Character Peek Controller
- **VISUAL_FIDELITY_GATE:** `false`
- **MAJOR_VISUAL_STEP:** `false`
- **FINAL_STEP:** `false`
- **Iteration Caps:** `max_w1 = 4`, `max_w2 = 3` (Wave 2 MANDATORY)
- **Relevant Concepts:**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/004_character_peek/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/004_character_peek/johan_avatar.png`
- **Baseline Reference:**
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/baseline/view_terminal.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/baseline/view_mobile.png`

---

## 2. Verbatim Effective `STYLE_BRIEF`
- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room. `johan_avatar.glb` uses a charming, chunky ultra-low-poly cartoony style (~1:4 head-to-body indie-3D/vinyl-toy proportions, bold flat-shaded geometric facets, simplified mitten hands, chunky limbs, and crisp readable facial features that stay unmistakably clear through the `480x270` CRT pixelation pass).
- **Lighting & Render Pipeline:** Unchanged from `DESIGN.md` / `VaporwaveScene.ts` (`SRGBColorSpace`, `ACESFilmicToneMapping` exposure `1.05`, `PixelCrtPass` `480x270` default `mid`). `johan_avatar.glb` renders inside the main scene through `PixelCrtPass` so it shares identical lighting, shadows, pixelation, scanlines, and palette cross-fades with the workstation and speaker.
- **Framing:**
  - Desktop `1280x720` (`aspect >= 0.85`): `johan_avatar.glb` leans cheerfully out from behind the left edge of the CRT monitor (`x = -0.42`), balancing `retro_speaker.glb` on the right, matching `hero_mockup.png`.
  - Mobile portrait `390x844` (`aspect < 0.85`): `johan_avatar.glb` pops up cleanly over the top edge of the CRT monitor bezel into the open pink sunset sky so head, glasses, upper sweater, and waving right arm are 100% visible without clipping off viewport edges.

---

## 3. Exact Implementation Requirements

### A. Shell Triggers (`src/terminal/PortfolioContent.ts` & `src/terminal/ShellCommands.ts`)
1. Add `{ type: 'character_peek'; source: 'about' | 'whoami' | 'greeting' }` to `ShellEvent` in `src/terminal/ShellCommands.ts`.
2. **`about.txt` (`cat about.txt`, `open about.txt`, `xdg-open about.txt`, clicking `about.txt` on CRT):**
   - MUST still print the exact existing `about.txt` bio text to stdout (preserving clickable `https://lindell.me` and never stealing `#terminal-input` focus!).
   - When invoked via `cat` without `--raw` and not streamed/piped/redirected (`!isStreamedOut && !rawMode`), OR via `open` / `xdg-open` on `/home/johan/about.txt` (when not streamed out), emit `{ type: 'character_peek', source: 'about' }`.
   - `cat --raw about.txt`, `cat about.txt | grep ...`, and redirected `cat about.txt > out.txt` MUST emit plain text ONLY and MUST NOT emit `character_peek`.
   - Clean implementation tip: Add optional `sideEffectAction?: { type: 'character_peek'; source: 'about' }` (or handle `FileAction` with a non-suppressing `character_peek` branch) on `about.txt` in `PortfolioContent.ts` + `VirtualFs.ts` (if `FsFile` copies spec fields — check `VirtualFs.ts`!) OR check `fileAbs === `${HOME_DIR}/about.txt`` in `runCat`/`runOpen`. Checking `fileAbs === `${HOME_DIR}/about.txt`` (or propagating a clean field on `FsFile`) ensures zero accidental text suppression and works identically whether `about.txt` is invoked via relative path (`about.txt`), `./about.txt`, `~/about.txt`, or `/home/johan/about.txt`!
3. **`whoami`:**
   - Keep stdout **literally `'johan'`** with zero clickable items (`line('johan', 'text')`).
   - When `!isStreamedOut`, emit `{ type: 'character_peek', source: 'whoami' }`.
   - When piped or redirected (`whoami | grep johan`, `whoami > out.txt`), do NOT emit `character_peek`.
4. **`hi` and `hello` (new built-in greeting commands):**
   - Add `'hi'` and `'hello'` to `BUILTIN_COMMANDS` and `MAN_PAGES` (concise 40-col friendly entries).
   - List `hi` in `help` cleanly (e.g., on the `Info:` line or `DIRECT_RUN_HELP_COMMANDS`, staying strictly within 40 columns and preserving all existing help command entries!).
   - Output `Hi! I'm Johan.` (`line("Hi! I'm Johan.", 'header')` or `'text'` — clean crisp 1-line greeting) and emit `{ type: 'character_peek', source: 'greeting' }` when `!isStreamedOut`.

### B. Procedural Animation Controller (`src/scene/CharacterPeekController.ts`)
Create a clean, self-contained `CharacterPeekController` class:
- Exports `export type CharacterPeekPhase = 'IDLE' | 'LOADING' | 'PEEK_IN' | 'WAVING' | 'PEEK_OUT';` and `export interface CharacterPeekScreenBounds { minX: number; maxX: number; minY: number; maxY: number; width: number; height: number }`.
- Constructor / `bindModel(modelRoot: THREE.Object3D)`:
  - Resolves named nodes from `johan_avatar.glb` (`AvatarRoot`, `TorsoPivot`, `HeadPivot`, `ArmRightPivot`, `ArmRightForearmPivot`, `ArmLeftPivot`, `ArmLeftForearmPivot`), caching each node's base local `position` and `rotation` so offsets are always additive and deterministic across resets!
  - Configures meshes: `castShadow = true`, `receiveShadow = true` (skip `castShadow` on `GlassesLenses` so transparent glass never casts solid eye shadows!).
  - Starts hidden (`root.visible = false`, `phase = 'IDLE'`).
- **Framing Modes (`setViewportAspect(aspect: number)`):**
  - `isMobilePortrait = aspect < 0.85`
  - **Desktop / Landscape (`aspect >= 0.85`):**
    - Hidden pose: `pos = [-0.10, 0.0, -0.62]`, `rotY = 0.0`, `torsoRotZ = 0.0`, `headRotZ = 0.0`, `headRotY = 0.0`, `armRightRotZ = 0.0`, `armRightRotX = 0.0`, `armRightForearmRotZ = 0.0`, `armLeftRotZ = 0.0`.
    - Peeked target pose: `pos = [-0.76, 0.0, -0.58]`, `rotY = +0.20`, `torsoRotZ = +0.20`, `headRotZ = +0.06`, `headRotY = +0.06`, `armRightRotZ = -2.15`, `armRightRotX = +0.18`, `armRightForearmRotZ = -0.32`, `armLeftRotZ = +0.12`.
  - **Mobile Portrait (`aspect < 0.85`, e.g. `390x844`):**
    - Hidden pose: `pos = [-0.04, -0.22, -0.58]`, `rotY = 0.0`, `torsoRotZ = 0.0`, neutral arms.
    - Peeked target pose: `pos = [-0.04, 0.42, -0.58]`, `rotY = +0.04`, `torsoRotZ = +0.04`, `headRotZ = +0.03`, `headRotY = 0.0`, `armRightRotZ = -2.15`, `armRightRotX = +0.18`, `armRightForearmRotZ = -0.32`, `armLeftRotZ = +0.12` (calibrating `pos.y` cleanly if needed so head, glasses, shoulders, and waving arm sit comfortably above the CRT top bezel inside the open pink sky without clipping top/side edges!).
- **State Machine & Timing (`3.20s` total active cycle):**
  - `PEEK_IN` (`0.42s`): `easeOutBack(p)` (`c1 = 1.70158`, `c3 = 2.70158`) driving root slide, torso lean, yaw, head tilt, and arm raise.
  - `WAVING` (`2.40s`):
    - `ArmRightForearmPivot.rotation.z = base + (-0.32 + Math.sin(waveTime * Math.PI * 2 * 2.4) * 0.42)`
    - `ArmRightPivot.rotation.z = base + (-2.15 + Math.sin(waveTime * Math.PI * 2 * 2.4 - 0.5) * 0.08)`
    - `TorsoPivot.position.y = baseY + Math.abs(Math.sin(waveTime * Math.PI * 2.4)) * 0.016`
    - `HeadPivot.rotation.z = base + (baseHeadTilt + Math.sin(waveTime * Math.PI * 2 * 1.2) * 0.05)`
  - `PEEK_OUT` (`0.38s`): `easeInCubic(p)` smoothly returning all transforms to hidden pose, then setting `root.visible = false` and `phase = 'IDLE'`.
  - **Re-triggers:**
    - If already `WAVING`: resets `phaseElapsed = 0` inside `'WAVING'` cleanly (continuing continuous `wavePhase` or smooth blend so zero visual pop!).
    - If `PEEK_OUT`: seamlessly reverses progress `u = 1 - p` back into `'PEEK_IN'` at `phaseElapsed = u * 0.42`.
    - If `PEEK_IN`: continues smoothly without snapping backward.
  - **`prefers-reduced-motion: reduce`:** On trigger, snaps directly to the static peeked waving pose (`WAVING`, `visible = true`, zero overshoot/oscillation) for `2.40s`, then immediately hides (`visible = false`, `phase = 'IDLE'`).
- **Methods:** `setLoading()`, `trigger()`, `cancel()`, `reset()`, `update(dt: number)`, `getPhase()`, `isVisible()`, `getProgress()`, `isActive()`, `getScreenBounds(camera: THREE.Camera, width: number, height: number): CharacterPeekScreenBounds | null`, `dispose()`.

### C. Lazy-Load & Scene Integration (`src/scene/VaporwaveScene.ts`)
1. **Strict Zero Initial Boot Load:** Do **NOT** load `johan_avatar.glb` in `loadAssets()`!
2. Create `private readonly characterPeek = new CharacterPeekController();` plus `private characterAvatarLoaded = false;` and `private characterAvatarLoadPromise: Promise<void> | null = null;`.
3. On `ShellEvent` `{ type: 'character_peek' }`:
   - Ignore if `this.disposed`, `this.secretsTrap.isActive()`, or `mode` is not `'TERMINAL'` and not `'ORBIT'` (i.e. ignore during `'LOADING'`, `'INTRO'`, `'CV_VIEW'`, `'PROJECTS_VIEW'`, `'SECRETS_TRAP'`).
   - If `this.characterAvatarLoaded` is already `true`, call `this.characterPeek.trigger()` immediately (`0ms` network delay!) and `this.render()`.
   - Otherwise, call `this.characterPeek.setLoading()` (so `getState().characterPeekPhase === 'LOADING'`) and invoke `this.ensureCharacterAvatarLoaded()` (deduplicated promise fetching `${import.meta.env.BASE_URL}assets/models/johan_avatar.glb` via `this.gltfLoader.loadAsync(url)`):
     - If `this.disposed` when resolved: `this.disposeObjectTree(gltf.scene)` and return.
     - Add `gltf.scene` to `this.scene` and `this.loadedModels`, register `'johan_avatar'` in `this.loadedAssetNames`, bind via `this.characterPeek.bindModel(gltf.scene)`, set viewport aspect `this.camera.aspect`, set `this.characterAvatarLoaded = true`.
     - If still in `'TERMINAL'` or `'ORBIT'` and not in secrets trap (and `characterPeek.getPhase() === 'LOADING'`), immediately call `this.characterPeek.trigger()`, `this.render()`, and `this.stateChangeListener?.()`; otherwise cancel to `'IDLE'` hidden.
     - On network error: clear `characterAvatarLoadPromise = null`, cancel to `'IDLE'`, log warning gracefully.
4. **Never register `johan_avatar` in raycast hit arrays or `screenOccluders`.**
5. **Mode Interruption Parity:** Call `this.characterPeek.cancel()` in `openCvView()`, `openProjectsView()`, `startRebootSwoop()`, `startSecretsTrap()`, and `applyCameraPreset()` whenever `viewName !== 'terminal' && viewName !== 'orbit'`.
6. **Update, Resize, Reset & Dispose:**
   - Call `this.characterPeek.update(dt)` inside both `startLoop()` (`tick`) and `step(dtSeconds)`.
   - Call `this.characterPeek.setViewportAspect(width / height)` in constructor / load / `onResize()`.
   - Call `this.characterPeek.reset()` inside `reset()` (never leaks GPU memory; keeps cached loaded model hidden in `'IDLE'`).
   - Call `this.characterPeek.dispose()` inside `dispose()` (and `loadedModels` loop disposes geometries/materials/textures cleanly).
7. **Bridge Telemetry (`SceneStateSnapshot` & `SceneMetricsSnapshot`):**
   - In `getState()`:
     - `characterAvatarLoaded: this.characterAvatarLoaded`
     - `characterPeekPhase: this.characterPeek.getPhase()`
     - `characterPeekVisible: this.characterPeek.isVisible()`
     - `characterPeekProgress: Number(this.characterPeek.getProgress().toFixed(4))`
     - `characterPeekScreenBounds: this.characterPeek.getScreenBounds(this.camera, width, height)`
   - In `getMetrics().activeAnimations`: append `'character_peek_wave'` when `this.characterPeek.isActive()`.

### D. Feature Visual Capture Script (`tests/capture_feat_004_character_peek.mjs`)
Create `tests/capture_feat_004_character_peek.mjs` capturing into `--output-dir`:
1. `feat_terminal_idle.png` (`1280x720`, after intro finishes in `TERMINAL`, proving zero character visible and zero boot load).
2. `feat_terminal_peek_wave.png` (`1280x720`, run `cat about.txt`, wait for `characterAvatarLoaded === true`, step deterministically into peak `WAVING` around `t = 1.05s` so the waving mitten hand is nicely raised — primary visual comparison target against `hero_mockup.png`!).
3. `feat_avatar_closeup.png` (`1280x720`, custom camera framing close on Johan's head, glasses, Nordic sweater, and waving hand next to the CRT left bezel).
4. `feat_orbit_rear_peek.png` (`1280x720`, custom rear/left-side orbit camera while peeking showing full-body grounding at `Y = 0.0`, back hair/temples/Nordic sweater stripe, and clearance behind `PedestalBase` / `CRT_MonitorBody`).
5. `feat_mobile_peek_top.png` (`390x844@2x`, mobile portrait viewport, run `hi`, step to peak `WAVING`, verifying Johan popping up cleanly over the top edge of the CRT bezel into the open pink sky).
6. Motion capture clip `_video_frames/character_peek_wave/` -> `character_peek_wave.mp4` (`~3.8s`, 24–30fps deterministic frames showing idle terminal -> `cat about.txt` -> `0.42s` peek-in -> `2.40s` wave -> `0.38s` duck-back -> clean idle terminal).

---

## 4. Out-of-Scope / Deferred (Do NOT Implement in `step_01`)
- Do NOT write `tests/test_feat_004_character_peek.mjs` yet (deferred to `step_03`).
- Do NOT modify any existing `.glb` assets, `CAMERA_PRESETS`, `VaporwaveAudio.ts`, `index.html`, `HudOverlay.ts`, `main.css`, or any existing `tests/test_*.mjs` file.
- Do NOT add HTML speech bubbles or click handlers on `johan_avatar`.

---

## 5. Backwards-Compatibility Guardrails & Acceptance Criteria
1. `npx tsc --noEmit` + `npm run build` succeed cleanly.
2. ALL 16 existing tests (`--smoke-suite --include-main tests/test_*.mjs`) pass untouched with `0` failures and `0` GPU memory leaks.
3. Initial boot never loads `johan_avatar.glb` (`characterAvatarLoaded === false`, `'johan_avatar'` absent from `loadedAssets`).
4. `cat about.txt`, `open about.txt`, `whoami`, `hi`, `hello` work end-to-end; `cat --raw about.txt`, `cat about.txt | grep ...`, and `whoami | grep ...` do not trigger peek.
5. `tests/capture_feat_004_character_peek.mjs` runs cleanly with zero browser/network errors and produces all 5 PNGs + `character_peek_wave.mp4` + `comparison_vs_concept.png` + `comparison_before_after.png`.
