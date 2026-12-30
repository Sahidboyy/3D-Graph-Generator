import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../data/presets';
import { computeTimeline } from '../utils/timeline';
import {
  compute3DNameLineLayout,
  computePillarLabelLayout,
  computeRooftopFlagWidth,
  DEFAULT_PILLAR_LABEL_LAYOUT,
  DEFAULT_SHOW_VERIFIED_BADGE,
  evaluateInfoCardState,
  INFO_CARD_DURATION_SEC,
  resolveInfoCardPlacement,
  TOP_STACK_PICTURE_WIDTH_FRAC,
  TOP_STACK_PORTRAIT_WIDTH_FRAC,
  wrapLabelNameLines,
} from './pillarLabels';

test('Top stack is the default label layout with flush 1.0*W picture alignment, 4:5 portrait, and tight spacing', () => {
  assert.equal(DEFAULT_PILLAR_LABEL_LAYOUT, 'topStack');
  assert.equal(TOP_STACK_PICTURE_WIDTH_FRAC, 1.0);
  assert.equal(TOP_STACK_PORTRAIT_WIDTH_FRAC, 1.0);
  assert.equal(DEFAULT_SHOW_VERIFIED_BADGE, false);

  const W = 5.0;
  const H = 20.0;
  const top = computePillarLabelLayout({
    pillarWidth: W,
    pillarDepth: W,
    pillarHeight: H,
    isFlag: false,
  });

  assert.equal(top.labelLayout, 'topStack');
  assert.ok(Math.abs(top.flagW - 1.0 * W) < 1e-6);
  assert.ok(Math.abs(top.flagH - 1.25 * W) < 1e-6);
  assert.equal(top.portraitCornerRadius, 0);
  assert.equal(top.portraitBorderWidth, 0);
  assert.ok(Math.abs(top.panelTopOffset - 0) < 1e-6);
  assert.ok(Math.abs(top.nameFontH - 0.115 * W) < 1e-6);
  assert.ok(Math.abs(top.numberScale - 0.26 * W) < 1e-6);
  assert.ok(Math.abs(top.unitFontH - 0.075 * W) < 1e-6);
  assert.ok(Math.abs(top.poleFlagW - computeRooftopFlagWidth(W, 1.0)) < 1e-6);
  assert.ok(Math.abs(top.poleFlagW / top.poleFlagH - 5 / 3) < 1e-6);
  assert.ok(top.poleH >= Math.max(0.35 * Math.min(W, 7.5), top.poleFlagH + 0.08 * Math.min(W, 8.5)) - 1e-6);

  const heroFlag = computePillarLabelLayout({
    pillarWidth: 13.0,
    pillarDepth: 13.0,
    pillarHeight: 58.5,
    isLogo: true,
    logoCardAspect: 1.0,
    roofFlagAspectRatio: 1.5,
  });
  assert.ok(
    Math.abs(heroFlag.poleFlagW - computeRooftopFlagWidth(13.0, 1.0)) < 1e-6,
    'wide pillar rooftop flag must scale linearly with pillar width'
  );
  assert.ok(
    Math.abs(heroFlag.poleFlagW / top.poleFlagW - 13.0 / 5.0) < 1e-6,
    `wide pillar flag (${heroFlag.poleFlagW.toFixed(2)}) must scale linearly (${(13 / 5).toFixed(2)}x) with small pillar (${top.poleFlagW.toFixed(2)})`
  );
  assert.ok(
    Math.abs(heroFlag.poleFlagW / heroFlag.poleFlagH - 5 / 3) < 1e-6,
    'rooftop flag must use rectangular roofFlagAspectRatio rather than front club logo ratio'
  );
  assert.ok(
    Math.abs(heroFlag.poleFlagW / heroFlag.shaftW - top.poleFlagW / top.shaftW) < 1e-6,
    'rooftop flag width fraction must match rank number linear scaling across pillar sizes'
  );
  assert.ok(Math.abs(heroFlag.rankHeight - 6.5) < 1e-6, 'rankHeight should scale at 0.5*W');

  // On a short topStack pillar, width stays flush at 1.0*W (no exposed side strips) while staying above floor (y = 0)
  const short = computePillarLabelLayout({
    pillarWidth: 6.0,
    pillarDepth: 6.0,
    pillarHeight: 6.5,
    isFlag: false,
    nameLineCount: 2,
  });
  assert.ok(6.5 + short.panelBottomOffset > 0.01, `Short topStack crossed floor: ${6.5 + short.panelBottomOffset}`);
  assert.ok(Math.abs(short.flagW - 6.0) < 1e-6, 'Short topStack should retain full 1.0*W width with zero side strips');
  assert.ok(short.flagH < 1.25 * 6.0, 'Short topStack trims card height cleanly rather than exposing side pillar strips');
});

