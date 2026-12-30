import type {
  PillarEntranceApplyTo,
  PillarEntranceEasing,
  PillarEntranceMode,
  PillarEntranceSlideDir,
  VideoTemplateConfig,
} from '../types/template';

export const DEFAULT_PILLAR_ENTRANCE_MODE: PillarEntranceMode = 'growFromGround';
export const DEFAULT_PILLAR_ENTRANCE_APPLY_TO: PillarEntranceApplyTo = 'all';
export const DEFAULT_PILLAR_ENTRANCE_RANK_MIN = 1;
export const DEFAULT_PILLAR_ENTRANCE_RANK_MAX = 10;
export const DEFAULT_PILLAR_ENTRANCE_DURATION_SEC = 1.2;
export const DEFAULT_PILLAR_ENTRANCE_EASING: 'easeOut' | 'easeInOut' | 'linear' = 'easeOut';
export const DEFAULT_PILLAR_ENTRANCE_TRIGGER_LEAD_SEC = 1.4;
export const DEFAULT_PILLAR_ENTRANCE_STAGGER_SEC = 0.15;
/** Undefined means auto: max(labelStackHeight + 0.1 * W, 0.40 * finalHeight) */
export const DEFAULT_PILLAR_ENTRANCE_START_HEIGHT_PCT: number | undefined = undefined;
export const DEFAULT_PILLAR_ENTRANCE_SLIDE_DIR: PillarEntranceSlideDir = 'left';
export const DEFAULT_PILLAR_ENTRANCE_SHAKE_ENABLED = false;
export const DEFAULT_PILLAR_ENTRANCE_SHAKE_AMOUNT_DEG = 0;
export const DEFAULT_PILLAR_ENTRANCE_BOUNCE_ENABLED = true;

export const ENTRANCE_DUST_DURATION_SEC = 0.85;

export type PillarEntranceGroup = 'premium' | 'classic';

export interface PillarEntranceModeDef {
  id: PillarEntranceMode;
  label: string;
  subtitle: string;
  group: PillarEntranceGroup;
  defaultDuration: number;
  defaultEasing: PillarEntranceEasing;
  hasBounce?: boolean;
  isDefault?: boolean;
}

export const PILLAR_ENTRANCE_MODES: readonly PillarEntranceModeDef[] = [
  // Premium modes (critically damped, zero bounce/stretch)
  {
    id: 'growFromGround',
    label: 'Rise from Ground',
    subtitle: 'Full-size monolith rises cleanly out of the floor with heavy ease-out',
    group: 'premium',
    defaultDuration: 1.35,
    defaultEasing: 'easeOut',
    isDefault: true,
  },
  {
    id: 'hydraulicRise' as PillarEntranceMode,
    label: 'Hydraulic Rise',
    subtitle: 'Short slow-in lift, strong ease-out, and a tiny heavy settle at lock-in',
    group: 'premium',
    defaultDuration: 1.45,
    defaultEasing: 'easeOut',
  },
  {
    id: 'lightSweepReveal' as PillarEntranceMode,
    label: 'Light Sweep Reveal',
    subtitle: 'Rises cleanly while a soft specular light sheen sweeps once up the face',
    group: 'premium',
    defaultDuration: 1.35,
    defaultEasing: 'easeOut',
  },
  {
    id: 'growUntilCamera',
    label: 'Grow Until Camera Arrives',
    subtitle: 'Every pillar rises smoothly from below ground and settles upon camera arrival',
    group: 'premium',
    defaultDuration: 1.2,
    defaultEasing: 'easeOut',
  },
  // Classic restored modes
  {
    id: 'growFromSetHeight',
    label: 'Grow from Set Height',
    subtitle: 'Starts at a configurable height fraction and grows smoothly to final height',
    group: 'classic',
    defaultDuration: 1.2,
    defaultEasing: 'easeOut',
  },
  {
    id: 'riseFromUnderground',
    label: 'Rise from Underground',
    subtitle: 'Slides upward out of a ground aperture with base dust puff',
    group: 'classic',
    defaultDuration: 1.2,
    defaultEasing: 'easeOut',
  },
  {
    id: 'slideIn',
    label: 'Slide In',
    subtitle: 'Glides smoothly into rank slot from the left, right, or back',
    group: 'classic',
    defaultDuration: 1.1,
    defaultEasing: 'easeOut',
  },
  {
    id: 'dropFromAbove',
    label: 'Drop from Above',
    subtitle: 'Drops down from above onto the floor with optional impact bounce and dust',
    group: 'classic',
    defaultDuration: 1.1,
    defaultEasing: 'easeOut',
    hasBounce: true,
  },
  {
    id: 'scalePop',
    label: 'Scale Pop',
    subtitle: 'Pops up from the ground with optional spring overshoot',
    group: 'classic',
    defaultDuration: 0.95,
    defaultEasing: 'easeOut',
    hasBounce: true,
  },
  {
    id: 'tileBuild',
    label: 'Tile Build',
    subtitle: 'Builds upward row by row from ground level',
    group: 'classic',
    defaultDuration: 1.2,
    defaultEasing: 'easeOut',
  },
  {
    id: 'countUpSync',
    label: 'Count-up Sync',
    subtitle: 'Synchronizes pillar growth and value count-up to final height',
    group: 'classic',
    defaultDuration: 1.3,
    defaultEasing: 'easeOut',
  },
  {
    id: 'preRendered',
    label: 'Pre-Rendered',
    subtitle: 'All pillars stand at full height immediately with zero rise animation',
    group: 'classic',
    defaultDuration: 1.2,
    defaultEasing: 'easeOut',
  },
];

