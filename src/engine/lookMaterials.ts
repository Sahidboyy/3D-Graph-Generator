import * as THREE from 'three';
import type {
  PillarColorMode,
  PillarGraniteVariant,
  PillarMarbleVariant,
  PillarMetalVariant,
  PillarReliefTextureId,
  PillarSolidFinish,
  PillarStyleId,
  PreviewQuality,
} from '../types/template';
import { createBeveledPillarShaftGeometry } from './architecture';
import {
  DEFAULT_PILLAR_BRUSHED_TOP_BAND,
  DEFAULT_PILLAR_GRANITE_VARIANT,
  DEFAULT_PILLAR_MARBLE_VARIANT,
  DEFAULT_PILLAR_METAL_VARIANT,
  DEFAULT_PILLAR_MICRO_DETAIL,
  DEFAULT_PILLAR_RELIEF_DEPTH,
  DEFAULT_PILLAR_RELIEF_TEXTURE,
  DEFAULT_PILLAR_SOLID_FINISH,
  FLOOR_STYLE_MAP,
  METAL_VARIANT_OPTIONS,
  PILLAR_STYLE_MAP,
  SOLID_FINISH_OPTIONS,
  type FloorStyleDef,
  type PillarStyleDef,
} from './lookStyles';
import {
  createBoldTilesTopCapTexture,
  createNormalMapFromHeightCanvas,
  createThemePillarTextures,
  type ThemeSurfaceSet,
} from './textures';

function hash2Int(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function hash2D(x: number, y: number): number {
  const ix = Math.floor(x * 131.7);
  const iy = Math.floor(y * 197.3);
  return hash2Int(ix, iy, 17);
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep01(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0 || 1e-6));
  return t * t * (3 - 2 * t);
}

function fadeQuintic(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function wrapMod(n: number, period: number): number {
  const r = n % period;
  return r < 0 ? r + period : r;
}

/**
 * Seamlessly tileable 2D value noise with quintic interpolation and integer wrap periods.
 */
export function tileableNoise2D(
  x: number,
  y: number,
  periodX: number,
  periodY = periodX,
  seed = 0
): number {
  const px = Math.max(1, Math.round(periodX));
  const py = Math.max(1, Math.round(periodY));
  const fx0 = Math.floor(x);
  const fy0 = Math.floor(y);
  const tx = fadeQuintic(x - fx0);
  const ty = fadeQuintic(y - fy0);
  const x0 = wrapMod(fx0, px);
  const y0 = wrapMod(fy0, py);
  const x1 = x0 + 1 === px ? 0 : x0 + 1;
  const y1 = y0 + 1 === py ? 0 : y0 + 1;

  const v00 = hash2Int(x0, y0, seed);
  const v10 = hash2Int(x1, y0, seed);
  const v01 = hash2Int(x0, y1, seed);
  const v11 = hash2Int(x1, y1, seed);

  const a = v00 + (v10 - v00) * tx;
  const b = v01 + (v11 - v01) * tx;
  return a + (b - a) * ty;
}

/**
 * Normalized [0, 1] seamlessly tileable fractional Brownian motion.
 */
export function fbm(
  x: number,
  y: number,
  periodX: number,
  periodY = periodX,
  octaves = 5,
  lacunarity = 2,
  gain = 0.5,
  seed = 0
): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let freqX = Math.max(1, Math.round(periodX));
  let freqY = Math.max(1, Math.round(periodY));
  const lacInt = Math.max(1, Math.round(lacunarity));

  for (let i = 0; i < octaves; i++) {
    sum += amp * tileableNoise2D(x * freqX, y * freqY, freqX, freqY, seed + i * 31);
    norm += amp;
    amp *= gain;
    freqX *= lacInt;
    freqY *= lacInt;
  }
  return norm > 0 ? sum / norm : 0;
}

const _worleyOut = { f1: 0, f2: 0, cellId: 0 };

/**
 * Seamlessly tileable cellular/Worley noise. Reuses a module scratch object to avoid per-pixel GC.
 */
export function tileableWorley2D(
  x: number,
  y: number,
  periodX: number,
  periodY = periodX,
  seed = 0
): { f1: number; f2: number; cellId: number } {
  const px = Math.max(1, Math.round(periodX));
  const py = Math.max(1, Math.round(periodY));
  const sx = x * px;
  const sy = y * py;
  const ix = Math.floor(sx);
  const iy = Math.floor(sy);
  const fx = sx - ix;
  const fy = sy - iy;

  let f1 = 1e9;
  let f2 = 1e9;
  let bestId = 0;

  for (let dy = -1; dy <= 1; dy++) {
    const cy = wrapMod(iy + dy, py);
    for (let dx = -1; dx <= 1; dx++) {
      const cx = wrapMod(ix + dx, px);
      const jx = hash2Int(cx, cy, seed);
      const jy = hash2Int(cx, cy, seed + 53);
      const ddx = dx + jx - fx;
      const ddy = dy + jy - fy;
      const d2 = ddx * ddx + ddy * ddy;
      if (d2 < f1) {
        f2 = f1;
        f1 = d2;
        bestId = hash2Int(cx, cy, seed + 97);
      } else if (d2 < f2) {
        f2 = d2;
      }
    }
  }
  _worleyOut.f1 = Math.sqrt(f1);
  _worleyOut.f2 = Math.sqrt(f2);
  _worleyOut.cellId = bestId;
  return _worleyOut;
}

const _warpOut: [number, number] = [0, 0];

/**
 * Tileable domain warp: offsets normalized (u, v) lookup coordinates by two fBm fields.
 */
export function domainWarp(
  u: number,
  v: number,
  periodX: number,
  periodY = periodX,
  strength = 0.08,
  octaves = 3,
  seed = 101
): [number, number] {
  const wx = fbm(u, v, periodX, periodY, octaves, 2, 0.5, seed) - 0.5;
  const wy = fbm(u + 0.37, v + 0.61, periodX, periodY, octaves, 2, 0.5, seed + 71) - 0.5;
  _warpOut[0] = u + wx * strength;
  _warpOut[1] = v + wy * strength;
  return _warpOut;
}

function finalizeHeightFieldMaps(
  size: number,
  heightField: Float32Array,
  roughField: Float32Array,
  cData: Uint8ClampedArray<ArrayBuffer>,
  bCanvas: HTMLCanvasElement,
  bCtx: CanvasRenderingContext2D,
  cCanvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  rCanvas: HTMLCanvasElement,
  rCtx: CanvasRenderingContext2D,
  aoRadius: number,
  aoStrength: number
): void {
  const cImg = new ImageData(cData, size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const bData = bImg.data;
  const rData = rImg.data;
  const rad = Math.max(1, Math.round(aoRadius));

  for (let y = 0; y < size; y++) {
    const ym = wrapMod(y - rad, size) * size;
    const yp = wrapMod(y + rad, size) * size;
    const y0 = y * size;
    for (let x = 0; x < size; x++) {
      const idx = y0 + x;
      const p4 = idx * 4;
      const h = clamp01(heightField[idx]);
      const xm = wrapMod(x - rad, size);
      const xp = wrapMod(x + rad, size);

      const hAvg =
        (heightField[y0 + xm] +
          heightField[y0 + xp] +
          heightField[ym + x] +
          heightField[yp + x] +
          heightField[ym + xm] +
          heightField[ym + xp] +
          heightField[yp + xm] +
          heightField[yp + xp]) *
        0.125;
      // Darken concave crevices where neighbors sit higher than the center pixel
      const occ = clamp01((hAvg - h) * 4.5);
      const ao = 1 - occ * aoStrength;

      cData[p4] = Math.max(0, Math.min(255, Math.round(cData[p4] * ao)));
      cData[p4 + 1] = Math.max(0, Math.min(255, Math.round(cData[p4 + 1] * ao)));
      cData[p4 + 2] = Math.max(0, Math.min(255, Math.round(cData[p4 + 2] * ao)));
      cData[p4 + 3] = 255;

      const bv = Math.round(h * 255);
      bData[p4] = bv;
      bData[p4 + 1] = bv;
      bData[p4 + 2] = bv;
      bData[p4 + 3] = 255;

      const rv = Math.round(clamp01(roughField[idx]) * 255);
      rData[p4] = rv;
      rData[p4 + 1] = rv;
      rData[p4 + 2] = rv;
      rData[p4 + 3] = 255;
    }
  }

  ctx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
}

const surfaceSetCache = new Map<string, ThemeSurfaceSet>();
const microDetailCache = new Map<number, THREE.CanvasTexture>();

export interface PhotoPbrUrlSet {
  assetId: string;
  diff: string;
  normal: string; // OpenGL normal map (nor_gl)
  rough: string;
  ao: string;
  arm: string; // Packed AO (R) / Roughness (G) / Metalness (B)
  disp: string; // Height / displacement map
  normalScale: number;
  pomDepth: number; // Parallax depth in UV units
  dispScale: number; // World-unit geometric displacement amplitude
  isMetal?: boolean;
  /** Desaturates photo albedo and multiplies by this fixed realistic colour (for gold, silver, chrome, etc.) */
  fixedTintHex?: string;
  /** Skips ARM B-channel metalnessMap so pure precious metals keep full metalness */
  ignoreMetalnessMap?: boolean;
  /** Remaps roughness map [0..1] into [minRough, maxRough] so polished/brushed metals reflect sharply */
  roughnessRange?: [number, number];
}

/**
 * Verified CC0 1K JPG PBR texture sets from Poly Haven (all confirmed HTTP 200 with CORS `*`).
 */
export const PILLAR_PHOTO_PBR_SETS: Partial<Record<PillarStyleId, PhotoPbrUrlSet>> = {
  graniteSpeckle: {
    assetId: 'granite_tile',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/granite_tile/granite_tile_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/granite_tile/granite_tile_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/granite_tile/granite_tile_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/granite_tile/granite_tile_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/granite_tile/granite_tile_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/granite_tile/granite_tile_disp_1k.jpg',
    normalScale: 2.0,
    pomDepth: 0.05,
    dispScale: 0.12,
  },
  marble: {
    assetId: 'marble_01',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_disp_1k.jpg',
    normalScale: 2.0,
    pomDepth: 0.05,
    dispScale: 0.12,
  },
  concrete: {
    assetId: 'concrete',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete/concrete_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete/concrete_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete/concrete_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete/concrete_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete/concrete_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete/concrete_disp_1k.jpg',
    normalScale: 2.0,
    pomDepth: 0.05,
    dispScale: 0.12,
  },
  brushedSteel: {
    assetId: 'metal_plate_02',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_disp_1k.jpg',
    normalScale: 1.2,
    pomDepth: 0.015,
    dispScale: 0.03,
    isMetal: true,
  },
  polishedMetal: {
    assetId: 'metal_plate',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_disp_1k.jpg',
    normalScale: 0.6,
    pomDepth: 0.015,
    dispScale: 0.03,
    isMetal: true,
  },
  grayTiles: {
    assetId: 'large_grey_tiles',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/large_grey_tiles/large_grey_tiles_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/large_grey_tiles/large_grey_tiles_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/large_grey_tiles/large_grey_tiles_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/large_grey_tiles/large_grey_tiles_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/large_grey_tiles/large_grey_tiles_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/large_grey_tiles/large_grey_tiles_disp_1k.jpg',
    normalScale: 2.4,
    pomDepth: 0.06,
    dispScale: 0.1,
  },
  redGranite: {
    assetId: 'red_sandstone_tiles',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_sandstone_tiles/red_sandstone_tiles_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_sandstone_tiles/red_sandstone_tiles_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_sandstone_tiles/red_sandstone_tiles_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_sandstone_tiles/red_sandstone_tiles_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_sandstone_tiles/red_sandstone_tiles_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_sandstone_tiles/red_sandstone_tiles_disp_1k.jpg',
    normalScale: 2.0,
    pomDepth: 0.05,
    dispScale: 0.12,
  },
  blackMarble: {
    assetId: 'slate_floor',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/slate_floor/slate_floor_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/slate_floor/slate_floor_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/slate_floor/slate_floor_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/slate_floor/slate_floor_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/slate_floor/slate_floor_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/slate_floor/slate_floor_disp_1k.jpg',
    normalScale: 2.0,
    pomDepth: 0.05,
    dispScale: 0.12,
  },
  terrazzo: {
    assetId: 'terrazzo_tiles',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terrazzo_tiles/terrazzo_tiles_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terrazzo_tiles/terrazzo_tiles_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terrazzo_tiles/terrazzo_tiles_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terrazzo_tiles/terrazzo_tiles_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terrazzo_tiles/terrazzo_tiles_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terrazzo_tiles/terrazzo_tiles_disp_1k.jpg',
    normalScale: 2.4,
    pomDepth: 0.06,
    dispScale: 0.1,
  },
  basalt: {
    assetId: 'volcanic_rock_tiles',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/volcanic_rock_tiles/volcanic_rock_tiles_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/volcanic_rock_tiles/volcanic_rock_tiles_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/volcanic_rock_tiles/volcanic_rock_tiles_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/volcanic_rock_tiles/volcanic_rock_tiles_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/volcanic_rock_tiles/volcanic_rock_tiles_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/volcanic_rock_tiles/volcanic_rock_tiles_disp_1k.jpg',
    normalScale: 2.0,
    pomDepth: 0.05,
    dispScale: 0.12,
  },
  sandstone: {
    assetId: 'sandstone_blocks_04',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sandstone_blocks_04/sandstone_blocks_04_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sandstone_blocks_04/sandstone_blocks_04_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sandstone_blocks_04/sandstone_blocks_04_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sandstone_blocks_04/sandstone_blocks_04_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sandstone_blocks_04/sandstone_blocks_04_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sandstone_blocks_04/sandstone_blocks_04_disp_1k.jpg',
    normalScale: 2.0,
    pomDepth: 0.05,
    dispScale: 0.12,
  },
  rustedMetal: {
    assetId: 'rusty_metal_04',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_04/rusty_metal_04_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_04/rusty_metal_04_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_04/rusty_metal_04_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_04/rusty_metal_04_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_04/rusty_metal_04_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_04/rusty_metal_04_disp_1k.jpg',
    normalScale: 1.2,
    pomDepth: 0.015,
    dispScale: 0.03,
    isMetal: true,
  },
  patinaCopper: {
    assetId: 'green_metal_rust',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/green_metal_rust/green_metal_rust_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/green_metal_rust/green_metal_rust_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/green_metal_rust/green_metal_rust_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/green_metal_rust/green_metal_rust_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/green_metal_rust/green_metal_rust_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/green_metal_rust/green_metal_rust_disp_1k.jpg',
    normalScale: 1.2,
    pomDepth: 0.015,
    dispScale: 0.03,
    isMetal: true,
  },
  darkWood: {
    assetId: 'dark_wood',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dark_wood/dark_wood_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dark_wood/dark_wood_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dark_wood/dark_wood_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dark_wood/dark_wood_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dark_wood/dark_wood_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dark_wood/dark_wood_disp_1k.jpg',
    normalScale: 1.6,
    pomDepth: 0.03,
    dispScale: 0.05,
  },
  brick: {
    assetId: 'red_brick_03',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_brick_03/red_brick_03_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_brick_03/red_brick_03_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_brick_03/red_brick_03_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_brick_03/red_brick_03_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_brick_03/red_brick_03_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_brick_03/red_brick_03_disp_1k.jpg',
    normalScale: 2.0,
    pomDepth: 0.08,
    dispScale: 0.2,
  },
  goldPolished: {
    assetId: 'metal_plate',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_disp_1k.jpg',
    normalScale: 1.05,
    pomDepth: 0.032,
    dispScale: 0.055,
    isMetal: true,
    ignoreMetalnessMap: true,
    roughnessRange: [0.06, 0.22],
    fixedTintHex: '#f5c447',
  },
  goldHammered: {
    assetId: 'rusty_metal_02',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_02/rusty_metal_02_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_02/rusty_metal_02_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_02/rusty_metal_02_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_02/rusty_metal_02_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_02/rusty_metal_02_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_02/rusty_metal_02_disp_1k.jpg',
    normalScale: 2.35,
    pomDepth: 0.055,
    dispScale: 0.09,
    isMetal: true,
    ignoreMetalnessMap: true,
    roughnessRange: [0.11, 0.30],
    fixedTintHex: '#e6ab32',
  },
  silverBrushed: {
    assetId: 'metal_plate_02',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_disp_1k.jpg',
    normalScale: 1.35,
    pomDepth: 0.034,
    dispScale: 0.055,
    isMetal: true,
    ignoreMetalnessMap: true,
    roughnessRange: [0.13, 0.32],
    fixedTintHex: '#e2e8f0',
  },
  chromeMirror: {
    assetId: 'metal_plate',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_disp_1k.jpg',
    normalScale: 0.7,
    pomDepth: 0.028,
    dispScale: 0.048,
    isMetal: true,
    ignoreMetalnessMap: true,
    roughnessRange: [0.03, 0.14],
    fixedTintHex: '#f3f7fc',
  },
  corrugatedIron: {
    assetId: 'corrugated_iron_02',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/corrugated_iron_02/corrugated_iron_02_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/corrugated_iron_02/corrugated_iron_02_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/corrugated_iron_02/corrugated_iron_02_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/corrugated_iron_02/corrugated_iron_02_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/corrugated_iron_02/corrugated_iron_02_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/corrugated_iron_02/corrugated_iron_02_disp_1k.jpg',
    normalScale: 2.2,
    pomDepth: 0.06,
    dispScale: 0.14,
    isMetal: true,
  },
  castleStone: {
    assetId: 'medieval_wall_01',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/medieval_wall_01/medieval_wall_01_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/medieval_wall_01/medieval_wall_01_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/medieval_wall_01/medieval_wall_01_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/medieval_wall_01/medieval_wall_01_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/medieval_wall_01/medieval_wall_01_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/medieval_wall_01/medieval_wall_01_disp_1k.jpg',
    normalScale: 2.5,
    pomDepth: 0.08,
    dispScale: 0.18,
  },
  romanMarble: {
    assetId: 'marble_01',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_disp_1k.jpg',
    normalScale: 2.1,
    pomDepth: 0.05,
    dispScale: 0.09,
    fixedTintHex: '#f4ede0',
  },
  cobblestone: {
    assetId: 'cobblestone_02',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cobblestone_02/cobblestone_02_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cobblestone_02/cobblestone_02_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cobblestone_02/cobblestone_02_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cobblestone_02/cobblestone_02_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cobblestone_02/cobblestone_02_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cobblestone_02/cobblestone_02_disp_1k.jpg',
    normalScale: 2.6,
    pomDepth: 0.08,
    dispScale: 0.18,
  },
  terracotta: {
    assetId: 'terracotta_floor_tiles',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terracotta_floor_tiles/terracotta_floor_tiles_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terracotta_floor_tiles/terracotta_floor_tiles_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terracotta_floor_tiles/terracotta_floor_tiles_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terracotta_floor_tiles/terracotta_floor_tiles_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terracotta_floor_tiles/terracotta_floor_tiles_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terracotta_floor_tiles/terracotta_floor_tiles_disp_1k.jpg',
    normalScale: 2.1,
    pomDepth: 0.055,
    dispScale: 0.12,
  },
  travertine: {
    assetId: 'grey_cartago_01',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grey_cartago_01/grey_cartago_01_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grey_cartago_01/grey_cartago_01_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grey_cartago_01/grey_cartago_01_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grey_cartago_01/grey_cartago_01_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grey_cartago_01/grey_cartago_01_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grey_cartago_01/grey_cartago_01_disp_1k.jpg',
    normalScale: 1.9,
    pomDepth: 0.045,
    dispScale: 0.1,
    fixedTintHex: '#ede3d1',
  },
  mossyStone: {
    assetId: 'mossy_stone_wall',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mossy_stone_wall/mossy_stone_wall_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mossy_stone_wall/mossy_stone_wall_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mossy_stone_wall/mossy_stone_wall_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mossy_stone_wall/mossy_stone_wall_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mossy_stone_wall/mossy_stone_wall_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mossy_stone_wall/mossy_stone_wall_disp_1k.jpg',
    normalScale: 2.4,
    pomDepth: 0.075,
    dispScale: 0.16,
  },
  marbleMosaic: {
    assetId: 'marble_mosaic_tiles',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_mosaic_tiles/marble_mosaic_tiles_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_mosaic_tiles/marble_mosaic_tiles_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_mosaic_tiles/marble_mosaic_tiles_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_mosaic_tiles/marble_mosaic_tiles_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_mosaic_tiles/marble_mosaic_tiles_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_mosaic_tiles/marble_mosaic_tiles_disp_1k.jpg',
    normalScale: 2.1,
    pomDepth: 0.05,
    dispScale: 0.09,
  },
  obsidian: {
    assetId: 'volcanic_herringbone_01',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/volcanic_herringbone_01/volcanic_herringbone_01_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/volcanic_herringbone_01/volcanic_herringbone_01_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/volcanic_herringbone_01/volcanic_herringbone_01_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/volcanic_herringbone_01/volcanic_herringbone_01_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/volcanic_herringbone_01/volcanic_herringbone_01_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/volcanic_herringbone_01/volcanic_herringbone_01_disp_1k.jpg',
    normalScale: 2.2,
    pomDepth: 0.055,
    dispScale: 0.1,
    roughnessRange: [0.06, 0.26],
    fixedTintHex: '#202631',
  },
  oakWood: {
    assetId: 'oak_wood_planks',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/oak_wood_planks/oak_wood_planks_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/oak_wood_planks/oak_wood_planks_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/oak_wood_planks/oak_wood_planks_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/oak_wood_planks/oak_wood_planks_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/oak_wood_planks/oak_wood_planks_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/oak_wood_planks/oak_wood_planks_disp_1k.jpg',
    normalScale: 1.9,
    pomDepth: 0.045,
    dispScale: 0.08,
  },
  walnutWood: {
    assetId: 'american_walnut_veneer',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/american_walnut_veneer/american_walnut_veneer_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/american_walnut_veneer/american_walnut_veneer_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/american_walnut_veneer/american_walnut_veneer_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/american_walnut_veneer/american_walnut_veneer_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/american_walnut_veneer/american_walnut_veneer_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/american_walnut_veneer/american_walnut_veneer_disp_1k.jpg',
    normalScale: 1.8,
    pomDepth: 0.04,
    dispScale: 0.065,
  },
  darkPlanks: {
    assetId: 'brown_planks_04',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_planks_04/brown_planks_04_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_planks_04/brown_planks_04_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_planks_04/brown_planks_04_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_planks_04/brown_planks_04_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_planks_04/brown_planks_04_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_planks_04/brown_planks_04_disp_1k.jpg',
    normalScale: 2.1,
    pomDepth: 0.06,
    dispScale: 0.12,
  },
  parquetWood: {
    assetId: 'herringbone_parquet',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/herringbone_parquet/herringbone_parquet_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/herringbone_parquet/herringbone_parquet_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/herringbone_parquet/herringbone_parquet_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/herringbone_parquet/herringbone_parquet_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/herringbone_parquet/herringbone_parquet_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/herringbone_parquet/herringbone_parquet_disp_1k.jpg',
    normalScale: 1.9,
    pomDepth: 0.045,
    dispScale: 0.08,
  },
  leather: {
    assetId: 'fabric_leather_02',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_leather_02/fabric_leather_02_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_leather_02/fabric_leather_02_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_leather_02/fabric_leather_02_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_leather_02/fabric_leather_02_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_leather_02/fabric_leather_02_arm_1k.jpg',
    disp: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_leather_02/fabric_leather_02_disp_1k.jpg',
    normalScale: 2.0,
    pomDepth: 0.042,
    dispScale: 0.07,
  },
};

function toPhotoResUrl(url: string, res: '1k' | '2k'): string {
  return res === '2k' ? url.replace('/1k/', '/2k/').replace(/_1k\.jpg$/i, '_2k.jpg') : url;
}

function getPhotoPbrEntry(
  styleId: PillarStyleId,
  marbleVariant?: PillarMarbleVariant
): PhotoPbrUrlSet | null {
  if (styleId === 'marble' && marbleVariant === 'black') {
    return PILLAR_PHOTO_PBR_SETS.blackMarble ?? null;
  }
  return PILLAR_PHOTO_PBR_SETS[styleId] ?? null;
}

export function getReliefTexturePhotoSet(
  reliefTexture?: PillarReliefTextureId
): PhotoPbrUrlSet | null {
  switch (reliefTexture) {
    case 'brick':
      return PILLAR_PHOTO_PBR_SETS.brick ?? null;
    case 'stone':
      return PILLAR_PHOTO_PBR_SETS.graniteSpeckle ?? null;
    case 'sandstone':
      return PILLAR_PHOTO_PBR_SETS.sandstone ?? null;
    case 'slate':
      return PILLAR_PHOTO_PBR_SETS.blackMarble ?? null;
    case 'tiles':
      return PILLAR_PHOTO_PBR_SETS.grayTiles ?? null;
    case 'wood':
      return PILLAR_PHOTO_PBR_SETS.darkWood ?? null;
    case 'metal':
      return PILLAR_PHOTO_PBR_SETS.brushedSteel ?? null;
    default:
      return null;
  }
}

export function isPhotoPbrPillarStyle(styleId: PillarStyleId): boolean {
  return Boolean(PILLAR_PHOTO_PBR_SETS[styleId]);
}

interface ReliefCacheEntry {
  assetId: string;
  normalTex: THREE.Texture | null;
  dispTex: THREE.Texture | null;
  aoTex: THREE.Texture | null;
  started: boolean;
  failedNormal: boolean;
  failedDisp: boolean;
  failedAo: boolean;
  listeners: Set<() => void>;
}

const reliefPbrCache = new Map<string, ReliefCacheEntry>();

function ensureReliefMapsLoaded(urls: PhotoPbrUrlSet, aniso: number): ReliefCacheEntry {
  let entry = reliefPbrCache.get(urls.assetId);
  if (!entry) {
    entry = {
      assetId: urls.assetId,
      normalTex: null,
      dispTex: null,
      aoTex: null,
      started: false,
      failedNormal: false,
      failedDisp: false,
      failedAo: false,
      listeners: new Set(),
    };
    reliefPbrCache.set(urls.assetId, entry);
  }
  if (!entry.started && typeof window !== 'undefined' && typeof Image !== 'undefined') {
    entry.started = true;
    const loader = getPhotoTextureLoader();
    const notify = () => {
      entry!.listeners.forEach((cb) => {
        try {
          cb();
        } catch {
          // ignore
        }
      });
    };
    loader.load(
      urls.normal,
      (tex) => {
        configureLoadedTexture(tex, aniso, false, 0);
        entry!.normalTex = tex;
        notify();
      },
      undefined,
      () => {
        entry!.failedNormal = true;
        notify();
      }
    );
    loader.load(
      urls.disp,
      (tex) => {
        configureLoadedTexture(tex, aniso, false, 0);
        entry!.dispTex = tex;
        notify();
      },
      undefined,
      () => {
        entry!.failedDisp = true;
        notify();
      }
    );
    // Load matching AO (prefer packed ARM where R=AO to reuse browser cache, fallback to standalone AO)
    loader.load(
      urls.arm,
      (tex) => {
        configureLoadedTexture(tex, aniso, false, 0);
        entry!.aoTex = tex;
        notify();
      },
      undefined,
      () => {
        loader.load(
          urls.ao,
          (tex) => {
            configureLoadedTexture(tex, aniso, false, 0);
            entry!.aoTex = tex;
            notify();
          },
          undefined,
          () => {
            entry!.failedAo = true;
            notify();
          }
        );
      }
    );
  }
  return entry;
}

const usdBillCache: {
  started: boolean;
  img: HTMLImageElement | null;
  listeners: Set<() => void>;
} = {
  started: false,
  img: null,
  listeners: new Set(),
};

function subscribeUsdBillImage(onReady: (img: HTMLImageElement) => void): () => void {
  if (usdBillCache.img && usdBillCache.img.complete && usdBillCache.img.naturalWidth > 0) {
    onReady(usdBillCache.img);
    return () => {};
  }
  const cb = () => {
    if (usdBillCache.img && usdBillCache.img.complete && usdBillCache.img.naturalWidth > 0) {
      onReady(usdBillCache.img);
    }
  };
  usdBillCache.listeners.add(cb);
  if (!usdBillCache.started && typeof window !== 'undefined' && typeof Image !== 'undefined') {
    usdBillCache.started = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.addEventListener(
      'load',
      () => {
        usdBillCache.img = img;
        usdBillCache.listeners.forEach((fn) => {
          try {
            fn();
          } catch {
            // ignore
          }
        });
      },
      { once: true }
    );
    img.src = '/assets/usd_100_obverse.jpg';
  }
  return () => {
    usdBillCache.listeners.delete(cb);
  };
}

interface PhotoCacheEntry {
  assetId: string;
  diffImg: HTMLImageElement | null;
  normalImg: HTMLImageElement | null;
  roughImg: HTMLImageElement | null;
  armImg: HTMLImageElement | null;
  aoTex: THREE.Texture | null;
  dispTex: THREE.Texture | null;
  startedCore: boolean;
  startedAo: boolean;
  startedDisp: boolean;
  failed: Record<'diff' | 'normal' | 'rough' | 'ao' | 'arm' | 'disp', boolean>;
  listeners: Set<() => void>;
}

const photoPbrCache = new Map<string, PhotoCacheEntry>();
const poolPhotoMap = new WeakMap<
  PillarBaseTexturePool,
  {
    entry: PhotoCacheEntry | null;
    reliefEntry: ReliefCacheEntry | null;
    reliefOverrideActive: boolean;
    reliefOff: boolean;
    includeAo: boolean;
    includeDisp: boolean;
    pomDepth: number;
    dispScale: number;
    normalScale: number;
    isMetal: boolean;
    ignoreMetalnessMap: boolean;
    roughnessRange: [number, number] | null;
    ownDispTex: THREE.Texture | null;
  }
>();

let sharedPhotoLoader: THREE.TextureLoader | null = null;
function getPhotoTextureLoader(): THREE.TextureLoader {
  if (!sharedPhotoLoader) {
    sharedPhotoLoader = new THREE.TextureLoader();
    sharedPhotoLoader.setCrossOrigin('anonymous');
  }
  return sharedPhotoLoader;
}

function configureLoadedTexture(
  tex: THREE.Texture,
  anisotropy: number,
  isSrgb: boolean,
  channel = 0
): void {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(16, Math.max(1, anisotropy));
  tex.channel = channel;
  tex.needsUpdate = true;
}

function applyPhotoImagesToSurfaceSet(entry: PhotoCacheEntry, surfaceSet: ThemeSurfaceSet, aniso: number): void {
  if (entry.diffImg) {
    (surfaceSet.map as unknown as THREE.Texture).image = entry.diffImg;
    surfaceSet.map.colorSpace = THREE.SRGBColorSpace;
    surfaceSet.map.channel = 0;
    surfaceSet.map.anisotropy = aniso;
    surfaceSet.map.needsUpdate = true;
  }
  if (entry.normalImg && surfaceSet.normalMap) {
    (surfaceSet.normalMap as unknown as THREE.Texture).image = entry.normalImg;
    surfaceSet.normalMap.colorSpace = THREE.NoColorSpace;
    surfaceSet.normalMap.channel = 0;
    surfaceSet.normalMap.anisotropy = aniso;
    surfaceSet.normalMap.needsUpdate = true;
  }
  // Prefer packed ARM (G = roughness) over standalone roughImg; keep strictly linear (NoColorSpace)
  const roughSource = entry.armImg ?? entry.roughImg;
  if (roughSource && surfaceSet.roughnessMap) {
    (surfaceSet.roughnessMap as unknown as THREE.Texture).image = roughSource;
    surfaceSet.roughnessMap.colorSpace = THREE.NoColorSpace;
    surfaceSet.roughnessMap.channel = 0;
    surfaceSet.roughnessMap.anisotropy = aniso;
    surfaceSet.roughnessMap.needsUpdate = true;
  }
}

function notifyPhotoListeners(entry: PhotoCacheEntry): void {
  entry.listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  });
}

