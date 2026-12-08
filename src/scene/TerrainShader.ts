import * as THREE from 'three';

export interface TerrainController {
  mesh: THREE.Mesh;
  dispose(): void;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes deterministic terrain height at world coordinates (x, z).
 * Smoothly flattened within radius r < 5.0m around (0, 0) so PedestalBase sits flush on Y = 0.
 */
export function getTerrainHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r <= 5.0) {
    return 0.0;
  }
  // Keep near foreground smoothly low so distant lime-teal hills remain clearly visible on both sides
  const plateau = smoothstep(5.0, 13.5, r);

  const wave1 = Math.sin(x * 0.08 + 0.4) * Math.cos(z * 0.07 - 0.25) * 0.72;
  const wave2 = Math.sin(x * 0.13 - z * 0.095 + 0.9) * 0.32;
  const wave3 = Math.cos(x * 0.045 + z * 0.05 - 0.3) * 0.4;

  // Flanking green-teal hill silhouettes on both left (palm ridge) and right flanks
  const leftRidge =
    Math.exp(-Math.pow((x + 17.5) / 11.5, 2) - Math.pow((z + 32.0) / 14.0, 2)) * 1.18;
  const rightFlankHill =
    Math.exp(-Math.pow((x - 16.5) / 12.0, 2) - Math.pow((z + 28.0) / 13.5, 2)) * 0.95;

  const baseLift = smoothstep(13.0, 38.0, r) * 0.55;
  return plateau * (wave1 + wave2 + wave3 + leftRidge + rightFlankHill + baseLift);
}

/**
 * Creates the 160m x 160m rolling checkered vaporwave terrain mesh.
 * Uses MeshStandardMaterial + onBeforeCompile for crisp world-space anti-aliased checkers
 * with full directional/hemisphere lighting, PCFSoftShadowMap reception, and atmospheric fog.
 */
export function createVaporwaveTerrain(): TerrainController {
  const size = 160;
  const segments = 112;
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

  const uniforms = {
    uTileSize: { value: 1.55 },
    uNearDark: { value: new THREE.Color('#2E124F') },
    uNearLightA: { value: new THREE.Color('#9F2EC4') },
    uNearLightB: { value: new THREE.Color('#6F209A') },
    uMidTint: { value: new THREE.Color('#EA9250') },
    uFarDark: { value: new THREE.Color('#301E5A') },
    uFarLightA: { value: new THREE.Color('#74DE7C') },
    uFarLightB: { value: new THREE.Color('#388272') },
  };

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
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
        uniform vec3 uFarDark;
        uniform vec3 uFarLightA;
        uniform vec3 uFarLightB;

        // Filtered box checkerboard (Inigo Quilez) to prevent horizon moire
        float checkersGradBox(vec2 p, vec2 ddx, vec2 ddy) {
          vec2 w = max(abs(ddx), abs(ddy)) + 0.001;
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

        float radialDist = length(vTerrainWorldPos.xz);
        // Organic curved transition from near purple-magenta to distant lime-teal hills
        float ridgeBias = sin(vTerrainWorldPos.x * 0.11) * 1.4 - vTerrainWorldPos.z * 0.16;
        float farMix = smoothstep(7.5, 13.8, radialDist + ridgeBias * 0.42);

        // Subtle variation between magenta-bright / mid-violet near, and lime / teal far
        float nearVar = clamp(0.5 + 0.5 * sin(vTerrainWorldPos.x * 0.16 + vTerrainWorldPos.z * 0.14), 0.0, 1.0);
        vec3 nearLight = mix(uNearLightA, uNearLightB, smoothstep(3.5, 13.0, radialDist) * 0.55 + nearVar * 0.25);

        float farVar = clamp(0.5 + 0.5 * cos(vTerrainWorldPos.x * 0.13 - vTerrainWorldPos.z * 0.12 + vTerrainWorldPos.y * 0.6), 0.0, 1.0);
        vec3 farLight = mix(uFarLightA, uFarLightB, farVar * 0.65);

        // Warm sunset transition tint along the ridge where purple meets lime-green
        float transitionBand = exp(-pow((farMix - 0.48) * 3.0, 2.0));
        vec3 lightTile = mix(nearLight, farLight, farMix);
        lightTile = mix(lightTile, uMidTint, transitionBand * 0.62);

        vec3 darkTile = mix(uNearDark, uFarDark, farMix);
        vec3 tileColor = mix(darkTile, lightTile, chk) * 0.86;

        diffuseColor.rgb *= tileColor;
        `
      );
  };

  material.customProgramCacheKey = () => 'vaporwave_terrain_v1';

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'VaporwaveTerrain';
  mesh.receiveShadow = true;
  mesh.castShadow = false;

  return {
    mesh,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
