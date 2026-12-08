import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createSkySunDome, SkySunController } from './SkySunShader';
import { createVaporwaveTerrain, getTerrainHeight, TerrainController } from './TerrainShader';
import { CrtPreset, PixelCrtPass } from './PixelCrtPass';
import { VirtualFs } from '../terminal/VirtualFs';
import {
  executeShellCommand,
  ShellEvent,
  StyledLine,
} from '../terminal/ShellCommands';
import { TERMINAL_COLS, TerminalRenderer } from '../terminal/TerminalRenderer';
import { InputController } from '../interaction/InputController';

export type SceneMode = 'LOADING' | 'INTRO' | 'TERMINAL' | 'CV_VIEW' | 'ORBIT';
export type ViewName = 'intro_start' | 'terminal' | 'cv_view' | 'orbit';

export interface CameraPreset {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export const CAMERA_PRESETS: Record<ViewName, CameraPreset> = {
  intro_start: {
    pos: [0.0, 4.6, 38.0],
    target: [0.0, 1.05, 0.0],
    fov: 42,
  },
  terminal: {
    pos: [0.0, 0.91, 1.52],
    target: [0.0, 0.822, 0.0],
    fov: 42,
  },
  cv_view: {
    pos: [-0.85, 1.08, 1.55],
    target: [-2.3, 1.15, -0.45],
    fov: 44,
  },
  orbit: {
    pos: [-0.25, 1.68, 5.45],
    target: [-1.22, 0.96, 0.0],
    fov: 50,
  },
};

const MOBILE_TERMINAL_PRESET: CameraPreset = {
  pos: [0.0, 1.24, 3.0],
  target: [0.0, 0.68, 0.0],
  fov: 46,
};

export interface SceneStateSnapshot {
  mode: SceneMode;
  palette: string;
  crtPreset: CrtPreset;
  cwd: string;
  audioEnabled: boolean;
  helpOpen: boolean;
  cvVisible: boolean;
  lastCommand: string;
  [key: string]: unknown;
}

export interface SceneMetricsSnapshot {
  fps: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  renderWidth: number;
  renderHeight: number;
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  loadedAssets: string[];
  activeAnimations: string[];
}

export interface LoadProgressCallback {
  (progress01: number): void;
}

/**
 * Core Step 01 Vaporwave 3D scene orchestrating renderer, IBL, lighting, shaders,
 * Blender .glb hero/landmark assets, low-res CRT post-processing, and verification hooks.
 */
export class VaporwaveScene {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly cameraTarget = new THREE.Vector3(0.0, 0.78, 0.0);

  private readonly pixelPass: PixelCrtPass;
  private readonly skySun: SkySunController;
  private readonly terrain: TerrainController;
  private readonly virtualFs: VirtualFs;
  private readonly terminalRenderer: TerminalRenderer;
  private readonly inputController: InputController;
  private readonly envTarget: THREE.WebGLRenderTarget;
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;

  private readonly loadedModels: THREE.Object3D[] = [];
  private readonly loadedAssetNames: string[] = [];

  private screenMaterial: THREE.MeshBasicMaterial | null = null;
  private powerLedMaterial: THREE.MeshStandardMaterial | null = null;
  private powerLedHaloMaterial: THREE.MeshBasicMaterial | null = null;
  private keyboardRoot: THREE.Object3D | null = null;
  private keyboardRestY = 0;
  private keyboardDipOffset = 0;
  private ledKeyPulse = 0;
  private lastAmbientElapsed = 0;
  private readonly palmRoots: THREE.Object3D[] = [];
  private readonly monolithEntries: Array<{ root: THREE.Object3D; baseY: number; phase: number }> = [];

  private mode: SceneMode = 'LOADING';
  private activeView: ViewName = 'terminal';
  private customCameraActive = false;
  private deterministic = false;
  private elapsedSeconds = 0;
  private lastRafTimeMs = 0;
  private rafId: number | null = null;
  private fpsEstimate = 60;
  private disposed = false;

  private audioEnabled = false;
  private helpOpen = false;
  private palette = 'vaporwave';
  private lastCommand = 'ls';
  private stateChangeListener: (() => void) | null = null;

  private readonly handleResizeBound: () => void;
  private readonly handleContextLostBound: (e: Event) => void;
  private readonly handleContextRestoredBound: () => void;

