// Southline — the player's active ragdoll, GTA style (PLAYER helper). Uses the crowd's ragdoll system
// (src/npc/ragdoll.js, people helper) on Nico's body (character.ragdollRadii fits the capsules to his mesh):
//   - hit by a car above ~15 km/h, killed, falling more than ~4 m, caught in an explosion -> ragdoll
//   - alive: once the body lies still, the root is placed under the pelvis and Nico blends into the get-up clip
//     (face up / face down), then control comes back; dead: he stays down until the respawn.
// While ragdolled the player's capsule follows the pelvis (camera, queries), its collider is off, and the
// character's own animation update is skipped (character.__ragdoll), so the bodies drive the bones.
// game.playerRagdoll = { trigger(kind, opts), active, phase, sys, hurry(rate) }
//   hurry(rate = 1.7): this fall ends sooner (he scrambles up: broke free of a tackle): shorter settle, the get-up clip
//   played `rate` times faster, control back when it ends   (also for tests: kind 'car' | 'fall' | 'explosion' | 'death' | 'test')
import * as THREE from 'three';
import { createRagdollSystem } from '../npc/ragdoll.js';

export const order = 46;
const CAR_KMH = 15,
  FALL_M = 4.0;
// Nov 22 (user: "she stood up really weirdly and slowly ... randomly got up all of a sudden"): falls by height.
//   under LAND_M: the knees take it (footIK landing dip, nothing here)
//   LAND_M..RAG_M: a captured landing (Quaternius Jump_Land: knees and a hand down) or, when moving, the landing roll
//   (Quaternius Roll) that carries the momentum; a little damage past 3.5 m, never blood or a bone crack
//   over RAG_M: the ragdoll, then the captured face-up get-up (LayToIdle, ~1.7 s) or the hands-and-knees push-up from
//   the front (~1.9 s), blended from the pose the body lies in
// ?falls=old = the Nov 21 rules (ragdoll from 4 m, the slow procedural get-ups, breaks on the fall)
const OLD_FALLS =
  typeof location !== 'undefined' && /[?&]falls=old\b/.test(location.search);
const LAND_M = 2.3,
  RAG_M = OLD_FALLS ? FALL_M : 5.5,
  ROLL_V = 2.6; // horizontal speed (m/s) above which a medium drop is rolled out
const LAND_RATE = { landHard: 1.35, landRoll: 1.3 };
const GETUP_RATE = { lay: 0.9, prone: 1.55 };
// Nov 19 (user: "lies on the ground too long, then glitches up"): get up 0.6-1.1 s after the body stops travelling (the
// pelvis and chest, not every twitching limb), through the slower get-ups (proceduralClips getUpRoll / getUpProne: roll
// over, hands and knees, one foot, stand). Control returns just before the clip ends (its last 0.3 s blends to idle).
// ?getup=old = the old clips and timing.
const OLD_GETUP =
  typeof location !== 'undefined' && /[?&]getup=old\b/.test(location.search);
const GETUP_S = OLD_GETUP
  ? { back: 2.6, fwd: 2.4 }
  : { roll: 3.35, prone: 2.95 };
const CALM_V = 0.35,
  MAX_DOWN = 4.5;

