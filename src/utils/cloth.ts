import * as THREE from 'three';

export interface ClothConstraint {
  a: number;
  b: number;
  restLen: number;
  kind: 0 | 1 | 2; // 0 = structural, 1 = shear (diagonal), 2 = bend (skip-2)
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
  constraintStiff: Float32Array;
  phase: number;
  simTime: number;
  stepAccum: number;
  geometry: THREE.BufferGeometry;
}

const REFERENCE_CLOTH_WIDTH = 1.85;
const FIXED_STEP_DT = 1 / 60;
const SEEK_PREROLL_SEC = 1.2;
const SEEK_PREROLL_STEPS = Math.round(SEEK_PREROLL_SEC / FIXED_STEP_DT);
const VERLET_DAMPING = 0.992;
const CONSTRAINT_ITERS = 3;

function buildConstraintArrays(
  cols: number,
  rows: number,
  width: number,
  height: number
): {
  constraints: ClothConstraint[];
  constraintA: Int32Array;
  constraintB: Int32Array;
  constraintRestLen: Float32Array;
  constraintStiff: Float32Array;
} {
  const dx = width / cols;
  const dy = height / rows;
  const diag = Math.hypot(dx, dy);
  const bendH = dx * 2;
  const bendV = dy * 2;
  const constraints: ClothConstraint[] = [];

  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const idx = r * (cols + 1) + c;
      if (c < cols) {
        constraints.push({ a: idx, b: idx + 1, restLen: dx, kind: 0 });
      }
      if (r < rows) {
        constraints.push({ a: idx, b: idx + cols + 1, restLen: dy, kind: 0 });
      }
      // X-bracing diagonal shear springs preserve rectangular grid shape under 3D wind waves
      if (r < rows && c < cols) {
        const up = idx + cols + 1;
        constraints.push({ a: idx, b: up + 1, restLen: diag, kind: 1 });
        constraints.push({ a: idx + 1, b: up, restLen: diag, kind: 1 });
      }
      // Bending springs resist sharp kinks and give realistic woven cloth stiffness
      if (c + 2 <= cols) {
        constraints.push({ a: idx, b: idx + 2, restLen: bendH, kind: 2 });
      }
      if (r + 2 <= rows) {
        constraints.push({ a: idx, b: idx + (cols + 1) * 2, restLen: bendV, kind: 2 });
      }
    }
  }

  const n = constraints.length;
  const constraintA = new Int32Array(n);
  const constraintB = new Int32Array(n);
  const constraintRestLen = new Float32Array(n);
  const constraintStiff = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const k = constraints[i];
    constraintA[i] = k.a;
    constraintB[i] = k.b;
    constraintRestLen[i] = k.restLen;
    constraintStiff[i] = k.kind === 0 ? 1.0 : k.kind === 1 ? 0.98 : 0.3;
  }

  return {
    constraints,
    constraintA,
    constraintB,
    constraintRestLen,
    constraintStiff,
  };
}

function resetClothToRestPose(sim: ClothSim): void {
  const { cols, rows, pos, prev, width, height } = sim;
  const invCols = cols > 0 ? 1 / cols : 0;
  const invRows = rows > 0 ? 1 / rows : 0;
  for (let r = 0; r <= rows; r++) {
    const vNorm = r * invRows;
    const y = (vNorm - 0.5) * height;
    const rowOff = r * (cols + 1);
    for (let c = 0; c <= cols; c++) {
      const idx3 = (rowOff + c) * 3;
      const x = c * invCols * width;
      pos[idx3] = x;
      pos[idx3 + 1] = y;
      pos[idx3 + 2] = 0;
      prev[idx3] = x;
      prev[idx3 + 1] = y;
      prev[idx3 + 2] = 0;
    }
  }
}

