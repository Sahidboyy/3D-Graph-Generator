import type {
  ActPhase,
  CameraControlSettings,
  CameraLayout,
  RankingItem,
  ScaleCurve,
  TimelineInfo,
  VideoTemplateConfig,
} from '../types/template';

export type { TimelineInfo };

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export const PILLARS_PER_ROW = 10;
export const PILLAR_COL_SPACING = 5.8;
export const PILLAR_ROW_DEPTH = 6.8;
export const PILLAR_ROW_DEPTH_BOLD_TILES = 48.0;
export const BOLD_TILES_FOV_DEG = 32;

// Real physical dimensions of a $10,000 US $100 banknote bundle (15.6 cm x 6.6 cm x 1.09 cm)
// mapped to world coordinates at 5.0 world units per real meter (1 cm = 0.05 units).
export const WORLD_UNITS_PER_METER = 5.0;
export const CASH_PACK_DOLLARS = 10_000;
export const CASH_PACK_LENGTH_M = 0.156;
export const CASH_PACK_WIDTH_M = 0.066;
export const CASH_PACK_HEIGHT_M = 0.0109;
export const CASH_COL_PACKS_X = 6; // 6 * 15.6 cm = 93.6 cm (4.68 world units)
export const CASH_COL_PACKS_Z = 14; // 14 * 6.6 cm = 92.4 cm (4.62 world units)
export const CASH_PACKS_PER_LAYER = CASH_COL_PACKS_X * CASH_COL_PACKS_Z; // 84 packs = $840,000/layer (cuts height < 0.48x)
export const CASH_DOLLARS_PER_LAYER = CASH_PACKS_PER_LAYER * CASH_PACK_DOLLARS;
export const CASH_COL_WIDTH_WORLD = CASH_COL_PACKS_X * CASH_PACK_LENGTH_M * WORLD_UNITS_PER_METER; // 4.68
export const CASH_COL_DEPTH_WORLD = CASH_COL_PACKS_Z * CASH_PACK_WIDTH_M * WORLD_UNITS_PER_METER; // 4.62
export const CASH_TILE_ROWS = 12; // 12 stacked packs vertically per cash texture tile
export const CASH_TILE_WORLD_HEIGHT = CASH_TILE_ROWS * CASH_PACK_HEIGHT_M * WORLD_UNITS_PER_METER; // 0.654

// Columns taller than H_WIDEN_THRESHOLD expand horizontally and in depth so towers stay compact
// while keeping exact real $10,000 bill volume ($350M distinctly larger than $260M)
export const H_WIDEN_THRESHOLD = 18.0;

export function parseUnitMultiplier(unitSuffix = ''): number {
  const s = unitSuffix.toUpperCase();
  if (s.includes('TRILLION') || /\bT\b/.test(s)) return 1_000_000_000_000;
  if (s.includes('BILLION') || /\bB\b/.test(s)) return 1_000_000_000;
  if (s.includes('MILLION') || /\bM\b/.test(s)) return 1_000_000;
  if (s.includes('THOUSAND') || /\bK\b/.test(s)) return 1_000;
  return 1;
}

export function computeCashPackStats(
  value: number,
  unitSuffix = 'MILLION'
): { totalTenKPacks: number; layers: number; metersHeight: number } {
  const dollars = Math.max(0, value) * parseUnitMultiplier(unitSuffix);
  const totalTenKPacks = dollars / CASH_PACK_DOLLARS;
  const layers = totalTenKPacks / CASH_PACKS_PER_LAYER;
  const metersHeight = layers * CASH_PACK_HEIGHT_M;
  return { totalTenKPacks, layers, metersHeight };
}

export function computeCashWorldScale(maxVal: number, unitSuffix = 'MILLION'): number {
  const maxMeters = computeCashPackStats(maxVal, unitSuffix).metersHeight;
  const maxRawWorldH = maxMeters * WORLD_UNITS_PER_METER;
  // Keep 1:1 physical volume up to ~$1.1B; multi-billion/trillion datasets scale down uniformly cleanly
  if (maxRawWorldH <= 72) return 1.0;
  return 72 / maxRawWorldH;
}

export function hasBoldTilesPopulationOpening(cfg: VideoTemplateConfig): boolean {
  return (
    cfg.theme === 'boldTiles' &&
    cfg.unitSuffix.toUpperCase().includes('MILLION') &&
    !cfg.unitPrefix.includes('$') &&
    cfg.items.length >= 2
  );
}

const COUNTRY_FLAG_CANDIDATES: Record<string, string[]> = {
  Tanzania: ['#16a34a', '#0284c7', '#eab308'],
  Germany: ['#eab308', '#dc2626', '#1e293b'],
  Turkey: ['#dc2626', '#e11d48'],
  Iran: ['#16a34a', '#dc2626'],
  Vietnam: ['#dc2626', '#eab308'],
  'DR Congo': ['#0284c7', '#eab308', '#dc2626'],
  Philippines: ['#2563eb', '#eab308', '#dc2626'],
  Egypt: ['#d97706', '#dc2626', '#1e293b'],
  Japan: ['#dc2626', '#e11d48'],
  Mexico: ['#16a34a', '#dc2626'],
  Ethiopia: ['#eab308', '#16a34a', '#dc2626'],
  Russia: ['#2563eb', '#dc2626'],
  Bangladesh: ['#16a34a', '#dc2626'],
  Brazil: ['#eab308', '#16a34a', '#2563eb'],
  Nigeria: ['#16a34a', '#0d9488'],
  Pakistan: ['#0d9488', '#166534'],
  Indonesia: ['#dc2626', '#ea580c'],
  USA: ['#2563eb', '#dc2626'],
  China: ['#dc2626', '#eab308'],
  India: ['#ea580c', '#16a34a', '#2563eb'],
  UK: ['#1d4ed8', '#dc2626'],
  Spain: ['#dc2626', '#eab308'],
  France: ['#2563eb', '#dc2626'],
  'Saudi Arabia': ['#16a34a', '#0d9488'],
  Italy: ['#16a34a', '#dc2626'],
  'South Korea': ['#2563eb', '#dc2626'],
  Thailand: ['#1d4ed8', '#dc2626'],
  Portugal: ['#16a34a', '#dc2626'],
};

const BOLD_TILE_FALLBACK_RING = [
  '#2563eb',
  '#dc2626',
  '#16a34a',
  '#eab308',
  '#0891b2',
  '#ea580c',
  '#7c3aed',
  '#db2777',
  '#0d9488',
  '#65a30d',
];

function parseHexColorRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [37, 99, 235];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHue(r: number, g: number, b: number): { h: number; s: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const s = max === 0 ? 0 : d / max;
  let h = 0;
  if (d > 1e-5) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
    else if (max === gn) h = ((bn - rn) / d + 2) / 6;
    else h = ((rn - gn) / d + 4) / 6;
  }
  return { h: h * 360, s };
}

export function areBoldTileColorsTooClose(hexA: string, hexB: string): boolean {
  const [r1, g1, b1] = parseHexColorRgb(hexA);
  const [r2, g2, b2] = parseHexColorRgb(hexB);
  const rgbDist = Math.hypot(r1 - r2, g1 - g2, b1 - b2);
  if (rgbDist < 95) return true;
  const hsl1 = rgbToHue(r1, g1, b1);
  const hsl2 = rgbToHue(r2, g2, b2);
  if (hsl1.s > 0.25 && hsl2.s > 0.25) {
    const rawDiff = Math.abs(hsl1.h - hsl2.h);
    const hueDiff = Math.min(rawDiff, 360 - rawDiff);
    if (hueDiff < 32) return true;
  }
  return false;
}

/**
 * Picks one rich solid flag- or item-derived color per pillar while guaranteeing
 * adjacent pillars never share the same hue or visually similar color.
 */
export function resolveBoldTileColors(items: RankingItem[]): string[] {
  const result: string[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const flagCands = COUNTRY_FLAG_CANDIDATES[item.country] ?? COUNTRY_FLAG_CANDIDATES[item.name] ?? [];
    const pool = [...new Set([...flagCands, item.accentColor, ...BOLD_TILE_FALLBACK_RING])];
    const prev = i > 0 ? result[i - 1] : null;
    const prevPrev = i > 1 ? result[i - 2] : null;

    let chosen = pool[0];
    for (const c of pool) {
      if (!prev || !areBoldTileColorsTooClose(c, prev)) {
        if (!prevPrev || !areBoldTileColorsTooClose(c, prevPrev)) {
          chosen = c;
          break;
        }
        if (chosen === pool[0]) chosen = c;
      }
    }
    if (prev && areBoldTileColorsTooClose(chosen, prev)) {
      const alt = BOLD_TILE_FALLBACK_RING.find((c) => !areBoldTileColorsTooClose(c, prev));
      if (alt) chosen = alt;
    }
    result.push(chosen);
  }
  return result;
}

/**
 * Computes 1-based ranks from item values (largest = 1, smallest = N),
 * updating automatically for any item order, values, or dataset count.
 */
export function computeValueRanks(items: RankingItem[]): number[] {
  const indexed = items.map((item, idx) => ({ idx, val: Number.isFinite(item.value) ? item.value : 0 }));
  indexed.sort((a, b) => (b.val !== a.val ? b.val - a.val : b.idx - a.idx));
  const ranks = new Array<number>(items.length);
  for (let r = 0; r < indexed.length; r++) {
    ranks[indexed[r].idx] = r + 1;
  }
  return ranks;
}

/**
 * Computes optional display rank badges where items marked `hideRank` receive null
 * and all remaining items are ranked 1..K from largest to smallest.
 */
export function computeDisplayRanks(items: RankingItem[]): Array<number | null> {
  const rankable = items
    .map((item, idx) => ({ idx, val: Number.isFinite(item.value) ? item.value : 0, hide: Boolean(item.hideRank) }))
    .filter((entry) => !entry.hide);
  rankable.sort((a, b) => (b.val !== a.val ? b.val - a.val : b.idx - a.idx));
  const out = new Array<number | null>(items.length).fill(null);
  for (let r = 0; r < rankable.length; r++) {
    out[rankable[r].idx] = r + 1;
  }
  return out;
}

