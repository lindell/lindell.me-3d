# Feature `004_character_peek`: Lazy-Loaded Low-Poly Character Peek & Wave

## 1. Feature Summary & Scope
- **Feature ID:** `004_character_peek`
- **Category:** Interactive Feature + New 3D Content
- **Elevator Pitch:** Add a charming, ultra-low-poly cartoony 3D full-body avatar of Johan Lindell (`johan_avatar.glb`) that is **never loaded on initial page load**, keeping the default `TERMINAL` view and initial payload 100% uncluttered. When a visitor runs `cat about.txt`, `open about.txt`, clicks `about.txt` on the CRT, or runs `whoami`, `hi`, or `hello`, the model lazy-loads on demand, leans playfully out from behind the left edge of the CRT monitor (balancing the retro desktop speaker on the right—or pops up over the top edge of the CRT on narrow portrait mobile), gives a friendly ~2.4-second wave while the terminal prints its response, and smoothly ducks back behind the monitor out of sight.
- **Base Site Reference:** [DESIGN.md](../../../DESIGN.md)
- **Rendering Pipeline:** `3D (Blender -> public/assets/models/johan_avatar.glb)` lazy-loaded via Three.js `GLTFLoader` + procedural hierarchical joint animation (`CharacterPeekController.ts`) rendered through the existing `PixelCrtPass` low-res CRT post-pass
- **Requires Pure Visual Fidelity Gate:** `Yes` (`VISUAL_FIDELITY_GATE: true`)

---

