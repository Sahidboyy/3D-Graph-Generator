import type { RankColorModeId, RankNumberStyleId, VideoTemplateConfig } from '../types/template';
import { clamp } from '../utils/timeline';
import { hexRelativeLuminance } from './skyModes';

export interface ResolvedRankStyleSettings {
  colorMode: RankColorModeId;
  style: RankNumberStyleId;
  sizeFrac: number; // 0.15..0.50 (x pillar width W), default 0.22
  singleColor: string;
  firstColor: string;
  secondColor: string;
  thirdColor: string;
  othersColor: string;
  outlineColor: string;
  outlineThickness: number; // 0..0.20 (fraction, default 0.08 = ~8%)
  sizeScale: number; // 0.6..1.6, default 1.0
  glowStrength: number; // 0..100, default 25
}

export const DEFAULT_RANK_NUMBER_STYLE: RankNumberStyleId = 'top3d';
export const DEFAULT_RANK_NUMBER_SIZE_FRAC = 0.22;
export const MAX_TOP_RANK_NUMBER_HEIGHT = 1.4;
export const TOP_RANK_NUMBER_DEPTH_FRAC = 0.05;
export const TOP_RANK_NUMBER_LEFT_INSET_FRAC = 0.08;
export const TOP_RANK_NUMBER_FRONT_INSET_FRAC = 0.10;
export const TOP_RANK_NUMBER_MAX_WIDTH_FRAC = 0.38;

export const DEFAULT_RANK_STYLE: ResolvedRankStyleSettings = {
  colorMode: 'autoByRank',
  style: DEFAULT_RANK_NUMBER_STYLE,
  sizeFrac: DEFAULT_RANK_NUMBER_SIZE_FRAC,
  singleColor: '#ffffff',
  firstColor: '#ffd43b',
  secondColor: '#f1f5f9',
  thirdColor: '#fb923c',
  othersColor: '#ffffff',
  outlineColor: '#09090b',
  outlineThickness: 0.08,
  sizeScale: 1.0,
  glowStrength: 25,
};

function sanitizeHex(val: unknown, fallback: string): string {
  return typeof val === 'string' && /^#[0-9a-f]{3,8}$/i.test(val.trim())
    ? val.trim()
    : fallback;
}

export function resolveRankStyleSettings(
  cfg: Partial<VideoTemplateConfig>
): ResolvedRankStyleSettings {
  const colorMode: RankColorModeId =
    cfg.rankColorMode === 'singleColor' ||
    cfg.rankColorMode === 'matchPillar' ||
    cfg.rankColorMode === 'contrastAware'
      ? cfg.rankColorMode
      : 'autoByRank';

  const outlineThickness =
    typeof cfg.rankOutlineThickness === 'number' && !Number.isNaN(cfg.rankOutlineThickness)
      ? clamp(cfg.rankOutlineThickness, 0, 0.2)
      : DEFAULT_RANK_STYLE.outlineThickness;

  const sizeScale =
    typeof cfg.rankSizeScale === 'number' && !Number.isNaN(cfg.rankSizeScale)
      ? clamp(cfg.rankSizeScale, 0.6, 1.6)
      : DEFAULT_RANK_STYLE.sizeScale;

  const glowStrength =
    typeof cfg.rankGlowStrength === 'number' && !Number.isNaN(cfg.rankGlowStrength)
      ? clamp(Math.round(cfg.rankGlowStrength), 0, 100)
      : DEFAULT_RANK_STYLE.glowStrength;

  const style: RankNumberStyleId = cfg.rankNumberStyle === 'off' ? 'off' : 'top3d';

  const sizeFrac =
    typeof cfg.rankNumberSizeFrac === 'number' && Number.isFinite(cfg.rankNumberSizeFrac)
      ? clamp(cfg.rankNumberSizeFrac, 0.15, 0.5)
      : DEFAULT_RANK_NUMBER_SIZE_FRAC;

  return {
    colorMode,
    style,
    sizeFrac,
    singleColor: sanitizeHex(cfg.rankSingleColor, DEFAULT_RANK_STYLE.singleColor),
    firstColor: sanitizeHex(cfg.rankCustomColors?.first, DEFAULT_RANK_STYLE.firstColor),
    secondColor: sanitizeHex(cfg.rankCustomColors?.second, DEFAULT_RANK_STYLE.secondColor),
    thirdColor: sanitizeHex(cfg.rankCustomColors?.third, DEFAULT_RANK_STYLE.thirdColor),
    othersColor: sanitizeHex(cfg.rankCustomColors?.others, DEFAULT_RANK_STYLE.othersColor),
    outlineColor: sanitizeHex(cfg.rankOutlineColor, DEFAULT_RANK_STYLE.outlineColor),
    outlineThickness,
    sizeScale,
    glowStrength,
  };
}

