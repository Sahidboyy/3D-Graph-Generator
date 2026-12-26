import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PRESETS } from '../data/presets';
import type { AspectMode, FloorStyleId, PillarStyleId } from '../types/template';
import {
  FLOOR_STYLES,
  LOOK_PRESETS,
  PILLAR_STYLES,
  buildRandomLookPatch,
  buildResetLookPatch,
  deriveSecondaryGradientHex,
  evaluateLookReadability,
  resolveEffectiveLook,
  resolvePillarColorPairs,
} from './lookStyles';
import { createUnifiedFloorReflectorShader } from './lookMaterials';
import { computeTimeline, validateTemplateConfig } from '../utils/timeline';
import {
  buildProjectThumbnailSvgDataUrl,
  createInitialProjects,
  loadProjectsState,
  saveProjectsState,
} from '../utils/projects';

test('FLOOR_STYLES and PILLAR_STYLES expose 10 floor + 13 material styles with Glossy Tiles + Granite Speckle default', () => {
  assert.equal(FLOOR_STYLES.length, 10);
  assert.equal(PILLAR_STYLES.length, 13);
  assert.equal(FLOOR_STYLES[0].id, 'glossyTiles');
  assert.equal(PILLAR_STYLES[0].id, 'graniteSpeckle');

  const baseLook = resolveEffectiveLook(PRESETS.populousCountries);
  assert.equal(baseLook.usesCustomLook, true);
  assert.equal(baseLook.isDefaultBoldTiles, true);
  assert.equal(baseLook.floorStyle, 'glossyTiles');
  assert.equal(baseLook.pillarStyle, 'graniteSpeckle');
  assert.equal(baseLook.floorReflection, 30);
  assert.equal(baseLook.pillarColorMode, 'perItem');
  assert.equal(baseLook.pillarBrushedTopBand, true);
});

test('Legacy themes remain unchanged unless floorStyle or pillarStyle is customized', () => {
  const legacyCash = resolveEffectiveLook(PRESETS.richestWorld);
  assert.equal(legacyCash.usesCustomLook, false);

  const customizedLegacy = resolveEffectiveLook({
    ...PRESETS.richestWorld,
    floorStyle: 'darkMirror',
    pillarStyle: 'polishedMetal',
    floorReflection: 48,
  });
  assert.equal(customizedLegacy.usesCustomLook, true);
  assert.equal(customizedLegacy.floorStyle, 'darkMirror');
  assert.equal(customizedLegacy.pillarStyle, 'polishedMetal');
  assert.equal(customizedLegacy.floorReflection, 48);
});

test('All 3 Look Presets match the required combinations and have clean readability', () => {
  assert.equal(LOOK_PRESETS.length, 3);

  const classic = LOOK_PRESETS.find((p) => p.label === 'Classic Compare');
  assert.ok(classic);
  assert.equal(classic.floorStyle, 'glossyTiles');
  assert.equal(classic.pillarStyle, 'brushedSteel');

  const luxury = LOOK_PRESETS.find((p) => p.label === 'Luxury');
  assert.ok(luxury);
  assert.equal(luxury.floorStyle, 'darkMirror');
  assert.equal(luxury.pillarStyle, 'polishedMetal');

  const sports = LOOK_PRESETS.find((p) => p.label === 'Sports');
  assert.ok(sports);
  assert.equal(sports.floorStyle, 'grassField');
  assert.equal(sports.pillarStyle, 'solidColor');

  for (const preset of LOOK_PRESETS) {
    const assess = evaluateLookReadability(
      preset.floorStyle,
      preset.pillarStyle,
      preset.pillarColorMode,
      preset.pillarAccentColor ?? '#2563eb',
      preset.floorReflection,
      preset.pillarMarbleVariant
    );
    assert.equal(assess.level, 'ok', `Preset ${preset.label} must be readable`);
  }
});

test('Pillar Colour Modes compute perItem, singleAccent, and twoToneGradient cleanly', () => {
  const items = PRESETS.populousCountries.items.slice(0, 5);

  const perItem = resolvePillarColorPairs(items, 'perItem', '#dc2626');
  assert.equal(perItem.length, 5);
  assert.equal(perItem[0].primaryHex, perItem[0].bottomHex);
  assert.notEqual(perItem[0].primaryHex, perItem[1].primaryHex);

  const single = resolvePillarColorPairs(items, 'singleAccent', '#10b981');
  for (const pair of single) {
    assert.equal(pair.primaryHex, '#10b981');
    assert.equal(pair.bottomHex, '#10b981');
  }

  const twoTone = resolvePillarColorPairs(items, 'twoToneGradient', '#f59e0b');
  for (const pair of twoTone) {
    assert.equal(pair.primaryHex, '#f59e0b');
    assert.notEqual(pair.bottomHex, '#f59e0b');
    assert.equal(pair.bottomHex, deriveSecondaryGradientHex('#f59e0b'));
  }

  const explicitTwoTone = resolvePillarColorPairs(items, 'twoToneGradient', '#f59e0b', '#1e1b4b');
  assert.equal(explicitTwoTone[0].primaryHex, '#f59e0b');
  assert.equal(explicitTwoTone[0].bottomHex, '#1e1b4b');
});

