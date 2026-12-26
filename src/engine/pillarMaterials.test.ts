import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PILLAR_STYLES,
  DEFAULT_PILLAR_MICRO_DETAIL,
  DEFAULT_PILLAR_STYLE,
  resolveEffectiveLook,
} from './lookStyles';
import { computePillarMicroSeed, resolvePillarMaterialSpec } from './lookMaterials';
import { PRESETS } from '../data/presets';

test('All 13 Pillar Materials are registered with Granite Speckle as default and universal accent support', () => {
  assert.equal(DEFAULT_PILLAR_STYLE, 'graniteSpeckle');
  assert.equal(PILLAR_STYLES.length, 13);

  const ids = PILLAR_STYLES.map((s) => s.id);
  assert.deepEqual(ids, [
    'graniteSpeckle',
    'glossyPlain',
    'brushedSteel',
    'moneyStack',
    'grayTiles',
    'solidColor',
    'polishedMetal',
    'marble',
    'carbonFibre',
    'concrete',
    'frostedGlass',
    'neonGrid',
    'boldTiles',
  ]);
  for (const style of PILLAR_STYLES) {
    assert.equal(style.supportsAccent, true, `${style.id} must support accent colour tinting`);
  }

  const defaultLook = resolveEffectiveLook(PRESETS.populousCountries);
  assert.equal(defaultLook.pillarStyle, 'graniteSpeckle');
  assert.equal(defaultLook.pillarGraniteVariant, 'fine');
  assert.equal(defaultLook.pillarMicroDetail, DEFAULT_PILLAR_MICRO_DETAIL);
  assert.equal(defaultLook.pillarBrushedTopBand, true);
  assert.equal(defaultLook.pillarTextureScale, 1.0);
  assert.equal(defaultLook.pillarRoughnessOffset, 0);
  assert.equal(defaultLook.pillarMetalnessOffset, 0);
});

test('Micro detail seed produces deterministic per-pillar UV, zero hue drift, subtle brightness (±1.5%), and roughness (±0.03) jitter', () => {
  const s0a = computePillarMicroSeed(0);
  const s0b = computePillarMicroSeed(0);
  const s1 = computePillarMicroSeed(1);
  assert.deepEqual(s0a, s0b);
  assert.notEqual(s0a.uvOffset[0], s1.uvOffset[0]);
  for (let i = 0; i < 30; i++) {
    const s = computePillarMicroSeed(i);
    assert.equal(s.hueJitter, 0, 'hueJitter must stay 0 to avoid artificial hue shifts');
    assert.ok(Math.abs(s.brightnessJitter) <= 0.015 + 1e-6);
    assert.ok(Math.abs(s.roughnessJitter) <= 0.03 + 1e-6);
  }
});

test('Architectural grayTiles and moneyStack restrain saturated accent tinting for natural realism', () => {
  const hexToSpread = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return Math.max(r, g, b) - Math.min(r, g, b);
  };
  const gray = resolvePillarMaterialSpec({
    styleId: 'grayTiles',
    primaryHex: '#ff0000',
    bottomHex: '#ff0000',
    colorMode: 'perItem',
  });
  const money = resolvePillarMaterialSpec({
    styleId: 'moneyStack',
    primaryHex: '#ff0000',
    bottomHex: '#ff0000',
    colorMode: 'perItem',
  });
  assert.ok(
    hexToSpread(gray.baseHex) < 48,
    `grayTiles should remain predominantly architectural grey even with #ff0000 accent, got ${gray.baseHex}`
  );
  assert.ok(
    hexToSpread(money.baseHex) < 48,
    `moneyStack should remain believable cotton-paper tone even with #ff0000 accent, got ${money.baseHex}`
  );
});

