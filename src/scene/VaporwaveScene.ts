import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createSkySunDome, SkySunController } from './SkySunShader';
import {
  createVaporwaveTerrain,
  getTerrainHeight,
  getTerrainWaveHeight,
  TerrainController,
} from './TerrainShader';
import { CrtPreset, PixelCrtPass } from './PixelCrtPass';
import {
  CAMERA_PRESETS,
  CameraPreset,
  CameraPresetName,
  CameraRig,
  SceneMode,
  ViewName,
} from './CameraRig';
import { FloatingCvView } from './FloatingCvView';
import { FloatingProjectsView } from './FloatingProjectsView';
import { ProjectCardId } from '../terminal/PortfolioContent';
import { VirtualFs } from '../terminal/VirtualFs';
import {
  executeShellCommand,
  ShellEvent,
  StyledLine,
  TerminalClickAction,
} from '../terminal/ShellCommands';
import {
  screenUvToCanvasPoint,
  TERMINAL_CANVAS_H,
  TERMINAL_CANVAS_W,
  TERMINAL_COLS,
  TerminalRenderer,
  VisibleTerminalItem,
} from '../terminal/TerminalRenderer';
import { CameraFeedController, CamFilterMode } from '../terminal/CameraFeedController';
import { InputController } from '../interaction/InputController';
import { RaycastController } from '../interaction/RaycastController';
import { TouchOrbitGesture } from '../interaction/TouchOrbitGesture';
import { isPaletteName, PaletteController } from './Palettes';
import { prefersReducedMotion } from './motionPreference';
import { VaporwaveAudio } from '../audio/VaporwaveAudio';
import { SecretsTrapController, SecretsTrapPhase } from './SecretsTrapController';
import { SpeakerDialController, SpeakerLedState } from './SpeakerDialController';
import {
  CharacterPeekController,
  CharacterPeekPhase,
  CharacterPeekScreenBounds,
} from './CharacterPeekController';
import {
  isWorldDevicePath,
  WorldDevicesController,
  WorldDevicesSnapshot,
} from './WorldDevices';

export {
  CAMERA_PRESETS,
  type CameraPreset,
  type CameraPresetName,
  type SceneMode,
  type ViewName,
};

export interface SceneStateSnapshot {
  mode: SceneMode;
  palette: string;
  crtPreset: CrtPreset;
  cwd: string;
  audioEnabled: boolean;
  helpOpen: boolean;
  speakerDialAngleDeg: number;
  speakerLedState: SpeakerLedState;
  speakerDialTransitioning: boolean;
  cvVisible: boolean;
  projectsVisible: boolean;
  barcodeClockText: string;
  lastCommand: string;
  terminalScrollOffset: number;
  orbitDragPeek: number;
  mobileVirtualKeyboardActive: boolean;
  secretsTrapPhase: SecretsTrapPhase;
  secretsTrapTime: number;
  characterAvatarLoaded: boolean;
  characterPeekPhase: CharacterPeekPhase;
  characterPeekVisible: boolean;
  characterPeekProgress: number;
  characterPeekScreenBounds: CharacterPeekScreenBounds | null;
  dev: WorldDevicesSnapshot;
  cameraAvailable: boolean;
  camActive: boolean;
  camFilter: CamFilterMode;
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

function isObjectOrChildNamed(obj: THREE.Object3D, name: string): boolean {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    if (curr.name === name) return true;
    curr = curr.parent;
  }
  return false;
}

/**
 * Core Vaporwave 3D scene orchestrating renderer, IBL, lighting, shaders,
 * Blender .glb hero/landmark assets, low-res CRT post-processing, CameraRig state machine,
 * FloatingCvView CSS3D overlay, RaycastController, and verification hooks.
 */
export class VaporwaveScene {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly cameraRig: CameraRig;
  private readonly floatingCvView: FloatingCvView;
  private readonly floatingProjectsView: FloatingProjectsView;
  private readonly raycastController: RaycastController;
  private readonly touchOrbitGesture: TouchOrbitGesture;

  private readonly pixelPass: PixelCrtPass;
  private readonly skySun: SkySunController;
  private readonly terrain: TerrainController;
  private readonly paletteController: PaletteController;
  private readonly audio: VaporwaveAudio;
  private readonly secretsTrap: SecretsTrapController;
  private readonly worldDevices = new WorldDevicesController();
  private readonly virtualFs: VirtualFs;
  private readonly terminalRenderer: TerminalRenderer;
  private readonly cameraFeed: CameraFeedController;
  private readonly inputController: InputController;
  private readonly envTarget: THREE.WebGLRenderTarget;
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;

  private readonly gltfLoader = new GLTFLoader();
  private readonly loadedModels: THREE.Object3D[] = [];
  private readonly loadedAssetNames: string[] = [];
  private secretsGuardianLoaded = false;
  private secretsGuardianLoadPromise: Promise<void> | null = null;
  private readonly characterPeek = new CharacterPeekController();
  private characterAvatarLoaded = false;
  private characterAvatarLoadPromise: Promise<void> | null = null;
  private readonly crtHitTargets: THREE.Object3D[] = [];
  private readonly keyboardHitTargets: THREE.Object3D[] = [];
  private readonly speakerHitTargets: THREE.Object3D[] = [];
  private screenHitTarget: THREE.Mesh | null = null;
  private speakerDial: SpeakerDialController | null = null;
  private speakerRoot: THREE.Object3D | null = null;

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

  private deterministic = false;
  private elapsedSeconds = 0;
  private lastRafTimeMs = 0;
  private rafId: number | null = null;
  private fpsEstimate = 60;
  private disposed = false;

  private audioEnabled = false;
  private palette = 'vaporwave';
  private lastCommand = 'ls';
  private stateChangeListener: (() => void) | null = null;
  private visibleItemsChangeListener: (() => void) | null = null;
  private terminalOutputListener: ((text: string) => void) | null = null;
  private emptyTabHandler: ((reverse: boolean) => boolean) | null = null;

  private readonly handleResizeBound: () => void;
  private readonly handleEscapeKeyBound: (e: KeyboardEvent) => void;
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
    this.renderer.domElement.setAttribute('aria-hidden', 'true');

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#F78FBD', 43, 86);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 200);
    this.characterPeek.setViewportAspect(width / height);

    this.cameraRig = new CameraRig({
      camera: this.camera,
      domElement: this.renderer.domElement,
      onModeChanged: (nextMode) => {
        if (nextMode === 'TERMINAL') {
          this.raycastController?.resetCursor();
          this.inputController?.setAriaHidden(false);
          this.inputController?.focus();
        } else {
          this.inputController?.setAriaHidden(true);
          this.inputController?.blur();
          this.terminalRenderer?.setFocusedItemId(null);
          if (nextMode !== 'ORBIT') {
            this.raycastController?.resetCursor();
          }
        }
        this.inputController?.syncVirtualKeyboardState();
        this.stateChangeListener?.();
      },
    });
    this.cameraRig.snapToView('intro_start');

    this.floatingCvView = new FloatingCvView({
      width,
      height,
      onClose: () => {
        this.closeCvView();
      },
    });

    this.floatingProjectsView = new FloatingProjectsView({
      width,
      height,
      onClose: () => {
        this.closeProjectsView();
      },
      onCardHover: () => {
        this.playUiTick();
      },
      onCardClick: () => {
        this.playUiTick();
      },
    });

