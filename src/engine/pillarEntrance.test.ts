import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_PILLAR_ENTRANCE_MODE,
  DROP_IMPACT_PHASE,
  PILLAR_ENTRANCE_MODES,
  computeAllPillarTriggerTimes,
  evaluateEntranceCameraMicroShake,
  evaluateEntranceEasing,
  evaluatePillarEntranceAtTime,
  isPillarTargetedForEntrance,
  resolvePillarEntranceSettings,
} from './pillarEntrance';
import type { PillarEntranceMode } from '../types/template';

test('default entrance mode is growFromGround with 1.1s easeOutBack and 1.4s trigger lead', () => {
  assert.equal(DEFAULT_PILLAR_ENTRANCE_MODE, 'growFromGround');
  const resolved = resolvePillarEntranceSettings({});
  assert.equal(resolved.mode, 'growFromGround');
  assert.equal(resolved.duration, 1.1);
  assert.equal(resolved.easing, 'easeOutBack');
  assert.equal(resolved.triggerLeadSec, 1.4);
  assert.equal(resolved.applyTo, 'all');
  assert.equal(resolved.shakeEnabled, false);
});

test('all 9 entrance modes are registered cleanly', () => {
  const expected: PillarEntranceMode[] = [
    'preRendered',
    'growFromGround',
    'growFromSetHeight',
    'riseFromUnderground',
    'slideIn',
    'dropFromAbove',
    'tileBuild',
    'scalePop',
    'countUpSync',
  ];
  assert.equal(PILLAR_ENTRANCE_MODES.length, 9);
  for (const m of expected) {
    assert.ok(PILLAR_ENTRANCE_MODES.some((def) => def.id === m), `missing mode ${m}`);
  }
});

test('ApplyTo filtering supports all, top5, and rank range cleanly', () => {
  const total = 10;
  const allSettings = resolvePillarEntranceSettings({ pillarEntranceApplyTo: 'all' });
  const top5Settings = resolvePillarEntranceSettings({ pillarEntranceApplyTo: 'top5' });
  const rangeSettings = resolvePillarEntranceSettings({
    pillarEntranceApplyTo: 'range',
    pillarEntranceRankMin: 3,
    pillarEntranceRankMax: 6,
  });

  // Pillar 0 is rank 10, Pillar 9 is rank 1
  for (let i = 0; i < total; i++) {
    assert.equal(isPillarTargetedForEntrance(i, total, allSettings), true);
    const rank = total - i;
    assert.equal(isPillarTargetedForEntrance(i, total, top5Settings), rank <= 5);
    assert.equal(
      isPillarTargetedForEntrance(i, total, rangeSettings),
      rank >= 3 && rank <= 6
    );
  }
});

test('trigger timing fires leadSec before camera slot and staggers simultaneous/grouped triggers', () => {
  const settings = resolvePillarEntranceSettings({
    pillarEntranceTriggerLeadSec: 1.4,
    pillarEntranceStaggerSec: 0.25,
  });

  // Well-spaced slots: lead triggers cleanly without extra delay after first slot
  const spaced = computeAllPillarTriggerTimes([5.0, 7.2, 9.4], settings);
  assert.deepEqual(
    spaced.map((v) => Number(v.toFixed(2))),
    [3.6, 5.8, 8.0]
  );

  // Grouped slots clamped at t=0: stagger spaces them smoothly by 0.25s
  const grouped = computeAllPillarTriggerTimes([0.0, 0.2, 0.4, 0.6], settings);
  assert.deepEqual(
    grouped.map((v) => Number(v.toFixed(2))),
    [0.0, 0.25, 0.5, 0.75]
  );
});

