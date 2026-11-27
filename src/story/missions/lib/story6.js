// Shared data and helpers for the Miami city missions and jobs (story6.* missions): three givers in the city (Jules the
// club promoter on South Beach, Rosa at her bodega in Little Havana, Manny at his tow office on Flagler), their places
// on the live map, the cast, the lines, reputation with each giver and a few small helpers (a car that hunts the
// player, a camera flash, a pay-out).
// Not a mission file (the loader only reads src/story/missions/*.js).
import * as THREE from 'three';
import { subtitle } from '../../ui.js';
import { vAlive } from '../../../gameplay/util.js';
import { LINES6 } from './story6Lines.js';

// Gate: the story6 markers, jobs and street-event choices; ?story6=0 turns all of it off.
export const STORY6_ON =
  typeof location === 'undefined' || !/[?&]story6=0\b/.test(location.search);

// `requires` for a story6 mission: the gate and the intro (they are free-roam missions, open once the intro is done)
export const gated6 =
  (list = ['intro.done']) =>
  (state) =>
    STORY6_ON && state.meets(list);

// ---------------------------------------------------------------- places
// Storefronts by id in the map's spots.json (b20261119); the live map has the same ids, the numbers are the fallback.
export const SHOPS6 = {
  jules: { id: 3076, fx: 2406.4, fz: 612.41, facing: -0.1161 }, // the hotel club on 8th St, South Beach
  rosa: { id: 2160, fx: -673.97, fz: -76.54, facing: 0 }, // Rosa's bodega, NW 10th Ave, Little Havana
  manny: { id: 2475, fx: -599.2, fz: 56.5, facing: 3.1027 }, // Manny's tow office, Flagler St
  diner: { id: 2424, fx: 373.2, fz: 55.73, facing: -1.5708 }, // the restaurant on Miami Ave, downtown
  liquor: { id: 2252, fx: -653.41, fz: -55.16, facing: -3.1399 }, // the race start, NW 10th Ave
  brickell: { id: 4077, fx: 1.14, fz: 1751.35, facing: 2.8966 }, // the office tower, SW 17th St, Brickell
  armor: { id: 2263, fx: 502.5, fz: -56.4, facing: -3.1298 }, // the lunch counter on NE 1st St, downtown
};

export function shop6(game, key) {
  const s = SHOPS6[key];
  const live = (game.city?.storefronts || []).find((f) => f.id === s.id);
  const src = live || s;
  return { x: src.fx, z: src.fz, facing: src.facing };
}

// A point `out` m in front of a storefront door and `right` m to its right (looking out at the street), with an
// optional heading turn (0 = facing the street)
export function front6(game, key, out, right = 0, turn = 0) {
  const s = shop6(game, key);
  const fx = Math.sin(s.facing);
  const fz = Math.cos(s.facing);
  return {
    x: s.x + fx * out - fz * right,
    z: s.z + fz * out + fx * right,
    heading: s.facing + turn,
  };
}

// the people (rows of public/assets/npc/people/index.json)
export const CAST6 = {
  jules: 'p36', // the promoter: open white shirt
  coco: 'p134', // Coco Reyes, the singer: red club dress
  bouncer: 'p202',
  rosa: 'p67', // Rosa: older woman in a pink dress
  manny: 'p93', // Manny: mechanic's coveralls
  rafi: 'p154', // Rafi, the rival tow crew: red tank, cornrows
  councilman: 'p76', // Councilman Harlan Voss: three-piece suit
  broker: 'p155', // the developer's money man
  bodyguard: 'p176',
  reporter: 'p38',
  goons: ['p150', 'p152', 'p156', 'p157'],
};

// Who the enemy crews are cast from (rows of the people index, for lib/campCrew.js `cand`): the street crews from the
// gang members and the bouncers, the councilman's men from the bodyguards and security
export const streetCrew = (m) => ['gang', 'bouncer'].includes(m?.role);
export const suitCrew = (m) =>
  ['bodyguard', 'security', 'bouncer'].includes(m?.role);

// ---------------------------------------------------------------- lines
// Same shapes as story2Lines.js: a cutscene line, a line during play (subtitle + event), a run of lines in order
export function line6(id, at, ms) {
  const l = LINES6[id];
  return {
    id,
    at,
    who: l.who,
    text: l.text,
    ms: ms ?? Math.max(1800, 900 + l.text.length * 48),
  };
}

