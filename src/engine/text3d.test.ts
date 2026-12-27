import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  computeRankTrendLayout,
  createPooledText3DLine,
  createRankTrendTriangleGeometry,
  createText3DGlyphCache,
  hasAllText3DGlyphs,
  layoutText3DChars,
  normalizeText3D,
  RANK_TREND_TRI_GAP,
} from './text3d';

test('normalizeText3D folds diacritics and typographic punctuation', () => {
  assert.equal(normalizeText3D('Pokémon GO'), 'POKEMON GO');
  assert.equal(normalizeText3D("Baldur’s Gate 3"), "BALDUR'S GATE 3");
  assert.equal(normalizeText3D('Brighton & Hove Albion'), 'BRIGHTON & HOVE ALBION');
});

test('3D glyph cache builds valid geometry for letters and punctuation', () => {
  const cache = createText3DGlyphCache(0.18, 0.022, 0.016);
  for (const ch of ['A', 'M', 'Z', '0', '9', '&', "'", '!', ':', '(', ')', '$', '€', '£', '?', '.', ',']) {
    const geo = cache.getGeometry(ch);
    assert.ok(geo, `Expected 3D geometry for glyph ${ch}`);
    assert.ok((geo.getAttribute('position')?.count ?? 0) > 0);
  }
  assert.equal(cache.getGeometry(' '), null);

  // Verify £ currency values (e.g. £124.3, £60) and unknown symbols center symmetrically around x = 0
  const capMat = new THREE.MeshBasicMaterial({ color: '#ffd21f' });
  const sideMat = new THREE.MeshBasicMaterial({ color: '#09090b' });
  for (const sample of ['£124.3', '£60', '¥50']) {
    const line = createPooledText3DLine(cache, [capMat, sideMat], 14, 0.96);
    line.setText(sample, 4.4, 0.055);
    line.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(line.group);
    const midX = (box.min.x + box.max.x) * 0.5;
    assert.ok(Math.abs(midX) < 0.03, `Expected centered bounding box for "${sample}", got midX=${midX}`);
  }
  capMat.dispose();
  sideMat.dispose();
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

test('computeRankTrendLayout centers rank plus triangle cleanly and leaves non-trend ranks unchanged', () => {
  const flat = computeRankTrendLayout('#1', 0.9, 2.8, undefined);
  assert.equal(flat.hasTrend, false);
  assert.equal(flat.rankOffsetX, 0);
  assert.equal(flat.triCenterX, 0);

  const flatExplicit = computeRankTrendLayout('#1', 0.9, 2.8, 'flat');
  assert.equal(flatExplicit.hasTrend, false);
  assert.equal(flatExplicit.rankOffsetX, 0);

  const up = computeRankTrendLayout('#1', 0.9, 2.8, 'up');
  assert.equal(up.hasTrend, true);
  const rankLeft = up.rankOffsetX - up.renderedRankW * 0.5;
  const rankRight = up.rankOffsetX + up.renderedRankW * 0.5;
  const triLeft = up.triCenterX - up.triWidth * 0.5;
  const triRight = up.triCenterX + up.triWidth * 0.5;
  assert.ok(Math.abs(rankLeft + triRight) < 1e-6, 'Combined rank + triangle should be centered at x=0');
  assert.ok(
    Math.abs(triLeft - rankRight - RANK_TREND_TRI_GAP * up.actualRankScale) < 1e-6,
    'Gap between rank and triangle must match RANK_TREND_TRI_GAP * scale'
  );
  assert.ok(triRight - rankLeft <= 2.8 + 1e-6, 'Combined width must fit within rankMaxW');

  const tight = computeRankTrendLayout('#27', 0.9, 1.4, 'down');
  assert.equal(tight.hasTrend, true);
  assert.ok(tight.actualRankScale < 0.9, 'Tight pillar width should scale rank + triangle down to fit');
  const tightLeft = tight.rankOffsetX - tight.renderedRankW * 0.5;
  const tightRight = tight.triCenterX + tight.triWidth * 0.5;
  assert.ok(Math.abs(tightRight - tightLeft - 1.4) < 1e-6);

  const upGeo = createRankTrendTriangleGeometry('up');
  const downGeo = createRankTrendTriangleGeometry('down');
  assert.ok((upGeo.getAttribute('position')?.count ?? 0) > 0);
  assert.ok((downGeo.getAttribute('position')?.count ?? 0) > 0);
  upGeo.computeBoundingBox();
  downGeo.computeBoundingBox();
  assert.ok(upGeo.boundingBox && downGeo.boundingBox);
  assert.ok(upGeo.boundingBox.max.y > 0 && upGeo.boundingBox.min.y < 0);
  assert.ok(downGeo.boundingBox.max.y > 0 && downGeo.boundingBox.min.y < 0);
  upGeo.dispose();
  downGeo.dispose();
});

test('hasAllText3DGlyphs detects Latin vs non-Latin scripts such as Thai', () => {
  assert.equal(hasAllText3DGlyphs('Steal An Egg'), true);
  assert.equal(hasAllText3DGlyphs("Dandy's World!"), true);
  assert.equal(hasAllText3DGlyphs('Pokémon GO: (2026)'), true);
  assert.equal(hasAllText3DGlyphs('คนใต้เนทีฟ - Native Southerner'), false);
});