export function computeTimeline(cfg: VideoTemplateConfig): TimelineInfo {
  const customIntroHook =
    typeof cfg.introHookDuration === 'number' &&
    Number.isFinite(cfg.introHookDuration) &&
    cfg.introHookDuration > 0
      ? cfg.introHookDuration
      : 0;
  const speedMul =
    typeof cfg.cameraMovementSpeed === 'number' && !Number.isNaN(cfg.cameraMovementSpeed)
      ? 1.0 / clamp(cfg.cameraMovementSpeed, 0.4, 2.0)
      : 1.0;

  // No dark splash screen or separate dark studio intro; scale stacks or establishing hook appear directly in the world
  const introDur = customIntroHook > 0 ? customIntroHook * speedMul : 0;
  const hasPopOpening = introDur <= 0 && hasBoldTilesPopulationOpening(cfg);
  const scaleDur = introDur > 0 ? 0 : hasPopOpening ? 5.0 : cfg.scaleIntro.enabled ? 3.8 : 0;
  const pillarStart = introDur + scaleDur;
  const baseSec = clamp(cfg.secondsPerItem || 2.0, 1.0, 8.0);
  const count = cfg.items.length;
  const extraHold =
    typeof cfg.cameraHoldSec === 'number' && !Number.isNaN(cfg.cameraHoldSec)
      ? Math.max(0, clamp(cfg.cameraHoldSec, 0, 3.0) - 0.4)
      : 0;
  const top3Delta =
    typeof cfg.cameraTop3HoldSec === 'number' && !Number.isNaN(cfg.cameraTop3HoldSec)
      ? clamp(cfg.cameraTop3HoldSec, 0, 5.0) - 1.5
      : 0;
  const top1Delta =
    typeof cfg.cameraHoldTop1Sec === 'number' && !Number.isNaN(cfg.cameraHoldTop1Sec)
      ? clamp(cfg.cameraHoldTop1Sec, 0, 6.0) - 2.0
      : 0;

  const slotDurs = cfg.items.map((item, i) => {
    if (typeof item.durationSec === 'number' && Number.isFinite(item.durationSec) && item.durationSec > 0) {
      return Math.max(0.85, item.durationSec * speedMul);
    }
    const rowWrapExtra =
      i > 0 &&
      i % PILLARS_PER_ROW === 0 &&
      cfg.cameraLayout !== 'arc' &&
      cfg.cameraLayout !== 'singleRow'
        ? 1.85
        : 0;
    const rankFromTop = count - 1 - i; // 0 = #1, 1 = #2, 2 = #3
    const top3Extra =
      rankFromTop === 0
        ? Math.max(0, 1.85 + top3Delta * 0.65 + top1Delta)
        : rankFromTop === 1
          ? Math.max(0, 1.25 + top3Delta * 0.75)
          : rankFromTop === 2
            ? Math.max(0, 0.9 + top3Delta * 0.55)
            : 0;
    return Math.max(0.85, (baseSec + (item.callout ? 0.85 : 0) + rowWrapExtra + top3Extra + extraHold) * speedMul);
  });
  const slotStarts: number[] = [];
  let acc = pillarStart;
  for (const d of slotDurs) {
    slotStarts.push(acc);
    acc += d;
  }

  const customOutroTotal =
    typeof cfg.outroDuration === 'number' && Number.isFinite(cfg.outroDuration) && cfg.outroDuration > 0
      ? cfg.outroDuration * speedMul
      : 0;
  let spotlightStart: number;
  let spotlightDur: number;
  let outroStart: number;
  let outroDur: number;
  if (customOutroTotal > 0) {
    spotlightStart = acc;
    spotlightDur = Math.min(5.5 * speedMul, customOutroTotal * 0.4);
    outroStart = spotlightStart + spotlightDur;
    outroDur = Math.max(1.0, customOutroTotal - spotlightDur);
  } else {
    spotlightStart = acc + 0.45;
    // Bold Tiles holds the full 90%-width row overview for 3 full seconds after pull-back
    spotlightDur = (cfg.theme === 'boldTiles' ? 5.4 : 4.8) * speedMul;
    outroStart = spotlightStart + spotlightDur;
    outroDur = 4.4;
  }
  const totalDuration = outroStart + outroDur;

  return {
    introDur,
    scaleDur,
    pillarStart,
    slotDurs,
    slotStarts,
    spotlightStart,
    spotlightDur,
    outroStart,
    outroDur,
    totalDuration,
    forceScaleIntro: hasPopOpening,
  };
}

export function getActAtTime(t: number, tl: TimelineInfo, scaleEnabled: boolean): ActPhase {
  if (tl.introDur > 0 && t < tl.introDur) return 'intro';
  if ((scaleEnabled || Boolean(tl.forceScaleIntro)) && t < tl.pillarStart) return 'scale';
  if (t < tl.spotlightStart) return 'pillars';
  if (t < tl.outroStart) return 'overview';
  return 'outro';
}

export interface PillarHeightOptions {
  theme?: string;
  unitSuffix?: string;
}

export interface PillarDimensions {
  width: number;
  depth: number;
  height: number;
  widthScale: number;
  depthScale: number;
}

export function computeRawPillarHeight(
  value: number,
  minVal: number,
  maxVal: number,
  curve: ScaleCurve,
  options?: PillarHeightOptions
): number {
  const isBoldTiles = options?.theme === 'boldTiles';
  const span = Math.max(0.0001, maxVal - minVal);
  const norm = clamp((value - minVal) / span, 0, 1);
  if (curve === 'linear') {
    const safeVal = Math.max(0, value);
    if (options?.theme === 'cash') {
      const worldScale = computeCashWorldScale(maxVal, options.unitSuffix);
      const rawWorldH =
        computeCashPackStats(safeVal, options.unitSuffix).metersHeight * WORLD_UNITS_PER_METER;
      return Math.max(0.06, rawWorldH * worldScale);
    }
    const maxSafe = Math.max(0.0001, maxVal);
    return Math.max(isBoldTiles ? 0.6 : 0.2, (safeVal / maxSafe) * 28.0);
  }
  if (curve === 'log') {
    const safeVal = Math.max(0, value);
    const safeMin = Math.max(0, minVal);
    const safeMax = Math.max(safeMin + 0.0001, maxVal);
    const logN =
      (Math.log1p(safeVal) - Math.log1p(safeMin)) /
      Math.max(0.0001, Math.log1p(safeMax) - Math.log1p(safeMin));
    const minH = isBoldTiles ? 4.9 : 4.2;
    return minH + clamp(logN, 0, 1) * (isBoldTiles ? 9.6 : 22.0);
  }
  const minH = isBoldTiles ? 4.9 : 4.2;
  return minH + Math.pow(norm, 0.42) * (isBoldTiles ? 9.6 : 22.0);
}

export function computePillarDimensions(
  value: number,
  minVal: number,
  maxVal: number,
  curve: ScaleCurve,
  options?: PillarHeightOptions
): PillarDimensions {
  const isCash = options?.theme === 'cash';
  const isBoldTiles = options?.theme === 'boldTiles';
  const baseW = isCash ? CASH_COL_WIDTH_WORLD : 4.8;
  const baseD = isCash ? CASH_COL_DEPTH_WORLD : isBoldTiles ? baseW * 0.7 : 4.6;
  const rawH = computeRawPillarHeight(value, minVal, maxVal, curve, options);

  if (isBoldTiles || rawH <= H_WIDEN_THRESHOLD) {
    return {
      width: baseW,
      depth: baseD,
      height: rawH,
      widthScale: 1,
      depthScale: 1,
    };
  }

  // Huge pillars expand moderately horizontally and in depth while keeping exact volume = baseW * baseD * rawH
  const excess = rawH / H_WIDEN_THRESHOLD;
  const widthScale = Math.min(3.4, Math.pow(excess, 0.36));
  const depthScale = Math.min(2.2, Math.pow(excess, 0.14));
  const height = rawH / (widthScale * depthScale);

  return {
    width: baseW * widthScale,
    depth: baseD * depthScale,
    height,
    widthScale,
    depthScale,
  };
}

export function computePillarHeight(
  value: number,
  minVal: number,
  maxVal: number,
  curve: ScaleCurve,
  options?: PillarHeightOptions
): number {
  return computePillarDimensions(value, minVal, maxVal, curve, options).height;
}

export function computePillarBaseHeights(targetHeights: number[]): number[] {
  return targetHeights.map((h, i) => (i === 0 ? 0.06 : Math.min(h, targetHeights[i - 1])));
}

export function smootherstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface PillarPlacement {
  x: number;
  z: number;
  rotY: number;
  row: number;
  col: number;
  dir: number;
}

export function computePillarPlacement(idx: number, layout: CameraLayout): PillarPlacement {
  if (layout === 'arc') {
    const angle = idx * 0.15;
    const radius = 38;
    return {
      x: idx === 0 ? 0 : -Math.sin(angle) * radius,
      z: (Math.cos(angle) - 1) * radius,
      rotY: idx === 0 ? 0 : -angle,
      row: 0,
      col: idx,
      dir: -1,
    };
  }
  if (layout === 'singleRow') {
    return {
      x: -idx * PILLAR_COL_SPACING,
      z: 0,
      rotY: 0,
      row: 0,
      col: idx,
      dir: -1,
    };
  }
  const row = Math.floor(idx / PILLARS_PER_ROW);
  const col = idx % PILLARS_PER_ROW;
  const dir = row % 2 === 0 ? -1 : 1; // Row 0 goes Right->Left (-X); Row 1 goes Left->Right (+X)
  const effectiveCol = row % 2 === 0 ? col : PILLARS_PER_ROW - 1 - col;
  const x = -effectiveCol * PILLAR_COL_SPACING;
  const zBase = row === 0 ? 0 : -row * PILLAR_ROW_DEPTH;
  return {
    x,
    z: layout === 'zigzag' ? zBase - (col % 2 === 0 ? 0 : 0.45) : zBase,
    rotY: 0,
    row,
    col,
    dir,
  };
}

export function computeAllPillarPlacements(
  dims: PillarDimensions[],
  layout: CameraLayout,
  theme?: string,
  panDirection: 'rightToLeft' | 'leftToRight' = 'rightToLeft'
): PillarPlacement[] {
  const result: PillarPlacement[] = [];
  const isBoldTiles = theme === 'boldTiles';
  const baseWidth = dims[0]?.width ?? 4.8;
  const gap = isBoldTiles ? baseWidth * 0.2 : 1.2;
  const rowDepth = isBoldTiles ? PILLAR_ROW_DEPTH_BOLD_TILES : PILLAR_ROW_DEPTH;
  const isSingleRow = layout === 'singleRow';

  for (let i = 0; i < dims.length; i++) {
    if (layout === 'arc') {
      result.push(computePillarPlacement(i, layout));
      continue;
    }

    const row = isSingleRow ? 0 : Math.floor(i / PILLARS_PER_ROW);
    const col = isSingleRow ? i : i % PILLARS_PER_ROW;
    const dir =
      isSingleRow && panDirection === 'leftToRight'
        ? 1
        : row % 2 === 0
          ? -1
          : 1; // Default Row 0: Right -> Left (-X), Left->Right mode: +X
    const zBase = row === 0 ? 0 : -row * rowDepth;
    const z = layout === 'zigzag' ? zBase - (col % 2 === 0 ? 0 : 0.45) : zBase;

    let x = 0;
    if (i === 0) {
      x = 0;
    } else if (col === 0) {
      // First pillar of Row 1+ is positioned directly behind the previous row's last pillar
      x = result[i - 1].x;
    } else {
      const step = (dims[i - 1].width + dims[i].width) * 0.5 + gap;
      x = result[i - 1].x + dir * step;
    }

    result.push({
      x,
      z,
      rotY: 0,
      row,
      col,
      dir,
    });
  }
  return result;
}

