// A real 3D sneaker for the shoe store (racks, wall, preview) and the shoe shelf at home. No shoe model exists in the
// user's library (Models/catalog.csv: no shoes), so it is built here once and shared: a lofted upper over a foot-shaped
// outline with the ankle opening cut out, a cupsole with a toe spring, a heel tab, laces across the tongue and a side
// stripe (an original wave, no real brand). Right shoe, heel -> toe along +x, 0.27 m long, sole on y = 0.
import * as THREE from 'three';

const LEN = 0.27;
const X0 = -0.13; // heel
const X1 = X0 + LEN; // toe
const N = 28; // stations heel -> toe
const M = 18; // points around a section (sole edge -> over the top -> sole edge)

// half width of the foot outline at t (0 heel .. 1 toe): narrow heel, wide ball of the foot, round toe
function halfW(t) {
  const heel = Math.sqrt(Math.max(0, Math.min(1, t / 0.12)));
  const toe = Math.sqrt(Math.max(0, Math.min(1, (1 - t) / 0.16)));
  const body = 0.034 + 0.012 * Math.sin(Math.PI * Math.min(1, t / 0.75));
  return body * heel * toe + 0.0015;
}
// upper height at t: heel counter, dip at the collar, tongue, laces sloping down to a low toe box
function height(t) {
  if (t < 0.08) return 0.072;
  if (t < 0.3) return 0.072 + (0.064 - 0.072) * ((t - 0.08) / 0.22);
  if (t < 0.42) return 0.064 + (0.088 - 0.064) * ((t - 0.3) / 0.12);
  if (t < 0.8) return 0.088 - (0.088 - 0.05) * ((t - 0.42) / 0.38);
  return 0.05 - 0.018 * ((t - 0.8) / 0.2);
}
const toeSpring = (t) => (t > 0.82 ? ((t - 0.82) / 0.18) ** 2 * 0.012 : 0);
const SOLE_H = 0.026;
// the ankle opening: top of the sections between the heel counter and the tongue
const opening = (t, a) =>
  t > 0.06 &&
  t < 0.36 &&
  Math.abs(a - Math.PI / 2) <
    0.95 * Math.sin(Math.PI * ((t - 0.06) / 0.3)) ** 0.6;

let cache = null;
export function sneakerGeometries() {
  if (cache) return cache;
  // ---- upper (loft)
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const x = X0 + LEN * t;
    const w = halfW(t) * 1.04;
    const h = height(t);
    const y0 = SOLE_H * 0.8 + toeSpring(t);
    for (let j = 0; j <= M; j++) {
      const a = (j / M) * Math.PI;
      // squarer than an ellipse: shoes have walls, not a tube
      const c = Math.cos(a);
      const s = Math.sin(a);
      const z = Math.sign(c) * Math.abs(c) ** 0.7 * w;
      const y = y0 + Math.abs(s) ** 0.6 * (h - SOLE_H * 0.8);
      pos.push(x, y, z);
      uv.push(t, j / M);
    }
  }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < M; j++) {
      const t = (i + 0.5) / N;
      const a = ((j + 0.5) / M) * Math.PI;
      if (opening(t, a)) continue;
      const k = i * (M + 1) + j;
      idx.push(k, k + M + 1, k + 1, k + 1, k + M + 1, k + M + 2);
    }
  const upper = new THREE.BufferGeometry();
  upper.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  upper.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  upper.setIndex(idx);
  upper.computeVertexNormals();
  // ---- sole: the outline extruded, toe spring bent in
  const sh = new THREE.Shape();
  const ring = [];
  for (let i = 0; i <= N; i++)
    ring.push([X0 + LEN * (i / N), halfW(i / N) * 1.1]);
  sh.moveTo(ring[0][0], -ring[0][1]);
  for (const [x, w] of ring) sh.lineTo(x, -w);
  for (let i = ring.length - 1; i >= 0; i--) sh.lineTo(ring[i][0], ring[i][1]);
  const sole = new THREE.ExtrudeGeometry(sh, {
    depth: SOLE_H,
    bevelEnabled: true,
    bevelSize: 0.003,
    bevelThickness: 0.003,
    bevelSegments: 2,
    curveSegments: 6,
  });
  // shape is in x / y: lay it flat (y -> z), extrude up
  sole.rotateX(Math.PI / 2);
  sole.translate(0, SOLE_H, 0);
  const sp = sole.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const t = (sp.getX(i) - X0) / LEN;
    sp.setY(i, sp.getY(i) + toeSpring(Math.max(0, Math.min(1, t))));
  }
  sole.computeVertexNormals();
  // ---- accents: heel tab, five laces, a wave stripe on both sides
  const parts = [];
  const tab = new THREE.BoxGeometry(0.012, 0.03, 0.022);
  tab.translate(X0 - 0.002, 0.082, 0);
  parts.push(tab);
  for (let k = 0; k < 5; k++) {
    const t = 0.42 + k * 0.065;
    const x = X0 + LEN * t;
    const lace = new THREE.BoxGeometry(0.008, 0.004, halfW(t) * 1.1);
    lace.translate(x, height(t) + 0.002, 0);
    parts.push(lace);
  }
  for (const side of [-1, 1]) {
    const pts = [];
    for (let k = 0; k <= 16; k++) {
      const t = 0.2 + (k / 16) * 0.55;
      const x = X0 + LEN * t;
      const y = SOLE_H + 0.012 + 0.018 * Math.sin((k / 16) * Math.PI * 1.5);
      pts.push(new THREE.Vector3(x, y, side * (halfW(t) * 1.04 + 0.0012)));
    }
    parts.push(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0035, 4),
    );
  }
  const accent = mergeGeos(parts);
  cache = { upper, sole, accent };
  return cache;
}
function mergeGeos(list) {
  const pos = [];
  const nor = [];
  const idx = [];
  let base = 0;
  for (const g0 of list) {
    const g = g0.index ? g0 : g0;
    g.computeVertexNormals();
    const p = g.attributes.position;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
    }
    if (g.index)
      for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base);
    else for (let i = 0; i < p.count; i++) idx.push(i + base);
    base += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}

// a standalone pair for previews and the home shelf: colors { upper, sole, accent } as hex numbers
export function sneakerPair(c = {}) {
  const G = sneakerGeometries();
  const up = new THREE.MeshPhysicalMaterial({
    color: c.upper ?? 0xf0eee8,
    roughness: c.leather ? 0.42 : 0.7,
    sheen: c.leather ? 0 : 0.4,
    sheenRoughness: 0.6,
    clearcoat: c.leather ? 0.25 : 0,
    side: THREE.DoubleSide,
  });
  const so = new THREE.MeshStandardMaterial({
    color: c.sole ?? 0xf2f0ea,
    roughness: 0.55,
  });
  const ac = new THREE.MeshStandardMaterial({
    color: c.accent ?? 0x1b1c20,
    roughness: 0.5,
  });
  const pair = new THREE.Group();
  for (const s of [-1, 1]) {
    const one = new THREE.Group();
    one.add(
      new THREE.Mesh(G.upper, up),
      new THREE.Mesh(G.sole, so),
      new THREE.Mesh(G.accent, ac),
    );
    // left shoe = the right one mirrored
    one.scale.z = s;
    one.position.z = s * 0.06;
    one.rotation.y = s * 0.06;
    pair.add(one);
  }
  pair.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return pair;
}
