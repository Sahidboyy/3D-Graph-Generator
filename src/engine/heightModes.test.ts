import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../data/presets';
import type { VideoTemplateConfig } from '../types/template';
import { computeAllPillarHeightPlan } from './heightModes';

function makeSampleConfig(values: number[]): VideoTemplateConfig {
  const base = PRESETS.mostSpokenLanguages;
  return {
    ...base,
    items: values.map((v, idx) => ({
      name: `Item ${idx + 1}`,
      country: 'USA',
      value: v,
      accentColor: '#2563eb',
    })),
  };
}

test('True Scale (Linear) keeps proportional heights and warns when smallest < 3% of tallest', () => {
  const extreme = makeSampleConfig([1, 20, 50, 100]);
  extreme.scaleCurve = 'linear';
  const plan = computeAllPillarHeightPlan(extreme);

  assert.equal(plan.tinySmallestLinearWarning, true);
  assert.equal(plan.isNotToScale, false);
  assert.ok(plan.smallestPctOfTallest < 3);
  const h20 = plan.dims[1].height;
  const h100 = plan.dims[3].height;
  assert.ok(Math.abs(h100 / h20 - 5) < 0.05);
});

test('Power Curve respects exponent slider (0.3 to 1.0) and marks isNotToScale', () => {
  const cfgLow = makeSampleConfig([10, 50, 200, 1000]);
  cfgLow.scaleCurve = 'power';
  cfgLow.powerExponent = 0.3;

  const cfgHigh = { ...cfgLow, powerExponent: 0.95 };
  const pLow = computeAllPillarHeightPlan(cfgLow);
  const pHigh = computeAllPillarHeightPlan(cfgHigh);

  assert.equal(pLow.isNotToScale, true);
  assert.ok(pLow.dims[1].height > pHigh.dims[1].height);
});

test('Logarithmic mode compresses multi-order magnitude datasets smoothly', () => {
  const cfg = makeSampleConfig([10, 100, 1000, 10000]);
  cfg.scaleCurve = 'log';
  const plan = computeAllPillarHeightPlan(cfg);

  assert.equal(plan.isNotToScale, true);
  const d01 = plan.dims[1].height - plan.dims[0].height;
  const d12 = plan.dims[2].height - plan.dims[1].height;
  const d23 = plan.dims[3].height - plan.dims[2].height;
  assert.ok(Math.abs(d01 - d12) < 1e-4 && Math.abs(d12 - d23) < 1e-4);
});

test('Fixed Step Ladder steps linearly by fixedStepUnits regardless of raw values', () => {
  const cfg = makeSampleConfig([5, 500, 501, 90000]);
  cfg.scaleCurve = 'fixedStep';
  cfg.fixedStepUnits = 1.5;
  const plan = computeAllPillarHeightPlan(cfg);

  assert.equal(plan.isNotToScale, true);
  assert.ok(Math.abs(plan.dims[1].height - plan.dims[0].height - 1.5) < 1e-5);
  assert.ok(Math.abs(plan.dims[2].height - plan.dims[1].height - 1.5) < 1e-5);
  assert.ok(Math.abs(plan.dims[3].height - plan.dims[2].height - 1.5) < 1e-5);
});

test('Multiplier Steps scales each rank step by N', () => {
  const cfg = makeSampleConfig([10, 20, 30, 40]);
  cfg.scaleCurve = 'multiplier';
  cfg.multiplierFactor = 1.5;
  const plan = computeAllPillarHeightPlan(cfg);

  assert.equal(plan.isNotToScale, true);
  assert.ok(Math.abs(plan.dims[1].height / plan.dims[0].height - 1.5) < 1e-4);
  assert.ok(Math.abs(plan.dims[2].height / plan.dims[1].height - 1.5) < 1e-4);
  assert.ok(Math.abs(plan.dims[3].height / plan.dims[2].height - 1.5) < 1e-4);
});

test('Real Ratio Labels stays True Scale and formats relative labels per pillar', () => {
  const cfg = makeSampleConfig([10, 23, 100]);
  cfg.scaleCurve = 'realRatio';
  const plan = computeAllPillarHeightPlan(cfg);

  assert.equal(plan.isNotToScale, false);
  assert.equal(plan.showRatioLabels, true);
  assert.match(plan.ratioLabels[0], /10x smaller than #1/);
  assert.match(plan.ratioLabels[1], /2\.3x the previous/);
  assert.match(plan.ratioLabels[2], /4\.3x the previous/);
});

test('Manual mode uses per-pillar manualHeightPct and Max height cap triggers broken pillar flag', () => {
  const cfg = makeSampleConfig([10, 50, 100]);
  cfg.scaleCurve = 'manual';
  cfg.items = cfg.items.map((it, i) => ({
    ...it,
    manualHeightPct: i === 0 ? 25 : i === 1 ? 50 : 100,
  }));
  const uncapped = computeAllPillarHeightPlan(cfg);
  assert.ok(Math.abs(uncapped.dims[1].height / uncapped.dims[0].height - 2) < 1e-4);
  assert.ok(Math.abs(uncapped.dims[2].height / uncapped.dims[1].height - 2) < 1e-4);

  const cappedCfg: VideoTemplateConfig = {
    ...cfg,
    maxHeightCapEnabled: true,
    maxHeightCap: 14,
  };
  const capped = computeAllPillarHeightPlan(cappedCfg);
  assert.equal(capped.isCapped[0], false);
  assert.equal(capped.isCapped[2], true);
  assert.equal(capped.dims[2].height, 14);
  assert.equal(capped.isNotToScale, true);
});
