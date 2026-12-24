import type {
  AspectMode,
  ExportFps,
  ExportResolution,
  ExportSegments,
  PerformancePreset,
} from '../types/template';

export const ADAPTIVE_FRAME_BUDGET_MS = 40;
export const MAX_CACHED_IMAGE_DIMENSION = 512;

export interface PerformancePresetSpec {
  id: PerformancePreset;
  label: string;
  shortLabel: string;
  maxDpr: number;
  shadowMapSize: number;
  reflectorScale: number;
  reflectorMultisample: number;
  postEnabled: boolean;
  bloomScale: number;
  dofScale: number;
  smaaScale: number;
  previewSelectable: boolean;
}

export const PERFORMANCE_PRESETS: Record<PerformancePreset, PerformancePresetSpec> = {
  low: {
    id: 'low',
    label: 'Low (phones)',
    shortLabel: 'Low',
    maxDpr: 1,
    shadowMapSize: 1024,
    reflectorScale: 0.25,
    reflectorMultisample: 0,
    postEnabled: false,
    bloomScale: 0,
    dofScale: 0,
    smaaScale: 0,
    previewSelectable: true,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    shortLabel: 'Medium',
    maxDpr: 1.5,
    shadowMapSize: 2048,
    reflectorScale: 0.5,
    reflectorMultisample: 0,
    postEnabled: true,
    bloomScale: 0.5,
    dofScale: 0.5,
    smaaScale: 0.5,
    previewSelectable: true,
  },
  high: {
    id: 'high',
    label: 'High',
    shortLabel: 'High',
    maxDpr: 2,
    shadowMapSize: 4096,
    reflectorScale: 1.0,
    reflectorMultisample: 2,
    postEnabled: true,
    bloomScale: 1.0,
    dofScale: 1.0,
    smaaScale: 1.0,
    previewSelectable: true,
  },
  final: {
    id: 'final',
    label: 'Final',
    shortLabel: 'Final',
    maxDpr: 2,
    shadowMapSize: 4096,
    reflectorScale: 1.0,
    reflectorMultisample: 2,
    postEnabled: true,
    bloomScale: 1.0,
    dofScale: 1.0,
    smaaScale: 1.0,
    previewSelectable: false,
  },
};

export function getPerformancePresetSpec(preset: PerformancePreset): PerformancePresetSpec {
  return PERFORMANCE_PRESETS[preset] ?? PERFORMANCE_PRESETS.medium;
}

export function computeEffectiveDpr(
  preset: PerformancePreset,
  devicePixelRatio: number,
  isExport: boolean,
  isSoftwareGl: boolean
): number {
  if (isExport || isSoftwareGl) return 1;
  const spec = getPerformancePresetSpec(preset);
  const safeDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.max(1, Math.min(safeDpr, spec.maxDpr));
}

export interface DynamicResState {
  scale: number;
  emaFrameMs: number;
  stableFrames: number;
}

export function createDynamicResState(): DynamicResState {
  return { scale: 1.0, emaFrameMs: 16.6, stableFrames: 0 };
}

/**
 * Dynamically scales live preview resolution between 1.0x and 0.6x based on measured frame time
 * instead of dropping frames or switching the user's selected quality preset.
 */
export function computeNextDynamicResScale(
  prev: DynamicResState,
  frameMs: number,
  isSoftwareGl: boolean
): DynamicResState {
  const safeMs = Number.isFinite(frameMs) && frameMs > 0 ? Math.min(500, frameMs) : prev.emaFrameMs;
  const ema = prev.emaFrameMs * 0.8 + safeMs * 0.2;
  const minScale = 0.6;
  const maxScale = 1.0;

  if (isSoftwareGl) {
    // Keep software preview crisp and responsive at >= 0.6x without runaway oscillations
    const target = ema > 85 ? Math.max(minScale, prev.scale - 0.05) : ema < 45 ? Math.min(maxScale, prev.scale + 0.02) : prev.scale;
    return { scale: Math.round(target * 100) / 100, emaFrameMs: ema, stableFrames: 0 };
  }

  let nextScale = prev.scale;
  let stableFrames = prev.stableFrames;
  if (ema > 34) {
    nextScale = Math.max(minScale, prev.scale - 0.05);
    stableFrames = 0;
  } else if (ema < 20) {
    stableFrames += 1;
    if (stableFrames >= 12) {
      nextScale = Math.min(maxScale, prev.scale + 0.02);
      stableFrames = 0;
    }
  } else {
    stableFrames = 0;
  }
  return {
    scale: Math.round(nextScale * 100) / 100,
    emaFrameMs: ema,
    stableFrames,
  };
}

