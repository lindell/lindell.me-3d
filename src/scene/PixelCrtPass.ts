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
  uniform float uWorldDarkness;
  uniform float uBlackout;
  uniform float uVoidActive;

  varying vec2 vUv;

  const vec3 VOID_SRGB = vec3(5.0 / 255.0, 2.0 / 255.0, 10.0 / 255.0);

  // Isolates warm glowing eye pixels while excluding cool ash-lavender teeth and dark void
  float warmEyeWeight(vec3 col) {
    return smoothstep(0.32, 0.92, col.r) * smoothstep(0.10, 0.36, col.r - col.b);
  }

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
    vec2 activeRes = uVoidActive > 0.5
      ? max(vec2(1.0), floor(uResolution / 3.15))
      : uResolution;

    // Snap UV to exact low-res pixel grid centers for crisp nearest-neighbor upscaling
    vec2 pixelUv = (floor(vUv * activeRes) + 0.5) / activeRes;
    gl_FragColor = texture2D(tDiffuse, pixelUv);

    if (uVoidActive > 0.5 && uBlackout < 0.999) {
      vec2 subStep = 0.28 / activeRes;
      vec3 cCenter = gl_FragColor.rgb;
      vec3 cTL = texture2D(tDiffuse, clamp(pixelUv + vec2(-subStep.x,  subStep.y), 0.0, 1.0)).rgb;
      vec3 cTR = texture2D(tDiffuse, clamp(pixelUv + vec2( subStep.x,  subStep.y), 0.0, 1.0)).rgb;
      vec3 cBL = texture2D(tDiffuse, clamp(pixelUv + vec2(-subStep.x, -subStep.y), 0.0, 1.0)).rgb;
      vec3 cBR = texture2D(tDiffuse, clamp(pixelUv + vec2( subStep.x, -subStep.y), 0.0, 1.0)).rgb;

      // Preserve razor-sharp dark pupils and crisp eye pixels; box-average sub-texels on non-eye
      // geometry so chunky pixel teeth get stepped retro silhouette blocks without thin-tip dropout.
      float centerEye = warmEyeWeight(cCenter);
      float isDarkCenter = step(cCenter.r, 0.08);
      vec3 blockAvg = (cCenter * 2.0 + cTL + cTR + cBL + cBR) / 6.0;
      float avgEye = warmEyeWeight(blockAvg);

      vec2 texel = 1.0 / activeRes;
      // Keep enclosed square pupils 100% #05020A at every zoom distance
      float wR = max(
        warmEyeWeight(texture2D(tDiffuse, clamp(pixelUv + vec2(1.0, 0.0) * texel, 0.0, 1.0)).rgb),
        max(
          warmEyeWeight(texture2D(tDiffuse, clamp(pixelUv + vec2(2.2, 0.0) * texel, 0.0, 1.0)).rgb),
          warmEyeWeight(texture2D(tDiffuse, clamp(pixelUv + vec2(3.8, 0.0) * texel, 0.0, 1.0)).rgb)
        )
      );
      float wL = max(
        warmEyeWeight(texture2D(tDiffuse, clamp(pixelUv + vec2(-1.0, 0.0) * texel, 0.0, 1.0)).rgb),
        max(
          warmEyeWeight(texture2D(tDiffuse, clamp(pixelUv + vec2(-2.2, 0.0) * texel, 0.0, 1.0)).rgb),
          warmEyeWeight(texture2D(tDiffuse, clamp(pixelUv + vec2(-3.8, 0.0) * texel, 0.0, 1.0)).rgb)
        )
      );
      float wU = max(
        warmEyeWeight(texture2D(tDiffuse, clamp(pixelUv + vec2(0.0, 1.0) * texel, 0.0, 1.0)).rgb),
        max(
          warmEyeWeight(texture2D(tDiffuse, clamp(pixelUv + vec2(0.0, 2.2) * texel, 0.0, 1.0)).rgb),
          warmEyeWeight(texture2D(tDiffuse, clamp(pixelUv + vec2(0.0, 3.8) * texel, 0.0, 1.0)).rgb)
        )
      );
      float wD = max(
        warmEyeWeight(texture2D(tDiffuse, clamp(pixelUv + vec2(0.0, -1.0) * texel, 0.0, 1.0)).rgb),
        max(
          warmEyeWeight(texture2D(tDiffuse, clamp(pixelUv + vec2(0.0, -2.2) * texel, 0.0, 1.0)).rgb),
          warmEyeWeight(texture2D(tDiffuse, clamp(pixelUv + vec2(0.0, -3.8) * texel, 0.0, 1.0)).rgb)
        )
      );
      float enclosed = min(min(wR, wL), min(wU, wD));
      float isPupil = smoothstep(0.08, 0.30, enclosed) * isDarkCenter;
      float pupilGuard = 1.0 - isPupil;

      float useSharpEye = clamp(max(centerEye, isPupil), 0.0, 1.0);
      vec3 baseCol = mix(blockAvg, cCenter, useSharpEye);

      // Pull non-eye monster features (teeth & throat) deeper into the dark void:
      // steeper contrast curve + soft radial darkness falloff toward outer mouth edges.
      float nonEyeMask = 1.0 - smoothstep(0.08, 0.45, max(centerEye, avgEye));
      vec2 centered = (pixelUv - vec2(0.5, 0.36)) * vec2(1.42, 1.0);
      float radialShadow = mix(1.0, 0.28, smoothstep(0.20, 0.56, length(centered)));
      vec3 darkenedMonster = pow(max(baseCol, vec3(0.0)), vec3(1.14)) * radialShadow;
      gl_FragColor.rgb = mix(baseCol, darkenedMonster, nonEyeMask);

      float innerGlow = 0.0;
      float outerGlow = 0.0;
      for (int i = 0; i < 8; i++) {
        float ang = float(i) * 0.78539816;
        vec2 dir = vec2(cos(ang), sin(ang));
        innerGlow += warmEyeWeight(texture2D(tDiffuse, clamp(pixelUv + dir * (0.9 * texel), 0.0, 1.0)).rgb);
        innerGlow += warmEyeWeight(texture2D(tDiffuse, clamp(pixelUv + dir * (1.7 * texel), 0.0, 1.0)).rgb) * 0.65;
        outerGlow += warmEyeWeight(texture2D(tDiffuse, clamp(pixelUv + dir * (2.6 * texel), 0.0, 1.0)).rgb);
        outerGlow += warmEyeWeight(texture2D(tDiffuse, clamp(pixelUv + dir * (3.8 * texel), 0.0, 1.0)).rgb) * 0.50;
      }
      innerGlow /= 13.2;
      outerGlow /= 12.0;

      float selfMask = 1.0 - smoothstep(0.05, 0.35, warmEyeWeight(gl_FragColor.rgb));
      vec3 haloColor = vec3(1.0, 0.20, 0.04) * innerGlow * 0.18 + vec3(0.85, 0.07, 0.03) * outerGlow * 0.12;
      gl_FragColor.rgb += haloColor * pupilGuard * selfMask;
    }

    #include <tonemapping_fragment>
    #include <colorspace_fragment>

    if (uVoidActive > 0.5) {
      gl_FragColor.rgb = max(gl_FragColor.rgb, VOID_SRGB);
    }

    // Apply subtle 4x4 Bayer dithering and horizontal CRT scanlines in perceptual sRGB space
    vec2 lowResFrag = floor(vUv * activeRes);
    gl_FragColor.rgb += bayer4x4(lowResFrag) * uDitherStrength;

    float scanWave = 0.5 - 0.5 * cos(vUv.y * uResolution.y * 6.2831853);
    float scanFactor = 1.0 - uScanlineStrength * scanWave;
    gl_FragColor.rgb *= scanFactor;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, VOID_SRGB, clamp(uWorldDarkness, 0.0, 1.0));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, VOID_SRGB, clamp(uBlackout, 0.0, 1.0));
    gl_FragColor.rgb = clamp(gl_FragColor.rgb, 0.0, 1.0);
  }
