# lindell.me — Minimal Low-Resolution Vaporwave 3D Terminal Homepage

## 1. Overview & Vision
- **Elevator Pitch:** An interactive, low-resolution vaporwave 3D personal homepage for Johan Lindell (`lindell.me`). On load, the camera starts far out on a rolling checkered vaporwave horizon and rapidly swoops straight into a chunky retro CRT workstation hosting a working Linux-like terminal; viewing files and running commands triggers real 3D scene transformations and external actions—most notably rotating the camera 90° left to suspend the live `https://cv.lindell.me` CV floating in mid-air until closed.
- **Site Archetype:** Interactive 3D Spatial Portfolio / Retro Terminal Workstation
- **Target Scope:** Far-horizon swoop-in intro -> zoomed-in ~80% CRT interactive Linux terminal (custom TypeScript virtual filesystem + POSIX-style shell rendered onto the 3D CRT mesh, with clickable terminal items & keyboard Tab navigation) -> 90° left camera pan to a gently levitating live `https://cv.lindell.me` iframe (`CSS3DRenderer`) -> symmetric 90° right camera pan (`PROJECTS_VIEW`) to four independently floating dark-violet 3D project cards featuring a live updating scannable CODE128B barcode clock (`JsBarcode`, `multi-gitter`, `sr-restored`, `Home Assistant`) -> 360° `ORBIT` inspection mode (`look`/`orbit` command) -> tactile 3D retro desktop speaker (`retro_speaker.glb`) with spring-overshoot rotary audio dial + red/green glowing LED (`audio`/`music` command parity) -> on-demand lazy-loaded low-poly 3D character avatar (`johan_avatar.glb`) that peeks out beside the left edge of the CRT (or pops over the top bezel on portrait mobile) and waves when running `cat`/`open about.txt`, clicking `about.txt`, `whoami`, `hi`, or `hello` -> 3 vaporwave lighting palettes (`vaporwave`, `midnight`, `sunset`), 3 CRT pixelation presets (`low`, `mid`, `high`), and procedural Web Audio retro soundscape.
- **Stack:** Vite + TypeScript (`strict: true`) + Three.js (WebGL2 + `CSS3DRenderer`) + Modular HTML/CSS
- **Target Viewports:** Desktop `1280x720` (16:9) + Responsive Mobile `390x844` (portrait)
- **Rendering Pipeline:** `3D (Blender -> public/assets/models/*.glb)` + procedural Three.js vaporwave terrain/sky/sun + full-screen low-res pixelation & CRT scanline WebGL post-processing + Three.js `CanvasTexture` terminal + Three.js `CSS3DRenderer` floating live CV & 4-card projects showcase + local TypeScript CODE128B SVG barcode clock + procedural Web Audio API.
- **Primary Hero Subject:** Chunky low-poly 1980s retro CRT workstation (boxy warm-grey CRT monitor with recessed screen bezel, tiny glowing mint power LED, floppy slot, separate chunky beige mechanical keyboard + coiled cord) resting on a solid stepped matte lavender pedestal (`retro_workstation.glb`).

---

## 2. Visual Direction & Approved Concept Art
*(Pass this entire Section 2 Style Brief verbatim to every Blender asset and Three.js implementation subagent.)*

- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room.
- **Color Palette:**
  - **Sky Gradient (Default `vaporwave`):** Top zenith `#FF4FA0` -> mid sky `#FF7EB6` -> warm horizon haze `#F8A9C2` (subtle horizontal gradient banding).
  - **Vaporwave Sun:** Upper disc `#FFE46B` -> lower horizon glow `#FF9B54`.
  - **Checkered Terrain (Near/Foreground):** Deep dark violet `#230A3B` alternating with vivid magenta-purple `#B832D6` and mid violet `#7C1FA8`.
  - **Checkered Terrain (Mid/Distant Hills):** Acid lime-green `#7AE582`, retro teal-green `#3B8675`, and dark indigo `#2A194D` transitioning smoothly over distance with a warm sunset tint band along the transition ridge.
  - **Workstation & Speaker Hardware:** Warm beige-grey CRT & speaker casing `#B8B4AC` (shaded `#9E9A92`, runtime-tuned `#C6C1B8` / `#ABA69E`), slightly warmer beige mechanical keyboard `#D6D0C4` with muted grey modifier keycaps `#8E8A82`, matte lavender-purple stepped pedestal `#8B6CE0` (shaded `#6E4FC2`, runtime-tuned `#9580E8`), dark recessed bezel/grille frame `#5E5B56` (speaker louvers `#726E68`), deep grille slot recess `#1E1629`, dark rubber feet `#3B3834`.
  - **Speaker Indicator LED Accents:** OFF / muted state vivid retro red `#FF0032` / `#FF3B5C` (unlit base `#2B060D`, additive halo `#FF0A3A`); ON / playing state bright mint-green `#00FF98` / `#48FFB2` (unlit base `#021A0D`, additive halo `#48FFB2`).
  - **Character Avatar (`johan_avatar.glb`, lazy-loaded on demand):** Flat-shaded chunky ~1:3.5 indie-3D/vinyl-toy low-poly style — soft matte peach skin `#F2B89B` (shaded `#DDA082`), tousled golden-brown hair (`#C48E3D` / `#8E5F24`), sandy-ginger faceted beard (`#C87942` / `#A35D30`) & brows (`#A67232`), deep steel-blue oval cartoon eyes (`#243A54`), white teeth (`#F7F3EC`) + coral mouth interior (`#A8444A`), honey-amber rounded-panto keyhole-bridge glasses (`#D49540`) with subtle clear `BLEND` lenses (`#FFF7E8`), cream Nordic fair-isle knit sweater (`#F5EFE2` with warm taupe `#7E6654` & sand `#BBA890` packed `256×256` `tex_johan_sweater.png`), dark slate rolled-cuff trousers (`#3C3D57` / `#4E506E`), and chunky off-white low-top sneakers (`#EFECE4` / `#CFC8BC`).
  - **CRT Terminal Screen:** Deep midnight-violet glass `#0D0618`, bright mint-cyan prompt & cursor `#6CFFCC`, soft pink headers/highlights `#FF7EB6`, crisp off-white/lavender output `#F0E6FF`, soft violet directory labels `#B49BFF`, muted error coral `#FF6E8A`.
  - **Distant Landmarks:** Dark sunset-violet palm silhouette `#4C2468`, faceted matte lavender-indigo floating octahedron monolith `#6D54A8` / `#4A347E`.
  - **UI Overlay & Floating CV Frame:** Zero top-right HUD pill bar in the live viewport so the pink sunset sky stays completely uncluttered; floating CV header `#0D0618` with `#F0E6FF` text and luminous `#FF7EB6` / `#8B6CE0` outer frame glow (`box-shadow: 0 0 22px rgba(255, 126, 182, 0.55), 0 0 42px rgba(139, 108, 224, 0.35)`).
- **Lighting, Shadows & IBL Character:**
  - Soft warm sunset key directional light from right-rear-above (`#FFD6B8`, intensity `1.8`, casting crisp soft-edged shadows onto the lavender pedestal and keyboard).
  - Cool magenta-lavender hemisphere fill (`sky: #FF9AC4`, `ground: #3B1B66`, intensity `1.15`) plus subtle cool violet rim light (`#9B7BFF`, intensity `0.65`) separating the warm-grey CRT bevels from the pink sky.
  - Lightweight procedural `PMREMGenerator` environment map matching the pink/violet sunset sky for subtle matte-plastic sheen on the CRT housing and recessed dark glass reflection.
  - Soft pink-violet atmospheric horizon fog (`FogExp2` or linear `Fog('#F49AC1', 28, 95)`) gently blending distant checkered hills into the sunset horizon without muddying foreground contrast.
