export type ThemeId =
  | 'boldTiles'
  | 'cash'
  | 'mosaic'
  | 'marble'
  | 'trophy'
  | 'skyscraper'
  | 'cyber'
  | 'gold';

export type FloorStyleId =
  | 'glossyTiles'
  | 'darkMirror'
  | 'wetConcrete'
  | 'checkerboard'
  | 'sandDunes'
  | 'water'
  | 'grassField'
  | 'cityRooftop'
  | 'snowIce'
  | 'studioCyc';

export type PillarStyleId =
  | 'graniteSpeckle'
  | 'glossyPlain'
  | 'brushedSteel'
  | 'moneyStack'
  | 'grayTiles'
  | 'solidColor'
  | 'polishedMetal'
  | 'marble'
  | 'carbonFibre'
  | 'concrete'
  | 'frostedGlass'
  | 'neonGrid'
  | 'boldTiles'
  | 'redGranite'
  | 'blackMarble'
  | 'terrazzo'
  | 'sandstone'
  | 'basalt'
  | 'rustedMetal'
  | 'patinaCopper'
  | 'darkWood'
  | 'brick'
  | 'goldPolished'
  | 'goldHammered'
  | 'silverBrushed'
  | 'chromeMirror'
  | 'corrugatedIron'
  | 'castleStone'
  | 'romanMarble'
  | 'cobblestone'
  | 'terracotta'
  | 'travertine'
  | 'mossyStone'
  | 'marbleMosaic'
  | 'obsidian'
  | 'oakWood'
  | 'walnutWood'
  | 'darkPlanks'
  | 'parquetWood'
  | 'leather'
  | 'amethystGeode'
  | 'pureGlass'
  | 'pixelCobble'
  | 'pixelWood';

export type PillarSolidFinish = 'matte' | 'satin' | 'gloss';
export type PillarMetalVariant = 'chrome' | 'steel' | 'gold' | 'copper' | 'titanium';
export type PillarMarbleVariant = 'white' | 'black';
export type PillarGraniteVariant = 'fine' | 'coarse';

export type PillarColorMode = 'perItem' | 'singleAccent' | 'twoToneGradient';
export type RankNumberStyleId = 'top3d' | 'off';

export type SkyModeId =
  | 'clearBlueDay'
  | 'crispCerulean'
  | 'summerNoon'
  | 'morningMist'
  | 'partlyCloudyDramatic'
  | 'mediterraneanSun'
  | 'springPastel'
  | 'softCloudy'
  | 'goldenHour'
  | 'overcastGrey'
  | 'dawnPinkOrange'
  | 'blueHourDusk'
  | 'nightStarsMoon'
  | 'stormyDarkClouds'
  | 'spacePlanet'
  | 'snowyWhite'
  | 'studioGradient'
  | 'customGradient'
  | 'customImage';

export type CameraLayout =
  | 'singleRow'
  | 'twoRows'
  | 'threeRows'
  | 'spiralInward'
  | 'canyonAvenue'
  | 'podiumFan'
  | 'diagonalStaircase'
  | 'sCurveRiver'
  | 'cityGrid'
  | 'smartAuto'
  | 'linear'
  | 'zigzag'
  | 'arc'
  | 'serpentine';
export type RowSplitMode = 'split' | 'alternate';
export type ScaleCurve =
  | 'realComparison'
  | 'fixedStep'
  | 'growingStep'
  | 'doublingRows'
  | 'proportionalGrowth'
  | 'equalHeightSlabs'
  | 'wallMode'
  | 'magnitudeTiers'
  // Legacy mode IDs (mapped to 'realComparison' by normalizeScaleCurve)
  | 'realDataLook'
  | 'realDataStyle'
  | 'linear'
  | 'rangeStretch'
  | 'blend'
  | 'sqrt'
  | 'log'
  | 'power'
  | 'multiplier'
  | 'realRatio'
  | 'manual';

