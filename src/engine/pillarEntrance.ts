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

export const DROP_IMPACT_PHASE = 0.56;
export const DROP_BOUNCE_RATIO = 0.04;
export const ENTRANCE_DUST_DURATION_SEC = 0.65;

export interface PillarEntranceModeDef {
  id: PillarEntranceMode;
  label: string;
  subtitle: string;
  defaultDuration: number;
  defaultEasing: PillarEntranceEasing;
  isDefault?: boolean;
}

export const PILLAR_ENTRANCE_MODES: readonly PillarEntranceModeDef[] = [
  {
    id: 'growFromGround',
    label: 'Grow from Ground',
    subtitle: 'Simple monotonic rise with labels attached and value counting in exact lockstep',
    defaultDuration: 1.2,
    defaultEasing: 'easeOut',
    isDefault: true,
  },
  {
    id: 'growUntilCamera',
    label: 'Grow Until Camera Arrives',
    subtitle: 'Every pillar starts growing at the start of the video and reaches full height exactly when the camera arrives at it',
    defaultDuration: 1.2,
    defaultEasing: 'easeOut',
  },
  {
    id: 'preRendered',
    label: 'Pre-Rendered',
    subtitle: 'All pillars stand at full height immediately with zero rise animation',
    defaultDuration: 1.2,
    defaultEasing: 'easeOut',
  },
  {
    id: 'growFromSetHeight',
    label: 'Grow from Set Height',
    subtitle: 'Starts at the chosen percentage height and grows smoothly to full height',
    defaultDuration: 1.2,
    defaultEasing: 'easeOut',
  },
  {
    id: 'riseFromUnderground',
    label: 'Rise from Underground',
    subtitle: 'Rises straight up through a dark floor opening with a soft dust puff on arrival',
    defaultDuration: 1.2,
    defaultEasing: 'easeOut',
  },
  {
    id: 'slideIn',
    label: 'Slide In from Off-Screen',
    subtitle: 'Slides smoothly into place from left, right, or back with no overshoot',
    defaultDuration: 0.9,
    defaultEasing: 'easeOut',
  },
  {
    id: 'dropFromAbove',
    label: 'Drop from Above (Bomb)',
    subtitle: 'Falls under gravity with a dust ring and a tiny 4% impact bounce',
    defaultDuration: 1.1,
    defaultEasing: 'easeOut',
  },
  {
    id: 'scalePop',
    label: 'Scale Pop',
    subtitle: 'Expands cleanly from compact base to full size with zero overshoot',
    defaultDuration: 1.0,
    defaultEasing: 'easeOut',
  },
];

export const PILLAR_ENTRANCE_MODE_MAP: Record<PillarEntranceMode, PillarEntranceModeDef> = {
  growFromGround: PILLAR_ENTRANCE_MODES[0],
  growUntilCamera: PILLAR_ENTRANCE_MODES[1],
  preRendered: PILLAR_ENTRANCE_MODES[2],
  growFromSetHeight: PILLAR_ENTRANCE_MODES[3],
  riseFromUnderground: PILLAR_ENTRANCE_MODES[4],
  slideIn: PILLAR_ENTRANCE_MODES[5],
  dropFromAbove: PILLAR_ENTRANCE_MODES[6],
  scalePop: PILLAR_ENTRANCE_MODES[7],
  // Legacy aliases map cleanly to default Grow from Ground
  tileBuild: PILLAR_ENTRANCE_MODES[0],
  countUpSync: PILLAR_ENTRANCE_MODES[0],
};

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
  /** undefined = Auto formula: max(labelStackHeight + 0.1 * W, 0.40 * finalHeight) */
  startHeightPct: number | undefined;
  slideDir: PillarEntranceSlideDir;
  shakeEnabled: boolean;
  shakeAmountDeg: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

