import type { ScaleCurve, UnitMode, UnitPresetId, VideoTemplateConfig } from '../types/template';
import {
  CASH_COL_DEPTH_WORLD,
  CASH_COL_WIDTH_WORLD,
  clamp,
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

/**
 * Height Modes shown in the dropdown, with Real Comparison as default.
 */
export const HEIGHT_MODES: readonly HeightModeDef[] = [
  {
    id: 'realComparison',
    label: 'Real Comparison',
    shortLabel: 'Real Comparison',
    description: 'True 3D volume proportions from the unit cube with target tallest height.',
    isTrueScale: true,
  },
  {
    id: 'fixedStep',
    label: 'Fixed Step',
    shortLabel: 'Fixed Step',
    description: 'Equal height steps from start % to tallest; widths preserve exact volume.',
    isTrueScale: false,
  },
  {
    id: 'growingStep',
    label: 'Growing Step',
    shortLabel: 'Growing Step',
    description: 'Each rank step grows by a fixed % to tallest; widths preserve exact volume.',
    isTrueScale: false,
  },
  {
    id: 'doublingRows',
    label: 'Doubling Rows',
    shortLabel: 'Doubling Rows',
    description: 'Rows share one width and grow by a fixed factor; heights preserve exact volume.',
    isTrueScale: true,
  },
  {
    id: 'proportionalGrowth',
    label: 'Proportional Growth',
    shortLabel: 'Proportional',
    description: 'Width scales with height raised to a power; Shape sets tallest H/W.',
    isTrueScale: true,
  },
  {
    id: 'equalHeightSlabs',
    label: 'Equal Height Slabs',
    shortLabel: 'Equal Slabs',
    description: 'Uniform slab height; footprint area carries the full value.',
    isTrueScale: true,
  },
  {
    id: 'wallMode',
    label: 'Wall Mode',
    shortLabel: 'Wall Mode',
    description: 'Fixed front width; depth extends away from camera to carry volume.',
    isTrueScale: true,
  },
  {
    id: 'magnitudeTiers',
    label: 'Magnitude Tiers',
    shortLabel: 'Mag Tiers',
    description: 'Groups values by powers of 10 with 1.6x wider steps per tier.',
    isTrueScale: true,
  },
];

export const DEFAULT_HEIGHT_MODE: ScaleCurve = 'realComparison';
export const DEFAULT_UNIT_CUBE_SIDE = 2.2;
export const DEFAULT_MIN_HEIGHT = 6.6;
export const DEFAULT_MAX_HEIGHT = 44.0;
export const DEFAULT_STEP_START_PCT = 20;
export const DEFAULT_STEP_GROWTH_PCT = 10;
export const DEFAULT_MIN_NEIGHBOUR_GAP_PCT = 3;
export const REAL_DATA_LOOK_WBASE = 4.0;
export const DEFAULT_REAL_DATA_LOOK_BETA = 0.7;
export const DEFAULT_REAL_DATA_LOOK_WIDTH_RANGE = 2.6;
export const DEFAULT_REAL_DATA_LOOK_SLENDERNESS_MIN = 2.4;
export const DEFAULT_REAL_DATA_LOOK_SLENDERNESS_MAX = 4.5;
export const DEFAULT_REAL_DATA_LOOK_FINALE_BOOST_PCT = 25;
export const DEFAULT_REAL_DATA_LOOK_VISIBLE_STEP_FACTOR = 0.12;
export const DEFAULT_REAL_DATA_CURVE_EXPONENT = 0.9;
export const DEFAULT_REAL_DATA_WIDTH_CONTRAST = 1.5;
export const DEFAULT_REAL_DATA_SLENDERNESS_MIN = 2.4;
export const DEFAULT_REAL_DATA_SLENDERNESS_MAX = 4.2;
export const DEFAULT_REAL_COMPARISON_SLENDERNESS_TARGET = 1.5;
export const REAL_COMPARISON_AUTO_A_MIN = 0.12;
export const REAL_COMPARISON_AUTO_A_MAX = 0.30;
export const DEFAULT_POWER_EXPONENT = 0.42;
export const DEFAULT_FIXED_STEP_UNITS = 1.1;
export const DEFAULT_MULTIPLIER_FACTOR = 1.25;
export const DEFAULT_MAX_HEIGHT_CAP = 44;
export const DEFAULT_HEIGHT_EXAGGERATION = 1.0;
export const DEFAULT_FOOTPRINT_SCALE = 1.0;
export const DEFAULT_HEIGHT_MULTIPLIER = 3.30;
export const DEFAULT_WIDTH_MULTIPLIER = 1.0;
export const DEFAULT_DOUBLING_ROW_SIZE = 5;
export const DEFAULT_DOUBLING_ROW_WIDTH_FACTOR = 2.0;
export const DEFAULT_PROPORTIONAL_GROWTH_EXP = 0.6;
export const DEFAULT_EQUAL_SLAB_HEIGHT_RATIO = 0.15;
export const DEFAULT_WALL_MAX_DEPTH = 36;
export const DEFAULT_MAGNITUDE_TIER_WIDTH_FACTOR = 1.6;
export const TALLEST_SLENDERNESS_WARNING_THRESHOLD = 12;
export const DEFAULT_BLEND_PERCENT = 50;
export const MAX_WIDTH_GROWTH_EXPONENT = 1 / 3; // 0.3333... (true scaled cube)

export const UNIT_PRESET_VALUES: Record<
  Exclude<UnitPresetId, 'custom' | 'auto'>,
  { value: number; label: string }
> = {
  thousand: { value: 1_000, label: '1 THOUSAND' },
  million: { value: 1_000_000, label: '1 MILLION' },
  billion: { value: 1_000_000_000, label: '1 BILLION' },
  trillion: { value: 1_000_000_000_000, label: '1 TRILLION' },
};

export interface ResolvedUnitSetting {
  mode: UnitMode;
  preset: UnitPresetId;
  datasetMagnitude: number; // multiplier inferred from config.unitSuffix (e.g. 1e6 for 'MILLION')
  unitAbsValue: number; // absolute numeric value of 1 cube (e.g. 1_000_000)
  unitLabel: string; // displayed on cube front face (e.g. '1 MILLION')
}

export interface HeightValidationWarning {
  index: number; // index of the upper pillar in the adjacent pair (i >= 1)
  prevIndex: number;
  prevName: string;
  name: string;
  prevValue: number;
  value: number;
  prevHeight: number;
  height: number;
  valueDiffPct: number;
  heightDiffPct: number;
}

export interface DebugRow {
  index: number;
  rank: number;
  name: string;
  value: number;
  ratioR: number;
  width: number;
  depth: number;
  height: number;
  volume: number;
  expectedVolume: number;
  volumeCheck: number; // h * w^2 / (s0^3 * r)
  cubeCountLabel: string;
}

export interface ResolvedHeightPlan {
  mode: ScaleCurve;
  unit: ResolvedUnitSetting;
  unitCubeSide: number; // s0
  unitCubeIntroEnabled: boolean;
  keepReferenceCube: boolean;
  showCubeCountBadge: boolean;
  showStepLine: boolean;
  widthGrowthAuto: boolean;
  widthGrowthExponent: number; // solved/chosen a in [0, 0.3333]
  minHeight: number;
  maxHeight: number;
  realDataLookBeta: number;
  realDataLookWidthRange: number;
  realDataLookSlendernessMin: number;
  realDataLookSlendernessMax: number;
  realDataLookFinaleBoostPct: number;
  realDataLookVisibleStepFactor: number;
  realDataCurveExponent: number;
  realDataWidthContrast: number;
  realDataSlendernessMin: number;
  realDataSlendernessMax: number;
  realComparisonSlendernessTarget: number;
  realComparisonFitToRange: boolean;
  heightExaggeration: number;
  footprintScale: number;
  heightMultiplier: number;
  widthMultiplier: number;
  blendPercent: number;
  isCompressed: boolean;
  compressionExponent: number; // p in (0, 1]; 1 = uncompressed
  powerExponent: number;
  fixedStepUnits: number;
  multiplierFactor: number;
  doublingRowSize: number;
  doublingRowWidthFactor: number;
  doublingRowsGuardTriggered: boolean;
  doublingRowsGuardNote: string | null;
  proportionalGrowthExp: number;
  equalSlabHeightRatio: number;
  wallMaxDepth: number;
  showMagnitudeTierLines: boolean;
  magnitudeTiers: number[];
  tierBoundaryIndices: number[];
  showRatioLabels: boolean;
  maxHeightCapEnabled: boolean;
  maxHeightCap: number;
  brokenPillarCap: boolean;
  showNotToScaleTag: boolean;
  showTrueScaleTag: boolean;
  dims: PillarDimensions[];
  uncappedHeights: number[];
  isCapped: boolean[];
  ratioLabels: string[];
  cubeCountLabels: string[];
  stepDeltaLabels: string[]; // e.g. '+5.3M' for pillars taller than previous
  ratiosR: number[];
  debugRows: DebugRow[];
  validationWarnings: HeightValidationWarning[];
  tallestHeight: number;
  smallestHeight: number;
  tallestWidth: number;
  tallestSlenderness: number; // H / W of tallest pillar
  slenderTallestWarning: boolean; // true if tallestSlenderness > 12 (or > max H/W in realDataLook)
  heightRatio: number; // tallestHeight / smallestHeight
  valueRatio: number; // maxVal / minPositiveVal
  smallestPctOfTallest: number; // 0..100 for linear check
  tinySmallestLinearWarning: boolean;
  isNotToScale: boolean;
  isTrueScale: boolean;
}

export function normalizeScaleCurve(curve?: ScaleCurve | string): ScaleCurve {
  if (curve === 'fixedStep') return 'fixedStep';
  if (curve === 'growingStep') return 'growingStep';
  if (curve === 'doublingRows') return 'doublingRows';
  if (curve === 'proportionalGrowth') return 'proportionalGrowth';
  if (curve === 'equalHeightSlabs') return 'equalHeightSlabs';
  if (curve === 'wallMode') return 'wallMode';
  if (curve === 'magnitudeTiers') return 'magnitudeTiers';
  return 'realComparison';
}

export function inferDatasetMagnitude(unitSuffix?: string): number {
  const s = (unitSuffix ?? '').toUpperCase();
  if (/\bTRILLIONS?\b|\bT\b/.test(s)) return 1e12;
  if (/\bBILLIONS?\b|\bBN\b|\bB\b/.test(s)) return 1e9;
  if (/\bMILLIONS?\b|\bMN\b|\bM\b/.test(s)) return 1e6;
  if (/\bTHOUSANDS?\b|\bK\b/.test(s)) return 1e3;
  return 1;
}

function pickAutoNiceUnitValue(maxAllowed: number): number {
  if (!Number.isFinite(maxAllowed) || maxAllowed <= 0) return 1;
  const baseExp = Math.floor(Math.log10(maxAllowed));
  let best = Math.pow(10, baseExp - 1);
  for (let exp = baseExp - 1; exp <= baseExp + 1; exp++) {
    const pow10 = Math.pow(10, exp);
    for (const mult of [1, 2, 5]) {
      const candidate = mult * pow10;
      if (candidate <= maxAllowed * (1 + 1e-9) && candidate > best) {
        best = candidate;
      }
    }
  }
  return Number(best.toPrecision(12));
}

function formatAutoUnitLabel(
  unitAbsValue: number,
  unitSuffix?: string,
  datasetMagnitude = 1
): string {
  const formattedNum = unitAbsValue.toLocaleString('en-US', {
    maximumFractionDigits: 6,
  });
  let suffix = (unitSuffix ?? '').trim().toUpperCase();
  if (datasetMagnitude > 1 && suffix) {
    suffix = suffix
      .replace(/\b(TRILLIONS?|BILLIONS?|MILLIONS?|THOUSANDS?|BN|MN|[KMBT])\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return suffix ? `1 CUBE = ${formattedNum} ${suffix}` : `1 CUBE = ${formattedNum}`;
}

export function resolveUnitSetting(config: VideoTemplateConfig): ResolvedUnitSetting {
  const mode: UnitMode = config.unitMode === 'manual' ? 'manual' : 'auto';
  const datasetMagnitude = inferDatasetMagnitude(config.unitSuffix);
  const preset: UnitPresetId =
    config.unitPreset ?? (mode === 'manual' ? 'million' : 'auto');

  if (mode === 'manual' && preset !== 'auto') {
    if (preset === 'custom') {
      const customVal =
        typeof config.unitValue === 'number' && Number.isFinite(config.unitValue) && config.unitValue > 0
          ? config.unitValue
          : datasetMagnitude;
      const customLabel =
        config.unitLabel && config.unitLabel.trim().length > 0
          ? config.unitLabel.trim().toUpperCase()
          : `${formatCompactNumber(customVal)} ${config.unitSuffix ? config.unitSuffix.trim().toUpperCase() : ''}`.trim();
      return {
        mode,
        preset,
        datasetMagnitude,
        unitAbsValue: customVal,
        unitLabel: customLabel,
      };
    }
    const p = UNIT_PRESET_VALUES[preset] ?? UNIT_PRESET_VALUES.million;
    return {
      mode,
      preset,
      datasetMagnitude,
      unitAbsValue: p.value,
      unitLabel: p.label,
    };
  }

  // AUTO: largest nice number (1, 2 or 5 * 10^k) <= min(positive value) / 2
  const posAbs = config.items
    .map((it) => (Number.isFinite(it.value) && it.value > 0 ? it.value * datasetMagnitude : 0))
    .filter((v) => v > 0);
  const minPosAbs = posAbs.length > 0 ? Math.min(...posAbs) : datasetMagnitude;
  const unitAbsValue = pickAutoNiceUnitValue(minPosAbs / 2);

  return {
    mode: 'auto',
    preset: 'auto',
    datasetMagnitude,
    unitAbsValue,
    unitLabel: formatAutoUnitLabel(unitAbsValue, config.unitSuffix, datasetMagnitude),
  };
}

function formatCompactNumber(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1e12) return `${(n / 1e12).toFixed(2).replace(/\.?0+$/, '')}T`;
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2).replace(/\.?0+$/, '')}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
  if (abs >= 100) return `${Math.round(n)}`;
  if (abs >= 10) return `${Number(n.toFixed(1))}`;
  return `${Number(n.toFixed(2))}`;
}