test('Readability warnings detect low-contrast combinations and autoFix resolves every one', () => {
  const riskyCases: Array<{
    floor: FloorStyleId;
    pillar: PillarStyleId;
    mode: 'perItem' | 'singleAccent' | 'twoToneGradient';
    accent: string;
    refl: number;
  }> = [
    { floor: 'darkMirror', pillar: 'carbonFibre', mode: 'perItem', accent: '#2563eb', refl: 55 },
    { floor: 'darkMirror', pillar: 'neonGrid', mode: 'perItem', accent: '#2563eb', refl: 55 },
    { floor: 'glossyTiles', pillar: 'concrete', mode: 'perItem', accent: '#2563eb', refl: 30 },
    { floor: 'checkerboard', pillar: 'frostedGlass', mode: 'perItem', accent: '#2563eb', refl: 26 },
    { floor: 'snowIce', pillar: 'boldTiles', mode: 'perItem', accent: '#2563eb', refl: 58 },
  ];

  for (const c of riskyCases) {
    const warn = evaluateLookReadability(c.floor, c.pillar, c.mode, c.accent, c.refl);
    assert.equal(warn.level, 'warning', `Expected warning for ${c.floor} + ${c.pillar}`);
    assert.ok(warn.autoFixPatch, 'Expected autoFixPatch');

    const fixedCfg = {
      ...PRESETS.populousCountries,
      floorStyle: c.floor,
      pillarStyle: c.pillar,
      pillarColorMode: c.mode,
      pillarAccentColor: c.accent,
      floorReflection: c.refl,
      ...warn.autoFixPatch,
    };
    const nextLook = resolveEffectiveLook(fixedCfg);
    const recheck = evaluateLookReadability(
      nextLook.floorStyle,
      nextLook.pillarStyle,
      nextLook.pillarColorMode,
      nextLook.pillarAccentColor,
      nextLook.floorReflection,
      nextLook.pillarMarbleVariant
    );
    assert.equal(
      recheck.level,
      'ok',
      `Expected autoFixPatch for ${c.floor} + ${c.pillar} to resolve readability`
    );
  }
});

test('validateTemplateConfig sanitizes look fields and clamps material offsets/reflection cleanly', () => {
  const checked = validateTemplateConfig({
    ...PRESETS.populousCountries,
    floorStyle: 'sandDunes',
    pillarStyle: 'solidColor',
    floorReflection: 95,
    pillarColorMode: 'twoToneGradient',
    pillarAccentColor: '#ef4444',
    pillarSecondaryColor: '#312e81',
    pillarRoughnessOffset: 0.9,
    pillarMetalnessOffset: -0.9,
    pillarTextureScale: 5.0,
    pillarSolidFinish: 'gloss',
    pillarMetalVariant: 'copper',
    pillarMarbleVariant: 'black',
    pillarBrushedTopBand: false,
  });
  assert.equal(checked.ok, true);
  if (checked.ok) {
    assert.equal(checked.data.floorStyle, 'sandDunes');
    assert.equal(checked.data.pillarStyle, 'solidColor');
    assert.equal(checked.data.floorReflection, 60);
    assert.equal(checked.data.pillarColorMode, 'twoToneGradient');
    assert.equal(checked.data.pillarAccentColor, '#ef4444');
    assert.equal(checked.data.pillarSecondaryColor, '#312e81');
    assert.equal(checked.data.pillarRoughnessOffset, 0.4);
    assert.equal(checked.data.pillarMetalnessOffset, -0.5);
    assert.equal(checked.data.pillarTextureScale, 2.5);
    assert.equal(checked.data.pillarSolidFinish, 'gloss');
    assert.equal(checked.data.pillarMetalVariant, 'copper');
    assert.equal(checked.data.pillarMarbleVariant, 'black');
    assert.equal(checked.data.pillarBrushedTopBand, false);
  }

  const invalidFields = validateTemplateConfig({
    ...PRESETS.populousCountries,
    floorStyle: 'lavaFloor',
    pillarStyle: 'diamondPillar',
    floorReflection: -12,
    pillarColorMode: 'rainbow',
  });
  assert.equal(invalidFields.ok, true);
  if (invalidFields.ok) {
    assert.equal(invalidFields.data.floorStyle, undefined);
    assert.equal(invalidFields.data.pillarStyle, undefined);
    assert.equal(invalidFields.data.floorReflection, 0);
    assert.equal(invalidFields.data.pillarColorMode, undefined);
  }
});