export function say6(ctx, id) {
  const l = LINES6[id];
  if (!l) return 0;
  const ms = Math.max(1800, 900 + l.text.length * 48);
  subtitle(l.who, l.text, ms);
  ctx.game.emit?.('story:line', { id, who: l.who, text: l.text });
  return ms / 1000;
}

export async function sayAll6(ctx, ids, gap = 0.25) {
  for (const id of ids) {
    const s = say6(ctx, id);
    await ctx.wait(s + gap);
  }
}

// ---------------------------------------------------------------- reputation
// Respect with each giver (0..10): grows with every job, shown as a toast; better jobs pay a little more.
export function addRep(ctx, who, n = 1) {
  const S = ctx.story.state;
  const key = `story6.rep.${who}`;
  const v = Math.max(0, Math.min(10, S.get(key, 0) + n));
  S.set(key, v);
  const name = who[0].toUpperCase() + who.slice(1);
  ctx.game.hud?.notify?.(
    n >= 0 ? `Respect +${n} with ${name} (${v}/10)` : `${name} trusts you less`,
    3200,
  );
  return v;
}

export const repOf = (ctx, who) => ctx.story.state.get(`story6.rep.${who}`, 0);

// ---------------------------------------------------------------- helpers
export function pressE() {
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' }));
  setTimeout(
    () => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e' })),
    120,
  );
}

// Road path from a to b (the city's A*), or the straight line when there is none
export function roadPath(game, a, b) {
  // the road A* lives on the gameplay city adapter (game.gameplay.G.city), not on game.city
  const C = game.gameplay?.G?.city || game.city;
  let path = null;
  try {
    path = C?.findPath?.(a.x, a.z, b.x, b.z) || null;
  } catch (e) {
    path = null;
  }
  if (!path || path.length < 2) return [a, b];
  return path;
}

// A car that drives the road route to `goal` on its own (lib/story2.js routeDriver, with the road path from
// roadPath): its chase driver steers at a carrot `lead` m ahead on the path. { update(), arrived, path, i,
// setLead(m), stop() }
export function routeDriver6(game, v, goal, o = {}) {
  let from = goal;
  try {
    from = v.body.translation();
  } catch (e) {
    /* placed later */
  }
  const path = roadPath(game, from, goal).concat([goal]);
  const D = { path, i: 0, lead: o.lead ?? 26, arrived: false };
  const carrot = new THREE.Vector3();
  D.update = () => {
    // a removed car's physics body must never be touched (a freed Rapier body aborts the whole physics world)
    if (D.arrived || !vAlive(game, v)) return;
    let t;
    try {
      t = v.body.translation();
    } catch (e) {
      return;
    }
    while (
      D.i < path.length - 1 &&
      Math.hypot(path[D.i].x - t.x, path[D.i].z - t.z) < D.lead
    )
      D.i++;
    if (Math.hypot(goal.x - t.x, goal.z - t.z) < (o.stopR ?? 9)) {
      D.stop();
      D.arrived = true;
      return;
    }
    carrot.set(path[D.i].x, t.y, path[D.i].z);
    v.setChaseTarget?.(carrot);
  };
  D.setLead = (m) => {
    D.lead = m;
  };
  D.stop = () => {
    try {
      v.setChaseTarget?.(null);
      v.ai = null;
      if (v.ctrl) {
        v.ctrl.throttle = 0;
        v.ctrl.brake = 1;
      }
    } catch (e) {
      /* the car went away */
    }
  };
  return D;
}

// A spot on a road lane `min`..`max` m from a point (cars start there, not on a sidewalk or in an alley), with the
// lane's heading; null when the road data is not there
export function roadSpotNear(game, at, min, max) {
  const C = game.gameplay?.G?.city;
  const r = C?.roadPoint?.(new THREE.Vector3(at.x, 0, at.z), min, max);
  if (!r?.position) return null;
  return { x: r.position.x, z: r.position.z, heading: r.heading || 0 };
}