export const PILLAR_ENTRANCE_MODE_MAP: Record<string, PillarEntranceModeDef> = Object.fromEntries(
  PILLAR_ENTRANCE_MODES.map((m) => [m.id, m])
);

export interface PillarEntranceEasingDef {
  id: 'easeOut' | 'easeInOut' | 'linear';
  label: string;
}

export const PILLAR_ENTRANCE_EASINGS: readonly PillarEntranceEasingDef[] = [
  { id: 'easeOut', label: 'Ease-out' },
  { id: 'easeInOut', label: 'Ease-in-out' },
  { id: 'linear', label: 'Linear' },
];

export interface ResolvedPillarEntranceSettings {
  mode: PillarEntranceMode;
  applyTo: PillarEntranceApplyTo;
  rankMin: number;
  rankMax: number;
  duration: number;
  easing: 'easeOut' | 'easeInOut' | 'linear';
  triggerLeadSec: number;
  staggerSec: number;
  /** undefined = Auto formula (used by growFromSetHeight) */
  startHeightPct: number | undefined;
  slideDir: PillarEntranceSlideDir;
  shakeEnabled: boolean;
  shakeAmountDeg: number;
  bounceEnabled: boolean;
  impactDustEnabled: boolean;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

const VALID_MODES = new Set<string>(PILLAR_ENTRANCE_MODES.map((m) => m.id));
const VALID_APPLY_TO = new Set<PillarEntranceApplyTo>(['all', 'top5', 'range']);
const VALID_EASINGS = new Set<'easeOut' | 'easeInOut' | 'linear'>([
  'easeOut',
  'easeInOut',
  'linear',
]);
const VALID_SLIDE_DIRS = new Set<PillarEntranceSlideDir>(['left', 'right', 'back']);

export function resolvePillarEntranceSettings(
  cfg: Partial<VideoTemplateConfig>
): ResolvedPillarEntranceSettings {
  const rawMode = cfg.pillarEntranceMode as string | undefined;
  const mode: PillarEntranceMode = (
    rawMode && VALID_MODES.has(rawMode) ? rawMode : DEFAULT_PILLAR_ENTRANCE_MODE
  ) as PillarEntranceMode;

  const applyTo: PillarEntranceApplyTo =
    cfg.pillarEntranceApplyTo && VALID_APPLY_TO.has(cfg.pillarEntranceApplyTo)
      ? cfg.pillarEntranceApplyTo
      : DEFAULT_PILLAR_ENTRANCE_APPLY_TO;

  const rawMin =
    typeof cfg.pillarEntranceRankMin === 'number' && Number.isFinite(cfg.pillarEntranceRankMin)
      ? Math.max(1, Math.round(cfg.pillarEntranceRankMin))
      : DEFAULT_PILLAR_ENTRANCE_RANK_MIN;
  const rawMax =
    typeof cfg.pillarEntranceRankMax === 'number' && Number.isFinite(cfg.pillarEntranceRankMax)
      ? Math.max(1, Math.round(cfg.pillarEntranceRankMax))
      : DEFAULT_PILLAR_ENTRANCE_RANK_MAX;
  const rankMin = Math.min(rawMin, rawMax);
  const rankMax = Math.max(rawMin, rawMax);

  const duration =
    typeof cfg.pillarEntranceDuration === 'number' && Number.isFinite(cfg.pillarEntranceDuration)
      ? clamp(cfg.pillarEntranceDuration, 0.4, 3.0)
      : DEFAULT_PILLAR_ENTRANCE_DURATION_SEC;

  const rawEasing = cfg.pillarEntranceEasing;
  const easing: 'easeOut' | 'easeInOut' | 'linear' =
    rawEasing && VALID_EASINGS.has(rawEasing as 'easeOut' | 'easeInOut' | 'linear')
      ? (rawEasing as 'easeOut' | 'easeInOut' | 'linear')
      : DEFAULT_PILLAR_ENTRANCE_EASING;

  const triggerLeadSec =
    typeof cfg.pillarEntranceTriggerLeadSec === 'number' &&
    Number.isFinite(cfg.pillarEntranceTriggerLeadSec)
      ? clamp(cfg.pillarEntranceTriggerLeadSec, 0, 4.0)
      : DEFAULT_PILLAR_ENTRANCE_TRIGGER_LEAD_SEC;

  const staggerSec =
    typeof cfg.pillarEntranceStaggerSec === 'number' && Number.isFinite(cfg.pillarEntranceStaggerSec)
      ? clamp(cfg.pillarEntranceStaggerSec, 0, 0.8)
      : DEFAULT_PILLAR_ENTRANCE_STAGGER_SEC;

  const startHeightPct =
    typeof cfg.pillarEntranceStartHeightPct === 'number' &&
    Number.isFinite(cfg.pillarEntranceStartHeightPct)
      ? clamp(cfg.pillarEntranceStartHeightPct, 0, 90)
      : undefined;

  const slideDir: PillarEntranceSlideDir =
    cfg.pillarEntranceSlideDir && VALID_SLIDE_DIRS.has(cfg.pillarEntranceSlideDir)
      ? cfg.pillarEntranceSlideDir
      : DEFAULT_PILLAR_ENTRANCE_SLIDE_DIR;

  const shakeEnabled = Boolean(cfg.pillarEntranceShakeEnabled);
  const shakeAmountDeg =
    typeof cfg.pillarEntranceShakeAmount === 'number' &&
    Number.isFinite(cfg.pillarEntranceShakeAmount)
      ? clamp(cfg.pillarEntranceShakeAmount, 0, 0.4)
      : DEFAULT_PILLAR_ENTRANCE_SHAKE_AMOUNT_DEG;
  const rawBounce = (cfg as Record<string, unknown>).pillarEntranceBounceEnabled;
  const isBouncyClassic = mode === 'dropFromAbove' || mode === 'scalePop';
  const bounceEnabled = isBouncyClassic
    ? typeof rawBounce === 'boolean'
      ? rawBounce
      : DEFAULT_PILLAR_ENTRANCE_BOUNCE_ENABLED
    : false;
  const impactDustEnabled = Boolean(
    (cfg as Record<string, unknown>).pillarEntranceImpactDustEnabled
  );

  return {
    mode,
    applyTo,
    rankMin,
    rankMax,
    duration,
    easing,
    triggerLeadSec,
    staggerSec,
    startHeightPct,
    slideDir,
    shakeEnabled,
    shakeAmountDeg,
    bounceEnabled,
    impactDustEnabled,
  };
}

export function getPillarRank(idx: number, totalCount: number, entryRank?: number): number {
  if (typeof entryRank === 'number' && Number.isFinite(entryRank) && entryRank > 0) {
    return Math.round(entryRank);
  }
  return Math.max(1, totalCount - idx);
}

export function isPillarTargetedForEntrance(
  idx: number,
  totalCount: number,
  settings: ResolvedPillarEntranceSettings,
  entryRank?: number
): boolean {
  if (settings.applyTo === 'all') return true;
  const rank = getPillarRank(idx, totalCount, entryRank);
  if (settings.applyTo === 'top5') return rank >= 1 && rank <= 5;
  return rank >= settings.rankMin && rank <= settings.rankMax;
}

/**
 * Computes fixed-timestep trigger times for each pillar.
 * A pillar starts animating `triggerLeadSec` before its camera slot begins.
 * Subsequent pillars stagger sequentially by at least `staggerSec`.
 */
export function computeAllPillarTriggerTimes(
  slotStarts: number[],
  settings: ResolvedPillarEntranceSettings
): number[] {
  const out: number[] = [];
  for (let i = 0; i < slotStarts.length; i++) {
    const raw = Math.max(0, slotStarts[i] - settings.triggerLeadSec);
    if (i === 0) {
      out.push(raw);
    } else {
      const minStaggered = out[i - 1] + settings.staggerSec;
      out.push(Math.max(raw, minStaggered));
    }
  }
  return out;
}

/**
 * Classic cubic ease-out curve.
 */
export function evaluateCubicEaseOut(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const inv = 1 - u;
  return 1 - inv * inv * inv;
}

/**
 * Classic cubic ease-in-out curve.
 */
export function evaluateCubicEaseInOut(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

/**
 * Evaluates a classic entrance easing curve on [0, 1].
 */
export function evaluateEntranceEasing(u: number, easing: PillarEntranceEasing): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (easing === 'linear') return u;
  if (easing === 'easeInOut') return evaluateCubicEaseInOut(u);
  return evaluateCubicEaseOut(u);
}

/**
 * Critically-damped quintic ease-out curve for premium modes: fast initial impulse, long gentle deceleration, zero overshoot.
 */
export function evaluateQuinticEaseOut(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const inv = 1 - u;
  return 1 - inv * inv * inv * inv * inv;
}

/**
 * Heavy quintic ease-in-out curve for premium modes: strictly monotonic on [0, 1] with zero overshoot.
 */
export function evaluateQuinticEaseInOut(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  return u * u * u * (u * (u * 6 - 15) + 10);
}

function evaluatePremiumEasing(u: number, easing: PillarEntranceEasing): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (easing === 'linear') return u;
  if (easing === 'easeInOut') return evaluateQuinticEaseInOut(u);
  return evaluateQuinticEaseOut(u);
}

