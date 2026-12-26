import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FLAG_ASPECT_RATIO,
  computeFlagPanelDimensions,
  trimUniformFlagBorders,
} from './flagUtils';

function makeRgbaCanvas(
  width: number,
  height: number,
  fillAt: (x: number, y: number) => [number, number, number, number]
): Uint8ClampedArray {
  const arr = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = fillAt(x, y);
      const idx = (y * width + x) * 4;
      arr[idx] = r;
      arr[idx + 1] = g;
      arr[idx + 2] = b;
      arr[idx + 3] = a;
    }
  }
  return arr;
}

test('trimUniformFlagBorders strips black or white letterbox/pillarbox margins without touching genuine flags', () => {
  // 1) Germany flag padded with 12px black pillarbox bars on left & right (120x80 total -> 96x80)
  const dePadded = makeRgbaCanvas(120, 80, (x, y) => {
    if (x < 12 || x >= 108) return [0, 0, 0, 255];
    if (y < 27) return [0, 0, 0, 255];
    if (y < 53) return [221, 0, 0, 255];
    return [255, 206, 0, 255];
  });
  const deTrim = trimUniformFlagBorders(dePadded, 120, 80);
  assert.equal(deTrim.trimmed, true);
  assert.equal(deTrim.cropX, 12);
  assert.equal(deTrim.cropW, 96);
  assert.equal(deTrim.cropH, 80);
  assert.equal(deTrim.hasTransparentCutout, false);

  // 2) Authentic Germany flag without padding (96x64) -> must NOT trim top black stripe
  const deClean = makeRgbaCanvas(96, 64, (_x, y) => {
    if (y < 21) return [0, 0, 0, 255];
    if (y < 43) return [221, 0, 0, 255];
    return [255, 206, 0, 255];
  });
  const deCleanRes = trimUniformFlagBorders(deClean, 96, 64);
  assert.equal(deCleanRes.trimmed, false);
  assert.equal(deCleanRes.cropW, 96);
  assert.equal(deCleanRes.cropH, 64);

  // 3) France tricolor with white top/bottom letterbox bars -> trims top & bottom cleanly
  const frLetterbox = makeRgbaCanvas(90, 80, (x, y) => {
    if (y < 10 || y >= 70) return [255, 255, 255, 255];
    if (x < 30) return [0, 85, 164, 255];
    if (x < 60) return [255, 255, 255, 255];
    return [239, 65, 53, 255];
  });
  const frRes = trimUniformFlagBorders(frLetterbox, 90, 80);
  assert.equal(frRes.trimmed, true);
  assert.equal(frRes.cropY, 10);
  assert.equal(frRes.cropH, 60);
  assert.equal(frRes.cropW, 90);

  // 4) Japan full-field white flag -> must NEVER crop its white field on all 4 sides
  const jpClean = makeRgbaCanvas(90, 60, (x, y) => {
    const dist = Math.hypot(x - 45, y - 30);
    return dist <= 18 ? [188, 0, 45, 255] : [255, 255, 255, 255];
  });
  const jpRes = trimUniformFlagBorders(jpClean, 90, 60);
  assert.equal(jpRes.trimmed, false);
  assert.equal(jpRes.cropW, 90);
  assert.equal(jpRes.cropH, 60);
});

test('trimUniformFlagBorders detects non-rectangular transparent cutouts (e.g. Nepal)', () => {
  const nepal = makeRgbaCanvas(80, 96, (x, y) => {
    const inUpper = y >= 4 && y <= 46 && x >= 4 && x <= 4 + (y - 4) * 1.4;
    const inLower = y > 46 && y <= 92 && x >= 4 && x <= 4 + (y - 28) * 1.1;
    return inUpper || inLower ? [220, 20, 60, 255] : [0, 0, 0, 0];
  });
  const res = trimUniformFlagBorders(nepal, 80, 96);
  assert.equal(res.hasTransparentCutout, true);
  assert.equal(res.trimmed, true);
  assert.ok(res.aspectRatio < 1.0);
});

test('computeFlagPanelDimensions matches exact aspect ratio inside slot bounds with 3:2 default', () => {
  assert.equal(DEFAULT_FLAG_ASPECT_RATIO, 1.5);
  const wide = computeFlagPanelDimensions(4.0, 2.72, 2.0);
  assert.ok(Math.abs(wide.width - 4.0) < 1e-6);
  assert.ok(Math.abs(wide.height - 2.0) < 1e-6);

  const square = computeFlagPanelDimensions(4.0, 2.72, 1.0);
  assert.ok(Math.abs(square.height - 2.72) < 1e-6);
  assert.ok(Math.abs(square.width - 2.72) < 1e-6);

  const nepal = computeFlagPanelDimensions(4.0, 2.72, 0.82);
  assert.ok(Math.abs(nepal.height - 2.72) < 1e-6);
  assert.ok(Math.abs(nepal.width - 2.72 * 0.82) < 1e-6);
});
