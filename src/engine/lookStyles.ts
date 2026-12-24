import type {
  FloorStyleId,
  PillarColorMode,
  PillarStyleId,
  RankingItem,
  VideoTemplateConfig,
} from '../types/template';
import { clamp, resolveBoldTileColors } from '../utils/timeline';

export interface FloorStyleDef {
  id: FloorStyleId;
  label: string;
  subtitle: string;
  defaultReflection: number; // 0..60
  tone: 'light' | 'dark' | 'mid';
  baseHex: string;
  secondaryHex: string;
  accentHex: string;
  skyZenith: string;
  skyMid: string;
  skyHorizon: string;
  fogColor: string;
  cloudLit: string;
  cloudShade: string;
  sunColor: string;
  sunDir: [number, number, number];
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  shadowColor: string;
  shadowOpacity: number;
  nightMode: boolean;
  hideClouds?: boolean;
  horizonCityline?: boolean;
  swatchBg: string;
  swatchGrid: string;
  swatchSky: string;
}

export interface PillarStyleDef {
  id: PillarStyleId;
  label: string;
  subtitle: string;
  tone: 'light' | 'dark' | 'mid' | 'vivid';
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  envMapIntensity: number;
  opacity: number;
  transparent: boolean;
  isHeavy: boolean;
  swatchPrimary: string;
  swatchSecondary: string;
  swatchAccent: string;
}

export type LookPresetId = 'classicCompare' | 'luxury' | 'sports';

export interface LookPresetDef {
  id: LookPresetId;
  label: string;
  subtitle: string;
  floorStyle: FloorStyleId;
  pillarStyle: PillarStyleId;
  floorReflection: number;
  pillarColorMode: PillarColorMode;
  pillarAccentColor?: string;
}

export const DEFAULT_FLOOR_STYLE: FloorStyleId = 'glossyTiles';
export const DEFAULT_PILLAR_STYLE: PillarStyleId = 'boldTiles';
export const DEFAULT_PILLAR_COLOR_MODE: PillarColorMode = 'perItem';
export const DEFAULT_PILLAR_ACCENT_COLOR = '#2563eb';
export const DEFAULT_PILLAR_SECONDARY_COLOR = '#0f172a';

