import type { CameraLayout, RankingItem, RowSplitMode, TimelineInfo, VideoTemplateConfig } from '../types/template';
import { clamp, lerp, smootherstep, type CameraPose, type PillarPlacement } from '../utils/timeline';
import { isMacroRowWrapTransition } from './pillarLayout';

export type DirectorMoveId =
  | 'classicTracking'
  | 'pushIn'
  | 'orbit'
  | 'craneRise'
  | 'droneChase'
  | 'flyThrough'
  | 'heroDolly'
  | 'wormsEyeCrane';

export type DirectorActId = 'opening' | 'variety' | 'energy' | 'hero' | 'finale';

export interface DirectorMoveMeta {
  id: DirectorMoveId;
  label: string;
  shortLabel: string;
  color: string;
  act: DirectorActId;
}

export const DEFAULT_DIRECTOR_INTENSITY = 0.7;

/**
 * ONE fixed FOV per project when Camera Director is active:
 * 35° for 16:9 landscape, 40° for 9:16 portrait. No lens zooming or FOV breathing.
 */
export function getDirectorFixedFov(aspect: number): number {
  return aspect < 1 ? 40 : 35;
}

export const DIRECTOR_MOVES: Record<DirectorMoveId, DirectorMoveMeta> = {
  classicTracking: {
    id: 'classicTracking',
    label: 'Classic Tracking',
    shortLabel: 'Tracking',
    color: '#38bdf8',
    act: 'opening',
  },
  pushIn: {
    id: 'pushIn',
    label: 'Push-In',
    shortLabel: 'Push-In',
    color: '#22c55e',
    act: 'variety',
  },
  orbit: {
    id: 'orbit',
    label: 'Orbit',
    shortLabel: 'Orbit',
    color: '#eab308',
    act: 'variety',
  },
  craneRise: {
    id: 'craneRise',
    label: 'Crane Rise',
    shortLabel: 'Crane Rise',
    color: '#f97316',
    act: 'variety',
  },
  droneChase: {
    id: 'droneChase',
    label: 'Smooth Glide',
    shortLabel: 'Glide',
    color: '#ec4899',
    act: 'energy',
  },
  flyThrough: {
    id: 'flyThrough',
    label: 'Fly-Through',
    shortLabel: 'Fly-Through',
    color: '#a855f7',
    act: 'energy',
  },
  heroDolly: {
    id: 'heroDolly',
    label: 'Hero Dolly-In',
    shortLabel: 'Hero Dolly',
    color: '#ef4444',
    act: 'hero',
  },
  wormsEyeCrane: {
    id: 'wormsEyeCrane',
    label: "Low Hero → Crane Rise",
    shortLabel: 'Hero Crane',
    color: '#f59e0b',
    act: 'finale',
  },
};

export interface DirectorPillarPlan {
  /** 0-based index in items array (0 = lowest/first shown, N-1 = #1 winner) */
  itemIdx: number;
  /** 1-based rank (1 = #1 winner, N = last) */
  rank: number;
  act: DirectorActId;
  move: DirectorMoveId;
  label: string;
  speedMul: number;
  durationSec: number;
  /** Normalized 0..1 progress from opening (0) to #1 (1) */
  rankWeight: number;
  /** Target distance multiplier relative to base row distance (clamped ±10%: 0.90..1.10) */
  distanceMul: number;
  /** Target camera height multiplier relative to base camera height (clamped ±8%: 0.92..1.08) */
  heightMul: number;
  /** Kept at 0 so the lens stays fixed (no FOV breathing or dolly zoom) */
  fovDeltaDeg: number;
  /** Kept at 0 (calm default: roll off) */
  maxRollRad: number;
  /** Start/end yaw offsets in degrees relative to base three-quarter angle */
  yawStartDeg: number;
  yawEndDeg: number;
  /** Per-pillar hold distance mul (clamped ±10% & <=15% width growth regular, <=25% hero) */
  holdStartDistMul: number;
  holdEndDistMul: number;
  /** Per-pillar vertical height mul (clamped ±8%: 0.92..1.08) */
  holdStartHeightMul: number;
  holdEndHeightMul: number;
  /** Look target height bias multiplier (subtle upward tilt on lower angles) */
  lookBiasY: number;
}

export interface DirectorSegmentSummary {
  move: DirectorMoveId;
  label: string;
  shortLabel: string;
  color: string;
  act: DirectorActId;
  rankFrom: number;
  rankTo: number;
  pillarCount: number;
  startTime: number;
  endTime: number;
  durationSec: number;
  speedMul: number;
}

export interface CameraDirectorPlan {
  totalPillars: number;
  intensity: number;
  pillars: DirectorPillarPlan[];
  segments: DirectorSegmentSummary[];
  pullbackDurationSec: number;
}

export interface DirectorSplineKnot {
  time: number;
  pos: [number, number, number];
  look: [number, number, number];
  activeIdx: number;
  move: DirectorMoveId;
}

export interface DirectorCompiledSpline {
  knots: DirectorSplineKnot[];
  posTan: Array<[number, number, number]>;
  lookTan: Array<[number, number, number]>;
  fixedFov: number;
}

