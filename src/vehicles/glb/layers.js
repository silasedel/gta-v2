// Coplanar layer cleanup for library car slots (Nov 20, user: "weird glitching and triangle stuff ... layered looking").
//
// The converter decimates every source model per material slot. Many sources carry the same surface twice inside one slot:
// a chrome strip modeled on top of a black grille, a duplicated body shell (suv7: 32 m2 of trim twice), back-to-back skins of
// a thin part (mirror caps, grille bars, interior panels), lamp housings stacked on reflectors. Measured on the whole fleet
// (tools/v2/cars/zsweep.mjs): 0.2-32 m2 per model of same-slot triangles within 2.5 mm of a parallel overlapping triangle.
// The trim, lamp and glass materials are double-sided and share one polygon offset per slot, so nothing decides which of
// two such layers is in front: the winner changes with depth precision and TAA jitter (flicker from ~25 m on, worse in the
// far LOD where every slot is one mesh) and, where the two decimated layers cross, the near view shows a saw-tooth of
// alternating triangles.
//
// dedupeLayers(geo) drops the hidden one of every such pair at load, so exactly one surface is left everywhere:
//   - same facing: the layer behind (along the shared normal) goes. Layers are decided per connected piece by an area vote,
//     so a chrome strip either sits on the grille everywhere or nowhere (no per-triangle saw-tooth where they cross).
//   - back to back (opposite normals, double-sided material): the skin whose normal points into the car goes; the remaining
//     one draws both sides.
// A triangle is dropped only when its center and three points near its corners are covered by kept parallel triangles of the same slot,
// so no holes open at layer edges. ?carlayers=0 keeps every triangle (A/B).
import * as THREE from 'three';

export const CAR_LAYERS = (() => {
  try {
    return new URLSearchParams(location.search).get('carlayers') !== '0';
  } catch (e) {
    return true;
  }
})();

// two triangles are one layer pair when parallel within ~10 deg and their planes are this close (m)
const MAX_GAP = 0.0025;
const MIN_DOT = 0.985;
const CELL = 0.03;
const MAX_CELLS = 1200;
const CORNER = 0.85;

/** per triangle: corner positions, unit normal, center, area */
function triangles(pos, idx) {
  const nt = (idx.length / 3) | 0;
  const P = new Float32Array(nt * 9);
  const N = new Float32Array(nt * 3);
  const C = new Float32Array(nt * 3);
  const A = new Float32Array(nt);
  for (let t = 0; t < nt; t++) {
    for (let k = 0; k < 3; k++) {
      const v = idx[t * 3 + k];
      P[t * 9 + k * 3] = pos.getX(v);
      P[t * 9 + k * 3 + 1] = pos.getY(v);
      P[t * 9 + k * 3 + 2] = pos.getZ(v);
    }
    const o = t * 9;
    const ux = P[o + 3] - P[o];
    const uy = P[o + 4] - P[o + 1];
    const uz = P[o + 5] - P[o + 2];
    const wx = P[o + 6] - P[o];
    const wy = P[o + 7] - P[o + 1];
    const wz = P[o + 8] - P[o + 2];
    const nx = uy * wz - uz * wy;
    const ny = uz * wx - ux * wz;
    const nz = ux * wy - uy * wx;
    const L = Math.hypot(nx, ny, nz);
    A[t] = L / 2;
    if (L > 1e-12) {
      N[t * 3] = nx / L;
      N[t * 3 + 1] = ny / L;
      N[t * 3 + 2] = nz / L;
    }
    C[t * 3] = (P[o] + P[o + 3] + P[o + 6]) / 3;
    C[t * 3 + 1] = (P[o + 1] + P[o + 4] + P[o + 7]) / 3;
    C[t * 3 + 2] = (P[o + 2] + P[o + 5] + P[o + 8]) / 3;
  }
  return { nt, P, N, C, A };
}

/** one number per position quantized to 0.1 mm (cars stay within +-5 m of the origin) */
function weldKey(x, y, z) {
  const q = (v) => Math.round(v * 1e4) + 50000;
  return (q(x) * 100000 + q(y)) * 100000 + q(z);
}

/** connected pieces: triangles sharing a corner position (welded at 0.1 mm) belong to one piece */
function pieces(T) {
  const parent = new Int32Array(T.nt);
  for (let i = 0; i < T.nt; i++) parent[i] = i;
  const find = (i) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const owner = new Map();
  for (let t = 0; t < T.nt; t++) {
    for (let k = 0; k < 3; k++) {
      const o = t * 9 + k * 3;
      const key = weldKey(T.P[o], T.P[o + 1], T.P[o + 2]);
      const u = owner.get(key);
      if (u === undefined) owner.set(key, t);
      else parent[find(t)] = find(u);
    }
  }
  const id = new Int32Array(T.nt);
  for (let t = 0; t < T.nt; t++) id[t] = find(t);
  return id;
}

