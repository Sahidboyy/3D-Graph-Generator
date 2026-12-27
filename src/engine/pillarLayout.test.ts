import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../data/presets';
import { computeAllPillarHeightPlan } from './heightModes';
import { getOrBuildCompiledCameraPath, evaluateStyledCameraAtTime } from './cameraModes';
import {
  buildPlacementOptionsFromConfig,
  computeAllPillarPlacements,
  computeLayoutFootprintBounds,
  computeMinimumPillarClearGap,
  computeReferenceCubePlacement,
  DEFAULT_PILLAR_GAP_FACTOR,
  DEFAULT_ROW_GAP_FACTOR,
  MIN_PILLAR_CLEAR_GAP,
  type PillarDimensionsLike,
} from './pillarLayout';
import { computeTimeline, validateTemplateConfig } from '../utils/timeline';
import { createFlagClothSim, updateClothSimAtTime } from '../utils/cloth';

function makeMixedDims(widths: number[], heights?: number[]): PillarDimensionsLike[] {
  return widths.map((w, i) => ({
    width: w,
    depth: w,
    height: heights ? heights[i] : 6 + i * 2.5,
    widthScale: w / 4.8,
    depthScale: w / 4.8,
  }));
}

test('width-aware spacing uses Gap * avgWidth across heterogeneous pillar widths with zero overlap', () => {
  const widths = [1.8, 2.6, 5.4, 3.2, 7.6, 4.1];
  const dims = makeMixedDims(widths);

  for (const gapFactor of [0.1, DEFAULT_PILLAR_GAP_FACTOR, 0.85, 1.5]) {
    const placements = computeAllPillarPlacements(dims, 'singleRow', {
      pillarGapFactor: gapFactor,
      panDirection: 'rightToLeft',
    });

    for (let i = 1; i < placements.length; i++) {
      const avgW = 0.5 * (dims[i - 1].width + dims[i].width);
      const expectedClear = Math.max(MIN_PILLAR_CLEAR_GAP, gapFactor * avgW);
      const actualClear = placements[i - 1].x - placements[i].x - avgW;
      assert.ok(
        Math.abs(actualClear - expectedClear) < 1e-6,
        `Gap ${gapFactor} at pair ${i - 1}->${i}: expected ${expectedClear}, got ${actualClear}`
      );
    }

    const report = computeMinimumPillarClearGap(dims, placements);
    assert.equal(report.allClear, true);
    assert.ok(report.minClearGap >= MIN_PILLAR_CLEAR_GAP);
  }
});

test('reference cube sits exactly one unit cube s0 away from the first pillar edge', () => {
  const dims = makeMixedDims([3.4, 4.8, 6.2]);
  for (const unitCubeSide of [1.0, 2.0, 3.5]) {
    const placements = computeAllPillarPlacements(dims, 'singleRow', {
      panDirection: 'rightToLeft',
    });
    const ref = computeReferenceCubePlacement(placements[0], dims[0], unitCubeSide);
    const clearEdgeGap =
      ref.x - unitCubeSide * 0.5 - (placements[0].x + dims[0].width * 0.5);
    assert.ok(
      Math.abs(clearEdgeGap - unitCubeSide) < 1e-6,
      `Expected clear edge distance ${unitCubeSide}, got ${clearEdgeGap}`
    );
    assert.equal(ref.z, placements[0].z);

    // Opposite pan direction places reference cube on left (-X) side at exact s0 distance
    const placementsLR = computeAllPillarPlacements(dims, 'singleRow', {
      panDirection: 'leftToRight',
    });
    const refLR = computeReferenceCubePlacement(placementsLR[0], dims[0], unitCubeSide);
    const clearLR =
      placementsLR[0].x - dims[0].width * 0.5 - (refLR.x + unitCubeSide * 0.5);
    assert.ok(Math.abs(clearLR - unitCubeSide) < 1e-6);
  }
});

