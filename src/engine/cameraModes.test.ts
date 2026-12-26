import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../data/presets';
import type { CameraStyleId, VideoTemplateConfig } from '../types/template';
import {
  applyCameraControlOverride,
  buildPlacementOptionsFromConfig,
  computeAllPillarPlacements,
  computeAllPillarsOverviewPose,
  computeTimeline,
} from '../utils/timeline';
import { computeAllPillarHeightPlan } from './heightModes';
import {
  buildCompiledCameraPath,
  CAMERA_STYLES,
  checkPillarInSafeMargin,
  computePillarVisualBox,
  ensureSafePillarFraming,
  generateKeyframesFromStyle,
  getCameraCapabilities,
  measurePosePillarNdcExtents,
  resolveCameraSettings,
  sampleCompiledCameraPath,
} from './cameraModes';

test('All 10 Camera Movement Styles are defined uniquely', () => {
  assert.equal(CAMERA_STYLES.length, 10);
  const ids = new Set(CAMERA_STYLES.map((c) => c.id));
  assert.equal(ids.size, 10);
});

test('getCameraCapabilities disables dollyZoom in 9:16 and shared controls in manualKeyframes / Manual Lock', () => {
  const portrait = getCameraCapabilities('dollyZoom', '9:16', 'auto');
  assert.ok(portrait.styleDisabledReason.dollyZoom);
  assert.equal(portrait.effectiveStyle, 'smoothPan');

  const landscape = getCameraCapabilities('dollyZoom', '16:9', 'auto');
  assert.equal(landscape.styleDisabledReason.dollyZoom, undefined);
  assert.equal(landscape.effectiveStyle, 'dollyZoom');

  const kfCaps = getCameraCapabilities('manualKeyframes', '16:9', 'auto');
  assert.ok(kfCaps.sharedControlsDisabledReason);

  const lockCaps = getCameraCapabilities('smoothPan', '16:9', 'manual');
  assert.ok(lockCaps.sharedControlsDisabledReason);
});

function buildFixtureForPreset(presetCfg: VideoTemplateConfig, style: CameraStyleId, aspect: number) {
  const cfg: VideoTemplateConfig = {
    ...presetCfg,
    cameraDirectorEnabled: false,
    cameraStyle: style,
    ...(style === 'manualKeyframes'
      ? { cameraKeyframes: generateKeyframesFromStyle(presetCfg, 'smoothPan', aspect) }
      : {}),
  };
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
  return { cfg, tl, placements, heights, widthScales, compiled };
}

