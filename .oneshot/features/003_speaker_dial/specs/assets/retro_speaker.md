# Canonical Asset Spec: `retro_speaker` (`003_speaker_dial`)

- **Feature ID:** `003_speaker_dial`
- **Asset ID:** `retro_speaker`
- **Mode:** `create`
- **Type:** `blender_3d` (Hero Interactive Prop — articulated rotary dial + emissive LED)
- **Tier:** Hero / Interactive (`is_hero: true`, `wave2_mandatory: true`, `max_w1: 6`, `max_w2: 6`)
- **Source Build Script:** `/home/lindell/DevZone/lindell_me_3d/assets_src/retro_speaker/build.py`
- **Blend File:** `/home/lindell/DevZone/lindell_me_3d/assets_src/retro_speaker/retro_speaker.blend`
- **Export Path:** `/home/lindell/DevZone/lindell_me_3d/public/assets/models/retro_speaker.glb`
- **Review Directory:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/003_speaker_dial/reviews/assets/retro_speaker/`

## Approved Concept Art & Sibling References
- **Primary Turnaround Reference:** `/home/lindell/DevZone/lindell_me_3d/concepts/features/003_speaker_dial/retro_speaker.png`
- **Live Scene Composition Reference:** `/home/lindell/DevZone/lindell_me_3d/concepts/features/003_speaker_dial/hero_mockup.png`
- **Sibling Hardware Reference:** `/home/lindell/DevZone/lindell_me_3d/public/assets/models/retro_workstation.glb` (and `/home/lindell/DevZone/lindell_me_3d/assets_src/retro_workstation/build.py`)

## Verbatim Effective `STYLE_BRIEF`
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

## Exact Dimensions, Coordinates & Budgets
- **Overall Dimensions (Three.js Y-up, meters):** `0.165m W × 0.155m D × 0.275m H`
  - Three.js bounds: `X in [-0.0825, +0.0825]`, `Y in [0.0, 0.275]`, `Z in [-0.0775, +0.0775]` (plus slight front protrusion of dial/LED up to `Z ≈ +0.098`).
  - Blender bounds (Z-up, front facing `-Y`): `X in [-0.0825, +0.0825]`, `Y in [-0.0775, +0.0775]` (dial protrudes toward `-Y` to ~`-0.098`), `Z in [0.0, 0.275]`.
  - Origin `(0, 0, 0)` strictly at **bottom-center resting flush on the bottom of the 4 rubber feet (`Z = 0.0` in Blender / `Y = 0.0` in Three.js)** so placing the speaker at `[0.545, 0.420, 0.035]` rests flush on the `retro_workstation.glb` pedestal upper deck (`Y = 0.420`) with zero float or sinking.
- **Forward Axis:** Model front face facing **Blender `-Y`** so glTF `export_yup=True` exports **`forward_axis_three: "+Z"`**.
- **Triangle Budget:** Soft `800` tris / Hard `1,800` tris.
- **Web Payload Budget:** `.glb <= 100 KB` (zero external or oversized textures; clean Principled BSDF materials only).

## Strict Named Nodes & Mechanical Pivot Contract
All three nodes MUST exist as separate top-level mesh objects (with applied scale `(1,1,1)` and identity rotation `(0,0,0)` in Blender):

1. **`SpeakerBody`** (origin at `(0, 0, 0)`):
   - Chunky chamfered 1980s rectangular beige-grey cabinet (`0.165m W × 0.155m D × 0.270m H` sitting atop `0.005m` rubber feet -> total `0.275m H`), crisp `0.007m`–`0.008m` flat bevels/chamfers on outer edges matching `retro_speaker.png` and `retro_workstation.glb` (with front cabinet face slightly inset/framed cleanly at the outer chamfer).
   - **Front Slatted Horizontal Grille (upper ~55% of front face):**
     - Rectangular recessed dark grille aperture (`X in [-0.056, +0.056]`, Blender `Z in [0.118, 0.238]`) framed by a crisp chamfered dark-grey surround (`Mat_Speaker_BezelDark`).
     - **9 horizontal louver slats** evenly spaced across the aperture (`Mat_Speaker_BezelDark` / `Mat_Speaker_Shaded` top catch-light bevels so slats read cleanly at 270p!), angled/stepped slightly to match `retro_speaker.png`.
     - **Recessed circular dark speaker cone shadow** (`Mat_Speaker_Recess` `#1E1629` + subtle dark-charcoal inner cone dish) behind the horizontal louvers so the circular speaker driver subtly reads through the slats as shown in `retro_speaker.png`.
   - **Subtle Recessed Dial Well:** Slight circular chamfered dark recess on the front panel behind `SpeakerDial` (`X = -0.024, Z = 0.064`, radius ~`0.032m`) matching the crisp dark rim visible around the knob in `retro_speaker.png`.
   - **4 Dark Rubber Feet Pads (`Mat_Speaker_Foot` `#3B3834`):** 4 low-profile rectangular/chamfered rubber pads tucked slightly inset at the 4 bottom corners, with bottom faces strictly at `Z = 0.0` (Three.js `Y = 0.0`), height `0.005m`.
   - **Plain Smooth Chamfered Back Face:** Completely plain, smooth chamfered rear panel — **ZERO** rear vents, grilles, labels, jacks, or cables (per `retro_speaker.png` right view and `FEATURE.md` Section 5.1 / Section 8).

