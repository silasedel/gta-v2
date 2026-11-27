// Borrowed Wings (story5.borrowedWings): the air station scrambles two interceptors after the stolen fighter
// (Nov 24, showcase pass: the stars were gone 40 s into the flight and nothing chased him, so the flight to Miami
// did not feel like an escape). Two Stingray F-9s (game.air jet_f22) are made under the mission's opening black and
// parked out of sight; once he is airborne they come up behind him from the base, close to a loose trail position on
// either side, weave, and hold his wanted level, with the tower and the flight lead on the police radio. Near Miami
// (or after MAX_S) they break off, climb away and are removed.
//
//   const P = await prepareInterceptors(ctx)    in setup (the models load under the black)
//   (it ticks itself on game.updaters until the mission's cleanup)
//   P.state                                     'parked' | 'chasing' | 'leaving' | 'gone'
//
// The interceptors fly by velocity, not by the flight model: each fixed step (their A.ap hook) sets the velocity
// toward a trail point and turns the jet along it with a bank into the turn, so they never stall, crash or lose him.
import * as THREE from 'three';

const KIND = 'jet_f22';
const HIDE = { x: -7600, z: 7550 }; // open Gulf water at the map's corner, out of every shot
const MIA = { x: -1434, z: 1102 };
const BREAK_R = 3200; // m from Miami International: they break off
const MAX_S = 120; // s of pursuit at most
// where they settle: off his wings, a little behind and above, so the chase camera (20 m behind him) has them in
// frame on both sides (a trail 170-230 m back put them behind the camera, out of every shot)
const TRAIL = [
  { back: 8, side: -42, up: 7 },
  { back: 22, side: 56, up: 16 },
];

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function radio(game, speaker, text, priority = 2) {
  game.emit?.('police:radio', {
    speaker,
    text,
    priority,
    kind: 'dispatch',
    dur: 6,
  });
}