`;

const SCREEN_OVERLAY_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewPos;

  void main() {
    vUv = uv;
    vViewNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SCREEN_OVERLAY_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uScreenTex;
  uniform vec2 uTexSize;
  uniform float uScanlineStrength;
  uniform float uWorldDarkness;

  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewPos;

  const vec3 VOID_SRGB = vec3(5.0 / 255.0, 2.0 / 255.0, 10.0 / 255.0);

  void main() {
    vec2 centered = vUv * 2.0 - 1.0;

    // Classic convex CRT barrel curvature — bows text rows & scanlines gently outward
    // while keeping all 40x16 characters comfortably inside the rounded glass aperture.
    vec2 curveK = vec2(0.11, 0.14);
    vec2 warpedCentered = centered * (0.955 + curveK * centered.yx * centered.yx);
    vec2 warpedUv = warpedCentered * 0.5 + 0.5;

    // Soft superellipse rounded CRT tube corner mask
    vec2 absC = abs(warpedCentered);
    float cornerDist = pow(pow(absC.x, 8.0) + pow(absC.y, 8.0), 0.125);
    float tubeMask = 1.0 - smoothstep(0.985, 1.015, cornerDist);

    // Sharp pixel-art anti-aliased texel sampling on warped UVs: keeps 1px retro bitmap
    // strokes razor-sharp and uniform along the convex curve without blur or shimmer.
    vec2 texel = warpedUv * uTexSize;
    vec2 seam = floor(texel + 0.5);
    vec2 fw = max(fwidth(texel), vec2(1e-4));
    vec2 sharpUv = clamp((seam + clamp((texel - seam) / fw, -0.5, 0.5)) / uTexSize, 0.0, 1.0);

    vec3 texCol = texture2D(uScreenTex, sharpUv).rgb;
    vec3 outerGlass = vec3(0.004, 0.001, 0.010);
    vec3 col = mix(outerGlass, texCol, tubeMask);

    // View-dependent convex 3D CRT glass dome shading driven by smooth mesh normals
    vec3 N = normalize(vViewNormal);
    vec3 V = normalize(-vViewPos);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);

    // Curved overhead/upper-left specular highlight across the glass bulge
    vec3 L = normalize(vec3(-0.30, 0.46, 0.84));
    vec3 H = normalize(L + V);
    float specBroad = pow(max(dot(N, H), 0.0), 12.0);
    float specTight = pow(max(dot(N, H), 0.0), 56.0);
    col += (vec3(0.030, 0.018, 0.052) * specBroad + vec3(0.048, 0.036, 0.068) * specTight);

    // Subtle convex Fresnel rim darkening + glass edge vignette
    float fresnel = pow(1.0 - ndotv, 2.2);
    float vig = 1.0 - 0.24 * smoothstep(0.40, 1.35, dot(centered, centered));
    col *= vig * (1.0 - 0.35 * fresnel);

    gl_FragColor = vec4(col, 1.0);

    #include <colorspace_fragment>

    // Matching subtle horizontal CRT scanlines curving along the convex tube
    float scanWave = 0.5 - 0.5 * cos(warpedUv.y * uTexSize.y * 6.2831853);
    gl_FragColor.rgb *= (1.0 - uScanlineStrength * scanWave * tubeMask);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, VOID_SRGB, clamp(uWorldDarkness, 0.0, 1.0));
    gl_FragColor.rgb = clamp(gl_FragColor.rgb, 0.0, 1.0);
  }
`;