  constructor(container: HTMLElement) {
    this.container = container;

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.setAttribute('data-engine', 'three-vaporwave');

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#F77FB2', 44, 92);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 200);
    this.applyCameraPreset('terminal');

    this.envTarget = this.buildSunsetEnvironment();
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = 0.24;

    this.setupLights();

    this.skySun = createSkySunDome();
    this.scene.add(this.skySun.mesh);

    this.terrain = createVaporwaveTerrain();
    this.scene.add(this.terrain.mesh);

    this.virtualFs = new VirtualFs();
    this.terminalRenderer = new TerminalRenderer();
    this.pixelPass = new PixelCrtPass(this.renderer, width, height);

    this.inputController = new InputController({
      canvasEl: this.renderer.domElement,
      fs: this.virtualFs,
      isTerminalActive: () => this.mode === 'TERMINAL' && !this.disposed,
      getPromptPrefix: () => this.getPromptPrefix(),
      onBufferChange: (buffer, cursorPos) => {
        this.terminalRenderer.setInputState(buffer, cursorPos);
        this.terminalRenderer.renderIfDirty();
        this.render();
      },
      onSubmit: (commandText) => {
        this.executeInteractiveCommand(commandText, false);
      },
      onInterrupt: (buffer) => {
        this.terminalRenderer.echoCommandLine(this.getPromptPrefix(), `${buffer}^C`);
        this.terminalRenderer.setInputState('', 0);
        this.terminalRenderer.renderIfDirty();
        this.render();
      },
      onClearScreen: () => {
        this.terminalRenderer.clearScreen();
        this.terminalRenderer.renderIfDirty();
        this.render();
      },
      onScroll: (deltaLines) => {
        this.terminalRenderer.scrollLines(deltaLines);
        this.terminalRenderer.renderIfDirty();
        this.render();
      },
      onPrintCandidates: (lines: StyledLine[]) => {
        this.terminalRenderer.appendLines(lines);
        this.terminalRenderer.renderIfDirty();
        this.render();
      },
      onKeystrokeFeedback: () => {
        this.triggerKeyFeedback();
      },
    });

    this.handleResizeBound = () => this.onResize();
    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
      this.stopLoop();
    };
    this.handleContextRestoredBound = () => {
      if (!this.disposed) {
        this.startLoop();
      }
    };

    window.addEventListener('resize', this.handleResizeBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestoredBound);
  }

  private buildSunsetEnvironment(): THREE.WebGLRenderTarget {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(20, 24, 16);
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          float y = vDir.y;
          vec3 skyTop = vec3(0.96, 0.88, 0.86);
          vec3 skyHorizon = vec3(0.98, 0.90, 0.88);
          vec3 groundCol = vec3(0.45, 0.30, 0.68);
          vec3 col = y >= 0.0
            ? mix(skyHorizon, skyTop, smoothstep(0.0, 0.65, y))
            : mix(skyHorizon, groundCol, smoothstep(0.0, -0.35, y));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const envMesh = new THREE.Mesh(envGeo, envMat);
    envScene.add(envMesh);

    const target = pmrem.fromScene(envScene, 0.04);

    envGeo.dispose();
    envMat.dispose();
    pmrem.dispose();

    return target;
  }

  private setupLights(): void {
    this.hemiLight = new THREE.HemisphereLight('#FFDCEB', '#8E63C8', 1.02);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#FFE2C8', 1.92);
    this.keyLight.position.set(5.5, 9.2, 6.2);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1.0;
    this.keyLight.shadow.camera.far = 26.0;
    this.keyLight.shadow.camera.left = -4.0;
    this.keyLight.shadow.camera.right = 4.0;
    this.keyLight.shadow.camera.top = 4.0;
    this.keyLight.shadow.camera.bottom = -4.0;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#9B7BFF', 0.58);
    this.rimLight.position.set(-6.0, 5.5, -6.5);
    this.scene.add(this.rimLight);
  }

  private applyWorkstationMaterialTuning(mat: THREE.Material): void {
    if (!(mat instanceof THREE.MeshStandardMaterial)) return;
    switch (mat.name) {
      case 'Mat_CRT_Body':
        mat.color.set('#C6C1B8');
        break;
      case 'Mat_CRT_Shaded':
        mat.color.set('#ABA69E');
        break;
      case 'Mat_Pedestal':
        mat.color.set('#9580E8');
        break;
      case 'Mat_KeycapLight':
        mat.color.set('#E4DFD4');
        break;
      case 'Mat_KeycapMod':
        mat.color.set('#8C877E');
        break;
      default:
        break;
    }
  }