test('untriggered pillars are NOT drawn (visible=false) across all animated modes and hit exact targetHeight when done', () => {
  const modes = PILLAR_ENTRANCE_MODES.map((m) => m.id).filter((id) => id !== 'preRendered');
  const targetHeight = 24.75;

  for (const mode of modes) {
    const settings = resolvePillarEntranceSettings({ pillarEntranceMode: mode });
    const pre = evaluatePillarEntranceAtTime({
      time: 1.9,
      triggerTime: 2.0,
      targetHeight,
      width: 4.8,
      depth: 4.6,
      isTargeted: true,
      settings,
    });
    assert.equal(pre.visible, false, `${mode} should be hidden before triggerTime`);

    const post = evaluatePillarEntranceAtTime({
      time: 2.0 + settings.duration + 0.01,
      triggerTime: 2.0,
      targetHeight,
      width: 4.8,
      depth: 4.6,
      isTargeted: true,
      settings,
    });
    assert.equal(post.visible, true, `${mode} should be visible after completion`);
    assert.equal(post.curHeight, targetHeight, `${mode} must finish at exact targetHeight`);
    assert.equal(post.offsetX, 0, `${mode} must finish at offsetX=0`);
    assert.equal(post.offsetY, 0, `${mode} must finish at offsetY=0`);
    assert.equal(post.offsetZ, 0, `${mode} must finish at offsetZ=0`);
    assert.equal(post.scaleXZ, 1, `${mode} must finish at scaleXZ=1`);
  }
});

test('preRendered keeps pillars standing from t=0 while animating labels in', () => {
  const settings = resolvePillarEntranceSettings({ pillarEntranceMode: 'preRendered' });
  const early = evaluatePillarEntranceAtTime({
    time: 0,
    triggerTime: 5,
    targetHeight: 19.5,
    width: 4.8,
    depth: 4.6,
    isTargeted: true,
    settings,
  });
  assert.equal(early.visible, true);
  assert.equal(early.curHeight, 19.5);
  assert.ok(early.labelScale < 0.05);

  const triggered = evaluatePillarEntranceAtTime({
    time: 5.5,
    triggerTime: 5,
    targetHeight: 19.5,
    width: 4.8,
    depth: 4.6,
    isTargeted: true,
    settings,
  });
  assert.equal(triggered.curHeight, 19.5);
  assert.ok(triggered.labelScale > 0.9);
});

test('growFromSetHeight starts from configured startHeightPct of targetHeight', () => {
  const settings = resolvePillarEntranceSettings({
    pillarEntranceMode: 'growFromSetHeight',
    pillarEntranceStartHeightPct: 40,
  });
  const atStart = evaluatePillarEntranceAtTime({
    time: 3.0,
    triggerTime: 3.0,
    targetHeight: 20,
    width: 4.8,
    depth: 4.6,
    isTargeted: true,
    settings,
  });
  assert.equal(atStart.visible, true);
  assert.ok(Math.abs(atStart.curHeight - 8.0) < 1e-6);
});

test('riseFromUnderground starts buried below y=0, opens floor ring, and triggers end dust puff', () => {
  const settings = resolvePillarEntranceSettings({ pillarEntranceMode: 'riseFromUnderground' });
  const early = evaluatePillarEntranceAtTime({
    time: 2.02,
    triggerTime: 2.0,
    targetHeight: 18,
    width: 4.8,
    depth: 4.6,
    isTargeted: true,
    settings,
  });
  assert.ok(early.offsetY < -15);
  assert.ok(early.openingRingProgress > 0);
  assert.equal(early.undergroundDustAge, -1);

  const nearEnd = evaluatePillarEntranceAtTime({
    time: 2.0 + settings.duration * 0.88,
    triggerTime: 2.0,
    targetHeight: 18,
    width: 4.8,
    depth: 4.6,
    isTargeted: true,
    settings,
  });
  assert.ok(nearEnd.undergroundDustAge >= 0);
});

