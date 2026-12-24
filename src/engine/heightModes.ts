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
 * The 8 Height Modes shown in the dropdown, with Real Comparison (volume) as default.
 */
export const HEIGHT_MODES: readonly HeightModeDef[] = [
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
export const DEFAULT_MAX_HEIGHT = 40.0;
export const DEFAULT_POWER_EXPONENT = 0.42;
export const DEFAULT_FIXED_STEP_UNITS = 1.0;
export const DEFAULT_MULTIPLIER_FACTOR = 1.25;
export const DEFAULT_MAX_HEIGHT_CAP = 26;
export const DEFAULT_HEIGHT_EXAGGERATION = 1.0;
export const DEFAULT_FOOTPRINT_SCALE = 1.0;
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
  heightExaggeration: number;
  footprintScale: number;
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
  heightRatio: number; // tallestHeight / smallestHeight
  valueRatio: number; // maxVal / minPositiveVal
  smallestPctOfTallest: number; // 0..100 for linear check
  tinySmallestLinearWarning: boolean;
  isNotToScale: boolean;
}

export function normalizeScaleCurve(curve?: ScaleCurve): ScaleCurve {
  if (!curve || curve === 'realRatio') return 'realComparison';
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
  manualA: number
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

  let chosenA = clamp(manualA, 0, MAX_WIDTH_GROWTH_EXPONENT);

  if (widthGrowthAuto) {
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
  const minHeight = mode === 'realComparison' || mode === 'blend'
    ? Math.max(rawMinH, unitCubeSide * 3.0)
    : rawMinH;
  const isBoldTilesEarly = config.theme === 'boldTiles';
  const defaultMaxHForMode =
    mode === 'realComparison' || mode === 'blend'
      ? DEFAULT_MAX_HEIGHT
      : isBoldTilesEarly && mode === 'power'
        ? 14.5
        : 28.0;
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
      heightExaggeration,
      footprintScale,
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

  // Pre-solve Real Comparison parameters (used by 'realComparison' and 'blend')
  const realSolver = solveRealComparisonParams(
    rMin,
    rMax,
    unitCubeSide,
    minHeight,
    maxHeight,
    widthGrowthAuto,
    manualWidthGrowth
  );

  // Pre-compute raw dimensions before common exaggeration / footprint scaling / max height cap
  const rawDims: PillarDimensions[] = [];
  const multStepsCount = Math.max(0, count - 1);
  const multBaseH = clamp(
    (maxHeight * 0.85) / Math.pow(multiplierFactor, multStepsCount),
    0.18,
    4.8
  );

  for (let i = 0; i < count; i++) {
    const val = values[i];
    const r = ratiosR[i];
    const rank = ranks[i] ?? count - i;
    const rankFromBottom = Math.max(0, count - rank);
    const norm = clamp((val - minVal) / span, 0, 1);

    let w = baseW;
    let d = baseD;
    let h = minHeight;

    if (mode === 'realComparison') {
      w = realSolver.wForRatio(r);
      d = w; // square footprint: width = depth
      h = realSolver.hForRatio(r);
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
      height: Math.max(0.25, h),
      widthScale: w / baseW,
      depthScale: d / baseD,
    });
  }

  // Apply common Height Exaggeration (scales height differences around mean height)
  const meanH = rawDims.reduce((acc, dm) => acc + dm.height, 0) / Math.max(1, count);

  const dims: PillarDimensions[] = [];
  const uncappedHeights: number[] = [];
  const isCapped: boolean[] = [];
  const ratioLabels: string[] = [];
  const cubeCountLabels: string[] = [];
  const stepDeltaLabels: string[] = [];
  const debugRows: DebugRow[] = [];

  for (let i = 0; i < count; i++) {
    const raw = rawDims[i];
    const exagH = Math.max(0.25, meanH + (raw.height - meanH) * heightExaggeration);
    const finalW = raw.width * footprintScale;
    const finalD = raw.depth * footprintScale;
    uncappedHeights.push(exagH);

    const capped = maxHeightCapEnabled && exagH > maxHeightCap + 0.01;
    isCapped.push(capped);
    const finalH = capped ? maxHeightCap : exagH;

    const finalDim: PillarDimensions = {
      width: finalW,
      depth: finalD,
      height: finalH,
      widthScale: finalW / baseW,
      depthScale: finalD / baseD,
    };
    dims.push(finalDim);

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

  const finalHeights = dims.map((d) => d.height);
  const tallestHeight = Math.max(...finalHeights, 0.01);
  const smallestHeight = Math.min(...finalHeights, tallestHeight);
  const heightRatio = tallestHeight / Math.max(0.01, smallestHeight);

  const positiveVals = values.filter((v) => v > 0);
  const minPos = positiveVals.length > 0 ? Math.min(...positiveVals) : 0;
  const valueRatio = maxVal > 0 && minPos > 0 ? maxVal / minPos : 1;
  const smallestPctOfTallest =
    maxVal > 0 ? clamp((Math.max(0, minVal) / maxVal) * 100, 0, 100) : 100;

  const isTrueLinear = mode === 'linear';
  const isTrueVolume =
    mode === 'realComparison' &&
    !realSolver.isCompressed &&
    Math.abs(heightExaggeration - 1) < 0.01 &&
    Math.abs(footprintScale - 1) < 0.01;
  const tinySmallestLinearWarning =
    isTrueLinear && maxVal > 0 && smallestPctOfTallest < 3.0;
  const anyCapped = isCapped.some(Boolean);
  const isNotToScale = (!isTrueLinear && !isTrueVolume) || anyCapped;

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
    heightExaggeration,
    footprintScale,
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
    heightRatio,
    valueRatio,
    smallestPctOfTallest,
    tinySmallestLinearWarning,
    isNotToScale,
  };
}
