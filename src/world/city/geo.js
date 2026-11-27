// Southline city — geometry helpers (batched merges, world-UV walls, palms)
import * as THREE from 'three';
import { buildPalm } from '../vegetation/palms.js';

const _c = new THREE.Color();
const _nm = new THREE.Matrix3();

// a geometry whose position / normal / uv are plain (not interleaved) arrays with the usual item sizes
function plainGeometry(g) {
  const a = g.attributes;
  const p = a.position;
  const n = a.normal;
  const uv = a.uv;
  if (
    !p ||
    !n ||
    p.isInterleavedBufferAttribute ||
    n.isInterleavedBufferAttribute
  )
    return false;
  if (p.itemSize !== 3 || n.itemSize !== 3 || p.normalized) return false;
  if (uv && (uv.isInterleavedBufferAttribute || uv.itemSize !== 2))
    return false;
  if (!(p.array instanceof Float32Array) || !(n.array instanceof Float32Array))
    return false;
  if (uv && !(uv.array instanceof Float32Array)) return false;
  return true;
}

// perf (Nov 19): staging in growable typed arrays instead of JS arrays (the pushes promoted ~70 MB/s of large arrays into
// V8's old space while driving: full GCs). Float32 since Nov 20 (the values the GPU gets), same output. b.p / b.n / b.uv / b.c are exact-
// length typed views (index read / write, .length, copy into Float32Array all work); code that assigns its own arrays to them
// switches that batch to plain arrays. ?batchf32=0 = the JS-array path.
const BATCH_F64 = !(
  typeof location !== 'undefined' && /[?&]batchf32=0\b/.test(location.search)
);
const STAGE = ['p', 'n', 'uv', 'c'],
  STRIDE = { p: 3, n: 3, uv: 2, c: 3 };
// Pool of released staging sets ({ cap, st }), at most POOL_MB in all. A request takes the smallest set that is big
// enough but not more than 4x too big.
const POOL_MB = 160;
const BYTES_PER_VERT = 11 * 4;
const pool = [];
let poolBytes = 0;
function takeStaging(cap) {
  let best = -1;
  for (let i = 0; i < pool.length; i++) {
    const c = pool[i].cap;
    if (c >= cap && c <= cap * 4 && (best < 0 || c < pool[best].cap)) best = i;
  }
  if (best < 0) return null;
  const e = pool[best];
  pool[best] = pool[pool.length - 1];
  pool.pop();
  poolBytes -= e.cap * BYTES_PER_VERT;
  return e;
}
function putStaging(cap, st) {
  if (!st || cap < 4096) return; // small ones are cheap to allocate
  pool.push({ cap, st });
  poolBytes += cap * BYTES_PER_VERT;
  // over the cap: drop the smallest sets first (the big ones are the expensive ones to allocate)
  while (poolBytes > POOL_MB * 1048576 && pool.length) {
    let s = 0;
    for (let i = 1; i < pool.length; i++) if (pool[i].cap < pool[s].cap) s = i;
    poolBytes -= pool[s].cap * BYTES_PER_VERT;
    pool[s] = pool[pool.length - 1];
    pool.pop();
  }
}
export const stagingPoolStats = () => ({
  sets: pool.length,
  mb: Math.round(poolBytes / 1048576),
});

