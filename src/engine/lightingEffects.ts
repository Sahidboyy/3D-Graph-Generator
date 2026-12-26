import type {
  FloorStyleId,
  PerformancePreset,
  PillarColorMode,
  PillarStyleId,
  SceneLightingPresetId,
  VideoTemplateConfig,
} from '../types/template';
import { clamp } from '../utils/timeline';
import {
  FLOOR_STYLE_MAP,
  PILLAR_STYLE_MAP,
  relativeLuminanceHex,
} from './lookStyles';

export const DEFAULT_SHADOW_INTENSITY = 100;
export const DEFAULT_BLOOM_INTENSITY = 0;
export const MIN_LIGHTING_PCT = 0;
export const MAX_LIGHTING_PCT = 150;
export const LIGHTING_STEP_PCT = 5;

export interface LightingEffectsValues {
  shadowIntensity: number; // 0..150
  bloomIntensity: number; // 0..150
}

export type LightingPresetId = 'flat' | 'natural' | 'dramatic' | 'glow';

export interface LightingPresetDef {
  id: LightingPresetId;
  label: string;
  subtitle: string;
  shadowIntensity: number;
  bloomIntensity: number;
}

export const LIGHTING_PRESETS: readonly LightingPresetDef[] = [
  {
    id: 'flat',
    label: 'Flat',
    subtitle: 'Shadow 30%, Bloom 0%',
    shadowIntensity: 30,
    bloomIntensity: 0,
  },
  {
    id: 'natural',
    label: 'Natural',
    subtitle: 'Shadow 100%, Bloom 0%',
    shadowIntensity: 100,
    bloomIntensity: 0,
  },
  {
    id: 'dramatic',
    label: 'Dramatic',
    subtitle: 'Shadow 130%, Bloom 30%',
    shadowIntensity: 130,
    bloomIntensity: 30,
  },
  {
    id: 'glow',
    label: 'Glow',
    subtitle: 'Shadow 100%, Bloom 80%',
    shadowIntensity: 100,
    bloomIntensity: 80,
  },
];

export function sanitizeShadowIntensity(val: unknown): number {
  if (typeof val !== 'number' || Number.isNaN(val)) {
    return DEFAULT_SHADOW_INTENSITY;
  }
  return clamp(Math.round(val), MIN_LIGHTING_PCT, MAX_LIGHTING_PCT);
}

export function sanitizeBloomIntensity(val: unknown): number {
  if (typeof val !== 'number' || Number.isNaN(val)) {
    return DEFAULT_BLOOM_INTENSITY;
  }
  return clamp(Math.round(val), MIN_LIGHTING_PCT, MAX_LIGHTING_PCT);
}

export function resolveLightingEffects(
  config?: Pick<VideoTemplateConfig, 'shadowIntensity' | 'bloomIntensity'> | null
): LightingEffectsValues {
  return {
    shadowIntensity: sanitizeShadowIntensity(config?.shadowIntensity),
    bloomIntensity: sanitizeBloomIntensity(config?.bloomIntensity),
  };
}

export interface ComputedLightingBase {
  baseShadowOpacity: number;
  baseContactAoOpacity: number;
  baseSideScale: number;
  baseSunIntensity: number;
  baseHemiIntensity: number;
  baseSkyFillIntensity: number;
  baseEnvIntensity: number;
  baseShadowRadius: number;
  isNight?: boolean;
}

