# Canonical Step Spec: `step_03` — Comprehensive E2E Test Suite (`tests/test_feat_004_character_peek.mjs`) & Edge-Case Hardening

## 1. Step Metadata
- **Feature ID:** `004_character_peek`
- **Step ID:** `step_03`
- **Title:** Comprehensive E2E Test Suite & Edge-Case Hardening
- **VISUAL_FIDELITY_GATE:** `false`
- **MAJOR_VISUAL_STEP:** `false`
- **FINAL_STEP:** `true` (Wave 2 `visual-reviewer` runs Brutal Art Director Mode; up to 1 `[ASSET_REVISION]` if any unexpected regression surfaces)
- **Iteration Caps:** `max_w1 = 4`, `max_w2 = 3` (Wave 2 MANDATORY)
- **Relevant Concepts:**
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/004_character_peek/hero_mockup.png`
  - `/home/lindell/DevZone/lindell_me_3d/concepts/features/004_character_peek/johan_avatar.png`
- **Baseline Reference:**
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/baseline/view_terminal.png`
  - `/home/lindell/DevZone/lindell_me_3d/.oneshot/features/004_character_peek/baseline/view_mobile.png`

---

## 2. Verbatim Effective `STYLE_BRIEF`
- Same verbatim `STYLE_BRIEF` as `step_01` and `step_02`: ultra-low-poly flat-shaded cartoony `johan_avatar.glb` rendered through `PixelCrtPass` (`480x270`), lazy-loaded strictly on demand, peeking from behind the left edge of the CRT on desktop (`1280x720`) and over the top edge of the CRT on mobile portrait (`390x844`), zero regressions to idle `TERMINAL` view or any existing feature.

---

