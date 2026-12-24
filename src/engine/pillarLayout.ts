import type { CameraLayout, RowSplitMode, VideoTemplateConfig } from '../types/template';

export const MIN_PILLAR_CLEAR_GAP = 0.05;
export const DEFAULT_PILLAR_GAP_FACTOR = 0.35;
export const DEFAULT_ROW_GAP_FACTOR = 0.25;
export const DEFAULT_ROW_STAGGER = 0.5;
export const DEFAULT_BACK_ROW_SCALE_BOOST = 1.0;
export const DEFAULT_ROW_SPLIT_MODE: RowSplitMode = 'split';
export const DEFAULT_ROW_SPLIT_RATIO = 0.5;
export const DEFAULT_ROWS_FOLLOW_RANK_DIRECTION = true;

export const LEGACY_PILLARS_PER_ROW = 10;
export const LEGACY_PILLAR_COL_SPACING = 5.8;
export const LEGACY_PILLAR_ROW_DEPTH = 6.8;
export const LEGACY_PILLAR_ROW_DEPTH_BOLD_TILES = 48.0;

export interface PillarDimensionsLike {
  width: number;
  depth: number;
  height: number;
  widthScale: number;
  depthScale: number;
}

export interface PillarPlacement {
  x: number;
  z: number;
  rotY: number;
  row: number;
  col: number;
  dir: number;
  scaleBoost?: number;
}

export interface PillarPlacementOptions {
  theme?: string;
  panDirection?: 'rightToLeft' | 'leftToRight';
  pillarGapFactor?: number;
  rowGapFactor?: number;
  rowStagger?: number;
  backRowScaleBoost?: number;
  rowSplitMode?: RowSplitMode;
  rowSplitRatio?: number;
  rowsFollowRankDirection?: boolean;
  unitCubeSide?: number;
}

export interface ResolvedPillarLayoutSettings {
  layout: CameraLayout;
  panDirection: 'rightToLeft' | 'leftToRight';
  pillarGapFactor: number;
  rowGapFactor: number;
  rowStagger: number;
  backRowScaleBoost: number;
  rowSplitMode: RowSplitMode;
  rowSplitRatio: number;
  rowsFollowRankDirection: boolean;
}

export interface ReferenceCubePlacement {
  x: number;
  z: number;
  edgeGap: number;
}

export interface LayoutFootprintBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxH: number;
  centerX: number;
  centerZ: number;
  spanX: number;
  spanZ: number;
  maxSpan: number;
}

export interface PillarClearGapReport {
  minClearGap: number;
  minSameRowGap: number;
  minInterRowZGap: number;
  closestPair: [number, number] | null;
  allClear: boolean;
}

function clampLocal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function isMultiRowGridLayout(layout: CameraLayout): boolean {
  return layout === 'twoRows' || layout === 'threeRows';
}

export function resolvePillarLayoutSettings(
  config?: Partial<VideoTemplateConfig> | null
): ResolvedPillarLayoutSettings {
  const layout: CameraLayout = config?.cameraLayout ?? 'linear';
  const panDirection = config?.panDirection === 'leftToRight' ? 'leftToRight' : 'rightToLeft';
  const pillarGapFactor =
    typeof config?.pillarGapFactor === 'number' && Number.isFinite(config.pillarGapFactor)
      ? clampLocal(config.pillarGapFactor, 0.1, 1.5)
      : DEFAULT_PILLAR_GAP_FACTOR;
  const rowGapFactor =
    typeof config?.rowGapFactor === 'number' && Number.isFinite(config.rowGapFactor)
      ? clampLocal(config.rowGapFactor, 0, 1.5)
      : DEFAULT_ROW_GAP_FACTOR;
  const rowStagger =
    typeof config?.rowStagger === 'number' && Number.isFinite(config.rowStagger)
      ? clampLocal(config.rowStagger, 0, 1)
      : DEFAULT_ROW_STAGGER;
  const backRowScaleBoost =
    typeof config?.backRowScaleBoost === 'number' && Number.isFinite(config.backRowScaleBoost)
      ? clampLocal(config.backRowScaleBoost, 0.9, 1.3)
      : DEFAULT_BACK_ROW_SCALE_BOOST;
  const rowSplitMode: RowSplitMode =
    config?.rowSplitMode === 'alternate' ? 'alternate' : DEFAULT_ROW_SPLIT_MODE;
  const rowSplitRatio =
    typeof config?.rowSplitRatio === 'number' && Number.isFinite(config.rowSplitRatio)
      ? clampLocal(config.rowSplitRatio, 0.15, 0.85)
      : DEFAULT_ROW_SPLIT_RATIO;
  const rowsFollowRankDirection =
    typeof config?.rowsFollowRankDirection === 'boolean'
      ? config.rowsFollowRankDirection
      : isMultiRowGridLayout(layout)
        ? DEFAULT_ROWS_FOLLOW_RANK_DIRECTION
        : false;

  return {
    layout,
    panDirection,
    pillarGapFactor,
    rowGapFactor,
    rowStagger,
    backRowScaleBoost,
    rowSplitMode,
    rowSplitRatio,
    rowsFollowRankDirection,
  };
}

