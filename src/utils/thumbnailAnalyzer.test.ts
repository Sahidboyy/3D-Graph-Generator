import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../data/presets';
import {
  analyzeVideoForThumbnail,
  buildDefaultThumbnailOptions,
  DEFAULT_LADDER_COUNT,
  deriveDefaultCalloutText,
  formatCompactThumbnailValue,
  formatStackedThumbnailName,
  getSortedContenderIndices,
  getTopThumbnailContenders,
  parseHeadlineWords,
  parseHeadlineWordsForLayout,
} from './thumbnailAnalyzer';
import {
  isThumbnailPromptStyle,
  resolveSuggestedPromptHeadline,
  THUMBNAIL_PROMPT_MAP,
  THUMBNAIL_PROMPT_PRESETS,
} from './thumbnailPrompts';

test('getTopThumbnailContenders and getSortedContenderIndices return highest-value items first', () => {
  const shuffled = [
    { name: 'Mid', country: 'USA', value: 200, accentColor: '#000' },
    { name: 'Low', country: 'USA', value: 50, accentColor: '#000' },
    { name: 'Top', country: 'USA', value: 900, accentColor: '#000' },
    { name: 'Runner', country: 'USA', value: 450, accentColor: '#000' },
  ];
  assert.deepEqual(getSortedContenderIndices(shuffled, 3), [2, 3, 0]);
  assert.deepEqual(
    getTopThumbnailContenders(shuffled, 2).map((i) => i.name),
    ['Top', 'Runner']
  );
});

test('formatStackedThumbnailName produces clean 1 or 2-line all-caps names', () => {
  assert.deepEqual(formatStackedThumbnailName('Elon Musk'), ['ELON', 'MUSK']);
  assert.deepEqual(formatStackedThumbnailName('MrBeast'), ['MRBEAST']);
  assert.deepEqual(formatStackedThumbnailName('John D. Rockefeller'), ['JOHN D.', 'ROCKEFELLER']);
});

test('formatCompactThumbnailValue formats currency and population values concisely', () => {
  assert.equal(formatCompactThumbnailValue(890, '$', 'BILLION'), '$890B');
  assert.equal(formatCompactThumbnailValue(1477, '', 'MILLION'), '1,477M');
  assert.equal(formatCompactThumbnailValue(5, '', 'TITLES'), '5 TITLES');
  assert.equal(formatCompactThumbnailValue(828, '', 'METERS'), '828m');
  assert.equal(formatCompactThumbnailValue(115, '', 'M PLAYERS'), '115M PLAYERS');
  assert.equal(formatCompactThumbnailValue(4.9, '', 'M PLAYERS'), '4.9M PLAYERS');
  assert.equal(formatCompactThumbnailValue(115, '', 'M'), '115M');
});

test('parseHeadlineWords enforces strictly 2 to 4 uppercase words', () => {
  assert.deepEqual(parseHeadlineWords('Countries'), ['TOP', 'COUNTRIES']);
  assert.deepEqual(parseHeadlineWords('Most Populous Countries'), [
    'MOST',
    'POPULOUS',
    'COUNTRIES',
  ]);
  assert.deepEqual(parseHeadlineWords('One Two Three Four Five Six'), [
    'ONE',
    'TWO',
    'THREE',
    'FOUR',
  ]);
});

test('analyzeVideoForThumbnail defaults to Mega Duel layout with distinct colors, headline word, and topic icon', () => {
  const langs = analyzeVideoForThumbnail(PRESETS.mostSpokenLanguages);
  assert.equal(langs.recommendedStyle, 'megaDuel');
  assert.equal(langs.megaDuelIcon, 'speechBubble');
  assert.equal(langs.megaDuelHeadlineWord, 'MOST');
  assert.equal(langs.megaDuelTiltEnabled, true);
  assert.equal(langs.megaDuelTiltDeg, 8);
  assert.equal(langs.headline, 'MOST SPOKEN LANGUAGES');
  assert.equal(langs.highlightWord, 'LANGUAGES');
  assert.equal(langs.bigNumber, '');
  assert.equal(langs.ladderCount, DEFAULT_LADDER_COUNT);
  assert.equal(langs.ladderMystery, false);
  assert.equal(langs.featuredIndices.length, DEFAULT_LADDER_COUNT);
  for (let i = 1; i < langs.featuredIndices.length; i++) {
    assert.notEqual(langs.pillarColors[i].toLowerCase(), langs.pillarColors[i - 1].toLowerCase());
  }

  const pop = analyzeVideoForThumbnail(PRESETS.populousCountries);
  assert.equal(pop.recommendedStyle, 'megaDuel');
  assert.equal(pop.megaDuelIcon, 'globe');
  assert.equal(pop.megaDuelHeadlineWord, 'MOST');
  assert.equal(pop.headline, 'MOST POPULOUS COUNTRIES');
  assert.equal(pop.highlightWord, 'COUNTRIES');
  assert.equal(pop.bigNumber, '');
  assert.equal(pop.featuredIndices.length, DEFAULT_LADDER_COUNT);

  const wc = analyzeVideoForThumbnail(PRESETS.worldCup);
  assert.equal(wc.recommendedStyle, 'megaDuel');
  assert.equal(wc.megaDuelIcon, 'football');
  assert.equal(wc.megaDuelHeadlineWord, 'WHO');
  assert.equal(wc.headline, 'WORLD CUP WINNERS');
  assert.equal(wc.highlightWord, 'WINNERS');

  const games = analyzeVideoForThumbnail(PRESETS.topPcGames2026);
  assert.equal(games.recommendedStyle, 'megaDuel');
  assert.equal(games.megaDuelIcon, 'joystick');
  assert.equal(games.megaDuelHeadlineWord, 'MOST');
  assert.equal(games.headline, 'BIGGEST PC GAMES');
  assert.equal(games.highlightWord, 'GAMES');
  assert.equal(games.featuredIndices.length, 5);
  assert.deepEqual(
    games.featuredIndices.map((idx) => PRESETS.topPcGames2026.items[idx].name),
    ['Roblox', 'League of Legends', 'Minecraft', 'Fortnite', 'Counter-Strike 2']
  );

  const mobileGames = analyzeVideoForThumbnail(PRESETS.topMobileGames2026);
  assert.equal(mobileGames.recommendedStyle, 'megaDuel');
  assert.equal(mobileGames.megaDuelIcon, 'joystick');
  assert.equal(mobileGames.megaDuelHeadlineWord, 'MOST');
  assert.equal(mobileGames.headline, 'BIGGEST MOBILE GAMES');
  assert.equal(mobileGames.highlightWord, 'MOBILE');
  assert.equal(mobileGames.featuredIndices.length, 5);
  assert.deepEqual(
    mobileGames.featuredIndices.map((idx) => PRESETS.topMobileGames2026.items[idx].name),
    ['Block Blast!', 'Honor of Kings', 'Candy Crush Saga', '8 Ball Pool', 'Roblox']
  );
});