export async function initV2(game) {
  const P = game.player,
    R = game.RAPIER,
    W = game.world;
  let sys = null;
  try {
    sys = createRagdollSystem(game, 1);
  } catch (e) {
    console.warn('[playerRagdoll] no ragdoll system', e);
    return;
  }
  const S = {
    rd: null,
    phase: null,
    t: 0,
    calm: 0,
    hold: 0.8,
    face: 'back',
    lethal: false,
    lastDir: new THREE.Vector3(0, 0, 1),
    air: 0,
    peakY: null,
    wasGrounded: true,
    rate: 1, // get-up speed of the current fall (hurry)
    airV: new THREE.Vector3(), // horizontal velocity while airborne (the landing roll carries it)
    land: null, // the landing in progress: { kind, dur, dir, v }
  };
  const ch = () => game.playerCharacter;
  const groundAt = (x, y, z) => {
    try {
      const h = W.castRay(
        new R.Ray({ x, y: y + 1.5, z }, { x: 0, y: -1, z: 0 }),
        12,
        true,
        R.QueryFilterFlags.EXCLUDE_DYNAMIC |
          R.QueryFilterFlags.EXCLUDE_KINEMATIC |
          R.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        P.collider,
      );
      return h ? y + 1.5 - h.timeOfImpact : y;
    } catch (e) {
      return y;
    }
  };
  const can = () => {
    const c = ch();
    return !!(
      c &&
      c.tripo &&
      c.getBone &&
      !S.phase &&
      !P.state.inVehicle &&
      !P.swimming &&
      !P.script &&
      c.root.visible !== false
    );
  };

  function trigger(kind, o = {}) {
    if (!can()) return false;
    const c = ch();
    const lethal = o.lethal ?? P.health <= 0;
    try {
      c.root.updateMatrixWorld(true);
      const rd = sys.start(c, {
        vel: o.vel || { x: 0, y: 0, z: 0 },
        spin: o.spin || 0,
        hit: o.impulse ? { impulse: o.impulse, point: o.point || null } : null,
        kind: o.ragKind || kind,
        strength: o.strength ?? 0.6,
        lethal,
        balance: false,
        // a fall you survive bruises: no snapped joints (their crack and open-fracture blood are for cars and trains)
        breaks: OLD_FALLS || kind !== 'fall' || lethal ? undefined : false,
      });
      if (!rd) return false;
      S.rd = rd;
      S.phase = 'rag';
      S.t = 0;
      S.calm = 0;
      S.hold = 0.6 + Math.random() * 0.5;
      S.lethal = lethal;
      S.kind = kind;
      S.rate = 1;
      c.__ragdoll = true;
      try {
        P.collider?.setEnabled(false);
      } catch (e) {
        /* ignore */
      }
      // hold the player: no input movement; the main loop still places the root, our fixed hook moves the capsule
      P.script = {
        lock: true,
        ragdoll: true,
        fixed() {},
        anim: { speed: 0, grounded: true, ragdoll: true },
      };
      P.ragdoll = true;
      game.emit?.('playerRagdoll', { kind, lethal });
      return true;
    } catch (e) {
      console.warn('[playerRagdoll] start failed', e);
      S.rd = null;
      S.phase = null;
      return false;
    }
  }

  function release() {
    // hand control back (after the get-up, or on respawn)
    const c = ch();
    if (c) c.__ragdoll = false;
    S.phase = null;
    S.rd = null;
    S.rate = 1;
    P.ragdoll = false;
    S.land = null;
    if (P.script?.ragdoll || P.script?.landing) P.script = null;
    try {
      P.collider?.setEnabled(true);
    } catch (e) {
      /* ignore */
    }
  }

  // a medium drop: the captured hard landing, or the landing roll when there is speed to carry
  function landing(drop, force = null) {
    const c = ch();
    if (!can() || P.script) return false;
    if (force === 'landRoll' && Math.hypot(S.airV.x, S.airV.z) < ROLL_V)
      S.airV.set(Math.sin(P.heading) * 3.5, 0, Math.cos(P.heading) * 3.5);
    const hv = Math.hypot(S.airV.x, S.airV.z);
    const name = force || (hv > ROLL_V ? 'landRoll' : 'landHard');
    const clipS = c.clipDuration?.(name) || 0;
    if (!clipS) return false;
    // a little damage past 3.5 m (no hit event: no wound, no blood, no bone sound; the grunt is the landing's own)
    if (drop > 3.5) {
      const dmg = Math.round((drop - 3.5) * 6);
      if (dmg > 0) {
        const G = game.gameplay?.G;
        if (G?.damagePlayer) G.damagePlayer(dmg, 'landing');
        else P.health = Math.max(1, P.health - dmg);
      }
    }
    const rate = LAND_RATE[name];
    const dir =
      hv > 0.1
        ? new THREE.Vector3(S.airV.x / hv, 0, S.airV.z / hv)
        : new THREE.Vector3(Math.sin(P.heading), 0, Math.cos(P.heading));
    if (name === 'landRoll') P.heading = Math.atan2(dir.x, dir.z);
    // the roll travels about 2 m, fastest at the start; the hard landing keeps a short slide of its momentum
    const v0 = name === 'landRoll' ? Math.min(5, Math.max(2.4, hv * 0.75)) : 0;
    // the captured roll opens with a dive from standing: a landing joins it where the hands meet the ground
    const start = name === 'landRoll' ? Math.min(0.3, clipS * 0.2) : 0;
    S.land = { kind: name, dur: (clipS - start) / rate, rate, dir, v: v0 };
    S.phase = 'land';
    S.t = 0;
    c.snapshotPose?.(0.1);
    const L = S.land;
    P.script = {
      lock: true,
      landing: true,
      fixed(dt) {
        if (L.v <= 0.01) return;
        const k = Math.max(0, 1 - S.t / (L.dur * 0.7));
        const step = L.v * k * dt;
        if (step <= 0) return;
        const x = P.position.x,
          z = P.position.z;
        // stop at a wall (waist height ray along the roll)
        try {
          const hit = W.castRay(
            new R.Ray(
              { x, y: P.position.y + 0.5, z },
              { x: L.dir.x, y: 0, z: L.dir.z },
            ),
            step + 0.4,
            true,
            R.QueryFilterFlags.EXCLUDE_SENSORS,
            undefined,
            P.collider,
          );
          if (hit) {
            L.v = 0;
            return;
          }
        } catch (e) {
          /* no query: roll on */
        }
        const nx = x + L.dir.x * step,
          nz = z + L.dir.z * step;
        const gy = groundAt(nx, P.position.y + 0.3, nz);
        // never roll off an edge (a drop of more than a step ends the roll)
        if (P.position.y - gy > 0.35) {
          L.v = 0;
          return;
        }
        game.movePlayerTo?.(nx, gy, nz);
      },
      anim: {
        speed: 0,
        grounded: true,
        getUp: name,
        getUpRate: rate,
        getUpStart: start,
      },
    };
    game.emit?.('playerLanding', { kind: name, drop });
    return true;
  }

  function getUp() {
    const c = ch(),
      rd = S.rd;
    const info = sys.poseInfo(rd);
    if (!info || !c) {
      sys.remove(rd);
      release();
      return;
    }
    const hx = info.head.x - info.pelvis.x,
      hz = info.head.z - info.pelvis.z;
    const lay = !OLD_GETUP && !OLD_FALLS && c.clipDuration?.('getUpLay') > 0;
    const face = OLD_GETUP
      ? info.faceUp
        ? 'back'
        : 'fwd'
      : info.faceUp
        ? lay
          ? 'lay'
          : 'roll'
        : 'prone';
    // the old back get-up and the captured LayToIdle lie with the head toward local -Z; the others toward +Z
    const heading =
      face === 'back' || face === 'lay'
        ? Math.atan2(-hx, -hz)
        : Math.atan2(hx, hz);
    // Nov 22: the captured face-up get-up a touch slower than captured (weight), the prone push-up quicker
    if (!OLD_FALLS && !OLD_GETUP && S.rate === 1)
      S.rate = GETUP_RATE[face] || 1;
    const gy = groundAt(info.pelvis.x, info.pelvis.y, info.pelvis.z);
    P.heading = heading;
    P.position.set(info.pelvis.x, gy, info.pelvis.z);
    try {
      P.body.setTranslation(
        {
          x: info.pelvis.x,
          y: gy + (P.capsule?.center ?? 0.9) + 0.02,
          z: info.pelvis.z,
        },
        true,
      );
    } catch (e) {
      /* ignore */
    }
    c.root.position.set(info.pelvis.x, gy, info.pelvis.z);
    c.root.rotation.set(0, heading, 0);
    c.root.updateMatrixWorld(true);
    sys.handoff(rd); // bones re-expressed under the moved root: the snapshot below blends without a pop
    c.__ragdoll = false;
    c.snapshotPose?.(OLD_GETUP ? 0.6 : face === 'lay' ? 0.35 : 0.45);
    S.rd = null;
    S.phase = 'getup';
    S.t = 0;
    S.face = face;
    S.getUpDur =
      face === 'lay' ? c.clipDuration('getUpLay') : GETUP_S[face] || 2.5;
    c.__face = face;
    P.script = {
      lock: true,
      ragdoll: true,
      fixed() {},
      anim: { speed: 0, grounded: true, getUp: face, getUpRate: S.rate },
    };
  }

  // fastest of the pelvis and chest bodies (m/s)
  function coreSpeed(rd) {
    let v = 0;
    for (const key of ['pelvis', 'chest']) {
      const body = rd?.byKey?.[key]?.body;
      if (!body) continue;
      try {
        const lv = body.linvel();
        v = Math.max(v, Math.hypot(lv.x, lv.y, lv.z));
      } catch (e) {
        /* body already removed */
      }
    }
    return v;
  }

  // capsule follows the pelvis while ragdolled (after every other fixed hook, so a car knock-back does not fight it)
  game.fixedHooks.push(function playerRagdollFixed() {
    if (S.phase !== 'rag' || !S.rd) return;
    if (S.lethal && P.health > 0) return; // respawn in progress: gameplay moves the body now
    const p = sys.pelvisPos(S.rd);
    if (!p) return;
    const gy = groundAt(p.x, p.y, p.z);
    try {
      P.body.setNextKinematicTranslation({
        x: p.x,
        y: gy + (P.capsule?.center ?? 0.9),
        z: p.z,
      });
    } catch (e) {
      /* ignore */
    }
    P.position.set(p.x, gy, p.z);
  });

  game.updaters.push(function playerRagdoll(dt) {
    try {
      sys.update(dt);
    } catch (e) {
      console.warn('[playerRagdoll] update', e);
    }
    S.t += dt;
    if (S.phase === 'rag') {
      if (S.lethal) {
        if (P.health > 0) {
          sys.remove(S.rd);
          release();
        } // respawned
      } else if (OLD_GETUP) {
        if (S.rd?.recovered || sys.readyToGetUp(S.rd) || S.t > 7) getUp();
      } else {
        // calm = the pelvis and chest have (nearly) stopped; limbs may still settle
        const rd = S.rd;
        const v = coreSpeed(rd);
        if (rd?.frozen || v < CALM_V) S.calm += dt;
        else S.calm = Math.max(0, S.calm - dt * 2);
        const settled = S.calm >= S.hold / S.rate && S.t > 0.7 / S.rate;
        if (rd?.recovered || settled || S.t > MAX_DOWN) getUp();
      }
      return;
    }
    if (S.phase === 'getup') {
      if (S.t > (S.getUpDur || GETUP_S[S.face] || 2.5) / S.rate) release();
      return;
    }
    if (S.phase === 'land') {
      // control back as the clip starts its last 0.3 s (the character blends it out into the idle by itself)
      if (S.t > S.land.dur - 0.3 / S.land.rate) release();
      return;
    }
    // ---- triggers that need watching: death and long falls
    if (P.health <= 0 && !game.ui?.arrested && !game.ui?.busted) {
      const d = S.lastDir;
      trigger('death', {
        lethal: true,
        kind: 'melee',
        vel: { x: d.x * 1.2, y: 0, z: d.z * 1.2 },
        strength: 0.15,
      });
      return;
    }
    const grounded = P.state.grounded !== false || P.swimming;
    if (!grounded && !P.state.inVehicle) {
      S.peakY =
        S.peakY === null ? P.position.y : Math.max(S.peakY, P.position.y);
      if (P.velocity) S.airV.set(P.velocity.x, 0, P.velocity.z);
    } else if (S.peakY !== null) {
      const drop = S.peakY - P.position.y;
      S.peakY = null;
      if (
        !OLD_FALLS &&
        drop > LAND_M &&
        drop <= RAG_M &&
        !P.swimming &&
        !P.state.inVehicle
      ) {
        landing(drop);
      } else if (drop > RAG_M && !P.swimming && !P.state.inVehicle) {
        const dmg = Math.min(100, (drop - FALL_M) * 9 + 5);
        P.health -= dmg;
        try {
          game.emit?.('hit', {
            target: 'player',
            kind: 'fall',
            damage: dmg,
            point: P.position.clone(),
          });
        } catch (e) {
          /* ignore */
        }
        const v = P.velocity || new THREE.Vector3();
        trigger('fall', {
          ragKind: 'fall',
          lethal: P.health <= 0,
          strength: Math.max(0.2, 0.8 - drop * 0.04),
          vel: {
            x: v.x * 0.8,
            y: -Math.min(12, Math.sqrt(2 * 9.81 * drop)) * 0.25,
            z: v.z * 0.8,
          },
        });
      }
    }
  });

  // car hits (main.js resolves them and emits 'hit' with the car): above 15 km/h the body goes over the hood
  game.on?.('hit', (e) => {
    if (!e || e.target !== 'player') return;
    if (e.point && P.position) {
      const d = new THREE.Vector3(
        P.position.x - e.point.x,
        0,
        P.position.z - e.point.z,
      );
      if (d.lengthSq() > 1e-4) S.lastDir.copy(d.normalize());
    }
    if (e.kind !== 'car' || !e.object?.body) return;
    let lv;
    try {
      lv = e.object.body.linvel();
    } catch (e2) {
      return;
    }
    const sp = Math.hypot(lv.x, lv.z),
      kmh = sp * 3.6;
    if (kmh < CAR_KMH) return;
    const dx = lv.x / sp,
      dz = lv.z / sp;
    S.lastDir.set(dx, 0, dz);
    const v = Math.min(16, sp) * 0.8;
    // trigger next frame: main.js set the knock-back and health in this same call
    queueMicrotask(() =>
      trigger('car', {
        ragKind: 'car',
        lethal: P.health <= 0,
        strength: Math.min(1, kmh / 60),
        vel: { x: dx * v, y: Math.min(3.2, kmh / 22), z: dz * v },
        spin: Math.min(3, kmh / 20),
        point: P.position.clone().setY(P.position.y + 0.9),
        impulse: new THREE.Vector3(dx * v * 6, 0, dz * v * 6),
      }),
    );
  });
  // explosions: inside 80 % of the blast radius the body is thrown away from the center
  game.on?.('explosion', (e) => {
    if (!e?.position || !P.position) return;
    const d = new THREE.Vector3().subVectors(P.position, e.position);
    const dist = d.length(),
      R0 = (e.radius || 7) * 0.8;
    if (dist > R0) return;
    d.y = 0;
    if (d.lengthSq() < 1e-4) d.set(Math.sin(P.heading), 0, Math.cos(P.heading));
    d.normalize();
    S.lastDir.copy(d);
    const k = 1 - dist / R0,
      v = 3 + 9 * k;
    setTimeout(
      () =>
        trigger('explosion', {
          ragKind: 'explosion',
          lethal: P.health <= 0,
          strength: 0.3,
          vel: { x: d.x * v, y: 2 + 5 * k, z: d.z * v },
          spin: 2 * k,
          point: P.position.clone().setY(P.position.y + 0.9),
          impulse: new THREE.Vector3(d.x * v * 8, (2 + 5 * k) * 6, d.z * v * 8),
        }),
      0,
    );
  });

  game.playerRagdoll = {
    trigger,
    get active() {
      return !!S.phase;
    },
    get phase() {
      return S.phase;
    },
    landing, // (drop m): tests force a medium-drop landing
    sys,
    release,
    hurry(rate = 1.7) {
      if (!S.phase || S.lethal) return false;
      S.rate = Math.max(1, Math.min(2.2, rate));
      // already getting up: the rest of the clip at the new speed, the release follows it
      if (S.phase === 'getup' && P.script?.anim) {
        S.t /= S.rate; // the clip time so far, in the new clock
        P.script.anim.getUpRate = S.rate;
      }
      return true;
    },
  };
}
