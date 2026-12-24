import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../data/presets';
import type { VideoTemplateConfig } from '../types/template';
import {
  computeAllPillarHeightPlan,
  formatCubeCountBadge,
  formatStepDeltaTag,
  inferDatasetMagnitude,
  resolveUnitSetting,
} from './heightModes';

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

test('Real Comparison (volume) satisfies exact volume h*w^2/(s0^3*r) = 1.00 and square footprint', () => {
  const cfg = PRESETS.highestPaidFootballers2026;
  const plan = computeAllPillarHeightPlan(cfg);

  assert.equal(plan.mode, 'realComparison');
  assert.equal(plan.unitCubeSide, 2.0);
  assert.equal(plan.isCompressed, false);
  assert.equal(plan.isNotToScale, false);
  assert.ok(plan.widthGrowthExponent >= 0 && plan.widthGrowthExponent <= 1 / 3 + 1e-6);
  assert.ok(plan.tallestHeight <= plan.maxHeight + 1e-3);
  assert.ok(plan.smallestHeight >= plan.minHeight - 1e-3);

  for (const row of plan.debugRows) {
    assert.ok(Math.abs(row.width - row.depth) < 1e-6, 'footprint must be square (w == d)');
    assert.ok(
      Math.abs(row.volumeCheck - 1.0) < 1e-4,
      `volume check must equal 1.00 for ${row.name}, got ${row.volumeCheck}`
    );
  }
});

test('Real Comparison applies minimal power compression when exact volume cannot fit [minH, maxH]', () => {
  const cfg = makeSampleConfig([1, 50, 50000], 'MILLION');
  cfg.scaleCurve = 'realComparison';
  cfg.unitCubeSide = 2.0;
  cfg.minPillarHeight = 6.0;
  cfg.maxPillarHeight = 40.0;
  cfg.widthGrowthAuto = true;
  const plan = computeAllPillarHeightPlan(cfg);

  assert.equal(plan.isCompressed, true);
  assert.ok(plan.compressionExponent > 0 && plan.compressionExponent < 1.0);
  assert.equal(plan.isNotToScale, true);
  assert.ok(plan.tallestHeight <= 40.0 + 1e-2);
  assert.ok(plan.smallestHeight >= 6.0 - 1e-2);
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
