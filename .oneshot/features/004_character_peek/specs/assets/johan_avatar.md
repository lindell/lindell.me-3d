# Canonical Asset Spec: `johan_avatar` (`mode: create`)

## 1. Identity & Pipeline
- **Feature ID:** `004_character_peek`
- **Asset ID:** `johan_avatar`
- **Mode:** `create` (brand-new 3D Hero character asset; zero existing `.blend`/`.glb` files modified)
- **Type:** `blender_3d` (Hero articulated character — **`is_hero: true`**, **Wave 2 MANDATORY**, `max_w1 = 6`, `max_w2 = 6`)
- **Source Paths:**
  - Build script: `/home/lindell/DevZone/lindell_me_3d/assets_src/johan_avatar/build.py`
  - Blend file: `/home/lindell/DevZone/lindell_me_3d/assets_src/johan_avatar/johan_avatar.blend`
  - Packed sweater texture: `/home/lindell/DevZone/lindell_me_3d/assets_src/johan_avatar/tex_johan_sweater.png` (`256x256` sRGB PNG, packed into `.blend` & `.glb`, also copied to `iter_<N>/tex_johan_sweater.png` for reviewer inspection)
- **Export Path:** `/home/lindell/DevZone/lindell_me_3d/public/assets/models/johan_avatar.glb`
- **Primary Concept Art (MUST MATCH 1:1):**
  - 3-View Turnaround Sheet: `/home/lindell/DevZone/lindell_me_3d/concepts/features/004_character_peek/johan_avatar.png`
  - In-Scene Hero Composition: `/home/lindell/DevZone/lindell_me_3d/concepts/features/004_character_peek/hero_mockup.png`
  - Sibling Workstation Reference: `/home/lindell/DevZone/lindell_me_3d/concepts/hero_subject.png`

---

## 2. Verbatim Effective `STYLE_BRIEF`
- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room. `johan_avatar.glb` uses a charming, chunky ultra-low-poly cartoony style (~1:4 head-to-body indie-3D/vinyl-toy proportions, bold flat-shaded geometric facets, simplified mitten hands, chunky limbs, and crisp readable facial features that stay unmistakably clear through the `480x270` CRT pixelation pass).
- **Character (`johan_avatar.glb`) Color Palette (use `review_studio.srgb_hex_to_linear("#RRGGBB")`!):**
  - **Skin (`Mat_Avatar_Skin`):** Warm soft matte peach `#F2B89B` (shaded ears/neck crease `Mat_Avatar_SkinShaded` `#DDA082`), `roughness: 0.72`, `metallic: 0.0`.
  - **Hair (`Mat_Avatar_HairTop`, `Mat_Avatar_HairBase`):** Tousled golden-brown facets — upper sunlit golden-brown `#C48E3D`, side/base warm chestnut `#8E5F24`, `roughness: 0.74`, `metallic: 0.0`.
  - **Beard & Brows (`Mat_Avatar_Beard`, `Mat_Avatar_Brow`):** Geometric faceted block in warm reddish-brown / sandy ginger `#A35D30` (brows `#A67232`), `roughness: 0.76`, `metallic: 0.0`.
  - **Eyes & Smile (`Mat_Avatar_Eye`, `Mat_Avatar_Teeth`, `Mat_Avatar_MouthInner`):** Deep steel-blue cartoon oval eyes `#243A54` (`roughness: 0.38`), crisp smile teeth `#F7F3EC` (`roughness: 0.45`), warm coral-red mouth interior `#A8444A` (`roughness: 0.72`).
  - **Eyeglasses (`Mat_Avatar_GlassesFrame`, `Mat_Avatar_GlassesLens`):** Signature chunky rounded-panto keyhole-bridge frames + temple arms resting cleanly over ears in translucent warm champagne/honey-amber acetate `#D49540` (`roughness: 0.24`, `metallic: 0.0`, subtle translucency or crisp solid honey-amber with `alpha: 0.90` / `BLEND` or `OPAQUE` glossy amber acetate — ensure `GlassesFrame` stays vivid, chunky, and unmistakably legible at `480x270` without sorting glitches! Using `OPAQUE` rich warm honey-amber `#D49540` with `roughness: 0.24` on `Mat_Avatar_GlassesFrame` and `BLEND` `opacity: 0.16` `#FFF7E8` `roughness: 0.12` on `Mat_Avatar_GlassesLens` guarantees zero WebGL alpha-sorting bugs over the eyes while reading as authentic honey-amber acetate frames + reflective lenses!).
  - **Nordic Knit Sweater (`Mat_Avatar_Sweater`, `Mat_Avatar_SweaterRib`):** Warm cream/off-white `#EDE6D6` base with crisp 360°-wrapping geometric Nordic fair-isle band motifs (diamonds, dots, horizontal stripes in warm taupe-brown `#7E6654` and muted sand `#BBA890` via packed `256x256` `tex_johan_sweater.png`, `Nearest` or crisp pixel-clean layout matching `johan_avatar.png`!) + ribbed collar, sleeve cuffs, and bottom hem (`#D4C4AE` / `#EDE6D6` alternating vertical rib stripes).
  - **Trousers & Sneakers (`Mat_Avatar_Pants`, `Mat_Avatar_PantsCuff`, `Mat_Avatar_Sneaker`, `Mat_Avatar_SneakerTrim`):** Matte dark slate-indigo rolled-cuff pants `#3C3D57` (rolled cuff `#4E506E`, `roughness: 0.78`), chunky off-white retro low-top sneakers `#EFECE4` with light warm-grey sole/toe/lace trim `#CFC8BC` (`roughness: 0.68`).