  private attachPowerLedHalo(workstation: THREE.Object3D): void {
    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 32;
    haloCanvas.height = 32;
    const ctx = haloCanvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
      grad.addColorStop(0, 'rgba(72, 255, 178, 0.95)');
      grad.addColorStop(0.4, 'rgba(0, 232, 138, 0.55)');
      grad.addColorStop(1, 'rgba(0, 232, 138, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 32, 32);
    }

    const haloTex = new THREE.CanvasTexture(haloCanvas);
    haloTex.colorSpace = THREE.SRGBColorSpace;

    this.powerLedHaloMaterial = new THREE.MeshBasicMaterial({
      map: haloTex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    const haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.044, 0.044), this.powerLedHaloMaterial);
    haloMesh.name = 'PowerLED_Halo';
    haloMesh.position.set(0.34, 0.577, 0.1355);
    haloMesh.castShadow = false;
    haloMesh.receiveShadow = false;
    workstation.add(haloMesh);
  }

  private attachKeyboardKeywellRecess(workstation: THREE.Object3D): void {
    const deckSlope = 0.1101;
    const tiltX = -Math.PI / 2 + Math.atan(deckSlope);
    // Exact top surface of Mat_KeyboardBody at z=0.2262 is y=0.3772; place recess +0.0016m above it
    const deckYAt = (z: number): number => 0.3772 - deckSlope * (z - 0.2262) + 0.0016;

    const keywellMat = new THREE.MeshStandardMaterial({
      color: '#4A4640',
      roughness: 0.85,
      metalness: 0.0,
    });

    // Main/nav/numpad keywell recess under rows 2..5 (leaving top-right LED strip unobstructed)
    const mainWell = new THREE.Mesh(new THREE.PlaneGeometry(0.592, 0.12), keywellMat);
    mainWell.name = 'KeywellRecess_Main';
    mainWell.position.set(-0.0005, deckYAt(0.282), 0.282);
    mainWell.rotation.x = tiltX;
    mainWell.castShadow = false;
    mainWell.receiveShadow = true;
    workstation.add(mainWell);

    // Back function/number row keywell recess (stops left of the LED block at x = 0.201)
    const backWell = new THREE.Mesh(new THREE.PlaneGeometry(0.471, 0.025), keywellMat);
    backWell.name = 'KeywellRecess_Back';
    backWell.position.set(-0.0605, deckYAt(0.2015), 0.2015);
    backWell.rotation.x = tiltX;
    backWell.castShadow = false;
    backWell.receiveShadow = true;
    workstation.add(backWell);
  }

