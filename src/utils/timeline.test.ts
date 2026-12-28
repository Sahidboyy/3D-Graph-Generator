import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTimeline,
  computeValueRanks,
  computeDisplayRanks,
  computePillarHeight,
  computePillarBaseHeights,
  computePillarDimensions,
  computeCashPackStats,
  computeAllPillarPlacements,
  computeAllPillarsOverviewPose,
  computePillarPlacement,
  computeCameraPoseForPillar,
  applyCameraControlOverride,
  computeCountUpDuration,
  computeCounterStepValue,
  evaluateCameraAtTime,
  evaluateCameraWithControls,
  getScaleEndCameraPose,
  getActAtTime,
  getBoldTilesPanelLayout,
  getCalloutCardLayout,
  getPillarVisualBounds,
  hasBoldTilesPopulationOpening,
  resolveBoldTileColors,
  areBoldTileColorsTooClose,
  BOLD_TILES_FOV_DEG,
  PILLAR_ROW_DEPTH,
  smoothstep,
  formatMetricValue,
  formatDynamicMoneyValue,
  formatStableCounterValue,
  splitDisplayUnitSuffix,
  validateTemplateConfig,
} from './timeline';
import { DEFAULT_CAMERA_CONTROL, getExportDimensions } from '../types/template';
import { createFlagClothSim, updateClothSimAtTime } from './cloth';
import { PRESETS } from '../data/presets';
import { computeBokehFocusDistance, CinematicGradeVignetteShader } from '../engine/postprocessing';
import { buildAudioCueSchedule } from '../engine/audio';
import { buildFixedTimestepFramePlan } from '../engine/mp4Exporter';
import { getGlyphAdvance, layoutText3DChars, measureText3DWidth } from '../engine/text3d';

test('computeTimeline removes dark intro and uses calm slower pacing with world scale stacks', () => {
  const base = { ...PRESETS.richestFootballers, cameraDirectorEnabled: false };
  const tl = computeTimeline(base);
  assert.equal(tl.introDur, 0);
  assert.equal(tl.scaleDur, 3.8);
  assert.equal(tl.pillarStart, 3.8);
  assert.equal(tl.slotStarts.length, base.items.length);
  assert.ok(tl.slotDurs[0] >= 3.0, `Expected slower pacing >= 3.0s, got ${tl.slotDurs[0]}`);
  assert.ok(tl.totalDuration > tl.outroStart);

  const withoutScale = {
    ...base,
    scaleIntro: { ...base.scaleIntro, enabled: false },
  };
  const tlNoScale = computeTimeline(withoutScale);
  assert.equal(tlNoScale.scaleDur, 0);
  assert.equal(tlNoScale.pillarStart, 0);
  assert.equal(Math.round((tl.totalDuration - tlNoScale.totalDuration) * 10), 38);
});

test('getActAtTime opens directly in scale/pillars with zero intro splash', () => {
  const cfg = PRESETS.richestFootballers;
  const tl = computeTimeline(cfg);

  assert.equal(getActAtTime(0.0, tl, true), 'scale');
  assert.equal(getActAtTime(tl.pillarStart + 0.1, tl, true), 'pillars');
  assert.equal(getActAtTime(tl.spotlightStart + 0.1, tl, true), 'overview');
  assert.equal(getActAtTime(tl.outroStart + 0.1, tl, true), 'outro');
  assert.equal(getActAtTime(0.0, tl, false), 'pillars');
});

test('computePillarDimensions widens oversized towers while keeping exact 2:1 cash proportions ($100M = 2x $50M)', () => {
  const values = [3.8, 15, 50, 100, 200, 350, 650, 850];
  for (const curve of ['power', 'linear', 'log'] as const) {
    const heights = values.map((v) => computePillarHeight(v, 3.8, 850, curve));
    for (let i = 1; i < heights.length; i++) {
      assert.ok(
        heights[i] > heights[i - 1],
        `${curve} curve failed monotonicity at index ${i}: ${heights[i - 1]} -> ${heights[i]}`
      );
    }
  }

  // Real cash scale: $50M, $100M, $200M keep widthScale = 1 and exact 2:1 height ratio
  const d50 = computePillarDimensions(50, 50, 850, 'linear', { theme: 'cash', unitSuffix: 'MILLION' });
  const d100 = computePillarDimensions(100, 50, 850, 'linear', { theme: 'cash', unitSuffix: 'MILLION' });
  const d200 = computePillarDimensions(200, 50, 850, 'linear', { theme: 'cash', unitSuffix: 'MILLION' });
  assert.equal(d50.widthScale, 1);
  assert.equal(d100.widthScale, 1);
  assert.equal(d200.widthScale, 1);
  assert.ok(Math.abs(d100.height - 2 * d50.height) < 1e-9);
  assert.ok(Math.abs(d200.height - 2 * d100.height) < 1e-9);

  // Giant pillars ($350M Neymar, $650M Messi, $850M Ronaldo) widen significantly while halving height and conserving exact dollar volume
  const d260 = computePillarDimensions(260, 100, 850, 'linear', { theme: 'cash', unitSuffix: 'MILLION' });
  const d350 = computePillarDimensions(350, 100, 850, 'linear', { theme: 'cash', unitSuffix: 'MILLION' });
  const d850 = computePillarDimensions(850, 100, 850, 'linear', { theme: 'cash', unitSuffix: 'MILLION' });
  const vol = (d: ReturnType<typeof computePillarDimensions>) => d.width * d.depth * d.height;
  assert.ok(Math.abs(vol(d350) / vol(d260) - 350 / 260) < 1e-6, 'Exact volume ratio 350/260');
  assert.ok(Math.abs(vol(d850) / vol(d100) - 850 / 100) < 1e-6, 'Exact volume ratio 850/100');
  assert.ok(d100.height <= 6.8, `Expected halved $100M height <= 6.8 (was 13.625), got ${d100.height}`);
  assert.ok(d350.height <= 21.6, `Expected halved $350M height <= 21.6 (was 43.25), got ${d350.height}`);
  assert.ok(d850.height <= 33.3, `Expected halved $850M height <= 33.3 (was 66.52), got ${d850.height}`);
  assert.ok(d350.height - d260.height >= 3.0, `Expected clear $350M vs $260M height step, got ${d350.height - d260.height}`);
  assert.ok(d350.width > d260.width && d850.width > d350.width);
  assert.ok(d850.widthScale > 1.4 && d850.widthScale < 1.8, `Expected $850M widthScale ~1.50, got ${d850.widthScale}`);
  assert.ok(d850.depthScale > 1.15, `Expected $850M depthScale > 1.15, got ${d850.depthScale}`);
  assert.ok(d850.height > d350.height);

  const stats100 = computeCashPackStats(100, 'MILLION');
  assert.equal(stats100.totalTenKPacks, 10_000);
  assert.ok(Math.abs(stats100.layers - 10_000 / 84) < 1e-6);
  assert.ok(Math.abs(stats100.metersHeight - (10_000 / 84) * 0.0109) < 1e-6);
});

