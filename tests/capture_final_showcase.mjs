import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function argVal(flag, fallback = '') {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

function projectWorldToViewport(camPos, camTarget, fovDeg, width, height, worldPt) {
  const fx = camTarget[0] - camPos[0];
  const fy = camTarget[1] - camPos[1];
  const fz = camTarget[2] - camPos[2];
  const fLen = Math.hypot(fx, fy, fz) || 1;
  const fwd = [fx / fLen, fy / fLen, fz / fLen];

  let rx = -fwd[2];
  let rz = fwd[0];
  const rLen = Math.hypot(rx, rz) || 1;
  rx /= rLen;
  rz /= rLen;
  const right = [rx, 0, rz];

  const camUp = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ];

  const dx = worldPt[0] - camPos[0];
  const dy = worldPt[1] - camPos[1];
  const dz = worldPt[2] - camPos[2];

  const zCam = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
  const xCam = dx * right[0] + dy * right[1] + dz * right[2];
  const yCam = dx * camUp[0] + dy * camUp[1] + dz * camUp[2];

  const tanHalfFov = Math.tan((fovDeg * Math.PI) / 360);
  const aspect = width / height;
  const ndcX = xCam / (zCam * tanHalfFov * aspect);
  const ndcY = yCam / (zCam * tanHalfFov);
  return {
    x: Math.round(((ndcX + 1) * 0.5) * width),
    y: Math.round(((1 - ndcY) * 0.5) * height),
  };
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

  // Allow the live https://cv.lindell.me iframe to complete initial paint
  await browser.waitFrames(15);

  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
  });

  // 1. Desktop arrival TERMINAL view (speaker OFF: red LED, +145 deg dial, clean sky)
  await browser.screenshot(path.join(outputDir, 'view_terminal.png'));

  // 1b. Desktop TERMINAL view with 3D speaker toggled ON (mint-green LED, -45 deg dial)
  const desktopCam = await browser.evaluate(() => window.__ONESHOT__.getMetrics());
  const speakerPt = projectWorldToViewport(
    desktopCam.cameraPosition,
    desktopCam.cameraTarget,
    42,
    1280,
    720,
    [0.540, 0.555, 0.090]
  );
  await browser.click(speakerPt.x, speakerPt.y);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.4);
  });
  await browser.screenshot(path.join(outputDir, 'view_terminal_audio_on.png'));
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
  });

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

  // 5. Recorded showcase MP4: far-horizon INTRO swoop-in -> TERMINAL typing -> 90-deg left CV pan -> `look` ORBIT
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
      'Full signature journey: 1.35s far-horizon INTRO swoop-in -> TERMINAL typing -> 90-deg left pan to floating live https://cv.lindell.me CV -> `look` ORBIT glide',
    onFrame: async (frameIdx) => {
      // Frames 0..22 = 1.38s swoop-in; 23..25 = terminal rest; 26..28 = type `cv` + Enter;
      // 29..43 = 90-deg left pan + CV hold; 44..59 = `look` ORBIT glide
      if (frameIdx === 26) {
        await browser.pressKey('c', { holdMs: 10 });
      } else if (frameIdx === 27) {
        await browser.pressKey('v', { holdMs: 10 });
      } else if (frameIdx === 28) {
        await browser.pressKey('Enter', { holdMs: 10 });
      } else if (frameIdx === 44) {
        await browser.evaluate(() => {
          window.__ONESHOT__.runCommand('look');
        });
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
