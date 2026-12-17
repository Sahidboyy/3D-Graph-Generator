import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSegmentedExportPlan,
  buildSegmentFileBaseName,
  computeDownscaledDimensions,
  computeEffectiveDpr,
  computeReflectorResolution,
  computeShadowMapResolution,
  createAdaptiveFrameGuardState,
  getDefaultPreviewPreset,
  getPerformancePresetSpec,
  getStepDownPerformancePreset,
  isMobileEnvironment,
  recordAdaptiveFrameTiming,
} from './performance';

test('Performance preset specs enforce requested DPR, shadow, reflector, and post tiers', () => {
  const low = getPerformancePresetSpec('low');
  assert.equal(low.maxDpr, 1);
  assert.equal(low.shadowMapSize, 1024);
  assert.equal(low.reflectorScale, 0.25);
  assert.equal(low.postEnabled, false);
  assert.equal(low.bloomScale, 0);
  assert.equal(low.dofScale, 0);
  assert.equal(low.smaaScale, 0);

  const med = getPerformancePresetSpec('medium');
  assert.equal(med.maxDpr, 1.5);
  assert.equal(med.shadowMapSize, 2048);
  assert.equal(med.reflectorScale, 0.5);
  assert.equal(med.postEnabled, true);
  assert.equal(med.bloomScale, 0.5);
  assert.equal(med.dofScale, 0.5);
  assert.equal(med.smaaScale, 0.5);

  const high = getPerformancePresetSpec('high');
  assert.equal(high.maxDpr, 2);
  assert.equal(high.shadowMapSize, 4096);
  assert.equal(high.reflectorScale, 1.0);
  assert.equal(high.bloomScale, 1.0);
  assert.equal(high.dofScale, 1.0);
  assert.equal(high.smaaScale, 1.0);

  const finalSpec = getPerformancePresetSpec('final');
  assert.equal(finalSpec.previewSelectable, false);
  assert.equal(finalSpec.shadowMapSize, 4096);
  assert.equal(finalSpec.reflectorScale, 1.0);
});

test('DPR, shadow map, and reflector helpers clamp correctly per preset and environment', () => {
  assert.equal(computeEffectiveDpr('low', 3, false, false), 1);
  assert.equal(computeEffectiveDpr('medium', 3, false, false), 1.5);
  assert.equal(computeEffectiveDpr('high', 3, false, false), 2);
  assert.equal(computeEffectiveDpr('final', 3, true, false), 1);
  assert.equal(computeEffectiveDpr('high', 3, false, true), 1);

  assert.equal(computeShadowMapResolution('low', 8192, false, false), 1024);
  assert.equal(computeShadowMapResolution('medium', 8192, false, false), 2048);
  assert.equal(computeShadowMapResolution('high', 8192, false, false), 4096);
  assert.equal(computeShadowMapResolution('final', 2048, true, false), 2048);

  assert.deepEqual(computeReflectorResolution(1280, 720, 'low', 4096, false, false), {
    width: 320,
    height: 180,
    multisample: 0,
  });
  assert.deepEqual(computeReflectorResolution(1280, 720, 'medium', 4096, false, false), {
    width: 640,
    height: 360,
    multisample: 0,
  });
  assert.deepEqual(computeReflectorResolution(1280, 720, 'high', 4096, false, false), {
    width: 1280,
    height: 720,
    multisample: 2,
  });
});

test('Mobile detection and default presets choose Low on phones and Medium on desktop', () => {
  const iphone = isMobileEnvironment({ innerWidth: 390 }, { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)' });
  assert.equal(iphone, true);
  assert.equal(getDefaultPreviewPreset(iphone), 'low');

  const desktop = isMobileEnvironment({ innerWidth: 1440 }, { userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' });
  assert.equal(desktop, false);
  assert.equal(getDefaultPreviewPreset(desktop), 'medium');
});

test('Adaptive frame-rate guard steps down only during live playback and never during export', () => {
  let state = createAdaptiveFrameGuardState(2);

  // Warmup frames do not downgrade even if slow
  for (let i = 0; i < 2; i++) {
    const r = recordAdaptiveFrameTiming(state, 'high', 75, {
      isPlaying: true,
      isExport: false,
      isSoftwareGl: false,
    });
    state = r.state;
    assert.equal(r.downgradedTo, null);
  }

  // During export, slow frames must NEVER downgrade
  for (let i = 0; i < 10; i++) {
    const r = recordAdaptiveFrameTiming(state, 'final', 120, {
      isPlaying: false,
      isExport: true,
      isSoftwareGl: false,
    });
    assert.equal(r.downgradedTo, null);
  }

  // Sustained >40ms during playback steps High -> Medium -> Low -> null
  let current: 'low' | 'medium' | 'high' | 'final' = 'high';
  let droppedTo: string | null = null;
  for (let i = 0; i < 6; i++) {
    const r = recordAdaptiveFrameTiming(state, current, 55, {
      isPlaying: true,
      isExport: false,
      isSoftwareGl: false,
    });
    state = r.state;
    if (r.downgradedTo) {
      droppedTo = r.downgradedTo;
      current = r.downgradedTo;
    }
  }
  assert.equal(droppedTo, 'medium');
  assert.equal(getStepDownPerformancePreset('medium'), 'low');
  assert.equal(getStepDownPerformancePreset('low'), null);
});

test('Downscaling clamps max dimension to 512px while preserving aspect ratio', () => {
  assert.deepEqual(computeDownscaledDimensions(400, 300), {
    width: 400,
    height: 300,
    downscaled: false,
  });
  assert.deepEqual(computeDownscaledDimensions(2048, 1024), {
    width: 512,
    height: 256,
    downscaled: true,
  });
  assert.deepEqual(computeDownscaledDimensions(1000, 2000), {
    width: 256,
    height: 512,
    downscaled: true,
  });
});

test('Segmented MP4 export partitions frames losslessly with zero gaps or duplicates', () => {
  const plan = buildSegmentedExportPlan(10.0, 30, 3);
  assert.equal(plan.totalFrames, 300);
  assert.equal(plan.parts.length, 3);
  assert.equal(plan.parts[0].startFrame, 0);
  assert.equal(plan.parts[0].endFrame, 100);
  assert.equal(plan.parts[1].startFrame, 100);
  assert.equal(plan.parts[1].endFrame, 200);
  assert.equal(plan.parts[2].startFrame, 200);
  assert.equal(plan.parts[2].endFrame, 300);
  const sumFrames = plan.parts.reduce((acc, p) => acc + p.frameCount, 0);
  assert.equal(sumFrames, plan.totalFrames);

  assert.equal(
    buildSegmentFileBaseName('Top 50 Mobile Games', '16:9', '1080p', 60, 0, 3),
    'top_50_mobile_games_part1'
  );
  assert.equal(
    buildSegmentFileBaseName('Top 50 Mobile Games', '16:9', '1080p', 60, 1, 3),
    'top_50_mobile_games_part2'
  );
  assert.equal(
    buildSegmentFileBaseName('Top 50 Mobile Games', '16:9', '1080p', 60, 0, 1),
    'top-50-mobile-games-16x9-1080p-60fps'
  );
});
