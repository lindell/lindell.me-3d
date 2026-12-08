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

  // 1. Initial boot resting terminal frame (matched against concepts/hero_mockup.png)
  await browser.screenshot(path.join(outputDir, 'terminal_boot.png'));

  // 2. Interactive neofetch view
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('clear');
    window.__ONESHOT__.runCommand('neofetch');
  });
  await browser.screenshot(path.join(outputDir, 'terminal_neofetch.png'));

  // 3. Tree + piped grep + ls -la view
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('clear');
    window.__ONESHOT__.runCommand('tree');
    window.__ONESHOT__.runCommand('cat cv.html | grep -i google');
  });
  await browser.screenshot(path.join(outputDir, 'terminal_tree_pipe.png'));

  // 4. Johan Lindell bio (cat about.txt)
  await browser.evaluate(() => {
    window.__ONESHOT__.runCommand('clear');
    window.__ONESHOT__.runCommand('cat about.txt');
  });
  await browser.screenshot(path.join(outputDir, 'terminal_about.png'));

  // 5. Live typing + Tab autocomplete + neofetch + ls -la motion burst
  await browser.evaluate(() => {
    window.__ONESHOT__.reset();
  });
  await browser.click(640, 360);

  const keySchedule = new Map([
    [3, 'n'],
    [5, 'e'],
    [7, 'o'],
    [9, 'Tab'],
    [12, 'Enter'],
    [18, 'l'],
    [20, 's'],
    [22, ' '],
    [23, '-'],
    [24, 'l'],
    [25, 'a'],
    [27, 'Enter'],
  ]);

  await browser.recordClip({
    outputDir,
    clipName: 'terminal_typing',
    frames: 32,
    fps: 12,
    stepDt: 0.04,
    loop: false,
    description: 'Live typing, Tab autocomplete, neofetch & ls -la execution with keyboard micro-dip and PowerLED pulse',
    onFrame: async (frameIdx) => {
      const k = keySchedule.get(frameIdx);
      if (k) {
        await browser.pressKey(k, { holdMs: 15 });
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