/**
 * Returns true when Camera Director governs timeline durations and camera movement.
 * Defaults to ON when `cameraDirectorEnabled` is undefined.
 */
export function isCameraDirectorActive(
  cfg: Pick<VideoTemplateConfig, 'cameraDirectorEnabled' | 'cameraStyle' | 'items'>
): boolean {
  if (cfg.cameraDirectorEnabled === false) return false;
  if (cfg.cameraStyle === 'manualKeyframes') return false;
  return true;
}

export function resolveDirectorIntensity(raw?: number): number {
  if (typeof raw !== 'number' || Number.isNaN(raw)) return DEFAULT_DIRECTOR_INTENSITY;
  return clamp(raw, 0.5, 1.5);
}

function getActThresholds(n: number): {
  heroMaxRank: number;
  energyMaxRank: number;
  varietyMaxRank: number;
} {
  if (n <= 1) return { heroMaxRank: 1, energyMaxRank: 1, varietyMaxRank: 1 };
  if (n <= 5) {
    return {
      heroMaxRank: Math.min(n, 2),
      energyMaxRank: Math.min(n, 3),
      varietyMaxRank: Math.min(n, 4),
    };
  }
  const heroMaxRank = Math.max(2, Math.round((n * 5) / 30));
  const energyMaxRank = Math.max(heroMaxRank + 3, Math.round((n * 10) / 30));
  const varietyMaxRank = Math.max(energyMaxRank + 3, Math.round((n * 20) / 30));
  return {
    heroMaxRank: Math.min(n - 1, heroMaxRank),
    energyMaxRank: Math.min(n - 1, energyMaxRank),
    varietyMaxRank: Math.min(n - 1, varietyMaxRank),
  };
}

/**
 * Assigns every rank from N down to 1 into calm, continuous acts where EVERY style
 * lasts at least 3 pillars (~11-14s+) before switching (finale #1 holds 11s alone).
 * Intensity defaults to 0.7x; roll and whip-pan are OFF; FOV stays fixed.
 */
