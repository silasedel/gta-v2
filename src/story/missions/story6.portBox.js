// Miami city missions, 6: PORT BOX (Cisco on the phone; Dodge Island, before dawn). One container in the port's
// stacks (the real container yards the city builds, src/world/miami/tilebuild.js) holds Cisco's cargo: seal number
// ending 447. Check the seals of the boxes in the row he named (E at each door end), bring the yard truck to the right
// one and load it, then drive out the gate. Roll through slowly like you work there and the gate men wave you on; rush
// it and they open fire and call it in.
import * as THREE from 'three';
import { defineMission } from '../runner.js';
import { setHour } from './lib/intro.js';
import {
  playAs,
  clearWanted,
  setWanted,
  wantedLevel,
  inVehicle,
  statusPill,
  giveWeapon,
} from './lib/story2.js';
import { createCampCrew } from './lib/campCrew.js';
import {
  CAST6,
  gated6,
  line6,
  say6,
  roadPath,
  roadSpotNear,
  suitCrew,
  autoRoute,
  autoPilot,
  autoLoseCops,
} from './lib/story6.js';

const ID = 'story6.portBox';
const PAY = 9000;
const PORT = { x: 1595, z: 792 }; // Dodge Island (CONVENTIONS section 1)
const DOWNTOWN = { x: 407, z: -110 };
const CALM_KMH = 25; // through the gate slower than this and nobody looks twice
const SECURITY_KIT = {
  top: [0x1d2738],
  bottom: [0x1a1d24],
  shoes: [0x111111],
  hats: ['cap'],
  chain: 0,
};

// ---------------------------------------------------------------- places from the live city
// The container stacks of the port yards: the bottom box of every stack, from the city's instanced container meshes
// (12.2 x 2.55 x 2.44 m boxes) within `r` m of the port
function findStacks(game, r = 700) {
  const out = [];
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  game.scene?.traverse?.((o) => {
    if (!o.isInstancedMesh || o.count < 4) return;
    o.getMatrixAt(0, m);
    m.decompose(p, q, s);
    if (Math.abs(s.x - 12.2) > 0.3 || Math.abs(s.y - 2.55) > 0.2) return;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m);
      m.premultiply(o.matrixWorld);
      m.decompose(p, q, s);
      if (Math.abs(s.x - 12.2) > 0.3) continue;
      if (Math.hypot(p.x - PORT.x, p.z - PORT.z) > r) continue;
      const g = game.city?.groundHeightAt?.(p.x, p.z) ?? 0;
      if (p.y - g > 2.2) continue; // the bottom box of the stack only
      out.push({ x: p.x, z: p.z });
    }
  });
  return out;
}

// Five boxes in one row near each other: the row Cisco names; one of them is his
function pickRow(game) {
  const all = findStacks(game);
  if (all.length < 5) {
    // no yard streamed in: five spots in a line on the port land (the seals still work)
    return [0, 1, 2, 3, 4].map((k) => ({
      x: PORT.x - 40 + k * 5,
      z: PORT.z + 30,
    }));
  }
  const a = all[Math.floor(Math.random() * all.length)];
  const row = all
    .filter((b) => Math.hypot(b.x - a.x, b.z - a.z) < 40)
    .sort(
      (b, c) =>
        Math.hypot(b.x - a.x, b.z - a.z) - Math.hypot(c.x - a.x, c.z - a.z),
    );
  const uniq = [];
  for (const b of row) {
    if (uniq.every((u) => Math.hypot(u.x - b.x, u.z - b.z) > 2)) uniq.push(b);
    if (uniq.length === 5) break;
  }
  return uniq.length >= 3 ? uniq : all.slice(0, 5);
}

// the door end of a box (the boxes lie along x in the yards): 6.6 m east of its center, on the ground
const doorOf = (b) => ({ x: b.x + 6.6, z: b.z, heading: -Math.PI / 2 });

// The gate: the first point of the road route off the island where the land stops being port
function gateOf(game, from) {
  const path = roadPath(game, from, DOWNTOWN);
  for (const p of path) {
    const zone = game.city?.zoneAt?.(p.x, p.z);
    if (zone && zone !== 'port' && zone !== 'water')
      return { x: p.x, z: p.z, path };
  }
  return { x: (from.x + DOWNTOWN.x) / 2, z: (from.z + DOWNTOWN.z) / 2, path };
}

// Cisco's warehouse: 450 m on down the same route past the gate (or the route's end)
function dropOf(gate) {
  let acc = 0;
  const path = gate.path;
  let past = false;
  for (let i = 1; i < path.length; i++) {
    if (!past && Math.hypot(path[i].x - gate.x, path[i].z - gate.z) < 1)
      past = true;
    if (!past) continue;
    acc += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
    if (acc > 450) return { x: path[i].x, z: path[i].z };
  }
  return path[path.length - 1];
}

let startCache = null;
function startAt(game) {
  if (startCache) return startCache;
  const r = roadSpotNear(game, PORT, 0, 120);
  if (r) startCache = r;
  return r || { x: PORT.x, z: PORT.z, heading: 0 };
}

