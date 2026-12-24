import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../data/presets';
import {
  clampMegaDuelTilt,
  deriveMegaDuelDefaults,
  getHexLuminance,
  isMegaDuelPortraitItem,
  MEGA_DUEL_DEFAULT_COLORS,
  MEGA_DUEL_DEFAULT_TILT_DEG,
  pickMegaDuelNameColor,
  resolveMegaDuelPair,
  sanitizeOneWordHeadline,
  wrapMegaDuelNameLines,
} from './megaDuel';
import { parseHeadlineWordsForLayout } from './thumbnailAnalyzer';

test('sanitizeOneWordHeadline returns strictly one uppercase token with clean fallback', () => {
  assert.equal(sanitizeOneWordHeadline('most valuable clubs'), 'MOST');
  assert.equal(sanitizeOneWordHeadline('  #1  '), '#1');
  assert.equal(sanitizeOneWordHeadline('richest?'), 'RICHEST?');
  assert.equal(sanitizeOneWordHeadline('boom!'), 'BOOM!');
  assert.equal(sanitizeOneWordHeadline('   ', 'WHO'), 'WHO');
  assert.equal(sanitizeOneWordHeadline('---', 'MOST'), 'MOST');
  assert.deepEqual(parseHeadlineWordsForLayout('MOST VALUABLE CLUBS', 'megaDuel'), ['MOST']);
});

test('clampMegaDuelTilt bounds degrees strictly between 0 and 15', () => {
  assert.equal(clampMegaDuelTilt(undefined), MEGA_DUEL_DEFAULT_TILT_DEG);
  assert.equal(clampMegaDuelTilt(Number.NaN), MEGA_DUEL_DEFAULT_TILT_DEG);
  assert.equal(clampMegaDuelTilt(-10), 0);
  assert.equal(clampMegaDuelTilt(0), 0);
  assert.equal(clampMegaDuelTilt(11), 11);
  assert.equal(clampMegaDuelTilt(25), 15);
});

test('deriveMegaDuelDefaults maps each project topic to the right icon and single-word headline', () => {
  const clubs = deriveMegaDuelDefaults(PRESETS.topFootballClubs2026);
  assert.equal(clubs.icon, 'dollar');
  assert.equal(clubs.headlineWord, 'MOST');

  const footballers = deriveMegaDuelDefaults(PRESETS.mostValuableFootballers2026);
  assert.equal(footballers.icon, 'dollar');
  assert.equal(footballers.headlineWord, 'MOST');

  const richestCountries = deriveMegaDuelDefaults(PRESETS.richestCountries2026);
  assert.equal(richestCountries.icon, 'dollar');
  assert.equal(richestCountries.headlineWord, 'RICHEST');

  const popCountries = deriveMegaDuelDefaults(PRESETS.populousCountries);
  assert.equal(popCountries.icon, 'globe');
  assert.equal(popCountries.headlineWord, 'MOST');

  const langs = deriveMegaDuelDefaults(PRESETS.mostSpokenLanguages);
  assert.equal(langs.icon, 'speechBubble');
  assert.equal(langs.headlineWord, 'MOST');

  const pcGames = deriveMegaDuelDefaults(PRESETS.topPcGames2026);
  assert.equal(pcGames.icon, 'joystick');
  assert.equal(pcGames.headlineWord, 'MOST');

  const mobileGames = deriveMegaDuelDefaults(PRESETS.topMobileGames2026);
  assert.equal(mobileGames.icon, 'joystick');
  assert.equal(mobileGames.headlineWord, 'MOST');

  const states = deriveMegaDuelDefaults(PRESETS.usStatesGdp2025);
  assert.equal(states.icon, 'flag');
  assert.equal(states.headlineWord, 'RICHEST');

  const wc = deriveMegaDuelDefaults(PRESETS.worldCup);
  assert.equal(wc.icon, 'football');
  assert.equal(wc.headlineWord, 'WHO');
});

test('pickMegaDuelNameColor ensures high contrast on light vs dark pillars', () => {
  assert.ok(getHexLuminance('#eab308') > 0.36);
  assert.equal(pickMegaDuelNameColor('#dc2626'), '#ffffff');
  assert.equal(pickMegaDuelNameColor('#1d4ed8'), '#ffffff');
  assert.equal(pickMegaDuelNameColor('#22c55e'), '#09090b');
  assert.equal(pickMegaDuelNameColor('#eab308'), '#09090b');
  assert.equal(pickMegaDuelNameColor('#facc15'), '#09090b');
});

test('wrapMegaDuelNameLines produces 1 or 2 balanced uppercase lines', () => {
  assert.deepEqual(wrapMegaDuelNameLines('Barcelona'), ['BARCELONA']);
  assert.deepEqual(wrapMegaDuelNameLines('Real Madrid'), ['REAL', 'MADRID']);
  assert.deepEqual(wrapMegaDuelNameLines('Manchester City'), ['MANCHESTER', 'CITY']);
  assert.deepEqual(wrapMegaDuelNameLines('Paris Saint-Germain'), ['PARIS', 'SAINT-GERMAIN']);
  assert.deepEqual(wrapMegaDuelNameLines('   '), ['ITEM']);
});

test('isMegaDuelPortraitItem separates logos/flags from people portraits', () => {
  const club = PRESETS.topFootballClubs2026.items[0];
  assert.equal(isMegaDuelPortraitItem(club), false);
  const game = PRESETS.topPcGames2026.items[0];
  assert.equal(isMegaDuelPortraitItem(game), false);
  const footballer = PRESETS.mostValuableFootballers2026.items[0];
  assert.equal(isMegaDuelPortraitItem(footballer), true);
});

test('resolveMegaDuelPair picks #1 and #2 distinct contenders with default Bold Tiles colors', () => {
  const pair = resolveMegaDuelPair(PRESETS.topFootballClubs2026.items, [], []);
  assert.equal(pair.left.item.name, 'Real Madrid');
  assert.equal(pair.right.item.name, 'Barcelona');
  assert.equal(pair.left.color, MEGA_DUEL_DEFAULT_COLORS[0]);
  assert.equal(pair.right.color, MEGA_DUEL_DEFAULT_COLORS[1]);

  // Duplicate featured index still guarantees two distinct items
  const deduped = resolveMegaDuelPair(
    PRESETS.topFootballClubs2026.items,
    [0, 0],
    ['#1d4ed8', '#eab308']
  );
  assert.notEqual(deduped.left.index, deduped.right.index);
  assert.equal(deduped.left.color, '#1d4ed8');
  assert.equal(deduped.right.color, '#eab308');
});
