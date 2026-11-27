// Story after the intro, 7: CLEAN SWEEP (Lou; the stealth job). The customs plane that keeps flying over Vale's water
// lives at the Key West air station (src/world/airport: guards on patrol routes, sweeping cameras, a fence). Lou
// wants its patrol schedule, a binder on the ops desk by the quonset hangar. In over the fence on the mangrove side,
// or ride in on the fuel crew's van through the main gate; either way nobody sees him: one alarm and the base locks
// down (the zone's own alert = mission failed).
import { defineMission } from '../runner.js';
import { setHour } from './lib/intro.js';
import {
  HOURS2,
  PLACES2,
  playAs,
  statusPill,
  inVehicle,
  clearWanted,
  gated,
} from './lib/story2.js';
import { line, say, sayAll } from './lib/story2Lines.js';

const ID = 'story2.cleanSweep';
const PAY = 3500;

// the climb spot on the south-east fence (game.base.plan.climbSpots[2]): outside and inside
function climb(game) {
  const c = game.base?.plan?.climbSpots?.[2];
  if (!c) return { out: PLACES2.baseFence, in: { x: -4583.9, z: 5833.9 } };
  return {
    out: {
      x: c.x - c.nx * 4,
      z: c.z - c.nz * 4,
      heading: Math.atan2(c.nx, c.nz),
    },
    in: {
      x: c.x + c.nx * 3,
      z: c.z + c.nz * 3,
      heading: Math.atan2(c.nx, c.nz),
    },
  };
}

const alerted = (game) => !!game.base?.zone?.state?.alert;

// dev auto-play only: the test browser cannot sneak, so the driver is hidden from the guards
function autoHide(ctx) {
  const st = ctx.game.player.state;
  if (!st || st.hidden) return;
  st.hidden = true;
  ctx.track(st, () => {
    st.hidden = false;
  });
}

// Lou on the phone; Nico outside the fence in the dark, the base lights beyond it
function briefScene(ctx) {
  const c = climb(ctx.game);
  return {
    id: 's2.sweep.brief',
    frame: { x: c.out.x, z: c.out.z, heading: c.out.heading },
    player: { at: [0, 0, -1.5, 0] },
    readyMaxMs: 12000,
    shots: [
      {
        dur: 5.4,
        mm: 30,
        from: { pos: [-1.6, 1.5, -5.6], look: [0, 2.4, 14] },
        to: { pos: [-1.1, 1.55, -4.4], look: [0, 2.4, 14] },
        aperture: 0.6,
      },
      {
        dur: 6,
        mm: 55,
        from: { pos: [1.4, 1.65, 0.2], look: 'player' },
        aperture: 1.8,
      },
      {
        dur: 6.4,
        mm: 40,
        from: { pos: [0.6, 1.7, -2.8], look: [0, 1.6, 30] },
        aperture: 1.2,
      },
    ],
    phone: { who: 'Lou', from: 0.4, to: 17.6 },
    lines: [
      line('s2.sweep.brief.01', 0.7, 3600),
      line('s2.sweep.brief.02', 4.6, 4000),
      line('s2.sweep.brief.03', 9.0, 4000),
      line('s2.sweep.brief.04', 13.3, 4000),
    ],
  };
}

// the fuel crew's van rolls through the gate; behind the hangar Nico slips off the back
// the fuel crew's van, parked on the shoulder of the gate road
function fuelVanSpot() {
  const g = PLACES2.baseGateRoad;
  return { x: g.x + 4.5, z: g.z + 6, heading: g.heading };
}

function vanScene(ctx) {
  const d = PLACES2.baseDrop;
  return {
    id: 's2.sweep.van',
    frame: d,
    vehicles: {
      van: {
        key: 'van',
        at: { x: d.x, z: d.z, heading: d.heading },
        temp: true,
      },
    },
    player: { at: [1.6, 0, -2.6, 0] },
    readyMaxMs: 10000,
    shots: [
      {
        dur: 4,
        mm: 35,
        from: { pos: [6, 2.2, -8], look: [0, 1.2, 0] },
        aperture: 1,
      },
      {
        dur: 3.4,
        mm: 55,
        from: { pos: [3.2, 1.5, -4.2], look: 'player' },
        aperture: 1.6,
      },
    ],
    lines: [
      line('s2.sweep.crew.01', 0.4, 3000),
      line('s2.sweep.crew.02', 3.6, 3200),
    ],
  };
}