export function buildCameraDirectorPlan(
  count: number,
  intensityRaw = DEFAULT_DIRECTOR_INTENSITY,
  userSpeedMul = 1.0,
  items?: RankingItem[]
): CameraDirectorPlan {
  const n = Math.max(0, count);
  const intensity = resolveDirectorIntensity(intensityRaw);
  const invUserSpeed = 1 / clamp(userSpeedMul || 1.0, 0.4, 2.0);
  const thresholds = getActThresholds(n);

  const pillars: DirectorPillarPlan[] = [];

  // Act 2 (variety): blocks MUST be >= 3 pillars each so every style lasts ~11-15s before switching.
  // For N=30 (ranks 20..11, 10 pillars): 20-18 Push-In (3p), 17-14 Orbit (4p), 13-11 Crane Rise (3p).
  const varietyMoves: DirectorMoveId[] = ['pushIn', 'orbit', 'craneRise'];
  const varietyAssignments = new Map<number, DirectorMoveId>();
  const varietyCount = Math.max(0, thresholds.varietyMaxRank - thresholds.energyMaxRank);
  if (varietyCount > 0) {
    const numBlocks = Math.max(1, Math.floor(varietyCount / 3));
    const baseBlock = Math.floor(varietyCount / numBlocks);
    let extra = varietyCount - baseBlock * numBlocks;
    let vRank = thresholds.varietyMaxRank;
    for (let b = 0; b < numBlocks; b++) {
      // Distribute any remainder across middle blocks so every block is >= 3 pillars
      const takeExtra = extra > 0 && (b === 1 || b >= numBlocks - extra) ? 1 : 0;
      const bSize = baseBlock + takeExtra;
      extra -= takeExtra;
      const move = varietyMoves[b % varietyMoves.length];
      for (let k = 0; k < bSize && vRank > thresholds.energyMaxRank; k++) {
        varietyAssignments.set(vRank, move);
        vRank -= 1;
      }
    }
    while (vRank > thresholds.energyMaxRank) {
      varietyAssignments.set(vRank, varietyMoves[(numBlocks - 1) % varietyMoves.length]);
      vRank -= 1;
    }
  }

  // Act 3 (energy): keep one calm continuous Glide style across >= 3 pillars (for N=30: #10-#6, 5p ~16s)
  // rather than rapid 1-2 pillar switches.
  const energyAssignments = new Map<number, DirectorMoveId>();
  const energyCount = Math.max(0, thresholds.energyMaxRank - thresholds.heroMaxRank);
  if (energyCount > 0) {
    const useSplit = energyCount >= 6;
    const half = useSplit ? Math.floor(energyCount / 2) : energyCount;
    let eRank = thresholds.energyMaxRank;
    for (let k = 0; k < energyCount && eRank > thresholds.heroMaxRank; k++) {
      energyAssignments.set(eRank, useSplit && k >= half ? 'flyThrough' : 'droneChase');
      eRank -= 1;
    }
  }

  // Scale factor keeping all motion gentle at 0.7x default intensity
  const effScale = intensity;

  for (let idx = 0; idx < n; idx++) {
    const rank = n - idx;
    const rankWeight = n > 1 ? idx / (n - 1) : 1;

    let act: DirectorActId;
    let move: DirectorMoveId;
    let speedMul = 1.0;
    let baseDur = 3.6;

    if (rank === 1) {
      act = 'finale';
      move = 'wormsEyeCrane';
      speedMul = 0.75;
      baseDur = 11.0;
    } else if (rank <= thresholds.heroMaxRank) {
      act = 'hero';
      move = 'heroDolly';
      speedMul = 0.85;
      baseDur = 6.0; // >= 5s so hero dolly-in <= 25% width growth is ultra-gentle
    } else if (rank <= thresholds.energyMaxRank) {
      act = 'energy';
      move = energyAssignments.get(rank) ?? 'droneChase';
      speedMul = 1.12;
      baseDur = 3.6 / 1.12; // ~3.21s/pillar (5p = ~16.1s)
    } else if (rank <= thresholds.varietyMaxRank) {
      act = 'variety';
      move = varietyAssignments.get(rank) ?? 'pushIn';
      speedMul = 1.0;
      const vSpan = Math.max(1, thresholds.varietyMaxRank - thresholds.energyMaxRank);
      const vProg = clamp((thresholds.varietyMaxRank - rank) / Math.max(1, vSpan - 1), 0, 1);
      baseDur = lerp(3.75, 4.0, vProg);
    } else {
      act = 'opening';
      move = 'classicTracking';
      speedMul = 1.0;
      baseDur = 3.55;
    }

    const explicitDur = items?.[idx]?.durationSec;
    const durationSec =
      typeof explicitDur === 'number' && Number.isFinite(explicitDur) && explicitDur > 0
        ? Math.max(1.2, explicitDur * invUserSpeed)
        : Math.max(1.5, baseDur * invUserSpeed);

    // STRICT GENTLE BOUNDS:
    // Distance variation <= ±10% ([0.90, 1.10])
    // Height variation   <= ±8%  ([0.92, 1.08])
    const distWave = Math.sin(rankWeight * Math.PI * 2.5 + 0.3) * 0.035 * effScale;
    const rankCloserBias = lerp(0.03, -0.04, Math.pow(rankWeight, 1.1)) * effScale;
    const distanceMul = clamp(1.0 + distWave + rankCloserBias, 0.90, 1.10);

    const heightWave = Math.sin(rankWeight * Math.PI * 2.2 + 0.9) * 0.025 * effScale;
    const rankLowerBias = lerp(0.02, -0.03, Math.pow(rankWeight, 1.05)) * effScale;
    const heightMul = clamp(1.0 + heightWave + rankLowerBias, 0.92, 1.08);

    // Style-only offsets (all clamped inside ±10% distance / ±8% height and zero FOV change / zero roll)
    let yawStartDeg = -1.2 * effScale;
    let yawEndDeg = 1.2 * effScale;
    let holdStartDistMul = clamp(distanceMul * (1 + 0.015 * effScale), 0.90, 1.10);
    let holdEndDistMul = clamp(distanceMul * (1 - 0.015 * effScale), 0.90, 1.10);
    let holdStartHeightMul = heightMul;
    let holdEndHeightMul = heightMul;
    let lookBiasY = 0;

    switch (move) {
      case 'classicTracking':
        yawStartDeg = -1.0 * effScale;
        yawEndDeg = 1.0 * effScale;
        holdStartDistMul = clamp(distanceMul + 0.01 * effScale, 0.90, 1.10);
        holdEndDistMul = clamp(distanceMul - 0.01 * effScale, 0.90, 1.10);
        break;
      case 'pushIn':
        // Regular shot growth <= 15%: max ratio 1.05/0.94 = 11.7% (well under 15%)
        yawStartDeg = -1.2 * effScale;
        yawEndDeg = 1.0 * effScale;
        holdStartDistMul = clamp(distanceMul + 0.045 * effScale, 0.92, 1.10);
        holdEndDistMul = clamp(distanceMul - 0.045 * effScale, 0.90, 1.08);
        break;
      case 'orbit': {
        const orbitDir = rank % 2 === 0 ? 1 : -1;
        yawStartDeg = -6.0 * orbitDir * effScale;
        yawEndDeg = 5.5 * orbitDir * effScale;
        holdStartDistMul = clamp(distanceMul + 0.015 * effScale, 0.90, 1.10);
        holdEndDistMul = clamp(distanceMul - 0.01 * effScale, 0.90, 1.10);
        holdStartHeightMul = clamp(heightMul + 0.015 * effScale, 0.92, 1.08);
        holdEndHeightMul = clamp(heightMul - 0.015 * effScale, 0.92, 1.08);
        break;
      }
      case 'craneRise':
        yawStartDeg = -1.5 * effScale;
        yawEndDeg = 1.5 * effScale;
        holdStartHeightMul = clamp(heightMul - 0.045 * effScale, 0.92, 1.08);
        holdEndHeightMul = clamp(heightMul + 0.045 * effScale, 0.92, 1.08);
        holdStartDistMul = clamp(distanceMul - 0.01 * effScale, 0.90, 1.10);
        holdEndDistMul = clamp(distanceMul + 0.02 * effScale, 0.90, 1.10);
        lookBiasY = 0.015 * effScale;
        break;
      case 'droneChase':
        yawStartDeg = -4.2 * effScale;
        yawEndDeg = 3.8 * effScale;
        holdStartDistMul = clamp(distanceMul + 0.03 * effScale, 0.90, 1.10);
        holdEndDistMul = clamp(distanceMul - 0.03 * effScale, 0.90, 1.10);
        holdStartHeightMul = clamp(heightMul + 0.025 * effScale, 0.92, 1.08);
        holdEndHeightMul = clamp(heightMul - 0.025 * effScale, 0.92, 1.08);
        break;
      case 'flyThrough':
        yawStartDeg = 4.5 * effScale;
        yawEndDeg = -4.0 * effScale;
        holdStartDistMul = clamp(distanceMul + 0.035 * effScale, 0.90, 1.10);
        holdEndDistMul = clamp(distanceMul - 0.03 * effScale, 0.90, 1.10);
        holdStartHeightMul = clamp(heightMul + 0.025 * effScale, 0.92, 1.08);
        holdEndHeightMul = clamp(heightMul - 0.02 * effScale, 0.92, 1.08);
        break;
      case 'heroDolly': {
        // Hero shots (ranks 5..2): up to 25% width growth spread over >= 5s (6.0s!).
        // Ratio 1.08 / 0.90 = 1.20 (20% max growth over 6.0s, well inside 25% AND ±10% distance!)
        const heroProg = clamp(
          (thresholds.heroMaxRank - rank) / Math.max(1, thresholds.heroMaxRank - 2),
          0,
          1
        );
        yawStartDeg = lerp(-2.4, -1.4, heroProg) * effScale;
        yawEndDeg = lerp(2.0, 1.2, heroProg) * effScale;
        holdStartDistMul = clamp(1.0 + 0.065 * effScale, 0.95, 1.09);
        holdEndDistMul = clamp(1.0 - 0.065 * effScale, 0.91, 1.02);
        holdStartHeightMul = clamp(heightMul + 0.01 * effScale, 0.92, 1.08);
        holdEndHeightMul = clamp(heightMul - 0.025 * effScale, 0.92, 1.08);
        lookBiasY = 0.02 * effScale;
        break;
      }
      case 'wormsEyeCrane':
        // Finale #1 (11.0s): calm low angle rising smoothly within ±8% height & ±10% distance
        yawStartDeg = -2.6 * effScale;
        yawEndDeg = 2.4 * effScale;
        holdStartDistMul = clamp(0.96 + (1 - effScale) * 0.02, 0.94, 1.02);
        holdEndDistMul = clamp(1.02 - (1 - effScale) * 0.01, 1.0, 1.05);
        holdStartHeightMul = 0.94;
        holdEndHeightMul = 1.06;
        lookBiasY = 0.02 * effScale;
        break;
    }

    // Final safety guarantee: enforce exact regular (<=15%) and hero (<=25%) push-in width ratio
    const maxWidthGrowth = act === 'hero' || act === 'finale' ? 1.22 : 1.13;
    if (holdStartDistMul / Math.max(0.5, holdEndDistMul) > maxWidthGrowth) {
      const mid = (holdStartDistMul + holdEndDistMul) * 0.5;
      const halfSpan = ((maxWidthGrowth - 1) / (maxWidthGrowth + 1)) * mid;
      holdStartDistMul = clamp(mid + halfSpan, 0.90, 1.10);
      holdEndDistMul = clamp(mid - halfSpan, 0.90, 1.10);
    }

    pillars.push({
      itemIdx: idx,
      rank,
      act,
      move,
      label: DIRECTOR_MOVES[move].label,
      speedMul,
      durationSec,
      rankWeight,
      distanceMul,
      heightMul,
      fovDeltaDeg: 0, // strictly fixed FOV
      maxRollRad: 0, // calm default: roll off
      yawStartDeg,
      yawEndDeg,
      holdStartDistMul,
      holdEndDistMul,
      holdStartHeightMul,
      holdEndHeightMul,
      lookBiasY,
    });
  }

  // Group contiguous pillars with the same move into clean segments for timeline display
  const segments: DirectorSegmentSummary[] = [];
  let cursorTime = 0;
  for (const p of pillars) {
    const meta = DIRECTOR_MOVES[p.move];
    const lastSeg = segments[segments.length - 1];
    if (lastSeg && lastSeg.move === p.move && lastSeg.act === p.act) {
      lastSeg.rankTo = p.rank;
      lastSeg.pillarCount += 1;
      lastSeg.durationSec += p.durationSec;
      lastSeg.endTime += p.durationSec;
    } else {
      segments.push({
        move: p.move,
        label: meta.label,
        shortLabel: meta.shortLabel,
        color: meta.color,
        act: p.act,
        rankFrom: p.rank,
        rankTo: p.rank,
        pillarCount: 1,
        startTime: cursorTime,
        endTime: cursorTime + p.durationSec,
        durationSec: p.durationSec,
        speedMul: p.speedMul,
      });
    }
    cursorTime += p.durationSec;
  }

  // Closing pull-back duration >= 5.0s using the same slow easing
  const pullbackDurationSec = Math.max(5.5, 6.2 * invUserSpeed);

  return {
    totalPillars: n,
    intensity,
    pillars,
    segments,
    pullbackDurationSec,
  };
}

