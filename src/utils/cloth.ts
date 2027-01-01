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
  invMass: Float32Array;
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
const INV_FIXED_DT = 60;
const SEEK_PREROLL_SEC = 2.0;
const SEEK_PREROLL_STEPS = Math.round(SEEK_PREROLL_SEC / FIXED_STEP_DT);
// Real physical gravity acceleration (m/s^2), scaled proportionally to flag width for scale invariance
const GRAVITY_ACCEL = -9.81;
// Subtle internal fabric hysteresis damping (air drag itself comes from real relative-velocity aerodynamics)
const STRUCTURAL_DAMPING = 0.986;
const CONSTRAINT_ITERS = 5;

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
    constraintStiff[i] = k.kind === 0 ? 1.0 : k.kind === 1 ? 0.95 : 0.28;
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
    invMass,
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

  // Scale physical accelerations with flag width so small and large flags share the same dynamic feel
  const clothScale = safeW / REFERENCE_CLOTH_WIDTH;
  const maxRelSpeed = 28.0 * clothScale;
  // Real physical gravity (-9.81 m/s^2 scaled for cloth units) gives the unsupported fly end a natural downward drape
  const gravityY = GRAVITY_ACCEL * clothScale * 0.14;

  // Atmospheric gust envelope (non-repeating layered frequencies representing natural wind gusts & lulls)
  const gust =
    1.0 +
    0.22 * Math.sin(t * 0.71 + phase * 0.9) +
    0.12 * Math.sin(t * 1.57 + phase * 1.8) +
    0.05 * Math.sin(t * 2.83 + phase * 2.4);
  const gustClamped = Math.max(0.65, Math.min(1.38, gust));

  // Real brisk breeze blowing primarily along +X (m/s scaled to cloth units)
  const baseWindX = 9.4 * gustClamped * clothScale;
  const poleWakeOmega = 5.1;
  const wakeK = 6.8 / safeW;
  const aeroScale = 0.068 / clothScale; // keeps quadratic drag F ~ |v_rel|*v_rel scale-invariant
  const cDragNormal = 3.0 * aeroScale;
  const cDragTangent = 1.35 * aeroScale;
  const poleR = safeH * 0.025;

  // 1. Velocity Verlet integration with real gravity, inertia, spatial wind field & relative-velocity quadratic drag
  for (let r = 0; r <= rows; r++) {
    const vNorm = r * invRows;
    const vCentered = vNorm - 0.5;
    const restY = vCentered * safeH;
    const rowOff = r * stride;

    const rPrev = r > 0 ? r - 1 : 0;
    const rNext = r < rows ? r + 1 : rows;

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

      // Real instantaneous vertex velocity (units/sec)
      const dxStep = x - prev[i3];
      const dyStep = y - prev[i3 + 1];
      const dzStep = z - prev[i3 + 2];
      const velX = dxStep * INV_FIXED_DT;
      const velY = dyStep * INV_FIXED_DT;
      const velZ = dzStep * INV_FIXED_DT;

      // Actual surface normal from current deformed cloth neighbors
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

      // Spatial wind velocity field W(x, y, z, t):
      // Steady +X breeze + mild vertical updraft gusts + von Karman vortex shedding behind the cylindrical pole
      const u = Math.max(0, Math.min(1, x / safeW));
      const wakeEnv = Math.min(1, u * 1.4) * (0.55 + 0.45 * u);
      const yNorm = y / safeH;

      const turbX = 1.2 * clothScale * Math.sin(x * wakeK * 0.75 - t * 3.1 + yNorm * 1.6 + phase);
      const turbY =
        (0.95 * Math.sin(x * wakeK * 0.65 - t * 3.5 + yNorm * 1.4 + phase * 1.3) +
          0.45 * Math.cos(x * wakeK * 1.3 - t * 5.9 - yNorm * 2.2 + phase * 0.7)) *
        clothScale *
        wakeEnv;
      // Alternating vortices shed off the flagpole drive natural travelling cloth flutter through real aerodynamic drag
      const vortexZ =
        (5.2 * Math.sin(x * wakeK - t * poleWakeOmega + yNorm * 0.35 + phase) +
          2.1 * Math.sin(x * wakeK * 1.85 - t * poleWakeOmega * 1.68 - yNorm * 0.8 + phase * 1.7) +
          0.9 * Math.sin(x * wakeK * 2.9 - t * poleWakeOmega * 2.45 + yNorm * 1.4 + phase * 2.3)) *
        clothScale *
        gustClamped *
        wakeEnv;

      // Subtle atmospheric cross-breeze drift shifts the whole flag organically side-to-side
      const crossDriftZ =
        (0.95 * Math.sin(t * 0.93 + phase * 1.1) + 0.45 * Math.sin(t * 1.91 + phase * 2.2)) *
        clothScale;

      const windX = baseWindX + turbX;
      const windY = turbY;
      const windZ = vortexZ + crossDriftZ;

      // Relative air velocity over the moving fabric element: v_rel = W(x, y, z, t) - v_cloth
      const relX = windX - velX;
      const relY = windY - velY;
      const relZ = windZ - velZ;
      let relSpeed = Math.hypot(relX, relY, relZ);
      if (relSpeed > maxRelSpeed) {
        relSpeed = maxRelSpeed;
      }

      // Quadratic aerodynamic form drag (normal pressure) + skin friction (tangential shear)
      const vDotN = relX * nx + relY * ny + relZ * nz;
      const dragN = cDragNormal * relSpeed * vDotN;
      const dragT = cDragTangent * relSpeed;

      const tanX = relX - vDotN * nx;
      const tanY = relY - vDotN * ny;
      const tanZ = relZ - vDotN * nz;

      const invM = invMass[pIdx];
      // Total acceleration = gravity + (aerodynamic normal pressure + tangential skin friction) * invMass
      const ax = (dragN * nx + dragT * tanX) * invM;
      const ay = gravityY + (dragN * ny + dragT * tanY) * invM;
      const az = (dragN * nz + dragT * tanZ) * invM;

      // Velocity Verlet position step with minimal internal fabric hysteresis damping
      const nextX = x + dxStep * STRUCTURAL_DAMPING + ax * dt2;
      const nextY = y + dyStep * STRUCTURAL_DAMPING + ay * dt2;
      const nextZ = z + dzStep * STRUCTURAL_DAMPING + az * dt2;

      prev[i3] = x;
      prev[i3 + 1] = y;
      prev[i3 + 2] = z;
      pos[i3] = nextX;
      pos[i3 + 1] = nextY;
      pos[i3 + 2] = nextZ;
    }
  }

  // 2. Inverse-mass-weighted Gauss-Seidel constraint relaxation (alternating sweep eliminates sag bias)
  const numConstraints = constraintA.length;
  for (let iter = 0; iter < CONSTRAINT_ITERS; iter++) {
    const forward = (iter & 1) === 0;
    const startK = forward ? 0 : numConstraints - 1;
    const endK = forward ? numConstraints : -1;
    const stepK = forward ? 1 : -1;

    for (let k = startK; k !== endK; k += stepK) {
      const a = constraintA[k];
      const b = constraintB[k];
      const wa = invMass[a];
      const wb = invMass[b];
      const wSum = wa + wb;
      if (wSum <= 1e-9) continue;

      const ia = a * 3;
      const ib = b * 3;
      const dx = pos[ib] - pos[ia];
      const dy = pos[ib + 1] - pos[ia + 1];
      const dz = pos[ib + 2] - pos[ia + 2];
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 1e-7) continue;

      const corr = ((dist - constraintRestLen[k]) / dist) * (constraintStiff[k] / wSum);
      if (wa > 0) {
        const fa = wa * corr;
        pos[ia] += dx * fa;
        pos[ia + 1] += dy * fa;
        pos[ia + 2] += dz * fa;
      }
      if (wb > 0) {
        const fb = wb * corr;
        pos[ib] -= dx * fb;
        pos[ib + 1] -= dy * fb;
        pos[ib + 2] -= dz * fb;
      }
    }

    // Enforce hoist pinning and solid cylindrical flagpole collision so cloth wraps outside the pole
    for (let r = 0; r <= rows; r++) {
      const restY = (r * invRows - 0.5) * safeH;
      const rowOff = r * stride;
      const p0 = rowOff * 3;
      pos[p0] = 0;
      pos[p0 + 1] = restY;
      pos[p0 + 2] = 0;

      for (let c = 1; c <= cols; c++) {
        const pi = (rowOff + c) * 3;
        const px = pos[pi];
        const pz = pos[pi + 2];
        if (px < poleR) {
          const rad = Math.hypot(px, pz);
          if (px < 0) {
            pos[pi] = 0;
          }
          if (rad < poleR && rad > 1e-5) {
            const push = poleR / rad;
            pos[pi] = Math.max(0, px * push);
            pos[pi + 2] = pz * push;
          }
        }
      }
    }
  }

  // 3. Inextensible woven cloth stretch limit (four alternating sweeps keep fabric length accurate without rubber creep)
  for (let pass = 0; pass < 4; pass++) {
    const forward = (pass & 1) === 0;
    const startK = forward ? 0 : numConstraints - 1;
    const endK = forward ? numConstraints : -1;
    const stepK = forward ? 1 : -1;
    for (let k = startK; k !== endK; k += stepK) {
      if (constraints[k].kind !== 0) continue;
      const a = constraintA[k];
      const b = constraintB[k];
      const maxLen = constraintRestLen[k] * 1.015;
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
  const normalAttr = geometry.attributes.normal as THREE.BufferAttribute | undefined;
  const colors = colorAttr ? (colorAttr.array as Float32Array) : null;
  const norms = normalAttr ? (normalAttr.array as Float32Array) : null;
  if (!colors || !norms) return;

  const stride = cols + 1;
  const denom = Math.max(1e-6, 0.032 * width);
  const invCols = 1 / cols;

  // Real 3D normal-projected mean curvature ambient occlusion (concave folds darken regardless of orientation)
  for (let r = 1; r < rows; r++) {
    const rowOff = r * stride;
    const prevRowOff = (r - 1) * stride;
    const nextRowOff = (r + 1) * stride;
    for (let c = 1; c < cols; c++) {
      const i3 = (rowOff + c) * 3;
      const iL = (rowOff + c - 1) * 3;
      const iR = (rowOff + c + 1) * 3;
      const iD = (prevRowOff + c) * 3;
      const iU = (nextRowOff + c) * 3;
      const lx = pos[i3] - 0.25 * (pos[iL] + pos[iR] + pos[iD] + pos[iU]);
      const ly = pos[i3 + 1] - 0.25 * (pos[iL + 1] + pos[iR + 1] + pos[iD + 1] + pos[iU + 1]);
      const lz = pos[i3 + 2] - 0.25 * (pos[iL + 2] + pos[iR + 2] + pos[iD + 2] + pos[iU + 2]);
      const curvature = lx * norms[i3] + ly * norms[i3 + 1] + lz * norms[i3 + 2];
      const normK = Math.max(-1, Math.min(1, curvature / denom));
      const valleyDark = normK < 0 ? -normK * 0.28 : 0;
      const crestLift = normK > 0 ? normK * 0.06 : 0;
      const creaseAo = Math.min(1, Math.hypot(lx, ly, lz) / denom) * 0.14;
      const u = c * invCols;
      const shade = Math.max(0.56, Math.min(1.05, (1 - valleyDark - creaseAo + crestLift) * (0.91 + 0.09 * u)));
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
  const invMass = new Float32Array(numVerts);
  const uvs = new Float32Array(numVerts * 2);

  for (let r = 0; r <= safeRows; r++) {
    const vNorm = r / safeRows; // 0 = bottom, 1 = top
    const y = (vNorm - 0.5) * safeH;
    const isEdgeV = r === 0 || r === safeRows;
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
      if (c === 0) {
        pinned[idx] = 1;
        invMass[idx] = 0;
      } else {
        // Real vertex mass weighting: free edge hems carry slightly less inertia so fly corners respond crisply
        const isFlyEdge = c === safeCols;
        invMass[idx] = isEdgeV && isFlyEdge ? 1.15 : isEdgeV || isFlyEdge ? 1.07 : 1.0;
      }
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
    invMass,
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