test('buildDefaultThumbnailOptions populates 1280x720 defaults and Mega Duel controls', () => {
  const opts = buildDefaultThumbnailOptions(PRESETS.richestFootballers, 1280, 720);
  assert.equal(opts.width, 1280);
  assert.equal(opts.height, 720);
  assert.equal(opts.style, 'megaDuel');
  assert.equal(opts.megaDuelIcon, 'dollar');
  assert.equal(opts.megaDuelHeadlineWord, 'RICHEST');
  assert.equal(opts.megaDuelTiltEnabled, true);
  assert.equal(opts.megaDuelTiltDeg, 8);
  assert.equal(opts.pillarColors[0], '#dc2626');
  assert.equal(opts.pillarColors[1], '#22c55e');
  assert.equal(opts.ladderCount, 5);
  assert.equal(opts.ladderMystery, false);
  assert.equal(opts.headline, 'RICHEST FOOTBALLERS EVER');
  assert.equal(opts.highlightWord, 'FOOTBALLERS');
  assert.equal(opts.featuredIndices.length, 5);
  assert.ok(opts.pillarColors.length >= 5);
  assert.equal(opts.calloutFontSize, 100);
  assert.equal(opts.calloutTargetSlot, 0);
  assert.equal(opts.showQuestionMark, true);
  assert.equal(opts.showHeadline, true);
  assert.equal(opts.showRankNumbers, true);
  assert.equal(opts.showItemIcons, true);
});

test('Is #1 Real? defaults derive "IS ENGLISH REALLY #1?" and allow single-word headlines', () => {
  const langs = analyzeVideoForThumbnail(PRESETS.mostSpokenLanguages);
  assert.equal(langs.calloutText, 'IS ENGLISH REALLY #1?');
  assert.equal(deriveDefaultCalloutText('India'), 'IS INDIA REALLY #1?');
  assert.deepEqual(parseHeadlineWordsForLayout('REALLY?', 'isNo1Real'), ['REALLY?']);
  assert.deepEqual(parseHeadlineWordsForLayout('MOST SPOKEN LANGUAGES', 'isNo1Real'), [
    'MOST',
    'SPOKEN',
    'LANGUAGES',
  ]);
});

test('All 10 Thumbnail Prompt presets resolve Top 50 Mobile Games headlines and pillar counts accurately', () => {
  assert.equal(THUMBNAIL_PROMPT_PRESETS.length, 10);
  const mobile = PRESETS.topMobileGames2026;

  const expected: Record<string, { headline: string; count: number }> = {
    giantNo1: { headline: '#1 GAME?', count: 8 },
    mysteryNo1Prompt: { headline: 'WHO IS #1?', count: 6 },
    phoneSkyline: { headline: 'TOP 50 GAMES', count: 10 },
    staircaseSky: { headline: '50 → 1', count: 12 },
    davidVsGoliath: { headline: '300M VS 8.5M', count: 2 },
    top3Podium: { headline: 'TOP 3', count: 3 },
    countdownSplit: { headline: '50 TO 1', count: 15 },
    citySkyline: { headline: 'WHO RULES MOBILE?', count: 20 },
    spotlightNo1: { headline: 'ONLY ONE IS #1', count: 5 },
    handOnPhone: { headline: 'DO YOU PLAY THESE?', count: 6 },
  };

  for (const preset of THUMBNAIL_PROMPT_PRESETS) {
    assert.equal(isThumbnailPromptStyle(preset.id), true);
    assert.ok(preset.prompt.includes('16:9 YouTube thumbnail, 3D render in a clean Blender style.'));
    assert.equal(THUMBNAIL_PROMPT_MAP[preset.id].number, preset.number);
    const resolved = resolveSuggestedPromptHeadline(preset, mobile);
    assert.equal(resolved.headline, expected[preset.id].headline);
    assert.equal(preset.pillarCount, expected[preset.id].count);
    assert.ok(parseHeadlineWordsForLayout(resolved.headline, preset.id).length >= 2);
  }
});
