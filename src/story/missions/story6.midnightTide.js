// Miami city missions, 5: MIDNIGHT TIDE (Coco; the bay side of Miami Beach, night). The Zamora brothers' party yacht
// (src/activities/yacht/yachtParty.v2.js, the Midnight Tide at the end of its private pier) and Ramon Zamora's watch
// in the forward stateroom. Get aboard the way you like: past the bouncer on the gangway (look the part, talk, pay),
// or by water to the swim ladder at the stern (swim quietly, or take the jet ski Coco left on the sand). The yacht's
// own deck security watches for gatecrashers. Take the watch, then get away by water from the security boat.
import { defineMission } from '../runner.js';
import { loadCast, setHour, placeBoat, boardBoat } from './lib/intro.js';
import { playAs, clearWanted, inVehicle } from './lib/story2.js';
import { MD } from '../../activities/yacht/partyYacht.def.js';
import { YACHT_PARTY } from '../../activities/sites.data.js';
import { CAST6, gated6, line6, say6, pressE, autoPilot } from './lib/story6.js';

const ID = 'story6.midnightTide';
const PAY = 8000;
const AWAY_M = 260; // m from the yacht that counts as away

const yacht = (game) => game.yachtParty?.state;
const built = (game) => !!yacht(game)?.built && !!yacht(game)?.toW;

// a point in the yacht's frame (x across, y up from the waterline, z forward), in world meters
function onYacht(game, x, y, z) {
  const Y = yacht(game);
  if (!built(game)) return { x: YACHT_PARTY.x, z: YACHT_PARTY.z };
  const w = Y.toW(x, y, z);
  return { x: w.x, y: w.y, z: w.z };
}

// standing on the deck (the activity's own box test, in the yacht's frame)
function onBoard(game) {
  const Y = yacht(game);
  if (!built(game) || !Y.toL || !Y.deckBox) return false;
  const l = Y.toL(game.player.position);
  const b = Y.deckBox;
  return l.x > b.x0 && l.x < b.x1 && l.z > b.z0 && l.z < b.z1 && l.y > 0.2;
}

// the shore at the foot of the pier, and the first water out from it toward the yacht (the jet ski)
const shore = () => ({ x: YACHT_PARTY.x, z: YACHT_PARTY.z, heading: 0 });
function skiSpot(game) {
  const s = shore();
  const y = onYacht(game, 0, 0, 0);
  const dx = y.x - s.x;
  const dz = y.z - s.z;
  const len = Math.hypot(dx, dz) || 1;
  for (let k = 6; k < len; k += 3) {
    const x = s.x + (dx / len) * k + (dz / len) * 12;
    const z = s.z + (dz / len) * k - (dx / len) * 12;
    if (game.city?.isWater?.(x, z)) {
      return {
        x: x + (dx / len) * 3,
        z: z + (dz / len) * 3,
        heading: Math.atan2(dx, dz),
      };
    }
  }
  return { x: s.x + (dx / len) * 20, z: s.z + (dz / len) * 20, heading: 0 };
}
const stateroom = (game) => onYacht(game, 0, MD + 0.1, 8.5);

function briefScene(ctx) {
  const s = shore();
  const y = onYacht(ctx.game, 0, 0, 0);
  const h = Math.atan2(y.x - s.x, y.z - s.z);
  return {
    id: 's6.yacht.brief',
    frame: { x: s.x, z: s.z, heading: h },
    player: { at: [-0.7, 0, 0, -Math.PI / 2 + 0.5] },
    actors: {
      coco: {
        person: CAST6.coco,
        at: [0.7, 0, 0, Math.PI / 2 - 0.5],
        pose: 'idle_f',
      },
    },
    readyMaxMs: 9000,
    shots: [
      {
        dur: 5.0,
        mm: 35,
        from: { pos: [-1.2, 1.6, -3.2], look: [0, 3, 60] },
        to: { pos: [-0.8, 1.7, -2.4], look: [0, 3, 60] },
        aperture: 1.0,
      },
      {
        dur: 5.6,
        mm: 55,
        from: { pos: [-1.3, 1.65, 1.6], look: 'actor:coco' },
        aperture: 1.8,
      },
      {
        dur: 3.0,
        mm: 60,
        from: { pos: [1.3, 1.65, 1.6], look: 'player' },
        aperture: 1.8,
      },
      {
        dur: 3.6,
        mm: 50,
        from: { pos: [-1.2, 1.65, 1.8], look: 'actor:coco' },
        aperture: 1.8,
      },
    ],
    lines: [
      line6('s6.yacht.brief.01', 0.6, 5200),
      line6('s6.yacht.brief.02', 6.0, 4000),
      line6('s6.yacht.brief.03', 10.8, 2600),
      line6('s6.yacht.brief.04', 13.6, 3200),
    ],
  };
}