function ensurePhotoPbrLoaded(
  urls: PhotoPbrUrlSet,
  surfaceSet: ThemeSurfaceSet,
  aniso: number,
  includeAo: boolean,
  includeDisp: boolean,
  photoRes: '1k' | '2k' = '1k'
): PhotoCacheEntry {
  const cacheKey = `${urls.assetId}_${photoRes}`;
  let entry = photoPbrCache.get(cacheKey);
  if (!entry) {
    entry = {
      assetId: cacheKey,
      diffImg: null,
      normalImg: null,
      roughImg: null,
      armImg: null,
      aoTex: null,
      dispTex: null,
      startedCore: false,
      startedAo: false,
      startedDisp: false,
      failed: { diff: false, normal: false, rough: false, ao: false, arm: false, disp: false },
      listeners: new Set(),
    };
    photoPbrCache.set(cacheKey, entry);
  }

  // Immediately attach any already-cached images
  applyPhotoImagesToSurfaceSet(entry, surfaceSet, aniso);

  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return entry;
  }

  const loader = getPhotoTextureLoader();
  const diffUrl = toPhotoResUrl(urls.diff, photoRes);
  const normalUrl = toPhotoResUrl(urls.normal, photoRes);
  const armUrl = toPhotoResUrl(urls.arm, photoRes);
  const roughUrl = toPhotoResUrl(urls.rough, photoRes);
  const aoUrl = toPhotoResUrl(urls.ao, photoRes);
  const dispUrl = toPhotoResUrl(urls.disp, photoRes);

  if (!entry.startedCore) {
    entry.startedCore = true;

    loader.load(
      diffUrl,
      (tex) => {
        entry!.diffImg = tex.image as HTMLImageElement;
        tex.dispose();
        applyPhotoImagesToSurfaceSet(entry!, surfaceSet, aniso);
        notifyPhotoListeners(entry!);
      },
      undefined,
      () => {
        entry!.failed.diff = true;
      }
    );

    loader.load(
      normalUrl,
      (tex) => {
        entry!.normalImg = tex.image as HTMLImageElement;
        tex.dispose();
        applyPhotoImagesToSurfaceSet(entry!, surfaceSet, aniso);
        notifyPhotoListeners(entry!);
      },
      undefined,
      () => {
        entry!.failed.normal = true;
      }
    );

    // Load packed ARM (R=AO, G=Roughness, B=Metalness) linearly on channel 0; fallback to standalone rough + ao if ARM fails
    loader.load(
      armUrl,
      (tex) => {
        configureLoadedTexture(tex, aniso, false, 0);
        entry!.armImg = tex.image as HTMLImageElement;
        entry!.aoTex = tex;
        applyPhotoImagesToSurfaceSet(entry!, surfaceSet, aniso);
        notifyPhotoListeners(entry!);
      },
      undefined,
      () => {
        entry!.failed.arm = true;
        loader.load(
          roughUrl,
          (tex) => {
            entry!.roughImg = tex.image as HTMLImageElement;
            tex.dispose();
            applyPhotoImagesToSurfaceSet(entry!, surfaceSet, aniso);
            notifyPhotoListeners(entry!);
          },
          undefined,
          () => {
            entry!.failed.rough = true;
          }
        );
        if (includeAo && !entry!.aoTex) {
          loader.load(
            aoUrl,
            (tex) => {
              configureLoadedTexture(tex, aniso, false, 0);
              entry!.aoTex = tex;
              notifyPhotoListeners(entry!);
            },
            undefined,
            () => {
              entry!.failed.ao = true;
            }
          );
        }
      }
    );
  }

  if (includeAo && !entry.startedAo) {
    entry.startedAo = true;
    // ARM provides AO on channel 0; if ARM already failed before this call, fetch standalone AO map
    if (entry.failed.arm && !entry.aoTex && !entry.failed.ao) {
      loader.load(
        aoUrl,
        (tex) => {
          configureLoadedTexture(tex, aniso, false, 0);
          entry!.aoTex = tex;
          notifyPhotoListeners(entry!);
        },
        undefined,
        () => {
          entry!.failed.ao = true;
        }
      );
    }
  }

  if (includeDisp && !entry.startedDisp) {
    entry.startedDisp = true;
    loader.load(
      dispUrl,
      (tex) => {
        configureLoadedTexture(tex, aniso, false, 0);
        entry!.dispTex = tex;
        notifyPhotoListeners(entry!);
      },
      undefined,
      () => {
        entry!.failed.disp = true;
      }
    );
  }

  return entry;
}

export interface FlagClothPbrMaps {
  normalMap: THREE.Texture | null;
  roughnessMap: THREE.Texture | null;
  aoMap: THREE.Texture | null;
}

interface FlagClothCandidate {
  assetId: string;
  normal: string;
  rough: string;
  ao: string;
  arm: string;
}

// CC0 1K woven fabric PBR textures from Poly Haven (normal + roughness + AO only; country flag supplies albedo).
const FLAG_CLOTH_PBR_CANDIDATES: readonly FlagClothCandidate[] = [
  {
    assetId: 'fabric_pattern_07',
    normal:
      'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_pattern_07/fabric_pattern_07_nor_gl_1k.jpg',
    rough:
      'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_pattern_07/fabric_pattern_07_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_pattern_07/fabric_pattern_07_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_pattern_07/fabric_pattern_07_arm_1k.jpg',
  },
  {
    assetId: 'fabric_pattern_05',
    normal:
      'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_pattern_05/fabric_pattern_05_nor_gl_1k.jpg',
    rough:
      'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_pattern_05/fabric_pattern_05_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_pattern_05/fabric_pattern_05_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/fabric_pattern_05/fabric_pattern_05_arm_1k.jpg',
  },
  {
    assetId: 'denim_fabric',
    normal:
      'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/denim_fabric/denim_fabric_nor_gl_1k.jpg',
    rough:
      'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/denim_fabric/denim_fabric_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/denim_fabric/denim_fabric_ao_1k.jpg',
    arm: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/denim_fabric/denim_fabric_arm_1k.jpg',
  },
];

const flagClothCache: {
  started: boolean;
  candidateIdx: number;
  maps: FlagClothPbrMaps;
  listeners: Set<(maps: FlagClothPbrMaps) => void>;
} = {
  started: false,
  candidateIdx: 0,
  maps: { normalMap: null, roughnessMap: null, aoMap: null },
  listeners: new Set(),
};

function notifyFlagClothListeners(): void {
  flagClothCache.listeners.forEach((cb) => {
    try {
      cb(flagClothCache.maps);
    } catch {
      // ignore listener errors
    }
  });
}

function loadFlagClothCandidate(idx: number, aniso: number): void {
  if (idx >= FLAG_CLOTH_PBR_CANDIDATES.length) return;
  const candidate = FLAG_CLOTH_PBR_CANDIDATES[idx];
  const loader = getPhotoTextureLoader();
  let normalFailed = false;
  let armFailed = false;
  let roughFailed = false;

  const tryNextIfBothFailed = () => {
    if (
      normalFailed &&
      (armFailed && roughFailed) &&
      flagClothCache.candidateIdx === idx &&
      !flagClothCache.maps.normalMap
    ) {
      flagClothCache.candidateIdx = idx + 1;
      loadFlagClothCandidate(idx + 1, aniso);
    }
  };

  loader.load(
    candidate.normal,
    (tex) => {
      if (flagClothCache.maps.normalMap) {
        tex.dispose();
        return;
      }
      configureLoadedTexture(tex, aniso, false, 0);
      flagClothCache.maps.normalMap = tex;
      notifyFlagClothListeners();
    },
    undefined,
    () => {
      normalFailed = true;
      tryNextIfBothFailed();
    }
  );

  // Prefer packed ARM (R=AO, G=Roughness) loaded strictly linear; fall back to standalone rough + ao.
  loader.load(
    candidate.arm,
    (tex) => {
      if (flagClothCache.maps.roughnessMap && flagClothCache.maps.aoMap) {
        tex.dispose();
        return;
      }
      configureLoadedTexture(tex, aniso, false, 0);
      if (!flagClothCache.maps.roughnessMap) flagClothCache.maps.roughnessMap = tex;
      if (!flagClothCache.maps.aoMap) flagClothCache.maps.aoMap = tex;
      notifyFlagClothListeners();
    },
    undefined,
    () => {
      armFailed = true;
      loader.load(
        candidate.rough,
        (tex) => {
          if (flagClothCache.maps.roughnessMap) {
            tex.dispose();
            return;
          }
          configureLoadedTexture(tex, aniso, false, 0);
          flagClothCache.maps.roughnessMap = tex;
          notifyFlagClothListeners();
        },
        undefined,
        () => {
          roughFailed = true;
          tryNextIfBothFailed();
        }
      );
      loader.load(
        candidate.ao,
        (tex) => {
          if (flagClothCache.maps.aoMap) {
            tex.dispose();
            return;
          }
          configureLoadedTexture(tex, aniso, false, 0);
          flagClothCache.maps.aoMap = tex;
          notifyFlagClothListeners();
        },
        undefined,
        () => {
          // AO optional fallback
        }
      );
    }
  );
}

/**
 * Subscribe to the shared CC0 woven flag cloth PBR maps (normal, roughness, AO — linear NoColorSpace).
 * Reuses the existing PhotoTextureLoader; if loading fails, maps stay null so flags keep their fallback material.
 */
export function subscribeFlagClothPbrMaps(
  anisotropy: number,
  onUpdate: (maps: FlagClothPbrMaps) => void
): () => void {
  flagClothCache.listeners.add(onUpdate);
  if (
    flagClothCache.maps.normalMap ||
    flagClothCache.maps.roughnessMap ||
    flagClothCache.maps.aoMap
  ) {
    onUpdate(flagClothCache.maps);
  }
  if (!flagClothCache.started && typeof window !== 'undefined' && typeof Image !== 'undefined') {
    flagClothCache.started = true;
    loadFlagClothCandidate(0, anisotropy);
  }
  return () => {
    flagClothCache.listeners.delete(onUpdate);
  };
}

const FLOOR_MODE_INDEX: Record<FloorStyleDef['id'], number> = {
  glossyTiles: 0,
  darkMirror: 1,
  wetConcrete: 2,
  checkerboard: 3,
  sandDunes: 4,
  water: 5,
  grassField: 6,
  cityRooftop: 7,
  snowIce: 8,
  studioCyc: 9,
};