export function computeShadowMapResolution(
  preset: PerformancePreset,
  maxTextureSize: number,
  isExport: boolean,
  isSoftwareGl: boolean
): number {
  const safeMax = Math.max(256, Math.floor(maxTextureSize || 2048));
  if (isSoftwareGl) {
    return Math.min(safeMax, isExport ? 768 : 1024);
  }
  const spec = getPerformancePresetSpec(preset);
  return Math.min(safeMax, spec.shadowMapSize);
}

export function computeReflectorResolution(
  renderW: number,
  renderH: number,
  preset: PerformancePreset,
  maxTextureSize: number,
  isExport: boolean,
  isSoftwareGl: boolean
): { width: number; height: number; multisample: number } {
  const safeMax = Math.max(256, Math.floor(maxTextureSize || 2048));
  if (isSoftwareGl) {
    const scale = isExport ? 0.2 : 0.32;
    const cap = Math.min(safeMax, isExport ? 256 : 512);
    return {
      width: Math.min(cap, Math.max(128, Math.round(renderW * scale))),
      height: Math.min(cap, Math.max(128, Math.round(renderH * scale))),
      multisample: 0,
    };
  }
  const spec = getPerformancePresetSpec(preset);
  const cap = Math.min(safeMax, 2048);
  const minDim = preset === 'low' ? 128 : 256;
  return {
    width: Math.min(cap, Math.max(minDim, Math.round(renderW * spec.reflectorScale))),
    height: Math.min(cap, Math.max(minDim, Math.round(renderH * spec.reflectorScale))),
    multisample: spec.reflectorMultisample,
  };
}

export function isMobileEnvironment(
  win?: { innerWidth?: number; matchMedia?: (q: string) => { matches: boolean } },
  nav?: { userAgent?: string; maxTouchPoints?: number }
): boolean {
  const targetWin = win ?? (typeof window !== 'undefined' ? window : undefined);
  const targetNav = nav ?? (typeof navigator !== 'undefined' ? navigator : undefined);
  const ua = targetNav?.userAgent ?? '';
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    return true;
  }
  const width = targetWin?.innerWidth ?? 1280;
  const coarsePointer = Boolean(targetWin?.matchMedia?.('(pointer: coarse)')?.matches);
  const touchPoints = targetNav?.maxTouchPoints ?? 0;
  if ((coarsePointer || touchPoints > 0) && width <= 900) {
    return true;
  }
  return width > 0 && width <= 640;
}

export function getDefaultPreviewPreset(isMobile: boolean): PerformancePreset {
  return isMobile ? 'low' : 'medium';
}

export function getStepDownPerformancePreset(
  current: PerformancePreset
): PerformancePreset | null {
  if (current === 'final') return 'high';
  if (current === 'high') return 'medium';
  if (current === 'medium') return 'low';
  return null;
}

export interface AdaptiveFrameGuardState {
  warmupRemaining: number;
  consecutiveSlowFrames: number;
  emaMs: number;
  totalSlowWindows: number;
}

export function createAdaptiveFrameGuardState(warmupFrames = 10): AdaptiveFrameGuardState {
  return {
    warmupRemaining: warmupFrames,
    consecutiveSlowFrames: 0,
    emaMs: 0,
    totalSlowWindows: 0,
  };
}

