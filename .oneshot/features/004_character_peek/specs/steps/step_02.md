# Canonical Step Spec: `step_02` — Pure Visual Fidelity Gate: Character Peek Composition, Look-Dev & Wave Motion Polish

## 1. Step Metadata
- **Feature ID:** `004_character_peek`
- **Step ID:** `step_02`
- **Title:** Pure Visual Fidelity Gate: Character Peek Composition, Look-Dev & Wave Motion Polish
- **VISUAL_FIDELITY_GATE:** `true`
- **MAJOR_VISUAL_STEP:** `true`
- **FINAL_STEP:** `false`
- **Iteration Caps:** `max_w1 = 6`, `max_w2 = 6` (Brutal Art Director Mode on BOTH Wave 1 and Wave 2; up to 4 `[ASSET_REVISION: johan_avatar]` escalations allowed!)
- **Relevant Concepts:**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/004_character_peek/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/004_character_peek/johan_avatar.png`
- **Baseline Reference:**
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/baseline/view_terminal.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/baseline/view_mobile.png`

---

## 2. Verbatim Effective `STYLE_BRIEF`
- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room. `johan_avatar.glb` uses a charming, chunky ultra-low-poly cartoony style (~1:4 head-to-body indie-3D/vinyl-toy proportions, bold flat-shaded geometric facets, simplified mitten hands, chunky limbs, and crisp readable facial features that stay unmistakably clear through the `480x270` CRT pixelation pass).
- **Primary Visual Match Targets:**
  1. Live desktop `feat_terminal_peek_wave.png` MUST achieve **`5/5 MATCH`** against `concepts/features/004_character_peek/hero_mockup.png` when rendered through `PixelCrtPass` (`480x270`):
     - Head position, scale, and playful outward lean behind the left edge of the CRT monitor (top of tousled golden-brown hair rises cleanly above the CRT top bezel; lower right side tucks naturally behind the left bezel and lavender pedestal with zero clipping).
     - Translucent honey-amber rounded-panto keyhole-bridge glasses, steel-blue oval eyes, wide grin (white teeth + coral mouth interior), and geometric ginger-brown beard remain crisp, warm, and unmistakably legible even after CRT pixelation + scanlines!
     - Cream Nordic knit sweater fair-isle band reads crisply in the open left space; outer mitten hand waves cheerfully with thumb oriented inward toward the CRT.
     - Zero regressions vs. `baseline/view_terminal.png` (CRT housing, terminal text legibility, retro speaker, sun, sky, checkered floor, and keyboard stay 100% identical!).
  2. Live detail & orbit views (`feat_avatar_closeup.png`, `feat_orbit_rear_peek.png`):
     - Sneakers sit flush on `Y = 0.0` behind `PedestalBase` with clean clearance and zero interpenetration into the pedestal or CRT rear shell.
     - Clean 360° back hair, eyeglass temples hooking over ears, Nordic sweater band wrapping seamlessly around the back, and watertight shoulder/elbow/waist pivots during full wave extension.
  3. Live portrait mobile `feat_mobile_peek_top.png` (`390x844`):
     - Johan rises cleanly straight up behind the top edge of the CRT bezel into the open pink sunset sky; full head, glasses, shoulders, and raised waving arm are 100% visible inside the frame with zero clipping off the top/left/right viewport edges and zero overlap over the CRT screen!
  4. Motion quality (`character_peek_wave.mp4`):
     - Snappy playful `0.42s` `easeOutBack` peek-in, buoyant joyful `2.40s` mitten-hand wave with subtle shoulder follow-through, gentle torso bounce, and subtle head sway, followed by a crisp `0.38s` `easeInCubic` duck-back leaving the default terminal 100% uncluttered.

---

## 3. Scope & Rules for Pure Visual Fidelity Gate
- **ZERO new interactive features, commands, or tests.**
- **Blender asset revisions (`[ASSET_REVISION: johan_avatar]`) ARE explicitly encouraged** if `visual-reviewer` identifies any silhouette, facial legibility through `480x270` CRT pixelation, glasses thickness/contrast, hair tuft boldness, sweater stripe readability, material brightness/saturation, or joint seam issues!
- Tune Three.js placement, lean/wave joint angles, mobile top-peek Y elevation, per-material runtime tuning (if needed for ACES tone-mapping / sunset key light harmony without altering global scene lighting!), and shadow bias/casting cleanly inside `CharacterPeekController.ts` and `VaporwaveScene.ts`.
- Keep global scene lighting, sky, terrain, camera presets, and all existing assets **100% untouched**.

---

## 4. Verification & Acceptance Criteria
1. `three_verify.sh --build` and `--smoke-suite --include-main tests/test_*.mjs` pass `100%` (`0` regressions).
2. `tests/capture_feat_004_character_peek.mjs` renders fresh `feat_terminal_idle.png`, `feat_terminal_peek_wave.png`, `feat_avatar_closeup.png`, `feat_orbit_rear_peek.png`, `feat_mobile_peek_top.png`, `character_peek_wave.mp4`, `comparison_vs_concept.png`, and `comparison_before_after.png`.
3. Both Wave 1 and Wave 2 persistent `visual-reviewer`s (Brutal Art Director Mode) score **`5/5 MATCH`** with zero `CRITICAL`/`IMPORTANT`/`NORMAL` visual defects and zero regressions vs. `baseline/`.
4. Both Wave 1 and Wave 2 persistent `code-reviewer`s pass with zero non-nit findings.