test('Label sizes scale proportionally to pillar width W with exact region & short-pillar rules', () => {
  const narrow = computePillarLabelLayout({
    pillarWidth: 4.0,
    pillarDepth: 2.8,
    pillarHeight: 20.0,
    labelLayout: 'spread',
    isFlag: false,
  });
  const wide = computePillarLabelLayout({
    pillarWidth: 8.0,
    pillarDepth: 5.6,
    pillarHeight: 26.0,
    labelLayout: 'spread',
    isFlag: false,
  });

  // 0.66 W 4:5 portrait in spread, 0.13 W name, 0.26 W value, 0.09 W unit, 0.5 W rank
  assert.ok(Math.abs(narrow.flagW - 0.66 * 4.0) < 1e-6);
  assert.ok(Math.abs(wide.flagW - 0.66 * 8.0) < 1e-6);
  assert.ok(Math.abs(wide.nameFontH - 0.13 * 8.0) < 1e-6);
  assert.ok(Math.abs(wide.numberScale - 0.26 * 8.0) < 1e-6);
  assert.ok(Math.abs(wide.unitFontH - 0.09 * 8.0) < 1e-6);
  assert.ok(Math.abs(wide.rankHeight - 0.5 * 8.0) < 1e-6);

  // Starts 0.08 W below pillar top and sits inside min(0.6 H, 2.6 W)
  assert.ok(Math.abs(wide.panelTopOffset - -0.08 * 8.0) < 1e-6);
  assert.ok(Math.abs(wide.panelBottomOffset) <= Math.min(0.6 * 26.0, 2.6 * 8.0) + 0.15);
  assert.equal(wide.headLift, 0);
});

test('Short pillar (< 2.2 W) shrinks portrait to 0.45 W and keeps all label rows inside pillar above floor', () => {
  const shortTanzania = computePillarLabelLayout({
    pillarWidth: 4.8,
    pillarDepth: 3.36,
    pillarHeight: 5.0, // < 2.2 * 4.8 = 10.56
    labelLayout: 'spread',
    isFlag: true,
    flagAspectRatio: 1.5,
  });

  assert.equal(shortTanzania.isShortPillar, true);
  assert.ok(Math.abs(shortTanzania.portraitBoxSize - 0.45 * 4.8) < 0.05);
  assert.equal(shortTanzania.headLift, 0);
  // Bottom edge strictly above floor (curH + panelBottomOffset > 0)
  assert.ok(
    5.0 + shortTanzania.panelBottomOffset > 0.05,
    `Label crossed floor on short pillar: bottom=${5.0 + shortTanzania.panelBottomOffset}`
  );

  // Ultra-short wide pillar keeps text inside pillar too
  const ultraShort = computePillarLabelLayout({
    pillarWidth: 6.0,
    pillarDepth: 6.0,
    pillarHeight: 5.2,
    labelLayout: 'spread',
    nameLineCount: 2,
    isFlag: false,
    hasExtraRatioBadge: true,
    hasCubeBadge: true,
  });
  assert.equal(ultraShort.isShortPillar, true);
  assert.ok(5.2 + ultraShort.panelBottomOffset > 0.05);
});

