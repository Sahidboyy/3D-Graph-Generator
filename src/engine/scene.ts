import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import type {
  CameraControlSettings,
  PreviewQuality,
  VideoTemplateConfig,
} from '../types/template';
import { DEFAULT_CAMERA_CONTROL } from '../types/template';
import {
  BOLD_TILES_FOV_DEG,
  buildPlacementOptionsFromConfig,
  CASH_TILE_WORLD_HEIGHT,
  clamp,
  computeAllPillarPlacements,
  computeCashWorldScale,
  computeCountUpDuration,
  computeCounterStepValue,
  computeDisplayRanks,
  computeDynamicMoneyStepValue,
  computeLayoutFootprintBounds,
  computeReferenceCubePlacement,
  computeTimeline,
  computeValueRanks,
  evaluateCameraWithControls,
  formatDynamicMoneyValue,
  formatStableCounterValue,
  getActAtTime,
  getBoldTilesPanelLayout,
  getCalloutCardLayout,
  hasBoldTilesPopulationOpening,
  resolveBoldTileColors,
  smoothstep,
  splitDisplayUnitSuffix,
} from '../utils/timeline';
import {
  addRooftopArchitecturalDetails,
  createDynamicBeveledPillarShaftGeometry,
  createRooftopSharedResources,
  DEFAULT_PILLAR_CHAMFER,
  type DynamicPillarShaftData,
} from './architecture';
import { createCinematicEnvironment } from './environment';
import {
  attachPillarStyle3DAccents,
  createCityRooftopSkyline,
  createDisplacedPillarBoxGeometry,
  createPillarStyleBasePool,
  createStyledPillarMaterials,
  createUnifiedFloorReflectorShader,
  resolvePillarMaterialSpec,
  subscribeFlagClothPbrMaps,
  type FlagClothPbrMaps,
  type PillarBaseTexturePool,
  type PillarMaterialInstanceSet,
} from './lookMaterials';
import {
  applyFloorFadeUniforms,
  attachFloorReflUniforms,
  createFloorReflUniforms,
  type FloorReflUniforms,
} from './floorReflUniforms';
import {
  computeFlagPanelDimensions,
  DEFAULT_FLAG_ASPECT_RATIO,
  getLogoCardAspectRatio,
  getLogoCategory,
  isFlagPanelEntry,
  isLogoImageUrl,
  isNormalizedFlagSvgBlobUrl,
  isSvgFlagUrl,
  loadNormalizedFlagSvgIntoImage,
  MIN_ROOF_FLAG_ASPECT_RATIO,
  resolveRooftopFlagAspectRatio,
} from './flagUtils';
import {
  computeTightShadowBounds,
  resolveSceneLighting,
  type ResolvedSceneLighting,
  type ShadowCasterBox,
} from './lightingEffects';
import { computeAllPillarHeightPlan } from './heightModes';
import {
  computeAllPillarTriggerTimes,
  evaluateEntranceCameraMicroShake,
  evaluatePillarEntranceAtTime,
  isPillarTargetedForEntrance,
  resolvePillarEntranceSettings,
} from './pillarEntrance';
import {
  buildReferenceCube,
  buildUnitCubeIntroLadder,
  createUnitTagTexture,
} from './unitCube';
import {
  evaluateStyledCameraAtTime,
  getOrBuildCompiledCameraPath,
  resolveCameraSettings,
  type CompiledCameraPath,
} from './cameraModes';
import {
  computePillarVideoTargetTime,
  itemHasActiveVideo,
  MAX_ACTIVE_PILLAR_VIDEOS,
  selectNearestActiveVideoIndices,
} from './pillarVideo';
import { resolveEffectiveSky, SKY_MODE_MAP } from './skyModes';
import {
  computeTopRankNumberPlacement,
  resolvePillarRankPalette,
  resolveRankStyleSettings,
  TOP_RANK_NUMBER_MAX_WIDTH_FRAC,
  type ResolvedPillarRankPalette,
} from './rankColors';
import {
  computePersistentPillLayout,
  evaluateTitleOverlayPhase,
  fitTitleLinesWithoutTruncation,
  resolveTitleOverlaySettings,
  selectTitleHighlightWordIndex,
} from './titleOverlay';
import { resolveEffectiveLook, resolvePillarColorPairs } from './lookStyles';
import { buildBoldTilesPopulationOpening, type BoldTilesOpeningState } from './opening';
import { createPostProcessingPipeline, markCrispOverlaySubtree, type PostProcessingPipeline } from './postprocessing';
import {
  computeEffectiveDpr,
  computeReflectorResolution,
  computeShadowMapResolution,
  getPerformancePresetSpec,
} from './performance';
import { buildHumanScaleLandmark } from './landmarks';
import {
  computeRankTrendLayout,
  createPooledText3DLine,
  createRankTrendTriangleGeometry,
  createText3DGlyphCache,
  hasAllText3DGlyphs,
  measureText3DWidth,
  type Text3DLineController,
} from './text3d';
import {
  BOLD_TILES_FONT,
  createAnchorPalletSignTexture,
  createBoldTilesTopCapTexture,
  createBundleSurfaceMaps,
  createDollarStrapTexture,
  createFlagPanelDropShadowTexture,
  createFlagTexture,
  createFloorArrowTexture,
  createMysteryFlagTexture,
  createPillarTopTexture,
  createThemePillarTextures,
  getFlagAssetUrl,
  STUDIO_FONT,
  THEME_PALETTES,
  updateBoldTilesFlagPanelCanvas,
  updateBoldTilesNameCanvas,
  updateBoldTilesTextStripCanvas,
  updateCashPillarTopTexture,
  updateFlagTextureFromImage,
  updateHeaderCanvas,
  updateMysteryFlagPanelCanvas,
  updateRatioBadgeCanvas,
  updateScaleBadgeCanvas,
} from './textures';
import {
  compute3DNameLineLayout,
  computePillarLabelLayout,
  computeRooftopFlagPoleHeight,
  computeRooftopFlagWidth,
  deriveContrastingPillarTextColor,
  evaluateInfoCardState,
  normalizeInfoCardCorner,
  normalizePillarLabelLayout,
  resolveInfoCardPlacement,
  resolveTextBackgroundSettings,
  resolveTextStyleSettings,
  type ScreenRect,
} from './pillarLabels';
import {
  createFlagClothSim,
  resizeFlagClothSim,
  updateClothSimAtTime,
  type ClothSim,
} from '../utils/cloth';

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _vec3D = new THREE.Vector3();
const _sunRight = new THREE.Vector3();
const _sunUp = new THREE.Vector3();
const _frustum = new THREE.Frustum();
const _projScreenMatrix = new THREE.Matrix4();
const _bbox = new THREE.Box3();
const _hlTintColor = new THREE.Color('#fff4c4');

function createRoundedMonolithShaftGeometry(
  width: number,
  depth: number,
  chamfer: number,
  initialHeight: number,
  worldSpaceUv: boolean,
  topCapDetailEnabled: boolean,
  topCapDetailStrength: number
): DynamicPillarShaftData {
  const hw = Math.max(0.05, width * 0.5);
  const hd = Math.max(0.05, depth * 0.5);
  const c = chamfer > 0.0005 ? Math.max(0.004, Math.min(chamfer, hw * 0.35, hd * 0.35)) : 0;
  const iw = Math.max(0.001, hw - c);
  const id = Math.max(0.001, hd - c);
  const curH0 = Math.max(0.02, initialHeight);
  const topScale0 = c > 0 ? Math.min(1, curH0 / (c * 1.6 + 1e-4)) : 1;
  const yRim0 = Math.max(0, curH0 - c * topScale0);

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const isTopList: number[] = [];
  const topDyList: number[] = [];
  const isSideVList: number[] = [];
  const indices: number[] = [];
  const geometry = new THREE.BufferGeometry();

  const pushV = (
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
    isTop: number,
    topDy: number,
    isSideV: number
  ): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    uvs.push(u, v);
    isTopList.push(isTop);
    topDyList.push(topDy);
    isSideVList.push(isSideV);
    return idx;
  };

  const addQuad = (i0: number, i1: number, i2: number, i3: number) => {
    indices.push(i0, i1, i2, i0, i2, i3);
  };

  const addFlatWall = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    x3: number,
    z3: number,
    nx: number,
    ny: number,
    nz: number,
    uMax: number,
    matIdx: number
  ) => {
    const start = indices.length;
    const vTop = worldSpaceUv ? yRim0 : 1;
    const dyTop = -c;
    const a = pushV(x0, 0, z0, nx, ny, nz, 0, 0, 0, 0, 1);
    const b = pushV(x1, 0, z1, nx, ny, nz, uMax, 0, 0, 0, 1);
    const cV = pushV(x2, yRim0, z2, nx, ny, nz, uMax, vTop, 1, dyTop, 1);
    const d = pushV(x3, yRim0, z3, nx, ny, nz, 0, vTop, 1, dyTop, 1);
    addQuad(a, b, cV, d);
    geometry.addGroup(start, indices.length - start, matIdx);
  };

  // Group 0: +X right flat face
  addFlatWall(hw, id, hw, -id, hw, -id, hw, id, 1, 0, 0, 1, 0);
  // Group 1: -X left flat face
  addFlatWall(-hw, -id, -hw, id, -hw, id, -hw, -id, -1, 0, 0, 1, 1);

  // Group 2: +Y top roof deck (with optional coping lip & reveal seam)
  {
    const start = indices.length;
    const topUv = (x: number, z: number): [number, number] => [
      (x + iw) / (2 * iw),
      1 - (z + id) / (2 * id),
    ];
    const emitFlatYQuad = (xA: number, xB: number, zA: number, zB: number, yOff: number) => {
      const y = curH0 + yOff * topScale0;
      const [u0, v0] = topUv(xA, zB);
      const [u1, v1] = topUv(xB, zB);
      const [u2, v2] = topUv(xB, zA);
      const [u3, v3] = topUv(xA, zA);
      const a = pushV(xA, y, zB, 0, 1, 0, u0, v0, 1, yOff, 0);
      const b = pushV(xB, y, zB, 0, 1, 0, u1, v1, 1, yOff, 0);
      const cV = pushV(xB, y, zA, 0, 1, 0, u2, v2, 1, yOff, 0);
      const d = pushV(xA, y, zA, 0, 1, 0, u3, v3, 1, yOff, 0);
      addQuad(a, b, cV, d);
    };
    const emitGrooveWall = (
      x0: number,
      z0: number,
      x1: number,
      z1: number,
      nx: number,
      nz: number,
      yLowOff: number
    ) => {
      const yLow = curH0 + yLowOff * topScale0;
      const yHigh = curH0;
      const [u0, v0] = topUv(x0, z0);
      const [u1, v1] = topUv(x1, z1);
      const a = pushV(x0, yLow, z0, nx, 0, nz, u0, v0, 1, yLowOff, 0);
      const b = pushV(x1, yLow, z1, nx, 0, nz, u1, v1, 1, yLowOff, 0);
      const cV = pushV(x1, yHigh, z1, nx, 0, nz, u1, v1, 1, 0, 0);
      const d = pushV(x0, yHigh, z0, nx, 0, nz, u0, v0, 1, 0, 0);
      addQuad(a, b, cV, d);
    };

    if (topCapDetailEnabled && Math.min(iw, id) >= 0.08) {
      const sNorm = clamp(topCapDetailStrength / 100, 0, 1);
      const rimBand = clamp(Math.min(iw, id) * (0.05 + 0.04 * sNorm), 0.025, 0.16);
      const grooveBand = clamp(Math.min(iw, id) * (0.028 + 0.022 * sNorm), 0.015, 0.085);
      const grooveDepth = Math.min(c > 0.01 ? c * 0.72 : 0.05, 0.018 + 0.034 * sNorm);
      const mOx = iw - rimBand;
      const mOz = id - rimBand;
      const mIx = mOx - grooveBand;
      const mIz = mOz - grooveBand;
      const yLowOff = -grooveDepth;

      // Outer coping rim at y = curH
      emitFlatYQuad(-iw, iw, mOz, id, 0);
      emitFlatYQuad(-iw, iw, -id, -mOz, 0);
      emitFlatYQuad(-iw, -mOx, -mOz, mOz, 0);
      emitFlatYQuad(mOx, iw, -mOz, mOz, 0);

      // Recessed reveal channel floor
      emitFlatYQuad(-mOx, mOx, mIz, mOz, yLowOff);
      emitFlatYQuad(-mOx, mOx, -mOz, -mIz, yLowOff);
      emitFlatYQuad(-mOx, -mIx, -mIz, mIz, yLowOff);
      emitFlatYQuad(mIx, mOx, -mIz, mIz, yLowOff);

      // Outer groove walls (facing inward toward deck center)
      emitGrooveWall(mOx, mOz, -mOx, mOz, 0, -1, yLowOff);
      emitGrooveWall(-mOx, -mOz, mOx, -mOz, 0, 1, yLowOff);
      emitGrooveWall(mOx, -mOz, mOx, mOz, -1, 0, yLowOff);
      emitGrooveWall(-mOx, mOz, -mOx, -mOz, 1, 0, yLowOff);

      // Inner groove walls (facing outward toward coping rim)
      emitGrooveWall(-mIx, mIz, mIx, mIz, 0, 1, yLowOff);
      emitGrooveWall(mIx, -mIz, -mIx, -mIz, 0, -1, yLowOff);
      emitGrooveWall(mIx, mIz, mIx, -mIz, 1, 0, yLowOff);
      emitGrooveWall(-mIx, -mIz, -mIx, mIz, -1, 0, yLowOff);

      // Main central top deck flush at y = curH
      emitFlatYQuad(-mIx, mIx, -mIz, mIz, 0);
    } else {
      emitFlatYQuad(-iw, iw, -id, id, 0);
    }
    geometry.addGroup(start, indices.length - start, 2);
  }

  // Group 3: -Y bottom flat face
  {
    const start = indices.length;
    const a = pushV(-iw, 0, -id, 0, -1, 0, 0, 1, 0, 0, 0);
    const b = pushV(iw, 0, -id, 0, -1, 0, 1, 1, 0, 0, 0);
    const cV = pushV(iw, 0, id, 0, -1, 0, 1, 0, 0, 0, 0);
    const d = pushV(-iw, 0, id, 0, -1, 0, 0, 0, 0, 0, 0);
    addQuad(a, b, cV, d);
    geometry.addGroup(start, indices.length - start, 3);
  }

  // Group 4: +Z front flat face
  addFlatWall(-iw, hd, iw, hd, iw, hd, -iw, hd, 0, 0, 1, 1, 4);

  // Group 5: -Z back flat face (shares sideMat, so scale U by iw/id to keep 1:1 texel density)
  addFlatWall(iw, -hd, -iw, -hd, -iw, -hd, iw, -hd, 0, 0, -1, iw / id, 5);

  // Group 6: smooth rounded bevels (vertical corners, top horizontal edges, top 3-way octants)
  if (c > 0) {
    const start = indices.length;
    const SEG = 3;
    const corners: ReadonlyArray<{ sx: number; sz: number; phiStart: number }> = [
      { sx: 1, sz: -1, phiStart: 0 },
      { sx: -1, sz: -1, phiStart: Math.PI * 0.5 },
      { sx: -1, sz: 1, phiStart: Math.PI },
      { sx: 1, sz: 1, phiStart: Math.PI * 1.5 },
    ];

    // 6a. 4 vertical corner strips
    const vTopUv = worldSpaceUv ? yRim0 : 1;
    for (const corner of corners) {
      const cx = corner.sx * iw;
      const cz = corner.sz * id;
      const botIdx: number[] = [];
      const topIdx: number[] = [];
      for (let s = 0; s <= SEG; s++) {
        const a = s / SEG;
        const phi = corner.phiStart + a * (Math.PI * 0.5);
        const nx = Math.cos(phi);
        const nz = -Math.sin(phi);
        const px = cx + c * nx;
        const pz = cz + c * nz;
        botIdx.push(pushV(px, 0, pz, nx, 0, nz, a, 0, 0, 0, 1));
        topIdx.push(pushV(px, yRim0, pz, nx, 0, nz, a, vTopUv, 1, -c, 1));
      }
      for (let s = 0; s < SEG; s++) {
        addQuad(botIdx[s], botIdx[s + 1], topIdx[s + 1], topIdx[s]);
      }
    }

    // 6b. 4 top horizontal edge strips (1:1 unstretched world UVs along edge length and across bevel arc)
    const edges: ReadonlyArray<{ phi: number; perpInner: number; halfSpan: number }> = [
      { phi: 0, perpInner: iw, halfSpan: id },
      { phi: Math.PI * 0.5, perpInner: id, halfSpan: iw },
      { phi: Math.PI, perpInner: iw, halfSpan: id },
      { phi: Math.PI * 1.5, perpInner: id, halfSpan: iw },
    ];
    for (const edge of edges) {
      const nHx = Math.cos(edge.phi);
      const nHz = -Math.sin(edge.phi);
      const tAx = -Math.sin(edge.phi);
      const tAz = -Math.cos(edge.phi);
      const ringA: number[] = [];
      const ringB: number[] = [];
      for (let j = 0; j <= SEG; j++) {
        const b = j / SEG;
        const theta = b * (Math.PI * 0.5);
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const nx = nHx * cosT;
        const ny = sinT;
        const nz = nHz * cosT;
        const dyOff = -c + c * sinT;
        const py = curH0 + dyOff * topScale0;
        const offPerp = edge.perpInner + c * cosT;

        const pAx = nHx * offPerp - tAx * edge.halfSpan;
        const pAz = nHz * offPerp - tAz * edge.halfSpan;
        const pBx = nHx * offPerp + tAx * edge.halfSpan;
        const pBz = nHz * offPerp + tAz * edge.halfSpan;

        ringA.push(pushV(pAx, py, pAz, nx, ny, nz, b, 0, 1, dyOff, 0));
        ringB.push(pushV(pBx, py, pBz, nx, ny, nz, b, 2 * edge.halfSpan, 1, dyOff, 0));
      }
      for (let j = 0; j < SEG; j++) {
        addQuad(ringA[j], ringB[j], ringB[j + 1], ringA[j + 1]);
      }
    }

    // 6c. 4 top 3-way spherical corner octants
    const arcWorldLen = Math.PI * 0.5 * c;
    for (const corner of corners) {
      const cx = corner.sx * iw;
      const cz = corner.sz * id;
      const grid: number[][] = [];
      for (let j = 0; j <= SEG; j++) {
        const b = j / SEG;
        const theta = b * (Math.PI * 0.5);
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const dyOff = -c + c * sinT;
        const py = curH0 + dyOff * topScale0;
        const row: number[] = [];
        for (let s = 0; s <= SEG; s++) {
          const a = s / SEG;
          const phi = corner.phiStart + a * (Math.PI * 0.5);
          const nx = cosT * Math.cos(phi);
          const ny = sinT;
          const nz = -cosT * Math.sin(phi);
          const px = cx + c * nx;
          const pz = cz + c * nz;
          row.push(pushV(px, py, pz, nx, ny, nz, a, b * arcWorldLen, 1, dyOff, 0));
        }
        grid.push(row);
      }
      for (let j = 0; j < SEG; j++) {
        for (let s = 0; s < SEG; s++) {
          const i00 = grid[j][s];
          const i10 = grid[j][s + 1];
          const i11 = grid[j + 1][s + 1];
          const i01 = grid[j + 1][s];
          indices.push(i00, i10, i11);
          if (j < SEG - 1) {
            indices.push(i00, i11, i01);
          }
        }
      }
    }

    geometry.addGroup(start, indices.length - start, 6);
  }

  const posAttr = new THREE.Float32BufferAttribute(positions, 3);
  const normAttr = new THREE.Float32BufferAttribute(normals, 3);
  const uvAttr = new THREE.Float32BufferAttribute(uvs, 2);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('normal', normAttr);
  geometry.setAttribute('uv', uvAttr);
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const isTopArr = Uint8Array.from(isTopList);
  const topDyArr = Float32Array.from(topDyList);
  const isSideVArr = Uint8Array.from(isSideVList);
  let lastH = curH0;

  const updateHeight = (height: number) => {
    const safeH = Math.max(0.02, height);
    if (Math.abs(safeH - lastH) < 1e-4) return;
    lastH = safeH;
    const topScale = c > 0 ? Math.min(1, safeH / (c * 1.6 + 1e-4)) : 1;
    const posArr = posAttr.array as Float32Array;
    const uvArr = uvAttr.array as Float32Array;
    const count = isTopArr.length;
    for (let i = 0; i < count; i++) {
      if (isTopArr[i] === 1) {
        const y = Math.max(0, safeH + topDyArr[i] * topScale);
        posArr[i * 3 + 1] = y;
        if (isSideVArr[i] === 1) {
          uvArr[i * 2 + 1] = worldSpaceUv ? y : y / safeH;
        }
      }
    }
    posAttr.needsUpdate = true;
    uvAttr.needsUpdate = true;
    if (geometry.boundingBox) {
      geometry.boundingBox.max.y = safeH;
    }
    if (geometry.boundingSphere) {
      geometry.boundingSphere.center.set(0, safeH * 0.5, 0);
      geometry.boundingSphere.radius = Math.hypot(hw, safeH * 0.5, hd);
    }
  };

  return {
    geometry,
    width,
    depth,
    chamfer: c,
    worldSpaceUv,
    updateHeight,
  };
}

export function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Microsoft Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface VideoStudioEngine {
  renderAtTime: (t: number, cameraControl?: CameraControlSettings) => void;
  renderAtTimeAsync: (t: number, cameraControl?: CameraControlSettings) => Promise<void>;
  setCameraControl: (cameraControl: CameraControlSettings) => void;
  setCameraConfig: (nextConfig: VideoTemplateConfig) => void;
  setShowCameraPath: (show: boolean) => void;
  getCompiledCameraPath: () => CompiledCameraPath;
  setSceneLighting: (nextConfig: VideoTemplateConfig) => void;
  setLightingAndEffects: (shadowIntensity?: number, bloomIntensity?: number) => void;
  setPlaybackActive: (playing: boolean) => void;
  setAudioMuted: (muted: boolean) => void;
  setDynamicResolutionScale: (scale: number) => void;
  setCameraOnlyPreview: (enabled: boolean) => void;
  whenReady: () => Promise<void>;
  isSoftwareGl: boolean;
  renderer: THREE.WebGLRenderer;
  dispose: () => void;
}

export function createVideoStudioEngine(
  displayCanvas: HTMLCanvasElement,
  config: VideoTemplateConfig,
  width: number,
  height: number,
  imageCache: Map<string, HTMLImageElement>,
  quality: PreviewQuality = 'high',
  options?: { isExport?: boolean; isQuickTest?: boolean }
): VideoStudioEngine {
  const ctx2d = displayCanvas.getContext('2d')!;
  const aspect = width / height;
  const pal = THEME_PALETTES[config.theme];
  const isSoftwareGl = detectSoftwareGl();
  const presetSpec = getPerformancePresetSpec(quality);

  const effectiveDpr = computeEffectiveDpr(
    quality,
    typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    Boolean(options?.isExport),
    isSoftwareGl
  );
  const renderW = Math.round(width * effectiveDpr);
  const renderH = Math.round(height * effectiveDpr);
  if (displayCanvas.width !== renderW || displayCanvas.height !== renderH) {
    displayCanvas.width = renderW;
    displayCanvas.height = renderH;
  }

  const glCanvas = document.createElement('canvas');
  glCanvas.width = renderW;
  glCanvas.height = renderH;

  const isQuickTest = Boolean(options?.isQuickTest);
  const isFullExport = Boolean(options?.isExport) && !isQuickTest;
  let dynamicResScale = 1.0;
  let cameraOnlyMode = false;

  const renderer = new THREE.WebGLRenderer({
    canvas: glCanvas,
    antialias: !isSoftwareGl && !isQuickTest,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(effectiveDpr * dynamicResScale);
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const isBoldTiles = config.theme === 'boldTiles';
  const isCashTheme = config.theme === 'cash';
  const look = resolveEffectiveLook(config);
  const useCustomLook = look.usesCustomLook;
  const camSettings = resolveCameraSettings(config);
  const skyCfg = resolveEffectiveSky(config, useCustomLook ? look.floorDef : undefined);
  const useSkyOverride = skyCfg.isExplicitSky || useCustomLook;
  const effectiveEnvIntensity = (useCustomLook
    ? look.pillarStyle === 'polishedMetal'
      ? skyCfg.nightMode
        ? 1.15
        : 1.05
      : look.pillarStyle === 'brushedSteel'
        ? 0.78
        : look.pillarStyle === 'carbonFibre'
          ? 0.72
          : look.pillarStyle === 'frostedGlass'
            ? 0.68
            : look.pillarStyle === 'marble'
              ? 0.48
              : look.pillarStyle === 'neonGrid'
                ? 0.42
                : look.pillarStyle === 'solidColor'
                  ? 0.38
                  : 0.28
    : isBoldTiles
      ? 0.28
      : config.theme === 'cyber'
        ? 0.65
        : config.theme === 'skyscraper'
          ? 1.28
          : config.theme === 'gold' || config.theme === 'trophy'
            ? 1.05
            : 0.86) * skyCfg.def.envBoost * (0.72 + 0.28 * skyCfg.brightnessFactor);

  const activeTier = isFullExport ? 'final' : quality;
  let sceneLighting: ResolvedSceneLighting = resolveSceneLighting(config, activeTier);
  const isExplicitCustomSkyMode = (cfg: VideoTemplateConfig) =>
    Boolean(
      cfg.skyMode &&
        SKY_MODE_MAP[cfg.skyMode] &&
        cfg.skyMode !== 'clearBlueDay' &&
        cfg.skyMode !== 'goldenHour'
    );
  const isDarkOrExplicitAtmosphere = (cfg: VideoTemplateConfig) =>
    isExplicitCustomSkyMode(cfg) ||
    cfg.theme === 'cyber' ||
    (useCustomLook && look.floorDef.nightMode);
  let keepSkyOverride = isDarkOrExplicitAtmosphere(config);

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = sceneLighting.exposure;
  renderer.shadowMap.enabled = !isQuickTest && activeTier !== 'low';
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true;

  const FLOOR_CLIP_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const floorClipArray = [FLOOR_CLIP_PLANE];
  const clippedShadowDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    clippingPlanes: floorClipArray,
  });
  const clippedFlagShadowDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    side: THREE.DoubleSide,
    clippingPlanes: floorClipArray,
  });
  const claimedSubtreeMats = new Set<THREE.Material>();
  const boldNumCapMatClones: Array<THREE.MeshBasicMaterial | THREE.MeshPhysicalMaterial> = [];
  const numCapMatClones: THREE.MeshPhysicalMaterial[] = [];

  const heightPlan = computeAllPillarHeightPlan(config);
  const itemDims = heightPlan.dims;
  const placements = computeAllPillarPlacements(
    itemDims,
    config.cameraLayout,
    buildPlacementOptionsFromConfig(config)
  );
  const layoutBounds = computeLayoutFootprintBounds(
    itemDims,
    placements,
    heightPlan.unitCubeSide,
    heightPlan.keepReferenceCube
  );

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    camSettings.baseFov,
    aspect,
    0.1,
    Math.max(2600, Math.ceil(Math.max(layoutBounds.maxSpan, layoutBounds.maxH) * 5 + 1400))
  );
  camera.layers.enableAll();

  const SUN_DIR = new THREE.Vector3(...sceneLighting.sunDir).normalize();
  const initialAtmoOverride = keepSkyOverride
    ? undefined
    : {
        zenithHex: sceneLighting.skyZenithHex,
        midHex: sceneLighting.skyMidHex,
        horizonHex: sceneLighting.skyHorizonHex,
        cloudLitHex: sceneLighting.cloudLitHex,
        cloudShadeHex: sceneLighting.cloudShadeHex,
        sunColorHex: sceneLighting.sunColorHex,
        hemiGroundHex: sceneLighting.hemiGroundHex,
        cloudAmountPct: config.cloudAmount ?? sceneLighting.preset.cloudAmountPct,
        stormIntensity: sceneLighting.preset.stormIntensity,
      };
  const cinematicEnv = createCinematicEnvironment(
    renderer,
    SUN_DIR,
    config.theme,
    useCustomLook ? look.floorDef : undefined,
    useSkyOverride ? skyCfg : undefined,
    initialAtmoOverride
  );
  scene.environment = cinematicEnv.envMap;
  scene.environmentIntensity = effectiveEnvIntensity;

  const skyFogTint = new THREE.Color(
    keepSkyOverride ? (useSkyOverride ? skyCfg.fogColor : pal.fogColor) : sceneLighting.fogColorHex
  );
  if (keepSkyOverride && skyCfg.isExplicitSky) {
    skyFogTint.multiplyScalar(clamp(0.45 + 0.55 * skyCfg.brightnessFactor, 0.25, 1.35));
  }
  scene.background = skyFogTint.clone();
  cinematicEnv.skyMesh.userData.skipDofDepth = true;
  scene.add(cinematicEnv.skyMesh);
  const computeLinearFogBounds = (camDist: number, density: number, darkMode: boolean) => {
    const safeDensity = Math.max(0.0005, Math.min(0.004, density));
    const near = Math.max(95, camDist * 2.1);
    const span = clamp((darkMode ? 1.15 : 0.72) / safeDensity, 210, 950);
    return { near, far: near + span };
  };
  const applyFloorHorizonColor = (target: THREE.Color, fogTint: THREE.Color, darkMode: boolean) => {
    target.copy(fogTint);
    if (!darkMode) {
      target.lerp(new THREE.Color('#35547B'), 0.52);
    }
  };
  const initFogBounds = computeLinearFogBounds(
    45,
    keepSkyOverride ? sceneLighting.fogDensity * 0.45 : sceneLighting.fogDensity,
    keepSkyOverride
  );
  // Subtle linear Fog starting well past foreground pillars so near/focused pillars stay crisp with zero fog
  scene.fog = sceneLighting.fogEnabled
    ? new THREE.Fog(skyFogTint.clone(), initFogBounds.near, initFogBounds.far)
    : null;

  // 1. Fill & Bounce: HemisphereLight (sky #8AB8F0, warm floor bounce #B89B6A, 0.40)
  const hemiLight = new THREE.HemisphereLight(
    keepSkyOverride ? (useSkyOverride ? skyCfg.hemiSky : '#3b82f6') : sceneLighting.hemiSkyHex,
    keepSkyOverride ? (useSkyOverride ? skyCfg.hemiGround : '#070b14') : sceneLighting.hemiGroundHex,
    sceneLighting.hemiIntensity
  );
  hemiLight.layers.enableAll();
  scene.add(hemiLight);

  // 2. Weak cool fill DirectionalLight angled at a raking front-right-upper angle so shaded +X/+Z faces keep crisp normal relief
  const skyFillLight = new THREE.DirectionalLight(sceneLighting.fillColorHex, sceneLighting.fillIntensity);
  skyFillLight.position.set(105, 105, 155);
  skyFillLight.castShadow = false;
  skyFillLight.layers.enableAll();
  scene.add(skyFillLight);

  // 3. Subtle warm Rim/Back Light (#FFE2B0, 0.8 in High/Final, skipped in Low/Medium, no shadows)
  const rimLight = new THREE.DirectionalLight(sceneLighting.rimColorHex, sceneLighting.rimIntensity);
  rimLight.position.set(-50, 130, -155);
  rimLight.castShadow = false;
  rimLight.visible = sceneLighting.rimEnabled;
  rimLight.layers.enableAll();
  scene.add(rimLight);

  // 4. Primary Sun DirectionalLight (#FFD9A0, 3.2, azimuth 300°, elevation 32°, ONLY shadow-casting light)
  const shadowSunDist = Math.max(
    195,
    Math.ceil(Math.max(layoutBounds.maxSpan, layoutBounds.maxH) * 0.9 + 120)
  );
  const dirLight = new THREE.DirectionalLight(sceneLighting.sunColorHex, sceneLighting.sunIntensity);
  dirLight.position.copy(SUN_DIR).multiplyScalar(shadowSunDist);
  dirLight.castShadow = sceneLighting.castShadowsEnabled;
  const shadowMapSize = computeShadowMapResolution(
    quality,
    renderer.capabilities.maxTextureSize,
    Boolean(options?.isExport),
    isSoftwareGl
  );
  dirLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  dirLight.shadow.camera.left = isBoldTiles ? -56 : -42;
  dirLight.shadow.camera.right = isBoldTiles ? 56 : 42;
  dirLight.shadow.camera.top = isBoldTiles ? 58 : 54;
  dirLight.shadow.camera.bottom = isBoldTiles ? -38 : -30;
  dirLight.shadow.camera.near = 10;
  dirLight.shadow.camera.far = Math.max(420, Math.ceil(shadowSunDist * 2.4));
  dirLight.shadow.camera.updateProjectionMatrix();
  dirLight.shadow.bias = sceneLighting.shadowBias;
  dirLight.shadow.normalBias = Math.max(sceneLighting.shadowNormalBias, 0.035);
  dirLight.shadow.radius = sceneLighting.shadowRadius;
  dirLight.layers.enableAll();
  scene.add(dirLight);
  scene.add(dirLight.target);

  let disposedEngine = false;
  const disposables: Array<{ dispose: () => void }> = [
    cinematicEnv,
    clippedShadowDepthMat,
    clippedFlagShadowDepthMat,
  ];
  const maxAniso = isSoftwareGl ? 4 : renderer.capabilities.getMaxAnisotropy();

  const citySkyline =
    useCustomLook && look.floorDef.horizonCityline
      ? createCityRooftopSkyline(look.floorDef.fogColor)
      : null;
  if (citySkyline) {
    scene.add(citySkyline.group);
    disposables.push(citySkyline);
  }

  const styleBasePool: PillarBaseTexturePool | null = useCustomLook
    ? createPillarStyleBasePool(look.pillarStyle, maxAniso, activeTier, {
        metalVariant: look.pillarMetalVariant,
        marbleVariant: look.pillarMarbleVariant,
        graniteVariant: look.pillarGraniteVariant,
        reliefTexture: look.pillarReliefTexture,
      })
    : null;
  if (styleBasePool) disposables.push(styleBasePool);

  const legacyTexMaxSize = activeTier === 'low' ? 512 : 1024;
  const pillarBaseSet = styleBasePool
    ? styleBasePool.surfaceSet
    : createThemePillarTextures(
        config.theme,
        maxAniso,
        undefined,
        legacyTexMaxSize
      );
  const pillarTopTex = styleBasePool
    ? styleBasePool.topCapTex
    : isBoldTiles
      ? createBoldTilesTopCapTexture(maxAniso, legacyTexMaxSize)
      : createPillarTopTexture(config.theme, maxAniso);
  const bundleMaps = createBundleSurfaceMaps(config.theme, maxAniso);
  const strapTex = createDollarStrapTexture(maxAniso);
  const rooftopRes = createRooftopSharedResources(config.theme);
  const roofTextures: THREE.CanvasTexture[] = [pillarTopTex];
  const BASE_FLOOR_TILE_REPEATS = isBoldTiles || useCustomLook ? 800 : 220;
  const FLOOR_SIZE = Math.max(
    3200,
    Math.ceil((Math.max(layoutBounds.maxSpan, layoutBounds.maxH) * 3.5 + 2400) / 400) * 400
  );
  const FLOOR_TILE_REPEATS = Math.round(FLOOR_SIZE / (3200 / BASE_FLOOR_TILE_REPEATS));
  const FLOOR_TILE_STEP = FLOOR_SIZE / FLOOR_TILE_REPEATS;
  if (!styleBasePool) {
    disposables.push(
      pillarBaseSet.map,
      pillarBaseSet.bumpMap,
      pillarBaseSet.normalMap,
      pillarBaseSet.roughnessMap,
      pillarTopTex
    );
    if (pillarBaseSet.emissiveMap) disposables.push(pillarBaseSet.emissiveMap);
  }
  disposables.push(
    bundleMaps.topMap,
    bundleMaps.topBump,
    bundleMaps.topNormal,
    bundleMaps.topRoughness,
    bundleMaps.sideMap,
    bundleMaps.sideBump,
    bundleMaps.sideNormal,
    strapTex,
    rooftopRes
  );

  // Real planar mirror floor: dark obsidian/slate for legacy themes, or light blue-grey tile grid @ ~30% soft reflection for Bold Tiles
  const floorBaseLinear = isBoldTiles
    ? new THREE.Color('#c8d6e6')
    : config.theme === 'cyber'
      ? new THREE.Color(0.012, 0.018, 0.034)
      : config.theme === 'gold' || config.theme === 'trophy'
        ? new THREE.Color(0.026, 0.028, 0.036)
        : new THREE.Color(0.02, 0.032, 0.055);
  const floorReflUniforms: FloorReflUniforms = createFloorReflUniforms({
    baseColor: floorBaseLinear,
    horizonColor: skyFogTint,
    sunDir: SUN_DIR,
    sunColor: sceneLighting.sunColorHex,
    sunSpecIntensity: 0.62,
    aspect,
    isBoldTiles,
  });
  const FloorReflectorShader = {
    name: 'FloorReflectorShader',
    uniforms: floorReflUniforms,
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      varying vec3 vWorldPos;

      #include <common>
      #include <logdepthbuf_pars_vertex>

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vUv = textureMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform vec3 uBaseColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunSpecIntensity;
      uniform float uAspect;
      uniform float uReflFadeStart;
      uniform float uReflFadeEnd;
      uniform float uHorizonFadeStart;
      uniform float uHorizonFadeEnd;
      uniform float uBoldTiles;
      uniform float uBloomExtract;
      varying vec4 vUv;
      varying vec3 vWorldPos;

      #include <logdepthbuf_pars_fragment>

      float flHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float flNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(flHash(i), flHash(i + vec2(1.0, 0.0)), u.x),
          mix(flHash(i + vec2(0.0, 1.0)), flHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float flFbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
        for (int i = 0; i < 3; i++) {
          v += a * flNoise(p);
          p = rot * p * 2.02 + vec2(7.1, 3.9);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        #include <logdepthbuf_fragment>

        vec2 projUv = clamp(vUv.xy / max(0.0001, vUv.w), vec2(0.002), vec2(0.998));
        vec3 toCam = cameraPosition - vWorldPos;
        float camDist = length(toCam);
        vec3 viewDir = toCam / max(0.0001, camDist);

        // Tightened distance-modulated 9-tap planar reflection blur for crisp near-field pillar reflections
        float blurT = smoothstep(5.0, 74.0, camDist);
        float radius = mix(mix(0.00028, 0.0012, uBoldTiles), mix(0.0032, 0.0052, uBoldTiles), blurT);
        vec2 stepUv = vec2(radius / max(0.5, uAspect), radius);

        vec3 refl = texture2D(tDiffuse, projUv).rgb * 0.32;
        refl += texture2D(tDiffuse, clamp(projUv + vec2(stepUv.x, 0.0), 0.001, 0.999)).rgb * 0.11;
        refl += texture2D(tDiffuse, clamp(projUv - vec2(stepUv.x, 0.0), 0.001, 0.999)).rgb * 0.11;
        refl += texture2D(tDiffuse, clamp(projUv + vec2(0.0, stepUv.y), 0.001, 0.999)).rgb * 0.11;
        refl += texture2D(tDiffuse, clamp(projUv - vec2(0.0, stepUv.y), 0.001, 0.999)).rgb * 0.11;
        refl += texture2D(tDiffuse, clamp(projUv + vec2(stepUv.x, stepUv.y) * 0.72, 0.001, 0.999)).rgb * 0.06;
        refl += texture2D(tDiffuse, clamp(projUv + vec2(-stepUv.x, stepUv.y) * 0.72, 0.001, 0.999)).rgb * 0.06;
        refl += texture2D(tDiffuse, clamp(projUv + vec2(stepUv.x, -stepUv.y) * 0.72, 0.001, 0.999)).rgb * 0.06;
        refl += texture2D(tDiffuse, clamp(projUv - vec2(stepUv.x, stepUv.y) * 0.72, 0.001, 0.999)).rgb * 0.06;

        vec3 floorRgb;
        float fresnel = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 1.9);
        if (uBoldTiles > 0.5) {
          // Architectural honed porcelain slabs with veining, matte grout & Nyquist moiré fade
          vec2 tileCoord = vWorldPos.xz * 0.25;
          vec2 tileId = floor(tileCoord);
          vec2 tileLocal = fract(tileCoord);
          vec2 tileDeriv = max(vec2(0.0001), fwidth(tileCoord));
          float maxDeriv = max(tileDeriv.x, tileDeriv.y);
          float seamFade = (1.0 - smoothstep(0.025, 0.115, maxDeriv)) * (1.0 - smoothstep(42.0, 135.0, camDist));
          float detailFade = 1.0 - smoothstep(0.022, 0.13, maxDeriv);
          float microFade = 1.0 - smoothstep(14.0, 75.0, camDist);

          vec2 edgeDist = min(tileLocal, 1.0 - tileLocal);
          float groutW = max(0.0075, maxDeriv * 0.92);
          float seam = max(
            1.0 - smoothstep(groutW * 0.4, groutW * 1.25, edgeDist.x),
            1.0 - smoothstep(groutW * 0.4, groutW * 1.25, edgeDist.y)
          ) * seamFade;

          float checker = mod(tileId.x + tileId.y, 2.0);
          float tileHash = flHash(tileId + vec2(17.3, 41.9));
          vec3 slabCol = mix(uBaseColor * 0.94, uBaseColor * 1.05, checker * 0.4 + tileHash * 0.6);
          vec2 stoneUv = vWorldPos.xz * 0.45 + tileId * vec2(2.71, 1.93);
          float grain = (flFbm(stoneUv * 0.5) - 0.5) * 0.085 + (flNoise(vWorldPos.xz * 10.5) - 0.5) * 0.04 * microFade;
          slabCol *= 1.0 + grain * detailFade;

          float edgeAo = smoothstep(groutW * 0.8, groutW + 0.038, min(edgeDist.x, edgeDist.y));
          slabCol *= mix(0.91, 1.0, mix(1.0, edgeAo, seamFade));
          vec3 groutCol = uBaseColor * 0.70;
          vec3 litTiles = mix(slabCol, groutCol, seam * 0.78);

          float reflMix = mix(0.24, 0.34, fresnel) * (1.0 - seam * 0.95);
          float distFade = 1.0 - smoothstep(uReflFadeStart, uReflFadeEnd, camDist) * 0.85;
          floorRgb = mix(litTiles, refl, clamp(reflMix * distFade, 0.0, 0.36));
        } else {
          // Subtle architectural slate slabs with micro-grain and recessed joints
          vec2 tileCoord = vWorldPos.xz * 0.16;
          vec2 tileId = floor(tileCoord);
          vec2 tileDeriv = max(vec2(0.0001), fwidth(tileCoord));
          vec2 tileGrid = abs(fract(tileCoord - 0.5) - 0.5) / tileDeriv;
          float seam = 1.0 - min(min(tileGrid.x, tileGrid.y), 1.0);
          float seamFade = 1.0 - smoothstep(30.0, 140.0, camDist);
          float stoneVar = (flFbm(vWorldPos.xz * 0.35 + tileId * 1.7) - 0.5) * 0.22;
          vec3 stoneBase = mix(uBaseColor * (1.0 + stoneVar * seamFade), uBaseColor * 1.48, seam * 0.28 * seamFade);

          float reflStrength = mix(0.48, 0.80, fresnel) * (1.0 - seam * 0.6);
          float distFade = 1.0 - smoothstep(uReflFadeStart, uReflFadeEnd, camDist) * 0.86;
          floorRgb = stoneBase * (0.45 + 0.55 * (1.0 - distFade * 0.35)) + refl * (reflStrength * distFade);
        }

        float horizonBlend = smoothstep(uHorizonFadeStart, uHorizonFadeEnd, camDist);

        // Soft warm specular streak along sun azimuth across reflective floor
        vec3 nSunDir = normalize(uSunDir);
        vec3 reflRay = normalize(vec3(-viewDir.x, max(0.02, viewDir.y), -viewDir.z));
        float alignSun = max(0.0, dot(normalize(vec2(reflRay.x, reflRay.z) + vec2(0.0001)), normalize(vec2(nSunDir.x, nSunDir.z) + vec2(0.0001))));
        float elevMatch = exp(-pow((reflRay.y - max(0.08, nSunDir.y * 0.85)) * 3.8, 2.0));
        float sunSpec = (pow(alignSun, 26.0) * 0.36 + pow(alignSun, 7.0) * 0.12) * elevMatch * mix(0.35, 1.0, fresnel) * uSunSpecIntensity * (1.0 - horizonBlend);
        floorRgb += uSunColor * sunSpec;

        floorRgb = mix(floorRgb, uHorizonColor, horizonBlend * 0.92);

        if (uBloomExtract > 0.5) {
          gl_FragColor = vec4(max(floorRgb - vec3(0.92), vec3(0.0)), 1.0);
        } else {
          gl_FragColor = vec4(max(floorRgb, vec3(0.0)), 1.0);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  };

  const floorGeo = new THREE.PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE);
  let floorObject: THREE.Object3D;
  let currentVisibleHeightChecksum = 0;
  let sceneVisualDirtyVersion = 0;
  let reflPlayingFlag = false;
  let reflRenderedOnce = false;
  let reflLastFov = 0;
  let reflLastHeightSum = -1;
  let reflLastDirtyVer = -1;
  const reflLastCamPos = new THREE.Vector3();
  const reflLastCamQuat = new THREE.Quaternion();

  const attachReflectorSkipGuard = (
    reflector: Reflector,
    origBeforeRender: Reflector['onBeforeRender']
  ) => {
    reflector.onBeforeRender = function (ren, sc, cam, geo, mat, grp) {
      if (sc.overrideMaterial || sc.userData?.isBloomExtract || cameraOnlyMode) return;
      const heightDelta = Math.abs(currentVisibleHeightChecksum - reflLastHeightSum);
      const camPosMoved = cam.position.distanceToSquared(reflLastCamPos) > 1e-6;
      const camRotMoved = Math.abs(cam.quaternion.dot(reflLastCamQuat)) < 0.999999;
      const fovDelta =
        cam instanceof THREE.PerspectiveCamera ? Math.abs(cam.fov - reflLastFov) > 1e-3 : false;
      const waterAnimating =
        useCustomLook && look.floorDef.id === 'water' && reflPlayingFlag;
      if (
        reflRenderedOnce &&
        !camPosMoved &&
        !camRotMoved &&
        !fovDelta &&
        heightDelta < 1e-4 &&
        reflLastDirtyVer === sceneVisualDirtyVersion &&
        !waterAnimating
      ) {
        return;
      }
      reflRenderedOnce = true;
      reflLastCamPos.copy(cam.position);
      reflLastCamQuat.copy(cam.quaternion);
      reflLastFov = cam instanceof THREE.PerspectiveCamera ? cam.fov : 0;
      reflLastHeightSum = currentVisibleHeightChecksum;
      reflLastDirtyVer = sceneVisualDirtyVersion;
      origBeforeRender.call(this, ren, sc, cam, geo, mat, grp);
    };
  };

  const reflResolution = computeReflectorResolution(
    renderW,
    renderH,
    quality,
    renderer.capabilities.maxTextureSize,
    Boolean(options?.isExport),
    isSoftwareGl
  );

  if (isQuickTest) {
    // Fast flat matte floor for Quick Test Export (no planar reflector pass)
    // Keep the single shared floorReflUniforms initialized with all defaults.
    const quickFloorMat = new THREE.MeshBasicMaterial({
      color: keepSkyOverride ? 0x131b2c : 0xdbe4ef,
    });
    const quickFloorMesh = new THREE.Mesh(floorGeo, quickFloorMat);
    quickFloorMesh.rotation.x = -Math.PI / 2;
    quickFloorMesh.renderOrder = 0;
    scene.add(quickFloorMesh);
    floorObject = quickFloorMesh;
    disposables.push(quickFloorMat);
  } else if (useCustomLook) {
    const unifiedShader = createUnifiedFloorReflectorShader(
      look.floorDef,
      look.floorReflection,
      aspect,
      quality
    );
    if (look.floorReflection <= 0.5) {
      // Matte / non-reflective styles (Sand Dunes, Grass Field, Studio Cyc, or 0% slider) skip Reflector second-pass cost
      const staticFloorMat = new THREE.ShaderMaterial({
        uniforms: unifiedShader.uniforms,
        vertexShader: unifiedShader.vertexShader,
        fragmentShader: unifiedShader.fragmentShader,
      });
      attachFloorReflUniforms(staticFloorMat, floorReflUniforms);
      const floorMesh = new THREE.Mesh(floorGeo, staticFloorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.renderOrder = 0;
      scene.add(floorMesh);
      floorObject = floorMesh;
      disposables.push(staticFloorMat);
    } else {
      const floorReflector = new Reflector(floorGeo, {
        clipBias: 0.003,
        textureWidth: reflResolution.width,
        textureHeight: reflResolution.height,
        color: 0xffffff,
        shader: unifiedShader,
        multisample: reflResolution.multisample,
      });
      floorReflector.rotation.x = -Math.PI / 2;
      floorReflector.renderOrder = 0;
      attachFloorReflUniforms(
        floorReflector.material as THREE.ShaderMaterial,
        floorReflUniforms
      );
      attachReflectorSkipGuard(floorReflector, floorReflector.onBeforeRender);
      scene.add(floorReflector);
      floorObject = floorReflector;
      disposables.push(floorReflector);
    }
  } else {
    const floorReflector = new Reflector(floorGeo, {
      clipBias: 0.003,
      textureWidth: reflResolution.width,
      textureHeight: reflResolution.height,
      color: 0xffffff,
      shader: FloorReflectorShader,
      multisample: reflResolution.multisample,
    });
    floorReflector.rotation.x = -Math.PI / 2;
    floorReflector.renderOrder = 0;
    attachFloorReflUniforms(
      floorReflector.material as THREE.ShaderMaterial,
      floorReflUniforms
    );
    attachReflectorSkipGuard(floorReflector, floorReflector.onBeforeRender);
    scene.add(floorReflector);
    floorObject = floorReflector;
    disposables.push(floorReflector);
  }

  if (floorReflUniforms?.uHorizonColor?.value instanceof THREE.Color) {
    applyFloorHorizonColor(floorReflUniforms.uHorizonColor.value, skyFogTint, keepSkyOverride);
  }
  if (floorReflUniforms?.uSunDir?.value instanceof THREE.Vector3) {
    floorReflUniforms.uSunDir.value.copy(SUN_DIR);
  }
  if (floorReflUniforms?.uSunColor?.value instanceof THREE.Color) {
    floorReflUniforms.uSunColor.value.set(sceneLighting.sunColorHex);
  }

  // Load Custom 360 Image or .HDR sky if selected
  if (skyCfg.mode === 'customImage' && skyCfg.customImageUrl) {
    const customUrl = skyCfg.customImageUrl;
    const isHdr =
      customUrl.toLowerCase().includes('.hdr') ||
      customUrl.startsWith('data:application/octet-stream') ||
      customUrl.startsWith('data:image/vnd.radiance');
    if (isHdr) {
      new RGBELoader().load(
        customUrl,
        (hdrTex) => {
          if (disposedEngine) {
            hdrTex.dispose();
            return;
          }
          cinematicEnv.applyCustomEquirectTexture(hdrTex, scene);
        },
        undefined,
        () => {}
      );
    } else {
      new THREE.TextureLoader().load(
        customUrl,
        (imgTex) => {
          if (disposedEngine) {
            imgTex.dispose();
            return;
          }
          imgTex.colorSpace = THREE.SRGBColorSpace;
          cinematicEnv.applyCustomEquirectTexture(imgTex, scene);
        },
        undefined,
        () => {}
      );
    }
  }

  // Transparent shadow catcher directly over the floor for cool #1a2a4a directional cast shadows (0.65 default)
  const shadowFloorGeo = new THREE.PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE);
  const shadowFloorMat = new THREE.ShadowMaterial({
    color: new THREE.Color(sceneLighting.shadowColorHex),
    opacity: sceneLighting.shadowOpacity,
    transparent: true,
    depthWrite: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.FrontSide,
  });
  const shadowFloor = new THREE.Mesh(shadowFloorGeo, shadowFloorMat);
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.y = 0.024;
  shadowFloor.receiveShadow = true;
  shadowFloor.renderOrder = 1;
  shadowFloor.userData.skipDofDepth = true;
  scene.add(shadowFloor);

  disposables.push(floorGeo, shadowFloorGeo, shadowFloorMat);

  // Sky dome motion handled directly via cinematicEnv.skyUniforms.uTime in renderAtTime

  // World-Space $1,000 Stack and $1,000,000 Pallet right beside Pillar 0 (x > 0 on glass floor)
  const bundleGeo = new THREE.BoxGeometry(1.56, 0.14, 0.66);
  const smallNoteGeo = new THREE.BoxGeometry(1.56, 0.055, 0.66);
  const bundleLowerGeo = new THREE.BoxGeometry(1.56, 0.072, 0.66);
  const bundleUpperGeo = new THREE.BoxGeometry(1.552, 0.068, 0.654);
  const bundleTopSheetGeo = new THREE.BoxGeometry(1.556, 0.008, 0.656);
  const bundleStrapGeo = new THREE.BoxGeometry(0.142, 0.154, 0.676);

  const smallLowerGeo = new THREE.BoxGeometry(1.56, 0.028, 0.66);
  const smallUpperGeo = new THREE.BoxGeometry(1.552, 0.025, 0.654);
  const smallTopSheetGeo = new THREE.BoxGeometry(1.556, 0.006, 0.656);
  const smallStrapGeo = new THREE.BoxGeometry(0.142, 0.064, 0.676);

  const bSideMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: bundleMaps.sideMap,
    normalMap: bundleMaps.sideNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.86,
    metalness: 0.02,
    envMapIntensity: 0.3,
  });
  const bTopMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: bundleMaps.topMap,
    bumpMap: bundleMaps.topBump,
    bumpScale: 0.012,
    roughnessMap: bundleMaps.topRoughness,
    roughness: 0.9,
    metalness: 0.02,
    envMapIntensity: 0.28,
  });
  const strapMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: strapTex,
    roughness: 0.44,
    metalness: 0.03,
    envMapIntensity: 0.45,
  });
  const bMats = [bSideMat, bSideMat, bTopMat, bSideMat, bSideMat, bSideMat];

  // Load authentic Series 2009 US $100 Federal Reserve Note onto bundle tops & pillar roofs
  const dollarUrl = '/assets/usd_100_obverse.jpg';
  const applyLoadedDollar = (img: HTMLImageElement) => {
    if (disposedEngine || !isCashTheme || !img.complete || img.naturalWidth === 0) return;
    bundleMaps.applyDollarImage(img);
    updateCashPillarTopTexture(pillarTopTex, img);
    for (const rt of roofTextures) {
      rt.needsUpdate = true;
    }
  };
  if (isCashTheme) {
    const cachedDollarImg = imageCache.get(dollarUrl);
    if (cachedDollarImg && cachedDollarImg.complete && cachedDollarImg.naturalWidth > 0) {
      applyLoadedDollar(cachedDollarImg);
    } else {
      const dollarImg = cachedDollarImg ?? new Image();
      if (!cachedDollarImg) {
        dollarImg.crossOrigin = 'anonymous';
        dollarImg.src = dollarUrl;
        imageCache.set(dollarUrl, dollarImg);
      }
      dollarImg.addEventListener('load', () => applyLoadedDollar(dollarImg), { once: true });
    }
  }

  const buildDollarBundleMesh = (isSmall: boolean, addLooseSheet = false): THREE.Object3D => {
    if (!isCashTheme) {
      const m = new THREE.Mesh(isSmall ? smallNoteGeo : bundleGeo, bMats);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    }
    const g = new THREE.Group();
    const low = new THREE.Mesh(isSmall ? smallLowerGeo : bundleLowerGeo, bMats);
    low.position.y = isSmall ? -0.014 : -0.034;
    low.castShadow = true;
    low.receiveShadow = true;

    const up = new THREE.Mesh(isSmall ? smallUpperGeo : bundleUpperGeo, bMats);
    up.position.y = isSmall ? 0.012 : 0.034;
    up.rotation.y = addLooseSheet ? 0.012 : 0;
    up.castShadow = true;
    up.receiveShadow = true;

    const sheet = new THREE.Mesh(isSmall ? smallTopSheetGeo : bundleTopSheetGeo, bMats);
    sheet.position.y = isSmall ? 0.027 : 0.07;
    if (addLooseSheet) {
      sheet.rotation.y = -0.022;
    }
    sheet.castShadow = true;
    sheet.receiveShadow = true;

    const strap = new THREE.Mesh(isSmall ? smallStrapGeo : bundleStrapGeo, strapMat);
    strap.position.set(0.145, 0.001, 0);
    strap.castShadow = true;
    strap.receiveShadow = true;

    g.add(low, up, sheet, strap);
    return g;
  };

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d')!;
  const sGrad = sCtx.createRadialGradient(64, 64, 12, 64, 64, 62);
  sGrad.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
  sGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.2)');
  sGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadowDiscGeo = new THREE.PlaneGeometry(1, 1);
  const shadowDiscMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
  });
  disposables.push(
    bundleGeo,
    smallNoteGeo,
    bundleLowerGeo,
    bundleUpperGeo,
    bundleTopSheetGeo,
    bundleStrapGeo,
    smallLowerGeo,
    smallUpperGeo,
    smallTopSheetGeo,
    smallStrapGeo,
    bSideMat,
    bTopMat,
    strapMat,
    shadowTex,
    shadowDiscGeo,
    shadowDiscMat
  );

  const addFloorArrow = (
    parent: THREE.Group,
    label: string,
    w: number,
    h: number,
    pos: [number, number, number],
    rotX: number,
    rotZ: number,
    vertical = false
  ) => {
    const tex = createFloorArrowTexture(label, vertical);
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.rotation.set(rotX, 0, rotZ);
    mesh.renderOrder = 2;
    mesh.userData.skipDofDepth = true;
    parent.add(mesh);
    disposables.push(tex, geo, mat);
  };

  // World Group containing $1,000 + $1,000,000 side-by-side right of Pillar 0 (legacy themes only)
  const worldScaleGroup = new THREE.Group();
  worldScaleGroup.visible = config.scaleIntro.enabled && !isBoldTiles;
  scene.add(worldScaleGroup);

  // 5-second instanced population opening (Bold Tiles population template only)
  const hasPopOpening = hasBoldTilesPopulationOpening(config);
  const popOpening = hasPopOpening
    ? buildBoldTilesPopulationOpening(
        disposables,
        pillarBaseSet.map,
        pillarBaseSet.normalMap,
        pillarBaseSet.roughnessMap,
        shadowDiscGeo,
        shadowDiscMat
      )
    : null;
  if (popOpening) {
    scene.add(popOpening.group);
  }

  // 1) $1,000 Stack at x = +4.95, z = +0.55 (real physical width next to wide Pillar 0)
  const smallStackGroup = new THREE.Group();
  smallStackGroup.position.set(4.95, 0, 0.55);
  const smallBundleWrap = new THREE.Group();
  smallBundleWrap.scale.setScalar(0.55); // Real 5.0 units/m proportion next to Pillar 0
  const smallMesh = buildDollarBundleMesh(true, true);
  smallMesh.position.set(0, 0.032, 0);
  const smallShadow = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
  smallShadow.rotation.x = -Math.PI / 2;
  smallShadow.scale.set(1.9, 0.92, 1);
  smallShadow.position.y = 0.012;
  smallShadow.userData.skipDofDepth = true;
  smallBundleWrap.add(smallMesh, smallShadow);
  addFloorArrow(
    smallBundleWrap,
    config.scaleIntro.smallDimLength,
    1.7,
    0.42,
    [0, 0.025, 0.58],
    -Math.PI / 2,
    0
  );
  addFloorArrow(
    smallBundleWrap,
    config.scaleIntro.smallDimWidth,
    1.05,
    0.42,
    [-1.18, 0.025, -0.04],
    -Math.PI / 2,
    Math.PI / 2
  );
  smallBundleWrap.rotation.y = -0.18;

  const smallSignTex = createAnchorPalletSignTexture(
    config.scaleIntro.smallValue,
    config.scaleIntro.smallLabel
  );
  const smallSignGeo = new THREE.PlaneGeometry(1.08, 0.54);
  const smallSignMat = new THREE.MeshBasicMaterial({
    map: smallSignTex,
    transparent: true,
    depthWrite: false,
  });
  const smallSignMesh = new THREE.Mesh(smallSignGeo, smallSignMat);
  smallSignMesh.position.set(0, 0.54, 0);
  smallSignMesh.rotation.y = 0.08;
  smallSignMesh.renderOrder = 2;
  markCrispOverlaySubtree(smallSignMesh);
  smallStackGroup.add(smallBundleWrap, smallSignMesh);
  worldScaleGroup.add(smallStackGroup);
  disposables.push(smallSignTex, smallSignGeo, smallSignMat);

  // 2) $1,000,000 Pallet at x = +7.75, z = +0.45 generating layer-by-layer beside $1,000 & Pillar 0
  const millionGroup = new THREE.Group();
  millionGroup.position.set(7.75, 0, 0.45);
  const millionScaleWrap = new THREE.Group();
  millionScaleWrap.scale.setScalar(isCashTheme ? 0.5 : 0.62);
  const palletLayers: Array<{ mesh: THREE.Object3D; layer: number; targetY: number }> = [];
  for (let l = 0; l < 8; l++) {
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        const b = buildDollarBundleMesh(false, l === 7 && r === 3 && c === 1);
        const ty = 0.07 + l * 0.145;
        b.position.set((c - 1) * 1.6, ty, (r - 1.5) * 0.7);
        millionScaleWrap.add(b);
        palletLayers.push({ mesh: b, layer: l, targetY: ty });
      }
    }
  }
  const strayBundle = buildDollarBundleMesh(false, true);
  strayBundle.position.set(-2.2, 0.07, 1.35);
  strayBundle.rotation.y = 0.25;
  millionScaleWrap.add(strayBundle);
  palletLayers.push({ mesh: strayBundle, layer: 0, targetY: 0.07 });

  const palletShadow = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
  palletShadow.rotation.x = -Math.PI / 2;
  palletShadow.scale.set(5.4, 3.4, 1);
  palletShadow.position.y = 0.012;
  palletShadow.userData.skipDofDepth = true;
  millionScaleWrap.add(palletShadow);
  addFloorArrow(
    millionScaleWrap,
    config.scaleIntro.largeDimLength,
    4.9,
    0.72,
    [0, 0.03, 2.05],
    -Math.PI / 2,
    0
  );
  addFloorArrow(
    millionScaleWrap,
    config.scaleIntro.largeDimHeight,
    1.3,
    1.3,
    [2.95, 0.65, 1.4],
    0,
    0,
    true
  );

  const largeSignTex = createAnchorPalletSignTexture(
    config.scaleIntro.largeValue,
    config.scaleIntro.largeLabel
  );
  const largeSignGeo = new THREE.PlaneGeometry(2.85, 1.42);
  const largeSignMat = new THREE.MeshBasicMaterial({
    map: largeSignTex,
    transparent: true,
    depthWrite: false,
  });
  const largeSignMesh = new THREE.Mesh(largeSignGeo, largeSignMat);
  largeSignMesh.position.set(0, 2.28, 0);
  largeSignMesh.rotation.y = -0.12;
  largeSignMesh.renderOrder = 2;
  markCrispOverlaySubtree(largeSignMesh);
  millionScaleWrap.add(largeSignMesh);
  millionGroup.add(millionScaleWrap);
  worldScaleGroup.add(millionGroup);
  disposables.push(largeSignTex, largeSignGeo, largeSignMat);

  // Foreground Real-World Scale Human Landmark (omitted on Bold Tiles per Section 7)
  const landmarksGroup = new THREE.Group();
  landmarksGroup.visible = !isBoldTiles;
  const humanLandmark = buildHumanScaleLandmark(shadowDiscGeo, shadowDiscMat, disposables);
  humanLandmark.position.set(3.25, 0, 3.3);
  humanLandmark.rotation.y = -0.14;

  landmarksGroup.add(humanLandmark);
  scene.add(landmarksGroup);

  // Shared Pillar Materials & Accessory Geometries
  const pillarsGroup = new THREE.Group();
  scene.add(pillarsGroup);

  const applyPolishedSheenShader = (mat: THREE.MeshPhysicalMaterial, strength = 0.22) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSheenStrength = { value: strength };
      shader.vertexShader =
        'varying vec2 vSheenUv;\nvarying vec3 vWorldNormal;\nvarying vec3 vWorldPosition;\n' +
        shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vSheenUv = uv;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );
      shader.fragmentShader =
        'uniform float uSheenStrength;\nvarying vec2 vSheenUv;\nvarying vec3 vWorldNormal;\nvarying vec3 vWorldPosition;\n' +
        shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `float frontFacing = smoothstep(0.35, 0.85, vWorldNormal.z);
        float verticalSide = (1.0 - smoothstep(0.35, 0.75, abs(vWorldNormal.y))) * frontFacing;
        vec3 vViewDir = normalize(cameraPosition - vWorldPosition);
        float fresnelGloss = pow(1.0 - clamp(abs(dot(vViewDir, normalize(vWorldNormal))), 0.0, 1.0), 2.2);
        float softboxMain = exp(-pow((vSheenUv.x - 0.72) * 5.2, 2.0));
        float softboxEdge = exp(-pow((vSheenUv.x - 0.14) * 7.5, 2.0)) * 0.55;
        float skySheen = smoothstep(0.05, 0.95, fract(vSheenUv.y * 0.35 + 0.45));
        float specFactor = (softboxMain * 0.85 + softboxEdge + fresnelGloss * 0.75) * verticalSide * uSheenStrength;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.95, 0.98, 1.0), clamp(specFactor * mix(0.7, 1.15, skySheen), 0.0, 0.34));
        // Pillar-ground contact AO near bottom 1.4m
        float groundAo = mix(0.68, 1.0, smoothstep(0.05, 1.4, vWorldPosition.y));
        gl_FragColor.rgb *= groundAo;
        #include <tonemapping_fragment>`
      );
    };
  };

  const plinthMat = new THREE.MeshPhysicalMaterial({
    color: pal.plinthColor,
    roughness: 0.24,
    metalness: 0.48,
    clearcoat: 0.75,
    clearcoatRoughness: 0.14,
    reflectivity: 0.9,
    envMapIntensity: 0.85,
  });
  const revealMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.36,
    metalness: 0.72,
  });
  const capRimMat = new THREE.MeshPhysicalMaterial({
    color: pal.pillarTopColor,
    roughness: 0.2,
    metalness: 0.56,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    reflectivity: 0.95,
    envMapIntensity: 0.95,
  });
  const capTopMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pillarTopTex,
    roughness: 0.56,
    metalness: 0.12,
  });

  // 3D Recessed Slim Brushed-Metal Portrait & Flag Bezel Frame sized to exact 1:1 square cavity
  const bezelOuterW = 1.615;
  const bezelOuterH = 1.615;
  const bezelHoleW = 1.56;
  const bezelHoleH = 1.56;
  const bezelOuter = new THREE.Shape();
  bezelOuter.moveTo(-bezelOuterW, -bezelOuterH);
  bezelOuter.lineTo(bezelOuterW, -bezelOuterH);
  bezelOuter.lineTo(bezelOuterW, bezelOuterH);
  bezelOuter.lineTo(-bezelOuterW, bezelOuterH);
  bezelOuter.closePath();
  const bezelHole = new THREE.Path();
  bezelHole.moveTo(-bezelHoleW, -bezelHoleH);
  bezelHole.lineTo(-bezelHoleW, bezelHoleH);
  bezelHole.lineTo(bezelHoleW, bezelHoleH);
  bezelHole.lineTo(bezelHoleW, -bezelHoleH);
  bezelHole.closePath();
  bezelOuter.holes.push(bezelHole);
  const portraitBezelGeo = new THREE.ExtrudeGeometry(bezelOuter, {
    depth: 0.046,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: config.theme === 'gold' || config.theme === 'trophy' ? '#a16207' : '#475569',
    roughness: 0.2,
    metalness: 0.9,
    envMapIntensity: 1.4,
  });
  const bezelBackingGeo = new THREE.PlaneGeometry(bezelHoleW * 2, bezelHoleH * 2);
  const bezelBackingMat = new THREE.MeshStandardMaterial({
    color: '#dce6f2',
    roughness: 0.78,
    metalness: 0.05,
  });
  const bezelGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.14,
    metalness: 0.02,
    clearcoat: 0.32,
    clearcoatRoughness: 0.14,
    specularIntensity: 0.24,
    envMapIntensity: 0.38,
    transparent: true,
    opacity: 0.045,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const cornerBevelMat = new THREE.MeshPhysicalMaterial({
    color:
      config.theme === 'gold' || config.theme === 'trophy'
        ? '#facc15'
        : config.theme === 'cyber'
          ? '#38bdf8'
          : '#94a3b8',
    metalness: 0.85,
    roughness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.35,
  });
  disposables.push(bezelBackingGeo, bezelBackingMat, bezelGlassMat, cornerBevelMat);

  const stanchionGeo = new THREE.CylinderGeometry(0.055, 0.055, 1, 10);
  const poleFlangeGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.06, 14);
  const poleSocketGeo = new THREE.CylinderGeometry(0.072, 0.082, 0.18, 12);
  const poleGeo = new THREE.CylinderGeometry(
    isBoldTiles ? 0.068 : 0.074,
    isBoldTiles ? 0.072 : 0.078,
    1.0,
    12
  );
  const poleMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    metalness: 0.85,
    roughness: 0.18,
  });
  const finialGeo = new THREE.SphereGeometry(isBoldTiles ? 0.095 : 0.115, 12, 12);
  const finialMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    metalness: 0.9,
    roughness: 0.16,
  });
  const pillarShadowGeo = new THREE.PlaneGeometry(1, 1);
  const contactAoMat = new THREE.MeshBasicMaterial({
    map: cinematicEnv.contactAoTex,
    transparent: true,
    depthWrite: false,
    opacity: useCustomLook
      ? look.floorDef.nightMode
        ? 0.85
        : look.floorDef.id === 'studioCyc'
          ? 0.55
          : 0.7
      : isBoldTiles
        ? 0.68
        : config.theme === 'cyber'
          ? 0.78
          : 0.72,
  });
  const flagDropShadowTex = isBoldTiles ? createFlagPanelDropShadowTexture() : null;
  const flagDropShadowMat = flagDropShadowTex
    ? new THREE.MeshBasicMaterial({
        map: flagDropShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.76,
      })
    : null;
  disposables.push(contactAoMat);
  if (flagDropShadowTex) disposables.push(flagDropShadowTex);
  if (flagDropShadowMat) disposables.push(flagDropShadowMat);
  const trophyGoldMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    metalness: 0.9,
    roughness: 0.15,
  });
  const trophyBaseMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.45,
    roughness: 0.32,
  });
  const trophyCupPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.16, 0.0),
    new THREE.Vector2(0.14, 0.12),
    new THREE.Vector2(0.06, 0.22),
    new THREE.Vector2(0.055, 0.42),
    new THREE.Vector2(0.15, 0.56),
    new THREE.Vector2(0.24, 0.78),
    new THREE.Vector2(0.27, 1.02),
    new THREE.Vector2(0.22, 1.02),
    new THREE.Vector2(0.19, 0.78),
    new THREE.Vector2(0.0, 0.58),
  ];
  const trophyCupGeo = new THREE.LatheGeometry(trophyCupPoints, 20);
  const trophyHandleGeo = new THREE.TorusGeometry(0.14, 0.025, 8, 16, Math.PI);
  const trophyPlinthGeo = new THREE.CylinderGeometry(0.19, 0.22, 0.14, 16);
  disposables.push(
    plinthMat,
    revealMat,
    capRimMat,
    capTopMat,
    portraitBezelGeo,
    bezelMat,
    stanchionGeo,
    poleFlangeGeo,
    poleSocketGeo,
    poleGeo,
    poleMat,
    finialGeo,
    finialMat,
    pillarShadowGeo,
    trophyGoldMat,
    trophyBaseMat,
    trophyCupGeo,
    trophyHandleGeo,
    trophyPlinthGeo
  );

  const buildGoldenTrophyMesh = () => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(trophyPlinthGeo, trophyBaseMat);
    base.position.y = 0.07;
    const cup = new THREE.Mesh(trophyCupGeo, trophyGoldMat);
    cup.position.y = 0.14;
    const handleL = new THREE.Mesh(trophyHandleGeo, trophyGoldMat);
    handleL.position.set(-0.22, 0.94, 0);
    handleL.rotation.z = Math.PI / 2;
    const handleR = new THREE.Mesh(trophyHandleGeo, trophyGoldMat);
    handleR.position.set(0.22, 0.94, 0);
    handleR.rotation.z = -Math.PI / 2;
    g.add(base, cup, handleL, handleR);
    return g;
  };

  // Shared Procedural 3D Extruded Number Font & Grounded Plinth Materials
  const glyphCache = createText3DGlyphCache(0.28, 0.03, 0.025);
  const isMoneyTheme = config.theme === 'cash' || config.unitPrefix.includes('$');
  const isGoldOrTrophy = config.theme === 'gold' || config.theme === 'trophy';
  const numFaceColor = isMoneyTheme
    ? '#ecfdf5'
    : isGoldOrTrophy
      ? '#fde047'
      : config.theme === 'cyber'
        ? '#67e8f9'
        : '#ffffff';
  const numEmissiveColor = isMoneyTheme
    ? '#22c55e'
    : isGoldOrTrophy
      ? '#ca8a04'
      : config.theme === 'cyber'
        ? '#06b6d4'
        : '#cbd5e1';
  const numCapMat = new THREE.MeshPhysicalMaterial({
    color: numFaceColor,
    emissive: new THREE.Color(numEmissiveColor),
    emissiveIntensity: config.theme === 'cyber' ? 0.38 : isMoneyTheme ? 0.24 : 0.22,
    roughness: 0.18,
    metalness: isGoldOrTrophy ? 0.52 : 0.14,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.05,
  });
  const numSideMat = new THREE.MeshStandardMaterial({
    color: isMoneyTheme ? '#052e16' : isGoldOrTrophy ? '#452b05' : '#0f172a',
    roughness: 0.28,
    metalness: 0.74,
    envMapIntensity: 1.15,
  });
  const unitCapMat = new THREE.MeshPhysicalMaterial({
    color: isMoneyTheme ? '#dcfce7' : '#f1f5f9',
    emissive: new THREE.Color(isMoneyTheme ? '#16a34a' : '#94a3b8'),
    emissiveIntensity: 0.18,
    roughness: 0.26,
    metalness: 0.16,
    clearcoat: 0.55,
    envMapIntensity: 0.85,
  });
  const numPedestalBaseMat = new THREE.MeshPhysicalMaterial({
    color: '#111827',
    roughness: 0.28,
    metalness: 0.74,
    clearcoat: 0.5,
    envMapIntensity: 1.0,
  });
  const numPedestalAccentMat = new THREE.MeshStandardMaterial({
    color: isMoneyTheme
      ? '#22c55e'
      : isGoldOrTrophy
        ? '#facc15'
        : config.theme === 'cyber'
          ? '#22d3ee'
          : '#38bdf8',
    emissive: new THREE.Color(
      isMoneyTheme ? '#15803d' : isGoldOrTrophy ? '#b45309' : '#0284c7'
    ),
    emissiveIntensity: 0.26,
    roughness: 0.22,
    metalness: 0.65,
  });
  disposables.push(
    glyphCache,
    numCapMat,
    numSideMat,
    unitCapMat,
    numPedestalBaseMat,
    numPedestalAccentMat
  );

  const textStyleCfg = resolveTextStyleSettings(config);
  const textBgCfg = resolveTextBackgroundSettings(config);
  const isPremiumText = textStyleCfg.isPremium;
  const hasTextBg = isBoldTiles && textBgCfg.enabled;
  const TEXT_BG_Z = 0.005;
  const TEXT_BG_SHADOW_Z = hasTextBg ? 0.009 : 0.002;
  const TEXT_BG_BASE_Z = hasTextBg ? 0.011 : 0;
  const textBgPlaneGeo = hasTextBg ? new THREE.PlaneGeometry(1, 1) : null;
  if (textBgPlaneGeo) disposables.push(textBgPlaneGeo);
  const drawTextBgCanvas = (
    cv: HTMLCanvasElement,
    wUnits: number,
    hUnits: number
  ) => {
    const safeW = Math.max(0.05, wUnits);
    const safeH = Math.max(0.05, hUnits);
    const aspect = safeW / safeH;
    const targetH = Math.max(96, Math.min(256, Math.round(512 / Math.max(0.6, aspect))));
    const targetW = Math.max(96, Math.min(640, Math.round(targetH * aspect)));
    if (cv.width !== targetW || cv.height !== targetH) {
      cv.width = targetW;
      cv.height = targetH;
    }
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, targetW, targetH);

    const style = textBgCfg.style;
    const hex = textBgCfg.color.replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16) || 9;
    const g = parseInt(hex.slice(2, 4), 16) || 9;
    const b = parseInt(hex.slice(4, 6), 16) || 11;
    const bHex = textBgCfg.borderColor.replace('#', '');
    const br = parseInt(bHex.slice(0, 2), 16) || 255;
    const bgC = parseInt(bHex.slice(2, 4), 16) || 255;
    const bb = parseInt(bHex.slice(4, 6), 16) || 255;
    const alpha = textBgCfg.opacity;
    const minSide = Math.min(targetW, targetH);
    const radiusPx =
      style === 'banner' || style === 'gradient'
        ? 0
        : Math.round(minSide * 0.48 * textBgCfg.radius);

    const traceRoundRect = (x: number, y: number, w: number, h: number, rad: number) => {
      const rr = Math.max(0, Math.min(rad, w * 0.5, h * 0.5));
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      if (rr > 0) ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
      ctx.lineTo(x + w, y + h - rr);
      if (rr > 0) ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      ctx.lineTo(x + rr, y + h);
      if (rr > 0) ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
      ctx.lineTo(x, y + rr);
      if (rr > 0) ctx.quadraticCurveTo(x, y, x + rr, y);
      ctx.closePath();
    };

    if (style === 'gradient') {
      const grad = ctx.createLinearGradient(0, 0, 0, targetH);
      grad.addColorStop(0, `rgba(${r},${g},${b},0)`);
      grad.addColorStop(0.22, `rgba(${r},${g},${b},${(alpha * 0.88).toFixed(3)})`);
      grad.addColorStop(0.78, `rgba(${r},${g},${b},${(alpha * 0.94).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, targetW, targetH);
      return;
    }

    if (style === 'banner') {
      ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
      ctx.fillRect(0, 0, targetW, targetH);
      const barH = Math.max(2, Math.round(minSide * 0.032));
      ctx.fillStyle = `rgba(${br},${bgC},${bb},${Math.min(1, alpha + 0.12).toFixed(3)})`;
      ctx.fillRect(0, 0, targetW, barH);
      ctx.fillRect(0, targetH - barH, targetW, barH);
      return;
    }

    const strokeW =
      style === 'boxed'
        ? Math.max(3, Math.round(minSide * 0.048))
        : style === 'translucent'
          ? Math.max(2, Math.round(minSide * 0.02))
          : 0;
    const inset = strokeW * 0.5 + 1;
    const rw = Math.max(1, targetW - inset * 2);
    const rh = Math.max(1, targetH - inset * 2);

    traceRoundRect(inset, inset, rw, rh, radiusPx);
    if (style === 'translucent') {
      const grad = ctx.createLinearGradient(0, 0, 0, targetH);
      grad.addColorStop(0, `rgba(${Math.min(255, r + 32)},${Math.min(255, g + 36)},${Math.min(255, b + 46)},${Math.min(0.95, alpha + 0.08).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},${alpha.toFixed(3)})`);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
    }
    ctx.fill();

    if (style === 'translucent') {
      ctx.save();
      ctx.clip();
      const sheen = ctx.createLinearGradient(0, 0, 0, targetH * 0.45);
      sheen.addColorStop(0, 'rgba(255,255,255,0.2)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(inset, inset, rw, rh * 0.45);
      ctx.restore();
      traceRoundRect(inset, inset, rw, rh, radiusPx);
      ctx.strokeStyle = `rgba(${br},${bgC},${bb},${Math.min(0.55, alpha * 0.72).toFixed(3)})`;
      ctx.lineWidth = strokeW;
      ctx.stroke();
    } else if (style === 'boxed') {
      ctx.strokeStyle = `rgba(${br},${bgC},${bb},${Math.min(1, alpha + 0.22).toFixed(3)})`;
      ctx.lineWidth = strokeW;
      ctx.stroke();
    } else if (style === 'solid' || style === 'perLine') {
      ctx.strokeStyle = `rgba(255,255,255,${(style === 'perLine' ? 0.14 : 0.1).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.5, Math.round(minSide * 0.015));
      ctx.stroke();
    }
  };
  const isPillarDerivedTextStyle =
    textStyleCfg.style === 'engraved' || textStyleCfg.style === 'embossedStone';
  const needsPerPillarTextMats = isPillarDerivedTextStyle || textStyleCfg.matchPillarColor;

  // Shared tiny procedural grain textures for realistic metallic brushed & matte paint micro-relief
  const createTextGrainTex = (kind: 'brushed' | 'matte'): THREE.CanvasTexture => {
    const size = 256;
    const cv = document.createElement('canvas');
    cv.width = size;
    cv.height = size;
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const d = img.data;
    let seed = kind === 'brushed' ? 1337 : 7331;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const rowBase = new Float32Array(size);
    for (let y = 0; y < size; y++) {
      rowBase[y] = rand();
    }
    for (let y = 0; y < size; y++) {
      const rb = rowBase[y];
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const n =
          kind === 'brushed'
            ? 0.56 + (rb - 0.5) * 0.36 + Math.sin(x * 0.08 + rb * 6.28) * 0.05 + (rand() - 0.5) * 0.08
            : 0.72 + (rand() - 0.5) * 0.14;
        const v = Math.max(0, Math.min(255, Math.round(n * 255)));
        d[idx] = v;
        d[idx + 1] = v;
        d[idx + 2] = v;
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(kind === 'brushed' ? 2.2 : 1.5, kind === 'brushed' ? 2.2 : 1.5);
    tex.colorSpace = THREE.NoColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };
  const textBrushedGrainTex =
    isPremiumText && (textStyleCfg.style === 'brushedGold' || textStyleCfg.style === 'brushedSteel')
      ? createTextGrainTex('brushed')
      : null;
  const textMatteGrainTex =
    isPremiumText && textStyleCfg.style === 'mattePaint' ? createTextGrainTex('matte') : null;
  if (textBrushedGrainTex) disposables.push(textBrushedGrainTex);
  if (textMatteGrainTex) disposables.push(textMatteGrainTex);

  const textEnvBoost = isBoldTiles ? 0.504 / Math.max(0.18, effectiveEnvIntensity) : 1.05;

  const buildTextRoleMaterials = (
    role: 'value' | 'name' | 'unit' | 'rank',
    baseHex: string,
    edgeHex: string,
    innerRimHex: string,
    pillarFrontMat?: THREE.Material | null
  ): {
    faceMat: THREE.MeshBasicMaterial | THREE.MeshPhysicalMaterial;
    sideMat: THREE.MeshBasicMaterial | THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
    edgeMat: THREE.MeshBasicMaterial | THREE.MeshStandardMaterial;
  } => {
    const style = textStyleCfg.style;
    const metal = textStyleCfg.metalness;
    const rough = textStyleCfg.roughness;
    const pMat =
      pillarFrontMat && (pillarFrontMat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial
        ? (pillarFrontMat as THREE.MeshPhysicalMaterial)
        : pillarFrontMat && (pillarFrontMat as THREE.MeshStandardMaterial).isMeshStandardMaterial
          ? (pillarFrontMat as THREE.MeshStandardMaterial)
          : null;

    if (style === 'brushedGold' || style === 'brushedSteel') {
      const faceMat = new THREE.MeshPhysicalMaterial({
        color: baseHex,
        metalness: metal,
        roughness: rough,
        bumpMap: textBrushedGrainTex,
        bumpScale: 0.022,
        roughnessMap: textBrushedGrainTex,
        clearcoat: 0.34,
        clearcoatRoughness: Math.max(0.14, rough * 0.62),
        envMapIntensity: textEnvBoost * 1.28,
      });
      const sideCol = new THREE.Color(baseHex).multiplyScalar(0.32);
      const sideMat = new THREE.MeshStandardMaterial({
        color: sideCol,
        metalness: Math.max(0.35, metal * 0.72),
        roughness: Math.min(0.92, rough + 0.24),
        envMapIntensity: textEnvBoost * 0.42,
      });
      const edgeMat = new THREE.MeshStandardMaterial({
        color: edgeHex,
        metalness: 0.35,
        roughness: 0.55,
      });
      return { faceMat, sideMat, edgeMat };
    }

    if (style === 'engraved') {
      const faceMat = new THREE.MeshPhysicalMaterial({
        color: baseHex,
        ...(pMat?.map ? { map: pMat.map } : {}),
        ...(pMat?.normalMap ? { normalMap: pMat.normalMap, normalScale: new THREE.Vector2(0.65, 0.65) } : {}),
        metalness: metal,
        roughness: Math.max(0.68, rough),
        envMapIntensity: 0.28,
      });
      const sideMat = new THREE.MeshStandardMaterial({
        color: innerRimHex,
        metalness: 0.14,
        roughness: 0.42,
        envMapIntensity: 1.05,
      });
      const edgeMat = new THREE.MeshStandardMaterial({
        color: edgeHex,
        metalness: 0.05,
        roughness: 0.85,
      });
      return { faceMat, sideMat, edgeMat };
    }

    if (style === 'embossedStone') {
      const faceMat = new THREE.MeshPhysicalMaterial({
        color: baseHex,
        ...(textStyleCfg.matchPillarColor && pMat?.map ? { map: pMat.map } : {}),
        ...(pMat?.normalMap ? { normalMap: pMat.normalMap, normalScale: new THREE.Vector2(0.85, 0.85) } : {}),
        ...(pMat?.roughnessMap ? { roughnessMap: pMat.roughnessMap } : {}),
        metalness: metal,
        roughness: Math.max(0.55, rough),
        envMapIntensity: 0.72,
      });
      const sideMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(edgeHex).multiplyScalar(0.58),
        metalness: 0.04,
        roughness: Math.min(0.96, rough + 0.18),
        envMapIntensity: 0.28,
      });
      const edgeMat = new THREE.MeshStandardMaterial({
        color: edgeHex,
        metalness: 0.04,
        roughness: 0.85,
      });
      return { faceMat, sideMat, edgeMat };
    }

    if (style === 'glassInlay') {
      const faceMat = new THREE.MeshPhysicalMaterial({
        color: baseHex,
        emissive: new THREE.Color(baseHex),
        emissiveIntensity: role === 'value' ? 0.15 : 0.11,
        metalness: metal,
        roughness: rough,
        transparent: true,
        opacity: 0.84,
        clearcoat: 0.95,
        clearcoatRoughness: 0.08,
        envMapIntensity: textEnvBoost * 1.25,
      });
      const sideCol = new THREE.Color(baseHex).lerp(new THREE.Color('#0f172a'), 0.28);
      const sideMat = new THREE.MeshPhysicalMaterial({
        color: sideCol,
        emissive: new THREE.Color(baseHex),
        emissiveIntensity: 0.3,
        metalness: 0.16,
        roughness: Math.max(0.08, rough * 0.6),
        transparent: true,
        opacity: 0.95,
        clearcoat: 0.9,
        envMapIntensity: textEnvBoost * 1.45,
      });
      const edgeMat = new THREE.MeshStandardMaterial({
        color: edgeHex,
        emissive: new THREE.Color(edgeHex),
        emissiveIntensity: 0.38,
        roughness: 0.22,
        metalness: 0.12,
      });
      return { faceMat, sideMat, edgeMat };
    }

    // mattePaint (satin clean raised paint)
    const faceMat = new THREE.MeshPhysicalMaterial({
      color: baseHex,
      metalness: metal,
      roughness: rough,
      bumpMap: textMatteGrainTex,
      bumpScale: 0.008,
      clearcoat: 0.24,
      clearcoatRoughness: 0.42,
      envMapIntensity: 0.78,
    });
    const sideMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(baseHex).multiplyScalar(0.42),
      metalness: metal,
      roughness: Math.min(0.95, rough + 0.24),
      envMapIntensity: 0.32,
    });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: edgeHex,
      metalness: 0.04,
      roughness: 0.72,
    });
    return { faceMat, sideMat, edgeMat };
  };

  // Apply custom/premium overrides to legacy non-bold numeric materials when configured
  if (isPremiumText || textStyleCfg.hasCustomValueColor) {
    numCapMat.color.set(textStyleCfg.valueColor);
    numCapMat.metalness = isPremiumText ? textStyleCfg.metalness : numCapMat.metalness;
    numCapMat.roughness = isPremiumText ? textStyleCfg.roughness : numCapMat.roughness;
    if (isPremiumText && textBrushedGrainTex) {
      numCapMat.bumpMap = textBrushedGrainTex;
      numCapMat.bumpScale = 0.015;
    }
    if (isPremiumText) {
      numCapMat.emissiveIntensity = textStyleCfg.style === 'glassInlay' ? 0.22 : 0.04;
    }
  }
  if (isPremiumText || textStyleCfg.hasCustomUnitColor) {
    unitCapMat.color.set(textStyleCfg.unitColor);
    unitCapMat.metalness = isPremiumText ? textStyleCfg.metalness : unitCapMat.metalness;
    unitCapMat.roughness = isPremiumText ? textStyleCfg.roughness : unitCapMat.roughness;
    if (isPremiumText) {
      unitCapMat.emissiveIntensity = textStyleCfg.style === 'glassInlay' ? 0.18 : 0.03;
    }
  }

  // Bold Tiles extruded 3D text pipeline (Classic preserves exact original look; Premium uses tiny bevel, PBR, thin edge line & soft contact shadow)
  const premTextDepth =
    textStyleCfg.style === 'engraved'
      ? 0.15
      : textStyleCfg.style === 'mattePaint'
        ? 0.18
        : 0.22;
  const premBevelThick = isPremiumText ? 0.01 + 0.032 * textStyleCfg.bevelSize : 0.022;
  const premFaceBevel = isPremiumText ? 0.004 + 0.02 * textStyleCfg.bevelSize : 0.016;
  const boldOutlineThicknessEff = isPremiumText
    ? textStyleCfg.outlineThickness
    : config.textOutlineThickness !== undefined
      ? textStyleCfg.outlineThickness
      : 0.85;
  const boldGlyphCache = isBoldTiles
    ? isPremiumText
      ? createText3DGlyphCache(premTextDepth, premBevelThick, premFaceBevel, 2)
      : createText3DGlyphCache(0.18, 0.022, 0.016)
    : null;
  const boldOutlineGlyphCache =
    isBoldTiles && boldOutlineThicknessEff > 0.005
      ? isPremiumText
        ? createText3DGlyphCache(
            premTextDepth * 0.82,
            premBevelThick * 0.85,
            0.005 + 0.026 * boldOutlineThicknessEff
          )
        : createText3DGlyphCache(
            0.14,
            0.02,
            config.textOutlineThickness !== undefined
              ? 0.012 + 0.066 * boldOutlineThicknessEff
              : 0.068
          )
      : null;
  // Slightly wider outline bevel for smaller 0.115 W name/unit text so edge thickness matches visually
  const boldNameOutlineGlyphCache =
    isBoldTiles && boldOutlineThicknessEff > 0.005
      ? isPremiumText
        ? createText3DGlyphCache(
            premTextDepth * 0.82,
            premBevelThick * 0.85,
            0.007 + 0.034 * boldOutlineThicknessEff
          )
        : createText3DGlyphCache(
            0.14,
            0.02,
            config.textOutlineThickness !== undefined
              ? 0.016 + 0.1 * boldOutlineThicknessEff
              : 0.102
          )
      : null;
  // Local-space half-thickness behind z=0 so all text stays flush on the pillar face
  const BOLD_TEXT_BACK_HALF_DEPTH = isPremiumText
    ? premTextDepth * 0.5 + premBevelThick
    : 0.112;
  const BOLD_TEXT_FLUSH_EPS = isPremiumText
    ? textStyleCfg.style === 'engraved'
      ? 0.001
      : 0.0025
    : 0.004;
  const boldContactShadowMat =
    isBoldTiles && isPremiumText && textStyleCfg.shadowStrength > 0.01
      ? new THREE.MeshBasicMaterial({
          color: '#000000',
          transparent: true,
          opacity: Math.min(0.55, 0.42 * textStyleCfg.shadowStrength),
          depthWrite: false,
        })
      : null;
  if (boldContactShadowMat) disposables.push(boldContactShadowMat);

  const sharedValMats =
    isBoldTiles && isPremiumText && !needsPerPillarTextMats
      ? buildTextRoleMaterials('value', textStyleCfg.valueColor, textStyleCfg.outlineColor, textStyleCfg.outlineColor)
      : null;
  const sharedNameMats =
    isBoldTiles && isPremiumText && !needsPerPillarTextMats
      ? buildTextRoleMaterials('name', textStyleCfg.nameColor, textStyleCfg.outlineColor, textStyleCfg.outlineColor)
      : null;
  const sharedUnitMats =
    isBoldTiles && isPremiumText && !needsPerPillarTextMats
      ? buildTextRoleMaterials('unit', textStyleCfg.unitColor, textStyleCfg.outlineColor, textStyleCfg.outlineColor)
      : null;

  const boldNumCapMat: THREE.MeshBasicMaterial | THREE.MeshPhysicalMaterial | null = isBoldTiles
    ? sharedValMats
      ? sharedValMats.faceMat
      : new THREE.MeshBasicMaterial({ color: textStyleCfg.valueColor, toneMapped: false })
    : null;
  const boldNameCapMat: THREE.MeshBasicMaterial | THREE.MeshPhysicalMaterial | null = isBoldTiles
    ? sharedNameMats
      ? sharedNameMats.faceMat
      : new THREE.MeshBasicMaterial({ color: textStyleCfg.nameColor, toneMapped: false })
    : null;
  const boldNumOutlineMat: THREE.MeshBasicMaterial | THREE.MeshStandardMaterial | null = isBoldTiles
    ? sharedValMats
      ? sharedValMats.edgeMat
      : new THREE.MeshBasicMaterial({ color: textStyleCfg.outlineColor, toneMapped: false })
    : null;
  const boldUnitCapMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | THREE.MeshBasicMaterial | null = isBoldTiles
    ? sharedUnitMats
      ? sharedUnitMats.faceMat
      : new THREE.MeshStandardMaterial({
          color: textStyleCfg.unitColor,
          emissive: new THREE.Color(textStyleCfg.unitColor),
          emissiveIntensity: 0.22,
          roughness: 0.42,
          metalness: 0.08,
        })
    : null;
  const boldUnitOutlineMat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | null = isBoldTiles
    ? sharedUnitMats
      ? sharedUnitMats.edgeMat
      : new THREE.MeshStandardMaterial({
          color: textStyleCfg.outlineColor,
          roughness: 0.72,
          metalness: 0.04,
        })
    : null;
  if (sharedValMats) disposables.push(sharedValMats.sideMat);
  if (sharedNameMats) disposables.push(sharedNameMats.sideMat);
  if (sharedUnitMats) disposables.push(sharedUnitMats.sideMat);
  if (boldGlyphCache) disposables.push(boldGlyphCache);
  if (boldOutlineGlyphCache) disposables.push(boldOutlineGlyphCache);
  if (boldNameOutlineGlyphCache) disposables.push(boldNameOutlineGlyphCache);
  if (boldNumCapMat) disposables.push(boldNumCapMat);
  if (boldNameCapMat) disposables.push(boldNameCapMat);
  if (boldNumOutlineMat) disposables.push(boldNumOutlineMat);
  if (boldUnitCapMat) disposables.push(boldUnitCapMat);
  if (boldUnitOutlineMat) disposables.push(boldUnitOutlineMat);

  // Floating 3D extruded rank numbers (#1 Gold, #2 Silver, #3 Bronze, #4+ Crisp White or chosen premium text style)
  const rankStyleCfg = resolveRankStyleSettings(config);
  const rankFaceBevel = isPremiumText ? 0.005 + 0.024 * textStyleCfg.bevelSize : 0.028;
  const rankDepth = isPremiumText ? (textStyleCfg.style === 'engraved' ? 0.24 : 0.3) : 0.28;
  const rankBevelThick = isPremiumText ? 0.012 + 0.036 * textStyleCfg.bevelSize : 0.036;
  const rankGlyphCache = createText3DGlyphCache(rankDepth, rankBevelThick, rankFaceBevel, 2);
  const effRankOutlineThick = isPremiumText
    ? textStyleCfg.outlineThickness * 0.2
    : config.textOutlineThickness !== undefined
      ? textStyleCfg.outlineThickness * 0.2
      : rankStyleCfg.outlineThickness;
  const rankOutlineBevel = isPremiumText
    ? Math.max(0.004, 0.005 + textStyleCfg.outlineThickness * 0.032)
    : Math.max(0.015, 0.018 + effRankOutlineThick * 0.44);
  const rankOutlineGlyphCache =
    effRankOutlineThick >= 0.005
      ? createText3DGlyphCache(rankDepth * 0.9, rankBevelThick * 0.85, rankOutlineBevel, 2)
      : null;
  const rankEnvBoost = textEnvBoost;
  disposables.push(rankGlyphCache);
  if (rankOutlineGlyphCache) disposables.push(rankOutlineGlyphCache);

  const hasAnyRankTrend = config.items.some(
    (it) => it.rankTrend === 'up' || it.rankTrend === 'down'
  );
  const rankTrendGeos = hasAnyRankTrend
    ? {
        up: createRankTrendTriangleGeometry('up', 0.28, 0.036, 0.028, 2),
        down: createRankTrendTriangleGeometry('down', 0.28, 0.036, 0.028, 2),
        upOutline: rankOutlineGlyphCache
          ? createRankTrendTriangleGeometry('up', 0.28, 0.022, rankOutlineBevel, 2)
          : null,
        downOutline: rankOutlineGlyphCache
          ? createRankTrendTriangleGeometry('down', 0.28, 0.022, rankOutlineBevel, 2)
          : null,
      }
    : null;
  const rankTrendMats = hasAnyRankTrend
    ? {
        up: [
          new THREE.MeshPhysicalMaterial({
            color: '#22c55e',
            emissive: new THREE.Color('#16a34a'),
            emissiveIntensity: 0.38,
            metalness: 0.16,
            roughness: 0.24,
            clearcoat: 0.78,
            clearcoatRoughness: 0.14,
            envMapIntensity: rankEnvBoost,
          }),
          new THREE.MeshStandardMaterial({
            color: '#15803d',
            metalness: 0.3,
            roughness: 0.32,
            envMapIntensity: rankEnvBoost * 0.82,
          }),
        ] as [THREE.Material, THREE.Material],
        down: [
          new THREE.MeshPhysicalMaterial({
            color: '#ef4444',
            emissive: new THREE.Color('#dc2626'),
            emissiveIntensity: 0.38,
            metalness: 0.16,
            roughness: 0.24,
            clearcoat: 0.78,
            clearcoatRoughness: 0.14,
            envMapIntensity: rankEnvBoost,
          }),
          new THREE.MeshStandardMaterial({
            color: '#991b1b',
            metalness: 0.3,
            roughness: 0.32,
            envMapIntensity: rankEnvBoost * 0.82,
          }),
        ] as [THREE.Material, THREE.Material],
      }
    : null;
  if (rankTrendGeos) {
    disposables.push(rankTrendGeos.up, rankTrendGeos.down);
    if (rankTrendGeos.upOutline) disposables.push(rankTrendGeos.upOutline);
    if (rankTrendGeos.downOutline) disposables.push(rankTrendGeos.downOutline);
  }
  if (rankTrendMats) {
    disposables.push(
      rankTrendMats.up[0],
      rankTrendMats.up[1],
      rankTrendMats.down[0],
      rankTrendMats.down[1]
    );
  }

  const valueRanks = computeValueRanks(config.items);
  const displayRanks = computeDisplayRanks(config.items);
  const minVal = Math.min(...config.items.map((d) => d.value));
  const maxVal = Math.max(...config.items.map((d) => d.value));
  const cashWorldScale = computeCashWorldScale(maxVal, config.unitSuffix);

  const styleColorPairs = useCustomLook
    ? resolvePillarColorPairs(
        config.items,
        look.pillarColorMode,
        look.pillarAccentColor,
        look.pillarSecondaryColor
      )
    : null;

  const refMatSpec = useCustomLook
    ? resolvePillarMaterialSpec({
        styleId: look.pillarStyle,
        primaryHex: styleColorPairs?.[0]?.primaryHex ?? '#2563eb',
        bottomHex: styleColorPairs?.[0]?.bottomHex ?? '#1d4ed8',
        colorMode: look.pillarColorMode,
        quality: activeTier,
        maxAnisotropy: maxAniso,
        roughnessOffset: look.pillarRoughnessOffset,
        metalnessOffset: look.pillarMetalnessOffset,
        textureScale: look.pillarTextureScale,
        solidFinish: look.pillarSolidFinish,
        metalVariant: look.pillarMetalVariant,
        marbleVariant: look.pillarMarbleVariant,
        graniteVariant: look.pillarGraniteVariant,
        brushedTopBand: look.pillarBrushedTopBand,
      })
    : null;
  const unitCubeMatOpts = refMatSpec
    ? {
        baseHex: refMatSpec.baseHex,
        roughness: refMatSpec.roughness,
        metalness: refMatSpec.metalness,
        clearcoat: refMatSpec.clearcoat,
        clearcoatRoughness: refMatSpec.clearcoatRoughness,
        envMapIntensity: refMatSpec.envMapIntensity,
        normalScale: refMatSpec.normalScale,
        transparent: refMatSpec.transparent,
        opacity: refMatSpec.opacity,
        emissiveHex: refMatSpec.emissiveHex ?? undefined,
        emissiveMap: pillarBaseSet.emissiveMap,
        emissiveIntensity: refMatSpec.emissiveIntensity,
        tintPaletteStacks:
          look.pillarStyle === 'boldTiles' ||
          look.pillarStyle === 'solidColor' ||
          look.pillarStyle === 'grayTiles' ||
          look.pillarStyle === 'frostedGlass' ||
          look.pillarStyle === 'neonGrid',
      }
    : undefined;

  const UNIT_CUBE_INTRO_ORIGIN_X = 14.0;
  const shouldBuildUnitIntro =
    !hasPopOpening &&
    !(config.introHookDuration && config.introHookDuration > 0) &&
    heightPlan.unitCubeIntroEnabled;
  const unitCubeIntro = shouldBuildUnitIntro
    ? buildUnitCubeIntroLadder(
        UNIT_CUBE_INTRO_ORIGIN_X,
        heightPlan.unitCubeSide,
        heightPlan.unit.unitLabel,
        pillarBaseSet.map,
        pillarBaseSet.normalMap,
        pillarBaseSet.roughnessMap,
        shadowDiscGeo,
        shadowDiscMat,
        maxAniso,
        disposables,
        unitCubeMatOpts
      )
    : null;
  if (unitCubeIntro) {
    scene.add(unitCubeIntro.group);
  }

  const referenceCube =
    heightPlan.keepReferenceCube && placements.length > 0
      ? buildReferenceCube(
          heightPlan.unitCubeSide,
          heightPlan.unit.unitLabel,
          pillarBaseSet.map,
          pillarBaseSet.normalMap,
          pillarBaseSet.roughnessMap,
          shadowDiscGeo,
          shadowDiscMat,
          maxAniso,
          disposables,
          unitCubeMatOpts
        )
      : null;
  const refPlacement =
    referenceCube && placements.length > 0 && itemDims.length > 0
      ? computeReferenceCubePlacement(
          placements[0],
          itemDims[0],
          heightPlan.unitCubeSide
        )
      : null;
  if (referenceCube && refPlacement) {
    referenceCube.position.set(refPlacement.x, 0, refPlacement.z);
    scene.add(referenceCube);
  }
  const mysteryFlagTex = config.items.some((it) => it.isMysteryReveal)
    ? createMysteryFlagTexture(maxAniso)
    : null;
  if (mysteryFlagTex) disposables.push(mysteryFlagTex);
  const boldTileColors = isBoldTiles ? resolveBoldTileColors(config.items) : null;
  const TILE_WORLD_SPAN = 1.6;
  const flagSizeScale = clamp(config.flagSizeScale ?? 1.0, 0.5, 3.0);
  const flagStyle = config.flagStyle === 'flatBanner' ? 'flatBanner' : 'wavingCloth';
  const FLAG_CLOTH_TILE_WORLD = 0.5;
  const flagClothMats: Array<THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial> = [];
  let latestFlagClothMaps: FlagClothPbrMaps = {
    normalMap: null,
    roughnessMap: null,
    aoMap: null,
  };
  const applyFlagClothMapsToMat = (
    mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
    maps: FlagClothPbrMaps
  ) => {
    let changed = false;
    if (maps.normalMap && mat.normalMap !== maps.normalMap) {
      mat.normalMap = maps.normalMap;
      mat.normalScale.set(1.15, 1.15);
      changed = true;
    }
    if (maps.roughnessMap && mat.roughnessMap !== maps.roughnessMap) {
      mat.roughnessMap = maps.roughnessMap;
      mat.roughness = 1.0;
      changed = true;
    }
    if (maps.aoMap && mat.aoMap !== maps.aoMap) {
      mat.aoMap = maps.aoMap;
      mat.aoMapIntensity = 0.55;
      changed = true;
    }
    if (changed) {
      mat.needsUpdate = true;
    }
  };
  const unsubscribeFlagClothMaps = subscribeFlagClothPbrMaps(maxAniso, (maps) => {
    latestFlagClothMaps = maps;
    if (flagClothMats.length > 0) {
      for (let fi = 0; fi < flagClothMats.length; fi++) {
        applyFlagClothMapsToMat(flagClothMats[fi], maps);
      }
      sceneVisualDirtyVersion++;
    }
  });
  disposables.push({ dispose: unsubscribeFlagClothMaps });

  // Shared geometry, material & flag-texture pools across pillars to minimize GPU allocations
  const geometryPool = new Map<string, THREE.BufferGeometry>();
  const acquirePooledGeo = <T extends THREE.BufferGeometry>(key: string, create: () => T): T => {
    const existing = geometryPool.get(key);
    if (existing) return existing as T;
    const geo = create();
    geometryPool.set(key, geo);
    disposables.push(geo);
    return geo;
  };

  let sharedBackPlateMat: THREE.MeshBasicMaterial | null = null;
  const acquireBackPlateMat = (): THREE.MeshBasicMaterial => {
    if (!sharedBackPlateMat) {
      sharedBackPlateMat = new THREE.MeshBasicMaterial({
        color: '#09090b',
        toneMapped: false,
      });
      disposables.push(sharedBackPlateMat);
    }
    return sharedBackPlateMat;
  };

  interface FlagTexturePoolEntry {
    tex: THREE.CanvasTexture;
    aspectRatio: number;
    hasTransparentCutout: boolean;
    listeners: Array<(meta: { aspectRatio: number; hasTransparentCutout: boolean }) => void>;
  }
  const flagTexPool = new Map<string, FlagTexturePoolEntry>();
  const acquirePooledFlagTexture = (
    country: string,
    flagUrl: string | null | undefined,
    onMetaReady?: (meta: { aspectRatio: number; hasTransparentCutout: boolean }) => void
  ): {
    tex: THREE.CanvasTexture;
    aspectRatio: number;
    hasTransparentCutout: boolean;
  } => {
    const key = flagUrl ? `url:${flagUrl}` : `proc:${country.trim().toLowerCase()}`;
    const existing = flagTexPool.get(key);
    if (existing) {
      if (onMetaReady) {
        existing.listeners.push(onMetaReady);
      }
      return {
        tex: existing.tex,
        aspectRatio: existing.aspectRatio,
        hasTransparentCutout: existing.hasTransparentCutout,
      };
    }
    const tex = createFlagTexture(country, maxAniso);
    const poolEntry: FlagTexturePoolEntry = {
      tex,
      aspectRatio: DEFAULT_FLAG_ASPECT_RATIO,
      hasTransparentCutout: country.trim().toLowerCase().includes('nepal'),
      listeners: onMetaReady ? [onMetaReady] : [],
    };
    flagTexPool.set(key, poolEntry);
    disposables.push(tex);
    if (flagUrl) {
      const cachedFlagImg = imageCache.get(flagUrl);
      const isSvg = isSvgFlagUrl(flagUrl);
      const cachedRawSrc = cachedFlagImg ? cachedFlagImg.currentSrc || cachedFlagImg.src : '';
      const cachedIsNormalizedSvg = !isSvg || isNormalizedFlagSvgBlobUrl(cachedRawSrc);
      if (
        cachedFlagImg &&
        cachedFlagImg.complete &&
        cachedFlagImg.naturalWidth > 0 &&
        cachedFlagImg.naturalHeight > 0 &&
        cachedIsNormalizedSvg
      ) {
        const res = updateFlagTextureFromImage(tex, cachedFlagImg);
        poolEntry.aspectRatio = res.aspectRatio;
        poolEntry.hasTransparentCutout = res.hasTransparentCutout;
      } else {
        const flagImg = cachedFlagImg ?? new Image();
        flagImg.addEventListener(
          'load',
          () => {
            if (!disposedEngine) {
              const res = updateFlagTextureFromImage(tex, flagImg);
              poolEntry.aspectRatio = res.aspectRatio;
              poolEntry.hasTransparentCutout = res.hasTransparentCutout;
              for (const listener of poolEntry.listeners) {
                listener({
                  aspectRatio: res.aspectRatio,
                  hasTransparentCutout: res.hasTransparentCutout,
                });
              }
              sceneVisualDirtyVersion++;
            }
          },
          { once: true }
        );
        if (!cachedFlagImg) {
          imageCache.set(flagUrl, flagImg);
        }
        if (isSvg) {
          if (!cachedIsNormalizedSvg) {
            loadNormalizedFlagSvgIntoImage(flagUrl, flagImg);
          }
        } else if (!cachedFlagImg) {
          flagImg.crossOrigin = 'anonymous';
          flagImg.src = flagUrl;
        }
      }
    }
    return {
      tex: poolEntry.tex,
      aspectRatio: poolEntry.aspectRatio,
      hasTransparentCutout: poolEntry.hasTransparentCutout,
    };
  };

  interface PillarRecord {
    entry: VideoTemplateConfig['items'][number];
    dims: (typeof itemDims)[number];
    placement: (typeof placements)[number];
    targetHeight: number;
    root: THREE.Group;
    bodyGroup: THREE.Group;
    pShadow: THREE.Mesh;
    pShadowMat: THREE.MeshBasicMaterial;
    pShadowBaseScaleX: number;
    pShadowBaseScaleZ: number;
    lastShadowOpacityScale: number;
    lastShadowVisible: boolean;
    bodyMesh: THREE.Mesh;
    shaftData: DynamicPillarShaftData;
    labelStackHeight: number;
    clonedTex: THREE.CanvasTexture;
    clonedNormal: THREE.CanvasTexture;
    clonedRough: THREE.CanvasTexture;
    clonedEmissive?: THREE.CanvasTexture;
    clonedSideTex?: THREE.CanvasTexture;
    clonedSideNormal?: THREE.CanvasTexture;
    clonedSideRough?: THREE.CanvasTexture;
    clonedSideEmissive?: THREE.CanvasTexture;
    styleMatSet?: PillarMaterialInstanceSet;
    legacyMats?: {
      frontMat: THREE.MeshPhysicalMaterial;
      sideMat: THREE.MeshPhysicalMaterial;
      backMat: THREE.MeshPhysicalMaterial;
      roofMat: THREE.Material;
      bevelMat: THREE.Material;
      baseFrontColor: THREE.Color;
      baseSideColor: THREE.Color;
      baseBackColor: THREE.Color;
    };
    flagMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
    flagMesh: THREE.Mesh;
    realFlagTex: THREE.CanvasTexture;
    applyRoofFlagLayout?: (meta: { aspectRatio: number; hasTransparentCutout: boolean }) => void;
    realFlagMeta?: { aspectRatio: number; hasTransparentCutout: boolean };
    rooftopHeight: number;
    clippableMats: THREE.Material[];
    clipShadowCasters: THREE.Mesh[];
    floorClipActive: boolean;
    sheenMesh?: THREE.Mesh | null;
    sheenMat?: THREE.ShaderMaterial | null;
    sheenWasVisible?: boolean;
    baseFlagEmissive: number;
    baseFrontEmissiveColor: THREE.Color;
    baseFrontEmissiveIntensity: number;
    highlightEdgeMesh: THREE.LineSegments;
    highlightEdgeMat: THREE.LineBasicMaterial;
    headerMatRef?: THREE.MeshStandardMaterial;
    syncStyleHeight?: (curH: number) => void;
    chamferSize: number;
    topAssembly: THREE.Group;
    displayHeadGroup: THREE.Group;
    headScale: number;
    headerH: number;
    stanchionGroup: THREE.Group;
    headerCanvas: HTMLCanvasElement;
    headerTex: THREE.CanvasTexture;
    headerTexW: number;
    headerTexH: number;
    number3DLine: Text3DLineController;
    unit3DLine: Text3DLineController | null;
    boldPanelData?: {
      panel: ReturnType<typeof computePillarLabelLayout>;
      labelMountGroup: THREE.Group;
      name3DLine1: Text3DLineController;
      name3DLine2: Text3DLineController;
      applyNameText: (rawName: string, layout?: ReturnType<typeof computePillarLabelLayout>) => 1 | 2;
      unit3DLine: Text3DLineController;
      numShadowLine: Text3DLineController | null;
      applyUnitText: (rawUnit: string, layout?: ReturnType<typeof computePillarLabelLayout>) => void;
      syncTextBackground?: (numTextOverride?: string) => void;
      flagPanelMesh: THREE.Mesh;
      flagShadowMesh: THREE.Mesh | null;
      backPlateMesh: THREE.Mesh | null;
      numberMaxW: number;
      isEntryFlagPanel: boolean;
      flagAspectRatio: number;
      hasTransparentCutout: boolean;
      nameLineCount: 1 | 2;
      applyFrontFlagLayout?: (aspectRatio: number, hasTransparentCutout: boolean) => void;
      applyLabelVerticalLayout: (curH: number) => void;
    };
    clothSim: ClothSim | null;
    poleGroup: THREE.Group;
    basePoleScale: number;
    actualPoleH: number;
    rankFloatGroup: THREE.Group;
    mysteryTopGroup: THREE.Group | null;
    scaleBadgeMesh: THREE.Mesh | null;
    hasRankBadge: boolean;
    rankPosX: number;
    rankBaseY: number;
    rankPosZ: number;
    rankH: number;
    rankFaceMat: THREE.MeshPhysicalMaterial;
    rankBaseColor: THREE.Color;
    rankBaseEmissiveColor: THREE.Color;
    rankPal: ResolvedPillarRankPalette;
    lastDisplayedVal: number;
    lastFormattedVal: string;
    lastUnitLine: string;
    mysteryMaskedState: boolean;
    portraitDirty: boolean;
    stepLineGroup?: THREE.Group | null;
    prevTargetHeight?: number;
  }

  const pillarRecords: PillarRecord[] = config.items.map((entry, idx) => {
    const dims = itemDims[idx];
    const targetHeight = dims.height;
    const placement = placements[idx];
    const shaftW = dims.width;
    const shaftD = dims.depth;
    const tileHex = styleColorPairs
      ? styleColorPairs[idx].primaryHex
      : boldTileColors
        ? boldTileColors[idx]
        : entry.accentColor;

    const pillarLocalCloneMap = new Map<THREE.Material, THREE.Material>();
    const clippableMatSet = new Set<THREE.Material>();
    const registerClippableMat = <T extends THREE.Material>(mat: T): T => {
      const existingLocal = pillarLocalCloneMap.get(mat);
      if (existingLocal) return existingLocal as T;
      let target: THREE.Material = mat;
      if (claimedSubtreeMats.has(mat)) {
        const cloned: THREE.Material = mat.clone();
        if (mat.onBeforeCompile) cloned.onBeforeCompile = mat.onBeforeCompile;
        if (mat.customProgramCacheKey) cloned.customProgramCacheKey = mat.customProgramCacheKey;
        disposables.push(cloned);
        const rawMat: THREE.Material = mat;
        if (boldNumCapMat && rawMat === boldNumCapMat) {
          boldNumCapMatClones.push(cloned as THREE.MeshBasicMaterial);
        } else if (rawMat === numCapMat) {
          numCapMatClones.push(cloned as THREE.MeshPhysicalMaterial);
        }
        target = cloned;
      }
      claimedSubtreeMats.add(target);
      pillarLocalCloneMap.set(mat, target);
      pillarLocalCloneMap.set(target, target);
      clippableMatSet.add(target);
      return target as T;
    };

    const root = new THREE.Group();
    root.position.set(placement.x, 0, placement.z);
    root.rotation.y = placement.rotY;
    const scaleBoost = placement.scaleBoost ?? 1;
    if (Math.abs(scaleBoost - 1) > 1e-4) {
      root.scale.setScalar(scaleBoost);
    }
    pillarsGroup.add(root);

    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    // 1. Tight contact ambient occlusion halo around base (per-pillar material opacity for entrance transitions)
    const pShadowMat = contactAoMat.clone();
    disposables.push(pShadowMat);
    const pShadow = new THREE.Mesh(pillarShadowGeo, pShadowMat);
    const pShadowBaseScaleX = shaftW + Math.max(1.0, Math.min(2.4, shaftW * 0.16));
    const pShadowBaseScaleZ = shaftD + Math.max(1.0, Math.min(2.4, shaftD * 0.16));
    pShadow.rotation.x = -Math.PI / 2;
    pShadow.scale.set(pShadowBaseScaleX, pShadowBaseScaleZ, 1);
    pShadow.position.y = 0.03;
    pShadow.renderOrder = 2;
    pShadow.userData.skipDofDepth = true;
    root.add(pShadow);

    // 2. Stepped 2-tier plinth (omitted for Bold Tiles so tiled pillars sit cleanly on the grid floor)
    if (!isBoldTiles) {
      const plinthGeo = acquirePooledGeo(`plinth_${shaftW.toFixed(3)}_${shaftD.toFixed(3)}_${isCashTheme ? 1 : 0}`, () =>
        new RoundedBoxGeometry(
          shaftW + 0.56,
          isCashTheme ? 0.065 : 0.22,
          shaftD + 0.56,
          2,
          isCashTheme ? 0.018 : 0.042
        )
      );
      const plinthUpperGeo = acquirePooledGeo(`plinthU_${shaftW.toFixed(3)}_${shaftD.toFixed(3)}_${isCashTheme ? 1 : 0}`, () =>
        new RoundedBoxGeometry(
          shaftW + 0.28,
          isCashTheme ? 0.065 : 0.24,
          shaftD + 0.28,
          2,
          isCashTheme ? 0.018 : 0.04
        )
      );
      const revealCollarGeo = acquirePooledGeo(`collar_${shaftW.toFixed(3)}_${shaftD.toFixed(3)}_${isCashTheme ? 1 : 0}`, () =>
        new RoundedBoxGeometry(
          shaftW + 0.06,
          isCashTheme ? 0.03 : 0.07,
          shaftD + 0.06,
          2,
          0.012
        )
      );
      const plinthLow = new THREE.Mesh(plinthGeo, plinthMat);
      plinthLow.position.y = isCashTheme ? 0.032 : 0.11;
      plinthLow.castShadow = true;
      plinthLow.receiveShadow = true;
      const plinthHigh = new THREE.Mesh(plinthUpperGeo, plinthMat);
      plinthHigh.position.y = isCashTheme ? 0.095 : 0.34;
      plinthHigh.castShadow = true;
      plinthHigh.receiveShadow = true;
      const baseReveal = new THREE.Mesh(revealCollarGeo, revealMat);
      baseReveal.position.y = isCashTheme ? 0.132 : 0.48;
      bodyGroup.add(plinthLow, plinthHigh, baseReveal);
    }

    // 3. Sharp-edged dynamic monolith shaft (optional edge bevel & top cap detail, world-space UVs locked, bottom at y = 0)
    const edgeBevelOn = Boolean(config.pillarEdgeBevelEnabled);
    const edgeBevelPct = clamp(config.pillarEdgeBevelSize ?? 0.8, 0.3, 2.0);
    const edgeWearOn = Boolean(config.pillarEdgeWearEnabled);
    const edgeWearStrength = clamp(config.pillarEdgeWearStrength ?? 45, 0, 100);
    const baseGrimeOn = Boolean(config.pillarBaseGrimeEnabled);
    const baseGrimeStrength = clamp(config.pillarBaseGrimeStrength ?? 45, 0, 100);
    const baseGrimeHeight = clamp(config.pillarBaseGrimeHeight ?? 18, 5, 50);
    const topCapDetailOn = Boolean(config.pillarTopCapDetailEnabled);
    const topCapDetailStrength = clamp(config.pillarTopCapDetailStrength ?? 55, 0, 100);

    const chamferSize = edgeBevelOn
      ? Math.max(
          0.006,
          Math.min(
            shaftW * (edgeBevelPct / 100),
            Math.min(shaftW, shaftD) * 0.14,
            Math.max(0.02, targetHeight * 0.25)
          )
        )
      : DEFAULT_PILLAR_CHAMFER;
    const shaftData =
      edgeBevelOn || topCapDetailOn
        ? createRoundedMonolithShaftGeometry(
            shaftW,
            shaftD,
            chamferSize,
            targetHeight,
            true,
            topCapDetailOn,
            topCapDetailStrength
          )
        : createDynamicBeveledPillarShaftGeometry(
            shaftW,
            shaftD,
            chamferSize,
            targetHeight,
            true
          );
    const pGeo = shaftData.geometry;
    disposables.push(pGeo);

    let bodyMesh: THREE.Mesh;
    let clonedTex: THREE.CanvasTexture;
    let clonedNormal: THREE.CanvasTexture;
    let clonedRough: THREE.CanvasTexture;
    let clonedEmissive: THREE.CanvasTexture | undefined;
    let clonedSideTex: THREE.CanvasTexture | undefined;
    let clonedSideNormal: THREE.CanvasTexture | undefined;
    let clonedSideRough: THREE.CanvasTexture | undefined;
    let clonedSideEmissive: THREE.CanvasTexture | undefined;
    let styleMatSet: PillarMaterialInstanceSet | undefined;
    let legacyMats: PillarRecord['legacyMats'];
    let tMat: THREE.Material = capTopMat;

    if (useCustomLook && styleBasePool && styleColorPairs) {
      const colorPair = styleColorPairs[idx];
      styleMatSet = createStyledPillarMaterials({
        styleId: look.pillarStyle,
        pool: styleBasePool,
        primaryHex: colorPair.primaryHex,
        bottomHex: colorPair.bottomHex,
        colorMode: look.pillarColorMode,
        sideScale: 0.94,
        quality: activeTier,
        roughnessOffset: look.pillarRoughnessOffset,
        metalnessOffset: look.pillarMetalnessOffset,
        textureScale: look.pillarTextureScale,
        solidFinish: look.pillarSolidFinish,
        metalVariant: look.pillarMetalVariant,
        marbleVariant: look.pillarMarbleVariant,
        graniteVariant: look.pillarGraniteVariant,
        brushedTopBand: look.pillarBrushedTopBand,
        microDetail: look.pillarMicroDetail,
        pillarIndex: idx,
        worldSpaceUv: true,
        reliefTexture: look.pillarReliefTexture,
        reliefDepth: look.pillarReliefDepth,
        edgeWearEnabled: edgeWearOn,
        edgeWearStrength,
        baseGrimeEnabled: baseGrimeOn,
        baseGrimeStrength,
        baseGrimeHeight,
        topCapDetailEnabled: topCapDetailOn,
        topCapDetailStrength,
      });
      tMat = styleMatSet.roofMat;
      bodyMesh = new THREE.Mesh(pGeo, styleMatSet.materialsArray);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      bodyGroup.add(bodyMesh);
      clonedTex = styleMatSet.clonedFrontMaps[0] as THREE.CanvasTexture;
      clonedNormal = styleMatSet.clonedFrontMaps[1] as THREE.CanvasTexture;
      clonedRough = styleMatSet.clonedFrontMaps[2] as THREE.CanvasTexture;
      disposables.push(styleMatSet);
    } else {
      const pillarSurface =
        config.theme === 'mosaic'
          ? createThemePillarTextures('mosaic', maxAniso, entry.accentColor)
          : null;
      clonedTex = pillarSurface ? pillarSurface.map : pillarBaseSet.map.clone();
      clonedNormal = pillarSurface ? pillarSurface.normalMap : pillarBaseSet.normalMap.clone();
      clonedRough = pillarSurface
        ? pillarSurface.roughnessMap
        : pillarBaseSet.roughnessMap.clone();
      clonedEmissive = pillarSurface?.emissiveMap ?? pillarBaseSet.emissiveMap?.clone();
      if (pillarSurface) pillarSurface.bumpMap.dispose();

      if (!isCashTheme && !isBoldTiles) {
        const uvOffX = (idx * 0.29) % 1;
        const uvOffY = (idx * 0.41) % 1;
        clonedTex.offset.set(uvOffX, uvOffY);
        clonedNormal.offset.set(uvOffX, uvOffY);
        clonedRough.offset.set(uvOffX, uvOffY);
        clonedEmissive?.offset.set(uvOffX, uvOffY);
      }

      const emissiveTint =
        config.theme === 'skyscraper' ? new THREE.Color('#ffd584') : new THREE.Color('#22d3ee');
      const isSkyscraperTheme = config.theme === 'skyscraper';

      const sMat = isBoldTiles
        ? new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(tileHex),
            map: clonedTex,
            normalMap: clonedNormal,
            normalScale: new THREE.Vector2(0.7, 0.7),
            roughnessMap: clonedRough,
            metalness: 0.35,
            roughness: 0.3,
            clearcoat: 0.5,
            clearcoatRoughness: 0.28,
            envMapIntensity: 0.22,
          })
        : new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            map: clonedTex,
            normalMap: clonedNormal,
            normalScale: new THREE.Vector2(
              isSkyscraperTheme ? 0.35 : config.theme === 'cash' ? 0.68 : 0.62,
              isSkyscraperTheme ? 0.35 : config.theme === 'cash' ? 0.68 : 0.62
            ),
            roughnessMap: clonedRough,
            roughness: isSkyscraperTheme
              ? 0.045
              : config.theme === 'cash'
                ? 0.34
                : Math.max(0.18, pal.roughness * 0.7),
            metalness: isSkyscraperTheme ? 0.66 : Math.max(0.16, pal.metalness),
            clearcoat: isSkyscraperTheme ? 1.0 : 0.95,
            clearcoatRoughness: isSkyscraperTheme ? 0.025 : 0.08,
            ior: 1.56,
            reflectivity: 1.0,
            specularIntensity: 1.0,
            envMapIntensity: isSkyscraperTheme
              ? 2.15
              : config.theme === 'gold' || config.theme === 'trophy'
                ? 1.25
                : 0.98,
            ...(clonedEmissive
              ? { emissive: emissiveTint, emissiveMap: clonedEmissive, emissiveIntensity: 0.95 }
              : {}),
          });

      if (!isBoldTiles) {
        applyPolishedSheenShader(
          sMat,
          isSkyscraperTheme ? 0.06 : config.theme === 'cash' ? 0.22 : 0.26
        );
      }

      const shadowFaceTint =
        config.theme === 'cyber' ? '#64748b' : isSkyscraperTheme ? '#d8e4f2' : '#b8c7d9';

      let sideDepthMat: THREE.MeshPhysicalMaterial;

      if (isBoldTiles) {
        clonedSideTex = clonedTex.clone();
        clonedSideNormal = clonedNormal.clone();
        clonedSideRough = clonedRough.clone();
        const sideTint = new THREE.Color(tileHex).multiplyScalar(0.94);
        sideDepthMat = new THREE.MeshPhysicalMaterial({
          color: sideTint,
          map: clonedSideTex,
          normalMap: clonedSideNormal,
          normalScale: sMat.normalScale,
          roughnessMap: clonedSideRough,
          metalness: 0.35,
          roughness: 0.32,
          clearcoat: 0.46,
          clearcoatRoughness: 0.3,
          envMapIntensity: 0.2,
        });
        disposables.push(clonedSideTex, clonedSideNormal, clonedSideRough, sideDepthMat);
      } else if (Math.abs(dims.widthScale - dims.depthScale) > 0.02) {
        clonedSideTex = clonedTex.clone();
        clonedSideNormal = clonedNormal.clone();
        clonedSideRough = clonedRough.clone();
        clonedSideEmissive = clonedEmissive?.clone();
        sideDepthMat = new THREE.MeshPhysicalMaterial({
          color: shadowFaceTint,
          map: clonedSideTex,
          normalMap: clonedSideNormal,
          normalScale: sMat.normalScale,
          roughnessMap: clonedSideRough,
          roughness: isSkyscraperTheme ? 0.08 : Math.min(0.72, sMat.roughness + 0.12),
          metalness: sMat.metalness,
          clearcoat: isSkyscraperTheme ? 0.96 : 0.45,
          clearcoatRoughness: isSkyscraperTheme ? 0.04 : 0.22,
          envMapIntensity: isSkyscraperTheme ? 1.42 : 0.45,
          ...(clonedSideEmissive
            ? {
                emissive: emissiveTint,
                emissiveMap: clonedSideEmissive,
                emissiveIntensity: 0.72,
              }
            : {}),
        });
        disposables.push(clonedSideTex, clonedSideNormal, clonedSideRough, sideDepthMat);
        if (clonedSideEmissive) disposables.push(clonedSideEmissive);
      } else {
        sideDepthMat = new THREE.MeshPhysicalMaterial({
          color: shadowFaceTint,
          map: clonedTex,
          normalMap: clonedNormal,
          normalScale: sMat.normalScale,
          roughnessMap: clonedRough,
          roughness: isSkyscraperTheme ? 0.08 : Math.min(0.72, sMat.roughness + 0.12),
          metalness: sMat.metalness,
          clearcoat: isSkyscraperTheme ? 0.96 : 0.45,
          clearcoatRoughness: isSkyscraperTheme ? 0.04 : 0.22,
          envMapIntensity: isSkyscraperTheme ? 1.42 : 0.45,
          ...(clonedEmissive
            ? {
                emissive: emissiveTint,
                emissiveMap: clonedEmissive,
                emissiveIntensity: 0.72,
              }
            : {}),
        });
        disposables.push(sideDepthMat);
      }

      const backShadowMat = isBoldTiles
        ? sideDepthMat
        : new THREE.MeshPhysicalMaterial({
            color: shadowFaceTint,
            map: clonedTex,
            normalMap: clonedNormal,
            normalScale: sMat.normalScale,
            roughnessMap: clonedRough,
            roughness: isSkyscraperTheme ? 0.09 : Math.min(0.72, sMat.roughness + 0.12),
            metalness: sMat.metalness,
            clearcoat: isSkyscraperTheme ? 0.92 : 0.4,
            clearcoatRoughness: isSkyscraperTheme ? 0.05 : 0.25,
            envMapIntensity: isSkyscraperTheme ? 1.25 : 0.35,
            ...(clonedEmissive
              ? {
                  emissive: emissiveTint,
                  emissiveMap: clonedEmissive,
                  emissiveIntensity: 0.65,
                }
              : {}),
          });
      if (!isBoldTiles) disposables.push(backShadowMat);

      let pillarBevelMat: THREE.Material = cornerBevelMat;
      if (isBoldTiles) {
        const roofTex = pillarTopTex.clone();
        roofTex.wrapS = THREE.RepeatWrapping;
        roofTex.wrapT = THREE.RepeatWrapping;
        roofTex.repeat.set(
          Math.max(0.5, (shaftW - chamferSize * 2) / TILE_WORLD_SPAN),
          Math.max(0.5, (shaftD - chamferSize * 2) / TILE_WORLD_SPAN)
        );
        roofTex.needsUpdate = true;
        roofTextures.push(roofTex);
        tMat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(tileHex),
          map: roofTex,
          metalness: 0.35,
          roughness: 0.3,
          clearcoat: 0.5,
          clearcoatRoughness: 0.18,
          envMapIntensity: 0.32,
        });
        pillarBevelMat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(tileHex).multiplyScalar(0.95),
          metalness: 0.35,
          roughness: 0.26,
          clearcoat: 0.6,
          clearcoatRoughness: 0.16,
          envMapIntensity: 0.42,
        });
        disposables.push(roofTex, tMat, pillarBevelMat);
      } else if (config.theme === 'mosaic') {
        tMat = new THREE.MeshStandardMaterial({
          color: entry.accentColor,
          roughness: 0.45,
          metalness: 0.2,
        });
        disposables.push(tMat);
      } else if (isCashTheme && (dims.widthScale > 1.001 || dims.depthScale > 1.001)) {
        const roofTex = pillarTopTex.clone();
        roofTex.wrapS = THREE.RepeatWrapping;
        roofTex.wrapT = THREE.RepeatWrapping;
        roofTex.repeat.set(dims.widthScale, dims.depthScale);
        roofTex.needsUpdate = true;
        roofTextures.push(roofTex);
        tMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: roofTex,
          roughness: 0.56,
          metalness: 0.12,
        });
        disposables.push(roofTex, tMat);
      }

      bodyMesh = new THREE.Mesh(pGeo, [
        sideDepthMat,
        sideDepthMat,
        tMat,
        tMat,
        sMat,
        backShadowMat,
        pillarBevelMat,
      ]);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      bodyGroup.add(bodyMesh);
      legacyMats = {
        frontMat: sMat,
        sideMat: sideDepthMat,
        backMat: backShadowMat,
        roofMat: tMat,
        bevelMat: pillarBevelMat,
        baseFrontColor: sMat.color.clone(),
        baseSideColor: sideDepthMat.color.clone(),
        baseBackColor: backShadowMat.color.clone(),
      };
      disposables.push(clonedTex, clonedNormal, clonedRough, sMat);
      if (clonedEmissive) disposables.push(clonedEmissive);
    }

    const activeFrontMat = styleMatSet ? styleMatSet.frontMat : legacyMats!.frontMat;
    const baseFrontEmissiveColor = activeFrontMat.emissive.clone();
    const baseFrontEmissiveIntensity = activeFrontMat.emissiveIntensity;

    const hlEdgesGeo = acquirePooledGeo(
      `hlEdges_${shaftW.toFixed(3)}_${shaftD.toFixed(3)}_${chamferSize.toFixed(4)}_${edgeBevelOn ? 'b' : 's'}_${topCapDetailOn ? `tc${topCapDetailStrength.toFixed(0)}` : 'no'}`,
      () => new THREE.EdgesGeometry(pGeo, 25)
    );
    const hlEdgesMat = new THREE.LineBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0,
      depthTest: true,
      toneMapped: false,
    });
    const highlightEdgeMesh = new THREE.LineSegments(hlEdgesGeo, hlEdgesMat);
    highlightEdgeMesh.visible = false;
    highlightEdgeMesh.renderOrder = 4;
    markCrispOverlaySubtree(highlightEdgeMesh);
    bodyGroup.add(highlightEdgeMesh);
    disposables.push(hlEdgesMat);

    // 4. Top Assembly
    const topAssembly = new THREE.Group();
    bodyGroup.add(topAssembly);

    const styleAccents = useCustomLook
      ? attachPillarStyle3DAccents({
          styleId: look.pillarStyle,
          root: bodyGroup,
          topAssembly,
          width: shaftW,
          depth: shaftD,
          chamfer: chamferSize,
          accentHex: tileHex,
          quality,
          disposables,
        })
      : null;

    if (!isBoldTiles) {
      const capGeo = acquirePooledGeo(
        `cap_${shaftW.toFixed(3)}_${shaftD.toFixed(3)}_${isCashTheme ? 1 : 0}`,
        () => {
          const crownHalfW = shaftW / 2 + 0.06;
          const crownHalfD = shaftD / 2 + 0.06;
          const crownOuter = new THREE.Shape();
          crownOuter.moveTo(-crownHalfW, -crownHalfD);
          crownOuter.lineTo(crownHalfW, -crownHalfD);
          crownOuter.lineTo(crownHalfW, crownHalfD);
          crownOuter.lineTo(-crownHalfW, crownHalfD);
          crownOuter.closePath();
          const g = new THREE.ExtrudeGeometry(crownOuter, {
            depth: isCashTheme ? 0.06 : 0.1,
            bevelEnabled: true,
            bevelThickness: isCashTheme ? 0.025 : 0.045,
            bevelSize: isCashTheme ? 0.03 : 0.045,
            bevelSegments: 2,
          });
          g.rotateX(-Math.PI / 2);
          g.translate(0, isCashTheme ? -0.01 : -0.02, 0);
          return g;
        }
      );
      const capPlateGeo = acquirePooledGeo(
        `capPlate_${shaftW.toFixed(3)}_${shaftD.toFixed(3)}`,
        () => new THREE.BoxGeometry(shaftW - 0.02, 0.04, shaftD - 0.02)
      );
      const revealCollarGeo = acquirePooledGeo(
        `collar_${shaftW.toFixed(3)}_${shaftD.toFixed(3)}_${isCashTheme ? 1 : 0}`,
        () =>
          new RoundedBoxGeometry(
            shaftW + 0.06,
            isCashTheme ? 0.03 : 0.07,
            shaftD + 0.06,
            2,
            0.012
          )
      );
      const crownReveal = new THREE.Mesh(revealCollarGeo, revealMat);
      crownReveal.position.y = isCashTheme ? -0.02 : -0.04;
      crownReveal.receiveShadow = true;
      const capMesh = new THREE.Mesh(capGeo, capRimMat);
      capMesh.castShadow = true;
      capMesh.receiveShadow = true;
      const capPlate = new THREE.Mesh(capPlateGeo, tMat);
      capPlate.position.y = isCashTheme ? 0.08 : 0.125;
      capPlate.receiveShadow = true;
      topAssembly.add(crownReveal, capMesh, capPlate);

      if (config.theme === 'cash') {
        const rxSpan = shaftW * 0.28;
        const rzSpan = shaftD * 0.22;
        const roofOffsets: Array<[number, number, number]> = [
          [-rxSpan, -rzSpan, 0.02],
          [rxSpan, -rzSpan, -0.03],
          [-rxSpan, -0.05, -0.02],
          [rxSpan * 0.85, -0.05, 0.03],
        ];
        if (dims.widthScale > 1.35) {
          roofOffsets.push([0, -rzSpan * 0.65, 0.04], [0, -0.1, -0.04]);
        }
        for (const [rx, rz, rot] of roofOffsets) {
          const b = buildDollarBundleMesh(false, false);
          b.scale.setScalar(0.5);
          b.position.set(rx, 0.135, rz);
          b.rotation.y = rot;
          topAssembly.add(b);
        }
      }
    }

    const poleSide = isBoldTiles ? 1 : placement.dir <= 0 ? 1 : -1;

    if (!isBoldTiles) {
      addRooftopArchitecturalDetails(
        topAssembly,
        shaftW,
        shaftD,
        targetHeight,
        config.theme,
        poleSide,
        rooftopRes,
        disposables
      );
    }

    const stanchionGroup = new THREE.Group();
    const postL = new THREE.Mesh(stanchionGeo, poleMat);
    postL.position.set(-1.12, 0.5, shaftD / 2 - 0.18);
    const postR = new THREE.Mesh(stanchionGeo, poleMat);
    postR.position.set(1.12, 0.5, shaftD / 2 - 0.18);
    stanchionGroup.add(postL, postR);
    stanchionGroup.visible = false;
    topAssembly.add(stanchionGroup);

    const displayHeadGroup = new THREE.Group();
    topAssembly.add(displayHeadGroup);

    const initialDispVal =
      config.introHookDuration && config.introHookDuration > 0 && !entry.isMysteryReveal
        ? entry.value
        : idx === 0
          ? entry.value * 0.45
          : Math.min(entry.value, config.items[idx - 1].value);

    const hasCallout = Boolean(entry.callout && entry.callout.trim().length > 0);
    const hasBadge = Boolean(entry.subBadge && entry.subBadge.trim().length > 0);
    const pillarLabelLayout = normalizePillarLabelLayout(config.pillarLabelLayout);
    const hasExtraRatioBadge = Boolean(heightPlan.showRatioLabels && heightPlan.ratioLabels[idx]);
    const hasCubeBadge = Boolean(heightPlan.showCubeCountBadge && heightPlan.cubeCountLabels[idx]);

    // Nearest same-row neighbor distance clamps floating rank badge width so adjacent #N never overlap
    let maxNeighborWidthSpan = shaftW * 1.35;
    for (let j = 0; j < placements.length; j++) {
      if (j === idx) continue;
      if (placements[j].row !== placement.row) continue;
      const distX = Math.abs(placements[j].x - placement.x);
      if (distX > 0.5 && distX < maxNeighborWidthSpan) {
        maxNeighborWidthSpan = distX;
      }
    }

    const isEntryLogoPanel = isLogoImageUrl(entry.imageUrl);
    const entryLogoCategory = isEntryLogoPanel ? getLogoCategory(entry.imageUrl) : 'other';
    const entryLogoCardAspect = isEntryLogoPanel ? getLogoCardAspectRatio(entry.imageUrl) : undefined;
    const isEntryFlagPanel = isFlagPanelEntry(entry);

    let boldPanel = isBoldTiles
      ? computePillarLabelLayout({
          pillarWidth: shaftW,
          pillarDepth: shaftD,
          pillarHeight: targetHeight,
          labelLayout: pillarLabelLayout,
          nameLineCount: 1,
          isFlag: isEntryFlagPanel,
          isLogo: isEntryLogoPanel,
          flagAspectRatio: DEFAULT_FLAG_ASPECT_RATIO,
          roofFlagAspectRatio: MIN_ROOF_FLAG_ASPECT_RATIO,
          logoCardAspect: entryLogoCardAspect,
          flagSizeScale,
          rankSizeScale: rankStyleCfg.sizeScale,
          dynamicMoneyScale: config.dynamicMoneyScaleUnits,
          hasExtraRatioBadge,
          hasCubeBadge,
          maxNeighborWidthSpan,
          uncappedRoofFlag: heightPlan.mode === 'realDataLook',
        })
      : null;

    let headerW = isCashTheme ? 3.24 : 3.34;
    let headerH = headerW * (656 / 560);
    let maxHeaderScaleByWidth = shaftW / headerW;
    let availableFaceH = Math.max(0, targetHeight - (isCashTheme ? 0.28 : 0.72));
    let maxHeaderScaleByHeight =
      targetHeight >= 3.2 ? Math.max(0.45, availableFaceH / headerH) : maxHeaderScaleByWidth;
    let headScale = Math.min(maxHeaderScaleByWidth, maxHeaderScaleByHeight);

    const headerCanvas = document.createElement('canvas');
    let headerTex: THREE.CanvasTexture;
    let headerMatRef: THREE.MeshStandardMaterial | undefined;
    let number3DLine: Text3DLineController;
    let unit3DLine: Text3DLineController | null = null;
    let boldPanelData: PillarRecord['boldPanelData'];
    const portraitState = { dirty: false };

    if (
      isBoldTiles &&
      boldPanel &&
      boldGlyphCache &&
      boldNumCapMat &&
      boldNameCapMat &&
      boldNumOutlineMat
    ) {
      // 1. Render Flag/Logo uncropped in natural/category card ratio; 4:5 portrait crop for people photos
      if (isEntryFlagPanel) {
        headerCanvas.width = 768;
        headerCanvas.height = 576;
      } else if (isEntryLogoPanel) {
        headerCanvas.width = entryLogoCategory === 'club' ? 640 : 768;
        headerCanvas.height = entryLogoCategory === 'club' ? 640 : 576;
      } else {
        headerCanvas.width = 640;
        headerCanvas.height = 800;
      }
      const initialPanelRes = updateBoldTilesFlagPanelCanvas(
        headerCanvas,
        entry,
        config,
        imageCache
      );

      // 2. Measure 2-line auto-fit 3D name using the exact same glyph cache metrics as the value text
      const NAME_3D_TRACKING = 0.085;
      const initialNameLines: 1 | 2 = hasAllText3DGlyphs(entry.name)
        ? compute3DNameLineLayout(
            entry.name,
            shaftW * 0.86,
            0.115 * shaftW,
            (txt) => measureText3DWidth(txt, NAME_3D_TRACKING),
            2
          ).lineCount
        : entry.name.trim().includes(' ')
          ? 2
          : 1;

      // 3. Recompute exact pillar label layout with actual flag aspect & name line count
      let curFlagAspect = initialPanelRes.aspectRatio;
      let curTransparentCutout = initialPanelRes.hasTransparentCutout;
      let curNameLines: 1 | 2 = initialNameLines;
      let curNameRaw = entry.name;

      boldPanel = computePillarLabelLayout({
        pillarWidth: shaftW,
        pillarDepth: shaftD,
        pillarHeight: targetHeight,
        labelLayout: pillarLabelLayout,
        nameLineCount: curNameLines,
        isFlag: isEntryFlagPanel,
        isLogo: isEntryLogoPanel,
        flagAspectRatio: curFlagAspect,
        roofFlagAspectRatio: MIN_ROOF_FLAG_ASPECT_RATIO,
        logoCardAspect: entryLogoCardAspect,
        flagSizeScale,
        rankSizeScale: rankStyleCfg.sizeScale,
        dynamicMoneyScale: config.dynamicMoneyScaleUnits,
        hasExtraRatioBadge,
        hasCubeBadge,
        maxNeighborWidthSpan,
        uncappedRoofFlag: heightPlan.mode === 'realDataLook',
      });

      const targetInitialAspect = boldPanel.flagW / Math.max(0.01, boldPanel.flagH);
      const curCanvasAspect = headerCanvas.width / Math.max(1, headerCanvas.height);
      if (!curTransparentCutout && Math.abs(targetInitialAspect - curCanvasAspect) > 0.015) {
        updateBoldTilesFlagPanelCanvas(
          headerCanvas,
          entry,
          config,
          imageCache,
          null,
          targetInitialAspect
        );
      }

      headerTex = new THREE.CanvasTexture(headerCanvas);
      headerTex.colorSpace = THREE.SRGBColorSpace;
      headerTex.wrapS = THREE.ClampToEdgeWrapping;
      headerTex.wrapT = THREE.ClampToEdgeWrapping;
      headerTex.generateMipmaps = true;
      headerTex.minFilter = THREE.LinearMipmapLinearFilter;
      headerTex.magFilter = THREE.LinearFilter;
      headerTex.anisotropy = Math.min(4, maxAniso);

      headerW = boldPanel.flagW;
      headerH = boldPanel.flagH;
      headScale = 1.0;
      maxHeaderScaleByWidth = 1.0;

      const labelMountGroup = new THREE.Group();
      labelMountGroup.position.set(0, 0, boldPanel.labelZBase);
      displayHeadGroup.add(labelMountGroup);

      const unitPlaneGeo = acquirePooledGeo('unitLabelPlane_1x1', () => new THREE.PlaneGeometry(1, 1));
      const flagBoxGeo = acquirePooledGeo('flagPanelPlane_1x1', () => new THREE.PlaneGeometry(1, 1));

      let flagShadowMesh: THREE.Mesh | null = null;
      if (flagDropShadowMat) {
        flagShadowMesh = new THREE.Mesh(flagBoxGeo, flagDropShadowMat);
        flagShadowMesh.renderOrder = 1;
        markCrispOverlaySubtree(flagShadowMesh);
        labelMountGroup.add(flagShadowMesh);
      }

      let backPlateMesh: THREE.Mesh | null = null;
      if (styleMatSet?.needsOpaqueBackingForPanel && isEntryFlagPanel) {
        backPlateMesh = new THREE.Mesh(flagBoxGeo, acquireBackPlateMat());
        backPlateMesh.renderOrder = 2;
        markCrispOverlaySubtree(backPlateMesh);
        labelMountGroup.add(backPlateMesh);
      }

      const flagPanelMat = new THREE.MeshBasicMaterial({
        map: headerTex,
        toneMapped: false,
        transparent: curTransparentCutout,
        alphaTest: curTransparentCutout ? 0.45 : 0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      });
      const flagPanelMesh = new THREE.Mesh(flagBoxGeo, flagPanelMat);
      flagPanelMesh.renderOrder = 2;
      markCrispOverlaySubtree(flagPanelMesh);
      labelMountGroup.add(flagPanelMesh);

      // Extruded 3D name, value, and unit (Classic or Premium realistic PBR style)
      const pillarContrast = deriveContrastingPillarTextColor(tileHex, textStyleCfg.style);
      const usePillarTextColors =
        textStyleCfg.matchPillarColor || textStyleCfg.style === 'engraved';
      const effEdgeHex = textStyleCfg.hasCustomOutlineColor
        ? textStyleCfg.outlineColor
        : usePillarTextColors
          ? pillarContrast.edgeHex
          : textStyleCfg.outlineColor;
      const effNameHex = textStyleCfg.hasCustomNameColor
        ? textStyleCfg.nameColor
        : usePillarTextColors
          ? pillarContrast.fillHex
          : textStyleCfg.nameColor;
      const effValHex = textStyleCfg.hasCustomValueColor
        ? textStyleCfg.valueColor
        : usePillarTextColors
          ? pillarContrast.fillHex
          : textStyleCfg.valueColor;
      const effUnitHex = textStyleCfg.hasCustomUnitColor
        ? textStyleCfg.unitColor
        : usePillarTextColors
          ? pillarContrast.fillHex
          : textStyleCfg.unitColor;

      const localNameRole =
        isPremiumText && needsPerPillarTextMats
          ? buildTextRoleMaterials('name', effNameHex, effEdgeHex, pillarContrast.innerRimHex, activeFrontMat)
          : null;
      const localValRole =
        isPremiumText && needsPerPillarTextMats
          ? buildTextRoleMaterials('value', effValHex, effEdgeHex, pillarContrast.innerRimHex, activeFrontMat)
          : null;
      const localUnitRole =
        isPremiumText && needsPerPillarTextMats
          ? buildTextRoleMaterials('unit', effUnitHex, effEdgeHex, pillarContrast.innerRimHex, activeFrontMat)
          : null;
      if (localNameRole) disposables.push(localNameRole.faceMat, localNameRole.sideMat, localNameRole.edgeMat);
      if (localValRole) disposables.push(localValRole.faceMat, localValRole.sideMat, localValRole.edgeMat);
      if (localUnitRole) disposables.push(localUnitRole.faceMat, localUnitRole.sideMat, localUnitRole.edgeMat);

      const useMatchTintClassic = !isPremiumText && textStyleCfg.matchPillarColor;
      const localBoldNameCapMat = registerClippableMat(
        localNameRole
          ? localNameRole.faceMat
          : useMatchTintClassic && !textStyleCfg.hasCustomNameColor
            ? (() => {
                const m = boldNameCapMat.clone();
                m.color.set(effNameHex);
                disposables.push(m);
                return m;
              })()
            : boldNameCapMat
      );
      const localBoldNumCapMat = registerClippableMat(
        localValRole
          ? localValRole.faceMat
          : useMatchTintClassic && !textStyleCfg.hasCustomValueColor
            ? (() => {
                const m = boldNumCapMat.clone();
                m.color.set(effValHex);
                disposables.push(m);
                return m;
              })()
            : boldNumCapMat
      );
      const localBoldNumOutlineMat = registerClippableMat(
        localValRole ? localValRole.edgeMat : boldNumOutlineMat
      );
      const localBoldNameSideMat = registerClippableMat(
        localNameRole ? localNameRole.sideMat : sharedNameMats ? sharedNameMats.sideMat : boldNumOutlineMat
      );
      const localBoldNumSideMat = registerClippableMat(
        localValRole ? localValRole.sideMat : sharedValMats ? sharedValMats.sideMat : boldNumOutlineMat
      );
      const localBoldUnitCapMat = registerClippableMat(
        localUnitRole
          ? localUnitRole.faceMat
          : useMatchTintClassic && !textStyleCfg.hasCustomUnitColor
            ? (() => {
                const m = boldUnitCapMat!.clone();
                m.color.set(effUnitHex);
                disposables.push(m);
                return m;
              })()
            : boldUnitCapMat!
      );
      const localBoldUnitSideMat = registerClippableMat(
        localUnitRole ? localUnitRole.sideMat : sharedUnitMats ? sharedUnitMats.sideMat : boldUnitOutlineMat!
      );
      const localBoldUnitOutlineMat = registerClippableMat(
        localUnitRole ? localUnitRole.edgeMat : boldUnitOutlineMat!
      );
      const localShadowMat = boldContactShadowMat ? registerClippableMat(boldContactShadowMat) : null;
      const textZOff = isPremiumText ? -premBevelThick : -0.022;
      const nameOutlineOpt = boldNameOutlineGlyphCache
        ? {
            cache: boldNameOutlineGlyphCache,
            material: localBoldNumOutlineMat,
            zOffset: textZOff,
            verticalCenter: true,
          }
        : undefined;
      const numOutlineOpt = boldOutlineGlyphCache
        ? {
            cache: boldOutlineGlyphCache,
            material: localBoldNumOutlineMat,
            zOffset: textZOff,
          }
        : undefined;
      const unitOutlineOpt = boldNameOutlineGlyphCache
        ? {
            cache: boldNameOutlineGlyphCache,
            material: localBoldUnitOutlineMat,
            zOffset: textZOff,
            verticalCenter: true,
          }
        : undefined;

      const name3DLine1 = createPooledText3DLine(
        boldGlyphCache,
        [localBoldNameCapMat, localBoldNameSideMat],
        28,
        boldPanel.nameFontH,
        nameOutlineOpt,
        true
      );
      const name3DLine2 = createPooledText3DLine(
        boldGlyphCache,
        [localBoldNameCapMat, localBoldNameSideMat],
        28,
        boldPanel.nameFontH,
        nameOutlineOpt,
        true
      );
      const nameShadow1 = localShadowMat
        ? createPooledText3DLine(boldGlyphCache, [localShadowMat, localShadowMat], 28, boldPanel.nameFontH, undefined, true)
        : null;
      const nameShadow2 = localShadowMat
        ? createPooledText3DLine(boldGlyphCache, [localShadowMat, localShadowMat], 28, boldPanel.nameFontH, undefined, true)
        : null;
      const setupContactShadowMeshes = (g: THREE.Group) => {
        g.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.renderOrder = 0.6;
            obj.castShadow = false;
            obj.receiveShadow = false;
          }
        });
      };
      if (nameShadow1) {
        setupContactShadowMeshes(nameShadow1.group);
        labelMountGroup.add(nameShadow1.group);
      }
      if (nameShadow2) {
        setupContactShadowMeshes(nameShadow2.group);
        labelMountGroup.add(nameShadow2.group);
      }
      if (textStyleCfg.style === 'glassInlay') {
        name3DLine1.group.traverse((obj) => { if (obj instanceof THREE.Mesh) obj.renderOrder = 1.2; });
        name3DLine2.group.traverse((obj) => { if (obj instanceof THREE.Mesh) obj.renderOrder = 1.2; });
      }
      labelMountGroup.add(name3DLine1.group);
      labelMountGroup.add(name3DLine2.group);

      // Extruded 3D value number (Classic golden yellow or chosen PBR style)
      number3DLine = createPooledText3DLine(
        boldGlyphCache,
        [localBoldNumCapMat, localBoldNumSideMat],
        14,
        boldPanel.numberScale,
        numOutlineOpt
      );
      const numShadowLine = localShadowMat
        ? createPooledText3DLine(boldGlyphCache, [localShadowMat, localShadowMat], 14, boldPanel.numberScale)
        : null;
      if (numShadowLine) {
        setupContactShadowMeshes(numShadowLine.group);
        labelMountGroup.add(numShadowLine.group);
      }
      if (textStyleCfg.style === 'glassInlay') {
        number3DLine.group.traverse((obj) => { if (obj instanceof THREE.Mesh) obj.renderOrder = 1.2; });
      }
      labelMountGroup.add(number3DLine.group);

      // Extruded 3D Unit subtext directly under number reusing shared glyph & edge caches
      const UNIT_3D_TRACKING = 0.05;
      const UNIT_3D_DEPTH_MULT = 1.35;
      const unitStr = config.dynamicMoneyScaleUnits
        ? formatDynamicMoneyValue(initialDispVal).unitLine
        : splitDisplayUnitSuffix(config.unitSuffix).unitLine;
      const boldUnit3DLine = createPooledText3DLine(
        boldGlyphCache,
        [localBoldUnitCapMat, localBoldUnitSideMat],
        28,
        boldPanel.unitFontH,
        unitOutlineOpt,
        true
      );
      const unitShadowLine = localShadowMat
        ? createPooledText3DLine(boldGlyphCache, [localShadowMat, localShadowMat], 28, boldPanel.unitFontH, undefined, true)
        : null;
      if (unitShadowLine) {
        setupContactShadowMeshes(unitShadowLine.group);
        labelMountGroup.add(unitShadowLine.group);
      }
      if (activeTier !== 'low') {
        boldUnit3DLine.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
      }
      if (textStyleCfg.style === 'glassInlay') {
        boldUnit3DLine.group.traverse((obj) => { if (obj instanceof THREE.Mesh) obj.renderOrder = 1.2; });
      }
      let curUnitRaw = unitStr;
      markCrispOverlaySubtree(boldUnit3DLine.group);
      labelMountGroup.add(boldUnit3DLine.group);
      unit3DLine = boldUnit3DLine;

      const makeBgPlate = () => {
        if (!hasTextBg || !textBgPlaneGeo) return null;
        const cv = document.createElement('canvas');
        cv.width = 256;
        cv.height = 128;
        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(4, maxAniso);
        const mat = registerClippableMat(
          new THREE.MeshStandardMaterial({
            map: tex,
            transparent: true,
            depthWrite: false,
            roughness: 0.92,
            metalness: 0.0,
            envMapIntensity: 0.3,
          })
        );
        const mesh = new THREE.Mesh(textBgPlaneGeo, mat);
        mesh.visible = false;
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        mesh.renderOrder = 0.2;
        labelMountGroup.add(mesh);
        disposables.push(tex, mat);
        let lastAspect = -1;
        return {
          mesh,
          update: (cx: number, cy: number, w: number, h: number) => {
            if (w <= 0.01 || h <= 0.01) {
              mesh.visible = false;
              return;
            }
            mesh.visible = true;
            mesh.position.set(cx, cy, TEXT_BG_Z);
            mesh.scale.set(w, h, 1);
            const aspect = w / h;
            if (lastAspect < 0 || Math.abs(aspect - lastAspect) / Math.max(0.05, lastAspect) > 0.06) {
              lastAspect = aspect;
              drawTextBgCanvas(cv, w, h);
              tex.needsUpdate = true;
            }
          },
          hide: () => {
            mesh.visible = false;
          },
        };
      };
      const blockBgPlate = hasTextBg && textBgCfg.style !== 'perLine' ? makeBgPlate() : null;
      const name1BgPill = hasTextBg && textBgCfg.style === 'perLine' ? makeBgPlate() : null;
      const name2BgPill = hasTextBg && textBgCfg.style === 'perLine' ? makeBgPlate() : null;
      const numBgPill = hasTextBg && textBgCfg.style === 'perLine' ? makeBgPlate() : null;
      const unitBgPill = hasTextBg && textBgCfg.style === 'perLine' ? makeBgPlate() : null;

      let lastNameLinesArr: string[] = [];
      let lastNameFitScale = 0.1;
      let lastNameHalfStep = 0;
      let lastUnitScale = 0.1;
      let lastNumDisplayStr = config.dynamicMoneyScaleUnits
        ? `${config.unitPrefix}${formatDynamicMoneyValue(initialDispVal).numText}`
        : `${config.unitPrefix}${formatStableCounterValue(initialDispVal, entry.value)}${splitDisplayUnitSuffix(config.unitSuffix).numberSuffix}`;

      const syncTextBackground = (numTextOverride?: string) => {
        if (!hasTextBg) return;
        if (typeof numTextOverride === 'string') {
          lastNumDisplayStr = numTextOverride;
        }
        const activeLayout = boldPanel!;
        const padX = 0.04 * shaftW + 0.12 * shaftW * textBgCfg.padding;
        const padYBase = 0.025 * shaftW + 0.09 * shaftW * textBgCfg.padding;
        const maxPlateW = textBgCfg.style === 'banner' ? shaftW : shaftW * 0.985;

        const nameLineW = (line: string) =>
          measureText3DWidth(line, NAME_3D_TRACKING) * lastNameFitScale;
        const cleanUnit = curUnitRaw.trim().replace(/\s+/g, ' ').toUpperCase();
        const unitRawW = cleanUnit
          ? measureText3DWidth(cleanUnit, UNIT_3D_TRACKING) * lastUnitScale
          : 0;
        const numRawW = lastNumDisplayStr
          ? measureText3DWidth(lastNumDisplayStr, 0.055) * number3DLine.group.scale.x
          : 0;
        const numH = Math.max(0.05, number3DLine.group.scale.y);
        const numCenterY = activeLayout.numberBaselineOffsetY + numH * 0.5;

        if (textBgCfg.style === 'perLine') {
          const linePadX = Math.max(0.04 * shaftW, padX * 0.78);
          const linePadY = Math.max(0.015 * shaftW, padYBase * 0.55);
          if (name1BgPill) {
            if (lastNameLinesArr.length === 1) {
              name1BgPill.update(
                0,
                activeLayout.nameOffsetY,
                Math.min(maxPlateW, nameLineW(lastNameLinesArr[0]) + linePadX * 2),
                lastNameFitScale + linePadY * 2
              );
            } else if (lastNameLinesArr.length >= 2) {
              name1BgPill.update(
                0,
                activeLayout.nameOffsetY + lastNameHalfStep,
                Math.min(maxPlateW, nameLineW(lastNameLinesArr[0]) + linePadX * 2),
                lastNameFitScale + linePadY * 2
              );
            } else {
              name1BgPill.hide();
            }
          }
          if (name2BgPill) {
            if (lastNameLinesArr.length >= 2) {
              name2BgPill.update(
                0,
                activeLayout.nameOffsetY - lastNameHalfStep,
                Math.min(maxPlateW, nameLineW(lastNameLinesArr[1]) + linePadX * 2),
                lastNameFitScale + linePadY * 2
              );
            } else {
              name2BgPill.hide();
            }
          }
          if (numBgPill) {
            numBgPill.update(
              0,
              numCenterY,
              Math.min(maxPlateW, numRawW + linePadX * 2.1),
              numH + linePadY * 2.1
            );
          }
          if (unitBgPill) {
            if (cleanUnit) {
              unitBgPill.update(
                0,
                activeLayout.unitOffsetY,
                Math.min(maxPlateW, unitRawW + linePadX * 1.9),
                lastUnitScale + linePadY * 1.9
              );
            } else {
              unitBgPill.hide();
            }
          }
          return;
        }

        if (!blockBgPlate) return;
        let maxLineW = numRawW;
        if (cleanUnit) maxLineW = Math.max(maxLineW, unitRawW);
        for (const ln of lastNameLinesArr) {
          maxLineW = Math.max(maxLineW, nameLineW(ln));
        }

        const nameTopY =
          lastNameLinesArr.length >= 2
            ? activeLayout.nameOffsetY + lastNameHalfStep + lastNameFitScale * 0.5
            : lastNameLinesArr.length === 1
              ? activeLayout.nameOffsetY + lastNameFitScale * 0.5
              : activeLayout.numberBaselineOffsetY + numH;
        const unitBotY = cleanUnit
          ? activeLayout.unitOffsetY - lastUnitScale * 0.5
          : activeLayout.numberBaselineOffsetY;

        const flagBottomLimit =
          activeLayout.flagCenterOffsetY -
          (activeLayout.flagH > 0 ? activeLayout.flagH * 0.5 : 0) -
          0.004;
        const extraGradPad = textBgCfg.style === 'gradient' ? padYBase * 0.85 : 0;
        const topY = Math.min(flagBottomLimit, nameTopY + padYBase + extraGradPad);
        const botY = unitBotY - padYBase - extraGradPad;
        const plateH = Math.max(0.1, topY - botY);
        const plateW =
          textBgCfg.style === 'banner'
            ? shaftW
            : Math.min(maxPlateW, maxLineW + padX * 2);
        blockBgPlate.update(0, (topY + botY) * 0.5, plateW, plateH);
      };

      const applyUnitText = (
        rawUnit: string,
        layoutArg?: ReturnType<typeof computePillarLabelLayout>
      ) => {
        curUnitRaw = rawUnit;
        const activeLayout = layoutArg ?? boldPanel!;
        const cleanUnit = rawUnit.trim().replace(/\s+/g, ' ').toUpperCase();
        if (!cleanUnit) {
          lastUnitScale = 0;
          boldUnit3DLine.setText('', 1e6, UNIT_3D_TRACKING);
          boldUnit3DLine.group.visible = false;
          if (unitShadowLine) {
            unitShadowLine.setText('', 1e6, UNIT_3D_TRACKING);
            unitShadowLine.group.visible = false;
          }
          syncTextBackground();
          return;
        }
        const maxUnitW = Math.min(shaftW * 0.88, activeLayout.unitW);
        const rawW = Math.max(0.01, measureText3DWidth(cleanUnit, UNIT_3D_TRACKING));
        const unitScale = Math.min(activeLayout.unitFontH, maxUnitW / rawW);
        lastUnitScale = unitScale;
        boldUnit3DLine.group.visible = true;
        boldUnit3DLine.setText(cleanUnit, 1e6, UNIT_3D_TRACKING);
        boldUnit3DLine.group.scale.set(unitScale, unitScale, unitScale * UNIT_3D_DEPTH_MULT);
        const unitFlushZ =
          TEXT_BG_BASE_Z + BOLD_TEXT_BACK_HALF_DEPTH * boldUnit3DLine.group.scale.z + BOLD_TEXT_FLUSH_EPS;
        boldUnit3DLine.group.position.set(0, activeLayout.unitOffsetY, unitFlushZ);
        if (unitShadowLine) {
          unitShadowLine.group.visible = true;
          unitShadowLine.setText(cleanUnit, 1e6, UNIT_3D_TRACKING);
          unitShadowLine.group.scale.set(unitScale, unitScale, 0.01);
          unitShadowLine.group.position.set(
            0.014 * unitScale,
            activeLayout.unitOffsetY - 0.022 * unitScale,
            TEXT_BG_SHADOW_Z
          );
        }
        syncTextBackground();
      };

      let ratioMesh: THREE.Mesh | null = null;
      let cubeMesh: THREE.Mesh | null = null;
      if (hasExtraRatioBadge) {
        const ratioCanvas = document.createElement('canvas');
        ratioCanvas.width = 512;
        ratioCanvas.height = 88;
        updateRatioBadgeCanvas(ratioCanvas, heightPlan.ratioLabels[idx]);
        const ratioTex = new THREE.CanvasTexture(ratioCanvas);
        ratioTex.colorSpace = THREE.SRGBColorSpace;
        ratioTex.anisotropy = maxAniso;
        const rW = Math.min(shaftW * 0.88, 4.1);
        const rH = rW * (88 / 512);
        const ratioGeo = new THREE.PlaneGeometry(rW, rH);
        const ratioMat = new THREE.MeshBasicMaterial({
          map: ratioTex,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        });
        ratioMesh = new THREE.Mesh(ratioGeo, ratioMat);
        ratioMesh.renderOrder = 3;
        markCrispOverlaySubtree(ratioMesh);
        labelMountGroup.add(ratioMesh);
        disposables.push(ratioTex, ratioGeo, ratioMat);
      }

      if (hasCubeBadge) {
        const cubeTex = createUnitTagTexture(
          heightPlan.cubeCountLabels[idx],
          '#e0f2fe',
          'rgba(56, 189, 248, 0.88)',
          maxAniso
        );
        const cW = Math.min(shaftW * 0.84, 3.6);
        const cH = cW * (128 / 384);
        const cubeGeo = new THREE.PlaneGeometry(cW, cH);
        const cubeMat = new THREE.MeshBasicMaterial({
          map: cubeTex,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        });
        cubeMesh = new THREE.Mesh(cubeGeo, cubeMat);
        cubeMesh.renderOrder = 3;
        markCrispOverlaySubtree(cubeMesh);
        labelMountGroup.add(cubeMesh);
        disposables.push(cubeTex, cubeGeo, cubeMat);
      }

      let nameFallbackCanvas: HTMLCanvasElement | null = null;
      let nameFallbackTex: THREE.CanvasTexture | null = null;
      let nameFallbackMat: THREE.MeshBasicMaterial | null = null;
      let nameFallbackMesh: THREE.Mesh | null = null;
      let lastFallbackRaw = '';

      const ensureNameFallbackMesh = () => {
        if (nameFallbackMesh && nameFallbackCanvas && nameFallbackTex) return;
        nameFallbackCanvas = document.createElement('canvas');
        nameFallbackCanvas.width = 1024;
        nameFallbackCanvas.height = 320;
        nameFallbackTex = new THREE.CanvasTexture(nameFallbackCanvas);
        nameFallbackTex.colorSpace = THREE.SRGBColorSpace;
        nameFallbackTex.anisotropy = maxAniso;
        nameFallbackMat = new THREE.MeshBasicMaterial({
          map: nameFallbackTex,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        });
        nameFallbackMesh = new THREE.Mesh(unitPlaneGeo, nameFallbackMat);
        nameFallbackMesh.renderOrder = 2;
        markCrispOverlaySubtree(nameFallbackMesh);
        labelMountGroup.add(nameFallbackMesh);
        disposables.push(nameFallbackTex, nameFallbackMat);
      };

      const applyNameText = (
        rawName: string,
        layoutArg?: ReturnType<typeof computePillarLabelLayout>
      ): 1 | 2 => {
        curNameRaw = rawName;
        const activeLayout = layoutArg ?? boldPanel!;
        const maxLineW = Math.min(shaftW * 0.86, activeLayout.nameW * 0.96);

        if (!hasAllText3DGlyphs(rawName)) {
          name3DLine1.setText('', maxLineW, NAME_3D_TRACKING);
          name3DLine2.setText('', maxLineW, NAME_3D_TRACKING);
          name3DLine1.group.visible = false;
          name3DLine2.group.visible = false;

          ensureNameFallbackMesh();
          if (rawName !== lastFallbackRaw) {
            const res = updateBoldTilesNameCanvas(nameFallbackCanvas!, rawName, 2, false);
            curNameLines = res.lineCount;
            if (nameFallbackTex) nameFallbackTex.needsUpdate = true;
            lastFallbackRaw = rawName;
          }
          if (boldPanelData) boldPanelData.nameLineCount = curNameLines;
          if (nameFallbackMesh) {
            nameFallbackMesh.scale.set(activeLayout.nameW, activeLayout.nameH, 1);
            nameFallbackMesh.position.set(0, activeLayout.nameOffsetY, 0.012);
            nameFallbackMesh.visible = true;
          }
          return curNameLines;
        }

        if (nameFallbackMesh) nameFallbackMesh.visible = false;

        const nl = compute3DNameLineLayout(
          rawName,
          maxLineW,
          activeLayout.nameFontH,
          (txt) => measureText3DWidth(txt, NAME_3D_TRACKING),
          2
        );
        curNameLines = nl.lineCount;
        if (boldPanelData) boldPanelData.nameLineCount = nl.lineCount;

        const nameFlushZ = TEXT_BG_BASE_Z + BOLD_TEXT_BACK_HALF_DEPTH * nl.fitScale + BOLD_TEXT_FLUSH_EPS;
        lastNameLinesArr = nl.lines.slice();
        lastNameFitScale = nl.fitScale;
        lastNameHalfStep = nl.lineSpacing * 0.5;
        if (nl.lines.length === 0) {
          name3DLine1.setText('', maxLineW, NAME_3D_TRACKING);
          name3DLine2.setText('', maxLineW, NAME_3D_TRACKING);
          name3DLine1.group.visible = false;
          name3DLine2.group.visible = false;
          if (nameShadow1) nameShadow1.group.visible = false;
          if (nameShadow2) nameShadow2.group.visible = false;
        } else if (nl.lines.length === 1) {
          name3DLine1.group.visible = true;
          name3DLine1.setText(nl.lines[0], 1e6, NAME_3D_TRACKING);
          name3DLine1.group.scale.setScalar(nl.fitScale);
          name3DLine1.group.position.set(0, activeLayout.nameOffsetY, nameFlushZ);
          name3DLine2.setText('', maxLineW, NAME_3D_TRACKING);
          name3DLine2.group.visible = false;
          if (nameShadow1) {
            nameShadow1.group.visible = true;
            nameShadow1.setText(nl.lines[0], 1e6, NAME_3D_TRACKING);
            nameShadow1.group.scale.set(nl.fitScale, nl.fitScale, 0.01);
            nameShadow1.group.position.set(0.014 * nl.fitScale, activeLayout.nameOffsetY - 0.022 * nl.fitScale, TEXT_BG_SHADOW_Z);
          }
          if (nameShadow2) nameShadow2.group.visible = false;
        } else {
          const halfStep = nl.lineSpacing * 0.5;
          name3DLine1.group.visible = true;
          name3DLine1.setText(nl.lines[0], 1e6, NAME_3D_TRACKING);
          name3DLine1.group.scale.setScalar(nl.fitScale);
          name3DLine1.group.position.set(0, activeLayout.nameOffsetY + halfStep, nameFlushZ);

          name3DLine2.group.visible = true;
          name3DLine2.setText(nl.lines[1], 1e6, NAME_3D_TRACKING);
          name3DLine2.group.scale.setScalar(nl.fitScale);
          name3DLine2.group.position.set(0, activeLayout.nameOffsetY - halfStep, nameFlushZ);
          if (nameShadow1) {
            nameShadow1.group.visible = true;
            nameShadow1.setText(nl.lines[0], 1e6, NAME_3D_TRACKING);
            nameShadow1.group.scale.set(nl.fitScale, nl.fitScale, 0.01);
            nameShadow1.group.position.set(0.014 * nl.fitScale, activeLayout.nameOffsetY + halfStep - 0.022 * nl.fitScale, TEXT_BG_SHADOW_Z);
          }
          if (nameShadow2) {
            nameShadow2.group.visible = true;
            nameShadow2.setText(nl.lines[1], 1e6, NAME_3D_TRACKING);
            nameShadow2.group.scale.set(nl.fitScale, nl.fitScale, 0.01);
            nameShadow2.group.position.set(0.014 * nl.fitScale, activeLayout.nameOffsetY - halfStep - 0.022 * nl.fitScale, TEXT_BG_SHADOW_Z);
          }
        }
        syncTextBackground();
        return nl.lineCount;
      };

      const applyLayoutPositions = (layout: ReturnType<typeof computePillarLabelLayout>) => {
        boldPanel = layout;
        if (boldPanelData) boldPanelData.panel = layout;

        const isTopStackLayout = layout.labelLayout === 'topStack';
        const maxContainedW = isTopStackLayout ? shaftW : shaftW * 0.96;
        const maxPlateW = shaftW;
        let visW = Math.min(layout.flagW, maxContainedW);
        let visH = layout.flagW > 0 ? layout.flagH * (visW / layout.flagW) : layout.flagH;
        if ((isEntryFlagPanel || curTransparentCutout) && curTransparentCutout) {
          const fitted = computeFlagPanelDimensions(
            visW,
            Math.max(visH, layout.flagH),
            curFlagAspect
          );
          visW = fitted.width;
          visH = fitted.height;
        }
        flagPanelMesh.scale.set(visW, visH, 1);
        flagPanelMesh.position.set(0, layout.flagCenterOffsetY, isTopStackLayout ? 0.012 : 0.016);

        if (flagShadowMesh) {
          flagShadowMesh.visible = !isTopStackLayout && !curTransparentCutout && isEntryFlagPanel;
          const shW = Math.min(visW + 0.12, maxPlateW);
          const shH = visH + 0.12;
          flagShadowMesh.scale.set(shW, shH, 1);
          flagShadowMesh.position.set(0.02, layout.flagCenterOffsetY - 0.03, 0.008);
        }
        if (backPlateMesh) {
          backPlateMesh.visible = !curTransparentCutout && isEntryFlagPanel;
          const bpPad = isTopStackLayout ? 0 : 0.04;
          const bpW = Math.min(visW + bpPad, maxPlateW);
          backPlateMesh.scale.set(bpW, visH + bpPad, 1);
          backPlateMesh.position.set(0, layout.flagCenterOffsetY, isTopStackLayout ? 0.006 : 0.009);
        }

        // Bold 1- or 2-line extruded 3D Name using identical text pipeline as value
        applyNameText(curNameRaw, layout);

        const numFlushZ = TEXT_BG_BASE_Z + BOLD_TEXT_BACK_HALF_DEPTH * number3DLine.group.scale.z + BOLD_TEXT_FLUSH_EPS;
        number3DLine.group.position.set(0, layout.numberBaselineOffsetY, numFlushZ);
        if (numShadowLine) {
          numShadowLine.group.position.set(
            0.015 * number3DLine.group.scale.x,
            layout.numberBaselineOffsetY - 0.022 * number3DLine.group.scale.y,
            TEXT_BG_SHADOW_Z
          );
          numShadowLine.group.scale.set(
            number3DLine.group.scale.x,
            number3DLine.group.scale.y,
            0.01
          );
        }

        applyUnitText(curUnitRaw, layout);
        syncTextBackground();

        let nextExtraY = layout.unitOffsetY - layout.unitH * 0.5 - Math.max(0.05, layout.unitH * 0.22);
        if (ratioMesh) {
          const rH = Math.min(shaftW * 0.88, 4.1) * (88 / 512);
          ratioMesh.position.set(0, nextExtraY - rH * 0.62, 0.014);
          nextExtraY -= rH * 1.18 + 0.05;
        }
        if (cubeMesh) {
          const cH = Math.min(shaftW * 0.84, 3.6) * (128 / 384);
          cubeMesh.position.set(0, nextExtraY - cH * 0.58, 0.016);
        }
      };

      const applyFrontFlagLayout = (aspectRatio: number, hasTransparentCutout: boolean) => {
        curFlagAspect = aspectRatio;
        curTransparentCutout = hasTransparentCutout;
        if (boldPanelData) {
          boldPanelData.flagAspectRatio = aspectRatio;
          boldPanelData.hasTransparentCutout = hasTransparentCutout;
        }
        const wantTransparent = hasTransparentCutout;
        const wantAlphaTest = hasTransparentCutout ? 0.45 : 0;
        if (
          flagPanelMat.transparent !== wantTransparent ||
          flagPanelMat.alphaTest !== wantAlphaTest
        ) {
          flagPanelMat.transparent = wantTransparent;
          flagPanelMat.alphaTest = wantAlphaTest;
          flagPanelMat.needsUpdate = true;
        }
        const nextLayout = computePillarLabelLayout({
          pillarWidth: shaftW,
          pillarDepth: shaftD,
          pillarHeight: targetHeight,
          labelLayout: pillarLabelLayout,
          nameLineCount: curNameLines,
          isFlag: isEntryFlagPanel,
          isLogo: isEntryLogoPanel,
          flagAspectRatio: curFlagAspect,
          roofFlagAspectRatio:
            pillarRecords[idx]?.realFlagMeta?.aspectRatio ?? DEFAULT_FLAG_ASPECT_RATIO,
          logoCardAspect: entryLogoCardAspect,
          flagSizeScale,
          rankSizeScale: rankStyleCfg.sizeScale,
          dynamicMoneyScale: config.dynamicMoneyScaleUnits,
          hasExtraRatioBadge,
          hasCubeBadge,
          maxNeighborWidthSpan,
          uncappedRoofFlag: heightPlan.mode === 'realDataLook',
        });
        applyLayoutPositions(nextLayout);
      };

      // Clamp live label scale inside rising/short pillars so labels never cross the floor (y = 0)
      const labelStaticBottomAbs = Math.max(
        0.5,
        Math.abs(boldPanel.panelBottomOffset) +
          (hasExtraRatioBadge ? 0.55 : 0) +
          (hasCubeBadge ? 0.65 : 0) +
          0.08
      );
      let lastAppliedLiveScale = -1;
      const applyLabelVerticalLayout = (curH: number) => {
        const safeAvail = Math.max(0.05, curH - 0.08);
        const fitS = clamp(safeAvail / labelStaticBottomAbs, 0.05, 1.0);
        if (Math.abs(fitS - lastAppliedLiveScale) > 0.005) {
          lastAppliedLiveScale = fitS;
          labelMountGroup.scale.set(fitS, fitS, 1);
          labelMountGroup.visible = true;
        }
      };

      applyLayoutPositions(boldPanel);
      applyLabelVerticalLayout(targetHeight);

      boldPanelData = {
        panel: boldPanel,
        labelMountGroup,
        name3DLine1,
        name3DLine2,
        applyNameText,
        unit3DLine: boldUnit3DLine,
        numShadowLine,
        applyUnitText,
        syncTextBackground,
        flagPanelMesh,
        flagShadowMesh,
        backPlateMesh,
        numberMaxW: boldPanel.numberMaxW,
        isEntryFlagPanel,
        flagAspectRatio: curFlagAspect,
        hasTransparentCutout: curTransparentCutout,
        nameLineCount: curNameLines,
        applyFrontFlagLayout,
        applyLabelVerticalLayout,
      };
      disposables.push(
        headerTex,
        flagPanelMat
      );
    } else {
      const headVisualGroup = new THREE.Group();
      headVisualGroup.scale.setScalar(headScale);
      headVisualGroup.position.set(0, 0, shaftD / 2);
      displayHeadGroup.add(headVisualGroup);

      headerCanvas.width = 560;
      headerCanvas.height = 656;
      updateHeaderCanvas(headerCanvas, entry, config, initialDispVal, imageCache);
      headerTex = new THREE.CanvasTexture(headerCanvas);
      headerTex.colorSpace = THREE.SRGBColorSpace;
      headerTex.anisotropy = maxAniso;
      const headerGeo = new THREE.PlaneGeometry(headerW, headerH);
      const headerMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#d2dae6'),
        map: headerTex,
        emissiveMap: headerTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.24,
        roughness: 0.72,
        metalness: 0.0,
        envMapIntensity: 0.06,
        transparent: true,
        depthWrite: false,
      });
      headerMatRef = headerMat;
      const headerMesh = new THREE.Mesh(headerGeo, headerMat);
      headerMesh.position.set(0, -0.06 - headerH * 0.5, 0.014);
      headerMesh.receiveShadow = false;
      headerMesh.renderOrder = 2;
      markCrispOverlaySubtree(headerMesh);
      const bezelScale = headerW / 3.36;
      const bezelScaleX = bezelScale * (544 / 540); // Match full-width portrait frame (544px) with zero side strips
      const portraitBezelMesh = new THREE.Mesh(portraitBezelGeo, bezelMat);
      portraitBezelMesh.scale.set(bezelScaleX, bezelScale, 1);
      portraitBezelMesh.position.set(0, -0.06 - headerH * (272 / 656), 0.004);
      portraitBezelMesh.castShadow = true;
      const bezelBackMesh = new THREE.Mesh(bezelBackingGeo, bezelBackingMat);
      bezelBackMesh.scale.set(bezelScaleX, bezelScale, 1);
      bezelBackMesh.position.set(0, -0.06 - headerH * (272 / 656), 0.008);
      const bezelGlassMesh = new THREE.Mesh(bezelBackingGeo, bezelGlassMat);
      bezelGlassMesh.scale.set(bezelScaleX, bezelScale, 1);
      bezelGlassMesh.position.set(0, -0.06 - headerH * (272 / 656), 0.024);
      bezelGlassMesh.renderOrder = 3;
      markCrispOverlaySubtree(bezelGlassMesh);
      headVisualGroup.add(bezelBackMesh, portraitBezelMesh, headerMesh, bezelGlassMesh);
      disposables.push(headerTex, headerGeo, headerMat);

      // 4b. Grounded 2-Tier Rooftop Plinth + Extruded 3D Value & Unit Sitting Atop the Pillar
      const roofDeckY = isCashTheme ? 0.105 : 0.145;
      const plinthZ = shaftD * 0.395;
      const numPlinthW = Math.min(shaftW * 0.88, 4.25 * Math.max(1, dims.widthScale * 0.72));
      const step1Geo = new RoundedBoxGeometry(numPlinthW, 0.22, 0.36, 2, 0.024);
      const step2Geo = new RoundedBoxGeometry(numPlinthW * 0.94, 0.68, 0.36, 2, 0.024);
      const accentBarGeo = new THREE.BoxGeometry(numPlinthW * 0.92, 0.04, 0.375);
      disposables.push(step1Geo, step2Geo, accentBarGeo);

      const step1Mesh = new THREE.Mesh(step1Geo, numPedestalBaseMat);
      step1Mesh.position.set(0, roofDeckY + 0.11, plinthZ + 0.14);
      step1Mesh.castShadow = true;
      step1Mesh.receiveShadow = true;

      const step2Mesh = new THREE.Mesh(step2Geo, numPedestalBaseMat);
      step2Mesh.position.set(0, roofDeckY + 0.34, plinthZ - 0.16);
      step2Mesh.castShadow = true;
      step2Mesh.receiveShadow = true;

      const accentBarMesh = new THREE.Mesh(accentBarGeo, numPedestalAccentMat);
      accentBarMesh.position.set(0, roofDeckY + 0.66, plinthZ - 0.16);
      displayHeadGroup.add(step1Mesh, step2Mesh, accentBarMesh);

      const unitText = splitDisplayUnitSuffix(config.unitSuffix).unitLine;
      const localUnitCapMat = registerClippableMat(unitCapMat);
      const localNumSideMat = registerClippableMat(numSideMat);
      const localNumCapMat = registerClippableMat(numCapMat);
      unit3DLine = createPooledText3DLine(glyphCache, [localUnitCapMat, localNumSideMat], 16, 0.4);
      unit3DLine.group.position.set(0, roofDeckY + 0.23, plinthZ + 0.14);
      if (unitText.length > 0) {
        unit3DLine.setText(unitText, numPlinthW * 0.86, 0.065);
      }
      markCrispOverlaySubtree(unit3DLine.group);
      displayHeadGroup.add(unit3DLine.group);

      number3DLine = createPooledText3DLine(glyphCache, [localNumCapMat, localNumSideMat], 14, 1.12);
      number3DLine.group.position.set(0, roofDeckY + 0.7, plinthZ - 0.16);
      displayHeadGroup.add(number3DLine.group);

      let nextLegacyExtraY = -0.06 - headerH * headScale;
      if (heightPlan.showRatioLabels && heightPlan.ratioLabels[idx]) {
        const ratioCanvas = document.createElement('canvas');
        ratioCanvas.width = 512;
        ratioCanvas.height = 88;
        updateRatioBadgeCanvas(ratioCanvas, heightPlan.ratioLabels[idx]);
        const ratioTex = new THREE.CanvasTexture(ratioCanvas);
        ratioTex.colorSpace = THREE.SRGBColorSpace;
        ratioTex.anisotropy = maxAniso;
        const rW = Math.min(shaftW * 0.86, 3.8);
        const rH = rW * (88 / 512);
        const ratioGeo = new THREE.PlaneGeometry(rW, rH);
        const ratioMat = new THREE.MeshBasicMaterial({
          map: ratioTex,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        });
        const ratioMesh = new THREE.Mesh(ratioGeo, ratioMat);
        ratioMesh.position.set(0, nextLegacyExtraY - rH * 0.65, shaftD * 0.5 + 0.045);
        ratioMesh.renderOrder = 3;
        markCrispOverlaySubtree(ratioMesh);
        displayHeadGroup.add(ratioMesh);
        disposables.push(ratioTex, ratioGeo, ratioMat);
        nextLegacyExtraY -= rH * 1.18 + 0.06;
      }

      if (heightPlan.showCubeCountBadge && heightPlan.cubeCountLabels[idx]) {
        const cubeTex = createUnitTagTexture(
          heightPlan.cubeCountLabels[idx],
          '#e0f2fe',
          'rgba(56, 189, 248, 0.88)',
          maxAniso
        );
        const cW = Math.min(shaftW * 0.84, 3.4);
        const cH = cW * (128 / 384);
        const cubeGeo = new THREE.PlaneGeometry(cW, cH);
        const cubeMat = new THREE.MeshBasicMaterial({
          map: cubeTex,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        });
        const cubeMesh = new THREE.Mesh(cubeGeo, cubeMat);
        cubeMesh.position.set(0, nextLegacyExtraY - cH * 0.6, shaftD * 0.5 + 0.048);
        cubeMesh.renderOrder = 3;
        markCrispOverlaySubtree(cubeMesh);
        displayHeadGroup.add(cubeMesh);
        disposables.push(cubeTex, cubeGeo, cubeMat);
      }
    }

    // Gold step line across each pillar at the previous pillar's height + "+delta" tag
    const prevTargetHeight = idx >= 1 ? itemDims[idx - 1].height : 0;
    let stepLineGroup: THREE.Group | null = null;
    if (heightPlan.showStepLine && idx >= 1 && targetHeight > prevTargetHeight + 0.08) {
      stepLineGroup = new THREE.Group();
      stepLineGroup.position.set(0, prevTargetHeight, 0);
      const lineThick = 0.11;
      const bandGeo = new THREE.BoxGeometry(shaftW + 0.16, lineThick, shaftD + 0.16);
      const bandMat = new THREE.MeshBasicMaterial({
        color: '#facc15',
        toneMapped: false,
      });
      const bandMesh = new THREE.Mesh(bandGeo, bandMat);
      stepLineGroup.add(bandMesh);
      disposables.push(bandGeo, bandMat);

      const deltaText = heightPlan.stepDeltaLabels[idx];
      if (deltaText) {
        const tagTex = createUnitTagTexture(
          deltaText,
          '#facc15',
          'rgba(250, 204, 21, 0.92)',
          maxAniso
        );
        const tagW = Math.min(shaftW * 0.72, 2.55);
        const tagH = tagW * (128 / 384);
        const tagGeo = new THREE.PlaneGeometry(tagW, tagH);
        const tagMat = new THREE.MeshBasicMaterial({
          map: tagTex,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        });
        const tagMesh = new THREE.Mesh(tagGeo, tagMat);
        tagMesh.position.set(0, lineThick * 0.5 + tagH * 0.55, shaftD * 0.5 + 0.11);
        tagMesh.renderOrder = 4;
        markCrispOverlaySubtree(tagMesh);
        stepLineGroup.add(tagMesh);
        disposables.push(tagTex, tagGeo, tagMat);
      }

      bodyGroup.add(stepLineGroup);
    }

    // Broken pillar zigzag break mark when capped by Max height cap
    if (heightPlan.isCapped[idx] && heightPlan.brokenPillarCap) {
      const zShape = new THREE.Shape();
      const teeth = 5;
      const halfSpan = shaftW * 0.51;
      const toothStep = (halfSpan * 2) / (teeth * 2);
      zShape.moveTo(-halfSpan, 0.18);
      for (let k = 0; k <= teeth * 2; k++) {
        const xPt = -halfSpan + k * toothStep;
        const yPt = k % 2 === 0 ? 0.14 : -0.14;
        zShape.lineTo(xPt, yPt);
      }
      zShape.lineTo(halfSpan, 0.18);
      for (let k = teeth * 2; k >= 0; k--) {
        const xPt = -halfSpan + k * toothStep;
        const yPt = (k % 2 === 0 ? 0.14 : -0.14) - 0.16;
        zShape.lineTo(xPt, yPt);
      }
      zShape.closePath();

      const zigGeo = new THREE.ExtrudeGeometry(zShape, {
        depth: shaftD * 1.03,
        bevelEnabled: false,
      });
      zigGeo.translate(0, 0, -shaftD * 0.515);
      const zigMat = new THREE.MeshStandardMaterial({
        color: '#09090b',
        roughness: 0.7,
        metalness: 0.15,
      });
      const zigEdgeGeo = new THREE.EdgesGeometry(zigGeo, 25);
      const zigEdgeMat = new THREE.LineBasicMaterial({ color: '#facc15' });
      const zigMesh = new THREE.Mesh(zigGeo, zigMat);
      zigMesh.position.set(0, -0.34, 0);
      zigMesh.add(new THREE.LineSegments(zigEdgeGeo, zigEdgeMat));
      topAssembly.add(zigMesh);
      disposables.push(zigGeo, zigMat, zigEdgeGeo, zigEdgeMat);
    }

    const pUrl = entry.imageUrl;
    if (pUrl) {
      const cachedPImg = imageCache.get(pUrl);
      if (!(cachedPImg && cachedPImg.complete && cachedPImg.naturalWidth > 0)) {
        const pImg = cachedPImg ?? new Image();
        if (!cachedPImg) {
          pImg.crossOrigin = 'anonymous';
          pImg.src = pUrl;
          imageCache.set(pUrl, pImg);
        }
        pImg.addEventListener(
          'load',
          () => {
            if (disposedEngine) return;
            portraitState.dirty = true;
            const recRef = pillarRecords[idx];
            if (recRef) {
              recRef.portraitDirty = true;
              sceneVisualDirtyVersion++;
            }
          },
          { once: true }
        );
      }
    }

    // 5. Proportional Rooftop Flagpole Mount + Verlet Cloth Physics or Flat Banner
    const poleX = isBoldTiles
      ? poleSide * (shaftW * 0.5 - 0.24)
      : poleSide * (shaftW * 0.5 - 0.12);
    const poleZ = shaftD * 0.08;
    const poleScale = 1.0;
    const poleBaseY = isBoldTiles ? 0.0 : 0.04;
    const basePoleRadius = isBoldTiles ? 0.07 : 0.076;
    const computePoleRadiusScale = (flagH: number) =>
      Math.max(0.04, 0.04 * flagH) / basePoleRadius;
    const clothW = boldPanel ? boldPanel.poleFlagW : computeRooftopFlagWidth(shaftW, flagSizeScale);
    const clothH = boldPanel ? boldPanel.poleFlagH : clothW / Math.max(5 / 3, MIN_ROOF_FLAG_ASPECT_RATIO);
    let poleRadiusScale = computePoleRadiusScale(clothH);
    let actualPoleH = boldPanel
      ? boldPanel.poleH
      : computeRooftopFlagPoleHeight(shaftW, clothH, flagSizeScale);
    let rankMinLocalY = 0;

    const poleFlange = new THREE.Mesh(poleFlangeGeo, poleMat);
    const flangeBase = poleScale * poleRadiusScale * (isBoldTiles ? 0.92 : 1.08);
    poleFlange.scale.set(flangeBase, poleScale * Math.min(3.5, poleRadiusScale), flangeBase);
    poleFlange.position.set(poleX, isBoldTiles ? 0.02 : 0.105, poleZ);
    displayHeadGroup.add(poleFlange);

    const poleGroup = new THREE.Group();
    poleGroup.position.set(poleX, poleBaseY, poleZ);
    poleGroup.scale.setScalar(poleScale);
    displayHeadGroup.add(poleGroup);

    const poleSocket = new THREE.Mesh(poleSocketGeo, bezelMat);
    poleSocket.scale.set(1.22 * poleRadiusScale, Math.min(3.5, poleRadiusScale), 1.22 * poleRadiusScale);
    poleSocket.position.y = 0.06 * Math.min(3.5, poleRadiusScale);
    const poleMesh = new THREE.Mesh(poleGeo, poleMat);
    poleMesh.scale.set(poleRadiusScale, actualPoleH, poleRadiusScale);
    poleMesh.position.y = actualPoleH * 0.5;
    poleMesh.castShadow = activeTier !== 'low';
    const finialMesh = new THREE.Mesh(finialGeo, finialMat);
    finialMesh.scale.setScalar(poleRadiusScale);
    finialMesh.position.y = actualPoleH + 0.02 * poleRadiusScale;
    finialMesh.castShadow = activeTier !== 'low';
    poleGroup.add(poleSocket, poleMesh, finialMesh);

    const applyPoleDimensions = (flagH: number, poleH: number) => {
      poleRadiusScale = computePoleRadiusScale(flagH);
      const nextFlangeBase = poleScale * poleRadiusScale * (isBoldTiles ? 0.92 : 1.08);
      poleFlange.scale.set(nextFlangeBase, poleScale * Math.min(3.5, poleRadiusScale), nextFlangeBase);
      poleSocket.scale.set(1.22 * poleRadiusScale, Math.min(3.5, poleRadiusScale), 1.22 * poleRadiusScale);
      poleSocket.position.y = 0.06 * Math.min(3.5, poleRadiusScale);
      poleMesh.scale.set(poleRadiusScale, poleH, poleRadiusScale);
      poleMesh.position.y = poleH * 0.5;
      finialMesh.scale.setScalar(poleRadiusScale);
      finialMesh.position.y = poleH + 0.02 * poleRadiusScale;
    };

    const flagUrl = getFlagAssetUrl(entry.country);
    const isWavingFlag = flagStyle === 'wavingCloth';
    let clothSim: ClothSim | null = null;
    let flagGeo: THREE.BufferGeometry;
    let flagMesh: THREE.Mesh;
    let flagMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;

    const acquireRoofFlagGeo = (width: number, height: number) =>
      acquirePooledGeo(`flatFlag_${width.toFixed(3)}_${height.toFixed(3)}`, () => {
        const geo = new THREE.PlaneGeometry(width, height, 1, 1);
        geo.translate(width * 0.5, 0, 0);
        return geo;
      });

    const fitRoofFlagForMeta = (meta: { aspectRatio: number; hasTransparentCutout: boolean }) => {
      const roofAspect = resolveRooftopFlagAspectRatio(
        meta.aspectRatio,
        meta.hasTransparentCutout
      );
      const targetMaxH = meta.hasTransparentCutout
        ? clothW / 0.72
        : Math.max(clothH, clothW);
      const fitted = computeFlagPanelDimensions(
        clothW,
        targetMaxH,
        roofAspect,
        false
      );
      const poleHForFlag = computeRooftopFlagPoleHeight(shaftW, fitted.height, flagSizeScale);
      return { fitted, poleHForFlag };
    };

    const flagClothUniforms = {
      uClothRepeat: { value: new THREE.Vector2(1, 1) },
      uClothOffset: {
        value: new THREE.Vector2(
          (((idx * 0.61803398875) % 1) + 1) % 1,
          (((idx * 0.38196601125) % 1) + 1) % 1
        ),
      },
    };

    let computeRooftopHeightRef: ((poleH: number, flagH: number) => number) | null = null;
    let lastRoofFlagH = clothH;
    const applyRoofFlagLayout = (meta: { aspectRatio: number; hasTransparentCutout: boolean }) => {
      const { fitted, poleHForFlag } = fitRoofFlagForMeta(meta);
      actualPoleH = poleHForFlag;
      lastRoofFlagH = fitted.height;
      applyPoleDimensions(fitted.height, poleHForFlag);
      const recRef = pillarRecords[idx];
      if (recRef) {
        recRef.actualPoleH = poleHForFlag;
        if (computeRooftopHeightRef) {
          recRef.rooftopHeight = computeRooftopHeightRef(poleHForFlag, fitted.height);
        }
      }
      if (clothSim) {
        resizeFlagClothSim(clothSim, fitted.width, fitted.height);
      } else if (flagMesh) {
        flagMesh.geometry = acquireRoofFlagGeo(fitted.width, fitted.height);
      }
      flagClothUniforms.uClothRepeat.value.set(
        Math.max(0.5, fitted.width / FLAG_CLOTH_TILE_WORLD),
        Math.max(0.5, fitted.height / FLAG_CLOTH_TILE_WORLD)
      );
      if (flagMesh) {
        flagMesh.position.set(0, poleHForFlag - fitted.height * 0.5, 0);
      }
      if (flagMat) {
        const wantAlpha = meta.hasTransparentCutout ? 0.45 : 0;
        if (flagMat.transparent !== meta.hasTransparentCutout || flagMat.alphaTest !== wantAlpha) {
          flagMat.transparent = meta.hasTransparentCutout;
          flagMat.alphaTest = wantAlpha;
          flagMat.needsUpdate = true;
        }
      }
    };

    const flagPoolEntry = acquirePooledFlagTexture(entry.country, flagUrl, (meta) => {
      const recRef = pillarRecords[idx];
      if (recRef) {
        recRef.realFlagMeta = meta;
        if (!(recRef.entry.isMysteryReveal && recRef.mysteryMaskedState)) {
          applyRoofFlagLayout(meta);
        }
      } else {
        applyRoofFlagLayout(meta);
      }
    });
    const flagTex = flagPoolEntry.tex;
    const initialFit = fitRoofFlagForMeta({
      aspectRatio: flagPoolEntry.aspectRatio,
      hasTransparentCutout: flagPoolEntry.hasTransparentCutout,
    });
    const initialRoofFitted = initialFit.fitted;
    lastRoofFlagH = initialRoofFitted.height;
    actualPoleH = initialFit.poleHForFlag;
    applyPoleDimensions(initialRoofFitted.height, actualPoleH);

    if (isWavingFlag) {
      clothSim = createFlagClothSim(
        initialRoofFitted.width,
        initialRoofFitted.height,
        activeTier === 'low' ? 10 : activeTier === 'medium' ? 16 : 24,
        activeTier === 'low' ? 6 : activeTier === 'medium' ? 9 : 13,
        idx * 1.17
      );
      flagGeo = clothSim.geometry;
      disposables.push(flagGeo);
    } else {
      flagGeo = acquireRoofFlagGeo(initialRoofFitted.width, initialRoofFitted.height);
    }

    flagClothUniforms.uClothRepeat.value.set(
      Math.max(0.5, initialRoofFitted.width / FLAG_CLOTH_TILE_WORLD),
      Math.max(0.5, initialRoofFitted.height / FLAG_CLOTH_TILE_WORLD)
    );
    flagMat =
      activeTier === 'low'
        ? new THREE.MeshStandardMaterial({
            color: new THREE.Color('#ffffff'),
            map: flagTex,
            emissive: new THREE.Color('#000000'),
            emissiveIntensity: 0,
            roughness: 0.92,
            metalness: 0.0,
            envMapIntensity: 0.0,
            fog: false,
            transparent: flagPoolEntry.hasTransparentCutout,
            alphaTest: flagPoolEntry.hasTransparentCutout ? 0.45 : 0,
            side: THREE.DoubleSide,
            vertexColors: isWavingFlag,
          })
        : new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#ffffff'),
            map: flagTex,
            emissive: new THREE.Color('#000000'),
            emissiveIntensity: 0,
            roughness: 0.92,
            metalness: 0.0,
            specularIntensity: 0.06,
            envMapIntensity: 0.0,
            sheen: 0.22,
            sheenRoughness: 0.85,
            sheenColor: new THREE.Color('#f4f2ec'),
            fog: false,
            transparent: flagPoolEntry.hasTransparentCutout,
            alphaTest: flagPoolEntry.hasTransparentCutout ? 0.45 : 0,
            side: THREE.DoubleSide,
            vertexColors: isWavingFlag,
          });
    flagMat.customProgramCacheKey = () => 'rooftop_flag_cloth_v1';
    flagMat.onBeforeCompile = (shader) => {
      shader.uniforms.uClothRepeat = flagClothUniforms.uClothRepeat;
      shader.uniforms.uClothOffset = flagClothUniforms.uClothOffset;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec2 uClothRepeat;
          uniform vec2 uClothOffset;`
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
          #ifdef USE_NORMALMAP
            vNormalMapUv = uv * uClothRepeat + uClothOffset;
          #endif
          #ifdef USE_ROUGHNESSMAP
            vRoughnessMapUv = uv * uClothRepeat + uClothOffset;
          #endif
          #ifdef USE_AOMAP
            vAoMapUv = uv * uClothRepeat + uClothOffset;
          #endif`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          #ifdef USE_AOMAP
            float _clothWeaveAo = texture2D(aoMap, vAoMapUv).r;
            diffuseColor.rgb *= clamp(0.88 + 0.17 * _clothWeaveAo, 0.86, 1.04);
          #endif`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          #ifdef USE_ROUGHNESSMAP
            roughnessFactor = clamp(mix(0.84, 0.98, texelRoughness.g), 0.84, 0.98);
          #else
            roughnessFactor = 0.92;
          #endif`
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          #if ( NUM_DIR_LIGHTS > 0 )
            vec3 _clothV = normalize(geometryViewDir);
            vec3 _clothL = normalize(directionalLights[0].direction);
            float _clothBack = pow(clamp(dot(_clothV, -_clothL), 0.0, 1.0), 2.5);
            float _clothBehind = smoothstep(-0.12, 0.35, -dot(normal, _clothL));
            float _clothThin = 1.0;
            #ifdef USE_AOMAP
              _clothThin = mix(0.68, 1.12, texture2D(aoMap, vAoMapUv).r);
            #endif
            reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * (_clothBack * _clothBehind * 0.24 * _clothThin * RECIPROCAL_PI);
          #endif`
        );
    };
    flagClothMats.push(flagMat);
    applyFlagClothMapsToMat(flagMat, latestFlagClothMaps);
    const baseFlagEmissive = flagMat.emissiveIntensity;
    flagMat.shadowSide = THREE.DoubleSide;
    flagMesh = new THREE.Mesh(flagGeo, flagMat);
    flagMesh.position.set(
      0,
      actualPoleH - initialRoofFitted.height * 0.5,
      0
    );
    // Point flag inward over its own pillar roof without inverting scale (keeps vertex normals & DoubleSide sunlit lighting intact across all projects)
    const flipInward = isBoldTiles ? poleSide > 0 : poleSide < 0;
    flagMesh.rotation.y = flipInward ? Math.PI : 0;
    flagMesh.castShadow = activeTier !== 'low';
    flagMesh.receiveShadow = !isBoldTiles && activeTier !== 'low';
    topAssembly.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj !== flagMesh) {
        obj.receiveShadow = true;
      }
    });
    flagMesh.layers.set(0);
    poleGroup.add(flagMesh);
    disposables.push(flagMat);

    // 6. 3D Golden Trophies atop Pedestal
    if (!isBoldTiles && (config.theme === 'trophy' || (entry.trophyCount ?? 0) > 0)) {
      const count = clamp(Math.round(entry.trophyCount ?? 1), 1, 5);
      const spacing = count > 3 ? 0.54 : 0.68;
      const startX = -((count - 1) * spacing) / 2 - 0.12;
      const trophyScale = count > 3 ? 0.85 : 1.05;
      for (let ti = 0; ti < count; ti++) {
        const cupGroup = buildGoldenTrophyMesh();
        cupGroup.scale.setScalar(trophyScale);
        cupGroup.position.set(startX + ti * spacing, 0.16, -Math.min(0.68, shaftD * 0.2));
        topAssembly.add(cupGroup);
      }
    }

    // 7. Extruded 3D Rank Number ("#12") sitting upright ON the pillar top face (left-front corner, facing front)
    const displayRank = displayRanks[idx];
    const hasRankBadge = displayRank !== null;
    const rankNum = displayRank ?? config.items.length - idx;
    const rankPal = resolvePillarRankPalette({
      rankNum,
      pillarColor: tileHex,
      skyMidHex: skyCfg.mid,
      skyBrightnessFactor: skyCfg.brightnessFactor,
      settings: rankStyleCfg,
    });
    const rankContrast = deriveContrastingPillarTextColor(tileHex, textStyleCfg.style);
    const usePillarRankColors =
      textStyleCfg.matchPillarColor || textStyleCfg.style === 'engraved';
    const rankEffFaceColor = textStyleCfg.hasCustomRankColor
      ? textStyleCfg.rankColor
      : isPremiumText
        ? usePillarRankColors
          ? rankContrast.fillHex
          : textStyleCfg.rankColor
        : textStyleCfg.matchPillarColor
          ? rankContrast.fillHex
          : rankPal.faceColor;
    const rankEffEdgeColor = textStyleCfg.hasCustomOutlineColor
      ? textStyleCfg.outlineColor
      : isPremiumText
        ? usePillarRankColors
          ? rankContrast.edgeHex
          : textStyleCfg.outlineColor
        : rankPal.outlineColor;
    const premRankRole = isPremiumText
      ? buildTextRoleMaterials(
          'rank',
          rankEffFaceColor,
          rankEffEdgeColor,
          rankContrast.innerRimHex,
          activeFrontMat
        )
      : null;
    const rankFaceMat = premRankRole
      ? (premRankRole.faceMat as THREE.MeshPhysicalMaterial)
      : new THREE.MeshPhysicalMaterial({
          color: rankEffFaceColor,
          emissive: new THREE.Color(rankPal.emissiveColor),
          emissiveIntensity: rankPal.emissiveIntensity,
          metalness: rankPal.metalness,
          roughness: rankPal.roughness,
          clearcoat: rankNum <= 3 ? 0.84 : 0.68,
          clearcoatRoughness: 0.12,
          envMapIntensity: rankEnvBoost,
        });
    const rankSideMat = premRankRole
      ? (premRankRole.sideMat as THREE.MeshStandardMaterial)
      : new THREE.MeshStandardMaterial({
          color: rankPal.sideColor,
          metalness: Math.min(0.62, rankPal.metalness + 0.18),
          roughness: 0.32,
          envMapIntensity: rankEnvBoost * 0.82,
        });
    if (premRankRole) disposables.push(premRankRole.edgeMat);
    disposables.push(rankFaceMat, rankSideMat);

    const rankText = `#${rankNum}`;
    const rankTargetH = rankStyleCfg.sizeFrac * shaftW;
    const rankMaxW = TOP_RANK_NUMBER_MAX_WIDTH_FRAC * shaftW;
    const trendLayout = computeRankTrendLayout(rankText, rankTargetH, rankMaxW, entry.rankTrend, 0.055);
    const actualRankScale = trendLayout.actualRankScale;
    const rankTextFitW = trendLayout.hasTrend ? trendLayout.renderedRankW : rankMaxW;
    const rawRankTotalW = trendLayout.hasTrend
      ? measureText3DWidth(rankText, 0.055) + 0.16 + 0.54
      : measureText3DWidth(rankText, 0.055);
    const showRankOutline = Boolean(
      rankOutlineGlyphCache && (isPremiumText ? effRankOutlineThick >= 0.005 : rankPal.showOutline)
    );
    const topRankPos = computeTopRankNumberPlacement({
      pillarWidth: shaftW,
      pillarDepth: shaftD,
      rawTextWidth: rawRankTotalW,
      sizeFrac: rankStyleCfg.sizeFrac,
      showOutline: showRankOutline,
      faceBevelSize: rankFaceBevel,
      outlineBevelSize: rankOutlineBevel,
      poleX,
      poleZ,
    });
    const rankZScale = topRankPos.extrusionDepth / rankDepth;
    const rankH = actualRankScale;
    const rankPosX = topRankPos.posX;
    const rankPosZ = topRankPos.posZ;
    // Real top surface of pillar body inside topAssembly local space:
    // boldTiles has no capPlate so shaft top is y = 0; non-bold themes have capPlate (h=0.04) centered at 0.08 (cash) / 0.125 (other).
    const pillarTopLocalY = isBoldTiles ? 0 : isCashTheme ? 0.1 : 0.145;

    const rank3DLine = createPooledText3DLine(
      rankGlyphCache,
      [rankFaceMat, rankSideMat],
      6,
      rankTargetH
    );
    rank3DLine.setText(rankText, rankTextFitW, 0.055);
    rank3DLine.group.scale.set(actualRankScale, actualRankScale, rankZScale);
    rank3DLine.group.position.set(trendLayout.rankOffsetX, 0, 0);

    const rankFloatGroup = new THREE.Group();
    rankFloatGroup.position.set(rankPosX, 0, rankPosZ);
    rankFloatGroup.rotation.set(0, 0, 0);
    if (rankOutlineGlyphCache && showRankOutline) {
      const rankOutlineMat = premRankRole
        ? premRankRole.edgeMat
        : new THREE.MeshBasicMaterial({
            color: rankEffEdgeColor,
            toneMapped: false,
          });
      const rankOutlineLine = createPooledText3DLine(
        rankOutlineGlyphCache,
        [rankOutlineMat, rankOutlineMat],
        6,
        rankTargetH
      );
      rankOutlineLine.setText(rankText, rankTextFitW, 0.055);
      rankOutlineLine.group.scale.set(actualRankScale, actualRankScale, rankZScale);
      rankOutlineLine.group.position.set(
        trendLayout.rankOffsetX,
        0,
        -0.008 * shaftW
      );
      markCrispOverlaySubtree(rankOutlineLine.group);

      rankFloatGroup.add(rankOutlineLine.group);
      if (trendLayout.hasTrend && rankTrendGeos && (entry.rankTrend === 'up' || entry.rankTrend === 'down')) {
        const triOutlineGeo =
          entry.rankTrend === 'up' ? rankTrendGeos.upOutline : rankTrendGeos.downOutline;
        if (triOutlineGeo) {
          const triOutlineMesh = new THREE.Mesh(triOutlineGeo, rankOutlineMat);
          triOutlineMesh.scale.set(actualRankScale, actualRankScale, rankZScale);
          triOutlineMesh.position.set(
            trendLayout.triCenterX,
            0.5 * actualRankScale,
            -0.008 * shaftW
          );
          triOutlineMesh.castShadow = false;
          triOutlineMesh.receiveShadow = false;
          markCrispOverlaySubtree(triOutlineMesh);

          rankFloatGroup.add(triOutlineMesh);
        }
      }
      if (!premRankRole) disposables.push(rankOutlineMat);
    }
    rankFloatGroup.add(rank3DLine.group);
    if (
      trendLayout.hasTrend &&
      rankTrendGeos &&
      rankTrendMats &&
      (entry.rankTrend === 'up' || entry.rankTrend === 'down')
    ) {
      const triMesh = new THREE.Mesh(
        entry.rankTrend === 'up' ? rankTrendGeos.up : rankTrendGeos.down,
        entry.rankTrend === 'up' ? rankTrendMats.up : rankTrendMats.down
      );
      triMesh.scale.set(actualRankScale, actualRankScale, rankZScale);
      triMesh.position.set(trendLayout.triCenterX, 0.5 * actualRankScale, 0);
      triMesh.castShadow = true;
      triMesh.receiveShadow = true;
      markCrispOverlaySubtree(triMesh);
      rankFloatGroup.add(triMesh);
    }
    if (rankStyleCfg.glowStrength <= 5 || (rankNum > 3 && rankStyleCfg.glowStrength < 40)) {
      markCrispOverlaySubtree(rank3DLine.group);
    }
    const rankBounds = new THREE.Box3();
    rankFloatGroup.updateMatrixWorld(true);
    const expandVisibleRankMesh = (obj: THREE.Object3D) => {
      if (!obj.visible) return;
      if (obj instanceof THREE.Mesh && obj.geometry) {
        obj.geometry.computeBoundingBox();
        if (obj.geometry.boundingBox) {
          rankBounds.expandByObject(obj);
        }
      }
      for (const child of obj.children) {
        expandVisibleRankMesh(child);
      }
    };
    for (const child of rankFloatGroup.children) {
      expandVisibleRankMesh(child);
    }
    rankMinLocalY = !rankBounds.isEmpty() && Number.isFinite(rankBounds.min.y)
      ? rankBounds.min.y
      : 0;
    const rankBaseY = pillarTopLocalY + 0.01 - rankMinLocalY;
    rankFloatGroup.position.set(rankPosX, rankBaseY, rankPosZ);
    rankFloatGroup.visible = rankStyleCfg.style === 'top3d' && hasRankBadge;
    // Parent directly to topAssembly (not displayHeadGroup) so headLift never floats the rank number off the pillar top.
    topAssembly.add(rankFloatGroup);

    const legacyCardLayout = getCalloutCardLayout(
      hasCallout,
      hasBadge,
      aspect,
      dims.widthScale,
      headScale,
      maxHeaderScaleByWidth,
      flagSizeScale,
      rankStyleCfg.sizeScale
    );
    let mysteryTopGroup: THREE.Group | null = null;
    if (entry.isMysteryReveal) {
      mysteryTopGroup = new THREE.Group();
      mysteryTopGroup.position.set(
        0,
        boldPanel ? boldPanel.rankCenterOffset : legacyCardLayout.rankCenterY,
        isBoldTiles ? shaftD * 0.14 : 0.08
      );
      const qMaxW = shaftW * 0.78;
      const qRawW = measureText3DWidth('?', 0.055);
      const qScale = Math.min(rankH * 1.15, qMaxW / Math.max(0.01, qRawW));
      const qMat = new THREE.MeshPhysicalMaterial({
        color: '#ef4444',
        emissive: new THREE.Color('#dc2626'),
        emissiveIntensity: 0.78,
        metalness: 0.15,
        roughness: 0.25,
        clearcoat: 0.85,
      });
      const qSideMat = new THREE.MeshStandardMaterial({
        color: '#7f1d1d',
        metalness: 0.3,
        roughness: 0.38,
      });
      const qLine = createPooledText3DLine(rankGlyphCache, [qMat, qSideMat], 2, rankH * 1.15);
      qLine.setText('?', qMaxW, 0.055);
      qLine.group.position.set(0, -0.5 * qScale, 0);
      if (rankOutlineGlyphCache) {
        const qOutMat = new THREE.MeshBasicMaterial({ color: '#fde047', toneMapped: false });
        const qOutLine = createPooledText3DLine(rankOutlineGlyphCache, [qOutMat, qOutMat], 2, rankH * 1.15);
        qOutLine.setText('?', qMaxW, 0.055);
        qOutLine.group.position.set(0, -0.5 * qScale, -0.024);
        markCrispOverlaySubtree(qOutLine.group);
        mysteryTopGroup.add(qOutLine.group);
        disposables.push(qOutMat);
      }
      mysteryTopGroup.add(qLine.group);
      disposables.push(qMat, qSideMat);
      displayHeadGroup.add(mysteryTopGroup);
    }

    let scaleBadgeMesh: THREE.Mesh | null = null;
    if (!hasRankBadge && entry.scaleBadge) {
      const sbCanvas = document.createElement('canvas');
      sbCanvas.width = 640;
      sbCanvas.height = 148;
      updateScaleBadgeCanvas(sbCanvas, entry.scaleBadge);
      const sbTex = new THREE.CanvasTexture(sbCanvas);
      sbTex.colorSpace = THREE.SRGBColorSpace;
      sbTex.anisotropy = maxAniso;
      const sbW = Math.min(shaftW * 0.92, 4.35);
      const sbH = sbW * (148 / 640);
      const sbGeo = new THREE.PlaneGeometry(sbW, sbH);
      const sbMat = new THREE.MeshBasicMaterial({
        map: sbTex,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      });
      scaleBadgeMesh = new THREE.Mesh(sbGeo, sbMat);
      scaleBadgeMesh.position.set(0, rankBaseY + rankH * 0.14, isBoldTiles ? shaftD * 0.14 : 0.08);
      scaleBadgeMesh.renderOrder = 3;
      markCrispOverlaySubtree(scaleBadgeMesh);
      displayHeadGroup.add(scaleBadgeMesh);
      disposables.push(sbTex, sbGeo, sbMat);
    }

    const computeRooftopHeight = (poleH: number, flagH: number) => {
      const poleTop = poleBaseY + poleH + Math.max(0.35, flagH * 0.35);
      const rankTop =
        rankStyleCfg.style === 'top3d' && hasRankBadge
          ? rankBaseY + rankH * 1.25 + 0.2
          : mysteryTopGroup || scaleBadgeMesh
            ? rankBaseY + rankH * 1.5
            : 0;
      const legacyRoofTop = isBoldTiles ? 0.15 : 2.5;
      return Math.max(poleTop, rankTop, legacyRoofTop);
    };
    computeRooftopHeightRef = computeRooftopHeight;
    const rooftopHeight = computeRooftopHeight(actualPoleH, lastRoofFlagH);

    const clipShadowCasters: THREE.Mesh[] = [];
    bodyGroup.traverse((obj) => {
      const matObj = obj as { material?: THREE.Material | THREE.Material[] };
      if (matObj.material) {
        if (Array.isArray(matObj.material)) {
          matObj.material = matObj.material.map((m) => (m ? registerClippableMat(m) : m));
        } else {
          matObj.material = registerClippableMat(matObj.material);
        }
      }
      if (obj instanceof THREE.Mesh && obj !== bodyMesh && obj !== flagMesh && obj.castShadow) {
        clipShadowCasters.push(obj);
      }
    });
    if (styleMatSet?.customDepthMaterial) {
      clippableMatSet.add(styleMatSet.customDepthMaterial);
    }
    if (styleMatSet?.customDistanceMaterial) {
      clippableMatSet.add(styleMatSet.customDistanceMaterial);
    }
    const clippableMats = Array.from(clippableMatSet);

    return {
      entry,
      dims,
      placement,
      targetHeight,
      root,
      bodyGroup,
      pShadow,
      pShadowMat,
      pShadowBaseScaleX,
      pShadowBaseScaleZ,
      lastShadowOpacityScale: 1,
      lastShadowVisible: true,
      bodyMesh,
      shaftData,
      labelStackHeight: boldPanel
        ? Math.abs(boldPanel.panelBottomOffset) +
          (hasExtraRatioBadge ? 0.55 : 0) +
          (hasCubeBadge ? 0.65 : 0)
        : headerH * headScale,
      clonedTex,
      clonedNormal,
      clonedRough,
      clonedEmissive,
      clonedSideTex,
      clonedSideNormal,
      clonedSideRough,
      clonedSideEmissive,
      styleMatSet,
      legacyMats,
      flagMat,
      flagMesh,
      realFlagTex: flagTex,
      applyRoofFlagLayout,
      realFlagMeta: {
        aspectRatio: flagPoolEntry.aspectRatio,
        hasTransparentCutout: flagPoolEntry.hasTransparentCutout,
      },
      rooftopHeight,
      clippableMats,
      clipShadowCasters,
      floorClipActive: false,
      sheenMesh: null,
      sheenMat: null,
      sheenWasVisible: false,
      baseFlagEmissive,
      baseFrontEmissiveColor,
      baseFrontEmissiveIntensity,
      highlightEdgeMesh,
      highlightEdgeMat: hlEdgesMat,
      headerMatRef,
      syncStyleHeight: styleAccents?.syncBodyHeight,
      chamferSize,
      topAssembly,
      displayHeadGroup,
      headScale,
      headerH,
      stanchionGroup,
      headerCanvas,
      headerTex,
      headerTexW: headerCanvas.width,
      headerTexH: headerCanvas.height,
      number3DLine,
      unit3DLine,
      boldPanelData,
      clothSim,
      poleGroup,
      basePoleScale: poleScale,
      actualPoleH,
      rankFloatGroup,
      mysteryTopGroup,
      scaleBadgeMesh,
      hasRankBadge,
      rankPosX,
      rankBaseY,
      rankPosZ,
      rankH,
      rankFaceMat,
      rankBaseColor: rankFaceMat.color.clone(),
      rankBaseEmissiveColor: rankFaceMat.emissive.clone(),
      rankPal,
      lastDisplayedVal: initialDispVal,
      lastFormattedVal: '',
      lastUnitLine: '',
      mysteryMaskedState: false,
      portraitDirty: portraitState.dirty,
      stepLineGroup,
      prevTargetHeight,
    };
  });

  // High-tier ref-counted pool & pre-allocated state for nearest-3 geometrically displaced pillar boxes
  const displacedGeoPool = new Map<string, { geo: THREE.BufferGeometry; refCount: number }>();
  const displacedEffDist = new Float32Array(pillarRecords.length);
  const displacedOrder = new Int32Array(pillarRecords.length);
  const displacedActiveFlags = new Uint8Array(pillarRecords.length);
  const displacedNextFlags = new Uint8Array(pillarRecords.length);
  const displacedGeoKeys: string[] = new Array(pillarRecords.length).fill('');
  const acquireDisplacedGeo = (
    key: string,
    w: number,
    h: number,
    d: number,
    tileWorldSpan: number
  ): THREE.BufferGeometry => {
    const existing = displacedGeoPool.get(key);
    if (existing) {
      existing.refCount++;
      return existing.geo;
    }
    const geo = createDisplacedPillarBoxGeometry(w, h, d, tileWorldSpan);
    displacedGeoPool.set(key, { geo, refCount: 1 });
    return geo;
  };
  const releaseDisplacedGeo = (key: string): void => {
    const existing = displacedGeoPool.get(key);
    if (!existing) return;
    existing.refCount--;
    if (existing.refCount <= 0) {
      existing.geo.dispose();
      displacedGeoPool.delete(key);
    }
  };

  if (typeof document !== 'undefined' && 'fonts' in document) {
    document.fonts.ready.then(() => {
      if (disposedEngine) return;
      for (const rec of pillarRecords) {
        rec.portraitDirty = true;
      }
    });
  }

  let activeConfig = config;
  let activeTl = computeTimeline(activeConfig);
  let activeCamSettings = camSettings;

  const baseContactAoOpacity = contactAoMat.opacity;
  const baseBoldNumColor = boldNumCapMat ? boldNumCapMat.color.clone() : null;
  const baseNumEmissive = numCapMat.emissiveIntensity;

  let isPlayingPlayback = false;
  let fastPostPipeline: PostProcessingPipeline | null = null;
  let activeHighlightIdx = -1;
  let activeHighlightWeight = 0;

  const applyResolvedSceneLighting = (
    nextCfg: VideoTemplateConfig,
    resolved: ResolvedSceneLighting
  ) => {
    sceneLighting = resolved;
    SUN_DIR.set(...resolved.sunDir).normalize();
    renderer.toneMappingExposure = resolved.exposure;

    dirLight.color.set(resolved.sunColorHex);
    dirLight.intensity = resolved.sunIntensity;
    dirLight.castShadow = resolved.castShadowsEnabled;
    dirLight.shadow.radius = resolved.shadowRadius;
    dirLight.shadow.bias = resolved.shadowBias;
    dirLight.shadow.normalBias = Math.max(resolved.shadowNormalBias, 0.035);

    shadowFloorMat.color.set(resolved.shadowColorHex);
    shadowFloorMat.opacity = resolved.shadowOpacity;
    shadowFloor.visible =
      !isQuickTest && !cameraOnlyMode && resolved.castShadowsEnabled && resolved.shadowOpacity > 0.001;

    const aoScale = clamp(resolved.shadowOpacity / 0.65, 0, 1.35);
    contactAoMat.opacity = clamp(baseContactAoOpacity * aoScale, 0, 0.92);
    contactAoMat.visible =
      !isQuickTest && !cameraOnlyMode && resolved.castShadowsEnabled && contactAoMat.opacity > 0.005;
    for (const rec of pillarRecords) {
      rec.pShadowMat.opacity = clamp(contactAoMat.opacity * rec.lastShadowOpacityScale, 0, 0.95);
      rec.pShadow.visible = contactAoMat.visible && rec.lastShadowVisible;
    }

    keepSkyOverride = isDarkOrExplicitAtmosphere(nextCfg);
    if (!keepSkyOverride) {
      hemiLight.color.set(resolved.hemiSkyHex);
      hemiLight.groundColor.set(resolved.hemiGroundHex);
      hemiLight.intensity = resolved.hemiIntensity;

      skyFillLight.color.set(resolved.fillColorHex);
      skyFillLight.intensity = resolved.fillIntensity;

      rimLight.color.set(resolved.rimColorHex);
      rimLight.intensity = resolved.rimIntensity;
      rimLight.visible = resolved.rimEnabled;

      skyFogTint.set(resolved.fogColorHex);
      scene.background = skyFogTint.clone();
      const nextFogBounds = computeLinearFogBounds(
        45,
        resolved.fogDensity,
        false
      );
      scene.fog = resolved.fogEnabled
        ? new THREE.Fog(skyFogTint.clone(), nextFogBounds.near, nextFogBounds.far)
        : null;

      cinematicEnv.updateAtmosphere({
        sunDir: SUN_DIR,
        zenithHex: resolved.skyZenithHex,
        midHex: resolved.skyMidHex,
        horizonHex: resolved.skyHorizonHex,
        cloudLitHex: resolved.cloudLitHex,
        cloudShadeHex: resolved.cloudShadeHex,
        sunColorHex: resolved.sunColorHex,
        cloudAmountPct: nextCfg.cloudAmount ?? resolved.preset.cloudAmountPct,
        stormIntensity: resolved.preset.stormIntensity,
      });

      if (floorReflUniforms?.uHorizonColor?.value instanceof THREE.Color) {
        applyFloorHorizonColor(floorReflUniforms.uHorizonColor.value, skyFogTint, false);
      }
      if (floorReflUniforms?.uSunDir?.value instanceof THREE.Vector3) {
        floorReflUniforms.uSunDir.value.copy(SUN_DIR);
      }
      if (floorReflUniforms?.uSunColor?.value instanceof THREE.Color) {
        floorReflUniforms.uSunColor.value.set(resolved.sunColorHex);
      }
      if (floorReflUniforms?.uSunSpecIntensity) {
        floorReflUniforms.uSunSpecIntensity.value =
          resolved.preset.id === 'overcast'
            ? 0.14
            : resolved.preset.id === 'sunset'
              ? 0.82
              : resolved.preset.id === 'midday'
                ? 0.34
                : 0.62;
      }
    } else {
      hemiLight.intensity = resolved.hemiIntensity;
      skyFillLight.intensity = resolved.fillIntensity;
      rimLight.intensity = resolved.rimIntensity;
      rimLight.visible = resolved.rimEnabled;
      cinematicEnv.skyUniforms.uSunDir.value.copy(SUN_DIR);
      const nextDarkFog = computeLinearFogBounds(45, resolved.fogDensity * 0.45, true);
      scene.fog = resolved.fogEnabled
        ? new THREE.Fog(skyFogTint.clone(), nextDarkFog.near, nextDarkFog.far)
        : null;
      if (floorReflUniforms?.uSunDir?.value instanceof THREE.Vector3) {
        floorReflUniforms.uSunDir.value.copy(SUN_DIR);
      }
    }

    const overcastEnvMul = resolved.preset.id === 'overcast' ? 0.82 : 1.0;
    scene.environmentIntensity = effectiveEnvIntensity * overcastEnvMul;

    const flagAmbientComp = 1.0 - resolved.hemiIntensity / 0.85;
    for (let i = 0; i < pillarRecords.length; i++) {
      const rec = pillarRecords[i];
      if (rec.styleMatSet) {
        rec.styleMatSet.setSideDarknessMultiplier(1.0);
      } else if (rec.legacyMats) {
        rec.legacyMats.sideMat.color.copy(rec.legacyMats.baseSideColor);
        if (rec.legacyMats.backMat !== rec.legacyMats.sideMat) {
          rec.legacyMats.backMat.color.copy(rec.legacyMats.baseBackColor);
        }
      }
      const w = i === activeHighlightIdx ? activeHighlightWeight : 0;
      rec.flagMat.envMapIntensity = 0;
      rec.flagMat.emissiveIntensity = 0;
      if (rec.headerMatRef) {
        rec.headerMatRef.emissiveIntensity = clamp(
          0.22 + flagAmbientComp * 0.06 + w * 0.12,
          0.16,
          0.42
        );
      }
    }
    sceneVisualDirtyVersion++;
  };

  const setSceneLighting = (nextConfig: VideoTemplateConfig) => {
    activeConfig = nextConfig;
    const resolved = resolveSceneLighting(nextConfig, activeTier);
    applyResolvedSceneLighting(nextConfig, resolved);
  };

  const setLightingAndEffects = (shadowIntensity?: number, bloomIntensity?: number) => {
    const nextConfig: VideoTemplateConfig = {
      ...activeConfig,
      ...(typeof shadowIntensity === 'number'
        ? {
            shadowIntensity,
            shadowStrength: clamp((shadowIntensity / 100) * 0.65, 0, 1),
          }
        : {}),
      ...(typeof bloomIntensity === 'number' ? { bloomIntensity } : {}),
    };
    setSceneLighting(nextConfig);
  };

  applyResolvedSceneLighting(config, sceneLighting);

  const setPlaybackActive = (playing: boolean) => {
    isPlayingPlayback = playing;
    reflPlayingFlag = playing;
  };

  // Preview-only 3D camera path trajectory overlay (hidden in exports & bloom extraction)
  let showPathOverlay = false;
  const cameraPathOverlayGroup = new THREE.Group();
  cameraPathOverlayGroup.visible = false;
  cameraPathOverlayGroup.userData.skipDofDepth = true;
  markCrispOverlaySubtree(cameraPathOverlayGroup);
  scene.add(cameraPathOverlayGroup);
  const pathOverlayDisposables: Array<{ dispose: () => void }> = [];

  const clearPathOverlayChildren = () => {
    cameraPathOverlayGroup.clear();
    for (const d of pathOverlayDisposables) d.dispose();
    pathOverlayDisposables.length = 0;
  };

  const prepareBloomExtract = (extracting: boolean) => {
    cameraPathOverlayGroup.visible = !extracting && !options?.isExport && showPathOverlay;
    cinematicEnv.skyUniforms.uBloomExtract.value = extracting ? 1.0 : 0.0;
    if (floorReflUniforms?.uBloomExtract) {
      floorReflUniforms.uBloomExtract.value = extracting ? 1.0 : 0.0;
    }
    for (let i = 0; i < pillarRecords.length; i++) {
      const rec = pillarRecords[i];
      if (rec.styleMatSet) {
        rec.styleMatSet.setBloomExtractMode(extracting);
      } else if (rec.legacyMats) {
        const s = extracting ? 0.5 : 1.0;
        rec.legacyMats.frontMat.color.copy(rec.legacyMats.baseFrontColor).multiplyScalar(s);
        rec.legacyMats.sideMat.color.copy(rec.legacyMats.baseSideColor).multiplyScalar(s);
        if (rec.legacyMats.backMat !== rec.legacyMats.sideMat) {
          rec.legacyMats.backMat.color.copy(rec.legacyMats.baseBackColor).multiplyScalar(s);
        }
      }
      if (rec.sheenMesh) {
        if (extracting) {
          rec.sheenWasVisible = rec.sheenMesh.visible;
          rec.sheenMesh.visible = false;
        } else {
          rec.sheenMesh.visible = Boolean(rec.sheenWasVisible);
        }
      }
      if (extracting) {
        rec.rankFaceMat.color.set(rec.rankPal.bloomExtractColor);
        rec.rankFaceMat.emissive.set(rec.rankPal.bloomExtractEmissive);
        rec.rankFaceMat.emissiveIntensity = rec.rankPal.bloomExtractEmissiveIntensity;
      } else {
        rec.rankFaceMat.color.copy(rec.rankBaseColor);
        rec.rankFaceMat.emissive.copy(rec.rankBaseEmissiveColor);
        rec.rankFaceMat.emissiveIntensity = rec.rankPal.emissiveIntensity;
      }
    }
    if (boldNumCapMat && baseBoldNumColor) {
      if (extracting) {
        boldNumCapMat.color.copy(baseBoldNumColor).multiplyScalar(1.22);
      } else {
        boldNumCapMat.color.copy(baseBoldNumColor);
      }
      for (let i = 0; i < boldNumCapMatClones.length; i++) {
        if (extracting) {
          boldNumCapMatClones[i].color.copy(baseBoldNumColor).multiplyScalar(1.22);
        } else {
          boldNumCapMatClones[i].color.copy(baseBoldNumColor);
        }
      }
    }
    const nextNumEmissive = extracting ? Math.max(baseNumEmissive, 0.96) : baseNumEmissive;
    numCapMat.emissiveIntensity = nextNumEmissive;
    for (let i = 0; i < numCapMatClones.length; i++) {
      numCapMatClones[i].emissiveIntensity = nextNumEmissive;
    }
  };

  const postPipeline: PostProcessingPipeline | null =
    presetSpec.postEnabled && !isSoftwareGl
      ? createPostProcessingPipeline(renderer, scene, camera, width, height, effectiveDpr, {
          performancePreset: quality,
        })
      : null;
  if (postPipeline) disposables.push(postPipeline);
  const dofFocusVec = new THREE.Vector3();

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  const targetHeights = pillarRecords.map((rec) => rec.targetHeight);
  const baseValues = pillarRecords.map((rec, i) =>
    i === 0 ? rec.entry.value * 0.45 : Math.min(rec.entry.value, pillarRecords[i - 1].entry.value)
  );
  const widthScales = pillarRecords.map((rec) => rec.dims.widthScale);

  let compiledCameraPath: CompiledCameraPath = getOrBuildCompiledCameraPath(
    activeConfig,
    activeTl,
    targetHeights,
    placements,
    activeConfig.items,
    activeConfig.cameraLayout,
    activeConfig.scaleIntro.enabled,
    aspect,
    widthScales
  );

  const rebuildPathOverlayMesh = (path: CompiledCameraPath) => {
    clearPathOverlayChildren();
    if (options?.isExport || !showPathOverlay || path.samples.length < 2) {
      cameraPathOverlayGroup.visible = false;
      return;
    }
    const maxSpeed = path.samples.reduce((m, s) => Math.max(m, s.speed), 0.1);
    const step = Math.max(1, Math.floor(path.samples.length / 260));
    const positions: number[] = [];
    const colors: number[] = [];
    const colSlow = new THREE.Color('#38bdf8');
    const colMid = new THREE.Color('#facc15');
    const colFast = new THREE.Color('#ef4444');
    const tmpCol = new THREE.Color();

    for (let i = 0; i < path.samples.length; i += step) {
      const s = path.samples[i];
      positions.push(s.pos[0], s.pos[1], s.pos[2]);
      const norm = clamp(s.speed / maxSpeed, 0, 1);
      if (norm < 0.5) {
        tmpCol.copy(colSlow).lerp(colMid, norm * 2);
      } else {
        tmpCol.copy(colMid).lerp(colFast, (norm - 0.5) * 2);
      }
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
    const lastS = path.samples[path.samples.length - 1];
    positions.push(lastS.pos[0], lastS.pos[1], lastS.pos[2]);
    const lastNorm = clamp(lastS.speed / maxSpeed, 0, 1);
    tmpCol.copy(colSlow).lerp(colFast, lastNorm);
    colors.push(tmpCol.r, tmpCol.g, tmpCol.b);

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    lineGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    const lineObj = new THREE.Line(lineGeo, lineMat);
    lineObj.renderOrder = 6;
    markCrispOverlaySubtree(lineObj);
    cameraPathOverlayGroup.add(lineObj);
    pathOverlayDisposables.push(lineGeo, lineMat);

    const knotRadius = activeCamSettings.style === 'manualKeyframes' ? 0.36 : 0.22;
    const knotGeo = new THREE.SphereGeometry(knotRadius, 10, 10);
    const knotMat = new THREE.MeshBasicMaterial({
      color: activeCamSettings.style === 'manualKeyframes' ? '#ef4444' : '#e0f2fe',
      toneMapped: false,
    });
    pathOverlayDisposables.push(knotGeo, knotMat);
    for (const kp of path.keyframePositions) {
      const m = new THREE.Mesh(knotGeo, knotMat);
      m.position.set(kp[0], kp[1], kp[2]);
      m.renderOrder = 6;
      markCrispOverlaySubtree(m);
      cameraPathOverlayGroup.add(m);
    }
    cameraPathOverlayGroup.visible = true;
  };

  let activeCameraControl: CameraControlSettings = { ...DEFAULT_CAMERA_CONTROL };
  const setCameraControl = (ctrl: CameraControlSettings) => {
    activeCameraControl = { ...ctrl };
  };
  const setCameraConfig = (nextConfig: VideoTemplateConfig) => {
    activeConfig = nextConfig;
    activeTl = computeTimeline(nextConfig);
    activeCamSettings = resolveCameraSettings(nextConfig);
    compiledCameraPath = getOrBuildCompiledCameraPath(
      nextConfig,
      activeTl,
      targetHeights,
      placements,
      nextConfig.items,
      nextConfig.cameraLayout,
      nextConfig.scaleIntro.enabled,
      aspect,
      widthScales
    );
    if (showPathOverlay && !options?.isExport) {
      rebuildPathOverlayMesh(compiledCameraPath);
    }
  };
  const setShowCameraPath = (show: boolean) => {
    showPathOverlay = Boolean(show) && !options?.isExport;
    if (showPathOverlay) {
      rebuildPathOverlayMesh(compiledCameraPath);
    } else {
      clearPathOverlayChildren();
      cameraPathOverlayGroup.visible = false;
    }
  };
  const getCompiledCameraPath = () => compiledCameraPath;

  let globalAudioMuted = false;
  const setAudioMuted = (muted: boolean) => {
    globalAudioMuted = muted;
  };

  interface ManagedPillarVideo {
    idx: number;
    url: string;
    video: HTMLVideoElement;
    failed: boolean;
    lastRedrawTime: number;
  }
  const activeVideoPool = new Map<number, ManagedPillarVideo>();
  let lastRenderTime = 0;
  let pausedRedrawRaf = 0;
  const schedulePausedVideoRedraw = () => {
    if (disposedEngine || options?.isExport || isPlayingPlayback || pausedRedrawRaf) return;
    pausedRedrawRaf = requestAnimationFrame(() => {
      pausedRedrawRaf = 0;
      if (!disposedEngine && !isPlayingPlayback) {
        renderAtTime(lastRenderTime, activeCameraControl);
      }
    });
  };
  const releaseVideoEntry = (entry: ManagedPillarVideo) => {
    try {
      entry.video.pause();
      entry.video.removeAttribute('src');
      entry.video.load();
    } catch {
      // Ignore decoder cleanup errors
    }
  };

  const syncActiveVideoPool = (t: number) => {
    const candidates: Array<{ idx: number; dist: number; hasVideo: boolean }> = [];
    for (let i = 0; i < pillarRecords.length; i++) {
      const rec = pillarRecords[i];
      const hasVid = itemHasActiveVideo(rec.entry);
      const dist = camera.position.distanceTo(rec.root.position);
      candidates.push({ idx: i, dist, hasVideo: hasVid && rec.root.visible });
    }
    const activeSet = new Set(selectNearestActiveVideoIndices(candidates, MAX_ACTIVE_PILLAR_VIDEOS));

    for (const [idx, vEntry] of activeVideoPool.entries()) {
      const expectedUrl = pillarRecords[idx]?.entry.videoUrl?.trim() ?? '';
      if (!activeSet.has(idx) || vEntry.url !== expectedUrl) {
        releaseVideoEntry(vEntry);
        activeVideoPool.delete(idx);
        const rec = pillarRecords[idx];
        if (rec) rec.portraitDirty = true;
      }
    }

    for (const idx of activeSet) {
      const rec = pillarRecords[idx];
      const url = rec.entry.videoUrl?.trim() ?? '';
      if (!url || activeVideoPool.has(idx)) continue;
      const video = document.createElement('video');
      if (!url.startsWith('blob:') && !url.startsWith('data:')) {
        video.crossOrigin = 'anonymous';
      }
      video.playsInline = true;
      video.preload = 'auto';
      video.muted = true;
      const managed: ManagedPillarVideo = {
        idx,
        url,
        video,
        failed: false,
        lastRedrawTime: -1,
      };
      video.addEventListener('loadeddata', () => {
        if (!disposedEngine) {
          rec.portraitDirty = true;
          schedulePausedVideoRedraw();
        }
      });
      video.addEventListener('seeked', () => {
        if (!disposedEngine) {
          rec.portraitDirty = true;
          schedulePausedVideoRedraw();
        }
      });
      video.addEventListener('error', () => {
        if (!disposedEngine) {
          managed.failed = true;
          rec.portraitDirty = true;
          schedulePausedVideoRedraw();
        }
      });
      video.src = url;
      video.load();
      activeVideoPool.set(idx, managed);
    }

    for (const idx of activeSet) {
      const vEntry = activeVideoPool.get(idx);
      const rec = pillarRecords[idx];
      if (!vEntry || !rec || vEntry.failed) continue;
      const vid = vEntry.video;
      const safeVideoDuration = (() => {
        if (Number.isFinite(vid.duration) && vid.duration > 0.05) return vid.duration;
        try {
          if (vid.seekable && vid.seekable.length > 0) {
            const end = vid.seekable.end(vid.seekable.length - 1);
            if (Number.isFinite(end) && end > 0.05) return end;
          }
        } catch {
          // Ignore seekable read failures
        }
        return 10;
      })();
      const targetSec = computePillarVideoTargetTime({
        sceneTime: t,
        revealStart: activeTl.slotStarts[idx] ?? activeTl.pillarStart,
        trimStart: rec.entry.videoTrimStart,
        trimEnd: rec.entry.videoTrimEnd,
        videoDuration: safeVideoDuration,
        speed: rec.entry.videoSpeed,
        loop: rec.entry.videoLoop,
        freezeLastFrame: rec.entry.videoFreezeLastFrame,
      });

      const slotStart = activeTl.slotStarts[idx] ?? activeTl.pillarStart;
      const slotEnd = slotStart + (activeTl.slotDurs[idx] ?? 2);
      const isActiveSlot = t >= slotStart && t <= slotEnd;
      const shouldUnmute =
        !options?.isExport &&
        isPlayingPlayback &&
        !globalAudioMuted &&
        isActiveSlot &&
        rec.entry.videoMuted === false;
      vid.muted = !shouldUnmute;
      vid.volume = clamp((rec.entry.videoVolume ?? 80) / 100, 0, 1);

      const rate = clamp(rec.entry.videoSpeed ?? 1, 0.25, 2.5);
      if (Math.abs(vid.playbackRate - rate) > 0.02) {
        vid.playbackRate = rate;
      }

      if (options?.isExport || !isPlayingPlayback) {
        if (!vid.paused) vid.pause();
        if (vid.readyState >= 1 && Math.abs(vid.currentTime - targetSec) > 0.012) {
          try {
            vid.currentTime = targetSec;
          } catch {
            // Ignore seek failure while buffering
          }
        }
      } else {
        if (vid.readyState >= 1 && Math.abs(vid.currentTime - targetSec) > 0.35) {
          try {
            vid.currentTime = targetSec;
          } catch {
            // Ignore seek failure
          }
        }
        if (vid.paused && vid.readyState >= 2) {
          vid.play().catch(() => {});
        }
      }

      if (
        vid.readyState >= 2 &&
        (Math.abs(vid.currentTime - vEntry.lastRedrawTime) > 0.008 || rec.portraitDirty)
      ) {
        vEntry.lastRedrawTime = vid.currentTime;
        rec.portraitDirty = true;
      }
    }
  };

  // Lightweight "Camera only" preview group: simple colored boxes + rank/name labels
  // (no shadows, reflections, bloom, or portrait textures) for smooth review on slow PCs.
  type CameraOnlyBoxRec = {
    mesh: THREE.Mesh;
    label: THREE.Sprite;
  };
  let cameraOnlyGroup: THREE.Group | null = null;
  let cameraOnlyFloor: THREE.Mesh | null = null;
  const cameraOnlyBoxes: CameraOnlyBoxRec[] = [];
  const CAMERA_ONLY_PALETTE = [
    0x3b82f6, 0x10b981, 0xf59e0b, 0xef4444, 0x8b5cf6, 0x06b6d4, 0xf97316, 0xec4899,
  ];

  const ensureCameraOnlyScene = () => {
    if (cameraOnlyGroup) return;
    const grp = new THREE.Group();
    grp.visible = false;
    const floorMat = new THREE.MeshBasicMaterial({ color: 0x1e2430 });
    const floorGeoSimple = new THREE.PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE);
    const simpleFloor = new THREE.Mesh(floorGeoSimple, floorMat);
    simpleFloor.rotation.x = -Math.PI / 2;
    simpleFloor.position.y = 0;
    grp.add(simpleFloor);
    cameraOnlyFloor = simpleFloor;
    disposables.push(floorGeoSimple, floorMat);

    const gridSize = Math.max(FLOOR_SIZE * 0.4, Math.ceil((layoutBounds.maxSpan + 120) / 40) * 40);
    const grid = new THREE.GridHelper(gridSize, Math.max(80, Math.round(gridSize / 16)), 0x3b4861, 0x2a3345);
    grid.position.set(layoutBounds.centerX, 0.02, layoutBounds.centerZ);
    grp.add(grid);
    disposables.push(grid);

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    disposables.push(boxGeo);

    for (let i = 0; i < pillarRecords.length; i++) {
      const rec = pillarRecords[i];
      const rank = config.items.length - i;
      const boost = rec.placement.scaleBoost ?? 1;
      const boxColor = CAMERA_ONLY_PALETTE[i % CAMERA_ONLY_PALETTE.length];
      const boxMat = new THREE.MeshLambertMaterial({ color: boxColor });
      const boxMesh = new THREE.Mesh(boxGeo, boxMat);
      boxMesh.castShadow = false;
      boxMesh.receiveShadow = false;
      boxMesh.scale.set(rec.dims.width * boost, rec.targetHeight * boost, rec.dims.depth * boost);
      boxMesh.position.set(rec.placement.x, rec.targetHeight * boost * 0.5, rec.placement.z);
      boxMesh.rotation.y = rec.placement.rotY;
      grp.add(boxMesh);
      disposables.push(boxMat);

      const lblCanvas = document.createElement('canvas');
      lblCanvas.width = 512;
      lblCanvas.height = 128;
      const lctx = lblCanvas.getContext('2d')!;
      lctx.fillStyle = 'rgba(9, 12, 18, 0.85)';
      lctx.fillRect(0, 0, 512, 128);
      lctx.strokeStyle = 'rgba(255,255,255,0.28)';
      lctx.lineWidth = 4;
      lctx.strokeRect(2, 2, 508, 124);
      lctx.fillStyle = '#fbbf24';
      lctx.font = 'bold 44px system-ui, sans-serif';
      lctx.textAlign = 'center';
      lctx.textBaseline = 'middle';
      const titleText = `#${rank} ${rec.entry.name}`;
      lctx.fillText(titleText.slice(0, 22), 256, 48);
      lctx.fillStyle = '#e2e8f0';
      lctx.font = '600 32px system-ui, sans-serif';
      const valText = `${config.unitPrefix || ''}${Math.round(rec.entry.value).toLocaleString()}${config.unitSuffix || ''}`;
      lctx.fillText(valText.slice(0, 24), 256, 94);

      const lblTex = new THREE.CanvasTexture(lblCanvas);
      lblTex.colorSpace = THREE.SRGBColorSpace;
      const lblMat = new THREE.SpriteMaterial({ map: lblTex, transparent: true, depthTest: false });
      const lblSprite = new THREE.Sprite(lblMat);
      lblSprite.scale.set(rec.dims.width * boost * 1.15, rec.dims.width * boost * 0.29, 1);
      lblSprite.position.set(rec.placement.x, rec.targetHeight * boost + 1.6, rec.placement.z);
      lblSprite.renderOrder = 20;
      grp.add(lblSprite);
      disposables.push(lblTex, lblMat);

      cameraOnlyBoxes.push({ mesh: boxMesh, label: lblSprite });
    }

    scene.add(grp);
    cameraOnlyGroup = grp;
  };

  const setDynamicResolutionScale = (scale: number) => {
    if (options?.isExport) return;
    const clamped = clamp(scale, 0.6, 1.0);
    if (Math.abs(clamped - dynamicResScale) < 0.01) return;
    dynamicResScale = clamped;
    renderer.setPixelRatio(effectiveDpr * dynamicResScale);
    renderer.setSize(width, height, false);
  };

  const setCameraOnlyPreview = (enabled: boolean) => {
    if (options?.isExport) return;
    const next = Boolean(enabled);
    if (next === cameraOnlyMode) return;
    cameraOnlyMode = next;
    if (next) {
      ensureCameraOnlyScene();
      renderer.shadowMap.enabled = false;
      shadowFloor.visible = false;
      floorObject.visible = false;
      if (citySkyline) citySkyline.group.visible = false;
      worldScaleGroup.visible = false;
      if (unitCubeIntro) unitCubeIntro.group.visible = false;
      if (referenceCube) referenceCube.visible = false;
      for (const rec of pillarRecords) rec.root.visible = false;
      if (cameraOnlyGroup) cameraOnlyGroup.visible = true;
    } else {
      if (cameraOnlyGroup) cameraOnlyGroup.visible = false;
      floorObject.visible = true;
      if (citySkyline) citySkyline.group.visible = true;
      renderer.shadowMap.enabled = activeTier !== 'low';
      shadowFloor.visible =
        sceneLighting.castShadowsEnabled && sceneLighting.shadowOpacity > 0.001;
    }
    renderAtTime(lastRenderTime);
  };

  // Lightweight pooled FX sprites & decals for pillar entrances (disabled cleanly in Low preset)
  const fxEnabled = activeTier !== 'low' && !isQuickTest;
  const MAX_ENTRANCE_FX = 10;
  interface EntranceFxSlot {
    group: THREE.Group;
    apertureMesh: THREE.Mesh;
    apertureMat: THREE.MeshBasicMaterial;
    impactRingMesh: THREE.Mesh;
    impactRingMat: THREE.MeshBasicMaterial;
    dustSprites: THREE.Sprite[];
    dustMats: THREE.SpriteMaterial[];
    tileChips: THREE.Mesh[];
    tileChipMats: THREE.MeshStandardMaterial[];
  }
  const entranceFxGroup = new THREE.Group();
  entranceFxGroup.userData.skipDofDepth = true;
  scene.add(entranceFxGroup);
  const entranceFxSlots: EntranceFxSlot[] = [];

  if (fxEnabled) {
    const dustCanvas = document.createElement('canvas');
    dustCanvas.width = 64;
    dustCanvas.height = 64;
    const dCtx = dustCanvas.getContext('2d')!;
    const dg = dCtx.createRadialGradient(32, 32, 2, 32, 32, 31);
    dg.addColorStop(0, 'rgba(241, 236, 224, 0.92)');
    dg.addColorStop(0.42, 'rgba(226, 220, 206, 0.48)');
    dg.addColorStop(1, 'rgba(214, 208, 194, 0.0)');
    dCtx.fillStyle = dg;
    dCtx.fillRect(0, 0, 64, 64);
    const dustTex = new THREE.CanvasTexture(dustCanvas);
    dustTex.colorSpace = THREE.SRGBColorSpace;

    const ringCanvas = document.createElement('canvas');
    ringCanvas.width = 128;
    ringCanvas.height = 128;
    const rCtx = ringCanvas.getContext('2d')!;
    const rg = rCtx.createRadialGradient(64, 64, 26, 64, 64, 62);
    rg.addColorStop(0, 'rgba(245, 240, 230, 0)');
    rg.addColorStop(0.55, 'rgba(238, 232, 218, 0.65)');
    rg.addColorStop(0.85, 'rgba(226, 218, 204, 0.28)');
    rg.addColorStop(1, 'rgba(226, 218, 204, 0)');
    rCtx.fillStyle = rg;
    rCtx.fillRect(0, 0, 128, 128);
    const ringTex = new THREE.CanvasTexture(ringCanvas);
    ringTex.colorSpace = THREE.SRGBColorSpace;

    const apCanvas = document.createElement('canvas');
    apCanvas.width = 128;
    apCanvas.height = 128;
    const aCtx = apCanvas.getContext('2d')!;
    aCtx.clearRect(0, 0, 128, 128);
    aCtx.fillStyle = 'rgba(7, 10, 16, 0.92)';
    aCtx.beginPath();
    aCtx.roundRect(14, 14, 100, 100, 10);
    aCtx.fill();
    aCtx.lineWidth = 4;
    aCtx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
    aCtx.stroke();
    const apTex = new THREE.CanvasTexture(apCanvas);
    apTex.colorSpace = THREE.SRGBColorSpace;

    const sharedPlaneGeo = new THREE.PlaneGeometry(1, 1);
    const sharedChipGeo = new THREE.BoxGeometry(1, 1, 1);
    disposables.push(dustTex, ringTex, apTex, sharedPlaneGeo, sharedChipGeo);

    for (let s = 0; s < MAX_ENTRANCE_FX; s++) {
      const slotGroup = new THREE.Group();
      slotGroup.visible = false;
      entranceFxGroup.add(slotGroup);

      const apertureMat = new THREE.MeshBasicMaterial({
        map: apTex,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const apertureMesh = new THREE.Mesh(sharedPlaneGeo, apertureMat);
      apertureMesh.rotation.x = -Math.PI / 2;
      apertureMesh.position.y = 0.036;
      apertureMesh.renderOrder = 2;
      apertureMesh.visible = false;
      slotGroup.add(apertureMesh);

      const impactRingMat = new THREE.MeshBasicMaterial({
        map: ringTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const impactRingMesh = new THREE.Mesh(sharedPlaneGeo, impactRingMat);
      impactRingMesh.rotation.x = -Math.PI / 2;
      impactRingMesh.position.y = 0.042;
      impactRingMesh.renderOrder = 3;
      impactRingMesh.visible = false;
      slotGroup.add(impactRingMesh);

      const dustSprites: THREE.Sprite[] = [];
      const dustMats: THREE.SpriteMaterial[] = [];
      for (let d = 0; d < 8; d++) {
        const dMat = new THREE.SpriteMaterial({
          map: dustTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const sp = new THREE.Sprite(dMat);
        sp.renderOrder = 4;
        sp.visible = false;
        slotGroup.add(sp);
        dustSprites.push(sp);
        dustMats.push(dMat);
        disposables.push(dMat);
      }

      const tileChips: THREE.Mesh[] = [];
      const tileChipMats: THREE.MeshStandardMaterial[] = [];
      for (let c = 0; c < 4; c++) {
        const cMat = new THREE.MeshStandardMaterial({
          color: '#ffffff',
          roughness: 0.35,
          metalness: 0.1,
        });
        const cm = new THREE.Mesh(sharedChipGeo, cMat);
        cm.castShadow = true;
        cm.visible = false;
        slotGroup.add(cm);
        tileChips.push(cm);
        tileChipMats.push(cMat);
        disposables.push(cMat);
      }

      disposables.push(apertureMat, impactRingMat);
      entranceFxSlots.push({
        group: slotGroup,
        apertureMesh,
        apertureMat,
        impactRingMesh,
        impactRingMat,
        dustSprites,
        dustMats,
        tileChips,
        tileChipMats,
      });
    }
  }

  const resetEntranceFxPool = () => {
    for (const slot of entranceFxSlots) {
      slot.group.visible = false;
      slot.apertureMesh.visible = false;
      slot.impactRingMesh.visible = false;
      for (let d = 0; d < slot.dustSprites.length; d++) slot.dustSprites[d].visible = false;
      for (let c = 0; c < slot.tileChips.length; c++) slot.tileChips[c].visible = false;
    }
  };

  const renderAtTime = (t: number, cameraControl?: CameraControlSettings) => {
    lastRenderTime = t;
    if (cameraControl) {
      activeCameraControl = { ...cameraControl };
    }
    const act = getActAtTime(t, activeTl, activeConfig.scaleIntro.enabled);
    const isPillars = act === 'pillars';
    const isOverview =
      act === 'overview' ||
      (activeCameraControl.mode === 'manual' && activeCameraControl.targetIndex === -1);
    const isOutro = act === 'outro';

    const entranceSettings = resolvePillarEntranceSettings(activeConfig);
    const entranceTriggerTimes = computeAllPillarTriggerTimes(activeTl.slotStarts, entranceSettings);
    const resolvedEntryRanks = pillarRecords.map(
      (_, idx) => displayRanks[idx] ?? pillarRecords.length - idx
    );

    const camFrame = evaluateStyledCameraAtTime(
      t,
      activeConfig,
      activeTl,
      targetHeights,
      placements,
      activeConfig.items,
      activeConfig.cameraLayout,
      activeConfig.scaleIntro.enabled,
      aspect,
      widthScales,
      activeCameraControl,
      compiledCameraPath
    );
    const pose = camFrame.pose;
    activeHighlightIdx = camFrame.highlightIdx;
    activeHighlightWeight = camFrame.highlightWeight;
    cameraPathOverlayGroup.visible = !options?.isExport && showPathOverlay;

    if (Math.abs(camera.fov - camFrame.fov) > 0.04) {
      camera.fov = camFrame.fov;
      camera.updateProjectionMatrix();
    }
    _vec3A.set(...pose.pos);
    _vec3B.set(...pose.look);
    camera.up.set(0, 1, 0);
    camera.position.copy(_vec3A);
    camera.lookAt(_vec3B);
    if (camFrame.roll && Math.abs(camFrame.roll) > 1e-5) {
      camera.rotateZ(camFrame.roll);
    }
    if (
      (entranceSettings.mode as string) === 'hydraulicRise' &&
      entranceSettings.shakeEnabled &&
      entranceSettings.shakeAmountDeg > 0
    ) {
      const [sPitch, sYaw, sRoll] = evaluateEntranceCameraMicroShake({
        time: t,
        slotStarts: activeTl.slotStarts,
        totalCount: pillarRecords.length,
        entryRanks: resolvedEntryRanks,
        settings: entranceSettings,
      });
      if (Math.abs(sPitch) > 1e-7 || Math.abs(sYaw) > 1e-7 || Math.abs(sRoll) > 1e-7) {
        camera.rotateX(sPitch);
        camera.rotateY(sYaw);
        camera.rotateZ(sRoll);
      }
    }

    cinematicEnv.skyUniforms.uTime.value = skyCfg.cloudDrift ? t : 0;
    cinematicEnv.skyMesh.position.copy(camera.position);

    if (cameraOnlyMode) {
      resetEntranceFxPool();
      ensureCameraOnlyScene();
      shadowFloor.visible = false;
      floorObject.visible = false;
      if (citySkyline) citySkyline.group.visible = false;
      worldScaleGroup.visible = false;
      if (unitCubeIntro) unitCubeIntro.group.visible = false;
      if (referenceCube) referenceCube.visible = false;
      for (let i = 0; i < pillarRecords.length; i++) {
        const rec = pillarRecords[i];
        rec.root.visible = false;
        const ev = evaluatePillarEntranceAtTime({
          time: t,
          triggerTime: entranceTriggerTimes[i],
          targetHeight: rec.targetHeight,
          width: rec.dims.width,
          depth: rec.dims.depth,
          isTargeted: isPillarTargetedForEntrance(
            i,
            pillarRecords.length,
            entranceSettings,
            resolvedEntryRanks[i]
          ),
          settings: entranceSettings,
          layoutMaxSpan: layoutBounds.maxSpan,
          labelStackHeight: rec.labelStackHeight,
          rooftopHeight: rec.rooftopHeight,
          arrivalTime: activeTl.slotStarts[i],
          timelineStart: 0,
        });
        const boost = rec.placement.scaleBoost ?? 1;
        const boxRec = cameraOnlyBoxes[i];
        if (boxRec) {
          const visH = Math.max(0, ev.curHeight + ev.offsetY);
          const visLabelTop = ev.curHeight + rec.rooftopHeight + ev.offsetY;
          boxRec.mesh.visible = ev.visible && visH > 0.02;
          boxRec.label.visible = ev.visible && visLabelTop > 0.02;
          if (boxRec.mesh.visible) {
            boxRec.mesh.scale.set(
              rec.dims.width * boost * ev.scaleXZ,
              visH * boost,
              rec.dims.depth * boost * ev.scaleXZ
            );
            boxRec.mesh.position.set(
              rec.placement.x + ev.offsetX,
              visH * boost * 0.5,
              rec.placement.z + ev.offsetZ
            );
          }
          if (boxRec.label.visible) {
            boxRec.label.position.set(
              rec.placement.x + ev.offsetX,
              Math.max(0.5, (ev.curHeight + ev.offsetY) * boost + Math.max(1.2, rec.dims.width * boost * 0.2)),
              rec.placement.z + ev.offsetZ
            );
          }
        }
      }
      if (cameraOnlyFloor) {
        const snapX = Math.round(pose.pos[0] / FLOOR_TILE_STEP) * FLOOR_TILE_STEP;
        const snapZ = Math.round(pose.pos[2] / FLOOR_TILE_STEP) * FLOOR_TILE_STEP;
        cameraOnlyFloor.position.set(snapX, 0, snapZ);
      }
      if (cameraOnlyGroup) cameraOnlyGroup.visible = true;
      renderer.render(scene, camera);
      ctx2d.setTransform(1, 0, 0, 1, 0, 0);
      ctx2d.clearRect(0, 0, renderW, renderH);
      ctx2d.drawImage(glCanvas, 0, 0, renderW, renderH);
      return;
    }

    resetEntranceFxPool();

    let popOpeningState: BoldTilesOpeningState = {
      visible: false,
      countLabel: '',
      unitLabel: '',
      alpha: 0,
    };
    let unitIntroVisible = false;
    if (popOpening) {
      popOpeningState = popOpening.updateAtTime(t, activeTl);
      worldScaleGroup.visible = false;
    } else if (unitCubeIntro && activeTl.isUnitCubeIntro) {
      unitIntroVisible = unitCubeIntro.updateAtTime(t, activeTl);
      worldScaleGroup.visible = false;
    } else if (activeConfig.scaleIntro.enabled && !isBoldTiles && !activeTl.isUnitCubeIntro) {
      if (unitCubeIntro) unitCubeIntro.group.visible = false;
      worldScaleGroup.visible = true;
      const smallAppear = smoothstep(0.0, 0.55, t);
      smallStackGroup.visible = true;
      smallBundleWrap.scale.setScalar(0.55);
      smallBundleWrap.position.y = (1 - smallAppear) * 0.24;
      smallSignMesh.position.y = 0.5 + 0.06 * smallAppear;

      const millionStart = 1.05;
      const millionDur = Math.max(0.8, activeTl.pillarStart - 1.5);
      const millionP = clamp((t - millionStart) / millionDur, 0, 1);
      millionGroup.visible = t >= millionStart;
      if (millionGroup.visible) {
        const layersActive = millionP * 8.2;
        for (const item of palletLayers) {
          const lp = clamp(layersActive - item.layer, 0, 1);
          if (lp <= 0.001) {
            item.mesh.visible = false;
          } else {
            item.mesh.visible = true;
            const e = 1 - Math.pow(1 - lp, 3);
            item.mesh.position.y = item.targetY + (1 - e) * 0.65;
            item.mesh.scale.setScalar(0.4 + 0.6 * e);
          }
        }
        largeSignMesh.position.y = 2.0 + 0.28 * smoothstep(0.1, 0.85, millionP);
      }
    } else {
      if (unitCubeIntro) unitCubeIntro.group.visible = false;
      worldScaleGroup.visible = false;
    }

    if (referenceCube) {
      referenceCube.visible = !(unitIntroVisible && t < activeTl.pillarStart - 0.8);
    }

    let activeHeroIdx = 0;
    let activeHeroH = 1.0;

    // Evaluate all pillar entrances deterministically from time `t`
    const entranceEvals = pillarRecords.map((rec, i) =>
      evaluatePillarEntranceAtTime({
        time: t,
        triggerTime: entranceTriggerTimes[i],
        targetHeight: rec.targetHeight,
        width: rec.dims.width,
        depth: rec.dims.depth,
        isTargeted: isPillarTargetedForEntrance(
          i,
          pillarRecords.length,
          entranceSettings,
          resolvedEntryRanks[i]
        ),
        settings: entranceSettings,
        layoutMaxSpan: layoutBounds.maxSpan,
        labelStackHeight: rec.labelStackHeight,
        rooftopHeight: rec.rooftopHeight,
        arrivalTime: activeTl.slotStarts[i],
        timelineStart: 0,
      })
    );

    // Pre-mark visibility so active top-3 nearest video pool only loads visible pillars near camera
    pillarRecords.forEach((rec, i) => {
      rec.root.visible = entranceEvals[i].visible;
    });
    syncActiveVideoPool(t);

    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    _projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projScreenMatrix);
    _sunRight.set(0, 1, 0).cross(SUN_DIR).normalize();
    if (_sunRight.lengthSq() < 0.001) _sunRight.set(1, 0, 0);
    _sunUp.copy(SUN_DIR).cross(_sunRight).normalize();

    let visibleHeightChecksum = 0;
    const shadowCasterPool: ShadowCasterBox[] = Array.from(
      { length: pillarRecords.length + 1 },
      () => ({
        x: 0,
        z: 0,
        halfW: 1,
        halfD: 1,
        height: 1,
      })
    );
    let visShadowCount = 0;
    if (sceneLighting.castShadowsEnabled && referenceCube && referenceCube.visible && refPlacement) {
      const box = shadowCasterPool[visShadowCount++];
      box.x = refPlacement.x;
      box.z = refPlacement.z;
      box.halfW = heightPlan.unitCubeSide * 0.55;
      box.halfD = heightPlan.unitCubeSide * 0.55;
      box.height = heightPlan.unitCubeSide + 1.2;
    }
    const maxShadowDist = Math.max(175, Math.max(layoutBounds.maxSpan, layoutBounds.maxH) * 2.2);

    // High tier: swap the 3 nearest eligible visible pillars to pooled subdivided displaced boxes (with 15% hysteresis)
    if (activeTier === 'high' && useCustomLook) {
      let candCount = 0;
      for (let i = 0; i < pillarRecords.length; i++) {
        const rec = pillarRecords[i];
        const ev = entranceEvals[i];
        if (!ev.visible || !rec.styleMatSet?.supportsGeometricDisplacement) continue;
        const dx = rec.placement.x + ev.offsetX - camera.position.x;
        const dy = Math.min(ev.curHeight * 0.5, rec.targetHeight * 0.5) + ev.offsetY - camera.position.y;
        const dz = rec.placement.z + ev.offsetZ - camera.position.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        displacedEffDist[i] = displacedActiveFlags[i] ? dist * 0.85 : dist;
        displacedOrder[candCount++] = i;
      }
      // Insertion sort (zero allocation) to select up to 3 nearest candidates
      for (let a = 1; a < candCount; a++) {
        const keyIdx = displacedOrder[a];
        const keyDist = displacedEffDist[keyIdx];
        let b = a - 1;
        while (b >= 0 && displacedEffDist[displacedOrder[b]] > keyDist) {
          displacedOrder[b + 1] = displacedOrder[b];
          b--;
        }
        displacedOrder[b + 1] = keyIdx;
      }
      const nextCount = Math.min(3, candCount);
      for (let i = 0; i < pillarRecords.length; i++) {
        displacedNextFlags[i] = 0;
      }
      for (let k = 0; k < nextCount; k++) {
        displacedNextFlags[displacedOrder[k]] = 1;
      }
      // Release pillars leaving the nearest-3 set back to their normal shaft box
      for (let i = 0; i < pillarRecords.length; i++) {
        if (displacedActiveFlags[i] && !displacedNextFlags[i]) {
          const rec = pillarRecords[i];
          rec.bodyMesh.geometry = rec.shaftData.geometry;
          rec.bodyMesh.customDepthMaterial = rec.floorClipActive ? clippedShadowDepthMat : undefined!;
          rec.bodyMesh.customDistanceMaterial = undefined!;
          rec.styleMatSet?.setGeometricDisplacement(false);
          const prevKey = displacedGeoKeys[i];
          if (prevKey) {
            releaseDisplacedGeo(prevKey);
            displacedGeoKeys[i] = '';
          }
          displacedActiveFlags[i] = 0;
        }
      }
      // Acquire pooled subdivided box geometry for pillars entering the nearest-3 set
      for (let k = 0; k < nextCount; k++) {
        const i = displacedOrder[k];
        if (!displacedActiveFlags[i]) {
          const rec = pillarRecords[i];
          const sm = rec.styleMatSet!;
          const key = `${rec.dims.width.toFixed(3)}_${rec.targetHeight.toFixed(3)}_${rec.dims.depth.toFixed(3)}_${sm.tileWorldSpan.toFixed(3)}`;
          const geo = acquireDisplacedGeo(key, rec.dims.width, rec.targetHeight, rec.dims.depth, sm.tileWorldSpan);
          displacedGeoKeys[i] = key;
          rec.bodyMesh.geometry = geo;
          sm.setGeometricDisplacement(true, rec.dims.width, rec.targetHeight, rec.dims.depth);
          rec.bodyMesh.customDepthMaterial = sm.customDepthMaterial ?? undefined!;
          rec.bodyMesh.customDistanceMaterial = sm.customDistanceMaterial ?? undefined!;
          displacedActiveFlags[i] = 1;
        }
      }
    }

    let usedEntranceFxCount = 0;
    for (let i = 0; i < pillarRecords.length; i++) {
      const rec = pillarRecords[i];
      const ev = entranceEvals[i];
      const boost = rec.placement.scaleBoost ?? 1;
      const start = activeTl.slotStarts[i];
      const dur = activeTl.slotDurs[i];

      if (!ev.visible) {
        rec.root.visible = false;
        continue;
      }

      const isUniformScalePop = false;
      const needsFloorClip = ev.offsetY < -1e-4;
      if (needsFloorClip !== rec.floorClipActive) {
        const nextClip = needsFloorClip ? floorClipArray : null;
        for (let mi = 0; mi < rec.clippableMats.length; mi++) {
          rec.clippableMats[mi].clippingPlanes = nextClip;
        }
        if (rec.sheenMat) {
          rec.sheenMat.clippingPlanes = nextClip;
        }
        for (let si = 0; si < rec.clipShadowCasters.length; si++) {
          rec.clipShadowCasters[si].customDepthMaterial = needsFloorClip
            ? clippedShadowDepthMat
            : undefined!;
        }
        rec.flagMesh.customDepthMaterial = needsFloorClip
          ? clippedFlagShadowDepthMat
          : undefined!;
        if (!displacedActiveFlags[i]) {
          rec.bodyMesh.customDepthMaterial = needsFloorClip ? clippedShadowDepthMat : undefined!;
        }
        rec.floorClipActive = needsFloorClip;
      }

      rec.root.visible = true;
      rec.root.position.set(rec.placement.x + ev.offsetX, 0, rec.placement.z + ev.offsetZ);
      rec.bodyGroup.position.set(0, ev.offsetY, 0);
      rec.bodyGroup.scale.set(1, 1, 1);
      rec.pShadow.scale.set(
        rec.pShadowBaseScaleX * ev.shadowScale,
        rec.pShadowBaseScaleZ * ev.shadowScale,
        1
      );
      rec.lastShadowOpacityScale = clamp(ev.shadowOpacity, 0, 1.45);
      rec.lastShadowVisible = ev.shadowOpacity > 0.01;
      rec.pShadowMat.opacity = clamp(contactAoMat.opacity * rec.lastShadowOpacityScale, 0, 0.95);
      rec.pShadow.visible = contactAoMat.visible && rec.lastShadowVisible;

      // Subtle low-opacity ground impact dust puff around base perimeter (< 1s, no rings or cartoon clouds)
      const needsFx = ev.undergroundDustAge >= 0 && ev.undergroundDustAge <= 1;
      if (needsFx && usedEntranceFxCount < entranceFxSlots.length) {
        const slot = entranceFxSlots[usedEntranceFxCount++];
        slot.group.visible = true;
        slot.group.position.set(rec.placement.x + ev.offsetX, 0, rec.placement.z + ev.offsetZ);
        slot.apertureMesh.visible = false;
        slot.impactRingMesh.visible = false;
        const dustAge = ev.undergroundDustAge;
        const halfW = rec.dims.width * boost * 0.5;
        const halfD = rec.dims.depth * boost * 0.5;
        const fxSpan = Math.max(rec.dims.width, rec.dims.depth) * boost;
        const fadeIn = Math.sin(clamp(dustAge * 4.5, 0, 1) * Math.PI * 0.5);
        const fadeOut = Math.pow(Math.max(0, 1 - dustAge), 1.85);
        const dustAlpha = clamp(fadeIn * fadeOut * 0.19, 0, 0.22);
        const activePuffs = Math.min(6, slot.dustSprites.length);
        for (let d = 0; d < slot.dustSprites.length; d++) {
          const sp = slot.dustSprites[d];
          if (d >= activePuffs || dustAlpha <= 0.002) {
            sp.visible = false;
            continue;
          }
          const ang = (d / activePuffs) * Math.PI * 2 + (i % 5) * 0.41;
          const dirX = Math.cos(ang);
          const dirZ = Math.sin(ang);
          const perimX =
            Math.abs(dirX) > 1e-4 && Math.abs(dirZ) > 1e-4
              ? Math.min(halfW / Math.abs(dirX), halfD / Math.abs(dirZ)) * 0.96
              : Math.max(halfW, halfD) * 0.96;
          const radialTravel = dustAge * Math.min(1.45, fxSpan * 0.18);
          const r = perimX + 0.08 + radialTravel;
          sp.visible = true;
          sp.position.set(
            dirX * r,
            0.06 + Math.sin(dustAge * Math.PI * 0.72) * Math.min(0.42, fxSpan * 0.075),
            dirZ * r
          );
          const spSize = Math.min(1.65, Math.max(0.45, fxSpan * (0.12 + dustAge * 0.12)));
          sp.scale.set(spSize, spSize, 1);
          slot.dustMats[d].opacity = dustAlpha;
        }
      }

      const curH = ev.curHeight;
      const startVal = ev.counterProgressOverride !== null ? 0 : baseValues[i];

      if (t >= start) {
        activeHeroIdx = i;
        activeHeroH = Math.max(0.5, curH + ev.offsetY);
      }

      const visibleBodyH = Math.max(0, curH + ev.offsetY);
      const visibleTopLocalY = Math.max(0, curH + rec.rooftopHeight + ev.offsetY);
      const topWorldY = visibleTopLocalY * boost;
      const halfSpan = Math.max(rec.dims.width, rec.dims.depth) * boost * 0.65 + 0.9;
      _bbox.min.set(
        rec.placement.x + ev.offsetX - halfSpan,
        Math.max(0, ev.offsetY * boost),
        rec.placement.z + ev.offsetZ - halfSpan
      );
      _bbox.max.set(
        rec.placement.x + ev.offsetX + halfSpan,
        topWorldY,
        rec.placement.z + ev.offsetZ + halfSpan
      );
      const inFrustum = _frustum.intersectsBox(_bbox);
      const distCam = camera.position.distanceTo(rec.root.position);
      const visibleAboveFloor = visibleTopLocalY > 0.02;
      const shadowNeeded =
        visibleAboveFloor &&
        sceneLighting.castShadowsEnabled &&
        ((inFrustum || distCam < 56) && distCam < maxShadowDist || isOverview);
      rec.bodyMesh.castShadow = visibleBodyH > 0.02 && shadowNeeded;
      if (inFrustum || distCam < 55) {
        visibleHeightChecksum += visibleTopLocalY * (i + 1);
      }

      if (shadowNeeded) {
        const box = shadowCasterPool[visShadowCount++];
        box.x = rec.placement.x + ev.offsetX;
        box.z = rec.placement.z + ev.offsetZ;
        box.halfW = rec.dims.width * boost * 0.52 * ev.scaleXZ;
        box.halfD = rec.dims.depth * boost * 0.52 * ev.scaleXZ;
        box.height = Math.max(0.25, topWorldY);
      }

      const mysteryRevealTime = rec.entry.isMysteryReveal
        ? start + Math.min(2.6, dur * 0.1)
        : -1;
      const isMysteryMasked = Boolean(rec.entry.isMysteryReveal) && t < mysteryRevealTime;
      const revealGlow =
        rec.entry.isMysteryReveal && !isMysteryMasked
          ? (() => {
              const revAge = t - mysteryRevealTime;
              return revAge >= 0 && revAge < 3.4
                ? Math.sin(clamp(revAge / 3.4, 0, 1) * Math.PI)
                : 0;
            })()
          : 0;

      const entranceComplete = ev.rawProgress >= 1 || ev.effectiveMode === 'preRendered';
      const hlW = Math.max(
        entranceComplete && i === activeHighlightIdx ? activeHighlightWeight : 0,
        revealGlow * 0.95
      );
      const hlScale = 1 + 0.048 * hlW;
      // For scalePop, keep shaft geometry at targetHeight so bodyGroup uniform XYZ scaling stays distortion-free.
      // For growing modes, animate real geometry height with bottom fixed at y = 0 and world-space UVs locked.
      const shaftGeomH = isUniformScalePop ? rec.targetHeight : curH;
      if (displacedActiveFlags[i]) {
        rec.bodyMesh.scale.set(
          hlScale,
          Math.max(0.001, shaftGeomH / Math.max(0.001, rec.targetHeight)),
          hlScale
        );
      } else {
        rec.shaftData.updateHeight(shaftGeomH);
        rec.bodyMesh.scale.set(hlScale, 1, hlScale);
      }
      rec.bodyMesh.position.y = 0;

      // Light Sweep Reveal: emissive-free specular sheen overlay gliding up the visible face once
      if (ev.sweepStrength > 0.002 && visibleBodyH > 0.05) {
        if (!rec.sheenMesh || !rec.sheenMat) {
          const sheenMat = new THREE.ShaderMaterial({
            uniforms: {
              uSweepProgress: { value: 0 },
              uSweepStrength: { value: 0 },
              uVisibleTopY: { value: 1 },
              uSunDir: { value: SUN_DIR.clone() },
              uSunColor: { value: dirLight.color.clone() },
            },
            vertexShader: `
              varying vec3 vWorldPos;
              varying vec3 vWorldNormal;
              #include <clipping_planes_pars_vertex>
              void main() {
                vec4 worldPos = modelMatrix * vec4(position, 1.0);
                vWorldPos = worldPos.xyz;
                vWorldNormal = normalize(mat3(modelMatrix) * normal);
                vec4 mvPosition = viewMatrix * worldPos;
                gl_Position = projectionMatrix * mvPosition;
                #include <clipping_planes_vertex>
              }
            `,
            fragmentShader: `
              #include <clipping_planes_pars_fragment>
              uniform float uSweepProgress;
              uniform float uSweepStrength;
              uniform float uVisibleTopY;
              uniform vec3 uSunDir;
              uniform vec3 uSunColor;
              varying vec3 vWorldPos;
              varying vec3 vWorldNormal;
              void main() {
                #include <clipping_planes_fragment>
                float spanY = max(uVisibleTopY, 0.25);
                float visNorm = clamp(vWorldPos.y / spanY, 0.0, 1.0);
                float slant = vWorldPos.x * 0.012 + vWorldPos.z * 0.008;
                float center = mix(-0.16, 1.16, uSweepProgress);
                float dist = abs((visNorm + slant) - center);
                float bandCore = exp(-pow(dist / 0.085, 2.0));
                float bandSoft = exp(-pow(dist / 0.22, 2.0)) * 0.42;
                float band = clamp(bandCore + bandSoft, 0.0, 1.0);

                vec3 N = normalize(vWorldNormal);
                vec3 L = normalize(uSunDir);
                vec3 V = normalize(cameraPosition - vWorldPos);
                vec3 H = normalize(L + V);
                float ndotv = clamp(dot(N, V), 0.0, 1.0);
                float spec = pow(clamp(dot(N, H), 0.0, 1.0), 16.0);
                float rimSheen = pow(1.0 - ndotv, 2.2) * 0.35 + 0.65;
                float litMask = clamp(dot(N, L) * 0.38 + 0.62, 0.18, 1.0);

                float intensity = band * (0.34 * rimSheen + 0.56 * spec) * litMask;
                float alpha = clamp(intensity * uSweepStrength * 0.46, 0.0, 0.42);
                if (alpha < 0.003) discard;

                vec3 sheenTint = mix(vec3(0.90, 0.94, 0.99), clamp(uSunColor, vec3(0.0), vec3(1.0)), 0.32);
                gl_FragColor = vec4(sheenTint, alpha);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
              }
            `,
            transparent: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
            clipping: true,
            toneMapped: true,
          });
          sheenMat.clippingPlanes = rec.floorClipActive ? floorClipArray : null;
          disposables.push(sheenMat);
          const sheenMesh = new THREE.Mesh(rec.bodyMesh.geometry, sheenMat);
          sheenMesh.castShadow = false;
          sheenMesh.receiveShadow = false;
          sheenMesh.userData.skipDofDepth = true;
          sheenMesh.renderOrder = 3;
          rec.bodyGroup.add(sheenMesh);
          rec.sheenMat = sheenMat;
          rec.sheenMesh = sheenMesh;
        }
        rec.sheenMesh.geometry = rec.bodyMesh.geometry;
        rec.sheenMesh.scale.copy(rec.bodyMesh.scale);
        rec.sheenMesh.position.copy(rec.bodyMesh.position);
        rec.sheenMat.uniforms.uSweepProgress.value = ev.sweepProgress;
        rec.sheenMat.uniforms.uSweepStrength.value = ev.sweepStrength;
        rec.sheenMat.uniforms.uVisibleTopY.value = Math.max(0.25, visibleBodyH * boost);
        (rec.sheenMat.uniforms.uSunDir.value as THREE.Vector3).copy(SUN_DIR);
        (rec.sheenMat.uniforms.uSunColor.value as THREE.Color).copy(dirLight.color);
        rec.sheenMesh.visible = true;
        rec.sheenWasVisible = true;
      } else if (rec.sheenMesh) {
        rec.sheenMesh.visible = false;
        rec.sheenWasVisible = false;
      }

      if (hlW > 0.03) {
        rec.highlightEdgeMesh.visible = true;
        rec.highlightEdgeMesh.scale.set(
          hlScale * 1.008,
          shaftGeomH / Math.max(0.05, rec.targetHeight),
          hlScale * 1.008
        );
        rec.highlightEdgeMesh.position.y = 0;
        rec.highlightEdgeMat.opacity = clamp(hlW * 0.96, 0, 1);
      } else {
        rec.highlightEdgeMesh.visible = false;
      }

      const frontMat = rec.styleMatSet ? rec.styleMatSet.frontMat : rec.legacyMats?.frontMat;
      if (frontMat) {
        if (hlW > 0.01) {
          frontMat.emissive.copy(rec.baseFrontEmissiveColor).lerp(_hlTintColor, hlW * 0.72);
          frontMat.emissiveIntensity = rec.baseFrontEmissiveIntensity + hlW * 0.34 + revealGlow * 0.45;
        } else {
          frontMat.emissive.copy(rec.baseFrontEmissiveColor);
          frontMat.emissiveIntensity = rec.baseFrontEmissiveIntensity;
        }
      }
      rec.topAssembly.scale.setScalar(1 + 0.03 * hlW);

      const ratioPad =
        (heightPlan.showRatioLabels ? 0.62 : 0) +
        (heightPlan.showCubeCountBadge ? 0.72 : 0);
      if (rec.styleMatSet) {
        rec.styleMatSet.updateRepeat(rec.dims.width, rec.dims.depth, shaftGeomH, rec.chamferSize);
        rec.syncStyleHeight?.(shaftGeomH);
        if (isBoldTiles) {
          rec.topAssembly.position.y = shaftGeomH;
          rec.displayHeadGroup.position.y = 0;
        } else {
          rec.topAssembly.position.y = shaftGeomH - (isCashTheme ? 0.04 : 0.12);
          const headLift = Math.max(
            0,
            rec.headerH * rec.headScale + (isCashTheme ? 0.18 : 0.56) + ratioPad - shaftGeomH
          );
          rec.displayHeadGroup.position.y = headLift;
          rec.stanchionGroup.visible = headLift > 1.45;
          if (rec.stanchionGroup.visible) {
            rec.stanchionGroup.scale.y = headLift - 1.15;
          }
        }
      } else if (isBoldTiles) {
        // World-space UVs keep uv.y in world units [0..shaftGeomH], so repeat.y stays 1 / TILE_WORLD_SPAN
        const frontW = Math.max(0.5, rec.dims.width - 0.13);
        const sideD = Math.max(0.5, rec.dims.depth - 0.13);
        const repFrontX = frontW / TILE_WORLD_SPAN;
        const repSideX = sideD / TILE_WORLD_SPAN;
        const repY = 1 / TILE_WORLD_SPAN;
        rec.clonedTex.repeat.set(repFrontX, repY);
        rec.clonedNormal.repeat.set(repFrontX, repY);
        rec.clonedRough.repeat.set(repFrontX, repY);
        if (rec.clonedSideTex && rec.clonedSideNormal && rec.clonedSideRough) {
          rec.clonedSideTex.repeat.set(repSideX, repY);
          rec.clonedSideNormal.repeat.set(repSideX, repY);
          rec.clonedSideRough.repeat.set(repSideX, repY);
        }
        rec.topAssembly.position.y = shaftGeomH;
        rec.displayHeadGroup.position.y = 0;
      } else {
        const repX = rec.dims.widthScale;
        const effectiveTileH =
          cashWorldScale < 0.999 ? CASH_TILE_WORLD_HEIGHT * 1.1 : CASH_TILE_WORLD_HEIGHT;
        const repY = isCashTheme
          ? 1 / effectiveTileH
          : config.theme === 'skyscraper'
            ? 1 / 5.2
            : 1 / 3.2;
        rec.clonedTex.repeat.set(repX, repY);
        rec.clonedNormal.repeat.set(repX, repY);
        rec.clonedRough.repeat.set(repX, repY);
        rec.clonedEmissive?.repeat.set(repX, repY);
        if (rec.clonedSideTex && rec.clonedSideNormal && rec.clonedSideRough) {
          const repZ = rec.dims.depthScale;
          rec.clonedSideTex.repeat.set(repZ, repY);
          rec.clonedSideNormal.repeat.set(repZ, repY);
          rec.clonedSideRough.repeat.set(repZ, repY);
          rec.clonedSideEmissive?.repeat.set(repZ, repY);
        }
        rec.topAssembly.position.y = shaftGeomH - (isCashTheme ? 0.04 : 0.12);

        const headLift = Math.max(
          0,
          rec.headerH * rec.headScale + (isCashTheme ? 0.18 : 0.56) - shaftGeomH
        );
        rec.displayHeadGroup.position.y = headLift;
        rec.stanchionGroup.visible = headLift > 1.45;
        if (rec.stanchionGroup.visible) {
          rec.stanchionGroup.scale.y = headLift - 1.15;
        }
      }

      if (isBoldTiles && rec.boldPanelData) {
        rec.boldPanelData.applyLabelVerticalLayout(shaftGeomH);
      }

      rec.displayHeadGroup.scale.set(1, 1, 1);
      rec.displayHeadGroup.visible = true;

      if (rec.stepLineGroup) {
        rec.stepLineGroup.visible = curH >= (rec.prevTargetHeight ?? 0) - 0.04;
      }

      // Real Velocity Verlet cloth physics: simulate only flags in frustum or within 40 units of camera
      if (rec.clothSim && visibleAboveFloor) {
        const flagDx = rec.root.position.x - camera.position.x;
        const flagDy = curH - camera.position.y;
        const flagDz = rec.root.position.z - camera.position.z;
        if (inFrustum || flagDx * flagDx + flagDy * flagDy + flagDz * flagDz <= 1600) {
          updateClothSimAtTime(rec.clothSim, t);
        }
      }
      rec.poleGroup.scale.setScalar(rec.basePoleScale);
      const extraFlagClearanceY = 0;

      // 3D rank number sits fixed ON the pillar top face (no floating, fading, pop or bounce)
      rec.rankFloatGroup.visible = rankStyleCfg.style === 'top3d' && rec.hasRankBadge;
      rec.rankFloatGroup.position.set(rec.rankPosX, rec.rankBaseY, rec.rankPosZ);
      rec.rankFloatGroup.rotation.set(0, 0, 0);
      rec.rankFloatGroup.scale.setScalar(1);
      if (rec.mysteryTopGroup) {
        rec.mysteryTopGroup.visible = isMysteryMasked;
        rec.mysteryTopGroup.position.y = rec.rankBaseY + extraFlagClearanceY;
      }
      if (rec.scaleBadgeMesh) {
        rec.scaleBadgeMesh.position.y = rec.rankBaseY + rec.rankH * 0.14 + extraFlagClearanceY;
      }
      if (rec.entry.isMysteryReveal) {
        rec.rankFaceMat.emissiveIntensity = rec.rankPal.emissiveIntensity + revealGlow * 1.45;
      }

      if (mysteryFlagTex && rec.entry.isMysteryReveal) {
        const wantMap = isMysteryMasked ? mysteryFlagTex : rec.realFlagTex;
        if (rec.flagMat.map !== wantMap) {
          rec.flagMat.map = wantMap;
          rec.flagMat.needsUpdate = true;
          rec.applyRoofFlagLayout?.(
            isMysteryMasked
              ? { aspectRatio: DEFAULT_FLAG_ASPECT_RATIO, hasTransparentCutout: false }
              : rec.realFlagMeta ?? {
                  aspectRatio: DEFAULT_FLAG_ASPECT_RATIO,
                  hasTransparentCutout: false,
                }
          );
        }
      }

      if (rec.mysteryMaskedState !== isMysteryMasked) {
        rec.mysteryMaskedState = isMysteryMasked;
        rec.portraitDirty = true;
        rec.lastFormattedVal = '';
        rec.lastUnitLine = '';
      }

      if (rec.portraitDirty) {
        rec.portraitDirty = false;
        const activeVid = activeVideoPool.get(i);
        const videoFrame =
          activeVid && !activeVid.failed && activeVid.video.readyState >= 2 ? activeVid.video : null;
        if (isBoldTiles) {
          if (isMysteryMasked) {
            updateMysteryFlagPanelCanvas(rec.headerCanvas);
            rec.boldPanelData?.applyFrontFlagLayout?.(DEFAULT_FLAG_ASPECT_RATIO, false);
          } else {
            const res = updateBoldTilesFlagPanelCanvas(
              rec.headerCanvas,
              rec.entry,
              config,
              imageCache,
              videoFrame
            );
            rec.boldPanelData?.applyFrontFlagLayout?.(
              res.aspectRatio,
              res.hasTransparentCutout
            );
            if (rec.boldPanelData && !res.hasTransparentCutout) {
              const targetPanelAspect =
                rec.boldPanelData.panel.flagW /
                Math.max(0.01, rec.boldPanelData.panel.flagH);
              const curCanvasAspect =
                rec.headerCanvas.width / Math.max(1, rec.headerCanvas.height);
              if (Math.abs(targetPanelAspect - curCanvasAspect) > 0.015) {
                updateBoldTilesFlagPanelCanvas(
                  rec.headerCanvas,
                  rec.entry,
                  config,
                  imageCache,
                  videoFrame,
                  targetPanelAspect
                );
              }
            }
          }
          if (rec.boldPanelData) {
            rec.boldPanelData.applyNameText(isMysteryMasked ? 'MYSTERY #1' : rec.entry.name);
            if (!config.dynamicMoneyScaleUnits) {
              rec.boldPanelData.applyUnitText(
                isMysteryMasked ? '???' : splitDisplayUnitSuffix(config.unitSuffix).unitLine
              );
            }
          }
        } else {
          updateHeaderCanvas(
            rec.headerCanvas,
            rec.entry,
            config,
            rec.lastDisplayedVal,
            imageCache,
            videoFrame
          );
        }
        if (
          rec.headerCanvas.width !== rec.headerTexW ||
          rec.headerCanvas.height !== rec.headerTexH
        ) {
          const oldTex = rec.headerTex;
          const nextTex = new THREE.CanvasTexture(rec.headerCanvas);
          nextTex.colorSpace = THREE.SRGBColorSpace;
          nextTex.wrapS = THREE.ClampToEdgeWrapping;
          nextTex.wrapT = THREE.ClampToEdgeWrapping;
          nextTex.generateMipmaps = oldTex.generateMipmaps;
          nextTex.minFilter = oldTex.minFilter;
          nextTex.magFilter = oldTex.magFilter;
          nextTex.anisotropy = oldTex.anisotropy;
          nextTex.needsUpdate = true;
          rec.headerTex = nextTex;
          rec.headerTexW = rec.headerCanvas.width;
          rec.headerTexH = rec.headerCanvas.height;
          if (rec.boldPanelData) {
            const fMat = rec.boldPanelData.flagPanelMesh.material as THREE.MeshBasicMaterial;
            fMat.map = nextTex;
            fMat.needsUpdate = true;
          } else if (rec.headerMatRef) {
            rec.headerMatRef.map = nextTex;
            rec.headerMatRef.emissiveMap = nextTex;
            rec.headerMatRef.needsUpdate = true;
          }
          oldTex.dispose();
          disposables.push(nextTex);
        } else {
          rec.headerTex.needsUpdate = true;
        }
      }

      // Finish 3D number count-up strictly within <= 0.85s (or synced with countUpSync / mystery reveal / intro hook)
      const countUpStart = rec.entry.isMysteryReveal
        ? mysteryRevealTime
        : typeof rec.entry.durationSec === 'number'
          ? start + (activeTl.introDur > 0 && i === 0 ? 0.0 : Math.min(1.6, dur * 0.14))
          : start;
      const countUpDur = computeCountUpDuration(dur);
      const showOwnTrueValueWait = activeTl.introDur > 0 && !rec.entry.isMysteryReveal;
      const counterP =
        ev.counterProgressOverride !== null
          ? isMysteryMasked
            ? 0
            : ev.counterProgressOverride
          : showOwnTrueValueWait
            ? 1
            : t < countUpStart
              ? 0
              : clamp((t - countUpStart) / countUpDur, 0, 1);

      if (isMysteryMasked) {
        if (rec.lastFormattedVal !== '__MYSTERY__') {
          rec.lastFormattedVal = '__MYSTERY__';
          const textMaxW = isBoldTiles
            ? rec.boldPanelData?.numberMaxW ?? rec.dims.width * 0.92
            : Math.min(rec.dims.width * 0.88, 4.15 * Math.max(1, rec.dims.widthScale * 0.76));
          rec.number3DLine.setText('?', textMaxW, 0.055);
          if (isBoldTiles) {
            rec.number3DLine.group.position.z =
              TEXT_BG_BASE_Z + BOLD_TEXT_BACK_HALF_DEPTH * rec.number3DLine.group.scale.z + BOLD_TEXT_FLUSH_EPS;
            if (rec.boldPanelData?.numShadowLine) {
              const ns = rec.boldPanelData.numShadowLine;
              ns.setText('?', textMaxW, 0.055);
              ns.group.position.set(
                0.015 * rec.number3DLine.group.scale.x,
                rec.number3DLine.group.position.y - 0.022 * rec.number3DLine.group.scale.y,
                TEXT_BG_SHADOW_Z
              );
              ns.group.scale.set(
                rec.number3DLine.group.scale.x,
                rec.number3DLine.group.scale.y,
                0.01
              );
            }
            rec.boldPanelData?.syncTextBackground?.('?');
          }
          if (isBoldTiles && rec.boldPanelData && rec.lastUnitLine !== '???') {
            rec.lastUnitLine = '???';
            rec.boldPanelData.applyUnitText('???');
          }
        }
      } else if (config.dynamicMoneyScaleUnits) {
        const curVal = computeDynamicMoneyStepValue(
          startVal,
          rec.entry.value,
          counterP,
          ev.counterProgressOverride !== null
        );
        const { numText, unitLine } = formatDynamicMoneyValue(curVal);
        const sig = `${numText}_${unitLine}`;
        if (rec.lastFormattedVal !== sig) {
          rec.lastDisplayedVal = curVal;
          rec.lastFormattedVal = sig;
          const textMaxW = isBoldTiles
            ? rec.boldPanelData?.numberMaxW ?? rec.dims.width * 0.92
            : Math.min(rec.dims.width * 0.88, 4.15 * Math.max(1, rec.dims.widthScale * 0.76));
          const displayStr = `${config.unitPrefix}${numText}`;
          rec.number3DLine.setText(displayStr, textMaxW, 0.055);
          if (isBoldTiles) {
            rec.number3DLine.group.position.z =
              TEXT_BG_BASE_Z + BOLD_TEXT_BACK_HALF_DEPTH * rec.number3DLine.group.scale.z + BOLD_TEXT_FLUSH_EPS;
            if (rec.boldPanelData?.numShadowLine) {
              const ns = rec.boldPanelData.numShadowLine;
              ns.setText(displayStr, textMaxW, 0.055);
              ns.group.position.set(
                0.015 * rec.number3DLine.group.scale.x,
                rec.number3DLine.group.position.y - 0.022 * rec.number3DLine.group.scale.y,
                TEXT_BG_SHADOW_Z
              );
              ns.group.scale.set(
                rec.number3DLine.group.scale.x,
                rec.number3DLine.group.scale.y,
                0.01
              );
            }
            rec.boldPanelData?.syncTextBackground?.(displayStr);
          }
          if (isBoldTiles && rec.boldPanelData && rec.lastUnitLine !== unitLine) {
            rec.lastUnitLine = unitLine;
            rec.boldPanelData.applyUnitText(unitLine);
          }
        }
      } else {
        const curVal = computeCounterStepValue(
          startVal,
          rec.entry.value,
          counterP,
          ev.counterProgressOverride !== null
        );
        const curFormatted = formatStableCounterValue(curVal, rec.entry.value);
        if (rec.lastFormattedVal !== curFormatted) {
          rec.lastDisplayedVal = curVal;
          rec.lastFormattedVal = curFormatted;
          const textMaxW = isBoldTiles
            ? rec.boldPanelData?.numberMaxW ?? rec.dims.width * 0.92
            : Math.min(rec.dims.width * 0.88, 4.15 * Math.max(1, rec.dims.widthScale * 0.76));
          const { numberSuffix } = splitDisplayUnitSuffix(config.unitSuffix);
          const displayStr = `${config.unitPrefix}${curFormatted}${numberSuffix}`;
          rec.number3DLine.setText(displayStr, textMaxW, 0.055);
          if (isBoldTiles) {
            rec.number3DLine.group.position.z =
              TEXT_BG_BASE_Z + BOLD_TEXT_BACK_HALF_DEPTH * rec.number3DLine.group.scale.z + BOLD_TEXT_FLUSH_EPS;
            if (rec.boldPanelData?.numShadowLine) {
              const ns = rec.boldPanelData.numShadowLine;
              ns.setText(displayStr, textMaxW, 0.055);
              ns.group.position.set(
                0.015 * rec.number3DLine.group.scale.x,
                rec.number3DLine.group.position.y - 0.022 * rec.number3DLine.group.scale.y,
                TEXT_BG_SHADOW_Z
              );
              ns.group.scale.set(
                rec.number3DLine.group.scale.x,
                rec.number3DLine.group.scale.y,
                0.01
              );
            }
            rec.boldPanelData?.syncTextBackground?.(displayStr);
          }
        }
      }
    }
    currentVisibleHeightChecksum = visibleHeightChecksum;

    if (
      activeCameraControl.mode === 'manual' &&
      activeCameraControl.targetIndex >= 0 &&
      activeCameraControl.targetIndex < pillarRecords.length
    ) {
      activeHeroIdx = activeCameraControl.targetIndex;
      activeHeroH = pillarRecords[activeHeroIdx].targetHeight;
    }

    // Keep floating 3D rank numbers upright and angled comfortably toward the camera (no spinning)
    // while keeping extruded side faces slightly visible for 3D depth.
    for (const rec of pillarRecords) {
      if (rec.root.visible) {
        const camYaw = Math.atan2(
          camera.position.x - rec.placement.x,
          camera.position.z - rec.placement.z
        );
        let relCamYaw = camYaw - rec.placement.rotY;
        while (relCamYaw > Math.PI) relCamYaw -= Math.PI * 2;
        while (relCamYaw < -Math.PI) relCamYaw += Math.PI * 2;
        const blendedYaw = relCamYaw * 0.45;
        const diff = relCamYaw - blendedYaw;
        const maxAngleAway = 0.28;
        const finalLocalYaw =
          Math.abs(diff) > maxAngleAway
            ? relCamYaw - Math.sign(diff) * maxAngleAway
            : blendedYaw;
        rec.rankFloatGroup.rotation.set(0, 0, 0);
        if (rec.mysteryTopGroup) {
          rec.mysteryTopGroup.rotation.set(0, finalLocalYaw, 0);
        }
        if (rec.scaleBadgeMesh) {
          rec.scaleBadgeMesh.rotation.set(0, finalLocalYaw, 0);
        }
      }

      if (isBoldTiles && rec.boldPanelData?.panel.isBillboard && rec.root.visible) {
        const targetYaw = Math.atan2(
          camera.position.x - rec.placement.x,
          camera.position.z - rec.placement.z
        );
        rec.boldPanelData.labelMountGroup.rotation.set(0, targetYaw - rec.placement.rotY, 0);
      }
    }

    // Keep floor centered beneath camera with smooth distance & horizon blend
    const snapX = Math.round(pose.pos[0] / FLOOR_TILE_STEP) * FLOOR_TILE_STEP;
    const snapZ = Math.round(pose.pos[2] / FLOOR_TILE_STEP) * FLOOR_TILE_STEP;
    floorObject.position.set(snapX, 0, snapZ);
    shadowFloor.position.set(snapX, 0.024, snapZ);
    if (citySkyline) {
      citySkyline.group.position.set(snapX, 0, snapZ);
    }
    if (floorReflUniforms?.uTime) {
      floorReflUniforms.uTime.value = t;
    }
    const camDist = Math.hypot(pose.pos[0] - pose.look[0], pose.pos[1], pose.pos[2] - pose.look[2]);
    if (scene.fog instanceof THREE.Fog) {
      const fb = computeLinearFogBounds(
        camDist,
        keepSkyOverride ? sceneLighting.fogDensity * 0.45 : sceneLighting.fogDensity,
        keepSkyOverride
      );
      scene.fog.near = fb.near;
      scene.fog.far = fb.far;
    }
    applyFloorFadeUniforms(
      floorReflUniforms,
      camDist,
      isBoldTiles,
      useCustomLook,
      useCustomLook ? look.floorDef.id : undefined
    );

    const activeRec = pillarRecords[activeHeroIdx];
    const tightBounds =
      visShadowCount > 0
        ? computeTightShadowBounds(
            shadowCasterPool.slice(0, visShadowCount),
            [SUN_DIR.x, SUN_DIR.y, SUN_DIR.z],
            shadowSunDist
          )
        : null;

    let desiredLeft: number;
    let desiredRight: number;
    let desiredTop: number;
    let desiredBottom: number;
    let desiredNear = 10;
    let desiredFar = Math.max(420, Math.ceil(shadowSunDist * 2.4));
    let targetShadowX: number;
    let targetShadowY: number;
    let targetShadowZ: number;

    if (!tightBounds) {
      const overviewShadowHalfX = Math.max(125, layoutBounds.spanX * 0.65 + 32);
      const overviewShadowHalfY = Math.max(105, layoutBounds.maxH * 0.75 + layoutBounds.spanZ * 0.5 + 24);
      desiredLeft = act === 'scale' ? -22 : isOverview ? -overviewShadowHalfX : isBoldTiles ? -42 : -28;
      desiredRight = act === 'scale' ? 28 : isOverview ? overviewShadowHalfX : isBoldTiles ? 48 : 28;
      desiredTop = act === 'scale' ? 24 : isOverview ? overviewShadowHalfY : isBoldTiles ? 46 : 44;
      desiredBottom = act === 'scale' ? -18 : isOverview ? -overviewShadowHalfY : isBoldTiles ? -34 : -26;
      targetShadowX =
        act === 'scale'
          ? hasPopOpening || unitCubeIntro
            ? 20.0
            : 5.0
          : isOverview
            ? pose.look[0] + 8
            : isBoldTiles
              ? pose.look[0]
              : activeRec
                ? activeRec.placement.x
                : pose.look[0];
      targetShadowY =
        act === 'scale'
          ? 1.5
          : isOverview
            ? pose.look[1] * 0.45
            : isBoldTiles
              ? Math.min(6.5, Math.max(1.5, activeHeroH * 0.26))
              : Math.max(1.5, activeHeroH * 0.42);
      targetShadowZ =
        act === 'scale'
          ? 0.0
          : isOverview
            ? pose.look[2] - 4
            : isBoldTiles
              ? pose.look[2]
              : activeRec
                ? activeRec.placement.z
                : pose.look[2];
    } else {
      desiredLeft = tightBounds.left;
      desiredRight = tightBounds.right;
      desiredBottom = tightBounds.bottom;
      desiredTop = tightBounds.top;
      desiredNear = tightBounds.near;
      desiredFar = tightBounds.far;
      targetShadowX = tightBounds.target[0];
      targetShadowY = tightBounds.target[1];
      targetShadowZ = tightBounds.target[2];
    }

    if (
      Math.abs(dirLight.shadow.camera.left - desiredLeft) > 0.35 ||
      Math.abs(dirLight.shadow.camera.right - desiredRight) > 0.35 ||
      Math.abs(dirLight.shadow.camera.top - desiredTop) > 0.35 ||
      Math.abs(dirLight.shadow.camera.bottom - desiredBottom) > 0.35 ||
      Math.abs(dirLight.shadow.camera.near - desiredNear) > 0.5 ||
      Math.abs(dirLight.shadow.camera.far - desiredFar) > 0.5
    ) {
      dirLight.shadow.camera.left = desiredLeft;
      dirLight.shadow.camera.right = desiredRight;
      dirLight.shadow.camera.top = desiredTop;
      dirLight.shadow.camera.bottom = desiredBottom;
      dirLight.shadow.camera.near = desiredNear;
      dirLight.shadow.camera.far = desiredFar;
      dirLight.shadow.camera.updateProjectionMatrix();
    }

    // Snap shadow target in directional-light texel space so shadows never shimmer or swim during camera pans
    const shadowTexelWorld = Math.max(0.01, (desiredRight - desiredLeft) / Math.max(256, shadowMapSize));
    const uCoord =
      Math.round((targetShadowX * _sunRight.x + targetShadowY * _sunRight.y + targetShadowZ * _sunRight.z) / shadowTexelWorld) *
      shadowTexelWorld;
    const vCoord =
      Math.round((targetShadowX * _sunUp.x + targetShadowY * _sunUp.y + targetShadowZ * _sunUp.z) / shadowTexelWorld) *
      shadowTexelWorld;
    const dCoord = targetShadowX * SUN_DIR.x + targetShadowY * SUN_DIR.y + targetShadowZ * SUN_DIR.z;
    const snappedX = _sunRight.x * uCoord + _sunUp.x * vCoord + SUN_DIR.x * dCoord;
    const snappedY = _sunRight.y * uCoord + _sunUp.y * vCoord + SUN_DIR.y * dCoord;
    const snappedZ = _sunRight.z * uCoord + _sunUp.z * vCoord + SUN_DIR.z * dCoord;

    dirLight.target.position.set(snappedX, snappedY, snappedZ);
    dirLight.position.set(
      snappedX + SUN_DIR.x * shadowSunDist,
      snappedY + SUN_DIR.y * shadowSunDist,
      snappedZ + SUN_DIR.z * shadowSunDist
    );
    dirLight.target.updateMatrixWorld();

    const styleWantsSubtleBloom =
      useCustomLook &&
      (look.pillarStyle === 'neonGrid' ||
        look.pillarStyle === 'polishedMetal' ||
        look.pillarStyle === 'frostedGlass');

    const allowPostInPreset = !isQuickTest && (presetSpec.postEnabled || isFullExport);
    const activePostPipeline =
      isQuickTest
        ? null
        : (postPipeline ??
          (allowPostInPreset &&
          (sceneLighting.bloomEnabled ||
            (isFullExport && activeCamSettings.motionBlurEnabled))
            ? (fastPostPipeline ??= (() => {
                const p = createPostProcessingPipeline(renderer, scene, camera, width, height, effectiveDpr, {
                  lightweight: !presetSpec.postEnabled,
                  performancePreset: quality,
                });
                disposables.push(p);
                return p;
              })())
            : null));

    let motionBlurVel: [number, number] | undefined;
    if (
      Boolean(options?.isExport) &&
      activeCamSettings.motionBlurEnabled &&
      activePostPipeline &&
      t > 0.02
    ) {
      const prevCamFrame = evaluateStyledCameraAtTime(
        Math.max(0, t - 1 / 60),
        activeConfig,
        activeTl,
        targetHeights,
        placements,
        activeConfig.items,
        activeConfig.cameraLayout,
        activeConfig.scaleIntro.enabled,
        aspect,
        widthScales,
        activeCameraControl,
        compiledCameraPath
      );
      camera.updateMatrixWorld();
      const prevCenter = _vec3C.set(...prevCamFrame.pose.look).project(camera);
      const currCenter = _vec3D.set(...pose.look).project(camera);
      const posShift = Math.hypot(
        pose.pos[0] - prevCamFrame.pose.pos[0],
        pose.pos[1] - prevCamFrame.pose.pos[1],
        pose.pos[2] - prevCamFrame.pose.pos[2]
      );
      const lookShift = Math.hypot(currCenter.x - prevCenter.x, currCenter.y - prevCenter.y);
      const rawVx =
        (currCenter.x - prevCenter.x) * 0.45 +
        Math.sign(pose.pos[0] - prevCamFrame.pose.pos[0]) * Math.min(0.015, posShift * 0.022);
      const rawVy =
        (currCenter.y - prevCenter.y) * 0.45 +
        Math.sign(pose.pos[1] - prevCamFrame.pose.pos[1]) * Math.min(0.01, posShift * 0.012);
      if (lookShift > 0.0005 || posShift > 0.01) {
        motionBlurVel = [rawVx, rawVy];
      }
    }

    if (activePostPipeline) {
      if (activeRec && !isOverview) {
        dofFocusVec.set(
          activeRec.placement.x,
          pose.look[1],
          activeRec.placement.z + activeRec.dims.depth * 0.5
        );
      } else {
        dofFocusVec.copy(_vec3B);
      }

      // Project far sun position onto screen UV for cheap crepuscular radial sun rays (skipped when behind camera)
      camera.getWorldDirection(_vec3C);
      const sunForwardDot = _vec3C.dot(SUN_DIR);
      _vec3D.copy(camera.position).addScaledVector(SUN_DIR, 800).project(camera);
      const sunScreenX = clamp(_vec3D.x * 0.5 + 0.5, -0.35, 1.35);
      const sunScreenY = clamp(_vec3D.y * 0.5 + 0.5, -0.35, 1.35);
      const rayForwardWeight = sunForwardDot > -0.25 ? clamp((sunForwardDot + 0.25) / 0.55, 0, 1) : 0;

      activePostPipeline.render({
        focusTarget: dofFocusVec,
        enableDof: !isOverview && !isBoldTiles && (act === 'pillars' || act === 'spotlight'),
        isNight: keepSkyOverride && (useSkyOverride ? skyCfg.nightMode : config.theme === 'cyber'),
        isBoldTiles: isBoldTiles || useCustomLook,
        enableRestrainedBloom: styleWantsSubtleBloom,
        bloomEnabled: sceneLighting.bloomEnabled,
        bloomStrength: sceneLighting.bloomStrength,
        bloomRadius: sceneLighting.bloomRadius,
        bloomThreshold: sceneLighting.bloomThreshold,
        gradeContrast: sceneLighting.gradeContrast,
        gradeVibrance: sceneLighting.gradeVibrance,
        gradeWarmth: sceneLighting.gradeWarmth,
        gradeCoolShadows: sceneLighting.gradeCoolShadows,
        gradeVignetteStrength: sceneLighting.gradeVignetteStrength,
        sunScreenPos: [sunScreenX, sunScreenY],
        sunRaysStrength: sceneLighting.sunRaysStrength * rayForwardWeight,
        sunRayColorHex: sceneLighting.sunColorHex,
        motionBlurVelocity: motionBlurVel,
        isPlayingPlayback,
        isExport: Boolean(options?.isExport),
        onPrepareBloomExtract: prepareBloomExtract,
      });
    } else {
      renderer.render(scene, camera);
    }

    // Master 2D Compositor (sharp full-scene zoom-out during overview; blur only for final Subscribe outro)
    ctx2d.setTransform(1, 0, 0, 1, 0, 0);
    ctx2d.clearRect(0, 0, renderW, renderH);
    ctx2d.save();
    if (isOutro) {
      ctx2d.filter = 'blur(12px) brightness(0.75)';
    }
    ctx2d.drawImage(glCanvas, 0, 0, renderW, renderH);
    ctx2d.restore();
    ctx2d.setTransform(effectiveDpr, 0, 0, effectiveDpr, 0, 0);
    if (!isOutro && !activePostPipeline) {
      // Soft radial vignette fallback in Low direct-render mode so High and Low share framing contrast
      const vig = ctx2d.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.4,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.74
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(8, 15, 28, 0.13)');
      ctx2d.fillStyle = vig;
      ctx2d.fillRect(0, 0, width, height);
    }

    // Enforce >= 5% safe margins on every resolution (720p/1080p/4K) and aspect (16:9 & 9:16)
    const uiScale = Math.min(width, height) / 720;
    const safeX = Math.round(width * 0.05);
    const safeY = Math.round(height * 0.05);

    // Permanent Watermark in Top-Right 5% safe margin (computed first so top-left HUD never overlaps it)
    const wmText = config.watermark.trim() || 'Pixel AniStudio';
    const wmFontPx = Math.round(19 * uiScale);
    const wmIconW = Math.round(32 * uiScale);
    const wmIconH = Math.round(22 * uiScale);
    const wmGap = Math.round(10 * uiScale);
    ctx2d.save();
    ctx2d.font = `800 ${wmFontPx}px ${STUDIO_FONT}`;
    const wmTextW = Math.min(Math.round(205 * uiScale), ctx2d.measureText(wmText).width);
    const wmTotalW = wmIconW + wmGap + wmTextW;
    const wmX = width - safeX - wmTotalW;
    const wmY = safeY;
    ctx2d.fillStyle = '#ef4444';
    ctx2d.beginPath();
    ctx2d.roundRect(wmX, wmY, wmIconW, wmIconH, Math.round(6 * uiScale));
    ctx2d.fill();
    ctx2d.fillStyle = '#ffffff';
    ctx2d.beginPath();
    ctx2d.moveTo(wmX + wmIconW * 0.38, wmY + wmIconH * 0.25);
    ctx2d.lineTo(wmX + wmIconW * 0.38, wmY + wmIconH * 0.75);
    ctx2d.lineTo(wmX + wmIconW * 0.71, wmY + wmIconH * 0.5);
    ctx2d.closePath();
    ctx2d.fill();
    ctx2d.textAlign = 'left';
    ctx2d.textBaseline = 'middle';
    const isLightSky = pal.watermarkDarkText && !isOutro;
    ctx2d.shadowColor = isLightSky ? 'rgba(255,255,255,0.65)' : 'rgba(0,0,0,0.75)';
    ctx2d.shadowBlur = Math.round(6 * uiScale);
    ctx2d.shadowOffsetY = Math.round(2 * uiScale);
    ctx2d.fillStyle = isLightSky ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.95)';
    ctx2d.fillText(wmText, wmX + wmIconW + wmGap, wmY + wmIconH * 0.52, Math.round(205 * uiScale));
    ctx2d.restore();

    const topLeftMaxW = Math.max(Math.round(180 * uiScale), wmX - safeX - Math.round(24 * uiScale));
    const watermarkBounds = {
      x: wmX,
      y: wmY,
      width: wmTotalW,
      height: wmIconH + Math.round(4 * uiScale),
    };

    const titleCfg = resolveTitleOverlaySettings(activeConfig);
    const titlePhase = evaluateTitleOverlayPhase(t, activeTl.totalDuration, activeTl.outroStart, titleCfg);
    const pillRect = computePersistentPillLayout({
      title: config.title,
      canvasW: width,
      canvasH: height,
      safeX,
      safeY,
      uiScale,
      position: titleCfg.position,
      sizeScale: titleCfg.sizeScale,
      watermark: watermarkBounds,
      measureWidth: (txt, px) => {
        ctx2d.font = `800 ${px}px ${STUDIO_FONT}`;
        return ctx2d.measureText(txt).width;
      },
    });

    // Large centered upper-frame Intro Title Card (smoothly morphs into docked dark pill)
    if (titlePhase.introAlpha > 0.01 && config.title.trim()) {
      const introMaxW = Math.min(
        Math.round(width * (aspect < 1 ? 0.88 : 0.8)),
        width - safeX * 2
      );
      const idealIntroFont = Math.round((aspect < 1 ? 38 : 54) * uiScale * titleCfg.sizeScale);
      const minIntroFont = Math.max(15, Math.round(18 * uiScale));
      const introWrapped = fitTitleLinesWithoutTruncation(
        config.title,
        introMaxW,
        idealIntroFont,
        minIntroFont,
        (txt, px) => {
          ctx2d.font = `900 ${px}px ${BOLD_TILES_FONT}`;
          return ctx2d.measureText(txt).width;
        },
        2
      );

      if (introWrapped.lines.length > 0) {
        const allWords = introWrapped.lines.join(' ').split(' ');
        const highlightIdx = selectTitleHighlightWordIndex(allWords);
        const totalBlockH = introWrapped.lines.length * introWrapped.lineHeightPx;
        const baseIntroTopY = Math.max(
          safeY + watermarkBounds.height + Math.round(16 * uiScale),
          Math.round(height * (aspect < 1 ? 0.12 : 0.1))
        );
        const enterSlide = (1 - smoothstep(0, 0.32, t)) * -Math.round(18 * uiScale);
        const introCenterX = width * 0.5;
        const introCenterY = baseIntroTopY + totalBlockH * 0.5 + enterSlide;
        const pillCenterX = pillRect.x + pillRect.width * 0.5;
        const pillCenterY = pillRect.y + pillRect.height * 0.5;
        const drawCenterX = introCenterX + (pillCenterX - introCenterX) * titlePhase.morphT;
        const drawCenterY = introCenterY + (pillCenterY - introCenterY) * titlePhase.morphT;
        const morphScale = 1 - 0.58 * titlePhase.morphT;

        ctx2d.save();
        ctx2d.globalAlpha = clamp(titlePhase.introAlpha, 0, 1);
        ctx2d.translate(drawCenterX, drawCenterY);
        ctx2d.scale(morphScale, morphScale);
        ctx2d.font = `900 ${introWrapped.fontPx}px ${BOLD_TILES_FONT}`;
        ctx2d.textAlign = 'left';
        ctx2d.textBaseline = 'middle';
        ctx2d.lineJoin = 'round';
        ctx2d.miterLimit = 2;

        const spaceW = ctx2d.measureText(' ').width;
        const padWordX = Math.round(introWrapped.fontPx * 0.24);
        const padWordY = Math.round(introWrapped.fontPx * 0.14);
        const outlineW = Math.max(4, Math.round(introWrapped.fontPx * 0.14));

        let wordCounter = 0;
        introWrapped.lines.forEach((line, li) => {
          const words = line.split(' ');
          const wordWidths = words.map((w) => ctx2d.measureText(w).width);
          const lineW =
            wordWidths.reduce((s, w) => s + w, 0) + Math.max(0, words.length - 1) * spaceW;
          let curX = -lineW * 0.5;
          const lineY = -totalBlockH * 0.5 + (li + 0.5) * introWrapped.lineHeightPx;

          words.forEach((word, wi) => {
            const wWidth = wordWidths[wi];
            const isHi = wordCounter === highlightIdx;
            if (isHi) {
              ctx2d.save();
              ctx2d.fillStyle = '#dc2626';
              ctx2d.beginPath();
              ctx2d.roundRect(
                curX - padWordX * 0.7,
                lineY - introWrapped.fontPx * 0.56 - padWordY * 0.5,
                wWidth + padWordX * 1.4,
                introWrapped.fontPx * 1.1 + padWordY,
                Math.round(8 * uiScale)
              );
              ctx2d.fill();
              ctx2d.restore();
            }

            ctx2d.save();
            ctx2d.strokeStyle = '#09090b';
            ctx2d.lineWidth = outlineW;
            ctx2d.strokeText(word, curX, lineY);
            ctx2d.fillStyle = isHi ? '#ffffff' : titleCfg.textColor;
            ctx2d.fillText(word, curX, lineY);
            ctx2d.restore();

            curX += wWidth + spaceW;
            wordCounter += 1;
          });
        });

        if (titleCfg.subtitle) {
          const subIdealPx = Math.round((aspect < 1 ? 15 : 19) * uiScale * titleCfg.sizeScale);
          const subWrapped = fitTitleLinesWithoutTruncation(
            titleCfg.subtitle,
            introMaxW - Math.round(28 * uiScale),
            subIdealPx,
            Math.max(11, Math.round(11 * uiScale)),
            (txt, px) => {
              ctx2d.font = `700 ${px}px ${STUDIO_FONT}`;
              return ctx2d.measureText(txt).width;
            },
            1
          );
          if (subWrapped.lines[0]) {
            ctx2d.font = `700 ${subWrapped.fontPx}px ${STUDIO_FONT}`;
            const subPadX = Math.round(14 * uiScale);
            const subBoxH = Math.round(subWrapped.fontPx * 1.85);
            const subBoxW = Math.ceil(subWrapped.maxLineWidthPx) + subPadX * 2;
            const subTopY = totalBlockH * 0.5 + Math.round(10 * uiScale);
            ctx2d.fillStyle = 'rgba(9, 9, 11, 0.76)';
            ctx2d.beginPath();
            ctx2d.roundRect(-subBoxW * 0.5, subTopY, subBoxW, subBoxH, Math.round(8 * uiScale));
            ctx2d.fill();
            ctx2d.textAlign = 'center';
            ctx2d.textBaseline = 'middle';
            ctx2d.fillStyle = '#f4f4f5';
            ctx2d.fillText(subWrapped.lines[0], 0, subTopY + subBoxH * 0.52);
          }
        }
        ctx2d.restore();
      }
    }

    // Persistent top dark pill (zero truncation, 1-2 clean wrapped lines, clears watermark)
    if (titlePhase.pillAlpha > 0.01 && pillRect.lines.length > 0) {
      ctx2d.save();
      ctx2d.globalAlpha = clamp(titlePhase.pillAlpha, 0, 1);
      ctx2d.fillStyle = 'rgba(15, 23, 42, 0.80)';
      ctx2d.beginPath();
      ctx2d.roundRect(
        pillRect.x,
        pillRect.y,
        pillRect.width,
        pillRect.height,
        Math.round(10 * uiScale)
      );
      ctx2d.fill();
      ctx2d.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx2d.lineWidth = Math.max(1, uiScale);
      ctx2d.stroke();

      ctx2d.font = `800 ${pillRect.fontPx}px ${STUDIO_FONT}`;
      ctx2d.fillStyle = titleCfg.textColor;
      ctx2d.textAlign = 'left';
      ctx2d.textBaseline = 'middle';

      const contentH = pillRect.lines.length * pillRect.lineHeightPx;
      const startY = pillRect.y + (pillRect.height - contentH) * 0.5 + pillRect.lineHeightPx * 0.5;
      const textX = pillRect.x + Math.round(16 * uiScale);
      pillRect.lines.forEach((line, li) => {
        ctx2d.fillText(line, textX, startY + li * pillRect.lineHeightPx);
      });
      ctx2d.restore();
    }

    // Large golden 3D-style counter overlay during 5s Bold Tiles population opening (inside >= 5% safe zone)
    if (popOpeningState.visible && !isOutro) {
      ctx2d.save();
      ctx2d.globalAlpha = clamp(popOpeningState.alpha, 0, 1);
      const cntFontPx = Math.round((aspect < 1 ? 58 : 74) * uiScale);
      const subFontPx = Math.round((aspect < 1 ? 24 : 30) * uiScale);
      const cntY = height - safeY - Math.round(78 * uiScale);
      const subY = height - safeY - Math.round(28 * uiScale);

      ctx2d.textAlign = 'center';
      ctx2d.textBaseline = 'middle';
      ctx2d.lineJoin = 'round';
      ctx2d.miterLimit = 2;

      ctx2d.font = `900 ${cntFontPx}px ${BOLD_TILES_FONT}`;
      ctx2d.shadowColor = 'rgba(0,0,0,0.65)';
      ctx2d.shadowBlur = Math.round(10 * uiScale);
      ctx2d.shadowOffsetY = Math.round(4 * uiScale);
      ctx2d.strokeStyle = '#09090b';
      ctx2d.lineWidth = Math.max(8, Math.round(cntFontPx * 0.18));
      ctx2d.strokeText(popOpeningState.countLabel, width * 0.5, cntY, width - safeX * 2);
      ctx2d.shadowBlur = 0;
      ctx2d.shadowOffsetY = 0;
      ctx2d.fillStyle = '#ffd21f';
      ctx2d.fillText(popOpeningState.countLabel, width * 0.5, cntY, width - safeX * 2);

      ctx2d.font = `800 ${subFontPx}px ${BOLD_TILES_FONT}`;
      ctx2d.strokeStyle = '#09090b';
      ctx2d.lineWidth = Math.max(5, Math.round(subFontPx * 0.2));
      ctx2d.strokeText(popOpeningState.unitLabel, width * 0.5, subY, width - safeX * 2);
      ctx2d.fillStyle = '#ffffff';
      ctx2d.fillText(popOpeningState.unitLabel, width * 0.5, subY, width - safeX * 2);
      ctx2d.restore();
    }

    // Viewer prompt overlay anchored in TOP-LEFT below any persistent left pill so zero overlap ever happens
    const pillCoversTopLeft =
      titlePhase.pillAlpha > 0.05 && pillRect.x < safeX + topLeftMaxW && pillRect.y <= safeY + 20;
    const ctaTopY = pillCoversTopLeft
      ? pillRect.y + pillRect.height + Math.round(12 * uiScale)
      : safeY;
    if (
      isPillars &&
      activeTl.introDur <= 0 &&
      !config.closingSourceText?.trim() &&
      t >= Math.max(3.5, activeTl.pillarStart + 0.6)
    ) {
      const cycle = (t - Math.max(3.5, activeTl.pillarStart + 0.6)) % 14;
      if (cycle >= 2.2 && cycle < 7.8) {
        const localC = cycle - 2.2;
        const promptFull = config.ctaPrompt.trim().toUpperCase();
        const chars = Math.min(
          promptFull.length,
          Math.floor((localC / 1.45) * promptFull.length)
        );
        const blink = Math.floor(t * 3.5) % 2 === 0 ? '|' : '';
        const displayPrompt = `${promptFull.slice(0, chars)}${blink}`;
        const promptFontPx = Math.round((aspect < 1 ? 19 : 23) * uiScale);
        const lineH = Math.round(promptFontPx * 1.28);

        ctx2d.save();
        ctx2d.font = `800 ${promptFontPx}px ${STUDIO_FONT}`;
        ctx2d.textAlign = 'left';
        ctx2d.textBaseline = 'top';
        ctx2d.shadowColor = 'rgba(0,0,0,0.78)';
        ctx2d.shadowBlur = Math.round(8 * uiScale);
        ctx2d.shadowOffsetY = Math.round(2 * uiScale);
        ctx2d.fillStyle = '#ffffff';

        // Word-wrap up to 2 crisp lines inside topLeftMaxW so nothing clips or reaches watermark on 9:16
        const pWords = displayPrompt.split(' ');
        const pLines: string[] = [];
        let pCur = '';
        for (const w of pWords) {
          const tst = pCur ? `${pCur} ${w}` : w;
          if (ctx2d.measureText(tst).width > topLeftMaxW && pCur) {
            pLines.push(pCur);
            pCur = w;
          } else {
            pCur = tst;
          }
        }
        if (pCur) pLines.push(pCur);
        pLines.slice(0, 2).forEach((ln, li) => {
          ctx2d.fillText(ln, safeX, ctaTopY + li * lineH, topLeftMaxW);
        });
        ctx2d.restore();
      }
    }

    // Subtle bottom-left "NOT TO SCALE" (when non-linear/capped) or optional "TRUE SCALE" tag (default OFF)
    let ntsRect: ScreenRect | null = null;
    const showNotToScale =
      heightPlan.isNotToScale && heightPlan.showNotToScaleTag && !popOpeningState.visible && !isOutro;
    const showTrueScale =
      !heightPlan.isNotToScale &&
      heightPlan.isTrueScale &&
      heightPlan.showTrueScaleTag &&
      !popOpeningState.visible &&
      !isOutro;
    if (showNotToScale || showTrueScale) {
      const ntsFontPx = Math.max(11, Math.round(12 * uiScale));
      ctx2d.save();
      ctx2d.font = `700 ${ntsFontPx}px ${STUDIO_FONT}`;
      const label = showTrueScale ? 'TRUE SCALE' : 'NOT TO SCALE';
      const padX = Math.round(10 * uiScale);
      const boxH = Math.round(24 * uiScale);
      const boxW = Math.round(ctx2d.measureText(label).width) + padX * 2;
      const bx = safeX;
      const by = height - safeY - boxH;
      ntsRect = { x: bx, y: by, width: boxW, height: boxH };
      ctx2d.fillStyle = showTrueScale ? 'rgba(6, 78, 59, 0.72)' : 'rgba(9, 9, 11, 0.72)';
      ctx2d.strokeStyle = showTrueScale ? 'rgba(52, 211, 153, 0.45)' : 'rgba(255, 255, 255, 0.22)';
      ctx2d.lineWidth = Math.max(1, uiScale);
      ctx2d.beginPath();
      ctx2d.roundRect(bx, by, boxW, boxH, Math.round(6 * uiScale));
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.fillStyle = showTrueScale ? 'rgba(209, 250, 229, 0.95)' : 'rgba(244, 244, 245, 0.92)';
      ctx2d.textAlign = 'center';
      ctx2d.textBaseline = 'middle';
      ctx2d.fillText(label, bx + boxW * 0.5, by + boxH * 0.54);
      ctx2d.restore();
    }

    // Optional Info Corner Card (default OFF; 22% frame width, dark translucent, 1-2 lines, 3.5s slide-in)
    if (
      activeConfig.infoCardEnabled &&
      isPillars &&
      !isOverview &&
      !isOutro &&
      !popOpeningState.visible &&
      activeHeroIdx >= 0
    ) {
      const infoEval = evaluateInfoCardState({
        t,
        timeline: activeTl,
        items: activeConfig.items,
        activeIdx: activeHeroIdx,
        enabled: true,
        uiScale,
      });
      if (infoEval.visible && infoEval.text) {
        const cardW = Math.max(Math.round(170 * uiScale), Math.round(width * 0.22));
        const padX = Math.round(14 * uiScale);
        const padY = Math.round(10 * uiScale);
        const fontPx = Math.max(12, Math.round((aspect < 1 ? 13 : 14) * uiScale));
        const maxTextW = Math.max(80, cardW - padX * 2);

        ctx2d.save();
        ctx2d.font = `600 ${fontPx}px ${STUDIO_FONT}`;
        const rawWords = infoEval.text.split(/\s+/);
        const lines: string[] = [];
        let curLine = '';
        for (const w of rawWords) {
          const test = curLine ? `${curLine} ${w}` : w;
          if (ctx2d.measureText(test).width > maxTextW && curLine) {
            lines.push(curLine);
            curLine = w;
            if (lines.length === 1) {
              // Keep card strictly 1-2 lines; pack remaining neatly if needed
            }
          } else {
            curLine = test;
          }
        }
        if (curLine) lines.push(curLine);
        const drawLines = lines.slice(0, 2);
        const lineH = Math.round(fontPx * 1.32);
        const cardH = padY * 2 + drawLines.length * lineH;

        const hudReserved: ScreenRect[] = [watermarkBounds];
        if (titlePhase.pillAlpha > 0.05 && pillRect.lines.length > 0) {
          hudReserved.push({
            x: pillRect.x,
            y: pillRect.y,
            width: pillRect.width,
            height: pillRect.height,
          });
        }
        if (ntsRect) hudReserved.push(ntsRect);

        // Project focused pillar label bounding box to screen space to avoid ever covering it
        let focusedLabelRect: ScreenRect | null = null;
        if (activeRec && activeRec.root.visible) {
          const bp = activeRec.boldPanelData?.panel;
          const halfLblW = activeRec.dims.width * 0.52;
          const topYWorld = activeRec.topAssembly.position.y + (bp ? bp.panelTopOffset : -0.1);
          const botYWorld = Math.max(
            0,
            activeRec.topAssembly.position.y + (bp ? bp.panelBottomOffset : -4.2)
          );
          const frontZ = activeRec.dims.depth * 0.55;
          camera.updateMatrixWorld();
          let minSX = Infinity;
          let maxSX = -Infinity;
          let minSY = Infinity;
          let maxSY = -Infinity;
          for (const lx of [-halfLblW, halfLblW]) {
            for (const ly of [botYWorld, topYWorld]) {
              _vec3C
                .set(lx, ly, frontZ)
                .applyMatrix4(activeRec.root.matrixWorld)
                .project(camera);
              if (_vec3C.z >= -1 && _vec3C.z <= 1) {
                const sx = (_vec3C.x * 0.5 + 0.5) * width;
                const sy = (-_vec3C.y * 0.5 + 0.5) * height;
                minSX = Math.min(minSX, sx);
                maxSX = Math.max(maxSX, sx);
                minSY = Math.min(minSY, sy);
                maxSY = Math.max(maxSY, sy);
              }
            }
          }
          if (Number.isFinite(minSX) && maxSX > minSX && maxSY > minSY) {
            focusedLabelRect = {
              x: minSX,
              y: minSY,
              width: maxSX - minSX,
              height: maxSY - minSY,
            };
          }
        }

        const infoPlacement = resolveInfoCardPlacement({
          preferredCorner: normalizeInfoCardCorner(activeConfig.infoCardCorner),
          canvasW: width,
          canvasH: height,
          safeX,
          safeY,
          uiScale,
          cardW,
          cardH,
          hudReservedRects: hudReserved,
          focusedLabelRect,
        });

        const drawX = infoPlacement.rect.x + infoPlacement.slideDirSign * infoEval.slideOffsetPx;
        const drawY = infoPlacement.rect.y;
        ctx2d.globalAlpha = infoEval.alpha;
        ctx2d.shadowColor = 'rgba(0, 0, 0, 0.45)';
        ctx2d.shadowBlur = Math.round(14 * uiScale);
        ctx2d.shadowOffsetY = Math.round(4 * uiScale);
        ctx2d.fillStyle = 'rgba(12, 14, 18, 0.84)';
        ctx2d.beginPath();
        ctx2d.roundRect(drawX, drawY, cardW, cardH, Math.round(10 * uiScale));
        ctx2d.fill();
        ctx2d.shadowBlur = 0;
        ctx2d.shadowOffsetY = 0;
        ctx2d.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx2d.lineWidth = Math.max(1, uiScale);
        ctx2d.stroke();

        ctx2d.fillStyle = '#ffffff';
        ctx2d.textAlign = 'left';
        ctx2d.textBaseline = 'middle';
        const firstLineY = drawY + padY + lineH * 0.5;
        drawLines.forEach((ln, li) => {
          ctx2d.fillText(ln, drawX + padX, firstLineY + li * lineH, maxTextW);
        });
        ctx2d.restore();
      }
    }

    // Optional Closing Source attribution card during overview/outro
    const sourceCardText = config.closingSourceText?.trim();
    if (sourceCardText && (isOverview || isOutro)) {
      const showCenteredSourceCard = isOutro && t - activeTl.outroStart < Math.min(4.6, activeTl.outroDur * 0.56);
      ctx2d.save();
      const sFontPx = Math.round((showCenteredSourceCard ? (aspect < 1 ? 22 : 28) : (aspect < 1 ? 15 : 18)) * uiScale);
      ctx2d.font = `700 ${sFontPx}px ${STUDIO_FONT}`;
      const maxCardW = Math.min(Math.round(width * 0.86), width - safeX * 2);
      const padX = Math.round((showCenteredSourceCard ? 36 : 22) * uiScale);
      const maxTextW = maxCardW - padX * 2;
      const words = sourceCardText.split(/\s+/);
      const lines: string[] = [];
      let curLine = '';
      for (const w of words) {
        const tst = curLine ? `${curLine} ${w}` : w;
        if (ctx2d.measureText(tst).width > maxTextW && curLine) {
          lines.push(curLine);
          curLine = w;
        } else {
          curLine = tst;
        }
      }
      if (curLine) lines.push(curLine);
      const measuredLineW = lines.reduce((m, l) => Math.max(m, ctx2d.measureText(l).width), 0);
      const boxW = Math.min(maxCardW, Math.round(measuredLineW) + padX * 2);
      const lineH = Math.round(sFontPx * 1.38);
      const headerH = showCenteredSourceCard ? Math.round(40 * uiScale) : 0;
      const padY = Math.round((showCenteredSourceCard ? 28 : 14) * uiScale);
      const boxH = padY * 2 + headerH + lines.length * lineH;
      const bx = Math.round((width - boxW) * 0.5);
      const by = showCenteredSourceCard
        ? Math.round((height - boxH) * 0.5)
        : height - safeY - boxH;

      ctx2d.shadowColor = 'rgba(0,0,0,0.65)';
      ctx2d.shadowBlur = Math.round(24 * uiScale);
      ctx2d.shadowOffsetY = Math.round(8 * uiScale);
      ctx2d.fillStyle = showCenteredSourceCard ? 'rgba(9, 9, 11, 0.9)' : 'rgba(9, 9, 11, 0.82)';
      ctx2d.beginPath();
      ctx2d.roundRect(bx, by, boxW, boxH, Math.round(16 * uiScale));
      ctx2d.fill();
      ctx2d.shadowBlur = 0;
      ctx2d.shadowOffsetY = 0;

      ctx2d.strokeStyle = showCenteredSourceCard ? 'rgba(250, 204, 21, 0.72)' : 'rgba(255, 255, 255, 0.28)';
      ctx2d.lineWidth = Math.max(2, Math.round(2.5 * uiScale));
      ctx2d.stroke();

      ctx2d.textAlign = 'center';
      ctx2d.textBaseline = 'middle';
      if (showCenteredSourceCard) {
        const hdrFont = Math.round((aspect < 1 ? 15 : 18) * uiScale);
        ctx2d.font = `800 ${hdrFont}px ${BOLD_TILES_FONT}`;
        ctx2d.fillStyle = '#ffd21f';
        ctx2d.fillText(config.title.trim().toUpperCase(), width * 0.5, by + padY + headerH * 0.35, maxTextW);
        ctx2d.font = `700 ${sFontPx}px ${STUDIO_FONT}`;
      }
      ctx2d.fillStyle = '#ffffff';
      const firstLineY = by + padY + headerH + lineH * 0.5;
      lines.forEach((ln, li) => {
        ctx2d.fillText(ln, width * 0.5, firstLineY + li * lineH, maxTextW);
      });
      ctx2d.restore();
    }

    if (isOutro && !(sourceCardText && t - activeTl.outroStart < Math.min(4.6, activeTl.outroDur * 0.56))) {
      const ot = sourceCardText
        ? t - activeTl.outroStart - Math.min(4.6, activeTl.outroDur * 0.56)
        : t - activeTl.outroStart;
      const cx = width / 2;
      const cy = height / 2;
      const outroScale = clamp((width - safeX * 2) / 560, 0.72, 1.45) * Math.max(1, uiScale * 0.92);
      const drawBurst = (bx: number, by: number, progress: number, color: string) => {
        if (progress <= 0 || progress >= 1) return;
        ctx2d.save();
        ctx2d.globalAlpha = 1 - progress;
        ctx2d.fillStyle = color;
        for (let i = 0; i < 10; i++) {
          const ang = (i / 10) * Math.PI * 2;
          const dist = (36 + progress * 76) * outroScale;
          ctx2d.beginPath();
          ctx2d.arc(
            bx + Math.cos(ang) * dist,
            by + Math.sin(ang) * dist,
            5 * outroScale * (1 - progress * 0.5),
            0,
            Math.PI * 2
          );
          ctx2d.fill();
        }
        ctx2d.restore();
      };
      const drawPointer = (px: number, py: number, scale = 1) => {
        ctx2d.save();
        ctx2d.translate(px, py);
        ctx2d.scale(scale * outroScale, scale * outroScale);
        ctx2d.fillStyle = '#ffffff';
        ctx2d.strokeStyle = '#09090b';
        ctx2d.lineWidth = 3;
        ctx2d.beginPath();
        ctx2d.moveTo(0, 0);
        ctx2d.lineTo(0, 32);
        ctx2d.lineTo(9, 24);
        ctx2d.lineTo(17, 37);
        ctx2d.lineTo(23, 33);
        ctx2d.lineTo(15, 20);
        ctx2d.lineTo(26, 20);
        ctx2d.closePath();
        ctx2d.fill();
        ctx2d.stroke();
        ctx2d.restore();
      };

      ctx2d.save();
      ctx2d.textAlign = 'left';
      ctx2d.textBaseline = 'middle';
      ctx2d.shadowColor = 'rgba(0, 0, 0, 0.5)';
      ctx2d.shadowBlur = Math.round(12 * outroScale);
      if (ot < 1.35) {
        const active = ot > 0.55;
        const clickDip = ot > 0.45 && ot < 0.65 ? 0.84 : 1;
        ctx2d.save();
        ctx2d.translate(cx - 110 * outroScale, cy);
        ctx2d.scale(clickDip * outroScale, clickDip * outroScale);
        ctx2d.fillStyle = active ? '#2563eb' : '#ffffff';
        ctx2d.beginPath();
        ctx2d.roundRect(-42, -8, 20, 40, 4);
        ctx2d.fill();
        ctx2d.beginPath();
        ctx2d.moveTo(-16, -6);
        ctx2d.lineTo(-2, -34);
        ctx2d.lineTo(10, -34);
        ctx2d.lineTo(8, -10);
        ctx2d.lineTo(34, -10);
        ctx2d.lineTo(26, 32);
        ctx2d.lineTo(-16, 32);
        ctx2d.closePath();
        ctx2d.fill();
        ctx2d.restore();

        ctx2d.fillStyle = '#ffffff';
        ctx2d.font = `800 ${Math.round(52 * outroScale)}px ${STUDIO_FONT}`;
        ctx2d.fillText(active ? 'LIKED' : 'LIKE', cx - 45 * outroScale, cy + 4 * outroScale);
        if (active) drawBurst(cx - 110 * outroScale, cy, clamp((ot - 0.55) / 0.55, 0, 1), '#3b82f6');
        const curEase = smoothstep(0, 0.45, ot);
        drawPointer(cx + (-190 + curEase * 82) * outroScale, cy + (95 - curEase * 90) * outroScale, clickDip);
      } else if (ot < 2.85) {
        const lt = ot - 1.35;
        const active = lt > 0.55;
        const clickDip = lt > 0.45 && lt < 0.65 ? 0.9 : 1;
        ctx2d.save();
        ctx2d.translate(cx, cy);
        ctx2d.scale(clickDip * outroScale, clickDip * outroScale);
        ctx2d.fillStyle = active ? '#3f3f46' : '#dc2626';
        ctx2d.beginPath();
        ctx2d.roundRect(-195, -52, 390, 104, 18);
        ctx2d.fill();
        if (!active) {
          ctx2d.fillStyle = '#ffffff';
          ctx2d.beginPath();
          ctx2d.roundRect(-155, -24, 68, 48, 10);
          ctx2d.fill();
          ctx2d.fillStyle = '#dc2626';
          ctx2d.beginPath();
          ctx2d.moveTo(-129, -12);
          ctx2d.lineTo(-129, 12);
          ctx2d.lineTo(-108, 0);
          ctx2d.closePath();
          ctx2d.fill();
        }
        ctx2d.fillStyle = '#ffffff';
        ctx2d.textAlign = 'center';
        ctx2d.font = `800 38px ${STUDIO_FONT}`;
        ctx2d.fillText(active ? 'SUBSCRIBED' : 'SUBSCRIBE', active ? 0 : 28, 3);
        ctx2d.restore();
        if (active) drawBurst(cx, cy, clamp((lt - 0.55) / 0.55, 0, 1), '#ef4444');
        const curEase = smoothstep(0, 0.45, lt);
        drawPointer(cx + (-80 + curEase * 80) * outroScale, cy + (95 - curEase * 82) * outroScale, clickDip);
      } else {
        const lt = ot - 2.85;
        const shake = Math.sin(lt * 34) * 0.22;
        ctx2d.save();
        ctx2d.translate(cx - 140 * outroScale, cy);
        ctx2d.scale(outroScale, outroScale);
        ctx2d.rotate(shake);
        ctx2d.fillStyle = '#ffffff';
        ctx2d.beginPath();
        ctx2d.arc(0, -10, 22, Math.PI, Math.PI * 2);
        ctx2d.lineTo(26, 20);
        ctx2d.lineTo(-26, 20);
        ctx2d.closePath();
        ctx2d.fill();
        ctx2d.beginPath();
        ctx2d.arc(0, 26, 8, 0, Math.PI);
        ctx2d.fill();
        ctx2d.restore();
        ctx2d.fillStyle = '#ffffff';
        ctx2d.font = `800 ${Math.round(44 * outroScale)}px ${STUDIO_FONT}`;
        ctx2d.fillText('GET NOTIFIED', cx - 80 * outroScale, cy + 4 * outroScale, width - safeX * 2 - 70 * outroScale);
        drawBurst(cx - 140 * outroScale, cy, clamp((lt - 0.2) / 0.6, 0, 1), '#facc15');
      }
      ctx2d.restore();
    }
  };

  const renderAtTimeAsync = async (t: number, cameraControl?: CameraControlSettings) => {
    if (cameraControl) {
      activeCameraControl = { ...cameraControl };
    }
    const camFrame = evaluateStyledCameraAtTime(
      t,
      activeConfig,
      activeTl,
      targetHeights,
      placements,
      activeConfig.items,
      activeConfig.cameraLayout,
      activeConfig.scaleIntro.enabled,
      aspect,
      widthScales,
      activeCameraControl,
      compiledCameraPath
    );
    _vec3A.set(...camFrame.pose.pos);
    camera.position.copy(_vec3A);
    pillarRecords.forEach((rec, i) => {
      const start = activeTl.slotStarts[i];
      rec.root.visible =
        activeTl.introDur > 0 ||
        !(i === 0 && t < start) ||
        (isBoldTiles && activeTl.scaleDur >= 4.5 && t >= start - 1.25);
    });
    syncActiveVideoPool(t);

    if (activeVideoPool.size > 0) {
      await Promise.all(
        Array.from(activeVideoPool.entries()).map(async ([idx, vEntry]) => {
          if (vEntry.failed) return;
          const vid = vEntry.video;
          if (vid.readyState < 2) {
            await new Promise<void>((resolve) => {
              let done = false;
              const finish = () => {
                if (done) return;
                done = true;
                vid.removeEventListener('loadeddata', finish);
                vid.removeEventListener('error', finish);
                resolve();
              };
              vid.addEventListener('loadeddata', finish, { once: true });
              vid.addEventListener('error', finish, { once: true });
              setTimeout(finish, 450);
            });
          }
          if (vEntry.failed || vid.readyState < 1) return;
          const rec = pillarRecords[idx];
          const safeVideoDuration = (() => {
            if (Number.isFinite(vid.duration) && vid.duration > 0.05) return vid.duration;
            try {
              if (vid.seekable && vid.seekable.length > 0) {
                const end = vid.seekable.end(vid.seekable.length - 1);
                if (Number.isFinite(end) && end > 0.05) return end;
              }
            } catch {
              // Ignore seekable read failures
            }
            return 10;
          })();
          const targetSec = computePillarVideoTargetTime({
            sceneTime: t,
            revealStart: activeTl.slotStarts[idx] ?? activeTl.pillarStart,
            trimStart: rec.entry.videoTrimStart,
            trimEnd: rec.entry.videoTrimEnd,
            videoDuration: safeVideoDuration,
            speed: rec.entry.videoSpeed,
            loop: rec.entry.videoLoop,
            freezeLastFrame: rec.entry.videoFreezeLastFrame,
          });
          if (Math.abs(vid.currentTime - targetSec) > 0.012 || vid.seeking) {
            await new Promise<void>((resolve) => {
              let done = false;
              const finish = () => {
                if (done) return;
                done = true;
                vid.removeEventListener('seeked', finish);
                vid.removeEventListener('error', finish);
                resolve();
              };
              vid.addEventListener('seeked', finish, { once: true });
              vid.addEventListener('error', finish, { once: true });
              try {
                vid.currentTime = targetSec;
              } catch {
                finish();
              }
              setTimeout(finish, 220);
            });
          }
          rec.portraitDirty = true;
        })
      );
    }

    renderAtTime(t, cameraControl);
  };

  const whenReady = async () => {
    if (typeof document !== 'undefined' && 'fonts' in document) {
      await document.fonts.ready;
    }
    if (postPipeline) {
      await postPipeline.whenReady();
    }
  };

  return {
    renderAtTime,
    renderAtTimeAsync,
    setCameraControl,
    setCameraConfig,
    setShowCameraPath,
    getCompiledCameraPath,
    setSceneLighting,
    setLightingAndEffects,
    setPlaybackActive,
    setAudioMuted,
    setDynamicResolutionScale,
    setCameraOnlyPreview,
    whenReady,
    isSoftwareGl,
    renderer,
    dispose: () => {
      disposedEngine = true;
      if (pausedRedrawRaf) {
        cancelAnimationFrame(pausedRedrawRaf);
        pausedRedrawRaf = 0;
      }
      for (const vEntry of activeVideoPool.values()) {
        releaseVideoEntry(vEntry);
      }
      activeVideoPool.clear();
      clearPathOverlayChildren();
      displacedGeoPool.forEach((entry) => entry.geo.dispose());
      displacedGeoPool.clear();
      disposables.forEach((d) => d.dispose());
      geometryPool.clear();
      flagTexPool.clear();
      renderer.renderLists.dispose();
      renderer.dispose();
    },
  };
}
