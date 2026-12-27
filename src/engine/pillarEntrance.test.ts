import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  DEFAULT_PILLAR_ENTRANCE_DURATION_SEC,
  DEFAULT_PILLAR_ENTRANCE_MODE,
  PILLAR_ENTRANCE_EASINGS,
  PILLAR_ENTRANCE_MODES,
  computeAllPillarTriggerTimes,
  computeDefaultEntranceStartHeight,
  evaluateCubicEaseOut,
  evaluateEntranceCameraMicroShake,
  evaluateEntranceEasing,
  evaluatePillarEntranceAtTime,
  isPillarTargetedForEntrance,
  resolvePillarEntranceSettings,
} from './pillarEntrance';
import { computeCounterStepValue, computeDynamicMoneyStepValue } from '../utils/timeline';
import { isFlagImageUrl, isLogoImageUrl } from './flagUtils';
import { computePillarLabelLayout } from './pillarLabels';
import { resolvePillarMaterialSpec } from './lookMaterials';
import { createDynamicBeveledPillarShaftGeometry } from './architecture';

test('defaults resolve to growFromGround 1.2s easeOut rise with auto start height and no shake', () => {
  const settings = resolvePillarEntranceSettings({});
  assert.equal(settings.mode, DEFAULT_PILLAR_ENTRANCE_MODE);
  assert.equal(settings.mode, 'growFromGround');
  assert.equal(settings.duration, DEFAULT_PILLAR_ENTRANCE_DURATION_SEC);
  assert.equal(settings.duration, 1.2);
  assert.equal(settings.easing, 'easeOut');
  assert.equal(settings.startHeightPct, undefined);
  assert.equal(settings.shakeEnabled, false);
  assert.equal(settings.shakeAmountDeg, 0);
  assert.equal(PILLAR_ENTRANCE_MODES.length, 7);
  assert.deepEqual(
    PILLAR_ENTRANCE_EASINGS.map((e) => e.id),
    ['easeOut', 'easeInOut', 'linear']
  );
  // Legacy countUpSync maps to growFromGround
  assert.equal(resolvePillarEntranceSettings({ pillarEntranceMode: 'countUpSync' }).mode, 'growFromGround');
});

test('start height manual slider clamps 0..90% and duration clamps 0.4..3.0s', () => {
  const low = resolvePillarEntranceSettings({
    pillarEntranceStartHeightPct: -10,
    pillarEntranceDuration: 0.1,
  });
  assert.equal(low.startHeightPct, 0);
  assert.equal(low.duration, 0.4);

  const high = resolvePillarEntranceSettings({
    pillarEntranceStartHeightPct: 120,
    pillarEntranceDuration: 9.0,
  });
  assert.equal(high.startHeightPct, 90);
  assert.equal(high.duration, 3.0);
});

test('default start height matches min(targetHeight, max(labelStackHeight + 0.1*W, 0.40*targetHeight))', () => {
  assert.ok(Math.abs(computeDefaultEntranceStartHeight(20, 4, 5) - 8.0) < 1e-9);
  assert.ok(Math.abs(computeDefaultEntranceStartHeight(10, 4, 6) - 6.4) < 1e-9);
  assert.ok(Math.abs(computeDefaultEntranceStartHeight(5, 4, 8) - 5.0) < 1e-9);
});

test('cubic ease-out curve matches 1 - (1 - u)^3 and never overshoots', () => {
  for (let i = 0; i <= 1000; i++) {
    const u = i / 1000;
    const expected = 1 - Math.pow(1 - u, 3);
    assert.ok(Math.abs(evaluateCubicEaseOut(u) - expected) < 1e-12);
    assert.ok(expected >= 0 && expected <= 1);
  }
});

