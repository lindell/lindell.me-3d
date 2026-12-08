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
  });

  // 1. Default resting terminal arrival view (matched against concepts/hero_mockup.png)
  await browser.screenshot(path.join(outputDir, 'view_main.png'));
  fs.copyFileSync(path.join(outputDir, 'view_main.png'), path.join(outputDir, 'view_terminal.png'));

  // 2. Orbit 3/4 wide establishing view (matched against concepts/environment_style.png)
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('orbit');
  });
  await browser.screenshot(path.join(outputDir, 'view_orbit.png'));

  // 3. 90-deg left CV backdrop view (matched against concepts/cv_floating_view.png)
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('cv_view');
  });
  await browser.screenshot(path.join(outputDir, 'view_cv_view.png'));

  // 4. Far-horizon intro start view
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('intro_start');
  });
  await browser.screenshot(path.join(outputDir, 'view_intro_start.png'));

  // 5. Low-angle grounding closeup at y = 0.0 to inspect pedestal-terrain contact & shadows
  await browser.evaluate(() => {
    window.__ONESHOT__.setCamera([-1.55, 0.28, 1.55], [0.0, 0.22, 0.0]);
  });
  await browser.screenshot(path.join(outputDir, 'view_closeup_grounding.png'));

  // 6. Ambient motion burst in orbit view (cursor blink, monolith hover/spin, palm sway, LED pulse)
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('orbit');
  });
  await browser.recordClip({
    outputDir,
    clipName: 'ambient_idle',
    frames: 24,
    fps: 8,
    stepDt: 0.125,
    loop: true,
    description: 'Exact 3.0s harmonic loop: monolith hover/spin, palm breeze sway, LED pulse, and CRT cursor blink',
  });

  // 7. Mobile portrait responsive framing (390x844 @ 2x)
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
  });
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('terminal');
  });
  await browser.screenshot(path.join(outputDir, 'view_mobile.png'));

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

  fs.writeFileSync(path.join(outputDir, 'capture_manifest.json'), JSON.stringify(diag, null, 2) + '\n');
  console.log('CAPTURE_SCRIPT_OK');
} finally {
  await browser.close();
  await server.close();
}