/**
 * Aligns segment start/end times to an actual TimelineInfo (accounting for intro/scale opening).
 */
export function alignDirectorSegmentsToTimeline(
  plan: CameraDirectorPlan,
  tl: TimelineInfo
): DirectorSegmentSummary[] {
  const out: DirectorSegmentSummary[] = [];
  let pillarIdx = 0;
  for (const seg of plan.segments) {
    const firstIdx = pillarIdx;
    const lastIdx = Math.min(tl.slotStarts.length - 1, pillarIdx + seg.pillarCount - 1);
    const startTime = tl.slotStarts[firstIdx] ?? tl.pillarStart;
    const endTime =
      lastIdx >= 0 && lastIdx < tl.slotStarts.length
        ? tl.slotStarts[lastIdx] + tl.slotDurs[lastIdx]
        : startTime + seg.durationSec;
    out.push({
      ...seg,
      startTime,
      endTime,
      durationSec: Math.max(0.1, endTime - startTime),
    });
    pillarIdx += seg.pillarCount;
  }
  return out;
}

export interface DirectorEvaluatedPose {
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
  roll: number;
  activeIdx: number;
  move: DirectorMoveId;
}

interface OffsetVector {
  distMul: number;
  heightMul: number;
  yawDeg: number;
  lookBiasY: number;
}