test('Every Floor Style & Pillar Style builds valid shader/timeline/thumbnail configs across 16:9 and 9:16', () => {
  const aspects: AspectMode[] = ['16:9', '9:16'];
  for (const aspectMode of aspects) {
    const aspect = aspectMode === '16:9' ? 16 / 9 : 9 / 16;
    for (const f of FLOOR_STYLES) {
      const shader = createUnifiedFloorReflectorShader(f, f.defaultReflection, aspect, 'high');
      assert.ok(shader.vertexShader.length > 50);
      assert.ok(shader.fragmentShader.length > 100);
      assert.ok(shader.uniforms.uFloorMode.value >= 0);

      for (const p of PILLAR_STYLES) {
        const cfg = {
          ...PRESETS.populousCountries,
          floorStyle: f.id,
          pillarStyle: p.id,
          floorReflection: f.defaultReflection,
          pillarColorMode: 'perItem' as const,
        };
        const checked = validateTemplateConfig(cfg);
        assert.equal(checked.ok, true);
        const tl = computeTimeline(cfg);
        assert.ok(tl.totalDuration > 5);
        const svg = buildProjectThumbnailSvgDataUrl({
          id: `test-${aspectMode}-${f.id}-${p.id}`,
          name: 'Look Check',
          config: cfg,
          aspectMode,
          cameraControl: {
            mode: 'auto',
            zoom: 1,
            horizontalAngle: 0,
            verticalAngle: 0,
            targetIndex: 0,
          },
          musicVolume: 100,
          pinned: false,
          lastEditedAt: 1000,
        });
        assert.ok(svg.startsWith('data:image/svg+xml;utf8,'));
      }
    }
  }
});

test('Per-project storage persists independent Floor and Pillar styles cleanly across save/load', () => {
  const initial = createInitialProjects(1_700_000_000_000);
  initial[0].config = {
    ...initial[0].config,
    floorStyle: 'darkMirror',
    pillarStyle: 'polishedMetal',
    pillarMetalVariant: 'gold',
    floorReflection: 55,
    pillarColorMode: 'singleAccent',
    pillarAccentColor: '#f59e0b',
  };
  initial[1].config = {
    ...initial[1].config,
    floorStyle: 'grassField',
    pillarStyle: 'moneyStack',
    floorReflection: 0,
    pillarColorMode: 'twoToneGradient',
    pillarAccentColor: '#22c55e',
    pillarSecondaryColor: '#064e3b',
  };

  let serialized = '';
  const mockStorage = {
    getItem: () => serialized || null,
    setItem: (_k: string, v: string) => {
      serialized = v;
    },
  };

  assert.equal(
    saveProjectsState({ projects: initial, activeProjectId: initial[0].id }, mockStorage),
    true
  );
  const loaded = loadProjectsState(mockStorage);
  assert.equal(loaded.projects[0].config.floorStyle, 'darkMirror');
  assert.equal(loaded.projects[0].config.pillarStyle, 'polishedMetal');
  assert.equal(loaded.projects[0].config.pillarMetalVariant, 'gold');
  assert.equal(loaded.projects[0].config.floorReflection, 55);
  assert.equal(loaded.projects[0].config.pillarColorMode, 'singleAccent');
  assert.equal(loaded.projects[1].config.floorStyle, 'grassField');
  assert.equal(loaded.projects[1].config.pillarStyle, 'moneyStack');
  assert.equal(loaded.projects[1].config.floorReflection, 0);
  assert.equal(loaded.projects[1].config.pillarColorMode, 'twoToneGradient');

  const reset = buildResetLookPatch();
  assert.equal(reset.floorStyle, 'glossyTiles');
  assert.equal(reset.pillarStyle, 'graniteSpeckle');

  const rand = buildRandomLookPatch('glossyTiles', 'brushedSteel');
  assert.ok(rand.floorStyle);
  assert.ok(rand.pillarStyle);
  // Sanity-check THREE Color normalization in node test runtime
  assert.equal(new THREE.Color('#2563eb').getHexString(), '2563eb');
});
