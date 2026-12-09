# Step 02 — Pure Visual Fidelity Gate: 90° Right Projects Constellation Composition, Card Glows, Live CODE128 Barcode & Motion Polish

- **Feature ID:** `002_projects_showcase`
- **Step ID:** `step_02`
- **VISUAL_FIDELITY_GATE:** `true`
- **MAJOR_VISUAL_STEP:** `true`
- **FINAL_STEP:** `false`
- **Review Caps:** `max_w1 = 6`, `max_w2 = 6`, **Brutal Art Director Mode on Wave 1 AND Wave 2**
- **Relevant Concepts:**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/002_projects_showcase/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/cv_floating_view.png`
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

> **Authorized Text Delta vs `hero_mockup.png`:** Per `FEATURE.md` Section 3.2, the `sr-restored` card footer MUST display `github.com/lindell/sr-restored ↗` (NOT `sr-restored.se ↗`). Do NOT flag this intentional spec update as a visual defect!

---

## 2. Pure Visual Fidelity Gate Mandate

**ZERO new interactive features.** This step exists solely to dial `view_projects_desktop.png`, `view_projects_midnight.png`, `view_projects_mobile.png`, `view_projects_mobile_scrolled.png`, and `projects_pan.mp4` to a **5/5 MATCH** against `concepts/features/002_projects_showcase/hero_mockup.png` with zero regressions against `baseline/view_main.png`:

1. **Composition & Framing Match (`1280x720`):**
   - Giant yellow-peach vaporwave sun peeking prominently out from behind the upper-right `multi-gitter` card (~68% from left, ~41% from top), zero CRT monitor, zero palm, zero monolith visible.
   - 4 independently floating dark-violet cards with distinct subtle 3D perspective tilts matching `hero_mockup.png`, clear horizontal & vertical gaps showing open pink sunset sky, sun glow, and purple-to-lime checkered hills between and around every card.
   - Constellation footprint (~56% viewport width × ~64% viewport height including standalone centered `CLOSE · ESC` pill below the bottom gap).
   - Top-right HUD pills (`LOOK AROUND`, `HELP`, `AUDIO`) cleanly positioned in the upper-right sky safe zone with zero overlap.
2. **Card Visual Craft, Borders, Glows & Typography:**
   - `JsBarcode`: crisp `#6CFFCC` mint border + luminous mint outer glow, mint `JS · LIBRARY` pill, crisp `#F7F4FF` rounded white-lavender barcode box with razor-sharp `#0D0618` CODE128 bars, crisp centered monospace `16:29:12` readout, and sleek overlapping/bottom-right `● LIVE CLOCK` dark-teal/mint pill matching `hero_mockup.png`.
   - `multi-gitter`, `sr-restored`, `Home Assistant`: crisp pink-to-lavender gradient borders (`1.5px`) + matching luminous neon halos (no flat dull borders, no clipped box-shadow overflow on CSS3D wrapper elements!), authentic pastel category pills (`GO · CLI`, `WEB · RSS`, `PYTHON · HA`), crisp `↗` arrows, refined vertical spacing, and `SVT Play ↗` / `TV4 Play ↗` dark rounded pills with subtle lavender borders on `Home Assistant`.
   - Standalone `CLOSE · ESC` pill centered below the 2×2 grid with subtle pink/lavender neon border glow matching `hero_mockup.png`.
3. **Motion & Live Clock Craft (`projects_pan.mp4`):**
   - Smooth, hitch-free `0.85s` 90° right pan from `TERMINAL` -> gentle asynchronous floating bob across all 4 cards + live barcode clock cleanly ticking `16:29:12` -> `16:29:13` -> `16:29:14` with visible bar changes -> smooth `0.85s` pan back to `TERMINAL`.
4. **Mobile Portrait (`390x844`) & `midnight` Palette Cohesion:**
   - All 4 cards glow crisply over the vaporwave sky/sun/checkered hills with generous side margins, zero clipping/overflow, legible CODE128 barcode, and cleanly reachable `CLOSE · ESC` pill.
   - `midnight` palette harmonizes cleanly with the dark-violet glowing cards and `#hud-bar`.

---

## 3. Out-of-Scope / Guardrails
- Do NOT add new commands, files, or features.
- Do NOT modify existing Blender `.glb` models, global WebGL lighting, sky/sun/terrain shaders, or `TERMINAL` / `CV_VIEW` / `ORBIT` / `SECRETS_TRAP` visuals (`comparison_before_after.png` MUST confirm zero unintended visual drift in `view_main.png`).
