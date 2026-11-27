// Wearable masks and hats for the heroes (Nico, Mari). Bought at a clothing store counter (interiors/counters.js) or
// found lying around; worn and taken off from the inventory (I) or the clothing counter. Each piece is fitted to the
// hero's own head (fit.js: a hull over the skinned head and hair, so nothing clips) and hangs on the Head bone.
//   masks: knit ski masks (eye and mouth holes), face bandanas   -> the police see "masked": no face on any witness
//          statement or camera still (wantedSense.reality().masked, evidence.js 'face' conceal)
//   hats:  the user's library ball cap (Models/Hats/Cap 1, street/cap.glb) in colors with made-up badges, knit beanies
// game.headwear = { catalog, owns, give, wear, remove, worn, masked, openInventory, model(id) }
// Saved with the game ('save' / 'load') and in localStorage (survives a reload before the first save).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fitHead, cappedFit } from './fit.js';
import { openShopMenu } from '../../world/interiors/shopMenu.js';
import { groundAt } from '../util.js';

export const order = 125;
const KEY = 'southline.v2.headwear';

// made-up brands only
export const HEADWEAR = [
  {
    id: 'mask_ski_black',
    slot: 'mask',
    kind: 'ski',
    name: 'Black knit ski mask',
    price: 45,
    color: 0x17181b,
    label: 'black knit ski mask',
    desc: 'Three-hole acrylic balaclava. Hides your face from witnesses and cameras. Draws looks in daylight.',
  },
  {
    id: 'mask_ski_olive',
    slot: 'mask',
    kind: 'ski',
    name: 'Olive knit ski mask',
    price: 45,
    color: 0x48502f,
    label: 'olive knit ski mask',
    desc: 'Army-surplus wool balaclava from Homestead Outdoor. Same effect, different color for a second job.',
  },
  {
    id: 'mask_ski_red',
    slot: 'mask',
    kind: 'ski',
    name: 'Red knit ski mask',
    price: 52,
    color: 0x8a1c1f,
    label: 'red knit ski mask',
    desc: 'Loud red balaclava. Nobody sees your face; everybody remembers the mask.',
  },
  {
    id: 'mask_bandana_red',
    slot: 'mask',
    kind: 'bandana',
    name: 'Red paisley bandana',
    price: 18,
    color: 0xa3211d,
    print: '#f2ece0',
    label: 'red bandana over the face',
    desc: 'Tied over the nose and mouth. Covers the lower face: enough for most witnesses.',
  },
  {
    id: 'mask_bandana_black',
    slot: 'mask',
    kind: 'bandana',
    name: 'Black paisley bandana',
    price: 18,
    color: 0x15161a,
    print: '#c9c4b8',
    label: 'black bandana over the face',
    desc: 'Black cotton bandana, tied over the nose and mouth.',
  },
  {
    id: 'cap_black_gators',
    slot: 'hat',
    kind: 'cap',
    name: 'Black Gulf Gators cap',
    price: 28,
    color: 0x1b1c1f,
    badge: { text: 'GATORS', fg: '#5fd18a', bg: null },
    label: 'black baseball cap',
    desc: 'Six-panel cotton cap of the Gulf Gators (Southline minor league). Shades the face from street cameras.',
  },
  {
    id: 'cap_white_keys',
    slot: 'hat',
    kind: 'cap',
    name: 'White Keys Bait Co. cap',
    price: 26,
    color: 0xe9e6de,
    badge: { text: 'KEYS BAIT', fg: '#1d5f8a', bg: null },
    label: 'white baseball cap',
    desc: 'Sun-faded white cap from a Marathon bait shop.',
  },
  {
    id: 'cap_navy_southline',
    slot: 'hat',
    kind: 'cap',
    name: 'Navy Southline cap',
    price: 30,
    color: 0x1d2740,
    badge: { text: 'SL', fg: '#f0b84a', bg: null },
    label: 'navy baseball cap',
    desc: 'Navy cap with the gold SL of the city.',
  },
  {
    id: 'cap_red_flamingos',
    slot: 'hat',
    kind: 'cap',
    name: 'Red Flamingos cap',
    price: 28,
    color: 0xa82a2a,
    badge: { text: 'FLAMINGOS', fg: '#ffffff', bg: null },
    label: 'red baseball cap',
    desc: 'Red cap of the Biscayne Flamingos softball league.',
  },
  {
    id: 'beanie_gray',
    slot: 'hat',
    kind: 'beanie',
    name: 'Gray rib beanie',
    price: 22,
    color: 0x6f7176,
    label: 'gray beanie',
    desc: 'Rib-knit beanie with a turned-up cuff. Too warm for Florida; covers the hair.',
  },
  {
    id: 'beanie_mustard',
    slot: 'hat',
    kind: 'beanie',
    name: 'Mustard rib beanie',
    price: 22,
    color: 0xb8892b,
    label: 'mustard beanie',
    desc: 'Mustard-yellow rib beanie with a cuff.',
  },
];
const byId = new Map(HEADWEAR.map((h) => [h.id, h]));
export const getHeadwear = (id) => byId.get(id) || null;

