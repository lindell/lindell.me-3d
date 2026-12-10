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

  // Give the live https://cv.lindell.me iframe a moment to finish initial paint
  await browser.waitFrames(10);

  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
  });

  // 1. Resting TERMINAL view
  await browser.screenshot(path.join(outputDir, 'view_terminal.png'));

  // 2. 90-deg left floating live CV view (matched against concepts/cv_floating_view.png)
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('cv_view');
  });
  await browser.waitFrames(6);
  await browser.screenshot(path.join(outputDir, 'view_cv_view.png'));

  // 3. Orbit 3/4 wide establishing view (matched against concepts/environment_style.png)
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('orbit');
  });
  await browser.screenshot(path.join(outputDir, 'view_orbit.png'));

  // 4. Far-horizon intro start view
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('intro_start');
  });
  await browser.waitFrames(12);
  await browser.screenshot(path.join(outputDir, 'view_intro_start.png'));

  // 5. Motion capture: rapid 1.35s far-horizon swoop-in -> TERMINAL pause -> 0.85s 90-deg left floating CV pan
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('reboot');
  });

  await browser.recordClip({
    outputDir,
    clipName: 'swoop_and_cv',
    frames: 56,
    fps: 20,
    stepDt: 0.05,
    loop: false,
    description: '1.35s far-horizon quartic ease-out swoop-in to CRT terminal, brief rest, then 0.85s 90-deg left pan suspending live https://cv.lindell.me CV',
    onFrame: async (frameIdx) => {
      // Frames 0..27 = 0..1.35s swoop-in; frames 28..33 = 0.3s rest at terminal; frame 34 = trigger `cv`
      if (frameIdx === 34) {
        await browser.evaluate(() => {
          window.__ONESHOT__.runCommand('cv');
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

  fs.writeFileSync(path.join(outputDir, 'capture_manifest.json'), JSON.stringify(diag, null, 2) + '\n');
  console.log('CAPTURE_SCRIPT_OK');
} finally {
  await browser.close();
  await server.close();
}