export function createUnifiedFloorReflectorShader(
  floorDef: FloorStyleDef,
  reflectionPct: number,
  aspect: number,
  quality: PreviewQuality = 'high'
) {
  const modeIdx = FLOOR_MODE_INDEX[floorDef.id] ?? 0;
  const isFast = quality === 'low' || quality === 'medium' ? 1.0 : 0.0;
  const reflStrength = THREE.MathUtils.clamp(reflectionPct / 100, 0, 0.6);

  const sunSpecIntensity =
    floorDef.id === 'water' || floorDef.id === 'wetConcrete'
      ? 0.85
      : floorDef.id === 'glossyTiles' || floorDef.id === 'checkerboard' || floorDef.id === 'snowIce' || floorDef.id === 'darkMirror'
        ? 0.62
        : floorDef.id === 'cityRooftop'
          ? 0.45
          : 0.18;

  return {
    name: 'UnifiedLookFloorShader',
    uniforms: {
      color: { value: new THREE.Color(0xffffff) },
      tDiffuse: { value: null as THREE.Texture | null },
      textureMatrix: { value: new THREE.Matrix4() },
      uFloorMode: { value: modeIdx },
      uBaseColor: { value: new THREE.Color(floorDef.baseHex) },
      uSecondaryColor: { value: new THREE.Color(floorDef.secondaryHex) },
      uAccentColor: { value: new THREE.Color(floorDef.accentHex) },
      uHorizonColor: { value: new THREE.Color(floorDef.fogColor) },
      uSunDir: { value: new THREE.Vector3(...floorDef.sunDir).normalize() },
      uSunColor: { value: new THREE.Color(floorDef.sunColor) },
      uSunSpecIntensity: { value: sunSpecIntensity },
      uAspect: { value: aspect },
      uReflectionStrength: { value: reflStrength },
      uReflFadeStart: { value: 26.0 },
      uReflFadeEnd: { value: 118.0 },
      uHorizonFadeStart: { value: floorDef.id === 'studioCyc' ? 52.0 : 120.0 },
      uHorizonFadeEnd: { value: floorDef.id === 'studioCyc' ? 185.0 : 520.0 },
      uTime: { value: 0.0 },
      uFastMode: { value: isFast },
      uHasReflectionTex: { value: reflStrength > 0.002 ? 1.0 : 0.0 },
      uBloomExtract: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      varying vec3 vWorldPos;

      #include <common>
      #include <logdepthbuf_pars_vertex>

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vUv = textureMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform int uFloorMode;
      uniform vec3 uBaseColor;
      uniform vec3 uSecondaryColor;
      uniform vec3 uAccentColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunSpecIntensity;
      uniform float uAspect;
      uniform float uReflectionStrength;
      uniform float uReflFadeStart;
      uniform float uReflFadeEnd;
      uniform float uHorizonFadeStart;
      uniform float uHorizonFadeEnd;
      uniform float uTime;
      uniform float uFastMode;
      uniform float uHasReflectionTex;
      uniform float uBloomExtract;
      varying vec4 vUv;
      varying vec3 vWorldPos;

      #include <logdepthbuf_pars_fragment>

      float fHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float fNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(fHash(i), fHash(i + vec2(1.0, 0.0)), u.x),
          mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fFbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * fNoise(p);
          p = rot * p * 2.02 + vec2(7.1, 3.9);
          a *= 0.5;
        }
        return v;
      }

      vec3 samplePlanarRefl(vec2 projUv, float camDist, float blurMul, float fastMode) {
        if (uHasReflectionTex < 0.5) {
          return uHorizonColor * 0.72;
        }
        float blurT = smoothstep(5.0, 74.0, camDist);
        if (blurMul <= 0.08) {
          return texture2D(tDiffuse, clamp(projUv, vec2(0.002), vec2(0.998))).rgb;
        }
        if (fastMode > 0.5) {
          // Crisp 5-tap cross filter eliminates pixel stair-stepping on half-res targets while keeping reflections sharp
          float rFast = mix(0.00045, 0.0026, blurT) * blurMul;
          vec2 s = vec2(rFast / max(0.5, uAspect), rFast);
          vec3 c = texture2D(tDiffuse, clamp(projUv, vec2(0.002), vec2(0.998))).rgb * 0.44;
          c += texture2D(tDiffuse, clamp(projUv + vec2(s.x, 0.0), 0.001, 0.999)).rgb * 0.14;
          c += texture2D(tDiffuse, clamp(projUv - vec2(s.x, 0.0), 0.001, 0.999)).rgb * 0.14;
          c += texture2D(tDiffuse, clamp(projUv + vec2(0.0, s.y), 0.001, 0.999)).rgb * 0.14;
          c += texture2D(tDiffuse, clamp(projUv - vec2(0.0, s.y), 0.001, 0.999)).rgb * 0.14;
          return c;
        }
        float radius = mix(0.00028, 0.0044, blurT) * blurMul;
        vec2 stepUv = vec2(radius / max(0.5, uAspect), radius);
        vec3 refl = texture2D(tDiffuse, projUv).rgb * 0.32;
        refl += texture2D(tDiffuse, clamp(projUv + vec2(stepUv.x, 0.0), 0.001, 0.999)).rgb * 0.11;
        refl += texture2D(tDiffuse, clamp(projUv - vec2(stepUv.x, 0.0), 0.001, 0.999)).rgb * 0.11;
        refl += texture2D(tDiffuse, clamp(projUv + vec2(0.0, stepUv.y), 0.001, 0.999)).rgb * 0.11;
        refl += texture2D(tDiffuse, clamp(projUv - vec2(0.0, stepUv.y), 0.001, 0.999)).rgb * 0.11;
        refl += texture2D(tDiffuse, clamp(projUv + vec2(stepUv.x, stepUv.y) * 0.72, 0.001, 0.999)).rgb * 0.06;
        refl += texture2D(tDiffuse, clamp(projUv + vec2(-stepUv.x, stepUv.y) * 0.72, 0.001, 0.999)).rgb * 0.06;
        refl += texture2D(tDiffuse, clamp(projUv + vec2(stepUv.x, -stepUv.y) * 0.72, 0.001, 0.999)).rgb * 0.06;
        refl += texture2D(tDiffuse, clamp(projUv - vec2(stepUv.x, stepUv.y) * 0.72, 0.001, 0.999)).rgb * 0.06;
        return refl;
      }

      void main() {
        #include <logdepthbuf_fragment>

        vec2 projUv = clamp(vUv.xy / max(0.0001, vUv.w), vec2(0.002), vec2(0.998));
        vec3 toCam = cameraPosition - vWorldPos;
        float camDist = length(toCam);
        vec3 viewDir = toCam / max(0.0001, camDist);
        float fresnel = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 2.1);
        float distFade = 1.0 - smoothstep(uReflFadeStart, uReflFadeEnd, camDist) * 0.85;
        float reflBudget = clamp(uReflectionStrength, 0.0, 0.60);

        vec3 floorRgb = uBaseColor;

        if (uFloorMode == 0) {
          // 1. Glossy Architectural Porcelain Slabs (chamfered bevels, stone veining, per-tile tonal variation, matte grout)
          vec2 tileCoord = vWorldPos.xz * 0.25;
          vec2 tileId = floor(tileCoord);
          vec2 tileLocal = fract(tileCoord);
          vec2 tileDeriv = max(vec2(0.0001), fwidth(tileCoord));
          float maxDeriv = max(tileDeriv.x, tileDeriv.y);
          // Nyquist-aware distance fade eliminates mid-distance dark grid moiré cleanly
          float seamFade = (1.0 - smoothstep(0.025, 0.115, maxDeriv)) * (1.0 - smoothstep(42.0, 135.0, camDist));
          float detailFade = 1.0 - smoothstep(0.022, 0.13, maxDeriv);
          float microFade = 1.0 - smoothstep(14.0, 75.0, camDist);

          // Fine crisp antialiased recessed grout line
          vec2 edgeDist = min(tileLocal, 1.0 - tileLocal);
          float groutW = max(0.0075, maxDeriv * 0.92);
          float seamX = 1.0 - smoothstep(groutW * 0.4, groutW * 1.25, edgeDist.x);
          float seamY = 1.0 - smoothstep(groutW * 0.4, groutW * 1.25, edgeDist.y);
          float seam = max(seamX, seamY) * seamFade;

          // Analytic chamfered bevel normal around each slab edge
          float bevelW = 0.042;
          vec2 bDir = vec2(0.0);
          if (edgeDist.x < bevelW) {
            bDir.x = (tileLocal.x < 0.5 ? -1.0 : 1.0) * (1.0 - edgeDist.x / bevelW);
          }
          if (edgeDist.y < bevelW) {
            bDir.y = (tileLocal.y < 0.5 ? -1.0 : 1.0) * (1.0 - edgeDist.y / bevelW);
          }
          vec3 tileN = normalize(vec3(bDir.x * 0.30 * detailFade, 1.0, bDir.y * 0.30 * detailFade));
          vec3 nSun = normalize(uSunDir);
          float bevelLit = clamp(dot(tileN, nSun) / max(0.25, nSun.y), 0.80, 1.20);
          // Subtle inner edge ambient occlusion recess next to grout
          float edgeAo = smoothstep(groutW * 0.8, groutW + 0.038, min(edgeDist.x, edgeDist.y));

          // Per-tile hash tonal + subtle warm/cool variation (no repetitive flat checker)
          float checker = mod(tileId.x + tileId.y, 2.0);
          float tileHash = fHash(tileId + vec2(17.3, 41.9));
          float tileTint = fHash(tileId * 1.7 + vec2(5.1, 29.3));
          vec3 baseSlab = mix(uBaseColor * 0.94, uBaseColor * 1.05, checker * 0.4 + tileHash * 0.6);
          baseSlab *= mix(vec3(0.965, 0.985, 1.02), vec3(1.02, 1.0, 0.97), tileTint);

          // Multi-scale honed stone / porcelain veining & mineral speckle
          vec2 stoneUv = vWorldPos.xz * 0.45 + tileId * vec2(2.71, 1.93);
          float veinWarp = fFbm(stoneUv * 0.65);
          float vein = sin(stoneUv.x * 2.1 + stoneUv.y * 1.3 + veinWarp * 4.2) * 0.5 + 0.5;
          float fineVein = smoothstep(0.62, 0.96, vein) * 0.06;
          float macroCloud = (fFbm(stoneUv * 0.35 + vec2(8.1, -3.4)) - 0.5) * 0.085;
          float mineralGrain = (fNoise(vWorldPos.xz * 10.5) - 0.5) * 0.04 * microFade;
          vec3 slabCol = baseSlab * (1.0 + (macroCloud + fineVein + mineralGrain) * detailFade);

          // Apply chamfer directional lighting & gentle edge AO
          slabCol *= mix(1.0, bevelLit, detailFade * 0.78) * mix(0.91, 1.0, mix(1.0, edgeAo, seamFade));

          // Refined architectural light-slate matte grout
          vec3 groutCol = uBaseColor * 0.70 * mix(0.94, 1.05, fNoise(vWorldPos.xz * 18.0) * microFade);
          vec3 litTiles = mix(slabCol, groutCol, seam * 0.78);

          // Honed gloss variation: matte grout receives zero sharp mirror reflection
          float polishBreakup = mix(0.86, 1.10, fFbm(stoneUv * 0.9 + vec2(-4.2, 6.7)));
          float maskGloss = (1.0 - seam * 0.95) * polishBreakup;
          vec3 refl = samplePlanarRefl(projUv + bDir * 0.0018 * detailFade, camDist, 0.68, uFastMode);
          float reflMix = mix(reflBudget * 0.84, min(0.6, reflBudget * 1.15), fresnel) * maskGloss;
          floorRgb = mix(litTiles, refl, clamp(reflMix * distFade, 0.0, 0.58));

          // Crisp sunlit glint along slab bevel edges
          vec3 hVec = normalize(nSun + viewDir);
          float bevelGlint = pow(max(0.0, dot(tileN, hVec)), 52.0) * 0.20 * (1.0 - seam) * detailFade;
          floorRgb += uSunColor * bevelGlint;
        } else if (uFloorMode == 1) {
          // 2. Dark Mirror (near-black glossy floor + thin neon-blue grid lines)
          vec2 gridMajor = vWorldPos.xz * 0.28;
          vec2 derivMajor = max(vec2(0.0001), fwidth(gridMajor));
          vec2 distMajor = abs(fract(gridMajor - 0.5) - 0.5) / derivMajor;
          float majorLine = 1.0 - min(min(distMajor.x, distMajor.y), 1.0);
          float lineFade = 1.0 - smoothstep(32.0, 190.0, camDist);

          vec2 gridMinor = vWorldPos.xz * 1.4;
          vec2 derivMinor = max(vec2(0.0001), fwidth(gridMinor));
          vec2 distMinor = abs(fract(gridMinor - 0.5) - 0.5) / derivMinor;
          float minorLine = (1.0 - min(min(distMinor.x, distMinor.y), 1.0)) * (1.0 - smoothstep(14.0, 52.0, camDist));

          vec3 obsidian = mix(uBaseColor, uSecondaryColor, 0.35 * fresnel);
          vec3 gridLit = obsidian + uAccentColor * (majorLine * 0.68 * lineFade + minorLine * 0.14);
          vec3 refl = samplePlanarRefl(projUv, camDist, 0.22, uFastMode);
          float reflMix = clamp(reflBudget * mix(0.68, 1.12, fresnel) * distFade, 0.0, 0.62);
          floorRgb = mix(gridLit, refl, reflMix);
          floorRgb += uAccentColor * majorLine * 0.22 * lineFade;
        } else if (uFloorMode == 2) {
          // 3. Wet Concrete (troweled aggregate grey concrete with roughness variation & sharp puddles)
          float grain = fFbm(vWorldPos.xz * 0.45);
          float fineGrain = fNoise(vWorldPos.xz * 6.5);
          float puddleField = fFbm(vWorldPos.xz * 0.095 + vec2(3.1, -1.7));
          float puddleMask = smoothstep(0.49, 0.555, puddleField);
          float jointDeriv = max(0.0001, max(fwidth(vWorldPos.x * 0.14), fwidth(vWorldPos.z * 0.14)));
          vec2 jointLocal = abs(fract(vWorldPos.xz * 0.14 - 0.5) - 0.5) / jointDeriv;
          float expJoint = (1.0 - min(min(jointLocal.x, jointLocal.y), 1.0)) * (1.0 - smoothstep(32.0, 140.0, camDist));
          vec3 dryConc = mix(uBaseColor * 0.86, uBaseColor * 1.12, grain * 0.62 + fineGrain * 0.38);
          dryConc = mix(dryConc, uBaseColor * 0.56, expJoint * 0.65);
          vec3 wetConc = dryConc * 0.50;
          vec3 concreteBase = mix(dryConc, wetConc, puddleMask * 0.88);

          vec3 reflDry = samplePlanarRefl(projUv, camDist, 1.05, uFastMode);
          vec3 reflPuddle = samplePlanarRefl(projUv, camDist, 0.10, uFastMode);
          float dampRefl = reflBudget * mix(0.16, 0.32, fresnel) * (1.0 - puddleMask) * (1.0 - expJoint * 0.85);
          float puddleRefl = reflBudget * mix(0.92, 1.25, fresnel) * puddleMask;
          vec3 reflCol = mix(reflDry, reflPuddle, puddleMask);
          floorRgb = mix(concreteBase, reflCol, clamp((dampRefl + puddleRefl) * distFade, 0.0, 0.64));
        } else if (uFloorMode == 3) {
          // 4. Checkerboard Classic (polished marble black & white slabs with bevels & micro-grout)
          vec2 sq = vWorldPos.xz * 0.25;
          vec2 tileId = floor(sq);
          vec2 tileLocal = fract(sq);
          vec2 deriv = max(vec2(0.0001), fwidth(sq));
          float maxDeriv = max(deriv.x, deriv.y);
          float detailFade = 1.0 - smoothstep(0.04, 0.25, maxDeriv);

          vec2 fw = clamp(deriv * 1.25, vec2(0.0), vec2(0.5));
          vec2 p = smoothstep(vec2(0.5) - fw, vec2(0.5) + fw, tileLocal);
          float checker = mix(p.x, 1.0 - p.x, p.y);
          // Subtle marble veining inside each stone square
          vec2 mUv = vWorldPos.xz * 0.65 + tileId * vec2(1.9, 3.1);
          float mVein = smoothstep(0.52, 0.94, sin(mUv.x * 2.4 + mUv.y * 1.5 + fFbm(mUv * 0.7) * 4.5) * 0.5 + 0.5);
          vec3 lightMarble = mix(uBaseColor * 0.94, uBaseColor * 1.03, fFbm(mUv * 0.45)) * (1.0 - mVein * 0.11 * detailFade);
          vec3 darkMarble = mix(uSecondaryColor * 0.92, uSecondaryColor * 1.28, mVein * 0.42 * detailFade);
          vec3 checkerCol = mix(darkMarble, lightMarble, checker);

          vec2 edgeDist = min(tileLocal, 1.0 - tileLocal);
          float seam = (1.0 - smoothstep(0.006, max(0.015, maxDeriv * 1.1), min(edgeDist.x, edgeDist.y))) * detailFade;
          checkerCol = mix(checkerCol, mix(uSecondaryColor, uBaseColor, 0.28) * 0.75, seam * 0.72);

          vec3 refl = samplePlanarRefl(projUv, camDist, 0.52, uFastMode);
          float reflMix = clamp(reflBudget * mix(0.65, 1.05, fresnel) * distFade * (1.0 - seam * 0.88), 0.0, 0.6);
          floorRgb = mix(checkerCol, refl, reflMix);
        } else if (uFloorMode == 4) {
          // 5. Sand Dunes (warm desert sand, wind ripples & sunset directional slope shading)
          vec2 wp = vWorldPos.xz;
          float macroWave = sin(wp.x * 0.09 + wp.y * 0.04 + fFbm(wp * 0.045) * 3.0);
          float ripplePhase = wp.x * 2.2 + wp.y * 0.85 + fFbm(wp * 0.25) * 4.4;
          float rippleWave = sin(ripplePhase);
          float rippleDx = cos(ripplePhase) * 0.28 + cos(wp.x * 0.09 + wp.y * 0.04) * 0.14;
          float grain = (fNoise(wp * 12.0) - 0.5) * 0.05;
          vec3 sandN = normalize(vec3(-rippleDx, 1.0, -cos(ripplePhase) * 0.1));
          float nDotL = clamp(dot(sandN, normalize(uSunDir)), 0.18, 1.0);
          vec3 sandTint = mix(uSecondaryColor, uBaseColor, 0.55 + macroWave * 0.25 + rippleWave * 0.18) + grain;
          floorRgb = sandTint * mix(0.68, 1.14, nDotL) + uSunColor * (pow(nDotL, 5.0) * 0.08);
          if (reflBudget > 0.005) {
            vec3 refl = samplePlanarRefl(projUv, camDist, 1.4, uFastMode);
            floorRgb = mix(floorRgb, refl, clamp(reflBudget * 0.6 * distFade, 0.0, 0.4));
          }
        } else if (uFloorMode == 5) {
          // 6. Water (calm shallow water with gentle ripples & clear reflections)
          vec2 wp = vWorldPos.xz;
          float tShift = uTime * 0.55;
          float w1 = sin(wp.x * 1.15 + wp.y * 0.55 + tShift) * cos(wp.y * 0.9 - tShift * 0.7);
          float w2 = sin(wp.x * 2.3 - wp.y * 1.6 - tShift * 1.1) * 0.45;
          float wNoise = (fFbm(wp * 0.35 + vec2(tShift * 0.18, -tShift * 0.12)) - 0.5) * 0.9;
          vec2 wavePerturb = vec2(w1 + w2 * 0.6 + wNoise, w2 - w1 * 0.6 + wNoise) * 0.0085;
          vec3 waterDepthCol = mix(uSecondaryColor, uBaseColor, 0.5 + 0.35 * fFbm(wp * 0.14));
          float caustic = smoothstep(0.55, 0.92, fNoise(wp * 0.9 + wavePerturb * 14.0)) * 0.12;
          vec3 shallowCol = waterDepthCol + uAccentColor * caustic;

          vec3 refl = samplePlanarRefl(clamp(projUv + wavePerturb, vec2(0.002), vec2(0.998)), camDist, 0.16, uFastMode);
          float waterReflMix = clamp(reflBudget * mix(0.75, 1.25, fresnel) * distFade, 0.0, 0.68);
          floorRgb = mix(shallowCol, refl, waterReflMix);
        } else if (uFloorMode == 6) {
          // 7. Grass Field (short green turf + faint mowing stripes + optional subtle chalk line)
          vec2 wp = vWorldPos.xz;
          float stripeBand = smoothstep(-0.08, 0.08, sin(wp.x * 0.3927)); // 8m wide mowing bands
          float microBlade = fNoise(wp * 9.5) * 0.5 + fNoise(wp * 24.0) * 0.5;
          float pitchPatch = fFbm(wp * 0.085);
          vec3 turfCol = mix(uSecondaryColor, uBaseColor, stripeBand * 0.72 + 0.14);
          turfCol = mix(turfCol * 0.92, turfCol * 1.07, microBlade * 0.6 + pitchPatch * 0.4);

          // Crisp subtle stadium field line along Z = -8 and X grid every 24m
          float zLineCoord = abs(fract((wp.y + 4.0) / 28.0) - 0.5) * 28.0;
          float chalkW = max(0.08, fwidth(wp.y) * 1.6);
          float chalkLine = 1.0 - smoothstep(0.04, chalkW + 0.06, zLineCoord);
          float chalkFade = 1.0 - smoothstep(45.0, 180.0, camDist);
          floorRgb = mix(turfCol, vec3(0.88, 0.92, 0.88), chalkLine * 0.45 * chalkFade);
          if (reflBudget > 0.005) {
            vec3 refl = samplePlanarRefl(projUv, camDist, 1.5, uFastMode);
            floorRgb = mix(floorRgb, refl, clamp(reflBudget * 0.55 * distFade, 0.0, 0.38));
          }
        } else if (uFloorMode == 7) {
          // 8. City Rooftop (dark asphalt aggregate + painted rooftop markings)
          vec2 wp = vWorldPos.xz;
          float aggregate = fNoise(wp * 14.0) * 0.45 + fFbm(wp * 0.35) * 0.55;
          vec3 asphalt = mix(uBaseColor, uSecondaryColor, aggregate);
          // Crisp painted yellow lane divider along X = 0 / +-12m & white perimeter dashes
          float laneDist = abs(fract((wp.y + 5.5) / 22.0) - 0.5) * 22.0;
          float dash = smoothstep(-0.15, 0.15, sin(wp.x * 1.4));
          float paintW = max(0.09, fwidth(wp.y) * 1.6);
          float yellowLine = (1.0 - smoothstep(0.06, paintW + 0.08, laneDist)) * dash;
          float curbLine = 1.0 - smoothstep(0.09, paintW + 0.1, abs(fract((wp.y - 3.5) / 36.0) - 0.5) * 36.0);
          float lineFade = 1.0 - smoothstep(38.0, 170.0, camDist);
          asphalt = mix(asphalt, uAccentColor, yellowLine * 0.85 * lineFade);
          asphalt = mix(asphalt, vec3(0.78, 0.82, 0.88), curbLine * 0.52 * lineFade);

          vec3 refl = samplePlanarRefl(projUv, camDist, 1.25, uFastMode);
          float reflMix = clamp(reflBudget * mix(0.45, 0.9, fresnel) * distFade, 0.0, 0.42);
          floorRgb = mix(asphalt, refl, reflMix);
        } else if (uFloorMode == 8) {
          // 9. Snow / Ice (white-blue ice with crisp multi-scale cracks & strong glossy reflections)
          vec2 wp = vWorldPos.xz;
          float snowDrift = fFbm(wp * 0.14);
          float crack1 = 1.0 - smoothstep(0.0, 0.018, abs(fFbm(wp * 0.42 + vec2(4.2, -1.9)) - 0.5));
          float crack2 = 1.0 - smoothstep(0.0, 0.012, abs(fFbm(wp * 1.15 - vec2(1.7, 3.1)) - 0.5));
          float crackFade = 1.0 - smoothstep(26.0, 115.0, camDist);
          float crackMask = clamp(crack1 * 0.8 + crack2 * 0.48, 0.0, 1.0) * crackFade;
          vec3 iceBase = mix(uSecondaryColor, uBaseColor, 0.35 + snowDrift * 0.65);
          iceBase = mix(iceBase, uAccentColor * 0.72, crackMask * 0.62);
          float frostSparkle = smoothstep(0.78, 0.98, fNoise(wp * 14.0)) * 0.16 * crackFade;
          iceBase += vec3(0.88, 0.95, 1.0) * frostSparkle;

          vec3 refl = samplePlanarRefl(projUv, camDist, 0.24, uFastMode);
          float iceGloss = mix(0.68, 1.18, fresnel) * (1.0 - snowDrift * 0.22);
          float reflMix = clamp(reflBudget * iceGloss * distFade, 0.0, 0.62);
          floorRgb = mix(iceBase, refl, reflMix);
        } else {
          // 10. Studio Cyc (seamless matte grey infinity floor with subtle overhead softbox pool)
          float pool = 1.0 - smoothstep(8.0, 92.0, camDist);
          vec3 cyc = mix(uHorizonColor, uBaseColor, 0.25 + pool * 0.75);
          floorRgb = cyc;
          if (reflBudget > 0.005) {
            vec3 refl = samplePlanarRefl(projUv, camDist, 1.15, uFastMode);
            floorRgb = mix(floorRgb, refl, clamp(reflBudget * mix(0.4, 0.85, fresnel) * distFade, 0.0, 0.48));
          }
        }

        float horizonBlend = smoothstep(uHorizonFadeStart, uHorizonFadeEnd, camDist);

        // Soft warm specular streak along sun azimuth across reflective / semi-gloss floor
        vec3 nSunDir = normalize(uSunDir);
        vec3 reflRay = normalize(vec3(-viewDir.x, max(0.02, viewDir.y), -viewDir.z));
        float alignSun = max(0.0, dot(normalize(vec2(reflRay.x, reflRay.z) + vec2(0.0001)), normalize(vec2(nSunDir.x, nSunDir.z) + vec2(0.0001))));
        float elevMatch = exp(-pow((reflRay.y - max(0.08, nSunDir.y * 0.85)) * 3.8, 2.0));
        float sunSpec = (pow(alignSun, 26.0) * 0.36 + pow(alignSun, 7.0) * 0.12) * elevMatch * mix(0.35, 1.0, fresnel) * uSunSpecIntensity * (1.0 - horizonBlend);
        floorRgb += uSunColor * sunSpec;

        floorRgb = mix(floorRgb, uHorizonColor, horizonBlend * (uFloorMode == 9 ? 1.0 : 0.92));

        if (uBloomExtract > 0.5) {
          // Only bright neon floor lines (Dark Mirror) and genuine HDR specular highlights bloom; diffuse snow/tiles never wash out
          vec3 bloomFloor = max(floorRgb - vec3(0.92), vec3(0.0));
          if (uFloorMode == 1) {
            vec2 gMaj = vWorldPos.xz * 0.28;
            vec2 dMaj = max(vec2(0.0001), fwidth(gMaj));
            vec2 distM = abs(fract(gMaj - 0.5) - 0.5) / dMaj;
            float mLine = 1.0 - min(min(distM.x, distM.y), 1.0);
            float lFade = 1.0 - smoothstep(32.0, 190.0, camDist);
            bloomFloor += uAccentColor * (mLine * 1.15 * lFade) * (1.0 - horizonBlend);
          }
          gl_FragColor = vec4(bloomFloor, 1.0);
        } else {
          gl_FragColor = vec4(max(floorRgb, vec3(0.0)), 1.0);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  };
}

/**
 * Builds an atmospheric ring of distant blurred-edge skyscraper silhouettes for the City Rooftop floor style.
 */
export function createCityRooftopSkyline(fogColorHex: string): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const radius = 295;
  const count = 88;
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const bldgMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#2d3e58').lerp(new THREE.Color(fogColorHex), 0.42),
    fog: true,
    transparent: true,
    opacity: 0.78,
  });

  const mesh = new THREE.InstancedMesh(boxGeo, bldgMat, count);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (hash2D(i, 3) - 0.5) * 0.05;
    const dist = radius + (hash2D(i, 11) - 0.5) * 65;
    const w = 14 + hash2D(i, 17) * 26;
    const d = 14 + hash2D(i, 23) * 22;
    const h = 16 + Math.pow(hash2D(i, 29), 1.45) * 76;
    dummy.position.set(Math.cos(angle) * dist, h * 0.5 - 1.5, Math.sin(angle) * dist);
    dummy.rotation.set(0, -angle, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;

  // Soft misty skyline base band along horizon
  const mistGeo = new THREE.CylinderGeometry(radius - 35, radius - 35, 34, 48, 1, true);
  const mistMat = new THREE.MeshBasicMaterial({
    color: fogColorHex,
    side: THREE.BackSide,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    fog: false,
  });
  const mistMesh = new THREE.Mesh(mistGeo, mistMat);
  mistMesh.position.y = 14;

  group.add(mesh, mistMesh);

  return {
    group,
    dispose: () => {
      boxGeo.dispose();
      bldgMat.dispose();
      mistGeo.dispose();
      mistMat.dispose();
    },
  };
}

export interface PillarPoolOptions {
  metalVariant?: PillarMetalVariant;
  marbleVariant?: PillarMarbleVariant;
  graniteVariant?: PillarGraniteVariant;
  reliefTexture?: PillarReliefTextureId;
}

export interface PillarMicroVariation {
  uvOffset: [number, number];
  uvRotationSteps: 0 | 1 | 2 | 3;
  uvAngle: number;
  mirrorX: 1 | -1;
  mirrorY: 1 | -1;
  repeatScaleJitter: number; // 0.85..1.15 (±15%)
  brightnessJitter: number; // -0.08..+0.08 (±8%)
  hueJitter: number; // -0.02..+0.02 (slight hue shift)
  roughnessMultiplier: number; // 0.88..1.12 (±12%)
  roughnessJitter: number; // kept for legacy non-photo styles
}

/**
 * Deterministic per-pillar micro-variation derived strictly from pillar index so
 * no two pillars match and preview/export produce identical surfaces.
 */
export function computePillarMicroSeed(pillarIndex: number): PillarMicroVariation {
  const s = Math.max(0, Math.floor(pillarIndex)) + 1;
  const r1 = hash2D(s * 1.37, 11.73);
  const r2 = hash2D(s * 2.91, 47.19);
  const r3 = hash2D(s * 4.13, 83.41);
  const r4 = hash2D(s * 5.77, 19.83);
  const r5 = hash2D(s * 6.53, 61.29);
  const r6 = hash2D(s * 8.41, 29.13);
  const r7 = hash2D(s * 9.17, 73.61);
  const r8 = hash2D(s * 11.09, 37.97);
  const uvRotationSteps = (Math.floor(r3 * 4) & 3) as 0 | 1 | 2 | 3;
  return {
    uvOffset: [r1, r2],
    uvRotationSteps,
    uvAngle: uvRotationSteps * (Math.PI * 0.5),
    mirrorX: r5 < 0.5 ? -1 : 1,
    mirrorY: r7 < 0.5 ? -1 : 1,
    repeatScaleJitter: 0.85 + r8 * 0.3, // ±15%
    brightnessJitter: (r4 - 0.5) * 0.16, // ±8%
    hueJitter: (hash2D(s * 13.31, 53.17) - 0.5) * 0.04, // slight hue shift (±7.2°)
    roughnessMultiplier: 0.88 + r6 * 0.24, // ±12%
    roughnessJitter: (r6 - 0.5) * 0.06,
  };
}

export interface ResolvedPillarMaterialSpec {
  styleId: PillarStyleId;
  textureSize: 512 | 1024;
  anisotropy: number;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  envMapIntensity: number;
  opacity: number;
  transparent: boolean;
  isMetallicSurface: boolean;
  baseHex: string;
  accentHex: string;
  bottomHex: string;
  tileWorldSpan: number;
  normalScale: number;
  emissiveHex: string | null;
  emissiveIntensity: number;
  brushedTopBand: boolean;
  isPhotoPbr: boolean;
}

export function resolvePillarMaterialSpec(params: {
  styleId: PillarStyleId;
  primaryHex: string;
  bottomHex: string;
  colorMode: PillarColorMode;
  quality?: PreviewQuality;
  maxAnisotropy?: number;
  roughnessOffset?: number;
  metalnessOffset?: number;
  textureScale?: number;
  solidFinish?: PillarSolidFinish;
  metalVariant?: PillarMetalVariant;
  marbleVariant?: PillarMarbleVariant;
  graniteVariant?: PillarGraniteVariant;
  brushedTopBand?: boolean;
  boostHighlight?: boolean;
  isThumbnail?: boolean;
}): ResolvedPillarMaterialSpec {
  const {
    styleId,
    primaryHex,
    bottomHex,
    colorMode,
    quality = 'high',
    maxAnisotropy = 4,
    roughnessOffset = 0,
    metalnessOffset = 0,
    textureScale = 1.0,
    solidFinish = DEFAULT_PILLAR_SOLID_FINISH,
    metalVariant = DEFAULT_PILLAR_METAL_VARIANT,
    marbleVariant = DEFAULT_PILLAR_MARBLE_VARIANT,
    graniteVariant = DEFAULT_PILLAR_GRANITE_VARIANT,
    brushedTopBand = DEFAULT_PILLAR_BRUSHED_TOP_BAND,
    boostHighlight = false,
    isThumbnail = false,
  } = params;

  const def: PillarStyleDef = PILLAR_STYLE_MAP[styleId] ?? PILLAR_STYLE_MAP.graniteSpeckle;
  const textureSize: 512 | 1024 = quality === 'low' ? 512 : 1024;
  const anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
  void graniteVariant;

  let baseRoughness = def.roughness;
  let baseMetalness = def.metalness;
  let clearcoat = def.clearcoat;
  let clearcoatRoughness = def.clearcoatRoughness;
  let baseEnvIntensity = def.envMapIntensity;

  if (styleId === 'solidColor') {
    const fin = SOLID_FINISH_OPTIONS.find((f) => f.id === solidFinish) ?? SOLID_FINISH_OPTIONS[1];
    baseRoughness = fin.roughness;
    baseMetalness = fin.metalness;
    clearcoat = fin.clearcoat;
    clearcoatRoughness = fin.clearcoatRoughness;
    baseEnvIntensity = fin.envMapIntensity;
  }

  const clampNum = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const photoEntry = getPhotoPbrEntry(styleId, marbleVariant);
  const isPhotoPbr = Boolean(photoEntry);

  // For photo PBR styles, material roughness MUST be 1 so the roughness map controls the surface
  const roughness = isPhotoPbr
    ? 1.0
    : clampNum(baseRoughness + clampNum(roughnessOffset, -0.4, 0.4), 0.04, 0.98);
  const metalness = clampNum(baseMetalness + clampNum(metalnessOffset, -0.5, 0.5), 0.0, 1.0);
  const isMetallicSurface =
    styleId === 'brushedSteel' ||
    styleId === 'polishedMetal' ||
    styleId === 'goldPolished' ||
    styleId === 'goldHammered' ||
    styleId === 'silverBrushed' ||
    styleId === 'chromeMirror' ||
    styleId === 'corrugatedIron' ||
    styleId === 'rustedMetal' ||
    styleId === 'patinaCopper' ||
    metalness >= 0.35;

  // Keep environment lighting ON for photo PBR styles so glossy and rough areas visibly differ
  let envMapIntensity =
    !isPhotoPbr && quality === 'low' && isMetallicSurface
      ? 0
      : isThumbnail && styleId === 'boldTiles'
        ? 0.18
        : isPhotoPbr
          ? Math.max(0.55, baseEnvIntensity)
          : baseEnvIntensity;

  const accentCol = new THREE.Color(primaryHex);
  const bottomCol = new THREE.Color(bottomHex);
  let topCol = accentCol.clone();
  let botCol = bottomCol.clone();

  if (isPhotoPbr) {
    if (photoEntry?.fixedTintHex) {
      // Fixed-tint CC0 metals/stones (gold, silver, chrome, roman marble, travertine, obsidian)
      topCol = new THREE.Color(photoEntry.fixedTintHex);
      botCol = topCol.clone();
    } else if (def.supportsAccent) {
      // Tinted photo styles: desaturate photo map in shader and multiply by exact item colour
      topCol = accentCol.clone();
      botCol = bottomCol.clone();
    } else {
      // Natural photo styles keep their original photographed colours verbatim
      topCol = new THREE.Color('#ffffff');
      botCol = new THREE.Color('#ffffff');
    }
  } else if (styleId === 'glossyPlain') {
    topCol = accentCol.clone();
    botCol = bottomCol.clone();
  } else if (styleId === 'moneyStack') {
    const tint = colorMode === 'perItem' ? 0.27 : 0.1;
    topCol = new THREE.Color('#f7f4ea').lerp(accentCol, tint);
    botCol = new THREE.Color('#f7f4ea').lerp(bottomCol, tint);
  } else if (styleId === 'carbonFibre') {
    const tint = colorMode === 'perItem' ? 0.36 : colorMode === 'singleAccent' ? 0.24 : 0.18;
    topCol = new THREE.Color('#d6dde6').lerp(accentCol, tint);
    botCol = new THREE.Color('#d6dde6').lerp(bottomCol, tint);
  } else if (styleId === 'frostedGlass') {
    const glassBase = new THREE.Color('#8cd1f6');
    topCol =
      colorMode === 'perItem'
        ? glassBase.clone().lerp(accentCol, 0.56)
        : glassBase.clone().lerp(accentCol, 0.42);
    botCol =
      colorMode === 'twoToneGradient'
        ? glassBase.clone().lerp(bottomCol, 0.45)
        : topCol.clone().lerp(new THREE.Color('#3b82c4'), 0.3);
  } else if (styleId === 'neonGrid') {
    const tint = colorMode === 'perItem' ? 0.48 : 0.24;
    topCol = new THREE.Color('#dce3ec').lerp(accentCol, tint);
    botCol = new THREE.Color('#dce3ec').lerp(bottomCol, tint);
  }

  if (boostHighlight && styleId !== 'moneyStack' && styleId !== 'marble' && !isPhotoPbr) {
    topCol.offsetHSL(0, 0, 0.03);
  }

  // Photo PBR styles use ~1 texture tile per 3 world units so tall pillars show more tile
  const baseSpan = isPhotoPbr
    ? 3.0
    : styleId === 'glossyPlain'
      ? 2.4
      : styleId === 'moneyStack'
        ? 2.2
        : styleId === 'solidColor'
          ? 2.4
          : styleId === 'carbonFibre'
            ? 0.95
            : styleId === 'frostedGlass'
              ? 2.4
              : styleId === 'neonGrid'
                ? 1.8
                : isThumbnail
                  ? 1.05
                  : 1.6;
  const tileWorldSpan = baseSpan * clampNum(textureScale, 0.4, 2.5);

  const normalScale = isPhotoPbr
    ? photoEntry!.normalScale
    : styleId === 'glossyPlain'
      ? 0.06
      : styleId === 'moneyStack'
        ? 0.68
        : styleId === 'carbonFibre'
          ? 0.82
          : styleId === 'solidColor'
            ? solidFinish === 'gloss'
              ? 0.04
              : 0.1
            : 0.58;

  let emissiveHex: string | null = null;
  let emissiveIntensity = 0;
  if (styleId === 'neonGrid') {
    emissiveHex = `#${accentCol.getHexString()}`;
    emissiveIntensity = 1.45;
  } else if (boostHighlight) {
    emissiveHex = `#${accentCol.getHexString()}`;
    emissiveIntensity = 0.14;
  }

  return {
    styleId,
    textureSize,
    anisotropy,
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness,
    envMapIntensity,
    opacity: def.opacity,
    transparent: def.transparent,
    isMetallicSurface,
    baseHex: `#${topCol.getHexString()}`,
    accentHex: `#${accentCol.getHexString()}`,
    bottomHex: `#${botCol.getHexString()}`,
    tileWorldSpan,
    normalScale,
    emissiveHex,
    emissiveIntensity,
    brushedTopBand: styleId === 'brushedSteel' ? brushedTopBand : false,
    isPhotoPbr,
  };
}