test('Polished Metal exposes metalness=1, roughness=0.12 and all 5 variants', () => {
  const expectedHex: Record<string, string> = {
    chrome: '#e6edf6',
    steel: '#99a4b2',
    gold: '#e8b948',
    copper: '#d47c55',
    titanium: '#767c87',
  };
  for (const [variant, hex] of Object.entries(expectedHex)) {
    const spec = resolvePillarMaterialSpec({
      styleId: 'polishedMetal',
      primaryHex: '#2563eb',
      bottomHex: '#2563eb',
      colorMode: 'perItem',
      quality: 'high',
      maxAnisotropy: 16,
      metalVariant: variant as 'chrome' | 'steel' | 'gold' | 'copper' | 'titanium',
    });
    assert.equal(spec.metalness, 1.0);
    assert.equal(spec.roughness, 0.12);
    // Universal accent tinting blends primaryHex slightly into metal alloys
    assert.match(spec.baseHex, /^#[0-9a-f]{6}$/i);
    assert.notEqual(spec.baseHex, hex);
    assert.equal(spec.anisotropy, 4);
    assert.equal(spec.textureSize, 1024);
    assert.ok(spec.envMapIntensity > 1.0);
  }
});

test('Low preset caps textures at 512px and disables metal environment reflections', () => {
  for (const metalStyle of ['brushedSteel', 'polishedMetal'] as const) {
    const lowSpec = resolvePillarMaterialSpec({
      styleId: metalStyle,
      primaryHex: '#2563eb',
      bottomHex: '#2563eb',
      colorMode: 'perItem',
      quality: 'low',
      maxAnisotropy: 8,
    });
    assert.equal(lowSpec.textureSize, 512);
    assert.equal(lowSpec.anisotropy, 4);
    assert.equal(lowSpec.isMetallicSurface, true);
    assert.equal(lowSpec.envMapIntensity, 0);

    const highSpec = resolvePillarMaterialSpec({
      styleId: metalStyle,
      primaryHex: '#2563eb',
      bottomHex: '#2563eb',
      colorMode: 'perItem',
      quality: 'high',
    });
    assert.equal(highSpec.textureSize, 1024);
    assert.ok(highSpec.envMapIntensity > 0);
  }

  // Non-metallic surface with metalness offset boosted into metallic range also drops env reflections on Low
  const boostedSolidLow = resolvePillarMaterialSpec({
    styleId: 'solidColor',
    primaryHex: '#dc2626',
    bottomHex: '#dc2626',
    colorMode: 'perItem',
    quality: 'low',
    metalnessOffset: 0.45,
  });
  assert.equal(boostedSolidLow.isMetallicSurface, true);
  assert.equal(boostedSolidLow.envMapIntensity, 0);
});

test('Solid Colour finishes, roughness/metalness offsets, and texture scale clamp cleanly', () => {
  const matte = resolvePillarMaterialSpec({
    styleId: 'solidColor',
    primaryHex: '#ef4444',
    bottomHex: '#ef4444',
    colorMode: 'perItem',
    solidFinish: 'matte',
  });
  const satin = resolvePillarMaterialSpec({
    styleId: 'solidColor',
    primaryHex: '#ef4444',
    bottomHex: '#ef4444',
    colorMode: 'perItem',
    solidFinish: 'satin',
  });
  const gloss = resolvePillarMaterialSpec({
    styleId: 'solidColor',
    primaryHex: '#ef4444',
    bottomHex: '#ef4444',
    colorMode: 'perItem',
    solidFinish: 'gloss',
  });
  assert.ok(matte.roughness > satin.roughness && satin.roughness > gloss.roughness);
  assert.ok(gloss.clearcoat > satin.clearcoat && satin.clearcoat > matte.clearcoat);

  const offsetSpec = resolvePillarMaterialSpec({
    styleId: 'brushedSteel',
    primaryHex: '#38bdf8',
    bottomHex: '#38bdf8',
    colorMode: 'perItem',
    roughnessOffset: 0.35,
    metalnessOffset: -0.45,
    textureScale: 2.0,
  });
  assert.ok(Math.abs(offsetSpec.roughness - 0.7) < 1e-6);
  assert.ok(Math.abs(offsetSpec.metalness - 0.43) < 1e-6);
  assert.ok(Math.abs(offsetSpec.tileWorldSpan - 4.4) < 1e-6);
});

test('Frosted Glass uses cheap transparency without transmission, Neon Grid emits accent color', () => {
  const glass = resolvePillarMaterialSpec({
    styleId: 'frostedGlass',
    primaryHex: '#2563eb',
    bottomHex: '#1e3a8a',
    colorMode: 'perItem',
  });
  assert.equal(glass.transparent, true);
  assert.ok(glass.opacity < 1.0 && glass.opacity > 0.7);

  const neon = resolvePillarMaterialSpec({
    styleId: 'neonGrid',
    primaryHex: '#22d3ee',
    bottomHex: '#0891b2',
    colorMode: 'singleAccent',
  });
  assert.equal(neon.emissiveHex, '#22d3ee');
  assert.ok(neon.emissiveIntensity > 1.0);
});