test('PRESETS.richestWorld has ascending 2026 billionaire values, exact cash volume proportions, and compact wide pillars', () => {
  const world = PRESETS.richestWorld;
  assert.equal(world.title, 'RICHEST PEOPLE IN THE WORLD');
  assert.equal(world.items.length, 15);
  assert.equal(world.unitSuffix, 'BILLION');
  assert.equal(world.watermark, 'Pixel AniStudio');

  const minVal = Math.min(...world.items.map((d) => d.value));
  const maxVal = Math.max(...world.items.map((d) => d.value));
  const dims = world.items.map((d) =>
    computePillarDimensions(d.value, minVal, maxVal, world.scaleCurve, {
      theme: world.theme,
      unitSuffix: world.unitSuffix,
    })
  );
  for (let i = 1; i < world.items.length; i++) {
    assert.ok(world.items[i].value > world.items[i - 1].value);
    assert.ok(dims[i].height > dims[i - 1].height);
    assert.ok(world.items[i].imageUrl?.startsWith('/assets/billionaires/'));
  }

  const vol = (d: ReturnType<typeof computePillarDimensions>) => d.width * d.depth * d.height;
  assert.ok(
    Math.abs(vol(dims[14]) / vol(dims[0]) - world.items[14].value / world.items[0].value) < 1e-6,
    'Exact Elon Musk / Carlos Slim volume ratio'
  );
  assert.ok(dims[14].height <= 40, `Expected wide compact #1 billionaire pillar <= 40, got ${dims[14].height}`);
  assert.ok(dims[14].width >= 7.0, `Expected wide #1 billionaire pillar >= 7.0, got ${dims[14].width}`);
});

test('computeAllPillarPlacements builds R->L Row 0, close Row 1 directly behind Row 0 last pillar, and L->R Row 1', () => {
  const cfg = PRESETS.richestFootballers;
  const minVal = Math.min(...cfg.items.map((d) => d.value));
  const maxVal = Math.max(...cfg.items.map((d) => d.value));
  const dims = cfg.items.map((d) =>
    computePillarDimensions(d.value, minVal, maxVal, cfg.scaleCurve, {
      theme: cfg.theme,
      unitSuffix: cfg.unitSuffix,
    })
  );
  const placements = computeAllPillarPlacements(dims, cfg.cameraLayout);

  // Row 0 (0..9) goes Right -> Left (-X)
  assert.equal(placements[0].x, 0);
  assert.equal(placements[0].z, 0);
  assert.equal(placements[0].dir, -1);
  assert.ok(placements[1].x < placements[0].x);
  assert.ok(placements[9].x < placements[8].x);

  // Row 1 (#10) sits close behind Row 0 directly behind #9 and switches to Left -> Right (+X)
  assert.equal(placements[10].x, placements[9].x);
  assert.equal(placements[10].z, -PILLAR_ROW_DEPTH);
  assert.ok(Math.abs(placements[10].z) <= 7.2, 'Row 1 must sit close behind Row 0');
  assert.equal(placements[10].dir, 1);
  assert.ok(placements[11].x > placements[10].x);
  assert.ok(placements[14].x > placements[13].x);

  // Adjacent wide pillars maintain width-aware clear gap = 0.35 * avg neighbor width
  for (let i = 11; i < placements.length; i++) {
    const gap = placements[i].x - placements[i - 1].x - (dims[i].width + dims[i - 1].width) * 0.5;
    const expectedGap = 0.35 * 0.5 * (dims[i].width + dims[i - 1].width);
    assert.ok(
      Math.abs(gap - expectedGap) < 1e-6 && gap >= 0.05,
      `Expected width-aware gap ~${expectedGap} at ${i}, got ${gap}`
    );
  }

  const pSingle = computePillarPlacement(10, 'linear');
  assert.equal(pSingle.x, computePillarPlacement(9, 'linear').x);
});

test('evaluateCameraAtTime moves R->L along Row 0, wraps behind #9 to #10, and sweeps L->R along Row 1', () => {
  const cfg = PRESETS.richestFootballers;
  const tl = computeTimeline(cfg);
  const minVal = Math.min(...cfg.items.map((d) => d.value));
  const maxVal = Math.max(...cfg.items.map((d) => d.value));
  const dims = cfg.items.map((d) =>
    computePillarDimensions(d.value, minVal, maxVal, cfg.scaleCurve, {
      theme: cfg.theme,
      unitSuffix: cfg.unitSuffix,
    })
  );
  const heights = dims.map((d) => d.height);
  const widthScales = dims.map((d) => d.widthScale);
  const placements = computeAllPillarPlacements(dims, cfg.cameraLayout);
  const aspect = 16 / 9;

  // 1. World-scale pose at t=pillarStart frames the adjacent $1,000 / $1,000,000 side stacks
  const endScale = getScaleEndCameraPose(aspect);
  const atPillarStart = evaluateCameraAtTime(
    tl.pillarStart,
    tl,
    heights,
    placements,
    cfg.items,
    cfg.cameraLayout,
    true,
    aspect,
    widthScales
  );
  assert.deepEqual(atPillarStart.pos, endScale.pos);

  // 2. Hero 0 pose frames R->L: camera sits slightly left (-X), looking right (+X)
  const hero0 = computeCameraPoseForPillar(0, heights[0], placements[0], cfg.items[0], cfg.cameraLayout, aspect, widthScales[0]);
  assert.ok(hero0.pos[0] < placements[0].x);
  assert.ok(hero0.look[0] > placements[0].x);

  // 3. Smooth Right-to-Left (-X) C1 velocity continuity in Row 0
  const tau2 = tl.slotStarts[2] + tl.slotDurs[2] * 0.58;
  const eps = 0.02;
  const pBefore = evaluateCameraAtTime(tau2 - eps, tl, heights, placements, cfg.items, cfg.cameraLayout, true, aspect, widthScales);
  const pAt = evaluateCameraAtTime(tau2, tl, heights, placements, cfg.items, cfg.cameraLayout, true, aspect, widthScales);
  const pAfter = evaluateCameraAtTime(tau2 + eps, tl, heights, placements, cfg.items, cfg.cameraLayout, true, aspect, widthScales);
  const vInX = (pAt.pos[0] - pBefore.pos[0]) / eps;
  const vOutX = (pAfter.pos[0] - pAt.pos[0]) / eps;
  assert.ok(vInX < -0.5 && vOutX < -0.5, `Expected continuous R->L (-X) glide in Row 0, got ${vInX}, ${vOutX}`);
  assert.ok(Math.abs(vInX - vOutX) < 0.25);

  // 4. Row turnaround (#9 -> #10) clears #9 on the left & moves behind Row 0
  const tau9 = tl.slotStarts[9] + tl.slotDurs[9] * 0.58;
  const tau10 = tl.slotStarts[10] + tl.slotDurs[10] * 0.58;
  const p9 = evaluateCameraAtTime(tau9, tl, heights, placements, cfg.items, cfg.cameraLayout, true, aspect, widthScales);
  const p10 = evaluateCameraAtTime(tau10, tl, heights, placements, cfg.items, cfg.cameraLayout, true, aspect, widthScales);
  assert.ok(p10.pos[2] < p9.pos[2] - 4.0, 'Row 1 camera tracks behind Row 0');
  assert.ok(p10.pos[0] < placements[10].x - 3.5, 'Camera angles left around #9 for clear view of #10 behind it');

  // 5. Row 1 moves Left-to-Right (+X) smoothly across Pique -> Neymar -> Beckham -> Messi -> Ronaldo
  const tau12 = tl.slotStarts[12] + tl.slotDurs[12] * 0.58;
  const p12Before = evaluateCameraAtTime(tau12 - eps, tl, heights, placements, cfg.items, cfg.cameraLayout, true, aspect, widthScales);
  const p12At = evaluateCameraAtTime(tau12, tl, heights, placements, cfg.items, cfg.cameraLayout, true, aspect, widthScales);
  const p12After = evaluateCameraAtTime(tau12 + eps, tl, heights, placements, cfg.items, cfg.cameraLayout, true, aspect, widthScales);
  const r1InX = (p12At.pos[0] - p12Before.pos[0]) / eps;
  const r1OutX = (p12After.pos[0] - p12At.pos[0]) / eps;
  assert.ok(r1InX > 0.5 && r1OutX > 0.5, `Expected continuous L->R (+X) glide in Row 1, got ${r1InX}, ${r1OutX}`);

  // 6. Finale overview zooms back to show EVERY pillar cleanly (~90% width) before Subscribe outro
  const tau14 = tl.slotStarts[14] + tl.slotDurs[14] * 0.58;
  const p14 = evaluateCameraAtTime(tau14, tl, heights, placements, cfg.items, cfg.cameraLayout, true, aspect, widthScales, cfg.theme);
  const pOverview = evaluateCameraAtTime(tl.outroStart - 0.5, tl, heights, placements, cfg.items, cfg.cameraLayout, true, aspect, widthScales, cfg.theme);
  assert.ok(pOverview.pos[2] > p14.pos[2] + 4, 'Camera zooms back to show all pillars in finale');
  assert.ok(pOverview.pos[1] > 10, 'Camera elevates cleanly for full panorama');
});

