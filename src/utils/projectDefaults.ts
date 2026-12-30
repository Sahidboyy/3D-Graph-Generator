import type { AspectMode, VideoTemplateConfig } from '../types/template';
import type { StudioProject } from './projects';
import { validateTemplateConfig } from './timeline';

export const PROJECT_DEFAULTS_STORAGE_KEY = 'monolith_studio_default_template_v1';

export const GENERAL_DEFAULT_CONFIG_KEYS: ReadonlyArray<keyof VideoTemplateConfig> = [
  // Look & Materials
  'theme',
  'floorStyle',
  'pillarStyle',
  'floorReflection',
  'pillarColorMode',
  'pillarAccentColor',
  'pillarSecondaryColor',
  'pillarRoughnessOffset',
  'pillarMetalnessOffset',
  'pillarTextureScale',
  'pillarSolidFinish',
  'pillarMetalVariant',
  'pillarMarbleVariant',
  'pillarGraniteVariant',
  'pillarMicroDetail',
  'pillarBrushedTopBand',
  'pillarReliefTexture',
  'pillarReliefDepth',
  // Lighting & Effects
  'shadowIntensity',
  'bloomIntensity',
  'lightingPreset',
  'sunAzimuth',
  'sunElevation',
  'sunIntensity',
  'lightingWarmth',
  'shadowStrength',
  'shadowSoftness',
  'hazeDensity',
  'exposure',
  'sunRaysStrength',
  // Sky & Atmosphere
  'skyMode',
  'skyBrightness',
  'cloudAmount',
  'cloudDrift',
  'skyCustomTopColor',
  'skyCustomBottomColor',
  'skyCustomImageUrl',
  // Layout
  'cameraLayout',
  'panDirection',
  'pillarGapFactor',
  'rowGapFactor',
  'rowStagger',
  'backRowScaleBoost',
  'rowSplitMode',
  'rowSplitRatio',
  'rowsFollowRankDirection',
  // Camera
  'cameraStyle',
  'cameraDirectorEnabled',
  'cameraDirectorIntensity',
  'cameraMovementSpeed',
  'cameraEaseAmount',
  'cameraSlowdown',
  'cameraHoldSec',
  'cameraTop3HoldSec',
  'cameraHoldTop1Sec',
  'cameraHeightOffset',
  'cameraTiltOffset',
  'cameraFov',
  'cameraDistanceScale',
  'cameraShakeEnabled',
  'motionBlurEnabled',
  // Flags & Labels & Title Styling & Rank Numbers
  'flagSizeScale',
  'flagStyle',
  'titleIntroDuration',
  'showPersistentTitlePill',
  'titlePosition',
  'titleSizeScale',
  'titleTextColor',
  'rankColorMode',
  'rankSingleColor',
  'rankCustomColors',
  'rankOutlineColor',
  'rankOutlineThickness',
  'rankSizeScale',
  'rankNumberStyle',
  'rankNumberSizeFrac',
  'rankGlowStrength',
  'pillarLabelLayout',
  'showVerifiedBadge',
  'infoCardEnabled',
  'infoCardCorner',
  // Height Mode & Unit Cube
  'scaleCurve',
  'realDataLookBeta',
  'realDataLookWidthRange',
  'realDataLookSlendernessMin',
  'realDataLookSlendernessMax',
  'realDataLookFinaleBoostPct',
  'realDataLookVisibleStepFactor',
  'heightMultiplier',
  'widthMultiplier',
  'realDataCurveExponent',
  'realDataWidthContrast',
  'realDataSlendernessMin',
  'realDataSlendernessMax',
  'realComparisonSlendernessTarget',
  'realComparisonFitToRange',
  'stepStartPct',
  'stepGrowthPct',
  'minNeighbourGapPct',
  'unitMode',
  'unitPreset',
  'unitCubeSide',
  'unitCubeIntroEnabled',
  'keepReferenceCube',
  'showCubeCountBadge',
  'widthGrowthAuto',
  'widthGrowthExponent',
  'minPillarHeight',
  'maxPillarHeight',
  'heightExaggeration',
  'footprintScale',
  'blendPercent',
  'showStepLine',
  'powerExponent',
  'fixedStepUnits',
  'multiplierFactor',
  'showRealRatioLabels',
  'maxHeightCapEnabled',
  'maxHeightCap',
  'brokenPillarCap',
  'showNotToScaleTag',
  'showTrueScaleTag',
  // Pillar Entrance
  'pillarEntranceMode',
  'pillarEntranceApplyTo',
  'pillarEntranceRankMin',
  'pillarEntranceRankMax',
  'pillarEntranceDuration',
  'pillarEntranceEasing',
  'pillarEntranceTriggerLeadSec',
  'pillarEntranceStaggerSec',
  'pillarEntranceStartHeightPct',
  'pillarEntranceSlideDir',
  'pillarEntranceShakeEnabled',
  'pillarEntranceShakeAmount',
  // Timing & Branding
  'secondsPerItem',
  'introHookDuration',
  'outroDuration',
  'watermark',
];