function stepPhysicsSubstep(sim: ClothSim, t: number): void {
  const {
    cols,
    rows,
    pos,
    prev,
    pinned,
    constraints,
    constraintA,
    constraintB,
    constraintRestLen,
    constraintStiff,
    width,
    height,
    phase,
  } = sim;

  const safeW = Math.max(0.05, width);
  const safeH = Math.max(0.05, height);
  const stride = cols + 1;
  const invCols = 1 / cols;
  const invRows = 1 / rows;
  const dt = FIXED_STEP_DT;
  const dt2 = dt * dt;

  // 1. Velocity Verlet integration + gravity and travelling normal-projected wind force
  for (let r = 0; r <= rows; r++) {
    const vNorm = r * invRows;
    const vCentered = vNorm - 0.5;
    const restY = vCentered * safeH;
    const rowOff = r * stride;

    const rPrev = r > 0 ? r - 1 : 0;
    const rNext = r < rows ? r + 1 : rows;

    const rawWdx = 1;
    const rawWdy = 0.05;
    const rawWdz = 0.35 * Math.sin(t * 2.3 + phase + r * 0.4);
    const invWindLen = 1 / Math.hypot(rawWdx, rawWdy, rawWdz);
    const wdx = rawWdx * invWindLen;
    const wdy = rawWdy * invWindLen;
    const wdz = rawWdz * invWindLen;

    for (let c = 0; c <= cols; c++) {
      const pIdx = rowOff + c;
      const i3 = pIdx * 3;
      if (pinned[pIdx]) {
        pos[i3] = 0;
        pos[i3 + 1] = restY;
        pos[i3 + 2] = 0;
        prev[i3] = 0;
        prev[i3 + 1] = restY;
        prev[i3 + 2] = 0;
        continue;
      }

      const x = pos[i3];
      const y = pos[i3 + 1];
      const z = pos[i3 + 2];

      // Local grid tangent vectors for aerodynamic normal drag
      const cPrev = c > 0 ? c - 1 : 0;
      const cNext = c < cols ? c + 1 : cols;
      const iU0 = (rowOff + cPrev) * 3;
      const iU1 = (rowOff + cNext) * 3;
      const iV0 = (rPrev * stride + c) * 3;
      const iV1 = (rNext * stride + c) * 3;

      const ux = pos[iU1] - pos[iU0];
      const uy = pos[iU1 + 1] - pos[iU0 + 1];
      const uz = pos[iU1 + 2] - pos[iU0 + 2];
      const vxGrid = pos[iV1] - pos[iV0];
      const vyGrid = pos[iV1 + 1] - pos[iV0 + 1];
      const vzGrid = pos[iV1 + 2] - pos[iV0 + 2];

      let nx = uy * vzGrid - uz * vyGrid;
      let ny = uz * vxGrid - ux * vzGrid;
      let nz = ux * vyGrid - uy * vxGrid;
      const nLen = Math.hypot(nx, ny, nz);
      if (nLen > 1e-6) {
        const invN = 1 / nLen;
        nx *= invN;
        ny *= invN;
        nz *= invN;
      } else {
        nx = 0;
        ny = 0;
        nz = 1;
      }

      const u = c * invCols;
      const windT = t - u * 0.35;
      const windBase = Math.max(
        2.4,
        6.0 +
          2.5 * Math.sin(windT * 0.6 + phase) +
          1.2 * Math.sin(windT * 1.9 + phase * 1.7)
      );
      const windLocal =
        windBase * (0.85 + 0.3 * Math.sin(windT * 3.1 + r * 0.5 + phase));
      const flutter = 0.7 + 0.6 * u * u;
      const dotNW = nx * wdx + ny * wdy + nz * wdz;
      const windNormalAccel = windLocal * dotNW * flutter;
      const ax = windNormalAccel * nx + 0.35 * windLocal;
      const ay = -4.0 + windNormalAccel * ny;
      const az = windNormalAccel * nz;

      const nextX = x + (x - prev[i3]) * VERLET_DAMPING + ax * dt2;
      const nextY = y + (y - prev[i3 + 1]) * VERLET_DAMPING + ay * dt2;
      const nextZ = z + (z - prev[i3 + 2]) * VERLET_DAMPING + az * dt2;

      prev[i3] = x;
      prev[i3 + 1] = y;
      prev[i3 + 2] = z;
      pos[i3] = nextX;
      pos[i3 + 1] = nextY;
      pos[i3 + 2] = nextZ;
    }
  }

  // 2. Relax structural, diagonal shear, and bending springs to preserve exact cloth rectangle
  const numConstraints = constraintA.length;
  for (let iter = 0; iter < CONSTRAINT_ITERS; iter++) {
    for (let k = 0; k < numConstraints; k++) {
      const a = constraintA[k];
      const b = constraintB[k];
      const ia = a * 3;
      const ib = b * 3;
      const dx = pos[ib] - pos[ia];
      const dy = pos[ib + 1] - pos[ia + 1];
      const dz = pos[ib + 2] - pos[ia + 2];
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 1e-7) continue;

      const diff = ((dist - constraintRestLen[k]) / dist) * constraintStiff[k];
      const pinA = pinned[a];
      const pinB = pinned[b];
      if (pinA && pinB) continue;

      if (pinA) {
        pos[ib] -= dx * diff;
        pos[ib + 1] -= dy * diff;
        pos[ib + 2] -= dz * diff;
      } else if (pinB) {
        pos[ia] += dx * diff;
        pos[ia + 1] += dy * diff;
        pos[ia + 2] += dz * diff;
      } else {
        const half = diff * 0.5;
        const cx = dx * half;
        const cy = dy * half;
        const cz = dz * half;
        pos[ia] += cx;
        pos[ia + 1] += cy;
        pos[ia + 2] += cz;
        pos[ib] -= cx;
        pos[ib + 1] -= cy;
        pos[ib + 2] -= cz;
      }
    }

    // Keep hoist column strictly pinned and prevent vertices from passing behind the pole
    for (let r = 0; r <= rows; r++) {
      const restY = (r * invRows - 0.5) * safeH;
      const rowOff = r * stride;
      const p0 = rowOff * 3;
      pos[p0] = 0;
      pos[p0 + 1] = restY;
      pos[p0 + 2] = 0;

      for (let c = 1; c <= cols; c++) {
        const pi = (rowOff + c) * 3;
        if (pos[pi] < 0) {
          pos[pi] = 0;
        }
      }
    }
  }

  // 3. Stretch limit: pull back any structural edge longer than 1.06 * rest length
  for (let k = 0; k < numConstraints; k++) {
    if (constraints[k].kind !== 0) continue;
    const a = constraintA[k];
    const b = constraintB[k];
    const maxLen = constraintRestLen[k] * 1.06;
    const ia = a * 3;
    const ib = b * 3;
    const dx = pos[ib] - pos[ia];
    const dy = pos[ib + 1] - pos[ia + 1];
    const dz = pos[ib + 2] - pos[ia + 2];
    const dist = Math.hypot(dx, dy, dz);
    if (dist <= maxLen || dist < 1e-7) continue;

    const pinA = pinned[a];
    const pinB = pinned[b];
    if (pinA && pinB) continue;

    const corr = (dist - maxLen) / dist;
    if (pinA) {
      pos[ib] -= dx * corr;
      pos[ib + 1] -= dy * corr;
      pos[ib + 2] -= dz * corr;
    } else if (pinB) {
      pos[ia] += dx * corr;
      pos[ia + 1] += dy * corr;
      pos[ia + 2] += dz * corr;
    } else {
      const half = corr * 0.5;
      const cx = dx * half;
      const cy = dy * half;
      const cz = dz * half;
      pos[ia] += cx;
      pos[ia + 1] += cy;
      pos[ia + 2] += cz;
      pos[ib] -= cx;
      pos[ib + 1] -= cy;
      pos[ib + 2] -= cz;
    }
  }
}