export const FLOOR_STYLES: readonly FloorStyleDef[] = [
  {
    id: 'glossyTiles',
    label: 'Glossy Tiles',
    subtitle: 'Light blue-grey tiles, soft reflection',
    defaultReflection: 30,
    tone: 'light',
    baseHex: '#7d95b0',
    secondaryHex: '#69819c',
    accentHex: '#4f6680',
    skyZenith: '#16469A',
    skyMid: '#3E7FD2',
    skyHorizon: '#F2C794',
    fogColor: '#9AB8DC',
    cloudLit: '#FFF6E8',
    cloudShade: '#8BAAD4',
    sunColor: '#FFD9A0',
    sunDir: [-0.734, 0.53, -0.424],
    sunIntensity: 3.2,
    hemiSky: '#8AB8F0',
    hemiGround: '#B89B6A',
    hemiIntensity: 0.4,
    shadowColor: '#152442',
    shadowOpacity: 0.65,
    nightMode: false,
    swatchBg: '#7d95b0',
    swatchGrid: '#4f6680',
    swatchSky: '#16469A',
  },
  {
    id: 'darkMirror',
    label: 'Dark Mirror',
    subtitle: 'Obsidian mirror, neon-blue grid, night sky',
    defaultReflection: 55,
    tone: 'dark',
    baseHex: '#070a12',
    secondaryHex: '#0d1424',
    accentHex: '#38bdf8',
    skyZenith: '#030612',
    skyMid: '#0a1530',
    skyHorizon: '#162c54',
    fogColor: '#132446',
    cloudLit: '#3b5998',
    cloudShade: '#081024',
    sunColor: '#bfd9ff',
    sunDir: [-0.68, 0.56, 0.47],
    sunIntensity: 2.35,
    hemiSky: '#4b83d8',
    hemiGround: '#070b14',
    hemiIntensity: 0.42,
    shadowColor: '#02040a',
    shadowOpacity: 0.34,
    nightMode: true,
    swatchBg: '#070a12',
    swatchGrid: '#38bdf8',
    swatchSky: '#0b1630',
  },
  {
    id: 'wetConcrete',
    label: 'Wet Concrete',
    subtitle: 'Overcast grey concrete with glossy puddles',
    defaultReflection: 44,
    tone: 'mid',
    baseHex: '#636b75',
    secondaryHex: '#4f5761',
    accentHex: '#38414b',
    skyZenith: '#5f7287',
    skyMid: '#8a9db2',
    skyHorizon: '#c5d0dc',
    fogColor: '#becad6',
    cloudLit: '#dfe7ef',
    cloudShade: '#7c8ea1',
    sunColor: '#eef4ff',
    sunDir: [-0.65, 0.62, 0.44],
    sunIntensity: 2.45,
    hemiSky: '#c7d5e5',
    hemiGround: '#3d4550',
    hemiIntensity: 0.48,
    shadowColor: '#10151c',
    shadowOpacity: 0.44,
    nightMode: false,
    swatchBg: '#636b75',
    swatchGrid: '#38414b',
    swatchSky: '#7c90a6',
  },
  {
    id: 'checkerboard',
    label: 'Checkerboard Classic',
    subtitle: 'Large black & white squares to the horizon',
    defaultReflection: 34,
    tone: 'mid',
    baseHex: '#e2e8f0',
    secondaryHex: '#151b24',
    accentHex: '#64748b',
    skyZenith: '#185ec8',
    skyMid: '#3d8ef0',
    skyHorizon: '#c2def8',
    fogColor: '#c0dcf6',
    cloudLit: '#ffffff',
    cloudShade: '#97bce0',
    sunColor: '#fff0d4',
    sunDir: [-0.71, 0.56, 0.42],
    sunIntensity: 2.95,
    hemiSky: '#a6d2ff',
    hemiGround: '#4a5568',
    hemiIntensity: 0.34,
    shadowColor: '#090e1a',
    shadowOpacity: 0.46,
    nightMode: false,
    swatchBg: '#e2e8f0',
    swatchGrid: '#151b24',
    swatchSky: '#2563eb',
  },
  {
    id: 'sandDunes',
    label: 'Sand Dunes',
    subtitle: 'Warm sand ripples, golden sunset & long shadows',
    defaultReflection: 0,
    tone: 'light',
    baseHex: '#d2a268',
    secondaryHex: '#bc864b',
    accentHex: '#8d5b2d',
    skyZenith: '#2c4c86',
    skyMid: '#c87756',
    skyHorizon: '#f4bd86',
    fogColor: '#e8b382',
    cloudLit: '#ffe2bd',
    cloudShade: '#9e6760',
    sunColor: '#ffcc80',
    sunDir: [-0.84, 0.32, 0.44],
    sunIntensity: 3.15,
    hemiSky: '#ffd7a3',
    hemiGround: '#7a5230',
    hemiIntensity: 0.36,
    shadowColor: '#361f0d',
    shadowOpacity: 0.52,
    nightMode: false,
    swatchBg: '#d2a268',
    swatchGrid: '#9a6635',
    swatchSky: '#d97746',
  },
  {
    id: 'water',
    label: 'Water',
    subtitle: 'Calm shallow water with gentle ripples & reflections',
    defaultReflection: 50,
    tone: 'mid',
    baseHex: '#156a8f',
    secondaryHex: '#0c4868',
    accentHex: '#67d4f2',
    skyZenith: '#1366d8',
    skyMid: '#48a4f8',
    skyHorizon: '#c8ebff',
    fogColor: '#bfe6fc',
    cloudLit: '#ffffff',
    cloudShade: '#9ec8ed',
    sunColor: '#fff5e0',
    sunDir: [-0.69, 0.58, 0.43],
    sunIntensity: 3.05,
    hemiSky: '#b4e0ff',
    hemiGround: '#1a5f7a',
    hemiIntensity: 0.36,
    shadowColor: '#052236',
    shadowOpacity: 0.34,
    nightMode: false,
    swatchBg: '#156a8f',
    swatchGrid: '#67d4f2',
    swatchSky: '#38bdf8',
  },
  {
    id: 'grassField',
    label: 'Grass Field',
    subtitle: 'Short green stadium turf with mowing stripes',
    defaultReflection: 0,
    tone: 'mid',
    baseHex: '#3c802e',
    secondaryHex: '#2f6b24',
    accentHex: '#4f993e',
    skyZenith: '#1663d6',
    skyMid: '#499ef5',
    skyHorizon: '#cae6fb',
    fogColor: '#c3e2fa',
    cloudLit: '#ffffff',
    cloudShade: '#a2c6e8',
    sunColor: '#fff3da',
    sunDir: [-0.71, 0.58, 0.4],
    sunIntensity: 2.95,
    hemiSky: '#aad4ff',
    hemiGround: '#2f5924',
    hemiIntensity: 0.38,
    shadowColor: '#0b1e08',
    shadowOpacity: 0.48,
    nightMode: false,
    swatchBg: '#3c802e',
    swatchGrid: '#2a5d20',
    swatchSky: '#2563eb',
  },
  {
    id: 'cityRooftop',
    label: 'City Rooftop',
    subtitle: 'Dark asphalt, painted lines & blurred skyline',
    defaultReflection: 16,
    tone: 'dark',
    baseHex: '#222730',
    secondaryHex: '#2d333f',
    accentHex: '#eab308',
    skyZenith: '#144491',
    skyMid: '#3773c2',
    skyHorizon: '#9dbfe3',
    fogColor: '#98badf',
    cloudLit: '#f2f6fc',
    cloudShade: '#698bb8',
    sunColor: '#ffebc2',
    sunDir: [-0.74, 0.52, 0.42],
    sunIntensity: 2.85,
    hemiSky: '#98c2f2',
    hemiGround: '#262b34',
    hemiIntensity: 0.36,
    shadowColor: '#070a10',
    shadowOpacity: 0.52,
    nightMode: false,
    horizonCityline: true,
    swatchBg: '#222730',
    swatchGrid: '#eab308',
    swatchSky: '#285ca8',
  },
  {
    id: 'snowIce',
    label: 'Snow / Ice',
    subtitle: 'White-blue ice, subtle cracks & strong reflections',
    defaultReflection: 48,
    tone: 'light',
    baseHex: '#b4d6f2',
    secondaryHex: '#7fb3de',
    accentHex: '#2563eb',
    skyZenith: '#1d4ed8',
    skyMid: '#4f9cf9',
    skyHorizon: '#d6eafd',
    fogColor: '#cfe5fa',
    cloudLit: '#ffffff',
    cloudShade: '#aac8e8',
    sunColor: '#f5f9ff',
    sunDir: [-0.68, 0.56, 0.47],
    sunIntensity: 2.38,
    hemiSky: '#c7e2ff',
    hemiGround: '#7292b0',
    hemiIntensity: 0.34,
    shadowColor: '#1d3b5c',
    shadowOpacity: 0.44,
    nightMode: false,
    swatchBg: '#b4d6f2',
    swatchGrid: '#2563eb',
    swatchSky: '#4f9cf9',
  },
  {
    id: 'studioCyc',
    label: 'Studio Cyc',
    subtitle: 'Seamless matte grey infinity floor & soft shadows',
    defaultReflection: 0,
    tone: 'mid',
    baseHex: '#9da7b5',
    secondaryHex: '#87909d',
    accentHex: '#b2bcc9',
    skyZenith: '#7b8491',
    skyMid: '#88919e',
    skyHorizon: '#8f98a5',
    fogColor: '#8d96a3',
    cloudLit: '#8d96a3',
    cloudShade: '#8d96a3',
    sunColor: '#ffffff',
    sunDir: [-0.62, 0.68, 0.39],
    sunIntensity: 2.35,
    hemiSky: '#e8eef5',
    hemiGround: '#5d6570',
    hemiIntensity: 0.52,
    shadowColor: '#1c2330',
    shadowOpacity: 0.36,
    nightMode: false,
    hideClouds: true,
    swatchBg: '#8d96a3',
    swatchGrid: '#9aa3af',
    swatchSky: '#7b8491',
  },
];