- **Material, Shader & Post-Processing Look-Dev Strategy:**
  - `THREE.SRGBColorSpace` with `THREE.ACESFilmicToneMapping` (exposure `1.05`) tuned so pastel pinks and neon mints stay punchy without clipping.
  - Workstation `.glb` uses clean Principled BSDF matte-satin plastic roughness (`0.55–0.72`) with baked subtle Cycles ambient occlusion in contact crevices (bezel recess, keyboard keycap wells, floppy slot, monitor-to-pedestal seam); `ScreenSurface` receives a live unlit emissive `CanvasTexture` (`NearestFilter`, `generateMipmaps = false`, `SRGBColorSpace`) with subtle baked dark-glass vignette.
  - Procedural custom GLSL terrain shader: gently undulating rolling low-poly checkered heightfield (`sin`/`cos` multi-octave hills flattened around the central workstation plateau `r < 5.0m` so the pedestal sits flush on `Y = 0`), world-space crisp anti-aliased checker tiles transitioning smoothly by radial/Z distance from foreground `#230A3B`/`#B832D6` purple-magenta to distant `#7AE582`/`#3B8675`/`#2A194D` lime-teal-indigo.
  - Procedural custom GLSL sky dome + giant sun disc billboard/dome band with subtle horizontal sunset banding.
  - **Full-Screen Low-Res Pixelation + CRT Scanlines Post-Pass:** Render the WebGL scene into an offscreen low-resolution `WebGLRenderTarget` (`NearestFilter` min/mag) and composite to screen via a fullscreen quad shader that applies crisp nearest-neighbor upscaling, subtle horizontal CRT scanlines (`~10%` darkening every low-res scanline row), and very subtle ordered 4×4 Bayer dithering on smooth gradients. Presets: `low = 320x180`, `mid = 480x270` (default), `high = 640x360` (aspect-matched on mobile/resize). The `CSS3DRenderer` floating CV layer composites cleanly *above* the WebGL canvas without pixelation so recruiters can read `https://cv.lindell.me` razor-sharp.
- **Typography & UI Overlay Aesthetic:**
  - **CRT Terminal Font:** Bundled or pixel-crisp local monospace stack (`"JetBrains Mono", "Fira Code", "DejaVu Sans Mono", "Courier New", monospace` rendered with pixel-aligned `fillText` onto the `420x288` offscreen terminal canvas — 40 columns × 16 rows — with crisp bold weight so every glyph stays unmistakably legible through the `480x270` low-res WebGL pass).
  - **HTML HUD & Drawer Typography:** Crisp system monospace (`ui-monospace, "Cascadia Mono", "SFMono-Regular", Menlo, Consolas, monospace`), uppercase `11px`–`12px`, `letter-spacing: 0.08em`, pill-shaped hairline borders (`border-radius: 999px`), zero drop-shadow mud.
- **Camera, Framing, Negative Space & Proportions:**
  - Desktop `1280x720` (16:9), `PerspectiveCamera(fov = 42, near = 0.05, far = 200)`.
  - **Zoomed-In Terminal Resting View (matches `concepts/features/003_speaker_dial/hero_mockup.png` 1:1):** Centered head-on in front of the CRT monitor so the warm-grey CRT housing + bezel + base occupies **~78–82% of viewport height**, the chunky 3D retro desktop speaker (`retro_speaker.glb`) rests cleanly on the right side of the lavender pedestal upper deck beside the CRT bezel (cleanly below the glowing yellow-peach sun), the top edge of the beige mechanical keyboard and coiled cord peek cleanly at the bottom edge of the frame, and the entire upper sunset sky stays completely clear of HUD overlays.
  - **Far-Horizon Launch View:** Camera starts far out (`z = 38m`, elevated over the rolling checkered terrain) so the computer is a tiny silhouette near the horizon before rapidly swooping in to the terminal view.
  - **90° Floating CV View (matches `concepts/cv_floating_view.png` 1:1):** Camera stays at the terminal vantage point and rotates smoothly **90° left** (yaw `+90°` toward `-X`) facing the open checkered hills, floating lavender octahedron (left), and distant palm (right), with the gently tilted floating live `https://cv.lindell.me` frame centered at ~78% viewport height × ~48% viewport width.

### Approved Concept Images
- **Hero Site Mockup:** [concepts/hero_mockup.png](./concepts/hero_mockup.png) — Establishes the exact zoomed-in ~80% CRT resting composition, vaporwave terminal color palette (`#0D0618` / `#6CFFCC` / `#FF7EB6` / `#F0E6FF`), full-screen pixelation + horizontal scanlines, surrounding sunset sky/sun/checkered hills/palm, peeking keyboard + coiled cable, and top-right pixel-pill HUD (`LOOK AROUND`, `HELP`, `AUDIO`).
- **Hero Subject Sheet:** [concepts/hero_subject.png](./concepts/hero_subject.png) — Clean 3-view Blender turnaround (front 3/4, front orthographic, rear/side 3/4) establishing exact proportions, recessed bezel, lower-right mint power LED, floppy slot in monitor base, separate chunky beige mechanical keyboard + coiled cord, stepped matte lavender pedestal block, rear CRT taper + ventilation slots, and IEC power port.
- **Environment Style:** [concepts/environment_style.png](./concepts/environment_style.png) — Establishes the wide rolling purple/magenta-to-lime/teal checkered terrain, horizontal-banded pink sunset sky, giant yellow-peach sun on the right, distant dark-violet palm silhouette, floating lavender octahedron monolith on the far left, and workstation placement in the world (also guides the `[LOOK AROUND]` orbit arrival framing).
- **90° Floating CV View:** [concepts/cv_floating_view.png](./concepts/cv_floating_view.png) — Establishes the 90°-left rotated camera backdrop (no monitor or sun visible; floating octahedron on the left, palm on the right, checkered hills below) and the gently tilted, glowing-rimmed floating `cv.lindell.me — CV` frame with `OPEN FULL` and `CLOSE · ESC` controls.

---

## 3. Experience Flow & Interactive Features
- **Arrival Experience:**
  1. Minimal dark-violet loading overlay (`#0D0618`) with crisp monospace progress bar (`BOOTING LINDELL.ME...`) while `.glb` models load (auto-dismisses immediately once assets + initial frame are ready).
  2. Scene opens in **Intro Swoop (`INTRO`)** mode: camera starts way out on the checkered horizon (`pos: [0.0, 4.6, 38.0]`, looking at `[0.0, 1.05, 0.0]`) so the computer is barely a silhouette against the sunset, then immediately swoops rapidly straight toward the workstation over **`1.35s`** using a snappy cubic/quartic ease-out curve (`1 - (1 - t)^4`), landing cleanly in the **Terminal (`TERMINAL`)** resting view (~80% CRT height).
  3. On arrival, the CRT screen already displays the ready welcome banner + initial `ls` output matching `concepts/hero_mockup.png`:
     ```text
     LINDELL.ME OS v1.0 // TYPE 'help'
     johan@lindell:~$ ls
     about.txt  cv.html  projects/  links/
     johan@lindell:~$ █
     ```
     with a gently blinking mint block cursor (`530ms` cycle) ready for immediate typing—zero boot delay.
  4. Subtle living ambient motion runs continuously: slow rolling micro-shimmer on the sun horizon glow, gentle vertical hover + slow Y-axis rotation on the distant floating octahedron monolith (`±0.18m`, `0.25 rad/s`), subtle wind sway on the distant palm (`±2°`), and gentle CRT power-LED breathing pulse.
