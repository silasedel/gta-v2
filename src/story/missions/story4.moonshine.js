// Jobs after the story: MOONSHINE RUN (Earl; a swamp job in the Everglades, on the airboat). Earl lives in the rusty
// stilt house on the south slough (src/world/everglades/camps.js 'stilt_south') and cooks in the squatter shack out on
// the island, where no road goes. Take his airboat out to the island, load the jugs, and run them to a buyer at one of
// the other glades camps (a different one each time). A game warden patrols the open slough at dusk: if he sees the
// airboat he calls it in, and the heat has to be gone before the buyer will open the door. Repeatable.
import { defineMission } from '../runner.js';
import { loadCast, setHour, placeBoat, boardBoat } from './lib/intro.js';
import {
  playAs,
  gated,
  setWanted,
  clearWanted,
  wantedLevel,
  inVehicle,
  statusPill,
} from './lib/story2.js';
import { pickVariant, line4, say4, timesDone } from './lib/story4.js';

const ID = 'story4.moonshine';
const EARL = 'p58'; // older man in a camo jacket and cap
const SEEN_R = 48; // m the warden sees an airboat in the open

// The glades camps this job uses (src/world/everglades/camps.js finds them on the map; these are the spots it found
// on the current map, used until the live sites are in). Each camp's layout is local to its bank: +z toward the
// water, the bank at z = dW, the pier at x = 4 (the camp's own airboat moored at x = 7.4).
const CAMPS = {
  stilt_south: { x: -2594.8, z: -419.8, heading: Math.PI, dW: 28 }, // Earl's stilt house
  island: { x: -2420, z: -984.6, heading: 0, dW: 8 }, // the island still, airboat only
  tarp_north: { x: -2463.4, z: -1470, heading: Math.PI, dW: 32 },
  stilt_west: { x: -2865, z: -967.2, heading: 1.1781, dW: 12 },
};

function camp(game, id) {
  const live = game?.everglades?.parts?.camps?.sites?.find((s) => s.id === id);
  return live || CAMPS[id];
}

// a point in a camp's local frame: lx to the side, lz from the yard toward the water (`fromBank`: lz counts from the
// bank instead); heading faces the water, or the bank with `toBank`
function campPoint(
  game,
  id,
  lx,
  lz,
  { fromBank = false, toBank = false } = {},
) {
  const s = camp(game, id);
  const z = fromBank ? s.dW + lz : lz;
  const c = Math.cos(s.heading);
  const sn = Math.sin(s.heading);
  return {
    x: s.x + lx * c + z * sn,
    z: s.z - lx * sn + z * c,
    heading: toBank ? s.heading + Math.PI : s.heading,
  };
}

// Earl's yard (the marker) and his airboat, out on the water past the bank, left of the camp's own
const EARL_AT = CAMPS.stilt_south;
const earlBoat = (game) =>
  campPoint(game, 'stilt_south', -6, 8, { fromBank: true });
// the island still: the yard, and where the airboat pulls up off its bank
const still = (game) => campPoint(game, 'island', 0, 0);
const islandMooring = (game) =>
  campPoint(game, 'island', -4, 9, { fromBank: true, toBank: true });
const BUYERS = [
  { name: 'the tarp camp up north', camp: 'tarp_north', pay: 1800 },
  { name: 'the stilt house on the west slough', camp: 'stilt_west', pay: 2100 },
];
// where a buyer's run ends: on the water off his bank, facing it
const buyerSpot = (game, buyer) =>
  campPoint(game, buyer.camp, -4, 8, { fromBank: true, toBank: true });
// the warden's beat: back and forth across the open slough between the island and the buyers
const BEAT = [
  { x: -2560, z: -1150 },
  { x: -2380, z: -1220 },
];

function briefScene(ctx) {
  return {
    id: 's4.moonshine.brief',
    frame: EARL_AT,
    player: { at: [-1.2, 0, 0.6, Math.PI / 2] },
    actors: {
      earl: { person: EARL, at: [1.1, 0, 0.6, -Math.PI / 2], pose: 'idle_old' },
    },
    readyMaxMs: 10000,
    shots: [
      {
        dur: 4.4,
        mm: 30,
        from: { pos: [4.5, 2.4, -5.5], look: [0, 1.3, 2] },
        to: { pos: [3.4, 2.0, -4.2] },
        aperture: 0.8,
      },
      {
        dur: 4.8,
        mm: 55,
        from: { pos: [-1.6, 1.66, -0.6], look: 'actor:earl' },
        aperture: 1.8,
      },
      {
        dur: 4.2,
        mm: 60,
        from: { pos: [1.5, 1.62, -0.5], look: 'player' },
        aperture: 1.8,
      },
    ],
    lines: [
      line4('s4.moonshine.brief.01', 0.6),
      line4('s4.moonshine.brief.02', 5.4),
    ],
  };
}