/**
 * Draws a tileable 2 x 5 grid of crisp small US $100 bills using `/assets/usd_100_obverse.jpg`
 * (with currency straps and subtle shadow seams) for the top face of Money Stack pillars.
 */
function createMoneyStackBanknoteTexture(
  textureSize: number,
  anisotropy: number
): { tex: THREE.CanvasTexture; unsubscribe: () => void } {
  const size = textureSize <= 512 ? 512 : 1024;
  const s = size / 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(4, Math.max(1, anisotropy));

  const drawGrid = (dollarImg?: HTMLImageElement | null) => {
    ctx.fillStyle = '#1b2620';
    ctx.fillRect(0, 0, size, size);
    const cols = 2;
    const rows = 5;
    const cellW = size / cols;
    const cellH = size / rows;
    const padX = Math.max(3, 7 * s);
    const padY = Math.max(3, 6 * s);
    const hasImg = Boolean(dollarImg && dollarImg.complete && dollarImg.naturalWidth > 0);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cellW + padX;
        const y = r * cellH + padY;
        const w = cellW - padX * 2;
        const h = cellH - padY * 2;
        if (hasImg && dollarImg) {
          ctx.drawImage(dollarImg, x, y, w, h);
          ctx.strokeStyle = 'rgba(12, 22, 16, 0.35)';
          ctx.lineWidth = Math.max(1.5, 2.5 * s);
          ctx.strokeRect(x, y, w, h);
        } else {
          // Clean $100 placeholder until /assets/usd_100_obverse.jpg arrives
          const bg = ctx.createLinearGradient(x, y, x + w, y + h);
          bg.addColorStop(0, '#dde5d3');
          bg.addColorStop(1, '#bcc9b1');
          ctx.fillStyle = bg;
          ctx.fillRect(x, y, w, h);
          ctx.strokeStyle = '#1c3a27';
          ctx.lineWidth = Math.max(2, 4 * s);
          ctx.strokeRect(x + 4 * s, y + 4 * s, w - 8 * s, h - 8 * s);
          ctx.fillStyle = '#2563eb';
          ctx.fillRect(x + w * 0.56, y + 5 * s, 9 * s, h - 10 * s);
          ctx.fillStyle = '#22362a';
          ctx.beginPath();
          ctx.ellipse(x + w * 0.37, y + h * 0.53, 24 * s, 28 * s, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1b3524';
          ctx.font = `900 ${Math.round(24 * s)}px Georgia, serif`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText('100', x + 12 * s, y + 10 * s);
          ctx.fillStyle = '#b45309';
          ctx.textAlign = 'right';
          ctx.textBaseline = 'bottom';
          ctx.fillText('100', x + w - 12 * s, y + h - 8 * s);
        }

        // Authentic ivory & gold currency strap binding each small stack
        const strapW = Math.max(10, 22 * s);
        const sx = x + w * 0.58;
        ctx.fillStyle = '#f8f3e3';
        ctx.fillRect(sx, y, strapW, h);
        ctx.fillStyle = '#d4a117';
        ctx.fillRect(sx, y, Math.max(1.5, 3 * s), h);
        ctx.fillRect(sx + strapW - Math.max(1.5, 3 * s), y, Math.max(1.5, 3 * s), h);
      }
    }
    tex.needsUpdate = true;
  };

  drawGrid(null);
  const unsubscribe = subscribeUsdBillImage((img) => {
    drawGrid(img);
  });
  return { tex, unsubscribe };
}

function createPillarStyleSurfaceSet(
  styleId: PillarStyleId,
  maxAnisotropy = 4,
  textureSize: 512 | 1024 = 1024,
  options: PillarPoolOptions = {}
): ThemeSurfaceSet {
  const aniso = Math.min(4, Math.max(1, maxAnisotropy));
  const size = textureSize <= 512 ? 512 : 1024;
  const variantKey =
    styleId === 'graniteSpeckle'
      ? options.graniteVariant === 'coarse'
        ? 'coarse'
        : 'fine'
      : styleId === 'marble'
        ? options.marbleVariant === 'black'
          ? 'black'
          : 'white'
        : '';
  const cacheKey = `${styleId}:${size}:${variantKey}`;
  const cached = surfaceSetCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  if (styleId === 'boldTiles') {
    const set = createThemePillarTextures('boldTiles', aniso, '#0ea5e9', size);
    surfaceSetCache.set(cacheKey, set);
    return set;
  }

  const s = size / 1024;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d', { willReadFrequently: true })!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  rCtx.fillStyle = '#909090';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let eCanvas: HTMLCanvasElement | null = null;
  let normalStrength = 2.0;

  if (styleId === 'graniteSpeckle') {
    const isCoarse = options.graniteVariant === 'coarse';
    const px = size * size;
    const heightField = new Float32Array(px);
    const roughField = new Float32Array(px);
    const cData = new Uint8ClampedArray(px * 4);
    const scaleBase = isCoarse ? 14 : 22;

    for (let y = 0; y < size; y++) {
      const v = y / size;
      const row = y * size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = row + x;
        const p4 = idx * 4;

        // Macro feldspar wash + domain-warped grain clumping (3 mineral sizes)
        const warp = domainWarp(u, v, 4, 4, 0.06, 3, 19);
        const wu = warp[0];
        const wv = warp[1];
        const macro = fbm(u, v, 3, 3, 5, 2, 0.5, 11);

        const wCoarse = tileableWorley2D(wu, wv, scaleBase, scaleBase, 29);
        const edgeCoarse = smoothstep01(0.0, 0.14, wCoarse.f2 - wCoarse.f1);
        const cId = wCoarse.cellId;

        const wMed = tileableWorley2D(wu, wv, scaleBase * 2, scaleBase * 2, 67);
        const edgeMed = smoothstep01(0.0, 0.18, wMed.f2 - wMed.f1);
        const mId = wMed.cellId;

        const wFine = tileableWorley2D(u, v, scaleBase * 4, scaleBase * 4, 131);
        const fId = wFine.cellId;

        // Clump mask biases dark biotite grains into natural clusters instead of uniform dots
        const clump = fbm(u, v, 6, 6, 4, 2, 0.5, 211);
        const biotite =
          (mId < 0.24 && clump > 0.42 ? 1 : 0) * 0.72 +
          (fId < 0.18 && clump > 0.36 ? 1 : 0) * 0.55;
        const quartz =
          (cId > 0.68 ? 1 : 0) * 0.65 +
          (mId > 0.78 ? 1 : 0) * 0.45 +
          (fId > 0.86 ? 1 : 0) * 0.35;
        const feldspar = 1 - clamp01(biotite * 0.85 + quartz * 0.6);

        let r = 198 + (macro - 0.5) * 28;
        let g = 202 + (macro - 0.5) * 26;
        let b = 208 + (macro - 0.5) * 24;

        r = r * feldspar + 46 * (1 - feldspar) * clamp01(biotite);
        g = g * feldspar + 52 * (1 - feldspar) * clamp01(biotite);
        b = b * feldspar + 60 * (1 - feldspar) * clamp01(biotite);

        const qMix = clamp01(quartz * 0.65);
        r = lerpNum(r, 246, qMix);
        g = lerpNum(g, 245, qMix);
        b = lerpNum(b, 240, qMix);

        const grainEdge = edgeCoarse * 0.55 + edgeMed * 0.45;
        const h = clamp01(
          0.32 +
            grainEdge * 0.26 +
            macro * 0.16 +
            quartz * 0.16 -
            biotite * 0.14 -
            (1 - edgeCoarse) * 0.08
        );
        heightField[idx] = h;
        roughField[idx] = clamp01(0.56 - quartz * 0.2 + biotite * 0.16 + (1 - grainEdge) * 0.22);

        cData[p4] = Math.round(clamp01(r / 255) * 255);
        cData[p4 + 1] = Math.round(clamp01(g / 255) * 255);
        cData[p4 + 2] = Math.round(clamp01(b / 255) * 255);
      }
    }

    finalizeHeightFieldMaps(
      size,
      heightField,
      roughField,
      cData,
      bCanvas,
      bCtx,
      cCanvas,
      ctx,
      rCanvas,
      rCtx,
      isCoarse ? 2 : 1,
      0.38
    );
    normalStrength = isCoarse ? 2.1 : 1.45;
  } else if (styleId === 'glossyPlain') {
    // Ultra-clean glossy base with soft vertical sheen variation
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, '#fcfdfe');
    g.addColorStop(0.55, '#f4f6f9');
    g.addColorStop(1, '#e6ebf1');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#d8d8d8';
    rCtx.fillRect(0, 0, 512, 512);
    normalStrength = 0.2;
  } else if (styleId === 'brushedSteel') {
    const px = size * size;
    const heightField = new Float32Array(px);
    const roughField = new Float32Array(px);
    const cData = new Uint8ClampedArray(px * 4);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      const row = y * size;
      const sheenBand = fbm(0.25, v, 1, 6, 4, 2, 0.5, 43);
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = row + x;
        const p4 = idx * 4;

        // Heavily stretched tileable fBm produces long seamless anisotropic brushed streaks
        const streakPrimary = fbm(u, v, 2, 64, 5, 2, 0.5, 13);
        const streakFine = fbm(u + 0.19, v + 0.31, 4, 160, 3, 2, 0.5, 89);

        // Light diagonal micro-scratches from subtle warped ridge noise
        const sCoord = u + v * 0.25;
        const scratchNoise = fbm(sCoord, v - u * 0.125, 3, 48, 3, 2, 0.5, 173);
        const scratch = smoothstep01(0.76, 0.86, scratchNoise) * 0.18;

        // Subtle machined horizontal seam line wrapping cleanly
        const seamDist = Math.abs(v - 0.5);
        const seam = (1 - smoothstep01(0.0, 0.004, seamDist)) * 0.28;

        const h = clamp01(0.5 + (streakPrimary - 0.5) * 0.42 + (streakFine - 0.5) * 0.28 - scratch - seam);
        heightField[idx] = h;
        roughField[idx] = clamp01(0.32 + (0.5 - h) * 0.24 + scratch * 0.28 + seam * 0.22);

        const lum = lerpNum(188, 222, h) + (sheenBand - 0.5) * 14 - scratch * 26 - seam * 38;
        cData[p4] = Math.round(clamp01((lum - 3) / 255) * 255);
        cData[p4 + 1] = Math.round(clamp01(lum / 255) * 255);
        cData[p4 + 2] = Math.round(clamp01((lum + 6) / 255) * 255);
      }
    }

    finalizeHeightFieldMaps(
      size,
      heightField,
      roughField,
      cData,
      bCanvas,
      bCtx,
      cCanvas,
      ctx,
      rCanvas,
      rCtx,
      1,
      0.26
    );
    normalStrength = 1.65;
  } else if (styleId === 'moneyStack') {
    // 2 columns of stacked small cotton-paper banknote bundles matching the 2x5 roof bill layout
    ctx.fillStyle = '#d5d8ca';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#787878';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#c8c8c8'; // believable matte paper roughness
    rCtx.fillRect(0, 0, 512, 512);

    const cols = 2;
    const colW = size / cols;
    const sheetRows = 96;
    const rowH = size / sheetRows;
    for (let c = 0; c < cols; c++) {
      const colX = c * colW;
      const seamPad = Math.max(2, 4 * s);
      const innerW = colW - seamPad;
      for (let r = 0; r < sheetRows; r++) {
        const y = r * rowH;
        const seed = hash2D(r + 1 + c * 37, 7);
        const tone = Math.round((seed - 0.5) * 12);
        const sageEdge = (r + c * 3) % 8 === 0;
        const rr = (sageEdge ? 196 : 224) + tone;
        const gg = (sageEdge ? 210 : 225) + tone;
        const bb = (sageEdge ? 186 : 206) + tone;
        ctx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
        ctx.fillRect(colX + seamPad * 0.5, y, innerW, rowH * 0.74);

        // Individual bill groove + stronger pack boundary every 16 notes
        const isPackSeam = (r + c * 8) % 16 === 0;
        ctx.fillStyle = isPackSeam ? 'rgba(30, 46, 35, 0.42)' : 'rgba(66, 74, 62, 0.22)';
        ctx.fillRect(colX + seamPad * 0.5, y + rowH * 0.74, innerW, Math.max(1, rowH * 0.26));

        for (let k = 0; k < 3; k++) {
          const nx = colX + seamPad * 0.5 + hash2D(r * 13 + k + c * 19, 17) * (innerW - 24 * s);
          const nw = (14 + hash2D(r + k, 23) * 38) * s;
          ctx.fillStyle = k % 2 === 0 ? 'rgba(46, 68, 50, 0.10)' : 'rgba(255, 253, 245, 0.16)';
          ctx.fillRect(nx, y, nw, rowH * 0.72);
        }

        bCtx.fillStyle = isPackSeam ? '#3e3e3e' : '#c6c6c6';
        bCtx.fillRect(colX + seamPad * 0.5, y, innerW, rowH * 0.74);
        bCtx.fillStyle = '#5a5a5a';
        bCtx.fillRect(colX + seamPad * 0.5, y + rowH * 0.74, innerW, Math.max(1, rowH * 0.26));
      }

      // Vertical column joint between adjacent bill stacks
      ctx.fillStyle = 'rgba(24, 38, 28, 0.48)';
      ctx.fillRect(colX, 0, seamPad * 0.5, size);
      ctx.fillRect(colX + colW - seamPad * 0.5, 0, seamPad * 0.5, size);
      bCtx.fillStyle = '#323232';
      bCtx.fillRect(colX, 0, seamPad * 0.5, size);
      bCtx.fillRect(colX + colW - seamPad * 0.5, 0, seamPad * 0.5, size);

      // Vertical currency strap per small bill stack column
      const sx = colX + colW * 0.58;
      const strapW = Math.max(12, 24 * s);
      ctx.fillStyle = 'rgba(247, 241, 218, 0.90)';
      ctx.fillRect(sx, 0, strapW, size);
      ctx.fillStyle = 'rgba(212, 161, 23, 0.92)';
      ctx.fillRect(sx, 0, Math.max(2, 3 * s), size);
      ctx.fillRect(sx + strapW - Math.max(2, 3 * s), 0, Math.max(2, 3 * s), size);
    }
    normalStrength = 2.05;
  } else if (styleId === 'grayTiles') {
    // Consistent architectural porcelain-grey tiles with believable grout & subtle imperfections
    ctx.fillStyle = '#4f565f'; // Natural recessed cement grout
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#2c2c2c';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#dcdcdc'; // Matte grout seams
    rCtx.fillRect(0, 0, 512, 512);

    const gridN = 4;
    const cell = size / gridN;
    const grout = Math.max(2, Math.round(5 * s));
    for (let r = 0; r < gridN; r++) {
      for (let c = 0; c < gridN; c++) {
        const x = c * cell + grout * 0.5;
        const y = r * cell + grout * 0.5;
        const tw = cell - grout;
        const th = cell - grout;

        // Tight realistic batch variation across architectural tiles (±7 luminance)
        const delta = Math.round((hash2D(c + 5, r + 13) - 0.5) * 14);
        const hi = Math.min(220, 168 + delta);
        const lo = Math.max(115, 154 + delta);
        const tg = ctx.createLinearGradient(x, y, x + tw, y + th);
        tg.addColorStop(0, `rgb(${hi}, ${hi + 2}, ${hi + 4})`);
        tg.addColorStop(1, `rgb(${lo}, ${lo + 2}, ${lo + 5})`);
        ctx.fillStyle = tg;
        ctx.fillRect(x, y, tw, th);

        // Subtle ceramic micro-imperfections inside each tile
        for (let k = 0; k < 28; k++) {
          const sx = x + hash2D(r * 31 + c * 17 + k, 7) * tw;
          const sy = y + hash2D(r * 19 + c * 29 + k, 13) * th;
          const sr = (1.5 + hash2D(k, c + r) * 3.5) * s;
          ctx.fillStyle = k % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(30,36,44,0.04)';
          ctx.fillRect(sx, sy, sr, sr);
        }

        // Restrained chamfer catch along top/left and hairline shadow on bottom/right
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(x, y, tw, 1.5 * s);
        ctx.fillRect(x, y, 1.5 * s, th);
        ctx.fillStyle = 'rgba(20,26,34,0.10)';
        ctx.fillRect(x, y + th - 1.5 * s, tw, 1.5 * s);
        ctx.fillRect(x + tw - 1.5 * s, y, 1.5 * s, th);

        bCtx.fillStyle = '#c8c8c8';
        bCtx.fillRect(x, y, tw, th);
        bCtx.fillStyle = '#dfdfdf';
        bCtx.fillRect(x + 3 * s, y + 3 * s, tw - 6 * s, th - 6 * s);

        const roughTone = Math.round(168 + (hash2D(c + 23, r + 41) - 0.5) * 18);
        rCtx.fillStyle = `rgb(${roughTone},${roughTone},${roughTone})`;
        rCtx.fillRect((x / size) * 512, (y / size) * 512, (tw / size) * 512, (th / size) * 512);
      }
    }
    normalStrength = 1.75;
  } else if (styleId === 'solidColor') {
    // Clean, rich manufactured pigment surface with ultra-fine matte/satin micro-texture
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#f8f8f8';
    rCtx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 3200; i++) {
      const px = hash2D(i * 1.17, 1) * size;
      const py = hash2D(i * 1.43, 2) * size;
      const sz = (1.0 + hash2D(i, 3) * 1.8) * s;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.012)' : 'rgba(0,0,0,0.012)';
      ctx.fillRect(px, py, sz, sz);
      bCtx.fillStyle = i % 2 === 0 ? '#868686' : '#7a7a7a';
      bCtx.fillRect(px, py, sz, sz);
    }
    normalStrength = 0.25;
  } else if (styleId === 'polishedMetal') {
    // Mirror-grade smooth metal with faint precision anisotropy
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#202020';
    rCtx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 240; i++) {
      const y = hash2D(i, 5) * size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(15,23,42,0.03)';
      ctx.fillRect(0, y, size, 2 * s);
    }
    normalStrength = 0.5;
  } else if (styleId === 'marble') {
    const isBlack = options.marbleVariant === 'black';
    const px = size * size;
    const heightField = new Float32Array(px);
    const roughField = new Float32Array(px);
    const cData = new Uint8ClampedArray(px * 4);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      const row = y * size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = row + x;
        const p4 = idx * 4;

        // Domain-warped multi-octave fBm drives natural mineral veins & soft calcite depth
        const warp1 = domainWarp(u, v, 3, 3, 0.28, 5, 23);
        const warp2 = domainWarp(warp1[0], warp1[1], 4, 4, 0.12, 4, 73);
        const depthCloud = fbm(warp1[0], warp1[1], 3, 3, 5, 2, 0.5, 41);
        const fineCloud = fbm(u, v, 6, 6, 4, 2, 0.5, 97);

        const primaryWave = Math.sin((u * 2 + v * 1 + fbm(warp2[0], warp2[1], 3, 3, 5, 2, 0.5, 131) * 2.4) * Math.PI * 2);
        const primaryVein = Math.pow(1 - Math.abs(primaryWave), 10);

        const branchWave = Math.sin((u * 1 - v * 2 + fbm(warp2[0] + 0.4, warp2[1] - 0.2, 5, 5, 4, 2, 0.5, 191) * 1.9) * Math.PI * 2);
        const secondaryVein = Math.pow(1 - Math.abs(branchWave), 16) * 0.62;
        const veinTotal = clamp01(primaryVein + secondaryVein);

        const h = clamp01(0.76 - primaryVein * 0.28 - secondaryVein * 0.14 + (depthCloud - 0.5) * 0.14 + (fineCloud - 0.5) * 0.06);
        heightField[idx] = h;
        // Polished stone body stays glossy; vein fissures are slightly rougher
        roughField[idx] = clamp01((isBlack ? 0.14 : 0.16) + veinTotal * 0.32 + (1 - depthCloud) * 0.06);

        let r: number;
        let g: number;
        let b: number;
        if (isBlack) {
          const base = lerpNum(18, 42, depthCloud * 0.75 + fineCloud * 0.25);
          r = lerpNum(base, 224, primaryVein * 0.92);
          g = lerpNum(base + 2, 178, primaryVein * 0.92);
          b = lerpNum(base + 7, 78, primaryVein * 0.85);
          r = lerpNum(r, 176, secondaryVein * 0.55);
          g = lerpNum(g, 146, secondaryVein * 0.55);
          b = lerpNum(b, 84, secondaryVein * 0.48);
        } else {
          const base = lerpNum(214, 246, depthCloud * 0.7 + fineCloud * 0.3);
          r = lerpNum(base, 112, veinTotal * 0.78);
          g = lerpNum(base + 1, 120, veinTotal * 0.78);
          b = lerpNum(base + 4, 134, veinTotal * 0.76);
        }
        cData[p4] = Math.round(clamp01(r / 255) * 255);
        cData[p4 + 1] = Math.round(clamp01(g / 255) * 255);
        cData[p4 + 2] = Math.round(clamp01(b / 255) * 255);
      }
    }

    finalizeHeightFieldMaps(
      size,
      heightField,
      roughField,
      cData,
      bCanvas,
      bCtx,
      cCanvas,
      ctx,
      rCanvas,
      rCtx,
      2,
      0.34
    );
    normalStrength = 1.25;
  } else if (styleId === 'carbonFibre') {
    // Diagonal 2x2 twill carbon weave
    ctx.fillStyle = '#151922';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#505050';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#4a4a4a';
    rCtx.fillRect(0, 0, 512, 512);

    const cells = 16; // 16x16 woven cells per tile
    const step = size / cells;
    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        // 2x2 twill pattern: diagonal phase (r + c) % 4 < 2 => horizontal warp, else vertical weft
        const isWarp = (r + c) % 4 < 2;
        const x = c * step + 1.5 * s;
        const y = r * step + 1.5 * s;
        const w = step - 3 * s;
        const h = step - 3 * s;

        const g = isWarp
          ? ctx.createLinearGradient(x, y, x, y + h)
          : ctx.createLinearGradient(x, y, x + w, y);
        g.addColorStop(0, '#1e2430');
        g.addColorStop(0.5, isWarp ? '#3c4659' : '#303949');
        g.addColorStop(1, '#161b24');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 4 * s);
        ctx.fill();

        // Micro filament highlight lines inside each tow bundle
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        if (isWarp) {
          ctx.fillRect(x + 2 * s, y + h * 0.35, w - 4 * s, 2.5 * s);
        } else {
          ctx.fillRect(x + w * 0.35, y + 2 * s, 2.5 * s, h - 4 * s);
        }

        bCtx.fillStyle = isWarp ? '#e2e2e2' : '#bcbcbc';
        bCtx.beginPath();
        bCtx.roundRect(x, y, w, h, 4 * s);
        bCtx.fill();

        rCtx.fillStyle = isWarp ? '#343434' : '#585858';
        rCtx.fillRect((x / size) * 512, (y / size) * 512, (w / size) * 512, (h / size) * 512);
      }
    }
    normalStrength = 2.8;
  } else if (styleId === 'concrete') {
    const px = size * size;
    const heightField = new Float32Array(px);
    const roughField = new Float32Array(px);
    const cData = new Uint8ClampedArray(px * 4);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      const row = y * size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = row + x;
        const p4 = idx * 4;

        // Large soft blotches + subtle damp downward streaks
        const blotch = fbm(u, v, 3, 3, 5, 2, 0.5, 17);
        const stain = fbm(u, v, 5, 2, 4, 2, 0.5, 59);
        const stainMask = smoothstep01(0.56, 0.78, stain);
        const fineGrain = fbm(u, v, 16, 16, 4, 2, 0.5, 103);

        // Tiny air-pocket pores (Worley cavities)
        const poreCell = tileableWorley2D(u, v, 32, 32, 149);
        const pore = (1 - smoothstep01(0.06, 0.19, poreCell.f1)) * (poreCell.cellId > 0.62 ? 1 : 0);

        // Hairline cracks from domain-warped fBm ridge
        const cw = domainWarp(u, v, 3, 3, 0.14, 4, 223);
        const crackField = Math.abs(fbm(cw[0], cw[1], 4, 4, 5, 2, 0.5, 271) - 0.5);
        const crack = 1 - smoothstep01(0.0, 0.011, crackField);

        // Subtle panel joint wrapping cleanly across tile borders
        const seamDist = Math.min(Math.abs(v - 0.5), v, 1 - v);
        const seam = (1 - smoothstep01(0.0, 0.0045, seamDist)) * 0.45;

        const h = clamp01(
          0.6 +
            (blotch - 0.5) * 0.22 +
            (fineGrain - 0.5) * 0.18 -
            pore * 0.42 -
            crack * 0.34 -
            seam * 0.36
        );
        heightField[idx] = h;
        roughField[idx] = clamp01(0.76 + (0.6 - h) * 0.26 + pore * 0.16 + crack * 0.12 - stainMask * 0.08);

        let r = lerpNum(150, 198, blotch * 0.65 + fineGrain * 0.35);
        let g = lerpNum(154, 202, blotch * 0.65 + fineGrain * 0.35);
        let b = lerpNum(160, 208, blotch * 0.65 + fineGrain * 0.35);

        // Subtle brownish-grey moisture stains
        r = lerpNum(r, r * 0.84, stainMask * 0.45);
        g = lerpNum(g, g * 0.82, stainMask * 0.45);
        b = lerpNum(b, b * 0.78, stainMask * 0.45);

        const darken = clamp01(pore * 0.38 + crack * 0.46 + seam * 0.42);
        cData[p4] = Math.round(clamp01((r * (1 - darken)) / 255) * 255);
        cData[p4 + 1] = Math.round(clamp01((g * (1 - darken)) / 255) * 255);
        cData[p4 + 2] = Math.round(clamp01((b * (1 - darken)) / 255) * 255);
      }
    }

    finalizeHeightFieldMaps(
      size,
      heightField,
      roughField,
      cData,
      bCanvas,
      bCtx,
      cCanvas,
      ctx,
      rCanvas,
      rCtx,
      2,
      0.52
    );
    normalStrength = 2.05;
  } else if (styleId === 'frostedGlass') {
    // Blue-tinted frosted micro-etch grain for cheap translucent glass (Fresnel rim + gradient in shader)
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#eef8ff');
    g.addColorStop(0.5, '#d6eefc');
    g.addColorStop(1, '#bfe3f9');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#848484';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#484848';
    rCtx.fillRect(0, 0, 512, 512);

    // Fine frosted silica micro-grain
    for (let i = 0; i < 2000; i++) {
      const px = hash2D(i, 5) * size;
      const py = hash2D(i, 17) * size;
      const sz = (1.5 + hash2D(i, 29) * 3.5) * s;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(59,130,200,0.08)';
      ctx.fillRect(px, py, sz, sz);
      bCtx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#646464';
      bCtx.fillRect(px, py, sz, sz);
    }
    normalStrength = 0.85;
  } else if (styleId === 'amethystGeode') {
    // High-detail procedural faceted purple crystal cluster geode PBR set
    const hf = new Float32Array(size * size);
    const rf = new Float32Array(size * size);
    const cd = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++) {
      const ny = y / size;
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const c1 = tileableWorley2D(nx, ny, 7, 7, 401);
        const c2 = tileableWorley2D(nx + 0.17, ny + 0.43, 14, 14, 419);
        const ridge = clamp01((c1.f2 - c1.f1) * 1.45);
        const shard = clamp01(1 - c2.f1 * 1.15);
        const h = clamp01(ridge * 0.68 + shard * 0.32);
        const facet = c1.cellId * 0.65 + c2.cellId * 0.35;
        const deepCrevice = smoothstep01(0.08, 0.48, ridge);
        const idx = y * size + x;
        const p4 = idx * 4;
        hf[idx] = h;
        rf[idx] = clamp01(0.12 + (1 - h) * 0.32 + (facet > 0.72 ? -0.05 : 0.04));
        const rC = lerpNum(34, lerpNum(118, 212, facet), deepCrevice * (0.55 + 0.45 * h));
        const gC = lerpNum(12, lerpNum(46, 128, facet), deepCrevice * (0.45 + 0.55 * h));
        const bC = lerpNum(62, lerpNum(188, 250, facet), deepCrevice * (0.62 + 0.38 * h));
        cd[p4] = Math.round(rC);
        cd[p4 + 1] = Math.round(gC);
        cd[p4 + 2] = Math.round(bC);
        cd[p4 + 3] = 255;
      }
    }
    finalizeHeightFieldMaps(size, hf, rf, cd, bCanvas, bCtx, cCanvas, ctx, rCanvas, rCtx, 3, 0.6);
    normalStrength = 2.8;
  } else if (styleId === 'pureGlass') {
    // Pure Glass uses physical transmission with no surface texture
    ctx.fillStyle = '#e8f5ff';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#101010';
    rCtx.fillRect(0, 0, size, size);
    normalStrength = 0.0;
  } else if (styleId === 'pixelCobble' || styleId === 'pixelWood') {
    // Original 16x16 nearest-neighbour voxel-style art (no third-party or game brand assets)
    const pSize = 16;
    cCanvas.width = pSize;
    cCanvas.height = pSize;
    bCanvas.width = pSize;
    bCanvas.height = pSize;
    rCanvas.width = pSize;
    rCanvas.height = pSize;
    const pC = cCanvas.getContext('2d')!;
    const pB = bCanvas.getContext('2d')!;
    const pR = rCanvas.getContext('2d')!;
    pC.imageSmoothingEnabled = false;
    pB.imageSmoothingEnabled = false;
    pR.imageSmoothingEnabled = false;

    if (styleId === 'pixelCobble') {
      const mortar = [72, 72, 76];
      const stones = [
        [128, 128, 132], [112, 112, 116], [148, 148, 152], [96, 98, 102], [164, 162, 160],
      ];
      const grid = [
        '0000100000100000',
        '0222103330104440',
        '0242103230104240',
        '0222103330104440',
        '1111111111111111',
        '0010000010000010',
        '3010444010222010',
        '3010424010242010',
        '3010444010222010',
        '1111111111111111',
        '0000010000010000',
        '0444010222010330',
        '0424010232010340',
        '0444010222010330',
        '1111111111111111',
        '0220103301044010',
      ];
      for (let y = 0; y < pSize; y++) {
        for (let x = 0; x < pSize; x++) {
          const ch = grid[y][x];
          const isMortar = ch === '1' || ch === '0';
          const jitter = Math.round((hash2Int(x, y, 711) - 0.5) * 14);
          const base = isMortar ? mortar : stones[(ch.charCodeAt(0) + x + y) % stones.length];
          pC.fillStyle = `rgb(${Math.max(20, Math.min(240, base[0] + jitter))},${Math.max(20, Math.min(240, base[1] + jitter))},${Math.max(20, Math.min(240, base[2] + jitter))})`;
          pC.fillRect(x, y, 1, 1);
          const hv = isMortar ? 48 : Math.min(240, 155 + (ch === '4' ? 45 : ch === '2' ? 20 : 0) + jitter);
          pB.fillStyle = `rgb(${hv},${hv},${hv})`;
          pB.fillRect(x, y, 1, 1);
          const rv = isMortar ? 242 : 205 + jitter;
          pR.fillStyle = `rgb(${rv},${rv},${rv})`;
          pR.fillRect(x, y, 1, 1);
        }
      }
      normalStrength = 1.65;
    } else {
      // pixelWood: crisp 4-row staggered voxel timber planks
      const rows = [
        [168, 122, 74],
        [152, 108, 62],
        [176, 130, 80],
        [144, 100, 56],
      ];
      for (let y = 0; y < pSize; y++) {
        const plankIdx = Math.floor(y / 4);
        const inSeamY = y % 4 === 0;
        const seamX = plankIdx % 2 === 0 ? 7 : 15;
        const base = rows[plankIdx];
        for (let x = 0; x < pSize; x++) {
          const inSeam = inSeamY || x === seamX;
          const grain = Math.round((hash2Int(Math.floor(x / 2), y, 811) - 0.5) * 18);
          const hi = y % 4 === 1 && !inSeam ? 14 : 0;
          const sh = y % 4 === 3 && !inSeam ? -10 : 0;
          const c = inSeam
            ? [86, 56, 30]
            : [base[0] + grain + hi + sh, base[1] + Math.round(grain * 0.78) + hi + sh, base[2] + Math.round(grain * 0.55) + hi + sh];
          pC.fillStyle = `rgb(${Math.max(20, Math.min(240, c[0]))},${Math.max(20, Math.min(240, c[1]))},${Math.max(20, Math.min(240, c[2]))})`;
          pC.fillRect(x, y, 1, 1);
          const hv = inSeam ? 52 : Math.max(80, Math.min(230, 172 + grain));
          pB.fillStyle = `rgb(${hv},${hv},${hv})`;
          pB.fillRect(x, y, 1, 1);
          const rv = inSeam ? 240 : 200 + grain;
          pR.fillStyle = `rgb(${rv},${rv},${rv})`;
          pR.fillRect(x, y, 1, 1);
        }
      }
      normalStrength = 1.45;
    }
  } else if (
    styleId === 'redGranite' ||
    styleId === 'blackMarble' ||
    styleId === 'terrazzo' ||
    styleId === 'sandstone' ||
    styleId === 'basalt' ||
    styleId === 'rustedMetal' ||
    styleId === 'patinaCopper' ||
    styleId === 'darkWood' ||
    styleId === 'brick' ||
    Boolean(PILLAR_PHOTO_PBR_SETS[styleId])
  ) {
    // Lightweight solid-toned fallback canvas used only while the CC0 photo PBR set loads (or if CDN fails)
    const def = PILLAR_STYLE_MAP[styleId];
    ctx.fillStyle = def?.swatchPrimary ?? '#888888';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = def?.swatchSecondary ?? '#666666';
    ctx.globalAlpha = 0.25;
    for (let i = 0; i < 64; i++) {
      const rx = hash2D(i * 1.7, 3.1) * size;
      const ry = hash2D(i * 2.3, 9.7) * size;
      const rs = (18 + hash2D(i, 5.3) * 44) * s;
      ctx.fillRect(rx, ry, rs, rs * 0.65);
    }
    ctx.globalAlpha = 1;
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle =
      styleId === 'blackMarble' || styleId === 'chromeMirror' || styleId === 'goldPolished' || styleId === 'obsidian'
        ? '#282828'
        : styleId === 'silverBrushed' || styleId === 'goldHammered' || styleId === 'romanMarble'
          ? '#4a4a4a'
          : styleId === 'terrazzo' || styleId === 'darkWood' || styleId === 'oakWood' || styleId === 'walnutWood' || styleId === 'parquetWood'
            ? '#7a7a7a'
            : '#b8b8b8';
    rCtx.fillRect(0, 0, size, size);
    normalStrength = 0.6;
  } else {
    // neonGrid: dark obsidian tech body with crisp glowing grid lines (tinted by pillar accent colour)
    ctx.fillStyle = '#0c1220';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#909090';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#686868';
    rCtx.fillRect(0, 0, size, size);

    eCanvas = document.createElement('canvas');
    eCanvas.width = 512;
    eCanvas.height = 512;
    const eCtx = eCanvas.getContext('2d')!;
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, 512, 512);

    const gridN = 4;
    const step = size / gridN;
    for (let r = 0; r < gridN; r++) {
      for (let c = 0; c < gridN; c++) {
        const px = c * step;
        const py = r * step;
        ctx.fillStyle = '#11192b';
        ctx.fillRect(px + 6 * s, py + 6 * s, step - 12 * s, step - 12 * s);
        bCtx.fillStyle = '#cfcfcf';
        bCtx.fillRect(px + 6 * s, py + 6 * s, step - 12 * s, step - 12 * s);
      }
    }

    // Crisp major + subtle minor emissive grid lines
    eCtx.strokeStyle = '#ffffff';
    eCtx.lineWidth = 6;
    ctx.strokeStyle = '#9fb4d0';
    ctx.lineWidth = 6 * s;
    for (let i = 0; i <= gridN; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();

      const ep = (i / gridN) * 512;
      eCtx.beginPath();
      eCtx.moveTo(ep, 0);
      eCtx.lineTo(ep, 512);
      eCtx.moveTo(0, ep);
      eCtx.lineTo(512, ep);
      eCtx.stroke();
    }

    // Faint sub-grid lines
    eCtx.strokeStyle = '#585858';
    eCtx.lineWidth = 2;
    for (let i = 0; i < gridN * 2; i++) {
      if (i % 2 === 0) continue;
      const ep = (i / (gridN * 2)) * 512;
      eCtx.beginPath();
      eCtx.moveTo(ep, 0);
      eCtx.lineTo(ep, 512);
      eCtx.moveTo(0, ep);
      eCtx.lineTo(512, ep);
      eCtx.stroke();
    }
    normalStrength = 2.0;
  }

  const isNearestPixel = styleId === 'pixelCobble' || styleId === 'pixelWood';
  const map = new THREE.CanvasTexture(cCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = !isNearestPixel;
  map.minFilter = isNearestPixel ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter;
  map.magFilter = isNearestPixel ? THREE.NearestFilter : THREE.LinearFilter;
  map.anisotropy = isNearestPixel ? 1 : aniso;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.generateMipmaps = !isNearestPixel;
  bumpMap.minFilter = isNearestPixel ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter;
  bumpMap.magFilter = isNearestPixel ? THREE.NearestFilter : THREE.LinearFilter;
  bumpMap.anisotropy = isNearestPixel ? 1 : aniso;

  const normalMap = createNormalMapFromHeightCanvas(bCanvas, normalStrength, 1, isNearestPixel ? 1 : aniso);
  normalMap.colorSpace = THREE.NoColorSpace;
  if (isNearestPixel) {
    normalMap.generateMipmaps = false;
    normalMap.minFilter = THREE.NearestFilter;
    normalMap.magFilter = THREE.NearestFilter;
  }

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.generateMipmaps = !isNearestPixel;
  roughnessMap.minFilter = isNearestPixel ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = isNearestPixel ? THREE.NearestFilter : THREE.LinearFilter;
  roughnessMap.anisotropy = isNearestPixel ? 1 : aniso;

  let emissiveMap: THREE.CanvasTexture | undefined;
  if (eCanvas) {
    emissiveMap = new THREE.CanvasTexture(eCanvas);
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.RepeatWrapping;
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.generateMipmaps = true;
    emissiveMap.minFilter = THREE.LinearMipmapLinearFilter;
    emissiveMap.magFilter = THREE.LinearFilter;
    emissiveMap.anisotropy = aniso;
  }

  const surfaceSet: ThemeSurfaceSet = { map, bumpMap, normalMap, roughnessMap, emissiveMap };
  surfaceSetCache.set(cacheKey, surfaceSet);
  return surfaceSet;
}

