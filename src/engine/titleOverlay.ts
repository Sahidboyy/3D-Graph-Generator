import type { TitlePositionId, VideoTemplateConfig } from '../types/template';

export interface ResolvedTitleOverlaySettings {
  introDuration: number; // 0..6s, default 3.0
  showPersistentPill: boolean; // default true
  position: TitlePositionId; // 'topLeft' | 'topCenter' | 'topRight'
  sizeScale: number; // 0.6..1.6, default 1.0
  textColor: string; // hex
  subtitle: string;
}

export const DEFAULT_TITLE_OVERLAY: ResolvedTitleOverlaySettings = {
  introDuration: 3.0,
  showPersistentPill: true,
  position: 'topLeft',
  sizeScale: 1.0,
  textColor: '#ffffff',
  subtitle: '',
};

export function resolveTitleOverlaySettings(
  cfg: Partial<VideoTemplateConfig>
): ResolvedTitleOverlaySettings {
  const introDuration =
    typeof cfg.titleIntroDuration === 'number' && !Number.isNaN(cfg.titleIntroDuration)
      ? Math.max(0, Math.min(6, cfg.titleIntroDuration))
      : DEFAULT_TITLE_OVERLAY.introDuration;
  const showPersistentPill =
    typeof cfg.showPersistentTitlePill === 'boolean'
      ? cfg.showPersistentTitlePill
      : DEFAULT_TITLE_OVERLAY.showPersistentPill;
  const position: TitlePositionId =
    cfg.titlePosition === 'topCenter' || cfg.titlePosition === 'topRight'
      ? cfg.titlePosition
      : 'topLeft';
  const sizeScale =
    typeof cfg.titleSizeScale === 'number' && !Number.isNaN(cfg.titleSizeScale)
      ? Math.max(0.6, Math.min(1.6, cfg.titleSizeScale))
      : DEFAULT_TITLE_OVERLAY.sizeScale;
  const textColor =
    typeof cfg.titleTextColor === 'string' && /^#[0-9a-f]{3,8}$/i.test(cfg.titleTextColor.trim())
      ? cfg.titleTextColor.trim()
      : DEFAULT_TITLE_OVERLAY.textColor;
  const subtitle = typeof cfg.titleSubtitle === 'string' ? cfg.titleSubtitle.trim() : '';

  return {
    introDuration,
    showPersistentPill,
    position,
    sizeScale,
    textColor,
    subtitle,
  };
}

const HIGHLIGHT_KEYWORDS = new Set([
  'RICHEST',
  'POPULAR',
  'FASTEST',
  'MOST',
  'BEST',
  'BIGGEST',
  'TALLEST',
  'LARGEST',
  'TOP',
  'WORLD',
  'WORLDS',
  'GAMES',
  'SPOKEN',
  'COUNTRIES',
  'HISTORY',
]);

export function selectTitleHighlightWordIndex(words: string[]): number {
  if (words.length <= 1) return words.length === 1 ? 0 : -1;
  for (let i = 0; i < words.length; i++) {
    const clean = words[i].replace(/[^A-Z0-9]/gi, '').toUpperCase();
    if (/^\d+$/.test(clean) && clean.length >= 2) return i;
  }
  for (let i = 0; i < words.length; i++) {
    const clean = words[i].replace(/[^A-Z0-9]/gi, '').toUpperCase();
    if (HIGHLIGHT_KEYWORDS.has(clean)) return i;
  }
  return Math.min(words.length - 1, Math.floor(words.length / 2));
}

export interface WrappedTitleLayout {
  lines: string[];
  fontPx: number;
  lineHeightPx: number;
  maxLineWidthPx: number;
}

/**
 * Fits any title onto 1 or 2 clean wrapped lines inside `maxWidth` with auto-shrinking font
 * size and NEVER truncates text with an ellipsis (`...`).
 */
