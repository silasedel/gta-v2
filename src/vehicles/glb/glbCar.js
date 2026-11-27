// Library cars (the user's Models/Cars, converted by tools/v2/cars/convert.py) -> the same `car` object carModel2.buildCar
// returns (src/vehicles/INTERNALS.md section A), so physics, traffic, damage, lights and enter/exit work unchanged.
//
// One GLB per model: body0/1/2 (LODs) with four material slots (S_paint, S_glass, S_trim, S_lamp), wheel0/1 (+ wheelR0/1
// when the rear wheels differ), caliper0 (does not spin).  Vertex color alpha carries a packed parameter per slot:
//   trim: roughness / metal (a < 0.5 dielectric, rough = a / 0.49; a >= 0.5 metal, rough = (a - 0.5) / 0.49)
//   glass: 1 window (tinted) / 0 lamp lens (clear);   lamp: channel / 16 (see model/body/mats.js LAMP)
// Geometry is converted once per model and shared by every car of that model; per car there are only the paint material,
// the lamp material (decal sheet with its own plate) and the wheel InstancedMesh.  Draw calls: 4 body + 1 wheel set.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { carPaint, R3PAINT } from '../model/materials.js';
import {
  trimMaterial,
  glassMaterial,
  lampMaterial,
  SHEET,
  R3CAR,
} from '../model/body/mats.js';
import { wheelMat } from '../model/body/wheel.js';
import { plateMaterial } from '../model/extras.js';
import { FAR_LOD_M, buildFarGeometry, farMaterial } from './farLod.js';
// cars past this range draw nothing (times 2.2 for heavy vehicles); ?carcull=0 = draw the far mesh at any range
const CAR_CULL_M =
  typeof location !== 'undefined' && /[?&]carcull=0\b/.test(location.search)
    ? 0
    : 900;
import { dedupeLayers, CAR_LAYERS } from './layers.js';

// ?carsdir=<name> loads the fleet from assets/vehicles/<name>/ (A/B shots against an older export); default cars
const CARS_DIR =
  (typeof location !== 'undefined' &&
    /[?&]carsdir=([a-z0-9_]+)/.exec(location.search)?.[1]) ||
  'cars';
const BASE =
  (import.meta.env?.BASE_URL || '/') + 'assets/vehicles/' + CARS_DIR + '/';
let _loader = null;
function loader() {
  if (_loader) return _loader;
  _loader = new GLTFLoader();
  const d = new DRACOLoader();
  d.setDecoderPath((import.meta.env?.BASE_URL || '/') + 'assets/humans/draco/');
  _loader.setDRACOLoader(d);
  return _loader;
}

const models = new Map(); // key -> { man, lv: [{ paint, trim, glass, lamp }], wheel: [g0, g1], wheelR, ready }
const pending = new Map();
export const glbStats = { loaded: 0, failed: 0, ms: 0, bytes: 0 };

// ------------------------------------------------------------------ attribute conversion (once per model)
function unpackRM(a) {
  return a >= 0.5
    ? [Math.min(1, (a - 0.5) / 0.49), 1]
    : [Math.min(1, a / 0.49), 0];
}
function col4(g) {
  const c = g.getAttribute('color');
  const n = g.getAttribute('position').count;
  const rgb = new Float32Array(n * 3),
    a = new Float32Array(n);
  if (!c) {
    rgb.fill(0.5);
    a.fill(0.5);
    return { rgb, a };
  }
  for (let i = 0; i < n; i++) {
    rgb[i * 3] = c.getX(i);
    rgb[i * 3 + 1] = c.getY(i);
    rgb[i * 3 + 2] = c.getZ(i);
    a[i] = c.itemSize > 3 ? c.getW(i) : 0.5;
  }
  return { rgb, a };
}
// ONE fleet style: every library model's trim is pulled into the same calibrated ranges per material class, so 47 cars from
// different sources share one light response (no pure-black CG plastic, no paper-white trim, no mirror-rough chrome).
//   metal (chrome, alloy, brushed):  neutral, albedo luminance 0.55..0.8, roughness 0.08..0.5; dark "metal" -> painted (metal 0)
//   dielectric (plastic, rubber, interior, fabric): albedo luminance 0.025..0.62, roughness 0.32..0.95
//   near-black plastics / rubber: roughness >= 0.5 unless authored as gloss piano black (< 0.25 stays at 0.22)
const lum3 = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
function calibrate(rgb, rm, i) {
  let r = rgb[i * 3],
    g = rgb[i * 3 + 1],
    b = rgb[i * 3 + 2],
    ro = rm[i * 2];
  const metal = rm[i * 2 + 1] > 0.5;
  const L = lum3(r, g, b);
  let lo = 0.025,
    hi = 0.62;
  if (metal && L < 0.12) {
    rm[i * 2 + 1] = 0;
    ro = Math.max(0.35, Math.min(0.7, ro));
  } // dark "metal" trim is painted / plastic (art guide)
  else if (metal) {
    // chrome / alloy: neutral (sat <= 0.08) and bright, 0.55-0.8
    const m = (r + g + b) / 3;
    r = m + (r - m) * 0.25;
    g = m + (g - m) * 0.25;
    b = m + (b - m) * 0.25;
    lo = 0.55;
    hi = 0.8;
    ro = Math.min(0.5, Math.max(0.08, ro));
  } else if (L < 0.06)
    ro = ro < 0.25 ? 0.22 : Math.max(0.5, Math.min(0.95, ro));
  else ro = Math.min(0.95, Math.max(0.32, ro));
  if (L > hi) {
    const k = hi / L;
    r *= k;
    g *= k;
    b *= k;
  } else if (L < lo) {
    const k = L > 1e-4 ? lo / L : 0;
    if (k) {
      r *= k;
      g *= k;
      b *= k;
    } else {
      r = g = b = lo;
    }
  }
  rgb[i * 3] = r;
  rgb[i * 3 + 1] = g;
  rgb[i * 3 + 2] = b;
  rm[i * 2] = ro;
}
// r3 cabin shade (user: windows look milky, the inside reads like a lit showroom): nothing occludes the ambient / sky light
// inside a cabin, so light seats and dash glowed through the glass.  Trim / seat vertices enclosed by the body shell on all
// three axes (paint + glass sampled on a 6 cm grid) get a darker albedo, as a roofed cabin would read.
function cabinTest(P) {
  const src = [P.paint, P.glass].filter((g) => g?.getAttribute('position'));
  if (!src.length) return null;
  const bb = new THREE.Box3();
  for (const g of src) {
    g.computeBoundingBox();
    bb.union(g.boundingBox);
  }
  const C = 0.06,
    o = bb.min,
    nx = Math.ceil((bb.max.x - o.x) / C) + 1,
    ny = Math.ceil((bb.max.y - o.y) / C) + 1,
    nz = Math.ceil((bb.max.z - o.z) / C) + 1;
  // per projection cell: min / max of the third axis (yz -> x, xy -> z, xz -> y)
  const mk = (n) => {
    const lo = new Float32Array(n).fill(1e9),
      hi = new Float32Array(n).fill(-1e9);
    return [lo, hi];
  };
  const [xLo, xHi] = mk(ny * nz),
    [zLo, zHi] = mk(nx * ny),
    [yLo, yHi] = mk(nx * nz);
  const cell = (v, o0, n) =>
    Math.min(n - 1, Math.max(0, Math.round((v - o0) / C)));
  const add = (x, y, z) => {
    const i = cell(x, o.x, nx),
      j = cell(y, o.y, ny),
      k = cell(z, o.z, nz);
    let q = j * nz + k;
    if (x < xLo[q]) xLo[q] = x;
    if (x > xHi[q]) xHi[q] = x;
    q = i * ny + j;
    if (z < zLo[q]) zLo[q] = z;
    if (z > zHi[q]) zHi[q] = z;
    q = i * nz + k;
    if (y < yLo[q]) yLo[q] = y;
    if (y > yHi[q]) yHi[q] = y;
  };
  for (const g of src) {
    const p = g.getAttribute('position').array,
      ix = g.index?.array,
      nt = ix ? ix.length / 3 : p.length / 9;
    for (let t = 0; t < nt; t++) {
      const i0 = (ix ? ix[t * 3] : t * 3) * 3,
        i1 = (ix ? ix[t * 3 + 1] : t * 3 + 1) * 3,
        i2 = (ix ? ix[t * 3 + 2] : t * 3 + 2) * 3;
      const ax = p[i0],
        ay = p[i0 + 1],
        az = p[i0 + 2],
        bx = p[i1],
        by = p[i1 + 1],
        bz = p[i1 + 2],
        dx = p[i2],
        dy = p[i2 + 1],
        dz = p[i2 + 2];
      const e = Math.max(
        Math.abs(ax - bx) + Math.abs(ay - by) + Math.abs(az - bz),
        Math.abs(bx - dx) + Math.abs(by - dy) + Math.abs(bz - dz),
        Math.abs(dx - ax) + Math.abs(dy - ay) + Math.abs(dz - az),
      );
      if (e < C * 0.8) {
        add(ax, ay, az);
        add(bx, by, bz);
        add(dx, dy, dz);
        continue;
      }
      const n = Math.min(32, Math.ceil(e / (C * 0.6)));
      for (let u = 0; u <= n; u++)
        for (let v = 0; v <= n - u; v++) {
          const a = u / n,
            b = v / n,
            c = 1 - a - b;
          add(
            ax * a + bx * b + dx * c,
            ay * a + by * b + dy * c,
            az * a + bz * b + dz * c,
          );
        }
    }
  }
  const M = 0.05;
  return (x, y, z) => {
    const i = cell(x, o.x, nx),
      j = cell(y, o.y, ny),
      k = cell(z, o.z, nz);
    let q = j * nz + k;
    if (!(x > xLo[q] + M && x < xHi[q] - M)) return false;
    q = i * ny + j;
    if (!(z > zLo[q] + M && z < zHi[q] - M)) return false;
    q = i * nz + k;
    return y < yHi[q] - M; // under the roof / glass (most cabin floors are trim, not paint: no floor test)
  };
}
function shadeCabin(g, rgb, inCab, sel) {
  if (!inCab) return;
  const p = g.getAttribute('position');
  let nc = 0;
  const mask = new Uint8Array(p.count);
  g.userData.cabMask = mask; // cabin vertices (look.interior recolors them per car)
  for (let i = 0; i < p.count; i++) {
    if (sel && !sel(i)) continue;
    if (!inCab(p.getX(i), p.getY(i), p.getZ(i))) continue;
    nc++;
    mask[i] = 1;
    let r = rgb[i * 3] * 0.5,
      gg = rgb[i * 3 + 1] * 0.5,
      b = rgb[i * 3 + 2] * 0.5;
    const L = lum3(r, gg, b);
    if (L > 0.16) {
      const k = 0.16 / L;
      r *= k;
      gg *= k;
      b *= k;
    }
    rgb[i * 3] = r;
    rgb[i * 3 + 1] = gg;
    rgb[i * 3 + 2] = b;
  }
  g.userData.cabinShaded = nc;
}
// a per-car leather color for the cabin (look.interior, e.g. Nico's tan interior): the shaded cabin vertices of the shared trim
// geometry, recolored on a per-car copy of the color attribute (position / normal / uv stay shared), brightness kept
function interiorGeo(g, color, own) {
  const mask = g.userData.cabMask;
  if (!mask) return g;
  const src = g.getAttribute('color'),
    rm = g.getAttribute('aRM');
  if (!src) return g;
  const c = new THREE.Color(color),
    out = new Float32Array(src.array);
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || (rm && rm.getY(i) > 0.5)) continue;
    const L = lum3(out[i * 3], out[i * 3 + 1], out[i * 3 + 2]),
      k = Math.max(0.45, Math.min(1.3, L / 0.09)); // keeps seams / shadows of the source
    out[i * 3] = c.r * k;
    out[i * 3 + 1] = c.g * k;
    out[i * 3 + 2] = c.b * k;
  }
  const n = new THREE.BufferGeometry();
  for (const name in g.attributes) n.setAttribute(name, g.attributes[name]);
  n.setIndex(g.index);
  n.setAttribute('color', new THREE.BufferAttribute(out, 3));
  for (const gr of g.groups) n.addGroup(gr.start, gr.count, gr.materialIndex);
  n.boundingSphere = g.boundingSphere;
  n.boundingBox = g.boundingBox;
  n.userData = { ...g.userData };
  own.push(n);
  return n;
}
// W2 (Nov 19 playtest: "interiors plain white, no texture" on the track 911-like car, black "diamonds" along the cowl): several
// sources put dash, seats, door cards and the cowl under the windshield in the paint slot, so they took the body color (white
// car = white cabin) and the paint shader's clear coat.  Paint triangles enclosed by the shell on all axes (cabinTest: inside in
// x and z, under the roof or glass) move to the trim slot as charcoal leather / plastic before the slots are prepared.
// ?cabsplit=0 = old.
const NO_CABSPLIT =
  typeof location !== 'undefined' && /[?&]cabsplit=0\b/.test(location.search);
