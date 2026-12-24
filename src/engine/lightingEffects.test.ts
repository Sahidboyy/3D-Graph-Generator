import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLightingParams,
  DEFAULT_BLOOM_INTENSITY,
  DEFAULT_SHADOW_INTENSITY,
  evaluateLightingStyleHint,
  LIGHTING_PRESETS,
  resolveLightingEffects,
  sanitizeBloomIntensity,
  sanitizeShadowIntensity,
} from './lightingEffects';
import { buildResetLookPatch } from './lookStyles';
import { PRESETS } from '../data/presets';
import { validateTemplateConfig } from '../utils/timeline';
import {
  createInitialProjects,
  loadProjectsState,
  PROJECTS_STORAGE_KEY,
  saveProjectsState,
} from '../utils/projects';

const BASE_TEST_LIGHTING = {
  baseShadowOpacity: 0.42,
  baseContactAoOpacity: 0.68,
  baseSideScale: 0.58,
  baseSunIntensity: 2.85,
  baseHemiIntensity: 0.56,
  baseSkyFillIntensity: 0.36,
  baseEnvIntensity: 0.28,
  baseShadowRadius: 2.6,
  isNight: false,
};

test('defaults keep Bold Tiles identical at 100% shadow and 0% bloom', () => {
  assert.equal(DEFAULT_SHADOW_INTENSITY, 100);
  assert.equal(DEFAULT_BLOOM_INTENSITY, 0);

  const resolved = resolveLightingEffects({});
  assert.deepEqual(resolved, { shadowIntensity: 100, bloomIntensity: 0 });

  const params = computeLightingParams(
    resolved.shadowIntensity,
    resolved.bloomIntensity,
    BASE_TEST_LIGHTING
  );

  assert.equal(params.castShadowsEnabled, true);
  assert.equal(params.castShadowOpacity, BASE_TEST_LIGHTING.baseShadowOpacity);
  assert.equal(params.contactAoOpacity, BASE_TEST_LIGHTING.baseContactAoOpacity);
  assert.equal(params.sideDarknessMultiplier, 1);
  assert.equal(params.sunIntensity, BASE_TEST_LIGHTING.baseSunIntensity);
  assert.equal(params.hemiIntensity, BASE_TEST_LIGHTING.baseHemiIntensity);
  assert.equal(params.shadowRadius, BASE_TEST_LIGHTING.baseShadowRadius);
  assert.equal(params.bloomEnabled, false);
  assert.equal(params.bloomStrength, 0);
});

test('shadow intensity 0% removes cast shadows and evens ambient fill while 150% increases depth and contrast', () => {
  const flat = computeLightingParams(0, 0, BASE_TEST_LIGHTING);
  assert.equal(flat.castShadowsEnabled, false);
  assert.equal(flat.castShadowOpacity, 0);
  assert.equal(flat.contactAoOpacity, 0);
  assert.ok(flat.sideScale >= 0.94);
  assert.ok(flat.hemiIntensity > BASE_TEST_LIGHTING.baseHemiIntensity);
  assert.ok(flat.ambientGroundLift > 0.5);
  assert.ok(flat.shadowRadius > BASE_TEST_LIGHTING.baseShadowRadius);

  const dramatic = computeLightingParams(150, 0, BASE_TEST_LIGHTING);
  assert.equal(dramatic.castShadowsEnabled, true);
  assert.ok(dramatic.castShadowOpacity > BASE_TEST_LIGHTING.baseShadowOpacity);
  assert.ok(dramatic.contactAoOpacity > BASE_TEST_LIGHTING.baseContactAoOpacity);
  assert.ok(dramatic.sideDarknessMultiplier < 0.7);
  assert.ok(dramatic.hemiIntensity < BASE_TEST_LIGHTING.baseHemiIntensity);
  assert.ok(dramatic.skyFillIntensity < BASE_TEST_LIGHTING.baseSkyFillIntensity);
  assert.ok(dramatic.shadowRadius < BASE_TEST_LIGHTING.baseShadowRadius);
});

