import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PRESETS } from '../data/presets';
import { computeAllPillarHeightPlan, DEFAULT_MAX_HEIGHT } from './heightModes';
import {
  computePillarLabelLayout,
  computeRooftopFlagWidth,
  MAX_ROOF_FLAG_BASE_WIDTH,
} from './pillarLabels';
import {
  DEFAULT_PILLAR_RELIEF_DEPTH,
  DEFAULT_PILLAR_RELIEF_TEXTURE,
  PILLAR_RELIEF_TEXTURE_OPTIONS,
  resolveEffectiveLook,
} from './lookStyles';
import { getReliefTexturePhotoSet } from './lookMaterials';
import { validateTemplateConfig } from '../utils/timeline';

test('Fix 1: Rooftop flag size scales linearly with pillar width like the 3D rank number', () => {
  assert.equal(MAX_ROOF_FLAG_BASE_WIDTH, Number.POSITIVE_INFINITY);

  const widths = [3, 6, 12, 24, 36];
  const layouts = widths.map((w) =>
    computePillarLabelLayout({
      pillarWidth: w,
      pillarDepth: w,
      pillarHeight: w * 2.2,
      isFlag: false,
      roofFlagAspectRatio: 1.6,
    })
  );

  const firstRatioFlag = layouts[0].poleFlagW / widths[0];
  const firstRatioRank = layouts[0].rankHeight / widths[0];
  for (let i = 0; i < widths.length; i++) {
    const l = layouts[i];
    const w = widths[i];
    assert.ok(
      Math.abs(l.poleFlagW - computeRooftopFlagWidth(w, 1.0)) < 1e-6,
      `poleFlagW mismatch at W=${w}`
    );
    assert.ok(
      Math.abs(l.poleFlagW / w - firstRatioFlag) < 1e-6,
      `Flag ratio drifted at W=${w}: ${l.poleFlagW / w} vs ${firstRatioFlag}`
    );
    assert.ok(
      Math.abs(l.rankHeight / w - firstRatioRank) < 1e-6,
      `Rank ratio drifted at W=${w}: ${l.rankHeight / w} vs ${firstRatioRank}`
    );
    assert.ok(
      Math.abs(l.poleFlagW / l.rankHeight - layouts[0].poleFlagW / layouts[0].rankHeight) < 1e-6,
      `Flag/rank proportion drifted at W=${w}`
    );
  }
});

