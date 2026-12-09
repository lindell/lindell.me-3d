# Canonical Asset Spec: `secrets_guardian`

- **Feature ID:** `001_tmp_secrets_trap`
- **Asset ID:** `secrets_guardian`
- **Mode:** `create` (Hero articulated creature asset — **Wave 2 MANDATORY**, `max_w1 = 6`, `max_w2 = 6`)
- **Type:** `blender_3d`
- **Source Paths:**
  - `assets_src/secrets_guardian/build.py`
  - `assets_src/secrets_guardian/secrets_guardian.blend`
- **Export Path:** `public/assets/models/secrets_guardian.glb`
- **Review Dir:** `.oneshot/features/001_tmp_secrets_trap/reviews/assets/secrets_guardian/`

---

## 1. Approved Visual References (MUST Inspect via `read_file`)
- **Primary 3-View Blender Turnaround Sheet:** `/home/lindell/DevZone/lindell_me_3d/concepts/features/001_tmp_secrets_trap/secrets_guardian.png`
- **In-Void Eyes + Warning Text Mockup:** `/home/lindell/DevZone/lindell_me_3d/concepts/features/001_tmp_secrets_trap/hero_mockup.png`
- **In-Void Swallow Climax Mockup:** `/home/lindell/DevZone/lindell_me_3d/concepts/features/001_tmp_secrets_trap/swallow_climax_mockup.png`

---

## 2. Verbatim `STYLE_BRIEF`
- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room. During the `/tmp/secrets.txt` trap, the creature (`secrets_guardian.glb`) is ultra-simple and **part of the dark** — zero sculpted brows, zero lit outer face/lip outlines, rendered on the exact same uniform chunky nearest-neighbor low-res pixel grid + horizontal CRT scanlines as the rest of the world.
- **New Feature Accent Palette (Amber-Red Retro Danger Void):**
  - **Void Darkness:** Pitch-dark midnight void `#05020A`.
  - **Creature Outer Shell & Masking Eyelids:** Unlit/matte pitch-black `#05020A` (and `#08050E` studio base) so outer jaws and inward-slanted eyelids merge seamlessly into the void with zero bright rim or lit eyebrows.
  - **Glowing Square Eyes:** Piercing warning-amber bright core `#FFAA2B` transitioning cleanly in stepped pixel-friendly bands to fiery orange `#FF5E2B` and blood-red outer rim `#FF2A4B`, with cold tiny pitch-black square pupils `#05020A`.
  - **Shadowed Teeth (In the Dark):** Muted ash-lavender/bone tips (`#B8ACBE` max brightness on central front tips only) falling off sharply into dark shadowed violet-plum (`#4E3A4D` -> `#28182E` -> `#05020A`) toward roots and outer mouth corners — NEVER blinding white, emerging eerily out of the blackness.
  - **Throat Abyss:** Deep ominous dark blood-crimson inner throat gradient (`#3D0614` -> `#1F030A`) vanishing into pitch-black `#05020A` at the center depth.

---

## 3. Coordinate System, Dimensions, Pivot & Budget
- **Coordinate Rule:** Model facing **Blender `-Y`** so glTF `export_yup=True` exports with **`forward_axis_three: "+Z"`** directly facing a default Three.js camera at `(0, 0, +Z)`.
- **Origin / Pivot:** Centered geometric origin `(0, 0, 0)` placed vertically between the eyes and the mouth cavity center (with jaws hinged at the rear so scaling/lunging toward the camera centers naturally around `(0, 0, 0)`).
- **Target Dimensions (Three.js Y-up, with jaws open or closed envelope):**
  - Width (`X`): `~1.35 m` (`±0.675 m`)
  - Depth (`Z`): `~1.15 m` (receding back from front tooth tips to rear hinge/throat cap)
  - Height (`Y`): `~1.25 m` (from lower jaw base when open to top of slanted eye shutters)
- **Triangle & Payload Budget:**
  - Soft target: `<= 1,200` triangles | Hard ceiling: `3,000` triangles
  - `.glb` size: `< 150 KB`
  - Shading: Crisp flat low-poly shading (`use_smooth = False`) matching `secrets_guardian.png`; `mat.use_backface_culling = True` on closed solids.

---