export async function prepareInterceptors(ctx) {
  const game = ctx.game;
  const jets = [];
  for (let i = 0; i < TRAIL.length; i++) {
    let A = null;
    try {
      A = await game.air?.spawn?.(
        KIND,
        new THREE.Vector3(HIDE.x + i * 60, 0, HIDE.z),
        0,
        { home: { id: 'base' } },
      );
    } catch (e) {
      console.warn('[story5] interceptor', e);
    }
    if (!A) continue;
    // never enterable, never seen until the scramble
    A.disabled = true;
    A.military = true;
    A.mesh.visible = false;
    A.active = false;
    jets.push(A);
  }
  ctx.track(jets, () => {
    for (const A of jets) {
      A.ap = null;
      game.air?.remove?.(A);
    }
  });

  const P = { state: jets.length ? 'parked' : 'gone', t: 0, holdT: 0, jets };
  const fwd = new THREE.Vector3();
  const look = new THREE.Matrix4();
  const zero = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const qBank = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const want = new THREE.Vector3();

  function player() {
    const v = game.player.state?.vehicle;
    return v?.S ? v : null;
  }

  // the trail point for jet i behind the stolen jet (or, leaving, ahead of where it is going and up)
  function target(i, A) {
    const me = player();
    const S = A.S;
    if (P.state === 'leaving' || !me) {
      fwd.copy(S.vel).setY(0).normalize();
      want.copy(S.pos).addScaledVector(fwd, 600);
      want.y = S.pos.y + 250;
      return want;
    }
    const M = me.S;
    fwd.copy(M.vel).setY(0);
    if (fwd.lengthSq() < 1) fwd.set(0, 0, 1).applyQuaternion(M.q).setY(0);
    fwd.normalize();
    const o = TRAIL[i];
    const weave = Math.sin(P.t * 0.6 + i * 2.1) * 14;
    const side = o.side + weave;
    want.set(
      M.pos.x - fwd.x * o.back + fwd.z * side,
      M.pos.y + o.up,
      M.pos.z - fwd.z * o.back - fwd.x * side,
    );
    // never below 70 m over the ground or the sea
    const g = Math.max(0, game.city?.groundHeightAt?.(want.x, want.z) ?? 0);
    want.y = Math.max(want.y, g + 70);
    return want;
  }

  // the autopilot hook: velocity toward the trail point, nose along the velocity, banked into the turn
  function steer(i) {
    let lastYaw = null;
    return (A, S, h) => {
      const tp = target(i, A);
      const me = player();
      const base = me && P.state === 'chasing' ? me.S.vel : S.vel;
      const ex = tp.x - S.pos.x;
      const ey = tp.y - S.pos.y;
      const ez = tp.z - S.pos.z;
      // closing speed: up to 90 m/s faster than him while far behind, matched once in place
      const k = 0.55;
      let vx = (P.state === 'chasing' ? base.x : 0) + ex * k;
      let vy = ey * k;
      let vz = (P.state === 'chasing' ? base.z : 0) + ez * k;
      const sp = Math.hypot(vx, vy, vz);
      const top = (me ? me.S.vel.length() : 200) + 90;
      const min = 90;
      const s = clamp(sp, min, Math.max(min, top)) / Math.max(sp, 1e-3);
      vx *= s;
      vy *= s;
      vz *= s;
      // ease (no snap): a jet does not change direction in one step
      const e = Math.min(1, h * 2.5);
      S.vel.x += (vx - S.vel.x) * e;
      S.vel.y += (vy - S.vel.y) * e;
      S.vel.z += (vz - S.vel.z) * e;
      S.w.set(0, 0, 0);
      S.ctl.throttle = 0.85;
      S.ctl.gearDown = false;
      // orientation: +z along the velocity, banked by the turn rate
      look.lookAt(S.vel, zero, up);
      S.q.setFromRotationMatrix(look);
      const yaw = Math.atan2(S.vel.x, S.vel.z);
      const rate =
        lastYaw === null
          ? 0
          : Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw)) / h;
      lastYaw = yaw;
      qBank.setFromAxisAngle(zAxis, clamp(-rate * 1.4, -1.1, 1.1));
      S.q.multiply(qBank);
    };
  }

  function scramble() {
    const me = player();
    if (!me) return;
    P.state = 'chasing';
    P.t = 0;
    const M = me.S;
    fwd.copy(M.vel).setY(0).normalize();
    jets.forEach((A, i) => {
      // they come up from behind, 1.2 km back, already at speed
      const S = A.S;
      S.pos.set(
        M.pos.x - fwd.x * (1200 + i * 150) + fwd.z * TRAIL[i].side,
        M.pos.y + 40,
        M.pos.z - fwd.z * (1200 + i * 150) - fwd.x * TRAIL[i].side,
      );
      S.vel.copy(M.vel).multiplyScalar(1.1);
      S.onGround = false;
      A.active = true;
      A.mesh.visible = true;
      A.ap = steer(i);
    });
    radio(
      game,
      'Air Station Tower',
      'Viper flight, scramble. Stolen Kestrel heading north.',
      3,
    );
    setTimeout(() => {
      if (P.state === 'chasing')
        radio(game, 'Viper 1', 'Tally one Kestrel. Viper flight in trail.', 2);
    }, 9000);
    setTimeout(() => {
      if (P.state === 'chasing')
        radio(
          game,
          'Viper 1',
          'Kestrel, you are being intercepted. Rock your wings and follow us down.',
          3,
        );
    }, 22000);
  }

  function breakOff(why) {
    if (P.state !== 'chasing') return;
    P.state = 'leaving';
    P.t = 0;
    radio(game, 'Viper 1', why, 2);
  }

  P.update = (dt) => {
    if (P.state === 'gone') return;
    P.t += dt;
    const me = player();
    if (P.state === 'parked') {
      // scramble once he is off the ground and climbing out
      if (ctx.data.path === 'jet' && me && !me.S.onGround && me.S.agl > 40)
        scramble();
      return;
    }
    if (P.state === 'chasing') {
      const p = me?.S?.pos;
      const nearMia = p && Math.hypot(p.x - MIA.x, p.z - MIA.z) < BREAK_R;
      if (!me || me.S.onGround)
        breakOff('Viper flight, knock it off. Returning to base.');
      else if (nearMia)
        breakOff('Viper flight breaking off. Miami approach, he is all yours.');
      else if (P.t > MAX_S)
        breakOff('Viper flight, bingo fuel. Returning to base.');
      // the stars hold while they are on him (they used to be gone in 40 s)
      P.holdT -= dt;
      if (P.state === 'chasing' && P.holdT <= 0) {
        P.holdT = 3;
        const W = game.wanted;
        if (W && (W.level ?? 0) < 4)
          W.set?.(4, game.player.position.clone(), { visual: true });
      }
      return;
    }
    if (P.state === 'leaving' && P.t > 14) {
      P.state = 'gone';
      for (const A of jets) {
        A.ap = null;
        A.active = false;
        A.mesh.visible = false;
      }
    }
  };

  // ticks on its own for the rest of the mission (the break-off and the climb away go on after the landing)
  const tick = (dt) => {
    if (!game.ui?.paused) P.update(dt);
  };
  game.updaters.push(tick);
  ctx.track(tick, () => {
    const i = game.updaters.indexOf(tick);
    if (i >= 0) game.updaters.splice(i, 1);
  });
  return P;
}
