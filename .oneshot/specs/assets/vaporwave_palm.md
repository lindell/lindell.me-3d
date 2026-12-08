# Canonical Asset Spec: `vaporwave_palm` (Distant Horizon Landmark)

## 1. Identity & Paths
- **Asset ID:** `vaporwave_palm`
- **Type:** `blender_3d` (Static non-hero distant background prop — `max_w1 = 4`, `max_w2 = 3`, Wave 2 conditionally skippable if Wave 1 passes in `<= 2` iters with 0 CRITICAL, 0 IMPORTANT, 0 manifest warnings)
- **Blend Source:** `/home/lindell/DevZone/lindell_me_3d/assets_src/vaporwave_palm/vaporwave_palm.blend`
- **Build Script:** `/home/lindell/DevZone/lindell_me_3d/assets_src/vaporwave_palm/build.py`
- **Export Target:** `/home/lindell/DevZone/lindell_me_3d/public/assets/models/vaporwave_palm.glb`
- **Review Directory:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/assets/vaporwave_palm`
- **Concept References:**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/environment_style.png` (distant palm silhouette on left hill ridge)
  - `/home/lindell/DevZone/lindell_me_3d/concepts/hero_mockup.png` (palm silhouette framing left of CRT)
  - `/home/lindell/DevZone/lindell_me_3d/concepts/cv_floating_view.png` (palm silhouette framing right of floating CV)

## 2. Geometry, Coordinates & Material Spec
- **Units & Origin:** `1` Blender unit = `1.0` meter. Origin `(0, 0, 0)` at bottom-center of trunk base resting flush on Blender `Z = 0` (Three.js `Y = 0`), with slight `-0.2m` root skirt extension below `Z = 0` OR clean base cylinder at `Z = 0` so it seats seamlessly on gently sloped checkered hills without floating. (Keep bbox min Z at `0.0` so ground placement is predictable!)
- **Orientation:** Front-facing along Blender `-Y` -> Three.js `+Z`.
- **Dimensions (m):** `~2.40m W × 2.40m D × 4.60m H`.
- **Triangle Budget:** Soft target `<= 600` tris; hard ceiling `1,500` tris. `.glb` payload `<= 150 KB`.
- **Silhouette & Form:**
  - Slender, gently curved low-poly segmented palm trunk (`6–8` vertical stacked frustum segments tapering smoothly from `0.15m` radius at base to `0.07m` at crown with subtle natural curve).
  - Clean symmetrical radial crown of **7–9 arching low-poly palm fronds** radiating gracefully outward and drooping downward in an iconic, unmistakable sunset palm silhouette (matching the clean, stylized silhouette in `concepts/environment_style.png`, `concepts/hero_mockup.png`, and `concepts/cv_floating_view.png`). Fronds should have solid double-sided low-poly thickness (no single-sided planes disappearing from behind) with notched low-poly leaflet edges so they read cleanly even at low-res `480x270` pixelation!
- **Materials:**
  - Deep sunset-violet silhouette matte material (`#4C2468` trunk slightly darker `#3B1A54`, fronds `#562B78` with very subtle tip tint `#6B368F`, `roughness: 0.85`, `metallic: 0.0`) so it reads as an atmospheric dark-violet vaporwave silhouette against the bright pink sunset sky `#FF7EB6`.

## 3. Acceptance Criteria
- Unmistakable iconic palm silhouette from 360° angles even when rendered at low-res pixelation.
- Solid double-sided manifold low-poly fronds (zero backface culling holes).
- Clean dark sunset-violet palette matching the concept art.
- Origin at bottom-center `(0, 0, 0)`, within triangle (`<= 1,500` hard) and payload (`<= 150 KB`) budgets.

## 4. Verbatim Style Brief (from DESIGN.md Section 2)
- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room.
- **Color Palette:** Sky `#FF4FA0` -> `#FF7EB6` -> `#F8A9C2`; Sun `#FFE46B` -> `#FF9B54`; Terrain `#230A3B`/`#B832D6` -> `#7AE582`/`#3B8675`/`#2A194D`; Distant Landmarks: Dark sunset-violet palm silhouette `#4C2468`, faceted matte lavender-indigo floating octahedron monolith `#6D54A8` / `#4A347E`.
