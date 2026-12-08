import * as THREE from 'three';

export interface TerrainPaletteColors {
  nearDark: THREE.Color;
  nearLightA: THREE.Color;
  nearLightB: THREE.Color;
  midTint: THREE.Color;
  midDarkTint: THREE.Color;
  farDark: THREE.Color;
  farLightA: THREE.Color;
  farLightB: THREE.Color;
}

export interface TerrainController {
  mesh: THREE.Mesh;
  applyPalette(colors: TerrainPaletteColors): void;
  dispose(): void;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes deterministic terrain height at world coordinates (x, z).
 * Smoothly flattened within radius r < 8.0m and gradually eased out to r = 22.0m
 * so PedestalBase sits flush on a smooth foreground plain with zero crater depression,
 * framed by rolling green-teal perimeter hills and a distant pink-misted horizon ridge.
 */
export function getTerrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r <= 8.0) {
    return 0.0;
  }

  const plateau = smoothstep(8.0, 22.0, r);

  // Broad gentle rolling undulations clamped non-negative near the foreground plain
  const wave1 = Math.sin(x * 0.072 + 0.35) * Math.cos(z * 0.065 - 0.2) * 0.65;
  const wave2 = Math.sin(x * 0.11 - z * 0.085 + 0.8) * 0.26;
  const wave3 = Math.cos(x * 0.04 + z * 0.045 - 0.25) * 0.35;
  const baseWaves = Math.max(0.0, wave1 + wave2 + wave3 + 0.22);

  // Sculpted perimeter rolling hills matching hero_mockup, environment_style, and cv_floating_view
  const leftPalmRidge =
    Math.exp(-Math.pow((x + 24.5) / 17.0, 2) - Math.pow((z + 46.0) / 16.0, 2)) * 2.15;
  // Broad left hillside sweeping gently beneath the monolith without crowding cv_view or orbit sky
  const monoLeftHill =
    Math.exp(-Math.pow((x + 24.0) / 14.5, 2) - Math.pow((z + 8.0) / 18.0, 2)) * 1.15;
  const leftFarSweep =
    Math.exp(-Math.pow((x + 28.0) / 14.0, 2) - Math.pow((z + 24.0) / 16.0, 2)) * 1.05;
  const rightSunRidge =
    Math.exp(-Math.pow((x - 22.0) / 17.0, 2) - Math.pow((z + 38.0) / 15.0, 2)) * 0.55;
  const farCenterSwell =
    Math.exp(-Math.pow((x + 4.0) / 20.0, 2) - Math.pow((z + 46.0) / 14.0, 2)) * 0.55;

  // Distant pink-misted horizon ridge gently bounding the valley without blocking the sun disc
  const farHorizonRidge =
    Math.exp(-Math.pow((z + 64.0) / 11.5, 2)) * (2.1 + 0.55 * Math.sin(x * 0.065 + 0.8));

  // Gentle perimeter rise framing the left/far valley while keeping +Z approach smooth
  const valleyFlank = smoothstep(20.0, 46.0, Math.abs(x)) * smoothstep(22.0, -10.0, z) * 0.95;
  const farLift = smoothstep(20.0, 50.0, Math.max(0, -z)) * 0.7;

  return (
    plateau *
    (baseWaves +
      leftPalmRidge +
      monoLeftHill +
      leftFarSweep +
      rightSunRidge +
      farCenterSwell +
      farHorizonRidge +
      valleyFlank +
      farLift)
  );
}

/**
 * Creates the 160m x 160m rolling checkered vaporwave terrain mesh.
 * Uses MeshStandardMaterial + onBeforeCompile for crisp world-space anti-aliased checkers
 * transitioning organically from a broad foreground purple-magenta valley through a warm
 * golden-peach sunset band into distant acid-lime, teal, and indigo hills.
 */