test('flag cloth physics pins hoist edge, waves realistically, and evaluates deterministically across seeks', () => {
  const sim = createFlagClothSim(1.85, 1.15, 15, 9, 0.4);
  updateClothSimAtTime(sim, 2.5);
  const snapA = new Float32Array(sim.pos);

  // Hoist edge (col 0) stays anchored at x = 0
  assert.equal(snapA[0], 0);
  // Fly tip moves dynamically in Z and droops slightly in Y under gravity
  const tipIdx = ((9 * 16) + 15) * 3;
  assert.ok(snapA[tipIdx] > 1.2);
  assert.ok(Math.abs(snapA[tipIdx + 2]) > 0.005);

  // Seek backward then back to t = 2.5 -> deterministic identical pose for MP4 export/scrubbing
  updateClothSimAtTime(sim, 0.4);
  updateClothSimAtTime(sim, 2.5);
  const snapB = new Float32Array(sim.pos);
  for (let i = 0; i < snapA.length; i++) {
    assert.ok(Math.abs(snapA[i] - snapB[i]) < 1e-5);
  }

  // Scale-invariant wave amplitude & hoist pinning for both small and large flags
  const smallSim = createFlagClothSim(0.9, 0.6, 15, 9, 0.2);
  const largeSim = createFlagClothSim(6.0, 4.0, 15, 9, 0.2);
  updateClothSimAtTime(smallSim, 1.2);
  updateClothSimAtTime(largeSim, 1.2);
  const sTipZ = Math.abs(smallSim.pos[tipIdx + 2]);
  const lTipZ = Math.abs(largeSim.pos[tipIdx + 2]);
  assert.equal(smallSim.pos[0], 0);
  assert.equal(largeSim.pos[0], 0);
  assert.ok(sTipZ > 0.01, 'small flag must wave visibly');
  assert.ok(lTipZ > sTipZ * 3, 'large flag wave amplitude must scale with flag width');
  // Wave changes over time (not frozen)
  const lSnapT1 = new Float32Array(largeSim.pos);
  updateClothSimAtTime(largeSim, 1.7);
  let maxDelta = 0;
  for (let i = 0; i < lSnapT1.length; i++) {
    maxDelta = Math.max(maxDelta, Math.abs(largeSim.pos[i] - lSnapT1[i]));
  }
  assert.ok(maxDelta > 0.1, 'large flag must continue animating over time');
});

test('smoothstep, formatMetricValue, and glitch-free +1 counter step logic behave deterministically', () => {
  assert.equal(smoothstep(0, 1, -1), 0);
  assert.equal(smoothstep(0, 1, 0.5), 0.5);
  assert.equal(smoothstep(0, 1, 2), 1);

  assert.equal(formatMetricValue(3.8), '3.8');
  assert.equal(formatMetricValue(5.0), '5');
  assert.equal(formatMetricValue(1250), '1,250');

  // Monotonic +1 stepping across integer target (150 -> 158)
  const seq: number[] = [];
  for (let i = 0; i <= 40; i++) {
    const val = computeCounterStepValue(150, 158, i / 40);
    assert.ok(Number.isInteger(val));
    assert.ok(val >= 150 && val <= 158);
    if (seq.length === 0 || val !== seq[seq.length - 1]) {
      seq.push(val);
    }
  }
  assert.deepEqual(seq, [150, 151, 152, 153, 154, 155, 156, 157, 158]);
  assert.equal(computeCounterStepValue(150, 158, 0), 150);
  assert.equal(computeCounterStepValue(150, 158, 1), 158);

  // Consistent decimal formatting prevents '.0' width-flicker glitch on fractional targets
  assert.equal(formatStableCounterValue(4, 4.5), '4.0');
  assert.equal(formatStableCounterValue(4.1, 4.5), '4.1');
  assert.equal(formatStableCounterValue(150, 158), '150');
  assert.equal(formatStableCounterValue(1250, 1500), '1,250');
});

test('validateTemplateConfig rejects malformed data and accepts all presets with Pixel AniStudio watermark', () => {
  for (const preset of Object.values(PRESETS)) {
    const okRes = validateTemplateConfig(preset);
    assert.equal(okRes.ok, true, `Preset ${preset.title} failed validation`);
    assert.equal(preset.watermark, 'Pixel AniStudio');
  }

  const badRes = validateTemplateConfig({ title: 'Broken', items: [{ name: 'Only One', value: 1 }] });
  assert.equal(badRes.ok, false);
});

test('computePillarBaseHeights pre-generates each pillar to previous pillar height and downward camera pitch frames roofs low', () => {
  const targets = [10, 14, 22, 22, 19, 36];
  const bases = computePillarBaseHeights(targets);
  assert.deepEqual(bases, [0.06, 10, 14, 22, 19, 19]);

  const cfg = PRESETS.richestFootballers;
  const minVal = Math.min(...cfg.items.map((d) => d.value));
  const maxVal = Math.max(...cfg.items.map((d) => d.value));
  const dims = cfg.items.map((d) =>
    computePillarDimensions(d.value, minVal, maxVal, cfg.scaleCurve, {
      theme: cfg.theme,
      unitSuffix: cfg.unitSuffix,
    })
  );
  const placements = computeAllPillarPlacements(dims, cfg.cameraLayout);
  const pose = computeCameraPoseForPillar(
    3,
    dims[3].height,
    placements[3],
    cfg.items[3],
    cfg.cameraLayout,
    16 / 9,
    dims[3].widthScale
  );
  assert.ok(pose.pos[1] > pose.look[1] + 2.0, `Expected downward pitch (posY ${pose.pos[1]} > lookY ${pose.look[1]} + 2.0)`);
});

test('getExportDimensions returns exact 720p, 1080p, and 4K UHD dimensions for 16:9 and 9:16', () => {
  assert.deepEqual(getExportDimensions('720p', '16:9'), { width: 1280, height: 720 });
  assert.deepEqual(getExportDimensions('1080p', '16:9'), { width: 1920, height: 1080 });
  assert.deepEqual(getExportDimensions('4k', '16:9'), { width: 3840, height: 2160 });
  assert.deepEqual(getExportDimensions('4k', '9:16'), { width: 2160, height: 3840 });
});

