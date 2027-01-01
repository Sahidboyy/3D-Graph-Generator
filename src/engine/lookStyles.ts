import type {
  FloorStyleId,
  PillarColorMode,
  PillarGraniteVariant,
  PillarMarbleVariant,
  PillarMetalVariant,
  PillarReliefTextureId,
  PillarSolidFinish,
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

export type PillarStyleCategory = 'metals' | 'stone' | 'wood' | 'crystalGlass' | 'stylized';

export const PILLAR_STYLE_CATEGORIES: readonly { id: PillarStyleCategory; label: string }[] = [
  { id: 'metals', label: 'Metals' },
  { id: 'stone', label: 'Stone' },
  { id: 'wood', label: 'Wood' },
  { id: 'crystalGlass', label: 'Crystal & Glass' },
  { id: 'stylized', label: 'Stylized' },
];

export interface PillarStyleDef {
  id: PillarStyleId;
  category: PillarStyleCategory;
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
  /** Whether per-pillar / accent tint applies naturally as a core body/band/line color */
  supportsAccent: boolean;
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
  pillarMetalVariant?: PillarMetalVariant;
  pillarMarbleVariant?: PillarMarbleVariant;
  pillarSolidFinish?: PillarSolidFinish;
  pillarBrushedTopBand?: boolean;
}

export const DEFAULT_FLOOR_STYLE: FloorStyleId = 'glossyTiles';
export const DEFAULT_PILLAR_STYLE: PillarStyleId = 'graniteSpeckle';
export const DEFAULT_PILLAR_COLOR_MODE: PillarColorMode = 'perItem';
export const DEFAULT_PILLAR_ACCENT_COLOR = '#2563eb';
export const DEFAULT_PILLAR_SECONDARY_COLOR = '#0f172a';
export const DEFAULT_PILLAR_ROUGHNESS_OFFSET = 0;
export const DEFAULT_PILLAR_METALNESS_OFFSET = 0;
export const DEFAULT_PILLAR_TEXTURE_SCALE = 1.0;
export const DEFAULT_PILLAR_SOLID_FINISH: PillarSolidFinish = 'satin';
export const DEFAULT_PILLAR_METAL_VARIANT: PillarMetalVariant = 'chrome';
export const DEFAULT_PILLAR_MARBLE_VARIANT: PillarMarbleVariant = 'white';
export const DEFAULT_PILLAR_GRANITE_VARIANT: PillarGraniteVariant = 'fine';
export const DEFAULT_PILLAR_MICRO_DETAIL = 60;
export const DEFAULT_PILLAR_BRUSHED_TOP_BAND = true;
export const DEFAULT_PILLAR_RELIEF_TEXTURE: PillarReliefTextureId = 'auto';
export const DEFAULT_PILLAR_RELIEF_DEPTH = 100;

export const PILLAR_RELIEF_TEXTURE_OPTIONS: readonly {
  id: PillarReliefTextureId;
  label: string;
}[] = [
  { id: 'auto', label: 'Match Material' },
  { id: 'off', label: 'Flat (Off)' },
  { id: 'brick', label: 'Brick Masonry' },
  { id: 'stone', label: 'Granite / Stone' },
  { id: 'sandstone', label: 'Sandstone Blocks' },
  { id: 'slate', label: 'Layered Slate' },
  { id: 'tiles', label: 'Architectural Tiles' },
  { id: 'wood', label: 'Wood Planks' },
  { id: 'metal', label: 'Brushed Metal' },
];

export const GRANITE_VARIANT_OPTIONS: readonly {
  id: PillarGraniteVariant;
  label: string;
}[] = [
  { id: 'fine', label: 'Fine' },
  { id: 'coarse', label: 'Coarse' },
];

export const SOLID_FINISH_OPTIONS: readonly {
  id: PillarSolidFinish;
  label: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  envMapIntensity: number;
}[] = [
  { id: 'matte', label: 'Matte', roughness: 0.84, metalness: 0.02, clearcoat: 0.0, clearcoatRoughness: 0.85, envMapIntensity: 0.14 },
  { id: 'satin', label: 'Satin', roughness: 0.42, metalness: 0.08, clearcoat: 0.35, clearcoatRoughness: 0.32, envMapIntensity: 0.38 },
  { id: 'gloss', label: 'Gloss', roughness: 0.14, metalness: 0.12, clearcoat: 0.94, clearcoatRoughness: 0.06, envMapIntensity: 0.72 },
];

export const METAL_VARIANT_OPTIONS: readonly {
  id: PillarMetalVariant;
  label: string;
  hex: string;
  tintMixWithItem: number;
}[] = [
  { id: 'chrome', label: 'Chrome', hex: '#e6edf6', tintMixWithItem: 0.0 },
  { id: 'steel', label: 'Steel', hex: '#99a4b2', tintMixWithItem: 0.0 },
  { id: 'gold', label: 'Gold', hex: '#e8b948', tintMixWithItem: 0.0 },
  { id: 'copper', label: 'Copper', hex: '#d47c55', tintMixWithItem: 0.0 },
  { id: 'titanium', label: 'Titanium', hex: '#767c87', tintMixWithItem: 0.0 },
];

export const MARBLE_VARIANT_OPTIONS: readonly {
  id: PillarMarbleVariant;
  label: string;
  baseHex: string;
  veinHex: string;
}[] = [
  { id: 'white', label: 'White', baseHex: '#f1f3f6', veinHex: '#7d8794' },
  { id: 'black', label: 'Black', baseHex: '#151821', veinHex: '#d9ad42' },
];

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
    id: 'graniteSpeckle',
    category: 'stone',
    label: 'Granite Speckle',
    subtitle: 'Tinted stone mineral speckle with tactile micro relief',
    tone: 'mid',
    roughness: 1.0,
    metalness: 0.06,
    clearcoat: 0.24,
    clearcoatRoughness: 0.34,
    envMapIntensity: 0.68,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: true,
    swatchPrimary: '#526882',
    swatchSecondary: '#34465a',
    swatchAccent: '#cbd5e1',
  },
  {
    id: 'glossyPlain',
    category: 'stylized',
    label: 'Glossy Plain',
    subtitle: 'Clean glossy colour with soft vertical gradient & clearcoat',
    tone: 'vivid',
    roughness: 0.16,
    metalness: 0.1,
    clearcoat: 0.92,
    clearcoatRoughness: 0.07,
    envMapIntensity: 0.72,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: true,
    swatchPrimary: '#3b82f6',
    swatchSecondary: '#1e3a8a',
    swatchAccent: '#dbeafe',
  },
  {
    id: 'brushedSteel',
    category: 'metals',
    label: 'Brushed Steel',
    subtitle: 'Horizontal brushed metal with coloured top accent band',
    tone: 'mid',
    roughness: 1.0,
    metalness: 0.88,
    clearcoat: 0.25,
    clearcoatRoughness: 0.32,
    envMapIntensity: 1.15,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: true,
    swatchPrimary: '#9ba6b4',
    swatchSecondary: '#647080',
    swatchAccent: '#38bdf8',
  },
  {
    id: 'moneyStack',
    category: 'stylized',
    label: 'Money Stack',
    subtitle: 'Stacked $100 banknotes with paper band & tiled bill tops',
    tone: 'mid',
    roughness: 0.72,
    metalness: 0.04,
    clearcoat: 0.05,
    clearcoatRoughness: 0.7,
    envMapIntensity: 0.16,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: true,
    swatchPrimary: '#4d7c59',
    swatchSecondary: '#2d4f37',
    swatchAccent: '#f5e8c7',
  },
  {
    id: 'grayTiles',
    category: 'stone',
    label: 'Gray Tiles',
    subtitle: 'Clean matte-ceramic grey tiles with thin darker grout',
    tone: 'mid',
    roughness: 1.0,
    metalness: 0.06,
    clearcoat: 0.15,
    clearcoatRoughness: 0.45,
    envMapIntensity: 0.58,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: true,
    swatchPrimary: '#8e98a4',
    swatchSecondary: '#737d89',
    swatchAccent: '#464f5a',
  },
  {
    id: 'solidColor',
    category: 'stylized',
    label: 'Solid Colour',
    subtitle: 'Pure per-pillar or accent colour in Matte, Satin, or Gloss',
    tone: 'vivid',
    roughness: 0.42,
    metalness: 0.08,
    clearcoat: 0.35,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.38,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: true,
    swatchPrimary: '#2563eb',
    swatchSecondary: '#1d4ed8',
    swatchAccent: '#93c5fd',
  },
  {
    id: 'polishedMetal',
    category: 'metals',
    label: 'Polished Metal',
    subtitle: 'Mirror-grade Chrome, Steel, Gold, Copper, or Titanium',
    tone: 'light',
    roughness: 1.0,
    metalness: 1.0,
    clearcoat: 0.45,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.65,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: true,
    swatchPrimary: '#eab308',
    swatchSecondary: '#a16207',
    swatchAccent: '#fef08a',
  },
  {
    id: 'goldPolished',
    category: 'metals',
    label: 'Gold (Polished)',
    subtitle: 'Mirror-warm polished gold with true metallic reflections',
    tone: 'light',
    roughness: 1.0,
    metalness: 1.0,
    clearcoat: 0.55,
    clearcoatRoughness: 0.06,
    envMapIntensity: 2.2,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#f5c447',
    swatchSecondary: '#9c6e12',
    swatchAccent: '#fff0b3',
  },
  {
    id: 'goldHammered',
    category: 'metals',
    label: 'Gold (Hammered)',
    subtitle: 'Forged dimpled gold catching warm highlights and shadow',
    tone: 'mid',
    roughness: 1.0,
    metalness: 1.0,
    clearcoat: 0.35,
    clearcoatRoughness: 0.16,
    envMapIntensity: 2.0,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#e5ab32',
    swatchSecondary: '#7c510d',
    swatchAccent: '#fce08a',
  },
  {
    id: 'silverBrushed',
    category: 'metals',
    label: 'Silver (Brushed)',
    subtitle: 'Fine brushed cool silver with satin metallic sheen',
    tone: 'light',
    roughness: 1.0,
    metalness: 1.0,
    clearcoat: 0.35,
    clearcoatRoughness: 0.18,
    envMapIntensity: 2.0,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#e2e8f0',
    swatchSecondary: '#7c899b',
    swatchAccent: '#f8fafc',
  },
  {
    id: 'chromeMirror',
    category: 'metals',
    label: 'Chrome (Mirror)',
    subtitle: 'Ultra-reflective mirror chrome with crisp speculars',
    tone: 'light',
    roughness: 1.0,
    metalness: 1.0,
    clearcoat: 0.85,
    clearcoatRoughness: 0.03,
    envMapIntensity: 2.4,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#f3f7fc',
    swatchSecondary: '#64748b',
    swatchAccent: '#ffffff',
  },
  {
    id: 'corrugatedIron',
    category: 'metals',
    label: 'Corrugated Iron',
    subtitle: 'Ribbed weathered steel sheet with deep channel shadows',
    tone: 'mid',
    roughness: 1.0,
    metalness: 0.78,
    clearcoat: 0.08,
    clearcoatRoughness: 0.55,
    envMapIntensity: 1.0,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#7b828c',
    swatchSecondary: '#464d56',
    swatchAccent: '#b3bac4',
  },
  {
    id: 'marble',
    category: 'stone',
    label: 'Marble',
    subtitle: 'White marble with grey veins or Black marble with gold veins',
    tone: 'light',
    roughness: 1.0,
    metalness: 0.04,
    clearcoat: 0.9,
    clearcoatRoughness: 0.06,
    envMapIntensity: 0.95,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: true,
    swatchPrimary: '#eff2f6',
    swatchSecondary: '#171a22',
    swatchAccent: '#d9ad42',
  },
  {
    id: 'romanMarble',
    category: 'stone',
    label: 'Roman Marble Pillar',
    subtitle: 'Fluted ivory-cream column marble with classic grey veins',
    tone: 'light',
    roughness: 1.0,
    metalness: 0.03,
    clearcoat: 0.62,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.88,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#f2ead9',
    swatchSecondary: '#b7ab94',
    swatchAccent: '#ffffff',
  },
  {
    id: 'castleStone',
    category: 'stone',
    label: 'Medieval Castle Stone',
    subtitle: 'Rough stacked fortress stone blocks with weathered mortar',
    tone: 'mid',
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.0,
    clearcoatRoughness: 0.92,
    envMapIntensity: 0.56,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#7c7870',
    swatchSecondary: '#45423d',
    swatchAccent: '#b4afa4',
  },
  {
    id: 'cobblestone',
    category: 'stone',
    label: 'Cobblestone',
    subtitle: 'Rounded old-world paving stones with deep mortar relief',
    tone: 'mid',
    roughness: 1.0,
    metalness: 0.03,
    clearcoat: 0.08,
    clearcoatRoughness: 0.72,
    envMapIntensity: 0.62,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#807b74',
    swatchSecondary: '#484540',
    swatchAccent: '#bab5ab',
  },
  {
    id: 'terracotta',
    category: 'stone',
    label: 'Terracotta',
    subtitle: 'Warm baked Mediterranean clay tiles with matte texture',
    tone: 'mid',
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.06,
    clearcoatRoughness: 0.76,
    envMapIntensity: 0.58,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#b86240',
    swatchSecondary: '#733822',
    swatchAccent: '#e29d7b',
  },
  {
    id: 'travertine',
    category: 'stone',
    label: 'Travertine',
    subtitle: 'Warm cream porous architectural limestone slabs',
    tone: 'light',
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.14,
    clearcoatRoughness: 0.48,
    envMapIntensity: 0.64,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#dfd2bc',
    swatchSecondary: '#a89982',
    swatchAccent: '#f7f1e6',
  },
  {
    id: 'mossyStone',
    category: 'stone',
    label: 'Mossy Stone',
    subtitle: 'Weathered stacked boulders with subtle green moss joints',
    tone: 'mid',
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.02,
    clearcoatRoughness: 0.88,
    envMapIntensity: 0.56,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#6a6e60',
    swatchSecondary: '#3b4232',
    swatchAccent: '#869e63',
  },
  {
    id: 'marbleMosaic',
    category: 'stone',
    label: 'Marble Mosaic',
    subtitle: 'Luxury geometric inlaid marble mosaic tiles',
    tone: 'light',
    roughness: 1.0,
    metalness: 0.04,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.82,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#ddd8ce',
    swatchSecondary: '#7e786f',
    swatchAccent: '#b0a593',
  },
  {
    id: 'obsidian',
    category: 'stone',
    label: 'Obsidian',
    subtitle: 'Glossy volcanic black stone with crisp reflective sheen',
    tone: 'dark',
    roughness: 1.0,
    metalness: 0.12,
    clearcoat: 0.88,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.18,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#1d222b',
    swatchSecondary: '#0c0f14',
    swatchAccent: '#64748b',
  },
  {
    id: 'carbonFibre',
    category: 'stylized',
    label: 'Carbon Fibre',
    subtitle: 'Diagonal twill carbon weave with glossy clear-coat',
    tone: 'dark',
    roughness: 0.28,
    metalness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 0.85,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: true,
    swatchPrimary: '#1c212b',
    swatchSecondary: '#0f131a',
    swatchAccent: '#64748b',
  },
  {
    id: 'concrete',
    category: 'stone',
    label: 'Concrete',
    subtitle: 'Clean fine-grain architectural concrete',
    tone: 'light',
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.0,
    clearcoatRoughness: 0.9,
    envMapIntensity: 0.55,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: true,
    swatchPrimary: '#b8c0ca',
    swatchSecondary: '#949ea9',
    swatchAccent: '#697380',
  },
  {
    id: 'frostedGlass',
    category: 'crystalGlass',
    label: 'Frosted Glass',
    subtitle: 'Blue-tinted frosted translucency with bright rim & gradient',
    tone: 'mid',
    roughness: 0.28,
    metalness: 0.08,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.92,
    opacity: 0.84,
    transparent: true,
    isHeavy: true,
    supportsAccent: true,
    swatchPrimary: '#7ec8f2',
    swatchSecondary: '#3b82c4',
    swatchAccent: '#e0f4ff',
  },
  {
    id: 'pureGlass',
    category: 'crystalGlass',
    label: 'Pure Glass',
    subtitle: 'Real refracting clear glass (IOR 1.5) with thin dark edge',
    tone: 'light',
    roughness: 0.06,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.45,
    opacity: 1.0,
    transparent: false,
    isHeavy: true,
    supportsAccent: true,
    swatchPrimary: '#d8f0ff',
    swatchSecondary: '#648aa6',
    swatchAccent: '#1e293b',
  },
  {
    id: 'amethystGeode',
    category: 'crystalGlass',
    label: 'Amethyst Geode',
    subtitle: 'Faceted purple crystal clusters with glossy sheen',
    tone: 'dark',
    roughness: 0.24,
    metalness: 0.14,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.38,
    opacity: 1.0,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#8b46d9',
    swatchSecondary: '#34135e',
    swatchAccent: '#e0b3ff',
  },
  {
    id: 'neonGrid',
    category: 'stylized',
    label: 'Neon Grid',
    subtitle: 'Dark core with crisp glowing grid lines in accent colour',
    tone: 'dark',
    roughness: 0.34,
    metalness: 0.45,
    clearcoat: 0.5,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.52,
    opacity: 1,
    transparent: false,
    isHeavy: true,
    supportsAccent: true,
    swatchPrimary: '#0c1220',
    swatchSecondary: '#050814',
    swatchAccent: '#22d3ee',
  },
  {
    id: 'boldTiles',
    category: 'stylized',
    label: 'Colour Tiles',
    subtitle: 'Vibrant glossy ceramic tiles in each pillar colour',
    tone: 'vivid',
    roughness: 0.3,
    metalness: 0.35,
    clearcoat: 0.5,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.22,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: true,
    swatchPrimary: '#2563eb',
    swatchSecondary: '#1d4ed8',
    swatchAccent: '#93c5fd',
  },
  {
    id: 'pixelCobble',
    category: 'stylized',
    label: 'Pixel Cobblestone',
    subtitle: 'Crisp nearest-neighbour voxel-style stone blocks',
    tone: 'mid',
    roughness: 0.92,
    metalness: 0.02,
    clearcoat: 0.0,
    clearcoatRoughness: 0.95,
    envMapIntensity: 0.32,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#868686',
    swatchSecondary: '#4d4d4d',
    swatchAccent: '#b5b5b5',
  },
  {
    id: 'pixelWood',
    category: 'stylized',
    label: 'Pixel Wood',
    subtitle: 'Crisp nearest-neighbour voxel-style timber planks',
    tone: 'mid',
    roughness: 0.88,
    metalness: 0.02,
    clearcoat: 0.0,
    clearcoatRoughness: 0.92,
    envMapIntensity: 0.3,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#a67646',
    swatchSecondary: '#664322',
    swatchAccent: '#cc9c64',
  },
  {
    id: 'leather',
    category: 'stylized',
    label: 'Brown Leather',
    subtitle: 'Rich pebbled luxury leather with warm satin sheen',
    tone: 'dark',
    roughness: 1.0,
    metalness: 0.03,
    clearcoat: 0.28,
    clearcoatRoughness: 0.38,
    envMapIntensity: 0.65,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#6d3f28',
    swatchSecondary: '#3b1f12',
    swatchAccent: '#a56b48',
  },
  {
    id: 'redGranite',
    category: 'stone',
    label: 'Red Granite',
    subtitle: 'Natural red stone slabs with rough mineral texture',
    tone: 'dark',
    roughness: 1.0,
    metalness: 0.04,
    clearcoat: 0.22,
    clearcoatRoughness: 0.36,
    envMapIntensity: 0.65,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#8c3b2f',
    swatchSecondary: '#54211a',
    swatchAccent: '#c98878',
  },
  {
    id: 'blackMarble',
    category: 'stone',
    label: 'Black Marble',
    subtitle: 'Polished dark stone slabs with subtle sheen and grain',
    tone: 'dark',
    roughness: 1.0,
    metalness: 0.04,
    clearcoat: 0.78,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.95,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#242933',
    swatchSecondary: '#11151b',
    swatchAccent: '#7d8594',
  },
  {
    id: 'terrazzo',
    category: 'stone',
    label: 'Terrazzo',
    subtitle: 'Real speckled terrazzo tiles with aggregate chips',
    tone: 'light',
    roughness: 1.0,
    metalness: 0.04,
    clearcoat: 0.3,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.68,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#e4dfd6',
    swatchSecondary: '#c7bfb2',
    swatchAccent: '#b85c4a',
  },
  {
    id: 'sandstone',
    category: 'stone',
    label: 'Sandstone',
    subtitle: 'Weathered beige sandstone blocks with rough grain',
    tone: 'light',
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.0,
    clearcoatRoughness: 0.88,
    envMapIntensity: 0.55,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#d0b48a',
    swatchSecondary: '#a98a5e',
    swatchAccent: '#e8d8bd',
  },
  {
    id: 'basalt',
    category: 'stone',
    label: 'Basalt',
    subtitle: 'Rugged dark volcanic rock with pitted surface relief',
    tone: 'dark',
    roughness: 1.0,
    metalness: 0.05,
    clearcoat: 0.04,
    clearcoatRoughness: 0.82,
    envMapIntensity: 0.58,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#2f343b',
    swatchSecondary: '#1b1f24',
    swatchAccent: '#58616e',
  },
  {
    id: 'rustedMetal',
    category: 'metals',
    label: 'Rusted Metal',
    subtitle: 'Corroded industrial steel with coarse rust patches',
    tone: 'dark',
    roughness: 1.0,
    metalness: 0.65,
    clearcoat: 0.05,
    clearcoatRoughness: 0.72,
    envMapIntensity: 0.88,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#7d4429',
    swatchSecondary: '#47281a',
    swatchAccent: '#b86839',
  },
  {
    id: 'patinaCopper',
    category: 'metals',
    label: 'Patina Copper',
    subtitle: 'Weathered green oxidized metal with rust patina',
    tone: 'mid',
    roughness: 1.0,
    metalness: 0.72,
    clearcoat: 0.14,
    clearcoatRoughness: 0.42,
    envMapIntensity: 0.9,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#527868',
    swatchSecondary: '#365246',
    swatchAccent: '#8ea88e',
  },
  {
    id: 'darkWood',
    category: 'wood',
    label: 'Dark Wood',
    subtitle: 'Rich dark hardwood veneer with natural satin grain',
    tone: 'dark',
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.2,
    clearcoatRoughness: 0.42,
    envMapIntensity: 0.62,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#5e3d28',
    swatchSecondary: '#362114',
    swatchAccent: '#8e6240',
  },
  {
    id: 'oakWood',
    category: 'wood',
    label: 'Oak Wood',
    subtitle: 'Natural golden oak planks with warm grain and knots',
    tone: 'mid',
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.16,
    clearcoatRoughness: 0.44,
    envMapIntensity: 0.6,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#a97b4c',
    swatchSecondary: '#6b4928',
    swatchAccent: '#d6ac7a',
  },
  {
    id: 'walnutWood',
    category: 'wood',
    label: 'Walnut Wood',
    subtitle: 'Refined American walnut veneer with smooth satin grain',
    tone: 'dark',
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.28,
    clearcoatRoughness: 0.34,
    envMapIntensity: 0.66,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#6d4732',
    swatchSecondary: '#3c2418',
    swatchAccent: '#a87654',
  },
  {
    id: 'darkPlanks',
    category: 'wood',
    label: 'Dark Planks',
    subtitle: 'Weathered timber planks with deep seams and knots',
    tone: 'dark',
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.06,
    clearcoatRoughness: 0.72,
    envMapIntensity: 0.56,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#5a4332',
    swatchSecondary: '#302218',
    swatchAccent: '#8c6e54',
  },
  {
    id: 'parquetWood',
    category: 'wood',
    label: 'Herringbone Parquet',
    subtitle: 'Interlocking hardwood parquet planks with satin finish',
    tone: 'mid',
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.34,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.68,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#94653c',
    swatchSecondary: '#58381d',
    swatchAccent: '#c99464',
  },
  {
    id: 'brick',
    category: 'stone',
    label: 'Brick',
    subtitle: 'Weathered red brick masonry with recessed mortar joints',
    tone: 'dark',
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.0,
    clearcoatRoughness: 0.9,
    envMapIntensity: 0.55,
    opacity: 1,
    transparent: false,
    isHeavy: false,
    supportsAccent: false,
    swatchPrimary: '#8c4434',
    swatchSecondary: '#59291f',
    swatchAccent: '#b89f8d',
  },
];

