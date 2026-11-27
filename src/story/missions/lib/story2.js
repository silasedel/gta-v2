// Shared data and helpers for the story after the intro (story2.* missions, docs/v2/plan/STORY_START_PLAN.md C1-C3
// and E4): places, cast, the hour of each job and small helpers (storefront frames, people who run a path, a car that
// drives a road route, a mission timer pill, hiding shop staff a staged person replaces).
// Not a mission file (the loader only reads src/story/missions/*.js).
import * as THREE from 'three';
import { pill } from '../../../activities/common.js';
import { phoneCall, subtitle } from '../../ui.js';
import { LINES } from './story2Lines.js';
import { CAST, PLACES } from './intro.js';
import { findRoadPath } from './roads.js';

// Gate: the story2 markers are on (all eight pass tools/v2/story/story2_play.mjs with 0 console errors, Nov 20);
// ?story2=0 turns them off.
export const STORY2_ON =
  typeof location === 'undefined' || !/[?&]story2=0\b/.test(location.search);

// `requires` for a story2 mission: the gate, then the flags / missions before it
export const gated = (list) => (state) => STORY2_ON && state.meets(list);

// The order the missions unlock in: each one's marker appears once the one before it is passed.
export const CHAIN = [
  'story2.hardware', // Lou: buy a gun at Ironpine, the Sawgrass Boys ambush you outside
  'story2.pastDue', // Vale: collect from Walt Pruitt at the bait shop (lean on him and chase, or hear him out)
  'story2.deepWater', // Cisco: dive the reef wreck for the cases from a plane that went down in 1991
  'story2.tailLights', // Dex: the skimmer's gray sedan (ram him, or tail him to the drop)
  'story2.wheelman', // Lou: getaway driver for a bank job (swap cars, or lose them the hard way)
  'story2.insideWoman', // Mari and Nico: Royce's ledger from the parts shop (charm or bluff the guard)
  'story2.cleanSweep', // Lou: the customs patrol schedule from the Key West air station (fence or fuel truck)
  'story2.nightRun', // Cisco: ten bales to Marathon at night past the police boat (dark and quiet, or flat out)
];

// the people (rows of public/assets/npc/people/index.json); Vale, Lou, Dex and Cisco are the intro's
export const CAST2 = {
  ...CAST,
  boone: 'p180', // Ironpine's counter man: beard, tattoos, holster
  walt: 'p181', // Walt Pruitt, the bait shop owner: apron, sixties
  ines: 'p50', // the buyer at the Marathon fish house
  teo: 'p57', // Lou's second robber in Wheelman
  yardGuard: 'p28', // Royce's man at the parts shop
  sawgrass: ['p150', 'p152', 'p151', 'p153'],
};

// The hour each job is set at
export const HOURS2 = {
  hardware: 13.5,
  pastDue: 10.5,
  deepWater: 11.5,
  tailLights: 16.2,
  wheelman: 17.4,
  insideWoman: 18.6,
  cleanSweep: 21.4, // the base after dark: guards see less
  nightRun: 22.5,
};

// Fixed places (world meters, CONVENTIONS section 1). Storefronts are by id in the map's spots.json (b20261119): the
// game reads the same ones from game.city.storefronts; the numbers here are the fallback.
export const SHOPS = {
  ironpine: { id: 4214, fx: -206.74, fz: 2037.05, facing: 1.6366 }, // Ironpine Guns & Range, SW 5th Ave
  walt: { id: 4539, fx: -1013.31, fz: 5417.37, facing: -2.6708 }, // the bait and tackle, Overseas Highway
  bank: { id: 4513, fx: -798.74, fz: 5089.4, facing: 1.5354 }, // the bank on the highway, Key Largo
  laundromat: { id: 4541, fx: -736.53, fz: 5104.2, facing: -1.6038 }, // across the highway from the bank
  laundromat2: { id: 4542, fx: -735.68, fz: 5030.7, facing: -1.4704 }, // the one down the row
  parts: { id: 4530, fx: -1471.11, fz: 5980.98, facing: -2.4818 }, // Royce's parts shop
  diveShop: { id: 4520, fx: -1165.96, fz: 5471.63, facing: 0.9295 }, // Mari's place (her apartment is upstairs)
};

