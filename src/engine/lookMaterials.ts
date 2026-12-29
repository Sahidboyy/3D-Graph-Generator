import * as THREE from 'three';
import type {
  PillarColorMode,
  PillarGraniteVariant,
  PillarMarbleVariant,
  PillarMetalVariant,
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
  normalScale: number;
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
    normalScale: 1.55,
  },
  marble: {
    assetId: 'marble_01',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_ao_1k.jpg',
    normalScale: 1.2,
  },
  concrete: {
    assetId: 'concrete',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete/concrete_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete/concrete_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete/concrete_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete/concrete_ao_1k.jpg',
    normalScale: 1.6,
  },
  brushedSteel: {
    assetId: 'metal_plate_02',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_ao_1k.jpg',
    normalScale: 1.2,
  },
  polishedMetal: {
    assetId: 'metal_plate',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_ao_1k.jpg',
    normalScale: 1.15,
  },
  grayTiles: {
    assetId: 'large_grey_tiles',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/large_grey_tiles/large_grey_tiles_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/large_grey_tiles/large_grey_tiles_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/large_grey_tiles/large_grey_tiles_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/large_grey_tiles/large_grey_tiles_ao_1k.jpg',
    normalScale: 1.25,
  },
  redGranite: {
    assetId: 'red_sandstone_tiles',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_sandstone_tiles/red_sandstone_tiles_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_sandstone_tiles/red_sandstone_tiles_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_sandstone_tiles/red_sandstone_tiles_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_sandstone_tiles/red_sandstone_tiles_ao_1k.jpg',
    normalScale: 1.55,
  },
  blackMarble: {
    assetId: 'slate_floor',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/slate_floor/slate_floor_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/slate_floor/slate_floor_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/slate_floor/slate_floor_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/slate_floor/slate_floor_ao_1k.jpg',
    normalScale: 1.2,
  },
  terrazzo: {
    assetId: 'terrazzo_tiles',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terrazzo_tiles/terrazzo_tiles_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terrazzo_tiles/terrazzo_tiles_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terrazzo_tiles/terrazzo_tiles_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terrazzo_tiles/terrazzo_tiles_ao_1k.jpg',
    normalScale: 1.2,
  },
  basalt: {
    assetId: 'volcanic_rock_tiles',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/volcanic_rock_tiles/volcanic_rock_tiles_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/volcanic_rock_tiles/volcanic_rock_tiles_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/volcanic_rock_tiles/volcanic_rock_tiles_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/volcanic_rock_tiles/volcanic_rock_tiles_ao_1k.jpg',
    normalScale: 1.55,
  },
  sandstone: {
    assetId: 'sandstone_blocks_04',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sandstone_blocks_04/sandstone_blocks_04_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sandstone_blocks_04/sandstone_blocks_04_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sandstone_blocks_04/sandstone_blocks_04_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/sandstone_blocks_04/sandstone_blocks_04_ao_1k.jpg',
    normalScale: 1.45,
  },
  rustedMetal: {
    assetId: 'rusty_metal_04',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_04/rusty_metal_04_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_04/rusty_metal_04_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_04/rusty_metal_04_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rusty_metal_04/rusty_metal_04_ao_1k.jpg',
    normalScale: 1.45,
  },
  patinaCopper: {
    assetId: 'green_metal_rust',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/green_metal_rust/green_metal_rust_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/green_metal_rust/green_metal_rust_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/green_metal_rust/green_metal_rust_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/green_metal_rust/green_metal_rust_ao_1k.jpg',
    normalScale: 1.25,
  },
  darkWood: {
    assetId: 'dark_wood',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dark_wood/dark_wood_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dark_wood/dark_wood_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dark_wood/dark_wood_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/dark_wood/dark_wood_ao_1k.jpg',
    normalScale: 1.2,
  },
  brick: {
    assetId: 'red_brick_03',
    diff: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_brick_03/red_brick_03_diff_1k.jpg',
    normal: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_brick_03/red_brick_03_nor_gl_1k.jpg',
    rough: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_brick_03/red_brick_03_rough_1k.jpg',
    ao: 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_brick_03/red_brick_03_ao_1k.jpg',
    normalScale: 1.6,
  },
};