export function buildPlacementOptionsFromConfig(
  config: Partial<VideoTemplateConfig>
): PillarPlacementOptions {
  const resolved = resolvePillarLayoutSettings(config);
  return {
    theme: config.theme,
    panDirection: resolved.panDirection,
    pillarGapFactor: resolved.pillarGapFactor,
    rowGapFactor: resolved.rowGapFactor,
    rowStagger: resolved.rowStagger,
    backRowScaleBoost: resolved.backRowScaleBoost,
    rowSplitMode: resolved.rowSplitMode,
    rowSplitRatio: resolved.rowSplitRatio,
    rowsFollowRankDirection: resolved.rowsFollowRankDirection,
    unitCubeSide: config.unitCubeSide,
  };
}

export function isMacroRowWrapTransition(
  placements: readonly PillarPlacement[],
  prevIdx: number,
  rowSplitMode: RowSplitMode = 'split',
  layout?: CameraLayout
): boolean {
  if (layout === 'arc' || layout === 'singleRow' || rowSplitMode === 'alternate') {
    return false;
  }
  if (prevIdx < 0 || prevIdx + 1 >= placements.length) {
    return false;
  }
  return placements[prevIdx].row !== placements[prevIdx + 1].row;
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
      scaleBoost: 1,
    };
  }
  if (layout === 'singleRow') {
    return {
      x: -idx * LEGACY_PILLAR_COL_SPACING,
      z: 0,
      rotY: 0,
      row: 0,
      col: idx,
      dir: -1,
      scaleBoost: 1,
    };
  }
  if (layout === 'twoRows' || layout === 'threeRows') {
    const numRows = layout === 'twoRows' ? 2 : 3;
    const row = idx % numRows;
    const col = Math.floor(idx / numRows);
    return {
      x: -col * LEGACY_PILLAR_COL_SPACING - row * LEGACY_PILLAR_COL_SPACING * 0.5,
      z: -row * LEGACY_PILLAR_ROW_DEPTH,
      rotY: 0,
      row,
      col,
      dir: -1,
      scaleBoost: 1,
    };
  }
  const row = Math.floor(idx / LEGACY_PILLARS_PER_ROW);
  const col = idx % LEGACY_PILLARS_PER_ROW;
  const dir = row % 2 === 0 ? -1 : 1; // Row 0 goes Right->Left (-X); Row 1 goes Left->Right (+X)
  const effectiveCol = row % 2 === 0 ? col : LEGACY_PILLARS_PER_ROW - 1 - col;
  const x = -effectiveCol * LEGACY_PILLAR_COL_SPACING;
  const zBase = row === 0 ? 0 : -row * LEGACY_PILLAR_ROW_DEPTH;
  return {
    x,
    z: layout === 'zigzag' ? zBase - (col % 2 === 0 ? 0 : 0.45) : zBase,
    rotY: 0,
    row,
    col,
    dir,
    scaleBoost: 1,
  };
}

