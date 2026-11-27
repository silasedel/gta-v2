// Everglades nov20: the wooden observation tower at a bend of the spring run (user target: a three-story timber
// lookout on the bank, its legs in the shallows, switchback stairs inside the frame, railed decks and a hip roof).
// Code-built from weathered timber (the library has no lookout tower: Watchtower 2 is a 428-tri log stand):
// four 9 x 9 in. corner posts, ring beams and X braces at each story, plank decks, three flights of stairs with
// stringers and treads, balustrades with 2 x 4 balusters, a shingled hip roof. One merged mesh (two materials).
// Walkable: deck and stair colliders (Rapier cuboids), posts are solid. Placed by a finder on the map data near
// Gator Gus (the tour dock, camps.js) — 140-420 m out, a bank point facing a wide fan of water (a bend), so the
// airboat tour passes it; TOWER_AT is the fallback center. game.everglades.parts.tower.spot = { x, z, heading, top }.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash2 } from './region.js';
import { loadModel } from './models.js';

export const TOWER_AT = [-1590, -770];
const W = 4.8, // frame width (post centers)
  STORY = 4.2,
  LEVELS = 3,
  POST = 0.24;

// weathered gray-brown timber: boards with grain lines, checks and darker end streaks
function woodTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#6d5f50';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v =
      Math.sin(y * 0.9) * 6 +
      Math.sin(y * 0.23 + 1.3) * 10 +
      (hash2(y, 3) - 0.5) * 14;
    g.fillStyle = `rgba(${v > 0 ? '150,135,115' : '40,32,26'},${Math.min(0.35, Math.abs(v) / 40)})`;
    g.fillRect(0, y, 256, 1);
  }
  // board seams every 64 px, a few checks (cracks) and knots
  g.fillStyle = 'rgba(25,20,16,0.7)';
  for (let y = 0; y < 256; y += 64) g.fillRect(0, y, 256, 2);
  for (let k = 0; k < 40; k++) {
    const x = hash2(k, 1) * 256,
      y = hash2(k, 2) * 256,
      l = 10 + hash2(k, 3) * 50;
    g.fillStyle = 'rgba(30,24,18,0.45)';
    g.fillRect(x, y, l, 1);
  }
  for (let k = 0; k < 6; k++) {
    g.beginPath();
    g.ellipse(hash2(k, 7) * 256, hash2(k, 8) * 256, 5, 3, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(45,34,25,0.6)';
    g.fill();
  }
  // green-gray algae / weathering wash
  const gr = g.createLinearGradient(0, 0, 256, 256);
  gr.addColorStop(0, 'rgba(90,100,80,0.12)');
  gr.addColorStop(1, 'rgba(60,55,45,0.1)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
function shingleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#3e3a34';
  g.fillRect(0, 0, 128, 128);
  for (let r = 0; r < 8; r++)
    for (let k = 0; k < 6; k++) {
      const x = k * 22 + (r % 2) * 11 + hash2(r, k) * 4;
      const v = 40 + hash2(k, r) * 30;
      g.fillStyle = `rgb(${v + 12},${v + 8},${v})`;
      g.fillRect(x, r * 16, 20, 14);
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// a box with UVs in meters (texture repeats every 1.6 m along the long side), placed by position / rotation
const _o = new THREE.Object3D();
function beam(list, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // face order +x, -x, +y, -y, +z, -z (4 verts each): scale u, v by the face's size
  const dims = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = dims[f];
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      // grain runs along the long axis: rotate the uv so v follows it
      const u = uv.getX(i) * su,
        v = uv.getY(i) * sv;
      if (su >= sv) uv.setXY(i, v / 0.5 + hash2(x, z, f) * 3, u / 1.6);
      else uv.setXY(i, u / 0.5 + hash2(z, x, f) * 3, v / 1.6);
    }
  }
  _o.position.set(x, y, z);
  _o.rotation.set(rx, ry, rz, 'YXZ');
  _o.updateMatrix();
  g.applyMatrix4(_o.matrix);
  list.push(g);
}

// the tower in local space: +z = toward the water (the view), y = 0 at the bank
function buildTowerGeo(legs) {
  const wood = [],
    roof = [],
    h = W / 2;
  const top = STORY * LEVELS;
  // corner posts (from the mud / water bottom to the roof plate), mid posts on the long sides
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const base = legs[(sx > 0 ? 1 : 0) + (sz > 0 ? 2 : 0)];
      const L = top + 2.6 - base;
      beam(wood, POST, L, POST, sx * h, base + L / 2, sz * h);
    }
  for (let lv = 1; lv <= LEVELS; lv++) {
    const y = lv * STORY;
    // ring beams and joists, the plank deck (stairwell open on one side of the lower decks)
    for (const s of [-1, 1]) {
      beam(wood, W + 0.5, 0.26, 0.12, 0, y - 0.2, s * (h + 0.04));
      beam(wood, 0.12, 0.26, W + 0.5, s * (h + 0.04), y - 0.2, 0);
    }
    const well = lv < LEVELS;
    for (let k = 0; k < 18; k++) {
      const z = -h - 0.2 + (k + 0.5) * ((W + 0.4) / 18);
      if (well && z < -h + 1.7) {
        beam(wood, W * 0.55, 0.05, (W + 0.4) / 18 - 0.02, h * 0.45 + 0.2, y, z);
        continue;
      }
      beam(wood, W + 0.4, 0.05, (W + 0.4) / 18 - 0.02, 0, y, z);
    }
    // balustrade: top rail, mid rail, balusters every 0.32 m (gap left at the stair head)
    for (const side of [0, 1, 2, 3]) {
      const ry = (side * Math.PI) / 2,
        c = Math.cos(ry),
        s = Math.sin(ry);
      const px = (x, z) => [x * c + z * s, -x * s + z * c];
      const [rx, rz] = px(0, h + 0.15);
      beam(wood, W + 0.3, 0.09, 0.14, rx, y + 1.05, rz, 0, ry);
      beam(wood, W + 0.3, 0.06, 0.06, rx, y + 0.55, rz, 0, ry);
      for (let k = 0; k <= 14; k++) {
        const along = -h + (k / 14) * W;
        const [bx, bz] = px(along, h + 0.15);
        beam(wood, 0.05, 1.0, 0.05, bx, y + 0.53, bz, 0, ry);
      }
    }
    // X braces between this story and the one below, on all four faces
    for (const side of [0, 1, 2, 3]) {
      const ry = (side * Math.PI) / 2,
        c = Math.cos(ry),
        s = Math.sin(ry);
      const cx = h * s,
        cz = h * c;
      const len = Math.hypot(W, STORY - 0.4),
        ang = Math.atan2(STORY - 0.4, W);
      for (const d of [-1, 1])
        beam(
          wood,
          len,
          0.16,
          0.07,
          cx * 1.03,
          y - STORY / 2,
          cz * 1.03,
          0,
          ry,
          d * ang,
        );
    }
  }
  // stairs: a flight per story along the -z inner side, switching direction each level
  for (let lv = 0; lv < LEVELS; lv++) {
    const y0 = lv * STORY,
      y1 = y0 + STORY,
      dir = lv % 2 ? -1 : 1;
    const run = W - 1.0,
      steps = 14,
      zc = -h + 0.85,
      ang = Math.atan2(STORY, run),
      len = Math.hypot(run, STORY);
    for (const sz of [-0.5, 0.5])
      beam(
        wood,
        len,
        0.28,
        0.07,
        0,
        (y0 + y1) / 2 - 0.15,
        zc + sz * 1.3,
        0,
        0,
        dir * ang,
      );
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps;
      beam(wood, 0.3, 0.05, 1.25, dir * (t - 0.5) * run, y0 + t * STORY, zc);
    }
    // a hand rail on the open side
    beam(
      wood,
      len,
      0.07,
      0.07,
      0,
      (y0 + y1) / 2 + 0.85,
      zc + 0.68,
      0,
      0,
      dir * ang,
    );
  }
  // roof: plate, four hip faces of shingles
  const ry = top + 2.6;
  for (const s of [-1, 1]) {
    beam(wood, W + 0.6, 0.22, 0.16, 0, ry, s * (h + 0.05));
    beam(wood, 0.16, 0.22, W + 0.6, s * (h + 0.05), ry, 0);
  }
  const hip = new THREE.ConeGeometry((W + 1.6) * 0.72, 1.7, 4, 1, true);
  hip.rotateY(Math.PI / 4);
  hip.translate(0, ry + 0.95, 0);
  {
    const p = hip.attributes.position,
      uv = hip.attributes.uv;
    for (let i = 0; i < p.count; i++)
      uv.setXY(i, (p.getX(i) + p.getZ(i)) * 0.6, p.getY(i) * 1.4);
  }
  roof.push(hip);
  const cap = new THREE.BoxGeometry(0.3, 0.3, 0.3);
  cap.translate(0, ry + 1.85, 0);
  roof.push(cap);
  const toNI = (g) => (g.index ? g.toNonIndexed() : g);
  return {
    wood: mergeGeometries(wood.map(toNI)),
    roof: mergeGeometries(roof.map(toNI)),
    top,
  };
}

