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

const server = await startStaticServer(distDir);
const browser = await launchBrowser({
  executablePath: browserPath || undefined,
  width: 1280,
  height: 720,
});

try {
  await browser.goto(server.baseUrl);
  await browser.waitForOneshotReady();
  await browser.waitFrames(6);

  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
  });

  // 1. Desktop TERMINAL OFF (default muted state: clean sky, speaker at +145 deg, red LED)
  await browser.screenshot(path.join(outputDir, 'feat_terminal_off.png'));

  // Project speaker center on 1280x720 desktop TERMINAL
  const desktopCam = await browser.evaluate(() => window.__ONESHOT__.getMetrics());
  const desktopSpeakerPt = projectWorldToViewport(
    desktopCam.cameraPosition,
    desktopCam.cameraTarget,
    42,
    1280,
    720,
    [0.540, 0.555, 0.090]
  );

  // 2. Desktop TERMINAL ON (real click on 3D speaker -> settle at -45 deg, mint-green LED)
  await browser.click(desktopSpeakerPt.x, desktopSpeakerPt.y);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.4);
  });
  await browser.screenshot(path.join(outputDir, 'feat_terminal_on.png'));

  // 3. Tight grounding & detail closeups: OFF and ON
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setCamera([0.65, 0.62, 0.64], [0.50, 0.54, 0.05]);
  });
  await browser.screenshot(path.join(outputDir, 'feat_speaker_closeup_off.png'));

  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('audio on');
    window.__ONESHOT__.step(0.4);
    window.__ONESHOT__.setCamera([0.65, 0.62, 0.64], [0.50, 0.54, 0.05]);
  });
  await browser.screenshot(path.join(outputDir, 'feat_speaker_closeup_on.png'));

  // 4. Orbit rear view verifying plain chamfered speaker back & pedestal grounding
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
    window.__ONESHOT__.setView('orbit');
    window.__ONESHOT__.setCamera([1.05, 0.85, -0.82], [0.46, 0.56, 0.02]);
  });
  await browser.screenshot(path.join(outputDir, 'feat_orbit_rear_speaker.png'));

  // 5. Mobile Portrait (390x844 @ 2x) OFF and ON via real touch tap on 3D speaker
  await browser.setViewport(390, 844, 2, true);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.reset();
  });
  await browser.screenshot(path.join(outputDir, 'feat_mobile_off.png'));

  const mobileCam = await browser.evaluate(() => window.__ONESHOT__.getMetrics());
  const mobileSpeakerPt = projectWorldToViewport(
    mobileCam.cameraPosition,
    mobileCam.cameraTarget,
    42,
    390,
    844,
    [0.255, 0.448, 0.340]
  );

  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: mobileSpeakerPt.x, y: mobileSpeakerPt.y, radiusX: 4, radiusY: 4, force: 1, id: 1 }],
  });
  await browser.waitFrames(1);
  await browser.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await browser.waitFrames(2);
  await browser.evaluate(() => {
    window.__ONESHOT__.setDeterministic(true);
    window.__ONESHOT__.step(0.4);
  });
  await browser.screenshot(path.join(outputDir, 'feat_mobile_on.png'));

  // 6. Deterministic 30fps MP4 motion capture: `_video_frames/speaker_dial_toggle/`
  //    Medium-closeup framing on right pedestal so detent overshoot, axial recoil, and LED flash read clearly.
  const clipCamPos = [0.54, 0.63, 0.74];
  const clipCamTarget = [0.46, 0.54, 0.05];
  const clipSpeakerPt = projectWorldToViewport(
    clipCamPos,
    clipCamTarget,
    42,
    1280,
    720,
    [0.540, 0.555, 0.090]
  );

  await browser.setViewport(1280, 720, 1, false);
  await browser.evaluate(
    (pos, target) => {
      window.__ONESHOT__.setDeterministic(true);
      window.__ONESHOT__.reset();
      window.__ONESHOT__.setCamera(pos, target);
    },
    clipCamPos,
    clipCamTarget
  );
  await browser.waitFrames(3);

  await browser.recordClip({
    outputDir,
    clipName: 'speaker_dial_toggle',
    frames: 42,
    fps: 30,
    stepDt: 1.0 / 30.0,
    loop: false,
    description:
      'OFF hold (+145 deg, red LED) -> click ON (0.32s detent overshoot + 0.16s recoil + red-to-green LED flash & settle at -45 deg) -> ON hold -> click OFF (detent overshoot return & green-to-red settle)',
    onFrame: async (frameIdx) => {
      if (frameIdx === 5 || frameIdx === 25) {
        await browser.click(clipSpeakerPt.x, clipSpeakerPt.y);
        await browser.evaluate(() => {
          window.__ONESHOT__.setDeterministic(true);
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
  console.log('CAPTURE_FEAT_003_OK', JSON.stringify({ desktopSpeakerPt, mobileSpeakerPt }));
} finally {
  await browser.close();
  await server.close();
}