// A/B: ?farlod=0 (or globalThis.__noFarLod = true at runtime) keeps the per-slot LOD1 out to the culling distance
if (typeof location !== 'undefined' && /[?&]farlod=0\b/.test(location.search)) {
  globalThis.__noFarLod = true;
}
const CABIN_RGB = [0.034, 0.031, 0.029],
  CABIN_ROUGH = 0.62;
function cabinPaintToTrim(P, inCab) {
  const g = P.paint,
    pos = g.getAttribute('position'),
    I = g.index ? g.index.array : null,
    nt = (I ? I.length : pos.count) / 3;
  // only between the windshield base and the end of the rear window (the glass footprint): a rear wing or a roof rack over
  // the deck must not turn the engine cover into cabin
  if (!P.glass) return;
  P.glass.computeBoundingBox();
  const gb = P.glass.boundingBox,
    z0 = gb.min.z - 0.05,
    z1 = gb.max.z + 0.05;
  const vin = new Uint8Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    vin[i] = z > z0 && z < z1 && inCab(pos.getX(i), pos.getY(i), z) ? 1 : 0;
  }
  const keep = [],
    move = [];
  for (let t = 0; t < nt; t++) {
    const a = I ? I[t * 3] : t * 3,
      b = I ? I[t * 3 + 1] : t * 3 + 1,
      c = I ? I[t * 3 + 2] : t * 3 + 2;
    (vin[a] && vin[b] && vin[c] ? move : keep).push(a, b, c);
  }
  if (move.length < 90 || keep.length < 6000) return; // nothing to move, or the test misread the shell: leave it
  const sub = (list) => {
    const remap = new Int32Array(pos.count).fill(-1),
      order = [];
    for (const v of list)
      if (remap[v] < 0) {
        remap[v] = order.length;
        order.push(v);
      }
    const o = new THREE.BufferGeometry();
    for (const name in g.attributes) {
      const A = g.attributes[name],
        n = A.itemSize,
        src = A.array,
        dst = new src.constructor(order.length * n);
      for (let i = 0; i < order.length; i++)
        for (let k = 0; k < n; k++) dst[i * n + k] = src[order[i] * n + k];
      o.setAttribute(name, new THREE.BufferAttribute(dst, n, A.normalized));
    }
    const idx =
      order.length > 65535
        ? new Uint32Array(list.length)
        : new Uint16Array(list.length);
    for (let i = 0; i < list.length; i++) idx[i] = remap[list[i]];
    o.setIndex(new THREE.BufferAttribute(idx, 1));
    o.userData = { ...g.userData };
    return o;
  };
  const inner = sub(move),
    T = P.trim;
  // the moved part takes the trim slot's attribute layout (color RGBA = albedo + packed roughness / metal)
  const tc = T?.getAttribute('color'),
    n4 = tc ? tc.itemSize : 4,
    n = inner.getAttribute('position').count;
  const col = new THREE.BufferAttribute(
    tc ? new tc.array.constructor(n * n4) : new Float32Array(n * 4),
    n4,
    tc ? tc.normalized : false,
  );
  for (let i = 0; i < n; i++) {
    col.setXYZ(i, CABIN_RGB[0], CABIN_RGB[1], CABIN_RGB[2]);
    if (n4 > 3) col.setW(i, CABIN_ROUGH * 0.49);
  }
  inner.setAttribute('color', col);
  if (T)
    for (const name in T.attributes)
      if (!inner.getAttribute(name)) {
        const A = T.attributes[name];
        inner.setAttribute(
          name,
          new THREE.BufferAttribute(
            new A.array.constructor(n * A.itemSize),
            A.itemSize,
            A.normalized,
          ),
        );
      }
  for (const name of Object.keys(inner.attributes))
    if (T && !T.getAttribute(name)) inner.deleteAttribute(name);
  P.paint = sub(keep);
  g.dispose();
  P.trim = T ? mergeSafe([T, inner]) : inner;
  P.trim.userData.cabinFromPaint = move.length / 3;
}
function prepTrim(g, inCab = null) {
  const { rgb, a } = col4(g),
    n = a.length,
    rm = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const [r, m] = unpackRM(a[i]);
    rm[i * 2] = r;
    rm[i * 2 + 1] = m;
    calibrate(rgb, rm, i);
  }
  shadeCabin(g, rgb, inCab, (i) => rm[i * 2 + 1] < 0.5); // interior plastics / fabric / leather (chrome bits keep their shine)
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  g.setAttribute('aRM', new THREE.BufferAttribute(rm, 2));
  g.setAttribute('aPat', new THREE.BufferAttribute(new Float32Array(n), 1));
  return g;
}
function prepGlass(g) {
  const { a } = col4(g),
    n = a.length,
    w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = a[i] > 0.5 ? 1 : 0;
  g.deleteAttribute('color');
  g.setAttribute('aWin', new THREE.BufferAttribute(w, 1));
  if (R3CAR) singlePane(g, w);
  return g;
}
// r3 one pane (user: "the layers are still really weird looking"): 30-60 % of the window area of many source models is two
// sheets 2-30 mm apart (outer + inner face of the glass, or glass + a shade film).  Both drew: double tint, two offset
// reflections (ghosting).  A window triangle with a parallel window triangle 2-30 mm further out (away from the cabin center)
// is the inner sheet and is dropped.  Lamp lenses (aWin 0) are left alone.
function singlePane(g, w) {
  const p = g.getAttribute('position'),
    ix = g.index,
    nt = ix ? ix.count / 3 : p.count / 3;
  if (nt < 4) return;
  const vi = (t, k) => (ix ? ix.getX(t * 3 + k) : t * 3 + k);
  const cen = new Float32Array(nt * 3),
    nor = new Float32Array(nt * 3),
    win = new Uint8Array(nt);
  const A = new THREE.Vector3(),
    B = new THREE.Vector3(),
    D = new THREE.Vector3(),
    E = new THREE.Vector3();
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity;
  for (let t = 0; t < nt; t++) {
    const i0 = vi(t, 0),
      i1 = vi(t, 1),
      i2 = vi(t, 2);
    A.fromBufferAttribute(p, i0);
    B.fromBufferAttribute(p, i1);
    D.fromBufferAttribute(p, i2);
    cen[t * 3] = (A.x + B.x + D.x) / 3;
    cen[t * 3 + 1] = (A.y + B.y + D.y) / 3;
    cen[t * 3 + 2] = (A.z + B.z + D.z) / 3;
    E.subVectors(B, A).cross(D.clone().sub(A));
    const L = E.length();
    if (L > 1e-10) {
      E.multiplyScalar(1 / L);
      nor[t * 3] = E.x;
      nor[t * 3 + 1] = E.y;
      nor[t * 3 + 2] = E.z;
    }
    win[t] = L > 1e-10 && w[i0] + w[i1] + w[i2] >= 2 ? 1 : 0;
    if (win[t]) {
      x0 = Math.min(x0, cen[t * 3]);
      x1 = Math.max(x1, cen[t * 3]);
      y0 = Math.min(y0, cen[t * 3 + 1]);
      y1 = Math.max(y1, cen[t * 3 + 1]);
      z0 = Math.min(z0, cen[t * 3 + 2]);
      z1 = Math.max(z1, cen[t * 3 + 2]);
    }
  }
  if (!(x1 > x0)) return;
  const cx = (x0 + x1) / 2,
    cy = y0 + (y1 - y0) * 0.35,
    cz = (z0 + z1) / 2; // cabin center (low: windshields lean over it)
  const C = 0.04,
    K = (x, y, z) =>
      ((Math.floor(x / C) + 512) * 1024 + Math.floor(y / C) + 512) * 1024 +
      Math.floor(z / C) +
      512;
  const grid = new Map();
  for (let t = 0; t < nt; t++)
    if (win[t]) {
      const k = K(cen[t * 3], cen[t * 3 + 1], cen[t * 3 + 2]);
      let l = grid.get(k);
      if (!l) grid.set(k, (l = []));
      l.push(t);
    }
  const drop = new Uint8Array(nt);
  let nd = 0;
  for (let t = 0; t < nt; t++) {
    if (!win[t]) continue;
    const px = cen[t * 3],
      py = cen[t * 3 + 1],
      pz = cen[t * 3 + 2],
      nx = nor[t * 3],
      ny = nor[t * 3 + 1],
      nz = nor[t * 3 + 2];
    const gx = Math.floor(px / C),
      gy = Math.floor(py / C),
      gz = Math.floor(pz / C);
    const r0 = Math.hypot(px - cx, py - cy, pz - cz);
    let inner = false;
    for (let dx = -1; dx <= 1 && !inner; dx++)
      for (let dy = -1; dy <= 1 && !inner; dy++)
        for (let dz = -1; dz <= 1 && !inner; dz++) {
          const l = grid.get(
            ((gx + dx + 512) * 1024 + gy + dy + 512) * 1024 + gz + dz + 512,
          );
          if (!l) continue;
          for (const u of l) {
            if (u === t || drop[u]) continue;
            if (
              Math.abs(
                nx * nor[u * 3] + ny * nor[u * 3 + 1] + nz * nor[u * 3 + 2],
              ) < 0.94
            )
              continue;
            const qx = cen[u * 3] - px,
              qy = cen[u * 3 + 1] - py,
              qz = cen[u * 3 + 2] - pz,
              d = qx * nx + qy * ny + qz * nz;
            if (Math.abs(d) < 0.002 || Math.abs(d) > 0.03) continue;
            const lat = Math.hypot(qx - d * nx, qy - d * ny, qz - d * nz);
            if (lat > 0.035) continue;
            if (
              Math.hypot(
                cen[u * 3] - cx,
                cen[u * 3 + 1] - cy,
                cen[u * 3 + 2] - cz,
              ) >
              r0 + 0.0015
            ) {
              inner = true;
              break;
            }
          }
        }
    if (inner) {
      drop[t] = 1;
      nd++;
    }
  }
  if (!nd) return;
  const keep = [];
  for (let t = 0; t < nt; t++)
    if (!drop[t]) keep.push(vi(t, 0), vi(t, 1), vi(t, 2));
  g.setIndex(keep);
  g.userData.paneDropped = nd;
}
const WHITE_UV = [
  (SHEET.white[0] + SHEET.white[2] / 2) / SHEET.w,
  1 - (SHEET.white[1] + SHEET.white[3] / 2) / SHEET.h,
];
function prepLamp(g, inCab = null) {
  const { rgb, a } = col4(g),
    n = a.length,
    ch = new Float32Array(n),
    rm = new Float32Array(n * 2);
  shadeCabin(g, rgb, inCab, (i) => {
    const c = Math.round(a[i] * 16);
    return c === 15 || c === 0;
  }); // seats + unlit interior
  const uv = g.getAttribute('uv'),
    uvs = new Float32Array(n * 2);
  const [px, py, pw, ph] = SHEET.plate;
  // Nov 22 (user: Florida plates on every car): the model's own plate faces (plate channel 14) become a blank dark
  // bracket. Florida has no front plate, and the rear plate is one real plate mesh on the mount (buildGlbCar), so the
  // source plates (mirrored on some trucks, front plates on sedan2 / suv7 / suv9 / truck10 / van5 / police1) never show.
  // Their bounds are kept: a car without a measured rear mount gets its plate where the source plate was.
  const pos = g.getAttribute('position'),
    plateBox = { front: null, rear: null };
  const bracket = !globalThis.__plateLegacy;
  for (let i = 0; i < n; i++) {
    ch[i] = Math.round(a[i] * 16);
    rm[i * 2] = 0.22;
    rm[i * 2 + 1] = 0;
    const u = uv ? uv.getX(i) : -1,
      v = uv ? uv.getY(i) : -1;
    if (ch[i] === 14 && bracket) {
      const side = pos.getZ(i) > 0 ? 'front' : 'rear';
      const b = (plateBox[side] ||= new THREE.Box3());
      b.expandByPoint(new THREE.Vector3().fromBufferAttribute(pos, i));
      ch[i] = 0;
      rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = 0.035;
      rm[i * 2] = 0.6;
      uvs[i * 2] = WHITE_UV[0];
      uvs[i * 2 + 1] = WHITE_UV[1];
    } else if (ch[i] === 14 && u > -0.5) {
      // plate: 0..1 over the plate -> the plate region of the decal sheet
      uvs[i * 2] = (px + u * pw) / SHEET.w;
      uvs[i * 2 + 1] = 1 - (py + (1 - v) * ph) / SHEET.h;
      rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = 1;
      rm[i * 2] = 0.45;
    } else {
      uvs[i * 2] = WHITE_UV[0];
      uvs[i * 2 + 1] = WHITE_UV[1];
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  g.setAttribute('aLamp', new THREE.BufferAttribute(ch, 1));
  g.setAttribute('aRM', new THREE.BufferAttribute(rm, 2));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.userData.plateBox = plateBox;
  return g;
}
function prepPaint(g, level = 0) {
  g.deleteAttribute('color');
  if (g.getAttribute('uv')) g.deleteAttribute('uv');
  if (R3PAINT && level < 2) {
    try {
      return paintNormals(g, level === 0 ? 40 : 50);
    } catch (e) {
      console.warn('[cars] paint normals', e);
    }
  }
  return g;
}
// r3 paint: the paint shell's shading normals rebuilt from its own surface.  The converter transfers the source model's normals
// onto the decimated shell (nearest face): measured on sedan1, 11 % of LOD0 / 30 % of LOD1 paint corners sit more than 30 deg
// off their face, 1.5 % / 3.5 % more than 90 deg (inner-skin normals) = the blotchy sky / ground reflections, lumpy shading and
// the color jump at the LOD switch.  Corners are welded by position, then grouped per vertex by face orientation (crease
// angle): angle-weighted smooth normals inside a group, hard edges at panel gaps and body lines.  Same rule on LOD0 and LOD1.
function paintNormals(g, creaseDeg) {
  const P = g.getAttribute('position'),
    nv = P.count,
    I = g.index ? g.index.array : null;
  const nc = I ? I.length : nv,
    nt = (nc / 3) | 0;
  if (nt < 4) return g;
  const pa = P.array,
    vi = (c) => (I ? I[c] : c);
  // weld: identical (quantized) positions -> one id
  const weld = new Int32Array(nv),
    map = new Map();
  let nw = 0;
  const Q = 4000,
    O = 65536; // 0.25 mm grid, +-16 m (key < 2^51: exact)
  for (let i = 0; i < nv; i++) {
    const k =
      ((Math.round(pa[i * 3] * Q) + O) * 131072 +
        (Math.round(pa[i * 3 + 1] * Q) + O)) *
        131072 +
      (Math.round(pa[i * 3 + 2] * Q) + O);
    let id = map.get(k);
    if (id === undefined) {
      id = nw++;
      map.set(k, id);
    }
    weld[i] = id;
  }
  // unit face normals + corner angles
  const fn = new Float32Array(nt * 3),
    ang = new Float32Array(nc);
  for (let t = 0; t < nt; t++) {
    const a = vi(t * 3) * 3,
      b = vi(t * 3 + 1) * 3,
      c = vi(t * 3 + 2) * 3;
    const e1x = pa[b] - pa[a],
      e1y = pa[b + 1] - pa[a + 1],
      e1z = pa[b + 2] - pa[a + 2];
    const e2x = pa[c] - pa[a],
      e2y = pa[c + 1] - pa[a + 1],
      e2z = pa[c + 2] - pa[a + 2];
    const e3x = pa[c] - pa[b],
      e3y = pa[c + 1] - pa[b + 1],
      e3z = pa[c + 2] - pa[b + 2];
    let nx = e1y * e2z - e1z * e2y,
      ny = e1z * e2x - e1x * e2z,
      nz = e1x * e2y - e1y * e2x;
    const L = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (L < 1e-12) continue; // degenerate: weight 0, takes its vertex group's normal
    fn[t * 3] = nx / L;
    fn[t * 3 + 1] = ny / L;
    fn[t * 3 + 2] = nz / L;
    const l1 = Math.sqrt(e1x * e1x + e1y * e1y + e1z * e1z),
      l2 = Math.sqrt(e2x * e2x + e2y * e2y + e2z * e2z),
      l3 = Math.sqrt(e3x * e3x + e3y * e3y + e3z * e3z);
    const cA = (e1x * e2x + e1y * e2y + e1z * e2z) / (l1 * l2 || 1),
      cB = (-e1x * e3x - e1y * e3y - e1z * e3z) / (l1 * l3 || 1);
    const A = Math.acos(Math.max(-1, Math.min(1, cA))),
      B = Math.acos(Math.max(-1, Math.min(1, cB)));
    ang[t * 3] = A;
    ang[t * 3 + 1] = B;
    ang[t * 3 + 2] = Math.max(0, Math.PI - A - B);
  }
  // corners per welded vertex (CSR)
  const cnt = new Int32Array(nw + 1);
  for (let c = 0; c < nc; c++) cnt[weld[vi(c)] + 1]++;
  for (let i = 0; i < nw; i++) cnt[i + 1] += cnt[i];
  const fill = cnt.slice(0, nw),
    lst = new Int32Array(nc);
  for (let c = 0; c < nc; c++) lst[fill[weld[vi(c)]]++] = c;
  // group each vertex's corners by face orientation; one output vertex per (welded vertex, group)
  const cosC = Math.cos((creaseDeg * Math.PI) / 180),
    outOf = new Int32Array(nc);
  const pos = new Float32Array(nc * 3),
    nor = new Float32Array(nc * 3),
    G = new Float64Array(64 * 3),
    GC = new Int32Array(64);
  const n0 = g.getAttribute('normal');
  let nOut = 0;
  for (let v = 0; v < nw; v++) {
    let ng = 0;
    const s = cnt[v],
      e = cnt[v + 1],
      first = nOut;
    for (let j = s; j < e; j++) {
      const c = lst[j],
        t = (c / 3) | 0,
        x = fn[t * 3],
        y = fn[t * 3 + 1],
        z = fn[t * 3 + 2],
        wgt = ang[c];
      let best = -1,
        bd = cosC;
      for (let k = 0; k < ng; k++) {
        const X = G[k * 3],
          Y = G[k * 3 + 1],
          Z = G[k * 3 + 2],
          L = Math.sqrt(X * X + Y * Y + Z * Z) || 1,
          d = (X * x + Y * y + Z * z) / L;
        if (d > bd || (wgt === 0 && best < 0)) {
          bd = d;
          best = k;
        }
      }
      if (best < 0) {
        if (ng >= 64) best = 0;
        else {
          best = ng++;
          G[best * 3] = G[best * 3 + 1] = G[best * 3 + 2] = 0;
          GC[best] = c;
        }
      }
      G[best * 3] += x * wgt;
      G[best * 3 + 1] += y * wgt;
      G[best * 3 + 2] += z * wgt;
      outOf[c] = first + best;
    }
    const p0 = vi(lst[s]) * 3;
    for (let k = 0; k < ng; k++) {
      let x = G[k * 3],
        y = G[k * 3 + 1],
        z = G[k * 3 + 2],
        L = Math.sqrt(x * x + y * y + z * z);
      if (L < 1e-9) {
        const q = vi(GC[k]);
        x = n0 ? n0.getX(q) : 0;
        y = n0 ? n0.getY(q) : 1;
        z = n0 ? n0.getZ(q) : 0;
        L = Math.sqrt(x * x + y * y + z * z) || 1;
      }
      const o = nOut * 3;
      pos[o] = pa[p0];
      pos[o + 1] = pa[p0 + 1];
      pos[o + 2] = pa[p0 + 2];
      nor[o] = x / L;
      nor[o + 1] = y / L;
      nor[o + 2] = z / L;
      nOut++;
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute(
    'position',
    new THREE.BufferAttribute(pos.slice(0, nOut * 3), 3),
  );
  out.setAttribute(
    'normal',
    new THREE.BufferAttribute(nor.slice(0, nOut * 3), 3),
  );
  const idx = nOut > 65535 ? new Uint32Array(nc) : new Uint16Array(nc);
  for (let c = 0; c < nc; c++) idx[c] = outOf[c];
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.userData = {
    ...g.userData,
    paintNormals: { welded: nw, verts: nOut, crease: creaseDeg },
  };
  g.dispose();
  return out;
}
function prepWheel(g, fix) {
  prepTrim(g);
  const n = g.getAttribute('position').count;
  g.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute(
    'aFix',
    new THREE.BufferAttribute(new Float32Array(n).fill(fix ? 1 : 0), 1),
  );
  if (!g.getAttribute('uv'))
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  g.deleteAttribute('aPat');
  g.setAttribute('aPat', new THREE.BufferAttribute(new Float32Array(n), 1));
  return g;
}
// old bias-ply look (cars.json whitewall: [inner, outer] radius fraction): a dirty off-white band on the black sidewall
function whitewall(g, R, tw, band) {
  const [b0, b1] = Array.isArray(band) ? band : [0.7, 0.82];
  const p = g.getAttribute('position'),
    c = g.getAttribute('color'),
    rm = g.getAttribute('aRM');
  if (!p || !c || !rm) return;
  for (let i = 0; i < p.count; i++) {
    const rr = Math.hypot(p.getY(i), p.getZ(i)) / R,
      L = 0.2126 * c.getX(i) + 0.7152 * c.getY(i) + 0.0722 * c.getZ(i);
    if (
      rr > b0 &&
      rr < b1 &&
      L < 0.08 &&
      rm.getY(i) < 0.5 &&
      Math.abs(p.getX(i)) > tw * 0.28
    ) {
      c.setXYZ(i, 0.5, 0.48, 0.43);
      rm.setX(i, 0.85);
    }
  }
  c.needsUpdate = true;
  rm.needsUpdate = true;
}
// radius helpers for tire swaps (wheel space: axle along x)
function wheelBead(g, r) {
  const p = g.getAttribute('position'),
    col = g.getAttribute('color');
  let bead = r * 0.87;
  if (col)
    for (let i = 0; i < p.count; i++) {
      const rr = Math.hypot(p.getY(i), p.getZ(i));
      if (
        rr > 0.45 * r &&
        rr < bead &&
        0.2126 * col.getX(i) + 0.7152 * col.getY(i) + 0.0722 * col.getZ(i) <
          0.09
      )
        bead = rr;
    }
  return bead;
}
function radialPart(g, keep) {
  // triangles whose three corners all pass keep(radius)
  const n = g.index ? g.toNonIndexed() : g.clone(),
    p = n.getAttribute('position'),
    tri = [];
  for (let i = 0; i < p.count; i += 3) {
    let ok = true;
    for (let j = 0; j < 3 && ok; j++)
      ok = keep(Math.hypot(p.getY(i + j), p.getZ(i + j)));
    if (ok) tri.push(i);
  }
  const out = new THREE.BufferGeometry();
  for (const k of Object.keys(n.attributes)) {
    const a = n.getAttribute(k),
      arr = new Float32Array(tri.length * 3 * a.itemSize);
    tri.forEach((t, m) =>
      arr.set(
        a.array.subarray(t * a.itemSize, (t + 3) * a.itemSize),
        m * 3 * a.itemSize,
      ),
    );
    out.setAttribute(k, new THREE.BufferAttribute(arr, a.itemSize));
  }
  return out;
}
function tireSpan(g, rmin) {
  const p = g.getAttribute('position');
  let a = Infinity,
    b = -Infinity;
  for (let i = 0; i < p.count; i++)
    if (Math.hypot(p.getY(i), p.getZ(i)) > rmin) {
      a = Math.min(a, p.getX(i));
      b = Math.max(b, p.getX(i));
    }
  return [a, b];
}
// truck9 (user: its lugs float as loose fragments): its own rim inside the bead + the donor model's tire, scaled to this size
function swapTire(own, r, donor, rD) {
  if (!own || !donor) return own;
  const bO = wheelBead(own, r),
    bD = wheelBead(donor, rD),
    k = r / rD;
  const rim = radialPart(own, (rr) => rr < bO + 0.004);
  const tire = radialPart(donor, (rr) => rr > bD - 0.004);
  const [o0, o1] = tireSpan(own, 0.8 * r),
    [d0, d1] = tireSpan(donor, 0.8 * rD);
  const sx = (o1 - o0) / Math.max(0.05, d1 - d0);
  tire.translate(-(d0 + d1) / 2, 0, 0);
  tire.scale(sx, k, k);
  tire.translate((o0 + o1) / 2, 0, 0);
  // the donor tire's bead now sits at bD * k; stretch its inner edge to this rim's bead so no ring of air shows
  const p = tire.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      z = p.getZ(i),
      rr = Math.hypot(y, z);
    if (rr < bD * k + 0.02 && rr > 1e-4) {
      const t = Math.max(0, (bD * k + 0.02 - rr) / 0.02),
        want = rr + (bO - bD * k) * t;
      p.setY(i, (y * want) / rr);
      p.setZ(i, (z * want) / rr);
    }
  }
  tire.computeVertexNormals();
  return mergeSafe([rim, tire]) || own;
}
// tire carcass (user: "the tires look like thin crappy layers"): game-rip knobby tires are open lug shells with nothing
// behind them, so the far side and the sky show between the lugs.  A closed dark rubber drum under the tread fills it.
function addCarcass(g, r) {
  const p = g?.getAttribute('position');
  if (!p) return g;
  let x0 = Infinity,
    x1 = -Infinity,
    n = 0;
  for (let i = 0; i < p.count; i++) {
    const rr = Math.hypot(p.getY(i), p.getZ(i));
    if (rr > 0.8 * r) {
      const x = p.getX(i);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      n++;
    }
  }
  if (n < 12 || !(x1 - x0 > 0.05)) return g;
  // the bead (rim edge): the smallest radius of the dark rubber vertices; the side rings stop there and never cover the rim
  const col = g.getAttribute('color');
  let bead = r * 0.87;
  if (col)
    for (let i = 0; i < p.count; i++) {
      const rr = Math.hypot(p.getY(i), p.getZ(i));
      if (
        rr > 0.45 * r &&
        rr < bead &&
        0.2126 * col.getX(i) + 0.7152 * col.getY(i) + 0.0722 * col.getZ(i) <
          0.09
      )
        bead = rr;
    }
  bead = Math.min(r * 0.84, bead + 0.012);
  const xc = (x0 + x1) / 2,
    hw = (x1 - x0) * 0.36; // rings well inside the sidewall: lugs and lettering stay in front
  const drum = new THREE.CylinderGeometry(
    r * 0.87,
    r * 0.87,
    hw * 2,
    40,
    1,
    true,
  );
  drum.rotateZ(Math.PI / 2);
  drum.translate(xc, 0, 0);
  const ringA = new THREE.RingGeometry(bead, r * 0.87, 40, 1);
  ringA.rotateY(Math.PI / 2);
  ringA.translate(xc + hw, 0, 0);
  const ringB = new THREE.RingGeometry(bead, r * 0.87, 40, 1);
  ringB.rotateY(-Math.PI / 2);
  ringB.translate(xc - hw, 0, 0);
  const c = mergeGeometries(
    [drum.toNonIndexed(), ringA.toNonIndexed(), ringB.toNonIndexed()],
    false,
  );
  const m = c.attributes.position.count;
  for (const k of Object.keys(g.attributes)) {
    if (k === 'position' || k === 'normal') continue;
    const src = g.getAttribute(k),
      arr = new Float32Array(m * src.itemSize);
    if (k === 'color') arr.fill(0.05);
    if (k === 'aRM')
      for (let i = 0; i < m; i++) {
        arr[i * 2] = 0.88;
        arr[i * 2 + 1] = 0;
      }
    c.setAttribute(k, new THREE.BufferAttribute(arr, src.itemSize));
  }
  for (const k of Object.keys(c.attributes))
    if (!g.getAttribute(k)) c.deleteAttribute(k);
  return mergeSafe([g, c]) || g;
}
function mergeSafe(list) {
  let gs = list.filter(Boolean);
  if (!gs.length) return null;
  if (gs.length === 1) return gs[0];
  if (!gs.every((g) => g.index))
    gs = gs.map((g) => (g.index ? g.toNonIndexed() : g));
  const keys = Object.keys(gs[0].attributes).filter((k) =>
    gs.every((g) => g.getAttribute(k)),
  );
  for (const g of gs)
    for (const k of Object.keys(g.attributes))
      if (!keys.includes(k)) g.deleteAttribute(k);
  return mergeGeometries(gs, false);
}

// collision hull: the body's extreme points along 98 directions (a convex hull of ~100 points instead of 1500; same shape)
function hullPoints(h0, belt = 1, floor = 0.24) {
  // mirrors stick out above the belt: points wider than the lower body are left out (the hull hugs the body, not the mirrors)
  let wLow = 0;
  for (let i = 0; i < h0.length; i += 3)
    if (h0[i + 1] < belt - 0.05) wLow = Math.max(wLow, Math.abs(h0[i]));
  // floor: nothing below 0.24 m (spoilers and sills would scrape the road under hard compression and trip the car)
  const hs = [];
  for (let i = 0; i < h0.length; i += 3)
    if (!(wLow > 0.5 && Math.abs(h0[i]) > wLow + 0.01))
      hs.push(h0[i], Math.max(h0[i + 1], floor), h0[i + 2]);
  const h = hs,
    n = h.length / 3,
    keep = new Set(),
    dirs = [];
  for (let i = 0; i < 98; i++) {
    const y = 1 - ((i + 0.5) / 98) * 2,
      r = Math.sqrt(1 - y * y),
      a = i * 2.39996;
    dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  for (const d of dirs) {
    let best = -1,
      bv = -1e9;
    for (let i = 0; i < n; i++) {
      const v =
        h[i * 3] * d[0] + h[i * 3 + 1] * d[1] * 1.0 + h[i * 3 + 2] * d[2];
      if (v > bv) {
        bv = v;
        best = i;
      }
    }
    keep.add(best);
  }
  const out = new Float32Array(keep.size * 3);
  let k = 0;
  for (const i of keep) {
    out[k++] = h[i * 3];
    out[k++] = h[i * 3 + 1];
    out[k++] = h[i * 3 + 2];
  }
  return out;
}
// r3 close-ups (user: "weird looking tires"): sedan1's source wheel is a torn rim (a jagged spoke triangle in a black disc),
// hatch1's is a flat gray disc with a hub (no spokes).  Both borrow a clean alloy, scaled to their tire.  ?r3car=0: own wheels.
// coplanar duplicate layers inside the double-sided slots (trim, lamp, window glass, textured parts): the hidden one of
// each pair is dropped (layers.js). LOD0 / LOD1 only (the far LOD is built from LOD1). ?carlayers=0 = keep all.
export const layerStats = {};
globalThis.__carLayerStats = layerStats; // dev / test readout
globalThis.__carGlbStats = glbStats; // (load time / bytes of the library models)
// (one macrotask per slot: 20-90 ms of work per model level, split so streaming never blocks a frame for long)
async function layerCleanup(P, key, level) {
  const st = (layerStats[key] ||= { dropped: [0, 0], ms: 0, maxSliceMs: 0 });
  const box = new THREE.Box3();
  for (const k of ['paint', 'trim']) {
    if (!P[k]) continue;
    P[k].computeBoundingBox();
    box.union(P[k].boundingBox);
  }
  const c = box.isEmpty()
    ? [0, 0.7, 0]
    : box.getCenter(new THREE.Vector3()).toArray();
  let n = 0;
  for (const k of Object.keys(P)) {
    if (k === 'paint') continue;
    await new Promise((r) => setTimeout(r, 0));
    const t0 = performance.now();
    try {
      n += dedupeLayers(P[k], c);
    } catch (e) {
      console.warn('[cars] layers', key, k, e);
    }
    const ms = performance.now() - t0;
    st.ms += ms;
    st.maxSliceMs = Math.max(st.maxSliceMs, ms);
  }
  st.dropped[level] = n;
}
const R3_WHEEL_DONOR = { sedan1: 'sedan5', hatch1: 'suv6' };
/** load (once) and convert a model; resolves to the model record or null */
export function loadCarModel(key) {
  if (models.has(key)) return Promise.resolve(models.get(key));
  if (pending.has(key)) return pending.get(key);
  const t0 = performance.now();
  const p = (async () => {
    const man = await (await fetch(BASE + key + '.json')).json();
    const gltf = await loader().loadAsync(BASE + key + '.glb');
    const parts = {},
      texMats = {};
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      let n = o;
      while (n && !/^(body[012]|wheel[01]|wheelR[01]|caliper0)$/.test(n.name))
        n = n.parent;
      if (!n) return;
      const slot =
        String(o.material?.name || '')
          .replace(/^S_/, '')
          .replace(/\.\d+$/, '') || 'trim';
      const g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      if (/^T_/.test(slot))
        texMats[slot] ||= texturedMaterial(o.material, man.cfg?.matte);
      (parts[n.name] ||= {})[slot] = mergeSafe([
        (parts[n.name] || {})[slot],
        g,
      ]);
    });
    const lv = [];
    for (const l of [0, 1, 2]) {
      // (r3 paint: a macrotask between levels, the paint normal rebuild is ~5-20 ms per level)
      if (R3PAINT && l < 2) await new Promise((r) => setTimeout(r, 0));
      lv.push(
        await (async () => {
          const P = parts['body' + l] || {};
          let inCab = null;
          if (R3CAR && l < 2) {
            try {
              inCab = cabinTest(P);
            } catch (e) {
              inCab = null;
            }
          }
          if (inCab && P.paint && !NO_CABSPLIT) {
            try {
              cabinPaintToTrim(P, inCab);
            } catch (e) {
              console.warn('[cars] cabin split', key, e);
            }
          }
          // (models converted with the layers baked in, manifest layersBaked, skip the load-time pass)
          if (l < 2 && !man.layersBaked) await layerCleanup(P, key, l);
          const tex = Object.keys(P)
            .filter((k) => /^T_/.test(k))
            .map((k) => ({ geo: prepTrim(P[k]), mat: texMats[k] }));
          return {
            paint: P.paint ? prepPaint(P.paint, l) : null,
            trim: P.trim ? prepTrim(P.trim, inCab) : null,
            glass: P.glass ? prepGlass(P.glass) : null,
            lamp: P.lamp ? prepLamp(P.lamp, inCab) : null,
            tex,
          };
        })(),
      );
    }
    const wheelGeo = (name) => {
      const P = parts[name];
      if (!P) return null;
      const list = Object.values(P).map((g) => prepWheel(g, false));
      return mergeSafe(list);
    };
    const cal = parts.caliper0
      ? mergeSafe(Object.values(parts.caliper0).map((g) => prepWheel(g, true)))
      : null;
    let w0 = wheelGeo('wheel0'),
      w1 = wheelGeo('wheel1');
    const wheelRaw = [w0, w1];
    if (man.cfg?.tireDonor && man.cfg.tireDonor !== key) {
      const d = await loadCarModel(man.cfg.tireDonor),
        dr = d?.man?.r;
      if (d?.wheelRaw && dr) {
        w0 = swapTire(w0, man.r, d.wheelRaw[0], dr);
        w1 = w0;
      }
    }
    let wheel = [
      mergeSafe([addCarcass(w0, man.r), cal]),
      addCarcass(w1, man.r),
    ];
    if ((man.tris?.wheel0 || 0) >= 8000) wheel[1] = wheel[0]; // knobby off-road tread: no decimated lugs at mid range
    const wDonor = man.wheelDonor || (R3CAR ? R3_WHEEL_DONOR[key] : null);
    if (wDonor && wDonor !== key) {
      // crude source wheels (8-sided): borrow a better wheel, scaled to this tire
      const d = await loadCarModel(wDonor);
      if (d?.wheel?.[0]) {
        const k = man.r / d.man.r;
        wheel = d.wheel.map((g) => g && g.clone().scale(k, k, k));
      }
    }
    const wheelR = parts.wheelR0
      ? [
          mergeSafe([addCarcass(wheelGeo('wheelR0'), man.rR || man.r), cal]),
          addCarcass(wheelGeo('wheelR1'), man.rR || man.r),
        ]
      : null;
    if (man.cfg?.whitewall)
      for (const g of [...wheel, ...(wheelR || [])])
        if (g) whitewall(g, man.r, man.tw || 0.22, man.cfg.whitewall);
    for (const L of lv)
      for (const k in L)
        if (L[k]?.isBufferGeometry) {
          L[k].computeBoundingSphere();
          L[k].computeBoundingBox();
        }
    // body side wall at door height between the axles (door decals sit on it)
    let sideX = 0;
    {
      const P = lv[1].paint || lv[0].paint,
        a = P?.getAttribute('position'),
        s_ = man.shape,
        wb = man.wb,
        r = man.r;
      if (a)
        for (let i = 0; i < a.count; i++) {
          const y = a.getY(i),
            z = a.getZ(i);
          if (
            y > s_.yb + 0.25 &&
            y < s_.belt - 0.08 &&
            Math.abs(z) < wb / 2 - r * 1.2
          )
            sideX = Math.max(sideX, Math.abs(a.getX(i)));
        }
    }
    const rec = {
      key,
      man,
      lv,
      wheel,
      wheelR,
      wheelRaw,
      sideX: sideX || man.dims.W / 2 - 0.1,
      hull: man.hull ? hullPoints(man.hull, man.shape?.belt) : null,
    };
    models.set(key, rec);
    glbStats.loaded++;
    glbStats.ms += performance.now() - t0;
    glbStats.bytes += man.bytes || 0;
    return rec;
  })()
    .catch((e) => {
      console.warn('[cars] model failed', key, e);
      glbStats.failed++;
      models.set(key, null);
      return null;
    })
    .finally(() => pending.delete(key));
  pending.set(key, p);
  return p;
}
export const isCarLoaded = (key) => !!models.get(key);
export const carModelRecord = (key) => models.get(key) || null;

// ------------------------------------------------------------------ per-car decal sheet (plate; badge/lettering left blank)
function decalSheet(look) {
  const cv = document.createElement('canvas');
  cv.width = SHEET.w;
  cv.height = SHEET.h;
  const c = cv.getContext('2d');
  const pm = plateMaterial(look.plate || { text: 'SLN 000', style: 0 });
  try {
    c.drawImage(pm.map.image, ...SHEET.plate);
  } catch (e) {
    /* no canvas */
  }
  pm.map.dispose();
  pm.dispose();
  c.fillStyle = '#ffffff';
  c.fillRect(
    SHEET.white[0] - 4,
    SHEET.white[1] - 4,
    SHEET.white[2] + 8,
    SHEET.white[3] + 8,
  );
  const tx = new THREE.CanvasTexture(cv);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.anisotropy = 4;
  // farLod.js reads the plate's average color once per plate style
  return { texture: tx, plateStyle: look.plate ? (look.plate.style ?? 0) : 0 };
}

// a US plate (30.5 x 15.2 cm) mapped onto the plate region of the per-car decal sheet
let _plateGeo = null;
function plateGeo() {
  if (_plateGeo) return _plateGeo;
  const g = new THREE.PlaneGeometry(0.305, 0.152),
    uv = g.getAttribute('uv'),
    [px, py, pw, ph] = SHEET.plate;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(
      i,
      (px + uv.getX(i) * pw) / SHEET.w,
      1 - (py + (1 - uv.getY(i)) * ph) / SHEET.h,
    );
  return (_plateGeo = g);
}
// Nov 22 (user: Florida plates on every car): rear plate height (m) for library cars whose converter found no rear plate
// mount (read off the plates_audit rear shots: the plate recess, or the bumper / tailgate center); [x, y] off center
// (+x = the car's left). null = no plate (off-road ATV, the airport baggage cart). Everything else uses the model's own
// plate faces or the manifest mount.
const REAR_PLATE_Y = {
  atv1: null,
  bagcart1: null,
  conv1: 0.42,
  coupe4: 0.58,
  coupe5: 0.45,
  hatch1: 0.45,
  hatch2: 0.75,
  humvee1: 1.1,
  police1: 0.585,
  sedan1: 0.74,
  sedan6: 0.83,
  suv1: 0.6,
  suv5: 0.83,
  truck2: 0.72,
  suv2: [0.6, 0.6], // the converter's mount is the spare tire
  truck3: 0.95,
  truck4: 0.95,
  truck5: 0.85,
  truck6: 0.6,
  truck11: 0.8,
  van1: 0.6,
  van3: 0.7,
  van4: [0.84, 0.62], // the ambulance's back doors stand open: the left door
  van7: 0.82,
};
const _plateRay = new THREE.Raycaster(),
  _plateHitMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
/**
 * Rear plate mount in the car frame: [x, y, z, normal]. The height comes from the manifest mount, the model's own plate
 * faces or REAR_PLATE_Y; z and the facing come from a ray cast at the body from behind, so the plate sits 6 mm off the
 * first surface there (some converter mounts lay inside the bumper: super3, suv3, suv12, van6, coupe3). Cached per model.
 */
function rearPlateMount(M, key, level0) {
  if (M._plateMount !== undefined) return M._plateMount;
  const man = M.man;
  let x = 0,
    y = null;
  const fixed = REAR_PLATE_Y[key];
  const lampBox = M.lv?.[0]?.lamp?.userData?.plateBox?.rear;
  if (fixed === null) return (M._plateMount = null);
  // the model's own rear plate (a plate-sized patch) is where the maker put it: it wins over the converter's guess
  // (sedan4 / sedan2: trunk plate above the bumper mount; truck10: beside the tow boom)
  const lw = lampBox ? lampBox.max.x - lampBox.min.x : 0,
    lh = lampBox ? lampBox.max.y - lampBox.min.y : 0;
  const ownPlate = lw > 0.2 && lw < 0.65 && lh > 0.07 && lh < 0.4;
  if (Array.isArray(fixed)) [x, y] = fixed;
  else if (fixed !== undefined) y = fixed;
  else if (ownPlate) {
    x = (lampBox.min.x + lampBox.max.x) / 2;
    y = (lampBox.min.y + lampBox.max.y) / 2;
  } else if (man.plates?.rear) [x, y] = man.plates.rear;
  if (y == null) return (M._plateMount = null);
  if (globalThis.__plateLegacy) {
    const PA = man.plates?.rear;
    return (M._plateMount = PA
      ? [PA[0], PA[1], PA[2] - 0.006, [0, 0, -1]]
      : null);
  }
  const hitMeshes = [];
  for (const m of level0.children)
    if (m.isMesh && !m.isInstancedMesh && m.geometry)
      hitMeshes.push(new THREE.Mesh(m.geometry, _plateHitMat));
  const back = (man.dims?.L || 5) / 2 + 2;
  _plateRay.set(new THREE.Vector3(x, y, -back), new THREE.Vector3(0, 0, 1));
  _plateRay.far = back + 1;
  const hit = _plateRay.intersectObjects(hitMeshes, false)[0];
  let z = man.plates?.rear?.[2] ?? lampBox?.min.z;
  let nrm = new THREE.Vector3(0, 0, -1);
  if (hit) {
    z = hit.point.z;
    if (hit.face) {
      const fn = hit.face.normal.clone();
      if (fn.z > 0) fn.negate();
      // keep the plate upright-ish: sloped trunk lids tilt it at most ~25 degrees, never sideways
      fn.x = 0;
      fn.normalize();
      if (fn.z < -0.9) nrm = fn;
      else nrm.set(0, Math.sign(fn.y || 1) * 0.42, -0.9).normalize();
    }
  }
  if (z == null) return (M._plateMount = null);
  const off = 0.006;
  return (M._plateMount = [
    x + nrm.x * off,
    y + nrm.y * off,
    z + nrm.z * off,
    [nrm.x, nrm.y, nrm.z],
  ]);
}
// shared contact shadow (same look as carModel2)
let _contactMat = null;
const CONTACT_GEO = new THREE.PlaneGeometry(1, 1);
function contactMat() {
  if (_contactMat) return _contactMat;
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 128;
  const c = cv.getContext('2d'),
    img = c.createImageData(64, 128);
  for (let j = 0; j < 128; j++)
    for (let i = 0; i < 64; i++) {
      const u = ((i + 0.5) / 64) * 2 - 1,
        v = ((j + 0.5) / 128) * 2 - 1,
        d = Math.pow(Math.pow(Math.abs(u), 4) + Math.pow(Math.abs(v), 4), 0.25);
      const a = Math.max(0, Math.min(1, (1 - d) / 0.42)),
        o = (j * 64 + i) * 4,
        val = Math.round(255 * a * a * (3 - 2 * a) * 0.85);
      img.data[o] = img.data[o + 1] = img.data[o + 2] = val;
      img.data[o + 3] = 255;
    }
  c.putImageData(img, 0, 0);
  _contactMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    alphaMap: new THREE.CanvasTexture(cv),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    fog: true,
  });
  return _contactMat;
}