    this.raycastController = new RaycastController({
      canvasEl: this.renderer.domElement,
      camera: this.camera,
      getHitTargets: () => this.crtHitTargets,
      getScreenTarget: () => this.screenHitTarget,
      getKeyboardHitTargets: () => this.keyboardHitTargets,
      getSpeakerHitTargets: () => this.speakerHitTargets,
      isOrbitMode: () => this.cameraRig.getMode() === 'ORBIT' && !this.cameraRig.isTransitioning(),
      isTerminalMode: () =>
        this.cameraRig.getMode() === 'TERMINAL' && !this.cameraRig.isTransitioning() && !this.disposed,
      onMonitorClick: () => {
        this.returnToTerminal();
      },
      onOrbitKeyboardClick: (isTouch) => {
        this.returnToTerminal();
        this.triggerKeyFeedback(false);
        if (isTouch) {
          this.inputController.openOnscreenKeyboard(true);
        }
      },
      onScreenHover: (u, v) => this.handleScreenHover(u, v),
      onScreenHoverLeave: () => this.handleScreenHoverLeave(),
      onScreenClick: (u, v, isTouch) => this.handleScreenClick(u, v, isTouch),
      onKeyboardClick: (isTouch) => this.handleKeyboardClick(isTouch),
      onSpeakerHoverChange: (hovered) => {
        this.speakerDial?.setHovered(hovered);
        this.render();
      },
      onSpeakerClick: (isTouch) => this.handleSpeakerClick(isTouch),
      onBackgroundClick: (isTouch) => this.handleBackgroundClick(isTouch),
    });

    this.touchOrbitGesture = new TouchOrbitGesture({
      canvasEl: this.renderer.domElement,
      isTerminalMode: () =>
        this.cameraRig.getMode() === 'TERMINAL' && !this.cameraRig.isTransitioning() && !this.disposed,
      isOrbitMode: () =>
        this.cameraRig.getMode() === 'ORBIT' && !this.cameraRig.isTransitioning() && !this.disposed,
      getOrbitDistance: () => this.cameraRig.getOrbitDistance(),
      onDragPeek: (progress01, yawSign) => {
        this.cameraRig.setOrbitDragPeek(progress01, yawSign);
        this.render();
      },
      onCancelPeek: () => {
        this.cameraRig.releaseOrbitDragPeek();
        this.render();
      },
      onSnapToOrbit: (yawSign) => {
        this.enterOrbitModeFromGesture(yawSign);
      },
      onSnapToTerminal: () => {
        this.returnToTerminal();
      },
    });

    this.envTarget = this.buildSunsetEnvironment();
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = 0.24;

    this.setupLights();

    this.skySun = createSkySunDome();
    this.scene.add(this.skySun.mesh);

    this.terrain = createVaporwaveTerrain();
    this.scene.add(this.terrain.mesh);

    this.paletteController = new PaletteController(
      {
        applySky: (colors) => this.skySun.applyPalette(colors),
        applyTerrain: (colors) => this.terrain.applyPalette(colors),
        scene: this.scene,
        hemiLight: this.hemiLight,
        keyLight: this.keyLight,
        rimLight: this.rimLight,
      },
      'vaporwave'
    );

    this.audio = new VaporwaveAudio();
    this.secretsTrap = new SecretsTrapController({
      onComplete: () => this.onSecretsTrapComplete(),
      onBlink: () => this.audio.triggerOminousBlinkTick(),
      onMouthSwell: () => this.audio.triggerOminousMouthSwell(),
      onChomp: () => this.audio.triggerOminousChomp(),
    });

    this.virtualFs = new VirtualFs();
    this.terminalRenderer = new TerminalRenderer();
    this.cameraFeed = new CameraFeedController(() => {
      this.stateChangeListener?.();
    });
    this.terminalRenderer.setOnVisibleItemsChange(() => {
      this.visibleItemsChangeListener?.();
    });
    this.pixelPass = new PixelCrtPass(this.renderer, width, height);
    this.pixelPass.setVoidOverlay(
      this.secretsTrap.voidScene,
      this.secretsTrap.voidCamera,
      () => this.secretsTrap.isVoidOverlayActive()
    );

