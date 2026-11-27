// Car-body ray casts without testing every triangle (60 fps overnight, Nov 22).
// impacts.js damageAt cast one three.js ray at the car's full-detail meshes per crash: every triangle of every body part
// was tested (no BVH), tens of thousands per hit, and three's per-vertex reads were the top source of garbage in crash
// runs. Here each geometry gets a uniform grid of its triangles in its own space, built once and shared by the dented
// clones (BufferGeometry.clone shares userData, the grid key). Triangle boxes are padded by PAD, so the grid stays valid
// after dents move vertices (damage.js caps a dent well under that). The hit is the same nearest front-or-back face hit
// three.js returns for a DoubleSide test; the caller only needs point, face normal, object and distance.
import * as THREE from 'three';

const CELL = 0.2; // grid cell (m, geometry space)
const PAD = 0.25; // triangle box padding (m): covers the deepest dent
const GRIDS = new WeakMap(); // geometry.userData -> grid

function buildGrid(g) {
  const pos = g.attributes.position;
  const idx = g.index;
  const triN = idx ? idx.count / 3 : pos.count / 3;
  if (!g.boundingBox) g.computeBoundingBox();
  const bb = g.boundingBox;
  const minX = bb.min.x - PAD;
  const minY = bb.min.y - PAD;
  const minZ = bb.min.z - PAD;
  const nx = Math.max(1, Math.ceil((bb.max.x - bb.min.x + 2 * PAD) / CELL));
  const ny = Math.max(1, Math.ceil((bb.max.y - bb.min.y + 2 * PAD) / CELL));
  const nz = Math.max(1, Math.ceil((bb.max.z - bb.min.z + 2 * PAD) / CELL));
  // two passes: count per cell, then fill one flat array (no per-cell arrays)
  const counts = new Uint32Array(nx * ny * nz + 1);
  const box = new Float32Array(6);
  const triBox = (t) => {
    let x0 = Infinity;
    let y0 = Infinity;
    let z0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    let z1 = -Infinity;
    for (let k = 0; k < 3; k++) {
      const vi = idx ? idx.getX(t * 3 + k) : t * 3 + k;
      const x = pos.getX(vi);
      const y = pos.getY(vi);
      const z = pos.getZ(vi);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
    }
    box[0] = Math.max(0, Math.floor((x0 - PAD - minX) / CELL));
    box[1] = Math.max(0, Math.floor((y0 - PAD - minY) / CELL));
    box[2] = Math.max(0, Math.floor((z0 - PAD - minZ) / CELL));
    box[3] = Math.min(nx - 1, Math.floor((x1 + PAD - minX) / CELL));
    box[4] = Math.min(ny - 1, Math.floor((y1 + PAD - minY) / CELL));
    box[5] = Math.min(nz - 1, Math.floor((z1 + PAD - minZ) / CELL));
  };
  for (let t = 0; t < triN; t++) {
    triBox(t);
    for (let i = box[0]; i <= box[3]; i++)
      for (let j = box[1]; j <= box[4]; j++)
        for (let k = box[2]; k <= box[5]; k++) counts[(i * ny + j) * nz + k]++;
  }
  const start = new Uint32Array(nx * ny * nz + 1);
  for (let c = 0; c < nx * ny * nz; c++) start[c + 1] = start[c] + counts[c];
  const tris = new Uint32Array(start[nx * ny * nz]);
  const fill = start.slice(0, nx * ny * nz);
  for (let t = 0; t < triN; t++) {
    triBox(t);
    for (let i = box[0]; i <= box[3]; i++)
      for (let j = box[1]; j <= box[4]; j++)
        for (let k = box[2]; k <= box[5]; k++)
          tris[fill[(i * ny + j) * nz + k]++] = t;
  }
  return { minX, minY, minZ, nx, ny, nz, start, tris, triN };
}