// Accumulates non-indexed triangles with position/normal/uv/color -> one Mesh.
export class Batch {
  constructor() {
    if (BATCH_F64) {
      this._sv = 0;
      this._cap = 0;
      this._st = null;
      this._vw = null;
      this._vwN = -1;
    } else {
      this.p = [];
      this.n = [];
      this.uv = [];
      this.c = [];
    }
  }
  // stream hitches (Nov 20): Float32 staging (the GPU gets Float32 anyway). The doubling copy of a big facade batch in
  // Float64 was the longest part of the slowest near-tile steps (~120 ms of a 194 ms step in the CPU profile); half the
  // bytes to allocate, zero and copy, and half the staging memory.
  _grow(need) {
    let cap = Math.max(256, this._cap * 2, need);
    // stream hitches (Nov 20): staging arrays of finished tile builds are reused (see release()); new ArrayBuffers of
    // tens of MB per build were what made V8 run its long full collections inside streaming steps
    const pooled = takeStaging(cap);
    let st;
    if (pooled) {
      st = pooled.st;
      cap = pooled.cap;
    } else {
      st = {};
      for (const k of STAGE) st[k] = new Float32Array(cap * STRIDE[k]);
    }
    if (this._st) {
      for (const k of STAGE)
        st[k].set(this._st[k].subarray(0, this._sv * STRIDE[k]));
      putStaging(this._cap, this._st);
    }
    this._st = st;
    this._cap = cap;
    this._vwN = -1;
  }
  // the batch is finished (its geometry was copied out): its staging arrays go back to the pool for the next build.
  // The batch reads as empty afterwards; writing to it again simply starts new staging.
  release() {
    if (!BATCH_F64 || this._plain || !this._st) return;
    putStaging(this._cap, this._st);
    this._st = null;
    this._cap = 0;
    this._sv = 0;
    this._vwN = -1;
  }
  vert(x, y, z, nx, ny, nz, u, v, col) {
    if (this._plain || !BATCH_F64) {
      this.p.push(x, y, z);
      this.n.push(nx, ny, nz);
      this.uv.push(u, v);
      this.c.push(col.r, col.g, col.b);
      return;
    }
    this.vertRaw(x, y, z, nx, ny, nz, u, v, col.r, col.g, col.b);
  }
  // one vertex from plain numbers (for code that used to push into b.p / b.n / b.uv / b.c directly)
  vertRaw(x, y, z, nx, ny, nz, u, v, r, g, b) {
    if (this._plain || !BATCH_F64) {
      this.p.push(x, y, z);
      this.n.push(nx, ny, nz);
      this.uv.push(u, v);
      this.c.push(r, g, b);
      return;
    }
    const i = this._sv;
    if (i >= this._cap) this._grow(i + 1);
    const S = this._st,
      i3 = i * 3,
      i2 = i * 2;
    S.p[i3] = x;
    S.p[i3 + 1] = y;
    S.p[i3 + 2] = z;
    S.n[i3] = nx;
    S.n[i3 + 1] = ny;
    S.n[i3 + 2] = nz;
    S.uv[i2] = u;
    S.uv[i2 + 1] = v;
    S.c[i3] = r;
    S.c[i3 + 1] = g;
    S.c[i3 + 2] = b;
    this._sv = i + 1;
  }
  // add any BufferGeometry (transformed). uvScale optional [su, sv]
  // perf (Nov 20): the vertices are read straight through the index and transformed here, without cloning the geometry
  // (clone / toNonIndexed / applyMatrix4 made three new geometries per call: ~330 ms of a 30 s downtown arrival)
  addGeometry(geom, matrix, color = 0xffffff, uvScale = null, uvOff = null) {
    const col = color.isColor ? color : _c.set(color);
    if (!plainGeometry(geom)) {
      this._addGeometrySlow(geom, matrix, col, uvScale, uvOff);
      return;
    }
    const src = geom.attributes;
    const P = src.position.array;
    const N = src.normal.array;
    const U = src.uv ? src.uv.array : null;
    const I = geom.index ? geom.index.array : null;
    const n = I ? geom.index.count : src.position.count;
    const e = matrix ? matrix.elements : null;
    if (e) _nm.getNormalMatrix(matrix);
    const m = _nm.elements;
    const su = uvScale ? uvScale[0] : 1;
    const sv = uvScale ? uvScale[1] : 1;
    const ou = uvOff ? uvOff[0] : 0;
    const ov = uvOff ? uvOff[1] : 0;
    for (let k = 0; k < n; k++) {
      const i = I ? I[k] : k;
      const i3 = i * 3;
      let x = P[i3];
      let y = P[i3 + 1];
      let z = P[i3 + 2];
      let nx = N[i3];
      let ny = N[i3 + 1];
      let nz = N[i3 + 2];
      if (e) {
        const tx = e[0] * x + e[4] * y + e[8] * z + e[12];
        const ty = e[1] * x + e[5] * y + e[9] * z + e[13];
        const tz = e[2] * x + e[6] * y + e[10] * z + e[14];
        x = tx;
        y = ty;
        z = tz;
        const qx = m[0] * nx + m[3] * ny + m[6] * nz;
        const qy = m[1] * nx + m[4] * ny + m[7] * nz;
        const qz = m[2] * nx + m[5] * ny + m[8] * nz;
        const l = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1;
        nx = qx / l;
        ny = qy / l;
        nz = qz / l;
      }
      const u = U ? U[i * 2] * su + ou : ou;
      const v = U ? U[i * 2 + 1] * sv + ov : ov;
      this.vert(x, y, z, nx, ny, nz, u, v, col);
    }
  }
  // the old path (cloned geometry) for interleaved or unusual attribute layouts
  _addGeometrySlow(geom, matrix, col, uvScale, uvOff) {
    let g = geom.index ? geom.toNonIndexed() : geom.clone();
    if (matrix) g.applyMatrix4(matrix);
    const P = g.attributes.position.array,
      N = g.attributes.normal.array,
      U = g.attributes.uv ? g.attributes.uv.array : null;
    for (let i = 0, k = 0; i < P.length; i += 3, k += 2) {
      let u = U ? U[k] : 0,
        v = U ? U[k + 1] : 0;
      if (uvScale) {
        u *= uvScale[0];
        v *= uvScale[1];
      }
      if (uvOff) {
        u += uvOff[0];
        v += uvOff[1];
      }
      this.vert(P[i], P[i + 1], P[i + 2], N[i], N[i + 1], N[i + 2], u, v, col);
    }
    g.dispose();
  }
  // world-planar UV for a geometry (projects xz for up faces, else along wall) — used for slabs
  addGeometryWorldUV(geom, matrix, color, scale) {
    let g = geom.index ? geom.toNonIndexed() : geom.clone();
    if (matrix) g.applyMatrix4(matrix);
    const P = g.attributes.position.array,
      N = g.attributes.normal.array;
    const col = color.isColor ? color : _c.set(color);
    for (let i = 0; i < P.length; i += 3) {
      const nx = N[i],
        ny = N[i + 1],
        nz = N[i + 2];
      let u, v;
      if (Math.abs(ny) > 0.5) {
        u = P[i] * scale;
        v = P[i + 2] * scale;
      } else if (Math.abs(nx) > Math.abs(nz)) {
        u = P[i + 2] * scale;
        v = P[i + 1] * scale;
      } else {
        u = P[i] * scale;
        v = P[i + 1] * scale;
      }
      this.vert(P[i], P[i + 1], P[i + 2], nx, ny, nz, u, v, col);
    }
    g.dispose();
  }
  // horizontal quad (y up), world uv
  hquad(x0, z0, x1, z1, y, color, scale = 1) {
    const col = color.isColor ? color : _c.set(color);
    const s = scale;
    // two triangles, CCW from above => normal +y : (x0,z1),(x1,z1),(x1,z0) etc.
    this.vert(x0, y, z0, 0, 1, 0, x0 * s, z0 * s, col);
    this.vert(x0, y, z1, 0, 1, 0, x0 * s, z1 * s, col);
    this.vert(x1, y, z1, 0, 1, 0, x1 * s, z1 * s, col);
    this.vert(x0, y, z0, 0, 1, 0, x0 * s, z0 * s, col);
    this.vert(x1, y, z1, 0, 1, 0, x1 * s, z1 * s, col);
    this.vert(x1, y, z0, 0, 1, 0, x1 * s, z0 * s, col);
  }
  // empties the batch but keeps its staging arrays (collider builds reuse one batch per building: no new arrays to
  // grow and collect for each of a tile's hundreds of buildings)
  reset() {
    if (BATCH_F64 && !this._plain) {
      this._sv = 0;
      this._vwN = -1;
    } else if (BATCH_F64) {
      // a batch switched to plain arrays keeps them (the accessors read _ap / _an / _auv / _ac)
      this._ap = [];
      this._an = [];
      this._auv = [];
      this._ac = [];
    } else {
      this.p = [];
      this.n = [];
      this.uv = [];
      this.c = [];
    }
  }
  get empty() {
    // memory pass (Nov 19): no typed views built just to read the vertex count
    if (BATCH_F64 && !this._plain) return this._sv === 0;
    return this.p.length === 0;
  }
  _view(k) {
    if (this._vwN !== this._sv) {
      const n = this._sv,
        st = this._st;
      this._vw = st
        ? {
            p: st.p.subarray(0, n * 3),
            n: st.n.subarray(0, n * 3),
            uv: st.uv.subarray(0, n * 2),
            c: st.c.subarray(0, n * 3),
          }
        : { p: EMPTY, n: EMPTY, uv: EMPTY, c: EMPTY };
      this._vwN = n;
    }
    return this._vw[k];
  }
  build(material, { cast = true, receive = true } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingBox();
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); // perf: sphere from the box (one pass, not three)
    const m = new THREE.Mesh(g, material);
    m.castShadow = cast;
    m.receiveShadow = receive;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    return m;
  }
}

