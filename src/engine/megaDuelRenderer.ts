import * as THREE from 'three';
import type { RankingItem, VideoTemplateConfig } from '../types/template';
import {
  clampMegaDuelTilt,
  deriveMegaDuelDefaults,
  isMegaDuelPortraitItem,
  pickMegaDuelNameColor,
  resolveMegaDuelPair,
  sanitizeOneWordHeadline,
  wrapMegaDuelNameLines,
  type MegaDuelIconId,
} from '../utils/megaDuel';
import type { ThumbnailOptions } from '../utils/thumbnailAnalyzer';
import { drawPortraitOrAvatar, getFlagAssetUrl } from './textures';

const MEGA_DUEL_FONT = '"Montserrat", "Barlow Condensed", "Inter", "Arial Black", sans-serif';
const MEGA_DUEL_HEADLINE_FONT = '"Montserrat", "Inter", "Arial Black", sans-serif';

interface MegaDuelDeps {
  renderer: THREE.WebGLRenderer;
  glCanvas: HTMLCanvasElement;
  maxAniso: number;
  imageCache: Map<string, HTMLImageElement>;
}

/**
 * Deterministic pseudo-random helper so tile mosaics and city skyline look identical across exports.
 */
function seededRand(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const col = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  col.getHSL(hsl);
  return hsl;
}

function hslToHex(h: number, s: number, l: number): string {
  const col = new THREE.Color().setHSL(
    ((h % 1) + 1) % 1,
    THREE.MathUtils.clamp(s, 0, 1),
    THREE.MathUtils.clamp(l, 0, 1)
  );
  return `#${col.getHexString()}`;
}

/**
 * Samples an image's average foreground luminance to decide whether a logo sits best
 * on a crisp white panel or a vibrant royal blue panel (so white logos never disappear).
 */
function sampleLogoNeedsBluePanel(img: HTMLImageElement): boolean {
  try {
    const probe = document.createElement('canvas');
    probe.width = 40;
    probe.height = 40;
    const ctx = probe.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, 40, 40);
    const data = ctx.getImageData(0, 0, 40, 40).data;
    let brightCount = 0;
    let opaqueCount = 0;
    let alphaZeroCount = 0;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 40) {
        alphaZeroCount++;
        continue;
      }
      opaqueCount++;
      const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
      if (lum > 0.78) brightCount++;
    }
    if (alphaZeroCount < 160 || opaqueCount === 0) return false;
    return brightCount / opaqueCount > 0.58;
  } catch {
    return false;
  }
}

/**
 * Paints the bright blue sky backdrop with big soft cumulus clouds and a warm upper-left sun glow.
 */