  /**
   * Loads retro_workstation.glb, vaporwave_palm.glb, and floating_monolith.glb.
   */
  public async loadAssets(onProgress?: LoadProgressCallback): Promise<void> {
    const loader = new GLTFLoader();
    const base = import.meta.env.BASE_URL;

    const specs = [
      { id: 'retro_workstation', url: `${base}assets/models/retro_workstation.glb` },
      { id: 'vaporwave_palm', url: `${base}assets/models/vaporwave_palm.glb` },
      { id: 'floating_monolith', url: `${base}assets/models/floating_monolith.glb` },
    ];

    let completed = 0;
    const report = (): void => {
      completed += 1;
      onProgress?.(completed / specs.length);
    };

    const [workstationGltf, palmGltf, monolithGltf] = await Promise.all(
      specs.map(async (spec) => {
        const gltf = await loader.loadAsync(spec.url);
        this.loadedAssetNames.push(spec.id);
        report();
        return gltf;
      })
    );

    // 1. Primary Hero Subject: retro_workstation.glb at origin facing +Z
    const workstation = workstationGltf.scene;
    workstation.name = 'RetroWorkstation';
    workstation.position.set(0, 0, 0);
    workstation.traverse((obj) => {
      if (obj.name === 'MechanicalKeyboard') {
        this.keyboardRoot = obj;
        this.keyboardRestY = obj.position.y;
      }
      if (!(obj instanceof THREE.Mesh)) return;

      if (obj.name === 'ScreenSurface') {
        obj.castShadow = false;
        obj.receiveShadow = false;
        const oldMat = obj.material;
        if (Array.isArray(oldMat)) {
          oldMat.forEach((m) => m.dispose());
        } else if (oldMat) {
          oldMat.dispose();
        }
        this.terminalRenderer.texture.anisotropy = Math.min(
          4,
          this.renderer.capabilities.getMaxAnisotropy()
        );
        this.screenMaterial = new THREE.MeshBasicMaterial({
          map: this.terminalRenderer.texture,
        });
        obj.material = this.screenMaterial;
        return;
      }

      obj.castShadow = true;
      obj.receiveShadow = true;

      if (Array.isArray(obj.material)) {
        for (const m of obj.material) {
          this.applyWorkstationMaterialTuning(m);
        }
      } else if (obj.material) {
        this.applyWorkstationMaterialTuning(obj.material);
      }

      if (obj.name === 'PowerLED' && obj.material instanceof THREE.MeshStandardMaterial) {
        this.powerLedMaterial = obj.material;
        this.powerLedMaterial.color.set('#021A0D');
        this.powerLedMaterial.emissive.set('#00FF98');
        this.powerLedMaterial.emissiveIntensity = 1.45;
        this.powerLedMaterial.roughness = 0.2;
        this.powerLedMaterial.toneMapped = false;
      }
    });
    this.attachPowerLedHalo(workstation);
    this.attachKeyboardKeywellRecess(workstation);
    this.scene.add(workstation);
    this.loadedModels.push(workstation);

    // 2. Single Hero Palm on left rolling green-teal ridge (framed in terminal, orbit, cv_view, intro_start)
    const palmMain = palmGltf.scene;
    palmMain.name = 'VaporwavePalm_Main';
    const palmMainX = -22.5;
    const palmMainZ = -40.0;
    palmMain.position.set(palmMainX, getTerrainHeight(palmMainX, palmMainZ), palmMainZ);
    palmMain.scale.setScalar(0.85);
    palmMain.rotation.y = 0.35;
    palmMain.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    this.scene.add(palmMain);
    this.loadedModels.push(palmMain);
    this.palmRoots.push(palmMain);

    // 3. Single Floating Octahedron Monolith (framed in orbit, cv_view, intro_start; off-screen in terminal)
    const monolithMain = monolithGltf.scene;
    monolithMain.name = 'FloatingMonolith_Main';
    const monoX = -8.4;
    const monoZ = -3.2;
    const monoY = Math.max(3.75, getTerrainHeight(monoX, monoZ) + 2.22);
    monolithMain.position.set(monoX, monoY, monoZ);
    monolithMain.scale.setScalar(0.8);
    monolithMain.rotation.y = 0.45;
    monolithMain.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = false;
      obj.receiveShadow = false;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!(m instanceof THREE.MeshStandardMaterial)) continue;
        if (m.name === 'Mat_Monolith_Upper') {
          m.color.set('#7A60B8');
          m.roughness = 0.56;
        } else if (m.name === 'Mat_Monolith_Lower') {
          m.color.set('#5C4298');
          m.roughness = 0.52;
          m.emissive.set('#221445');
          m.emissiveIntensity = 0.28;
        }
      }
    });
    this.scene.add(monolithMain);
    this.loadedModels.push(monolithMain);
    this.monolithEntries.push({ root: monolithMain, baseY: monoY, phase: 0.0 });

    this.mode = 'TERMINAL';
    this.applyCameraPreset('terminal');
    this.updateAmbient(0);
    this.render();
    this.inputController.focus();
    this.startLoop();
  }

  private getPromptPrefix(): string {
    return `johan@lindell:${this.virtualFs.getDisplayCwd()}$ `;
  }

  public setOnStateChange(listener: (() => void) | null): void {
    this.stateChangeListener = listener;
  }

  public triggerKeyFeedback(): void {
    this.keyboardDipOffset = 0.004;
    this.ledKeyPulse = 0.55;
  }

  private handleShellEvent(event: ShellEvent): void {
    if (event.type === 'clear') {
      this.terminalRenderer.clearScreen();
    } else if (event.type === 'mode_change' && event.mode === 'ORBIT') {
      this.setView('orbit');
    } else if (event.type === 'open_url') {
      try {
        window.open(event.url, '_blank', 'noopener,noreferrer');
      } catch {
        // Ignore popup restrictions
      }
    }

    window.dispatchEvent(new CustomEvent('lindell:shell-event', { detail: event }));
    this.stateChangeListener?.();
  }

  private executeInteractiveCommand(rawCommand: string, pushToHistory: boolean): string {
    const promptBefore = this.getPromptPrefix();
    const trimmed = rawCommand.trim();

    if (pushToHistory && trimmed) {
      this.inputController.pushHistory(trimmed);
    }
    if (trimmed) {
      this.lastCommand = trimmed;
    }

    this.terminalRenderer.echoCommandLine(promptBefore, rawCommand);

    let resultPlainText = '';
    if (trimmed) {
      const result = executeShellCommand(rawCommand, {
        fs: this.virtualFs,
        history: this.inputController.getHistory(),
        palette: this.palette,
        crtPreset: this.pixelPass.getPreset(),
        columns: TERMINAL_COLS,
        emitEvent: (ev) => this.handleShellEvent(ev),
      });
      resultPlainText = result.plainText;
      if (!result.cleared && result.lines.length > 0) {
        this.terminalRenderer.appendLines(result.lines);
      }
    }

    this.terminalRenderer.setPromptPrefix(this.getPromptPrefix());
    this.terminalRenderer.setInputState('', 0);
    this.terminalRenderer.renderIfDirty();
    this.render();
    return resultPlainText;
  }

  public runCommand(cmd: string): string {
    return this.executeInteractiveCommand(cmd, true);
  }

  public getTerminalText(): string {
    return this.terminalRenderer.getBufferText();
  }

  private updateAmbient(elapsed: number): void {
    const dt = Math.max(0, elapsed - this.lastAmbientElapsed);
    this.lastAmbientElapsed = elapsed;

    if (dt > 0) {
      this.keyboardDipOffset *= Math.exp(-dt * 28);
      if (this.keyboardDipOffset < 0.00005) this.keyboardDipOffset = 0;

      this.ledKeyPulse *= Math.exp(-dt * 18);
      if (this.ledKeyPulse < 0.005) this.ledKeyPulse = 0;
    }

    if (this.keyboardRoot) {
      this.keyboardRoot.position.y = this.keyboardRestY - this.keyboardDipOffset;
    }

    this.skySun.update(elapsed);
    this.terminalRenderer.update(elapsed);

    // Sync all idle oscillators to exact integer harmonics of a 3.0s loop (2*PI / 3.0)
    const loopOmega = (2 * Math.PI) / 3.0;

    if (this.powerLedMaterial) {
      this.powerLedMaterial.emissiveIntensity =
        1.45 + Math.sin(elapsed * loopOmega * 2.0) * 0.35 + this.ledKeyPulse;
    }
    if (this.powerLedHaloMaterial) {
      this.powerLedHaloMaterial.opacity = Math.min(
        1.0,
        0.85 + Math.sin(elapsed * loopOmega * 2.0) * 0.15 + this.ledKeyPulse * 0.25
      );
    }
    for (let i = 0; i < this.palmRoots.length; i++) {
      this.palmRoots[i].rotation.z = Math.sin(elapsed * loopOmega + i * 0.9) * 0.055;
    }
    for (const entry of this.monolithEntries) {
      entry.root.position.y = entry.baseY + Math.sin(elapsed * loopOmega + entry.phase) * 0.28;
      // 4-fold symmetric octahedron completes an exact pi-radian (half-turn) rotation in 3.0s
      entry.root.rotation.y = entry.phase + elapsed * (Math.PI / 3.0);
    }
  }

  public startLoop(): void {
    if (this.rafId !== null || this.disposed) return;
    this.lastRafTimeMs = performance.now();

    const tick = (nowMs: number): void => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      const rawDt = Math.max(0, (nowMs - this.lastRafTimeMs) / 1000);
      this.lastRafTimeMs = nowMs;
      if (rawDt > 0.0005) {
        const instantFps = 1 / rawDt;
        this.fpsEstimate = this.fpsEstimate * 0.9 + instantFps * 0.1;
      }

      if (!this.deterministic) {
        const clampedDt = Math.min(rawDt, 0.1);
        this.elapsedSeconds += clampedDt;
        this.updateAmbient(this.elapsedSeconds);
        this.render();
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public setDeterministic(enabled: boolean): void {
    this.deterministic = enabled;
    if (enabled) {
      this.updateAmbient(this.elapsedSeconds);
      this.render();
    }
  }

  public step(dtSeconds: number): void {
    const dt = Math.max(0, dtSeconds);
    this.elapsedSeconds += dt;
    this.updateAmbient(this.elapsedSeconds);
    this.render();
  }

  public render(): void {
    if (this.disposed) return;
    this.pixelPass.render(this.scene, this.camera);
  }

  public getViews(): ViewName[] {
    return ['intro_start', 'terminal', 'cv_view', 'orbit'];
  }

  public applyCameraPreset(viewName: ViewName): void {
    this.activeView = viewName;
    this.customCameraActive = false;
    const isPortraitTerminal = viewName === 'terminal' && this.camera.aspect < 0.85;
    const preset = isPortraitTerminal ? MOBILE_TERMINAL_PRESET : CAMERA_PRESETS[viewName];
    this.camera.fov = preset.fov;
    this.camera.position.set(preset.pos[0], preset.pos[1], preset.pos[2]);
    this.cameraTarget.set(preset.target[0], preset.target[1], preset.target[2]);
    this.camera.lookAt(this.cameraTarget);
    this.camera.updateProjectionMatrix();
  }

  public setView(name: string): boolean {
    if (!(name in CAMERA_PRESETS)) {
      return false;
    }
    const viewName = name as ViewName;
    this.applyCameraPreset(viewName);
    if (viewName === 'intro_start') {
      this.mode = 'INTRO';
    } else if (viewName === 'cv_view') {
      this.mode = 'CV_VIEW';
    } else if (viewName === 'orbit') {
      this.mode = 'ORBIT';
    } else {
      this.mode = 'TERMINAL';
      this.inputController.focus();
    }
    this.render();
    return true;
  }

  public setCamera(pos: [number, number, number], target: [number, number, number]): void {
    this.customCameraActive = true;
    this.camera.position.set(pos[0], pos[1], pos[2]);
    this.cameraTarget.set(target[0], target[1], target[2]);
    this.camera.lookAt(this.cameraTarget);
    this.camera.updateMatrixWorld();
    this.render();
  }

  public setAudioEnabled(enabled: boolean): void {
    this.audioEnabled = enabled;
  }

  public setHelpOpen(open: boolean): void {
    this.helpOpen = open;
  }

  public reset(): void {
    this.elapsedSeconds = 0;
    this.lastAmbientElapsed = 0;
    this.keyboardDipOffset = 0;
    this.ledKeyPulse = 0;
    if (this.keyboardRoot) {
      this.keyboardRoot.position.y = this.keyboardRestY;
    }
    this.virtualFs.reset();
    this.lastCommand = 'ls';
    this.inputController.reset();
    this.terminalRenderer.reset();
    this.applyCameraPreset('terminal');
    this.mode = 'TERMINAL';
    this.helpOpen = false;
    this.updateAmbient(0);
    this.render();
  }

  public getState(): SceneStateSnapshot {
    return {
      mode: this.mode,
      palette: this.palette,
      crtPreset: this.pixelPass.getPreset(),
      cwd: this.virtualFs.getCwd(),
      audioEnabled: this.audioEnabled,
      helpOpen: this.helpOpen,
      cvVisible: false,
      lastCommand: this.lastCommand,
    };
  }

  public getMetrics(): SceneMetricsSnapshot {
    const res = this.pixelPass.getResolution();
    const info = this.renderer.info;
    return {
      fps: Math.round(this.fpsEstimate),
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs ? info.programs.length : 0,
      renderWidth: res.width,
      renderHeight: res.height,
      cameraPosition: [
        Number(this.camera.position.x.toFixed(4)),
        Number(this.camera.position.y.toFixed(4)),
        Number(this.camera.position.z.toFixed(4)),
      ],
      cameraTarget: [
        Number(this.cameraTarget.x.toFixed(4)),
        Number(this.cameraTarget.y.toFixed(4)),
        Number(this.cameraTarget.z.toFixed(4)),
      ],
      loadedAssets: [...this.loadedAssetNames],
      activeAnimations: [
        'power_led_pulse',
        'palm_sway',
        'monolith_hover',
        'cursor_blink',
      ],
    };
  }

  private onResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.camera.aspect = width / height;
    if (!this.customCameraActive) {
      this.applyCameraPreset(this.activeView);
    } else {
      this.camera.updateProjectionMatrix();
    }

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.pixelPass.setSize(width, height);
    this.render();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.stopLoop();
    window.removeEventListener('resize', this.handleResizeBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    for (const model of this.loadedModels) {
      model.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (!disposedGeos.has(obj.geometry)) {
            disposedGeos.add(obj.geometry);
            obj.geometry.dispose();
          }
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (!mat || disposedMats.has(mat)) continue;
            disposedMats.add(mat);
            for (const value of Object.values(mat)) {
              if (value instanceof THREE.Texture) {
                value.dispose();
              }
            }
            mat.dispose();
          }
        }
      });
      this.scene.remove(model);
    }
    this.loadedModels.length = 0;

    this.inputController.dispose();
    this.skySun.dispose();
    this.terrain.dispose();
    this.terminalRenderer.dispose();
    this.pixelPass.dispose();
    this.envTarget.dispose();
    this.keyLight.dispose();
    this.hemiLight.dispose();
    this.rimLight.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