test('Two Rows (Real Data) split & alternate modes satisfy clear row gap, stagger, rank direction, and zero overlap', () => {
  const baseCfg = PRESETS.richestFootballers;
  const plan = computeAllPillarHeightPlan(baseCfg);
  const dims = plan.dims;

  // Split mode (smaller half in Row 0, larger half in Row 1)
  const splitCfg = {
    ...baseCfg,
    cameraLayout: 'twoRows' as const,
    rowSplitMode: 'split' as const,
    rowSplitRatio: 0.5,
    rowGapFactor: DEFAULT_ROW_GAP_FACTOR,
    rowStagger: 0.5,
    rowsFollowRankDirection: true,
  };
  const splitPlacements = computeAllPillarPlacements(
    dims,
    splitCfg.cameraLayout,
    buildPlacementOptionsFromConfig(splitCfg)
  );
  const row0 = splitPlacements.filter((p) => p.row === 0);
  const row1 = splitPlacements.filter((p) => p.row === 1);
  assert.ok(row0.length > 0 && row1.length > 0);
  assert.equal(row0.length + row1.length, dims.length);
  // Contiguous rank split: Row 0 contains indices 0..row0.length-1, Row 1 contains the rest
  for (let i = 0; i < splitPlacements.length; i++) {
    assert.equal(splitPlacements[i].row, i < row0.length ? 0 : 1);
  }
  const spanForRow = (r: number) => {
    const idxs = splitPlacements.map((p, i) => (p.row === r ? i : -1)).filter((i) => i >= 0);
    const minX = Math.min(...idxs.map((i) => splitPlacements[i].x - dims[i].width * 0.5));
    const maxX = Math.max(...idxs.map((i) => splitPlacements[i].x + dims[i].width * 0.5));
    return maxX - minX;
  };
  const r0Span = spanForRow(0);
  const r1Span = spanForRow(1);
  assert.ok(
    Math.abs(r0Span - r1Span) / Math.max(r0Span, r1Span) < 0.25,
    `Expected balanced row spans, got R0=${r0Span.toFixed(1)}, R1=${r1Span.toFixed(1)}`
  );
  // Both rows continue in the same R->L direction (-1)
  assert.ok(row0.every((p) => p.dir === -1));
  assert.ok(row1.every((p) => p.dir === -1));
  // Clear Z gap between rows >= rowGapFactor * avgDepth and >= 0.05
  const splitReport = computeMinimumPillarClearGap(dims, splitPlacements);
  assert.equal(splitReport.allClear, true);
  assert.ok(splitReport.minClearGap >= MIN_PILLAR_CLEAR_GAP);
  assert.ok(splitReport.minInterRowZGap >= MIN_PILLAR_CLEAR_GAP);

  // Serpentine option flips Row 1 direction
  const serpPlacements = computeAllPillarPlacements(dims, 'twoRows', {
    ...buildPlacementOptionsFromConfig(splitCfg),
    rowsFollowRankDirection: false,
  });
  const serpRow1 = serpPlacements.filter((p) => p.row === 1);
  assert.ok(serpRow1.every((p) => p.dir === 1));
  assert.equal(computeMinimumPillarClearGap(dims, serpPlacements).allClear, true);

  // Alternate mode sends even indices to Row 0 and odd indices to Row 1
  const altCfg = {
    ...splitCfg,
    rowSplitMode: 'alternate' as const,
    backRowScaleBoost: 1.2,
    rowGapFactor: 0,
  };
  const altPlacements = computeAllPillarPlacements(
    dims,
    altCfg.cameraLayout,
    buildPlacementOptionsFromConfig(altCfg)
  );
  for (let i = 0; i < altPlacements.length; i++) {
    assert.equal(altPlacements[i].row, i % 2);
    assert.equal(altPlacements[i].scaleBoost, i % 2 === 1 ? 1.2 : 1.0);
  }
  const altReport = computeMinimumPillarClearGap(dims, altPlacements);
  assert.equal(altReport.allClear, true, 'RowGap=0 still keeps >= 0.05 clear gap');
});

test('Three Rows distributes pillars cleanly across 3 rows with zero overlap under extreme stagger and scale boost', () => {
  const baseCfg = PRESETS.highestPaidFootballers2026;
  const plan = computeAllPillarHeightPlan(baseCfg);
  const dims = plan.dims;

  for (const rowSplitMode of ['split', 'alternate'] as const) {
    for (const stagger of [0, 0.5, 1.0]) {
      for (const boost of [0.9, 1.0, 1.3]) {
        const cfg = {
          ...baseCfg,
          cameraLayout: 'threeRows' as const,
          rowSplitMode,
          rowStagger: stagger,
          backRowScaleBoost: boost,
          rowGapFactor: 0.25,
          pillarGapFactor: 0.35,
        };
        const placements = computeAllPillarPlacements(
          dims,
          cfg.cameraLayout,
          buildPlacementOptionsFromConfig(cfg)
        );
        const rowsPresent = new Set(placements.map((p) => p.row));
        assert.deepEqual(Array.from(rowsPresent).sort(), [0, 1, 2]);
        const report = computeMinimumPillarClearGap(dims, placements);
        assert.equal(
          report.allClear,
          true,
          `Overlap detected for threeRows mode=${rowSplitMode} stagger=${stagger} boost=${boost}: minGap=${report.minClearGap}`
        );
      }
    }
  }
});

