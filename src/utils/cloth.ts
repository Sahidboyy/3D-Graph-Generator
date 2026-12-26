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
  phase: number;
  simTime: number;
  geometry: THREE.BufferGeometry;
}

const REFERENCE_CLOTH_WIDTH = 1.85;

export function createFlagClothSim(
  width = REFERENCE_CLOTH_WIDTH,
  height = 1.15,
  cols = 20,
  rows = 12,
  phase = 0
): ClothSim {
  const numVerts = (cols + 1) * (rows + 1);
  const pos = new Float32Array(numVerts * 3);
  const prev = new Float32Array(numVerts * 3);
  const pinned = new Uint8Array(numVerts);
  const uvs = new Float32Array(numVerts * 2);
  const sizeScale = Math.max(0.2, width / REFERENCE_CLOTH_WIDTH);

  for (let r = 0; r <= rows; r++) {
    const vNorm = r / rows; // 0 = bottom, 1 = top
    const y = (vNorm - 0.5) * height;
    for (let c = 0; c <= cols; c++) {
      const uNorm = c / cols; // 0 = hoist (pinned), 1 = fly edge
      const x = uNorm * width;
      const z = Math.sin(uNorm * 3.1) * 0.04 * sizeScale * uNorm;
      const idx = r * (cols + 1) + c;
      pos[idx * 3] = x;
      pos[idx * 3 + 1] = y;
      pos[idx * 3 + 2] = z;
      prev[idx * 3] = x;
      prev[idx * 3 + 1] = y;
      prev[idx * 3 + 2] = z;
      uvs[idx * 2] = uNorm;
      uvs[idx * 2 + 1] = vNorm;
      if (c === 0) pinned[idx] = 1;
    }
  }

  const indices: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = (r + 1) * (cols + 1) + c;
      const e = d + 1;
      indices.push(a, b, e, a, e, d);
    }
  }

  const constraints: ClothConstraint[] = [];
  const addConstraint = (i1: number, i2: number) => {
    const dx = pos[i1 * 3] - pos[i2 * 3];
    const dy = pos[i1 * 3 + 1] - pos[i2 * 3 + 1];
    const dz = pos[i1 * 3 + 2] - pos[i2 * 3 + 2];
    constraints.push({ a: i1, b: i2, restLen: Math.hypot(dx, dy, dz) });
  };

  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const idx = r * (cols + 1) + c;
      if (c < cols) addConstraint(idx, idx + 1); // Structural horizontal
      if (r < rows) addConstraint(idx, idx + cols + 1); // Structural vertical
      if (c < cols && r < rows) {
        addConstraint(idx, idx + cols + 2); // Shear diag 1
        addConstraint(idx + 1, idx + cols + 1); // Shear diag 2
      }
      if (c < cols - 1) addConstraint(idx, idx + 2); // Bend horizontal
      if (r < rows - 1) addConstraint(idx, idx + (cols + 1) * 2); // Bend vertical
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const sim: ClothSim = {
    cols,
    rows,
    width,
    height,
    pos,
    prev,
    pinned,
    constraints,
    phase,
    simTime: -1,
    geometry,
  };

  // Pre-warm initial breeze drape so t=0 has realistic gravity + wind folds immediately
  stepClothForDuration(sim, 0.9, 0);
  return sim;
}

function stepClothSingle(sim: ClothSim, dt: number, tNow: number): void {
  const { cols, rows, pos, prev, pinned, constraints, phase, width, height } = sim;
  const numVerts = (cols + 1) * (rows + 1);
  const sizeScale = Math.max(0.2, width / REFERENCE_CLOTH_WIDTH);
  const safeH = Math.max(0.05, height);
  const damping = 0.966;
  const gravity = -2.2;

  // Crisp horizontal breeze with natural traveling waves, gentle gravity drape, and trailing-edge flutter
  const gust =
    24.0 +
    Math.sin(tNow * 1.45 + phase) * 3.8 +
    Math.sin(tNow * 3.3 + phase * 1.7) * 1.8;
  const crossWindBase =
    Math.sin(tNow * 2.1 + phase * 0.8) * 2.8 +
    Math.cos(tNow * 4.4 + phase * 1.3) * 1.4;

  for (let i = 0; i < numVerts; i++) {
    if (pinned[i]) continue;
    const ix = i * 3;
    const x = pos[ix];
    const y = pos[ix + 1];
    const z = pos[ix + 2];

    const vx = (x - prev[ix]) * damping;
    const vy = (y - prev[ix + 1]) * damping;
    const vz = (z - prev[ix + 2]) * damping;

    prev[ix] = x;
    prev[ix + 1] = y;
    prev[ix + 2] = z;

    const uNorm = Math.max(0, Math.min(1, x / width));
    const vNorm = Math.max(-0.5, Math.min(0.5, y / safeH));
    // Aerodynamic traveling wave along fabric + light gravity + strong horizontal wind tension (scale-invariant)
    const wave = Math.sin(uNorm * 7.2 - tNow * 6.4 + vNorm * 1.84 + phase);
    const flutter = Math.sin(uNorm * 14.0 - tNow * 11.2 + phase * 2.1) * (0.35 + uNorm * 1.05);
    const lift = Math.cos(uNorm * 5.0 - tNow * 4.1 + phase) * 1.4;

    const ax = gust * (0.88 + 0.24 * uNorm) * sizeScale;
    const ay = (gravity + lift + wave * 0.85) * sizeScale;
    const az = (crossWindBase + wave * (4.2 + uNorm * 3.4) + flutter * 2.1) * sizeScale;

    const dt2 = dt * dt;
    pos[ix] = x + vx + ax * dt2;
    pos[ix + 1] = y + vy + ay * dt2;
    pos[ix + 2] = z + vz + az * dt2;
  }

  // Position-Based constraint relaxation (6 passes preserves fabric crispness & aspect ratio without sagging/stretching)
  for (let iter = 0; iter < 6; iter++) {
    for (let k = 0; k < constraints.length; k++) {
      const c = constraints[k];
      const ia = c.a * 3;
      const ib = c.b * 3;
      const dx = pos[ib] - pos[ia];
      const dy = pos[ib + 1] - pos[ia + 1];
      const dz = pos[ib + 2] - pos[ia + 2];
      const dist = Math.hypot(dx, dy, dz) || 1e-6;
      const diff = (dist - c.restLen) / dist;

      const pinA = pinned[c.a];
      const pinB = pinned[c.b];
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
        pos[ia] += dx * half;
        pos[ia + 1] += dy * half;
        pos[ia + 2] += dz * half;
        pos[ib] -= dx * half;
        pos[ib + 1] -= dy * half;
        pos[ib + 2] -= dz * half;
      }
    }
  }
}

