import * as THREE from 'three';
import type { RankingItem, VideoTemplateConfig } from '../types/template';
import { createFlagClothSim, updateClothSimAtTime } from '../utils/cloth';
import {
  DEFAULT_LADDER_COUNT,
  getSortedContenderIndices,
  MAX_LADDER_COUNT,
  MIN_LADDER_COUNT,
  parseHeadlineWordsForLayout,
  resolveDistinctThumbnailColors,
  type ThumbnailOptions,
} from '../utils/thumbnailAnalyzer';
import {
  isThumbnailPromptStyle,
  THUMBNAIL_PROMPT_MAP,
  type ThumbnailPromptStyleId,
} from '../utils/thumbnailPrompts';
import { renderMegaDuelThumbnail } from './megaDuelRenderer';
import {
  buildHandOnPhoneScene,
  createCloudBankAndSunbeamsGroup,
  createFlatSmartphoneProp,
  createGoldMetalCapGroup,
  createSpotlightBeamCone,
  drawBlankRoundedDarkPanelCanvas,
  drawGlowingRedQuestionPanel,
  getPromptCameraPreset,
  type PromptCameraPreset,
} from './thumbnailPromptScenes';
import { resolveBoldTileColors } from '../utils/timeline';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { createBeveledPillarShaftGeometry } from './architecture';
import { createCinematicEnvironment } from './environment';
import {
  attachPillarStyle3DAccents,
  createCityRooftopSkyline,
  createPillarStyleBasePool,
  createStyledPillarMaterials,
  createUnifiedFloorReflectorShader,
  type PillarMaterialInstanceSet,
} from './lookMaterials';
import {
  computeLightingParams,
  resolveLightingEffects,
} from './lightingEffects';
import {
  resolveEffectiveLook,
  resolvePillarColorPairs,
} from './lookStyles';
import { resolveEffectiveSky } from './skyModes';
import {
  createPostProcessingPipeline,
  markCrispOverlaySubtree,
} from './postprocessing';
import {
  BOLD_TILES_FONT,
  createFlagPanelDropShadowTexture,
  createFlagTexture,
  drawPortraitOrAvatar,
  getFlagAssetUrl,
  updateBoldTilesFlagPanelCanvas,
  updateFlagTextureFromImage,
  type FlagPanelRenderResult,
} from './textures';
import {
  computeFlagPanelDimensions,
  DEFAULT_FLAG_ASPECT_RATIO,
  resolveRooftopFlagAspectRatio,
} from './flagUtils';
import {
  createPooledText3DLine,
  createText3DGlyphCache,
} from './text3d';

const THUMB_CONDENSED_FONT = '"Barlow Condensed", "Impact", "Arial Narrow", sans-serif';

interface SharedGlContext {
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
}

let sharedGl: SharedGlContext | null = null;

function detectThumbnailSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Microsoft Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getSharedThumbnailRenderer(width: number, height: number): SharedGlContext {
  if (!sharedGl) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const isSoftwareGl = detectThumbnailSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    sharedGl = { canvas, renderer, isSoftwareGl };
  }

  if (sharedGl.canvas.width !== width || sharedGl.canvas.height !== height) {
    sharedGl.canvas.width = width;
    sharedGl.canvas.height = height;
  }
  sharedGl.renderer.setPixelRatio(1);
  sharedGl.renderer.setSize(width, height, false);
  return sharedGl;
}

async function ensureImagesLoaded(
  urls: string[],
  imageCache: Map<string, HTMLImageElement>
): Promise<void> {
  const uniqueUrls = Array.from(new Set(urls.filter(Boolean)));
  await Promise.all(
    uniqueUrls.map(
      (url) =>
        new Promise<void>((resolve) => {
          const cached = imageCache.get(url);
          if (cached && cached.complete && cached.naturalWidth > 0) {
            resolve();
            return;
          }
          const img = cached ?? new Image();
          if (!cached) {
            img.crossOrigin = 'anonymous';
            img.src = url;
            imageCache.set(url, img);
          }
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            resolve();
          };
          img.addEventListener('load', finish, { once: true });
          img.addEventListener('error', finish, { once: true });
          setTimeout(finish, 2200);
        })
    )
  );
}

async function ensureThumbnailFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.race([
      Promise.all([
        document.fonts.ready,
        document.fonts.load('900 120px "Barlow Condensed"'),
        document.fonts.load('800 64px "Montserrat"'),
        document.fonts.load('900 140px "Montserrat"'),
      ]),
      new Promise((resolve) => setTimeout(resolve, 1200)),
    ]);
  } catch {
    // Fallback gracefully to system condensed font if font API fails
  }
}

function renderThumbnailItemPanelCanvas(
  canvas: HTMLCanvasElement,
  entry: RankingItem,
  config: VideoTemplateConfig,
  isFlagEntry: boolean,
  imageCache: Map<string, HTMLImageElement>
): FlagPanelRenderResult {
  if (isFlagEntry) {
    return updateBoldTilesFlagPanelCanvas(canvas, entry, config, imageCache);
  }

  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const border = Math.max(10, Math.round(W * 0.02));
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, W, H);

  const innerX = border;
  const innerY = border;
  const innerW = W - border * 2;
  const innerH = H - border * 2;

  const img = entry.imageUrl ? imageCache.get(entry.imageUrl) : undefined;
  if (img && img.complete && img.naturalWidth > 0) {
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = innerW / innerH;
    if (entry.imageUrl?.includes('/assets/games/') || entry.imageUrl?.includes('/assets/clubs/')) {
      const isClubLogo = Boolean(entry.imageUrl?.includes('/assets/clubs/'));
      if (isClubLogo) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(innerX, innerY, innerW, innerH);
      }
      const pad = isClubLogo ? 0.84 : 0.9;
      const availW = innerW * pad;
      const availH = innerH * pad;
      let dw = availW;
      let dh = dw / imgRatio;
      if (dh > availH) {
        dh = availH;
        dw = dh * imgRatio;
      }
      const dx = innerX + (innerW - dw) * 0.5;
      const dy = innerY + (innerH - dh) * 0.5;
      ctx.drawImage(img, dx, dy, dw, dh);
      return { aspectRatio: W / Math.max(1, H), hasTransparentCutout: false };
    }
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;
    if (imgRatio > boxRatio) {
      sw = img.naturalHeight * boxRatio;
      sx = (img.naturalWidth - sw) * 0.5;
    } else {
      sh = img.naturalWidth / boxRatio;
      sy = Math.max(0, (img.naturalHeight - sh) * 0.08);
    }
    ctx.drawImage(img, sx, sy, sw, sh, innerX, innerY, innerW, innerH);
    return { aspectRatio: W / Math.max(1, H), hasTransparentCutout: false };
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
  return { aspectRatio: W / Math.max(1, H), hasTransparentCutout: false };
}

function drawMysteryQuestionPanel(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const border = Math.max(10, Math.round(W * 0.022));
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#18181b';
  ctx.fillRect(border, border, W - border * 2, H - border * 2);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = Math.max(4, Math.round(W * 0.008));
  ctx.strokeRect(
    border * 1.8,
    border * 1.8,
    W - border * 3.6,
    H - border * 3.6
  );

  ctx.save();
  const fontPx = Math.round(H * 0.8);
  ctx.font = `900 ${fontPx}px ${THUMB_CONDENSED_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = Math.max(10, Math.round(fontPx * 0.09));
  ctx.strokeText('?', W * 0.5, H * 0.54);
  ctx.fillStyle = '#ffd21f';
  ctx.fillText('?', W * 0.5, H * 0.54);
  ctx.restore();
}

function drawPillarNameStripCanvas(canvas: HTMLCanvasElement, name: string): void {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const label = name.trim().toUpperCase();
  if (!label) return;

  let fontPx = Math.round(H * 0.72);
  ctx.font = `800 ${fontPx}px ${BOLD_TILES_FONT}`;
  const maxW = W - 20;
  const width = ctx.measureText(label).width;
  if (width > maxW) {
    fontPx = Math.max(28, Math.floor((fontPx * maxW) / width));
    ctx.font = `800 ${fontPx}px ${BOLD_TILES_FONT}`;
  }

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = Math.round(fontPx * 0.12);
  ctx.shadowOffsetY = Math.round(fontPx * 0.06);
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = Math.max(10, Math.round(fontPx * 0.22));
  ctx.strokeText(label, W * 0.5, H * 0.52, maxW);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, W * 0.5, H * 0.52, maxW);
  ctx.restore();
}

function drawNo1BigNumberCanvas(canvas: HTMLCanvasElement, text: string): void {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const label = text.trim().toUpperCase();
  if (!label) return;

  const maxW = W - 44;
  let fontPx = Math.round(H * 0.8);
  ctx.font = `900 ${fontPx}px ${THUMB_CONDENSED_FONT}`;
  while (ctx.measureText(label).width > maxW && fontPx > 44) {
    fontPx -= 4;
    ctx.font = `900 ${fontPx}px ${THUMB_CONDENSED_FONT}`;
  }

  ctx.save();
  ctx.font = `900 ${fontPx}px ${THUMB_CONDENSED_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.shadowColor = 'rgba(0,0,0,0.58)';
  ctx.shadowBlur = Math.round(fontPx * 0.14);
  ctx.shadowOffsetY = Math.round(fontPx * 0.06);
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = Math.max(18, Math.round(fontPx * 0.16));
  ctx.strokeText(label, W * 0.5, H * 0.52, maxW);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#ffd21f';
  ctx.fillText(label, W * 0.5, H * 0.52, maxW);
  ctx.restore();
}

function findWorldYForScreenFraction(
  camera: THREE.PerspectiveCamera,
  worldX: number,
  worldZ: number,
  fracFromTop: number
): number {
  let lo = 0;
  let hi = 30;
  const targetNdcY = 1 - 2 * fracFromTop;
  const tmp = new THREE.Vector3();
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) * 0.5;
    tmp.set(worldX, mid, worldZ).project(camera);
    if (tmp.y < targetNdcY) lo = mid;
    else hi = mid;
  }
  return (lo + hi) * 0.5;
}

const LADDER_CAM_POS = new THREE.Vector3(-4.1, 0.78, 6.55);
const LADDER_CAM_LOOK = new THREE.Vector3(-0.2, 4.68, -0.45);
const LADDER_CAM_FOV = 60;

interface PillarSpec {
  rank: number;
  item: RankingItem;
  color: string;
  height: number;
  width: number;
  depth: number;
  x: number;
  baseY?: number;
  z: number;
  rotY: number;
  isMystery: boolean;
  isGlowingRedMystery?: boolean;
  hideRoofFlag: boolean;
  showName: boolean;
  showBigNumberOnFace?: boolean;
  goldMetalCap?: boolean;
  metalFinish?: 'gold' | 'silver' | 'bronze';
  dimInShade?: boolean;
  skipRankBadge?: boolean;
  goldHaloOnly?: boolean;
}

function resolveSelectedSlots(
  config: VideoTemplateConfig,
  options: ThumbnailOptions,
  targetCount: number
): Array<{ item: RankingItem; color: string }> {
  const clampedCount = Math.max(1, Math.min(targetCount, config.items.length));
  const fallbackIndices = getSortedContenderIndices(config.items, config.items.length);
  const autoColors = resolveDistinctThumbnailColors(config.items, fallbackIndices);
  const fallbackItemColors = resolveBoldTileColors(config.items);

  const chosenIndices: number[] = [];
  for (let i = 0; i < clampedCount; i++) {
    const candidate = options.featuredIndices[i];
    if (
      typeof candidate === 'number' &&
      candidate >= 0 &&
      candidate < config.items.length &&
      !chosenIndices.includes(candidate)
    ) {
      chosenIndices.push(candidate);
    }
  }
  for (const fb of fallbackIndices) {
    if (chosenIndices.length >= clampedCount) break;
    if (!chosenIndices.includes(fb)) chosenIndices.push(fb);
  }

  return chosenIndices
    .map((itemIdx, slotIdx) => ({
      item: config.items[itemIdx],
      color:
        options.pillarColors[slotIdx] ||
        autoColors[slotIdx] ||
        fallbackItemColors[itemIdx] ||
        '#1d4ed8',
    }))
    .sort((a, b) => b.item.value - a.item.value);
}