2. **`SpeakerDial`** (**CRITICAL PIVOT CONTRACT**):
   - **Local Object Origin:** Placed strictly at the exact rotational shaft center:
     - Blender object location: `(-0.024, -0.0775, 0.064)` -> Three.js local node position: `(-0.024, 0.064, +0.0775)`.
     - All mesh vertices of `SpeakerDial` are authored in local space centered on `(0, 0, 0)` so rotating `SpeakerDial.rotation.z` in Three.js spins purely around the shaft center with **zero wobble or orbital drift**!
   - **Geometry:** Prominent **12-sided faceted cylindrical rotary knob** (matching `retro_speaker.png`), outer radius `~0.0285m`, slightly tapered/chamfered front face protruding `~0.020m` forward (`Blender Y in [+0.004, -0.020]` in local space so the back shaft extends `0.004m` into the recessed dial well — preventing any gap during the `-0.0045m` axial press-in recoil!).
   - **Pointer Indicator Groove:** Crisp recessed dark vertical indicator groove (`Mat_Speaker_Recess` / `Mat_Speaker_BezelDark`, width `~0.0042m`, length from outer bevel inward ~`0.015m`, depth `~0.003m`) oriented **strictly vertically toward 12 o'clock (`+Z` in Blender / `+Y` in Three.js)** at `rotation = (0, 0, 0)`.
     - This guarantees:
       - Three.js `rotation.z = +145°` (`+2.5307 rad`) points down-left at ~7 o'clock (OFF state, matching `retro_speaker.png` left view & `hero_mockup.png`).
       - Three.js `rotation.z = -45°` (`-0.7854 rad`) points up-right at ~1:30 (ON state, matching `retro_speaker.png` center view).
   - **Material:** Main knob body uses `Mat_Speaker_Body` (with `Mat_Speaker_Shaded` chamfer ring if helpful for silhouette crispness), indicator groove uses `Mat_Speaker_Recess` / `Mat_Speaker_BezelDark` for high contrast even after 270p pixelation.

3. **`SpeakerLED`**:
   - **Position:** Centered at Blender `(+0.046, -0.0785, 0.088)` -> Three.js `(+0.046, 0.088, +0.0785)` (sits to the right and slightly above dial center, matching `retro_speaker.png` and `hero_mockup.png`).
   - **Geometry:** 8-sided circular chamfered/domed emissive lens (diameter `~0.0145m`, radius `~0.0072m`), seated cleanly into a tiny subtle bezel collar on the front face (extending from `Y = -0.074` to `-0.0815` in Blender so it never Z-fights with the front casing at `Y = -0.0775`).
   - **Material:** `Mat_Speaker_LED` (default OFF state: red base `#2B060D`, emissive `#FF3B5C`, `Emission Strength = 1.6`, `roughness = 0.2`, `metallic = 0.0`) — cleanly swappable at runtime in `SpeakerDialController.ts` between red (`#FF3B5C`) and mint-green (`#00FF98`).

## Required Materials (Principled BSDF, IEC sRGB -> Linear)
| Material Name | sRGB Base Hex | Roughness | Metallic | Emission | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `Mat_Speaker_Body` | `#B8B4AC` | `0.62` | `0.0` | None | Matches `Mat_CRT_Body` in `retro_workstation.glb` |
| `Mat_Speaker_Shaded` | `#9E9A92` | `0.64` | `0.0` | None | Matches `Mat_CRT_Shaded` (subtle inner bevels/recess lip) |
| `Mat_Speaker_BezelDark` | `#5E5B56` | `0.68` | `0.0` | None | Matches `Mat_CRT_BezelDark` (grille frame & horizontal slats) |
| `Mat_Speaker_Recess` | `#1E1629` | `0.75` | `0.0` | None | Matches `Mat_DarkRecess` (deep grille backing, cone shadow, dial groove) |
| `Mat_Speaker_Foot` | `#3B3834` | `0.85` | `0.0` | None | 4 bottom rubber feet pads |
| `Mat_Speaker_LED` | `#2B060D` | `0.20` | `0.0` | `#FF3B5C` (`1.6`) | Default muted/OFF vivid retro red LED |

## Geometry & Shading Quality Requirements
- Flat hard-edged low-poly shading (`poly.use_smooth = False`) across cabinet, slats, feet, and faceted 12-sided dial; clean non-sliver chamfers (subdivide long thin bevel strips if needed so aspect ratios remain healthy, zero `inspect_glb.py` warnings).
- Zero open boundary holes, zero flipped normals (`recalc_face_normals`), zero non-manifold/degenerate geometry, zero Z-fighting.
- All transforms applied on `SpeakerBody`; `SpeakerDial` and `SpeakerLED` keep clean local pivot origins with scale `(1,1,1)` and rotation `(0,0,0)`.
- `build.py` must be 100% deterministic and self-contained (running it regenerates `retro_speaker.blend` and `public/assets/models/retro_speaker.glb` identically).

## Acceptance Criteria
1. Visually matches `/home/lindell/DevZone/lindell_me_3d/concepts/features/003_speaker_dial/retro_speaker.png` across front 3/4, front ortho, side, and plain chamfered back 3/4 views.
2. `export_manifest.json` reports:
   - `named_nodes` includes `SpeakerBody`, `SpeakerDial`, `SpeakerLED`
   - `forward_axis_three: "+Z"`
   - `bounds_yup.min[1]` ≈ `0.0` (flush on rubber feet) and `size` ≈ `[0.165, 0.275, 0.155..0.175]`
   - `total_triangles <= 1800` (target `~800`), `glb_bytes <= 102400`
   - `warnings: []`
3. Rotating `SpeakerDial` around local Z (in Blender local Y / Three.js local Z) produces zero wobble, zero back-gap during `-0.0045m` axial press-in, and puts the pointer groove at ~7 o'clock for `+145°` and ~1:30 for `-45°`.
4. Back face is completely plain and chamfered (zero vents/jacks).
