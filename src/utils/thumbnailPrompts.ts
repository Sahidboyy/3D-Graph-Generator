import type { VideoTemplateConfig } from '../types/template';

export type ThumbnailPromptStyleId =
  | 'giantNo1'
  | 'mysteryNo1Prompt'
  | 'phoneSkyline'
  | 'staircaseSky'
  | 'davidVsGoliath'
  | 'top3Podium'
  | 'countdownSplit'
  | 'citySkyline'
  | 'spotlightNo1'
  | 'handOnPhone';

export interface ThumbnailPromptPreset {
  number: number;
  id: ThumbnailPromptStyleId;
  title: string;
  shortLabel: string;
  pillarCount: number;
  defaultColors: string[];
  suggestedHeadlineTemplate: string;
  defaultHighlightWord: string;
  cameraNote: string;
  prompt: string;
}

export const THUMBNAIL_PROMPT_STYLE_IDS: readonly ThumbnailPromptStyleId[] = [
  'giantNo1',
  'mysteryNo1Prompt',
  'phoneSkyline',
  'staircaseSky',
  'davidVsGoliath',
  'top3Podium',
  'countdownSplit',
  'citySkyline',
  'spotlightNo1',
  'handOnPhone',
];

const PROMPT_STYLE_SET = new Set<string>(THUMBNAIL_PROMPT_STYLE_IDS);

export function isThumbnailPromptStyle(style: string): style is ThumbnailPromptStyleId {
  return PROMPT_STYLE_SET.has(style);
}

