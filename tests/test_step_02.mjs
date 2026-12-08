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
    window.__ONESHOT__.step(1.4);
    window.__ONESHOT__.setDeterministic(false);
  });

  const desktopMetrics = await browser.evaluate(() => window.__ONESHOT__.getMetrics());
  assert.equal(desktopMetrics.renderWidth, 480, 'Desktop low-res renderWidth should be 480');
  assert.equal(desktopMetrics.renderHeight, 270, 'Desktop low-res renderHeight should be 270');

  // Verify real HUD pill clicks toggle orbit and return cleanly
  await browser.clickSelector('[data-action="orbit"]');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.9);
    window.__ONESHOT__.setDeterministic(false);
  });
  const orbitState = await browser.evaluate(() => ({
    state: window.__ONESHOT__.getState(),
    metrics: window.__ONESHOT__.getMetrics(),
  }));
  assert.equal(orbitState.state.mode, 'ORBIT');
  assert.ok(orbitState.metrics.cameraPosition[2] > 3.5, 'Orbit camera should pull back along +Z');

  await browser.clickSelector('[data-action="orbit"]');
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.8);
    window.__ONESHOT__.setDeterministic(false);
  });
  const backState = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(backState.mode, 'TERMINAL');

  // Verify responsive portrait adaptation (390x844) pulls terminal camera back cleanly
  await browser.setViewport(390, 844, 2, true);
  const mobileMetrics = await browser.evaluate(() => window.__ONESHOT__.getMetrics());
  assert.ok(
    mobileMetrics.cameraPosition[2] > 2.2,
    `Mobile portrait terminal camera should pull back (got z=${mobileMetrics.cameraPosition[2]})`
  );
  assert.ok(
    mobileMetrics.renderWidth >= 320 && mobileMetrics.renderHeight > 600,
    `Mobile low-res target should keep width >= 320px for CRT legibility (got ${mobileMetrics.renderWidth}x${mobileMetrics.renderHeight})`
  );

  // Return to desktop and verify zero GPU memory leaks across view switches + reset()
  await browser.setViewport(1280, 720, 1, false);
  const leak = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.setDeterministic(true);
    b.reset();
    const base = b.getMetrics();
    for (let i = 0; i < 4; i++) {
      b.setView('orbit');
      b.step(0.16);
      b.setView('cv_view');
      b.step(0.16);
      b.setView('intro_start');
      b.step(0.16);
      b.reset();
    }
    const final = b.getMetrics();
    return { base, final };
  });

  assert.equal(leak.final.geometries, leak.base.geometries, 'No geometry leaks across reset()');
  assert.equal(leak.final.textures, leak.base.textures, 'No texture leaks across reset()');

  const diag = await browser.getDiagnostics();
  assert.equal(diag.consoleErrors.length, 0, `Unexpected consoleErrors: ${JSON.stringify(diag.consoleErrors)}`);
  assert.equal(diag.pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(diag.pageErrors)}`);
  assert.equal(diag.networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(diag.networkFailures)}`);

  console.log('TEST_STEP_02_OK');
} finally {
  await browser.close();
  await server.close();
}