export function formatCubeCountBadge(ratioR: number): string {
  if (!Number.isFinite(ratioR) || ratioR <= 0) return '= 0 cubes';
  const rounded =
    ratioR >= 100
      ? Math.round(ratioR)
      : ratioR >= 10
        ? Math.round(ratioR)
        : Number(ratioR.toFixed(1));
  return `= ${rounded.toLocaleString('en-US')} ${rounded === 1 ? 'cube' : 'cubes'}`;
}

export function formatStepDeltaTag(delta: number, prefix = '', suffix = ''): string {
  const safe = Math.abs(delta);
  const sUp = suffix.trim().toUpperCase();
  const magTag = sUp.includes('TRILLION')
    ? 'T'
    : sUp.includes('BILLION')
      ? 'B'
      : sUp.includes('MILLION')
        ? 'M'
        : sUp.includes('THOUSAND')
          ? 'K'
          : '';
  const numStr =
    safe >= 100
      ? Math.round(safe).toLocaleString('en-US')
      : safe >= 10
        ? safe.toFixed(1).replace(/\.0$/, '')
        : safe.toFixed(1).replace(/\.0$/, '');
  const sign = delta >= 0 ? '+' : '-';
  return `${sign}${prefix}${numStr}${magTag}`;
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

/**
 * Solve width-growth exponent a in [0, 1/3] via bisection so that in Real Comparison mode:
 *   w(r) = s0 * r^a
 *   h(r) = s0 * r^(1 - 2a)
 *   h(rMax) <= maxH  AND  h(rMin) >= minH
 * If both constraints cannot be satisfied simultaneously with exact volume, applies the
 * least amount of power compression exponent p in (0, 1] on the height ratio.
 */
export function solveRealComparisonParams(
  rMin: number,
  rMax: number,
  s0: number,
  minH: number,
  maxH: number,
  widthGrowthAuto: boolean,
  manualA: number,
  rMedian?: number,
  slendernessTarget?: number,
  fitToRange = false
): {
  a: number;
  isCompressed: boolean;
  compressionExponent: number;
  hForRatio: (r: number) => number;
  wForRatio: (r: number) => number;
} {
  const safeMinR = Math.max(0.0001, rMin);
  const safeMaxR = Math.max(safeMinR, rMax);

  const evalH = (r: number, a: number) => s0 * Math.pow(r, 1 - 2 * a);
  const evalW = (r: number, a: number) => s0 * Math.pow(r, a);

  // Exact unclamped true-scale mode (default in Real Comparison):
  // AUTO solves a via bisection so the median pillar's H/W matches slendernessTarget,
  // then clamps a to [0.12, 0.30]. Never lands on 0.333 and never compresses.
  if (!fitToRange) {
    let chosenA: number;
    if (widthGrowthAuto) {
      if (
        typeof rMedian === 'number' &&
        rMedian > 1.001 &&
        typeof slendernessTarget === 'number' &&
        Number.isFinite(slendernessTarget) &&
        slendernessTarget > 0.1
      ) {
        let lo = 0;
        let hi = MAX_WIDTH_GROWTH_EXPONENT;
        const hwAt = (a: number) => evalH(rMedian, a) / Math.max(1e-9, evalW(rMedian, a));
        if (hwAt(lo) <= slendernessTarget) {
          chosenA = lo;
        } else if (hwAt(hi) >= slendernessTarget) {
          chosenA = hi;
        } else {
          for (let iter = 0; iter < 64; iter++) {
            const mid = (lo + hi) * 0.5;
            if (hwAt(mid) > slendernessTarget) {
              lo = mid;
            } else {
              hi = mid;
            }
          }
          chosenA = (lo + hi) * 0.5;
        }
        chosenA = clamp(chosenA, REAL_COMPARISON_AUTO_A_MIN, REAL_COMPARISON_AUTO_A_MAX);
      } else {
        chosenA = clamp(manualA, REAL_COMPARISON_AUTO_A_MIN, REAL_COMPARISON_AUTO_A_MAX);
      }
    } else {
      chosenA = clamp(manualA, 0, MAX_WIDTH_GROWTH_EXPONENT);
    }

    return {
      a: chosenA,
      isCompressed: false,
      compressionExponent: 1.0,
      hForRatio: (r) => evalH(r, chosenA),
      wForRatio: (r) => evalW(r, chosenA),
    };
  }

  let chosenA = clamp(manualA, 0, MAX_WIDTH_GROWTH_EXPONENT);

  if (widthGrowthAuto) {
    let resolvedViaTarget = false;
    if (
      typeof rMedian === 'number' &&
      rMedian > 1.001 &&
      typeof slendernessTarget === 'number' &&
      Number.isFinite(slendernessTarget) &&
      slendernessTarget > 0.5
    ) {
      // Solve h(rMed) / w(rMed) = rMed^(1 - 3a) = slendernessTarget via bisection
      const targetA = clamp(
        (1 - Math.log(slendernessTarget) / Math.log(rMedian)) / 3,
        0,
        MAX_WIDTH_GROWTH_EXPONENT
      );
      if (evalH(safeMaxR, targetA) <= maxH + 1e-4 && evalH(safeMinR, targetA) >= minH - 1e-4) {
        chosenA = targetA;
        resolvedViaTarget = true;
      }
    }
    if (!resolvedViaTarget) {
      if (evalH(safeMaxR, 0) <= maxH && evalH(safeMinR, 0) >= minH) {
        chosenA = 0;
      } else if (safeMaxR <= 1) {
        chosenA = 0;
      } else {
        // Find smallest a in [0, 1/3] where h(rMax, a) <= maxH
        let lo = 0;
        let hi = MAX_WIDTH_GROWTH_EXPONENT;
        if (evalH(safeMaxR, hi) > maxH) {
          chosenA = hi;
        } else {
          for (let iter = 0; iter < 60; iter++) {
            const mid = (lo + hi) * 0.5;
            if (evalH(safeMaxR, mid) <= maxH) {
              hi = mid;
            } else {
              lo = mid;
            }
          }
          chosenA = hi;
        }
      }
    }
  }

  const rawHMin = evalH(safeMinR, chosenA);
  const rawHMax = evalH(safeMaxR, chosenA);

  // Exact uncompressed volume fit!
  if (!widthGrowthAuto || (rawHMax <= maxH + 1e-4 && rawHMin >= minH - 1e-4)) {
    return {
      a: chosenA,
      isCompressed: false,
      compressionExponent: 1.0,
      hForRatio: (r) => evalH(r, chosenA),
      wForRatio: (r) => evalW(r, chosenA),
    };
  }

  // Minimal power compression when range cannot fit [minH, maxH] with exact volume at a <= 1/3:
  // Map height using h = minH * (r / rMin)^p where p is the largest exponent keeping h(rMax) <= maxH.
  const spanRatio = Math.max(1.00001, safeMaxR / safeMinR);
  const targetHRatio = Math.max(1.0001, maxH / Math.max(0.01, minH));
  const rawP = Math.log(targetHRatio) / Math.log(spanRatio);
  const compressionExponent = clamp(rawP, 0.05, 1.0);

  if (compressionExponent >= 0.999) {
    // Still fits cleanly when shifted only slightly by ratio base
    return {
      a: chosenA,
      isCompressed: false,
      compressionExponent: 1.0,
      hForRatio: (r) => evalH(r, chosenA),
      wForRatio: (r) => evalW(r, chosenA),
    };
  }

  return {
    a: chosenA,
    isCompressed: true,
    compressionExponent,
    hForRatio: (r) => minH * Math.pow(Math.max(1, r / safeMinR), compressionExponent),
    wForRatio: (r) => evalW(r, chosenA),
  };
}

/**
 * Flags adjacent pillars whose values differ by >= 3% while their heights differ by < 6%.
 */
export function computeHeightValidationWarnings(
  items: VideoTemplateConfig['items'],
  dims: PillarDimensions[]
): HeightValidationWarning[] {
  const warnings: HeightValidationWarning[] = [];
  for (let i = 1; i < Math.min(items.length, dims.length); i++) {
    const prevVal = Number.isFinite(items[i - 1].value) ? items[i - 1].value : 0;
    const curVal = Number.isFinite(items[i].value) ? items[i].value : 0;
    const prevH = dims[i - 1].height;
    const curH = dims[i].height;
    const valDiffPct = (Math.abs(curVal - prevVal) / Math.max(Math.abs(prevVal), 1e-6)) * 100;
    const hDiffPct = (Math.abs(curH - prevH) / Math.max(Math.abs(prevH), 1e-6)) * 100;
    if (valDiffPct >= 3.0 && hDiffPct < 6.0) {
      warnings.push({
        index: i,
        prevIndex: i - 1,
        prevName: items[i - 1].name,
        name: items[i].name,
        prevValue: prevVal,
        value: curVal,
        prevHeight: prevH,
        height: curH,
        valueDiffPct: valDiffPct,
        heightDiffPct: hDiffPct,
      });
    }
  }
  return warnings;
}

export function computeAllPillarHeightPlan(config: VideoTemplateConfig): ResolvedHeightPlan {
  const items = config.items;
  const count = items.length;
  const mode = normalizeScaleCurve(config.scaleCurve);
  const unit = resolveUnitSetting(config);

  const targetTallest =
    typeof config.maxPillarHeight === 'number' &&
    Number.isFinite(config.maxPillarHeight) &&
    config.maxPillarHeight > 0
      ? clamp(config.maxPillarHeight, 1.0, 400.0)
      : DEFAULT_MAX_HEIGHT;

  const realComparisonSlendernessTarget = clamp(
    typeof config.realComparisonSlendernessTarget === 'number' &&
      Number.isFinite(config.realComparisonSlendernessTarget)
      ? config.realComparisonSlendernessTarget
      : DEFAULT_REAL_COMPARISON_SLENDERNESS_TARGET,
    1.5,
    8.0
  );
  const stepStartPct = clamp(
    typeof config.stepStartPct === 'number' && Number.isFinite(config.stepStartPct)
      ? config.stepStartPct
      : DEFAULT_STEP_START_PCT,
    5,
    60
  );
  const stepGrowthPct = clamp(
    typeof config.stepGrowthPct === 'number' && Number.isFinite(config.stepGrowthPct)
      ? config.stepGrowthPct
      : DEFAULT_STEP_GROWTH_PCT,
    0,
    40
  );
  const heightMultiplier = clamp(
    typeof config.heightMultiplier === 'number' && Number.isFinite(config.heightMultiplier)
      ? config.heightMultiplier
      : DEFAULT_HEIGHT_MULTIPLIER,
    0.1,
    20.0
  );
  const minNeighbourGapPct = clamp(
    typeof config.minNeighbourGapPct === 'number' && Number.isFinite(config.minNeighbourGapPct)
      ? config.minNeighbourGapPct
      : DEFAULT_MIN_NEIGHBOUR_GAP_PCT,
    0,
    25
  );

  const unitCubeIntroEnabled =
    typeof config.unitCubeIntroEnabled === 'boolean'
      ? config.unitCubeIntroEnabled
      : mode === 'realComparison';
  const keepReferenceCube =
    typeof config.keepReferenceCube === 'boolean' ? config.keepReferenceCube : true;
  const showCubeCountBadge = Boolean(config.showCubeCountBadge);
  const showStepLine = Boolean(config.showStepLine);
  const showRatioLabels = Boolean(config.showRealRatioLabels);

  const doublingRowSize = Math.round(
    clamp(
      typeof config.doublingRowSize === 'number' && Number.isFinite(config.doublingRowSize)
        ? config.doublingRowSize
        : DEFAULT_DOUBLING_ROW_SIZE,
      2,
      12
    )
  );
  const doublingRowWidthFactor = clamp(
    typeof config.doublingRowWidthFactor === 'number' &&
      Number.isFinite(config.doublingRowWidthFactor)
      ? config.doublingRowWidthFactor
      : DEFAULT_DOUBLING_ROW_WIDTH_FACTOR,
    1.2,
    3.0
  );
  const proportionalGrowthExp = clamp(
    typeof config.proportionalGrowthExp === 'number' &&
      Number.isFinite(config.proportionalGrowthExp)
      ? config.proportionalGrowthExp
      : DEFAULT_PROPORTIONAL_GROWTH_EXP,
    0,
    1
  );
  const equalSlabHeightRatio = clamp(
    typeof config.equalSlabHeightRatio === 'number' &&
      Number.isFinite(config.equalSlabHeightRatio)
      ? config.equalSlabHeightRatio
      : DEFAULT_EQUAL_SLAB_HEIGHT_RATIO,
    0.05,
    0.6
  );
  const wallMaxDepth = clamp(
    typeof config.wallMaxDepth === 'number' && Number.isFinite(config.wallMaxDepth)
      ? config.wallMaxDepth
      : DEFAULT_WALL_MAX_DEPTH,
    6,
    120
  );
  const showMagnitudeTierLines = Boolean(config.showMagnitudeTierLines);

  if (count === 0) {
    return {
      mode,
      unit,
      unitCubeSide: DEFAULT_UNIT_CUBE_SIDE,
      unitCubeIntroEnabled,
      keepReferenceCube,
      showCubeCountBadge,
      showStepLine,
      widthGrowthAuto: true,
      widthGrowthExponent: 0.22,
      minHeight: DEFAULT_MIN_HEIGHT,
      maxHeight: targetTallest,
      realDataLookBeta: DEFAULT_REAL_DATA_LOOK_BETA,
      realDataLookWidthRange: DEFAULT_REAL_DATA_LOOK_WIDTH_RANGE,
      realDataLookSlendernessMin: DEFAULT_REAL_DATA_LOOK_SLENDERNESS_MIN,
      realDataLookSlendernessMax: DEFAULT_REAL_DATA_LOOK_SLENDERNESS_MAX,
      realDataLookFinaleBoostPct: DEFAULT_REAL_DATA_LOOK_FINALE_BOOST_PCT,
      realDataLookVisibleStepFactor: DEFAULT_REAL_DATA_LOOK_VISIBLE_STEP_FACTOR,
      realDataCurveExponent: DEFAULT_REAL_DATA_CURVE_EXPONENT,
      realDataWidthContrast: DEFAULT_REAL_DATA_WIDTH_CONTRAST,
      realDataSlendernessMin: DEFAULT_REAL_DATA_SLENDERNESS_MIN,
      realDataSlendernessMax: DEFAULT_REAL_DATA_SLENDERNESS_MAX,
      realComparisonSlendernessTarget,
      realComparisonFitToRange: false,
      heightExaggeration: DEFAULT_HEIGHT_EXAGGERATION,
      footprintScale: DEFAULT_FOOTPRINT_SCALE,
      heightMultiplier,
      widthMultiplier: DEFAULT_WIDTH_MULTIPLIER,
      blendPercent: DEFAULT_BLEND_PERCENT,
      isCompressed: false,
      compressionExponent: 1.0,
      powerExponent: DEFAULT_POWER_EXPONENT,
      fixedStepUnits: DEFAULT_FIXED_STEP_UNITS,
      multiplierFactor: DEFAULT_MULTIPLIER_FACTOR,
      doublingRowSize,
      doublingRowWidthFactor,
      doublingRowsGuardTriggered: false,
      doublingRowsGuardNote: null,
      proportionalGrowthExp,
      equalSlabHeightRatio,
      wallMaxDepth,
      showMagnitudeTierLines,
      magnitudeTiers: [],
      tierBoundaryIndices: [],
      showRatioLabels,
      maxHeightCapEnabled: false,
      maxHeightCap: DEFAULT_MAX_HEIGHT_CAP,
      brokenPillarCap: false,
      showNotToScaleTag: false,
      showTrueScaleTag: false,
      dims: [],
      uncappedHeights: [],
      isCapped: [],
      ratioLabels: [],
      cubeCountLabels: [],
      stepDeltaLabels: [],
      ratiosR: [],
      debugRows: [],
      validationWarnings: [],
      tallestHeight: 0,
      smallestHeight: 0,
      tallestWidth: 0,
      tallestSlenderness: 0,
      slenderTallestWarning: false,
      heightRatio: 1,
      valueRatio: 1,
      smallestPctOfTallest: 100,
      tinySmallestLinearWarning: false,
      isNotToScale: false,
      isTrueScale: mode === 'realComparison',
    };
  }

  const isCash = config.theme === 'cash';
  const isBoldTiles = config.theme === 'boldTiles';
  const baseW = isCash ? CASH_COL_WIDTH_WORLD : 4.8;
  const baseD = isCash ? CASH_COL_DEPTH_WORLD : isBoldTiles ? baseW * 0.7 : 4.6;
  const values = items.map((d) => (Number.isFinite(d.value) ? Math.max(0, d.value) : 0));
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const ranks = computeValueRanks(items);

  // Unit cube ratios r_i = (value_i * datasetMagnitude) / unitAbsValue
  const ratiosR = values.map((v) =>
    Math.max(0.0001, (v * unit.datasetMagnitude) / Math.max(1e-9, unit.unitAbsValue))
  );
  const rMin = Math.min(...ratiosR);
  const rMax = Math.max(...ratiosR);

  // Sort pillars by value ascending (stable tie-break by original index)
  const sortedByVal = Array.from({ length: count }, (_, idx) => idx).sort((a, b) => {
    if (Math.abs(values[a] - values[b]) > 1e-9) return values[a] - values[b];
    return a - b;
  });

  const midIdx = Math.floor(count / 2);
  const rMedian =
    count % 2 === 1
      ? ratiosR[sortedByVal[midIdx]]
      : Math.sqrt(
          ratiosR[sortedByVal[Math.max(0, midIdx - 1)]] * ratiosR[sortedByVal[midIdx]]
        );

  // Solve width-growth exponent a from Shape target (median H/W = realComparisonSlendernessTarget)
  const realSolver = solveRealComparisonParams(
    rMin,
    rMax,
    1.0,
    0,
    targetTallest,
    true,
    0.22,
    rMedian,
    realComparisonSlendernessTarget,
    false
  );

  // Magnitude tier indices (orders of magnitude: 1-9, 10-99, 100-999, ...)
  const rawOrderExps = values.map((v) =>
    v > 0 ? Math.floor(Math.log10(v)) : -999
  );
  const minPosExp = rawOrderExps.filter((e) => e > -999);
  const baseOrderExp = minPosExp.length > 0 ? Math.min(...minPosExp) : 0;
  const magnitudeTiers = rawOrderExps.map((e) =>
    e <= -999 ? 0 : Math.max(0, e - baseOrderExp)
  );
  const tierBoundaryIndices: number[] = [];
  for (let i = 1; i < count; i++) {
    if (magnitudeTiers[i] !== magnitudeTiers[i - 1]) {
      tierBoundaryIndices.push(i);
    }
  }

  // Step 1: Decide mode heights, footprint ratios, and unit cube side s0
  const modeHeights = new Array<number>(count).fill(targetTallest);
  let s0 = DEFAULT_UNIT_CUBE_SIDE;
  let doublingRowsGuardTriggered = false;
  let doublingRowsGuardNote: string | null = null;
  let lockedGroupWidths: number[] | null = null;
  let wallFixedWidth: number | null = null;

  if (mode === 'realComparison') {
    const expH = 1 - 2 * realSolver.a;
    s0 = Math.max(0.05, targetTallest / Math.pow(Math.max(1e-6, rMax), expH));
    for (let i = 0; i < count; i++) {
      modeHeights[i] = Math.max(0.01, s0 * Math.pow(ratiosR[i], expH));
    }
  } else if (mode === 'proportionalGrowth') {
    // W_i = c * H_i^p and H_i * W_i^2 = r_i * s0^3 => H_i proportional to r_i^(1 / (1 + 2p))
    // Shape slider sets H/W of tallest pillar; scale set so tallest = targetTallest.
    const expH = 1 / (1 + 2 * proportionalGrowthExp);
    const wTallest = targetTallest / Math.max(0.5, realComparisonSlendernessTarget);
    s0 = Math.max(
      0.05,
      Math.cbrt((targetTallest * wTallest * wTallest) / Math.max(1e-6, rMax))
    );
    for (let i = 0; i < count; i++) {
      modeHeights[i] = Math.max(
        0.01,
        targetTallest * Math.pow(ratiosR[i] / Math.max(1e-6, rMax), expH)
      );
    }
  } else if (mode === 'equalHeightSlabs') {
    // Uniform height across all pillars; footprint area carries full volume.
    const multScale = 1 + (heightMultiplier - 1) * 0.25;
    const slabH = Math.max(0.4, targetTallest * equalSlabHeightRatio * multScale);
    for (let i = 0; i < count; i++) {
      modeHeights[i] = slabH;
    }
    const targetMedW = Math.max(2.4, slabH * 0.85);
    s0 = Math.max(
      0.05,
      Math.cbrt((targetMedW * targetMedW * slabH) / Math.max(1e-6, rMedian))
    );
  } else if (mode === 'doublingRows') {
    // Group pillars into rows of N in order; row widths multiply by factor per row,
    // softened by auto-guard so heights never drop below 0.4 * s0 or pancake when value growth is modest.
    const numRows = Math.ceil(count / doublingRowSize);
    const rowWidthRaw = new Array<number>(numRows).fill(1);
    const rowRMin = new Array<number>(numRows).fill(Infinity);
    const rowRSum = new Array<number>(numRows).fill(0);
    const rowCounts = new Array<number>(numRows).fill(0);
    for (let i = 0; i < count; i++) {
      const g = Math.floor(i / doublingRowSize);
      rowRMin[g] = Math.min(rowRMin[g], ratiosR[i]);
      rowRSum[g] += ratiosR[i];
      rowCounts[g] += 1;
    }
    const rowRAvg = new Array<number>(numRows);
    for (let g = 0; g < numRows; g++) {
      rowRAvg[g] = rowRSum[g] / Math.max(1, rowCounts[g]);
    }
    const hmEff = 1 + (heightMultiplier - 1) * 0.35;
    const w0Cap = Math.sqrt(Math.max(1e-6, rowRMin[0]) / 0.4);
    rowWidthRaw[0] = Math.min(
      w0Cap,
      Math.cbrt(rowRAvg[0] / Math.max(0.5, realComparisonSlendernessTarget * hmEff))
    );
    const softenedRows: number[] = [];
    for (let g = 1; g < numRows; g++) {
      const candW = rowWidthRaw[g - 1] * doublingRowWidthFactor;
      const hMinGuard = Math.sqrt(Math.max(1e-6, rowRMin[g]) / 0.4);
      const valRatio = Math.max(1, rowRAvg[g] / Math.max(1e-6, rowRAvg[g - 1]));
      // Keep footprint area growth <= valRatio^0.75 (width <= valRatio^0.375) so later rows keep rising instead of crashing wider/shorter
      const valSupportedW = rowWidthRaw[g - 1] * Math.pow(valRatio, 0.375);
      const guardW = Math.min(hMinGuard, valSupportedW);
      if (candW > guardW + 1e-6) {
        rowWidthRaw[g] = Math.max(rowWidthRaw[g - 1], Math.min(hMinGuard, guardW));
        softenedRows.push(g + 1);
      } else {
        rowWidthRaw[g] = candW;
      }
    }
    if (softenedRows.length > 0) {
      doublingRowsGuardTriggered = true;
      doublingRowsGuardNote = `Auto-guard softened width factor on row${softenedRows.length > 1 ? 's' : ''} ${softenedRows.join(', ')} to preserve slab proportions and towering heights.`;
    }
    const rawH = new Array<number>(count);
    let maxRawH = 0.01;
    for (let i = 0; i < count; i++) {
      const g = Math.floor(i / doublingRowSize);
      const h = Math.max(0.01, ratiosR[i] / Math.max(1e-6, rowWidthRaw[g] * rowWidthRaw[g]));
      rawH[i] = h;
      if (h > maxRawH) maxRawH = h;
    }
    // Scale the whole set uniformly so tallest equals targetTallest and volumeCheck stays 1.00
    const uniformScale = targetTallest / maxRawH;
    s0 = Math.max(0.05, uniformScale);
    lockedGroupWidths = new Array<number>(count);
    for (let i = 0; i < count; i++) {
      const g = Math.floor(i / doublingRowSize);
      modeHeights[i] = rawH[i] * uniformScale;
      lockedGroupWidths[i] = rowWidthRaw[g] * uniformScale;
    }
  } else if (mode === 'magnitudeTiers') {
    // Group by order of magnitude; constant width inside each tier, 1.6x wider per tier step.
    const tierRMin = new Map<number, number>();
    let tier0RSum = 0;
    let tier0Count = 0;
    for (let i = 0; i < count; i++) {
      const t = magnitudeTiers[i];
      tierRMin.set(t, Math.min(tierRMin.get(t) ?? Infinity, ratiosR[i]));
      if (t === 0) {
        tier0RSum += ratiosR[i];
        tier0Count += 1;
      }
    }
    const rTier0 = tier0Count > 0 ? tier0RSum / tier0Count : rMin;
    const hmEff = 1 + (heightMultiplier - 1) * 0.35;
    const w0Raw = Math.cbrt(
      rTier0 / Math.max(0.5, DEFAULT_REAL_COMPARISON_SLENDERNESS_TARGET * hmEff)
    );
    const tierWidthRaw = new Map<number, number>();
    const rawH = new Array<number>(count);
    let maxRawH = 0.01;
    for (let i = 0; i < count; i++) {
      const t = magnitudeTiers[i];
      if (!tierWidthRaw.has(t)) {
        const nomW = w0Raw * Math.pow(DEFAULT_MAGNITUDE_TIER_WIDTH_FACTOR, t);
        const minR = tierRMin.get(t) ?? ratiosR[i];
        // Prevent any tier pillar from collapsing below 0.35x unit cube
        const safeW = Math.min(nomW, Math.sqrt(Math.max(1e-6, minR) / 0.35));
        tierWidthRaw.set(t, Math.max(0.2, safeW));
      }
      const w = tierWidthRaw.get(t)!;
      const h = Math.max(0.01, ratiosR[i] / Math.max(1e-6, w * w));
      rawH[i] = h;
      if (h > maxRawH) maxRawH = h;
    }
    const uniformScale = targetTallest / maxRawH;
    s0 = Math.max(0.05, uniformScale);
    lockedGroupWidths = new Array<number>(count);
    for (let i = 0; i < count; i++) {
      const w = tierWidthRaw.get(magnitudeTiers[i])!;
      modeHeights[i] = rawH[i] * uniformScale;
      lockedGroupWidths[i] = w * uniformScale;
    }
  } else if (mode === 'wallMode') {
    // Fixed width (Shape sets base H/W at median), depth extends along Z to carry volume, capped by wallMaxDepth.
    const rawH = new Array<number>(count);
    for (let i = 0; i < count; i++) {
      rawH[i] =
        targetTallest * Math.pow(ratiosR[i] / Math.max(1e-6, rMax), 0.55);
    }
    const rawHMed =
      count % 2 === 1
        ? rawH[sortedByVal[midIdx]]
        : Math.sqrt(
            rawH[sortedByVal[Math.max(0, midIdx - 1)]] * rawH[sortedByVal[midIdx]]
          );
    const baseWFixed = Math.max(1.2, rawHMed / Math.max(0.5, realComparisonSlendernessTarget));
    const rawHMin = Math.min(...rawH);
    const rawS0 = Math.max(
      0.05,
      Math.cbrt((rawHMin * baseWFixed * baseWFixed) / Math.max(1e-6, rMin))
    );
    const rawS0Cubed = rawS0 * rawS0 * rawS0;

    // Enforce wallMaxDepth by transferring excess volume into height before scaling tallest to targetTallest
    const postCapH = new Array<number>(count);
    let maxPostCapH = 0.01;
    for (let i = 0; i < count; i++) {
      const vol = ratiosR[i] * rawS0Cubed;
      const rawD = vol / Math.max(1e-6, baseWFixed * rawH[i]);
      const cappedD = Math.min(wallMaxDepth, Math.max(0.2, rawD));
      const h = vol / Math.max(1e-6, baseWFixed * cappedD);
      postCapH[i] = h;
      if (h > maxPostCapH) maxPostCapH = h;
    }
    const uniformScale = targetTallest / maxPostCapH;
    s0 = Math.max(0.05, rawS0 * uniformScale);
    wallFixedWidth = Math.max(0.4, baseWFixed * uniformScale);
    for (let i = 0; i < count; i++) {
      modeHeights[i] = Math.max(0.01, postCapH[i] * uniformScale);
    }
  } else {
    // 'fixedStep' or 'growingStep': assign shared step indices 0..K in ascending value order
    const stepIndex = new Array<number>(count).fill(0);
    let totalSteps = 0;
    for (let k = 1; k < count; k++) {
      if (values[sortedByVal[k]] > values[sortedByVal[k - 1]] + 1e-9) {
        totalSteps += 1;
      }
      stepIndex[sortedByVal[k]] = totalSteps;
    }

    const hStart = targetTallest * (stepStartPct / 100);
    const totalRise = Math.max(0, targetTallest - hStart);

    if (totalSteps === 0) {
      for (let i = 0; i < count; i++) {
        modeHeights[i] = targetTallest;
      }
    } else if (mode === 'fixedStep' || stepGrowthPct <= 1e-6) {
      const stepSize = totalRise / totalSteps;
      for (let i = 0; i < count; i++) {
        modeHeights[i] = hStart + stepIndex[i] * stepSize;
      }
    } else {
      const g = stepGrowthPct / 100;
      const denom = Math.pow(1 + g, totalSteps) - 1;
      const step1 = (totalRise * g) / denom;
      for (let i = 0; i < count; i++) {
        const s = stepIndex[i];
        modeHeights[i] =
          s === 0 ? hStart : hStart + step1 * ((Math.pow(1 + g, s) - 1) / g);
      }
    }

    // Choose s0 so median pillar has H / W = realComparisonSlendernessTarget
    const hMedian =
      count % 2 === 1
        ? modeHeights[sortedByVal[midIdx]]
        : Math.sqrt(
            modeHeights[sortedByVal[Math.max(0, midIdx - 1)]] *
              modeHeights[sortedByVal[midIdx]]
          );
    s0 = Math.max(
      0.05,
      hMedian /
        (Math.pow(realComparisonSlendernessTarget, 2 / 3) *
          Math.pow(Math.max(1e-6, rMedian), 1 / 3))
    );
  }

  // Step 2: Apply height multiplier.
  // - Grouped-width modes (doublingRows, magnitudeTiers) already fold hmEff into base width before uniform normalization so tallest === targetTallest and volumeCheck === 1.00.
  // - Equal Height Slabs already applied heightMultiplier uniformly across all slabs.
  // - All other modes stretch height differences anchored at hSmallest.
  const hasHeightMult = Math.abs(heightMultiplier - 1) > 1e-4;
  const hSmallest = Math.min(...modeHeights);
  let heights: number[];
  if (
    mode === 'doublingRows' ||
    mode === 'magnitudeTiers' ||
    mode === 'equalHeightSlabs'
  ) {
    heights = modeHeights.slice();
  } else {
    heights = modeHeights.map((h) =>
      Math.max(0.01, hSmallest + (h - hSmallest) * heightMultiplier)
    );
  }

  // Step 3: Enforce minimum gap between neighbours in ascending value order (equal values stay equal)
  const gapFrac = minNeighbourGapPct / 100;
  let gapAdjusted = false;
  if (
    count > 1 &&
    mode !== 'equalHeightSlabs' &&
    mode !== 'doublingRows' &&
    mode !== 'magnitudeTiers'
  ) {
    for (let k = 1; k < sortedByVal.length; k++) {
      const prevIdx = sortedByVal[k - 1];
      const curIdx = sortedByVal[k];
      if (values[curIdx] > values[prevIdx] + 1e-9) {
        const minAllowedH = heights[prevIdx] * (1 + gapFrac);
        if (heights[curIdx] < minAllowedH - 1e-9) {
          heights[curIdx] = minAllowedH;
          gapAdjusted = true;
        }
      } else {
        heights[curIdx] = heights[prevIdx];
      }
    }
  }

  // Step 4: Solve dimensions from exact cube volume: height * width * depth = r * s0^3
  const unitCubeSide = s0;
  const s0Cubed = Math.pow(s0, 3);
  const dims: PillarDimensions[] = [];
  const uncappedHeights: number[] = [];
  const isCapped: boolean[] = [];

  for (let i = 0; i < count; i++) {
    const vol = ratiosR[i] * s0Cubed;
    let finalW: number;
    let finalD: number;
    let finalH: number;

    if (wallFixedWidth !== null) {
      finalW = wallFixedWidth;
      finalH = Math.max(0.01, heights[i]);
      const rawD = vol / Math.max(1e-6, finalW * finalH);
      if (rawD > wallMaxDepth) {
        finalD = wallMaxDepth;
        finalH = Math.max(0.01, vol / Math.max(1e-6, finalW * finalD));
      } else {
        finalD = Math.max(0.01, rawD);
      }
    } else if (lockedGroupWidths !== null) {
      finalW = lockedGroupWidths[i];
      finalD = finalW;
      finalH = Math.max(0.01, vol / Math.max(1e-6, finalW * finalD));
    } else {
      finalH = Math.max(0.01, heights[i]);
      finalW = Math.max(0.01, Math.sqrt(vol / finalH));
      finalD = finalW;
    }

    dims.push({
      width: finalW,
      depth: finalD,
      height: finalH,
      widthScale: finalW / baseW,
      depthScale: finalD / baseD,
    });
    uncappedHeights.push(finalH);
    isCapped.push(false);
  }

  const ratioLabels: string[] = [];
  const cubeCountLabels: string[] = [];
  const stepDeltaLabels: string[] = [];
  const debugRows: DebugRow[] = [];

  for (let i = 0; i < count; i++) {
    const finalDim = dims[i];
    const finalW = finalDim.width;
    const finalD = finalDim.depth;
    const finalH = finalDim.height;

    const prevVal = i > 0 ? values[i - 1] : null;
    const rank = ranks[i] ?? count - i;
    ratioLabels.push(
      showRatioLabels ? computeRatioLabelForItem(values[i], prevVal, maxVal, rank) : ''
    );
    const cLabel = formatCubeCountBadge(ratiosR[i]);
    cubeCountLabels.push(cLabel);
    stepDeltaLabels.push(
      i > 0 && values[i] > values[i - 1]
        ? formatStepDeltaTag(values[i] - values[i - 1], config.unitPrefix, config.unitSuffix)
        : ''
    );

    const volume = finalH * finalW * finalD;
    const expectedVolume = s0Cubed * ratiosR[i];
    debugRows.push({
      index: i,
      rank,
      name: items[i].name,
      value: values[i],
      ratioR: ratiosR[i],
      width: finalW,
      depth: finalD,
      height: finalH,
      volume,
      expectedVolume,
      volumeCheck: expectedVolume > 0 ? volume / expectedVolume : 1,
      cubeCountLabel: cLabel,
    });
  }

  let tallestIdx = 0;
  let smallestHeight = dims[0].height;
  for (let i = 1; i < count; i++) {
    if (
      dims[i].height > dims[tallestIdx].height + 1e-9 ||
      (Math.abs(dims[i].height - dims[tallestIdx].height) <= 1e-9 &&
        dims[i].width < dims[tallestIdx].width)
    ) {
      tallestIdx = i;
    }
    if (dims[i].height < smallestHeight) {
      smallestHeight = dims[i].height;
    }
  }
  const tallestHeight = Math.max(dims[tallestIdx].height, 0.01);
  const tallestWidth = Math.max(dims[tallestIdx].width, 0.01);
  const tallestSlenderness = tallestHeight / tallestWidth;
  const slenderTallestWarning =
    tallestSlenderness > TALLEST_SLENDERNESS_WARNING_THRESHOLD + 1e-4;
  const heightRatio = tallestHeight / Math.max(0.01, smallestHeight);

  const positiveVals = values.filter((v) => v > 0);
  const minPos = positiveVals.length > 0 ? Math.min(...positiveVals) : 0;
  const valueRatio = maxVal > 0 && minPos > 0 ? maxVal / minPos : 1;
  const smallestPctOfTallest =
    maxVal > 0 ? clamp((Math.max(0, minVal) / maxVal) * 100, 0, 100) : 100;

  const isTrueScale = mode === 'realComparison' && !hasHeightMult && !gapAdjusted;
  const isNotToScale = !isTrueScale;

  const validationWarnings = computeHeightValidationWarnings(items, dims);

  return {
    mode,
    unit,
    unitCubeSide,
    unitCubeIntroEnabled,
    keepReferenceCube,
    showCubeCountBadge,
    showStepLine,
    widthGrowthAuto: true,
    widthGrowthExponent: mode === 'realComparison' ? realSolver.a : 0.22,
    minHeight: DEFAULT_MIN_HEIGHT,
    maxHeight: targetTallest,
    realDataLookBeta: DEFAULT_REAL_DATA_LOOK_BETA,
    realDataLookWidthRange: DEFAULT_REAL_DATA_LOOK_WIDTH_RANGE,
    realDataLookSlendernessMin: DEFAULT_REAL_DATA_LOOK_SLENDERNESS_MIN,
    realDataLookSlendernessMax: DEFAULT_REAL_DATA_LOOK_SLENDERNESS_MAX,
    realDataLookFinaleBoostPct: DEFAULT_REAL_DATA_LOOK_FINALE_BOOST_PCT,
    realDataLookVisibleStepFactor: DEFAULT_REAL_DATA_LOOK_VISIBLE_STEP_FACTOR,
    realDataCurveExponent: DEFAULT_REAL_DATA_CURVE_EXPONENT,
    realDataWidthContrast: DEFAULT_REAL_DATA_WIDTH_CONTRAST,
    realDataSlendernessMin: DEFAULT_REAL_DATA_SLENDERNESS_MIN,
    realDataSlendernessMax: DEFAULT_REAL_DATA_SLENDERNESS_MAX,
    realComparisonSlendernessTarget,
    realComparisonFitToRange: false,
    heightExaggeration: DEFAULT_HEIGHT_EXAGGERATION,
    footprintScale: DEFAULT_FOOTPRINT_SCALE,
    heightMultiplier,
    widthMultiplier: DEFAULT_WIDTH_MULTIPLIER,
    blendPercent: DEFAULT_BLEND_PERCENT,
    isCompressed: false,
    compressionExponent: 1.0,
    powerExponent: DEFAULT_POWER_EXPONENT,
    fixedStepUnits: DEFAULT_FIXED_STEP_UNITS,
    multiplierFactor: DEFAULT_MULTIPLIER_FACTOR,
    doublingRowSize,
    doublingRowWidthFactor,
    doublingRowsGuardTriggered,
    doublingRowsGuardNote,
    proportionalGrowthExp,
    equalSlabHeightRatio,
    wallMaxDepth,
    showMagnitudeTierLines,
    magnitudeTiers,
    tierBoundaryIndices,
    showRatioLabels,
    maxHeightCapEnabled: false,
    maxHeightCap: DEFAULT_MAX_HEIGHT_CAP,
    brokenPillarCap: false,
    showNotToScaleTag: false,
    showTrueScaleTag: false,
    dims,
    uncappedHeights,
    isCapped,
    ratioLabels,
    cubeCountLabels,
    stepDeltaLabels,
    ratiosR,
    debugRows,
    validationWarnings,
    tallestHeight,
    smallestHeight,
    tallestWidth,
    tallestSlenderness,
    slenderTallestWarning,
    heightRatio,
    valueRatio,
    smallestPctOfTallest,
    tinySmallestLinearWarning: false,
    isNotToScale,
    isTrueScale,
  };
}
