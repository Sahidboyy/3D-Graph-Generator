import type {
  InfoCardCorner,
  PillarLabelLayoutId,
  RankingItem,
  TimelineInfo,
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
export const DEFAULT_ROOF_FLAG_BASE_FRAC = 0.5;
export const MAX_ROOF_FLAG_BASE_WIDTH = 8.6;

/**
 * Computes rooftop flag width from pillar width so flags grow clearly with
 * larger/wider towers while damping sublinearly above normal width to prevent
 * oversized balloons on giant #1 towers.
 */
export function computeRooftopFlagWidth(
  shaftW: number,
  flagSizeScale = 1.0
): number {
  const safeW = Math.max(0.5, shaftW);
  const fScale = Math.max(0.5, Math.min(3.0, flagSizeScale));
  const dampedW =
    safeW <= BASE_ROOF_FLAG_REF_WIDTH
      ? safeW
      : BASE_ROOF_FLAG_REF_WIDTH * Math.pow(safeW / BASE_ROOF_FLAG_REF_WIDTH, 0.86);
  return Math.min(MAX_ROOF_FLAG_BASE_WIDTH, dampedW * DEFAULT_ROOF_FLAG_BASE_FRAC) * fScale;
}

/**
 * Computes consistent rooftop flagpole height across all themes so flags clear
 * both rooftop architecture and front 3D #N rank numbers even on wide #1 towers.
 */
export function computeRooftopFlagPoleHeight(
  shaftW: number,
  poleFlagH: number,
  flagSizeScale = 1.0
): number {
  const safeW = Math.max(0.5, shaftW);
  const fScale = Math.max(0.5, Math.min(3.0, flagSizeScale));
  const poleClear = Math.max(0.26 * safeW, 1.05) * fScale;
  return Math.max(0.48 * Math.min(safeW, 12.0) * fScale, poleFlagH + poleClear);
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
  // Top stack: Name 0.115 W, Value 0.26 W, Unit 0.075 W
  const rawNameFontH = (isTopStack ? 0.115 : 0.13) * shaftW;
  const rawNameBlockH = rawNameFontH * (nameLineCount === 2 ? 2.24 : 1.18);
  const rawValueH = 0.26 * shaftW;
  const rawUnitFontH = (isTopStack ? 0.075 : 0.09) * shaftW * (input.dynamicMoneyScale ? 1.2 : 1.0);
  const rawUnitW = shaftW * 0.88;
  const rawUnitH = Math.max(rawUnitFontH * 1.22, rawUnitW * (96 / 1024));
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
    // Exact tight Real Data stack gaps
    gapPortraitName = 0.07 * shaftW;
    gapNameValue = 0.05 * shaftW;
    gapValueUnit = 0.02 * shaftW;
  } else if (labelLayout === 'billboard') {
    gapPortraitName = 0.16 * shaftW;
    gapNameValue = 0.16 * shaftW;
    gapValueUnit = 0.055 * shaftW;
  } else {
    // 'spread' or base upper stack for 'lowerThird'
    gapPortraitName = 0.2 * shaftW;
    gapNameValue = 0.2 * shaftW;
    gapValueUnit = 0.065 * shaftW;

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
        gapValueUnit = clampNum(eq * 0.44, 0.065 * shaftW, 0.17 * shaftW);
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
    const minGapsSum = 0.025 * shaftW + 0.025 * shaftW + 0.015 * shaftW;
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
      gapValueUnit = Math.min(gapValueUnit, 0.03 * shaftW);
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
    gapValueUnit = Math.min(gapValueUnit, 0.055 * shaftW);
    if (rawTotalNeed(1.0) > maxAllowedSpanFromTop) {
      gapPortraitName = Math.min(gapPortraitName, 0.06 * shaftW);
      gapNameValue = Math.min(gapNameValue, 0.06 * shaftW);
      gapValueUnit = Math.min(gapValueUnit, 0.03 * shaftW);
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
    const minBaselineFromFloor = -maxAllowedSpanFromTop + extraBadgesH * contentScale + unitH * 0.5 + g3;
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

  // Rooftop flag: 45% W baseline scaling noticeably with tower width and clearing front #N badge on every width
  const poleFlagW = computeRooftopFlagWidth(shaftW, fScale);
  const poleFlagH = poleFlagW / roofFlagAspect;
  const poleH = computeRooftopFlagPoleHeight(shaftW, poleFlagH, fScale);

  const rankHeight = 0.5 * shaftW * rScale;
  const rankBottomOffset = poleH + Math.max(0.28, 0.08 * shaftW);
  const rankCenterOffset = rankBottomOffset + rankHeight * 0.5;
  const rankTopMaxOffset = rankBottomOffset + rankHeight + Math.max(0.18, 0.04 * shaftW);
  const rankMaxW =
    typeof input.maxNeighborWidthSpan === 'number' && input.maxNeighborWidthSpan > 0
      ? Math.min(shaftW * 0.88, input.maxNeighborWidthSpan * 0.92)
      : shaftW * 0.88;

  const billboardZOffset = isBillboard
    ? shaftD * 0.5 + Math.max(0.55, 0.14 * shaftW)
    : 0;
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