// Nov 20: a BLEND source texture (truck5's T_0 sheet) was drawn opaque with its alpha ignored. Blended sources are now
// cutouts (alpha test 0.5, alpha to coverage under MSAA: soft edges without sorting). (truck5's white jagged fender shapes
// are not this: they are chrome parts in the lamp slot, a converter issue.) ?carlayers=0 = old.
function cutoutAlpha(src) {
  if (src.alphaTest) return src.alphaTest;
  return CAR_LAYERS && src.transparent && src.map ? 0.5 : 0;
}
// textured parts of low-poly models (box trucks, vans): the source texture, roughness / metal from the vertex alpha
// matte (cars.json cfg.matte, e.g. the military truck's CARC paint): the source metal maps read as chrome; flat paint instead
function texturedMaterial(src, matte = false) {
  const m = new THREE.MeshStandardMaterial({
    map: src.map || null,
    color: src.color?.clone?.() || new THREE.Color(1, 1, 1),
    normalMap: src.normalMap || null,
    roughness: 1,
    metalness: 1,
    envMapIntensity: 1.1,
    vertexColors: false,
    side: src.side ?? THREE.FrontSide,
    alphaTest: cutoutAlpha(src),
    alphaToCoverage: cutoutAlpha(src) > 0 && CAR_LAYERS,
    transparent: false,
  });
  if (m.map) {
    m.map.anisotropy = 4;
    m.map.colorSpace = THREE.SRGBColorSpace;
  }
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 aRM;\nvarying vec2 vRM;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vRM = aRM;',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRM;')
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\n  roughnessFactor = clamp(vRM.x, 0.3, 0.85);',
      )
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\n  metalnessFactor = vRM.y * step(0.3, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));' +
          (matte
            ? '\n  metalnessFactor = min(metalnessFactor, 0.12); roughnessFactor = max(roughnessFactor, 0.72);'
            : ''),
      );
  };
  m.customProgramCacheKey = () => (matte ? 'ps-cartex-v2m' : 'ps-cartex-v2');
  return m;
}
// ------------------------------------------------------------------ taxi: roof sign (lit at night) + door lettering
let _taxi = null;
function taxiAssets() {
  if (_taxi) return _taxi;
  const cv = (w, h, f) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    f(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const sign = cv(256, 64, (c) => {
    c.fillStyle = '#f7f2e4';
    c.fillRect(0, 0, 256, 64);
    c.fillStyle = '#121212';
    c.font = 'bold 30px "Arial Black", Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('TAXI', 128, 34);
    c.fillStyle = '#121212';
    for (let i = 0; i < 16; i++) c.fillRect(i * 16 + (i % 2) * 0, 0, 8, 6);
  });
  const door = cv(512, 128, (c) => {
    c.clearRect(0, 0, 512, 128);
    for (let i = 0; i < 32; i++)
      for (let j = 0; j < 2; j++) {
        c.fillStyle = (i + j) % 2 ? '#111' : 'rgba(0,0,0,0)';
        c.fillRect(i * 16, 96 + j * 14, 16, 14);
      }
    c.fillStyle = '#111';
    c.font = 'bold 46px "Arial Black", Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText('SOUTHLINE CAB', 256, 64);
    c.font = 'bold 18px Arial, sans-serif';
    c.fillText('305-555-0199', 256, 88);
  });
  const signMat = new THREE.MeshStandardMaterial({
    map: sign,
    emissiveMap: sign,
    emissive: new THREE.Color(0xfff0c0),
    emissiveIntensity: 0.4,
    roughness: 0.4,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    map: door,
    transparent: true,
    roughness: 0.35,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    depthWrite: false,
  });
  return (_taxi = {
    signMat,
    doorMat,
    signGeo: new THREE.BoxGeometry(0.86, 0.26, 0.3),
  });
}
function addTaxi(levels, t, M, lightMats) {
  const A = taxiAssets();
  const roofZ = (t.zB + t.zC) / 2,
    sign = new THREE.Mesh(A.signGeo, A.signMat);
  sign.position.set(0, t.roofY + 0.12, roofZ);
  sign.rotation.y = Math.PI / 2;
  const sign2 = sign.clone();
  levels[0].add(sign);
  levels[1].add(sign2);
  sign.onBeforeRender = () => {
    A.signMat.emissiveIntensity = Math.max(
      0.35,
      lightMats.sign?.emissiveIntensity ?? 0.4,
    );
  };
  const ln = Math.min(t.wb - 2 * (t.r + 0.2), 2.4),
    h = ln / 4.2,
    y = Math.min(
      t.belt - h / 2 - 0.08,
      t.yb + 0.25 + h / 2 + (t.belt - t.yb) * 0.25,
    );
  for (const sd of [1, -1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(ln, h), A.doorMat);
    p.rotation.y = (sd * Math.PI) / 2;
    p.position.set(sd * (M.sideX + 0.012), y, 0);
    p.renderOrder = 3;
    levels[0].add(p);
    levels[1].add(p.clone());
  }
}
// ------------------------------------------------------------------ ambulance / fire engine: side lettering (Southline)
const _svc = {};
function serviceMat(kind) {
  if (_svc[kind]) return _svc[kind];
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 1024, 256);
  if (kind === 'ambulance') {
    g.fillStyle = '#c8141c';
    g.fillRect(0, 196, 1024, 26);
    g.fillStyle = '#1a3f8f';
    g.fillRect(0, 226, 1024, 10);
    g.fillStyle = '#c8141c';
    g.font = 'bold 118px "Arial Black", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('AMBULANCE', 512, 92);
    g.fillStyle = '#1a3f8f';
    g.font = 'bold 38px Arial, sans-serif';
    g.fillText('SOUTHLINE FIRE RESCUE  ·  EMS', 512, 168);
  } else {
    g.fillStyle = '#f2d14b';
    g.fillRect(0, 200, 1024, 20);
    g.fillStyle = '#f7f2e0';
    g.font = 'bold 74px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('SOUTHLINE FIRE RESCUE', 512, 110);
  }
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.anisotropy = 4;
  return (_svc[kind] = new THREE.MeshStandardMaterial({
    map: tx,
    transparent: true,
    roughness: 0.4,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    depthWrite: false,
  }));
}
function addServiceLivery(levels, t, M) {
  const sh = M.man.shape,
    half =
      Math.max(M.sideX, (sh.bodyW || t.W) / 2, M.man.dims.W / 2 - 0.2) + 0.015;
  const rear = sh.rear ?? -t.L / 2,
    ln = Math.abs(rear) * 1.25,
    h = ln / 4;
  const y =
      t.livery === 'ambulance'
        ? t.belt + (t.roofY - t.belt) * 0.45
        : t.yb + (t.belt - t.yb) * 0.75,
    z = rear * 0.45;
  for (const sd of [1, -1]) {
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(ln, h),
      serviceMat(t.livery),
    );
    p.rotation.y = (sd * Math.PI) / 2;
    p.position.set(sd * half, y, z);
    p.renderOrder = 3;
    levels[0].add(p);
    levels[1].add(p.clone());
  }
}
// one wheel material for every library car (the rims keep their own baked colors; aTint = 0 everywhere)
let _wmat = null;
const wheelMaterial = () =>
  (_wmat ||= Object.assign(wheelMat(0xffffff, 'alloy'), { name: 'car-wheel' }));