test('singleRow camera path aligns all pillars in one continuous R->L row without row wraps', () => {
  const cfg = {
    ...PRESETS.richestFootballers,
    cameraDirectorEnabled: false,
    cameraLayout: 'singleRow' as const,
  };
  const tl = computeTimeline(cfg);
  const minVal = Math.min(...cfg.items.map((d) => d.value));
  const maxVal = Math.max(...cfg.items.map((d) => d.value));
  const dims = cfg.items.map((d) =>
    computePillarDimensions(d.value, minVal, maxVal, cfg.scaleCurve, {
      theme: cfg.theme,
      unitSuffix: cfg.unitSuffix,
    })
  );
  const heights = dims.map((d) => d.height);
  const widthScales = dims.map((d) => d.widthScale);
  const placements = computeAllPillarPlacements(dims, 'singleRow');

  // Every pillar sits in row 0 at z = 0 moving steadily Right -> Left (-X)
  for (let i = 0; i < placements.length; i++) {
    assert.equal(placements[i].row, 0);
    assert.equal(placements[i].z, 0);
    assert.equal(placements[i].dir, -1);
    if (i > 0) {
      const gap = placements[i - 1].x - placements[i].x - (dims[i].width + dims[i - 1].width) * 0.5;
      const expectedGap = 0.35 * 0.5 * (dims[i].width + dims[i - 1].width);
      assert.ok(
        Math.abs(gap - expectedGap) < 1e-6 && gap >= 0.05,
        `Expected width-aware single-row gap ~${expectedGap} at ${i}, got ${gap}`
      );
    }
  }

  // No row-wrap duration penalty at pillar #10
  assert.equal(Math.round((tl.slotDurs[10] - cfg.secondsPerItem) * 100), 0);

  // Camera glides continuously R->L across pillar #9 -> #10 without jumping backward in Z
  const tau9 = tl.slotStarts[9] + tl.slotDurs[9] * 0.58;
  const tau10 = tl.slotStarts[10] + tl.slotDurs[10] * 0.58;
  const p9 = evaluateCameraAtTime(tau9, tl, heights, placements, cfg.items, 'singleRow', true, 16 / 9, widthScales);
  const p10 = evaluateCameraAtTime(tau10, tl, heights, placements, cfg.items, 'singleRow', true, 16 / 9, widthScales);
  assert.ok(p10.pos[0] < p9.pos[0] - 4.0);
  assert.ok(Math.abs(p10.pos[2] - p9.pos[2]) < 3.0, 'Camera stays in front of the single row');

  // Overview pulls far enough back to frame the entire single row from #0 to #14
  const pOverview = evaluateCameraAtTime(tl.outroStart - 0.5, tl, heights, placements, cfg.items, 'singleRow', true, 16 / 9, widthScales);
  const horizHalfSpan = pOverview.pos[2] * Math.tan((22 * Math.PI) / 180) * (16 / 9);
  const leftMostEdge = placements[placements.length - 1].x - dims[dims.length - 1].width * 0.5;
  assert.ok(pOverview.pos[0] - horizHalfSpan < leftMostEdge, 'Entire single row fits inside overview FOV');
});

test('PRESETS.populousCountries includes top 20 ascending 2026 countries with flag assets and valid framing', () => {
  const pop = PRESETS.populousCountries;
  const checked = validateTemplateConfig(pop);
  assert.equal(checked.ok, true);
  assert.equal(pop.items.length, 20);
  assert.equal(pop.scaleIntro.enabled, false);
  assert.equal(pop.items[0].name, 'Tanzania');
  assert.equal(pop.items[19].name, 'India');

  for (let i = 0; i < pop.items.length; i++) {
    assert.ok(pop.items[i].imageUrl?.startsWith('/assets/flags/'), `Missing flag imageUrl at ${i}`);
    if (i > 0) {
      assert.ok(
        pop.items[i].value > pop.items[i - 1].value,
        `Expected strictly ascending population at ${i}`
      );
    }
  }

  // Test 20-pillar singleRow overview also fits all 20 countries cleanly
  const singleCfg = { ...pop, cameraLayout: 'singleRow' as const };
  const tlSingle = computeTimeline(singleCfg);
  const minVal = Math.min(...singleCfg.items.map((d) => d.value));
  const maxVal = Math.max(...singleCfg.items.map((d) => d.value));
  const dims = singleCfg.items.map((d) =>
    computePillarDimensions(d.value, minVal, maxVal, singleCfg.scaleCurve, {
      theme: singleCfg.theme,
      unitSuffix: singleCfg.unitSuffix,
    })
  );
  const heights = dims.map((d) => d.height);
  const widthScales = dims.map((d) => d.widthScale);
  const placements = computeAllPillarPlacements(dims, 'singleRow');
  const pOverview = evaluateCameraAtTime(
    tlSingle.outroStart - 0.5,
    tlSingle,
    heights,
    placements,
    singleCfg.items,
    'singleRow',
    false,
    16 / 9,
    widthScales
  );
  const horizHalfSpan = pOverview.pos[2] * Math.tan((22 * Math.PI) / 180) * (16 / 9);
  const leftMostEdge = placements[placements.length - 1].x - dims[dims.length - 1].width * 0.5;
  assert.ok(pOverview.pos[0] - horizHalfSpan < leftMostEdge, 'All 20 countries fit in singleRow overview');
});

test('Top 3 pillars get longer reveals, cards sit above flags, reflection fits in frame, and final shot fills ~90% width', () => {
  const cfg = {
    ...PRESETS.populousCountries,
    cameraDirectorEnabled: false,
    theme: 'skyscraper' as const,
  };
  const tl = computeTimeline(cfg);
  const n = cfg.items.length;
  // #3, #2, #1 should each have progressively longer reveal durations than regular pillars
  assert.ok(tl.slotDurs[n - 3] > tl.slotDurs[1] + 0.5, '#3 gets longer reveal');
  assert.ok(tl.slotDurs[n - 2] > tl.slotDurs[n - 3], '#2 longer than #3');
  assert.ok(tl.slotDurs[n - 1] > tl.slotDurs[n - 2], '#1 gets longest reveal');

  const minVal = Math.min(...cfg.items.map((d) => d.value));
  const maxVal = Math.max(...cfg.items.map((d) => d.value));
  const dims = cfg.items.map((d) =>
    computePillarDimensions(d.value, minVal, maxVal, cfg.scaleCurve, {
      theme: cfg.theme,
      unitSuffix: cfg.unitSuffix,
    })
  );
  const heights = dims.map((d) => d.height);
  const widthScales = dims.map((d) => d.widthScale);
  const placements = computeAllPillarPlacements(dims, cfg.cameraLayout);

  for (const aspect of [16 / 9, 9 / 16]) {
    // Fact & badge cards must sit strictly above rooftop flag height
    const cardLayout = getCalloutCardLayout(true, true, aspect, 1.15);
    assert.ok(
      cardLayout.cardBottomY > cardLayout.flagClearTopY + 0.2,
      `Card bottom (${cardLayout.cardBottomY}) must clear flag top (${cardLayout.flagClearTopY})`
    );

    for (const idx of [0, 11, n - 3, n - 1]) {
      const h = dims[idx].height;
      const bounds = getPillarVisualBounds(h, cfg.items[idx], aspect, dims[idx].widthScale, cfg.theme);
      const pose = computeCameraPoseForPillar(
        idx,
        h,
        placements[idx],
        cfg.items[idx],
        cfg.cameraLayout,
        aspect,
        dims[idx].widthScale,
        n,
        cfg.theme
      );
      const frontDist = Math.hypot(
        pose.pos[0] - placements[idx].x,
        pose.pos[1] - pose.look[1],
        pose.pos[2] - (placements[idx].z + dims[idx].depth * 0.5)
      );
      const vertHalfSpan = frontDist * Math.tan((22 * Math.PI) / 180);
      const horizHalfSpan = vertHalfSpan * aspect;
      assert.ok(
        pose.look[1] + vertHalfSpan >= bounds.heroTopY - 0.15,
        `Aspect ${aspect.toFixed(2)} pillar ${idx} clipped rooftop card/flag (${pose.look[1] + vertHalfSpan} < ${bounds.heroTopY})`
      );
      assert.ok(
        pose.look[1] - vertHalfSpan <= bounds.reflectionBottomY + 0.15,
        `Aspect ${aspect.toFixed(2)} pillar ${idx} clipped floor reflection (${pose.look[1] - vertHalfSpan} > ${bounds.reflectionBottomY})`
      );
      assert.ok(
        horizHalfSpan >= Math.max(bounds.shaftW, bounds.cardW) * 0.5,
        `Aspect ${aspect.toFixed(2)} pillar ${idx} clipped horizontally`
      );
    }
  }

  // Final wide overview frames entire row at ~90% width (no empty wasteland)
  const overview = computeAllPillarsOverviewPose(heights, placements, 16 / 9, widthScales, false);
  let minX = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < placements.length; i++) {
    const hw = 2.45 * widthScales[i];
    minX = Math.min(minX, placements[i].x - hw);
    maxX = Math.max(maxX, placements[i].x + hw);
    maxZ = Math.max(maxZ, placements[i].z + 2.6);
  }
  const spanX = maxX - minX;
  const distToFront = overview.pos[2] - maxZ;
  const fullWidthAtFront = 2 * distToFront * Math.tan((22 * Math.PI) / 180) * (16 / 9);
  const fillRatio = spanX / fullWidthAtFront;
  assert.ok(fillRatio >= 0.8 && fillRatio <= 0.96, `Expected ~90% overview fill, got ${(fillRatio * 100).toFixed(1)}%`);
});

