import * as THREE from 'three';

export interface FloorReflUniforms {
  color: { value: THREE.Color };
  tDiffuse: { value: THREE.Texture | null };
  textureMatrix: { value: THREE.Matrix4 };
  uBaseColor: { value: THREE.Color };
  uHorizonColor: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uSunSpecIntensity: { value: number };
  uAspect: { value: number };
  uReflFadeStart: { value: number };
  uReflFadeEnd: { value: number };
  uHorizonFadeStart: { value: number };
  uHorizonFadeEnd: { value: number };
  uBoldTiles: { value: number };
  uBloomExtract: { value: number };
  uTime: { value: number };
  [key: string]: { value: unknown };
}

export interface FloorReflUniformDefaults {
  baseColor: THREE.Color;
  horizonColor: THREE.Color;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color | string | number;
  sunSpecIntensity?: number;
  aspect: number;
  isBoldTiles: boolean;
  reflFadeStart?: number;
  reflFadeEnd?: number;
  horizonFadeStart?: number;
  horizonFadeEnd?: number;
  bloomExtract?: number;
  time?: number;
}

/**
 * Creates the single authoritative floor reflection uniforms object with safe
 * defaults for every key before the first render and before any export starts.
 */
export function createFloorReflUniforms(
  defaults: FloorReflUniformDefaults
): FloorReflUniforms {
  const { isBoldTiles } = defaults;
  return {
    color: { value: new THREE.Color(0xffffff) },
    tDiffuse: { value: null },
    textureMatrix: { value: new THREE.Matrix4() },
    uBaseColor: { value: defaults.baseColor.clone() },
    uHorizonColor: { value: defaults.horizonColor.clone() },
    uSunDir: { value: defaults.sunDir.clone() },
    uSunColor: { value: new THREE.Color(defaults.sunColor) },
    uSunSpecIntensity: { value: defaults.sunSpecIntensity ?? 0.62 },
    uAspect: { value: defaults.aspect },
    uReflFadeStart: { value: defaults.reflFadeStart ?? (isBoldTiles ? 26.0 : 45.0) },
    uReflFadeEnd: { value: defaults.reflFadeEnd ?? (isBoldTiles ? 110.0 : 220.0) },
    uHorizonFadeStart: { value: defaults.horizonFadeStart ?? (isBoldTiles ? 120.0 : 150.0) },
    uHorizonFadeEnd: { value: defaults.horizonFadeEnd ?? (isBoldTiles ? 520.0 : 560.0) },
    uBoldTiles: { value: isBoldTiles ? 1.0 : 0.0 },
    uBloomExtract: { value: defaults.bloomExtract ?? 0.0 },
    uTime: { value: defaults.time ?? 0.0 },
  };
}

/**
 * Attaches the single shared uniforms object to a newly created or recreated
 * floor material (including Three.js Reflector materials, which clone uniforms
 * internally). Live reflector-owned references (`tDiffuse`, `color`,
 * `textureMatrix`) and shader-specific extra keys are preserved on the shared
 * object so reflections and sliders stay in sync without losing any uniform.
 */
export function attachFloorReflUniforms(
  material: THREE.ShaderMaterial,
  sharedUniforms: FloorReflUniforms
): FloorReflUniforms {
  const matUniforms = material.uniforms as Record<string, { value: unknown }> | undefined;
  if (matUniforms) {
    // Preserve live reflector-managed render-target texture & projection matrix refs
    if (matUniforms.tDiffuse) {
      sharedUniforms.tDiffuse = matUniforms.tDiffuse as { value: THREE.Texture | null };
    }
    if (matUniforms.color?.value instanceof THREE.Color) {
      sharedUniforms.color = matUniforms.color as { value: THREE.Color };
    }
    if (matUniforms.textureMatrix?.value instanceof THREE.Matrix4) {
      sharedUniforms.textureMatrix = matUniforms.textureMatrix as { value: THREE.Matrix4 };
    }

    // Sync material-specific defaults (e.g. unified look shader extra uniforms)
    for (const key of Object.keys(matUniforms)) {
      if (!(key in sharedUniforms) || sharedUniforms[key] === undefined) {
        sharedUniforms[key] = matUniforms[key];
      } else if (
        key === 'uBaseColor' ||
        key === 'uHorizonColor' ||
        key === 'uSunDir' ||
        key === 'uSunColor'
      ) {
        const srcVal = matUniforms[key]?.value;
        const dstVal = sharedUniforms[key]?.value;
        if (srcVal instanceof THREE.Color && dstVal instanceof THREE.Color) {
          dstVal.copy(srcVal);
        } else if (srcVal instanceof THREE.Vector3 && dstVal instanceof THREE.Vector3) {
          dstVal.copy(srcVal);
        }
      } else if (
        key === 'uSunSpecIntensity' ||
        key === 'uReflFadeStart' ||
        key === 'uReflFadeEnd' ||
        key === 'uHorizonFadeStart' ||
        key === 'uHorizonFadeEnd' ||
        key === 'uAspect'
      ) {
        const srcVal = matUniforms[key]?.value;
        if (typeof srcVal === 'number' && Number.isFinite(srcVal)) {
          sharedUniforms[key].value = srcVal;
        }
      }
    }
  }

  material.uniforms = sharedUniforms;
  return sharedUniforms;
}

export interface FloorFadeValues {
  reflFadeStart: number;
  reflFadeEnd: number;
  horizonFadeStart: number;
  horizonFadeEnd: number;
}

export function computeFloorFadeUniforms(
  camDist: number,
  isBoldTiles: boolean,
  useCustomLook: boolean,
  floorId?: string
): FloorFadeValues {
  const safeDist = Number.isFinite(camDist) ? camDist : 0;
  return {
    reflFadeStart:
      isBoldTiles || useCustomLook
        ? Math.max(24, safeDist * 0.72)
        : Math.max(45, safeDist * 0.95),
    reflFadeEnd:
      isBoldTiles || useCustomLook
        ? Math.max(92, safeDist * 2.2)
        : Math.max(195, safeDist * 3.8),
    horizonFadeStart: useCustomLook
      ? floorId === 'studioCyc'
        ? Math.max(48, safeDist * 1.1)
        : Math.max(115, safeDist * 2.1)
      : isBoldTiles
        ? Math.max(115, safeDist * 2.1)
        : Math.max(145, safeDist * 2.5),
    horizonFadeEnd: useCustomLook
      ? floorId === 'studioCyc'
        ? Math.max(180, safeDist * 3.2)
        : Math.max(380, safeDist * 5.6)
      : isBoldTiles
        ? Math.max(380, safeDist * 5.6)
        : Math.max(420, safeDist * 6.5),
  };
}

export function applyFloorFadeUniforms(
  uniforms: Partial<FloorReflUniforms> | null | undefined,
  camDist: number,
  isBoldTiles: boolean,
  useCustomLook: boolean,
  floorId?: string
): FloorFadeValues {
  const fades = computeFloorFadeUniforms(camDist, isBoldTiles, useCustomLook, floorId);
  if (uniforms?.uReflFadeStart) {
    uniforms.uReflFadeStart.value = fades.reflFadeStart;
  }
  if (uniforms?.uReflFadeEnd) {
    uniforms.uReflFadeEnd.value = fades.reflFadeEnd;
  }
  if (uniforms?.uHorizonFadeStart) {
    uniforms.uHorizonFadeStart.value = fades.horizonFadeStart;
  }
  if (uniforms?.uHorizonFadeEnd) {
    uniforms.uHorizonFadeEnd.value = fades.horizonFadeEnd;
  }
  return fades;
}
