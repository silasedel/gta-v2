// Jobs after the story: the stream of small money jobs (STORY_START_PLAN E4), repeatable, from three givers in Key
// Largo, a different variant every time:
//   Pearl (P, the convenience store on the highway): a delivery across Key Largo against the clock, or a repo (take a
//     car whose owner stopped paying, lose the police he calls, park it on Pearl's lot)
//   Hal (H, a slip at Vale's dock): a boat run with a cooler of fish to a buyer on the water, against the clock
//   Tito (T, the bank lot): a street race down the Overseas Highway against Tito
import { defineMission } from '../runner.js';
import {
  setHour,
  useMarina,
  PLACES,
  placeBoat,
  boardBoat,
} from './lib/intro.js';
import { buildMarina } from './lib/marina.js';
import { findRoadPath } from './lib/roads.js';
import {
  PLACES2,
  playAs,
  gated,
  setWanted,
  clearWanted,
  wantedLevel,
  inVehicle,
  placeCar,
  spawnDriven,
  routeDriver,
  carPos,
  statusPill,
} from './lib/story2.js';
import {
  pickVariant,
  storefronts,
  pickOne,
  textFrom,
  carLabel,
  say4,
  timesDone,
} from './lib/story4.js';

// ---------------------------------------------------------------- places
// Pearl's store (convenience storefront 4516 on the Overseas Highway) and her lot beside it
const PEARL = { x: -943.68, z: 5313.84, facing: 0.3938 };
function pearlAt(out, right = 0) {
  const fx = Math.sin(PEARL.facing);
  const fz = Math.cos(PEARL.facing);
  return {
    x: PEARL.x + fx * out - fz * right,
    z: PEARL.z + fz * out + fx * right,
    heading: PEARL.facing,
  };
}
const PEARL_LOT = pearlAt(9, 9);
const HAL = { x: PLACES.marina.x + 10, z: PLACES.marina.z - 6 };
// Tito waits at the bank lot on the highway
const TITO = { x: -790, z: 5094 };

const pressE = () =>
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' }));

function hot(ctx) {
  return wantedLevel(ctx.game) > 0;
}

