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
 * Height Modes shown in the dropdown, with Real Data Look as default.
 */
export const HEIGHT_MODES: readonly HeightModeDef[] = [
  {
    id: 'realDataLook',
    label: 'REAL DATA LOOK',
    shortLabel: 'Real Data Look',
    description: 'Global baseline sizing with bold finale boost and guaranteed visible steps.',
    isTrueScale: false,
  },
  {
    id: 'realDataStyle',
    label: 'REAL DATA STYLE',
    shortLabel: 'Real Data Style',
    description: 'Progressive width contrast & slenderness (H/W) from #N up to #1.',
    isTrueScale: false,
  },
  {
    id: 'realComparison',
    label: 'Real Comparison (volume)',
    shortLabel: 'Real Comparison',
    description: 'Exact 3D volume: h × w² = r × s₀³ anchored to the Unit Cube.',
    isTrueScale: true,
  },
  {
    id: 'linear',
    label: 'Linear',
    shortLabel: 'Linear',
    description: 'Same footprint for all pillars; height proportional to value.',
    isTrueScale: true,
  },
  {
    id: 'rangeStretch',
    label: 'Range Stretch',
    shortLabel: 'Range Stretch',
    description: 'Smallest gets Min Height, largest gets Max Height; linear in between.',
    isTrueScale: false,
  },
  {
    id: 'fixedStep',
    label: 'Fixed Step',
    shortLabel: 'Fixed Step',
    description: 'Each rank adds the same fixed height step regardless of values.',
    isTrueScale: false,
  },
  {
    id: 'blend',
    label: 'Blend (Step ↔ Real)',
    shortLabel: 'Blend',
    description: 'Mixes Fixed Step and Real Comparison (volume) from 0% to 100%.',
    isTrueScale: false,
  },
  {
    id: 'sqrt',
    label: 'Square Root',
    shortLabel: 'Square Root',
    description: 'Square-root compression keeps wide datasets balanced and readable.',
    isTrueScale: false,
  },
  {
    id: 'log',
    label: 'Log',
    shortLabel: 'Log',
    description: 'Base-10 log scale for multi-order magnitude datasets.',
    isTrueScale: false,
  },
  {
    id: 'power',
    label: 'Power Curve',
    shortLabel: 'Power Curve',
    description: 'Smooth exponent curve keeps smaller pillars visible.',
    isTrueScale: false,
  },
];

export const DEFAULT_HEIGHT_MODE: ScaleCurve = 'realComparison';
export const DEFAULT_UNIT_CUBE_SIDE = 2.0;
export const DEFAULT_MIN_HEIGHT = 6.0;
export const DEFAULT_MAX_HEIGHT = 28.0;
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
export const DEFAULT_REAL_COMPARISON_SLENDERNESS_TARGET = 3.0;
export const REAL_COMPARISON_AUTO_A_MIN = 0.12;
export const REAL_COMPARISON_AUTO_A_MAX = 0.30;
export const DEFAULT_POWER_EXPONENT = 0.42;
export const DEFAULT_FIXED_STEP_UNITS = 1.0;
export const DEFAULT_MULTIPLIER_FACTOR = 1.25;
export const DEFAULT_MAX_HEIGHT_CAP = 26;
export const DEFAULT_HEIGHT_EXAGGERATION = 1.0;
export const DEFAULT_FOOTPRINT_SCALE = 1.0;
export const DEFAULT_HEIGHT_MULTIPLIER = 1.0;
export const DEFAULT_WIDTH_MULTIPLIER = 1.0;
export const TALLEST_SLENDERNESS_WARNING_THRESHOLD = 12;
export const DEFAULT_BLEND_PERCENT = 50;
export const MAX_WIDTH_GROWTH_EXPONENT = 1 / 3; // 0.3333... (true scaled cube)

