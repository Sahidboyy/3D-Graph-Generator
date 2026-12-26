import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../data/presets';
import type { VideoTemplateConfig } from '../types/template';
import {
  computeAllPillarHeightPlan,
  DEFAULT_HEIGHT_MODE,
  DEFAULT_HEIGHT_MULTIPLIER,
  DEFAULT_MAX_HEIGHT,
  DEFAULT_WIDTH_MULTIPLIER,
  formatCubeCountBadge,
  formatStepDeltaTag,
  inferDatasetMagnitude,
  resolveUnitSetting,
} from './heightModes';
import { validateTemplateConfig } from '../utils/timeline';

test('Real Comparison (volume) is default mode and Real Data Look computes heights first, then derives square width', () => {
  assert.equal(DEFAULT_HEIGHT_MODE, 'realComparison');
  assert.equal(DEFAULT_MAX_HEIGHT, 28.0);

  // Explicit Real Data Look test on Tech Giants 2026 (zero min/max clamps)
  const tech = { ...PRESETS.techGiants2026, scaleCurve: 'realDataLook' as const };
  const plan = computeAllPillarHeightPlan(tech);
  assert.equal(plan.mode, 'realDataLook');
  assert.equal(plan.dims.length, 50);
  assert.equal(plan.isNotToScale, true);

  // Step 1: exact initial height formula (before width derivation) & no min/max clamps
  const vals = tech.items.map((it) => it.value);
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);
  const expectedAppleInitW = 4.0 * (1 + (2.6 - 1) * Math.pow(1.0, 0.7)) * 1.25;
  const expectedAppleH = expectedAppleInitW * 4.5;
  // Step 2 & 4: derive square width from final height (t = 1 -> S = 4.5), then apply Finale boost (1.25x) to width only
  const expectedAppleW = (expectedAppleH / 4.5) * 1.25;
  const apple = plan.dims[49];
  assert.ok(Math.abs(apple.height - expectedAppleH) < 1e-6, 'No Max Height clamp allowed');
  assert.ok(Math.abs(apple.width - expectedAppleW) < 1e-6, 'Derived width with Finale boost');
  assert.ok(Math.abs(apple.depth - expectedAppleW) < 1e-6, 'Square footprint required');
  assert.ok(apple.height > 58, 'Tall hero pillar should not be clamped');

  // Verify finale boost applied strictly to #3, #2, #1 WIDTH (heights unchanged after step 1? Note: no boost changes initial avgW for visible step)
  const noBoost = computeAllPillarHeightPlan({
    ...tech,
    realDataLookVisibleStepFactor: 0,
    realDataLookFinaleBoostPct: 0,
  });
  const withBoostNoStep = computeAllPillarHeightPlan({
    ...tech,
    realDataLookVisibleStepFactor: 0,
    realDataLookFinaleBoostPct: 25,
  });
  // Check exact derived W relationship on #4, #3, #2, #1 (finale boost applied to width after derivation)
  const hMin = withBoostNoStep.dims[0].height;
  const hMax = withBoostNoStep.dims[49].height;
  for (const [idx, boostMult] of [
    [46, 1.0],
    [47, 1 + 0.25 / 3],
    [48, 1 + 0.5 / 3],
    [49, 1.25],
  ] as const) {
    const t = (withBoostNoStep.dims[idx].height - hMin) / (hMax - hMin);
    const s = 2.4 + (4.5 - 2.4) * t;
    const expW = (withBoostNoStep.dims[idx].height / s) * boostMult;
    assert.ok(
      Math.abs(withBoostNoStep.dims[idx].width - expW) < 1e-6,
      `Derived width mismatch at idx ${idx}`
    );
  }
  assert.ok(noBoost.dims[49].height < withBoostNoStep.dims[49].height);

  // Verify monotonic non-decreasing widths as height increases (excluding finale boost #3,#2,#1)
  const byHeightNoBoost = Array.from({ length: noBoost.dims.length }, (_, i) => i).sort(
    (a, b) => noBoost.dims[a].height - noBoost.dims[b].height
  );
  for (let k = 1; k < byHeightNoBoost.length; k++) {
    const prev = noBoost.dims[byHeightNoBoost[k - 1]];
    const cur = noBoost.dims[byHeightNoBoost[k]];
    assert.ok(Math.abs(cur.width - cur.depth) < 1e-6);
    assert.ok(cur.width >= prev.width - 1e-6, `Width decreased as height increased at k=${k}`);
  }

  // Verify square footprint on all pillars
  for (let i = 0; i < plan.dims.length; i++) {
    assert.ok(Math.abs(plan.dims[i].width - plan.dims[i].depth) < 1e-6);
  }

  // Two Rows must NOT normalize per row: same dims regardless of cameraLayout
  const twoRows = computeAllPillarHeightPlan({ ...tech, cameraLayout: 'twoRows' });
  assert.deepEqual(twoRows.dims, plan.dims);

  // Print requested report for #50, #40, #25, #10, #3, #1
  console.log(
    `\n[realDataLook techGiants2026 | Smin=${plan.realDataLookSlendernessMin}, Smax=${plan.realDataLookSlendernessMax}]`
  );
  for (const rank of [50, 40, 25, 10, 3, 1]) {
    const idx = 50 - rank;
    const d = plan.dims[idx];
    console.log(
      `  #${rank} ${tech.items[idx].name}: W=${d.width.toFixed(2)} H=${d.height.toFixed(2)} H/W=${(d.height / d.width).toFixed(2)}`
    );
  }
  assert.ok(maxVal > minVal);
});