function gridOf(g) {
  let G = GRIDS.get(g.userData);
  const triN = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
  if (!G || G.triN !== triN) {
    G = buildGrid(g);
    GRIDS.set(g.userData, G);
  }
  return G;
}

const _inv = new THREE.Matrix4();
const _o = new THREE.Vector3();
const _e = new THREE.Vector3();
const _d = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _t = new THREE.Vector3();
let stamp = 1;
const SEEN = new WeakMap(); // grid -> Uint32Array of last-tested stamps per triangle

/** Nearest hit of the ray (origin, unit dir, far) on `meshes` (world space), or null.
 *  Returns { distance, point, face: { normal }, object } like three's Raycaster (normal in the mesh's own space). */
export function rayFirstHit(meshes, origin, dir, far) {
  let best = null;
  let bestD = far;
  for (const m of meshes) {
    const g = m.geometry;
    const pos = g?.attributes?.position;
    if (!pos || pos.itemSize !== 3) continue;
    const idx = g.index;
    const G = gridOf(g);
    let seen = SEEN.get(G);
    if (!seen || seen.length < G.triN) {
      seen = new Uint32Array(G.triN);
      SEEN.set(G, seen);
    }
    stamp = (stamp + 1) >>> 0 || 1;
    // the segment in geometry space
    _inv.copy(m.matrixWorld).invert();
    _o.copy(origin).applyMatrix4(_inv);
    _e.copy(dir).multiplyScalar(far).add(origin).applyMatrix4(_inv);
    _d.subVectors(_e, _o);
    const segLen = _d.length();
    if (segLen < 1e-9) continue;
    _d.divideScalar(segLen);
    const scale = segLen / far; // geometry units per world meter along the ray
    // walk the cells along the segment (sampled at half a cell: the triangle boxes are padded by more than that)
    const steps = Math.ceil(segLen / (CELL * 0.5)) + 1;
    for (let s = 0; s <= steps; s++) {
      const f = (s / steps) * segLen;
      const ci = Math.floor((_o.x + _d.x * f - G.minX) / CELL);
      const cj = Math.floor((_o.y + _d.y * f - G.minY) / CELL);
      const ck = Math.floor((_o.z + _d.z * f - G.minZ) / CELL);
      if (ci < 0 || cj < 0 || ck < 0 || ci >= G.nx || cj >= G.ny || ck >= G.nz)
        continue;
      const c = (ci * G.ny + cj) * G.nz + ck;
      for (let n = G.start[c]; n < G.start[c + 1]; n++) {
        const t = G.tris[n];
        if (seen[t] === stamp) continue;
        seen[t] = stamp;
        const ia = idx ? idx.getX(t * 3) : t * 3;
        const ib = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const ic = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        _a.fromBufferAttribute(pos, ia);
        _b.fromBufferAttribute(pos, ib);
        _c.fromBufferAttribute(pos, ic);
        // Moller-Trumbore, both faces
        _e1.subVectors(_b, _a);
        _e2.subVectors(_c, _a);
        _p.crossVectors(_d, _e2);
        const det = _e1.dot(_p);
        if (Math.abs(det) < 1e-12) continue;
        const inv = 1 / det;
        _t.subVectors(_o, _a);
        const u = _t.dot(_p) * inv;
        if (u < 0 || u > 1) continue;
        _q.crossVectors(_t, _e1);
        const w = _d.dot(_q) * inv;
        if (w < 0 || u + w > 1) continue;
        const tg = _e2.dot(_q) * inv; // geometry-space distance
        if (tg < 0) continue;
        const dw = tg / scale; // world distance
        if (dw >= bestD) continue;
        bestD = dw;
        const normal = new THREE.Vector3().crossVectors(_e1, _e2).normalize();
        best = {
          distance: dw,
          point: new THREE.Vector3().copy(dir).multiplyScalar(dw).add(origin),
          face: { a: ia, b: ib, c: ic, normal },
          object: m,
        };
      }
    }
  }
  return best;
}
