import type {
  InfoCardCorner,
  PillarLabelLayoutId,
  RankingItem,
  TextBackgroundStyleId,
  TextStyleId,
  TimelineInfo,
  VideoTemplateConfig,
} from '../types/template';

import {
  clampLandscapeFlagAspect,
  resolveRooftopFlagAspectRatio,
} from './flagUtils';

export const DEFAULT_PILLAR_LABEL_LAYOUT: PillarLabelLayoutId = 'topStack';
export const TOP_STACK_PICTURE_WIDTH_FRAC = 1.0;
export const TOP_STACK_PORTRAIT_WIDTH_FRAC = 1.0;
export const DEFAULT_SHOW_VERIFIED_BADGE = false;
export const DEFAULT_INFO_CARD_ENABLED = false;
export const DEFAULT_INFO_CARD_CORNER: InfoCardCorner = 'bottomRight';
export const INFO_CARD_DURATION_SEC = 3.5;

export const BASE_ROOF_FLAG_REF_WIDTH = 4.8;
export const DEFAULT_ROOF_FLAG_BASE_FRAC = 0.62;
export const MAX_ROOF_FLAG_BASE_WIDTH = Number.POSITIVE_INFINITY;

/**
 * Computes rooftop flag width linearly from pillar width (62% of width times flagSizeScale)
 * so rooftop flags scale in lockstep with the 3D rank number at every pillar size.
 */
export function computeRooftopFlagWidth(
  shaftW: number,
  flagSizeScale = 1.0
): number {
  const safeW = Math.max(0.5, shaftW);
  const fScale = Math.max(0.5, Math.min(3.0, flagSizeScale));
  return safeW * DEFAULT_ROOF_FLAG_BASE_FRAC * fScale;
}

/**
 * Computes rooftop flagpole height proportional to the flag height (2.15x) so the
 * full waving flag clears the pillar roof edge cleanly from low camera angles.
 */
export function computeRooftopFlagPoleHeight(
  _shaftW: number,
  poleFlagH: number,
  _flagSizeScale = 1.0
): number {
  const safeFlagH = Math.max(0, poleFlagH);
  return safeFlagH * 2.15;
}

export interface LabelLayoutOptionDef {
  id: PillarLabelLayoutId;
  label: string;
}

export const PILLAR_LABEL_LAYOUT_OPTIONS: readonly LabelLayoutOptionDef[] = [
  { id: 'topStack', label: 'Top stack' },
  { id: 'spread', label: 'Spread' },
  { id: 'lowerThird', label: 'Lower third' },
  { id: 'billboard', label: 'Billboard' },
];

export const INFO_CARD_CORNER_OPTIONS: readonly {
  id: InfoCardCorner;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'topLeft', label: 'Top-Left', shortLabel: 'Top Left' },
  { id: 'topRight', label: 'Top-Right', shortLabel: 'Top Right' },
  { id: 'bottomLeft', label: 'Bottom-Left', shortLabel: 'Bottom Left' },
  { id: 'bottomRight', label: 'Bottom-Right', shortLabel: 'Bottom Right' },
];