function getPhotoPbrEntry(
  styleId: PillarStyleId,
  marbleVariant?: PillarMarbleVariant
): PhotoPbrUrlSet | null {
  if (styleId === 'marble' && marbleVariant === 'black') {
    return PILLAR_PHOTO_PBR_SETS.blackMarble ?? null;
  }
  return PILLAR_PHOTO_PBR_SETS[styleId] ?? null;
}

export function isPhotoPbrPillarStyle(styleId: PillarStyleId): boolean {
  return Boolean(PILLAR_PHOTO_PBR_SETS[styleId]);
}

interface PhotoCacheEntry {
  assetId: string;
  diffImg: HTMLImageElement | null;
  normalImg: HTMLImageElement | null;
  roughImg: HTMLImageElement | null;
  aoTex: THREE.Texture | null;
  startedCore: boolean;
  startedAo: boolean;
  failed: Record<'diff' | 'normal' | 'rough' | 'ao', boolean>;
  listeners: Set<() => void>;
}

const photoPbrCache = new Map<string, PhotoCacheEntry>();
const poolPhotoMap = new WeakMap<PillarBaseTexturePool, { entry: PhotoCacheEntry | null; includeAo: boolean }>();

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
  tex.anisotropy = Math.min(4, Math.max(1, anisotropy));
  tex.channel = channel;
  tex.needsUpdate = true;
}

