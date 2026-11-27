// SOUTHLINE METRO (Nov 20 rework): a real underground line you walk into and ride.
//   Airport (Terminal Dr) - Little Havana - Downtown - South Beach.
// Street: the user's subway stair kiosk (Street Props Pack 2, re-signed SOUTHLINE) on the sidewalk. Its stairs lead down to
//   a ticket concourse and a second flight onto an island platform 7.6 m under the street (station.js). No fade, no
//   teleport, no button: the station is really there, under the entrance. While the player is inside the metro the
//   player's collision only sees metro colliders (game.playerColliderFilter, main.js), which opens the street ground over
//   the stairwell and lets the tunnels pass under the safety floor.
// Line (line.js): one closed loop through the four stations, right-hand running, balloon loops past both ends; four
//   trains follow one timetable (dwell 24 s, 80 km/h, 1.15 m/s^2). Trains near the camera get a mesh (train.js): two
//   articulated cars from the user's Subway 1 kit, each a fixed Rapier body moved every physics step.
// Boarding is walking: at a stop the platform screen doors and the car doors on the platform side slide fully open; walk
//   in, walk around, ride (the player is carried in the car's frame, game.carryPlayer), walk out at the next station. The
//   fare is a ticket from the concourse machines, scanned at the turnstiles (fare.js). Riders and platform people: riders.js.
// Flag: on by default; ?metro=0 disables, ?metro=old runs the previous metro (metro.old.js: kiosk prompt + fade).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  PLAT_Y,
  DEPTH,
  KX,
  KZ,
  HALL,
  TRACK_Z,
  STOP_X,
  CAR_GAP,
  DOORS_Z,
  DOOR_HALF,
  stationFrame,
  buildLine,
  buildSchedule,
} from './line.js';
import {
  buildStation,
  LIGHT_ROWS,
  PSD_DOORS,
  STAIR,
  CORR,
  CONC,
} from './station.js';
import { prepareTrainKit, makeTrain, CAR } from './train.js';
import { createTunnels } from './tunnel.js';
import { createRiders } from './riders.js';
import { RIG, metroEnv, attachEnv, fromGltf } from './mat.js';
import { roundel, canvasTex, canvas, drawNameSign } from './art.js';
import { createStreetCut } from './streetCut.js';
import { createFare } from './fare.js';
import { createGuards } from './guards.js';
import { createTracks } from './tracks.js';
import { createRideSeat } from './rideSeat.js';
import { say as saySub } from '../../activities/common.js';
import { loadStyles, planFor, kelvinRGB } from './stationPlans.js';
import { help as kitHelp } from '../../jobs/kit.js';

export const order = 175;
const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
const URL_OF = (n) => BASE + 'assets/metro/' + n + '.glb';

// line order; x, z = the district spot the entrance is placed near (beside the nearest road)
export const METRO_STATIONS = [
  {
    id: 'airport',
    name: 'Airport',
    sub: 'Terminal Dr',
    x: -650,
    z: 1230,
    flip: true,
  },
  { id: 'havana', name: 'Little Havana', sub: 'NW 10th Ave', x: -655, z: -55 },
  {
    id: 'downtown',
    name: 'Downtown',
    sub: 'NE 1st St',
    x: 620,
    z: -100,
    flip: true,
  },
  {
    id: 'sobe',
    name: 'South Beach',
    sub: '8th St',
    x: 2400,
    z: 605,
    flip: true,
  },
];
const N_TRAINS = 4;
const BUILD_R = 520; // build a station within this distance of the player (m)
const MESH_R = 420; // trains this close to the camera get a mesh while the camera is underground

function flagOn() {
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('metro')) return q.get('metro') !== '0';
  } catch (e) {
    /* */
  }
  return true;
}

// ?metro=old: the r2 metro (prompt at the kiosk, fade into a separate station) as a fallback
function wantsOld() {
  try {
    return new URLSearchParams(location.search).get('metro') === 'old';
  } catch (e) {
    return false;
  }
}