- **Shading & Material Rules:**
  - **Strictly flat-shaded (`use_smooth = False` on all faces)** to produce crisp low-poly faceted charm matching `johan_avatar.png` and `hero_mockup.png`.
  - Set `mat.use_backface_culling = True` on all closed solid meshes (`doubleSided: false`).
  - No muddy AO baking — clean solid linear PBR materials + crisp `256x256` packed `tex_johan_sweater.png` for the fair-isle Nordic chest/shoulder band and ribbed cuffs/hem.

---

## 3. Dimensions, Coordinate Rules & Strict Hierarchical Pivot Contract
- **Coordinate System:**
  - `1` Blender unit = `1.0` meter.
  - Modeled facing **Blender `-Y`** so glTF `export_yup=True` exports with **`forward_axis_three: "+Z"`** (facing directly toward the Three.js `+Z` camera).
  - Blender `(x, y, z)` maps to Three.js `(x, z, -y)`:
    - Viewer's LEFT = character's anatomical RIGHT = `-X` in both Blender and Three.js.
    - Viewer's RIGHT = character's anatomical LEFT = `+X` in both Blender and Three.js.
- **Overall Dimensions (Three.js Y-up):**
  - Full standing height: **`1.45m`** (`y ∈ [0.0, 1.45]`, ±0.03m tolerance).
  - Width: `~0.54m` (neutral standing arms down, `x ∈ [-0.27, +0.27]`).
  - Depth: `~0.40m` (`z ∈ [-0.20, +0.20]`).
  - **Origin `(0, 0, 0)`** at bottom-center flush on the bottom of both sneaker soles (`min.y === 0.0` within `±0.002m`).
- **Proportional Ratios (Matching `johan_avatar.png` ~1:4 chunky indie vinyl-toy feel):**
  - Head + tousled hair: large, expressive, ~`0.42–0.46m` tall (`y ≈ 1.00..1.45`), ~`0.34–0.38m` wide across ears/glasses so the face, honey-amber glasses, steel-blue oval eyes, wide grin, and beard stay super bold and readable through the `480x270` CRT pixel pass!
  - Neck: short chunky cylinder/prism embedded cleanly inside both collar and head (`y ≈ 0.96..1.04`).
  - Torso sweater: chunky tapered rounded-box (`y ≈ 0.54..1.00`, width `~0.36m` at shoulders tapering gently to `~0.34m` at ribbed bottom hem).
  - Legs + rolled-cuff trousers + chunky sneakers: `y ≈ 0.00..0.56` (sneakers `0.00..0.09`, rolled cuffs `0.09..0.14`, trousers `0.14..0.56` extending up inside bottom of sweater by `~0.04m` so waist lean `±15°` never exposes a gap!).
