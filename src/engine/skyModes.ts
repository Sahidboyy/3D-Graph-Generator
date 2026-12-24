import type { FloorStyleId, PillarStyleId, SkyModeId, VideoTemplateConfig } from '../types/template';
import { clamp } from '../utils/timeline';
import type { FloorStyleDef } from './lookStyles';

export interface SkyModeDef {
  id: SkyModeId;
  label: string;
  subtitle: string;
  zenith: string;
  mid: string;
  horizon: string;
  fogColor: string;
  cloudLit: string;
  cloudShade: string;
  sunColor: string;
  sunDir: [number, number, number];
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  skyFillColor: string;
  skyFillIntensity: number;
  defaultCloudAmount: number; // 0..100
  nightMode: boolean;
  tone: 'light' | 'mid' | 'dark';
  starIntensity: number;
  moonIntensity: number;
  planetIntensity: number;
  stormIntensity: number;
  envBoost: number;
  cloudStyle?: 'cumulus' | 'cirrus' | 'altocumulus' | 'hazy' | 'dramatic';
  group?: 'daylight' | 'sunset' | 'night' | 'studio';
}

export const DEFAULT_SKY_MODE: SkyModeId = 'clearBlueDay';
export const DEFAULT_SKY_BRIGHTNESS = 100;