function clampNum(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function normalizePillarLabelLayout(val?: string): PillarLabelLayoutId {
  if (val === 'spread' || val === 'topStack' || val === 'lowerThird' || val === 'billboard') return val;
  return DEFAULT_PILLAR_LABEL_LAYOUT;
}

export function normalizeInfoCardCorner(val?: string): InfoCardCorner {
  if (val === 'topLeft' || val === 'topRight' || val === 'bottomLeft' || val === 'bottomRight') {
    return val;
  }
  return DEFAULT_INFO_CARD_CORNER;
}

export interface TextStylePresetDefaults {
  valueColor: string;
  nameColor: string;
  unitColor: string;
  rankColor: string;
  outlineColor: string;
  metalness: number;
  roughness: number;
  bevelSize: number;
  shadowStrength: number;
  outlineThickness: number;
}

export const DEFAULT_TEXT_STYLE: TextStyleId = 'classic';
export const DEFAULT_LAST_PREMIUM_TEXT_STYLE: Exclude<TextStyleId, 'classic'> = 'brushedGold';

export const TEXT_STYLE_OPTIONS: readonly { id: TextStyleId; label: string }[] = [
  { id: 'classic', label: 'Classic' },
  { id: 'brushedGold', label: 'Brushed Gold' },
  { id: 'brushedSteel', label: 'Brushed Steel' },
  { id: 'engraved', label: 'Engraved' },
  { id: 'embossedStone', label: 'Embossed Stone' },
  { id: 'mattePaint', label: 'Matte Paint' },
  { id: 'glassInlay', label: 'Glass Inlay' },
];

export const TEXT_STYLE_DEFAULTS: Record<TextStyleId, TextStylePresetDefaults> = {
  classic: {
    valueColor: '#ffd21f',
    nameColor: '#ffffff',
    unitColor: '#ffffff',
    rankColor: '#ffffff',
    outlineColor: '#09090b',
    metalness: 0.08,
    roughness: 0.42,
    bevelSize: 0.65,
    shadowStrength: 0.6,
    outlineThickness: 0.85,
  },
  brushedGold: {
    valueColor: '#d4af37',
    nameColor: '#f3e5b5',
    unitColor: '#e6cf85',
    rankColor: '#e5c158',
    outlineColor: '#1f1606',
    metalness: 0.92,
    roughness: 0.34,
    bevelSize: 0.14,
    shadowStrength: 0.48,
    outlineThickness: 0.12,
  },
  brushedSteel: {
    valueColor: '#c9d2dc',
    nameColor: '#e8edf2',
    unitColor: '#cfd8e3',
    rankColor: '#d6dee7',
    outlineColor: '#111827',
    metalness: 0.9,
    roughness: 0.36,
    bevelSize: 0.14,
    shadowStrength: 0.48,
    outlineThickness: 0.12,
  },
  engraved: {
    valueColor: '#1f2937',
    nameColor: '#1f2937',
    unitColor: '#1f2937',
    rankColor: '#1f2937',
    outlineColor: '#0f172a',
    metalness: 0.06,
    roughness: 0.84,
    bevelSize: 0.12,
    shadowStrength: 0.62,
    outlineThickness: 0,
  },
  embossedStone: {
    valueColor: '#cbd5e1',
    nameColor: '#e2e8f0',
    unitColor: '#cbd5e1',
    rankColor: '#d4dbe4',
    outlineColor: '#0f172a',
    metalness: 0.04,
    roughness: 0.78,
    bevelSize: 0.15,
    shadowStrength: 0.5,
    outlineThickness: 0,
  },
  mattePaint: {
    valueColor: '#f8fafc',
    nameColor: '#f8fafc',
    unitColor: '#e2e8f0',
    rankColor: '#f8fafc',
    outlineColor: '#0f172a',
    metalness: 0.02,
    roughness: 0.46,
    bevelSize: 0.12,
    shadowStrength: 0.44,
    outlineThickness: 0.08,
  },
  glassInlay: {
    valueColor: '#e0f2fe',
    nameColor: '#f0f9ff',
    unitColor: '#bae6fd',
    rankColor: '#e0f2fe',
    outlineColor: '#e0f2fe',
    metalness: 0.08,
    roughness: 0.18,
    bevelSize: 0.14,
    shadowStrength: 0.36,
    outlineThickness: 0.1,
  },
};

export function normalizeTextStyle(val?: string): TextStyleId {
  if (
    val === 'classic' ||
    val === 'brushedGold' ||
    val === 'brushedSteel' ||
    val === 'engraved' ||
    val === 'embossedStone' ||
    val === 'mattePaint' ||
    val === 'glassInlay'
  ) {
    return val;
  }
  return DEFAULT_TEXT_STYLE;
}

function normalizeHexColor(val: string | undefined, fallback: string): string {
  if (typeof val === 'string' && /^#[0-9a-f]{6}$/i.test(val.trim())) {
    return val.trim().toLowerCase();
  }
  return fallback;
}

export interface ResolvedTextStyleSettings {
  style: TextStyleId;
  isPremium: boolean;
  lastPremiumStyle: Exclude<TextStyleId, 'classic'>;
  defaults: TextStylePresetDefaults;
  valueColor: string;
  nameColor: string;
  unitColor: string;
  rankColor: string;
  outlineColor: string;
  matchPillarColor: boolean;
  metalness: number;
  roughness: number;
  bevelSize: number;
  shadowStrength: number;
  outlineThickness: number;
  hasCustomValueColor: boolean;
  hasCustomNameColor: boolean;
  hasCustomUnitColor: boolean;
  hasCustomRankColor: boolean;
  hasCustomOutlineColor: boolean;
}

export function resolveTextStyleSettings(
  config: Partial<VideoTemplateConfig>
): ResolvedTextStyleSettings {
  const rawLast = normalizeTextStyle(config.textLastPremiumStyle);
  const lastPremiumStyle: Exclude<TextStyleId, 'classic'> =
    rawLast !== 'classic' ? rawLast : DEFAULT_LAST_PREMIUM_TEXT_STYLE;
  const rawStyle = normalizeTextStyle(config.textStyle);
  let style: TextStyleId = rawStyle;
  if (config.textPremiumEnabled === false) {
    style = 'classic';
  } else if (config.textPremiumEnabled === true && rawStyle === 'classic') {
    style = lastPremiumStyle;
  }
  const defaults = TEXT_STYLE_DEFAULTS[style];
  const hasCustomValueColor = typeof config.textValueColor === 'string' && /^#[0-9a-f]{6}$/i.test(config.textValueColor.trim());
  const hasCustomNameColor = typeof config.textNameColor === 'string' && /^#[0-9a-f]{6}$/i.test(config.textNameColor.trim());
  const hasCustomUnitColor = typeof config.textUnitColor === 'string' && /^#[0-9a-f]{6}$/i.test(config.textUnitColor.trim());
  const hasCustomRankColor = typeof config.textRankColor === 'string' && /^#[0-9a-f]{6}$/i.test(config.textRankColor.trim());
  const hasCustomOutlineColor = typeof config.textOutlineColor === 'string' && /^#[0-9a-f]{6}$/i.test(config.textOutlineColor.trim());

  const defaultValueHex =
    style === 'classic' && config.dynamicMoneyScaleUnits
      ? '#ffd21f'
      : defaults.valueColor;
  const defaultUnitHex =
    style === 'classic' && config.dynamicMoneyScaleUnits
      ? '#ffd21f'
      : defaults.unitColor;

  return {
    style,
    isPremium: style !== 'classic',
    lastPremiumStyle,
    defaults,
    valueColor: normalizeHexColor(config.textValueColor, defaultValueHex),
    nameColor: normalizeHexColor(config.textNameColor, defaults.nameColor),
    unitColor: normalizeHexColor(config.textUnitColor, defaultUnitHex),
    rankColor: normalizeHexColor(config.textRankColor, defaults.rankColor),
    outlineColor: normalizeHexColor(config.textOutlineColor, defaults.outlineColor),
    matchPillarColor: Boolean(config.textMatchPillarColor),
    metalness: clampNum(config.textMetalness ?? defaults.metalness, 0, 1),
    roughness: clampNum(config.textRoughness ?? defaults.roughness, 0.04, 1),
    bevelSize: clampNum(config.textBevelSize ?? defaults.bevelSize, 0, 1),
    shadowStrength: clampNum(config.textShadowStrength ?? defaults.shadowStrength, 0, 1),
    outlineThickness: clampNum(config.textOutlineThickness ?? defaults.outlineThickness, 0, 1),
    hasCustomValueColor,
    hasCustomNameColor,
    hasCustomUnitColor,
    hasCustomRankColor,
    hasCustomOutlineColor,
  };
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbTupleToHex(r: number, g: number, b: number): string {
  const toH = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/**
 * Derives a high-contrast text tint and edge line color from a pillar's base color
 * so engraved, embossed stone, and match-pillar-colour modes stay legible at phone size.
 */
export function deriveContrastingPillarTextColor(
  pillarHex: string,
  style: TextStyleId
): { fillHex: string; edgeHex: string; innerRimHex: string } {
  const rgb = hexToRgbTuple(pillarHex);
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;

  if (style === 'engraved') {
    const carved = lum > 0.16 ? mixRgb(rgb, [8, 10, 14], 0.64) : mixRgb(rgb, [0, 0, 0], 0.8);
    const rim = mixRgb(rgb, [255, 255, 255], lum > 0.55 ? 0.25 : 0.38);
    return {
      fillHex: rgbTupleToHex(carved[0], carved[1], carved[2]),
      edgeHex: rgbTupleToHex(carved[0] * 0.65, carved[1] * 0.65, carved[2] * 0.65),
      innerRimHex: rgbTupleToHex(rim[0], rim[1], rim[2]),
    };
  }

  if (style === 'embossedStone') {
    const face =
      lum < 0.58
        ? mixRgb(rgb, [248, 250, 252], 0.42)
        : mixRgb(rgb, [15, 23, 42], 0.36);
    const side =
      lum < 0.58
        ? mixRgb(rgb, [15, 23, 42], 0.24)
        : mixRgb(rgb, [15, 23, 42], 0.52);
    return {
      fillHex: rgbTupleToHex(face[0], face[1], face[2]),
      edgeHex: rgbTupleToHex(side[0], side[1], side[2]),
      innerRimHex: rgbTupleToHex(side[0], side[1], side[2]),
    };
  }

  // Contrasting light/dark tint inspired by pillar hue for metallic, matte, glass, or classic
  const fill =
    lum < 0.55
      ? mixRgb(rgb, [255, 255, 255], 0.78)
      : mixRgb(rgb, [15, 23, 42], 0.78);
  const edge =
    lum < 0.55
      ? mixRgb(rgb, [10, 12, 16], 0.72)
      : mixRgb(rgb, [255, 255, 255], 0.62);
  return {
    fillHex: rgbTupleToHex(fill[0], fill[1], fill[2]),
    edgeHex: rgbTupleToHex(edge[0], edge[1], edge[2]),
    innerRimHex: rgbTupleToHex(edge[0], edge[1], edge[2]),
  };
}

export interface TextBackgroundPresetDefaults {
  color: string;
  borderColor: string;
  opacity: number;
  padding: number;
  radius: number;
}

export const DEFAULT_TEXT_BACKGROUND_STYLE: TextBackgroundStyleId = 'none';

export const TEXT_BACKGROUND_OPTIONS: readonly { id: TextBackgroundStyleId; label: string }[] = [
  { id: 'none', label: 'Transparent (None)' },
  { id: 'translucent', label: 'Frosted Glass' },
  { id: 'solid', label: 'Solid Panel' },
  { id: 'boxed', label: 'Boxed Border' },
  { id: 'perLine', label: 'Per-Line Pills' },
  { id: 'banner', label: 'Full-Width Banner' },
  { id: 'gradient', label: 'Gradient Fade' },
];

export const TEXT_BACKGROUND_DEFAULTS: Record<TextBackgroundStyleId, TextBackgroundPresetDefaults> = {
  none: {
    color: '#09090b',
    borderColor: '#ffffff',
    opacity: 0.78,
    padding: 0.45,
    radius: 0.4,
  },
  translucent: {
    color: '#0f172a',
    borderColor: '#e2e8f0',
    opacity: 0.56,
    padding: 0.48,
    radius: 0.45,
  },
  solid: {
    color: '#09090b',
    borderColor: '#3f3f46',
    opacity: 0.94,
    padding: 0.45,
    radius: 0.35,
  },
  boxed: {
    color: '#09090b',
    borderColor: '#ffd21f',
    opacity: 0.76,
    padding: 0.5,
    radius: 0.25,
  },
  perLine: {
    color: '#09090b',
    borderColor: '#ffffff',
    opacity: 0.84,
    padding: 0.42,
    radius: 0.65,
  },
  banner: {
    color: '#09090b',
    borderColor: '#ffd21f',
    opacity: 0.86,
    padding: 0.42,
    radius: 0,
  },
  gradient: {
    color: '#09090b',
    borderColor: '#ffffff',
    opacity: 0.9,
    padding: 0.5,
    radius: 0,
  },
};

export function normalizeTextBackgroundStyle(val?: string): TextBackgroundStyleId {
  if (
    val === 'none' ||
    val === 'translucent' ||
    val === 'solid' ||
    val === 'boxed' ||
    val === 'perLine' ||
    val === 'banner' ||
    val === 'gradient'
  ) {
    return val;
  }
  return DEFAULT_TEXT_BACKGROUND_STYLE;
}

export interface ResolvedTextBackgroundSettings {
  style: TextBackgroundStyleId;
  enabled: boolean;
  defaults: TextBackgroundPresetDefaults;
  color: string;
  borderColor: string;
  opacity: number;
  padding: number;
  radius: number;
  hasCustomColor: boolean;
  hasCustomBorderColor: boolean;
}

export function resolveTextBackgroundSettings(
  config: Partial<VideoTemplateConfig>
): ResolvedTextBackgroundSettings {
  const style = normalizeTextBackgroundStyle(config.textBackgroundStyle);
  const defaults = TEXT_BACKGROUND_DEFAULTS[style];
  const hasCustomColor =
    typeof config.textBackgroundColor === 'string' &&
    /^#[0-9a-f]{6}$/i.test(config.textBackgroundColor.trim());
  const hasCustomBorderColor =
    typeof config.textBackgroundBorderColor === 'string' &&
    /^#[0-9a-f]{6}$/i.test(config.textBackgroundBorderColor.trim());
  return {
    style,
    enabled: style !== 'none',
    defaults,
    color: normalizeHexColor(config.textBackgroundColor, defaults.color),
    borderColor: normalizeHexColor(config.textBackgroundBorderColor, defaults.borderColor),
    opacity: clampNum(config.textBackgroundOpacity ?? defaults.opacity, 0.1, 1),
    padding: clampNum(config.textBackgroundPadding ?? defaults.padding, 0, 1),
    radius: clampNum(config.textBackgroundRadius ?? defaults.radius, 0, 1),
    hasCustomColor,
    hasCustomBorderColor,
  };
}

export interface WrappedLabelName {
  lines: string[];
  fontPx: number;
  lineHeightPx: number;
}

/**
 * Splits a pillar name into 1 or 2 balanced bold lines and auto-fits font size
 * so long names never clip or require ellipsis truncation.
 */
export function wrapLabelNameLines(
  rawText: string,
  maxWidthPx: number,
  idealFontPx: number,
  minFontPx: number,
  measureWidth: (text: string, fontPx: number) => number,
  maxLines = 2
): WrappedLabelName {
  const clean = rawText.trim().replace(/\s+/g, ' ');
  if (!clean) {
    return { lines: [], fontPx: idealFontPx, lineHeightPx: Math.round(idealFontPx * 1.15) };
  }

  const words = clean.split(' ');

  const fitAtFont = (px: number): string[] | null => {
    if (measureWidth(clean, px) <= maxWidthPx) {
      return [clean];
    }
    if (maxLines <= 1 || words.length <= 1) {
      return null;
    }

    // Search balanced 2-line word split minimizing max line width
    let bestSplit: [string, string] | null = null;
    let bestMaxW = Infinity;
    for (let i = 1; i < words.length; i++) {
      const l1 = words.slice(0, i).join(' ');
      const l2 = words.slice(i).join(' ');
      const w1 = measureWidth(l1, px);
      const w2 = measureWidth(l2, px);
      const worst = Math.max(w1, w2);
      if (w1 <= maxWidthPx && w2 <= maxWidthPx && worst < bestMaxW) {
        bestMaxW = worst;
        bestSplit = [l1, l2];
      }
    }
    return bestSplit;
  };

  for (let px = Math.round(idealFontPx); px >= Math.round(minFontPx); px -= 2) {
    const fitted = fitAtFont(px);
    if (fitted) {
      return {
        lines: fitted,
        fontPx: px,
        lineHeightPx: Math.round(px * 1.14),
      };
    }
  }

  // Fallback at minFontPx with forced split or slight shrink
  let fallbackLines: string[];
  if (maxLines >= 2 && words.length >= 2) {
    let bestSplit: [string, string] = [words[0], words.slice(1).join(' ')];
    let bestWorst = Infinity;
    for (let i = 1; i < words.length; i++) {
      const l1 = words.slice(0, i).join(' ');
      const l2 = words.slice(i).join(' ');
      const worst = Math.max(measureWidth(l1, minFontPx), measureWidth(l2, minFontPx));
      if (worst < bestWorst) {
        bestWorst = worst;
        bestSplit = [l1, l2];
      }
    }
    fallbackLines = bestSplit;
  } else {
    fallbackLines = [clean];
  }

  const maxLineW = Math.max(
    1,
    ...fallbackLines.map((ln) => measureWidth(ln, minFontPx))
  );
  const adjustedPx =
    maxLineW > maxWidthPx
      ? Math.max(12, Math.floor((minFontPx * maxWidthPx) / maxLineW))
      : minFontPx;

  return {
    lines: fallbackLines,
    fontPx: adjustedPx,
    lineHeightPx: Math.round(adjustedPx * 1.14),
  };
}

export interface Name3DLineLayout {
  lines: string[];
  lineCount: 1 | 2;
  fitScale: number;
  lineSpacing: number;
}

/**
 * Splits a pillar name into 1 or 2 balanced lines for extruded 3D text rendering
 * using exact glyph-width measurement and a single shared scale across both lines.
 */
export function compute3DNameLineLayout(
  rawText: string,
  maxWidth: number,
  idealScale: number,
  measureRawWidth: (text: string) => number,
  maxLines = 2
): Name3DLineLayout {
  const clean = rawText.trim().replace(/\s+/g, ' ').toUpperCase();
  if (!clean) {
    return { lines: [], lineCount: 1, fitScale: idealScale, lineSpacing: idealScale * 1.18 };
  }

  const words = clean.split(' ');
  const singleW = Math.max(0.01, measureRawWidth(clean));
  const minComfortScale = idealScale * (0.08 / 0.115);

  // Use 1 line if it fits comfortably at idealScale (or is a single word)
  if (singleW * idealScale <= maxWidth || maxLines <= 1 || words.length <= 1) {
    const fitScale = Math.min(idealScale, maxWidth / singleW);
    return {
      lines: [clean],
      lineCount: 1,
      fitScale,
      lineSpacing: fitScale * 1.18,
    };
  }

  // Otherwise pick the balanced 2-line split that maximizes the shared scale
  let bestSplit: [string, string] = [words[0], words.slice(1).join(' ')];
  let bestWorstW = Infinity;
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' ');
    const l2 = words.slice(i).join(' ');
    const worstW = Math.max(measureRawWidth(l1), measureRawWidth(l2));
    if (worstW < bestWorstW) {
      bestWorstW = worstW;
      bestSplit = [l1, l2];
    }
  }

  const twoLineFit = Math.min(idealScale, maxWidth / Math.max(0.01, bestWorstW));
  // If single line stays above minComfortScale and beats the 2-line split only slightly, prefer 1 crisp line
  const singleLineFit = maxWidth / singleW;
  if (singleLineFit >= minComfortScale && singleLineFit >= idealScale * 0.92) {
    return {
      lines: [clean],
      lineCount: 1,
      fitScale: Math.min(idealScale, singleLineFit),
      lineSpacing: Math.min(idealScale, singleLineFit) * 1.18,
    };
  }

  return {
    lines: bestSplit,
    lineCount: 2,
    fitScale: twoLineFit,
    lineSpacing: twoLineFit * 1.18,
  };
}

export interface PillarLabelLayoutInput {
  pillarWidth: number;
  pillarDepth: number;
  pillarHeight: number;
  labelLayout?: PillarLabelLayoutId;
  nameLineCount?: 1 | 2;
  isFlag?: boolean;
  isLogo?: boolean;
  flagAspectRatio?: number;
  roofFlagAspectRatio?: number;
  logoCardAspect?: number;
  flagSizeScale?: number;
  rankSizeScale?: number;
  dynamicMoneyScale?: boolean;
  hasExtraRatioBadge?: boolean;
  hasCubeBadge?: boolean;
  maxNeighborWidthSpan?: number;
  /** When true (Real Data Look), rooftop flag scales linearly at 0.5*W without the 3.2u cap */
  uncappedRoofFlag?: boolean;
}

export interface PillarLabelLayoutResult {
  shaftW: number;
  shaftD: number;
  pillarHeight: number;
  labelLayout: PillarLabelLayoutId;
  isShortPillar: boolean;
  isBillboard: boolean;
  billboardZOffset: number;
  labelZBase: number;
  contentScale: number;
  regionTopOffset: number;
  regionBottomOffset: number;
  portraitBoxSize: number;
  portraitCornerRadius: number;
  portraitBorderWidth: number;
  flagW: number;
  flagH: number;
  flagCenterOffsetY: number;
  nameFontH: number;
  nameW: number;
  nameH: number;
  nameOffsetY: number;
  numberScale: number;
  numberBaselineOffsetY: number;
  numberMaxW: number;
  unitFontH: number;
  unitW: number;
  unitH: number;
  unitOffsetY: number;
  panelTopOffset: number;
  panelBottomOffset: number;
  panelMidOffset: number;
  poleH: number;
  poleFlagW: number;
  poleFlagH: number;
  rankHeight: number;
  rankBottomOffset: number;
  rankCenterOffset: number;
  rankTopMaxOffset: number;
  rankMaxW: number;
  headLift: number;
}

export function computePillarLabelLayout(
  input: PillarLabelLayoutInput
): PillarLabelLayoutResult {
  const shaftW = Math.max(0.5, input.pillarWidth);
  const shaftD = Math.max(0.4, input.pillarDepth);
  const H = Math.max(0.4, input.pillarHeight);
  const labelLayout = normalizePillarLabelLayout(input.labelLayout);
  const nameLineCount = input.nameLineCount === 2 ? 2 : 1;
  const fScale = clampNum(input.flagSizeScale ?? 1.0, 0.5, 3.0);
  const rScale = clampNum(input.rankSizeScale ?? 1.0, 0.6, 1.6);

  const isShortPillar = H < 2.2 * shaftW;
  const isBillboard = labelLayout === 'billboard';

  // Separate deliberate sizing rules per image category — flush & contained cleanly on pillar front face:
  // - In topStack, picture panels fill 1.00 W flush to top roof edge (y=0) and both side edges (zero bare pillar strips).
  // - Country flags: landscape ratio preserved uncropped (0.62 W outside topStack)
  // - Company/club/game logos: uniform category card aspect (1:1 clubs, 4:3 tech/games)
  // - Human/player portraits: deliberate 4:5 portrait presentation (1.00 W x 1.25 W in topStack, 0.66 W x 0.825 W otherwise)
  const isTopStack = labelLayout === 'topStack';
  const baseBoxFrac = isTopStack
    ? TOP_STACK_PICTURE_WIDTH_FRAC
    : isShortPillar
      ? 0.45
      : 0.62;
  const rawPortraitW = isTopStack
    ? TOP_STACK_PORTRAIT_WIDTH_FRAC * shaftW
    : (isShortPillar ? 0.45 : 0.66) * shaftW;
  const rawFlagOrLogoW = baseBoxFrac * shaftW;
  const rawPortraitBox = input.isFlag || input.isLogo ? rawFlagOrLogoW : rawPortraitW;
  const rawPortraitCornerRadius = isTopStack ? 0 : 0.04 * shaftW;
  const rawPortraitBorderWidth = isTopStack ? 0 : 0.012 * shaftW;
  const flagAspect = clampLandscapeFlagAspect(input.flagAspectRatio);
  const roofFlagAspect = resolveRooftopFlagAspectRatio(
    input.roofFlagAspectRatio ?? input.flagAspectRatio,
    false
  );

  let rawPortraitVisualW = rawPortraitW;
  let rawPortraitVisualH = 1.25 * rawPortraitW; // Consistent 4:5 portrait ratio for human portraits across all layouts
  if (input.isFlag) {
    // Keep country flags landscape (~3:2 / 4:3) uncropped, flush full-width in topStack
    rawPortraitVisualW = rawFlagOrLogoW;
    rawPortraitVisualH = rawFlagOrLogoW / flagAspect;
  } else if (input.isLogo) {
    // Uniform deliberate card aspect ratio per logo category (never jumping per item inside a dataset)
    const cardAspect =
      typeof input.logoCardAspect === 'number' &&
      Number.isFinite(input.logoCardAspect) &&
      input.logoCardAspect > 0
        ? clampNum(input.logoCardAspect, 0.8, 2.0)
        : 4 / 3;
    rawPortraitVisualW = rawFlagOrLogoW;
    rawPortraitVisualH = Math.min(rawFlagOrLogoW, rawFlagOrLogoW / cardAspect);
  }

  // Exact relative typography metrics (Top stack spec vs Spread/Billboard/LowerThird):
  // Top stack: Name 0.115 W, Value 0.26 W, Unit 0.13 W (3D extruded)
  const rawNameFontH = (isTopStack ? 0.115 : 0.13) * shaftW;
  const rawNameBlockH = rawNameFontH * (nameLineCount === 2 ? 2.24 : 1.18);
  const rawValueH = 0.26 * shaftW;
  const rawUnitFontH = (isTopStack ? 0.13 : 0.155) * shaftW * (input.dynamicMoneyScale ? 1.2 : 1.0);
  const rawUnitW = shaftW * 0.88;
  const rawUnitH = rawUnitFontH * 1.22;
  const extraBadgesH =
    (input.hasExtraRatioBadge ? Math.min(0.65, 0.14 * shaftW) : 0) +
    (input.hasCubeBadge ? Math.min(0.75, 0.16 * shaftW) : 0);

  const floorClearance = Math.min(H * 0.1, Math.max(0.08, 0.03 * shaftW));
  const maxAllowedSpanFromTop = Math.max(0.22, H - floorClearance);

  const rawRegionTopOffset = isTopStack ? 0 : -0.08 * shaftW;
  const rawSpecRegionBottom = -Math.min(0.6 * H, 2.6 * shaftW);

  // Determine vertical layout before floor-safety uniform scaling
  let gapPortraitName: number;
  let gapNameValue: number;
  let gapValueUnit: number;

  if (isTopStack) {
    // Exact tight Real Data stack gaps with generous 45% unit-height breathing room below value
    gapPortraitName = 0.07 * shaftW;
    gapNameValue = 0.05 * shaftW;
    gapValueUnit = rawUnitH * 0.45;
  } else if (labelLayout === 'billboard') {
    gapPortraitName = 0.16 * shaftW;
    gapNameValue = 0.16 * shaftW;
    gapValueUnit = rawUnitH * 0.45;
  } else {
    // 'spread' or base upper stack for 'lowerThird'
    gapPortraitName = 0.2 * shaftW;
    gapNameValue = 0.2 * shaftW;
    gapValueUnit = rawUnitH * 0.45;

    if (labelLayout === 'spread' && !isShortPillar) {
      const portraitBottomAbs = Math.abs(rawRegionTopOffset) + rawPortraitVisualH;
      const specBottomAbs = Math.abs(rawSpecRegionBottom);
      const availBelowPortrait = Math.max(0, specBottomAbs - portraitBottomAbs);
      const textSum = rawNameBlockH + rawValueH + rawUnitH;
      const extraSpace = availBelowPortrait - textSum;
      if (extraSpace > 0.46 * shaftW) {
        const eq = clampNum(extraSpace / 3.1, 0.2 * shaftW, 0.42 * shaftW);
        gapPortraitName = eq;
        gapNameValue = eq;
        gapValueUnit = clampNum(eq * 0.44, rawUnitH * 0.42, Math.max(rawUnitH * 0.52, 0.17 * shaftW));
      }
    }
  }

  // On short pillars, uniform contentScale scales the entire stack cleanly to fit inside the face
  let contentScale = 1.0;
  const rawTotalNeed = (s: number) =>
    Math.abs(rawRegionTopOffset) +
    (rawPortraitVisualH +
      gapPortraitName * 0.55 +
      rawNameBlockH +
      gapNameValue * 0.55 +
      rawValueH +
      gapValueUnit +
      rawUnitH +
      extraBadgesH) *
      s;

  const fullStackSpan =
    Math.abs(rawRegionTopOffset) +
    rawPortraitVisualH +
    gapPortraitName +
    rawNameBlockH +
    gapNameValue +
    rawValueH +
    gapValueUnit +
    rawUnitH +
    extraBadgesH;

  if (isTopStack && fullStackSpan > maxAllowedSpanFromTop) {
    // On short topStack pillars, keep panel flush at full width (1.0*W) & top=0 while trimming height & gently scaling text so zero side/top pillar strips appear
    const rawTextAndGaps = fullStackSpan - Math.abs(rawRegionTopOffset) - rawPortraitVisualH;
    const minCardH = 0.5 * shaftW;
    const maxCardHForUnscaledText = maxAllowedSpanFromTop - rawTextAndGaps;
    if (maxCardHForUnscaledText >= minCardH) {
      rawPortraitVisualH = maxCardHForUnscaledText;
    } else {
      rawPortraitVisualH = Math.min(rawPortraitVisualH, Math.max(minCardH, maxAllowedSpanFromTop * 0.52));
      const availForText = Math.max(0.1, maxAllowedSpanFromTop - rawPortraitVisualH);
      contentScale = clampNum(availForText / Math.max(0.1, rawTextAndGaps), 0.2, 1.0);
    }
  } else if (labelLayout !== 'lowerThird' && fullStackSpan > maxAllowedSpanFromTop) {
    const fixedPortraitAndText =
      Math.abs(rawRegionTopOffset) +
      rawPortraitVisualH +
      rawNameBlockH +
      rawValueH +
      rawUnitH +
      extraBadgesH;
    const minGapsSum = 0.025 * shaftW + 0.025 * shaftW + rawUnitH * 0.25;
    const availForGaps = maxAllowedSpanFromTop - fixedPortraitAndText;
    if (availForGaps >= minGapsSum) {
      const gapRatio =
        availForGaps / Math.max(1e-4, gapPortraitName + gapNameValue + gapValueUnit);
      gapPortraitName *= gapRatio;
      gapNameValue *= gapRatio;
      gapValueUnit *= gapRatio;
    } else {
      gapPortraitName = Math.min(gapPortraitName, 0.06 * shaftW);
      gapNameValue = Math.min(gapNameValue, 0.06 * shaftW);
      gapValueUnit = Math.min(gapValueUnit, rawUnitH * 0.4);
      const unscaledCore =
        rawPortraitVisualH +
        gapPortraitName +
        rawNameBlockH +
        gapNameValue +
        rawValueH +
        gapValueUnit +
        rawUnitH +
        extraBadgesH;
      const topGap = Math.min(Math.abs(rawRegionTopOffset), maxAllowedSpanFromTop * 0.08);
      contentScale = clampNum((maxAllowedSpanFromTop - topGap) / Math.max(0.1, unscaledCore), 0.25, 1.0);
    }
  } else if (labelLayout === 'lowerThird') {
    gapPortraitName = Math.min(gapPortraitName, 0.14 * shaftW);
    gapNameValue = Math.min(gapNameValue, 0.14 * shaftW);
    gapValueUnit = Math.max(gapValueUnit, rawUnitH * 0.45);
    if (rawTotalNeed(1.0) > maxAllowedSpanFromTop) {
      gapPortraitName = Math.min(gapPortraitName, 0.06 * shaftW);
      gapNameValue = Math.min(gapNameValue, 0.06 * shaftW);
      gapValueUnit = Math.min(gapValueUnit, rawUnitH * 0.4);
      const core =
        rawPortraitVisualH +
        gapPortraitName +
        rawNameBlockH +
        gapNameValue +
        rawValueH +
        gapValueUnit +
        rawUnitH +
        extraBadgesH;
      const topGap = Math.min(Math.abs(rawRegionTopOffset), maxAllowedSpanFromTop * 0.08);
      contentScale = clampNum((maxAllowedSpanFromTop - topGap) / Math.max(0.1, core), 0.25, 1.0);
    }
  }

  const regionTopOffset = Math.max(-maxAllowedSpanFromTop * 0.08, rawRegionTopOffset);
  const portraitBoxSize = isTopStack ? rawPortraitBox : rawPortraitBox * contentScale;
  const portraitCornerRadius = rawPortraitCornerRadius * contentScale;
  const portraitBorderWidth = rawPortraitBorderWidth * contentScale;
  const flagW = isTopStack ? rawPortraitVisualW : rawPortraitVisualW * contentScale;
  const flagH = isTopStack ? rawPortraitVisualH : rawPortraitVisualH * contentScale;
  const g1 = gapPortraitName * contentScale;
  const g2 = gapNameValue * contentScale;
  const g3 = gapValueUnit * contentScale;
  const nameFontH = rawNameFontH * contentScale;
  const nameH = rawNameBlockH * contentScale;
  const numberScale = rawValueH * contentScale;
  const unitFontH = rawUnitFontH * contentScale;

  const flagCenterOffsetY = regionTopOffset - flagH * 0.5;
  const flagBottomY = regionTopOffset - flagH;

  const nameOffsetY = flagBottomY - g1 - nameH * 0.5;
  const nameBottomY = flagBottomY - g1 - nameH;

  // Name & Unit canvas keep exact aspect ratio cleanly without distortion
  const nameW = shaftW * 0.9 * (contentScale < 0.85 ? clampNum(contentScale + 0.1, 0.7, 1.0) : 1.0);
  const unitW = rawUnitW * contentScale;
  const unitH = rawUnitH * contentScale;

  let numberBaselineOffsetY: number;
  if (labelLayout === 'lowerThird') {
    // Lower third of visible pillar = y at ~0.33 H => offset from top = -0.67 H
    const desiredCenterY = -H * 0.67;
    const minBaselineFromFloor = -maxAllowedSpanFromTop + extraBadgesH * contentScale + unitH + g3;
    const maxBaselineFromName = nameBottomY - g2 - numberScale;
    const targetBaseline = desiredCenterY - numberScale * 0.5;
    numberBaselineOffsetY = clampNum(
      targetBaseline,
      Math.min(minBaselineFromFloor, maxBaselineFromName),
      maxBaselineFromName
    );
  } else {
    numberBaselineOffsetY = nameBottomY - g2 - numberScale;
  }

  const unitOffsetY = numberBaselineOffsetY - g3 - unitH * 0.5;
  const panelTopOffset = regionTopOffset;
  const panelBottomOffset = unitOffsetY - unitH * 0.5;
  const panelMidOffset = (panelTopOffset + panelBottomOffset) * 0.5;
  const regionBottomOffset = Math.min(rawSpecRegionBottom, panelBottomOffset);

  const numberMaxW = shaftW * 0.9;

  // Rooftop flag: 62% W capped at 14 (x flagSizeScale), aspect width/height >= 5/3, pole 1.2x flag height
  const poleFlagW = computeRooftopFlagWidth(shaftW, fScale);
  const poleFlagH = poleFlagW / Math.max(5 / 3, roofFlagAspect);
  const poleH = computeRooftopFlagPoleHeight(shaftW, poleFlagH, fScale);

  const rankHeight = 0.5 * shaftW * rScale;
  const rankBottomOffset = poleH + Math.max(0.28, 0.08 * shaftW);
  const rankCenterOffset = rankBottomOffset + rankHeight * 0.5;
  const rankTopMaxOffset = rankBottomOffset + rankHeight + Math.max(0.18, 0.04 * shaftW);
  const rankMaxW =
    typeof input.maxNeighborWidthSpan === 'number' && input.maxNeighborWidthSpan > 0
      ? Math.min(shaftW * 0.88, input.maxNeighborWidthSpan * 0.92)
      : shaftW * 0.88;

  const billboardZOffset = isBillboard ? shaftD * 0.5 + 0.16 : 0;
  const labelZBase = isBillboard ? billboardZOffset : shaftD * 0.5;

  return {
    shaftW,
    shaftD,
    pillarHeight: H,
    labelLayout,
    isShortPillar,
    isBillboard,
    billboardZOffset,
    labelZBase,
    contentScale,
    regionTopOffset,
    regionBottomOffset,
    portraitBoxSize,
    portraitCornerRadius,
    portraitBorderWidth,
    flagW,
    flagH,
    flagCenterOffsetY,
    nameFontH,
    nameW,
    nameH,
    nameOffsetY,
    numberScale,
    numberBaselineOffsetY,
    numberMaxW,
    unitFontH,
    unitW,
    unitH,
    unitOffsetY,
    panelTopOffset,
    panelBottomOffset,
    panelMidOffset,
    poleH,
    poleFlagW,
    poleFlagH,
    rankHeight,
    rankBottomOffset,
    rankCenterOffset,
    rankTopMaxOffset,
    rankMaxW,
    headLift: 0,
  };
}

export interface ScreenRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function rectsOverlap(a: ScreenRect, b: ScreenRect, pad = 0): boolean {
  return (
    a.x < b.x + b.width + pad &&
    a.x + a.width + pad > b.x &&
    a.y < b.y + b.height + pad &&
    a.y + a.height + pad > b.y
  );
}

export interface InfoCardEvaluation {
  visible: boolean;
  alpha: number;
  slideOffsetPx: number;
  text: string;
  itemIndex: number;
}

export function evaluateInfoCardState(params: {
  t: number;
  timeline: TimelineInfo;
  items: RankingItem[];
  activeIdx: number;
  enabled: boolean;
  uiScale: number;
}): InfoCardEvaluation {
  const { t, timeline, items, activeIdx, enabled, uiScale } = params;
  if (!enabled || activeIdx < 0 || activeIdx >= items.length) {
    return { visible: false, alpha: 0, slideOffsetPx: 0, text: '', itemIndex: -1 };
  }
  const item = items[activeIdx];
  const rawText = item?.callout?.trim() ?? '';
  if (!rawText) {
    return { visible: false, alpha: 0, slideOffsetPx: 0, text: '', itemIndex: -1 };
  }

  const slotStart = timeline.slotStarts[activeIdx] ?? 0;
  const slotDur = timeline.slotDurs[activeIdx] ?? 3.5;
  const mysteryReveal = item.isMysteryReveal
    ? slotStart + Math.min(2.6, slotDur * 0.1)
    : slotStart;
  const elapsed = t - mysteryReveal;
  if (elapsed < 0 || elapsed >= INFO_CARD_DURATION_SEC) {
    return { visible: false, alpha: 0, slideOffsetPx: 0, text: '', itemIndex: -1 };
  }

  const slideInDur = 0.28;
  const fadeOutDur = 0.35;
  const inP = Math.min(1, elapsed / slideInDur);
  const easedIn = 1 - Math.pow(1 - inP, 3);
  const outAlpha =
    elapsed > INFO_CARD_DURATION_SEC - fadeOutDur
      ? Math.max(0, (INFO_CARD_DURATION_SEC - elapsed) / fadeOutDur)
      : 1;
  const alpha = Math.max(0, Math.min(1, easedIn * outAlpha));
  const slideOffsetPx = (1 - easedIn) * Math.round(28 * uiScale);

  return {
    visible: alpha > 0.01,
    alpha,
    slideOffsetPx,
    text: rawText,
    itemIndex: activeIdx,
  };
}

export interface InfoCardLayoutParams {
  preferredCorner: InfoCardCorner;
  canvasW: number;
  canvasH: number;
  safeX: number;
  safeY: number;
  uiScale: number;
  cardW: number;
  cardH: number;
  hudReservedRects: ScreenRect[];
  focusedLabelRect: ScreenRect | null;
}

export function resolveInfoCardPlacement(
  params: InfoCardLayoutParams
): { rect: ScreenRect; corner: InfoCardCorner; slideDirSign: number } {
  const {
    preferredCorner,
    canvasW,
    canvasH,
    safeX,
    safeY,
    uiScale,
    cardW,
    cardH,
    hudReservedRects,
    focusedLabelRect,
  } = params;

  const computeRectForCorner = (corner: InfoCardCorner): ScreenRect => {
    const isLeft = corner === 'topLeft' || corner === 'bottomLeft';
    const isTop = corner === 'topLeft' || corner === 'topRight';
    let x = isLeft ? safeX : canvasW - safeX - cardW;
    let y = isTop ? safeY : canvasH - safeY - cardH;

    // Step past existing HUD rectangles in that corner (watermark / title pill / NOT TO SCALE pill)
    const gap = Math.round(10 * uiScale);
    for (const hud of hudReservedRects) {
      if (rectsOverlap({ x, y, width: cardW, height: cardH }, hud, 4)) {
        if (isTop) {
          y = Math.max(y, hud.y + hud.height + gap);
        } else {
          y = Math.min(y, hud.y - cardH - gap);
        }
      }
    }

    x = clampNum(x, safeX, Math.max(safeX, canvasW - safeX - cardW));
    y = clampNum(y, safeY, Math.max(safeY, canvasH - safeY - cardH));
    return { x, y, width: cardW, height: cardH };
  };

  const oppositeSameSide: Record<InfoCardCorner, InfoCardCorner[]> = {
    topLeft: ['topLeft', 'bottomLeft', 'topRight', 'bottomRight'],
    topRight: ['topRight', 'bottomRight', 'topLeft', 'bottomLeft'],
    bottomLeft: ['bottomLeft', 'topLeft', 'bottomRight', 'topRight'],
    bottomRight: ['bottomRight', 'topRight', 'bottomLeft', 'topLeft'],
  };

  const candidates = oppositeSameSide[preferredCorner];
  const pad = Math.round(14 * uiScale);

  let chosenCorner = preferredCorner;
  let chosenRect = computeRectForCorner(preferredCorner);

  if (focusedLabelRect) {
    for (const cand of candidates) {
      const r = computeRectForCorner(cand);
      if (!rectsOverlap(r, focusedLabelRect, pad)) {
        chosenCorner = cand;
        chosenRect = r;
        break;
      }
    }
  }

  const slideDirSign =
    chosenCorner === 'topLeft' || chosenCorner === 'bottomLeft' ? -1 : 1;

  return {
    rect: chosenRect,
    corner: chosenCorner,
    slideDirSign,
  };
}
