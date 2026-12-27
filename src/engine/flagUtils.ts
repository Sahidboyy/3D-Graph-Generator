export const DEFAULT_FLAG_ASPECT_RATIO = 3 / 2;

const FLAG_URL_RE = /\/assets\/flags\/|flagcdn\.com|flagsapi\.com|(?:^|[/_\-.])flags?(?:[/_\-.]|$)/i;
const LOGO_URL_RE = /\/assets\/clubs\/|\/assets\/games\/|\/assets\/tech\/|(?:^|[/_\-.])(logo|crest|badge|emblem)(?:[/_\-.]|$)/i;
const PORTRAIT_URL_RE = /\/assets\/(?:portraits|people|players|footballers|youtubers|billionaires|avatars)\//i;

export function isFlagImageUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  if (PORTRAIT_URL_RE.test(url)) return false;
  return FLAG_URL_RE.test(url);
}

export function isLogoImageUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  if (PORTRAIT_URL_RE.test(url)) return false;
  return LOGO_URL_RE.test(url);
}

export function isEntryFlagOrLogoUrl(url?: string | null): boolean {
  return isFlagImageUrl(url) || isLogoImageUrl(url);
}

export type LogoCategory = 'club' | 'tech' | 'game' | 'other';

export function getLogoCategory(url?: string | null): LogoCategory {
  if (!url || typeof url !== 'string') return 'other';
  if (url.includes('/assets/clubs/')) return 'club';
  if (url.includes('/assets/tech/')) return 'tech';
  if (url.includes('/assets/games/')) return 'game';
  return 'other';
}

/**
 * Returns a deliberate, uniform card aspect ratio per logo category so items
 * within the same dataset share consistent card dimensions (no thin strips next to squares).
 * - Clubs (/assets/clubs/): 1:1 square crest cards
 * - Tech companies (/assets/tech/): 4:3 landscape cards
 * - Games (/assets/games/) & other logos: 4:3 landscape cards
 */
export function getLogoCardAspectRatio(url?: string | null): number {
  if (url && url.includes('/assets/games/roblox/')) return 1.0;
  return getLogoCategory(url) === 'club' ? 1.0 : 4 / 3;
}

/**
 * Shared classifier for front pillar image panels so scene.ts and textures.ts agree.
 * Never misclassifies people datasets (e.g. Social Giants, YouTubers) that lack imageUrl as country flags.
 */
export function isFlagPanelEntry(entry: {
  imageUrl?: string | null;
  name?: string;
  country?: string;
}): boolean {
  if (isFlagImageUrl(entry.imageUrl)) return true;
  if (isLogoImageUrl(entry.imageUrl)) return false;
  if (entry.imageUrl && entry.imageUrl.trim().length > 0) return false;
  const n = (entry.name ?? '').trim().toLowerCase();
  const c = (entry.country ?? '').trim().toLowerCase();
  return n.length > 0 && c.length > 0 && n === c;
}

export interface FlagBorderTrimResult {
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  aspectRatio: number;
  trimmed: boolean;
  hasTransparentCutout: boolean;
}

type PixelTone = 'black' | 'white' | 'other';

function classifyPixelTone(
  pixels: Uint8ClampedArray,
  idx: number
): PixelTone {
  const r = pixels[idx];
  const g = pixels[idx + 1];
  const b = pixels[idx + 2];
  const a = pixels[idx + 3];
  if (a < 225) return 'other';
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  if (maxC - minC > 12) return 'other';
  if (maxC <= 18) return 'black';
  if (minC >= 238) return 'white';
  return 'other';
}

function getUniformRowTone(
  pixels: Uint8ClampedArray,
  width: number,
  y: number
): PixelTone | null {
  const rowStart = y * width * 4;
  const first = classifyPixelTone(pixels, rowStart);
  if (first === 'other') return null;
  for (let x = 1; x < width; x++) {
    if (classifyPixelTone(pixels, rowStart + x * 4) !== first) {
      return null;
    }
  }
  return first;
}

function getUniformColTone(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  x: number
): PixelTone | null {
  const first = classifyPixelTone(pixels, x * 4);
  if (first === 'other') return null;
  for (let y = 1; y < height; y++) {
    if (classifyPixelTone(pixels, (y * width + x) * 4) !== first) {
      return null;
    }
  }
  return first;
}

/**
 * Detects whether a flag image has meaningful non-rectangular transparent areas (e.g. Nepal).
 */
export function detectTransparentCutout(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): boolean {
  const total = width * height;
  if (total <= 0) return false;
  let transparentCount = 0;
  let opaqueCount = 0;
  const step = Math.max(1, Math.floor(total / 16384));
  for (let i = 0; i < total; i += step) {
    const a = pixels[i * 4 + 3];
    if (a < 24) transparentCount++;
    else if (a > 200) opaqueCount++;
  }
  const sampled = Math.ceil(total / step);
  return opaqueCount > 0 && transparentCount / sampled >= 0.025;
}