export function fitTitleLinesWithoutTruncation(
  title: string,
  maxWidth: number,
  idealFontPx: number,
  minFontPx: number,
  measureWidth: (text: string, fontPx: number) => number,
  maxLines = 2
): WrappedTitleLayout {
  const clean = title.trim().replace(/\s+/g, ' ').toUpperCase();
  if (!clean) {
    return { lines: [], fontPx: idealFontPx, lineHeightPx: Math.round(idealFontPx * 1.15), maxLineWidthPx: 0 };
  }
  const safeMaxW = Math.max(80, maxWidth);
  const words = clean.split(' ');

  const splitIntoLines = (fontPx: number): string[] | null => {
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      if (measureWidth(word, fontPx) > safeMaxW) {
        return null;
      }
      const candidate = current ? `${current} ${word}` : word;
      if (measureWidth(candidate, fontPx) <= safeMaxW) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines.length <= maxLines ? lines : null;
  };

  for (let fontPx = Math.round(idealFontPx); fontPx >= Math.round(minFontPx); fontPx--) {
    const lines = splitIntoLines(fontPx);
    if (lines) {
      const maxLineWidthPx = lines.reduce(
        (mx, ln) => Math.max(mx, measureWidth(ln, fontPx)),
        0
      );
      return {
        lines,
        fontPx,
        lineHeightPx: Math.round(fontPx * 1.16),
        maxLineWidthPx,
      };
    }
  }

  // Balanced 2-line split at smallest readable font size; if single ultra-long token, shrink until it fits
  let fallbackFont = Math.max(10, Math.round(minFontPx));
  const bestSplit = (() => {
    if (words.length <= 1) return [clean];
    let bestIdx = 1;
    let bestDiff = Infinity;
    for (let i = 1; i < words.length; i++) {
      const left = words.slice(0, i).join(' ');
      const right = words.slice(i).join(' ');
      const diff = Math.abs(left.length - right.length);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
    return [words.slice(0, bestIdx).join(' '), words.slice(bestIdx).join(' ')];
  })();

  while (
    fallbackFont > 10 &&
    bestSplit.some((ln) => measureWidth(ln, fallbackFont) > safeMaxW)
  ) {
    fallbackFont -= 1;
  }

  const maxLineWidthPx = bestSplit.reduce(
    (mx, ln) => Math.max(mx, measureWidth(ln, fallbackFont)),
    0
  );
  return {
    lines: bestSplit,
    fontPx: fallbackFont,
    lineHeightPx: Math.round(fallbackFont * 1.16),
    maxLineWidthPx,
  };
}

export interface PersistentPillRect {
  x: number;
  y: number;
  width: number;
  height: number;
  lines: string[];
  fontPx: number;
  lineHeightPx: number;
}

export interface WatermarkBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function computePersistentPillLayout(params: {
  title: string;
  canvasW: number;
  canvasH: number;
  safeX: number;
  safeY: number;
  uiScale: number;
  position: TitlePositionId;
  sizeScale: number;
  watermark: WatermarkBounds;
  measureWidth: (text: string, fontPx: number) => number;
}): PersistentPillRect {
  const {
    title,
    canvasW,
    canvasH,
    safeX,
    safeY,
    uiScale,
    position,
    sizeScale,
    watermark,
    measureWidth,
  } = params;
  const isPortrait = canvasW < canvasH;
  const gap = Math.round(14 * uiScale);
  const padX = Math.round(16 * uiScale);
  const padY = Math.round(10 * uiScale);

  const idealFontPx = Math.round((isPortrait ? 17 : 20) * uiScale * sizeScale);
  const minFontPx = Math.max(11, Math.round(11 * uiScale));

  let maxBoxW = Math.max(140, canvasW - safeX * 2);
  if (position === 'topLeft') {
    maxBoxW = Math.max(140, watermark.x - safeX - gap);
  } else if (position === 'topCenter') {
    maxBoxW = Math.min(Math.round(canvasW * (isPortrait ? 0.86 : 0.62)), canvasW - safeX * 2);
  } else {
    maxBoxW = Math.min(Math.round(canvasW * (isPortrait ? 0.82 : 0.48)), canvasW - safeX * 2);
  }

  const wrapped = fitTitleLinesWithoutTruncation(
    title,
    Math.max(80, maxBoxW - padX * 2),
    idealFontPx,
    minFontPx,
    measureWidth,
    2
  );

  const boxW = Math.min(maxBoxW, Math.max(Math.round(120 * uiScale), Math.ceil(wrapped.maxLineWidthPx) + padX * 2));
  const contentH = wrapped.lines.length * wrapped.lineHeightPx;
  const boxH = Math.max(Math.round(38 * uiScale), contentH + padY * 2);

  let x = safeX;
  let y = safeY;
  if (position === 'topCenter') {
    x = Math.round((canvasW - boxW) * 0.5);
    // Dodge watermark cleanly on narrow screens
    if (x + boxW + gap > watermark.x) {
      y = watermark.y + watermark.height + Math.round(10 * uiScale);
    }
  } else if (position === 'topRight') {
    x = canvasW - safeX - boxW;
    // Always place cleanly below top-right watermark so zero overlap ever happens
    y = watermark.y + watermark.height + Math.round(10 * uiScale);
  }

  return {
    x,
    y,
    width: boxW,
    height: boxH,
    lines: wrapped.lines,
    fontPx: wrapped.fontPx,
    lineHeightPx: wrapped.lineHeightPx,
  };
}

export interface TitleOverlayPhaseState {
  phase: 'intro' | 'morph' | 'pill' | 'hidden';
  introAlpha: number;
  morphT: number; // 0 = centered card, 1 = docked pill
  pillAlpha: number;
}

export function evaluateTitleOverlayPhase(
  t: number,
  totalDuration: number,
  outroStart: number,
  settings: ResolvedTitleOverlaySettings
): TitleOverlayPhaseState {
  if (t >= outroStart || t > totalDuration) {
    return { phase: 'hidden', introAlpha: 0, morphT: 1, pillAlpha: 0 };
  }

  const dur = settings.introDuration;
  if (dur <= 0.05) {
    return settings.showPersistentPill
      ? { phase: 'pill', introAlpha: 0, morphT: 1, pillAlpha: 1 }
      : { phase: 'hidden', introAlpha: 0, morphT: 1, pillAlpha: 0 };
  }

  const morphWin = Math.min(0.55, dur * 0.35);
  const morphStart = Math.max(0, dur - morphWin);

  const smooth = (a: number, b: number, x: number) => {
    if (b <= a) return x >= b ? 1 : 0;
    const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return u * u * (3 - 2 * u);
  };

  if (t < morphStart) {
    const fadeIn = smooth(0, Math.min(0.32, morphStart * 0.5), t);
    return {
      phase: 'intro',
      introAlpha: fadeIn,
      morphT: 0,
      pillAlpha: 0,
    };
  }

  if (t < dur) {
    const m = smooth(morphStart, dur, t);
    return {
      phase: 'morph',
      introAlpha: 1 - m,
      morphT: m,
      pillAlpha: settings.showPersistentPill ? m : 0,
    };
  }

  return settings.showPersistentPill
    ? { phase: 'pill', introAlpha: 0, morphT: 1, pillAlpha: 1 }
    : { phase: 'hidden', introAlpha: 0, morphT: 1, pillAlpha: 0 };
}