function assignRowsForMultiRow(
  count: number,
  numRows: 2 | 3,
  splitMode: RowSplitMode,
  splitRatio: number
): number[][] {
  const buckets: number[][] = Array.from({ length: numRows }, () => []);
  if (count === 0) return buckets;

  if (count <= numRows) {
    for (let i = 0; i < count; i++) {
      buckets[i].push(i);
    }
    return buckets;
  }

  if (splitMode === 'alternate') {
    for (let i = 0; i < count; i++) {
      buckets[i % numRows].push(i);
    }
    return buckets;
  }

  if (numRows === 2) {
    const frontCount = Math.max(1, Math.min(count - 1, Math.round(count * clampLocal(splitRatio, 0.15, 0.85))));
    for (let i = 0; i < count; i++) {
      buckets[i < frontCount ? 0 : 1].push(i);
    }
    return buckets;
  }

  // Three rows: splitRatio=0.5 -> ~1/3 front, ~1/3 mid, ~1/3 back (e.g. 30 -> 10 / 10 / 10)
  const frontFrac = clampLocal(splitRatio / 1.5, 0.15, 0.7);
  const frontCount = Math.max(1, Math.min(count - 2, Math.round(count * frontFrac)));
  const remaining = count - frontCount;
  const midCount = Math.max(1, Math.min(remaining - 1, Math.ceil(remaining / 2)));
  for (let i = 0; i < count; i++) {
    if (i < frontCount) buckets[0].push(i);
    else if (i < frontCount + midCount) buckets[1].push(i);
    else buckets[2].push(i);
  }
  return buckets;
}

