import * as THREE from 'three';
import type { ThemeId } from '../types/template';

/**
 * Builds an 8-corner chamfered architectural prism centered at origin with height = 1 (y in [-0.5, +0.5]).
 * Because chamfers are purely in X/Z, scaling bodyMesh.scale.y = curH preserves crisp, undistorted vertical bevels.
 * Material groups:
 *   0: +X right face
 *   1: -X left face
 *   2: +Y top cap
 *   3: -Y bottom cap
 *   4: +Z front face
 *   5: -Z back face
 *   6: 4 vertical 45-degree chamfer bevel strips (catch warm low-angle sun rim highlights)
 */
export function createBeveledPillarShaftGeometry(
  width: number,
  depth: number,
  chamfer = 0.085
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const c = Math.min(chamfer, hw * 0.22, hd * 0.22);
  const y0 = -0.5;
  const y1 = 0.5;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const geo = new THREE.BufferGeometry();

  const pushQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    nx: number,
    ny: number,
    nz: number,
    matIndex: number
  ) => {
    const start = positions.length / 3;
    const verts = [p0, p1, p2, p3];
    const quadUvs = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    for (let i = 0; i < 4; i++) {
      positions.push(verts[i][0], verts[i][1], verts[i][2]);
      normals.push(nx, ny, nz);
      uvs.push(quadUvs[i][0], quadUvs[i][1]);
    }
    const idxStart = indices.length;
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    geo.addGroup(idxStart, 6, matIndex);
  };

  // 0: +X Right face (from +Z side toward -Z side)
  pushQuad(
    [hw, y0, hd - c],
    [hw, y0, -(hd - c)],
    [hw, y1, -(hd - c)],
    [hw, y1, hd - c],
    1,
    0,
    0,
    0
  );

  // 1: -X Left face
  pushQuad(
    [-hw, y0, -(hd - c)],
    [-hw, y0, hd - c],
    [-hw, y1, hd - c],
    [-hw, y1, -(hd - c)],
    -1,
    0,
    0,
    1
  );

  // 2: +Y Top cap (inner beveled rectangle)
  pushQuad(
    [-(hw - c), y1, hd - c],
    [hw - c, y1, hd - c],
    [hw - c, y1, -(hd - c)],
    [-(hw - c), y1, -(hd - c)],
    0,
    1,
    0,
    2
  );

  // 3: -Y Bottom cap
  pushQuad(
    [-(hw - c), y0, -(hd - c)],
    [hw - c, y0, -(hd - c)],
    [hw - c, y0, hd - c],
    [-(hw - c), y0, hd - c],
    0,
    -1,
    0,
    3
  );

  // 4: +Z Front face
  pushQuad(
    [-(hw - c), y0, hd],
    [hw - c, y0, hd],
    [hw - c, y1, hd],
    [-(hw - c), y1, hd],
    0,
    0,
    1,
    4
  );

  // 5: -Z Back face
  pushQuad(
    [hw - c, y0, -hd],
    [-(hw - c), y0, -hd],
    [-(hw - c), y1, -hd],
    [hw - c, y1, -hd],
    0,
    0,
    -1,
    5
  );

  // 6: 4 Vertical 45-degree corner bevel strips
  const invSq2 = Math.SQRT1_2;
  // Front-Right (+X, +Z)
  pushQuad(
    [hw - c, y0, hd],
    [hw, y0, hd - c],
    [hw, y1, hd - c],
    [hw - c, y1, hd],
    invSq2,
    0,
    invSq2,
    6
  );
  // Back-Right (+X, -Z)
  pushQuad(
    [hw, y0, -(hd - c)],
    [hw - c, y0, -hd],
    [hw - c, y1, -hd],
    [hw, y1, -(hd - c)],
    invSq2,
    0,
    -invSq2,
    6
  );
  // Back-Left (-X, -Z)
  pushQuad(
    [-(hw - c), y0, -hd],
    [-hw, y0, -(hd - c)],
    [-hw, y1, -(hd - c)],
    [-(hw - c), y1, -hd],
    -invSq2,
    0,
    -invSq2,
    6
  );
  // Front-Left (-X, +Z)
  pushQuad(
    [-hw, y0, hd - c],
    [-(hw - c), y0, hd],
    [-(hw - c), y1, hd],
    [-hw, y1, hd - c],
    -invSq2,
    0,
    invSq2,
    6
  );

  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export interface RooftopSharedResources {
  railMat: THREE.MeshStandardMaterial;
  ventBodyMat: THREE.MeshStandardMaterial;
  ventGrilleMat: THREE.MeshStandardMaterial;
  helipadRimMat: THREE.MeshStandardMaterial;
  helipadMat: THREE.MeshStandardMaterial;
  helipadTex: THREE.CanvasTexture;
  beaconMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function createHelipadMarkTexture(theme: ThemeId): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const isCyber = theme === 'cyber';
  ctx.fillStyle = isCyber ? '#111827' : '#263244';
  ctx.fillRect(0, 0, size, size);

  // Subtle brushed deck grain
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < size; y += 6) {
    ctx.fillRect(0, y, size, 2);
  }

  // Yellow/Amber perimeter ring
  ctx.strokeStyle = isCyber ? '#22d3ee' : '#facc15';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 98, 0, Math.PI * 2);
  ctx.stroke();

  // Inner subtle white ring
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 128, 76, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp 'H' marking
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(88, 72, 20, 112);
  ctx.fillRect(148, 72, 20, 112);
  ctx.fillRect(108, 116, 40, 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRooftopSharedResources(theme: ThemeId): RooftopSharedResources {
  const isCyber = theme === 'cyber';
  const isGold = theme === 'gold' || theme === 'trophy';

  const railMat = new THREE.MeshStandardMaterial({
    color: isGold ? '#e2c268' : isCyber ? '#64748b' : '#cbd5e1',
    metalness: 0.88,
    roughness: 0.24,
    envMapIntensity: 1.15,
  });

  const ventBodyMat = new THREE.MeshStandardMaterial({
    color: isCyber ? '#1e293b' : '#94a3b8',
    metalness: 0.62,
    roughness: 0.36,
    envMapIntensity: 0.9,
  });

  const ventGrilleMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    metalness: 0.45,
    roughness: 0.65,
  });

  const helipadRimMat = new THREE.MeshStandardMaterial({
    color: isCyber ? '#1e293b' : '#475569',
    metalness: 0.72,
    roughness: 0.32,
  });

  const helipadTex = createHelipadMarkTexture(theme);
  const helipadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: helipadTex,
    roughness: 0.68,
    metalness: 0.14,
  });

  const beaconMat = new THREE.MeshStandardMaterial({
    color: isCyber ? '#22d3ee' : '#f59e0b',
    emissive: new THREE.Color(isCyber ? '#22d3ee' : '#f59e0b'),
    emissiveIntensity: 0.65,
    roughness: 0.2,
    metalness: 0.1,
  });

  return {
    railMat,
    ventBodyMat,
    ventGrilleMat,
    helipadRimMat,
    helipadMat,
    helipadTex,
    beaconMat,
    dispose: () => {
      railMat.dispose();
      ventBodyMat.dispose();
      ventGrilleMat.dispose();
      helipadRimMat.dispose();
      helipadMat.dispose();
      helipadTex.dispose();
      beaconMat.dispose();
    },
  };
}

