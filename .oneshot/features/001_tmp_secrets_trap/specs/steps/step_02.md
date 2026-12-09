# Canonical Step Spec: `step_02` — Pure Visual Fidelity Gate (`VISUAL_FIDELITY_GATE: true`)

- **Feature ID:** `001_tmp_secrets_trap`
- **Step ID:** `step_02`
- **Step Flags:** **`VISUAL_FIDELITY_GATE: true`**, `MAJOR_VISUAL_STEP: true` (**Brutal Art Director Mode on BOTH Wave 1 and Wave 2**, `max_w1 = 6`, `max_w2 = 6`, up to **`4`** `[ASSET_REVISION: secrets_guardian]` escalations allowed!)
- **Relevant Concepts (MUST Inspect & Match 5/5):**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/001_tmp_secrets_trap/hero_mockup.png` (vs. `feat_eyes_warning.png` at `t = 4.0s`)
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/001_tmp_secrets_trap/swallow_climax_mockup.png` (vs. `feat_swallow_climax.png` at `t = 7.45s`)
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/001_tmp_secrets_trap/secrets_guardian.png`
- **Baseline Reference (Zero Regression Check):**
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/001_tmp_secrets_trap/baseline/view_terminal.png` (vs. `view_terminal.png` in `comparison_before_after.png`)

---

## 1. Verbatim `STYLE_BRIEF`
- **Art Style:** Minimal low-resolution vaporwave 3D diorama with authentic full-screen pixelation and horizontal CRT scanlines applied across the entire 3D world and CRT terminal screen alike (matching a chunky retro ~270p pixel grid). Clean geometric low-poly silhouettes, flat/lightly beveled forms, zero photorealistic noise or clutter, and generous open horizon breathing room. During the `/tmp/secrets.txt` trap, the creature (`secrets_guardian.glb`) is ultra-simple and **part of the dark** — zero sculpted brows, zero lit outer face/lip outlines, rendered on the exact same uniform chunky nearest-neighbor low-res pixel grid + horizontal CRT scanlines as the rest of the world.
- **New Feature Accent Palette (Amber-Red Retro Danger Void):**
  - **Void Darkness:** Pitch-dark midnight void `#05020A`.
  - **Creature Outer Shell & Masking Eyelids:** Unlit/matte pitch-black `#05020A` (and `#08050E` studio base) so outer jaws and inward-slanted eyelids merge seamlessly into the void with zero bright rim or lit eyebrows.
  - **Glowing Square Eyes:** Piercing warning-amber bright core `#FFAA2B` transitioning cleanly in stepped pixel-friendly bands to fiery orange `#FF5E2B` and blood-red outer rim `#FF2A4B`, with cold tiny pitch-black square pupils `#05020A`.
  - **Shadowed Teeth (In the Dark):** Muted ash-lavender/bone tips (`#B8ACBE` max brightness on central front tips only) falling off sharply into dark shadowed violet-plum (`#4E3A4D` -> `#28182E` -> `#05020A`) toward roots and outer mouth corners — NEVER blinding white, emerging eerily out of the blackness.
  - **Throat Abyss:** Deep ominous dark blood-crimson inner throat gradient (`#3D0614` -> `#1F030A`) vanishing into pitch-black `#05020A` at the center depth.
  - **Warning Text (`"Are you trying to steal?!"`):** Stark glowing crimson `#FF2A4B` with subtle hot-red phosphor halo (`rgba(255, 42, 75, 0.55)`).

---

## 2. Gate Objective (ZERO New Interactive Features!)
This step exists **exclusively** to dial the live WebGL2 visuals of the `/tmp/secrets.txt` dark guardian trap to an uncompromising **`5/5 MATCH`** against both `hero_mockup.png` and `swallow_climax_mockup.png`, while proving zero visual regression on the resting vaporwave workstation vs. `baseline/view_terminal.png`.

**Blender changes are expected and welcomed** via `[ASSET_REVISION: secrets_guardian]` whenever any silhouette, eye texture banding, pupil size, eyelid slant, tooth silhouette/gradient, or throat abyss depth falls short of `5/5 MATCH`!