function applyPhotoImagesToSurfaceSet(entry: PhotoCacheEntry, surfaceSet: ThemeSurfaceSet, aniso: number): void {
  if (entry.diffImg) {
    (surfaceSet.map as unknown as THREE.Texture).image = entry.diffImg;
    surfaceSet.map.colorSpace = THREE.SRGBColorSpace;
    surfaceSet.map.anisotropy = aniso;
    surfaceSet.map.needsUpdate = true;
  }
  if (entry.normalImg && surfaceSet.normalMap) {
    (surfaceSet.normalMap as unknown as THREE.Texture).image = entry.normalImg;
    surfaceSet.normalMap.colorSpace = THREE.NoColorSpace;
    surfaceSet.normalMap.anisotropy = aniso;
    surfaceSet.normalMap.needsUpdate = true;
  }
  if (entry.roughImg && surfaceSet.roughnessMap) {
    (surfaceSet.roughnessMap as unknown as THREE.Texture).image = entry.roughImg;
    surfaceSet.roughnessMap.colorSpace = THREE.NoColorSpace;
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
  includeAo: boolean
): PhotoCacheEntry {
  let entry = photoPbrCache.get(urls.assetId);
  if (!entry) {
    entry = {
      assetId: urls.assetId,
      diffImg: null,
      normalImg: null,
      roughImg: null,
      aoTex: null,
      startedCore: false,
      startedAo: false,
      failed: { diff: false, normal: false, rough: false, ao: false },
      listeners: new Set(),
    };
    photoPbrCache.set(urls.assetId, entry);
  }

  // Immediately attach any already-cached images
  applyPhotoImagesToSurfaceSet(entry, surfaceSet, aniso);

  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return entry;
  }

  const loader = getPhotoTextureLoader();

  if (!entry.startedCore) {
    entry.startedCore = true;

    loader.load(
      urls.diff,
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
      urls.normal,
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

    loader.load(
      urls.rough,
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
  }

  if (includeAo && !entry.startedAo) {
    entry.startedAo = true;
    loader.load(
      urls.ao,
      (tex) => {
        configureLoadedTexture(tex, aniso, false, 1);
        entry!.aoTex = tex;
        notifyPhotoListeners(entry!);
      },
      undefined,
      () => {
        entry!.failed.ao = true;
      }
    );
  }

  return entry;
}

function ensureUv1Attribute(geometry: THREE.BufferGeometry | undefined): void {
  if (!geometry || !geometry.attributes?.uv || geometry.attributes.uv1) return;
  geometry.setAttribute('uv1', geometry.attributes.uv);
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
    if (def.supportsAccent) {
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
 * Generates a stylized, strictly fictional generic banknote face (never copies any real currency)
 * for the top face of Money Stack pillars.
 */
function createMoneyStackBanknoteTexture(
  textureSize: number,
  anisotropy: number
): THREE.CanvasTexture {
  const size = textureSize <= 512 ? 512 : 1024;
  const s = size / 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Soft green-linen banknote paper base
  const paperGrad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.72
  );
  paperGrad.addColorStop(0, '#dde7cf');
  paperGrad.addColorStop(0.62, '#c5d6b4');
  paperGrad.addColorStop(1, '#9ab68d');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical + horizontal paper security fibers
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(25, 66, 40, 0.06)' : 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(
      hash2D(i, 3) * size,
      hash2D(i, 11) * size,
      (6 + hash2D(i, 19) * 14) * s,
      1.5 * s
    );
  }

  // Deep sage-green engraved guilloche outer frame
  const pad = 42 * s;
  const bw = size - pad * 2;
  const bh = size - pad * 2;
  ctx.strokeStyle = '#1f4d32';
  ctx.lineWidth = 26 * s;
  ctx.strokeRect(pad, pad, bw, bh);

  // Intricate sinusoidal guilloche wave trace around border
  ctx.strokeStyle = '#cfe0c0';
  ctx.lineWidth = 3.2 * s;
  ctx.beginPath();
  for (let p = 0; p <= 400; p++) {
    const t = p / 400;
    const wave = Math.sin(t * Math.PI * 56) * 7.5 * s;
    let x = pad;
    let y = pad;
    if (t < 0.25) {
      x = pad + (t / 0.25) * bw;
      y = pad + wave;
    } else if (t < 0.5) {
      x = pad + bw + wave;
      y = pad + ((t - 0.25) / 0.25) * bh;
    } else if (t < 0.75) {
      x = pad + bw - ((t - 0.5) / 0.25) * bw;
      y = pad + bh + wave;
    } else {
      x = pad + wave;
      y = pad + bh - ((t - 0.75) / 0.25) * bh;
    }
    if (p === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Inner fine engraved frame
  ctx.strokeStyle = '#255c3b';
  ctx.lineWidth = 5 * s;
  ctx.strokeRect(pad + 34 * s, pad + 34 * s, bw - 68 * s, bh - 68 * s);

  // Fine lathe background circles
  ctx.strokeStyle = 'rgba(34, 84, 54, 0.14)';
  ctx.lineWidth = 2 * s;
  for (let r = 130; r <= 380; r += 26) {
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.5, r * s, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Fine horizontal engraved lines across inner body
  ctx.fillStyle = 'rgba(32, 76, 48, 0.08)';
  for (let y = pad + 54 * s; y < size - pad - 54 * s; y += 12 * s) {
    ctx.fillRect(pad + 48 * s, y, bw - 96 * s, 2.2 * s);
  }

  // Central ornate oval medallion
  ctx.save();
  ctx.translate(size * 0.5, size * 0.5);
  ctx.fillStyle = '#e7efdb';
  ctx.beginPath();
  ctx.ellipse(0, 0, 178 * s, 232 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e4a30';
  ctx.lineWidth = 10 * s;
  ctx.stroke();

  ctx.setLineDash([8 * s, 6 * s]);
  ctx.strokeStyle = '#2f6b47';
  ctx.lineWidth = 4 * s;
  ctx.beginPath();
  ctx.ellipse(0, 0, 158 * s, 210 * s, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Neutral geometric bust/column silhouette emblem (purely fictional, non-political, generic)
  ctx.fillStyle = '#255237';
  ctx.beginPath();
  ctx.arc(0, -52 * s, 44 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-78 * s, 118 * s);
  ctx.quadraticCurveTo(-68 * s, 18 * s, 0, 14 * s);
  ctx.quadraticCurveTo(68 * s, 18 * s, 78 * s, 118 * s);
  ctx.closePath();
  ctx.fill();
  // Subtle geometric star crown watermark above emblem
  ctx.fillStyle = '#387551';
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const ang = (k / 8) * Math.PI * 2;
    const rad = (k % 2 === 0 ? 22 : 10) * s;
    const px = Math.cos(ang) * rad;
    const py = -142 * s + Math.sin(ang) * rad;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Top & bottom engraved ribbon banners
  const drawBanner = (cy: number, txt: string) => {
    const w = 440 * s;
    const h = 54 * s;
    ctx.fillStyle = '#1f4d32';
    ctx.beginPath();
    ctx.roundRect(size * 0.5 - w * 0.5, cy - h * 0.5, w, h, 8 * s);
    ctx.fill();
    ctx.strokeStyle = '#d8e6ca';
    ctx.lineWidth = 3 * s;
    ctx.strokeRect(size * 0.5 - w * 0.5 + 6 * s, cy - h * 0.5 + 6 * s, w - 12 * s, h - 12 * s);
    ctx.fillStyle = '#eff5e6';
    ctx.font = `900 ${Math.round(28 * s)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, size * 0.5, cy + 1 * s);
  };
  drawBanner(pad + 96 * s, 'RESERVE NOTE');
  drawBanner(size - pad - 96 * s, 'ONE HUNDRED');

  // Four large crisp corner numerals ("100") with cream halo
  const corners: Array<[number, number]> = [
    [pad + 136 * s, pad + 114 * s],
    [size - pad - 136 * s, pad + 114 * s],
    [pad + 136 * s, size - pad - 114 * s],
    [size - pad - 136 * s, size - pad - 114 * s],
  ];
  ctx.font = `900 ${Math.round(92 * s)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [cx, cy] of corners) {
    ctx.strokeStyle = '#eff5e6';
    ctx.lineWidth = 10 * s;
    ctx.strokeText('100', cx, cy);
    ctx.fillStyle = '#183f28';
    ctx.fillText('100', cx, cy);
  }

  // Stylized fictional serial mark
  ctx.fillStyle = '#1d4d32';
  ctx.font = `700 ${Math.round(24 * s)}px monospace`;
  ctx.fillText('NX 00482910 A', size * 0.28, size * 0.5);
  ctx.fillText('NX 00482910 A', size * 0.72, size * 0.5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(4, Math.max(1, anisotropy));
  return tex;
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
    // Realistic stacked cotton-paper banknote edges with restrained cream/sage strata & clean micro depth
    ctx.fillStyle = '#d5d8ca';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#787878';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#c8c8c8'; // believable matte paper roughness
    rCtx.fillRect(0, 0, 512, 512);

    const sheetRows = 96;
    const rowH = size / sheetRows;
    for (let r = 0; r < sheetRows; r++) {
      const y = r * rowH;
      const seed = hash2D(r + 1, 7);
      const tone = Math.round((seed - 0.5) * 10);
      const sageEdge = r % 8 === 0;
      const rr = (sageEdge ? 202 : 224) + tone;
      const gg = (sageEdge ? 212 : 224) + tone;
      const bb = (sageEdge ? 192 : 208) + tone;
      ctx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
      ctx.fillRect(0, y, size, rowH * 0.74);

      // Restrained bill shadow crevice (stronger every 16 sheets to read like stacked packs)
      ctx.fillStyle = r % 16 === 0 ? 'rgba(38, 52, 42, 0.36)' : 'rgba(66, 74, 62, 0.20)';
      ctx.fillRect(0, y + rowH * 0.74, size, Math.max(1, rowH * 0.26));

      // Subtle paper fiber / ink edge variations
      for (let k = 0; k < 5; k++) {
        const nx = hash2D(r * 13 + k, 17) * size;
        const nw = (22 + hash2D(r + k, 23) * 58) * s;
        ctx.fillStyle = k % 2 === 0 ? 'rgba(46, 68, 50, 0.08)' : 'rgba(255, 253, 245, 0.14)';
        ctx.fillRect(nx, y, nw, rowH * 0.72);
      }

      bCtx.fillStyle = r % 16 === 0 ? '#444444' : '#c4c4c4';
      bCtx.fillRect(0, y, size, rowH * 0.74);
      bCtx.fillStyle = '#5c5c5c';
      bCtx.fillRect(0, y + rowH * 0.74, size, Math.max(1, rowH * 0.26));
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
  } else if (
    styleId === 'redGranite' ||
    styleId === 'blackMarble' ||
    styleId === 'terrazzo' ||
    styleId === 'sandstone' ||
    styleId === 'basalt' ||
    styleId === 'rustedMetal' ||
    styleId === 'patinaCopper' ||
    styleId === 'darkWood' ||
    styleId === 'brick'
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
      styleId === 'blackMarble' ? '#383838' : styleId === 'terrazzo' || styleId === 'darkWood' ? '#7a7a7a' : '#b8b8b8';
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

  const map = new THREE.CanvasTexture(cCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = aniso;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.generateMipmaps = true;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.anisotropy = aniso;

  const normalMap = createNormalMapFromHeightCanvas(bCanvas, normalStrength, 1, aniso);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.anisotropy = aniso;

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
  let photoEntry: PhotoCacheEntry | null = null;
  let redrawTopCap: (() => void) | null = null;

  if (styleId === 'moneyStack') {
    topCapTex = createMoneyStackBanknoteTexture(textureSize, anisotropy);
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

  const includeAo = quality !== 'low';
  if (photoUrls) {
    photoEntry = ensurePhotoPbrLoaded(photoUrls, surfaceSet, anisotropy, includeAo);
    if (redrawTopCap) {
      if (photoEntry.diffImg) redrawTopCap();
      photoEntry.listeners.add(redrawTopCap);
    }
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
      // Cached surfaceSet, photo textures, and microDetailTex are shared across pools; only dispose per-pool topCapTex.
      topCapTex.dispose();
    },
  };
  poolPhotoMap.set(pool, { entry: photoEntry, includeAo });
  return pool;
}

interface PillarFaceUniforms {
  uFaceRepeat: { value: THREE.Vector2 };
  uCurHeight: { value: number };
  uSideShadeMul: { value: number };
  uPhotoTint: { value: THREE.Color };
}

/**
 * Configures world-scale UV scaling (on shared GPU textures with zero texture cloning),
 * per-pillar deterministic UV offset/rotation/mirror/scale jitter, desaturate+multiply tinting
 * for accented photo PBR styles, brushedSteel top collar, moneyStack belly strap, frostedGlass Fresnel,
 * and optional two-tone gradient.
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
  } = params;

  const uFaceRepeat = { value: new THREE.Vector2(1, 1) };
  const uCurHeight = { value: 10.0 };
  const uSideShadeMul = { value: 1.0 };
  const uUseWorldUv = { value: worldSpaceUv && !isRoof ? 1.0 : 0.0 };
  const uPhotoTint = { value: topColor.clone().multiplyScalar(sideScale) };

  const hasTopBand = styleId === 'brushedSteel' && brushedTopBand && !isRoof;
  const hasMoneyStrap = styleId === 'moneyStack' && !isRoof;
  const isFrosted = styleId === 'frostedGlass';
  const isGlossyPlain = styleId === 'glossyPlain' && !isRoof;
  const cosA = Math.cos(microSeed.uvAngle);
  const sinA = Math.sin(microSeed.uvAngle);
  const photoBrightness = 1.0 + microSeed.brightnessJitter;
  const photoHueRad = microSeed.hueJitter * Math.PI * 2.0;

  mat.userData.pillarUniforms = { uFaceRepeat, uCurHeight, uSideShadeMul, uUseWorldUv, uPhotoTint };
  mat.customProgramCacheKey = () =>
    `pillar_v5_${styleId}_${isRoof ? 'roof' : 'side'}_${isTwoTone ? '2t' : '1c'}_${
      hasTopBand ? 'tb' : 'nb'
    }_${worldSpaceUv && !isRoof ? 'wuv' : 'nuv'}_${isPhotoPbr ? 'pbr' : 'gen'}_${
      desaturatePhoto ? 'ds' : 'og'
    }`;

  if (isPhotoPbr) {
    mat.onBeforeRender = (_r, _s, _c, geometry) => {
      ensureUv1Attribute(geometry);
    };
  }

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

    shader.vertexShader =
      'uniform vec2 uFaceRepeat;\nuniform float uCurHeight;\nuniform float uUseWorldUv;\nuniform vec2 uMicroOffset;\nuniform vec2 uMicroRot;\nuniform vec2 uPhotoMirror;\nuniform float uRepeatJitter;\nvarying float vLocalY;\nvarying vec2 vBaseUv;\nvarying vec2 vMicroUv;\nvarying vec3 vGlassNormal;\nvarying vec3 vGlassViewPos;\n' +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vLocalY = uUseWorldUv > 0.5 ? (position.y / max(0.001, uCurHeight) - 0.5) : position.y;
      vBaseUv = uUseWorldUv > 0.5 ? vec2(uv.x, clamp(position.y / max(0.001, uCurHeight), 0.0, 1.0)) : uv;
      vMicroUv = uv * uFaceRepeat * 3.1;
      vGlassNormal = normalize(normalMatrix * normal);
      vGlassViewPos = (modelViewMatrix * vec4(transformed, 1.0)).xyz;`
    );

    const uvTransformBlock = isPhotoPbr
      ? `vec2 _pUv = uv * uFaceRepeat * uRepeatJitter * uPhotoMirror;
      _pUv = vec2(_pUv.x * uMicroRot.x - _pUv.y * uMicroRot.y, _pUv.x * uMicroRot.y + _pUv.y * uMicroRot.x) + uMicroOffset;
      #ifdef USE_MAP
        vMapUv = _pUv;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv = _pUv;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv = _pUv;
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
      : `#ifdef USE_MAP
        vMapUv *= uFaceRepeat;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv *= uFaceRepeat;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv *= uFaceRepeat;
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

    shader.fragmentShader =
      'uniform float uCurHeight;\nuniform float uSideShadeMul;\nuniform vec3 uGradBottom;\nuniform vec3 uGradTop;\nuniform vec3 uAccentCol;\nuniform float uSideMul;\nuniform sampler2D uMicroTex;\nuniform float uMicroStrength;\nuniform vec2 uMicroOffset;\nuniform vec2 uMicroRot;\nuniform vec3 uPhotoTint;\nuniform float uPhotoBrightness;\nuniform float uPhotoHueRad;\nuniform float uRoughMul;\nuniform float uRoughOffset;\nuniform float uApplyAO;\nvarying float vLocalY;\nvarying vec2 vBaseUv;\nvarying vec2 vMicroUv;\nvarying vec3 vGlassNormal;\nvarying vec3 vGlassViewPos;\n' +
      'vec3 pillarHueShift(vec3 col, float angle) {\n  const vec3 k = vec3(0.577350269, 0.577350269, 0.577350269);\n  float cosAngle = cos(angle);\n  return max(vec3(0.0), col * cosAngle + cross(k, col) * sin(angle) + k * dot(k, col) * (1.0 - cosAngle));\n}\n' +
      shader.fragmentShader;

    if (isPhotoPbr) {
      let photoPostMap = `
      // Deterministic per-pillar slight hue shift and ±8% brightness variation
      ${
        desaturatePhoto
          ? `float _pLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      float _pNorm = clamp(_pLum * 1.38 + 0.14, 0.12, 1.0);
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
      `;
      if (hasTopBand) {
        photoPostMap += `
      float distFromTopW = (0.5 - vLocalY) * max(0.5, uCurHeight);
      float bandH = min(0.62, max(0.22, uCurHeight * 0.14));
      float seamLine = smoothstep(bandH - 0.04, bandH, distFromTopW) * (1.0 - smoothstep(bandH, bandH + 0.05, distFromTopW));
      float inBand = 1.0 - smoothstep(bandH - 0.025, bandH + 0.025, distFromTopW);
      vec3 bandCol = uAccentCol * uSideMul * uSideShadeMul;
      diffuseColor.rgb = mix(diffuseColor.rgb, bandCol, inBand * 0.85);
      diffuseColor.rgb *= (1.0 - seamLine * 0.52);
      `;
      }
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>\n${photoPostMap}`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * uRoughMul + uRoughOffset, 0.04, 1.0);`
      );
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
        `#include <color_fragment>\n${colorInjection}`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        if (uMicroStrength > 0.001) {
          roughnessFactor = clamp(roughnessFactor + (mSample.g - 0.5) * 0.11 * uMicroStrength, 0.04, 0.98);
        }`
      );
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

  return { uFaceRepeat, uCurHeight, uSideShadeMul, uPhotoTint };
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
  } = params;

  const microSeed = computePillarMicroSeed(pillarIndex);
  const microStrength =
    quality === 'low' ? 0 : Math.max(0, Math.min(1, microDetail / 100));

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
  const defSupportsAccent = PILLAR_STYLE_MAP[styleId]?.supportsAccent ?? false;
  const desaturatePhoto = isPhotoPbr && defSupportsAccent;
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
  const sharedNorm = pool.surfaceSet.normalMap;
  const sharedRough = pool.surfaceSet.roughnessMap;
  const sharedEmissive = pool.surfaceSet.emissiveMap;
  const sharedRoofTex = pool.topCapTex;
  const photoMeta = poolPhotoMap.get(pool);
  const activeAoTex = photoMeta?.includeAo ? photoMeta.entry?.aoTex ?? null : null;

  // When shader desaturates + multiplies photo color map, keep mat.color white so it doesn't double-multiply
  const frontMatColor =
    isTwoTone || desaturatePhoto ? new THREE.Color('#ffffff') : effectiveTopColor.clone();
  const sideMatColor =
    isTwoTone
      ? new THREE.Color('#ffffff')
      : desaturatePhoto
        ? new THREE.Color('#ffffff')
        : effectiveTopColor.clone().multiplyScalar(sideScale);

  const frontMat = new THREE.MeshPhysicalMaterial({
    color: frontMatColor,
    map: sharedMap,
    normalMap: sharedNorm,
    normalScale: new THREE.Vector2(spec.normalScale, spec.normalScale),
    roughnessMap: sharedRough,
    ...(activeAoTex ? { aoMap: activeAoTex, aoMapIntensity: 0.85 } : {}),
    metalness: spec.metalness,
    roughness: spec.roughness,
    clearcoat: spec.clearcoat,
    clearcoatRoughness: spec.clearcoatRoughness,
    envMapIntensity: spec.envMapIntensity,
    transparent: spec.transparent,
    opacity: spec.opacity,
    depthWrite: true,
    ...(sharedEmissive
      ? {
          emissive: accentColor.clone(),
          emissiveMap: sharedEmissive,
          emissiveIntensity: spec.emissiveIntensity,
        }
      : spec.emissiveHex
        ? { emissive: new THREE.Color(spec.emissiveHex), emissiveIntensity: spec.emissiveIntensity }
        : {}),
  });

  const sideEnvIntensity =
    spec.envMapIntensity === 0
      ? 0
      : styleId === 'polishedMetal' || styleId === 'brushedSteel'
        ? spec.envMapIntensity * 0.78
        : spec.envMapIntensity * 0.68;

  const sideMat = new THREE.MeshPhysicalMaterial({
    color: sideMatColor,
    map: sharedMap,
    normalMap: sharedNorm,
    normalScale: new THREE.Vector2(spec.normalScale, spec.normalScale),
    roughnessMap: sharedRough,
    ...(activeAoTex ? { aoMap: activeAoTex, aoMapIntensity: 0.85 } : {}),
    metalness: spec.metalness,
    roughness: isPhotoPbr ? 1.0 : Math.min(0.98, spec.roughness + 0.05),
    clearcoat: spec.clearcoat * 0.85,
    clearcoatRoughness: Math.min(0.95, spec.clearcoatRoughness + 0.05),
    envMapIntensity: sideEnvIntensity,
    transparent: spec.transparent,
    opacity: spec.opacity,
    depthWrite: true,
    ...(sharedEmissive
      ? {
          emissive: accentColor.clone(),
          emissiveMap: sharedEmissive,
          emissiveIntensity: spec.emissiveIntensity * 0.78,
        }
      : spec.emissiveHex
        ? {
            emissive: new THREE.Color(spec.emissiveHex),
            emissiveIntensity: spec.emissiveIntensity * 0.65,
          }
        : {}),
  });

  const roofColor = desaturatePhoto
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
    map: sharedRoofTex,
    ...(isPhotoPbr
      ? {
          normalMap: sharedNorm,
          normalScale: new THREE.Vector2(spec.normalScale * 0.75, spec.normalScale * 0.75),
          roughnessMap: sharedRough,
          ...(activeAoTex ? { aoMap: activeAoTex, aoMapIntensity: 0.8 } : {}),
        }
      : {}),
    metalness: spec.metalness,
    roughness: spec.roughness,
    clearcoat: spec.clearcoat,
    clearcoatRoughness: spec.clearcoatRoughness,
    envMapIntensity: roofEnvIntensity,
    transparent: spec.transparent,
    opacity: spec.opacity,
    depthWrite: true,
  });

  const bevelColor = desaturatePhoto
    ? new THREE.Color('#ffffff')
    : styleId === 'neonGrid'
      ? accentColor.clone().multiplyScalar(0.85)
      : effectiveTopColor.clone().multiplyScalar(0.94);

  const bevelMat = new THREE.MeshPhysicalMaterial({
    color: bevelColor,
    map: sharedMap,
    normalMap: sharedNorm,
    normalScale: new THREE.Vector2(spec.normalScale * 0.7, spec.normalScale * 0.7),
    roughnessMap: sharedRough,
    ...(activeAoTex ? { aoMap: activeAoTex, aoMapIntensity: 0.85 } : {}),
    metalness: styleId === 'neonGrid' ? Math.max(0.35, spec.metalness) : spec.metalness,
    roughness: isPhotoPbr ? 1.0 : Math.max(0.06, spec.roughness - 0.03),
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
  });
  const sideUniforms = configureWorldScalePillarMaterial({
    mat: sideMat,
    styleId,
    isRoof: false,
    isTwoTone,
    bottomColor: effectiveBottomColor,
    topColor: effectiveTopColor,
    accentColor,
    sideScale,
    brushedTopBand: spec.brushedTopBand,
    microDetailTex: pool.microDetailTex,
    microStrength,
    microSeed,
    worldSpaceUv,
    isPhotoPbr,
    desaturatePhoto,
    userRoughnessOffset: roughnessOffset,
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
  });
  const bevelUniforms = configureWorldScalePillarMaterial({
    mat: bevelMat,
    styleId,
    isRoof: false,
    isTwoTone,
    bottomColor: effectiveBottomColor,
    topColor: effectiveTopColor,
    accentColor,
    sideScale: 0.94,
    brushedTopBand: spec.brushedTopBand,
    microDetailTex: pool.microDetailTex,
    microStrength,
    microSeed,
    worldSpaceUv,
    isPhotoPbr,
    desaturatePhoto,
    userRoughnessOffset: roughnessOffset,
  });

  // Subscribe to async AO map arrival (skipped on Low tier)
  let onPhotoAoReady: (() => void) | null = null;
  if (photoMeta?.includeAo && photoMeta.entry && !activeAoTex) {
    onPhotoAoReady = () => {
      const ao = photoMeta.entry?.aoTex;
      if (!ao) return;
      for (const m of [frontMat, sideMat, roofMat, bevelMat]) {
        if (m.aoMap !== ao) {
          m.aoMap = ao;
          m.aoMapIntensity = m === roofMat ? 0.8 : 0.85;
          m.needsUpdate = true;
        }
      }
      if (photoMeta.entry && onPhotoAoReady) {
        photoMeta.entry.listeners.delete(onPhotoAoReady);
      }
    };
    photoMeta.entry.listeners.add(onPhotoAoReady);
  }

  const tileWorldSpan = spec.tileWorldSpan;

  const updateRepeat = (width: number, depth: number, height: number, chamfer: number) => {
    const frontW = Math.max(0.4, width - chamfer * 2);
    const sideD = Math.max(0.4, depth - chamfer * 2);
    const bevelW = Math.max(0.08, Math.SQRT2 * chamfer);

    const repFX = Math.max(0.35, frontW / tileWorldSpan);
    const repSX = Math.max(0.35, sideD / tileWorldSpan);
    const repBX = Math.max(0.06, bevelW / tileWorldSpan);
    const repY = worldSpaceUv ? 1 / tileWorldSpan : Math.max(0.25, height / tileWorldSpan);

    frontUniforms.uFaceRepeat.value.set(repFX, repY);
    frontUniforms.uCurHeight.value = height;

    sideUniforms.uFaceRepeat.value.set(repSX, repY);
    sideUniforms.uCurHeight.value = height;

    bevelUniforms.uFaceRepeat.value.set(repBX, repY);
    bevelUniforms.uCurHeight.value = height;

    if (styleId === 'moneyStack') {
      roofUniforms.uFaceRepeat.value.set(1, 1);
    } else {
      roofUniforms.uFaceRepeat.value.set(
        Math.max(0.35, frontW / tileWorldSpan),
        Math.max(0.35, sideD / tileWorldSpan)
      );
    }
    roofUniforms.uCurHeight.value = height;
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
    styleId === 'neonGrid' ||
    styleId === 'frostedGlass';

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

  return {
    frontMat,
    sideMat,
    roofMat,
    bevelMat,
    materialsArray: [sideMat, sideMat, roofMat, roofMat, frontMat, sideMat, bevelMat],
    clonedFrontMaps: [],
    clonedSideMaps: [],
    clonedRoofMaps: [],
    tileWorldSpan,
    needsOpaqueBackingForPanel: styleId === 'frostedGlass' || styleId === 'neonGrid',
    updateRepeat,
    setSideDarknessMultiplier,
    setBloomExtractMode,
    dispose: () => {
      if (photoMeta?.entry && onPhotoAoReady) {
        photoMeta.entry.listeners.delete(onPhotoAoReady);
      }
      frontMat.dispose();
      sideMat.dispose();
      roofMat.dispose();
      bevelMat.dispose();
    },
  };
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