function buildPromptPillarSpecs(
  style: ThumbnailPromptStyleId,
  config: VideoTemplateConfig,
  options: ThumbnailOptions,
  camPreset: PromptCameraPreset
): PillarSpec[] {
  const preset = THUMBNAIL_PROMPT_MAP[style];
  const count = Math.max(1, Math.min(preset.pillarCount, config.items.length));
  const sortedSlots = resolveSelectedSlots(config, options, count);
  const N = sortedSlots.length;
  if (N === 0) return [];

  const camPos = camPreset.position;
  const maxVal = Math.max(0.0001, sortedSlots[0].item.value);
  const fallbackPalette = preset.defaultColors;
  const pickColor = (i: number, overrideHex?: string) =>
    overrideHex ??
    options.pillarColors[i] ??
    fallbackPalette[i % fallbackPalette.length] ??
    sortedSlots[i].color;

  if (style === 'giantNo1') {
    const camFwd = new THREE.Vector3().subVectors(camPreset.lookAt, camPos).normalize();
    const camRight = new THREE.Vector3().crossVectors(camFwd, new THREE.Vector3(0, 1, 0)).normalize();
    const fwdXZ = new THREE.Vector3(camFwd.x, 0, camFwd.z).normalize();
    const anchor = new THREE.Vector3(camPreset.lookAt.x, 0, camPreset.lookAt.z);

    const span = 18.8;
    const stepUnit = span / Math.max(1, N - 1);
    const baseW = THREE.MathUtils.clamp(stepUnit * 0.62, 0.92, 1.85);
    const widths = sortedSlots.map((_, i) => (i === 0 ? 4.65 : baseW * THREE.MathUtils.lerp(1.04, 0.9, i / Math.max(1, N - 1))));
    const gap = 0.28;
    const us = new Array<number>(N);
    us[0] = 8.15;
    for (let i = 1; i < N; i++) {
      us[i] = us[i - 1] - (widths[i - 1] * 0.5 + widths[i] * 0.5 + gap + (i === 1 ? 0.62 : 0));
    }

    return sortedSlots.map((slot, i) => {
      const t = N === 1 ? 0 : i / (N - 1);
      const height = i === 0 ? 14.5 : THREE.MathUtils.lerp(4.95, 1.65, (i - 1) / Math.max(1, N - 2));
      const pos = anchor
        .clone()
        .addScaledVector(camRight, us[i])
        .addScaledVector(fwdXZ, THREE.MathUtils.lerp(0.6, -0.5, t));
      const toCam = Math.atan2(camPos.x - pos.x, camPos.z - pos.z);
      return {
        rank: i + 1,
        item: slot.item,
        color: i === 0 ? '#1d4ed8' : pickColor(i),
        height,
        width: widths[i],
        depth: widths[i] * 0.82,
        x: pos.x,
        z: pos.z,
        rotY: Math.max(-1.2, toCam - 0.24),
        isMystery: false,
        hideRoofFlag: true,
        showName: i <= 4,
        goldMetalCap: i === 0,
      };
    });
  }

  if (style === 'mysteryNo1Prompt') {
    const span = 12.8;
    const stepX = span / Math.max(1, N - 1);
    return sortedSlots.map((slot, i) => {
      const revIdx = N - 1 - i; // #6 at left -> #1 at right
      const x = -5.6 + revIdx * stepX;
      const z = THREE.MathUtils.lerp(-1.2, 1.3, i === 0 ? 1 : 1 - i / Math.max(1, N - 1));
      const height =
        i === 0
          ? 8.7
          : THREE.MathUtils.lerp(6.0, 2.35, (i - 1) / Math.max(1, N - 2));
      const width = i === 0 ? 2.55 : 1.72;
      const toCam = Math.atan2(camPos.x - x, camPos.z - z);
      return {
        rank: i + 1,
        item: slot.item,
        color: pickColor(i),
        height,
        width,
        depth: width * 0.82,
        x,
        z,
        rotY: Math.max(-0.9, toCam - 0.16),
        isMystery: i === 0,
        isGlowingRedMystery: i === 0,
        hideRoofFlag: true,
        showName: i !== 0,
      };
    });
  }

  if (style === 'phoneSkyline') {
    const phoneScreenY = 0.59;
    const coords: Array<[number, number]> = [
      [1.8, -0.4],
      [-0.6, 0.6],
      [3.8, 0.9],
      [-2.8, -1.1],
      [0.4, -1.8],
      [-4.2, 0.8],
      [4.9, -1.2],
      [-1.5, 2.1],
      [2.2, 2.1],
      [-4.8, -1.9],
    ];
    return sortedSlots.map((slot, i) => {
      const [px, pz] = coords[i % coords.length];
      const rel = THREE.MathUtils.clamp(slot.item.value / maxVal, 0.15, 1.0);
      const height = i === 0 ? 6.8 : THREE.MathUtils.lerp(2.0, 5.4, Math.pow(rel, 0.65));
      const width = i === 0 ? 1.75 : THREE.MathUtils.lerp(1.42, 1.08, i / Math.max(1, N - 1));
      const toCam = Math.atan2(camPos.x - px, camPos.z - pz);
      return {
        rank: i + 1,
        item: slot.item,
        color: pickColor(i),
        height,
        width,
        depth: width * 0.85,
        x: px,
        baseY: phoneScreenY,
        z: pz,
        rotY: toCam - 0.08,
        isMystery: false,
        hideRoofFlag: true,
        showName: i < 4,
        skipRankBadge: i >= 3,
      };
    });
  }

  if (style === 'staircaseSky') {
    return sortedSlots.map((slot, i) => {
      const t = i / Math.max(1, N - 1); // 0 (#1 top-right) .. 1 (#12 bottom-left)
      const x = THREE.MathUtils.lerp(6.8, -6.6, t);
      const z = THREE.MathUtils.lerp(-9.4, 4.6, t);
      const height = THREE.MathUtils.lerp(14.2, 2.0, Math.pow(t, 0.78));
      const width = THREE.MathUtils.lerp(2.65, 1.18, t);
      const toCam = Math.atan2(camPos.x - x, camPos.z - z);
      return {
        rank: i + 1,
        item: slot.item,
        color: pickColor(i),
        height,
        width,
        depth: width * 0.85,
        x,
        z,
        rotY: toCam - 0.12,
        isMystery: false,
        hideRoofFlag: true,
        showName: i <= 3,
        skipRankBadge: i >= 3,
      };
    });
  }

  if (style === 'davidVsGoliath') {
    const high = sortedSlots[0];
    const low = sortedSlots[sortedSlots.length - 1] ?? sortedSlots[0];
    const two = [
      { slot: high, rank: 1, x: 2.05, z: 0.45, w: 4.35, h: 17.5, color: '#1d4ed8' },
      { slot: low, rank: config.items.length, x: -2.42, z: 0.95, w: 1.95, h: 2.55, color: '#dc2626' },
    ];
    return two.map((entry, idx) => {
      const toCam = Math.atan2(camPos.x - entry.x, camPos.z - entry.z);
      return {
        rank: entry.rank,
        item: entry.slot.item,
        color: options.pillarColors[idx] || entry.color,
        height: entry.h,
        width: entry.w,
        depth: entry.w * 0.82,
        x: entry.x,
        z: entry.z,
        rotY: toCam - 0.1,
        isMystery: false,
        hideRoofFlag: true,
        showName: true,
        skipRankBadge: true,
      };
    });
  }

  if (style === 'top3Podium') {
    const podiumLayout: Array<{
      slotIdx: number;
      x: number;
      z: number;
      w: number;
      h: number;
      metal: 'gold' | 'silver' | 'bronze';
      hex: string;
    }> = [
      { slotIdx: 0, x: 0.0, z: 0.65, w: 3.15, h: 8.2, metal: 'gold', hex: '#facc15' },
      { slotIdx: 1, x: -3.55, z: 0.05, w: 2.75, h: 5.9, metal: 'silver', hex: '#cbd5e1' },
      { slotIdx: 2, x: 3.55, z: -0.15, w: 2.65, h: 4.65, metal: 'bronze', hex: '#cd7f32' },
    ];
    return podiumLayout.slice(0, N).map((cfg) => {
      const slot = sortedSlots[cfg.slotIdx];
      const toCam = Math.atan2(camPos.x - cfg.x, camPos.z - cfg.z);
      return {
        rank: cfg.slotIdx + 1,
        item: slot.item,
        color: cfg.hex,
        height: cfg.h,
        width: cfg.w,
        depth: cfg.w * 0.8,
        x: cfg.x,
        z: cfg.z,
        rotY: toCam * 0.65,
        isMystery: false,
        hideRoofFlag: true,
        showName: true,
        metalFinish: cfg.metal,
        goldHaloOnly: cfg.metal === 'gold',
      };
    });
  }

  if (style === 'countdownSplit') {
    return sortedSlots.map((slot, i) => {
      const t = i / Math.max(1, N - 1); // 0 (#1 right) .. 1 (#15 left)
      const x = THREE.MathUtils.lerp(7.6, -8.8, t);
      const z = THREE.MathUtils.lerp(-3.4, 2.5, t);
      const height = THREE.MathUtils.lerp(6.45, 0.95, Math.pow(t, 0.88));
      const width = THREE.MathUtils.lerp(1.22, 0.88, t);
      const toCam = Math.atan2(camPos.x - x, camPos.z - z);
      return {
        rank: i + 1,
        item: slot.item,
        color: pickColor(i),
        height,
        width,
        depth: width * 0.84,
        x,
        z,
        rotY: toCam - 0.1,
        isMystery: false,
        hideRoofFlag: true,
        showName: false,
        skipRankBadge: i >= 3,
      };
    });
  }

  if (style === 'citySkyline') {
    const cols = 5;
    const rows = Math.ceil(N / cols);
    const spacingX = 2.85;
    const spacingZ = 2.75;
    // Place #1, #2, #3 in distinct center blocks so rank badges never collide
    const centerOrder = [7, 11, 13, 12, 8, 6, 17, 16, 18, 2, 1, 3, 10, 14, 5, 9, 15, 19, 0, 4];
    return sortedSlots.map((slot, i) => {
      const cellIdx = centerOrder[i % centerOrder.length];
      const col = cellIdx % cols;
      const row = Math.floor(cellIdx / cols) % rows;
      const x = (col - (cols - 1) * 0.5) * spacingX;
      const z = (row - (rows - 1) * 0.5) * spacingZ;
      const rel = THREE.MathUtils.clamp(slot.item.value / maxVal, 0.14, 1.0);
      const height =
        i === 0
          ? 9.2
          : i === 1
            ? 7.2
            : i === 2
              ? 6.1
              : THREE.MathUtils.lerp(1.9, 4.9, Math.pow(rel, 0.72));
      const width = i <= 2 ? 1.88 : 1.56;
      const toCam = Math.atan2(camPos.x - x, camPos.z - z);
      return {
        rank: i + 1,
        item: slot.item,
        color: pickColor(i),
        height,
        width,
        depth: width * 0.88,
        x,
        z,
        rotY: toCam * 0.35 - 0.2,
        isMystery: false,
        hideRoofFlag: true,
        showName: false,
        skipRankBadge: i >= 3,
      };
    });
  }

  if (style === 'spotlightNo1') {
    // 5 pillars in a row: #5..#2 on left in cool blue shade, #1 tall right-center under warm spotlight beam
    const order = [4, 3, 2, 1, 0].slice(0, N);
    const xs = [-4.3, -2.15, 0.0, 2.15, 4.5];
    return order.map((slotIdx, posIdx) => {
      const slot = sortedSlots[slotIdx];
      const isNo1 = slotIdx === 0;
      const x = xs[posIdx] ?? 0;
      const z = isNo1 ? 0.75 : -0.35 + posIdx * 0.12;
      const height = isNo1 ? 9.3 : THREE.MathUtils.lerp(3.0, 5.1, posIdx / Math.max(1, order.length - 1));
      const width = isNo1 ? 2.4 : 1.76;
      const toCam = Math.atan2(camPos.x - x, camPos.z - z);
      return {
        rank: slotIdx + 1,
        item: slot.item,
        color: isNo1 ? '#3b82f6' : '#1d4ed8',
        height,
        width,
        depth: width * 0.84,
        x,
        z,
        rotY: toCam - 0.08,
        isMystery: false,
        hideRoofFlag: true,
        showName: isNo1,
        dimInShade: !isNo1,
        skipRankBadge: !isNo1,
      };
    });
  }

  // handOnPhone uses these specs for its embedded 3D phone-screen mini-scene
  return sortedSlots.map((slot, i) => {
    const revIdx = N - 1 - i;
    const x = -4.8 + revIdx * 1.95;
    const z = THREE.MathUtils.lerp(-0.9, 0.9, i === 0 ? 1 : 0.4);
    const height = i === 0 ? 7.4 : THREE.MathUtils.lerp(2.2, 5.2, 1 - i / Math.max(1, N));
    return {
      rank: i + 1,
      item: slot.item,
      color: pickColor(i),
      height,
      width: i === 0 ? 1.75 : 1.4,
      depth: 1.3,
      x,
      z,
      rotY: -0.18,
      isMystery: false,
      hideRoofFlag: true,
      showName: false,
      skipRankBadge: true,
    };
  });
}

function buildPillarSpecs(
  config: VideoTemplateConfig,
  options: ThumbnailOptions
): PillarSpec[] {
  if (isThumbnailPromptStyle(options.style)) {
    const camPreset = getPromptCameraPreset(options.style);
    return buildPromptPillarSpecs(options.style, config, options, camPreset);
  }

  if (options.style === 'ladder' || options.style === 'isNo1Real') {
    const desiredCount = THREE.MathUtils.clamp(
      Math.round(options.ladderCount || DEFAULT_LADDER_COUNT),
      Math.min(MIN_LADDER_COUNT, config.items.length),
      Math.min(MAX_LADDER_COUNT, config.items.length)
    );
    const sortedSlots = resolveSelectedSlots(config, options, desiredCount);
    const N = sortedSlots.length;
    if (N === 0) return [];

    const maxVal = Math.max(0.0001, sortedSlots[0].item.value);
    const val2 = sortedSlots[1] ? Math.max(0.0001, sortedSlots[1].item.value) : maxVal;

    // #1 towers well off the top edge on the right while #2..#N form a close chunky staircase edge-to-edge
    const h1 = 18.5;
    const h2 = Math.min(7.65, Math.max(6.2, 7.8 * (val2 / maxVal)));

    const camFwd = new THREE.Vector3()
      .subVectors(LADDER_CAM_LOOK, LADDER_CAM_POS)
      .normalize();
    const camRight = new THREE.Vector3()
      .crossVectors(camFwd, new THREE.Vector3(0, 1, 0))
      .normalize();
    const fwdXZ = new THREE.Vector3(camFwd.x, 0, camFwd.z).normalize();

    const span = 19.2;
    const stepUnit = span / Math.max(1, N - 1);
    const baseW = THREE.MathUtils.clamp(stepUnit * 0.58, 0.96, 2.48);
    const widths = sortedSlots.map((_, i) =>
      i === 0
        ? baseW * 1.48
        : baseW * THREE.MathUtils.lerp(1.02, 0.94, i / Math.max(1, N - 1))
    );
    const gap = THREE.MathUtils.clamp(stepUnit * 0.19, 0.2, 0.66);
    const extraNo1 = THREE.MathUtils.clamp(stepUnit * 0.3, 0.28, 0.88);

    const us = new Array<number>(N);
    us[0] = 8.95;
    for (let i = 1; i < N; i++) {
      us[i] =
        us[i - 1] -
        (widths[i - 1] * 0.5 + widths[i] * 0.5 + gap + (i === 1 ? extraNo1 : 0));
    }

    const anchor = new THREE.Vector3(LADDER_CAM_LOOK.x, 0, LADDER_CAM_LOOK.z);

    return sortedSlots.map((slot, i) => {
      const t = N === 1 ? 0 : i / (N - 1);
      let height: number;
      if (i === 0) {
        height = h1;
      } else if (i === 1) {
        height = h2;
      } else {
        const minStepH = 2.9;
        const rel = THREE.MathUtils.clamp(slot.item.value / val2, 0.06, 1.0);
        const expCurve = THREE.MathUtils.lerp(minStepH, h2 * 0.76, Math.pow(rel, 0.68));
        const staircaseMix = THREE.MathUtils.lerp(h2 * 0.78, minStepH, (i - 1) / Math.max(1, N - 2));
        height = THREE.MathUtils.lerp(expCurve, staircaseMix, 0.55);
      }

      const depthOff = THREE.MathUtils.lerp(0.85, -0.45, t);
      const pos = anchor
        .clone()
        .addScaledVector(camRight, us[i])
        .addScaledVector(fwdXZ, depthOff);

      const width = widths[i];
      const depth = width * 0.8;
      const x = pos.x;
      const z = pos.z;
      const toCam = Math.atan2(LADDER_CAM_POS.x - x, LADDER_CAM_POS.z - z);
      const rotY = Math.max(-1.26, toCam - 0.28);

      const isMysteryNo1 = i === 0 && Boolean(options.ladderMystery);

      return {
        rank: i + 1,
        item: slot.item,
        color: slot.color,
        height,
        width,
        depth,
        x,
        z,
        rotY,
        isMystery: isMysteryNo1,
        hideRoofFlag: true,
        showName: !isMysteryNo1,
        showBigNumberOnFace: i === 0,
      };
    });
  }

  const targetCount = options.style === 'top2Duel' ? 2 : Math.min(3, config.items.length);
  const sortedSlots = resolveSelectedSlots(config, options, targetCount);
  if (sortedSlots.length === 0) return [];

  const maxVal = Math.max(0.0001, sortedSlots[0].item.value);
  const isMystery = options.style === 'mysteryNo1';
  const showNameOnPillars = sortedSlots.some(
    (s) => !s.item.imageUrl?.includes('/assets/flags/')
  );

  const heights = sortedSlots.map((slot, i) => {
    const ratio = THREE.MathUtils.clamp(slot.item.value / maxVal, 0.14, 1.0);
    if (i === 0) return 6.95;
    const rawH = Math.max(3.95, ratio * 6.9);
    const maxAllowed = i === 1 ? 5.45 : 4.4;
    return Math.min(rawH, maxAllowed);
  });

  if (heights.length === 3 && heights[2] > heights[1] * 0.85) {
    heights[2] = Math.max(3.75, heights[1] * 0.78);
  }

  if (sortedSlots.length === 1) {
    return [
      {
        rank: 1,
        item: sortedSlots[0].item,
        color: sortedSlots[0].color,
        height: heights[0],
        width: 4.8,
        depth: 4.8 * 0.7,
        x: 1.4,
        z: 3.1,
        rotY: -0.22,
        isMystery,
        hideRoofFlag: isMystery,
        showName: showNameOnPillars && !isMystery,
      },
    ];
  }

  if (options.style === 'top2Duel' || sortedSlots.length === 2) {
    return [
      {
        rank: 1,
        item: sortedSlots[0].item,
        color: sortedSlots[0].color,
        height: heights[0],
        width: 4.65,
        depth: 4.65 * 0.7,
        x: 2.15,
        z: 3.3,
        rotY: -0.24,
        isMystery,
        hideRoofFlag: isMystery,
        showName: showNameOnPillars && !isMystery,
      },
      {
        rank: 2,
        item: sortedSlots[1].item,
        color: sortedSlots[1].color,
        height: heights[1],
        width: 3.15,
        depth: 3.15 * 0.7,
        x: -3.1,
        z: -1.8,
        rotY: -0.16,
        isMystery: false,
        hideRoofFlag: false,
        showName: showNameOnPillars,
      },
    ];
  }

  return [
    {
      rank: 1,
      item: sortedSlots[0].item,
      color: sortedSlots[0].color,
      height: heights[0],
      width: 4.5,
      depth: 4.5 * 0.7,
      x: 1.25,
      z: 3.15,
      rotY: -0.24,
      isMystery,
      hideRoofFlag: isMystery,
      showName: showNameOnPillars && !isMystery,
    },
    {
      rank: 2,
      item: sortedSlots[1].item,
      color: sortedSlots[1].color,
      height: heights[1],
      width: 2.95,
      depth: 2.95 * 0.7,
      x: -4.1,
      z: -2.35,
      rotY: -0.16,
      isMystery: false,
      hideRoofFlag: false,
      showName: showNameOnPillars,
    },
    {
      rank: 3,
      item: sortedSlots[2].item,
      color: sortedSlots[2].color,
      height: heights[2],
      width: 2.75,
      depth: 2.75 * 0.7,
      x: 6.75,
      z: -3.55,
      rotY: -0.28,
      isMystery: false,
      hideRoofFlag: false,
      showName: showNameOnPillars,
    },
  ];
}