// ---------------------------------------------------------------- Pearl: delivery or repo
const pearl = defineMission({
  id: 'story4.pearl',
  title: 'Pearl’s Errand',
  giver: 'Pearl',
  color: '#ffb02e',
  repeatable: true,
  repeatPays: true,
  requires: gated(['story2.pastDue']),
  start: { marker: true, at: pearlAt(3) },
  end: { at: pearlAt(5) },
  rewards: { money: 400 },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, 9 + Math.random() * 8);
    clearWanted(ctx.game);
    const { v: kind } = pickVariant(ctx, 'story4.pearl', [
      'delivery',
      'repo',
      'delivery',
      'repo',
    ]);
    ctx.data.kind = kind;
    const far = storefronts(ctx.game, PEARL, 350, 1400, null, 5);
    ctx.data.to = pickOne(far) || pearlAt(400);
    const bonus = Math.min(5, timesDone(ctx, 'story4.pearl')) * 40;
    if (kind === 'delivery') {
      // the box on the counter outside, a van at the curb
      await ctx.spawnProp('box', 'crate_wood_small', pearlAt(2, -1.5), {
        lift: 0,
      });
      await ctx.spawnVehicle('van', 'van', pearlAt(7, -4, Math.PI / 2), {
        color: 0xeeeeea,
      });
      ctx.data.limit = Math.round(45 + ctx.data.to.d / 9);
      ctx.mission.rewards = {
        money: 350 + Math.round(ctx.data.to.d / 4) + bonus,
      };
    } else {
      const v = await ctx.spawnVehicle(
        'repo',
        'sedan',
        { ...ctx.data.to, heading: ctx.data.to.heading + Math.PI / 2 },
        {
          color: 0x5a6470,
          keepOnPass: false,
        },
      );
      ctx.data.label = carLabel(v);
      ctx.mission.rewards = { money: 600 + bonus };
    }
  },
  steps: [
    {
      id: 'brief',
      enter(ctx) {
        say4(
          ctx,
          ctx.data.kind === 'delivery'
            ? 's4.delivery.brief.01'
            : 's4.repo.brief.01',
        );
        if (ctx.data.kind === 'repo')
          textFrom(
            ctx.game,
            'pearl',
            'Pearl',
            `Repo: gray ${ctx.data.label} on ${ctx.data.to.name}. Bring it to my lot.`,
          );
      },
      trigger: { wait: 2.5 },
    },
    // delivery: the box, then the drive
    {
      id: 'pickup',
      text: 'Pick up the box.',
      until: (ctx) => ctx.data.kind !== 'delivery' || ctx.data.gotBox,
      waypoint: () => pearlAt(2, -1.5),
      onTick(ctx) {
        if (ctx.data.kind !== 'delivery' || ctx.data.gotBox) return;
        if (ctx.dist(pearlAt(2, -1.5)) < 2.2 && !inVehicle(ctx.game)) {
          const bp = pearlAt(2, -1.5);
          ctx.help('Press [E] to pick up the box', { x: bp.x, z: bp.z });
          if (ctx.game.input?.pressed?.('KeyE') || ctx.data.autoE) {
            ctx.data.gotBox = true;
            if (ctx.h.box) ctx.h.box.visible = false;
            ctx.help(null);
            say4(ctx, 's4.delivery.pickup.01');
          }
        }
      },
      auto(ctx) {
        const p = pearlAt(2.6, -1.5);
        ctx.game.teleport(p.x, null, p.z, 0);
        ctx.data.autoE = true;
      },
    },
    {
      id: 'drive',
      text: 'Deliver the box.',
      waypoint: (ctx) => ctx.data.to,
      enter(ctx) {
        if (ctx.data.kind !== 'delivery') return;
        ctx.data.left = ctx.data.limit;
        ctx.objective(`Deliver the box to ${ctx.data.to.name}.`);
      },
      onTick(ctx, dt) {
        if (ctx.data.kind !== 'delivery') return;
        ctx.data.left -= dt;
        const s = Math.max(0, Math.ceil(ctx.data.left));
        statusPill(
          ctx,
          's4-time',
          `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`,
          s < 15,
        );
      },
      until: (ctx) => ctx.data.kind !== 'delivery' || ctx.dist(ctx.data.to) < 6,
      fail: {
        custom: (ctx) =>
          ctx.data.kind === 'delivery' && ctx.data.left <= 0
            ? 'The delivery was late.'
            : false,
      },
      exit(ctx) {
        statusPill(ctx, 's4-time', null);
        if (ctx.data.kind === 'delivery') say4(ctx, 's4.delivery.done.01');
      },
      auto(ctx) {
        const t = ctx.data.to;
        const v = inVehicle(ctx.game);
        if (v) placeCar(v, t);
        else ctx.game.teleport(t.x, null, t.z, t.heading);
      },
    },
    // repo: the car, the owner, the police, the lot
    {
      id: 'repo',
      text: 'Take the car.',
      waypoint: 'repo',
      until: (ctx) =>
        ctx.data.kind !== 'repo' || inVehicle(ctx.game) === ctx.h.repo,
      fail: { vehicleDestroyed: 'repo' },
      exit(ctx) {
        if (ctx.data.kind !== 'repo') return;
        say4(ctx, 's4.repo.owner.01');
        setWanted(ctx.game, 1);
      },
      auto(ctx) {
        if (ctx.data.kind === 'repo') ctx.game.enterVehicle(ctx.h.repo);
      },
    },
    {
      id: 'lot',
      text: 'Park it on Pearl’s lot. Lose the police first.',
      waypoint: () => PEARL_LOT,
      until: (ctx) =>
        ctx.data.kind !== 'repo' ||
        (ctx.dist(PEARL_LOT) < 7 &&
          inVehicle(ctx.game) === ctx.h.repo &&
          !hot(ctx)),
      fail: { vehicleDestroyed: 'repo' },
      onTick(ctx) {
        if (ctx.data.kind === 'repo' && hot(ctx) && ctx.dist(PEARL_LOT) < 40)
          ctx.help('Lose the police first.');
        else ctx.help(null);
      },
      exit(ctx) {
        ctx.help(null);
        if (ctx.data.kind !== 'repo') return;
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        say4(ctx, 's4.repo.done.01');
      },
      auto(ctx) {
        if (ctx.data.kind !== 'repo') return;
        clearWanted(ctx.game, 'test');
        placeCar(ctx.h.repo, PEARL_LOT);
      },
    },
    { id: 'paid', trigger: { wait: 2.5 } },
  ],
});