function updateClothNormals(sim: ClothSim): void {
  const { cols, rows, pos, geometry } = sim;
  const normalAttr = geometry.attributes.normal as THREE.BufferAttribute | undefined;
  const norms = normalAttr ? (normalAttr.array as Float32Array) : null;
  if (!norms) return;

  const stride = cols + 1;
  for (let r = 0; r <= rows; r++) {
    const rPrev = r > 0 ? r - 1 : 0;
    const rNext = r < rows ? r + 1 : rows;
    const rowOff = r * stride;
    for (let c = 0; c <= cols; c++) {
      const cPrev = c > 0 ? c - 1 : 0;
      const cNext = c < cols ? c + 1 : cols;
      const iU0 = (rowOff + cPrev) * 3;
      const iU1 = (rowOff + cNext) * 3;
      const iV0 = (rPrev * stride + c) * 3;
      const iV1 = (rNext * stride + c) * 3;

      const ux = pos[iU1] - pos[iU0];
      const uy = pos[iU1 + 1] - pos[iU0 + 1];
      const uz = pos[iU1 + 2] - pos[iU0 + 2];
      const vx = pos[iV1] - pos[iV0];
      const vy = pos[iV1 + 1] - pos[iV0 + 1];
      const vz = pos[iV1 + 2] - pos[iV0 + 2];

      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz);
      const i3 = (rowOff + c) * 3;
      if (len > 1e-6) {
        const inv = 1 / len;
        norms[i3] = nx * inv;
        norms[i3 + 1] = ny * inv;
        norms[i3 + 2] = nz * inv;
      } else {
        norms[i3] = 0;
        norms[i3 + 1] = 0;
        norms[i3 + 2] = 1;
      }
    }
  }
  normalAttr!.needsUpdate = true;
}