    this.inputController = new InputController({
      canvasEl: this.renderer.domElement,
      fs: this.virtualFs,
      isTerminalActive: () => this.cameraRig.getMode() === 'TERMINAL' && !this.disposed,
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
        this.terminalRenderer.echoCommandLine(this.getPromptPrefix(), `${buffer}^C`, true);
        this.terminalRenderer.setInputState('', 0);
        this.terminalRenderer.renderIfDirty();
        this.terminalOutputListener?.('Command cancelled');
        this.render();
      },
      onClearScreen: () => {
        this.terminalRenderer.clearScreen();
        this.terminalRenderer.renderIfDirty();
        this.terminalOutputListener?.('Terminal cleared');
        this.render();
      },
      onScroll: (deltaLines) => {
        const scrolled = this.terminalRenderer.scrollLines(deltaLines);
        if (scrolled) {
          this.terminalRenderer.renderIfDirty();
          this.render();
        }
        return scrolled;
      },
      onPrintCandidates: (lines: StyledLine[]) => {
        this.terminalRenderer.appendLines(lines);
        this.terminalRenderer.renderIfDirty();
        this.render();
      },
      onKeystrokeFeedback: (isSubmit?: boolean) => {
        this.triggerKeyFeedback(isSubmit);
      },
      onEmptyTab: (reverse: boolean) => {
        return this.emptyTabHandler?.(reverse) ?? false;
      },
      isCameraAvailable: () => this.cameraFeed.isAvailable(),
      isInteractiveOverlayActive: () => this.cameraFeed.isActive(),
      onInteractiveKey: (e: KeyboardEvent) => this.handleCameraFeedKey(e),
      isTouchGestureClaimed: () => this.touchOrbitGesture.isClaimingTouch(),
      isPointerOverScreen: (clientX, clientY) =>
        this.raycastController.isPointOverScreen(clientX, clientY),
      onWheelZoomOut: () => {
        if (
          this.disposed ||
          this.cameraRig.getMode() !== 'TERMINAL' ||
          this.cameraRig.isTransitioning()
        ) {
          return;
        }
        this.enterOrbitMode();
      },
      onVirtualKeyboardActiveChange: (active) => {
        this.cameraRig.setMobileKeyboardActive(active);
        this.render();
        this.stateChangeListener?.();
      },
    });

    this.handleResizeBound = () => this.onResize();
    this.handleEscapeKeyBound = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || this.disposed) return;
      const mode = this.cameraRig.getMode();
      if (mode === 'SECRETS_TRAP') {
        e.preventDefault();
        this.abortSecretsTrap();
        return;
      }
      if (
        document.activeElement instanceof HTMLElement &&
        (document.activeElement.classList.contains('terminal-a11y-item') ||
          document.activeElement.id === 'speaker-a11y-toggle')
      ) {
        e.preventDefault();
        document.activeElement.blur();
        this.setFocusedTerminalItem(null);
        if (mode === 'TERMINAL') {
          this.inputController.focus();
        }
        return;
      }
      if (mode === 'CV_VIEW') {
        e.preventDefault();
        this.closeCvView();
      } else if (mode === 'PROJECTS_VIEW') {
        e.preventDefault();
        this.closeProjectsView();
      } else if (mode === 'ORBIT') {
        e.preventDefault();
        this.returnToTerminal();
      } else if (mode === 'TERMINAL' && this.cameraFeed.isActive()) {
        e.preventDefault();
        this.stopCameraFeed(true);
      }
    };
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
    window.addEventListener('keydown', this.handleEscapeKeyBound);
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
    this.hemiLight = new THREE.HemisphereLight('#FFDCEB', '#583896', 0.8);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#FFE4CC', 2.22);
    this.keyLight.position.set(4.5, 13.5, 4.2);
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

    const kbParent = this.keyboardRoot ?? workstation;
    // Main/nav/numpad keywell recess under rows 2..5 (leaving top-right LED strip unobstructed)
    const mainWell = new THREE.Mesh(new THREE.PlaneGeometry(0.592, 0.12), keywellMat);
    mainWell.name = 'KeywellRecess_Main';
    mainWell.position.set(-0.0005, deckYAt(0.282), 0.282);
    mainWell.rotation.x = tiltX;
    mainWell.castShadow = false;
    mainWell.receiveShadow = true;
    kbParent.add(mainWell);
    this.keyboardHitTargets.push(mainWell);

    // Back function/number row keywell recess (stops left of the LED block at x = 0.201)
    const backWell = new THREE.Mesh(new THREE.PlaneGeometry(0.471, 0.025), keywellMat);
    backWell.name = 'KeywellRecess_Back';
    backWell.position.set(-0.0605, deckYAt(0.2015), 0.2015);
    backWell.rotation.x = tiltX;
    backWell.castShadow = false;
    backWell.receiveShadow = true;
    kbParent.add(backWell);
    this.keyboardHitTargets.push(backWell);
  }

  /**
   * Loads startup scene models (`retro_workstation.glb`, `vaporwave_palm.glb`,
   * `floating_monolith.glb`, and `retro_speaker.glb`), then launches the
   * far-horizon 1.35s swoop-in (`INTRO` -> `TERMINAL`).
   * `secrets_guardian.glb` is lazy-loaded on demand when the secrets trap triggers.
   */
  public async loadAssets(onProgress?: LoadProgressCallback): Promise<void> {
    const base = import.meta.env.BASE_URL;

    const specs = [
      { id: 'retro_workstation', url: `${base}assets/models/retro_workstation.glb` },
      { id: 'vaporwave_palm', url: `${base}assets/models/vaporwave_palm.glb` },
      { id: 'floating_monolith', url: `${base}assets/models/floating_monolith.glb` },
      { id: 'retro_speaker', url: `${base}assets/models/retro_speaker.glb` },
    ];

    let completed = 0;
    const report = (): void => {
      completed += 1;
      onProgress?.(completed / specs.length);
    };

    const [workstationGltf, palmGltf, monolithGltf, speakerGltf] = await Promise.all(
      specs.map(async (spec) => {
        const gltf = await this.gltfLoader.loadAsync(spec.url);
        this.loadedAssetNames.push(spec.id);
        report();
        return gltf;
      })
    );

    // 1. Primary Hero Subject: retro_workstation.glb at origin facing +Z
    const workstation = workstationGltf.scene;
    workstation.name = 'RetroWorkstation';
    workstation.position.set(0, 0, 0);
    let screenMesh: THREE.Mesh | null = null;
    const screenOccluders: THREE.Mesh[] = [];
    workstation.traverse((obj) => {
      if (obj.name === 'MechanicalKeyboard') {
        this.keyboardRoot = obj;
        this.keyboardRestY = obj.position.y;
      }
      if (!(obj instanceof THREE.Mesh)) return;

      if (obj.name === 'ScreenSurface' || isObjectOrChildNamed(obj, 'CRT_MonitorBody')) {
        this.crtHitTargets.push(obj);
      }
      if (isObjectOrChildNamed(obj, 'MechanicalKeyboard')) {
        this.keyboardHitTargets.push(obj);
      }

      if (obj.name === 'ScreenSurface') {
        screenMesh = obj;
        this.screenHitTarget = obj;
        obj.castShadow = false;
        obj.receiveShadow = false;
        const oldMat = obj.material;
        if (Array.isArray(oldMat)) {
          oldMat.forEach((m) => m.dispose());
        } else if (oldMat) {
          oldMat.dispose();
        }
        // Pass 1 (low-res) draws clean recessed midnight-violet CRT glass so the 1px
        // bezel seam matches seamlessly while Pass 3 composites crisp high-res text.
        this.screenMaterial = new THREE.MeshBasicMaterial({
          color: '#0D0618',
        });
        obj.material = this.screenMaterial;
        return;
      }

      screenOccluders.push(obj);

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

    // 1b. Retro Desktop Speaker (pedestal upper-right on desktop; beside compact keyboard on lower shelf on portrait mobile)
    const speakerRoot = speakerGltf.scene;
    speakerRoot.name = 'RetroSpeaker';
    this.speakerRoot = speakerRoot;
    this.applySpeakerPlacement();
    this.speakerDial = new SpeakerDialController(speakerRoot);
    this.speakerHitTargets.push(...this.speakerDial.getHitTargets());
    screenOccluders.push(...this.speakerDial.getOccluderMeshes());
    this.scene.add(speakerRoot);
    this.loadedModels.push(speakerRoot);

    if (screenMesh) {
      workstation.updateMatrixWorld(true);
      speakerRoot.updateMatrixWorld(true);
      this.pixelPass.setScreenOverlay({
        screenMesh,
        occluderMeshes: screenOccluders,
        screenTexture: this.terminalRenderer.texture,
        textureWidth: TERMINAL_CANVAS_W,
        textureHeight: TERMINAL_CANVAS_H,
      });
    }

    // 2. Hero Palm & perimeter palms across the rolling horizon hills
    const palmPlacements: ReadonlyArray<{
      name: string;
      x: number;
      z: number;
      scale: number;
      rotationY: number;
    }> = [
      { name: 'VaporwavePalm_Main', x: -24.5, z: -46.0, scale: 0.6, rotationY: 0.35 },
      { name: 'VaporwavePalm_LeftCompanion', x: -19.5, z: -48.5, scale: 0.48, rotationY: 2.35 },
      { name: 'VaporwavePalm_RightRidge', x: 28.0, z: -45.0, scale: 0.54, rotationY: -1.15 },
      { name: 'VaporwavePalm_EastHill', x: 37.0, z: -42.0, scale: 0.62, rotationY: 1.55 },
      { name: 'VaporwavePalm_FarEast', x: 47.0, z: 2.0, scale: 0.56, rotationY: -2.1 },
      { name: 'VaporwavePalm_WestFlank', x: -44.0, z: -5.0, scale: 0.64, rotationY: 0.95 },
      { name: 'VaporwavePalm_SouthWest', x: -31.0, z: 34.0, scale: 0.56, rotationY: -0.65 },
      { name: 'VaporwavePalm_SouthEast', x: 26.0, z: 42.0, scale: 0.5, rotationY: 2.05 },
    ];

    palmGltf.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    for (let i = 0; i < palmPlacements.length; i++) {
      const spec = palmPlacements[i];
      const palm = i === 0 ? palmGltf.scene : palmGltf.scene.clone(true);
      palm.name = spec.name;
      palm.position.set(spec.x, getTerrainHeight(spec.x, spec.z), spec.z);
      palm.scale.setScalar(spec.scale);
      palm.rotation.y = spec.rotationY;
      this.scene.add(palm);
      this.loadedModels.push(palm);
      this.palmRoots.push(palm);
    }

    // 3. Single Floating Octahedron Monolith
    const monolithMain = monolithGltf.scene;
    monolithMain.name = 'FloatingMonolith_Main';
    const monoX = -13.8;
    const monoZ = -7.6;
    const monoY = Math.max(2.65, getTerrainHeight(monoX, monoZ) + 1.65);
    monolithMain.position.set(monoX, monoY, monoZ);
    monolithMain.scale.setScalar(0.62);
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

    this.cameraRig.startIntroSwoop();
    this.updateAmbient(0);
    this.render();
    this.startLoop();
  }

  private disposeObjectTree(root: THREE.Object3D): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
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
    });
  }

  private ensureSecretsGuardianLoaded(): Promise<void> {
    if (this.secretsGuardianLoaded || this.disposed) {
      return Promise.resolve();
    }
    if (this.secretsGuardianLoadPromise) {
      return this.secretsGuardianLoadPromise;
    }

    const url = `${import.meta.env.BASE_URL}assets/models/secrets_guardian.glb`;
    const promise = this.gltfLoader
      .loadAsync(url)
      .then((gltf) => {
        if (this.disposed) {
          this.disposeObjectTree(gltf.scene);
          return;
        }
        this.secretsTrap.bindModel(gltf.scene);
        if (!this.loadedAssetNames.includes('secrets_guardian')) {
          this.loadedAssetNames.push('secrets_guardian');
        }
        this.secretsGuardianLoaded = true;
        if (this.secretsTrap.isActive()) {
          this.secretsTrap.update(
            0,
            this.camera,
            this.cameraRig.getPresetForViewport('terminal'),
            this.pixelPass
          );
          this.render();
        }
      })
      .catch((err) => {
        this.secretsGuardianLoadPromise = null;
        console.warn('[VaporwaveScene] Failed to lazy-load secrets_guardian.glb:', err);
      });

    this.secretsGuardianLoadPromise = promise;
    return promise;
  }

  private ensureCharacterAvatarLoaded(): Promise<void> {
    if (this.characterAvatarLoaded || this.disposed) {
      return Promise.resolve();
    }
    if (this.characterAvatarLoadPromise) {
      return this.characterAvatarLoadPromise;
    }

    const url = `${import.meta.env.BASE_URL}assets/models/johan_avatar.glb`;
    const promise = this.gltfLoader
      .loadAsync(url)
      .then((gltf) => {
        if (this.disposed) {
          this.disposeObjectTree(gltf.scene);
          return;
        }
        gltf.scene.name = 'JohanAvatar';
        this.scene.add(gltf.scene);
        this.loadedModels.push(gltf.scene);
        if (!this.loadedAssetNames.includes('johan_avatar')) {
          this.loadedAssetNames.push('johan_avatar');
        }
        this.characterPeek.bindModel(gltf.scene);
        this.characterPeek.setViewportAspect(this.camera.aspect);
        this.characterAvatarLoaded = true;

        const mode = this.cameraRig.getMode();
        const canPeek =
          (mode === 'TERMINAL' || mode === 'ORBIT') &&
          !this.secretsTrap.isActive() &&
          this.characterPeek.getPhase() === 'LOADING';

        if (canPeek) {
          this.characterPeek.trigger();
          this.render();
        } else {
          this.characterPeek.cancel();
        }
        this.stateChangeListener?.();
      })
      .catch((err) => {
        this.characterAvatarLoadPromise = null;
        if (!this.disposed && this.characterPeek.getPhase() === 'LOADING') {
          this.characterPeek.cancel();
          this.stateChangeListener?.();
        }
        console.warn('[VaporwaveScene] Failed to lazy-load johan_avatar.glb:', err);
      });

    this.characterAvatarLoadPromise = promise;
    return promise;
  }

  private triggerCharacterPeek(): void {
    if (this.disposed || this.secretsTrap.isActive()) return;
    const mode = this.cameraRig.getMode();
    if (mode !== 'TERMINAL' && mode !== 'ORBIT') return;

    if (this.characterAvatarLoaded) {
      this.characterPeek.trigger();
      this.render();
      this.stateChangeListener?.();
      return;
    }

    this.characterPeek.setLoading();
    this.stateChangeListener?.();
    void this.ensureCharacterAvatarLoaded();
  }

  private getPromptPrefix(): string {
    return `johan@lindell:${this.virtualFs.getDisplayCwd()}$ `;
  }

  public setOnStateChange(listener: (() => void) | null): void {
    this.stateChangeListener = listener;
  }

  public setOnVisibleTerminalItemsChange(listener: (() => void) | null): void {
    this.visibleItemsChangeListener = listener;
  }

  public setOnTerminalOutput(listener: ((text: string) => void) | null): void {
    this.terminalOutputListener = listener;
  }

  public setEmptyTabHandler(handler: ((reverse: boolean) => boolean) | null): void {
    this.emptyTabHandler = handler;
  }

  public getVisibleTerminalItems(): readonly VisibleTerminalItem[] {
    return this.terminalRenderer.getVisibleItems();
  }

  public getTerminalTabAnchorLineId(): number | null {
    return this.terminalRenderer.getTabAnchorLineId();
  }

  public isTerminalScrolledBack(): boolean {
    return this.terminalRenderer.getScrollOffset() > 0;
  }

  public setSpeakerFocused(focused: boolean): void {
    this.speakerDial?.setFocused(focused);
    this.render();
  }

  public setFocusedTerminalItem(itemId: string | null): void {
    if (this.terminalRenderer.setFocusedItemId(itemId)) {
      this.terminalRenderer.renderIfDirty();
      this.render();
    }
  }

  public activateTerminalItem(itemId: string, fromTouch = false): boolean {
    const item = this.terminalRenderer.getVisibleItems().find((it) => it.id === itemId);
    if (!item) return false;
    this.executeTerminalAction(item.action, fromTouch);
    return true;
  }

  private handleScreenHover(u: number, v: number): boolean {
    if (this.cameraFeed.isActive()) {
      const pt = screenUvToCanvasPoint(u, v);
      const action = this.cameraFeed.hitTestCanvasPoint(pt.x, pt.y, 2);
      if (this.cameraFeed.setHoveredAction(action)) {
        this.terminalRenderer.update(this.elapsedSeconds);
        this.render();
      }
      return action !== null;
    }
    const hit = this.terminalRenderer.hitTestScreenUv(u, v, 0);
    const nextId = hit ? hit.id : null;
    if (this.terminalRenderer.setHoveredItemId(nextId)) {
      this.terminalRenderer.renderIfDirty();
      this.render();
    }
    return hit !== null;
  }

  private handleScreenHoverLeave(): void {
    if (this.cameraFeed.isActive()) {
      if (this.cameraFeed.setHoveredAction(null)) {
        this.terminalRenderer.update(this.elapsedSeconds);
        this.render();
      }
      return;
    }
    if (this.terminalRenderer.setHoveredItemId(null)) {
      this.terminalRenderer.renderIfDirty();
      this.render();
    }
  }

  private handleScreenClick(u: number, v: number, isTouch: boolean): void {
    if (this.cameraFeed.isActive()) {
      const pt = screenUvToCanvasPoint(u, v);
      const action = this.cameraFeed.hitTestCanvasPoint(pt.x, pt.y, isTouch ? 6 : 3);
      if (action === 'cycle_filter') {
        this.cycleCameraFilter(1);
      } else if (action === 'snapshot') {
        this.takeCameraSnapshot();
      } else if (action === 'exit') {
        this.stopCameraFeed(true);
      }
      return;
    }
    const hit = this.terminalRenderer.hitTestScreenUv(u, v, isTouch ? 3.5 : 1.0);
    if (hit) {
      this.executeTerminalAction(hit.action, isTouch);
      return;
    }
    if (isTouch) {
      this.inputController.openOnscreenKeyboard(true);
    } else {
      this.inputController.focus();
    }
  }

  private handleKeyboardClick(isTouch: boolean): void {
    this.triggerKeyFeedback(false);
    this.inputController.openOnscreenKeyboard(isTouch);
  }

  private handleBackgroundClick(isTouch: boolean): void {
    if (isTouch) {
      this.inputController.blur();
    } else {
      this.inputController.focus();
    }
  }

  private handleSpeakerClick(isTouch: boolean): void {
    if (this.secretsTrap.isActive() || this.cameraRig.getMode() === 'SECRETS_TRAP') {
      return;
    }
    this.toggleAudio();
    if (this.cameraRig.getMode() === 'TERMINAL' && !isTouch) {
      this.inputController.focus();
    }
  }

  private formatPathForCommand(absPath: string): string {
    const cwd = this.virtualFs.getCwd();
    const home = this.virtualFs.getHome();
    let formatted: string;

    if (absPath === home) {
      formatted = '~';
    } else if (cwd !== '/' && absPath.startsWith(`${cwd}/`)) {
      formatted = absPath.slice(cwd.length + 1);
    } else if (cwd === '/' && absPath.startsWith('/') && absPath.length > 1) {
      formatted = absPath.slice(1);
    } else if (absPath.startsWith(`${home}/`)) {
      formatted = `~${absPath.slice(home.length)}`;
    } else {
      formatted = absPath;
    }

    if (/[\s|>'"]/.test(formatted)) {
      return `"${formatted.replace(/(["\\])/g, '\\$1')}"`;
    }
    return formatted;
  }

  private executeTerminalAction(action: TerminalClickAction, fromTouch: boolean): void {
    if (this.secretsTrap.isActive() || this.cameraRig.getMode() === 'SECRETS_TRAP') {
      return;
    }

    this.terminalRenderer.setHoveredItemId(null);
    this.terminalRenderer.setFocusedItemId(null);
    this.raycastController.resetCursor();
    this.triggerKeyFeedback(true);

    if (action.type === 'run_command') {
      this.executeInteractiveCommand(action.command, true);
    } else if (action.type === 'open_file') {
      const pathArg = this.formatPathForCommand(action.absPath);
      this.executeInteractiveCommand(`cat ${pathArg}`, true);
    } else if (action.type === 'cd_and_ls') {
      const prevCwd = this.virtualFs.getCwd();
      if (action.absPath === prevCwd) {
        this.executeInteractiveCommand('ls', true);
      } else {
        const pathArg = this.formatPathForCommand(action.absPath);
        this.executeInteractiveCommand(`cd ${pathArg}`, true);
        if (this.virtualFs.getCwd() === action.absPath) {
          this.executeInteractiveCommand('ls', false);
        }
      }
    } else if (action.type === 'open_url') {
      this.triggerExternalOpen(action.url);
      this.terminalRenderer.markCommandAnchorBeforeNextAppend();
      this.terminalRenderer.appendLines([
        [
          { text: '[OPENING] ', color: 'prompt' },
          {
            text: action.url,
            color: 'text',
            action: { type: 'open_url', url: action.url, label: action.label },
          },
        ],
      ]);
      this.audio.playCmdEnter();
      this.terminalRenderer.renderIfDirty();
      this.terminalOutputListener?.(`Opening ${action.label ?? action.url}`);
      this.render();
      window.dispatchEvent(
        new CustomEvent('lindell:shell-event', {
          detail: { type: 'open_url', url: action.url, label: action.label },
        })
      );
    }

    if (this.cameraRig.getMode() === 'TERMINAL') {
      if (fromTouch) {
        this.inputController.blur();
      } else {
        this.inputController.focus();
      }
    }
    this.stateChangeListener?.();
  }

  public triggerKeyFeedback(isSubmit = false): void {
    this.keyboardDipOffset = 0.004;
    this.ledKeyPulse = 0.55;
    if (!isSubmit) {
      this.audio.playKeyClick();
    }
  }

  public playUiTick(): void {
    this.audio.playUiTick();
  }

  public focusTerminal(): void {
    this.inputController.focus();
  }

  private handleCameraFeedKey(e: KeyboardEvent): boolean {
    if (!this.cameraFeed.isActive()) return false;
    const lower = e.key.toLowerCase();
    if (
      e.key === 'Escape' ||
      lower === 'q' ||
      (e.ctrlKey && !e.metaKey && !e.altKey && lower === 'c')
    ) {
      e.preventDefault();
      this.stopCameraFeed(true);
      return true;
    }
    if (lower === 'f' || e.key === ' ' || e.key === 'ArrowRight') {
      e.preventDefault();
      this.cycleCameraFilter(1);
      return true;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.cycleCameraFilter(-1);
      return true;
    }
    if (lower === 's') {
      e.preventDefault();
      this.takeCameraSnapshot();
      return true;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      return true;
    }
    return false;
  }

  private cycleCameraFilter(step = 1): void {
    if (!this.cameraFeed.isActive()) return;
    const next = this.cameraFeed.cycleFilter(step);
    this.triggerKeyFeedback(false);
    this.terminalRenderer.update(this.elapsedSeconds);
    this.terminalOutputListener?.(`Camera filter: ${next}`);
    this.render();
    this.stateChangeListener?.();
  }

  private takeCameraSnapshot(): void {
    if (!this.cameraFeed.isActive()) return;
    const ascii = this.cameraFeed.captureAsciiSnapshot();
    this.virtualFs.writeFile('/home/johan/cam_snap.txt', ascii, false);
    this.cameraFeed.triggerFlash();
    this.cameraFeed.showToast('SAVED ~/cam_snap.txt');
    this.triggerKeyFeedback(false);
    this.audio.playCmdEnter();
    this.terminalRenderer.update(this.elapsedSeconds);
    this.terminalOutputListener?.('Saved webcam ASCII snapshot to ~/cam_snap.txt');
    this.render();
  }

  private startCameraFeed(filter?: CamFilterMode): void {
    void this.cameraFeed.start(filter).then((res) => {
      if (this.disposed) return;
      if (res.ok && this.cameraFeed.isActive()) {
        this.terminalRenderer.setCustomFrameRenderer((ctx, w, h, t) => {
          this.cameraFeed.renderToCrt(ctx, w, h, t);
        });
        this.audio.playCmdEnter();
        this.terminalOutputListener?.(
          'Live CRT camera active. Press F for filter, S for snapshot, Q or Escape to exit.'
        );
        this.render();
        this.stateChangeListener?.();
      } else if (!res.ok && res.error !== 'cancelled') {
        this.terminalRenderer.appendLines([
          [{ text: `cam: ${res.error ?? 'unavailable'}`, color: 'error' }],
        ]);
        this.terminalRenderer.renderIfDirty();
        this.audio.playCmdError();
        this.render();
        this.stateChangeListener?.();
      }
    });
  }

  private stopCameraFeed(logExit = false): void {
    const wasActive = this.cameraFeed.stop();
    this.terminalRenderer.setCustomFrameRenderer(null);
    if (wasActive && logExit) {
      this.terminalRenderer.appendLines([[{ text: '[CAM] Feed closed.', color: 'prompt' }]]);
      this.terminalRenderer.renderIfDirty();
      this.audio.playCmdEnter();
      this.terminalOutputListener?.('Camera feed closed.');
      if (this.cameraRig.getMode() === 'TERMINAL') {
        this.inputController.focus();
      }
    }
    this.render();
    this.stateChangeListener?.();
  }

  public openCvView(): void {
    this.characterPeek.cancel();
    this.stopCameraFeed(false);
    if (this.floatingProjectsView.isVisible()) {
      this.floatingProjectsView.setVisible(false, false);
    }
    this.raycastController.resetCursor();
    this.cameraRig.transitionTo('cv_view', 0.85);
    this.floatingCvView.setVisible(true, false);
    this.audio.playCamWhoosh();
    this.stateChangeListener?.();
  }

  public closeCvView(): void {
    if (this.cameraRig.getMode() !== 'CV_VIEW' && !this.floatingCvView.isVisible()) return;
    this.floatingCvView.setVisible(false, false);
    this.cameraRig.transitionTo('terminal', 0.85);
    this.audio.playCamWhoosh();
    this.inputController.focus();
    this.stateChangeListener?.();
  }

  public openProjectsView(projectId?: ProjectCardId): void {
    if (this.secretsTrap.isActive() || this.cameraRig.getMode() === 'SECRETS_TRAP') return;
    this.characterPeek.cancel();
    this.stopCameraFeed(false);
    if (this.floatingCvView.isVisible()) {
      this.floatingCvView.setVisible(false, false);
    }
    this.raycastController.resetCursor();
    this.cameraRig.transitionTo('projects_view', 0.85);
    this.floatingProjectsView.setVisible(true, false, projectId);
    this.audio.playCamWhoosh();
    this.stateChangeListener?.();
  }

  public closeProjectsView(): void {
    if (
      this.cameraRig.getMode() !== 'PROJECTS_VIEW' &&
      !this.floatingProjectsView.isVisible()
    ) {
      return;
    }
    this.floatingProjectsView.setVisible(false, false);
    this.cameraRig.transitionTo('terminal', 0.85);
    this.audio.playCamWhoosh();
    this.inputController.focus();
    this.stateChangeListener?.();
  }

  public enterOrbitMode(): void {
    if (this.floatingCvView.isVisible()) {
      this.floatingCvView.setVisible(false, false);
    }
    if (this.floatingProjectsView.isVisible()) {
      this.floatingProjectsView.setVisible(false, false);
    }
    this.inputController.blur();
    this.raycastController.resetCursor();
    this.cameraRig.transitionTo('orbit', 0.85);
    this.audio.playCamWhoosh();
    this.render();
    this.stateChangeListener?.();
  }

  private enterOrbitModeFromGesture(yawSign: number): void {
    if (this.floatingCvView.isVisible()) {
      this.floatingCvView.setVisible(false, false);
    }
    if (this.floatingProjectsView.isVisible()) {
      this.floatingProjectsView.setVisible(false, false);
    }
    this.inputController.blur();
    this.raycastController.resetCursor();
    this.cameraRig.transitionToOrbitFromDrag(yawSign, 0.65);
    this.audio.playCamWhoosh();
    this.render();
    this.stateChangeListener?.();
  }

  public returnToTerminal(): void {
    this.raycastController.resetCursor();
    const wasCv = this.cameraRig.getMode() === 'CV_VIEW' || this.floatingCvView.isVisible();
    const wasProjects =
      this.cameraRig.getMode() === 'PROJECTS_VIEW' || this.floatingProjectsView.isVisible();
    if (wasCv) {
      this.floatingCvView.setVisible(false, false);
    }
    if (wasProjects) {
      this.floatingProjectsView.setVisible(false, false);
    }
    this.cameraRig.transitionTo('terminal', wasCv || wasProjects ? 0.85 : 0.75);
    this.audio.playCamWhoosh();
    this.inputController.focus();
    this.stateChangeListener?.();
  }

  public toggleOrbitMode(): void {
    if (this.cameraRig.getMode() === 'ORBIT') {
      this.returnToTerminal();
    } else {
      this.enterOrbitMode();
    }
  }

  public startRebootSwoop(): void {
    this.characterPeek.cancel();
    this.stopCameraFeed(false);
    this.floatingCvView.setVisible(false, true);
    this.floatingProjectsView.setVisible(false, true);
    this.inputController.blur();
    this.raycastController.resetCursor();
    this.cameraRig.startIntroSwoop();
    this.audio.playCamWhoosh();
    this.render();
    this.stateChangeListener?.();
  }

  public startSecretsTrap(): void {
    if (this.secretsTrap.isActive() || this.cameraRig.getMode() === 'SECRETS_TRAP') return;
    this.characterPeek.cancel();
    this.stopCameraFeed(false);
    if (document.activeElement instanceof HTMLElement && document.activeElement.tagName === 'BUTTON') {
      document.activeElement.blur();
    }
    this.floatingCvView.setVisible(false, true);
    this.floatingProjectsView.setVisible(false, true);
    this.inputController.blur();
    this.raycastController.resetCursor();
    this.touchOrbitGesture.reset();
    this.cameraRig.setMobileKeyboardActive(false, true);
    this.cameraRig.snapToView('terminal');
    this.cameraRig.setSecretsTrapActive(true);
    void this.ensureSecretsGuardianLoaded();
    this.secretsTrap.start();
    this.audio.startOminousSequence();
    this.stateChangeListener?.();
  }

  public abortSecretsTrap(): void {
    if (!this.secretsTrap.isActive() && this.cameraRig.getMode() !== 'SECRETS_TRAP') return;
    this.secretsTrap.abort(this.pixelPass);
    this.audio.stopOminousSequence();
    this.cameraRig.snapToView('terminal');
    this.terminalRenderer.appendLines([[{ text: '[CONNECTION ABORTED]', color: 'error' }]]);
    this.terminalRenderer.renderIfDirty();
    this.inputController.focus();
    this.render();
    this.stateChangeListener?.();
  }

  private onSecretsTrapComplete(): void {
    this.audio.stopOminousSequence();
    this.terminalRenderer.appendLines([
      [
        { text: '[CONNECTION RESET BY GUARDIAN] ', color: 'error' },
        { text: 'Nice try.', color: 'header' },
      ],
    ]);
    this.terminalRenderer.renderIfDirty();
    this.cameraRig.startIntroSwoop();
    this.inputController.focus();
    this.stateChangeListener?.();
  }

  private triggerExternalOpen(url: string): void {
    try {
      if (url.startsWith('mailto:')) {
        const link = document.createElement('a');
        link.href = url;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      // Ignore popup restrictions
    }
  }

  private handleShellEvent(event: ShellEvent): void {
    if (event.type === 'clear') {
      this.terminalRenderer.clearScreen();
    } else if (event.type === 'open_cv') {
      this.openCvView();
    } else if (event.type === 'open_projects') {
      this.openProjectsView(event.projectId);
    } else if (event.type === 'mode_change' && event.mode === 'ORBIT') {
      this.enterOrbitMode();
    } else if (event.type === 'mode_change' && event.mode === 'TERMINAL') {
      this.returnToTerminal();
    } else if (event.type === 'audio') {
      if (event.action === 'on') {
        this.setAudioEnabled(true);
      } else if (event.action === 'off') {
        this.setAudioEnabled(false);
      } else {
        this.toggleAudio();
      }
    } else if (event.type === 'palette' && event.palette && isPaletteName(event.palette)) {
      this.palette = event.palette;
      this.worldDevices.clearSkyOverride();
      this.paletteController.setPalette(event.palette, false);
    } else if (event.type === 'dev_write') {
      this.worldDevices.update(
        0,
        this.skySun,
        this.paletteController,
        this.scene,
        this.hemiLight,
        this.keyLight,
        this.rimLight
      );
    } else if (event.type === 'cam') {
      if (event.action === 'start') {
        this.startCameraFeed(event.filter);
      } else {
        this.stopCameraFeed(false);
      }
    } else if (event.type === 'crt' && event.preset) {
      const width = Math.max(1, this.container.clientWidth || window.innerWidth);
      const height = Math.max(1, this.container.clientHeight || window.innerHeight);
      if (event.preset === 'low' || event.preset === 'mid' || event.preset === 'high') {
        this.pixelPass.setPreset(event.preset, width, height);
      }
    } else if (event.type === 'reboot') {
      this.startRebootSwoop();
    } else if (event.type === 'secrets_trap') {
      if (this.secretsTrap.isActive() || this.cameraRig.getMode() === 'SECRETS_TRAP') {
        return;
      }
      this.startSecretsTrap();
    } else if (event.type === 'character_peek') {
      this.triggerCharacterPeek();
      this.stateChangeListener?.();
      return;
    } else if (event.type === 'open_url') {
      this.triggerExternalOpen(event.url);
    }

    window.dispatchEvent(new CustomEvent('lindell:shell-event', { detail: event }));
    this.stateChangeListener?.();
  }

  private executeInteractiveCommand(rawCommand: string, pushToHistory: boolean): string {
    if (this.secretsTrap.isActive() || this.cameraRig.getMode() === 'SECRETS_TRAP') {
      return '';
    }
    const promptBefore = this.getPromptPrefix();
    const trimmed = rawCommand.trim();

    if (pushToHistory && trimmed) {
      this.inputController.pushHistory(trimmed);
    }
    if (trimmed) {
      this.lastCommand = trimmed;
    }

    this.terminalRenderer.echoCommandLine(promptBefore, rawCommand, trimmed.length > 0);

    let resultPlainText = '';
    if (trimmed) {
      const result = executeShellCommand(rawCommand, {
        fs: this.virtualFs,
        history: this.inputController.getHistory(),
        palette: this.palette,
        crtPreset: this.pixelPass.getPreset(),
        audioEnabled: this.audioEnabled,
        cameraAvailable: this.cameraFeed.isAvailable(),
        columns: TERMINAL_COLS,
        emitEvent: (ev) => this.handleShellEvent(ev),
        readDevice: (absPath, raw) =>
          isWorldDevicePath(absPath)
            ? this.worldDevices.readDevice(absPath, raw, this.palette)
            : null,
        writeDevice: (absPath, content) =>
          isWorldDevicePath(absPath)
            ? this.worldDevices.writeDevice(absPath, content)
            : null,
      });
      resultPlainText = result.plainText;
      if (!result.cleared && result.lines.length > 0) {
        this.terminalRenderer.appendLines(result.lines);
      }
      if (result.cleared) {
        this.terminalOutputListener?.('Terminal cleared');
      } else if (resultPlainText.trim().length > 0) {
        this.terminalOutputListener?.(resultPlainText);
      }
      if (result.hadError) {
        this.audio.playCmdError();
      } else {
        this.audio.playCmdEnter();
      }
    } else {
      this.audio.playKeyClick();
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
    const reduced = prefersReducedMotion();

    if (dt > 0) {
      this.keyboardDipOffset *= Math.exp(-dt * 28);
      if (this.keyboardDipOffset < 0.00005) this.keyboardDipOffset = 0;

      this.ledKeyPulse *= Math.exp(-dt * 18);
      if (this.ledKeyPulse < 0.005) this.ledKeyPulse = 0;
    }

    if (this.keyboardRoot) {
      this.keyboardRoot.position.y = reduced
        ? this.keyboardRestY
        : this.keyboardRestY - this.keyboardDipOffset;
    }

    this.worldDevices.update(
      dt,
      this.skySun,
      this.paletteController,
      this.scene,
      this.hemiLight,
      this.keyLight,
      this.rimLight
    );
    const waveAmp = reduced ? 0 : this.worldDevices.getWaveAmplitude();
    const wavePhase = reduced ? 0 : this.worldDevices.getWavePhase();

    this.skySun.update(reduced ? 0 : elapsed);
    this.terrain.update(wavePhase, waveAmp);
    this.terminalRenderer.update(elapsed);
    this.speakerDial?.update(dt, reduced ? 0 : elapsed);

    // Sync all idle oscillators to exact integer harmonics of a 3.0s loop (2*PI / 3.0)
    const loopOmega = (2 * Math.PI) / 3.0;
    const animTime = reduced ? 0 : elapsed;

    if (this.powerLedMaterial) {
      this.powerLedMaterial.emissiveIntensity =
        1.45 + Math.sin(animTime * loopOmega * 2.0) * 0.35 + (reduced ? 0 : this.ledKeyPulse);
    }
    if (this.powerLedHaloMaterial) {
      this.powerLedHaloMaterial.opacity = Math.min(
        1.0,
        0.85 + Math.sin(animTime * loopOmega * 2.0) * 0.15 + (reduced ? 0 : this.ledKeyPulse * 0.25)
      );
    }
    for (let i = 0; i < this.palmRoots.length; i++) {
      const palm = this.palmRoots[i];
      palm.rotation.z = reduced ? 0 : Math.sin(animTime * loopOmega + i * 0.9) * 0.055;
      palm.position.y =
        getTerrainHeight(palm.position.x, palm.position.z) +
        (reduced
          ? 0
          : getTerrainWaveHeight(palm.position.x, palm.position.z, wavePhase, waveAmp));
    }
    for (const entry of this.monolithEntries) {
      entry.root.position.y = reduced
        ? entry.baseY
        : entry.baseY + Math.sin(animTime * loopOmega + entry.phase) * 0.28;
      // 4-fold symmetric octahedron completes an exact pi-radian (half-turn) rotation in 3.0s
      entry.root.rotation.y = entry.phase + animTime * (Math.PI / 3.0);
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
        this.cameraRig.update(clampedDt);
        this.secretsTrap.update(
          clampedDt,
          this.camera,
          this.cameraRig.getPresetForViewport('terminal'),
          this.pixelPass
        );
        this.paletteController.update(clampedDt);
        this.floatingCvView.update(clampedDt, this.elapsedSeconds);
        this.floatingProjectsView.update(clampedDt, this.elapsedSeconds);
        this.characterPeek.update(clampedDt);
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
    this.floatingProjectsView.setDeterministic(enabled);
    if (enabled) {
      this.cameraRig.resetPointerTilt();
      this.floatingCvView.resetPointerOffset();
      this.updateAmbient(this.elapsedSeconds);
      this.render();
    }
  }

  public step(dtSeconds: number): void {
    const dt = Math.max(0, dtSeconds);
    this.elapsedSeconds += dt;
    this.cameraRig.update(dt);
    this.secretsTrap.update(
      dt,
      this.camera,
      this.cameraRig.getPresetForViewport('terminal'),
      this.pixelPass
    );
    this.paletteController.update(dt);
    this.floatingCvView.update(dt, this.elapsedSeconds);
    this.floatingProjectsView.update(dt, this.elapsedSeconds);
    this.characterPeek.update(dt);
    this.updateAmbient(this.elapsedSeconds);
    this.render();
  }

  public render(): void {
    if (this.disposed) return;
    this.pixelPass.render(this.scene, this.camera);
    this.floatingCvView.render(this.camera);
    this.floatingProjectsView.render(this.camera);
  }

  public getViews(): ViewName[] {
    return ['intro_start', 'terminal', 'cv_view', 'orbit'];
  }

  public applyCameraPreset(viewName: CameraPresetName): void {
    if (viewName !== 'terminal' && viewName !== 'orbit') {
      this.characterPeek.cancel();
    }
    if (viewName !== 'cv_view') {
      this.floatingCvView.setVisible(false, true);
    }
    if (viewName !== 'projects_view') {
      this.floatingProjectsView.setVisible(false, true);
    }
    this.cameraRig.snapToView(viewName);
    if (viewName === 'cv_view') {
      this.floatingCvView.setVisible(true, true);
    } else if (viewName === 'projects_view') {
      this.floatingProjectsView.setVisible(true, true);
    }
  }

  public setView(name: string): boolean {
    if (!(name in CAMERA_PRESETS)) {
      return false;
    }
    if (this.secretsTrap.isActive()) {
      this.secretsTrap.reset(this.pixelPass);
      this.audio.stopOminousSequence();
    }
    const viewName = name as CameraPresetName;
    this.applyCameraPreset(viewName);
    this.render();
    this.stateChangeListener?.();
    return true;
  }

  public setCamera(pos: [number, number, number], target: [number, number, number]): void {
    this.cameraRig.setCustomCamera(pos, target);
    this.render();
  }

  public toggleAudio(): boolean {
    return this.setAudioEnabled(!this.audioEnabled);
  }

  public setAudioEnabled(enabled: boolean, silent = false): boolean {
    if (this.secretsTrap.isActive() || this.cameraRig.getMode() === 'SECRETS_TRAP') {
      return this.audioEnabled;
    }
    if (enabled === this.audioEnabled && !silent) {
      return this.audioEnabled;
    }
    this.audioEnabled = this.audio.setEnabled(enabled, silent);
    this.speakerDial?.setAudioOn(this.audioEnabled, silent);
    this.stateChangeListener?.();
    this.render();
    return this.audioEnabled;
  }

  public reset(): void {
    this.stopCameraFeed(false);
    this.characterPeek.reset();
    this.secretsTrap.reset(this.pixelPass);
    this.audio.stopOminousSequence();
    this.audioEnabled = this.audio.setEnabled(false, true);
    this.speakerDial?.reset();
    this.elapsedSeconds = 0;
    this.lastAmbientElapsed = 0;
    this.keyboardDipOffset = 0;
    this.ledKeyPulse = 0;
    if (this.keyboardRoot) {
      this.keyboardRoot.position.y = this.keyboardRestY;
    }
    this.applySpeakerPlacement();
    this.palette = 'vaporwave';
    this.worldDevices.reset();
    this.paletteController.setPalette('vaporwave', true);
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.pixelPass.setPreset('mid', width, height);

    this.virtualFs.reset();
    this.lastCommand = 'ls';
    this.inputController.reset();
    this.terminalRenderer.reset();
    this.floatingCvView.setVisible(false, true);
    this.floatingProjectsView.setVisible(false, true);
    this.floatingProjectsView.resetClock();
    this.raycastController.resetCursor();
    this.touchOrbitGesture.reset();
    this.cameraRig.setMobileKeyboardActive(this.inputController.isVirtualKeyboardActive(), true);
    this.cameraRig.snapToView('terminal');
    this.updateAmbient(0);
    this.render();
    this.inputController.focus();
    this.stateChangeListener?.();
  }

  public getState(): SceneStateSnapshot {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    return {
      mode: this.cameraRig.getMode(),
      palette: this.palette,
      crtPreset: this.pixelPass.getPreset(),
      cwd: this.virtualFs.getCwd(),
      audioEnabled: this.audioEnabled,
      helpOpen: false,
      speakerDialAngleDeg: Number((this.speakerDial?.getAngleDeg() ?? 145).toFixed(2)),
      speakerLedState: this.speakerDial?.getLedState() ?? 'red',
      speakerDialTransitioning: this.speakerDial?.isTransitioning() ?? false,
      cvVisible: this.floatingCvView.isVisible(),
      projectsVisible: this.floatingProjectsView.isVisible(),
      barcodeClockText: this.floatingProjectsView.getBarcodeClockText(),
      lastCommand: this.lastCommand,
      terminalScrollOffset: this.terminalRenderer.getScrollOffset(),
      orbitDragPeek: Number(this.cameraRig.getOrbitDragPeek().toFixed(4)),
      mobileVirtualKeyboardActive: this.cameraRig.isMobileKeyboardActive(),
      secretsTrapPhase: this.secretsTrap.getPhase(),
      secretsTrapTime: Number(this.secretsTrap.getTime().toFixed(4)),
      characterAvatarLoaded: this.characterAvatarLoaded,
      characterPeekPhase: this.characterPeek.getPhase(),
      characterPeekVisible: this.characterPeek.isVisible(),
      characterPeekProgress: Number(this.characterPeek.getProgress().toFixed(4)),
      characterPeekScreenBounds: this.characterPeek.getScreenBounds(this.camera, width, height),
      dev: this.worldDevices.getSnapshot(),
      cameraAvailable: this.cameraFeed.isAvailable(),
      camActive: this.cameraFeed.isActive(),
      camFilter: this.cameraFeed.getFilter(),
    };
  }

  public getMetrics(): SceneMetricsSnapshot {
    const res = this.pixelPass.getResolution();
    const info = this.renderer.info;
    const target = this.cameraRig.getTarget();
    const activeAnimations = [
      'power_led_pulse',
      'palm_sway',
      'monolith_hover',
      'terrain_checker_wave',
      'cursor_blink',
      'camera_rig_swoop',
      'cv_levitation',
      'projects_levitation',
      'speaker_dial_turn',
    ];
    if (this.characterPeek.isActive()) {
      activeAnimations.push('character_peek_wave');
    }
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
        Number(target.x.toFixed(4)),
        Number(target.y.toFixed(4)),
        Number(target.z.toFixed(4)),
      ],
      loadedAssets: [...this.loadedAssetNames],
      activeAnimations,
    };
  }

  private applySpeakerPlacement(): void {
    if (!this.speakerRoot) return;
    if (this.camera.aspect < 0.85) {
      // Portrait mobile: compact & shift keyboard cleanly to the left of the lower lavender shelf
      // (keeping the coiled cable embedded at x = -0.182) and seat the 3D speaker flush beside it
      // on the right side of the same shelf (y = 0.335), while keeping the CRT raised high above.
      if (this.keyboardRoot) {
        this.keyboardRoot.position.x = -0.105;
        this.keyboardRoot.scale.set(0.76, 1, 1);
        this.keyboardRoot.updateMatrixWorld(true);
      }
      this.speakerRoot.position.set(0.255, 0.335, 0.285);
      this.speakerRoot.rotation.set(0, -0.10, 0);
      this.speakerRoot.scale.setScalar(0.76);
    } else {
      // Desktop / landscape: full centered keyboard + speaker on upper-right lavender pedestal deck.
      if (this.keyboardRoot) {
        this.keyboardRoot.position.x = 0;
        this.keyboardRoot.scale.set(1, 1, 1);
        this.keyboardRoot.updateMatrixWorld(true);
      }
      this.speakerRoot.position.set(0.540, 0.420, 0.035);
      this.speakerRoot.rotation.set(0, -0.14, 0);
      this.speakerRoot.scale.setScalar(0.94);
    }
    this.speakerRoot.updateMatrixWorld(true);
  }

  private onResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.camera.aspect = width / height;
    this.characterPeek.setViewportAspect(width / height);
    this.applySpeakerPlacement();
    this.cameraRig.handleResize();
    this.secretsTrap.setAspect(width / height);
    if (this.secretsTrap.isActive()) {
      this.secretsTrap.update(
        0,
        this.camera,
        this.cameraRig.getPresetForViewport('terminal'),
        this.pixelPass
      );
    }

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.pixelPass.setSize(width, height);
    this.floatingCvView.setSize(width, height);
    this.floatingProjectsView.setSize(width, height);
    this.render();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.stopLoop();
    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleEscapeKeyBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.speakerDial?.dispose();
    this.speakerDial = null;
    this.speakerRoot = null;
    this.characterPeek.dispose();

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
    this.palmRoots.length = 0;
    this.monolithEntries.length = 0;
    this.crtHitTargets.length = 0;
    this.keyboardHitTargets.length = 0;
    this.speakerHitTargets.length = 0;
    this.screenHitTarget = null;

    this.raycastController.dispose();
    this.touchOrbitGesture.dispose();
    this.floatingCvView.dispose();
    this.floatingProjectsView.dispose();
    this.cameraRig.dispose();
    this.secretsTrap.dispose();
    this.inputController.dispose();
    this.cameraFeed.dispose();
    this.audio.dispose();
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
