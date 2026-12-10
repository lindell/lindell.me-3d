import * as THREE from 'three';

export interface SkySunPaletteColors {
  skyZenith: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  sunTop: THREE.Color;
  sunBottom: THREE.Color;
  sunGlow: THREE.Color;
}

export interface SkySunController {
  mesh: THREE.Mesh;
  update(elapsedSeconds: number): void;
  setSunDirection(dir: THREE.Vector3): void;
  setSunRadius(radius: number): void;
  setEclipse(amount: number): void;
  setSkyDim(dim: number): void;
  setSkyColors(colors: {
    skyZenith: THREE.Color;
    skyMid: THREE.Color;
    skyHorizon: THREE.Color;
  }): void;
  applyPalette(colors: SkySunPaletteColors): void;
  dispose(): void;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vLocalDir;

  void main() {
    vLocalDir = normalize(position);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSkyZenith;
  uniform vec3 uSkyMid;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSunTop;
  uniform vec3 uSunBottom;
  uniform vec3 uSunGlow;
  uniform vec3 uSunDir;
  uniform float uSunRadius;
  uniform float uEclipse;
  uniform float uSkyDim;
  uniform float uTime;

  varying vec3 vLocalDir;

  void main() {
    vec3 dir = normalize(vLocalDir);

    // Map visible sky elevation [0.0 .. 0.30] cleanly across the 3-stop sunset gradient
    float h = clamp(dir.y, -0.05, 0.35);
    float bandedH = mix(h, floor(h * 110.0) / 110.0, 0.25);

    float tMid = smoothstep(-0.01, 0.13, bandedH);
    float tZenith = smoothstep(0.11, 0.29, bandedH);

    vec3 skyCol = mix(uSkyHorizon, uSkyMid, tMid);
    skyCol = mix(skyCol, uSkyZenith, tZenith);

    // Subtle horizontal atmospheric banding matching vaporwave sky aesthetic
    float bandWave = sin(dir.y * 220.0) * 0.012;
    skyCol *= (1.0 + bandWave);

    // Dim sky smoothly during solar eclipse or deep sunset
    skyCol *= mix(1.0, 0.42, clamp(uSkyDim, 0.0, 1.0));

    // Vaporwave giant sun disc + soft halo
    vec3 sunDir = normalize(uSunDir);
    float cosAng = clamp(dot(dir, sunDir), -1.0, 1.0);
    float ang = acos(cosAng);

    // Tight warm sun corona + subtle horizon glow without washing out the pink sky
    float radiusScale = max(0.35, uSunRadius / 0.14);
    float halo = exp(-ang * (7.5 / sqrt(radiusScale))) * 0.16 + exp(-max(0.0, ang - uSunRadius) * 20.0) * 0.34;
    skyCol += uSunGlow * halo * mix(1.0, 0.65, uEclipse);

    // Soft-edged sun disc with saturated yellow-to-peach gradient + 3.0s harmonic micro-shimmer
    float edgeSoftness = 0.005;
    float discMask = 1.0 - smoothstep(uSunRadius - edgeSoftness, uSunRadius + edgeSoftness, ang);

    // Normalized vertical coordinate across the visible portion of the sun above the horizon
    float visibleBottom = max(sunDir.y - uSunRadius, -0.015);
    float visibleTop = sunDir.y + uSunRadius;
    float sunV = clamp((dir.y - visibleBottom) / max(visibleTop - visibleBottom, 0.001), 0.0, 1.0);
    float shimmer = sin(dir.y * 160.0 - uTime * 2.0943951) * 0.014 * (1.0 - sunV);
    vec3 sunCol = mix(uSunBottom, uSunTop, smoothstep(0.05, 0.85, sunV + shimmer));

    vec3 finalCol = mix(skyCol, sunCol, discMask);

    // Total solar eclipse occultation disc + blazing corona ring
    if (uEclipse > 0.001) {
      vec3 worldUp = abs(sunDir.y) > 0.95 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
      vec3 sunRight = normalize(cross(worldUp, sunDir));
      vec3 sunUp = cross(sunDir, sunRight);

      float moonOffset = (1.0 - uEclipse) * (uSunRadius * 2.15);
      vec3 moonDir = normalize(sunDir + sunRight * moonOffset * 0.85 + sunUp * moonOffset * 0.45);
      float moonAng = acos(clamp(dot(dir, moonDir), -1.0, 1.0));
      float moonRadius = uSunRadius * 0.955;
      float moonMask =
        (1.0 - smoothstep(moonRadius - 0.004, moonRadius + 0.004, moonAng)) *
        smoothstep(0.0, 0.08, uEclipse);

      float ringDist = abs(ang - uSunRadius);
      float polarAng = atan(dot(dir, sunUp), dot(dir, sunRight));
      float coronaFlame = 0.84 + 0.16 * sin(polarAng * 6.0 + uTime * 1.4);
      float coronaFalloff = 26.0 / max(radiusScale, 0.65);
      float corona = exp(-ringDist * coronaFalloff) * 0.95 * uEclipse * coronaFlame;
      vec3 coronaCol = mix(uSunGlow, uSunTop, 0.45);

      finalCol += coronaCol * corona;
      vec3 moonCore = vec3(0.025, 0.008, 0.055);
      finalCol = mix(finalCol, moonCore, moonMask);
    }

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

/**
 * Creates the procedural sunset sky dome and glowing vaporwave sun disc.
 */
export function createSkySunDome(): SkySunController {
  const geometry = new THREE.SphereGeometry(120, 48, 32);

  // Calibrated pre-ACES stops so post-ACES + scanlines match #FF4FA0 -> #FF7EB6 -> #F8A9C2
  // and sun retains saturated #FFE46B -> #FF9B54 luminance without ACES highlight desaturation
  const uniforms = {
    uSkyZenith: { value: new THREE.Color('#F22682') },
    uSkyMid: { value: new THREE.Color('#FA559F') },
    uSkyHorizon: { value: new THREE.Color('#FA88B6') },
    uSunTop: { value: new THREE.Color('#FFD218').multiplyScalar(0.92) },
    uSunBottom: { value: new THREE.Color('#FF5A24').multiplyScalar(0.92) },
    uSunGlow: { value: new THREE.Color('#FF8C52') },
    uSunDir: { value: new THREE.Vector3(0.28, 0.056, -0.958).normalize() },
    uSunRadius: { value: 0.14 },
    uEclipse: { value: 0.0 },
    uSkyDim: { value: 0.0 },
    uTime: { value: 0.0 },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'SkySunDome';
  mesh.frustumCulled = false;

  return {
    mesh,
    update(elapsedSeconds: number) {
      uniforms.uTime.value = elapsedSeconds;
    },
    setSunDirection(dir: THREE.Vector3) {
      uniforms.uSunDir.value.copy(dir).normalize();
    },
    setSunRadius(radius: number) {
      uniforms.uSunRadius.value = radius;
    },
    setEclipse(amount: number) {
      uniforms.uEclipse.value = THREE.MathUtils.clamp(amount, 0, 1);
    },
    setSkyDim(dim: number) {
      uniforms.uSkyDim.value = THREE.MathUtils.clamp(dim, 0, 1);
    },
    setSkyColors(colors) {
      uniforms.uSkyZenith.value.copy(colors.skyZenith);
      uniforms.uSkyMid.value.copy(colors.skyMid);
      uniforms.uSkyHorizon.value.copy(colors.skyHorizon);
    },
    applyPalette(colors: SkySunPaletteColors) {
      uniforms.uSkyZenith.value.copy(colors.skyZenith);
      uniforms.uSkyMid.value.copy(colors.skyMid);
      uniforms.uSkyHorizon.value.copy(colors.skyHorizon);
      uniforms.uSunTop.value.copy(colors.sunTop);
      uniforms.uSunBottom.value.copy(colors.sunBottom);
      uniforms.uSunGlow.value.copy(colors.sunGlow);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