/**
 * Trims solid black/white letterbox/pillarbox margins cleanly while preserving
 * genuine internal flag stripes (e.g. Germany, Russia, Belgium) and full-field white flags (e.g. Japan).
 * For non-rectangular flags with transparent backgrounds (e.g. Nepal), crops only fully transparent outer padding.
 */
export function trimUniformFlagBorders(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): FlagBorderTrimResult {
  if (width <= 4 || height <= 4 || pixels.length < width * height * 4) {
    return {
      cropX: 0,
      cropY: 0,
      cropW: Math.max(1, width),
      cropH: Math.max(1, height),
      aspectRatio:
        width > 0 && height > 0 ? width / height : DEFAULT_FLAG_ASPECT_RATIO,
      trimmed: false,
      hasTransparentCutout: false,
    };
  }

  const hasTransparentCutout = detectTransparentCutout(pixels, width, height);

  if (hasTransparentCutout) {
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (pixels[(y * width + x) * 4 + 3] > 8) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX > minX && maxY > minY) {
      const cropW = maxX - minX + 1;
      const cropH = maxY - minY + 1;
      const padTrimmed =
        minX > 0 || minY > 0 || cropW < width || cropH < height;
      return {
        cropX: minX,
        cropY: minY,
        cropW,
        cropH,
        aspectRatio: cropW / cropH,
        trimmed: padTrimmed,
        hasTransparentCutout: true,
      };
    }
    return {
      cropX: 0,
      cropY: 0,
      cropW: width,
      cropH: height,
      aspectRatio: width / height,
      trimmed: false,
      hasTransparentCutout: true,
    };
  }

  const maxTrimY = Math.floor(height * 0.28);
  const maxTrimX = Math.floor(width * 0.28);

  const firstTopTone = getUniformRowTone(pixels, width, 0);
  const firstBotTone = getUniformRowTone(pixels, width, height - 1);
  let topBars = 0;
  let botBars = 0;
  if (firstTopTone && firstTopTone === firstBotTone) {
    while (
      topBars < maxTrimY &&
      getUniformRowTone(pixels, width, topBars) === firstTopTone
    ) {
      topBars++;
    }
    while (
      botBars < maxTrimY &&
      getUniformRowTone(pixels, width, height - 1 - botBars) === firstBotTone
    ) {
      botBars++;
    }
  }

  const firstLeftTone = getUniformColTone(pixels, width, height, 0);
  const firstRightTone = getUniformColTone(pixels, width, height, width - 1);
  let leftBars = 0;
  let rightBars = 0;
  if (firstLeftTone && firstLeftTone === firstRightTone) {
    while (
      leftBars < maxTrimX &&
      getUniformColTone(pixels, width, height, leftBars) === firstLeftTone
    ) {
      leftBars++;
    }
    while (
      rightBars < maxTrimX &&
      getUniformColTone(pixels, width, height, width - 1 - rightBars) ===
        firstRightTone
    ) {
      rightBars++;
    }
  }

  // Only trim an axis when BOTH opposite outer bands match AND the orthogonal axis isn't the same field color
  // (this protects white-field flags like Japan where white surrounds an emblem on all 4 edges).
  let cropTop = 0;
  let cropBottom = 0;
  let cropLeft = 0;
  let cropRight = 0;

  const hasVerticalBars = topBars >= 2 && botBars >= 2;
  const hasHorizontalBars = leftBars >= 2 && rightBars >= 2;

  if (hasVerticalBars && !hasHorizontalBars) {
    cropTop = topBars;
    cropBottom = botBars;
  } else if (hasHorizontalBars && !hasVerticalBars) {
    cropLeft = leftBars;
    cropRight = rightBars;
  }

  const cropW = width - cropLeft - cropRight;
  const cropH = height - cropTop - cropBottom;
  if (cropW < width * 0.4 || cropH < height * 0.4) {
    return {
      cropX: 0,
      cropY: 0,
      cropW: width,
      cropH: height,
      aspectRatio: width / height,
      trimmed: false,
      hasTransparentCutout: false,
    };
  }

  return {
    cropX: cropLeft,
    cropY: cropTop,
    cropW,
    cropH,
    aspectRatio: cropW / cropH,
    trimmed: cropLeft > 0 || cropRight > 0 || cropTop > 0 || cropBottom > 0,
    hasTransparentCutout: false,
  };
}

export const MIN_FLAG_ASPECT_RATIO = 1.2;
export const MAX_FLAG_ASPECT_RATIO = 2.0;

/**
 * Ensures flag cloth aspect ratio is always landscape (width : height in [1.2, 2.0]),
 * defaulting to 3:2 (1.5) when the image's ratio is unknown or invalid.
 */
