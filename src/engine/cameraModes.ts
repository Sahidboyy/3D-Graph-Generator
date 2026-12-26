import type {
  AspectMode,
  CameraControlSettings,
  CameraKeyframe,
  CameraLayout,
  CameraStyleId,
  RankingItem,
  TimelineInfo,
  VideoTemplateConfig,
} from '../types/template';
import {
  applyCameraControlOverride,
  BOLD_TILES_FOV_DEG,
  buildPlacementOptionsFromConfig,
  clamp,
  computeAllPillarPlacements,
  computeAllPillarsOverviewPose,
  computeCameraPoseForPillar,
  computeCountUpDuration,
  computeTimeline,
  evaluateCameraWithControls,
  getBoldTilesOpeningPoseAtTime,
  getBoldTilesPanelLayout,
  getPillarVisualBounds,
  getScaleEndCameraPose,
  getUnitCubeIntroPoseAtTime,
  getWorldScalePoseAtTime,
  isMacroRowWrapTransition,
  isMultiRowGridLayout,
  lerp,
  PILLARS_PER_ROW,
  resolvePillarLayoutSettings,
  smootherstep,
  smoothstep,
  type CameraPose,
  type PillarDimensions,
  type PillarPlacement,
} from '../utils/timeline';
import { computeAllPillarHeightPlan } from './heightModes';
import {
  alignDirectorSegmentsToTimeline,
  buildCameraDirectorPlan,
  buildDirectorCompiledSpline,
  getDirectorFixedFov,
  isCameraDirectorActive,
  resolveDirectorIntensity,
  sampleDirectorCompiledSpline,
  type CameraDirectorPlan,
} from './cameraDirector';

export interface CameraStyleDef {
  id: CameraStyleId;
  label: string;
  subtitle: string;
}

export const CAMERA_STYLES: readonly CameraStyleDef[] = [
  {
    id: 'smoothPan',
    label: 'Smooth Tracking Pan',
    subtitle: 'Low wide architectural pan (~3–4 pillars visible) with smooth pillar slowdowns',
  },
  {
    id: 'dramaticReveal',
    label: 'Dramatic Reveal',
    subtitle: 'Gentle per-pillar push-in with 1.5x slower Top 3 & low-to-high #1 climax',
  },
  {
    id: 'flyOver',
    label: 'Fly-Over',
    subtitle: 'Starts ~2x pillar height looking down ~35°, descending along an S-curve to #1',
  },
  {
    id: 'orbitFinale',
    label: 'Orbit Finale',
    subtitle: 'Tracking pan until the final 2 pillars, sweeping a ~120° arc onto #1 front face',
  },
  {
    id: 'lowHero',
    label: 'Low Hero Angle',
    subtitle: 'Ground-hugging ~10% height angle looking up ~12° with wide ~65° lens',
  },
  {
    id: 'dollyZoom',
    label: 'Dolly Zoom (Vertigo)',
    subtitle: 'Pulls camera back while narrowing FOV over ~3s during #1 reveal (16:9 only)',
  },
  {
    id: 'handheldSubtle',
    label: 'Handheld Subtle',
    subtitle: 'Documentary tracking pan with ultra-smooth deterministic 3D micro-breathing',
  },
  {
    id: 'staticWide',
    label: 'Static Wide with Highlight',
    subtitle: 'Fixed 6–8 pillar framing with glowing brightness, outline & scale highlight',
  },
  {
    id: 'cinematicCuts',
    label: 'Cinematic Cuts',
    subtitle: 'Wide, close & low-hero angles switching at boundaries via 0.4s cross-moves (<8/min)',
  },
  {
    id: 'manualKeyframes',
    label: 'Manual Keyframes',
    subtitle: 'Custom spline keyframes along timeline with live 3D preview gizmo',
  },
];

export const CAMERA_STYLE_MAP: Record<CameraStyleId, CameraStyleDef> = Object.fromEntries(
  CAMERA_STYLES.map((c) => [c.id, c])
) as Record<CameraStyleId, CameraStyleDef>;

export interface ResolvedCameraSettings {
  style: CameraStyleId;
  directorEnabled: boolean;
  directorIntensity: number; // 0.5..1.5
  movementSpeed: number; // 0.4..2.0
  easeAmount: number; // 0..100
  slowdown: number; // 0..85 (%)
  holdPerPillar: number; // 0..3.0s
  holdTop3: number; // 0..5.0s
  holdTop1: number; // 0..6.0s
  heightOffset: number; // -8..15
  tiltOffsetDeg: number; // -20..25
  baseFov: number; // 24..75
  distanceScale: number; // 0.65..1.80
  shakeEnabled: boolean;
  motionBlurEnabled: boolean;
  keyframes: CameraKeyframe[];
}

export function getStyleDefaultFov(style: CameraStyleId, theme?: string): number {
  if (style === 'lowHero') return 65;
  if (style === 'flyOver') return theme === 'boldTiles' ? 40 : 48;
  if (style === 'dollyZoom') return 48;
  if (theme === 'boldTiles') return BOLD_TILES_FOV_DEG;
  return 48;
}

/**
 * Smoothly widens the lens slightly as pillars rise above 6.5m so the camera still pulls
 * back gracefully for tall pillars without retreating excessively far away.
 */
function getHeightAdaptiveFov(
  baseFov: number,
  pillarHeight: number,
  style: CameraStyleId
): number {
  if (pillarHeight <= 6.5 || style === 'manualKeyframes') return baseFov;
  const tallT = clamp(Math.sqrt((pillarHeight - 6.5) / 21.5), 0, 1.25);
  const narrowRoom = clamp((58 - baseFov) / 26, 0.08, 1.0);
  const maxBoost = style === 'lowHero' ? 3.5 : 17.5;
  return clamp(baseFov + tallT * narrowRoom * maxBoost, 24, 70);
}

export function resolveCameraSettings(config: VideoTemplateConfig): ResolvedCameraSettings {
  const style: CameraStyleId =
    config.cameraStyle && CAMERA_STYLE_MAP[config.cameraStyle] ? config.cameraStyle : 'smoothPan';
  const defaultFov = getStyleDefaultFov(style, config.theme);

  return {
    style,
    directorEnabled: config.cameraDirectorEnabled !== false,
    directorIntensity: resolveDirectorIntensity(config.cameraDirectorIntensity),
    movementSpeed: clamp(
      typeof config.cameraMovementSpeed === 'number' && !Number.isNaN(config.cameraMovementSpeed)
        ? config.cameraMovementSpeed
        : 1.0,
      0.4,
      2.0
    ),
    easeAmount: clamp(
      typeof config.cameraEaseAmount === 'number' && !Number.isNaN(config.cameraEaseAmount)
        ? Math.round(config.cameraEaseAmount)
        : 65,
      0,
      100
    ),
    slowdown: clamp(
      typeof config.cameraSlowdown === 'number' && !Number.isNaN(config.cameraSlowdown)
        ? Math.round(config.cameraSlowdown)
        : 65,
      0,
      85
    ),
    holdPerPillar: clamp(
      typeof config.cameraHoldSec === 'number' && !Number.isNaN(config.cameraHoldSec)
        ? config.cameraHoldSec
        : 0.4,
      0,
      3.0
    ),
    holdTop3: clamp(
      typeof config.cameraTop3HoldSec === 'number' && !Number.isNaN(config.cameraTop3HoldSec)
        ? config.cameraTop3HoldSec
        : 1.5,
      0,
      5.0
    ),
    holdTop1: clamp(
      typeof config.cameraHoldTop1Sec === 'number' && !Number.isNaN(config.cameraHoldTop1Sec)
        ? config.cameraHoldTop1Sec
        : 2.0,
      0,
      6.0
    ),
    heightOffset: clamp(
      typeof config.cameraHeightOffset === 'number' && !Number.isNaN(config.cameraHeightOffset)
        ? config.cameraHeightOffset
        : 0,
      -8,
      15
    ),
    tiltOffsetDeg: clamp(
      typeof config.cameraTiltOffset === 'number' && !Number.isNaN(config.cameraTiltOffset)
        ? config.cameraTiltOffset
        : 0,
      -20,
      25
    ),
    baseFov: clamp(
      typeof config.cameraFov === 'number' && !Number.isNaN(config.cameraFov)
        ? Math.round(config.cameraFov)
        : defaultFov,
      24,
      75
    ),
    distanceScale: clamp(
      typeof config.cameraDistanceScale === 'number' && !Number.isNaN(config.cameraDistanceScale)
        ? config.cameraDistanceScale
        : 1.0,
      0.65,
      1.8
    ),
    shakeEnabled: Boolean(config.cameraShakeEnabled),
    motionBlurEnabled: Boolean(config.motionBlurEnabled),
    keyframes: Array.isArray(config.cameraKeyframes)
      ? [...config.cameraKeyframes].sort((a, b) => a.time - b.time)
      : [],
  };
}

export interface CameraCapabilityState {
  styleDisabledReason: Partial<Record<CameraStyleId, string>>;
  sharedControlsDisabledReason: string | null;
  effectiveStyle: CameraStyleId;
}

export function getCameraCapabilities(
  style: CameraStyleId,
  aspectMode: AspectMode,
  controlMode: 'auto' | 'manual'
): CameraCapabilityState {
  const styleDisabledReason: Partial<Record<CameraStyleId, string>> = {};
  if (aspectMode === '9:16') {
    styleDisabledReason.dollyZoom =
      'Dolly Zoom is disabled in 9:16 vertical mode because widening the lens breaks 5% pillar framing.';
  }
  const effectiveStyle: CameraStyleId =
    style === 'dollyZoom' && aspectMode === '9:16' ? 'smoothPan' : style;

  let sharedControlsDisabledReason: string | null = null;
  if (controlMode === 'manual') {
    sharedControlsDisabledReason =
      'Switched to Manual Lock — change Camera Control Mode back to Auto Path to apply style motion sliders.';
  } else if (style === 'manualKeyframes') {
    sharedControlsDisabledReason =
      'Disabled in Manual Keyframes mode — edit per-keyframe timing, pose, FOV & ease below.';
  }

  return {
    styleDisabledReason,
    sharedControlsDisabledReason,
    effectiveStyle,
  };
}

function dot3(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
  return ax * bx + ay * by + az * bz;
}

export interface PillarBoundingExtents {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  halfW: number;
  topBoundY: number;
}

export function computePillarVisualBox(
  placement: PillarPlacement,
  pillarHeight: number,
  entry: RankingItem | null,
  aspect: number,
  widthScale: number,
  theme?: string,
  flagSizeScale = 1.0,
  rankSizeScale = 1.0
): PillarBoundingExtents {
  const safeH = Math.max(0.2, pillarHeight);
  const fScale = clamp(flagSizeScale, 0.5, 3.0);
  const rScale = clamp(rankSizeScale, 0.6, 1.6);
  const hasCallout = Boolean(entry?.callout && entry.callout.trim().length > 0);
  const hasBadge = Boolean(entry?.subBadge && entry.subBadge.trim().length > 0);
  const hasCard = hasCallout || hasBadge;

  let topBoundY: number;
  let halfW: number;
  let halfD: number;

  if (theme === 'boldTiles') {
    const panel = getBoldTilesPanelLayout(
      safeH,
      widthScale,
      aspect,
      hasCallout,
      hasBadge,
      fScale,
      rScale,
      entry?.callout?.trim().length ?? 0
    );
    topBoundY =
      safeH +
      panel.headLift +
      (hasCard ? panel.cardTopOffset : panel.rankTopMaxOffset) +
      0.18;
    halfW = Math.max(panel.shaftW * 0.56, hasCard ? panel.cardW * 0.53 : panel.shaftW * 0.56);
    halfD = panel.shaftD * 0.52;
  } else {
    const bounds = getPillarVisualBounds(safeH, entry, aspect, widthScale, theme, fScale);
    topBoundY = bounds.heroTopY + (rScale - 1) * 0.9 + 0.14;
    halfW = Math.max(bounds.shaftW * 0.56, bounds.cardW * 0.54);
    halfD = 2.4 * (1 + Math.max(0, widthScale - 1) * 0.2);
  }

  return {
    minX: placement.x - halfW,
    maxX: placement.x + halfW,
    minY: 0,
    maxY: topBoundY,
    minZ: placement.z - halfD,
    maxZ: placement.z + halfD,
    halfW,
    topBoundY,
  };
}

export function measurePosePillarNdcExtents(
  pose: CameraPose,
  fovDeg: number,
  aspect: number,
  box: PillarBoundingExtents
): { maxAbsNdcX: number; minNdcY: number; maxNdcY: number; minDepth: number } {
  const [cx, cy, cz] = pose.pos;
  const [lx, ly, lz] = pose.look;
  const fx = lx - cx;
  const fy = ly - cy;
  const fz = lz - cz;
  const fLen = Math.hypot(fx, fy, fz);
  if (fLen < 0.01) {
    return { maxAbsNdcX: 10, minNdcY: -10, maxNdcY: 10, minDepth: 0 };
  }
  const fxn = fx / fLen;
  const fyn = fy / fLen;
  const fzn = fz / fLen;

  // right = normalize(forward x worldUp(0,1,0))
  let rx = -fzn;
  let ry = 0;
  let rz = fxn;
  const rLen = Math.hypot(rx, ry, rz);
  if (rLen < 1e-4) {
    rx = 1;
    ry = 0;
    rz = 0;
  } else {
    rx /= rLen;
    rz /= rLen;
  }

  // camUp = right x forward
  const ux = ry * fzn - rz * fyn;
  const uy = rz * fxn - rx * fzn;
  const uz = rx * fyn - ry * fxn;

  const vTan = Math.tan(((clamp(fovDeg, 18, 95) * 0.5) * Math.PI) / 180);
  const hTan = vTan * Math.max(0.45, aspect);

  let maxAbsNdcX = 0;
  let minNdcY = Infinity;
  let maxNdcY = -Infinity;
  let minDepth = Infinity;

  const xs = [box.minX, box.maxX];
  const ys = [box.minY, box.maxY];
  const zs = [box.minZ, box.maxZ];

  for (const px of xs) {
    for (const py of ys) {
      for (const pz of zs) {
        const vx = px - cx;
        const vy = py - cy;
        const vz = pz - cz;
        const depth = dot3(vx, vy, vz, fxn, fyn, fzn);
        minDepth = Math.min(minDepth, depth);
        if (depth <= 0.4) {
          maxAbsNdcX = Math.max(maxAbsNdcX, 10);
          minNdcY = Math.min(minNdcY, -10);
          maxNdcY = Math.max(maxNdcY, 10);
          continue;
        }
        const camX = dot3(vx, vy, vz, rx, ry, rz);
        const camY = dot3(vx, vy, vz, ux, uy, uz);
        const ndcX = camX / (depth * hTan);
        const ndcY = camY / (depth * vTan);
        maxAbsNdcX = Math.max(maxAbsNdcX, Math.abs(ndcX));
        minNdcY = Math.min(minNdcY, ndcY);
        maxNdcY = Math.max(maxNdcY, ndcY);
      }
    }
  }

  return { maxAbsNdcX, minNdcY, maxNdcY, minDepth };
}