test('bloom intensity maps 0..150% to strength 0..1.2, radius 0.5, threshold 0.85 with strict bypass at 0%', () => {
  const off = computeLightingParams(100, 0, BASE_TEST_LIGHTING);
  assert.equal(off.bloomEnabled, false);
  assert.equal(off.bloomStrength, 0);

  const mid = computeLightingParams(100, 75, BASE_TEST_LIGHTING);
  assert.equal(mid.bloomEnabled, true);
  assert.ok(Math.abs(mid.bloomStrength - 0.6) < 1e-4);
  assert.equal(mid.bloomRadius, 0.5);
  assert.equal(mid.bloomThreshold, 0.85);

  const max = computeLightingParams(100, 150, BASE_TEST_LIGHTING);
  assert.equal(max.bloomEnabled, true);
  assert.ok(Math.abs(max.bloomStrength - 1.2) < 1e-4);
  assert.equal(max.bloomRadius, 0.5);
  assert.equal(max.bloomThreshold, 0.85);
});

test('presets match Flat, Natural, Dramatic, and Glow specifications', () => {
  assert.deepEqual(
    LIGHTING_PRESETS.map((p) => [p.label, p.shadowIntensity, p.bloomIntensity]),
    [
      ['Flat', 30, 0],
      ['Natural', 100, 0],
      ['Dramatic', 130, 30],
      ['Glow', 100, 80],
    ]
  );
});

test('sanitizers and validateTemplateConfig clamp out-of-range shadowIntensity and bloomIntensity', () => {
  assert.equal(sanitizeShadowIntensity(-40), 0);
  assert.equal(sanitizeShadowIntensity(220), 150);
  assert.equal(sanitizeBloomIntensity(-10), 0);
  assert.equal(sanitizeBloomIntensity(195), 150);

  const validated = validateTemplateConfig({
    ...PRESETS.populousCountries,
    shadowIntensity: 240,
    bloomIntensity: -15,
  });
  assert.equal(validated.ok, true);
  if (validated.ok) {
    assert.equal(validated.data.shadowIntensity, 150);
    assert.equal(validated.data.bloomIntensity, 0);
  }
});

test('evaluateLightingStyleHint warns on extreme combinations and tips glow styles without mutating defaults', () => {
  assert.equal(
    evaluateLightingStyleHint(100, 0, 'glossyTiles', 'boldTiles').level,
    'ok'
  );
  assert.equal(
    evaluateLightingStyleHint(140, 0, 'darkMirror', 'stoneMonolith').level,
    'warning'
  );
  assert.equal(
    evaluateLightingStyleHint(100, 140, 'snowIce', 'concreteBrutalist').level,
    'warning'
  );
  const tip = evaluateLightingStyleHint(100, 0, 'glossyTiles', 'neonWireframe');
  assert.equal(tip.level, 'tip');
  assert.equal(tip.suggestedPatch?.bloomIntensity, 35);
});

test('changing look styles or resetting look does not overwrite shadow/bloom sliders', () => {
  const resetPatch = buildResetLookPatch();
  assert.equal('shadowIntensity' in resetPatch, false);
  assert.equal('bloomIntensity' in resetPatch, false);
});

import {
  buildSceneLightingPresetPatch,
  computeSunDirectionVector,
  computeTightShadowBounds,
  DEFAULT_EXPOSURE,
  DEFAULT_GOLDEN_HOUR_BLOOM_PCT,
  DEFAULT_HAZE_DENSITY,
  DEFAULT_SCENE_LIGHTING_PRESET,
  DEFAULT_SHADOW_SOFTNESS,
  DEFAULT_SHADOW_STRENGTH,
  DEFAULT_SUN_AZIMUTH,
  DEFAULT_SUN_ELEVATION,
  DEFAULT_SUN_INTENSITY,
  DEFAULT_SUN_RAYS_STRENGTH,
  resolveSceneLighting,
  SCENE_LIGHTING_PRESETS,
} from './lightingEffects';

test('per-project storage preserves distinct shadowIntensity and bloomIntensity values', () => {
  const mem = new Map<string, string>();
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  const projects = createInitialProjects();
  projects[0].config.shadowIntensity = 130;
  projects[0].config.bloomIntensity = 45;
  projects[1].config.shadowIntensity = 25;
  projects[1].config.bloomIntensity = 90;

  saveProjectsState(
    {
      activeProjectId: projects[0].id,
      projects,
    },
    storage
  );

  assert.ok(mem.has(PROJECTS_STORAGE_KEY));
  const reloaded = loadProjectsState(storage);
  assert.equal(reloaded.projects[0].config.shadowIntensity, 130);
  assert.equal(reloaded.projects[0].config.bloomIntensity, 45);
  assert.equal(reloaded.projects[1].config.shadowIntensity, 25);
  assert.equal(reloaded.projects[1].config.bloomIntensity, 90);
});

