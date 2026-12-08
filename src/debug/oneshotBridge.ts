import { SceneMetricsSnapshot, SceneStateSnapshot, VaporwaveScene } from '../scene/VaporwaveScene';
import { HudOverlayController } from '../ui/HudOverlay';

export interface OneshotBridge {
  ready: boolean;
  version: string;
  setDeterministic(enabled: boolean): void;
  step(dtSeconds: number): void;
  render(): void;
  getState(): SceneStateSnapshot;
  getMetrics(): SceneMetricsSnapshot;
  getViews(): string[];
  setView(name: string): boolean;
  setCamera(pos: [number, number, number], target: [number, number, number]): void;
  runCommand(cmd: string): string;
  getTerminalText(): string;
  reset(): void;
}

declare global {
  interface Window {
    __ONESHOT__?: OneshotBridge;
  }
}

/**
 * Installs the deterministic verification hook on window.__ONESHOT__.
 */
export function installOneshotBridge(
  scene: VaporwaveScene,
  hud: HudOverlayController
): OneshotBridge {
  const bridge: OneshotBridge = {
    ready: false,
    version: '1.0.0',
    setDeterministic(enabled: boolean) {
      scene.setDeterministic(enabled);
    },
    step(dtSeconds: number) {
      scene.step(dtSeconds);
    },
    render() {
      scene.render();
    },
    getState() {
      return scene.getState();
    },
    getMetrics() {
      return scene.getMetrics();
    },
    getViews() {
      return scene.getViews();
    },
    setView(name: string) {
      const ok = scene.setView(name);
      hud.syncFromScene();
      return ok;
    },
    setCamera(pos: [number, number, number], target: [number, number, number]) {
      scene.setCamera(pos, target);
    },
    runCommand(cmd: string) {
      const out = scene.runCommand(cmd);
      hud.syncFromScene();
      return out;
    },
    getTerminalText() {
      return scene.getTerminalText();
    },
    reset() {
      scene.reset();
      hud.syncFromScene();
    },
  };

  window.__ONESHOT__ = bridge;
  return bridge;
}