test('60 fps and 30 fps fixed-timestep lockstep: maxHeight/finalHeight === 1.00 and identical completion frames', () => {
  const targetHeight = 18.5;
  const targetValue = 1445.0; // e.g., populous country in millions
  const width = 4.0;
  const depth = 4.0;
  const labelStackHeight = 5.2;
  const triggerTime = 1.0;
  const settings = resolvePillarEntranceSettings({ pillarEntranceDuration: 1.2 });

  for (const fps of [60, 30]) {
    let maxHeightRatio = 0;
    let heightDoneFrame = -1;
    let countDoneFrame = -1;
    let prevH = -1;
    let prevCount = -1;
    const totalFrames = Math.ceil((triggerTime + settings.duration + 0.5) * fps);

    for (let f = 0; f <= totalFrames; f++) {
      const t = f / fps;
      const ev = evaluatePillarEntranceAtTime({
        time: t,
        triggerTime,
        targetHeight,
        width,
        depth,
        isTargeted: true,
        settings,
        labelStackHeight,
      });

      // Visible at full scale from very first frame — zero pop, fade, dust, ring, or bounce
      assert.equal(ev.visible, true);
      assert.equal(ev.labelScale, 1);
      assert.equal(ev.shadowScale, 1);
      assert.equal(ev.shadowOpacity, 1);
      assert.equal(ev.scaleXZ, 1);
      assert.equal(ev.offsetX, 0);
      assert.equal(ev.offsetY, 0);
      assert.equal(ev.offsetZ, 0);
      assert.equal(ev.openingRingProgress, 0);
      assert.equal(ev.impactDustAge, -1);
      assert.equal(ev.undergroundDustAge, -1);
      assert.equal(ev.tileBuildProgress, -1);

      const ratio = ev.curHeight / targetHeight;
      if (ratio > maxHeightRatio) maxHeightRatio = ratio;
      assert.ok(ratio <= 1.0 + 1e-12, `overshoot at frame ${f}: ratio=${ratio}`);
      assert.ok(ev.curHeight + 1e-12 >= prevH, `height decreased at frame ${f}`);
      prevH = ev.curHeight;

      assert.equal(ev.counterProgressOverride, ev.easedProgress);
      const countVal = computeCounterStepValue(0, targetValue, ev.counterProgressOverride!, true);
      assert.ok(countVal + 1e-9 >= prevCount, `count decreased at frame ${f}`);
      prevCount = countVal;

      if (heightDoneFrame === -1 && ev.curHeight >= targetHeight) {
        heightDoneFrame = f;
      }
      if (countDoneFrame === -1 && countVal >= targetValue) {
        countDoneFrame = f;
      }
    }

    // Dynamic money scale lockstep check too
    const moneyAtEnd = computeDynamicMoneyStepValue(0, 3200.5, 1.0, true);
    assert.equal(moneyAtEnd, 3200.5);

    assert.ok(Math.abs(maxHeightRatio - 1.0) < 1e-12);
    assert.ok(heightDoneFrame > 0);
    assert.equal(
      countDoneFrame,
      heightDoneFrame,
      `fps=${fps}: countDoneFrame (${countDoneFrame}) !== heightDoneFrame (${heightDoneFrame})`
    );
    console.log(
      `[entrance-lockstep] fps=${fps} duration=${settings.duration}s maxHeightRatio=${maxHeightRatio.toFixed(6)} heightDoneFrame=${heightDoneFrame} countDoneFrame=${countDoneFrame}`
    );
  }
});

