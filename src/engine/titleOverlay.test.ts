import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePersistentPillLayout,
  evaluateTitleOverlayPhase,
  fitTitleLinesWithoutTruncation,
  resolveTitleOverlaySettings,
  selectTitleHighlightWordIndex,
} from './titleOverlay';

const approxMeasure = (text: string, fontPx: number) => text.length * fontPx * 0.62;

test('fitTitleLinesWithoutTruncation wraps and shrinks without ellipsis across 16:9 and 9:16', () => {
  const longTitle = 'TOP 50 MOST POPULAR PC GAMES IN THE WORLD 2026 EDITION';
  for (const maxW of [280, 460, 960]) {
    const res = fitTitleLinesWithoutTruncation(longTitle, maxW, 56, 12, approxMeasure, 2);
    assert.ok(res.lines.length >= 1 && res.lines.length <= 2);
    assert.equal(res.lines.join(' '), longTitle);
    assert.ok(!res.lines.some((l) => l.includes('...')));
    for (const line of res.lines) {
      assert.ok(approxMeasure(line, res.fontPx) <= maxW + 1, `Line "${line}" overflowed ${maxW}`);
    }
  }
});

test('selectTitleHighlightWordIndex picks meaningful number or superlative keyword', () => {
  assert.equal(selectTitleHighlightWordIndex(['MOST', 'SPOKEN', 'LANGUAGES']), 0);
  assert.equal(selectTitleHighlightWordIndex(['TOP', '50', 'PC', 'GAMES']), 1);
});

test('computePersistentPillLayout avoids watermark collision in all 3 positions at 16:9 and 9:16', () => {
  const dims = [
    { w: 1280, h: 720 },
    { w: 720, h: 1280 },
  ];
  for (const { w, h } of dims) {
    const uiScale = Math.min(w, h) / 720;
    const safeX = Math.round(w * 0.05);
    const safeY = Math.round(h * 0.05);
    const wm = { x: w - safeX - 210, y: safeY, width: 210, height: 26 };

    for (const pos of ['topLeft', 'topCenter', 'topRight'] as const) {
      const rect = computePersistentPillLayout({
        title: 'TOP 50 MOST POPULAR PC GAMES IN 2026',
        canvasW: w,
        canvasH: h,
        safeX,
        safeY,
        uiScale,
        position: pos,
        sizeScale: 1.0,
        watermark: wm,
        measureWidth: approxMeasure,
      });
      const overlapsWm =
        rect.x < wm.x + wm.width &&
        rect.x + rect.width > wm.x &&
        rect.y < wm.y + wm.height &&
        rect.y + rect.height > wm.y;
      assert.equal(overlapsWm, false, `Pill overlapped watermark at ${w}x${h} pos=${pos}`);
      assert.ok(rect.x >= safeX && rect.x + rect.width <= w - safeX + 1);
    }
  }
});

test('evaluateTitleOverlayPhase morphs smoothly from intro card into persistent pill and hides on outro', () => {
  const settings = resolveTitleOverlaySettings({
    titleIntroDuration: 3.0,
    showPersistentTitlePill: true,
  });
  const atStart = evaluateTitleOverlayPhase(0.5, 45, 40, settings);
  assert.equal(atStart.phase, 'intro');
  assert.ok(atStart.introAlpha > 0.8);

  const midMorph = evaluateTitleOverlayPhase(2.75, 45, 40, settings);
  assert.equal(midMorph.phase, 'morph');
  assert.ok(midMorph.morphT > 0 && midMorph.morphT < 1);

  const persistent = evaluateTitleOverlayPhase(12, 45, 40, settings);
  assert.equal(persistent.phase, 'pill');
  assert.equal(persistent.pillAlpha, 1);

  const outro = evaluateTitleOverlayPhase(41, 45, 40, settings);
  assert.equal(outro.phase, 'hidden');
});