export const THUMBNAIL_PROMPT_PRESETS: readonly ThumbnailPromptPreset[] = [
  {
    number: 1,
    id: 'giantNo1',
    title: 'GIANT #1',
    shortLabel: '1. Giant #1',
    pillarCount: 8,
    defaultColors: ['#1d4ed8', '#dc2626', '#16a34a', '#eab308', '#0f766e', '#dc2626', '#16a34a', '#eab308'],
    suggestedHeadlineTemplate: '#1 GAME?',
    defaultHighlightWord: '#1',
    cameraNote: 'Low upward angle, huge blue #1 with gold cap on right',
    prompt:
      '16:9 YouTube thumbnail, 3D render in a clean Blender style. Low camera angle looking up. A huge blue square-tiled pillar fills the right third of the frame and rises past the top edge, with a gold metal cap. Seven much smaller pillars in red, green, yellow and teal step down to the left. Each pillar has a glossy tile grid and a blank dark rounded-square panel near the top for an icon. Bright blue sky with soft white clouds, glossy reflective floor, strong warm sun from the left with long soft shadows, clear empty sky at the upper left. Sharp focus, saturated colours. No text, no logos, no watermark, no people.',
  },
  {
    number: 2,
    id: 'mysteryNo1Prompt',
    title: 'MYSTERY #1',
    shortLabel: '2. Mystery #1',
    pillarCount: 6,
    defaultColors: ['#1d4ed8', '#dc2626', '#16a34a', '#eab308', '#0f766e', '#dc2626'],
    suggestedHeadlineTemplate: 'WHO IS #1?',
    defaultHighlightWord: '#1?',
    cameraNote: '6 rising pillars L→R, glowing red "?" on #1 panel',
    prompt:
      '16:9 YouTube thumbnail, 3D render in a clean Blender style. Six square-tiled pillars in a rising staircase from left to right, in saturated red, blue, green, yellow and teal, with glossy tiles. The tallest pillar on the right has a dark panel with one giant glowing red question mark. The other pillars have blank dark rounded-square panels near the top. Bright blue sky with soft clouds, glossy reflective floor, strong warm sun from the left, long soft shadows, dramatic contrast. Empty space at the upper left. No text other than the question mark, no logos, no watermark, no people.',
  },
  {
    number: 3,
    id: 'phoneSkyline',
    title: 'PILLARS RISING FROM A PHONE',
    shortLabel: '3. Phone Skyline',
    pillarCount: 10,
    defaultColors: ['#1d4ed8', '#dc2626', '#16a34a', '#eab308', '#1d4ed8', '#dc2626', '#16a34a', '#eab308', '#1d4ed8', '#dc2626'],
    suggestedHeadlineTemplate: 'TOP 50 GAMES',
    defaultHighlightWord: 'GAMES',
    cameraNote: 'Low angle across glowing flat smartphone with DOF',
    prompt:
      '16:9 YouTube thumbnail, 3D render in a clean Blender style. A giant modern smartphone lying flat on a glossy floor, its screen glowing softly. Colourful square-tiled pillars of different heights in red, blue, green and yellow rise out of the screen like a city skyline, with blank dark panels near the top for icons. Low camera angle looking across the phone. Bright blue sky with soft clouds, crisp reflections on the screen and floor, shallow depth of field with far pillars slightly blurred and nearest pillars sharp. No text, no logos, no watermark, no people.',
  },
  {
    number: 4,
    id: 'staircaseSky',
    title: 'STAIRCASE TO THE SKY',
    shortLabel: '4. Staircase Sky',
    pillarCount: 12,
    defaultColors: ['#1d4ed8', '#dc2626', '#16a34a', '#eab308', '#0f766e', '#1d4ed8', '#dc2626', '#16a34a', '#eab308', '#0f766e', '#1d4ed8', '#dc2626'],
    suggestedHeadlineTemplate: '50 → 1',
    defaultHighlightWord: '1',
    cameraNote: '12 pillars receding diagonally into bright clouds & sunbeams',
    prompt:
      '16:9 YouTube thumbnail, 3D render in a clean Blender style. About twelve square-tiled pillars in red, blue, green, yellow and teal rising diagonally from the lower left to the upper right like a giant staircase, strong perspective receding into the distance. The tallest pillar at the top right disappears into bright white clouds with soft sunbeams. Each pillar has a glossy tile surface and a blank dark rounded-square panel near the top. Bright blue sky, glossy floor far below, empty space at the upper left. Sharp focus, vibrant colours. No text, no logos, no watermark, no people.',
  },
  {
    number: 5,
    id: 'davidVsGoliath',
    title: 'DAVID VS GOLIATH',
    shortLabel: '5. David vs Goliath',
    pillarCount: 2,
    defaultColors: ['#1d4ed8', '#dc2626'],
    suggestedHeadlineTemplate: '[VALUE] vs [VALUE]',
    defaultHighlightWord: 'VS',
    cameraNote: 'Close low-angle duel: tiny red left vs colossal blue right',
    prompt:
      '16:9 YouTube thumbnail, 3D render in a clean Blender style. Only two square-tiled pillars, very close to the camera from a low angle. On the left, a small red pillar with a blank dark panel near the top. On the right, an enormous blue pillar that fills the full height of the frame and goes past the top edge, with a blank dark panel. Narrow gap between them, showing bright blue sky and clouds. Glossy reflective floor, warm sunlight from the left, crisp shadows, space at the top left for text. No text, no logos, no watermark, no people.',
  },
  {
    number: 6,
    id: 'top3Podium',
    title: 'TOP 3 PODIUM',
    shortLabel: '6. Top 3 Podium',
    pillarCount: 3,
    defaultColors: ['#facc15', '#cbd5e1', '#cd7f32'],
    suggestedHeadlineTemplate: 'TOP 3',
    defaultHighlightWord: '3',
    cameraNote: 'Gold center #1, silver left #2, bronze right #3, gold glow',
    prompt:
      '16:9 YouTube thumbnail, 3D render in a clean Blender style. Three giant square-tiled pillars in a podium arrangement: the tallest gold pillar in the center, a silver pillar on the left, and a bronze pillar on the right. Polished metal finishes with a subtle glossy tile grid, and a blank dark rounded-square panel near the top of each pillar. Bright blue sky, glossy reflective floor, strong warm sun, subtle warm glow around the gold pillar only. Clean, uncluttered composition, no confetti, no sparkles, no text, no logos.',
  },
  {
    number: 7,
    id: 'countdownSplit',
    title: 'COUNTDOWN SPLIT',
    shortLabel: '7. Countdown Split',
    pillarCount: 15,
    defaultColors: ['#1d4ed8', '#dc2626', '#16a34a', '#eab308', '#0f766e', '#1d4ed8', '#dc2626', '#16a34a', '#eab308', '#0f766e', '#1d4ed8', '#dc2626', '#16a34a', '#eab308', '#0f766e'],
    suggestedHeadlineTemplate: '50 TO 1',
    defaultHighlightWord: '1',
    cameraNote: '15 receding pillars small→tall, empty sky across whole top third',
    prompt:
      '16:9 YouTube thumbnail, 3D render in a clean Blender style. A dramatic row of about fifteen square-tiled pillars going from very small on the left to very tall on the right, in alternating red, blue, green, yellow and teal. The camera is rotated slightly so the row recedes into the distance. Clear empty blue sky across the whole top third of the frame for a headline, glossy reflective floor below, crisp shadows. No text, no logos, no watermark, no people.',
  },
  {
    number: 8,
    id: 'citySkyline',
    title: 'GAME CITY SKYLINE',
    shortLabel: '8. City Skyline',
    pillarCount: 20,
    defaultColors: ['#1d4ed8', '#dc2626', '#16a34a', '#eab308', '#0f766e'],
    suggestedHeadlineTemplate: 'WHO RULES MOBILE?',
    defaultHighlightWord: 'MOBILE?',
    cameraNote: 'High aerial 3/4 view over dense pillar skyline grid',
    prompt:
      '16:9 YouTube thumbnail, 3D render in a clean Blender style. High aerial three-quarter view looking down at a dense grid of colourful square-tiled pillars like a city skyline, with a few much taller pillars in the center. Red, blue, green, yellow and teal glossy tiles, blank dark rounded-square panels near the tops. Bright blue sky with soft haze at the horizon, warm side light casting long soft shadows across the reflective floor. Clear empty sky at the top edge. No text, no logos, no watermark, no people.',
  },
  {
    number: 9,
    id: 'spotlightNo1',
    title: 'SPOTLIGHT ON #1',
    shortLabel: '9. Spotlight #1',
    pillarCount: 5,
    defaultColors: ['#1d4ed8', '#2563eb', '#1e40af', '#1d4ed8', '#3b82f6'],
    suggestedHeadlineTemplate: 'ONLY ONE IS #1',
    defaultHighlightWord: '#1',
    cameraNote: 'Golden hour, 4 pillars in cool shade, overhead beam on #1',
    prompt:
      '16:9 YouTube thumbnail, 3D render in a clean Blender style. Dramatic golden hour lighting. Five square-tiled pillars in a row, four of them in dim blue shade and the tallest pillar #1 brightly lit by strong warm sunlight, with a clean beam of light from above. Blank dark rounded-square panels near the top of each pillar. Deep blue-gold sky, dark glossy reflective floor, high contrast, crisp shadows. Empty space at the left for text. No text, no logos, no watermark, no people, no lens flare or sparkles.',
  },
  {
    number: 10,
    id: 'handOnPhone',
    title: 'HAND ON THE PHONE',
    shortLabel: '10. Hand on Phone',
    pillarCount: 6,
    defaultColors: ['#1d4ed8', '#dc2626', '#16a34a', '#eab308', '#0f766e', '#7c3aed'],
    suggestedHeadlineTemplate: 'DO YOU PLAY THESE?',
    defaultHighlightWord: 'THESE?',
    cameraNote: 'First-person landscape phone in two hands over warm blurred room',
    prompt:
      '16:9 YouTube thumbnail, 3D render in a clean Blender style. First-person view of a sleek smartphone held horizontally in two hands, tilted slightly. The phone screen shows a bright 3D scene of colourful square-tiled pillars on a glossy floor under a blue sky, with blank dark icon panels. Softly blurred warm indoor background with zero readable UI clutter. Natural lighting, sharp focus on the phone and screen. No text, no logos, no watermark.',
  },
];

