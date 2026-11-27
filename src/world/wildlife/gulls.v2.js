// Seagulls (Nov 25, the user's two seagull downloads; the only flying birds in the game, the herons stay as they are).
//  - Perched: deterministic per 60 m cell within ~220 m of the camera, anywhere on the coast outside the glades:
//    small groups standing on beaches, seawalls, docks and pilings (marina moorings), rafts sitting on the water just
//    off the shore. Each spot is settled on the real collider surface (a dock deck, a piling top) when the player
//    comes within 70 m. They take off when the player comes near (farther for a fast car or boat), away from a person
//    and out to the side of a vehicle's path, after a short startle delay, and come back to their spot later.
//  - Flying: lazy circling groups over the coast, the bay, the Keys and the marinas (more over shore and open water,
//    few at night), flap and glide, banking into the turn; a few follow the player's boat and hang over it when it is
//    slow (the second download, wings raised).
//  - Vehicles and structures: every flying gull looks ahead for boats (each boat's measured hull box, its motion
//    included) and pulls up and away; a Rapier ray ahead finds cars, buildings, bridges and piers. A gull that still
//    meets a boat (a raycast against the boat's drawn mesh) or a solid surface tumbles: onto the deck (it rides there,
//    dazed, then gets up and flies off), into the water (splash, floats a while, flies off) or onto the ground.
//  - Cheap: one draw per pose and LOD (src/world/wildlife/gullModel.js, vertex-animation texture), a fixed pool of
//    birds and slots, no per-frame allocation; LOD 1 past 35 m, perched gulls drawn within 200 m.
// API: game.gulls = { stats, flushNear(x, z, r), spawnFlock(x, z, n), birds, slots, hitTest(...) }.
// ?gulls=0 = off; ?seabirds=1 (the old procedural birds, for comparison) also turns these off.
import * as THREE from 'three';
import { createGullModels } from './gullModel.js';
import { PROCEDURAL_BIRDS } from './herons.js';

export const order = 162; // after keysWildlife (161)

const CELL = 60;
const R_CELLS = 220;
const DRAW_PERCH = 200;
const LOD1_AT = 35;
const MAX_BIRDS = 56; // flying / falling / dazed gulls
const MAX_SLOTS = 260; // perched spots in the streamed cells
const MAX_HOVER = 10;
const SETTLE_R = 70;
const GLADES = /^(Everglades|Everglades City|Big Cypress)$/;
const G = 9.81;
const FLAP_RATE = 1.1; // flap clip loops per second (the clip holds two wing beats)
const SCALE_MIN = 0.92;
const VAT_POSES = ['fly', 'perch', 'sit'];
const RINGS = [70, 180];

function hash(i, j, s = 0) {
  const h = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453;
  return h - Math.floor(h);
}

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

