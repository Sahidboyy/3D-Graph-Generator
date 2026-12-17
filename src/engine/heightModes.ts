import type { ScaleCurve, VideoTemplateConfig } from '../types/template';
import {
  CASH_COL_DEPTH_WORLD,
  CASH_COL_WIDTH_WORLD,
  H_WIDEN_THRESHOLD,
  clamp,
  computePillarDimensions,
  computeValueRanks,
  type PillarDimensions,
} from '../utils/timeline';

export interface HeightModeDef {
  id: ScaleCurve;
  label: string;
  shortLabel: string;
  description: string;
  isTrueScale: boolean;
}

export const HEIGHT_MODES: readonly HeightModeDef[] = [
  {
    id: 'linear',
    label: 'True Scale (Linear)',
    shortLabel: 'True Scale',
    description: 'Height is strictly proportional to each value.',
    isTrueScale: true,
  },
  {
    id: 'power',
    label: 'Power Curve (Balanced)',
    shortLabel: 'Power Curve',
    description: 'Smooth exponent curve keeps smaller pillars visible.',
    isTrueScale: false,
  },
  {
    id: 'log',
    label: 'Logarithmic',
    shortLabel: 'Logarithmic',
    description: 'Base-10 log scale for multi-order magnitude datasets.',
    isTrueScale: false,
  },
  {
    id: 'fixedStep',
    label: 'Fixed Step Ladder',
    shortLabel: 'Fixed Step',
    description: 'Each rank steps up by a fixed height increment.',
    isTrueScale: false,
  },
  {
    id: 'multiplier',
    label: 'Multiplier Steps',
    shortLabel: 'Multiplier',
    description: 'Each pillar is N times taller than the previous rank.',
    isTrueScale: false,
  },
  {
    id: 'realRatio',
    label: 'Real Ratio Labels',
    shortLabel: 'Real Ratio',
    description: 'True scale heights with relative ratio badges per pillar.',
    isTrueScale: true,
  },
  {
    id: 'manual',
    label: 'Manual',
    shortLabel: 'Manual',
    description: 'Custom height percentage (1–100%) per pillar in the Data table.',
    isTrueScale: false,
  },
];

export const DEFAULT_POWER_EXPONENT = 0.42;
export const DEFAULT_FIXED_STEP_UNITS = 1.0;
export const DEFAULT_MULTIPLIER_FACTOR = 1.25;
export const DEFAULT_MAX_HEIGHT_CAP = 26;

export interface ResolvedHeightPlan {
  mode: ScaleCurve;
  powerExponent: number;
  fixedStepUnits: number;
  multiplierFactor: number;
  showRatioLabels: boolean;
  maxHeightCapEnabled: boolean;
  maxHeightCap: number;
  brokenPillarCap: boolean;
  showNotToScaleTag: boolean;
  dims: PillarDimensions[];
  uncappedHeights: number[];
  isCapped: boolean[];
  ratioLabels: string[];
  tallestHeight: number;
  smallestHeight: number;
  heightRatio: number; // tallestHeight / smallestHeight
  valueRatio: number; // maxVal / minPositiveVal
  smallestPctOfTallest: number; // 0..100 for linear check
  tinySmallestLinearWarning: boolean;
  isNotToScale: boolean;
}

export function formatRatioCompact(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return '1x';
  if (ratio >= 100) return `${Math.round(ratio)}x`;
  if (ratio >= 10) return `${ratio.toFixed(1).replace(/\.0$/, '')}x`;
  if (ratio >= 1.05) return `${ratio.toFixed(1).replace(/\.0$/, '')}x`;
  return '1x';
}

export function computeRatioLabelForItem(
  value: number,
  prevValue: number | null,
  maxValue: number,
  rank: number
): string {
  const safeVal = Math.max(0, value);
  const safeMax = Math.max(0, maxValue);
  if (rank === 1) {
    if (prevValue !== null && prevValue > 0 && safeVal > prevValue) {
      return `${formatRatioCompact(safeVal / prevValue)} the previous`;
    }
    return '#1 tallest';
  }
  if (safeVal <= 0) return 'Minimal vs #1';
  const vsMax = safeMax / safeVal;
  if (prevValue !== null && prevValue > 0) {
    const vsPrev = safeVal / prevValue;
    if (vsPrev >= 1.15 && vsMax < 4.5) {
      return `${formatRatioCompact(vsPrev)} the previous`;
    }
    if (vsMax >= 2.0) {
      return `${formatRatioCompact(vsMax)} smaller than #1`;
    }
    if (vsPrev >= 1.02) {
      return `${formatRatioCompact(vsPrev)} the previous`;
    }
  }
  if (vsMax >= 1.05) {
    return `${formatRatioCompact(vsMax)} smaller than #1`;
  }
  return 'Near #1 height';
}

