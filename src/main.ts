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
  if (loading) loading.classList.add('is-hidden');
  if (fallback) fallback.hidden = false;
}

async function bootstrap(): Promise<void> {
  const container = document.getElementById('app');
  if (!container || !isWebGL2Available()) {
    showFallback();
    return;
  }

  const loadingOverlay = document.getElementById('loading-overlay');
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
      if (loadingBar) {
        loadingBar.style.width = `${Math.round(progress01 * 100)}%`;
      }
    });
    hud.syncFromScene();
    bridge.ready = true;
    loadingOverlay?.classList.add('is-hidden');
  } catch (err) {
    console.error('Failed to boot 3D workstation scene:', err);
    hud.dispose();
    scene.dispose();
    showFallback();
  }

  window.addEventListener(
    'beforeunload',
    () => {
      hud.dispose();
      scene.dispose();
    },
    { once: true }
  );
}

void bootstrap();