## 2. Visual Direction, Style Continuity & Approved Concept Art
*(Note: `iterate-three` passes this verbatim Style Brief to every visual asset and implementation subagent.)*
- **Style Continuity:** `Strict match to existing DESIGN.md Section 2 STYLE_BRIEF` (extended with the ultra-low-poly flat-shaded cartoony character palette for `johan_avatar.glb`).
- **STYLE_BRIEF (Effective for this Feature):**
  - **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room. `johan_avatar.glb` uses a charming, chunky ultra-low-poly cartoony style (~1:4 head-to-body indie-3D/vinyl-toy proportions, bold flat-shaded geometric facets, simplified mitten hands, chunky limbs, and crisp readable facial features that stay unmistakably clear through the `480x270` CRT pixelation pass).
  - **Color Palette:**
    - **Sky Gradient (Default `vaporwave`):** Top zenith `#FF4FA0` -> mid sky `#FF7EB6` -> warm horizon haze `#F8A9C2` (subtle horizontal gradient banding).
    - **Vaporwave Sun:** Upper disc `#FFE46B` -> lower horizon glow `#FF9B54`.
    - **Checkered Terrain (Near/Foreground):** Deep dark violet `#230A3B` alternating with vivid magenta-purple `#B832D6` and mid violet `#7C1FA8`.
    - **Checkered Terrain (Mid/Distant Hills):** Acid lime-green `#7AE582`, retro teal-green `#3B8675`, and dark indigo `#2A194D` transitioning smoothly over distance with a warm sunset tint band along the transition ridge.
    - **Workstation & Speaker Hardware:** Warm beige-grey CRT & speaker casing `#B8B4AC` (shaded `#9E9A92`, runtime-tuned `#C6C1B8` / `#ABA69E`), beige mechanical keyboard `#D6D0C4` with muted grey modifier keycaps `#8E8A82`, matte lavender-purple stepped pedestal `#8B6CE0` (shaded `#6E4FC2`, runtime-tuned `#9580E8`), dark recessed bezel/grille frame `#5E5B56`, deep grille slot recess `#1E1629`, dark rubber feet `#3B3834`, red/mint speaker LED accents (`#FF3B5C` / `#00FF98`).
    - **Character (`johan_avatar.glb`) Palette:**
      - **Skin:** Warm soft matte peach `#F2B89B` (shaded ears/neck crease `#DDA082`).
      - **Hair (Tousled Golden-Brown Facets):** Upper sunlit golden-brown `#C48E3D`, side/base warm chestnut `#8E5F24`.
      - **Beard & Brows (Geometric Faceted Block):** Warm reddish-brown / sandy ginger `#A35D30` (brows `#A67232`).
      - **Eyes & Smile:** Deep steel-blue cartoon oval eyes `#243A54`, crisp smile teeth `#F7F3EC`, warm coral-red mouth interior `#A8444A`.
      - **Eyeglasses (Signature Translucent Honey-Amber Frames):** Translucent warm champagne/honey-amber acetate `#D49540` (rounded-panto keyhole-bridge silhouette + temple arms resting over ears), subtle clear reflective lenses `#FFF7E8` (`opacity: 0.16`, `alphaMode: BLEND`) so the cartoon eyes stay 100% crisp behind them.
      - **Nordic Knit Sweater:** Warm cream/off-white `#EDE6D6` base with crisp geometric Nordic fair-isle band motifs in warm taupe-brown `#7E6654` and muted sand `#BBA890` + ribbed collar, cuffs, and bottom hem.
      - **Trousers & Sneakers:** Matte dark slate-indigo rolled-cuff pants `#3C3D57` (cuff accent `#4E506E`), chunky off-white retro low-top sneakers `#EFECE4` with light warm-grey sole/toe trim `#CFC8BC`.
    - **CRT Terminal Screen:** Deep midnight-violet glass `#0D0618`, bright mint-cyan prompt & cursor `#6CFFCC`, soft pink headers/highlights `#FF7EB6`, crisp off-white/lavender output `#F0E6FF`, soft violet directory labels `#B49BFF`, muted error coral `#FF6E8A`.
    - **Distant Landmarks:** Dark sunset-violet palm silhouette `#4C2468`, faceted matte lavender-indigo floating octahedron monolith `#6D54A8` / `#4A347E`.
  - **Lighting, Shadows & IBL Character:**
    - Unchanged from `DESIGN.md` / `VaporwaveScene.ts`: soft warm sunset key directional light (`#FFE4CC`, intensity `2.22`, casting soft PCF shadows onto the lavender pedestal and checkered floor), cool magenta-lavender hemisphere fill (`sky: #FFDCEB`, `ground: #583896`, intensity `0.80`), subtle cool violet rim light (`#9B7BFF`, intensity `0.58`) catching the character's flat-shaded low-poly facets, procedural `PMREMGenerator` IBL (`environmentIntensity: 0.24`), and horizon fog (`#F78FBD`, near `43`, far `86`).
  - **Material, Shader & Post-Processing Look-Dev Strategy:**
    - `THREE.SRGBColorSpace` with `THREE.ACESFilmicToneMapping` (exposure `1.05`).
    - `johan_avatar.glb` uses crisp **flat-shaded** (`use_smooth = False`) Principled BSDF matte-satin materials (`roughness: 0.65–0.78`, `metallic: 0.0` for skin/hair/beard/clothing/sneakers; `roughness: 0.22–0.28` with translucent warm amber tint for `Mat_Avatar_GlassesFrame` and subtle low-opacity `BLEND` glass for `Mat_Avatar_GlassesLens`), plus a single clean `256×256` packed PNG fair-isle Nordic sweater band texture (`tex_johan_sweater.png`) mapped cleanly around the torso & upper sleeves.
    - Rendered directly inside the main Three.js scene through `PixelCrtPass` (`480x270` default `mid`, `low = 320x180`, `high = 640x360`) so the character shares identical nearest-neighbor pixelation, horizontal CRT scanlines, palette cross-fading (`vaporwave`, `midnight`, `sunset`), and scene lighting with the CRT workstation and speaker.
  - **Typography & UI Overlay Aesthetic:**
    - Zero changes to HTML/CSS UI overlays. Upper sunset sky remains 100% free of HUD chrome.
  - **Camera, Framing, Negative Space & Proportions:**
    - Desktop `1280x720` (`terminal` preset untouched: `pos: [0.0, 0.91, 1.52]`, `target: [0.0, 0.822, 0.0]`, `fov: 42`): CRT monitor remains centered (~80% viewport height) with `retro_speaker.glb` on the right pedestal. When triggered, `johan_avatar.glb` leans cheerfully out from behind the **left side of the CRT monitor**, framing the left margin cleanly (top of hair slightly above the CRT top bezel, Nordic sweater and waving outer arm clear in the open left space, lower right side naturally tucked behind the CRT bezel & lavender pedestal), matching [hero_mockup.png](../../../concepts/features/004_character_peek/hero_mockup.png) 1:1.
    - Mobile portrait `390x844` (`aspect < 0.85`): Existing mobile `CAMERA_PRESETS` and keyboard/speaker layout remain 100% untouched. Because the CRT spans full width on portrait mobile, `CharacterPeekController` automatically uses the **top-of-CRT peek pose**, rising vertically from behind the top edge of the CRT bezel into the open pink sunset sky so the character's head, glasses, shoulders, and waving arm are 100% visible above the monitor without clipping off the left screen edge.
- **Explicit Visual Delta (if any):**
  - Default on-load scene appearance is **100% unchanged** (`johan_avatar.glb` is not loaded or visible until triggered).
  - When triggered (`cat about.txt`, `open about.txt`, clicking `about.txt`, `whoami`, `hi`, `hello`), `johan_avatar.glb` smoothly leans out from behind the left edge of the CRT (desktop) or pops up over the top edge of the CRT (portrait mobile), waves for `2.40s`, and smoothly ducks back behind the monitor.