test('golden-hour sun vector at azimuth 300 deg and elevation 32 deg points upper-left slightly behind pillars', () => {
  const [sx, sy, sz] = computeSunDirectionVector(300, 32);
  const len = Math.hypot(sx, sy, sz);
  assert.ok(Math.abs(len - 1) < 1e-6);
  // Upper-left (-X, +Y), slightly behind (-Z), so floor shadows fall toward right (+X) and viewer (+Z)
  assert.ok(sx < -0.7 && sx > -0.77, `Expected sx ~ -0.734, got ${sx}`);
  assert.ok(Math.abs(sy - Math.sin((32 * Math.PI) / 180)) < 1e-4);
  assert.ok(sz < -0.4 && sz > -0.45, `Expected sz ~ -0.424, got ${sz}`);

  // Shadow length ratio cos(el)/sin(el) ~ 1.6x (1.6x..1.8x range for low-angle cinematic sun)
  const horizontalShadowRatio = Math.hypot(sx, sz) / sy;
  assert.ok(horizontalShadowRatio > 1.55 && horizontalShadowRatio < 1.85);
});

test('default Golden Hour resolved lighting matches exact cinematic target specification', () => {
  assert.equal(DEFAULT_SCENE_LIGHTING_PRESET, 'goldenHour');
  const resolved = resolveSceneLighting({}, 'high');

  assert.equal(resolved.sunColorHex, '#FFD9A0');
  assert.equal(resolved.sunIntensity, DEFAULT_SUN_INTENSITY);
  assert.equal(resolved.sliders.sunAzimuth, DEFAULT_SUN_AZIMUTH);
  assert.equal(resolved.sliders.sunElevation, DEFAULT_SUN_ELEVATION);

  assert.equal(resolved.shadowColorHex, '#152442');
  assert.equal(resolved.shadowOpacity, DEFAULT_SHADOW_STRENGTH);
  assert.equal(resolved.castShadowsEnabled, true);
  assert.equal(resolved.shadowRadius, DEFAULT_SHADOW_SOFTNESS);
  assert.equal(resolved.shadowBias, -0.0004);
  assert.equal(resolved.shadowNormalBias, 0.03);

  assert.equal(resolved.hemiSkyHex, '#8AB8F0');
  assert.equal(resolved.hemiGroundHex, '#B89B6A');
  assert.equal(resolved.hemiIntensity, 0.4);
  assert.equal(resolved.fillColorHex, '#7AA8F0');
  assert.equal(resolved.fillIntensity, 0.42);

  assert.equal(resolved.rimEnabled, true);
  assert.equal(resolved.rimColorHex, '#FFE0B0');
  assert.equal(resolved.rimIntensity, 0.3);

  // Total ambient + hemi + fill + rim stays at ~35% of sun intensity
  const nonSunTotal = resolved.hemiIntensity + resolved.fillIntensity + resolved.rimIntensity;
  assert.ok(Math.abs(nonSunTotal / resolved.sunIntensity - 0.35) < 0.02);

  assert.equal(resolved.skyZenithHex, '#16469A');
  assert.equal(resolved.skyMidHex, '#3E7FD2');
  assert.equal(resolved.skyHorizonHex, '#F2C794');

  assert.equal(resolved.fogEnabled, true);
  assert.equal(resolved.fogColorHex, '#9AB8DC');
  assert.equal(resolved.fogDensity, DEFAULT_HAZE_DENSITY);
  assert.ok(resolved.fogDensity <= 0.004);

  assert.equal(resolved.exposure, DEFAULT_EXPOSURE);
  assert.ok(resolved.exposure <= 1.0);
  assert.equal(resolved.sunRaysStrength, DEFAULT_SUN_RAYS_STRENGTH);
  assert.equal(resolved.gradeContrast, 1.07);
  assert.equal(resolved.gradeVignetteStrength, 0.15);

  assert.equal(resolved.sliders.bloomIntensity, DEFAULT_GOLDEN_HOUR_BLOOM_PCT);
  assert.equal(resolved.bloomEnabled, true);
  assert.equal(resolved.bloomThreshold, 0.9);
  assert.equal(resolved.bloomStrength, 0.2);
});