export const PLACES2 = {
  marina: PLACES.marina, // Vale's dock (lib/marina.js builds the pier)
  // the old wreck in Florida Bay off Key Largo, west of the drop line (about 5 m of water over sand)
  wreck: { x: -1660, z: 5560, heading: 0.6 },
  // Marathon: the fish house beach on the bay side (a pier is built out north into the water)
  marathon: { x: -2800, z: 6560, heading: Math.PI },
  // where the police boat patrols on the night run: the open bay north-west of the island chain
  patrol: { x: -2280, z: 5870 },
  // the Key West air station (src/world/airport, game.base): outside the climb spot on the south-east fence, the
  // fuel crew's drop behind the quonset hangar, the ops desk by the hangar
  baseFence: { x: -4575.3, z: 5831.1, heading: -1.25 },
  baseGateRoad: { x: -4530, z: 6018, heading: Math.PI },
  baseDrop: { x: -4566, z: 5958, heading: -1.6 },
  baseDesk: { x: -4569, z: 5928, heading: -1.57 },
  baseOut: { x: -4560, z: 5800 },
};

// ---------------------------------------------------------------- storefront frames
// A storefront by key: { x, z, facing } of its door (facing points out to the street), from the live map when it has
// the same id, else the fallback above.
export function shop(game, key) {
  const s = SHOPS[key];
  const live = (game.city?.storefronts || []).find((f) => f.id === s.id);
  const src = live || s;
  return { x: src.fx, z: src.fz, facing: src.facing };
}

// A point `out` m in front of a storefront door and `right` m to its right (facing the street), with an optional
// heading turn (0 = facing the street).
export function front(game, key, out, right = 0, turn = 0) {
  const s = shop(game, key);
  const fx = Math.sin(s.facing);
  const fz = Math.cos(s.facing);
  // the right side when looking out of the door toward the street
  const rx = -fz;
  const rz = fx;
  return {
    x: s.x + fx * out + rx * right,
    z: s.z + fz * out + rz * right,
    heading: s.facing + turn,
  };
}

// The live V2 store (interiors engine) of a storefront key, or null while it is not built
export function liveStore(game, key) {
  const id = SHOPS[key].id;
  return game.interiors?.v2?.list?.find((s) => s.sf?.id === id) || null;
}

// A look target at a staged root's head height (the other protagonist's double: game.characters.stage returns it)
export function headOf(root, up = 1.55) {
  return () => {
    const p = root?.position;
    return p ? [p.x, p.y + up, p.z] : [0, 0, 0];
  };
}

// A cutscene frame (cutscene.js `frame`): local [right, up, forward] around a world point and heading
export function frameAt(p, heading) {
  return { x: p.x, z: p.z, heading: heading ?? p.heading ?? 0 };
}

// ---------------------------------------------------------------- people
// Move a staged person (spawnActor / a cutscene actor) along a path of world points at `speed` m/s with the walk / run
// cycle (the handle's `speed` drives the locomotion clip). Returns { update(dt), done, stop() }; the mission calls
// update from a step's onTick.
export function runner(game, actor, path, o = {}) {
  const speed = o.speed ?? 5.5;
  const R = { i: 0, done: false, v: 0, paused: false };
  try {
    actor?.setPose?.(null);
  } catch (e) {
    /* no pose to clear */
  }
  R.update = (dt) => {
    const r = actor?.root;
    if (!r || R.done) return;
    const t = path[R.i];
    const dx = t.x - r.position.x;
    const dz = t.z - r.position.z;
    const d = Math.hypot(dx, dz);
    const want = R.paused ? 0 : speed;
    R.v += (want - R.v) * Math.min(1, dt * 3);
    actor.speed = R.v;
    const face = Math.atan2(dx, dz);
    const a = r.rotation.y;
    r.rotation.y =
      a +
      Math.atan2(Math.sin(face - a), Math.cos(face - a)) * Math.min(1, dt * 7);
    if (d < 0.6) {
      if (R.i < path.length - 1) R.i++;
      else {
        R.done = true;
        actor.speed = 0;
        return;
      }
    }
    const step = Math.min(d, R.v * dt);
    if (d > 1e-4) {
      r.position.x += (dx / d) * step;
      r.position.z += (dz / d) * step;
      r.position.y =
        game.city?.groundHeightAt?.(r.position.x, r.position.z) ?? r.position.y;
    }
  };
  R.stop = () => {
    R.done = true;
    if (actor) actor.speed = 0;
  };
  return R;
}