export type UnitMode = 'auto' | 'manual';
export type UnitPresetId = 'auto' | 'thousand' | 'million' | 'billion' | 'trillion' | 'custom';

export type PillarEntranceMode =
  | 'preRendered'
  | 'growFromGround'
  | 'growUntilCamera'
  | 'growFromSetHeight'
  | 'riseFromUnderground'
  | 'slideIn'
  | 'dropFromAbove'
  | 'tileBuild'
  | 'scalePop'
  | 'countUpSync';

export type PillarEntranceApplyTo = 'all' | 'top5' | 'range';
export type PillarEntranceEasing = 'easeOut' | 'easeInOut' | 'linear' | 'easeOutBack' | 'spring';
export type PillarEntranceSlideDir = 'left' | 'right' | 'back';
export type AspectMode = '16:9' | '9:16';
export type ExportResolution = '720p' | '1080p' | '4k';
export type ExportFps = 30 | 60;
export type ExportSegments = 1 | 2 | 3 | 4;
export type PerformancePreset = 'low' | 'medium' | 'high' | 'final';
export type PreviewQuality = PerformancePreset;
export type CameraControlMode = 'auto' | 'manual';
export type SceneLightingPresetId = 'goldenHour' | 'midday' | 'sunset' | 'overcast';

export interface CameraControlSettings {
  mode: CameraControlMode;
  zoom: number;
  horizontalAngle: number;
  verticalAngle: number;
  targetIndex: number; // -2 = follow active pillar, -1 = full overview, 0..N-1 = locked pillar index
}

export const DEFAULT_CAMERA_CONTROL: CameraControlSettings = {
  mode: 'auto',
  zoom: 1.0,
  horizontalAngle: 0,
  verticalAngle: 0,
  targetIndex: -2,
};

export function getExportDimensions(
  resolution: ExportResolution,
  aspectMode: AspectMode
): { width: number; height: number } {
  const base =
    resolution === '4k'
      ? { w: 3840, h: 2160 }
      : resolution === '1080p'
        ? { w: 1920, h: 1080 }
        : { w: 1280, h: 720 };
  return aspectMode === '16:9'
    ? { width: base.w, height: base.h }
    : { width: base.h, height: base.w };
}

export interface RankingItem {
  name: string;
  country: string;
  value: number;
  accentColor: string;
  callout?: string;
  subBadge?: string;
  trophyCount?: number;
  imageUrl?: string;
  mediaType?: 'image' | 'video'; // default 'image'
  videoUrl?: string;
  videoTrimStart?: number; // seconds
  videoTrimEnd?: number; // seconds
  videoFit?: 'cover' | 'contain'; // default 'cover'
  videoSpeed?: number; // 0.5..2.0, default 1.0
  videoLoop?: boolean; // default true
  videoFreezeLastFrame?: boolean; // when loop=false, freeze on last frame
  videoMuted?: boolean; // default true
  videoVolume?: number; // 0..100, default 80
  manualHeightPct?: number; // 1..100 (% of tallest) for 'manual' height mode
  durationSec?: number; // custom per-pillar duration in seconds
  hideRank?: boolean; // omit floating #N rank badge for scale reference items
  scaleBadge?: string; // non-red scale reference tag shown on pillar (e.g. "Smallest state")
  isMysteryReveal?: boolean; // hide pillar behind "?" until camera reaches it
  revealHoldSec?: number; // hold seconds on mystery reveal
  rankTrend?: 'up' | 'down' | 'flat'; // optional 3D up/down triangle next to rank (#N)
}

export interface ScaleIntroConfig {
  enabled: boolean;
  smallValue: string;
  smallLabel: string;
  smallDimLength: string;
  smallDimWidth: string;
  largeValue: string;
  largeLabel: string;
  largeDimLength: string;
  largeDimHeight: string;
}

export interface SpotlightConfig {
  name: string;
  fact: string;
  meta: string;
  statLabel: string;
  statStart: number;
  statEnd: number;
  statSuffix: string;
  imageUrl?: string;
}

