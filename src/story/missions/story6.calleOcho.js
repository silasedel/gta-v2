// Miami city missions, 3: CALLE OCHO (Manny; Little Havana to Brickell). Manny and Rafi both want the city tow
// contract, and they settle it the old way: a street race from Manny's office on Flagler to the Brickell tower. Race
// for the cash pot or for Rafi's car. Somebody calls it in: the police join the race two thirds of the way, and after
// the finish line Nico still has to lose them.
import { defineMission } from '../runner.js';
import { loadCast, setHour } from './lib/intro.js';
import {
  playAs,
  clearWanted,
  setWanted,
  wantedLevel,
  inVehicle,
  spawnDriven,
  statusPill,
} from './lib/story2.js';
import {
  carDown,
  CAST6,
  routeDriver6,
  gated6,
  front6,
  line6,
  say6,
  checkpointsAlong,
  addRep,
  autoRoute,
  autoLoseCops,
} from './lib/story6.js';

const ID = 'story6.calleOcho';
const PAY = { cash: 2500, slip: 1000 }; // a clean win, or Rafi run off the road (+ his car)
const RAFI_COLOR = 0xe2541c;

const startLine = (game) => front6(game, 'manny', 10);
const finish = (game) => front6(game, 'brickell', 10);

// the two cars side by side on the start line, pointing down the route
function grid(ctx) {
  const s = startLine(ctx.game);
  const c0 = ctx.data.cps[0];
  const h = Math.atan2(c0.x - s.x, c0.z - s.z);
  const side = (k) => ({
    x: s.x + Math.cos(h) * k,
    z: s.z - Math.sin(h) * k,
    heading: h,
  });
  return { me: side(-2.4), rafi: side(2.4), h };
}

function briefScene(ctx) {
  return {
    id: 's6.race.brief',
    frame: front6(ctx.game, 'manny', 3),
    player: { at: [0, 0, 0.2, Math.PI] },
    actors: {
      manny: {
        person: CAST6.manny,
        at: [-1.1, 0, 0.9, Math.PI / 2],
        pose: 'cross_arms',
      },
      rafi: {
        person: CAST6.rafi,
        at: [1.3, 0, 1.4, -Math.PI / 2 - 0.3],
        pose: 'talk_g',
      },
    },
    readyMaxMs: 9000,
    shots: [
      {
        dur: 4.8,
        mm: 24,
        from: { pos: [6, 1.0, 10], look: [0, 1.3, 1] },
        to: { pos: [4.5, 1.6, 7], look: [0, 1.4, 1] },
        aperture: 0.9,
      },
      {
        dur: 5.4,
        mm: 50,
        from: { pos: [-0.4, 1.6, 3.4], look: 'actor:manny' },
        aperture: 1.8,
      },
      {
        dur: 4.4,
        mm: 65,
        from: { pos: [-0.6, 1.62, 3.2], look: 'actor:rafi' },
        aperture: 1.8,
      },
      {
        dur: 3.8,
        mm: 55,
        from: { pos: [1.4, 1.6, 2.6], look: 'actor:manny' },
        aperture: 1.8,
      },
    ],
    lines: [
      line6('s6.race.brief.01', 0.6, 4800),
      line6('s6.race.brief.02', 5.6, 4200),
      line6('s6.race.brief.03', 10.2, 3200),
    ],
  };
}

