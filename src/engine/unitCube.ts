import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BOLD_TILES_FONT } from './textures';
import { clamp, type TimelineInfo } from '../utils/timeline';

export interface UnitCubeIntroController {
  group: THREE.Group;
  updateAtTime: (t: number, tl: TimelineInfo) => boolean;
}

/**
 * Generates a crisp front-face label texture matching the Bold Tiles pillar label style.
 */
export function createUnitCubeLabelTexture(
  primaryText: string,
  secondaryText?: string,
  maxAniso = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  // Subtle dark rounded inset plate for high legibility on glossy ceramic cubes
  ctx.fillStyle = 'rgba(9, 14, 26, 0.88)';
  ctx.beginPath();
  ctx.roundRect(28, 72, 456, 368, 36);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 210, 31, 0.88)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(36, 80, 440, 352, 30);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const cleanPrimary = primaryText.trim().toUpperCase();
  const cleanSecondary = (secondaryText ?? '').trim().toUpperCase();

  if (cleanSecondary) {
    ctx.fillStyle = '#ffd21f';
    ctx.font = `900 ${cleanPrimary.length > 8 ? 84 : 112}px ${BOLD_TILES_FONT}`;
    ctx.fillText(cleanPrimary, 256, 216, 412);

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${cleanSecondary.length > 12 ? 42 : 54}px ${BOLD_TILES_FONT}`;
    ctx.fillText(cleanSecondary, 256, 336, 412);
  } else {
    const words = cleanPrimary.split(/\s+/);
    if (words.length >= 2 && cleanPrimary.length > 7) {
      ctx.fillStyle = '#ffd21f';
      ctx.font = `900 128px ${BOLD_TILES_FONT}`;
      ctx.fillText(words[0], 256, 206, 412);

      const rest = words.slice(1).join(' ');
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${rest.length > 10 ? 52 : 66}px ${BOLD_TILES_FONT}`;
      ctx.fillText(rest, 256, 336, 412);
    } else {
      ctx.fillStyle = '#ffd21f';
      ctx.font = `900 ${cleanPrimary.length > 6 ? 96 : 128}px ${BOLD_TILES_FONT}`;
      ctx.fillText(cleanPrimary, 256, 258, 412);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates a small crisp badge texture (e.g. "x2", "x5", "x10", "x25", or "+5.3M").
 */
export function createUnitTagTexture(
  text: string,
  fgColor = '#ffd21f',
  borderColor = 'rgba(255, 210, 31, 0.85)',
  maxAniso = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 384, 128);

  ctx.fillStyle = 'rgba(9, 14, 26, 0.90)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 360, 104, 22);
  ctx.fill();

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(16, 16, 352, 96, 19);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fgColor;
  ctx.font = `900 ${text.length > 8 ? 50 : 64}px ${BOLD_TILES_FONT}`;
  ctx.fillText(text, 192, 66, 324);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export interface UnitCubeMaterialOptions {
  baseHex?: string;
  roughness?: number;
  metalness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  envMapIntensity?: number;
  normalScale?: number;
  transparent?: boolean;
  opacity?: number;
  emissiveHex?: string;
  emissiveMap?: THREE.Texture;
  emissiveIntensity?: number;
  tintPaletteStacks?: boolean;
}

function makeCubeStackMaterial(
  baseColorHex: string,
  tileMap: THREE.Texture,
  tileNormal: THREE.Texture,
  tileRough: THREE.Texture,
  disposables: Array<{ dispose: () => void }>,
  styleOpts?: UnitCubeMaterialOptions,
  forceTintColor?: string
): THREE.MeshPhysicalMaterial {
  const effColor = forceTintColor ?? styleOpts?.baseHex ?? baseColorHex;
  const effRoughness = styleOpts?.roughness ?? 0.34;
  const effMetalness = styleOpts?.metalness ?? 0.08;
  const effClearcoat = styleOpts?.clearcoat ?? 0.65;
  const effClearcoatRough = styleOpts?.clearcoatRoughness ?? 0.14;
  const effEnv = styleOpts?.envMapIntensity ?? 0.45;
  const effNormal = styleOpts?.normalScale ?? 0.45;
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(effColor),
    map: tileMap,
    normalMap: tileNormal,
    normalScale: new THREE.Vector2(effNormal, effNormal),
    roughnessMap: tileRough,
    roughness: effRoughness,
    metalness: effMetalness,
    clearcoat: effClearcoat,
    clearcoatRoughness: effClearcoatRough,
    envMapIntensity: effEnv,
    transparent: Boolean(styleOpts?.transparent),
    opacity: styleOpts?.opacity ?? 1,
    ...(styleOpts?.emissiveMap
      ? {
          emissive: new THREE.Color(styleOpts.emissiveHex ?? effColor),
          emissiveMap: styleOpts.emissiveMap,
          emissiveIntensity: styleOpts.emissiveIntensity ?? 1.0,
        }
      : styleOpts?.emissiveHex
        ? {
            emissive: new THREE.Color(styleOpts.emissiveHex),
            emissiveIntensity: styleOpts.emissiveIntensity ?? 0.12,
          }
        : {}),
  });
  disposables.push(mat);
  return mat;
}