test('layout footprint bounds and camera spline handle Single Row, Two Rows, and Three Rows smoothly without occluding back-row pillars', () => {
  const baseCfg = PRESETS.highestPaidFootballers2026;
  for (const cameraLayout of ['singleRow', 'twoRows', 'threeRows'] as const) {
    const cfg = { ...baseCfg, cameraLayout };
    const validated = validateTemplateConfig(cfg);
    assert.equal(validated.ok, true);

    const plan = computeAllPillarHeightPlan(cfg);
    const placements = computeAllPillarPlacements(
      plan.dims,
      cfg.cameraLayout,
      buildPlacementOptionsFromConfig(cfg)
    );
    const bounds = computeLayoutFootprintBounds(
      plan.dims,
      placements,
      plan.unitCubeSide,
      plan.keepReferenceCube
    );
    assert.ok(bounds.maxSpan > 20);
    assert.ok(bounds.maxH > 5);

    const tl = computeTimeline(cfg);
    const heights = plan.dims.map((d) => d.height);
    const widthScales = plan.dims.map((d) => d.widthScale);
    const path = getOrBuildCompiledCameraPath(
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
    assert.ok(path.samples.length > 50);

    // Inspect back-row pillars (row >= 1) during hold and ensure camera stays in front (+Z) of target pillar
    for (let i = 0; i < placements.length; i++) {
      const midT = tl.slotStarts[i] + tl.slotDurs[i] * 0.5;
      const frame = evaluateStyledCameraAtTime(
        midT,
        cfg,
        tl,
        heights,
        placements,
        cfg.items,
        cfg.cameraLayout,
        cfg.scaleIntro.enabled,
        16 / 9,
        widthScales,
        undefined,
        path
      );
      assert.ok(
        frame.pose.pos[2] > placements[i].z + 2.0,
        `Camera should stay in front of pillar ${i} (layout=${cameraLayout})`
      );
      assert.ok(
        Number.isFinite(frame.pose.pos[0]) &&
          Number.isFinite(frame.pose.pos[1]) &&
          Number.isFinite(frame.pose.pos[2])
      );
    }
  }
});

test('10, 20, 30, and 50 pillars in Two Rows & Three Rows stay start-aligned, staggered, depth-spaced, and overlap-free', () => {
  const datasets = [
    { name: '10', cfg: { ...PRESETS.populousCountries, items: PRESETS.populousCountries.items.slice(0, 10) } },
    { name: '20', cfg: PRESETS.populousCountries },
    { name: '30', cfg: PRESETS.highestPaidFootballers2026 },
    { name: '50-tech', cfg: PRESETS.techGiants2026 },
  ];

  for (const ds of datasets) {
    const singlePlan = computeAllPillarHeightPlan({ ...ds.cfg, cameraLayout: 'singleRow' });

    for (const cameraLayout of ['twoRows', 'threeRows'] as const) {
      const cfgPlan = computeAllPillarHeightPlan({ ...ds.cfg, cameraLayout });
      // Never normalize pillar sizes independently per row
      assert.deepEqual(cfgPlan.dims, singlePlan.dims, `${ds.name} ${cameraLayout} altered dims vs singleRow`);

      for (const rowSplitMode of ['split', 'alternate'] as const) {
        const cfg = {
          ...ds.cfg,
          cameraLayout,
          rowSplitMode,
          rowGapFactor: DEFAULT_ROW_GAP_FACTOR,
          rowStagger: 0.5,
          rowsFollowRankDirection: true,
          backRowScaleBoost: 1.0,
        };
        const placements = computeAllPillarPlacements(
          cfgPlan.dims,
          cameraLayout,
          buildPlacementOptionsFromConfig(cfg)
        );

        const numRows = cameraLayout === 'twoRows' ? 2 : 3;
        const rows = Array.from({ length: numRows }, (_, r) => placements.filter((p) => p.row === r));
        assert.ok(rows.every((r) => r.length > 0), `${ds.name} ${cameraLayout}/${rowSplitMode} missing row`);

        // Compute Row 0 first pitch
        const r0 = rows[0];
        const firstPitch0 = r0.length > 1 ? Math.abs(r0[1].x - r0[0].x) : cfgPlan.dims[0].width * 1.35;

        // Every back row starts aligned relative to Row 0's start edge with progressive stagger
        // (never jumping +75u off to the opposite side on Real Comparison datasets)
        for (let r = 1; r < numRows; r++) {
          const expectedStagger =
            numRows === 3 ? (r * 0.5 * 2) / 3 : 0.5;
          const expectedStartX = r0[0].x - expectedStagger * firstPitch0;
          assert.ok(
            Math.abs(rows[r][0].x - expectedStartX) < 1e-6,
            `${ds.name} ${cameraLayout}/${rowSplitMode} R${r} startX=${rows[r][0].x.toFixed(2)} !== expected ${expectedStartX.toFixed(2)}`
          );
          assert.ok(rows[r][0].z < rows[r - 1][0].z, `R${r} must sit behind R${r - 1}`);
          assert.ok(rows[r].every((p) => p.dir === -1), `R${r} must preserve R->L rank direction`);
        }

        const report = computeMinimumPillarClearGap(cfgPlan.dims, placements);
        assert.equal(
          report.allClear,
          true,
          `${ds.name} ${cameraLayout}/${rowSplitMode} overlap: minClearGap=${report.minClearGap}`
        );
        assert.ok(report.minInterRowZGap >= MIN_PILLAR_CLEAR_GAP);

        // Real Comparison 50-item split mode must balance row widths (no huge empty front-row void)
        if (ds.name === '50-tech' && rowSplitMode === 'split') {
          const spans = rows.map((_, r) => {
            const idxs = placements.map((p, i) => (p.row === r ? i : -1)).filter((i) => i >= 0);
            const minX = Math.min(...idxs.map((i) => placements[i].x - cfgPlan.dims[i].width * 0.5));
            const maxX = Math.max(...idxs.map((i) => placements[i].x + cfgPlan.dims[i].width * 0.5));
            return maxX - minX;
          });
          const imbalance = (Math.max(...spans) - Math.min(...spans)) / Math.max(...spans);
          assert.ok(
            imbalance < 0.1,
            `50-tech ${cameraLayout} split row spans imbalanced (${spans.map((s) => s.toFixed(1)).join(' vs ')})`
          );
        }
      }
    }
  }
});

test('waving cloth flags maintain natural horizontal proportions across 3:2, 4:3, 2:1, and Nepal silhouettes', () => {
  const cases: Array<[string, number, number, number, number]> = [
    ['3:2 default', 2.16, 1.44, 1.40, 1.56],
    ['4:3', 2.16, 1.62, 1.26, 1.40],
    ['2:1', 2.16, 1.08, 1.84, 2.08],
    ['Nepal 0.82', 1.28, 1.56, 0.77, 0.87],
    ['Large 3:2', 6.0, 4.0, 1.40, 1.56],
  ];
  for (const [label, w, h, minAR, maxAR] of cases) {
    const sim = createFlagClothSim(w, h, 20, 12, 0.4);
    for (let t = 0; t <= 4.0; t += 1 / 30) updateClothSimAtTime(sim, t);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < sim.pos.length; i += 3) {
      minX = Math.min(minX, sim.pos[i]);
      maxX = Math.max(maxX, sim.pos[i]);
      minY = Math.min(minY, sim.pos[i + 1]);
      maxY = Math.max(maxY, sim.pos[i + 1]);
      minZ = Math.min(minZ, sim.pos[i + 2]);
      maxZ = Math.max(maxZ, sim.pos[i + 2]);
    }
    const ar = (maxX - minX) / Math.max(1e-6, maxY - minY);
    const waveZ = maxZ - minZ;
    assert.ok(ar >= minAR && ar <= maxAR, `${label} settled AR=${ar.toFixed(2)} outside [${minAR}, ${maxAR}]`);
    assert.ok(waveZ > w * 0.08, `${label} lost cloth waving motion (waveZ=${waveZ.toFixed(3)})`);
  }
});