// Street people (game.peds) within `r` m of a point are hidden while the mission runs: the shop's own clerk at the
// counter a named person takes over, so nobody stands inside anybody. Shown again on the mission's cleanup.
export function hidePedsNear(ctx, at, r = 1.4) {
  const hidden = new Set();
  const tick = () => {
    for (const p of ctx.game.peds?.list || []) {
      if (!p?.pos || !p.root || hidden.has(p)) continue;
      if (Math.hypot(p.pos.x - at.x, p.pos.z - at.z) > r) continue;
      p.root.visible = false;
      hidden.add(p);
    }
  };
  ctx.game.updaters.push(tick);
  ctx.track(hidden, () => {
    const i = ctx.game.updaters.indexOf(tick);
    if (i >= 0) ctx.game.updaters.splice(i, 1);
    for (const p of hidden) if (p.root) p.root.visible = true;
    hidden.clear();
  });
  return hidden;
}

// ---------------------------------------------------------------- cars
// A car that drives a road route on its own (the courier, the Sawgrass truck): the vehicle's chase driver steers at a
// "carrot" `lead` m ahead on the road path to the goal (src/vehicles chaseDrive: about 0.8 x lead m/s, at most 34).
// Returns { update(dt), arrived, path, setLead(m), stop() }.
export function routeDriver(game, v, goal, o = {}) {
  let path = null;
  try {
    path = findRoadPath(game, v.body.translation(), goal);
  } catch (e) {
    path = null;
  }
  if (!path) path = [goal];
  else path = path.concat([goal]);
  const D = {
    path,
    i: 0,
    lead: o.lead ?? 26,
    arrived: false,
    carrot: new THREE.Vector3(),
  };
  D.update = () => {
    if (D.arrived || !v?.body) return;
    let t;
    try {
      t = v.body.translation();
    } catch (e) {
      return;
    }
    // the first path point still ahead of the car by `lead` m
    while (
      D.i < path.length - 1 &&
      Math.hypot(path[D.i].x - t.x, path[D.i].z - t.z) < D.lead
    )
      D.i++;
    const p = path[D.i];
    const dGoal = Math.hypot(goal.x - t.x, goal.z - t.z);
    if (dGoal < (o.stopR ?? 9)) {
      D.stop();
      D.arrived = true;
      return;
    }
    D.carrot.set(p.x, t.y, p.z);
    v.setChaseTarget?.(D.carrot);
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

// An AI car (traffic model with a driver) at a spot, tracked by the mission; handle `name`
export function spawnDriven(ctx, name, type, at) {
  const game = ctx.game;
  const y = game.city?.groundHeightAt?.(at.x, at.z) ?? 0;
  let v = null;
  try {
    v = game.vehicles?.spawn?.(
      type,
      new THREE.Vector3(at.x, y + 0.6, at.z),
      at.heading || 0,
      {
        ai: true,
      },
    );
  } catch (e) {
    console.warn('[story2] spawn car', e);
  }
  if (!v) return null;
  v.story2 = true;
  ctx.h[name] = v;
  ctx.track(v, () => {
    try {
      v.setChaseTarget?.(null);
      if (game.player.state?.vehicle === v) game.exitVehicle?.();
      game.vehicles?.remove?.(v, { force: true });
    } catch (e) {
      /* already gone */
    }
  });
  return v;
}

// the car's world position (or null)
export function carPos(v) {
  try {
    return v?.body?.translation?.() || null;
  } catch (e) {
    return null;
  }
}

// Put a car (and whoever is in it) at a spot at rest: dev auto-play and checkpoint restores
export function placeCar(v, at) {
  if (!v?.body) return;
  try {
    const t = v.body.translation();
    v.body.setTranslation(
      { x: at.x, y: Math.max(t.y, (at.y ?? 0) + 0.8), z: at.z },
      true,
    );
    v.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    v.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    if (at.heading !== undefined) {
      const h = at.heading / 2;
      v.body.setRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) }, true);
    }
  } catch (e) {
    console.warn('[story2] place car', e);
  }
}