export function checkPillarInSafeMargin(
  pose: CameraPose,
  fovDeg: number,
  aspect: number,
  placement: PillarPlacement,
  pillarHeight: number,
  entry: RankingItem | null,
  widthScale = 1,
  theme?: string,
  flagSizeScale = 1.0,
  rankSizeScale = 1.0,
  safeLimit = 0.9,
  maxTopLimit?: number
): boolean {
  const topLimit = maxTopLimit ?? safeLimit;
  const box = computePillarVisualBox(
    placement,
    pillarHeight,
    entry,
    aspect,
    widthScale,
    theme,
    flagSizeScale,
    rankSizeScale
  );
  const ext = measurePosePillarNdcExtents(pose, fovDeg, aspect, box);
  return (
    ext.minDepth > 1.0 &&
    ext.maxAbsNdcX <= safeLimit &&
    ext.maxNdcY <= topLimit &&
    ext.minNdcY >= -0.95
  );
}

/**
 * Guarantees active target pillar (body, flag, name, value, rank number, and fact card)
 * fits inside a 5% safe margin ([-0.90, +0.90] NDC) — or stricter top margin via maxTopLimit
 * (e.g. 0.84 for 8% top clearance) — by tilting pitch and backing camera out only as much as needed.
 */
export function ensureSafePillarFraming(
  pose: CameraPose,
  fovDeg: number,
  aspect: number,
  targetX: number,
  targetZ: number,
  pillarHeight: number,
  pillarWidth: number,
  flagSizeScale = 1.0,
  entry: RankingItem | null = null,
  theme?: string,
  rankSizeScale = 1.0,
  safeLimit = 0.89,
  maxTopLimit?: number
): CameraPose {
  const topLimit = maxTopLimit ?? safeLimit;
  const bottomLimit = maxTopLimit !== undefined ? Math.max(0.92, safeLimit) : safeLimit;
  const widthScale = Math.max(0.15, pillarWidth / 4.8);
  const pseudoPlacement: PillarPlacement = {
    x: targetX,
    z: targetZ,
    rotY: 0,
    row: 0,
    col: 0,
    dir: -1,
  };
  const box = computePillarVisualBox(
    pseudoPlacement,
    pillarHeight,
    entry,
    aspect,
    widthScale,
    theme,
    flagSizeScale,
    rankSizeScale
  );

  let cur: CameraPose = {
    pos: [pose.pos[0], pose.pos[1], pose.pos[2]],
    look: [pose.look[0], pose.look[1], pose.look[2]],
  };

  for (let iter = 0; iter < 8; iter++) {
    let ext = measurePosePillarNdcExtents(cur, fovDeg, aspect, box);
    const fitsY = ext.maxNdcY <= topLimit && ext.minNdcY >= -bottomLimit;
    if (ext.minDepth >= 1.5 && ext.maxAbsNdcX <= safeLimit && fitsY) {
      return cur;
    }

    const dx = cur.pos[0] - cur.look[0];
    const dy = cur.pos[1] - cur.look[1];
    const dz = cur.pos[2] - cur.look[2];
    const dist = Math.max(1.5, Math.hypot(dx, dy, dz));
    const vTan = Math.tan(((clamp(fovDeg, 18, 95) * 0.5) * Math.PI) / 180);

    // Tilt up / recenter vertical aim FIRST so badge top clearance never forces excess pull-back
    let nextLookY = cur.look[1];
    const spanY = ext.maxNdcY - ext.minNdcY;
    const targetMidY = (topLimit - bottomLimit) * 0.5;
    const yHalfBudget = (topLimit + bottomLimit) * 0.5;
    if (ext.minDepth > 1.2 && Number.isFinite(spanY) && spanY < yHalfBudget * 1.96) {
      const midNdcY = 0.5 * (ext.maxNdcY + ext.minNdcY) - targetMidY;
      if (Math.abs(midNdcY) > 0.02) {
        nextLookY = clamp(
          cur.look[1] + midNdcY * dist * vTan * 0.9,
          0.5,
          box.maxY * 0.85
        );
      }
    } else if (ext.minDepth <= 1.2 || !fitsY) {
      const midBoxY = box.maxY * 0.48;
      nextLookY = lerp(cur.look[1], midBoxY, 0.55);
    }

    if (Math.abs(nextLookY - cur.look[1]) > 1e-3) {
      const centered: CameraPose = {
        pos: [...cur.pos],
        look: [cur.look[0], nextLookY, cur.look[2]],
      };
      ext = measurePosePillarNdcExtents(centered, fovDeg, aspect, box);
      if (
        ext.minDepth >= 1.5 &&
        ext.maxAbsNdcX <= safeLimit &&
        ext.maxNdcY <= topLimit &&
        ext.minNdcY >= -bottomLimit
      ) {
        return centered;
      }
      cur = centered;
    }

    const centeredDy = cur.pos[1] - nextLookY;
    const topRatio = ext.maxNdcY > topLimit ? ext.maxNdcY / topLimit : 1.0;
    const botRatio = ext.minNdcY < -bottomLimit ? -ext.minNdcY / bottomLimit : 1.0;
    const maxViolation = Math.max(
      ext.minDepth < 1.5 ? 1.38 : 1.0,
      ext.maxAbsNdcX / safeLimit,
      topRatio,
      botRatio
    );
    const scale = clamp(maxViolation * 1.02, 1.0, 4.0);
    // Keep low-angle cameras from diving downward into the floor when scaling back
    const nextPosY =
      centeredDy >= 0
        ? nextLookY + centeredDy * scale
        : Math.max(cur.pos[1], nextLookY + centeredDy * lerp(1.0, scale, 0.25));
    cur = {
      pos: [
        cur.look[0] + dx * scale,
        Math.max(1.25, nextPosY),
        cur.look[2] + dz * scale,
      ],
      look: [cur.look[0], nextLookY, cur.look[2]],
    };
  }
  return cur;
}