export const SKY_MODES: readonly SkyModeDef[] = [
  {
    id: 'clearBlueDay',
    label: 'Clear Blue Day',
    subtitle: 'Bright cobalt sky, crisp white cumulus',
    zenith: '#1964dc',
    mid: '#479cf6',
    horizon: '#cce4fc',
    fogColor: '#cce4fc',
    cloudLit: '#ffffff',
    cloudShade: '#a4c6e9',
    sunColor: '#ffe4b5',
    sunDir: [-0.72, 0.56, 0.42],
    sunIntensity: 2.85,
    hemiSky: '#70b8ff',
    hemiGround: '#0b111c',
    hemiIntensity: 0.56,
    skyFillColor: '#b8dcff',
    skyFillIntensity: 0.0,
    defaultCloudAmount: 45,
    nightMode: false,
    tone: 'mid',
    starIntensity: 0,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 0,
    envBoost: 1.0,
    cloudStyle: 'cumulus',
    group: 'daylight',
  },
  {
    id: 'crispCerulean',
    label: 'High Altitude Clear',
    subtitle: 'Deep alpine cerulean, thin wispy cirrus',
    zenith: '#0b45a1',
    mid: '#2d82e0',
    horizon: '#c2e1fc',
    fogColor: '#c2e1fc',
    cloudLit: '#ffffff',
    cloudShade: '#9cc2ea',
    sunColor: '#fff5e4',
    sunDir: [-0.62, 0.68, 0.39],
    sunIntensity: 3.1,
    hemiSky: '#7abaff',
    hemiGround: '#1a2738',
    hemiIntensity: 0.48,
    skyFillColor: '#cce6ff',
    skyFillIntensity: 0.0,
    defaultCloudAmount: 24,
    nightMode: false,
    tone: 'mid',
    starIntensity: 0,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 0,
    envBoost: 1.05,
    cloudStyle: 'cirrus',
    group: 'daylight',
  },
  {
    id: 'summerNoon',
    label: 'Summer Noon',
    subtitle: 'Vivid azure zenith, turquoise horizon, bright sun',
    zenith: '#0d5ec9',
    mid: '#38a8f0',
    horizon: '#c6eef7',
    fogColor: '#c6eef7',
    cloudLit: '#ffffff',
    cloudShade: '#8fc5df',
    sunColor: '#fffbe8',
    sunDir: [-0.42, 0.82, 0.38],
    sunIntensity: 3.25,
    hemiSky: '#7ad7f5',
    hemiGround: '#243542',
    hemiIntensity: 0.56,
    skyFillColor: '#d0f2fa',
    skyFillIntensity: 0.06,
    defaultCloudAmount: 34,
    nightMode: false,
    tone: 'mid',
    starIntensity: 0,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 0,
    envBoost: 1.08,
    cloudStyle: 'cumulus',
    group: 'daylight',
  },
  {
    id: 'morningMist',
    label: 'Morning Mist',
    subtitle: 'Powder-blue sky with soft peach horizon haze',
    zenith: '#3b6ea8',
    mid: '#87b2d9',
    horizon: '#f7cdb0',
    fogColor: '#e8d0c0',
    cloudLit: '#fff2e6',
    cloudShade: '#a7b6c9',
    sunColor: '#ffd8a8',
    sunDir: [-0.82, 0.36, 0.44],
    sunIntensity: 2.55,
    hemiSky: '#bfd5e8',
    hemiGround: '#4a433d',
    hemiIntensity: 0.66,
    skyFillColor: '#f2e0d0',
    skyFillIntensity: 0.16,
    defaultCloudAmount: 24,
    nightMode: false,
    tone: 'light',
    starIntensity: 0,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 0,
    envBoost: 0.98,
    cloudStyle: 'hazy',
    group: 'daylight',
  },
  {
    id: 'partlyCloudyDramatic',
    label: 'Partly Cloudy',
    subtitle: 'Bold towering cumulus over steel-cobalt sky',
    zenith: '#0f3d85',
    mid: '#346eb8',
    horizon: '#b4cde8',
    fogColor: '#b4cde8',
    cloudLit: '#ffffff',
    cloudShade: '#536e91',
    sunColor: '#ffebc2',
    sunDir: [-0.74, 0.52, 0.42],
    sunIntensity: 3.0,
    hemiSky: '#8bb8e6',
    hemiGround: '#1f2937',
    hemiIntensity: 0.52,
    skyFillColor: '#cbdcf0',
    skyFillIntensity: 0.08,
    defaultCloudAmount: 42,
    nightMode: false,
    tone: 'mid',
    starIntensity: 0,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 0.0,
    envBoost: 1.02,
    cloudStyle: 'dramatic',
    group: 'daylight',
  },
  {
    id: 'mediterraneanSun',
    label: 'Mediterranean Afternoon',
    subtitle: 'Warm cobalt sky, sunlit golden-aqua haze',
    zenith: '#0c52b5',
    mid: '#2c8ee0',
    horizon: '#efe0be',
    fogColor: '#e5dac3',
    cloudLit: '#fffaf0',
    cloudShade: '#8eb1d4',
    sunColor: '#ffe0a3',
    sunDir: [-0.78, 0.44, 0.44],
    sunIntensity: 3.15,
    hemiSky: '#98c7f0',
    hemiGround: '#3d382c',
    hemiIntensity: 0.54,
    skyFillColor: '#f5ebd6',
    skyFillIntensity: 0.1,
    defaultCloudAmount: 30,
    nightMode: false,
    tone: 'mid',
    starIntensity: 0,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 0,
    envBoost: 1.06,
    cloudStyle: 'cumulus',
    group: 'daylight',
  },
  {
    id: 'springPastel',
    label: 'Spring Daylight',
    subtitle: 'Airy sky blue with dappled altocumulus clouds',
    zenith: '#3b82d6',
    mid: '#89c2f2',
    horizon: '#e5eff8',
    fogColor: '#e0ecf7',
    cloudLit: '#ffffff',
    cloudShade: '#b4cbe0',
    sunColor: '#fff4dc',
    sunDir: [-0.66, 0.62, 0.42],
    sunIntensity: 2.75,
    hemiSky: '#b4d8f8',
    hemiGround: '#334155',
    hemiIntensity: 0.64,
    skyFillColor: '#e8f1fa',
    skyFillIntensity: 0.14,
    defaultCloudAmount: 52,
    nightMode: false,
    tone: 'light',
    starIntensity: 0,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 0,
    envBoost: 1.02,
    cloudStyle: 'altocumulus',
    group: 'daylight',
  },
  {
    id: 'softCloudy',
    label: 'Soft Cloudy',
    subtitle: 'Diffused azure sky with layered soft clouds',
    zenith: '#3b82f6',
    mid: '#7cb7f8',
    horizon: '#dcebfb',
    fogColor: '#dcebfb',
    cloudLit: '#f8fafc',
    cloudShade: '#cbd5e1',
    sunColor: '#fff1d6',
    sunDir: [-0.7, 0.58, 0.42],
    sunIntensity: 2.45,
    hemiSky: '#bae6fd',
    hemiGround: '#334155',
    hemiIntensity: 0.72,
    skyFillColor: '#e2e8f0',
    skyFillIntensity: 0.22,
    defaultCloudAmount: 78,
    nightMode: false,
    tone: 'light',
    starIntensity: 0,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 0,
    envBoost: 1.04,
    cloudStyle: 'altocumulus',
    group: 'daylight',
  },
  {
    id: 'goldenHour',
    label: 'Golden Hour Sunset',
    subtitle: 'Warm amber horizon, long dramatic shadows',
    zenith: '#1e295b',
    mid: '#c2544b',
    horizon: '#fdbb74',
    fogColor: '#f5b77b',
    cloudLit: '#ffe2b0',
    cloudShade: '#7c3f58',
    sunColor: '#ffb155',
    sunDir: [-0.88, 0.24, 0.4],
    sunIntensity: 3.1,
    hemiSky: '#fdba74',
    hemiGround: '#2e1a1a',
    hemiIntensity: 0.58,
    skyFillColor: '#f9a8d4',
    skyFillIntensity: 0.2,
    defaultCloudAmount: 55,
    nightMode: false,
    tone: 'mid',
    starIntensity: 0,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 0,
    envBoost: 1.08,
  },
  {
    id: 'overcastGrey',
    label: 'Overcast Grey',
    subtitle: 'Soft cool overcast studio daylight',
    zenith: '#64748b',
    mid: '#94a3b8',
    horizon: '#cbd5e1',
    fogColor: '#c4cfd9',
    cloudLit: '#e2e8f0',
    cloudShade: '#64748b',
    sunColor: '#e2e8f0',
    sunDir: [-0.58, 0.7, 0.4],
    sunIntensity: 1.9,
    hemiSky: '#cbd5e1',
    hemiGround: '#334155',
    hemiIntensity: 0.85,
    skyFillColor: '#cbd5e1',
    skyFillIntensity: 0.3,
    defaultCloudAmount: 92,
    nightMode: false,
    tone: 'light',
    starIntensity: 0,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 0.25,
    envBoost: 0.92,
  },
  {
    id: 'dawnPinkOrange',
    label: 'Dawn Pink and Orange',
    subtitle: 'Rose-violet zenith fading into warm peach dawn',
    zenith: '#312e81',
    mid: '#db6c85',
    horizon: '#fed7aa',
    fogColor: '#fbcfe8',
    cloudLit: '#ffe4e6',
    cloudShade: '#834b74',
    sunColor: '#ffc299',
    sunDir: [-0.84, 0.28, 0.46],
    sunIntensity: 2.65,
    hemiSky: '#f9a8d4',
    hemiGround: '#271e38',
    hemiIntensity: 0.64,
    skyFillColor: '#fda4af',
    skyFillIntensity: 0.22,
    defaultCloudAmount: 60,
    nightMode: false,
    tone: 'mid',
    starIntensity: 0.12,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 0,
    envBoost: 1.0,
  },
  {
    id: 'blueHourDusk',
    label: 'Blue Hour Dusk',
    subtitle: 'Deep twilight indigo with cool horizon glow',
    zenith: '#0b1536',
    mid: '#1d356b',
    horizon: '#4c75b3',
    fogColor: '#36588f',
    cloudLit: '#93c5fd',
    cloudShade: '#1e293b',
    sunColor: '#93c5fd',
    sunDir: [-0.82, 0.3, 0.48],
    sunIntensity: 1.95,
    hemiSky: '#60a5fa',
    hemiGround: '#090d1b',
    hemiIntensity: 0.5,
    skyFillColor: '#38bdf8',
    skyFillIntensity: 0.28,
    defaultCloudAmount: 48,
    nightMode: true,
    tone: 'dark',
    starIntensity: 0.35,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 0,
    envBoost: 0.85,
  },
  {
    id: 'nightStarsMoon',
    label: 'Night With Stars and Moon',
    subtitle: 'Starry midnight dome with luminous moon',
    zenith: '#020617',
    mid: '#07112b',
    horizon: '#14264e',
    fogColor: '#0e1b38',
    cloudLit: '#475569',
    cloudShade: '#0f172a',
    sunColor: '#cbd5e1',
    sunDir: [-0.66, 0.56, 0.5],
    sunIntensity: 1.65,
    hemiSky: '#3b82f6',
    hemiGround: '#030712',
    hemiIntensity: 0.42,
    skyFillColor: '#60a5fa',
    skyFillIntensity: 0.3,
    defaultCloudAmount: 24,
    nightMode: true,
    tone: 'dark',
    starIntensity: 1.0,
    moonIntensity: 1.0,
    planetIntensity: 0,
    stormIntensity: 0,
    envBoost: 0.78,
  },
  {
    id: 'stormyDarkClouds',
    label: 'Stormy Dark Clouds',
    subtitle: 'Brooding thunderheads with dramatic rim sun',
    zenith: '#111827',
    mid: '#1f2937',
    horizon: '#475569',
    fogColor: '#334155',
    cloudLit: '#94a3b8',
    cloudShade: '#0f172a',
    sunColor: '#fde68a',
    sunDir: [-0.78, 0.42, 0.46],
    sunIntensity: 2.35,
    hemiSky: '#64748b',
    hemiGround: '#090d16',
    hemiIntensity: 0.48,
    skyFillColor: '#94a3b8',
    skyFillIntensity: 0.2,
    defaultCloudAmount: 90,
    nightMode: true,
    tone: 'dark',
    starIntensity: 0,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 1.0,
    envBoost: 0.88,
  },
  {
    id: 'spacePlanet',
    label: 'Space with Stars and a Distant Planet',
    subtitle: 'Deep cosmos, starfield & ringed distant world',
    zenith: '#020208',
    mid: '#060a1e',
    horizon: '#13183b',
    fogColor: '#0c1029',
    cloudLit: '#38bdf8',
    cloudShade: '#090d24',
    sunColor: '#e0f2fe',
    sunDir: [-0.7, 0.52, 0.48],
    sunIntensity: 2.25,
    hemiSky: '#38bdf8',
    hemiGround: '#050510',
    hemiIntensity: 0.4,
    skyFillColor: '#818cf8',
    skyFillIntensity: 0.34,
    defaultCloudAmount: 0,
    nightMode: true,
    tone: 'dark',
    starIntensity: 1.25,
    moonIntensity: 0,
    planetIntensity: 1.0,
    stormIntensity: 0,
    envBoost: 0.82,
  },
  {
    id: 'snowyWhite',
    label: 'Snowy White Sky',
    subtitle: 'Bright alpine winter haze & crisp frost light',
    zenith: '#bae6fd',
    mid: '#e0f2fe',
    horizon: '#f8fafc',
    fogColor: '#eef6fc',
    cloudLit: '#ffffff',
    cloudShade: '#cbd5e1',
    sunColor: '#ffffff',
    sunDir: [-0.65, 0.62, 0.44],
    sunIntensity: 2.3,
    hemiSky: '#e0f2fe',
    hemiGround: '#94a3b8',
    hemiIntensity: 0.92,
    skyFillColor: '#f8fafc',
    skyFillIntensity: 0.25,
    defaultCloudAmount: 65,
    nightMode: false,
    tone: 'light',
    starIntensity: 0,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 0,
    envBoost: 1.05,
  },
  {
    id: 'studioGradient',
    label: 'Studio Plain Gradient',
    subtitle: 'Clean cyclorama gradient with zero clouds',
    zenith: '#334155',
    mid: '#64748b',
    horizon: '#cbd5e1',
    fogColor: '#cbd5e1',
    cloudLit: '#ffffff',
    cloudShade: '#94a3b8',
    sunColor: '#ffffff',
    sunDir: [-0.64, 0.64, 0.42],
    sunIntensity: 2.4,
    hemiSky: '#e2e8f0',
    hemiGround: '#334155',
    hemiIntensity: 0.82,
    skyFillColor: '#f1f5f9',
    skyFillIntensity: 0.28,
    defaultCloudAmount: 0,
    nightMode: false,
    tone: 'mid',
    starIntensity: 0,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 0,
    envBoost: 0.96,
  },
  {
    id: 'customGradient',
    label: 'Custom Colour Gradient',
    subtitle: 'Pick top zenith and bottom horizon colours',
    zenith: '#1e1b4b',
    mid: '#4338ca',
    horizon: '#ec4899',
    fogColor: '#c084fc',
    cloudLit: '#fdf4ff',
    cloudShade: '#7e22ce',
    sunColor: '#fef3c7',
    sunDir: [-0.72, 0.56, 0.42],
    sunIntensity: 2.55,
    hemiSky: '#e9d5ff',
    hemiGround: '#1e1b4b',
    hemiIntensity: 0.62,
    skyFillColor: '#f5d0fe',
    skyFillIntensity: 0.22,
    defaultCloudAmount: 25,
    nightMode: false,
    tone: 'mid',
    starIntensity: 0,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 0,
    envBoost: 1.0,
  },
  {
    id: 'customImage',
    label: 'Custom Image / HDRI Upload',
    subtitle: '360° equirectangular photo or .hdr environment',
    zenith: '#1e293b',
    mid: '#475569',
    horizon: '#94a3b8',
    fogColor: '#64748b',
    cloudLit: '#ffffff',
    cloudShade: '#64748b',
    sunColor: '#fff5e4',
    sunDir: [-0.72, 0.56, 0.42],
    sunIntensity: 2.4,
    hemiSky: '#cbd5e1',
    hemiGround: '#1e293b',
    hemiIntensity: 0.68,
    skyFillColor: '#e2e8f0',
    skyFillIntensity: 0.2,
    defaultCloudAmount: 0,
    nightMode: false,
    tone: 'mid',
    starIntensity: 0,
    moonIntensity: 0,
    planetIntensity: 0,
    stormIntensity: 0,
    envBoost: 1.0,
  },
];