- **Strict Hierarchical Node Tree (ALL 16 EXACT NODE NAMES REQUIRED for `CharacterPeekController.ts`):**
  Note: In Blender, use Empty or Mesh parent-child hierarchy with exact local offsets (in Blender Z-up coordinates!) so glTF exports exact Three.js Y-up node names and pivot positions:
  1. `AvatarRoot` — Root Empty at `(0, 0, 0)`.
  2. `LegsLower` — Child of `AvatarRoot` at `(0, 0, 0)`: pelvis/hips top cap (extending slightly up into torso waist to prevent waist-bend gap), left & right dark slate trousers with chunky rolled cuffs, and chunky off-white retro low-top sneakers with light grey sole & lace-bar accents resting flush at `Z = 0` (Three.js `Y = 0.0`).
  3. `TorsoPivot` — Child Empty of `AvatarRoot` at Blender `(0.0, 0.0, 0.56)` -> Three.js `(0.0, 0.56, 0.0)`.
  4. `TorsoSweater` — Child Mesh of `TorsoPivot` (local `(0,0,0)`): cream Nordic knit sweater torso with 360°-wrapping fair-isle band, ribbed crew collar, and ribbed bottom hem (extending `~0.02m` below waist pivot to overlap `LegsLower` cleanly during lean).
  5. `HeadPivot` — Child Empty of `TorsoPivot` at local Blender `(0.0, 0.0, 0.44)` -> Three.js `(0.0, 0.44, 0.0)` (world height `1.00m`).
  6. `HeadMesh` — Child Mesh of `HeadPivot` (local `(0,0,0)`): chunky neck base embedded into collar, flat-shaded low-poly head, stylized faceted ears, sculpted angular nose, bold tousled golden-brown spiky/swept hair tufts (matching front 3/4, front, and rear 3/4 silhouette in `johan_avatar.png` with rich multi-tone golden top / chestnut sides & back), crisp oval dark steel-blue eyes slightly proud/inset cleanly on face front, friendly arched sandy-brown eyebrows, geometric faceted ginger-brown full beard + mustache framing a joyful wide open smile (crisp white upper teeth + warm coral-red mouth cavity — zero dark hollow gap!).
  7. `GlassesFrame` — Child Mesh of `HeadPivot`: chunky low-poly rounded-panto / octagonal honey-amber eyeglass rims framing each eye cleanly, authentic keyhole bridge resting over the nose bridge, and crisp temple arms extending back along the sides of the head to hook cleanly over both ears (matching rear 3/4 view of `johan_avatar.png`!). Subdivide slender rim/temple bars lengthwise if needed so triangle aspect ratios stay `<= 18`.
  8. `GlassesLenses` — Child Mesh of `HeadPivot`: clean inset flat/lightly beveled lens panes strictly inside `GlassesFrame` rims using `Mat_Avatar_GlassesLens` (`alphaMode: BLEND`, `opacity: 0.16`, `baseColor: #FFF7E8`) so the dark steel-blue oval eyes stay 100% crisp behind them.
  9. `ArmRightPivot` — Child Empty of `TorsoPivot` at local Blender `(-0.20, 0.0, 0.37)` -> Three.js `(-0.20, 0.37, 0.0)` (character's anatomical RIGHT shoulder = viewer's LEFT outer waving arm!).
  10. `ArmRightUpper` — Child Mesh of `ArmRightPivot`: rounded spherical/faceted shoulder cap embedded slightly into torso shoulder (so raising the arm `-2.15 rad` around Z never exposes a shoulder gap or ugly pinch!) + upper Nordic-striped sweater sleeve hanging straight down along Blender `-Z` (Three.js `-Y`) to elbow `(0, 0, -0.17)`.
  11. `ArmRightForearmPivot` — Child Empty of `ArmRightPivot` at local Blender `(0.0, 0.0, -0.17)` -> Three.js `(0.0, -0.17, 0.0)`.
  12. `ArmRightForearm` — Child Mesh of `ArmRightForearmPivot`: elbow overlap cap + lower cream sweater sleeve + ribbed wrist cuff + simplified chunky warm-peach **mitten hand** (four fused blocky fingers + distinct angled thumb on the anatomical outer `-X` side when palm faces `-Y` front, so when the arm raises `-2.15 rad` around Three.js Z to wave beside the CRT, the palm faces forward `+Z` toward the viewer and the thumb sits naturally on the inner/CRT side matching `hero_mockup.png`!).
  13. `ArmLeftPivot` — Child Empty of `TorsoPivot` at local Blender `(+0.20, 0.0, 0.37)` -> Three.js `(+0.20, 0.37, 0.0)` (character's anatomical LEFT shoulder = viewer's RIGHT inner arm).
  14. `ArmLeftUpper` — Child Mesh of `ArmLeftPivot`: shoulder overlap cap + upper sleeve hanging down to `(0, 0, -0.17)`.
  15. `ArmLeftForearmPivot` — Child Empty of `ArmLeftPivot` at local Blender `(0.0, 0.0, -0.17)` -> Three.js `(0.0, -0.17, 0.0)`.
  16. `ArmLeftForearm` — Child Mesh of `ArmLeftForearmPivot`: elbow overlap cap + lower sleeve + ribbed wrist cuff + mirrored chunky warm-peach mitten hand (thumb on `+X` when palm faces `-Y` front).

