import * as THREE from 'three';

export interface ClothConstraint {
  a: number;
  b: number;
  restLen: number;
}

export interface ClothSim {
  cols: number;
  rows: number;
  width: number;
  height: number;
  pos: Float32Array;
  prev: Float32Array;
  pinned: Uint8Array;
  constraints: ClothConstraint[];
  constraintA: Int32Array;
  constraintB: Int32Array;
  constraintRestLen: Float32Array;
  phase: number;
  simTime: number;
  geometry: THREE.BufferGeometry;
}

const REFERENCE_CLOTH_WIDTH = 1.85;
const EMPTY_INT32 = new Int32Array(0);
const EMPTY_FLOAT32 = new Float32Array(0);

/**
 * Computes a deterministic, lightweight traveling-wave flag pose and analytical normals
 * directly from (u, v, t, phase). Avoids costly per-frame Verlet/constraint relaxation
 * and eliminates the low-FPS substep spiral while keeping the hoist edge strictly pinned
 * and the free edge waving naturally at any pillar size or timeline seek position.
 */
function evaluateFlagWavePose(sim: ClothSim, t: number): void {
  const { cols, rows, pos, width, height, phase, geometry } = sim;
  const normalAttr = geometry.attributes.normal as THREE.BufferAttribute | undefined;
  const norms = normalAttr ? (normalAttr.array as Float32Array) : null;

  const invCols = cols > 0 ? 1 / cols : 0;
  const invRows = rows > 0 ? 1 / rows : 0;
  const safeW = Math.max(0.05, width);
  const safeH = Math.max(0.05, height);

  // Amplitude scales strictly with flag width so small & large flags wave proportionally
  const waveAmp = safeW * 0.082;
  const flutterAmp = safeW * 0.022;
  const droopAmp = safeH * 0.032;
  const yWaveAmp = safeH * 0.022;
  const kU = 6.8;
  const kV = 1.45;
  const wPrimary = 4.6;
  const kU2 = 13.0;
  const kV2 = -2.2;
  const wFlutter = 8.4;
  const kUY = 5.4;
  const wY = 3.8;
  const tuckMax = safeW * 0.018;

  for (let r = 0; r <= rows; r++) {
    const vNorm = r * invRows; // 0 = bottom, 1 = top
    const vCentered = vNorm - 0.5;
    const baseY = vCentered * safeH;
    const rowOff = r * (cols + 1);

    for (let c = 0; c <= cols; c++) {
      const uNorm = c * invCols; // 0 = hoist (pinned), 1 = fly edge
      const idx3 = (rowOff + c) * 3;

      if (c === 0) {
        pos[idx3] = 0;
        pos[idx3 + 1] = baseY;
        pos[idx3 + 2] = 0;
        if (norms) {
          norms[idx3] = 0;
          norms[idx3 + 1] = 0;
          norms[idx3 + 2] = 1;
        }
        continue;
      }

      // Smooth ramp from 0 at pole edge to 1 at free edge
      const env = uNorm * (0.38 + 0.62 * uNorm);
      const dEnv = 0.38 + 1.24 * uNorm;

      const arg1 = uNorm * kU - t * wPrimary + vCentered * kV + phase;
      const arg2 = uNorm * kU2 - t * wFlutter + vCentered * kV2 + phase * 1.7;
      const argY = uNorm * kUY - t * wY + phase * 0.9;

      const s1 = Math.sin(arg1);
      const c1 = Math.cos(arg1);
      const s2 = Math.sin(arg2);
      const c2 = Math.cos(arg2);
      const sY = Math.sin(argY);

      const waveVal = s1 * waveAmp + s2 * flutterAmp;
      const z = waveVal * env;
      // Subtle arc-length tuck on X keeps wave crests from over-stretching the cloth width
      const x = uNorm * safeW - tuckMax * env * s1 * s1;
      // Gentle gravity droop + subtle vertical breeze lift
      const y = baseY - droopAmp * uNorm * uNorm + sY * yWaveAmp * uNorm;

      pos[idx3] = x;
      pos[idx3 + 1] = y;
      pos[idx3 + 2] = z;

      if (norms) {
        // Analytical partial derivatives of z(u, v) for crisp fold shading without computeVertexNormals()
        const dzDu = (dEnv * waveVal + env * (c1 * kU * waveAmp + c2 * kU2 * flutterAmp)) / safeW;
        const dzDv = (env * (c1 * kV * waveAmp + c2 * kV2 * flutterAmp)) / safeH;
        const nx = -dzDu;
        const ny = -dzDv;
        const invLen = 1 / Math.sqrt(nx * nx + ny * ny + 1.0);
        norms[idx3] = nx * invLen;
        norms[idx3 + 1] = ny * invLen;
        norms[idx3 + 2] = invLen;
      }
    }
  }

  sim.simTime = t;
  (geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  if (normalAttr) {
    normalAttr.needsUpdate = true;
  }
}

export function createFlagClothSim(
  width = REFERENCE_CLOTH_WIDTH,
  height = 1.15,
  cols = 14,
  rows = 7,
  phase = 0
): ClothSim {
  const safeCols = Math.max(2, Math.round(cols));
  const safeRows = Math.max(2, Math.round(rows));
  const numVerts = (safeCols + 1) * (safeRows + 1);
  const pos = new Float32Array(numVerts * 3);
  const prev = pos; // Kept for interface compatibility; analytical wave needs no velocity buffer
  const normals = new Float32Array(numVerts * 3);
  const pinned = new Uint8Array(numVerts);
  const uvs = new Float32Array(numVerts * 2);

  for (let r = 0; r <= safeRows; r++) {
    const vNorm = r / safeRows; // 0 = bottom, 1 = top
    const y = (vNorm - 0.5) * height;
    for (let c = 0; c <= safeCols; c++) {
      const uNorm = c / safeCols; // 0 = hoist (pinned), 1 = fly edge
      const idx = r * (safeCols + 1) + c;
      pos[idx * 3] = uNorm * width;
      pos[idx * 3 + 1] = y;
      pos[idx * 3 + 2] = 0;
      normals[idx * 3 + 2] = 1;
      uvs[idx * 2] = uNorm;
      uvs[idx * 2 + 1] = vNorm;
      if (c === 0) pinned[idx] = 1;
    }
  }

  const indices: number[] = [];
  for (let r = 0; r < safeRows; r++) {
    for (let c = 0; c < safeCols; c++) {
      const a = r * (safeCols + 1) + c;
      const b = a + 1;
      const d = (r + 1) * (safeCols + 1) + c;
      const e = d + 1;
      indices.push(a, b, e, a, e, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);

  const sim: ClothSim = {
    cols: safeCols,
    rows: safeRows,
    width,
    height,
    pos,
    prev,
    pinned,
    constraints: [],
    constraintA: EMPTY_INT32,
    constraintB: EMPTY_INT32,
    constraintRestLen: EMPTY_FLOAT32,
    phase,
    simTime: -1,
    geometry,
  };

  evaluateFlagWavePose(sim, 0);
  // Generous static bounding sphere covering full wave excursion so frustum culling never clips crests
  const rMax = Math.sqrt(width * width + height * height * 0.25) + width * 0.22;
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(width * 0.5, 0, 0), rMax);
  return sim;
}

export function updateClothSimAtTime(sim: ClothSim, t: number): void {
  if (Math.abs(t - sim.simTime) < 1e-4) {
    return;
  }
  evaluateFlagWavePose(sim, t);
}

/**
 * Resizes an existing waving flag mesh to match the loaded flag's native aspect ratio
 * and re-evaluates its wave pose at the current timestamp with zero reset overhead.
 */
export function resizeFlagClothSim(sim: ClothSim, width: number, height: number): void {
  if (
    Math.abs(sim.width - width) <= 1e-4 &&
    Math.abs(sim.height - height) <= 1e-4
  ) {
    return;
  }
  sim.width = width;
  sim.height = height;
  const rMax = Math.sqrt(width * width + height * height * 0.25) + width * 0.22;
  if (sim.geometry.boundingSphere) {
    sim.geometry.boundingSphere.center.set(width * 0.5, 0, 0);
    sim.geometry.boundingSphere.radius = rMax;
  }
  evaluateFlagWavePose(sim, sim.simTime >= 0 ? sim.simTime : 0);
}