## 4. Strict Named Nodes Contract (for Three.js Procedural Driving)
Every node listed below MUST exist as a distinct named object in the exported `.glb` (verified in `export_manifest.json` `named_nodes`) with clean local pivots so Three.js can animate blinks, jaw hinging, and eye glow without mesh clipping or Z-fighting:

1. **`EyeLeft` & `EyeRight`**:
   - Flat rectangular/square glowing eye planes/thin quads positioned in the upper third of the head (centered around `X ≈ ±0.34 m`, `Y ≈ +0.34 m`, `Z ≈ +0.26 m` in Three.js space — i.e., Blender `Y ≈ -0.26 m`, `Z ≈ +0.34 m`), sized `~0.28 m W × 0.24 m H` each so at `z = 2.55 m` (`fov = 42°`) the pair spans `~28–32%` of desktop `1280x720` viewport width matching `hero_mockup.png`!
   - Clean upright planar `[0..1]` UVs mapped to a crisp, packed **`32x32` pixel-art PNG texture** (`tex_guardian_eye.png`, exported in `.glb` AND copied into `iter_<N>/tex_guardian_eye.png`):
     - Stepped concentric retro pixel-art gradient (NO blurry smooth gradients): outer 1–2 px border dark crimson-red `#B81835` / `#FF2A4B`, inner ring fiery orange `#FF5E2B`, bright warning-amber core `#FFAA2B` / `#FFC244`, and a crisp centered tiny pitch-black square pupil (`4x4` or `5x5` px) in `#05020A`.
     - Material (`Mat_Guardian_Eye`): Principled BSDF with **Base Color** AND **Emission Color** linked to the pixel-art eye texture (`Emission Strength = 1.6`, `Roughness = 1.0`, `Metallic = 0.0`, interpolation `'Closest'` in Blender so glTF exports nearest-neighbor sampling!).
2. **`EyelidUpperLeft` & `EyelidUpperRight`**:
   - Flat-shaded matte pitch-black (`#05020A` / `#08050E`, `Roughness = 0.96`, `Metallic = 0.0`, `Specular IOR Level = 0.0`) thick occluder shutters positioned slightly **in front of** (`+0.025 m` toward Three.js `+Z` / Blender `-Y`) `EyeLeft` and `EyeRight` with zero Z-fighting.
   - Pre-angled inward (`~18°` descending toward the nose bridge: left lid sloped down-right, right lid sloped down-left) covering the upper inner diagonal corner of each square eye so the visible opening creates the EXACT menacing inward-slanted glowing square eyes seen in `hero_mockup.png`, `swallow_climax_mockup.png`, and `secrets_guardian.png` via pure occlusion!
   - Local origin positioned cleanly at the upper shutter hinge/mount edge so Three.js can slide/rotate `EyelidUpperLeft` / `EyelidUpperRight` downward cleanly to completely cover the upper half of each eye during blinks (`0.07s` snap shut).
   - IMPORTANT: Keep the outer silhouette clean and dark (matching `secrets_guardian.png` blocky dark lids) with matte zero-specular pitch-black material so in the dark void they merge 100% invisibly into `#05020A` with zero bright rim!
3. **`EyelidLowerLeft` & `EyelidLowerRight`**:
   - Matching matte pitch-black (`#05020A` / `#08050E`, `Roughness = 0.96`, `Specular IOR Level = 0.0`) lower blink shutters resting cleanly just below the bottom edge of `EyeLeft` / `EyeRight` (same `+0.025 m` front clearance) so in resting open state they do NOT clip the bottom of the eyes, and when animated upward in Three.js they meet `EyelidUpperLeft/Right` at the horizontal midline to completely occlude 100% of each eye during blinks!