// ---------------------------------------------------------------- HUD
// A status pill at the top center (an air gauge, a tail distance); null clears it. Cleared with the mission.
export function statusPill(ctx, id, html, warn = false) {
  pill(id, html, warn);
  if (!ctx.data['pill:' + id]) {
    ctx.data['pill:' + id] = true;
    ctx.track(id, () => pill(id, null));
  }
}

// the player's vehicle, if any
export function inVehicle(game) {
  const st = game.player?.state;
  return st?.inVehicle ? st.vehicle : null;
}

// Wanted level helpers (CONVENTIONS 4a): a scripted level for a mission moment, and a clean slate after it
export function setWanted(game, stars) {
  try {
    const p = game.player.position;
    game.wanted?.set?.(stars, { x: p.x, y: p.y, z: p.z });
  } catch (e) {
    console.warn('[story2] wanted', e);
  }
}

export function clearWanted(game, why = 'story') {
  try {
    game.wanted?.clear?.(why);
  } catch (e) {
    /* */
  }
}

export const wantedLevel = (game) => game.wanted?.level || 0;

// ---------------------------------------------------------------- who plays
// Play the mission as `id` ('nico' | 'mari'): an instant switch under the start's black, the character wheel locked
// while it runs (a two-character mission switches itself), opened again on the mission's cleanup. The spot the
// mission start teleported to is kept (the switch would put the player where the other one stood).
export async function playAs(ctx, id) {
  const game = ctx.game;
  const C = game.characters;
  if (!C) return;
  try {
    await C.ready?.();
  } catch (e) {
    /* the model failed: play on with whoever is loaded */
  }
  if (C.active?.id !== id) {
    const P0 = game.player.position;
    const at = { x: P0.x, y: P0.y, z: P0.z, heading: game.player.heading };
    C.locked = false;
    try {
      await C.switchTo(id, { instant: true });
    } catch (e) {
      console.warn('[story2] switch', id, e);
    }
    const P1 = game.player.position;
    if (Math.hypot(P1.x - at.x, P1.z - at.z) > 3)
      game.teleport(at.x, at.y, at.z, at.heading);
  }
  C.locked = true;
  if (!ctx.data.unlockTracked) {
    ctx.data.unlockTracked = true;
    ctx.track(C, () => {
      C.locked = false;
    });
  }
}

// Put the gun away at a mission start: the opening briefing is filmed with whatever he held (Nov 24: Nico stood
// through Rusty's briefing with his pistol out). The weapon stays in the inventory, one key draws it again.
export function holster(game) {
  if (!game?.player || game.player.weapon === 'fist') return;
  game.player.weapon = 'fist';
  game.emit?.('weaponChange', { weapon: 'fist' });
}

// Switch to the other protagonist in the middle of a mission with the sky cut (src/player/characters.v2.js)
export async function switchMid(ctx, id, opts = {}) {
  const C = ctx.game.characters;
  if (!C || C.active?.id === id) return;
  C.locked = false;
  try {
    await C.switchTo(id, opts);
  } catch (e) {
    console.warn('[story2] switch', id, e);
  }
  C.locked = true;
}

// A weapon for the player (also given on a skip)
export function giveWeapon(game, key, ammo) {
  try {
    game.weapons?.give?.(key, ammo);
  } catch (e) {
    console.warn('[story2] weapon', key, e);
  }
}

