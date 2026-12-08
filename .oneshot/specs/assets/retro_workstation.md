# Canonical Asset Spec: `retro_workstation` (Hero Asset)

## 1. Identity & Paths
- **Asset ID:** `retro_workstation`
- **Type:** `blender_3d` (Hero Asset — mandatory Wave 1 & Wave 2, `max_w1 = 6`, `max_w2 = 6`)
- **Blend Source:** `/home/lindell/DevZone/lindell_me_3d/assets_src/retro_workstation/retro_workstation.blend`
- **Build Script:** `/home/lindell/DevZone/lindell_me_3d/assets_src/retro_workstation/build.py`
- **Export Target:** `/home/lindell/DevZone/lindell_me_3d/public/assets/models/retro_workstation.glb`
- **Review Directory:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/assets/retro_workstation`
- **Concept References:**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/hero_subject.png` (primary 3-view turnaround blueprint)
  - `/home/lindell/DevZone/lindell_me_3d/concepts/hero_mockup.png` (front zoomed-in terminal framing & proportions)

## 2. Geometry, Coordinates & Named Node Contract
- **Units & Origin:** `1` Blender unit = `1.0` meter. Origin `(0, 0, 0)` at bottom-center of `PedestalBase` resting flush on Blender `Z = 0` (Three.js `Y = 0`).
- **Orientation:** Model front-facing along **Blender `-Y`** so under glTF `export_yup=True` the workstation faces **Three.js `+Z`** directly toward the default `+Z` camera.
- **Overall Dimensions (m):** `1.30m W (X) × 1.10m D (Y) × 1.56m H (Z)` (approximate envelope matching `concepts/hero_subject.png` proportions).
- **Triangle Budget:** Soft target `<= 3,500` tris; hard ceiling `8,000` tris. Exported `.glb` payload `<= 1.0 MB`.
- **Mandatory Named Object Nodes (strictly preserved in glTF export):**
  1. `PedestalBase` — Stepped solid matte lavender-purple plinth (`#8B6CE0` / `#6E4FC2`, roughness `0.78`): rear upper deck (`1.30m W × 0.72m D × 0.42m H`) stepping cleanly down to a front lower keyboard shelf (`1.18m W × 0.38m D × 0.26m H`, centered in X, flush seamlessly against front face of upper deck with light crisp `0.008m` chamfers).
  2. `CRT_MonitorBody` — Chunky 1980s warm-grey/beige CRT monitor (`#B8B4AC` / `#9E9A92`, satin plastic roughness `0.62`) resting flush atop the upper deck of `PedestalBase`:
     - Integrated rectangular desktop base/neck (`0.68m W × 0.54m D × 0.14m H`, resting at `Z = 0.42m`) featuring a crisp recessed horizontal 3.5" floppy drive slot + tiny eject button notch on its lower-right front face (matching `hero_subject.png` and `hero_mockup.png`).
     - Boxy front CRT monitor cabinet (`0.78m W × 0.30m D × 0.70m H`, bottom at `Z = 0.56m`, top at `Z = 1.26m`) with crisp beveled outer rim and deeply recessed inner screen bezel (`0.045m` inward taper toward the screen glass, `#5E5B56` inner shadow tone).
     - Tapered rear CRT tube housing extending cleanly backward (`0.42m` additional depth behind front cabinet) with clean recessed parallel ventilation louver slots on the sloped top-rear face and a recessed dark IEC 3-prong power inlet box on the lower rear panel (matching the right view of `hero_subject.png`).
  3. `ScreenSurface` — **CRITICAL CONTRACT:** Dedicated separate mesh object positioned flush inside the recessed front bezel (`0.58m W × 0.44m H`, centered around `X = 0`, `Z = 0.92m`, subtle gentle cylindrical/pillow CRT bulge `0.012m` or clean flat-recessed quad facing `-Y` in Blender / `+Z` in Three.js). MUST have a clean, single, upright, non-inverted planar UV map spanning `[0.0, 1.0]` across `U` (left-to-right when viewed from the front) and `[0.0, 1.0]` across `V` (bottom-to-top) so Three.js `CanvasTexture` displays terminal text crisp, unmirrored, and unstretched! Base material: deep midnight-violet `#0D0618` dark CRT glass (`roughness: 0.22`).
  4. `PowerLED` — Small emissive mint-cyan rectangular/circular LED dot (`#6CFFCC`, emissive strength `2.5`) inset into the lower-right corner of the front CRT bezel (matching `hero_mockup.png` and `hero_subject.png`).
  5. `MechanicalKeyboard` — Separate chunky retro beige mechanical keyboard (`#D6D0C4` body, `#E0DBD0` main alphanumeric keycap blocks, `#8E8A82` modifier/function/enter keycap blocks, `roughness: 0.65`) resting flush on the front lower shelf of `PedestalBase` (`0.64m W × 0.23m D × 0.052m H`, subtle ergonomic front-to-back wedge tilt `6°`), featuring clearly sculpted low-poly keycap clusters (ESC + F-key row, main QWERTY block, arrow cluster, numpad) and 3 tiny status LED rectangles in the top-right corner matching `hero_mockup.png` and `hero_subject.png`.
  6. `KeyboardCable` — Low-poly coiled grey-beige cable (`#B8B4AC`) emerging from the rear-left of `MechanicalKeyboard`, looping cleanly up the step onto the upper deck with a tight horizontal spiral coil segment, and plugging cleanly into the lower-left side/rear of the monitor base with zero floating gaps or interpenetration.