export interface CameraPose {
  pos: [number, number, number];
  look: [number, number, number];
}

export function getScaleEndCameraPose(aspect: number): CameraPose {
  const isPortrait = aspect < 1;
  return {
    pos: [7.2, isPortrait ? 2.85 : 2.38, isPortrait ? 10.4 : 6.45],
    look: [6.25, 0.58, 0.45],
  };
}

export function getWorldScalePoseAtTime(t: number, tl: TimelineInfo, aspect: number): CameraPose {
  const dur = Math.max(0.5, tl.pillarStart);
  const s = clamp(t / dur, 0, 1);
  const isPortrait = aspect < 1;

  // Phase 1: Close macro framing on the $1,000 stack beside Pillar 0 on the glass floor (x = +4.95)
  const smallPose: CameraPose = {
    pos: [5.25, isPortrait ? 1.15 : 0.82, isPortrait ? 3.2 : 2.05],
    look: [4.95, 0.18, 0.55],
  };
  // Phase 2: Smoothly pull back & right to reveal the $1,000,000 pallet generating next to $1,000
  const largePose = getScaleEndCameraPose(aspect);

  if (s <= 0.32) return smallPose;
  const u = smootherstep(0.32, 0.88, s);
  return {
    pos: [
      lerp(smallPose.pos[0], largePose.pos[0], u),
      lerp(smallPose.pos[1], largePose.pos[1], u),
      lerp(smallPose.pos[2], largePose.pos[2], u),
    ],
    look: [
      lerp(smallPose.look[0], largePose.look[0], u),
      lerp(smallPose.look[1], largePose.look[1], u),
      lerp(smallPose.look[2], largePose.look[2], u),
    ],
  };
}

export const HERO_COUNT_UP_MAX_SEC = 0.85;

export function computeCountUpDuration(slotDur: number): number {
  return Math.min(HERO_COUNT_UP_MAX_SEC, slotDur * 0.44);
}

export interface CalloutCardLayout {
  cardW: number;
  cardH: number;
  cardBottomY: number;
  cardCenterY: number;
  cardTopY: number;
  flagClearTopY: number;
  rankHeight: number;
  rankBottomY: number;
  rankCenterY: number;
  rankTopMaxY: number;
}

export function getCalloutCardLayout(
  hasCallout: boolean,
  hasBadge: boolean,
  aspect: number,
  widthScale = 1,
  headScale = 1,
  maxHeaderScaleByWidth = 1,
  flagSizeScale = 1.0,
  rankSizeScale = 1.0
): CalloutCardLayout {
  const fScale = clamp(flagSizeScale, 0.5, 3.0);
  const rScale = clamp(rankSizeScale, 0.6, 1.6);
  const poleScale = clamp(headScale / Math.max(0.01, maxHeaderScaleByWidth), 0.72, 1.0);
  const shaftW = 4.8 * widthScale;
  const poleFlagW = shaftW * 0.6 * fScale;
  const poleFlagH = poleFlagW * 0.56;
  const basePoleTop = Math.max(shaftW * 0.46 * fScale, poleFlagH + 0.56 * fScale);
  const flagClearTopY = Math.max(basePoleTop * poleScale, 2.3 * fScale);
  const rankHeight = clamp(shaftW * 0.28 * rScale, 0.85, 2.35) * clamp(poleScale, 0.78, 1.0);
  const rankBottomY = flagClearTopY + 0.34;
  const rankCenterY = rankBottomY + rankHeight * 0.5;
  const rankTopMaxY = rankBottomY + rankHeight + 0.22;

  const cardScale = clamp(1 + (widthScale - 1) * 0.28, 1.0, 1.28);
  const cardW = (aspect < 1 ? 4.25 : 4.65) * cardScale;
  const canvasH = hasCallout && hasBadge ? 500 : hasBadge ? 220 : 320;
  const cardH = cardW * (canvasH / 768);
  const cardBottomY = rankTopMaxY + 0.28;
  const cardCenterY = cardBottomY + cardH * 0.5;
  const cardTopY = cardBottomY + cardH;

  return {
    cardW,
    cardH,
    cardBottomY,
    cardCenterY,
    cardTopY,
    flagClearTopY,
    rankHeight,
    rankBottomY,
    rankCenterY,
    rankTopMaxY,
  };
}

export function getPillarVisualBounds(
  curHeight: number,
  entry: RankingItem | null,
  aspect: number,
  widthScale = 1,
  theme?: string,
  flagSizeScale = 1.0
): {
  heroTopY: number;
  reflectionBottomY: number;
  shaftW: number;
  cardW: number;
} {
  const isCash = theme === 'cash';
  const baseW = isCash ? CASH_COL_WIDTH_WORLD : 4.8;
  const shaftW = baseW * widthScale;
  const headerW = isCash ? 3.24 : 3.34;
  // Front face holds 1:1 flag/portrait + nameplate (560x656); numbers sit in 3D on top of the pillar
  const headerH = headerW * (656 / 560);
  const maxHeaderScaleByWidth = (shaftW - 0.3) / headerW;
  const availableFaceH = Math.max(0, curHeight - (isCash ? 0.28 : 0.72));
  const maxHeaderScaleByHeight =
    curHeight >= 3.2 ? Math.max(0.45, availableFaceH / headerH) : maxHeaderScaleByWidth;
  const headScale = Math.min(maxHeaderScaleByWidth, maxHeaderScaleByHeight);
  const headLift = Math.max(0, headerH * headScale + (isCash ? 0.18 : 0.56) - curHeight);

  const hasCallout = Boolean(entry?.callout && entry.callout.trim().length > 0);
  const hasBadge = Boolean(entry?.subBadge && entry.subBadge.trim().length > 0);
  const layout = getCalloutCardLayout(
    hasCallout,
    hasBadge,
    aspect,
    widthScale,
    headScale,
    maxHeaderScaleByWidth,
    flagSizeScale
  );

  // Rooftop stack from top upward: value plinth + flagpole -> floating 3D rank number -> fact card
  const topOffset =
    hasCallout || hasBadge
      ? layout.cardTopY + (aspect < 1 ? 1.7 : 1.3)
      : layout.rankTopMaxY + (aspect < 1 ? 1.55 : 1.15);
  const heroTopY = curHeight + headLift + topOffset;
  const reflectionBottomY = -Math.max(2.9, Math.min(4.6, curHeight * 0.2));

  return {
    heroTopY,
    reflectionBottomY,
    shaftW,
    cardW: hasCallout || hasBadge ? layout.cardW : 0,
  };
}

export interface BoldTilesPanelLayout {
  shaftW: number;
  shaftD: number;
  flagW: number;
  flagH: number;
  flagCenterOffsetY: number;
  nameOffsetY: number;
  nameW: number;
  nameH: number;
  numberScale: number;
  numberBaselineOffsetY: number;
  numberMaxW: number;
  unitOffsetY: number;
  unitW: number;
  unitH: number;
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
  cardW: number;
  cardH: number;
  cardBottomOffset: number;
  cardCenterOffset: number;
  cardTopOffset: number;
  headLift: number;
}

export function getBoldTilesPanelLayout(
  curHeight: number,
  widthScale: number,
  aspect: number,
  hasCallout: boolean,
  hasBadge: boolean,
  flagSizeScale = 1.0,
  rankSizeScale = 1.0,
  calloutTextLen = 0
): BoldTilesPanelLayout {
  const fScale = clamp(flagSizeScale, 0.5, 3.0);
  const rScale = clamp(rankSizeScale, 0.6, 1.6);
  const shaftW = 4.8 * widthScale;
  const shaftD = shaftW * 0.7;
  const flagW = shaftW * 0.85; // Exact 85% of pillar width
  const flagH = flagW * (2 / 3); // True 3:2 flag proportions (2.72m when 4.08m wide)

  const flagTopOffset = -0.1;
  const flagCenterOffsetY = flagTopOffset - flagH * 0.5;
  const flagBottomOffset = flagTopOffset - flagH;

  // Name strip matches 1024x128 canvas (8:1) -> zero horizontal stretch
  const nameW = shaftW * 0.9;
  const nameH = nameW / 8; // 0.54m
  const nameOffsetY = flagBottomOffset - 0.3;

  // Larger extruded #FFD21F 3D value numbers directly below Name for clear mobile readability
  const numberScale = 0.96 * widthScale;
  const numberBaselineOffsetY = nameOffsetY - 0.34 - numberScale;
  const numberMaxW = shaftW * 0.92;

  // Smaller Unit directly under number (1024x96 = 10.67:1 unstretched canvas)
  const unitW = 4.096 * widthScale;
  const unitH = 0.384 * widthScale;
  const unitOffsetY = numberBaselineOffsetY - 0.38;

  const panelTopOffset = flagTopOffset;
  const panelBottomOffset = unitOffsetY - unitH * 0.5;
  const panelMidOffset = (panelTopOffset + panelBottomOffset) * 0.5;
  const minRequiredH = Math.abs(panelBottomOffset) + 0.24;
  const headLift = Math.max(0, minRequiredH - curHeight);

  // Stack upward from roof: 1. bigger waving flag (~60% pillar width, thicker pole) -> 2. 3D rank number -> 3. red fact card
  const poleFlagW = shaftW * 0.6 * fScale;
  const poleFlagH = poleFlagW * 0.56;
  const poleH = Math.max(shaftW * 0.45 * fScale, poleFlagH + 0.44 * fScale);

  const rankHeight = clamp(shaftW * 0.28 * rScale, 0.85, 2.35);
  const rankBottomOffset = poleH + 0.28;
  const rankCenterOffset = rankBottomOffset + rankHeight * 0.5;
  const rankTopMaxOffset = rankBottomOffset + rankHeight + 0.18;

  const hasCard = hasCallout || hasBadge;
  const isLongCallout = calloutTextLen > 48;
  const cardW = isLongCallout ? (aspect < 1 ? 4.4 : 6.4) : aspect < 1 ? 3.85 : 4.4;
  const cardH = isLongCallout ? 2.05 : hasCallout && hasBadge ? 1.38 : 1.18;
  const cardBottomOffset = rankTopMaxOffset + 0.22;
  const cardCenterOffset = cardBottomOffset + cardH * 0.5;
  const cardTopOffset = hasCard ? cardBottomOffset + cardH : rankTopMaxOffset;

  return {
    shaftW,
    shaftD,
    flagW,
    flagH,
    flagCenterOffsetY,
    nameOffsetY,
    nameW,
    nameH,
    numberScale,
    numberBaselineOffsetY,
    numberMaxW,
    unitOffsetY,
    unitW,
    unitH,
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
    cardW,
    cardH,
    cardBottomOffset,
    cardCenterOffset,
    cardTopOffset,
    headLift,
  };
}

