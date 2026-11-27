// Southline metro: the running tunnels. One 6 m segment (track bed, rails, sleepers, concrete lining, cable trays, a wall
// lamp) instanced along the loop path wherever the camera can see a tunnel: past both ends of the station you are in,
// and ahead of / behind the train you ride. Segments sit on the path's tangent (yaw and grade), so curves and grades are
// followed with short overlaps. The wall lamp lights the segment and its neighbors (mat.js local rows, axis x).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { metroMaterial, hdSet, tex } from './mat.js';

export const SEG = 6;
const MAX = 120;
// cross-section relative to the path point (= car floor level): rail top 1.2 below
const BED = -1.41,
  RAIL = -1.2,
  HALF = 2.65,
  ROOF = 3.45;

function box(x0, y0, z0, x1, y1, z1, uv = 1) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).toNonIndexed();
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const P = g.attributes.position,
    N = g.attributes.normal,
    U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) {
    const ny = Math.abs(N.getY(i)),
      nx = Math.abs(N.getX(i));
    const u = ny > 0.5 ? P.getX(i) : nx > 0.5 ? P.getZ(i) : P.getX(i);
    const v = ny > 0.5 ? P.getZ(i) : P.getY(i);
    U.setXY(i, u / uv, v / uv);
  }
  return g;
}

