import * as THREE from 'three';
import type { RankingItem, ThemeId, VideoTemplateConfig } from '../types/template';
import { computeDownscaledDimensions, MAX_CACHED_IMAGE_DIMENSION } from './performance';
import { computeVideoCoverContainRect } from './pillarVideo';
import {
  DEFAULT_FLAG_ASPECT_RATIO,
  getLogoCardAspectRatio,
  getLogoCategory,
  isFlagImageUrl,
  isFlagPanelEntry,
  isLogoImageUrl,
  prepareLoadedFlagImage,
} from './flagUtils';
import { wrapLabelNameLines } from './pillarLabels';

let sharedScratchCanvas: HTMLCanvasElement | null = null;

export function getSharedScratchCanvas(width: number, height: number): HTMLCanvasElement {
  if (!sharedScratchCanvas) {
    sharedScratchCanvas = document.createElement('canvas');
  }
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (sharedScratchCanvas.width !== w) sharedScratchCanvas.width = w;
  if (sharedScratchCanvas.height !== h) sharedScratchCanvas.height = h;
  return sharedScratchCanvas;
}

const downscaledImageCache = new WeakMap<HTMLImageElement, HTMLCanvasElement>();

export function getDownscaledImageSource(
  img: HTMLImageElement,
  maxDim = MAX_CACHED_IMAGE_DIMENSION
): HTMLImageElement | HTMLCanvasElement {
  if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    return img;
  }
  const sized = computeDownscaledDimensions(img.naturalWidth, img.naturalHeight, maxDim);
  if (!sized.downscaled) {
    return img;
  }
  const cached = downscaledImageCache.get(img);
  if (cached && cached.width === sized.width && cached.height === sized.height) {
    return cached;
  }
  const canvas = document.createElement('canvas');
  canvas.width = sized.width;
  canvas.height = sized.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, sized.width, sized.height);
    downscaledImageCache.set(img, canvas);
    return canvas;
  }
  return img;
}

export const STUDIO_FONT =
  '"Plus Jakarta Sans", "Noto Sans Thai", "Sarabun", "Tahoma", system-ui, -apple-system, sans-serif';
export const BOLD_TILES_FONT =
  '"Montserrat", "Plus Jakarta Sans", "Noto Sans Thai", "Sarabun", "Tahoma", system-ui, -apple-system, sans-serif';

export interface ThemePalette {
  skyColor: string;
  fogColor: string;
  floorLight: string;
  floorDark: string;
  pillarTopColor: string;
  plinthColor: string;
  valueFillTop: string;
  valueFillMid: string;
  valueFillBot: string;
  watermarkDarkText: boolean;
  metalness: number;
  roughness: number;
}

export const THEME_PALETTES: Record<ThemeId, ThemePalette> = {
  boldTiles: {
    skyColor: '#2d82ea',
    fogColor: '#c9e3fc',
    floorLight: '#d3dfec',
    floorDark: '#b4c5d8',
    pillarTopColor: '#e2e8f0',
    plinthColor: '#1e293b',
    valueFillTop: '#fff3a1',
    valueFillMid: '#ffd21f',
    valueFillBot: '#f59e0b',
    watermarkDarkText: false,
    metalness: 0.35,
    roughness: 0.3,
  },
  cash: {
    skyColor: '#1f66be',
    fogColor: '#8ec2f0',
    floorLight: '#d8f1ff',
    floorDark: '#a6daf8',
    pillarTopColor: '#cbd5e1',
    plinthColor: '#273244',
    valueFillTop: '#bbf7d0',
    valueFillMid: '#22c55e',
    valueFillBot: '#15803d',
    watermarkDarkText: false,
    metalness: 0.08,
    roughness: 0.62,
  },
  mosaic: {
    skyColor: '#1d68c4',
    fogColor: '#8ec2f0',
    floorLight: '#e2e8f0',
    floorDark: '#cbd5e1',
    pillarTopColor: '#f8fafc',
    plinthColor: '#0f172a',
    valueFillTop: '#fef08a',
    valueFillMid: '#facc15',
    valueFillBot: '#ea580c',
    watermarkDarkText: false,
    metalness: 0.25,
    roughness: 0.35,
  },
  marble: {
    skyColor: '#216ec7',
    fogColor: '#9bc8ef',
    floorLight: '#f1f5f9',
    floorDark: '#e2e8f0',
    pillarTopColor: '#e2e8f0',
    plinthColor: '#1e293b',
    valueFillTop: '#fef3c7',
    valueFillMid: '#f59e0b',
    valueFillBot: '#92400e',
    watermarkDarkText: false,
    metalness: 0.12,
    roughness: 0.45,
  },
  trophy: {
    skyColor: '#1e65bd',
    fogColor: '#8ec2f0',
    floorLight: '#e2e8f0',
    floorDark: '#cbd5e1',
    pillarTopColor: '#eab308',
    plinthColor: '#0f172a',
    valueFillTop: '#fef9c3',
    valueFillMid: '#facc15',
    valueFillBot: '#ca8a04',
    watermarkDarkText: false,
    metalness: 0.42,
    roughness: 0.28,
  },
  skyscraper: {
    skyColor: '#1a5cb5',
    fogColor: '#89beee',
    floorLight: '#e2e8f0',
    floorDark: '#cbd5e1',
    pillarTopColor: '#38bdf8',
    plinthColor: '#1e293b',
    valueFillTop: '#ffffff',
    valueFillMid: '#bae6fd',
    valueFillBot: '#0284c7',
    watermarkDarkText: false,
    metalness: 0.35,
    roughness: 0.25,
  },
  cyber: {
    skyColor: '#070c1a',
    fogColor: '#141c3a',
    floorLight: '#1e293b',
    floorDark: '#0f172a',
    pillarTopColor: '#22d3ee',
    plinthColor: '#09090b',
    valueFillTop: '#a5f3fc',
    valueFillMid: '#22d3ee',
    valueFillBot: '#0284c7',
    watermarkDarkText: false,
    metalness: 0.45,
    roughness: 0.3,
  },
  gold: {
    skyColor: '#1e5094',
    fogColor: '#9fbde0',
    floorLight: '#292524',
    floorDark: '#1c1917',
    pillarTopColor: '#fbbf24',
    plinthColor: '#18181b',
    valueFillTop: '#fef9c3',
    valueFillMid: '#facc15',
    valueFillBot: '#b45309',
    watermarkDarkText: false,
    metalness: 0.72,
    roughness: 0.22,
  },
};

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 14, g: 165, b: 233 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function createNormalMapFromHeightCanvas(
  heightCanvas: HTMLCanvasElement,
  strength = 2.6,
  repeatCount = 1,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d', { willReadFrequently: true })!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const nCanvas = document.createElement('canvas');
  nCanvas.width = w;
  nCanvas.height = h;
  const nCtx = nCanvas.getContext('2d')!;
  const out = nCtx.createImageData(w, h);
  const dst = out.data;

  const inv255 = 1 / 255;
  const sStrength = strength * inv255;
  for (let y = 0; y < h; y++) {
    const yPrev = (y === 0 ? h - 1 : y - 1) * w;
    const yCurr = y * w;
    const yNext = (y === h - 1 ? 0 : y + 1) * w;
    for (let x = 0; x < w; x++) {
      const xPrev = x === 0 ? w - 1 : x - 1;
      const xNext = x === w - 1 ? 0 : x + 1;

      const tl = src[(yPrev + xPrev) << 2];
      const t = src[(yPrev + x) << 2];
      const tr = src[(yPrev + xNext) << 2];
      const l = src[(yCurr + xPrev) << 2];
      const r = src[(yCurr + xNext) << 2];
      const bl = src[(yNext + xPrev) << 2];
      const b = src[(yNext + x) << 2];
      const br = src[(yNext + xNext) << 2];

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      const nx = -dX * sStrength;
      const ny = dY * sStrength;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + 1.0);

      const idx = (yCurr + x) << 2;
      dst[idx] = ((nx * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      dst[idx + 1] = ((ny * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      dst[idx + 2] = ((invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      dst[idx + 3] = 255;
    }
  }
  nCtx.putImageData(out, 0, 0);

  const tex = new THREE.CanvasTexture(nCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (repeatCount !== 1) tex.repeat.set(repeatCount, repeatCount);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export interface ThemeSurfaceSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

export function createThemePillarTextures(
  theme: ThemeId,
  maxAnisotropy = 4,
  accentHex = '#0ea5e9',
  textureSize = 1024
): ThemeSurfaceSet {
  const size = textureSize <= 512 ? 512 : 1024;
  const aniso = Math.min(4, Math.max(1, maxAnisotropy));
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 512;
  const rCtx = rCanvas.getContext('2d')!;

  let eCanvas: HTMLCanvasElement | null = null;

  // Base neutral roughness
  rCtx.fillStyle = '#b8b8b8';
  rCtx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  if (theme === 'cash') {
    // Cool steel-slate AO crevices between crisp RealData-style stacked $100 bundles
    ctx.fillStyle = '#212b38';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#141414';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#eaeaea';
    rCtx.fillRect(0, 0, 512, 512);

    const cols = 6;
    const rows = 12;
    const w = size / cols;
    const h = size / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * w;
        const y = r * h;
        const jitter = (hash2D(c, r) - 0.5) * 4;
        const stackShift = (hash2D(c + 11, r * 3 + 7) - 0.5) * 3.5;
        const bx = x + 4 + stackShift;
        const by = y + 4;
        const bw = w - 8;
        const bh = h - 8;

        // Crisp cool-silver / warm-taupe cotton banknote stack contrast with micro-AO
        const baseGrad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
        const tone = hash2D(c * 7 + 3, r * 11 + 5);
        if (tone < 0.34) {
          baseGrad.addColorStop(0, '#c7c1ae');
          baseGrad.addColorStop(0.5, '#d6d0bd');
          baseGrad.addColorStop(1, '#9c9785');
        } else if (tone < 0.68) {
          baseGrad.addColorStop(0, '#aeb9c4');
          baseGrad.addColorStop(0.5, '#c4cfd9');
          baseGrad.addColorStop(1, '#8493a1');
        } else {
          baseGrad.addColorStop(0, '#bbc2b6');
          baseGrad.addColorStop(0.5, '#ced4c8');
          baseGrad.addColorStop(1, '#919a8d');
        }
        ctx.fillStyle = baseGrad;
        ctx.fillRect(bx, by, bw, bh);

        // Beveled heightfield for crisp tangent-space normal edges
        bCtx.fillStyle = '#909090';
        bCtx.fillRect(bx, by, bw, bh);
        bCtx.fillStyle = '#d4d4d4';
        bCtx.fillRect(bx + 3, by + 3, bw - 6, bh - 6);
        rCtx.fillStyle = '#d8d8d8';
        rCtx.fillRect((bx / size) * 512, (by / size) * 512, (bw / size) * 512, (bh / size) * 512);

        // Crisp high-contrast sheet strata across each bundle
        const sheetCount = 10;
        for (let s = 0; s < sheetCount; s++) {
          const sy = by + 3 + (s / sheetCount) * (bh - 6);
          const isDark = s % 2 === 0;
          ctx.fillStyle = isDark ? 'rgba(24, 34, 48, 0.46)' : 'rgba(255, 252, 240, 0.42)';
          ctx.fillRect(bx + 2, sy, bw - 4, 2.0);
          bCtx.fillStyle = isDark ? '#545454' : '#f0f0f0';
          bCtx.fillRect(bx + 2, sy, bw - 4, 1.8);
        }

        // Top bevel highlight & deep AO contact shadow beneath each bundle
        ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.fillRect(bx + 1, by, bw - 2, 2.5);
        ctx.fillStyle = 'rgba(10, 16, 26, 0.78)';
        ctx.fillRect(bx + 1, by + bh - 4, bw - 2, 4);

        // Side bevel AO shadows for crisp column separation
        ctx.fillStyle = 'rgba(12, 18, 28, 0.36)';
        ctx.fillRect(bx, by, 5, bh);
        ctx.fillRect(bx + bw - 5, by, 5, bh);

        // Crisp ivory & gold $10,000 vertical currency strap
        const strapX = bx + bw * 0.42 + jitter * 0.75;
        const strapW = 24;
        const strapGrad = ctx.createLinearGradient(strapX, by, strapX + strapW, by);
        strapGrad.addColorStop(0, '#ded6b8');
        strapGrad.addColorStop(0.5, '#fcfaf2');
        strapGrad.addColorStop(1, '#d6cda8');
        ctx.fillStyle = strapGrad;
        ctx.fillRect(strapX, by, strapW, bh);

        ctx.fillStyle = '#d97706';
        ctx.fillRect(strapX, by, 4, bh);
        ctx.fillRect(strapX + strapW - 4, by, 4, bh);
        ctx.fillStyle = 'rgba(120, 53, 15, 0.55)';
        ctx.fillRect(strapX + strapW * 0.4, by + 5, strapW * 0.2, bh - 10);

        bCtx.fillStyle = '#fcfcfc';
        bCtx.fillRect(strapX, by, strapW, bh);
        rCtx.fillStyle = '#484848';
        rCtx.fillRect((strapX / size) * 512, (by / size) * 512, (strapW / size) * 512, (bh / size) * 512);
      }
    }
  } else if (theme === 'mosaic') {
    const { r, g, b } = hexToRgb(accentHex);
    ctx.fillStyle = `rgb(${Math.round(r * 0.18)}, ${Math.round(g * 0.18)}, ${Math.round(b * 0.18)})`;
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#242424';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#d8d8d8';
    rCtx.fillRect(0, 0, 512, 512);

    const cols = 8;
    const rows = 12;
    const w = size / cols;
    const h = size / rows;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const seed = hash2D(col * 3 + 1, row * 5 + 2);
        const bright = seed < 0.25 ? 1.18 : seed < 0.7 ? 0.88 : 0.52;
        const pr = Math.min(255, Math.round(r * bright + (seed < 0.2 ? 60 : 0)));
        const pg = Math.min(255, Math.round(g * bright + (seed < 0.2 ? 60 : 0)));
        const pb = Math.min(255, Math.round(b * bright + (seed < 0.2 ? 60 : 0)));
        const tx = col * w + 6;
        const ty = row * h + 6;
        const tw = w - 12;
        const th = h - 12;

        const tg = ctx.createLinearGradient(tx, ty, tx + tw, ty + th);
        tg.addColorStop(0, `rgb(${Math.min(255, pr + 26)}, ${Math.min(255, pg + 26)}, ${Math.min(255, pb + 26)})`);
        tg.addColorStop(1, `rgb(${Math.round(pr * 0.72)}, ${Math.round(pg * 0.72)}, ${Math.round(pb * 0.72)})`);
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.roundRect(tx, ty, tw, th, 10);
        ctx.fill();

        // Glassy highlight corner
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.beginPath();
        ctx.roundRect(tx + 8, ty + 6, tw - 16, 10, 4);
        ctx.fill();

        bCtx.fillStyle = '#e0e0e0';
        bCtx.beginPath();
        bCtx.roundRect(tx, ty, tw, th, 10);
        bCtx.fill();

        rCtx.fillStyle = '#383838';
        rCtx.fillRect((tx / size) * 512, (ty / size) * 512, (tw / size) * 512, (th / size) * 512);
      }
    }
  } else if (theme === 'marble') {
    ctx.fillStyle = '#8b8378';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#303030';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#c0c0c0';
    rCtx.fillRect(0, 0, 512, 512);

    const cols = 2;
    const rows = 6;
    const w = size / cols;
    const h = size / rows;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const bx = col * w + 5;
        const by = row * h + 5;
        const bw = w - 10;
        const bh = h - 10;
        const grad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
        const alt = (row + col) % 2 === 0;
        grad.addColorStop(0, alt ? '#ebe4d8' : '#dfd5c3');
        grad.addColorStop(0.5, alt ? '#dfd7c8' : '#d2c7b3');
        grad.addColorStop(1, alt ? '#cfc4b1' : '#c4b8a2');
        ctx.fillStyle = grad;
        ctx.fillRect(bx, by, bw, bh);

        bCtx.fillStyle = '#d4d4d4';
        bCtx.fillRect(bx, by, bw, bh);
        rCtx.fillStyle = '#525252';
        rCtx.fillRect((bx / size) * 512, (by / size) * 512, (bw / size) * 512, (bh / size) * 512);
      }
    }
    // Organic calcite & grey mineral veining
    for (let v = 0; v < 48; v++) {
      ctx.strokeStyle = v % 3 === 0 ? 'rgba(168, 134, 82, 0.24)' : 'rgba(82, 76, 68, 0.28)';
      ctx.lineWidth = 1.5 + (v % 3);
      ctx.beginPath();
      const sy = (v * 53) % size;
      ctx.moveTo(0, sy);
      ctx.bezierCurveTo(
        280,
        sy + Math.sin(v) * 90,
        680,
        sy - Math.cos(v) * 85,
        size,
        (sy + 48) % size
      );
      ctx.stroke();
    }
  } else if (theme === 'trophy') {
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, '#090e1a');
    grad.addColorStop(0.5, '#1e293b');
    grad.addColorStop(1, '#090e1a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#707070';
    rCtx.fillRect(0, 0, 512, 512);

    // Fluted architectural columns + brushed gold vertical ribs
    const cols = 10;
    const w = size / cols;
    for (let c = 0; c < cols; c++) {
      const flute = ctx.createLinearGradient(c * w, 0, c * w + w, 0);
      flute.addColorStop(0, 'rgba(0,0,0,0.45)');
      flute.addColorStop(0.5, 'rgba(255,255,255,0.08)');
      flute.addColorStop(1, 'rgba(0,0,0,0.45)');
      ctx.fillStyle = flute;
      ctx.fillRect(c * w, 0, w, size);

      const bFlute = bCtx.createLinearGradient(c * w, 0, c * w + w, 0);
      bFlute.addColorStop(0, '#404040');
      bFlute.addColorStop(0.5, '#d8d8d8');
      bFlute.addColorStop(1, '#404040');
      bCtx.fillStyle = bFlute;
      bCtx.fillRect(c * w, 0, w, size);
    }
    // Gold edge inlays
    const goldGrad = ctx.createLinearGradient(0, 0, 0, size);
    goldGrad.addColorStop(0, '#facc15');
    goldGrad.addColorStop(0.5, '#ca8a04');
    goldGrad.addColorStop(1, '#fef08a');
    ctx.fillStyle = goldGrad;
    ctx.fillRect(26, 0, 22, size);
    ctx.fillRect(size - 48, 0, 22, size);
    rCtx.fillStyle = '#303030';
    rCtx.fillRect(13, 0, 11, 512);
    rCtx.fillRect(488, 0, 11, 512);
    for (let y = 0; y < size; y += 128) {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.fillRect(0, y, size, 5);
      bCtx.fillStyle = '#202020';
      bCtx.fillRect(0, y, size, 6);
    }
  } else if (theme === 'skyscraper') {
    // Smooth, architectural reflective curtain-wall glass with large clean bays, thin brushed-metal frames & rare warm lit rooms
    ctx.fillStyle = '#4c5969';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#dcdcdc';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#5c5c5c'; // Thin brushed-metal mullions (~0.36 roughness)
    rCtx.fillRect(0, 0, 512, 512);

    eCanvas = document.createElement('canvas');
    eCanvas.width = 512;
    eCanvas.height = 512;
    const eCtx = eCanvas.getContext('2d')!;
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, 512, 512);

    // Subtle hairline brushed aluminum grain along frames
    for (let my = 0; my < size; my += 4) {
      ctx.fillStyle = my % 8 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.06)';
      ctx.fillRect(0, my, size, 1.5);
    }

    const cols = 4;
    const rows = 6;
    const w = size / cols;
    const h = size / rows;
    for (let r = 0; r < rows; r++) {
      // Thin dark-anodized & brushed aluminum transom line
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, r * h, size, 5);
      ctx.fillStyle = '#8b9cb0';
      ctx.fillRect(0, r * h + 1, size, 1.5);

      for (let c = 0; c < cols; c++) {
        const px = c * w + 3.5;
        const py = r * h + 4.5;
        const pw = w - 7;
        const ph = h - 7.5;
        const h1 = hash2D(c * 19 + 5, r * 29 + 13);
        const h2 = hash2D(c * 37 + 9, r * 17 + 7);
        const isWarmLit = h1 > 0.905 && h2 > 0.18;

        const g = ctx.createLinearGradient(px, py, px, py + ph);
        if (isWarmLit) {
          const warmTone = h2 > 0.62 ? '#ffe099' : '#ffefbf';
          g.addColorStop(0, warmTone);
          g.addColorStop(0.6, '#d9953b');
          g.addColorStop(1, '#313d4d');
        } else {
          // Deep, silky low-tint architectural curtain-wall glass so HDRI sky & clouds reflect cleanly
          const tintShift = Math.round((h2 - 0.5) * 14);
          const topR = Math.max(12, Math.min(48, 22 + tintShift));
          const topG = Math.max(36, Math.min(92, 54 + tintShift));
          const topB = Math.max(66, Math.min(138, 92 + tintShift));
          const botR = Math.max(5, Math.min(22, 8 + Math.round(tintShift * 0.35)));
          const botG = Math.max(16, Math.min(46, 24 + Math.round(tintShift * 0.4)));
          const botB = Math.max(32, Math.min(78, 46 + Math.round(tintShift * 0.5)));
          g.addColorStop(0, `rgb(${topR}, ${topG}, ${topB})`);
          g.addColorStop(0.58, `rgb(${Math.round((topR + botR) * 0.45)}, ${Math.round((topG + botG) * 0.52)}, ${Math.round((topB + botB) * 0.58)})`);
          g.addColorStop(1, `rgb(${botR}, ${botG}, ${botB})`);
        }
        ctx.fillStyle = g;
        ctx.fillRect(px, py, pw, ph);

        // Micro specular bevel catch along upper-left aluminum glazing bead
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(px, py, pw, 1.5);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(px, py, 1.5, ph);

        // Clean recessed glass plane relative to thin brushed-metal mullion
        bCtx.fillStyle = '#404040';
        bCtx.fillRect(px, py, pw, ph);
        // Ultra-smooth glass roughness (0.035..0.068) for mirror-crisp HDRI sky & cloud reflections
        const paneRoughHex = Math.round(9 + h2 * 8)
          .toString(16)
          .padStart(2, '0');
        rCtx.fillStyle = `#${paneRoughHex}${paneRoughHex}${paneRoughHex}`;
        rCtx.fillRect((px / size) * 512, (py / size) * 512, (pw / size) * 512, (ph / size) * 512);

        if (isWarmLit) {
          const ex = (px / size) * 512;
          const ey = (py / size) * 512;
          const ew = (pw / size) * 512;
          const eh = (ph / size) * 512;
          const eGrad = eCtx.createLinearGradient(ex, ey, ex, ey + eh);
          eGrad.addColorStop(0, '#ffe6ab');
          eGrad.addColorStop(0.65, '#f5aa38');
          eGrad.addColorStop(1, '#543510');
          eCtx.fillStyle = eGrad;
          eCtx.fillRect(ex + 2, ey + 2, Math.max(1, ew - 4), Math.max(1, eh - 4));
        }
      }
    }
  } else if (theme === 'cyber') {
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#606060';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#757575';
    rCtx.fillRect(0, 0, 512, 512);

    eCanvas = document.createElement('canvas');
    eCanvas.width = 512;
    eCanvas.height = 512;
    const eCtx = eCanvas.getContext('2d')!;
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, 512, 512);

    // Armored tech plates + glowing cyan trace lines
    for (let y = 0; y < size; y += 128) {
      for (let x = 0; x < size; x += 128) {
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 6;
        ctx.strokeRect(x + 6, y + 6, 116, 116);
        bCtx.fillStyle = '#b8b8b8';
        bCtx.fillRect(x + 8, y + 8, 112, 112);

        if (hash2D(x, y) > 0.45) {
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(x + 18, y + 64);
          ctx.lineTo(x + 56, y + 64);
          ctx.lineTo(x + 76, y + 32);
          ctx.lineTo(x + 110, y + 32);
          ctx.stroke();

          eCtx.strokeStyle = '#22d3ee';
          eCtx.lineWidth = 3;
          eCtx.beginPath();
          eCtx.moveTo((x + 18) / 2, (y + 64) / 2);
          eCtx.lineTo((x + 56) / 2, (y + 64) / 2);
          eCtx.lineTo((x + 76) / 2, (y + 32) / 2);
          eCtx.lineTo((x + 110) / 2, (y + 32) / 2);
          eCtx.stroke();
        }
      }
    }
  } else if (theme === 'boldTiles') {
    // Neutral fine 4x4 square architectural ceramic/metal tile grid (tinted per pillar in material.color)
    // Grooves sit strictly on cell seams so cloning with physical dimension repeats keeps tiles 1:1 square
    ctx.fillStyle = '#737d8c';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#1e1e1e';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#e8e8e8';
    rCtx.fillRect(0, 0, 512, 512);

    const gridN = 4;
    const cell = size / gridN; // 256px
    const groove = 4; // Crisp ~1.5% seam width

    for (let r = 0; r < gridN; r++) {
      for (let c = 0; c < gridN; c++) {
        const x = c * cell + groove;
        const y = r * cell + groove;
        const tw = cell - groove * 2;
        const th = cell - groove * 2;

        // Subtle micro-variation (<2.5%) keeps solid pillar color rich & uniform while reading tactile
        const delta = Math.round((hash2D(c + 3, r + 9) - 0.5) * 7);
        const hi = Math.min(255, 252 + delta);
        const mid = Math.min(255, 247 + delta);
        const lo = Math.min(255, 239 + delta);

        const grad = ctx.createLinearGradient(x, y, x + tw, y + th);
        grad.addColorStop(0, `rgb(${hi},${hi},${hi})`);
        grad.addColorStop(0.55, `rgb(${mid},${mid},${mid})`);
        grad.addColorStop(1, `rgb(${lo},${lo},${lo})`);
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, tw, th);

        // Subtle ceramic inner chamfer highlight & bottom-right bevel shadow
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(x, y, tw, 2);
        ctx.fillRect(x, y, 2, th);
        ctx.fillStyle = 'rgba(0,0,0,0.09)';
        ctx.fillRect(x, y + th - 2, tw, 2);
        ctx.fillRect(x + tw - 2, y, 2, th);

        // Smooth normal-map heightfield: sunken dark groove -> bevel shoulder -> crisp flat tile face
        bCtx.fillStyle = '#c8c8c8';
        bCtx.fillRect(x, y, tw, th);
        bCtx.fillStyle = '#ebebeb';
        bCtx.fillRect(x + 4, y + 4, tw - 8, th - 8);

        // Roughness variation: clean polished tile center, slightly rougher matte grout seam
        const rx = (x / size) * 512;
        const ry = (y / size) * 512;
        const rw = (tw / size) * 512;
        const rh = (th / size) * 512;
        rCtx.fillStyle = '#a0a0a0';
        rCtx.fillRect(rx, ry, rw, rh);
      }
    }
  } else {
    // Luxury Gold Bullion Ingot Bricks
    ctx.fillStyle = '#5c3c09';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#242424';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#909090';
    rCtx.fillRect(0, 0, 512, 512);

    const cols = 2;
    const rows = 8;
    const w = size / cols;
    const h = size / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bx = c * w + 8;
        const by = r * h + 8;
        const bw = w - 16;
        const bh = h - 16;
        const g = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
        g.addColorStop(0, '#fef08a');
        g.addColorStop(0.35, '#eab308');
        g.addColorStop(0.75, '#ca8a04');
        g.addColorStop(1, '#fde047');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 12);
        ctx.fill();

        ctx.strokeStyle = 'rgba(113, 63, 18, 0.55)';
        ctx.lineWidth = 4;
        ctx.strokeRect(bx + 18, by + 16, bw - 36, bh - 32);
        ctx.fillStyle = 'rgba(113, 63, 18, 0.65)';
        ctx.font = '900 26px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('999.9 FINE GOLD', bx + bw / 2, by + bh / 2);

        bCtx.fillStyle = '#e5e5e5';
        bCtx.beginPath();
        bCtx.roundRect(bx, by, bw, bh, 12);
        bCtx.fill();
        rCtx.fillStyle = '#323232';
        rCtx.fillRect((bx / size) * 512, (by / size) * 512, (bw / size) * 512, (bh / size) * 512);
      }
    }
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

  const normalMap = createNormalMapFromHeightCanvas(bCanvas, 2.4, 1, aniso);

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

  return { map, bumpMap, normalMap, roughnessMap, emissiveMap };
}

