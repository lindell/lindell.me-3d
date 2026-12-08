import { VaporwaveScene } from '../scene/VaporwaveScene';

export interface HudOverlayController {
  syncFromScene(): void;
  dispose(): void;
}

/**
 * Binds the top-right pixel-pill HUD (`LOOK AROUND`, `HELP`, `AUDIO`) with
 * pointer-events hygiene (`#ui-overlay` has pointer-events: none; pills have auto).
 */
export function createHudOverlay(scene: VaporwaveScene): HudOverlayController {
  const orbitBtn = document.querySelector<HTMLButtonElement>('[data-action="orbit"]');
  const helpBtn = document.querySelector<HTMLButtonElement>('[data-action="help"]');
  const audioBtn = document.querySelector<HTMLButtonElement>('[data-action="audio"]');

  const syncFromScene = (): void => {
    const state = scene.getState();
    const isOrbit = state.mode === 'ORBIT';
    if (orbitBtn) {
      orbitBtn.textContent = isOrbit ? 'TERMINAL' : 'LOOK AROUND';
      orbitBtn.setAttribute('aria-pressed', String(isOrbit));
    }
    if (helpBtn) {
      helpBtn.setAttribute('aria-pressed', String(state.helpOpen));
    }
    if (audioBtn) {
      audioBtn.setAttribute('aria-pressed', String(state.audioEnabled));
    }
  };

  const onOrbitClick = (): void => {
    const isOrbit = scene.getState().mode === 'ORBIT';
    scene.setView(isOrbit ? 'terminal' : 'orbit');
    syncFromScene();
  };

  const onHelpClick = (): void => {
    const next = !scene.getState().helpOpen;
    scene.setHelpOpen(next);
    syncFromScene();
  };

  const onAudioClick = (): void => {
    const next = !scene.getState().audioEnabled;
    scene.setAudioEnabled(next);
    syncFromScene();
  };

  orbitBtn?.addEventListener('click', onOrbitClick);
  helpBtn?.addEventListener('click', onHelpClick);
  audioBtn?.addEventListener('click', onAudioClick);
  syncFromScene();

  return {
    syncFromScene,
    dispose() {
      orbitBtn?.removeEventListener('click', onOrbitClick);
      helpBtn?.removeEventListener('click', onHelpClick);
      audioBtn?.removeEventListener('click', onAudioClick);
    },
  };
}
