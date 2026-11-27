// Optional mission (Nov 22): ISLAND HOP. Cisco has a floatplane full of cargo on the bay side of Key Largo and three
// islands that want it before dark: Marathon, the little key off Bahia Honda, Key West. Fly each leg, land on the water,
// taxi up to the dock (a mossy pier the mission puts on the shore, a dockhand at its end) and they unload; the clock
// runs for the whole route. Cisco calls when the last crate is off.
import { defineMission } from '../runner.js';
import { loadCast, setHour, spawnPlane, playerVehicle } from './lib/intro.js';
import { playAs, clearWanted } from './lib/story2.js';
import { phoneCall } from '../ui.js';
import { loadModel } from '../../world/everglades/models.js';
import { gated5, line5, say5, sayAll5, textOnce } from './lib/story5.js';

const ID = 'story5.islandHop';
const CISCO = 'p179';
const DOCKHAND = 'p03'; // bearded fisherman in waders
const PAY = 7500;
const TIME = 540; // s for the whole route
const SEA = -0.12;

// Cisco on the bay-side shore of Key Largo; his floatplane on the water off it
const HOP_AT = { x: -1395, z: 5705, heading: -Math.PI / 2 };
const PLANE_AT = { x: -1492, z: 5700, heading: -Math.PI / 2 };

// The drops: a spot on open water off each island and the direction toward its shore (the dock is found by walking
// that way until land; tools/v2/story/story5_probe.mjs water maps, Nov 22)
const DROPS = [
  {
    name: 'Marathon',
    water: { x: -2783, z: 6440 },
    dir: { x: 0, z: 1 },
    line: 's5.hop.drop.01',
  },
  {
    name: 'the key off Bahia Honda',
    water: { x: -3250, z: 6440 },
    dir: { x: 0, z: 1 },
    line: 's5.hop.drop.02',
  },
  {
    name: 'Key West harbor',
    water: { x: -5230, z: 5690 },
    dir: { x: 1, z: 0 },
    line: 's5.hop.drop.03',
  },
];

// where the shore is from a drop's water spot (1 m steps toward land), and the dock on it
function dockFor(game, d) {
  const isWater = (x, z) => !!game.city?.isWater?.(x, z);
  let x = d.water.x;
  let z = d.water.z;
  for (let i = 0; i < 400 && isWater(x, z); i++) {
    x += d.dir.x;
    z += d.dir.z;
  }
  const out = Math.atan2(-d.dir.x, -d.dir.z); // the pier points out to the water
  const at = (k) => ({ x: x - d.dir.x * k, z: z - d.dir.z * k });
  return {
    shore: { x, z },
    // four sections (~37 m) so the dock reads from the air on the approach
    seg: [at(4.5), at(13.6), at(22.7), at(31.8)],
    end: { ...at(35.5), heading: out + Math.PI },
    plane: { ...at(50), heading: out + Math.PI },
    heading: out,
  };
}

// the pier (two mossy pier sections, as at the glades camps), a dockhand at the end, crates waiting for the cargo
async function buildDock(ctx, i) {
  const game = ctx.game;
  const dk = dockFor(game, DROPS[i]);
  ctx.data.docks[i] = dk;
  const src = await loadModel('docks/mossy_pier.glb');
  if (src) {
    for (const p of dk.seg) {
      const m = src.clone(true);
      // the model's origin is its deck (camps.js places it the same way)
      m.position.set(p.x, SEA + 0.55, p.z);
      m.rotation.y = dk.heading;
      game.scene.add(m);
      ctx.track(m, () => m.parent?.remove(m));
    }
  }
  const back = dk.seg[dk.seg.length - 1];
  await ctx.spawnProp('crate' + i, 'crate_cargo', {
    x: back.x + Math.cos(dk.heading) * 0.9,
    y: SEA + 0.55,
    z: back.z - Math.sin(dk.heading) * 0.9,
    heading: dk.heading + 0.3,
  });
  ctx.spawnActor('hand' + i, {
    person: DOCKHAND,
    at: {
      x: dk.end.x,
      y: SEA + 0.58,
      z: dk.end.z,
      heading: dk.end.heading + Math.PI,
    },
    pose: 'cross_arms',
  });
}

const speedKmh = (ctx) => Math.abs(ctx.h.plane?.speedKmh ?? 0);
const onWater = (ctx) =>
  ctx.game.player.position.y < SEA + 3 && speedKmh(ctx) < 75;