export function computeCameraPoseForPillar(
  idx: number,
  curHeight: number,
  placement: PillarPlacement,
  entry: RankingItem | null,
  layout: CameraLayout,
  aspect: number,
  widthScale = 1,
  totalCount = 0,
  theme?: string,
  flagSizeScale = 1.0
): CameraPose {
  if (idx < 0 || !entry) {
    return getScaleEndCameraPose(aspect);
  }

  const isPortrait = aspect < 1;
  const rankFromTop = totalCount > 0 ? totalCount - 1 - idx : 99;
  const isTop3 = rankFromTop >= 0 && rankFromTop < 3;
  const boundedH = Math.min(curHeight, 120);

  if (theme === 'boldTiles') {
    const hasCallout = Boolean(entry.callout && entry.callout.trim().length > 0);
    const hasBadge = Boolean(entry.subBadge && entry.subBadge.trim().length > 0);
    const hasCard = hasCallout || hasBadge;
    const panel = getBoldTilesPanelLayout(boundedH, widthScale, aspect, hasCallout, hasBadge, flagSizeScale);

    const halfVRad = ((BOLD_TILES_FOV_DEG * 0.5) * Math.PI) / 180;
    const vertHalfTan = Math.tan(halfVRad);
    const horizHalfTan = vertHalfTan * Math.max(0.45, aspect);

    const topY = boundedH + panel.headLift;
    const topHeadroom = hasCard ? (isPortrait ? 1.5 : 1.4) : isPortrait ? 1.5 : 1.65;
    const topBoundY = topY + (hasCard ? panel.cardTopOffset : panel.rankTopMaxOffset) + topHeadroom;
    const floorBoundY = -Math.max(1.45, boundedH * 0.14);

    // Frame full tower from floor strip (with cast sun shadows) to rooftop waving flag, rank number & fact card,
    // and ensure 3 full pillars + part of a 4th appear in 16:9 (both Auto Path and Manual Lock 1.00x).
    const pitchSpacing = panel.shaftW * 1.2; // width + 0.2 gap = 5.76m
    const minHorizHalf = isPortrait
      ? panel.shaftW * 0.8
      : pitchSpacing * 1.85; // ~10.65m half-width => 21.3m span = 3 full + partial 4th
    const distForHoriz = minHorizHalf / horizHalfTan;
    const vertHalfSpan = (topBoundY - floorBoundY) * 0.545;
    const distForVert = vertHalfSpan / vertHalfTan;
    const dist = Math.max(distForHoriz, distForVert);

    // Always place camera ~16 degrees to the right (+X) so left warm sun lights +Z front & shades +X side face ~40% darker
    const yawRad = (16 * Math.PI) / 180;
    const localDx = dist * Math.sin(yawRad);
    const localDz = dist * Math.cos(yawRad);

    const normalX = Math.sin(placement.rotY);
    const normalZ = Math.cos(placement.rotY);
    const tangentX = Math.cos(placement.rotY);
    const tangentZ = -Math.sin(placement.rotY);

    const lookY = (topBoundY + floorBoundY) * 0.5;
    // Slight low-angle camera (~2.6° up) kept high enough (>= 4.0m) so the floor strip and shadows are clearly visible
    const pitchUpRad = (2.6 * Math.PI) / 180;
    const pitchDrop = dist * Math.tan(pitchUpRad);
    const camY = Math.max(4.0, lookY - pitchDrop);

    return {
      pos: [placement.x + tangentX * localDx + normalX * localDz, camY, placement.z + tangentZ * localDx + normalZ * localDz],
      look: [placement.x, lookY, placement.z],
    };
  }

  const isRowStartBehind =
    layout !== 'arc' && layout !== 'singleRow' && placement.row > 0 && placement.col === 0;

  const { heroTopY, reflectionBottomY, shaftW, cardW } = getPillarVisualBounds(
    boundedH,
    entry,
    aspect,
    widthScale,
    theme,
    flagSizeScale
  );

  const vertHalfFovTan = Math.tan((22 * Math.PI) / 180);
  const horizHalfFovTan = vertHalfFovTan * Math.max(0.45, aspect);

  // When focusing Row 1+ behind Row 0, keep foreground floor reflections visible & pitch higher over Row 0 rooftops
  const rowDepthOffset = placement.row > 0 ? (isRowStartBehind ? 0.55 : placement.row * 1.15) : 0;
  const effectiveBottomY = reflectionBottomY - rowDepthOffset;
  const spanHalfY = (heroTopY - effectiveBottomY) * 0.525;
  const distForVert = spanHalfY / vertHalfFovTan;
  const halfSpanX = Math.max(shaftW * 0.56, cardW * 0.56) + (isPortrait ? 1.05 : 1.65);
  const distForHoriz = halfSpanX / horizHalfFovTan;
  const minDist = isRowStartBehind ? 17.5 : isPortrait ? 19.2 : 15.2;
  const halfDepthAllow = (theme === 'cash' ? 2.31 : 2.3) * (1 + Math.max(0, widthScale - 1) * 0.35);
  const scaledDist =
    Math.max(minDist, distForVert, distForHoriz) + halfDepthAllow + (isTop3 ? 0.6 : 0.2);

  const normalX = Math.sin(placement.rotY);
  const normalZ = Math.cos(placement.rotY);
  const tangentX = Math.cos(placement.rotY);
  const tangentZ = -Math.sin(placement.rotY);

  const camSideSign = isRowStartBehind ? (placement.row % 2 === 1 ? -1 : 1) : placement.dir;
  const camLatAmount = isRowStartBehind
    ? isPortrait
      ? 4.8
      : 8.2 + Math.max(0, widthScale - 1) * 1.1
    : isPortrait
      ? placement.row > 0
        ? 2.25
        : 0.95
      : (isTop3 ? 3.8 : placement.row > 0 ? 4.4 : 3.1) + Math.max(0, widthScale - 1) * 1.2;
  const lookShiftAmount = isRowStartBehind
    ? 0
    : isPortrait
      ? 0
      : -placement.dir * ((isTop3 ? 1.35 : 1.55) + Math.max(0, widthScale - 1) * 0.38);

  const camBaseX = placement.x + tangentX * camSideSign * camLatAmount;
  const camBaseZ = placement.z + tangentZ * camSideSign * camLatAmount;
  const lookX = placement.x + tangentX * lookShiftAmount;
  const lookZ = placement.z + tangentZ * lookShiftAmount;

  const focusY = (heroTopY + effectiveBottomY) * 0.5;
  const lookY = Math.max(1.2, focusY);
  const elevRatio = isRowStartBehind
    ? 0.22
    : placement.row > 0
      ? 0.238
      : isTop3
        ? 0.13
        : 0.145;
  const camElev = Math.max(placement.row > 0 ? 4.2 : 2.4, scaledDist * elevRatio);

  return {
    pos: [
      camBaseX + normalX * scaledDist,
      Math.max(4.1, lookY + camElev),
      camBaseZ + normalZ * scaledDist,
    ],
    look: [lookX, lookY, lookZ],
  };
}

export function computeAllPillarsOverviewPose(
  targetHeights: number[],
  placements: PillarPlacement[],
  aspect: number,
  widthScales?: number[],
  scaleIntroEnabled = false,
  theme?: string,
  flagSizeScale = 1.0
): CameraPose {
  if (placements.length === 0) return getScaleEndCameraPose(aspect);
  const isBoldTiles = theme === 'boldTiles';
  const fScale = clamp(flagSizeScale, 0.5, 3.0);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let maxH = 0;

  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    const halfW = (isBoldTiles ? 2.4 : 2.45) * (widthScales ? widthScales[i] : 1);
    const halfD = isBoldTiles ? 1.68 : 2.6;
    minX = Math.min(minX, p.x - halfW);
    maxX = Math.max(maxX, p.x + halfW);
    minZ = Math.min(minZ, p.z - halfD);
    maxZ = Math.max(maxZ, p.z + halfD);
    maxH = Math.max(maxH, targetHeights[i] || 0);
  }

  if (scaleIntroEnabled && !isBoldTiles) {
    maxX = Math.max(maxX, 5.2);
    maxZ = Math.max(maxZ, 4.8);
  }

  const centerX = (minX + maxX) * 0.5;
  const centerZ = (minZ + maxZ) * 0.5;
  const spanX = Math.max(18, maxX - minX);
  const frontZ = maxZ;
  const isPortrait = aspect < 1;

  if (isBoldTiles) {
    const vertTan = Math.tan(((BOLD_TILES_FOV_DEG * 0.5) * Math.PI) / 180);
    const horizTan = vertTan * Math.max(0.5, aspect);
    const targetWidthFill = isPortrait ? 0.88 : 0.9;
    const distForWidth = (spanX * 0.5) / (targetWidthFill * horizTan);
    const heroMaxTop = maxH + 4.8 + (fScale - 1) * 2.2;
    const distForHeight = ((heroMaxTop + 1.8) * 0.56) / vertTan;
    const distNeeded = Math.max(distForWidth, distForHeight);
    const camZ = frontZ + distNeeded;
    const depthSpan = Math.max(0, maxZ - minZ);
    const extraDepthLift = Math.max(0, depthSpan - 50) * 0.14;
    const lookY = Math.max(4.8, heroMaxTop * 0.45);
    const camY = Math.max(lookY + distNeeded * 0.14 + extraDepthLift, maxH * 0.58 + 4.5, 14.5);
    return {
      pos: [centerX, camY, camZ],
      look: [centerX, lookY, centerZ],
    };
  }

  // Compute distance relative to front row so the row fills ~90% of the frame width with reflections visible
  const vertTan = Math.tan((22 * Math.PI) / 180);
  const horizTan = vertTan * Math.max(0.5, aspect);
  const targetWidthFill = isPortrait ? 0.86 : 0.88;
  const distForWidth = (spanX * 0.5) / (targetWidthFill * horizTan);
  const heroMaxTop = maxH + 9.2 + (fScale - 1) * 2.4;
  const refFloorBottom = -Math.max(3.8, maxH * 0.23);
  const distForHeight = ((heroMaxTop - refFloorBottom) * 0.52) / vertTan;
  const distFromFront = Math.max(distForWidth, distForHeight, isPortrait ? 32 : 24);
  const camZ = frontZ + distFromFront;
  const lookY = Math.max(3.2, (heroMaxTop + refFloorBottom) * 0.44);
  const camY = Math.max(lookY + distFromFront * 0.14, maxH * 0.54 + 5.2, 12.8);

  return {
    pos: [centerX + spanX * 0.015, camY, camZ],
    look: [centerX, lookY, centerZ],
  };
}