/** spatial hash of triangle footprints (cells of CELL m); oversized triangles are left out */
function grid(T) {
  const g = new Map();
  for (let t = 0; t < T.nt; t++) {
    if (T.A[t] < 1e-10) continue;
    const o = t * 9;
    // (grown by the gap: a partner a hair across a cell boundary is still found)
    const lo = [0, 1, 2].map((k) =>
      Math.floor(
        (Math.min(T.P[o + k], T.P[o + 3 + k], T.P[o + 6 + k]) - MAX_GAP) / CELL,
      ),
    );
    const hi = [0, 1, 2].map((k) =>
      Math.floor(
        (Math.max(T.P[o + k], T.P[o + 3 + k], T.P[o + 6 + k]) + MAX_GAP) / CELL,
      ),
    );
    if (
      (hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) >
      MAX_CELLS
    )
      continue;
    for (let x = lo[0]; x <= hi[0]; x++) {
      for (let y = lo[1]; y <= hi[1]; y++) {
        for (let z = lo[2]; z <= hi[2]; z++) {
          const k = cellKey(x, y, z);
          let l = g.get(k);
          if (!l) g.set(k, (l = []));
          l.push(t);
        }
      }
    }
  }
  return g;
}
function cellKey(x, y, z) {
  return ((x + 1024) * 2048 + (y + 1024)) * 2048 + (z + 1024);
}

/** point (px, py, pz) projected into triangle u's plane lies inside u (small tolerance) */
function insideTri(T, u, px, py, pz) {
  const o = u * 9;
  const ax = T.P[o];
  const ay = T.P[o + 1];
  const az = T.P[o + 2];
  const v0x = T.P[o + 3] - ax;
  const v0y = T.P[o + 4] - ay;
  const v0z = T.P[o + 5] - az;
  const v1x = T.P[o + 6] - ax;
  const v1y = T.P[o + 7] - ay;
  const v1z = T.P[o + 8] - az;
  const v2x = px - ax;
  const v2y = py - ay;
  const v2z = pz - az;
  const d00 = v0x * v0x + v0y * v0y + v0z * v0z;
  const d01 = v0x * v1x + v0y * v1y + v0z * v1z;
  const d11 = v1x * v1x + v1y * v1y + v1z * v1z;
  const d20 = v2x * v0x + v2y * v0y + v2z * v0z;
  const d21 = v2x * v1x + v2y * v1y + v2z * v1z;
  const den = d00 * d11 - d01 * d01;
  if (Math.abs(den) < 1e-20) return false;
  const b = (d11 * d20 - d01 * d21) / den;
  const c = (d00 * d21 - d01 * d20) / den;
  return b > -0.01 && c > -0.01 && b + c < 1.01;
}

/** the layer partners of triangle t: parallel, overlapping (t's center inside), planes within MAX_GAP */
function partners(T, G, t, out) {
  out.length = 0;
  const cx = T.C[t * 3];
  const cy = T.C[t * 3 + 1];
  const cz = T.C[t * 3 + 2];
  const l = G.get(
    cellKey(
      Math.floor(cx / CELL),
      Math.floor(cy / CELL),
      Math.floor(cz / CELL),
    ),
  );
  if (!l) return out;
  const nx = T.N[t * 3];
  const ny = T.N[t * 3 + 1];
  const nz = T.N[t * 3 + 2];
  for (const u of l) {
    if (u === t) continue;
    const dot = nx * T.N[u * 3] + ny * T.N[u * 3 + 1] + nz * T.N[u * 3 + 2];
    if (Math.abs(dot) < MIN_DOT) continue;
    // signed distance of t's center from u's plane, along u's normal
    const d =
      (cx - T.C[u * 3]) * T.N[u * 3] +
      (cy - T.C[u * 3 + 1]) * T.N[u * 3 + 1] +
      (cz - T.C[u * 3 + 2]) * T.N[u * 3 + 2];
    if (Math.abs(d) > MAX_GAP) continue;
    if (!insideTri(T, u, cx, cy, cz)) continue;
    out.push(u, dot, d);
  }
  return out;
}