export type CameraStyleId =
  | 'smoothPan'
  | 'dramaticReveal'
  | 'flyOver'
  | 'orbitFinale'
  | 'lowHero'
  | 'dollyZoom'
  | 'handheldSubtle'
  | 'staticWide'
  | 'cinematicCuts'
  | 'manualKeyframes';

export interface CameraKeyframe {
  id: string;
  time: number;
  pos: [number, number, number];
  look: [number, number, number];
  fov?: number;
  ease?: 'smooth' | 'linear' | 'easeIn' | 'easeOut';
}

export type FlagStyleId = 'wavingCloth' | 'flatBanner';

export type TitlePositionId = 'topLeft' | 'topCenter' | 'topRight';

export type RankColorModeId = 'autoByRank' | 'singleColor' | 'matchPillar' | 'contrastAware';

export type PillarLabelLayoutId = 'spread' | 'topStack' | 'lowerThird' | 'billboard';

export type TextStyleId =
  | 'classic'
  | 'brushedGold'
  | 'brushedSteel'
  | 'engraved'
  | 'embossedStone'
  | 'mattePaint'
  | 'glassInlay';

export type TextBackgroundStyleId =
  | 'none'
  | 'translucent'
  | 'solid'
  | 'boxed'
  | 'perLine'
  | 'banner'
  | 'gradient';

export type InfoCardCorner = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';

export type PillarReliefTextureId =
  | 'auto'
  | 'off'
  | 'brick'
  | 'stone'
  | 'sandstone'
  | 'slate'
  | 'tiles'
  | 'wood'
  | 'metal';

