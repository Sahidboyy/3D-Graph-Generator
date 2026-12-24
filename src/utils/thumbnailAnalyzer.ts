import type { RankingItem, VideoTemplateConfig } from '../types/template';
import {
  deriveMegaDuelDefaults,
  MEGA_DUEL_DEFAULT_COLORS,
  type MegaDuelIconId,
} from './megaDuel';
import {
  isThumbnailPromptStyle,
  type ThumbnailPromptStyleId,
} from './thumbnailPrompts';
import { resolveBoldTileColors } from './timeline';

export type ThumbnailLayoutStyle =
  | 'megaDuel'
  | 'ladder'
  | 'isNo1Real'
  | 'top2Duel'
  | 'bigWinner'
  | 'mysteryNo1'
  | ThumbnailPromptStyleId;

export const DEFAULT_LADDER_COUNT = 5;
export const MIN_LADDER_COUNT = 4;
export const MAX_LADDER_COUNT = 10;

export interface ThumbnailAnalysis {
  recommendedStyle: ThumbnailLayoutStyle;
  headline: string;
  highlightWord: string;
  bigNumber: string;
  featuredIndices: number[];
  pillarColors: string[];
  ladderCount: number;
  ladderMystery: boolean;
  calloutText: string;
  calloutFontSize: number;
  calloutTargetSlot: number;
  showQuestionMark: boolean;
  megaDuelIcon: MegaDuelIconId;
  megaDuelHeadlineWord: string;
  megaDuelTiltEnabled: boolean;
  megaDuelTiltDeg: number;
}

export interface ThumbnailOptions {
  style: ThumbnailLayoutStyle;
  headline: string;
  highlightWord: string;
  bigNumber: string;
  featuredIndices: number[];
  pillarColors: string[];
  ladderCount: number;
  ladderMystery: boolean;
  calloutText: string;
  calloutFontSize: number;
  calloutTargetSlot: number;
  showQuestionMark: boolean;
  showHeadline?: boolean;
  showRankNumbers?: boolean;
  showItemIcons?: boolean;
  megaDuelIcon?: MegaDuelIconId;
  megaDuelHeadlineWord?: string;
  megaDuelTiltEnabled?: boolean;
  megaDuelTiltDeg?: number;
  width: number;
  height: number;
}

const FALLBACK_COLORS = [
  '#1d4ed8',
  '#dc2626',
  '#16a34a',
  '#eab308',
  '#0284c7',
  '#7c3aed',
  '#ea580c',
  '#0f766e',
];

/**
 * Returns original item indices sorted from highest value (#1) to lowest.
 */
