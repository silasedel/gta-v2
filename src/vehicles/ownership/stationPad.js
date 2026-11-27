// The forecourt under a pump canopy (stations.js): a poured concrete pad over the canopy and its lanes, out to the road,
// with 15 cm curbs on the sides and back, a wide driveway cut where it meets the street, saw-cut joints, oil stains
// under the pump bays and tire grime along the lanes. Built in the canopy's frame (+Z toward the street).
//   buildPad({ halfW, back, front, cutHalf, bays: [{ x, z }], lanes: [x] }) -> Group in the canopy frame
import * as THREE from 'three';
import { surfaceTextures } from '../../world/interiors/kit/surfaces.js';

const PAD_Y = 0.06; // slab top above the grade it sits on
const CURB_H = 0.15;
const CURB_W = 0.3;

let concreteMat = null;
function concrete(w, d) {
  if (!concreteMat) {
    const t = surfaceTextures('concrete', { c: [170, 167, 160], wear: 0.5 });
    for (const m of [t.map, t.normalMap, t.roughnessMap]) {
      if (!m) continue;
      m.wrapS = THREE.RepeatWrapping;
      m.wrapT = THREE.RepeatWrapping;
    }
    concreteMat = new THREE.MeshStandardMaterial({
      map: t.map,
      normalMap: t.normalMap,
      roughnessMap: t.roughnessMap,
      roughness: 0.95,
      metalness: 0,
    });
    concreteMat.normalScale.setScalar(0.5);
    concreteMat.userData.meters = t.m || 3;
  }
  const m = concreteMat.clone();
  for (const k of ['map', 'normalMap', 'roughnessMap']) {
    if (!m[k]) continue;
    m[k] = m[k].clone();
    m[k].needsUpdate = true;
    m[k].repeat.set(
      w / concreteMat.userData.meters,
      d / concreteMat.userData.meters,
    );
  }
  return m;
}

// Joints, oil and tire grime painted once onto a transparent overlay that lies on the slab.
function grimeTexture(o) {
  const W = o.halfW * 2;
  const D = o.front - o.back;
  const ppm = 24; // pixels per meter
  const c = document.createElement('canvas');
  c.width = Math.min(2048, Math.round(W * ppm));
  c.height = Math.min(2048, Math.round(D * ppm));
  const g = c.getContext('2d');
  const sx = c.width / W;
  const sz = c.height / D;
  const px = (x) => (x + o.halfW) * sx;
  const pz = (z) => (o.front - z) * sz; // canvas top = street side
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // saw-cut control joints every 4.5 m
  g.strokeStyle = 'rgba(40,38,36,0.55)';
  g.lineWidth = 2;
  for (let x = -o.halfW + 4.5; x < o.halfW; x += 4.5) {
    g.beginPath();
    g.moveTo(px(x), 0);
    g.lineTo(px(x), c.height);
    g.stroke();
  }
  for (let z = o.back + 4.5; z < o.front; z += 4.5) {
    g.beginPath();
    g.moveTo(0, pz(z));
    g.lineTo(c.width, pz(z));
    g.stroke();
  }
  // tire grime: soft dark bands along each lane, heavier toward the street where cars turn in
  for (const lx of o.lanes) {
    for (const off of [-0.8, 0.8]) {
      const grad = g.createLinearGradient(0, 0, 0, c.height);
      grad.addColorStop(0, 'rgba(25,22,20,0.30)');
      grad.addColorStop(1, 'rgba(25,22,20,0.10)');
      g.fillStyle = grad;
      g.fillRect(px(lx + off) - 0.25 * sx, 0, 0.5 * sx, c.height);
    }
  }
  // oil stains: blotches under the engine of a car standing at each pump bay
  for (const b of o.bays) {
    for (let i = 0; i < 9; i++) {
      const x = px(b.x + (rnd() - 0.5) * 1.6);
      const z = pz(b.z + (rnd() - 0.5) * 2.4);
      const r = (0.25 + rnd() * 0.6) * sx;
      const rg = g.createRadialGradient(x, z, 0, x, z, r);
      rg.addColorStop(0, `rgba(18,16,14,${0.35 + rnd() * 0.25})`);
      rg.addColorStop(1, 'rgba(18,16,14,0)');
      g.fillStyle = rg;
      g.beginPath();
      g.ellipse(x, z, r, r * (0.6 + rnd() * 0.5), rnd() * 3, 0, Math.PI * 2);
      g.fill();
    }
  }
  // general wear: faint dirt toward the edges
  for (let i = 0; i < 60; i++) {
    const x = rnd() * c.width;
    const z = rnd() * c.height;
    const r = (1 + rnd() * 3) * sx;
    const rg = g.createRadialGradient(x, z, 0, x, z, r);
    rg.addColorStop(0, 'rgba(60,52,44,0.08)');
    rg.addColorStop(1, 'rgba(60,52,44,0)');
    g.fillStyle = rg;
    g.fillRect(x - r, z - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// opts: halfW (m, across), back (z of the back edge, < 0), front (z of the street edge), cutHalf (half width of the
// driveway cut in the front curb; the rest of the front gets a curb), bays [{x, z}], lanes [x]
export const PAD_TOP = PAD_Y;
export function buildPad(o) {
  const g = new THREE.Group();
  g.name = 'fuel_pad';
  const W = o.halfW * 2;
  const D = o.front - o.back;
  const cz = (o.front + o.back) / 2;
  // the slab: a thin box so its edge shows where the ground falls away
  // deep enough that where the grade falls away the slab's poured edge shows, never a gap under it
  const depth = 0.3 + (o.drop || 0);
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(W, depth, D),
    concrete(W, D),
  );
  slab.position.set(0, PAD_Y - depth / 2, cz);
  slab.receiveShadow = true;
  g.add(slab);
  // grime overlay
  const grime = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({
      map: grimeTexture(o),
      transparent: true,
      depthWrite: false,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  grime.rotation.x = -Math.PI / 2;
  grime.position.set(0, PAD_Y + 0.004, cz);
  grime.receiveShadow = true;
  g.add(grime);
  // curbs: sides and back full length; the street side only outside the driveway cut
  const curbMat = concrete(4, 4);
  curbMat.color = new THREE.Color(0xd8d5ce);
  const curb = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.2) return;
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(CURB_W, CURB_H + 0.2, len),
      curbMat,
    );
    m.position.set((x0 + x1) / 2, PAD_Y + CURB_H / 2 - 0.1, (z0 + z1) / 2);
    m.rotation.y = Math.atan2(x1 - x0, z1 - z0);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };
  const h = o.halfW;
  curb(-h, o.back, h, o.back);
  curb(-h, o.back, -h, o.front);
  curb(h, o.back, h, o.front);
  const cut = Math.min(o.cutHalf ?? h - 3, h - 1);
  curb(-h, o.front, -cut, o.front);
  curb(cut, o.front, h, o.front);
  return g;
}