test('Real Data Style remains available with Max Height 28 and progressive width/slenderness', () => {
  const plan = computeAllPillarHeightPlan({
    ...PRESETS.mostSpokenLanguages,
    scaleCurve: 'realDataStyle',
    maxPillarHeight: undefined,
  });
  assert.equal(plan.mode, 'realDataStyle');
  assert.equal(plan.maxHeight, 28.0);
  assert.equal(plan.dims.length, 30);

  const smallest = plan.dims[0];
  const mid = plan.dims[15];
  const tallest = plan.dims[plan.dims.length - 1];
  assert.ok(smallest.width < mid.width && mid.width < tallest.width);
  assert.ok(smallest.height < mid.height && mid.height < tallest.height);
  assert.ok(Math.abs(tallest.width / smallest.width - 1.5) < 1e-4);
  assert.ok(Math.abs(tallest.height / tallest.width - 4.2) < 1e-4);
  assert.ok(Math.abs(smallest.height / smallest.width - 2.4) < 1e-4);
  assert.ok(Math.abs(tallest.height - 28.0) < 1e-3);
});

function makeSampleConfig(values: number[], unitSuffix = 'MILLION'): VideoTemplateConfig {
  const base = PRESETS.mostSpokenLanguages;
  return {
    ...base,
    unitSuffix,
    unitPrefix: '$',
    items: values.map((v, idx) => ({
      name: `Item ${idx + 1}`,
      country: 'USA',
      value: v,
      accentColor: '#2563eb',
    })),
  };
}

test('Unit Auto setting detects largest power of 1,000 <= smallest positive value', () => {
  assert.equal(inferDatasetMagnitude('MILLION'), 1e6);
  assert.equal(inferDatasetMagnitude('BILLION'), 1e9);
  assert.equal(inferDatasetMagnitude('TRILLION'), 1e12);
  assert.equal(inferDatasetMagnitude('THOUSAND'), 1e3);

  const cfg = makeSampleConfig([20, 45, 214.6], 'MILLION');
  const unit = resolveUnitSetting(cfg);
  assert.equal(unit.mode, 'auto');
  assert.equal(unit.unitAbsValue, 1_000_000);
  assert.equal(unit.unitLabel, '1 MILLION');

  const billions = makeSampleConfig([1.5, 12, 85], 'BILLION');
  const uBillion = resolveUnitSetting(billions);
  assert.equal(uBillion.unitAbsValue, 1_000_000_000);
  assert.equal(uBillion.unitLabel, '1 BILLION');

  const manualCustom = {
    ...cfg,
    unitMode: 'manual' as const,
    unitPreset: 'custom' as const,
    unitValue: 5_000_000,
    unitLabel: '5M BLOCK',
  };
  const uCustom = resolveUnitSetting(manualCustom);
  assert.equal(uCustom.unitAbsValue, 5_000_000);
  assert.equal(uCustom.unitLabel, '5M BLOCK');
});