export function computeDefaultManualPct(value: number, minVal: number, maxVal: number): number {
  const span = Math.max(0.0001, maxVal - minVal);
  const norm = clamp((value - minVal) / span, 0, 1);
  return Math.round(clamp(16 + norm * 84, 5, 100));
}

export function computeAllPillarHeightPlan(config: VideoTemplateConfig): ResolvedHeightPlan {
  const items = config.items;
  const count = items.length;
  const mode: ScaleCurve = config.scaleCurve || 'power';
  const powerExponent = clamp(
    typeof config.powerExponent === 'number' && !Number.isNaN(config.powerExponent)
      ? config.powerExponent
      : DEFAULT_POWER_EXPONENT,
    0.3,
    1.0
  );
  const fixedStepUnits = clamp(
    typeof config.fixedStepUnits === 'number' && !Number.isNaN(config.fixedStepUnits)
      ? config.fixedStepUnits
      : DEFAULT_FIXED_STEP_UNITS,
    0.2,
    4.0
  );
  const multiplierFactor = clamp(
    typeof config.multiplierFactor === 'number' && !Number.isNaN(config.multiplierFactor)
      ? config.multiplierFactor
      : DEFAULT_MULTIPLIER_FACTOR,
    1.1,
    3.0
  );
  const showRatioLabels =
    typeof config.showRealRatioLabels === 'boolean'
      ? config.showRealRatioLabels
      : mode === 'realRatio';
  const maxHeightCapEnabled = Boolean(config.maxHeightCapEnabled);
  const maxHeightCap = clamp(
    typeof config.maxHeightCap === 'number' && !Number.isNaN(config.maxHeightCap)
      ? config.maxHeightCap
      : DEFAULT_MAX_HEIGHT_CAP,
    6,
    120
  );
  const brokenPillarCap = config.brokenPillarCap ?? true;
  const showNotToScaleTag = config.showNotToScaleTag ?? true;

  if (count === 0) {
    return {
      mode,
      powerExponent,
      fixedStepUnits,
      multiplierFactor,
      showRatioLabels,
      maxHeightCapEnabled,
      maxHeightCap,
      brokenPillarCap,
      showNotToScaleTag,
      dims: [],
      uncappedHeights: [],
      isCapped: [],
      ratioLabels: [],
      tallestHeight: 0,
      smallestHeight: 0,
      heightRatio: 1,
      valueRatio: 1,
      smallestPctOfTallest: 100,
      tinySmallestLinearWarning: false,
      isNotToScale: false,
    };
  }

  const isCash = config.theme === 'cash';
  const isBoldTiles = config.theme === 'boldTiles';
  const baseW = isCash ? CASH_COL_WIDTH_WORLD : 4.8;
  const baseD = isCash ? CASH_COL_DEPTH_WORLD : isBoldTiles ? baseW * 0.7 : 4.6;
  const values = items.map((d) => (Number.isFinite(d.value) ? d.value : 0));
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(0.0001, maxVal - minVal);
  const ranks = computeValueRanks(items);

  const dims: PillarDimensions[] = [];
  const uncappedHeights: number[] = [];
  const isCapped: boolean[] = [];
  const ratioLabels: string[] = [];

  // For multiplier steps, pick a clean base height across total steps so #1 stays well-framed while preserving exact N*prev steps
  const multStepsCount = Math.max(0, count - 1);
  const multBaseH = clamp(
    (isBoldTiles ? 24.0 : 32.0) / Math.pow(multiplierFactor, multStepsCount),
    0.18,
    isBoldTiles ? 4.8 : 4.2
  );

  for (let i = 0; i < count; i++) {
    const val = values[i];
    const rank = ranks[i] ?? count - i;
    const rankFromBottom = Math.max(0, count - rank);

    let baseDim: PillarDimensions;
    if (mode === 'linear' || mode === 'realRatio') {
      baseDim = computePillarDimensions(val, minVal, maxVal, 'linear', {
        theme: config.theme,
        unitSuffix: config.unitSuffix,
      });
    } else if (mode === 'power') {
      const norm = clamp((val - minVal) / span, 0, 1);
      const minH = isBoldTiles ? 4.9 : 4.2;
      const rawH = minH + Math.pow(norm, powerExponent) * (isBoldTiles ? 9.6 : 22.0);
      baseDim = applyWidenRule(rawH, baseW, baseD, isBoldTiles);
    } else if (mode === 'log') {
      const safeVal = Math.max(0, val);
      const safeMin = Math.max(0, minVal);
      const safeMax = Math.max(safeMin + 0.0001, maxVal);
      const log10Norm =
        safeMin > 0
          ? (Math.log10(safeVal) - Math.log10(safeMin)) /
            Math.max(0.0001, Math.log10(safeMax) - Math.log10(safeMin))
          : (Math.log10(1 + safeVal) - Math.log10(1 + safeMin)) /
            Math.max(0.0001, Math.log10(1 + safeMax) - Math.log10(1 + safeMin));
      const minH = isBoldTiles ? 4.9 : 4.2;
      const rawH = minH + clamp(log10Norm, 0, 1) * (isBoldTiles ? 9.6 : 22.0);
      baseDim = applyWidenRule(rawH, baseW, baseD, isBoldTiles);
    } else if (mode === 'fixedStep') {
      const minH = isBoldTiles ? 4.9 : 4.2;
      const rawH = minH + rankFromBottom * fixedStepUnits;
      baseDim = applyWidenRule(rawH, baseW, baseD, isBoldTiles);
    } else if (mode === 'multiplier') {
      const rawH = Math.min(220, multBaseH * Math.pow(multiplierFactor, rankFromBottom));
      baseDim = applyWidenRule(rawH, baseW, baseD, isBoldTiles);
    } else {
      // manual (%)
      const pct = clamp(
        typeof items[i].manualHeightPct === 'number' && !Number.isNaN(items[i].manualHeightPct)
          ? items[i].manualHeightPct!
          : computeDefaultManualPct(val, minVal, maxVal),
        1,
        100
      );
      const maxManualWorld = isBoldTiles ? 20.0 : 26.0;
      const rawH = Math.max(0.25, (pct / 100) * maxManualWorld);
      baseDim = applyWidenRule(rawH, baseW, baseD, isBoldTiles);
    }

    const uncappedH = baseDim.height;
    uncappedHeights.push(uncappedH);
    const capped = maxHeightCapEnabled && uncappedH > maxHeightCap + 0.01;
    isCapped.push(capped);
    dims.push(
      capped
        ? {
            ...baseDim,
            height: maxHeightCap,
          }
        : baseDim
    );

    const prevVal = i > 0 ? values[i - 1] : null;
    ratioLabels.push(
      showRatioLabels ? computeRatioLabelForItem(val, prevVal, maxVal, rank) : ''
    );
  }

  const finalHeights = dims.map((d) => d.height);
  const tallestHeight = Math.max(...finalHeights, 0.01);
  const smallestHeight = Math.min(...finalHeights, tallestHeight);
  const heightRatio = tallestHeight / Math.max(0.01, smallestHeight);

  const positiveVals = values.filter((v) => v > 0);
  const minPos = positiveVals.length > 0 ? Math.min(...positiveVals) : 0;
  const valueRatio = maxVal > 0 && minPos > 0 ? maxVal / minPos : 1;
  const smallestPctOfTallest =
    maxVal > 0 ? clamp((Math.max(0, minVal) / maxVal) * 100, 0, 100) : 100;

  const isTrueLinear = mode === 'linear' || mode === 'realRatio';
  const tinySmallestLinearWarning = isTrueLinear && maxVal > 0 && smallestPctOfTallest < 3.0;
  const anyCapped = isCapped.some(Boolean);
  const isNotToScale = !isTrueLinear || anyCapped;

  return {
    mode,
    powerExponent,
    fixedStepUnits,
    multiplierFactor,
    showRatioLabels,
    maxHeightCapEnabled,
    maxHeightCap,
    brokenPillarCap,
    showNotToScaleTag,
    dims,
    uncappedHeights,
    isCapped,
    ratioLabels,
    tallestHeight,
    smallestHeight,
    heightRatio,
    valueRatio,
    smallestPctOfTallest,
    tinySmallestLinearWarning,
    isNotToScale,
  };
}

function applyWidenRule(
  rawH: number,
  baseW: number,
  baseD: number,
  isBoldTiles: boolean
): PillarDimensions {
  if (isBoldTiles || rawH <= H_WIDEN_THRESHOLD) {
    return {
      width: baseW,
      depth: baseD,
      height: rawH,
      widthScale: 1,
      depthScale: 1,
    };
  }
  const excess = rawH / H_WIDEN_THRESHOLD;
  const widthScale = Math.min(3.4, Math.pow(excess, 0.36));
  const depthScale = Math.min(2.2, Math.pow(excess, 0.14));
  return {
    width: baseW * widthScale,
    depth: baseD * depthScale,
    height: rawH / (widthScale * depthScale),
    widthScale,
    depthScale,
  };
}
