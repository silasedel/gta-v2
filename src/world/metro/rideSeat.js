// Southline metro: sitting down on the train (user, Nov 20). Inside a car, near a free seat: "[E] Sit"; Nico turns to the
// seat and sits down (the character's sitBench pose blends in while he lowers onto it), rides seated in real time, and
// [Space] stands him back up into the aisle (a quick stand-up, not a jump). The camera stays free to look around.
// The seat is one of the car's own seat slots (train.js SEATS, shared with the riders, so nobody sits on him), posed in the
// car's frame every physics step after the car has moved, so he never drifts or clips into the bench or a neighbour.
import * as THREE from 'three';
import { SEATS } from './train.js';
import { help } from '../../jobs/kit.js';

const SIT_S = 1.0,
  STAND_S = 0.9; // (Nov 21: 0.5 s read as a pop up out of the seat)
const ss = THREE.MathUtils.smoothstep;

export function createRideSeat(game, metro) {
  const P = game.player;
  const R = {
    seat: null,
    car: null,
    phase: null,
    t: 0,
    from: null,
    stats: { sits: 0, stands: 0 },
  };
  const _v = new THREE.Vector3(),
    _w = new THREE.Vector3();
  let lastSpace = false;

  // seat slots of a car (the riders keep theirs in car.slots; created on demand the same way)
  function seatsOf(car) {
    if (!car.slots)
      car.slots = {
        seats: SEATS.map((s) => ({ ...s, taken: null })),
        stands: [],
      };
    return car.slots.seats;
  }
  function carLocal(car, wx, wy, wz) {
    return car.group.worldToLocal(_v.set(wx, wy, wz));
  }
  function carWorld(car, lx, ly, lz) {
    return car.group.localToWorld(_w.set(lx, ly, lz));
  }
  const carYaw = (car) => {
    const e = car.group.matrixWorld.elements;
    return Math.atan2(e[8], e[10]);
  };
  const center = () => P.capsule?.center ?? 0.9;

  function nearestSeat(car, lx, lz) {
    let best = null,
      bd = 0.95;
    for (const s of seatsOf(car)) {
      if (s.taken) continue;
      const d = Math.hypot(s.x - lx, s.z - lz);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }

  function sit(car, seat, lp) {
    R.seat = seat;
    R.car = car;
    R.sitW = 0;
    R.resetAdj = true;
    seat.taken = 'player';
    R.phase = 'sit';
    R.t = 0;
    R.from = { x: lp.x, z: lp.z, yaw: P.heading - carYaw(car) };
    R.stats.sits++;
    try {
      P.collider?.setEnabled(false);
    } catch (e) {
      /* */
    }
    P.script = {
      lock: true,
      metroSeat: true,
      fixed() {},
      anim: { speed: 0, grounded: true, idleStyle: 'idle' },
      pose: (dt, ch) => seatPose(dt, ch),
    };
    help(game, 'metroSeat', null);
  }
  function standUp() {
    R.phase = 'stand';
    R.t = 0;
    if (P.script?.metroSeat) P.script.anim = { speed: 0, grounded: true };
  }
  function release() {
    if (R.seat) R.seat.taken = null;
    R.seat = null;
    R.car = null;
    R.phase = null;
    if (P.script?.metroSeat) P.script = null;
    try {
      P.collider?.setEnabled(true);
    } catch (e) {
      /* */
    }
    R.stats.stands++;
  }

  // every physics step, after the cars moved and carried the player
  function fixed(h) {
    const space = !!game.input?.down?.('Space');
    const pressSpace = space && !lastSpace;
    lastSpace = space;
    if (!R.phase) return;
    const car = R.car;
    if (!car?.group?.parent || !P.body) {
      release();
      return;
    }
    R.t += h;
    const s = R.seat;
    // the seat in the car frame: root on the floor at the seat, facing its way; the aisle spot 0.55 m in front of it
    const fx = Math.sin(s.rot),
      fz = Math.cos(s.rot);
    const aisle = { x: s.x + fx * 0.55, z: s.z + fz * 0.55 };
    let lx, lz, yaw;
    if (R.phase === 'sit') {
      // turn to face away from the seat, step back onto it while lowering into the sitting pose
      const k = Math.min(1, R.t / SIT_S);
      const e = ss(k, 0, 1);
      lx = R.from.x + (s.x - R.from.x) * e;
      lz = R.from.z + (s.z - R.from.z) * e;
      let dy = s.rot - R.from.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      yaw = R.from.yaw + dy * ss(k, 0, 0.6);
      if (k > 0.25 && P.script?.metroSeat)
        P.script.anim = { speed: 0, grounded: true, idleStyle: 'sitBench' };
      if (k >= 1) R.phase = 'seated';
    } else if (R.phase === 'seated') {
      lx = s.x;
      lz = s.z;
      yaw = s.rot;
      if (pressSpace) standUp();
    } else {
      // stand: up off the seat and a step forward into the aisle
      const k = Math.min(1, R.t / STAND_S);
      const e = ss(k, 0.2, 1);
      lx = s.x + (aisle.x - s.x) * e;
      lz = s.z + (aisle.z - s.z) * e;
      yaw = s.rot;
      if (k >= 1) {
        const w = carWorld(car, lx, 0, lz);
        P.body.setTranslation(
          { x: w.x, y: w.y + center() + 0.02, z: w.z },
          true,
        );
        P.position.set(w.x, w.y, w.z);
        release();
        return;
      }
    }
    const w = carWorld(car, lx, 0, lz);
    P.body.setTranslation({ x: w.x, y: w.y + center(), z: w.z }, true);
    P.position.set(w.x, w.y, w.z);
    P.heading = yaw + carYaw(car);
    P.state.grounded = true;
    // how far into the seat the body is (0 standing .. 1 seated): the sit-down lowers it, the stand-up raises it
    R.sitW =
      R.phase === 'sit'
        ? ss(Math.min(1, R.t / SIT_S), 0.45, 1)
        : R.phase === 'seated'
          ? 1
          : 1 - ss(Math.min(1, R.t / STAND_S), 0, 0.7);
    R.lx = lx;
    R.lz = lz;
  }

  // The sitting clip bends the legs about a standing root, so the root goes down and back until the hips rest on the
  // cushion: hip target 0.5 m over the car floor, on the cushion. The offset
  // starts from a measured guess and is corrected from the hips bone every frame (no hovering, no sinking into the
  // cushion), weighted by how far he is into the seat, so the sit-down and stand-up blend without a pop.
  // the long benches' slots stand at the front edge of the cushion (the riders' root), the hips sit 0.2 m behind it;
  // the cross seats' slots are the cushion centre
  const HIP_Y = 0.55;
  const hipFwd = (s) => (s.pose === 'sitBench' ? -0.2 : 0);
  const adj = new THREE.Vector3(),
    _h = new THREE.Vector3();
  let adjInit = false;
  function seatPose(dt, ch) {
    const car = R.car,
      s = R.seat;
    if (!car || !s || !ch?.root) return;
    const fx = Math.sin(s.rot),
      fz = Math.cos(s.rot);
    if (!adjInit || R.resetAdj) {
      R.resetAdj = false;
      adj.set(-fx * 0.2, 0, -fz * 0.2);
      adjInit = true;
    }
    // full offset once the hips are being steered (sit after 30 %, seated); the stand-up fades it out
    const w =
      R.phase === 'stand'
        ? (R.sitW ?? 0)
        : R.phase === 'sit'
          ? ss(Math.min(1, R.t / SIT_S), 0.3, 0.55)
          : 1;
    const p = carWorld(
      car,
      (R.lx ?? s.x) + adj.x * w,
      adj.y * w,
      (R.lz ?? s.z) + adj.z * w,
    );
    ch.root.position.copy(p);
    // with the root there, where are the hips (the last frame's pose)? pull the offset toward the target
    const hips = ch.getBone?.('Hips');
    // settle for the first 1.5 s seated, then hold (no slow drift over a long ride)
    // (also while sitting down, once the sitting pose has mostly blended in: the root follows the clip, no pop)
    const settling =
      (R.phase === 'sit' && R.t > SIT_S * 0.3) ||
      (R.phase === 'seated' && R.t < SIT_S + 1.5);
    if (hips && settling) {
      ch.root.updateMatrixWorld(true);
      hips.getWorldPosition(_h);
      car.group.worldToLocal(_h);
      const k = Math.min(1, dt * 8);
      adj.x += (s.x + fx * hipFwd(s) - _h.x) * k;
      adj.y += (HIP_Y - _h.y) * k;
      adj.z += (s.z + fz * hipFwd(s) - _h.z) * k;
      adj.y = Math.max(-0.6, Math.min(0.1, adj.y));
      adj.x = Math.max(-0.45, Math.min(0.45, adj.x));
      adj.z = Math.max(-0.45, Math.min(0.45, adj.z));
    }
  }

  // Seated hands: the sitting clip holds the forearms out in front (as if on a bar); after the animation (this runs from
  // the metro's updater) both hands are put on the thighs with a two-bone IK, elbows down and slightly out, the
  // shoulders left as the clip has them. Weighted by how far into the seat he is.
  const _S = new THREE.Vector3(),
    _E = new THREE.Vector3(),
    _H = new THREE.Vector3(),
    _T = new THREE.Vector3(),
    _K = new THREE.Vector3(),
    _q1 = new THREE.Quaternion(),
    _q2 = new THREE.Quaternion(),
    _q3 = new THREE.Quaternion();
  function aimBone(bone, from, to) {
    _q1.setFromUnitVectors(from, to);
    bone.getWorldQuaternion(_q2);
    bone.parent.getWorldQuaternion(_q3);
    bone.quaternion.copy(_q3.invert().multiply(_q1).multiply(_q2));
    bone.updateMatrixWorld(true);
  }
  function handOnThigh(ch, side, w) {
    const L = side < 0 ? 'Left' : 'Right';
    const up = ch.getBone?.(L + 'Arm'),
      fo = ch.getBone?.(L + 'ForeArm'),
      ha = ch.getBone?.(L + 'Hand'),
      hip = ch.getBone?.(L + 'UpLeg'),
      knee = ch.getBone?.(L + 'Leg');
    if (!up || !fo || !ha || !hip || !knee) return;
    up.getWorldPosition(_S);
    fo.getWorldPosition(_E);
    ha.getWorldPosition(_H);
    hip.getWorldPosition(_T);
    knee.getWorldPosition(_K);
    // on top of the thigh, a little more than half way to the knee
    _T.lerp(_K, 0.6);
    _T.y += 0.08;
    _T.lerp(_H, 1 - w);
    const a = _E.distanceTo(_S),
      b = _H.distanceTo(_E);
    const dv = _T.clone().sub(_S);
    let d = dv.length();
    const maxR = (a + b) * 0.98;
    if (d > maxR) {
      dv.multiplyScalar(maxR / d);
      d = maxR;
      _T.copy(_S).add(dv);
    }
    const cosA = THREE.MathUtils.clamp(
      (a * a + d * d - b * b) / (2 * a * d),
      -1,
      1,
    );
    const dir = dv.clone().normalize();
    // elbow pole: down and out to the side (away from the body's centre line) and back
    const out = _S
      .clone()
      .sub(ch.getBone('Hips').getWorldPosition(new THREE.Vector3()));
    out.y = 0;
    out.normalize();
    const pole = new THREE.Vector3(0, -1, 0).addScaledVector(out, 0.5);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const elbow = _S
      .clone()
      .addScaledVector(dir, a * cosA)
      .addScaledVector(pole, a * Math.sqrt(Math.max(0, 1 - cosA * cosA)));
    aimBone(up, _E.clone().sub(_S).normalize(), elbow.sub(_S).normalize());
    fo.getWorldPosition(_E);
    ha.getWorldPosition(_H);
    aimBone(fo, _H.clone().sub(_E).normalize(), _T.clone().sub(_E).normalize());
  }
  // Nov 21 (NPC agent): weight over the feet. Sitting down and standing up lean the torso forward through the middle
  // of the move (most at mid-way, none seated or standing), split over Spine and Spine1, about his left-right axis.
  const _ax = new THREE.Vector3(),
    _qa = new THREE.Quaternion(),
    _qp = new THREE.Quaternion(),
    _qb = new THREE.Quaternion();
  function leanSpine(ch, deg) {
    const sp = [ch.getBone?.('Spine'), ch.getBone?.('Spine1')];
    if (!sp[0] || !sp[1] || Math.abs(deg) < 0.2) return;
    const h = P.heading || 0;
    _ax.set(Math.cos(h), 0, -Math.sin(h)); // his left; a positive turn about it tips the chest forward
    for (const b of sp) {
      _qa.setFromAxisAngle(_ax, THREE.MathUtils.degToRad(deg / 2));
      b.parent.getWorldQuaternion(_qp);
      b.getWorldQuaternion(_qb);
      b.quaternion.copy(_qp.invert().multiply(_qa).multiply(_qb));
      b.updateMatrixWorld(true);
    }
  }
  function leanFor() {
    if (R.phase === 'sit')
      return 24 * Math.sin(Math.PI * Math.min(1, R.t / SIT_S));
    if (R.phase === 'stand')
      return 28 * Math.sin(Math.PI * Math.min(1, (R.t / STAND_S) * 1.15));
    return 0;
  }
  function armLayer() {
    if (!R.phase) return;
    const ch = game.playerCharacter;
    if (ch?.getBone) {
      ch.root.updateMatrixWorld(true);
      leanSpine(ch, leanFor());
    }
    const w =
      R.phase === 'seated'
        ? 1
        : R.phase === 'sit'
          ? ss(Math.min(1, R.t / SIT_S), 0.5, 1)
          : (R.sitW ?? 0);
    if (!ch?.getBone || w <= 0.01) return;
    ch.root.updateMatrixWorld(true);
    handOnThigh(ch, -1, w);
    handOnThigh(ch, 1, w);
  }

  // per frame: the prompt near a free seat
  function tick() {
    armLayer();
    if (R.phase) {
      if (R.phase === 'seated') help(game, 'metroSeat', '[Space] Stand up');
      else help(game, 'metroSeat', null);
      return;
    }
    const pc = metro.S.playerCar;
    if (!pc || P.script || !P.body) {
      help(game, 'metroSeat', null);
      return;
    }
    const t = P.body.translation();
    const lp = carLocal(pc.car, t.x, t.y - center(), t.z);
    const seat = nearestSeat(pc.car, lp.x, lp.z);
    if (seat) {
      // world prompt on the seat cushion
      const car = pc.car;
      help(game, 'metroSeat', '[E] Sit', () =>
        carWorld(car, seat.x, (seat.y ?? 0.45) + 0.3, seat.z),
      );
      if (game.input?.pressed?.('KeyE')) sit(pc.car, seat, lp.clone());
    } else help(game, 'metroSeat', null);
  }
  R.fixed = fixed;
  R.tick = tick;
  R.release = release;
  R.nearestSeat = nearestSeat;
  return R;
}
