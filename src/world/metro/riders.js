// Southline metro: the people. Staged characters (game.npc.spawnPosed, not the street crowd), so nothing but this module
// moves them: riders are parented to their car (car-local positions), seated riders sit on the real seats, standing riders
// hold a grab pole (two-bone arm aim after the animation) and lean against the car's acceleration; at a stop some walk to
// the platform-side doors and get off, people waiting at the screen doors get on and take a free seat. Platform people
// stand at the screen doors or sit on the benches. Everyone is removed when their train or station is no longer near.
import * as THREE from 'three';
import { SEATS, STANDS } from './train.js';
import { PLAT_Y } from './line.js';
import { PSD_DOORS } from './station.js';

const WALK = 1.25;
const _v = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _q2 = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
const _S = new THREE.Vector3(),
  _E = new THREE.Vector3(),
  _H = new THREE.Vector3(),
  _T = new THREE.Vector3();

export function createRiders(game) {
  const all = new Set();
  let seed = 1;

  function spawn(parent, x, y, z, rot, pose) {
    const npc = game.npc;
    if (!npc?.spawnPosed) return null;
    let h = null;
    try {
      h = npc.spawnPosed({
        pose,
        pos: { x: 0, y: -400, z: 0 },
        rot: 0,
        seed: (seed += 7919),
      });
    } catch (e) {
      h = null;
    }
    if (!h) return null;
    h.character.inCar = true; // LOD by world position (src/npc/arch/character.js)
    parent.add(h.root);
    h.root.position.set(x, y, z);
    h.root.rotation.set(0, rot, 0);
    const r = {
      h,
      parent,
      pose,
      walk: null,
      seat: null,
      stand: null,
      car: null,
      lean: 0,
      ph: Math.random() * 6,
    };
    all.add(r);
    return r;
  }
  function remove(r) {
    if (!all.has(r)) return;
    all.delete(r);
    try {
      r.h.root.parent?.remove(r.h.root);
      r.h.remove();
    } catch (e) {
      /* already gone */
    }
    if (r.seat) r.seat.taken = null;
    if (r.stand) r.stand.taken = null;
  }
  // move a person to another frame keeping where they are in the world
  function reparent(r, parent) {
    const root = r.h.root;
    root.updateMatrixWorld(true);
    parent.updateMatrixWorld(true);
    _m.copy(parent.matrixWorld).invert().multiply(root.matrixWorld);
    _m.decompose(root.position, _q, _w);
    parent.add(root);
    const e = new THREE.Euler().setFromQuaternion(_q, 'YXZ');
    root.rotation.set(0, e.y, 0);
    r.parent = parent;
  }

  // ---------------------------------------------------------------- cars
  function seatsOf(car) {
    if (!car.slots) {
      car.slots = {
        seats: SEATS.map((s) => ({ ...s, taken: null })),
        stands: STANDS.map((s) => ({ ...s, taken: null })),
      };
    }
    return car.slots;
  }
  function seatRider(car, r, seat) {
    r.seat = seat;
    seat.taken = r;
    r.car = car;
    r.h.root.position.set(seat.x, 0, seat.z);
    r.h.root.rotation.set(0, seat.rot, 0);
    r.h.setPose(seat.pose);
    r.h.speed = 0;
    r.pose = seat.pose;
  }
  function populateCar(car, n) {
    const sl = seatsOf(car);
    const free = sl.seats.filter((s) => !s.taken);
    for (let i = 0; i < n; i++) {
      const stand = Math.random() < 0.22;
      if (stand) {
        const st = sl.stands.find((s) => !s.taken);
        if (st) {
          const r = spawn(
            car.group,
            st.x,
            0,
            st.z,
            Math.atan2(st.gx - st.x, st.gz - st.z),
            'idle',
          );
          if (!r) return;
          r.stand = st;
          st.taken = r;
          r.car = car;
          continue;
        }
      }
      if (!free.length) return;
      const seat = free.splice(Math.floor(Math.random() * free.length), 1)[0];
      const r = spawn(car.group, seat.x, 0, seat.z, seat.rot, seat.pose);
      if (!r) return;
      seatRider(car, r, seat);
    }
  }
  function clearCar(car) {
    for (const r of [...all]) if (r.car === car) remove(r);
    car.slots = null;
  }

  // ---------------------------------------------------------------- walking
  function walkTo(r, pts, done) {
    r.walk = { pts, i: 0, done };
    r.h.setPose(null);
    if (r.seat) {
      r.seat.taken = null;
      r.seat = null;
    }
    if (r.stand) {
      r.stand.taken = null;
      r.stand = null;
    }
  }
  function stepWalk(r, dt) {
    const w = r.walk;
    const root = r.h.root;
    const p = w.pts[w.i];
    _v.set(p.x - root.position.x, 0, p.z - root.position.z);
    const d = _v.length();
    const step = WALK * dt;
    if (d <= step + 0.02) {
      root.position.x = p.x;
      root.position.z = p.z;
      if (p.at) p.at(r);
      w.i++;
      if (w.i >= w.pts.length) {
        r.walk = null;
        r.h.speed = 0;
        w.done?.(r);
      }
      return;
    }
    _v.multiplyScalar(1 / d);
    root.position.x += _v.x * step;
    root.position.z += _v.z * step;
    if (p.y !== undefined)
      root.position.y += (p.y - root.position.y) * Math.min(1, dt * 6);
    const want = Math.atan2(_v.x, _v.z);
    let da = want - root.rotation.y;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    root.rotation.y += da * Math.min(1, dt * 8);
    r.h.speed = WALK;
  }

  // ---------------------------------------------------------------- arm aim (standing riders hold a pole)
  function holdPole(r, gripWorld) {
    const c = r.h.character;
    const up = c.getBone?.('RightArm'),
      fo = c.getBone?.('RightForeArm'),
      ha = c.getBone?.('RightHand');
    if (!up || !fo || !ha) return;
    up.getWorldPosition(_S);
    fo.getWorldPosition(_E);
    ha.getWorldPosition(_H);
    const a = _E.distanceTo(_S),
      b = _H.distanceTo(_E);
    _T.copy(gripWorld);
    const dv = _w.copy(_T).sub(_S);
    let d = dv.length();
    const maxR = (a + b) * 0.97;
    if (d > maxR) {
      dv.multiplyScalar(maxR / d);
      d = maxR;
      _T.copy(_S).add(dv);
    }
    // elbow: law of cosines, bent down and out (pole vector = world down)
    const cosA = THREE.MathUtils.clamp(
      (a * a + d * d - b * b) / (2 * a * d),
      -1,
      1,
    );
    const dir = dv.clone().normalize();
    const pole = new THREE.Vector3(0, -1, 0)
      .addScaledVector(dir, -dir.y)
      .normalize();
    const elbow = _S
      .clone()
      .addScaledVector(dir, a * cosA)
      .addScaledVector(pole, a * Math.sqrt(Math.max(0, 1 - cosA * cosA)));
    aimBone(
      up,
      _E.clone().sub(_S).normalize(),
      elbow.clone().sub(_S).normalize(),
    );
    up.updateMatrixWorld(true);
    fo.getWorldPosition(_E);
    ha.getWorldPosition(_H);
    aimBone(fo, _H.clone().sub(_E).normalize(), _T.clone().sub(_E).normalize());
    fo.updateMatrixWorld(true);
  }
  function aimBone(bone, from, to) {
    _q.setFromUnitVectors(from, to); // world-space delta
    bone.getWorldQuaternion(_q2);
    const parentQ = new THREE.Quaternion();
    bone.parent.getWorldQuaternion(parentQ);
    // new local = parent^-1 * delta * world
    bone.quaternion.copy(parentQ.invert().multiply(_q).multiply(_q2));
  }

  // per-frame: walking, sway with the car's acceleration, arm aim
  function tick(dt, carState) {
    const t = performance.now() / 1000;
    for (const r of all) {
      if (r.walk) {
        stepWalk(r, dt);
        continue;
      }
      if (!r.car) continue;
      const st = carState(r.car); // { a (m/s^2 along car local +z), v }
      if (!st) continue;
      const root = r.h.root;
      if (r.stand) {
        // lean into the acceleration (feet stay, the body tips back) and a little track sway
        const wantLean = THREE.MathUtils.clamp(st.a * 0.035, -0.07, 0.07);
        r.lean += (wantLean - r.lean) * Math.min(1, dt * 3);
        const sway = Math.sin(t * 1.4 + r.ph) * 0.012 * Math.min(1, st.v / 8);
        // rotation order XYZ: the lean turns about the car's own x axis (across), the yaw stays the facing
        root.rotation.set(-r.lean, root.rotation.y, sway);
        root.updateMatrixWorld(true);
        const s = r.stand;
        r.car.group.localToWorld(_T.set(s.gx, s.gy, s.gz));
        holdPole(r, _T.clone());
      } else if (r.seat) {
        const sway =
          Math.sin(t * 2.1 + r.ph) * 0.006 * Math.min(1, st.v / 8) +
          st.a * 0.004;
        root.rotation.set(sway * 0.5, r.seat.rot, sway);
      }
    }
  }

  // ---------------------------------------------------------------- stops: get off, get on
  // car: the car record, side: 'p' | 'n' (car-local platform side), frame: station frame Object3D, waiting: platform people
  function exchange(car, side, frame, waiting, stairX) {
    const sx = side === 'p' ? 1 : -1;
    const sl = seatsOf(car);
    // alight 0-2
    const onboard = [...all].filter((r) => r.car === car && !r.walk);
    const nOff = Math.min(onboard.length, Math.floor(Math.random() * 3));
    for (let i = 0; i < nOff; i++) {
      const r = onboard.splice(
        Math.floor(Math.random() * onboard.length),
        1,
      )[0];
      const p = r.h.root.position;
      const door = nearestDoor(p.z);
      walkTo(
        r,
        [
          { x: 0, z: p.z + (door > p.z ? 0.4 : -0.4) },
          { x: 0, z: door },
          { x: sx * 1.6, z: door },
          {
            x: sx * 2.7,
            z: door,
            at: (rr) => {
              reparent(rr, frame);
              rr.car = null;
              rr.h.root.position.y = PLAT_Y;
              // on the platform: walk off toward the stairs, then leave
              const q = rr.h.root.position;
              const zIn = q.z < 9 ? 6.5 : 11.5;
              rr.walk.pts.push(
                { x: q.x, z: zIn },
                {
                  x: Math.min(stairX - 2, q.x + 14 + Math.random() * 10),
                  z: zIn,
                },
              );
            },
          },
        ],
        (rr) => setTimeout(() => remove(rr), 1500),
      );
    }
    // board 0-2 of the people waiting at this car's doors
    const near = waiting.filter((w) => !w.walk && w.boardCar === car);
    const nOn = Math.min(near.length, Math.floor(Math.random() * 3));
    for (let i = 0; i < nOn; i++) {
      const r = near[i];
      const freeSeats = sl.seats.filter((s) => !s.taken);
      const seat = freeSeats[Math.floor(Math.random() * freeSeats.length)];
      if (!seat) break;
      seat.taken = r;
      waiting.splice(waiting.indexOf(r), 1);
      const w = r.doorWorld; // the screen door they wait at, in the frame
      setTimeout(
        () => {
          if (!all.has(r)) return;
          walkTo(
            r,
            [
              { x: w.x, z: w.zIn },
              {
                x: w.x,
                z: w.zOut,
                at: (rr) => {
                  reparent(rr, car.group);
                  rr.car = car;
                  rr.h.root.position.y = 0;
                  const q = rr.h.root.position;
                  rr.walk.pts.push(
                    { x: 0, z: q.z },
                    { x: 0, z: seat.z },
                    { x: seat.x, z: seat.z },
                  );
                },
              },
            ],
            (rr) => seatRider(car, rr, seat),
          );
        },
        1800 + i * 900,
      );
    }
  }
  function nearestDoor(z) {
    const ds = [-8.265, -2.755, 2.755, 8.265];
    return ds.reduce((a, b) => (Math.abs(b - z) < Math.abs(a - z) ? b : a));
  }

  // platform people: at the screen doors (facing the track) or on the benches
  function populatePlatform(frame, benchX, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const onBench = i < 3;
      if (onBench) {
        const x =
          benchX[Math.floor(Math.random() * benchX.length)] +
          (Math.random() - 0.5) * 1.4;
        const side = Math.random() < 0.5 ? 1 : -1;
        const r = spawn(
          frame,
          x,
          PLAT_Y,
          9 + side * 0.45,
          side > 0 ? 0 : Math.PI,
          'sitBench',
        );
        if (r) out.push(r);
        continue;
      }
      const dx =
        PSD_DOORS[Math.floor(Math.random() * PSD_DOORS.length)] +
        (Math.random() - 0.5) * 2.4;
      const side = Math.random() < 0.5 ? 0 : 1;
      const zIn =
        side === 0 ? 3.4 + Math.random() * 0.8 : 14.6 - Math.random() * 0.8;
      const pose = Math.random() < 0.4 ? 'phone_text' : 'idle';
      const r = spawn(frame, dx, PLAT_Y, zIn, side === 0 ? Math.PI : 0, pose);
      if (!r) continue;
      r.wait = { side, x: dx, zIn };
      out.push(r);
    }
    return out;
  }

  return {
    all,
    spawn,
    remove,
    populateCar,
    clearCar,
    populatePlatform,
    exchange,
    tick,
    reparent,
    count: () => all.size,
  };
}