function getPillarOffsetAtHoldU(p: DirectorPillarPlan, holdU: number): OffsetVector {
  const h = smootherstep(0, 1, clamp(holdU, 0, 1));
  return {
    distMul: clamp(lerp(p.holdStartDistMul, p.holdEndDistMul, h), 0.90, 1.10),
    heightMul: clamp(lerp(p.holdStartHeightMul, p.holdEndHeightMul, h), 0.92, 1.08),
    yawDeg: lerp(p.yawStartDeg, p.yawEndDeg, h),
    lookBiasY: p.lookBiasY,
  };
}

/**
 * Evaluates style-driven offset at exact time `t` by blending adjacent style segments
 * over AT LEAST 3.0 seconds using smootherstep. Never snaps or resets at style boundaries.
 */
function sampleBlendedOffsetsAtTime(
  t: number,
  plan: CameraDirectorPlan,
  tl: TimelineInfo,
  pillarIdx: number,
  holdU: number
): OffsetVector {
  const curP = plan.pillars[pillarIdx];
  const base = getPillarOffsetAtHoldU(curP, holdU);
  const segments = plan.segments;
  if (segments.length <= 1) return base;

  // Blend smoothly over >= 3.0 seconds across every style boundary
  const BLEND_HALF_WIN = 1.6; // total blend span = 3.2s (>= 3.0s)
  let blended = { ...base };

  for (let s = 1; s < segments.length; s++) {
    const boundaryTime = segments[s].startTime;
    const distFromBoundary = Math.abs(t - boundaryTime);
    if (distFromBoundary > BLEND_HALF_WIN) continue;

    // Find representative pillar on each side of the boundary
    const leftEndRank = segments[s - 1].rankTo;
    const rightStartRank = segments[s].rankFrom;
    const leftIdx = clamp(plan.totalPillars - leftEndRank, 0, plan.totalPillars - 1);
    const rightIdx = clamp(plan.totalPillars - rightStartRank, 0, plan.totalPillars - 1);
    const leftOff = getPillarOffsetAtHoldU(plan.pillars[leftIdx], 1);
    const rightOff = getPillarOffsetAtHoldU(plan.pillars[rightIdx], 0);
    const w = smootherstep(boundaryTime - BLEND_HALF_WIN, boundaryTime + BLEND_HALF_WIN, t);
    const target: OffsetVector = {
      distMul: clamp(lerp(leftOff.distMul, rightOff.distMul, w), 0.90, 1.10),
      heightMul: clamp(lerp(leftOff.heightMul, rightOff.heightMul, w), 0.92, 1.08),
      yawDeg: lerp(leftOff.yawDeg, rightOff.yawDeg, w),
      lookBiasY: lerp(leftOff.lookBiasY, rightOff.lookBiasY, w),
    };
    const envelope = Math.pow(Math.cos((distFromBoundary / BLEND_HALF_WIN) * (Math.PI * 0.5)), 2);
    blended = {
      distMul: clamp(lerp(blended.distMul, target.distMul, envelope * 0.85), 0.90, 1.10),
      heightMul: clamp(lerp(blended.heightMul, target.heightMul, envelope * 0.85), 0.92, 1.08),
      yawDeg: lerp(blended.yawDeg, target.yawDeg, envelope * 0.85),
      lookBiasY: lerp(blended.lookBiasY, target.lookBiasY, envelope * 0.85),
    };
  }

  // Keep calm consistency with explicit timeline slots
  void tl;
  return blended;
}

