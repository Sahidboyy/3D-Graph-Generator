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
export const DEFAULT_PILLAR_ENTRANCE_TRIGGER_LEAD_SEC = 1.4;
export const DEFAULT_PILLAR_ENTRANCE_STAGGER_SEC = 0.15;
export const DEFAULT_PILLAR_ENTRANCE_START_HEIGHT_PCT = 35;
export const DEFAULT_PILLAR_ENTRANCE_SLIDE_DIR: PillarEntranceSlideDir = 'left';
export const DEFAULT_PILLAR_ENTRANCE_SHAKE_ENABLED = false;
export const DEFAULT_PILLAR_ENTRANCE_SHAKE_AMOUNT_DEG = 0.2;

export const DROP_IMPACT_PHASE = 0.52;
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
    subtitle: 'Grows smoothly from floor 0 to full height with gentle overshoot',
    defaultDuration: 1.1,
    defaultEasing: 'easeOutBack',
    isDefault: true,
  },
  {
    id: 'preRendered',
    label: 'Pre-Rendered',
    subtitle: 'All pillars already stand in place; labels and counters animate in',
    defaultDuration: 0.8,
    defaultEasing: 'easeOut',
  },
  {
    id: 'growFromSetHeight',
    label: 'Grow from Set Height',
    subtitle: 'Starts at a chosen % of final height and grows to full',
    defaultDuration: 1.1,
    defaultEasing: 'easeOut',
  },
  {
    id: 'riseFromUnderground',
    label: 'Rise from Underground',
    subtitle: 'Floor parts cleanly as the pillar rises from below with a closing dust puff',
    defaultDuration: 1.2,
    defaultEasing: 'easeOut',
  },
  {
    id: 'slideIn',
    label: 'Slide In from Off-Screen',
    subtitle: 'Glides smoothly into position from outside the frame',
    defaultDuration: 0.9,
    defaultEasing: 'easeOut',
  },
  {
    id: 'dropFromAbove',
    label: 'Drop from Above (Bomb)',
    subtitle: 'Falls under gravity, hits with a dust ring, shadow flare & 4% bounce',
    defaultDuration: 1.15,
    defaultEasing: 'easeOut',
  },
  {
    id: 'tileBuild',
    label: 'Tile Build',
    subtitle: 'Rows assemble upward like a cascading brick & tile stack',
    defaultDuration: 1.4,
    defaultEasing: 'easeOut',
  },
  {
    id: 'scalePop',
    label: 'Scale Pop',
    subtitle: 'Pops upward from the base with snappy spring overshoot',
    defaultDuration: 1.0,
    defaultEasing: 'spring',
  },
  {
    id: 'countUpSync',
    label: 'Count-Up Sync',
    subtitle: 'Height grows in exact lockstep as the number counter rolls up',
    defaultDuration: 1.1,
    defaultEasing: 'easeOut',
  },
];

export const PILLAR_ENTRANCE_MODE_MAP: Record<PillarEntranceMode, PillarEntranceModeDef> =
  Object.fromEntries(PILLAR_ENTRANCE_MODES.map((m) => [m.id, m])) as Record<
    PillarEntranceMode,
    PillarEntranceModeDef
  >;