function evaluateSpringPopCurve(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = u - 1;
  return 1 + c3 * x * x * x + c1 * x * x;
}

function evaluateHydraulicRiseCurve(
  u: number,
  totalRise: number,
  safeTarget: number,
  easing: PillarEntranceEasing
): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (easing === 'linear') return u;
  // Short slow-in spool-up [0..0.14], strong heavy ease-out [0.14..0.82],
  // then a subtle damped settle across < 1% of the pillar's height [0.82..1.0].
  const settleFrac = clamp((0.0075 * safeTarget) / Math.max(0.05, totalRise), 0.001, 0.0085);
  const t1 = 0.14;
  const t2 = 0.82;
  const h1 = 0.19;
  const h2 = 1 - settleFrac;
  if (u <= t1) {
    const s = u / t1;
    return h1 * s * s * s;
  }
  if (u <= t2) {
    const m = (u - t1) / (t2 - t1);
    return h1 + (h2 - h1) * (1 - Math.pow(1 - m, 3.4));
  }
  const r = (u - t2) / (1 - t2);
  return h2 + settleFrac * (r * r * r * (r * (r * 6 - 15) + 10));
}

/**
 * Default start height formula:
 * max(labelStackHeight + 0.1 * W, 0.40 * finalHeight), clamped <= finalHeight.
 */