function cubicHermite(p0: number, p1: number, m0: number, m1: number, u: number): number {
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    (2 * u3 - 3 * u2 + 1) * p0 +
    (u3 - 2 * u2 + u) * m0 +
    (-2 * u3 + 3 * u2) * p1 +
    (u3 - u2) * m1
  );
}

function computeTimeVelocities(values: number[], times: number[], monotone: boolean): number[] {
  const n = values.length;
  const v = new Array<number>(n).fill(0);
  if (n < 2) return v;

  v[0] = ((values[1] - values[0]) / Math.max(0.001, times[1] - times[0])) * 0.55;
  v[n - 1] =
    ((values[n - 1] - values[n - 2]) / Math.max(0.001, times[n - 1] - times[n - 2])) * 0.55;

  for (let i = 1; i < n - 1; i++) {
    const dtPrev = Math.max(0.001, times[i] - times[i - 1]);
    const dtNext = Math.max(0.001, times[i + 1] - times[i]);
    const vPrev = (values[i] - values[i - 1]) / dtPrev;
    const vNext = (values[i + 1] - values[i]) / dtNext;
    if (monotone) {
      if (vPrev * vNext <= 0) {
        v[i] = 0;
      } else {
        const w1 = 2 * dtNext + dtPrev;
        const w2 = dtNext + 2 * dtPrev;
        v[i] = (w1 + w2) / (w1 / vPrev + w2 / vNext);
      }
    } else {
      v[i] = (values[i + 1] - values[i - 1]) / Math.max(0.001, times[i + 1] - times[i - 1]);
    }
  }
  return v;
}

function lerpPose(a: CameraPose, b: CameraPose, u: number): CameraPose {
  return {
    pos: [lerp(a.pos[0], b.pos[0], u), lerp(a.pos[1], b.pos[1], u), lerp(a.pos[2], b.pos[2], u)],
    look: [
      lerp(a.look[0], b.look[0], u),
      lerp(a.look[1], b.look[1], u),
      lerp(a.look[2], b.look[2], u),
    ],
  };
}

export function getBoldTilesOpeningEndPose(aspect: number): CameraPose {
  const isPortrait = aspect < 1;
  return {
    pos: [33.5, isPortrait ? 7.6 : 5.2, isPortrait ? 32.0 : 21.5],
    look: [31.5, 2.4, -0.8],
  };
}

export function getBoldTilesOpeningPoseAtTime(
  t: number,
  tl: TimelineInfo,
  aspect: number,
  firstPillarPose?: CameraPose
): CameraPose {
  const dur = Math.max(1.0, tl.pillarStart);
  const s = clamp(t / dur, 0, 1);
  const isPortrait = aspect < 1;

  // Stage 1 (0..1.1s): 1 simple person figure at (16.5, 0, 0.5)
  const poseOne: CameraPose = {
    pos: [17.4, isPortrait ? 1.35 : 1.08, isPortrait ? 6.2 : 4.2],
    look: [16.5, 0.92, 0.5],
  };
  // Stage 2 (1.1..2.65s): Pull back to 1,000 instanced figures centered at (23.0, 0, -0.4)
  const poseThousand: CameraPose = {
    pos: [24.8, isPortrait ? 6.4 : 4.4, isPortrait ? 23.0 : 15.8],
    look: [23.0, 1.3, -0.4],
  };
  // Stage 3 (2.65..4.1s): Pull back further to 1,000,000 monument block at (34.0, 0, -1.0)
  const poseMillion = getBoldTilesOpeningEndPose(aspect);

  if (s <= 0.22) return poseOne;
  if (s <= 0.53) {
    return lerpPose(poseOne, poseThousand, smootherstep(0.22, 0.53, s));
  }
  if (s <= 0.82) {
    return lerpPose(poseThousand, poseMillion, smootherstep(0.53, 0.82, s));
  }
  if (firstPillarPose) {
    return lerpPose(poseMillion, firstPillarPose, smootherstep(0.82, 1.0, s));
  }
  return poseMillion;
}

export function evaluateCameraAtTime(
  t: number,
  tl: TimelineInfo,
  targetHeights: number[],
  placements: PillarPlacement[],
  entries: RankingItem[],
  layout: CameraLayout,
  scaleEnabled: boolean,
  aspect: number,
  widthScales?: number[],
  theme?: string,
  flagSizeScale = 1.0
): CameraPose {
  const count = entries.length;
  if (count === 0) return getScaleEndCameraPose(aspect);

  const isBoldTiles = theme === 'boldTiles';
  const hasOpening = scaleEnabled || (isBoldTiles && tl.scaleDur > 0);

  const settledPoses = entries.map((entry, idx) =>
    computeCameraPoseForPillar(
      idx,
      targetHeights[idx],
      placements[idx],
      entry,
      layout,
      aspect,
      widthScales ? widthScales[idx] : 1,
      count,
      theme,
      flagSizeScale
    )
  );

  if (hasOpening && t < tl.pillarStart) {
    if (isBoldTiles && tl.scaleDur >= 4.5) {
      return getBoldTilesOpeningPoseAtTime(t, tl, aspect, settledPoses[0]);
    }
    return getWorldScalePoseAtTime(t, tl, aspect);
  }

  // Entry pose either comes from the adjacent scale intro or a gentle right lead-in
  const entryPose: CameraPose = hasOpening
    ? isBoldTiles && tl.scaleDur >= 4.5
      ? settledPoses[0]
      : getScaleEndCameraPose(aspect)
    : isBoldTiles
      ? {
          pos: [settledPoses[0].pos[0] + 2.8, settledPoses[0].pos[1], settledPoses[0].pos[2] + 0.8],
          look: [settledPoses[0].look[0] + 1.2, settledPoses[0].look[1], settledPoses[0].look[2]],
        }
      : {
          pos: [
            settledPoses[0].pos[0] + 3.2,
            Math.max(3.4, settledPoses[0].pos[1] - 0.8),
            settledPoses[0].pos[2] + 1.2,
          ],
          look: [
            settledPoses[0].look[0] + 1.4,
            Math.max(1.85, settledPoses[0].look[1] - 0.5),
            settledPoses[0].look[2],
          ],
        };

  const keyPoses = [entryPose, ...settledPoses];
  const keyTimes = [
    tl.pillarStart,
    ...tl.slotStarts.map((start, i) => start + tl.slotDurs[i] * 0.58),
  ];

  if (t <= keyTimes[0]) {
    return entryPose;
  }

  const totalKeys = keyPoses.length;
  const lastTime = keyTimes[totalKeys - 1];
  if (t >= lastTime) {
    const overviewPose = computeAllPillarsOverviewPose(
      targetHeights,
      placements,
      aspect,
      widthScales,
      scaleEnabled,
      theme,
      flagSizeScale
    );
    const finalPose = settledPoses[count - 1];

    if (isBoldTiles) {
      // Pull back smoothly over ~2.1s, then HOLD the 90%-width full-row overview steadily for 3 full seconds
      const holdStartAtOneEnd = Math.min(lastTime + 0.3, tl.spotlightStart - 0.1);
      const overviewHoldStart = Math.max(holdStartAtOneEnd + 1.2, tl.outroStart - 3.0);
      const zEase = smootherstep(holdStartAtOneEnd, overviewHoldStart, t);
      return lerpPose(finalPose, overviewPose, zEase);
    }

    // Finale: hold dramatically on #1 pillar, then smoothly pull back to 90%-width panoramic view
    const holdEnd = Math.min(lastTime + 0.9, tl.spotlightStart - 0.15);
    if (t <= holdEnd) {
      const pushT = smootherstep(lastTime, holdEnd, t);
      return {
        pos: [
          lerp(finalPose.pos[0], finalPose.pos[0] - placements[count - 1].dir * 0.35, pushT),
          lerp(finalPose.pos[1], finalPose.pos[1] - 0.25, pushT),
          lerp(finalPose.pos[2], finalPose.pos[2] - 0.75, pushT),
        ],
        look: finalPose.look,
      };
    }
    const pushEndPose: CameraPose = {
      pos: [
        finalPose.pos[0] - placements[count - 1].dir * 0.35,
        finalPose.pos[1] - 0.25,
        finalPose.pos[2] - 0.75,
      ],
      look: finalPose.look,
    };
    const zoomSpan = Math.max(1.2, tl.outroStart - holdEnd - 1.35);
    const zEase = smootherstep(holdEnd, holdEnd + zoomSpan, t);
    const driftT = clamp((t - (holdEnd + zoomSpan)) / Math.max(0.5, tl.outroStart - (holdEnd + zoomSpan)), 0, 1);
    const sweepDriftX = -smoothstep(0, 1, driftT) * 1.1;

    return {
      pos: [
        lerp(pushEndPose.pos[0], overviewPose.pos[0] + sweepDriftX, zEase),
        lerp(pushEndPose.pos[1], overviewPose.pos[1], zEase),
        lerp(pushEndPose.pos[2], overviewPose.pos[2], zEase),
      ],
      look: [
        lerp(pushEndPose.look[0], overviewPose.look[0], zEase),
        lerp(pushEndPose.look[1], overviewPose.look[1], zEase),
        lerp(pushEndPose.look[2], overviewPose.look[2], zEase),
      ],
    };
  }

  let seg = 0;
  for (let i = 0; i < totalKeys - 1; i++) {
    if (t <= keyTimes[i + 1]) {
      seg = i;
      break;
    }
  }

  // Row wrap occurs between last pillar of row r (key index = r*10 + 10) and first of row r+1 (r*10 + 11)
  const isRowWrapSeg =
    layout !== 'arc' &&
    layout !== 'singleRow' &&
    seg >= 1 &&
    Math.floor((seg - 1) / PILLARS_PER_ROW) < Math.floor(seg / PILLARS_PER_ROW);

  const dtSeg = Math.max(0.001, keyTimes[seg + 1] - keyTimes[seg]);
  const s = clamp((t - keyTimes[seg]) / dtSeg, 0, 1);
  // Smooth continuous eased deceleration as camera arrives on each pillar & gentle acceleration out (C1 matched)
  const u =
    seg === 0 || isRowWrapSeg ? smootherstep(0, 1, s) : s - 0.088 * Math.sin(Math.PI * 2 * s);

  const px = keyPoses.map((p) => p.pos[0]);
  const py = keyPoses.map((p) => p.pos[1]);
  const pz = keyPoses.map((p) => p.pos[2]);
  const lx = keyPoses.map((p) => p.look[0]);
  const ly = keyPoses.map((p) => p.look[1]);
  const lz = keyPoses.map((p) => p.look[2]);

  const useMonotone = layout !== 'arc';
  const vPx = computeTimeVelocities(px, keyTimes, useMonotone);
  const vPy = computeTimeVelocities(py, keyTimes, true);
  const vPz = computeTimeVelocities(pz, keyTimes, true);
  const vLx = computeTimeVelocities(lx, keyTimes, useMonotone);
  const vLy = computeTimeVelocities(ly, keyTimes, true);
  const vLz = computeTimeVelocities(lz, keyTimes, true);

  // Smooth C1 turnaround arc at row end: swings outward slightly past the end pillar while looking behind
  const arcWeight = isRowWrapSeg ? Math.pow(Math.sin(Math.PI * s), 2) : 0;
  const wrapPrevPlacement = seg >= 1 ? placements[seg - 1] : placements[0];
  const outerSign = wrapPrevPlacement ? wrapPrevPlacement.dir : -1;

  return {
    pos: [
      cubicHermite(px[seg], px[seg + 1], vPx[seg] * dtSeg, vPx[seg + 1] * dtSeg, u) +
        arcWeight * outerSign * (isBoldTiles ? 11.0 : 3.4),
      cubicHermite(py[seg], py[seg + 1], vPy[seg] * dtSeg, vPy[seg + 1] * dtSeg, u) +
        arcWeight * (isBoldTiles ? 1.8 : 2.1),
      cubicHermite(pz[seg], pz[seg + 1], vPz[seg] * dtSeg, vPz[seg + 1] * dtSeg, u),
    ],
    look: [
      cubicHermite(lx[seg], lx[seg + 1], vLx[seg] * dtSeg, vLx[seg + 1] * dtSeg, u),
      cubicHermite(ly[seg], ly[seg + 1], vLy[seg] * dtSeg, vLy[seg + 1] * dtSeg, u) +
        arcWeight * 0.6,
      cubicHermite(lz[seg], lz[seg + 1], vLz[seg] * dtSeg, vLz[seg + 1] * dtSeg, u),
    ],
  };
}

