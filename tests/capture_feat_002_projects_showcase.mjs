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

  // 1. Desktop TERMINAL baseline-parity screenshot
  await browser.screenshot(path.join(outputDir, 'view_main.png'));

  // 2. Desktop PROJECTS_VIEW at deterministic 16:29:12 (vaporwave palette)
  await browser.evaluate(() => {
    window.__ONESHOT__.setView('projects_view');
  });
  await browser.waitFrames(4);
  await browser.screenshot(path.join(outputDir, 'view_projects_desktop.png'));

  // 3. Advance +1.0s so live CODE128 barcode ticks to 16:29:13
  await browser.evaluate(() => {
    window.__ONESHOT__.step(1.0);
  });
  await browser.waitFrames(3);
  await browser.screenshot(path.join(outputDir, 'view_projects_clock_tick.png'));

  // 4. Midnight palette PROJECTS_VIEW
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('palette midnight');
    window.__ONESHOT__.step(0.8);
    window.__ONESHOT__.setView('projects_view');
  });
  await browser.waitFrames(4);
  await browser.screenshot(path.join(outputDir, 'view_projects_midnight.png'));

  // 5. Mobile Portrait (390x844 @ 2x) top of stack & scrolled bottom
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setView('projects_view');
  });
  await browser.waitFrames(4);
  await browser.screenshot(path.join(outputDir, 'view_projects_mobile.png'));

  await browser.evaluate(() => {
    const layer = document.getElementById('projects-mobile-layer');
    if (layer) {
      layer.scrollTop = layer.scrollHeight;
    }
  });
  await browser.waitFrames(3);
  await browser.screenshot(path.join(outputDir, 'view_projects_mobile_scrolled.png'));

  // 6. Desktop motion clip `_video_frames/projects_pan/`:
  //    TERMINAL lead-in -> 0.85s 90-deg right pan -> 3.0s floating bob & live ticking -> 0.85s pan back
  await browser.setViewport(1280, 720, 1, false);
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
  });
  await browser.waitFrames(3);

  await browser.recordClip({
    outputDir,
    clipName: 'projects_pan',
    frames: 124,
    fps: 24,
    stepDt: 1.0 / 24.0,
    loop: false,
    description:
      'TERMINAL -> 0.85s 90-deg right pan -> 3.0s floating bob + live CODE128 clock ticking (16:29:12..16:29:15) -> 0.85s return to TERMINAL',
    onFrame: async (frameIdx) => {
      if (frameIdx === 5) {
        await browser.evaluate(() => {
          window.__ONESHOT__.runCommand('projects');
        });
      } else if (frameIdx === 98) {
        await browser.evaluate(() => {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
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
  console.log('CAPTURE_FEAT_002_OK');
} finally {
  await browser.close();
  await server.close();
}