export function computeDefaultEntranceStartHeight(
  targetHeight: number,
  width: number,
  labelStackHeight = 0
): number {
  const safeTarget = Math.max(0.05, Number.isFinite(targetHeight) ? targetHeight : 0.05);
  const safeWidth = Math.max(0.1, Number.isFinite(width) ? width : 1);
  const safeStack = Math.max(0, Number.isFinite(labelStackHeight) ? labelStackHeight : 0);
  return Math.min(safeTarget, Math.max(safeStack + 0.1 * safeWidth, 0.4 * safeTarget));
}

export interface PillarEntranceEvalParams {
  time: number;
  triggerTime: number;
  targetHeight: number;
  width: number;
  depth: number;
  isTargeted: boolean;
  settings: ResolvedPillarEntranceSettings;
  layoutMaxSpan?: number;
  /** Real height of the pillar's label stack (from top padding to bottom of unit line) */
  labelStackHeight?: number;
  /** Height of rooftop attachments above pillar top (flagpole, flag, rank badge) */
  rooftopHeight?: number;
  /** Camera arrival time for this pillar's slot (used by growUntilCamera) */
  arrivalTime?: number;
  /** Video timeline start time in seconds (default 0, used by growUntilCamera) */
  timelineStart?: number;
}

export interface PillarEntranceEval {
  visible: boolean;
  effectiveMode: PillarEntranceMode;
  rawProgress: number;
  easedProgress: number;
  startHeight: number;
  curHeight: number;
  scaleXZ: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  shadowScale: number;
  shadowOpacity: number;
  labelScale: number;
  counterProgressOverride: number;
  openingRingProgress: number;
  tileBuildProgress: number;
  tileBuildRows: number;
  impactDustAge: number;
  undergroundDustAge: number;
  sweepProgress: number;
  sweepStrength: number;
}

