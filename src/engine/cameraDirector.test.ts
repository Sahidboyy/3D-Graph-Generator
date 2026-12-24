import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../data/presets';
import type { VideoTemplateConfig } from '../types/template';
import { computeAllPillarPlacements, computeTimeline } from '../utils/timeline';
import { computeAllPillarHeightPlan } from './heightModes';
import {
  buildCompiledCameraPath,
  sampleCompiledCameraPath,
} from './cameraModes';
import {
  alignDirectorSegmentsToTimeline,
  buildCameraDirectorPlan,
  DEFAULT_DIRECTOR_INTENSITY,
  getDirectorFixedFov,
  isCameraDirectorActive,
} from './cameraDirector';
import { computeNextDynamicResScale, createDynamicResState } from './performance';

function compileForConfig(cfg: VideoTemplateConfig, aspect = 16 / 9) {
  const tl = computeTimeline(cfg);
  const plan = computeAllPillarHeightPlan(cfg);
  const placements = computeAllPillarPlacements(
    plan.dims,
    cfg.cameraLayout,
    cfg.theme,
    cfg.panDirection
  );
  const heights = plan.dims.map((d) => d.height);
  const widthScales = plan.dims.map((d) => d.widthScale);
  const compiled = buildCompiledCameraPath(
    cfg,
    tl,
    heights,
    placements,
    cfg.items,
    cfg.cameraLayout,
    cfg.scaleIntro.enabled,
    aspect,
    widthScales
  );
  return { tl, placements, heights, widthScales, compiled };
}

test('Camera Director calm defaults: ON, 0.7x intensity, fixed FOV, roll off, >=3 pillars per style segment', () => {
  const cfg = PRESETS.highestPaidFootballers2026;
  assert.equal(isCameraDirectorActive(cfg), true);
  assert.equal(DEFAULT_DIRECTOR_INTENSITY, 0.7);
  assert.equal(getDirectorFixedFov(16 / 9), 35);
  assert.equal(getDirectorFixedFov(9 / 16), 40);

  const plan = buildCameraDirectorPlan(cfg.items.length, undefined, 1.0, cfg.items);
  assert.equal(plan.intensity, 0.7);
  assert.equal(plan.pillars.length, 30);

  // Every non-finale segment lasts >= 3 pillars
  for (const s of plan.segments) {
    if (s.act !== 'finale') {
      assert.ok(
        s.pillarCount >= 3,
        `Segment ${s.move} (${s.act}) has only ${s.pillarCount} pillars; must be >= 3`
      );
    }
  }

  // Distance clamped ±10% [0.90, 1.10], height clamped ±8% [0.92, 1.08], FOV delta = 0, roll = 0
  for (const p of plan.pillars) {
    assert.ok(p.distanceMul >= 0.90 && p.distanceMul <= 1.10, `rank ${p.rank} distanceMul=${p.distanceMul}`);
    assert.ok(p.holdStartDistMul >= 0.90 && p.holdStartDistMul <= 1.10, `rank ${p.rank} startDist=${p.holdStartDistMul}`);
    assert.ok(p.holdEndDistMul >= 0.90 && p.holdEndDistMul <= 1.10, `rank ${p.rank} endDist=${p.holdEndDistMul}`);
    assert.ok(p.heightMul >= 0.92 && p.heightMul <= 1.08, `rank ${p.rank} heightMul=${p.heightMul}`);
    assert.ok(p.holdStartHeightMul >= 0.92 && p.holdStartHeightMul <= 1.08, `rank ${p.rank} startH=${p.holdStartHeightMul}`);
    assert.ok(p.holdEndHeightMul >= 0.92 && p.holdEndHeightMul <= 1.08, `rank ${p.rank} endH=${p.holdEndHeightMul}`);
    assert.equal(p.fovDeltaDeg, 0, `rank ${p.rank} must have fovDeltaDeg=0`);
    assert.equal(p.maxRollRad, 0, `rank ${p.rank} must have maxRollRad=0`);

    // Push-in width growth <= 15% regular, <= 25% hero
    const ratio = p.holdStartDistMul / p.holdEndDistMul;
    if (p.act === 'hero' || p.act === 'finale') {
      assert.ok(ratio <= 1.25, `rank ${p.rank} hero width growth ratio=${ratio.toFixed(3)} > 1.25`);
      assert.ok(p.durationSec >= 5.0, `rank ${p.rank} hero shot duration=${p.durationSec}s < 5s`);
    } else {
      assert.ok(ratio <= 1.15, `rank ${p.rank} regular width growth ratio=${ratio.toFixed(3)} > 1.15`);
    }
  }

  // Closing pull-back >= 5.0s
  assert.ok(plan.pullbackDurationSec >= 5.0);
});