test('Real Comparison (volume) is unclamped true scale with AUTO a clamped to [0.12, 0.30] and exact volume check = 1.00', () => {
  const cfg = PRESETS.highestPaidFootballers2026;
  const plan = computeAllPillarHeightPlan(cfg);

  assert.equal(plan.mode, 'realComparison');
  assert.equal(plan.unitCubeSide, 2.0);
  assert.equal(plan.realComparisonFitToRange, false);
  assert.equal(plan.isCompressed, false);
  assert.equal(plan.isTrueScale, true);
  assert.equal(plan.isNotToScale, false);
  assert.equal(plan.showTrueScaleTag, false);
  assert.ok(plan.widthGrowthExponent >= 0.12 - 1e-6 && plan.widthGrowthExponent <= 0.30 + 1e-6);

  for (const row of plan.debugRows) {
    assert.ok(Math.abs(row.width - row.depth) < 1e-6, 'footprint must be square (w == d)');
    assert.ok(
      Math.abs(row.volumeCheck - 1.0) < 1e-6,
      `volume check must equal 1.00 for ${row.name}, got ${row.volumeCheck}`
    );
  }

  // Tech Giants 2026 report (default Real Comparison, neutral multipliers, no clamps)
  const techPlan = computeAllPillarHeightPlan(PRESETS.techGiants2026);
  assert.equal(techPlan.mode, 'realComparison');
  assert.equal(techPlan.isCompressed, false);
  assert.equal(techPlan.isNotToScale, false);
  assert.equal(techPlan.isTrueScale, true);
  assert.equal(techPlan.showTrueScaleTag, false);
  assert.equal(techPlan.heightMultiplier, 1.0);
  assert.equal(techPlan.widthMultiplier, 1.0);
  assert.ok(techPlan.widthGrowthExponent >= 0.12 && techPlan.widthGrowthExponent <= 0.30);
  assert.ok(techPlan.widthGrowthExponent < 0.333, 'AUTO must never land on 0.333');
  assert.ok(techPlan.dims[49].height > techPlan.maxHeight, 'No Max Height clamp in true-scale mode');
  for (const row of techPlan.debugRows) {
    assert.ok(Math.abs(row.volumeCheck - 1.0) < 1e-6);
  }

  // Median pillar H/W matches Slenderness target (3.0) when unclamped a is inside [0.12, 0.30]
  const sortedRows = [...techPlan.debugRows].sort((x, y) => x.ratioR - y.ratioR);
  const midLow = sortedRows[24];
  const midHigh = sortedRows[25];
  const medGeoR = Math.sqrt(midLow.ratioR * midHigh.ratioR);
  const medHW =
    (techPlan.unitCubeSide * Math.pow(medGeoR, 1 - 2 * techPlan.widthGrowthExponent)) /
    (techPlan.unitCubeSide * Math.pow(medGeoR, techPlan.widthGrowthExponent));
  assert.ok(Math.abs(medHW - 3.0) < 1e-4, `Expected median H/W ≈ 3.0, got ${medHW}`);

  // Confirm Exaggeration / Footprint / Max Height Cap do not break true-scale volume
  const techExag = computeAllPillarHeightPlan({
    ...PRESETS.techGiants2026,
    heightExaggeration: 2.0,
    footprintScale: 1.5,
    maxHeightCapEnabled: true,
    maxHeightCap: 20,
  });
  assert.equal(techExag.isNotToScale, false);
  assert.equal(techExag.isCapped.some(Boolean), false);
  assert.ok(Math.abs(techExag.dims[49].height - techPlan.dims[49].height) < 1e-6);
  assert.ok(Math.abs(techExag.dims[49].width - techPlan.dims[49].width) < 1e-6);

  console.log(
    `\n[realComparison techGiants2026 | true scale | s0=${techPlan.unitCubeSide.toFixed(1)} | a=${techPlan.widthGrowthExponent.toFixed(4)} | unit=${techPlan.unit.unitLabel}]`
  );
  for (const rank of [50, 25, 10, 3, 1]) {
    const idx = 50 - rank;
    const row = techPlan.debugRows[idx];
    console.log(
      `  #${rank} ${row.name}: W=${row.width.toFixed(2)} H=${row.height.toFixed(2)} H/W=${(row.height / row.width).toFixed(2)} check=${row.volumeCheck.toFixed(4)}`
    );
  }
});