function stepClothForDuration(sim: ClothSim, durSec: number, endTime: number): void {
  const fixedDt = 1 / 60;
  const steps = Math.max(1, Math.min(90, Math.round(durSec / fixedDt)));
  const startTime = endTime - steps * fixedDt;
  for (let s = 0; s < steps; s++) {
    stepClothSingle(sim, fixedDt, startTime + (s + 1) * fixedDt);
  }
}

export function updateClothSimAtTime(sim: ClothSim, t: number): void {
  if (sim.simTime < 0 || Math.abs(t - sim.simTime) > 0.6 || t < sim.simTime) {
    // Reset to relaxed rest drape and settle deterministically to target t (handles seeks & MP4 export cleanly)
    const { cols, rows, pos, prev, width, height } = sim;
    const sizeScale = Math.max(0.2, width / REFERENCE_CLOTH_WIDTH);
    for (let r = 0; r <= rows; r++) {
      const vNorm = r / rows;
      const y = (vNorm - 0.5) * height;
      for (let c = 0; c <= cols; c++) {
        const uNorm = c / cols;
        const x = uNorm * width;
        const idx = (r * (cols + 1) + c) * 3;
        pos[idx] = x;
        pos[idx + 1] = y - uNorm * 0.04 * sizeScale;
        pos[idx + 2] = Math.sin(uNorm * 3.0 + sim.phase) * 0.08 * sizeScale * uNorm;
        prev[idx] = pos[idx];
        prev[idx + 1] = pos[idx + 1];
        prev[idx + 2] = pos[idx + 2];
      }
    }
    stepClothForDuration(sim, 0.75, t);
  } else {
    const dtTotal = t - sim.simTime;
    if (dtTotal >= 1 / 120) {
      stepClothForDuration(sim, dtTotal, t);
    }
  }
  sim.simTime = t;
  (sim.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  sim.geometry.computeVertexNormals();
}

/**
 * Resizes an existing waving flag cloth mesh & constraint rest lengths to match the loaded flag's native aspect ratio
 * without changing cloth physics, damping, or wind simulation behavior.
 */
export function resizeFlagClothSim(sim: ClothSim, width: number, height: number): void {
  if (
    Math.abs(sim.width - width) <= 1e-4 &&
    Math.abs(sim.height - height) <= 1e-4
  ) {
    return;
  }
  const { cols, rows, pos, prev } = sim;
  const sizeScale = Math.max(0.2, width / REFERENCE_CLOTH_WIDTH);
  sim.width = width;
  sim.height = height;

  for (let r = 0; r <= rows; r++) {
    const vNorm = r / rows;
    const y = (vNorm - 0.5) * height;
    for (let c = 0; c <= cols; c++) {
      const uNorm = c / cols;
      const x = uNorm * width;
      const z = Math.sin(uNorm * 3.1) * 0.04 * sizeScale * uNorm;
      const idx = (r * (cols + 1) + c) * 3;
      pos[idx] = x;
      pos[idx + 1] = y;
      pos[idx + 2] = z;
      prev[idx] = x;
      prev[idx + 1] = y;
      prev[idx + 2] = z;
    }
  }

  let ci = 0;
  const setRestLen = (i1: number, i2: number) => {
    const dx = pos[i1 * 3] - pos[i2 * 3];
    const dy = pos[i1 * 3 + 1] - pos[i2 * 3 + 1];
    const dz = pos[i1 * 3 + 2] - pos[i2 * 3 + 2];
    if (ci < sim.constraints.length) {
      sim.constraints[ci++].restLen = Math.hypot(dx, dy, dz);
    }
  };

  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const idx = r * (cols + 1) + c;
      if (c < cols) setRestLen(idx, idx + 1);
      if (r < rows) setRestLen(idx, idx + cols + 1);
      if (c < cols && r < rows) {
        setRestLen(idx, idx + cols + 2);
        setRestLen(idx + 1, idx + cols + 1);
      }
      if (c < cols - 1) setRestLen(idx, idx + 2);
      if (r < rows - 1) setRestLen(idx, idx + (cols + 1) * 2);
    }
  }

  sim.simTime = -1;
  (sim.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  sim.geometry.computeVertexNormals();
}