for (const dataset of [
  { name: '20 Countries (populousCountries)', preset: PRESETS.populousCountries },
  { name: 'Top 50 Mobile Games (topMobileGames2026)', preset: PRESETS.topMobileGames2026 },
]) {
  test(`All 10 styles @ 60fps on ${dataset.name}: zero NaN, smooth motion, 5% safe margin`, () => {
    for (const aspectInfo of [
      { label: '16:9', aspect: 16 / 9 },
      { label: '9:16', aspect: 9 / 16 },
    ]) {
      for (const styleDef of CAMERA_STYLES) {
        if (aspectInfo.label === '9:16' && styleDef.id === 'dollyZoom') continue;
        const { cfg, tl, placements, heights, widthScales, compiled } = buildFixtureForPreset(
          dataset.preset,
          styleDef.id,
          aspectInfo.aspect
        );

        assert.ok(compiled.samples.length > 60, `${styleDef.id} should have 60fps samples`);

        let maxJump = 0;
        let prev = compiled.samples[0];
        for (let k = 0; k < compiled.samples.length; k++) {
          const s = compiled.samples[k];
          for (let axis = 0; axis < 3; axis++) {
            assert.ok(
              Number.isFinite(s.pos[axis]) && Number.isFinite(s.look[axis]),
              `NaN/Infinity at ${dataset.name} ${aspectInfo.label} ${styleDef.id} frame ${k}`
            );
          }
          assert.ok(Number.isFinite(s.fov) && s.fov >= 20 && s.fov <= 80);
          assert.ok(Number.isFinite(s.speed));

          if (k > 0) {
            const jump = Math.hypot(
              s.pos[0] - prev.pos[0],
              s.pos[1] - prev.pos[1],
              s.pos[2] - prev.pos[2]
            );
            maxJump = Math.max(maxJump, jump);
          }
          prev = s;
        }

        // No single-frame teleportation on continuous spline or bounded 0.4s cross-moves
        assert.ok(
          maxJump < 3.5,
          `Unexpected frame jump (${maxJump.toFixed(2)}m) in ${dataset.name} ${aspectInfo.label} ${styleDef.id}`
        );

        // SmoothPan & continuous tracking styles must have smooth speed changes
        if (styleDef.id !== 'cinematicCuts' && styleDef.id !== 'staticWide') {
          assert.ok(
            compiled.maxConsecutiveSpeedDelta < 12,
            `Excessive consecutive-frame speed delta (${compiled.maxConsecutiveSpeedDelta.toFixed(2)} m/s) in ${dataset.name} ${aspectInfo.label} ${styleDef.id}`
          );
        }

        if (styleDef.id === 'cinematicCuts') {
          assert.ok(
            compiled.cutsPerMinute < 8.0,
            `cinematicCuts exceeded 8 cuts/min (${compiled.cutsPerMinute.toFixed(2)}) on ${dataset.name}`
          );
        }

        // Verify 5% safe margin framing across focused pillars (sampled mid-reveal where active count-up finishes)
        if (styleDef.id !== 'manualKeyframes') {
          const checkIndices = [
            0,
            Math.floor(cfg.items.length / 2),
            cfg.items.length - 3,
            cfg.items.length - 2,
            cfg.items.length - 1,
          ];
          for (const idx of checkIndices) {
            const tCheck = tl.slotStarts[idx] + tl.slotDurs[idx] * 0.62;
            const frame = sampleCompiledCameraPath(compiled, tCheck);
            const ok = checkPillarInSafeMargin(
              frame.pose,
              frame.fov,
              aspectInfo.aspect,
              placements[idx],
              heights[idx],
              cfg.items[idx],
              widthScales[idx],
              cfg.theme,
              cfg.flagSizeScale ?? 1.0,
              cfg.rankSizeScale ?? 1.0,
              0.91
            );
            assert.ok(
              ok,
              `Safe margin (5%) violated on ${dataset.name} ${aspectInfo.label} ${styleDef.id} at item #${cfg.items.length - idx}`
            );
          }
        }
      }
    }
  });
}

