// Southline metro: the train. Two coupled cars from the user's "Subway 1" kit (public/assets/metro/s1_train.glb, made by
// tools/v2/metro/convert_s1train.py): full interior with moquette seats, grab poles, straps, rubber floor and the lit
// ceiling; door leaves are separate per side so only the platform side opens. Southline livery and made-up interior ads
// are added here.
// Each car is its own group posed on the loop path (articulated on curves) and its own fixed Rapier body that the metro
// module moves every physics step: the player walks on the real floor, between the real seats, through the real doors.
// Car frame (after the model offset): floor at y = 0, x across (+-1.85 inside), z along; the cab is at -z.
import * as THREE from 'three';
import { fromGltf, metroMaterial } from './mat.js';
import { DOORS_Z, DOOR_HALF } from './line.js';
import {
  canvas,
  canvasTex,
  drawLivery,
  drawCarBadge,
  drawAd,
  drawCarLineStrip,
  AD_COUNT,
} from './art.js';

export const CAR = {
  halfW: 1.86, // inner half width
  wallX: 1.97,
  saloon: [-9.6, 11.45], // walkable z range inside (cab bulkhead .. rear end wall)
  ceil: 2.42,
};
// seat slots in car-local coordinates (floor y = 0); rot = facing (0 = +z)
export const SEATS = [];
for (const s of [1, -1]) {
  for (const z of [9.7, 10.35, 11.0])
    SEATS.push({ x: s * 1.34, z, rot: -s * (Math.PI / 2), pose: 'sitBench' });
  for (const z of [-1.3, -0.65, 0, 0.65, 1.3])
    SEATS.push({ x: s * 1.34, z, rot: -s * (Math.PI / 2), pose: 'sitBench' });
  for (const bay of [1, -1]) {
    for (const [z, face] of [
      [7.15, -1],
      [5.85, 1],
      [5.15, -1],
      [4.05, 1],
    ]) {
      for (const x of [1.4, 0.9]) {
        SEATS.push({
          x: s * x,
          z: bay * z,
          rot: bay * face > 0 ? 0 : Math.PI,
          pose: 'sit',
        });
      }
    }
  }
}
// standing spots: a grab pole (gx, gz) to hold, the feet a little off it
export const STANDS = [
  { x: 0.32, z: 0.3, gx: 0.6, gz: 0, gy: 1.45 },
  { x: -0.32, z: -0.3, gx: -0.6, gz: 0, gy: 1.45 },
  { x: 0.25, z: 2.75, gx: 0.62, gz: 3.62, gy: 1.75 },
  { x: -0.25, z: -2.75, gx: -0.62, gz: -3.62, gy: 1.75 },
  { x: 0.3, z: 8.3, gx: 0.62, gz: 7.45, gy: 1.75 },
  { x: -0.3, z: -8.3, gx: -0.62, gz: -7.45, gy: 1.75 },
];

let PROTO = null;
// convert the loaded glTF once: metro materials (with the car's own ceiling light rows), floor at y = 0
export function prepareTrainKit(gltfScene) {
  if (PROTO) return PROTO;
  const lit = { value: 1 };
  const matCache = new Map();
  const local = {
    axis: 1,
    period: 2.75,
    y: 2.25,
    lat: 0,
    lat2: 0,
    from: -9.5,
    to: 11.0,
    range: 7.5,
    color: 0xfff1e0,
    intensity: 4.2,
  };
  const conv = (m) => {
    if (!matCache.has(m)) {
      const mm = fromGltf(m, { local, lit });
      if (/Glass/i.test(m.name)) {
        mm.transparent = true;
        mm.opacity = 0.18;
        mm.depthWrite = false;
        mm.roughness = 0.05;
        mm.metalness = 0;
        mm.envMapIntensity = 0.3; // dark tunnel outside: a bright environment reflection blew the windows out white
      }
      if (/TechoInterior/.test(m.name)) {
        // the ceiling light diffusers glow (bloom picks them up)
        mm.emissive = new THREE.Color(1, 1, 1);
        mm.emissiveIntensity = 1.6;
      }
      matCache.set(m, mm);
    }
    return matCache.get(m);
  };
  let floorTop = -1.79;
  const cars = [];
  for (const name of ['car0', 'car1']) {
    const src = gltfScene.getObjectByName(name);
    if (!src) continue;
    src.traverse((o) => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material)
        ? o.material.map(conv)
        : conv(o.material);
      o.castShadow = false;
      o.receiveShadow = false;
      o.frustumCulled = true;
      if (/SueloInterior/.test(o.name)) {
        o.geometry.computeBoundingBox();
        floorTop = o.geometry.boundingBox.max.y;
      }
    });
    cars.push(src);
  }
  PROTO = { cars, floorTop, lit, matCache };
  return PROTO;
}

