import type { RankingItem, VideoTemplateConfig } from '../types/template';

export type MegaDuelIconId =
  | 'dollar'
  | 'football'
  | 'globe'
  | 'speechBubble'
  | 'flag'
  | 'joystick';

export const MEGA_DUEL_ICON_OPTIONS: ReadonlyArray<{
  id: MegaDuelIconId;
  label: string;
}> = [
  { id: 'dollar', label: '$ (Money / Value)' },
  { id: 'football', label: 'Football' },
  { id: 'globe', label: 'Globe (Countries)' },
  { id: 'speechBubble', label: 'Speech Bubble (Languages)' },
  { id: 'flag', label: 'Flag (States)' },
  { id: 'joystick', label: 'Joystick (Games)' },
];

export const MEGA_DUEL_DEFAULT_COLORS: readonly [string, string] = [
  '#dc2626', // Vibrant Bold Tiles Red for #1 winner (left)
  '#22c55e', // Vibrant Bold Tiles Green for #2 challenger (right)
];

export const MEGA_DUEL_DEFAULT_TILT_DEG = 8;
export const MEGA_DUEL_MIN_TILT_DEG = 0;
export const MEGA_DUEL_MAX_TILT_DEG = 15;

export interface MegaDuelDefaults {
  headlineWord: string;
  topicNoun: string;
  icon: MegaDuelIconId;
  colors: [string, string];
  tiltDeg: number;
}

/**
 * Extracts strictly ONE clean uppercase word for the Mega Duel hero headline.
 */
export function sanitizeOneWordHeadline(raw: string, fallback = 'MOST'): string {
  const token = raw
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Z0-9#?!$€%]/g, ''))
    .find((w) => w.length > 0);
  if (token) return token;
  return fallback.trim().toUpperCase().split(/\s+/)[0] || 'MOST';
}

/**
 * Clamps Mega Duel tilt strictly to 0..15 degrees.
 */
export function clampMegaDuelTilt(deg: number | undefined): number {
  if (typeof deg !== 'number' || !Number.isFinite(deg)) {
    return MEGA_DUEL_DEFAULT_TILT_DEG;
  }
  return Math.max(MEGA_DUEL_MIN_TILT_DEG, Math.min(MEGA_DUEL_MAX_TILT_DEG, deg));
}

/**
 * Derives the default Mega Duel icon, topic noun, and single-word headline
 * strictly from the project's title and unit metadata.
 */
export function deriveMegaDuelDefaults(config: VideoTemplateConfig): MegaDuelDefaults {
  const title = (config.title ?? '').trim().toUpperCase();
  const prefix = (config.unitPrefix ?? '').trim();
  const suffix = (config.unitSuffix ?? '').trim().toUpperCase();
  const hasMoney =
    prefix.includes('$') ||
    prefix.includes('€') ||
    prefix.includes('£') ||
    title.includes('RICHEST') ||
    title.includes('WORTH') ||
    title.includes('VALUABLE') ||
    title.includes('GDP') ||
    title.includes('BILLIONAIRE');

  let icon: MegaDuelIconId = 'globe';
  let topicNoun = 'TOP';
  let headlineWord = 'MOST';

  if (title.includes('STATE')) {
    icon = 'flag';
    topicNoun = 'STATES';
    headlineWord = hasMoney ? 'RICHEST' : 'MOST';
  } else if (title.includes('LANGUAGE')) {
    icon = 'speechBubble';
    topicNoun = 'LANGUAGES';
    headlineWord = 'MOST';
  } else if (title.includes('PC GAME') || title.includes('MOBILE GAME') || title.includes('GAME')) {
    icon = 'joystick';
    topicNoun = 'GAMES';
    headlineWord = 'MOST';
  } else if (title.includes('WORLD CUP')) {
    icon = 'football';
    topicNoun = 'FOOTBALL';
    headlineWord = 'WHO';
  } else if (title.includes('FOOTBALL CLUB') || title.includes('CLUBS')) {
    icon = hasMoney ? 'dollar' : 'football';
    topicNoun = 'CLUBS';
    headlineWord = 'MOST';
  } else if (title.includes('FOOTBALLER') || title.includes('PLAYER')) {
    icon = hasMoney ? 'dollar' : 'football';
    topicNoun = 'PLAYERS';
    headlineWord = title.includes('VALUABLE') ? 'MOST' : hasMoney ? 'RICHEST' : '#1';
  } else if (title.includes('FOOTBALL') || title.includes('SOCCER')) {
    icon = 'football';
    topicNoun = 'FOOTBALL';
    headlineWord = '#1';
  } else if (title.includes('YOUTUBE')) {
    icon = hasMoney ? 'dollar' : 'speechBubble';
    topicNoun = 'YOUTUBERS';
    headlineWord = hasMoney ? 'RICHEST' : 'MOST';
  } else if (title.includes('FOLLOWED') || title.includes('SOCIAL')) {
    icon = 'globe';
    topicNoun = 'SOCIAL';
    headlineWord = 'MOST';
  } else if (title.includes('SKYSCRAPER') || title.includes('BUILDING') || title.includes('TALLEST')) {
    icon = 'globe';
    topicNoun = 'SKYSCRAPERS';
    headlineWord = 'MOST';
  } else if (hasMoney) {
    icon = 'dollar';
    topicNoun = title.includes('COUNTR') ? 'COUNTRIES' : 'RICHEST';
    headlineWord = 'RICHEST';
  } else if (title.includes('COUNTR') || title.includes('POPULOUS')) {
    icon = 'globe';
    topicNoun = 'COUNTRIES';
    headlineWord = 'MOST';
  } else if (suffix.includes('BILLION') || suffix.includes('TRILLION')) {
    icon = 'dollar';
    topicNoun = 'VALUE';
    headlineWord = 'MOST';
  }

  return {
    headlineWord,
    topicNoun,
    icon,
    colors: [MEGA_DUEL_DEFAULT_COLORS[0], MEGA_DUEL_DEFAULT_COLORS[1]],
    tiltDeg: MEGA_DUEL_DEFAULT_TILT_DEG,
  };
}