const EMPTY = new Float32Array(0);
if (BATCH_F64)
  for (const k of STAGE) {
    Object.defineProperty(Batch.prototype, k, {
      configurable: true,
      get() {
        return this._plain ? this['_a' + k] : this._view(k);
      },
      set(v) {
        // someone assigns its own array: this batch keeps plain arrays from now on (current data copied over)
        if (!this._plain) {
          this._plain = true;
          for (const q of STAGE) this['_a' + q] = Array.from(this._view(q));
        }
        this['_a' + k] = v;
      },
    });
  }

// Closed polygon [[x,z],...] oriented so (-dz,dx) of each edge points outward (negative signed area).
export function orient(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i],
      q = pts[(i + 1) % pts.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a > 0 ? pts.slice().reverse() : pts;
}

export function rectPts(cx, cz, w, d) {
  const hw = w / 2,
    hd = d / 2;
  return orient([
    [cx - hw, cz - hd],
    [cx + hw, cz - hd],
    [cx + hw, cz + hd],
    [cx - hw, cz + hd],
  ]);
}

export function roundRectPts(cx, cz, w, d, r, seg = 4) {
  const hw = w / 2,
    hd = d / 2;
  r = Math.min(r, hw - 0.1, hd - 0.1);
  const pts = [];
  const corners = [
    [cx + hw - r, cz + hd - r, 0],
    [cx - hw + r, cz + hd - r, Math.PI / 2],
    [cx - hw + r, cz - hd + r, Math.PI],
    [cx + hw - r, cz - hd + r, Math.PI * 1.5],
  ];
  for (const [ox, oz, a0] of corners)
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (i / seg) * (Math.PI / 2);
      pts.push([ox + Math.cos(a) * r, oz + Math.sin(a) * r]);
    }
  return orient(pts);
}

