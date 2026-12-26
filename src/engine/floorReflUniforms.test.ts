import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applyFloorFadeUniforms,
  attachFloorReflUniforms,
  computeFloorFadeUniforms,
  createFloorReflUniforms,
} from './floorReflUniforms';

test('createFloorReflUniforms initializes every required uniform with valid defaults', () => {
  const u = createFloorReflUniforms({
    baseColor: new THREE.Color('#c8d6e6'),
    horizonColor: new THREE.Color('#dbe4ef'),
    sunDir: new THREE.Vector3(0.5, 0.7, 0.5).normalize(),
    sunColor: '#fff5e0',
    aspect: 16 / 9,
    isBoldTiles: true,
  });

  assert.equal(u.uReflFadeStart.value, 26.0);
  assert.equal(u.uReflFadeEnd.value, 110.0);
  assert.equal(u.uHorizonFadeStart.value, 120.0);
  assert.equal(u.uHorizonFadeEnd.value, 520.0);
  assert.equal(u.uBloomExtract.value, 0.0);
  assert.equal(u.uTime.value, 0.0);
  assert.equal(u.uBoldTiles.value, 1.0);
  assert.equal(u.uSunSpecIntensity.value, 0.62);
  assert.ok(u.uBaseColor.value instanceof THREE.Color);
  assert.ok(u.uHorizonColor.value instanceof THREE.Color);
  assert.ok(u.uSunDir.value instanceof THREE.Vector3);
  assert.ok(u.uSunColor.value instanceof THREE.Color);
  assert.ok(u.textureMatrix.value instanceof THREE.Matrix4);
});

test('attachFloorReflUniforms re-attaches shared uniforms object and preserves live reflector refs', () => {
  const shared = createFloorReflUniforms({
    baseColor: new THREE.Color('#c8d6e6'),
    horizonColor: new THREE.Color('#dbe4ef'),
    sunDir: new THREE.Vector3(0, 1, 0),
    sunColor: '#ffffff',
    aspect: 16 / 9,
    isBoldTiles: true,
  });

  const liveTex = new THREE.Texture();
  const liveMatrix = new THREE.Matrix4().makeTranslation(1, 2, 3);
  const recreatedMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: liveTex },
      color: { value: new THREE.Color('#abcdef') },
      textureMatrix: { value: liveMatrix },
      uFloorMode: { value: 3 },
      uReflFadeStart: { value: 26.0 },
      uReflFadeEnd: { value: 118.0 },
      uHorizonFadeStart: { value: 52.0 },
      uHorizonFadeEnd: { value: 185.0 },
    },
  });

  attachFloorReflUniforms(recreatedMat, shared);
  assert.equal(recreatedMat.uniforms, shared);
  assert.equal(shared.tDiffuse.value, liveTex);
  assert.equal(shared.textureMatrix.value, liveMatrix);
  assert.equal(shared.uFloorMode.value, 3);
  assert.equal(shared.uReflFadeEnd.value, 118.0);
  assert.equal(shared.uHorizonFadeStart.value, 52.0);
  assert.equal(shared.uHorizonFadeEnd.value, 185.0);

  // Updating shared fade uniforms propagates directly to the attached material
  applyFloorFadeUniforms(shared, 50, true, true, 'studioCyc');
  assert.ok(Math.abs((recreatedMat.uniforms.uReflFadeStart.value as number) - 36.0) < 1e-9);
  assert.ok(Math.abs((recreatedMat.uniforms.uReflFadeEnd.value as number) - 110.0) < 1e-9);
  assert.ok(Math.abs((recreatedMat.uniforms.uHorizonFadeStart.value as number) - 55.0) < 1e-9);
  assert.ok(Math.abs((recreatedMat.uniforms.uHorizonFadeEnd.value as number) - 180.0) < 1e-9);
});

test('applyFloorFadeUniforms safely handles partial/empty objects without throwing', () => {
  const expected = computeFloorFadeUniforms(40, false, false);
  assert.equal(expected.reflFadeStart, 45);
  assert.equal(expected.reflFadeEnd, 195);
  assert.doesNotThrow(() => applyFloorFadeUniforms({}, 40, true, true));
  assert.doesNotThrow(() => applyFloorFadeUniforms(undefined, 40, true, true));
  assert.doesNotThrow(() => applyFloorFadeUniforms(null, 40, true, true));
});