export interface ResolvedPillarEntranceSettings {
  mode: PillarEntranceMode;
  applyTo: PillarEntranceApplyTo;
  rankMin: number;
  rankMax: number;
  duration: number;
  easing: PillarEntranceEasing;
  triggerLeadSec: number;
  staggerSec: number;
  startHeightPct: number;
  slideDir: PillarEntranceSlideDir;
  shakeEnabled: boolean;
  shakeAmountDeg: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

const VALID_MODES = new Set<PillarEntranceMode>(PILLAR_ENTRANCE_MODES.map((m) => m.id));
const VALID_APPLY_TO = new Set<PillarEntranceApplyTo>(['all', 'top5', 'range']);
const VALID_EASINGS = new Set<PillarEntranceEasing>(['easeOut', 'easeOutBack', 'spring', 'linear']);
const VALID_SLIDE_DIRS = new Set<PillarEntranceSlideDir>(['left', 'right', 'back']);

export function resolvePillarEntranceSettings(
  cfg: Partial<VideoTemplateConfig>
): ResolvedPillarEntranceSettings {
  const mode: PillarEntranceMode =
    cfg.pillarEntranceMode && VALID_MODES.has(cfg.pillarEntranceMode)
      ? cfg.pillarEntranceMode
      : DEFAULT_PILLAR_ENTRANCE_MODE;
  const def = PILLAR_ENTRANCE_MODE_MAP[mode];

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
      : def.defaultDuration;

  const easing: PillarEntranceEasing =
    cfg.pillarEntranceEasing && VALID_EASINGS.has(cfg.pillarEntranceEasing)
      ? cfg.pillarEntranceEasing
      : def.defaultEasing;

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
      ? clamp(cfg.pillarEntranceStartHeightPct, 10, 90)
      : DEFAULT_PILLAR_ENTRANCE_START_HEIGHT_PCT;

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
 * If multiple pillars trigger together or within `staggerSec`, subsequent pillars
 * stagger sequentially by `staggerSec`.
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

export function evaluateEntranceEasing(u: number, easing: PillarEntranceEasing): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  switch (easing) {
    case 'linear':
      return u;
    case 'easeOut': {
      const inv = 1 - u;
      return 1 - inv * inv * inv;
    }
    case 'easeOutBack': {
      const c1 = 1.42;
      const c3 = c1 + 1;
      const tm = u - 1;
      return 1 + c3 * tm * tm * tm + c1 * tm * tm;
    }
    case 'spring': {
      // Smoothly settled underdamped spring arriving cleanly at exact 1.0 at u = 1
      const decay = Math.exp(-6.6 * u);
      const raw = 1 - decay * Math.cos(11.4 * u);
      const settle = Math.exp(-6.6) * Math.cos(11.4);
      return raw + u * u * settle;
    }
  }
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
}

export interface PillarEntranceEval {
  visible: boolean;
  effectiveMode: PillarEntranceMode;
  rawProgress: number;
  easedProgress: number;
  curHeight: number;
  scaleXZ: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  shadowScale: number;
  shadowOpacity: number;
  labelScale: number;
  counterProgressOverride: number | null;
  openingRingProgress: number;
  tileBuildProgress: number;
  tileBuildRows: number;
  impactDustAge: number;
  undergroundDustAge: number;
}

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
  } = params;

  const effectiveMode: PillarEntranceMode = isTargeted ? settings.mode : 'preRendered';
  const duration = Math.max(0.4, settings.duration);
  const dt = time - triggerTime;
  const rawProgress = clamp(dt / duration, 0, 1);

  if (effectiveMode === 'preRendered') {
    const labelE = dt <= 0 ? 0 : evaluateEntranceEasing(clamp(dt / Math.min(0.6, duration), 0, 1), 'easeOut');
    return {
      visible: true,
      effectiveMode,
      rawProgress: dt <= 0 ? 0 : rawProgress,
      easedProgress: dt <= 0 ? 0 : labelE,
      curHeight: targetHeight,
      scaleXZ: 1,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      shadowScale: 1,
      shadowOpacity: 1,
      labelScale: clamp(labelE, 0.001, 1),
      counterProgressOverride: null,
      openingRingProgress: 0,
      tileBuildProgress: -1,
      tileBuildRows: 0,
      impactDustAge: -1,
      undergroundDustAge: -1,
    };
  }

  // Invariant: Pillars that haven't triggered yet are NOT drawn
  if (dt < 0) {
    return {
      visible: false,
      effectiveMode,
      rawProgress: 0,
      easedProgress: 0,
      curHeight: 0.04,
      scaleXZ: 1,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      shadowScale: 0,
      shadowOpacity: 0,
      labelScale: 0.001,
      counterProgressOverride: null,
      openingRingProgress: 0,
      tileBuildProgress: -1,
      tileBuildRows: 0,
      impactDustAge: -1,
      undergroundDustAge: -1,
    };
  }

  const complete = rawProgress >= 1;
  const eased = complete ? 1 : evaluateEntranceEasing(rawProgress, settings.easing);
  const dustStartOffset = dt - duration;

  if (effectiveMode === 'growFromGround') {
    const curHeight = complete ? targetHeight : Math.max(0.05, targetHeight * Math.max(0.001, eased));
    const lp = clamp(rawProgress / 0.72, 0, 1);
    const labelScale = complete ? 1 : clamp(evaluateEntranceEasing(lp, 'easeOut'), 0.001, 1);
    return {
      visible: true,
      effectiveMode,
      rawProgress,
      easedProgress: eased,
      curHeight,
      scaleXZ: 1,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      shadowScale: complete ? 1 : clamp(0.45 + 0.55 * clamp(rawProgress * 2.2, 0, 1), 0.1, 1),
      shadowOpacity: complete ? 1 : clamp(rawProgress * 2.4, 0, 1),
      labelScale,
      counterProgressOverride: null,
      openingRingProgress: 0,
      tileBuildProgress: -1,
      tileBuildRows: 0,
      impactDustAge: -1,
      undergroundDustAge: -1,
    };
  }

  if (effectiveMode === 'growFromSetHeight') {
    const startH = Math.max(0.08, targetHeight * (settings.startHeightPct / 100));
    const curHeight = complete
      ? targetHeight
      : Math.max(0.05, startH + (targetHeight - startH) * eased);
    const appearFrac = clamp(rawProgress / 0.22, 0, 1);
    const labelScale = complete ? 1 : clamp(evaluateEntranceEasing(clamp(rawProgress / 0.55, 0, 1), 'easeOut'), 0.001, 1);
    return {
      visible: true,
      effectiveMode,
      rawProgress,
      easedProgress: eased,
      curHeight,
      scaleXZ: 1,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      shadowScale: complete ? 1 : 0.7 + 0.3 * appearFrac,
      shadowOpacity: complete ? 1 : appearFrac,
      labelScale,
      counterProgressOverride: null,
      openingRingProgress: 0,
      tileBuildProgress: -1,
      tileBuildRows: 0,
      impactDustAge: -1,
      undergroundDustAge: -1,
    };
  }

  if (effectiveMode === 'riseFromUnderground') {
    // Starts completely buried below floor y = 0; rises through parted floor ring
    const buryDepth = targetHeight + Math.max(4.5, width * 1.15);
    const offsetY = complete ? 0 : -buryDepth * (1 - eased);
    const ringOpen = clamp(rawProgress / 0.18, 0, 1);
    const ringClose = clamp((rawProgress - 0.82) / 0.18, 0, 1);
    const openingRingProgress = complete ? 0 : clamp(ringOpen * (1 - ringClose), 0, 1);
    const dustTriggerDt = dt - duration * 0.78;
    const undergroundDustAge =
      dustTriggerDt >= 0 && dustTriggerDt <= ENTRANCE_DUST_DURATION_SEC ? dustTriggerDt : -1;
    const emergFrac = clamp((targetHeight + offsetY) / Math.max(0.5, targetHeight), 0, 1);
    const labelScale = complete ? 1 : clamp(emergFrac * 1.15, 0.001, 1);
    return {
      visible: true,
      effectiveMode,
      rawProgress,
      easedProgress: eased,
      curHeight: targetHeight,
      scaleXZ: 1,
      offsetX: 0,
      offsetY,
      offsetZ: 0,
      shadowScale: complete ? 1 : 0.65 + 0.35 * ringOpen,
      shadowOpacity: complete ? 1 : clamp(emergFrac * 1.2, 0.15, 1),
      labelScale,
      counterProgressOverride: null,
      openingRingProgress,
      tileBuildProgress: -1,
      tileBuildRows: 0,
      impactDustAge: -1,
      undergroundDustAge,
    };
  }

  if (effectiveMode === 'slideIn') {
    // Slide distance clears standard camera framing off-screen cleanly
    const slideDist = Math.max(42, Math.min(72, layoutMaxSpan * 0.55 + Math.max(width, depth) * 2.2));
    const rem = complete ? 0 : slideDist * (1 - eased);
    const offsetX =
      rem === 0 ? 0 : settings.slideDir === 'left' ? -rem : settings.slideDir === 'right' ? rem : 0;
    const offsetZ = rem === 0 ? 0 : settings.slideDir === 'back' ? -rem : 0;
    const labelScale = complete ? 1 : clamp(evaluateEntranceEasing(clamp(rawProgress / 0.6, 0, 1), 'easeOut'), 0.001, 1);
    return {
      visible: true,
      effectiveMode,
      rawProgress,
      easedProgress: eased,
      curHeight: targetHeight,
      scaleXZ: 1,
      offsetX,
      offsetY: 0,
      offsetZ,
      shadowScale: 1,
      shadowOpacity: complete ? 1 : clamp(rawProgress * 3.5, 0.15, 1),
      labelScale,
      counterProgressOverride: null,
      openingRingProgress: 0,
      tileBuildProgress: -1,
      tileBuildRows: 0,
      impactDustAge: -1,
      undergroundDustAge: -1,
    };
  }

  if (effectiveMode === 'dropFromAbove') {
    const dropHeight = Math.max(38, targetHeight * 1.25 + 24);
    const impactTime = triggerTime + duration * DROP_IMPACT_PHASE;
    const impactDt = time - impactTime;
    const bounceAmp = clamp(targetHeight * DROP_BOUNCE_RATIO, 0.24, 2.2);

    let offsetY = 0;
    let shadowScale = 1;
    let shadowOpacity = 1;
    if (complete) {
      offsetY = 0;
      shadowScale = 1;
      shadowOpacity = 1;
    } else if (rawProgress < DROP_IMPACT_PHASE) {
      // Gravity fall: u^2 acceleration downward toward floor
      const u = clamp(rawProgress / DROP_IMPACT_PHASE, 0, 1);
      offsetY = dropHeight * (1 - u * u);
      shadowScale = 0.28 + 0.72 * Math.pow(u, 1.5);
      shadowOpacity = 0.12 + 0.88 * Math.pow(u, 2);
    } else {
      // Impact bounce (4% tiny damped bounce) + fast shadow expansion flare
      const bU = clamp((rawProgress - DROP_IMPACT_PHASE) / (1 - DROP_IMPACT_PHASE), 0, 1);
      offsetY = bounceAmp * Math.sin(bU * Math.PI) * (1 - 0.55 * bU);
      const flare = Math.sin(clamp(bU / 0.42, 0, 1) * Math.PI) * (1 - bU);
      shadowScale = 1 + 0.52 * Math.max(0, flare);
      shadowOpacity = 1 + 0.42 * Math.max(0, flare);
    }

    const impactDustAge =
      impactDt >= 0 && impactDt <= ENTRANCE_DUST_DURATION_SEC ? impactDt : -1;
    const labelScale = complete
      ? 1
      : clamp(evaluateEntranceEasing(clamp((rawProgress - 0.12) / 0.48, 0, 1), 'easeOut'), 0.001, 1);

    return {
      visible: true,
      effectiveMode,
      rawProgress,
      easedProgress: eased,
      curHeight: targetHeight,
      scaleXZ: 1,
      offsetX: 0,
      offsetY,
      offsetZ: 0,
      shadowScale,
      shadowOpacity,
      labelScale,
      counterProgressOverride: null,
      openingRingProgress: 0,
      tileBuildProgress: -1,
      tileBuildRows: 0,
      impactDustAge,
      undergroundDustAge: -1,
    };
  }

  if (effectiveMode === 'tileBuild') {
    const rowCount = clamp(Math.round(targetHeight / 1.55), 4, 18);
    // Smooth overlapping stepped wave across rows from bottom to top
    const rowStepFloat = eased * rowCount;
    const rowIdx = Math.floor(rowStepFloat);
    const rowLocal = rowStepFloat - rowIdx;
    // Fast step ease inside each row so rows visibly cascade & lock cleanly
    const rowEase = rowLocal < 0.72 ? clamp(rowLocal / 0.72, 0, 1) : 1;
    const steppedFrac = complete ? 1 : clamp((rowIdx + rowEase * 0.94) / rowCount, 0.02, 1);
    const curHeight = complete ? targetHeight : Math.max(0.08, targetHeight * steppedFrac);
    const labelScale = complete
      ? 1
      : clamp(evaluateEntranceEasing(clamp(rawProgress / 0.65, 0, 1), 'easeOut'), 0.001, 1);

    return {
      visible: true,
      effectiveMode,
      rawProgress,
      easedProgress: eased,
      curHeight,
      scaleXZ: 1,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      shadowScale: complete ? 1 : 0.65 + 0.35 * clamp(rawProgress * 2.5, 0, 1),
      shadowOpacity: complete ? 1 : clamp(rawProgress * 3.0, 0.15, 1),
      labelScale,
      counterProgressOverride: null,
      openingRingProgress: 0,
      tileBuildProgress: complete ? -1 : eased,
      tileBuildRows: rowCount,
      impactDustAge: -1,
      undergroundDustAge: -1,
    };
  }

  if (effectiveMode === 'scalePop') {
    const springVal = complete ? 1 : evaluateEntranceEasing(rawProgress, settings.easing === 'linear' ? 'spring' : settings.easing);
    const curHeight = complete ? targetHeight : Math.max(0.06, targetHeight * Math.max(0.01, springVal));
    const scaleXZ = complete ? 1 : clamp(0.42 + 0.58 * springVal, 0.15, 1.18);
    const labelScale = complete ? 1 : clamp(scaleXZ, 0.001, 1.12);
    return {
      visible: true,
      effectiveMode,
      rawProgress,
      easedProgress: springVal,
      curHeight,
      scaleXZ,
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      shadowScale: complete ? 1 : scaleXZ,
      shadowOpacity: complete ? 1 : clamp(rawProgress * 3, 0, 1),
      labelScale,
      counterProgressOverride: null,
      openingRingProgress: 0,
      tileBuildProgress: -1,
      tileBuildRows: 0,
      impactDustAge: -1,
      undergroundDustAge: -1,
    };
  }

  // 'countUpSync': height and displayed counter stay synchronized in exact lockstep
  const syncP = complete ? 1 : clamp(eased, 0, 1);
  const curHeight = complete ? targetHeight : Math.max(0.06, targetHeight * Math.max(0.002, syncP));
  const labelScale = complete ? 1 : clamp(evaluateEntranceEasing(clamp(rawProgress / 0.25, 0, 1), 'easeOut'), 0.001, 1);
  return {
    visible: true,
    effectiveMode,
    rawProgress,
    easedProgress: eased,
    curHeight,
    scaleXZ: 1,
    offsetX: 0,
    offsetY: 0,
    offsetZ: 0,
    shadowScale: complete ? 1 : 0.4 + 0.6 * syncP,
    shadowOpacity: complete ? 1 : clamp(rawProgress * 3, 0.15, 1),
    labelScale,
    counterProgressOverride: complete ? 1 : syncP,
    openingRingProgress: 0,
    tileBuildProgress: -1,
    tileBuildRows: 0,
    impactDustAge: -1,
    undergroundDustAge: dustStartOffset >= -999 ? -1 : -1,
  };
}