export interface HighResScreenOverlayConfig {
  screenMesh: THREE.Mesh;
  occluderMeshes: THREE.Mesh[];
  screenTexture: THREE.Texture;
  textureWidth: number;
  textureHeight: number;
}

interface OverlayProxyBinding {
  source: THREE.Mesh;
  proxy: THREE.Mesh;
}

/**
 * Full-screen low-resolution pixelation and horizontal CRT scanline post-pass,
 * paired with a depth-occluded selective high-resolution CRT screen pass so the
 * 3D vaporwave world stays chunky low-res while terminal pixel text stays crisp.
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

  private readonly overlayScene: THREE.Scene;
  private readonly depthOccluderMat: THREE.MeshBasicMaterial;
  private screenOverlayMat: THREE.ShaderMaterial | null = null;
  private overlayBindings: OverlayProxyBinding[] = [];

  private preset: CrtPreset = 'mid';
  private renderWidth = 480;
  private renderHeight = 270;

  private worldDarkness = 0;
  private blackout = 0;
  private voidScene: THREE.Scene | null = null;
  private voidCamera: THREE.Camera | null = null;
  private voidOverlayActiveFn: (() => boolean) | null = null;
  private readonly voidClearColor = new THREE.Color('#05020A');
  private readonly savedClearColor = new THREE.Color();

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
        uWorldDarkness: { value: 0.0 },
        uBlackout: { value: 0.0 },
        uVoidActive: { value: 0.0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(this.quadGeo, this.quadMat);
    this.quadMesh.frustumCulled = false;
    this.quadScene.add(this.quadMesh);

    this.overlayScene = new THREE.Scene();
    this.depthOccluderMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
    });
  }

  /**
   * Registers the CRT ScreenSurface and its workstation occluder meshes for the
   * selective native-resolution pass (shares existing geometries: zero extra GPU buffers).
   */
  public setScreenOverlay(config: HighResScreenOverlayConfig): void {
    this.clearScreenOverlay();

    this.screenOverlayMat = new THREE.ShaderMaterial({
      vertexShader: SCREEN_OVERLAY_VERTEX_SHADER,
      fragmentShader: SCREEN_OVERLAY_FRAGMENT_SHADER,
      uniforms: {
        uScreenTex: { value: config.screenTexture },
        uTexSize: { value: new THREE.Vector2(config.textureWidth, config.textureHeight) },
        uScanlineStrength: { value: 0.1 },
        uWorldDarkness: { value: this.worldDarkness },
      },
      depthTest: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });

    for (const occluder of config.occluderMeshes) {
      const proxy = new THREE.Mesh(occluder.geometry, this.depthOccluderMat);
      proxy.matrixAutoUpdate = false;
      proxy.renderOrder = 0;
      this.overlayScene.add(proxy);
      this.overlayBindings.push({ source: occluder, proxy });
    }

    const screenProxy = new THREE.Mesh(config.screenMesh.geometry, this.screenOverlayMat);
    screenProxy.matrixAutoUpdate = false;
    screenProxy.renderOrder = 1;
    this.overlayScene.add(screenProxy);
    this.overlayBindings.push({ source: config.screenMesh, proxy: screenProxy });
  }

  private clearScreenOverlay(): void {
    for (const binding of this.overlayBindings) {
      this.overlayScene.remove(binding.proxy);
    }
    this.overlayBindings = [];
    if (this.screenOverlayMat) {
      this.screenOverlayMat.dispose();
      this.screenOverlayMat = null;
    }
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

  public setDarkness(worldDarkness: number, blackout: number): void {
    this.worldDarkness = THREE.MathUtils.clamp(worldDarkness, 0, 1);
    this.blackout = THREE.MathUtils.clamp(blackout, 0, 1);
  }

  public setVoidOverlay(
    voidScene: THREE.Scene | null,
    voidCamera: THREE.Camera | null,
    isActive: (() => boolean) | null
  ): void {
    this.voidScene = voidScene;
    this.voidCamera = voidCamera;
    this.voidOverlayActiveFn = isActive;
  }

  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.info.reset();

    const voidActive = Boolean(
      this.voidScene && this.voidCamera && this.voidOverlayActiveFn?.()
    );

    // Pass 1: Low-res vaporwave 3D world (or pitch-black void clear when void overlay is active)
    this.renderer.setRenderTarget(this.renderTarget);
    if (voidActive) {
      this.renderer.getClearColor(this.savedClearColor);
      const prevAlpha = this.renderer.getClearAlpha();
      this.renderer.setClearColor(this.voidClearColor, 1);
      this.renderer.clear();
      this.renderer.setClearColor(this.savedClearColor, prevAlpha);

      // Pass 1B: Render void guardian directly into the same low-res pixel target
      if (this.blackout < 0.999 && this.voidScene && this.voidCamera) {
        const prevAutoClear = this.renderer.autoClear;
        this.renderer.autoClear = false;
        this.renderer.clearDepth();
        this.renderer.render(this.voidScene, this.voidCamera);
        this.renderer.autoClear = prevAutoClear;
      }
    } else {
      this.renderer.clear();
      if (this.worldDarkness < 0.999) {
        this.renderer.render(scene, camera);
      }
    }

    // Pass 2: Fullscreen nearest-neighbor pixelation + dithering + scanlines + void/blackout fade
    this.quadMat.uniforms.uWorldDarkness.value = voidActive ? 0.0 : this.worldDarkness;
    this.quadMat.uniforms.uBlackout.value = this.blackout;
    this.quadMat.uniforms.uVoidActive.value = voidActive ? 1.0 : 0.0;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCamera);

    // Pass 3: Selective high-res CRT screen with native depth occlusion against monitor bezel
    if (
      !voidActive &&
      this.worldDarkness < 0.999 &&
      this.blackout < 0.999 &&
      this.overlayBindings.length > 0 &&
      this.screenOverlayMat
    ) {
      this.screenOverlayMat.uniforms.uWorldDarkness.value = this.worldDarkness;
      for (const binding of this.overlayBindings) {
        binding.proxy.matrix.copy(binding.source.matrixWorld);
        binding.proxy.matrixWorld.copy(binding.source.matrixWorld);
        binding.proxy.visible = binding.source.visible;
      }

      const prevAutoClear = this.renderer.autoClear;
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      this.renderer.render(this.overlayScene, camera);
      this.renderer.autoClear = prevAutoClear;
    }
  }

  public dispose(): void {
    this.clearScreenOverlay();
    this.depthOccluderMat.dispose();
    this.renderer.info.autoReset = true;
    this.renderTarget.dispose();
    this.quadGeo.dispose();
    this.quadMat.dispose();
  }
}