### Approved Concept Images
- **Feature Hero Mockup:** [hero_mockup.png](../../../concepts/features/004_character_peek/hero_mockup.png) — Establishes the exact live desktop `TERMINAL` composition during an active `cat about.txt` peek: centered CRT with bio text, red-LED speaker on the right pedestal, uncluttered pink sky, and ultra-low-poly cartoony Johan leaning playfully out from behind the left edge of the CRT monitor waving his outer mitten hand while wearing the translucent honey-amber keyhole-bridge glasses and Nordic knit sweater.
- **3D Character Turnaround Sheet:** [johan_avatar.png](../../../concepts/features/004_character_peek/johan_avatar.png) — Clean 3-view Blender studio turnaround (front 3/4 neutral standing, front orthographic waving, rear 3/4) establishing exact ~1:4 chunky cartoony proportions, flat-shaded low-poly facets, tousled golden-brown hair tufts, cartoon oval blue-grey eyes, translucent honey-amber glasses with temples over ears, wide grin, geometric reddish-brown beard block, 360°-wrapping Nordic-striped cream sweater, dark slate rolled-cuff pants, simplified mitten hands, and chunky off-white sneakers.
- **Base Site Anchor Concepts:** [concepts/features/003_speaker_dial/hero_mockup.png](../../../concepts/features/003_speaker_dial/hero_mockup.png), [concepts/hero_subject.png](../../../concepts/hero_subject.png)

---

## 3. Interaction, UI & Behavioral Specification
- **Trigger / Entry Point:**
  1. **`cat about.txt` or `open about.txt` (including `xdg-open about.txt` and clicking/tapping `about.txt` on the 3D CRT screen):**
     - Prints the exact existing `about.txt` bio in the terminal (preserving clickable `https://lindell.me` link and terminal keyboard focus) AND emits a new `ShellEvent` `{ type: 'character_peek', source: 'about' }`.
     - **Action-on-View Parity:** `cat --raw about.txt` and piped invocations (`cat about.txt | grep ...`) strictly emit plain text to stdout and **do NOT** emit `character_peek`.
  2. **`whoami`:**
     - Prints literally `'johan'` (preserving exact existing stdout and zero clickable items for `test_terminal.mjs` and `test_accessibility.mjs`) AND emits `{ type: 'character_peek', source: 'whoami' }` when not piped into another command.
  3. **`hi` and `hello` (new built-in greeting commands):**
     - Registered in `BUILTIN_COMMANDS` and `MAN_PAGES` (plus listed cleanly in `help` without breaking any existing `help` or Tab-completion tests — note `he<Tab>` is not asserted anywhere, and `who<Tab>` / `ca<Tab>` remain 100% unchanged).
     - Prints a crisp 1-line friendly greeting in the terminal (`Hi! I'm Johan.`) and emits `{ type: 'character_peek', source: 'greeting' }` when not piped.