function makeStaticEval(mode: PillarEntranceMode, targetHeight: number): PillarEntranceEval {
  return {
    visible: true,
    effectiveMode: mode,
    rawProgress: 1,
    easedProgress: 1,
    startHeight: targetHeight,
    curHeight: targetHeight,
    scaleXZ: 1,
    offsetX: 0,
    offsetY: 0,
    offsetZ: 0,
    shadowScale: 1,
    shadowOpacity: 1,
    labelScale: 1,
    counterProgressOverride: 1,
    openingRingProgress: 0,
    tileBuildProgress: -1,
    tileBuildRows: 0,
    impactDustAge: -1,
    undergroundDustAge: -1,
    sweepProgress: -1,
    sweepStrength: 0,
  };
}

/**
 * Evaluates the pillar entrance motion at time `t`.
 * Every mode uses critically damped rigid slide-reveal from below ground at true scale (never stretches or bounces).
 */
export function evaluatePillarEntranceAtTime(
  params: PillarEntranceEvalParams
): PillarEntranceEval {
  const {
    time,
    triggerTime,
    targetHeight,
    width,
    depth,
    isTargeted,
    settings,
    layoutMaxSpan,
    labelStackHeight = 0,
    rooftopHeight = 0,
    arrivalTime,
    timelineStart = 0,
  } = params;

  const safeTarget = Math.max(0.05, Number.isFinite(targetHeight) ? targetHeight : 0.05);
  const extraTop = Math.max(0, Number.isFinite(rooftopHeight) ? rooftopHeight : 0);
  const totalRise = safeTarget + extraTop;
  const mode = settings.mode as string;

  if (!isTargeted || mode === 'preRendered') {
    return makeStaticEval(settings.mode, safeTarget);
  }

  // Premium: Grow Until Camera Arrives
  if (mode === 'growUntilCamera') {
    const start = Number.isFinite(timelineStart) ? timelineStart : 0;
    const arrival = Number.isFinite(arrivalTime) ? (arrivalTime as number) : triggerTime;
    const dur = Math.max(0.4, arrival - start);
    const u = clamp((time - start) / dur, 0, 1);
    const complete = u >= 1;
    const eased = complete ? 1 : evaluatePremiumEasing(u, settings.easing);
    const offsetY = complete ? 0 : -totalRise * (1 - eased);
    const bodyEmergence = complete ? 1 : clamp((safeTarget + offsetY) / safeTarget, 0, 1);
    const aoCurve = complete ? 1 : Math.pow(bodyEmergence, 0.65);
    const postArrival = time - arrival;
    const dustAge =
      settings.impactDustEnabled &&
      complete &&
      postArrival >= 0 &&
      postArrival <= ENTRANCE_DUST_DURATION_SEC
        ? postArrival / ENTRANCE_DUST_DURATION_SEC
        : -1;
    return {
      visible: u > 0,
      effectiveMode: settings.mode,
      rawProgress: u,
      easedProgress: eased,
      startHeight: safeTarget,
      curHeight: safeTarget,
      scaleXZ: 1,
      offsetX: 0,
      offsetY,
      offsetZ: 0,
      shadowScale: complete ? 1 : 0.88 + 0.12 * aoCurve,
      shadowOpacity: aoCurve,
      labelScale: 1,
      counterProgressOverride: eased,
      openingRingProgress: 0,
      tileBuildProgress: -1,
      tileBuildRows: 0,
      impactDustAge: -1,
      undergroundDustAge: dustAge,
      sweepProgress: -1,
      sweepStrength: 0,
    };
  }

  const duration = clamp(settings.duration, 0.4, 3.0);
  const dt = time - triggerTime;

  // Classic: Grow from Set Height
  if (mode === 'growFromSetHeight') {
    const startH =
      typeof settings.startHeightPct === 'number'
        ? Math.min(safeTarget, Math.max(0.05, (settings.startHeightPct / 100) * safeTarget))
        : computeDefaultEntranceStartHeight(safeTarget, width, labelStackHeight);
    if (dt < 0) {
      return {
        ...makeStaticEval(settings.mode, safeTarget),
        visible: true,
        rawProgress: 0,
        easedProgress: 0,
        startHeight: startH,
        curHeight: startH,
        shadowScale: 0.9,
        shadowOpacity: 0.75,
        counterProgressOverride: 0,
      };
    }
    const rawProgress = clamp(dt / duration, 0, 1);
    const eased = rawProgress >= 1 ? 1 : evaluateEntranceEasing(rawProgress, settings.easing);
    const curHeight = startH + (safeTarget - startH) * eased;
    return {
      ...makeStaticEval(settings.mode, safeTarget),
      visible: true,
      rawProgress,
      easedProgress: eased,
      startHeight: startH,
      curHeight,
      shadowScale: 0.9 + 0.1 * eased,
      shadowOpacity: 0.75 + 0.25 * eased,
      counterProgressOverride: eased,
    };
  }

  // Classic: Rise from Underground
  if (mode === 'riseFromUnderground') {
    if (dt < 0) {
      return {
        ...makeStaticEval(settings.mode, safeTarget),
        visible: false,
        rawProgress: 0,
        easedProgress: 0,
        curHeight: safeTarget,
        offsetY: -totalRise,
        shadowScale: 0.7,
        shadowOpacity: 0,
        counterProgressOverride: 0,
      };
    }
    const rawProgress = clamp(dt / duration, 0, 1);
    const complete = rawProgress >= 1;
    const eased = complete ? 1 : evaluateEntranceEasing(rawProgress, settings.easing);
    const offsetY = complete ? 0 : -totalRise * (1 - eased);
    const postDur = dt - duration;
    const dustAge =
      postDur >= 0 && postDur <= ENTRANCE_DUST_DURATION_SEC
        ? postDur / ENTRANCE_DUST_DURATION_SEC
        : -1;
    const openingRingProgress =
      rawProgress < 0.85 ? Math.sin((rawProgress / 0.85) * Math.PI) : 0;
    return {
      ...makeStaticEval(settings.mode, safeTarget),
      visible: rawProgress > 0,
      rawProgress,
      easedProgress: eased,
      curHeight: safeTarget,
      offsetY,
      shadowScale: 0.7 + 0.3 * eased,
      shadowOpacity: eased,
      counterProgressOverride: eased,
      openingRingProgress,
      undergroundDustAge: dustAge,
    };
  }

  // Classic: Slide In
  if (mode === 'slideIn') {
    const slideDist = Math.max(12, (layoutMaxSpan ?? Math.max(width, depth) * 4) * 0.55);
    const dirX = settings.slideDir === 'left' ? -1 : settings.slideDir === 'right' ? 1 : 0;
    const dirZ = settings.slideDir === 'back' ? -1 : 0;
    if (dt < 0) {
      return {
        ...makeStaticEval(settings.mode, safeTarget),
        visible: false,
        rawProgress: 0,
        easedProgress: 0,
        offsetX: dirX * slideDist,
        offsetZ: dirZ * slideDist,
        shadowOpacity: 0,
        counterProgressOverride: 0,
      };
    }
    const rawProgress = clamp(dt / duration, 0, 1);
    const eased = rawProgress >= 1 ? 1 : evaluateEntranceEasing(rawProgress, settings.easing);
    const rem = 1 - eased;
    return {
      ...makeStaticEval(settings.mode, safeTarget),
      visible: rawProgress > 0,
      rawProgress,
      easedProgress: eased,
      offsetX: dirX * slideDist * rem,
      offsetZ: dirZ * slideDist * rem,
      shadowScale: 0.75 + 0.25 * eased,
      shadowOpacity: eased,
      counterProgressOverride: eased,
    };
  }

  // Classic: Drop from Above (with optional Bounce)
  if (mode === 'dropFromAbove') {
    const dropHeight = Math.max(8, safeTarget * 0.85);
    if (dt < 0) {
      return {
        ...makeStaticEval(settings.mode, safeTarget),
        visible: false,
        rawProgress: 0,
        easedProgress: 0,
        offsetY: dropHeight,
        shadowScale: 0.45,
        shadowOpacity: 0,
        counterProgressOverride: 0,
      };
    }
    const rawProgress = clamp(dt / duration, 0, 1);
    const complete = rawProgress >= 1;
    let offsetY = 0;
    let eased = 1;
    let shadowScale = 1;
    let shadowOpacity = 1;
    let impactDustAge = -1;

    if (settings.bounceEnabled) {
      const impactFrac = 0.72;
      if (rawProgress <= impactFrac) {
        const dU = rawProgress / impactFrac;
        const fall = dU * dU;
        eased = fall;
        offsetY = dropHeight * (1 - fall);
        shadowScale = 0.45 + 0.55 * fall;
        shadowOpacity = clamp(0.15 + 0.85 * fall, 0, 1);
      } else {
        const bU = clamp((rawProgress - impactFrac) / (1 - impactFrac), 0, 1);
        eased = 1;
        offsetY = complete
          ? 0
          : Math.sin(bU * Math.PI) * Math.min(2.2, dropHeight * 0.065) * (1 - bU * 0.25);
        shadowScale = 1;
        shadowOpacity = 1;
      }
      const postImpact = dt - duration * impactFrac;
      if (postImpact >= 0 && postImpact <= ENTRANCE_DUST_DURATION_SEC) {
        impactDustAge = postImpact / ENTRANCE_DUST_DURATION_SEC;
      }
    } else {
      const dU = rawProgress;
      const fall = complete ? 1 : evaluateEntranceEasing(dU, settings.easing);
      eased = fall;
      offsetY = complete ? 0 : dropHeight * (1 - fall);
      shadowScale = 0.45 + 0.55 * fall;
      shadowOpacity = clamp(0.15 + 0.85 * fall, 0, 1);
      const postImpact = dt - duration;
      if (postImpact >= 0 && postImpact <= ENTRANCE_DUST_DURATION_SEC) {
        impactDustAge = postImpact / ENTRANCE_DUST_DURATION_SEC;
      }
    }

    return {
      ...makeStaticEval(settings.mode, safeTarget),
      visible: rawProgress > 0,
      rawProgress,
      easedProgress: eased,
      offsetY,
      shadowScale,
      shadowOpacity,
      counterProgressOverride: eased,
      impactDustAge,
    };
  }

  // Classic: Scale Pop (with optional Bounce/Spring)
  if (mode === 'scalePop') {
    if (dt < 0) {
      return {
        ...makeStaticEval(settings.mode, safeTarget),
        visible: false,
        rawProgress: 0,
        easedProgress: 0,
        scaleXZ: 0.001,
        labelScale: 0.001,
        shadowScale: 0.1,
        shadowOpacity: 0,
        counterProgressOverride: 0,
      };
    }
    const rawProgress = clamp(dt / duration, 0, 1);
    const complete = rawProgress >= 1;
    const eased = complete
      ? 1
      : settings.bounceEnabled
        ? evaluateSpringPopCurve(rawProgress)
        : evaluateEntranceEasing(rawProgress, settings.easing);
    const scale = complete ? 1 : Math.max(0.01, eased);
    return {
      ...makeStaticEval(settings.mode, safeTarget),
      visible: rawProgress > 0,
      rawProgress,
      easedProgress: eased,
      scaleXZ: scale,
      labelScale: scale,
      shadowScale: clamp(scale, 0.1, 1.12),
      shadowOpacity: clamp(rawProgress * 1.4, 0, 1),
      counterProgressOverride: clamp(eased, 0, 1),
    };
  }

  // Classic: Tile Build & Count-up Sync
  if (mode === 'tileBuild' || mode === 'countUpSync') {
    if (dt < 0) {
      return {
        ...makeStaticEval(settings.mode, safeTarget),
        visible: false,
        rawProgress: 0,
        easedProgress: 0,
        curHeight: 0.05,
        shadowScale: 0.6,
        shadowOpacity: 0,
        counterProgressOverride: 0,
        tileBuildProgress: mode === 'tileBuild' ? 0 : -1,
        tileBuildRows: 0,
      };
    }
    const rawProgress = clamp(dt / duration, 0, 1);
    const eased = rawProgress >= 1 ? 1 : evaluateEntranceEasing(rawProgress, settings.easing);
    const curHeight = Math.max(0.05, safeTarget * eased);
    return {
      ...makeStaticEval(settings.mode, safeTarget),
      visible: rawProgress > 0,
      rawProgress,
      easedProgress: eased,
      curHeight,
      shadowScale: 0.6 + 0.4 * eased,
      shadowOpacity: clamp(eased * 1.25, 0, 1),
      counterProgressOverride: eased,
      tileBuildProgress: mode === 'tileBuild' ? eased : -1,
      tileBuildRows: mode === 'tileBuild' ? Math.max(1, Math.round(eased * 12)) : 0,
    };
  }

  // Premium modes: Rise from Ground, Hydraulic Rise, Light Sweep Reveal
  if (dt < 0) {
    return {
      ...makeStaticEval(settings.mode, safeTarget),
      visible: false,
      curHeight: safeTarget,
      offsetY: -totalRise,
      shadowOpacity: 0,
    };
  }

  const rawProgress = clamp(dt / duration, 0, 1);
  const complete = rawProgress >= 1;
  const eased = complete
    ? 1
    : mode === 'hydraulicRise'
      ? evaluateHydraulicRiseCurve(rawProgress, totalRise, safeTarget, settings.easing)
      : evaluatePremiumEasing(rawProgress, settings.easing);

  const offsetY = complete ? 0 : -totalRise * (1 - eased);
  const bodyEmergence = complete ? 1 : clamp((safeTarget + offsetY) / safeTarget, 0, 1);
  const aoCurve = complete ? 1 : Math.pow(bodyEmergence, 0.65);

  const postDur = dt - duration;
  const undergroundDustAge =
    settings.impactDustEnabled &&
    complete &&
    postDur >= 0 &&
    postDur <= ENTRANCE_DUST_DURATION_SEC
      ? postDur / ENTRANCE_DUST_DURATION_SEC
      : -1;

  let sweepProgress = -1;
  let sweepStrength = 0;
  if (mode === 'lightSweepReveal') {
    const sU = clamp((rawProgress - 0.06) / 0.78, 0, 1);
    if (sU > 0 && sU < 1) {
      sweepProgress = -0.14 + 1.28 * evaluateQuinticEaseInOut(sU);
      sweepStrength = Math.sin(sU * Math.PI) * Math.pow(1 - sU, 0.75);
    }
  }

  return {
    visible: rawProgress > 0,
    effectiveMode: settings.mode,
    rawProgress,
    easedProgress: eased,
    startHeight: safeTarget,
    curHeight: safeTarget,
    scaleXZ: 1,
    offsetX: 0,
    offsetY,
    offsetZ: 0,
    shadowScale: complete ? 1 : 0.88 + 0.12 * aoCurve,
    shadowOpacity: aoCurve,
    labelScale: 1,
    counterProgressOverride: eased,
    openingRingProgress: 0,
    tileBuildProgress: -1,
    tileBuildRows: 0,
    impactDustAge: -1,
    undergroundDustAge,
    sweepProgress,
    sweepStrength,
  };
}