/**
 * Applies studio manual zoom & horizontal/vertical camera angle controls cleanly around
 * any base pose (auto path, locked pillar, or full-row overview). Returns exact basePose
 * unchanged when at default values (zoom = 1, horizontalAngle = 0, verticalAngle = 0).
 */
export function applyCameraControlOverride(
  basePose: CameraPose,
  control?: CameraControlSettings
): CameraPose {
  if (!control) return basePose;
  const zoom = clamp(control.zoom || 1, 0.4, 2.5);
  const yawRad = ((control.horizontalAngle || 0) * Math.PI) / 180;
  const pitchOffsetRad = ((control.verticalAngle || 0) * Math.PI) / 180;

  if (
    Math.abs(zoom - 1) < 1e-5 &&
    Math.abs(yawRad) < 1e-5 &&
    Math.abs(pitchOffsetRad) < 1e-5
  ) {
    return basePose;
  }

  const dx = basePose.pos[0] - basePose.look[0];
  const dy = basePose.pos[1] - basePose.look[1];
  const dz = basePose.pos[2] - basePose.look[2];
  const r = Math.max(0.5, Math.hypot(dx, dy, dz));
  const baseYaw = Math.atan2(dx, dz);
  const basePitch = Math.asin(clamp(dy / r, -0.98, 0.98));

  const newR = clamp(r / zoom, 3.6, 280);
  const newYaw = baseYaw + yawRad;
  const newPitch = clamp(basePitch + pitchOffsetRad, -0.18, 1.36);
  const horizR = newR * Math.cos(newPitch);

  return {
    pos: [
      basePose.look[0] + horizR * Math.sin(newYaw),
      Math.max(0.85, basePose.look[1] + newR * Math.sin(newPitch)),
      basePose.look[2] + horizR * Math.cos(newYaw),
    ],
    look: basePose.look,
  };
}

export function evaluateCameraWithControls(
  t: number,
  tl: TimelineInfo,
  targetHeights: number[],
  placements: PillarPlacement[],
  entries: RankingItem[],
  layout: CameraLayout,
  scaleEnabled: boolean,
  aspect: number,
  widthScales?: number[],
  theme?: string,
  control?: CameraControlSettings,
  flagSizeScale = 1.0
): CameraPose {
  let basePose: CameraPose;
  if (control?.mode === 'manual' && control.targetIndex === -1) {
    basePose = computeAllPillarsOverviewPose(
      targetHeights,
      placements,
      aspect,
      widthScales,
      scaleEnabled,
      theme,
      flagSizeScale
    );
  } else if (
    control?.mode === 'manual' &&
    control.targetIndex >= 0 &&
    control.targetIndex < entries.length
  ) {
    const idx = control.targetIndex;
    basePose = computeCameraPoseForPillar(
      idx,
      targetHeights[idx],
      placements[idx],
      entries[idx],
      layout,
      aspect,
      widthScales ? widthScales[idx] : 1,
      entries.length,
      theme,
      flagSizeScale
    );
  } else {
    basePose = evaluateCameraAtTime(
      t,
      tl,
      targetHeights,
      placements,
      entries,
      layout,
      scaleEnabled,
      aspect,
      widthScales,
      theme,
      flagSizeScale
    );
  }

  return applyCameraControlOverride(basePose, control);
}

export function formatMetricValue(val: number): string {
  if (val >= 100) return Math.round(val).toLocaleString('en-US');
  if (Math.abs(val - Math.round(val)) < 0.05) return Math.round(val).toString();
  return val.toFixed(1);
}

/**
 * Smooth, glitch-free +1 (or +0.1 for decimal <100 targets) stepping counter interpolation.
 * Guarantees monotonic advancement without backward jitter or snapping past targetVal.
 */
export function computeCounterStepValue(
  startVal: number,
  targetVal: number,
  progress: number
): number {
  const isDecimalTarget = !Number.isInteger(targetVal) && targetVal < 250;
  const step = isDecimalTarget ? 0.1 : 1;
  const startRounded = Math.round(startVal / step) * step;
  const safeStart = Math.min(startRounded, targetVal);
  const p = clamp(progress, 0, 1);
  if (p <= 0) return Number(safeStart.toFixed(isDecimalTarget ? 1 : 0));
  if (p >= 1) return targetVal;

  const eased = smoothstep(0, 1, p);
  const totalTicks = Math.max(0, Math.round((targetVal - safeStart) / step));
  if (totalTicks === 0) return targetVal;

  const tick = Math.min(totalTicks, Math.max(0, Math.floor(eased * totalTicks + 1e-6)));
  const stepped = Math.min(targetVal, safeStart + tick * step);
  return Number(stepped.toFixed(isDecimalTarget ? 1 : 0));
}

/**
 * Formats counter numbers consistently based on the target precision so intermediate integers
 * (e.g. 4.0 -> 4.1 -> 4.2 -> 4.5) never flicker between ".0" and non-decimal lengths, and
 * non-integer targets always resolve cleanly to their exact dataset value.
 */