export function createThemePillarTexture(
  theme: ThemeId,
  maxAnisotropy = 4,
  accentHex = '#0ea5e9'
): THREE.CanvasTexture {
  const set = createThemePillarTextures(theme, maxAnisotropy, accentHex);
  set.bumpMap.dispose();
  set.normalMap.dispose();
  set.roughnessMap.dispose();
  set.emissiveMap?.dispose();
  return set.map;
}

export interface BundleSurfaceMaps {
  topMap: THREE.CanvasTexture;
  topBump: THREE.CanvasTexture;
  topNormal: THREE.CanvasTexture;
  topRoughness: THREE.CanvasTexture;
  sideMap: THREE.CanvasTexture;
  sideBump: THREE.CanvasTexture;
  sideNormal: THREE.CanvasTexture;
  applyDollarImage: (img: HTMLImageElement) => void;
}

export function createDollarStrapTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Authentic ABA mustard-yellow & crisp ivory paper bank strap
  const baseGrad = ctx.createLinearGradient(0, 0, 256, 0);
  baseGrad.addColorStop(0, '#ebe3c7');
  baseGrad.addColorStop(0.5, '#fcfaf2');
  baseGrad.addColorStop(1, '#e4dab8');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle paper fibers
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(180, 140, 60, 0.08)' : 'rgba(255,255,255,0.22)';
    ctx.fillRect(hash2D(i, 3) * 256, hash2D(i, 7) * 512, 6, 1.5);
  }

  // Deep mustard gold ABA stripes on both edges
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 34, 512);
  ctx.fillRect(222, 0, 34, 512);
  ctx.fillStyle = '#b45309';
  ctx.fillRect(34, 0, 6, 512);
  ctx.fillRect(216, 0, 6, 512);

  // Crisp $10,000 text running lengthwise on top & front faces
  ctx.save();
  ctx.translate(128, 256);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#78350f';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('$10,000', -132, 0);
  ctx.fillText('$10,000', 132, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBundleSurfaceMaps(
  theme: ThemeId,
  maxAnisotropy = 4,
  dollarImg?: HTMLImageElement
): BundleSurfaceMaps {
  const topCanvas = document.createElement('canvas');
  topCanvas.width = 1024;
  topCanvas.height = 512;
  const ctx = topCanvas.getContext('2d')!;

  const topBumpCanvas = document.createElement('canvas');
  topBumpCanvas.width = 1024;
  topBumpCanvas.height = 512;
  const tbCtx = topBumpCanvas.getContext('2d')!;

  const topRoughCanvas = document.createElement('canvas');
  topRoughCanvas.width = 512;
  topRoughCanvas.height = 256;
  const trCtx = topRoughCanvas.getContext('2d')!;

  tbCtx.fillStyle = '#808080';
  tbCtx.fillRect(0, 0, 1024, 512);
  trCtx.fillStyle = '#cfcfcf';
  trCtx.fillRect(0, 0, 512, 256);

  if (theme === 'cash') {
    // Crisp bright ivory-mint cotton banknote paper matching reference 07 & 12
    const bg = ctx.createLinearGradient(0, 0, 1024, 512);
    bg.addColorStop(0, '#e3e8db');
    bg.addColorStop(0.45, '#eef2e8');
    bg.addColorStop(1, '#d7ded0');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 512);

    // Micro-paper grain + tiny red/blue security fibers
    for (let i = 0; i < 650; i++) {
      const fx = hash2D(i, 1) * 1024;
      const fy = hash2D(i, 2) * 512;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(37,99,235,0.24)' : i % 3 === 1 ? 'rgba(185,28,28,0.22)' : 'rgba(55,65,81,0.08)';
      ctx.fillRect(fx, fy, 4, 1.5);
    }

    // Guilloché engraved outer frame & inner lace scallops
    ctx.strokeStyle = '#182b1e';
    ctx.lineWidth = 12;
    ctx.strokeRect(22, 22, 980, 468);
    ctx.strokeStyle = '#32513a';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(38, 38, 948, 436);

    ctx.strokeStyle = 'rgba(24, 43, 30, 0.42)';
    ctx.lineWidth = 1.5;
    for (let x = 44; x < 980; x += 14) {
      ctx.beginPath();
      ctx.arc(x, 31, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, 481, 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // High-contrast intaglio Franklin portrait oval (readable even downscaled on $1M pallet)
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(362, 290, 158, 178, 0, 0, Math.PI * 2);
    ctx.clip();
    const portBg = ctx.createRadialGradient(352, 245, 18, 362, 290, 175);
    portBg.addColorStop(0, '#eef2e6');
    portBg.addColorStop(0.6, '#b7c2b0');
    portBg.addColorStop(1, '#4b5a4c');
    ctx.fillStyle = portBg;
    ctx.fillRect(195, 100, 340, 380);

    // Coat & lapels (bold dark silhouette)
    ctx.fillStyle = '#141d17';
    ctx.beginPath();
    ctx.ellipse(362, 472, 144, 134, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e7ecdf';
    ctx.beginPath();
    ctx.moveTo(332, 355);
    ctx.lineTo(392, 355);
    ctx.lineTo(362, 438);
    ctx.closePath();
    ctx.fill();

    // Long wavy hair + sculpted high-contrast face
    ctx.fillStyle = '#1d2620';
    ctx.beginPath();
    ctx.ellipse(322, 266, 62, 104, -0.15, 0, Math.PI * 2);
    ctx.ellipse(408, 272, 56, 98, 0.15, 0, Math.PI * 2);
    ctx.fill();
    const faceGrad = ctx.createRadialGradient(354, 230, 10, 366, 246, 78);
    faceGrad.addColorStop(0, '#eef2e4');
    faceGrad.addColorStop(0.65, '#aab6a1');
    faceGrad.addColorStop(1, '#313d34');
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.ellipse(366, 246, 62, 80, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sharp engraved eyes, brows, nose shadow & mouth
    ctx.fillStyle = '#111914';
    ctx.beginPath();
    ctx.ellipse(344, 234, 10, 5.5, 0, 0, Math.PI * 2);
    ctx.ellipse(388, 234, 10, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111914';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(330, 222);
    ctx.lineTo(358, 220);
    ctx.moveTo(376, 220);
    ctx.lineTo(404, 223);
    ctx.moveTo(366, 234);
    ctx.lineTo(361, 263);
    ctx.lineTo(374, 266);
    ctx.moveTo(346, 283);
    ctx.quadraticCurveTo(366, 289, 386, 282);
    ctx.stroke();

    // Intaglio shading lines
    ctx.strokeStyle = 'rgba(15, 23, 18, 0.28)';
    ctx.lineWidth = 1.6;
    for (let y = 128; y < 465; y += 5) {
      ctx.beginPath();
      ctx.moveTo(205, y);
      ctx.quadraticCurveTo(362, y + 6, 520, y);
      ctx.stroke();
    }
    ctx.restore();

    // 3D Blue Security Ribbon Strip with micro-glyphs
    const ribGrad = ctx.createLinearGradient(566, 0, 610, 0);
    ribGrad.addColorStop(0, '#1e40af');
    ribGrad.addColorStop(0.5, '#60a5fa');
    ribGrad.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = ribGrad;
    ctx.fillRect(566, 26, 44, 460);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    for (let y = 58; y < 470; y += 34) {
      ctx.fillText('100', 588, y);
    }
    trCtx.fillStyle = '#323232';
    trCtx.fillRect(283, 13, 22, 230);

    // Copper-gold color-shifting inkwell + Liberty Bell (matching 07_scale10k.png)
    const inkGrad = ctx.createLinearGradient(640, 250, 745, 370);
    inkGrad.addColorStop(0, '#ea580c');
    inkGrad.addColorStop(0.5, '#fbbf24');
    inkGrad.addColorStop(1, '#9a3412');
    ctx.fillStyle = inkGrad;
    ctx.beginPath();
    ctx.roundRect(646, 276, 92, 108, 16);
    ctx.fill();
    ctx.fillStyle = 'rgba(22, 163, 74, 0.72)';
    ctx.beginPath();
    ctx.moveTo(672, 348);
    ctx.lineTo(712, 348);
    ctx.lineTo(702, 300);
    ctx.lineTo(682, 300);
    ctx.closePath();
    ctx.fill();
    trCtx.fillStyle = '#3e3e3e';
    trCtx.fillRect(323, 138, 46, 54);

    // Quill watermark
    ctx.strokeStyle = 'rgba(180, 120, 20, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(615, 195);
    ctx.quadraticCurveTo(730, 135, 865, 118);
    ctx.stroke();

    // Treasury Green Seal with serrated rim
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const rad = i % 2 === 0 ? 50 : 43;
      const px = 774 + Math.cos(a) * rad;
      const py = 248 + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#dcfce7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(774, 248, 30, 0, Math.PI * 2);
    ctx.stroke();

    // Federal Reserve Seal on left
    ctx.strokeStyle = '#16241b';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(166, 240, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#16241b';
    ctx.font = 'bold 28px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('G', 166, 249);

    // Crisp banknote headers, serials & bold 100s
    ctx.textAlign = 'left';
    ctx.fillStyle = '#111f16';
    ctx.font = 'bold 21px Georgia, serif';
    ctx.fillText('FEDERAL RESERVE NOTE', 196, 74);
    ctx.font = 'bold 22px Georgia, serif';
    ctx.fillText('THE UNITED STATES OF AMERICA', 540, 74);

    ctx.fillStyle = '#111f16';
    ctx.font = '900 62px Georgia, serif';
    ctx.fillText('100', 52, 98);
    ctx.fillText('100', 846, 98);
    ctx.fillText('100', 52, 456);

    const cornerGold = ctx.createLinearGradient(830, 392, 960, 458);
    cornerGold.addColorStop(0, '#c2410c');
    cornerGold.addColorStop(0.5, '#f59e0b');
    cornerGold.addColorStop(1, '#7c2d12');
    ctx.fillStyle = cornerGold;
    ctx.font = '900 68px Georgia, serif';
    ctx.fillText('100', 830, 456);

    ctx.fillStyle = '#15803d';
    ctx.font = 'bold 24px monospace';
    ctx.fillText('LG 04727792 *', 76, 138);
    ctx.fillText('LG 04727792 *', 654, 388);
    ctx.fillStyle = '#16241b';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('G7', 76, 168);

    // Note: Keep top banknote clear of baked flat strap when 3D wrapped strap sleeve is mounted,
    // or lightly embossed frame on fallback until real $100 photo loads
    tbCtx.strokeStyle = '#c8c8c8';
    tbCtx.lineWidth = 8;
    tbCtx.strokeRect(22, 22, 980, 468);
  } else if (theme === 'marble') {
    ctx.fillStyle = '#e5ded2';
    ctx.fillRect(0, 0, 1024, 512);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 14;
    ctx.strokeRect(18, 18, 988, 476);
  } else {
    ctx.fillStyle = THEME_PALETTES[theme].pillarTopColor;
    ctx.fillRect(0, 0, 1024, 512);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 14;
    ctx.strokeRect(18, 18, 988, 476);
  }

  // Side texture + bump map (100 stacked crisp cotton-cream banknote sheet edges)
  const sideCanvas = document.createElement('canvas');
  sideCanvas.width = 1024;
  sideCanvas.height = 256;
  const sCtx = sideCanvas.getContext('2d')!;

  const sideBumpCanvas = document.createElement('canvas');
  sideBumpCanvas.width = 1024;
  sideBumpCanvas.height = 256;
  const sbCtx = sideBumpCanvas.getContext('2d')!;

  if (theme === 'cash') {
    sCtx.fillStyle = '#e8e2cc';
    sCtx.fillRect(0, 0, 1024, 256);
    sbCtx.fillStyle = '#808080';
    sbCtx.fillRect(0, 0, 1024, 256);
    for (let y = 0; y < 256; y += 7) {
      const dark = Math.floor(y / 7) % 2 === 0;
      const shade = hash2D(y, 19) * 14;
      sCtx.fillStyle = dark
        ? `rgb(${Math.round(112 + shade)}, ${Math.round(104 + shade)}, ${Math.round(82 + shade)})`
        : `rgb(${Math.round(234 + shade * 0.6)}, ${Math.round(229 + shade * 0.6)}, ${Math.round(208 + shade * 0.6)})`;
      sCtx.fillRect(0, y, 1024, 3.5);
      sbCtx.fillStyle = dark ? '#343434' : '#e4e4e4';
      sbCtx.fillRect(0, y, 1024, 3.5);
    }
    // Soft edge vignette so stacks read cleanly from oblique angles
    const edgeAo = sCtx.createLinearGradient(0, 0, 0, 256);
    edgeAo.addColorStop(0, 'rgba(255,255,255,0.16)');
    edgeAo.addColorStop(0.5, 'rgba(0,0,0,0)');
    edgeAo.addColorStop(1, 'rgba(15,23,42,0.28)');
    sCtx.fillStyle = edgeAo;
    sCtx.fillRect(0, 0, 1024, 256);
  } else {
    sCtx.fillStyle = THEME_PALETTES[theme].pillarTopColor;
    sCtx.fillRect(0, 0, 1024, 256);
    sbCtx.fillStyle = '#909090';
    sbCtx.fillRect(0, 0, 1024, 256);
  }

  const topMap = new THREE.CanvasTexture(topCanvas);
  topMap.colorSpace = THREE.SRGBColorSpace;
  topMap.anisotropy = maxAnisotropy;

  const topBump = new THREE.CanvasTexture(topBumpCanvas);
  topBump.anisotropy = maxAnisotropy;

  const topNormal = createNormalMapFromHeightCanvas(topBumpCanvas, 2.2, 1, maxAnisotropy);

  const topRoughness = new THREE.CanvasTexture(topRoughCanvas);
  topRoughness.anisotropy = maxAnisotropy;

  const sideMap = new THREE.CanvasTexture(sideCanvas);
  sideMap.colorSpace = THREE.SRGBColorSpace;
  sideMap.anisotropy = maxAnisotropy;

  const sideBump = new THREE.CanvasTexture(sideBumpCanvas);
  sideBump.anisotropy = maxAnisotropy;

  const sideNormal = createNormalMapFromHeightCanvas(sideBumpCanvas, 2.4, 1, maxAnisotropy);

  const applyDollarImage = (img: HTMLImageElement) => {
    if (theme !== 'cash' || !img.complete || img.naturalWidth === 0) return;
    ctx.clearRect(0, 0, 1024, 512);
    ctx.drawImage(img, 0, 0, 1024, 512);
    // Subtle corner cotton edge shading for genuine 3D tactile depth
    const edgeShade = ctx.createRadialGradient(512, 256, 240, 512, 256, 620);
    edgeShade.addColorStop(0, 'rgba(255,255,255,0)');
    edgeShade.addColorStop(1, 'rgba(15,23,42,0.12)');
    ctx.fillStyle = edgeShade;
    ctx.fillRect(0, 0, 1024, 512);
    topMap.needsUpdate = true;

    // Fine cotton engraving relief & specular ink contrast
    tbCtx.drawImage(img, 0, 0, 1024, 512);
    tbCtx.globalCompositeOperation = 'saturation';
    tbCtx.fillStyle = 'black';
    tbCtx.fillRect(0, 0, 1024, 512);
    tbCtx.globalCompositeOperation = 'source-over';
    topBump.needsUpdate = true;

    trCtx.fillStyle = '#d4d4d4';
    trCtx.fillRect(0, 0, 512, 256);
    // Security blue ribbon + copper inkwell metallic sheen
    trCtx.fillStyle = '#3c3c3c';
    trCtx.fillRect(264, 10, 22, 236);
    trCtx.fillRect(298, 134, 48, 56);
    topRoughness.needsUpdate = true;
  };

  if (dollarImg && dollarImg.complete && dollarImg.naturalWidth > 0) {
    applyDollarImage(dollarImg);
  }

  return {
    topMap,
    topBump,
    topNormal,
    topRoughness,
    sideMap,
    sideBump,
    sideNormal,
    applyDollarImage,
  };
}

export function createBundleTopTexture(theme: ThemeId, maxAnisotropy = 4): THREE.CanvasTexture {
  const s = createBundleSurfaceMaps(theme, maxAnisotropy);
  s.topBump.dispose();
  s.topNormal.dispose();
  s.topRoughness.dispose();
  s.sideMap.dispose();
  s.sideBump.dispose();
  s.sideNormal.dispose();
  return s.topMap;
}

export function createBundleSideTexture(theme: ThemeId, maxAnisotropy = 4): THREE.CanvasTexture {
  const s = createBundleSurfaceMaps(theme, maxAnisotropy);
  s.topMap.dispose();
  s.topBump.dispose();
  s.topNormal.dispose();
  s.topRoughness.dispose();
  s.sideBump.dispose();
  s.sideNormal.dispose();
  return s.sideMap;
}

export function updateCashPillarTopTexture(
  tex: THREE.CanvasTexture,
  dollarImg?: HTMLImageElement
): void {
  const canvas = tex.image as HTMLCanvasElement | undefined;
  if (!canvas) return;
  const size = canvas.width;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, size, size);
  const cols = 3;
  const rows = 7;
  const bw = size / cols;
  const bh = size / rows;
  const hasRealBill = Boolean(dollarImg && dollarImg.complete && dollarImg.naturalWidth > 0);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * bw + 4;
      const y = r * bh + 4;
      const w = bw - 8;
      const h = bh - 8;
      if (hasRealBill && dollarImg) {
        ctx.drawImage(dollarImg, x, y, w, h);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, w, h);
      } else {
        const bg = ctx.createLinearGradient(x, y, x + w, y + h);
        bg.addColorStop(0, '#e2e6da');
        bg.addColorStop(1, '#c8d1c0');
        ctx.fillStyle = bg;
        ctx.fillRect(x, y, w, h);

        ctx.strokeStyle = '#182b1e';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);

        ctx.fillStyle = '#25352b';
        ctx.beginPath();
        ctx.ellipse(x + w * 0.36, y + h * 0.54, 15, 19, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(x + w * 0.56, y + 6, 8, h - 12);
        ctx.fillStyle = '#15803d';
        ctx.beginPath();
        ctx.arc(x + w * 0.76, y + h * 0.48, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#182b1e';
        ctx.font = '900 13px Georgia, serif';
        ctx.fillText('100', x + 8, y + 18);
        ctx.fillStyle = '#c2410c';
        ctx.fillText('100', x + w - 34, y + h - 8);
      }

      // Authentic mustard-gold & ivory $10,000 currency strap positioned right of Franklin
      const sx = x + w * 0.57;
      ctx.fillStyle = '#f8f5ea';
      ctx.fillRect(sx, y, 15, h);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(sx, y, 2.5, h);
      ctx.fillRect(sx + 12.5, y, 2.5, h);
    }
  }
  tex.needsUpdate = true;
}

export function createPillarTopTexture(
  theme: ThemeId,
  maxAnisotropy = 4,
  accentHex = '#0ea5e9',
  dollarImg?: HTMLImageElement
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;

  if (theme === 'cash') {
    updateCashPillarTopTexture(tex, dollarImg);
  } else if (theme === 'mosaic') {
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, size - 28, size - 28);
  } else if (theme === 'skyscraper') {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 12;
    ctx.strokeRect(18, 18, size - 36, size - 36);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(256, 256, 128, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = `800 120px ${STUDIO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('H', 256, 260);
  } else {
    ctx.fillStyle = THEME_PALETTES[theme].pillarTopColor;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,255,255,0.38)';
    ctx.lineWidth = 14;
    ctx.strokeRect(18, 18, size - 36, size - 36);
  }

  return tex;
}

export function createAnchorPalletSignTexture(largeValue: string, largeLabel: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 256);

  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.roundRect(16, 16, 480, 114, [18, 18, 0, 0]);
  ctx.fill();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.roundRect(16, 130, 480, 108, [0, 0, 18, 18]);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 4;
  ctx.font = `800 52px ${STUDIO_FONT}`;
  ctx.fillText(largeValue.toUpperCase(), 256, 76, 445);
  ctx.font = `800 42px ${STUDIO_FONT}`;
  ctx.fillText(largeLabel.toUpperCase(), 256, 185, 445);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFloorArrowTexture(label: string, vertical = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = vertical ? 256 : 512;
  canvas.height = vertical ? 256 : 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#22c55e';
  ctx.fillStyle = '#22c55e';
  ctx.lineWidth = 8;

  if (vertical) {
    ctx.beginPath();
    ctx.moveTo(128, 28);
    ctx.lineTo(128, 228);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(128, 12);
    ctx.lineTo(110, 44);
    ctx.lineTo(146, 44);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(128, 244);
    ctx.lineTo(110, 212);
    ctx.lineTo(146, 212);
    ctx.closePath();
    ctx.fill();
    ctx.font = `800 42px ${STUDIO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, 128, 128);
  } else {
    ctx.beginPath();
    ctx.moveTo(32, 64);
    ctx.lineTo(480, 64);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12, 64);
    ctx.lineTo(48, 44);
    ctx.lineTo(48, 84);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(500, 64);
    ctx.lineTo(464, 44);
    ctx.lineTo(464, 84);
    ctx.closePath();
    ctx.fill();
    ctx.font = `800 46px ${STUDIO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.beginPath();
    ctx.roundRect(140, 32, 232, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, 256, 65, 220);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface FloorSurfaceMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export function createFloorSurfaceMaps(
  c1: string,
  c2: string,
  lineCol: string,
  maxAnisotropy = 4,
  repeatCount = 45
): FloorSurfaceMaps {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const tile = 128;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const tx = x * tile;
      const ty = y * tile;
      ctx.fillStyle = (x + y) % 2 === 0 ? c1 : c2;
      ctx.fillRect(tx, ty, tile, tile);

      // Subtle organic slate/marble grain streaks
      for (let k = 0; k < 14; k++) {
        const sy = ty + hash2D(x * 11 + k, y * 17 + 2) * tile;
        const sx = tx + hash2D(x * 13 + k, y * 7 + 1) * (tile * 0.45);
        const len = 24 + hash2D(k, x + y) * 54;
        ctx.strokeStyle =
          k % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(15,23,42,0.05)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + len * 0.5, sy + (k % 3 - 1) * 5, sx + len, sy);
        ctx.stroke();
      }

      ctx.strokeStyle = lineCol;
      ctx.lineWidth = 4;
      ctx.strokeRect(tx + 2, ty + 2, tile - 4, tile - 4);

      bCtx.fillStyle = '#cfcfcf';
      bCtx.fillRect(tx + 3, ty + 3, tile - 6, tile - 6);
      bCtx.strokeStyle = '#383838';
      bCtx.lineWidth = 6;
      bCtx.strokeRect(tx, ty, tile, tile);

      // Realistic glossy-vs-matte tile surface patina in roughnessMap (reference frames 07 & 12)
      rCtx.fillStyle = (x + y) % 2 === 0 ? '#2c2c2c' : '#404040';
      rCtx.fillRect(tx + 3, ty + 3, tile - 6, tile - 6);
      for (let p = 0; p < 12; p++) {
        const px = tx + 8 + hash2D(x * 19 + p, y * 23) * (tile - 36);
        const py = ty + 8 + hash2D(x * 29, y * 31 + p) * (tile - 28);
        const pw = 12 + hash2D(p, x * 5) * 26;
        const ph = 8 + hash2D(y * 7, p) * 18;
        rCtx.fillStyle = p % 2 === 0 ? '#787878' : '#1e1e1e';
        rCtx.fillRect(px, py, pw, ph);
      }
      rCtx.strokeStyle = '#e0e0e0';
      rCtx.lineWidth = 6;
      rCtx.strokeRect(tx, ty, tile, tile);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatCount, repeatCount);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatCount, repeatCount);
  bumpMap.anisotropy = maxAnisotropy;

  const normalMap = createNormalMapFromHeightCanvas(bCanvas, 2.0, repeatCount, maxAnisotropy);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatCount, repeatCount);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, normalMap, roughnessMap };
}

export function createGlassFloorMaps(
  mode: 'dark' | 'day',
  maxAnisotropy = 4,
  repeatCount = 46
): FloorSurfaceMaps {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const isDark = mode === 'dark';
  const tile = 128;

  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const tx = x * tile;
      const ty = y * tile;
      const alt = (x + y) % 2 === 0;

      // Architectural low-iron / smoked tempered glass panel tint (no artificial diagonal stripes)
      const paneGrad = ctx.createRadialGradient(
        tx + tile * 0.5,
        ty + tile * 0.5,
        8,
        tx + tile * 0.5,
        ty + tile * 0.5,
        tile * 0.78
      );
      if (isDark) {
        paneGrad.addColorStop(0, alt ? '#132236' : '#101d2e');
        paneGrad.addColorStop(1, '#0b1422');
      } else {
        paneGrad.addColorStop(0, alt ? '#d5eefc' : '#cbe8fa');
        paneGrad.addColorStop(0.7, alt ? '#c2e4f8' : '#b7ddf5');
        paneGrad.addColorStop(1, '#9fd0ee');
      }
      ctx.fillStyle = paneGrad;
      ctx.fillRect(tx, ty, tile, tile);

      // Subtle beveled glass edge refraction rim
      ctx.strokeStyle = isDark ? 'rgba(96, 165, 250, 0.2)' : 'rgba(255, 255, 255, 0.48)';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(tx + 4, ty + 4, tile - 8, tile - 8);

      // Structural dark neoprene gasket & chamfered steel seam
      ctx.strokeStyle = isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(15, 76, 117, 0.42)';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(tx + 1.3, ty + 1.3, tile - 2.6, tile - 2.6);

      // Machined stainless steel point-fixing spider clamps with inner bolt detail
      const drawClip = (cx: number, cy: number) => {
        const g = ctx.createRadialGradient(cx - 1.5, cy - 1.5, 0.8, cx, cy, 5.2);
        g.addColorStop(0, isDark ? '#cbd5e1' : '#f8fafc');
        g.addColorStop(0.65, isDark ? '#64748b' : '#94a3b8');
        g.addColorStop(1, '#334155');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, 5.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(cx, cy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      };
      drawClip(tx + 10, ty + 10);
      drawClip(tx + tile - 10, ty + 10);
      drawClip(tx + 10, ty + tile - 10);
      drawClip(tx + tile - 10, ty + tile - 10);

      // Bump heightfield: crisp bevel edge + flat optical interior + raised stainless clips
      bCtx.fillStyle = '#cfcfcf';
      bCtx.fillRect(tx + 4, ty + 4, tile - 8, tile - 8);
      bCtx.strokeStyle = '#9a9a9a';
      bCtx.lineWidth = 3;
      bCtx.strokeRect(tx + 3, ty + 3, tile - 6, tile - 6);
      bCtx.strokeStyle = '#2a2a2a';
      bCtx.lineWidth = 3;
      bCtx.strokeRect(tx + 1, ty + 1, tile - 2, tile - 2);
      bCtx.fillStyle = '#f6f6f6';
      for (const [cx, cy] of [
        [tx + 10, ty + 10],
        [tx + tile - 10, ty + 10],
        [tx + 10, ty + tile - 10],
        [tx + tile - 10, ty + tile - 10],
      ]) {
        bCtx.beginPath();
        bCtx.arc(cx, cy, 5.0, 0, Math.PI * 2);
        bCtx.fill();
      }

      // Roughness map: ultra-polished center (~0.04), chamfered translucent perimeter, brushed metal bolts
      rCtx.fillStyle = '#0a0a0a';
      rCtx.fillRect(tx + 5, ty + 5, tile - 10, tile - 10);
      rCtx.strokeStyle = '#626262';
      rCtx.lineWidth = 5;
      rCtx.strokeRect(tx + 3.5, ty + 3.5, tile - 7, tile - 7);
      rCtx.strokeStyle = '#a8a8a8';
      rCtx.lineWidth = 2.5;
      rCtx.strokeRect(tx + 1, ty + 1, tile - 2, tile - 2);
      rCtx.fillStyle = '#484848';
      for (const [cx, cy] of [
        [tx + 10, ty + 10],
        [tx + tile - 10, ty + 10],
        [tx + 10, ty + tile - 10],
        [tx + tile - 10, ty + tile - 10],
      ]) {
        rCtx.beginPath();
        rCtx.arc(cx, cy, 5.0, 0, Math.PI * 2);
        rCtx.fill();
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatCount, repeatCount);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatCount, repeatCount);
  bumpMap.anisotropy = maxAnisotropy;

  const normalMap = createNormalMapFromHeightCanvas(bCanvas, 2.2, repeatCount, maxAnisotropy);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatCount, repeatCount);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, normalMap, roughnessMap };
}

/**
 * Rough honed architectural stone/concrete plaza surface with subtle mineral variance,
 * faint grazing Fresnel sheen, and crisp soft contact shadows (replaces mirror Reflector floor).
 */
export function createRoughFloorMaps(
  theme: ThemeId,
  maxAnisotropy = 4,
  repeatCount = 240
): FloorSurfaceMaps {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const isCyber = theme === 'cyber';
  const isGold = theme === 'gold';
  const tile = 128;

  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const tx = x * tile;
      const ty = y * tile;
      const alt = (x + y) % 2 === 0;
      const jitter = Math.round((hash2D(x * 7 + 2, y * 11 + 5) - 0.5) * 10);

      let baseR = 114;
      let baseG = 128;
      let baseB = 144;
      if (isCyber) {
        baseR = alt ? 24 : 20;
        baseG = alt ? 34 : 29;
        baseB = alt ? 52 : 46;
      } else if (isGold) {
        baseR = alt ? 44 : 38;
        baseG = alt ? 42 : 36;
        baseB = alt ? 40 : 35;
      } else {
        baseR = (alt ? 132 : 124) + jitter;
        baseG = (alt ? 146 : 138) + jitter;
        baseB = (alt ? 162 : 154) + jitter;
      }
      ctx.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
      ctx.fillRect(tx, ty, tile, tile);

      // Subtle organic aggregate stone speckles & honed trowel swirls
      for (let s = 0; s < 36; s++) {
        const sx = tx + hash2D(x * 19 + s, y * 13) * tile;
        const sy = ty + hash2D(x * 23, y * 29 + s) * tile;
        const rad = 1 + hash2D(s, x * 3 + y) * 3.5;
        ctx.fillStyle =
          s % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(10,16,28,0.05)';
        ctx.beginPath();
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft expansion joint seam
      ctx.strokeStyle = isCyber ? 'rgba(15, 23, 42, 0.85)' : 'rgba(30, 41, 59, 0.24)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(tx + 1.25, ty + 1.25, tile - 2.5, tile - 2.5);

      bCtx.fillStyle = '#c8c8c8';
      bCtx.fillRect(tx + 2, ty + 2, tile - 4, tile - 4);
      bCtx.strokeStyle = '#5a5a5a';
      bCtx.lineWidth = 3;
      bCtx.strokeRect(tx + 1, ty + 1, tile - 2, tile - 2);

      // Matte-satin rough surface (~0.64..0.82 roughness) with faint sheen patches
      const baseRough = Math.round(168 + hash2D(x * 11, y * 17) * 26);
      rCtx.fillStyle = `rgb(${baseRough},${baseRough},${baseRough})`;
      rCtx.fillRect(tx + 2, ty + 2, tile - 4, tile - 4);
      for (let p = 0; p < 10; p++) {
        const px = tx + 6 + hash2D(x * 31 + p, y * 17) * (tile - 28);
        const py = ty + 6 + hash2D(x * 13, y * 41 + p) * (tile - 24);
        const pr = p % 2 === 0 ? '#8e8e8e' : '#d2d2d2';
        rCtx.fillStyle = pr;
        rCtx.fillRect(px, py, 16, 12);
      }
      rCtx.strokeStyle = '#e6e6e6';
      rCtx.lineWidth = 3;
      rCtx.strokeRect(tx + 1, ty + 1, tile - 2, tile - 2);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatCount, repeatCount);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatCount, repeatCount);
  bumpMap.anisotropy = maxAnisotropy;

  const normalMap = createNormalMapFromHeightCanvas(bCanvas, 1.45, repeatCount, maxAnisotropy);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatCount, repeatCount);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, normalMap, roughnessMap };
}

export function createFloorTexture(
  c1: string,
  c2: string,
  lineCol: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const s = createFloorSurfaceMaps(c1, c2, lineCol, maxAnisotropy);
  s.bumpMap.dispose();
  s.normalMap.dispose();
  s.roughnessMap.dispose();
  return s.map;
}

export function createSkylineTexture(isCyber: boolean, maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = isCyber ? '#1e293b' : '#b7dcf8';
  ctx.fillRect(0, 0, 256, 512);
  for (let y = 12; y < 500; y += 24) {
    for (let x = 14; x < 242; x += 28) {
      const lit = hash2D(x, y) > 0.65;
      ctx.fillStyle = isCyber
        ? lit
          ? 'rgba(56, 189, 248, 0.55)'
          : 'rgba(15, 23, 42, 0.65)'
        : lit
        ? 'rgba(255, 255, 255, 0.55)'
        : 'rgba(125, 175, 225, 0.45)';
      ctx.fillRect(x, y, 16, 14);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

const FLAG_CODE_RULES: Array<[string[], string]> = [
  [['republic of georgia', 'georgia (country)'], 'ge'],
  [['vermont'], 'us-vt'],
  [['north carolina'], 'us-nc'],
  [['washington'], 'us-wa'],
  [['georgia'], 'us-ga'],
  [['ohio'], 'us-oh'],
  [['pennsylvania'], 'us-pa'],
  [['illinois'], 'us-il'],
  [['florida'], 'us-fl'],
  [['new york'], 'us-ny'],
  [['texas'], 'us-tx'],
  [['california'], 'us-ca'],
  [['united states', 'usa', 'u.s.', 'america'], 'us'],
  [['england'], 'gb-eng'],
  [['united kingdom', 'uk', 'britain', 'british', 'wales', 'scotland'], 'gb'],
  [['belgium'], 'be'],
  [['brazil'], 'br'],
  [['spain'], 'es'],
  [['sweden'], 'se'],
  [['france'], 'fr'],
  [['argentina'], 'ar'],
  [['portugal'], 'pt'],
  [['india'], 'in'],
  [['canada'], 'ca'],
  [['uruguay'], 'uy'],
  [['italy'], 'it'],
  [['germany'], 'de'],
  [['mali'], 'ml'],
  [['korea', 'south korea'], 'kr'],
  [['taiwan'], 'tw'],
  [['malaysia'], 'my'],
  [['uae', 'emirates', 'dubai'], 'ae'],
  [['saudi'], 'sa'],
  [['japan'], 'jp'],
  [['china'], 'cn'],
  [['russia'], 'ru'],
  [['mexico'], 'mx'],
  [['ireland'], 'ie'],
  [['netherlands', 'holland', 'dutch'], 'nl'],
  [['cyprus'], 'cy'],
  [['switzerland', 'swiss'], 'ch'],
  [['poland'], 'pl'],
  [['turkey', 'turkiye'], 'tr'],
  [['nigeria'], 'ng'],
  [['australia'], 'au'],
  [['new zealand'], 'nz'],
  [['egypt'], 'eg'],
  [['morocco'], 'ma'],
  [['colombia'], 'co'],
  [['chile'], 'cl'],
  [['peru'], 'pe'],
  [['norway'], 'no'],
  [['denmark'], 'dk'],
  [['finland'], 'fi'],
  [['austria'], 'at'],
  [['greece'], 'gr'],
  [['ukraine'], 'ua'],
  [['pakistan'], 'pk'],
  [['thailand'], 'th'],
  [['indonesia'], 'id'],
  [['vietnam'], 'vn'],
  [['philippines'], 'ph'],
  [['bangladesh'], 'bd'],
  [['ethiopia'], 'et'],
  [['congo', 'dr congo', 'drc'], 'cd'],
  [['iran'], 'ir'],
  [['tanzania'], 'tz'],
  [['czech', 'czechia'], 'cz'],
  [['singapore'], 'sg'],
  [['israel', 'palestine'], 'ps'],
  [['kazakhstan'], 'kz'],
  [['hong kong'], 'hk'],
  [['romania'], 'ro'],
  [['south africa'], 'za'],
  [['ivory coast', "cote d'ivoire", 'côte d’ivoire', 'cote divoire'], 'ci'],
  [['ecuador'], 'ec'],
  [['hungary'], 'hu'],
  [['senegal'], 'sn'],
  [['algeria'], 'dz'],
  [['serbia'], 'rs'],
  [['slovenia'], 'si'],
  [['cameroon'], 'cm'],
  [['nepal'], 'np'],
];

const EXACT_FLAG_CODE_MAP: Record<string, string> = {
  il: 'ps',
  ps: 'ps',
  ge: 'ge',
  ci: 'ci',
  ec: 'ec',
  hu: 'hu',
  sn: 'sn',
  dz: 'dz',
  rs: 'rs',
  si: 'si',
  cm: 'cm',
  np: 'np',
  'gb-eng': 'gb-eng',
};

export function getFlagAssetUrl(countryRaw: string): string | null {
  const c = countryRaw.trim().toLowerCase();
  if (!c) return null;
  if (Object.prototype.hasOwnProperty.call(EXACT_FLAG_CODE_MAP, c)) {
    return `/assets/flags/${EXACT_FLAG_CODE_MAP[c]}.svg`;
  }
  for (const [keywords, code] of FLAG_CODE_RULES) {
    if (keywords.some((k) => c.includes(k))) {
      return `/assets/flags/${code}.svg`;
    }
  }
  return null;
}

function drawFlagClothOverlay(ctx: CanvasRenderingContext2D, w = 256, h = 160) {
  // Subtle borderless woven cloth twill grain masked strictly over opaque flag pixels (zero white/black edge bars)
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(0,0,0,0.032)';
  for (let y = 0; y < h; y += 2) {
    ctx.fillRect(0, y, w, 0.8);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.028)';
  for (let x = 0; x < w; x += 2.5) {
    ctx.fillRect(x, 0, 0.8, h);
  }
  ctx.restore();
}

export function updateFlagTextureFromImage(
  tex: THREE.CanvasTexture,
  img: HTMLImageElement
): { aspectRatio: number; hasTransparentCutout: boolean } {
  if (!img.complete || img.naturalWidth === 0) {
    return { aspectRatio: DEFAULT_FLAG_ASPECT_RATIO, hasTransparentCutout: false };
  }
  const canvas = tex.image as HTMLCanvasElement;
  if (!canvas || typeof canvas.getContext !== 'function') {
    return { aspectRatio: DEFAULT_FLAG_ASPECT_RATIO, hasTransparentCutout: false };
  }

  const prepared = prepareLoadedFlagImage(img, 512);
  if (!prepared) {
    return { aspectRatio: DEFAULT_FLAG_ASPECT_RATIO, hasTransparentCutout: false };
  }
  // Match the CanvasTexture bitmap to the trimmed flag's native aspect ratio (replacing
  // the canvas element when dimensions change so Three.js reallocates cleanly via texImage2D
  // instead of overflowing texSubImage2D or stretching tall/narrow flags like Nepal).
  const srcW = Math.max(1, prepared.source.width);
  const srcH = Math.max(1, prepared.source.height);
  let targetCanvas = canvas;
  if (targetCanvas.width !== srcW || targetCanvas.height !== srcH) {
    targetCanvas = document.createElement('canvas');
    targetCanvas.width = srcW;
    targetCanvas.height = srcH;
    // Three.js r187 allocates immutable texStorage2D per TextureSource; disposing the old
    // handle and assigning a fresh TextureSource ensures exact srcW×srcH reallocation
    // instead of overflowing texSubImage2D/glCopySubTextureCHROMIUM.
    tex.dispose();
    tex.source = new THREE.TextureSource(targetCanvas);
  }

  const ctx = targetCanvas.getContext('2d');
  if (!ctx) {
    return { aspectRatio: prepared.aspectRatio, hasTransparentCutout: prepared.hasTransparentCutout };
  }

  ctx.save();
  ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  // Draw trimmed native-aspect flag 1:1 edge-to-edge (zero stretching or padding margins)
  ctx.drawImage(prepared.source, 0, 0, targetCanvas.width, targetCanvas.height);
  drawFlagClothOverlay(ctx, targetCanvas.width, targetCanvas.height);
  ctx.restore();

  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(4, Math.max(1, tex.anisotropy || 4));
  tex.needsUpdate = true;

  return {
    aspectRatio: prepared.aspectRatio,
    hasTransparentCutout: prepared.hasTransparentCutout,
  };
}

/**
 * Draws procedural fallback national flag inside a 256x160 vector coordinate space.
 */
export function drawFallbackCountryFlag2D(ctx: CanvasRenderingContext2D, countryRaw: string) {
  const country = countryRaw.toLowerCase();

  const drawStar = (cx: number, cy: number, rOuter: number, rInner: number, pts = 5, fill = '#ffffff') => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i < pts * 2; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / pts;
      const rad = i % 2 === 0 ? rOuter : rInner;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };

  if (country.includes('usa')) {
    for (let i = 0; i < 13; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#b22234' : '#ffffff';
      ctx.fillRect(0, (i * 160) / 13, 256, 160 / 13 + 0.6);
    }
    ctx.fillStyle = '#3c3b6e';
    ctx.fillRect(0, 0, 108, (160 * 7) / 13);
    for (let r = 0; r < 9; r++) {
      const cols = r % 2 === 0 ? 6 : 5;
      const startX = r % 2 === 0 ? 10 : 19;
      for (let c = 0; c < cols; c++) {
        drawStar(startX + c * 18, 9.5 + r * 8.4, 3.1, 1.3, 5, '#ffffff');
      }
    }
  } else if (country.includes('uk') || country.includes('brit') || country.includes('england')) {
    ctx.fillStyle = '#012169';
    ctx.fillRect(0, 0, 256, 160);
    // White St Andrew diagonal cross
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 30;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(256, 160);
    ctx.moveTo(256, 0);
    ctx.lineTo(0, 160);
    ctx.stroke();
    // Pinwheel red St Patrick diagonals with white fimbriation
    ctx.strokeStyle = '#c8102e';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(128, 84);
    ctx.moveTo(256, 156);
    ctx.lineTo(128, 76);
    ctx.moveTo(252, 0);
    ctx.lineTo(124, 80);
    ctx.moveTo(4, 160);
    ctx.lineTo(132, 80);
    ctx.stroke();
    // St George Cross
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(103, 0, 50, 160);
    ctx.fillRect(0, 55, 256, 50);
    ctx.fillStyle = '#c8102e';
    ctx.fillRect(113, 0, 30, 160);
    ctx.fillRect(0, 65, 256, 30);
  } else if (country.includes('india')) {
    ctx.fillStyle = '#ff9933';
    ctx.fillRect(0, 0, 256, 53.3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 53.3, 256, 53.4);
    ctx.fillStyle = '#138808';
    ctx.fillRect(0, 106.7, 256, 53.3);
    ctx.strokeStyle = '#000080';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(128, 80, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(128, 80);
      ctx.lineTo(128 + Math.cos(a) * 18, 80 + Math.sin(a) * 18);
      ctx.stroke();
    }
  } else if (country.includes('canada')) {
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(0, 0, 64, 160);
    ctx.fillRect(192, 0, 64, 160);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(64, 0, 128, 160);
    // Crisp Maple Leaf silhouette
    ctx.fillStyle = '#ff0000';
    ctx.beginPath();
    ctx.moveTo(128, 32);
    ctx.lineTo(136, 52);
    ctx.lineTo(152, 46);
    ctx.lineTo(145, 74);
    ctx.lineTo(166, 66);
    ctx.lineTo(160, 82);
    ctx.lineTo(170, 92);
    ctx.lineTo(144, 100);
    ctx.lineTo(147, 110);
    ctx.lineTo(131, 107);
    ctx.lineTo(131, 128);
    ctx.lineTo(125, 128);
    ctx.lineTo(125, 107);
    ctx.lineTo(109, 110);
    ctx.lineTo(112, 100);
    ctx.lineTo(86, 92);
    ctx.lineTo(96, 82);
    ctx.lineTo(90, 66);
    ctx.lineTo(111, 74);
    ctx.lineTo(104, 46);
    ctx.lineTo(120, 52);
    ctx.closePath();
    ctx.fill();
  } else if (country.includes('sweden')) {
    ctx.fillStyle = '#006aa7';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#fecc00';
    ctx.fillRect(72, 0, 28, 160);
    ctx.fillRect(0, 66, 256, 28);
  } else if (country.includes('france')) {
    ctx.fillStyle = '#002395';
    ctx.fillRect(0, 0, 85.3, 160);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(85.3, 0, 85.4, 160);
    ctx.fillStyle = '#ed2939';
    ctx.fillRect(170.7, 0, 85.3, 160);
  } else if (country.includes('belgium')) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 85.3, 160);
    ctx.fillStyle = '#fdda24';
    ctx.fillRect(85.3, 0, 85.4, 160);
    ctx.fillStyle = '#ef3340';
    ctx.fillRect(170.7, 0, 85.3, 160);
  } else if (country.includes('germany')) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 256, 53.3);
    ctx.fillStyle = '#dd0000';
    ctx.fillRect(0, 53.3, 256, 53.4);
    ctx.fillStyle = '#ffce00';
    ctx.fillRect(0, 106.7, 256, 53.3);
  } else if (country.includes('italy')) {
    ctx.fillStyle = '#009246';
    ctx.fillRect(0, 0, 85.3, 160);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(85.3, 0, 85.4, 160);
    ctx.fillStyle = '#ce2b37';
    ctx.fillRect(170.7, 0, 85.3, 160);
  } else if (country.includes('portugal')) {
    ctx.fillStyle = '#006600';
    ctx.fillRect(0, 0, 102, 160);
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(102, 0, 154, 160);
    // Golden armillary sphere
    ctx.strokeStyle = '#ffdf00';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(102, 80, 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(102, 80, 28, 10, -0.35, 0, Math.PI * 2);
    ctx.ellipse(102, 80, 10, 28, 0.25, 0, Math.PI * 2);
    ctx.stroke();
    // Red outer shield with 7 gold castles
    ctx.fillStyle = '#d80018';
    ctx.beginPath();
    ctx.moveTo(86, 61);
    ctx.lineTo(118, 61);
    ctx.lineTo(118, 86);
    ctx.quadraticCurveTo(102, 105, 86, 86);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffdf00';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#ffdf00';
    for (const [cx, cy] of [
      [90, 64],
      [102, 64],
      [114, 64],
      [90, 77],
      [114, 77],
      [93, 90],
      [111, 90],
    ]) {
      ctx.fillRect(cx - 2, cy - 2, 4, 4);
    }
    // Inner white escutcheon & 5 blue Quinas
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(92, 67);
    ctx.lineTo(112, 67);
    ctx.lineTo(112, 83);
    ctx.quadraticCurveTo(102, 95, 92, 83);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0038a8';
    for (const [qx, qy] of [
      [102, 72],
      [102, 80],
      [102, 88],
      [96, 80],
      [108, 80],
    ]) {
      ctx.fillRect(qx - 2, qy - 2.6, 4, 5.2);
    }
  } else if (country.includes('spain')) {
    ctx.fillStyle = '#aa151b';
    ctx.fillRect(0, 0, 256, 40);
    ctx.fillRect(0, 120, 256, 40);
    ctx.fillStyle = '#f1bf00';
    ctx.fillRect(0, 40, 256, 80);
    // Detailed Spanish coat of arms & Pillars of Hercules
    ctx.fillStyle = '#c8ced6';
    ctx.fillRect(46, 56, 5, 44);
    ctx.fillRect(88, 56, 5, 44);
    ctx.fillStyle = '#f1bf00';
    ctx.fillRect(44, 52, 9, 4);
    ctx.fillRect(86, 52, 9, 4);
    // Crown
    ctx.fillStyle = '#aa151b';
    ctx.beginPath();
    ctx.arc(69.5, 51, 9, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f1bf00';
    ctx.fillRect(59, 51, 21, 5);
    // Quartered shield
    ctx.fillStyle = '#aa151b';
    ctx.fillRect(56, 58, 13.5, 20);
    ctx.fillStyle = '#f8f9fa';
    ctx.fillRect(69.5, 58, 13.5, 20);
    ctx.fillStyle = '#f1bf00';
    ctx.fillRect(56, 78, 13.5, 20);
    ctx.fillStyle = '#aa151b';
    ctx.fillRect(69.5, 78, 13.5, 20);
    ctx.fillStyle = '#0038a8';
    ctx.beginPath();
    ctx.arc(69.5, 78, 4.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (country.includes('brazil')) {
    ctx.fillStyle = '#009c3b';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#ffdf00';
    ctx.beginPath();
    ctx.moveTo(128, 16);
    ctx.lineTo(236, 80);
    ctx.lineTo(128, 144);
    ctx.lineTo(20, 80);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(128, 80, 35, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#002776';
    ctx.fillRect(90, 42, 76, 76);
    // Stars in constellation
    for (const [sx, sy, sr] of [
      [112, 94, 2.0],
      [128, 88, 2.4],
      [142, 96, 1.9],
      [124, 98, 2.1],
      [135, 62, 2.2],
      [116, 82, 1.8],
      [145, 84, 1.8],
    ]) {
      drawStar(sx, sy, sr, sr * 0.45, 5, '#ffffff');
    }
    // White curved banner band
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(118, 128, 54, Math.PI * 1.24, Math.PI * 1.86);
    ctx.stroke();
    ctx.fillStyle = '#009c3b';
    ctx.font = 'bold 4.2px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ORDEM E PROGRESSO', 129, 77);
    ctx.restore();
  } else if (country.includes('argentina')) {
    ctx.fillStyle = '#74acdf';
    ctx.fillRect(0, 0, 256, 53.3);
    ctx.fillRect(0, 106.7, 256, 53.3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 53.3, 256, 53.4);
    // Detailed Sun of May
    ctx.strokeStyle = '#85340a';
    ctx.fillStyle = '#f6b40e';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a - 0.1) * 9, 80 + Math.sin(a - 0.1) * 9);
      ctx.lineTo(128 + Math.cos(a) * (i % 2 === 0 ? 20 : 17), 80 + Math.sin(a) * (i % 2 === 0 ? 20 : 17));
      ctx.lineTo(128 + Math.cos(a + 0.1) * 9, 80 + Math.sin(a + 0.1) * 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(128, 80, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (country.includes('uruguay')) {
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#0038a8';
      ctx.fillRect(0, (i * 160) / 9, 256, 160 / 9 + 0.6);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 96, 89);
    ctx.fillStyle = '#fcd116';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(48 + Math.cos(a - 0.12) * 11, 44.5 + Math.sin(a - 0.12) * 11);
      ctx.lineTo(48 + Math.cos(a) * 23, 44.5 + Math.sin(a) * 23);
      ctx.lineTo(48 + Math.cos(a + 0.12) * 11, 44.5 + Math.sin(a + 0.12) * 11);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(48, 44.5, 11.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (country.includes('mali')) {
    ctx.fillStyle = '#14b53a';
    ctx.fillRect(0, 0, 85.3, 160);
    ctx.fillStyle = '#fcd116';
    ctx.fillRect(85.3, 0, 85.4, 160);
    ctx.fillStyle = '#ce1126';
    ctx.fillRect(170.7, 0, 85.3, 160);
  } else if (country.includes('korea')) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#cd2e3a';
    ctx.beginPath();
    ctx.arc(128, 80, 34, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0047a0';
    ctx.beginPath();
    ctx.arc(128, 80, 34, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.fillRect(46, 30, 32, 12);
    ctx.fillRect(178, 30, 32, 12);
    ctx.fillRect(46, 118, 32, 12);
    ctx.fillRect(178, 118, 32, 12);
  } else if (country.includes('taiwan')) {
    ctx.fillStyle = '#fe0000';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#000095';
    ctx.fillRect(0, 0, 128, 80);
    drawStar(64, 40, 22, 11, 12, '#ffffff');
    ctx.fillStyle = '#000095';
    ctx.beginPath();
    ctx.arc(64, 40, 11.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(64, 40, 9.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (country.includes('malaysia')) {
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#cc0001' : '#ffffff';
      ctx.fillRect(0, (i * 160) / 14, 256, 160 / 14 + 0.6);
    }
    ctx.fillStyle = '#010066';
    ctx.fillRect(0, 0, 128, (160 * 8) / 14);
    ctx.fillStyle = '#ffcc00';
    ctx.beginPath();
    ctx.arc(50, 45, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#010066';
    ctx.beginPath();
    ctx.arc(58, 45, 18, 0, Math.PI * 2);
    ctx.fill();
    drawStar(86, 45, 15, 6, 14, '#ffcc00');
  } else if (country.includes('saudi')) {
    ctx.fillStyle = '#006c35';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(58, 56, 140, 16);
    ctx.fillRect(70, 96, 116, 8);
  } else if (country.includes('japan')) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#bc002d';
    ctx.beginPath();
    ctx.arc(128, 80, 44, 0, Math.PI * 2);
    ctx.fill();
  } else if (country.includes('china')) {
    ctx.fillStyle = '#de2910';
    ctx.fillRect(0, 0, 256, 160);
    drawStar(46, 44, 18, 7, 5, '#ffde00');
    drawStar(76, 24, 6, 2.5, 5, '#ffde00');
    drawStar(86, 40, 6, 2.5, 5, '#ffde00');
    drawStar(86, 58, 6, 2.5, 5, '#ffde00');
    drawStar(74, 72, 6, 2.5, 5, '#ffde00');
  } else if (country.includes('uae')) {
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(0, 0, 64, 160);
    ctx.fillStyle = '#00732f';
    ctx.fillRect(64, 0, 192, 53.3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(64, 53.3, 192, 53.4);
    ctx.fillStyle = '#000000';
    ctx.fillRect(64, 106.7, 192, 53.3);
  } else if (country.includes('russia')) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 53.3);
    ctx.fillStyle = '#0039a6';
    ctx.fillRect(0, 53.3, 256, 53.4);
    ctx.fillStyle = '#d52b1e';
    ctx.fillRect(0, 106.7, 256, 53.3);
  } else if (country.includes('mexico')) {
    ctx.fillStyle = '#006847';
    ctx.fillRect(0, 0, 85.3, 160);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(85.3, 0, 85.4, 160);
    ctx.fillStyle = '#ce1126';
    ctx.fillRect(170.7, 0, 85.3, 160);
    ctx.fillStyle = '#8b5a2b';
    ctx.beginPath();
    ctx.arc(128, 80, 14, 0, Math.PI * 2);
    ctx.fill();
  } else if (country.includes('ireland')) {
    ctx.fillStyle = '#169b62';
    ctx.fillRect(0, 0, 85.3, 160);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(85.3, 0, 85.4, 160);
    ctx.fillStyle = '#ff883e';
    ctx.fillRect(170.7, 0, 85.3, 160);
  } else if (country.includes('netherlands')) {
    ctx.fillStyle = '#ae1c28';
    ctx.fillRect(0, 0, 256, 53.3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 53.3, 256, 53.4);
    ctx.fillStyle = '#21468b';
    ctx.fillRect(0, 106.7, 256, 53.3);
  } else if (country.includes('cyprus')) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#d57800';
    ctx.beginPath();
    ctx.ellipse(128, 72, 42, 22, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4e6f3d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(128, 110, 24, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else if (country.includes('nepal')) {
    // Transparent double-pennant silhouette matching Nepal's real flag shape
    ctx.clearRect(0, 0, 256, 160);
    ctx.fillStyle = '#003893';
    ctx.beginPath();
    ctx.moveTo(20, 4);
    ctx.lineTo(148, 74);
    ctx.lineTo(68, 74);
    ctx.lineTo(156, 156);
    ctx.lineTo(20, 156);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#dc143c';
    ctx.beginPath();
    ctx.moveTo(28, 16);
    ctx.lineTo(126, 67);
    ctx.lineTo(48, 67);
    ctx.lineTo(136, 148);
    ctx.lineTo(28, 148);
    ctx.closePath();
    ctx.fill();
  } else {
    let hash = 0;
    for (let i = 0; i < country.length; i++) hash = country.charCodeAt(i) + ((hash << 5) - hash);
    const h1 = Math.abs(hash % 360);
    const h2 = (h1 + 140) % 360;
    ctx.fillStyle = `hsl(${h1}, 75%, 45%)`;
    ctx.fillRect(0, 0, 256, 53.3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 53.3, 256, 53.4);
    ctx.fillStyle = `hsl(${h2}, 75%, 42%)`;
    ctx.fillRect(0, 106.7, 256, 53.3);
  }

  drawFlagClothOverlay(ctx, 256, 160);
}

export function createFlagTexture(countryRaw: string, maxAnisotropy = 4): THREE.CanvasTexture {
  // Default 3:2 flag texture ratio (512 x 341)
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.round(512 / DEFAULT_FLAG_ASPECT_RATIO);
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.scale(canvas.width / 256, canvas.height / 160);
  drawFallbackCountryFlag2D(ctx, countryRaw);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
  return tex;
}

export function createWavingFlagMaterial(
  flagTexture: THREE.Texture,
  timeUniform: { value: number }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    map: flagTexture,
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      `
      #include <beginnormal_vertex>
      float nPin = smoothstep(0.0, 0.25, uv.x);
      float nEps = 0.01;
      float nU1 = clamp(uv.x + nEps, 0.0, 1.0);
      float nV1 = clamp(uv.y + nEps, 0.0, 1.0);
      float nPinU = smoothstep(0.0, 0.25, nU1);
      float z0 = (sin(uv.x * 8.5 - uTime * 6.5) * 0.16 + cos(uv.y * 5.0 - uTime * 4.2) * 0.05) * nPin;
      float zU = (sin(nU1 * 8.5 - uTime * 6.5) * 0.16 + cos(uv.y * 5.0 - uTime * 4.2) * 0.05) * nPinU;
      float zV = (sin(uv.x * 8.5 - uTime * 6.5) * 0.16 + cos(nV1 * 5.0 - uTime * 4.2) * 0.05) * nPin;
      float y0 = sin(uv.x * 6.0 - uTime * 5.0) * 0.035 * nPin;
      float yU = sin(nU1 * 6.0 - uTime * 5.0) * 0.035 * nPinU;
      vec3 dU = vec3(nEps * 1.75, yU - y0, zU - z0);
      vec3 dV = vec3(0.0, nEps * 1.1, zV - z0);
      objectNormal = normalize(cross(dU, dV));
      `
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float pin = smoothstep(0.0, 0.25, uv.x);
      float w1 = sin(uv.x * 8.5 - uTime * 6.5) * 0.16;
      float w2 = cos(uv.y * 5.0 - uTime * 4.2) * 0.05;
      transformed.z += (w1 + w2) * pin;
      transformed.y += sin(uv.x * 6.0 - uTime * 5.0) * 0.035 * pin;
      `
    );
  };
  return mat;
}

export function drawPortraitOrAvatar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  name: string,
  accent: string,
  imageCache: Map<string, HTMLImageElement>,
  imageUrl?: string,
  isCircular = false
) {
  if (imageUrl) {
    const img = imageCache.get(imageUrl);
    if (img && img.complete && img.naturalWidth > 0) {
      const src = getDownscaledImageSource(img, MAX_CACHED_IMAGE_DIMENSION);
      const srcW = src instanceof HTMLCanvasElement ? src.width : img.naturalWidth;
      const srcH = src instanceof HTMLCanvasElement ? src.height : img.naturalHeight;
      if (imageUrl.includes('/assets/flags/')) {
        // Trim any black/white outer borders and draw full-bleed with zero sidebars
        const prepared = prepareLoadedFlagImage(img, 512);
        if (prepared) {
          if (prepared.hasTransparentCutout) {
            const imgRatio = prepared.aspectRatio || DEFAULT_FLAG_ASPECT_RATIO;
            let dw = w;
            let dh = dw / imgRatio;
            if (dh > h) {
              dh = h;
              dw = dh * imgRatio;
            }
            ctx.drawImage(prepared.source, x + (w - dw) * 0.5, y + (h - dh) * 0.5, dw, dh);
          } else {
            ctx.drawImage(prepared.source, x, y, w, h);
          }
          return;
        }
      }

      const imgRatio = srcW / srcH;
      const boxRatio = w / h;
      let sx = 0;
      let sy = 0;
      let sw = srcW;
      let sh = srcH;
      if (imgRatio > boxRatio) {
        sw = srcH * boxRatio;
        sx = (srcW - sw) / 2;
      } else {
        sh = srcW / boxRatio;
        // Bias vertical crop near top so hair, forehead, and full face stay inside frame
        sy = Math.max(0, (srcH - sh) * 0.08);
      }
      ctx.save();
      try {
        ctx.filter = 'contrast(1.06) brightness(0.95) saturate(1.05)';
      } catch {
        // Ignore if canvas filter unsupported
      }
      ctx.drawImage(src, sx, sy, sw, sh, x, y, w, h);
      ctx.restore();
      return;
    }
  }

  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  const absH = Math.abs(hash);

  // Studio rim-lit gradient backdrop
  const grad = ctx.createRadialGradient(x + w * 0.5, y + h * 0.38, w * 0.08, x + w * 0.5, y + h * 0.5, w * 0.72);
  grad.addColorStop(0, '#f97316');
  grad.addColorStop(0.5, accent);
  grad.addColorStop(1, '#111827');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  const skins = ['#f5cba7', '#e0ab82', '#be7d52', '#7d4a2a'];
  const hairs = ['#111827', '#3b1d0a', '#ca8a04', '#0284c7', '#be185d'];
  const outfits = ['#111827', '#1d4ed8', '#991b1b', '#0f766e', '#334155'];
  const skin = skins[absH % skins.length];
  const hair = hairs[(absH >> 3) % hairs.length];
  const outfit = outfits[(absH >> 6) % outfits.length];
  const cx = x + w * 0.5;
  const cy = y + h * 0.52;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Shoulders & hoodie/jacket
  ctx.fillStyle = outfit;
  ctx.beginPath();
  ctx.ellipse(cx, y + h + h * 0.04, w * 0.42, h * 0.34, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.12, y + h * 0.72);
  ctx.lineTo(cx, y + h * 0.88);
  ctx.lineTo(cx + w * 0.12, y + h * 0.72);
  ctx.closePath();
  ctx.fill();

  // Neck + shadow
  ctx.fillStyle = skin;
  ctx.fillRect(cx - w * 0.08, cy + h * 0.04, w * 0.16, h * 0.18);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + h * 0.08, w * 0.09, h * 0.05, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ears
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(cx - w * 0.18, cy - h * 0.08, w * 0.038, h * 0.065, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + w * 0.18, cy - h * 0.08, w * 0.038, h * 0.065, 0, 0, Math.PI * 2);
  ctx.fill();

  // Studio sculpted head with soft key/fill/rim light gradient
  const headGrad = ctx.createRadialGradient(
    cx - w * 0.05,
    cy - h * 0.16,
    w * 0.03,
    cx + w * 0.02,
    cy - h * 0.08,
    w * 0.22
  );
  headGrad.addColorStop(0, '#fff3e6');
  headGrad.addColorStop(0.28, skin);
  headGrad.addColorStop(1, 'rgba(58, 34, 22, 0.72)');
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(cx, cy - h * 0.1, w * 0.175, h * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.globalAlpha = 0.42;
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(cx, cy - h * 0.1, w * 0.175, h * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Hair styles (locks/spiky/fade/waves)
  ctx.fillStyle = hair;
  const hairStyle = absH % 3;
  if (hairStyle === 0) {
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.ellipse(cx + i * w * 0.052, cy - h * 0.29 + Math.abs(i) * 4, w * 0.045, h * 0.085, i * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (hairStyle === 1) {
    ctx.beginPath();
    ctx.arc(cx, cy - h * 0.18, w * 0.188, Math.PI * 0.96, Math.PI * 2.04);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy - h * 0.14, w * 0.185, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + w * 0.04, cy - h * 0.28, w * 0.16, h * 0.08, -0.18, 0, Math.PI * 2);
    ctx.fill();
  }

  // Expressive eyes with iris + specular catchlight, eyebrows, nose shadow & smile
  const eyeY = cy - h * 0.11;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(cx - w * 0.065, eyeY, w * 0.036, h * 0.022, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + w * 0.065, eyeY, w * 0.036, h * 0.022, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.arc(cx - w * 0.065, eyeY, w * 0.017, 0, Math.PI * 2);
  ctx.arc(cx + w * 0.065, eyeY, w * 0.017, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.arc(cx - w * 0.069, eyeY - h * 0.006, w * 0.0055, 0, Math.PI * 2);
  ctx.arc(cx + w * 0.061, eyeY - h * 0.006, w * 0.0055, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(24, 24, 27, 0.25)';
  ctx.lineWidth = Math.max(2, w * 0.01);
  ctx.beginPath();
  ctx.moveTo(cx + w * 0.005, eyeY + h * 0.01);
  ctx.lineTo(cx + w * 0.012, eyeY + h * 0.055);
  ctx.lineTo(cx - w * 0.01, eyeY + h * 0.062);
  ctx.stroke();

  ctx.strokeStyle = '#111827';
  ctx.lineWidth = Math.max(2, w * 0.012);
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.105, eyeY - h * 0.04);
  ctx.lineTo(cx - w * 0.028, eyeY - h * 0.046);
  ctx.moveTo(cx + w * 0.028, eyeY - h * 0.046);
  ctx.lineTo(cx + w * 0.105, eyeY - h * 0.04);
  ctx.stroke();

  // Warm smile
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy - h * 0.005, w * 0.065, 0.05, Math.PI - 0.05);
  ctx.closePath();
  ctx.fill();

  // Soft photographic corner vignette on portrait
  const pVig = ctx.createRadialGradient(cx, y + h * 0.45, w * 0.22, cx, y + h * 0.5, w * 0.72);
  pVig.addColorStop(0, 'rgba(0,0,0,0)');
  pVig.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = pVig;
  ctx.fillRect(x, y, w, h);

  if (!isCircular) {
    const initials = name
      .split(/\s+/)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(x + 14, y + 14, 56, 36, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 20px ${STUDIO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, x + 42, y + 32);
  }
  ctx.restore();
}

export function updateHeaderCanvas(
  canvas: HTMLCanvasElement,
  entry: RankingItem,
  cfg: VideoTemplateConfig,
  _displayedVal: number,
  imageCache: Map<string, HTMLImageElement>,
  videoFrame?: HTMLVideoElement | null
) {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  // Full-width portrait frame (544x528 on 560x656) flush with nameplate width below
  const outerW = W - 16; // 544px wide (eliminates bare side pillar strips beside bezel)
  const outerH = 528;
  const outerX = Math.round((W - outerW) * 0.5);
  const outerY = 8;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(outerX, outerY, outerW, outerH);
  ctx.fillStyle = '#eef4fb';
  ctx.fillRect(outerX + 6, outerY + 6, outerW - 12, outerH - 12);
  if (videoFrame && videoFrame.readyState >= 2 && videoFrame.videoWidth > 0 && videoFrame.videoHeight > 0) {
    const r = computeVideoCoverContainRect(
      videoFrame.videoWidth,
      videoFrame.videoHeight,
      outerX + 10,
      outerY + 10,
      outerW - 20,
      outerH - 20,
      entry.videoFit ?? 'cover',
      0.08
    );
    ctx.drawImage(videoFrame, r.sx, r.sy, r.sw, r.sh, r.dx, r.dy, r.dw, r.dh);
  } else {
    drawPortraitOrAvatar(
      ctx,
      outerX + 10,
      outerY + 10,
      outerW - 20,
      outerH - 20,
      entry.name,
      entry.accentColor,
      imageCache,
      entry.imageUrl
    );
  }

  // Dark charcoal nameplate strip matching outerW cleanly below portrait/flag
  const plateW = W - 16;
  const plateY = outerY + outerH + 6;
  const plateH = Math.max(84, H - plateY - 8);
  ctx.fillStyle = '#182230';
  ctx.fillRect(8, plateY, plateW, plateH);
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(8, plateY, plateW, plateH);

  // Diagonal slanted blue country tag straddling bottom-right corner of 4:5 portrait frame
  const tagTop = outerY + outerH - 46;
  const tagBot = outerY + outerH - 2;
  const tagRight = outerX + outerW - 10;
  const tagLeftTop = tagRight - 196;
  const tagLeftBot = tagRight - 224;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(tagLeftTop, tagTop);
  ctx.lineTo(tagRight, tagTop);
  ctx.lineTo(tagRight, tagBot);
  ctx.lineTo(tagLeftBot, tagBot);
  ctx.closePath();
  ctx.fillStyle = '#1d4ed8';
  ctx.fill();
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(tagLeftTop, tagTop);
  ctx.lineTo(tagLeftBot, tagBot);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 22px ${STUDIO_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 4;
  ctx.fillText(entry.country.toUpperCase(), tagRight - 98, (tagTop + tagBot) * 0.5 + 1, 180);

  // Prominent Creator / Player / Country Name in bold white sans-serif
  const nameFontSize = entry.name.length > 16 ? 40 : entry.name.length > 11 ? 45 : 50;
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${nameFontSize}px ${STUDIO_FONT}`;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 6;
  ctx.fillText(entry.name, W / 2, plateY + plateH * 0.5 + 1, plateW - 24);
  ctx.restore();
}

export interface FlagPanelRenderResult {
  aspectRatio: number;
  hasTransparentCutout: boolean;
}

export const PORTRAIT_PANEL_WIDTH = 640;
export const PORTRAIT_PANEL_HEIGHT = 800; // Exact 4:5 ratio

/**
 * Draws a clean, thin, sharp-cornered rectangular frame flush inside a 4:5 portrait panel
 * so thickness stays strictly proportional to pillar width W with zero z-fighting.
 */
function drawPortraitPanelFrame(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const outerPx = Math.max(4, Math.round(w * 0.015)); // ~10px on 640px wide panel
  ctx.save();
  ctx.strokeStyle = 'rgba(15, 20, 28, 0.92)';
  ctx.lineWidth = outerPx * 2;
  ctx.strokeRect(0, 0, w, h);

  // Crisp subtle inner hairline edge for architectural finish
  const inset = outerPx + 1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = Math.max(1, Math.round(w * 0.003));
  ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  ctx.restore();
}

/**
 * Draws a restrained hairline edge around non-transparent rectangular logo cards
 * so they visually belong with portrait frames without cropping or distorting artwork.
 */
function drawLogoPanelHairline(ctx: CanvasRenderingContext2D, w: number, h: number, lightBg: boolean) {
  const bw = Math.max(2, Math.round(w * 0.005));
  ctx.save();
  ctx.strokeStyle = lightBg ? 'rgba(15, 23, 42, 0.28)' : 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = bw * 2;
  ctx.strokeRect(0, 0, w, h);
  ctx.restore();
}

export function updateBoldTilesFlagPanelCanvas(
  canvas: HTMLCanvasElement,
  entry: RankingItem,
  cfg: VideoTemplateConfig,
  imageCache: Map<string, HTMLImageElement>,
  videoFrame?: HTMLVideoElement | null,
  targetPanelAspect?: number
): FlagPanelRenderResult {
  const isFlagPanel = isFlagImageUrl(entry.imageUrl);
  const isLogoBadgePanel = isLogoImageUrl(entry.imageUrl);
  const logoCategory = isLogoBadgePanel ? getLogoCategory(entry.imageUrl) : 'other';
  const baseLogoCardAspect = isLogoBadgePanel ? getLogoCardAspectRatio(entry.imageUrl) : 4 / 3;
  const hasExplicitAspect =
    typeof targetPanelAspect === 'number' &&
    Number.isFinite(targetPanelAspect) &&
    targetPanelAspect > 0.35 &&
    targetPanelAspect < 3.5;
  const logoCardAspect = hasExplicitAspect ? targetPanelAspect : baseLogoCardAspect;
  const isRobloxIcon = Boolean(entry.imageUrl?.includes('/assets/games/roblox/'));
  const isLightLogoCard = logoCategory !== 'game';
  const logoTargetW = (logoCategory === 'club' || isRobloxIcon) && !hasExplicitAspect ? 640 : 768;
  const logoTargetH =
    (logoCategory === 'club' || isRobloxIcon) && !hasExplicitAspect
      ? 640
      : Math.max(256, Math.round(logoTargetW / logoCardAspect));
  const portraitTargetW = PORTRAIT_PANEL_WIDTH;
  const portraitTargetH = hasExplicitAspect
    ? Math.max(256, Math.round(portraitTargetW / targetPanelAspect))
    : PORTRAIT_PANEL_HEIGHT;
  const isPortraitPanel = !isFlagPanel && !isLogoBadgePanel;
  const isFlagTemplate = isFlagPanelEntry(entry);

  if (videoFrame && videoFrame.readyState >= 2 && videoFrame.videoWidth > 0 && videoFrame.videoHeight > 0) {
    if (isPortraitPanel) {
      if (canvas.width !== portraitTargetW) canvas.width = portraitTargetW;
      if (canvas.height !== portraitTargetH) canvas.height = portraitTargetH;
    } else if (isLogoBadgePanel) {
      if (canvas.width !== logoTargetW) canvas.width = logoTargetW;
      if (canvas.height !== logoTargetH) canvas.height = logoTargetH;
    }
    const vctx = canvas.getContext('2d')!;
    const W = canvas.width;
    const H = canvas.height;
    vctx.clearRect(0, 0, W, H);
    vctx.fillStyle = isPortraitPanel ? '#141922' : isLightLogoCard ? '#f8fafc' : '#0f172a';
    vctx.fillRect(0, 0, W, H);
    const r = computeVideoCoverContainRect(
      videoFrame.videoWidth,
      videoFrame.videoHeight,
      0,
      0,
      W,
      H,
      entry.videoFit ?? 'cover',
      isPortraitPanel ? 0.08 : 0.5
    );
    vctx.drawImage(videoFrame, r.sx, r.sy, r.sw, r.sh, r.dx, r.dy, r.dw, r.dh);
    if (isPortraitPanel) {
      drawPortraitPanelFrame(vctx, W, H);
    } else if (isLogoBadgePanel) {
      drawLogoPanelHairline(vctx, W, H, isLightLogoCard);
    }
    return { aspectRatio: W / Math.max(1, H), hasTransparentCutout: false };
  }

  const img = entry.imageUrl ? imageCache.get(entry.imageUrl) : undefined;
  if (img && img.complete && img.naturalWidth > 0 && isFlagPanel) {
    const prepared = prepareLoadedFlagImage(img, 768);
    if (prepared) {
      const usePanelAspect =
        !prepared.hasTransparentCutout &&
        hasExplicitAspect &&
        Math.abs(targetPanelAspect - prepared.aspectRatio) > 0.02;
      const outAspect = usePanelAspect ? targetPanelAspect : prepared.aspectRatio;
      const targetW = 768;
      const targetH = Math.max(256, Math.round(targetW / outAspect));
      if (canvas.width !== targetW) canvas.width = targetW;
      if (canvas.height !== targetH) canvas.height = targetH;
      const fctx = canvas.getContext('2d')!;
      fctx.clearRect(0, 0, targetW, targetH);
      fctx.imageSmoothingEnabled = true;
      fctx.imageSmoothingQuality = 'high';
      if (usePanelAspect) {
        // Cover-crop cleanly without stretching when short pillar panel ratio differs slightly
        const srcW = prepared.source.width;
        const srcH = prepared.source.height;
        const srcRatio = srcW / srcH;
        let sx = 0;
        let sy = 0;
        let sw = srcW;
        let sh = srcH;
        if (srcRatio > outAspect) {
          sw = srcH * outAspect;
          sx = (srcW - sw) * 0.5;
        } else {
          sh = srcW / outAspect;
          sy = (srcH - sh) * 0.5;
        }
        fctx.drawImage(prepared.source, sx, sy, sw, sh, 0, 0, targetW, targetH);
      } else {
        // Edge-to-edge native aspect ratio draw: zero black/white borders or sidebars
        fctx.drawImage(prepared.source, 0, 0, targetW, targetH);
      }
      return {
        aspectRatio: prepared.aspectRatio,
        hasTransparentCutout: prepared.hasTransparentCutout,
      };
    }
  }

  // Fallback for flag datasets when SVG is not yet loaded: render edge-to-edge transparent (no dark box/bars)
  if (isFlagTemplate && (!img || !img.complete || img.naturalWidth <= 0) && !entry.imageUrl?.includes('/assets/clubs/') && !entry.imageUrl?.includes('/assets/games/') && !entry.imageUrl?.includes('/assets/tech/')) {
    const outAspect = hasExplicitAspect ? targetPanelAspect : DEFAULT_FLAG_ASPECT_RATIO;
    const targetW = 768;
    const targetH = Math.round(targetW / outAspect);
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
    const fctx = canvas.getContext('2d')!;
    fctx.clearRect(0, 0, targetW, targetH);
    const scratch = getSharedScratchCanvas(512, 342);
    const sctx = scratch.getContext('2d');
    if (sctx) {
      sctx.save();
      sctx.clearRect(0, 0, 512, 342);
      sctx.scale(2, 2);
      drawFallbackCountryFlag2D(sctx, entry.country);
      sctx.restore();
      fctx.drawImage(scratch, 0, 0, targetW, targetH);
    }
    return {
      aspectRatio: DEFAULT_FLAG_ASPECT_RATIO,
      hasTransparentCutout: entry.country.trim().toLowerCase().includes('nepal'),
    };
  }

  // Enforce exact category canvas dimensions for portraits (4:5 or adapted short-pillar ratio) and logo cards
  if (isPortraitPanel) {
    if (canvas.width !== portraitTargetW) canvas.width = portraitTargetW;
    if (canvas.height !== portraitTargetH) canvas.height = portraitTargetH;
  } else if (isLogoBadgePanel) {
    if (canvas.width !== logoTargetW) canvas.width = logoTargetW;
    if (canvas.height !== logoTargetH) canvas.height = logoTargetH;
  }

  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const innerX = 0;
  const innerY = 0;
  const innerW = W;
  const innerH = H;

  ctx.save();
  ctx.fillStyle = isPortraitPanel ? '#1b222e' : isLightLogoCard ? '#f8fafc' : '#0f172a';
  ctx.fillRect(innerX, innerY, innerW, innerH);

  if (img && img.complete && img.naturalWidth > 0) {
    const src = getDownscaledImageSource(img, MAX_CACHED_IMAGE_DIMENSION);
    const srcW = src instanceof HTMLCanvasElement ? src.width : img.naturalWidth;
    const srcH = src instanceof HTMLCanvasElement ? src.height : img.naturalHeight;
    const imgRatio = srcW / srcH;
    const boxRatio = innerW / innerH;
    if (isLogoBadgePanel) {
      if (isRobloxIcon) {
        // Full-bleed 512x512 Roblox game icon: edge-to-edge 1:1 draw, or centered cover-crop on short adapted pillars
        let sx = 0;
        let sy = 0;
        let sw = srcW;
        let sh = srcH;
        if (imgRatio > boxRatio) {
          sw = srcH * boxRatio;
          sx = (srcW - sw) * 0.5;
        } else if (imgRatio < boxRatio) {
          sh = srcW / boxRatio;
          sy = (srcH - sh) * 0.5;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(src, sx, sy, sw, sh, innerX, innerY, innerW, innerH);
        drawLogoPanelHairline(ctx, innerW, innerH, false);
        ctx.restore();
        return { aspectRatio: logoCardAspect, hasTransparentCutout: false };
      }
      // Uniform category card (1:1 clubs, 4:3 tech/games/other) with strict contain fit and hairline frame
      // so every company/club/game logo within the same dataset has identical card dimensions and zero distortion.
      const padScale = logoCategory === 'game' ? 0.88 : 0.86;
      const availW = innerW * padScale;
      const availH = innerH * padScale;
      let dw = availW;
      let dh = dw / imgRatio;
      if (dh > availH) {
        dh = availH;
        dw = dh * imgRatio;
      }
      const dx = (innerW - dw) * 0.5;
      const dy = (innerH - dh) * 0.5;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, dx, dy, dw, dh);
      drawLogoPanelHairline(ctx, innerW, innerH, isLightLogoCard);
      ctx.restore();
      return { aspectRatio: logoCardAspect, hasTransparentCutout: false };
    }

    // For human portraits, use a clean top-biased cover crop so head/face stay centered inside 4:5 frame
    let sx = 0;
    let sy = 0;
    let sw = srcW;
    let sh = srcH;
    if (imgRatio > boxRatio) {
      sw = srcH * boxRatio;
      sx = (srcW - sw) * 0.5;
    } else {
      sh = srcW / boxRatio;
      sy = Math.max(0, (srcH - sh) * 0.08);
    }
    ctx.drawImage(src, sx, sy, sw, sh, innerX, innerY, innerW, innerH);
    drawPortraitPanelFrame(ctx, innerW, innerH);
    ctx.restore();
    return { aspectRatio: W / Math.max(1, H), hasTransparentCutout: false };
  }

  if (isLogoBadgePanel) {
    // Avoid flashing a cartoon person avatar while a club/game/tech logo image is still loading.
    ctx.fillStyle = isLightLogoCard ? '#f8fafc' : '#0f172a';
    ctx.fillRect(innerX, innerY, innerW, innerH);
    const accent = entry.accentColor || '#334155';
    ctx.fillStyle = accent;
    ctx.fillRect(innerX, innerY, innerW, Math.max(10, Math.round(innerH * 0.08)));
    const initials = entry.name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
    ctx.fillStyle = isLightLogoCard ? '#0f172a' : '#f8fafc';
    ctx.font = `900 ${Math.round(Math.min(innerW, innerH) * 0.36)}px "Inter", "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials || 'LG', innerX + innerW * 0.5, innerY + innerH * 0.54);
    drawLogoPanelHairline(ctx, innerW, innerH, isLightLogoCard);
    ctx.restore();
    return { aspectRatio: logoCardAspect, hasTransparentCutout: false };
  }

  drawPortraitOrAvatar(
    ctx,
    innerX,
    innerY,
    innerW,
    innerH,
    entry.name,
    entry.accentColor,
    imageCache,
    undefined
  );
  drawPortraitPanelFrame(ctx, innerW, innerH);
  ctx.restore();
  return { aspectRatio: W / Math.max(1, H), hasTransparentCutout: false };
}

export function updateBoldTilesTextStripCanvas(
  canvas: HTMLCanvasElement,
  text: string,
  variant: 'name' | 'unit',
  customColorHex?: string
) {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const label = text.trim();
  if (!label) return;

  const isName = variant === 'name';
  let fontPx = isName ? Math.round(H * 0.72) : Math.round(H * 0.84);
  ctx.font = `800 ${fontPx}px ${BOLD_TILES_FONT}`;
  const maxTextW = W - 40;
  const measured = ctx.measureText(label).width;
  if (measured > maxTextW) {
    fontPx = Math.max(32, Math.floor((fontPx * maxTextW) / measured));
    ctx.font = `800 ${fontPx}px ${BOLD_TILES_FONT}`;
  }

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  // Soft drop shadow + crisp dark outline for contrast on any bright pillar color
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = Math.round(fontPx * 0.14);
  ctx.shadowOffsetY = Math.round(fontPx * 0.06);

  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = Math.max(8, Math.round(fontPx * 0.2));
  ctx.strokeText(label, W * 0.5, H * 0.52, maxTextW);

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = customColorHex || '#ffffff';
  ctx.fillText(label, W * 0.5, H * 0.52, maxTextW);
  ctx.restore();
}

export function updateBoldTilesNameCanvas(
  canvas: HTMLCanvasElement,
  rawName: string,
  maxLines = 2,
  showVerifiedBadge = false
): { lineCount: 1 | 2 } {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const label = rawName.trim().toUpperCase();
  if (!label) return { lineCount: 1 };

  // Reserve room for optional verified badge next to the text
  const badgeReserve = showVerifiedBadge ? Math.round(H * 0.34) : 0;
  const maxTextW = Math.max(200, W - 48 - badgeReserve);
  const idealFontPx = Math.round(H * 0.36);
  const minFontPx = Math.max(40, Math.round(H * 0.24));
  const wrapped = wrapLabelNameLines(
    label,
    maxTextW,
    idealFontPx,
    minFontPx,
    (txt, px) => {
      ctx.font = `900 ${px}px ${BOLD_TILES_FONT}`;
      return ctx.measureText(txt).width;
    },
    maxLines
  );

  const lineCount: 1 | 2 = wrapped.lines.length >= 2 ? 2 : 1;
  ctx.save();
  ctx.font = `900 ${wrapped.fontPx}px ${BOLD_TILES_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  const badgeRadius = Math.max(18, Math.round(wrapped.fontPx * 0.34));
  const badgeGap = Math.max(10, Math.round(wrapped.fontPx * 0.16));
  const shiftLeft = showVerifiedBadge ? (badgeRadius * 2 + badgeGap) * 0.5 : 0;
  const textCenterX = W * 0.5 - shiftLeft;

  const totalH = wrapped.lines.length * wrapped.lineHeightPx;
  const startY = H * 0.5 - totalH * 0.5 + wrapped.lineHeightPx * 0.5;
  const strokeW = Math.max(10, Math.round(wrapped.fontPx * 0.19));

  let badgeTargetX = W * 0.5;
  let badgeTargetY = startY;

  wrapped.lines.forEach((line, idx) => {
    const ly = startY + idx * wrapped.lineHeightPx;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = Math.round(wrapped.fontPx * 0.16);
    ctx.shadowOffsetY = Math.round(wrapped.fontPx * 0.06);
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = strokeW;
    ctx.strokeText(line, textCenterX, ly, maxTextW);

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(line, textCenterX, ly, maxTextW);

    if (idx === wrapped.lines.length - 1) {
      const renderedW = Math.min(maxTextW, ctx.measureText(line).width);
      badgeTargetX = textCenterX + renderedW * 0.5 + badgeGap + badgeRadius;
      badgeTargetY = ly;
    }
  });

  if (showVerifiedBadge) {
    const bx = Math.min(W - badgeRadius - 10, badgeTargetX);
    const by = badgeTargetY;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.arc(bx, by, badgeRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#1d9bf0';
    ctx.fill();
    ctx.lineWidth = Math.max(4, Math.round(badgeRadius * 0.16));
    ctx.strokeStyle = '#09090b';
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.beginPath();
    ctx.moveTo(bx - badgeRadius * 0.42, by + badgeRadius * 0.02);
    ctx.lineTo(bx - badgeRadius * 0.1, by + badgeRadius * 0.34);
    ctx.lineTo(bx + badgeRadius * 0.44, by - badgeRadius * 0.3);
    ctx.strokeStyle = '#ffffff';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(5, Math.round(badgeRadius * 0.22));
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
  return { lineCount };
}

export function updateMysteryFlagPanelCanvas(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const border = 14;
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, W, H);

  const innerX = border;
  const innerY = border;
  const innerW = W - border * 2;
  const innerH = H - border * 2;

  const grad = ctx.createRadialGradient(
    W * 0.5,
    H * 0.46,
    24,
    W * 0.5,
    H * 0.5,
    W * 0.55
  );
  grad.addColorStop(0, '#7f1d1d');
  grad.addColorStop(0.55, '#1e1b4b');
  grad.addColorStop(1, '#09090b');
  ctx.fillStyle = grad;
  ctx.fillRect(innerX, innerY, innerW, innerH);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.font = `900 ${Math.round(H * 0.62)}px ${BOLD_TILES_FONT}`;
  ctx.shadowColor = 'rgba(250, 204, 21, 0.45)';
  ctx.shadowBlur = 24;
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 18;
  ctx.strokeText('?', W * 0.5, H * 0.52);
  ctx.fillStyle = '#ffd21f';
  ctx.fillText('?', W * 0.5, H * 0.52);
  ctx.restore();
}

export function createMysteryFlagTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 320);
  grad.addColorStop(0, '#991b1b');
  grad.addColorStop(0.5, '#7f1d1d');
  grad.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 320);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 220px ${BOLD_TILES_FONT}`;
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 18;
  ctx.strokeText('?', 264, 168);
  ctx.fillStyle = '#ffd21f';
  ctx.fillText('?', 264, 168);
  ctx.scale(2, 2);
  drawFlagClothOverlay(ctx);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function updateScaleBadgeCanvas(canvas: HTMLCanvasElement, labelText: string) {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const text = labelText.trim().toUpperCase();
  if (!text) return;

  ctx.save();
  const padX = 24;
  const padY = 14;
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(padX, padY, W - padX * 2, H - padY * 2, 26);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(padX, padY, W - padX * 2, H - padY * 2, 26);
  ctx.stroke();

  let fontPx = Math.round(H * 0.42);
  ctx.font = `900 ${fontPx}px ${BOLD_TILES_FONT}`;
  const maxTextW = W - padX * 2 - 48;
  const measured = ctx.measureText(text).width;
  if (measured > maxTextW) {
    fontPx = Math.max(24, Math.floor((fontPx * maxTextW) / measured));
    ctx.font = `900 ${fontPx}px ${BOLD_TILES_FONT}`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd21f';
  ctx.fillText(text, W * 0.5, H * 0.53, maxTextW);
}

export function updateRatioBadgeCanvas(
  canvas: HTMLCanvasElement,
  labelText: string
) {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const text = labelText.trim().toUpperCase();
  if (!text) return;

  ctx.save();
  const padX = 24;
  const padY = 10;
  ctx.fillStyle = 'rgba(9, 9, 11, 0.86)';
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.75)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(padX, padY, W - padX * 2, H - padY * 2, (H - padY * 2) * 0.48);
  ctx.fill();
  ctx.stroke();

  let fontPx = Math.round(H * 0.48);
  ctx.font = `800 ${fontPx}px ${BOLD_TILES_FONT}`;
  const maxTextW = W - padX * 2 - 44;
  const measured = ctx.measureText(text).width;
  if (measured > maxTextW) {
    fontPx = Math.max(22, Math.floor((fontPx * maxTextW) / measured));
    ctx.font = `800 ${fontPx}px ${BOLD_TILES_FONT}`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde047';
  ctx.fillText(text, W * 0.5, H * 0.52, maxTextW);
  ctx.restore();
}

export function createFlagPanelDropShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 384);

  const pad = 42;
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 18, 0.78)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetX = 6;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = 'rgba(2, 6, 18, 0.68)';
  ctx.beginPath();
  ctx.roundRect(pad, pad * 0.78, 512 - pad * 2, 384 - pad * 1.78, 12);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBoldTilesTopCapTexture(
  maxAnisotropy = 4,
  textureSize = 1024
): THREE.CanvasTexture {
  const set = createThemePillarTextures('boldTiles', maxAnisotropy, '#0ea5e9', textureSize);
  set.bumpMap.dispose();
  set.normalMap.dispose();
  set.roughnessMap.dispose();
  set.emissiveMap?.dispose();
  return set.map;
}

export function updateCalloutCanvas(
  canvas: HTMLCanvasElement,
  callout?: string,
  subBadge?: string,
  revealRatio = 1,
  theme?: ThemeId
) {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const s = W / 768; // 768x500 native high-res (~1.5x of legacy 512px)
  const hasCallout = Boolean(callout && callout.trim().length > 0);
  const hasBadge = Boolean(subBadge && subBadge.trim().length > 0);
  const pad = Math.round(14 * s);
  const boxW = W - pad * 2;
  const mainH = hasCallout ? (hasBadge ? Math.round(284 * s) : H - pad * 2) : 0;

  if (theme === 'boldTiles') {
    const fullParts: string[] = [];
    if (hasCallout && callout) {
      const clean = callout.trim().toUpperCase();
      const vis = Math.max(1, Math.round(clean.length * Math.max(0, Math.min(1, revealRatio))));
      fullParts.push(clean.slice(0, vis));
    }
    if (hasBadge && subBadge) {
      fullParts.push(subBadge.trim().toUpperCase());
    }
    const combinedText = fullParts.join(' • ');
    if (!combinedText) return;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = Math.round(14 * s);
    ctx.shadowOffsetY = Math.round(5 * s);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(pad, pad, boxW, H - pad * 2, Math.round(22 * s));
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,255,255,0.82)';
    ctx.lineWidth = Math.max(3, Math.round(4.5 * s));
    ctx.beginPath();
    ctx.roundRect(pad, pad, boxW, H - pad * 2, Math.round(20 * s));
    ctx.stroke();

    const maxLineW = boxW - Math.round(44 * s);
    const wrapWithSize = (px: number): string[] => {
      ctx.font = `900 ${px}px ${BOLD_TILES_FONT}`;
      const words = combinedText.split(' ');
      const out: string[] = [];
      let cur = '';
      for (const w of words) {
        const tst = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(tst).width > maxLineW && cur) {
          out.push(cur);
          cur = w;
        } else {
          cur = tst;
        }
      }
      if (cur) out.push(cur);
      return out;
    };

    // Much larger readable bold text inside the taller card
    let fontPx = Math.round((combinedText.length > 36 ? 58 : combinedText.length > 22 ? 66 : 74) * s);
    let lines = wrapWithSize(fontPx);
    const innerAvailH = Math.max(60, H - pad * 2 - Math.round(22 * s));
    while (lines.length > 3 && fontPx > 34) {
      fontPx -= 3;
      lines = wrapWithSize(fontPx);
    }
    const maxPxForLines = Math.floor(innerAvailH / Math.max(1, lines.length * 1.15));
    if (fontPx > maxPxForLines) {
      fontPx = Math.max(32, maxPxForLines);
      lines = wrapWithSize(fontPx);
    }
    const lineStep = Math.round(fontPx * 1.15);

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${fontPx}px ${BOLD_TILES_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.42)';
    ctx.shadowBlur = Math.round(6 * s);
    ctx.shadowOffsetY = Math.round(3 * s);

    const sy = H * 0.505 - ((lines.length - 1) * lineStep) / 2;
    lines.slice(0, 3).forEach((l, i) => ctx.fillText(l, W * 0.5, sy + i * lineStep, maxLineW));
    ctx.restore();
    return;
  }

  if (hasCallout && callout) {
    // Rich crimson-to-amber fact plaque with crisp highlight border and subtle depth shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = Math.round(16 * s);
    ctx.shadowOffsetY = Math.round(6 * s);
    const cardGrad = ctx.createLinearGradient(pad, pad, W - pad, pad + mainH);
    cardGrad.addColorStop(0, '#dc2626');
    cardGrad.addColorStop(1, '#ea580c');
    ctx.fillStyle = cardGrad;
    ctx.beginPath();
    ctx.roundRect(pad, pad, boxW, mainH, Math.round(22 * s));
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = Math.max(3, Math.round(5 * s));
    ctx.beginPath();
    ctx.roundRect(pad, pad, boxW, mainH, Math.round(22 * s));
    ctx.stroke();

    const fullText = callout.trim().toUpperCase();
    const visibleLen = Math.max(
      0,
      Math.round(fullText.length * Math.max(0, Math.min(1, revealRatio)))
    );
    const partialText = fullText.slice(0, visibleLen);

    // 1.5x larger bold typography (46px @768w -> readable on mobile)
    const fontPx = Math.round(45 * s);
    const lineStep = Math.round(54 * s);
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${fontPx}px ${STUDIO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.42)';
    ctx.shadowBlur = Math.round(6 * s);
    ctx.shadowOffsetY = Math.round(2 * s);

    const words = partialText.split(' ');
    const lines: string[] = [];
    let cur = '';
    const maxLineW = boxW - Math.round(64 * s);
    for (const w of words) {
      const tst = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(tst).width > maxLineW && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = tst;
      }
    }
    if (cur) lines.push(cur);
    const sy = pad + mainH / 2 - ((lines.length - 1) * lineStep) / 2;
    lines.forEach((l, i) => ctx.fillText(l, W / 2, sy + i * lineStep, maxLineW));
    ctx.restore();
  }

  if (hasBadge && subBadge) {
    const badgeY = hasCallout ? pad + mainH + Math.round(18 * s) : pad;
    const badgeH = H - badgeY - pad;
    const parts = subBadge.trim().split(/\s+/);
    const num = parts[0] || subBadge;
    const label = parts.slice(1).join(' ');

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = Math.round(14 * s);
    ctx.shadowOffsetY = Math.round(5 * s);

    if (label) {
      const leftW = Math.round(boxW * 0.41);
      const rightW = boxW - leftW - Math.round(10 * s);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(pad, badgeY, leftW, badgeH, Math.round(18 * s));
      ctx.fill();
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.roundRect(pad + leftW + Math.round(10 * s), badgeY, rightW, badgeH, Math.round(18 * s));
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = Math.max(2, Math.round(4 * s));
      ctx.beginPath();
      ctx.roundRect(pad, badgeY, leftW, badgeH, Math.round(18 * s));
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(pad + leftW + Math.round(10 * s), badgeY, rightW, badgeH, Math.round(18 * s));
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = Math.round(5 * s);
      ctx.fillStyle = '#fde047';
      ctx.font = `800 ${Math.round(58 * s)}px ${STUDIO_FONT}`;
      ctx.fillText(num, pad + leftW / 2, badgeY + badgeH / 2 + 2, leftW - Math.round(24 * s));

      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(40 * s)}px ${STUDIO_FONT}`;
      ctx.fillText(
        label.toUpperCase(),
        pad + leftW + Math.round(10 * s) + rightW / 2,
        badgeY + badgeH / 2 + 2,
        rightW - Math.round(28 * s)
      );
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(pad, badgeY, boxW, badgeH, Math.round(18 * s));
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = Math.max(2, Math.round(4 * s));
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fde047';
      ctx.font = `800 ${Math.round(54 * s)}px ${STUDIO_FONT}`;
      ctx.fillText(num.toUpperCase(), W / 2, badgeY + badgeH / 2 + 2, boxW - Math.round(40 * s));
    }
    ctx.restore();
  }
}

export function createCalloutTexture(callout?: string, subBadge?: string): THREE.CanvasTexture {
  const hasCallout = Boolean(callout && callout.trim().length > 0);
  const hasBadge = Boolean(subBadge && subBadge.trim().length > 0);
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = hasCallout && hasBadge ? 500 : hasBadge ? 220 : 320;
  updateCalloutCanvas(canvas, callout, subBadge, 1);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
