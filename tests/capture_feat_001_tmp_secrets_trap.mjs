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

  // 0. Resting terminal screenshot (before/after baseline parity)
  await browser.screenshot(path.join(outputDir, 'view_terminal.png'));

  // 1-7. Deterministic desktop milestone captures across the 8.75s trap + auto-reboot
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
    window.__ONESHOT__.step(1.3);
  });
  await new Promise((r) => setTimeout(r, 650));
  await browser.screenshot(path.join(outputDir, 'feat_darkening_mid.png'));

  await browser.evaluate(() => window.__ONESHOT__.step(2.7)); // t = 4.0s
  await browser.screenshot(path.join(outputDir, 'feat_eyes_warning.png'));

  await browser.evaluate(() => window.__ONESHOT__.step(0.69)); // t = 4.69s (mid-blink #2)
  await browser.screenshot(path.join(outputDir, 'feat_eyes_blink.png'));

  await browser.evaluate(() => window.__ONESHOT__.step(1.86)); // t = 6.55s (text gone)
  await browser.screenshot(path.join(outputDir, 'feat_text_gone.png'));

  await browser.evaluate(() => window.__ONESHOT__.step(0.65)); // t = 7.20s (mouth open + immediate lunge)
  await browser.screenshot(path.join(outputDir, 'feat_swallow_climax.png'));

  await browser.evaluate(() => window.__ONESHOT__.step(0.8)); // t = 8.00s (blackout)
  await browser.screenshot(path.join(outputDir, 'feat_blackout.png'));

  await browser.evaluate(() => {
    for (let i = 0; i < 23; i++) {
      window.__ONESHOT__.step(0.1); // t = 8.00 -> 10.30s (triggers reboot + lifts darkness + completes swoop)
    }
  });
  await new Promise((r) => setTimeout(r, 650));
  await browser.screenshot(path.join(outputDir, 'feat_post_reboot_terminal.png'));

  // 8-9. Mobile portrait (390x844 @ 2x) milestones
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
    window.__ONESHOT__.step(4.0);
  });
  await new Promise((r) => setTimeout(r, 650));
  await browser.screenshot(path.join(outputDir, 'feat_mobile_eyes_warning.png'));

  await browser.evaluate(() => window.__ONESHOT__.step(3.2)); // t = 7.20s
  await browser.screenshot(path.join(outputDir, 'feat_mobile_swallow_climax.png'));

  // 10. Full 10.2s @ 24fps MP4 sequence on desktop (248 frames including 4 lead-in frames)
  await browser.setViewport(1280, 720, 1, false);
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
  });
  await browser.recordClip({
    outputDir,
    clipName: 'secrets_trap_sequence',
    frames: 248,
    fps: 24,
    stepDt: 1.0 / 24.0,
    loop: false,
    description:
      'Complete 8.75s /tmp/secrets.txt trap + auto-reboot swoop: darkening, 3 eye blinks + warning text, text fade, immediate mouth lunge, blackout, and reboot recovery',
    onFrame: async (frameIdx) => {
      if (frameIdx === 4) {
        await browser.evaluate(() => {
          window.__ONESHOT__.runCommand('cat /tmp/secrets.txt');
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
  console.log('CAPTURE_FEAT_001_OK');
} finally {
  await browser.close();
  await server.close();
}