/**
 * Computes WCAG relative luminance (0..1) for a hex color.
 */
export function getHexLuminance(hex: string): number {
  const clean = hex.trim().replace(/^#/, '');
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) return 0.3;
  const r = parseInt(expanded.slice(0, 2), 16) / 255;
  const g = parseInt(expanded.slice(2, 4), 16) / 255;
  const b = parseInt(expanded.slice(4, 6), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Picks high-contrast white or black text color for a given pillar background hex.
 */
export function pickMegaDuelNameColor(pillarHex: string): '#ffffff' | '#09090b' {
  // Bright green/yellow/lime/cyan pillars read dramatically sharper with bold black text
  const lum = getHexLuminance(pillarHex);
  return lum > 0.36 ? '#09090b' : '#ffffff';
}

/**
 * Splits a Mega Duel item name into strictly 1 or 2 balanced uppercase lines.
 */
export function wrapMegaDuelNameLines(name: string): string[] {
  const clean = name.trim().toUpperCase().replace(/\s+/g, ' ');
  if (!clean) return ['ITEM'];
  const words = clean.split(' ');
  if (words.length === 1) return [words[0]];
  if (words.length === 2) {
    // Keep very short 2-word names like "FC BARCA" or "MAN CITY" on 2 crisp stacked lines
    return [words[0], words[1]];
  }
  // Balance multi-word names across 2 lines minimizing max character length
  let bestSplit = 1;
  let bestScore = Infinity;
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' ');
    const l2 = words.slice(i).join(' ');
    const score = Math.max(l1.length, l2.length) + Math.abs(l1.length - l2.length) * 0.25;
    if (score < bestScore) {
      bestScore = score;
      bestSplit = i;
    }
  }
  return [words.slice(0, bestSplit).join(' '), words.slice(bestSplit).join(' ')];
}

/**
 * Detects whether an item represents a person photo (portrait crop) vs logo/flag.
 */
export function isMegaDuelPortraitItem(item: RankingItem): boolean {
  const url = (item.imageUrl ?? '').toLowerCase();
  if (
    url.includes('/assets/clubs/') ||
    url.includes('/assets/games/') ||
    url.includes('/assets/flags/')
  ) {
    return false;
  }
  if (
    url.includes('/assets/footballers/') ||
    url.includes('/assets/people/') ||
    url.includes('/assets/creators/') ||
    url.includes('/assets/portraits/')
  ) {
    return true;
  }
  // Fallback: items without a known logo/flag asset URL render as clean portrait/avatar card
  return true;
}

/**
 * Resolves the exact two items (#1 left, #2 right) and colors for Mega Duel.
 */
export function resolveMegaDuelPair(
  items: RankingItem[],
  featuredIndices: number[],
  pillarColors: string[]
): {
  left: { item: RankingItem; index: number; color: string };
  right: { item: RankingItem; index: number; color: string };
} {
  const sorted = items
    .map((item, index) => ({ index, value: item.value }))
    .sort((a, b) => b.value - a.value)
    .map((e) => e.index);

  const pickIdx = (slot: number, fallback: number): number => {
    const cand = featuredIndices[slot];
    if (typeof cand === 'number' && cand >= 0 && cand < items.length) {
      return cand;
    }
    return fallback;
  };

  const firstIdx = pickIdx(0, sorted[0] ?? 0);
  let secondIdx = pickIdx(1, sorted[1] ?? sorted[0] ?? 0);
  if (secondIdx === firstIdx && sorted.length > 1) {
    secondIdx = sorted.find((idx) => idx !== firstIdx) ?? firstIdx;
  }

  return {
    left: {
      item: items[firstIdx],
      index: firstIdx,
      color: pillarColors[0] || MEGA_DUEL_DEFAULT_COLORS[0],
    },
    right: {
      item: items[secondIdx],
      index: secondIdx,
      color: pillarColors[1] || MEGA_DUEL_DEFAULT_COLORS[1],
    },
  };
}