/**
 * Optional micro camera shake for Hydraulic Rise (settle) or Drop from Above (landing).
 * Always returns [0, 0, 0] for all other modes or when disabled.
 */
export function evaluateEntranceCameraMicroShake(params: {
  time: number;
  slotStarts: number[];
  totalCount: number;
  entryRanks?: Array<number | undefined>;
  settings: ResolvedPillarEntranceSettings;
}): [number, number, number] {
  const { time, slotStarts, totalCount, entryRanks, settings } = params;
  const mode = settings.mode as string;
  if (
    (mode !== 'hydraulicRise' && mode !== 'dropFromAbove') ||
    !settings.shakeEnabled ||
    settings.shakeAmountDeg <= 0
  ) {
    return [0, 0, 0];
  }

  const triggers = computeAllPillarTriggerTimes(slotStarts, settings);
  const dur = clamp(settings.duration, 0.4, 3.0);
  const settleOffset =
    mode === 'dropFromAbove' && settings.bounceEnabled ? dur * 0.72 : dur;
  const maxRad = (clamp(settings.shakeAmountDeg, 0, 0.4) * Math.PI) / 180;
  let pitch = 0;
  let yaw = 0;
  let roll = 0;

  for (let i = 0; i < triggers.length; i++) {
    if (!isPillarTargetedForEntrance(i, totalCount, settings, entryRanks?.[i])) continue;
    const settleTime = triggers[i] + settleOffset;
    const age = time - settleTime;
    if (age < 0 || age > 0.28) continue;
    const u = age / 0.28;
    const thud = Math.sin(u * Math.PI) * Math.exp(-u * 3.6);
    pitch -= maxRad * thud;
    roll += maxRad * 0.22 * thud * (i % 2 === 0 ? 1 : -1);
    yaw += maxRad * 0.15 * thud * (i % 2 === 0 ? -1 : 1);
  }

  return [pitch, yaw, roll];
}
