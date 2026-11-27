// Jobs after the story: THE TRACKER (Lou; one more job at the Key West air station). The base sends a Humvee up the
// highway whenever customs gets a tip. Lou wants a tracker under one: over a fence at one of the climb spots (a
// different one each time), across the base in the dark to a parked Humvee, plant it, and out the same way without
// the base going on alert (the stealth zone's own alert fails the job).
import { defineMission } from '../runner.js';
import { setHour } from './lib/intro.js';
import { playAs, gated, clearWanted, statusPill } from './lib/story2.js';
import { pickVariant, say4, line4 } from './lib/story4.js';

const ID = 'story4.tracker';
const PAY = 4000;

const alerted = (game) => !!game.base?.zone?.state?.alert;

// a climb spot of the base fence (game.base.plan.climbSpots): the outside and the inside of it
function climb(game, i) {
  const c = game.base?.plan?.climbSpots?.[i];
  if (!c)
    return {
      out: { x: -4575, z: 5831, heading: -1.25 },
      in: { x: -4584, z: 5834, heading: -1.25 },
    };
  const h = Math.atan2(c.nx, c.nz);
  return {
    out: { x: c.x - c.nx * 4, z: c.z - c.nz * 4, heading: h },
    in: { x: c.x + c.nx * 3, z: c.z + c.nz * 3, heading: h },
  };
}

// the parked Humvee nearest to that fence spot (the base's own vehicles), as a point beside its back bumper
function humvee(game, near) {
  let best = null;
  for (const h of game.base?.built?.humvees || []) {
    const p =
      h?.mesh?.position ||
      h?.position ||
      h?.root?.position ||
      h?.group?.position;
    if (!p) continue;
    const d = Math.hypot(p.x - near.x, p.z - near.z);
    if (!best || d < best.d)
      best = {
        x: p.x,
        z: p.z,
        d,
        ry: h?.mesh?.rotation?.y ?? h?.rotation?.y ?? 0,
      };
  }
  if (!best) return { x: near.x + 40, z: near.z + 40 };
  // behind it (its local -z), a step to the side
  return {
    x: best.x - Math.sin(best.ry) * 3,
    z: best.z - Math.cos(best.ry) * 3,
  };
}

// dev auto-play only: the test browser cannot sneak, so the driver is hidden from the guards
function autoHide(ctx) {
  const st = ctx.game.player.state;
  if (!st || st.hidden) return;
  st.hidden = true;
  ctx.track(st, () => {
    st.hidden = false;
  });
}

function susPill(ctx) {
  const z = ctx.game.base?.zone?.state;
  if (z)
    statusPill(ctx, 's4-sus', z.sus > 0.05 ? 'Noticed…' : null, z.sus > 0.5);
}

function briefScene(ctx) {
  const c = ctx.data.fence;
  return {
    id: 's4.tracker.brief',
    frame: c.out,
    player: { at: [0, 0, -1.5, 0] },
    readyMaxMs: 12000,
    shots: [
      {
        dur: 5,
        mm: 30,
        from: { pos: [-1.6, 1.5, -5.6], look: [0, 2.2, 14] },
        to: { pos: [-1.1, 1.55, -4.4], look: [0, 2.2, 14] },
        aperture: 0.6,
      },
      {
        dur: 5.5,
        mm: 55,
        from: { pos: [1.4, 1.65, 0.2], look: 'player' },
        aperture: 1.8,
      },
    ],
    phone: { who: 'Lou', from: 0.4, to: 10.6 },
    lines: [
      line4('s4.tracker.brief.01', 0.6, 5200),
      line4('s4.tracker.brief.02', 6.0, 4400),
    ],
  };
}

export default defineMission({
  id: ID,
  title: 'The Tracker',
  giver: 'Lou',
  color: '#ffb02e',
  repeatable: true,
  repeatPays: true,
  requires: gated(['story2.cleanSweep']),
  start: { marker: true, at: (game) => climb(game, 0).out },
  end: { at: (game) => climb(game, 0).out },
  rewards: { money: PAY },
  flags: { 'base.tracker': true },
  fail: {
    custom: (ctx) => (alerted(ctx.game) ? 'The base went on alert.' : false),
  },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, 22 + Math.random() * 2);
    clearWanted(ctx.game);
    for (
      let i = 0;
      i < 80 && ctx.game.base && ctx.game.base.state !== 'live';
      i++
    )
      await ctx.wait(0.25);
    const n = ctx.game.base?.plan?.climbSpots?.length || 1;
    const { i } = pickVariant(ctx, ID, [...Array(n).keys()]);
    ctx.data.fence = climb(ctx.game, i);
    ctx.data.target = humvee(ctx.game, ctx.data.fence.in);
    // the job starts at the fence spot of this run
    const o = ctx.data.fence.out;
    ctx.game.teleport(o.x, null, o.z, o.heading);
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    {
      id: 'in',
      text: 'Get over the fence. Space at the fence to climb.',
      gps: false,
      waypoint: (ctx) => ctx.data.fence.in,
      onTick: susPill,
      until: (ctx) => ctx.dist(ctx.data.fence.in) < 3,
      auto(ctx) {
        autoHide(ctx);
        const p = ctx.data.fence.in;
        ctx.game.teleport(p.x, null, p.z, p.heading);
      },
    },
    {
      id: 'plant',
      text: 'Plant the tracker on the Humvee.',
      gps: false,
      onTick: susPill,
      trigger: {
        interact: {
          at: (ctx) => ctx.data.target,
          r: 2.4,
          label: 'plant the tracker',
        },
      },
      exit: (ctx) => say4(ctx, 's4.tracker.done.01'),
      auto(ctx) {
        autoHide(ctx);
        const t = ctx.data.target;
        ctx.game.teleport(t.x + 0.8, null, t.z + 0.8, 0);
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
      waypoint: (ctx) => ctx.data.fence.out,
      onTick: susPill,
      until: (ctx) => ctx.dist(ctx.data.fence.out) < 3.5,
      exit: (ctx) => statusPill(ctx, 's4-sus', null),
      auto(ctx) {
        autoHide(ctx);
        const p = ctx.data.fence.out;
        ctx.game.teleport(p.x, null, p.z, 0);
      },
    },
    { id: 'clear', trigger: { wait: 2.5 } },
  ],
});