export const LOOK_PRESETS: readonly LookPresetDef[] = [
  {
    id: 'classicCompare',
    label: 'Classic Compare',
    subtitle: 'Glossy Tiles + Brushed Steel',
    floorStyle: 'glossyTiles',
    pillarStyle: 'brushedSteel',
    floorReflection: 30,
    pillarColorMode: 'perItem',
    pillarBrushedTopBand: true,
  },
  {
    id: 'luxury',
    label: 'Luxury',
    subtitle: 'Dark Mirror + Polished Gold',
    floorStyle: 'darkMirror',
    pillarStyle: 'polishedMetal',
    floorReflection: 55,
    pillarColorMode: 'perItem',
    pillarMetalVariant: 'gold',
  },
  {
    id: 'sports',
    label: 'Sports',
    subtitle: 'Grass Field + Gloss Solid Colour',
    floorStyle: 'grassField',
    pillarStyle: 'solidColor',
    floorReflection: 0,
    pillarColorMode: 'perItem',
    pillarSolidFinish: 'gloss',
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

export function isValidSolidFinish(val: unknown): val is PillarSolidFinish {
  return val === 'matte' || val === 'satin' || val === 'gloss';
}

export function isValidMetalVariant(val: unknown): val is PillarMetalVariant {
  return val === 'chrome' || val === 'steel' || val === 'gold' || val === 'copper' || val === 'titanium';
}

export function isValidMarbleVariant(val: unknown): val is PillarMarbleVariant {
  return val === 'white' || val === 'black';
}

export function isValidGraniteVariant(val: unknown): val is PillarGraniteVariant {
  return val === 'fine' || val === 'coarse';
}

export function isValidReliefTexture(val: unknown): val is PillarReliefTextureId {
  return (
    val === 'auto' ||
    val === 'off' ||
    val === 'brick' ||
    val === 'stone' ||
    val === 'sandstone' ||
    val === 'slate' ||
    val === 'tiles' ||
    val === 'wood' ||
    val === 'metal'
  );
}

export interface EffectiveLookSettings {
  /** True when orthogonal Floor + Pillar style system owns the visual scene instead of legacy themes (cash/cyber/gold/etc.) */
  usesCustomLook: boolean;
  /** True when the scene uses default Glossy Tiles + Brushed Steel look */
  isDefaultBoldTiles: boolean;
  floorStyle: FloorStyleId;
  pillarStyle: PillarStyleId;
  floorReflection: number; // 0..60
  pillarColorMode: PillarColorMode;
  pillarAccentColor: string;
  pillarSecondaryColor: string;
  pillarRoughnessOffset: number; // -0.4..0.4
  pillarMetalnessOffset: number; // -0.5..0.5
  pillarTextureScale: number; // 0.4..2.5
  pillarSolidFinish: PillarSolidFinish;
  pillarMetalVariant: PillarMetalVariant;
  pillarMarbleVariant: PillarMarbleVariant;
  pillarGraniteVariant: PillarGraniteVariant;
  pillarMicroDetail: number; // 0..100
  pillarBrushedTopBand: boolean;
  pillarReliefTexture: PillarReliefTextureId;
  pillarReliefDepth: number; // 0..200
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

  const pillarRoughnessOffset = clamp(
    typeof config.pillarRoughnessOffset === 'number' && Number.isFinite(config.pillarRoughnessOffset)
      ? config.pillarRoughnessOffset
      : DEFAULT_PILLAR_ROUGHNESS_OFFSET,
    -0.4,
    0.4
  );
  const pillarMetalnessOffset = clamp(
    typeof config.pillarMetalnessOffset === 'number' && Number.isFinite(config.pillarMetalnessOffset)
      ? config.pillarMetalnessOffset
      : DEFAULT_PILLAR_METALNESS_OFFSET,
    -0.5,
    0.5
  );
  const pillarTextureScale = clamp(
    typeof config.pillarTextureScale === 'number' && Number.isFinite(config.pillarTextureScale)
      ? config.pillarTextureScale
      : DEFAULT_PILLAR_TEXTURE_SCALE,
    0.4,
    2.5
  );
  const pillarSolidFinish: PillarSolidFinish = isValidSolidFinish(config.pillarSolidFinish)
    ? config.pillarSolidFinish
    : DEFAULT_PILLAR_SOLID_FINISH;
  const pillarMetalVariant: PillarMetalVariant = isValidMetalVariant(config.pillarMetalVariant)
    ? config.pillarMetalVariant
    : DEFAULT_PILLAR_METAL_VARIANT;
  const pillarMarbleVariant: PillarMarbleVariant = isValidMarbleVariant(config.pillarMarbleVariant)
    ? config.pillarMarbleVariant
    : DEFAULT_PILLAR_MARBLE_VARIANT;
  const pillarGraniteVariant: PillarGraniteVariant = isValidGraniteVariant(config.pillarGraniteVariant)
    ? config.pillarGraniteVariant
    : DEFAULT_PILLAR_GRANITE_VARIANT;
  const pillarMicroDetail = clamp(
    typeof config.pillarMicroDetail === 'number' && Number.isFinite(config.pillarMicroDetail)
      ? Math.round(config.pillarMicroDetail)
      : DEFAULT_PILLAR_MICRO_DETAIL,
    0,
    100
  );
  const pillarBrushedTopBand =
    typeof config.pillarBrushedTopBand === 'boolean'
      ? config.pillarBrushedTopBand
      : DEFAULT_PILLAR_BRUSHED_TOP_BAND;
  const pillarReliefTexture: PillarReliefTextureId = isValidReliefTexture(config.pillarReliefTexture)
    ? config.pillarReliefTexture
    : DEFAULT_PILLAR_RELIEF_TEXTURE;
  const pillarReliefDepth = clamp(
    typeof config.pillarReliefDepth === 'number' && Number.isFinite(config.pillarReliefDepth)
      ? Math.round(config.pillarReliefDepth)
      : DEFAULT_PILLAR_RELIEF_DEPTH,
    0,
    200
  );

  const isDefaultBoldTiles =
    usesCustomLook &&
    floorStyle === DEFAULT_FLOOR_STYLE &&
    pillarStyle === DEFAULT_PILLAR_STYLE &&
    floorReflection === floorDef.defaultReflection &&
    pillarColorMode === DEFAULT_PILLAR_COLOR_MODE &&
    pillarBrushedTopBand === DEFAULT_PILLAR_BRUSHED_TOP_BAND;

  return {
    usesCustomLook,
    isDefaultBoldTiles,
    floorStyle,
    pillarStyle,
    floorReflection,
    pillarColorMode,
    pillarAccentColor,
    pillarSecondaryColor,
    pillarRoughnessOffset,
    pillarMetalnessOffset,
    pillarTextureScale,
    pillarSolidFinish,
    pillarMetalVariant,
    pillarMarbleVariant,
    pillarGraniteVariant,
    pillarMicroDetail,
    pillarBrushedTopBand,
    pillarReliefTexture,
    pillarReliefDepth,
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
    return rgbToHex(Math.min(255, r + 95), Math.min(255, g + 115), Math.min(255, b + 150));
  }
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
 * Evaluates contrast & visual legibility of the Floor Style + Pillar Material + Color Mode pairing
 * and returns actionable warnings and a 1-click auto-adjust patch for low-contrast combinations.
 */
export function evaluateLookReadability(
  floorStyle: FloorStyleId,
  pillarStyle: PillarStyleId,
  colorMode: PillarColorMode,
  accentColor: string,
  floorReflection: number,
  marbleVariant: PillarMarbleVariant = DEFAULT_PILLAR_MARBLE_VARIANT
): ReadabilityAssessment {
  const floor = FLOOR_STYLE_MAP[floorStyle];
  const accentLum = relativeLuminanceHex(accentColor);

  const pillarIsDark =
    pillarStyle === 'carbonFibre' ||
    pillarStyle === 'neonGrid' ||
    pillarStyle === 'basalt' ||
    pillarStyle === 'obsidian' ||
    pillarStyle === 'blackMarble' ||
    pillarStyle === 'darkWood' ||
    pillarStyle === 'walnutWood' ||
    pillarStyle === 'darkPlanks' ||
    pillarStyle === 'leather' ||
    (pillarStyle === 'marble' && marbleVariant === 'black') ||
    (colorMode === 'singleAccent' && accentLum < 0.08 && PILLAR_STYLE_MAP[pillarStyle].supportsAccent);

  const pillarIsVeryLight =
    pillarStyle === 'concrete' ||
    pillarStyle === 'romanMarble' ||
    pillarStyle === 'travertine' ||
    (pillarStyle === 'marble' && marbleVariant === 'white') ||
    (colorMode === 'singleAccent' && accentLum > 0.62 && PILLAR_STYLE_MAP[pillarStyle].supportsAccent);

  if (floor.tone === 'dark' && pillarIsDark) {
    const switchFloor =
      pillarStyle === 'neonGrid' || pillarStyle === 'carbonFibre' || pillarStyle === 'marble';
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

  if ((pillarStyle === 'frostedGlass' || pillarStyle === 'pureGlass') && floorStyle === 'checkerboard') {
    return {
      level: 'warning',
      message:
        `Translucent ${PILLAR_STYLE_MAP[pillarStyle].label} pillars over high-contrast Checkerboard tiles can create visual noise.`,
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
    pillar: 'polishedMetal' as PillarStyleId,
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
    pillarRoughnessOffset: DEFAULT_PILLAR_ROUGHNESS_OFFSET,
    pillarMetalnessOffset: DEFAULT_PILLAR_METALNESS_OFFSET,
    pillarTextureScale: DEFAULT_PILLAR_TEXTURE_SCALE,
    pillarSolidFinish: DEFAULT_PILLAR_SOLID_FINISH,
    pillarMetalVariant: DEFAULT_PILLAR_METAL_VARIANT,
    pillarMarbleVariant: DEFAULT_PILLAR_MARBLE_VARIANT,
    pillarGraniteVariant: DEFAULT_PILLAR_GRANITE_VARIANT,
    pillarMicroDetail: DEFAULT_PILLAR_MICRO_DETAIL,
    pillarBrushedTopBand: DEFAULT_PILLAR_BRUSHED_TOP_BAND,
    pillarReliefTexture: DEFAULT_PILLAR_RELIEF_TEXTURE,
    pillarReliefDepth: DEFAULT_PILLAR_RELIEF_DEPTH,
  };
}