test('counter count-up finishes within 1s before pillar reaches center and resolves exact dataset values', () => {
  const cfg = PRESETS.populousCountries;
  const tl = computeTimeline(cfg);
  for (let i = 0; i < cfg.items.length; i++) {
    const dur = tl.slotDurs[i];
    const countUpDur = computeCountUpDuration(dur);
    assert.ok(countUpDur <= 0.85, `Expected countUpDur <= 0.85s, got ${countUpDur}`);
    assert.ok(countUpDur < dur * 0.58, `Expected countUpDur (${countUpDur}) < center arrival (${dur * 0.58})`);
  }

  // Verify exact final dataset values across fractional and large integers
  assert.equal(computeCounterStepValue(32.7, 72.6, 1), 72.6);
  assert.equal(formatStableCounterValue(72.6, 72.6), '72.6');
  assert.equal(computeCounterStepValue(100, 123.5, 1), 123.5);
  assert.equal(formatStableCounterValue(123.5, 123.5), '123.5');
  assert.equal(computeCounterStepValue(1413, 1477, 1), 1477);
  assert.equal(formatStableCounterValue(1477, 1477), '1,477');
});

test('computeBokehFocusDistance keeps focused pillar face inside zero-blur focus plane', () => {
  // Camera looking forward (-Z) and slightly down from (0, 12, 20) toward pillar front at (0, 8, 2)
  const rawDx = 0;
  const rawDy = 8 - 12;
  const rawDz = 2 - 20;
  const len = Math.hypot(rawDx, rawDy, rawDz);
  const camDir = { x: rawDx / len, y: rawDy / len, z: rawDz / len };
  const focus = computeBokehFocusDistance(
    { x: 0, y: 12, z: 20 },
    camDir,
    { x: 0, y: 8, z: 2 }
  );
  assert.ok(Math.abs(focus - len) < 1e-6);

  // Verify behind-camera target clamps safely to minimum 4.0m
  const behindFocus = computeBokehFocusDistance(
    { x: 0, y: 12, z: 20 },
    { x: 0, y: 0, z: -1 },
    { x: 0, y: 12, z: 30 }
  );
  assert.equal(behindFocus, 4.0);

  // Verify subtle grade/vignette defaults keep highlights bright and edges clean
  assert.ok(CinematicGradeVignetteShader.uniforms.uVignetteStrength.value <= 0.25);
  assert.ok(CinematicGradeVignetteShader.uniforms.uContrast.value > 1.0);
});

test('buildAudioCueSchedule triggers whoosh between all pillars, deeper impact for Top 3, and synchronized ticks', () => {
  const cfg = PRESETS.populousCountries;
  const tl = computeTimeline(cfg);
  const cues = buildAudioCueSchedule(cfg);

  const whooshes = cues.filter((c) => c.type === 'whoosh');
  assert.equal(whooshes.length, cfg.items.length);

  const impacts = cues.filter((c) => c.type === 'impact');
  assert.equal(impacts.length, 3);
  assert.deepEqual(
    impacts.map((c) => c.slotIndex),
    [cfg.items.length - 3, cfg.items.length - 2, cfg.items.length - 1]
  );
  // #1 deepest pitch < #2 < #3
  assert.ok(impacts[2].pitch < impacts[1].pitch && impacts[1].pitch < impacts[0].pitch);

  // Every count-up tick finishes strictly inside 1s and before pillar center arrival
  for (let i = 0; i < cfg.items.length; i++) {
    const slotTicks = cues.filter((c) => c.type === 'tick' && c.slotIndex === i);
    assert.equal(slotTicks.length, 8);
    const maxOffset = Math.max(...slotTicks.map((tCue) => tCue.when - tl.slotStarts[i]));
    assert.ok(maxOffset <= 1.0);
    assert.ok(maxOffset < tl.slotDurs[i] * 0.58);
  }
});

test('buildFixedTimestepFramePlan produces exact uniform frame intervals without drift or dropped frames', () => {
  const plan60 = buildFixedTimestepFramePlan(12.5, 60);
  assert.equal(plan60.totalFrames, 750);
  assert.ok(Math.abs(plan60.frameDuration - 1 / 60) < 1e-9);
  assert.equal(plan60.timestampForFrame(0), 0);
  assert.ok(Math.abs(plan60.timestampForFrame(60) - 1.0) < 1e-9);
  assert.ok(Math.abs(plan60.timestampForFrame(749) - 749 / 60) < 1e-9);

  const plan30 = buildFixedTimestepFramePlan(10.0, 30);
  assert.equal(plan30.totalFrames, 300);
  assert.ok(Math.abs(plan30.frameDuration - 1 / 30) < 1e-9);
});