function buildOffsetPoseForPillar(
  base: CameraPose,
  placement: PillarPlacement,
  pillarHeight: number,
  distMul: number,
  heightMul: number,
  yawOffsetDeg: number,
  lookBiasY: number
): CameraPose {
  const boost = placement.scaleBoost ?? 1;
  const effH = pillarHeight * boost;
  const dx = base.pos[0] - placement.x;
  const dz = base.pos[2] - placement.z;
  const baseHorizDist = Math.max(4.5, Math.hypot(dx, dz));
  const baseYaw = Math.atan2(dx, dz);
  const yawRad = baseYaw + (yawOffsetDeg * Math.PI) / 180;
  const horizDist = Math.max(4.5, baseHorizDist * clamp(distMul, 0.90, 1.10));

  const camY = Math.max(
    1.5,
    Math.min(Math.max(4.0, effH * 1.45, base.pos[1] * 1.08), base.pos[1] * clamp(heightMul, 0.92, 1.08))
  );
  const lookY = Math.max(1.2, base.look[1] + effH * lookBiasY);

  return {
    pos: [
      placement.x + Math.sin(yawRad) * horizDist,
      camY,
      placement.z + Math.cos(yawRad) * horizDist,
    ],
    look: [placement.x, lookY, placement.z],
  };
}

/**
 * Computes C^1 continuous Catmull-Rom / non-uniform Hermite tangents for a knot array.
 * Guarantees continuous velocity through every single keyframe and style boundary.
 */
function computeSmoothHermiteTangents(
  times: number[],
  points: Array<[number, number, number]>
): Array<[number, number, number]> {
  const n = points.length;
  const tans: Array<[number, number, number]> = new Array(n);
  if (n <= 1) {
    if (n === 1) tans[0] = [0, 0, 0];
    return tans;
  }

  for (let i = 0; i < n; i++) {
    if (i === 0 || i === n - 1) {
      tans[i] = [0, 0, 0]; // ease cleanly in from rest and out to rest
      continue;
    }
    const dtPrev = Math.max(0.05, times[i] - times[i - 1]);
    const dtNext = Math.max(0.05, times[i + 1] - times[i]);
    const tan: [number, number, number] = [0, 0, 0];
    for (let a = 0; a < 3; a++) {
      const mPrev = (points[i][a] - points[i - 1][a]) / dtPrev;
      const mNext = (points[i + 1][a] - points[i][a]) / dtNext;
      // Fritsch-Carlson monotone harmonic-damped average: strict C^1 velocity continuity with zero overshoot
      if (mPrev * mNext <= 0) {
        tan[a] = 0;
      } else {
        const w1 = dtNext;
        const w2 = dtPrev;
        const avg = (w1 * mPrev + w2 * mNext) / (w1 + w2);
        const cap = 1.5 * Math.min(Math.abs(mPrev), Math.abs(mNext));
        tan[a] = clamp(avg, -cap, cap);
      }
    }
    tans[i] = tan;
  }
  return tans;
}

/**
 * Precomputes ONE continuous C^1 cubic Hermite camera spline (pos + look) covering the entire video.
 * Preview and export both sample this single precomputed spline.
 */
