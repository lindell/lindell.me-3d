import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function argVal(flag, fallback = '') {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

const distDir = argVal('--dist-dir', path.resolve('dist'));
const browserPath = argVal('--browser', '');
const helperPath = argVal('--helper', '');
const outDir = argVal('--out-dir', '');

if (!helperPath) {
  throw new Error('Missing --helper path to cdp_browser.mjs');
}

const { startStaticServer, launchBrowser } = await import(pathToFileURL(helperPath).href);

async function typeText(browser, text) {
  for (const ch of text) {
    await browser.pressKey(ch, { holdMs: 12 });
  }
}

const server = await startStaticServer(distDir);

// ============================================================
// SCENARIO A: No camera present — `cam` must be disabled/hidden
// ============================================================
{
  const browser = await launchBrowser({
    executablePath: browserPath || undefined,
    width: 1280,
    height: 720,
  });
  try {
    await browser.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        window.__GUM_CALLS__ = 0;
        const fakeMediaDevices = {
          enumerateDevices: async () => [{ kind: 'audiooutput', deviceId: 'spk1', label: '' }],
          getUserMedia: async () => { window.__GUM_CALLS__++; throw new Error('Should not be called'); },
          addEventListener: () => {},
          removeEventListener: () => {},
        };
        Object.defineProperty(navigator, 'mediaDevices', {
          configurable: true,
          value: fakeMediaDevices,
        });
      `,
    });

    await browser.goto(server.baseUrl);
    await browser.waitForOneshotReady();
    await browser.evaluate(() => {
      window.__ONESHOT__.setDeterministic(true);
      window.__ONESHOT__.step(1.4);
      window.__ONESHOT__.setDeterministic(false);
    });
    await browser.waitFrames(4);

    const noCam = await browser.evaluate(() => {
      const b = window.__ONESHOT__;
      const state = b.getState();
      const helpOut = b.runCommand('help');
      const camOut = b.runCommand('cam');
      return { state, helpOut, camOut, gumCalls: window.__GUM_CALLS__ };
    });

    assert.equal(noCam.state.cameraAvailable, false, 'cameraAvailable must be false without videoinput');
    assert.equal(noCam.state.camActive, false);
    assert.equal(noCam.helpOut.includes('cam'), false, 'help must hide cam when no camera exists');
    assert.ok(noCam.camOut.includes('no camera detected'), `Expected no camera detected, got: ${noCam.camOut}`);
    assert.equal(noCam.gumCalls, 0, 'getUserMedia must not be prompted when no camera exists');

    // Tab completion on "ca" must complete uniquely to "cat " (cam excluded)
    await browser.evaluate(() => window.__ONESHOT__.reset());
    await browser.click(640, 360);
    await typeText(browser, 'ca');
    await browser.pressKey('Tab');
    await typeText(browser, 'ab');
    await browser.pressKey('Tab');
    await browser.pressKey('Enter');
    const tabRes = await browser.evaluate(() => window.__ONESHOT__.getState().lastCommand);
    assert.equal(tabRes, 'cat about.txt', 'Without camera, ca<Tab> must complete directly to cat');

    const diag = await browser.getDiagnostics();
    assert.equal(diag.consoleErrors.length, 0);
    assert.equal(diag.pageErrors.length, 0);
  } finally {
    await browser.close();
  }
}

// ============================================================
// SCENARIO B: Camera present — live CRT mirror, filters, snap, exit
// ============================================================
{
  const browser = await launchBrowser({
    executablePath: browserPath || undefined,
    width: 1280,
    height: 720,
  });
  try {
    await browser.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        window.__TRACK_STOPS__ = 0;
        window.__FORCE_DENY__ = false;

        function createSyntheticWebcamStream() {
          const canvas = document.createElement('canvas');
          canvas.width = 320;
          canvas.height = 240;
          const ctx = canvas.getContext('2d');
          let frame = 0;
          function draw() {
            frame++;
            // Rich studio gradient backdrop
            const bg = ctx.createLinearGradient(0, 0, 320, 240);
            bg.addColorStop(0, '#141028');
            bg.addColorStop(0.6, '#4c386e');
            bg.addColorStop(1, '#241838');
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, 320, 240);

            // Soft rim halo behind silhouette
            const halo = ctx.createRadialGradient(160, 118, 25, 160, 118, 125);
            halo.addColorStop(0, '#ffe8f5');
            halo.addColorStop(0.55, '#b88ae0');
            halo.addColorStop(1, 'rgba(20,16,40,0)');
            ctx.fillStyle = halo;
            ctx.fillRect(0, 0, 320, 240);

            // Stylized vaporwave portrait head & shoulders
            ctx.fillStyle = '#302048';
            ctx.beginPath();
            ctx.ellipse(160, 232, 92, 62, 0, Math.PI, 0);
            ctx.fill();

            const faceGrad = ctx.createRadialGradient(148, 102, 10, 160, 115, 62);
            faceGrad.addColorStop(0, '#ffffff');
            faceGrad.addColorStop(0.65, '#c4a8d8');
            faceGrad.addColorStop(1, '#4c3266');
            ctx.fillStyle = faceGrad;
            ctx.beginPath();
            ctx.ellipse(160, 114, 48, 58, 0, 0, Math.PI * 2);
            ctx.fill();

            // Retro sunglasses with subtle animated glint
            ctx.fillStyle = '#120820';
            ctx.fillRect(122, 98, 32, 18);
            ctx.fillRect(166, 98, 32, 18);
            ctx.fillRect(154, 103, 12, 5);
            const glintX = 126 + ((frame * 2) % 20);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(glintX, 101, 5, 12);
            ctx.fillRect(glintX + 44, 101, 5, 12);

            // Smile
            ctx.strokeStyle = '#1a0c2e';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(160, 134, 16, 0.15 * Math.PI, 0.85 * Math.PI);
            ctx.stroke();

            if (!window.__STOP_SYNTH_CAM__) {
              requestAnimationFrame(draw);
            }
          }
          window.__STOP_SYNTH_CAM__ = false;
          draw();
          const stream = canvas.captureStream(30);
          for (const track of stream.getTracks()) {
            const origStop = track.stop.bind(track);
            track.stop = () => {
              window.__TRACK_STOPS__++;
              window.__STOP_SYNTH_CAM__ = true;
              origStop();
            };
          }
          return stream;
        }

        const fakeMediaDevices = {
          enumerateDevices: async () => [
            { kind: 'videoinput', deviceId: 'cam-1', label: 'Retro CRT Cam' },
          ],
          getUserMedia: async () => {
            if (window.__FORCE_DENY__) {
              const err = new Error('Permission denied');
              err.name = 'NotAllowedError';
              throw err;
            }
            return createSyntheticWebcamStream();
          },
          addEventListener: () => {},
          removeEventListener: () => {},
        };
        Object.defineProperty(navigator, 'mediaDevices', {
          configurable: true,
          value: fakeMediaDevices,
        });
      `,
    });

    await browser.goto(server.baseUrl);
    await browser.waitForOneshotReady();
    await browser.evaluate(() => {
      window.__ONESHOT__.setDeterministic(true);
      window.__ONESHOT__.step(1.4);
      window.__ONESHOT__.setDeterministic(false);
    });
    await browser.waitFrames(4);

    // 1. Verify availability + help presence + man page + permission denied handling
    const camAvail = await browser.evaluate(() => {
      const b = window.__ONESHOT__;
      const state = b.getState();
      const helpOut = b.runCommand('help');
      const manOut = b.runCommand('man cam');
      const badMode = b.runCommand('cam bogus');
      return { state, helpOut, manOut, badMode };
    });

    assert.equal(camAvail.state.cameraAvailable, true, 'cameraAvailable must be true when videoinput exists');
    assert.ok(camAvail.helpOut.includes('cam'), 'help must show cam when camera exists');
    assert.ok(camAvail.manOut.includes('CRT webcam'), 'man cam must exist');
    assert.ok(camAvail.badMode.includes("unknown mode 'bogus'"));

    // Permission denied check
    await browser.evaluate(() => {
      window.__FORCE_DENY__ = true;
      window.__ONESHOT__.runCommand('cam');
    });
    await browser.waitFrames(6);
    const denyText = await browser.evaluate(() => ({
      active: window.__ONESHOT__.getState().camActive,
      text: window.__ONESHOT__.getTerminalText(),
    }));
    assert.equal(denyText.active, false);
    assert.ok(denyText.text.includes('cam: permission denied'));

    // 2. Verify Tab completion includes `cam` when camera exists (`ca<Tab>` -> shows candidates `cam  cat`)
    await browser.evaluate(() => {
      window.__FORCE_DENY__ = false;
      window.__ONESHOT__.reset();
    });
    await browser.click(640, 360);
    await typeText(browser, 'ca');
    await browser.pressKey('Tab');
    await browser.waitFrames(3);
    const tabCandidates = await browser.evaluate(() => window.__ONESHOT__.getTerminalText());
    assert.ok(
      tabCandidates.includes('cam  cat'),
      `With camera present, ca<Tab> must list both cam and cat, got:\n${tabCandidates}`
    );

    // Finish typing 'm' + Enter -> launches live CRT camera!
    await typeText(browser, 'm');
    await browser.pressKey('Enter');
    await browser.waitFrames(16);

    const liveVapor = await browser.evaluate(() => window.__ONESHOT__.getState());
    assert.equal(liveVapor.camActive, true, 'cam must activate live CRT feed');
    assert.equal(liveVapor.camFilter, 'vapor', 'default cam filter must be vapor');

    if (outDir) {
      fs.mkdirSync(outDir, { recursive: true });
      await browser.screenshot(path.join(outDir, 'cam_vapor.png'));
    }

    // 3. Press F 3 times -> phosphor -> amber -> ascii
    await browser.pressKey('f', { holdMs: 20 });
    await browser.waitFrames(4);
    assert.equal(
      await browser.evaluate(() => window.__ONESHOT__.getState().camFilter),
      'phosphor'
    );
    await browser.pressKey('f', { holdMs: 20 });
    await browser.waitFrames(4);
    assert.equal(
      await browser.evaluate(() => window.__ONESHOT__.getState().camFilter),
      'amber'
    );
    await browser.pressKey('f', { holdMs: 20 });
    await browser.waitFrames(8);
    assert.equal(
      await browser.evaluate(() => window.__ONESHOT__.getState().camFilter),
      'ascii'
    );

    if (outDir) {
      await browser.screenshot(path.join(outDir, 'cam_ascii.png'));
    }

    // 4. Press S -> saves ASCII snapshot to ~/cam_snap.txt
    await browser.pressKey('s', { holdMs: 20 });
    await browser.waitFrames(4);

    // 5. Switch to orbit view while cam stays live on the 3D monitor
    await browser.evaluate(() => {
      window.__ONESHOT__.setView('orbit');
    });
    await browser.waitFrames(8);
    if (outDir) {
      await browser.screenshot(path.join(outDir, 'cam_orbit.png'));
    }

    // 6. Return to terminal & press Q -> stops camera tracks and restores terminal
    await browser.evaluate(() => {
      window.__ONESHOT__.setView('terminal');
    });
    await browser.waitFrames(4);
    await browser.pressKey('q', { holdMs: 20 });
    await browser.waitFrames(4);

    const afterExit = await browser.evaluate(() => ({
      state: window.__ONESHOT__.getState(),
      trackStops: window.__TRACK_STOPS__,
      snap: window.__ONESHOT__.runCommand('cat ~/cam_snap.txt'),
    }));

    assert.equal(afterExit.state.camActive, false, 'Pressing Q must close cam feed');
    assert.ok(afterExit.trackStops >= 1, 'MediaStreamTrack.stop() must be called on exit');
    assert.ok(
      afterExit.snap.includes('CRT-CAM SNAP (ASCII)'),
      `Snapshot ~/cam_snap.txt must exist and contain ASCII art, got:\n${afterExit.snap}`
    );

    const diag = await browser.getDiagnostics();
    assert.equal(diag.consoleErrors.length, 0, `Unexpected consoleErrors: ${JSON.stringify(diag.consoleErrors)}`);
    assert.equal(diag.pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(diag.pageErrors)}`);
    assert.equal(diag.networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(diag.networkFailures)}`);
  } finally {
    await browser.close();
  }
}

await server.close();
console.log('TEST_CAM_COMMAND_OK');