// Points every `step` m along a road path from a to b, ending at b (race checkpoints)
export function checkpointsAlong(game, a, b, step = 170) {
  const path = roadPath(game, a, b);
  const out = [];
  let acc = 0;
  for (let i = 1; i < path.length; i++) {
    acc += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
    if (acc >= step) {
      out.push({ x: path[i].x, z: path[i].z });
      acc = 0;
    }
  }
  out.push({ x: b.x, z: b.z });
  return out;
}

// A car that hunts the player: its chase driver steers straight at him each frame (src/vehicles chaseDrive). Shooters
// in it fire now and then when close. Returns { update(dt), stop() }.
export function hunter(ctx, v, o = {}) {
  const game = ctx.game;
  const H = { cd: 2 + Math.random() * 2, stopped: false };
  H.update = (dt) => {
    if (H.stopped || !vAlive(game, v)) return;
    const P = game.player.position;
    try {
      v.setChaseTarget?.(P);
    } catch (e) {
      return;
    }
    if (!o.fire) return;
    H.cd -= dt;
    let t;
    try {
      t = v.body.translation();
    } catch (e) {
      return;
    }
    const d = Math.hypot(t.x - P.x, t.z - P.z);
    if (H.cd <= 0 && d < 32 && !(v.health <= 0)) {
      H.cd = 1.4 + Math.random() * 1.8;
      o.fire({ x: t.x, y: t.y, z: t.z });
    }
  };
  H.stop = () => {
    H.stopped = true;
    try {
      v.setChaseTarget?.(null);
      if (v.ctrl) {
        v.ctrl.throttle = 0;
        v.ctrl.brake = 1;
      }
    } catch (e) {
      /* the car went away */
    }
  };
  return H;
}

// A camera flash over the screen (the long-lens shots): a white blink and the shutter click
export function flash(game) {
  const el = document.createElement('div');
  el.style.cssText =
    'position:fixed;inset:0;z-index:65;background:#fff;opacity:.85;pointer-events:none;transition:opacity .35s';
  document.body.appendChild(el);
  requestAnimationFrame(() => {
    el.style.opacity = '0';
  });
  setTimeout(() => el.remove(), 450);
  game.audio?.play?.('click');
}

// A car's position, only while it is still in the world (never a freed physics body), else null
export function livePos(game, v) {
  return vAlive(game, v) ? v.body.translation() : null;
}

// A car is out of the fight: wrecked, burning or badly hurt
export function carDown(v, h0 = 1000, frac = 0.45) {
  if (!v) return true;
  return v.disabled || v.health <= 0 || v.health < h0 * frac;
}