test('applyCameraControlOverride and evaluateCameraWithControls apply zoom, yaw, pitch, and manual lock accurately', () => {
  const basePose = {
    pos: [0, 10, 20] as [number, number, number],
    look: [0, 6, 0] as [number, number, number],
  };

  // Exact identity when at defaults
  assert.deepEqual(applyCameraControlOverride(basePose, DEFAULT_CAMERA_CONTROL), basePose);

  // Zoom = 2.0 halves orbital distance to look point
  const zoomedIn = applyCameraControlOverride(basePose, {
    ...DEFAULT_CAMERA_CONTROL,
    zoom: 2.0,
  });
  const baseDist = Math.hypot(0, 4, 20);
  const zoomedDist = Math.hypot(
    zoomedIn.pos[0] - basePose.look[0],
    zoomedIn.pos[1] - basePose.look[1],
    zoomedIn.pos[2] - basePose.look[2]
  );
  assert.ok(Math.abs(zoomedDist - baseDist * 0.5) < 1e-4);

  // Positive horizontal yaw swings camera to +X side around look target
  const yawed = applyCameraControlOverride(basePose, {
    ...DEFAULT_CAMERA_CONTROL,
    horizontalAngle: 35,
  });
  assert.ok(yawed.pos[0] > 8 && yawed.pos[2] < 20);

  // Strong downward pitch still keeps camera safely above the reflective floor (y >= 0.85)
  const lowPitch = applyCameraControlOverride(
    { pos: [0, 3, 12], look: [0, 2, 0] },
    { ...DEFAULT_CAMERA_CONTROL, verticalAngle: -30 }
  );
  assert.ok(lowPitch.pos[1] >= 0.85);

  // evaluateCameraWithControls manual overview (-1) & locked pillar index
  const cfg = PRESETS.populousCountries;
  const tl = computeTimeline(cfg);
  const minVal = Math.min(...cfg.items.map((d) => d.value));
  const maxVal = Math.max(...cfg.items.map((d) => d.value));
  const dims = cfg.items.map((d) =>
    computePillarDimensions(d.value, minVal, maxVal, cfg.scaleCurve, {
      theme: cfg.theme,
      unitSuffix: cfg.unitSuffix,
    })
  );
  const heights = dims.map((d) => d.height);
  const widthScales = dims.map((d) => d.widthScale);
  const placements = computeAllPillarPlacements(dims, cfg.cameraLayout);

  const manualOverview = evaluateCameraWithControls(
    0.5,
    tl,
    heights,
    placements,
    cfg.items,
    cfg.cameraLayout,
    false,
    16 / 9,
    widthScales,
    cfg.theme,
    { mode: 'manual', zoom: 1.0, horizontalAngle: 0, verticalAngle: 0, targetIndex: -1 }
  );
  const expectedOverview = computeAllPillarsOverviewPose(
    heights,
    placements,
    16 / 9,
    widthScales,
    false,
    cfg.theme
  );
  assert.deepEqual(manualOverview, expectedOverview);

  const lockedLast = evaluateCameraWithControls(
    0.5,
    tl,
    heights,
    placements,
    cfg.items,
    cfg.cameraLayout,
    false,
    16 / 9,
    widthScales,
    cfg.theme,
    {
      mode: 'manual',
      zoom: 1.25,
      horizontalAngle: 15,
      verticalAngle: 5,
      targetIndex: cfg.items.length - 1,
    }
  );
  assert.ok(Math.abs(lockedLast.look[0] - placements[cfg.items.length - 1].x) < 4.0);
});

test('3D procedural font metrics keep tabular digits fixed-width and center text symmetrically', () => {
  const adv0 = getGlyphAdvance('0');
  for (const d of ['1', '2', '3', '4', '5', '6', '7', '8', '9']) {
    assert.equal(getGlyphAdvance(d), adv0, `Digit ${d} should match tabular advance`);
  }

  const numA = measureText3DWidth('1,477');
  const numB = measureText3DWidth('8,900');
  assert.ok(Math.abs(numA - numB) < 1e-9, 'Equal-pattern numbers share exact 3D width');

  const layout = layoutText3DChars('MILLION', 0.065);
  assert.equal(layout.chars.length, 7);
  assert.ok(Math.abs(layout.chars[0].offsetX + layout.totalWidth * 0.5) < 1e-9);
  for (let i = 1; i < layout.chars.length; i++) {
    assert.ok(layout.chars[i].offsetX > layout.chars[i - 1].offsetX);
  }
});

test('Bold Tiles default theme enforces adjacent distinct colors, 0.7 depth, 0.2 gap, FOV 32 framing, 5s opening & 3s overview hold', () => {
  const cfg = PRESETS.populousCountries;
  assert.equal(cfg.theme, 'boldTiles');
  assert.equal(hasBoldTilesPopulationOpening(cfg), true);

  const tl = computeTimeline(cfg);
  assert.equal(tl.scaleDur, 5.0, 'Population opening runs 5.0 seconds');
  assert.equal(getActAtTime(0.5, tl, cfg.scaleIntro.enabled), 'scale');
  assert.equal(getActAtTime(4.9, tl, cfg.scaleIntro.enabled), 'scale');
  assert.equal(getActAtTime(5.1, tl, cfg.scaleIntro.enabled), 'pillars');

  const colors = resolveBoldTileColors(cfg.items);
  assert.equal(colors.length, cfg.items.length);
  for (let i = 1; i < colors.length; i++) {
    assert.equal(
      areBoldTileColorsTooClose(colors[i - 1], colors[i]),
      false,
      `Adjacent pillars ${i - 1} (${colors[i - 1]}) and ${i} (${colors[i]}) must differ`
    );
  }

  const minVal = Math.min(...cfg.items.map((d) => d.value));
  const maxVal = Math.max(...cfg.items.map((d) => d.value));
  const dims = cfg.items.map((d) =>
    computePillarDimensions(d.value, minVal, maxVal, cfg.scaleCurve, {
      theme: cfg.theme,
      unitSuffix: cfg.unitSuffix,
    })
  );
  const placements = computeAllPillarPlacements(dims, cfg.cameraLayout, cfg.theme);
  const heights = dims.map((d) => d.height);
  const widthScales = dims.map((d) => d.widthScale);

  assert.ok(Math.abs(dims[0].depth - dims[0].width * 0.7) < 1e-6);
  const gap = Math.abs(placements[1].x - placements[0].x) - (dims[0].width + dims[1].width) * 0.5;
  assert.ok(Math.abs(gap - (dims[0].width + dims[1].width) * 0.5 * 0.35) < 1e-6);

  const vertHalfTan = Math.tan(((BOLD_TILES_FOV_DEG * 0.5) * Math.PI) / 180);
  for (const aspect of [16 / 9, 9 / 16]) {
    const horizHalfTan = vertHalfTan * aspect;
    for (const idx of [0, 10, 13, 19]) {
      const hasCallout = Boolean(cfg.items[idx].callout?.trim());
      const hasBadge = Boolean(cfg.items[idx].subBadge?.trim());
      const panel = getBoldTilesPanelLayout(heights[idx], dims[idx].widthScale, aspect, hasCallout, hasBadge);
      const pose = computeCameraPoseForPillar(
        idx,
        heights[idx],
        placements[idx],
        cfg.items[idx],
        cfg.cameraLayout,
        aspect,
        dims[idx].widthScale,
        cfg.items.length,
        cfg.theme
      );

      // Manual Lock at Zoom 1.00x must match exact Auto focused pose
      const manualLockPose = evaluateCameraWithControls(
        0.5,
        tl,
        heights,
        placements,
        cfg.items,
        cfg.cameraLayout,
        false,
        aspect,
        widthScales,
        cfg.theme,
        { mode: 'manual', zoom: 1.0, horizontalAngle: 0, verticalAngle: 0, targetIndex: idx }
      );
      assert.deepEqual(manualLockPose, pose);

      const dx = pose.pos[0] - placements[idx].x;
      const dy = pose.look[1] - pose.pos[1];
      const dz = pose.pos[2] - placements[idx].z;
      const horizDist = Math.hypot(dx, dz);
      const yawDeg = (Math.atan2(dx, dz) * 180) / Math.PI;
      const pitchDeg = (Math.atan2(dy, horizDist) * 180) / Math.PI;

      assert.ok(Math.abs(yawDeg - -17) < 0.25, `Expected ~-17° -X three-quarter camera yaw showing side face, got ${yawDeg.toFixed(2)}`);
      assert.ok(pitchDeg > 0 && pitchDeg <= 22, `Expected camera looking slightly upward, got ${pitchDeg.toFixed(2)}`);
      assert.ok(pose.pos[1] >= 1.8, `Camera Y (${pose.pos[1].toFixed(2)}) must clear floor`);

      if (aspect > 1) {
        const horizSpan = 2 * horizDist * horizHalfTan;
        assert.ok(horizSpan >= dims[idx].width * 1.4, `16:9 horizontal span (${horizSpan.toFixed(1)}m) must cleanly frame focused pillar`);
      }

      const distToFront = Math.hypot(dx, pose.pos[1] - pose.look[1], dz - dims[idx].depth * 0.5);
      const distToCard = Math.hypot(dx, pose.pos[1] - pose.look[1], dz + dims[idx].depth * 0.14);
      const vertHalfSpanFront = distToFront * vertHalfTan;
      const vertHalfSpanCard = distToCard * vertHalfTan;
      const topBoundY = heights[idx] + panel.headLift + panel.cardTopOffset;
      const floorStripY = 0;
      assert.ok(pose.look[1] + vertHalfSpanCard >= topBoundY - 0.05, `Flag/rank cropped on pillar ${idx}`);
      assert.ok(pose.look[1] - vertHalfSpanFront <= floorStripY - 0.4, `Floor strip cropped on pillar ${idx}`);
      assert.equal(panel.cardW, 0, 'Red context bar card width removed');
      assert.equal(panel.cardH, 0, 'Red context bar card height removed');
      assert.equal(panel.cardTopOffset, panel.rankTopMaxOffset, 'No empty red-bar headroom above rank');
    }
  }

  // Final 3 seconds of spotlight hold steady 90% wide shot
  const pHoldStart = evaluateCameraAtTime(tl.outroStart - 2.9, tl, heights, placements, cfg.items, cfg.cameraLayout, false, 16 / 9, widthScales, cfg.theme);
  const pHoldEnd = evaluateCameraAtTime(tl.outroStart - 0.1, tl, heights, placements, cfg.items, cfg.cameraLayout, false, 16 / 9, widthScales, cfg.theme);
  assert.ok(Math.hypot(pHoldEnd.pos[0] - pHoldStart.pos[0], pHoldEnd.pos[1] - pHoldStart.pos[1], pHoldEnd.pos[2] - pHoldStart.pos[2]) < 1e-4, 'Final 3s ending pose holds steady');
});