test('Fix 2: Doubling Rows has no pancake/width explosion after rank #26 and keeps volumeCheck = 1.00', () => {
  const presets = [
    PRESETS.mostPlayedRobloxGames,
    PRESETS.populousCountries,
    PRESETS.techGiants2026,
  ];

  for (const preset of presets) {
    const plan = computeAllPillarHeightPlan({
      ...preset,
      scaleCurve: 'doublingRows',
      doublingRowSize: 5,
      doublingRowWidthFactor: 2.0,
    });
    assert.equal(plan.mode, 'doublingRows');
    const n = plan.dims.length;
    assert.ok(
      Math.abs(plan.dims[n - 1].height - DEFAULT_MAX_HEIGHT) < 0.05,
      `${preset.title}: #1 height (${plan.dims[n - 1].height}) should equal DEFAULT_MAX_HEIGHT (${DEFAULT_MAX_HEIGHT})`
    );

    // Verify no row jump explodes (>2.4x step) and volumeCheck == 1.00 on every pillar
    for (let i = 0; i < n; i++) {
      assert.ok(
        Math.abs(plan.debugRows[i].volumeCheck - 1.0) < 1e-4,
        `${preset.title} item ${i}: volumeCheck = ${plan.debugRows[i].volumeCheck}`
      );
      if (i > 0) {
        const wPrev = plan.dims[i - 1].width;
        const wCur = plan.dims[i].width;
        assert.ok(wCur >= wPrev - 1e-6, `${preset.title} width shrank at index ${i}: ${wCur} < ${wPrev}`);
        assert.ok(
          wCur / Math.max(1e-6, wPrev) <= 2.25,
          `${preset.title} width spiked anomalously at rank #${n - i}: ${wPrev.toFixed(2)} -> ${wCur.toFixed(2)}`
        );
      }
    }
  }

  // Verify Roblox specifically does not blow up at rank #25 (index 5)
  const roblox = computeAllPillarHeightPlan({
    ...PRESETS.mostPlayedRobloxGames,
    scaleCurve: 'doublingRows',
    doublingRowSize: 5,
    doublingRowWidthFactor: 2.0,
  });
  const rank26 = roblox.dims[4];
  const rank25 = roblox.dims[5];
  assert.ok(
    rank25.width / rank26.width < 1.25,
    `Rank #25 width (${rank25.width.toFixed(2)}) jumped abruptly over #26 (${rank26.width.toFixed(2)})`
  );
  assert.ok(rank25.height > 12, `Rank #25 height (${rank25.height.toFixed(2)}) should not pancake`);

  // Verify full exponential dataset with doublingRowSize = 2 hits exact factor = 2.0 per row
  const expCfg = {
    ...PRESETS.mostPlayedRobloxGames,
    scaleCurve: 'doublingRows' as const,
    doublingRowSize: 2,
    doublingRowWidthFactor: 2.0,
    items: [1, 1, 8, 8, 64, 64].map((v, i) => ({
      name: `Tier ${i + 1}`,
      country: 'USA',
      value: v,
      accentColor: '#2563eb',
    })),
  };
  const expPlan = computeAllPillarHeightPlan(expCfg);
  assert.ok(Math.abs(expPlan.dims[2].width / expPlan.dims[0].width - 2.0) < 1e-4);
  assert.ok(Math.abs(expPlan.dims[4].width / expPlan.dims[2].width - 2.0) < 1e-4);
});

test('Fix 3 & 4: Real US $100 obverse banknote asset exists on disk for moneyStack', () => {
  const assetPath = path.resolve(process.cwd(), 'public/assets/usd_100_obverse.jpg');
  assert.equal(fs.existsSync(assetPath), true, 'public/assets/usd_100_obverse.jpg must exist');
  const stat = fs.statSync(assetPath);
  assert.ok(stat.size > 10_000, 'USD $100 asset must be a valid non-empty image');
});

test('Fix 5: High-mode 3D relief texture options & depth resolve, validate, and map to PBR photo sets', () => {
  assert.equal(DEFAULT_PILLAR_RELIEF_TEXTURE, 'auto');
  assert.equal(DEFAULT_PILLAR_RELIEF_DEPTH, 100);
  assert.ok(PILLAR_RELIEF_TEXTURE_OPTIONS.length >= 9);

  const presets = ['brick', 'stone', 'sandstone', 'slate', 'tiles', 'wood', 'metal'] as const;
  for (const id of presets) {
    const pbr = getReliefTexturePhotoSet(id);
    assert.ok(pbr && pbr.normal && pbr.disp, `Relief preset ${id} must provide normal + disp URLs`);
  }
  assert.equal(getReliefTexturePhotoSet('auto'), null);
  assert.equal(getReliefTexturePhotoSet('off'), null);

  const resolved = resolveEffectiveLook({
    ...PRESETS.mostPlayedRobloxGames,
    pillarReliefTexture: 'brick',
    pillarReliefDepth: 155,
  });
  assert.equal(resolved.pillarReliefTexture, 'brick');
  assert.equal(resolved.pillarReliefDepth, 155);

  const validated = validateTemplateConfig({
    ...PRESETS.mostPlayedRobloxGames,
    pillarReliefTexture: 'invalid_value' as unknown as 'auto',
    pillarReliefDepth: 999,
  });
  assert.equal(validated.ok, true);
  if (validated.ok) {
    assert.equal(validated.data.pillarReliefTexture, undefined);
    assert.equal(validated.data.pillarReliefDepth, 200);
  }
});
