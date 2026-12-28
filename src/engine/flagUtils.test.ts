import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FLAG_ASPECT_RATIO,
  MIN_ROOF_FLAG_ASPECT_RATIO,
  computeFlagPanelDimensions,
  ensureSvgIntrinsicDimensions,
  isSvgFlagUrl,
  parseSvgViewBox,
  resolveRooftopFlagAspectRatio,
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

test('resolveRooftopFlagAspectRatio ensures rectangular waving ratios for standard flags while preserving cutouts like Nepal', () => {
  // 4:3 flag icons (e.g. USA, UK, Thailand, Sweden) expand to crisp rectangular 5:3 floor
  assert.ok(Math.abs(resolveRooftopFlagAspectRatio(4 / 3, false) - MIN_ROOF_FLAG_ASPECT_RATIO) < 1e-6);
  // 3:2 flags also stay >= 5:3
  assert.ok(Math.abs(resolveRooftopFlagAspectRatio(1.5, false) - MIN_ROOF_FLAG_ASPECT_RATIO) < 1e-6);
  // Wider flags like 2:1 preserve their native wide ratio
  assert.ok(Math.abs(resolveRooftopFlagAspectRatio(2.0, false) - 2.0) < 1e-6);
  // Non-rectangular transparent cutout (Nepal ~0.82) preserves exact cutout aspect ratio
  assert.ok(Math.abs(resolveRooftopFlagAspectRatio(0.82, true) - 0.82) < 1e-6);
  // Square/portrait non-cutout stays unstretched
  assert.ok(Math.abs(resolveRooftopFlagAspectRatio(1.0, false) - 1.0) < 1e-6);
});

test('isSvgFlagUrl matches local SVG flag paths and rejects data/blob/raster URLs', () => {
  assert.equal(isSvgFlagUrl('/assets/flags/us.svg'), true);
  assert.equal(isSvgFlagUrl('/assets/flags/np.svg?v=2'), true);
  assert.equal(isSvgFlagUrl('/assets/flags/th.svg'), true);
  assert.equal(isSvgFlagUrl('/assets/sky_day.jpg'), false);
  assert.equal(isSvgFlagUrl('blob:http://localhost:3000/abc-123'), false);
  assert.equal(isSvgFlagUrl('data:image/svg+xml,<svg/>'), false);
  assert.equal(isSvgFlagUrl(''), false);
});

test('parseSvgViewBox extracts dimensions from viewBox or numeric width/height attributes', () => {
  const us = parseSvgViewBox('<svg xmlns="http://www.w3.org/2000/svg" id="flag-icons-us" viewBox="0 0 640 480">');
  assert.deepEqual(us, { width: 640, height: 480, aspectRatio: 640 / 480 });

  const ca = parseSvgViewBox("<svg viewBox='0, 0, 900, 600'></svg>");
  assert.deepEqual(ca, { width: 900, height: 600, aspectRatio: 1.5 });

  const np = parseSvgViewBox('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 512"></svg>');
  assert.ok(np);
  assert.equal(np.width, 420);
  assert.equal(np.height, 512);
  assert.ok(Math.abs(np.aspectRatio - 420 / 512) < 1e-6);

  const cm = parseSvgViewBox('<svg xmlns="http://www.w3.org/2000/svg" version="1.0" width="900" height="600" viewBox="0 0 9 6">');
  assert.deepEqual(cm, { width: 9, height: 6, aspectRatio: 1.5 });

  const cz = parseSvgViewBox('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600">');
  assert.deepEqual(cz, { width: 900, height: 600, aspectRatio: 1.5 });

  assert.equal(parseSvgViewBox('<svg></svg>'), null);
  assert.equal(parseSvgViewBox('not an svg'), null);
});

test('ensureSvgIntrinsicDimensions injects explicit width/height for viewBox-only SVGs and preserves existing numeric ones', () => {
  // viewBox-only US flag gets explicit 640×480 so Firefox preserves exact 4:3 intrinsic aspect
  const usRaw = '<svg xmlns="http://www.w3.org/2000/svg" id="flag-icons-us" viewBox="0 0 640 480"><path d="M0 0h640v480H0"/></svg>';
  const usRes = ensureSvgIntrinsicDimensions(usRaw);
  assert.ok(usRes);
  assert.equal(usRes.injected, true);
  assert.equal(usRes.width, 640);
  assert.equal(usRes.height, 480);
  assert.ok(Math.abs(usRes.aspectRatio - 4 / 3) < 1e-6);
  assert.match(usRes.svgText, /^<svg width="640" height="480" /);

  // Percentage dimensions are replaced with explicit numeric viewBox dimensions
  const pctRaw = '<svg width="100%" height="100%" viewBox="0 0 640 480"></svg>';
  const pctRes = ensureSvgIntrinsicDimensions(pctRaw);
  assert.ok(pctRes);
  assert.equal(pctRes.injected, true);
  assert.equal(pctRes.width, 640);
  assert.equal(pctRes.height, 480);
  assert.doesNotMatch(pctRes.svgText, /100%/);
  assert.match(pctRes.svgText, /^<svg width="640" height="480" /);

  // Tiny viewBox is scaled up cleanly to minMaxDim while keeping exact aspect ratio
  const tinyRaw = '<svg viewBox="0 0 9 6"></svg>';
  const tinyRes = ensureSvgIntrinsicDimensions(tinyRaw, 512);
  assert.ok(tinyRes);
  assert.equal(tinyRes.injected, true);
  assert.equal(tinyRes.width, 512);
  assert.ok(Math.abs(tinyRes.height - 341.33) < 0.01);
  assert.ok(Math.abs(tinyRes.aspectRatio - 1.5) < 1e-6);

  // Nepal keeps authentic narrow ratio (~0.820)
  const npRaw = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 512"></svg>';
  const npRes = ensureSvgIntrinsicDimensions(npRaw);
  assert.ok(npRes);
  assert.equal(npRes.injected, true);
  assert.equal(npRes.width, 420);
  assert.equal(npRes.height, 512);
  assert.ok(Math.abs(resolveRooftopFlagAspectRatio(npRes.aspectRatio, true) - 420 / 512) < 1e-6);

  // Already explicit numeric width/height (e.g. cm.svg) stays untouched
  const cmRaw = '<svg xmlns="http://www.w3.org/2000/svg" version="1.0" width="900" height="600" viewBox="0 0 9 6"></svg>';
  const cmRes = ensureSvgIntrinsicDimensions(cmRaw);
  assert.ok(cmRes);
  assert.equal(cmRes.injected, false);
  assert.equal(cmRes.svgText, cmRaw);

  // Standard 4:3 US flag maps cleanly through resolveRooftopFlagAspectRatio to 5:3 floor
  assert.ok(Math.abs(resolveRooftopFlagAspectRatio(usRes.aspectRatio, false) - MIN_ROOF_FLAG_ASPECT_RATIO) < 1e-6);

  assert.equal(ensureSvgIntrinsicDimensions('<svg></svg>'), null);
});
