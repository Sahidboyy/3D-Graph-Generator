import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BOLD_TILES_FONT } from './textures';
import { clamp, smoothstep, type TimelineInfo } from '../utils/timeline';

export interface BoldTilesOpeningState {
  visible: boolean;
  countLabel: string;
  unitLabel: string;
  alpha: number;
}

export interface BoldTilesPopulationOpening {
  group: THREE.Group;
  updateAtTime: (t: number, tl: TimelineInfo) => BoldTilesOpeningState;
}

function createSimplePersonGroup(
  bodyMat: THREE.Material,
  headMat: THREE.Material,
  legMat: THREE.Material,
  shadowGeo: THREE.PlaneGeometry,
  shadowMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const g = new THREE.Group();

  const legGeo = new THREE.CapsuleGeometry(0.085, 0.52, 4, 8);
  const torsoGeo = new THREE.CapsuleGeometry(0.16, 0.44, 6, 10);
  const armGeo = new THREE.CapsuleGeometry(0.055, 0.42, 4, 8);
  const headGeo = new THREE.SphereGeometry(0.165, 12, 12);
  disposables.push(legGeo, torsoGeo, armGeo, headGeo);

  const legL = new THREE.Mesh(legGeo, legMat);
  legL.position.set(-0.095, 0.36, 0);
  legL.castShadow = true;

  const legR = new THREE.Mesh(legGeo, legMat);
  legR.position.set(0.095, 0.36, 0);
  legR.castShadow = true;

  const torso = new THREE.Mesh(torsoGeo, bodyMat);
  torso.position.set(0, 1.02, 0);
  torso.scale.set(1.12, 1.0, 0.72);
  torso.castShadow = true;

  const armL = new THREE.Mesh(armGeo, bodyMat);
  armL.position.set(-0.245, 0.98, 0);
  armL.rotation.z = 0.08;
  armL.castShadow = true;

  const armR = new THREE.Mesh(armGeo, bodyMat);
  armR.position.set(0.245, 0.98, 0);
  armR.rotation.z = -0.08;
  armR.castShadow = true;

  const head = new THREE.Mesh(headGeo, headMat);
  head.position.set(0, 1.56, 0);
  head.castShadow = true;

  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(0.95, 0.75, 1);
  shadow.position.y = 0.012;
  shadow.userData.skipDofDepth = true;

  g.add(shadow, legL, legR, torso, armL, armR, head);
  return g;
}

function createMillionBlockPlaqueTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(12, 12, 744, 488, 36);
  ctx.fill();

  ctx.strokeStyle = '#ffd21f';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(18, 18, 732, 476, 32);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#ffd21f';
  ctx.font = `900 124px ${BOLD_TILES_FONT}`;
  ctx.fillText('1,000,000', 384, 210, 680);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 72px ${BOLD_TILES_FONT}`;
  ctx.fillText('PEOPLE', 384, 345, 640);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the 5-second Population scale opening stage for Bold Tiles:
 *  - Stage 1: 1 simple person figure at (12.0, 0, 0.5)
 *  - Stage 2: 1,000 instanced simple person figures centered at (18.5, 0, -0.4)
 *  - Stage 3: Monument block representing 1,000,000 people at (29.0, 0, -1.0)
 */
export function buildBoldTilesPopulationOpening(
  disposables: Array<{ dispose: () => void }>,
  tileMap: THREE.Texture,
  tileNormal: THREE.Texture,
  tileRough: THREE.Texture,
  shadowDiscGeo: THREE.PlaneGeometry,
  shadowDiscMat: THREE.Material
): BoldTilesPopulationOpening {
  const group = new THREE.Group();

  // Shared figure materials
  const heroBodyMat = new THREE.MeshPhysicalMaterial({
    color: '#2563eb',
    roughness: 0.35,
    metalness: 0.15,
    clearcoat: 0.4,
  });
  const heroLegMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.55,
    metalness: 0.1,
  });
  const heroHeadMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.32,
    metalness: 0.1,
  });
  disposables.push(heroBodyMat, heroLegMat, heroHeadMat);

  // 1) Single Person Figure at (16.5, 0, 0.5)
  const singlePerson = createSimplePersonGroup(
    heroBodyMat,
    heroHeadMat,
    heroLegMat,
    shadowDiscGeo,
    shadowDiscMat,
    disposables
  );
  singlePerson.position.set(16.5, 0, 0.5);
  group.add(singlePerson);

  // 2) 1,000 Simple Person Figures using THREE.InstancedMesh (bodies + heads = 2 draw calls)
  const TOTAL_CROWD = 1000;
  const instBodyGeo = new THREE.CapsuleGeometry(0.145, 0.88, 4, 8);
  instBodyGeo.translate(0, 0.62, 0);
  const instHeadGeo = new THREE.SphereGeometry(0.155, 8, 8);
  instHeadGeo.translate(0, 1.38, 0);

  const instBodyMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.42,
    metalness: 0.12,
  });
  const instHeadMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.35,
    metalness: 0.08,
  });
  disposables.push(instBodyGeo, instHeadGeo, instBodyMat, instHeadMat);

  const crowdBodyMesh = new THREE.InstancedMesh(instBodyGeo, instBodyMat, TOTAL_CROWD);
  const crowdHeadMesh = new THREE.InstancedMesh(instHeadGeo, instHeadMat, TOTAL_CROWD);
  crowdBodyMesh.castShadow = true;
  crowdBodyMesh.receiveShadow = true;
  crowdHeadMesh.castShadow = true;

  // Center at (23.0, 0, -0.4): 40 cols x 25 rows = 1,000 figures cleanly spaced
  const cols = 40;
  const rows = 25;
  const stepX = 0.34;
  const stepZ = 0.38;
  const crowdOriginX = 23.0;
  const crowdOriginZ = -0.4;

  // Order coordinates front-to-back & center-outward so crowd expands organically as camera pulls back
  const placements: Array<{ x: number; z: number; dist: number; tint: string }> = [];
  const palette = ['#2563eb', '#dc2626', '#16a34a', '#ea580c', '#0284c7', '#f59e0b'];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lx = (c - (cols - 1) * 0.5) * stepX;
      const lz = (r - (rows - 1) * 0.5) * stepZ;
      const jitterX = Math.sin(r * 13.7 + c * 5.3) * 0.04;
      const jitterZ = Math.cos(r * 7.1 + c * 11.9) * 0.04;
      const dist = Math.hypot(lx * 0.8, lz);
      placements.push({
        x: crowdOriginX + lx + jitterX,
        z: crowdOriginZ + lz + jitterZ,
        dist,
        tint: palette[(r * 7 + c * 3) % palette.length],
      });
    }
  }
  placements.sort((a, b) => a.dist - b.dist);

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  for (let i = 0; i < TOTAL_CROWD; i++) {
    const p = placements[i];
    const scaleH = 0.94 + ((i * 37) % 13) * 0.01;
    dummy.position.set(p.x, 0, p.z);
    dummy.scale.set(1, scaleH, 1);
    dummy.updateMatrix();
    crowdBodyMesh.setMatrixAt(i, dummy.matrix);
    crowdHeadMesh.setMatrixAt(i, dummy.matrix);
    colorTmp.set(p.tint);
    crowdBodyMesh.setColorAt(i, colorTmp);
  }
  crowdBodyMesh.instanceMatrix.needsUpdate = true;
  crowdHeadMesh.instanceMatrix.needsUpdate = true;
  if (crowdBodyMesh.instanceColor) crowdBodyMesh.instanceColor.needsUpdate = true;
  crowdBodyMesh.computeBoundingSphere();
  crowdHeadMesh.computeBoundingSphere();

  const crowdShadow = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
  crowdShadow.rotation.x = -Math.PI / 2;
  crowdShadow.scale.set(15.5, 11.2, 1);
  crowdShadow.position.set(crowdOriginX, 0.011, crowdOriginZ);
  crowdShadow.userData.skipDofDepth = true;

  group.add(crowdShadow, crowdBodyMesh, crowdHeadMesh);

  // 3) Monument Block representing 1,000,000 People at (34.0, 0, -1.0)
  const millionGroup = new THREE.Group();
  millionGroup.position.set(34.0, 0, -1.0);

  const blockSize = 5.2;
  const blockGeo = new RoundedBoxGeometry(blockSize, blockSize, blockSize, 2, 0.14);
  const blockTex = tileMap.clone();
  blockTex.wrapS = THREE.RepeatWrapping;
  blockTex.wrapT = THREE.RepeatWrapping;
  blockTex.repeat.set(blockSize / 1.6, blockSize / 1.6);
  blockTex.needsUpdate = true;

  const blockNorm = tileNormal.clone();
  blockNorm.wrapS = THREE.RepeatWrapping;
  blockNorm.wrapT = THREE.RepeatWrapping;
  blockNorm.repeat.set(blockSize / 1.6, blockSize / 1.6);
  blockNorm.needsUpdate = true;

  const blockRough = tileRough.clone();
  blockRough.wrapS = THREE.RepeatWrapping;
  blockRough.wrapT = THREE.RepeatWrapping;
  blockRough.repeat.set(blockSize / 1.6, blockSize / 1.6);
  blockRough.needsUpdate = true;

  const blockMat = new THREE.MeshPhysicalMaterial({
    color: '#1d4ed8',
    map: blockTex,
    normalMap: blockNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: blockRough,
    metalness: 0.35,
    roughness: 0.3,
    clearcoat: 0.5,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.9,
  });
  const blockMesh = new THREE.Mesh(blockGeo, blockMat);
  blockMesh.position.y = blockSize * 0.5;
  blockMesh.castShadow = true;
  blockMesh.receiveShadow = true;

  const plaqueTex = createMillionBlockPlaqueTexture();
  const plaqueGeo = new THREE.PlaneGeometry(blockSize * 0.78, blockSize * 0.52);
  const plaqueMat = new THREE.MeshBasicMaterial({
    map: plaqueTex,
    transparent: true,
    toneMapped: false,
  });
  const plaqueMesh = new THREE.Mesh(plaqueGeo, plaqueMat);
  plaqueMesh.position.set(0, blockSize * 0.5, blockSize * 0.5 + 0.025);

  const blockShadow = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
  blockShadow.rotation.x = -Math.PI / 2;
  blockShadow.scale.set(blockSize + 1.8, blockSize + 1.8, 1);
  blockShadow.position.y = 0.011;
  blockShadow.userData.skipDofDepth = true;

  millionGroup.add(blockShadow, blockMesh, plaqueMesh);
  group.add(millionGroup);

  disposables.push(
    blockGeo,
    blockTex,
    blockNorm,
    blockRough,
    blockMat,
    plaqueTex,
    plaqueGeo,
    plaqueMat
  );

  const updateAtTime = (t: number, tl: TimelineInfo): BoldTilesOpeningState => {
    const endHideTime = tl.pillarStart + 0.45;
    if (t >= endHideTime) {
      group.visible = false;
      return { visible: false, countLabel: '', unitLabel: '', alpha: 0 };
    }

    group.visible = true;

    // 0..1.1s: 1 person -> 1.1..2.65s: 1,000 instanced crowd -> 2.65..4.1s: 1,000,000 block -> 4.1..5.0s: glide to Pillar 0
    const dur = Math.max(1.0, tl.pillarStart);
    const s = clamp(t / dur, 0, 1);

    const crowdAppear = smoothstep(0.18, 0.52, s);
    const visibleInstances = s < 0.18 ? 0 : Math.max(1, Math.round(crowdAppear * TOTAL_CROWD));
    crowdBodyMesh.count = visibleInstances;
    crowdHeadMesh.count = visibleInstances;
    crowdShadow.visible = visibleInstances > 20;

    const blockAppear = smoothstep(0.5, 0.78, s);
    millionGroup.visible = blockAppear > 0.005;
    if (millionGroup.visible) {
      const easeB = 1 - Math.pow(1 - blockAppear, 3);
      millionGroup.scale.set(1, Math.max(0.02, easeB), 1);
    }

    let numericVal = 1;
    let unitLabel = 'PERSON';
    if (s >= 0.18 && s < 0.54) {
      const p = smoothstep(0.18, 0.52, s);
      numericVal = Math.max(1, Math.round(1 + p * 999));
      unitLabel = numericVal === 1 ? 'PERSON' : 'PEOPLE';
    } else if (s >= 0.54) {
      const p = smoothstep(0.54, 0.82, s);
      numericVal = Math.round(1000 + p * 999000);
      unitLabel = 'PEOPLE';
    }

    const fadeOut = s > 0.83 ? 1 - smoothstep(0.83, 0.96, s) : 1;
    const countLabel = numericVal.toLocaleString('en-US');

    return {
      visible: fadeOut > 0.02,
      countLabel,
      unitLabel,
      alpha: fadeOut,
    };
  };

  return { group, updateAtTime };
}