test('handheldSubtle stays strictly within 1% pillar width translation and low-pass smooth drift vs smoothPan', () => {
  const base = buildFixtureForPreset(PRESETS.populousCountries, 'smoothPan', 16 / 9);
  const hh = buildFixtureForPreset(PRESETS.populousCountries, 'handheldSubtle', 16 / 9);
  assert.equal(base.compiled.samples.length, hh.compiled.samples.length);
  let maxDelta = 0;
  for (let i = 0; i < base.compiled.samples.length; i++) {
    const a = base.compiled.samples[i].pos;
    const b = hh.compiled.samples[i].pos;
    maxDelta = Math.max(maxDelta, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
  }
  assert.ok(maxDelta > 0.005 && maxDelta < 0.08, `Expected micro-float 0.005..0.08m, got ${maxDelta}`);
});

test('Copy from current style generates editable sorted keyframes covering timeline', () => {
  const kfs = generateKeyframesFromStyle(PRESETS.populousCountries, 'flyOver', 16 / 9);
  assert.ok(kfs.length >= 4);
  for (let i = 1; i < kfs.length; i++) {
    assert.ok(kfs[i].time > kfs[i - 1].time);
    assert.equal(kfs[i].ease, 'smooth');
  }
});

test('ensureSafePillarFraming backs camera out if pillar exceeds 5% safe margin', () => {
  const tightPose = {
    pos: [0, 5, 7] as [number, number, number],
    look: [0, 5, 0] as [number, number, number],
  };
  const safe = ensureSafePillarFraming(tightPose, 32, 16 / 9, 0, 0, 22, 4.8);
  assert.ok(safe.pos[2] > tightPose.pos[2]);
});

test('resolveCameraSettings clamps speed, ease, slowdown, holds, offsets, and FOV safely', () => {
  const resolved = resolveCameraSettings({
    ...PRESETS.mostSpokenLanguages,
    cameraMovementSpeed: 5,
    cameraEaseAmount: 140,
    cameraSlowdown: 120,
    cameraHoldSec: -1,
    cameraTop3HoldSec: 12,
    cameraHoldTop1Sec: 15,
    cameraHeightOffset: 50,
    cameraTiltOffset: -50,
    cameraDistanceScale: 4,
    cameraFov: 99,
  });
  assert.equal(resolved.movementSpeed, 2.0);
  assert.equal(resolved.easeAmount, 100);
  assert.equal(resolved.slowdown, 85);
  assert.equal(resolved.holdPerPillar, 0);
  assert.equal(resolved.holdTop3, 5.0);
  assert.equal(resolved.holdTop1, 6.0);
  assert.equal(resolved.heightOffset, 15);
  assert.equal(resolved.tiltOffsetDeg, -20);
  assert.equal(resolved.distanceScale, 1.8);
  assert.equal(resolved.baseFov, 75);
});

test('usStatesGdp2025 builds one continuous L->R path with zero cuts and increasing X from #10 to #1', () => {
  const { tl, compiled } = buildFixtureForPreset(PRESETS.usStatesGdp2025, 'smoothPan', 16 / 9);
  assert.equal(compiled.cutsCount, 0);
  assert.equal(compiled.totalDuration, 230);

  let maxJump = 0;
  for (let k = 1; k < compiled.samples.length; k++) {
    const a = compiled.samples[k - 1];
    const b = compiled.samples[k];
    for (let axis = 0; axis < 3; axis++) {
      assert.ok(Number.isFinite(b.pos[axis]) && Number.isFinite(b.look[axis]));
    }
    const step = Math.hypot(b.pos[0] - a.pos[0], b.pos[1] - a.pos[1], b.pos[2] - a.pos[2]);
    maxJump = Math.max(maxJump, step);
  }
  assert.ok(maxJump < 1.2, `Expected smooth continuous steps without cuts, got max step ${maxJump}`);

  // Left-to-right monotonic progression across pillar centers
  const sampleXs = tl.slotStarts.map((st, idx) => {
    const mid = st + tl.slotDurs[idx] * 0.5;
    return sampleCompiledCameraPath(compiled, mid).pose.look[0];
  });
  for (let i = 1; i < sampleXs.length; i++) {
    assert.ok(
      sampleXs[i] > sampleXs[i - 1],
      `Expected L->R look.x increase from slot ${i - 1} (${sampleXs[i - 1]}) to ${i} (${sampleXs[i]})`
    );
  }
});

test('Tall pillars pull back gently without going excessively far back across all camera styles', () => {
  for (const styleDef of CAMERA_STYLES) {
    if (styleDef.id === 'manualKeyframes' || styleDef.id === 'staticWide') continue;

    // 1. Real Data Style tall #1 (h=28.0m): stays < 53m away (matching California h=28.0m)
    const pop = buildFixtureForPreset(PRESETS.populousCountries, styleDef.id, 16 / 9);
    const idxFirst = 0;
    const idxTop1 = pop.cfg.items.length - 1;
    const sFirst = sampleCompiledCameraPath(
      pop.compiled,
      pop.tl.slotStarts[idxFirst] + pop.tl.slotDurs[idxFirst] * 0.62
    );
    const sTop1 = sampleCompiledCameraPath(
      pop.compiled,
      pop.tl.slotStarts[idxTop1] + pop.tl.slotDurs[idxTop1] * 0.62
    );
    const dFirst = Math.hypot(
      sFirst.pose.pos[0] - pop.placements[idxFirst].x,
      sFirst.pose.pos[1] - pop.heights[idxFirst] * 0.5,
      sFirst.pose.pos[2] - pop.placements[idxFirst].z
    );
    const dTop1 = Math.hypot(
      sTop1.pose.pos[0] - pop.placements[idxTop1].x,
      sTop1.pose.pos[1] - pop.heights[idxTop1] * 0.5,
      sTop1.pose.pos[2] - pop.placements[idxTop1].z
    );
    assert.ok(
      dTop1 > dFirst * 1.05,
      `${styleDef.id} should pull back gently on tall #1 (${dTop1.toFixed(1)}m > ${dFirst.toFixed(1)}m)`
    );
    assert.ok(
      dTop1 < 56.0,
      `${styleDef.id} #1 distance too far back (${dTop1.toFixed(1)}m >= 56.0m)`
    );

    // 2. Realistic linear tall #1 California (h=28.0m): stays < 53m away (previously 62-84m)
    const gdp = buildFixtureForPreset(PRESETS.usStatesGdp2025, styleDef.id, 16 / 9);
    const gTop1 = gdp.cfg.items.length - 1;
    const sCal = sampleCompiledCameraPath(
      gdp.compiled,
      gdp.tl.slotStarts[gTop1] + gdp.tl.slotDurs[gTop1] * 0.62
    );
    const dCal = Math.hypot(
      sCal.pose.pos[0] - gdp.placements[gTop1].x,
      sCal.pose.pos[1] - gdp.heights[gTop1] * 0.5,
      sCal.pose.pos[2] - gdp.placements[gTop1].z
    );
    assert.ok(
      dCal < 53.0,
      `${styleDef.id} California #1 distance too far back (${dCal.toFixed(1)}m >= 53.0m)`
    );
  }
});

test('techGiants2026 keeps #1 Apple top (logo/label/rooftop rank) and overview inside NDC bounds from 1x to 10x height multiplier', () => {
  const baseCfg = PRESETS.techGiants2026;
  for (const aspect of [16 / 9, 9 / 16]) {
    for (const directorEnabled of [true, false]) {
      for (const mode of ['realComparison', 'realDataLook'] as const) {
        for (const hm of [1, 2, 3, 5, 10]) {
          const cfg: VideoTemplateConfig = {
            ...baseCfg,
            scaleCurve: mode,
            heightMultiplier: hm,
            cameraDirectorEnabled: directorEnabled,
          };
          const tl = computeTimeline(cfg);
          const plan = computeAllPillarHeightPlan(cfg);
          const placements = computeAllPillarPlacements(
            plan.dims,
            cfg.cameraLayout,
            buildPlacementOptionsFromConfig(cfg)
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

          const lastIdx = cfg.items.length - 1;
          const pLast = placements[lastIdx];
          const boost = pLast.scaleBoost ?? 1;
          const h1 = heights[lastIdx] * boost;
          const wScale1 = widthScales[lastIdx] * boost;
          const box1 = computePillarVisualBox(
            pLast,
            h1,
            cfg.items[lastIdx],
            aspect,
            wScale1,
            cfg.theme,
            cfg.flagSizeScale ?? 1.0,
            cfg.rankSizeScale ?? 1.0
          );

          // Sample across #1 Apple's active reveal through the closing overview hold
          const sStart = tl.slotStarts[lastIdx];
          for (let t = sStart; t <= tl.outroStart; t += 0.25) {
            const frame = sampleCompiledCameraPath(compiled, t);
            const ext = measurePosePillarNdcExtents(frame.pose, frame.fov, aspect, box1);
            assert.ok(
              ext.maxNdcY <= 0.94,
              `${aspect < 1 ? '9:16' : '16:9'} dir=${directorEnabled} ${mode} hm=${hm}x (h1=${h1.toFixed(1)}): #1 top clipped at t=${t.toFixed(2)}s (maxNdcY=${ext.maxNdcY.toFixed(3)})`
            );
            assert.ok(
              ext.minNdcY >= -0.98,
              `${aspect < 1 ? '9:16' : '16:9'} dir=${directorEnabled} ${mode} hm=${hm}x (h1=${h1.toFixed(1)}): #1 base below frame at t=${t.toFixed(2)}s (minNdcY=${ext.minNdcY.toFixed(3)})`
            );
          }

          // Overview framing must keep #1 cleanly below top edge
          const overFrame = sampleCompiledCameraPath(compiled, tl.outroStart - 0.5);
          const overExt = measurePosePillarNdcExtents(overFrame.pose, overFrame.fov, aspect, box1);
          assert.ok(
            overExt.maxNdcY <= 0.90,
            `Overview clipped #1 top in ${aspect < 1 ? '9:16' : '16:9'} dir=${directorEnabled} ${mode} hm=${hm}x (maxNdcY=${overExt.maxNdcY.toFixed(3)})`
          );
        }
      }
    }
  }
});

test('techGiants2026 frames #1 and overview cleanly across multi-row and arc layouts, and overview/manual zoom works past 280u', () => {
  const baseCfg = PRESETS.techGiants2026;
  for (const layout of ['linear', 'singleRow', 'twoRows', 'threeRows', 'arc'] as const) {
    const cfg: VideoTemplateConfig = {
      ...baseCfg,
      cameraLayout: layout,
      cameraDirectorEnabled: true,
    };
    const tl = computeTimeline(cfg);
    const plan = computeAllPillarHeightPlan(cfg);
    const placements = computeAllPillarPlacements(
      plan.dims,
      cfg.cameraLayout,
      buildPlacementOptionsFromConfig(cfg)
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
      16 / 9,
      widthScales
    );
    const lastIdx = cfg.items.length - 1;
    const pLast = placements[lastIdx];
    const boost = pLast.scaleBoost ?? 1;
    const box1 = computePillarVisualBox(
      pLast,
      heights[lastIdx] * boost,
      cfg.items[lastIdx],
      16 / 9,
      widthScales[lastIdx] * boost,
      cfg.theme,
      cfg.flagSizeScale ?? 1.0,
      cfg.rankSizeScale ?? 1.0
    );

    for (let t = tl.slotStarts[lastIdx]; t <= tl.outroStart; t += 0.25) {
      const frame = sampleCompiledCameraPath(compiled, t);
      const ext = measurePosePillarNdcExtents(frame.pose, frame.fov, 16 / 9, box1);
      assert.ok(
        ext.maxNdcY <= 0.90 && ext.minNdcY >= -0.96,
        `Layout ${layout} clipped #1 at t=${t.toFixed(2)}s (top=${ext.maxNdcY.toFixed(2)}, bot=${ext.minNdcY.toFixed(2)})`
      );
    }
  }

  // Tall overview + manual zoom out beyond 280u must not clamp back to 280
  const tallCfg: VideoTemplateConfig = { ...baseCfg, heightMultiplier: 3.0 };
  const tallPlan = computeAllPillarHeightPlan(tallCfg);
  const tallPlacements = computeAllPillarPlacements(
    tallPlan.dims,
    tallCfg.cameraLayout,
    buildPlacementOptionsFromConfig(tallCfg)
  );
  const tallOverview = computeAllPillarsOverviewPose(
    tallPlan.dims.map((d) => d.height),
    tallPlacements,
    16 / 9,
    tallPlan.dims.map((d) => d.widthScale),
    tallCfg.scaleIntro.enabled,
    tallCfg.theme,
    tallCfg.flagSizeScale ?? 1.0
  );
  const distBefore = Math.hypot(
    tallOverview.pos[0] - tallOverview.look[0],
    tallOverview.pos[1] - tallOverview.look[1],
    tallOverview.pos[2] - tallOverview.look[2]
  );
  const zoomedOut = applyCameraControlOverride(tallOverview, {
    mode: 'auto',
    targetIndex: -1,
    zoom: 0.5,
    horizontalAngle: 0,
    verticalAngle: 0,
  });
  const distAfter = Math.hypot(
    zoomedOut.pos[0] - zoomedOut.look[0],
    zoomedOut.pos[1] - zoomedOut.look[1],
    zoomedOut.pos[2] - zoomedOut.look[2]
  );
  assert.ok(distBefore > 280, `Expected tall overview distance > 280, got ${distBefore.toFixed(1)}`);
  assert.ok(distAfter > distBefore * 1.8, `Expected zoom 0.5 to pull out past 280, got ${distAfter.toFixed(1)}`);
});