export function createVaporwaveTerrain(): TerrainController {
  const size = 160;
  const segments = 128;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);

  const posAttr = geometry.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, getTerrainHeight(x, z));
  }
  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();

  // Calibrated pre-ACES colors so near dark lands at #230A3B and far hills land at #7AE582 / #3B8675 / #2A194D
  const uniforms = {
    uTileSize: { value: 2.15 },
    uNearDark: { value: new THREE.Color('#3B1564') },
    uNearLightA: { value: new THREE.Color('#C436E0') },
    uNearLightB: { value: new THREE.Color('#8A24B4') },
    uMidTint: { value: new THREE.Color('#FF8042') },
    uMidDarkTint: { value: new THREE.Color('#70225A') },
    uFarDark: { value: new THREE.Color('#3C266C') },
    uFarLightA: { value: new THREE.Color('#7AE582') },
    uFarLightB: { value: new THREE.Color('#3B8675') },
  };

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
  });

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vTerrainWorldPos;
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        /* glsl */ `
        #include <worldpos_vertex>
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vTerrainWorldPos;
        uniform float uTileSize;
        uniform vec3 uNearDark;
        uniform vec3 uNearLightA;
        uniform vec3 uNearLightB;
        uniform vec3 uMidTint;
        uniform vec3 uMidDarkTint;
        uniform vec3 uFarDark;
        uniform vec3 uFarLightA;
        uniform vec3 uFarLightB;

        // Filtered box checkerboard (Inigo Quilez) preventing grazing-angle moire stripes
        float checkersGradBox(vec2 p, vec2 ddx, vec2 ddy) {
          vec2 w = clamp(max(abs(ddx), abs(ddy)), vec2(0.001), vec2(0.65));
          vec2 i = 2.0 * (abs(fract((p - 0.5 * w) * 0.5) - 0.5) - abs(fract((p + 0.5 * w) * 0.5) - 0.5)) / w;
          return 0.5 - 0.5 * i.x * i.y;
        }
        `
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        #include <map_fragment>
        vec2 coord = vTerrainWorldPos.xz / uTileSize;
        vec2 ddx = dFdx(coord);
        vec2 ddy = dFdy(coord);
        float chk = checkersGradBox(coord, ddx, ddy);

        // Broad purple-magenta valley across +Z approach corridor;
        // smooth transition onto left flank hills (-X) and distant -Z horizon
        float xScale = mix(0.86, 1.12, smoothstep(18.0, -8.0, vTerrainWorldPos.z));
        float leftBoost = smoothstep(-6.0, -18.0, vTerrainWorldPos.x) * 3.5;
        float flankMetric = max(abs(vTerrainWorldPos.x) * xScale + leftBoost, max(0.0, -vTerrainWorldPos.z) * 0.92);
        float hillLift = max(0.0, vTerrainWorldPos.y) * 2.6;
        float waveEdge = sin(vTerrainWorldPos.x * 0.08 + vTerrainWorldPos.z * 0.07) * 2.2;
        float farMix = smoothstep(10.5, 25.0, flankMetric + hillLift + waveEdge);

        // Subtle variation between magenta-bright / mid-violet near, and rich 3-tone lime/teal/indigo far
        float nearVar = clamp(0.5 + 0.5 * sin(vTerrainWorldPos.x * 0.15 + vTerrainWorldPos.z * 0.13), 0.0, 1.0);
        vec3 nearLight = mix(uNearLightA, uNearLightB, smoothstep(5.0, 18.0, flankMetric) * 0.42 + nearVar * 0.22);

        vec2 cellId = floor(coord);
        float cellTone = 0.5 + 0.5 * sin(cellId.x * 0.75 + cellId.y * 0.65);
        float farVar = clamp(0.5 + 0.5 * cos(vTerrainWorldPos.x * 0.12 - vTerrainWorldPos.z * 0.11 + vTerrainWorldPos.y * 0.6), 0.0, 1.0);
        vec3 farLight = mix(uFarLightA, uFarLightB, clamp(farVar * 0.62 + cellTone * 0.38, 0.0, 1.0));
        vec3 farDark = mix(uFarDark, uFarLightB * 0.55, farVar * 0.28);

        // Smooth warm coral-amber sunset gradient across the purple-to-lime valley transition
        float transitionBand = exp(-pow((farMix - 0.44) * 2.1, 2.0));
        vec3 lightTile = mix(nearLight, farLight, farMix);
        lightTile = mix(lightTile, uMidTint, transitionBand * 0.52);

        vec3 darkTile = mix(uNearDark, farDark, farMix);
        darkTile = mix(darkTile, uMidDarkTint, transitionBand * 0.42);
        vec3 tileColor = mix(darkTile, lightTile, chk) * 0.94;

        diffuseColor.rgb *= tileColor;
        `
      );
  };

  material.customProgramCacheKey = () => 'vaporwave_terrain_v2';

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'VaporwaveTerrain';
  mesh.receiveShadow = true;
  mesh.castShadow = false;

  return {
    mesh,
    applyPalette(colors: TerrainPaletteColors) {
      uniforms.uNearDark.value.copy(colors.nearDark);
      uniforms.uNearLightA.value.copy(colors.nearLightA);
      uniforms.uNearLightB.value.copy(colors.nearLightB);
      uniforms.uMidTint.value.copy(colors.midTint);
      uniforms.uMidDarkTint.value.copy(colors.midDarkTint);
      uniforms.uFarDark.value.copy(colors.farDark);
      uniforms.uFarLightA.value.copy(colors.farLightA);
      uniforms.uFarLightB.value.copy(colors.farLightB);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
