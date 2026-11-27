// Everglades nov20: an NPC at the stick of an airboat. Used by the glades airboat traffic (world/everglades/airboats.js)
// and the guided tour (activities/airboatTour). Two parts:
//  - steering: follows a route of water points (or wanders along the water), throttles down for bends and stops when
//    asked (b.ai.cruise = 0: the carjack code in gameplay.js sets that while it pulls the driver off)
//  - the captain: a seated person (game.npc.spawnPosed, the user's cast) parented to the boat at the driver's seat;
//    b.driver / b.ejectDriver() follow the cars' contract, so the shared jack-the-driver flow works on airboats too
// No per-frame allocation; the boat physics reads b.ctrl when b.ai is set (vehicles/boats.js).
import * as THREE from 'three';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// the driver's seat (boat-local, +z bow): the raised seat over the engine box of the Glade Runner 14
export const AIRBOAT_DRIVER = { x: 0, y: 0.86, z: -0.95 };
// the passenger bench in front of it (tour guests): two places side by side
export const AIRBOAT_GUESTS = [
  { x: 0.42, y: 0.42, z: 0.55 },
  { x: -0.42, y: 0.42, z: 0.55 },
];

/**
 * opts: { isWater(x, z), route: [{x, z}] | null (wander), loop, cruise (m/s), onWaypoint(i), onDone() }
 */
export function createPilot(b, opts = {}) {
  const P = {
    route: opts.route || null,
    i: 0,
    cruise: opts.cruise ?? 11,
    slowT: 0,
    done: false,
    wanderH: null,
    probeT: 0,
    turnBias: 0,
    stuckT: 0,
  };
  b.ai = { pilot: true, cruise: P.cruise };
  b.engineOn = true;
  const isWater = opts.isWater;
  // wander: keep to the water, turning toward the side that stays wet further ahead
  function wanderTarget(x, z, h) {
    if ((P.probeT -= 1) > 0) return h + P.turnBias;
    P.probeT = 8;
    const ok = (a, d) => isWater(x + Math.sin(a) * d, z + Math.cos(a) * d);
    let best = 0,
      bs = -1;
    for (const dh of [0, 0.3, -0.3, 0.6, -0.6, 1.0, -1.0, 1.5, -1.5]) {
      let s = 0;
      for (let d = 10; d <= 60; d += 10)
        if (ok(h + dh, d)) s++;
        else break;
      s -= Math.abs(dh) * 0.6;
      if (s > bs) {
        bs = s;
        best = dh;
      }
    }
    P.turnBias = best;
    return h + best;
  }
  function update(dt) {
    if (!b.ai || b.disposed || b.playerDriven) return;
    const tr = b.body.translation();
    const h = b.heading,
      sp = b.speed || 0;
    let want = h,
      speedWant = b.ai.cruise ?? P.cruise,
      dist = 1e9;
    if (P.route && !P.done) {
      const w = P.route[P.i];
      dist = Math.hypot(w.x - tr.x, w.z - tr.z);
      if (dist < (w.r || 9)) {
        opts.onWaypoint?.(P.i, w);
        if (w.pause) P.slowT = w.pause;
        P.i++;
        if (P.i >= P.route.length) {
          if (opts.loop) P.i = 0;
          else {
            P.done = true;
            opts.onDone?.();
          }
        }
        return;
      }
      want = Math.atan2(w.x - tr.x, w.z - tr.z);
      if (w.slow) speedWant = Math.min(speedWant, w.slow);
    } else if (!P.route && isWater) want = wanderTarget(tr.x, tr.z, h);
    const err = wrap(want - h);
    // slow down for tight turns, near the end of the route and while pausing at a viewpoint
    speedWant *= clamp(1.15 - Math.abs(err) * 0.9, 0.35, 1);
    if (P.route && P.i === P.route.length - 1)
      speedWant = Math.min(speedWant, 2 + dist * 0.3);
    if (P.slowT > 0) {
      P.slowT -= dt;
      speedWant = Math.min(speedWant, 2.5);
    }
    if (P.done || b.ai.cruise === 0) speedWant = 0;
    // stuck on a bank: back off and turn
    if (speedWant > 3 && sp < 1) P.stuckT += dt;
    else P.stuckT = Math.max(0, P.stuckT - dt);
    let thr = clamp(
      (speedWant - sp) * 0.35 + speedWant * 0.04,
      speedWant > 0 ? 0.15 : -0.4,
      1,
    );
    if (speedWant === 0) thr = sp > 1.5 ? -0.5 : 0;
    let steer = clamp(err * 1.8, -1, 1);
    if (P.stuckT > 2.5) {
      thr = -0.8;
      steer = -Math.sign(err || 1);
      if (P.stuckT > 4.5) P.stuckT = 0;
    }
    b.ctrl.throttle = thr;
    b.ctrl.steer = steer;
    b.ctrl.brake = 0;
  }
  function stop() {
    b.ctrl.throttle = 0;
    b.ctrl.steer = 0;
    P.done = true;
  }
  P.update = update;
  P.stop = stop;
  return P;
}