function createSharedMicroDetailTexture(anisotropy: number): THREE.CanvasTexture {
  const aniso = Math.min(4, Math.max(1, anisotropy));
  const cached = microDetailCache.get(aniso);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  // R: tileable multi-scale micro grain (albedo & subtle bump)
  // G: tileable soft blotchy roughness variation
  // B: tileable Worley mineral cluster variation
  for (let y = 0; y < size; y++) {
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = x / size;
      const grain = fbm(nx, ny, 16, 16, 4, 2, 0.5, 907);
      const blotch = fbm(nx + 0.27, ny + 0.53, 4, 4, 5, 2, 0.5, 929);
      const cell = tileableWorley2D(nx, ny, 12, 12, 953);
      const cluster = clamp01(1 - cell.f1 * 0.85) * 0.6 + cell.cellId * 0.4;

      d[idx] = Math.round(grain * 255);
      d[idx + 1] = Math.round(blotch * 255);
      d[idx + 2] = Math.round(cluster * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = aniso;
  microDetailCache.set(aniso, tex);
  return tex;
}

export interface PillarBaseTexturePool {
  surfaceSet: ThemeSurfaceSet;
  topCapTex: THREE.CanvasTexture;
  microDetailTex: THREE.CanvasTexture;
  textureSize: 512 | 1024;
  anisotropy: number;
  dispose: () => void;
}

export function createPillarStyleBasePool(
  styleId: PillarStyleId,
  maxAnisotropy = 4,
  quality: PreviewQuality = 'high',
  options: PillarPoolOptions = {}
): PillarBaseTexturePool {
  const textureSize: 512 | 1024 = quality === 'low' ? 512 : 1024;
  const anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
  const surfaceSet = createPillarStyleSurfaceSet(styleId, anisotropy, textureSize, options);
  const microDetailTex = createSharedMicroDetailTexture(anisotropy);

  let topCapTex: THREE.CanvasTexture;
  const photoUrls = getPhotoPbrEntry(styleId, options.marbleVariant);
  const reqRelief: PillarReliefTextureId = options.reliefTexture ?? DEFAULT_PILLAR_RELIEF_TEXTURE;
  const reliefOff = reqRelief === 'off';
  const reliefUrls =
    reqRelief !== 'auto' && reqRelief !== 'off' ? getReliefTexturePhotoSet(reqRelief) : null;
  const reliefOverrideActive = Boolean(reliefUrls);
  const effectiveDispUrls = reliefUrls ?? photoUrls;

  let photoEntry: PhotoCacheEntry | null = null;
  let reliefEntry: ReliefCacheEntry | null = null;
  let redrawTopCap: (() => void) | null = null;
  let unsubUsdBill: (() => void) | null = null;

  if (styleId === 'moneyStack') {
    const billRes = createMoneyStackBanknoteTexture(textureSize, anisotropy);
    topCapTex = billRes.tex;
    unsubUsdBill = billRes.unsubscribe;
  } else if (styleId === 'boldTiles') {
    topCapTex = createBoldTilesTopCapTexture(anisotropy, textureSize);
  } else {
    const cloneCanvas = document.createElement('canvas');
    const src = surfaceSet.map.image as HTMLCanvasElement | HTMLImageElement;
    cloneCanvas.width = (src && (src as HTMLImageElement).naturalWidth) || src.width || textureSize;
    cloneCanvas.height = (src && (src as HTMLImageElement).naturalHeight) || src.height || textureSize;
    cloneCanvas.getContext('2d')!.drawImage(src, 0, 0, cloneCanvas.width, cloneCanvas.height);
    topCapTex = new THREE.CanvasTexture(cloneCanvas);
    topCapTex.wrapS = THREE.RepeatWrapping;
    topCapTex.wrapT = THREE.RepeatWrapping;
    topCapTex.colorSpace = THREE.SRGBColorSpace;
    topCapTex.generateMipmaps = true;
    topCapTex.minFilter = THREE.LinearMipmapLinearFilter;
    topCapTex.magFilter = THREE.LinearFilter;
    topCapTex.anisotropy = anisotropy;

    if (photoUrls) {
      redrawTopCap = () => {
        if (!photoEntry?.diffImg) return;
        const w = photoEntry.diffImg.naturalWidth || photoEntry.diffImg.width || cloneCanvas.width;
        const h = photoEntry.diffImg.naturalHeight || photoEntry.diffImg.height || cloneCanvas.height;
        if (cloneCanvas.width !== w || cloneCanvas.height !== h) {
          cloneCanvas.width = w;
          cloneCanvas.height = h;
        }
        cloneCanvas.getContext('2d')!.drawImage(photoEntry.diffImg, 0, 0, w, h);
        topCapTex.needsUpdate = true;
      };
    }
  }

  const includeAo = true;
  const includeDisp = quality !== 'low' && !reliefOff;
  const texAniso = Math.min(16, Math.max(1, maxAnisotropy));
  const photoRes: '1k' | '2k' = quality === 'final' ? '2k' : '1k';
  if (photoUrls) {
    photoEntry = ensurePhotoPbrLoaded(
      photoUrls,
      surfaceSet,
      texAniso,
      includeAo,
      includeDisp && !reliefOverrideActive,
      photoRes
    );
    if (redrawTopCap) {
      if (photoEntry.diffImg) redrawTopCap();
      photoEntry.listeners.add(redrawTopCap);
    }
  }
  if (reliefOverrideActive && reliefUrls && !reliefOff) {
    reliefEntry = ensureReliefMapsLoaded(reliefUrls, texAniso);
  }

  const pool: PillarBaseTexturePool = {
    surfaceSet,
    topCapTex,
    microDetailTex,
    textureSize,
    anisotropy,
    dispose: () => {
      if (photoEntry && redrawTopCap) {
        photoEntry.listeners.delete(redrawTopCap);
      }
      unsubUsdBill?.();
      // Cached surfaceSet, photo textures, and microDetailTex are shared across pools; only dispose per-pool topCapTex.
      topCapTex.dispose();
    },
  };
  const ownReliefSpec =
    !photoUrls && styleId === 'amethystGeode'
      ? { pomDepth: 0.07, dispScale: 0.14, normalScale: 2.8 }
      : !photoUrls && styleId === 'pixelCobble'
        ? { pomDepth: 0.06, dispScale: 0.11, normalScale: 1.8 }
        : !photoUrls && styleId === 'pixelWood'
          ? { pomDepth: 0.048, dispScale: 0.085, normalScale: 1.55 }
          : null;
  const ownDispTex = ownReliefSpec && surfaceSet.bumpMap ? surfaceSet.bumpMap : null;

  poolPhotoMap.set(pool, {
    entry: photoEntry,
    reliefEntry,
    reliefOverrideActive,
    reliefOff,
    includeAo,
    includeDisp,
    pomDepth: effectiveDispUrls?.pomDepth ?? ownReliefSpec?.pomDepth ?? 0.04,
    dispScale: effectiveDispUrls?.dispScale ?? ownReliefSpec?.dispScale ?? 0.1,
    normalScale: effectiveDispUrls?.normalScale ?? ownReliefSpec?.normalScale ?? 1.6,
    isMetal: Boolean(photoUrls?.isMetal),
    ignoreMetalnessMap: Boolean(photoUrls?.ignoreMetalnessMap),
    roughnessRange: photoUrls?.roughnessRange ?? null,
    ownDispTex,
  });
  return pool;
}

/**
 * Builds a subdivided BoxGeometry (bottom at y = 0) with ~1 vertex per 4 texels of a 1024 height map
 * along each face, capped at 160 horizontal x 320 vertical segments per face. Vertical faces store
 * world-space uv.y (0..height) to match dynamic monolith shafts seamlessly on swap.
 */
export function createDisplacedPillarBoxGeometry(
  width: number,
  height: number,
  depth: number,
  tileWorldSpan: number
): THREE.BufferGeometry {
  const safeSpan = Math.max(0.25, tileWorldSpan);
  const segX = Math.max(8, Math.min(160, Math.round((width / safeSpan) * 256)));
  const segZ = Math.max(8, Math.min(160, Math.round((depth / safeSpan) * 256)));
  const segY = Math.max(8, Math.min(320, Math.round((height / safeSpan) * 256)));

  const geo = new THREE.BoxGeometry(width, height, depth, segX, segY, segZ);
  geo.translate(0, height * 0.5, 0);

  // Match vertical world-space UVs (uv.y = 0..height) so swapped faces keep identical texture scale & phase
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < norm.count; i++) {
    if (Math.abs(norm.getY(i)) < 0.5) {
      uv.setY(i, uv.getY(i) * height);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

interface PillarFaceUniforms {
  uFaceRepeat: { value: THREE.Vector2 };
  uCurHeight: { value: number };
  uSideShadeMul: { value: number };
  uPhotoTint: { value: THREE.Color };
  uDispMap: { value: THREE.Texture | null };
  uHasDispMap: { value: number };
  uPomScale: { value: number };
  uPomEnabled: { value: number };
  uGeomDisp: { value: number };
  uDispScale: { value: number };
  uDispBias: { value: number };
  uCreviceAo: { value: number };
  uBoxDims: { value: THREE.Vector3 };
  uEdgeWearStrength: { value: number };
  uBaseGrimeStrength: { value: number };
  uBaseGrimeHeightFrac: { value: number };
  uTopCapStrength: { value: number };
  uEdgeSeed: { value: number };
}

/**
 * Configures world-scale UV scaling (on shared GPU textures with zero texture cloning),
 * per-pillar deterministic UV offset/rotation/mirror/scale jitter, desaturate+multiply tinting
 * for accented photo PBR styles, brushedSteel top collar, moneyStack belly strap, frostedGlass Fresnel,
 * optional two-tone gradient, cheap per-pillar edge wear / base grime / top cap shader terms,
 * and (High tier photo PBR only) derivative-based Parallax Occlusion Mapping with soft sun self-shadowing.
 */
function configureWorldScalePillarMaterial(params: {
  mat: THREE.MeshPhysicalMaterial;
  styleId: PillarStyleId;
  isRoof: boolean;
  isTwoTone: boolean;
  bottomColor: THREE.Color;
  topColor: THREE.Color;
  accentColor: THREE.Color;
  sideScale: number;
  brushedTopBand: boolean;
  microDetailTex: THREE.CanvasTexture;
  microStrength: number; // 0..1 (0 in low preset)
  microSeed: PillarMicroVariation;
  worldSpaceUv?: boolean;
  isPhotoPbr?: boolean;
  desaturatePhoto?: boolean;
  userRoughnessOffset?: number;
  enablePom?: boolean;
  useReliefNormalUv?: boolean;
  dispTex?: THREE.Texture | null;
  pomDepth?: number;
  dispScale?: number;
  creviceAoStrength?: number;
  edgeWearStrength?: number;
  baseGrimeStrength?: number;
  baseGrimeHeightFrac?: number;
  topCapStrength?: number;
  edgeSeed?: number;
  roughnessRange?: [number, number] | null;
  hasOwnHeightMap?: boolean;
}): PillarFaceUniforms {
  const {
    mat,
    styleId,
    isRoof,
    isTwoTone,
    bottomColor,
    topColor,
    accentColor,
    sideScale,
    brushedTopBand,
    microDetailTex,
    microStrength,
    microSeed,
    worldSpaceUv = false,
    isPhotoPbr = false,
    desaturatePhoto = false,
    userRoughnessOffset = 0,
    enablePom = false,
    useReliefNormalUv = false,
    dispTex = null,
    pomDepth = 0.05,
    dispScale = 0.1,
    creviceAoStrength = 0,
    edgeWearStrength = 0,
    baseGrimeStrength = 0,
    baseGrimeHeightFrac = 0.18,
    topCapStrength = 0,
    edgeSeed = 0,
    roughnessRange = null,
    hasOwnHeightMap = false,
  } = params;

  const uFaceRepeat = { value: new THREE.Vector2(1, 1) };
  const uCurHeight = { value: 10.0 };
  const uSideShadeMul = { value: 1.0 };
  const uUseWorldUv = { value: worldSpaceUv && !isRoof ? 1.0 : 0.0 };
  const uPhotoTint = { value: topColor.clone().multiplyScalar(sideScale) };
  const uDispMap = { value: dispTex ?? microDetailTex };
  const uHasDispMap = { value: dispTex ? 1.0 : 0.0 };
  const uPomScale = { value: enablePom && (isPhotoPbr || hasOwnHeightMap) ? pomDepth : 0.0 };
  const uPomEnabled = { value: enablePom && (isPhotoPbr || hasOwnHeightMap) ? 1.0 : 0.0 };
  const uGeomDisp = { value: 0.0 };
  const uDispScale = { value: dispScale };
  // Strictly inward displacement [-dispScale, 0] so 3D surface bumps never poke through front photos or labels
  const uDispBias = { value: -dispScale };
  const uCreviceAo = { value: creviceAoStrength };
  const uRoughRange = {
    value: roughnessRange ? new THREE.Vector2(roughnessRange[0], roughnessRange[1]) : new THREE.Vector2(0, 1),
  };
  const uHasRoughRange = { value: roughnessRange ? 1.0 : 0.0 };
  const uBoxDims = { value: new THREE.Vector3(1, 1, 1) };
  const uEdgeWearStrength = { value: edgeWearStrength };
  const uBaseGrimeStrength = { value: isRoof ? 0 : baseGrimeStrength };
  const uBaseGrimeHeightFrac = { value: baseGrimeHeightFrac };
  const uTopCapStrength = { value: isRoof ? topCapStrength : 0 };
  const uEdgeSeed = { value: edgeSeed };

  const hasTopBand = styleId === 'brushedSteel' && brushedTopBand && !isRoof;
  const hasMoneyStrap = styleId === 'moneyStack' && !isRoof;
  const isFrosted = styleId === 'frostedGlass';
  const isGlossyPlain = styleId === 'glossyPlain' && !isRoof;
  const cosA = Math.cos(microSeed.uvAngle);
  const sinA = Math.sin(microSeed.uvAngle);
  const photoBrightness = 1.0 + microSeed.brightnessJitter;
  const photoHueRad = microSeed.hueJitter * Math.PI * 2.0;

  mat.userData.pillarUniforms = {
    uFaceRepeat,
    uCurHeight,
    uSideShadeMul,
    uUseWorldUv,
    uPhotoTint,
    uDispMap,
    uHasDispMap,
    uPomScale,
    uPomEnabled,
    uGeomDisp,
    uDispScale,
    uDispBias,
    uCreviceAo,
    uBoxDims,
    uEdgeWearStrength,
    uBaseGrimeStrength,
    uBaseGrimeHeightFrac,
    uTopCapStrength,
    uEdgeSeed,
  };
  mat.customProgramCacheKey = () =>
    `pillar_v12_${styleId}_${isRoof ? 'roof' : 'side'}_${isTwoTone ? '2t' : '1c'}_${
      hasTopBand ? 'tb' : 'nb'
    }_${worldSpaceUv && !isRoof ? 'wuv' : 'nuv'}_${isPhotoPbr ? 'pbr' : 'gen'}_${
      desaturatePhoto ? 'ds' : 'og'
    }_${enablePom ? 'pom' : 'nopom'}_${useReliefNormalUv ? 'rnuv' : 'nrnuv'}_${
      roughnessRange ? 'rr' : 'nrr'
    }_${hasOwnHeightMap ? 'ohm' : 'nohm'}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFaceRepeat = uFaceRepeat;
    shader.uniforms.uCurHeight = uCurHeight;
    shader.uniforms.uSideShadeMul = uSideShadeMul;
    shader.uniforms.uUseWorldUv = uUseWorldUv;
    shader.uniforms.uGradBottom = { value: bottomColor.clone().multiplyScalar(sideScale) };
    shader.uniforms.uGradTop = { value: topColor.clone().multiplyScalar(sideScale) };
    shader.uniforms.uAccentCol = { value: accentColor.clone() };
    shader.uniforms.uSideMul = { value: sideScale };
    shader.uniforms.uMicroTex = { value: microDetailTex };
    shader.uniforms.uMicroStrength = { value: microStrength };
    shader.uniforms.uMicroOffset = { value: new THREE.Vector2(microSeed.uvOffset[0], microSeed.uvOffset[1]) };
    shader.uniforms.uMicroRot = { value: new THREE.Vector2(cosA, sinA) };
    shader.uniforms.uPhotoMirror = { value: new THREE.Vector2(microSeed.mirrorX, microSeed.mirrorY) };
    shader.uniforms.uRepeatJitter = { value: microSeed.repeatScaleJitter };
    shader.uniforms.uPhotoTint = uPhotoTint;
    shader.uniforms.uPhotoBrightness = { value: photoBrightness };
    shader.uniforms.uPhotoHueRad = { value: photoHueRad };
    shader.uniforms.uRoughMul = { value: microSeed.roughnessMultiplier };
    shader.uniforms.uRoughOffset = { value: userRoughnessOffset };
    shader.uniforms.uApplyAO = { value: isRoof ? 0.0 : 1.0 };
    shader.uniforms.uDispMap = uDispMap;
    shader.uniforms.uHasDispMap = uHasDispMap;
    shader.uniforms.uPomScale = uPomScale;
    shader.uniforms.uPomEnabled = uPomEnabled;
    shader.uniforms.uGeomDisp = uGeomDisp;
    shader.uniforms.uDispScale = uDispScale;
    shader.uniforms.uDispBias = uDispBias;
    shader.uniforms.uCreviceAo = uCreviceAo;
    shader.uniforms.uBoxDims = uBoxDims;
    shader.uniforms.uEdgeWearStrength = uEdgeWearStrength;
    shader.uniforms.uBaseGrimeStrength = uBaseGrimeStrength;
    shader.uniforms.uBaseGrimeHeightFrac = uBaseGrimeHeightFrac;
    shader.uniforms.uTopCapStrength = uTopCapStrength;
    shader.uniforms.uEdgeSeed = uEdgeSeed;
    shader.uniforms.uRoughRange = uRoughRange;
    shader.uniforms.uHasRoughRange = uHasRoughRange;

    shader.vertexShader =
      'uniform vec2 uFaceRepeat;\nuniform float uCurHeight;\nuniform float uUseWorldUv;\nuniform vec2 uMicroOffset;\nuniform vec2 uMicroRot;\nuniform vec2 uPhotoMirror;\nuniform float uRepeatJitter;\nuniform sampler2D uDispMap;\nuniform float uHasDispMap;\nuniform float uGeomDisp;\nuniform float uDispScale;\nuniform float uDispBias;\nuniform vec3 uBoxDims;\nvarying float vLocalY;\nvarying vec2 vBaseUv;\nvarying vec2 vMicroUv;\nvarying vec3 vGlassNormal;\nvarying vec3 vGlassViewPos;\nvarying vec3 vEdgePos;\nvarying vec3 vEdgeNorm;\n' +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vLocalY = uUseWorldUv > 0.5 ? (position.y / max(0.001, uCurHeight) - 0.5) : position.y;
      vBaseUv = uUseWorldUv > 0.5 ? vec2(uv.x, clamp(position.y / max(0.001, uCurHeight), 0.0, 1.0)) : uv;
      vMicroUv = uv * uFaceRepeat * 3.1;
      vGlassNormal = normalize(normalMatrix * normal);
      vGlassViewPos = (modelViewMatrix * vec4(transformed, 1.0)).xyz;
      vEdgePos = position;
      vEdgeNorm = abs(normal);`
    );

    const needPhotoPbrUv = isPhotoPbr || enablePom || useReliefNormalUv;
    const pUvDecl = needPhotoPbrUv
      ? `vec2 _pUv = uv * uFaceRepeat * uRepeatJitter * uPhotoMirror;
      _pUv = vec2(_pUv.x * uMicroRot.x - _pUv.y * uMicroRot.y, _pUv.x * uMicroRot.y + _pUv.y * uMicroRot.x) + uMicroOffset;\n`
      : '';

    const uvTransformBlock = isPhotoPbr
      ? `${pUvDecl}#ifdef USE_MAP
        vMapUv = _pUv;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv = _pUv;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv = _pUv;
      #endif
      #ifdef USE_METALNESSMAP
        vMetalnessMapUv = _pUv;
      #endif
      #ifdef USE_AOMAP
        vAoMapUv = _pUv;
      #endif
      #ifdef USE_EMISSIVEMAP
        vEmissiveMapUv = _pUv;
      #endif
      #ifdef USE_BUMPMAP
        vBumpMapUv = _pUv;
      #endif`
      : `${pUvDecl}#ifdef USE_MAP
        vMapUv *= uFaceRepeat;
      #endif
      #ifdef USE_NORMALMAP
        ${useReliefNormalUv ? 'vNormalMapUv = _pUv;' : 'vNormalMapUv *= uFaceRepeat;'}
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv *= uFaceRepeat;
      #endif
      #ifdef USE_METALNESSMAP
        vMetalnessMapUv *= uFaceRepeat;
      #endif
      #ifdef USE_AOMAP
        vAoMapUv *= uFaceRepeat;
      #endif
      #ifdef USE_EMISSIVEMAP
        vEmissiveMapUv *= uFaceRepeat;
      #endif
      #ifdef USE_BUMPMAP
        vBumpMapUv *= uFaceRepeat;
      #endif`;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>\n${uvTransformBlock}`
    );

    if (enablePom) {
      // Edge-faded inward geometric displacement along face normal for the 3 nearest pillars (High tier only)
      shader.vertexShader = shader.vertexShader.replace(
        '#include <displacementmap_vertex>',
        `if (uGeomDisp > 0.5 && uHasDispMap > 0.5) {
          vec3 _dN = normalize(normal);
          vec3 _aN = abs(_dN);
          vec2 _fLocal = _aN.y > 0.5
            ? vec2(position.x / max(0.001, uBoxDims.x) + 0.5, position.z / max(0.001, uBoxDims.z) + 0.5)
            : (_aN.x > 0.5
              ? vec2(position.z / max(0.001, uBoxDims.z) + 0.5, position.y / max(0.001, uBoxDims.y))
              : vec2(position.x / max(0.001, uBoxDims.x) + 0.5, position.y / max(0.001, uBoxDims.y)));
          vec2 _dEdge = min(_fLocal, 1.0 - _fLocal);
          float _edgeFade = smoothstep(0.0, 0.04, min(_dEdge.x, _dEdge.y));
          float _dispH = texture2D(uDispMap, _pUv).r;
          transformed += _dN * (_dispH * uDispScale + uDispBias) * _edgeFade;
        }`
      );
    }

    shader.fragmentShader =
      'uniform float uCurHeight;\nuniform float uSideShadeMul;\nuniform vec3 uGradBottom;\nuniform vec3 uGradTop;\nuniform vec3 uAccentCol;\nuniform float uSideMul;\nuniform sampler2D uMicroTex;\nuniform float uMicroStrength;\nuniform vec2 uMicroOffset;\nuniform vec2 uMicroRot;\nuniform vec3 uPhotoTint;\nuniform float uPhotoBrightness;\nuniform float uPhotoHueRad;\nuniform float uRoughMul;\nuniform float uRoughOffset;\nuniform vec2 uRoughRange;\nuniform float uHasRoughRange;\nuniform float uApplyAO;\nuniform sampler2D uDispMap;\nuniform float uHasDispMap;\nuniform float uPomScale;\nuniform float uPomEnabled;\nuniform float uCreviceAo;\nuniform vec3 uBoxDims;\nuniform float uEdgeWearStrength;\nuniform float uBaseGrimeStrength;\nuniform float uBaseGrimeHeightFrac;\nuniform float uTopCapStrength;\nuniform float uEdgeSeed;\nvarying float vLocalY;\nvarying vec2 vBaseUv;\nvarying vec2 vMicroUv;\nvarying vec3 vGlassNormal;\nvarying vec3 vGlassViewPos;\nvarying vec3 vEdgePos;\nvarying vec3 vEdgeNorm;\n' +
      'vec3 pillarHueShift(vec3 col, float angle) {\n  const vec3 k = vec3(0.577350269, 0.577350269, 0.577350269);\n  float cosAngle = cos(angle);\n  return max(vec3(0.0), col * cosAngle + cross(k, col) * sin(angle) + k * dot(k, col) * (1.0 - cosAngle));\n}\n' +
      'float pillarEdgeHash(vec2 p) {\n  p = fract(p * vec2(127.1, 311.7));\n  p += dot(p, p + 19.19);\n  return fract(p.x * p.y);\n}\n' +
      'float pillarEdgeNoise(vec2 p) {\n  vec2 i = floor(p);\n  vec2 f = fract(p);\n  vec2 u = f * f * (3.0 - 2.0 * f);\n  return mix(mix(pillarEdgeHash(i), pillarEdgeHash(i + vec2(1.0, 0.0)), u.x), mix(pillarEdgeHash(i + vec2(0.0, 1.0)), pillarEdgeHash(i + vec2(1.0, 1.0)), u.x), u.y);\n}\n' +
      'vec2 evalEdgeWearMask(vec3 ePos, vec3 eNorm, vec3 bDims, float curH, float strength, float seed) {\n  float dx = max(0.0, bDims.x * 0.5 - abs(ePos.x));\n  float dz = max(0.0, bDims.z * 0.5 - abs(ePos.z));\n  float dyTop = max(0.0, max(0.1, curH) - ePos.y);\n  float edgeDist = eNorm.y > 0.75 ? min(dx, dz) : (eNorm.z > 0.75 ? min(dx, dyTop) : (eNorm.x > 0.75 ? min(dz, dyTop) : 0.0));\n  float bandW = mix(0.10, 0.34, clamp(strength, 0.0, 1.0)) * clamp(bDims.x * 0.11, 0.45, 1.75);\n  vec2 wc = vec2(ePos.x + ePos.z * 0.73 + ePos.y * 0.17, ePos.y * 0.91 - ePos.z * 0.31) * 2.35 + seed * vec2(17.3, 29.7);\n  float n1 = pillarEdgeNoise(wc);\n  float n2 = pillarEdgeNoise(wc * 3.19 + vec2(11.7, 5.3));\n  float chip = n1 * 0.62 + n2 * 0.38;\n  float distNorm = edgeDist / max(0.018, bandW) + (chip - 0.48) * 0.92;\n  float mask = (1.0 - smoothstep(0.04, 0.90, distNorm)) * smoothstep(0.16, 0.78, chip + 0.24);\n  return vec2(mask, smoothstep(0.36, 0.74, chip));\n}\n' +
      'float evalBaseGrimeMask(vec3 ePos, float curH, float heightFrac, float seed) {\n  float fadeH = max(0.35, curH * clamp(heightFrac, 0.05, 0.5));\n  float hT = clamp(ePos.y / fadeH, 0.0, 1.0);\n  float vertGrad = pow(1.0 - hT, 1.65);\n  vec2 gc = vec2((ePos.x + ePos.z * 0.83) * 1.45, ePos.y * 0.55) + seed * vec2(41.1, 13.7);\n  float streak = pillarEdgeNoise(vec2(gc.x * 2.4, gc.y * 0.45));\n  float blotch = pillarEdgeNoise(gc * 1.75 + vec2(7.3, 19.1));\n  return clamp(vertGrad * (0.58 + 0.42 * (streak * 0.55 + blotch * 0.45)), 0.0, 1.0);\n}\n' +
      shader.fragmentShader;

    const edgeColorSnippet = `
      if (uEdgeWearStrength > 0.001) {
        vec2 _ew = evalEdgeWearMask(vEdgePos, vEdgeNorm, uBoxDims, uCurHeight, uEdgeWearStrength, uEdgeSeed);
        float _ewMask = _ew.x;
        float _ewScrape = _ew.y;
        float _ewMul = mix(0.74, 1.20, _ewScrape);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * _ewMul + vec3(0.045 * _ewScrape), _ewMask * 0.64 * uEdgeWearStrength);
      }
      if (uBaseGrimeStrength > 0.001) {
        float _bgMask = evalBaseGrimeMask(vEdgePos, uCurHeight, uBaseGrimeHeightFrac, uEdgeSeed);
        vec3 _bgDirt = diffuseColor.rgb * vec3(0.38, 0.35, 0.30) + vec3(0.025, 0.022, 0.018);
        diffuseColor.rgb = mix(diffuseColor.rgb, _bgDirt, _bgMask * 0.72 * uBaseGrimeStrength);
      }
      if (uTopCapStrength > 0.001) {
        float _tcEdge = min(
          max(0.0, uBoxDims.x * 0.5 - abs(vEdgePos.x)) / max(0.2, uBoxDims.x * 0.5),
          max(0.0, uBoxDims.z * 0.5 - abs(vEdgePos.z)) / max(0.2, uBoxDims.z * 0.5)
        );
        float _tcGroove = 1.0 - smoothstep(0.0, 0.11, _tcEdge);
        vec3 _tcTint = diffuseColor.rgb * vec3(0.84, 0.86, 0.90);
        diffuseColor.rgb = mix(diffuseColor.rgb, _tcTint, 0.55 * uTopCapStrength);
        diffuseColor.rgb *= (1.0 - _tcGroove * 0.24 * uTopCapStrength);
      }
    `;

    const edgeRoughSnippet = `
      if (uEdgeWearStrength > 0.001) {
        vec2 _ewR = evalEdgeWearMask(vEdgePos, vEdgeNorm, uBoxDims, uCurHeight, uEdgeWearStrength, uEdgeSeed);
        roughnessFactor = clamp(roughnessFactor + _ewR.x * (0.26 + 0.16 * _ewR.y) * uEdgeWearStrength, 0.04, 0.98);
      }
      if (uBaseGrimeStrength > 0.001) {
        float _bgR = evalBaseGrimeMask(vEdgePos, uCurHeight, uBaseGrimeHeightFrac, uEdgeSeed);
        roughnessFactor = clamp(roughnessFactor + _bgR * 0.24 * uBaseGrimeStrength, 0.04, 0.98);
      }
      if (uTopCapStrength > 0.001) {
        float _tcEdgeR = min(
          max(0.0, uBoxDims.x * 0.5 - abs(vEdgePos.x)) / max(0.2, uBoxDims.x * 0.5),
          max(0.0, uBoxDims.z * 0.5 - abs(vEdgePos.z)) / max(0.2, uBoxDims.z * 0.5)
        );
        float _tcGrooveR = 1.0 - smoothstep(0.0, 0.11, _tcEdgeR);
        roughnessFactor = clamp(roughnessFactor + (-0.14 + _tcGrooveR * 0.22) * uTopCapStrength, 0.04, 0.98);
      }
    `;

    if (isPhotoPbr) {
      let photoPostMap = `
      // Deterministic per-pillar slight hue shift and ±8% brightness variation
      ${
        desaturatePhoto
          ? `float _pLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      float _pLumSrgb = pow(max(_pLum, 0.0), 1.0 / 2.2);
      float _pNorm = clamp(mix(0.42, 1.08, (_pLumSrgb - 0.10) / 0.62), 0.30, 1.08);
      vec3 _pBaseTint = ${
        isTwoTone
          ? 'mix(uGradBottom, uGradTop, smoothstep(0.05, 0.95, clamp(vLocalY + 0.5, 0.0, 1.0))) * uSideShadeMul'
          : 'uPhotoTint'
      };
      diffuseColor.rgb = pillarHueShift(vec3(_pNorm) * _pBaseTint * uPhotoBrightness, uPhotoHueRad);`
          : `diffuseColor.rgb = pillarHueShift(diffuseColor.rgb * uPhotoBrightness, uPhotoHueRad);`
      }
      if (uApplyAO > 0.5) {
        float bottomAo = mix(0.80, 1.0, smoothstep(0.0, 0.08, vLocalY + 0.5));
        float edgeDistX = min(vBaseUv.x, 1.0 - vBaseUv.x);
        float cornerAo = mix(0.92, 1.0, smoothstep(0.0, 0.06, edgeDistX));
        diffuseColor.rgb *= bottomAo * cornerAo;
      }
      ${edgeColorSnippet}
      `;
      if (styleId === 'romanMarble' && !isRoof) {
        photoPostMap += `
      // Architectural vertical fluted Roman column relief (concave grooves + bright fillets)
      float _fluteCoord = (vEdgeNorm.x > 0.75 ? vEdgePos.z : vEdgePos.x);
      float _fluteSpan = max(0.3, vEdgeNorm.x > 0.75 ? uBoxDims.z : uBoxDims.x);
      float _fluteU = (_fluteCoord / _fluteSpan + 0.5) * 7.0;
      float _fluteFrac = fract(_fluteU);
      float _fluteGroove = sin(_fluteFrac * 3.14159265);
      float _fluteSlope = cos(_fluteFrac * 3.14159265);
      float _fluteMask = smoothstep(0.06, 0.14, _fluteFrac) * (1.0 - smoothstep(0.86, 0.94, _fluteFrac));
      float _fluteShade = mix(1.06, 0.74 + 0.24 * _fluteGroove + 0.14 * _fluteSlope, _fluteMask);
      diffuseColor.rgb *= _fluteShade;
      `;
      }
      if (hasTopBand) {
        photoPostMap += `
      float distFromTopW = (0.5 - vLocalY) * max(0.5, uCurHeight);
      float bandH = min(0.62, max(0.22, uCurHeight * 0.14));
      float seamLine = smoothstep(bandH - 0.04, bandH, distFromTopW) * (1.0 - smoothstep(bandH, bandH + 0.05, distFromTopW));
      float inBand = 1.0 - smoothstep(bandH - 0.025, bandH + 0.025, distFromTopW);
      vec3 bandCol = uAccentCol * uSideMul * uSideShadeMul${
        desaturatePhoto ? ' * mix(0.88, 1.04, clamp((_pNorm - 0.45) / 0.5, 0.0, 1.0))' : ''
      };
      diffuseColor.rgb = mix(diffuseColor.rgb, bandCol, inBand * 0.78);
      diffuseColor.rgb *= (1.0 - seamLine * 0.36);
      `;
      }

      if (enablePom) {
        // Compute derivative-based tangent-space view ray, ray-march height map (8..24 steps),
        // and shift UVs for colour, normal, roughness, metalness, and AO plus 6-step soft sun self-shadow.
        const pomPrelude = `
        #ifdef USE_MAP
          vec2 _pomBaseUv = vMapUv;
        #elif defined(USE_NORMALMAP)
          vec2 _pomBaseUv = vNormalMapUv;
        #else
          vec2 _pomBaseUv = vBaseUv;
        #endif
        vec3 _pomPos = -vViewPosition;
        vec3 _pomDp1 = dFdx(_pomPos);
        vec3 _pomDp2 = dFdy(_pomPos);
        vec2 _pomDuv1 = dFdx(_pomBaseUv);
        vec2 _pomDuv2 = dFdy(_pomBaseUv);
        vec3 _pomN = normalize(gl_FrontFacing ? vGlassNormal : -vGlassNormal);
        vec3 _pomDp2perp = cross(_pomDp2, _pomN);
        vec3 _pomDp1perp = cross(_pomN, _pomDp1);
        vec3 _pomT = _pomDp2perp * _pomDuv1.x + _pomDp1perp * _pomDuv2.x;
        vec3 _pomB = _pomDp2perp * _pomDuv1.y + _pomDp1perp * _pomDuv2.y;
        float _pomDet = _pomDuv1.x * _pomDuv2.y - _pomDuv2.x * _pomDuv1.y;
        float _pomDetSign = _pomDet < 0.0 ? -1.0 : 1.0;
        float _pomInvMax = inversesqrt(max(max(dot(_pomT, _pomT), dot(_pomB, _pomB)), 1e-8)) * _pomDetSign;
        vec3 _pomTVec = _pomT * _pomInvMax;
        vec3 _pomBVec = _pomB * _pomInvMax;
        vec3 _pomVView = normalize(vViewPosition);
        vec3 _pomVTS = normalize(vec3(
          dot(_pomVView, _pomTVec),
          dot(_pomVView, _pomBVec),
          max(0.001, dot(_pomVView, _pomN))
        ));
        float _pomDistFade = 1.0 - smoothstep(32.0, 45.0, length(vViewPosition));
        float _pomEdgeFade = smoothstep(0.08, 0.28, _pomVTS.z);
        float _pomFade = _pomDistFade * _pomEdgeFade * uHasDispMap * uPomEnabled;
        vec2 _pomUv = _pomBaseUv;
        float _pomHitDepth = 0.0;
        float _pomEffDepth = uPomScale * _pomFade;
        if (_pomFade > 0.005 && _pomEffDepth > 0.0005) {
          float _pomLayersF = mix(24.0, 8.0, clamp(_pomVTS.z, 0.0, 1.0));
          float _pomLayerDepth = 1.0 / _pomLayersF;
          vec2 _pomDeltaUv = -(_pomVTS.xy / max(_pomVTS.z, 0.25)) * _pomEffDepth * _pomLayerDepth;
          vec2 _pomCurUv = _pomBaseUv;
          float _pomCurLayer = 0.0;
          float _pomCurVal = 1.0 - textureGrad(uDispMap, _pomCurUv, _pomDuv1, _pomDuv2).r;
          for (int _pi = 0; _pi < 24; _pi++) {
            if (float(_pi) >= _pomLayersF || _pomCurLayer >= _pomCurVal) break;
            _pomCurUv += _pomDeltaUv;
            _pomCurVal = 1.0 - textureGrad(uDispMap, _pomCurUv, _pomDuv1, _pomDuv2).r;
            _pomCurLayer += _pomLayerDepth;
          }
          vec2 _pomPrevUv = _pomCurUv - _pomDeltaUv;
          float _pomAfter = _pomCurVal - _pomCurLayer;
          float _pomBefore = (1.0 - textureGrad(uDispMap, _pomPrevUv, _pomDuv1, _pomDuv2).r) - (_pomCurLayer - _pomLayerDepth);
          float _pomDenom = _pomAfter - _pomBefore;
          float _pomWeight = abs(_pomDenom) > 1e-5 ? clamp(_pomAfter / _pomDenom, 0.0, 1.0) : 0.0;
          _pomUv = mix(_pomCurUv, _pomPrevUv, _pomWeight);
          _pomHitDepth = mix(_pomCurLayer, _pomCurLayer - _pomLayerDepth, _pomWeight);
        }
        #ifdef USE_MAP
          vec4 sampledDiffuseColor = textureGrad(map, _pomUv, _pomDuv1, _pomDuv2);
          #ifdef DECODE_VIDEO_TEXTURE
            sampledDiffuseColor = sRGBTransferEOTF(sampledDiffuseColor);
          #endif
          diffuseColor *= sampledDiffuseColor;
        #endif
        `;

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `${pomPrelude}\n${photoPostMap}`
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor = roughness;
          #ifdef USE_ROUGHNESSMAP
            vec4 texelRoughness = textureGrad(roughnessMap, _pomUv, _pomDuv1, _pomDuv2);
            roughnessFactor *= texelRoughness.g;
          #endif
          if (uHasRoughRange > 0.5) {
            roughnessFactor = mix(uRoughRange.x, uRoughRange.y, clamp(roughnessFactor, 0.0, 1.0));
          }
          roughnessFactor = clamp(roughnessFactor * uRoughMul + uRoughOffset, 0.04, 1.0);
          ${edgeRoughSnippet}`
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <metalnessmap_fragment>',
          `float metalnessFactor = metalness;
          #ifdef USE_METALNESSMAP
            vec4 texelMetalness = textureGrad(metalnessMap, _pomUv, _pomDuv1, _pomDuv2);
            metalnessFactor *= texelMetalness.b;
          #endif`
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          `#ifdef USE_NORMALMAP_OBJECTSPACE
            normal = textureGrad(normalMap, _pomUv, _pomDuv1, _pomDuv2).xyz * 2.0 - 1.0;
            #ifdef FLIP_SIDED
              normal = -normal;
            #endif
            #ifdef DOUBLE_SIDED
              normal = normal * faceDirection;
            #endif
            normal = normalize(normalMatrix * normal);
          #elif defined(USE_NORMALMAP_TANGENTSPACE)
            vec3 mapN = textureGrad(normalMap, _pomUv, _pomDuv1, _pomDuv2).xyz * 2.0 - 1.0;
            #if defined(USE_PACKED_NORMALMAP)
              mapN = vec3(mapN.xy, sqrt(saturate(1.0 - dot(mapN.xy, mapN.xy))));
            #endif
            mapN.xy *= normalScale;
            normal = normalize(tbn * mapN);
          #elif defined(USE_BUMPMAP)
            normal = perturbNormalArb(-vViewPosition, normal, dHdxy_fwd(), faceDirection);
          #endif`
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `#if ( NUM_DIR_LIGHTS > 0 )
          if (_pomFade > 0.005 && _pomHitDepth > 0.01 && _pomEffDepth > 0.0005) {
            vec3 _pomSunV = normalize(directionalLights[0].direction);
            vec3 _pomLTS = vec3(dot(_pomSunV, _pomTVec), dot(_pomSunV, _pomBVec), dot(_pomSunV, _pomN));
            if (_pomLTS.z > 0.02) {
              float _pomShSteps = 6.0;
              float _pomShStepDepth = _pomHitDepth / _pomShSteps;
              vec2 _pomShDeltaUv = (_pomLTS.xy / max(_pomLTS.z, 0.28)) * _pomEffDepth * _pomShStepDepth;
              float _pomShRayD = _pomHitDepth;
              vec2 _pomShUv = _pomUv;
              float _pomShOcc = 0.0;
              for (int _si = 1; _si <= 6; _si++) {
                _pomShUv += _pomShDeltaUv;
                _pomShRayD -= _pomShStepDepth;
                float _pomSD = 1.0 - textureGrad(uDispMap, _pomShUv, _pomDuv1, _pomDuv2).r;
                float _pomDiff = _pomShRayD - _pomSD;
                if (_pomDiff > 0.0) {
                  _pomShOcc = max(_pomShOcc, _pomDiff * (1.0 - float(_si - 1) / _pomShSteps) * 4.5);
                }
              }
              float _pomSelfShadow = mix(1.0, clamp(1.0 - _pomShOcc * 0.72, 0.28, 1.0), _pomFade);
              reflectedLight.directDiffuse *= _pomSelfShadow;
              reflectedLight.directSpecular *= _pomSelfShadow;
            }
          }
          #endif
          #include <lights_fragment_end>`
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <aomap_fragment>',
          `float _cavAo = 1.0;
          if (uHasDispMap > 0.5 && uCreviceAo > 0.001) {
            float _cavDx = 0.0045;
            float _cavH = textureGrad(uDispMap, _pomUv, _pomDuv1, _pomDuv2).r;
            float _cavN1 = textureGrad(uDispMap, _pomUv + vec2(_cavDx, 0.0), _pomDuv1, _pomDuv2).r;
            float _cavN2 = textureGrad(uDispMap, _pomUv - vec2(_cavDx, 0.0), _pomDuv1, _pomDuv2).r;
            float _cavN3 = textureGrad(uDispMap, _pomUv + vec2(0.0, _cavDx), _pomDuv1, _pomDuv2).r;
            float _cavN4 = textureGrad(uDispMap, _pomUv - vec2(0.0, _cavDx), _pomDuv1, _pomDuv2).r;
            float _cavAvg = (_cavN1 + _cavN2 + _cavN3 + _cavN4) * 0.25;
            float _cavOcc = clamp((_cavAvg - _cavH) * 5.8, 0.0, 1.0);
            float _cavGrad = clamp(((_cavN1 - _cavN2) + (_cavN3 - _cavN4)) * 2.8, -0.22, 0.22);
            _cavAo = clamp(1.0 - _cavOcc * uCreviceAo + _cavGrad * uCreviceAo * 0.42, 0.34, 1.14);
          }
          #ifdef USE_AOMAP
            float ambientOcclusion = clamp((textureGrad(aoMap, _pomUv, _pomDuv1, _pomDuv2).r - 1.0) * aoMapIntensity + 1.0, 0.0, 1.0) * _cavAo;
          #else
            float ambientOcclusion = _cavAo;
          #endif
          reflectedLight.indirectDiffuse *= ambientOcclusion;
          reflectedLight.directDiffuse *= clamp(_cavAo, 0.42, 1.08);
          #if defined(USE_CLEARCOAT)
            clearcoatSpecularIndirect *= clamp(ambientOcclusion, 0.0, 1.0);
          #endif
          #if defined(USE_SHEEN)
            sheenSpecularIndirect *= clamp(ambientOcclusion, 0.0, 1.0);
          #endif
          #if defined(USE_ENVMAP) && defined(STANDARD)
            float dotNV = saturate(dot(geometryNormal, geometryViewDir));
            reflectedLight.indirectSpecular *= computeSpecularOcclusion(dotNV, clamp(ambientOcclusion, 0.0, 1.0), material.roughness);
          #endif`
        );
      } else {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>\n${photoPostMap}`
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          if (uHasRoughRange > 0.5) {
            roughnessFactor = mix(uRoughRange.x, uRoughRange.y, clamp(roughnessFactor, 0.0, 1.0));
          }
          roughnessFactor = clamp(roughnessFactor * uRoughMul + uRoughOffset, 0.04, 1.0);
          ${edgeRoughSnippet}`
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <aomap_fragment>',
          `#include <aomap_fragment>
          if (uHasDispMap > 0.5 && uCreviceAo > 0.001) {
            #ifdef USE_NORMALMAP
              vec2 _cavUv = vNormalMapUv;
            #elif defined(USE_MAP)
              vec2 _cavUv = vMapUv;
            #else
              vec2 _cavUv = vBaseUv;
            #endif
            float _cavDx = 0.0045;
            float _cavH = texture2D(uDispMap, _cavUv).r;
            float _cavN1 = texture2D(uDispMap, _cavUv + vec2(_cavDx, 0.0)).r;
            float _cavN2 = texture2D(uDispMap, _cavUv - vec2(_cavDx, 0.0)).r;
            float _cavN3 = texture2D(uDispMap, _cavUv + vec2(0.0, _cavDx)).r;
            float _cavN4 = texture2D(uDispMap, _cavUv - vec2(0.0, _cavDx)).r;
            float _cavAvg = (_cavN1 + _cavN2 + _cavN3 + _cavN4) * 0.25;
            float _cavOcc = clamp((_cavAvg - _cavH) * 5.8, 0.0, 1.0);
            float _cavGrad = clamp(((_cavN1 - _cavN2) + (_cavN3 - _cavN4)) * 2.8, -0.22, 0.22);
            float _cavAo = clamp(1.0 - _cavOcc * uCreviceAo + _cavGrad * uCreviceAo * 0.42, 0.34, 1.14);
            reflectedLight.indirectDiffuse *= _cavAo;
            reflectedLight.directDiffuse *= clamp(_cavAo, 0.42, 1.08);
          }`
        );
      }
    } else {
      let colorInjection = `
      vec2 mUv = vec2(
        vMicroUv.x * uMicroRot.x - vMicroUv.y * uMicroRot.y,
        vMicroUv.x * uMicroRot.y + vMicroUv.y * uMicroRot.x
      ) + uMicroOffset;
      vec3 mSample = texture2D(uMicroTex, mUv).rgb;
      if (uMicroStrength > 0.001) {
        float lumVar = (mSample.r * 0.65 + mSample.b * 0.35 - 0.5) * 0.05 * uMicroStrength;
        float bumpGrad = (texture2D(uMicroTex, mUv + vec2(0.015, 0.0)).r - mSample.r) * 0.06 * uMicroStrength;
        diffuseColor.rgb *= (1.0 + lumVar + bumpGrad);
      }
      if (uApplyAO > 0.5 && uMicroStrength > 0.001) {
        float bottomAo = mix(0.76, 1.0, smoothstep(0.0, 0.08, vLocalY + 0.5));
        float edgeDistX = min(vBaseUv.x, 1.0 - vBaseUv.x);
        float cornerAo = mix(0.90, 1.0, smoothstep(0.0, 0.065, edgeDistX));
        diffuseColor.rgb *= mix(1.0, bottomAo * cornerAo, min(1.0, 0.55 + uMicroStrength * 0.45));
      }
      `;
      if (isGlossyPlain) {
        colorInjection += `
      float gpT = smoothstep(-0.5, 0.5, vLocalY);
      diffuseColor.rgb *= mix(0.88, 1.08, gpT);
      `;
      }
      if (isTwoTone) {
        colorInjection += `
      float gradT = clamp(vLocalY + 0.5, 0.0, 1.0);
      vec3 twoToneCol = mix(uGradBottom, uGradTop, smoothstep(0.05, 0.95, gradT)) * uSideShadeMul;
      diffuseColor.rgb *= twoToneCol;
      `;
      }
      if (hasMoneyStrap) {
        colorInjection += `
      float midDistW = abs(vLocalY) * max(0.5, uCurHeight);
      float strapHalf = clamp(uCurHeight * 0.085, 0.16, 0.44);
      float strapMask = 1.0 - smoothstep(strapHalf - 0.02, strapHalf + 0.02, midDistW);
      float edgeDist = abs(midDistW - strapHalf * 0.72);
      float stripeMask = (1.0 - smoothstep(0.015, 0.035, edgeDist)) * strapMask;
      vec3 creamStrap = vec3(0.95, 0.91, 0.79) * uSideMul * uSideShadeMul;
      vec3 accentStripe = mix(vec3(0.82, 0.62, 0.14), uAccentCol, 0.45) * uSideMul * uSideShadeMul;
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(creamStrap, accentStripe, stripeMask * 0.82), strapMask * 0.94);
      `;
      }
      if (isFrosted) {
        colorInjection += `
      float edgeX = min(vBaseUv.x, 1.0 - vBaseUv.x);
      float edgeY = min(vBaseUv.y, 1.0 - vBaseUv.y);
      float borderFrost = 1.0 - smoothstep(0.0, 0.14, min(edgeX, edgeY));
      float vertGrad = smoothstep(-0.5, 0.5, vLocalY);
      vec3 gradFrost = mix(uGradBottom, uGradTop, vertGrad);
      diffuseColor.rgb = mix(diffuseColor.rgb * gradFrost, vec3(0.86, 0.95, 1.0), borderFrost * 0.34);
      `;
      }

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>\n${colorInjection}\n${edgeColorSnippet}`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        if (uMicroStrength > 0.001) {
          roughnessFactor = clamp(roughnessFactor + (mSample.g - 0.5) * 0.11 * uMicroStrength, 0.04, 0.98);
        }
        ${edgeRoughSnippet}`
      );
      if (hasOwnHeightMap) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <aomap_fragment>',
          `#include <aomap_fragment>
          if (uHasDispMap > 0.5 && uCreviceAo > 0.001) {
            #ifdef USE_NORMALMAP
              vec2 _cavUv = vNormalMapUv;
            #elif defined(USE_MAP)
              vec2 _cavUv = vMapUv;
            #else
              vec2 _cavUv = vBaseUv;
            #endif
            float _cavDx = 0.006;
            float _cavH = texture2D(uDispMap, _cavUv).r;
            float _cavN1 = texture2D(uDispMap, _cavUv + vec2(_cavDx, 0.0)).r;
            float _cavN2 = texture2D(uDispMap, _cavUv - vec2(_cavDx, 0.0)).r;
            float _cavN3 = texture2D(uDispMap, _cavUv + vec2(0.0, _cavDx)).r;
            float _cavN4 = texture2D(uDispMap, _cavUv - vec2(0.0, _cavDx)).r;
            float _cavAvg = (_cavN1 + _cavN2 + _cavN3 + _cavN4) * 0.25;
            float _cavOcc = clamp((_cavAvg - _cavH) * 5.2, 0.0, 1.0);
            float _cavGrad = clamp(((_cavN1 - _cavN2) + (_cavN3 - _cavN4)) * 2.4, -0.22, 0.22);
            float _cavAo = clamp(1.0 - _cavOcc * uCreviceAo + _cavGrad * uCreviceAo * 0.42, 0.36, 1.12);
            reflectedLight.indirectDiffuse *= _cavAo;
            reflectedLight.directDiffuse *= clamp(_cavAo, 0.45, 1.08);
          }`
        );
      }
    }

    if (isFrosted) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 gViewDir = normalize(-vGlassViewPos);
        float gFresnel = pow(1.0 - clamp(abs(dot(gViewDir, normalize(vGlassNormal))), 0.0, 1.0), 2.1);
        float edgeGlow = 1.0 - smoothstep(0.0, 0.10, min(min(vBaseUv.x, 1.0 - vBaseUv.x), min(vBaseUv.y, 1.0 - vBaseUv.y)));
        vec3 rimCol = vec3(0.66, 0.88, 1.0);
        totalEmissiveRadiance += rimCol * (gFresnel * 0.42 + edgeGlow * 0.16 + 0.08);`
      );
    }
  };

  return {
    uFaceRepeat,
    uCurHeight,
    uSideShadeMul,
    uPhotoTint,
    uDispMap,
    uHasDispMap,
    uPomScale,
    uPomEnabled,
    uGeomDisp,
    uDispScale,
    uDispBias,
    uCreviceAo,
    uBoxDims,
    uEdgeWearStrength,
    uBaseGrimeStrength,
    uBaseGrimeHeightFrac,
    uTopCapStrength,
    uEdgeSeed,
  };
}

/**
 * Creates a shadow depth or distance material whose vertex shader applies the exact same
 * edge-faded, face-normal, UV-matched geometric displacement as the rendered pillar body.
 */
function configureDisplacedShadowMaterial<T extends THREE.MeshDepthMaterial | THREE.MeshDistanceMaterial>(params: {
  mat: T;
  microSeed: PillarMicroVariation;
  dispTex: THREE.Texture | null;
  dispScale: number;
  microDetailTex: THREE.CanvasTexture;
  kind: 'depth' | 'distance';
}): {
  uDispMap: { value: THREE.Texture | null };
  uHasDispMap: { value: number };
  uGeomDisp: { value: number };
  uDispScale: { value: number };
  uDispBias: { value: number };
  uBoxDims: { value: THREE.Vector3 };
  uDispRepeatFront: { value: THREE.Vector2 };
  uDispRepeatSide: { value: THREE.Vector2 };
  uDispRepeatRoof: { value: THREE.Vector2 };
} {
  const { mat, microSeed, dispTex, dispScale, microDetailTex, kind } = params;
  const uDispMap = { value: dispTex ?? microDetailTex };
  const uHasDispMap = { value: dispTex ? 1.0 : 0.0 };
  const uGeomDisp = { value: 1.0 };
  const uDispScale = { value: dispScale };
  const uDispBias = { value: -dispScale };
  const uBoxDims = { value: new THREE.Vector3(1, 1, 1) };
  const uDispRepeatFront = { value: new THREE.Vector2(1, 1) };
  const uDispRepeatSide = { value: new THREE.Vector2(1, 1) };
  const uDispRepeatRoof = { value: new THREE.Vector2(1, 1) };
  const cosA = Math.cos(microSeed.uvAngle);
  const sinA = Math.sin(microSeed.uvAngle);

  mat.customProgramCacheKey = () => `pillar_disp_shadow_v2_${kind}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDispMap = uDispMap;
    shader.uniforms.uHasDispMap = uHasDispMap;
    shader.uniforms.uGeomDisp = uGeomDisp;
    shader.uniforms.uDispScale = uDispScale;
    shader.uniforms.uDispBias = uDispBias;
    shader.uniforms.uBoxDims = uBoxDims;
    shader.uniforms.uDispRepeatFront = uDispRepeatFront;
    shader.uniforms.uDispRepeatSide = uDispRepeatSide;
    shader.uniforms.uDispRepeatRoof = uDispRepeatRoof;
    shader.uniforms.uMicroOffset = { value: new THREE.Vector2(microSeed.uvOffset[0], microSeed.uvOffset[1]) };
    shader.uniforms.uMicroRot = { value: new THREE.Vector2(cosA, sinA) };
    shader.uniforms.uPhotoMirror = { value: new THREE.Vector2(microSeed.mirrorX, microSeed.mirrorY) };
    shader.uniforms.uRepeatJitter = { value: microSeed.repeatScaleJitter };

    shader.vertexShader =
      'uniform sampler2D uDispMap;\nuniform float uHasDispMap;\nuniform float uGeomDisp;\nuniform float uDispScale;\nuniform float uDispBias;\nuniform vec3 uBoxDims;\nuniform vec2 uDispRepeatFront;\nuniform vec2 uDispRepeatSide;\nuniform vec2 uDispRepeatRoof;\nuniform vec2 uMicroOffset;\nuniform vec2 uMicroRot;\nuniform vec2 uPhotoMirror;\nuniform float uRepeatJitter;\n' +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <displacementmap_vertex>',
      `if (uGeomDisp > 0.5 && uHasDispMap > 0.5) {
        vec3 _dN = normalize(normal);
        vec3 _aN = abs(_dN);
        vec2 _rep = _aN.y > 0.5 ? uDispRepeatRoof : (_aN.x > 0.5 ? uDispRepeatSide : uDispRepeatFront);
        vec2 _dUv = uv * _rep * uRepeatJitter * uPhotoMirror;
        _dUv = vec2(_dUv.x * uMicroRot.x - _dUv.y * uMicroRot.y, _dUv.x * uMicroRot.y + _dUv.y * uMicroRot.x) + uMicroOffset;
        vec2 _fLocal = _aN.y > 0.5
          ? vec2(position.x / max(0.001, uBoxDims.x) + 0.5, position.z / max(0.001, uBoxDims.z) + 0.5)
          : (_aN.x > 0.5
            ? vec2(position.z / max(0.001, uBoxDims.z) + 0.5, position.y / max(0.001, uBoxDims.y))
            : vec2(position.x / max(0.001, uBoxDims.x) + 0.5, position.y / max(0.001, uBoxDims.y)));
        vec2 _dEdge = min(_fLocal, 1.0 - _fLocal);
        float _edgeFade = smoothstep(0.0, 0.04, min(_dEdge.x, _dEdge.y));
        float _dispH = texture2D(uDispMap, _dUv).r;
        transformed += _dN * (_dispH * uDispScale + uDispBias) * _edgeFade;
      }`
    );
  };

  return {
    uDispMap,
    uHasDispMap,
    uGeomDisp,
    uDispScale,
    uDispBias,
    uBoxDims,
    uDispRepeatFront,
    uDispRepeatSide,
    uDispRepeatRoof,
  };
}

