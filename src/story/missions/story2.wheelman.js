// Story after the intro, 5: WHEELMAN (Lou; the getaway drive). Dex and Teo take an armored drop at the bank on the
// highway; Nico drives. The alarm trips early and the police come hard (three stars). Two ways out: the clean car Lou
// left behind the laundromat (swap, and they are looking for the wrong car), or lose them the hard way. Then drop the
// crew at Vale's dock without a tail.
import { defineMission } from '../runner.js';
import { loadCast, setHour, CAST, PLACES } from './lib/intro.js';
import {
  CAST2,
  HOURS2,
  front,
  playAs,
  placeCar,
  setWanted,
  clearWanted,
  wantedLevel,
  inVehicle,
  gated,
} from './lib/story2.js';
import { line, say } from './lib/story2Lines.js';

const ID = 'story2.wheelman';
const PAY = 3000;

const carSpot = (game) => front(game, 'laundromat2', 6, -2, Math.PI / 2);
const bankCurb = (game) => front(game, 'bank', 9, -3, -Math.PI / 2);
// behind the laundromat across the highway: the clean car, nose out
const swapSpot = (game) => front(game, 'laundromat', -12, 2, Math.PI);

function briefScene(ctx) {
  const c = carSpot(ctx.game);
  return {
    id: 's2.wheelman.brief',
    frame: c,
    player: { at: [-2.2, 0, 0, -Math.PI / 2] },
    actors: {
      dex: {
        person: CAST.dex,
        at: [0.2, 0, 2.6, Math.PI / 2 + 0.4],
        pose: 'cross_arms',
      },
      teo: {
        person: CAST2.teo,
        at: [1.4, 0, 1.4, Math.PI / 2 - 0.3],
        pose: 'smoke',
      },
    },
    readyMaxMs: 8000,
    shots: [
      {
        dur: 5,
        mm: 28,
        from: { pos: [7, 2.6, -6], look: [0, 1.2, 1] },
        to: { pos: [5.5, 2.1, -4.6] },
        aperture: 0.8,
      },
      {
        dur: 4.6,
        mm: 50,
        from: { pos: [-3.4, 1.7, 2.4], look: 'actor:dex' },
        aperture: 1.6,
      },
      {
        dur: 4.4,
        mm: 65,
        from: { pos: [-0.4, 1.66, 0.6], look: 'player' },
        aperture: 1.8,
      },
      {
        dur: 5.2,
        mm: 45,
        from: { pos: [-1.6, 1.62, 3.4], look: 'actor:teo' },
        aperture: 1.6,
      },
    ],
    phone: { who: 'Lou', from: 0.4, to: 18.5 },
    lines: [
      line('s2.wheelman.brief.01', 0.8, 3000),
      line('s2.wheelman.brief.02', 4.0, 3200),
      line('s2.wheelman.brief.03', 7.6, 2000),
      line('s2.wheelman.brief.04', 10.2, 4600),
    ],
  };
}

// out of the bank with the bags, into the car; the alarm bell over the street
function outScene(ctx) {
  const b = bankCurb(ctx.game);
  return {
    id: 's2.wheelman.out',
    frame: b,
    actors: {
      dex: {
        person: CAST.dex,
        at: [-3.6, 0, -1.2, -Math.PI / 2],
        pose: 'idle',
      },
      teo: {
        person: CAST2.teo,
        at: [-4.6, 0, 0.8, -Math.PI / 2],
        pose: 'idle',
      },
    },
    props: {
      bag1: { prop: 'cash_case_open', at: [-3.1, 0.0, -0.8, 0.3] },
      bag2: { prop: 'briefcase', at: [-4.1, 0.0, 1.2, 1.1] },
    },
    readyMaxMs: 6000,
    shots: [
      {
        dur: 3,
        mm: 35,
        from: { pos: [3.5, 1.3, 6.5], look: [-3.6, 1.3, -0.2] },
        handheld: 0.8,
      },
      {
        dur: 2.6,
        mm: 60,
        from: { pos: [-1.6, 1.6, -2.6], look: 'actor:dex' },
        handheld: 0.7,
      },
    ],
    lines: [
      line('s2.wheelman.out.01', 0.3, 1400),
      line('s2.wheelman.out.02', 2.2, 2200),
    ],
    events: [{ at: 0.2, run: () => ctx.game.audio?.play?.('alarm') }],
  };
}

function dropScene(ctx) {
  const v = inVehicle(ctx.game);
  const t = v?.body?.translation?.() || ctx.game.player.position;
  return {
    id: 's2.wheelman.drop',
    frame: { x: t.x, z: t.z, heading: ctx.game.player.heading },
    actors: {
      dex: { person: CAST.dex, at: [2.4, 0, -0.6, Math.PI / 2], pose: 'idle' },
      teo: {
        person: CAST2.teo,
        at: [2.6, 0, 0.9, Math.PI / 2],
        pose: 'talk_g',
      },
    },
    readyMaxMs: 6000,
    shots: [
      {
        dur: 3.6,
        mm: 45,
        from: { pos: [5.5, 1.7, 3.5], look: [1.4, 1.2, 0] },
        aperture: 1.2,
      },
      {
        dur: 3.4,
        mm: 65,
        from: { pos: [4.2, 1.65, -1.6], look: 'actor:teo' },
        aperture: 1.7,
      },
    ],
    phone: { who: 'Lou', from: 3.6, to: 7 },
    lines: [
      line('s2.wheelman.drop.01', 0.4, 3000),
      line('s2.wheelman.drop.02', 3.8, 2800),
    ],
  };
}