/** t's center and three points near its corners (85 % of the way) are covered by kept parallel partners within MAX_GAP */
function covered(T, G, t, drop) {
  const o = t * 9;
  const cx = T.C[t * 3];
  const cy = T.C[t * 3 + 1];
  const cz = T.C[t * 3 + 2];
  for (let k = -1; k < 3; k++) {
    const px = k < 0 ? cx : cx + (T.P[o + k * 3] - cx) * CORNER;
    const py = k < 0 ? cy : cy + (T.P[o + k * 3 + 1] - cy) * CORNER;
    const pz = k < 0 ? cz : cz + (T.P[o + k * 3 + 2] - cz) * CORNER;
    const l = G.get(
      cellKey(
        Math.floor(px / CELL),
        Math.floor(py / CELL),
        Math.floor(pz / CELL),
      ),
    );
    let ok = false;
    for (const u of l || []) {
      if (u === t || drop[u]) continue;
      const dot =
        T.N[t * 3] * T.N[u * 3] +
        T.N[t * 3 + 1] * T.N[u * 3 + 1] +
        T.N[t * 3 + 2] * T.N[u * 3 + 2];
      if (Math.abs(dot) < MIN_DOT) continue;
      const d =
        (px - T.C[u * 3]) * T.N[u * 3] +
        (py - T.C[u * 3 + 1]) * T.N[u * 3 + 1] +
        (pz - T.C[u * 3 + 2]) * T.N[u * 3 + 2];
      if (Math.abs(d) > MAX_GAP) continue;
      if (insideTri(T, u, px, py, pz)) {
        ok = true;
        break;
      }
    }
    if (!ok) return false;
  }
  return true;
}

/**
 * Drops the hidden triangle of every coplanar layer pair in one slot geometry (indexed or not); returns the number dropped.
 * center: [x, y, z] of the car body (the outward test for back-to-back skins).
 */
export function dedupeLayers(g, center = [0, 0.7, 0]) {
  if (!CAR_LAYERS || !g?.getAttribute('position')) return 0;
  const pos = g.getAttribute('position');
  const idx = g.index
    ? g.index.array
    : Uint32Array.from({ length: pos.count }, (_, i) => i);
  const T = triangles(pos, idx);
  if (T.nt < 4) return 0;
  const G = grid(T);
  const piece = pieces(T);
  const list = [];
  // 1. area vote per pair of pieces: which one lies in front where they overlap with the same facing
  const vote = new Map();
  const cache = new Map(); // t -> its partner list (only triangles that have partners)
  for (let t = 0; t < T.nt; t++) {
    partners(T, G, t, list);
    if (list.length) cache.set(t, list.slice());
    for (let i = 0; i < list.length; i += 3) {
      const u = list[i];
      if (list[i + 1] < 0 || piece[t] === piece[u]) continue;
      const a = piece[t];
      const b = piece[u];
      // d > 0: t is in front of u
      const k = a < b ? a + ':' + b : b + ':' + a;
      const s = (a < b ? 1 : -1) * Math.sign(list[i + 2]) * T.A[t];
      vote.set(k, (vote.get(k) || 0) + s);
    }
  }
  // 2. the hidden side of each pair
  const drop = new Uint8Array(T.nt);
  const ox = center[0];
  const oy = center[1];
  const oz = center[2];
  let n = 0;
  for (const [t, pl] of cache) {
    let hidden = false;
    for (let i = 0; i < pl.length && !hidden; i += 3) {
      const u = pl[i];
      if (drop[u]) continue;
      const dot = pl[i + 1];
      const d = pl[i + 2];
      if (dot > 0) {
        if (piece[t] !== piece[u]) {
          const a = piece[t];
          const b = piece[u];
          const v = vote.get(a < b ? a + ':' + b : b + ':' + a) || 0;
          hidden = a < b ? v < 0 : v > 0;
        } else if (Math.abs(d) < 5e-5) {
          hidden = t > u; // an exact copy: keep the first
        } else {
          hidden = d < 0;
        }
      } else {
        // back to back: drop the skin facing into the car
        const out =
          (T.C[t * 3] - ox) * T.N[t * 3] +
          (T.C[t * 3 + 1] - oy) * T.N[t * 3 + 1] +
          (T.C[t * 3 + 2] - oz) * T.N[t * 3 + 2];
        const outU =
          (T.C[u * 3] - ox) * T.N[u * 3] +
          (T.C[u * 3 + 1] - oy) * T.N[u * 3 + 1] +
          (T.C[u * 3 + 2] - oz) * T.N[u * 3 + 2];
        hidden = out < outU || (out === outU && t > u);
      }
    }
    if (hidden && covered(T, G, t, drop)) {
      drop[t] = 1;
      n++;
    }
  }
  if (!n) return 0;
  const keep = [];
  for (let t = 0; t < T.nt; t++) {
    if (!drop[t]) keep.push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]);
  }
  const big = pos.count > 65535;
  g.setIndex(
    new THREE.BufferAttribute(
      big ? new Uint32Array(keep) : new Uint16Array(keep),
      1,
    ),
  );
  g.userData.layersDropped = (g.userData.layersDropped || 0) + n;
  return n;
}