function ensureOverviewSafeFraming(
  pose: CameraPose,
  fovDeg: number,
  aspect: number,
  targetHeights: number[],
  placements: PillarPlacement[],
  entries: RankingItem[],
  widthScales: number[] | undefined,
  theme: string | undefined,
  flagSizeScale: number,
  rankSizeScale: number
): CameraPose {
  if (placements.length === 0) return pose;
  const boxes = placements.map((p, i) => {
    const boost = p.scaleBoost ?? 1;
    return computePillarVisualBox(
      p,
      (targetHeights[i] ?? 5) * boost,
      entries[i] ?? null,
      aspect,
      (widthScales?.[i] ?? 1) * boost,
      theme,
      flagSizeScale,
      rankSizeScale
    );
  });

  const sideLimit = 0.91;
  const topLimit = 0.89;
  const botLimit = 0.92;
  let cur: CameraPose = {
    pos: [pose.pos[0], pose.pos[1], pose.pos[2]],
    look: [pose.look[0], pose.look[1], pose.look[2]],
  };

  for (let iter = 0; iter < 6; iter++) {
    let maxAbsX = 0;
    let maxTop = -Infinity;
    let minBot = Infinity;
    let minDepth = Infinity;
    for (const box of boxes) {
      const ext = measurePosePillarNdcExtents(cur, fovDeg, aspect, box);
      maxAbsX = Math.max(maxAbsX, ext.maxAbsNdcX);
      maxTop = Math.max(maxTop, ext.maxNdcY);
      minBot = Math.min(minBot, ext.minNdcY);
      minDepth = Math.min(minDepth, ext.minDepth);
    }

    if (minDepth >= 1.5 && maxAbsX <= sideLimit && maxTop <= topLimit && minBot >= -botLimit) {
      return cur;
    }

    const dx = cur.pos[0] - cur.look[0];
    const dy = cur.pos[1] - cur.look[1];
    const dz = cur.pos[2] - cur.look[2];
    const dist = Math.max(2, Math.hypot(dx, dy, dz));
    const vTan = Math.tan(((clamp(fovDeg, 18, 95) * 0.5) * Math.PI) / 180);

    let nextLookY = cur.look[1];
    const spanY = maxTop - minBot;
    if (minDepth > 1.2 && Number.isFinite(spanY) && spanY < (topLimit + botLimit) * 0.95) {
      const midNdcY = 0.5 * (maxTop + minBot) - (topLimit - botLimit) * 0.5;
      if (Math.abs(midNdcY) > 0.02) {
        nextLookY = Math.max(1.0, cur.look[1] + midNdcY * dist * vTan * 0.85);
      }
    }
    if (Math.abs(nextLookY - cur.look[1]) > 1e-3) {
      cur = { pos: [...cur.pos], look: [cur.look[0], nextLookY, cur.look[2]] };
      maxAbsX = 0;
      maxTop = -Infinity;
      minBot = Infinity;
      minDepth = Infinity;
      for (const box of boxes) {
        const ext = measurePosePillarNdcExtents(cur, fovDeg, aspect, box);
        maxAbsX = Math.max(maxAbsX, ext.maxAbsNdcX);
        maxTop = Math.max(maxTop, ext.maxNdcY);
        minBot = Math.min(minBot, ext.minNdcY);
        minDepth = Math.min(minDepth, ext.minDepth);
      }
      if (minDepth >= 1.5 && maxAbsX <= sideLimit && maxTop <= topLimit && minBot >= -botLimit) {
        return cur;
      }
    }

    const centeredDy = cur.pos[1] - cur.look[1];
    const violation = Math.max(
      minDepth < 1.5 ? 1.4 : 1.0,
      maxAbsX / sideLimit,
      maxTop > topLimit ? maxTop / topLimit : 1.0,
      minBot < -botLimit ? -minBot / botLimit : 1.0
    );
    const scale = clamp(violation * 1.02, 1.0, 4.0);
    cur = {
      pos: [
        cur.look[0] + (cur.pos[0] - cur.look[0]) * scale,
        Math.max(2.0, cur.look[1] + centeredDy * scale),
        cur.look[2] + (cur.pos[2] - cur.look[2]) * scale,
      ],
      look: [...cur.look],
    };
  }
  return cur;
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

function computeSplineTangents(values: number[], times: number[], monotone: boolean): number[] {
  const n = values.length;
  const v = new Array<number>(n).fill(0);
  if (n < 2) return v;

  v[0] = ((values[1] - values[0]) / Math.max(0.001, times[1] - times[0])) * 0.6;
  v[n - 1] =
    ((values[n - 1] - values[n - 2]) / Math.max(0.001, times[n - 1] - times[n - 2])) * 0.6;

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

interface SplineKeyframe {
  time: number;
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
  ease?: 'smooth' | 'linear' | 'easeIn' | 'easeOut';
}

interface PreparedSpline {
  keys: SplineKeyframe[];
  vPx: number[];
  vPy: number[];
  vPz: number[];
  vLx: number[];
  vLy: number[];
  vLz: number[];
  vFov: number[];
}

function prepareContinuousSpline(keys: SplineKeyframe[], monotone: boolean): PreparedSpline {
  const times = keys.map((k) => k.time);
  return {
    keys,
    vPx: computeSplineTangents(
      keys.map((k) => k.pos[0]),
      times,
      monotone
    ),
    vPy: computeSplineTangents(
      keys.map((k) => k.pos[1]),
      times,
      true
    ),
    vPz: computeSplineTangents(
      keys.map((k) => k.pos[2]),
      times,
      true
    ),
    vLx: computeSplineTangents(
      keys.map((k) => k.look[0]),
      times,
      monotone
    ),
    vLy: computeSplineTangents(
      keys.map((k) => k.look[1]),
      times,
      true
    ),
    vLz: computeSplineTangents(
      keys.map((k) => k.look[2]),
      times,
      true
    ),
    vFov: computeSplineTangents(
      keys.map((k) => k.fov),
      times,
      true
    ),
  };
}

function applySegmentEase(u: number, ease?: 'smooth' | 'linear' | 'easeIn' | 'easeOut'): number {
  if (ease === 'linear') return u;
  if (ease === 'easeIn') return u * u * (2 - u * 0.5 > 0 ? u : 1); // smooth cubic in
  if (ease === 'easeOut') return 1 - Math.pow(1 - u, 2.4);
  return u;
}

function evaluatePreparedSpline(
  spline: PreparedSpline,
  t: number,
  useSegmentEase = false
): { pos: [number, number, number]; look: [number, number, number]; fov: number } {
  const { keys } = spline;
  if (keys.length === 0) {
    return { pos: [0, 8, 22], look: [0, 3, 0], fov: 44 };
  }
  if (t <= keys[0].time || keys.length === 1) {
    return {
      pos: [...keys[0].pos],
      look: [...keys[0].look],
      fov: keys[0].fov,
    };
  }
  const last = keys[keys.length - 1];
  if (t >= last.time) {
    return {
      pos: [...last.pos],
      look: [...last.look],
      fov: last.fov,
    };
  }

  let lo = 0;
  let hi = keys.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (keys[mid].time <= t) lo = mid;
    else hi = mid - 1;
  }
  const seg = lo;
  const a = keys[seg];
  const b = keys[seg + 1];
  const dt = Math.max(0.0005, b.time - a.time);
  const rawU = clamp((t - a.time) / dt, 0, 1);

  if (useSegmentEase && a.ease && a.ease !== 'smooth') {
    const u =
      a.ease === 'linear'
        ? rawU
        : a.ease === 'easeIn'
          ? rawU * rawU
          : 1 - (1 - rawU) * (1 - rawU);
    return {
      pos: [lerp(a.pos[0], b.pos[0], u), lerp(a.pos[1], b.pos[1], u), lerp(a.pos[2], b.pos[2], u)],
      look: [lerp(a.look[0], b.look[0], u), lerp(a.look[1], b.look[1], u), lerp(a.look[2], b.look[2], u)],
      fov: lerp(a.fov, b.fov, u),
    };
  }

  const u = useSegmentEase ? applySegmentEase(rawU, a.ease) : rawU;
  return {
    pos: [
      cubicHermite(a.pos[0], b.pos[0], spline.vPx[seg] * dt, spline.vPx[seg + 1] * dt, u),
      Math.max(1.1, cubicHermite(a.pos[1], b.pos[1], spline.vPy[seg] * dt, spline.vPy[seg + 1] * dt, u)),
      cubicHermite(a.pos[2], b.pos[2], spline.vPz[seg] * dt, spline.vPz[seg + 1] * dt, u),
    ],
    look: [
      cubicHermite(a.look[0], b.look[0], spline.vLx[seg] * dt, spline.vLx[seg + 1] * dt, u),
      cubicHermite(a.look[1], b.look[1], spline.vLy[seg] * dt, spline.vLy[seg + 1] * dt, u),
      cubicHermite(a.look[2], b.look[2], spline.vLz[seg] * dt, spline.vLz[seg + 1] * dt, u),
    ],
    fov: clamp(
      cubicHermite(a.fov, b.fov, spline.vFov[seg] * dt, spline.vFov[seg + 1] * dt, u),
      20,
      80
    ),
  };
}

/**
 * Continuous C∞ speed modulation within each pillar slot: slows smoothly to ~(1 - slowdown)
 * around pillar center (~35% at default 65% slowdown), recovers smoothly between pillars,
 * and gives Top 3 + #1 progressively slower passes without ever halting to zero.
 */
function buildContinuousSpeedLookup(
  tl: TimelineInfo,
  slowdownPct: number,
  easeAmount: number,
  count: number
): (t: number) => number {
  const slowdown = clamp(slowdownPct / 100, 0, 0.85);
  const easeNorm = clamp(easeAmount / 100, 0, 1);
  if (tl.slotStarts.length === 0 || slowdown < 0.02 || easeNorm < 0.02) {
    return (t: number) => t;
  }

  // Precompute normalized cumulative integral table per pillar slot (64 steps each)
  const SUB = 48;
  const slotTables: Float64Array[] = [];
  for (let i = 0; i < tl.slotStarts.length; i++) {
    const dur = Math.max(0.1, tl.slotDurs[i]);
    const rankFromTop = count - 1 - i;
    const rankSlowExtra =
      rankFromTop === 0 ? 0.12 : rankFromTop === 1 ? 0.07 : rankFromTop === 2 ? 0.04 : 0;
    const dip = clamp((slowdown + rankSlowExtra) * (0.45 + 0.55 * easeNorm), 0, 0.88);
    const sigma = rankFromTop === 0 ? 0.24 : rankFromTop < 3 ? 0.21 : 0.18;
    const focusFrac = 0.56;

    const tbl = new Float64Array(SUB + 1);
    let acc = 0;
    for (let s = 0; s <= SUB; s++) {
      const u = s / SUB;
      const d = (u - focusFrac) / sigma;
      const spd = 1.0 - dip * Math.exp(-0.5 * d * d);
      if (s > 0) {
        const uPrev = (s - 1) / SUB;
        const dPrev = (uPrev - focusFrac) / sigma;
        const spdPrev = 1.0 - dip * Math.exp(-0.5 * dPrev * dPrev);
        acc += 0.5 * (spd + spdPrev) * (1 / SUB);
      }
      tbl[s] = acc;
    }
    const totalArea = Math.max(1e-5, tbl[SUB]);
    for (let s = 0; s <= SUB; s++) {
      tbl[s] = (tbl[s] / totalArea) * dur;
    }
    slotTables.push(tbl);
  }

  return (t: number) => {
    if (t <= tl.pillarStart || t >= tl.spotlightStart) return t;
    let idx = 0;
    for (let i = tl.slotStarts.length - 1; i >= 0; i--) {
      if (t >= tl.slotStarts[i]) {
        idx = i;
        break;
      }
    }
    const start = tl.slotStarts[idx];
    const dur = Math.max(0.1, tl.slotDurs[idx]);
    const localU = clamp((t - start) / dur, 0, 1);
    const fIdx = localU * SUB;
    const k0 = Math.min(SUB - 1, Math.floor(fIdx));
    const frac = fIdx - k0;
    const tbl = slotTables[idx];
    return start + lerp(tbl[k0], tbl[k0 + 1], frac);
  };
}

function applyFovDistanceScale(pose: CameraPose, fromFov: number, toFov: number): CameraPose {
  if (Math.abs(fromFov - toFov) < 0.1) return pose;
  const ratio =
    Math.tan(((clamp(fromFov, 20, 80) * 0.5) * Math.PI) / 180) /
    Math.max(0.1, Math.tan(((clamp(toFov, 20, 80) * 0.5) * Math.PI) / 180));
  const dx = pose.pos[0] - pose.look[0];
  const dy = pose.pos[1] - pose.look[1];
  const dz = pose.pos[2] - pose.look[2];
  return {
    pos: [
      pose.look[0] + dx * ratio,
      Math.max(1.4, pose.look[1] + dy * ratio),
      pose.look[2] + dz * ratio,
    ],
    look: [...pose.look],
  };
}

function applyUserDistanceHeightTilt(
  pose: CameraPose,
  distanceScale: number,
  heightOffset: number,
  tiltOffsetDeg: number
): CameraPose {
  let [cx, cy, cz] = pose.pos;
  let [lx, ly, lz] = pose.look;

  if (Math.abs(distanceScale - 1.0) > 0.002) {
    const dx = cx - lx;
    const dy = cy - ly;
    const dz = cz - lz;
    cx = lx + dx * distanceScale;
    cy = Math.max(1.25, ly + dy * distanceScale);
    cz = lz + dz * distanceScale;
  }

  if (Math.abs(heightOffset) > 0.01) {
    cy = Math.max(1.25, cy + heightOffset);
  }

  if (Math.abs(tiltOffsetDeg) > 0.05) {
    const horizDist = Math.max(2.0, Math.hypot(cx - lx, cz - lz));
    const curPitchRad = Math.atan2(ly - cy, horizDist);
    const nextPitchRad = clamp(
      curPitchRad + (tiltOffsetDeg * Math.PI) / 180,
      -0.95,
      0.95
    );
    ly = Math.max(0.2, cy + horizDist * Math.tan(nextPitchRad));
  }

  return {
    pos: [cx, cy, cz],
    look: [lx, ly, lz],
  };
}

function computeWindowOverviewPose(
  startIdx: number,
  endIdx: number,
  targetHeights: number[],
  placements: PillarPlacement[],
  entries: RankingItem[],
  aspect: number,
  fovDeg: number,
  widthScales?: number[],
  theme?: string,
  flagSizeScale = 1.0,
  rankSizeScale = 1.0
): CameraPose {
  const s = clamp(startIdx, 0, Math.max(0, placements.length - 1));
  const e = clamp(endIdx, s, Math.max(0, placements.length - 1));
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let maxTopY = 0;

  for (let i = s; i <= e; i++) {
    const box = computePillarVisualBox(
      placements[i],
      targetHeights[i] ?? 5,
      entries[i] ?? null,
      aspect,
      widthScales?.[i] ?? 1,
      theme,
      flagSizeScale,
      rankSizeScale
    );
    minX = Math.min(minX, box.minX);
    maxX = Math.max(maxX, box.maxX);
    minZ = Math.min(minZ, box.minZ);
    maxZ = Math.max(maxZ, box.maxZ);
    maxTopY = Math.max(maxTopY, box.maxY);
  }

  const centerX = (minX + maxX) * 0.5;
  const centerZ = (minZ + maxZ) * 0.5;
  const spanX = Math.max(14, maxX - minX);
  const vTan = Math.tan(((fovDeg * 0.5) * Math.PI) / 180);
  const hTan = vTan * Math.max(0.45, aspect);
  const safeFill = 0.88; // leaves 5%+ safe margin without pushing way back

  const distX = (spanX * 0.5) / (safeFill * hTan);
  const lookY = maxTopY * 0.49;
  const halfSpanY = Math.max(maxTopY - lookY, lookY) + 0.25;
  const distY = halfSpanY / (safeFill * vTan);
  const dist = Math.max(distX, distY, 18);
  const depthLift = Math.max(0, maxZ - minZ) * 0.22;
  const camY = Math.max(lookY + dist * 0.13 + depthLift, 5.6);

  // Subtle +8° rightward bias so sun-lit front & darker side faces remain crisp
  const yaw = (8 * Math.PI) / 180;
  let pose: CameraPose = {
    pos: [centerX + dist * Math.sin(yaw), camY, maxZ + dist * Math.cos(yaw)],
    look: [centerX, lookY, centerZ],
  };

  // Verify every pillar in the 6-8 window clears 5% safe margin
  for (let i = s; i <= e; i++) {
    pose = ensureSafePillarFraming(
      pose,
      fovDeg,
      aspect,
      placements[i].x,
      placements[i].z,
      targetHeights[i] ?? 5,
      4.8 * (widthScales?.[i] ?? 1),
      flagSizeScale,
      entries[i] ?? null,
      theme,
      rankSizeScale,
      0.895
    );
  }
  return pose;
}

export interface CameraPathSample {
  t: number;
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
  roll?: number;
  speed: number;
  activeIdx: number;
  highlightIdx: number;
  highlightWeight: number;
}

export interface CompiledCameraPath {
  style: CameraStyleId;
  effectiveStyle: CameraStyleId;
  directorEnabled?: boolean;
  directorPlan?: CameraDirectorPlan;
  dt: number;
  totalDuration: number;
  samples: CameraPathSample[];
  keyframeTimes: number[];
  keyframePositions: Array<[number, number, number]>;
  cutsCount: number;
  cutsPerMinute: number;
  maxConsecutiveSpeedDelta: number;
}

export function findActivePillarIdxAtTime(t: number, tl: TimelineInfo): number {
  if (tl.slotStarts.length === 0) return 0;
  for (let i = tl.slotStarts.length - 1; i >= 0; i--) {
    if (t >= tl.slotStarts[i]) return i;
  }
  return 0;
}

function buildStaticWideWindows(count: number): Array<{ start: number; end: number }> {
  if (count <= 8) return [{ start: 0, end: Math.max(0, count - 1) }];
  const numWindows = Math.max(2, Math.ceil(count / 7));
  const windows: Array<{ start: number; end: number }> = [];
  let cursor = 0;
  for (let w = 0; w < numWindows; w++) {
    const remainingItems = count - cursor;
    const remainingWin = numWindows - w;
    const size = Math.ceil(remainingItems / remainingWin);
    windows.push({ start: cursor, end: Math.min(count - 1, cursor + size - 1) });
    cursor += size;
  }
  return windows;
}

function stepCriticallyDampedVec3(
  pos: [number, number, number],
  vel: [number, number, number],
  target: [number, number, number],
  smoothTime: number,
  dt: number,
  maxAccel: number
): void {
  const st = Math.max(0.02, smoothTime);
  const omega = 2.0 / st;
  const x = omega * dt;
  const exp = 1.0 / (1.0 + x + 0.48 * x * x + 0.235 * x * x * x);

  for (let axis = 0; axis < 3; axis++) {
    const change = pos[axis] - target[axis];
    const temp = (vel[axis] + omega * change) * dt;
    const rawVel = (vel[axis] - omega * temp) * exp;
    // Acceleration limiter
    const maxDv = maxAccel * dt;
    const clampedVel =
      rawVel > vel[axis] + maxDv
        ? vel[axis] + maxDv
        : rawVel < vel[axis] - maxDv
          ? vel[axis] - maxDv
          : rawVel;
    const nextPos = target[axis] + (change + temp) * exp;
    // Keep velocity aligned with step when acceleration limit clipped sharply
    vel[axis] = clampedVel;
    pos[axis] =
      Math.abs(rawVel - clampedVel) > 1e-4 ? pos[axis] + clampedVel * dt : nextPos;
  }
}

/**
 * Critically damped spring with explicit acceleration AND jerk limits so
 * camera starts, stops, and style transitions have zero harsh kicks or pops.
 */
function stepJerkLimitedCriticallyDampedVec3(
  pos: [number, number, number],
  vel: [number, number, number],
  acc: [number, number, number],
  target: [number, number, number],
  smoothTime: number,
  dt: number,
  maxAccel: number,
  maxJerk: number
): void {
  const st = Math.max(0.05, smoothTime);
  const omega = 2.0 / st;
  const x = omega * dt;
  const exp = 1.0 / (1.0 + x + 0.48 * x * x + 0.235 * x * x * x);

  for (let axis = 0; axis < 3; axis++) {
    const change = pos[axis] - target[axis];
    const temp = (vel[axis] + omega * change) * dt;
    const rawVel = (vel[axis] - omega * temp) * exp;
    // Desired acceleration from critically damped response
    let desiredAcc = (rawVel - vel[axis]) / Math.max(1e-5, dt);
    // Clamp acceleration magnitude
    if (desiredAcc > maxAccel) desiredAcc = maxAccel;
    else if (desiredAcc < -maxAccel) desiredAcc = -maxAccel;
    // Clamp jerk (rate of change of acceleration)
    const maxDa = maxJerk * dt;
    const clampedAcc =
      desiredAcc > acc[axis] + maxDa
        ? acc[axis] + maxDa
        : desiredAcc < acc[axis] - maxDa
          ? acc[axis] - maxDa
          : desiredAcc;
    acc[axis] = clampedAcc;
    vel[axis] += clampedAcc * dt;
    pos[axis] += vel[axis] * dt;
  }
}

export function buildCompiledCameraPath(
  config: VideoTemplateConfig,
  tl: TimelineInfo,
  targetHeights: number[],
  placements: PillarPlacement[],
  entries: RankingItem[],
  layout: CameraLayout,
  scaleEnabled: boolean,
  aspect: number,
  widthScales?: number[]
): CompiledCameraPath {
  const dt = 1 / 60;
  const totalDuration = Math.max(1.0, tl.totalDuration);
  const nSamples = Math.max(2, Math.ceil(totalDuration * 60) + 1);
  const count = entries.length;
  const camCfg = resolveCameraSettings(config);
  const aspectMode: AspectMode = aspect < 1 ? '9:16' : '16:9';
  const caps = getCameraCapabilities(camCfg.style, aspectMode, 'auto');
  const style = caps.effectiveStyle;

  const isBoldTiles = config.theme === 'boldTiles';
  const flagSizeScale = clamp(config.flagSizeScale ?? 1.0, 0.5, 3.0);
  const rankSizeScale = clamp(config.rankSizeScale ?? 1.0, 0.6, 1.6);
  const maxH = targetHeights.reduce((m, h) => Math.max(m, h), 6);
  const defaultThemeFov = getStyleDefaultFov(style, config.theme);

  const overviewFov =
    style === 'lowHero'
      ? Math.min(camCfg.baseFov, 54)
      : getHeightAdaptiveFov(camCfg.baseFov, maxH * 0.72, style);
  let overviewPose = computeAllPillarsOverviewPose(
    targetHeights,
    placements,
    aspect,
    widthScales,
    scaleEnabled,
    config.theme,
    flagSizeScale,
    isBoldTiles ? overviewFov : undefined
  );
  if (!isBoldTiles) {
    overviewPose = applyFovDistanceScale(overviewPose, 44, overviewFov);
  }
  if (Math.abs(camCfg.distanceScale - 1) < 0.35 && Math.abs(camCfg.tiltOffsetDeg) < 12) {
    overviewPose = ensureOverviewSafeFraming(
      overviewPose,
      overviewFov,
      aspect,
      targetHeights,
      placements,
      entries,
      widthScales,
      config.theme,
      flagSizeScale,
      rankSizeScale
    );
  }
  overviewPose = applyUserDistanceHeightTilt(
    overviewPose,
    camCfg.distanceScale,
    camCfg.heightOffset * 0.5,
    camCfg.tiltOffsetDeg * 0.4
  );

  const layoutSettings = resolvePillarLayoutSettings(config);
  const rowContext = {
    allPlacements: placements,
    allHeights: targetHeights,
    allWidthScales: widthScales,
  };

  // Base per-pillar architectural poses (guarantees row clearance + base framing)
  const basePillarPoses = entries.map((entry, idx) =>
    computeCameraPoseForPillar(
      idx,
      targetHeights[idx],
      placements[idx],
      entry,
      layout,
      aspect,
      widthScales ? widthScales[idx] : 1,
      count,
      config.theme,
      flagSizeScale,
      rowContext,
      rankSizeScale
    )
  );

  const rawPoses: Array<{ pos: [number, number, number]; look: [number, number, number]; fov: number }> =
    new Array(nSamples);
  const rawRolls = new Float32Array(nSamples);
  const highlightIdxArr = new Int32Array(nSamples);
  const highlightWeightArr = new Float32Array(nSamples);

  const keyframeTimes: number[] = [];
  const keyframePositions: Array<[number, number, number]> = [];
  let cutsCount = 0;

  const directorActive = isCameraDirectorActive(config) && count > 0;
  const directorBaseFov = getDirectorFixedFov(aspect);
  let compiledDirectorPlan: CameraDirectorPlan | undefined;

  const hasOpening = scaleEnabled || (isBoldTiles && tl.scaleDur > 0);
  const safeWrap = (
    pose: CameraPose,
    fov: number,
    idx: number,
    limit = 0.875,
    maxTopLimit?: number
  ): CameraPose => {
    const p = placements[idx];
    if (!p) return pose;
    const boost = p.scaleBoost ?? 1;
    return ensureSafePillarFraming(
      pose,
      fov,
      aspect,
      p.x,
      p.z,
      (targetHeights[idx] ?? 5) * boost,
      4.8 * (widthScales?.[idx] ?? 1) * boost,
      flagSizeScale,
      entries[idx] ?? null,
      config.theme,
      rankSizeScale,
      limit,
      maxTopLimit
    );
  };

  if (count === 0) {
    const fallback = getScaleEndCameraPose(aspect);
    for (let k = 0; k < nSamples; k++) {
      rawPoses[k] = { pos: [...fallback.pos], look: [...fallback.look], fov: camCfg.baseFov };
    }
  } else if (directorActive) {
    const baseDirectorPlan = buildCameraDirectorPlan(
      count,
      camCfg.directorIntensity,
      camCfg.movementSpeed,
      entries
    );
    compiledDirectorPlan = {
      ...baseDirectorPlan,
      segments: alignDirectorSegmentsToTimeline(baseDirectorPlan, tl),
    };

    // ONE fixed FOV overview matching the rest of the video (zero lens zoom on pull-back)
    let directorOverviewPose = computeAllPillarsOverviewPose(
      targetHeights,
      placements,
      aspect,
      widthScales,
      scaleEnabled,
      config.theme,
      flagSizeScale,
      directorBaseFov
    );
    if (!isBoldTiles) {
      directorOverviewPose = applyFovDistanceScale(directorOverviewPose, 44, directorBaseFov);
    }
    if (Math.abs(camCfg.distanceScale - 1) < 0.35 && Math.abs(camCfg.tiltOffsetDeg) < 12) {
      directorOverviewPose = ensureOverviewSafeFraming(
        directorOverviewPose,
        directorBaseFov,
        aspect,
        targetHeights,
        placements,
        entries,
        widthScales,
        config.theme,
        flagSizeScale,
        rankSizeScale
      );
    }
    directorOverviewPose = applyUserDistanceHeightTilt(
      directorOverviewPose,
      camCfg.distanceScale,
      camCfg.heightOffset * 0.5,
      camCfg.tiltOffsetDeg * 0.4
    );

    // Pre-apply user distance/height/tilt offsets onto base per-pillar poses and scale distance for fixed FOV
    const sourcePillarFov = isBoldTiles ? BOLD_TILES_FOV_DEG : 44;
    const directorBasePoses = basePillarPoses.map((bp) => {
      const scaled = applyFovDistanceScale(bp, sourcePillarFov, directorBaseFov);
      return applyUserDistanceHeightTilt(
        scaled,
        camCfg.distanceScale,
        camCfg.heightOffset,
        camCfg.tiltOffsetDeg
      );
    });

    // Precompute ONE continuous C^1 cubic Hermite spline for the entire video
    const directorSpline = buildDirectorCompiledSpline(
      compiledDirectorPlan,
      tl,
      directorBasePoses,
      placements,
      targetHeights,
      directorBaseFov,
      directorOverviewPose,
      isBoldTiles,
      layout,
      layoutSettings.rowSplitMode
    );
    const firstStartRaw = sampleDirectorCompiledSpline(
      directorSpline,
      tl.slotStarts[0] ?? tl.pillarStart
    );

    for (let k = 0; k < nSamples; k++) {
      const t = k * dt;
      if (hasOpening && t < tl.pillarStart) {
        const opening = tl.isUnitCubeIntro
          ? getUnitCubeIntroPoseAtTime(t, tl, aspect, 14.0, clamp(config.unitCubeSide ?? 2.0, 1, 4), {
              pos: firstStartRaw.pos,
              look: firstStartRaw.look,
            })
          : isBoldTiles && tl.scaleDur >= 4.5
            ? getBoldTilesOpeningPoseAtTime(t, tl, aspect, {
                pos: firstStartRaw.pos,
                look: firstStartRaw.look,
              })
            : getWorldScalePoseAtTime(t, tl, aspect);
        if (!isBoldTiles && t > tl.pillarStart - 0.85) {
          const u = smootherstep(tl.pillarStart - 0.85, tl.pillarStart, t);
          rawPoses[k] = {
            pos: [
              lerp(opening.pos[0], firstStartRaw.pos[0], u),
              lerp(opening.pos[1], firstStartRaw.pos[1], u),
              lerp(opening.pos[2], firstStartRaw.pos[2], u),
            ],
            look: [
              lerp(opening.look[0], firstStartRaw.look[0], u),
              lerp(opening.look[1], firstStartRaw.look[1], u),
              lerp(opening.look[2], firstStartRaw.look[2], u),
            ],
            fov: directorBaseFov,
          };
        } else {
          rawPoses[k] = { pos: [...opening.pos], look: [...opening.look], fov: directorBaseFov };
        }
        highlightIdxArr[k] = 0;
        rawRolls[k] = 0;
        continue;
      }

      const ev = sampleDirectorCompiledSpline(directorSpline, t);
      rawPoses[k] = { pos: ev.pos, look: ev.look, fov: directorBaseFov };
      rawRolls[k] = 0;
      highlightIdxArr[k] = ev.activeIdx;
    }

    // Record director segment boundaries for the optional 3D camera path overlay
    for (const seg of compiledDirectorPlan.segments) {
      const idxS = Math.min(nSamples - 1, Math.max(0, Math.round(seg.startTime / dt)));
      keyframeTimes.push(seg.startTime);
      keyframePositions.push([...rawPoses[idxS].pos]);
    }
  } else if (style === 'manualKeyframes' && camCfg.keyframes.length >= 1) {
    const sortedKfs = camCfg.keyframes;
    const keys: SplineKeyframe[] = sortedKfs.map((kf) => ({
      time: kf.time,
      pos: [...kf.pos],
      look: [...kf.look],
      fov: clamp(kf.fov ?? camCfg.baseFov, 24, 75),
      ease: kf.ease ?? 'smooth',
    }));
    const spline = prepareContinuousSpline(keys, false);
    keys.forEach((k) => {
      keyframeTimes.push(k.time);
      keyframePositions.push([...k.pos]);
    });
    for (let k = 0; k < nSamples; k++) {
      const t = k * dt;
      rawPoses[k] = evaluatePreparedSpline(spline, t, true);
      highlightIdxArr[k] = findActivePillarIdxAtTime(t, tl);
    }
  } else if (style === 'staticWide') {
    const windows = buildStaticWideWindows(count);
    const winFovs = windows.map((w) => {
      let maxWinH = 0;
      for (let i = w.start; i <= w.end; i++) {
        maxWinH = Math.max(maxWinH, targetHeights[i] ?? 5);
      }
      return getHeightAdaptiveFov(camCfg.baseFov, maxWinH, 'staticWide');
    });
    const winPoses = windows.map((w, wi) => {
      const wfov = winFovs[wi];
      let wp = computeWindowOverviewPose(
        w.start,
        w.end,
        targetHeights,
        placements,
        entries,
        aspect,
        wfov,
        widthScales,
        config.theme,
        flagSizeScale,
        rankSizeScale
      );
      wp = applyUserDistanceHeightTilt(
        wp,
        camCfg.distanceScale,
        camCfg.heightOffset,
        camCfg.tiltOffsetDeg
      );
      for (let i = w.start; i <= w.end; i++) {
        wp = safeWrap(wp, wfov, i, 0.895);
      }
      return wp;
    });
    windows.forEach((w, wi) => {
      keyframeTimes.push(tl.slotStarts[w.start] ?? tl.pillarStart);
      keyframePositions.push([...winPoses[wi].pos]);
    });

    for (let k = 0; k < nSamples; k++) {
      const t = k * dt;
      const activeIdx = findActivePillarIdxAtTime(t, tl);
      highlightIdxArr[k] = activeIdx;

      if (hasOpening && t < tl.pillarStart - 0.8) {
        const opening = tl.isUnitCubeIntro
          ? getUnitCubeIntroPoseAtTime(t, tl, aspect, 14.0, clamp(config.unitCubeSide ?? 2.0, 1, 4), winPoses[0])
          : isBoldTiles && tl.scaleDur >= 4.5
            ? getBoldTilesOpeningPoseAtTime(t, tl, aspect, winPoses[0])
            : getWorldScalePoseAtTime(t, tl, aspect);
        rawPoses[k] = { ...opening, fov: camCfg.baseFov };
        continue;
      }
      if (hasOpening && t < tl.pillarStart) {
        const opening = tl.isUnitCubeIntro
          ? getUnitCubeIntroPoseAtTime(t, tl, aspect, 14.0, clamp(config.unitCubeSide ?? 2.0, 1, 4), winPoses[0])
          : isBoldTiles && tl.scaleDur >= 4.5
            ? getBoldTilesOpeningPoseAtTime(t, tl, aspect, winPoses[0])
            : getWorldScalePoseAtTime(t, tl, aspect);
        const u = smootherstep(tl.pillarStart - 0.8, tl.pillarStart, t);
        rawPoses[k] = {
          pos: [
            lerp(opening.pos[0], winPoses[0].pos[0], u),
            lerp(opening.pos[1], winPoses[0].pos[1], u),
            lerp(opening.pos[2], winPoses[0].pos[2], u),
          ],
          look: [
            lerp(opening.look[0], winPoses[0].look[0], u),
            lerp(opening.look[1], winPoses[0].look[1], u),
            lerp(opening.look[2], winPoses[0].look[2], u),
          ],
          fov: camCfg.baseFov,
        };
        continue;
      }

      if (t >= tl.spotlightStart) {
        const overviewHoldStart = Math.min(tl.outroStart - 0.35, Math.max(tl.spotlightStart + 2.2, tl.outroStart - 1.5));
        const pullU = smootherstep(tl.spotlightStart, overviewHoldStart, t);
        const lastWp = winPoses[winPoses.length - 1];
        rawPoses[k] = {
          pos: [
            lerp(lastWp.pos[0], overviewPose.pos[0], pullU),
            lerp(lastWp.pos[1], overviewPose.pos[1], pullU),
            lerp(lastWp.pos[2], overviewPose.pos[2], pullU),
          ],
          look: [
            lerp(lastWp.look[0], overviewPose.look[0], pullU),
            lerp(lastWp.look[1], overviewPose.look[1], pullU),
            lerp(lastWp.look[2], overviewPose.look[2], pullU),
          ],
          fov: lerp(camCfg.baseFov, overviewFov, pullU),
        };
        highlightWeightArr[k] = Math.max(0, 1 - pullU * 2.5);
        continue;
      }

      // Active highlight window + smooth ease between windows when advancing chunks
      let winIdx = 0;
      for (let w = 0; w < windows.length; w++) {
        if (activeIdx >= windows[w].start && activeIdx <= windows[w].end) {
          winIdx = w;
          break;
        }
      }
      const winFov = winFovs[winIdx];
      let curWp = winPoses[winIdx];
      let curFov = winFov;
      if (winIdx > 0) {
        const boundaryT = tl.slotStarts[windows[winIdx].start];
        const glideDur = Math.min(1.15, Math.max(0.65, tl.slotDurs[windows[winIdx].start] * 0.65));
        if (t < boundaryT + glideDur) {
          const u = smoothstep(boundaryT, boundaryT + glideDur, t);
          const prevWp = winPoses[winIdx - 1];
          curWp = {
            pos: [
              lerp(prevWp.pos[0], curWp.pos[0], u),
              lerp(prevWp.pos[1], curWp.pos[1], u),
              lerp(prevWp.pos[2], curWp.pos[2], u),
            ],
            look: [
              lerp(prevWp.look[0], curWp.look[0], u),
              lerp(prevWp.look[1], curWp.look[1], u),
              lerp(prevWp.look[2], curWp.look[2], u),
            ],
          };
          curFov = lerp(winFovs[winIdx - 1], winFov, u);
        }
      }
      rawPoses[k] = { pos: [...curWp.pos], look: [...curWp.look], fov: curFov };

      // Smooth highlight pop & fade across pillar turn
      const sStart = tl.slotStarts[activeIdx];
      const sDur = Math.max(0.2, tl.slotDurs[activeIdx]);
      const localU = clamp((t - sStart) / sDur, 0, 1);
      const easeIn = smootherstep(0, 0.22, localU);
      const easeOut = activeIdx === count - 1 ? 1 : 1 - smootherstep(0.84, 1.0, localU);
      highlightWeightArr[k] = easeIn * easeOut;
    }
  } else if (style === 'cinematicCuts') {
    // 3 architectural angles (0 = Wide, 1 = Close, 2 = Low Hero) switching ONLY at pillar boundaries
    // with >= 8.2s minimum spacing (<8 cuts/min), never mid-count-up, via smooth 0.4s cross-moves.
    const buildAnglePoseForIdx = (idx: number, modeIdx: number): { pose: CameraPose; fov: number } => {
      const p = placements[idx];
      const h = targetHeights[idx] ?? 5;
      let candFov = getHeightAdaptiveFov(camCfg.baseFov, h, 'cinematicCuts');
      const base = applyFovDistanceScale(
        basePillarPoses[idx],
        isBoldTiles ? BOLD_TILES_FOV_DEG : 44,
        candFov
      );
      const dx = base.pos[0] - base.look[0];
      const dz = base.pos[2] - base.look[2];
      let cand: CameraPose = base;

      const baseHoriz = Math.max(1, Math.hypot(dx, dz));
      if (modeIdx === 0) {
        // Wide establishing angle (capped pull-back so 0.4s cross-move stays close & balanced)
        const wideScale = 1 + Math.min(0.14, 7 / baseHoriz);
        cand = {
          pos: [base.look[0] + dx * wideScale, Math.max(4.2, base.pos[1] * 1.08 + 0.8), base.look[2] + dz * wideScale],
          look: [base.look[0], base.look[1] * 0.96, base.look[2]],
        };
      } else if (modeIdx === 1) {
        // Close architectural hero shot
        cand = {
          pos: [base.look[0] + dx * 0.88, Math.max(3.4, base.pos[1] * 0.92), base.look[2] + dz * 0.88],
          look: [base.look[0], Math.max(1.5, base.look[1] * 1.01), base.look[2]],
        };
      } else {
        // Low Hero upward angle
        candFov = clamp(candFov + 10, 42, 66);
        const lowBase = applyFovDistanceScale(
          basePillarPoses[idx],
          isBoldTiles ? BOLD_TILES_FOV_DEG : 44,
          candFov
        );
        const ldx = lowBase.pos[0] - lowBase.look[0];
        const ldz = lowBase.pos[2] - lowBase.look[2];
        const horiz = Math.hypot(ldx, ldz);
        const camY = Math.max(1.9, h * 0.14);
        cand = {
          pos: [p.x + ldx * 0.92, camY, p.z + ldz * 0.92],
          look: [p.x, Math.max(camY + horiz * Math.tan((9 * Math.PI) / 180), h * 0.50), p.z],
        };
      }

      cand = applyUserDistanceHeightTilt(
        cand,
        camCfg.distanceScale,
        camCfg.heightOffset,
        camCfg.tiltOffsetDeg
      );
      return { pose: safeWrap(cand, candFov, idx, 0.89), fov: candFov };
    };

    // Assign angle mode per pillar slot with strict >= 8.2s cut cooldown (<8 cuts/min)
    const slotAngleMode = new Array<number>(count).fill(0);
    const cutEvents: Array<{ time: number; fromMode: number; toMode: number; boundaryIdx: number }> = [];
    let curMode = 1; // start Close on first reveal
    let lastCutTime = tl.pillarStart;
    slotAngleMode[0] = curMode;

    for (let i = 1; i < count; i++) {
      const boundaryT = tl.slotStarts[i];
      const sinceLast = boundaryT - lastCutTime;
      const isLast = i === count - 1;
      const isRowWrap = isMacroRowWrapTransition(
        placements,
        i - 1,
        layoutSettings.rowSplitMode,
        layout
      );
      // Ensure we never cut right on top of a count-up (the 0.4s cross-move completes BEFORE slotStarts[i]!)
      const prevCountUpEnd = tl.slotStarts[i - 1] + computeCountUpDuration(tl.slotDurs[i - 1]);
      const maxAllowedCuts = Math.max(1, Math.floor((totalDuration / 60) * 7.6));
      if (
        (!isRowWrap || isLast) &&
        cutsCount < maxAllowedCuts &&
        (sinceLast >= 8.2 || (isLast && sinceLast >= 6.8)) &&
        boundaryT - 0.45 > prevCountUpEnd
      ) {
        const nextMode = isLast ? 2 : (curMode + 1) % 3;
        cutEvents.push({ time: boundaryT, fromMode: curMode, toMode: nextMode, boundaryIdx: i });
        curMode = nextMode;
        lastCutTime = boundaryT;
        cutsCount += 1;
      }
      slotAngleMode[i] = curMode;
    }

    // Build smooth splines per angle mode so tracking during a sustained shot stays butter-smooth
    const modeSplines: PreparedSpline[] = [0, 1, 2].map((m) => {
      const keys: SplineKeyframe[] = [];
      const firstAp = buildAnglePoseForIdx(0, m);
      keys.push({ time: tl.pillarStart, pos: [...firstAp.pose.pos], look: [...firstAp.pose.look], fov: firstAp.fov });
      for (let i = 0; i < count; i++) {
        const fTime = tl.slotStarts[i] + tl.slotDurs[i] * 0.56;
        const ap = buildAnglePoseForIdx(i, m);
        const isRowWrap = isMacroRowWrapTransition(placements, i - 1, layoutSettings.rowSplitMode, layout);
        if (isRowWrap) {
          const prevKey = keys[keys.length - 1];
          const outerDir = placements[i - 1]?.dir ?? -1;
          const isSameDirReset = placements[i - 1]?.dir === placements[i]?.dir;
          keys.push({
            time: (prevKey.time + fTime) * 0.5,
            pos: [
              (prevKey.pos[0] + ap.pose.pos[0]) * 0.5 + (isSameDirReset ? 0 : outerDir * (isBoldTiles ? 11.0 : 4.2)),
              Math.max(prevKey.pos[1], ap.pose.pos[1]) + (isSameDirReset ? 3.2 : isBoldTiles ? 2.4 : 2.2),
              isSameDirReset
                ? Math.max(prevKey.pos[2], ap.pose.pos[2]) + 6.0
                : (prevKey.pos[2] + ap.pose.pos[2]) * 0.5,
            ],
            look: [
              (prevKey.look[0] + ap.pose.look[0]) * 0.5,
              (prevKey.look[1] + ap.pose.look[1]) * 0.5 + 0.5,
              (prevKey.look[2] + ap.pose.look[2]) * 0.5,
            ],
            fov: (prevKey.fov + ap.fov) * 0.5,
          });
        } else if (i > 0 && ((targetHeights[i] ?? 5) > (targetHeights[i - 1] ?? 5) * 1.15 || i === count - 1)) {
          const arrT = tl.slotStarts[i] + Math.min(0.25, tl.slotDurs[i] * 0.08);
          if (arrT > keys[keys.length - 1].time + 0.35 && arrT < fTime - 0.35) {
            keys.push({ time: arrT, pos: [...ap.pose.pos], look: [...ap.pose.look], fov: ap.fov });
          }
        }
        keys.push({ time: fTime, pos: ap.pose.pos, look: ap.pose.look, fov: ap.fov });
        if (m === slotAngleMode[i]) {
          keyframeTimes.push(fTime);
          keyframePositions.push([...ap.pose.pos]);
        }
      }
      return prepareContinuousSpline(keys, layout !== 'arc');
    });

    const firstStartPose = buildAnglePoseForIdx(0, slotAngleMode[0]);
    for (let k = 0; k < nSamples; k++) {
      const t = k * dt;
      const activeIdx = findActivePillarIdxAtTime(t, tl);
      highlightIdxArr[k] = activeIdx;

      if (hasOpening && t < tl.pillarStart) {
        const opening = tl.isUnitCubeIntro
          ? getUnitCubeIntroPoseAtTime(t, tl, aspect, 14.0, clamp(config.unitCubeSide ?? 2.0, 1, 4), firstStartPose.pose)
          : isBoldTiles && tl.scaleDur >= 4.5
            ? getBoldTilesOpeningPoseAtTime(t, tl, aspect, firstStartPose.pose)
            : getWorldScalePoseAtTime(t, tl, aspect);
        if (t > tl.pillarStart - 0.55) {
          const u = smootherstep(tl.pillarStart - 0.55, tl.pillarStart, t);
          rawPoses[k] = {
            pos: [
              lerp(opening.pos[0], firstStartPose.pose.pos[0], u),
              lerp(opening.pos[1], firstStartPose.pose.pos[1], u),
              lerp(opening.pos[2], firstStartPose.pose.pos[2], u),
            ],
            look: [
              lerp(opening.look[0], firstStartPose.pose.look[0], u),
              lerp(opening.look[1], firstStartPose.pose.look[1], u),
              lerp(opening.look[2], firstStartPose.pose.look[2], u),
            ],
            fov: lerp(getStyleDefaultFov('smoothPan', config.theme), firstStartPose.fov, u),
          };
        } else {
          rawPoses[k] = { ...opening, fov: firstStartPose.fov };
        }
        continue;
      }

      if (t >= tl.spotlightStart) {
        const lastMode = slotAngleMode[count - 1];
        const endPose = evaluatePreparedSpline(modeSplines[lastMode], tl.spotlightStart - 0.05);
        const holdEnd = Math.max(tl.spotlightStart + 1.4, tl.outroStart - 1.8);
        const u = smootherstep(tl.spotlightStart, holdEnd, t);
        rawPoses[k] = {
          pos: [
            lerp(endPose.pos[0], overviewPose.pos[0], u),
            lerp(endPose.pos[1], overviewPose.pos[1], u),
            lerp(endPose.pos[2], overviewPose.pos[2], u),
          ],
          look: [
            lerp(endPose.look[0], overviewPose.look[0], u),
            lerp(endPose.look[1], overviewPose.look[1], u),
            lerp(endPose.look[2], overviewPose.look[2], u),
          ],
          fov: lerp(endPose.fov, overviewFov, u),
        };
        continue;
      }

      // Check if within a 0.4s cross-move immediately BEFORE a cut boundary (so cut finishes before count-up starts!)
      let crossPose: { pos: [number, number, number]; look: [number, number, number]; fov: number } | null =
        null;
      for (const ce of cutEvents) {
        const crossStart = ce.time - 0.4;
        if (t >= crossStart && t <= ce.time) {
          const u = smoothstep(crossStart, ce.time, t);
          const pA = evaluatePreparedSpline(modeSplines[ce.fromMode], t);
          const pB = evaluatePreparedSpline(modeSplines[ce.toMode], t);
          crossPose = {
            pos: [lerp(pA.pos[0], pB.pos[0], u), lerp(pA.pos[1], pB.pos[1], u), lerp(pA.pos[2], pB.pos[2], u)],
            look: [lerp(pA.look[0], pB.look[0], u), lerp(pA.look[1], pB.look[1], u), lerp(pA.look[2], pB.look[2], u)],
            fov: lerp(pA.fov, pB.fov, u),
          };
          break;
        }
      }
      if (crossPose) {
        rawPoses[k] = crossPose;
      } else {
        const mode = slotAngleMode[activeIdx] ?? 1;
        rawPoses[k] = evaluatePreparedSpline(modeSplines[mode], t);
      }
    }
  } else {
    // Shared Spline Path Engine for:
    // smoothPan, dramaticReveal, flyOver, orbitFinale, lowHero, dollyZoom, handheldSubtle
    const keys: SplineKeyframe[] = [];
    const baseStyleFov = camCfg.baseFov;

    const buildPillarStyleKey = (idx: number, tKey: number, phaseOverride?: 'entry' | 'top1Low' | 'top1High'): SplineKeyframe => {
      const p = placements[idx];
      const h = targetHeights[idx] ?? 5;
      let fov = getHeightAdaptiveFov(baseStyleFov, h, style);
      const base = applyFovDistanceScale(
        basePillarPoses[idx],
        isBoldTiles ? BOLD_TILES_FOV_DEG : 44,
        fov
      );
      const dx = base.pos[0] - base.look[0];
      const dy = base.pos[1] - base.look[1];
      const dz = base.pos[2] - base.look[2];
      const baseDist = Math.max(4, Math.hypot(dx, dy, dz));
      const rankFromTop = count - 1 - idx;
      const prog = count > 1 ? idx / (count - 1) : 1;

      let pose: CameraPose = { pos: [...base.pos], look: [...base.look] };

      if (style === 'dramaticReveal') {
        const isTop3 = rankFromTop < 3;
        const pushMul = phaseOverride === 'entry' ? 0.96 : isTop3 ? 0.86 : 0.88;
        const heightScale = isTop3 ? 0.84 : 0.92;
        pose = {
          pos: [
            base.look[0] + dx * pushMul,
            Math.max(2.6, base.look[1] + dy * heightScale),
            base.look[2] + dz * pushMul,
          ],
          look: [base.look[0], base.look[1], base.look[2]],
        };
        if (idx === count - 1) {
          if (phaseOverride === 'top1Low') {
            pose = {
              pos: [p.x + dx * 0.88, Math.max(2.8, h * 0.22), p.z + dz * 0.88],
              look: [p.x, Math.max(base.look[1] * 0.96, h * 0.50), p.z],
            };
          } else if (phaseOverride === 'top1High') {
            pose = {
              pos: [p.x + dx * 0.91, Math.max(4.5, h * 0.62 + 1.4), p.z + dz * 0.91],
              look: [p.x, Math.max(base.look[1], h * 0.54), p.z],
            };
          }
        }
      } else if (style === 'flyOver') {
        // Starts elevated above local skyline looking ~28-32° down, descends along an S-curve into #1 hero
        const sCurve = smootherstep(0, 1, prog);
        const lateralSWave = Math.sin(prog * Math.PI * 2) * 3.4 * (1 - sCurve * 0.7);
        const tangentX = Math.cos(p.rotY);
        const tangentZ = -Math.sin(p.rotY);
        const normalX = Math.sin(p.rotY);
        const normalZ = Math.cos(p.rotY);

        const startFlyY = Math.max(12.5, h * 1.45, maxH * 0.75);
        const endHeroY = Math.max(2.6, h * 0.22);
        const camY = lerp(startFlyY, endHeroY, sCurve);
        const lookY = lerp(Math.max(2.0, base.look[1] * 0.78), base.look[1], sCurve);
        const targetPitchDownRad = (31 * Math.PI) / 180;
        const horizNeeded =
          camY > lookY
            ? clamp((camY - lookY) / Math.tan(targetPitchDownRad), baseDist * 0.9, baseDist * 1.25)
            : baseDist * 0.94;
        const yawRad = lerp((22 * Math.PI) / 180, (14 * Math.PI) / 180, sCurve);
        const ldx = horizNeeded * Math.sin(yawRad) + lateralSWave;
        const ldz = horizNeeded * Math.cos(yawRad);

        pose = {
          pos: [p.x + tangentX * ldx + normalX * ldz, Math.max(2.2, camY), p.z + tangentZ * ldx + normalZ * ldz],
          look: [p.x, lookY, p.z],
        };
      } else if (style === 'lowHero') {
        // Ground-hugging (~10% pillar height), looking upward ~10-12°, wide FOV (~65 default)
        const camY = Math.max(1.85, h * 0.10);
        const yawRad = (16 * Math.PI) / 180;
        const horizDist = Math.max(10.5, Math.hypot(dx, dz) * 0.90);
        const upPitchRad = (10 * Math.PI) / 180;
        const lookY = Math.max(camY + horizDist * Math.tan(upPitchRad), base.look[1] * 0.95);
        const normalX = Math.sin(p.rotY);
        const normalZ = Math.cos(p.rotY);
        const tangentX = Math.cos(p.rotY);
        const tangentZ = -Math.sin(p.rotY);
        const ldx = horizDist * Math.sin(yawRad);
        const ldz = horizDist * Math.cos(yawRad);
        pose = {
          pos: [p.x + tangentX * ldx + normalX * ldz, camY, p.z + tangentZ * ldx + normalZ * ldz],
          look: [p.x, lookY, p.z],
        };
      } else if (style === 'dollyZoom') {
        if (idx === count - 1) {
          fov = clamp(fov + 14, 46, 70);
          pose = applyFovDistanceScale(
            basePillarPoses[idx],
            isBoldTiles ? BOLD_TILES_FOV_DEG : 44,
            fov
          );
        }
      }

      pose = applyUserDistanceHeightTilt(
        pose,
        camCfg.distanceScale,
        camCfg.heightOffset,
        camCfg.tiltOffsetDeg
      );

      // Ensure legacy wide-corridor Row 1+ pillars stay cleanly behind foreground rows before safeWrap check
      if (
        !isMultiRowGridLayout(layout) &&
        layout !== 'arc' &&
        layout !== 'singleRow' &&
        p.row > 0 &&
        idx >= PILLARS_PER_ROW
      ) {
        const fg = placements[idx - PILLARS_PER_ROW];
        if (fg && pose.pos[2] > fg.z - 2.6) {
          const zShift = fg.z - 2.6 - pose.pos[2];
          pose = {
            pos: [pose.pos[0], pose.pos[1], pose.pos[2] + zShift],
            look: pose.look,
          };
        }
      }

      // Guarantee 5%+ safe margin BEFORE spline construction & damping (skip extreme manual distance/tilt distortion)
      if (Math.abs(camCfg.distanceScale - 1) < 0.35 && Math.abs(camCfg.tiltOffsetDeg) < 12) {
        const isPortraitAspect = aspect < 1;
        const baseMargin = isPortraitAspect ? 0.865 : 0.895;
        const margin = (entries[idx]?.callout?.trim().length ?? 0) > 48 ? Math.min(baseMargin, 0.88) : baseMargin;
        pose = safeWrap(pose, fov, idx, margin);
      }

      return { time: tKey, pos: pose.pos, look: pose.look, fov };
    };

    const hasCustomDurations = entries.some(
      (e) => typeof e.durationSec === 'number' && Number.isFinite(e.durationSec) && e.durationSec > 0
    );
    const hasIntroHook = tl.introDur > 0;
    const firstArriveTime = hasCustomDurations
      ? tl.slotStarts[0] + (hasIntroHook ? 0.9 : Math.min(2.2, tl.slotDurs[0] * 0.22))
      : tl.slotStarts[0] + tl.slotDurs[0] * 0.56;

    const firstFocusKey = buildPillarStyleKey(0, firstArriveTime);

    // Lead-in anchor at start (intro hook or opening or gentle approach along pan direction)
    if (hasIntroHook) {
      const p0 = placements[0];
      const hookStartX = p0.x + p0.dir * 3.2;
      const hookBackScale = 1.07;
      const hookMidPos: [number, number, number] = [
        overviewPose.look[0] + (overviewPose.pos[0] - overviewPose.look[0]) * hookBackScale,
        overviewPose.look[1] + (overviewPose.pos[1] - overviewPose.look[1]) * hookBackScale,
        overviewPose.look[2] + (overviewPose.pos[2] - overviewPose.look[2]) * hookBackScale,
      ];
      const hookMidLook: [number, number, number] = [...overviewPose.look];
      keys.push({
        time: 0,
        pos: [hookStartX, Math.max(4.6, firstFocusKey.pos[1]), firstFocusKey.pos[2] + 3.0],
        look: [p0.x + p0.dir * 4.5, Math.max(2.4, firstFocusKey.look[1]), p0.z],
        fov: firstFocusKey.fov,
      });
      keys.push({
        time: tl.introDur * 0.45,
        pos: hookMidPos,
        look: hookMidLook,
        fov: overviewFov,
      });
      keys.push({
        time: tl.pillarStart,
        pos: [...firstFocusKey.pos],
        look: [...firstFocusKey.look],
        fov: firstFocusKey.fov,
      });
    } else if (hasOpening) {
      keys.push({
        time: tl.pillarStart,
        pos: [...firstFocusKey.pos],
        look: [...firstFocusKey.look],
        fov: firstFocusKey.fov,
      });
    } else {
      const leadOffset = style === 'flyOver' ? 3.4 : 2.6;
      const approachSign = -(placements[0]?.dir ?? -1);
      keys.push({
        time: tl.pillarStart,
        pos: [
          firstFocusKey.pos[0] + approachSign * leadOffset,
          firstFocusKey.pos[1],
          firstFocusKey.pos[2] + 0.8,
        ],
        look: [firstFocusKey.look[0] + approachSign * 1.1, firstFocusKey.look[1], firstFocusKey.look[2]],
        fov: firstFocusKey.fov,
      });
    }

    for (let i = 0; i < count; i++) {
      const sStart = tl.slotStarts[i];
      const sDur = tl.slotDurs[i];
      const focusT = sStart + sDur * 0.56;

      if (style === 'orbitFinale' && i === count - 1) {
        // Smooth ~120° arc starting as we leave #2, finishing cleanly on #1's front face (+16° yaw)
        const p1 = placements[i];
        const h1 = targetHeights[i] ?? 5;
        const orbitFov = getHeightAdaptiveFov(baseStyleFov, h1, 'orbitFinale');
        const winnerFront = safeWrap(
          applyUserDistanceHeightTilt(
            applyFovDistanceScale(
              basePillarPoses[i],
              isBoldTiles ? BOLD_TILES_FOV_DEG : 44,
              orbitFov
            ),
            camCfg.distanceScale,
            camCfg.heightOffset,
            camCfg.tiltOffsetDeg
          ),
          orbitFov,
          i,
          0.89
        );
        const radius = Math.max(12, Math.hypot(winnerFront.pos[0] - p1.x, winnerFront.pos[2] - p1.z));
        const endYaw = Math.atan2(winnerFront.pos[0] - p1.x, winnerFront.pos[2] - p1.z);
        // Approach from the preceding pillar side (-X or +X) spanning ~120° cleanly across front/side
        const prevX = count >= 2 ? placements[i - 1].x : p1.x + 5;
        const approachSign = prevX < p1.x ? -1 : 1;
        const arcSpan = (120 * Math.PI) / 180;
        const startYaw = endYaw + approachSign * arcSpan * 0.72;
        const midYaw = endYaw + approachSign * arcSpan * 0.25;
        const overshootEndYaw = endYaw; // lands directly on front face

        const arcEndT = Math.min(tl.outroStart - 3.4, tl.spotlightStart + 0.35);
        const arcFracs: Array<[number, number, number]> = [
          [sStart + Math.min(0.25, sDur * 0.08), startYaw, 1.03],
          [lerp(sStart, focusT, 0.52), lerp(startYaw, midYaw, 0.55), 1.00],
          [focusT, midYaw, 0.98],
          [arcEndT, overshootEndYaw, 0.96],
        ];
        for (const [at, yaw, distMul] of arcFracs) {
          const camY = Math.max(
            winnerFront.pos[1],
            lerp(winnerFront.pos[1] * 0.95, Math.max(winnerFront.pos[1] + 1.8, h1 * 0.36), (at - sStart) / Math.max(0.5, arcEndT - sStart))
          );
          let arcPose: CameraPose = {
            pos: [
              p1.x + Math.sin(yaw) * radius * distMul,
              camY,
              p1.z + Math.cos(yaw) * radius * distMul,
            ],
            look: [p1.x, lerp(winnerFront.look[1], h1 * 0.48, 0.28), p1.z],
          };
          arcPose = safeWrap(arcPose, orbitFov, i, 0.89);
          keys.push({ time: at, pos: arcPose.pos, look: arcPose.look, fov: orbitFov });
        }
        continue;
      }

      if (style === 'dramaticReveal') {
        if (i === count - 1) {
          keys.push(buildPillarStyleKey(i, sStart + Math.min(0.35, sDur * 0.16), 'top1Low'));
          keys.push(buildPillarStyleKey(i, focusT, 'top1Low'));
          keys.push(buildPillarStyleKey(i, sStart + sDur * 0.92, 'top1High'));
        } else {
          if (i > 0) {
            keys.push(buildPillarStyleKey(i, sStart + Math.min(0.48, sDur * 0.24), 'entry'));
          }
          keys.push(buildPillarStyleKey(i, focusT));
        }
        continue;
      }

      // Row-wrap helper keyframe so multi-row turns arc cleanly outside or forward across rows
      if (isMacroRowWrapTransition(placements, i - 1, layoutSettings.rowSplitMode, layout)) {
        const prevKey = keys[keys.length - 1];
        const currKey = buildPillarStyleKey(i, focusT);
        const outerDir = placements[i - 1]?.dir ?? -1;
        const isSameDirReset = placements[i - 1]?.dir === placements[i]?.dir;
        const midTime = (prevKey.time + currKey.time) * 0.5;
        keys.push({
          time: midTime,
          pos: [
            (prevKey.pos[0] + currKey.pos[0]) * 0.5 + (isSameDirReset ? 0 : outerDir * (isBoldTiles ? 11.0 : 4.2)),
            Math.max(prevKey.pos[1], currKey.pos[1]) + (isSameDirReset ? 3.2 : isBoldTiles ? 2.4 : 2.2),
            isSameDirReset
              ? Math.max(prevKey.pos[2], currKey.pos[2]) + 6.0
              : (prevKey.pos[2] + currKey.pos[2]) * 0.5,
          ],
          look: [
            (prevKey.look[0] + currKey.look[0]) * 0.5,
            (prevKey.look[1] + currKey.look[1]) * 0.5 + 0.5,
            (prevKey.look[2] + currKey.look[2]) * 0.5,
          ],
          fov: (prevKey.fov + currKey.fov) * 0.5,
        });
        keys.push(currKey);
        continue;
      }

      if (style === 'dollyZoom' && i === count - 1) {
        // Dolly zoom over ~3s around #1 reveal: move camera back while narrowing FOV, keeping apparent size steady!
        const p1 = placements[i];
        const h1 = targetHeights[i] ?? 5;
        const refFov = getHeightAdaptiveFov(baseStyleFov, h1, 'dollyZoom');
        const b1 = applyUserDistanceHeightTilt(
          applyFovDistanceScale(
            basePillarPoses[i],
            isBoldTiles ? BOLD_TILES_FOV_DEG : 44,
            refFov
          ),
          camCfg.distanceScale,
          camCfg.heightOffset,
          camCfg.tiltOffsetDeg
        );
        const heroPose = safeWrap(
          {
            pos: [
              p1.x + (b1.pos[0] - b1.look[0]) * 0.92,
              b1.pos[1],
              p1.z + (b1.pos[2] - b1.look[2]) * 0.92,
            ],
            look: [p1.x, Math.max(b1.look[1], h1 * 0.50), p1.z],
          },
          refFov,
          i,
          0.89
        );
        const dollyDur = Math.min(3.3, sDur * 0.88);
        const dStart = sStart + 0.15;
        const dEnd = Math.min(tl.spotlightStart + 0.25, dStart + dollyDur);
        const startFov = clamp(refFov + 14, 52, 70);
        const endFov = clamp(refFov - 6, 30, 46);

        const steps = 4;
        for (let s = 0; s <= steps; s++) {
          const frac = s / steps;
          const curFov = lerp(startFov, endFov, smootherstep(0, 1, frac));
          let dPose = applyFovDistanceScale(heroPose, refFov, curFov);
          dPose = {
            pos: dPose.pos,
            look: [p1.x, heroPose.look[1], p1.z],
          };
          dPose = safeWrap(dPose, curFov, i, 0.89);
          keys.push({
            time: lerp(dStart, dEnd, frac),
            pos: dPose.pos,
            look: dPose.look,
            fov: curFov,
          });
        }
        continue;
      }

      if (hasCustomDurations) {
        const p = placements[i];
        const arriveT =
          i === 0 && hasIntroHook
            ? sStart + 0.9
            : sStart + Math.min(2.2, sDur * 0.22);
        const departT = sStart + sDur - Math.min(2.0, sDur * 0.16);
        const arriveKey = buildPillarStyleKey(i, arriveT);
        if (departT - arriveT >= 2.2) {
          const driftX = p.dir * 0.28;
          if (entries[i]?.isMysteryReveal) {
            const holdSec = Math.max(3.0, entries[i]?.revealHoldSec ?? 3.0);
            const holdEndT = Math.min(departT - 0.8, arriveT + holdSec + 0.6);
            keys.push({
              ...arriveKey,
              pos: [arriveKey.pos[0] - driftX * 0.5, arriveKey.pos[1], arriveKey.pos[2]],
              look: [arriveKey.look[0] - driftX * 0.35, arriveKey.look[1], arriveKey.look[2]],
            });
            if (holdEndT > arriveT + 0.6) {
              keys.push({
                ...arriveKey,
                time: holdEndT,
                pos: [arriveKey.pos[0] + driftX * 0.15, arriveKey.pos[1], arriveKey.pos[2] - 0.25],
                look: [arriveKey.look[0] + driftX * 0.1, arriveKey.look[1], arriveKey.look[2]],
              });
            }
            keys.push({
              ...arriveKey,
              time: departT,
              pos: [arriveKey.pos[0] + driftX * 0.75, arriveKey.pos[1], Math.max(8, arriveKey.pos[2] - 1.15)],
              look: [arriveKey.look[0] + driftX * 0.5, arriveKey.look[1], arriveKey.look[2]],
            });
          } else {
            keys.push({
              ...arriveKey,
              pos: [arriveKey.pos[0] - driftX * 0.5, arriveKey.pos[1], arriveKey.pos[2]],
              look: [arriveKey.look[0] - driftX * 0.35, arriveKey.look[1], arriveKey.look[2]],
            });
            keys.push({
              ...arriveKey,
              time: departT,
              pos: [arriveKey.pos[0] + driftX * 0.5, arriveKey.pos[1], arriveKey.pos[2]],
              look: [arriveKey.look[0] + driftX * 0.35, arriveKey.look[1], arriveKey.look[2]],
            });
          }
        } else {
          keys.push(arriveKey);
        }
        continue;
      }

      if (i === count - 1 && !isMacroRowWrapTransition(placements, i - 1, layoutSettings.rowSplitMode, layout)) {
        const arrT = sStart + Math.min(0.45, sDur * 0.14);
        if (arrT > keys[keys.length - 1].time + 0.2 && arrT < focusT - 0.2) {
          keys.push(buildPillarStyleKey(i, arrT));
        }
      }
      keys.push(buildPillarStyleKey(i, focusT));
    }

    // Overview / spotlight finale & hold keyframes
    const lastKey = keys[keys.length - 1];
    const pullStart = Math.max(lastKey.time + 0.2, tl.spotlightStart - 0.15);
    const overviewHoldStart = Math.min(
      tl.outroStart - 0.35,
      Math.max(pullStart + 2.4, tl.outroStart - 1.5)
    );
    keys.push({
      time: pullStart,
      pos: [...lastKey.pos],
      look: [...lastKey.look],
      fov: lastKey.fov,
    });
    if (overviewHoldStart - pullStart > 1.0) {
      const midPullPoseRaw: CameraPose = {
        pos: [
          (lastKey.pos[0] + overviewPose.pos[0]) * 0.5,
          (lastKey.pos[1] + overviewPose.pos[1]) * 0.5,
          (lastKey.pos[2] + overviewPose.pos[2]) * 0.5,
        ],
        look: [
          (lastKey.look[0] + overviewPose.look[0]) * 0.5,
          (lastKey.look[1] + overviewPose.look[1]) * 0.5,
          (lastKey.look[2] + overviewPose.look[2]) * 0.5,
        ],
      };
      const midPullFov = (lastKey.fov + overviewFov) * 0.5;
      const midPullPose =
        Math.abs(camCfg.distanceScale - 1) < 0.35 && Math.abs(camCfg.tiltOffsetDeg) < 12
          ? safeWrap(midPullPoseRaw, midPullFov, count - 1, 0.89)
          : midPullPoseRaw;
      keys.push({
        time: (pullStart + overviewHoldStart) * 0.5,
        pos: midPullPose.pos,
        look: midPullPose.look,
        fov: midPullFov,
      });
    }
    keys.push({
      time: overviewHoldStart,
      pos: [...overviewPose.pos],
      look: [...overviewPose.look],
      fov: overviewFov,
    });
    keys.push({
      time: tl.outroStart,
      pos: [...overviewPose.pos],
      look: [...overviewPose.look],
      fov: overviewFov,
    });
    keys.push({
      time: totalDuration + 0.2,
      pos: [...overviewPose.pos],
      look: [...overviewPose.look],
      fov: overviewFov,
    });

    const spline = prepareContinuousSpline(keys, layout !== 'arc');
    const timeWarp = hasCustomDurations
      ? (t: number) => t
      : buildContinuousSpeedLookup(tl, camCfg.slowdown, camCfg.easeAmount, count);

    keys.forEach((k) => {
      if (k.time <= tl.outroStart) {
        keyframeTimes.push(k.time);
        keyframePositions.push([...k.pos]);
      }
    });

    for (let k = 0; k < nSamples; k++) {
      const t = k * dt;
      highlightIdxArr[k] = findActivePillarIdxAtTime(t, tl);
      if (hasOpening && t < tl.pillarStart) {
        const opening = tl.isUnitCubeIntro
          ? getUnitCubeIntroPoseAtTime(t, tl, aspect, 14.0, clamp(config.unitCubeSide ?? 2.0, 1, 4), {
              pos: firstFocusKey.pos,
              look: firstFocusKey.look,
            })
          : isBoldTiles && tl.scaleDur >= 4.5
            ? getBoldTilesOpeningPoseAtTime(t, tl, aspect, {
                pos: firstFocusKey.pos,
                look: firstFocusKey.look,
              })
            : getWorldScalePoseAtTime(t, tl, aspect);
        // Smooth blend on final 0.55s of legacy scale intro to eliminate any step at pillarStart
        if (!isBoldTiles && t > tl.pillarStart - 0.55) {
          const u = smootherstep(tl.pillarStart - 0.55, tl.pillarStart, t);
          rawPoses[k] = {
            pos: [
              lerp(opening.pos[0], firstFocusKey.pos[0], u),
              lerp(opening.pos[1], firstFocusKey.pos[1], u),
              lerp(opening.pos[2], firstFocusKey.pos[2], u),
            ],
            look: [
              lerp(opening.look[0], firstFocusKey.look[0], u),
              lerp(opening.look[1], firstFocusKey.look[1], u),
              lerp(opening.look[2], firstFocusKey.look[2], u),
            ],
            fov: lerp(getStyleDefaultFov('smoothPan', config.theme), firstFocusKey.fov, u),
          };
        } else {
          rawPoses[k] = { ...opening, fov: firstFocusKey.fov };
        }
        continue;
      }

      const evalT = timeWarp(t);
      rawPoses[k] = evaluatePreparedSpline(spline, evalT, false);
    }
  }

  // Smooth pre-filter safe-margin pass: if any pillar's reveal plateau exceeds 5% safe margin,
  // propagate a C^1 cosine pull-back delta across its window BEFORE critically damped filtering
  // so every frame stays 100% continuous with zero single-frame jumps.
  if (
    count > 0 &&
    (directorActive || (style !== 'manualKeyframes' && style !== 'staticWide')) &&
    Math.abs(camCfg.distanceScale - 1) < 0.35 &&
    Math.abs(camCfg.tiltOffsetDeg) < 12
  ) {
    const sideLimit = directorActive ? 0.90 : aspect < 1 ? 0.875 : 0.895;
    const topLimit = directorActive ? 0.84 : sideLimit;
    for (let i = 0; i < count; i++) {
      const sStart = tl.slotStarts[i];
      const sDur = Math.max(0.25, tl.slotDurs[i]);
      const isTallSteppedFinale =
        !directorActive &&
        (i >= count - 3 || (i > 0 && (targetHeights[i] ?? 5) > (targetHeights[i - 1] ?? 5) * 1.12));
      const pStart = directorActive ? sStart : isTallSteppedFinale ? sStart + sDur * 0.08 : sStart + sDur * 0.50;
      const pEnd = directorActive
        ? Math.min(tl.spotlightStart - 0.05, sStart + sDur * (i === count - 1 ? 0.98 : 0.65))
        : Math.min(tl.spotlightStart - 0.05, sStart + sDur * (i === count - 1 ? 0.94 : 0.80));
      const kMin = Math.max(0, Math.floor(pStart / dt));
      const kMax = Math.min(nSamples - 1, Math.ceil(pEnd / dt));
      if (kMax < kMin) continue;

      let worstIdx = -1;
      let worstSeverity = 0;
      for (let k = kMin; k <= kMax; k++) {
        const rp = rawPoses[k];
        const pBoost = placements[i]?.scaleBoost ?? 1;
        const pHeight = (targetHeights[i] ?? 5) * pBoost;
        const pWidthScale = (widthScales?.[i] ?? 1) * pBoost;
        if (
          !checkPillarInSafeMargin(
            { pos: rp.pos, look: rp.look },
            rp.fov,
            aspect,
            placements[i],
            pHeight,
            entries[i] ?? null,
            pWidthScale,
            config.theme,
            flagSizeScale,
            rankSizeScale,
            sideLimit,
            topLimit
          )
        ) {
          const box = computePillarVisualBox(
            placements[i],
            pHeight,
            entries[i] ?? null,
            aspect,
            pWidthScale,
            config.theme,
            flagSizeScale,
            rankSizeScale
          );
          const ext = measurePosePillarNdcExtents({ pos: rp.pos, look: rp.look }, rp.fov, aspect, box);
          const botLim = directorActive ? 0.92 : sideLimit;
          const sev = Math.max(
            ext.maxAbsNdcX / sideLimit,
            ext.maxNdcY / topLimit,
            -ext.minNdcY / botLim,
            ext.minDepth < 1.2 ? 2.0 : 0
          );
          if (sev > worstSeverity) {
            worstSeverity = sev;
            worstIdx = k;
          }
        }
      }

      if (worstIdx >= 0) {
        const rp = rawPoses[worstIdx];
        const fixSide = directorActive ? 0.895 : aspect < 1 ? 0.865 : 0.89;
        const fixTop = directorActive ? 0.835 : fixSide;
        const fixed = safeWrap({ pos: rp.pos, look: rp.look }, rp.fov, i, fixSide, fixTop);
        const dPx = fixed.pos[0] - rp.pos[0];
        const dPy = fixed.pos[1] - rp.pos[1];
        const dPz = fixed.pos[2] - rp.pos[2];
        const dLy = fixed.look[1] - rp.look[1];

        const winStart = directorActive
          ? Math.max(tl.pillarStart, sStart - sDur * 0.14)
          : isTallSteppedFinale
            ? Math.max(tl.pillarStart, sStart - sDur * 0.35)
            : Math.max(tl.pillarStart, sStart + sDur * 0.14);
        const rampUpEnd = directorActive
          ? sStart + sDur * 0.08
          : isTallSteppedFinale
            ? sStart + sDur * 0.12
            : sStart + sDur * 0.46;
        const rampDownStart = directorActive
          ? Math.min(tl.spotlightStart, sStart + sDur * (i === count - 1 ? 0.94 : 0.66))
          : Math.min(tl.spotlightStart, sStart + sDur * (i === count - 1 ? 0.96 : 0.92));
        const winEnd = directorActive
          ? Math.min(tl.outroStart, sStart + sDur * (i === count - 1 ? 1.18 : 0.96))
          : Math.min(tl.outroStart, sStart + sDur * 1.16);
        const ks = Math.max(0, Math.floor(winStart / dt));
        const ke = Math.min(nSamples - 1, Math.ceil(winEnd / dt));
        for (let k = ks; k <= ke; k++) {
          const tk = k * dt;
          let w = 1;
          if (tk < rampUpEnd) {
            w = smootherstep(winStart, rampUpEnd, tk);
          } else if (tk > rampDownStart) {
            w = 1 - smootherstep(rampDownStart, winEnd, tk);
          }
          if (w > 1e-4) {
            rawPoses[k] = {
              pos: [
                rawPoses[k].pos[0] + dPx * w,
                Math.max(1.25, rawPoses[k].pos[1] + dPy * w),
                rawPoses[k].pos[2] + dPz * w,
              ],
              look: [
                rawPoses[k].look[0],
                rawPoses[k].look[1] + dLy * w,
                rawPoses[k].look[2],
              ],
              fov: rawPoses[k].fov,
            };
          }
        }
      }
    }
  }

  // Critically damped ~0.4s smoothing + acceleration limiter over pre-computed samples
  // (with exact lookahead = smoothTime so steady pans have zero tracking lag while corners smooth!)
  const easeNorm = clamp(camCfg.easeAmount / 100, 0, 1);
  const smoothTime =
    style === 'staticWide'
      ? 0.08
      : style === 'cinematicCuts'
        ? 0.09
        : style === 'manualKeyframes'
          ? 0.14 * (0.3 + 0.7 * easeNorm)
          : 0.4 * (0.25 + 0.75 * easeNorm);

  const sceneHeightScale = Math.max(1, maxH / 40);
  const maxAccel =
    (style === 'cinematicCuts'
      ? 520
      : style === 'flyOver' || style === 'orbitFinale'
        ? 220
        : 180) * sceneHeightScale;

  const samples: CameraPathSample[] = new Array(nSamples);
  const leadSteps = Math.round(smoothTime / dt);
  const curPos: [number, number, number] = [...rawPoses[0].pos];
  const curLook: [number, number, number] = [...rawPoses[0].look];
  let curFov = rawPoses[0].fov;
  const posVel: [number, number, number] = [0, 0, 0];
  const lookVel: [number, number, number] = [0, 0, 0];
  const posAcc: [number, number, number] = [0, 0, 0];
  const lookAcc: [number, number, number] = [0, 0, 0];
  let fovVel = 0;

  let curRoll = rawRolls[0] ?? 0;
  let rollVel = 0;

  // Seed initial velocity cleanly if camera starts in motion (director spline starts from rest)
  if (!directorActive && nSamples > 2 && smoothTime > 0.03) {
    for (let a = 0; a < 3; a++) {
      posVel[a] = (rawPoses[1].pos[a] - rawPoses[0].pos[a]) / dt;
      lookVel[a] = (rawPoses[1].look[a] - rawPoses[0].look[a]) / dt;
    }
  }

  for (let k = 0; k < nSamples; k++) {
    const t = k * dt;
    const lookIdx = Math.min(nSamples - 1, k + leadSteps);
    const tgt = rawPoses[lookIdx];
    const tgtRoll = directorActive ? 0 : rawRolls[lookIdx];

    if (style === 'staticWide' && !directorActive && t >= tl.pillarStart && t < tl.spotlightStart) {
      // Static Wide remains rock-locked inside each 6-8 pillar window except during chunk glide
      stepCriticallyDampedVec3(curPos, posVel, rawPoses[k].pos, 0.06, dt, 160 * sceneHeightScale);
      stepCriticallyDampedVec3(curLook, lookVel, rawPoses[k].look, 0.06, dt, 160 * sceneHeightScale);
      curFov = lerp(curFov, rawPoses[k].fov, 0.35);
    } else if (directorActive) {
      // Calm, jerk-limited critically damped smoothing: pos ~0.28s, slower look-at ~0.60s.
      // Lens FOV is locked to directorBaseFov (0°/s variation) and roll is strictly off (0).
      const targetSample = rawPoses[k];
      stepJerkLimitedCriticallyDampedVec3(
        curPos,
        posVel,
        posAcc,
        targetSample.pos,
        0.28,
        dt,
        100.0 * sceneHeightScale,
        560.0 * sceneHeightScale
      );
      stepJerkLimitedCriticallyDampedVec3(
        curLook,
        lookVel,
        lookAcc,
        targetSample.look,
        0.60,
        dt,
        80.0 * sceneHeightScale,
        420.0 * sceneHeightScale
      );
      curFov = directorBaseFov;
      curRoll = 0;
    } else if (style === 'cinematicCuts' || style === 'dollyZoom') {
      const targetSample = rawPoses[k];
      stepCriticallyDampedVec3(curPos, posVel, targetSample.pos, smoothTime, dt, maxAccel);
      stepCriticallyDampedVec3(curLook, lookVel, targetSample.look, smoothTime, dt, maxAccel);
      const omega = 2 / Math.max(0.05, smoothTime);
      const x = omega * dt;
      const exp = 1 / (1 + x + 0.48 * x * x);
      const change = curFov - targetSample.fov;
      const temp = (fovVel + omega * change) * dt;
      fovVel = (fovVel - omega * temp) * exp;
      curFov = clamp(targetSample.fov + (change + temp) * exp, 22, 78);
      const rChange = curRoll - tgtRoll;
      const rTemp = (rollVel + omega * rChange) * dt;
      rollVel = (rollVel - omega * rTemp) * exp;
      curRoll = tgtRoll + (rChange + rTemp) * exp;
    } else {
      stepCriticallyDampedVec3(curPos, posVel, tgt.pos, smoothTime, dt, maxAccel);
      stepCriticallyDampedVec3(curLook, lookVel, tgt.look, smoothTime, dt, maxAccel);
      const omega = 2 / Math.max(0.05, smoothTime);
      const x = omega * dt;
      const exp = 1 / (1 + x + 0.48 * x * x);
      const change = curFov - tgt.fov;
      const temp = (fovVel + omega * change) * dt;
      fovVel = (fovVel - omega * temp) * exp;
      curFov = clamp(tgt.fov + (change + temp) * exp, 22, 78);
      curRoll = 0;
    }

    let outPos: [number, number, number] = [curPos[0], Math.max(1.25, curPos[1]), curPos[2]];
    let outLook: [number, number, number] = [curLook[0], curLook[1], curLook[2]];

    // Deterministic low-pass filtered handheld micro-float / optional 3D camera shake (camera-only!)
    if ((style === 'handheldSubtle' && !directorActive) || camCfg.shakeEnabled) {
      const isStrongShake = camCfg.shakeEnabled;
      const activeIdx = highlightIdxArr[k];
      const shaftW = 4.8 * (widthScales?.[activeIdx] ?? 1);
      // Max 1% of pillar width (~0.048m) for handheldSubtle, 2.2% for extra shake toggle
      const posAmp = isStrongShake ? shaftW * 0.022 : shaftW * 0.0085;
      // Max 0.3 deg rotational drift (0.00523 rad)
      const rotAmpRad = isStrongShake ? (0.55 * Math.PI) / 180 : (0.26 * Math.PI) / 180;
      const travelFade = t >= tl.outroStart ? 0.25 : 1.0;

      // Low-frequency smooth deterministic wave (0.23 - 0.59 Hz -> completely jitter-free)
      const sx = (Math.sin(t * 1.47 + 0.3) * 0.65 + Math.cos(t * 2.53) * 0.35) * posAmp * travelFade;
      const sy = (Math.cos(t * 1.19 + 0.9) * 0.68 + Math.sin(t * 2.11) * 0.32) * posAmp * 0.72 * travelFade;
      const sz = Math.sin(t * 0.97 + 1.7) * posAmp * 0.45 * travelFade;

      const distLook = Math.max(4, Math.hypot(outPos[0] - outLook[0], outPos[1] - outLook[1], outPos[2] - outLook[2]));
      const yawDrift = Math.sin(t * 1.31 + 2.1) * rotAmpRad * travelFade;
      const pitchDrift = Math.cos(t * 1.07 + 0.5) * rotAmpRad * 0.85 * travelFade;

      outPos = [outPos[0] + sx, Math.max(1.2, outPos[1] + sy), outPos[2] + sz];
      outLook = [
        outLook[0] + distLook * Math.tan(yawDrift),
        outLook[1] + distLook * Math.tan(pitchDrift),
        outLook[2],
      ];
    }

    samples[k] = {
      t,
      pos: outPos,
      look: outLook,
      fov: curFov,
      roll: curRoll,
      speed: 0,
      activeIdx: highlightIdxArr[k],
      highlightIdx: highlightIdxArr[k],
      highlightWeight: highlightWeightArr[k],
    };
  }

  // Compute instantaneous scalar speeds and max consecutive-frame speed change
  let maxConsecutiveSpeedDelta = 0;
  for (let k = 0; k < nSamples; k++) {
    if (k === 0) {
      samples[k].speed =
        nSamples > 1
          ? Math.hypot(
              samples[1].pos[0] - samples[0].pos[0],
              samples[1].pos[1] - samples[0].pos[1],
              samples[1].pos[2] - samples[0].pos[2]
            ) / dt
          : 0;
    } else {
      samples[k].speed =
        Math.hypot(
          samples[k].pos[0] - samples[k - 1].pos[0],
          samples[k].pos[1] - samples[k - 1].pos[1],
          samples[k].pos[2] - samples[k - 1].pos[2]
        ) / dt;
      maxConsecutiveSpeedDelta = Math.max(
        maxConsecutiveSpeedDelta,
        Math.abs(samples[k].speed - samples[k - 1].speed)
      );
    }
  }

  return {
    style: camCfg.style,
    effectiveStyle: style,
    directorEnabled: directorActive,
    directorPlan: compiledDirectorPlan,
    dt,
    totalDuration,
    samples,
    keyframeTimes,
    keyframePositions,
    cutsCount,
    cutsPerMinute: totalDuration > 0 ? cutsCount / (totalDuration / 60) : 0,
    maxConsecutiveSpeedDelta,
  };
}

export function sampleCompiledCameraPath(
  path: CompiledCameraPath,
  t: number
): {
  pose: CameraPose;
  fov: number;
  roll: number;
  speed: number;
  activeIdx: number;
  highlightIdx: number;
  highlightWeight: number;
} {
  const { samples, dt } = path;
  if (samples.length === 0) {
    return {
      pose: { pos: [0, 8, 22], look: [0, 3, 0] },
      fov: 44,
      roll: 0,
      speed: 0,
      activeIdx: 0,
      highlightIdx: 0,
      highlightWeight: 0,
    };
  }
  const fIdx = clamp(t / dt, 0, samples.length - 1);
  const i0 = Math.min(samples.length - 1, Math.floor(fIdx));
  const i1 = Math.min(samples.length - 1, i0 + 1);
  const frac = fIdx - i0;
  const a = samples[i0];
  const b = samples[i1];

  return {
    pose: {
      pos: [
        lerp(a.pos[0], b.pos[0], frac),
        lerp(a.pos[1], b.pos[1], frac),
        lerp(a.pos[2], b.pos[2], frac),
      ],
      look: [
        lerp(a.look[0], b.look[0], frac),
        lerp(a.look[1], b.look[1], frac),
        lerp(a.look[2], b.look[2], frac),
      ],
    },
    fov: lerp(a.fov, b.fov, frac),
    roll: lerp(a.roll ?? 0, b.roll ?? 0, frac),
    speed: lerp(a.speed, b.speed, frac),
    activeIdx: frac < 0.5 ? a.activeIdx : b.activeIdx,
    highlightIdx: frac < 0.5 ? a.highlightIdx : b.highlightIdx,
    highlightWeight: lerp(a.highlightWeight, b.highlightWeight, frac),
  };
}

// Small bounded path cache so arbitrary calls to evaluateStyledCameraAtTime reuse compiled tables
const PATH_CACHE = new Map<string, CompiledCameraPath>();
const MAX_PATH_CACHE_ENTRIES = 8;

function getCacheKey(
  config: VideoTemplateConfig,
  aspect: number,
  targetHeights: number[]
): string {
  const camCfg = resolveCameraSettings(config);
  const layoutCfg = resolvePillarLayoutSettings(config);
  return JSON.stringify({
    theme: config.theme,
    layout: config.cameraLayout,
    layoutCfg,
    introHook: config.introHookDuration ?? 0,
    outroDur: config.outroDuration ?? 0,
    durSig: config.items.map((it) => it.durationSec ?? 0).join(','),
    scaleIntro: config.scaleIntro.enabled,
    secPerItem: config.secondsPerItem,
    aspect: Math.round(aspect * 1000),
    flagScale: config.flagSizeScale ?? 1,
    rankScale: config.rankSizeScale ?? 1,
    camCfg,
    count: config.items.length,
    hSig: targetHeights.map((h) => Math.round(h * 100)).join(','),
  });
}

export function clearCameraPathCache(): void {
  PATH_CACHE.clear();
}

export function getOrBuildCompiledCameraPath(
  config: VideoTemplateConfig,
  tl: TimelineInfo,
  targetHeights: number[],
  placements: PillarPlacement[],
  entries: RankingItem[],
  layout: CameraLayout,
  scaleEnabled: boolean,
  aspect: number,
  widthScales?: number[]
): CompiledCameraPath {
  const key = getCacheKey(config, aspect, targetHeights);
  const hit = PATH_CACHE.get(key);
  if (hit) return hit;

  const built = buildCompiledCameraPath(
    config,
    tl,
    targetHeights,
    placements,
    entries,
    layout,
    scaleEnabled,
    aspect,
    widthScales
  );
  if (PATH_CACHE.size >= MAX_PATH_CACHE_ENTRIES) {
    const firstKey = PATH_CACHE.keys().next().value;
    if (firstKey !== undefined) PATH_CACHE.delete(firstKey);
  }
  PATH_CACHE.set(key, built);
  return built;
}

/**
 * Generates clean editable keyframes from any automated style so users can click
 * "Copy from current style" in Manual Keyframes and immediately fine-tune the path.
 */
export function generateKeyframesFromStyle(
  config: VideoTemplateConfig,
  sourceStyle: CameraStyleId,
  aspect = 16 / 9
): CameraKeyframe[] {
  const effectiveSource: CameraStyleId =
    sourceStyle === 'manualKeyframes' ? 'smoothPan' : sourceStyle;
  const tempCfg: VideoTemplateConfig = {
    ...config,
    cameraStyle: effectiveSource,
  };
  const tl = computeTimeline(tempCfg);
  const dims: PillarDimensions[] = computeAllPillarHeightPlan(tempCfg).dims;
  const placements = computeAllPillarPlacements(
    dims,
    tempCfg.cameraLayout,
    buildPlacementOptionsFromConfig(tempCfg)
  );
  const heights = dims.map((d) => d.height);
  const widthScales = dims.map((d) => d.widthScale);
  const path = buildCompiledCameraPath(
    tempCfg,
    tl,
    heights,
    placements,
    tempCfg.items,
    tempCfg.cameraLayout,
    tempCfg.scaleIntro.enabled,
    aspect,
    widthScales
  );

  // Pick up to ~8 representative timestamps across start, middle ranks, Top 3, #1, and overview
  const count = tempCfg.items.length;
  const times = new Set<number>([0]);
  if (tl.pillarStart > 0.2) times.add(Math.round(tl.pillarStart * 10) / 10);
  const step = Math.max(1, Math.floor((count - 3) / 4));
  for (let i = 0; i < Math.max(0, count - 3); i += step) {
    times.add(Math.round((tl.slotStarts[i] + tl.slotDurs[i] * 0.56) * 10) / 10);
  }
  for (let i = Math.max(0, count - 3); i < count; i++) {
    times.add(Math.round((tl.slotStarts[i] + tl.slotDurs[i] * 0.56) * 10) / 10);
  }
  times.add(Math.round((tl.outroStart - 0.8) * 10) / 10);

  const sortedTimes = Array.from(times)
    .filter((t) => t >= 0 && t <= tl.totalDuration)
    .sort((a, b) => a - b);

  return sortedTimes.map((t, idx) => {
    const s = sampleCompiledCameraPath(path, t);
    return {
      id: `kf_copy_${Date.now()}_${idx}`,
      time: t,
      pos: [
        Math.round(s.pose.pos[0] * 100) / 100,
        Math.round(s.pose.pos[1] * 100) / 100,
        Math.round(s.pose.pos[2] * 100) / 100,
      ],
      look: [
        Math.round(s.pose.look[0] * 100) / 100,
        Math.round(s.pose.look[1] * 100) / 100,
        Math.round(s.pose.look[2] * 100) / 100,
      ],
      fov: Math.round(s.fov),
      ease: 'smooth',
    };
  });
}

export interface EvaluatedCameraFrame {
  pose: CameraPose;
  fov: number;
  roll?: number;
  speed: number;
  activeIdx: number;
  highlightIdx: number;
  highlightWeight: number;
}

export function evaluateStyledCameraAtTime(
  t: number,
  config: VideoTemplateConfig,
  tl: TimelineInfo,
  targetHeights: number[],
  placements: PillarPlacement[],
  entries: RankingItem[],
  layout: CameraLayout,
  scaleEnabled: boolean,
  aspect: number,
  widthScales?: number[],
  control?: CameraControlSettings,
  compiledPath?: CompiledCameraPath
): EvaluatedCameraFrame {
  const camCfg = resolveCameraSettings(config);
  const flagSizeScale = clamp(config.flagSizeScale ?? 1.0, 0.5, 3.0);

  if (control?.mode === 'manual') {
    const pose = evaluateCameraWithControls(
      t,
      tl,
      targetHeights,
      placements,
      entries,
      layout,
      scaleEnabled,
      aspect,
      widthScales,
      config.theme,
      control,
      flagSizeScale
    );
    const activeIdx =
      control.targetIndex >= 0 && control.targetIndex < entries.length
        ? control.targetIndex
        : findActivePillarIdxAtTime(t, tl);
    return {
      pose,
      fov: camCfg.baseFov,
      roll: 0,
      speed: 0,
      activeIdx,
      highlightIdx: activeIdx,
      highlightWeight: 0,
    };
  }

  const path =
    compiledPath ??
    getOrBuildCompiledCameraPath(
      config,
      tl,
      targetHeights,
      placements,
      entries,
      layout,
      scaleEnabled,
      aspect,
      widthScales
    );
  const sampled = sampleCompiledCameraPath(path, t);

  return {
    pose: applyCameraControlOverride(sampled.pose, control),
    fov: sampled.fov,
    roll: sampled.roll,
    speed: sampled.speed,
    activeIdx: sampled.activeIdx,
    highlightIdx: sampled.highlightIdx,
    highlightWeight: sampled.highlightWeight,
  };
}
