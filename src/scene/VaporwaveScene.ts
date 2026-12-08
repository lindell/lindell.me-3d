import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createSkySunDome, SkySunController } from './SkySunShader';
import { createVaporwaveTerrain, getTerrainHeight, TerrainController } from './TerrainShader';
import { CrtPreset, PixelCrtPass } from './PixelCrtPass';
import { createTerminalBanner, TerminalBannerController } from './TerminalBanner';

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
    pos: [0.0, 0.9, 1.64],
    target: [0.0, 0.75, 0.0],
    fov: 42,
  },
  cv_view: {
    pos: [0.0, 0.9, 1.64],
    target: [-2.15, 0.9, 1.64],
    fov: 42,
  },
  orbit: {
    pos: [-2.6, 2.2, 4.8],
    target: [0.0, 0.95, 0.0],
    fov: 42,
  },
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
  private readonly terminalBanner: TerminalBannerController;
  private readonly envTarget: THREE.WebGLRenderTarget;
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;

  private readonly loadedModels: THREE.Object3D[] = [];
  private readonly loadedAssetNames: string[] = [];

  private screenMaterial: THREE.MeshBasicMaterial | null = null;
  private powerLedMaterial: THREE.MeshStandardMaterial | null = null;
  private palmRoot: THREE.Object3D | null = null;
  private monolithRoot: THREE.Object3D | null = null;
  private monolithBaseY = 4.4;

  private mode: SceneMode = 'LOADING';
  private deterministic = false;
  private elapsedSeconds = 0;
  private lastRafTimeMs = 0;
  private rafId: number | null = null;
  private fpsEstimate = 60;
  private disposed = false;

  private audioEnabled = false;
  private helpOpen = false;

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
    this.scene.fog = new THREE.Fog('#F49AC1', 26, 92);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 200);
    this.applyCameraPreset('terminal');

    this.envTarget = this.buildSunsetEnvironment();
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = 0.25;

    this.setupLights();

    this.skySun = createSkySunDome();
    this.scene.add(this.skySun.mesh);

    this.terrain = createVaporwaveTerrain();
    this.scene.add(this.terrain.mesh);

    this.terminalBanner = createTerminalBanner();
    this.pixelPass = new PixelCrtPass(this.renderer, width, height);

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
          vec3 skyTop = vec3(1.0, 0.14, 0.44);
          vec3 skyHorizon = vec3(0.95, 0.45, 0.60);
          vec3 groundCol = vec3(0.10, 0.03, 0.22);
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
    this.hemiLight = new THREE.HemisphereLight('#FFF0F6', '#3B1B66', 0.78);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#FFF6EB', 1.85);
    this.keyLight.position.set(6.5, 9.5, 5.5);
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

    this.rimLight = new THREE.DirectionalLight('#9B7BFF', 0.62);
    this.rimLight.position.set(-6.0, 5.0, -7.0);
    this.scene.add(this.rimLight);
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
        this.screenMaterial = new THREE.MeshBasicMaterial({
          map: this.terminalBanner.texture,
        });
        obj.material = this.screenMaterial;
        return;
      }

      obj.castShadow = true;
      obj.receiveShadow = true;

      if (obj.name === 'PowerLED' && obj.material instanceof THREE.MeshStandardMaterial) {
        this.powerLedMaterial = obj.material;
        this.powerLedMaterial.color.set('#6CFFCC');
        this.powerLedMaterial.emissive.set('#6CFFCC');
        this.powerLedMaterial.emissiveIntensity = 2.8;
      }
    });
    this.scene.add(workstation);
    this.loadedModels.push(workstation);

    // 2. Distant Left-Horizon Palm seated flush at terrain height (min.y === 0)
    const palm = palmGltf.scene;
    palm.name = 'VaporwavePalm';
    const palmX = -17.5;
    const palmZ = -32.0;
    const palmY = getTerrainHeight(palmX, palmZ);
    palm.position.set(palmX, palmY, palmZ);
    palm.rotation.y = 0.35;
    palm.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    this.scene.add(palm);
    this.loadedModels.push(palm);
    this.palmRoot = palm;

    // 3. Floating Left-Horizon Octahedron Monolith clear of terrain (min.y === -1.05)
    const monolith = monolithGltf.scene;
    monolith.name = 'FloatingMonolith';
    const monoX = -16.0;
    const monoZ = -4.5;
    this.monolithBaseY = Math.max(4.4, getTerrainHeight(monoX, monoZ) + 2.4);
    monolith.position.set(monoX, this.monolithBaseY, monoZ);
    monolith.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
      }
    });
    this.scene.add(monolith);
    this.loadedModels.push(monolith);
    this.monolithRoot = monolith;

    this.mode = 'TERMINAL';
    this.updateAmbient(0);
    this.render();
    this.startLoop();
  }

  private updateAmbient(elapsed: number): void {
    this.skySun.update(elapsed);
    this.terminalBanner.update(elapsed);

    if (this.powerLedMaterial) {
      this.powerLedMaterial.emissiveIntensity = 2.8 + Math.sin(elapsed * 2.4) * 0.45;
    }
    if (this.palmRoot) {
      this.palmRoot.rotation.z = Math.sin(elapsed * 0.9) * 0.035;
    }
    if (this.monolithRoot) {
      this.monolithRoot.position.y = this.monolithBaseY + Math.sin(elapsed * 1.1) * 0.18;
      this.monolithRoot.rotation.y = elapsed * 0.25;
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
    const preset = CAMERA_PRESETS[viewName];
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
    }
    this.render();
    return true;
  }

  public setCamera(pos: [number, number, number], target: [number, number, number]): void {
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
    this.terminalBanner.reset();
    this.applyCameraPreset('terminal');
    this.mode = 'TERMINAL';
    this.helpOpen = false;
    this.updateAmbient(0);
    this.render();
  }

  public getState(): SceneStateSnapshot {
    return {
      mode: this.mode,
      palette: 'vaporwave',
      crtPreset: this.pixelPass.getPreset(),
      cwd: '/home/johan',
      audioEnabled: this.audioEnabled,
      helpOpen: this.helpOpen,
      cvVisible: false,
      lastCommand: 'ls',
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
    this.camera.updateProjectionMatrix();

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

    for (const model of this.loadedModels) {
      model.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (!mat) continue;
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

    this.skySun.dispose();
    this.terrain.dispose();
    this.terminalBanner.dispose();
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