export interface VideoTemplateConfig {
  title: string;
  watermark: string;
  theme: ThemeId;
  floorStyle?: FloorStyleId;
  pillarStyle?: PillarStyleId;
  floorReflection?: number; // 0..60 (%)
  pillarColorMode?: PillarColorMode;
  pillarAccentColor?: string;
  pillarSecondaryColor?: string;
  pillarRoughnessOffset?: number; // -0.4..0.4, default 0
  pillarMetalnessOffset?: number; // -0.5..0.5, default 0
  pillarTextureScale?: number; // 0.4..2.5, default 1.0
  pillarSolidFinish?: PillarSolidFinish; // 'matte' | 'satin' | 'gloss'
  pillarMetalVariant?: PillarMetalVariant; // 'chrome' | 'steel' | 'gold' | 'copper' | 'titanium'
  pillarMarbleVariant?: PillarMarbleVariant; // 'white' | 'black'
  pillarGraniteVariant?: PillarGraniteVariant; // 'fine' | 'coarse'
  pillarMicroDetail?: number; // 0..100 (%), default 60
  pillarBrushedTopBand?: boolean; // default true for brushedSteel
  pillarReliefTexture?: PillarReliefTextureId; // default 'auto'
  pillarReliefDepth?: number; // 0..200 (%), default 100
  pillarEdgeBevelEnabled?: boolean; // default false when missing (saved-project safe); UI subtle default 0.8%
  pillarEdgeBevelSize?: number; // 0.3..2.0 (% of pillar width), default 0.8
  pillarEdgeWearEnabled?: boolean; // default false
  pillarEdgeWearStrength?: number; // 0..100 (%), default 45
  pillarBaseGrimeEnabled?: boolean; // default false
  pillarBaseGrimeStrength?: number; // 0..100 (%), default 45
  pillarBaseGrimeHeight?: number; // 5..50 (% of pillar height), default 18
  pillarTopCapDetailEnabled?: boolean; // default false
  pillarTopCapDetailStrength?: number; // 0..100 (%), default 55
  shadowIntensity?: number; // 0..150 (%), legacy compat
  bloomIntensity?: number; // 0..150 (%), default 25 (strength ~0.2 on highlights)
  lightingPreset?: SceneLightingPresetId; // default 'goldenHour'
  sunAzimuth?: number; // 0..360 deg, default 300
  sunElevation?: number; // 10..80 deg, default 32
  sunIntensity?: number; // 0..6, default 3.2
  lightingWarmth?: number; // -100 (cool) .. +100 (warm), default 45
  shadowStrength?: number; // 0..1, default 0.65
  shadowSoftness?: number; // 0..8, default 3.0
  hazeDensity?: number; // 0..0.03, default 0.008
  exposure?: number; // 0.6..1.6, default 1.05
  sunRaysStrength?: number; // 0..0.4, default 0.12
  skyMode?: SkyModeId;
  skyBrightness?: number; // 30..180 (%), default 100
  cloudAmount?: number; // 0..100 (%), default per-mode
  cloudDrift?: boolean; // default true (deterministic)
  skyCustomTopColor?: string;
  skyCustomBottomColor?: string;
  skyCustomImageUrl?: string;
  cameraLayout: CameraLayout;
  panDirection?: 'rightToLeft' | 'leftToRight';
  pillarGapFactor?: number; // gap between neighbours = factor * avg width (0.1..1.5, default 0.35)
  rowGapFactor?: number; // clear Z distance between rows = factor * avg depth (0..1.5, default 0.25)
  rowStagger?: number; // sideways stagger fraction of a pitch (0..1, default 0.5)
  backRowScaleBoost?: number; // scale boost for back rows (0.9..1.3, default 1.0)
  rowSplitMode?: RowSplitMode; // 'split' (smaller in front, larger in back) | 'alternate'
  rowSplitRatio?: number; // front-row split fraction (0.2..0.8, default auto)
  rowsFollowRankDirection?: boolean; // default true on twoRows/threeRows; false = serpentine wrap
  spiralTurns?: number; // 1..4, default 2.0
  spiralTightness?: number; // 0.5..2.0, default 1.0
  canyonCorridorWidth?: number; // 0.8..4.0 (× avg width), default 1.6
  fanCurveRadius?: number; // 12..80, default 32
  fanDepthStagger?: number; // 0..2.0, default 0.6
  diagAngle?: number; // 10..75 deg, default 35
  diagStepDistance?: number; // 0.5..3.0, default 1.15
  riverAmplitude?: number; // 0..24, default 6.0
  riverWaveLength?: number; // 12..80, default 32.0
  gridColumns?: number; // 2..12, default 5
  gridRowSpacing?: number; // 0.5..3.0, default 1.2
  cameraStyle?: CameraStyleId;
  cameraDirectorEnabled?: boolean; // default true (auto-directs camera styles by rank)
  cameraDirectorIntensity?: number; // 0.5..1.5, default 1.0
  cameraMovementSpeed?: number; // 0.4..2.0, default 1.0
  cameraEaseAmount?: number; // 0..100, default 65
  cameraSlowdown?: number; // 0..85 (%), default 65 (slows to ~35% cruising speed at pillars)
  cameraHoldSec?: number; // 0..3.0, default 0.4
  cameraTop3HoldSec?: number; // 0..5.0, default 1.5
  cameraHoldTop1Sec?: number; // 0..6.0, default 2.0
  cameraHeightOffset?: number; // -8..15 world units, default 0
  cameraTiltOffset?: number; // -20..25 degrees, default 0
  cameraFov?: number; // 24..75 degrees
  cameraDistanceScale?: number; // 0.65..1.80, default 1.0
  cameraShakeEnabled?: boolean; // default false
  motionBlurEnabled?: boolean; // default false (export only)
  cameraKeyframes?: CameraKeyframe[];
  flagSizeScale?: number; // 0.5..3.0, default 1.0
  flagStyle?: FlagStyleId; // default 'wavingCloth'
  titleIntroDuration?: number; // 0..6.0s, default 3.0
  showPersistentTitlePill?: boolean; // default true
  titlePosition?: TitlePositionId; // 'topLeft' | 'topCenter' | 'topRight'
  titleSizeScale?: number; // 0.6..1.6, default 1.0
  titleTextColor?: string;
  titleSubtitle?: string;
  rankColorMode?: RankColorModeId;
  rankSingleColor?: string;
  rankCustomColors?: {
    first?: string;
    second?: string;
    third?: string;
    others?: string;
  };
  rankOutlineColor?: string;
  rankOutlineThickness?: number; // 0..0.20, default 0.08 (~8%)
  rankSizeScale?: number; // 0.6..1.6, default 1.0
  rankNumberStyle?: RankNumberStyleId; // default 'top3d'
  rankNumberSizeFrac?: number; // 0.15..0.50 (x W), default 0.22
  rankGlowStrength?: number; // 0..100, default 25
  pillarLabelLayout?: PillarLabelLayoutId; // default 'topStack'
  textStyle?: TextStyleId; // default 'classic' (saved-project safe)
  textPremiumEnabled?: boolean; // quick compare toggle between classic and last premium style
  textLastPremiumStyle?: Exclude<TextStyleId, 'classic'>; // default 'brushedGold'
  textValueColor?: string;
  textNameColor?: string;
  textUnitColor?: string;
  textRankColor?: string;
  textOutlineColor?: string;
  textMatchPillarColor?: boolean; // auto contrasting tone from pillar
  textMetalness?: number; // 0..1
  textRoughness?: number; // 0..1
  textBevelSize?: number; // 0..1
  textShadowStrength?: number; // 0..1
  textOutlineThickness?: number; // 0..1 (0 removes outline/edge line)
  textBackgroundStyle?: TextBackgroundStyleId; // default 'none' (saved-project safe)
  textBackgroundColor?: string;
  textBackgroundBorderColor?: string;
  textBackgroundOpacity?: number; // 0.1..1
  textBackgroundPadding?: number; // 0..1
  textBackgroundRadius?: number; // 0..1
  showVerifiedBadge?: boolean; // default false
  infoCardEnabled?: boolean; // default false
  infoCardCorner?: InfoCardCorner; // default 'bottomRight'
  scaleCurve: ScaleCurve;
  realDataLookBeta?: number; // Baseline Beta 0..0.95, default 0.7
  realDataLookWidthRange?: number; // Width range Wr 1..4, default 2.6
  realDataLookSlendernessMin?: number; // Smin 1.5..8.0, default 2.4
  realDataLookSlendernessMax?: number; // Smax 1.5..8.0, default 4.5
  realDataLookFinaleBoostPct?: number; // Finale boost 0..60 (%), default 25
  realDataLookVisibleStepFactor?: number; // Visible step * avg width, default 0.12
  heightMultiplier?: number; // 1.0..10.0, step 0.1, default 1.0
  widthMultiplier?: number; // 1.0..5.0, step 0.1, default 1.0
  realDataCurveExponent?: number; // default 0.9
  realDataWidthContrast?: number; // 1.0..2.5, default 1.5
  realDataSlendernessMin?: number; // 1.5..8.0, default 2.4
  realDataSlendernessMax?: number; // 1.5..8.0, default 4.2
  realComparisonSlendernessTarget?: number; // 1.5..6.0, default 3.0
  realComparisonFitToRange?: boolean; // default false (true scale, unclamped)
  stepStartPct?: number; // 5..60 (%), default 20
  stepGrowthPct?: number; // 0..40 (%), default 10
  minNeighbourGapPct?: number; // 0..25 (%), default 3
  doublingRowSize?: number; // 2..12 pillars per row, default 5
  doublingRowWidthFactor?: number; // 1.2..3.0 per row, default 2.0
  proportionalGrowthExp?: number; // 0..1 width-follows-height exponent, default 0.6
  equalSlabHeightRatio?: number; // 0.05..0.60 of Tallest pillar, default 0.15
  wallMaxDepth?: number; // 6..120 world units cap, default 36
  showMagnitudeTierLines?: boolean; // default false
  unitMode?: UnitMode; // default 'auto'
  unitPreset?: UnitPresetId; // 'auto' or manual preset: thousand/million/billion/trillion/custom
  unitValue?: number; // manual absolute unit value (e.g. 1_000_000)
  unitLabel?: string; // manual unit label (e.g. '1 MILLION')
  unitCubeSide?: number; // s0 default 2.0 (slider 1..4)
  unitCubeIntroEnabled?: boolean; // default true on realComparison (5s intro)
  keepReferenceCube?: boolean; // default true
  showCubeCountBadge?: boolean; // default false ("= 21 cubes")
  widthGrowthAuto?: boolean; // default true (bisection 0..0.333)
  widthGrowthExponent?: number; // a in [0..0.333]
  minPillarHeight?: number; // default 6 (at least 3*s0 in realComparison)
  maxPillarHeight?: number; // default 28
  heightExaggeration?: number; // 0.5..2.0, default 1.0
  footprintScale?: number; // 0.6..1.6, default 1.0
  blendPercent?: number; // 0..100, default 50
  showStepLine?: boolean; // default false (gold line at previous pillar height)
  powerExponent?: number; // 0.3..1.0, default 0.42
  fixedStepUnits?: number; // 0.5..6.0, default 1.0
  multiplierFactor?: number; // 1.1..3.0, default 1.25
  showRealRatioLabels?: boolean; // default true in legacy 'realRatio' mode
  maxHeightCapEnabled?: boolean;
  maxHeightCap?: number; // 8..80 world units, default 26
  brokenPillarCap?: boolean; // zigzag break mark when capped, default true
  showNotToScaleTag?: boolean; // default true
  showTrueScaleTag?: boolean; // default false
  pillarEntranceMode?: PillarEntranceMode; // default 'growFromGround'
  pillarEntranceApplyTo?: PillarEntranceApplyTo; // default 'all'
  pillarEntranceRankMin?: number; // default 1
  pillarEntranceRankMax?: number; // default 10
  pillarEntranceDuration?: number; // 0.4..3.0s, default 1.2s
  pillarEntranceEasing?: PillarEntranceEasing; // 'easeOut' | 'easeInOut' | 'linear'
  pillarEntranceTriggerLeadSec?: number; // default 1.4s before camera reaches pillar
  pillarEntranceStaggerSec?: number; // default 0.15s for grouped pillars
  pillarEntranceStartHeightPct?: number; // 0..90%, undefined = auto max(labelStack+0.1W, 0.4H)
  pillarEntranceSlideDir?: PillarEntranceSlideDir; // 'left' | 'right' | 'back'
  pillarEntranceShakeEnabled?: boolean; // optional micro shake for dropFromAbove, default false
  pillarEntranceShakeAmount?: number; // 0..0.4 degrees, default 0
  secondsPerItem: number;
  introHookDuration?: number; // custom establishing intro hook duration (seconds)
  outroDuration?: number; // custom closing/outro duration (seconds)
  closingSourceText?: string; // attribution / source text card displayed in closing
  dynamicMoneyScaleUnits?: boolean; // <1000 => $X.X BILLION, >=1000 => $X.XX TRILLION
  unitPrefix: string;
  unitSuffix: string;
  ctaPrompt: string;
  scaleIntro: ScaleIntroConfig;
  items: RankingItem[];
  spotlight: SpotlightConfig;
}

export interface TimelineInfo {
  introDur: number;
  scaleDur: number;
  pillarStart: number;
  slotDurs: number[];
  slotStarts: number[];
  spotlightStart: number;
  spotlightDur: number;
  outroStart: number;
  outroDur: number;
  totalDuration: number;
  forceScaleIntro?: boolean;
  isUnitCubeIntro?: boolean;
}

export type ActPhase = 'intro' | 'scale' | 'pillars' | 'overview' | 'spotlight' | 'outro';