// ---------------------------------------------------------------- Hal: a boat run
const BUYERS = [
  {
    name: 'the fish house in Marathon',
    pier: PLACES2.marathon,
    limit: 200,
    pay: 900,
  },
  {
    name: 'a yacht anchored off the wreck',
    at: { x: PLACES2.wreck.x - 40, z: PLACES2.wreck.z + 30 },
    limit: 110,
    pay: 550,
  },
  {
    name: 'a yacht in the open bay',
    at: { x: PLACES2.patrol.x + 120, z: PLACES2.patrol.z - 60 },
    limit: 160,
    pay: 700,
  },
];

const hal = defineMission({
  id: 'story4.hal',
  title: 'Cold Cargo',
  giver: 'Hal',
  color: '#ffb02e',
  repeatable: true,
  repeatPays: true,
  requires: gated(['story2.deepWater']),
  start: { marker: true, at: HAL },
  end: { at: PLACES.marina },
  rewards: { money: 600 },
  fail: { vehicleDestroyed: 'boat' },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, 8 + Math.random() * 9);
    ctx.data.marina = await useMarina(ctx, false);
    const { v: buyer } = pickVariant(ctx, 'story4.hal', BUYERS);
    ctx.data.buyer = buyer;
    if (buyer.pier) {
      const fh = await buildMarina(ctx.game, buyer.pier);
      ctx.track(fh, () => fh.dispose());
      ctx.data.to = fh.spots.boat;
    } else {
      ctx.spawnBoat(
        'yacht',
        'cruiser',
        { ...buyer.at, heading: 1.1 },
        { keepOnPass: false },
      );
      ctx.data.to = buyer.at;
    }
    ctx.mission.rewards = {
      money: buyer.pay + Math.min(5, timesDone(ctx, 'story4.hal')) * 50,
    };
  },
  steps: [
    {
      id: 'board',
      text: 'Get in Hal’s boat.',
      enter(ctx) {
        const b = ctx.spawnBoat('boat', 'skiff', ctx.data.marina.spots.boat, {
          color: 0x3b6e8f,
        });
        if (b) b.intro2 = true; // the pier keeps its own boats
        say4(ctx, 's4.boatRun.brief.01');
      },
      trigger: { enterVehicle: 'boat' },
      waypoint: 'boat',
      auto: (ctx) => boardBoat(ctx.game, ctx.h.boat),
    },
    {
      id: 'run',
      text: 'Take the fish to the buyer.',
      gps: false,
      waypoint: (ctx) => ctx.data.to,
      enter(ctx) {
        ctx.data.left = ctx.data.buyer.limit;
        ctx.objective(`Take the fish to ${ctx.data.buyer.name}.`);
      },
      onTick(ctx, dt) {
        ctx.data.left -= dt;
        const s = Math.max(0, Math.ceil(ctx.data.left));
        statusPill(
          ctx,
          's4-time',
          `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`,
          s < 20,
        );
      },
      until: (ctx) =>
        ctx.dist(ctx.data.to) < 16 && inVehicle(ctx.game) === ctx.h.boat,
      fail: {
        custom: (ctx) => (ctx.data.left <= 0 ? 'The fish went warm.' : false),
      },
      exit(ctx) {
        statusPill(ctx, 's4-time', null);
        say4(ctx, 's4.boatRun.done.01');
      },
      auto(ctx) {
        const t = ctx.data.to;
        placeBoat(ctx.h.boat, { x: t.x + 6, z: t.z + 6 }, 0);
      },
    },
    { id: 'paid', trigger: { wait: 3 } },
  ],
});