export function createTunnels(scene) {
  const lamp = {
    axis: 2,
    period: SEG,
    y: ROOF - 0.9,
    lat: -HALF + 0.18,
    lat2: 0,
    from: -SEG,
    to: SEG,
    range: 9,
    color: 0xffe2b8,
    intensity: 5.5,
  };
  const conc = hdSet('concrete');
  const mats = {
    lining: metroMaterial(
      { ...conc, color: 0x8a8885, roughness: 1, side: THREE.DoubleSide },
      { local: lamp },
    ),
    bed: metroMaterial(
      { map: tex('tex/track_bed.jpg', true), color: 0x6f6a66, roughness: 0.95 },
      { local: lamp },
    ),
    rail: metroMaterial(
      { color: 0x8b8781, roughness: 0.35, metalness: 0.9 },
      { local: lamp },
    ),
    sleeper: metroMaterial(
      { ...conc, color: 0x7b7873, roughness: 1 },
      { local: lamp },
    ),
    cable: metroMaterial({ color: 0x151517, roughness: 0.6 }, { local: lamp }),
    lamp: new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 2.0, 1.5),
      fog: false,
    }),
    // what the rider sees go by: marker lights at window height on both walls, the recess of a refuge alcove,
    // signal heads (red over green) on the walkway side
    marker: new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.6, 2.3, 1.7),
      fog: false,
    }),
    alcove: metroMaterial(
      { ...conc, color: 0x2a2928, roughness: 1 },
      { local: lamp },
    ),
    sigBox: metroMaterial(
      { color: 0x18181a, roughness: 0.5, metalness: 0.4 },
      { local: lamp },
    ),
    sigG: new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.2, 2.6, 0.7),
      fog: false,
    }),
    sigR: new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.8, 0.25, 0.15),
      fog: false,
    }),
  };
  const h = SEG / 2 + 0.06; // a little overlap so curves close
  const parts = {
    lining: [
      box(-h, BED - 0.3, -HALF - 0.3, h, ROOF + 0.3, -HALF, 2),
      box(-h, BED - 0.3, HALF, h, ROOF + 0.3, HALF + 0.3, 2),
      box(-h, ROOF, -HALF, h, ROOF + 0.3, HALF, 2),
      // a walkway ledge along one wall
      box(-h, BED, HALF - 0.75, h, BED + 0.55, HALF, 1.5),
    ],
    bed: [box(-h, BED - 0.1, -HALF, h, BED, HALF, 2.2)],
    rail: [-0.7175, 0.7175].map((z) =>
      box(-h, BED + 0.09, z - 0.036, h, RAIL, z + 0.036),
    ),
    sleeper: [],
    cable: [
      box(-h, 1.9, -HALF + 0.02, h, 1.98, -HALF + 0.12),
      box(-h, 1.7, -HALF + 0.02, h, 1.75, -HALF + 0.1),
      box(-h, 2.2, HALF - 0.12, h, 2.3, HALF - 0.02),
    ],
    lamp: [
      box(
        -0.45,
        lamp.y - 0.07,
        lamp.lat - 0.06,
        0.45,
        lamp.y + 0.07,
        lamp.lat + 0.06,
      ),
    ],
    // two small bulkhead lights per segment on each wall, at the height of the car windows (they streak past)
    marker: [-1.5, 1.5].flatMap((x) => [
      box(x - 0.09, 0.95, -HALF + 0.0, x + 0.09, 1.05, -HALF + 0.05),
      box(x - 0.09, 1.25, HALF - 0.05, x + 0.09, 1.35, HALF),
    ]),
  };
  // every few segments: a refuge alcove (a dark recess in the far wall) and a signal head
  const rare = {
    alcove: [box(-0.8, BED + 0.55, -HALF - 0.29, 0.8, BED + 2.6, -HALF + 0.01)],
    sigBox: [box(-0.12, 0.5, HALF - 0.3, 0.12, 1.15, HALF - 0.12)],
    sigR: [box(-0.06, 0.95, HALF - 0.31, 0.06, 1.07, HALF - 0.3)],
    sigG: [box(-0.06, 0.62, HALF - 0.31, 0.06, 0.74, HALF - 0.3)],
  };
  for (let x = -SEG / 2 + 0.33; x < SEG / 2; x += 0.65)
    parts.sleeper.push(box(x - 0.12, BED, -1.25, x + 0.12, BED + 0.09, 1.25));
  const meshes = {};
  const group = new THREE.Group();
  group.name = 'metro-tunnels';
  for (const [k, list] of Object.entries(parts)) {
    const g = mergeGeometries(list, false);
    const m = new THREE.InstancedMesh(g, mats[k], MAX);
    m.count = 0;
    m.frustumCulled = false;
    m.renderOrder = 12;
    m.name = 'metro-tunnel-' + k;
    group.add(m);
    meshes[k] = m;
  }
  const rareMeshes = {};
  for (const [k, list] of Object.entries(rare)) {
    const m = new THREE.InstancedMesh(
      mergeGeometries(list, false),
      mats[k],
      24,
    );
    m.count = 0;
    m.frustumCulled = false;
    m.renderOrder = 12;
    m.name = 'metro-tunnel-' + k;
    group.add(m);
    rareMeshes[k] = m;
  }
  scene.add(group);

  const P = new THREE.Vector3(),
    A = new THREE.Vector3(),
    B = new THREE.Vector3(),
    X = new THREE.Vector3(),
    Y = new THREE.Vector3(),
    Z = new THREE.Vector3(),
    M = new THREE.Matrix4();
  // windows: [s0, s1] arc ranges to fill; skip(s) = inside a station hall (the hall has its own walls)
  function update(line, windows, skip) {
    let n = 0,
      na = 0,
      ns = 0;
    for (const [s0, s1] of windows) {
      const a = Math.floor(s0 / SEG) * SEG;
      for (let s = a; s < s1 && n < MAX; s += SEG) {
        const c = s + SEG / 2;
        if (skip(c)) continue;
        line.at(c, P);
        line.at(c + SEG / 2, A);
        line.at(c - SEG / 2, B);
        X.subVectors(A, B).normalize(); // along (segment local x)
        Y.set(0, 1, 0);
        Z.crossVectors(X, Y).normalize(); // across
        Y.crossVectors(Z, X).normalize();
        M.makeBasis(X, Y, Z).setPosition(P);
        for (const k in meshes) meshes[k].setMatrixAt(n, M);
        n++;
        const idx = Math.round(s / SEG);
        if (idx % 7 === 0 && na < 24) {
          rareMeshes.alcove.setMatrixAt(na, M);
          na++;
        }
        if (idx % 23 === 5 && ns < 24) {
          for (const k of ['sigBox', 'sigR', 'sigG'])
            rareMeshes[k].setMatrixAt(ns, M);
          ns++;
        }
      }
    }
    for (const k in meshes) {
      meshes[k].count = n;
      meshes[k].instanceMatrix.needsUpdate = true;
    }
    rareMeshes.alcove.count = na;
    for (const k of ['sigBox', 'sigR', 'sigG']) rareMeshes[k].count = ns;
    for (const k in rareMeshes) rareMeshes[k].instanceMatrix.needsUpdate = true;
    group.visible = n > 0;
  }
  return { group, update, mats };
}