export interface ComputedLightingParams {
  shadowIntensity: number;
  bloomIntensity: number;
  castShadowsEnabled: boolean;
  castShadowOpacity: number;
  contactAoOpacity: number;
  /** Multiplier applied onto the pillar's unlit/base side-face color relative to 1.0 at shadow=100% */
  sideDarknessMultiplier: number;
  /** Absolute side-face color scalar resolved from baseSideScale */
  sideScale: number;
  sunIntensity: number;
  hemiIntensity: number;
  skyFillIntensity: number;
  /** Upward bounce / ambient lift when shadows are flattened toward 0% (0..1 blend toward sky) */
  ambientGroundLift: number;
  envIntensity: number;
  shadowRadius: number;
  bloomEnabled: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Computes exact lighting, shadow, side-face shading, ambient inverse fill, shadow softness,
 * and bloom parameters for any Shadow (0..150%) and Bloom (0..150%) setting.
 *
 * Strictly preserves 100% identity at (shadow=100, bloom=0) and completely bypasses bloom at 0%.
 */
export function computeLightingParams(
  rawShadowPct: number,
  rawBloomPct: number,
  base: ComputedLightingBase
): ComputedLightingParams {
  const shadowIntensity = sanitizeShadowIntensity(rawShadowPct);
  const bloomIntensity = sanitizeBloomIntensity(rawBloomPct);

  const s = shadowIntensity / 100; // 0.0 .. 1.5
  const lowT = clamp(s, 0, 1); // 0 -> 0%, 1 -> 100%
  const highT = clamp((s - 1) / 0.5, 0, 1); // 0 -> 100%, 1 -> 150%

  // 1. Floor cast shadow opacity (0 at 0%, exact base at 100%, deep & bold at 150%)
  const castShadowsEnabled = shadowIntensity > 0;
  const castShadowOpacity = !castShadowsEnabled
    ? 0
    : s <= 1
      ? base.baseShadowOpacity * Math.pow(lowT, 1.05)
      : lerp(base.baseShadowOpacity, Math.min(0.86, base.baseShadowOpacity * 1.82), highT);

  // 2. Contact AO strength at pillar base (0 at 0%, exact base at 100%, tighter & darker at 150%)
  const contactAoOpacity = !castShadowsEnabled
    ? 0
    : s <= 1
      ? base.baseContactAoOpacity * Math.pow(lowT, 0.92)
      : lerp(base.baseContactAoOpacity, Math.min(0.96, base.baseContactAoOpacity * 1.38), highT);

  // 3. Pillar side-face shading:
  //    At 0% -> even flat lighting (side approaches front brightness: ~0.95)
  //    At 100% -> exact baseSideScale (e.g. 0.58 on Bold Tiles)
  //    At 150% -> stronger contrast (~0.62 * baseSideScale) while front stays bright
  const sideScale =
    s <= 1
      ? lerp(Math.max(base.baseSideScale, 0.95), base.baseSideScale, lowT)
      : lerp(base.baseSideScale, base.baseSideScale * 0.62, highT);
  const sideDarknessMultiplier =
    base.baseSideScale > 0.001 ? sideScale / base.baseSideScale : 1.0;

  // 4. Inverse ambient & fill balancing so front faces keep constant clean luminance without washout:
  //    - At 0%: reduce directional key & boost omnidirectional hemisphere/fill -> even flat look
  //    - At 100%: exact base values (1.0x)
  //    - At 150%: lower ambient/fill so shadows remain dark and crisp, boost key slightly for sun punch
  const nightScale = base.isNight ? 0.68 : 1.0;
  const sunIntensity =
    s <= 1
      ? lerp(base.baseSunIntensity * 0.54, base.baseSunIntensity, lowT)
      : lerp(base.baseSunIntensity, base.baseSunIntensity * 1.14, highT);

  const flatHemiTarget = Math.min(1.65, base.baseHemiIntensity + 0.96 * nightScale);
  const deepHemiTarget = Math.max(0.08, base.baseHemiIntensity * 0.34);
  const hemiIntensity =
    s <= 1
      ? lerp(flatHemiTarget, base.baseHemiIntensity, lowT)
      : lerp(base.baseHemiIntensity, deepHemiTarget, highT);

  const flatSkyFill = Math.max(base.baseSkyFillIntensity, 0.42 * nightScale);
  const deepSkyFill = base.baseSkyFillIntensity * 0.25;
  const skyFillIntensity =
    s <= 1
      ? lerp(flatSkyFill, base.baseSkyFillIntensity, lowT)
      : lerp(base.baseSkyFillIntensity, deepSkyFill, highT);

  const ambientGroundLift = s < 1 ? (1 - lowT) * 0.68 : 0;

  // Slightly soften IBL reflections when dramatic shadows drop ambient fill
  const envIntensity =
    s <= 1
      ? lerp(base.baseEnvIntensity * 0.92, base.baseEnvIntensity, lowT)
      : lerp(base.baseEnvIntensity, base.baseEnvIntensity * 0.86, highT);

  // 5. Shadow softness: wider & softer at low values, slightly sharper at high values
  const shadowRadius =
    s <= 1
      ? lerp(base.baseShadowRadius + 2.2, base.baseShadowRadius, lowT)
      : lerp(base.baseShadowRadius, Math.max(1.2, base.baseShadowRadius - 0.95), highT);

  // 6. Selective HDR Bloom: strictly OFF at 0%, maps 0..150% -> strength 0..1.2, radius 0.5, threshold 0.85
  const bloomEnabled = bloomIntensity > 0;
  const bloomT = bloomIntensity / 150;
  const bloomStrength = bloomEnabled ? Number((bloomT * 1.2).toFixed(4)) : 0;

  return {
    shadowIntensity,
    bloomIntensity,
    castShadowsEnabled,
    castShadowOpacity,
    contactAoOpacity,
    sideDarknessMultiplier,
    sideScale,
    sunIntensity,
    hemiIntensity,
    skyFillIntensity,
    ambientGroundLift,
    envIntensity,
    shadowRadius,
    bloomEnabled,
    bloomStrength,
    bloomRadius: 0.5,
    bloomThreshold: 0.85,
  };
}

export interface LightingStyleHint {
  level: 'ok' | 'warning' | 'tip';
  message?: string;
  suggestedActionLabel?: string;
  suggestedPatch?: Partial<VideoTemplateConfig>;
}

/**
 * Evaluates current Shadow & Bloom settings against active Floor + Pillar styles to emit
 * a concise 1-line warning if too dark / too bright, or an optional bloom suggestion for glow styles.
 * Never mutates settings automatically.
 */
export function evaluateLightingStyleHint(
  rawShadowPct: number,
  rawBloomPct: number,
  floorStyle: FloorStyleId,
  pillarStyle: PillarStyleId,
  colorMode: PillarColorMode = 'perItem',
  accentColor = '#2563eb'
): LightingStyleHint {
  const shadow = sanitizeShadowIntensity(rawShadowPct);
  const bloom = sanitizeBloomIntensity(rawBloomPct);
  const floor = FLOOR_STYLE_MAP[floorStyle] ?? FLOOR_STYLE_MAP.glossyTiles;
  const pillar = PILLAR_STYLE_MAP[pillarStyle] ?? PILLAR_STYLE_MAP.brushedSteel;
  const accentLum = relativeLuminanceHex(accentColor);

  const isDarkPillar =
    pillarStyle === 'carbonFibre' ||
    pillarStyle === 'neonGrid' ||
    (colorMode === 'singleAccent' && accentLum < 0.08 && pillar.supportsAccent);

  const isLightPillar =
    pillarStyle === 'concrete' ||
    pillarStyle === 'marble' ||
    pillarStyle === 'polishedMetal' ||
    (colorMode === 'singleAccent' && accentLum > 0.62);

  if ((floor.tone === 'dark' && isDarkPillar && shadow >= 120) || (floorStyle === 'darkMirror' && shadow >= 135)) {
    return {
      level: 'warning',
      message: `${floor.label} + ${pillar.label} reads quite dark at ${shadow}% Shadow — try 85–100%.`,
      suggestedActionLabel: 'Set Shadow 95%',
      suggestedPatch: { shadowIntensity: 95 },
    };
  }

  if (isDarkPillar && shadow >= 135) {
    return {
      level: 'warning',
      message: `High shadows (${shadow}%) may crush detail on ${pillar.label} side faces.`,
      suggestedActionLabel: 'Set Shadow 100%',
      suggestedPatch: { shadowIntensity: 100 },
    };
  }

  if (
    (floor.tone === 'light' && isLightPillar && bloom >= 115) ||
    (floorStyle === 'snowIce' && shadow <= 25 && bloom >= 75) ||
    (bloom >= 135 && floor.tone === 'light')
  ) {
    return {
      level: 'warning',
      message: `Bright ${floor.label} with ${bloom}% Bloom may soften highlights — try 60–80% Bloom.`,
      suggestedActionLabel: 'Set Bloom 75%',
      suggestedPatch: { bloomIntensity: 75 },
    };
  }

  if (floor.tone === 'light' && isLightPillar && shadow <= 20) {
    return {
      level: 'warning',
      message: `Low shadow (${shadow}%) on ${floor.label} flattens ${pillar.label} depth — try 70–100%.`,
      suggestedActionLabel: 'Set Shadow 85%',
      suggestedPatch: { shadowIntensity: 85 },
    };
  }

  if (
    bloom === 0 &&
    (pillarStyle === 'neonGrid' || pillarStyle === 'frostedGlass' || floorStyle === 'darkMirror')
  ) {
    return {
      level: 'tip',
      message: `Tip: ${pillarStyle === 'neonGrid' || pillarStyle === 'frostedGlass' ? pillar.label : floor.label} looks extra crisp with subtle Bloom.`,
      suggestedActionLabel: 'Try 35% Bloom',
      suggestedPatch: { bloomIntensity: 35 },
    };
  }

  return { level: 'ok' };
}

export const DEFAULT_SCENE_LIGHTING_PRESET: SceneLightingPresetId = 'goldenHour';
export const DEFAULT_SUN_AZIMUTH = 300;
export const DEFAULT_SUN_ELEVATION = 32;
export const DEFAULT_SUN_INTENSITY = 3.2;
export const DEFAULT_LIGHTING_WARMTH = 45;
export const DEFAULT_SHADOW_STRENGTH = 0.65;
export const DEFAULT_SHADOW_SOFTNESS = 3.0;
export const DEFAULT_HAZE_DENSITY = 0.003;
export const DEFAULT_EXPOSURE = 0.96;
export const DEFAULT_SUN_RAYS_STRENGTH = 0.12;
export const DEFAULT_GOLDEN_HOUR_BLOOM_PCT = 25;

export interface SceneLightingSliderValues {
  lightingPreset: SceneLightingPresetId;
  sunAzimuth: number; // 0..360
  sunElevation: number; // 10..80
  sunIntensity: number; // 0..6
  lightingWarmth: number; // -100..100
  shadowStrength: number; // 0..1
  shadowSoftness: number; // 0..8
  hazeDensity: number; // 0..0.03
  exposure: number; // 0.6..1.6
  sunRaysStrength: number; // 0..0.4
  bloomIntensity: number; // 0..150 (%)
}

export interface SceneLightingPresetDef {
  id: SceneLightingPresetId;
  label: string;
  subtitle: string;
  sliders: SceneLightingSliderValues;
  sunColorHex: string;
  shadowColorHex: string;
  hemiSkyHex: string;
  hemiGroundHex: string;
  hemiIntensity: number;
  fillColorHex: string;
  fillIntensity: number;
  rimColorHex: string;
  rimIntensity: number;
  skyZenithHex: string;
  skyMidHex: string;
  skyHorizonHex: string;
  fogColorHex: string;
  cloudLitHex: string;
  cloudShadeHex: string;
  cloudAmountPct: number;
  stormIntensity: number;
}

export const SCENE_LIGHTING_PRESETS: readonly SceneLightingPresetDef[] = [
  {
    id: 'goldenHour',
    label: 'Golden Hour',
    subtitle: 'Warm gold sun (32°), cool shadows & soft haze',
    sliders: {
      lightingPreset: 'goldenHour',
      sunAzimuth: 300,
      sunElevation: 32,
      sunIntensity: 3.2,
      lightingWarmth: 45,
      shadowStrength: 0.65,
      shadowSoftness: 3.0,
      hazeDensity: 0.003,
      exposure: 0.96,
      sunRaysStrength: 0.12,
      bloomIntensity: 25,
    },
    sunColorHex: '#FFD9A0',
    shadowColorHex: '#152442',
    hemiSkyHex: '#8AB8F0',
    hemiGroundHex: '#B89B6A',
    hemiIntensity: 0.4,
    fillColorHex: '#7AA8F0',
    fillIntensity: 0.42,
    rimColorHex: '#FFE0B0',
    rimIntensity: 0.3,
    skyZenithHex: '#16469A',
    skyMidHex: '#3E7FD2',
    skyHorizonHex: '#F2C794',
    fogColorHex: '#9AB8DC',
    cloudLitHex: '#FFF6E8',
    cloudShadeHex: '#8BAAD4',
    cloudAmountPct: 48,
    stormIntensity: 0,
  },
  {
    id: 'midday',
    label: 'Midday',
    subtitle: 'High crisp sun (65°), whiter light, short sharp shadows',
    sliders: {
      lightingPreset: 'midday',
      sunAzimuth: 300,
      sunElevation: 65,
      sunIntensity: 3.4,
      lightingWarmth: 0,
      shadowStrength: 0.58,
      shadowSoftness: 1.5,
      hazeDensity: 0.003,
      exposure: 1.02,
      sunRaysStrength: 0.04,
      bloomIntensity: 15,
    },
    sunColorHex: '#FFF7EE',
    shadowColorHex: '#1a2a4a',
    hemiSkyHex: '#A6D4FF',
    hemiGroundHex: '#C8CED6',
    hemiIntensity: 0.52,
    fillColorHex: '#A2C6FF',
    fillIntensity: 0.42,
    rimColorHex: '#FFF5E0',
    rimIntensity: 0.58,
    skyZenithHex: '#1E64D8',
    skyMidHex: '#56A3F5',
    skyHorizonHex: '#D6ECFD',
    fogColorHex: '#D8EDFC',
    cloudLitHex: '#FFFFFF',
    cloudShadeHex: '#A4C6E9',
    cloudAmountPct: 42,
    stormIntensity: 0,
  },
  {
    id: 'sunset',
    label: 'Sunset',
    subtitle: 'Low amber sun (12°), dramatic long shadows',
    sliders: {
      lightingPreset: 'sunset',
      sunAzimuth: 294,
      sunElevation: 12,
      sunIntensity: 3.0,
      lightingWarmth: 90,
      shadowStrength: 0.72,
      shadowSoftness: 4.5,
      hazeDensity: 0.013,
      exposure: 1.08,
      sunRaysStrength: 0.24,
      bloomIntensity: 30,
    },
    sunColorHex: '#FFAE5C',
    shadowColorHex: '#1a2442',
    hemiSkyHex: '#FFBF88',
    hemiGroundHex: '#A8794B',
    hemiIntensity: 0.42,
    fillColorHex: '#7FA9F5',
    fillIntensity: 0.55,
    rimColorHex: '#FFD29E',
    rimIntensity: 0.95,
    skyZenithHex: '#23336D',
    skyMidHex: '#C8655A',
    skyHorizonHex: '#FFB36B',
    fogColorHex: '#F5B87B',
    cloudLitHex: '#FFE2B5',
    cloudShadeHex: '#84506B',
    cloudAmountPct: 54,
    stormIntensity: 0,
  },
  {
    id: 'overcast',
    label: 'Overcast',
    subtitle: 'Soft diffused skylight, grey sky & gentle shadows',
    sliders: {
      lightingPreset: 'overcast',
      sunAzimuth: 300,
      sunElevation: 48,
      sunIntensity: 1.4,
      lightingWarmth: -30,
      shadowStrength: 0.32,
      shadowSoftness: 6.5,
      hazeDensity: 0.014,
      exposure: 1.0,
      sunRaysStrength: 0.0,
      bloomIntensity: 0,
    },
    sunColorHex: '#E5EDF5',
    shadowColorHex: '#243044',
    hemiSkyHex: '#CBD5E1',
    hemiGroundHex: '#838D9B',
    hemiIntensity: 0.85,
    fillColorHex: '#CBD5E1',
    fillIntensity: 0.46,
    rimColorHex: '#E2E8F0',
    rimIntensity: 0.35,
    skyZenithHex: '#64748B',
    skyMidHex: '#94A3B8',
    skyHorizonHex: '#CBD5E1',
    fogColorHex: '#C4CFD9',
    cloudLitHex: '#E8EEF4',
    cloudShadeHex: '#6B7C90',
    cloudAmountPct: 88,
    stormIntensity: 0.22,
  },
];

export const SCENE_LIGHTING_PRESET_MAP: Record<SceneLightingPresetId, SceneLightingPresetDef> =
  Object.fromEntries(SCENE_LIGHTING_PRESETS.map((p) => [p.id, p])) as Record<
    SceneLightingPresetId,
    SceneLightingPresetDef
  >;

export function sanitizeSceneLightingPresetId(val: unknown): SceneLightingPresetId {
  if (val === 'midday' || val === 'sunset' || val === 'overcast' || val === 'goldenHour') {
    return val;
  }
  return DEFAULT_SCENE_LIGHTING_PRESET;
}

export function buildSceneLightingPresetPatch(
  presetId: SceneLightingPresetId
): Partial<VideoTemplateConfig> {
  const def = SCENE_LIGHTING_PRESET_MAP[presetId] ?? SCENE_LIGHTING_PRESET_MAP.goldenHour;
  return {
    lightingPreset: def.id,
    sunAzimuth: def.sliders.sunAzimuth,
    sunElevation: def.sliders.sunElevation,
    sunIntensity: def.sliders.sunIntensity,
    lightingWarmth: def.sliders.lightingWarmth,
    shadowStrength: def.sliders.shadowStrength,
    shadowSoftness: def.sliders.shadowSoftness,
    hazeDensity: def.sliders.hazeDensity,
    exposure: def.sliders.exposure,
    sunRaysStrength: def.sliders.sunRaysStrength,
    bloomIntensity: def.sliders.bloomIntensity,
  };
}

export function resolveSceneLightingSliders(
  config?: Partial<VideoTemplateConfig> | null
): SceneLightingSliderValues {
  const presetId = sanitizeSceneLightingPresetId(config?.lightingPreset);
  const base = (SCENE_LIGHTING_PRESET_MAP[presetId] ?? SCENE_LIGHTING_PRESET_MAP.goldenHour)
    .sliders;

  const numOr = (v: unknown, fallback: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : fallback;

  // Backward compat: if legacy shadowIntensity was explicitly changed without shadowStrength
  let fallbackShadowStrength = base.shadowStrength;
  if (
    typeof config?.shadowStrength !== 'number' &&
    typeof config?.shadowIntensity === 'number' &&
    Number.isFinite(config.shadowIntensity) &&
    config.shadowIntensity !== 100
  ) {
    fallbackShadowStrength = clamp(base.shadowStrength * (config.shadowIntensity / 100), 0, 1);
  }

  return {
    lightingPreset: presetId,
    sunAzimuth: numOr(config?.sunAzimuth, base.sunAzimuth, 0, 360),
    sunElevation: numOr(config?.sunElevation, base.sunElevation, 10, 80),
    sunIntensity: numOr(config?.sunIntensity, base.sunIntensity, 0, 6),
    lightingWarmth: numOr(config?.lightingWarmth, base.lightingWarmth, -100, 100),
    shadowStrength: numOr(config?.shadowStrength, fallbackShadowStrength, 0, 1),
    shadowSoftness: numOr(config?.shadowSoftness, base.shadowSoftness, 0, 8),
    hazeDensity: numOr(config?.hazeDensity, base.hazeDensity, 0, 0.03),
    exposure: numOr(config?.exposure, base.exposure, 0.6, 1.6),
    sunRaysStrength: numOr(config?.sunRaysStrength, base.sunRaysStrength, 0, 0.4),
    bloomIntensity: numOr(config?.bloomIntensity, base.bloomIntensity, 0, 150),
  };
}

/**
 * Converts azimuth (degrees clockwise from +Z back toward viewer; 300° = upper-left slightly behind)
 * and elevation (degrees above horizon; 32° = ~1.6-1.8x shadow length) into a unit light direction vector.
 *
 * Because camera is at +Z looking toward -Z:
 *   x = cos(el) * sin(az)   -> at 300°, x = -0.734 (left)
 *   y = sin(el)             -> at  32°, y = +0.530 (up)
 *   z = -cos(el) * cos(az)  -> at 300°, z = -0.424 (slightly behind pillars)
 * Shadow projection on y=0 runs along (-x, -z) = (+0.734, +0.424) toward right & viewer.
 */
export function computeSunDirectionVector(
  azimuthDeg = DEFAULT_SUN_AZIMUTH,
  elevationDeg = DEFAULT_SUN_ELEVATION
): [number, number, number] {
  const az = (clamp(azimuthDeg, 0, 360) * Math.PI) / 180;
  const el = (clamp(elevationDeg, 5, 89) * Math.PI) / 180;
  const cosEl = Math.cos(el);
  const sinEl = Math.sin(el);
  const x = cosEl * Math.sin(az);
  const y = sinEl;
  const z = -cosEl * Math.cos(az);
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [255, 217, 160];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpHexColor(hexA: string, hexB: string, t: number): string {
  const u = clamp(t, 0, 1);
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const r = Math.round(r1 + (r2 - r1) * u);
  const g = Math.round(g1 + (g2 - g1) * u);
  const b = Math.round(b1 + (b2 - b1) * u);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1).toUpperCase()}`;
}

function applyWarmthShiftHex(baseHex: string, warmthDeltaNorm: number): string {
  if (Math.abs(warmthDeltaNorm) < 0.005) return baseHex.toUpperCase();
  if (warmthDeltaNorm > 0) {
    return lerpHexColor(baseHex, '#FF9B42', warmthDeltaNorm * 0.65);
  }
  return lerpHexColor(baseHex, '#C4DCFF', -warmthDeltaNorm * 0.65);
}

export interface ResolvedSceneLighting {
  sliders: SceneLightingSliderValues;
  preset: SceneLightingPresetDef;
  sunDir: [number, number, number];
  sunColorHex: string;
  sunIntensity: number;
  shadowColorHex: string;
  shadowOpacity: number;
  castShadowsEnabled: boolean;
  shadowRadius: number;
  shadowBias: number;
  shadowNormalBias: number;
  hemiSkyHex: string;
  hemiGroundHex: string;
  hemiIntensity: number;
  fillColorHex: string;
  fillIntensity: number;
  rimColorHex: string;
  rimIntensity: number;
  rimEnabled: boolean;
  skyZenithHex: string;
  skyMidHex: string;
  skyHorizonHex: string;
  fogColorHex: string;
  fogEnabled: boolean;
  fogDensity: number;
  cloudLitHex: string;
  cloudShadeHex: string;
  exposure: number;
  sunRaysStrength: number;
  bloomEnabled: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  gradeContrast: number;
  gradeVibrance: number;
  gradeWarmth: number;
  gradeCoolShadows: number;
  gradeVignetteStrength: number;
  tier: PerformancePreset;
}

export function resolveSceneLighting(
  config?: Partial<VideoTemplateConfig> | null,
  tier: PerformancePreset = 'high'
): ResolvedSceneLighting {
  const sliders = resolveSceneLightingSliders(config);
  const preset =
    SCENE_LIGHTING_PRESET_MAP[sliders.lightingPreset] ?? SCENE_LIGHTING_PRESET_MAP.goldenHour;
  const sunDir = computeSunDirectionVector(sliders.sunAzimuth, sliders.sunElevation);

  // Warmth normalized relative to the active preset's baseline warmth (-1..+1)
  const warmthDelta = clamp((sliders.lightingWarmth - preset.sliders.lightingWarmth) / 100, -1, 1);

  const sunColorHex = applyWarmthShiftHex(preset.sunColorHex, warmthDelta);
  const skyHorizonHex = applyWarmthShiftHex(preset.skyHorizonHex, warmthDelta * 0.65);
  const fogColorHex = applyWarmthShiftHex(preset.fogColorHex, warmthDelta * 0.65);
  const cloudLitHex = applyWarmthShiftHex(preset.cloudLitHex, warmthDelta * 0.45);
  const rimColorHex = applyWarmthShiftHex(preset.rimColorHex, warmthDelta * 0.55);
  const hemiGroundHex = applyWarmthShiftHex(preset.hemiGroundHex, warmthDelta * 0.35);

  const isLowOrMed = tier === 'low' || tier === 'medium';

  // Bloom: threshold ~0.9 so only brightest highlights bloom; 25% -> strength 0.20 (no full-screen haze)
  const bloomEnabled = sliders.bloomIntensity > 0;
  const bloomStrength = bloomEnabled ? Number(((sliders.bloomIntensity / 150) * 1.2).toFixed(4)) : 0;

  // Grade split toning tracks warmth slider cleanly
  const absWarmthNorm = sliders.lightingWarmth / 100; // -1..+1
  const gradeWarmth = clamp(0.014 + absWarmthNorm * 0.032, -0.01, 0.055);
  const gradeCoolShadows = clamp(0.02 - absWarmthNorm * 0.008, 0.008, 0.035);

  return {
    sliders,
    preset,
    sunDir,
    sunColorHex,
    sunIntensity: sliders.sunIntensity,
    shadowColorHex: preset.shadowColorHex,
    shadowOpacity: sliders.shadowStrength,
    castShadowsEnabled: sliders.shadowStrength > 0.005,
    shadowRadius: sliders.shadowSoftness,
    shadowBias: -0.0004,
    shadowNormalBias: 0.03,
    hemiSkyHex: preset.hemiSkyHex,
    hemiGroundHex,
    hemiIntensity: preset.hemiIntensity,
    fillColorHex: preset.fillColorHex,
    fillIntensity: preset.fillIntensity,
    rimColorHex,
    rimIntensity: isLowOrMed ? 0 : preset.rimIntensity,
    rimEnabled: !isLowOrMed && preset.rimIntensity > 0.01,
    skyZenithHex: preset.skyZenithHex,
    skyMidHex: preset.skyMidHex,
    skyHorizonHex,
    fogColorHex,
    fogEnabled: !isLowOrMed && sliders.hazeDensity > 0.0001,
    fogDensity: sliders.hazeDensity,
    cloudLitHex,
    cloudShadeHex: preset.cloudShadeHex,
    exposure: sliders.exposure,
    sunRaysStrength: isLowOrMed ? 0 : sliders.sunRaysStrength,
    bloomEnabled,
    bloomStrength,
    bloomRadius: 0.36,
    bloomThreshold: 0.9,
    gradeContrast: 1.07,
    gradeVibrance: 1.05,
    gradeWarmth,
    gradeCoolShadows,
    gradeVignetteStrength: 0.15,
    tier,
  };
}

export interface ShadowCasterBox {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  height: number;
}

export interface TightShadowFrustum {
  left: number;
  right: number;
  bottom: number;
  top: number;
  near: number;
  far: number;
  target: [number, number, number];
  sunPos: [number, number, number];
}

/**
 * Fits an orthographic directional-light shadow camera tightly around visible pillars
 * AND their projected shadows on the y=0 floor, adding 10% padding margin and tight near/far.
 */
export function computeTightShadowBounds(
  pillars: readonly ShadowCasterBox[],
  sunDir: readonly [number, number, number],
  lightDistance = 195
): TightShadowFrustum | null {
  if (pillars.length === 0) return null;

  const sx = sunDir[0];
  const sy = Math.max(0.08, sunDir[1]);
  const sz = sunDir[2];

  // Build orthonormal light basis matching DirectionalLight lookAt: right = normalize(up x sunDir), up = sunDir x right
  let rx = 0 * sz - 1 * sx; // wait: cross((0,1,0), sunDir) = (1*sz - 0*sy, 0*sx - 0*sz, 0*sy - 1*sx) = (sz, 0, -sx)
  rx = sz;
  let ry = 0;
  let rz = -sx;
  let rLen = Math.hypot(rx, ry, rz);
  if (rLen < 1e-4) {
    rx = 1;
    ry = 0;
    rz = 0;
    rLen = 1;
  }
  rx /= rLen;
  ry /= rLen;
  rz /= rLen;

  // sunUp = cross(sunDir, right)
  const ux = sy * rz - sz * ry;
  const uy = sz * rx - sx * rz;
  const uz = sx * ry - sy * rx;

  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  let minD = Infinity;
  let maxD = -Infinity;

  const pushPoint = (px: number, py: number, pz: number) => {
    const u = px * rx + py * ry + pz * rz;
    const v = px * ux + py * uy + pz * uz;
    const d = px * sx + py * sy + pz * sz;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
    if (d < minD) minD = d;
    if (d > maxD) maxD = d;
  };

  // Shadow projection vector from top of pillar onto y=0 floor: p - (y/sy)*sunDir
  const projX = sx / sy;
  const projZ = sz / sy;

  for (let i = 0; i < pillars.length; i++) {
    const p = pillars[i];
    const h = Math.max(0.2, p.height);
    const x0 = p.x - p.halfW;
    const x1 = p.x + p.halfW;
    const z0 = p.z - p.halfD;
    const z1 = p.z + p.halfD;

    // Top 4 + Base 4 corners of pillar
    pushPoint(x0, 0, z0);
    pushPoint(x1, 0, z0);
    pushPoint(x0, 0, z1);
    pushPoint(x1, 0, z1);
    pushPoint(x0, h, z0);
    pushPoint(x1, h, z0);
    pushPoint(x0, h, z1);
    pushPoint(x1, h, z1);

    // Projected shadow footprint on y=0 floor so floor shadow receiver depth stays strictly inside [near, far]
    pushPoint(x0 - h * projX, 0, z0 - h * projZ);
    pushPoint(x1 - h * projX, 0, z0 - h * projZ);
    pushPoint(x0 - h * projX, 0, z1 - h * projZ);
    pushPoint(x1 - h * projX, 0, z1 - h * projZ);
  }

  const rawSpanU = Math.max(8, maxU - minU);
  const rawSpanV = Math.max(8, maxV - minV);
  const marginU = Math.max(1.5, rawSpanU * 0.1);
  const marginV = Math.max(1.5, rawSpanV * 0.1);
  const marginD = Math.max(4.0, (maxD - minD) * 0.1);

  const halfSpanU = rawSpanU * 0.5 + marginU;
  const halfSpanV = rawSpanV * 0.5 + marginV;

  const centerU = (minU + maxU) * 0.5;
  const centerV = (minV + maxV) * 0.5;
  const centerD = (minD + maxD) * 0.5;

  const tx = rx * centerU + ux * centerV + sx * centerD;
  const ty = ry * centerU + uy * centerV + sy * centerD;
  const tz = rz * centerU + uz * centerV + sz * centerD;

  const halfSpanD = (maxD - minD) * 0.5 + marginD;
  const near = Math.max(1.0, lightDistance - halfSpanD);
  const far = lightDistance + halfSpanD;

  return {
    left: -halfSpanU,
    right: halfSpanU,
    bottom: -halfSpanV,
    top: halfSpanV,
    near,
    far,
    target: [tx, ty, tz],
    sunPos: [tx + sx * lightDistance, ty + sy * lightDistance, tz + sz * lightDistance],
  };
}