export function computeAllPillarPlacements(
  dims: PillarDimensionsLike[],
  layout: CameraLayout,
  optionsOrTheme?: string | PillarPlacementOptions,
  panDirectionArg: 'rightToLeft' | 'leftToRight' = 'rightToLeft'
): PillarPlacement[] {
  const opts: PillarPlacementOptions =
    typeof optionsOrTheme === 'string' || optionsOrTheme === undefined
      ? { theme: optionsOrTheme, panDirection: panDirectionArg }
      : optionsOrTheme;

  const resolved = resolvePillarLayoutSettings({
    cameraLayout: layout,
    panDirection: opts.panDirection ?? panDirectionArg,
    pillarGapFactor: opts.pillarGapFactor,
    rowGapFactor: opts.rowGapFactor,
    rowStagger: opts.rowStagger,
    backRowScaleBoost: opts.backRowScaleBoost,
    rowSplitMode: opts.rowSplitMode,
    rowSplitRatio: opts.rowSplitRatio,
    rowsFollowRankDirection: opts.rowsFollowRankDirection,
  });

  const n = dims.length;
  if (n === 0) return [];

  const gapFactor = resolved.pillarGapFactor;
  const baseDir = resolved.panDirection === 'leftToRight' ? 1 : -1;

  // 1. Arc layout (unchanged radial arrangement)
  if (layout === 'arc') {
    return dims.map((_, i) => computePillarPlacement(i, 'arc'));
  }

  // 2. Single Row layout with width-aware neighbor gaps
  if (layout === 'singleRow') {
    const out: PillarPlacement[] = new Array(n);
    let curX = 0;
    for (let i = 0; i < n; i++) {
      if (i > 0) {
        const wPrev = dims[i - 1].width;
        const wCurr = dims[i].width;
        const gap = Math.max(MIN_PILLAR_CLEAR_GAP, gapFactor * 0.5 * (wPrev + wCurr));
        curX += baseDir * (0.5 * (wPrev + wCurr) + gap);
      }
      out[i] = {
        x: curX,
        z: 0,
        rotY: 0,
        row: 0,
        col: i,
        dir: baseDir,
        scaleBoost: 1,
      };
    }
    return out;
  }

  // 3. New Two Rows & Three Rows close multi-row layouts
  if (layout === 'twoRows' || layout === 'threeRows') {
    const numRows: 2 | 3 = layout === 'twoRows' ? 2 : 3;
    const rowBuckets = assignRowsForMultiRow(
      n,
      numRows,
      resolved.rowSplitMode,
      resolved.rowSplitRatio
    );

    // Determine scale boost per row
    const scaleBoostByItem = new Array<number>(n).fill(1);
    for (let r = 0; r < numRows; r++) {
      const boost =
        r === 0
          ? 1
          : numRows === 2
            ? resolved.backRowScaleBoost
            : r === 1
              ? 1 + (resolved.backRowScaleBoost - 1) * 0.5
              : resolved.backRowScaleBoost;
      for (const idx of rowBuckets[r]) {
        scaleBoostByItem[idx] = boost;
      }
    }

    const effW = dims.map((d, i) => d.width * scaleBoostByItem[i]);
    const effD = dims.map((d, i) => d.depth * scaleBoostByItem[i]);

    const localX = new Array<number>(n).fill(0);
    const rowCenters = new Array<number>(numRows).fill(0);
    const rowDirections = new Array<number>(numRows).fill(baseDir);

    // Position each row cleanly along +baseDir axis in visual order so adjacent gaps = gapFactor * avgWidth
    for (let r = 0; r < numRows; r++) {
      const bucket = rowBuckets[r];
      if (bucket.length === 0) continue;
      const rowDir = resolved.rowsFollowRankDirection ? baseDir : r % 2 === 0 ? baseDir : -baseDir;
      rowDirections[r] = rowDir;
      const visualOrder = rowDir === baseDir ? bucket : [...bucket].reverse();

      let cursorX = 0;
      let minEdge = Infinity;
      let maxEdge = -Infinity;
      for (let k = 0; k < visualOrder.length; k++) {
        const idx = visualOrder[k];
        if (k > 0) {
          const prevIdx = visualOrder[k - 1];
          const gap = Math.max(MIN_PILLAR_CLEAR_GAP, gapFactor * 0.5 * (effW[prevIdx] + effW[idx]));
          cursorX += baseDir * (0.5 * (effW[prevIdx] + effW[idx]) + gap);
        }
        localX[idx] = cursorX;
        minEdge = Math.min(minEdge, cursorX - 0.5 * effW[idx]);
        maxEdge = Math.max(maxEdge, cursorX + 0.5 * effW[idx]);
      }
      rowCenters[r] = 0.5 * (minEdge + maxEdge);
    }

    // Anchor Row 0 so item 0 sits at x = 0
    const row0 = rowBuckets[0];
    const row0AnchorShift = row0.length > 0 ? -localX[row0[0]] : 0;
    const worldX = new Array<number>(n).fill(0);
    for (const idx of row0) {
      worldX[idx] = localX[idx] + row0AnchorShift;
    }
    const worldCenter0 = rowCenters[0] + row0AnchorShift;

    const avgPitch0 =
      row0.length > 1
        ? Math.abs(worldX[row0[row0.length - 1]] - worldX[row0[0]]) / (row0.length - 1)
        : row0.length === 1
          ? effW[row0[0]] * (1 + gapFactor)
          : 4.8 * (1 + gapFactor);
    const firstPitch0 =
      row0.length > 1 ? Math.abs(worldX[row0[1]] - worldX[row0[0]]) : avgPitch0;

    // Position back rows relative to Row 0 using Sideways Stagger (0..1 pitch)
    for (let r = 1; r < numRows; r++) {
      const bucket = rowBuckets[r];
      if (bucket.length === 0) continue;
      let shift = 0;

      if (resolved.rowSplitMode === 'alternate') {
        const visualStartIdx = rowDirections[r] === baseDir ? bucket[0] : bucket[bucket.length - 1];
        const staggerSteps =
          numRows === 3
            ? (r * resolved.rowStagger * 2) / 3
            : resolved.rowStagger;
        const desiredAnchorX = worldX[row0[0]] + baseDir * staggerSteps * firstPitch0;
        shift = desiredAnchorX - localX[visualStartIdx];
      } else {
        const parityDiff = (bucket.length % 2) !== (row0.length % 2);
        const effStagger = r % 2 === 1 ? resolved.rowStagger : 0;
        const relativePitchShift = parityDiff ? effStagger - 0.5 : effStagger;
        const desiredCenter = worldCenter0 + baseDir * relativePitchShift * avgPitch0;
        shift = desiredCenter - rowCenters[r];
      }

      for (const idx of bucket) {
        worldX[idx] = localX[idx] + shift;
      }
    }

    // Compute clear Z coordinates per row: clear distance from back of row r-1's deepest pillar
    // to front of row r's deepest pillar = rowGapFactor * avgDepth (minimum MIN_PILLAR_CLEAR_GAP)
    const rowMaxHalfD = new Array<number>(numRows).fill(0);
    const rowAvgD = new Array<number>(numRows).fill(0);
    for (let r = 0; r < numRows; r++) {
      const bucket = rowBuckets[r];
      if (bucket.length === 0) continue;
      let maxHalf = 0;
      let sumD = 0;
      for (const idx of bucket) {
        maxHalf = Math.max(maxHalf, 0.5 * effD[idx]);
        sumD += effD[idx];
      }
      rowMaxHalfD[r] = maxHalf;
      rowAvgD[r] = sumD / bucket.length;
    }

    const rowZ = new Array<number>(numRows).fill(0);
    for (let r = 1; r < numRows; r++) {
      const prevR = rowBuckets[r - 1].length > 0 ? r - 1 : 0;
      if (rowBuckets[r].length === 0) {
        rowZ[r] = rowZ[prevR];
        continue;
      }
      const pairAvgD = 0.5 * (rowAvgD[prevR] + rowAvgD[r]);
      const clearZ = Math.max(MIN_PILLAR_CLEAR_GAP, resolved.rowGapFactor * pairAvgD);
      rowZ[r] = rowZ[prevR] - rowMaxHalfD[prevR] - rowMaxHalfD[r] - clearZ;
    }

    const out: PillarPlacement[] = new Array(n);
    for (let r = 0; r < numRows; r++) {
      const bucket = rowBuckets[r];
      for (let c = 0; c < bucket.length; c++) {
        const idx = bucket[c];
        out[idx] = {
          x: worldX[idx],
          z: rowZ[r],
          rotY: 0,
          row: r,
          col: c,
          dir: rowDirections[r],
          scaleBoost: scaleBoostByItem[idx],
        };
      }
    }
    return out;
  }

  // 4. Legacy 10-per-row layouts ('linear', 'zigzag', 'serpentine') using width-aware spacing
  const isBoldTiles = opts.theme === 'boldTiles';
  const rowDepth = isBoldTiles ? LEGACY_PILLAR_ROW_DEPTH_BOLD_TILES : LEGACY_PILLAR_ROW_DEPTH;
  const result: PillarPlacement[] = [];

  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / LEGACY_PILLARS_PER_ROW);
    const col = i % LEGACY_PILLARS_PER_ROW;
    const dir = row % 2 === 0 ? baseDir : -baseDir;
    const zBase = row === 0 ? 0 : -row * rowDepth;
    const z = layout === 'zigzag' ? zBase - (col % 2 === 0 ? 0 : 0.45) : zBase;

    let x = 0;
    if (i === 0) {
      x = 0;
    } else if (col === 0) {
      x = result[i - 1].x;
    } else {
      const gap = Math.max(MIN_PILLAR_CLEAR_GAP, gapFactor * 0.5 * (dims[i - 1].width + dims[i].width));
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
      scaleBoost: 1,
    });
  }

  return result;
}