export function formatStableCounterValue(val: number, targetVal: number): string {
  const isDecimalTarget = !Number.isInteger(targetVal) && targetVal < 250;
  if (isDecimalTarget) {
    if (Math.abs(val - targetVal) < 1e-6 && Math.abs(targetVal * 10 - Math.round(targetVal * 10)) > 1e-3) {
      const maxDecimals =
        targetVal < 10 && Math.abs(targetVal * 100 - Math.round(targetVal * 100)) > 1e-3 ? 3 : 2;
      return targetVal.toLocaleString('en-US', { maximumFractionDigits: maxDecimals });
    }
    return val.toFixed(1);
  }
  if (!Number.isInteger(targetVal) && Math.abs(val - targetVal) < 1e-6) {
    return targetVal.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  return Math.round(val).toLocaleString('en-US');
}

/**
 * Splits a compact leading magnitude letter (e.g. "M PLAYERS" -> { numberSuffix: "M", unitLine: "PLAYERS" })
 * so short scale letters sit beside the 3D number while keeping full words like "MILLION" on the unit strip.
 */
export function splitDisplayUnitSuffix(unitSuffix: string): {
  numberSuffix: string;
  unitLine: string;
} {
  const upper = unitSuffix.trim().toUpperCase();
  if (!upper) return { numberSuffix: '', unitLine: '' };
  const match = /^([MBK])(?:\s+(.+))?$/.exec(upper);
  if (match) {
    return {
      numberSuffix: match[1],
      unitLine: match[2] ? match[2].trim() : '',
    };
  }
  return { numberSuffix: '', unitLine: upper };
}

export function computeDynamicMoneyStepValue(
  startVal: number,
  targetVal: number,
  progress: number
): number {
  const p = clamp(progress, 0, 1);
  if (p <= 0) return startVal;
  if (p >= 1) return targetVal;
  const eased = smoothstep(0, 1, p);
  const raw = startVal + (targetVal - startVal) * eased;
  return raw >= 1000 ? Number(raw.toFixed(1)) : Number(raw.toFixed(1));
}

export function formatDynamicMoneyValue(val: number): {
  numText: string;
  unitLine: 'BILLION' | 'TRILLION';
} {
  const safeVal = Math.max(0, Number.isFinite(val) ? val : 0);
  if (safeVal >= 1000) {
    return {
      numText: (safeVal / 1000).toFixed(2),
      unitLine: 'TRILLION',
    };
  }
  return {
    numText: safeVal.toFixed(1),
    unitLine: 'BILLION',
  };
}

const VALID_FLOOR_STYLES = new Set([
  'glossyTiles',
  'darkMirror',
  'wetConcrete',
  'checkerboard',
  'sandDunes',
  'water',
  'grassField',
  'cityRooftop',
  'snowIce',
  'studioCyc',
]);

const VALID_PILLAR_STYLES = new Set([
  'boldTiles',
  'glassSkyscraper',
  'goldBars',
  'neonWireframe',
  'brick',
  'stoneMonolith',
  'concreteBrutalist',
  'candyBlocks',
  'paperCut',
  'holographic',
]);

export function validateTemplateConfig(
  raw: unknown
): { ok: true; data: VideoTemplateConfig } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'JSON root must be an object.' };
  }
  const obj = raw as Partial<VideoTemplateConfig>;
  if (!obj.title || typeof obj.title !== 'string') {
    return { ok: false, error: 'Missing required string field: title.' };
  }
  if (!Array.isArray(obj.items) || obj.items.length < 2) {
    return { ok: false, error: 'items must be an array with at least 2 entries.' };
  }
  for (let i = 0; i < obj.items.length; i++) {
    const it = obj.items[i];
    if (
      !it ||
      typeof it.name !== 'string' ||
      typeof it.value !== 'number' ||
      Number.isNaN(it.value)
    ) {
      return { ok: false, error: `Item #${i + 1} must have a valid name and numeric value.` };
    }
  }
  if (!obj.spotlight || typeof obj.spotlight.name !== 'string') {
    return { ok: false, error: 'Missing spotlight configuration object.' };
  }

  const sanitized: VideoTemplateConfig = { ...(obj as VideoTemplateConfig) };
  if (sanitized.floorStyle !== undefined && !VALID_FLOOR_STYLES.has(sanitized.floorStyle)) {
    delete sanitized.floorStyle;
  }
  if (sanitized.pillarStyle !== undefined && !VALID_PILLAR_STYLES.has(sanitized.pillarStyle)) {
    delete sanitized.pillarStyle;
  }
  if (sanitized.floorReflection !== undefined) {
    if (typeof sanitized.floorReflection !== 'number' || Number.isNaN(sanitized.floorReflection)) {
      delete sanitized.floorReflection;
    } else {
      sanitized.floorReflection = clamp(Math.round(sanitized.floorReflection), 0, 60);
    }
  }
  if (
    sanitized.pillarColorMode !== undefined &&
    sanitized.pillarColorMode !== 'perItem' &&
    sanitized.pillarColorMode !== 'singleAccent' &&
    sanitized.pillarColorMode !== 'twoToneGradient'
  ) {
    delete sanitized.pillarColorMode;
  }
  if (sanitized.shadowIntensity !== undefined) {
    if (typeof sanitized.shadowIntensity !== 'number' || Number.isNaN(sanitized.shadowIntensity)) {
      delete sanitized.shadowIntensity;
    } else {
      sanitized.shadowIntensity = clamp(Math.round(sanitized.shadowIntensity), 0, 150);
    }
  }
  if (sanitized.bloomIntensity !== undefined) {
    if (typeof sanitized.bloomIntensity !== 'number' || Number.isNaN(sanitized.bloomIntensity)) {
      delete sanitized.bloomIntensity;
    } else {
      sanitized.bloomIntensity = clamp(Math.round(sanitized.bloomIntensity), 0, 150);
    }
  }
  const validLightingPresets = new Set(['goldenHour', 'midday', 'sunset', 'overcast']);
  if (
    sanitized.lightingPreset !== undefined &&
    !validLightingPresets.has(sanitized.lightingPreset)
  ) {
    delete sanitized.lightingPreset;
  }
  const clampNumField = (
    key:
      | 'sunAzimuth'
      | 'sunElevation'
      | 'sunIntensity'
      | 'lightingWarmth'
      | 'shadowStrength'
      | 'shadowSoftness'
      | 'hazeDensity'
      | 'exposure'
      | 'sunRaysStrength',
    min: number,
    max: number
  ) => {
    const val = sanitized[key];
    if (val !== undefined) {
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        delete sanitized[key];
      } else {
        sanitized[key] = clamp(val, min, max);
      }
    }
  };
  clampNumField('sunAzimuth', 0, 360);
  clampNumField('sunElevation', 10, 80);
  clampNumField('sunIntensity', 0, 6);
  clampNumField('lightingWarmth', -100, 100);
  clampNumField('shadowStrength', 0, 1);
  clampNumField('shadowSoftness', 0, 8);
  clampNumField('hazeDensity', 0, 0.03);
  clampNumField('exposure', 0.6, 1.6);
  clampNumField('sunRaysStrength', 0, 0.4);
  const validCurves = new Set([
    'power',
    'linear',
    'log',
    'fixedStep',
    'multiplier',
    'realRatio',
    'manual',
  ]);
  if (!sanitized.scaleCurve || !validCurves.has(sanitized.scaleCurve)) {
    sanitized.scaleCurve = 'power';
  }
  if (sanitized.powerExponent !== undefined) {
    if (typeof sanitized.powerExponent !== 'number' || Number.isNaN(sanitized.powerExponent)) {
      delete sanitized.powerExponent;
    } else {
      sanitized.powerExponent = clamp(sanitized.powerExponent, 0.3, 1.0);
    }
  }
  if (sanitized.fixedStepUnits !== undefined) {
    if (typeof sanitized.fixedStepUnits !== 'number' || Number.isNaN(sanitized.fixedStepUnits)) {
      delete sanitized.fixedStepUnits;
    } else {
      sanitized.fixedStepUnits = clamp(sanitized.fixedStepUnits, 0.2, 4.0);
    }
  }
  if (sanitized.multiplierFactor !== undefined) {
    if (typeof sanitized.multiplierFactor !== 'number' || Number.isNaN(sanitized.multiplierFactor)) {
      delete sanitized.multiplierFactor;
    } else {
      sanitized.multiplierFactor = clamp(sanitized.multiplierFactor, 1.1, 3.0);
    }
  }
  if (sanitized.maxHeightCap !== undefined) {
    if (typeof sanitized.maxHeightCap !== 'number' || Number.isNaN(sanitized.maxHeightCap)) {
      delete sanitized.maxHeightCap;
    } else {
      sanitized.maxHeightCap = clamp(sanitized.maxHeightCap, 6, 120);
    }
  }
  sanitized.items = sanitized.items.map((it) => {
    const nextItem = { ...it };
    if (nextItem.manualHeightPct !== undefined) {
      if (typeof nextItem.manualHeightPct !== 'number' || Number.isNaN(nextItem.manualHeightPct)) {
        delete nextItem.manualHeightPct;
      } else {
        nextItem.manualHeightPct = clamp(Math.round(nextItem.manualHeightPct), 1, 100);
      }
    }
    if (nextItem.mediaType !== undefined && nextItem.mediaType !== 'image' && nextItem.mediaType !== 'video') {
      delete nextItem.mediaType;
    }
    if (nextItem.videoFit !== undefined && nextItem.videoFit !== 'cover' && nextItem.videoFit !== 'contain') {
      delete nextItem.videoFit;
    }
    if (nextItem.videoTrimStart !== undefined) {
      if (typeof nextItem.videoTrimStart !== 'number' || Number.isNaN(nextItem.videoTrimStart)) {
        delete nextItem.videoTrimStart;
      } else {
        nextItem.videoTrimStart = Math.max(0, nextItem.videoTrimStart);
      }
    }
    if (nextItem.videoTrimEnd !== undefined) {
      if (typeof nextItem.videoTrimEnd !== 'number' || Number.isNaN(nextItem.videoTrimEnd)) {
        delete nextItem.videoTrimEnd;
      } else {
        nextItem.videoTrimEnd = Math.max(0.1, nextItem.videoTrimEnd);
      }
    }
    if (nextItem.videoSpeed !== undefined) {
      if (typeof nextItem.videoSpeed !== 'number' || Number.isNaN(nextItem.videoSpeed)) {
        delete nextItem.videoSpeed;
      } else {
        nextItem.videoSpeed = clamp(nextItem.videoSpeed, 0.25, 2.5);
      }
    }
    if (nextItem.videoVolume !== undefined) {
      if (typeof nextItem.videoVolume !== 'number' || Number.isNaN(nextItem.videoVolume)) {
        delete nextItem.videoVolume;
      } else {
        nextItem.videoVolume = clamp(Math.round(nextItem.videoVolume), 0, 100);
      }
    }
    if (nextItem.durationSec !== undefined) {
      if (typeof nextItem.durationSec !== 'number' || !Number.isFinite(nextItem.durationSec) || nextItem.durationSec <= 0) {
        delete nextItem.durationSec;
      } else {
        nextItem.durationSec = clamp(Math.round(nextItem.durationSec * 10) / 10, 0.85, 180);
      }
    }
    if (nextItem.revealHoldSec !== undefined) {
      if (typeof nextItem.revealHoldSec !== 'number' || !Number.isFinite(nextItem.revealHoldSec) || nextItem.revealHoldSec < 0) {
        delete nextItem.revealHoldSec;
      } else {
        nextItem.revealHoldSec = clamp(Math.round(nextItem.revealHoldSec * 10) / 10, 0, 15);
      }
    }
    return nextItem;
  });

  if (
    sanitized.panDirection !== undefined &&
    sanitized.panDirection !== 'rightToLeft' &&
    sanitized.panDirection !== 'leftToRight'
  ) {
    delete sanitized.panDirection;
  }
  if (sanitized.introHookDuration !== undefined) {
    if (typeof sanitized.introHookDuration !== 'number' || !Number.isFinite(sanitized.introHookDuration) || sanitized.introHookDuration < 0) {
      delete sanitized.introHookDuration;
    } else {
      sanitized.introHookDuration = clamp(Math.round(sanitized.introHookDuration * 10) / 10, 0, 60);
    }
  }
  if (sanitized.outroDuration !== undefined) {
    if (typeof sanitized.outroDuration !== 'number' || !Number.isFinite(sanitized.outroDuration) || sanitized.outroDuration < 0) {
      delete sanitized.outroDuration;
    } else {
      sanitized.outroDuration = clamp(Math.round(sanitized.outroDuration * 10) / 10, 0, 60);
    }
  }

  const validSkyModes = new Set([
    'clearBlueDay',
    'softCloudy',
    'goldenHour',
    'overcastGrey',
    'dawnPinkOrange',
    'blueHourDusk',
    'nightStarsMoon',
    'stormyDarkClouds',
    'spacePlanet',
    'snowyWhite',
    'studioGradient',
    'customGradient',
    'customImage',
  ]);
  if (sanitized.skyMode !== undefined && !validSkyModes.has(sanitized.skyMode)) {
    delete sanitized.skyMode;
  }
  if (sanitized.skyBrightness !== undefined) {
    if (typeof sanitized.skyBrightness !== 'number' || Number.isNaN(sanitized.skyBrightness)) {
      delete sanitized.skyBrightness;
    } else {
      sanitized.skyBrightness = clamp(Math.round(sanitized.skyBrightness), 30, 180);
    }
  }
  if (sanitized.cloudAmount !== undefined) {
    if (typeof sanitized.cloudAmount !== 'number' || Number.isNaN(sanitized.cloudAmount)) {
      delete sanitized.cloudAmount;
    } else {
      sanitized.cloudAmount = clamp(Math.round(sanitized.cloudAmount), 0, 100);
    }
  }
  if (sanitized.cloudDrift !== undefined && typeof sanitized.cloudDrift !== 'boolean') {
    delete sanitized.cloudDrift;
  }
  const validCameraStyles = new Set([
    'smoothPan',
    'dramaticReveal',
    'flyOver',
    'orbitFinale',
    'lowHero',
    'dollyZoom',
    'handheldSubtle',
    'staticWide',
    'cinematicCuts',
    'manualKeyframes',
  ]);
  if (sanitized.cameraStyle !== undefined && !validCameraStyles.has(sanitized.cameraStyle)) {
    delete sanitized.cameraStyle;
  }
  if (sanitized.cameraMovementSpeed !== undefined) {
    if (typeof sanitized.cameraMovementSpeed !== 'number' || Number.isNaN(sanitized.cameraMovementSpeed)) {
      delete sanitized.cameraMovementSpeed;
    } else {
      sanitized.cameraMovementSpeed = clamp(sanitized.cameraMovementSpeed, 0.4, 2.0);
    }
  }
  if (sanitized.cameraEaseAmount !== undefined) {
    if (typeof sanitized.cameraEaseAmount !== 'number' || Number.isNaN(sanitized.cameraEaseAmount)) {
      delete sanitized.cameraEaseAmount;
    } else {
      sanitized.cameraEaseAmount = clamp(Math.round(sanitized.cameraEaseAmount), 0, 100);
    }
  }
  if (sanitized.cameraSlowdown !== undefined) {
    if (typeof sanitized.cameraSlowdown !== 'number' || Number.isNaN(sanitized.cameraSlowdown)) {
      delete sanitized.cameraSlowdown;
    } else {
      sanitized.cameraSlowdown = clamp(Math.round(sanitized.cameraSlowdown), 0, 85);
    }
  }
  if (sanitized.cameraHoldSec !== undefined) {
    if (typeof sanitized.cameraHoldSec !== 'number' || Number.isNaN(sanitized.cameraHoldSec)) {
      delete sanitized.cameraHoldSec;
    } else {
      sanitized.cameraHoldSec = clamp(sanitized.cameraHoldSec, 0, 3.0);
    }
  }
  if (sanitized.cameraTop3HoldSec !== undefined) {
    if (typeof sanitized.cameraTop3HoldSec !== 'number' || Number.isNaN(sanitized.cameraTop3HoldSec)) {
      delete sanitized.cameraTop3HoldSec;
    } else {
      sanitized.cameraTop3HoldSec = clamp(sanitized.cameraTop3HoldSec, 0, 5.0);
    }
  }
  if (sanitized.cameraHoldTop1Sec !== undefined) {
    if (typeof sanitized.cameraHoldTop1Sec !== 'number' || Number.isNaN(sanitized.cameraHoldTop1Sec)) {
      delete sanitized.cameraHoldTop1Sec;
    } else {
      sanitized.cameraHoldTop1Sec = clamp(sanitized.cameraHoldTop1Sec, 0, 6.0);
    }
  }
  if (sanitized.cameraHeightOffset !== undefined) {
    if (typeof sanitized.cameraHeightOffset !== 'number' || Number.isNaN(sanitized.cameraHeightOffset)) {
      delete sanitized.cameraHeightOffset;
    } else {
      sanitized.cameraHeightOffset = clamp(sanitized.cameraHeightOffset, -8, 15);
    }
  }
  if (sanitized.cameraTiltOffset !== undefined) {
    if (typeof sanitized.cameraTiltOffset !== 'number' || Number.isNaN(sanitized.cameraTiltOffset)) {
      delete sanitized.cameraTiltOffset;
    } else {
      sanitized.cameraTiltOffset = clamp(sanitized.cameraTiltOffset, -20, 25);
    }
  }
  if (sanitized.cameraFov !== undefined) {
    if (typeof sanitized.cameraFov !== 'number' || Number.isNaN(sanitized.cameraFov)) {
      delete sanitized.cameraFov;
    } else {
      sanitized.cameraFov = clamp(Math.round(sanitized.cameraFov), 24, 75);
    }
  }
  if (sanitized.cameraDistanceScale !== undefined) {
    if (typeof sanitized.cameraDistanceScale !== 'number' || Number.isNaN(sanitized.cameraDistanceScale)) {
      delete sanitized.cameraDistanceScale;
    } else {
      sanitized.cameraDistanceScale = clamp(Math.round(sanitized.cameraDistanceScale * 100) / 100, 0.65, 1.8);
    }
  }
  if (sanitized.cameraKeyframes !== undefined) {
    if (!Array.isArray(sanitized.cameraKeyframes)) {
      delete sanitized.cameraKeyframes;
    } else {
      const validEase = new Set(['smooth', 'linear', 'easeIn', 'easeOut']);
      sanitized.cameraKeyframes = sanitized.cameraKeyframes
        .filter(
          (k) =>
            k &&
            typeof k.time === 'number' &&
            Number.isFinite(k.time) &&
            Array.isArray(k.pos) &&
            k.pos.length === 3 &&
            k.pos.every((n) => typeof n === 'number' && Number.isFinite(n)) &&
            Array.isArray(k.look) &&
            k.look.length === 3 &&
            k.look.every((n) => typeof n === 'number' && Number.isFinite(n))
        )
        .map((k, idx) => ({
          id: typeof k.id === 'string' && k.id ? k.id : `kf_${idx}`,
          time: Math.max(0, k.time),
          pos: [k.pos[0], k.pos[1], k.pos[2]] as [number, number, number],
          look: [k.look[0], k.look[1], k.look[2]] as [number, number, number],
          fov:
            typeof k.fov === 'number' && Number.isFinite(k.fov)
              ? clamp(Math.round(k.fov), 24, 75)
              : undefined,
          ease: k.ease && validEase.has(k.ease) ? k.ease : 'smooth',
        }))
        .sort((a, b) => a.time - b.time);
    }
  }
  if (sanitized.flagSizeScale !== undefined) {
    if (typeof sanitized.flagSizeScale !== 'number' || Number.isNaN(sanitized.flagSizeScale)) {
      delete sanitized.flagSizeScale;
    } else {
      sanitized.flagSizeScale = clamp(Math.round(sanitized.flagSizeScale * 10) / 10, 0.5, 3.0);
    }
  }
  if (
    sanitized.flagStyle !== undefined &&
    sanitized.flagStyle !== 'wavingCloth' &&
    sanitized.flagStyle !== 'flatBanner'
  ) {
    delete sanitized.flagStyle;
  }
  if (sanitized.titleIntroDuration !== undefined) {
    if (typeof sanitized.titleIntroDuration !== 'number' || Number.isNaN(sanitized.titleIntroDuration)) {
      delete sanitized.titleIntroDuration;
    } else {
      sanitized.titleIntroDuration = clamp(Math.round(sanitized.titleIntroDuration * 10) / 10, 0, 6);
    }
  }
  if (
    sanitized.showPersistentTitlePill !== undefined &&
    typeof sanitized.showPersistentTitlePill !== 'boolean'
  ) {
    delete sanitized.showPersistentTitlePill;
  }
  if (
    sanitized.titlePosition !== undefined &&
    sanitized.titlePosition !== 'topLeft' &&
    sanitized.titlePosition !== 'topCenter' &&
    sanitized.titlePosition !== 'topRight'
  ) {
    delete sanitized.titlePosition;
  }
  if (sanitized.titleSizeScale !== undefined) {
    if (typeof sanitized.titleSizeScale !== 'number' || Number.isNaN(sanitized.titleSizeScale)) {
      delete sanitized.titleSizeScale;
    } else {
      sanitized.titleSizeScale = clamp(Math.round(sanitized.titleSizeScale * 100) / 100, 0.6, 1.6);
    }
  }
  if (sanitized.titleTextColor !== undefined) {
    if (
      typeof sanitized.titleTextColor !== 'string' ||
      !/^#[0-9a-f]{3,8}$/i.test(sanitized.titleTextColor.trim())
    ) {
      delete sanitized.titleTextColor;
    } else {
      sanitized.titleTextColor = sanitized.titleTextColor.trim();
    }
  }
  if (sanitized.titleSubtitle !== undefined && typeof sanitized.titleSubtitle !== 'string') {
    delete sanitized.titleSubtitle;
  }
  if (
    sanitized.rankColorMode !== undefined &&
    sanitized.rankColorMode !== 'autoByRank' &&
    sanitized.rankColorMode !== 'singleColor' &&
    sanitized.rankColorMode !== 'matchPillar' &&
    sanitized.rankColorMode !== 'contrastAware'
  ) {
    delete sanitized.rankColorMode;
  }
  const sanitizeRankHex = (val: unknown): string | undefined =>
    typeof val === 'string' && /^#[0-9a-f]{3,8}$/i.test(val.trim()) ? val.trim() : undefined;
  if (sanitized.rankSingleColor !== undefined) {
    const clean = sanitizeRankHex(sanitized.rankSingleColor);
    if (clean) sanitized.rankSingleColor = clean;
    else delete sanitized.rankSingleColor;
  }
  if (sanitized.rankOutlineColor !== undefined) {
    const clean = sanitizeRankHex(sanitized.rankOutlineColor);
    if (clean) sanitized.rankOutlineColor = clean;
    else delete sanitized.rankOutlineColor;
  }
  if (sanitized.rankCustomColors !== undefined) {
    if (!sanitized.rankCustomColors || typeof sanitized.rankCustomColors !== 'object') {
      delete sanitized.rankCustomColors;
    } else {
      sanitized.rankCustomColors = {
        ...(sanitizeRankHex(sanitized.rankCustomColors.first)
          ? { first: sanitizeRankHex(sanitized.rankCustomColors.first) }
          : {}),
        ...(sanitizeRankHex(sanitized.rankCustomColors.second)
          ? { second: sanitizeRankHex(sanitized.rankCustomColors.second) }
          : {}),
        ...(sanitizeRankHex(sanitized.rankCustomColors.third)
          ? { third: sanitizeRankHex(sanitized.rankCustomColors.third) }
          : {}),
        ...(sanitizeRankHex(sanitized.rankCustomColors.others)
          ? { others: sanitizeRankHex(sanitized.rankCustomColors.others) }
          : {}),
      };
    }
  }
  if (sanitized.rankOutlineThickness !== undefined) {
    if (typeof sanitized.rankOutlineThickness !== 'number' || Number.isNaN(sanitized.rankOutlineThickness)) {
      delete sanitized.rankOutlineThickness;
    } else {
      sanitized.rankOutlineThickness = clamp(Math.round(sanitized.rankOutlineThickness * 100) / 100, 0, 0.2);
    }
  }
  if (sanitized.rankSizeScale !== undefined) {
    if (typeof sanitized.rankSizeScale !== 'number' || Number.isNaN(sanitized.rankSizeScale)) {
      delete sanitized.rankSizeScale;
    } else {
      sanitized.rankSizeScale = clamp(Math.round(sanitized.rankSizeScale * 100) / 100, 0.6, 1.6);
    }
  }
  if (sanitized.rankGlowStrength !== undefined) {
    if (typeof sanitized.rankGlowStrength !== 'number' || Number.isNaN(sanitized.rankGlowStrength)) {
      delete sanitized.rankGlowStrength;
    } else {
      sanitized.rankGlowStrength = clamp(Math.round(sanitized.rankGlowStrength), 0, 100);
    }
  }

  return { ok: true, data: sanitized };
}