- **States, Presets & Numeric Parameters:**
  - **Lazy-Load & Cache Lifecycle (Critical Requirement):**
    - On initial boot (`loadAssets()`), `public/assets/models/johan_avatar.glb` is **NOT** fetched, parsed, or added to the scene (`characterAvatarLoaded: false`, `'johan_avatar'` absent from `metrics.loadedAssets`).
    - On the **first** `character_peek` trigger (while in `TERMINAL` or `ORBIT` mode):
      - `characterPeekPhase` enters `'LOADING'`.
      - `VaporwaveScene` lazily fetches `${base}assets/models/johan_avatar.glb` via `GLTFLoader` (deduplicating concurrent triggers via a single in-flight `characterAvatarLoadPromise`, identical to the proven `secretsGuardianLoadPromise` pattern in `VaporwaveScene.ts`).
      - Once loaded, registers `'johan_avatar'` in `loadedAssetNames`, mounts `CharacterPeekController`, and immediately starts the `'PEEK_IN'` animation (unless the scene transitioned into an incompatible mode like `SECRETS_TRAP`, `CV_VIEW`, `PROJECTS_VIEW`, or `INTRO` while loading, in which case it stays hidden in `'IDLE'`).
    - **Post-Peek Retention:** Once `PEEK_OUT` finishes, `AvatarRoot.visible = false` and `characterPeekPhase = 'IDLE'`. The parsed model stays cached and hidden in memory so subsequent triggers (`whoami`, `hi`, `cat about.txt`) start `'PEEK_IN'` instantaneously (`0ms` network delay) without re-fetching.
    - **Reset & Dispose Parity:** `window.__ONESHOT__.reset()` immediately cancels any active peek, resets all joint rotations and root transform to the hidden pose, and sets `AvatarRoot.visible = false` and `characterPeekPhase = 'IDLE'` (never leaks GPU memory on repeated resets). `VaporwaveScene.dispose()` disposes all geometries, materials, and packed textures of `johan_avatar.glb`.
  - **Animation State Machine (`CharacterPeekPhase`: `'IDLE' | 'LOADING' | 'PEEK_IN' | 'WAVING' | 'PEEK_OUT'`):**
    - **Total Active Cycle Duration:** **`3.20s`** (`0.42s` peek-in + `2.40s` friendly wave hold + `0.38s` duck-back).
    - **Desktop / Landscape Framing (`aspect >= 0.85`, e.g. `1280x720`) — Left-Side CRT Peek:**
      - `AvatarRoot` stands cleanly grounded on `Y = 0.0` behind the stepped lavender pedestal (`PedestalBase` back edge is `z = -0.545`, `CRT_MonitorBody` spans `x ∈ [-0.42, +0.42]`, `y ∈ [0.42, 1.18]`):
      - **Hidden Pose (`t = 0.0`):** `pos = [-0.10, 0.0, -0.62]`, `rotation.y = 0.0`, `TorsoPivot.rotation.z = 0.0`, `HeadPivot.rotation.z = 0.0`, `ArmRightPivot.rotation.z = 0.0`, `ArmRightForearmPivot.rotation.z = 0.0`.
      - **Peeked-Out Target Pose (`PEEK_IN` end / `WAVING` base):**
        - `AvatarRoot.position = [-0.76, 0.0, -0.58]` (calibrated in Blender/Three.js so the character's head, glasses, Nordic sweater, and waving right arm sit crisply to the left of the CRT left bezel `x = -0.42` with top of hair rising ~`0.10–0.14m` above the CRT top bezel projection and zero clipping into `PedestalBase` or `CRT_MonitorBody`, matching [hero_mockup.png](../../../concepts/features/004_character_peek/hero_mockup.png) 1:1).
        - `AvatarRoot.rotation.y = +0.20 rad` (`+11.5°` turned slightly inward toward the viewer).
        - `TorsoPivot.rotation.z = +0.20 rad` (`+11.5°` playful outward lean to the viewer's left, away from the CRT).
        - `HeadPivot.rotation.z = +0.06 rad` (friendly tilt) and `HeadPivot.rotation.y = +0.06 rad`.
        - `ArmRightPivot` (viewer's left / outer arm): raises smoothly outward & upward (`rotation.z = -2.15 rad`, `rotation.x = +0.18 rad` slightly forward so the mitten palm faces the viewer cleanly!).
        - `ArmLeftPivot` (inner arm near CRT): tucked naturally slightly behind/against hip (`rotation.z = +0.12 rad`).
    - **Portrait Mobile Framing (`aspect < 0.85`, e.g. `390x844`) — Top-of-CRT Peek:**
      - Because the CRT spans full viewport width on `390x844` mobile, `CharacterPeekController` dynamically reads the current viewport aspect (`isMobilePortrait = aspect < 0.85`):
      - **Hidden Pose:** `pos = [-0.04, -0.22, -0.58]` (head completely occluded behind `CRT_MonitorBody` below `y = 1.18` projection, `visible = false`).
      - **Peeked-Out Target Pose:** `pos = [-0.04, 0.42, -0.58]`, `rotation.y = +0.04 rad`, `TorsoPivot.rotation.z = +0.04 rad` — rises cleanly straight up from behind the top edge of the CRT monitor bezel into the open pink sunset sky so the full head, translucent amber glasses, upper Nordic sweater shoulders, and raised waving `ArmRight` are 100% visible inside the `390x844` frame with zero clipping off the top or side edges and zero overlap over the CRT screen!
    - **Exact Phase Curves:**
      - **`PEEK_IN` (`0.00s -> 0.42s`):** Snappy `easeOutBack(p)` (`c1 = 1.70158`, `c3 = 2.70158`) drives root slide (`hidden -> peeked`), torso lean, yaw, head tilt, and waving arm raise.
      - **`WAVING` (`0.42s -> 2.82s`, `2.40s` hold):**
        - Friendly forearm/hand wave at `2.4 Hz` (~5.8 smooth back-and-forth waves): `ArmRightForearmPivot.rotation.z = -0.32 + Math.sin(waveTime * Math.PI * 2 * 2.4) * 0.42`.
        - Subtle secondary shoulder follow-through: `ArmRightPivot.rotation.z = -2.15 + Math.sin(waveTime * Math.PI * 2 * 2.4 - 0.5) * 0.08`.
        - Gentle buoyant bob on `TorsoPivot.position.y`: `+Math.abs(Math.sin(waveTime * Math.PI * 2.4)) * 0.016`.
        - Friendly subtle head sway: `HeadPivot.rotation.z = baseHeadTilt + Math.sin(waveTime * Math.PI * 2 * 1.2) * 0.05`.
      - **`PEEK_OUT` (`2.82s -> 3.20s`, `0.38s` duck-back):** Smooth `easeInCubic(p)` returns arm, head, torso lean, and root position cleanly from the peeked pose back to the hidden pose behind the CRT, then sets `AvatarRoot.visible = false` and `phase = 'IDLE'`.
  - **Re-trigger, Mode Interruption & Reduced Motion Rules:**
    - **Re-trigger while `WAVING`:** Resets `phaseElapsed = 0` inside `'WAVING'` so the character smoothly keeps waving for another `2.40s` with zero visual pop or discontinuity.
    - **Re-trigger while `PEEK_OUT`:** Seamlessly reverses from the current interpolated progress `u = 1 - p` back into `'PEEK_IN'` (starting at equivalent progress `u`) -> `'WAVING'`.
    - **Incompatible Mode Interruption:** Trigger requests are ignored while `mode` is `'LOADING'`, `'INTRO'`, or `'SECRETS_TRAP'`. Transitioning into `'CV_VIEW'`, `'PROJECTS_VIEW'`, `'SECRETS_TRAP'`, or `'INTRO'` (`reboot`) immediately cancels any active peek (`cancel()`, `visible = false`, `phase = 'IDLE'`).
    - **`ORBIT` Mode Compatibility:** If the user enters `ORBIT` during a peek (or runs `hi` / `whoami` before orbiting), the full-body grounded avatar finishes its peek/wave cleanly with zero clipping into the pedestal, then hides cleanly on completion.
    - **`prefers-reduced-motion: reduce`:** Skips overshoot slide and oscillating wave motion — snaps directly to the static waving peek pose (`visible = true`, arm raised) for `2.40s`, then cleanly hides (`visible = false`, `phase = 'IDLE'`).

- **Controls & Input Modes (Desktop + Mobile):**
  | Input / Control | Binding / Selector | Mobile / Touch | Behavior & Parameters |
  | :--- | :--- | :--- | :--- |
  | View Bio (`about.txt`) | `cat about.txt`, `open about.txt`, `xdg-open about.txt`, or click `about.txt` on CRT | Tap `about.txt` on CRT (no keyboard popup) or type command | Prints bio text with clickable `https://lindell.me` + triggers lazy-load & `3.20s` peek-and-wave (left side on desktop, top of CRT on portrait mobile). Keeps terminal focus untouched. |
  | Identity Command | `whoami` | Type `whoami` via onscreen keyboard | Prints literally `'johan'` + triggers lazy-load & `3.20s` peek-and-wave. |
  | Greeting Commands | `hi`, `hello` | Type `hi` or `hello` via onscreen keyboard | Prints `Hi! I'm Johan.` + triggers lazy-load & `3.20s` peek-and-wave. |
  | Raw / Piped Bypass | `cat --raw about.txt`, `cat about.txt \| grep ...`, `whoami \| grep ...` | Same | Pure stdout only; does **not** load or trigger the 3D character peek. |

- **HTML/CSS UI & Responsive Changes:**
  - None — zero new DOM elements, zero HUD pills, zero pointer-events changes, zero CSS changes. The character is strictly non-interactive decorative 3D feedback (never intercepts CRT, keyboard, speaker, or orbit raycasts).

- **Lifecycle & GPU Reset Parity:**
  - `johan_avatar.glb` is registered in `loadedModels` only once lazy-loaded; `CharacterPeekController.reset()` snaps to hidden `'IDLE'` without reallocating geometries/textures; `VaporwaveScene.dispose()` traverses and disposes all geometries, materials, and `tex_johan_sweater` texture so zero GPU resources leak.

---

## 4. Codebase Integration Map & Backwards Compatibility
### Files & Modules to Extend / Add
- `assets_src/johan_avatar/build.py` *(new)* — Deterministic Blender Python generator creating `assets_src/johan_avatar/johan_avatar.blend`, `assets_src/johan_avatar/tex_johan_sweater.png`, and exporting `public/assets/models/johan_avatar.glb` with strict hierarchical joint pivots (`AvatarRoot`, `LegsLower`, `TorsoPivot`, `TorsoSweater`, `HeadPivot`, `HeadMesh`, `GlassesFrame`, `GlassesLenses`, `ArmRightPivot`, `ArmRightUpper`, `ArmRightForearmPivot`, `ArmRightForearm`, `ArmLeftPivot`, `ArmLeftUpper`, `ArmLeftForearmPivot`, `ArmLeftForearm`).
- `src/scene/CharacterPeekController.ts` *(new)* — Self-contained procedural animation controller binding the named joint nodes of `johan_avatar.glb`, handling desktop left-side vs. mobile top-of-CRT framing (`setViewportAspect(aspect)`), `PEEK_IN` (`0.42s`), `WAVING` (`2.40s`), `PEEK_OUT` (`0.38s`), smooth mid-cycle re-triggers, `prefers-reduced-motion: reduce`, deterministic `update(dt, elapsed)`, `cancel()`, `reset()`, and `dispose()`.
- `src/terminal/PortfolioContent.ts` — Add `{ type: 'character_peek'; source: 'about' | 'whoami' | 'greeting' }` to `FileAction` (or trigger `character_peek` on `about.txt` while still printing its full bio text on both `cat` and `open`!). **Important:** Unlike `cv.html` which suppresses file text when opening CV, `cat about.txt` and `open about.txt` MUST still print the full `about.txt` bio text to stdout while also emitting `{ type: 'character_peek', source: 'about' }` (unless piped or `--raw`).
- `src/terminal/ShellCommands.ts` — Add `{ type: 'character_peek'; source: 'about' | 'whoami' | 'greeting' }` to `ShellEvent`; emit it from `cat`/`open` on `/home/johan/about.txt` (when unpiped & non-`--raw`), from `whoami` (when unpiped), and add `'hi'` & `'hello'` to `BUILTIN_COMMANDS` and `MAN_PAGES` outputting `Hi! I'm Johan.` and emitting `character_peek` (when unpiped).
- `src/scene/VaporwaveScene.ts` — Add lazy loader `loadCharacterAvatar()` (never called in `loadAssets()`!), wire `CharacterPeekController`, handle `ShellEvent` `character_peek`, pass viewport aspect on resize (`setViewportAspect`), cancel peek on `CV_VIEW`/`PROJECTS_VIEW`/`SECRETS_TRAP`/`INTRO`, update controller inside `step()`/`update()`, expose `characterPeekPhase`, `characterPeekVisible`, `characterPeekProgress`, `characterAvatarLoaded` in `SceneStateSnapshot`, append `'character_peek_wave'` to `activeAnimations` while active, and reset/dispose cleanly.
- `src/debug/oneshotBridge.ts` — No signature changes required; `getState()` automatically exposes the new `characterPeek*` telemetry fields.

### Backwards Compatibility & Regression Guardrails
- **Zero Existing Asset Modifications:** `retro_workstation.glb`, `retro_speaker.glb`, `vaporwave_palm.glb`, `floating_monolith.glb`, and `secrets_guardian.glb` remain **100% untouched**.
- **Zero Camera / Audio / UI Regressions:** Desktop and mobile `CAMERA_PRESETS`, `window.__ONESHOT__.getViews()`, `VaporwaveAudio.ts`, `index.html`, `src/ui/HudOverlay.ts`, and `src/styles/main.css` remain **100% untouched**.
- **Zero Existing Test Modifications Required:** Every single historical test script (`tests/test_boot.mjs`, `tests/test_terminal.mjs`, `tests/test_accessibility.mjs`, `tests/test_clickable_terminal.mjs`, `tests/test_cam_command.mjs`, `tests/test_camera_cv.mjs`, `tests/test_interactions.mjs`, `tests/test_e2e_showcase.mjs`, `tests/test_feat_001_tmp_secrets_trap.mjs`, `tests/test_feat_002_projects_showcase.mjs`, `tests/test_feat_003_speaker_dial.mjs`, `tests/test_dev_world_devices.mjs`, `tests/test_mobile_orbit_gestures.mjs`, `tests/test_wheel_zoom_out.mjs`, `tests/test_step_02.mjs`) MUST continue passing **100% untouched**:
  - `whoami` stdout stays literally `'johan'` with zero clickable items (`test_terminal.mjs`, `test_accessibility.mjs`).
  - `cat about.txt` prints the exact existing bio with clickable `https://lindell.me` and never steals focus from `#terminal-input` (`test_accessibility.mjs`, `test_clickable_terminal.mjs`).
  - Initial boot `metrics.loadedAssets` does **not** contain `'johan_avatar'` (zero initial boot payload overhead).
  - `ca<Tab>` and `who<Tab>` completions remain unaffected (`test_cam_command.mjs`, `test_terminal.mjs`).

---

## 5. Asset Delta Manifest (`create` vs. `revise`)

### 5.1 New Assets (`mode: create`)
| Asset ID | Type (`blender_3d` / `blender_2d` / `ui_2d` / `audio`) | Source Path | Export Path | Dimensions / Budget / Audio Tier | Sibling Refs & Modular Contracts | Acceptance Criteria |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `johan_avatar` | `blender_3d` | `assets_src/johan_avatar/build.py` -> `assets_src/johan_avatar/johan_avatar.blend` + `tex_johan_sweater.png` (`256×256`) | `public/assets/models/johan_avatar.glb` | Full-body standing height **`1.45m`** (`~0.54m W × 0.40m D × 1.45m H` Y-up; origin `(0, 0, 0)` at bottom-center flush on sneaker soles `Y = 0.0`); `forward_axis_three: "+Z"` (modeled facing Blender `-Y`); Soft/Hard tri budget: **`1,200 / 2,600` tris**; `.glb` web payload **`<= 180 KB`** | Sized relative to `retro_workstation` (`CRT_MonitorBody` `y ∈ [0.42, 1.18]`, `PedestalBase` `y ∈ [0.0, 0.42]`, back edge `z = -0.545`) so standing grounded at `Y = 0.0, z = -0.58` puts the top of hair slightly above the CRT bezel and sweater above the pedestal with zero clipping. **Strict Hierarchical Pivot Nodes:** `AvatarRoot` (`(0,0,0)`), `LegsLower` (slate rolled-cuff pants + chunky white sneakers grounded at `Y = 0.0`), `TorsoPivot` (at waist `(0, 0.56, 0)`), `TorsoSweater` (cream Nordic-striped sweater using packed `tex_johan_sweater.png`), `HeadPivot` (at neck base `(0, 0.44, 0)` relative to `TorsoPivot`), `HeadMesh` (flat-shaded cartoony head, tousled golden-brown hair tufts, oval dark blue-grey eyes, cheerful grin, geometric reddish-brown beard), `GlassesFrame` (chunky translucent honey-amber rounded-panto keyhole-bridge frame + temple arms over ears), `GlassesLenses` (`BLEND` subtle clear lenses, `opacity: 0.16`), `ArmRightPivot` (at right shoulder `(-0.20, 0.37, 0)` relative to `TorsoPivot`), `ArmRightUpper`, `ArmRightForearmPivot` (at elbow `(0, -0.17, 0)`), `ArmRightForearm` (sleeve + cuff + warm-peach mitten hand), `ArmLeftPivot` (`(+0.20, 0.37, 0)`), `ArmLeftUpper`, `ArmLeftForearmPivot` (`(0, -0.17, 0)`), `ArmLeftForearm`. | Matches [johan_avatar.png](../../../concepts/features/004_character_peek/johan_avatar.png) across front 3/4, front ortho waving, and rear 3/4 views AND matches [hero_mockup.png](../../../concepts/features/004_character_peek/hero_mockup.png) when leaning/waving beside the CRT in Three.js; crisp flat-shaded low-poly facets; zero open holes/flipped normals/interpenetration at shoulder/elbow/neck pivots; glasses frames & eyes clearly legible through `480×270` CRT pixelation; sneakers sit flush on `Y = 0.0`. |

### 5.2 Revised Existing Assets (`mode: revise`)
None — zero existing `.blend` / `.glb` assets are modified. `retro_workstation.glb`, `retro_speaker.glb`, `vaporwave_palm.glb`, `floating_monolith.glb`, and `secrets_guardian.glb` remain untouched.

---

## 6. Audio Specification Delta
- **AUDIO_STYLE_BRIEF (Effective for this Feature):** Unchanged from `DESIGN.md` Section 8.
- **New / Revised Audio Assets:** None — reuses the existing terminal confirmation sound (`cmd_enter`) only; zero changes to `src/audio/VaporwaveAudio.ts`.

---

## 7. Verification, Visual Comparison & Acceptance Criteria
- **New Headless Tests (`tests/test_feat_004_character_peek.mjs`):**
  1. **Zero Initial Boot Load Invariant:** After normal boot to `TERMINAL`, assert `state.characterAvatarLoaded === false`, `state.characterPeekPhase === 'IDLE'`, `state.characterPeekVisible === false`, and `!metrics.loadedAssets.includes('johan_avatar')`. Also verify zero network request for `johan_avatar.glb` occurred during initial boot!
  2. **Raw & Piped Bypass Invariant:** Run `cat --raw about.txt`, `cat about.txt | grep Google`, and `whoami | grep johan` -> assert stdout works cleanly AND `characterAvatarLoaded` remains `false` (still zero lazy-load!).
  3. **Lazy-Load & Desktop Left-Side Peek (`cat about.txt`):** Run `cat about.txt` -> wait for lazy-load completion -> assert `characterAvatarLoaded === true`, `metrics.loadedAssets.includes('johan_avatar')`, `state.characterPeekVisible === true`, `activeAnimations.includes('character_peek_wave')`, and step deterministically across `PEEK_IN` (`t = 0.20s`), `WAVING` (`t = 0.50s..2.60s`), `PEEK_OUT` (`t = 3.00s`), and completion (`t = 3.30s`) asserting smooth phase progression and return to `phase === 'IDLE'`, `characterPeekVisible === false`. Also verify terminal stdout still contains `JOHAN LINDELL` and clickable `https://lindell.me` without stealing `#terminal-input` focus!
  4. **Instant Cached Repeat Triggers (`whoami`, `hi`, `hello`, and clicking `about.txt`):** Verify `whoami` prints `'johan'` and triggers peek instantaneously (zero second network fetch for `johan_avatar.glb`); verify `hi` and `hello` print `Hi! I'm Johan.` and trigger peek; verify clicking `about.txt` on the 3D CRT triggers peek cleanly; verify re-triggering mid-wave smoothly extends `WAVING` without popping.
  5. **Mode Interruption & `ORBIT` Safety:** Trigger `hi`, then run `cv` (or `projects` / `reboot`) mid-wave -> assert peek immediately cancels (`phase === 'IDLE'`, `characterPeekVisible === false`). Verify `SECRETS_TRAP` ignores/cancels peek cleanly.
  6. **Mobile Portrait `390x844` Top-of-CRT Peek:** Resize to `390x844`, trigger `hi`, step to `WAVING` (`t = 1.0s`), project `johan_avatar` head/arm bounding box to screen space -> assert the peeking head & waving arm are inside `[0..390] × [0..844]` above the CRT top bezel and do not clip off the left/right/top viewport edges.
  7. **Reduced Motion & GPU Reset Parity:** Verify `prefers-reduced-motion: reduce` snaps cleanly to static peek pose for `2.40s` and hides cleanly; call `window.__ONESHOT__.reset()` 3× and assert `characterPeekPhase === 'IDLE'`, `characterPeekVisible === false`, and zero WebGL geometry/texture/program leaks.
- **Feature Capture Script (`tests/capture_feat_004_character_peek.mjs`):**
  - Desktop `1280x720`:
    - `feat_terminal_idle.png` (initial boot proving default terminal is 100% uncluttered with zero character visible)
    - `feat_terminal_peek_wave.png` (peak `WAVING` frame right after `cat about.txt` — primary visual match target against `concepts/features/004_character_peek/hero_mockup.png`!)
    - `feat_avatar_closeup.png` (tight detail closeup of `johan_avatar` face, translucent honey-amber glasses, Nordic sweater, and waving hand beside the CRT bezel)
    - `feat_orbit_rear_peek.png` (rear/side orbit view during peek verifying full-body sneaker grounding on `Y = 0.0`, clean back hair/glasses temples/sweater stripe, and zero clipping with `PedestalBase` or `CRT_MonitorBody`)
  - Mobile `390x844`:
    - `feat_mobile_peek_top.png` (portrait mobile showing Johan popping up cleanly over the top edge of the CRT monitor into the open pink sunset sky)
  - Video Motion Capture (`_video_frames/character_peek_wave/` -> `character_peek_wave.mp4`):
    - Deterministic 30fps capture (`~4.0s`) showing clean idle terminal -> `cat about.txt` -> snappy `0.42s` lean-out from behind the left edge of the CRT -> `2.40s` cheerful mitten-hand wave with gentle bounce -> smooth `0.38s` duck-back behind the monitor -> clean uncluttered terminal again!
- **Visual Comparison Targets:**
  - `comparison_vs_concept.png`: Compare live `feat_terminal_peek_wave.png` against [concepts/features/004_character_peek/hero_mockup.png](../../../concepts/features/004_character_peek/hero_mockup.png)
  - `comparison_before_after.png`: Compare `.oneshot/features/004_character_peek/baseline/view_terminal.png` (idle terminal) against live `feat_terminal_peek_wave.png` (active `cat about.txt` left-side peek & wave)
- **Living Spec Sync (`DESIGN.md`):**
  - Update Sections 1, 2, 3, 5, 9, 10, and `Iteration History` in `DESIGN.md` during Phase 5 to document lazy-loaded `johan_avatar.glb`, `CharacterPeekController.ts`, `hi`/`hello` commands, `about.txt`/`whoami` peek-and-wave behavior, mobile top-of-CRT adaptation, and `characterPeek*` state fields.

---

## 8. Explicit Out of Scope
- Keeping the character permanently visible on load or in default idle `TERMINAL` mode (must remain hidden and unloaded until explicitly triggered).
- Full `ORBIT` back-of-monitor Easter egg / idle screensaver helper / `INTRO` swoop cameo / `sudo` or `rm -rf /` head-shake reactions (intentionally deferred to potential future features).
- Making the 3D character clickable/hoverable or adding speech-bubble HTML overlays over the character.
- New procedural Web Audio SFX cues (`VaporwaveAudio.ts` stays untouched).
- Any edits to `retro_workstation.glb`, `retro_speaker.glb`, `vaporwave_palm.glb`, `floating_monolith.glb`, `secrets_guardian.glb`, or desktop/mobile `CAMERA_PRESETS`.