/**
 * Places the small Reference Cube exactly one unit cube (`s0`) away (clear edge-to-edge)
 * before Pillar #0 on its approach side.
 */
export function computeReferenceCubePlacement(
  firstPlacement: PillarPlacement,
  firstDims: PillarDimensionsLike,
  unitCubeSide: number
): ReferenceCubePlacement {
  const s0 = Math.max(0.2, unitCubeSide);
  const boost0 = firstPlacement.scaleBoost ?? 1;
  const effW0 = firstDims.width * boost0;
  const startSide = firstPlacement.dir <= 0 ? 1 : -1;
  const x = firstPlacement.x + startSide * (effW0 * 0.5 + s0 * 0.5 + s0);
  return {
    x,
    z: firstPlacement.z,
    edgeGap: s0,
  };
}

/**
 * Computes the complete world-space XZ bounding box and maximum height covering
 * every pillar (including scaleBoost) and optional reference cube.
 */
export function computeLayoutFootprintBounds(
  dims: readonly PillarDimensionsLike[],
  placements: readonly PillarPlacement[],
  unitCubeSide = 0,
  keepReferenceCube = false
): LayoutFootprintBounds {
  if (dims.length === 0 || placements.length === 0) {
    return {
      minX: -10,
      maxX: 10,
      minZ: -10,
      maxZ: 10,
      maxH: 10,
      centerX: 0,
      centerZ: 0,
      spanX: 20,
      spanZ: 20,
      maxSpan: 20,
    };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let maxH = 0;

  const count = Math.min(dims.length, placements.length);
  for (let i = 0; i < count; i++) {
    const p = placements[i];
    const d = dims[i];
    const boost = p.scaleBoost ?? 1;
    const hw = d.width * boost * 0.5;
    const hd = d.depth * boost * 0.5;
    const h = d.height * boost;
    minX = Math.min(minX, p.x - hw);
    maxX = Math.max(maxX, p.x + hw);
    minZ = Math.min(minZ, p.z - hd);
    maxZ = Math.max(maxZ, p.z + hd);
    maxH = Math.max(maxH, h);
  }

  if (keepReferenceCube && unitCubeSide > 0) {
    const ref = computeReferenceCubePlacement(placements[0], dims[0], unitCubeSide);
    const hs = unitCubeSide * 0.5;
    minX = Math.min(minX, ref.x - hs);
    maxX = Math.max(maxX, ref.x + hs);
    minZ = Math.min(minZ, ref.z - hs);
    maxZ = Math.max(maxZ, ref.z + hs);
    maxH = Math.max(maxH, unitCubeSide);
  }

  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    maxH,
    centerX: (minX + maxX) * 0.5,
    centerZ: (minZ + maxZ) * 0.5,
    spanX,
    spanZ,
    maxSpan: Math.max(spanX, spanZ),
  };
}