- **Core Interactions:**
  - **Interactive Linux Terminal (`TERMINAL` mode):**
    - Custom TypeScript in-memory **read/write virtual filesystem** + **POSIX-style shell parser** rendered directly to an offscreen `Canvas2D` -> Three.js `CanvasTexture` mapped onto `ScreenSurface`.
    - Supports cursor line editing (`Left`, `Right`, `Home`, `End`, `Backspace`, `Delete`), `Up`/`Down` command history, `Tab` autocomplete (commands + relative/absolute paths), `Ctrl+C` (cancel current input line), `Ctrl+L` (clear screen), mouse-wheel / `Shift+PageUp`/`Shift+PageDown` scrollback buffer (up to 200 lines), single/double quotes, **pipes (`|`)**, and **output redirection (`>`, `>>`)**.
    - **Built-in Linux Commands:**
      - `ls` (supports `-l`, `-a`, `-la`, directory args), `cd` (supports `~`, `..`, `-`, absolute/relative paths), `pwd`, `cat` (supports multiple files & `--raw`), `open` (alias `xdg-open`), `cv`, `projects`, `tree`, `grep` (supports `-i`, regex/substring, stdin pipe or file), `find` (supports `-name`), `echo`, `mkdir`, `touch`, `rm` (supports `-r`/`-rf`, protects root `/`), `clear`, `whoami`, `hi`, `hello`, `uname` (`-a`), `history`, `help`, `man <cmd>`.
    - **Portfolio & 3D-World-Triggering Commands + Action-on-View Files:**
      - **Action-on-View rule:** Running `cat` OR `open` on special action files triggers their 3D or external action immediately (unless piped into another command like `cat cv.html | grep Google` or invoked with `cat --raw <file>`, in which case plain text is emitted cleanly to stdout!).
      - `cv` / `cat cv.html` / `open cv.html` -> Transitions to **`CV_VIEW`** mode: smoothly pans camera **90° left** over `0.85s` and levitates the live `https://cv.lindell.me` `<iframe>` floating in 3D space until closed!
      - `projects` / `cat projects` / `open projects` / `cat|open projects/<file>.md` (`jsbarcode.md`, `multi-gitter.md`, `sr-restored.md`, `home-assistant.md`) -> Transitions to **`PROJECTS_VIEW`** mode: smoothly pans camera **90° right** over `0.85s` to reveal 4 independently floating glowing dark-violet 3D project cards (`JsBarcode` with live scannable CODE128B barcode clock, `multi-gitter`, `sr-restored`, and `Home Assistant` with `SVT Play ↗` & `TV4 Play ↗` pills). Opening a specific `.md` file adds a brief `1.2s` focus highlight pulse on that card while keeping all 4 cards visible. `ls projects`, `cd projects`, `cat --raw projects/<file>.md`, and piped `cat projects/<file>.md | grep ...` strictly stay in-terminal.
      - `cat about.txt` / `open about.txt` (or clicking `about.txt` on the CRT) -> Prints Johan Lindell's real bio directly in the terminal (Software Engineer at Google in Stockholm, 20+ years building digital products, scalable systems & dev tools, currently working on video conferencing & WebRTC at Google, MSc Programming & Algorithms at Linköping University) AND triggers the on-demand lazy-loaded 3D character peek-and-wave (`johan_avatar.glb`, skipped for `cat --raw` or piped/redirected invocations).
      - `whoami`, `hi`, `hello` -> `whoami` prints literal `'johan'`, while `hi` / `hello` print `Hi! I'm Johan.` — all three trigger the same on-demand `3.20s` 3D character peek-and-wave when not piped or redirected.
      - `links/github.url`, `links/linkedin.url`, `links/email.url` -> `cat` OR `open` triggers external open (`https://github.com/lindell`, `https://www.linkedin.com/in/johan-lindell/`, `mailto:johan@lindell.me`) and logs `[OPENING] <url>` in the terminal (with clickable fallback link hint if browser popup blocker intervenes).
      - `/tmp/secrets.txt` *(hidden Easter egg, omitted from `#help-drawer`)* -> `cat` OR `open` (when not piped and without `--raw`) triggers **`SECRETS_TRAP`** mode: a `9.4s` cinematic horror-vaporwave sequence where the scene and CRT monitor slowly fade to pitch-black `#05020A`, ominous procedural Web Audio starts, glowing inward-slanted pixelated square eyes materialize and blink 3 times while `"Are you trying to steal?!"` glows and fades out, a giant shadowed low-poly mouth opens beneath the eyes and lunges forward to swallow the camera into blackout, and the workstation automatically reboots via the `1.35s` intro swoop with `[CONNECTION RESET BY GUARDIAN] Nice try.` (`Esc` aborts cleanly at any point; `cat --raw /tmp/secrets.txt` or piping outputs classified decoy text safely).
      - `look` / `orbit` -> Enters **`ORBIT`** mode for 360° 3D inspection.
      - `audio [on|off|toggle]` (alias `music`) -> Prints current audio state (`Audio: ON` / `Audio: OFF`) and clickable options (`on`, `off`, `toggle`) when run with no args, or toggles/sets audio AND triggers the exact same 3D speaker dial detent animation, axial recoil, red <-> green LED transition, and `dial_click` SFX.
      - `palette <vaporwave|midnight|sunset>` (no args prints current & options) -> Smoothly cross-fades sky gradient, sun color, fog, lighting, and checkered terrain palette over `0.7s`:
        - `vaporwave` (default): pink sunset sky `#FF5EA8`–`#F8A9C2`, yellow sun `#FFE46B`, purple-to-lime checkers.
        - `midnight`: deep synthwave indigo sky `#12072E`–`#4C1B7A`, neon magenta moon/sun `#FF4FA0`, dark navy-cyan-violet checkers.
        - `sunset`: warm coral-orange sky `#FF6B4A`–`#FFB36B`, bright gold sun `#FFF08A`, deep plum-amber-magenta checkers.
      - `crt <low|mid|high>` (no args prints current & options) -> Switches full-screen low-res render target resolution (`low = 320x180`, `mid = 480x270` default, `high = 640x360`).
      - `reboot` -> Smoothly jumps camera back to the far-horizon launch pose and replays the rapid `1.35s` swoop-in intro!
  - **90° Floating Live CV (`CV_VIEW` mode):**
    - Camera smoothly rotates **90° left** (yaw `+90°` around its own terminal position, `0.85s` cubic ease-in-out).
    - A Three.js `CSS3DObject` (rendered by `CSS3DRenderer` synchronized to the exact WebGL camera) fades and rises gently into mid-air along the `-X` view axis (`pos: [-2.15, 1.15, 1.48]`, facing `+X` toward the camera with a subtle `±1.5°` gentle floating tilt + `±0.025m` vertical levitation bob).
    - Contains a styled vaporwave glowing frame: top dark-violet bar (`#0D0618`) with `cv.lindell.me — CV` on the left and `[OPEN FULL]` (`window.open('https://cv.lindell.me', '_blank', 'noopener,noreferrer')`) + `[CLOSE · ESC]` buttons on the right, framing a **live scrollable `<iframe src="https://cv.lindell.me" title="Johan Lindell CV">`**. (Intentionally **no** offline fallback snapshot—`https://cv.lindell.me` is the single live source of truth.)
    - Clicking outside the CV frame on the vaporwave backdrop, clicking `[CLOSE · ESC]`, or pressing `Esc` smoothly closes the floating CV and rotates 90° right back to `TERMINAL` mode, automatically restoring keyboard focus to the terminal.
  - **90° Right Floating Projects Showcase (`PROJECTS_VIEW` mode):**
    - Camera smoothly glides **90° right** (`0.85s` `cubicInOut`) past the CRT workstation so the monitor, palm, and monolith exit off-screen left and the giant glowing vaporwave sun peeks boldly behind the upper-right `multi-gitter` card.
    - Renders **4 independently floating dark-violet `CSS3DObject` cards** (`JsBarcode` with mint `#6CFFCC` halo & live updating scannable ISO/IEC 15417 CODE128B SVG barcode clock, `multi-gitter`, `sr-restored`, and `Home Assistant` with distinct `SVT Play ↗` & `TV4 Play ↗` pills) plus a standalone centered `CLOSE · ESC` pill, each with subtle asynchronous 3D tilt and `3.0s` harmonic levitation bob.
    - Clicking any card or inline pill plays `ui_tick` and opens its corresponding GitHub repository in a new tab (`noopener,noreferrer`) without closing `PROJECTS_VIEW`; pressing `Esc`, clicking `CLOSE · ESC`, or clicking the open vaporwave backdrop glides cleanly back to `TERMINAL` and restores focus to `#terminal-input`.
  - **Look-Around Mode (`ORBIT` mode):**
    - Triggered by running `look`/`orbit` in the terminal (or clicking `look` inside `help`).
    - Camera smoothly pulls back over `0.85s` to the wide establishing orbit view centered on the workstation (`pos: [0.0, 1.18, 4.15]`, `target: [0.0, 0.72, 0.0]`, `fov: 54`) and enables damped `OrbitControls` pivoting around the computer so users can inspect the full Blender workstation (including rear CRT vents, coiled cable, stepped lavender pedestal, and plain-backed 3D retro speaker) and rolling checkered world.
    - Clicking directly on the CRT monitor or keyboard mesh (raycast hit) or pressing `Esc` glides smoothly back (`0.75s`) into `TERMINAL` mode; clicking the 3D speaker toggles audio cleanly while staying in `ORBIT` mode.
  - **Interactive 3D Retro Speaker Audio Dial (`retro_speaker.glb` + `SpeakerDialController.ts`):**
    - Sits on the right side of the lavender pedestal upper deck at `[0.540, 0.420, 0.035]`, rotated `-8°` (`-0.14 rad`), `scale: 0.94`.
    - Starts muted (`audioEnabled: false`, dial at `+145°` / ~7 o'clock, vivid red LED `#FF0032` + halo `#FF0A3A`).
    - Clicking/tapping anywhere on the speaker in `TERMINAL` or `ORBIT` mode (or running `audio`/`music` or activating `#speaker-a11y-toggle`) triggers a punchy `0.32s` `easeOutBack` (`c1 = 2.55`) mechanical-detent spring-overshoot rotation (`+145° <-> -45°` / ~1:30), `0.16s` `-0.0045m` axial press-in recoil, `0.18s` red <-> mint-green LED + additive halo crossfade with detent flash spike, and procedural `dial_click` SFX (`prefers-reduced-motion: reduce` snaps instantaneously). Ignored during `SECRETS_TRAP` while preserving active `audioEnabled` + dial/LED state across trap abort or auto-reboot.
- **State Machine / Modes:**
  - `LOADING` -> `INTRO` (auto 1.35s swoop-in) -> `TERMINAL` (default active state)
  - `TERMINAL` <-> `CV_VIEW` (triggered by `cv` / `cat cv.html` / `open cv.html`; exits via `Esc`, `[CLOSE · ESC]`, or backdrop click)
  - `TERMINAL` <-> `PROJECTS_VIEW` (triggered by `projects`, `cat`/`open projects`, or `cat`/`open projects/*.md`; exits via `Esc`, `CLOSE · ESC`, or backdrop click)
  - `TERMINAL` <-> `ORBIT` (triggered by `look`/`orbit`; exits via `Esc` or raycast click on CRT monitor/keyboard)
  - `CV_VIEW` / `PROJECTS_VIEW` <-> `ORBIT` / `CV_VIEW` / `PROJECTS_VIEW` (mutually exclusive overlays dismiss cleanly before transitioning)
  - Any mode -> `SECRETS_TRAP` (triggered by `cat`/`open /tmp/secrets.txt`; plays `8.75s` `DARKENING -> EYES_WARNING -> MOUTH_SWALLOW -> BLACKOUT` sequence then auto-reboots via `INTRO -> TERMINAL`, or aborts cleanly to `TERMINAL` on `Esc`)
  - Any mode -> `INTRO` (triggered by `reboot` command or `window.__ONESHOT__.reset()`)

---

## 4. Controls, Navigation & Input Devices
- **Supported Input Modes:**
  - **Keyboard (Desktop):** Direct typing into terminal (via auto-focused invisible `<input>` so typing starts immediately without needing to click), `Enter` submit, `Tab` autocomplete (or Tab through clickable terminal items on an empty prompt), `Up`/`Down` history, `Left`/`Right`/`Home`/`End` cursor edit, `Ctrl+C`, `Ctrl+L`, `Shift+PageUp`/`PageDown` scrollback, visually-hidden `#speaker-a11y-toggle` (`Enter`/`Space`), and `Esc` to exit `CV_VIEW`, `PROJECTS_VIEW`, `ORBIT`, or `SECRETS_TRAP`.
  - **Mouse (Desktop):** Click CRT screen or underlined clickable terminal items; click/hover 3D `retro_speaker` in `TERMINAL` or `ORBIT` mode to toggle audio (`cursor: pointer` + LED hover highlight); click 3D `MechanicalKeyboard` to focus terminal; mouse wheel over CRT scrolls terminal history; left-drag to orbit & wheel to zoom in `ORBIT` mode; click CRT monitor/keyboard in `ORBIT` to return; click outside CV/Projects cards to close.
  - **Touch (Mobile `390x844`):** Tap clickable terminal items directly on CRT screen without popping up the onscreen keyboard; tap 3D `MechanicalKeyboard` or blank CRT screen to summon mobile soft keyboard via hidden `<input>`; tap 3D `retro_speaker` on right pedestal to toggle audio without summoning keyboard; single-finger drag & pinch-zoom in `ORBIT` mode; scroll & tap links natively inside floating CV / mobile Projects stack.

| Input / Control | Binding / Selector | Behavior & Parameters |
| :--- | :--- | :--- |
| Terminal Typing | Global keydown / `#terminal-input` | Captures typing whenever in `TERMINAL` mode |
| Scroll Terminal | Wheel over CRT / `Shift+PgUp`/`PgDn` | Scrolls terminal canvas buffer (`3 lines` per tick, auto-snaps to bottom on new keystroke) |
| Toggle Look Around | Terminal `look` / `orbit` | Glides (`0.85s` cubic ease-in-out) between `TERMINAL` and `ORBIT` (`OrbitControls`: `enableDamping=true`, `dampingFactor=0.06`, `minDistance=2.0`, `maxDistance=14.0`, `minPolarAngle=15°`, `maxPolarAngle=89°`, `enablePan=false`) |
| Toggle Audio (3D Speaker) | Raycast click/tap on `retro_speaker` / `#speaker-a11y-toggle` / `audio [on\|off\|toggle]` | Unlocks `AudioContext` on first gesture; toggles ambient pad + SFX ON/OFF with `0.32s` detent overshoot dial turn (`+145° <-> -45°`), `0.16s` axial recoil, `0.18s` red <-> green LED transition + flash, and `dial_click` SFX (works in `TERMINAL` and `ORBIT`) |
| Close Floating CV / Projects / Orbit | `Esc` / `[data-action="close-cv"]` / `[data-action="close-projects"]` / backdrop click | Dismisses active overlay/mode and smoothly returns (`0.75s–0.85s`) to `TERMINAL` |
| Open Project Repository | Click `[data-project-card="<id>"]` / `[data-project-link="svt-play"\|"tv4-play"]` / `Enter` / `Space` | Plays `ui_tick` and opens the project's GitHub repository in a new tab (`noopener,noreferrer`) without closing `PROJECTS_VIEW` |
| Open Full CV | `[data-action="open-cv"]` | Opens `https://cv.lindell.me` in a new browser tab |
| Return to Terminal from Orbit | Raycast click on CRT mesh / keyboard | Smooth `0.75s` glide back to `TERMINAL` view |

- **Camera Behavior & Named Presets:**
  - Workstation sits at world origin `(0, 0, 0)` facing `+Z` (CRT screen center at `(0.0, 1.15, 0.08)`, monitor total height with pedestal `~1.62m`).
  - **`intro_start` (Far Horizon Launch):** `pos: [0.0, 4.6, 38.0]`, `target: [0.0, 1.05, 0.0]`, `fov: 42`
  - **`terminal` (Default Resting View — ~80% CRT Height):** `pos: [0.0, 0.91, 1.52]`, `target: [0.0, 0.822, 0.0]`, `fov: 42` (on mobile portrait `aspect < 0.85`, e.g., `390x844`, keeps the CRT zoomed in full-width and raised into the upper half of the viewport via dynamic `camZ` framing `|x| = 0.37` at `z = 0.13`, `posY = 0.80`, `targetY = 0.52`, `fov = 42`, while compacting & shifting `MechanicalKeyboard` cleanly left `x = -0.105, scaleX = 0.76` and seating `retro_speaker.glb` flush beside it on the right side of the lower lavender pedestal shelf at `[0.255, 0.335, 0.285]`, `rotation.y = -0.10`, `scale = 0.76`)
  - **`cv_view` (90° Left Pan):** `pos: [-0.75, 1.14, 0.45]`, `target: [-2.42, 1.14, -1.37]`, `fov: 36` (on mobile `390x844`, floating CV CSS3D scale adapts cleanly to fit 92% width × 70% height)
  - **`projects_view` (90° Right Pan):** `pos: [0.35, 1.08, 1.12]`, `target: [2.59, 1.11, 0.07]`, `fov: 36` (~65° rightward camera rotation past the CRT and sun; accepted by `setView('projects_view')` while `getViews()` stays `['intro_start', 'terminal', 'cv_view', 'orbit']`; on mobile `390x844`, automatically switches to the responsive `#projects-mobile-layer` scrollable vertical card stack)
  - **`orbit` (Centered Look-Around View):** `pos: [0.0, 1.18, 4.15]`, `target: [0.0, 0.72, 0.0]`, `fov: 54`

---

## 5. Subjects, Interactive Hotspots & Animations
### 5.1 Primary Hero Subject (`retro_workstation.glb`)
- **Role & Placement:** Centered at `(0, 0, 0)` resting flush on the flattened central plateau (`Y = 0`), oriented facing `+Z` (`forward_axis_three: "+Z"` exported from Blender `-Y`).
- **Component Hierarchy & Named Nodes (for Three.js binding):**
  - `PedestalBase` — stepped matte lavender plinth (`1.30m W × 1.10m D × 0.42m H` main upper deck, `0.26m H` front lower keyboard shelf, matching `concepts/hero_subject.png`).
  - `CRT_MonitorBody` — boxy warm-grey CRT housing (`0.78m W × 0.68m D × 0.72m H`) sitting cleanly atop its integrated base stand (`0.68m W × 0.56m D × 0.14m H`) with recessed horizontal floppy drive slot on the lower-right front face and tapered rear shell with molded ventilation louvers + recessed IEC power inlet.
  - `ScreenSurface` — dedicated slightly curved or flat-beveled quad/mesh recessed `0.04m` inside the front bezel (`0.58m W × 0.44m H`, clean `[0..1]` planar UVs oriented upright so `CanvasTexture` renders without flipping/stretching!).
  - `PowerLED` — small emissive mint indicator dot (`#6CFFCC`) on the lower-right monitor bezel, gently pulsing (`emissiveIntensity: 1.2 ± 0.25`) in Three.js.
  - `MechanicalKeyboard` — chunky retro beige full-layout keyboard (`0.62m W × 0.22m D × 0.055m H`) resting flush on the front lavender pedestal step, with grouped low-poly keycap rows + subtle coiled cable (`KeyboardCable`) routing cleanly from top-left rear of keyboard into the monitor base.
- **Animations / Interactive States:**
  - Subtle procedural CRT screen cursor blink + scroll redraw (`CanvasTexture.needsUpdate = true` only on dirty frames to keep GPU overhead minimal).
  - Subtle procedural keycap press dip (`-0.004m` micro-bounce on the `MechanicalKeyboard` group or subtle emissive power LED flicker when typing!).

### 5.2 Distant Landmarks & Interactive Entities
- **`vaporwave_palm.glb`:** Placed on a rolling left-horizon hill (`[-14.5, terrainY, -18.0]`, height `~4.6m`, dark sunset-violet silhouette), gentle procedural wind sway (`rotation.z = sin(t * 0.9) * 0.035`).
- **`floating_monolith.glb`:** Minimalist low-poly elongated octahedron (`0.75m W × 0.75m D × 2.1m H`) hovering over the left checkered hills (`[-16.0, 4.4, -4.5]`) so it frames the left side of both `environment_style.png` and `cv_floating_view.png`; gentle procedural hover (`y += sin(t * 1.1) * 0.18`) and slow rotation (`rotation.y = t * 0.25`).
- **`secrets_guardian.glb`:** Isolated dark-void low-poly guardian creature (`1.41m W × 1.31m D × 0.995m H`, centered geometric origin `(0, 0, 0)`, facing `+Z`, `1,080` tris) rendered exclusively inside `SecretsTrapController`'s isolated pitch-black `#05020A` void overlay pass through the same `PixelCrtPass` low-res pixelation + horizontal CRT scanlines. Exposes 9 named nodes (`EyeLeft`, `EyeRight`, `EyelidUpperLeft`, `EyelidUpperRight`, `EyelidLowerLeft`, `EyelidLowerRight`, `UpperJaw`, `LowerJaw`, `ThroatAbyss`) for procedural blinking, jaw hinging, internal dark blood-crimson throat illumination, and camera-swallow lunging.
- **`retro_speaker.glb`:** Chunky low-poly 1980s desktop speaker (`0.156m W × 0.150m D × 0.296m H` raw, `1,344` tris, `58.2 KB`, 3 named nodes: `SpeakerBody` with 8 horizontal louvers over recessed dark cone shadow, 4 rubber feet, and plain smooth chamfered back face; `SpeakerDial` with local origin strictly at its rotational shaft pivot `(-0.024, 0.064, +0.075)` in Three.js Y-up; `SpeakerLED` circular emissive lens). Placed on the right side of the lavender pedestal upper deck at `[0.540, 0.420, 0.035]`, `rotation.y = -0.14`, `scale = 0.94`, driven procedurally by `SpeakerDialController.ts` with hover highlight, `0.32s` mechanical-detent spring-overshoot rotation (`+145° <-> -45°`), `0.16s` axial recoil, and `0.18s` red <-> mint-green LED + `SpeakerLED_Halo` crossfade & detent flash.
- **`johan_avatar.glb` (Lazy-Loaded On Demand):** Ultra-low-poly flat-shaded full-body cartoony avatar of Johan Lindell (`0.545m W × 0.389m D × 1.387m H`, `2,420` tris, `176.9 KB`, 16 hierarchical pivot nodes: `AvatarRoot`, `LegsLower`, `TorsoPivot`, `TorsoSweater`, `HeadPivot`, `HeadMesh`, `GlassesFrame`, `GlassesLenses`, `ArmRightPivot`, `ArmRightUpper`, `ArmRightForearmPivot`, `ArmRightForearm`, `ArmLeftPivot`, `ArmLeftUpper`, `ArmLeftForearmPivot`, `ArmLeftForearm`, packed `256×256` `tex_johan_sweater.png`, sneakers grounded flush at `Y = 0.0`). Strictly **never fetched on initial page load**; lazy-loaded once on the first valid `cat`/`open about.txt`, CRT click on `about.txt`, `whoami`, `hi`, or `hello` trigger (cached hidden in `IDLE` thereafter). Driven procedurally by `CharacterPeekController.ts` across a `3.20s` cycle (`0.42s` `easeOutBack` peek-in -> `2.40s` `2.4 Hz` waving hold with shoulder follow-through, gentle torso bob, and head sway -> `0.38s` `easeInCubic` duck-back), automatically adapting between desktop left-of-CRT lean-out (`aspect >= 0.85`) and portrait mobile top-of-CRT pop-up (`aspect < 0.85`), with smooth mid-cycle re-triggers, immediate cancellation on `CV_VIEW`/`PROJECTS_VIEW`/`SECRETS_TRAP`/`INTRO`, `ORBIT` compatibility, and `prefers-reduced-motion: reduce` static `2.40s` hold. Non-interactive decorative 3D feedback (excluded from raycast hit targets and screen occluders).
- **Clickable 3D Hit Targets:** `retro_speaker` (`SpeakerBody`, `SpeakerDial`, `SpeakerLED`) acts as a primary raycast toggle in both `TERMINAL` and `ORBIT` modes (priority ahead of CRT/keyboard); `ScreenSurface` supports clickable terminal items in `TERMINAL` mode; `MechanicalKeyboard` focuses/summons input; `CRT_MonitorBody` / `ScreenSurface` / `MechanicalKeyboard` glide back to `TERMINAL` from `ORBIT` mode.

---

## 6. Stage, Environment & Chapter Layout
- **Step 1 Baseline (Core Stage + Primary Hero Subject):**
  - Procedural rolling checkered terrain mesh (`160m × 160m`, `96 × 96` grid vertices, flattened smoothly within `r < 5.0m` around `(0,0)` so `Y = 0` under the workstation), procedural sunset sky dome + glowing yellow sun disc (`pos: [18.0, 6.2, -48.0]`), calibrated sunset directional + hemisphere + rim lighting + PMREM IBL, `retro_workstation.glb` placed at `(0, 0, 0)` with placeholder dark-violet terminal texture on `ScreenSurface`, full-screen low-res pixelation + CRT scanline post-pass (`480x270`), and the `terminal` resting camera pose matching `concepts/hero_mockup.png`.
- **Full Scene Layout:**
  - Adds `vaporwave_palm.glb` and `floating_monolith.glb` at their approved horizon coordinates, live interactive `CanvasTexture` POSIX terminal + virtual filesystem, rapid `1.35s` far-horizon `INTRO` swoop-in, `CSS3DRenderer` 90° left `CV_VIEW` with live `https://cv.lindell.me` iframe, `[LOOK AROUND]` `OrbitControls`, `[HELP]` quick-command drawer, `palette` and `crt` runtime shaders/targets, and procedural Web Audio soundscape.

---

## 7. HTML/CSS UI Overlay & Responsive Layout
- **Hero Header / Editorial Copy:**
  - Intentionally **zero** big marketing headline or hero banner over the 3D scene—the CRT terminal itself (`LINDELL.ME OS v1.0 // TYPE 'help'`) IS the homepage hero, matching `concepts/hero_mockup.png` 1:1.
- **Control Bar / Interactive Panels:**
  - **Top-Right Viewport Sky & Accessible Speaker Toggle (`#speaker-a11y-toggle`):**
    - `#hud-bar` and `#help-drawer` have been intentionally removed so the upper pink sunset sky stays 100% uncluttered.
    - A visually-hidden (`sr-only`) `<button id="speaker-a11y-toggle" data-action="speaker-toggle">` inside `#ui-overlay` exposes synced `aria-pressed` and `aria-label` keyboard/screen-reader parity for the 3D speaker audio toggle (disabled during `body.is-secrets-trap`).
  - **Floating CV CSS3D Panel (`#cv-floating-frame`):**
    - Visible only in `CV_VIEW`. `580px × 560px` logical DOM dimensions scaled into 3D CSS3D units (`scale: 0.00178`) so it occupies ~78% viewport height × ~48% viewport width centered in the 90°-left frame, matching `concepts/cv_floating_view.png`.
    - Header bar: `#0D0618` background, `cv.lindell.me — CV` left label, `OPEN FULL` and `CLOSE · ESC` right pill buttons.
    - Body: `<iframe src="https://cv.lindell.me" title="Johan Lindell CV" loading="eager">` with crisp white `#FAFAFA` backing, native vertical scrolling, and clickable links.
  - **Floating Projects Showcase (`#projects-css3d-layer` / `#projects-mobile-layer`):**
    - Visible only in `PROJECTS_VIEW`. On desktop (`aspect >= 0.85`), renders 5 independent `CSS3DObject` elements (`scale: 0.00192`, `z-index: 10`) forming a gently tilted 2×2 constellation (`JsBarcode` mint-halo hero card with live updating ISO/IEC 15417 CODE128B SVG barcode clock + `● LIVE CLOCK`, `multi-gitter`, `sr-restored`, `Home Assistant` with `SVT Play ↗` & `TV4 Play ↗` pills) plus standalone centered `CLOSE · ESC` pill.
    - On mobile portrait (`aspect < 0.85`, e.g., `390x844`), seamlessly reparents the exact same 5 interactive DOM elements into `#projects-mobile-layer` (`z-index: 15`, `inset: 12px 0 0 0`, vertically scrollable centered card stack with transparent margins showing the open vaporwave world and zero horizontal overflow).
  - **Loading Overlay & WebGL Fallback:**
    - Minimal `#0D0618` full-screen boot loader fading out smoothly (`300ms`) right before the `INTRO` swoop begins.
    - Graceful WebGL2-unavailable fallback card displaying a clean monospace message and direct link to `https://cv.lindell.me`.
- **Safe Zones & Pointer-Events Hygiene:**
  - Root `#ui-overlay` wrapper uses `pointer-events: none`; only `#cv-floating-frame` and active projects cards/pills enable `pointer-events: auto` (plus `#speaker-a11y-toggle` for keyboard/SR access, disabled during `body.is-secrets-trap`).
  - When `CV_VIEW` or `PROJECTS_VIEW` is inactive, their containers set `pointer-events: none`, `aria-hidden="true"`, and `tabindex="-1"` on controls so they never intercept clicks, focus, or orbit drags.
- **Mobile (`390x844`) Adaptation:**
  - Camera adapts automatically on portrait aspect (`aspect < 0.85`): `terminal` stays zoomed in full-width and raised into the upper half of the screen (`fov: 42`, `camZ ≈ 2.22`, `posY = 0.80`, `targetY = 0.52` at `390x844`) so the terminal stays visible above the mobile soft keyboard; `MechanicalKeyboard` compacts cleanly to the left (`x = -0.105, scaleX = 0.76`, coiled cable intact) and `retro_speaker.glb` sits flush beside it on the lower lavender shelf (`[0.255, 0.335, 0.285]`, `scale: 0.76`, zero clipping).
  - Tapping clickable terminal items on the CRT executes them without popping up the onscreen keyboard; tapping the 3D `MechanicalKeyboard` or blank CRT focuses the hidden `<input id="terminal-input">` (`font-size: 16px; inputmode="text"`) to bring up the mobile keyboard; tapping the 3D speaker toggles audio without summoning the keyboard.
  - In `CV_VIEW`, the floating CV panel adapts its CSS3D scale/width (`width: min(92vw, 420px); height: 70vh`) so `https://cv.lindell.me` (which is already mobile-responsive!) renders cleanly without horizontal overflow.

---

## 8. Audio Specification
- **Audio Style Brief:** Subtle, nostalgic late-80s lo-fi vaporwave ambient soundscape paired with crisp tactile retro-computer micro-SFX—100% procedurally synthesized via Web Audio API (zero external audio file downloads). Starts **muted** on initial load (respecting browser autoplay rules) and unlocks/toggles cleanly via the 3D retro speaker dial (or `audio`/`music` terminal command / `#speaker-a11y-toggle`). Ambient bed stays ultra-gentle (`-24 dBFS` RMS floor) so terminal typing and chimes stay crisp and never fatiguing.
- **SFX / Ambience Table:**

| Sound ID | Trigger Event | Acoustic Character (Procedural Web Audio) | Duration | Peak Tier |
| :--- | :--- | :--- | :--- | :--- |
| `ambient_pad` | 3D speaker toggled ON | Warm detuned triangle/sine vaporwave Maj7 chord pad (`Fmaj7` -> `Em7` slow LFO filter sweep `220Hz–680Hz` low-pass) | Looping | `-24 dBFS` |
| `dial_click` | 3D speaker clicked / tapped or `audio on\|off\|toggle` executed | Tactile mechanical rotary switch detent snap: bandpass noise click (`2.8kHz`, `Q=3.2`, `12ms`) + woody/plastic detent body thump (`420Hz -> 180Hz` triangle drop on ON; `260Hz -> 105Hz` on OFF); plays before a tracked `65ms` `ctx.suspend()` grace on mute so both ON and OFF clicks are crisply audible | `32 ms` | `-11 dBFS` |
| `key_click` | Printable key / backspace in terminal | Short filtered noise burst + woody `1.8kHz–2.4kHz` bandpass mechanical keycap click (slight pitch jitter `±6%`) | `28 ms` | `-14 dBFS` |
| `cmd_enter` | Command submitted (`Enter`) | Crisp dual-tone retro terminal confirmation chirp (`520Hz -> 780Hz` sine/square) | `70 ms` | `-12 dBFS` |
| `cmd_error` | Unknown command / invalid path | Soft muted low retro buzz (`190Hz -> 145Hz` filtered triangle) | `110 ms` | `-14 dBFS` |
| `cam_whoosh` | `INTRO` swoop, 90° `CV_VIEW` pan, `ORBIT` glide | Airy low-pass swept pink-noise + soft sub-sine shimmer | `450 ms` | `-16 dBFS` |
| `ui_tick` | Hover/click on HUD pills & help chips | Ultra-short crisp `1.2kHz` sine tick | `20 ms` | `-16 dBFS` |
| `ominous_drone` | `/tmp/secrets.txt` trap start (`t = 0.0s -> 9.2s`) | Deep detuned minor-2nd + tritone dark synth bass drone (`41.2Hz` + `43.65Hz` + `58.27Hz`) with resonant low-pass sweep (`90Hz -> 380Hz`) & `0.65Hz` heartbeat pulse on dedicated trap bus (unlocks even when `[AUDIO]` is OFF; ducks `ambient_pad` if ON without altering pill state) | `9.2s` | `-16 dBFS` |
| `ominous_blink_tick` | Each of the 3 guardian blinks (`t = 3.3s, 4.6s, 5.8s`) | Hollow low-mid filtered triangle thud (`110Hz -> 55Hz`) | `65 ms` | `-18 dBFS` |
| `ominous_jaw_swell` | Guardian mouth open & lunge (`t = 6.8s -> 8.2s`) | Rising dissonant dark brass/sawtooth cluster (`82.4Hz` + `87.3Hz` + `116.5Hz`, cutoff `180Hz -> 1400Hz`) + filtered pink-noise rush | `1.4s` | `-11 dBFS` |
| `ominous_chomp` | Jaws snap shut around camera (`t = 8.2s`) | Visceral sub-boom (`95Hz -> 28Hz` sine drop) + low-passed crunch noise burst decaying into blackout | `420 ms` | `-8 dBFS` |

---

## 9. Blender Asset & Export Pipeline
- **Mode:** `3D (.glb)` exported to `public/assets/models/<asset_id>.glb`
- **Coordinate & Pivot Rules:**
  - `1` Blender unit = `1.0` meter in Three.js; origin at bottom-center `(0, 0, 0)` resting flush on `Z = 0` (Three.js `Y = 0`), except `floating_monolith.glb` which has its origin at geometric center `(0, 0, 0)` for clean hover/spin animation.
  - Under glTF `export_yup=True`, Blender `(x, y, z)` exports to Three.js `(x, z, -y)`. **Model front-facing subjects along Blender `-Y`** so they export facing **Three.js `+Z`** directly toward the default `+Z` camera.
- **Materials, Textures & Web Budget:**
  - IEC sRGB -> linear Principled BSDF materials; clean matte-plastic & matte-stone PBR values (`roughness: 0.55–0.85`, `metallic: 0.0`).
  - Optional baked subtle Cycles AO/albedo textures at `512×512` or `1024×1024` (power-of-two PNG/WebP packed in `.glb`); total combined `.glb` payload across all 3 models under `1.5 MB`.
  - Clean flat/hard-edged low-poly shading with crisp small chamfers (`0.008m–0.015m` bevels) so edges catch warm sunset rim highlights even after low-res pixelation.
- **Modular Asset Families / Shared Interface Specs:**
  - `retro_workstation.glb` is authored as a single cohesive multi-node `.glb` so the CRT monitor, base stand, mechanical keyboard, coiled cable, and stepped lavender pedestal mate with zero gaps or Z-fighting.
  - **Strict Screen Node Contract:** `ScreenSurface` MUST be a separate named mesh object inside `retro_workstation.glb` with clean non-inverted planar `[0..1]` UV mapping filling the recessed bezel aperture (`aspect ~ 4:3`, `0.58m × 0.44m`) so Three.js can swap its material cleanly to the live terminal `CanvasTexture`.
- **Asset Catalog Summary:**

| Asset ID | Type | Export Path | Dimensions (m, W × D × H) | Tri Budget (Soft / Hard) | Animations / States |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `retro_workstation` | `blender_3d` | `public/assets/models/retro_workstation.glb` | `1.30 × 1.10 × 1.56` | `3,500 / 8,000` | Static geometry; named nodes `ScreenSurface`, `PowerLED`, `CRT_MonitorBody`, `MechanicalKeyboard` animated/driven in Three.js |
| `vaporwave_palm` | `blender_3d` | `public/assets/models/vaporwave_palm.glb` | `2.40 × 2.40 × 4.60` | `600 / 1,500` | Static geometry; subtle procedural wind sway in Three.js |
| `floating_monolith` | `blender_3d` | `public/assets/models/floating_monolith.glb` | `0.75 × 0.75 × 2.10` | `120 / 400` | Static faceted octahedron; procedural hover + Y-spin in Three.js |
| `secrets_guardian` | `blender_3d` | `public/assets/models/secrets_guardian.glb` | `1.41 × 1.31 × 1.00` | `1,200 / 3,000` | Articulated dark-void creature (`1,080` tris); 9 named nodes (`EyeLeft/Right`, `EyelidUpper/LowerLeft/Right`, `UpperJaw`, `LowerJaw`, `ThroatAbyss`) procedurally driven in `SecretsTrapController` |
| `retro_speaker` | `blender_3d` | `public/assets/models/retro_speaker.glb` | `0.156 × 0.150 × 0.296` | `800 / 1,800` | Chunky 1980s desktop speaker (`1,344` tris, `58.2 KB`, plain chamfered back); 3 named nodes (`SpeakerBody`, `SpeakerDial` at shaft pivot, `SpeakerLED`) procedurally driven in `SpeakerDialController` |
| `johan_avatar` | `blender_3d` | `public/assets/models/johan_avatar.glb` | `0.545 × 0.389 × 1.387` | `1,200 / 2,600` | Lazy-loaded flat-shaded cartoony avatar (`2,420` tris, `176.9 KB`, packed `256×256` `tex_johan_sweater.png`); 16 hierarchical pivot nodes procedurally driven in `CharacterPeekController` (desktop left-side lean-out / portrait mobile top-of-CRT pop-up) |

---

## 10. Three.js Architecture & Coding Standards
- **Stack:** Vite + TypeScript (`strict: true`) + `three` (`@types/three`) + `three/examples/jsm/renderers/CSS3DRenderer.js` + `three/examples/jsm/controls/OrbitControls.js` + `three/examples/jsm/loaders/GLTFLoader.js` + clean modular CSS.
- **Project Layout:**
  - `index.html`
  - `src/main.ts`
  - `src/scene/` (`VaporwaveScene.ts`, `TerrainShader.ts`, `SkySunShader.ts`, `PixelCrtPass.ts`, `CameraRig.ts`, `FloatingCvView.ts`, `FloatingProjectsView.ts`, `Palettes.ts`, `SecretsTrapController.ts`, `SpeakerDialController.ts`, `CharacterPeekController.ts`, `motionPreference.ts`)
  - `src/terminal/` (`VirtualFs.ts`, `ShellParser.ts`, `ShellCommands.ts`, `TerminalRenderer.ts`, `PortfolioContent.ts`)
  - `src/interaction/` (`InputController.ts`, `RaycastController.ts`)
  - `src/ui/` (`HudOverlay.ts`, `Code128Barcode.ts`, `TerminalA11yLinks.ts`)
  - `src/audio/` (`VaporwaveAudio.ts`)
  - `src/styles/` (`main.css`)
  - `src/debug/oneshotBridge.ts`
  - `public/assets/models/`
  - `tests/` (unit tests for `VirtualFs`, `ShellParser`, pipes/redirects, action-on-view triggers, and headless verification harness)
- **Rendering Standards:**
  - `SRGBColorSpace`, `ACESFilmicToneMapping` (exposure `1.05`), procedural `PMREMGenerator` IBL, `PCFSoftShadowMap` with tight directional shadow frustum (`±4m` around workstation), `Math.min(devicePixelRatio, 2)` on the final composite pass, `import.meta.env.BASE_URL` for all asset paths, and complete GPU disposal (`geometry`, `material`, `texture`, `renderTarget`, `renderer`) on teardown/reset.
  - Low-res `WebGLRenderTarget` recreated cleanly on window resize and `crt <low|mid|high>` changes with zero leaked render targets.
- **Verification Bridge (`window.__ONESHOT__`):**
  - Exposes:
    - `ready: boolean`
    - `setDeterministic(enabled: boolean): void` (freezes cursor blink phase & ambient animation clock to fixed deterministic time unless stepped)
    - `step(dtSeconds: number): void` (advances camera transitions, swoop intro, floating CV bob, monolith hover, and cursor blink deterministically)
    - `render(): void`
    - `getState(): { mode: 'LOADING' | 'INTRO' | 'TERMINAL' | 'CV_VIEW' | 'PROJECTS_VIEW' | 'ORBIT' | 'SECRETS_TRAP'; palette: string; crtPreset: string; cwd: string; audioEnabled: boolean; helpOpen: boolean; cvVisible: boolean; projectsVisible: boolean; barcodeClockText: string; lastCommand: string; secretsTrapPhase: 'IDLE' | 'DARKENING' | 'EYES_WARNING' | 'MOUTH_SWALLOW' | 'BLACKOUT'; secretsTrapTime: number; speakerDialAngleDeg: number; speakerLedState: 'red' | 'green'; speakerDialTransitioning: boolean; characterAvatarLoaded: boolean; characterPeekPhase: 'IDLE' | 'LOADING' | 'PEEK_IN' | 'WAVING' | 'PEEK_OUT'; characterPeekVisible: boolean; characterPeekProgress: number; characterPeekScreenBounds: { minX: number; maxX: number; minY: number; maxY: number; width: number; height: number } | null }`
    - `getMetrics(): { fps: number; drawCalls: number; triangles: number; renderWidth: number; renderHeight: number }`
    - `getViews(): string[]` (`['intro_start', 'terminal', 'cv_view', 'orbit']`)
    - `setView(name: string): void` (immediately jumps camera & mode cleanly to named view including `'projects_view'` for visual QA)
    - `setCamera(pos: [number, number, number], target: [number, number, number]): void`
    - `runCommand(cmd: string): string` (helper for automated terminal & trigger verification)
    - `reset(): void` (resets FS, palette, CRT preset, and replays `INTRO` -> `TERMINAL`)

---

## 11. Explicit Out of Scope
- Real Linux kernel / WebAssembly VM (e.g., `v86`, BusyBox WASM, or networked SSH backend) — shell is a fast, deterministic in-memory TypeScript POSIX-like environment.
- Offline/bundled static HTML fallback copy of `cv.lindell.me` — the floating CV always loads the live `https://cv.lindell.me` URL directly in its floating 3D `<iframe>`.
- Backend APIs, persistent database/localStorage user accounts, contact form submission endpoints, or analytics trackers.
- External CDN font/icon dependencies that fail offline (all terminal/HUD styling uses clean local/system monospace stacks; only the live `https://cv.lindell.me` iframe loads external content).
- Multi-user networking, WebXR/VR headsets, or physics ragdolls.

---

## Iteration History
- **2026-12-09 — `001_tmp_secrets_trap` (`/tmp/secrets.txt` Dark Guardian Trap Easter Egg):** Seeded hidden `/tmp/secrets.txt` action-on-view Easter egg triggering a `9.4s` dark-void sequence with new Blender asset `public/assets/models/secrets_guardian.glb` (`1,080` tris, 9 named articulated nodes), synced `PixelCrtPass` darkness fade + dark-void low-res CRT pass, pixel-font crimson warning overlay (`#secrets-warning-layer`), 4 procedural Web Audio ominous synth cues on an isolated trap bus, `Esc` abort, reduced-motion & mobile `390x844` adaptation, and full E2E verification (`8/8` tests green, `5/5 MATCH` Brutal Art Director Mode).
- **2026-12-09 — `002_projects_showcase` (90° Right Floating Projects Showcase with Live JsBarcode Clock):** Added symmetric 90° right `PROJECTS_VIEW` camera preset (`CameraRig.ts`), 4 independently floating dark-violet `CSS3DObject` project cards + standalone `CLOSE · ESC` pill (`FloatingProjectsView.ts`), zero-dependency ISO/IEC 15417 CODE128B SVG live barcode clock (`Code128Barcode.ts`, deterministic `16:29:12` base stepping cleanly per second), expanded `~/projects/` (`jsbarcode.md`, `multi-gitter.md`, `sr-restored.md`, `home-assistant.md`) with action-on-view `projects` / `cat` / `open` triggers while keeping `ls projects`, `cd projects`, `cat --raw`, and pipes in-terminal, updated `[HELP]` drawer chip (`projects`), responsive `390x844` scrollable mobile stack, full keyboard/a11y + `prefers-reduced-motion` support, and full E2E verification (`10/10` tests green, `5/5 MATCH` Brutal Art Director Mode).
- **2026-12-09 — `003_speaker_dial` (Remove Top HUD Bar & Add 3D Retro Speaker Audio Dial):** Removed floating `#hud-bar` (`LOOK AROUND`, `HELP`, `AUDIO`) and `#help-drawer` (deleted `src/ui/HelpDrawer.ts`) for an uncluttered upper sunset sky; created low-poly Blender asset `public/assets/models/retro_speaker.glb` (`1,344` tris, `58.2 KB`, 3 named nodes `SpeakerBody`, `SpeakerDial` at exact shaft pivot, `SpeakerLED`, plain smooth chamfered back face) placed on the right pedestal at `[0.540, 0.420, 0.035]`, `rotation.y = -0.14`, `scale = 0.94`; added `SpeakerDialController.ts` with `0.32s` `easeOutBack` (`c1=2.55`) detent spring-overshoot rotation (`+145° <-> -45°`), `0.16s` `-0.0045m` axial press-in recoil, `0.18s` red (`#FF0032`) <-> mint-green (`#00FF98`) LED + additive halo crossfade/flash, hover highlight, and reduced-motion instant snap; wired 3D speaker raycasting in `TERMINAL` and `ORBIT` modes, procedural `dial_click` Web Audio SFX with `65ms` mute-suspend grace, `audio`/`music` terminal commands, visually-hidden `#speaker-a11y-toggle`, updated `MOBILE_TERMINAL_PRESET` (`pos: [0.09, 1.12, 3.24]`) keeping CRT + speaker 100% visible & tappable on `390x844`, and full E2E verification (`11/11` cumulative tests green, `5/5 MATCH` Brutal Art Director Mode).
- **2026-12-10 — `004_character_peek` (Lazy-Loaded Low-Poly Character Peek & Wave):** Created flat-shaded ultra-low-poly full-body 3D avatar `public/assets/models/johan_avatar.glb` (`2,420` tris, `176.9 KB`, 16 hierarchical pivot nodes, packed `256×256` Nordic fair-isle `tex_johan_sweater.png`, honey-amber rounded-panto glasses, sneakers grounded at `Y = 0.0`) strictly lazy-loaded on demand (zero initial boot fetch) via `VaporwaveScene.ensureCharacterAvatarLoaded()`; added `CharacterPeekController.ts` driving a `3.20s` peek-in / `2.4 Hz` mitten-hand wave / duck-back animation with automatic desktop left-of-CRT lean-out (`aspect >= 0.85`) vs. portrait mobile top-of-CRT pop-up (`aspect < 0.85`), smooth mid-cycle re-triggers, mode interruption cancellation, `ORBIT` support, and `prefers-reduced-motion: reduce`; wired non-suppressing `sideEffectAction` on `/home/johan/about.txt`, `whoami`, and new built-in `hi` / `hello` greeting commands (`cat --raw` and piped/redirected commands cleanly bypass peek); added `tests/test_feat_004_character_peek.mjs` + `tests/capture_feat_004_character_peek.mjs` achieving `17/17` cumulative tests green and `5/5 MATCH` in Brutal Art Director Mode with zero GPU leaks.
