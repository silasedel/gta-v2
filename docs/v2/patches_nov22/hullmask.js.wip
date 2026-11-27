// Hull water mask (Nov 22, user: "you can see the water glitching below whenever you're turning"): every boat gets a
// depth-only "lid" across its hull opening, a little under the gunwale. It is drawn first among the transparent passes
// (renderOrder -20), so the water surface (ocean / swamp / glades passes, all transparent) fails the depth test wherever
// it lies inside the hull: no water inside the cockpit when the hull rolls into a turn, squats at the stern or digs into a
// wave. Opaque parts (deck, seats, the driver) are drawn before it and are not touched (no color write).
// The lid's outline is the hull skin's own cross-section at the lid height (triangles cut by the plane, binned along the
// length), pulled in a few cm so it never reaches past the hull sides into the open water. It is a child of the boat's
// mesh, so it follows roll, pitch and heave exactly. ?hullmask=0 = off.
import * as THREE from 'three';

export const HULL_MASK_ON = !/[?&]hullmask=0\b/.test(
  globalThis.location?.search || '',
);

let maskMat = null;
function hullMaskMat() {
  maskMat ||= new THREE.MeshBasicMaterial({
    name: 'boatHullMask',
    colorWrite: false,
    depthWrite: true,
    transparent: true,
    side: THREE.DoubleSide,
  });
  return maskMat;
}

const geoCache = new Map();
const _m = new THREE.Matrix4();
const _inv = new THREE.Matrix4();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

// the hull skin meshes of a boat visual: meshes named 'hull' (V2 fleet skin bucket, v1 topsides), else every mesh
function hullMeshes(root) {
  const named = [];
  const all = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    if (o.name === 'hullWaterMask') return;
    all.push(o);
    if (o.name === 'hull') named.push(o);
  });
  return named.length ? named : all;
}

// cross-section outline of the meshes at height y (boat frame): per z bin, the min / max x of the cut points
function sectionAt(meshes, root, y, L) {
  const BINS = 40;
  const z0 = -L * 0.6;
  const dz = (L * 1.2) / BINS;
  const lo = new Float32Array(BINS).fill(1e9);
  const hi = new Float32Array(BINS).fill(-1e9);
  root.updateMatrixWorld(true);
  _inv.copy(root.matrixWorld).invert();
  const cut = (p, q) => {
    if ((p.y - y) * (q.y - y) > 0 || p.y === q.y) return;
    const t = (y - p.y) / (q.y - p.y);
    const x = p.x + (q.x - p.x) * t;
    const z = p.z + (q.z - p.z) * t;
    const i = Math.floor((z - z0) / dz);
    if (i < 0 || i >= BINS) return;
    if (x < lo[i]) lo[i] = x;
    if (x > hi[i]) hi[i] = x;
  };
  for (const me of meshes) {
    _m.multiplyMatrices(_inv, me.matrixWorld);
    const pos = me.geometry.attributes.position;
    const idx = me.geometry.index;
    const n = idx ? idx.count : pos.count;
    for (let k = 0; k + 2 < n; k += 3) {
      const ia = idx ? idx.getX(k) : k;
      const ib = idx ? idx.getX(k + 1) : k + 1;
      const ic = idx ? idx.getX(k + 2) : k + 2;
      _a.fromBufferAttribute(pos, ia).applyMatrix4(_m);
      _b.fromBufferAttribute(pos, ib).applyMatrix4(_m);
      _c.fromBufferAttribute(pos, ic).applyMatrix4(_m);
      cut(_a, _b);
      cut(_b, _c);
      cut(_c, _a);
    }
  }
  const rows = [];
  for (let i = 0; i < BINS; i++) {
    if (hi[i] - lo[i] > 0.15)
      rows.push({ z: z0 + (i + 0.5) * dz, x0: lo[i], x1: hi[i] });
  }
  return rows;
}

// a strip of quads across the rows, each side pulled in by `inset` (m) plus 3 %
function lidGeometry(rows, y, inset) {
  const pos = [];
  const idx = [];
  for (const r of rows) {
    const mid = (r.x0 + r.x1) / 2;
    const half = Math.max(0.02, ((r.x1 - r.x0) / 2) * 0.97 - inset);
    pos.push(mid - half, y, r.z, mid + half, y, r.z);
  }
  // close the ends a little inside the first / last row (no lid past the stem or the transom)
  for (let i = 0; i + 1 < rows.length; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

// Adds (or rebuilds) the lid on a boat's mesh. spec: { L, W, sheer, draft }. key: cache key for the outline (per model).
// Returns the lid mesh or null.
export function addHullMask(mesh, spec, key) {
  if (!HULL_MASK_ON || !mesh) return null;
  const old = mesh.getObjectByName('hullWaterMask');
  if (old) mesh.remove(old);
  let g = key ? geoCache.get(key) : null;
  if (!g) {
    const meshes = hullMeshes(mesh);
    if (!meshes.length) return null;
    // lid height: a little under the lowest gunwale (aft), never under 22 cm above the design waterline
    const sheer = spec.sheer ?? 0.7;
    const y = Math.max(0.22, sheer - 0.14);
    const rows = sectionAt(meshes, mesh, y, spec.L);
    if (rows.length < 3) return null;
    g = lidGeometry(rows, y, 0.05);
    if (key) geoCache.set(key, g);
  }
  const lid = new THREE.Mesh(g, hullMaskMat());
  lid.name = 'hullWaterMask';
  lid.renderOrder = -20;
  lid.castShadow = false;
  lid.receiveShadow = false;
  lid.frustumCulled = true;
  mesh.add(lid);
  return lid;
}