export interface TopRankNumberPlacement {
  targetHeight: number;
  maxWidth: number;
  actualScale: number;
  renderedWidth: number;
  extrusionDepth: number;
  posX: number;
  posY: number;
  posZ: number;
}

/**
 * Computes exact placement for the extruded 3D rank number ("#12") sitting upright
 * ON the pillar's top face near the left-front corner, facing the same direction as
 * the pillar's front face (no billboarding, no floating gap).
 */
export function computeTopRankNumberPlacement(params: {
  pillarWidth: number;
  pillarDepth: number;
  rawTextWidth: number;
  sizeFrac: number;
  showOutline: boolean;
  faceBevelSize: number;
  outlineBevelSize: number;
  poleX: number;
  poleZ: number;
}): TopRankNumberPlacement {
  const W = Math.max(0.5, params.pillarWidth);
  const D = Math.max(0.4, params.pillarDepth);
  const sizeFrac = clamp(params.sizeFrac, 0.15, 0.5);
  const targetHeight = Math.min(sizeFrac * W, MAX_TOP_RANK_NUMBER_HEIGHT);
  const maxWidth = TOP_RANK_NUMBER_MAX_WIDTH_FRAC * W;
  const rawW = Math.max(0.01, params.rawTextWidth);
  const actualScale = Math.min(targetHeight, maxWidth / rawW);
  const renderedWidth = rawW * actualScale;
  const extrusionDepth = TOP_RANK_NUMBER_DEPTH_FRAC * W;

  const leftEdgeX = -W * 0.5 + TOP_RANK_NUMBER_LEFT_INSET_FRAC * W;
  let posX = leftEdgeX + renderedWidth * 0.5;
  const posZ = D * 0.5 - TOP_RANK_NUMBER_FRONT_INSET_FRAC * W;

  // Ensure the rank number never overlaps the flagpole when they occupy similar Z depth
  const poleClearanceZ = Math.abs(params.poleZ - posZ) < Math.max(0.45, 0.25 * W);
  if (params.poleX > 0 && poleClearanceZ) {
    const safeRightX = params.poleX - Math.max(0.18, 0.08 * W);
    const rightEdgeX = posX + renderedWidth * 0.5;
    if (rightEdgeX > safeRightX) {
      posX -= rightEdgeX - safeRightX;
    }
  } else if (params.poleX < 0 && poleClearanceZ) {
    const safeRightX = Math.min(params.poleX - Math.max(0.14, 0.06 * W), posX + renderedWidth * 0.5);
    const leftAfterShift = safeRightX - renderedWidth;
    if (leftAfterShift >= -W * 0.5 + 0.02 * W) {
      posX = safeRightX - renderedWidth * 0.5;
    }
  }

  // Exact vertical contact: bottom bevel vertex sits at y = 0 (top surface of pillar)
  const bottomBevel = params.showOutline ? params.outlineBevelSize : params.faceBevelSize;
  const posY = bottomBevel * actualScale;

  return {
    targetHeight,
    maxWidth,
    actualScale,
    renderedWidth,
    extrusionDepth,
    posX,
    posY,
    posZ,
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [255, 255, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const cr = clamp(Math.round(r), 0, 255);
  const cg = clamp(Math.round(g), 0, 255);
  const cb = clamp(Math.round(b), 0, 255);
  return `#${((1 << 24) + (cr << 16) + (cg << 8) + cb).toString(16).slice(1)}`;
}

export function scaleHexColor(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(r * factor, g * factor, b * factor);
}

export function mixHexColors(hexA: string, hexB: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const u = clamp(t, 0, 1);
  return rgbToHex(r1 + (r2 - r1) * u, g1 + (g2 - g1) * u, b1 + (b2 - b1) * u);
}

export function computeWcagContrast(hexA: string, hexB: string): number {
  const la = hexRelativeLuminance(hexA);
  const lb = hexRelativeLuminance(hexB);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

export interface ResolvedPillarRankPalette {
  faceColor: string;
  sideColor: string;
  emissiveColor: string;
  emissiveIntensity: number;
  bloomExtractColor: string;
  bloomExtractEmissive: string;
  bloomExtractEmissiveIntensity: number;
  outlineColor: string;
  outlineBevelSize: number;
  showOutline: boolean;
  metalness: number;
  roughness: number;
  contrastVsOutline: number;
  contrastVsSky: number;
}

export function resolvePillarRankPalette(params: {
  rankNum: number;
  pillarColor: string;
  skyMidHex: string;
  skyBrightnessFactor: number;
  settings: ResolvedRankStyleSettings;
}): ResolvedPillarRankPalette {
  const { rankNum, pillarColor, skyMidHex, skyBrightnessFactor, settings } = params;
  const effectiveSky = scaleHexColor(skyMidHex, clamp(skyBrightnessFactor, 0.3, 1.8));
  const skyLum = hexRelativeLuminance(effectiveSky);
  const isVeryBrightSky = skyLum > 0.56;

  let faceColor =
    rankNum === 1
      ? settings.firstColor
      : rankNum === 2
        ? settings.secondColor
        : rankNum === 3
          ? settings.thirdColor
          : settings.othersColor;

  if (settings.colorMode === 'singleColor') {
    faceColor = settings.singleColor;
  } else if (settings.colorMode === 'matchPillar') {
    // Keep matched pillar color bright enough to separate from dark outline
    const pLum = hexRelativeLuminance(pillarColor);
    faceColor = pLum < 0.14 ? mixHexColors(pillarColor, '#ffffff', 0.42) : pillarColor;
  } else if (settings.colorMode === 'contrastAware') {
    if (isVeryBrightSky) {
      // On bright white/snowy skies, strengthen gold/bronze saturation and crisp contrast
      if (rankNum === 1) faceColor = '#f59e0b';
      else if (rankNum === 2) faceColor = settings.outlineThickness < 0.025 ? '#1e293b' : '#f8fafc';
      else if (rankNum === 3) faceColor = '#ea580c';
      else faceColor = settings.outlineThickness < 0.025 ? '#0f172a' : '#ffffff';
    } else {
      // On dark/night/blue skies, luminous bright metals + pure crisp white pop cleanly
      if (rankNum === 1) faceColor = '#ffd43b';
      else if (rankNum === 2) faceColor = '#f8fafc';
      else if (rankNum === 3) faceColor = '#fb923c';
      else faceColor = '#ffffff';
    }
  }

  let outlineColor = settings.outlineColor;
  if (settings.colorMode === 'contrastAware') {
    // Ensure outline contrasts strongly with BOTH face and sky
    const outlineVsFace = computeWcagContrast(faceColor, outlineColor);
    if (outlineVsFace < 3.0) {
      outlineColor = hexRelativeLuminance(faceColor) > 0.4 ? '#09090b' : '#f8fafc';
    }
  }

  const sideColor =
    rankNum === 1 && settings.colorMode === 'autoByRank'
      ? '#78350f'
      : rankNum === 2 && settings.colorMode === 'autoByRank'
        ? '#475569'
        : rankNum === 3 && settings.colorMode === 'autoByRank'
          ? '#6c2708'
          : scaleHexColor(faceColor, 0.38);

  const glowFrac = clamp(settings.glowStrength / 100, 0, 1);
  const rankGlowMult = rankNum <= 3 ? 1.0 : 0.45;
  const emissiveColor =
    rankNum === 1 && (settings.colorMode === 'autoByRank' || settings.colorMode === 'contrastAware')
      ? '#f59e0b'
      : rankNum === 2 && (settings.colorMode === 'autoByRank' || settings.colorMode === 'contrastAware')
        ? '#cbd5e1'
        : rankNum === 3 && (settings.colorMode === 'autoByRank' || settings.colorMode === 'contrastAware')
          ? '#ea580c'
          : faceColor;

  // Base self-illumination keeps face readable in shadow, plus glowStrength boosts rim emissive
  const emissiveIntensity =
    (rankNum <= 3 ? 0.14 : 0.1) + glowFrac * (rankNum <= 3 ? 0.56 : 0.28) * rankGlowMult;

  const isGoldOrBronze = rankNum === 1 || rankNum === 3;
  const showOutline = settings.outlineThickness >= 0.005;
  // Convert outline thickness fraction (default 0.08 = 8%) to 3D glyph bevel expansion
  const outlineBevelSize = clamp(0.018 + settings.outlineThickness * 0.44, 0.015, 0.115);

  return {
    faceColor,
    sideColor,
    emissiveColor,
    emissiveIntensity,
    bloomExtractColor: scaleHexColor(faceColor, rankNum === 2 ? 0.58 : 0.78),
    bloomExtractEmissive: emissiveColor,
    bloomExtractEmissiveIntensity: glowFrac * (rankNum <= 3 ? 1.15 : 0.45),
    outlineColor,
    outlineBevelSize,
    showOutline,
    metalness: rankNum <= 3 ? (isGoldOrBronze ? 0.34 : 0.38) : 0.08,
    roughness: rankNum <= 3 ? 0.2 : 0.22,
    contrastVsOutline: computeWcagContrast(faceColor, outlineColor),
    contrastVsSky: computeWcagContrast(faceColor, effectiveSky),
  };
}