test('Label layout options produce distinct Spread, Top stack, Lower third, and Billboard geometry', () => {
  const spread = computePillarLabelLayout({
    pillarWidth: 4.8,
    pillarDepth: 3.36,
    pillarHeight: 20.0,
    labelLayout: 'spread',
  });
  const topStack = computePillarLabelLayout({
    pillarWidth: 4.8,
    pillarDepth: 3.36,
    pillarHeight: 20.0,
    labelLayout: 'topStack',
  });
  const lowerThird = computePillarLabelLayout({
    pillarWidth: 4.8,
    pillarDepth: 3.36,
    pillarHeight: 20.0,
    labelLayout: 'lowerThird',
  });
  const billboard = computePillarLabelLayout({
    pillarWidth: 4.8,
    pillarDepth: 3.36,
    pillarHeight: 20.0,
    labelLayout: 'billboard',
  });

  // Spread spans noticeably deeper than compact topStack
  assert.ok(Math.abs(spread.panelBottomOffset) > Math.abs(topStack.panelBottomOffset) * 0.85);
  // Every layout keeps human portraits at exact 4:5 (width / height = 0.8)
  for (const l of [spread, topStack, lowerThird, billboard]) {
    assert.ok(
      Math.abs(l.flagW / l.flagH - 0.8) < 1e-5,
      `${l.labelLayout} human portrait must keep 4:5 aspect ratio, got ${l.flagW / l.flagH}`
    );
  }
  // Flags and logos are never forced into 4:5 portrait crop
  const flagLayout = computePillarLabelLayout({
    pillarWidth: 5.0,
    pillarDepth: 5.0,
    pillarHeight: 20.0,
    isFlag: true,
    flagAspectRatio: 1.5,
  });
  assert.ok(Math.abs(flagLayout.flagW / flagLayout.flagH - 1.5) < 1e-5);
  const logoLayout = computePillarLabelLayout({
    pillarWidth: 5.0,
    pillarDepth: 5.0,
    pillarHeight: 20.0,
    isLogo: true,
    logoCardAspect: 4 / 3,
  });
  assert.ok(Math.abs(logoLayout.flagW / logoLayout.flagH - 4 / 3) < 1e-5);
  const clubLogoLayout = computePillarLabelLayout({
    pillarWidth: 5.0,
    pillarDepth: 5.0,
    pillarHeight: 20.0,
    isLogo: true,
    logoCardAspect: 1.0,
  });
  assert.ok(Math.abs(clubLogoLayout.flagW / clubLogoLayout.flagH - 1.0) < 1e-5);
  // Lower third places gold Value around y ≈ 0.33 * H (offset ≈ -0.67 * H)
  const valCenterFromTop = lowerThird.numberBaselineOffsetY + lowerThird.numberScale * 0.5;
  assert.ok(
    Math.abs(valCenterFromTop - -20.0 * 0.67) < 0.8,
    `Expected lowerThird Value near -13.4, got ${valCenterFromTop}`
  );
  // Billboard pushes label cleanly ahead of shaft front face without touching pillar
  assert.equal(billboard.isBillboard, true);
  assert.ok(billboard.labelZBase > billboard.shaftD * 0.5 + 0.4);
});

test('Floating rank width stays bounded so multi-digit ranks cannot overlap neighbours', () => {
  const tight = computePillarLabelLayout({
    pillarWidth: 4.8,
    pillarDepth: 3.36,
    pillarHeight: 10.0,
    maxNeighborWidthSpan: 4.6,
  });
  assert.ok(Math.abs(tight.rankHeight - 2.4) < 1e-6);
  assert.ok(tight.rankMaxW <= 4.6 * 0.92 + 1e-6);
  assert.ok(tight.rankMaxW <= 4.8 * 0.88 + 1e-6);
});

