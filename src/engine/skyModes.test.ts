import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../data/presets';
import {
  SKY_MODES,
  evaluateSkyReadability,
  resolveEffectiveSky,
} from './skyModes';

test('All 19 Sky Modes exist with 8 daylight variations and valid lighting, sun, fog, and cloud defaults', () => {
  assert.equal(SKY_MODES.length, 19);
  const ids = new Set(SKY_MODES.map((s) => s.id));
  assert.equal(ids.size, 19);
  const daylight = SKY_MODES.filter((s) => s.group === 'daylight');
  assert.equal(daylight.length, 8);
  for (const s of SKY_MODES) {
    assert.ok(s.sunIntensity > 0);
    assert.ok(s.hemiIntensity > 0);
    assert.ok(s.defaultCloudAmount >= 0 && s.defaultCloudAmount <= 100);
  }
});

test('resolveEffectiveSky applies brightness, cloud amount, deterministic drift, and custom gradient', () => {
  const base = PRESETS.mostSpokenLanguages;
  const custom = resolveEffectiveSky({
    ...base,
    skyMode: 'customGradient',
    skyBrightness: 135,
    cloudAmount: 20,
    cloudDrift: false,
    skyCustomTopColor: '#112233',
    skyCustomBottomColor: '#ffaa55',
  });
  assert.equal(custom.mode, 'customGradient');
  assert.equal(custom.zenith, '#112233');
  assert.equal(custom.horizon, '#ffaa55');
  assert.equal(custom.brightnessPct, 135);
  assert.equal(custom.cloudAmountPct, 20);
  assert.equal(custom.cloudDrift, false);
});

test('evaluateSkyReadability flags extreme bright sky and ultra-dark combinations', () => {
  const base = PRESETS.mostSpokenLanguages;
  const brightSnow = resolveEffectiveSky({ ...base, skyMode: 'snowyWhite', skyBrightness: 155 });
  const w1 = evaluateSkyReadability(brightSnow, 'snowIce', 'boldTiles');
  assert.equal(w1.level, 'warning');

  const darkNight = resolveEffectiveSky({ ...base, skyMode: 'nightStarsMoon', skyBrightness: 50 });
  const w2 = evaluateSkyReadability(darkNight, 'darkMirror', 'stoneMonolith');
  assert.equal(w2.level, 'warning');
});