export function buildDirectorCompiledSpline(
  plan: CameraDirectorPlan,
  tl: TimelineInfo,
  basePillarPoses: CameraPose[],
  placements: PillarPlacement[],
  targetHeights: number[],
  fixedFov: number,
  overviewPose: CameraPose,
  isBoldTiles: boolean,
  layout: string,
  rowSplitMode: RowSplitMode = 'split'
): DirectorCompiledSpline {
  const n = plan.pillars.length;
  const knots: DirectorSplineKnot[] = [];

  if (n === 0) {
    knots.push({
      time: 0,
      pos: [...overviewPose.pos],
      look: [...overviewPose.look],
      activeIdx: 0,
      move: 'classicTracking',
    });
    return { knots, posTan: [[0, 0, 0]], lookTan: [[0, 0, 0]], fixedFov };
  }

  for (let i = 0; i < n; i++) {
    const pPlan = plan.pillars[i];
    const st = tl.slotStarts[i];
    const en = i === n - 1 ? tl.spotlightStart : tl.slotStarts[i + 1];
    const dur = Math.max(0.5, en - st);
    const nextChangesRow = isMacroRowWrapTransition(
      placements,
      i,
      rowSplitMode,
      layout as CameraLayout
    );
    const prevChangedRow = isMacroRowWrapTransition(
      placements,
      i - 1,
      rowSplitMode,
      layout as CameraLayout
    );
    const holdStart = prevChangedRow ? st + dur * 0.22 : st;
    const holdEnd = i === n - 1 ? st + dur * 0.96 : nextChangesRow ? st + dur * 0.50 : st + dur * 0.68;

    // 1. Entry knot of pillar i hold
    const offStart = sampleBlendedOffsetsAtTime(holdStart, plan, tl, i, 0);
    const poseStart = buildOffsetPoseForPillar(
      basePillarPoses[i],
      placements[i],
      targetHeights[i] ?? 5,
      offStart.distMul,
      offStart.heightMul,
      offStart.yawDeg,
      offStart.lookBiasY
    );
    knots.push({
      time: holdStart,
      pos: poseStart.pos,
      look: poseStart.look,
      activeIdx: i,
      move: pPlan.move,
    });

    // 2. Exit knot of pillar i hold (gentle drift / push-in within bounds)
    const offEnd = sampleBlendedOffsetsAtTime(holdEnd, plan, tl, i, 1);
    const poseEnd = buildOffsetPoseForPillar(
      basePillarPoses[i],
      placements[i],
      targetHeights[i] ?? 5,
      offEnd.distMul,
      offEnd.heightMul,
      offEnd.yawDeg,
      offEnd.lookBiasY
    );
    knots.push({
      time: holdEnd,
      pos: poseEnd.pos,
      look: poseEnd.look,
      activeIdx: i,
      move: pPlan.move,
    });

    // 3. Row-wrap clearance arc knot (only for macro row transitions in split/legacy multi-row layouts)
    if (nextChangesRow) {
      const nextSt = tl.slotStarts[i + 1];
      const nextDur = Math.max(0.5, (i + 1 === n - 1 ? tl.spotlightStart : tl.slotStarts[i + 2]) - nextSt);
      const nextHoldStart = nextSt + nextDur * 0.22;
      const nextOff = sampleBlendedOffsetsAtTime(nextHoldStart, plan, tl, i + 1, 0);
      const nextPose = buildOffsetPoseForPillar(
        basePillarPoses[i + 1],
        placements[i + 1],
        targetHeights[i + 1] ?? 5,
        nextOff.distMul,
        nextOff.heightMul,
        nextOff.yawDeg,
        nextOff.lookBiasY
      );
      const isSameDirReset = placements[i].dir === placements[i + 1].dir;
      const outerDir = placements[i].dir ?? -1;
      const midT = (holdEnd + nextHoldStart) * 0.5;
      knots.push({
        time: midT,
        pos: [
          (poseEnd.pos[0] + nextPose.pos[0]) * 0.5 + (isSameDirReset ? 0 : outerDir * (isBoldTiles ? 5.2 : 2.8)),
          Math.max(poseEnd.pos[1], nextPose.pos[1]) + (isSameDirReset ? 2.4 : 0.6),
          isSameDirReset
            ? Math.max(poseEnd.pos[2], nextPose.pos[2]) + 5.5
            : (poseEnd.pos[2] + nextPose.pos[2]) * 0.5,
        ],
        look: [
          (poseEnd.look[0] + nextPose.look[0]) * 0.5,
          (poseEnd.look[1] + nextPose.look[1]) * 0.5,
          (poseEnd.look[2] + nextPose.look[2]) * 0.5,
        ],
        activeIdx: i + 1,
        move: plan.pillars[i + 1].move,
      });
    }
  }

  // 4. Slow closing pull-back (>= 5.0s) settling onto clean wide overview
  const pullDur = Math.max(5.5, Math.min(tl.spotlightDur, plan.pullbackDurationSec));
  const pullEnd = Math.min(tl.outroStart, tl.spotlightStart + Math.max(5.0, pullDur * 0.85));
  const prevPullKnot = knots[knots.length - 1];
  if (pullEnd > prevPullKnot.time + 1.2) {
    const midPullT = (prevPullKnot.time + pullEnd) * 0.5;
    const pLast = placements[n - 1];
    const rPrev = Math.hypot(prevPullKnot.pos[0] - pLast.x, prevPullKnot.pos[2] - pLast.z);
    const rOver = Math.hypot(overviewPose.pos[0] - pLast.x, overviewPose.pos[2] - pLast.z);
    const minMidR = lerp(rPrev, rOver, 0.5);
    let midPx = (prevPullKnot.pos[0] + overviewPose.pos[0]) * 0.5;
    const midPy = (prevPullKnot.pos[1] + overviewPose.pos[1]) * 0.5;
    let midPz = (prevPullKnot.pos[2] + overviewPose.pos[2]) * 0.5;
    const curMidR = Math.hypot(midPx - pLast.x, midPz - pLast.z);
    if (curMidR > 1e-3 && curMidR < minMidR) {
      const push = minMidR / curMidR;
      midPx = pLast.x + (midPx - pLast.x) * push;
      midPz = pLast.z + (midPz - pLast.z) * push;
    }
    knots.push({
      time: midPullT,
      pos: [midPx, midPy, midPz],
      look: [
        (prevPullKnot.look[0] + overviewPose.look[0]) * 0.5,
        (prevPullKnot.look[1] + overviewPose.look[1]) * 0.5,
        (prevPullKnot.look[2] + overviewPose.look[2]) * 0.5,
      ],
      activeIdx: n - 1,
      move: plan.pillars[n - 1].move,
    });
  }
  if (pullEnd > prevPullKnot.time + 0.5) {
    knots.push({
      time: pullEnd,
      pos: [...overviewPose.pos],
      look: [...overviewPose.look],
      activeIdx: n - 1,
      move: plan.pillars[n - 1].move,
    });
  }
  // Hold steady through outro
  const finalTime = Math.max(tl.totalDuration, pullEnd + 0.5);
  knots.push({
    time: finalTime,
    pos: [...overviewPose.pos],
    look: [...overviewPose.look],
    activeIdx: n - 1,
    move: plan.pillars[n - 1].move,
  });

  // Sort & deduplicate strictly increasing times
  const cleanKnots: DirectorSplineKnot[] = [];
  for (const k of knots) {
    if (cleanKnots.length === 0 || k.time > cleanKnots[cleanKnots.length - 1].time + 0.04) {
      cleanKnots.push(k);
    }
  }

  const times = cleanKnots.map((k) => k.time);
  const posTan = computeSmoothHermiteTangents(
    times,
    cleanKnots.map((k) => k.pos)
  );
  const lookTan = computeSmoothHermiteTangents(
    times,
    cleanKnots.map((k) => k.look)
  );

  return { knots: cleanKnots, posTan, lookTan, fixedFov };
}