export interface PillarMaterialInstanceSet {
  frontMat: THREE.MeshPhysicalMaterial;
  sideMat: THREE.MeshPhysicalMaterial;
  roofMat: THREE.MeshPhysicalMaterial;
  bevelMat: THREE.MeshPhysicalMaterial;
  materialsArray: THREE.Material[];
  clonedFrontMaps: THREE.Texture[];
  clonedSideMaps: THREE.Texture[];
  clonedRoofMaps: THREE.Texture[];
  /** Non-tiled repeat multiplier in world space for the selected pillar style */
  tileWorldSpan: number;
  needsOpaqueBackingForPanel: boolean;
  supportsGeometricDisplacement: boolean;
  customDepthMaterial: THREE.MeshDepthMaterial | null;
  customDistanceMaterial: THREE.MeshDistanceMaterial | null;
  setGeometricDisplacement: (enabled: boolean, width?: number, height?: number, depth?: number) => void;
  updateRepeat: (width: number, depth: number, height: number, chamfer: number) => void;
  setSideDarknessMultiplier: (mul: number) => void;
  setBloomExtractMode: (extracting: boolean) => void;
  dispose: () => void;
}

export function createStyledPillarMaterials(params: {
  styleId: PillarStyleId;
  pool: PillarBaseTexturePool;
  primaryHex: string;
  bottomHex: string;
  colorMode: PillarColorMode;
  sideScale?: number;
  boostHighlight?: boolean;
  isThumbnail?: boolean;
  quality?: PreviewQuality;
  roughnessOffset?: number;
  metalnessOffset?: number;
  textureScale?: number;
  solidFinish?: PillarSolidFinish;
  metalVariant?: PillarMetalVariant;
  marbleVariant?: PillarMarbleVariant;
  graniteVariant?: PillarGraniteVariant;
  microDetail?: number; // 0..100, default 60 (disabled on 'low' preset)
  pillarIndex?: number; // deterministic per-pillar jitter seed
  brushedTopBand?: boolean;
  worldSpaceUv?: boolean;
  reliefTexture?: PillarReliefTextureId;
  reliefDepth?: number;
  edgeWearEnabled?: boolean;
  edgeWearStrength?: number;
  baseGrimeEnabled?: boolean;
  baseGrimeStrength?: number;
  baseGrimeHeight?: number;
  topCapDetailEnabled?: boolean;
  topCapDetailStrength?: number;
}): PillarMaterialInstanceSet {
  const {
    styleId,
    pool,
    primaryHex,
    bottomHex,
    colorMode,
    sideScale = 0.56,
    boostHighlight = false,
    isThumbnail = false,
    quality = 'high',
    roughnessOffset = 0,
    metalnessOffset = 0,
    textureScale = 1.0,
    solidFinish = DEFAULT_PILLAR_SOLID_FINISH,
    metalVariant = DEFAULT_PILLAR_METAL_VARIANT,
    marbleVariant = DEFAULT_PILLAR_MARBLE_VARIANT,
    graniteVariant = DEFAULT_PILLAR_GRANITE_VARIANT,
    microDetail = DEFAULT_PILLAR_MICRO_DETAIL,
    pillarIndex = 0,
    brushedTopBand = DEFAULT_PILLAR_BRUSHED_TOP_BAND,
    worldSpaceUv = false,
    reliefTexture = DEFAULT_PILLAR_RELIEF_TEXTURE,
    reliefDepth = DEFAULT_PILLAR_RELIEF_DEPTH,
    edgeWearEnabled = false,
    edgeWearStrength = 45,
    baseGrimeEnabled = false,
    baseGrimeStrength = 45,
    baseGrimeHeight = 18,
    topCapDetailEnabled = false,
    topCapDetailStrength = 55,
  } = params;

  const microSeed = computePillarMicroSeed(pillarIndex);
  const microStrength =
    quality === 'low' ? 0 : Math.max(0, Math.min(1, microDetail / 100));
  const effEdgeWear = edgeWearEnabled ? clamp01(edgeWearStrength / 100) : 0;
  const effBaseGrime = baseGrimeEnabled ? clamp01(baseGrimeStrength / 100) : 0;
  const effBaseGrimeHeightFrac = Math.max(0.05, Math.min(0.5, baseGrimeHeight / 100));
  const effTopCap = topCapDetailEnabled ? clamp01(topCapDetailStrength / 100) : 0;
  const effEdgeSeed =
    (pillarIndex + 1) * 1.731 + microSeed.uvOffset[0] * 17.3 + microSeed.uvOffset[1] * 29.7;

  const spec = resolvePillarMaterialSpec({
    styleId,
    primaryHex,
    bottomHex,
    colorMode,
    quality,
    maxAnisotropy: pool.anisotropy,
    roughnessOffset,
    metalnessOffset,
    textureScale,
    solidFinish,
    metalVariant,
    marbleVariant,
    graniteVariant,
    brushedTopBand,
    boostHighlight,
    isThumbnail,
  });

  const isPhotoPbr = spec.isPhotoPbr;
  const isPureGlass = styleId === 'pureGlass';
  const defSupportsAccent = PILLAR_STYLE_MAP[styleId]?.supportsAccent ?? false;
  const hasFixedPhotoTint = Boolean(getPhotoPbrEntry(styleId, marbleVariant)?.fixedTintHex);
  const desaturatePhoto = isPhotoPbr && (defSupportsAccent || hasFixedPhotoTint);
  const isTwoTone = colorMode === 'twoToneGradient' && defSupportsAccent;
  const accentColor = new THREE.Color(primaryHex);
  const effectiveTopColor = new THREE.Color(spec.baseHex);
  const effectiveBottomColor = new THREE.Color(spec.bottomHex);

  // Non-photo styles apply legacy subtle luminance jitter directly on material color
  if (!isPhotoPbr && microStrength > 0) {
    effectiveTopColor.offsetHSL(0, 0, microSeed.brightnessJitter * 0.25 * microStrength);
    effectiveBottomColor.offsetHSL(0, 0, microSeed.brightnessJitter * 0.25 * microStrength);
  }

  // Use shared GPU textures directly across ALL pillars (zero per-pillar texture cloning!)
  const sharedMap = pool.surfaceSet.map;
  const photoMeta = poolPhotoMap.get(pool);
  const reliefDepthScale = Math.max(0, Math.min(2, reliefDepth / 100));
  const reliefOff = reliefTexture === 'off' || Boolean(photoMeta?.reliefOff) || reliefDepthScale <= 0.001;
  const reliefOverrideActive = !reliefOff && Boolean(photoMeta?.reliefOverrideActive && photoMeta?.reliefEntry);
  const activeReliefNormTex = reliefOverrideActive ? photoMeta?.reliefEntry?.normalTex ?? null : null;
  const sharedNorm = activeReliefNormTex ?? pool.surfaceSet.normalMap;
  const effectiveNormalScale = reliefOverrideActive
    ? (photoMeta?.normalScale ?? 1.6) * Math.max(0.55, reliefDepthScale)
    : spec.normalScale;
  const sharedRough = pool.surfaceSet.roughnessMap;
  const sharedEmissive = pool.surfaceSet.emissiveMap;
  const sharedRoofTex = pool.topCapTex;
  const activeAoTex = reliefOverrideActive
    ? photoMeta?.reliefEntry?.aoTex ?? null
    : photoMeta?.includeAo
      ? photoMeta.entry?.aoTex ?? null
      : null;
  const metalAoTex =
    isPhotoPbr && photoMeta?.isMetal && photoMeta?.entry?.armImg
      ? photoMeta.entry?.aoTex ?? null
      : null;
  const isPreciousMetal =
    styleId === 'goldPolished' ||
    styleId === 'goldHammered' ||
    styleId === 'silverBrushed' ||
    styleId === 'chromeMirror';
  const hasOwnHeightMap = Boolean(!isPhotoPbr && photoMeta?.ownDispTex);
  const effectiveSideScale = isPreciousMetal ? Math.max(sideScale, 0.88) : sideScale;
  const activeRoughnessRange = photoMeta?.roughnessRange ?? null;
  const activeDispTex = reliefOff
    ? null
    : reliefOverrideActive
      ? photoMeta?.reliefEntry?.dispTex ?? null
      : photoMeta?.includeDisp
        ? photoMeta?.entry?.dispTex ?? photoMeta?.ownDispTex ?? null
        : photoMeta?.ownDispTex ?? null;
  const enablePom = !reliefOff && quality === 'high' && (isPhotoPbr || hasOwnHeightMap || reliefOverrideActive);
  const pomDepth = (photoMeta?.pomDepth ?? 0.05) * reliefDepthScale;
  const dispScale = (photoMeta?.dispScale ?? 0.1) * reliefDepthScale;
  const dispBias = -dispScale;
  const creviceAoStrength =
    !reliefOff && (isPhotoPbr || hasOwnHeightMap || reliefOverrideActive) && (photoMeta?.dispScale ?? 0) >= 0.045
      ? Math.max(0, Math.min(0.85, 0.58 * reliefDepthScale))
      : 0;
  const useReliefNormalUv = reliefOverrideActive && !isPhotoPbr;
  const useArmMetalMap = Boolean(metalAoTex) && !photoMeta?.ignoreMetalnessMap;
  const photoAoIntensity = isPreciousMetal ? 0.85 : 1.3;
  const effectiveMetalness = spec.metalness;

  // When shader desaturates + multiplies photo color map, keep mat.color white so it doesn't double-multiply
  const frontMatColor =
    isTwoTone || desaturatePhoto ? new THREE.Color('#ffffff') : effectiveTopColor.clone();
  const sideMatColor =
    isTwoTone
      ? new THREE.Color('#ffffff')
      : desaturatePhoto
        ? new THREE.Color('#ffffff')
        : effectiveTopColor.clone().multiplyScalar(sideScale);

  const pureGlassOpts = isPureGlass
    ? {
        transmission: 0.92,
        thickness: 1.2,
        ior: 1.5,
        attenuationColor: new THREE.Color('#cce8ff').lerp(accentColor, 0.14),
        attenuationDistance: 4.5,
      }
    : null;

  const frontMat = new THREE.MeshPhysicalMaterial({
    color: isPureGlass ? new THREE.Color('#f0f8ff') : frontMatColor,
    ...(isPureGlass
      ? { ...pureGlassOpts }
      : {
          map: sharedMap,
          normalMap: sharedNorm,
          normalScale: new THREE.Vector2(effectiveNormalScale, effectiveNormalScale),
          roughnessMap: sharedRough,
          ...(activeAoTex ? { aoMap: activeAoTex, aoMapIntensity: photoAoIntensity } : {}),
          ...(useArmMetalMap && metalAoTex ? { metalnessMap: metalAoTex } : {}),
        }),
    metalness: isPureGlass ? 0.0 : effectiveMetalness,
    roughness: isPureGlass ? Math.max(0.02, Math.min(0.3, 0.06 + roughnessOffset)) : spec.roughness,
    clearcoat: spec.clearcoat,
    clearcoatRoughness: spec.clearcoatRoughness,
    envMapIntensity: spec.envMapIntensity,
    transparent: spec.transparent,
    opacity: spec.opacity,
    depthWrite: true,
    ...(!isPureGlass && sharedEmissive
      ? {
          emissive: accentColor.clone(),
          emissiveMap: sharedEmissive,
          emissiveIntensity: spec.emissiveIntensity,
        }
      : !isPureGlass && spec.emissiveHex
        ? { emissive: new THREE.Color(spec.emissiveHex), emissiveIntensity: spec.emissiveIntensity }
        : {}),
  });

  const sideEnvIntensity =
    spec.envMapIntensity === 0
      ? 0
      : isPreciousMetal
        ? spec.envMapIntensity * 0.94
        : styleId === 'polishedMetal' || styleId === 'brushedSteel'
          ? spec.envMapIntensity * 0.78
          : spec.envMapIntensity * 0.68;

  const sideMat = new THREE.MeshPhysicalMaterial({
    color: isPureGlass ? new THREE.Color('#dceeff') : sideMatColor,
    ...(isPureGlass
      ? { ...pureGlassOpts }
      : {
          map: sharedMap,
          normalMap: sharedNorm,
          normalScale: new THREE.Vector2(effectiveNormalScale, effectiveNormalScale),
          roughnessMap: sharedRough,
          ...(activeAoTex ? { aoMap: activeAoTex, aoMapIntensity: photoAoIntensity } : {}),
          ...(useArmMetalMap && metalAoTex ? { metalnessMap: metalAoTex } : {}),
        }),
    metalness: isPureGlass ? 0.0 : effectiveMetalness,
    roughness: isPureGlass ? Math.max(0.02, Math.min(0.3, 0.08 + roughnessOffset)) : isPhotoPbr ? 1.0 : Math.min(0.98, spec.roughness + 0.05),
    clearcoat: spec.clearcoat * 0.85,
    clearcoatRoughness: Math.min(0.95, spec.clearcoatRoughness + 0.05),
    envMapIntensity: sideEnvIntensity,
    transparent: spec.transparent,
    opacity: spec.opacity,
    depthWrite: true,
    ...(!isPureGlass && sharedEmissive
      ? {
          emissive: accentColor.clone(),
          emissiveMap: sharedEmissive,
          emissiveIntensity: spec.emissiveIntensity * 0.78,
        }
      : !isPureGlass && spec.emissiveHex
        ? {
            emissive: new THREE.Color(spec.emissiveHex),
            emissiveIntensity: spec.emissiveIntensity * 0.65,
          }
        : {}),
  });

  const roofColor = isPureGlass
    ? new THREE.Color('#e6f4ff')
    : desaturatePhoto || styleId === 'moneyStack'
      ? new THREE.Color('#ffffff')
      : styleId === 'brushedSteel' && brushedTopBand
        ? new THREE.Color('#dbe4ef').lerp(accentColor, 0.35)
        : styleId === 'neonGrid'
          ? new THREE.Color('#131b2e')
          : effectiveTopColor.clone();

  const roofEnvIntensity =
    spec.envMapIntensity === 0 ? 0 : Math.max(0.35, spec.envMapIntensity);

  const roofMat = new THREE.MeshPhysicalMaterial({
    color: roofColor,
    ...(isPureGlass
      ? { ...pureGlassOpts }
      : {
          map: sharedRoofTex,
          ...(isPhotoPbr || reliefOverrideActive
            ? {
                normalMap: sharedNorm,
                normalScale: new THREE.Vector2(effectiveNormalScale, effectiveNormalScale),
              }
            : {}),
          ...(isPhotoPbr || reliefOverrideActive
            ? {
                ...(isPhotoPbr ? { roughnessMap: sharedRough } : {}),
                ...(activeAoTex ? { aoMap: activeAoTex, aoMapIntensity: photoAoIntensity } : {}),
                ...(useArmMetalMap && metalAoTex ? { metalnessMap: metalAoTex } : {}),
              }
            : {}),
        }),
    metalness: isPureGlass ? 0.0 : effectiveMetalness,
    roughness: isPureGlass ? Math.max(0.02, Math.min(0.3, 0.05 + roughnessOffset)) : spec.roughness,
    clearcoat: effTopCap > 0 ? Math.max(spec.clearcoat, 0.32 * effTopCap) : spec.clearcoat,
    clearcoatRoughness: effTopCap > 0 ? Math.min(spec.clearcoatRoughness, 0.22) : spec.clearcoatRoughness,
    envMapIntensity: roofEnvIntensity,
    transparent: spec.transparent,
    opacity: spec.opacity,
    depthWrite: true,
  });

  const bevelColor = isPureGlass
    ? new THREE.Color('#8cb2cf')
    : desaturatePhoto
      ? new THREE.Color('#ffffff')
      : styleId === 'neonGrid'
        ? accentColor.clone().multiplyScalar(0.85)
        : effectiveTopColor.clone().multiplyScalar(0.94);

  const bevelMat = new THREE.MeshPhysicalMaterial({
    color: bevelColor,
    ...(isPureGlass
      ? { ...pureGlassOpts, transmission: 0.78 }
      : {
          map: sharedMap,
          normalMap: sharedNorm,
          normalScale: new THREE.Vector2(effectiveNormalScale * 0.85, effectiveNormalScale * 0.85),
          roughnessMap: sharedRough,
          ...(activeAoTex ? { aoMap: activeAoTex, aoMapIntensity: photoAoIntensity } : {}),
          ...(useArmMetalMap && metalAoTex ? { metalnessMap: metalAoTex } : {}),
        }),
    metalness: isPureGlass ? 0.05 : styleId === 'neonGrid' ? Math.max(0.35, effectiveMetalness) : effectiveMetalness,
    roughness: isPureGlass ? 0.06 : isPhotoPbr ? 1.0 : Math.max(0.06, spec.roughness - 0.03),
    clearcoat: Math.max(0.2, spec.clearcoat),
    clearcoatRoughness: Math.max(0.06, spec.clearcoatRoughness),
    envMapIntensity: spec.envMapIntensity === 0 ? 0 : Math.max(0.35, spec.envMapIntensity),
    transparent: spec.transparent,
    opacity: spec.transparent ? Math.min(0.9, spec.opacity + 0.08) : 1,
    depthWrite: true,
    ...(styleId === 'neonGrid'
      ? { emissive: accentColor.clone(), emissiveIntensity: 0.55 }
      : {}),
  });

  const frontUniforms = configureWorldScalePillarMaterial({
    mat: frontMat,
    styleId,
    isRoof: false,
    isTwoTone,
    bottomColor: effectiveBottomColor,
    topColor: effectiveTopColor,
    accentColor,
    sideScale: 1.0,
    brushedTopBand: spec.brushedTopBand,
    microDetailTex: pool.microDetailTex,
    microStrength,
    microSeed,
    worldSpaceUv,
    isPhotoPbr,
    desaturatePhoto,
    userRoughnessOffset: roughnessOffset,
    enablePom,
    useReliefNormalUv,
    dispTex: activeDispTex,
    pomDepth,
    dispScale,
    creviceAoStrength,
    edgeWearStrength: effEdgeWear,
    baseGrimeStrength: effBaseGrime,
    baseGrimeHeightFrac: effBaseGrimeHeightFrac,
    topCapStrength: 0,
    edgeSeed: effEdgeSeed,
    roughnessRange: activeRoughnessRange,
    hasOwnHeightMap,
  });
  const sideUniforms = configureWorldScalePillarMaterial({
    mat: sideMat,
    styleId,
    isRoof: false,
    isTwoTone,
    bottomColor: effectiveBottomColor,
    topColor: effectiveTopColor,
    accentColor,
    sideScale: effectiveSideScale,
    brushedTopBand: spec.brushedTopBand,
    microDetailTex: pool.microDetailTex,
    microStrength,
    microSeed,
    worldSpaceUv,
    isPhotoPbr,
    desaturatePhoto,
    userRoughnessOffset: roughnessOffset,
    enablePom,
    useReliefNormalUv,
    dispTex: activeDispTex,
    pomDepth,
    dispScale,
    creviceAoStrength,
    edgeWearStrength: effEdgeWear,
    baseGrimeStrength: effBaseGrime,
    baseGrimeHeightFrac: effBaseGrimeHeightFrac,
    topCapStrength: 0,
    edgeSeed: effEdgeSeed,
    roughnessRange: activeRoughnessRange,
    hasOwnHeightMap,
  });
  const roofUniforms = configureWorldScalePillarMaterial({
    mat: roofMat,
    styleId,
    isRoof: true,
    isTwoTone: false,
    bottomColor: effectiveBottomColor,
    topColor: effectiveTopColor,
    accentColor,
    sideScale: 1.0,
    brushedTopBand: false,
    microDetailTex: pool.microDetailTex,
    microStrength,
    microSeed,
    worldSpaceUv: false,
    isPhotoPbr,
    desaturatePhoto,
    userRoughnessOffset: roughnessOffset,
    enablePom,
    useReliefNormalUv,
    dispTex: activeDispTex,
    pomDepth,
    dispScale,
    creviceAoStrength,
    edgeWearStrength: effEdgeWear,
    baseGrimeStrength: 0,
    baseGrimeHeightFrac: effBaseGrimeHeightFrac,
    topCapStrength: effTopCap,
    edgeSeed: effEdgeSeed,
    roughnessRange: activeRoughnessRange,
    hasOwnHeightMap,
  });
  const bevelUniforms = configureWorldScalePillarMaterial({
    mat: bevelMat,
    styleId,
    isRoof: false,
    isTwoTone,
    bottomColor: effectiveBottomColor,
    topColor: effectiveTopColor,
    accentColor,
    sideScale: isPreciousMetal ? 0.98 : 0.94,
    brushedTopBand: spec.brushedTopBand,
    microDetailTex: pool.microDetailTex,
    microStrength,
    microSeed,
    worldSpaceUv,
    isPhotoPbr,
    desaturatePhoto,
    userRoughnessOffset: roughnessOffset,
    enablePom,
    useReliefNormalUv,
    dispTex: activeDispTex,
    pomDepth,
    dispScale,
    creviceAoStrength,
    edgeWearStrength: effEdgeWear,
    baseGrimeStrength: effBaseGrime,
    baseGrimeHeightFrac: effBaseGrimeHeightFrac,
    topCapStrength: 0,
    edgeSeed: effEdgeSeed,
    roughnessRange: activeRoughnessRange,
    hasOwnHeightMap,
  });

  // Lazily create matching depth & distance materials only when a pillar enters the nearest-3 displaced set
  let customDepthMaterial: THREE.MeshDepthMaterial | null = null;
  let customDistanceMaterial: THREE.MeshDistanceMaterial | null = null;
  let depthDispUniforms: ReturnType<typeof configureDisplacedShadowMaterial> | null = null;
  let distDispUniforms: ReturnType<typeof configureDisplacedShadowMaterial> | null = null;
  const faceUniforms = [frontUniforms, sideUniforms, roofUniforms, bevelUniforms];
  let geomDispActive = false;

  const resolveCurrentDispTex = () =>
    reliefOff
      ? null
      : reliefOverrideActive
        ? photoMeta?.reliefEntry?.dispTex ?? activeDispTex
        : photoMeta?.entry?.dispTex ?? activeDispTex;

  const ensureShadowDisplacementMaterials = () => {
    if (!enablePom || (customDepthMaterial && customDistanceMaterial)) return;
    const currentDisp = resolveCurrentDispTex();
    if (!customDepthMaterial) {
      customDepthMaterial = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        ...(currentDisp ? { displacementMap: currentDisp } : {}),
        displacementScale: dispScale,
        displacementBias: dispBias,
      });
      depthDispUniforms = configureDisplacedShadowMaterial({
        mat: customDepthMaterial,
        microSeed,
        dispTex: currentDisp,
        dispScale,
        microDetailTex: pool.microDetailTex,
        kind: 'depth',
      });
    }
    if (!customDistanceMaterial) {
      customDistanceMaterial = new THREE.MeshDistanceMaterial({
        ...(currentDisp ? { displacementMap: currentDisp } : {}),
        displacementScale: dispScale,
        displacementBias: dispBias,
      });
      distDispUniforms = configureDisplacedShadowMaterial({
        mat: customDistanceMaterial,
        microSeed,
        dispTex: currentDisp,
        dispScale,
        microDetailTex: pool.microDetailTex,
        kind: 'distance',
      });
    }
  };

  if (enablePom && activeDispTex) {
    for (const m of [frontMat, sideMat, roofMat, bevelMat]) {
      m.displacementMap = activeDispTex;
      m.displacementScale = dispScale;
      m.displacementBias = dispBias;
    }
  }

  const applyNewDispTexture = (dispTex: THREE.Texture) => {
    if (enablePom) {
      for (const m of [frontMat, sideMat, roofMat, bevelMat]) {
        m.displacementMap = dispTex;
        m.displacementScale = dispScale;
        m.displacementBias = dispBias;
      }
    }
    for (const u of faceUniforms) {
      u.uDispMap.value = dispTex;
      u.uHasDispMap.value = 1.0;
    }
    if (customDepthMaterial && depthDispUniforms) {
      customDepthMaterial.displacementMap = dispTex;
      depthDispUniforms.uDispMap.value = dispTex;
      depthDispUniforms.uHasDispMap.value = 1.0;
    }
    if (customDistanceMaterial && distDispUniforms) {
      customDistanceMaterial.displacementMap = dispTex;
      distDispUniforms.uDispMap.value = dispTex;
      distDispUniforms.uHasDispMap.value = 1.0;
    }
  };

  // Subscribe to async ARM/AO and displacement map arrival
  let onPhotoAoReady: (() => void) | null = null;
  const needPhotoAo = Boolean(photoMeta?.includeAo && !reliefOverrideActive && photoMeta.entry && !activeAoTex);
  const needPhotoMetal = Boolean(isPhotoPbr && photoMeta?.isMetal && reliefOverrideActive && photoMeta.entry && !metalAoTex);
  const needPhotoDisp = Boolean(!reliefOff && !reliefOverrideActive && photoMeta?.includeDisp && photoMeta?.entry && !activeDispTex);
  if (photoMeta?.entry && (needPhotoAo || needPhotoMetal || needPhotoDisp)) {
    onPhotoAoReady = () => {
      const entry = photoMeta.entry;
      if (!entry) return;
      const ao = entry.aoTex;
      if (ao) {
        const attachAo = !reliefOverrideActive && Boolean(photoMeta.includeAo);
        const attachMetal = Boolean(isPhotoPbr && photoMeta.isMetal && entry.armImg);
        for (const m of [frontMat, sideMat, roofMat, bevelMat]) {
          let dirty = false;
          if (attachAo && m.aoMap !== ao) {
            m.aoMap = ao;
            m.aoMapIntensity = photoAoIntensity;
            dirty = true;
          }
          if (attachMetal && m.metalnessMap !== ao) {
            m.metalnessMap = ao;
            m.metalness = spec.metalness;
            dirty = true;
          }
          if (dirty) m.needsUpdate = true;
        }
      }
      if (!reliefOff && !reliefOverrideActive && entry.dispTex) {
        applyNewDispTexture(entry.dispTex);
      }
      const aoDone = (!needPhotoAo && !needPhotoMetal) || Boolean(ao) || (entry.failed.arm && entry.failed.ao);
      const dispDone = !needPhotoDisp || Boolean(entry.dispTex) || entry.failed.disp;
      if (aoDone && dispDone && onPhotoAoReady) {
        entry.listeners.delete(onPhotoAoReady);
      }
    };
    photoMeta.entry.listeners.add(onPhotoAoReady);
  }

  let onReliefReady: (() => void) | null = null;
  if (reliefOverrideActive && photoMeta?.reliefEntry) {
    const rEntry = photoMeta.reliefEntry;
    onReliefReady = () => {
      if (rEntry.normalTex) {
        for (const m of [frontMat, sideMat, roofMat, bevelMat]) {
          const nScale = m === bevelMat ? effectiveNormalScale * 0.85 : effectiveNormalScale;
          if (m.normalMap !== rEntry.normalTex) {
            m.normalMap = rEntry.normalTex;
            m.normalScale.set(nScale, nScale);
            m.needsUpdate = true;
          }
        }
      }
      if (rEntry.aoTex) {
        for (const m of [frontMat, sideMat, roofMat, bevelMat]) {
          if (m.aoMap !== rEntry.aoTex) {
            m.aoMap = rEntry.aoTex;
            m.aoMapIntensity = photoAoIntensity;
            m.needsUpdate = true;
          }
        }
      }
      if (rEntry.dispTex) {
        applyNewDispTexture(rEntry.dispTex);
      }
      if (
        (rEntry.normalTex || rEntry.failedNormal) &&
        (rEntry.aoTex || rEntry.failedAo) &&
        (rEntry.dispTex || rEntry.failedDisp) &&
        onReliefReady
      ) {
        rEntry.listeners.delete(onReliefReady);
      }
    };
    if (!activeReliefNormTex || !activeAoTex || !activeDispTex) {
      rEntry.listeners.add(onReliefReady);
    }
  }

  const tileWorldSpan = spec.tileWorldSpan;

  const setGeometricDisplacement = (enabled: boolean, width = 1, height = 1, depth = 1) => {
    if (!enablePom) return;
    if (enabled) {
      ensureShadowDisplacementMaterials();
      geomDispActive = true;
      for (const u of faceUniforms) {
        u.uGeomDisp.value = 1.0;
        u.uPomEnabled.value = 0.0;
        u.uDispScale.value = dispScale;
        u.uDispBias.value = dispBias;
        u.uBoxDims.value.set(width, height, depth);
      }
      for (const su of [depthDispUniforms, distDispUniforms]) {
        if (!su) continue;
        su.uGeomDisp.value = 1.0;
        su.uDispScale.value = dispScale;
        su.uDispBias.value = dispBias;
        su.uBoxDims.value.set(width, height, depth);
        su.uDispRepeatFront.value.copy(frontUniforms.uFaceRepeat.value);
        su.uDispRepeatSide.value.copy(sideUniforms.uFaceRepeat.value);
        su.uDispRepeatRoof.value.copy(roofUniforms.uFaceRepeat.value);
      }
      instanceSet.customDepthMaterial = customDepthMaterial;
      instanceSet.customDistanceMaterial = customDistanceMaterial;
    } else if (geomDispActive) {
      geomDispActive = false;
      for (const u of faceUniforms) {
        u.uGeomDisp.value = 0.0;
        u.uPomEnabled.value = isPhotoPbr ? 1.0 : 0.0;
      }
      if (depthDispUniforms) depthDispUniforms.uGeomDisp.value = 0.0;
      if (distDispUniforms) distDispUniforms.uGeomDisp.value = 0.0;
    }
  };

  const updateRepeat = (width: number, depth: number, height: number, chamfer: number) => {
    const frontW = Math.max(0.4, width - chamfer * 2);
    const sideD = Math.max(0.4, depth - chamfer * 2);
    const bevelW = chamfer > 0 ? Math.max(0.02, Math.PI * 0.5 * chamfer) : 0.08;

    const repFX = Math.max(0.35, frontW / tileWorldSpan);
    const repSX = Math.max(0.35, sideD / tileWorldSpan);
    const repBX = Math.max(0.015, bevelW / tileWorldSpan);
    const repY = worldSpaceUv ? 1 / tileWorldSpan : Math.max(0.25, height / tileWorldSpan);

    frontUniforms.uFaceRepeat.value.set(repFX, repY);
    frontUniforms.uCurHeight.value = height;
    frontUniforms.uBoxDims.value.set(width, height, depth);

    sideUniforms.uFaceRepeat.value.set(repSX, repY);
    sideUniforms.uCurHeight.value = height;
    sideUniforms.uBoxDims.value.set(width, height, depth);

    bevelUniforms.uFaceRepeat.value.set(repBX, repY);
    bevelUniforms.uCurHeight.value = height;
    bevelUniforms.uBoxDims.value.set(width, height, depth);

    roofUniforms.uFaceRepeat.value.set(
      Math.max(0.35, frontW / tileWorldSpan),
      Math.max(0.35, sideD / tileWorldSpan)
    );
    roofUniforms.uCurHeight.value = height;
    roofUniforms.uBoxDims.value.set(width, height, depth);
    if (geomDispActive) {
      for (const su of [depthDispUniforms, distDispUniforms]) {
        if (!su) continue;
        su.uDispRepeatFront.value.copy(frontUniforms.uFaceRepeat.value);
        su.uDispRepeatSide.value.copy(sideUniforms.uFaceRepeat.value);
        su.uDispRepeatRoof.value.copy(roofUniforms.uFaceRepeat.value);
      }
    }
  };

  const baseFrontColor = frontMat.color.clone();
  const baseSideColor = sideMat.color.clone();
  const baseRoofColor = roofMat.color.clone();
  const baseBevelColor = bevelMat.color.clone();
  const baseSideTint = effectiveTopColor.clone().multiplyScalar(sideScale);
  let currentSideMul = 1.0;

  const setSideDarknessMultiplier = (mul: number) => {
    currentSideMul = mul;
    sideUniforms.uSideShadeMul.value = mul;
    if (desaturatePhoto) {
      sideUniforms.uPhotoTint.value.copy(baseSideTint).multiplyScalar(mul);
    } else if (!isTwoTone) {
      sideMat.color.copy(baseSideColor).multiplyScalar(mul);
    }
  };

  const isEmissiveOrMetallicStyle =
    styleId === 'polishedMetal' ||
    styleId === 'brushedSteel' ||
    styleId === 'goldPolished' ||
    styleId === 'goldHammered' ||
    styleId === 'silverBrushed' ||
    styleId === 'chromeMirror' ||
    styleId === 'corrugatedIron' ||
    styleId === 'neonGrid' ||
    styleId === 'frostedGlass' ||
    styleId === 'pureGlass' ||
    styleId === 'amethystGeode';

  const setBloomExtractMode = (extracting: boolean) => {
    if (extracting) {
      if (!isEmissiveOrMetallicStyle) {
        frontMat.color.copy(baseFrontColor).multiplyScalar(0.54);
        roofMat.color.copy(baseRoofColor).multiplyScalar(0.54);
        bevelMat.color.copy(baseBevelColor).multiplyScalar(0.54);
        if (isTwoTone) {
          sideUniforms.uSideShadeMul.value = currentSideMul * 0.54;
        } else {
          sideMat.color.copy(baseSideColor).multiplyScalar(currentSideMul * 0.54);
        }
      }
    } else {
      frontMat.color.copy(baseFrontColor);
      roofMat.color.copy(baseRoofColor);
      bevelMat.color.copy(baseBevelColor);
      sideUniforms.uSideShadeMul.value = currentSideMul;
      if (!isTwoTone) {
        sideMat.color.copy(baseSideColor).multiplyScalar(currentSideMul);
      }
    }
  };

  const instanceSet: PillarMaterialInstanceSet = {
    frontMat,
    sideMat,
    roofMat,
    bevelMat,
    materialsArray: [sideMat, sideMat, roofMat, roofMat, frontMat, sideMat, bevelMat],
    clonedFrontMaps: [],
    clonedSideMaps: [],
    clonedRoofMaps: [],
    tileWorldSpan,
    needsOpaqueBackingForPanel: styleId === 'frostedGlass' || styleId === 'pureGlass' || styleId === 'neonGrid',
    supportsGeometricDisplacement: enablePom,
    customDepthMaterial,
    customDistanceMaterial,
    setGeometricDisplacement,
    updateRepeat,
    setSideDarknessMultiplier,
    setBloomExtractMode,
    dispose: () => {
      if (photoMeta?.entry && onPhotoAoReady) {
        photoMeta.entry.listeners.delete(onPhotoAoReady);
      }
      if (photoMeta?.reliefEntry && onReliefReady) {
        photoMeta.reliefEntry.listeners.delete(onReliefReady);
      }
      customDepthMaterial?.dispose();
      customDistanceMaterial?.dispose();
      frontMat.dispose();
      sideMat.dispose();
      roofMat.dispose();
      bevelMat.dispose();
    },
  };
  return instanceSet;
}