test('every mode except dropFromAbove is strictly monotonic across all 3 easings; drop has 4% bounce & optional shake', () => {
  const nonDropModes = [
    'growFromGround',
    'preRendered',
    'growFromSetHeight',
    'riseFromUnderground',
    'slideIn',
    'scalePop',
  ] as const;
  const easings = ['easeOut', 'easeInOut', 'linear'] as const;
  const targetHeight = 22.0;

  for (const mode of nonDropModes) {
    for (const easing of easings) {
      const settings = resolvePillarEntranceSettings({
        pillarEntranceMode: mode,
        pillarEntranceEasing: easing,
        pillarEntranceDuration: 1.2,
        pillarEntranceStartHeightPct: mode === 'growFromSetHeight' ? 30 : undefined,
      });
      let prevH = -Infinity;
      let prevTopY = -Infinity;
      for (let f = 0; f <= 90; f++) {
        const t = 1.0 + f / 60;
        const ev = evaluatePillarEntranceAtTime({
          time: t,
          triggerTime: 1.0,
          targetHeight,
          width: 4.5,
          depth: 4.5,
          isTargeted: true,
          settings,
          labelStackHeight: 5.0,
        });
        assert.ok(ev.curHeight <= targetHeight + 1e-9, `${mode}/${easing} overshot height`);
        assert.ok(ev.curHeight + 1e-9 >= prevH, `${mode}/${easing} decreased height`);
        const topY = ev.curHeight + ev.offsetY;
        assert.ok(topY <= targetHeight + 1e-9, `${mode}/${easing} top exceeded final height`);
        assert.ok(topY + 1e-9 >= prevTopY, `${mode}/${easing} top decreased`);
        assert.equal(ev.counterProgressOverride, ev.easedProgress);
        assert.ok(evaluateEntranceEasing(f / 90, easing) <= 1.0);
        prevH = ev.curHeight;
        prevTopY = topY;
      }
    }
  }

  // Drop from Above has gravity descent, tiny ~4% bounce, dust ring, and optional micro shake
  const dropNoShake = resolvePillarEntranceSettings({
    pillarEntranceMode: 'dropFromAbove',
    pillarEntranceDuration: 1.1,
    pillarEntranceShakeEnabled: false,
    pillarEntranceShakeAmount: 0.3,
  });
  assert.deepEqual(
    evaluateEntranceCameraMicroShake({
      time: 1.0 + 1.1 * 0.56 + 0.05,
      slotStarts: [2.4],
      totalCount: 1,
      settings: dropNoShake,
    }),
    [0, 0, 0]
  );

  const dropShake = resolvePillarEntranceSettings({
    pillarEntranceMode: 'dropFromAbove',
    pillarEntranceDuration: 1.1,
    pillarEntranceShakeEnabled: true,
    pillarEntranceShakeAmount: 0.3,
  });
  const shake = evaluateEntranceCameraMicroShake({
    time: 1.0 + 1.1 * 0.56 + 0.04,
    slotStarts: [2.4],
    totalCount: 1,
    settings: dropShake,
  });
  assert.ok(Math.hypot(shake[0], shake[1], shake[2]) > 0, 'dropFromAbove shake should activate when enabled');

  // Default growFromGround always returns [0, 0, 0]
  const growSettings = resolvePillarEntranceSettings({
    pillarEntranceShakeEnabled: true,
    pillarEntranceShakeAmount: 0.4,
  });
  assert.deepEqual(
    evaluateEntranceCameraMicroShake({
      time: 2.0,
      slotStarts: [1.0, 2.0],
      totalCount: 2,
      settings: growSettings,
    }),
    [0, 0, 0]
  );

  let maxBounceY = 0;
  for (let f = 0; f <= 120; f++) {
    const t = 1.0 + f / 60;
    const ev = evaluatePillarEntranceAtTime({
      time: t,
      triggerTime: 1.0,
      targetHeight,
      width: 4.5,
      depth: 4.5,
      isTargeted: true,
      settings: dropNoShake,
    });
    if (t > 1.0 + 1.1 * 0.56) {
      maxBounceY = Math.max(maxBounceY, ev.offsetY);
    }
  }
  assert.ok(maxBounceY > 0.2 && maxBounceY <= targetHeight * 0.045, `Unexpected drop bounce: ${maxBounceY}`);

  // Scale Pop uses strictly uniform XYZ expansion (scaleXZ === curHeight / targetHeight) — zero distortion
  const popSettings = resolvePillarEntranceSettings({
    pillarEntranceMode: 'scalePop',
    pillarEntranceDuration: 1.0,
  });
  for (let f = 0; f <= 60; f++) {
    const t = 1.0 + f / 60;
    const ev = evaluatePillarEntranceAtTime({
      time: t,
      triggerTime: 1.0,
      targetHeight,
      width: 4.5,
      depth: 4.5,
      isTargeted: true,
      settings: popSettings,
    });
    const heightRatio = ev.curHeight / targetHeight;
    assert.ok(
      Math.abs(ev.scaleXZ - heightRatio) < 1e-9,
      `scalePop non-uniform scaling at f=${f}: scaleXZ=${ev.scaleXZ}, heightRatio=${heightRatio}`
    );
    assert.equal(ev.counterProgressOverride, ev.easedProgress);
  }

  // Deterministic seek parity: evaluating backwards/arbitrarily gives identical output
  const growSettingsDet = resolvePillarEntranceSettings({
    pillarEntranceMode: 'growFromGround',
    pillarEntranceDuration: 1.2,
  });
  const first = evaluatePillarEntranceAtTime({
    time: 1.55,
    triggerTime: 1.0,
    targetHeight: 24,
    width: 4,
    depth: 4,
    isTargeted: true,
    settings: growSettingsDet,
    labelStackHeight: 5,
  });
  evaluatePillarEntranceAtTime({
    time: 9.0,
    triggerTime: 1.0,
    targetHeight: 24,
    width: 4,
    depth: 4,
    isTargeted: true,
    settings: growSettingsDet,
    labelStackHeight: 5,
  });
  const sought = evaluatePillarEntranceAtTime({
    time: 1.55,
    triggerTime: 1.0,
    targetHeight: 24,
    width: 4,
    depth: 4,
    isTargeted: true,
    settings: growSettingsDet,
    labelStackHeight: 5,
  });
  assert.deepEqual(sought, first);
});

