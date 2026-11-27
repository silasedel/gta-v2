// Jobs after the story: CAR THEFT ORDERS (Gus, plan section 13 side job). Gus runs a body shop on State Road 954 in
// Homestead and fills orders: he texts the car he wants (model, color, area). Find it, steal it (smash and hotwire, or
// whatever the car allows), lose any stars and deliver it to his garage. Full pay for a clean car; dents come out of
// the cut. Repeatable: a different order every time.
import { defineMission } from '../runner.js';
import { loadCast, setHour } from './lib/intro.js';
import {
  playAs,
  gated,
  setWanted,
  clearWanted,
  wantedLevel,
  inVehicle,
  placeCar,
} from './lib/story2.js';
import {
  pickVariant,
  storefronts,
  pickOne,
  textFrom,
  carLabel,
  line4,
  say4,
  timesDone,
} from './lib/story4.js';

const ID = 'story4.carOrder';
const GUS = 'p93'; // the mechanic in gray coveralls

// Gus's garage door (the body shop on State Road 954, storefront 4492) and the bay where the car goes
const GARAGE = { x: -1074.47, z: 3350.46, facing: -1.708 };
const out = (d, r = 0) => {
  const fx = Math.sin(GARAGE.facing);
  const fz = Math.cos(GARAGE.facing);
  return {
    x: GARAGE.x + fx * d - fz * r,
    z: GARAGE.z + fz * d + fx * r,
    heading: GARAGE.facing,
  };
};
const DROP = out(6, -4);

// The orders: a class of car (the fleet picks the model), a color, and the area it is parked in
const ORDERS = [
  {
    cls: 'sports',
    color: 0xb3121b,
    colorName: 'red',
    area: 'Coconut Grove',
    at: { x: -440, z: 2420 },
    base: 3200,
  },
  {
    cls: 'sedan',
    color: 0xe8e6e1,
    colorName: 'white',
    area: 'Homestead',
    at: { x: -1320, z: 3190 },
    base: 1800,
  },
  {
    cls: 'pickup',
    color: 0x1c1f24,
    colorName: 'black',
    area: 'Key Largo',
    at: { x: -1155, z: 5500 },
    base: 2200,
  },
  {
    cls: 'compact',
    color: 0x1f4fa8,
    colorName: 'blue',
    area: 'Florida City',
    at: { x: -330, z: 3520 },
    base: 1500,
  },
  {
    cls: 'van',
    color: 0xd4d0c4,
    colorName: 'cream',
    area: 'Homestead',
    at: { x: -1320, z: 3190 },
    base: 1700,
  },
];

function garageScene(ctx) {
  const g = out(2.5);
  return {
    id: 's4.carOrder.brief',
    frame: g,
    player: { at: [0, 0, 2.4, Math.PI] },
    actors: { gus: { person: GUS, at: [0.3, 0, 0, 0], pose: 'cross_arms' } },
    readyMaxMs: 8000,
    shots: [
      {
        dur: 3.6,
        mm: 32,
        from: { pos: [3.5, 2.1, 6.5], look: [0, 1.3, 1] },
        to: { pos: [2.8, 1.9, 5.6] },
        aperture: 0.9,
      },
      {
        dur: 4.6,
        mm: 60,
        from: { pos: [-0.8, 1.66, 2.0], look: 'actor:gus' },
        aperture: 1.8,
      },
    ],
    lines: [line4('s4.carOrder.brief.01', 3.8)],
  };
}