function sampleRegionLuminance(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): number {
  const sx = Math.max(0, Math.floor(x));
  const sy = Math.max(0, Math.floor(y));
  const sw = Math.max(1, Math.min(ctx.canvas.width - sx, Math.floor(w)));
  const sh = Math.max(1, Math.min(ctx.canvas.height - sy, Math.floor(h)));
  const data = ctx.getImageData(sx, sy, sw, sh).data;
  let sum = 0;
  let count = 0;
  const step = 16;
  for (let i = 0; i < data.length; i += 4 * step) {
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;
    sum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
    count++;
  }
  return count > 0 ? sum / count : 0.4;
}

function drawCondensedHeadlineBlock(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  options: ThumbnailOptions,
  layoutCfg: {
    leftMargin: number;
    maxRegionW: number;
    topY: number;
    preferredTwoLinePx: number;
    preferredMultiLinePx: number;
    singleLineWide?: boolean;
  }
): number {
  const words = parseHeadlineWordsForLayout(options.headline, options.style);
  const highlightTarget = options.highlightWord.trim().toUpperCase();
  let highlightIdx = words.findIndex((w) => w === highlightTarget);
  if (highlightIdx === -1 && highlightTarget) {
    highlightIdx = words.findIndex((w) => w.includes(highlightTarget));
  }
  if (highlightIdx === -1) {
    highlightIdx = words.length - 1;
  }

  const lines: Array<{ wordIndices: number[] }> = [];
  if (layoutCfg.singleLineWide && words.length <= 4) {
    lines.push({ wordIndices: words.map((_, i) => i) });
  } else if (words.length === 1) {
    lines.push({ wordIndices: [0] });
  } else if (words.length <= 2) {
    lines.push({ wordIndices: [0] }, { wordIndices: [1] });
  } else if (words.length === 3) {
    if (highlightIdx === 0) {
      lines.push({ wordIndices: [0] }, { wordIndices: [1, 2] });
    } else if (highlightIdx === 1) {
      lines.push({ wordIndices: [0] }, { wordIndices: [1] }, { wordIndices: [2] });
    } else {
      lines.push({ wordIndices: [0, 1] }, { wordIndices: [2] });
    }
  } else {
    if (highlightIdx <= 1) {
      lines.push({ wordIndices: [0, 1] }, { wordIndices: [2, 3] });
    } else {
      lines.push({ wordIndices: [0, 1] }, { wordIndices: [2] }, { wordIndices: [3] });
    }
  }

  let fontPx = Math.round(
    lines.length <= 2 ? layoutCfg.preferredTwoLinePx : layoutCfg.preferredMultiLinePx
  );
  ctx.font = `900 ${fontPx}px ${THUMB_CONDENSED_FONT}`;
  const spaceGap = fontPx * 0.18;

  const measureLineWidth = (line: { wordIndices: number[] }, px: number): number => {
    ctx.font = `900 ${px}px ${THUMB_CONDENSED_FONT}`;
    let total = 0;
    line.wordIndices.forEach((wi, idx) => {
      const isHi = wi === highlightIdx;
      const padX = isHi ? px * 0.2 : 0;
      total += ctx.measureText(words[wi]).width + padX * 2;
      if (idx > 0) total += px * 0.2;
    });
    return total;
  };

  for (const line of lines) {
    while (measureLineWidth(line, fontPx) > layoutCfg.maxRegionW && fontPx > H * 0.068) {
      fontPx -= 4;
    }
  }

  const lineStep = fontPx * 1.07;
  const blockH = lines.length * lineStep;
  const avgLum = sampleRegionLuminance(
    ctx,
    layoutCfg.leftMargin,
    layoutCfg.topY,
    layoutCfg.maxRegionW,
    blockH
  );
  const useDarkText = avgLum > 0.72;
  const baseTextColor = useDarkText ? '#09090b' : '#ffffff';

  ctx.save();
  ctx.font = `900 ${fontPx}px ${THUMB_CONDENSED_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  let curY = layoutCfg.topY + lineStep * 0.5;

  for (const line of lines) {
    const lineW = measureLineWidth(line, fontPx);
    let curX = layoutCfg.singleLineWide
      ? layoutCfg.leftMargin + Math.max(0, (layoutCfg.maxRegionW - lineW) * 0.5)
      : layoutCfg.leftMargin;
    for (let i = 0; i < line.wordIndices.length; i++) {
      const wi = line.wordIndices[i];
      const word = words[wi];
      const isHi = wi === highlightIdx;
      const wMetrics = ctx.measureText(word).width;

      if (isHi) {
        const padX = Math.round(fontPx * 0.18);
        const boxW = wMetrics + padX * 2;
        const boxH = fontPx * 0.96;
        const boxY = curY - boxH * 0.52;

        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        ctx.shadowBlur = Math.round(fontPx * 0.12);
        ctx.shadowOffsetY = Math.round(fontPx * 0.05);
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.roundRect(curX, boxY, boxW, boxH, Math.round(fontPx * 0.08));
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = '#ffffff';
        ctx.fillText(word, curX + padX, curY);
        curX += boxW + Math.max(spaceGap * 0.8, fontPx * 0.16);
      } else {
        ctx.save();
        if (!useDarkText) {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
          ctx.shadowBlur = Math.round(fontPx * 0.14);
          ctx.shadowOffsetY = Math.round(fontPx * 0.05);
          ctx.strokeStyle = '#09090b';
          ctx.lineWidth = Math.max(6, Math.round(fontPx * 0.095));
          ctx.strokeText(word, curX, curY);
        } else {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = Math.max(5, Math.round(fontPx * 0.07));
          ctx.strokeText(word, curX, curY);
        }
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.fillStyle = baseTextColor;
        ctx.fillText(word, curX, curY);
        ctx.restore();

        curX += wMetrics + spaceGap;
      }
    }
    curY += lineStep;
  }

  ctx.restore();
  return curY;
}

function drawHeadlineOverlay(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  options: ThumbnailOptions,
  zone: PromptCameraPreset['headlineZone'] = 'upperLeft'
): void {
  const isTopWide = zone === 'topThirdWide' || zone === 'topEdgeStrip';
  const leftMargin = isTopWide ? W * 0.06 : W * 0.04;
  const maxRegionW =
    zone === 'topThirdWide'
      ? W * 0.88
      : zone === 'topEdgeStrip'
        ? W * 0.88
        : zone === 'leftMid'
          ? W * 0.27
          : options.style === 'davidVsGoliath'
            ? W * 0.36
            : W * 0.305;
  const topY =
    zone === 'topThirdWide'
      ? H * 0.055
      : zone === 'topEdgeStrip'
        ? H * 0.03
        : zone === 'leftMid'
          ? H * 0.14
          : H * 0.075;
  const curY = drawCondensedHeadlineBlock(ctx, W, H, options, {
    leftMargin,
    maxRegionW,
    topY,
    preferredTwoLinePx:
      zone === 'topThirdWide'
        ? H * 0.21
        : zone === 'topEdgeStrip'
          ? H * 0.135
          : H * 0.165,
    preferredMultiLinePx:
      zone === 'topThirdWide'
        ? H * 0.18
        : zone === 'topEdgeStrip'
          ? H * 0.125
          : H * 0.142,
    singleLineWide: isTopWide,
  });

  const numStr = options.bigNumber.trim().toUpperCase();
  if (numStr.length > 0 && !isTopWide) {
    let numPx = Math.round(H * 0.2);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.font = `900 ${numPx}px ${THUMB_CONDENSED_FONT}`;
    while (ctx.measureText(numStr).width > maxRegionW && numPx > H * 0.085) {
      numPx -= 4;
      ctx.font = `900 ${numPx}px ${THUMB_CONDENSED_FONT}`;
    }

    const numY = Math.min(H * 0.83, curY + numPx * 0.44);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = Math.round(numPx * 0.14);
    ctx.shadowOffsetY = Math.round(numPx * 0.05);
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = Math.max(8, Math.round(numPx * 0.11));
    ctx.strokeText(numStr, leftMargin, numY);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = '#ffd21f';
    ctx.fillText(numStr, leftMargin, numY);
    ctx.restore();
  }
}

function projectWorldToCanvas(
  worldPos: THREE.Vector3,
  camera: THREE.PerspectiveCamera,
  W: number,
  H: number
): { x: number; y: number } {
  const v = worldPos.clone().project(camera);
  return {
    x: (v.x * 0.5 + 0.5) * W,
    y: (-v.y * 0.5 + 0.5) * H,
  };
}

interface ScreenRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function getPillarScreenPolygon(
  spec: PillarSpec,
  camera: THREE.PerspectiveCamera,
  W: number,
  H: number
): Array<{ x: number; y: number }> {
  const cos = Math.cos(spec.rotY);
  const sin = Math.sin(spec.rotY);
  const hw = spec.width * 0.5;
  const hd = spec.depth * 0.5;
  return [
    projectWorldToCanvas(
      new THREE.Vector3(spec.x - hw * cos + hd * sin, spec.height, spec.z + hw * sin + hd * cos),
      camera,
      W,
      H
    ),
    projectWorldToCanvas(
      new THREE.Vector3(spec.x + hw * cos - hd * sin, spec.height, spec.z - hw * sin - hd * cos),
      camera,
      W,
      H
    ),
    projectWorldToCanvas(
      new THREE.Vector3(spec.x + hw * cos - hd * sin, 0, spec.z - hw * sin - hd * cos),
      camera,
      W,
      H
    ),
    projectWorldToCanvas(
      new THREE.Vector3(spec.x - hw * cos + hd * sin, 0, spec.z + hw * sin + hd * cos),
      camera,
      W,
      H
    ),
  ];
}

function getPillarScreenRect(
  spec: PillarSpec,
  camera: THREE.PerspectiveCamera,
  W: number,
  H: number
): ScreenRect {
  const pts = getPillarScreenPolygon(spec, camera, W, H);
  return {
    x0: Math.min(...pts.map((p) => p.x)),
    y0: Math.min(...pts.map((p) => p.y)),
    x1: Math.max(...pts.map((p) => p.x)),
    y1: Math.max(...pts.map((p) => p.y)),
  };
}

function computeVisibleFraction(
  box: ScreenRect,
  occluders: ScreenRect[]
): number {
  const w = Math.max(1, box.x1 - box.x0);
  const h = Math.max(1, box.y1 - box.y0);
  const cols = 16;
  const rows = 8;
  let visible = 0;
  for (let r = 0; r < rows; r++) {
    const py = box.y0 + ((r + 0.5) / rows) * h;
    for (let c = 0; c < cols; c++) {
      const px = box.x0 + ((c + 0.5) / cols) * w;
      const blocked = occluders.some(
        (occ) => px >= occ.x0 && px <= occ.x1 && py >= occ.y0 && py <= occ.y1
      );
      if (!blocked) visible++;
    }
  }
  return visible / (cols * rows);
}

function createTightGlowHaloTexture(colorInner: string, colorOuter: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, colorInner);
  grad.addColorStop(0.32, colorOuter);
  grad.addColorStop(0.68, 'rgba(0,0,0,0)');
  grad.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface IsNo1RealCalloutLayout {
  textLines: string[];
  fontPx: number;
  lineH: number;
  boxW: number;
  boxH: number;
  boxCX: number;
  boxCY: number;
  tiltRad: number;
  anchorX: number;
  anchorY: number;
  pointerMode: 'right' | 'down';
  screenRect: ScreenRect;
}

function wrapCalloutLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  fontPx: number,
  maxLineW: number
): string[] {
  const words = text
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return [];
  ctx.font = `900 ${fontPx}px ${THUMB_CONDENSED_FONT}`;

  // Try balanced 2-line split first for punchy 3-4 word callouts like "IS ENGLISH REALLY #1?"
  if (words.length >= 3) {
    let bestLines: string[] | null = null;
    let bestDiff = Infinity;
    for (let split = 1; split < words.length; split++) {
      const l1 = words.slice(0, split).join(' ');
      const l2 = words.slice(split).join(' ');
      const w1 = ctx.measureText(l1).width;
      const w2 = ctx.measureText(l2).width;
      if (w1 <= maxLineW && w2 <= maxLineW) {
        const diff = Math.abs(w1 - w2);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestLines = [l1, l2];
        }
      }
    }
    if (bestLines) return bestLines;
  }

  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const cand = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(cand).width > maxLineW && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = cand;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

function computeIsNo1RealCalloutLayout(
  camera: THREE.PerspectiveCamera,
  specs: PillarSpec[],
  options: ThumbnailOptions,
  W: number,
  H: number
): IsNo1RealCalloutLayout | null {
  const rawText = (options.calloutText ?? '').trim().toUpperCase();
  if (!rawText || specs.length === 0) return null;

  const targetIdx = THREE.MathUtils.clamp(
    Math.round(options.calloutTargetSlot ?? 0),
    0,
    specs.length - 1
  );
  const spec = specs[targetIdx];
  const cos = Math.cos(spec.rotY);
  const sin = Math.sin(spec.rotY);
  const toWorld = (lx: number, ly: number, lz: number) =>
    new THREE.Vector3(
      spec.x + lx * cos + lz * sin,
      ly,
      spec.z - lx * sin + lz * cos
    );

  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  const scaleFactor = THREE.MathUtils.clamp((options.calloutFontSize || 100) / 100, 0.7, 1.45);
  let fontPx = Math.round(H * 0.064 * scaleFactor);
  const minFontPx = Math.round(H * 0.036);
  const maxWrapW = W * 0.31 * Math.min(1.22, Math.max(0.88, scaleFactor));

  let textLines = wrapCalloutLines(ctx, rawText, fontPx, maxWrapW);
  ctx.font = `900 ${fontPx}px ${THUMB_CONDENSED_FONT}`;
  while (
    textLines.some((ln) => ctx.measureText(ln).width > maxWrapW) &&
    fontPx > minFontPx
  ) {
    fontPx -= 2;
    textLines = wrapCalloutLines(ctx, rawText, fontPx, maxWrapW);
    ctx.font = `900 ${fontPx}px ${THUMB_CONDENSED_FONT}`;
  }

  let widest = 0;
  for (const ln of textLines) {
    widest = Math.max(widest, ctx.measureText(ln).width);
  }
  const padX = Math.round(fontPx * 0.55);
  const padY = Math.round(fontPx * 0.38);
  const lineH = Math.round(fontPx * 1.06);
  const boxW = Math.min(W * 0.46, widest + padX * 2);
  const boxH = textLines.length * lineH + padY * 2;
  const pointerLen = Math.round(H * 0.052);
  const tiltRad = -4 * (Math.PI / 180);

  let anchorX: number;
  let anchorY: number;
  let boxCX: number;
  let boxCY: number;
  let pointerMode: 'right' | 'down';

  if (spec.rank === 1) {
    const frontWorldX = spec.x + Math.sin(spec.rotY) * (spec.depth * 0.5);
    const frontWorldZ = spec.z + Math.cos(spec.rotY) * (spec.depth * 0.5);
    const rankH = spec.width * 0.26;
    const topVisibleY = Math.min(
      spec.height - 0.15,
      findWorldYForScreenFraction(camera, frontWorldX, frontWorldZ, 0.085)
    );
    const anchorWorld = toWorld(
      -spec.width * 0.46,
      topVisibleY - rankH * 0.32,
      spec.depth * 0.5 + 0.08
    );
    const anchorScreen = projectWorldToCanvas(anchorWorld, camera, W, H);
    anchorX = THREE.MathUtils.clamp(anchorScreen.x, W * 0.35, W * 0.94);
    anchorY = THREE.MathUtils.clamp(anchorScreen.y, H * 0.06, H * 0.45);
    pointerMode = 'right';
    boxCX = THREE.MathUtils.clamp(
      anchorX - pointerLen - boxW * 0.5,
      boxW * 0.5 + W * 0.03,
      W - boxW * 0.5 - W * 0.03
    );
    boxCY = THREE.MathUtils.clamp(
      anchorY + H * 0.015,
      boxH * 0.5 + H * 0.036,
      H * 0.46
    );
  } else {
    const anchorWorld = toWorld(0, spec.height + 0.04, spec.depth * 0.32);
    const anchorScreen = projectWorldToCanvas(anchorWorld, camera, W, H);
    anchorX = THREE.MathUtils.clamp(anchorScreen.x, W * 0.06, W * 0.94);
    anchorY = THREE.MathUtils.clamp(anchorScreen.y, H * 0.16, H * 0.78);
    pointerMode = 'down';
    boxCX = THREE.MathUtils.clamp(
      anchorX - W * 0.015,
      boxW * 0.5 + W * 0.03,
      W - boxW * 0.5 - W * 0.03
    );
    boxCY = THREE.MathUtils.clamp(
      anchorY - pointerLen - boxH * 0.5,
      boxH * 0.5 + H * 0.036,
      H * 0.68
    );
  }

  return {
    textLines,
    fontPx,
    lineH,
    boxW,
    boxH,
    boxCX,
    boxCY,
    tiltRad,
    anchorX,
    anchorY,
    pointerMode,
    screenRect: {
      x0: boxCX - boxW * 0.52,
      y0: boxCY - boxH * 0.55,
      x1: Math.max(boxCX + boxW * 0.52, anchorX),
      y1: Math.max(boxCY + boxH * 0.55, anchorY),
    },
  };
}

function drawIsNo1RealCalloutOverlay(
  ctx: CanvasRenderingContext2D,
  W: number,
  layout: IsNo1RealCalloutLayout
): void {
  const {
    textLines,
    fontPx,
    lineH,
    boxW,
    boxH,
    boxCX,
    boxCY,
    tiltRad,
    anchorX,
    anchorY,
    pointerMode,
  } = layout;
  const r = Math.min(boxW, boxH) * 0.16;
  const strokeW = Math.max(5, Math.round(W * 0.0036));

  // Transform anchor into callout's tilted local space so box + short pointer share one clean unified white outline
  const dx = anchorX - boxCX;
  const dy = anchorY - boxCY;
  const cos = Math.cos(-tiltRad);
  const sin = Math.sin(-tiltRad);
  const localTipX = dx * cos - dy * sin;
  const localTipY = dx * sin + dy * cos;

  const hw = boxW * 0.5;
  const hh = boxH * 0.5;

  const traceUnifiedCalloutPath = () => {
    ctx.beginPath();
    if (pointerMode === 'right') {
      const tipX = Math.max(hw + Math.round(boxH * 0.14), localTipX);
      const tipY = THREE.MathUtils.clamp(localTipY, -hh * 0.55, hh * 0.55);
      const tailTopY = THREE.MathUtils.clamp(tipY - hh * 0.24, -hh + r, hh - r * 2.2);
      const tailBotY = THREE.MathUtils.clamp(tailTopY + hh * 0.44, tailTopY + 12, hh - r);

      ctx.moveTo(-hw + r, -hh);
      ctx.lineTo(hw - r, -hh);
      ctx.quadraticCurveTo(hw, -hh, hw, -hh + r);
      ctx.lineTo(hw, tailTopY);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(hw, tailBotY);
      ctx.lineTo(hw, hh - r);
      ctx.quadraticCurveTo(hw, hh, hw - r, hh);
      ctx.lineTo(-hw + r, hh);
      ctx.quadraticCurveTo(-hw, hh, -hw, hh - r);
      ctx.lineTo(-hw, -hh + r);
      ctx.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    } else {
      const tipX = THREE.MathUtils.clamp(localTipX, -hw * 0.55, hw * 0.55);
      const tipY = Math.max(hh + Math.round(boxH * 0.16), localTipY);
      const tailLeftX = THREE.MathUtils.clamp(tipX - hw * 0.12, -hw + r, hw - r * 2.2);
      const tailRightX = THREE.MathUtils.clamp(tailLeftX + hw * 0.24, tailLeftX + 14, hw - r);

      ctx.moveTo(-hw + r, -hh);
      ctx.lineTo(hw - r, -hh);
      ctx.quadraticCurveTo(hw, -hh, hw, -hh + r);
      ctx.lineTo(hw, hh - r);
      ctx.quadraticCurveTo(hw, hh, hw - r, hh);
      ctx.lineTo(tailRightX, hh);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(tailLeftX, hh);
      ctx.lineTo(-hw + r, hh);
      ctx.quadraticCurveTo(-hw, hh, -hw, hh - r);
      ctx.lineTo(-hw, -hh + r);
      ctx.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    }
    ctx.closePath();
  };

  ctx.save();
  ctx.translate(boxCX, boxCY);
  ctx.rotate(tiltRad);

  // Soft drop shadow (no glow or sparkles)
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
  ctx.shadowBlur = Math.round(boxH * 0.16);
  ctx.shadowOffsetX = Math.round(boxH * 0.04);
  ctx.shadowOffsetY = Math.round(boxH * 0.08);
  traceUnifiedCalloutPath();
  ctx.fillStyle = '#dc2626';
  ctx.fill();
  ctx.restore();

  // Solid red fill + crisp thin white outline
  traceUnifiedCalloutPath();
  ctx.fillStyle = '#dc2626';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = strokeW;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // White heavy condensed text centered inside block
  ctx.font = `900 ${fontPx}px ${THUMB_CONDENSED_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  const totalTextH = textLines.length * lineH;
  const startY = -totalTextH * 0.5 + lineH * 0.54;
  textLines.forEach((ln, li) => {
    ctx.fillText(ln, 0, startY + li * lineH, boxW - strokeW * 3);
  });

  ctx.restore();
}

function createQuestionMark3DGroup(
  maxAniso: number
): {
  group: THREE.Group;
  dispose: () => void;
} {
  void maxAniso;
  const hookShape = new THREE.Shape();
  hookShape.moveTo(-0.09, 0.27);
  hookShape.lineTo(0.09, 0.27);
  hookShape.lineTo(0.09, 0.4);
  hookShape.quadraticCurveTo(0.32, 0.54, 0.32, 0.74);
  hookShape.quadraticCurveTo(0.32, 1.0, 0.0, 1.0);
  hookShape.quadraticCurveTo(-0.32, 1.0, -0.32, 0.72);
  hookShape.lineTo(-0.14, 0.72);
  hookShape.quadraticCurveTo(-0.14, 0.83, 0.0, 0.83);
  hookShape.quadraticCurveTo(0.13, 0.83, 0.13, 0.69);
  hookShape.quadraticCurveTo(0.13, 0.54, -0.09, 0.45);
  hookShape.closePath();

  const dotShape = new THREE.Shape();
  dotShape.absarc(0, 0.1, 0.105, 0, Math.PI * 2, false);

  const extrudeOpts: THREE.ExtrudeGeometryOptions = {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.036,
    bevelSegments: 2,
    curveSegments: 16,
  };
  const outlineOpts: THREE.ExtrudeGeometryOptions = {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.072,
    bevelSegments: 2,
    curveSegments: 16,
  };

  const hookGeo = new THREE.ExtrudeGeometry(hookShape, extrudeOpts);
  const dotGeo = new THREE.ExtrudeGeometry(dotShape, extrudeOpts);
  const hookOutlineGeo = new THREE.ExtrudeGeometry(hookShape, outlineOpts);
  const dotOutlineGeo = new THREE.ExtrudeGeometry(dotShape, outlineOpts);
  hookGeo.translate(0, -0.5, -0.16);
  dotGeo.translate(0, -0.5, -0.16);
  hookOutlineGeo.translate(0, -0.5, -0.2);
  dotOutlineGeo.translate(0, -0.5, -0.2);

  const frontMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#b91c1c',
    emissiveIntensity: 0.32,
    roughness: 0.24,
    metalness: 0.12,
    toneMapped: false,
  });
  const sideMat = new THREE.MeshStandardMaterial({
    color: '#7f1d1d',
    roughness: 0.34,
    metalness: 0.22,
  });
  const whiteRimMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    toneMapped: false,
  });

  const hookMesh = new THREE.Mesh(hookGeo, [frontMat, sideMat]);
  hookMesh.castShadow = true;
  hookMesh.receiveShadow = true;
  const dotMesh = new THREE.Mesh(dotGeo, [frontMat, sideMat]);
  dotMesh.castShadow = true;
  dotMesh.receiveShadow = true;

  const hookRim = new THREE.Mesh(hookOutlineGeo, whiteRimMat);
  const dotRim = new THREE.Mesh(dotOutlineGeo, whiteRimMat);

  const group = new THREE.Group();
  group.add(hookRim, dotRim, hookMesh, dotMesh);

  return {
    group,
    dispose: () => {
      hookGeo.dispose();
      dotGeo.dispose();
      hookOutlineGeo.dispose();
      dotOutlineGeo.dispose();
      frontMat.dispose();
      sideMat.dispose();
      whiteRimMat.dispose();
    },
  };
}