### Specific Visual Calibration Checklist
1. **Eyes + Warning Text Framing (`feat_eyes_warning.png` vs. `hero_mockup.png`):**
   - Pitch-black `#05020A` void filling the viewport with generous oppressive dark negative space; zero unintended ambient spill, zero visible jaw outline, zero bright rim on the matte black eyelids.
   - Pair of inward-slanted glowing square eyes spanning `~28–32%` of viewport width centered at `~44%` height from top, with crisp blocky stepped pixel bands (`#FFAA2B` core -> `#FF5E2B` orange -> `#FF2A4B` outer crimson rim) and tiny crisp `#05020A` square pupils, plus subtle warm red-orange halo/bloom around the eyes if needed to match `hero_mockup.png`!
   - `"Are you trying to steal?!"` rendered in crisp pixel-monospace (`#FF2A4B` with soft crimson phosphor halo and subtle horizontal scanlines) centered at `~80%` height from top (`bottom: ~14.5%` desktop), matching `hero_mockup.png` proportions and vertical spacing cleanly.
   - Uniform chunky low-res pixel grid + `~11%` horizontal CRT scanlines clearly visible across eyes and dark space.
2. **Swallow Climax Framing (`feat_swallow_climax.png` vs. `swallow_climax_mockup.png`):**
   - Same glaring inward-slanted pixelated square eyes looming in the upper third.
   - Giant gaping upper and lower rows of jagged tapered shadowed ash-lavender teeth (`#B8ACBE` central tips -> `#4E3A4D` / `#28182E` roots & dimmer outer corner teeth) emerging straight out of the pitch-black void with ZERO bright outer lip/jaw rim!
   - Deep dark blood-crimson inner throat abyss (`#3D0614` -> `#1F030A` -> `#05020A`) glowing faintly inside the gaping mouth behind the teeth.
   - Identical chunky low-res pixelation + horizontal CRT scanlines across both eyes and teeth/mouth.
3. **Motion, Blink & Vanish Continuity (`feat_eyes_blink.png`, `feat_text_gone.png`, `secrets_trap_sequence.mp4`):**
   - `feat_eyes_blink.png` (`t = 4.69s`) proves eyelids shut cleanly with zero glowing sliver leak.
   - `feat_text_gone.png` (`t = 6.55s`) proves `"Are you trying to steal?!"` is completely gone while glaring eyes remain.
   - `secrets_trap_sequence.mp4` plays smoothly from slow darkening -> blinking eyes + text -> text vanish -> giant mouth reveal & dramatic lunge (eyes + jaws rushing together toward the lens!) -> snap-shut blackout -> auto-reboot far-horizon swoop back to workstation.
4. **Mobile (`390x844`) & Resting Baseline Parity:**
   - `feat_mobile_eyes_warning.png` and `feat_mobile_swallow_climax.png` frame both eyes, warning text, and gaping mouth cleanly inside `390x844` with zero horizontal clipping.
   - `comparison_before_after.png` (`baseline/view_terminal.png` vs. post-feature `view_terminal.png`) proves 100% pixel-faithful preservation of the base vaporwave workstation!

---

## 3. Dual Concept Comparison Requirement
In `capture_feat_001_tmp_secrets_trap.mjs` / step verification, generate:
- `comparison_vs_concept.png` (side-by-side of `hero_mockup.png` vs. `feat_eyes_warning.png`)
- `comparison_vs_swallow_concept.png` (side-by-side of `swallow_climax_mockup.png` vs. `feat_swallow_climax.png`) — `visual-reviewer` MUST inspect BOTH comparisons via `read_file`!
- `comparison_before_after.png` (`baseline/view_terminal.png` vs. `view_terminal.png`).

---

## 4. Out-of-Scope / Deferred
- Do NOT add procedural ominous Web Audio yet (`step_03`).
- Do NOT modify any existing `.glb` models (`retro_workstation.glb`, `vaporwave_palm.glb`, `floating_monolith.glb`).
- Do NOT weaken or delete any historical tests.