// ---------------------------------------------------------------- livery, badges, interior ads, line strips
let SHARED = null;
function shared() {
  if (SHARED) return SHARED;
  const liv = canvas(2048, 64);
  drawLivery(liv.getContext('2d'), 2048, 64);
  const ads = [];
  for (let k = 0; k < AD_COUNT; k++) {
    // landscape cove card: the poster art squeezed into 3:1
    const c = canvas(768, 256);
    const g = c.getContext('2d');
    const tmp = canvas(512, 768);
    drawAd(tmp.getContext('2d'), 512, 768, k);
    g.drawImage(tmp, 0, 0, 512, 768, 0, 0, 256, 384);
    g.fillStyle = '#16131f';
    g.fillRect(256, 0, 512, 256);
    g.drawImage(tmp, 0, 40, 512, 300, 256, 0, 512, 256);
    // the frame it is mounted in
    g.strokeStyle = '#3b3e44';
    g.lineWidth = 14;
    g.strokeRect(7, 7, 768 - 14, 256 - 14);
    g.strokeStyle = 'rgba(255,255,255,0.25)';
    g.lineWidth = 2;
    g.strokeRect(14, 14, 768 - 28, 256 - 28);
    ads.push(
      metroMaterial({
        map: canvasTex(c),
        roughness: 0.4,
        emissive: 0xffffff,
        emissiveMap: canvasTex(c),
        emissiveIntensity: 0.25,
        side: THREE.DoubleSide,
      }),
    );
  }
  SHARED = {
    livery: metroMaterial({
      map: canvasTex(liv),
      transparent: true,
      roughness: 0.3,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    ads,
  };
  return SHARED;
}

function badgeMat(num) {
  const c = canvas(1024, 128);
  drawCarBadge(c.getContext('2d'), 1024, 128, num);
  return metroMaterial({
    map: canvasTex(c),
    transparent: true,
    roughness: 0.35,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
}

// an ad card bent to the car's cove wall (car frame: the group is at the origin while the train is built)
const _rc = new THREE.Raycaster();
const COVE_Y = [1.93, 2.025, 2.12, 2.215, 2.31];
function coveCard(targets, side, z, mat) {
  const xs = [];
  for (const y of COVE_Y) {
    let best = null;
    for (const dz of [-0.5, 0, 0.5]) {
      _rc.set(
        new THREE.Vector3(side * 0.5, y, z + dz),
        new THREE.Vector3(side, 0, 0),
      );
      _rc.far = 2.2;
      const h = _rc.intersectObjects(targets, false)[0];
      if (h && (best === null || Math.abs(h.point.x) < Math.abs(best)))
        best = h.point.x;
    }
    if (best === null) return null;
    xs.push(best);
  }
  const g = new THREE.PlaneGeometry(1.15, 0.38, 1, COVE_Y.length - 1);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const u = P.getX(i),
      v = P.getY(i);
    const row = Math.round(((0.19 - v) / 0.38) * (COVE_Y.length - 1));
    const y = COVE_Y[COVE_Y.length - 1 - row];
    // plane x -> car z (reading direction from inside), plane y -> height, depth from the cove samples
    P.setXYZ(i, xs[COVE_Y.length - 1 - row] - side * 0.006, y, z + side * u); // reads left to right from inside
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.renderOrder = 2;
  return m;
}

// ---------------------------------------------------------------- a train (two cars)
// world: { RAPIER, world } for the bodies; handles: Set that collects this train's collider handles (player filter)
export function makeTrain(kit, phys, handles, num, stations) {
  const S = shared();
  const cars = [];
  const lineStrips = [];
  for (let k = 0; k < 2; k++) {
    const proto = kit.cars[k] || kit.cars[0];
    const group = new THREE.Group();
    group.name = 'metro-car-' + num + '-' + k;
    const model = proto.clone(true);
    model.position.y = -kit.floorTop;
    group.add(model);
    // doors
    const leaves = { p: [], n: [] };
    model.traverse((o) => {
      const m = /door_(\d)_([pn])_([ab])/.exec(o.name);
      if (m && (o.isMesh || o.isGroup || o.isObject3D)) {
        if (o.parent && /door_/.test(o.parent.name)) return;
        leaves[m[2]].push({
          o,
          k: +m[1],
          half: m[3] === 'a' ? 1 : -1,
          z0: o.position.z,
        });
      }
    });
    // livery stripes and the badge on both sides
    for (const side of [1, -1]) {
      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(22.4, 0.2),
        S.livery,
      );
      stripe.position.set(side * 2.012, 0.92, 0.6);
      stripe.rotation.y = (side * Math.PI) / 2;
      group.add(stripe);
      const b = new THREE.Mesh(
        new THREE.PlaneGeometry(1.7, 0.21),
        badgeMat(num * 10 + k),
      );
      b.position.set(side * 2.014, 2.05, side > 0 ? 5.6 : -5.6);
      b.rotation.y = (side * Math.PI) / 2;
      group.add(b);
    }
    // interior ad cards in the cove above the windows (made-up brands; the kit's real-brand cards were dropped)
    // each card follows the cove: the wall is sampled with rays at five heights and the card bent to it, 6 mm proud
    // (they stood off the wall as flat tilted planes)
    let a = num * 3 + k;
    const coveTargets = [];
    model.traverse((o) => {
      if (o.isMesh) coveTargets.push(o);
    });
    group.updateMatrixWorld(true);
    for (const side of [1, -1]) {
      for (const z of [-6.3, -5.0, 5.0, 6.3, -0.7, 0.7]) {
        const card = coveCard(coveTargets, side, z, S.ads[a++ % S.ads.length]);
        if (card) group.add(card);
      }
    }
    // line strip displays over every doorway, inside
    for (const side of [1, -1]) {
      for (const dz of DOORS_Z) {
        const c = canvas(1024, 160);
        drawCarLineStrip(c.getContext('2d'), 1024, 160, stations, -1);
        const t = canvasTex(c);
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(1.3, 0.2),
          new THREE.MeshBasicMaterial({
            map: t,
            color: new THREE.Color(1.15, 1.15, 1.15),
            fog: false,
          }),
        );
        m.position.set(side * 1.7, 2.18, dz);
        m.rotation.y = (-side * Math.PI) / 2;
        group.add(m);
        lineStrips.push({ c, t });
      }
    }
    // physics: one fixed body per car, moved every step by the metro module
    let body = null;
    const doorCols = { p: [], n: [] };
    if (phys?.world) {
      const { world, RAPIER } = phys;
      body = world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(0, -500, 0),
      );
      const add = (cx, cy, cz, hx, hy, hz) => {
        const c = world.createCollider(
          RAPIER.ColliderDesc.cuboid(hx, hy, hz)
            .setTranslation(cx, cy, cz)
            .setFriction(0.9),
          body,
        );
        handles.add(c.handle);
        return c;
      };
      add(0, -0.15, 0, 1.9, 0.15, 12.4); // floor
      add(0, CAR.ceil + 0.1, 0, 1.95, 0.1, 12.4); // ceiling
      add(0, 1.2, CAR.saloon[0] - 0.08, 1.95, 1.2, 0.08); // cab bulkhead
      add(0, 1.2, CAR.saloon[1] + 0.08, 1.95, 1.2, 0.08); // rear end wall
      for (const side of [1, -1]) {
        // wall segments between the doorways
        const edges = [-12.4];
        for (const d of DOORS_Z)
          edges.push(d - DOOR_HALF - 0.02, d + DOOR_HALF + 0.02);
        edges.push(12.4);
        for (let e = 0; e < edges.length; e += 2) {
          const z0 = edges[e],
            z1 = edges[e + 1];
          add(side * CAR.wallX, 1.25, (z0 + z1) / 2, 0.08, 1.25, (z1 - z0) / 2);
        }
        for (const d of DOORS_Z)
          doorCols[side > 0 ? 'p' : 'n'].push(
            add(side * CAR.wallX, 1.25, d, 0.08, 1.25, DOOR_HALF + 0.03),
          );
        // seats: end benches, middle benches, transverse rows, the glass screens beside the doors
        add(side * 1.55, 0.23, 10.25, 0.33, 0.23, 0.95);
        add(side * 1.55, 0.23, 0, 0.33, 0.23, 1.62);
        add(side * 1.75, 0.75, 10.25, 0.1, 0.3, 0.95);
        add(side * 1.75, 0.75, 0, 0.1, 0.3, 1.62);
        for (const bay of [1, -1]) {
          for (const z of [7.2, 5.8, 5.2, 4.0])
            add(side * 1.22, 0.24, bay * z, 0.66, 0.24, 0.3);
          for (const z of [3.62, 7.42])
            add(side * 1.22, 0.95, bay * z, 0.66, 0.95, 0.03);
        }
        add(side * 0.6, 1.2, 0, 0.03, 1.2, 0.03); // center grab poles
      }
    }
    cars.push({
      group,
      model,
      leaves,
      body,
      doorCols,
      side: { p: 0, n: 0 },
      prevQ: new THREE.Quaternion(),
      prevP: new THREE.Vector3(),
    });
  }
  return {
    num,
    cars,
    lineStrips,
    lit: kit.lit,
    riders: [],
    // open fraction per side (0..1): leaves slide apart into the wall pockets; colliders follow
    setDoors(car, side, k) {
      if (car.side[side] === k) return;
      car.side[side] = k;
      for (const L of car.leaves[side])
        L.o.position.z = L.z0 + L.half * k * (DOOR_HALF + 0.02);
      for (const c of car.doorCols[side]) c.setEnabled(k < 0.35);
    },
    setNextStop(stations, next) {
      for (const L of lineStrips) {
        drawCarLineStrip(
          L.c.getContext('2d'),
          L.c.width,
          L.c.height,
          stations,
          next,
        );
        L.t.needsUpdate = true;
      }
    },
    dispose(phys, handlesSet, scene) {
      for (const car of cars) {
        scene?.remove(car.group);
        if (car.body && phys?.world) {
          try {
            for (let i = 0; i < car.body.numColliders(); i++)
              handlesSet.delete(car.body.collider(i).handle);
            phys.world.removeRigidBody(car.body);
          } catch (e) {
            /* already gone */
          }
        }
      }
    },
  };
}
