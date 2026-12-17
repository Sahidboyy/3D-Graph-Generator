import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RANK_STYLE,
  resolvePillarRankPalette,
  resolveRankStyleSettings,
} from './rankColors';
import { validateTemplateConfig } from '../utils/timeline';

test('Section 7: defaults keep high contrast gold/silver/bronze/white with ~8% dark outline', () => {
  const s = resolveRankStyleSettings({});
  assert.equal(s.colorMode, 'autoByRank');
  assert.equal(s.outlineColor, '#09090b');
  assert.equal(s.outlineThickness, 0.08);
  assert.equal(s.sizeScale, 1.0);
  assert.equal(s.glowStrength, 25);

  for (const sky of ['#1964dc', '#ffffff', '#020617']) {
    for (const rankNum of [1, 2, 3, 10]) {
      const pal = resolvePillarRankPalette({
        rankNum,
        pillarColor: '#ef4444',
        skyMidHex: sky,
        skyBrightnessFactor: 1.0,
        settings: s,
      });
      assert.equal(pal.showOutline, true);
      assert.ok(pal.contrastVsOutline >= 7.0, `rank ${rankNum} needs crisp contrast vs dark outline`);
    }
  }
});

test('Section 7: singleColor, matchPillar, and contrastAware modes behave cleanly on extreme skies', () => {
  const single = resolveRankStyleSettings({
    rankColorMode: 'singleColor',
    rankSingleColor: '#22d3ee',
  });
  const pSingle = resolvePillarRankPalette({
    rankNum: 1,
    pillarColor: '#ef4444',
    skyMidHex: '#1964dc',
    skyBrightnessFactor: 1.0,
    settings: single,
  });
  assert.equal(pSingle.faceColor, '#22d3ee');

  const match = resolveRankStyleSettings({ rankColorMode: 'matchPillar' });
  const pMatch = resolvePillarRankPalette({
    rankNum: 5,
    pillarColor: '#16a34a',
    skyMidHex: '#1964dc',
    skyBrightnessFactor: 1.0,
    settings: match,
  });
  assert.equal(pMatch.faceColor, '#16a34a');

  // Contrast-aware with thin/off outline flips to dark ink on white sky so text never disappears
  const caNoOutline = resolveRankStyleSettings({
    rankColorMode: 'contrastAware',
    rankOutlineThickness: 0,
  });
  const onWhiteSky = resolvePillarRankPalette({
    rankNum: 4,
    pillarColor: '#ef4444',
    skyMidHex: '#ffffff',
    skyBrightnessFactor: 1.2,
    settings: caNoOutline,
  });
  assert.ok(onWhiteSky.contrastVsSky >= 10.0, 'white sky + zero outline flips rank to dark ink');
});

test('Section 7: validateTemplateConfig clamps rank style settings cleanly', () => {
  const res = validateTemplateConfig({
    title: 'Test',
    watermark: 'Pixel AniStudio',
    theme: 'boldTiles',
    cameraLayout: 'serpentine',
    scaleCurve: 'power',
    secondsPerItem: 2.2,
    unitPrefix: '',
    unitSuffix: '',
    ctaPrompt: 'Subscribe',
    scaleIntro: {
      enabled: false,
      smallValue: '1',
      smallLabel: 'a',
      smallDimLength: '1',
      smallDimWidth: '1',
      largeValue: '2',
      largeLabel: 'b',
      largeDimLength: '2',
      largeDimHeight: '2',
    },
    items: [
      { name: 'A', country: 'US', value: 10, accentColor: '#ef4444' },
      { name: 'B', country: 'GB', value: 20, accentColor: '#3b82f6' },
    ],
    spotlight: {
      name: 'B',
      fact: 'Fact',
      meta: 'Meta',
      statLabel: 'Stat',
      statStart: 0,
      statEnd: 20,
      statSuffix: '',
    },
    rankColorMode: 'contrastAware',
    rankOutlineThickness: 0.99,
    rankSizeScale: 5.0,
    rankGlowStrength: -20,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.rankColorMode, 'contrastAware');
    assert.equal(res.data.rankOutlineThickness, 0.2);
    assert.equal(res.data.rankSizeScale, 1.6);
    assert.equal(res.data.rankGlowStrength, 0);
  }
  assert.equal(DEFAULT_RANK_STYLE.outlineThickness, 0.08);
});
