// Story after the intro, 3: DEEP WATER (Cisco; the planned Diving Job, STORY_START_PLAN C3). Cisco, paying Nico back
// for the swamp, found where a Cessna full of somebody else's money went down in 1991: right on top of an older wreck
// in Florida Bay. Boat out to the wreck, gear up, dive, bring up three cases before the tank runs dry. A fourth case
// sits in the hull: worth a thousand more, and the air it costs. Then back to the dock.
import { defineMission } from '../runner.js';
import {
  loadCast,
  setHour,
  useMarina,
  PLACES,
  CAST,
  placeBoat,
  boardBoat,
} from './lib/intro.js';
import {
  HOURS2,
  PLACES2,
  playAs,
  pierScene,
  statusPill,
  inVehicle,
  gated,
} from './lib/story2.js';
import { line, say } from './lib/story2Lines.js';

const BOAT = { color: 0xeae4d6 }; // the job's boat
const ID = 'story2.deepWater';
const AIR_S = 120; // the tank: seconds of air on the bottom
const REWARD = { money: 2000 };
const GREED = 1000; // the fourth case

// cases around the wreck (wreck frame: [right, forward]); the last one is inside the hull
const CASES = [
  [-6, 8],
  [7, 4],
  [-4, -9],
  [0.6, 1.5],
];

function wreckFrame() {
  const w = PLACES2.wreck;
  const h = w.heading;
  return {
    at: (r, f) => ({
      x: w.x + Math.sin(h) * f + Math.cos(h) * r,
      z: w.z + Math.cos(h) * f - Math.sin(h) * r,
    }),
  };
}

// the sea floor under a point (the terrain under the water)
function floorY(game, p) {
  return game.city?.groundHeightAt?.(p.x, p.z) ?? -5;
}

// the wreck and the cases on the sand
async function buildSite(ctx) {
  const game = ctx.game;
  const w = PLACES2.wreck;
  const wy = floorY(game, w);
  const ship = await ctx.spawnProp('wreck', 'shipwreck', {
    x: w.x,
    y: wy - 0.6,
    z: w.z,
    heading: w.heading,
  });
  if (ship) ship.scale.setScalar(0.9);
  const F = wreckFrame();
  ctx.data.cases = [];
  for (let i = 0; i < CASES.length; i++) {
    const p = F.at(CASES[i][0], CASES[i][1]);
    const y = floorY(game, p) + (i === 3 ? 0.5 : 0.05);
    const prop = i === 3 ? 'crate_mossy_open' : 'case_closed';
    const o = await ctx.spawnProp('case' + i, prop, {
      x: p.x,
      y,
      z: p.z,
      heading: i * 1.3,
    });
    ctx.data.cases.push({ p: { x: p.x, y, z: p.z }, got: false, obj: o });
  }
}

// a case is taken when the diver is down by it (not from the surface above)
function tryCollect(ctx, i) {
  const c = ctx.data.cases?.[i];
  if (!c || c.got) return false;
  c.got = true;
  if (c.obj) c.obj.visible = false;
  ctx.data.got = (ctx.data.got || 0) + 1;
  ctx.game.audio?.play?.('pickup');
  return true;
}

function nearCase(ctx, c) {
  const P = ctx.game.player;
  const dxz = Math.hypot(P.position.x - c.p.x, P.position.z - c.p.z);
  return dxz < 2.2 && P.position.y < c.p.y + 2.6;
}

// the tank: while his head is under, the tank breathes for him; once it is empty, his own breath goes
function airTick(ctx, dt) {
  const P = ctx.game.player;
  if (ctx.data.air === undefined) ctx.data.air = AIR_S;
  if (P.headUnderwater && ctx.data.air > 0) {
    ctx.data.air = Math.max(0, ctx.data.air - dt);
    P.breath = 100;
  }
  const a = Math.ceil(ctx.data.air);
  statusPill(
    ctx,
    's2-air',
    `AIR ${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`,
    a < 25,
  );
  if (a < 25 && !ctx.data.warned) {
    ctx.data.warned = true;
    say(ctx, 's2.deepWater.air.01');
  }
}

function caseText(ctx) {
  return `Recover the cases (${Math.min(3, ctx.data.got || 0)}/3)`;
}