// where pieces lie around to be found (sidewalks, docks, a parking lot). World x / z, ground found at runtime.
const FINDS = [
  {
    id: 'mask_ski_black',
    x: 452.5,
    z: -104,
    note: 'behind a dumpster, downtown',
  },
  {
    id: 'cap_white_keys',
    x: -1172.5,
    z: 5480.5,
    note: 'outside the dive shop, Key Largo',
  },
  {
    id: 'mask_bandana_red',
    x: 396,
    z: -24,
    note: 'on a bench, Flagler Street',
  },
];

// ---------------------------------------------------------------- textures (canvas: knit, paisley, badges)
const texCache = new Map();
function canvasTex(key, w, h, draw, srgb = true) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  texCache.set(key, t);
  return t;
}
// rib knit: columns of V stitches, as a height field turned into a tangent-space normal map
function knitHeight(x, y) {
  const rib = 16;
  const row = 10;
  const u = (x % rib) / rib;
  const c = Math.floor(x / rib);
  const v = ((y + (c % 2) * row * 0.5) % row) / row;
  const leg = u < 0.5 ? u * 2 : (1 - u) * 2; // two legs of the V
  const stitch =
    Math.sin(Math.PI * leg) * (0.65 + 0.35 * Math.sin(Math.PI * v));
  return stitch * (0.85 + 0.15 * Math.sin(c * 1.7));
}
function knitNormal() {
  return canvasTex(
    'knitN',
    256,
    256,
    (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const dx = knitHeight(x + 1, y) - knitHeight(x - 1 + w, y);
          const dy = knitHeight(x, y + 1) - knitHeight(x, y - 1 + h);
          const n = new THREE.Vector3(-dx * 1.4, -dy * 1.4, 1).normalize();
          const i = (y * w + x) * 4;
          img.data[i] = (n.x * 0.5 + 0.5) * 255;
          img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
          img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
          img.data[i + 3] = 255;
        }
      g.putImageData(img, 0, 0);
    },
    false,
  );
}
function knitColor(hex) {
  return canvasTex('knitC' + hex, 256, 256, (g, w, h) => {
    const base = new THREE.Color(hex);
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const k = 0.72 + 0.34 * knitHeight(x, y) + (Math.random() - 0.5) * 0.06;
        const i = (y * w + x) * 4;
        img.data[i] = Math.min(255, base.r * 255 * k);
        img.data[i + 1] = Math.min(255, base.g * 255 * k);
        img.data[i + 2] = Math.min(255, base.b * 255 * k);
        img.data[i + 3] = 255;
      }
    g.putImageData(img, 0, 0);
  });
}
// original paisley-style print: teardrops with curled tips, dot rings and small flowers
function paisley(hex, ink) {
  return canvasTex('pais' + hex + ink, 512, 512, (g, w, h) => {
    g.fillStyle = '#' + new THREE.Color(hex).getHexString();
    g.fillRect(0, 0, w, h);
    g.strokeStyle = ink;
    g.fillStyle = ink;
    g.lineWidth = 3;
    const drop = (x, y, s, a) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.beginPath();
      g.moveTo(0, -s);
      g.bezierCurveTo(s * 0.9, -s * 0.6, s * 0.8, s * 0.7, 0, s * 0.8);
      g.bezierCurveTo(
        -s * 0.9,
        s * 0.6,
        -s * 0.5,
        -s * 0.2,
        s * 0.25,
        -s * 1.3,
      );
      g.stroke();
      g.beginPath();
      g.arc(0, s * 0.15, s * 0.28, 0, Math.PI * 2);
      g.stroke();
      for (let k = 0; k < 9; k++) {
        const t = (k / 9) * Math.PI * 2;
        g.beginPath();
        g.arc(
          Math.cos(t) * s * 0.5,
          s * 0.15 + Math.sin(t) * s * 0.5,
          2.2,
          0,
          Math.PI * 2,
        );
        g.fill();
      }
      g.restore();
    };
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const x = i * 128 + (j % 2) * 64 + 32;
        const y = j * 128 + 64;
        drop(x, y, 34, (i + j) % 2 ? 0.6 : -2.4);
        g.beginPath();
        for (let p = 0; p < 5; p++) {
          const t = (p / 5) * Math.PI * 2;
          g.moveTo(x + 64, y + 4);
          g.arc(
            x + 64 + Math.cos(t) * 7,
            y + 4 + Math.sin(t) * 7,
            4,
            0,
            Math.PI * 2,
          );
        }
        g.fill();
      }
    // the border band every bandana has
    g.lineWidth = 6;
    g.strokeRect(10, 10, w - 20, h - 20);
  });
}
// embroidered badge for the cap front
function badgeTex(b) {
  return canvasTex('badge' + b.text + b.fg, 256, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.font = `900 ${b.text.length > 6 ? 40 : 64}px "Archivo Black", "Arial Black", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(0,0,0,.35)';
    g.strokeText(b.text, w / 2, h / 2 + 2);
    g.fillStyle = b.fg;
    g.fillText(b.text, w / 2, h / 2);
  });
}

// ---------------------------------------------------------------- meshes on the hull (head-bone space)
// a grid over (azimuth, elevation) on the hull, faces inside `hole(az, el)` dropped, `push(az, el)` = extra offset outward
function hullSurface(fit, o) {
  const NA = o.na || 64;
  const NE = o.ne || 36;
  const pos = [];
  const uv = [];
  const index = [];
  const p = new THREE.Vector3();
  for (let j = 0; j <= NE; j++) {
    const v = j / NE;
    for (let i = 0; i <= NA; i++) {
      const u = i / NA;
      let az = o.az0 + (o.az1 - o.az0) * u;
      let el = o.el0(az) + (o.el1(az) - o.el0(az)) * v;
      // vertices inside a hole move onto its rim: the opening reads as a smooth oval, not grid steps
      for (const h of o.holes || []) {
        const da = (az - h[0]) / h[2];
        const de = (el - h[1]) / h[3];
        const r = Math.hypot(da, de);
        if (r < 1 && r > 1e-4) {
          az = h[0] + (da / r) * h[2];
          el = h[1] + (de / r) * h[3];
        }
      }
      fit.point(az, el, o.push(az, el), p);
      pos.push(p.x, p.y, p.z);
      uv.push(
        (u * (o.az1 - o.az0) * (o.uvScale || 1)) / (Math.PI * 2),
        v * (o.vScale || 1),
      );
    }
  }
  const W = NA + 1;
  for (let j = 0; j < NE; j++)
    for (let i = 0; i < NA; i++) {
      const u = (i + 0.5) / NA;
      const az = o.az0 + (o.az1 - o.az0) * u;
      const el = o.el0(az) + (o.el1(az) - o.el0(az)) * ((j + 0.5) / NE);
      if (o.hole?.(az, el)) continue;
      const a = j * W + i;
      index.push(a, a + 1, a + W, a + 1, a + W + 1, a + W);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const ell = (az, el, a0, e0, ra, re) =>
  ((az - a0) / ra) ** 2 + ((el - e0) / re) ** 2 < 1;

function knitMaterial(def, repeat = 9) {
  const map = knitColor(def.color).clone();
  map.needsUpdate = true;
  map.repeat.set(repeat, repeat * 0.8);
  const nrm = knitNormal().clone();
  nrm.needsUpdate = true;
  nrm.repeat.copy(map.repeat);
  return new THREE.MeshPhysicalMaterial({
    map,
    normalMap: nrm,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.96,
    sheen: 0.6,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(def.color).lerp(
      new THREE.Color(0xffffff),
      0.35,
    ),
    side: THREE.DoubleSide,
  });
}

function buildSki(fit, def) {
  const m = fit.marks;
  const u = fit.unit;
  const off = 0.005 * u;
  const eyeRa = 0.21;
  const eyeRe = 0.12;
  const g = hullSurface(fit, {
    az0: -Math.PI,
    az1: Math.PI,
    el0: () => m.chinEl - 0.55,
    el1: () => Math.PI / 2 - 0.001,
    // fine grid: the eye and mouth holes are cut along grid faces, so they need small faces to read round
    na: 168,
    ne: 96,
    uvScale: 1,
    // a little fuller over the crown and the back, tight over the face
    push: (az, el) => off + Math.max(0, Math.sin(el)) * 0.004 * u,
    holes: [
      [-m.eyeAz, m.eyeEl, eyeRa, eyeRe],
      [m.eyeAz, m.eyeEl, eyeRa, eyeRe],
      [0, m.mouthEl - 0.02, 0.2, 0.075],
    ],
    hole: (az, el) =>
      ell(az, el, -m.eyeAz, m.eyeEl, eyeRa, eyeRe) ||
      ell(az, el, m.eyeAz, m.eyeEl, eyeRa, eyeRe) ||
      ell(az, el, 0, m.mouthEl - 0.02, 0.2, 0.075),
  });
  const mesh = new THREE.Mesh(g, knitMaterial(def, 10));
  return mesh;
}
function buildBandana(fit, def) {
  const m = fit.marks;
  const u = fit.unit;
  const top = m.noseEl + 0.1;
  const neck = m.chinEl - 0.05;
  const g = hullSurface(fit, {
    az0: -Math.PI * 0.62,
    az1: Math.PI * 0.62,
    // the front hangs in a point below the chin, the sides are cut straight back to the ears
    el0: (az) => neck - 0.42 * Math.max(0, Math.cos(az * 1.3)) ** 1.5,
    el1: () => top,
    na: 56,
    ne: 26,
    uvScale: 1.6,
    // below the chin the cloth hangs straight down instead of following the neck in
    push: (az, el) => {
      const base = 0.004 * u;
      if (el >= neck) return base;
      const rChin = fit.radius(az, neck) * Math.cos(neck);
      const want = rChin / Math.max(0.2, Math.cos(el));
      return Math.max(base, want - fit.radius(az, el) + base);
    },
  });
  const mat = new THREE.MeshStandardMaterial({
    map: paisley(def.color, def.print),
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(g, mat);
  // knot at the back of the head
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.018 * u, 10, 8), mat);
  fit.point(Math.PI, (top + neck) / 2 + 0.05, 0.008 * u, knot.position);
  knot.scale.set(1.3, 0.9, 0.8);
  const group = new THREE.Group();
  group.add(mesh, knot);
  for (const s of [-1, 1]) {
    const tail = new THREE.Mesh(
      new THREE.ConeGeometry(0.012 * u, 0.07 * u, 6),
      mat,
    );
    fit.point(
      Math.PI + s * 0.12,
      (top + neck) / 2 - 0.12,
      0.012 * u,
      tail.position,
    );
    tail.lookAt(tail.position.clone().addScaledVector(fit.U, -1));
    tail.rotateX(Math.PI / 2);
    group.add(tail);
  }
  return group;
}
function buildBeanie(fit, def) {
  const m = fit.marks;
  const u = fit.unit;
  const brim = m.browEl + 0.02;
  // the front edge sits on the forehead, the back drops toward the nape
  const edge = (az) => brim - 0.55 * (1 - Math.cos(az)) * 0.5;
  const g = hullSurface(fit, {
    az0: -Math.PI,
    az1: Math.PI,
    el0: edge,
    el1: () => Math.PI / 2 - 0.001,
    na: 72,
    ne: 30,
    vScale: 0.6,
    push: (az, el) => {
      const t = (el - edge(az)) / (Math.PI / 2 - edge(az));
      const cuff = t < 0.22 ? 0.006 * u : 0.0035 * u; // the turned-up cuff is double knit
      return cuff + Math.max(0, Math.sin(el)) ** 3 * 0.012 * u; // a little slouch on top
    },
  });
  return new THREE.Mesh(g, knitMaterial(def, 11));
}

let capTpl = null;
function loadCap() {
  capTpl ||= new GLTFLoader()
    .loadAsync('/assets/models/street/cap.glb')
    .then((gl) => {
      let geo = null;
      gl.scene.traverse((o) => {
        if (o.isMesh && !geo) {
          o.updateWorldMatrix(true, false);
          geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
        }
      });
      return geo;
    })
    .catch(() => null);
  return capTpl;
}
// the library cap, stretched onto the hull: crown width / depth / height from the head, then every crown vertex that
// would sit inside the hull is pushed out onto it (+5 mm), so hair never shows through
function buildCap(fit, def, tpl) {
  const m = fit.marks;
  const u = fit.unit;
  const g = tpl.clone();
  const pos = g.attributes.position;
  g.computeBoundingBox();
  const bb = g.boundingBox;
  // the crown is the upper part: the brim (a curved visor) rises to about a third of the cap's height
  const crownMinY = bb.min.y + (bb.max.y - bb.min.y) * 0.45;
  let cz0 = Infinity;
  let cz1 = -Infinity;
  let cx = 0;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < crownMinY) continue;
    cz0 = Math.min(cz0, pos.getZ(i));
    cz1 = Math.max(cz1, pos.getZ(i));
    cx = Math.max(cx, Math.abs(pos.getX(i)));
  }
  // which way the brim points in the model: the crown's middle sits off the whole cap's middle, away from the brim
  const flip = (cz0 + cz1) / 2 > (bb.min.z + bb.max.z) / 2 ? -1 : 1; // brim to the hero's forward
  const czMid = (cz0 + cz1) / 2;
  // head numbers in frame coordinates: the band sits just above the brows and drops toward the nape
  const openEl = m.browEl - 0.02;
  let halfW = 0;
  for (let el = openEl; el < openEl + 0.5; el += 0.05)
    halfW = Math.max(
      halfW,
      fit.radius(Math.PI / 2, el) * Math.cos(el),
      fit.radius(-Math.PI / 2, el) * Math.cos(el),
    );
  const front = fit.radius(0, openEl) * Math.cos(openEl);
  const back = Math.min(
    fit.radius(Math.PI, openEl - 0.15) * Math.cos(openEl - 0.15),
    front * 1.15,
  );
  // crown height from the front of the skull (a bun or curls at the back would make it a chef's hat; the push-out
  // below wraps the crown over them instead)
  const top = Math.min(
    fit.radius(0, Math.PI / 2 - 0.01),
    fit.radius(0, 1.15) * Math.sin(1.15) * 1.08,
  );
  const yOpen = fit.radius(0, openEl) * Math.sin(openEl);
  const margin = 0.006 * u;
  const sx = (halfW + margin) / cx;
  const sz = (front + back + margin * 2) / (cz1 - cz0);
  const sy = (top - yOpen + margin) / (bb.max.y - bb.min.y);
  const zMid = (front - back) / 2;
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    // cap space -> frame offsets from the hull center
    const lz = (pos.getZ(i) - czMid) * flip;
    const fx = pos.getX(i) * sx * flip;
    const fz = zMid + lz * sz;
    // tilted back: the band is lower at the back of the head than over the brows
    const fy =
      yOpen + (pos.getY(i) - bb.min.y) * sy + Math.min(0, lz * sz) * 0.32;
    // keep the crown outside the hull
    if (pos.getY(i) >= crownMinY) {
      const d = Math.hypot(fx, fy, fz);
      const az = Math.atan2(fx, fz);
      const el = Math.asin(Math.max(-1, Math.min(1, fy / d)));
      const need = fit.radius(az, el) + 0.005 * u;
      if (d < need) {
        const k = need / d;
        q.set(fx * k, fy * k, fz * k);
      } else q.set(fx, fy, fz);
    } else q.set(fx, fy, fz);
    p.set(0, 0, 0)
      .addScaledVector(fit.R, fit.C.x + q.x)
      .addScaledVector(fit.U, fit.C.y + q.y)
      .addScaledVector(fit.F, fit.C.z + q.z);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({
    color: def.color,
    roughness: 0.86,
    sheen: 0.5,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(def.color).lerp(new THREE.Color(0xffffff), 0.3),
    side: THREE.DoubleSide,
  });
  const group = new THREE.Group();
  group.add(new THREE.Mesh(g, mat));
  if (def.badge) {
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.075 * u, 0.0375 * u),
      new THREE.MeshStandardMaterial({
        map: badgeTex(def.badge),
        transparent: true,
        roughness: 0.7,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      }),
    );
    const el = m.browEl + 0.5;
    fit.point(0, el, 0.0105 * u + margin, decal.position);
    const n = new THREE.Vector3()
      .addScaledVector(fit.F, Math.cos(el))
      .addScaledVector(fit.U, Math.sin(el))
      .normalize();
    decal.lookAt(decal.position.clone().add(n));
    // keep the badge upright on the crown
    decal.up.copy(fit.U);
    decal.lookAt(decal.position.clone().add(n));
    group.add(decal);
  }
  return group;
}

// ---------------------------------------------------------------- the module
export async function initV2(game) {
  const P = game.player;
  let save = { owned: [], worn: {}, found: [] };
  try {
    save = { ...save, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch (e) {
    /* private mode */
  }
  save.owned ||= [];
  save.worn ||= {};
  save.found ||= [];
  const persist = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(save));
    } catch (e) {
      /* private mode */
    }
  };
  const fits = new WeakMap(); // character -> fit
  const attached = new WeakMap(); // character -> { hat: { id, obj }, mask: { id, obj } }
  const notify = (t, ms = 2400) => {
    try {
      game.hud?.notify?.(t, ms);
    } catch (e) {
      /* */
    }
  };
  const heroId = (c = game.playerCharacter) =>
    c?.hero || (c?.isNico ? 'nico' : 'player');
  const wornOf = (c) => (save.worn[heroId(c)] ||= {});

  function fitOf(c) {
    if (!c?.getBone) return null;
    if (!fits.has(c)) {
      let f = null;
      try {
        f = fitHead(c);
      } catch (e) {
        console.warn('[headwear] fit failed', e);
      }
      fits.set(c, f);
    }
    return fits.get(c);
  }
  async function buildFor(fit, def) {
    if (def.kind === 'ski') return buildSki(fit, def);
    if (def.kind === 'bandana') return buildBandana(fit, def);
    // hats wrap the skull, not the hair hull (a bun would turn them into chef's hats); a bun stays out the back
    if (def.kind === 'beanie') return buildBeanie(cappedFit(fit, 1.14), def);
    if (def.kind === 'cap') {
      const tpl = await loadCap();
      return tpl ? buildCap(cappedFit(fit, 1.08), def, tpl) : null;
    }
    return null;
  }
  // put the worn pieces of character c on its head bone (and take off what it no longer wears)
  async function dress(c = game.playerCharacter) {
    const fit = fitOf(c);
    if (!fit) return false;
    const want = wornOf(c);
    const cur = attached.get(c) || {};
    attached.set(c, cur);
    for (const slot of ['hat', 'mask']) {
      const id = want[slot] || null;
      if (cur[slot]?.id === id) continue;
      if (cur[slot]) {
        cur[slot].obj?.removeFromParent();
        disposeObj(cur[slot].obj);
        cur[slot] = null;
      }
      if (!id) continue;
      const def = byId.get(id);
      if (!def) continue;
      cur[slot] = { id, obj: null };
      const obj = await buildFor(fit, def);
      if (!obj || cur[slot]?.id !== id) continue;
      obj.name = 'headwear-' + slot;
      obj.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.frustumCulled = false;
        }
      });
      fit.bone.add(obj);
      cur[slot].obj = obj;
    }
    return true;
  }
  function disposeObj(obj) {
    obj?.traverse((o) => {
      if (o.isMesh) {
        o.geometry?.dispose();
        o.material?.dispose?.();
      }
    });
  }
  // what the police can see (wantedSense fallback wardrobe: slots 'head' and 'mask')
  function tellPolice() {
    const sense = game.police?.law?.sense;
    const w = wornOf();
    const hat = w.hat ? byId.get(w.hat) : null;
    const mask = w.mask ? byId.get(w.mask) : null;
    try {
      sense?.setGarment?.(
        'head',
        hat ? { label: hat.label, id: hat.id } : null,
      );
      sense?.setGarment?.(
        'mask',
        mask ? { label: mask.label, id: mask.id } : null,
      );
    } catch (e) {
      /* */
    }
    game.emit?.('headwear', {
      hat: hat?.id || null,
      mask: mask?.id || null,
      hero: heroId(),
    });
  }

  const api = {
    catalog: HEADWEAR,
    get: getHeadwear,
    owns: (id) => save.owned.includes(id),
    owned: () => save.owned.slice(),
    give(id) {
      if (!byId.has(id)) return false;
      if (!save.owned.includes(id)) save.owned.push(id);
      persist();
      return true;
    },
    wear(id) {
      const def = byId.get(id);
      if (!def || !save.owned.includes(id)) return false;
      wornOf()[def.slot] = id;
      persist();
      dress();
      tellPolice();
      return true;
    },
    remove(slot) {
      delete wornOf()[slot];
      persist();
      dress();
      tellPolice();
      return true;
    },
    toggle(id) {
      const def = byId.get(id);
      if (!def) return false;
      return wornOf()[def.slot] === id ? api.remove(def.slot) : api.wear(id);
    },
    worn: (c) => ({ ...wornOf(c) }),
    masked: () => !!wornOf().mask,
    // a standalone model for menus (fitted to the current hero's head)
    async model(id) {
      const def = byId.get(id);
      const fit = fitOf(game.playerCharacter);
      if (!def || !fit) return null;
      const obj = await buildFor(fit, def);
      if (!obj) return null;
      // bone space -> upright: frame axes to world axes
      const m = new THREE.Matrix4().makeBasis(fit.R, fit.U, fit.F).invert();
      const g = new THREE.Group();
      obj.applyMatrix4(m);
      g.add(obj);
      g.scale.setScalar(0.25 / fit.height);
      return g;
    },
    openInventory,
    dress,
    fitOf,
    _save: save,
  };
  game.headwear = api;

  // ---------------------------------------------------------------- inventory (I): wear / take off what you own
  function openInventory() {
    if (game.ui?.shopOpen || game.ui?.paused || game.ui?.title) return null;
    const w = wornOf();
    const cats = [
      { id: 'hat', name: 'Hats' },
      { id: 'mask', name: 'Masks' },
    ].map((c) => ({
      ...c,
      items: [
        ...HEADWEAR.filter(
          (h) => h.slot === c.id && save.owned.includes(h.id),
        ).map((h) => ({
          id: h.id,
          name: h.name,
          desc: h.desc,
          owned: true,
          equipped: w[c.id] === h.id,
          action: w[c.id] === h.id ? 'Take off' : 'Wear',
          ownedLabel: 'Owned',
          preview: () => api.model(h.id),
        })),
      ],
    }));
    for (const c of cats)
      if (!c.items.length)
        c.items.push({
          id: 'none',
          name: c.id === 'hat' ? 'No hats yet' : 'No masks yet',
          disabled: true,
          note: 'Buy them at a clothing store, or find one lying around.',
          desc: 'Clothing stores sell caps, beanies, ski masks and bandanas.',
        });
    return openShopMenu(game, {
      title: 'Inventory',
      subtitle: 'Hats and masks',
      accent: '#2f6f8a',
      tag: 'Wear',
      categories: cats,
      onBuy(item) {
        api.toggle(item.id);
        const now = wornOf();
        for (const c of cats)
          for (const it of c.items) {
            it.equipped = now[c.id] === it.id;
            it.action = it.equipped ? 'Take off' : 'Wear';
          }
        const def = byId.get(item.id);
        return {
          ok: true,
          msg:
            now[def.slot] === item.id
              ? `Wearing the ${def.name.toLowerCase()}`
              : 'Taken off',
        };
      },
    });
  }
  try {
    game.bindings?.register?.({
      id: 'inventory',
      label: 'Inventory (hats and masks)',
      group: 'On foot',
      context: 'foot',
      key: 'KeyI',
    });
  } catch (e) {
    /* */
  }
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyI' || e.repeat || P.state?.inVehicle) return;
    if (
      game.ui?.shopOpen ||
      game.ui?.paused ||
      game.ui?.title ||
      game.ui?.phoneOpen
    )
      return;
    if (game.ui?.dead || game.ui?.arrested) return;
    openInventory();
  });

  // ---------------------------------------------------------------- found pieces lying in the world
  const finds = [];
  async function placeFinds() {
    for (const f of FINDS) {
      if (save.found.includes(f.id + '@' + f.x)) continue;
      const def = byId.get(f.id);
      const y = groundAt(game, f.x, f.z, 40);
      const obj = new THREE.Group();
      obj.position.set(f.x, Number.isFinite(y) ? y : 0, f.z);
      game.scene.add(obj);
      finds.push({ ...f, def, obj, built: false });
    }
  }
  async function buildFind(fd) {
    fd.built = true;
    const m = await api.model(fd.id);
    if (!m) {
      fd.built = false;
      return;
    }
    // lying on its side on the ground
    m.rotation.set(-Math.PI / 2 + 0.2, 0, Math.random() * 6);
    m.position.y = 0.04;
    fd.obj.add(m);
  }
  let findHelp = null;
  const findPt = new THREE.Vector3();
  function findsTick() {
    if (!finds.length || P.state?.inVehicle) return;
    let near = null;
    for (const fd of finds) {
      const d = Math.hypot(P.position.x - fd.x, P.position.z - fd.z);
      if (d < 60 && !fd.built && game.playerCharacter) buildFind(fd);
      if (d < 1.6) near = fd;
    }
    const h = near ? `E  Pick up the ${near.def.name.toLowerCase()}` : null;
    // world prompt on the hat lying there, re-sent every frame (the HUD's help line is shared); null once
    try {
      if (h) {
        const y = near.obj?.getWorldPosition
          ? near.obj.getWorldPosition(findPt).y
          : P.position.y - 0.8;
        game.hud?.help?.(h, { x: near.x, y: y + 0.3, z: near.z });
      } else if (findHelp) game.hud?.help?.(null);
    } catch (e) {
      /* */
    }
    findHelp = h;
    if (near && game.input?.pressed?.('KeyE')) {
      api.give(near.id);
      save.found.push(near.id + '@' + near.x);
      persist();
      near.obj.removeFromParent();
      finds.splice(finds.indexOf(near), 1);
      findHelp = null;
      game.hud?.help?.(null);
      notify(`Found: ${near.def.name}. Wear it from the inventory (I)`, 3400);
    }
  }

  // ---------------------------------------------------------------- lifecycle
  let lastChar = null;
  let dressT = 0;
  game.updaters?.push((dt) => {
    const c = game.playerCharacter;
    if (c && c !== lastChar) {
      lastChar = c;
      dressT = 0.5; // after a switch the model needs a frame to settle on its skeleton
    }
    if (dressT > 0) {
      dressT -= dt;
      if (dressT <= 0) {
        dress(c);
        tellPolice();
      }
    }
    findsTick();
  });
  game.on?.('character:switch', () => {
    lastChar = null;
  });
  game.on?.('save', (d) => {
    if (d)
      d.headwear = { owned: save.owned, worn: save.worn, found: save.found };
  });
  game.on?.('load', (d) => {
    if (!d?.headwear) return;
    Object.assign(save, d.headwear);
    persist();
    lastChar = null;
  });
  placeFinds();
}