// the jugs on the island yard, a few meters up from the bank (the yard drops into deep water right at it)
function jugSpots(game) {
  return [0.4, 1.8, 3.2].map((lx, i) =>
    campPoint(game, 'island', lx, -4.5 - (i % 2) * 0.8, { fromBank: true }),
  );
}

export default defineMission({
  id: ID,
  title: 'Moonshine Run',
  giver: 'Earl',
  color: '#ffb02e',
  repeatable: true,
  repeatPays: true,
  requires: gated(['story2.deepWater']),
  start: { marker: true, at: EARL_AT },
  end: { at: EARL_AT },
  rewards: { money: 1800 },
  fail: { vehicleDestroyed: 'boat' },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, 18.2);
    clearWanted(ctx.game);
    await loadCast([EARL]);
    const { v: buyer } = pickVariant(ctx, ID, BUYERS);
    ctx.data.buyer = buyer;
    ctx.mission.rewards = {
      money: buyer.pay + Math.min(5, timesDone(ctx, ID)) * 120,
    };
    for (const [i, p] of jugSpots(ctx.game).entries())
      await ctx.spawnProp('jug' + i, 'crate_mossy', p);
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    {
      id: 'board',
      text: 'Get on Earl’s airboat.',
      enter(ctx) {
        ctx.spawnBoat('boat', 'airboat', earlBoat(ctx.game));
      },
      trigger: { enterVehicle: 'boat' },
      waypoint: 'boat',
      auto: (ctx) => boardBoat(ctx.game, ctx.h.boat),
    },
    {
      id: 'island',
      text: 'Take the airboat out to the island still.',
      gps: false,
      trigger: {
        reach: { at: (ctx) => still(ctx.game), r: 26, inVehicle: 'boat' },
      },
      auto(ctx) {
        const m = islandMooring(ctx.game);
        placeBoat(ctx.h.boat, m, m.heading);
      },
    },
    {
      id: 'load',
      text: 'Load the jugs',
      gps: false,
      trigger: {
        collect: {
          items: (ctx) => jugSpots(ctx.game),
          r: 2,
          onCollect(ctx, p) {
            for (let i = 0; i < 3; i++) {
              const o = ctx.h['jug' + i];
              if (o && Math.hypot(o.position.x - p.x, o.position.z - p.z) < 0.5)
                o.visible = false;
            }
          },
        },
      },
      auto(ctx) {
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        ctx.data.jugI = (ctx.data.jugI || 0) % 3;
        const p = jugSpots(ctx.game)[ctx.data.jugI++];
        ctx.game.teleport(p.x, null, p.z, 0);
      },
    },
    {
      id: 'back',
      text: 'Back on the airboat.',
      trigger: { enterVehicle: 'boat' },
      waypoint: 'boat',
      auto: (ctx) => boardBoat(ctx.game, ctx.h.boat),
    },
    {
      id: 'run',
      text: 'Run the jugs to the buyer.',
      gps: false,
      waypoint: (ctx) => buyerSpot(ctx.game, ctx.data.buyer),
      enter(ctx) {
        ctx.objective(`Run the jugs to ${ctx.data.buyer.name}.`);
        // the warden's airboat on his beat
        ctx.spawnBoat('warden', 'airboat', { ...BEAT[0], heading: 1.2 });
        ctx.data.beatT = 0;
      },
      onTick(ctx, dt) {
        const w = ctx.h.warden;
        if (w) {
          ctx.data.beatT += dt * 0.035;
          const k = (Math.sin(ctx.data.beatT) + 1) / 2;
          const x = BEAT[0].x + (BEAT[1].x - BEAT[0].x) * k;
          const z = BEAT[0].z + (BEAT[1].z - BEAT[0].z) * k;
          placeBoat(w, { x, z }, Math.cos(ctx.data.beatT) > 0 ? 1.2 : -1.9);
          if (!ctx.data.seen && ctx.dist('warden') < SEEN_R) {
            ctx.data.seen = true;
            say4(ctx, 's4.moonshine.warden.01');
            setWanted(ctx.game, 2);
          }
        }
        const hot = wantedLevel(ctx.game) > 0;
        statusPill(
          ctx,
          's4-hot',
          hot && ctx.dist(buyerSpot(ctx.game, ctx.data.buyer)) < 80
            ? 'Lose the warden first'
            : null,
          true,
        );
      },
      until: (ctx) =>
        ctx.dist(buyerSpot(ctx.game, ctx.data.buyer)) < 22 &&
        inVehicle(ctx.game) === ctx.h.boat &&
        wantedLevel(ctx.game) === 0,
      exit(ctx) {
        // he stays on the airboat: the buyer comes down to his bank for the jugs
        statusPill(ctx, 's4-hot', null);
        say4(ctx, 's4.moonshine.done.01');
      },
      auto(ctx) {
        clearWanted(ctx.game, 'test');
        const b = buyerSpot(ctx.game, ctx.data.buyer);
        placeBoat(ctx.h.boat, b, b.heading);
      },
    },
    { id: 'paid', trigger: { wait: 3 } },
  ],
});