/**
 * Populates the rooftop cap of each pillar with architectural safety railings,
 * HVAC louver vents / exhaust fans, and helipads (when geometry allows cleanly).
 */
export function addRooftopArchitecturalDetails(
  topAssembly: THREE.Group,
  shaftW: number,
  shaftD: number,
  targetHeight: number,
  theme: ThemeId,
  poleSide: number,
  res: RooftopSharedResources,
  disposables: Array<{ dispose: () => void }>
): void {
  const isCash = theme === 'cash';
  const deckY = isCash ? 0.105 : 0.145;
  const inset = 0.2;
  const rx = shaftW * 0.5 - inset;
  const rz = shaftD * 0.5 - inset;
  const railH = isCash ? 0.22 : 0.28;

  // 1. Brushed-Metal Perimeter Safety Railings (posts + top/mid bars along back, left, right, & front wings)
  const postGeo = new THREE.CylinderGeometry(0.022, 0.025, railH, 6);
  const barXGeo = new THREE.CylinderGeometry(0.015, 0.015, rx * 2, 6);
  const barZGeo = new THREE.CylinderGeometry(0.015, 0.015, rz * 2, 6);
  disposables.push(postGeo, barXGeo, barZGeo);

  const addPost = (px: number, pz: number) => {
    const p = new THREE.Mesh(postGeo, res.railMat);
    p.position.set(px, deckY + railH * 0.5, pz);
    p.castShadow = true;
    topAssembly.add(p);
  };

  // Back & side intermediate posts
  const colsX = Math.max(3, Math.round(shaftW / 1.45) + 1);
  const colsZ = Math.max(3, Math.round(shaftD / 1.45) + 1);
  for (let i = 0; i < colsX; i++) {
    const px = -rx + (i / (colsX - 1)) * (rx * 2);
    addPost(px, -rz); // Back edge
  }
  for (let i = 1; i < colsZ; i++) {
    const pz = -rz + (i / (colsZ - 1)) * (rz * 2);
    addPost(-rx, pz); // Left edge
    addPost(rx, pz); // Right edge
  }
  // Front wings left/right leaving central bezel screen open
  if (rx > 1.75) {
    addPost(-rx + 0.55, rz);
    addPost(rx - 0.55, rz);
  }

  // Horizontal top & mid guardrails
  for (const frac of [0.52, 0.96]) {
    const yBar = deckY + railH * frac;
    const backBar = new THREE.Mesh(barXGeo, res.railMat);
    backBar.rotation.z = Math.PI / 2;
    backBar.position.set(0, yBar, -rz);
    topAssembly.add(backBar);

    const leftBar = new THREE.Mesh(barZGeo, res.railMat);
    leftBar.rotation.x = Math.PI / 2;
    leftBar.position.set(-rx, yBar, 0);
    topAssembly.add(leftBar);

    const rightBar = new THREE.Mesh(barZGeo, res.railMat);
    rightBar.rotation.x = Math.PI / 2;
    rightBar.position.set(rx, yBar, 0);
    topAssembly.add(rightBar);
  }

  // 2. Rooftop HVAC Vent / Louvered Condenser Unit (placed cleanly opposite flagpole on rear corner)
  const ventSide = -poleSide;
  const ventGroup = new THREE.Group();
  const ventW = Math.min(1.05, shaftW * 0.22);
  const ventH = isCash ? 0.24 : 0.34;
  const ventD = Math.min(0.76, shaftD * 0.18);
  ventGroup.position.set(ventSide * (rx - ventW * 0.72), deckY, -rz + ventD * 0.72);

  const ventBoxGeo = new THREE.BoxGeometry(ventW, ventH, ventD);
  const ventTrimGeo = new THREE.BoxGeometry(ventW + 0.05, 0.045, ventD + 0.05);
  const ventGrilleGeo = new THREE.BoxGeometry(ventW * 0.8, ventH * 0.62, ventD + 0.015);
  const fanShroudGeo = new THREE.CylinderGeometry(ventD * 0.28, ventD * 0.31, 0.07, 12);
  const fanCoreGeo = new THREE.CylinderGeometry(ventD * 0.22, ventD * 0.22, 0.08, 10);
  disposables.push(ventBoxGeo, ventTrimGeo, ventGrilleGeo, fanShroudGeo, fanCoreGeo);

  const ventBox = new THREE.Mesh(ventBoxGeo, res.ventBodyMat);
  ventBox.position.y = ventH * 0.5;
  ventBox.castShadow = true;
  ventBox.receiveShadow = true;

  const ventTop = new THREE.Mesh(ventTrimGeo, res.railMat);
  ventTop.position.y = ventH;

  const ventGrille = new THREE.Mesh(ventGrilleGeo, res.ventGrilleMat);
  ventGrille.position.y = ventH * 0.5;

  const fanShroud = new THREE.Mesh(fanShroudGeo, res.railMat);
  fanShroud.position.set(-ventW * 0.2, ventH + 0.035, 0);

  const fanCore = new THREE.Mesh(fanCoreGeo, res.ventGrilleMat);
  fanCore.position.set(-ventW * 0.2, ventH + 0.04, 0);

  ventGroup.add(ventBox, ventTop, ventGrille, fanShroud, fanCore);
  topAssembly.add(ventGroup);

  // Secondary compact rooftop exhaust vent stack on opposite rear edge
  const smallVentGeo = new THREE.CylinderGeometry(0.16, 0.19, isCash ? 0.22 : 0.3, 10);
  const smallCapGeo = new THREE.CylinderGeometry(0.24, 0.22, 0.045, 10);
  disposables.push(smallVentGeo, smallCapGeo);
  const exX = -ventSide * (rx - 0.72);
  const exZ = -rz + 0.58;
  const smallVent = new THREE.Mesh(smallVentGeo, res.ventBodyMat);
  smallVent.position.set(exX, deckY + (isCash ? 0.11 : 0.15), exZ);
  smallVent.castShadow = true;
  const smallCap = new THREE.Mesh(smallCapGeo, res.railMat);
  smallCap.position.set(exX, deckY + (isCash ? 0.23 : 0.31), exZ);
  topAssembly.add(smallVent, smallCap);

  // 3. Elevated Architectural Helipad on non-cash pillars (placed slightly behind front 3D number plinth)
  const shouldAddHelipad = !isCash && (theme === 'skyscraper' || targetHeight >= 10.5);
  if (shouldAddHelipad) {
    const padRadius = Math.min(1.16, shaftW * 0.25, shaftD * 0.24);
    const padH = 0.085;
    const padBaseGeo = new THREE.CylinderGeometry(padRadius, padRadius + 0.08, padH, 24);
    const padDiscGeo = new THREE.CircleGeometry(padRadius * 0.94, 24);
    const beaconGeo = new THREE.SphereGeometry(0.042, 8, 8);
    disposables.push(padBaseGeo, padDiscGeo, beaconGeo);

    const padX = -ventSide * Math.min(0.32, shaftW * 0.07);
    const padZ = -Math.min(0.42, shaftD * 0.12);

    const padBase = new THREE.Mesh(padBaseGeo, res.helipadRimMat);
    padBase.position.set(padX, deckY + padH * 0.5, padZ);
    padBase.castShadow = true;
    padBase.receiveShadow = true;

    const padDisc = new THREE.Mesh(padDiscGeo, res.helipadMat);
    padDisc.rotation.x = -Math.PI / 2;
    padDisc.position.set(padX, deckY + padH + 0.004, padZ);
    padDisc.receiveShadow = true;

    topAssembly.add(padBase, padDisc);

    for (let bi = 0; bi < 4; bi++) {
      const ang = (bi * Math.PI) / 2 + Math.PI / 4;
      const b = new THREE.Mesh(beaconGeo, res.beaconMat);
      b.position.set(
        padX + Math.cos(ang) * (padRadius * 0.92),
        deckY + padH + 0.02,
        padZ + Math.sin(ang) * (padRadius * 0.92)
      );
      topAssembly.add(b);
    }
  }
}