export function clampLandscapeFlagAspect(flagAspectRatio?: number): number {
  if (
    typeof flagAspectRatio !== 'number' ||
    !Number.isFinite(flagAspectRatio) ||
    flagAspectRatio <= 0.1
  ) {
    return DEFAULT_FLAG_ASPECT_RATIO;
  }
  return Math.max(MIN_FLAG_ASPECT_RATIO, Math.min(MAX_FLAG_ASPECT_RATIO, flagAspectRatio));
}

/**
 * Computes mesh dimensions so the flag plane matches the trimmed flag's aspect ratio
 * without exceeding the maximum slot bounds. When enforceLandscape is true, clamps ratio to [1.2, 2.0].
 */
export function computeFlagPanelDimensions(
  maxW: number,
  maxH: number,
  flagAspectRatio: number,
  enforceLandscape = false
): { width: number; height: number } {
  const safeRatio = enforceLandscape
    ? clampLandscapeFlagAspect(flagAspectRatio)
    : Number.isFinite(flagAspectRatio) && flagAspectRatio > 0.15 && flagAspectRatio < 6
      ? flagAspectRatio
      : DEFAULT_FLAG_ASPECT_RATIO;
  let width = maxW;
  let height = width / safeRatio;
  if (height > maxH) {
    height = maxH;
    width = height * safeRatio;
  }
  return { width, height };
}

export interface PreparedFlagImage {
  source: HTMLCanvasElement;
  aspectRatio: number;
  trimmed: boolean;
  hasTransparentCutout: boolean;
}

const preparedFlagCache = new WeakMap<HTMLImageElement, PreparedFlagImage>();
const preparedFlagUrlCache = new Map<string, PreparedFlagImage>();

/**
 * Renders a loaded HTMLImageElement into a normalized, border-trimmed canvas up to maxDim px
 * and caches both its trimmed bitmap and exact aspectRatio / cutout metadata.
 */
export function prepareLoadedFlagImage(
  img: HTMLImageElement,
  maxDim = 512
): PreparedFlagImage | null {
  if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    return null;
  }
  const existing = preparedFlagCache.get(img);
  if (existing) return existing;

  const rawSrc = img.currentSrc || img.src || '';
  const cacheKey = rawSrc && rawSrc.length < 512 ? `${rawSrc}#${maxDim}` : '';
  if (cacheKey) {
    const cachedByUrl = preparedFlagUrlCache.get(cacheKey);
    if (cachedByUrl) {
      preparedFlagCache.set(img, cachedByUrl);
      return cachedByUrl;
    }
  }

  const maxNat = Math.max(img.naturalWidth, img.naturalHeight);
  const srcUrl = rawSrc.toLowerCase();
  const isSvg = srcUrl.includes('.svg') || srcUrl.startsWith('data:image/svg');
  const scale = isSvg
    ? Math.min(4, maxDim / Math.max(1, maxNat))
    : Math.min(1, maxDim / Math.max(1, maxNat));
  const rawW = Math.max(1, Math.round(img.naturalWidth * scale));
  const rawH = Math.max(1, Math.round(img.naturalHeight * scale));

  const tmp = document.createElement('canvas');
  tmp.width = rawW;
  tmp.height = rawH;
  const tCtx = tmp.getContext('2d', { willReadFrequently: true });
  if (!tCtx) return null;
  tCtx.clearRect(0, 0, rawW, rawH);
  tCtx.drawImage(img, 0, 0, rawW, rawH);

  const imgData = tCtx.getImageData(0, 0, rawW, rawH);
  const trim = trimUniformFlagBorders(imgData.data, rawW, rawH);

  let outCanvas = tmp;
  if (trim.trimmed && trim.cropW > 0 && trim.cropH > 0) {
    outCanvas = document.createElement('canvas');
    outCanvas.width = trim.cropW;
    outCanvas.height = trim.cropH;
    const oCtx = outCanvas.getContext('2d');
    if (oCtx) {
      oCtx.clearRect(0, 0, trim.cropW, trim.cropH);
      oCtx.drawImage(
        tmp,
        trim.cropX,
        trim.cropY,
        trim.cropW,
        trim.cropH,
        0,
        0,
        trim.cropW,
        trim.cropH
      );
    }
  }

  const prepared: PreparedFlagImage = {
    source: outCanvas,
    aspectRatio: trim.aspectRatio || DEFAULT_FLAG_ASPECT_RATIO,
    trimmed: trim.trimmed,
    hasTransparentCutout: trim.hasTransparentCutout,
  };
  preparedFlagCache.set(img, prepared);
  if (cacheKey) {
    preparedFlagUrlCache.set(cacheKey, prepared);
  }
  return prepared;
}