export const PILLAR_STYLES: readonly PillarStyleDef[] = [
  {
    id: 'boldTiles',
    label: 'Bold Tiles',
    subtitle: 'Default glossy ceramic square tiles',
    tone: 'vivid',
    roughness: 0.3,
    metalness: 0.35,
    clearcoat: 0.5,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.22,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    swatchPrimary: '#2563eb',
    swatchSecondary: '#1d4ed8',
    swatchAccent: '#93c5fd',
  },
  {
    id: 'glassSkyscraper',
    label: 'Glass Skyscraper',
    subtitle: 'Reflective curtain-wall glass & thin mullions',
    tone: 'mid',
    roughness: 0.08,
    metalness: 0.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.55,
    opacity: 1,
    transparent: false,
    isHeavy: true,
    swatchPrimary: '#33658a',
    swatchSecondary: '#1e3a5f',
    swatchAccent: '#cbd5e1',
  },
  {
    id: 'goldBars',
    label: 'Gold Bars',
    subtitle: 'Polished beveled bullion metal & engraved lines',
    tone: 'light',
    roughness: 0.2,
    metalness: 0.92,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.55,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    swatchPrimary: '#eab308',
    swatchSecondary: '#a16207',
    swatchAccent: '#fef08a',
  },
  {
    id: 'neonWireframe',
    label: 'Neon Wireframe',
    subtitle: 'Dark core with crisp glowing edge lines',
    tone: 'dark',
    roughness: 0.34,
    metalness: 0.42,
    clearcoat: 0.55,
    clearcoatRoughness: 0.25,
    envMapIntensity: 0.46,
    opacity: 1,
    transparent: false,
    isHeavy: true,
    swatchPrimary: '#0f172a',
    swatchSecondary: '#050814',
    swatchAccent: '#22d3ee',
  },
  {
    id: 'brick',
    label: 'Brick',
    subtitle: 'Warm red-brown masonry bricks & mortar',
    tone: 'mid',
    roughness: 0.88,
    metalness: 0.02,
    clearcoat: 0.0,
    clearcoatRoughness: 0.9,
    envMapIntensity: 0.14,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    swatchPrimary: '#a94432',
    swatchSecondary: '#7c2d20',
    swatchAccent: '#d6cdc4',
  },
  {
    id: 'stoneMonolith',
    label: 'Stone Monolith',
    subtitle: 'Dark basalt with chiselled edges & rough normal',
    tone: 'dark',
    roughness: 0.84,
    metalness: 0.08,
    clearcoat: 0.04,
    clearcoatRoughness: 0.8,
    envMapIntensity: 0.22,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    swatchPrimary: '#2a303b',
    swatchSecondary: '#181c23',
    swatchAccent: '#525b6c',
  },
  {
    id: 'concreteBrutalist',
    label: 'Concrete Brutalist',
    subtitle: 'Pale architectural concrete with panel seams',
    tone: 'light',
    roughness: 0.92,
    metalness: 0.03,
    clearcoat: 0.0,
    clearcoatRoughness: 0.92,
    envMapIntensity: 0.16,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    swatchPrimary: '#b8c0ca',
    swatchSecondary: '#949ea9',
    swatchAccent: '#697380',
  },
  {
    id: 'candyBlocks',
    label: 'Candy Blocks',
    subtitle: 'Glossy toy bricks with 3D studs on top',
    tone: 'vivid',
    roughness: 0.14,
    metalness: 0.04,
    clearcoat: 0.96,
    clearcoatRoughness: 0.06,
    envMapIntensity: 0.42,
    opacity: 1,
    transparent: false,
    isHeavy: true,
    swatchPrimary: '#ec4899',
    swatchSecondary: '#db2777',
    swatchAccent: '#fbcfe8',
  },
  {
    id: 'paperCut',
    label: 'Paper Cut',
    subtitle: 'Flat matte layered cardstock with soft seams',
    tone: 'vivid',
    roughness: 0.96,
    metalness: 0.0,
    clearcoat: 0.0,
    clearcoatRoughness: 1.0,
    envMapIntensity: 0.08,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    swatchPrimary: '#f97316',
    swatchSecondary: '#ea580c',
    swatchAccent: '#fed7aa',
  },
  {
    id: 'holographic',
    label: 'Holographic',
    subtitle: 'Translucent chromatic glass & subtle scan lines',
    tone: 'mid',
    roughness: 0.14,
    metalness: 0.18,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
    envMapIntensity: 0.98,
    opacity: 0.78,
    transparent: true,
    isHeavy: true,
    swatchPrimary: '#06b6d4',
    swatchSecondary: '#6366f1',
    swatchAccent: '#a5f3fc',
  },
];