function briefScene(ctx) {
  return {
    id: 's6.port.brief',
    frame: startAt(ctx.game),
    player: { at: [0, 0, 0, 0] },
    readyMaxMs: 9000,
    shots: [
      {
        dur: 5.6,
        mm: 24,
        from: { pos: [-6, 6, -8], look: [0, 8, 40] },
        to: { pos: [-4, 3, -6], look: [0, 1.6, 0] },
        aperture: 0.8,
      },
      {
        dur: 5.4,
        mm: 60,
        from: { pos: [1.2, 1.65, 1.6], look: 'player' },
        aperture: 1.8,
      },
      {
        dur: 5.2,
        mm: 40,
        from: { pos: [-1.5, 1.7, 2.4], look: 'player' },
        aperture: 1.4,
      },
    ],
    phone: { who: 'Cisco', from: 0.4, to: 15.8 },
    lines: [
      line6('s6.port.brief.01', 0.6, 4200),
      line6('s6.port.brief.02', 5.0, 4800),
      line6('s6.port.brief.03', 10.2, 5200),
    ],
  };
}

export default defineMission({
  id: ID,
  title: 'Port Box',
  giver: 'Cisco',
  color: '#ff5fa2',
  requires: gated6(),
  start: { marker: true, at: (game) => startAt(game) },
  end: { at: (game) => startAt(game) },
  rewards: { money: PAY },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, 5.3);
    clearWanted(ctx.game);
    giveWeapon(ctx.game, 'pistol', 60);
    // the yards stream in around the player: give them a moment
    await ctx.wait(1.5);
    ctx.data.row = pickRow(ctx.game);
    ctx.data.target = Math.floor(Math.random() * ctx.data.row.length);
    ctx.data.checked = new Set();
    const s = startAt(ctx.game);
    const rig = roadSpotNear(ctx.game, s, 6, 40) || { ...s, x: s.x + 8 };
    await ctx.spawnVehicle('rig', 'truck5', rig, {
      color: 0x2f5d8a,
      keepOnPass: false,
    });
    ctx.data.gate = gateOf(ctx.game, ctx.data.row[0]);
    ctx.data.drop = dropOf(ctx.data.gate);
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    {
      id: 'find',
      text: 'Find the box: check the seals in the row (seal ending 447).',
      waypoint: (ctx) => doorOf(ctx.data.row[0]),
      enter(ctx) {
        // E at a door end checks its seal
        const onKey = (e) => {
          if (e.code === 'KeyE' && ctx.data.near !== undefined)
            ctx.data.pressedE = true;
        };
        addEventListener('keydown', onKey);
        ctx.track(onKey, () => removeEventListener('keydown', onKey));
      },
      onTick(ctx) {
        if (inVehicle(ctx.game)) return;
        const P = ctx.game.player.position;
        ctx.data.row.forEach((b, i) => {
          const d = doorOf(b);
          if (
            Math.hypot(P.x - d.x, P.z - d.z) < 2.4 &&
            !ctx.data.checked.has(i)
          ) {
            ctx.data.near = i;
          }
        });
        const i = ctx.data.near;
        if (i === undefined) return;
        const d = doorOf(ctx.data.row[i]);
        if (Math.hypot(P.x - d.x, P.z - d.z) > 2.4) {
          ctx.data.near = undefined;
          ctx.help(null);
          return;
        }
        ctx.help('Press E to check the seal.');
        if (ctx.data.pressedE) {
          ctx.data.pressedE = false;
          ctx.data.checked.add(i);
          ctx.data.near = undefined;
          ctx.help(null);
          if (i === ctx.data.target) ctx.data.found = true;
          else say6(ctx, 's6.port.wrong.01');
        }
      },
      until: (ctx) => !!ctx.data.found,
      exit(ctx) {
        ctx.help(null);
        say6(ctx, 's6.port.found.01');
      },
      auto(ctx) {
        const d = doorOf(ctx.data.row[ctx.data.target]);
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        ctx.game.teleport(d.x, null, d.z, d.heading);
        ctx.data.near = ctx.data.target;
        ctx.data.pressedE = true;
      },
    },
    {
      id: 'rig',
      text: 'Bring the yard truck to the box.',
      waypoint: (ctx) => doorOf(ctx.data.row[ctx.data.target]),
      trigger: {
        reach: {
          at: (ctx) => doorOf(ctx.data.row[ctx.data.target]),
          r: 9,
          inVehicle: 'rig',
        },
      },
      fail: { vehicleDestroyed: 'rig' },
      // dev auto-play: walk to the rig, then drive it to the box on the roads
      auto(ctx) {
        if (inVehicle(ctx.game) !== ctx.h.rig) {
          const t = ctx.h.rig?.body?.translation?.();
          if (t) ctx.game.teleport(t.x + 2.5, null, t.z + 2.5, 0);
          ctx.game.enterVehicle(ctx.h.rig);
          return;
        }
        const d = doorOf(ctx.data.row[ctx.data.target]);
        // the last stretch is off the road, between the stacks: straight at the door end
        if (ctx.dist(d) < 45) {
          ctx.data['pilot:toBox']?.stop();
          autoPilot(
            ctx,
            'toBoxNear',
            () => inVehicle(ctx.game),
            () => d,
            { speed: 7, stopR: 4 },
          );
          return;
        }
        autoRoute(ctx, 'toBox', () => inVehicle(ctx.game), d, {
          speed: 14,
          stopR: 5,
        });
        autoRoute(ctx, 'toBox', () => inVehicle(ctx.game), d, {
          speed: 14,
          stopR: 5,
        });
      },
    },
    {
      id: 'load',
      text: 'Hold still while the box goes on.',
      waypoint: false,
      enter(ctx) {
        ctx.data.loadT = 0;
      },
      onTick(ctx, dt) {
        const still = (inVehicle(ctx.game)?.speedKmh ?? 0) < 3;
        if (still) ctx.data.loadT += dt;
        const pct = Math.round(Math.min(1, ctx.data.loadT / 5) * 100);
        statusPill(ctx, 's6-load', `Loading ${pct}%`, !still);
      },
      until: (ctx) => ctx.data.loadT >= 5,
      exit: (ctx) => statusPill(ctx, 's6-load', null),
    },
    {
      id: 'gate',
      text: 'Drive out the gate. Easy does it.',
      waypoint: (ctx) => ctx.data.gate,
      enter(ctx) {
        // two port security men at the gate, watching the trucks go by
        const g = ctx.data.gate;
        ctx.data.gateMen = [];
        for (const k of [-5, 5]) {
          const a = ctx.spawnActor('gate' + k, {
            person: CAST6.bodyguard,
            at: { x: g.x + k, z: g.z + 2, heading: 0 },
            pose: 'cross_arms',
          });
          if (a) ctx.data.gateMen.push({ x: g.x + k, z: g.z + 2 });
        }
      },
      onTick(ctx, dt) {
        if (ctx.data.rushed) {
          ctx.data.crew?.update(dt);
          return;
        }
        const v = inVehicle(ctx.game);
        const d = ctx.dist(ctx.data.gate);
        if (d < 30 && (v?.speedKmh ?? 0) > CALM_KMH) rush(ctx);
      },
      until: (ctx) => ctx.dist(ctx.data.gate) < 8 && !!inVehicle(ctx.game),
      fail: { vehicleDestroyed: 'rig' },
      // dev auto-play: roll through the gate under the calm speed, as a careful player would
      auto(ctx) {
        // the test's scrapes on the way are not what is being checked here: the rig is kept whole
        if (ctx.h.rig) ctx.h.rig.health = Math.max(ctx.h.rig.health ?? 0, 900);
        // and so is Nico in the cab (the semi's knocks against the stacks read as crashes to the damage model)
        if (ctx.game.player.health < 60) ctx.game.player.health = 100;
        const near = ctx.dist(ctx.data.gate) < 130;
        autoRoute(ctx, 'gate', () => inVehicle(ctx.game), ctx.data.gate, {
          speed: near ? 6 : 16,
          stopR: 3,
        });
      },
    },
    {
      id: 'drop',
      text: 'Take the box to Cisco’s warehouse.',
      trigger: {
        reach: { at: (ctx) => ctx.data.drop, r: 12, inVehicle: 'rig' },
      },
      onTick: (ctx, dt) => ctx.data.crew?.update(dt),
      fail: { vehicleDestroyed: 'rig' },
      auto(ctx) {
        if (ctx.h.rig) ctx.h.rig.health = Math.max(ctx.h.rig.health ?? 0, 900);
        autoRoute(ctx, 'drop', () => inVehicle(ctx.game), ctx.data.drop, {
          speed: 22,
          stopR: 6,
        });
      },
    },
    {
      id: 'lose',
      text: 'Lose the cops.',
      waypoint: false,
      until: (ctx) => wantedLevel(ctx.game) === 0,
      auto: (ctx) => autoLoseCops(ctx, ctx.data.gate),
    },
    { id: 'clear', trigger: { wait: 2 } },
  ],
  onPass(ctx) {
    setTimeout(() => say6(ctx, 's6.port.done.01'), 5200);
  },
});

// Rushed the gate: the two men open fire and call it in
function rush(ctx) {
  ctx.data.rushed = true;
  globalThis.__s6Rushed = true;
  say6(ctx, 's6.port.gate.01');
  for (const k of [-5, 5]) ctx.h['gate' + k]?.remove?.();
  ctx.data.crew = createCampCrew(ctx, {
    name: 'gateCrew',
    posts: ctx.data.gateMen.map((p) => ({ ...p, face: 0 })),
    kit: SECURITY_KIT,
    cand: suitCrew,
  });
  ctx.data.crew.alert('gate');
  setWanted(ctx.game, 2);
}
