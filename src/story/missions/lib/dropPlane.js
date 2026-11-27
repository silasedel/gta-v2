// The drop plane of the smuggling run (storyboard panel 8): the user's single-engine high-wing prop (game.air 'prop',
// Caloosa Skimmer 210) flown on a script low over the water ahead of Nico's boat.
//
// User (Nov 25): "I literally can't follow the plane, it's zigzagging way too much". The plane now flies the drop line
// slowly and dead straight: it never turns back or circles for the boat. It paces the boat instead (a little ahead of
// the bow, slower when the boat falls behind), and lets a bale go at each drop point, so every bale lands on the
// line's open water, normally just ahead of the boat. While `hold` is set (the briefing at the dock) it circles over
// the point it follows, as before.
//
//   const plane = await createDropPlane(game, { path, start, alt, drops });
//   plane.follow = () => pos        what it paces (default: the player); it updates itself every frame
//   plane.onDrop = (i, at) => {};   called when bale i hits the water at `at`
//   plane.setDrops([2, 3, ...])     the line points the bales go at
//   plane.place(s, speed)           put it on the line, s meters from the line's start (a cutscene's opening frame)
//   plane.lineS(x, z)               how far along the line a point is (m)
//   plane.done                      true once the last drop is behind it (it climbs away)
//   plane.dispose();
import * as THREE from 'three';
import { loadMissionProp } from '../../props.js';

const GRAVITY = 9.81;
const CRUISE = 24; // m/s: its fastest on the line (a little over the boat's top speed, so it can pull ahead)
const MIN_SPEED = 11; // m/s: slow flight, flaps out; it never stops in the air
const CIRCLE_SPEED = 21; // m/s while it circles over the dock (the briefing)
const LEAD_WANT = 55; // m ahead of the boat along the line (storyboard: low, just ahead of the bow)
const LOOK_AHEAD = 160; // m: it steers for the line this far ahead of itself (a smooth join, no weaving)
const TURN_RATE = 0.22; // rad/s: the most it ever turns on the line
const OVER_LAND = 42; // m over the sea while it crosses land (trees, roofs)

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

// the line as cumulative lengths, for "where along it" and "the point s meters along it"
function makeLine(path) {
  const cum = [0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const length = cum[cum.length - 1];

  // the point s meters along the line (past the end it runs on straight)
  function pointAt(s, out) {
    let i = 1;
    while (i < path.length - 1 && cum[i] < s) i++;
    const a = path[i - 1];
    const b = path[i];
    const seg = cum[i] - cum[i - 1] || 1;
    const u = (s - cum[i - 1]) / seg;
    out.x = a.x + (b.x - a.x) * u;
    out.z = a.z + (b.z - a.z) * u;
    return out;
  }

  // how far along the line the point nearest to (x, z) is
  function project(x, z) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len2 = dx * dx + dz * dz || 1;
      let u = ((x - a.x) * dx + (z - a.z) * dz) / len2;
      // the first and last legs run on past the ends (a boat behind the start is at a negative s)
      if (i > 1) u = Math.max(0, u);
      if (i < path.length - 1) u = Math.min(1, u);
      const px = a.x + dx * u;
      const pz = a.z + dz * u;
      const d = (x - px) ** 2 + (z - pz) ** 2;
      if (d < bestD) {
        bestD = d;
        best = cum[i - 1] + u * Math.sqrt(len2);
      }
    }
    return best;
  }

  return { cum, length, pointAt, project };
}

