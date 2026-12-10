import './styles/main.css';
import { VaporwaveScene } from './scene/VaporwaveScene';
import { createHudOverlay } from './ui/HudOverlay';
import { installOneshotBridge } from './debug/oneshotBridge';

function isWebGL2Available(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2');
    return gl !== null;
  } catch {
    return false;
  }
}

function showFallback(): void {
  const loading = document.getElementById('loading-overlay');
  const fallback = document.getElementById('webgl-fallback');
  if (loading) {
    loading.classList.add('is-hidden');
    loading.setAttribute('aria-hidden', 'true');
  }
  if (fallback) fallback.hidden = false;
}

async function bootstrap(): Promise<void> {
  const container = document.getElementById('app');
  if (!container || !isWebGL2Available()) {
    showFallback();
    return;
  }

  const loadingOverlay = document.getElementById('loading-overlay');
  const loadingProgress = document.getElementById('loading-progress');
  const loadingBar = document.getElementById('loading-bar');

  let scene: VaporwaveScene;
  try {
    scene = new VaporwaveScene(container);
  } catch {
    showFallback();
    return;
  }

  const hud = createHudOverlay(scene);
  scene.setOnStateChange(() => hud.syncFromScene());
  const bridge = installOneshotBridge(scene, hud);

  try {
    await scene.loadAssets((progress01) => {
      const pct = Math.round(progress01 * 100);
      if (loadingBar) {
        loadingBar.style.width = `${pct}%`;
      }
      if (loadingProgress) {
        loadingProgress.setAttribute('aria-valuenow', String(pct));
      }
    });
    hud.syncFromScene();
    bridge.ready = true;
    loadingOverlay?.classList.add('is-hidden');
    loadingOverlay?.setAttribute('aria-hidden', 'true');
  } catch (err) {
    console.error('Failed to boot 3D workstation scene:', err);
    hud.dispose();
    scene.dispose();
    showFallback();
  }

  window.addEventListener(
    'pagehide',
    () => {
      hud.dispose();
      scene.dispose();
    },
    { once: true }
  );
}

void bootstrap();