export async function initV2(game) {
  const q = globalThis.location?.search || '';
  if (/[?&]gulls=0\b/.test(q) || PROCEDURAL_BIRDS) return;
  const city = game.city;
  if (!city?.isWater || !city.groundHeightAt) return;
  const SEA = city.seaLevel ?? -0.12;
  const RAPIER = game.RAPIER;
  const world = game.world;
  const group = new THREE.Group();
  group.name = 'gulls';
  game.scene.add(group);

  const models = createGullModels(group, {
    fly: MAX_BIRDS,
    perch: MAX_SLOTS + 24,
    sit: MAX_SLOTS + 24,
    hover: MAX_HOVER,
  });
  let loaded = false;
  models.ready
    .then(() => {
      loaded = true;
      staticDirty = true;
    })
    .catch((e) => console.warn('[gulls] model', e));

  const stats = {
    cells: 0,
    slots: 0,
    flying: 0,
    hover: 0,
    down: 0,
    hits: 0,
    boatHits: 0,
    avoids: 0,
    rays: 0,
    ms: 0,
  };

  // ---------------------------------------------------------------- probes
  const districtCache = new Map();
  function inGlades(x, z) {
    const k = Math.round(x / 64) * 100003 + Math.round(z / 64);
    let v = districtCache.get(k);
    if (v === undefined) {
      v = GLADES.test(
        city.districtAt?.(Math.round(x / 64) * 64, Math.round(z / 64) * 64) ||
          '',
      );
      if (districtCache.size > 50000) districtCache.clear();
      districtCache.set(k, v);
    }
    return v;
  }
  function surface(x, z) {
    try {
      return city.surfaceAt?.(x, z) || 'grass_short';
    } catch (e) {
      return 'grass_short';
    }
  }
  function roadDist(x, z) {
    const ne = city.roadGraph?.nearestEdge?.(x, z, {}, 20);
    return ne ? ne.dist - (ne.edge?.width || 7) / 2 : 20;
  }
  function waterY(x, z) {
    const y = game.water?.surfaceAt?.(x, z);
    return Number.isFinite(y) ? y : SEA;
  }
  // unit direction toward open water within r (written into out), false if there is none
  function towardWater(x, z, r, out) {
    let sx = 0;
    let sz = 0;
    let n = 0;
    for (let a = 0; a < 10; a++) {
      const an = (a / 10) * Math.PI * 2;
      const c = Math.cos(an);
      const s = Math.sin(an);
      if (city.isWater(x + c * r * 0.4, z + s * r * 0.4)) {
        sx += c;
        sz += s;
        n++;
      }
      if (city.isWater(x + c * r, z + s * r)) {
        sx += c;
        sz += s;
        n++;
      }
    }
    if (!n) return false;
    const l = Math.hypot(sx, sz) || 1;
    out[0] = sx / l;
    out[1] = sz / l;
    out[2] = n / 20;
    return true;
  }

  const QF = RAPIER?.QueryFilterFlags;
  const STATIC_ONLY = QF
    ? QF.EXCLUDE_DYNAMIC | QF.EXCLUDE_KINEMATIC | QF.EXCLUDE_SENSORS
    : 0;
  const NO_SENSORS = QF ? QF.EXCLUDE_SENSORS : 0;
  const ray = RAPIER
    ? new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
    : null;
  /** Top of whatever solid surface is under (x, z) between y0 and y0 - len (statics only), or NaN. */
  function surfaceBelow(x, y0, z, len) {
    if (!ray || !world) return NaN;
    ray.origin.x = x;
    ray.origin.y = y0;
    ray.origin.z = z;
    ray.dir.x = 0;
    ray.dir.y = -1;
    ray.dir.z = 0;
    stats.rays++;
    let hit = null;
    try {
      hit = world.castRay(ray, len, true, STATIC_ONLY);
    } catch (e) {
      return NaN;
    }
    return hit ? y0 - hit.timeOfImpact : NaN;
  }
  const rayHit = { toi: 0, nx: 0, ny: 0, nz: 0 };
  /** Rapier ray along (dx, dy, dz) (unit) up to len: fills rayHit, true on a hit (cars, buildings, piers, bridges). */
  function castAhead(x, y, z, dx, dy, dz, len) {
    if (!ray || !world) return false;
    ray.origin.x = x;
    ray.origin.y = y;
    ray.origin.z = z;
    ray.dir.x = dx;
    ray.dir.y = dy;
    ray.dir.z = dz;
    stats.rays++;
    let hit = null;
    try {
      hit = world.castRayAndGetNormal(ray, len, true, NO_SENSORS);
    } catch (e) {
      return false;
    }
    if (!hit) return false;
    rayHit.toi = hit.timeOfImpact;
    rayHit.nx = hit.normal.x;
    rayHit.ny = hit.normal.y;
    rayHit.nz = hit.normal.z;
    return true;
  }

  // ---------------------------------------------------------------- boats near the camera (refreshed each frame)
  // per boat: its world matrix and inverse, the measured local box of its drawn mesh, its velocity from motion
  const boatInfo = new WeakMap();
  const nearBoats = [];
  const _box = new THREE.Box3();
  const _cb = new THREE.Box3();
  const _m = new THREE.Matrix4();
  const _inv = new THREE.Matrix4();
  function measureBoat(b, info) {
    // the drawn mesh's box in the boat's own frame (hull, console, T-top), skipping the invisible water mask
    const root = b.mesh;
    root.updateMatrixWorld(true);
    _inv.copy(root.matrixWorld).invert();
    _box.makeEmpty();
    root.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry) return;
      if (o.material && o.material.colorWrite === false) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      _m.multiplyMatrices(_inv, o.matrixWorld);
      _cb.copy(o.geometry.boundingBox).applyMatrix4(_m);
      _box.union(_cb);
    });
    if (_box.isEmpty()) {
      const L = b.spec?.L || 8;
      const W = b.spec?.W || 2.6;
      _box.min.set(-W / 2, -0.5, -L / 2);
      _box.max.set(W / 2, 2.2, L / 2);
    }
    info.min.copy(_box.min);
    info.max.copy(_box.max);
    info.measuredAt = clockT;
    info.children = root.children.length;
  }
  function refreshBoats(cam, dt) {
    nearBoats.length = 0;
    const list = game.boatSystem?.list;
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!b || b.disposed || !b.mesh || !b.mesh.visible) continue;
      const p = b.mesh.position;
      if (Math.abs(p.x - cam.x) > 400 || Math.abs(p.z - cam.z) > 400) continue;
      let info = boatInfo.get(b);
      if (!info) {
        info = {
          boat: b,
          min: new THREE.Vector3(),
          max: new THREE.Vector3(),
          inv: new THREE.Matrix4(),
          px: p.x,
          py: p.y,
          pz: p.z,
          vx: 0,
          vy: 0,
          vz: 0,
          measuredAt: -99,
          children: -1,
        };
        boatInfo.set(b, info);
      }
      // the visual swaps in over a few frames after a boat spawns: measure again when it changes, and now and then
      if (
        info.children !== b.mesh.children.length ||
        clockT - info.measuredAt > 6
      ) {
        measureBoat(b, info);
      }
      if (dt > 0) {
        const k = Math.min(1, dt * 6);
        info.vx += ((p.x - info.px) / dt - info.vx) * k;
        info.vy += ((p.y - info.py) / dt - info.vy) * k;
        info.vz += ((p.z - info.pz) / dt - info.vz) * k;
      }
      info.px = p.x;
      info.py = p.y;
      info.pz = p.z;
      b.mesh.updateMatrixWorld();
      info.inv.copy(b.mesh.matrixWorld).invert();
      info.speed = Math.hypot(info.vx, info.vz);
      nearBoats.push(info);
    }
  }
  const _lp = new THREE.Vector3();
  function toLocal(info, x, y, z) {
    return _lp.set(x, y, z).applyMatrix4(info.inv);
  }
  function insideBox(info, p, pad) {
    return (
      p.x > info.min.x - pad &&
      p.x < info.max.x + pad &&
      p.y > info.min.y - pad &&
      p.y < info.max.y + pad &&
      p.z > info.min.z - pad &&
      p.z < info.max.z + pad
    );
  }

  // the drawn boat mesh: a hit is a real part of the boat (hull, rail, console, T-top), not the box's empty corners
  const raycaster = new THREE.Raycaster();
  const hits = [];
  const _o = new THREE.Vector3();
  const _d = new THREE.Vector3();
  const _n = new THREE.Vector3();
  function meshHit(info, x, y, z, dx, dy, dz, len) {
    _o.set(x, y, z);
    _d.set(dx, dy, dz);
    raycaster.set(_o, _d);
    raycaster.far = len;
    hits.length = 0;
    raycaster.intersectObject(info.boat.mesh, true, hits);
    for (let i = 0; i < hits.length; i++) {
      const o = hits[i].object;
      if (
        !o.visible ||
        o.material?.colorWrite === false ||
        o.material?.visible === false
      )
        continue;
      return hits[i];
    }
    return null;
  }

  // ---------------------------------------------------------------- perched spots (deterministic per cell)
  const cells = new Map();
  const slots = []; // live slot objects of the streamed cells
  const tw = [0, 0, 0];
  let staticDirty = true;
  function addSlot(out, x, z, y, h, sit, ci, cj, k) {
    if (slots.length + out.length >= MAX_SLOTS) return;
    out.push({
      x,
      y,
      z,
      h,
      sit,
      s: SCALE_MIN + hash(ci, cj, k + 91) * 0.16,
      phase: hash(k, ci, cj),
      settled: sit,
      gone: false,
      startle: -1,
      threatX: 0,
      threatZ: 0,
      threatVX: 0,
      threatVZ: 0,
      returnAt: 0,
    });
  }
  function genCell(ci, cj) {
    const out = [];
    const x0 = ci * CELL;
    const z0 = cj * CELL;
    if (inGlades(x0 + CELL / 2, z0 + CELL / 2)) return out;
    // marina moorings in this cell: gulls on the pilings and the dock beside the boats
    const moor =
      city.moorings?.(x0 + CELL / 2, z0 + CELL / 2, CELL * 0.71) || [];
    for (let m = 0; m < moor.length && m < 4; m++) {
      const e = moor[m];
      if (e.x < x0 || e.x >= x0 + CELL || e.z < z0 || e.z >= z0 + CELL)
        continue;
      if (hash(ci, cj, m + 40) > 0.45) continue;
      const fx = Math.sin(e.heading || 0);
      const fz = Math.cos(e.heading || 0);
      const side = hash(m, ci, cj) < 0.5 ? -1 : 1;
      const len = e.length || 9;
      const n = 1 + ((hash(cj, m, ci) * 3) | 0);
      for (let b = 0; b < n; b++) {
        const along = (hash(b, m, ci + 3) - 0.5) * len;
        const off = side * (2.2 + hash(m, b, cj + 5) * 2.2);
        const x = e.x + fx * along + fz * off;
        const z = e.z + fz * along - fx * off;
        addSlot(
          out,
          x,
          z,
          SEA + 0.6,
          hash(ci, b, m) * 6.28,
          false,
          ci,
          cj,
          60 + m * 5 + b,
        );
      }
    }
    for (let k = 0; k < 10; k++) {
      const x = x0 + hash(ci, cj, k * 3 + 1) * CELL;
      const z = z0 + hash(ci, cj, k * 3 + 2) * CELL;
      const r = hash(ci, cj, k * 3 + 3);
      const water = city.isWater(x, z);
      if (water) {
        // a raft just off the shore (land within 30 m)
        if (r > 0.22 || out.length > 12) continue;
        if (!towardWater(x, z, 30, tw) || tw[2] > 0.92) continue;
        const n = 2 + ((hash(k, ci, cj) * 5) | 0);
        for (let b = 0; b < n; b++) {
          const bx = x + (hash(k, b, ci) - 0.5) * 9;
          const bz = z + (hash(b, k, cj) - 0.5) * 9;
          if (!city.isWater(bx, bz)) continue;
          addSlot(
            out,
            bx,
            bz,
            SEA,
            hash(ci, b, k) * 6.28,
            true,
            ci,
            cj,
            k * 11 + b,
          );
        }
        continue;
      }
      // the shore: a beach, a seawall, a dock edge
      if (r > 0.3 || out.length > 14) continue;
      if (!towardWater(x, z, 10, tw)) continue;
      const surf = surface(x, z);
      if (surf === 'building' || surf === 'asphalt') continue;
      if (roadDist(x, z) < 3) continue;
      const n = 1 + ((hash(k, cj, ci) * 4) | 0);
      for (let b = 0; b < n; b++) {
        const bx = x + (hash(k, b, ci + 7) - 0.5) * 6;
        const bz = z + (hash(b, k, cj + 7) - 0.5) * 6;
        if (city.isWater(bx, bz)) continue;
        // mostly facing the water (into the sea breeze)
        const h = Math.atan2(tw[0], tw[1]) + (hash(ci, k, b) - 0.5) * 1.8;
        addSlot(
          out,
          bx,
          bz,
          city.groundHeightAt(bx, bz),
          h,
          false,
          ci,
          cj,
          k * 13 + b,
        );
      }
    }
    return out;
  }
  /** Stand a slot on the real collider surface under it (a dock deck, a piling, a seawall top). */
  function settle(s) {
    if (s.sit) {
      s.settled = true;
      return;
    }
    const g = city.groundHeightAt(s.x, s.z);
    const top = surfaceBelow(s.x, Math.max(g, SEA) + 8, s.z, 12);
    if (!Number.isFinite(top)) {
      // the tile's colliders are not there yet: a mooring spot without a dock under it has nothing to stand on
      if (city.isWater(s.x, s.z)) s.retry = (s.retry || 0) + 1;
      if (s.retry > 6) {
        s.gone = true;
        s.dead = true;
      }
      return;
    }
    if (top < SEA + 0.15 && city.isWater(s.x, s.z)) {
      s.gone = true;
      s.dead = true;
      s.settled = true;
      return;
    }
    s.y = top;
    s.settled = true;
  }

  // ---------------------------------------------------------------- birds (fixed pool)
  const birds = [];
  for (let i = 0; i < MAX_BIRDS; i++) {
    birds.push({
      on: false,
      mode: 'idle',
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      px: 0,
      py: 0,
      pz: 0,
      yaw: 0,
      pitch: 0,
      roll: 0,
      spinX: 0,
      spinY: 0,
      spinZ: 0,
      s: 1,
      phase: Math.random(),
      rate: FLAP_RATE,
      glide: 0,
      flapT: 0,
      t: 0,
      life: 0,
      cx: 0,
      cy: 0,
      cz: 0,
      R: 20,
      dir: 1,
      speed: 9,
      slot: null,
      boat: null,
      lx: 0,
      ly: 0,
      lz: 0,
      lyaw: 0,
      where: '',
      floorY: 0,
      floorT: 0,
      rayT: 0,
      ghost: 0,
      hover: 0,
      leaveX: 0,
      leaveZ: 0,
    });
  }
  function freeBird() {
    for (let i = 0; i < birds.length; i++) if (!birds[i].on) return birds[i];
    return null;
  }
  function countMode(mode) {
    let n = 0;
    for (let i = 0; i < birds.length; i++)
      if (birds[i].on && birds[i].mode === mode) n++;
    return n;
  }
  function startBird(b, x, y, z, mode) {
    b.on = true;
    b.mode = mode;
    b.x = x;
    b.y = y;
    b.z = z;
    b.px = x;
    b.py = y;
    b.pz = z;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    b.t = 0;
    b.roll = 0;
    b.pitch = 0;
    b.glide = 0;
    b.hover = 0;
    b.ghost = 0;
    b.boat = null;
    b.slot = null;
    b.rate = FLAP_RATE * (0.9 + Math.random() * 0.25);
    b.s = SCALE_MIN + Math.random() * 0.16;
    b.floorY = Math.max(SEA, city.groundHeightAt(x, z));
    b.floorT = 0;
    b.rayT = Math.random() * 0.2;
    b.flapT = 1 + Math.random() * 3;
    // how hard it can swerve from a boat it did not see coming (some are slow to react)
    b.react = 0.55 + Math.random() * 0.6;
    return b;
  }
  /** A slot's gull takes off: away from (tx, tz), out to the side of a moving threat (tvx, tvz). */
  function takeOff(s, tx, tz, tvx, tvz) {
    s.gone = true;
    s.returnAt = clockT + 25 + Math.random() * 40;
    staticDirty = true;
    const b = freeBird();
    if (!b) return;
    startBird(b, s.x, s.y + (s.sit ? 0.05 : 0.02), s.z, 'flee');
    b.s = s.s;
    b.slot = s;
    b.yaw = s.h;
    let ax = s.x - tx;
    let az = s.z - tz;
    let al = Math.hypot(ax, az) || 1;
    ax /= al;
    az /= al;
    const tv = Math.hypot(tvx, tvz);
    if (tv > 2) {
      // a vehicle: out to the side of its path, the side the gull is on
      const fx = tvx / tv;
      const fz = tvz / tv;
      const side = fx * az - fz * ax > 0 ? 1 : -1;
      ax = -fz * side * 0.85 + ax * 0.3;
      az = fx * side * 0.85 + az * 0.3;
      al = Math.hypot(ax, az) || 1;
      ax /= al;
      az /= al;
    }
    // each gull of a group picks its own line
    const jit = (Math.random() - 0.5) * 0.9;
    const jc = Math.cos(jit);
    const js = Math.sin(jit);
    b.leaveX = ax * jc - az * js;
    b.leaveZ = ax * js + az * jc;
    ax = b.leaveX;
    az = b.leaveZ;
    b.vx = ax * 3.5;
    b.vz = az * 3.5;
    b.vy = 3.2;
    b.rate = FLAP_RATE * 1.7;
    b.hover = 0.35; // the first instant: wings up, legs down (the second download)
    b.life = 2.4 + Math.random() * 1.6;
    if (clockT - lastCall > 2.5 && Math.random() < 0.5) {
      lastCall = clockT;
      game.audio?.play?.('gull', {
        position: { x: s.x, y: s.y + 1, z: s.z },
        volume: 0.7,
      });
    }
  }
  let lastCall = -9;
  function beginCircle(b, cx, cz, cy) {
    b.mode = 'circle';
    b.cx = cx;
    b.cz = cz;
    b.cy = cy;
    b.R = 14 + Math.random() * 26;
    b.dir = Math.random() < 0.5 ? -1 : 1;
    b.speed = 8 + Math.random() * 2.5;
    b.t = 0;
    b.life = 40 + Math.random() * 90;
  }
  function spawnFlock(x, z, n) {
    const base = Math.max(SEA, city.groundHeightAt(x, z));
    const cy = base + 10 + Math.random() * 22;
    let made = 0;
    for (let i = 0; i < n; i++) {
      const b = freeBird();
      if (!b) break;
      const a = Math.random() * 6.28;
      const r = 10 + Math.random() * 20;
      startBird(
        b,
        x + Math.cos(a) * r,
        cy + (Math.random() - 0.5) * 6,
        z + Math.sin(a) * r,
        'circle',
      );
      beginCircle(b, x, z, cy + (Math.random() - 0.5) * 8);
      b.yaw = a + Math.PI / 2;
      b.vx = Math.sin(b.yaw) * b.speed;
      b.vz = Math.cos(b.yaw) * b.speed;
      b.glide = 1;
      made++;
    }
    return made;
  }

  // ---------------------------------------------------------------- hits
  /** A gull meets a boat or a solid surface: it tumbles, carried along by what hit it. */
  function knock(b, info, nx, ny, nz, carry = false) {
    stats.hits++;
    b.mode = 'fall';
    b.t = 0;
    b.boat = info;
    b.hover = 0;
    b.glide = 0.4;
    b.rate = 0;
    b.ghost = 0;
    const kick = 2 + Math.random() * 2;
    if (info) {
      stats.boatHits++;
      // carried along by the boat: into the cockpit, or up and off its side
      const keep = carry ? 1 : 0.75;
      const k = carry ? 0.6 : kick;
      b.vx = info.vx * keep + nx * k;
      b.vy = Math.max(
        carry ? 0.8 : 1.5,
        info.vy + (carry ? 1 : 2) + Math.random() * 1.5,
      );
      b.vz = info.vz * keep + nz * k;
    } else {
      b.vx = b.vx * -0.25 + nx * kick;
      b.vy = Math.max(0.5, ny * kick);
      b.vz = b.vz * -0.25 + nz * kick;
    }
    b.spinX = (Math.random() - 0.5) * 18;
    b.spinY = (Math.random() - 0.5) * 10;
    b.spinZ = (Math.random() - 0.5) * 18;
    b.floorT = 0;
    if (b.slot) {
      b.slot = null;
    }
    game.emit?.('gullHit', {
      x: b.x,
      y: b.y,
      z: b.z,
      boat: info?.boat || null,
    });
  }
  /** Lying where it fell: on a boat's deck (in the boat's frame), the water or the ground. */
  function goDown(b, where, info) {
    b.mode = 'down';
    b.where = where;
    b.t = 0;
    b.life = where === 'ground' ? 4 + Math.random() * 4 : 6 + Math.random() * 4;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    b.lyaw = Math.random() * 6.28;
    b.roll = (Math.random() < 0.5 ? -1 : 1) * (where === 'water' ? 0.9 : 1.35);
    b.pitch = 0;
    b.boat = info || null;
    if (info) {
      const p = toLocal(info, b.x, b.y, b.z);
      b.lx = p.x;
      b.ly = p.y;
      b.lz = p.z;
    }
    if (where === 'water') {
      const e = Math.max(10, 0.5 * Math.abs(b.vy) * Math.abs(b.vy) * 8);
      game.water?.splash?.(b.x, waterY(b.x, b.z), b.z, e, 0.35, true);
    }
  }

  // ---------------------------------------------------------------- flight
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler(0, 0, 0, 'YXZ');
  const _s = new THREE.Vector3();
  const _p = new THREE.Vector3();
  const _mat = new THREE.Matrix4();
  const _mat2 = new THREE.Matrix4();
  let ax = 0;
  let ay = 0;
  let az = 0;

  /** Steering toward a desired velocity, accel-limited (written into ax / ay / az). */
  function seek(b, dvx, dvy, dvz, maxA) {
    let x = dvx - b.vx;
    let y = dvy - b.vy;
    let z = dvz - b.vz;
    const l = Math.hypot(x, y, z);
    if (l > maxA) {
      x *= maxA / l;
      y *= maxA / l;
      z *= maxA / l;
    }
    ax = x;
    ay = y;
    az = z;
  }

  /** Look ahead for boats: pull up and out to the side; a contact with the drawn boat is a hit. */
  function avoidBoats(b, dt) {
    for (let i = 0; i < nearBoats.length; i++) {
      const info = nearBoats[i];
      const dx = b.x - info.px;
      const dz = b.z - info.pz;
      if (dx * dx + dz * dz > 50 * 50) continue;
      // relative motion in the boat's frame
      const rvx = b.vx - info.vx;
      const rvy = b.vy - info.vy;
      const rvz = b.vz - info.vz;
      const p = toLocal(info, b.x, b.y, b.z);
      const lx = p.x;
      const ly = p.y;
      const lz = p.z;
      const e = info.boat.mesh.matrixWorld.elements;
      // world -> local direction: the inverse matrix's rotation part
      const ie = info.inv.elements;
      const lvx = ie[0] * rvx + ie[4] * rvy + ie[8] * rvz;
      const lvy = ie[1] * rvx + ie[5] * rvy + ie[9] * rvz;
      const lvz = ie[2] * rvx + ie[6] * rvy + ie[10] * rvz;
      // contact: the step this frame, relative to the boat, against the drawn mesh
      if (b.ghost <= 0 && insideBox(info, p, 0.6)) {
        const rs = Math.hypot(rvx, rvy, rvz);
        const step = rs * dt + 0.35;
        if (rs > 0.01) {
          const h = meshHit(
            info,
            b.x - (rvx / rs) * 0.25,
            b.y - (rvy / rs) * 0.25,
            b.z - (rvz / rs) * 0.25,
            rvx / rs,
            rvy / rs,
            rvz / rs,
            step,
          );
          if (h) {
            const sx = lx > (info.min.x + info.max.x) / 2 ? 1 : -1;
            // over the cockpit (the inner part of the beam): it drops into the boat; on the hull's side or the
            // outer rail it is thrown off into the water
            const hl = toLocal(info, h.point.x, h.point.y, h.point.z);
            const half = (info.max.x - info.min.x) / 2;
            const inner =
              Math.abs(hl.x - (info.min.x + info.max.x) / 2) < half * 0.75;
            if (inner && h.face) {
              // bounced off what it hit (a windshield, the console front): drops down on the open side of it
              _n.copy(h.face.normal).transformDirection(h.object.matrixWorld);
              if (_n.x * rvx + _n.y * rvy + _n.z * rvz > 0) _n.negate();
              b.x = h.point.x + _n.x * 0.25;
              b.y = h.point.y + Math.max(0, _n.y) * 0.25;
              b.z = h.point.z + _n.z * 0.25;
              knock(b, info, _n.x, _n.y, _n.z, true);
            } else {
              knock(b, info, e[0] * sx, 0.5, e[2] * sx, false);
            }
            return true;
          }
        }
      }
      // look ahead 1.4 s along the relative motion against the box grown by a margin
      let threat = -1;
      for (let k = 1; k <= 4; k++) {
        const tt = k * 0.35;
        _p.set(lx + lvx * tt, ly + lvy * tt, lz + lvz * tt);
        if (insideBox(info, _p, 1.4)) {
          threat = tt;
          break;
        }
      }
      if (threat < 0 && !insideBox(info, p, 1.0)) continue;
      stats.avoids++;
      const urgency = threat < 0 ? 1 : 1 - threat / 1.6;
      // away from the boat's centerline (its local x axis in the world), and up over it
      const cxl = (info.min.x + info.max.x) / 2;
      const sx = lx > cxl ? 1 : -1;
      const reach = b.react;
      ax += e[0] * sx * 14 * urgency * reach;
      az += e[2] * sx * 14 * urgency * reach;
      ay += 16 * urgency * reach;
    }
    return false;
  }

  /** Structures and cars ahead (Rapier), the ground and the water under it. Returns true on a hit. */
  function avoidWorld(b, dt) {
    const sp = Math.hypot(b.vx, b.vy, b.vz);
    if ((b.floorT -= dt) <= 0) {
      b.floorT = 0.25 + Math.random() * 0.1;
      b.floorY = Math.max(waterY(b.x, b.z), city.groundHeightAt(b.x, b.z));
    }
    // keep off the ground and the water (the landing approach and the take-off are allowed close)
    const minH =
      b.mode === 'land' || b.mode === 'flee' || b.mode === 'straight' ? 0.3 : 3;
    const clear = b.y - b.floorY;
    if (clear < minH) ay += (minH - clear) * 6;
    if (b.y < b.floorY + 0.05 && b.mode !== 'land') {
      b.y = b.floorY + 0.05;
      if (b.vy < 0) b.vy = 0;
    }
    // ahead: only near the camera and low enough to meet something
    if (sp < 0.5 || clear > 60 || b.camD > 180) return false;
    if ((b.rayT -= dt) > 0) return false;
    b.rayT = 0.15 + Math.random() * 0.08;
    const look = Math.max(4, sp * 1.3);
    if (!castAhead(b.x, b.y, b.z, b.vx / sp, b.vy / sp, b.vz / sp, look))
      return false;
    if (b.ghost <= 0 && rayHit.toi < sp * 0.2 + 0.3) {
      knock(b, null, rayHit.nx, rayHit.ny, rayHit.nz);
      return true;
    }
    // turn away along the surface normal and climb
    const u = 1 - rayHit.toi / look;
    ax += rayHit.nx * 18 * u;
    az += rayHit.nz * 18 * u;
    ay += (6 + Math.max(0, rayHit.ny) * 8) * u;
    stats.avoids++;
    return false;
  }

  function steerMode(b, dt, cam) {
    const pp = playerPos();
    switch (b.mode) {
      case 'circle': {
        // drift with the breeze, a slow rise and fall
        b.cx += windX * dt;
        b.cz += windZ * dt;
        const a = Math.atan2(b.z - b.cz, b.x - b.cx) + b.dir * 0.45;
        const tx = b.cx + Math.cos(a) * b.R;
        const tz = b.cz + Math.sin(a) * b.R;
        let dx = tx - b.x;
        let dz = tz - b.z;
        const l = Math.hypot(dx, dz) || 1;
        dx /= l;
        dz /= l;
        const ty = b.cy + Math.sin(b.t * 0.21 + b.phase * 6) * 3;
        seek(
          b,
          dx * b.speed,
          clamp((ty - b.y) * 0.4, -2, 2.5),
          dz * b.speed,
          5,
        );
        if (b.t > b.life && b.camD > 120) {
          b.mode = 'leave';
          const l2 = Math.hypot(b.x - cam.x, b.z - cam.z) || 1;
          b.leaveX = (b.x - cam.x) / l2;
          b.leaveZ = (b.z - cam.z) / l2;
        }
        break;
      }
      case 'straight': {
        // tests: holds its line and height (a gull skimming the water that does not see the boat)
        seek(b, b.vx, 0, b.vz, 4);
        break;
      }
      case 'leave': {
        seek(b, b.leaveX * 11, 0.8, b.leaveZ * 11, 4);
        break;
      }
      case 'flee': {
        // burst up and away, then circle out over the water
        const climb = b.t < 1.2 ? 4 : 2;
        seek(b, b.leaveX * 9, climb, b.leaveZ * 9, 9);
        if (b.t > b.life) {
          const cx = b.x + b.leaveX * 22;
          const cz = b.z + b.leaveZ * 22;
          const base = Math.max(SEA, b.floorY);
          beginCircle(
            b,
            cx,
            cz,
            Math.max(b.y + 4, base + 9 + Math.random() * 10),
          );
          b.slot = null;
          b.life = 18 + Math.random() * 30;
        }
        break;
      }
      case 'land': {
        const s = b.slot;
        if (!s || !s.live) {
          beginCircle(b, b.x, b.z, b.y + 6);
          break;
        }
        const dx = s.x - b.x;
        const dz = s.z - b.z;
        const d = Math.hypot(dx, dz) || 0.001;
        const ty = s.y + Math.min(14, d * 0.35);
        const sp = d < 5 ? Math.max(0.8, d * 0.9) : 9;
        seek(
          b,
          (dx / d) * sp,
          clamp((ty - b.y) * 1.2, -4, 3),
          (dz / d) * sp,
          d < 5 ? 10 : 5,
        );
        b.hover = d < 4 ? 1 : 0;
        if (d < 0.5 && Math.abs(b.y - s.y) < 0.4) {
          s.gone = false;
          s.returnAt = 0;
          staticDirty = true;
          b.on = false;
        }
        // the player came back: give up and go
        if (pp && Math.hypot(s.x - pp.x, s.z - pp.z) < 14) {
          s.returnAt = clockT + 30;
          beginCircle(b, b.x + (b.x - pp.x), b.z + (b.z - pp.z), b.y + 8);
        }
        break;
      }
      case 'follow': {
        const info = b.boat;
        if (!info || !info.boat.playerDriven || b.t > b.life) {
          b.boat = null;
          beginCircle(b, b.x, b.z, b.y + 3);
          break;
        }
        // over the wake, behind and above the stern, swapping sides now and then
        const e = info.boat.mesh.matrixWorld.elements;
        const back = info.min.z - 3 - b.R * 0.2;
        const side = Math.sin(b.t * 0.3 + b.phase * 6) * (3 + b.R * 0.15);
        const tx = info.px + e[8] * back + e[0] * side;
        const tz = info.pz + e[10] * back + e[2] * side;
        const ty = info.py + info.max.y + 3 + b.R * 0.12;
        const dx = tx - b.x;
        const dz = tz - b.z;
        seek(
          b,
          info.vx + clamp(dx * 0.8, -8, 8),
          clamp((ty - b.y) * 1.2, -3, 3),
          info.vz + clamp(dz * 0.8, -8, 8),
          9,
        );
        // hanging over a slow boat: wings up, holding station
        b.hover = info.speed < 4 && Math.hypot(dx, dz) < 4 ? 1 : 0;
        break;
      }
      default:
        ax = 0;
        ay = 0;
        az = 0;
    }
  }

  function fly(b, dt, cam) {
    b.t += dt;
    if (b.ghost > 0) b.ghost -= dt;
    steerMode(b, dt, cam);
    if (!b.on || b.mode === 'down') return;
    if (avoidBoats(b, dt)) return;
    if (avoidWorld(b, dt)) return;
    b.vx += ax * dt;
    b.vy += ay * dt;
    b.vz += az * dt;
    const hs = Math.hypot(b.vx, b.vz);
    const maxS = b.mode === 'follow' ? 32 : 14;
    if (hs > maxS) {
      b.vx *= maxS / hs;
      b.vz *= maxS / hs;
    }
    b.vy = clamp(b.vy, -6, 6);
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    // facing, bank into the turn, pitch with the climb
    if (hs > 0.6) {
      const yaw = Math.atan2(b.vx, b.vz);
      const turn = wrapAngle(yaw - b.yaw);
      b.yaw += turn * Math.min(1, dt * 6);
      const lat = (turn / Math.max(dt, 1e-3)) * hs * 0.02;
      b.roll += (clamp(-lat * 0.5, -0.8, 0.8) - b.roll) * Math.min(1, dt * 3);
    } else {
      b.roll *= 1 - Math.min(1, dt * 3);
    }
    b.pitch +=
      (clamp(-Math.atan2(b.vy, Math.max(hs, 1)) * 0.8, -0.6, 0.6) - b.pitch) *
      Math.min(1, dt * 4);
    // flap when climbing or slow, else glide in bouts
    b.flapT -= dt;
    let wantGlide = b.flapT < 0 ? 1 : 0;
    if (b.flapT < -4 - b.phase * 5) b.flapT = 1.2 + Math.random() * 1.8;
    if (b.vy > 0.8 || hs < 6 || b.mode === 'flee') wantGlide = 0;
    b.glide += (wantGlide - b.glide) * Math.min(1, dt * 2.5);
    if (b.hover > 0 && b.mode === 'flee') b.hover -= dt;
  }

  function fall(b, dt) {
    b.t += dt;
    b.vy -= G * dt;
    const drag = 1 - Math.min(1, dt * 0.6);
    b.vx *= drag;
    b.vz *= drag;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    b.yaw += b.spinY * dt;
    b.pitch += b.spinX * dt;
    b.roll += b.spinZ * dt;
    // onto a boat's deck (any boat under it, not only the one that hit it)
    for (let i = 0; i < nearBoats.length; i++) {
      const info = nearBoats[i];
      const p = toLocal(info, b.x, b.y, b.z);
      if (
        p.x < info.min.x ||
        p.x > info.max.x ||
        p.z < info.min.z ||
        p.z > info.max.z ||
        p.y > info.max.y + 1
      ) {
        continue;
      }
      const relVy = b.vy - info.vy;
      if (relVy > 0) continue;
      const h = meshHit(
        info,
        b.x,
        b.y + 0.3,
        b.z,
        0,
        -1,
        0,
        0.3 + Math.abs(relVy) * dt + 0.1,
      );
      // it comes to rest only on a floor-like surface (a windshield or a rail top lets it slide on down)
      const floor =
        h &&
        h.face &&
        _n.copy(h.face.normal).transformDirection(h.object.matrixWorld).y >
          0.75;
      if (floor) {
        b.x = h.point.x;
        b.y = h.point.y + 0.04;
        b.z = h.point.z;
        b.deckPart = h.object.name || h.object.parent?.name || '';
        goDown(b, 'deck', info);
        return;
      }
    }
    if ((b.floorT -= dt) <= 0) {
      b.floorT = 0.12;
      const g = city.groundHeightAt(b.x, b.z);
      const top = b.camD < 200 ? surfaceBelow(b.x, b.y + 0.5, b.z, 30) : NaN;
      b.floorY = Math.max(g, Number.isFinite(top) ? top : -1e9);
      b.water = city.isWater(b.x, b.z) && b.floorY < SEA + 0.1;
    }
    if (b.water) {
      const wy = waterY(b.x, b.z);
      if (b.y <= wy) {
        b.y = wy;
        goDown(b, 'water', null);
      }
    } else if (b.y <= b.floorY + 0.05) {
      b.y = b.floorY + 0.05;
      goDown(b, 'ground', null);
    }
  }

  /** Dazed where it fell, then upright, then off again. */
  function down(b, dt) {
    b.t += dt;
    if (b.where === 'deck') {
      const info = b.boat;
      if (!info || info.boat.disposed || !info.boat.mesh.visible) {
        // the boat is gone from under it
        b.mode = 'fall';
        b.t = 0;
        return;
      }
      _p.set(b.lx, b.ly, b.lz).applyMatrix4(info.boat.mesh.matrixWorld);
      b.x = _p.x;
      b.y = _p.y;
      b.z = _p.z;
    } else if (b.where === 'water') {
      b.y = waterY(b.x, b.z);
      b.x += windX * 0.15 * dt;
      b.z += windZ * 0.15 * dt;
    }
    // lying on its side for the first part, then it rights itself
    const up = b.t > b.life * 0.5;
    if (up) b.roll *= 1 - Math.min(1, dt * 5);
    if (b.t > b.life) {
      // up and away; clear of the boat it was lying on for a moment
      const info = b.boat;
      b.mode = 'flee';
      b.t = 0;
      b.life = 2.5;
      b.ghost = 1.0;
      b.roll = 0;
      b.pitch = 0;
      const a = Math.random() * 6.28;
      b.leaveX = Math.cos(a);
      b.leaveZ = Math.sin(a);
      b.vx = (info ? info.vx : 0) + b.leaveX * 2;
      b.vz = (info ? info.vz : 0) + b.leaveZ * 2;
      b.vy = 4;
      b.yaw = Math.atan2(b.leaveX, b.leaveZ);
      b.rate = FLAP_RATE * 1.7;
      b.hover = 0.4;
      b.boat = null;
      b.glide = 0;
    }
  }

  // ---------------------------------------------------------------- drawing
  const counts = {
    fly: [0, 0],
    perch: [0, 0],
    sit: [0, 0],
    hover: [0, 0],
  };
  const staticCounts = { perch: [0, 0], sit: [0, 0] };

  function writeInstance(pool, i, m, phase, rate, glide) {
    m.toArray(pool.mesh.instanceMatrix.array, i * 16);
    const a = pool.anim.array;
    a[i * 4] = phase;
    a[i * 4 + 1] = rate;
    a[i * 4 + 2] = glide;
    a[i * 4 + 3] = 0;
  }
  function writeHover(lod, i, m) {
    const pool = models.pools.hover[lod];
    if (!pool) return false;
    if (i >= pool.max) return false;
    for (let j = 0; j < pool.parts.length; j++) {
      m.toArray(pool.parts[j].instanceMatrix.array, i * 16);
    }
    return true;
  }
  function birdMatrix(x, y, z, yaw, pitch, roll, s) {
    _e.set(pitch, yaw, roll, 'YXZ');
    _q.setFromEuler(_e);
    _s.set(s, s, s);
    _p.set(x, y, z);
    return _mat.compose(_p, _q, _s);
  }
  function writeStatic(cam) {
    staticCounts.perch[0] = 0;
    staticCounts.perch[1] = 0;
    staticCounts.sit[0] = 0;
    staticCounts.sit[1] = 0;
    const info = models.info;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (s.gone) continue;
      const d = Math.hypot(s.x - cam.x, s.z - cam.z);
      if (d > DRAW_PERCH) continue;
      const pose = s.sit ? 'sit' : 'perch';
      const lod = d < LOD1_AT ? 0 : 1;
      const pool = models.pools[pose][lod];
      const n = staticCounts[pose][lod];
      if (!pool || n >= pool.max - 24) continue;
      // feet on the surface (perch), riding low in the water (sit)
      const y = s.sit
        ? waterSit(s.x, s.z) - info.waterY * s.s
        : s.y - info.feetY * s.s;
      birdMatrix(s.x, y, s.z, s.h, 0, 0, s.s);
      writeInstance(pool, n, _mat, s.phase, 0.18 + s.phase * 0.08, 0);
      staticCounts[pose][lod] = n + 1;
    }
  }
  function waterSit(x, z) {
    return waterY(x, z) - 0.05;
  }
  let sitBobT = 0;

  function draw(cam) {
    if (!loaded) return;
    const P = models.pools;
    if (staticDirty) {
      staticDirty = false;
      writeStatic(cam);
    }
    counts.fly[0] = 0;
    counts.fly[1] = 0;
    counts.hover[0] = 0;
    counts.hover[1] = 0;
    counts.perch[0] = staticCounts.perch[0];
    counts.perch[1] = staticCounts.perch[1];
    counts.sit[0] = staticCounts.sit[0];
    counts.sit[1] = staticCounts.sit[1];
    const info = models.info;
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      if (!b.on) continue;
      const d = b.camD;
      if (d > 520) continue;
      const lod = d < LOD1_AT ? 0 : 1;
      if (b.mode === 'down') {
        // lying (sit pose on its side), then upright: standing on a deck / the ground, sitting on the water
        const upright = b.t > b.life * 0.5;
        const pose = b.where === 'water' || !upright ? 'sit' : 'perch';
        const pool = P[pose][lod];
        const n = counts[pose][lod];
        if (!pool || n >= pool.max) continue;
        const off = pose === 'sit' ? info.waterY : info.feetY;
        if (b.where === 'deck' && b.boat) {
          // in the boat's frame: lying on the deck, rolled, then standing up
          _e.set(0, b.lyaw, b.roll, 'YXZ');
          _q.setFromEuler(_e);
          _s.set(b.s, b.s, b.s);
          const lift =
            -off * b.s * Math.cos(b.roll) + Math.abs(Math.sin(b.roll)) * 0.06;
          _p.set(b.lx, b.ly + lift, b.lz);
          _mat2.compose(_p, _q, _s);
          _mat.multiplyMatrices(b.boat.boat.mesh.matrixWorld, _mat2);
        } else {
          const lift =
            -off * b.s * Math.cos(b.roll) + Math.abs(Math.sin(b.roll)) * 0.06;
          birdMatrix(b.x, b.y + lift, b.z, b.lyaw, 0, b.roll, b.s);
        }
        writeInstance(pool, n, _mat, b.phase, upright ? 0.25 : 0, 0);
        counts[pose][lod] = n + 1;
        continue;
      }
      // hanging in the wind / taking off / landing: the second download
      if (b.hover > 0 && models.info.hover) {
        const n = counts.hover[lod];
        birdMatrix(
          b.x,
          b.y - 0.3 * b.s,
          b.z,
          b.yaw,
          b.pitch * 0.3,
          b.roll * 0.3,
          b.s,
        );
        if (writeHover(lod, n, _mat)) {
          counts.hover[lod] = n + 1;
          continue;
        }
      }
      const pool = P.fly[lod];
      const n = counts.fly[lod];
      if (!pool || n >= pool.max) continue;
      birdMatrix(b.x, b.y, b.z, b.yaw, b.pitch, b.roll, b.s);
      writeInstance(
        pool,
        n,
        _mat,
        b.phase,
        b.rate,
        b.mode === 'fall' ? 0.3 : b.glide,
      );
      counts.fly[lod] = n + 1;
    }
    for (let pi = 0; pi < VAT_POSES.length; pi++) {
      const pose = VAT_POSES[pi];
      for (let lod = 0; lod < 2; lod++) {
        const pool = P[pose][lod];
        if (!pool) continue;
        const n = counts[pose][lod];
        pool.mesh.count = n;
        pool.mesh.visible = n > 0;
        if (n > 0) {
          pool.mesh.instanceMatrix.needsUpdate = true;
          pool.anim.needsUpdate = true;
        }
      }
    }
    for (let lod = 0; lod < 2; lod++) {
      const pool = P.hover[lod];
      if (!pool) continue;
      const n = counts.hover[lod];
      for (let j = 0; j < pool.parts.length; j++) {
        const im = pool.parts[j];
        im.count = n;
        im.visible = n > 0;
        if (n > 0) im.instanceMatrix.needsUpdate = true;
      }
    }
    stats.hover = counts.hover[0] + counts.hover[1];
  }

  // ---------------------------------------------------------------- update
  let clockT = 0;
  let active = false;
  let chkT = 0;
  let scanT = 0;
  let nearT = 0;
  let ambT = 2;
  let lodT = 0;
  let coast = 0;
  let windX = 0.6;
  let windZ = -0.3;
  const camAt = { x: 1e9, z: 1e9 };
  function playerPos() {
    return game.player?.position || null;
  }
  function playerVehicle() {
    return game.player?.state?.vehicle || null;
  }
  // how much shore and open water is around the camera (0..1), sampled on two rings
  function coastiness(cx, cz) {
    let w = 0;
    let n = 0;
    for (let a = 0; a < 12; a++) {
      const an = (a / 12) * Math.PI * 2;
      for (let ri = 0; ri < RINGS.length; ri++) {
        const r = RINGS[ri];
        if (city.isWater(cx + Math.cos(an) * r, cz + Math.sin(an) * r)) w++;
        n++;
      }
    }
    const f = w / n;
    // shore (a mix) is best, open water next, inland nothing
    return f <= 0 ? 0 : Math.min(1, 0.35 + f * 1.3 - Math.max(0, f - 0.85) * 2);
  }
  function isNight() {
    const h = game.timeOfDay ?? 12;
    return h < 6.2 || h > 19.9;
  }

  game.updaters.push((dt) => {
    const t0 = performance.now();
    const cam = game.camera?.position;
    if (!cam || !dt) return;
    clockT += dt;
    models.uT.value += dt;
    sitBobT += dt;
    if ((chkT -= dt) <= 0) {
      chkT = 1;
      const was = active;
      active = !game.interiors?.current && !inGlades(cam.x, cam.z);
      group.visible = active;
      coast = active ? coastiness(cam.x, cam.z) : 0;
      if (game.wind && Number.isFinite(game.wind.x)) {
        windX = game.wind.x * 0.4;
        windZ = (game.wind.z ?? 0) * 0.4;
      }
      if (was && !active) {
        for (const b of birds) b.on = false;
        staticDirty = true;
      }
    }
    if (!active) return;
    const pp = playerPos() || cam;
    refreshBoats(cam, dt);

    // the flock
    let nFly = 0;
    let nDown = 0;
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      if (!b.on) continue;
      b.camD = Math.hypot(b.x - cam.x, b.z - cam.z);
      if (b.camD > 560 && b.mode !== 'land') {
        b.on = false;
        continue;
      }
      if (b.mode === 'fall') fall(b, dt);
      else if (b.mode === 'down') {
        down(b, dt);
        nDown++;
      } else {
        fly(b, dt, cam);
        nFly++;
      }
    }
    stats.flying = nFly;
    stats.down = nDown;

    // reactions (5 Hz): startle, take off after the delay, come back later
    if ((nearT -= dt) <= 0) {
      nearT = 0.1;
      react(pp, cam);
    }
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (s.startle < 0 || s.gone) continue;
      s.startle -= dt;
      if (s.startle <= 0) {
        s.startle = -1;
        takeOff(s, s.threatX, s.threatZ, s.threatVX, s.threatVZ);
      }
    }

    // ambient circling over the coast
    if ((ambT -= dt) <= 0) {
      ambT = 1.5;
      ambient(cam);
    }

    // streaming: drop far cells, add a few near ones
    if ((scanT -= dt) <= 0) {
      scanT = 0.5;
      stream(cam);
    }
    if ((lodT -= dt) <= 0 && Math.hypot(cam.x - camAt.x, cam.z - camAt.z) > 4) {
      lodT = 0.25;
      camAt.x = cam.x;
      camAt.z = cam.z;
      staticDirty = true;
    }
    // the rafts ride the swell
    if (sitBobT > 0.25) {
      sitBobT = 0;
      staticDirty = true;
    }
    draw(cam);
    stats.ms = stats.ms * 0.95 + (performance.now() - t0) * 0.05;
  });

  function react(pp, cam) {
    const veh = playerVehicle();
    const vs = veh ? Math.abs(veh.speed ?? 0) : 0;
    let tvx = 0;
    let tvz = 0;
    if (veh && vs > 1) {
      const h = veh.heading ?? 0;
      tvx = Math.sin(h) * vs;
      tvz = Math.cos(h) * vs;
    }
    // a fast boat or car scares them from farther away
    const r = veh ? 12 + Math.min(vs, 30) * 0.6 : 7.5;
    const r2 = r * r;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (s.gone) {
        if (!s.dead && s.returnAt && clockT > s.returnAt) comeBack(s, pp);
        continue;
      }
      const d2 = (s.x - pp.x) ** 2 + (s.z - pp.z) ** 2;
      if (!s.settled && d2 < SETTLE_R * SETTLE_R) {
        settle(s);
        staticDirty = true;
      }
      if (d2 < r2 && s.startle < 0 && Math.abs(s.y - pp.y) < 12) {
        // a short startle: the last gulls of a group go a beat after the first
        s.startle = (s.sit ? 0.15 : 0.05) + Math.random() * 0.45;
        s.threatX = pp.x;
        s.threatZ = pp.z;
        s.threatVX = tvx;
        s.threatVZ = tvz;
      }
    }
    // a few gulls follow the player's boat over its wake
    if (veh?.isBoat && vs > 6) {
      const info = boatInfo.get(veh);
      if (info && countMode('follow') < 3 && Math.random() < 0.04) {
        let best = null;
        let bd = 160;
        for (const b of birds) {
          if (!b.on || b.mode !== 'circle') continue;
          const d = Math.hypot(b.x - info.px, b.z - info.pz);
          if (d < bd) {
            bd = d;
            best = b;
          }
        }
        if (!best && Math.random() < 0.3) {
          best = freeBird();
          if (best) {
            const e = veh.mesh.matrixWorld.elements;
            startBird(
              best,
              info.px - e[8] * 40,
              info.py + 12,
              info.pz - e[10] * 40,
              'circle',
            );
            best.yaw = veh.heading ?? 0;
          }
        }
        if (best) {
          best.mode = 'follow';
          best.boat = info;
          best.t = 0;
          best.life = 30 + Math.random() * 40;
          best.R = Math.random() * 20;
        }
      }
    }
  }

  /** A flushed slot fills again: a gull flies in and lands there (or simply is there, if none is free). */
  function comeBack(s, pp) {
    if (pp && Math.hypot(s.x - pp.x, s.z - pp.z) < 35) {
      s.returnAt = clockT + 10;
      return;
    }
    s.returnAt = 0;
    const b = freeBird();
    if (!b || s.sit) {
      s.gone = false;
      staticDirty = true;
      return;
    }
    const a = Math.random() * 6.28;
    startBird(
      b,
      s.x + Math.cos(a) * 70,
      s.y + 18,
      s.z + Math.sin(a) * 70,
      'land',
    );
    b.slot = s;
    b.yaw = a + Math.PI;
    b.vx = -Math.cos(a) * 8;
    b.vz = -Math.sin(a) * 8;
  }

  function ambient(cam) {
    const want = Math.round(coast * (isNight() ? 4 : 22));
    let n = 0;
    for (const b of birds) {
      if (b.on && (b.mode === 'circle' || b.mode === 'follow')) n++;
    }
    if (n >= want) return;
    // a group over the shore or the water, 90-260 m from the camera
    for (let tries = 0; tries < 6; tries++) {
      const a = Math.random() * 6.28;
      const r = 90 + Math.random() * 170;
      const x = cam.x + Math.cos(a) * r;
      const z = cam.z + Math.sin(a) * r;
      if (inGlades(x, z)) continue;
      if (!city.isWater(x, z) && !towardWater(x, z, 40, tw)) continue;
      spawnFlock(x, z, 1 + ((Math.random() * Math.min(4, want - n)) | 0));
      return;
    }
  }

  function stream(cam) {
    const rc = Math.ceil(R_CELLS / CELL);
    const ci0 = Math.floor(cam.x / CELL);
    const cj0 = Math.floor(cam.z / CELL);
    let changed = false;
    for (const [k, c] of cells) {
      if (Math.hypot(c.cx - cam.x, c.cz - cam.z) > R_CELLS + 120) {
        for (const s of c.slots) s.live = false;
        cells.delete(k);
        changed = true;
      }
    }
    let built = 0;
    for (let dj = -rc; dj <= rc && built < 4; dj++) {
      for (let di = -rc; di <= rc && built < 4; di++) {
        const k = ci0 + di + ',' + (cj0 + dj);
        if (cells.has(k)) continue;
        const cx = (ci0 + di + 0.5) * CELL;
        const cz = (cj0 + dj + 0.5) * CELL;
        if (Math.hypot(cx - cam.x, cz - cam.z) > R_CELLS) continue;
        const list = genCell(ci0 + di, cj0 + dj);
        for (const s of list) s.live = true;
        cells.set(k, { cx, cz, slots: list });
        built++;
        changed = true;
      }
    }
    if (changed) {
      slots.length = 0;
      for (const c of cells.values()) {
        for (const s of c.slots) slots.push(s);
      }
      staticDirty = true;
    }
    stats.cells = cells.size;
    stats.slots = slots.length;
  }

  // gunfire flushes every gull within 45 m
  game.on?.('shot', (e) => {
    const o = e?.origin || e?.position || playerPos();
    if (o) flushNear(o.x, o.z, 45);
  });
  function flushNear(x, z, r = 25) {
    for (const s of slots) {
      if (!s.gone && s.startle < 0 && Math.hypot(s.x - x, s.z - z) < r) {
        s.startle = Math.random() * 0.5;
        s.threatX = x;
        s.threatZ = z;
        s.threatVX = 0;
        s.threatVZ = 0;
      }
    }
  }

  game.gulls = {
    stats,
    group,
    birds,
    slots,
    models,
    nearBoats,
    get active() {
      return active;
    },
    flushNear,
    spawnFlock,
    // tests / shots: a gull flying at (x, y, z) with velocity (vx, vy, vz), circling around (cx, cz) unless told
    spawnBird(x, y, z, vx = 0, vy = 0, vz = 0, mode = 'circle') {
      const b = freeBird();
      if (!b) return null;
      startBird(b, x, y, z, mode);
      b.vx = vx;
      b.vy = vy;
      b.vz = vz;
      b.yaw = Math.atan2(vx, vz);
      if (mode === 'circle') beginCircle(b, x, z, y);
      b.react = 1;
      return b;
    },
    // tests / shots: a group of standing (or sitting) gulls at (x, z)
    placeGroup(x, z, n = 4, sit = false) {
      const c = { cx: x, cz: z, slots: [] };
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.28;
        const sx = x + Math.cos(a) * 1.6;
        const sz = z + Math.sin(a) * 1.6;
        addSlot(
          c.slots,
          sx,
          sz,
          sit ? SEA : city.groundHeightAt(sx, sz),
          a,
          sit,
          7,
          7,
          i,
        );
      }
      for (const s of c.slots) s.live = true;
      cells.set('test' + x + ',' + z, c);
      slots.push(...c.slots);
      staticDirty = true;
      return c.slots;
    },
  };
}
