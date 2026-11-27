// Southline metro: the track bays are part of the world. From the platform the player can jump the half-height edge
// gates down onto the tracks ([Space] facing the track), walk the bay, and climb back up ([E] at the platform face). A
// train that finds him on its track sounds the horn and brakes hard (its clock slows, so it decelerates on its own path),
// a standing train will not leave while he is in front of it, and one that does reach him hits him: a lethal ragdoll
// impact along the train's travel (src/player/ragdoll.v2.js), then the WASTED screen and the respawn.
// Riders and platform people never go near the edge (riders.js keeps them between the screen doors).
import * as THREE from 'three';
import { PLAT_Y, TRACK_Z, HALL } from './line.js';
import { poseMove, MOVE_ANIM } from './moves.js';

const PSD_Z = [2.2, 15.8];
const BED_Y = -0.55;
const LAND_Z = [1.05, 16.95]; // between the near rail and the platform face
const UP_Z = [2.85, 15.15]; // on the platform, behind the gate

export function createTracks(game, metro) {
  const P = game.player;
  const T = { onTrack: -1, hits: 0, jumps: 0, climbs: 0, horn: 0 };
  const _v = new THREE.Vector3(),
    _w = new THREE.Vector3();
  let move = null;
  let lastSpace = false;

  function playerLocal(i) {
    const t = P.body.translation();
    return _v
      .set(t.x, t.y - (P.capsule?.center ?? 0.9), t.z)
      .applyMatrix4(metro.frames()[i].inv)
      .clone();
  }
  function help(html) {
    try {
      metro.help(html);
    } catch (e) {
      /* */
    }
  }
  function facingZ(i) {
    // +1 when the player faces +z of the station frame, -1 for -z
    const yaw = P.heading - metro.frames()[i].yaw;
    return Math.cos(yaw);
  }

  // ---- scripted moves: jump down over the gate, climb up over it
  function start(i, from, to, peak, dur, kind) {
    move = { i, from, to, peak, dur, t: 0, kind };
    try {
      P.collider?.setEnabled(false);
    } catch (e) {
      /* */
    }
    P.script = {
      lock: true,
      trackMove: true,
      fixed: step,
      anim: { ...MOVE_ANIM }, // the body pose is moves.js (poseTick)
    };
  }
  function step(h) {
    const m = move;
    if (!m) return;
    m.t += h;
    const k = Math.min(1, m.t / m.dur);
    const e = k * k * (3 - 2 * k);
    _w.lerpVectors(m.from, m.to, e);
    if (m.kind === 'down') {
      // up over the gate rail, then the drop
      const up = Math.sin(Math.min(1, k / 0.45) * Math.PI * 0.5);
      _w.y =
        k < 0.45
          ? m.from.y + (m.peak - m.from.y) * up
          : m.peak + (m.to.y - m.peak) * ((k - 0.45) / 0.55) ** 2;
    } else {
      // hands on the platform edge, pull up, swing over the gate, step down
      _w.y =
        k < 0.7
          ? m.from.y + (m.peak - m.from.y) * (k / 0.7)
          : m.peak + (m.to.y - m.peak) * ((k - 0.7) / 0.3);
      const zk =
        k < 0.45 ? 0.15 * (k / 0.45) : 0.15 + 0.85 * ((k - 0.45) / 0.55);
      _w.z = m.from.z + (m.to.z - m.from.z) * zk;
    }
    _w.applyMatrix4(metro.frames()[m.i].m);
    game.movePlayerTo?.(_w.x, _w.y, _w.z);
    P.state.grounded = false;
    if (k >= 1) {
      move = null;
      if (P.script?.trackMove) P.script = null;
      try {
        P.collider?.setEnabled(true);
      } catch (e) {
        /* */
      }
      P.state.grounded = true;
      P.state.jumping = false;
    }
  }
  // per frame, from the metro's updater: the body pose of the move (moves.js)
  function poseTick() {
    if (move) poseMove(game, move.kind, Math.min(1, move.t / move.dur));
  }

  // ---- per physics step (after the trains moved)
  let horn = 0,
    hornT = 0;
  function fixed(h, trains, line) {
    const i = metro.S.playerStation;
    T.onTrack = -1;
    if (i < 0 || !P.body || P.state?.inVehicle || game.playerRagdoll?.active) {
      for (const tr of trains) tr.brakeK = 0;
      return;
    }
    const p = playerLocal(i);
    const onBed = p.y < PLAT_Y - 0.6 && p.x > HALL.x0 && p.x < HALL.x1;
    let k = -1;
    if (onBed)
      k = Math.abs(p.z - TRACK_Z[0]) < Math.abs(p.z - TRACK_Z[1]) ? 0 : 1;
    T.onTrack = k;
    const space = !!game.input?.down?.('Space');
    const pressSpace = space && !lastSpace;
    lastSpace = space;
    if (move || (P.script && !P.script.trackMove)) return;
    // prompts: at the gate facing the track / on the bed by the platform face
    if (
      !onBed &&
      Math.abs(p.y - PLAT_Y) < 0.4 &&
      p.x > HALL.x0 + 2 &&
      p.x < HALL.x1 - 2
    ) {
      const side = p.z < 9 ? 0 : 1;
      const gateD = Math.abs(p.z - PSD_Z[side]);
      const faces = side === 0 ? facingZ(i) < -0.5 : facingZ(i) > 0.5;
      if (gateD < 0.95 && faces && !metro.doorOpenAt?.(i, side, p.x)) {
        help('[Space] Jump down onto the tracks');
        T.prompt = 'down';
        if (pressSpace) {
          T.jumps++;
          help(null);
          start(
            i,
            p.clone(),
            new THREE.Vector3(p.x, BED_Y, LAND_Z[side]),
            PLAT_Y + 1.55,
            1.05,
            'down',
          );
        }
        return;
      }
    }
    if (onBed) {
      const nearFace =
        k === 0 ? p.z > LAND_Z[0] - 0.55 : p.z < LAND_Z[1] + 0.55;
      if (nearFace) {
        help('[E] Climb up onto the platform');
        T.prompt = 'up';
        if (game.input?.pressed?.('KeyE')) {
          T.climbs++;
          help(null);
          start(
            i,
            p.clone(),
            new THREE.Vector3(p.x, PLAT_Y, UP_Z[k]),
            PLAT_Y + 1.5,
            1.7,
            'up',
          );
        }
        return;
      }
    }
    if (T.prompt) {
      T.prompt = null;
      help(null);
    }
  }

  // trains near a player on the track: horn, brake, hold, or the hit (called by the metro before / after the move)
  const _c = new THREE.Vector3();
  function trainWatch(tr, h) {
    const m = tr.mesh;
    tr.brakeK = tr.brakeK || 0;
    if (!m || T.onTrack < 0 || game.playerRagdoll?.active) {
      tr.brakeK = Math.max(0, tr.brakeK - h);
      return;
    }
    const t = P.body.translation();
    _c.set(t.x, t.y - (P.capsule?.center ?? 0.9) + 0.9, t.z);
    // in front of the leading car, on its track?
    const front = m.cars[0].group;
    const lp = front.worldToLocal(_c.clone());
    const ahead = -lp.z - 12.6; // metres from the cab front (the cab is at local -z)
    const onLine = Math.abs(lp.x) < 2.2 && Math.abs(lp.y - 0.9) < 2.5;
    const st = tr.st;
    if (onLine && ahead > -1 && ahead < 170) {
      if (st.phase === 'run') tr.brakeK = Math.min(0.6, tr.brakeK + h * 0.9);
      else if (st.phase === 'dwell' && st.dwellLeft < 6 && ahead < 60)
        tr.hold = (tr.hold || 0) + h; // will not leave
      hornT -= h;
      if (hornT <= 0) {
        hornT = 1.4;
        T.horn++;
        sound('horn');
      }
      if (st.phase === 'run' && st.v > 3 && tr.brakeK > 0.2 && !tr.screech) {
        tr.screech = true;
        sound('brake');
      }
    } else {
      tr.brakeK = Math.max(0, tr.brakeK - h * 0.5);
      if (tr.brakeK === 0) tr.screech = false;
    }
    // braking: the train's clock runs slower, so it decelerates along its own timetable path
    if (tr.brakeK > 0 && st.phase === 'run')
      tr.hold = (tr.hold || 0) + h * tr.brakeK;
    // the hit: inside a car's body while it moves
    if (st.phase !== 'run' || st.v < 0.6) return;
    for (const car of m.cars) {
      const q = car.group.worldToLocal(_c.clone());
      if (
        Math.abs(q.x) < 1.75 &&
        q.z > -12.8 &&
        q.z < 12.8 &&
        q.y > -0.8 &&
        q.y < 3
      ) {
        hit(tr, car);
        return;
      }
    }
  }
  // a train reaches him: the heavy-impact ragdoll (game.ragdoll.hit kind 'train': solver settings, breaks, pool; minors
  // never get wounds there, isMinor in src/npc/ragdoll.js) and a 'hit' event for the gore (normal toward the train)
  function hit(tr, car) {
    T.hits++;
    const v = tr.st.v * (1 - (tr.brakeK || 0));
    const fwd = new THREE.Vector3(0, 0, -1).transformDirection(
      car.group.matrixWorld,
    );
    const point = P.position.clone().setY(P.position.y + 1.1);
    P.health = 0;
    try {
      game.emit?.('hit', {
        target: 'player',
        damage: 999,
        kind: 'train',
        point,
        normal: fwd.clone().negate(),
        object: 'metro',
      });
    } catch (e) {
      /* */
    }
    sound('impact');
    const sp = Math.max(6, v);
    const vel = { x: fwd.x * sp * 0.9, y: 1.5, z: fwd.z * sp * 0.9 };
    const impulse = { x: fwd.x * sp * 22, y: 30, z: fwd.z * sp * 22 };
    try {
      if (game.ragdoll?.hit)
        game.ragdoll.hit('player', impulse, point, {
          kind: 'train',
          vel,
          spin: 3,
          lethal: true,
        });
      else
        game.playerRagdoll?.trigger?.('car', {
          lethal: true,
          vel,
          spin: 3,
          impulse: new THREE.Vector3(impulse.x, impulse.y, impulse.z),
          point,
          strength: 0.1,
        });
    } catch (e) {
      /* */
    }
    game.emit?.('playerKilled', { by: 'train' });
  }

  // horn (two-tone), brake screech, impact: synthesized
  let actx = null;
  function sound(kind) {
    if (/[?&]mute=1\b/.test(location.search)) return;
    try {
      actx =
        actx ||
        game.audio?.ctx ||
        new (window.AudioContext || window.webkitAudioContext)();
      const t0 = actx.currentTime + 0.01;
      const out = actx.createGain();
      out.connect(actx.destination);
      if (kind === 'horn') {
        out.gain.setValueAtTime(0.0001, t0);
        out.gain.exponentialRampToValueAtTime(0.12, t0 + 0.05);
        out.gain.setValueAtTime(0.12, t0 + 0.9);
        out.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1);
        for (const f of [311, 370]) {
          const o = actx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = f;
          o.connect(out);
          o.start(t0);
          o.stop(t0 + 1.15);
        }
      } else if (kind === 'brake') {
        out.gain.setValueAtTime(0.06, t0);
        out.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.6);
        const o = actx.createOscillator();
        o.type = 'square';
        o.frequency.setValueAtTime(2400, t0);
        o.frequency.linearRampToValueAtTime(1800, t0 + 2.6);
        o.connect(out);
        o.start(t0);
        o.stop(t0 + 2.7);
      } else {
        out.gain.setValueAtTime(0.4, t0);
        out.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
        const o = actx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(110, t0);
        o.frequency.exponentialRampToValueAtTime(40, t0 + 0.5);
        o.connect(out);
        o.start(t0);
        o.stop(t0 + 0.55);
      }
    } catch (e) {
      /* no audio */
    }
  }

  Object.assign(T, { fixed, trainWatch, poseTick });
  return T;
}
