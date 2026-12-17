import * as THREE from 'three';
import type { ThumbnailPromptStyleId } from '../utils/thumbnailPrompts';

export interface PromptCameraPreset {
  fov: number;
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
  sunDir?: THREE.Vector3;
  forceSkyMode?: 'clearBlueDay' | 'goldenHour';
  enableShallowDof?: boolean;
  dofFocusPos?: THREE.Vector3;
  headlineZone: 'upperLeft' | 'topThirdWide' | 'topEdgeStrip' | 'leftMid';
}

export function getPromptCameraPreset(style: ThumbnailPromptStyleId): PromptCameraPreset {
  switch (style) {
    case 'giantNo1':
      return {
        fov: 58,
        position: new THREE.Vector3(-4.2, 0.72, 6.75),
        lookAt: new THREE.Vector3(0.15, 4.78, -0.45),
        sunDir: new THREE.Vector3(-0.88, 0.34, 0.34).normalize(),
        forceSkyMode: 'clearBlueDay',
        headlineZone: 'upperLeft',
      };
    case 'mysteryNo1Prompt':
      return {
        fov: 48,
        position: new THREE.Vector3(-3.6, 1.55, 11.4),
        lookAt: new THREE.Vector3(0.15, 4.65, 0.0),
        sunDir: new THREE.Vector3(-0.86, 0.38, 0.34).normalize(),
        forceSkyMode: 'clearBlueDay',
        headlineZone: 'upperLeft',
      };
    case 'phoneSkyline':
      return {
        fov: 42,
        position: new THREE.Vector3(-8.4, 3.25, 11.6),
        lookAt: new THREE.Vector3(0.45, 2.75, -0.25),
        sunDir: new THREE.Vector3(-0.82, 0.48, 0.32).normalize(),
        forceSkyMode: 'clearBlueDay',
        enableShallowDof: true,
        dofFocusPos: new THREE.Vector3(-1.4, 2.4, 1.8),
        headlineZone: 'upperLeft',
      };
    case 'staircaseSky':
      return {
        fov: 46,
        position: new THREE.Vector3(-7.1, 3.05, 11.9),
        lookAt: new THREE.Vector3(0.65, 5.75, -3.5),
        sunDir: new THREE.Vector3(-0.82, 0.44, 0.36).normalize(),
        forceSkyMode: 'clearBlueDay',
        headlineZone: 'upperLeft',
      };
    case 'davidVsGoliath':
      return {
        fov: 54,
        position: new THREE.Vector3(-0.7, 0.92, 8.7),
        lookAt: new THREE.Vector3(0.15, 3.6, 0.0),
        sunDir: new THREE.Vector3(-0.86, 0.38, 0.34).normalize(),
        forceSkyMode: 'clearBlueDay',
        headlineZone: 'upperLeft',
      };
    case 'top3Podium':
      return {
        fov: 38,
        position: new THREE.Vector3(0.0, 2.15, 16.4),
        lookAt: new THREE.Vector3(0.0, 4.35, 0.0),
        sunDir: new THREE.Vector3(-0.76, 0.56, 0.34).normalize(),
        forceSkyMode: 'clearBlueDay',
        headlineZone: 'upperLeft',
      };
    case 'countdownSplit':
      return {
        fov: 46,
        position: new THREE.Vector3(-6.2, 2.55, 13.8),
        lookAt: new THREE.Vector3(0.4, 5.25, -1.6),
        sunDir: new THREE.Vector3(-0.84, 0.42, 0.34).normalize(),
        forceSkyMode: 'clearBlueDay',
        headlineZone: 'topThirdWide',
      };
    case 'citySkyline':
      return {
        fov: 43,
        position: new THREE.Vector3(-13.6, 13.8, 15.8),
        lookAt: new THREE.Vector3(0.25, 2.85, -0.45),
        sunDir: new THREE.Vector3(-0.88, 0.36, 0.32).normalize(),
        forceSkyMode: 'clearBlueDay',
        headlineZone: 'topEdgeStrip',
      };
    case 'spotlightNo1':
      return {
        fov: 42,
        position: new THREE.Vector3(-2.4, 2.1, 14.4),
        lookAt: new THREE.Vector3(0.2, 4.45, 0.0),
        sunDir: new THREE.Vector3(0.38, 0.88, 0.28).normalize(),
        forceSkyMode: 'goldenHour',
        headlineZone: 'leftMid',
      };
    case 'handOnPhone':
      return {
        fov: 38,
        position: new THREE.Vector3(0.0, 0.25, 10.6),
        lookAt: new THREE.Vector3(0.0, 0.05, 0.0),
        sunDir: new THREE.Vector3(-0.45, 0.72, 0.52).normalize(),
        headlineZone: 'upperLeft',
      };
  }
}

export function drawBlankRoundedDarkPanelCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const radius = Math.max(18, Math.round(Math.min(W, H) * 0.14));
  const pad = Math.max(8, Math.round(W * 0.02));

  // Outer charcoal bevel
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.roundRect(0, 0, W, H, radius);
  ctx.fill();

  // Inner dark recessed panel
  const grad = ctx.createLinearGradient(0, pad, 0, H - pad);
  grad.addColorStop(0, '#18181f');
  grad.addColorStop(0.5, '#0f1016');
  grad.addColorStop(1, '#09090d');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(pad, pad, W - pad * 2, H - pad * 2, Math.max(12, radius - pad));
  ctx.fill();

  // Subtle top glass rim highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = Math.max(4, Math.round(W * 0.008));
  ctx.beginPath();
  ctx.roundRect(
    pad * 1.4,
    pad * 1.4,
    W - pad * 2.8,
    H - pad * 2.8,
    Math.max(10, radius - pad * 1.4)
  );
  ctx.stroke();
}

export function drawGlowingRedQuestionPanel(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  drawBlankRoundedDarkPanelCanvas(canvas);

  // Soft crimson glow radial aura behind the "?"
  const cx = W * 0.5;
  const cy = H * 0.52;
  const rad = Math.max(W, H) * 0.52;
  const glow = ctx.createRadialGradient(cx, cy, W * 0.04, cx, cy, rad);
  glow.addColorStop(0.0, 'rgba(239, 68, 68, 0.72)');
  glow.addColorStop(0.45, 'rgba(220, 38, 38, 0.28)');
  glow.addColorStop(1.0, 'rgba(220, 38, 38, 0.0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  const fontPx = Math.round(H * 0.82);
  ctx.font = `900 ${fontPx}px "Barlow Condensed", "Impact", "Arial Narrow", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(255, 45, 45, 0.95)';
  ctx.shadowBlur = Math.round(H * 0.18);
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = Math.max(12, Math.round(fontPx * 0.1));
  ctx.strokeText('?', cx, cy + H * 0.02);

  const textGrad = ctx.createLinearGradient(0, cy - fontPx * 0.4, 0, cy + fontPx * 0.4);
  textGrad.addColorStop(0, '#ff8a8a');
  textGrad.addColorStop(0.35, '#ff2d2d');
  textGrad.addColorStop(1, '#dc2626');
  ctx.fillStyle = textGrad;
  ctx.fillText('?', cx, cy + H * 0.02);
  ctx.restore();
}

export function createGoldMetalCapGroup(
  width: number,
  depth: number,
  chamfer: number,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const group = new THREE.Group();

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#92400e',
    emissiveIntensity: 0.18,
    metalness: 0.9,
    roughness: 0.16,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#d97706',
    emissiveIntensity: 0.22,
    metalness: 0.94,
    roughness: 0.12,
  });

  // Lower beveled collar skirt + upper solid gold crown cap (deep enough to read cleanly near top frame edge)
  const collarW = width + 0.32;
  const collarD = depth + 0.32;
  const collarGeo = new THREE.BoxGeometry(collarW, 0.72, collarD);
  const collarMesh = new THREE.Mesh(collarGeo, goldMat);
  collarMesh.position.y = -0.26;
  collarMesh.castShadow = true;
  collarMesh.receiveShadow = true;

  const crownW = Math.max(0.4, width + 0.44 - chamfer * 0.4);
  const crownD = Math.max(0.4, depth + 0.44 - chamfer * 0.4);
  const crownGeo = new THREE.BoxGeometry(crownW, 0.36, crownD);
  const crownMesh = new THREE.Mesh(crownGeo, goldTrimMat);
  crownMesh.position.y = 0.24;
  crownMesh.castShadow = true;
  crownMesh.receiveShadow = true;

  const domeGeo = new THREE.BoxGeometry(width * 0.9, 0.28, depth * 0.9);
  const domeMesh = new THREE.Mesh(domeGeo, goldMat);
  domeMesh.position.y = 0.52;
  domeMesh.castShadow = true;

  group.add(collarMesh, crownMesh, domeMesh);
  disposables.push(goldMat, goldTrimMat, collarGeo, crownGeo, domeGeo);
  return group;
}

export function createFlatSmartphoneProp(
  width: number,
  depth: number,
  maxAniso: number
): {
  group: THREE.Group;
  screenTopY: number;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const bodyH = 0.42;
  const r = Math.min(width, depth) * 0.12;
  const hw = width * 0.5;
  const hd = depth * 0.5;

  const phoneShape = new THREE.Shape();
  phoneShape.moveTo(-hw + r, -hd);
  phoneShape.lineTo(hw - r, -hd);
  phoneShape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  phoneShape.lineTo(hw, hd - r);
  phoneShape.quadraticCurveTo(hw, hd, hw - r, hd);
  phoneShape.lineTo(-hw + r, hd);
  phoneShape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  phoneShape.lineTo(-hw, -hd + r);
  phoneShape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const bodyGeo = new THREE.ExtrudeGeometry(phoneShape, {
    depth: bodyH,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 3,
    curveSegments: 16,
  });
  bodyGeo.rotateX(-Math.PI / 2);

  const frameMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.82,
    roughness: 0.24,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, frameMat);
  bodyMesh.position.y = 0.08;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Dark bezel glass rim
  const bezelGeo = new THREE.PlaneGeometry(width * 0.94, depth * 0.89);
  const bezelMat = new THREE.MeshStandardMaterial({
    color: '#06080f',
    roughness: 0.12,
    metalness: 0.35,
  });
  const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
  bezelMesh.rotation.x = -Math.PI / 2;
  bezelMesh.position.y = bodyH + 0.165;
  group.add(bezelMesh);

  // Softly glowing glass screen surface
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 1024;
  screenCanvas.height = 512;
  const sCtx = screenCanvas.getContext('2d')!;
  const bgGrad = sCtx.createRadialGradient(512, 256, 30, 512, 256, 560);
  bgGrad.addColorStop(0.0, '#38bdf8');
  bgGrad.addColorStop(0.45, '#1d4ed8');
  bgGrad.addColorStop(0.88, '#0f172a');
  bgGrad.addColorStop(1.0, '#090d16');
  sCtx.fillStyle = bgGrad;
  sCtx.fillRect(0, 0, 1024, 512);

  // Subtle tile reflections on screen
  sCtx.strokeStyle = 'rgba(186, 230, 253, 0.18)';
  sCtx.lineWidth = 2;
  for (let gx = 0; gx <= 1024; gx += 64) {
    sCtx.beginPath();
    sCtx.moveTo(gx, 0);
    sCtx.lineTo(gx, 512);
    sCtx.stroke();
  }
  for (let gy = 0; gy <= 512; gy += 64) {
    sCtx.beginPath();
    sCtx.moveTo(0, gy);
    sCtx.lineTo(1024, gy);
    sCtx.stroke();
  }

  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.anisotropy = maxAniso;

  const screenW = width * 0.88;
  const screenD = depth * 0.82;
  const screenGeo = new THREE.PlaneGeometry(screenW, screenD);
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissive: new THREE.Color('#38bdf8'),
    emissiveMap: screenTex,
    emissiveIntensity: 0.72,
    roughness: 0.08,
    metalness: 0.15,
  });
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.rotation.x = -Math.PI / 2;
  const screenTopY = bodyH + 0.172;
  screenMesh.position.y = screenTopY;
  screenMesh.receiveShadow = true;
  group.add(screenMesh);

  // Subtle front camera pill on left bezel
  const pillGeo = new THREE.BoxGeometry(0.16, 0.02, 0.78);
  const pillMat = new THREE.MeshBasicMaterial({ color: '#020617' });
  const pillMesh = new THREE.Mesh(pillGeo, pillMat);
  pillMesh.position.set(-width * 0.42, screenTopY + 0.005, 0);
  group.add(pillMesh);

  return {
    group,
    screenTopY,
    dispose: () => {
      bodyGeo.dispose();
      frameMat.dispose();
      bezelGeo.dispose();
      bezelMat.dispose();
      screenTex.dispose();
      screenGeo.dispose();
      screenMat.dispose();
      pillGeo.dispose();
      pillMat.dispose();
    },
  };
}

export function createCloudBankAndSunbeamsGroup(
  peakPos: THREE.Vector3
): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const sphereGeo = new THREE.SphereGeometry(1, 20, 16);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#e0f2fe',
    emissiveIntensity: 0.34,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.94,
  });

  const puffs: Array<[number, number, number, number, number, number]> = [
    [0.0, 0.35, 0.65, 3.8, 1.85, 2.6],
    [-2.8, -0.35, 0.9, 3.1, 1.55, 2.2],
    [2.5, -0.25, -0.3, 3.2, 1.6, 2.2],
    [-1.2, 1.25, -0.4, 2.8, 1.5, 2.0],
    [1.4, 1.3, 0.6, 2.6, 1.4, 1.9],
    [-4.8, -0.85, 0.7, 2.5, 1.25, 1.8],
    [4.2, 0.25, 0.2, 2.6, 1.3, 1.9],
  ];

  for (const [ox, oy, oz, sx, sy, sz] of puffs) {
    const m = new THREE.Mesh(sphereGeo, cloudMat);
    m.position.set(peakPos.x + ox, peakPos.y + oy, peakPos.z + oz);
    m.scale.set(sx, sy, sz);
    group.add(m);
  }

  // Soft warm volumetric-style sunbeams descending diagonally from the cloud bank
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 256;
  beamCanvas.height = 512;
  const bCtx = beamCanvas.getContext('2d')!;
  const gradV = bCtx.createLinearGradient(0, 0, 0, 512);
  gradV.addColorStop(0.0, 'rgba(255, 248, 220, 0.66)');
  gradV.addColorStop(0.55, 'rgba(255, 244, 204, 0.28)');
  gradV.addColorStop(1.0, 'rgba(255, 244, 204, 0.0)');
  bCtx.fillStyle = gradV;
  bCtx.fillRect(0, 0, 256, 512);

  // Soft side feather mask
  bCtx.globalCompositeOperation = 'destination-in';
  const gradH = bCtx.createLinearGradient(0, 0, 256, 0);
  gradH.addColorStop(0.0, 'rgba(0,0,0,0)');
  gradH.addColorStop(0.32, 'rgba(0,0,0,1)');
  gradH.addColorStop(0.68, 'rgba(0,0,0,1)');
  gradH.addColorStop(1.0, 'rgba(0,0,0,0)');
  bCtx.fillStyle = gradH;
  bCtx.fillRect(0, 0, 256, 512);

  const beamTex = new THREE.CanvasTexture(beamCanvas);
  beamTex.colorSpace = THREE.SRGBColorSpace;
  const beamGeo = new THREE.PlaneGeometry(1, 1);
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const beamConfigs = [
    { dx: -2.0, dy: -4.2, dz: 1.5, w: 3.8, h: 15.0, rotZ: 0.42 },
    { dx: 0.3, dy: -4.8, dz: 2.3, w: 4.6, h: 16.5, rotZ: 0.38 },
    { dx: 2.5, dy: -3.6, dz: 0.7, w: 3.1, h: 13.0, rotZ: 0.44 },
  ];
  for (const cfg of beamConfigs) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(peakPos.x + cfg.dx, peakPos.y + cfg.dy, peakPos.z + cfg.dz);
    beam.scale.set(cfg.w, cfg.h, 1);
    beam.rotation.z = cfg.rotZ;
    group.add(beam);
  }

  return {
    group,
    dispose: () => {
      sphereGeo.dispose();
      cloudMat.dispose();
      beamTex.dispose();
      beamGeo.dispose();
      beamMat.dispose();
    },
  };
}

export function createSpotlightBeamCone(
  targetPos: THREE.Vector3,
  pillarWidth: number,
  pillarHeight: number
): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const coneHeight = Math.max(14, pillarHeight + 8);
  const topRadius = pillarWidth * 0.42;
  const botRadius = pillarWidth * 1.45;
  const coneGeo = new THREE.CylinderGeometry(topRadius, botRadius, coneHeight, 32, 1, true);

  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 64;
  beamCanvas.height = 256;
  const ctx = beamCanvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, 'rgba(254, 240, 199, 0.48)');
  grad.addColorStop(0.45, 'rgba(253, 224, 140, 0.24)');
  grad.addColorStop(0.85, 'rgba(253, 224, 140, 0.08)');
  grad.addColorStop(1.0, 'rgba(253, 224, 140, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);

  const beamTex = new THREE.CanvasTexture(beamCanvas);
  beamTex.colorSpace = THREE.SRGBColorSpace;
  const coneMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const coneMesh = new THREE.Mesh(coneGeo, coneMat);
  coneMesh.position.set(targetPos.x, coneHeight * 0.48, targetPos.z);
  group.add(coneMesh);

  // Overhead + slightly front-angled warm SpotLight illuminating #1's blue tiles brightly
  const spot = new THREE.SpotLight('#ffdfb0', 18.0, 48, Math.PI / 5.4, 0.52, 0.9);
  spot.position.set(targetPos.x - 1.6, pillarHeight + 10.5, targetPos.z + 6.4);
  spot.target.position.set(targetPos.x, pillarHeight * 0.48, targetPos.z);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  group.add(spot, spot.target);

  return {
    group,
    dispose: () => {
      coneGeo.dispose();
      beamTex.dispose();
      coneMat.dispose();
    },
  };
}

export function buildHandOnPhoneScene(
  scene: THREE.Scene,
  screenTexture: THREE.Texture,
  disposables: Array<{ dispose: () => void }>
): void {
  // Warm softly blurred indoor backdrop plane behind the hands & phone
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = 1024;
  bgCanvas.height = 576;
  const ctx = bgCanvas.getContext('2d')!;
  const bgGrad = ctx.createLinearGradient(0, 0, 1024, 576);
  bgGrad.addColorStop(0.0, '#1f1612');
  bgGrad.addColorStop(0.45, '#3b2419');
  bgGrad.addColorStop(1.0, '#18100d');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1024, 576);

  // Soft out-of-focus warm indoor bokeh orbs (lamp, wood desk bounce, window warmth)
  const orbs: Array<[number, number, number, string]> = [
    [790, 120, 210, 'rgba(251, 191, 36, 0.34)'],
    [220, 150, 240, 'rgba(217, 119, 6, 0.22)'],
    [520, 440, 290, 'rgba(180, 83, 9, 0.24)'],
    [880, 390, 190, 'rgba(253, 224, 71, 0.16)'],
    [120, 470, 220, 'rgba(120, 53, 15, 0.28)'],
  ];
  for (const [ox, oy, rad, col] of orbs) {
    const g = ctx.createRadialGradient(ox, oy, 10, ox, oy, rad);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 576);
  }

  const bgTex = new THREE.CanvasTexture(bgCanvas);
  bgTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = bgTex;

  // Rig holding the tilted horizontal smartphone + two realistic stylized hands
  const rig = new THREE.Group();
  rig.position.set(0.68, -0.22, 0.0);
  rig.rotation.set(-0.08, -0.07, 0.085);
  scene.add(rig);

  const phoneW = 6.2;
  const phoneH = 3.0;
  const phoneD = 0.22;
  const cornerR = 0.38;
  const hw = phoneW * 0.5;
  const hh = phoneH * 0.5;

  const phoneShape = new THREE.Shape();
  phoneShape.moveTo(-hw + cornerR, -hh);
  phoneShape.lineTo(hw - cornerR, -hh);
  phoneShape.quadraticCurveTo(hw, -hh, hw, -hh + cornerR);
  phoneShape.lineTo(hw, hh - cornerR);
  phoneShape.quadraticCurveTo(hw, hh, hw - cornerR, hh);
  phoneShape.lineTo(-hw + cornerR, hh);
  phoneShape.quadraticCurveTo(-hw, hh, -hw, hh - cornerR);
  phoneShape.lineTo(-hw, -hh + cornerR);
  phoneShape.quadraticCurveTo(-hw, -hh, -hw + cornerR, -hh);

  const chassisGeo = new THREE.ExtrudeGeometry(phoneShape, {
    depth: phoneD,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 3,
    curveSegments: 16,
  });
  chassisGeo.translate(0, 0, -phoneD * 0.5);

  const chassisMat = new THREE.MeshStandardMaterial({
    color: '#1f2937',
    metalness: 0.85,
    roughness: 0.22,
  });
  const chassisMesh = new THREE.Mesh(chassisGeo, chassisMat);
  chassisMesh.castShadow = true;
  chassisMesh.receiveShadow = true;
  rig.add(chassisMesh);

  // Dark inner glass bezel
  const bezelShape = new THREE.Shape();
  const bhw = hw - 0.1;
  const bhh = hh - 0.1;
  const br = Math.max(0.12, cornerR - 0.08);
  bezelShape.moveTo(-bhw + br, -bhh);
  bezelShape.lineTo(bhw - br, -bhh);
  bezelShape.quadraticCurveTo(bhw, -bhh, bhw, -bhh + br);
  bezelShape.lineTo(bhw, bhh - br);
  bezelShape.quadraticCurveTo(bhw, bhh, bhw - br, bhh);
  bezelShape.lineTo(-bhw + br, bhh);
  bezelShape.quadraticCurveTo(-bhw, bhh, -bhw, bhh - br);
  bezelShape.lineTo(-bhw, -bhh + br);
  bezelShape.quadraticCurveTo(-bhw, -bhh, -bhw + br, -bhh);

  const bezelGeo = new THREE.ShapeGeometry(bezelShape, 16);
  const bezelMat = new THREE.MeshBasicMaterial({ color: '#05070b' });
  const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
  bezelMesh.position.z = phoneD * 0.5 + 0.043;
  rig.add(bezelMesh);

  // Glowing live screen displaying the 3D square-tiled pillars scene
  const scrW = phoneW - 0.34;
  const scrH = phoneH - 0.28;
  const scrGeo = new THREE.PlaneGeometry(scrW, scrH);
  const scrMat = new THREE.MeshBasicMaterial({
    map: screenTexture,
    toneMapped: false,
  });
  const scrMesh = new THREE.Mesh(scrGeo, scrMat);
  scrMesh.position.z = phoneD * 0.5 + 0.048;
  rig.add(scrMesh);

  // Sculpted stylized 3D hands gripping left and right sides naturally
  const skinMat = new THREE.MeshStandardMaterial({
    color: '#d99b78',
    roughness: 0.62,
    metalness: 0.02,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.85,
    metalness: 0.05,
  });

  const capsuleGeo = new THREE.CapsuleGeometry(0.24, 0.72, 10, 16);
  const palmGeo = new THREE.SphereGeometry(0.85, 20, 16);
  const armGeo = new THREE.CylinderGeometry(0.56, 0.68, 3.4, 20);

  const buildHandSide = (side: -1 | 1) => {
    const handGrp = new THREE.Group();

    // Forearm entering from bottom-left / bottom-right
    const arm = new THREE.Mesh(armGeo, sleeveMat);
    arm.position.set(side * 4.2, -2.15, -0.35);
    arm.rotation.z = side * 0.56;
    arm.rotation.x = 0.22;
    handGrp.add(arm);

    // Palm behind & beside the phone edge
    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.position.set(side * (hw + 0.25), -0.62, -0.32);
    palm.scale.set(0.92, 1.32, 0.58);
    palm.rotation.z = side * 0.24;
    handGrp.add(palm);

    // Thumb resting cleanly on the outer lower bezel without covering #1 or #6 icons
    const thumbBase = new THREE.Mesh(capsuleGeo, skinMat);
    thumbBase.position.set(side * (hw - 0.02), -0.82, phoneD * 0.5 + 0.16);
    thumbBase.scale.set(0.9, 0.9, 0.72);
    thumbBase.rotation.z = side * 0.64;
    thumbBase.rotation.x = 0.16;
    handGrp.add(thumbBase);

    const thumbTip = new THREE.Mesh(capsuleGeo, skinMat);
    thumbTip.position.set(side * (hw - 0.3), -0.58, phoneD * 0.5 + 0.21);
    thumbTip.scale.set(0.8, 0.66, 0.66);
    thumbTip.rotation.z = side * 0.98;
    handGrp.add(thumbTip);

    // Three curled fingers wrapping the top/back rim
    for (let f = 0; f < 3; f++) {
      const finger = new THREE.Mesh(capsuleGeo, skinMat);
      finger.position.set(
        side * (hw + 0.16 - f * 0.22),
        0.52 - f * 0.48,
        -phoneD * 0.5 - 0.14
      );
      finger.scale.set(0.76, 1.05, 0.76);
      finger.rotation.z = side * 1.32;
      handGrp.add(finger);
    }

    rig.add(handGrp);
  };

  buildHandSide(-1);
  buildHandSide(1);

  disposables.push(
    bgTex,
    chassisGeo,
    chassisMat,
    bezelGeo,
    bezelMat,
    scrGeo,
    scrMat,
    skinMat,
    sleeveMat,
    capsuleGeo,
    palmGeo,
    armGeo
  );
}