function updateClothFoldColors(sim: ClothSim): void {
  const { cols, rows, pos, width, geometry } = sim;
  const colorAttr = geometry.attributes.color as THREE.BufferAttribute | undefined;
  const colors = colorAttr ? (colorAttr.array as Float32Array) : null;
  if (!colors) return;

  const stride = cols + 1;
  const denom = Math.max(1e-6, 0.035 * width);
  const invCols = 1 / cols;

  for (let r = 1; r < rows; r++) {
    const rowOff = r * stride;
    const prevRowOff = (r - 1) * stride;
    const nextRowOff = (r + 1) * stride;
    for (let c = 1; c < cols; c++) {
      const i3 = (rowOff + c) * 3;
      const z = pos[i3 + 2];
      const lap =
        z -
        0.25 *
          (pos[(rowOff + c - 1) * 3 + 2] +
            pos[(rowOff + c + 1) * 3 + 2] +
            pos[(prevRowOff + c) * 3 + 2] +
            pos[(nextRowOff + c) * 3 + 2]);
      const ao = Math.min(1, Math.max(0, Math.abs(lap) / denom));
      const u = c * invCols;
      const shade = (1 - 0.55 * ao) * (0.88 + 0.12 * u);
      colors[i3] = shade;
      colors[i3 + 1] = shade;
      colors[i3 + 2] = shade;
    }
  }

  for (let r = 0; r <= rows; r++) {
    const rr = r === 0 ? 1 : r === rows ? rows - 1 : r;
    const rowOff = r * stride;
    for (let c = 0; c <= cols; c++) {
      if (r > 0 && r < rows && c > 0 && c < cols) continue;
      const cc = c === 0 ? 1 : c === cols ? cols - 1 : c;
      const s = colors[(rr * stride + cc) * 3];
      const dst3 = (rowOff + c) * 3;
      colors[dst3] = s;
      colors[dst3 + 1] = s;
      colors[dst3 + 2] = s;
    }
  }

  colorAttr!.needsUpdate = true;
}