const VALID_MODES = new Set<PillarEntranceMode>([
  'growFromGround',
  'growUntilCamera',
  'preRendered',
  'growFromSetHeight',
  'riseFromUnderground',
  'slideIn',
  'dropFromAbove',
  'scalePop',
]);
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
  const rawMode =
    (cfg.pillarEntranceMode as string | undefined) === 'realData'
      ? 'growFromGround'
      : cfg.pillarEntranceMode;
  const mode: PillarEntranceMode =
    rawMode && VALID_MODES.has(rawMode) ? rawMode : DEFAULT_PILLAR_ENTRANCE_MODE;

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
 * Single cubic ease-out curve: strictly monotonic on [0, 1] with zero overshoot.
 */
export function evaluateCubicEaseOut(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const inv = 1 - u;
  return 1 - inv * inv * inv;
}

/**
 * Cubic ease-in-out curve: strictly monotonic on [0, 1] with zero overshoot.
 */
export function evaluateCubicEaseInOut(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

/**
 * Evaluates a strictly monotonic entrance easing curve on [0, 1].
 * Legacy non-monotonic names ('easeOutBack', 'spring') resolve to cubic ease-out.
 */
export function evaluateEntranceEasing(u: number, easing: PillarEntranceEasing): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (easing === 'linear') return u;
  if (easing === 'easeInOut') return evaluateCubicEaseInOut(u);
  return evaluateCubicEaseOut(u);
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
  };
}