export default defineMission({
  id: ID,
  title: 'Clean Sweep',
  giver: 'Lou',
  requires: gated(['story2.insideWoman']),
  start: { marker: true, at: (game) => climb(game).out },
  end: { at: (game) => climb(game).out },
  rewards: { money: PAY },
  flags: { 'customs.schedule': true },
  fail: {
    custom: (ctx) => (alerted(ctx.game) ? 'The base went on alert.' : false),
  },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, HOURS2.cleanSweep);
    clearWanted(ctx.game);
    for (
      let i = 0;
      i < 80 && ctx.game.base && ctx.game.base.state !== 'live';
      i++
    )
      await ctx.wait(0.25);
    // the ops desk by the hangar: a crate for a desk, the binder case on it, a chair
    const d = PLACES2.baseDesk;
    await ctx.spawnProp('desk', 'crate_cargo', d);
    await ctx.spawnProp('binder', 'case_closed', d, { lift: 0.8 });
    await ctx.spawnProp('chair', 'office_chair', {
      x: d.x - 0.9,
      z: d.z + 0.3,
      heading: 1.2,
    });
    await ctx.spawnProp('cooler', 'water_cooler', {
      x: d.x + 0.4,
      z: d.z + 1.6,
      heading: d.heading,
    });
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    // No menu: the way in is where he goes. Over the fence on the dark side, or up to the fuel crew's van at the
    // gate road
    {
      id: 'way',
      text: 'Get inside: climb the fence on the dark side, or ride in with the fuel crew at the gate.',
      waypoint: (ctx) => climb(ctx.game).in,
      gps: false,
      async enter(ctx) {
        await ctx.spawnVehicle('fuel', 'van', fuelVanSpot(), {
          color: 0xe8e4da,
        });
      },
      trigger: {
        anyOf: [
          {
            key: 'fence',
            trigger: { reach: { at: (ctx) => climb(ctx.game).in, r: 3 } },
          },
          {
            key: 'van',
            trigger: {
              interact: {
                at: 'fuel',
                r: 3.5,
                label: 'ride in with the fuel crew',
              },
            },
          },
        ],
      },
      async exit(ctx) {
        ctx.data.how = ctx.data.picked === 'van' ? 'van' : 'fence';
        ctx.story.state.set('story2.cleanSweep.how', ctx.data.how);
        if (ctx.data.how === 'fence') await sayAll(ctx, ['s2.sweep.fence.01']);
      },
      // dev auto-play: over the fence (--pick van rides in with the crew)
      auto(ctx) {
        autoHide(ctx);
        const van = (window.__s2?.pick || []).includes('van');
        const p = van ? fuelVanSpot() : climb(ctx.game).in;
        ctx.game.teleport(p.x - (van ? 2.2 : 0), null, p.z, p.heading);
        if (!van) return;
        setTimeout(
          () =>
            dispatchEvent(
              new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' }),
            ),
          400,
        );
      },
    },
    {
      id: 'in',
      text: 'Get over the fence. Space at the fence to climb.',
      waypoint: (ctx) => climb(ctx.game).in,
      gps: false,
      async enter(ctx) {
        if (ctx.data.how !== 'van') return;
        ctx.objective(null);
        await ctx.cutscene(vanScene(ctx));
      },
      until(ctx) {
        if (ctx.data.how === 'van') return true;
        return ctx.dist(climb(ctx.game).in) < 3;
      },
      auto(ctx) {
        autoHide(ctx);
        const p = climb(ctx.game).in;
        ctx.game.teleport(p.x, null, p.z, p.heading);
      },
    },
    {
      id: 'desk',
      text: 'Take the patrol schedule from the ops desk.',
      gps: false,
      enter: (ctx) => say(ctx, 's2.sweep.inside.01'),
      onTick(ctx) {
        const z = ctx.game.base?.zone?.state;
        if (z)
          statusPill(
            ctx,
            's2-sus',
            z.sus > 0.05 ? 'Noticed…' : null,
            z.sus > 0.5,
          );
      },
      trigger: {
        interact: {
          at: () => PLACES2.baseDesk,
          r: 2,
          label: 'take the binder',
        },
      },
      exit(ctx) {
        if (ctx.h.binder) ctx.h.binder.visible = false;
        sayAll(ctx, ['s2.sweep.got.01', 's2.sweep.got.02']);
      },
      auto(ctx) {
        autoHide(ctx);
        const d = PLACES2.baseDesk;
        ctx.game.teleport(d.x + 1.2, null, d.z, d.heading);
        setTimeout(
          () =>
            dispatchEvent(
              new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' }),
            ),
          400,
        );
      },
    },
    {
      id: 'out',
      text: 'Get out the way you came in.',
      gps: false,
      waypoint: (ctx) =>
        ctx.data.how === 'van' ? PLACES2.baseDrop : climb(ctx.game).out,
      onTick(ctx) {
        const z = ctx.game.base?.zone?.state;
        if (z)
          statusPill(
            ctx,
            's2-sus',
            z.sus > 0.05 ? 'Noticed…' : null,
            z.sus > 0.5,
          );
      },
      until(ctx) {
        if (ctx.data.how === 'van')
          return ctx.dist(PLACES2.baseDrop) < 3 && !inVehicle(ctx.game);
        return ctx.dist(climb(ctx.game).out) < 3.5;
      },
      async exit(ctx) {
        statusPill(ctx, 's2-sus', null);
        // the van takes him back out of the gate under the black
        if (ctx.data.how === 'van') {
          const g = PLACES2.baseGateRoad;
          ctx.game.teleport(g.x, null, g.z, g.heading);
        }
      },
      auto(ctx) {
        autoHide(ctx);
        const p =
          ctx.data.how === 'van' ? PLACES2.baseDrop : climb(ctx.game).out;
        ctx.game.teleport(p.x, null, p.z, 0);
      },
    },
    {
      id: 'clear',
      enter: (ctx) => say(ctx, 's2.sweep.out.01'),
      trigger: { wait: 3 },
    },
  ],
});