export const LOOK_PRESETS: readonly LookPresetDef[] = [
  {
    id: 'classicCompare',
    label: 'Classic Compare',
    subtitle: 'Checkerboard + Bold Tiles',
    floorStyle: 'checkerboard',
    pillarStyle: 'boldTiles',
    floorReflection: 34,
    pillarColorMode: 'perItem',
  },
  {
    id: 'luxury',
    label: 'Luxury',
    subtitle: 'Dark Mirror + Gold Bars',
    floorStyle: 'darkMirror',
    pillarStyle: 'goldBars',
    floorReflection: 55,
    pillarColorMode: 'perItem',
  },
  {
    id: 'sports',
    label: 'Sports',
    subtitle: 'Grass Field + Candy Blocks',
    floorStyle: 'grassField',
    pillarStyle: 'candyBlocks',
    floorReflection: 0,
    pillarColorMode: 'perItem',
  },
];

export const FLOOR_STYLE_MAP: Record<FloorStyleId, FloorStyleDef> = Object.fromEntries(
  FLOOR_STYLES.map((s) => [s.id, s])
) as Record<FloorStyleId, FloorStyleDef>;

export const PILLAR_STYLE_MAP: Record<PillarStyleId, PillarStyleDef> = Object.fromEntries(
  PILLAR_STYLES.map((s) => [s.id, s])
) as Record<PillarStyleId, PillarStyleDef>;

