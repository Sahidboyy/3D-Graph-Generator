import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  createPooledText3DLine,
  createText3DGlyphCache,
  layoutText3DChars,
  normalizeText3D,
} from './text3d';

test('normalizeText3D folds diacritics and typographic punctuation', () => {
  assert.equal(normalizeText3D('Pokémon GO'), 'POKEMON GO');
  assert.equal(normalizeText3D("Baldur’s Gate 3"), "BALDUR'S GATE 3");
  assert.equal(normalizeText3D('Brighton & Hove Albion'), 'BRIGHTON & HOVE ALBION');
});

test('3D glyph cache builds valid geometry for letters and punctuation', () => {
  const cache = createText3DGlyphCache(0.18, 0.022, 0.016);
  for (const ch of ['A', 'M', 'Z', '0', '9', '&', "'", '!', ':', '(', ')', '$', '.', ',']) {
    const geo = cache.getGeometry(ch);
    assert.ok(geo, `Expected 3D geometry for glyph ${ch}`);
    assert.ok((geo.getAttribute('position')?.count ?? 0) > 0);
  }
  assert.equal(cache.getGeometry(' '), null);
  cache.dispose();
});

test('createPooledText3DLine lays out white 3D names centered symmetrically around Y=0 when verticalCenter is enabled', () => {
  const cache = createText3DGlyphCache(0.18, 0.022, 0.016);
  const outlineCache = createText3DGlyphCache(0.14, 0.02, 0.036);
  const capMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const sideMat = new THREE.MeshBasicMaterial({ color: '#09090b' });

  const line = createPooledText3DLine(cache, [capMat, sideMat], 28, 0.5, {
    cache: outlineCache,
    material: sideMat,
    zOffset: -0.022,
    verticalCenter: true,
  });

  line.setText('Brighton & Hove Albion', 4.0, 0.055);
  const layout = layoutText3DChars('Brighton & Hove Albion', 0.055);
  assert.equal(layout.chars.length, 22);
  assert.ok(line.group.scale.x > 0 && line.group.scale.x <= 0.5);

  const visibleMeshes = line.group.children.filter((c) => c.visible) as THREE.Mesh[];
  // 19 non-space chars * 2 (front mesh + outline mesh)
  assert.equal(visibleMeshes.length, 38);
  for (const m of visibleMeshes) {
    assert.equal(m.position.y, -0.5);
  }

  cache.dispose();
  outlineCache.dispose();
  capMat.dispose();
  sideMat.dispose();
});