test('wrapLabelNameLines auto-fits up to 2 bold lines without ellipsis truncation', () => {
  const measure = (txt: string, px: number) => txt.length * px * 0.58;
  const shortName = wrapLabelNameLines('JAPAN', 800, 120, 48, measure, 2);
  assert.deepEqual(shortName.lines, ['JAPAN']);
  assert.equal(shortName.fontPx, 120);

  const twoWord = wrapLabelNameLines('UNITED KINGDOM', 640, 110, 48, measure, 2);
  assert.equal(twoWord.lines.length, 2);
  assert.ok(twoWord.lines.join(' ').includes('KINGDOM'));
  assert.equal(twoWord.lines.join('').includes('...'), false);
});

test('compute3DNameLineLayout keeps short names on 1 line and balances long names across 2 lines', () => {
  const measureRaw = (txt: string) => txt.length * 0.68;
  const apple = compute3DNameLineLayout('Apple', 13 * 0.86, 13 * 0.115, measureRaw, 2);
  assert.deepEqual(apple.lines, ['APPLE']);
  assert.equal(apple.lineCount, 1);
  assert.ok(Math.abs(apple.fitScale - 13 * 0.115) < 1e-6);

  const adp = compute3DNameLineLayout(
    'Automatic Data Processing',
    4.21 * 0.86,
    4.21 * 0.115,
    measureRaw,
    2
  );
  assert.equal(adp.lineCount, 2);
  assert.equal(adp.lines.join(' '), 'AUTOMATIC DATA PROCESSING');
  assert.ok(adp.fitScale > 0 && adp.fitScale <= 4.21 * 0.115);
  assert.ok(Math.max(...adp.lines.map(measureRaw)) * adp.fitScale <= 4.21 * 0.86 + 1e-6);
});

test('Info card is OFF by default, displays for 3.5s on pillar switch, and dodges focused pillar label', () => {
  const cfg = PRESETS.populousCountries;
  assert.equal(Boolean(cfg.infoCardEnabled), false);

  const tl = computeTimeline(cfg);
  const germanyIdx = cfg.items.findIndex((it) => it.name === 'Germany');
  assert.ok(germanyIdx >= 0 && cfg.items[germanyIdx].callout);

  const tMid = tl.slotStarts[germanyIdx] + 1.0;
  const offEval = evaluateInfoCardState({
    t: tMid,
    timeline: tl,
    items: cfg.items,
    activeIdx: germanyIdx,
    enabled: false,
    uiScale: 1.0,
  });
  assert.equal(offEval.visible, false);

  const onEval = evaluateInfoCardState({
    t: tMid,
    timeline: tl,
    items: cfg.items,
    activeIdx: germanyIdx,
    enabled: true,
    uiScale: 1.0,
  });
  assert.equal(onEval.visible, true);
  assert.ok(onEval.alpha > 0.9);
  assert.equal(onEval.text, cfg.items[germanyIdx].callout);

  const afterEval = evaluateInfoCardState({
    t: tl.slotStarts[germanyIdx] + INFO_CARD_DURATION_SEC + 0.05,
    timeline: tl,
    items: cfg.items,
    activeIdx: germanyIdx,
    enabled: true,
    uiScale: 1.0,
  });
  assert.equal(afterEval.visible, false);

  // Corner avoidance: if preferred corner overlaps focused pillar label, relocate cleanly
  const placement = resolveInfoCardPlacement({
    preferredCorner: 'bottomRight',
    canvasW: 1280,
    canvasH: 720,
    safeX: 64,
    safeY: 36,
    uiScale: 1.0,
    cardW: 282,
    cardH: 72,
    hudReservedRects: [],
    focusedLabelRect: { x: 900, y: 500, width: 320, height: 190 },
  });
  assert.notEqual(placement.corner, 'bottomRight');
});