## 3. Exact Implementation Requirements
1. **Create `tests/test_feat_004_character_peek.mjs`** (following the exact CLI conventions of existing `tests/test_feat_003_speaker_dial.mjs` — `--dist-dir`, `--browser`, `--helper`, `startStaticServer`, `launchBrowser`, zero browser/network errors) testing ALL 7 mandatory verification groups from `FEATURE.md` Section 7:
   - **Test 1 — Zero Initial Boot Load Invariant:**
     - Hook `Network` / `performance.getEntriesByType('resource')` (or CDP network tracking) during initial page load into `TERMINAL`.
     - Assert `state.characterAvatarLoaded === false`, `state.characterPeekPhase === 'IDLE'`, `state.characterPeekVisible === false`, `!metrics.loadedAssets.includes('johan_avatar')`, and **zero** network request for `johan_avatar.glb` occurred during initial boot!
   - **Test 2 — Raw & Piped Bypass Invariant:**
     - Run `cat --raw about.txt`, `cat about.txt | grep Google`, and `whoami | grep johan`.
     - Assert each command prints the expected stdout cleanly AND `state.characterAvatarLoaded === false` and `state.characterPeekPhase === 'IDLE'` (still zero fetch of `johan_avatar.glb`!).
   - **Test 3 — Lazy-Load & Desktop Left-Side Peek (`cat about.txt`):**
     - Focus `#terminal-input`, run `cat about.txt`, wait until `state.characterAvatarLoaded === true`.
     - Assert `metrics.loadedAssets.includes('johan_avatar')`, `state.characterPeekVisible === true`, `metrics.activeAnimations.includes('character_peek_wave')`, and exactly 1 network request for `johan_avatar.glb`.
     - Verify terminal text contains `JOHAN LINDELL` and clickable `https://lindell.me`, and `document.activeElement?.id === 'terminal-input'`.
     - Step deterministically across `PEEK_IN` (`t = 0.20s`), `WAVING` (`t = 0.50s..2.60s`), `PEEK_OUT` (`t = 3.00s`), and completion (`t = 3.30s`), asserting exact phase transitions, `characterPeekScreenBounds` inside desktop viewport to the left of CRT center during `WAVING`, and clean return to `phase === 'IDLE'`, `characterPeekVisible === false`, and `!metrics.activeAnimations.includes('character_peek_wave')`.
   - **Test 4 — Instant Cached Repeat Triggers (`whoami`, `hi`, `hello`, CRT click `about.txt`, mid-wave & mid-peek-out re-trigger):**
     - Run `whoami` -> assert exact stdout `'johan'` with zero clickable items, immediate `PEEK_IN` (`0ms` network delay, total `johan_avatar.glb` network fetch count remains `1`!).
     - Step to `WAVING` (`t = 1.0s`), run `hi` -> assert stdout contains `Hi! I'm Johan.` and phase stays `'WAVING'` cleanly with extended hold (`characterPeekProgress` resets smoothly within wave hold without popping back to hidden!).
     - Step into `PEEK_OUT` (`t = 2.6s` after extension -> enters `PEEK_OUT`), trigger `hello` mid-`PEEK_OUT` -> assert stdout contains `Hi! I'm Johan.` and phase seamlessly reverses back into `'PEEK_IN'` -> `'WAVING'`.
     - Let it finish to `'IDLE'`, then run `ls` and perform a **real browser pointer click** on `about.txt` on the 3D CRT screen -> assert `about.txt` prints AND triggers `character_peek` cleanly!
     - Also test `open about.txt` and `man hi` / `man hello` / `help`.
   - **Test 5 — Mode Interruption & `ORBIT` Safety:**
     - Trigger `hi`, step to `WAVING`, then run `cv` -> assert peek immediately cancels (`characterPeekPhase === 'IDLE'`, `characterPeekVisible === false`). Return to terminal (`Esc`).
     - Trigger `hi`, step to `WAVING`, then run `projects` -> assert immediate cancel (`IDLE`, `visible: false`). Return to terminal (`Esc`).
     - Trigger `hi`, step to `WAVING`, then run `reboot` -> assert immediate cancel (`IDLE`, `visible: false`). Step intro swoop to `TERMINAL`.
     - Trigger `cat /tmp/secrets.txt` -> assert `SECRETS_TRAP` cancels/ignores peek cleanly (`characterPeekPhase === 'IDLE'`). Abort trap (`Esc`).
     - Enter `ORBIT` (`look`), trigger `hi`, verify peek runs cleanly and completes to `IDLE`, then return to `TERMINAL`.
   - **Test 6 — Mobile Portrait `390x844` Top-of-CRT Peek:**
     - Resize viewport to `390x844` (`deviceScaleFactor = 2`, mobile).
     - Trigger `hi`, step deterministically into `WAVING` (`t = 1.0s`).
     - Assert `characterPeekVisible === true` and `characterPeekScreenBounds` is non-null, strictly within `[0..390] x [0..844]` (with safe margin), and sits above the CRT top bezel (top edge `minY > 0`, `minY < 320`, horizontally centered cleanly without clipping off left/right edges!).
   - **Test 7 — Reduced Motion & GPU Reset Parity:**
     - Emulate `prefers-reduced-motion: reduce` (via CDP `Emulation.setEmulatedMedia`), trigger `hi`, verify it snaps immediately to static `'WAVING'` (`visible: true`, no overshoot), holds cleanly through `2.40s`, and hides cleanly at `t >= 2.45s` (`phase === 'IDLE'`, `visible === false`). Restore media emulation.
     - Call `window.__ONESHOT__.reset()` 3× (including once mid-wave!) and assert after every reset `characterPeekPhase === 'IDLE'`, `characterPeekVisible === false`, and `geometries`/`textures`/`programs` counts remain stable (`0` leaks!).
2. **Harden any edge case** discovered while writing/running `tests/test_feat_004_character_peek.mjs` (without breaking any historical tests or visual polish!).

---

## 4. Out-of-Scope
- Do NOT edit `DESIGN.md` or write `SUMMARY.md` here (handled by the top-level orchestrator in Phase 5).
- Do NOT modify any existing historical test files (`tests/test_boot.mjs`, `tests/test_terminal.mjs`, etc.).

---

## 5. Verification & Acceptance Criteria
1. `three_verify.sh --build` passes cleanly.
2. Full cumulative `--smoke-suite --include-main tests/test_*.mjs` passes **`17/17`** (`smoke.log` + all 15 historical tests + new `test_feat_004_character_peek.mjs`) with `flagged_logs: []`.
3. `tests/capture_feat_004_character_peek.mjs` produces all 5 PNGs + `character_peek_wave.mp4` + `comparison_vs_concept.png` + `comparison_before_after.png`, verified **`5/5 MATCH`** by Wave 2 Brutal Art Director Mode with zero regressions vs. `baseline/`.