export const UNIT_PRESET_VALUES: Record<Exclude<UnitPresetId, 'custom'>, { value: number; label: string }> = {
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

export function normalizeScaleCurve(curve?: ScaleCurve): ScaleCurve {
  if (!curve) return 'realComparison';
  if (curve === 'realRatio') return 'realComparison';
  return curve;
}

export function inferDatasetMagnitude(unitSuffix?: string): number {
  const s = (unitSuffix ?? '').toUpperCase();
  if (/\bTRILLIONS?\b|\bT\b/.test(s)) return 1e12;
  if (/\bBILLIONS?\b|\bBN\b|\bB\b/.test(s)) return 1e9;
  if (/\bMILLIONS?\b|\bMN\b|\bM\b/.test(s)) return 1e6;
  if (/\bTHOUSANDS?\b|\bK\b/.test(s)) return 1e3;
  return 1;
}

function labelForPowerOf1000(val: number, fallbackSuffix?: string): string {
  if (val >= 1e12) return '1 TRILLION';
  if (val >= 1e9) return '1 BILLION';
  if (val >= 1e6) return '1 MILLION';
  if (val >= 1e3) return '1 THOUSAND';
  const cleanSuffix = (fallbackSuffix ?? '').trim().toUpperCase();
  return cleanSuffix ? `1 ${cleanSuffix}` : '1 UNIT';
}

export function resolveUnitSetting(config: VideoTemplateConfig): ResolvedUnitSetting {
  const mode: UnitMode = config.unitMode === 'manual' ? 'manual' : 'auto';
  const datasetMagnitude = inferDatasetMagnitude(config.unitSuffix);
  const preset: UnitPresetId = config.unitPreset ?? 'million';

  if (mode === 'manual') {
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

  // AUTO: largest power of 1,000 <= smallest positive absolute value
  const posAbs = config.items
    .map((it) => (Number.isFinite(it.value) && it.value > 0 ? it.value * datasetMagnitude : 0))
    .filter((v) => v > 0);
  const minPosAbs = posAbs.length > 0 ? Math.min(...posAbs) : datasetMagnitude;

  let pow = 1;
  while (pow * 1000 <= minPosAbs * 1.0000001 && pow < 1e15) {
    pow *= 1000;
  }

  return {
    mode: 'auto',
    preset,
    datasetMagnitude,
    unitAbsValue: pow,
    unitLabel: labelForPowerOf1000(pow, config.unitSuffix),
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
  const unitCubeSide = clamp(
    typeof config.unitCubeSide === 'number' && !Number.isNaN(config.unitCubeSide)
      ? config.unitCubeSide
      : DEFAULT_UNIT_CUBE_SIDE,
    1.0,
    4.0
  );
  const unitCubeIntroEnabled =
    typeof config.unitCubeIntroEnabled === 'boolean'
      ? config.unitCubeIntroEnabled
      : mode === 'realComparison';
  const keepReferenceCube =
    typeof config.keepReferenceCube === 'boolean' ? config.keepReferenceCube : true;
  const showCubeCountBadge = Boolean(config.showCubeCountBadge);
  const showStepLine = Boolean(config.showStepLine);
  const widthGrowthAuto = config.widthGrowthAuto !== false;
  const manualWidthGrowth = clamp(
    typeof config.widthGrowthExponent === 'number' && !Number.isNaN(config.widthGrowthExponent)
      ? config.widthGrowthExponent
      : 0.22,
    0,
    MAX_WIDTH_GROWTH_EXPONENT
  );
  const rawMinH = clamp(
    typeof config.minPillarHeight === 'number' && !Number.isNaN(config.minPillarHeight)
      ? config.minPillarHeight
      : DEFAULT_MIN_HEIGHT,
    1.0,
    30.0
  );
  const realComparisonFitToRange = Boolean(config.realComparisonFitToRange);
  const minHeight =
    (mode === 'realComparison' && realComparisonFitToRange) || mode === 'blend'
      ? Math.max(rawMinH, unitCubeSide * 3.0)
      : rawMinH;
  const isBoldTilesEarly = config.theme === 'boldTiles';
  const defaultMaxHForMode =
    isBoldTilesEarly && mode === 'power'
      ? 14.5
      : DEFAULT_MAX_HEIGHT;
  const maxHeight = Math.max(
    minHeight + 1.0,
    clamp(
      typeof config.maxPillarHeight === 'number' && !Number.isNaN(config.maxPillarHeight)
        ? config.maxPillarHeight
        : defaultMaxHForMode,
      8.0,
      100.0
    )
  );
  const realDataLookBeta = clamp(
    typeof config.realDataLookBeta === 'number' && Number.isFinite(config.realDataLookBeta)
      ? config.realDataLookBeta
      : DEFAULT_REAL_DATA_LOOK_BETA,
    0,
    0.95
  );
  const realDataLookWidthRange = clamp(
    typeof config.realDataLookWidthRange === 'number' && Number.isFinite(config.realDataLookWidthRange)
      ? config.realDataLookWidthRange
      : DEFAULT_REAL_DATA_LOOK_WIDTH_RANGE,
    1.0,
    4.0
  );
  const rawLookSMin = clamp(
    typeof config.realDataLookSlendernessMin === 'number' &&
      Number.isFinite(config.realDataLookSlendernessMin)
      ? config.realDataLookSlendernessMin
      : DEFAULT_REAL_DATA_LOOK_SLENDERNESS_MIN,
    1.5,
    8.0
  );
  const rawLookSMax = clamp(
    typeof config.realDataLookSlendernessMax === 'number' &&
      Number.isFinite(config.realDataLookSlendernessMax)
      ? config.realDataLookSlendernessMax
      : DEFAULT_REAL_DATA_LOOK_SLENDERNESS_MAX,
    1.5,
    8.0
  );
  const realDataLookSlendernessMin = Math.min(rawLookSMin, rawLookSMax);
  const realDataLookSlendernessMax = Math.max(rawLookSMin, rawLookSMax);
  const realDataLookFinaleBoostPct = clamp(
    typeof config.realDataLookFinaleBoostPct === 'number' &&
      Number.isFinite(config.realDataLookFinaleBoostPct)
      ? config.realDataLookFinaleBoostPct
      : DEFAULT_REAL_DATA_LOOK_FINALE_BOOST_PCT,
    0,
    60
  );
  const realDataLookVisibleStepFactor = clamp(
    typeof config.realDataLookVisibleStepFactor === 'number' &&
      Number.isFinite(config.realDataLookVisibleStepFactor)
      ? config.realDataLookVisibleStepFactor
      : DEFAULT_REAL_DATA_LOOK_VISIBLE_STEP_FACTOR,
    0,
    0.5
  );
  const realDataCurveExponent = clamp(
    typeof config.realDataCurveExponent === 'number' && !Number.isNaN(config.realDataCurveExponent)
      ? config.realDataCurveExponent
      : DEFAULT_REAL_DATA_CURVE_EXPONENT,
    0.2,
    3.0
  );
  const realDataWidthContrast = clamp(
    typeof config.realDataWidthContrast === 'number' && !Number.isNaN(config.realDataWidthContrast)
      ? config.realDataWidthContrast
      : DEFAULT_REAL_DATA_WIDTH_CONTRAST,
    1.0,
    2.5
  );
  const rawSMin = clamp(
    typeof config.realDataSlendernessMin === 'number' && !Number.isNaN(config.realDataSlendernessMin)
      ? config.realDataSlendernessMin
      : DEFAULT_REAL_DATA_SLENDERNESS_MIN,
    1.5,
    8.0
  );
  const rawSMax = clamp(
    typeof config.realDataSlendernessMax === 'number' && !Number.isNaN(config.realDataSlendernessMax)
      ? config.realDataSlendernessMax
      : DEFAULT_REAL_DATA_SLENDERNESS_MAX,
    1.5,
    8.0
  );
  const realDataSlendernessMin = Math.min(rawSMin, rawSMax);
  const realDataSlendernessMax = Math.max(rawSMin, rawSMax);
  const realComparisonSlendernessTarget = clamp(
    typeof config.realComparisonSlendernessTarget === 'number' &&
      !Number.isNaN(config.realComparisonSlendernessTarget)
      ? config.realComparisonSlendernessTarget
      : DEFAULT_REAL_COMPARISON_SLENDERNESS_TARGET,
    1.5,
    6.0
  );
  const heightExaggeration = clamp(
    typeof config.heightExaggeration === 'number' && !Number.isNaN(config.heightExaggeration)
      ? config.heightExaggeration
      : DEFAULT_HEIGHT_EXAGGERATION,
    0.5,
    2.0
  );
  const footprintScale = clamp(
    typeof config.footprintScale === 'number' && !Number.isNaN(config.footprintScale)
      ? config.footprintScale
      : DEFAULT_FOOTPRINT_SCALE,
    0.6,
    1.6
  );
  const heightMultiplier = clamp(
    typeof config.heightMultiplier === 'number' && Number.isFinite(config.heightMultiplier)
      ? config.heightMultiplier
      : DEFAULT_HEIGHT_MULTIPLIER,
    1.0,
    10.0
  );
  const widthMultiplier = clamp(
    typeof config.widthMultiplier === 'number' && Number.isFinite(config.widthMultiplier)
      ? config.widthMultiplier
      : DEFAULT_WIDTH_MULTIPLIER,
    1.0,
    5.0
  );
  const blendPercent = clamp(
    typeof config.blendPercent === 'number' && !Number.isNaN(config.blendPercent)
      ? config.blendPercent
      : DEFAULT_BLEND_PERCENT,
    0,
    100
  );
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
    0.5,
    6.0
  );
  const multiplierFactor = clamp(
    typeof config.multiplierFactor === 'number' && !Number.isNaN(config.multiplierFactor)
      ? config.multiplierFactor
      : DEFAULT_MULTIPLIER_FACTOR,
    1.1,
    3.0
  );
  const showRatioLabels = Boolean(config.showRealRatioLabels ?? config.scaleCurve === 'realRatio');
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
  const showTrueScaleTag = config.showTrueScaleTag ?? false;

  if (count === 0) {
    return {
      mode,
      unit,
      unitCubeSide,
      unitCubeIntroEnabled,
      keepReferenceCube,
      showCubeCountBadge,
      showStepLine,
      widthGrowthAuto,
      widthGrowthExponent: manualWidthGrowth,
      minHeight,
      maxHeight,
      realDataLookBeta,
      realDataLookWidthRange,
      realDataLookSlendernessMin,
      realDataLookSlendernessMax,
      realDataLookFinaleBoostPct,
      realDataLookVisibleStepFactor,
      realDataCurveExponent,
      realDataWidthContrast,
      realDataSlendernessMin,
      realDataSlendernessMax,
      realComparisonSlendernessTarget,
      realComparisonFitToRange,
      heightExaggeration,
      footprintScale,
      heightMultiplier,
      widthMultiplier,
      blendPercent,
      isCompressed: false,
      compressionExponent: 1.0,
      powerExponent,
      fixedStepUnits,
      multiplierFactor,
      showRatioLabels,
      maxHeightCapEnabled,
      maxHeightCap,
      brokenPillarCap,
      showNotToScaleTag,
      showTrueScaleTag,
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
      isTrueScale: mode === 'realComparison' && !realComparisonFitToRange,
    };
  }

  const isCash = config.theme === 'cash';
  const isBoldTiles = config.theme === 'boldTiles';
  const baseW = isCash ? CASH_COL_WIDTH_WORLD : 4.8;
  const baseD = isCash ? CASH_COL_DEPTH_WORLD : isBoldTiles ? baseW * 0.7 : 4.6;
  const values = items.map((d) => (Number.isFinite(d.value) ? Math.max(0, d.value) : 0));
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(0.0001, maxVal - minVal);
  const ranks = computeValueRanks(items);

  // Unit cube ratios r_i = (value_i * datasetMagnitude) / unitAbsValue
  const ratiosR = values.map((v) =>
    Math.max(0.0001, (v * unit.datasetMagnitude) / Math.max(1e-9, unit.unitAbsValue))
  );
  const rMin = Math.min(...ratiosR);
  const rMax = Math.max(...ratiosR);

  const sortedRatios = [...ratiosR].sort((a, b) => a - b);
  const midIdx = Math.floor(sortedRatios.length / 2);
  const rMedian =
    sortedRatios.length % 2 === 1
      ? sortedRatios[midIdx]
      : Math.sqrt(sortedRatios[Math.max(0, midIdx - 1)] * sortedRatios[midIdx]);

  // Pre-solve Real Comparison parameters (used by 'realComparison' and 'blend')
  const useRangeFitForReal = mode === 'blend' || realComparisonFitToRange;
  const realSolver = solveRealComparisonParams(
    rMin,
    rMax,
    unitCubeSide,
    minHeight,
    maxHeight,
    widthGrowthAuto,
    manualWidthGrowth,
    mode === 'realComparison' ? rMedian : undefined,
    mode === 'realComparison' ? realComparisonSlendernessTarget : undefined,
    useRangeFitForReal
  );

  // Pre-compute raw dimensions before common exaggeration / footprint scaling / max height cap
  const rawDims: PillarDimensions[] = [];
  const multStepsCount = Math.max(0, count - 1);
  const multBaseH = clamp(
    (maxHeight * 0.85) / Math.pow(multiplierFactor, multStepsCount),
    0.18,
    4.8
  );

  // Real Data Style base width puts #1 right at maxHeight
  const realDataWBase =
    maxHeight / Math.max(0.1, realDataWidthContrast * realDataSlendernessMax);

  // Pre-compute global Real Data Look dimensions over ALL pillars (no per-row normalization, no min/max clamps)
  const lookBaselineC = realDataLookBeta * minVal;
  const lookDenom = Math.max(1e-9, maxVal - lookBaselineC);
  const lookBoostFrac = realDataLookFinaleBoostPct / 100;

  for (let i = 0; i < count; i++) {
    const val = values[i];
    const r = ratiosR[i];
    const rank = ranks[i] ?? count - i;
    const rankFromBottom = Math.max(0, count - rank);
    const norm = clamp((val - minVal) / span, 0, 1);

    let w = baseW;
    let d = baseD;
    let h = minHeight;

    if (mode === 'realDataLook') {
      const sRaw = (val - lookBaselineC) / lookDenom;
      const s = maxVal > lookBaselineC ? clamp(sRaw, 1e-4, 1) : 1;
      w = REAL_DATA_LOOK_WBASE * (1 + (realDataLookWidthRange - 1) * Math.pow(s, 0.7));
      const slenderness =
        realDataLookSlendernessMin +
        (realDataLookSlendernessMax - realDataLookSlendernessMin) * s;
      h = w * slenderness;
      // Finale boost on #3, #2, #1: 1 + boost/3, 1 + 2*boost/3, 1 + boost
      const finaleMult =
        rank === 1
          ? 1 + lookBoostFrac
          : rank === 2
            ? 1 + (2 * lookBoostFrac) / 3
            : rank === 3
              ? 1 + lookBoostFrac / 3
              : 1;
      if (finaleMult !== 1) {
        w *= finaleMult;
        h *= finaleMult;
      }
      d = w; // square footprint
    } else if (mode === 'realDataStyle') {
      const t = Math.pow(norm, realDataCurveExponent);
      w = realDataWBase * (1 + (realDataWidthContrast - 1) * t);
      const slenderness =
        realDataSlendernessMin + (realDataSlendernessMax - realDataSlendernessMin) * t;
      h = w * slenderness;
      d = w; // square footprint
    } else if (mode === 'realComparison') {
      w = realSolver.wForRatio(r);
      h = realSolver.hForRatio(r);
      if (realComparisonFitToRange && widthGrowthAuto) {
        if (realSolver.isCompressed) {
          // Keep h within [minH, maxH] and clamp footprint so H/W stays inside [2.2, 4.5]
          h = clamp(h, minHeight, maxHeight);
          w = clamp(w, h / 4.5, h / 2.2);
        } else {
          // Exact volume fit: solve balanced w/h keeping h*w^2 constant if H/W is outside [2.2, 4.5]
          const hw = h / Math.max(0.01, w);
          if (hw < 2.2 || hw > 4.5) {
            const targetHW = clamp(hw, 2.2, 4.5);
            const vol = h * w * w;
            const nextW = Math.cbrt(vol / targetHW);
            const nextH = nextW * targetHW;
            if (nextH <= maxHeight + 1e-3 && nextH >= minHeight - 1e-3) {
              w = nextW;
              h = nextH;
            }
          }
        }
      }
      d = w; // square footprint: width = depth
    } else if (mode === 'linear') {
      // Strictly proportional height with same footprint, clamped to [minHeight, maxHeight]
      const propH = maxVal > 0 ? (val / maxVal) * maxHeight : minHeight;
      h = clamp(propH, minHeight, maxHeight);
    } else if (mode === 'rangeStretch') {
      h = minHeight + norm * (maxHeight - minHeight);
    } else if (mode === 'fixedStep') {
      h = minHeight + rankFromBottom * fixedStepUnits;
    } else if (mode === 'blend') {
      const t = blendPercent / 100; // 0 = Fixed Step, 1 = Real Comparison
      const stepH = minHeight + rankFromBottom * fixedStepUnits;
      const realH = realSolver.hForRatio(r);
      const realW = realSolver.wForRatio(r);
      h = stepH + (realH - stepH) * t;
      w = baseW + (realW - baseW) * t;
      d = baseD + (realW - baseD) * t;
    } else if (mode === 'sqrt') {
      h = minHeight + Math.sqrt(norm) * (maxHeight - minHeight);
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
      h = minHeight + clamp(log10Norm, 0, 1) * (maxHeight - minHeight);
    } else if (mode === 'power') {
      h = minHeight + Math.pow(norm, powerExponent) * (maxHeight - minHeight);
    } else if (mode === 'multiplier') {
      h = Math.min(220, multBaseH * Math.pow(multiplierFactor, rankFromBottom));
    } else {
      // legacy 'manual'
      const pct = clamp(
        typeof items[i].manualHeightPct === 'number' && !Number.isNaN(items[i].manualHeightPct)
          ? items[i].manualHeightPct!
          : computeDefaultManualPct(val, minVal, maxVal),
        1,
        100
      );
      h = Math.max(0.25, (pct / 100) * maxHeight);
    }

    rawDims.push({
      width: w,
      depth: d,
      height:
        mode === 'realComparison' && !realComparisonFitToRange
          ? Math.max(0.01, h)
          : Math.max(0.25, h),
      widthScale: w / baseW,
      depthScale: d / baseD,
    });
  }

  // Order of calculation:
  // 1. Height mode (+ existing exaggeration/footprint/cap for non-realDataLook / non-unclamped-realComparison modes)
  // 2. Height & width multipliers anchored to the smallest-value pillar (no Min/Max clamp)
  // 3. "Visible step" rule (if on in Real Data Look)
  const isUnclampedRealComparison = mode === 'realComparison' && !realComparisonFitToRange;
  const skipCommonHeightControls = mode === 'realDataLook' || isUnclampedRealComparison;
  const hasHeightMult = Math.abs(heightMultiplier - 1) > 1e-4;
  const hasWidthMult = Math.abs(widthMultiplier - 1) > 1e-4;
  const meanH = rawDims.reduce((acc, dm) => acc + dm.height, 0) / Math.max(1, count);

  const dims: PillarDimensions[] = [];
  const uncappedHeights: number[] = [];
  const isCapped: boolean[] = [];

  for (let i = 0; i < count; i++) {
    const raw = rawDims[i];
    const exagH = skipCommonHeightControls
      ? raw.height
      : Math.max(0.25, meanH + (raw.height - meanH) * heightExaggeration);
    const baseModeW = skipCommonHeightControls ? raw.width : raw.width * footprintScale;
    const baseModeD = skipCommonHeightControls ? raw.depth : raw.depth * footprintScale;
    uncappedHeights.push(exagH);

    const capped =
      !skipCommonHeightControls &&
      !hasHeightMult &&
      maxHeightCapEnabled &&
      exagH > maxHeightCap + 0.01;
    isCapped.push(capped);
    const baseModeH = capped ? maxHeightCap : exagH;

    dims.push({
      width: baseModeW,
      depth: baseModeD,
      height: baseModeH,
      widthScale: baseModeW / baseW,
      depthScale: baseModeD / baseD,
    });
  }

  // Anchor multipliers to the smallest-value pillar (break ties by smallest height)
  let smallestValIdx = 0;
  for (let i = 1; i < count; i++) {
    if (
      values[i] < values[smallestValIdx] - 1e-9 ||
      (Math.abs(values[i] - values[smallestValIdx]) <= 1e-9 &&
        dims[i].height < dims[smallestValIdx].height)
    ) {
      smallestValIdx = i;
    }
  }
  const anchorH = dims[smallestValIdx].height;
  const anchorW = dims[smallestValIdx].width;

  if (mode === 'realDataLook') {
    // 1. Heights first: mode -> Height multiplier -> Visible step (using initial value-based widths; NO recompute afterwards)
    if (hasHeightMult) {
      for (let i = 0; i < count; i++) {
        const nextH = Math.max(0.25, anchorH + heightMultiplier * (dims[i].height - anchorH));
        dims[i].height = nextH;
        uncappedHeights[i] = Math.max(
          0.25,
          anchorH + heightMultiplier * (uncappedHeights[i] - anchorH)
        );
      }
    }

    if (count > 1 && realDataLookVisibleStepFactor > 0) {
      const avgW = dims.reduce((acc, dm) => acc + dm.width, 0) / count;
      const visibleStep = realDataLookVisibleStepFactor * avgW;
      const sortedByVal = Array.from({ length: count }, (_, idx) => idx).sort((a, b) => {
        if (values[a] !== values[b]) return values[a] - values[b];
        return a - b;
      });
      for (let k = 1; k < sortedByVal.length; k++) {
        const prevIdx = sortedByVal[k - 1];
        const curIdx = sortedByVal[k];
        if (values[curIdx] > values[prevIdx] + 1e-9) {
          if (dims[curIdx].height < dims[prevIdx].height + visibleStep) {
            dims[curIdx].height = dims[prevIdx].height + visibleStep;
            uncappedHeights[curIdx] = Math.max(uncappedHeights[curIdx], dims[curIdx].height);
          }
        } else if (dims[curIdx].height < dims[prevIdx].height) {
          dims[curIdx].height = dims[prevIdx].height;
          uncappedHeights[curIdx] = Math.max(uncappedHeights[curIdx], dims[curIdx].height);
        }
      }
    }

    // 2. Derive square width from FINAL height: t = (H - H_smallest)/(H_largest - H_smallest), S = Smin + (Smax - Smin)*t, W = H / S
    let hMin = dims[0].height;
    let hMax = dims[0].height;
    for (let i = 1; i < count; i++) {
      if (dims[i].height < hMin) hMin = dims[i].height;
      if (dims[i].height > hMax) hMax = dims[i].height;
    }
    const hSpan = hMax - hMin;
    for (let i = 0; i < count; i++) {
      const t = hSpan > 1e-9 ? clamp((dims[i].height - hMin) / hSpan, 0, 1) : 0;
      const slenderness =
        realDataLookSlendernessMin +
        (realDataLookSlendernessMax - realDataLookSlendernessMin) * t;
      const derivedW = Math.max(0.25, dims[i].height / Math.max(0.1, slenderness));
      dims[i].width = derivedW;
      dims[i].depth = derivedW; // Square footprint
    }

    // 3. Enforce non-decreasing widths as height increases: W(i) >= W(i-1)
    const sortedByHeight = Array.from({ length: count }, (_, idx) => idx).sort((a, b) => {
      if (Math.abs(dims[a].height - dims[b].height) > 1e-9) return dims[a].height - dims[b].height;
      if (values[a] !== values[b]) return values[a] - values[b];
      return a - b;
    });
    for (let k = 1; k < sortedByHeight.length; k++) {
      const prevIdx = sortedByHeight[k - 1];
      const curIdx = sortedByHeight[k];
      if (dims[curIdx].width < dims[prevIdx].width) {
        dims[curIdx].width = dims[prevIdx].width;
        dims[curIdx].depth = dims[prevIdx].width;
      }
    }

    // 4. Apply Width multiplier (anchored to smallest-value pillar) and Finale boost to the width of #3, #2 and #1
    const derivedAnchorW = dims[smallestValIdx].width;
    for (let i = 0; i < count; i++) {
      let nextW = dims[i].width;
      if (hasWidthMult) {
        nextW = Math.max(0.25, derivedAnchorW + widthMultiplier * (nextW - derivedAnchorW));
      }
      const rank = ranks[i] ?? count - i;
      const finaleMult =
        rank === 1
          ? 1 + lookBoostFrac
          : rank === 2
            ? 1 + (2 * lookBoostFrac) / 3
            : rank === 3
              ? 1 + lookBoostFrac / 3
              : 1;
      if (finaleMult !== 1) {
        nextW *= finaleMult;
      }
      dims[i].width = nextW;
      dims[i].depth = nextW; // Square footprint
      dims[i].widthScale = nextW / baseW;
      dims[i].depthScale = nextW / baseD;
    }
  } else if (hasHeightMult || hasWidthMult) {
    for (let i = 0; i < count; i++) {
      if (hasHeightMult) {
        const nextH = Math.max(0.25, anchorH + heightMultiplier * (dims[i].height - anchorH));
        dims[i].height = nextH;
        uncappedHeights[i] = Math.max(
          0.25,
          anchorH + heightMultiplier * (uncappedHeights[i] - anchorH)
        );
      }
      if (hasWidthMult) {
        const nextW = Math.max(0.25, anchorW + widthMultiplier * (dims[i].width - anchorW));
        dims[i].width = nextW;
        dims[i].depth = nextW; // Square footprint
        dims[i].widthScale = nextW / baseW;
        dims[i].depthScale = nextW / baseD;
      }
    }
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

    const volume = finalH * finalW * finalW;
    const expectedVolume = Math.pow(unitCubeSide, 3) * ratiosR[i];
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
  const maxAllowedSlenderness =
    mode === 'realDataLook' ? realDataLookSlendernessMax : TALLEST_SLENDERNESS_WARNING_THRESHOLD;
  const slenderTallestWarning = tallestSlenderness > maxAllowedSlenderness + 1e-4;
  const heightRatio = tallestHeight / Math.max(0.01, smallestHeight);

  const positiveVals = values.filter((v) => v > 0);
  const minPos = positiveVals.length > 0 ? Math.min(...positiveVals) : 0;
  const valueRatio = maxVal > 0 && minPos > 0 ? maxVal / minPos : 1;
  const smallestPctOfTallest =
    maxVal > 0 ? clamp((Math.max(0, minVal) / maxVal) * 100, 0, 100) : 100;

  const isTrueLinear = mode === 'linear' && !hasHeightMult && !hasWidthMult;
  const isTrueVolume =
    mode === 'realComparison' &&
    !realComparisonFitToRange &&
    !realSolver.isCompressed &&
    !hasHeightMult &&
    !hasWidthMult;
  const isTrueScale = isTrueLinear || isTrueVolume;
  const tinySmallestLinearWarning =
    isTrueLinear && maxVal > 0 && smallestPctOfTallest < 3.0;
  const anyCapped = isCapped.some(Boolean);
  const isNotToScale =
    !isTrueScale || anyCapped || hasHeightMult || hasWidthMult;

  const validationWarnings = computeHeightValidationWarnings(items, dims);

  return {
    mode,
    unit,
    unitCubeSide,
    unitCubeIntroEnabled,
    keepReferenceCube,
    showCubeCountBadge,
    showStepLine,
    widthGrowthAuto,
    widthGrowthExponent: realSolver.a,
    minHeight,
    maxHeight,
    realDataLookBeta,
    realDataLookWidthRange,
    realDataLookSlendernessMin,
    realDataLookSlendernessMax,
    realDataLookFinaleBoostPct,
    realDataLookVisibleStepFactor,
    realDataCurveExponent,
    realDataWidthContrast,
    realDataSlendernessMin,
    realDataSlendernessMax,
    realComparisonSlendernessTarget,
    realComparisonFitToRange,
    heightExaggeration,
    footprintScale,
    heightMultiplier,
    widthMultiplier,
    blendPercent,
    isCompressed: realSolver.isCompressed,
    compressionExponent: realSolver.compressionExponent,
    powerExponent,
    fixedStepUnits,
    multiplierFactor,
    showRatioLabels,
    maxHeightCapEnabled,
    maxHeightCap,
    brokenPillarCap,
    showNotToScaleTag,
    showTrueScaleTag,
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
    tinySmallestLinearWarning,
    isNotToScale,
    isTrueScale,
  };
}