// Walls around polygon from y0..y1. uv in tiles: u = perimeter/tileW + uOff, v = y/tileH + vOff
export function wallStrip(
  batch,
  pts,
  y0,
  y1,
  tileW,
  tileH,
  color,
  uOff = 0,
  vOff = 0,
) {
  const n = pts.length;
  const col = color.isColor ? color : new THREE.Color(color);
  const en = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i],
      q = pts[(i + 1) % n];
    const dx = q[0] - p[0],
      dz = q[1] - p[1];
    const L = Math.hypot(dx, dz) || 1;
    en.push([-dz / L, dx / L, L]);
  }
  let u = uOff;
  for (let i = 0; i < n; i++) {
    const p = pts[i],
      q = pts[(i + 1) % n],
      e = en[i],
      prev = en[(i - 1 + n) % n],
      next = en[(i + 1) % n];
    const smooth = (a, b) =>
      a[0] * b[0] + a[1] * b[1] > 0.6
        ? norm2(a[0] + b[0], a[1] + b[1])
        : [a[0], a[1]];
    const n0 = smooth(e, prev),
      n1 = smooth(e, next);
    const u0 = u,
      u1 = u + e[2] / tileW;
    u = u1;
    const v0 = y0 / tileH + vOff,
      v1 = y1 / tileH + vOff;
    // a(p,y0) b(q,y0) c(q,y1) d(p,y1)
    batch.vert(p[0], y0, p[1], n0[0], 0, n0[1], u0, v0, col);
    batch.vert(q[0], y0, q[1], n1[0], 0, n1[1], u1, v0, col);
    batch.vert(q[0], y1, q[1], n1[0], 0, n1[1], u1, v1, col);
    batch.vert(p[0], y0, p[1], n0[0], 0, n0[1], u0, v0, col);
    batch.vert(q[0], y1, q[1], n1[0], 0, n1[1], u1, v1, col);
    batch.vert(p[0], y1, p[1], n0[0], 0, n0[1], u0, v1, col);
  }
}
function norm2(x, z) {
  const L = Math.hypot(x, z) || 1;
  return [x / L, z / L];
}

// Flat cap (fan) at height y, world uv * scale
export function capPoly(batch, pts, y, color, scale = 0.125) {
  const col = color.isColor ? color : new THREE.Color(color);
  let cx = 0,
    cz = 0;
  for (const p of pts) {
    cx += p[0];
    cz += p[1];
  }
  cx /= pts.length;
  cz /= pts.length;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i],
      q = pts[(i + 1) % pts.length];
    batch.vert(cx, y, cz, 0, 1, 0, cx * scale, cz * scale, col);
    batch.vert(p[0], y, p[1], 0, 1, 0, p[0] * scale, p[1] * scale, col);
    batch.vert(q[0], y, q[1], 0, 1, 0, q[0] * scale, q[1] * scale, col);
  }
}