function createMegaDuelSkyTexture(W = 2048, H = 1024): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Vivid saturated blue sky gradient fading into soft warm horizon mist
  const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
  skyGrad.addColorStop(0.0, '#0552c7');
  skyGrad.addColorStop(0.28, '#1486f0');
  skyGrad.addColorStop(0.56, '#5dc0fc');
  skyGrad.addColorStop(0.76, '#c6e8ff');
  skyGrad.addColorStop(0.90, '#e3f0fb');
  skyGrad.addColorStop(1.0, '#b8d1e8');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, W, H);

  // Deeper azure corner behind pillar #2 keeps the blue sky vivid
  const topRightDepth = ctx.createRadialGradient(W * 0.92, H * 0.08, 40, W * 0.92, H * 0.08, W * 0.5);
  topRightDepth.addColorStop(0, 'rgba(3, 86, 190, 0.68)');
  topRightDepth.addColorStop(1, 'rgba(3, 86, 190, 0)');
  ctx.fillStyle = topRightDepth;
  ctx.fillRect(0, 0, W, H);

  // Big soft volumetric cumulus cloud bank with cool underside depth and warm sunlit top
  const drawCloudBank = (
    cx: number,
    cy: number,
    scale: number,
    seed: number,
    warmTint = 0.35
  ) => {
    const rand = seededRand(seed);
    const puffs: Array<{ x: number; y: number; r: number }> = [];
    const count = 14;
    for (let i = 0; i < count; i++) {
      const spread = (i / (count - 1) - 0.5) * 2.15;
      puffs.push({
        x: cx + spread * scale * (0.95 + rand() * 0.3),
        y: cy + (Math.abs(spread) * 0.28 - rand() * 0.38) * scale * 0.52,
        r: scale * (0.3 + (1 - Math.abs(spread) * 0.5) * 0.34 + rand() * 0.14),
      });
    }

    // 1. Deeper cool slate-blue underside shadow (away from upper-left sun)
    for (const p of puffs) {
      const ox = p.r * 0.12;
      const oy = p.r * 0.28;
      const g = ctx.createRadialGradient(p.x + ox, p.y + oy, p.r * 0.08, p.x + ox * 0.8, p.y + oy * 0.8, p.r * 1.18);
      g.addColorStop(0, 'rgba(92, 152, 224, 0.68)');
      g.addColorStop(0.58, 'rgba(148, 198, 248, 0.34)');
      g.addColorStop(1, 'rgba(148, 198, 248, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x + ox * 0.8, p.y + oy * 0.8, p.r * 1.18, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Soft mid-tone cloud volume
    for (const p of puffs) {
      const g = ctx.createRadialGradient(p.x, p.y, p.r * 0.1, p.x, p.y, p.r * 1.04);
      g.addColorStop(0, 'rgba(232, 243, 255, 0.9)');
      g.addColorStop(0.65, 'rgba(208, 230, 252, 0.55)');
      g.addColorStop(1, 'rgba(208, 230, 252, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 1.04, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Bright warm-white sunlit crowns facing upper-left sun
    const warmBlue = Math.round(255 - warmTint * 24);
    const warmGreen = Math.round(255 - warmTint * 6);
    for (const p of puffs) {
      const sx = p.x - p.r * 0.24;
      const sy = p.y - p.r * 0.26;
      const g = ctx.createRadialGradient(sx, sy, p.r * 0.06, p.x - p.r * 0.08, p.y - p.r * 0.1, p.r * 0.95);
      g.addColorStop(0, `rgba(255, ${warmGreen}, ${warmBlue}, 0.99)`);
      g.addColorStop(0.52, `rgba(250, 252, 255, 0.88)`);
      g.addColorStop(1, 'rgba(240, 249, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x - p.r * 0.08, p.y - p.r * 0.1, p.r * 0.95, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  // Large billowing clouds framing the sky behind headline, gap, and skyline
  drawCloudBank(W * 0.16, H * 0.30, 260, 101, 0.55);
  drawCloudBank(W * 0.38, H * 0.20, 245, 202, 0.42);
  drawCloudBank(W * 0.58, H * 0.42, 275, 303, 0.28);
  drawCloudBank(W * 0.82, H * 0.26, 255, 404, 0.22);
  drawCloudBank(W * 0.94, H * 0.46, 220, 505, 0.22);
  drawCloudBank(W * 0.06, H * 0.56, 210, 606, 0.38);
  drawCloudBank(W * 0.66, H * 0.58, 250, 707, 0.18);

  // Warm upper-left sun glow with soft atmospheric golden bloom
  const sunX = W * 0.16;
  const sunY = H * 0.14;
  const sunOuter = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, W * 0.38);
  sunOuter.addColorStop(0, 'rgba(255, 252, 228, 0.98)');
  sunOuter.addColorStop(0.14, 'rgba(255, 241, 184, 0.68)');
  sunOuter.addColorStop(0.38, 'rgba(255, 228, 152, 0.28)');
  sunOuter.addColorStop(0.7, 'rgba(255, 218, 145, 0.08)');
  sunOuter.addColorStop(1, 'rgba(255, 218, 145, 0)');
  ctx.fillStyle = sunOuter;
  ctx.fillRect(0, 0, W, H);

  // Soft hazy atmospheric mist along horizon separating sky & dark skyline
  const mistGrad = ctx.createLinearGradient(0, H * 0.62, 0, H * 0.88);
  mistGrad.addColorStop(0, 'rgba(216, 236, 254, 0)');
  mistGrad.addColorStop(0.68, 'rgba(208, 230, 248, 0.58)');
  mistGrad.addColorStop(1, 'rgba(176, 204, 232, 0.78)');
  ctx.fillStyle = mistGrad;
  ctx.fillRect(0, H * 0.62, W, H * 0.28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp glossy ceramic mosaic tile texture for pillar sides and top.
 */
function createMosaicTileTexture(
  baseHex: string,
  cols: number,
  rows: number,
  seed: number,
  variant: 'front' | 'side' | 'top'
): THREE.CanvasTexture {
  const texW = 1024;
  const texH = Math.max(512, Math.round(texW * (rows / cols)));
  const canvas = document.createElement('canvas');
  canvas.width = texW;
  canvas.height = Math.min(2048, texH);
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  const hsl = hexToHsl(baseHex);
  const rand = seededRand(seed);

  // Vertical sunlit gradient: brighter warm lit front, clearly darker cool-shaded side
  const isGreenish = hsl.h >= 0.2 && hsl.h <= 0.45 && hsl.s > 0.35;
  const topHue = isGreenish ? hsl.h - 0.11 : hsl.h + (hsl.h < 0.08 ? 0.025 : 0);
  const topColor = hslToHex(
    topHue,
    Math.min(1, hsl.s * (variant === 'side' ? 0.92 : 1.14)),
    Math.min(0.72, variant === 'side' ? hsl.l * 0.56 : hsl.l * (isGreenish ? 1.2 : 1.16))
  );
  const midColor = hslToHex(
    hsl.h,
    Math.min(1, hsl.s * (variant === 'side' ? 0.9 : 1.06)),
    variant === 'side' ? hsl.l * 0.40 : hsl.l * 1.02
  );
  const botColor = hslToHex(
    hsl.h,
    Math.min(1, hsl.s * (variant === 'side' ? 0.88 : 1.08)),
    variant === 'side' ? hsl.l * 0.25 : hsl.l * (isGreenish ? 0.88 : 0.82)
  );

  // Base grout fill (slightly brighter highlight grout on front, darker crisp grout on side)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, topColor);
  bgGrad.addColorStop(0.55, midColor);
  bgGrad.addColorStop(1, botColor);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const cellW = W / cols;
  const cellH = H / rows;
  const grout = Math.max(2, Math.round(Math.min(cellW, cellH) * 0.07));

  for (let r = 0; r < rows; r++) {
    const vNorm = r / Math.max(1, rows - 1);
    const rowHue = isGreenish
      ? hsl.h - (1 - vNorm) * 0.11
      : hsl.h + (hsl.h < 0.08 ? (1 - vNorm) * 0.022 : 0);
    const baseL =
      variant === 'side'
        ? THREE.MathUtils.lerp(hsl.l * 0.54, hsl.l * 0.24, vNorm)
        : variant === 'top'
          ? hsl.l * 1.26
          : THREE.MathUtils.lerp(hsl.l * (isGreenish ? 1.24 : 1.15), hsl.l * 0.82, vNorm);

    for (let c = 0; c < cols; c++) {
      const jitter = (rand() - 0.5) * (variant === 'side' ? 0.11 : 0.08);
      const isDarkAccent = rand() < (variant === 'side' ? 0.14 : 0.04);
      const tileL = isDarkAccent ? baseL * 0.52 : baseL + jitter;
      const tileColor = hslToHex(rowHue, Math.min(1, hsl.s * (variant === 'side' ? 0.94 : 1.08)), tileL);

      const x = c * cellW + grout * 0.5;
      const y = r * cellH + grout * 0.5;
      const w = cellW - grout;
      const h = cellH - grout;

      ctx.fillStyle = tileColor;
      ctx.fillRect(x, y, w, h);

      // Glossy inner edge sheen
      ctx.fillStyle = `rgba(255, 255, 255, ${variant === 'side' ? 0.06 : 0.17})`;
      ctx.fillRect(x, y, w, Math.max(1.5, h * 0.14));
      ctx.fillRect(x, y, Math.max(1.5, w * 0.1), h);

      ctx.fillStyle = `rgba(0, 0, 0, ${variant === 'side' ? 0.28 : 0.12})`;
      ctx.fillRect(x, y + h - Math.max(1.5, h * 0.12), w, Math.max(1.5, h * 0.12));
    }
  }

  // Crisp grout highlights
  ctx.strokeStyle =
    variant === 'side' ? 'rgba(200, 225, 255, 0.20)' : 'rgba(255, 248, 226, 0.44)';
  ctx.lineWidth = Math.max(1.5, grout * 0.55);
  for (let c = 0; c <= cols; c++) {
    const x = c * cellW;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    const y = r * cellH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Warm upper-left sun wash & crisp edge rim highlights
  if (variant === 'front') {
    const sunWash = ctx.createRadialGradient(W * 0.06, H * 0.08, 20, W * 0.25, H * 0.22, W * 0.95);
    sunWash.addColorStop(0, 'rgba(255, 245, 208, 0.26)');
    sunWash.addColorStop(0.5, 'rgba(255, 238, 190, 0.08)');
    sunWash.addColorStop(1, 'rgba(255, 238, 190, 0)');
    ctx.fillStyle = sunWash;
    ctx.fillRect(0, 0, W, H);

    const leftRim = ctx.createLinearGradient(0, 0, W * 0.09, 0);
    leftRim.addColorStop(0, 'rgba(255, 249, 224, 0.54)');
    leftRim.addColorStop(1, 'rgba(255, 249, 224, 0)');
    ctx.fillStyle = leftRim;
    ctx.fillRect(0, 0, W * 0.09, H);

    const rightRim = ctx.createLinearGradient(W, 0, W * 0.92, 0);
    rightRim.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
    rightRim.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = rightRim;
    ctx.fillRect(W * 0.92, 0, W * 0.08, H);

    const topRim = ctx.createLinearGradient(0, 0, 0, H * 0.045);
    topRim.addColorStop(0, 'rgba(255, 248, 220, 0.65)');
    topRim.addColorStop(1, 'rgba(255, 248, 220, 0)');
    ctx.fillStyle = topRim;
    ctx.fillRect(0, 0, W, H * 0.045);
  } else if (variant === 'side') {
    const edgeRim = ctx.createLinearGradient(0, 0, W * 0.14, 0);
    edgeRim.addColorStop(0, 'rgba(255, 246, 214, 0.50)');
    edgeRim.addColorStop(1, 'rgba(255, 246, 214, 0)');
    ctx.fillStyle = edgeRim;
    ctx.fillRect(0, 0, W * 0.14, H);

    const topRim = ctx.createLinearGradient(0, 0, 0, H * 0.04);
    topRim.addColorStop(0, 'rgba(255, 248, 220, 0.42)');
    topRim.addColorStop(1, 'rgba(255, 248, 220, 0)');
    ctx.fillStyle = topRim;
    ctx.fillRect(0, 0, W, H * 0.04);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Draws the large rounded inset panel (logo/flag/face crop) + bold uppercase name
 * directly onto a dedicated high-res front-face CanvasTexture so both follow the exact
 * 3D perspective and tilt of the monolith with zero z-fighting.
 */
function createMegaDuelFrontFaceTexture(params: {
  item: RankingItem;
  pillarHex: string;
  pillarW: number;
  pillarH: number;
  panelTopFrac: number; // fraction down from pillar top edge (0..1)
  panelHeightFrac: number; // height of panel relative to pillar height
  nameBottomFrac: number; // fraction above pillar bottom where name ends
  seed: number;
  imageCache: Map<string, HTMLImageElement>;
  maxAniso: number;
  isWinnerLeft: boolean;
}): THREE.CanvasTexture {
  const {
    item,
    pillarHex,
    pillarW,
    pillarH,
    panelTopFrac,
    panelHeightFrac,
    seed,
    imageCache,
    maxAniso,
  } = params;

  const baseTex = createMosaicTileTexture(pillarHex, 10, Math.round(10 * (pillarH / pillarW)), seed, 'front');
  const canvas = baseTex.image as HTMLCanvasElement;
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d')!;

  // Inset rounded panel: ~85% of front face width with crisp thin dark border
  const panelW = Math.round(W * 0.85);
  const panelH = Math.round(H * panelHeightFrac);
  const panelX = Math.round((W - panelW) * 0.5);
  const panelY = Math.round(H * panelTopFrac);
  const panelR = Math.round(Math.min(panelW, panelH) * 0.068);
  const borderPx = Math.max(8, Math.round(panelW * 0.014));

  // Soft outer drop shadow behind inset panel
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = Math.round(W * 0.036);
  ctx.shadowOffsetY = Math.round(W * 0.012);
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.roundRect(panelX, panelY, panelW, panelH, panelR);
  ctx.fill();
  ctx.restore();

  // Inner rounded panel background (clean white, royal blue for white logos, light gradient for portraits — NEVER black)
  const ix = panelX + borderPx;
  const iy = panelY + borderPx;
  const iw = panelW - borderPx * 2;
  const ih = panelH - borderPx * 2;
  const ir = Math.max(8, panelR - borderPx);

  const imgUrl = item.imageUrl ?? '';
  const loadedImg = imgUrl ? imageCache.get(imgUrl) : undefined;
  const hasLoadedImg = Boolean(loadedImg && loadedImg.complete && loadedImg.naturalWidth > 0);
  const isFlag = imgUrl.toLowerCase().includes('/assets/flags/');
  const isLogo =
    imgUrl.toLowerCase().includes('/assets/clubs/') ||
    imgUrl.toLowerCase().includes('/assets/games/');
  const isPortrait = isMegaDuelPortraitItem(item);

  const useBluePanel = isLogo && hasLoadedImg && loadedImg ? sampleLogoNeedsBluePanel(loadedImg) : false;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(ix, iy, iw, ih, ir);
  ctx.clip();

  if (useBluePanel) {
    const grad = ctx.createRadialGradient(ix + iw * 0.5, iy + ih * 0.42, iw * 0.05, ix + iw * 0.5, iy + ih * 0.5, iw * 0.72);
    grad.addColorStop(0, '#3b82f6');
    grad.addColorStop(0.58, '#1d4ed8');
    grad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = grad;
  } else if (isPortrait) {
    const grad = ctx.createLinearGradient(0, iy, 0, iy + ih);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.68, '#f1f5f9');
    grad.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = grad;
  } else {
    const grad = ctx.createRadialGradient(ix + iw * 0.5, iy + ih * 0.45, iw * 0.05, ix + iw * 0.5, iy + ih * 0.5, iw * 0.72);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.75, '#f8fafc');
    grad.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = grad;
  }
  ctx.fillRect(ix, iy, iw, ih);

  // Logos fill ~75% of panel (12.5% padding); portraits keep light clean frame (5.5% padding) with zoomed centered face crop (~70% face)
  const padFrac = isPortrait ? 0.055 : isFlag ? 0.1 : 0.125;
  const cx = ix + iw * padFrac;
  const cy = iy + ih * padFrac;
  const cw = iw * (1 - padFrac * 2);
  const ch = ih * (1 - padFrac * 2);

  if (hasLoadedImg && loadedImg) {
    const imgRatio = loadedImg.naturalWidth / Math.max(1, loadedImg.naturalHeight);
    const boxRatio = cw / Math.max(1, ch);

    if (isLogo || isFlag) {
      let dw = cw;
      let dh = dw / imgRatio;
      if (dh > ch) {
        dh = ch;
        dw = dh * imgRatio;
      }
      const dx = cx + (cw - dw) * 0.5;
      const dy = cy + (ch - dh) * 0.5;
      if (isFlag) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.22)';
        ctx.shadowBlur = Math.round(W * 0.02);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(dx - 3, dy - 3, dw + 6, dh + 6);
        ctx.restore();
      }
      ctx.drawImage(loadedImg, dx, dy, dw, dh);
    } else {
      // Enlarged portrait face crop centered on upper-middle so the face fills ~70% of the light panel
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(cx, cy, cw, ch, Math.max(8, ir * 0.72));
      ctx.clip();
      let sx = 0;
      let sy = 0;
      let sw = loadedImg.naturalWidth;
      let sh = loadedImg.naturalHeight;
      if (imgRatio > boxRatio) {
        sw = loadedImg.naturalHeight * boxRatio;
        sx = (loadedImg.naturalWidth - sw) * 0.5;
      } else {
        sh = loadedImg.naturalWidth / boxRatio;
        sy = Math.max(0, (loadedImg.naturalHeight - sh) * 0.05);
      }
      // Subtle zoom toward upper-center face region so head & facial features dominate the panel cleanly (~70% face)
      const faceZoom = 1.18;
      const zsw = sw / faceZoom;
      const zsh = sh / faceZoom;
      const zsx = sx + (sw - zsw) * 0.5;
      const zsy = Math.max(0, sy + (sh - zsh) * 0.1);
      ctx.drawImage(loadedImg, zsx, zsy, zsw, zsh, cx, cy, cw, ch);
      ctx.restore();

      // Clean thin hairline border around the portrait photo
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.2)';
      ctx.lineWidth = Math.max(3, Math.round(W * 0.0045));
      ctx.beginPath();
      ctx.roundRect(cx, cy, cw, ch, Math.max(8, ir * 0.72));
      ctx.stroke();
    }
  } else {
    drawPortraitOrAvatar(ctx, cx, cy, cw, ch, item.name, pillarHex, imageCache, undefined);
  }

  // Subtle top glossy glass sheen across panel
  const sheen = ctx.createLinearGradient(0, iy, 0, iy + ih * 0.35);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(ix, iy, iw, ih * 0.35);
  ctx.restore();

  // Crisp outer dark panel border
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = borderPx;
  ctx.beginPath();
  ctx.roundRect(
    panelX + borderPx * 0.5,
    panelY + borderPx * 0.5,
    panelW - borderPx,
    panelH - borderPx,
    panelR
  );
  ctx.stroke();

  // Bold uppercase name cleanly below the panel (max 2 lines, auto-contrast, auto-fit)
  const lines = wrapMegaDuelNameLines(item.name);
  const nameZoneTop = panelY + panelH + Math.round(H * 0.036);
  const nameZoneBottom = H - Math.round(H * 0.095);
  const nameZoneH = Math.max(120, nameZoneBottom - nameZoneTop);
  const maxTextW = Math.round(W * 0.84);

  let fontPx =
    lines.length === 1
      ? Math.round(Math.min(nameZoneH * 0.56, W * 0.21))
      : Math.round(Math.min(nameZoneH * 0.44, W * 0.205));
  const minFontPx = Math.round(W * 0.072);

  ctx.font = `900 ${fontPx}px ${MEGA_DUEL_FONT}`;
  while (
    lines.some((ln) => ctx.measureText(ln).width > maxTextW) &&
    fontPx > minFontPx
  ) {
    fontPx -= 3;
    ctx.font = `900 ${fontPx}px ${MEGA_DUEL_FONT}`;
  }

  const lineStep = fontPx * 1.03;
  const totalTextH = lines.length * lineStep;
  const startY = nameZoneTop + Math.max(lineStep * 0.5, (nameZoneH - totalTextH) * 0.36 + lineStep * 0.5);
  const textColor = pickMegaDuelNameColor(pillarHex);
  const isLightText = textColor === '#ffffff';

  ctx.save();
  ctx.font = `900 ${fontPx}px ${MEGA_DUEL_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  for (let i = 0; i < lines.length; i++) {
    const ty = startY + i * lineStep;
    // Soft shadow for depth and clean separation from grout lines
    ctx.shadowColor = isLightText ? 'rgba(0, 0, 0, 0.52)' : 'rgba(255, 255, 255, 0.35)';
    ctx.shadowBlur = Math.round(fontPx * 0.14);
    ctx.shadowOffsetY = Math.round(fontPx * 0.055);
    ctx.fillStyle = textColor;
    ctx.fillText(lines[i], W * 0.5, ty, maxTextW);
  }
  ctx.restore();

  baseTex.anisotropy = maxAniso;
  baseTex.needsUpdate = true;
  return baseTex;
}

/**
 * Generates a muted cool blue-slate window/facade texture for the hazy miniature city skyline.
 */
function createCityBuildingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#536c89';
  ctx.fillRect(0, 0, 128, 256);

  // Subtle floor bands & understated cool windows (zero washed-out pale blocks, never near-black)
  for (let y = 8; y < 248; y += 16) {
    ctx.fillStyle = 'rgba(30, 41, 59, 0.24)';
    ctx.fillRect(0, y + 9, 128, 3);
    for (let x = 8; x < 120; x += 16) {
      const shade = ((x * 7 + y * 13) % 5) * 0.035;
      ctx.fillStyle =
        (x + y) % 48 === 0
          ? `rgba(205, 226, 248, ${0.18 + shade})`
          : `rgba(30, 48, 72, ${0.26 + shade})`;
      ctx.fillRect(x, y, 9, 7);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Builds a cohesive, low, dark-slate, hazy miniature city skyline tucked cleanly behind
 * the pillar base horizon so it adds scale and melts into sky fog without stray foreground blocks.
 */
function createLowPolyCitySkyline(
  leftPos: THREE.Vector3,
  rightPos: THREE.Vector3,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const group = new THREE.Group();
  const cityTex = createCityBuildingTexture();
  const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
  bldgGeo.translate(0, 0.5, 0);
  const bldgMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: cityTex,
    roughness: 0.88,
    metalness: 0.06,
  });

  const rand = seededRand(8842);
  const count = 820;
  const inst = new THREE.InstancedMesh(bldgGeo, bldgMat, count);
  inst.receiveShadow = true;
  inst.castShadow = false;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  // Cohesive muted blue-slate skyline palette — darker than pale white, readable in atmospheric fog
  const palette = ['#465f7a', '#506a88', '#5c7796', '#3d536d', '#4c6582', '#64809e'];

  let placed = 0;
  let attempts = 0;
  while (placed < count && attempts < 4200) {
    attempts++;
    const x = (rand() - 0.5) * 60;
    // Strictly behind the foreground pillar faces (no scattered blocks near camera!)
    const z = -26 + rand() * 22.8;
    if (Math.hypot(x - leftPos.x, z - leftPos.z) < 4.4) continue;
    if (Math.hypot(x - rightPos.x, z - rightPos.z) < 4.2) continue;

    // Tight clustered urban grid so rooftops form a continuous skyline silhouette
    const sx = Math.round(x / 0.82) * 0.82 + (rand() - 0.5) * 0.14;
    const sz = Math.round(z / 0.82) * 0.82 + (rand() - 0.5) * 0.14;
    if (Math.hypot(sx - leftPos.x, sz - leftPos.z) < 4.3) continue;
    if (Math.hypot(sx - rightPos.x, sz - rightPos.z) < 4.1) continue;

    const w = 0.42 + rand() * 0.48;
    const d = 0.42 + rand() * 0.48;
    // Slightly taller clusters near the horizon/left skyline & gap for real city silhouette depth
    const depthBias = THREE.MathUtils.clamp((-sz - 3) / 18, 0.35, 1.0);
    const tallSpike = rand() < 0.11 ? 1.55 + rand() * 0.65 : 1.0;
    const rawH = (0.34 + Math.pow(rand(), 1.65) * 1.15) * (0.65 + depthBias * 0.55) * tallSpike;
    const h = Math.min(2.05, rawH);

    dummy.position.set(sx, 0, sz);
    dummy.scale.set(w, h, d);
    dummy.rotation.y = (Math.floor(rand() * 2) * Math.PI) / 2;
    dummy.updateMatrix();
    inst.setMatrixAt(placed, dummy.matrix);

    color.set(palette[Math.floor(rand() * palette.length)]);
    inst.setColorAt(placed, color);
    placed++;
  }
  inst.count = placed;
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  group.add(inst);

  // Receding blue-slate ground plane fading smoothly into the horizon fog
  const groundGeo = new THREE.PlaneGeometry(240, 240);
  const groundMat = new THREE.MeshStandardMaterial({
    color: '#5b7794',
    roughness: 0.94,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  group.add(ground);

  // Soft cool-blue directional ground shadow layer cast by the warm upper-left sun
  const shadowGeo = new THREE.PlaneGeometry(120, 120);
  const shadowMat = new THREE.ShadowMaterial({
    color: '#13223b',
    opacity: 0.44,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.01;
  shadowPlane.receiveShadow = true;
  group.add(shadowPlane);

  disposables.push(cityTex, bldgGeo, bldgMat, groundGeo, groundMat, shadowGeo, shadowMat);
  return group;
}

/**
 * Adds a soft glowing ground pool matching the pillar's color right where it meets the city.
 */
function createGroundGlowPool(
  hexColor: string,
  pos: THREE.Vector3,
  radius: number,
  disposables: Array<{ dispose: () => void }>
): THREE.Mesh {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const col = new THREE.Color(hexColor);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);

  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.85)`);
  grad.addColorStop(0.38, `rgba(${r}, ${g}, ${b}, 0.42)`);
  grad.addColorStop(0.72, `rgba(${r}, ${g}, ${b}, 0.12)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.62,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(pos.x, 0.04, pos.z);
  disposables.push(tex, geo, mat);
  return mesh;
}

/**
 * Draws the giant single-word hero headline in the upper-left sky:
 * extra-bold black fill, crisp thick white outline, subtle soft shadow, slight tilt,
 * guaranteed >= 3% frame-width clearance from Pillar #1's nearest inset panel edge.
 */
function drawMegaDuelHeadline(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  word: string,
  tiltDeg: number,
  panelLeftEdgeX: number
): { bottomY: number; centerX: number; maxRightX: number } {
  const text = sanitizeOneWordHeadline(word, 'MOST');
  const leftMargin = W * 0.028;
  // Strictly maintain >= 3% of frame width between headline (incl. outline & tilt) and nearest panel
  const maxRightX = Math.max(leftMargin + W * 0.16, panelLeftEdgeX - W * 0.032);
  const availWidth = maxRightX - leftMargin;
  const tiltRad = (tiltDeg * Math.PI) / 180;
  const sinT = Math.abs(Math.sin(tiltRad));
  const cosT = Math.abs(Math.cos(tiltRad));

  // Target ~24% of frame height, auto-fitting strictly within available lane
  let fontPx = Math.round(H * 0.245);
  const minPx = Math.round(H * 0.105);
  const fitsRotated = (fp: number) => {
    ctx.font = `900 ${fp}px ${MEGA_DUEL_HEADLINE_FONT}`;
    const mw = ctx.measureText(text).width;
    const outlinePad = Math.max(12, Math.round(fp * 0.125));
    const rotatedW = mw * cosT + fp * 0.72 * sinT + outlinePad;
    return rotatedW <= availWidth;
  };
  while (!fitsRotated(fontPx) && fontPx > minPx) {
    fontPx -= 3;
  }

  ctx.font = `900 ${fontPx}px ${MEGA_DUEL_HEADLINE_FONT}`;
  const measuredW = ctx.measureText(text).width;
  const outlinePad = Math.max(12, Math.round(fontPx * 0.125));
  const rotatedHalfW = (measuredW * cosT + fontPx * 0.72 * sinT + outlinePad) * 0.5;
  const centerX = leftMargin + (availWidth - rotatedHalfW * 2) * 0.42 + rotatedHalfW;
  const centerY = H * 0.22;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(tiltRad);
  ctx.font = `900 ${fontPx}px ${MEGA_DUEL_HEADLINE_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  // Soft outer dark drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.50)';
  ctx.shadowBlur = Math.round(fontPx * 0.18);
  ctx.shadowOffsetX = Math.round(fontPx * 0.025);
  ctx.shadowOffsetY = Math.round(fontPx * 0.06);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(14, Math.round(fontPx * 0.13));
  ctx.strokeText(text, 0, 0);
  ctx.restore();

  // Crisp pure white border
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(12, Math.round(fontPx * 0.11));
  ctx.strokeText(text, 0, 0);

  // Extra-bold pure black fill
  ctx.fillStyle = '#09090b';
  ctx.fillText(text, 0, 0);
  ctx.restore();

  const halfHeightApprox = fontPx * 0.46 + sinT * measuredW * 0.42;
  return {
    bottomY: centerY + halfHeightApprox,
    centerX,
    maxRightX,
  };
}

/**
 * Draws a giant glossy 3D topic icon (~28% of frame height) with extruded depth,
 * bright rim highlight, outer glow halo, and crisp edge separation.
 */
function drawMegaDuelTopicIcon(
  ctx: CanvasRenderingContext2D,
  icon: MegaDuelIconId,
  centerX: number,
  centerY: number,
  size: number,
  tiltDeg: number
): void {
  const glowColorMap: Record<MegaDuelIconId, string> = {
    dollar: 'rgba(74, 222, 128, 0.82)',
    football: 'rgba(255, 255, 255, 0.72)',
    globe: 'rgba(56, 189, 248, 0.78)',
    speechBubble: 'rgba(56, 189, 248, 0.78)',
    flag: 'rgba(248, 113, 113, 0.74)',
    joystick: 'rgba(129, 140, 248, 0.78)',
  };

  ctx.save();
  ctx.translate(centerX, centerY);

  // Multi-layered soft luminous glow halo behind the 3D icon
  const glow = ctx.createRadialGradient(0, 0, size * 0.08, 0, 0, size * 0.80);
  glow.addColorStop(0, glowColorMap[icon]);
  glow.addColorStop(0.45, glowColorMap[icon].replace(/0\.\d+\)/, '0.28)'));
  glow.addColorStop(0.75, glowColorMap[icon].replace(/0\.\d+\)/, '0.09)'));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.80, 0, Math.PI * 2);
  ctx.fill();

  // Dynamic slight tilt matching headline orientation (gentle -6° when tilt disabled)
  const iconTiltDeg = tiltDeg > 0 ? Math.max(5, tiltDeg * 0.72) : -5;
  ctx.rotate((iconTiltDeg * Math.PI) / 180);

  if (icon === 'dollar') {
    const fontPx = Math.round(size * 1.14);
    ctx.font = `900 ${fontPx}px ${MEGA_DUEL_HEADLINE_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;

    // 3D extruded dark-green depth layers
    const steps = 18;
    for (let i = steps; i >= 1; i--) {
      const ox = -i * (size * 0.0044);
      const oy = i * (size * 0.007);
      ctx.strokeStyle = i > steps - 3 ? '#052e16' : '#14532d';
      ctx.lineWidth = Math.max(12, Math.round(size * 0.09));
      if (i === steps) {
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.56)';
        ctx.shadowBlur = Math.round(size * 0.16);
        ctx.shadowOffsetY = Math.round(size * 0.065);
        ctx.strokeText('$', ox, oy);
        ctx.restore();
      } else {
        ctx.strokeText('$', ox, oy);
      }
      ctx.fillStyle = '#14532d';
      ctx.fillText('$', ox, oy);
    }

    // Bright crisp glowing rim light highlight
    ctx.save();
    ctx.shadowColor = 'rgba(220, 252, 231, 0.85)';
    ctx.shadowBlur = Math.round(size * 0.075);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(12, Math.round(size * 0.082));
    ctx.strokeText('$', 0, 0);
    ctx.restore();

    // Rich glossy emerald-lime gradient face
    const faceGrad = ctx.createLinearGradient(-size * 0.25, -size * 0.52, size * 0.25, size * 0.52);
    faceGrad.addColorStop(0.0, '#d9ff7a');
    faceGrad.addColorStop(0.24, '#4ade80');
    faceGrad.addColorStop(0.62, '#16a34a');
    faceGrad.addColorStop(1.0, '#14532d');
    ctx.fillStyle = faceGrad;
    ctx.fillText('$', 0, 0);

    // Glossy upper-left specular highlight pass
    const specGrad = ctx.createLinearGradient(0, -size * 0.5, 0, -size * 0.02);
    specGrad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    specGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.22)');
    specGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = specGrad;
    ctx.fillText('$', -size * 0.008, -size * 0.008);

    // Bright inner contour bevel
    ctx.strokeStyle = '#bbf7d0';
    ctx.lineWidth = Math.max(4, Math.round(size * 0.02));
    ctx.strokeText('$', 0, 0);
  } else if (icon === 'football') {
    const r = size * 0.44;
    // Drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
    ctx.shadowBlur = Math.round(size * 0.14);
    ctx.shadowOffsetY = Math.round(size * 0.06);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Sphere base gradient
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
    ctx.clip();

    const sphereGrad = ctx.createRadialGradient(-r * 0.3, -r * 0.32, r * 0.08, 0, 0, r * 1.05);
    sphereGrad.addColorStop(0, '#ffffff');
    sphereGrad.addColorStop(0.65, '#e2e8f0');
    sphereGrad.addColorStop(1, '#64748b');
    ctx.fillStyle = sphereGrad;
    ctx.fillRect(-r, -r, r * 2, r * 2);

    // Classic dark pentagon patches + connecting seams
    const drawPoly = (px: number, py: number, pr: number, sides: number, rot = -Math.PI / 2) => {
      ctx.beginPath();
      for (let i = 0; i < sides; i++) {
        const a = rot + (i * Math.PI * 2) / sides;
        const x = px + Math.cos(a) * pr;
        const y = py + Math.sin(a) * pr;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = '#0f172a';
      ctx.fill();
    };
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(4, size * 0.022);
    const pr = r * 0.33;
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * pr * 0.8, Math.sin(a) * pr * 0.8);
      ctx.lineTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85);
      ctx.stroke();
      drawPoly(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, r * 0.32, 5, a);
    }
    drawPoly(0, 0, pr, 5);

    // Glossy specular sheen
    const sheen = ctx.createRadialGradient(-r * 0.34, -r * 0.38, r * 0.04, -r * 0.34, -r * 0.38, r * 0.56);
    sheen.addColorStop(0, 'rgba(255,255,255,0.72)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.arc(-r * 0.34, -r * 0.38, r * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Thick bright outer rim stroke
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(8, size * 0.042);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    ctx.stroke();
  } else if (icon === 'globe') {
    const r = size * 0.44;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
    ctx.shadowBlur = Math.round(size * 0.14);
    ctx.shadowOffsetY = Math.round(size * 0.06);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.93, 0, Math.PI * 2);
    ctx.clip();

    const ocean = ctx.createRadialGradient(-r * 0.32, -r * 0.3, r * 0.08, 0, 0, r * 1.05);
    ocean.addColorStop(0, '#38bdf8');
    ocean.addColorStop(0.55, '#0284c7');
    ocean.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = ocean;
    ctx.fillRect(-r, -r, r * 2, r * 2);

    // Subtle longitude/latitude grid
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = Math.max(2, size * 0.012);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.42, r * 0.92, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.stroke();

    // Stylized emerald continents
    const land = ctx.createLinearGradient(0, -r, 0, r);
    land.addColorStop(0, '#4ade80');
    land.addColorStop(1, '#15803d');
    ctx.fillStyle = land;
    const drawBlob = (pts: Array<[number, number]>) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => {
        if (i === 0) ctx.moveTo(x * r, y * r);
        else ctx.lineTo(x * r, y * r);
      });
      ctx.closePath();
      ctx.fill();
    };
    drawBlob([[-0.72, -0.42], [-0.28, -0.68], [-0.08, -0.35], [-0.22, -0.05], [-0.5, 0.02], [-0.74, -0.18]]);
    drawBlob([[-0.35, 0.14], [-0.05, 0.12], [0.08, 0.44], [-0.14, 0.78], [-0.36, 0.54]]);
    drawBlob([[0.22, -0.56], [0.76, -0.42], [0.85, 0.04], [0.46, 0.2], [0.24, -0.12]]);
    drawBlob([[0.42, 0.34], [0.72, 0.36], [0.68, 0.68], [0.38, 0.6]]);

    // Glossy specular sheen
    const sheen = ctx.createRadialGradient(-r * 0.32, -r * 0.36, r * 0.04, -r * 0.32, -r * 0.36, r * 0.6);
    sheen.addColorStop(0, 'rgba(255,255,255,0.68)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.arc(-r * 0.32, -r * 0.36, r * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(8, size * 0.042);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    ctx.stroke();
  } else if (icon === 'speechBubble') {
    const bw = size * 0.84;
    const bh = size * 0.62;
    const bx = -bw * 0.5;
    const by = -bh * 0.55;
    const br = bh * 0.34;
    const drawBubblePath = (ox = 0, oy = 0) => {
      ctx.beginPath();
      ctx.roundRect(bx + ox, by + oy, bw, bh, br);
      ctx.moveTo(bx + bw * 0.26 + ox, by + bh - 2 + oy);
      ctx.lineTo(bx + bw * 0.12 + ox, by + bh + size * 0.2 + oy);
      ctx.lineTo(bx + bw * 0.46 + ox, by + bh - 2 + oy);
      ctx.closePath();
    };

    // 3D depth extrusion
    for (let i = 10; i >= 1; i--) {
      drawBubblePath(-i * size * 0.006, i * size * 0.008);
      if (i === 10) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.48)';
        ctx.shadowBlur = Math.round(size * 0.14);
        ctx.fillStyle = '#0c4a6e';
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = '#0369a1';
        ctx.fill();
      }
    }

    drawBubblePath();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(10, size * 0.056);
    ctx.lineJoin = 'round';
    ctx.stroke();

    const grad = ctx.createLinearGradient(0, by, 0, by + bh);
    grad.addColorStop(0, '#7dd3fc');
    grad.addColorStop(0.5, '#0ea5e9');
    grad.addColorStop(1, '#0369a1');
    ctx.fillStyle = grad;
    ctx.fill();

    // 3 crisp glowing white chat dots
    ctx.fillStyle = '#ffffff';
    const dotR = size * 0.068;
    for (const dx of [-bw * 0.24, 0, bw * 0.24]) {
      ctx.beginPath();
      ctx.arc(dx, by + bh * 0.5, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (icon === 'flag') {
    const poleX = -size * 0.34;
    const poleTop = -size * 0.46;
    const poleBot = size * 0.48;
    // Flag cloth path (waving pennant)
    const drawFlagPath = (ox = 0, oy = 0) => {
      const fx = poleX + size * 0.05 + ox;
      const fy = -size * 0.39 + oy;
      const fw = size * 0.7;
      const fh = size * 0.48;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.bezierCurveTo(fx + fw * 0.35, fy - fh * 0.16, fx + fw * 0.68, fy + fh * 0.18, fx + fw, fy - fh * 0.04);
      ctx.lineTo(fx + fw, fy + fh * 0.96);
      ctx.bezierCurveTo(fx + fw * 0.68, fy + fh * 1.18, fx + fw * 0.35, fy + fh * 0.84, fx, fy + fh);
      ctx.closePath();
    };

    for (let i = 10; i >= 1; i--) {
      drawFlagPath(-i * size * 0.005, i * size * 0.007);
      ctx.fillStyle = i === 10 ? '#450a0a' : '#7f1d1d';
      ctx.fill();
    }

    drawFlagPath();
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = Math.round(size * 0.12);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(10, size * 0.052);
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    const fg = ctx.createLinearGradient(poleX, -size * 0.4, poleX + size * 0.7, size * 0.1);
    fg.addColorStop(0, '#ff6b6b');
    fg.addColorStop(0.5, '#ef4444');
    fg.addColorStop(1, '#b91c1c');
    ctx.fillStyle = fg;
    ctx.fill();

    // Bold gold star emblem
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    const sx = poleX + size * 0.4;
    const sy = -size * 0.15;
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? size * 0.14 : size * 0.062;
      const px = sx + Math.cos(a) * rr;
      const py = sy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Metallic pole & golden finial sphere
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = size * 0.098;
    ctx.beginPath();
    ctx.moveTo(poleX, poleTop);
    ctx.lineTo(poleX, poleBot);
    ctx.stroke();

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = size * 0.058;
    ctx.beginPath();
    ctx.moveTo(poleX, poleTop);
    ctx.lineTo(poleX, poleBot);
    ctx.stroke();

    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(poleX, poleTop, size * 0.072, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Glossy 3D retro-modern game controller / joystick
    const cw = size * 0.9;
    const ch = size * 0.56;
    const cx = -cw * 0.5;
    const cy = -ch * 0.45;
    const drawPad = (ox = 0, oy = 0) => {
      ctx.beginPath();
      ctx.roundRect(cx + ox, cy + oy, cw, ch, ch * 0.48);
    };

    for (let i = 12; i >= 1; i--) {
      drawPad(-i * size * 0.004, i * size * 0.008);
      if (i === 12) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.48)';
        ctx.shadowBlur = Math.round(size * 0.14);
        ctx.fillStyle = '#1e1b4b';
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = '#312e81';
        ctx.fill();
      }
    }

    drawPad();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(10, size * 0.054);
    ctx.stroke();

    const bodyGrad = ctx.createLinearGradient(0, cy, 0, cy + ch);
    bodyGrad.addColorStop(0, '#818cf8');
    bodyGrad.addColorStop(0.5, '#4f46e5');
    bodyGrad.addColorStop(1, '#312e81');
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Left white D-pad
    const dx = -cw * 0.23;
    const dy = cy + ch * 0.5;
    const arm = size * 0.2;
    const th = size * 0.072;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(dx - arm * 0.5, dy - th * 0.5, arm, th, th * 0.25);
    ctx.roundRect(dx - th * 0.5, dy - arm * 0.5, th, arm, th * 0.25);
    ctx.fill();

    // Right colorful glossy action buttons
    const btns: Array<[number, number, string]> = [
      [cw * 0.23, cy + ch * 0.3, '#facc15'],
      [cw * 0.32, cy + ch * 0.5, '#ef4444'],
      [cw * 0.23, cy + ch * 0.7, '#22c55e'],
      [cw * 0.14, cy + ch * 0.5, '#38bdf8'],
    ];
    for (const [bx, by, col] of btns) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(bx, by, size * 0.058, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = Math.max(2, size * 0.012);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * Renders the dramatic 2-pillar "Mega Duel" YouTube thumbnail via Three.js + 2x supersampled composite.
 */
export async function renderMegaDuelThumbnail(
  outCanvas: HTMLCanvasElement,
  config: VideoTemplateConfig,
  options: ThumbnailOptions,
  deps: MegaDuelDeps,
  ensureImagesLoaded: (urls: string[], cache: Map<string, HTMLImageElement>) => Promise<void>,
  ensureFontsLoaded: () => Promise<void>
): Promise<void> {
  const targetW = Math.max(320, Math.round(options.width));
  const targetH = Math.max(180, Math.round(options.height));
  if (outCanvas.width !== targetW || outCanvas.height !== targetH) {
    outCanvas.width = targetW;
    outCanvas.height = targetH;
  }

  const rw = targetW * 2;
  const rh = targetH * 2;
  const defaults = deriveMegaDuelDefaults(config);
  const { left, right } = resolveMegaDuelPair(
    config.items,
    options.featuredIndices,
    options.pillarColors
  );

  // Preload both items' logos / portraits (and flags if no imageUrl)
  const urls: string[] = [];
  for (const item of [left.item, right.item]) {
    if (item.imageUrl) urls.push(item.imageUrl);
    else {
      const flagUrl = getFlagAssetUrl(item.country);
      if (flagUrl) urls.push(flagUrl);
    }
  }
  await Promise.all([
    ensureImagesLoaded(urls, deps.imageCache),
    ensureFontsLoaded(),
  ]);

  // Helper to resolve fallback flag image if item had no imageUrl
  const hydrateItem = (it: RankingItem): RankingItem => {
    if (it.imageUrl) return it;
    const f = getFlagAssetUrl(it.country);
    return f ? { ...it, imageUrl: f } : it;
  };
  const leftItem = hydrateItem(left.item);
  const rightItem = hydrateItem(right.item);

  const disposables: Array<{ dispose: () => void }> = [];
  const scene = new THREE.Scene();

  try {
    // Low heroic upward perspective, wider 54° FOV so the massive pillars tower over the horizon
    const camera = new THREE.PerspectiveCamera(54, rw / rh, 0.1, 300);
    camera.position.set(-1.25, 1.18, 11.45);
    camera.lookAt(1.45, 4.85, -0.25);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();

    // Vivid bright blue sky backdrop with big volumetric clouds and warm upper-left sun glow
    const skyTex = createMegaDuelSkyTexture(2048, 1024);
    scene.background = skyTex;
    scene.fog = new THREE.Fog('#a9cbe8', 11, 38);
    disposables.push(skyTex);

    // Strong warm golden upper-left sun + cool blue sky fill + crisp warm rim light
    const hemi = new THREE.HemisphereLight('#a9d6ff', '#4b5f78', 0.92);
    scene.add(hemi);

    const sunLight = new THREE.DirectionalLight('#ffebc2', 3.15);
    sunLight.position.set(-22, 24, 18);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.left = -22;
    sunLight.shadow.camera.right = 24;
    sunLight.shadow.camera.top = 24;
    sunLight.shadow.camera.bottom = -10;
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 90;
    sunLight.shadow.radius = 4;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.03;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#fff0c8', 1.15);
    rimLight.position.set(14, 18, -12);
    scene.add(rimLight);

    // Heroic massive 2-pillar placement:
    // #1 Winner (left, closer, ~34% frame width, top cropped cleanly above frame)
    // #2 Challenger (right, slightly behind, ~30% frame width, ~3% gap between pillars, top cropped)
    const p1Pos = new THREE.Vector3(0.3, 0, 1.3);
    const p1W = 5.2;
    const p1D = 3.05;
    const p1H = 13.0;
    const p1RotY = -0.25; // shows rich clearly darker shaded mosaic right side face

    const p2Pos = new THREE.Vector3(7.75, 0, 0.0);
    const p2W = 5.1;
    const p2D = 2.85;
    const p2H = 13.0;
    const p2RotY = -0.22;

    // Cohesive low, dark-slate hazy city skyline behind base horizon + subtle colored ground glow pools
    const cityGroup = createLowPolyCitySkyline(p1Pos, p2Pos, disposables);
    scene.add(cityGroup);

    const glow1 = createGroundGlowPool(left.color, p1Pos, 5.2, disposables);
    const glow2 = createGroundGlowPool(right.color, p2Pos, 4.6, disposables);
    scene.add(glow1, glow2);

    const buildHeroMonolith = (params: {
      item: RankingItem;
      colorHex: string;
      pos: THREE.Vector3;
      w: number;
      d: number;
      h: number;
      rotY: number;
      panelTopFrac: number;
      panelHeightFrac: number;
      seed: number;
      isWinnerLeft: boolean;
    }): THREE.Mesh => {
      const frontTex = createMegaDuelFrontFaceTexture({
        item: params.item,
        pillarHex: params.colorHex,
        pillarW: params.w,
        pillarH: params.h,
        panelTopFrac: params.panelTopFrac,
        panelHeightFrac: params.panelHeightFrac,
        nameBottomFrac: 0.06,
        seed: params.seed,
        imageCache: deps.imageCache,
        maxAniso: deps.maxAniso,
        isWinnerLeft: params.isWinnerLeft,
      });
      const sideTex = createMosaicTileTexture(
        params.colorHex,
        Math.round(9 * (params.d / params.w)),
        Math.round(10 * (params.h / params.w)),
        params.seed + 77,
        'side'
      );
      const topTex = createMosaicTileTexture(params.colorHex, 8, 8, params.seed + 133, 'top');
      sideTex.anisotropy = deps.maxAniso;
      topTex.anisotropy = deps.maxAniso;

      const frontMat = new THREE.MeshBasicMaterial({ map: frontTex, toneMapped: false });
      const sideMat = new THREE.MeshStandardMaterial({
        map: sideTex,
        roughness: 0.34,
        metalness: 0.14,
      });
      const topMat = new THREE.MeshStandardMaterial({
        map: topTex,
        roughness: 0.24,
        metalness: 0.22,
        emissive: new THREE.Color('#fff2cc'),
        emissiveIntensity: 0.14,
      });

      const geo = new THREE.BoxGeometry(params.w, params.h, params.d);
      // BoxGeometry material order: +X (right), -X (left), +Y (top), -Y (bottom), +Z (front), -Z (back)
      const mesh = new THREE.Mesh(geo, [
        sideMat,
        sideMat,
        topMat,
        sideMat,
        frontMat,
        sideMat,
      ]);
      mesh.position.set(params.pos.x, params.h * 0.5, params.pos.z);
      mesh.rotation.y = params.rotY;
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      disposables.push(frontTex, sideTex, topTex, frontMat, sideMat, topMat, geo);
      return mesh;
    };

    const p1Mesh = buildHeroMonolith({
      item: leftItem,
      colorHex: left.color,
      pos: p1Pos,
      w: p1W,
      d: p1D,
      h: p1H,
      rotY: p1RotY,
      panelTopFrac: 0.355,
      panelHeightFrac: 0.355,
      seed: 17,
      isWinnerLeft: true,
    });
    const p2Mesh = buildHeroMonolith({
      item: rightItem,
      colorHex: right.color,
      pos: p2Pos,
      w: p2W,
      d: p2D,
      h: p2H,
      rotY: p2RotY,
      panelTopFrac: 0.35,
      panelHeightFrac: 0.36,
      seed: 93,
      isWinnerLeft: false,
    });
    scene.add(p1Mesh, p2Mesh);

    deps.renderer.toneMappingExposure = 1.06;
    deps.renderer.render(scene, camera);

    // Project Pillar #1's rounded INSET PANEL left edge so headline keeps >= 3% clearance from nearest logo/face
    const p1PanelLeftLocal = new THREE.Vector3(-p1W * 0.425, p1H * (0.5 - 0.355 - 0.1775), p1D * 0.5);
    p1PanelLeftLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), p1RotY);
    p1PanelLeftLocal.add(new THREE.Vector3(p1Pos.x, p1H * 0.5, p1Pos.z));
    const p1PanelLeftNdc = p1PanelLeftLocal.project(camera);
    const panelLeftEdgeX = (p1PanelLeftNdc.x * 0.5 + 0.5) * rw;

    // 2x supersampled composite canvas (draws 3D scene + crisp headline word + glossy 3D topic icon)
    const compCanvas = document.createElement('canvas');
    compCanvas.width = rw;
    compCanvas.height = rh;
    const compCtx = compCanvas.getContext('2d')!;
    compCtx.drawImage(deps.glCanvas, 0, 0, rw, rh);

    const headlineWord = sanitizeOneWordHeadline(
      options.megaDuelHeadlineWord ?? defaults.headlineWord,
      defaults.headlineWord
    );
    const iconId: MegaDuelIconId = options.megaDuelIcon ?? defaults.icon;
    const tiltDeg =
      options.megaDuelTiltEnabled === false
        ? 0
        : clampMegaDuelTilt(options.megaDuelTiltDeg ?? defaults.tiltDeg);

    const showHeadline = options.showHeadline !== false;
    let iconCenterX = rw * 0.145;
    let iconCenterY = rh * 0.55;
    let maxIconRightX = panelLeftEdgeX - rw * 0.024;
    if (showHeadline) {
      const hl = drawMegaDuelHeadline(compCtx, rw, rh, headlineWord, tiltDeg, panelLeftEdgeX);
      iconCenterX = hl.centerX;
      maxIconRightX = hl.maxRightX;
      iconCenterY = Math.min(rh * 0.63, Math.max(rh * 0.52, hl.bottomY + rh * 0.185));
    }

    const showIcon = options.showItemIcons !== false;
    if (showIcon) {
      // Target ~30% of frame height for the visible 3D icon glyph (size * 0.87 ≈ 30%)
      const maxAllowedSize = Math.max(rh * 0.24, (maxIconRightX - rw * 0.025) * 0.96);
      const iconSize = Math.round(Math.min(rh * 0.345, maxAllowedSize));
      const clampedIconX = Math.max(rw * 0.03 + iconSize * 0.44, Math.min(iconCenterX, maxIconRightX - iconSize * 0.4));
      drawMegaDuelTopicIcon(compCtx, iconId, clampedIconX, iconCenterY, iconSize, tiltDeg);
    }

    // Crisp high-quality downsample from 2x (2560x1440) -> 1280x720 output canvas
    const outCtx = outCanvas.getContext('2d')!;
    outCtx.clearRect(0, 0, targetW, targetH);
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(compCanvas, 0, 0, targetW, targetH);
  } finally {
    for (const d of disposables) {
      d.dispose();
    }
  }
}