/**
 * Computes optional deterministic micro camera shake angles (radians [rx, ry, rz])
 * caused by Drop from Above floor impacts. Returns [0, 0, 0] if shake is disabled or mode != dropFromAbove.
 */
export function evaluateEntranceCameraMicroShake(params: {
  time: number;
  slotStarts: number[];
  totalCount: number;
  entryRanks?: Array<number | undefined>;
  settings: ResolvedPillarEntranceSettings;
}): [number, number, number] {
  const { time, slotStarts, totalCount, entryRanks, settings } = params;
  if (!settings.shakeEnabled || settings.shakeAmountDeg <= 0 || settings.mode !== 'dropFromAbove') {
    return [0, 0, 0];
  }
  const triggers = computeAllPillarTriggerTimes(slotStarts, settings);
  const impactOffset = Math.max(0.4, settings.duration) * DROP_IMPACT_PHASE;
  const maxRad = (clamp(settings.shakeAmountDeg, 0, 0.4) * Math.PI) / 180;
  let rx = 0;
  let ry = 0;
  let rz = 0;

  for (let i = 0; i < triggers.length; i++) {
    if (!isPillarTargetedForEntrance(i, totalCount, settings, entryRanks?.[i])) continue;
    const dt = time - (triggers[i] + impactOffset);
    if (dt < 0 || dt > 0.38) continue;
    const env = Math.exp(-10.5 * dt) * (1 - dt / 0.38);
    const seed = i * 1.731;
    rx += maxRad * env * Math.sin(dt * 44 + seed);
    ry += maxRad * 0.45 * env * Math.cos(dt * 37 + seed * 1.9);
    rz += maxRad * 0.72 * env * Math.sin(dt * 51 + seed * 2.3);
  }

  return [
    clamp(rx, -maxRad, maxRad),
    clamp(ry, -maxRad, maxRad),
    clamp(rz, -maxRad, maxRad),
  ];
}
