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

  const initial = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    const bootMode = b?.getState?.().mode;
    b.setDeterministic(true);
    b.step(1.4);
    b.setDeterministic(false);
    return {
      ready: Boolean(b && b.ready),
      version: b?.version,
      bootMode,
      views: b?.getViews?.(),
      state: b?.getState?.(),
      metrics: b?.getMetrics?.(),
      overlayPointerEvents: getComputedStyle(document.getElementById('ui-overlay')).pointerEvents,
      hudPointerEvents: getComputedStyle(document.getElementById('hud-bar')).pointerEvents,
      loadingHidden: document.getElementById('loading-overlay')?.classList.contains('is-hidden'),
    };
  });

  assert.equal(initial.ready, true, 'window.__ONESHOT__.ready should be true');
  assert.equal(initial.loadingHidden, true, 'Loading overlay should hide once ready');
  assert.ok(['INTRO', 'TERMINAL'].includes(initial.bootMode), 'Boot should start in INTRO swoop');
  assert.deepEqual(
    initial.views,
    ['intro_start', 'terminal', 'cv_view', 'orbit'],
    'Expected exact Step 01 view presets'
  );
  assert.equal(initial.state.mode, 'TERMINAL', 'Mode after 1.35s intro swoop should be TERMINAL');
  assert.equal(initial.state.crtPreset, 'mid', 'Default CRT preset should be mid');
  assert.equal(initial.metrics.renderWidth, 480, 'Default 16:9 low-res renderWidth should be 480');
  assert.equal(initial.metrics.renderHeight, 270, 'Default 16:9 low-res renderHeight should be 270');
  assert.ok(initial.metrics.drawCalls > 5, `Expected scene+composite drawCalls > 5, got ${initial.metrics.drawCalls}`);
  assert.ok(initial.metrics.triangles > 1000, `Expected scene+composite triangles > 1000, got ${initial.metrics.triangles}`);
  assert.ok(
    initial.metrics.loadedAssets.includes('retro_workstation'),
    'retro_workstation should be loaded'
  );
  assert.ok(
    initial.metrics.loadedAssets.includes('vaporwave_palm'),
    'vaporwave_palm should be loaded'
  );
  assert.ok(
    initial.metrics.loadedAssets.includes('floating_monolith'),
    'floating_monolith should be loaded'
  );
  assert.equal(initial.overlayPointerEvents, 'none', '#ui-overlay must use pointer-events: none');
  assert.equal(initial.hudPointerEvents, 'auto', '#hud-bar must use pointer-events: auto');

  // Verify preset views via bridge
  for (const [viewName, expectedMode] of [
    ['orbit', 'ORBIT'],
    ['cv_view', 'CV_VIEW'],
    ['intro_start', 'INTRO'],
    ['terminal', 'TERMINAL'],
  ]) {
    const res = await browser.evaluate((vn) => {
      const ok = window.__ONESHOT__.setView(vn);
      return { ok, state: window.__ONESHOT__.getState() };
    }, viewName);
    assert.equal(res.ok, true, `setView('${viewName}') should return true`);
    assert.equal(res.state.mode, expectedMode, `mode after setView('${viewName}')`);
  }

  // Verify real DOM pointer clicks on HUD pills
  await browser.clickSelector('[data-action="orbit"]');
  const afterOrbitClick = await browser.evaluate(() => ({
    mode: window.__ONESHOT__.getState().mode,
    label: document.querySelector('[data-action="orbit"]')?.textContent?.trim(),
  }));
  assert.equal(afterOrbitClick.mode, 'ORBIT', 'Clicking LOOK AROUND pill should enter ORBIT');
  assert.equal(afterOrbitClick.label, 'TERMINAL', 'Pill label should flip to TERMINAL in ORBIT');

  await browser.clickSelector('[data-action="orbit"]');
  const afterReturnClick = await browser.evaluate(() => window.__ONESHOT__.getState().mode);
  assert.equal(afterReturnClick, 'TERMINAL', 'Clicking TERMINAL pill should return to TERMINAL');

  await browser.clickSelector('[data-action="help"]');
  await browser.clickSelector('[data-action="audio"]');
  const afterPills = await browser.evaluate(() => window.__ONESHOT__.getState());
  assert.equal(afterPills.helpOpen, true, 'HELP pill click should toggle helpOpen');
  assert.equal(afterPills.audioEnabled, true, 'AUDIO pill click should toggle audioEnabled');

  // Verify deterministic stepping & zero GPU memory leaks across reset()
  const leakCheck = await browser.evaluate(() => {
    const b = window.__ONESHOT__;
    b.setDeterministic(true);
    b.reset();
    const baseMetrics = b.getMetrics();
    for (let i = 0; i < 4; i++) {
      b.setView('orbit');
      b.step(0.25);
      b.setView('cv_view');
      b.step(0.25);
      b.reset();
    }
    const finalMetrics = b.getMetrics();
    return { baseMetrics, finalMetrics };
  });

  assert.equal(
    leakCheck.finalMetrics.geometries,
    leakCheck.baseMetrics.geometries,
    'GPU geometries count must not grow across reset()'
  );
  assert.equal(
    leakCheck.finalMetrics.textures,
    leakCheck.baseMetrics.textures,
    'GPU textures count must not grow across reset()'
  );

  const diag = await browser.getDiagnostics();
  assert.equal(diag.consoleErrors.length, 0, `Unexpected consoleErrors: ${JSON.stringify(diag.consoleErrors)}`);
  assert.equal(diag.pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(diag.pageErrors)}`);
  assert.equal(diag.networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(diag.networkFailures)}`);

  console.log('TEST_BOOT_OK', JSON.stringify({
    drawCalls: initial.metrics.drawCalls,
    triangles: initial.metrics.triangles,
    geometries: leakCheck.finalMetrics.geometries,
    textures: leakCheck.finalMetrics.textures,
  }));
} finally {
  await browser.close();
  await server.close();
}