export const THUMBNAIL_PROMPT_MAP: Record<ThumbnailPromptStyleId, ThumbnailPromptPreset> =
  Object.fromEntries(
    THUMBNAIL_PROMPT_PRESETS.map((p) => [p.id, p])
  ) as Record<ThumbnailPromptStyleId, ThumbnailPromptPreset>;

function formatShortHeadlineMetric(
  value: number,
  unitPrefix: string,
  unitSuffix: string
): string {
  const suf = unitSuffix.trim().toUpperCase();
  let unitChar = '';
  if (suf.startsWith('BILLION') || suf === 'B') unitChar = 'B';
  else if (suf.startsWith('MILLION') || suf.startsWith('M ') || suf === 'M') unitChar = 'M';
  else if (suf.startsWith('THOUSAND') || suf === 'K') unitChar = 'K';
  else if (suf.startsWith('METER') || suf === 'M') unitChar = 'm';

  const formattedNum =
    value >= 100 || Number.isInteger(value)
      ? Math.round(value).toLocaleString('en-US')
      : value.toFixed(1);

  return `${unitPrefix.trim()}${formattedNum}${unitChar}`;
}

export function resolveSuggestedPromptHeadline(
  preset: ThumbnailPromptPreset,
  config: VideoTemplateConfig
): { headline: string; highlightWord: string } {
  const count = Math.max(1, config.items.length);
  if (preset.id === 'davidVsGoliath') {
    const sorted = [...config.items].sort((a, b) => b.value - a.value);
    const high = sorted[0];
    const low = sorted[sorted.length - 1] ?? sorted[0];
    if (high && low) {
      const hiText = formatShortHeadlineMetric(high.value, config.unitPrefix, config.unitSuffix);
      const loText = formatShortHeadlineMetric(low.value, config.unitPrefix, config.unitSuffix);
      return {
        headline: `${hiText} VS ${loText}`,
        highlightWord: 'VS',
      };
    }
  }

  if (preset.id === 'phoneSkyline') {
    return {
      headline: `TOP ${count} GAMES`,
      highlightWord: 'GAMES',
    };
  }
  if (preset.id === 'staircaseSky') {
    return {
      headline: `${count} → 1`,
      highlightWord: '1',
    };
  }
  if (preset.id === 'countdownSplit') {
    return {
      headline: `${count} TO 1`,
      highlightWord: '1',
    };
  }

  return {
    headline: preset.suggestedHeadlineTemplate,
    highlightWord: preset.defaultHighlightWord,
  };
}