function commitGeometry(sim: ClothSim, t: number): void {
  sim.simTime = t;
  (sim.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  updateClothNormals(sim);
  updateClothFoldColors(sim);
}

function evaluateDeterministicAtTime(sim: ClothSim, t: number): void {
  resetClothToRestPose(sim);
  sim.stepAccum = 0;
  const startT = t - SEEK_PREROLL_SEC;
  for (let s = 1; s <= SEEK_PREROLL_STEPS; s++) {
    stepPhysicsSubstep(sim, startT + s * FIXED_STEP_DT);
  }
  commitGeometry(sim, t);
}

export function createFlagClothSim(
  width = REFERENCE_CLOTH_WIDTH,
  height = 1.15,
  cols = 12,
  rows = 6,
  phase = 0
): ClothSim {
  const safeCols = Math.max(2, Math.round(cols));
  const safeRows = Math.max(2, Math.round(rows));
  const safeW = Math.max(0.05, width);
  const safeH = Math.max(0.05, height);
  const numVerts = (safeCols + 1) * (safeRows + 1);
  const pos = new Float32Array(numVerts * 3);
  const prev = new Float32Array(numVerts * 3);
  const normals = new Float32Array(numVerts * 3);
  const pinned = new Uint8Array(numVerts);
  const uvs = new Float32Array(numVerts * 2);

  for (let r = 0; r <= safeRows; r++) {
    const vNorm = r / safeRows; // 0 = bottom, 1 = top
    const y = (vNorm - 0.5) * safeH;
    for (let c = 0; c <= safeCols; c++) {
      const uNorm = c / safeCols; // 0 = hoist (pinned), 1 = fly edge
      const idx = r * (safeCols + 1) + c;
      const x = uNorm * safeW;
      pos[idx * 3] = x;
      pos[idx * 3 + 1] = y;
      pos[idx * 3 + 2] = 0;
      prev[idx * 3] = x;
      prev[idx * 3 + 1] = y;
      prev[idx * 3 + 2] = 0;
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
  const colors = new Float32Array(numVerts * 3).fill(1);
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);

  const built = buildConstraintArrays(safeCols, safeRows, safeW, safeH);

  const sim: ClothSim = {
    cols: safeCols,
    rows: safeRows,
    width: safeW,
    height: safeH,
    pos,
    prev,
    pinned,
    constraints: built.constraints,
    constraintA: built.constraintA,
    constraintB: built.constraintB,
    constraintRestLen: built.constraintRestLen,
    constraintStiff: built.constraintStiff,
    phase,
    simTime: -1,
    stepAccum: 0,
    geometry,
  };

  evaluateDeterministicAtTime(sim, 0);
  // Generous static bounding sphere covering full wave excursion so frustum culling never clips crests
  const rMax = Math.sqrt(safeW * safeW + safeH * safeH * 0.25) + safeW * 0.25;
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(safeW * 0.5, 0, 0), rMax);
  return sim;
}

export function updateClothSimAtTime(sim: ClothSim, t: number): void {
  if (Math.abs(t - sim.simTime) < 1e-4) {
    return;
  }
  const delta = t - sim.simTime;
  if (sim.simTime < 0 || delta < -1e-4 || delta > 0.18) {
    // Initial evaluation or seek/scrub jump: deterministic fixed-step warm-up from rest
    evaluateDeterministicAtTime(sim, t);
    return;
  }

  // Smooth continuous playback: integrate true Verlet physics forward with fixed 1/60s substeps (capped at 2 per frame)
  sim.stepAccum += delta;
  let steps = 0;
  let curT = sim.simTime;
  while (sim.stepAccum >= FIXED_STEP_DT - 1e-6 && steps < 2) {
    curT += FIXED_STEP_DT;
    stepPhysicsSubstep(sim, curT);
    sim.stepAccum -= FIXED_STEP_DT;
    steps++;
  }
  if (sim.stepAccum >= FIXED_STEP_DT - 1e-6) {
    sim.stepAccum = 0;
  } else if (steps === 0) {
    // Sub-frame micro advance (< 16.6ms): advance one small step on current velocity state
    stepPhysicsSubstep(sim, t);
  }
  commitGeometry(sim, t);
}

/**
 * Resizes an existing waving flag mesh and all spring constraint rest lengths to match
 * the loaded flag's native aspect ratio with zero pinching or distortion.
 */
export function resizeFlagClothSim(sim: ClothSim, width: number, height: number): void {
  const safeW = Math.max(0.05, width);
  const safeH = Math.max(0.05, height);
  if (
    Math.abs(sim.width - safeW) <= 1e-4 &&
    Math.abs(sim.height - safeH) <= 1e-4
  ) {
    return;
  }
  sim.width = safeW;
  sim.height = safeH;

  const built = buildConstraintArrays(sim.cols, sim.rows, safeW, safeH);
  sim.constraints = built.constraints;
  sim.constraintA = built.constraintA;
  sim.constraintB = built.constraintB;
  sim.constraintRestLen = built.constraintRestLen;
  sim.constraintStiff = built.constraintStiff;

  const rMax = Math.sqrt(safeW * safeW + safeH * safeH * 0.25) + safeW * 0.25;
  if (sim.geometry.boundingSphere) {
    sim.geometry.boundingSphere.center.set(safeW * 0.5, 0, 0);
    sim.geometry.boundingSphere.radius = rMax;
  }
  const targetT = sim.simTime >= 0 ? sim.simTime : 0;
  evaluateDeterministicAtTime(sim, targetT);
}