// ---------------------------------------------------------------- dev auto-play driving
// Dev auto-play only (step.auto hooks; tools/v2/story/story6_play.mjs): drives a vehicle for real through the physics,
// every frame, at `speed` m/s toward a moving target (a point or a function returning one). Collisions, ramming and
// boxing-in happen as in play; within `stopR` m it brakes and holds. One pilot per name; ctx cleanup removes it.
//   autoPilot(ctx, 'race', () => inVehicle(game), () => nextCheckpoint, { speed: 30 })
export function autoPilot(ctx, name, getVehicle, getTarget, o = {}) {
  const key = 'pilot:' + name;
  if (ctx.data[key]) {
    ctx.data[key].o = { ...ctx.data[key].o, ...o };
    return ctx.data[key];
  }
  // a pilot belongs to the step that made it: it lets go when the mission moves on
  const A = { o: { speed: 26, stopR: 4, ...o }, on: true, step: ctx.step };
  // gentle like a driver: the speed changes by at most `accel` m/s each second and the heading by at most `turn`
  // rad/s (a jump in either reads as a crash to the damage model and hurts whoever is inside)
  const fn = (dt = 1 / 60) => {
    if (!A.on) return;
    if (ctx.step !== A.step) {
      A.stop();
      delete ctx.data[key];
      return;
    }
    const v = getVehicle();
    const t = getTarget();
    if (!vAlive(ctx.game, v) || !t) return;
    // dev auto-play only: the bot cannot dodge like a player, so its car and Nico are kept whole (the test checks the
    // mission flow, not the bot's driving)
    v.health = Math.max(v.health ?? 0, 900);
    if (ctx.game.player.health < 60) ctx.game.player.health = 100;
    let p;
    let lv;
    let q;
    try {
      p = v.body.translation();
      lv = v.body.linvel();
      q = v.body.rotation();
    } catch (e) {
      return;
    }
    const step = Math.min(0.1, dt);
    const dx = t.x - p.x;
    const dz = t.z - p.z;
    const d = Math.hypot(dx, dz);
    // heading now (yaw of the body) turned toward the target at the turn rate
    const yaw = Math.atan2(
      2 * (q.w * q.y + q.x * q.z),
      1 - 2 * (q.y * q.y + q.x * q.x),
    );
    let yawTo = yaw;
    if (d > 1) {
      const want = Math.atan2(dx, dz);
      const diff = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw));
      const maxTurn = (A.o.turn ?? 1.4) * step;
      yawTo = yaw + Math.max(-maxTurn, Math.min(maxTurn, diff));
    }
    // speed along the new heading, eased toward the wanted speed (slower in sharp turns)
    const cur = Math.hypot(lv.x, lv.z);
    const sharp =
      d > 1
        ? Math.abs(
            Math.atan2(
              Math.sin(Math.atan2(dx, dz) - yaw),
              Math.cos(Math.atan2(dx, dz) - yaw),
            ),
          )
        : 0;
    let want = d < A.o.stopR ? 0 : Math.min(A.o.speed, d * 1.2);
    want *= Math.max(0.35, 1 - sharp / 2);
    const accel = (A.o.accel ?? 6) * step;
    const sp = cur + Math.max(-accel * 1.5, Math.min(accel, want - cur));
    try {
      v.body.setLinvel(
        {
          x: Math.sin(yawTo) * sp,
          y: Math.min(lv.y, 2),
          z: Math.cos(yawTo) * sp,
        },
        true,
      );
      const h = yawTo / 2;
      v.body.setRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) }, true);
      v.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    } catch (e) {
      /* the vehicle went away */
    }
  };
  ctx.game.updaters.push(fn);
  A.stop = () => {
    A.on = false;
    const i = ctx.game.updaters.indexOf(fn);
    if (i >= 0) ctx.game.updaters.splice(i, 1);
  };
  ctx.data[key] = A;
  ctx.track(A, () => A.stop());
  return A;
}

// Dev auto-play: drive along a road path to `goal` (the target is the path point `lead` m ahead)
export function autoRoute(ctx, name, getVehicle, goal, o = {}) {
  const path = roadPath(
    ctx.game,
    (vAlive(ctx.game, getVehicle()) && getVehicle().body.translation()) || goal,
    goal,
  ).concat([goal]);
  let i = 0;
  return autoPilot(
    ctx,
    name,
    getVehicle,
    () => {
      const v = getVehicle();
      const p = vAlive(ctx.game, v) ? v.body.translation() : null;
      if (!p) return goal;
      while (
        i < path.length - 1 &&
        Math.hypot(path[i].x - p.x, path[i].z - p.z) < (o.lead ?? 14)
      )
        i++;
      return path[i];
    },
    o,
  );
}

// Dev auto-play: lose the police for real (drive the road route to `away` at speed); only if the stars are still up
// after `giveUpS` seconds of driving are they cleared, and the report notes it (window.__s6AutoCleared)
export function autoLoseCops(ctx, away, giveUpS = 20) {
  const game = ctx.game;
  const car = () =>
    game.player.state?.inVehicle ? game.player.state.vehicle : null;
  ctx.data.loseT0 ??= performance.now();
  const v = car();
  if (v) {
    // the test's scrapes are not what is checked here: the car is kept whole
    v.health = Math.max(v.health ?? 0, 900);
    // and Nico at the wheel (three stars shoot at a car that cannot dodge like a player)
    if (game.player.health < 60) game.player.health = 100;
    autoRoute(ctx, 'lose', car, away, { speed: 30, stopR: 6 });
  }
  if ((performance.now() - ctx.data.loseT0) / 1000 > giveUpS) {
    try {
      game.wanted?.clear?.('test');
    } catch (e) {
      /* */
    }
    globalThis.__s6AutoCleared = (globalThis.__s6AutoCleared || 0) + 1;
  }
}