// ---------------------------------------------------------------- Tito: the race
// Down the highway from the bank lot to the parts shop (or back): checkpoints every ~150 m on the road route
const ROUTES = [
  { name: 'south', from: TITO, to: { x: -1460, z: 5990 } },
  { name: 'north', from: { x: -1440, z: 5965 }, to: { x: -800, z: 5100 } },
];

function checkpoints(game, from, to) {
  const path = findRoadPath(game, from, to);
  if (!path) return [to];
  const out = [];
  let acc = 0;
  for (let i = 1; i < path.length; i++) {
    acc += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
    if (acc >= 150) {
      out.push({ x: path[i].x, z: path[i].z });
      acc = 0;
    }
  }
  out.push(to);
  return out;
}

const tito = defineMission({
  id: 'story4.tito',
  title: 'Highway Pot',
  giver: 'Tito',
  color: '#ffb02e',
  repeatable: true,
  repeatPays: true,
  requires: gated(['story2.wheelman']),
  start: { marker: true, at: TITO },
  end: { at: TITO },
  rewards: { money: 1200 },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, 18 + Math.random() * 3);
    clearWanted(ctx.game);
    const { v: route } = pickVariant(ctx, 'story4.tito', ROUTES);
    ctx.data.route = route;
    ctx.data.cps = checkpoints(ctx.game, route.from, route.to);
    ctx.data.next = 0;
    // the two cars side by side on the start line
    const h = Math.atan2(
      ctx.data.cps[0].x - route.from.x,
      ctx.data.cps[0].z - route.from.z,
    );
    const side = (k) => ({
      x: route.from.x + Math.cos(h) * k,
      z: route.from.z - Math.sin(h) * k,
      heading: h,
    });
    await ctx.spawnVehicle('car', 'sports', side(-2.4), { color: 0xd8d8d8 });
    ctx.data.titoAt = side(2.4);
    ctx.mission.rewards = {
      money: 1200 + Math.min(5, timesDone(ctx, 'story4.tito')) * 100,
    };
  },
  steps: [
    {
      id: 'car',
      text: 'Get in your car.',
      enter: (ctx) => say4(ctx, 's4.race.brief.01'),
      trigger: { enterVehicle: 'car' },
      waypoint: 'car',
      auto: (ctx) => ctx.game.enterVehicle(ctx.h.car),
    },
    {
      id: 'race',
      text: 'Beat Tito to the finish.',
      gps: false,
      waypoint: (ctx) => ctx.data.cps[ctx.data.next] || ctx.data.route.to,
      enter(ctx) {
        const v = spawnDriven(ctx, 'tito', 'sports', ctx.data.titoAt);
        if (v?.model?.setColor) v.model.setColor(0xe0b21c);
        ctx.data.drive =
          v &&
          routeDriver(ctx.game, v, ctx.data.route.to, { lead: 30, stopR: 12 });
      },
      onTick(ctx, dt) {
        ctx.data.drive?.update(dt);
        const cps = ctx.data.cps;
        const c = cps[ctx.data.next];
        if (c && ctx.dist(c) < 14 && inVehicle(ctx.game)) {
          ctx.data.next++;
          ctx.game.audio?.play?.('checkpoint');
        }
        statusPill(
          ctx,
          's4-cp',
          `Checkpoint ${Math.min(ctx.data.next + 1, cps.length)}/${cps.length}`,
        );
      },
      until: (ctx) => ctx.data.next >= ctx.data.cps.length,
      fail: {
        custom: (ctx) => {
          if (!ctx.data.drive?.arrived) return false;
          return 'Tito won the race.';
        },
        vehicleDestroyed: 'car',
      },
      exit(ctx) {
        statusPill(ctx, 's4-cp', null);
        say4(ctx, 's4.race.win.01');
      },
      // dev auto-play: one checkpoint per tick, ahead of Tito
      auto(ctx) {
        const c = ctx.data.cps[ctx.data.next];
        const v = inVehicle(ctx.game);
        if (c && v) placeCar(v, c);
        const t = carPos(ctx.h.tito);
        if (t && ctx.data.drive) ctx.data.drive.setLead(8);
      },
    },
    { id: 'paid', trigger: { wait: 3 } },
  ],
});

export default [pearl, hal, tito];