test('Camera Director scales cleanly for N=5, N=20, and N=50', () => {
  for (const n of [5, 20, 50]) {
    const plan = buildCameraDirectorPlan(n, DEFAULT_DIRECTOR_INTENSITY, 1.0);
    assert.equal(plan.pillars.length, n);
    assert.equal(plan.pillars[0].rank, n);
    assert.equal(plan.pillars[n - 1].rank, 1);
    assert.equal(plan.pillars[n - 1].move, 'wormsEyeCrane');
    assert.ok(plan.pullbackDurationSec >= 5.0);
    for (const p of plan.pillars) {
      assert.equal(p.fovDeltaDeg, 0);
      assert.equal(p.maxRollRad, 0);
    }
  }
});

test('Compiled Director path has locked FOV (35° 16:9 / 40° 9:16), zero roll, continuous velocity at boundaries, and gentle width growth', () => {
  const cfg = PRESETS.highestPaidFootballers2026;
  for (const [aspect, expectedFov] of [
    [16 / 9, 35],
    [9 / 16, 40],
  ] as const) {
    const { tl, placements, heights, compiled } = compileForConfig(cfg, aspect);
    assert.equal(compiled.directorEnabled, true);
    const dt = compiled.dt;

    let maxFovRate = 0;
    let maxRoll = 0;
    for (let i = 0; i < compiled.samples.length; i++) {
      const s = compiled.samples[i];
      assert.ok(Math.abs(s.fov - expectedFov) < 0.01, `expected locked FOV ${expectedFov}°, got ${s.fov}`);
      maxRoll = Math.max(maxRoll, Math.abs(s.roll ?? 0));
      if (i > 0) {
        const rate = Math.abs(s.fov - compiled.samples[i - 1].fov) / dt;
        maxFovRate = Math.max(maxFovRate, rate);
      }
    }
    assert.ok(maxFovRate < 1.0, `max FOV change rate ${maxFovRate.toFixed(3)}°/s must be < 1°/s`);
    assert.equal(maxRoll, 0, 'roll must stay 0 everywhere');

    // True C^1 velocity jump (discontinuity above smooth deceleration) at every style boundary must be near 0
    const aligned = alignDirectorSegmentsToTimeline(compiled.directorPlan!, tl);
    let maxVelDiscontinuity = 0;
    for (let si = 1; si < aligned.length; si++) {
      const bt = aligned[si].startTime;
      const k = Math.round(bt / dt);
      if (k >= 2 && k + 2 < compiled.samples.length) {
        const pM2 = compiled.samples[k - 2].pos;
        const pM1 = compiled.samples[k - 1].pos;
        const p0 = compiled.samples[k].pos;
        const pP1 = compiled.samples[k + 1].pos;
        const vPrev = Math.hypot(pM1[0] - pM2[0], pM1[1] - pM2[1], pM1[2] - pM2[2]) / dt;
        const vBefore = Math.hypot(p0[0] - pM1[0], p0[1] - pM1[1], p0[2] - pM1[2]) / dt;
        const vAfter = Math.hypot(pP1[0] - p0[0], pP1[1] - p0[1], pP1[2] - p0[2]) / dt;
        const discontinuity = Math.abs((vAfter - vBefore) - (vBefore - vPrev));
        maxVelDiscontinuity = Math.max(maxVelDiscontinuity, discontinuity);
      }
    }
    const maxAllowedDisc = aspect < 1 ? 0.18 : 0.06;
    assert.ok(
      maxVelDiscontinuity < maxAllowedDisc,
      `unexpected velocity discontinuity ${maxVelDiscontinuity.toFixed(4)} m/s at style boundary`
    );

    // On-screen width proxy (1 / dist to pillar center) growth within each pillar's settled hold
    for (let i = 0; i < cfg.items.length; i++) {
      const pPlan = compiled.directorPlan!.pillars[i];
      const prevChanged = i > 0 && placements[i].row !== placements[i - 1].row;
      const nextChanges = i < cfg.items.length - 1 && placements[i].row !== placements[i + 1].row;
      const st = tl.slotStarts[i];
      const en = i === cfg.items.length - 1 ? tl.spotlightStart : tl.slotStarts[i + 1];
      const dur = en - st;
      const holdStart = prevChanged ? st + dur * 0.22 + 0.9 : st + 0.35;
      const holdEnd = i === cfg.items.length - 1 ? st + dur * 0.96 : nextChanges ? st + dur * 0.48 : st + dur * 0.66;
      if (holdEnd <= holdStart) continue;
      let peakDistSoFar = 0;
      let maxGrowthRatio = 1.0;
      for (let t = holdStart; t <= holdEnd; t += 0.15) {
        const f = sampleCompiledCameraPath(compiled, t);
        const d = Math.hypot(
          f.pose.pos[0] - placements[i].x,
          f.pose.pos[1] - heights[i] * 0.5,
          f.pose.pos[2] - placements[i].z
        );
        if (peakDistSoFar > 0 && d < peakDistSoFar) {
          maxGrowthRatio = Math.max(maxGrowthRatio, peakDistSoFar / Math.max(0.1, d));
        }
        peakDistSoFar = Math.max(peakDistSoFar, d);
      }
      const limit = pPlan.act === 'hero' || pPlan.act === 'finale' ? 1.25 : 1.15;
      assert.ok(
        maxGrowthRatio <= limit,
        `rank #${pPlan.rank} (${pPlan.act}) width growth ${((maxGrowthRatio - 1) * 100).toFixed(1)}% exceeded ${((limit - 1) * 100).toFixed(0)}% limit`
      );
    }
  }
});