/**
 * Computes exact layout X positions for the 5-stack Unit Cube Intro scale ladder (relative to origin).
 */
export function computeUnitLadderLayout(s0: number): {
  x1: number;
  x2: number;
  x5: number;
  x10: number;
  x25: number;
  totalSpan: number;
} {
  const gap = Math.max(0.8, s0 * 0.65);
  const x1 = 0;
  const x2 = x1 + s0 * 0.5 + gap + s0 * 0.5;
  const x5 = x2 + s0 * 0.5 + gap + s0 * 0.5;
  // x10 is a 2-wide × 5-tall block of exact s0 cubes
  const x10 = x5 + s0 * 0.5 + gap + s0 * 1.0;
  // x25 is a 5-wide × 5-tall block of exact s0 cubes
  const x25 = x10 + s0 * 1.0 + gap + s0 * 2.5;
  const totalSpan = x25 + s0 * 2.5;
  return { x1, x2, x5, x10, x25, totalSpan };
}

/**
 * Builds the persistent small Reference Cube placed at the start of the pillar row.
 */
export function buildReferenceCube(
  side: number,
  unitLabel: string,
  tileMap: THREE.Texture,
  tileNormal: THREE.Texture,
  tileRough: THREE.Texture,
  shadowDiscGeo: THREE.PlaneGeometry,
  shadowDiscMat: THREE.Material,
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
  styleOpts?: UnitCubeMaterialOptions
): THREE.Group {
  const group = new THREE.Group();
  const mat = makeCubeStackMaterial('#2563eb', tileMap, tileNormal, tileRough, disposables, styleOpts);
  const cubeGeo = new RoundedBoxGeometry(side, side, side, 2, Math.min(0.08, side * 0.04));
  const cubeMesh = new THREE.Mesh(cubeGeo, mat);
  cubeMesh.position.y = side * 0.5;
  cubeMesh.castShadow = true;
  cubeMesh.receiveShadow = true;

  const labelTex = createUnitCubeLabelTexture(unitLabel, '1 CUBE', maxAniso);
  const labelGeo = new THREE.PlaneGeometry(side * 0.88, side * 0.88);
  const labelMat = new THREE.MeshBasicMaterial({
    map: labelTex,
    transparent: true,
    toneMapped: false,
  });
  const labelMesh = new THREE.Mesh(labelGeo, labelMat);
  labelMesh.position.set(0, side * 0.5, side * 0.5 + 0.025);
  labelMesh.renderOrder = 2;

  const topTagTex = createUnitTagTexture('UNIT', '#ffffff', 'rgba(255, 210, 31, 0.9)', maxAniso);
  const tagW = Math.max(1.2, side * 0.72);
  const tagH = tagW * (128 / 384);
  const topTagGeo = new THREE.PlaneGeometry(tagW, tagH);
  const topTagMat = new THREE.MeshBasicMaterial({
    map: topTagTex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const topTagMesh = new THREE.Mesh(topTagGeo, topTagMat);
  topTagMesh.position.set(0, side + tagH * 0.75, 0);
  topTagMesh.renderOrder = 3;

  const shadow = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(side * 1.45, side * 1.45, 1);
  shadow.position.y = 0.015;
  shadow.userData.skipDofDepth = true;

  group.add(shadow, cubeMesh, labelMesh, topTagMesh);
  disposables.push(cubeGeo, labelTex, labelGeo, labelMat, topTagTex, topTagGeo, topTagMat);
  return group;
}

/**
 * Builds the 5-second Unit Cube Intro sequence:
 *  - Starts close on the Unit Cube alone on the floor (x1)
 *  - Multiples pop in beside it in quick succession as stacks of exact s0 cubes: x2, x5, x10, x25
 *  - Each stack displays its crisp label above and/or front face
 */
export function buildUnitCubeIntroLadder(
  originX: number,
  side: number,
  unitLabel: string,
  tileMap: THREE.Texture,
  tileNormal: THREE.Texture,
  tileRough: THREE.Texture,
  shadowDiscGeo: THREE.PlaneGeometry,
  shadowDiscMat: THREE.Material,
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
  styleOpts?: UnitCubeMaterialOptions
): UnitCubeIntroController {
  const group = new THREE.Group();
  group.position.set(originX, 0, 0);

  const layout = computeUnitLadderLayout(side);
  const cubeGeo = new RoundedBoxGeometry(
    side * 0.985,
    side * 0.985,
    side * 0.985,
    2,
    Math.min(0.06, side * 0.035)
  );
  disposables.push(cubeGeo);

  const stackDefs: Array<{
    key: string;
    x: number;
    cols: number;
    rows: number;
    label: string;
    color: string;
    appearNorm: number; // 0..1 within tl.scaleDur
    frontUnitLabel?: boolean;
  }> = [
    { key: 'x1', x: layout.x1, cols: 1, rows: 1, label: '×1', color: '#2563eb', appearNorm: 0.0, frontUnitLabel: true },
    { key: 'x2', x: layout.x2, cols: 1, rows: 2, label: '×2', color: '#0284c7', appearNorm: 0.18 },
    { key: 'x5', x: layout.x5, cols: 1, rows: 5, label: '×5', color: '#16a34a', appearNorm: 0.34 },
    { key: 'x10', x: layout.x10, cols: 2, rows: 5, label: '×10', color: '#eab308', appearNorm: 0.50 },
    { key: 'x25', x: layout.x25, cols: 5, rows: 5, label: '×25', color: '#dc2626', appearNorm: 0.66 },
  ];

  const stacks: Array<{ root: THREE.Group; appearNorm: number; popDur: number }> = [];

  for (const def of stackDefs) {
    const stackGroup = new THREE.Group();
    stackGroup.position.set(def.x, 0, 0);

    const stackTint = styleOpts?.tintPaletteStacks === false ? styleOpts?.baseHex : def.color;
    const mat = makeCubeStackMaterial(
      def.color,
      tileMap,
      tileNormal,
      tileRough,
      disposables,
      styleOpts,
      stackTint
    );
    const totalCount = def.cols * def.rows;
    const inst = new THREE.InstancedMesh(cubeGeo, mat, totalCount);
    inst.castShadow = true;
    inst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    let idx = 0;
    const halfCols = (def.cols - 1) * 0.5;
    for (let r = 0; r < def.rows; r++) {
      for (let c = 0; c < def.cols; c++) {
        dummy.position.set((c - halfCols) * side, (r + 0.5) * side, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    stackGroup.add(inst);

    const shadow = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(def.cols * side + 0.9, side * 1.45, 1);
    shadow.position.y = 0.015;
    shadow.userData.skipDofDepth = true;
    stackGroup.add(shadow);

    // Front face label on the x1 Unit Cube
    if (def.frontUnitLabel) {
      const fTex = createUnitCubeLabelTexture(unitLabel, '1 CUBE', maxAniso);
      const fGeo = new THREE.PlaneGeometry(side * 0.88, side * 0.88);
      const fMat = new THREE.MeshBasicMaterial({
        map: fTex,
        transparent: true,
        toneMapped: false,
      });
      const fMesh = new THREE.Mesh(fGeo, fMat);
      fMesh.position.set(0, side * 0.5, side * 0.5 + 0.028);
      fMesh.renderOrder = 2;
      stackGroup.add(fMesh);
      disposables.push(fTex, fGeo, fMat);
    }

    // Top multiplier badge (e.g. "×1", "×2", "×5", "×10", "×25")
    const tagTex = createUnitTagTexture(
      def.key === 'x1' ? unitLabel : def.label,
      def.key === 'x1' ? '#ffffff' : '#ffd21f',
      def.key === 'x1' ? 'rgba(96, 165, 250, 0.95)' : 'rgba(255, 210, 31, 0.9)',
      maxAniso
    );
    const tagW = Math.max(1.8, Math.min(4.8, side * (def.cols >= 5 ? 1.85 : def.cols >= 2 ? 1.35 : 0.95)));
    const tagH = tagW * (128 / 384);
    const tagGeo = new THREE.PlaneGeometry(tagW, tagH);
    const tagMat = new THREE.MeshBasicMaterial({
      map: tagTex,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const tagMesh = new THREE.Mesh(tagGeo, tagMat);
    tagMesh.position.set(0, def.rows * side + tagH * 0.72 + 0.15, 0);
    tagMesh.renderOrder = 3;
    stackGroup.add(tagMesh);

    disposables.push(tagTex, tagGeo, tagMat);
    group.add(stackGroup);
    stacks.push({
      root: stackGroup,
      appearNorm: def.appearNorm,
      popDur: def.appearNorm === 0 ? 0.01 : 0.12,
    });
  }

  const updateAtTime = (t: number, tl: TimelineInfo): boolean => {
    const scaleDur = Math.max(0.5, tl.pillarStart);
    const visible = t < tl.pillarStart + 0.05;
    group.visible = visible;
    if (!visible) return false;

    const s = clamp(t / scaleDur, 0, 1);
    for (const st of stacks) {
      if (st.appearNorm === 0) {
        st.root.visible = true;
        st.root.scale.set(1, 1, 1);
        continue;
      }
      if (s < st.appearNorm) {
        st.root.visible = false;
      } else {
        st.root.visible = true;
        const p = clamp((s - st.appearNorm) / st.popDur, 0, 1);
        // Springy overshoot scale-in from floor
        const easeOut = 1 - Math.pow(1 - p, 3);
        const overshoot = p < 1 ? 1 + Math.sin(p * Math.PI) * 0.1 * (1 - p) : 1;
        const scY = Math.max(0.01, easeOut * overshoot);
        const scXZ = Math.max(0.01, 0.75 + 0.25 * easeOut);
        st.root.scale.set(scXZ, scY, scXZ);
      }
    }
    return true;
  };

  return { group, updateAtTime };
}