test('Real Comparison applies minimal power compression ONLY when Fit to range toggle is ON', () => {
  const cfg = makeSampleConfig([1, 50, 50000], 'MILLION');
  cfg.scaleCurve = 'realComparison';
  cfg.unitCubeSide = 2.0;
  cfg.minPillarHeight = 6.0;
  cfg.maxPillarHeight = 40.0;
  cfg.widthGrowthAuto = true;

  // Default OFF: NO compression, NO clamps, exact volume check = 1.00, a in [0.12, 0.30]
  const unclamped = computeAllPillarHeightPlan(cfg);
  assert.equal(unclamped.realComparisonFitToRange, false);
  assert.equal(unclamped.isCompressed, false);
  assert.equal(unclamped.isNotToScale, false);
  assert.equal(unclamped.isTrueScale, true);
  assert.ok(unclamped.widthGrowthExponent >= 0.12 && unclamped.widthGrowthExponent <= 0.30);
  for (const row of unclamped.debugRows) {
    assert.ok(Math.abs(row.volumeCheck - 1.0) < 1e-6);
  }

  // Opt-in ON: compresses to [minH, maxH] and marks not to scale
  const fitted = computeAllPillarHeightPlan({ ...cfg, realComparisonFitToRange: true });
  assert.equal(fitted.realComparisonFitToRange, true);
  assert.equal(fitted.isCompressed, true);
  assert.ok(fitted.compressionExponent > 0 && fitted.compressionExponent < 1.0);
  assert.equal(fitted.isNotToScale, true);
  assert.ok(fitted.tallestHeight <= 40.0 + 1e-2);
  assert.ok(fitted.smallestHeight >= 6.0 - 1e-2);
});

test('Real Comparison manual width growth a=0 keeps equal widths; a=1/3 builds true scaled cubes', () => {
  const cfg0 = makeSampleConfig([8, 27, 64], 'MILLION');
  cfg0.scaleCurve = 'realComparison';
  cfg0.widthGrowthAuto = false;
  cfg0.widthGrowthExponent = 0;
  const p0 = computeAllPillarHeightPlan(cfg0);
  assert.ok(Math.abs(p0.dims[0].width - p0.dims[2].width) < 1e-6);
  assert.ok(Math.abs(p0.dims[2].height / p0.dims[0].height - 8) < 1e-4);

  const cfgCube = { ...cfg0, widthGrowthExponent: 1 / 3 };
  const pCube = computeAllPillarHeightPlan(cfgCube);
  for (const d of pCube.dims) {
    assert.ok(Math.abs(d.width - d.depth) < 1e-5);
    assert.ok(Math.abs(d.width - d.height) < 1e-3);
  }
  assert.ok(Math.abs(pCube.dims[2].height / pCube.dims[0].height - 2) < 1e-3);
});

test('Linear keeps proportional heights within [minH, maxH] and warns when smallest < 3% of tallest', () => {
  const extreme = makeSampleConfig([1, 20, 50, 100]);
  extreme.scaleCurve = 'linear';
  extreme.minPillarHeight = 1.0;
  extreme.maxPillarHeight = 40.0;
  const plan = computeAllPillarHeightPlan(extreme);

  assert.equal(plan.tinySmallestLinearWarning, true);
  assert.equal(plan.isNotToScale, false);
  assert.ok(plan.smallestPctOfTallest < 3);
  assert.ok(Math.abs(plan.dims[3].height / plan.dims[1].height - 5) < 0.05);
  assert.ok(Math.abs(plan.dims[0].width - plan.dims[3].width) < 1e-6);
});

test('Range Stretch maps smallest to Min Height and largest to Max Height linearly', () => {
  const cfg = makeSampleConfig([10, 55, 100]);
  cfg.scaleCurve = 'rangeStretch';
  cfg.minPillarHeight = 6;
  cfg.maxPillarHeight = 36;
  const plan = computeAllPillarHeightPlan(cfg);

  assert.equal(plan.isNotToScale, true);
  assert.ok(Math.abs(plan.dims[0].height - 6) < 1e-4);
  assert.ok(Math.abs(plan.dims[1].height - 21) < 1e-4);
  assert.ok(Math.abs(plan.dims[2].height - 36) < 1e-4);
});

test('Fixed Step steps linearly by fixedStepUnits (0.5 to 6.0)', () => {
  const cfg = makeSampleConfig([5, 500, 501, 90000]);
  cfg.scaleCurve = 'fixedStep';
  cfg.fixedStepUnits = 2.5;
  cfg.minPillarHeight = 6;
  const plan = computeAllPillarHeightPlan(cfg);

  assert.equal(plan.isNotToScale, true);
  assert.ok(Math.abs(plan.dims[1].height - plan.dims[0].height - 2.5) < 1e-5);
  assert.ok(Math.abs(plan.dims[2].height - plan.dims[1].height - 2.5) < 1e-5);
  assert.ok(Math.abs(plan.dims[3].height - plan.dims[2].height - 2.5) < 1e-5);
});