export function isValidFloorStyleId(val: unknown): val is FloorStyleId {
  return typeof val === 'string' && val in FLOOR_STYLE_MAP;
}

export function isValidPillarStyleId(val: unknown): val is PillarStyleId {
  return typeof val === 'string' && val in PILLAR_STYLE_MAP;
}

export function isValidPillarColorMode(val: unknown): val is PillarColorMode {
  return val === 'perItem' || val === 'singleAccent' || val === 'twoToneGradient';
}

export interface EffectiveLookSettings {
  /** True when orthogonal Floor + Pillar style system owns the visual scene instead of legacy themes (cash/cyber/gold/etc.) */
  usesCustomLook: boolean;
  /** True when the scene uses default Glossy Tiles + Bold Tiles look (no stylistic change from original) */
  isDefaultBoldTiles: boolean;
  floorStyle: FloorStyleId;
  pillarStyle: PillarStyleId;
  floorReflection: number; // 0..60
  pillarColorMode: PillarColorMode;
  pillarAccentColor: string;
  pillarSecondaryColor: string;
  floorDef: FloorStyleDef;
  pillarDef: PillarStyleDef;
}

export function normalizeHexColor(hex: string | undefined, fallback: string): string {
  if (!hex || typeof hex !== 'string') return fallback;
  const clean = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`.toLowerCase();
  }
  return fallback;
}

export function resolveEffectiveLook(config: VideoTemplateConfig): EffectiveLookSettings {
  const floorStyle: FloorStyleId = isValidFloorStyleId(config.floorStyle)
    ? config.floorStyle
    : DEFAULT_FLOOR_STYLE;
  const pillarStyle: PillarStyleId = isValidPillarStyleId(config.pillarStyle)
    ? config.pillarStyle
    : DEFAULT_PILLAR_STYLE;
  const floorDef = FLOOR_STYLE_MAP[floorStyle];
  const pillarDef = PILLAR_STYLE_MAP[pillarStyle];

  const usesCustomLook =
    config.theme === 'boldTiles' ||
    isValidFloorStyleId(config.floorStyle) ||
    isValidPillarStyleId(config.pillarStyle);

  const floorReflection = clamp(
    typeof config.floorReflection === 'number' && !Number.isNaN(config.floorReflection)
      ? Math.round(config.floorReflection)
      : floorDef.defaultReflection,
    0,
    60
  );

  const pillarColorMode: PillarColorMode = isValidPillarColorMode(config.pillarColorMode)
    ? config.pillarColorMode
    : DEFAULT_PILLAR_COLOR_MODE;
  const pillarAccentColor = normalizeHexColor(
    config.pillarAccentColor,
    DEFAULT_PILLAR_ACCENT_COLOR
  );
  const pillarSecondaryColor = normalizeHexColor(
    config.pillarSecondaryColor,
    deriveSecondaryGradientHex(pillarAccentColor)
  );

  const isDefaultBoldTiles =
    usesCustomLook &&
    floorStyle === DEFAULT_FLOOR_STYLE &&
    pillarStyle === DEFAULT_PILLAR_STYLE &&
    floorReflection === floorDef.defaultReflection &&
    pillarColorMode === DEFAULT_PILLAR_COLOR_MODE;

  return {
    usesCustomLook,
    isDefaultBoldTiles,
    floorStyle,
    pillarStyle,
    floorReflection,
    pillarColorMode,
    pillarAccentColor,
    pillarSecondaryColor,
    floorDef,
    pillarDef,
  };
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = normalizeHexColor(hex, '#2563eb').slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function relativeLuminanceHex(hex: string): number {
  const [r8, g8, b8] = hexToRgbTuple(hex);
  const lin = [r8, g8, b8].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toH = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

/**
 * Generates a deep rich contrasting bottom gradient color paired with a vibrant accent top color
 * when user only picks a single accent in Two-Tone Gradient mode.
 */
export function deriveSecondaryGradientHex(topAccentHex: string): string {
  const [r, g, b] = hexToRgbTuple(topAccentHex);
  const lum = relativeLuminanceHex(topAccentHex);
  if (lum < 0.14) {
    // Dark accent -> lift top/secondary slightly toward rich cyan/cobalt or amber
    return rgbToHex(Math.min(255, r + 95), Math.min(255, g + 115), Math.min(255, b + 150));
  }
  // Shift toward a richer deeper jewel tone at bottom
  return rgbToHex(r * 0.28 + 10, g * 0.3 + 16, b * 0.42 + 34);
}

export interface ResolvedPillarColorPair {
  primaryHex: string; // Top / primary solid color
  bottomHex: string; // Bottom color (equals primaryHex unless twoToneGradient)
}

export function resolvePillarColorPairs(
  items: RankingItem[],
  mode: PillarColorMode,
  accentHex: string,
  secondaryHex?: string
): ResolvedPillarColorPair[] {
  const perItemColors = resolveBoldTileColors(items);
  const cleanAccent = normalizeHexColor(accentHex, DEFAULT_PILLAR_ACCENT_COLOR);
  const cleanBottom = normalizeHexColor(secondaryHex, deriveSecondaryGradientHex(cleanAccent));

  return items.map((_, idx) => {
    if (mode === 'singleAccent') {
      return { primaryHex: cleanAccent, bottomHex: cleanAccent };
    }
    if (mode === 'twoToneGradient') {
      return { primaryHex: cleanAccent, bottomHex: cleanBottom };
    }
    const itemCol = perItemColors[idx] || cleanAccent;
    return { primaryHex: itemCol, bottomHex: itemCol };
  });
}

export interface ReadabilityAssessment {
  level: 'ok' | 'warning';
  message?: string;
  autoFixLabel?: string;
  autoFixPatch?: Partial<VideoTemplateConfig>;
}

/**
 * Evaluates contrast & visual legibility of the Floor Style + Pillar Style + Color Mode pairing
 * and returns actionable warnings and a 1-click auto-adjust patch for low-contrast combinations.
 */
export function evaluateLookReadability(
  floorStyle: FloorStyleId,
  pillarStyle: PillarStyleId,
  colorMode: PillarColorMode,
  accentColor: string,
  floorReflection: number
): ReadabilityAssessment {
  const floor = FLOOR_STYLE_MAP[floorStyle];
  const accentLum = relativeLuminanceHex(accentColor);

  const pillarIsDark =
    pillarStyle === 'stoneMonolith' ||
    pillarStyle === 'neonWireframe' ||
    (colorMode === 'singleAccent' && accentLum < 0.08 && pillarStyle !== 'goldBars');

  const pillarIsVeryLight =
    pillarStyle === 'concreteBrutalist' ||
    (colorMode === 'singleAccent' && accentLum > 0.62 && pillarStyle !== 'goldBars');

  if (floor.tone === 'dark' && pillarIsDark) {
    const switchFloor = pillarStyle === 'neonWireframe' || pillarStyle === 'stoneMonolith';
    return {
      level: 'warning',
      message: `Dark ${PILLAR_STYLE_MAP[pillarStyle].label} pillars on ${floor.label} reduce silhouette separation.`,
      autoFixLabel: switchFloor
        ? 'Switch floor to Wet Concrete'
        : 'Switch to bright accent',
      autoFixPatch: switchFloor
        ? { floorStyle: 'wetConcrete', floorReflection: 40 }
        : {
            pillarColorMode: 'singleAccent',
            pillarAccentColor: '#38bdf8',
            floorReflection: Math.min(floorReflection, 45),
          },
    };
  }

  if (floor.tone === 'light' && pillarIsVeryLight) {
    return {
      level: 'warning',
      message: `Pale ${PILLAR_STYLE_MAP[pillarStyle].label} on bright ${floor.label} can lower edge contrast.`,
      autoFixLabel: 'Switch floor to City Rooftop',
      autoFixPatch: {
        floorStyle: 'cityRooftop',
        floorReflection: 16,
      },
    };
  }

  if (pillarStyle === 'holographic' && floorStyle === 'checkerboard') {
    return {
      level: 'warning',
      message:
        'Translucent Holographic pillars over high-contrast Checkerboard tiles can create visual noise.',
      autoFixLabel: 'Switch floor to Dark Mirror',
      autoFixPatch: {
        floorStyle: 'darkMirror',
        floorReflection: 48,
      },
    };
  }

  if (floorStyle === 'snowIce' && floorReflection > 52) {
    return {
      level: 'warning',
      message: 'High reflection on Snow / Ice may compete with lower-tier pillar labels.',
      autoFixLabel: 'Set reflection to 38%',
      autoFixPatch: { floorReflection: 38 },
    };
  }

  return { level: 'ok' };
}

export function buildRandomLookPatch(currentFloor: FloorStyleId, currentPillar: PillarStyleId): Partial<VideoTemplateConfig> {
  const candidates: Array<{ floor: FloorStyleId; pillar: PillarStyleId }> = [];
  for (const f of FLOOR_STYLES) {
    for (const p of PILLAR_STYLES) {
      if (f.id === currentFloor && p.id === currentPillar) continue;
      const check = evaluateLookReadability(f.id, p.id, 'perItem', DEFAULT_PILLAR_ACCENT_COLOR, f.defaultReflection);
      if (check.level === 'ok') {
        candidates.push({ floor: f.id, pillar: p.id });
      }
    }
  }
  const pick = candidates[Math.floor(Math.random() * candidates.length)] ?? {
    floor: 'checkerboard' as FloorStyleId,
    pillar: 'goldBars' as PillarStyleId,
  };
  const modes: PillarColorMode[] = ['perItem', 'perItem', 'singleAccent', 'twoToneGradient'];
  const accents = ['#2563eb', '#dc2626', '#10b981', '#f59e0b', '#06b6d4', '#ec4899'];
  const mode = modes[Math.floor(Math.random() * modes.length)];
  const accent = accents[Math.floor(Math.random() * accents.length)];
  return {
    theme: 'boldTiles',
    floorStyle: pick.floor,
    pillarStyle: pick.pillar,
    floorReflection: FLOOR_STYLE_MAP[pick.floor].defaultReflection,
    pillarColorMode: mode,
    pillarAccentColor: accent,
    pillarSecondaryColor: deriveSecondaryGradientHex(accent),
  };
}

export function buildResetLookPatch(): Partial<VideoTemplateConfig> {
  return {
    theme: 'boldTiles',
    floorStyle: DEFAULT_FLOOR_STYLE,
    pillarStyle: DEFAULT_PILLAR_STYLE,
    floorReflection: FLOOR_STYLE_MAP[DEFAULT_FLOOR_STYLE].defaultReflection,
    pillarColorMode: DEFAULT_PILLAR_COLOR_MODE,
    pillarAccentColor: DEFAULT_PILLAR_ACCENT_COLOR,
    pillarSecondaryColor: DEFAULT_PILLAR_SECONDARY_COLOR,
  };
}
