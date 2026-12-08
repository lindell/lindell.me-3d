import * as THREE from 'three';

export type CrtPreset = 'low' | 'mid' | 'high';

const PRESET_HEIGHT: Record<CrtPreset, number> = {
  low: 180,
  mid: 270,
  high: 360,
};

const CRT_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const CRT_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uResolution;
  uniform float uScanlineStrength;
  uniform float uDitherStrength;

  varying vec2 vUv;

  // 4x4 Bayer ordered dithering threshold in [-0.5, 0.5]
  float bayer4x4(vec2 pos) {
    int x = int(mod(pos.x, 4.0));
    int y = int(mod(pos.y, 4.0));
    int idx = x + y * 4;
    float v = 0.0;
    if (idx == 0) v = 0.0;
    else if (idx == 1) v = 8.0;
    else if (idx == 2) v = 2.0;
    else if (idx == 3) v = 10.0;
    else if (idx == 4) v = 12.0;
    else if (idx == 5) v = 4.0;
    else if (idx == 6) v = 14.0;
    else if (idx == 7) v = 6.0;
    else if (idx == 8) v = 3.0;
    else if (idx == 9) v = 11.0;
    else if (idx == 10) v = 1.0;
    else if (idx == 11) v = 9.0;
    else if (idx == 12) v = 15.0;
    else if (idx == 13) v = 7.0;
    else if (idx == 14) v = 13.0;
    else v = 5.0;
    return (v / 16.0) - 0.5;
  }

  void main() {
    // Snap UV to exact low-res pixel grid centers for crisp nearest-neighbor upscaling
    vec2 pixelUv = (floor(vUv * uResolution) + 0.5) / uResolution;
    gl_FragColor = texture2D(tDiffuse, pixelUv);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>

    // Apply subtle 4x4 Bayer dithering and horizontal CRT scanlines in perceptual sRGB space
    vec2 lowResFrag = floor(vUv * uResolution);
    gl_FragColor.rgb += bayer4x4(lowResFrag) * uDitherStrength;

    float scanWave = 0.5 - 0.5 * cos(vUv.y * uResolution.y * 6.2831853);
    float scanFactor = 1.0 - uScanlineStrength * scanWave;
    gl_FragColor.rgb *= scanFactor;
    gl_FragColor.rgb = clamp(gl_FragColor.rgb, 0.0, 1.0);
  }
`;

/**
 * Full-screen low-resolution pixelation and horizontal CRT scanline post-pass.
 * Renders the 3D world into an aspect-matched NearestFilter target (480x270 default on 16:9)
 * and composites to screen with ACES tone mapping, sRGB output encoding, 4x4 Bayer dithering,
 * and subtle horizontal CRT scanlines.
 */
export class PixelCrtPass {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly supportsHalfFloat: boolean;
  private renderTarget: THREE.WebGLRenderTarget;
  private readonly quadScene: THREE.Scene;
  private readonly quadCamera: THREE.OrthographicCamera;
  private readonly quadGeo: THREE.PlaneGeometry;
  private readonly quadMat: THREE.ShaderMaterial;
  private readonly quadMesh: THREE.Mesh;

  private preset: CrtPreset = 'mid';
  private renderWidth = 480;
  private renderHeight = 270;

  constructor(renderer: THREE.WebGLRenderer, viewportWidth: number, viewportHeight: number) {
    this.renderer = renderer;
    // Aggregate draw calls and triangles across the 3D scene pass and composite quad pass
    this.renderer.info.autoReset = false;

    this.supportsHalfFloat =
      renderer.extensions.has('EXT_color_buffer_half_float') ||
      renderer.extensions.has('EXT_color_buffer_float');

    this.computeTargetSize(viewportWidth, viewportHeight);
    this.renderTarget = this.createRenderTarget(this.renderWidth, this.renderHeight);

    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);
    this.quadMat = new THREE.ShaderMaterial({
      vertexShader: CRT_VERTEX_SHADER,
      fragmentShader: CRT_FRAGMENT_SHADER,
      uniforms: {
        tDiffuse: { value: this.renderTarget.texture },
        uResolution: { value: new THREE.Vector2(this.renderWidth, this.renderHeight) },
        uScanlineStrength: { value: 0.11 },
        uDitherStrength: { value: 2.0 / 255.0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(this.quadGeo, this.quadMat);
    this.quadMesh.frustumCulled = false;
    this.quadScene.add(this.quadMesh);
  }

  private createRenderTarget(width: number, height: number): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      generateMipmaps: false,
      depthBuffer: true,
      type: this.supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      colorSpace: THREE.NoColorSpace,
    });
  }

  private computeTargetSize(viewportWidth: number, viewportHeight: number): void {
    const safeW = Math.max(1, viewportWidth);
    const safeH = Math.max(1, viewportHeight);
    const aspect = safeW / safeH;
    const baseH = PRESET_HEIGHT[this.preset];
    if (aspect < 1.0) {
      // On narrow portrait viewports (e.g. 390x844), keep horizontal width >= 324px
      // at default mid preset so ScreenSurface terminal glyphs stay razor-sharp.
      const minPortraitW = Math.round(baseH * 1.2);
      this.renderWidth = Math.max(1, minPortraitW);
      this.renderHeight = Math.max(1, Math.round(minPortraitW / aspect));
      return;
    }
    this.renderHeight = baseH;
    this.renderWidth = Math.max(1, Math.round(baseH * aspect));
  }

  public setSize(viewportWidth: number, viewportHeight: number): void {
    const prevW = this.renderWidth;
    const prevH = this.renderHeight;
    this.computeTargetSize(viewportWidth, viewportHeight);
    if (this.renderWidth !== prevW || this.renderHeight !== prevH) {
      const oldTarget = this.renderTarget;
      const nextTarget = this.createRenderTarget(this.renderWidth, this.renderHeight);
      this.renderTarget = nextTarget;
      this.quadMat.uniforms.tDiffuse.value = nextTarget.texture;
      this.quadMat.uniforms.uResolution.value.set(this.renderWidth, this.renderHeight);
      oldTarget.dispose();
    }
  }

  public setPreset(preset: CrtPreset, viewportWidth: number, viewportHeight: number): void {
    this.preset = preset;
    this.setSize(viewportWidth, viewportHeight);
  }

  public getPreset(): CrtPreset {
    return this.preset;
  }

  public getResolution(): { width: number; height: number } {
    return { width: this.renderWidth, height: this.renderHeight };
  }

  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.info.reset();
    this.renderer.setRenderTarget(this.renderTarget);
    this.renderer.clear();
    this.renderer.render(scene, camera);

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  public dispose(): void {
    this.renderer.info.autoReset = true;
    this.renderTarget.dispose();
    this.quadGeo.dispose();
    this.quadMat.dispose();
  }
}