/**
 * Adds style-authentic lightweight 3D accents (glowing edge wireframe on Neon Grid).
 */
export function attachPillarStyle3DAccents(params: {
  styleId: PillarStyleId;
  root: THREE.Group;
  topAssembly: THREE.Group;
  width: number;
  depth: number;
  chamfer: number;
  accentHex: string;
  quality: PreviewQuality;
  disposables: Array<{ dispose: () => void }>;
}): { syncBodyHeight: (curH: number) => void } {
  const { styleId, root, width, depth, chamfer, accentHex, quality, disposables } = params;
  let wireframeGroup: THREE.Group | null = null;

  if (styleId === 'neonGrid') {
    const unitGeo = createBeveledPillarShaftGeometry(width + 0.014, depth + 0.014, chamfer);
    const edgesGeo = new THREE.EdgesGeometry(unitGeo, 18);
    unitGeo.dispose();

    const lineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(accentHex),
      toneMapped: false,
      transparent: true,
      opacity: quality === 'low' ? 0.85 : 0.95,
    });
    const lineSegs = new THREE.LineSegments(edgesGeo, lineMat);

    const rimGeo = new THREE.EdgesGeometry(
      new THREE.BoxGeometry(width - 0.14, 0.02, depth - 0.14),
      20
    );
    const rimSegs = new THREE.LineSegments(rimGeo, lineMat);
    rimSegs.position.y = 0.495;

    wireframeGroup = new THREE.Group();
    wireframeGroup.add(lineSegs, rimSegs);
    root.add(wireframeGroup);
    disposables.push(edgesGeo, rimGeo, lineMat);
  } else if (styleId === 'pureGlass') {
    const unitGeo = createBeveledPillarShaftGeometry(width + 0.008, depth + 0.008, chamfer);
    const edgesGeo = new THREE.EdgesGeometry(unitGeo, 20);
    unitGeo.dispose();

    const edgeMat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#1e293b'),
      transparent: true,
      opacity: 0.58,
    });
    const edgeSegs = new THREE.LineSegments(edgesGeo, edgeMat);
    wireframeGroup = new THREE.Group();
    wireframeGroup.add(edgeSegs);
    root.add(wireframeGroup);
    disposables.push(edgesGeo, edgeMat);
  }

  return {
    syncBodyHeight: (curH: number) => {
      if (wireframeGroup) {
        wireframeGroup.scale.y = curH;
        wireframeGroup.position.y = curH * 0.5;
      }
    },
  };
}

export function getFloorStyleDef(id: FloorStyleDef['id']) {
  return FLOOR_STYLE_MAP[id];
}
