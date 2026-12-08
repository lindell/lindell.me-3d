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
  await browser.waitFrames(8);

  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
  });

  // 1. Default arrival desktop view (must match Step 02/04 100%)
  await browser.screenshot(path.join(outputDir, 'view_hero.png'));

  // 2. Help drawer open on desktop
  await browser.clickSelector('[data-action="help"]');
  await browser.screenshot(path.join(outputDir, 'view_help_drawer.png'));
  await browser.clickSelector('[data-action="help"]');

  // 3. Midnight palette (via real chip/command + 0.7s transition)
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('palette midnight');
    window.__ONESHOT__.step(0.75);
  });
  await browser.screenshot(path.join(outputDir, 'view_palette_midnight.png'));

  // 4. Sunset palette
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('palette sunset');
    window.__ONESHOT__.step(0.75);
  });
  await browser.screenshot(path.join(outputDir, 'view_palette_sunset.png'));

  // 5. CRT low preset (320x180) on default vaporwave palette
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('crt low');
  });
  await browser.screenshot(path.join(outputDir, 'view_crt_low.png'));

  // 6. Motion capture: smooth 0.7s palette cross-fade (vaporwave -> midnight -> sunset)
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
  });
  await browser.recordClip({
    outputDir,
    clipName: 'palette_transition',
    frames: 40,
    fps: 20,
    stepDt: 0.05,
    loop: false,
    description: 'Smooth 0.7s cross-fades: vaporwave -> midnight -> sunset across sky, sun, fog, lighting, and terrain checkers',
    onFrame: async (frameIdx) => {
      if (frameIdx === 4) {
        await browser.evaluate(() => {
          window.__ONESHOT__.runCommand('palette midnight');
        });
      } else if (frameIdx === 22) {
        await browser.evaluate(() => {
          window.__ONESHOT__.runCommand('palette sunset');
        });
      }
    },
  });

  // 7. Mobile portrait (390x844 @ 2x) Terminal + Floating CV views
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
  });
  await browser.screenshot(path.join(outputDir, 'view_mobile_terminal.png'));

  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('cat cv.html');
    window.__ONESHOT__.step(0.95);
  });
  await browser.waitFrames(8);
  await browser.screenshot(path.join(outputDir, 'view_mobile_cv.png'));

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