test('Blend interpolates smoothly between Fixed Step (0%) and Real Comparison (100%)', () => {
  const base = makeSampleConfig([10, 30, 120], 'MILLION');
  const pStep = computeAllPillarHeightPlan({ ...base, scaleCurve: 'blend', blendPercent: 0, fixedStepUnits: 2.0 });
  const pMid = computeAllPillarHeightPlan({ ...base, scaleCurve: 'blend', blendPercent: 50, fixedStepUnits: 2.0 });
  const pReal = computeAllPillarHeightPlan({ ...base, scaleCurve: 'blend', blendPercent: 100, fixedStepUnits: 2.0 });

  for (let i = 0; i < 3; i++) {
    const expectedMid = (pStep.dims[i].height + pReal.dims[i].height) * 0.5;
    assert.ok(Math.abs(pMid.dims[i].height - expectedMid) < 1e-4);
  }
});

test('Square Root, Log, and Power Curve compress values monotonically', () => {
  const base = makeSampleConfig([10, 100, 1000, 10000]);
  const pSqrt = computeAllPillarHeightPlan({ ...base, scaleCurve: 'sqrt' });
  const pLog = computeAllPillarHeightPlan({ ...base, scaleCurve: 'log' });
  const pLow = computeAllPillarHeightPlan({ ...base, scaleCurve: 'power', powerExponent: 0.3 });
  const pHigh = computeAllPillarHeightPlan({ ...base, scaleCurve: 'power', powerExponent: 0.95 });

  assert.ok(pSqrt.dims[0].height < pSqrt.dims[1].height && pSqrt.dims[1].height < pSqrt.dims[3].height);
  const d01 = pLog.dims[1].height - pLog.dims[0].height;
  const d12 = pLog.dims[2].height - pLog.dims[1].height;
  assert.ok(Math.abs(d01 - d12) < 1e-4);
  assert.ok(pLow.dims[1].height > pHigh.dims[1].height);
});

test('Common controls: Height Exaggeration, Footprint Scale, cube count badge, step delta tag, validation warnings', () => {
  const base = makeSampleConfig([20, 21.2, 26.5], 'MILLION');
  base.scaleCurve = 'realComparison';
  base.realComparisonFitToRange = true;
  const p1 = computeAllPillarHeightPlan(base);
  const pFoot = computeAllPillarHeightPlan({ ...base, footprintScale: 1.5 });
  const pExag = computeAllPillarHeightPlan({ ...base, heightExaggeration: 1.8 });

  assert.ok(Math.abs(pFoot.dims[0].width / p1.dims[0].width - 1.5) < 1e-4);
  assert.ok(Math.abs(pFoot.dims[0].depth / p1.dims[0].depth - 1.5) < 1e-4);
  const span1 = p1.dims[2].height - p1.dims[0].height;
  const spanExag = pExag.dims[2].height - pExag.dims[0].height;
  assert.ok(Math.abs(spanExag / span1 - 1.8) < 1e-4);

  assert.equal(formatCubeCountBadge(21), '= 21 cubes');
  assert.equal(formatCubeCountBadge(1), '= 1 cube');
  assert.equal(formatStepDeltaTag(5.3, '$', 'MILLION'), '+$5.3M');
  assert.equal(p1.stepDeltaLabels[2], '+$5.3M');

  // Adjacent pair with >= 3% value diff but flat heights triggers validation warning
  const flatStep = makeSampleConfig([100, 108, 120], 'MILLION');
  flatStep.scaleCurve = 'fixedStep';
  flatStep.fixedStepUnits = 0.5;
  flatStep.minPillarHeight = 20;
  const pFlat = computeAllPillarHeightPlan(flatStep);
  assert.ok(pFlat.validationWarnings.length >= 1);
  assert.ok(pFlat.validationWarnings[0].valueDiffPct >= 3.0);
  assert.ok(pFlat.validationWarnings[0].heightDiffPct < 6.0);
});

