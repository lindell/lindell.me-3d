# Canonical Step Spec: `step_06` — Final Polish, End-to-End Regression & Showcase Verification (Final Step)

## 1. Metadata & Flags
- **Step ID:** `step_06`
- **VISUAL_FIDELITY_GATE:** `false`
- **MAJOR_VISUAL_STEP:** `false`
- **FINAL_STEP:** `true` (**Wave 2 visual reviewer runs in Brutal Art Director Mode against ALL 4 approved concepts**)
- **Tier & Caps:** Standard Step (`max_w1 = 4`, `max_w2 = 3`)
- **Review Directory:** `/home/lindell/DevZone/lindell_me_3d/.oneshot/reviews/steps/step_06`
- **Relevant Concepts (ALL 4):**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/hero_subject.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/environment_style.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/cv_floating_view.png`

## 2. Deliverables & Acceptance Criteria
1. **End-to-End Polish & Zero-Regression Audit:**
   - Verify every single user journey cleanly end-to-end with zero console errors, zero page errors, zero TypeScript warnings, and zero WebGL resource leaks on `reset()` or window resize:
     - Boot -> `INTRO` far-horizon swoop-in (`1.35s`) -> `TERMINAL` (~80% CRT height matching `hero_mockup.png`)
     - Typing real commands (`ls -la`, `cat about.txt`, `cd projects && ls`, `grep`, pipes `|`, redirects `>`, `mkdir`/`touch`/`rm`, `neofetch`, `man`, `Tab` autocomplete, `Up` history)
     - Action-on-view `cat cv.html` -> 90° left pan -> live floating `https://lindell.me` CV (`cv_floating_view.png`) -> `Esc` / `CLOSE · ESC` / backdrop click return
     - `[LOOK AROUND]` / `look` -> damped 360° `OrbitControls` (`environment_style.png`) -> raycast click on CRT return
     - `[HELP]` quick-command drawer -> chip execution -> `palette midnight` / `sunset` / `vaporwave` -> `crt low` / `mid` / `high` -> `[AUDIO]` toggle -> `reboot`
   - Verify desktop (`1280x720`) AND mobile (`390x844`) responsive framing, accessibility (`aria-label`, visible keyboard focus rings, reduced-motion respect), and clean Vite production build (`dist/` contains zero `.blend` files, zero `.oneshot/` artifacts, zero broken asset URLs).
2. **Comprehensive Showcase Capture & Regression Suite:**
   - Full `tests/test_*.mjs` smoke & integration suite passing 100%.
   - Capture desktop screenshots (`terminal`, `cv_view`, `orbit`, `palette_midnight`, `help_drawer`), mobile `390x844` screenshots (`mobile_terminal`, `mobile_cv`), `comparison_vs_concept.png`, and recorded `.mp4` showcase clip demonstrating the rapid far-horizon swoop-in -> terminal typing -> 90° left floating CV pan -> look-around orbit.

## 3. Out of Scope
- Anything listed in `DESIGN.md` Section 11 (WASM Linux VM, offline fallback snapshot of `lindell.me`, backend APIs, external CDN fonts, WebXR).

## 4. Verbatim Style Brief & Audio Style Brief
- **Visual Style Brief:** Exact adherence to `DESIGN.md` Section 2 and all 4 approved concept images (`hero_mockup.png`, `hero_subject.png`, `environment_style.png`, `cv_floating_view.png`). Full-screen low-res pixelation + CRT scanlines over 3D world & terminal, razor-sharp floating live `https://lindell.me` CV in glowing vaporwave frame on 90°-left pan, crisp top-right pixel-pill HUD.
- **Audio Style Brief:** Muted-by-default procedural Web Audio vaporwave pad (`-24 dBFS`) + tactile mechanical key clicks, terminal chimes, and camera whoosh toggled via `[AUDIO]`.