export function createTower(game, G) {
  const stats = { built: false, at: null };
  const spot = { x: 0, z: 0, heading: 0, top: 0, found: false };
  let group = null,
    bodies = [],
    finder = null,
    tried = false;
  const woodMat = new THREE.MeshStandardMaterial({
    name: 'gl7TowerWood',
    map: woodTexture(),
    color: 0xb9ad9c,
    roughness: 0.92,
    metalness: 0,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    name: 'gl7TowerRoof',
    map: shingleTexture(),
    roughness: 0.9,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  // the user's observation tower (Nov 21 inbox, everglades/observation_tower.glb, tools/v2/library/tower.py: 18 m so the
  // lookout clears the hammock canopy,
  // galvanized lattice legs, a timber shaft and lookout, tin roof) replaces the code-built tower at the same spot;
  // ?libswap=0 = the code tower. Climbable by the stairs climb() adds up its axis.
  let towerTpl = null;
  if (!(
    typeof location !== 'undefined' && /[?&]libswap=0\b/.test(location.search)
  ))
    loadModel('everglades/observation_tower.glb').then((s) => (towerTpl = s));
  // a bank point in a ring around the center whose front (+z) half stands in shallow water, its back on dry land,
  // facing the widest fan of open water (the outside of a bend)
  function* find(tx, tz, r0, r1) {
    let best = null,
      bs = -1e9;
    for (let r = r0; r <= r1; r += 6) {
      for (let a = 0; a < 24; a++) {
        const an = (a / 24) * Math.PI * 2,
          x = tx + Math.cos(an) * r,
          z = tz + Math.sin(an) * r;
        if (G.isWater(x, z) || !G.inGlades(x, z)) continue;
        const tw = G.towardWater(x, z, 10);
        if (!tw) continue;
        const fx = x + tw[0] * 3.5,
          fz = z + tw[1] * 3.5;
        if (!G.isWater(fx, fz) || G.isWater(x - tw[0] * 6, z - tw[1] * 6))
          continue;
        // open view: water 20-120 m out ahead and across a +-50 degree fan
        let view = 0;
        const h0 = Math.atan2(tw[0], tw[1]);
        for (const dh of [-0.87, -0.44, 0, 0.44, 0.87])
          for (let d = 20; d <= 120; d += 20)
            if (G.isWater(x + Math.sin(h0 + dh) * d, z + Math.cos(h0 + dh) * d))
              view++;
        const score =
          view * 4 -
          Math.abs(r - (r0 + r1) / 2) * 0.03 -
          (G.roadDist(x, z, 40) < 14 ? 60 : 0);
        if (score > bs) {
          bs = score;
          best = [x + tw[0] * 1.2, z + tw[1] * 1.2, Math.atan2(tw[0], tw[1])];
        }
      }
      yield;
    }
    return best;
  }
  // the model on the spot: its feet on the lowest bank under them, the ones over water just below the surface
  function buildModel(x, z, hd) {
    const c = Math.cos(hd),
      s = Math.sin(hd);
    let y0 = Infinity;
    for (const [lx, lz] of [
      [-3.6, -3.6],
      [3.6, -3.6],
      [-3.6, 3.6],
      [3.6, 3.6],
    ])
      // a foot over water only needs to reach under the surface (the bed can be a deep channel)
      y0 = Math.min(
        y0,
        Math.max(
          G.SEA - 0.3,
          G.ground(x + lx * c + lz * s, z - lx * s + lz * c),
        ),
      );
    y0 -= 0.08;
    group = towerTpl.clone(true);
    group.name = 'gl7Tower';
    group.position.set(x, y0, z);
    group.rotation.y = hd;
    group.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    group.updateMatrixWorld(true);
    game.scene.add(group);
    spot.top = y0 + MODEL_FLOOR; // the lookout floor
    climb(x, y0, z, hd);
    stats.built = true;
    stats.model = true;
    stats.at = [Math.round(x), Math.round(z)];
  }
  // ---- the climb (the model's shaft is closed and its only stair is a ladder): a switchback of wooden flights up the
  // tower's axis, from the ground between the lattice legs through the shaft to the lookout floor. The flights are
  // drawn (treads and stringers in the code tower's weathered timber) and walkable (one tilted ramp collider each, 37
  // degrees, under the kinematic controller's 50 degree climb limit), with landings at both ends; the shaft gets thin wall
  // colliders so nobody steps out through its boards, the lookout a floor round the stair well, rails round the well
  // and the deck, and the legs a post each. Local frame: the model's (+z the water side), y up from its feet.
  const MODEL_FLOOR = 11.6, // the lookout's floorboards (measured on the model)
    FLIGHTS = 7,
    RUN = 2.0, // a flight's length along z (-1 .. +1)
    LANE = 1.3, // a flight's width
    LX = 0.75; // the lanes' centers at x = -LX (flights going +z) and +LX (going -z)
  function climb(x, y0, z, hd) {
    const rise = MODEL_FLOOR / FLIGHTS,
      ang = Math.atan2(rise, RUN),
      len = Math.hypot(RUN, rise);
    const parts = [];
    const box = (w, h, d, lx, ly, lz, rx = 0) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.applyMatrix4(
        new THREE.Matrix4().compose(
          new THREE.Vector3(lx, ly, lz),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)),
          new THREE.Vector3(1, 1, 1),
        ),
      );
      parts.push(g);
    };
    const cols = []; // [lx, ly, lz, hx, hy, hz, rx]
    for (let k = 0; k < FLIGHTS; k++) {
      const up = k % 2 === 0, // even flights climb toward +z on the -x lane
        cx = up ? -LX : LX,
        yA = k * rise;
      // ramp collider along the flight (rx tilts it: +z end up for even flights)
      cols.push([
        cx,
        yA + rise / 2 - 0.05,
        0,
        LANE / 2,
        0.05,
        len / 2,
        up ? -ang : ang,
      ]);
      // drawn: two stringers and the treads
      for (const sx of [-1, 1])
        box(
          0.05,
          0.22,
          len,
          cx + (sx * LANE) / 2,
          yA + rise / 2 - 0.05,
          0,
          up ? -ang : ang,
        );
      const steps = Math.round(rise / 0.19);
      for (let t = 0; t < steps; t++) {
        const f = (t + 0.5) / steps,
          zz = (up ? -1 : 1) * (RUN / 2 - f * RUN);
        box(
          LANE - 0.06,
          0.045,
          RUN / steps + 0.04,
          cx,
          yA + (t + 1) * (rise / steps) - 0.02,
          zz,
        );
      }
      // the landing at its top end, across both lanes
      const lz = up ? RUN / 2 + 0.25 : -RUN / 2 - 0.25,
        ly = yA + rise;
      if (k < FLIGHTS - 1) {
        cols.push([0, ly - 0.05, lz, LANE + 0.1, 0.05, 0.25]);
        box(LANE * 2 + 0.2, 0.06, 0.5, 0, ly - 0.03, lz);
      }
    }
    // the bottom landing at the foot of the first flight
    cols.push([-LX, -0.05, -RUN / 2 - 0.3, LANE / 2, 0.08, 0.3]);
    const geo = mergeGeometries(
      parts.map((g) => g.toNonIndexed()),
      false,
    );
    geo.computeVertexNormals();
    const stairs = new THREE.Mesh(geo, woodMat);
    stairs.castShadow = true;
    stairs.receiveShadow = true;
    stairs.name = 'gl7TowerStairs';
    group.add(stairs);
    // lookout floor round the well (well: x -1.45 .. 1.45, z -1.55 .. 1.05; the top flight lands at z +1)
    const F = MODEL_FLOOR,
      D = 2.95;
    cols.push([0, F - 0.06, (1.05 + D) / 2, D, 0.06, (D - 1.05) / 2]); // the water side, past the stair's top
    cols.push([0, F - 0.06, (-D - 1.55) / 2, D, 0.06, (D - 1.55) / 2]); // the back
    cols.push([(-D - 1.45) / 2, F - 0.06, -0.25, (D - 1.45) / 2, 0.06, 1.3]); // the -x side
    cols.push([(D + 1.45) / 2, F - 0.06, -0.25, (D - 1.45) / 2, 0.06, 1.3]); // the +x side
    // rails: round the deck, and round the well except where the top flight comes up (x < 0 at z +1)
    for (const [lx, lz, hx, hz] of [
      [0, D + 0.05, D, 0.04],
      [0, -D - 0.05, D, 0.04],
      [D + 0.05, 0, 0.04, D],
      [-D - 0.05, 0, 0.04, D],
      [0, -1.6, 1.5, 0.04],
      [-1.5, -0.25, 0.04, 1.3],
      [1.5, -0.25, 0.04, 1.3],
      [0.75, 1.1, 0.75, 0.04],
    ])
      cols.push([lx, F + 0.55, lz, hx, 0.55, hz]);
    // the shaft's boards (5.0 .. 11.5 m, +-1.62) and the lattice legs
    for (const [lx, lz, hx, hz] of [
      [0, 1.62, 1.62, 0.04],
      [0, -1.62, 1.62, 0.04],
      [1.62, 0, 0.04, 1.62],
      [-1.62, 0, 0.04, 1.62],
    ])
      cols.push([lx, 8.25, lz, hx, 3.25, hz]);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        cols.push([sx * 2.75, 1.6, sz * 2.75, 0.14, 1.6, 0.14]);
    const Wd = game.world,
      RP = game.RAPIER;
    if (!Wd || !RP) return;
    const c = Math.cos(hd),
      s = Math.sin(hd),
      q = new THREE.Quaternion(),
      e = new THREE.Euler();
    for (const [lx, ly, lz, hx, hy, hz, rx = 0] of cols) {
      e.set(rx, hd, 0, 'YXZ');
      q.setFromEuler(e);
      try {
        const b = Wd.createRigidBody(
          RP.RigidBodyDesc.fixed()
            .setTranslation(x + lx * c + lz * s, y0 + ly, z - lx * s + lz * c)
            .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
        );
        Wd.createCollider(RP.ColliderDesc.cuboid(hx, hy, hz), b);
        bodies.push(b);
      } catch (err) {
        /* physics not ready: the tower is still drawn */
      }
    }
    stats.climb = {
      flights: FLIGHTS,
      rise: +rise.toFixed(2),
      deg: +((ang * 180) / Math.PI).toFixed(1),
      colliders: cols.length,
    };
  }
  function build() {
    const [x, z, hd] = [spot.x, spot.z, spot.heading];
    if (towerTpl) return buildModel(x, z, hd);
    const c = Math.cos(hd),
      s = Math.sin(hd),
      h = W / 2;
    // each leg goes down to the bed under it (front legs in the water)
    const legs = [];
    for (const sz of [-1, 1])
      for (const sx of [-1, 1]) {
        const lx = sx * h,
          lz = sz * h;
        const wx = x + lx * c + lz * s,
          wz = z - lx * s + lz * c;
        legs[(sx > 0 ? 1 : 0) + (sz > 0 ? 2 : 0)] =
          Math.min(0, G.ground(wx, wz) - G.ground(x, z)) - 0.4;
      }
    const geo = buildTowerGeo(legs);
    group = new THREE.Group();
    group.name = 'gl7Tower';
    const y0 = Math.max(G.ground(x, z), G.SEA + 0.1);
    group.position.set(x, y0, z);
    group.rotation.y = hd;
    for (const [g, m] of [
      [geo.wood, woodMat],
      [geo.roof, roofMat],
    ]) {
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    group.updateMatrixWorld(true);
    game.scene.add(group);
    spot.top = y0 + geo.top;
    colliders(x, y0, z, hd);
    stats.built = true;
    stats.at = [Math.round(x), Math.round(z)];
  }
  // decks, stair ramps and the corner posts (the tower can be climbed on foot)
  function colliders(x, y0, z, hd) {
    const Wd = game.world,
      RP = game.RAPIER;
    if (!Wd || !RP) return;
    const q = new THREE.Quaternion(),
      e = new THREE.Euler();
    const add = (lx, ly, lz, hx, hy, hz, rz = 0) => {
      const c = Math.cos(hd),
        s = Math.sin(hd);
      e.set(0, hd, rz, 'YXZ');
      q.setFromEuler(e);
      try {
        const b = Wd.createRigidBody(
          RP.RigidBodyDesc.fixed()
            .setTranslation(x + lx * c + lz * s, y0 + ly, z - lx * s + lz * c)
            .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
        );
        Wd.createCollider(RP.ColliderDesc.cuboid(hx, hy, hz), b);
        bodies.push(b);
      } catch (err) {
        /* physics not ready: the tower is still drawn */
      }
    };
    const h = W / 2;
    for (let lv = 1; lv <= LEVELS; lv++) {
      const y = lv * STORY;
      if (lv < LEVELS) add(0, y - 0.05, 0.72, h + 0.1, 0.06, 1.68);
      else {
        add(0, y - 0.05, 0, h, 0.06, h);
        add(0, y + 0.55, -h - 0.15, h, 0.5, 0.05);
      }
      // rails as low walls so nobody walks off
      add(0, y + 0.55, h + 0.15, h, 0.5, 0.05);
      add(h + 0.15, y + 0.55, 0, 0.05, 0.5, h);
      add(-h - 0.15, y + 0.55, 0, 0.05, 0.5, h);
    }
    for (let lv = 0; lv < LEVELS; lv++) {
      const dir = lv % 2 ? -1 : 1,
        run = W - 1.0,
        ang = Math.atan2(STORY, run);
      add(
        0,
        lv * STORY + STORY / 2,
        -h + 0.85,
        Math.hypot(run, STORY) / 2,
        0.05,
        0.62,
        dir * ang,
      );
    }
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        add(sx * h, STORY * 1.5, sz * h, 0.13, STORY * 1.5 + 1, 0.13);
  }
  function drop() {
    if (group) {
      game.scene.remove(group);
      group.traverse((o) => o.geometry?.dispose?.());
      group = null;
    }
    for (const b of bodies) {
      try {
        game.world.removeRigidBody(b);
      } catch (e) {
        /* */
      }
    }
    bodies = [];
    stats.built = false;
  }
  let chkT = 0,
    waitT = 0;
  function update(dt, cam, active, player) {
    if (finder) {
      const r = finder.next();
      if (r.done) {
        finder = null;
        if (r.value) {
          [spot.x, spot.z, spot.heading] = r.value;
          spot.found = true;
          // (Nov 21) no hammock tree through the lookout: trees and shrubs kept 8 m off the footprint (ground cover
          // still grows), and a 60 degree sightline toward the open water kept clear of tall growth out to 40 m
          if (!/[?&]towerclear=0\b/.test(globalThis.location?.search || '')) {
            const V = game.vegetation;
            V?.block?.({ x: spot.x, z: spot.z, r: 8, treesOnly: true });
            V?.block?.({ x: spot.x, z: spot.z, r: 40, dir: spot.heading, half: Math.PI / 6, treesOnly: true });
          }
        }
      }
      return;
    }
    if ((chkT -= dt) > 0) return;
    chkT = 1;
    const p = player || cam;
    const gus = game.everglades?.parts?.camps?.sites?.find(
      (s) => s.id === 'gator_gus' && s.dW !== undefined,
    );
    const c = gus ? [gus.x, gus.z] : TOWER_AT;
    if (!spot.found) {
      // Gator Gus is known at startup (camps.js site hints); TOWER_AT only if it is missing from the map
      if (!tried && (gus || (waitT += 1) > 20)) {
        tried = true;
        finder = gus ? find(c[0], c[1], 140, 420) : find(c[0], c[1], 0, 220);
      }
      return;
    }
    const d = Math.hypot(p.x - spot.x, p.z - spot.z);
    const ready =
      !game.city.collidersReadyAt || game.city.collidersReadyAt(spot.x, spot.z);
    if (!group && d < 900 && ready) build();
    else if (group && d > 1200) drop();
  }
  return { update, stats, spot };
}