export default defineMission({
  id: ID,
  title: 'Calle Ocho',
  giver: 'Manny',
  color: '#ff5fa2',
  requires: gated6(),
  start: { marker: true, at: (game) => front6(game, 'manny', 3.5, -3.4) },
  end: { at: (game) => finish(game) },
  rewards: { money: PAY.cash },
  async setup(ctx) {
    ctx.mission.rewards = { money: PAY.cash };
    await playAs(ctx, 'nico');
    setHour(ctx.game, 21.6);
    clearWanted(ctx.game);
    await loadCast([CAST6.manny, CAST6.rafi]);
    ctx.data.cps = checkpointsAlong(
      ctx.game,
      startLine(ctx.game),
      finish(ctx.game),
      180,
    );
    ctx.data.next = 0;
    ctx.data.pot = 'cash';
    ctx.data.grid = grid(ctx);
    await ctx.spawnVehicle('car', 'sports', ctx.data.grid.me, {
      color: 0x1c3f8a,
    });
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    {
      id: 'car',
      text: 'Get in your car.',
      trigger: { enterVehicle: 'car' },
      waypoint: 'car',
      auto: (ctx) => ctx.game.enterVehicle(ctx.h.car),
    },
    {
      id: 'race',
      text: 'Beat Rafi to the Brickell tower.',
      gps: false,
      waypoint: (ctx) => ctx.data.cps[ctx.data.next] || finish(ctx.game),
      enter(ctx) {
        const v = spawnDriven(ctx, 'rafi', 'sports', ctx.data.grid.rafi);
        v?.model?.setColor?.(RAFI_COLOR);
        ctx.data.r0 = v?.health ?? 1000;
        ctx.data.drive =
          v &&
          routeDriver6(ctx.game, v, finish(ctx.game), { lead: 30, stopR: 12 });
        say6(ctx, 's6.race.go.01');
        ctx.data.copsAt = Math.max(1, Math.floor(ctx.data.cps.length * 0.66));
      },
      onTick(ctx, dt) {
        // run Rafi off the road and he is out: his coupe goes to the winner (the choice is how you race)
        if (
          ctx.data.pot === 'cash' &&
          ctx.h.rafi &&
          carDown(ctx.h.rafi, ctx.data.r0)
        ) {
          ctx.data.pot = 'slip';
          ctx.mission.rewards = { money: PAY.slip };
          ctx.story.state.set('story6.calleOcho.pot', 'slip');
          ctx.data.drive?.stop();
          ctx.data.drive = null;
          ctx.game.hud?.notify?.(
            'Rafi is out. Finish and his coupe is yours.',
            3600,
          );
        }
        ctx.data.drive?.update(dt);
        const cps = ctx.data.cps;
        const c = cps[ctx.data.next];
        if (c && ctx.dist(c) < 15 && inVehicle(ctx.game)) {
          ctx.data.next++;
          ctx.game.audio?.play?.('checkpoint');
        }
        // the police join the race
        if (!ctx.data.cops && ctx.data.next >= ctx.data.copsAt) {
          ctx.data.cops = true;
          setWanted(ctx.game, 2);
          say6(ctx, 's6.race.cops.01');
        }
        // Rafi sometimes leans on Nico's car when they are side by side
        if (!ctx.data.rammed && ctx.dist('rafi') < 6) {
          ctx.data.rammed = true;
          say6(ctx, 's6.race.ram.01');
        }
        statusPill(
          ctx,
          's6-cp',
          `Checkpoint ${Math.min(ctx.data.next + 1, cps.length)}/${cps.length}`,
        );
      },
      until: (ctx) => ctx.data.next >= ctx.data.cps.length,
      fail: {
        custom: (ctx) =>
          ctx.data.drive?.arrived ? 'Rafi won the race.' : false,
        vehicleDestroyed: 'car',
      },
      exit(ctx) {
        statusPill(ctx, 's6-cp', null);
        ctx.data.drive?.stop();
        say6(ctx, 's6.race.won.01');
      },
      // dev auto-play: drive the checkpoints for real against Rafi
      auto(ctx) {
        const me = inVehicle(ctx.game);
        if (me) me.health = Math.max(me.health ?? 0, 900);
        autoRoute(ctx, 'race', () => inVehicle(ctx.game), finish(ctx.game), {
          speed: 30,
          stopR: 0,
          lead: 12,
        });
      },
    },
    {
      id: 'cops',
      text: 'Lose the cops.',
      waypoint: false,
      enter(ctx) {
        if (wantedLevel(ctx.game) < 1) setWanted(ctx.game, 2);
      },
      until: (ctx) => wantedLevel(ctx.game) === 0,
      auto(ctx) {
        autoLoseCops(ctx, startLine(ctx.game));
      },
    },
    {
      id: 'prize',
      async enter(ctx) {
        if (ctx.data.pot !== 'slip') return;
        const v = await ctx.spawnVehicle('prize', 'sports', finish(ctx.game), {
          color: RAFI_COLOR,
          keepOnPass: true,
        });
        if (v) {
          try {
            ctx.game.garage?.register?.(v, { how: 'mission' });
          } catch (e) {
            /* the garage is optional */
          }
          ctx.game.hud?.notify?.(
            'Rafi’s coupe is yours. It waits at the Brickell tower.',
            4000,
          );
        }
      },
      trigger: { wait: 2.5 },
    },
  ],
  onPass(ctx) {
    addRep(ctx, 'manny', 2);
    setTimeout(() => say6(ctx, 's6.race.done.01'), 5200);
  },
});
