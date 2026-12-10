import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function argVal(flag, fallback = '') {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

const distDir = argVal('--dist-dir');
const outputDir = argVal('--output-dir');
const browserPath = argVal('--browser');
const helperPath = argVal('--helper');

if (!helperPath) {
  throw new Error('Missing --helper path to cdp_browser.mjs');
}

const { startStaticServer, launchBrowser } = await import(pathToFileURL(helperPath).href);

async function waitForCondition(browser, predicateFn, timeoutMs = 10000, label = 'condition') {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ok = await browser.evaluate(predicateFn);
    if (ok) return;
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const server = await startStaticServer(distDir);
const browser = await launchBrowser({
  executablePath: browserPath || undefined,
  width: 1280,
  height: 720,
});

try {
  await browser.goto(server.baseUrl);
  await browser.waitForOneshotReady();

  // Wait for initial intro swoop to settle in TERMINAL
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(1.6);
  });
  await browser.waitFrames(2);

  // 1. Verify strict zero initial boot load and capture clean idle terminal
  const bootDiag = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.equal(bootDiag.state.mode, 'TERMINAL');
  assert.equal(bootDiag.state.characterAvatarLoaded, false);
  assert.equal(bootDiag.state.characterPeekPhase, 'IDLE');
  assert.equal(bootDiag.state.characterPeekVisible, false);
  assert.equal(bootDiag.metrics.loadedAssets.includes('johan_avatar'), false);
  await browser.screenshot(path.join(outputDir, 'feat_terminal_idle.png'));

  // 2. Run `cat about.txt` to trigger lazy-load, step to peak WAVING (t = 1.05s)
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('cat about.txt');
  });
  await waitForCondition(
    browser,
    () => {
      const s = window.__ONESHOT__.getState();
      return s.characterAvatarLoaded === true && s.characterPeekPhase === 'PEEK_IN';
    },
    10000,
    'johan_avatar lazy-load and PEEK_IN'
  );

  await browser.evaluate(() => {
    window.__ONESHOT__.step(1.05);
  });
  await browser.waitFrames(2);

  const desktopWaveState = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.equal(desktopWaveState.state.characterAvatarLoaded, true);
  assert.equal(desktopWaveState.state.characterPeekPhase, 'WAVING');
  assert.equal(desktopWaveState.state.characterPeekVisible, true);
  assert.ok(desktopWaveState.metrics.loadedAssets.includes('johan_avatar'));
  assert.ok(desktopWaveState.metrics.activeAnimations.includes('character_peek_wave'));
  await browser.screenshot(path.join(outputDir, 'feat_terminal_peek_wave.png'));

  // 3. Tight closeup on Johan's face, translucent honey-amber glasses, Nordic sweater, and waving hand
  await browser.evaluate(() => {
    window.__ONESHOT__.setCamera([-0.82, 1.12, 0.78], [-0.82, 1.03, -0.58]);
  });
  await browser.waitFrames(2);
  await browser.screenshot(path.join(outputDir, 'feat_avatar_closeup.png'));

  // 4. Orbit rear/left-side view verifying full-body grounding at Y = 0.0 and bezel/pedestal clearance
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('hi');
    window.__ONESHOT__.step(1.05);
    window.__ONESHOT__.setView('orbit');
    window.__ONESHOT__.setCamera([-1.95, 1.05, -1.75], [-0.45, 0.72, -0.38]);
  });
  await browser.waitFrames(2);
  await browser.screenshot(path.join(outputDir, 'feat_orbit_rear_peek.png'));

  // 5. Mobile portrait (390x844 @ 2x) top-of-CRT peek
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('hi');
    window.__ONESHOT__.step(1.05);
  });
  await browser.waitFrames(2);
  const mobileWaveState = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(mobileWaveState.characterPeekPhase, 'WAVING');
  assert.equal(mobileWaveState.characterPeekVisible, true);
  await browser.screenshot(path.join(outputDir, 'feat_mobile_peek_top.png'));

  // 6. Deterministic 30fps MP4 motion capture: `_video_frames/character_peek_wave/`
  await browser.setViewport(1280, 720, 1, false);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
  });
  await browser.waitFrames(2);

  await browser.recordClip({
    outputDir,
    clipName: 'character_peek_wave',
    frames: 115,
    fps: 30,
    stepDt: 1.0 / 30.0,
    loop: false,
    description:
      'Idle terminal -> cat about.txt -> 0.42s easeOutBack left-side peek-in -> 2.40s bent-elbow mitten wave -> 0.38s duck-back -> clean idle terminal',
    onFrame: async (frameIdx) => {
      if (frameIdx === 6) {
        await browser.evaluate(() => {
          window.__ONESHOT__.runCommand('cat about.txt');
        });
      }
    },
  });

  const diag = await browser.getDiagnostics();
  if (diag.consoleErrors.length || diag.pageErrors.length || diag.networkFailures.length) {
    console.error(
      'CONSOLE_ERROR:',
      JSON.stringify({
        consoleErrors: diag.consoleErrors,
        pageErrors: diag.pageErrors,
        networkFailures: diag.networkFailures,
      })
    );
    process.exitCode = 1;
  }

  fs.writeFileSync(
    path.join(outputDir, 'capture_manifest.json'),
    JSON.stringify(
      {
        ...diag,
        desktopWaveBounds: desktopWaveState.state.characterPeekScreenBounds,
        mobileWaveBounds: mobileWaveState.characterPeekScreenBounds,
      },
      null,
      2
    ) + '\n'
  );
  console.log('CAPTURE_FEAT_004_OK');
} finally {
  await browser.close();
  await server.close();
}