export default defineMission({
  id: ID,
  title: 'Wheelman',
  giver: 'Lou',
  requires: gated(['story2.tailLights']),
  start: { marker: true, at: (game) => front(game, 'laundromat2', 4) },
  end: { at: PLACES.marina },
  rewards: { money: PAY },
  fail: { vehicleDestroyed: 'car' },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, HOURS2.wheelman);
    clearWanted(ctx.game);
    await loadCast([CAST.dex, CAST2.teo]);
    await ctx.spawnVehicle('car', 'sedan', carSpot(ctx.game), {
      color: 0x23262b,
    });
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    {
      id: 'car',
      text: 'Get in the car.',
      trigger: { enterVehicle: 'car' },
      waypoint: 'car',
      auto: (ctx) => ctx.game.enterVehicle(ctx.h.car),
    },
    {
      id: 'position',
      text: 'Pull up outside the bank.',
      trigger: {
        reach: { at: (ctx) => bankCurb(ctx.game), r: 7, inVehicle: 'car' },
      },
      auto: (ctx) => placeCar(ctx.h.car, bankCurb(ctx.game)),
    },
    {
      id: 'wait',
      text: 'Wait for the crew.',
      enter: (ctx) => say(ctx, 's2.wheelman.wait.01'),
      trigger: { timer: 8 },
      fail: {
        custom: (ctx) =>
          ctx.dist(bankCurb(ctx.game)) > 40
            ? 'You left the crew behind.'
            : false,
      },
    },
    {
      id: 'out',
      cutscene: outScene,
      exit(ctx) {
        // the crew is in the car; the bank's alarm has the police on the way
        setWanted(ctx.game, 3);
        ctx.game.emit?.('crime', {
          type: 'robbery',
          position: ctx.game.player.position.clone(),
          severity: 3,
          police: true,
        });
      },
    },
    // No menu: Lou's clean car waits behind the laundromat. Taking it is the swap; shaking the stars without it
    // is losing them the hard way
    {
      id: 'how',
      async enter(ctx) {
        ctx.data.how = null;
        say(ctx, 's2.wheelman.swap.01');
        await ctx.spawnVehicle('clean', 'sedan', swapSpot(ctx.game), {
          color: 0xd9d4c7,
        });
      },
      trigger: () => true,
    },
    {
      id: 'swap',
      text: 'Lose the police, or switch to Lou’s clean car behind the laundromat.',
      waypoint: (ctx) => swapSpot(ctx.game),
      until(ctx) {
        const v = inVehicle(ctx.game);
        if (v && v === ctx.h.clean) ctx.data.how = 'swap';
        else if (wantedLevel(ctx.game) === 0) ctx.data.how = 'lose';
        if (ctx.data.how) {
          ctx.story.state.set('story2.wheelman.how', ctx.data.how);
        }
        return !!ctx.data.how;
      },
      onTick(ctx) {
        const near = ctx.dist(swapSpot(ctx.game)) < 10;
        if (near && inVehicle(ctx.game) === ctx.h.car)
          ctx.help('Get out and take the clean car.');
      },
      exit(ctx) {
        ctx.help(null);
        if (ctx.data.how !== 'swap') return;
        say(ctx, 's2.wheelman.swapped.01');
        // they are looking for the other car: down to a search, then it fades
        setWanted(ctx.game, 1);
      },
      fail: { vehicleDestroyed: [] },
      // dev auto-play: take the clean car (--pick lose clears the stars instead)
      auto(ctx) {
        if ((window.__s2?.pick || []).includes('lose')) {
          clearWanted(ctx.game, 'test');
          return;
        }
        if (!ctx.h.clean) return;
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        ctx.game.enterVehicle(ctx.h.clean);
      },
    },
    {
      id: 'lose',
      text: 'Lose the police.',
      waypoint: false,
      until: (ctx) => wantedLevel(ctx.game) === 0,
      fail: { vehicleDestroyed: [] },
      exit: (ctx) => say(ctx, 's2.wheelman.lost.01'),
      auto: (ctx) => clearWanted(ctx.game, 'test'),
    },
    {
      id: 'drop',
      text: 'Drop the crew at Vale’s dock.',
      trigger: { reach: { at: () => PLACES.marina, r: 12, inVehicle: true } },
      fail: { vehicleDestroyed: [] },
      auto(ctx) {
        const v = inVehicle(ctx.game);
        if (v) placeCar(v, { ...PLACES.marina, x: PLACES.marina.x + 4 });
      },
    },
    { id: 'end', cutscene: dropScene },
  ],
});