export async function createDropPlane(game, opts) {
  const path = opts.path;
  const line = makeLine(path);
  const start = opts.start || path[0];
  const alt = opts.alt ?? 32;
  const sea = game.city?.seaLevel ?? -0.12;
  const heading0 = Math.atan2(path[0].x - start.x, path[0].z - start.z);
  const A = await game.air?.spawn?.(
    'prop',
    { x: start.x, y: sea + alt, z: start.z },
    heading0,
    {
      owned: false,
    },
  );
  if (!A) return null;
  A.locked = true; // nobody boards a plane in flight
  A.active = true;

  const drops = opts.drops || path.map((_, i) => i);
  const st = {
    x: start.x,
    y: sea + alt,
    z: start.z,
    h: heading0,
    speed: CRUISE,
    bank: 0,
    s: line.project(start.x, start.z),
    mode: 'line', // 'line' | 'away' (circling over the dock is plane.hold)
    // where each bale goes: meters along the line
    dropS: drops.map((i) => line.cum[Math.min(i, path.length - 1)]),
    dropped: 0,
  };
  const bales = [];
  // the boat's speed along the line (smoothed): the plane paces it
  const boatTrack = { s: 0, has: false, speed: 0 };
  const _p = { x: 0, z: 0 };
  const plane = {
    A,
    st,
    line,
    hold: false, // true: circle over the followed point (the briefing at the dock)
    follow: null,
    onDrop: null,
    get done() {
      return st.mode === 'away';
    },
    get position() {
      return A.mesh.position;
    },
    get dropsLeft() {
      return st.dropS.length - st.dropped;
    },
    lineS: (x, z) => line.project(x, z),
    setDrops,
    place,
    update,
    dispose,
  };

  // the script flies the plane: the sim only integrates one fixed step from where we put it
  A.ap = (AA, S) => {
    _e.set(0, st.h, -st.bank, 'YXZ');
    _q.setFromEuler(_e);
    S.q.copy(_q);
    S.pos.set(st.x, st.y, st.z);
    S.vel.set(Math.sin(st.h) * st.speed, 0, Math.cos(st.h) * st.speed);
    S.w.set(0, 0, 0);
    S.ctl.throttle = 0.72;
    S.ctl.brake = 0;
    S.ctl.roll = -st.bank * 0.6;
    S.ctl.pitch = 0;
  };

  // which line points a bale goes at (a plane made by an earlier scene with another plan); none dropped yet
  function setDrops(indices) {
    st.dropS = indices.map((i) => line.cum[Math.min(i, path.length - 1)]);
    st.dropped = 0;
  }

  // on the line, s meters along it, heading down it, low over the water
  function place(s, speed = CRUISE * 0.7) {
    line.pointAt(s, _p);
    const ax = _p.x;
    const az = _p.z;
    line.pointAt(s + 10, _p);
    st.x = ax;
    st.z = az;
    st.h = Math.atan2(_p.x - ax, _p.z - az);
    st.y = sea + alt * 0.5;
    st.s = s;
    st.speed = speed;
    st.bank = 0;
    st.mode = 'line';
    plane.hold = false;
    // drop points already behind it are skipped (they were for a plane further back)
    while (st.dropped < st.dropS.length && st.dropS[st.dropped] < s + 5)
      st.dropped++;
  }

  function steerTo(tx, tz, dt, rate) {
    const want = Math.atan2(tx - st.x, tz - st.z);
    const d = Math.atan2(Math.sin(want - st.h), Math.cos(want - st.h));
    const turn = Math.max(-rate * dt, Math.min(rate * dt, d));
    st.h += turn;
    // bank into the turn (coordinated: tan(bank) = v * omega / g)
    const omega = turn / Math.max(1e-3, dt);
    const bankWant = Math.atan((st.speed * omega) / GRAVITY);
    st.bank += (bankWant - st.bank) * Math.min(1, dt * 2.5);
  }

  // the boat's speed along the line, smoothed
  function trackBoat(boatS, dt) {
    if (boatTrack.has) {
      const v = (boatS - boatTrack.s) / dt;
      // a teleport is not speed
      if (Math.abs(v) < 60)
        boatTrack.speed += (v - boatTrack.speed) * Math.min(1, dt * 1.5);
    }
    boatTrack.s = boatS;
    boatTrack.has = true;
  }

  // On the line it paces the boat: faster when the boat catches up, down to MIN_SPEED when it falls behind
  function lineSpeed(boatS) {
    const ahead = st.s - boatS;
    const want = boatTrack.speed + (LEAD_WANT - ahead) * 0.3;
    return Math.max(MIN_SPEED, Math.min(CRUISE, want));
  }

  function update(dt, boat) {
    if (!dt || A.disposed) return;
    const bx = boat?.x ?? st.x;
    const bz = boat?.z ?? st.z;
    st.s = line.project(st.x, st.z);
    if (plane.hold) {
      // the briefing: circle over the point it follows
      steerTo(bx, bz, dt, TURN_RATE * 2.6);
      st.speed += (CIRCLE_SPEED - st.speed) * Math.min(1, dt);
    } else if (st.mode === 'line') {
      const boatS = line.project(bx, bz);
      trackBoat(boatS, dt);
      line.pointAt(st.s + LOOK_AHEAD, _p);
      steerTo(_p.x, _p.z, dt, TURN_RATE);
      st.speed += (lineSpeed(boatS) - st.speed) * Math.min(1, dt * 0.8);
      tryDrop();
      // it only leaves once every bale is out (past the end it flies on down the line, pacing the boat)
      if (st.s >= line.length - 5 && st.dropped >= st.dropS.length)
        st.mode = 'away';
    } else {
      // away: climb out straight ahead and keep going
      st.y += dt * 4;
      st.speed += (40 - st.speed) * Math.min(1, dt * 0.4);
    }
    st.x += Math.sin(st.h) * st.speed * dt;
    st.z += Math.cos(st.h) * st.speed * dt;
    // the drop run is flown low; over land it stays clear of the trees
    let low = st.mode === 'line' && !plane.hold ? alt * 0.6 : alt;
    const aheadX = st.x + Math.sin(st.h) * 120;
    const aheadZ = st.z + Math.cos(st.h) * 120;
    const water = game.city?.isWater;
    if (water && (!water(st.x, st.z) || !water(aheadX, aheadZ)))
      low = Math.max(low, OVER_LAND);
    if (st.mode !== 'away') st.y += (sea + low - st.y) * Math.min(1, dt * 0.6);
    updateBales(dt);
  }

  // a bale goes at its drop point, so every bale lands on the line (open water picked for it) even when the boat has
  // fallen behind; the plane paces the boat, so it is normally just ahead of the bow
  function tryDrop() {
    if (st.dropped >= st.dropS.length) return;
    if (st.s < st.dropS[st.dropped]) return;
    dropBale(st.dropped++);
  }

  // a bale leaves the cargo door and falls with the plane's speed
  async function dropBale(i) {
    const b = {
      i,
      x: st.x,
      y: st.y - 1.2,
      z: st.z,
      vx: Math.sin(st.h) * st.speed * 0.8,
      vz: Math.cos(st.h) * st.speed * 0.8,
      vy: 0,
      obj: null,
      landed: false,
    };
    bales.push(b);
    try {
      b.obj = await loadMissionProp('package_waterproof');
      b.obj.scale.setScalar(2.1);
      b.obj.position.set(b.x, b.y, b.z);
      game.scene.add(b.obj);
    } catch (e) {
      console.warn('[dropPlane] bale', e);
    }
  }

  function updateBales(dt) {
    for (const b of bales) {
      if (b.landed) continue;
      b.vy -= GRAVITY * dt;
      b.vx *= 1 - dt * 0.35;
      b.vz *= 1 - dt * 0.35;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.obj) {
        b.obj.position.set(b.x, b.y, b.z);
        b.obj.rotation.x += dt * 2.1;
        b.obj.rotation.z += dt * 1.3;
      }
      if (b.y <= sea) {
        b.landed = true;
        if (b.obj) game.scene.remove(b.obj);
        splash(b.x, b.z);
        plane.onDrop?.(b.i, { x: b.x, z: b.z });
      }
    }
  }

  function splash(x, z) {
    try {
      game.fx?.splash?.(new THREE.Vector3(x, sea, z), 1.6);
    } catch (e) {
      /* the fx module is optional */
    }
    try {
      game.audio?.play?.('splash', { position: { x, y: sea, z }, volume: 0.9 });
    } catch (e) {
      /* */
    }
  }

  // it flies itself (one updater, removed on dispose), so it keeps flying between two missions
  const tick = (dt) => {
    const f = plane.follow ? plane.follow() : game.player?.position;
    update(dt, f);
  };
  game.updaters.push(tick);

  function dispose() {
    const i = game.updaters.indexOf(tick);
    if (i >= 0) game.updaters.splice(i, 1);
    for (const b of bales) if (b.obj) game.scene.remove(b.obj);
    bales.length = 0;
    A.ap = null;
    try {
      game.air?.remove?.(A);
    } catch (e) {
      /* */
    }
  }

  return plane;
}
