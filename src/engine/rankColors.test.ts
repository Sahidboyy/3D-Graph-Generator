import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTopRankNumberPlacement,
  DEFAULT_RANK_NUMBER_SIZE_FRAC,
  DEFAULT_RANK_NUMBER_STYLE,
  DEFAULT_RANK_STYLE,
  resolvePillarRankPalette,
  resolveRankStyleSettings,
} from './rankColors';
import { PRESETS } from '../data/presets';
import { computeAllPillarHeightPlan } from './heightModes';
import { measureText3DWidth } from './text3d';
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

test('Top-mounted 3D rank numbers resolve defaults, clamp controls, sit exact on top face, and report first 3 pillars', () => {
  assert.equal(DEFAULT_RANK_NUMBER_STYLE, 'top3d');
  assert.equal(DEFAULT_RANK_NUMBER_SIZE_FRAC, 0.22);

  const def = resolveRankStyleSettings({});
  assert.equal(def.style, 'top3d');
  assert.equal(def.sizeFrac, 0.22);

  const clamped = resolveRankStyleSettings({ rankNumberStyle: 'off', rankNumberSizeFrac: 0.99 });
  assert.equal(clamped.style, 'off');
  assert.equal(clamped.sizeFrac, 0.5);

  const clampedLow = resolveRankStyleSettings({ rankNumberSizeFrac: 0.02 });
  assert.equal(clampedLow.sizeFrac, 0.15);

  // Placement math: uncapped proportional height (sizeFrac * W), max width 0.38 W, depth 0.05 W, exact bottom contact
  const rawW = measureText3DWidth('#50', 0.055);
  const p = computeTopRankNumberPlacement({
    pillarWidth: 10,
    pillarDepth: 10,
    rawTextWidth: rawW,
    sizeFrac: 0.22,
    showOutline: true,
    faceBevelSize: 0.028,
    outlineBevelSize: 0.0532,
    poleX: 4.76,
    poleZ: -3.6,
  });
  assert.ok(Math.abs(p.targetHeight - 0.22 * 10) < 1e-6);
  assert.ok(p.actualScale > 1.4, 'large pillar rank number must not be capped at 1.4u');
  assert.ok(p.renderedWidth <= 0.38 * 10 + 1e-6);
  assert.ok(Math.abs(p.extrusionDepth - 0.5) < 1e-6);
  assert.ok(Math.abs(p.posY - 0.0532 * p.actualScale) < 1e-6);
  assert.ok(Math.abs(p.posZ - (5 - 0.1 * 10)) < 1e-6);

  // When pole shares similar Z depth on the right, number shifts left to avoid overlap
  const pPoleClose = computeTopRankNumberPlacement({
    pillarWidth: 5,
    pillarDepth: 5,
    rawTextWidth: measureText3DWidth('#1', 0.055),
    sizeFrac: 0.5,
    showOutline: false,
    faceBevelSize: 0.028,
    outlineBevelSize: 0.0532,
    poleX: 0.8,
    poleZ: 2.0,
  });
  assert.ok(pPoleClose.posX + pPoleClose.renderedWidth * 0.5 <= 0.8 - 0.4 + 1e-6);

  // validateTemplateConfig clamps rankNumberStyle and rankNumberSizeFrac
  const valRes = validateTemplateConfig({
    ...PRESETS.techGiants2026,
    rankNumberStyle: 'off',
    rankNumberSizeFrac: 1.5,
  });
  assert.equal(valRes.ok, true);
  if (valRes.ok) {
    assert.equal(valRes.data.rankNumberStyle, 'off');
    assert.equal(valRes.data.rankNumberSizeFrac, 0.5);
  }

  // Verify proportional rank number scaling on smallest, middle, and largest pillars
  const tech = PRESETS.techGiants2026;
  const plan = computeAllPillarHeightPlan(tech);
  const sampleIndices = [0, Math.floor(tech.items.length / 2), tech.items.length - 1];
  const samples = sampleIndices.map((i) => {
    const rankNum = tech.items.length - i;
    const rankText = `#${rankNum}`;
    const d = plan.dims[i];
    const tp = computeTopRankNumberPlacement({
      pillarWidth: d.width,
      pillarDepth: d.depth,
      rawTextWidth: measureText3DWidth(rankText, 0.055),
      sizeFrac: DEFAULT_RANK_NUMBER_SIZE_FRAC,
      showOutline: true,
      faceBevelSize: 0.028,
      outlineBevelSize: 0.0532,
      poleX: d.width * 0.5 - 0.24,
      poleZ: -d.depth * 0.36,
    });
    return { rankText, name: tech.items[i].name, width: d.width, tp };
  });
  assert.ok(samples[0].tp.targetHeight < samples[1].tp.targetHeight);
  assert.ok(samples[1].tp.targetHeight < samples[2].tp.targetHeight);
  assert.ok(
    Math.abs(samples[2].tp.targetHeight / samples[2].width - samples[0].tp.targetHeight / samples[0].width) < 1e-6,
    'Rank targetHeight / W ratio must stay identical across smallest and largest pillars'
  );
  assert.ok(samples[2].tp.actualScale > samples[0].tp.actualScale);
  console.log('\n[Top 3D rank number height — smallest, middle, largest pillars]');
  for (const s of samples) {
    console.log(
      `  ${s.rankText} ${s.name}: W=${s.width.toFixed(2)} targetH=${s.tp.targetHeight.toFixed(2)} actualH=${s.tp.actualScale.toFixed(2)} depth=${s.tp.extrusionDepth.toFixed(2)}`
    );
  }
});
