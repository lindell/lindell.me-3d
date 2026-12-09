import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function argVal(flag, fallback = '') {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

const distDir = argVal('--dist-dir', path.resolve('dist'));
const browserPath = argVal('--browser', '');
const helperPath = argVal('--helper', '');

if (!helperPath) {
  throw new Error('Missing --helper path to cdp_browser.mjs');
}

const { startStaticServer, launchBrowser } = await import(pathToFileURL(helperPath).href);

const server = await startStaticServer(distDir);
const browser = await launchBrowser({
  executablePath: browserPath || undefined,
  width: 1280,
  height: 720,
});

try {
  await browser.goto(server.baseUrl);
  await browser.waitForOneshotReady();

  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__testEvents = [];
    window.addEventListener('lindell:shell-event', (ev) => {
      window.__testEvents.push(ev.detail);
    });
  });

  // 1. Guardrails + /tmp/secrets.txt discovery (hidden from #help-drawer)
  const guardrails = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const views = b.getViews();
    const state = b.getState();
    const helpChips = document.querySelectorAll('#help-drawer .help-chip').length;
    const lsTmp = b.runCommand('ls /tmp');
    b.runCommand('cd /tmp');
    const lsCwd = b.runCommand('ls');
    b.runCommand('cd ~');
    return {
      views,
      audioEnabled: state.audioEnabled,
      helpChips,
      lsTmp,
      lsCwd,
      loadedAssets: b.getMetrics().loadedAssets,
    };
  });
  assert.deepEqual(guardrails.views, ['intro_start', 'terminal', 'cv_view', 'orbit']);
  assert.equal(guardrails.audioEnabled, false);
  assert.equal(guardrails.helpChips, 12);
  assert.ok(guardrails.lsTmp.includes('secrets.txt'), `Expected secrets.txt in ls /tmp, got: ${guardrails.lsTmp}`);
  assert.ok(guardrails.lsCwd.includes('secrets.txt'), `Expected secrets.txt in cd /tmp && ls, got: ${guardrails.lsCwd}`);
  assert.ok(guardrails.loadedAssets.includes('secrets_guardian'));

  // 2. Safe inspection (--raw and pipe) must NOT trigger trap
  const safeCheck = await browser.evaluate(() => {
    window.__testEvents = [];
    const b = window.__ONESHOT__;
    const rawOut = b.runCommand('cat --raw /tmp/secrets.txt');
    const grepOut = b.runCommand('cat /tmp/secrets.txt | grep -i steal');
    return {
      rawOut,
      grepOut,
      events: window.__testEvents,
      state: b.getState(),
    };
  });
  assert.ok(safeCheck.rawOut.includes('Nice try. Nothing to steal here.'));
  assert.ok(safeCheck.grepOut.includes('Nice try. Nothing to steal here.'));
  assert.equal(safeCheck.events.length, 0, 'Safe --raw / piped inspection must not emit secrets_trap');
  assert.equal(safeCheck.state.mode, 'TERMINAL');
  assert.equal(safeCheck.state.secretsTrapPhase, 'IDLE');

  // Helper to sample region luminance from WebGL canvas
  const sampleRegionStats = (x0Norm, y0Norm, x1Norm, y1Norm, cols = 16, rows = 10) =>
    browser.evaluate(
      (x0N, y0N, x1N, y1N, cCount, rCount) => {
        window.__ONESHOT__.render();
        const canvas = document.querySelector('#app canvas');
        const gl = canvas?.getContext('webgl2');
        if (!canvas || !gl) return null;
        const w = canvas.width;
        const h = canvas.height;
        const px = new Uint8Array(4);
        let sumLum = 0;
        let maxLum = 0;
        let count = 0;
        let maxVoidDiff = 0;
        let amberRedCount = 0;
        let teethOrThroatCount = 0;

        for (let r = 0; r < rCount; r++) {
          const yNorm = y0N + ((r + 0.5) / rCount) * (y1N - y0N);
          const glY = Math.max(0, Math.min(h - 1, Math.floor((1 - yNorm) * h)));
          for (let c = 0; c < cCount; c++) {
            const xNorm = x0N + ((c + 0.5) / cCount) * (x1N - x0N);
            const glX = Math.max(0, Math.min(w - 1, Math.floor(xNorm * w)));
            gl.readPixels(glX, glY, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
            const lum = (0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]) / 255;
            sumLum += lum;
            if (lum > maxLum) maxLum = lum;
            const voidDiff = Math.max(Math.abs(px[0] - 5), Math.abs(px[1] - 2), Math.abs(px[2] - 10));
            if (voidDiff > maxVoidDiff) maxVoidDiff = voidDiff;
            if (px[0] >= 160 && px[1] >= 25 && px[2] <= 110) {
              amberRedCount++;
            }
            if (voidDiff > 16 && (px[0] > 28 || px[2] > 28)) {
              teethOrThroatCount++;
            }
            count++;
          }
        }
        return {
          meanLum: sumLum / Math.max(1, count),
          maxLum,
          maxVoidDiff,
          amberRedCount,
          teethOrThroatCount,
        };
      },
      x0Norm,
      y0Norm,
      x1Norm,
      y1Norm,
      cols,
      rows
    );

  const baselineFull = await sampleRegionStats(0.05, 0.05, 0.95, 0.95, 20, 12);
  assert.ok(baselineFull && baselineFull.meanLum > 0.15, `Expected bright baseline scene, got ${JSON.stringify(baselineFull)}`);

  // 3. Real keyboard typing `cat /tmp/secrets.txt` + Enter triggers SECRETS_TRAP
  await browser.evaluate(() => {
    window.__testEvents = [];
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setDeterministic(false);
  });
  await browser.click(640, 360);
  for (const ch of 'cat /tmp/secrets.txt') {
    if (ch === '/') {
      await browser.send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: '/',
        code: 'Slash',
        windowsVirtualKeyCode: 191,
        nativeVirtualKeyCode: 191,
        text: '/',
      });
      await browser.send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: '/',
        code: 'Slash',
        windowsVirtualKeyCode: 191,
        nativeVirtualKeyCode: 191,
      });
    } else if (ch === '.') {
      await browser.send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: '.',
        code: 'Period',
        windowsVirtualKeyCode: 190,
        nativeVirtualKeyCode: 190,
        text: '.',
      });
      await browser.send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: '.',
        code: 'Period',
        windowsVirtualKeyCode: 190,
        nativeVirtualKeyCode: 190,
      });
    } else {
      await browser.pressKey(ch, { holdMs: 12 });
    }
  }
  await browser.pressKey('Enter', { holdMs: 20 });

  const afterTrigger = await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    return {
      state: window.__ONESHOT__.getState(),
      events: window.__testEvents,
      hasBodyClass: document.body.classList.contains('is-secrets-trap'),
      hudPointerEvents: getComputedStyle(document.getElementById('hud-bar')).pointerEvents,
      termText: window.__ONESHOT__.getTerminalText(),
    };
  });
  assert.equal(afterTrigger.state.mode, 'SECRETS_TRAP');
  assert.equal(afterTrigger.state.secretsTrapPhase, 'DARKENING');
  assert.equal(afterTrigger.hasBodyClass, true);
  assert.equal(afterTrigger.hudPointerEvents, 'none');
  assert.ok(afterTrigger.events.some((e) => e.type === 'secrets_trap'));
  assert.ok(afterTrigger.termText.includes('[ACCESSING /tmp/secrets.txt...]'));

  // Typing during SECRETS_TRAP must be locked
  await browser.pressKey('l', { holdMs: 10 });
  await browser.pressKey('s', { holdMs: 10 });
  const termAfterLockedKeys = await browser.evaluate(() => window.__ONESHOT__.getTerminalText());
  assert.equal(termAfterLockedKeys, afterTrigger.termText, 'Typing must be locked during SECRETS_TRAP');

  // Also verify `open /tmp/secrets.txt` triggers cleanly from reset
  await browser.evaluate(() => {
    window.__testEvents = [];
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('open /tmp/secrets.txt');
  });
  const afterOpenTrigger = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    events: window.__testEvents,
  }));
  assert.equal(afterOpenTrigger.state.mode, 'SECRETS_TRAP');
  assert.ok(afterOpenTrigger.events.some((e) => e.type === 'secrets_trap'));

  // 4. Deterministic stepping across the entire 9.4s timeline
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
    window.__ONESHOT__.step(1.2);
  });
  const phaseDark = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(phaseDark.secretsTrapPhase, 'DARKENING');
  const darkStats = await sampleRegionStats(0.05, 0.05, 0.95, 0.95, 20, 12);
  assert.ok(
    darkStats.meanLum < baselineFull.meanLum * 0.6,
    `Expected >40% dimming at t=1.2s (base=${baselineFull.meanLum}, dark=${darkStats.meanLum})`
  );

  // Step to mid-blink #1 (t = 3.38s -> +2.18s)
  await browser.evaluate(() => window.__ONESHOT__.step(2.18));
  const blinkState = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(blinkState.secretsTrapPhase, 'EYES_WARNING');
  const eyeBoxBlink = await sampleRegionStats(0.32, 0.34, 0.68, 0.54, 24, 14);

  // Step to eyes open + warning text visible (t = 3.60s -> +0.22s)
  await browser.evaluate(() => window.__ONESHOT__.step(0.22));
  const eyesState = await browser.evaluate(() => {
    const layer = document.getElementById('secrets-warning-layer');
    return {
      state: window.__ONESHOT__.getState(),
      layerOpacity: Number(getComputedStyle(layer).opacity),
      layerText: layer.textContent,
    };
  });
  assert.equal(eyesState.state.secretsTrapPhase, 'EYES_WARNING');
  assert.equal(eyesState.layerOpacity, 1);
  assert.ok(eyesState.layerText.includes('Are you trying to steal?!'));

  const eyeBoxOpen = await sampleRegionStats(0.32, 0.34, 0.68, 0.54, 24, 14);
  const outerVoidCorner = await sampleRegionStats(0.04, 0.04, 0.22, 0.22, 10, 8);
  assert.ok(eyeBoxOpen.amberRedCount >= 8, `Expected glowing amber-red eye pixels, got ${JSON.stringify(eyeBoxOpen)}`);
  assert.ok(
    eyeBoxBlink.maxLum < eyeBoxOpen.maxLum * 0.45,
    `Expected sharp eye luminance drop mid-blink (blink=${eyeBoxBlink.maxLum}, open=${eyeBoxOpen.maxLum})`
  );
  assert.ok(
    outerVoidCorner.maxVoidDiff <= 12,
    `Expected #05020A void background in outer corner, got maxVoidDiff=${outerVoidCorner.maxVoidDiff}`
  );

  // Step to t = 6.55s (+2.95s): warning text vanished, eyes still glowing
  await browser.evaluate(() => window.__ONESHOT__.step(2.95));
  const textGone = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    layerOpacity: Number(getComputedStyle(document.getElementById('secrets-warning-layer')).opacity),
  }));
  assert.equal(textGone.state.secretsTrapPhase, 'EYES_WARNING');
  assert.equal(textGone.layerOpacity, 0);

  // Step to t = 7.45s (+0.90s): MOUTH_SWALLOW climax
  await browser.evaluate(() => window.__ONESHOT__.step(0.9));
  const mouthState = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(mouthState.secretsTrapPhase, 'MOUTH_SWALLOW');
  const mouthLowerStats = await sampleRegionStats(0.28, 0.48, 0.72, 0.96, 22, 14);
  assert.ok(
    mouthLowerStats.teethOrThroatCount >= 6,
    `Expected shadowed teeth & crimson throat pixels in lower viewport, got ${JSON.stringify(mouthLowerStats)}`
  );

  // Step to t = 8.60s (+1.15s): BLACKOUT
  await browser.evaluate(() => window.__ONESHOT__.step(1.15));
  const blackoutState = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(blackoutState.secretsTrapPhase, 'BLACKOUT');
  const blackoutStats = await sampleRegionStats(0.05, 0.05, 0.95, 0.95, 20, 12);
  assert.ok(
    blackoutStats.maxVoidDiff <= 4,
    `Expected pure #05020A pitch-black blackout, got ${JSON.stringify(blackoutStats)}`
  );

  // Step to t = 9.50s (+0.90s): auto-reboot triggers INTRO swoop
  await browser.evaluate(() => window.__ONESHOT__.step(0.9));
  const rebootingState = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(rebootingState.secretsTrapPhase, 'IDLE');
  assert.equal(rebootingState.mode, 'INTRO');

  // Step to t = 10.90s (+1.40s): lands cleanly in TERMINAL
  await browser.evaluate(() => window.__ONESHOT__.step(1.4));
  await new Promise((r) => setTimeout(r, 650));
  const postReboot = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    hasBodyClass: document.body.classList.contains('is-secrets-trap'),
    hudOpacity: Number(getComputedStyle(document.getElementById('hud-bar')).opacity),
    hudPointerEvents: getComputedStyle(document.getElementById('hud-bar')).pointerEvents,
    termText: window.__ONESHOT__.getTerminalText(),
    focused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.equal(postReboot.state.mode, 'TERMINAL');
  assert.equal(postReboot.state.audioEnabled, false);
  assert.equal(postReboot.hasBodyClass, false);
  assert.equal(postReboot.hudPointerEvents, 'auto');
  assert.equal(postReboot.hudOpacity, 1);
  assert.ok(postReboot.termText.includes('CONNECTION RESET BY GUARDIAN'));
  assert.equal(postReboot.focused, true);

  // 5. Escape mid-trap aborts cleanly back to TERMINAL
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
    window.__ONESHOT__.step(3.8);
    window.__ONESHOT__.setDeterministic(false);
  });
  await browser.pressKey('Escape');
  const afterEsc = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    hasBodyClass: document.body.classList.contains('is-secrets-trap'),
    termText: window.__ONESHOT__.getTerminalText(),
    focused: document.activeElement === document.getElementById('terminal-input'),
  }));
  assert.equal(afterEsc.state.mode, 'TERMINAL');
  assert.equal(afterEsc.state.secretsTrapPhase, 'IDLE');
  assert.equal(afterEsc.hasBodyClass, false);
  assert.ok(afterEsc.termText.includes('[CONNECTION ABORTED]'));
  assert.equal(afterEsc.focused, true);

  // 6. prefers-reduced-motion: reduce completes without swoop/shake
  await browser.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
    window.__ONESHOT__.step(9.5);
  });
  const reducedPost = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(reducedPost.secretsTrapPhase, 'IDLE');
  assert.equal(reducedPost.mode, 'TERMINAL', 'Reduced motion should snap straight to TERMINAL without swoop');
  await browser.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: '' }],
  });

  // 7. Mobile 390x844 responsive check during EYES_WARNING and MOUTH_SWALLOW
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
    window.__ONESHOT__.step(4.0);
  });
  const mobileEyes = await browser.evaluate(() => {
    const canvas = document.getElementById('secrets-warning-canvas');
    const r = canvas.getBoundingClientRect();
    return {
      state: window.__ONESHOT__.getState(),
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      rect: { left: r.left, right: r.right, width: r.width, bottom: r.bottom },
    };
  });
  assert.equal(mobileEyes.state.secretsTrapPhase, 'EYES_WARNING');
  assert.equal(mobileEyes.overflowX, false);
  assert.ok(
    mobileEyes.rect.left >= 0 &&
      mobileEyes.rect.right <= 390 &&
      mobileEyes.rect.width < 390 * 0.9 &&
      mobileEyes.rect.bottom <= 844,
    `Mobile warning canvas must fit cleanly inside 390x844, got ${JSON.stringify(mobileEyes.rect)}`
  );

  await browser.evaluate(() => window.__ONESHOT__.step(3.45));
  const mobileMouth = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
  }));
  assert.equal(mobileMouth.state.secretsTrapPhase, 'MOUTH_SWALLOW');
  assert.equal(mobileMouth.overflowX, false);

  // 8. GPU memory leak check across 3 full trap + reset() cycles
  await browser.setViewport(1280, 720, 1, false);
  const leakCheck = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.setDeterministic(true);
    b.reset();
    const base = b.getMetrics();
    for (let i = 0; i < 3; i++) {
      b.runCommand('cat /tmp/secrets.txt');
      b.step(4.0);
      b.step(3.45);
      b.step(3.5);
      b.reset();
    }
    const final = b.getMetrics();
    return { base, final };
  });
  assert.equal(leakCheck.final.geometries, leakCheck.base.geometries, 'No geometry leaks across trap cycles');
  assert.equal(leakCheck.final.textures, leakCheck.base.textures, 'No texture leaks across trap cycles');

  const diag = await browser.getDiagnostics();
  assert.equal(diag.consoleErrors.length, 0, `Unexpected consoleErrors: ${JSON.stringify(diag.consoleErrors)}`);
  assert.equal(diag.pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(diag.pageErrors)}`);
  assert.equal(diag.networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(diag.networkFailures)}`);

  console.log('TEST_FEAT_001_TMP_SECRETS_TRAP_OK');
} finally {
  await browser.close();
  await server.close();
}