export function recordAdaptiveFrameTiming(
  state: AdaptiveFrameGuardState,
  currentPreset: PerformancePreset,
  frameRenderMs: number,
  ctx: { isPlaying: boolean; isExport: boolean; isSoftwareGl: boolean },
  budgetMs = ADAPTIVE_FRAME_BUDGET_MS
): { state: AdaptiveFrameGuardState; downgradedTo: PerformancePreset | null } {
  if (ctx.isExport || !ctx.isPlaying || ctx.isSoftwareGl) {
    return { state, downgradedTo: null };
  }
  if (!Number.isFinite(frameRenderMs) || frameRenderMs < 0) {
    return { state, downgradedTo: null };
  }
  if (state.warmupRemaining > 0) {
    return {
      state: {
        ...state,
        warmupRemaining: state.warmupRemaining - 1,
      },
      downgradedTo: null,
    };
  }

  const nextEma = state.emaMs <= 0 ? frameRenderMs : state.emaMs * 0.72 + frameRenderMs * 0.28;
  const isSlow = frameRenderMs > budgetMs;
  const nextConsecutive = isSlow ? state.consecutiveSlowFrames + 1 : 0;
  const nextSlowWindows = nextEma > budgetMs ? state.totalSlowWindows + 1 : 0;

  if (nextConsecutive >= 5 || nextSlowWindows >= 8) {
    const nextPreset = getStepDownPerformancePreset(currentPreset);
    if (nextPreset) {
      return {
        state: createAdaptiveFrameGuardState(12),
        downgradedTo: nextPreset,
      };
    }
  }

  return {
    state: {
      warmupRemaining: 0,
      consecutiveSlowFrames: nextConsecutive,
      emaMs: nextEma,
      totalSlowWindows: nextSlowWindows,
    },
    downgradedTo: null,
  };
}

export function computeDownscaledDimensions(
  width: number,
  height: number,
  maxDim = MAX_CACHED_IMAGE_DIMENSION
): { width: number; height: number; downscaled: boolean } {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const largest = Math.max(w, h);
  if (largest <= maxDim) {
    return { width: w, height: h, downscaled: false };
  }
  const scale = maxDim / largest;
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    downscaled: true,
  };
}

export interface ExportSegmentPlan {
  partIndex: number;
  totalParts: number;
  startFrame: number;
  endFrame: number; // exclusive
  frameCount: number;
  startTime: number;
  durationSec: number;
}

export function buildSegmentedExportPlan(
  totalDuration: number,
  fps: ExportFps,
  segments: ExportSegments
): {
  totalFrames: number;
  frameDuration: number;
  parts: ExportSegmentPlan[];
} {
  const frameDuration = 1 / fps;
  const totalFrames = Math.max(1, Math.ceil(totalDuration * fps));
  const clampedParts = Math.max(1, Math.min(segments, totalFrames, 4));
  const parts: ExportSegmentPlan[] = [];

  for (let p = 0; p < clampedParts; p++) {
    const startFrame = Math.floor((p * totalFrames) / clampedParts);
    const endFrame = Math.floor(((p + 1) * totalFrames) / clampedParts);
    const frameCount = Math.max(1, endFrame - startFrame);
    const startTime = startFrame * frameDuration;
    parts.push({
      partIndex: p,
      totalParts: clampedParts,
      startFrame,
      endFrame,
      frameCount,
      startTime,
      durationSec: frameCount * frameDuration,
    });
  }

  return {
    totalFrames,
    frameDuration,
    parts,
  };
}

export function buildSegmentFileBaseName(
  projectTitle: string,
  aspectMode: AspectMode,
  resolution: ExportResolution,
  fps: ExportFps,
  partIndex: number,
  totalParts: number
): string {
  const raw = projectTitle.trim().toLowerCase() || 'project';
  if (totalParts > 1) {
    const safeProject = raw.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'project';
    return `${safeProject}_part${partIndex + 1}`;
  }
  const slug = raw.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'project';
  return `${slug}-${aspectMode.replace(':', 'x')}-${resolution}-${fps}fps`;
}