test('applyTo targeting respects all / top5 / range and trigger times stagger monotonically', () => {
  const top5 = resolvePillarEntranceSettings({ pillarEntranceApplyTo: 'top5' });
  assert.equal(isPillarTargetedForEntrance(0, 10, top5, 10), false);
  assert.equal(isPillarTargetedForEntrance(9, 10, top5, 1), true);

  const range = resolvePillarEntranceSettings({
    pillarEntranceApplyTo: 'range',
    pillarEntranceRankMin: 3,
    pillarEntranceRankMax: 6,
  });
  assert.equal(isPillarTargetedForEntrance(0, 10, range, 7), false);
  assert.equal(isPillarTargetedForEntrance(0, 10, range, 5), true);

  const triggers = computeAllPillarTriggerTimes([2, 2.1, 2.2], top5);
  assert.ok(triggers[1] >= triggers[0] + top5.staggerSec - 1e-9);
});

test('dynamic beveled pillar shaft updates height with bottom at y=0 and locked world-space UVs', () => {
  const shaft = createDynamicBeveledPillarShaftGeometry(4, 4, 0.12, 10, true);
  shaft.geometry.computeBoundingBox();
  assert.ok(Math.abs(shaft.geometry.boundingBox!.min.y - 0) < 1e-5);
  assert.ok(Math.abs(shaft.geometry.boundingBox!.max.y - 10) < 1e-5);

  // Side face UV at y=0 vs y=5 should equal 0 and 5 (world-space units)
  const pos = shaft.geometry.getAttribute('position');
  const uv = shaft.geometry.getAttribute('uv');
  const sampleSideTop = (expectedMaxY: number) => {
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (Math.abs(pos.getZ(i) - 2) < 0.01 && y > 0.5 && y < expectedMaxY - 0.01) {
        return { y, v: uv.getY(i) };
      }
    }
    return null;
  };
  const b = sampleSideTop(10);
  assert.ok(b !== null);
  assert.ok(Math.abs(b.v - b.y) < 1e-4);

  shaft.updateHeight(16);
  shaft.geometry.computeBoundingBox();
  assert.ok(Math.abs(shaft.geometry.boundingBox!.min.y - 0) < 1e-5);
  assert.ok(Math.abs(shaft.geometry.boundingBox!.max.y - 16) < 1e-5);
  const a = sampleSideTop(16);
  assert.ok(a !== null);
  assert.ok(Math.abs(a.v - a.y) < 1e-4);
  assert.ok(a.y > b.y + 5.5, 'side height increased in real geometry units');
  shaft.geometry.dispose();

  // Default chamfer is 0: pure sharp-edged 6-face rectangular prism (24 vertices, 12 tris, axis-aligned normals)
  const sharp = createDynamicBeveledPillarShaftGeometry(4, 4);
  assert.equal(sharp.chamfer, 0);
  assert.equal(sharp.geometry.getAttribute('position').count, 24);
  assert.equal(sharp.geometry.getIndex()!.count, 36);
  const sn = sharp.geometry.getAttribute('normal');
  for (let i = 0; i < sn.count; i++) {
    const absSum = Math.abs(sn.getX(i)) + Math.abs(sn.getY(i)) + Math.abs(sn.getZ(i));
    assert.ok(Math.abs(absSum - 1) < 1e-6, `Expected axis-aligned 90-degree normal, got (${sn.getX(i)}, ${sn.getY(i)}, ${sn.getZ(i)})`);
  }
  sharp.geometry.dispose();
});