/**
 * Evaluates the pillar entrance motion at time `t`.
 * Every mode EXCEPT `dropFromAbove` is strictly monotonic (never exceeds `targetHeight`).
 * Every growing mode counts the number up from 0 in exact lockstep with height progress.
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
    layoutMaxSpan = 60,
    labelStackHeight = 0,
    arrivalTime,
    timelineStart = 0,
  } = params;

  const safeTarget = Math.max(0.05, Number.isFinite(targetHeight) ? targetHeight : 0.05);
  const mode = settings.mode;

  if (!isTargeted || mode === 'preRendered') {
    return makeStaticEval(mode, safeTarget);
  }

  if (mode === 'growUntilCamera') {
    const start = Number.isFinite(timelineStart) ? timelineStart : 0;
    const arrival = Number.isFinite(arrivalTime) ? (arrivalTime as number) : triggerTime;
    const dur = Math.max(0.4, arrival - start);
    const u = clamp((time - start) / dur, 0, 1);
    const eased = evaluateEntranceEasing(u, settings.easing);
    const curHeight = u >= 1 ? safeTarget : Math.max(0.04, safeTarget * eased);
    return {
      visible: true,
      effectiveMode: mode,
      rawProgress: u,
      easedProgress: eased,
      startHeight: 0.04,
      curHeight,
      scaleXZ: 1,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      shadowScale: 1,
      shadowOpacity: 1,
      labelScale: 1,
      counterProgressOverride: eased,
      openingRingProgress: 0,
      tileBuildProgress: -1,
      tileBuildRows: 0,
      impactDustAge: -1,
      undergroundDustAge: -1,
    };
  }

  const duration = clamp(settings.duration, 0.4, 3.0);
  const dt = time - triggerTime;
  if (dt < 0) {
    return { ...makeStaticEval(mode, safeTarget), visible: false, curHeight: 0 };
  }
  const rawProgress = clamp(dt / duration, 0, 1);
  const complete = rawProgress >= 1;
  const eased = complete ? 1 : evaluateEntranceEasing(rawProgress, settings.easing);

  // 1. Grow from Ground (default — clean monotonic rise, labels attached, locked count-up)
  if (mode === 'growFromGround') {
    const startHeight =
      settings.startHeightPct !== undefined
        ? Math.min(safeTarget, Math.max(0.04, safeTarget * (settings.startHeightPct / 100)))
        : computeDefaultEntranceStartHeight(safeTarget, width, labelStackHeight);
    const curHeight = complete
      ? safeTarget
      : Math.min(safeTarget, startHeight + (safeTarget - startHeight) * eased);
    return {
      visible: true,
      effectiveMode: mode,
      rawProgress,
      easedProgress: eased,
      startHeight,
      curHeight,
      scaleXZ: 1,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      shadowScale: 1,
      shadowOpacity: 1,
      labelScale: 1,
      counterProgressOverride: eased,
      openingRingProgress: 0,
      tileBuildProgress: -1,
      tileBuildRows: 0,
      impactDustAge: -1,
      undergroundDustAge: -1,
    };
  }

  // 2. Grow from Set Height (explicit % of final height, monotonic, locked count-up)
  if (mode === 'growFromSetHeight') {
    const pct = settings.startHeightPct !== undefined ? settings.startHeightPct : 40;
    const startHeight = Math.min(safeTarget, Math.max(0.04, safeTarget * (pct / 100)));
    const curHeight = complete
      ? safeTarget
      : Math.min(safeTarget, startHeight + (safeTarget - startHeight) * eased);
    return {
      visible: true,
      effectiveMode: mode,
      rawProgress,
      easedProgress: eased,
      startHeight,
      curHeight,
      scaleXZ: 1,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      shadowScale: 1,
      shadowOpacity: 1,
      labelScale: 1,
      counterProgressOverride: eased,
      openingRingProgress: 0,
      tileBuildProgress: -1,
      tileBuildRows: 0,
      impactDustAge: -1,
      undergroundDustAge: -1,
    };
  }

  // 3. Rise from Underground (monotonic offsetY from -safeTarget to 0, dark opening ring & end dust puff)
  if (mode === 'riseFromUnderground') {
    const offsetY = complete ? 0 : -safeTarget * (1 - eased);
    const openingRingProgress =
      rawProgress <= 0.01 ? 0 : rawProgress >= 1 ? 0 : Math.sin(rawProgress * Math.PI);
    const postDur = Math.max(0, dt - duration);
    const undergroundDustAge =
      dt >= duration && postDur <= ENTRANCE_DUST_DURATION_SEC
        ? postDur / ENTRANCE_DUST_DURATION_SEC
        : -1;
    return {
      visible: true,
      effectiveMode: mode,
      rawProgress,
      easedProgress: eased,
      startHeight: safeTarget,
      curHeight: safeTarget,
      scaleXZ: 1,
      offsetX: 0,
      offsetY,
      offsetZ: 0,
      shadowScale: clamp(0.45 + 0.55 * eased, 0.45, 1),
      shadowOpacity: eased,
      labelScale: 1,
      counterProgressOverride: eased,
      openingRingProgress,
      tileBuildProgress: -1,
      tileBuildRows: 0,
      impactDustAge: -1,
      undergroundDustAge,
    };
  }

  // 4. Slide In from Off-Screen (monotonic horizontal slide from left/right/back, locked count-up)
  if (mode === 'slideIn') {
    const slideDist = Math.max(36, width * 5.5, depth * 5.5, layoutMaxSpan * 0.42);
    const remain = complete ? 0 : slideDist * (1 - eased);
    const offsetX =
      settings.slideDir === 'left' ? -remain : settings.slideDir === 'right' ? remain : 0;
    const offsetZ = settings.slideDir === 'back' ? -remain : 0;
    return {
      visible: rawProgress > 0 || dt >= 0,
      effectiveMode: mode,
      rawProgress,
      easedProgress: eased,
      startHeight: safeTarget,
      curHeight: safeTarget,
      scaleXZ: 1,
      offsetX,
      offsetY: 0,
      offsetZ,
      shadowScale: 1,
      shadowOpacity: complete ? 1 : clamp(0.25 + 0.75 * eased, 0.25, 1),
      labelScale: 1,
      counterProgressOverride: eased,
      openingRingProgress: 0,
      tileBuildProgress: -1,
      tileBuildRows: 0,
      impactDustAge: -1,
      undergroundDustAge: -1,
    };
  }

  // 5. Drop from Above (Bomb) — falls under gravity with tiny 4% impact bounce & dust ring
  if (mode === 'dropFromAbove') {
    const dropStartY = Math.max(28, safeTarget * 1.45 + 14);
    const impactTime = duration * DROP_IMPACT_PHASE;
    let offsetY = 0;
    let shadowScale = 1;
    let shadowOpacity = 1;
    let impactDustAge = -1;
    let countP = 1;

    if (dt <= 0) {
      offsetY = dropStartY;
      shadowScale = 0.35;
      shadowOpacity = 0.12;
      countP = 0;
    } else if (dt < impactTime) {
      const f = clamp(dt / Math.max(1e-4, impactTime), 0, 1);
      // Gravity fall: y = h0 * (1 - f^2)
      offsetY = dropStartY * (1 - f * f);
      shadowScale = 0.35 + 0.65 * f;
      shadowOpacity = 0.12 + 0.88 * f;
      countP = f * f;
    } else {
      const postT = dt - impactTime;
      const bounceDur = Math.max(0.05, duration - impactTime);
      const b = clamp(postT / bounceDur, 0, 1);
      const bounceAmp = Math.max(0.25, safeTarget * DROP_BOUNCE_RATIO);
      offsetY = b >= 1 ? 0 : Math.sin(b * Math.PI) * bounceAmp * (1 - b);
      // Quick shadow expansion on impact
      shadowScale = b < 0.3 ? 1 + 0.22 * (1 - b / 0.3) : 1;
      shadowOpacity = 1;
      if (postT <= ENTRANCE_DUST_DURATION_SEC) {
        impactDustAge = postT / ENTRANCE_DUST_DURATION_SEC;
      }
      countP = 1;
    }

    return {
      visible: true,
      effectiveMode: mode,
      rawProgress,
      easedProgress: countP,
      startHeight: safeTarget,
      curHeight: safeTarget,
      scaleXZ: 1,
      offsetX: 0,
      offsetY,
      offsetZ: 0,
      shadowScale,
      shadowOpacity,
      labelScale: 1,
      counterProgressOverride: countP,
      openingRingProgress: 0,
      tileBuildProgress: -1,
      tileBuildRows: 0,
      impactDustAge,
      undergroundDustAge: -1,
    };
  }

  // 6. Scale Pop — strictly uniform monotonic expansion (X/Y/Z share one scale, zero overshoot), locked count-up
  const startScale =
    settings.startHeightPct !== undefined
      ? clamp(settings.startHeightPct / 100, 0.15, 1)
      : 0.22;
  const uniformScale = complete
    ? 1
    : clamp(startScale + (1 - startScale) * eased, startScale, 1);
  const startHeight = Math.min(safeTarget, safeTarget * startScale);
  const curHeight = complete ? safeTarget : Math.min(safeTarget, safeTarget * uniformScale);
  const scaleXZ = uniformScale;

  return {
    visible: true,
    effectiveMode: mode,
    rawProgress,
    easedProgress: eased,
    startHeight,
    curHeight,
    scaleXZ,
    offsetX: 0,
    offsetY: 0,
    offsetZ: 0,
    shadowScale: scaleXZ,
    shadowOpacity: clamp(0.35 + 0.65 * eased, 0.35, 1),
    labelScale: 1,
    counterProgressOverride: eased,
    openingRingProgress: 0,
    tileBuildProgress: -1,
    tileBuildRows: 0,
    impactDustAge: -1,
    undergroundDustAge: -1,
  };
}

/**
 * Optional micro camera shake on Drop from Above (Bomb) impact only.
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
  if (
    settings.mode !== 'dropFromAbove' ||
    !settings.shakeEnabled ||
    settings.shakeAmountDeg <= 0
  ) {
    return [0, 0, 0];
  }

  const triggers = computeAllPillarTriggerTimes(slotStarts, settings);
  const impactOffset = clamp(settings.duration, 0.4, 3.0) * DROP_IMPACT_PHASE;
  const maxRad = (clamp(settings.shakeAmountDeg, 0, 0.4) * Math.PI) / 180;
  let pitch = 0;
  let yaw = 0;
  let roll = 0;

  for (let i = 0; i < triggers.length; i++) {
    if (!isPillarTargetedForEntrance(i, totalCount, settings, entryRanks?.[i])) continue;
    const impactTime = triggers[i] + impactOffset;
    const age = time - impactTime;
    if (age < 0 || age > 0.32) continue;
    const decay = Math.exp(-age * 11.5) * (1 - age / 0.32);
    const wave = Math.sin(age * 46 + i * 1.7);
    pitch += maxRad * decay * wave;
    yaw += maxRad * 0.4 * decay * Math.cos(age * 38 + i);
    roll += maxRad * 0.5 * decay * wave;
  }

  return [pitch, yaw, roll];
}