/**
 * Seat an NPC at the stick: game.npc.spawnPosed (sitting), parented to the boat. Sets b.driver and b.ejectDriver().
 * Returns the handle or null (no NPC system / cast still loading).
 */
export function seatCaptain(game, b, person = null) {
  if (!game.npc?.spawnPosed || b.driver) return b.driverHandle || null;
  let h = null;
  try {
    h = game.npc.spawnPosed({
      person,
      place: person ? undefined : 'fishing',
      pos: { x: 0, y: 0, z: 0 },
      rot: 0,
      pose: 'sit',
    });
  } catch (e) {
    h = null;
  }
  if (!h) return null;
  h.root.parent?.remove(h.root);
  b.mesh.add(h.root);
  // the 'sit' clip has the hips ~0.46 m above the root, the thighs forward: root under the seat cushion's front edge
  h.root.position.set(
    AIRBOAT_DRIVER.x,
    AIRBOAT_DRIVER.y - 0.44,
    AIRBOAT_DRIVER.z + 0.05,
  );
  h.root.rotation.set(0, 0, 0);
  h.root.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  b.driver = h.root;
  b.driverHandle = h;
  b.ejectDriver = () => ejectCaptain(game, b);
  return h;
}

const _out = new THREE.Vector3();
// the carjack: the captain goes over the side (the jack code spawns a fleeing ped at the returned spot)
const _rq = new THREE.Quaternion();
export function ejectCaptain(game, b) {
  removeCaptain(b);
  b.ai = null;
  b.ctrl.throttle = 0;
  b.ctrl.steer = 0;
  const tr = b.body.translation(),
    r = b.body.rotation();
  _out.set(1.6, 0, -0.6).applyQuaternion(_rq.set(r.x, r.y, r.z, r.w));
  return new THREE.Vector3(tr.x + _out.x, tr.y, tr.z + _out.z);
}
export function removeCaptain(b) {
  const h = b.driverHandle;
  if (h) {
    try {
      // spawnPosed's remove() takes the root out of the scene: it hangs on the boat, so unhook it first
      h.root.parent?.remove(h.root);
      h.remove();
    } catch (e) {
      /* */
    }
  }
  b.driver = null;
  b.driverHandle = null;
  b.ejectDriver = undefined;
}

// the tour boats' guest bench: a varnished plank seat across the hull in front of the driver (the Glade Runner's open
// hull has no seats of its own); top at AIRBOAT_GUESTS[].y, two plank legs down to the floor ribs
let benchMats = null;
export function addGuestBench(b) {
  if (b.guestBench) return b.guestBench;
  benchMats ||= {
    wood: new THREE.MeshStandardMaterial({
      color: 0x8a6a48,
      roughness: 0.6,
      metalness: 0,
    }),
    pad: new THREE.MeshStandardMaterial({
      color: 0x2c4a3a,
      roughness: 0.7,
      metalness: 0,
    }),
  };
  const g = new THREE.Group();
  g.name = 'guestBench';
  const top = AIRBOAT_GUESTS[0].y,
    z = AIRBOAT_GUESTS[0].z;
  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(1.62, 0.05, 0.42),
    benchMats.wood,
  );
  seat.position.set(0, top - 0.06, z);
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.05, 0.38),
    benchMats.pad,
  );
  pad.position.set(0, top - 0.015, z);
  g.add(seat, pad);
  for (const sx of [-0.62, 0.62]) {
    const leg = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, top + 0.1, 0.36),
      benchMats.wood,
    );
    leg.position.set(sx, (top - 0.1) / 2 - 0.05, z);
    g.add(leg);
  }
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  b.mesh.add(g);
  b.guestBench = g;
  return g;
}