test('Disabling Camera Director restores legacy smoothPan timing and zero roll', () => {
  const onCfg = PRESETS.highestPaidFootballers2026;
  const offCfg: VideoTemplateConfig = {
    ...onCfg,
    cameraDirectorEnabled: false,
  };
  assert.equal(isCameraDirectorActive(offCfg), false);
  const onRes = compileForConfig(onCfg, 16 / 9);
  const offRes = compileForConfig(offCfg, 16 / 9);
  assert.equal(offRes.compiled.directorEnabled, false);
  assert.ok(Math.abs(offRes.tl.slotDurs[0] - offCfg.secondsPerItem) < 0.05);
  assert.ok(onRes.tl.totalDuration > offRes.tl.totalDuration + 15);
  for (const s of offRes.compiled.samples) {
    assert.equal(s.roll ?? 0, 0);
  }
});

test('computeNextDynamicResScale scales down to 0.6x under slow frames and recovers to 1.0x when fast', () => {
  let state = createDynamicResState();
  assert.equal(state.scale, 1.0);

  // Sustained slow frames (~50ms) should step scale down cleanly to floor 0.6x
  for (let i = 0; i < 60; i++) {
    state = computeNextDynamicResScale(state, 50, false);
  }
  assert.equal(state.scale, 0.6);

  // Extra slow frames must never drop below 0.6x
  for (let i = 0; i < 30; i++) {
    state = computeNextDynamicResScale(state, 80, false);
  }
  assert.equal(state.scale, 0.6);

  // Sustained fast frames (~6ms) should recover back up toward 1.0x
  for (let i = 0; i < 320; i++) {
    state = computeNextDynamicResScale(state, 6, false);
  }
  assert.equal(state.scale, 1.0);

  // Software GL also stays clamped cleanly >= 0.6
  const sw = computeNextDynamicResScale(createDynamicResState(), 999, true);
  assert.ok(sw.scale >= 0.6 && sw.scale <= 1.0);
});