export async function initV2(game) {
  if (!flagOn()) return;
  if (wantsOld()) {
    const old = await import('./metro.old.js');
    return old.initV2(game);
  }
  const { scene, world, RAPIER } = game;
  const city = game.city;
  if (!city) return;
  // every station its own look (stationPlans.js + the style kit)
  await loadStyles(BASE);
  const loader = new GLTFLoader();
  const load = (n) =>
    new Promise((res) =>
      loader.load(
        URL_OF(n),
        (g) => res(g.scene),
        undefined,
        (e) => {
          console.warn('[metro] load failed', n, e);
          res(null);
        },
      ),
    );
  const S = {
    stations: [],
    mode: 'street',
    here: -1,
    busy: false,
    root: null,
    kit: { station: new THREE.Group() },
    T: { phase: 'away', t: 0, wait: 30, s: 0 },
    inMetro: false,
    cameraInside: false,
    playerCar: null,
    clock: 0,
    phase: 0,
  };
  S.kit.station.name = 'metro-kit-anchor';
  game.metro = S;
  const handles = new Set(); // every metro collider (the player's filter keeps only these while inside)
  const phys = { world, RAPIER };

  // ---- entrance placement: beside the nearest road, stair head along the street (unchanged from r2)
  const rg = city.roadGraph || city.data?.roadGraph;
  const local2world = (s, lx, lz) => {
    const c = Math.cos(s.yaw),
      sn = Math.sin(s.yaw);
    return { x: s.kx + lx * c + lz * sn, z: s.kz - lx * sn + lz * c };
  };
  // the kiosk on the sidewalk of a road edge, on the side of st.flip; null when that spot (kiosk, its landing or the
  // stair foot) is not dry street-level land (the map is rebuilt now and then: never put an entrance in the bay)
  function siteOn(st, r, flip) {
    const dx = r.dir.x,
      dz = r.dir.z;
    let nx = -dz,
      nz = dx;
    if ((st.x - r.point.x) * nx + (st.z - r.point.z) * nz < 0 !== flip) {
      nx = -nx;
      nz = -nz;
    }
    const off = r.edge.width / 2 + (st.off ?? 2.9);
    const out = {
      ...st,
      kx: r.point.x + nx * off,
      kz: r.point.z + nz * off,
      yaw: Math.atan2(dx, dz),
      root: null,
      gy: NaN,
    };
    for (const lz of [-4, 0, 4.9]) {
      const p = local2world(out, 0, lz);
      if (city.isWater?.(p.x, p.z)) return null;
      const g = city.groundHeightAt?.(p.x, p.z);
      if (Number.isFinite(g) && g < -0.05) return null;
    }
    return out;
  }
  function site(st) {
    // the nearest road edge first, then edges found from points on rings around the district spot
    const tries = [[st.x, st.z]];
    for (const rad of [40, 90, 160])
      for (let k = 0; k < 8; k++)
        tries.push([
          st.x + Math.sin(k * 0.785) * rad,
          st.z + Math.cos(k * 0.785) * rad,
        ]);
    for (const [x, z] of tries) {
      let r = null;
      try {
        r = rg?.nearestEdge?.(x, z, null, 300);
      } catch (e) {
        r = null;
      }
      if (!r || r.edge.bridge || r.edge.elevated) continue;
      // mid-block: well clear of the corners and their crosswalks
      const L = r.edge.length || 0;
      if (!(r.s > 24 && L - r.s > 24)) continue;
      const s = siteOn(st, r, !!st.flip) || siteOn(st, r, !st.flip);
      if (s) return s;
    }
    console.warn('[metro] no dry street spot for', st.name);
    return { ...st, kx: st.x, kz: st.z, yaw: 0, root: null, gy: NaN };
  }
  for (const st of METRO_STATIONS) S.stations.push(site(st));
  const landing = (s) => local2world(s, 0, 4.9);

  // ---- map blips (minimap + pause map)
  const blipImg = roundel();
  const blips = S.stations.map((s) => ({
    x: s.kx,
    z: s.kz,
    kind: 'metro',
    label: 'Southline: ' + s.name,
    prio: 84,
    draw(g, x, y, k = 1) {
      const r = 8 * k;
      g.drawImage(blipImg, x - r, y - r, r * 2, r * 2);
    },
  }));
  game.mapBlips = (game.mapBlips || []).concat(blips);

  // ---- the line (needs every entrance's ground height)
  let line = null,
    sched = null,
    frames = null;
  function tryLine() {
    if (line) return true;
    for (const s of S.stations) {
      if (!Number.isFinite(s.gy)) {
        const g = city.groundHeightAt?.(s.kx, s.kz);
        if (!Number.isFinite(g)) return false;
        s.gy = g;
      }
    }
    frames = S.stations.map((s) => stationFrame(s));
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i].obj;
      f.name = 'metro-frame-' + S.stations[i].id;
      scene.add(f);
    }
    const t0 = performance.now();
    line = buildLine(S.stations, frames, city);
    sched = buildSchedule(line, { last: S.stations.length - 1 });
    // spread the trains over the lap; start the clock so the first train is mid-run
    S.phase = 37;
    console.info(
      `[metro] line ${(line.L / 1000).toFixed(2)} km, ${line.stops.length} stops, lap ${(sched.T / 60).toFixed(1)} min,`,
      `${(performance.now() - t0).toFixed(0)} ms`,
    );
    return true;
  }

  // ---- street kiosks
  // the street opening over each stairwell (the city's street meshes are cut there: streetCut.js)
  const streetCut = createStreetCut(scene);
  let kioskProto = null;
  load('entrance').then((ent) => {
    if (!ent) return;
    let cut = 0;
    ent.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.renderOrder = 11;
      const m = o.material;
      if (m && /Glass/i.test(m.name || '')) {
        m.transparent = true;
        m.opacity = 0.35;
        m.depthWrite = false;
      }
      // open the stairwell's bottom end wall (below the street) so the stair runs on into the fare-gate passage
      if (m && /Base/i.test(m.name || '')) cut += cutEndWall(o);
    });
    console.info('[metro] kiosk end wall: removed', cut, 'triangles');
    kioskProto = ent;
  });
  function cutEndWall(mesh) {
    const g = mesh.geometry;
    if (!g.index) return 0;
    const P = g.attributes.position,
      I = g.index.array;
    const keep = [];
    const a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      c = new THREE.Vector3(),
      n = new THREE.Vector3();
    let removed = 0;
    for (let i = 0; i < I.length; i += 3) {
      a.fromBufferAttribute(P, I[i]);
      b.fromBufferAttribute(P, I[i + 1]);
      c.fromBufferAttribute(P, I[i + 2]);
      const cz = (a.z + b.z + c.z) / 3,
        cy = (a.y + b.y + c.y) / 3,
        cx = (a.x + b.x + c.x) / 3;
      n.subVectors(b, a).cross(c.clone().sub(a)).normalize();
      if (cz < -3.3 && cy < -0.2 && Math.abs(cx) < 2.4 && Math.abs(n.z) > 0.7) {
        removed++;
        continue;
      }
      keep.push(I[i], I[i + 1], I[i + 2]);
    }
    if (removed) g.setIndex(keep);
    return removed;
  }
  // street grime around an entrance: a soft worn band where the sidewalk meets the kiosk, darker at the stair mouth (foot
  // traffic), a few gum spots and a wet stain; a decal on the pavement, drawn just above it
  let grimeTex = null;
  function makeGrime() {
    if (!grimeTex) {
      const c = canvas(512, 1024);
      const g = c.getContext('2d');
      g.clearRect(0, 0, 512, 1024);
      // the kiosk footprint in the canvas: x +-2.3 m, z -3.8 .. 4.0 m over a 6.4 x 12.8 m decal (80 px per m)
      const X = (m) => 256 + m * 80,
        Z = (m) => 512 - m * 80;
      const blob = (x, z, r, a) => {
        const gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * 80);
        gr.addColorStop(0, `rgba(30,26,22,${a})`);
        gr.addColorStop(1, 'rgba(30,26,22,0)');
        g.fillStyle = gr;
        g.fillRect(X(x) - r * 80, Z(z) - r * 80, r * 160, r * 160);
      };
      // worn band hugging the kiosk walls
      for (let z = -3.8; z <= 3.3; z += 0.35) {
        blob(-2.35, z, 0.55, 0.22);
        blob(2.35, z, 0.55, 0.22);
      }
      for (let x = -2.3; x <= 2.3; x += 0.35) blob(x, -3.9, 0.55, 0.2);
      // foot traffic at the stair mouth
      for (let k = 0; k < 40; k++)
        blob((Math.random() - 0.5) * 3.6, 4.1 + Math.random() * 1.8, 0.5, 0.12);
      blob(0, 4.4, 1.6, 0.18);
      // a wet stain and gum spots
      blob(1.9, 5.2, 0.7, 0.16);
      g.fillStyle = 'rgba(40,38,36,0.55)';
      for (let k = 0; k < 26; k++) {
        g.beginPath();
        g.arc(
          X((Math.random() - 0.5) * 5),
          Z(3.9 + Math.random() * 2.2),
          2 + Math.random() * 3,
          0,
          7,
        );
        g.fill();
      }
      // keep the kiosk footprint itself clear (its own walls and landing are there)
      g.clearRect(X(-2.27), Z(3.96), 4.54 * 80, 7.7 * 80);
      grimeTex = canvasTex(c);
    }
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 12.8).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({
        map: grimeTex,
        transparent: true,
        depthWrite: false,
        roughness: 0.95,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    m.position.set(0, 0.0, 0);
    m.renderOrder = 3;
    m.receiveShadow = true;
    m.name = 'metro-grime';
    return m;
  }
  function placeKiosk(i) {
    const s = S.stations[i];
    if (s.root || !kioskProto || !frames) return;
    const root = new THREE.Group();
    root.name = 'metro-kiosk-' + s.id;
    root.position.set(s.kx, s.gy + 0.02, s.kz);
    root.rotation.y = s.yaw;
    root.add(kioskProto.clone(true));
    // open the street over the stairwell (kiosk local: the well x +-1.66, z -3.2 .. 2.66) and under the stair's top
    // landing (x +-2.05, z 2.65 .. 3.95, at street level: the sidewalk must not z-fight it)
    streetCut.add(root, 0, -0.27, 1.66, 2.93);
    streetCut.add(root, 0, 3.3, 2.06, 0.66);
    root.add(makeGrime());
    // totem: roundel + station name at the stair head
    const tot = new THREE.Group();
    tot.position.set(2.0, 0, 4.6);
    root.add(tot);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 3.1, 10),
      new THREE.MeshStandardMaterial({
        color: 0x2a2a2e,
        roughness: 0.45,
        metalness: 0.8,
      }),
    );
    pole.position.y = 1.55;
    tot.add(pole);
    const discT = canvasTex(roundel());
    const disc = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.9),
      new THREE.MeshBasicMaterial({
        map: discT,
        transparent: true,
        side: THREE.DoubleSide,
        toneMapped: false,
        color: 0xe6e6e6,
      }),
    );
    disc.position.y = 3.25;
    tot.add(disc);
    const nc = canvas(1024, 256);
    drawNameSign(nc.getContext('2d'), 1024, 256, s.name, s.sub);
    const nm = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.475),
      new THREE.MeshStandardMaterial({
        map: canvasTex(nc),
        side: THREE.DoubleSide,
        roughness: 0.4,
      }),
    );
    nm.position.set(0, 2.45, 0);
    tot.add(nm);
    scene.add(root);
    s.root = root;
  }

  // ---- stations (built near the player, a few ms per frame)
  const built = new Map(); // i -> { group, body, psd, psdCols, waiting, benchX }
  let building = null;
  let props = null,
    propsP = null;
  function loadProps() {
    if (propsP) return propsP;
    propsP = Promise.all([load('props')]).then(([p]) => {
      const out = {};
      p?.traverse((o) => {
        if (o.isMesh && /^prop_/.test(o.name)) {
          o.material = fromGltf(o.material);
          o.renderOrder = 12;
          out[o.name.slice(5)] = o;
        }
      });
      props = out;
      return out;
    });
    return propsP;
  }
  function startBuild(i) {
    const s = S.stations[i];
    const n = S.stations.length;
    building = {
      i,
      gen: buildStation({
        st: s,
        i,
        stations: S.stations,
        frame: frames[i],
        props,
        upTrack: line.upTrack[i],
        destUp: S.stations[n - 1].name,
        destDown: S.stations[0].name,
        style: planFor(s.id).styleData,
      }),
    };
  }
  function stepBuild(budgetMs) {
    if (!building) return;
    const t0 = performance.now();
    for (;;) {
      const r = building.gen.next();
      if (r.done) {
        finishBuild(building.i, r.value);
        building = null;
        return;
      }
      if (performance.now() - t0 > budgetMs) return;
    }
  }
  function finishBuild(i, b) {
    const f = frames[i];
    f.obj.add(b.group);
    b.group.visible = false;
    // colliders: one fixed body in the station frame
    const q = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      f.yaw,
    );
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(f.origin.x, f.origin.y, f.origin.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
    );
    for (const c of b.cols) {
      const d = RAPIER.ColliderDesc.cuboid(c.h[0], c.h[1], c.h[2])
        .setTranslation(c.c[0], c.c[1], c.c[2])
        .setFriction(0.8);
      if (c.rotZ) {
        const rq = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 0, 1),
          c.rotZ,
        );
        d.setRotation({ x: rq.x, y: rq.y, z: rq.z, w: rq.w });
      }
      handles.add(world.createCollider(d, body).handle);
    }
    const psdCols = b.psd.cols.map((p) => {
      const c = world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.86, 1.3, 0.08).setTranslation(
          p.x,
          PLAT_Y + 1.3,
          p.z,
        ),
        body,
      );
      handles.add(c.handle);
      return { ...p, c };
    });
    const benchX = [];
    for (let x = -57.5; x <= 52; x += 11) benchX.push(x);
    built.set(i, {
      group: b.group,
      body,
      psd: b.psd,
      psdCols,
      waiting: [],
      benchX,
      psdK: [0, 0],
    });
    fare?.attach(i, b.group, body);
    addCameraOccluder(i, b.cols);
    attachEnv(b.group);
    console.info('[metro] station built:', S.stations[i].name);
  }

  // The third-person camera must stay inside the station (it would otherwise rise through the concourse ceiling and
  // look at the street slab from below): the station's collider boxes as one hidden mesh in game.cameraOccluders
  // (main.js tests those for the camera boom and the pitch cap).
  const occMat = new THREE.MeshBasicMaterial({ visible: false });
  function addCameraOccluder(i, cols) {
    const geos = [];
    const q = new THREE.Quaternion();
    const m = new THREE.Matrix4();
    for (const c of cols) {
      const g = new THREE.BoxGeometry(c.h[0] * 2, c.h[1] * 2, c.h[2] * 2);
      q.set(0, 0, 0, 1);
      if (c.rotZ) q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), c.rotZ);
      m.compose(
        new THREE.Vector3(c.c[0], c.c[1], c.c[2]),
        q,
        new THREE.Vector3(1, 1, 1),
      );
      g.applyMatrix4(m);
      geos.push(g.toNonIndexed());
    }
    if (!geos.length) return;
    const mesh = new THREE.Mesh(mergeGeometries(geos), occMat);
    mesh.name = 'metro-camera-occluder';
    mesh.frustumCulled = false;
    const grp = new THREE.Group();
    grp.name = 'metro-camocc-' + S.stations[i].id;
    grp.add(mesh);
    frames[i].obj.add(grp);
    game.cameraOccluders = game.cameraOccluders || [];
    game.cameraOccluders.push(grp);
  }

  // ---- trains
  let trainKit = null,
    trainKitP = null;
  function loadTrain() {
    if (trainKitP) return trainKitP;
    trainKitP = load('s1_train').then((g) => {
      if (!g) return null;
      metroEnv(game.renderer);
      trainKit = prepareTrainKit(g);
      return trainKit;
    });
    return trainKitP;
  }
  const trains = [];
  for (let n = 0; n < N_TRAINS; n++)
    trains.push({ n, st: {}, mesh: null, wasStop: -1 });
  const pool = [];
  let trainNum = 3100;
  function meshFor(tr) {
    if (tr.mesh || !trainKit) return tr.mesh;
    const m =
      pool.pop() ||
      makeTrain(trainKit, phys, handles, (trainNum += 7), S.stations);
    for (const car of m.cars) scene.add(car.group);
    tr.mesh = m;
    tr.prevS = null;
    for (const car of m.cars) attachEnv(car.group);
    // riders: a few per car (more in the car the camera is likely to see)
    for (const car of m.cars)
      riders.populateCar(car, 3 + Math.floor(Math.random() * 4));
    return m;
  }
  function releaseMesh(tr) {
    const m = tr.mesh;
    if (!m) return;
    for (const car of m.cars) {
      riders.clearCar(car);
      scene.remove(car.group);
      car.body?.setTranslation({ x: 0, y: -500, z: 0 }, false);
    }
    tr.mesh = null;
    pool.push(m);
  }
  const lapOffset = (n) => (n * (sched?.T || 1)) / N_TRAINS;
  // tr.hold: seconds this train is behind the timetable (its doors re-opened for someone in the doorway)
  const tauOf = (n) =>
    S.clock + S.phase + lapOffset(n) - (trains[n]?.hold || 0);

  // car poses on the path: car 0 is the front car (its cab, at local -z, faces the travel direction)
  const _A = new THREE.Vector3(),
    _B = new THREE.Vector3(),
    _C = new THREE.Vector3(),
    _X = new THREE.Vector3(),
    _Y = new THREE.Vector3(),
    _Z = new THREE.Vector3(),
    _M = new THREE.Matrix4(),
    _Q = new THREE.Quaternion(),
    _V = new THREE.Vector3(),
    _V2 = new THREE.Vector3();
  function carPose(s, k, outP, outQ) {
    const sc = s + (k === 0 ? CAR_GAP / 2 : -CAR_GAP / 2);
    line.at(sc + 8.6, _A);
    line.at(sc - 8.6, _B);
    outP.addVectors(_A, _B).multiplyScalar(0.5);
    _Z.subVectors(_A, _B).normalize();
    if (k === 0) _Z.negate();
    _Y.set(0, 1, 0);
    _X.crossVectors(_Y, _Z).normalize();
    _Y.crossVectors(_Z, _X).normalize();
    _M.makeBasis(_X, _Y, _Z);
    outQ.setFromRotationMatrix(_M);
  }

  // ---- riders
  const riders = createRiders(game);
  function carState(car) {
    for (const tr of trains) {
      if (!tr.mesh) continue;
      const k = tr.mesh.cars.indexOf(car);
      if (k < 0) continue;
      // acceleration along the car's local +z: the front car's +z points backward
      const sgn = k === 0 ? -1 : 1;
      return { a: (tr.st.a || 0) * sgn, v: tr.st.v || 0 };
    }
    return null;
  }

  // ---- sound (WebAudio through the ambience bus so master volume / mute apply)
  const snd = { rumble: null };
  function audioOut() {
    const A = game.audio;
    const ctx = A?.ctx;
    if (!ctx || A.muted) return null;
    return { ctx, out: A.ambienceBus || ctx.destination };
  }
  function chime(hi = 784, lo = 622) {
    const a = audioOut();
    if (!a) return;
    const { ctx, out } = a;
    const t = ctx.currentTime;
    for (const [f, d] of [
      [hi, 0],
      [lo, 0.38],
    ]) {
      const o = ctx.createOscillator(),
        g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t + d);
      g.gain.linearRampToValueAtTime(0.2, t + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + d + 1.2);
      o.connect(g).connect(out);
      o.start(t + d);
      o.stop(t + d + 1.3);
    }
  }
  function rumbleSet(v, near) {
    const a = audioOut();
    if (!a) return;
    if (!snd.rumble && near > 0.05) {
      const { ctx, out } = a;
      const n = ctx.createBufferSource(),
        buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate),
        d = buf.getChannelData(0);
      let l = 0;
      for (let i = 0; i < d.length; i++) {
        l = l * 0.98 + (Math.random() * 2 - 1) * 0.02;
        d[i] = l * 6;
      }
      n.buffer = buf;
      n.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 220;
      const g = ctx.createGain();
      g.gain.value = 0;
      n.connect(f).connect(g).connect(out);
      n.start();
      snd.rumble = { n, g, f, ctx };
    }
    const r = snd.rumble;
    if (!r) return;
    const k = Math.min(1, v / 22);
    r.g.gain.setTargetAtTime((0.04 + 0.5 * k) * near, r.ctx.currentTime, 0.25);
    r.f.frequency.setTargetAtTime(150 + 400 * k, r.ctx.currentTime, 0.25);
  }

  // ---- HUD
  const notify = (t, ms = 2800) => {
    try {
      game.hud?.notify?.(t, ms);
    } catch (e) {
      /* */
    }
  };
  // ---- inside tests (station frame volumes, car interiors)
  const _L = new THREE.Vector3();
  // which part of the station the last stationVolumeAt hit was in: 'hall' (platform level), 'stair' (lower stair and
  // fare-gate passage) or 'kiosk' (the street stair, up to the kiosk roof)
  let volZone = null;
  function stationVolumeAt(p) {
    volZone = null;
    for (const i of built.keys()) {
      _L.copy(p).applyMatrix4(frames[i].inv);
      const x = _L.x,
        y = _L.y,
        z = _L.z;
      const street = PLAT_Y + DEPTH;
      if (
        x > HALL.x0 - 0.5 &&
        x < HALL.x1 + 0.5 &&
        z > HALL.z0 - 0.4 &&
        z < HALL.z1 + 0.4 &&
        y > -2 &&
        y < HALL.top + 0.6
      ) {
        volZone = 'hall';
        return i;
      }
      if (
        x > STAIR.x0 - 0.5 &&
        x < CORR.x1 + 0.3 &&
        z > (x > CONC.x0 - 0.3 ? CONC.z0 - 0.4 : 6.8) &&
        z < (x > CONC.x0 - 0.3 ? CONC.z1 + 0.4 : 11.2) &&
        y > -1 &&
        y < street - 0.2
      ) {
        volZone = 'stair';
        return i;
      }
      if (
        x > CORR.x1 - 0.3 &&
        x < KX + 5.8 &&
        z > KZ - 2.1 &&
        z < KZ + 2.1 &&
        y > CORR.top - 3.2 &&
        y < street + 2.2
      ) {
        volZone = 'kiosk';
        return i;
      }
    }
    return -1;
  }
  function carAt(p, pad = 0) {
    for (const tr of trains) {
      if (!tr.mesh) continue;
      for (const car of tr.mesh.cars) {
        _L.copy(p);
        car.group.worldToLocal(_L);
        if (
          Math.abs(_L.x) < CAR.halfW + 0.1 + pad &&
          _L.z > CAR.saloon[0] - 0.1 &&
          _L.z < CAR.saloon[1] + 0.1 &&
          _L.y > -0.4 &&
          _L.y < 2.7
        )
          return { tr, car, lx: _L.x, lz: _L.z };
      }
    }
    return null;
  }
  const filter = (c) => {
    if (handles.has(c.handle)) return true;
    const b = c.parent();
    return !!(b && b.isKinematic()); // people's capsules still block
  };

  // ---- fares: ticket machines, turnstiles (fare.js); guards hook in through onEvasion / onPaid
  const fareCtx = { S, frames: () => frames, handles, notify };
  const fare = createFare(game, fareCtx);
  S.fare = fare;
  const guards = createGuards(game, { S, frames: () => frames, built, fare });
  S.guards = guards;
  fareCtx.onEvasion = (i) => guards.onEvasion(i);
  fareCtx.onPaid = () => guards.onPaid();
  fareCtx.onBought = () => guards.onBought();
  // the track bays: jump down / climb up, trains that find you there (tracks.js)
  const tracks = createTracks(game, {
    S,
    frames: () => frames,
    help: (html) => kitHelp(game, 'metroTrack', html),
    // a screen door standing open at platform x on that side (walk through it, no jumping)
    doorOpenAt: (i, side, x) => {
      const b = built.get(i);
      if (!b || (b.psdK[side] || 0) < 0.3) return false;
      return PSD_DOORS.some((dx) => Math.abs(dx - x) < 0.9);
    },
  });
  S.tracks = tracks;
  // the train PA (subtitles) stays quiet over WASTED / BUSTED
  const say = (...a) => {
    if (
      game.ui?.dead ||
      game.ui?.arrested ||
      game.ui?.busted ||
      game.busted ||
      (game.player?.health ?? 1) <= 0
    )
      return;
    saySub(...a);
  };
  // sitting down on the train (rideSeat.js)
  const rideSeat = createRideSeat(game, { S });
  S.rideSeat = rideSeat;

  // ---- the physics step: move the trains, carry the player, open / close doors
  const prevInv = new THREE.Matrix4();
  const prevM = new THREE.Matrix4(),
    _P0 = new THREE.Vector3(),
    _P1 = new THREE.Vector3();
  function metroFixed(h) {
    if (!line || !(h > 0)) return;
    S.clock += h;
    const P = game.player;
    const pb = P?.body;
    const center = P?.capsule?.center ?? 0.9;
    // where is the player relative to a car before the cars move?
    let ride = null;
    if (pb && !P.state?.inVehicle) {
      const t = pb.translation();
      _P0.set(t.x, t.y - center + 0.9, t.z);
      ride = carAt(_P0);
      if (ride) {
        ride.car.group.updateMatrixWorld();
        prevM.copy(ride.car.group.matrixWorld);
        ride.yaw0 = Math.atan2(
          ride.car.group.matrixWorld.elements[8],
          ride.car.group.matrixWorld.elements[10],
        );
      }
    }
    let moved = false;
    for (const tr of trains) {
      holdForDoorway(tr, h);
      tracks.trainWatch(tr, h);
      sched.stateAt(tauOf(tr.n), tr.st);
      const m = tr.mesh;
      if (!m) continue;
      for (let k = 0; k < 2; k++) {
        const car = m.cars[k];
        carPose(tr.st.s, k, _V, _Q);
        car.group.position.copy(_V);
        car.group.quaternion.copy(_Q);
        car.group.updateMatrixWorld();
        car.body?.setTranslation({ x: _V.x, y: _V.y, z: _V.z }, false);
        car.body?.setRotation({ x: _Q.x, y: _Q.y, z: _Q.z, w: _Q.w }, false);
      }
      moved = true;
      doorsFor(tr);
    }
    if (moved) {
      try {
        world.propagateModifiedBodyPositionsToColliders();
        world.updateSceneQueries();
      } catch (e) {
        /* older builds */
      }
    }
    // carry the player in the car's frame (position and yaw); closing doors re-open for him (holdForDoorway)
    if (ride && game.carryPlayer) {
      const t = pb.translation();
      _P0.set(t.x, t.y, t.z);
      _P1
        .copy(_P0)
        .applyMatrix4(prevInv.copy(prevM).invert())
        .applyMatrix4(ride.car.group.matrixWorld);
      const e = ride.car.group.matrixWorld.elements;
      const yaw1 = Math.atan2(e[8], e[10]);
      let dyaw = yaw1 - ride.yaw0;
      dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      const dx = _P1.x - _P0.x,
        dy = _P1.y - _P0.y,
        dz = _P1.z - _P0.z;
      if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 1e-7 || dyaw)
        game.carryPlayer(dx, dy, dz, dyaw);
    }
    // sealed-space state for the player's collision filter
    if (pb) {
      const t = pb.translation();
      _P0.set(t.x, t.y - center + 0.9, t.z);
      const inCar = carAt(_P0, 0.6);
      S.playerCar = inCar;
      const vol = stationVolumeAt(_P0);
      const inside = !!inCar || vol >= 0;
      if (inside !== S.inMetro) S.inMetro = inside;
      game.playerColliderFilter = inside ? filter : null;
      S.playerStation = vol;
      fare.fixed(h);
      rideSeat.fixed(h);
      tracks.fixed(h, trains, line);
      // below the street (stairs past the first few steps, passage, platform), for the station state / PA
      S.playerZone =
        vol >= 0 && (volZone !== 'kiosk' || _L.y < PLAT_Y + DEPTH - 1.2)
          ? volZone
          : null;
    }
  }
  game.fixedHooks.unshift(metroFixed);

  // Door obstruction sensors (user: "if the doors start closing on you they re-open, then close again"): while the
  // doors of a standing train are closing and someone (the player, a boarding or leaving rider) is in a doorway, the
  // train's clock runs backward, so the doors re-open at their closing speed; once open they stay open 1.5 s after the
  // doorway is clear, then close again. Nobody is trapped or pushed through.
  const _D = new THREE.Vector3();
  function inDoorway(car, wp) {
    _D.copy(wp);
    car.group.worldToLocal(_D);
    if (_D.y < -0.6 || _D.y > 2.4) return false;
    const sx = car.openSide === 'p' ? 1 : -1;
    const ax = _D.x * sx;
    if (ax < CAR.halfW - 0.45 || ax > 2.6) return false;
    for (const dz of DOORS_Z)
      if (Math.abs(_D.z - dz) < DOOR_HALF + 0.15) return true;
    return false;
  }
  const _WP = new THREE.Vector3();
  function doorwayBlocked(tr) {
    const m = tr.mesh;
    if (!m) return false;
    const P = game.player;
    let pp = null;
    if (P?.body && !P.state?.inVehicle) {
      const t = P.body.translation();
      pp = _WP.set(t.x, t.y - (P.capsule?.center ?? 0.9) + 0.1, t.z);
    }
    for (const car of m.cars) {
      if (!car.openSide) continue;
      if (pp && inDoorway(car, pp)) return true;
      for (const r of riders.all) {
        if (!r.walk) continue;
        r.h.root.getWorldPosition(_D);
        if (inDoorway(car, _D.clone())) return true;
      }
    }
    return false;
  }
  function holdForDoorway(tr, h) {
    const st = tr.st;
    if (!tr.mesh || st.phase !== 'dwell' || !(st.dwellLeft < 4.6)) {
      tr.reopenT = 0;
      return;
    }
    if (doorwayBlocked(tr)) {
      // closing: run back (re-open); fully open: wait
      tr.hold = (tr.hold || 0) + (st.dwellLeft < 4.45 ? 2 * h : h);
      tr.reopenT = 1.5;
      tr.reopens =
        (tr.reopens || 0) + (st.doorK < 0.99 && !tr.wasBlocked ? 1 : 0);
      tr.wasBlocked = true;
    } else if (tr.reopenT > 0) {
      tr.reopenT -= h;
      tr.hold = (tr.hold || 0) + h;
      tr.wasBlocked = false;
    } else tr.wasBlocked = false;
  }

  // doors of a train at a stop: platform side car doors + that platform's screen doors
  const _side = new THREE.Vector3();
  function doorsFor(tr) {
    const m = tr.mesh;
    const st = tr.st;
    const k = st.phase === 'dwell' ? st.doorK : 0;
    let open = null;
    if (st.phase === 'dwell') {
      const stop = line.stops[st.stop];
      const f = frames[stop.st];
      // the island is on +z of track A, -z of track B (station frame)
      _side.set(0, 0, stop.track === 0 ? 1 : -1).transformDirection(f.m);
      open = { stop, dir: _side.clone() };
    }
    for (const car of m.cars) {
      let sideOpen = null;
      if (open) {
        _X.set(1, 0, 0).transformDirection(car.group.matrixWorld);
        sideOpen = _X.dot(open.dir) > 0 ? 'p' : 'n';
      }
      m.setDoors(car, 'p', sideOpen === 'p' ? k : 0);
      m.setDoors(car, 'n', sideOpen === 'n' ? k : 0);
      car.openSide = sideOpen;
    }
  }

  // ---- tunnels
  let tunnels = null;
  const hallRanges = () => {
    // arc ranges inside station halls (no tunnel there), per stop: x(s) = STOP_X + dir * (s - s_stop)
    const out = [];
    for (const st of line.stops) {
      const a = st.s + (HALL.x0 - STOP_X) * st.dir,
        b = st.s + (HALL.x1 - STOP_X) * st.dir;
      out.push([Math.min(a, b), Math.max(a, b), st]);
    }
    return out;
  };
  let HR = null;

  // ---- per frame
  let lastHere = -1,
    lastCar = null,
    hazeSaved;
  const _cam = new THREE.Vector3();
  const _pp = new THREE.Vector3();
  // ?vehprof=1 (60 fps overnight, Nov 22): metroTick's sections as 'metro:*' keys in game.perf.PT (bench report)
  const MPROF =
    typeof location !== 'undefined' && /[?&]vehprof=1\b/.test(location.search);
  const mt = (k, t0) => {
    const PT = MPROF && game.perf?.PT;
    if (PT) PT[k] = (PT[k] || 0) + performance.now() - t0;
    return MPROF ? performance.now() : 0;
  };
  game.updaters.push(function metroTick(dt) {
    let _mt = MPROF ? performance.now() : 0;
    try {
      const P = game.player;
      if (!P) return;
      if (!tryLine()) return;
      if (!HR) HR = hallRanges();
      const cam = game.camera;
      _cam.copy(cam.position);
      _pp.copy(P.position);
      // kiosks and stations near the player
      for (let i = 0; i < S.stations.length; i++) {
        const s = S.stations[i];
        const d = Math.hypot(_pp.x - s.kx, _pp.z - s.kz);
        if (!s.root && d < 300) placeKiosk(i);
        if (d < BUILD_R && !built.has(i) && !building) {
          if (!props) loadProps();
          else startBuild(i);
        }
        if (d < BUILD_R + 300) loadTrain();
      }
      _mt = mt('metro:stations', _mt);
      stepBuild(6);
      _mt = mt('metro:build', _mt);
      streetCut.update(dt, _pp.x, _pp.z);
      _mt = mt('metro:streetCut', _mt);
      fare.tick(dt);
      tracks.poseTick();
      rideSeat.tick();
      guards.tick(dt);
      // which station is "current" (camera-side), where is the camera
      let cur = -1,
        best = 1e9;
      for (const i of built.keys()) {
        const d = _cam.distanceTo(frames[i].origin);
        if (d < 260 && d < best) {
          best = d;
          cur = i;
        }
      }
      const camVol = stationVolumeAt(_cam);
      const camCar = carAt(_cam, 0.2);
      // inside the tunnels: below the ground near the path (riding, or a free camera)
      S.cameraInside =
        camVol >= 0 ||
        !!camCar ||
        (S.inMetro &&
          _cam.y < (city.groundHeightAt?.(_cam.x, _cam.z) ?? 0) - 1);
      for (const [i, b] of built) b.group.visible = i === cur;
      // trains get meshes near an underground camera (always the one the player rides)
      for (const tr of trains) {
        const s = tr.st.s;
        if (!Number.isFinite(s)) continue;
        line.at(s, _V);
        const near =
          _V.distanceTo(_cam) < MESH_R && (S.cameraInside || S.inMetro);
        const riding = S.playerCar?.tr === tr;
        if ((near || riding) && !tr.mesh && trainKit) meshFor(tr);
        else if (
          !near &&
          !riding &&
          tr.mesh &&
          _V.distanceTo(_cam) > MESH_R + 60
        )
          releaseMesh(tr);
      }
      // screen doors: open with the car doors of a train standing at that platform
      for (const [i, b] of built) {
        b.psdK[0] = 0;
        b.psdK[1] = 0;
        for (const tr of trains) {
          const st = tr.st;
          if (st.phase !== 'dwell') continue;
          const stop = line.stops[st.stop];
          if (stop.st === i)
            b.psdK[stop.track] = Math.max(b.psdK[stop.track], st.doorK);
        }
        for (const d of b.psd.doors) {
          const k = b.psdK[d.side] || 0;
          d.leaf.position.x = d.x0 + d.half * k * (d.w - 0.05);
        }
        for (const c of b.psdCols) c.c.setEnabled((b.psdK[c.side] || 0) < 0.35);
        if (i !== cur && b.waiting.length) {
          for (const r of b.waiting) riders.remove(r);
          b.waiting = [];
        }
      }
      // platform people at the current station
      if (cur >= 0 && (S.cameraInside || S.inMetro)) {
        const b = built.get(cur);
        if (!b.waiting.length && !b.populated) {
          b.waiting = riders.populatePlatform(frames[cur].obj, b.benchX, 8);
          b.populated = true;
        }
      } else for (const b of built.values()) b.populated = false;
      // stops at the current station: people get off and on
      for (const tr of trains) {
        if (!tr.mesh) continue;
        const st = tr.st;
        if (st.phase === 'dwell' && st.doorK > 0.95 && tr.wasStop !== st.stop) {
          tr.wasStop = st.stop;
          const stop = line.stops[st.stop];
          const b = built.get(stop.st);
          if (b && stop.st === cur) exchangeAt(tr, stop, b);
        }
        if (st.phase !== 'dwell') tr.wasStop = -1;
      }
      _mt = mt('metro:trains', _mt);
      riders.tick(dt, carState);
      _mt = mt('metro:riders', _mt);
      // the light rig for the current station + the cars' and trains' spill lights
      updateRig(cur, cam);
      // tunnels
      if (!tunnels) tunnels = createTunnels(scene);
      updateTunnels(cur);
      _mt = mt('metro:rig', _mt);
      // the player riding: fare, next stop, arrival
      const pc = S.playerCar;
      if (pc && pc !== lastCar && !(lastCar && lastCar.tr === pc.tr)) {
        const st = pc.tr.st;
        const next = nextStopName(pc.tr);
        // the fare was paid at the turnstile (fare.js): no ticket check on board
        notify(`Southline · next stop: ${next}`, 3600);
        pc.tr.mesh.setNextStop(S.stations, nextStopIndex(pc.tr));
        pc.tr.lastAnn = st.phase === 'dwell' ? st.stop : -1;
      }
      if (pc) {
        const st = pc.tr.st;
        if (st.phase === 'run' && pc.tr.annRun !== st.from) {
          pc.tr.annRun = st.from;
          pc.tr.mesh.setNextStop(S.stations, nextStopIndex(pc.tr));
          notify(`Next stop: ${nextStopName(pc.tr)}`, 3000);
          chime(660, 880);
          say(
            game,
            'Train PA',
            `This is a Southline train. The next stop is ${nextStopName(pc.tr)}.`,
            3600,
            '#ff8a5a',
          );
        }
        if (st.phase === 'dwell' && pc.tr.lastAnn !== st.stop) {
          pc.tr.lastAnn = st.stop;
          const stop = line.stops[st.stop];
          const term = stop.st === 0 || stop.st === S.stations.length - 1;
          notify(
            `${S.stations[stop.st].name}${term ? ' · this train continues around the loop' : ''}`,
            3200,
          );
          chime();
          say(
            game,
            'Train PA',
            `${S.stations[stop.st].name}. Please mind the gap.`,
            3200,
            '#ff8a5a',
          );
        }
        rumbleSet(st.v, 0.8);
      } else {
        // a train passing / standing at the platform you are on
        let near = 0,
          v = 0;
        for (const tr of trains) {
          if (!tr.mesh) continue;
          line.at(tr.st.s, _V);
          const k = Math.max(0, 1 - _V.distanceTo(_pp) / 160);
          if (k > near) {
            near = k;
            v = tr.st.v;
          }
        }
        rumbleSet(v, S.inMetro ? near : 0);
      }
      lastCar = pc;
      // station state for the subway activities (boards, regulars) and the indoor look
      const here = S.playerStation >= 0 ? S.playerStation : -1;
      if (here !== lastHere) {
        if (here >= 0 && lastHere < 0 && !pc) maybeSoonTrain(here);
        lastHere = here;
      }
      S.here = here >= 0 ? here : pc ? S.here : -1;
      // 'platform' only at platform level (the boards' PA plays there), 'station' on the stairs and in the passage; at
      // the kiosk on the street it stays 'street' (the PA must not be heard up there)
      const zone = S.playerZone;
      S.mode =
        here >= 0 && zone === 'hall'
          ? 'platform'
          : here >= 0 && zone
            ? 'station'
            : pc
              ? 'ride'
              : 'street';
      if (here >= 0) {
        S.root = frames[here].obj;
        if (S.kit.station.parent !== S.root) S.root.add(S.kit.station);
        updateCompatT(here);
      }
      const indoor = S.inMetro || S.cameraInside;
      if (indoor !== S._indoor) {
        S._indoor = indoor;
        try {
          game.env?.setIndoor?.(indoor);
          if (P.state) P.state.indoor = indoor;
        } catch (e) {
          /* */
        }
        if (indoor) {
          hazeSaved = game.lookHaze || null;
          game.lookHaze = { day: 0, golden: 0, night: 0 };
        } else {
          if (hazeSaved) game.lookHaze = hazeSaved;
          else delete game.lookHaze;
        }
      }
    } catch (e) {
      console.error('[metro]', e);
    }
  });

  function nextStopIndex(tr) {
    const st = tr.st;
    const k = st.phase === 'dwell' ? (st.stop + 1) % line.stops.length : st.to;
    return line.stops[k].st;
  }
  const nextStopName = (tr) => S.stations[nextStopIndex(tr)].name;

  function exchangeAt(tr, stop, b) {
    const f = frames[stop.st].obj;
    // waiting people on this platform side walk to the screen door nearest them, then into the car behind it
    const zPSD = stop.track === 0 ? 2.2 : 15.8;
    const zIn = stop.track === 0 ? 2.9 : 15.1;
    const zOut = TRACK_Z[stop.track] + (stop.track === 0 ? 1.0 : -1.0);
    for (const r of b.waiting) {
      if (!r.wait || r.wait.side !== stop.track) continue;
      const dx = PSD_DOORS.reduce((a, x) =>
        Math.abs(x - r.wait.x) < Math.abs(a - r.wait.x) ? x : a,
      );
      _V.set(dx, PLAT_Y + 1, zPSD).applyMatrix4(frames[stop.st].m);
      const c = carAt(_V, 1.2);
      if (!c || c.tr !== tr) continue;
      r.boardCar = c.car;
      r.doorWorld = { x: dx, zIn, zOut };
      r.h.setPose('idle');
    }
    for (const car of tr.mesh.cars) {
      if (!car.openSide) continue;
      riders.exchange(car, car.openSide, f, b.waiting, STAIR.x0);
    }
  }

  // the boards show the next train at this station; a long wait right after you walk in is cut short (no train is in view
  // anywhere near, so all trains are shifted along their shared timetable)
  function etaAt(i) {
    let best = 1e9;
    for (let k = 0; k < line.stops.length; k++) {
      if (line.stops[k].st !== i) continue;
      for (const tr of trains)
        best = Math.min(best, sched.etaTo(tauOf(tr.n), k));
    }
    return best;
  }
  function maybeSoonTrain(i) {
    const eta = etaAt(i);
    if (eta < 50) return;
    for (const tr of trains) {
      line.at(tr.st.s, _V);
      if (_V.distanceTo(game.player.position) < 600) return;
    }
    S.phase += eta - 32;
    console.info(
      '[metro] next train at',
      S.stations[i].name,
      'in 32 s (was',
      eta.toFixed(0),
      's)',
    );
  }
  function updateCompatT(i) {
    const T = S.T;
    let ph = 'away';
    for (const tr of trains) {
      const st = tr.st;
      if (st.phase === 'dwell' && line.stops[st.stop].st === i) {
        ph = st.dwellLeft < 4.6 ? 'closing' : 'stopped';
        break;
      }
      if (st.phase === 'run' && line.stops[st.to].st === i) {
        line.at(st.s, _V);
        if (_V.distanceTo(frames[i].origin) < 260) ph = 'arriving';
      }
    }
    T.phase = ph;
    if (ph === 'away') {
      T.wait = Math.max(0, etaAt(i) - 16);
      T.t = 0;
    }
  }

  // ---- the light rig
  const _SV = new THREE.Matrix4();
  const _RC = new THREE.Color();
  let flickT = 0,
    flickOn = true;
  const extras = [];
  function updateRig(cur, cam) {
    cam.updateMatrixWorld();
    if (!RIG._envDone && game.renderer) {
      metroEnv(game.renderer);
      RIG._envDone = true;
    }
    if (cur >= 0) {
      _SV.multiplyMatrices(cam.matrixWorldInverse, frames[cur].m);
      RIG.uStView.value.copy(_SV);
      RIG.uWorldToSt.value.copy(frames[cur].inv);
      // the station's light: colour temperature and strength from its style, a dying tube in the run-down ones
      const plan = planFor(S.stations[cur].id);
      const lt = plan.styleData?.lighting;
      const kc = lt ? kelvinRGB(lt.kelvin) : [1, 1, 1];
      const ks = lt?.strength ?? 1;
      LIGHT_ROWS.forEach((r, k) => {
        RIG.uStRow.value[k].set(r.y, r.z, r.x0, r.x1);
        const c = _RC.set(r.c);
        let i = r.i * ks;
        // the concourse's north light line flickers like a failing tube
        if (plan.flicker && k === 6) {
          flickT -= 1 / 60;
          if (flickT <= 0) {
            flickOn = Math.random() < (flickOn ? 0.25 : 0.7);
            flickT = flickOn
              ? 0.05 + Math.random() * 1.6
              : 0.03 + Math.random() * 0.15;
          }
          i *= flickOn ? 1 : 0.08;
        }
        RIG.uStRowC.value[k].set(c.r * kc[0], c.g * kc[1], c.b * kc[2], i);
      });
    } else for (const v of RIG.uStRowC.value) v.w = 0;
    // extra lights: train head lights in the tunnels, cabin light spilling out of open doors
    extras.length = 0;
    for (const tr of trains) {
      const m = tr.mesh;
      if (!m) continue;
      const front = m.cars[0].group;
      _V.set(0, 1.2, -13.5).applyMatrix4(front.matrixWorld);
      extras.push({ p: _V.clone(), c: [1, 0.95, 0.85], i: 26, r: 24 });
      for (const car of m.cars) {
        if (!car.openSide) continue;
        const sx = car.openSide === 'p' ? 2.6 : -2.6;
        for (const z of [DOORS_Z[0], DOORS_Z[3]]) {
          _V.set(sx, 1.7, z).applyMatrix4(car.group.matrixWorld);
          extras.push({ p: _V.clone(), c: [1, 0.96, 0.9], i: 2.2, r: 6 });
        }
      }
    }
    extras.sort(
      (a, b) =>
        a.p.distanceToSquared(cam.position) -
        b.p.distanceToSquared(cam.position),
    );
    for (let k = 0; k < RIG.uXP.value.length; k++) {
      const e = extras[k];
      if (!e) {
        RIG.uXC.value[k].w = 0;
        continue;
      }
      _V.copy(e.p).applyMatrix4(cam.matrixWorldInverse);
      RIG.uXP.value[k].set(_V.x, _V.y, _V.z, e.r);
      RIG.uXC.value[k].set(e.c[0], e.c[1], e.c[2], e.i);
    }
  }

  function updateTunnels(cur) {
    const wins = [];
    if (cur >= 0 && (S.cameraInside || S.inMetro)) {
      for (const [a, b, st] of HR) {
        if (st.st !== cur) continue;
        wins.push([a - 170, a], [b, b + 170]);
      }
    }
    const pc = S.playerCar;
    if (pc) {
      const s = pc.tr.st.s;
      wins.push([s - 140, s + 220]);
    }
    const inHall = (s) => {
      const w = line.wrap(s);
      for (const [a, b] of HR) if (w > a + 1 && w < b - 1) return true;
      return false;
    };
    tunnels.update(line, wins, inHall);
  }

  // ---- test hooks (tools/v2/metro/nov20.mjs)
  // (defineProperties, not Object.assign: assign would copy the getters' current null instead of the getters)
  Object.defineProperties(S, {
    line: { get: () => line, configurable: true },
    sched: { get: () => sched, configurable: true },
  });
  Object.assign(S, {
    landing,
    trains,
    frames: () => frames,
    built,
    riders,
    etaAt,
    // world position of a point in station i's frame
    W: (i, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(frames[i].m),
  });
  console.info(
    '[metro] Southline ready:',
    S.stations
      .map((s) => `${s.name} (${s.kx.toFixed(0)}, ${s.kz.toFixed(0)})`)
      .join(', '),
  );
}