test('Low and Medium tiers skip rim light, Fog haze, and sun rays while keeping sun and floor shadows', () => {
  for (const tier of ['low', 'medium'] as const) {
    const l = resolveSceneLighting({}, tier);
    assert.equal(l.castShadowsEnabled, true);
    assert.equal(l.shadowOpacity, 0.65);
    assert.equal(l.rimEnabled, false);
    assert.equal(l.rimIntensity, 0);
    assert.equal(l.fogEnabled, false);
    assert.equal(l.sunRaysStrength, 0);
  }

  for (const tier of ['high', 'final'] as const) {
    const l = resolveSceneLighting({}, tier);
    assert.equal(l.rimEnabled, true);
    assert.equal(l.rimIntensity, 0.3);
    assert.equal(l.fogEnabled, true);
    assert.equal(l.sunRaysStrength, 0.12);
  }
});

test('all 4 scene lighting presets (Golden Hour, Midday, Sunset, Overcast) resolve cleanly', () => {
  assert.deepEqual(
    SCENE_LIGHTING_PRESETS.map((p) => [p.id, p.sliders.sunElevation]),
    [
      ['goldenHour', 32],
      ['midday', 65],
      ['sunset', 12],
      ['overcast', 48],
    ]
  );

  const sunsetPatch = buildSceneLightingPresetPatch('sunset');
  const sunset = resolveSceneLighting(sunsetPatch, 'high');
  assert.equal(sunset.sliders.sunElevation, 12);
  assert.equal(sunset.sunColorHex, '#FFAE5C');

  const midday = resolveSceneLighting(buildSceneLightingPresetPatch('midday'), 'high');
  assert.equal(midday.sliders.sunElevation, 65);
  assert.equal(midday.sunColorHex, '#FFF7EE');

  const overcast = resolveSceneLighting(buildSceneLightingPresetPatch('overcast'), 'high');
  assert.equal(overcast.sliders.sunRaysStrength, 0);
  assert.equal(overcast.bloomEnabled, false);
  assert.ok(overcast.shadowRadius >= 6);
});

test('computeTightShadowBounds encloses pillars plus floor shadows with 10% margin and tight near/far', () => {
  const sunDir = computeSunDirectionVector(300, 32);
  const bounds = computeTightShadowBounds(
    [
      { x: 0, z: 0, halfW: 2, halfD: 1.5, height: 10 },
      { x: 8, z: 0, halfW: 2, halfD: 1.5, height: 22 },
    ],
    sunDir,
    195
  );
  assert.ok(bounds);
  assert.ok(bounds.left < 0 && bounds.right > 0);
  assert.ok(bounds.bottom < 0 && bounds.top > 0);
  assert.ok(bounds.near >= 1 && bounds.near < 195);
  assert.ok(bounds.far > 195 && bounds.far < 280);
});

test('validateTemplateConfig clamps out-of-range golden-hour sliders', () => {
  const validated = validateTemplateConfig({
    ...PRESETS.populousCountries,
    lightingPreset: 'sunset',
    sunAzimuth: 500,
    sunElevation: 2,
    sunIntensity: 12,
    lightingWarmth: -250,
    shadowStrength: 2.5,
    shadowSoftness: 20,
    hazeDensity: 0.5,
    exposure: 0.1,
    sunRaysStrength: 2.0,
  });
  assert.equal(validated.ok, true);
  if (validated.ok) {
    assert.equal(validated.data.lightingPreset, 'sunset');
    assert.equal(validated.data.sunAzimuth, 360);
    assert.equal(validated.data.sunElevation, 10);
    assert.equal(validated.data.sunIntensity, 6);
    assert.equal(validated.data.lightingWarmth, -100);
    assert.equal(validated.data.shadowStrength, 1);
    assert.equal(validated.data.shadowSoftness, 8);
    assert.equal(validated.data.hazeDensity, 0.03);
    assert.equal(validated.data.exposure, 0.6);
    assert.equal(validated.data.sunRaysStrength, 0.4);
  }
});
