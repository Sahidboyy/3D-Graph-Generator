import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePillarVideoTargetTime,
  computeVideoCoverContainRect,
  computeUnmutedPillarVideoWindows,
  MAX_ACTIVE_PILLAR_VIDEOS,
  MAX_PILLAR_VIDEO_BYTES,
  PILLAR_VIDEO_RIGHTS_NOTICE,
  selectNearestActiveVideoIndices,
  validatePillarVideoFile,
} from './pillarVideo';
import { PRESETS } from '../data/presets';
import { computeTimeline } from '../utils/timeline';

test('validatePillarVideoFile enforces 50MB limit and valid video types', () => {
  assert.equal(validatePillarVideoFile({ size: 5 * 1024 * 1024, type: 'video/mp4', name: 'clip.mp4' }).ok, true);
  assert.equal(validatePillarVideoFile({ size: MAX_PILLAR_VIDEO_BYTES, type: 'video/webm', name: 'clip.webm' }).ok, true);
  const tooBig = validatePillarVideoFile({
    size: MAX_PILLAR_VIDEO_BYTES + 1024,
    type: 'video/mp4',
    name: 'huge.mp4',
  });
  assert.equal(tooBig.ok, false);
  const badExt = validatePillarVideoFile({ size: 1024, type: 'image/png', name: 'pic.png' });
  assert.equal(badExt.ok, false);
  assert.match(PILLAR_VIDEO_RIGHTS_NOTICE, /Only use videos you own or have permission to use/i);
});

test('selectNearestActiveVideoIndices strictly caps loaded active videos at 3 nearest pillars', () => {
  const candidates = [
    { idx: 0, dist: 50, hasVideo: true },
    { idx: 1, dist: 12, hasVideo: true },
    { idx: 2, dist: 4, hasVideo: false },
    { idx: 3, dist: 28, hasVideo: true },
    { idx: 4, dist: 19, hasVideo: true },
    { idx: 5, dist: 8, hasVideo: true },
  ];
  const selected = selectNearestActiveVideoIndices(candidates);
  assert.equal(selected.length, MAX_ACTIVE_PILLAR_VIDEOS);
  assert.deepEqual(selected, [5, 1, 4]);
});

test('computePillarVideoTargetTime respects trim bounds, playback speed, looping, and freeze on last frame', () => {
  assert.equal(
    computePillarVideoTargetTime({
      sceneTime: 1.0,
      revealStart: 3.0,
      trimStart: 1.5,
      trimEnd: 4.5,
      videoDuration: 10,
    }),
    1.5
  );

  // At 2x speed, 2.0s elapsed -> 4.0s offset inside 3.0s trimmed loop [1.5, 4.5) => 1.5 + 1.0 = 2.5s
  const looped = computePillarVideoTargetTime({
    sceneTime: 5.0,
    revealStart: 3.0,
    trimStart: 1.5,
    trimEnd: 4.5,
    videoDuration: 10,
    speed: 2,
    loop: true,
  });
  assert.ok(Math.abs(looped - 2.5) < 1e-6);

  // Non-looping + freeze on last frame holds near trimEnd - 0.02
  const frozen = computePillarVideoTargetTime({
    sceneTime: 12.0,
    revealStart: 3.0,
    trimStart: 1.5,
    trimEnd: 4.5,
    videoDuration: 10,
    speed: 1,
    loop: false,
    freezeLastFrame: true,
  });
  assert.ok(Math.abs(frozen - 4.48) < 1e-6);
});

test('computeVideoCoverContainRect handles widescreen video on square or 3:2 panels cleanly', () => {
  const cover = computeVideoCoverContainRect(1920, 1080, 0, 0, 500, 500, 'cover');
  assert.equal(cover.sh, 1080);
  assert.equal(cover.sw, 1080);
  assert.equal(cover.sx, 420);
  assert.equal(cover.dw, 500);
  assert.equal(cover.dh, 500);

  const contain = computeVideoCoverContainRect(1920, 1080, 10, 20, 400, 400, 'contain');
  assert.equal(contain.dw, 400);
  assert.ok(Math.abs(contain.dh - 225) < 1e-6);
  assert.ok(Math.abs(contain.dy - (20 + 87.5)) < 1e-6);
});

test('computeUnmutedPillarVideoWindows stays muted by default and activates ducking only when unmuted', () => {
  const cfg = structuredClone(PRESETS.richestFootballers);
  cfg.items[2] = {
    ...cfg.items[2],
    mediaType: 'video',
    videoUrl: 'https://example.com/clip.mp4',
  };
  const tl = computeTimeline(cfg);
  // Muted by default -> empty windows
  assert.equal(computeUnmutedPillarVideoWindows(cfg.items, tl).length, 0);

  cfg.items[2].videoMuted = false;
  cfg.items[2].videoVolume = 75;
  const windows = computeUnmutedPillarVideoWindows(cfg.items, tl);
  assert.equal(windows.length, 1);
  assert.equal(windows[0].idx, 2);
  assert.equal(windows[0].volume, 0.75);
});