## 3. Acceptance Criteria
- Matches all 3 views of `concepts/hero_subject.png` and front proportions of `concepts/hero_mockup.png` (chunky boxy retro CRT, stepped matte lavender pedestal, floppy slot on lower-right base, mint LED on lower-right bezel, beige mechanical keyboard + coiled cable, rear tapered housing with top louvers and IEC power socket).
- Zero floating parts, zero Z-fighting, zero inverted normals, clean flat/beveled low-poly shading with crisp edge readability.
- `ScreenSurface` is a distinct named mesh with verified upright `[0..1]` planar UVs facing Three.js `+Z` (`forward_axis_three: "+Z"`).
- All 6 named nodes (`PedestalBase`, `CRT_MonitorBody`, `ScreenSurface`, `PowerLED`, `MechanicalKeyboard`, `KeyboardCable`) exist cleanly in the exported `.glb`.
- Within triangle (`<= 8,000` hard) and payload (`<= 1.0 MB`) budgets.

## 4. Verbatim Style Brief (from DESIGN.md Section 2)
- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room.
- **Color Palette:**
  - **Sky Gradient (Default `vaporwave`):** Top zenith `#FF4FA0` -> mid sky `#FF7EB6` -> warm horizon haze `#F8A9C2` (subtle horizontal gradient banding).
  - **Vaporwave Sun:** Upper disc `#FFE46B` -> lower horizon glow `#FF9B54`.
  - **Checkered Terrain (Near/Foreground):** Deep dark violet `#230A3B` alternating with vivid magenta-purple `#B832D6` and mid violet `#7C1FA8`.
  - **Checkered Terrain (Mid/Distant Hills):** Acid lime-green `#7AE582`, retro teal-green `#3B8675`, and dark indigo `#2A194D` transitioning smoothly over distance with a warm sunset tint band along the transition ridge.
  - **Workstation Hardware:** Warm beige-grey CRT casing `#B8B4AC` (shaded `#9E9A92`), slightly warmer beige mechanical keyboard `#D6D0C4` with muted grey modifier keycaps `#8E8A82`, matte lavender-purple stepped pedestal `#8B6CE0` (shaded `#6E4FC2`), dark recessed bezel shadow `#5E5B56`.
  - **CRT Terminal Screen:** Deep midnight-violet glass `#0D0618`, bright mint-cyan prompt & cursor `#6CFFCC`, soft pink headers/highlights `#FF7EB6`, crisp off-white/lavender output `#F0E6FF`, soft violet directory labels `#B49BFF`, muted error coral `#FF6E8A`.
  - **Distant Landmarks:** Dark sunset-violet palm silhouette `#4C2468`, faceted matte lavender-indigo floating octahedron monolith `#6D54A8` / `#4A347E`.
  - **UI Overlay & Floating CV Frame:** Crisp 1px `#230A3B` hairline borders on subtle translucent pink/violet pills (`rgba(255, 198, 224, 0.28)` idle, `#0D0618` with `#6CFFCC` text on hover/active); floating CV header `#0D0618` with `#F0E6FF` text and luminous `#FF7EB6` / `#8B6CE0` outer frame glow.
- **Lighting, Shadows & IBL Character:** Soft warm sunset key directional light from right-rear-above (`#FFD6B8`), cool magenta-lavender hemisphere fill (`sky: #FF9AC4`, `ground: #3B1B66`), subtle cool violet rim light (`#9B7BFF`), matte-satin plastic roughness (`0.55–0.72`) with crisp low-poly bevels.