// ---------------------------------------------------------------- Vale's pier
// A talk on Vale's pier (lib/marina.js spots, the dock built by useMarina): the giver across the planks from Nico, a
// bodyguard behind him; a wide down the pier from the shore end, over Nico's shoulder onto the giver, Nico close.
// Faces stay lit at any hour: the close cameras stand on the side of the pier away from the sun.
//   pierScene(ctx, { id, who: 'vale', person, lines, extra: { name: actorDef }, props })
export function pierScene(ctx, o) {
  const m = ctx.data.marina.spots;
  const sun = ctx.game.env?.sunDir;
  const H = m.meet.heading || 0;
  const hx = Math.sin(H);
  const hz = Math.cos(H);
  const sunLx = sun ? -hz * sun.x + hx * sun.z : 1;
  const sx = sunLx < 0 ? -1 : 1;
  const face = (dirX) => (dirX > 0 ? -Math.PI / 2 : Math.PI / 2);
  const who = o.who || 'giver';
  const actors = {
    [who]: {
      person: o.person,
      at: [-sx * 1.4, 0.05, 0.3, face(sx)],
      pose: o.pose || 'idle',
    },
    ...(o.guard === false
      ? {}
      : {
          guard: {
            person: CAST.guards[0],
            at: [-sx * 1.5, 0.05, 2.6, face(sx)],
            pose: 'cross_arms',
          },
        }),
    ...(o.extra || {}),
  };
  const deckY = m.deckY + 0.05;
  return {
    id: o.id,
    frame: m.meet,
    actors,
    props: o.props,
    readyMaxMs: 9000,
    setup(cs) {
      const p = cs.at([sx * 0.2, 0.05, 0.1, face(-sx)]);
      ctx.game.teleport(p.x, deckY, p.z, p.heading ?? face(-sx) + H);
    },
    shots: o.shots || [
      {
        dur: 4.2,
        mm: 32,
        from: { pos: [-1.1, 2.1, -7.5], look: [0.2, 1.3, 1.2] },
        to: { pos: [-0.8, 1.85, -5.4], look: [0.2, 1.35, 1.2] },
        aperture: 0.9,
      },
      {
        dur: 5.5,
        mm: 50,
        from: { pos: [sx * 0.8, 1.7, -1.3], look: `actor:${who}` },
        aperture: 1.6,
      },
      {
        dur: 4.5,
        mm: 60,
        from: { pos: [-sx * 2.1, 1.6, -1.1], look: 'player' },
        aperture: 1.8,
      },
      {
        dur: 5,
        mm: 70,
        cut: 'dissolve',
        from: { pos: [sx * 0.6, 1.66, -0.6], look: `actor:${who}` },
        aperture: 2,
      },
    ],
    lines: o.lines,
    // the pier goes with the mission: the scene ends with Nico back on the sand
    end: o.end || { player: { at: { ...m.shore } } },
  };
}

// ---------------------------------------------------------------- an incoming call during free roam
// The phone rings (call card, subtitles: recorded voices play through the subtitle hook), then `onEnd`. Waits while a
// mission or cutscene runs. Used to open the story after the intro (story2.hardware).
export async function incomingCall(game, who, ids, onEnd, still = () => true) {
  const busy = () =>
    game.story?.active ||
    game.story?.cutscenes?.active ||
    game.ui?.dead ||
    game.ui?.arrested;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 600 && busy(); i++) await sleep(1000);
  if (busy() || !still()) return false;
  game.audio?.play?.('phoneRing');
  phoneCall(who);
  await sleep(1200);
  for (const id of ids) {
    const l = LINES[id];
    if (!l) continue;
    const ms = Math.max(1800, 900 + l.text.length * 48);
    subtitle(l.who, l.text, ms);
    game.emit?.('story:line', { id, who: l.who, text: l.text });
    await sleep(ms + 250);
  }
  phoneCall(null);
  onEnd?.();
  return true;
}