export interface StudioDefaultProfile {
  version: 1;
  savedAt: number;
  sourceProjectName: string;
  aspectMode: AspectMode;
  musicVolume: number;
  configDefaults: Partial<VideoTemplateConfig>;
}

function cloneJson<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

export function extractStudioDefaultProfile(
  project: Pick<StudioProject, 'name' | 'aspectMode' | 'musicVolume' | 'config'>,
  now = Date.now()
): StudioDefaultProfile {
  const configDefaults: Record<string, unknown> = {};
  for (const key of GENERAL_DEFAULT_CONFIG_KEYS) {
    const val = project.config[key];
    if (val !== undefined) {
      configDefaults[key] = cloneJson(val);
    }
  }
  return {
    version: 1,
    savedAt: now,
    sourceProjectName: project.name,
    aspectMode: project.aspectMode === '9:16' ? '9:16' : '16:9',
    musicVolume:
      typeof project.musicVolume === 'number'
        ? Math.max(0, Math.min(100, project.musicVolume))
        : 100,
    configDefaults: configDefaults as Partial<VideoTemplateConfig>,
  };
}

export function applyStudioDefaultToConfig(
  baseConfig: VideoTemplateConfig,
  profile: StudioDefaultProfile
): VideoTemplateConfig {
  const nextRecord: Record<string, unknown> = { ...cloneJson(baseConfig) };
  for (const key of GENERAL_DEFAULT_CONFIG_KEYS) {
    const defVal = profile.configDefaults[key];
    if (defVal !== undefined) {
      nextRecord[key] = cloneJson(defVal);
    } else {
      delete nextRecord[key];
    }
  }
  const validated = validateTemplateConfig(nextRecord);
  return validated.ok ? validated.data : (nextRecord as unknown as VideoTemplateConfig);
}

export function applyStudioDefaultToProject(
  project: StudioProject,
  profile: StudioDefaultProfile,
  now = Date.now()
): StudioProject {
  return {
    ...project,
    aspectMode: profile.aspectMode,
    musicVolume: profile.musicVolume,
    config: applyStudioDefaultToConfig(project.config, profile),
    lastEditedAt: now,
  };
}

export function doesProjectMatchDefaultProfile(
  project: Pick<StudioProject, 'aspectMode' | 'musicVolume' | 'config'>,
  profile: StudioDefaultProfile | null
): boolean {
  if (!profile) return false;
  if (project.aspectMode !== profile.aspectMode) return false;
  if (Math.round(project.musicVolume) !== Math.round(profile.musicVolume)) return false;
  for (const key of GENERAL_DEFAULT_CONFIG_KEYS) {
    const curVal = project.config[key];
    const defVal = profile.configDefaults[key];
    if (JSON.stringify(curVal ?? null) !== JSON.stringify(defVal ?? null)) {
      return false;
    }
  }
  return true;
}

export function loadStudioDefaultProfile(
  storage?: Pick<Storage, 'getItem'>
): StudioDefaultProfile | null {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    const raw = store?.getItem(PROJECT_DEFAULTS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StudioDefaultProfile> | null;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !parsed.configDefaults ||
      typeof parsed.configDefaults !== 'object'
    ) {
      return null;
    }
    const sanitizedDefaults: Record<string, unknown> = {};
    const rawDefaults = parsed.configDefaults as Record<string, unknown>;
    for (const key of GENERAL_DEFAULT_CONFIG_KEYS) {
      if (rawDefaults[key] !== undefined) {
        sanitizedDefaults[key] = cloneJson(rawDefaults[key]);
      }
    }
    return {
      version: 1,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      sourceProjectName:
        typeof parsed.sourceProjectName === 'string' && parsed.sourceProjectName.trim()
          ? parsed.sourceProjectName.trim()
          : 'Custom Project',
      aspectMode: parsed.aspectMode === '9:16' ? '9:16' : '16:9',
      musicVolume:
        typeof parsed.musicVolume === 'number'
          ? Math.max(0, Math.min(100, parsed.musicVolume))
          : 100,
      configDefaults: sanitizedDefaults as Partial<VideoTemplateConfig>,
    };
  } catch {
    return null;
  }
}

export function saveStudioDefaultProfile(
  profile: StudioDefaultProfile,
  storage?: Pick<Storage, 'setItem'>
): boolean {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return false;
    store.setItem(PROJECT_DEFAULTS_STORAGE_KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}

export function clearStudioDefaultProfile(
  storage?: Pick<Storage, 'removeItem'>
): boolean {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return false;
    store.removeItem(PROJECT_DEFAULTS_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