test('PRESETS.mostSpokenLanguages clears foreground rows on every Row 1 and Row 2 focused pillar', () => {
  const cfg = PRESETS.mostSpokenLanguages;
  assert.equal(cfg.items.length, 30);
  assert.equal(cfg.secondsPerItem, 2);
  const tl = computeTimeline(cfg);

  const minVal = Math.min(...cfg.items.map((d) => d.value));
  const maxVal = Math.max(...cfg.items.map((d) => d.value));
  const dims = cfg.items.map((d) =>
    computePillarDimensions(d.value, minVal, maxVal, cfg.scaleCurve, {
      theme: cfg.theme,
      unitSuffix: cfg.unitSuffix,
    })
  );
  const placements = computeAllPillarPlacements(dims, cfg.cameraLayout, cfg.theme);
  const heights = dims.map((d) => d.height);
  const widthScales = dims.map((d) => d.widthScale);

  for (const aspect of [16 / 9, 9 / 16]) {
    for (let i = 10; i < cfg.items.length; i++) {
      const pose = computeCameraPoseForPillar(
        i,
        heights[i],
        placements[i],
        cfg.items[i],
        cfg.cameraLayout,
        aspect,
        widthScales[i],
        cfg.items.length,
        cfg.theme
      );
      const prevRowZ = placements[i - 10].z - dims[i - 10].depth * 0.5;
      assert.ok(
        pose.pos[2] < prevRowZ - 0.8,
        `Aspect ${aspect.toFixed(2)} pillar #${i} (${cfg.items[i].name}) camZ ${pose.pos[2].toFixed(2)} must stay behind previous row back ${prevRowZ.toFixed(2)}`
      );
    }

    const overview = evaluateCameraAtTime(
      tl.outroStart - 0.5,
      tl,
      heights,
      placements,
      cfg.items,
      cfg.cameraLayout,
      false,
      aspect,
      widthScales,
      cfg.theme
    );
    assert.ok(overview.pos[2] > 20, 'Overview camera pulls cleanly in front of all 3 rows');
  }
});

test('computeValueRanks ranks largest as #1 and smallest last across arbitrary values, counts, and # glyph layout', () => {
  // Unsorted custom items update ranks automatically from data values
  const customRanks = computeValueRanks([
    { name: 'Mid', country: 'USA', value: 420, accentColor: '#000' },
    { name: 'Smallest', country: 'UK', value: 12, accentColor: '#000' },
    { name: 'Top', country: 'India', value: 999, accentColor: '#000' },
    { name: 'Second', country: 'China', value: 750, accentColor: '#000' },
  ]);
  assert.deepEqual(customRanks, [3, 4, 1, 2]);

  // Works on every built-in preset & item count
  for (const preset of Object.values(PRESETS)) {
    const ranks = computeValueRanks(preset.items);
    assert.equal(ranks.length, preset.items.length);
    const maxVal = Math.max(...preset.items.map((it) => it.value));
    const minVal = Math.min(...preset.items.map((it) => it.value));
    const firstIdx = ranks.indexOf(1);
    const lastIdx = ranks.indexOf(preset.items.length);
    assert.equal(preset.items[firstIdx].value, maxVal);
    assert.equal(preset.items[lastIdx].value, minVal);
  }

  // '#' glyph has valid non-zero advance and symmetrical multi-char layout
  const rankLayout = layoutText3DChars('#12', 0.055);
  assert.equal(rankLayout.chars.length, 3);
  assert.equal(rankLayout.chars[0].char, '#');
  assert.ok(getGlyphAdvance('#') > 0.65);

  // Stack order on both Bold Tiles & Legacy: flag -> rank number (red context bar removed)
  for (const aspect of [16 / 9, 9 / 16]) {
    const boldPanel = getBoldTilesPanelLayout(14.5, 1.0, aspect, true, true);
    assert.ok(boldPanel.rankBottomOffset > boldPanel.poleH + 0.2, 'Rank sits clearly above Bold Tiles rooftop flag');
    assert.equal(boldPanel.cardH, 0, 'Red context bar removed from Bold Tiles');
    assert.equal(boldPanel.cardTopOffset, boldPanel.rankTopMaxOffset, 'No empty space above Bold Tiles rank');
    assert.ok(boldPanel.numberScale >= 1.2, 'Bold Tiles front number uses 0.26*W height');

    const legacyLayout = getCalloutCardLayout(true, true, aspect, 1.2);
    assert.ok(legacyLayout.rankBottomY > legacyLayout.flagClearTopY + 0.2, 'Rank sits clearly above legacy rooftop flag');
  }
});

test('splitDisplayUnitSuffix places compact magnitude letter beside number and keeps unit label below', () => {
  assert.deepEqual(splitDisplayUnitSuffix('M PLAYERS'), {
    numberSuffix: 'M',
    unitLine: 'PLAYERS',
  });
  assert.deepEqual(splitDisplayUnitSuffix('M'), {
    numberSuffix: 'M',
    unitLine: '',
  });
  assert.deepEqual(splitDisplayUnitSuffix('B DOLLARS'), {
    numberSuffix: 'B',
    unitLine: 'DOLLARS',
  });
  assert.deepEqual(splitDisplayUnitSuffix('MILLION'), {
    numberSuffix: '',
    unitLine: 'MILLION',
  });
  assert.deepEqual(splitDisplayUnitSuffix('TITLES'), {
    numberSuffix: '',
    unitLine: 'TITLES',
  });
});