export function getSortedContenderIndices(items: RankingItem[], count = 3): number[] {
  return items
    .map((item, idx) => ({ idx, value: item.value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, Math.max(1, Math.min(count, items.length)))
    .map((entry) => entry.idx);
}

/**
 * Extracts top N ranked items ordered from highest (#1) to lowest.
 */
export function getTopThumbnailContenders(items: RankingItem[], count = 3): RankingItem[] {
  return getSortedContenderIndices(items, count).map((idx) => items[idx]);
}

/**
 * Splits a person or entity name into 1-2 punchy ALL-CAPS lines.
 */
export function formatStackedThumbnailName(name: string): [string, string?] {
  const clean = name.trim().toUpperCase();
  if (!clean) return ['UNKNOWN'];
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return [parts[0]];
  if (parts.length === 2) return [parts[0], parts[1]];
  if (parts[0].length <= 4) {
    return [`${parts[0]} ${parts[1]}`, parts.slice(2).join(' ')];
  }
  return [parts[0], parts.slice(1).join(' ')];
}

/**
 * Formats a compact, high-impact value string for thumbnails (e.g. "$890B", "1,477M", "828m").
 */
export function formatCompactThumbnailValue(
  value: number,
  unitPrefix: string,
  unitSuffix: string
): string {
  const suf = unitSuffix.trim().toUpperCase();
  let shortSuf = suf;
  if (suf === 'BILLION' || suf === 'BILLIONS') shortSuf = 'B';
  else if (suf === 'MILLION' || suf === 'MILLIONS') shortSuf = 'M';
  else if (suf === 'THOUSAND') shortSuf = 'K';
  else if (suf === 'METERS' || suf === 'METER') shortSuf = 'm';
  else {
    const compactMatch = /^([MBK])(?:\s+(.+))?$/.exec(suf);
    if (compactMatch) {
      shortSuf = compactMatch[2]
        ? `${compactMatch[1]} ${compactMatch[2].trim()}`
        : compactMatch[1];
    } else if (suf.length > 0) {
      shortSuf = ` ${suf}`;
    }
  }

  const rounded =
    value >= 100 || Number.isInteger(value)
      ? Math.round(value).toLocaleString('en-US')
      : value.toFixed(1);
  return `${unitPrefix.trim()}${rounded}${shortSuf}`;
}

/**
 * Splits headline input into strictly 2 to 4 clean uppercase words.
 */
export function parseHeadlineWords(raw: string): string[] {
  const words = raw
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return ['TOP', 'RANKING'];
  if (words.length === 1) return ['TOP', words[0]];
  return words.slice(0, 4);
}

/**
 * Splits headline input for a specific layout, allowing single-word punchy phrases like "REALLY?" in Is #1 Real?.
 */
export function parseHeadlineWordsForLayout(
  raw: string,
  style: ThumbnailLayoutStyle
): string[] {
  if (style === 'megaDuel') {
    const first = raw.trim().toUpperCase().split(/\s+/).filter(Boolean)[0];
    return [first || 'MOST'];
  }
  if (style === 'isNo1Real' || isThumbnailPromptStyle(style)) {
    const words = raw
      .trim()
      .toUpperCase()
      .split(/\s+/)
      .filter(Boolean);
    if (words.length === 0) return style === 'isNo1Real' ? ['REALLY?'] : ['#1', 'GAME?'];
    return words.slice(0, 4);
  }
  return parseHeadlineWords(raw);
}

/**
 * Builds the default red indicator callout text for the "Is #1 Real?" thumbnail layout.
 */
export function deriveDefaultCalloutText(topItemName: string): string {
  const clean = topItemName.trim().toUpperCase();
  if (!clean) return 'IS THIS REALLY #1?';
  return `IS ${clean} REALLY #1?`;
}

/**
 * Derives a tight 2 to 4 word condensed headline and one highlight word.
 */
export function deriveThumbnailHeadline(title: string): {
  headline: string;
  highlightWord: string;
} {
  const upper = title.trim().toUpperCase();
  if (upper.includes('POPULOUS COUNTR') || upper.includes('MOST POPULOUS')) {
    return { headline: 'MOST POPULOUS COUNTRIES', highlightWord: 'COUNTRIES' };
  }
  if (upper.includes('MOST SPOKEN LANGUAGES')) {
    return { headline: 'MOST SPOKEN LANGUAGES', highlightWord: 'LANGUAGES' };
  }
  if (upper.includes('RICHEST PEOPLE IN THE WORLD')) {
    return { headline: "WORLD'S RICHEST PEOPLE", highlightWord: 'RICHEST' };
  }
  if (upper.includes('RICHEST PEOPLE EVER')) {
    return { headline: 'RICHEST PEOPLE EVER', highlightWord: 'RICHEST' };
  }
  if (upper.includes('RICHEST FOOTBALLERS')) {
    return { headline: 'RICHEST FOOTBALLERS EVER', highlightWord: 'FOOTBALLERS' };
  }
  if (upper.includes('RICHEST YOUTUBE')) {
    return { headline: 'RICHEST YOUTUBE STARS', highlightWord: 'YOUTUBE' };
  }
  if (upper.includes('WORLD CUP')) {
    return { headline: 'WORLD CUP WINNERS', highlightWord: 'WINNERS' };
  }
  if (upper.includes('MOST FOLLOWED')) {
    return { headline: 'MOST FOLLOWED STARS', highlightWord: 'FOLLOWED' };
  }
  if (upper.includes('TALLEST SKYSCRAPER') || upper.includes('TALLEST BUILDING')) {
    return { headline: 'TALLEST WORLD SKYSCRAPERS', highlightWord: 'SKYSCRAPERS' };
  }
  if (upper.includes('PC GAMES')) {
    return { headline: 'BIGGEST PC GAMES', highlightWord: 'GAMES' };
  }
  if (upper.includes('MOBILE GAMES')) {
    return { headline: 'BIGGEST MOBILE GAMES', highlightWord: 'MOBILE' };
  }

  const stopWords = new Set(['THE', 'IN', 'OF', 'ALL', 'BY', 'A', 'AN']);
  const words = upper
    .replace(/[^A-Z0-9\s'$]/g, '')
    .split(/\s+/)
    .filter((w) => w && !stopWords.has(w) && !/^\d+$/.test(w));

  if (words.length === 0) return { headline: 'TOP RANKING', highlightWord: 'TOP' };
  if (words.length === 1) return { headline: `TOP ${words[0]}`, highlightWord: words[0] };
  const clamped = words.slice(0, 4);
  return {
    headline: clamped.join(' '),
    highlightWord: clamped[clamped.length - 1],
  };
}

/**
 * Resolves a distinct adjacent Bold Tiles color list for up to MAX_LADDER_COUNT ranked slots.
 */
export function resolveDistinctThumbnailColors(
  items: RankingItem[],
  rankedIndices: number[]
): string[] {
  const baseResolved = resolveBoldTileColors(items);
  const colors: string[] = [];

  for (let i = 0; i < MAX_LADDER_COUNT; i++) {
    const itemIdx = rankedIndices[i];
    const seed =
      typeof itemIdx === 'number'
        ? baseResolved[itemIdx] ?? items[itemIdx]?.accentColor ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length]
        : FALLBACK_COLORS[i % FALLBACK_COLORS.length];

    const prevColor = i > 0 ? colors[i - 1].toLowerCase() : '';
    let chosen = seed;
    if (chosen.toLowerCase() === prevColor) {
      chosen =
        FALLBACK_COLORS.find((c) => c.toLowerCase() !== prevColor) ??
        FALLBACK_COLORS[(i + 1) % FALLBACK_COLORS.length];
    }
    colors.push(chosen);
  }

  return colors;
}

/**
 * Computes recommended 3D Bold Tiles thumbnail settings for a video project.
 * Defaults to the dramatic 2-pillar "Mega Duel" layout.
 */
export function analyzeVideoForThumbnail(config: VideoTemplateConfig): ThumbnailAnalysis {
  const { headline, highlightWord } = deriveThumbnailHeadline(config.title);
  const megaDefaults = deriveMegaDuelDefaults(config);
  const maxAvailable = Math.min(MAX_LADDER_COUNT, Math.max(1, config.items.length));
  const defaultCount = Math.min(maxAvailable, Math.max(Math.min(MIN_LADDER_COUNT, maxAvailable), DEFAULT_LADDER_COUNT));
  const topIndices = getSortedContenderIndices(config.items, maxAvailable);
  const distinctColors = resolveDistinctThumbnailColors(config.items, topIndices);
  const pillarColors = [...distinctColors];
  pillarColors[0] = MEGA_DUEL_DEFAULT_COLORS[0];
  pillarColors[1] = MEGA_DUEL_DEFAULT_COLORS[1];

  const bigNumber = '';
  const topItem = typeof topIndices[0] === 'number' ? config.items[topIndices[0]] : undefined;
  const calloutText = deriveDefaultCalloutText(topItem?.name ?? '');

  return {
    recommendedStyle: 'megaDuel',
    headline,
    highlightWord,
    bigNumber,
    featuredIndices: topIndices.slice(0, defaultCount),
    pillarColors,
    ladderCount: defaultCount,
    ladderMystery: false,
    calloutText,
    calloutFontSize: 100,
    calloutTargetSlot: 0,
    showQuestionMark: true,
    megaDuelIcon: megaDefaults.icon,
    megaDuelHeadlineWord: megaDefaults.headlineWord,
    megaDuelTiltEnabled: true,
    megaDuelTiltDeg: megaDefaults.tiltDeg,
  };
}

export function buildDefaultThumbnailOptions(
  config: VideoTemplateConfig,
  width = 1280,
  height = 720
): ThumbnailOptions {
  const analysis = analyzeVideoForThumbnail(config);
  return {
    style: analysis.recommendedStyle,
    headline: analysis.headline,
    highlightWord: analysis.highlightWord,
    bigNumber: analysis.bigNumber,
    featuredIndices: [...analysis.featuredIndices],
    pillarColors: [...analysis.pillarColors],
    ladderCount: analysis.ladderCount,
    ladderMystery: analysis.ladderMystery,
    calloutText: analysis.calloutText,
    calloutFontSize: analysis.calloutFontSize,
    calloutTargetSlot: analysis.calloutTargetSlot,
    showQuestionMark: analysis.showQuestionMark,
    showHeadline: true,
    showRankNumbers: true,
    showItemIcons: true,
    megaDuelIcon: analysis.megaDuelIcon,
    megaDuelHeadlineWord: analysis.megaDuelHeadlineWord,
    megaDuelTiltEnabled: analysis.megaDuelTiltEnabled,
    megaDuelTiltDeg: analysis.megaDuelTiltDeg,
    width,
    height,
  };
}