// Inset polygon (approximate for convex shapes) toward centroid by distance d
export function insetPts(pts, d) {
  let cx = 0,
    cz = 0;
  for (const p of pts) {
    cx += p[0];
    cz += p[1];
  }
  cx /= pts.length;
  cz /= pts.length;
  return pts.map(([x, z]) => {
    const dx = x - cx,
      dz = z - cz;
    const sx = Math.sign(dx),
      sz = Math.sign(dz);
    return [
      x - sx * Math.min(d, Math.abs(dx)),
      z - sz * Math.min(d, Math.abs(dz)),
    ];
  });
}

// Parapet: thin wall ring (outer + inner faces + top) around roof
export function parapet(batch, pts, y, h, t, color, noOuter = false) {
  const inner = orient(insetPts(pts, t));
  if (!noOuter) wallStrip(batch, pts, y, y + h, 4, 4, color); // noOuter: the caller draws the street face itself
  // inner faces: reverse orientation so normals point inward
  const rev = inner.slice().reverse();
  const n = rev.length;
  const col = color.isColor ? color : new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    const p = rev[i],
      q = rev[(i + 1) % n];
    const dx = q[0] - p[0],
      dz = q[1] - p[1];
    const L = Math.hypot(dx, dz) || 1;
    const nx = dz / L,
      nz = -dx / L; // natural winding normal reversed for this order
    // winding with (a,c,b) so face normal = -(-dz,dx) = inward
    batch.vert(p[0], y, p[1], nx, 0, nz, 0, 0, col);
    batch.vert(p[0], y + h, p[1], nx, 0, nz, 0, 1, col);
    batch.vert(q[0], y + h, q[1], nx, 0, nz, 1, 1, col);
    batch.vert(p[0], y, p[1], nx, 0, nz, 0, 0, col);
    batch.vert(q[0], y + h, q[1], nx, 0, nz, 1, 1, col);
    batch.vert(q[0], y, q[1], nx, 0, nz, 1, 0, col);
  }
  // top ring
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length],
      c = inner[i],
      d = inner[(i + 1) % pts.length];
    batch.vert(a[0], y + h, a[1], 0, 1, 0, 0, 0, col);
    batch.vert(c[0], y + h, c[1], 0, 1, 0, 0, 0, col);
    batch.vert(b[0], y + h, b[1], 0, 1, 0, 0, 0, col);
    batch.vert(b[0], y + h, b[1], 0, 1, 0, 0, 0, col);
    batch.vert(c[0], y + h, c[1], 0, 1, 0, 0, 0, col);
    batch.vert(d[0], y + h, d[1], 0, 1, 0, 0, 0, col);
  }
}

// ---------- Palm tree geometry (vegetation track: real species from src/world/vegetation/palms.js) ----------
// Signature kept for the old call sites. Species: o.species, else royal for seeds 40..69, palmetto for 70+, otherwise one of 12
// street-palm variants picked from the seed (coconut-heavy, plus royal, sabal, queen, date). Height is folded into the species range.
const PALM_BY_VARIANT = [
  'coconut',
  'royal',
  'coconut',
  'sabal',
  'queen',
  'date',
  'coconut',
  'queen',
  'coconut',
  'royal',
  'date',
  'sabal',
];
const PALM_RANGE = {
  coconut: [8, 15],
  royal: [12, 18],
  sabal: [6, 11],
  date: [6, 10],
  queen: [8, 12],
  palmetto: [0.1, 0.6],
};
export function palmGeometry(seed, height, lean, rnd, o = {}) {
  const species =
    o.species ||
    (seed >= 70
      ? 'palmetto'
      : seed >= 40
        ? 'royal'
        : PALM_BY_VARIANT[
            Math.abs(Math.round((seed - 1) / 2.3)) % PALM_BY_VARIANT.length
          ]);
  const [h0, h1] = PALM_RANGE[species];
  let h = height;
  if (!(h >= h0 && h <= h1))
    h = h0 + ((Math.abs(height) * 7.31) % 1) * (h1 - h0);
  const p = buildPalm({
    species,
    seed: seed * 3.7 + 1,
    height: h,
    lean: species === 'coconut' ? Math.min(0.38, lean * 1.3) : lean * 0.25,
    frondLen: Math.min(1.12, Math.max(0.88, o.frondLen ?? 1)),
    droop: Math.min(1.2, Math.max(0.85, o.droop ?? 1)),
    lod: o.lod | 0,
  });
  const nuts = new THREE.SphereGeometry(0.14, 5, 3).toNonIndexed();
  return {
    trunk: p.trunk,
    fronds: p.fronds,
    top: p.top,
    nuts,
    species,
    height: p.height,
    args: [seed, height, lean, o],
  };
}