test('rooftop flag shrinks proportionally on large/wide pillars while preserving 3:2 landscape ratio and 0.5x-3.0x slider', () => {
  for (const aspect of [16 / 9, 9 / 16]) {
    const baseBold = getBoldTilesPanelLayout(14.5, 1.0, aspect, true, true, 1.0);
    assert.ok(
      Math.abs(baseBold.poleFlagW - baseBold.shaftW * 0.5) < 1e-6,
      `Standard rooftop flag (${baseBold.poleFlagW}) should be 50% of base pillar width`
    );
    assert.ok(Math.abs(baseBold.poleFlagW / baseBold.poleFlagH - 5 / 3) < 1e-5, 'Default rooftop flag ratio should be rectangular 5:3');
    assert.ok(baseBold.poleH >= baseBold.poleFlagH + 0.08 * baseBold.shaftW - 1e-5, 'Pole clears flag height');

    const wideBold = getBoldTilesPanelLayout(48.0, 2.8, aspect, true, true, 1.0);
    assert.ok(
      wideBold.poleFlagW > baseBold.poleFlagW * 1.8 && wideBold.poleFlagW < 8.6,
      `Wide tower rooftop flag (${wideBold.poleFlagW}) should scale larger than normal pillar without ballooning`
    );
    assert.ok(
      wideBold.poleFlagW / wideBold.shaftW < baseBold.poleFlagW / baseBold.shaftW,
      'Large wide towers must damp flag-to-pillar width ratio downward'
    );

    const scaledBold = getBoldTilesPanelLayout(14.5, 1.0, aspect, true, true, 2.2);
    assert.ok(Math.abs(scaledBold.poleFlagW - baseBold.poleFlagW * 2.2) < 1e-6);
    assert.ok(scaledBold.poleH >= baseBold.poleH);
    assert.ok(scaledBold.rankBottomOffset > scaledBold.poleH + 0.2);

    const baseLegacy = getCalloutCardLayout(true, true, aspect, 1.2, 1, 1, 1.0);
    const scaledLegacy = getCalloutCardLayout(true, true, aspect, 1.2, 1, 1, 2.5);
    assert.ok(scaledLegacy.flagClearTopY > baseLegacy.flagClearTopY);
    assert.ok(scaledLegacy.rankBottomY > scaledLegacy.flagClearTopY + 0.2);
  }

  const validated = validateTemplateConfig({
    ...PRESETS.populousCountries,
    flagSizeScale: 99,
    flagStyle: 'flatBanner',
  });
  assert.equal(validated.ok, true);
  if (validated.ok) {
    assert.equal(validated.data.flagSizeScale, 3.0);
    assert.equal(validated.data.flagStyle, 'flatBanner');
  }
});

test('usStatesGdp2025 preserves 3:50 timeline, L->R singleRow path, Vermont unranked badge, and Billion/Trillion formatting', () => {
  const cfg = PRESETS.usStatesGdp2025;
  assert.ok(cfg);
  const tl = computeTimeline(cfg);
  assert.equal(tl.introDur, 12);
  assert.equal(tl.pillarStart, 12);
  assert.deepEqual(tl.slotDurs, [8, 12, 12, 14, 14, 16, 16, 20, 24, 28, 40]);
  assert.equal(tl.totalDuration, 230); // 3m 50s
  assert.equal(tl.outroStart, 221.5);
  assert.equal(getActAtTime(3, tl, cfg.scaleIntro.enabled), 'intro');
  assert.equal(getActAtTime(12, tl, cfg.scaleIntro.enabled), 'pillars');

  const dims = cfg.items.map((it) =>
    computePillarDimensions(it.value, cfg.items[0].value, cfg.items[10].value, cfg.scaleCurve, {
      theme: cfg.theme,
    })
  );
  const placements = computeAllPillarPlacements(
    dims,
    cfg.cameraLayout,
    cfg.theme,
    cfg.panDirection
  );
  for (let i = 1; i < placements.length; i++) {
    assert.ok(
      placements[i].x > placements[i - 1].x,
      `Expected left-to-right placement at ${i}: ${placements[i].x} > ${placements[i - 1].x}`
    );
  }

  const displayRanks = computeDisplayRanks(cfg.items);
  assert.deepEqual(displayRanks, [null, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);

  assert.deepEqual(formatDynamicMoneyValue(48.4), { numText: '48.4', unitLine: 'BILLION' });
  assert.deepEqual(formatDynamicMoneyValue(893.8), { numText: '893.8', unitLine: 'BILLION' });
  assert.deepEqual(formatDynamicMoneyValue(1056.4), { numText: '1.06', unitLine: 'TRILLION' });
  assert.deepEqual(formatDynamicMoneyValue(2904.4), { numText: '2.90', unitLine: 'TRILLION' });
  assert.deepEqual(formatDynamicMoneyValue(4250.8), { numText: '4.25', unitLine: 'TRILLION' });
});

test('topFootballClubs2026 preserves 2026 Forbes order, sub-billion 3-decimal precision, and valid Bold Tiles ranks', () => {
  const cfg = { ...PRESETS.topFootballClubs2026, cameraDirectorEnabled: false };
  assert.ok(cfg);
  assert.equal(cfg.items.length, 30);
  const tl = computeTimeline(cfg);
  assert.ok(tl.totalDuration > 80 && tl.totalDuration < 120);
  const ranks = computeDisplayRanks(cfg.items);
  assert.equal(ranks[0], 30);
  assert.equal(ranks[29], 1);
  assert.equal(formatStableCounterValue(0.855, 0.855), '0.855');
  assert.equal(formatStableCounterValue(2.95, 2.95), '2.95');
  assert.equal(formatStableCounterValue(9.5, 9.5), '9.5');
});

test('richestCountries2026 preserves 50-country 2026 IMF nominal GDP ranking and dynamic Billion/Trillion display', () => {
  const cfg = { ...PRESETS.richestCountries2026, cameraDirectorEnabled: false };
  assert.ok(cfg);
  assert.equal(cfg.items.length, 50);
  const tl = computeTimeline(cfg);
  assert.ok(tl.totalDuration >= 100 && tl.totalDuration <= 150);
  const ranks = computeDisplayRanks(cfg.items);
  assert.equal(ranks[0], 50);
  assert.equal(ranks[49], 1);
  assert.deepEqual(formatDynamicMoneyValue(cfg.items[0].value), { numText: '338.6', unitLine: 'BILLION' });
  assert.deepEqual(formatDynamicMoneyValue(cfg.items[28].value), { numText: '1.02', unitLine: 'TRILLION' });
  assert.deepEqual(formatDynamicMoneyValue(cfg.items[49].value), { numText: '32.64', unitLine: 'TRILLION' });
});

test('mostValuableFootballers2026 keeps 30 players in ascending Euro market value order', () => {
  const cfg = { ...PRESETS.mostValuableFootballers2026, cameraDirectorEnabled: false };
  assert.ok(cfg);
  assert.equal(cfg.items.length, 30);
  assert.equal(cfg.unitPrefix, '€');
  assert.equal(cfg.unitSuffix, 'MILLION');
  const tl = computeTimeline(cfg);
  assert.ok(tl.totalDuration >= 80 && tl.totalDuration <= 120);
  const ranks = computeDisplayRanks(cfg.items);
  assert.equal(ranks[29], 1);
  assert.equal(ranks[28], 2);
});

test('currency-prefixed MILLION datasets (£, $, €) never trigger the Bold Tiles people opening', () => {
  for (const preset of [
    PRESETS.topFootballTransfers2026,
    PRESETS.highestPaidFootballers2026,
    PRESETS.mostValuableFootballers2026,
  ]) {
    assert.equal(hasBoldTilesPopulationOpening(preset), false);
    const tl = computeTimeline(preset);
    if (tl.isUnitCubeIntro) {
      assert.equal(tl.scaleDur, 5.0);
      assert.equal(getActAtTime(0, tl, preset.scaleIntro.enabled), 'scale');
      const tlOff = computeTimeline({ ...preset, unitCubeIntroEnabled: false });
      assert.equal(tlOff.scaleDur, 0);
      assert.equal(tlOff.pillarStart, 0);
    } else {
      assert.equal(tl.scaleDur, 0);
      assert.equal(tl.pillarStart, 0);
      assert.equal(getActAtTime(0, tl, preset.scaleIntro.enabled), 'pillars');
    }
  }
});