function createLadderHeadlinePlane(
  camera: THREE.PerspectiveCamera,
  specs: PillarSpec[],
  options: ThumbnailOptions,
  W: number,
  H: number,
  maxAniso: number,
  extraOccluders: ScreenRect[] = []
): {
  mesh: THREE.Mesh;
  dispose: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  const words = parseHeadlineWordsForLayout(options.headline, options.style);
  const highlightTarget = options.highlightWord.trim().toUpperCase();
  let highlightIdx = words.findIndex((w) => w === highlightTarget);
  if (highlightIdx === -1 && highlightTarget) {
    highlightIdx = words.findIndex((w) => w.includes(highlightTarget));
  }
  if (highlightIdx === -1) {
    highlightIdx = words.length - 1;
  }

  // Stack across 1 to 3 huge lines spanning upper and middle canvas behind the tallest pillars (#1-#3),
  // strictly above the shorter #5/#4 columns so nothing is buried
  const lines: Array<{ wordIndices: number[] }> = [];
  if (words.length === 1) {
    lines.push({ wordIndices: [0] });
  } else if (words.length === 2) {
    lines.push({ wordIndices: [0] }, { wordIndices: [1] });
  } else if (words.length === 3) {
    if (highlightIdx === 0) {
      lines.push({ wordIndices: [0] }, { wordIndices: [1, 2] });
    } else if (highlightIdx === 1) {
      lines.push({ wordIndices: [0] }, { wordIndices: [1] }, { wordIndices: [2] });
    } else {
      lines.push({ wordIndices: [0, 1] }, { wordIndices: [2] });
    }
  } else {
    if (highlightIdx <= 1) {
      lines.push({ wordIndices: [0, 1] }, { wordIndices: [2, 3] });
    } else {
      lines.push({ wordIndices: [0, 1] }, { wordIndices: [2] }, { wordIndices: [3] });
    }
  }

  const occluders = [...specs.map((s) => getPillarScreenRect(s, camera, W, H)), ...extraOccluders];
  const no1Rect = occluders[0];
  const isNo1Real = options.style === 'isNo1Real';

  let fontPx = Math.round(
    words.length === 1
      ? H * 0.25
      : lines.length <= 2
        ? isNo1Real
          ? H * 0.19
          : H * 0.225
        : isNo1Real
          ? H * 0.145
          : H * 0.16
  );
  const minFontPx = Math.round(H * 0.098);
  const maxSpanW = isNo1Real ? W * 0.56 : W * 0.76;

  const measureLine = (line: { wordIndices: number[] }, px: number) => {
    ctx.font = `900 ${px}px ${THUMB_CONDENSED_FONT}`;
    const gap = px * 0.18;
    let total = 0;
    const widths: number[] = [];
    line.wordIndices.forEach((wi, i) => {
      const isHi = wi === highlightIdx;
      const padX = isHi ? px * 0.2 : 0;
      const textW = ctx.measureText(words[wi]).width;
      const boxW = textW + padX * 2;
      widths.push(boxW);
      total += boxW;
      if (i > 0) total += gap;
    });
    return { total, widths, gap };
  };

  for (const line of lines) {
    while (measureLine(line, fontPx).total > maxSpanW && fontPx > minFontPx) {
      fontPx -= 4;
    }
  }

  // Keep stacked lines inside Y = 0.03*H .. 0.49*H (strictly above #5 & #4 roofs, crossing behind #3, #2, #1)
  const isSingleWord = words.length === 1;
  const calloutOccLeft = extraOccluders.length > 0 ? Math.min(...extraOccluders.map((r) => r.x0)) : W;

  interface WordDraw {
    word: string;
    isHi: boolean;
    x: number;
    y: number;
    w: number;
    textW: number;
    padX: number;
  }

  const measureCharBoxes = (entry: WordDraw, px: number): ScreenRect[] => {
    ctx.font = `900 ${px}px ${THUMB_CONDENSED_FONT}`;
    const textStartX = entry.x + entry.padX;
    const boxes: ScreenRect[] = [];
    for (let ci = 0; ci < entry.word.length; ci++) {
      const ch = entry.word[ci];
      if (!ch || ch === ' ') continue;
      const preW = ctx.measureText(entry.word.slice(0, ci)).width;
      const chW = Math.max(4, ctx.measureText(ch).width);
      boxes.push({
        x0: textStartX + preW,
        y0: entry.y - px * 0.45,
        x1: textStartX + preW + chW,
        y1: entry.y + px * 0.45,
      });
    }
    if (boxes.length === 0) {
      boxes.push({
        x0: entry.x,
        y0: entry.y - px * 0.45,
        x1: entry.x + entry.w,
        y1: entry.y + px * 0.45,
      });
    }
    return boxes;
  };

  const minCharVisible = (entries: WordDraw[], px: number): number => {
    let worst = 1;
    for (const e of entries) {
      for (const box of measureCharBoxes(e, px)) {
        const v = computeVisibleFraction(box, occluders);
        if (v < worst) worst = v;
      }
      // Keep non-highlighted and highlighted boxes clear of the red callout overlay
      if (extraOccluders.length > 0) {
        const vCallout = computeVisibleFraction(
          {
            x0: e.x,
            y0: e.y - px * 0.45,
            x1: e.x + e.w,
            y1: e.y + px * 0.45,
          },
          extraOccluders
        );
        if (vCallout < 0.96) {
          worst = Math.min(worst, vCallout * 0.7);
        }
      }
    }
    return worst;
  };

  let placedWords: WordDraw[] = [];
  let chosenFontPx = fontPx;

  for (let sizeTry = 0; sizeTry < 14; sizeTry++) {
    const lineStep = chosenFontPx * (lines.length <= 2 ? 1.04 : 0.98);
    const topY = isSingleWord ? H * 0.06 : H * 0.032;
    const targetRightEdge = isNo1Real
      ? Math.min(
          no1Rect ? no1Rect.x0 + W * 0.06 : W * 0.85,
          Math.max(W * 0.36, calloutOccLeft - W * 0.014)
        )
      : no1Rect
        ? Math.min(W * 0.88, no1Rect.x0 + W * 0.09)
        : W * 0.85;

    const candidateWords: WordDraw[] = [];
    let worstAcrossLines = 1;

    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      const { total, widths, gap } = measureLine(line, chosenFontPx);
      const centerY = topY + (li + 0.5) * lineStep;

      const tLine = lines.length > 1 ? li / (lines.length - 1) : 0;
      const desiredRight = THREE.MathUtils.lerp(targetRightEdge - W * 0.015, targetRightEdge, tLine);
      let lineStartX = Math.max(W * 0.03, desiredRight - total);

      const buildLineEntries = (startX: number): WordDraw[] => {
        let cx = startX;
        return line.wordIndices.map((wi, idx) => {
          const isHi = wi === highlightIdx;
          const padX = isHi ? Math.round(chosenFontPx * 0.2) : 0;
          const boxW = widths[idx];
          const entry: WordDraw = {
            word: words[wi],
            isHi,
            x: cx,
            y: centerY,
            w: boxW,
            textW: boxW - padX * 2,
            padX,
          };
          cx += boxW + gap;
          return entry;
        });
      };

      let entries = buildLineEntries(lineStartX);
      for (let attempt = 0; attempt < 26; attempt++) {
        const minVis = minCharVisible(entries, chosenFontPx);
        if (minVis >= 0.72 || lineStartX <= W * 0.028) break;
        lineStartX = Math.max(W * 0.028, lineStartX - W * 0.022);
        entries = buildLineEntries(lineStartX);
      }

      // Ensure at least the right side of the block tucks slightly behind #2 or #1 for depth (without touching callout)
      const maxRight = entries[entries.length - 1].x + entries[entries.length - 1].w;
      const minVisNow = minCharVisible(entries, chosenFontPx);
      if (minVisNow > 0.94 && maxRight < targetRightEdge) {
        const shift = Math.min(targetRightEdge - maxRight, W * 0.14);
        const shifted = buildLineEntries(lineStartX + shift);
        if (minCharVisible(shifted, chosenFontPx) >= 0.72) {
          entries = shifted;
        }
      }

      worstAcrossLines = Math.min(worstAcrossLines, minCharVisible(entries, chosenFontPx));
      candidateWords.push(...entries);
    }

    placedWords = candidateWords;
    if (worstAcrossLines >= 0.68 || chosenFontPx <= minFontPx) {
      break;
    }
    chosenFontPx = Math.max(minFontPx, chosenFontPx - Math.round(H * 0.012));
  }
  fontPx = chosenFontPx;

  // Draw crisp heavy lettering and solid red highlight block onto transparent backdrop canvas
  ctx.save();
  ctx.font = `900 ${fontPx}px ${THUMB_CONDENSED_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  for (const item of placedWords) {
    if (item.isHi) {
      const boxH = fontPx * 0.96;
      const boxY = item.y - boxH * 0.52;
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.roundRect(item.x, boxY, item.w, boxH, Math.round(fontPx * 0.08));
      ctx.fill();

      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = Math.max(4, Math.round(fontPx * 0.04));
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.fillText(item.word, item.x + item.padX, item.y);
    } else {
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = Math.max(10, Math.round(fontPx * 0.1));
      ctx.strokeText(item.word, item.x, item.y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(item.word, item.x, item.y);
    }
  }
  ctx.restore();

  // Cast soft dark pillar shadows directly onto the headline text & red block along sun direction (right & down)
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.filter = `blur(${Math.round(H * 0.018)}px)`;
  ctx.fillStyle = 'rgba(4, 9, 22, 0.56)';
  const shadowDx = W * 0.022;
  const shadowDy = H * 0.022;
  for (const spec of specs) {
    const poly = getPillarScreenPolygon(spec, camera, W, H);
    ctx.beginPath();
    poly.forEach((pt, pi) => {
      const sx = pt.x + shadowDx;
      const sy = pt.y + shadowDy;
      if (pi === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.fill();
  }
  ctx.filter = 'none';
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  const planeDist = 15.2;
  const frustumH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * planeDist;
  const frustumW = frustumH * camera.aspect;

  const geo = new THREE.PlaneGeometry(frustumW, frustumH);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: tex,
    emissiveIntensity: 0.44,
    roughness: 0.72,
    metalness: 0.0,
    envMapIntensity: 0.08,
    transparent: true,
    alphaTest: 0.04,
    depthWrite: false,
    toneMapped: false,
  });

  const camFwd = new THREE.Vector3();
  camera.getWorldDirection(camFwd);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(camera.position).addScaledVector(camFwd, planeDist);
  mesh.quaternion.copy(camera.quaternion);
  mesh.receiveShadow = true;
  mesh.renderOrder = -1;

  return {
    mesh,
    dispose: () => {
      tex.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}

export async function renderVideoThumbnailToCanvas(
  canvas: HTMLCanvasElement,
  config: VideoTemplateConfig,
  options: ThumbnailOptions,
  imageCache: Map<string, HTMLImageElement>
): Promise<void> {
  const targetW = Math.max(320, Math.round(options.width));
  const targetH = Math.max(180, Math.round(options.height));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const rw = targetW * 2;
  const rh = targetH * 2;

  if (options.style === 'megaDuel') {
    const { canvas: glCanvas, renderer, isSoftwareGl } = getSharedThumbnailRenderer(rw, rh);
    const maxAniso = isSoftwareGl ? 4 : renderer.capabilities.getMaxAnisotropy();
    await renderMegaDuelThumbnail(
      canvas,
      config,
      options,
      { renderer, glCanvas, maxAniso, imageCache },
      ensureImagesLoaded,
      ensureThumbnailFontsLoaded
    );
    return;
  }

  const isPromptStyle = isThumbnailPromptStyle(options.style);
  const promptCamPreset = isPromptStyle ? getPromptCameraPreset(options.style as ThumbnailPromptStyleId) : null;
  const isNo1Real = options.style === 'isNo1Real';
  const isLadder = options.style === 'ladder' || isNo1Real;
  const showHeadline = options.showHeadline !== false;
  const showRanks = options.showRankNumbers !== false;
  const showIcons = options.showItemIcons !== false;

  // For "Hand on the Phone", render the bright 3D square-tiled pillars screen texture first on sharedGl
  let handScreenCanvas: HTMLCanvasElement | null = null;
  if (options.style === 'handOnPhone') {
    handScreenCanvas = document.createElement('canvas');
    handScreenCanvas.width = 560;
    handScreenCanvas.height = 272;
    await renderVideoThumbnailToCanvas(
      handScreenCanvas,
      config,
      {
        ...options,
        style: 'ladder',
        ladderCount: 6,
        ladderMystery: false,
        bigNumber: '',
        showHeadline: false,
        showRankNumbers: false,
        showItemIcons: showIcons,
        width: 560,
        height: 272,
      },
      imageCache
    );
  }

  const specs = buildPillarSpecs(config, options);

  const preloadUrls: string[] = [];
  if (showIcons) {
    for (const spec of specs) {
      if (!spec.isMystery && spec.item.imageUrl) preloadUrls.push(spec.item.imageUrl);
      if (!spec.hideRoofFlag) {
        const flagUrl = getFlagAssetUrl(spec.item.country);
        if (flagUrl) preloadUrls.push(flagUrl);
      }
    }
  }
  await Promise.all([
    ensureImagesLoaded(preloadUrls, imageCache),
    ensureThumbnailFontsLoaded(),
  ]);

  const { canvas: glCanvas, renderer, isSoftwareGl } = getSharedThumbnailRenderer(rw, rh);
  const maxAniso = isSoftwareGl ? 4 : renderer.capabilities.getMaxAnisotropy();

  const disposables: Array<{ dispose: () => void }> = [];
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    promptCamPreset ? promptCamPreset.fov : isLadder ? LADDER_CAM_FOV : 34,
    rw / rh,
    0.1,
    1000
  );
  camera.layers.enableAll();
  if (promptCamPreset) {
    camera.position.copy(promptCamPreset.position);
    camera.lookAt(promptCamPreset.lookAt);
  } else if (isLadder) {
    camera.position.copy(LADDER_CAM_POS);
    camera.lookAt(LADDER_CAM_LOOK);
  } else {
    camera.position.set(0.95, 1.85, 19.3);
    camera.lookAt(-1.15, 4.45, 0.0);
  }
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  const effectiveConfig: VideoTemplateConfig =
    promptCamPreset?.forceSkyMode
      ? {
          ...config,
          floorStyle:
            options.style === 'spotlightNo1'
              ? 'darkMirror'
              : isPromptStyle
                ? 'glossyTiles'
                : config.floorStyle,
          skyMode: promptCamPreset.forceSkyMode,
          cloudAmount:
            options.style === 'countdownSplit' || options.style === 'top3Podium'
              ? 32
              : options.style === 'spotlightNo1'
                ? 42
                : 48,
        }
      : config;

  const look = resolveEffectiveLook(effectiveConfig);
  const floorDef = look.floorDef;
  const skyCfg = resolveEffectiveSky(effectiveConfig, floorDef);
  const ladderSunLeft = new THREE.Vector3(-0.91, 0.28, 0.3).normalize();
  const baseFloorSun = new THREE.Vector3(...(skyCfg.isExplicitSky ? skyCfg.sunDir : floorDef.sunDir)).normalize();
  const sunDir = promptCamPreset?.sunDir
    ? promptCamPreset.sunDir.clone().normalize()
    : isLadder
      ? look.floorStyle === 'glossyTiles' && !skyCfg.isExplicitSky
        ? ladderSunLeft
        : baseFloorSun.clone().lerp(ladderSunLeft, 0.45).normalize()
      : look.floorStyle === 'glossyTiles' && !skyCfg.isExplicitSky
        ? new THREE.Vector3(-0.78, 0.56, 0.34).normalize()
        : baseFloorSun;

  renderer.toneMappingExposure = skyCfg.nightMode ? 1.02 : 1.0;

  const cinematicEnv = createCinematicEnvironment(renderer, sunDir, 'boldTiles', floorDef, skyCfg);
  disposables.push(cinematicEnv);

  const isTop3Podium = options.style === 'top3Podium';
  const isSpotlightNo1 = options.style === 'spotlightNo1';
  const isHandOnPhone = options.style === 'handOnPhone';

  const effectiveEnvIntensity = (
    isTop3Podium
      ? 0.92
      : isSpotlightNo1
        ? 0.36
        : look.pillarStyle === 'polishedMetal'
          ? skyCfg.nightMode
            ? 1.15
            : 1.05
          : look.pillarStyle === 'brushedSteel'
            ? 0.78
            : look.pillarStyle === 'carbonFibre'
              ? 0.72
              : look.pillarStyle === 'frostedGlass'
                ? 0.68
                : isLadder || isPromptStyle
                  ? 0.22
                  : 0.28
  ) * skyCfg.def.envBoost * (0.72 + 0.28 * skyCfg.brightnessFactor);

  scene.environment = cinematicEnv.envMap;
  scene.environmentIntensity = effectiveEnvIntensity;
  const thumbFogCol = new THREE.Color(skyCfg.fogColor);
  if (skyCfg.isExplicitSky) {
    thumbFogCol.multiplyScalar(THREE.MathUtils.clamp(0.45 + 0.55 * skyCfg.brightnessFactor, 0.25, 1.35));
  }
  scene.background = thumbFogCol.clone();
  scene.fog = isHandOnPhone
    ? null
    : new THREE.Fog(
        thumbFogCol.clone(),
        floorDef.id === 'studioCyc' ? 58 : options.style === 'citySkyline' ? 42 : 68,
        floorDef.id === 'studioCyc' ? 210 : options.style === 'citySkyline' ? 145 : 250
      );

  if (!isHandOnPhone) {
    cinematicEnv.skyMesh.position.copy(camera.position);
    cinematicEnv.skyMesh.renderOrder = -10;
    scene.add(cinematicEnv.skyMesh);
  }

  const hemiLight = new THREE.HemisphereLight(
    isSpotlightNo1 ? '#60a5fa' : skyCfg.hemiSky,
    isSpotlightNo1 ? '#1e3a8a' : skyCfg.hemiGround,
    isSpotlightNo1
      ? 0.88
      : isHandOnPhone
        ? 0.92
        : isLadder || isPromptStyle
          ? Math.max(0.32, skyCfg.hemiIntensity)
          : skyCfg.hemiIntensity
  );
  hemiLight.layers.enableAll();
  scene.add(hemiLight);

  let nightRim: THREE.DirectionalLight | null = null;
  if (skyCfg.nightMode || skyCfg.skyFillIntensity > 0.01) {
    nightRim = new THREE.DirectionalLight(
      isSpotlightNo1 ? '#93c5fd' : skyCfg.skyFillColor,
      isSpotlightNo1 ? 0.42 : skyCfg.isExplicitSky ? skyCfg.skyFillIntensity : 0.24
    );
    nightRim.position.set(85, 68, -95);
    nightRim.layers.enableAll();
    scene.add(nightRim);
  }

  const dirLight = new THREE.DirectionalLight(
    isHandOnPhone ? '#fff4e0' : skyCfg.sunColor,
    isSpotlightNo1
      ? 0.65
      : isHandOnPhone
        ? 1.95
        : isLadder || isPromptStyle
          ? Math.max(skyCfg.sunIntensity, 2.85)
          : skyCfg.sunIntensity
  );
  dirLight.position.copy(sunDir).multiplyScalar(75);
  dirLight.castShadow = !isHandOnPhone;
  const shadowRes = isSoftwareGl ? 1024 : 2048;
  dirLight.shadow.mapSize.set(shadowRes, shadowRes);
  dirLight.shadow.camera.left = isLadder || isPromptStyle ? -26 : -20;
  dirLight.shadow.camera.right = isLadder || isPromptStyle ? 26 : 20;
  dirLight.shadow.camera.top = isLadder || isPromptStyle ? 24 : 18;
  dirLight.shadow.camera.bottom = isLadder || isPromptStyle ? -14 : -10;
  dirLight.shadow.camera.near = 5;
  dirLight.shadow.camera.far = 160;
  dirLight.shadow.bias = -0.0002;
  dirLight.shadow.normalBias = 0.024;
  dirLight.shadow.radius = 2.8;
  dirLight.target.position.set(isLadder ? 1.5 : 0.5, 2.8, 0.0);
  dirLight.layers.enableAll();
  scene.add(dirLight, dirLight.target);

  try {
    let thumbMatSets: PillarMaterialInstanceSet[] = [];
    let unifiedFloorShader: ReturnType<typeof createUnifiedFloorReflectorShader> | null = null;
    let rankGoldMats: [THREE.Material, THREE.Material] | null = null;
    let rankSilverMats: [THREE.Material, THREE.Material] | null = null;
    let rankBronzeMats: [THREE.Material, THREE.Material] | null = null;

    const thumbLightingFx = resolveLightingEffects(effectiveConfig);
    const activeThumbLighting = computeLightingParams(
      thumbLightingFx.shadowIntensity,
      thumbLightingFx.bloomIntensity,
      {
        baseShadowOpacity: isSpotlightNo1 ? 0.55 : isLadder ? Math.max(floorDef.shadowOpacity, 0.44) : floorDef.shadowOpacity,
        baseContactAoOpacity: floorDef.id === 'studioCyc' ? 0.48 : 0.78,
        baseSideScale: isLadder || isPromptStyle ? 0.46 : 0.56,
        baseSunIntensity: dirLight.intensity,
        baseHemiIntensity: hemiLight.intensity,
        baseSkyFillIntensity: nightRim ? nightRim.intensity : 0,
        baseEnvIntensity: effectiveEnvIntensity,
        baseShadowRadius: dirLight.shadow.radius,
        isNight: floorDef.nightMode,
      }
    );

    const calloutLayout = isNo1Real
      ? computeIsNo1RealCalloutLayout(camera, specs, options, rw, rh)
      : null;

    if (isHandOnPhone && handScreenCanvas) {
      const screenTex = new THREE.CanvasTexture(handScreenCanvas);
      screenTex.colorSpace = THREE.SRGBColorSpace;
      screenTex.anisotropy = maxAniso;
      disposables.push(screenTex);
      buildHandOnPhoneScene(scene, screenTex, disposables);
    } else {
      const citySkyline = floorDef.horizonCityline
        ? createCityRooftopSkyline(floorDef.fogColor)
        : null;
      if (citySkyline) {
        scene.add(citySkyline.group);
        disposables.push(citySkyline);
      }

      const floorGeo = new THREE.PlaneGeometry(520, 520);
      const effectiveRefl = isSpotlightNo1 ? Math.max(look.floorReflection, 46) : look.floorReflection;
      unifiedFloorShader = createUnifiedFloorReflectorShader(
        floorDef,
        effectiveRefl,
        rw / rh,
        'high'
      );
      unifiedFloorShader.uniforms.uReflFadeStart.value = 22.0;
      unifiedFloorShader.uniforms.uReflFadeEnd.value = 92.0;
      unifiedFloorShader.uniforms.uHorizonFadeStart.value = floorDef.id === 'studioCyc' ? 38.0 : 75.0;
      unifiedFloorShader.uniforms.uHorizonFadeEnd.value = floorDef.id === 'studioCyc' ? 140.0 : 240.0;

      if (effectiveRefl <= 0.5) {
        const floorMat = new THREE.ShaderMaterial({
          uniforms: unifiedFloorShader.uniforms,
          vertexShader: unifiedFloorShader.vertexShader,
          fragmentShader: unifiedFloorShader.fragmentShader,
        });
        const groundMesh = new THREE.Mesh(floorGeo, floorMat);
        groundMesh.rotation.x = -Math.PI / 2;
        groundMesh.renderOrder = 0;
        scene.add(groundMesh);
        disposables.push(floorGeo, floorMat);
      } else {
        const floorReflector = new Reflector(floorGeo, {
          clipBias: 0.003,
          textureWidth: Math.min(isSoftwareGl ? 1024 : 1536, rw),
          textureHeight: Math.min(isSoftwareGl ? 1024 : 1536, rh),
          color: 0xffffff,
          shader: unifiedFloorShader,
          multisample: 0,
        });
        floorReflector.rotation.x = -Math.PI / 2;
        floorReflector.renderOrder = 0;
        const origThumbReflectorBefore = floorReflector.onBeforeRender;
        floorReflector.onBeforeRender = function (ren, sc, cam, geo, mat, grp) {
          if (sc.overrideMaterial || sc.userData?.isBloomExtract) return;
          origThumbReflectorBefore.call(this, ren, sc, cam, geo, mat, grp);
        };
        scene.add(floorReflector);
        disposables.push(floorGeo, floorReflector);
      }

      const shadowGeo = new THREE.PlaneGeometry(520, 520);
      const shadowMat = new THREE.ShadowMaterial({
        color: new THREE.Color(floorDef.shadowColor),
        opacity: activeThumbLighting.castShadowOpacity,
        transparent: true,
        depthWrite: false,
      });
      const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = 0.006;
      shadowPlane.receiveShadow = true;
      scene.add(shadowPlane);
      disposables.push(shadowGeo, shadowMat);

      const styleBasePool = createPillarStyleBasePool(look.pillarStyle, maxAniso, 'high', {
        metalVariant: look.pillarMetalVariant,
        marbleVariant: look.pillarMarbleVariant,
        reliefTexture: look.pillarReliefTexture,
      });
      const contactAoGeo = new THREE.PlaneGeometry(1, 1);
      const contactAoMat = new THREE.MeshBasicMaterial({
        map: cinematicEnv.contactAoTex,
        transparent: true,
        depthWrite: false,
        opacity: activeThumbLighting.contactAoOpacity,
      });

      const baseHemiSky = hemiLight.color.clone();
      const baseHemiGround = hemiLight.groundColor.clone();
      const baseHemiInt = hemiLight.intensity;
      if (!isSpotlightNo1) {
        dirLight.intensity = activeThumbLighting.sunIntensity;
        hemiLight.intensity = activeThumbLighting.hemiIntensity;
        hemiLight.groundColor.copy(baseHemiGround).lerp(baseHemiSky, activeThumbLighting.ambientGroundLift);
        if (nightRim) nightRim.intensity = activeThumbLighting.skyFillIntensity;
        scene.environmentIntensity = activeThumbLighting.envIntensity;
      }
      dirLight.castShadow = activeThumbLighting.castShadowsEnabled;
      dirLight.shadow.radius = activeThumbLighting.shadowRadius;
      shadowPlane.visible =
        activeThumbLighting.castShadowsEnabled && activeThumbLighting.castShadowOpacity > 0.001;
      contactAoMat.visible =
        activeThumbLighting.castShadowsEnabled && activeThumbLighting.contactAoOpacity > 0.001;
      const thumbFlagAmbientComp =
        1.0 - activeThumbLighting.hemiIntensity / Math.max(0.25, baseHemiInt);

      const panelDropShadowTex = createFlagPanelDropShadowTexture();
      const panelDropShadowMat = new THREE.MeshBasicMaterial({
        map: panelDropShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.78,
      });
      const panelBackingGeo = new THREE.PlaneGeometry(1, 1);
      const panelBackingMat = new THREE.MeshBasicMaterial({
        color: '#09090b',
      });
      const poleGeo = new THREE.CylinderGeometry(0.04, 0.045, 1.95, 12);
      const poleMat = new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        metalness: 0.85,
        roughness: 0.2,
      });
      const finialGeo = new THREE.SphereGeometry(0.075, 12, 12);
      const finialMat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        metalness: 0.9,
        roughness: 0.18,
      });

      disposables.push(
        styleBasePool,
        contactAoGeo,
        contactAoMat,
        panelDropShadowTex,
        panelDropShadowMat,
        panelBackingGeo,
        panelBackingMat,
        poleGeo,
        poleMat,
        finialGeo,
        finialMat
      );

      // Flat modern smartphone prop for Prompt #3 ("Pillars Rising From a Phone")
      if (options.style === 'phoneSkyline') {
        const phoneProp = createFlatSmartphoneProp(15.2, 8.6, maxAniso);
        phoneProp.group.position.set(0.1, 0.0, 0.2);
        scene.add(phoneProp.group);
        disposables.push(phoneProp);
      }

      // Clouds + Sunbeams for Prompt #4 ("Staircase to the Sky")
      if (options.style === 'staircaseSky' && specs[0]) {
        const cloudSun = createCloudBankAndSunbeamsGroup(
          new THREE.Vector3(specs[0].x, specs[0].height - 0.75, specs[0].z)
        );
        scene.add(cloudSun.group);
        disposables.push(cloudSun);
      }

      // Clean spotlight cone + SpotLight for Prompt #9 ("Spotlight on #1")
      if (isSpotlightNo1) {
        const no1 = specs.find((s) => s.rank === 1) ?? specs[0];
        if (no1) {
          const spotRig = createSpotlightBeamCone(
            new THREE.Vector3(no1.x, 0, no1.z),
            no1.width,
            no1.height
          );
          scene.add(spotRig.group);
          disposables.push(spotRig);
        }
      }

      let rankGlyphCache: ReturnType<typeof createText3DGlyphCache> | null = null;
      let rankOutlineCache: ReturnType<typeof createText3DGlyphCache> | null = null;
      let rankOutlineMat: THREE.MeshBasicMaterial | null = null;
      let rankGoldEdgeMat: THREE.MeshBasicMaterial | null = null;
      let rankSilverEdgeMat: THREE.MeshBasicMaterial | null = null;
      let rankBronzeEdgeMat: THREE.MeshBasicMaterial | null = null;
      let rankWhiteMats: [THREE.Material, THREE.Material] | null = null;
      let haloGeo: THREE.PlaneGeometry | null = null;
      let haloGoldMat: THREE.MeshBasicMaterial | null = null;
      let haloSilverMat: THREE.MeshBasicMaterial | null = null;
      let haloBronzeMat: THREE.MeshBasicMaterial | null = null;

      if (isLadder && showHeadline) {
        const headlineBackdrop = createLadderHeadlinePlane(
          camera,
          specs,
          options,
          rw,
          rh,
          maxAniso,
          calloutLayout ? [calloutLayout.screenRect] : []
        );
        markCrispOverlaySubtree(headlineBackdrop.mesh);
        scene.add(headlineBackdrop.mesh);
        disposables.push(headlineBackdrop);
      }

      const thumbNameGlyphCache = showIcons ? createText3DGlyphCache(0.18, 0.022, 0.016) : null;
      const thumbNameOutlineCache = showIcons ? createText3DGlyphCache(0.14, 0.02, 0.036) : null;
      const thumbNameCapMat = showIcons
        ? new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
        : null;
      const thumbNameOutlineMat = showIcons
        ? new THREE.MeshBasicMaterial({ color: '#09090b', toneMapped: false })
        : null;
      if (thumbNameGlyphCache && thumbNameOutlineCache && thumbNameCapMat && thumbNameOutlineMat) {
        disposables.push(
          thumbNameGlyphCache,
          thumbNameOutlineCache,
          thumbNameCapMat,
          thumbNameOutlineMat
        );
      }

      if ((isLadder || isPromptStyle) && showRanks) {
        rankGlyphCache = createText3DGlyphCache(0.28, 0.044, 0.038, 2);
        rankOutlineCache = createText3DGlyphCache(0.24, 0.056, 0.052, 2);
        rankOutlineMat = new THREE.MeshBasicMaterial({ color: '#09090b' });
        rankGoldEdgeMat = new THREE.MeshBasicMaterial({ color: isTop3Podium ? '#78350f' : '#fef9c3', toneMapped: false });
        rankSilverEdgeMat = new THREE.MeshBasicMaterial({ color: isTop3Podium ? '#1e293b' : '#e0f2fe', toneMapped: false });
        rankBronzeEdgeMat = new THREE.MeshBasicMaterial({ color: isTop3Podium ? '#431407' : '#fed7aa', toneMapped: false });

        rankGoldMats = [
          new THREE.MeshStandardMaterial({
            color: '#facc15',
            emissive: '#d97706',
            emissiveIntensity: 0.45,
            metalness: 0.42,
            roughness: 0.24,
            toneMapped: false,
          }),
          new THREE.MeshStandardMaterial({
            color: '#fef9c3',
            emissive: '#fde047',
            emissiveIntensity: 1.45,
            metalness: 0.15,
            roughness: 0.16,
            toneMapped: false,
          }),
        ];
        rankSilverMats = [
          new THREE.MeshStandardMaterial({
            color: '#cbd5e1',
            emissive: '#475569',
            emissiveIntensity: 0.26,
            metalness: 0.62,
            roughness: 0.22,
            toneMapped: false,
          }),
          new THREE.MeshStandardMaterial({
            color: '#f8fafc',
            emissive: '#7dd3fc',
            emissiveIntensity: 1.45,
            metalness: 0.15,
            roughness: 0.14,
            toneMapped: false,
          }),
        ];
        rankBronzeMats = [
          new THREE.MeshStandardMaterial({
            color: '#ea580c',
            emissive: '#9a3412',
            emissiveIntensity: 0.42,
            metalness: 0.48,
            roughness: 0.26,
            toneMapped: false,
          }),
          new THREE.MeshStandardMaterial({
            color: '#ffedd5',
            emissive: '#fb923c',
            emissiveIntensity: 1.45,
            metalness: 0.15,
            roughness: 0.16,
            toneMapped: false,
          }),
        ];
        rankWhiteMats = [
          new THREE.MeshStandardMaterial({
            color: '#ffffff',
            emissive: '#cbd5e1',
            emissiveIntensity: 0.18,
            metalness: 0.05,
            roughness: 0.35,
          }),
          new THREE.MeshStandardMaterial({
            color: '#1e293b',
            metalness: 0.12,
            roughness: 0.5,
          }),
        ];

        haloGeo = new THREE.PlaneGeometry(1, 1);
        const goldHaloTex = createTightGlowHaloTexture(
          'rgba(254, 240, 138, 0.95)',
          'rgba(245, 158, 11, 0.56)'
        );
        const silverHaloTex = createTightGlowHaloTexture(
          'rgba(224, 242, 254, 0.95)',
          'rgba(56, 189, 248, 0.58)'
        );
        const bronzeHaloTex = createTightGlowHaloTexture(
          'rgba(254, 215, 170, 0.95)',
          'rgba(234, 88, 12, 0.58)'
        );
        haloGoldMat = new THREE.MeshBasicMaterial({
          map: goldHaloTex,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        });
        haloSilverMat = new THREE.MeshBasicMaterial({
          map: silverHaloTex,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        });
        haloBronzeMat = new THREE.MeshBasicMaterial({
          map: bronzeHaloTex,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        });

        disposables.push(
          rankGlyphCache,
          rankOutlineCache,
          rankOutlineMat,
          rankGoldEdgeMat,
          rankSilverEdgeMat,
          rankBronzeEdgeMat,
          ...rankGoldMats,
          ...rankSilverMats,
          ...rankBronzeMats,
          ...rankWhiteMats,
          haloGeo,
          goldHaloTex,
          silverHaloTex,
          bronzeHaloTex,
          haloGoldMat,
          haloSilverMat,
          haloBronzeMat
        );
      }

      const chamfer = isLadder || isPromptStyle ? 0.068 : 0.075;

      for (let idx = 0; idx < specs.length; idx++) {
        const spec = specs[idx];
        const baseY = spec.baseY ?? 0;

        // For Giant #1, lock #1 height cleanly near the top-right edge so the beveled gold cap sits right across the top
        let effHeight = spec.height;
        if (spec.goldMetalCap) {
          const frontWorldX = spec.x + Math.sin(spec.rotY) * (spec.depth * 0.5);
          const frontWorldZ = spec.z + Math.cos(spec.rotY) * (spec.depth * 0.5);
          const edgeTopY = findWorldYForScreenFraction(camera, frontWorldX, frontWorldZ, 0.012);
          effHeight = Math.max(7.5, Math.min(spec.height, edgeTopY));
        }

        const root = new THREE.Group();
        root.position.set(spec.x, baseY, spec.z);
        root.rotation.y = spec.rotY;
        scene.add(root);

        const topAssembly = new THREE.Group();
        topAssembly.position.y = effHeight;
        root.add(topAssembly);

        const aoMesh = new THREE.Mesh(contactAoGeo, contactAoMat);
        aoMesh.rotation.x = -Math.PI / 2;
        aoMesh.scale.set(spec.width + 0.9, spec.depth + 0.9, 1);
        aoMesh.position.y = 0.012;
        root.add(aoMesh);

        const isBrightNo2 = isNo1Real && spec.rank === 2;
        const sideScale = spec.dimInShade
          ? 0.68
          : isBrightNo2
            ? 0.58
            : isLadder || isPromptStyle
              ? 0.46
              : 0.56;

        let primaryHex = spec.color;
        let bottomHex = spec.color;
        if (!isPromptStyle && look.pillarColorMode !== 'perItem') {
          const pair = resolvePillarColorPairs(
            [spec.item],
            look.pillarColorMode,
            look.pillarAccentColor,
            look.pillarSecondaryColor
          )[0];
          primaryHex = pair.primaryHex;
          bottomHex = pair.bottomHex;
        }

        const matSet = createStyledPillarMaterials({
          styleId: isPromptStyle ? 'boldTiles' : look.pillarStyle,
          pool: styleBasePool,
          primaryHex,
          bottomHex,
          colorMode: isPromptStyle ? 'perItem' : look.pillarColorMode,
          sideScale,
          boostHighlight: isBrightNo2,
          isThumbnail: true,
          quality: 'high',
          roughnessOffset: look.pillarRoughnessOffset,
          metalnessOffset: look.pillarMetalnessOffset,
          textureScale: look.pillarTextureScale,
          solidFinish: look.pillarSolidFinish,
          metalVariant: look.pillarMetalVariant,
          marbleVariant: look.pillarMarbleVariant,
          brushedTopBand: look.pillarBrushedTopBand,
          reliefTexture: look.pillarReliefTexture,
          reliefDepth: look.pillarReliefDepth,
        });
        if (spec.metalFinish) {
          for (const mat of matSet.materialsArray) {
            const std = mat as THREE.MeshStandardMaterial;
            if (std && 'metalness' in std) {
              std.metalness = 0.82;
              std.roughness = 0.22;
            }
          }
        }
        if (spec.dimInShade) {
          matSet.setSideDarknessMultiplier(1.08);
          for (const mat of matSet.materialsArray) {
            const std = mat as THREE.MeshStandardMaterial;
            if (std?.color) {
              std.color.multiplyScalar(0.64);
              std.emissive.set('#1e3a8a');
              std.emissiveIntensity = 0.18;
            }
          }
        } else if (isSpotlightNo1 && spec.rank === 1) {
          matSet.setSideDarknessMultiplier(0.95);
          for (const mat of matSet.materialsArray) {
            const std = mat as THREE.MeshStandardMaterial;
            if (std?.emissive) {
              std.emissive.set('#1d4ed8');
              std.emissiveIntensity = 0.16;
            }
          }
        } else {
          matSet.setSideDarknessMultiplier(activeThumbLighting.sideDarknessMultiplier);
        }
        matSet.updateRepeat(spec.width, spec.depth, effHeight, chamfer);
        thumbMatSets.push(matSet);

        const bodyGeo = createBeveledPillarShaftGeometry(spec.width, spec.depth, chamfer);
        const bodyMesh = new THREE.Mesh(bodyGeo, matSet.materialsArray);
        bodyMesh.scale.y = effHeight;
        bodyMesh.position.y = effHeight * 0.5;
        bodyMesh.castShadow = true;
        bodyMesh.receiveShadow = true;
        root.add(bodyMesh);

        if (spec.goldMetalCap) {
          const goldCap = createGoldMetalCapGroup(spec.width, spec.depth, chamfer, disposables);
          topAssembly.add(goldCap);
        }

        if (spec.goldHaloOnly) {
          const warmHaloTex = createTightGlowHaloTexture(
            'rgba(251, 191, 36, 0.72)',
            'rgba(245, 158, 11, 0.34)'
          );
          const warmHaloGeo = new THREE.PlaneGeometry(spec.width * 3.0, effHeight * 1.24);
          const warmHaloMat = new THREE.MeshBasicMaterial({
            map: warmHaloTex,
            transparent: true,
            depthWrite: false,
            toneMapped: false,
          });
          const warmHaloMesh = new THREE.Mesh(warmHaloGeo, warmHaloMat);
          warmHaloMesh.position.set(0, effHeight * 0.52, -spec.depth * 0.75);
          warmHaloMesh.renderOrder = 1;
          root.add(warmHaloMesh);
          disposables.push(warmHaloTex, warmHaloGeo, warmHaloMat);
        }

        const accents = attachPillarStyle3DAccents({
          styleId: isPromptStyle ? 'boldTiles' : look.pillarStyle,
          root,
          topAssembly,
          width: spec.width,
          depth: spec.depth,
          chamfer,
          accentHex: primaryHex,
          quality: 'high',
          disposables,
        });
        accents.syncBodyHeight(effHeight);

        disposables.push(matSet, bodyGeo);

        const isGameLogo = Boolean(
          spec.item.imageUrl?.includes('/assets/games/') ||
            spec.item.imageUrl?.includes('/assets/clubs/')
        );
        const isFlagEntry = Boolean(
          spec.item.imageUrl?.includes('/assets/flags/') ||
            (config.unitSuffix.toUpperCase().includes('MILLION') &&
              (config.unitPrefix ?? '').trim().length === 0)
        );

        let panelW: number;
        let panelH: number;
        let panelCenterY: number;
        let rankCenterY = 0;

        if (isLadder) {
          const aspect = spec.isMystery ? 0.82 : isFlagEntry ? 2 / 3 : isGameLogo ? 0.68 : 0.86;
          panelW = spec.width * 0.85;
          panelH = panelW * aspect;

          const frontWorldX = spec.x + Math.sin(spec.rotY) * (spec.depth * 0.5);
          const frontWorldZ = spec.z + Math.cos(spec.rotY) * (spec.depth * 0.5);
          const rankH = spec.width * 0.26;
          const nameH = spec.width * 0.26;

          if (spec.rank === 1) {
            const topVisibleY = Math.min(
              effHeight - 0.15,
              findWorldYForScreenFraction(camera, frontWorldX, frontWorldZ, 0.085)
            );
            rankCenterY = topVisibleY - rankH * 0.45;
            panelCenterY = topVisibleY - rankH * (isNo1Real ? 1.42 : 1.15) - panelH * 0.5;
          } else {
            rankCenterY = effHeight + 0.16;
            const maxPanelH = Math.max(0.55, effHeight - nameH - 0.45);
            if (panelH > maxPanelH) {
              panelH = maxPanelH;
              panelW = panelH / aspect;
            }
            panelCenterY = effHeight - panelH * 0.5 - 0.14;
          }
        } else if (isPromptStyle) {
          const isBlankSquare = !showIcons || spec.isGlowingRedMystery;
          const aspect = isBlankSquare ? 0.88 : isFlagEntry ? 2 / 3 : isGameLogo ? 0.82 : 0.88;
          panelW = spec.width * 0.82;
          panelH = Math.min(effHeight * 0.58, panelW * aspect);
          if (spec.goldMetalCap || options.style === 'davidVsGoliath') {
            const frontWorldX = spec.x + Math.sin(spec.rotY) * (spec.depth * 0.5);
            const frontWorldZ = spec.z + Math.cos(spec.rotY) * (spec.depth * 0.5);
            const topVisY = Math.min(
              effHeight - (spec.goldMetalCap ? 0.6 : 0.25),
              findWorldYForScreenFraction(camera, frontWorldX, frontWorldZ, 0.14)
            );
            const rankH = spec.width * 0.24;
            rankCenterY = topVisY - rankH * 0.42;
            panelCenterY = topVisY - (showRanks && !spec.skipRankBadge ? rankH * 1.15 : 0.25) - panelH * 0.5;
          } else {
            rankCenterY = effHeight + 0.18;
            panelCenterY = effHeight - panelH * 0.5 - Math.min(0.28, spec.width * 0.14);
          }
        } else {
          panelW = spec.width * 0.87;
          panelH = panelW * (isFlagEntry ? 2 / 3 : isGameLogo ? 0.68 : 0.92);
          panelCenterY = effHeight - panelH * 0.5 - spec.width * 0.1;
        }

        const panelCanvas = document.createElement('canvas');
        panelCanvas.width = isLadder || isPromptStyle ? 800 : 960;
        panelCanvas.height = Math.max(128, Math.round(panelCanvas.width * (panelH / panelW)));
        let panelRenderRes: FlagPanelRenderResult = {
          aspectRatio: panelW / Math.max(0.01, panelH),
          hasTransparentCutout: false,
        };
        if (spec.isGlowingRedMystery) {
          drawGlowingRedQuestionPanel(panelCanvas);
        } else if (spec.isMystery) {
          drawMysteryQuestionPanel(panelCanvas);
        } else if (!showIcons) {
          drawBlankRoundedDarkPanelCanvas(panelCanvas);
        } else {
          panelRenderRes = renderThumbnailItemPanelCanvas(
            panelCanvas,
            spec.item,
            config,
            isFlagEntry,
            imageCache
          );
        }

        const fittedPanel =
          isFlagEntry && showIcons && !spec.isMystery && !spec.isGlowingRedMystery
            ? computeFlagPanelDimensions(panelW, panelH, panelRenderRes.aspectRatio)
            : { width: panelW, height: panelH };

        const panelTex = new THREE.CanvasTexture(panelCanvas);
        panelTex.colorSpace = THREE.SRGBColorSpace;
        panelTex.wrapS = THREE.ClampToEdgeWrapping;
        panelTex.wrapT = THREE.ClampToEdgeWrapping;
        panelTex.generateMipmaps = true;
        panelTex.minFilter = THREE.LinearMipmapLinearFilter;
        panelTex.magFilter = THREE.LinearFilter;
        panelTex.anisotropy = Math.min(4, maxAniso);
        const panelGeo = new THREE.PlaneGeometry(fittedPanel.width, fittedPanel.height);
        const panelMat = new THREE.MeshBasicMaterial({
          map: panelTex,
          toneMapped: false,
          transparent:
            panelRenderRes.hasTransparentCutout ||
            !showIcons ||
            Boolean(spec.isGlowingRedMystery),
          alphaTest: panelRenderRes.hasTransparentCutout ? 0.45 : 0,
        });
        const panelMesh = new THREE.Mesh(panelGeo, panelMat);
        panelMesh.position.set(0, panelCenterY, spec.depth * 0.5 + 0.036);
        markCrispOverlaySubtree(panelMesh);

        if (matSet.needsOpaqueBackingForPanel && !panelRenderRes.hasTransparentCutout) {
          const backingMesh = new THREE.Mesh(panelBackingGeo, panelBackingMat);
          backingMesh.scale.set(fittedPanel.width + 0.08, fittedPanel.height + 0.08, 1);
          backingMesh.position.set(0, panelCenterY, spec.depth * 0.5 + 0.025);
          markCrispOverlaySubtree(backingMesh);
          root.add(backingMesh);
        }

        const shadowPad = isLadder || isPromptStyle ? 0.2 : 0.3;
        const panelShadowGeo = new THREE.PlaneGeometry(
          fittedPanel.width + shadowPad,
          fittedPanel.height + shadowPad
        );
        const panelShadowMesh = new THREE.Mesh(panelShadowGeo, panelDropShadowMat);
        panelShadowMesh.position.set(0.06, panelCenterY - 0.08, spec.depth * 0.5 + 0.018);
        panelShadowMesh.visible = !panelRenderRes.hasTransparentCutout;
        markCrispOverlaySubtree(panelShadowMesh);

        root.add(panelShadowMesh, panelMesh);
        disposables.push(panelTex, panelGeo, panelMat, panelShadowGeo);

        if (
          (isLadder || isPromptStyle) &&
          showRanks &&
          !spec.skipRankBadge &&
          rankGlyphCache &&
          rankOutlineCache &&
          rankOutlineMat
        ) {
          const rankMats =
            spec.rank === 1
              ? rankGoldMats!
              : spec.rank === 2
                ? rankSilverMats!
                : spec.rank === 3
                  ? rankBronzeMats!
                  : rankWhiteMats!;

          const edgeMat =
            spec.rank === 1
              ? rankGoldEdgeMat!
              : spec.rank === 2
                ? rankSilverEdgeMat!
                : spec.rank === 3
                  ? rankBronzeEdgeMat!
                  : rankOutlineMat;

          const rankScale = spec.width * 0.27;
          const rankCtrl = createPooledText3DLine(
            rankGlyphCache,
            rankMats,
            6,
            rankScale,
            {
              cache: rankOutlineCache,
              material: edgeMat,
              zOffset: spec.rank <= 3 ? -0.018 : -0.028,
            }
          );
          rankCtrl.setText(`#${spec.rank}`, spec.width * 0.65, 0.06);
          const onFrontFace = spec.rank === 1 && (isLadder || spec.goldMetalCap);
          const rankZ = onFrontFace ? spec.depth * 0.5 + 0.16 : spec.depth * 0.34;
          const rankY = onFrontFace ? rankCenterY : rankCenterY + 0.02;
          rankCtrl.group.position.set(0, rankY, rankZ);
          rankCtrl.group.rotation.x = 0.22;
          rankCtrl.group.renderOrder = 3;
          if (spec.rank > 3) {
            markCrispOverlaySubtree(rankCtrl.group);
          }
          root.add(rankCtrl.group);

          if (spec.rank <= 3 && haloGeo) {
            const haloMat =
              spec.rank === 1
                ? haloGoldMat!
                : spec.rank === 2
                  ? haloSilverMat!
                  : haloBronzeMat!;
            const haloMesh = new THREE.Mesh(haloGeo, haloMat);
            const haloW = spec.width * 0.95;
            const haloH = spec.width * 0.62;
            haloMesh.scale.set(haloW, haloH, 1);
            haloMesh.position.set(0, rankY + rankScale * 0.48, rankZ - 0.04);
            haloMesh.rotation.x = 0.22;
            haloMesh.renderOrder = 2;
            root.add(haloMesh);
          }
        }

        const nameH = spec.width * 0.26;
        const nameCenterY = panelCenterY - panelH * 0.5 - nameH * 0.5;

        if (
          spec.showName &&
          showIcons &&
          thumbNameGlyphCache &&
          thumbNameOutlineCache &&
          thumbNameCapMat &&
          thumbNameOutlineMat
        ) {
          const name3D = createPooledText3DLine(
            thumbNameGlyphCache,
            [thumbNameCapMat, thumbNameOutlineMat],
            36,
            nameH * 0.66,
            {
              cache: thumbNameOutlineCache,
              material: thumbNameOutlineMat,
              zOffset: -0.022,
              verticalCenter: true,
            }
          );
          name3D.setText(spec.item.name.toUpperCase(), spec.width * 0.83, 0.055);
          name3D.group.position.set(0, nameCenterY, spec.depth * 0.5 + 0.12);
          markCrispOverlaySubtree(name3D.group);
          root.add(name3D.group);
        }

        if (isLadder && spec.showBigNumberOnFace && options.bigNumber.trim().length > 0) {
          const numW = spec.width * 0.8;
          const numH = spec.width * 0.44;
          const numCanvas = document.createElement('canvas');
          numCanvas.width = 1024;
          numCanvas.height = 566;
          drawNo1BigNumberCanvas(numCanvas, options.bigNumber);
          const numTex = new THREE.CanvasTexture(numCanvas);
          numTex.colorSpace = THREE.SRGBColorSpace;
          numTex.anisotropy = maxAniso;
          const numGeo = new THREE.PlaneGeometry(numW, numH);
          const numMat = new THREE.MeshBasicMaterial({
            map: numTex,
            transparent: true,
            depthWrite: false,
            toneMapped: false,
          });
          const belowPanelAnchor =
            spec.showName && showIcons
              ? nameCenterY - nameH * 0.5
              : panelCenterY - panelH * 0.5;
          const numY = Math.max(4.8, belowPanelAnchor - numH * 0.58);
          const numMesh = new THREE.Mesh(numGeo, numMat);
          numMesh.position.set(0, numY, spec.depth * 0.5 + 0.048);
          root.add(numMesh);
          disposables.push(numTex, numGeo, numMat);
        }

        if (isNo1Real && options.showQuestionMark !== false) {
          const targetIdx = THREE.MathUtils.clamp(
            Math.round(options.calloutTargetSlot ?? 0),
            0,
            specs.length - 1
          );
          if (idx === targetIdx) {
            const qObj = createQuestionMark3DGroup(maxAniso);
            const qScale = spec.width * (spec.rank === 1 ? 0.64 : 0.72);
            qObj.group.scale.setScalar(qScale);
            if (spec.rank === 1) {
              const flagTopY = panelCenterY + panelH * 0.5;
              qObj.group.position.set(
                -spec.width * 0.44,
                flagTopY + qScale * 0.5 + 0.16,
                spec.depth * 0.5 + 0.24
              );
              qObj.group.rotation.set(0.08, 0.16, 0.06);
            } else {
              qObj.group.position.set(
                spec.width * 0.52,
                effHeight + qScale * 0.22,
                spec.depth * 0.5 + 0.22
              );
              qObj.group.rotation.set(0.08, 0.1, -0.06);
            }
            markCrispOverlaySubtree(qObj.group);
            root.add(qObj.group);
            disposables.push(qObj);
          }
        }

        if (!spec.hideRoofFlag) {
          const flagUrl = getFlagAssetUrl(spec.item.country);
          if (flagUrl || isFlagEntry) {
            const poleX = -spec.width * 0.5 + 0.34;
            const poleZ = -spec.depth * 0.22;
            const poleMesh = new THREE.Mesh(poleGeo, poleMat);
            poleMesh.position.set(poleX, effHeight + 0.97, poleZ);
            poleMesh.castShadow = true;

            const finialMesh = new THREE.Mesh(finialGeo, finialMat);
            finialMesh.position.set(poleX, effHeight + 1.94, poleZ);

            const flagTex = createFlagTexture(spec.item.country, maxAniso);
            let flagMeta = {
              aspectRatio: DEFAULT_FLAG_ASPECT_RATIO,
              hasTransparentCutout: spec.item.country.trim().toLowerCase().includes('nepal'),
            };
            if (flagUrl) {
              const loadedFlag = imageCache.get(flagUrl);
              if (loadedFlag && loadedFlag.complete && loadedFlag.naturalWidth > 0) {
                flagMeta = updateFlagTextureFromImage(flagTex, loadedFlag);
              }
            }
            const maxClothW = Math.max(1.25, spec.width * 0.45);
            const roofAspect = resolveRooftopFlagAspectRatio(
              flagMeta.aspectRatio,
              flagMeta.hasTransparentCutout
            );
            const fittedCloth = computeFlagPanelDimensions(
              maxClothW,
              maxClothW * 0.9,
              roofAspect
            );
            const clothW = fittedCloth.width;
            const clothH = fittedCloth.height;
            const clothSim = createFlagClothSim(clothW, clothH, 16, 10, idx * 1.4 + 0.6);
            updateClothSimAtTime(clothSim, 1.35);

            const flagMat = new THREE.MeshStandardMaterial({
              color: '#ffffff',
              map: flagTex,
              emissiveMap: flagTex,
              emissive: new THREE.Color('#ffffff'),
              emissiveIntensity: THREE.MathUtils.clamp(
                0.42 + thumbFlagAmbientComp * 0.14,
                0.3,
                0.64
              ),
              roughness: 0.72,
              metalness: 0.0,
              transparent: flagMeta.hasTransparentCutout,
              alphaTest: flagMeta.hasTransparentCutout ? 0.45 : 0,
              side: THREE.DoubleSide,
            });
            const flagMesh = new THREE.Mesh(clothSim.geometry, flagMat);
            flagMesh.position.set(poleX + 0.02, effHeight + 1.88 - clothH * 0.52, poleZ);
            flagMesh.castShadow = true;
            flagMesh.receiveShadow = false;
            markCrispOverlaySubtree(flagMesh);

            root.add(poleMesh, finialMesh, flagMesh);
            disposables.push(flagTex, clothSim.geometry, flagMat);
          }
        }
      }
    }

    const useDofPass = Boolean(promptCamPreset?.enableShallowDof && !activeThumbLighting.bloomEnabled);

    if (activeThumbLighting.bloomEnabled || useDofPass) {
      const thumbPostPipeline = createPostProcessingPipeline(renderer, scene, camera, rw, rh, 1);
      disposables.push(thumbPostPipeline);
      await thumbPostPipeline.whenReady();
      const baseGoldE = rankGoldMats ? (rankGoldMats[0] as THREE.MeshStandardMaterial).emissiveIntensity : 0.45;
      const baseSilverE = rankSilverMats ? (rankSilverMats[0] as THREE.MeshStandardMaterial).emissiveIntensity : 0.26;
      const baseBronzeE = rankBronzeMats ? (rankBronzeMats[0] as THREE.MeshStandardMaterial).emissiveIntensity : 0.42;

      thumbPostPipeline.render({
        focusTarget: promptCamPreset?.dofFocusPos ?? new THREE.Vector3(0, 3.5, 0),
        enableDof: useDofPass,
        dofAperture: useDofPass ? 0.00024 : undefined,
        dofMaxBlur: useDofPass ? 0.0065 : undefined,
        isNight: floorDef.nightMode,
        isBoldTiles: true,
        bloomEnabled: activeThumbLighting.bloomEnabled,
        bloomStrength: activeThumbLighting.bloomStrength,
        bloomRadius: activeThumbLighting.bloomRadius,
        bloomThreshold: activeThumbLighting.bloomThreshold,
        isExport: true,
        onPrepareBloomExtract: (extracting) => {
          cinematicEnv.skyUniforms.uBloomExtract.value = extracting ? 1.0 : 0.0;
          if (unifiedFloorShader?.uniforms.uBloomExtract) {
            unifiedFloorShader.uniforms.uBloomExtract.value = extracting ? 1.0 : 0.0;
          }
          for (let i = 0; i < thumbMatSets.length; i++) {
            thumbMatSets[i].setBloomExtractMode(extracting);
          }
          if (rankGoldMats) {
            (rankGoldMats[0] as THREE.MeshStandardMaterial).emissiveIntensity = extracting ? 0.98 : baseGoldE;
          }
          if (rankSilverMats) {
            (rankSilverMats[0] as THREE.MeshStandardMaterial).emissiveIntensity = extracting ? 0.88 : baseSilverE;
          }
          if (rankBronzeMats) {
            (rankBronzeMats[0] as THREE.MeshStandardMaterial).emissiveIntensity = extracting ? 0.92 : baseBronzeE;
          }
        },
      });
    } else {
      renderer.render(scene, camera);
    }

    const compCanvas = document.createElement('canvas');
    compCanvas.width = rw;
    compCanvas.height = rh;
    const compCtx = compCanvas.getContext('2d')!;
    compCtx.drawImage(glCanvas, 0, 0, rw, rh);

    if (!isLadder && showHeadline) {
      drawHeadlineOverlay(
        compCtx,
        rw,
        rh,
        options,
        promptCamPreset?.headlineZone ?? 'upperLeft'
      );
    } else if (isNo1Real && calloutLayout) {
      drawIsNo1RealCalloutOverlay(compCtx, rw, calloutLayout);
    }

    const outCtx = canvas.getContext('2d')!;
    outCtx.clearRect(0, 0, targetW, targetH);
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(compCanvas, 0, 0, targetW, targetH);
  } finally {
    for (const d of disposables) {
      d.dispose();
    }
  }
}

export async function generateThumbnailPngBlob(
  config: VideoTemplateConfig,
  options: ThumbnailOptions,
  imageCache: Map<string, HTMLImageElement>
): Promise<{ blob: Blob; dataUrl: string }> {
  const offCanvas = document.createElement('canvas');
  offCanvas.width = options.width;
  offCanvas.height = options.height;
  await renderVideoThumbnailToCanvas(offCanvas, config, options, imageCache);

  const blob = await new Promise<Blob>((resolve, reject) => {
    offCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode PNG blob'))),
      'image/png'
    );
  });
  const dataUrl = offCanvas.toDataURL('image/png');
  return { blob, dataUrl };
}

export async function generateThumbnailDataUrl(
  config: VideoTemplateConfig,
  options: ThumbnailOptions,
  imageCache: Map<string, HTMLImageElement>
): Promise<string> {
  const { dataUrl } = await generateThumbnailPngBlob(config, options, imageCache);
  return dataUrl;
}