// wheel instances: N visual wheels follow the four physics wheel nodes (extra axles hang off the rear nodes)
const _m = new THREE.Matrix4(),
  _inv = new THREE.Matrix4(),
  _flip = new THREE.Matrix4().makeRotationY(Math.PI);
function wheelInstances(geo, n, L) {
  const im = new THREE.InstancedMesh(geo, wheelMaterial(), n);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.instanceColor = new THREE.InstancedBufferAttribute(
    new Float32Array(n * 3),
    3,
  );
  im.instanceColor.setUsage(THREE.DynamicDrawUsage);
  im.castShadow = true;
  im.frustumCulled = true;
  im.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.4, 0), L / 2 + 1);
  return im;
}
function syncWheels(im, vis, maxY, mud = 0) {
  _inv.copy(im.matrixWorld).invert();
  for (let i = 0; i < vis.length; i++) {
    const w = vis[i];
    w.node.updateWorldMatrix(true, false);
    _m.multiplyMatrices(_inv, w.node.matrixWorld);
    // fender cap, but the drawn tire never sinks more than 3 cm under the physics contact (r2-physics: on the heavy offroad
    // class the suspension compresses past the arch gap under load and the capped tire read 10-15 cm into the road)
    if (maxY != null && _m.elements[13] > maxY)
      _m.elements[13] = Math.max(maxY, _m.elements[13] - 0.03);
    if (w.side < 0) _m.multiply(_flip);
    im.setMatrixAt(i, _m);
    im.instanceColor.setX(i, (w.side < 0 ? -1 : 1) * w.spin.rotation.x);
    im.instanceColor.setY(i, mud);
  }
  im.instanceMatrix.needsUpdate = true;
  im.instanceColor.needsUpdate = true;
}

