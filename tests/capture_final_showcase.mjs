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

  // Allow the live https://lindell.me iframe to complete initial paint
  await browser.waitFrames(15);

  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
  });

  // 1. Desktop arrival TERMINAL view (matches concepts/hero_mockup.png)
  await browser.screenshot(path.join(outputDir, 'view_terminal.png'));

  // 2. Desktop 90-deg left floating live CV view (matches concepts/cv_floating_view.png)
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('cv_view');
  });
  await browser.waitFrames(8);
  await browser.screenshot(path.join(outputDir, 'view_cv_view.png'));

  // 3. Desktop 360-deg orbit / environment view (matches concepts/environment_style.png)
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('orbit');
  });
  await browser.screenshot(path.join(outputDir, 'view_orbit.png'));

  // 4. Desktop midnight palette active
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('palette midnight');
    window.__ONESHOT__.step(0.75);
  });
  await browser.screenshot(path.join(outputDir, 'view_palette_midnight.png'));

  // 5. Desktop [HELP] quick-command drawer open on default vaporwave theme
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
  });
  await browser.clickSelector('[data-action="help"]');
  await browser.screenshot(path.join(outputDir, 'view_help_drawer.png'));
  await browser.clickSelector('[data-action="help"]');

  // 6. Recorded showcase MP4: far-horizon INTRO swoop-in -> TERMINAL typing -> 90-deg left CV pan -> LOOK AROUND orbit
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('reboot');
  });

  await browser.recordClip({
    outputDir,
    clipName: 'showcase_motion',
    frames: 60,
    fps: 20,
    stepDt: 0.06,
    loop: false,
    description:
      'Full signature journey: 1.35s far-horizon INTRO swoop-in -> TERMINAL typing -> 90-deg left pan to floating live https://lindell.me CV -> LOOK AROUND orbit',
    onFrame: async (frameIdx) => {
      // Frames 0..22 = 1.38s swoop-in; 23..25 = terminal rest; 26..28 = type `cv` + Enter;
      // 29..43 = 90-deg left pan + CV hold; 44..59 = [LOOK AROUND] orbit glide
      if (frameIdx === 26) {
        await browser.pressKey('c', { holdMs: 10 });
      } else if (frameIdx === 27) {
        await browser.pressKey('v', { holdMs: 10 });
      } else if (frameIdx === 28) {
        await browser.pressKey('Enter', { holdMs: 10 });
      } else if (frameIdx === 44) {
        await browser.clickSelector('[data-action="orbit"]');
      }
    },
  });

  // 7. Mobile 390x844 (@2x) Terminal + Floating CV
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
  });
  await browser.screenshot(path.join(outputDir, 'view_mobile_terminal.png'));

  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('cat cv.html');
    window.__ONESHOT__.step(0.95);
  });
  await browser.waitFrames(8);
  await browser.screenshot(path.join(outputDir, 'view_mobile_cv.png'));

  // Return to desktop terminal for final diagnostics
  await browser.setViewport(1280, 720, 1, false);
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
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
