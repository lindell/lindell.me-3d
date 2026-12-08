# Canonical Step Spec: `step_02` — Pure Visual Fidelity Gate (`VISUAL_FIDELITY_GATE: true`)

## 1. Metadata & Flags
- **Step ID:** `step_02`
- **VISUAL_FIDELITY_GATE:** `true`
- **MAJOR_VISUAL_STEP:** `false`
- **FINAL_STEP:** `false`
- **Tier & Caps:** Pure Visual Fidelity Gate (`max_w1 = 6`, `max_w2 = 6`, **BOTH Wave 1 and Wave 2 visual reviewers run in Brutal Art Director Mode — `5/5 MATCH` required across all Art Direction pillars**)
- **Asset Revisions Allowed:** Up to 4 `[ASSET_REVISION: <asset_id>]` Blender escalations whenever fixing source mesh, UVs, proportions, or materials in Blender beats a Three.js workaround.
- **Review Directory:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/steps/step_02`
- **Relevant Concepts (ALL 4):**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/hero_subject.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/environment_style.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/cv_floating_view.png`

## 2. Deliverables & Acceptance Criteria
- **ZERO new interactive features or gameplay/UI mechanics!**
- Ruthlessly tune visual fidelity across `terminal`, `orbit` (wide 3/4 establishing matching `environment_style.png`), and `cv_view` (90° left backdrop matching `cv_floating_view.png` background) until every single Art Direction pillar scores `5/5 MATCH` against the approved concept art:
  1. **Framing & Silhouette Parity (`hero_mockup.png`):** CRT monitor + bezel height (~78–82% viewport), keyboard + coiled cable framing at bottom, lavender pedestal top visible on sides, sun scale/elevation peeking right of CRT, palm silhouette crisp on left checkered ridge, top-right HUD pills spacing/typography/contrast.
  2. **Low-Res Pixelation, CRT Scanlines & Terminal Legibility:** Authentic chunky retro low-res pixel grid (`480x270` default) with crisp horizontal scanlines across both 3D world and CRT screen, ZERO blurry bilinear mush, and razor-legible vaporwave terminal text (`#FF7EB6` header, `#6CFFCC` prompt & block cursor, `#F0E6FF` output) inside the deeply recessed dark-violet bezel (`#0D0618`) with subtle corner vignette.
  3. **Color Palette, Terrain Checkers & Sky/Sun Look-Dev:** Exact horizontal pink-magenta sunset banding (`#FF4FA0` -> `#FF7EB6` -> `#F8A9C2`), glowing yellow-peach sun (`#FFE46B` -> `#FF9B54`), rolling low-poly checkered terrain transitioning cleanly from near deep-violet/vivid-magenta tiles to distant acid-lime/teal/indigo hills with warm horizon transition band (no harsh seam, no moiré mess).
  4. **3D Asset Materials, Lighting & Shadows (`hero_subject.png`, `environment_style.png`):** Matte-satin warm-grey CRT bevels catching warm sunset key & cool violet rim highlights, matte lavender stepped pedestal grounded with clean contact shadows (zero floating/clipping), floppy slot & glowing mint power LED crisp, palm silhouette grounded cleanly on hill crest, floating octahedron monolith cleanly faceted and framed on the left of `environment_style.png` & `cv_view`.
  5. **Escalation Discipline:** If any Blender asset geometry, UV stretch on `ScreenSurface`, bezel depth, keyboard placement, or palm/monolith silhouette falls short of `hero_subject.png`/`hero_mockup.png`, immediately escalate `[ASSET_REVISION: <asset_id>]` rather than patching with ugly Three.js hacks.

## 3. Out of Scope / Deferred to Later Steps
- Do NOT add interactive terminal input, shell commands, swoop-in intro animation, floating CV `CSS3DRenderer` iframe, `OrbitControls` drag, `[HELP]` drawer, or Web Audio in this step.

## 4. Verbatim Style Brief (from DESIGN.md Section 2)
- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room.
- **Color Palette:** Sky zenith `#FF4FA0` -> mid `#FF7EB6` -> horizon `#F8A9C2`; Sun `#FFE46B` -> `#FF9B54`; Foreground checkers `#230A3B` / `#B832D6` / `#7C1FA8`; Distant checkers `#7AE582` / `#3B8675` / `#2A194D`; Workstation CRT `#B8B4AC` / `#9E9A92`, Keyboard `#D6D0C4` / `#8E8A82`, Pedestal `#8B6CE0` / `#6E4FC2`, Bezel recess `#5E5B56`; Terminal screen `#0D0618` with mint prompt `#6CFFCC`, pink banner `#FF7EB6`, off-white text `#F0E6FF`; Palm `#4C2468`; Monolith `#6D54A8` / `#4A347E`; HUD pills 1px `#230A3B` border on translucent pink/violet fill.
- **Lighting & Post:** Warm sunset directional key `#FFD6B8` (shadows), magenta-lavender hemisphere `#FF9AC4`/`#3B1B66`, violet rim `#9B7BFF`, procedural PMREM IBL, pink-violet horizon fog, `ACESFilmicToneMapping` (exposure `1.05`), low-res `480x270` `NearestFilter` render target + horizontal CRT scanlines + subtle Bayer dithering.
- **Camera & Framing:** Desktop `1280x720`, FOV `42°`, resting `terminal` view puts CRT monitor + bezel at ~78–82% viewport height centered, keyboard edge & coiled cord peeking at bottom, sun peeking right, palm silhouette on left hill, HUD pills cleanly in top-right sky corner.
