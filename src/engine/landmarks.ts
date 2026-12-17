import * as THREE from 'three';

function createScalePlaqueTexture(title: string, metric: string, accentHex = '#22c55e'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 176;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Dark beveled architectural plaque with crisp high-contrast typography
  ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 488, 152, 18);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.roundRect(28, 30, 12, 116, 6);
  ctx.fill();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 4;
  ctx.fillText(title.toUpperCase(), 58, 60, 420);

  ctx.fillStyle = accentHex;
  ctx.font = '800 46px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(metric.toUpperCase(), 58, 118, 420);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addGroundPlaque(
  parent: THREE.Group,
  title: string,
  metric: string,
  accentHex: string,
  w: number,
  h: number,
  pos: [number, number, number],
  rotX: number,
  disposables: Array<{ dispose: () => void }>
) {
  const tex = createScalePlaqueTexture(title, metric, accentHex);
  const geo = new THREE.PlaneGeometry(w, h);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(...pos);
  mesh.rotation.x = rotX;
  mesh.renderOrder = 3;
  parent.add(mesh);
  disposables.push(tex, geo, mat);
}

/**
 * Articulated real-scale Human (1.75m -> ~5.9 world units at 5.0 units/m with low stone podium)
 */
export function buildHumanScaleLandmark(
  shadowDiscGeo: THREE.BufferGeometry,
  shadowDiscMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(2.8, 2.8, 1);
  shadow.position.y = 0.014;
  group.add(shadow);

  const podiumMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.72,
    metalness: 0.14,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.25,
    metalness: 0.85,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.36,
    metalness: 0.25,
  });
  const trousersMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.82,
    metalness: 0.04,
  });
  const suitMat = new THREE.MeshStandardMaterial({
    color: '#1d3557',
    roughness: 0.74,
    metalness: 0.06,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.84,
    metalness: 0.0,
  });
  const tieMat = new THREE.MeshStandardMaterial({
    color: '#16a34a',
    roughness: 0.52,
    metalness: 0.12,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: '#dfa883',
    roughness: 0.58,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: '#231710',
    roughness: 0.86,
    metalness: 0.04,
  });

  const podiumGeo = new THREE.CylinderGeometry(0.95, 1.08, 0.14, 24);
  const trimGeo = new THREE.CylinderGeometry(0.98, 0.98, 0.03, 24);
  const podium = new THREE.Mesh(podiumGeo, podiumMat);
  podium.position.y = 0.07;
  podium.castShadow = true;
  podium.receiveShadow = true;
  const trim = new THREE.Mesh(trimGeo, trimMat);
  trim.position.y = 0.135;
  group.add(podium, trim);

  // Person articulated figure standing at podium top (y = 0.14 -> ~5.89)
  const person = new THREE.Group();
  person.position.y = 0.14;
  // Scale factor makes real 1.75m stature read crisply beside $100M pillar (~6.49 tall)
  const figScale = 3.28;
  person.scale.setScalar(figScale);

  const shoeGeo = new THREE.BoxGeometry(0.11, 0.065, 0.23);
  const calfGeo = new THREE.CylinderGeometry(0.068, 0.056, 0.42, 12);
  const thighGeo = new THREE.CylinderGeometry(0.088, 0.068, 0.44, 12);
  const pelvisGeo = new THREE.CylinderGeometry(0.155, 0.145, 0.16, 14);
  const torsoPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.148, 0.0),
    new THREE.Vector2(0.142, 0.18),
    new THREE.Vector2(0.185, 0.44),
    new THREE.Vector2(0.168, 0.54),
    new THREE.Vector2(0.068, 0.56),
    new THREE.Vector2(0.0, 0.56),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 16);
  const shirtGeo = new THREE.ConeGeometry(0.085, 0.24, 4);
  const tieGeo = new THREE.BoxGeometry(0.032, 0.24, 0.02);
  const neckGeo = new THREE.CylinderGeometry(0.05, 0.056, 0.11, 12);
  const headGeo = new THREE.SphereGeometry(0.105, 16, 14);
  const hairCapGeo = new THREE.SphereGeometry(0.111, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const upperArmGeo = new THREE.CylinderGeometry(0.056, 0.048, 0.30, 10);
  const forearmGeo = new THREE.CylinderGeometry(0.046, 0.036, 0.28, 10);
  const handGeo = new THREE.SphereGeometry(0.04, 10, 10);

  for (const side of [-1, 1]) {
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(side * 0.1, 0.032, 0.035);
    shoe.rotation.y = side * 0.08;
    shoe.castShadow = true;

    const calf = new THREE.Mesh(calfGeo, trousersMat);
    calf.position.set(side * 0.095, 0.25, 0);
    calf.castShadow = true;

    const thigh = new THREE.Mesh(thighGeo, trousersMat);
    thigh.position.set(side * 0.095, 0.67, 0);
    thigh.castShadow = true;

    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.205, 1.38, 0);
    armGroup.rotation.z = side * 0.12;
    const upperArm = new THREE.Mesh(upperArmGeo, suitMat);
    upperArm.position.y = -0.14;
    upperArm.castShadow = true;
    const forearm = new THREE.Mesh(forearmGeo, suitMat);
    forearm.position.set(0, -0.41, 0.025);
    forearm.rotation.x = -0.12;
    forearm.castShadow = true;
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.set(0, -0.56, 0.045);
    hand.castShadow = true;
    armGroup.add(upperArm, forearm, hand);

    person.add(shoe, calf, thigh, armGroup);
  }

  const pelvis = new THREE.Mesh(pelvisGeo, trousersMat);
  pelvis.position.y = 0.91;
  pelvis.scale.set(1.06, 1, 0.72);
  pelvis.castShadow = true;

  const torso = new THREE.Mesh(torsoGeo, suitMat);
  torso.position.y = 0.94;
  torso.scale.set(1.08, 1, 0.68);
  torso.castShadow = true;

  const shirt = new THREE.Mesh(shirtGeo, shirtMat);
  shirt.position.set(0, 1.36, 0.11);
  shirt.rotation.z = Math.PI;
  shirt.scale.set(0.9, 1, 0.22);

  const tie = new THREE.Mesh(tieGeo, tieMat);
  tie.position.set(0, 1.3, 0.128);

  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.set(0, 1.52, 0.01);
  neck.castShadow = true;

  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.set(0, 1.65, 0.015);
  head.scale.set(0.88, 1.08, 0.94);
  head.castShadow = true;

  const hair = new THREE.Mesh(hairCapGeo, hairMat);
  hair.position.set(0, 1.665, 0.005);
  hair.rotation.x = -0.22;
  hair.scale.set(0.9, 1.04, 0.97);
  hair.castShadow = true;

  const eyeGeo = new THREE.SphereGeometry(0.014, 8, 8);
  const noseGeo = new THREE.BoxGeometry(0.024, 0.048, 0.032);
  const shoulderGeo = new THREE.SphereGeometry(0.068, 10, 10);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, hairMat);
    eye.position.set(side * 0.036, 1.66, 0.1);
    const shoulder = new THREE.Mesh(shoulderGeo, suitMat);
    shoulder.position.set(side * 0.19, 1.41, 0);
    person.add(eye, shoulder);
  }
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.position.set(0, 1.64, 0.106);

  person.add(pelvis, torso, shirt, tie, neck, head, hair, nose);
  group.add(person);

  addGroundPlaque(
    group,
    'Human',
    '1.75 m (5\'9")',
    '#22c55e',
    2.45,
    0.85,
    [0, 0.72, 1.48],
    -0.28,
    disposables
  );

  disposables.push(
    podiumMat,
    trimMat,
    shoeMat,
    trousersMat,
    suitMat,
    shirtMat,
    tieMat,
    skinMat,
    hairMat,
    podiumGeo,
    trimGeo,
    shoeGeo,
    calfGeo,
    thighGeo,
    pelvisGeo,
    torsoGeo,
    shirtGeo,
    tieGeo,
    neckGeo,
    headGeo,
    hairCapGeo,
    eyeGeo,
    noseGeo,
    shoulderGeo,
    upperArmGeo,
    forearmGeo,
    handGeo
  );

  return group;
}