export const SKY_MODE_MAP: Record<SkyModeId, SkyModeDef> = Object.fromEntries(
  SKY_MODES.map((s) => [s.id, s])
) as Record<SkyModeId, SkyModeDef>;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [120, 150, 200];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const u = clamp(t, 0, 1);
  const r = Math.round(r1 + (r2 - r1) * u);
  const g = Math.round(g1 + (g2 - g1) * u);
  const bl = Math.round(b1 + (b2 - b1) * u);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

export function hexRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export interface EffectiveSkyConfig {
  mode: SkyModeId;
  def: SkyModeDef;
  isExplicitSky: boolean;
  brightnessPct: number;
  brightnessFactor: number;
  cloudAmountPct: number;
  cloudFactor: number;
  cloudDrift: boolean;
  zenith: string;
  mid: string;
  horizon: string;
  fogColor: string;
  cloudLit: string;
  cloudShade: string;
  sunColor: string;
  sunDir: [number, number, number];
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  skyFillColor: string;
  skyFillIntensity: number;
  nightMode: boolean;
  customImageUrl?: string;
}

export function resolveEffectiveSky(
  config: VideoTemplateConfig,
  floorDef?: FloorStyleDef
): EffectiveSkyConfig {
  const isExplicitSky = Boolean(config.skyMode && SKY_MODE_MAP[config.skyMode]);
  const inferredMode: SkyModeId = isExplicitSky
    ? config.skyMode!
    : floorDef?.id === 'darkMirror'
      ? 'nightStarsMoon'
      : floorDef?.id === 'wetConcrete'
        ? 'overcastGrey'
        : floorDef?.id === 'sandDunes'
          ? 'goldenHour'
          : floorDef?.id === 'snowIce'
              ? 'snowyWhite'
              : floorDef?.id === 'studioCyc'
                ? 'studioGradient'
                : floorDef?.id === 'cityRooftop'
                  ? 'blueHourDusk'
                  : 'clearBlueDay';

  const def = SKY_MODE_MAP[inferredMode] ?? SKY_MODE_MAP.clearBlueDay;
  const brightnessPct = clamp(
    typeof config.skyBrightness === 'number' && !Number.isNaN(config.skyBrightness)
      ? Math.round(config.skyBrightness)
      : DEFAULT_SKY_BRIGHTNESS,
    30,
    180
  );
  const brightnessFactor = brightnessPct / 100;

  const cloudAmountPct = clamp(
    typeof config.cloudAmount === 'number' && !Number.isNaN(config.cloudAmount)
      ? Math.round(config.cloudAmount)
      : floorDef?.hideClouds && !isExplicitSky
        ? 0
        : def.defaultCloudAmount,
    0,
    100
  );
  const cloudFactor = cloudAmountPct / 100;
  const cloudDrift = config.cloudDrift ?? true;

  let zenith = def.zenith;
  let mid = def.mid;
  let horizon = def.horizon;
  let fogColor = def.fogColor;
  let hemiSky = def.hemiSky;
  let nightMode = def.nightMode;

  // If user didn't pick an explicit sky mode, preserve floor style's bespoke sky palette 1:1
  if (!isExplicitSky && floorDef) {
    zenith = floorDef.skyZenith;
    mid = floorDef.skyMid;
    horizon = floorDef.skyHorizon;
    fogColor = floorDef.fogColor;
    hemiSky = floorDef.hemiSky;
    nightMode = floorDef.nightMode;
  } else if (def.id === 'customGradient') {
    const top = config.skyCustomTopColor || def.zenith;
    const bot = config.skyCustomBottomColor || def.horizon;
    zenith = top;
    mid = mixHex(top, bot, 0.5);
    horizon = bot;
    fogColor = bot;
    hemiSky = mid;
    nightMode = hexRelativeLuminance(mid) < 0.12;
  }

  return {
    mode: def.id,
    def,
    isExplicitSky,
    brightnessPct,
    brightnessFactor,
    cloudAmountPct,
    cloudFactor,
    cloudDrift,
    zenith,
    mid,
    horizon,
    fogColor,
    cloudLit: !isExplicitSky && floorDef ? floorDef.cloudLit : def.cloudLit,
    cloudShade: !isExplicitSky && floorDef ? floorDef.cloudShade : def.cloudShade,
    sunColor: !isExplicitSky && floorDef ? floorDef.sunColor : def.sunColor,
    sunDir: !isExplicitSky && floorDef ? floorDef.sunDir : def.sunDir,
    sunIntensity: (!isExplicitSky && floorDef ? floorDef.sunIntensity : def.sunIntensity) * (0.65 + 0.35 * brightnessFactor),
    hemiSky,
    hemiGround: !isExplicitSky && floorDef ? floorDef.hemiGround : def.hemiGround,
    hemiIntensity: (!isExplicitSky && floorDef ? floorDef.hemiIntensity : def.hemiIntensity) * (0.7 + 0.3 * brightnessFactor),
    skyFillColor: def.skyFillColor,
    skyFillIntensity: def.skyFillIntensity * (0.75 + 0.25 * brightnessFactor),
    nightMode,
    customImageUrl: config.skyCustomImageUrl,
  };
}

export interface SkyReadabilityNote {
  level: 'ok' | 'warning';
  message: string;
}

export function evaluateSkyReadability(
  sky: EffectiveSkyConfig,
  floorStyle: FloorStyleId,
  pillarStyle: PillarStyleId
): SkyReadabilityNote {
  const skyLum = hexRelativeLuminance(sky.mid) * sky.brightnessFactor;
  if (skyLum > 0.65 && (sky.mode === 'snowyWhite' || sky.brightnessPct >= 145)) {
    return {
      level: 'warning',
      message:
        'Very bright sky may soften white rank edges—enable rank outlines or Contrast-aware auto.',
    };
  }
  if (
    (sky.nightMode || sky.brightnessPct <= 55) &&
    (pillarStyle === 'stoneMonolith' || pillarStyle === 'neonWireframe') &&
    floorStyle === 'darkMirror'
  ) {
    return {
      level: 'warning',
      message: 'Dark sky + dark pillars on Dark Mirror lowers silhouettes—increase Sky Brightness or Bloom.',
    };
  }
  return { level: 'ok', message: '' };
}