---

## 4. Technical Budgets & Verification Requirements
- **Triangle Budget:** Soft **`1,200`** / Hard **`2,600`** triangles (target `1,400–2,300` tris for crisp chunky low-poly craft with clean headroom below `2,600`).
- **Web Payload Budget:** `glb_bytes <= 180,000` bytes (`<= 180 KB`).
- **Zero Slivers / Open Holes / Flipped Normals / Manifest Warnings:** `inspect_glb.py` must report `warnings: []`, all 16 named nodes present, `forward_axis_three: "+Z"`, `bounds_yup.min[1] ≈ 0.0`, `bounds_yup.max[1] ≈ 1.45`.
- **Mandatory Review Renders (`iter_<N>/`):**
  1. Canonical `review_studio.render_asset_turntable(...)` with `forward_axis="-Y"`, `hero_pitch_deg=3.0`, `resolution=512`, `samples=32`, `backdrop_hex="#E6E4EC"` (clean soft light studio matching `johan_avatar.png`), `contact_sheet=True` -> produces `contact_sheet.png`, `front.png`, `back.png`, `left.png`, `right.png`, `three_quarter.png`, `top.png`, `hero_angle.png`.
  2. **Posed Waving Verification Render (`pose_waving_front.png` & `pose_waving_34.png`)**: Temporarily pose `TorsoPivot` (`rot_y_blender = +0.20` -> wait: remember Blender `Y` vs `Z`! In Blender `-Y` forward, rotating around Blender `Y` leans left/right; specifically rotating `TorsoPivot` around Blender `-Y` by `+0.20 rad` = Blender `rotation_euler.y = -0.20` leans toward `-X`, and raising `ArmRightPivot` by Blender `rotation_euler.y = +2.15` raises it out to `-X` and `+Z`! Reset all pose rotations back to `(0, 0, 0)` BEFORE saving `.blend` and exporting `.glb`!) and render `pose_waving_front.png` so both implementer and reviewer can inspect the exact waving silhouette, mitten thumb orientation, and shoulder/elbow/waist joint integrity with zero gaps!
  3. **Sweater Albedo Texture Copy:** Save `tex_johan_sweater.png` directly into `iter_<N>/tex_johan_sweater.png`.
  4. **Export Manifest:** `iter_<N>/export_manifest.json` written via `inspect_glb.write_export_manifest(...)` with `extra={"asset_id": "johan_avatar", "forward_axis_three": "+Z", "pivot_nodes_verified": True, "warnings": warnings_list}`.

---

## 5. Acceptance Criteria
1. Unmistakable likeness and charm matching [johan_avatar.png](../../../concepts/features/004_character_peek/johan_avatar.png) across front, front 3/4, waving pose, and rear 3/4 views: ~1:4 chunky proportions, bold tousled golden-brown hair silhouette, translucent honey-amber rounded-panto keyhole-bridge glasses with temples over ears, clear steel-blue oval eyes, warm wide grin with white teeth + coral mouth interior, geometric ginger-brown beard, 360°-wrapping Nordic fair-isle cream knit sweater, dark slate rolled-cuff trousers, and chunky off-white sneakers.
2. Crisp flat-shaded low-poly facets that remain unmistakably expressive and legible even when downsampled to `480x270` pixel resolution.
3. All 16 required hierarchical pivot nodes present with exact names and local origins; waving pose render confirms zero shoulder/elbow/waist detachment or clipping.
4. Sneakers sit flush on `Y = 0.0` (`bounds_yup.min[1] ≈ 0.0`), total height `~1.45m`, triangles `<= 2,600`, `.glb <= 180 KB`, `warnings: []`.