/**
 * buildGlbCar(key, look, spec, info) -> car (INTERNALS.md section A).  The model must be loaded (isCarLoaded).
 * look: catalog.rollLook output (color, finish, wear, twoTone, tint, plate...).  spec: CAR_TYPES[key].
 */
export function buildGlbCar(key, look, t, info) {
  const M = models.get(key);
  if (!M) return null;
  const man = M.man;
  const root = new THREE.Group(),
    shell = new THREE.Group();
  root.add(shell);
  const wear = { dirt: 0, rust: 0, fade: 0, seed: 0, ...(look.wear || {}) };
  const shape = {
    dirtTop: t.belt + 0.05,
    halfL: t.L / 2,
    halfWb: t.wb / 2,
    r: t.r,
  };
  const finish =
    look.finish ||
    (t.classic ? 'solid' : t.taxi || t.heavy ? 'gloss' : 'metallic');
  const tt =
    look.twoTone && look.twoTone.y != null
      ? {
          color: look.twoTone.color,
          y: t.yb + (t.belt - t.yb) * look.twoTone.y,
        }
      : null;
  const roofColor =
    t.livery === 'police' ? 0xf2f2f2 : (look.twoTone?.roof ?? null);
  // Nov 21 (lead: a teal band across sedan10's trunk lid): the roof color started 7 cm over the belt, below the deck lid of
  // high-tail sedans; it now covers the roof and the upper pillars only (the top 33 cm of the car)
  const roofToneY = Math.max(
    t.belt + 0.07,
    (man.shape?.roofY ?? t.roofY) - 0.33,
  );
  const roofTone =
    roofColor != null ? { color: roofColor, y: roofToneY } : null;
  // racing stripe (Nico's pickup, mock-up): one paint-shader box over the hood (windshield base -> where the hood drops to the
  // grille) and one over the cab roof.  Paint faces only: glass, lamps, grille and trim are other slots and never get it.
  const st = look.stripe;
  let patch = null;
  if (st) {
    const S = { ...(man.stripe || {}), ...st },
      front = man.shape?.front ?? t.L / 2;
    const hz0 = S.hood?.[0] ?? t.zA - 0.2,
      hz1 = S.hood?.[1] ?? front - 0.3,
      hy0 = S.hoodY ?? t.noseY - 0.1;
    // hood: from just under the windshield base to where the hood bends down to the grille
    patch = {
      min: [-st.w / 2, hy0, hz0],
      max: [st.w / 2, t.roofY + 0.3, hz1],
      color: st.color ?? 0x0c0d0f,
      strength: 1,
      satin: st.satin ?? true,
    };
    if (st.roofW)
      ((patch.min2 = [
        -st.roofW / 2,
        S.roofY ?? t.roofY - 0.2,
        S.roof?.[0] ?? t.zC - 0.1,
      ]),
        (patch.max2 = [
          st.roofW / 2,
          t.roofY + 0.3,
          S.roof?.[1] ?? t.zB + 0.3,
        ]));
    if (st.line) patch.line = st.line; // { color, w }: lighter pinstripe edge around the stripe panels
    // side band (Nico's yellow truck, mock-up docs/v2/plan/nico_car): the second box is a flank stripe instead of the roof
    // half: full width in x (both flanks), a y band above the wheel arches and under the hood line, nose to tail
    if (st.side) {
      const sd = st.side;
      patch.min2 = [
        -t.Wm,
        sd.y[0],
        sd.z?.[0] ?? (man.shape?.rear ?? -t.L / 2) + 0.12,
      ];
      patch.max2 = [t.Wm, sd.y[1], sd.z?.[1] ?? front - 0.22];
    }
  }
  // molded black fender flares drawn by the paint shader (manifest .flares, radii in wheel radii): a clean arc, no sawtooth
  let flare = null;
  if (man.flares && man.wheels?.length) {
    const zs = man.wheels.map((w) => w.pos[2]),
      r = man.r || t.r;
    flare = {
      rIn: man.flares.rIn * r,
      rOut: man.flares.rOut * r,
      xMin: man.flares.xMin ?? 0.8,
      zF: Math.max(...zs),
      zR: Math.min(...zs),
      y: man.wheels[0].pos[1],
    };
  }
  const paintOpts = {
    color: look.color,
    finish,
    wear,
    shape,
    twoTone: tt,
    patch,
    roofTone,
    flare,
  };
  const paint = carPaint(paintOpts);
  paint.name = 'car-paint';
  // an old, sun-baked parked car (look.old, e.g. Nico's classic): flat milky chrome, chalky rubber, dusty hazy glass
  const glass = look.old
    ? glassMaterial(0, { dusty: true })
    : glassMaterial(look.tint ?? 1);
  glass.name ||= 'car-glass';
  const trim = trimMaterial({ worn: !!look.old });
  trim.name ||= 'car-trim';
  const sheet = decalSheet(look);
  const lamps = lampMaterial(sheet, {
    ambulance: t.police === 'ambulance',
    fire: t.police === 'fire',
    busSign: false,
  });
  const lightMats = lamps.lightMats;
  const big = t.heavy ? 2.2 : 1;
  const lod = new THREE.LOD(),
    levels = [],
    slots = { paint: [], glass: [], roof: [] },
    sets = [];
  const ownGeos = []; // per-car geometry copies (look.interior)
  let paint0 = null;
  // physics wheel nodes FL FR RL RR (+X = left), positioned by vehicles.js every frame (steer.position.y = -suspension)
  const susp = t.susp || [0.36, 34],
    restY = -(susp[0] - 9.81 / (4 * susp[1]));
  const wheels = [];
  const W4 = man.wheels;
  [
    [1, true, 0],
    [-1, true, 1],
    [1, false, 2],
    [-1, false, 3],
  ].forEach(([side, front, i]) => {
    const steer = new THREE.Group(),
      spin = new THREE.Group();
    steer.add(spin);
    const p = W4[i].pos;
    const x = side * Math.abs(p[0]),
      z = front ? t.wb / 2 : -t.wb / 2;
    steer.position.set(x, restY, z);
    root.add(steer);
    wheels.push({
      steer,
      spin,
      side,
      front,
      detail: [],
      lo: null,
      tireMesh: null,
      flatGeo: null,
      tireGeo: null,
      x,
      z,
      r: t.r,
    });
  });
  // visual wheel list (extra axles: children of the nearest rear node, same spin)
  const vis = wheels
    .map((w, i) => {
      const n = new THREE.Object3D();
      n.position.z = W4[i].pos[2] - w.z;
      w.steer.add(n);
      return {
        node: n,
        spin: w.spin,
        side: w.side,
        front: w.front,
        virtual: !!W4[i].virtual,
      };
    })
    .filter((v) => !v.virtual);
  const visR = [];
  for (const e of man.extraWheels || []) {
    const zg = e.pos[2];
    const host = wheels[e.side > 0 ? 2 : 3];
    const n = new THREE.Object3D();
    n.position.set(e.side * Math.abs(e.pos[0]) - host.x, 0, zg - host.z);
    host.steer.add(n);
    (M.wheelR ? visR : vis).push({
      node: n,
      spin: host.spin,
      side: e.side,
      front: false,
    });
  }
  const front = vis.filter((w) => w.front),
    rear = vis.filter((w) => !w.front);
  for (const level of [0, 1, 2]) {
    const G = M.lv[level],
      g = new THREE.Group();
    if (G.paint) {
      const m = new THREE.Mesh(G.paint, paint);
      m.castShadow = level < 2;
      m.receiveShadow = level < 2;
      g.add(m);
      slots.paint.push(m);
      if (level === 0) paint0 = m;
    }
    if (G.trim) {
      const m = new THREE.Mesh(
        level < 2 && look.interior != null
          ? interiorGeo(G.trim, look.interior, ownGeos)
          : G.trim,
        trim,
      );
      m.castShadow = level < 2;
      m.receiveShadow = level < 2;
      g.add(m);
    }
    if (G.glass) {
      const m = new THREE.Mesh(G.glass, glass);
      m.renderOrder = 2;
      g.add(m);
      slots.glass.push(m);
    }
    if (G.lamp) {
      const m = new THREE.Mesh(G.lamp, lamps.material);
      g.add(m);
    }
    for (const T of G.tex || []) {
      const m = new THREE.Mesh(T.geo, T.mat);
      m.castShadow = level < 2;
      m.receiveShadow = level < 2;
      g.add(m);
    }
    if (level < 2) {
      if (M.wheelR) {
        const a = wheelInstances(M.wheel[level], front.length, t.L),
          b = wheelInstances(M.wheelR[level], rear.length + visR.length, t.L);
        g.add(a, b);
        sets.push([a, front], [b, rear.concat(visR)]);
      } else {
        const a = wheelInstances(M.wheel[level], vis.length, t.L);
        g.add(a);
        sets.push([a, vis]);
      }
    }
    levels.push(g);
  }
  lod.addLevel(levels[0], 0);
  lod.addLevel(levels[1], 28 * big, 0.12); // LOD0 (~80k) only close up; LOD1 (20k, per-slot) beyond
  // no LOD2 in the chain: the 5k collapse still tore some models (van6 at 100-150 m in the d1 sheet = the user's distance
  // splotches); the clean 20k per-slot LOD1 holds out to the culling distance (levels[2] stays built for code that walks levels)
  shell.add(lod);
  // rear license plate on the measured plate mount (Florida needs no front plate; the front recess stays a dark bracket)
  let plateMat = null;
  const PA = rearPlateMount(M, key, levels[0]);
  if (PA) {
    plateMat = new THREE.MeshStandardMaterial({
      map: sheet.texture,
      roughness: 0.45,
      metalness: 0.2,
      name: 'car-plate',
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      // the plate lamp (lights/carLights.js drives lightMats.plate: on with the headlights) lights the plate itself
      emissive: 0xfff4e0,
      emissiveMap: sheet.texture,
      emissiveIntensity: 0,
    });
    const g = plateGeo(),
      pm0 = new THREE.Mesh(g, plateMat);
    pm0.position.set(PA[0], PA[1], PA[2]);
    pm0.lookAt(PA[0] + PA[3][0], PA[1] + PA[3][1], PA[2] + PA[3][2]);
    pm0.onBeforeRender = () => {
      plateMat.emissiveIntensity = lightMats.plate?.emissiveIntensity || 0;
    };
    levels[0].add(pm0);
    const pm1 = pm0.clone();
    pm1.onBeforeRender = pm0.onBeforeRender;
    levels[1].add(pm1);
  }
  // children of LOD1 so far: the slot meshes, wheel sets and plate (the far mesh stands in for them); anything added later
  // (taxi sign, service lettering, livery decals from service/livery.js) is mirrored onto the far level
  const lod1Base = new Set(levels[1].children);
  if (t.taxi) addTaxi(levels, t, M, lightMats);
  if (t.livery === 'ambulance' || t.livery === 'fire')
    addServiceLivery(levels, t, M);
  const far = buildFarLevel(
    M,
    paintOpts,
    paint,
    lamps,
    glass,
    sheet,
    levels[1],
    lod1Base,
  );
  if (far) lod.addLevel(far.level, FAR_LOD_M * big, 0.1);
  // perf (Nov 21, Everglades frame time): the far mesh was drawn at any range: a glades river view drew 26 car meshes
  // 6.3-6.5 km away (0.6 M triangles, one of 229k). Past CAR_CULL_M a car is ~3 px: nothing is drawn (an empty level).
  const cullLvl = new THREE.Object3D();
  cullLvl.name = 'car-culled';
  if (far && CAR_CULL_M) lod.addLevel(cullLvl, CAR_CULL_M * big, 0.05);
  const contact = new THREE.Mesh(CONTACT_GEO, contactMat());
  contact.scale.set(t.W + 0.25, t.L + 0.35, 1);
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.025;
  contact.renderOrder = 1;
  contact.userData.contactShadow = true;
  shell.add(contact);
  const mud = Math.min(
    0.9,
    (look.wear?.dirt ?? 0) * 1.6 + (look.wear?.rust ?? 0) * 0.3,
  ); // per-car tire dust / mud
  // visual wheel cap under the fender: r + arch gap + 1.5 cm (Rapier ray-cast); car.wheelCapExtra lets another suspension
  // (r2-physics carphys 2: + 4.5 cm, the tire tucks into the well liner at full bump) raise it
  const capBase = t.r + (t.archGap ?? Math.max(0.04, man.archGap ?? 0.06));
  const lodUpdate = lod.update.bind(lod);
  lod.update = (camera) => {
    lodUpdate(camera);
    if (far?.level.visible && globalThis.__noFarLod) {
      far.level.visible = false;
      levels[1].visible = true;
    }
    const maxY = capBase + (car.wheelCapExtra ?? 0.015);
    const farVis = !!far && far.level.visible;
    // culled counts as far for vehicles.js (no per-frame wheel / driver work)
    const isFar = farVis || (!!cullLvl.parent && cullLvl.visible);
    if (farVis !== car.__farVis) {
      car.__farVis = farVis;
      if (farVis) far.enter(vis[0]?.node, maxY);
    }
    car.isFar = isFar;
    if (farVis) far.mat.sync();
    else if (isFar) {
      /* culled: nothing to sync */
    } else
      for (const [im, list] of sets)
        if (im.parent.visible) syncWheels(im, list, maxY, mud);
    lamps.sync();
  };
  lamps.sync();
  const steeringWheel = new THREE.Group();
  levels[0].add(steeringWheel);
  const seatZ = t.zA - (t.coupe ? 1.05 : 1.15);
  const car = {
    steerMax: t.steerMax ?? 0.6,
    root,
    shell,
    wheels,
    lightMats,
    spec: t,
    paint,
    paintMats: [paint],
    parts: { paint: paint0, roof: null },
    slots,
    deformable: paint0 ? [paint0] : [],
    steeringWheel,
    wipers: [],
    info,
    lod,
    isFar: false, // drawn by the far LOD (one merged mesh): vehicles.js skips per-frame wheel / driver work
    kit: 'base',
    look,
    glb: true,
    hull: M.hull,
    plate: { text: look.plate?.text || '' },
    _res: null,
    anchors: null,
    wheelSets: sets.map((s) => s[0]),
    // hip points (H-point) per seat, driver first; measured per model (man.seats), the old spec estimate only as a fallback
    seats: man.seats?.length
      ? man.seats.map((q) => ({
          x: q.hip[0],
          y: q.hip[1],
          z: q.hip[2],
          yaw: q.yaw || 0,
          id: q.id,
        }))
      : [
          { x: 0.38, y: t.belt - 0.25, z: seatZ },
          { x: -0.38, y: t.belt - 0.25, z: seatZ },
          ...(t.coupe
            ? []
            : [
                { x: 0.38, y: t.belt - 0.25, z: seatZ - 0.95 },
                { x: -0.38, y: t.belt - 0.25, z: seatZ - 0.95 },
              ]),
        ],
    seatAnchors: man.seats || null,
    steerWheel: man.wheel || null,
    dispose() {
      paint.dispose();
      lamps.material.dispose();
      sheet.texture.dispose();
      plateMat?.dispose();
      for (const [im] of sets) im.dispose();
      if (paint0?.userData.ownGeo) paint0.geometry.dispose();
      for (const g of ownGeos) g.dispose();
      far?.mat.material.dispose();
    },
  };
  return car;
}