// dev auto-play: put the floatplane somewhere on the water
function placePlane(ctx, at, speed) {
  const S = ctx.h.plane?.S;
  if (!S) return;
  const h = at.heading ?? 0;
  S.pos.set(at.x, SEA + 1.2, at.z);
  S.q.setFromAxisAngle(S.pos.clone().set(0, 1, 0), h);
  S.vel.set(Math.sin(h) * speed, 0, Math.cos(h) * speed);
  S.w.set(0, 0, 0);
  S.ctl.throttle = 0.1;
}

// one drop: fly there and land, then taxi to the dock
function legSteps(i) {
  const d = DROPS[i];
  return [
    {
      id: 'fly' + i,
      text: `Fly the cargo to ${d.name} and land on the water.`,
      gps: false,
      waypoint: (ctx) => ctx.data.docks[i]?.plane || d.water,
      until: (ctx) =>
        onWater(ctx) && ctx.dist(ctx.data.docks[i]?.plane || d.water) < 260,
      fail: { timer: TIME, vehicleDestroyed: 'plane' },
      auto(ctx) {
        const p = ctx.data.docks[i].plane;
        placePlane(
          ctx,
          {
            x: p.x - Math.sin(p.heading) * 60,
            z: p.z - Math.cos(p.heading) * 60,
            heading: p.heading,
          },
          6,
        );
      },
    },
    {
      id: 'taxi' + i,
      text: 'Taxi up to the dock.',
      gps: false,
      waypoint: (ctx) => ctx.data.docks[i].plane,
      trigger: {
        reach: { at: (ctx) => ctx.data.docks[i].plane, r: 16, inVehicle: true },
      },
      fail: { timer: TIME, vehicleDestroyed: 'plane' },
      exit(ctx) {
        // the dockhand takes the crate: it goes from the plane to the pier
        say5(ctx, d.line);
        ctx.game.audio?.play?.('cash');
        ctx.data.dropped = i + 1;
      },
      auto(ctx) {
        placePlane(ctx, ctx.data.docks[i].plane, 0);
      },
    },
  ];
}

function briefScene() {
  return {
    id: 's5.hop.brief',
    frame: HOP_AT,
    player: { at: [-1.1, 0, 0.4, -Math.PI / 2] },
    actors: {
      cisco: { person: CISCO, at: [1.1, 0, 0.4, Math.PI / 2], pose: 'talk_g' },
    },
    readyMaxMs: 10000,
    shots: [
      {
        dur: 5.0,
        mm: 28,
        from: { pos: [3.2, 2.4, -5.2], look: [0, 1.2, 40] },
        to: { pos: [2.4, 2.0, -4.0] },
        aperture: 0.6,
      },
      {
        dur: 6.4,
        mm: 55,
        from: { pos: [-1.5, 1.66, -0.7], look: 'actor:cisco' },
        aperture: 1.8,
      },
      {
        dur: 4.6,
        mm: 50,
        from: { pos: [1.5, 1.62, -0.6], look: 'player' },
        aperture: 1.8,
      },
    ],
    lines: [
      line5('s5.hop.brief.01', 0.6),
      line5('s5.hop.brief.02', 6.6),
      line5('s5.hop.brief.03', 12.0),
      line5('s5.hop.brief.04', 13.6),
    ],
  };
}

export default defineMission({
  id: ID,
  title: 'Island Hop',
  giver: 'Cisco',
  color: '#ffd23a',
  repeatable: true,
  repeatPays: true,
  requires: gated5([]),
  start: {
    marker: true,
    at: (game) => {
      textOnce(game, 's5.hop.texted', 'cisco', 's5.hop.text.01');
      return HOP_AT;
    },
  },
  end: { at: HOP_AT },
  rewards: { money: PAY },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, 16.6);
    clearWanted(ctx.game);
    await loadCast([CISCO, DOCKHAND]);
    ctx.data.docks = [];
    for (let i = 0; i < DROPS.length; i++) await buildDock(ctx, i);
    await spawnPlane(ctx, 'plane', 'floatplane', PLANE_AT);
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    {
      id: 'board',
      text: 'Get in the floatplane.',
      trigger: { enterVehicle: 'plane' },
      waypoint: 'plane',
      auto: (ctx) => ctx.game.enterVehicle?.(ctx.h.plane),
    },
    ...legSteps(0),
    ...legSteps(1),
    ...legSteps(2),
    {
      id: 'call',
      async enter(ctx) {
        ctx.game.audio?.play?.('phoneRing');
        await ctx.wait(1.2);
        phoneCall('Cisco');
        ctx.track('s5-hop-call', () => phoneCall(null));
        await sayAll5(ctx, ['s5.hop.done.01']);
        phoneCall(null);
        if (playerVehicle(ctx.game)) ctx.game.audio?.play?.('cash');
      },
    },
  ],
});