test('slideIn honors left, right, and back off-screen directions cleanly', () => {
  for (const dir of ['left', 'right', 'back'] as const) {
    const settings = resolvePillarEntranceSettings({
      pillarEntranceMode: 'slideIn',
      pillarEntranceSlideDir: dir,
    });
    const ev = evaluatePillarEntranceAtTime({
      time: 1.05,
      triggerTime: 1.0,
      targetHeight: 16,
      width: 4.8,
      depth: 4.6,
      isTargeted: true,
      settings,
    });
    if (dir === 'left') assert.ok(ev.offsetX < -30 && ev.offsetZ === 0);
    if (dir === 'right') assert.ok(ev.offsetX > 30 && ev.offsetZ === 0);
    if (dir === 'back') assert.ok(ev.offsetZ < -30 && ev.offsetX === 0);
  }
});

test('dropFromAbove falls from high Y, bounces ~4%, flares shadow, and gates micro camera shake cleanly', () => {
  const baseSettings = resolvePillarEntranceSettings({
    pillarEntranceMode: 'dropFromAbove',
    pillarEntranceDuration: 1.2,
  });
  const falling = evaluatePillarEntranceAtTime({
    time: 2.1,
    triggerTime: 2.0,
    targetHeight: 20,
    width: 4.8,
    depth: 4.6,
    isTargeted: true,
    settings: baseSettings,
  });
  assert.ok(falling.offsetY > 25);
  assert.equal(falling.impactDustAge, -1);

  const impactTime = 2.0 + baseSettings.duration * DROP_IMPACT_PHASE;
  const bounceMid = evaluatePillarEntranceAtTime({
    time: impactTime + 0.14,
    triggerTime: 2.0,
    targetHeight: 20,
    width: 4.8,
    depth: 4.6,
    isTargeted: true,
    settings: baseSettings,
  });
  assert.ok(bounceMid.offsetY > 0 && bounceMid.offsetY <= 20 * 0.045);
  assert.ok(bounceMid.shadowScale > 1.01);
  assert.ok(bounceMid.impactDustAge >= 0);

  // Shake OFF by default -> exact zero
  const noShake = evaluateEntranceCameraMicroShake({
    time: impactTime + 0.03,
    slotStarts: [3.4],
    totalCount: 1,
    settings: baseSettings,
  });
  assert.deepEqual(noShake, [0, 0, 0]);

  // Shake ON -> bounded within 0.4 degrees
  const shakeSettings = resolvePillarEntranceSettings({
    pillarEntranceMode: 'dropFromAbove',
    pillarEntranceDuration: 1.2,
    pillarEntranceShakeEnabled: true,
    pillarEntranceShakeAmount: 0.4,
  });
  const withShake = evaluateEntranceCameraMicroShake({
    time: impactTime + 0.03,
    slotStarts: [3.4],
    totalCount: 1,
    settings: shakeSettings,
  });
  const maxRad = (0.4 * Math.PI) / 180 + 1e-9;
  assert.ok(withShake.some((a) => Math.abs(a) > 1e-5));
  for (const a of withShake) {
    assert.ok(Math.abs(a) <= maxRad);
  }
});

test('countUpSync keeps counter progress locked identically with eased height progress', () => {
  const settings = resolvePillarEntranceSettings({
    pillarEntranceMode: 'countUpSync',
    pillarEntranceDuration: 1.0,
  });
  const mid = evaluatePillarEntranceAtTime({
    time: 2.45,
    triggerTime: 2.0,
    targetHeight: 25,
    width: 4.8,
    depth: 4.6,
    isTargeted: true,
    settings,
  });
  assert.ok(mid.counterProgressOverride !== null);
  assert.ok(Math.abs(mid.curHeight - 25 * mid.counterProgressOverride!) < 1e-6);
});

test('all easing curves satisfy f(0)=0 and f(1)=1 strictly and deterministically', () => {
  for (const easing of ['linear', 'easeOut', 'easeOutBack', 'spring'] as const) {
    assert.equal(evaluateEntranceEasing(0, easing), 0);
    assert.equal(evaluateEntranceEasing(1, easing), 1);
  }
  assert.ok(evaluateEntranceEasing(0.75, 'easeOutBack') > 1.0);
});