/**
 * The far LOD level of one car (farLod.js): one merged mesh with the car's far material, plus copies of LOD1's own-material
 * extras (textured slots, taxi sign, liveries).  -> { level, mat, enter(wheelNode, maxY) } or null (model without paint).
 */
function buildFarLevel(
  M,
  paintOpts,
  paint,
  lamps,
  glass,
  sheet,
  lod1,
  lod1Base,
) {
  let built;
  try {
    built =
      M.far === undefined ? (M.far = buildFarGeometry(M, plateGeo())) : M.far;
  } catch (e) {
    console.warn('[cars] far LOD', M.key, e);
    built = M.far = null;
  }
  if (!built) return null;
  const level = new THREE.Group();
  level.name = 'car-far';
  const mat = farMaterial(paintOpts, paint, lamps, glass, sheet, SHEET.plate);
  const mesh = new THREE.Mesh(built.geo, mat.material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  level.add(mesh);
  // textured slots (T_*) keep their own material: rare, one extra draw each
  for (const T of M.lv[1].tex || []) {
    const m = new THREE.Mesh(T.geo, T.mat);
    m.castShadow = true;
    level.add(m);
  }
  const extras = [];
  let mirrored = -1;
  const mirrorExtras = () => {
    if (lod1.children.length === mirrored) return;
    mirrored = lod1.children.length;
    for (const o of extras) level.remove(o);
    extras.length = 0;
    for (const o of lod1.children) {
      if (lod1Base.has(o)) continue;
      const c = o.clone();
      extras.push(c);
      level.add(c);
    }
  };
  const _inv = new THREE.Matrix4();
  const _w = new THREE.Vector3();
  // on every switch to far: mirror new LOD1 extras and lift the baked wheels to this car's wheel height (ride, fender cap)
  const enter = (wheelNode, maxY) => {
    mirrorExtras();
    if (!wheelNode) return;
    wheelNode.updateWorldMatrix(true, false);
    level.updateWorldMatrix(true, false);
    _inv.copy(level.matrixWorld).invert();
    _w.setFromMatrixPosition(wheelNode.matrixWorld).applyMatrix4(_inv);
    const y = maxY != null && _w.y > maxY ? Math.max(maxY, _w.y - 0.03) : _w.y;
    mat.uniforms.uWheelY.value = y - built.wheelY;
  };
  return { level, mat, enter };
}

let _canvas = null;
/** a static library prop (car under a cover): LOD group of trim meshes, ground at y = 0, faces +Z */
export function buildStaticCar(key) {
  const M = models.get(key);
  if (!M) return null;
  // a car under a cover: faded gray-tan canvas (matte, albedo ~0.27), not the model's black cover (a black hole at distance)
  const lod = new THREE.LOD(),
    trim =
      key === 'covered1'
        ? (_canvas ||= new THREE.MeshStandardMaterial({
            color: 0x8f877a,
            roughness: 0.95,
            metalness: 0,
            name: 'car-cover-canvas',
          }))
        : trimMaterial();
  M.lv.forEach((L, i) => {
    const g = new THREE.Group();
    if (L.trim) {
      const m = new THREE.Mesh(L.trim, trim);
      m.castShadow = i < 2;
      m.receiveShadow = i === 0;
      g.add(m);
    }
    lod.addLevel(g, [0, 30, 90][i], 0.12);
  });
  const root = new THREE.Group();
  root.add(lod);
  const contact = new THREE.Mesh(CONTACT_GEO, contactMat());
  contact.scale.set(M.man.dims.W + 0.4, M.man.dims.L + 0.5, 1);
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.02;
  contact.renderOrder = 1;
  root.add(contact);
  root.userData.dims = M.man.dims;
  return root;
}