4. **`UpperJaw`**:
   - Rear-pivoted angular horseshoe upper jaw arch (`pivot at rear hinge: Three.js (0, -0.02, -0.35)` / Blender `(0, +0.35, -0.02)`!) so rotating `UpperJaw.rotation.x` from `0°` (closed) to **`-24°`** (open upward, tilted back) swings the front upper lip and upper teeth cleanly upward beneath the eyes without intersecting `EyeLeft`/`EyeRight`!
   - Outer shell material (`Mat_Guardian_Shell`): matte pitch-black (`#08050E`, `Roughness = 0.96`, `Metallic = 0.0`, `Specular IOR Level = 0.0`) with crisp faceted angular horseshoe bevels matching `secrets_guardian.png` — completely dark so in the Three.js void it merges seamlessly into `#05020A`.
   - Carries **10 tapered low-poly 4-sided diamond/pyramid wedge teeth** arranged symmetrically along the front-to-side horseshoe rim (central 4–6 fangs larger and taller `~0.16–0.21 m`, tapering smaller toward outer corners `~0.10–0.13 m`).
   - **Shadowed Tooth Gradient (CRITICAL for `swallow_climax_mockup.png` match!):**
     - Teeth MUST NOT be flat bright white! Use clean UV-mapped tooth texture (`tex_guardian_tooth.png`, `64x64`, copied into `iter_<N>/`) OR vertex colors baked into a clean sRGB baseColor texture so:
       - Central front tooth tips reach muted ash-lavender `#B8ACBE` (max brightness), smoothly/stepped darkening toward the gumline root `#4E3A4D` -> `#28182E` -> `#05020A`.
       - Outer side corner teeth are progressively dimmer (`#7A6A80` tips -> `#28182E` roots -> `#05020A`) so in the dark void the teeth fade naturally into darkness at the mouth edges, matching `swallow_climax_mockup.png`!
       - Material (`Mat_Guardian_Teeth`): `Roughness = 0.85`, `Metallic = 0.0`, subtle self-visibility (`baseColor` driven by `tex_guardian_tooth.png`, plus very subtle dark emissive or lit by the internal crimson mouth point light in Three.js — keep Cycles baseColor accurate to `#B8ACBE` -> `#28182E` so it responds naturally to the internal throat light without blowing out!).
5. **`LowerJaw`**:
   - Rear-pivoted angular horseshoe lower jaw arch sharing the same rear hinge pivot (`Three.js (0, -0.02, -0.35)` / Blender `(0, +0.35, -0.02)`) so rotating `LowerJaw.rotation.x` from `0°` (closed) to **`+36°`** (wide open downward) opens a huge gaping maw matching `secrets_guardian.png` and `swallow_climax_mockup.png`!
   - Carries **10 matching tapered low-poly wedge teeth** staggered slightly in X relative to the upper teeth so when closed (`0°`) the teeth interleave cleanly with zero ugly self-intersection!
   - Outer shell uses `Mat_Guardian_Shell` (`#08050E`, matte); inner jaw floor/gum recess uses dark blood-crimson `Mat_Guardian_ThroatDark` (`#2B040E` -> `#140208`) so the internal mouth light catches the lower jaw interior just like `secrets_guardian.png` and `swallow_climax_mockup.png`.
6. **`ThroatAbyss`**:
   - Receding stepped octagonal/hexagonal faceted throat tunnel (`3–4` concentric stepped dark-crimson rings telescoping backward into a pitch-black `#05020A` deep back cap) positioned inside the rear jaw box behind the teeth, matching the stepped dark-crimson abyss visible in `secrets_guardian.png` and `swallow_climax_mockup.png`.
   - Uses tiered dark crimson-to-black matte materials (`Mat_Guardian_ThroatOuter` `#3D0614`, `Mat_Guardian_ThroatMid` `#1F030A`, `Mat_Guardian_ThroatAbyss` `#05020A`, `Roughness = 0.92`, `Metallic = 0.0`).
   - Sized and positioned so when `UpperJaw` and `LowerJaw` are closed (`0°`) or hidden during Phase 2 (`EYES_WARNING`), `ThroatAbyss` stays completely contained behind the closed jaws (and can also be hidden by Three.js until `MOUTH_SWALLOW`).

---