test('Bug #8: topStack flags, logos, and portraits align flush across full pillar width (1.0W, top=0) with distinct category aspect ratios', () => {
  assert.equal(isFlagImageUrl('/assets/flags/bd.svg'), true);
  assert.equal(isFlagImageUrl('/assets/flags/ph.svg'), true);
  assert.equal(isFlagImageUrl('https://flagcdn.com/w320/us.png'), true);
  assert.equal(isLogoImageUrl('/assets/clubs/real-madrid.svg'), true);
  assert.equal(isLogoImageUrl('/assets/games/minecraft.jpg'), true);
  assert.equal(isFlagImageUrl('/assets/portraits/messi.jpg'), false);
  assert.equal(isLogoImageUrl('/assets/portraits/messi.jpg'), false);

  const W = 4.0;
  const flagLayout = computePillarLabelLayout({
    pillarWidth: W,
    pillarDepth: 4,
    pillarHeight: 20,
    labelLayout: 'topStack',
    isFlag: true,
    flagAspectRatio: 4 / 3,
  });
  assert.ok(Math.abs(flagLayout.flagW - 1.0 * W) < 1e-6);
  assert.equal(flagLayout.panelTopOffset, 0);
  assert.ok(flagLayout.flagH < flagLayout.flagW, 'flag must stay landscape, never 4:5 portrait');

  const logoLayout = computePillarLabelLayout({
    pillarWidth: W,
    pillarDepth: 4,
    pillarHeight: 20,
    labelLayout: 'topStack',
    isLogo: true,
    logoCardAspect: 4 / 3,
  });
  assert.ok(Math.abs(logoLayout.flagW - 1.0 * W) < 1e-6);
  assert.equal(logoLayout.panelTopOffset, 0);
  assert.ok(Math.abs(logoLayout.flagW / logoLayout.flagH - 4 / 3) < 1e-5, 'tech/game logo card uses uniform 4:3');

  const personLayout = computePillarLabelLayout({
    pillarWidth: W,
    pillarDepth: 4,
    pillarHeight: 20,
    labelLayout: 'topStack',
    isFlag: false,
    isLogo: false,
  });
  assert.ok(Math.abs(personLayout.flagW - 1.0 * W) < 1e-6);
  assert.equal(personLayout.panelTopOffset, 0);
  assert.ok(Math.abs(personLayout.flagH - 1.25 * W) < 1e-6, 'people photos keep flush 4:5 portrait frame');
});

test('Bug #9: Per-Item color mode produces strongly distinct RGB colors across all materials', () => {
  const styles = [
    'graniteSpeckle',
    'moneyStack',
    'grayTiles',
    'solidColor',
    'polishedMetal',
    'brushedSteel',
    'marble',
    'concrete',
    'carbonFibre',
    'frostedGlass',
    'neonGrid',
  ] as const;

  for (const styleId of styles) {
    const red = resolvePillarMaterialSpec({
      styleId,
      primaryHex: '#ef4444',
      bottomHex: '#ef4444',
      colorMode: 'perItem',
      quality: 'high',
      maxAnisotropy: 4,
    });
    const green = resolvePillarMaterialSpec({
      styleId,
      primaryHex: '#22c55e',
      bottomHex: '#22c55e',
      colorMode: 'perItem',
      quality: 'high',
      maxAnisotropy: 4,
    });
    const cRed = new THREE.Color(red.baseHex);
    const cGreen = new THREE.Color(green.baseHex);
    const dist = Math.hypot(cRed.r - cGreen.r, cRed.g - cGreen.g, cRed.b - cGreen.b);
    assert.ok(
      dist > 0.25,
      `${styleId} perItem colors too washed out (RGB distance=${dist.toFixed(3)}: ${red.baseHex} vs ${green.baseHex})`
    );
  }
});