export default defineMission({
  id: ID,
  title: 'Deep Water',
  giver: 'Cisco',
  requires: gated(['story2.pastDue']),
  start: {
    marker: true,
    at: { x: PLACES.marina.x - 6, z: PLACES.marina.z + 6 },
  },
  end: { at: PLACES.marina },
  rewards: { ...REWARD },
  async setup(ctx) {
    ctx.mission.rewards = { ...REWARD };
    await playAs(ctx, 'nico');
    setHour(ctx.game, HOURS2.deepWater);
    ctx.data.marina = await useMarina(ctx, false);
    await loadCast([CAST.cisco]);
    await buildSite(ctx);
  },
  steps: [
    {
      id: 'brief',
      cutscene: (ctx) =>
        pierScene(ctx, {
          id: 's2.deepWater.brief',
          who: 'cisco',
          person: CAST.cisco,
          pose: 'cross_arms',
          guard: false,
          props: {
            tank: { prop: 'dive_tank', at: [-0.6, 0.05, 1.4, 0] },
            mask: { prop: 'scuba_mask', at: [-0.3, 0.05, 1.7, 0.6] },
            fins: { prop: 'dive_fins', at: [0.3, 0.05, 1.9, 0.2] },
          },
          lines: [
            line('s2.deepWater.brief.01', 4.4, 3600),
            line('s2.deepWater.brief.02', 8.2, 2900),
            line('s2.deepWater.brief.03', 11.3, 1600),
            line('s2.deepWater.brief.04', 13.2, 2800),
            line('s2.deepWater.brief.05', 16.2, 2900),
          ],
        }),
    },
    {
      id: 'board',
      text: 'Get in Cisco’s boat.',
      enter(ctx) {
        const b = ctx.spawnBoat(
          'boat',
          'console',
          ctx.data.marina.spots.boat,
          BOAT,
        );
        if (b) b.intro2 = true; // the pier keeps its own boats (lib/marina.js clears the rest)
      },
      trigger: { enterVehicle: 'boat' },
      waypoint: 'boat',
      auto: (ctx) => boardBoat(ctx.game, ctx.h.boat),
    },
    {
      id: 'out',
      text: 'Take the boat out to the wreck.',
      gps: false,
      checkpoint: {
        at: () => PLACES.marina,
        restore(ctx) {
          const b = ctx.spawnBoat(
            'boat',
            'console',
            ctx.data.marina.spots.boat,
            BOAT,
          );
          if (b) b.intro2 = true;
          boardBoat(ctx.game, b);
        },
      },
      trigger: { reach: { at: () => PLACES2.wreck, r: 16, inVehicle: 'boat' } },
      fail: { vehicleDestroyed: 'boat' },
      auto(ctx) {
        const w = PLACES2.wreck;
        placeBoat(ctx.h.boat, { x: w.x + 6, z: w.z - 8 }, w.heading);
      },
    },
    {
      id: 'dive',
      text: 'Dive and recover the cases (0/3)',
      waypoint: (ctx) =>
        ctx.data.cases?.find((c, i) => i < 3 && !c.got)?.p || PLACES2.wreck,
      gps: false,
      enter(ctx) {
        say(ctx, 's2.deepWater.site.01');
        ctx.help('Get in the water: look down and swim, or hold C to dive.');
      },
      onTick(ctx, dt) {
        airTick(ctx, dt);
        for (let i = 0; i < 3; i++) {
          const c = ctx.data.cases[i];
          if (c.got || !nearCase(ctx, c)) continue;
          tryCollect(ctx, i);
          say(ctx, 's2.deepWater.case.0' + Math.min(3, ctx.data.got));
          ctx.objective(caseText(ctx));
        }
        if (ctx.game.player.headUnderwater) ctx.help(null);
      },
      until: (ctx) => ctx.data.cases.slice(0, 3).every((c) => c.got),
      fail: { vehicleDestroyed: 'boat' },
      auto(ctx) {
        const i = ctx.data.cases.findIndex((c, k) => k < 3 && !c.got);
        if (i < 0) return;
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        // down by the case first (the test stills show the wreck from the bottom), then take it
        const c = ctx.data.cases[i];
        ctx.game.teleport(
          c.p.x + 1.2,
          c.p.y + 1.1,
          c.p.z - 1.2,
          ctx.game.player.heading,
        );
        tryCollect(ctx, i);
        ctx.objective(caseText(ctx));
      },
    },
    {
      id: 'surface',
      text: 'Get back in the boat.',
      waypoint: 'boat',
      gps: false,
      enter(ctx) {
        ctx.help('Optional: the fourth case is inside the hull.');
      },
      onTick(ctx, dt) {
        airTick(ctx, dt);
        const c = ctx.data.cases[3];
        if (!c.got && nearCase(ctx, c)) {
          tryCollect(ctx, 3);
          ctx.data.greedy = true;
          say(ctx, 's2.deepWater.case.04');
          ctx.help(null);
        }
      },
      trigger: { enterVehicle: 'boat' },
      exit(ctx) {
        ctx.help(null);
        ctx.story.state.set('story2.deepWater.cases', ctx.data.got || 3);
        if (ctx.data.greedy)
          ctx.mission.rewards = { money: REWARD.money + GREED };
      },
      fail: { vehicleDestroyed: 'boat' },
      auto: (ctx) => boardBoat(ctx.game, ctx.h.boat),
    },
    {
      id: 'home',
      text: 'Take the boat back to the dock.',
      gps: false,
      enter(ctx) {
        say(ctx, 's2.deepWater.home.01');
      },
      trigger: {
        reach: {
          at: (ctx) => ctx.data.marina.spots.boat,
          r: 14,
          inVehicle: 'boat',
        },
      },
      fail: { vehicleDestroyed: 'boat' },
      exit(ctx) {
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
      },
      auto(ctx) {
        const b = ctx.data.marina.spots.boat;
        placeBoat(ctx.h.boat, b, b.heading);
      },
    },
    {
      id: 'dock',
      cutscene: (ctx) =>
        pierScene(ctx, {
          id: 's2.deepWater.dock',
          who: 'cisco',
          person: CAST.cisco,
          guard: false,
          props: { cases: { prop: 'case_closed', at: [-0.5, 0.05, 0.9, 0.4] } },
          lines: [line('s2.deepWater.dock.01', 4.6, 3600)],
          shots: [
            {
              dur: 4.2,
              mm: 32,
              from: { pos: [-1.1, 2.1, -7.5], look: [0.2, 1.3, 1.2] },
              to: { pos: [-0.8, 1.85, -5.4], look: [0.2, 1.35, 1.2] },
              aperture: 0.9,
            },
            {
              dur: 4.6,
              mm: 55,
              from: { pos: [1.1, 1.7, -1.2], look: 'actor:cisco' },
              aperture: 1.7,
            },
          ],
        }),
    },
  ],
});