## 5. Required Review Renders & Diagnostics (`iter_<N>/`)
1. Export `public/assets/models/secrets_guardian.glb` and write `iter_<N>/export_manifest.json` via `inspect_glb.write_export_manifest(...)` with `forward_axis_three: "+Z"`, verifying ALL 9 required named nodes (`EyeLeft`, `EyeRight`, `EyelidUpperLeft`, `EyelidUpperRight`, `EyelidLowerLeft`, `EyelidLowerRight`, `UpperJaw`, `LowerJaw`, `ThroatAbyss`) and recording their exact hinge pivot coordinates in `extra`.
2. Copy packed textures (`tex_guardian_eye.png`, `tex_guardian_tooth.png`) into `iter_<N>/` for direct visual inspection.
3. Render standardized Cycles CPU turntable via `review_studio.render_asset_turntable(...)` in the **open-jaw hero pose** (`UpperJaw` rotated `-24°` / Blender `+24°` around X? Wait: verify exact Blender X-axis sign so front opens UPWARD for `UpperJaw` and DOWNWARD for `LowerJaw`! Note: in Blender right-handed coords with front at `-Y`, rotating `+X` clockwise/CCW: around `+X`, thumb points `+X`, fingers curl from `+Y` toward `+Z` and `-Y` toward `-Z`, so `+angle` around `+X` moves `-Y` DOWN (`-Z`), and `-angle` around `+X` moves `-Y` UP (`+Z`)! Under glTF `export_yup=True`, Blender `(x, y, z) -> Three.js (x, z, -y)`: rotating around `+X` by `-angle` moves Three.js `+Z` UP (`+Y`) and `+angle` moves Three.js `+Z` DOWN (`-Y`)! So `UpperJaw` open = `-24°` X in BOTH Three.js AND Blender? Wait — let's double-check mathematically:
   - In Blender: point `(0, -1, 0)` (front `-Y`) rotated by `+theta` around `+X`: `y' = y cos(t) - z sin(t) = -cos(t)`, `z' = y sin(t) + z cos(t) = -sin(t)` -> moves DOWN! Rotated by `-theta` around `+X`: `z' = +sin(t)` -> moves UP!
   - In Three.js: point `(0, 0, +1)` (front `+Z`) rotated by `+theta` around `+X`: `y' = y cos(t) - z sin(t) = -sin(t)` -> moves DOWN! Rotated by `-theta` around `+X`: `y' = +sin(t)` -> moves UP!
   - They match identically! `UpperJaw` open = `-24°` (`-0.4189 rad`) around `+X`, `LowerJaw` open = `+36°` (`+0.6283 rad`) around `+X`!
   - **Export rest pose in `.glb`:** Export jaws at **closed `0°` rest pose** (or document exact rest pose clearly in `export_manifest.json` `extra.jaw_rest_pose_deg`) — exporting jaws at **`0°` closed rest pose** is cleanest for Three.js (`UpperJaw.rotation.x = 0 -> -24°`, `LowerJaw.rotation.x = 0 -> +36°`), while posing them OPEN (`-24° / +36°`) for the studio turntable renders AND rendering both closed-jaw, blink-closed, and dark-void hero-lit views!
   - Use dark neutral studio backdrop (`backdrop_hex="#23202E"`) so the matte `#08050E` low-poly form reads clearly like `secrets_guardian.png`!
4. ALSO render two custom Cycles CPU dark-void verification frames into `iter_<N>/`:
   - `void_eyes_only.png`: Pitch-black `#05020A` background, jaws closed/hidden, zero studio lights, unlit emissive eyes + matte black slanted upper eyelids — directly verifiable against `hero_mockup.png`!
   - `void_mouth_open.png`: Pitch-black `#05020A` background, jaws open (`-24° / +36°`), zero studio lights except a single internal crimson mouth point light (`#991028`, tight radius) inside the throat cavity — directly verifiable against `swallow_climax_mockup.png`!
   - `void_eyes_blink.png`: Pitch-black `#05020A` background with upper & lower eyelids shut together, proving 100% eye occlusion during blink with zero emissive leak!

## 6. Acceptance Criteria
- Matches `secrets_guardian.png` silhouette, flat-shaded low-poly jaw arches, inward-slanted dark upper eyelids, glowing pixelated square eyes, staggered tapered wedge teeth, and stepped octagonal crimson-to-black receding throat tunnel.
- Matches `hero_mockup.png` in `void_eyes_only.png` (pure glaring inward-slanted pixelated amber-orange-red square eyes with tiny black square pupils in pitch-black `#05020A` void, zero lit brows or outer shell rim).
- Matches `swallow_climax_mockup.png` in `void_mouth_open.png` (same glaring square eyes above huge jagged shadowed ash-lavender teeth fading to dark violet/black at roots and outer corners around a dim blood-crimson throat abyss).
- `void_eyes_blink.png` confirms zero eye glow leaks through closed eyelids.
- Zero self-intersection at closed (`0°`) and open (`-24° / +36°`) jaw angles; all 9 required named nodes present; `< 3,000` tris; `< 150 KB` `.glb`; zero `inspect_glb.py` warnings.