/**
 * Verifies clear edge-to-edge separation between EVERY pair of pillars in XZ.
 * For axis-aligned pillars, two footprints are separated by max(dxClear, dzClear) in Chebyshev metric
 * (or Euclidean distance between AABBs when both X and Z clear > 0).
 */
export function computeMinimumPillarClearGap(
  dims: readonly PillarDimensionsLike[],
  placements: readonly PillarPlacement[],
  minAllowed = MIN_PILLAR_CLEAR_GAP
): PillarClearGapReport {
  const count = Math.min(dims.length, placements.length);
  if (count < 2) {
    return {
      minClearGap: Infinity,
      minSameRowGap: Infinity,
      minInterRowZGap: Infinity,
      closestPair: null,
      allClear: true,
    };
  }

  let minClearGap = Infinity;
  let minSameRowGap = Infinity;
  let minInterRowZGap = Infinity;
  let closestPair: [number, number] | null = null;

  for (let i = 0; i < count; i++) {
    const pi = placements[i];
    const bi = pi.scaleBoost ?? 1;
    const hwi = dims[i].width * bi * 0.5;
    const hdi = dims[i].depth * bi * 0.5;

    for (let j = i + 1; j < count; j++) {
      const pj = placements[j];
      const bj = pj.scaleBoost ?? 1;
      const hwj = dims[j].width * bj * 0.5;
      const hdj = dims[j].depth * bj * 0.5;

      const dxClear = Math.abs(pi.x - pj.x) - (hwi + hwj);
      const dzClear = Math.abs(pi.z - pj.z) - (hdi + hdj);

      const pairClear =
        dxClear > 0 && dzClear > 0
          ? Math.hypot(dxClear, dzClear)
          : Math.max(dxClear, dzClear);

      if (pairClear < minClearGap) {
        minClearGap = pairClear;
        closestPair = [i, j];
      }
      if (pi.row === pj.row) {
        minSameRowGap = Math.min(minSameRowGap, dxClear);
      } else {
        minInterRowZGap = Math.min(minInterRowZGap, dzClear);
      }
    }
  }

  return {
    minClearGap,
    minSameRowGap,
    minInterRowZGap,
    closestPair,
    allClear: minClearGap >= minAllowed - 1e-6,
  };
}