function evalHermite(
  p0: number,
  p1: number,
  m0: number,
  m1: number,
  dt: number,
  u: number
): number {
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return h00 * p0 + h10 * dt * m0 + h01 * p1 + h11 * dt * m1;
}

/**
 * Samples the precomputed C^1 continuous cubic Hermite spline at time `t`.
 * Zero velocity jumps across every knot and style boundary, fixed FOV, zero roll.
 */
export function sampleDirectorCompiledSpline(
  spline: DirectorCompiledSpline,
  t: number
): DirectorEvaluatedPose {
  const ks = spline.knots;
  if (ks.length === 0) {
    return { pos: [0, 8, 25], look: [0, 5, 0], fov: spline.fixedFov, roll: 0, activeIdx: 0, move: 'classicTracking' };
  }
  if (t <= ks[0].time) {
    return {
      pos: [...ks[0].pos],
      look: [...ks[0].look],
      fov: spline.fixedFov,
      roll: 0,
      activeIdx: ks[0].activeIdx,
      move: ks[0].move,
    };
  }
  const last = ks.length - 1;
  if (t >= ks[last].time) {
    return {
      pos: [...ks[last].pos],
      look: [...ks[last].look],
      fov: spline.fixedFov,
      roll: 0,
      activeIdx: ks[last].activeIdx,
      move: ks[last].move,
    };
  }

  let lo = 0;
  let hi = last - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (ks[mid].time <= t && t <= ks[mid + 1].time) {
      lo = mid;
      break;
    } else if (ks[mid].time < t) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  const i = clamp(lo, 0, last - 1);
  const k0 = ks[i];
  const k1 = ks[i + 1];
  const dt = Math.max(1e-4, k1.time - k0.time);
  const u = clamp((t - k0.time) / dt, 0, 1);

  return {
    pos: [
      evalHermite(k0.pos[0], k1.pos[0], spline.posTan[i][0], spline.posTan[i + 1][0], dt, u),
      evalHermite(k0.pos[1], k1.pos[1], spline.posTan[i][1], spline.posTan[i + 1][1], dt, u),
      evalHermite(k0.pos[2], k1.pos[2], spline.posTan[i][2], spline.posTan[i + 1][2], dt, u),
    ],
    look: [
      evalHermite(k0.look[0], k1.look[0], spline.lookTan[i][0], spline.lookTan[i + 1][0], dt, u),
      evalHermite(k0.look[1], k1.look[1], spline.lookTan[i][1], spline.lookTan[i + 1][1], dt, u),
      evalHermite(k0.look[2], k1.look[2], spline.lookTan[i][2], spline.lookTan[i + 1][2], dt, u),
    ],
    fov: spline.fixedFov,
    roll: 0,
    activeIdx: u < 0.5 ? k0.activeIdx : k1.activeIdx,
    move: u < 0.5 ? k0.move : k1.move,
  };
}

/**
 * Formats a clean human-readable summary of a CameraDirectorPlan (useful for diagnostics & tests).
 */
export function formatCameraDirectorPlan(plan: CameraDirectorPlan): string {
  const lines = [
    `Camera Director Plan (N=${plan.totalPillars}, intensity=${plan.intensity.toFixed(2)}x, closing pull-back=${plan.pullbackDurationSec.toFixed(1)}s):`,
  ];
  for (const s of plan.segments) {
    const rankLabel = s.rankFrom === s.rankTo ? `#${s.rankFrom}` : `#${s.rankFrom}–#${s.rankTo}`;
    lines.push(
      `  ${rankLabel.padEnd(8)} (${String(s.pillarCount).padStart(2)}p) | ${s.label.padEnd(24)} | ${s.speedMul.toFixed(2)}x | ${s.startTime.toFixed(1)}s–${s.endTime.toFixed(1)}s (${s.durationSec.toFixed(1)}s)`
    );
  }
  return lines.join('\n');
}