export default defineMission({
  id: ID,
  title: 'Midnight Tide',
  giver: 'Coco',
  color: '#ff5fa2',
  requires: gated6(),
  start: { marker: true, at: () => shore() },
  end: { at: () => shore() },
  rewards: { money: PAY },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, 23.4);
    clearWanted(ctx.game);
    await loadCast([CAST6.coco]);
    // the yacht and its pier are built by the activity once the player is near: wait for it
    for (let i = 0; i < 80 && !built(ctx.game); i++) await ctx.wait(0.25);
    ctx.spawnBoat('ski', 'jetski', skiSpot(ctx.game));
    // the activity can move the clock when it builds (its dusk moment): night again
    setHour(ctx.game, 23.4);
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    {
      id: 'board',
      text: 'Get aboard: past the bouncer, or by water to the swim ladder at the stern.',
      waypoint: (ctx) =>
        yacht(ctx.game)?.ladder || onYacht(ctx.game, 0, 0, -11),
      until: (ctx) => onBoard(ctx.game),
      exit: (ctx) => say6(ctx, 's6.yacht.aboard.01'),
      auto(ctx) {
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        const p = onYacht(ctx.game, 0, MD + 0.3, 0);
        ctx.game.teleport(p.x, p.y, p.z, 0);
      },
    },
    {
      id: 'watch',
      text: 'Find the stateroom and take the watch. Stay away from security.',
      ringRadius: 1.0,
      trigger: {
        interact: {
          at: (ctx) => stateroom(ctx.game),
          r: 2.4,
          label: 'take the watch',
        },
      },
      exit: (ctx) => say6(ctx, 's6.yacht.got.01'),
      auto(ctx) {
        const p = stateroom(ctx.game);
        ctx.game.teleport(p.x, p.y, p.z, 0);
        setTimeout(pressE, 400);
      },
    },
    {
      id: 'escape',
      text: 'Get away by water.',
      waypoint: false,
      enter(ctx) {
        setTimeout(() => say6(ctx, 's6.yacht.alarm.01'), 2500);
        // the security tender comes round from the bow after Nico
        const b = ctx.spawnBoat('tender', 'console', {
          ...onYacht(ctx.game, 9, 0, 16),
          heading: 0,
        });
        ctx.data.tender = b;
      },
      onTick(ctx) {
        const P = ctx.game.player.position;
        try {
          ctx.data.tender?.setChaseTarget?.(P.clone());
        } catch (e) {
          /* the boat went away */
        }
      },
      until(ctx) {
        const y = onYacht(ctx.game, 0, 0, 0);
        const P = ctx.game.player.position;
        return !onBoard(ctx.game) && Math.hypot(P.x - y.x, P.z - y.z) > AWAY_M;
      },
      exit: (ctx) => ctx.data.tender?.setChaseTarget?.(null),
      auto(ctx) {
        // dev auto-play: off the swim platform onto the jet ski (brought round to the stern), then ride it out to
        // open water for real, away from the beach
        const ski = ctx.h.ski;
        if (!ski) return;
        if (!inVehicle(ctx.game)) {
          const st = onYacht(ctx.game, 4, 0, -16);
          placeBoat(ski, st, 0);
          boardBoat(ctx.game, ski);
          return;
        }
        const s = shore();
        const y = onYacht(ctx.game, 0, 0, 0);
        const dx = y.x - s.x;
        const dz = y.z - s.z;
        const len = Math.hypot(dx, dz) || 1;
        const k = AWAY_M + 80;
        const out = { x: y.x + (dx / len) * k, z: y.z + (dz / len) * k };
        autoPilot(
          ctx,
          'ski',
          () => inVehicle(ctx.game),
          () => out,
          { speed: 22, stopR: 8 },
        );
      },
    },
    { id: 'clear', trigger: { wait: 2 } },
  ],
  onPass(ctx) {
    setTimeout(() => say6(ctx, 's6.yacht.done.01'), 5200);
  },
});