export default defineMission({
  id: ID,
  title: 'Car Order',
  giver: 'Gus',
  color: '#ffb02e',
  repeatable: true,
  repeatPays: true,
  requires: gated(['story2.tailLights']),
  start: { marker: true, at: out(4) },
  end: { at: out(5) },
  rewards: { money: 1500 },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, 12 + Math.random() * 6);
    clearWanted(ctx.game);
    await loadCast([GUS]);
    const { v: order } = pickVariant(ctx, ID, ORDERS);
    ctx.data.order = order;
    // parked at a curb in the area, 80-450 m from its middle
    const spot = pickOne(
      storefronts(ctx.game, order.at, 80, 450, null, 6.5),
    ) || {
      x: order.at.x,
      z: order.at.z,
      heading: 0,
    };
    ctx.data.spot = spot;
    const v = await ctx.spawnVehicle(
      'target',
      order.cls,
      { ...spot, heading: spot.heading + Math.PI / 2 },
      {
        color: order.color,
        keepOnPass: false,
      },
    );
    ctx.data.h0 = v?.health ?? 1000;
    ctx.data.label = carLabel(v);
    // the more orders he fills, the more Gus pays
    ctx.mission.rewards = {
      money: order.base + Math.min(5, timesDone(ctx, ID)) * 150,
    };
  },
  steps: [
    { id: 'brief', cutscene: garageScene },
    {
      id: 'order',
      enter(ctx) {
        const o = ctx.data.order;
        textFrom(
          ctx.game,
          'gus',
          'Gus',
          `Wanted: ${o.colorName} ${ctx.data.label}, parked around ${o.area}. Clean. $${ctx.mission.rewards.money}.`,
        );
      },
      trigger: { wait: 1.5 },
    },
    {
      id: 'find',
      text: 'Find the car.',
      waypoint: (ctx) => ctx.data.order.at,
      enter(ctx) {
        const o = ctx.data.order;
        ctx.objective(
          `Find the ${o.colorName} ${ctx.data.label} around ${o.area}.`,
        );
      },
      until: (ctx) => ctx.dist('target') < 70,
      fail: { vehicleDestroyed: 'target' },
      auto(ctx) {
        const s = ctx.data.spot;
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        ctx.game.teleport(s.x + 4, null, s.z + 4, 0);
      },
    },
    {
      id: 'steal',
      text: 'Steal it.',
      waypoint: 'target',
      enter(ctx) {
        ctx.objective(`Steal the ${ctx.data.label}.`);
      },
      trigger: { enterVehicle: 'target' },
      fail: { vehicleDestroyed: 'target' },
      auto: (ctx) => ctx.game.enterVehicle(ctx.h.target),
    },
    {
      id: 'deliver',
      text: 'Deliver it to Gus’s garage.',
      waypoint: () => DROP,
      onTick(ctx) {
        const near = ctx.dist(DROP) < 40;
        if (near && wantedLevel(ctx.game) > 0 && !ctx.data.warned) {
          ctx.data.warned = true;
          say4(ctx, 's4.carOrder.hot.01');
        }
        if (wantedLevel(ctx.game) === 0) ctx.data.warned = false;
      },
      until: (ctx) =>
        ctx.dist(DROP) < 7 &&
        inVehicle(ctx.game) === ctx.h.target &&
        wantedLevel(ctx.game) === 0,
      fail: { vehicleDestroyed: 'target' },
      exit(ctx) {
        // the cut: full for a clean car, down to 40 % for a wreck
        const v = ctx.h.target;
        const k = Math.max(
          0,
          Math.min(1, (v?.health ?? 1000) / (ctx.data.h0 || 1000)),
        );
        const pay = Math.round(ctx.mission.rewards.money * (0.4 + 0.6 * k));
        ctx.data.clean = k > 0.92;
        ctx.mission.rewards = { money: pay };
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        say4(
          ctx,
          ctx.data.clean ? 's4.carOrder.drop.01' : 's4.carOrder.dented.01',
        );
      },
      // dev auto-play: a theft gets reported; lose it, then park in the bay
      auto(ctx) {
        if (!ctx.data.autoHot) {
          ctx.data.autoHot = true;
          setWanted(ctx.game, 1);
          return;
        }
        clearWanted(ctx.game, 'test');
        placeCar(ctx.h.target, DROP);
      },
    },
    { id: 'paid', trigger: { wait: 3 } },
  ],
});
