# Canonical Asset Spec: `floating_monolith` (Distant Horizon Landmark)

## 1. Identity & Paths
- **Asset ID:** `floating_monolith`
- **Type:** `blender_3d` (Static non-hero distant background prop — `max_w1 = 4`, `max_w2 = 3`, Wave 2 conditionally skippable if Wave 1 passes in `<= 2` iters with 0 CRITICAL, 0 IMPORTANT, 0 manifest warnings)
- **Blend Source:** `/home/lindell/DevZone/lindell_me_3d/assets_src/floating_monolith/floating_monolith.blend`
- **Build Script:** `/home/lindell/DevZone/lindell_me_3d/assets_src/floating_monolith/build.py`
- **Export Target:** `/home/lindell/DevZone/lindell_me_3d/public/assets/models/floating_monolith.glb`
- **Review Directory:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/assets/floating_monolith`
- **Concept References:**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/environment_style.png` (floating elongated diamond/octahedron on far left)
  - `/home/lindell/DevZone/lindell_me_3d/concepts/cv_floating_view.png` (floating lavender-violet octahedron framing left of floating CV)

## 2. Geometry, Coordinates & Material Spec
- **Units & Origin:** `1` Blender unit = `1.0` meter. Origin `(0, 0, 0)` at **geometric center** of the octahedron (for clean vertical hover bob and Y-axis rotation in Three.js).
- **Orientation:** Symmetrical 4-sided bipyramid/elongated octahedron aligned along vertical axis (`Z` in Blender -> `Y` in Three.js), flat diamond corner pointing toward Blender `-Y` -> Three.js `+Z`.
- **Dimensions (m):** `0.75m W × 0.75m D × 2.10m H` (sleek elongated diamond/crystal proportions matching `concepts/environment_style.png` and `concepts/cv_floating_view.png`: upper pyramid slightly taller ~54% and lower pyramid ~46%, or crisp classic elongated 1:2.8 aspect octahedron).
- **Triangle Budget:** Soft target `<= 120` tris; hard ceiling `400` tris. `.glb` payload `<= 60 KB`.
- **Silhouette & Surface:**
  - Ultra-clean faceted elongated diamond/octahedron with crisp sharp faceted edges (flat shading or micro-beveled `0.008m` ridge chamfers that catch sunset rim highlights cleanly without looking rounded).
  - Subtle two-tone or clean matte lavender-indigo stone/crystal material (`#7A62B8` upper/lit facets, `#543E91` lower/shaded facets or unified `#6D54A8` matte-satin `roughness: 0.45`, `metallic: 0.08`, flat-shaded normals so each triangular facet pops distinctly in directional sunset lighting just like `concepts/environment_style.png` and `concepts/cv_floating_view.png`).

## 3. Acceptance Criteria
- Crisp faceted elongated octahedron matching the exact silhouette & lavender-violet tone in `concepts/environment_style.png` and `concepts/cv_floating_view.png`.
- Geometric center at `(0, 0, 0)`, clean flat-shaded facet contrast from all angles, zero smooth-shading blob artifacts.
- Within triangle (`<= 400` hard) and payload (`<= 60 KB`) budgets.

## 4. Verbatim Style Brief (from DESIGN.md Section 2)
- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room.
- **Color Palette:** Sky `#FF4FA0` -> `#FF7EB6` -> `#F8A9C2`; Sun `#FFE46B` -> `#FF9B54`; Terrain `#230A3B`/`#B832D6` -> `#7AE582`/`#3B8675`/`#2A194D`; Distant Landmarks: Dark sunset-violet palm silhouette `#4C2468`, faceted matte lavender-indigo floating octahedron monolith `#6D54A8` / `#4A347E`.