test('Manual mode uses per-pillar manualHeightPct and Max height cap triggers broken pillar flag', () => {
  const cfg = makeSampleConfig([10, 50, 100]);
  cfg.scaleCurve = 'manual';
  cfg.maxPillarHeight = 28;
  cfg.items = cfg.items.map((it, i) => ({
    ...it,
    manualHeightPct: i === 0 ? 25 : i === 1 ? 50 : 100,
  }));
  const uncapped = computeAllPillarHeightPlan(cfg);
  assert.ok(Math.abs(uncapped.dims[1].height / uncapped.dims[0].height - 2) < 1e-4);
  assert.ok(Math.abs(uncapped.dims[2].height / uncapped.dims[1].height - 2) < 1e-4);

  const capped = computeAllPillarHeightPlan({
    ...cfg,
    maxHeightCapEnabled: true,
    maxHeightCap: 14,
  });
  assert.equal(capped.isCapped[0], false);
  assert.equal(capped.isCapped[2], true);
  assert.equal(capped.dims[2].height, 14);
  assert.equal(capped.isNotToScale, true);
});

test('Height and width multipliers scale differences from smallest-value pillar across modes without clamping', () => {
  assert.equal(DEFAULT_HEIGHT_MULTIPLIER, 1.0);
  assert.equal(DEFAULT_WIDTH_MULTIPLIER, 1.0);

  // 1. Exact formula on realDataLook (with visible step off):
  //    Height multiplier scales heights from smallest pillar; derived widths grow with the new heights.
  //    Width multiplier scales derived widths from smallest pillar (before Finale boost on #3,#2,#1).
  const tech = { ...PRESETS.techGiants2026, scaleCurve: 'realDataLook' as const };
  const p1NoStep = computeAllPillarHeightPlan({
    ...tech,
    realDataLookVisibleStepFactor: 0,
    realDataLookFinaleBoostPct: 0,
    heightMultiplier: 1,
    widthMultiplier: 1,
  });
  const p3HNoStep = computeAllPillarHeightPlan({
    ...tech,
    realDataLookVisibleStepFactor: 0,
    realDataLookFinaleBoostPct: 0,
    heightMultiplier: 3,
    widthMultiplier: 1,
  });
  const p2WNoStep = computeAllPillarHeightPlan({
    ...tech,
    realDataLookVisibleStepFactor: 0,
    realDataLookFinaleBoostPct: 0,
    heightMultiplier: 1,
    widthMultiplier: 2,
  });
  const anchorH = p1NoStep.dims[0].height;
  const anchorW = p1NoStep.dims[0].width;
  assert.ok(Math.abs(p3HNoStep.dims[0].height - anchorH) < 1e-6, 'Smallest pillar height unchanged');
  assert.ok(Math.abs(p2WNoStep.dims[0].width - anchorW) < 1e-6, 'Smallest pillar width unchanged');
  for (let i = 0; i < tech.items.length; i++) {
    const expH = anchorH + 3 * (p1NoStep.dims[i].height - anchorH);
    const expW = anchorW + 2 * (p1NoStep.dims[i].width - anchorW);
    assert.ok(Math.abs(p3HNoStep.dims[i].height - expH) < 1e-5, `Height mismatch at idx ${i}`);
    assert.ok(Math.abs(p2WNoStep.dims[i].width - expW) < 1e-5, `Width mismatch at idx ${i}`);
    assert.ok(Math.abs(p2WNoStep.dims[i].depth - expW) < 1e-5, `Square footprint required at idx ${i}`);
    // At heightMultiplier=3, derived width must grow with height (never thin needles)
    if (i > 0) {
      assert.ok(p3HNoStep.dims[i].width > p1NoStep.dims[i].width, `Derived width must grow at idx ${i}`);
    }
    assert.ok(
      p3HNoStep.dims[i].height / p3HNoStep.dims[i].width <= p3HNoStep.realDataLookSlendernessMax + 1e-4,
      `H/W must stay <= Max H/W at idx ${i}`
    );
  }

  // 2. Works on Linear mode, skips maxHeightCap, sets isNotToScale, enforces square footprint on widthMultiplier
  const linCfg = makeSampleConfig([10, 30, 100]);
  linCfg.scaleCurve = 'linear';
  linCfg.minPillarHeight = 2;
  linCfg.maxPillarHeight = 20;
  linCfg.maxHeightCapEnabled = true;
  linCfg.maxHeightCap = 15;
  const lin1 = computeAllPillarHeightPlan({ ...linCfg, maxHeightCapEnabled: false });
  const lin3 = computeAllPillarHeightPlan({ ...linCfg, heightMultiplier: 3.0, widthMultiplier: 1.5 });
  assert.equal(lin3.isNotToScale, true);
  assert.equal(lin3.isCapped.some(Boolean), false, 'Max height cap must not clamp multiplied heights');
  assert.ok(Math.abs(lin3.dims[0].height - lin1.dims[0].height) < 1e-6);
  assert.ok(
    Math.abs(
      lin3.dims[2].height - (lin1.dims[0].height + 3 * (lin1.dims[2].height - lin1.dims[0].height))
    ) < 1e-5
  );
  assert.ok(Math.abs(lin3.dims[2].width - lin3.dims[2].depth) < 1e-6, 'Width multiplier keeps square footprint');
  assert.ok(lin3.heightRatio > lin1.heightRatio, 'Tallest / Smallest readout must update');

  // 3. No feedback loop: Visible step uses initial value-based widths, NOT post-widthMultiplier widths
  const stepTest = makeSampleConfig([100, 100.01, 200]);
  stepTest.scaleCurve = 'realDataLook';
  stepTest.realDataLookVisibleStepFactor = 0.2;
  const stepW1 = computeAllPillarHeightPlan({
    ...stepTest,
    heightMultiplier: 1,
    widthMultiplier: 1,
  });
  const stepW4 = computeAllPillarHeightPlan({
    ...stepTest,
    heightMultiplier: 1,
    widthMultiplier: 4,
  });
  assert.ok(
    Math.abs(stepW4.dims[1].height - stepW1.dims[1].height) < 1e-6,
    'Width multiplier must NOT feed back into Visible step height'
  );

  // 4. Config validation clamps heightMultiplier [1, 10] and widthMultiplier [1, 5]
  const clampedHigh = validateTemplateConfig({
    ...tech,
    heightMultiplier: 25,
    widthMultiplier: 12,
  });
  assert.equal(clampedHigh.ok, true);
  if (clampedHigh.ok) {
    assert.equal(clampedHigh.data.heightMultiplier, 10);
    assert.equal(clampedHigh.data.widthMultiplier, 5);
  }
  const clampedLow = validateTemplateConfig({
    ...tech,
    heightMultiplier: 0.2,
    widthMultiplier: 0.5,
  });
  assert.equal(clampedLow.ok, true);
  if (clampedLow.ok) {
    assert.equal(clampedLow.data.heightMultiplier, 1);
    assert.equal(clampedLow.data.widthMultiplier, 1);
  }

  // 5. Tech Giants 2026 at 1x vs 3x: derived widths keep H/W <= Max H/W so warning stays OFF
  const p1 = computeAllPillarHeightPlan({ ...tech, heightMultiplier: 1, widthMultiplier: 1 });
  const p3 = computeAllPillarHeightPlan({ ...tech, heightMultiplier: 3, widthMultiplier: 1 });
  assert.equal(p1.slenderTallestWarning, false);
  assert.equal(p3.slenderTallestWarning, false, 'Derived widths prevent thin needles at 3.0x H');
  assert.ok(
    p3.tallestSlenderness <= p3.realDataLookSlendernessMax + 1e-4,
    `Expected H/W <= ${p3.realDataLookSlendernessMax}, got ${p3.tallestSlenderness}`
  );
  assert.ok(Math.abs(p3.dims[0].height - p1.dims[0].height) < 1e-6, 'Smallest pillar stays put at 3x');
  assert.ok(p3.heightRatio > p1.heightRatio);

  console.log('\n[techGiants2026 heightMultiplier 1x vs 3x (widthMultiplier=1x)]');
  console.log(
    `  1x: #50=${p1.dims[0].height.toFixed(2)}u (W=${p1.dims[0].width.toFixed(2)}), #1=${p1.dims[49].height.toFixed(2)}u (W=${p1.dims[49].width.toFixed(2)}) | H/W(#1)=${p1.tallestSlenderness.toFixed(2)} | ratio=${p1.heightRatio.toFixed(2)}x | warn=${p1.slenderTallestWarning}`
  );
  console.log(
    `  3x: #50=${p3.dims[0].height.toFixed(2)}u (W=${p3.dims[0].width.toFixed(2)}), #1=${p3.dims[49].height.toFixed(2)}u (W=${p3.dims[49].width.toFixed(2)}) | H/W(#1)=${p3.tallestSlenderness.toFixed(2)} | ratio=${p3.heightRatio.toFixed(2)}x | warn=${p3.slenderTallestWarning}`
  );
});
