// Story after the intro, 2: PAST DUE (Vale; the planned Collecting Money, STORY_START_PLAN C2). Vale wants eight
// thousand back from Walt Pruitt, who runs the bait and tackle on the highway near Nico's house. Two ways to play it:
// lean on him (he bolts down the shop row: catch him on foot, then take all of it or leave him grocery money), or
// hear him out (the Sawgrass Boys squeezed him first: three thousand now, and Walt becomes Nico's ear on the highway).
// Then the money goes to Vale on his pier.
import { defineMission } from '../runner.js';
import { loadCast, setHour, useMarina, PLACES, CAST } from './lib/intro.js';
import {
  CAST2,
  HOURS2,
  front,
  playAs,
  runner,
  pierScene,
  inVehicle,
  gated,
} from './lib/story2.js';
import { line, say, sayAll } from './lib/story2Lines.js';
import { choose } from './lib/story2Ui.js';

const ID = 'story2.pastDue';
const REWARD = { money: 900 }; // Nico's cut; set by how it went (the pass card shows it)
const CUTS = { all: 1200, leave: 600, deal: 450 };

// Walt's run (shop frame: [out to the street, right along the shop row]): off his doorstep, down the sidewalk past
// the neighbors, across a lot and on
const RUN = [
  [3.6, 3.5],
  [4.2, 20],
  [4.6, 45],
  [5.0, 75],
  [5.5, 105],
  [6.0, 140],
  [6.5, 180],
];
function runPath(game) {
  return RUN.map(([out, right]) => front(game, 'walt', out, right));
}

function waltSpot(game) {
  return front(game, 'walt', 2.6, 1.6, Math.PI * 0.75);
}

// Walt on his doorstep with a cigarette; Nico walks up
function meetScene(ctx) {
  const w = waltSpot(ctx.game);
  return {
    id: 's2.pastDue.walt',
    frame: { x: w.x, z: w.z, heading: w.heading },
    player: { at: [0, 0, 2.2, Math.PI] },
    readyMaxMs: 6000,
    shots: [
      {
        dur: 3.8,
        mm: 35,
        from: { pos: [2.6, 1.7, 5.6], look: [0, 1.4, 1] },
        to: { pos: [2.2, 1.65, 5] },
        aperture: 1.2,
      },
      {
        dur: 3.6,
        mm: 70,
        from: { pos: [0.6, 1.65, 1.4], look: 'actor:walt' },
        aperture: 2,
      },
    ],
    lines: [
      line('s2.pastDue.walt.01', 0.4, 2600),
      line('s2.pastDue.walt.02', 3.4, 2200),
    ],
  };
}

// caught: Walt doubled over against the wall, the envelope out of his apron
function caughtScene(ctx) {
  const a = ctx.h.walt?.root?.position || ctx.game.player.position;
  const h = ctx.h.walt?.root?.rotation?.y ?? 0;
  return {
    id: 's2.pastDue.caught',
    frame: { x: a.x, z: a.z, heading: h },
    player: { at: [0, 0, 1.6, Math.PI] },
    props: { cash: { prop: 'money_stack_20', at: [0.25, 1.05, 0.45, 0] } },
    readyMaxMs: 5000,
    events: [
      { at: 0, run: (cs) => ctx.h.walt?.setPose?.('idle_old'), always: true },
    ],
    shots: [
      {
        dur: 3.4,
        mm: 40,
        from: { pos: [2.4, 1.5, 2.6], look: [0, 1.2, 0.6] },
        aperture: 1.4,
      },
      {
        dur: 3.6,
        mm: 75,
        from: { pos: [-0.5, 1.55, 1.3], look: 'actor:walt' },
        aperture: 2,
      },
    ],
    lines: [
      line('s2.pastDue.caught.01', 0.3, 3000),
      line('s2.pastDue.caught.02', 3.4, 2600),
    ],
  };
}

function backScene(ctx) {
  const short = ctx.data.cut !== 'all';
  return pierScene(ctx, {
    id: 's2.pastDue.back',
    who: 'vale',
    person: CAST.vale,
    props: { cash: { prop: 'cash_pile', at: [-0.4, 0.05, 0.6, 0.4] } },
    lines: [
      line('s2.pastDue.back.01', 4.6, 1400),
      line(short ? 's2.pastDue.back.short' : 's2.pastDue.back.full', 6.4, 3200),
    ],
    shots: [
      {
        dur: 4.2,
        mm: 32,
        from: { pos: [-1.1, 2.1, -7.5], look: [0.2, 1.3, 1.2] },
        to: { pos: [-0.8, 1.85, -5.4], look: [0.2, 1.35, 1.2] },
        aperture: 0.9,
      },
      {
        dur: 5.6,
        mm: 55,
        from: { pos: [1.1, 1.7, -1.2], look: 'actor:vale' },
        aperture: 1.7,
      },
    ],
  });
}

export default defineMission({
  id: ID,
  title: 'Past Due',
  giver: 'Vale',
  requires: gated(['story2.hardware']),
  start: { marker: true, at: PLACES.marina },
  end: { at: PLACES.marina },
  rewards: { ...REWARD },
  async setup(ctx) {
    ctx.mission.rewards = { ...REWARD };
    await playAs(ctx, 'nico');
    setHour(ctx.game, HOURS2.pastDue);
    ctx.data.marina = await useMarina(ctx, false);
    await loadCast([CAST.vale, CAST.guards[0], CAST2.walt]);
  },
  steps: [
    {
      id: 'brief',
      cutscene: (ctx) =>
        pierScene(ctx, {
          id: 's2.pastDue.brief',
          who: 'vale',
          person: CAST.vale,
          lines: [
            line('s2.pastDue.brief.01', 4.4, 3000),
            line('s2.pastDue.brief.02', 7.6, 3000),
            line('s2.pastDue.brief.03', 10.8, 2900),
            line('s2.pastDue.brief.04', 13.8, 1800),
            line('s2.pastDue.brief.05', 15.8, 2600),
          ],
        }),
    },
    {
      id: 'drive',
      text: 'Go to Pruitt’s Bait & Tackle.',
      async enter(ctx) {
        // Walt himself, not a street stand-in: his model has the whole drive to load
        await loadCast([CAST2.walt], 30000);
        const w = waltSpot(ctx.game);
        ctx.spawnActor('walt', { person: CAST2.walt, at: w, pose: 'smoke' });
      },
      trigger: { reach: { at: (ctx) => front(ctx.game, 'walt', 8), r: 9 } },
      auto(ctx) {
        const p = front(ctx.game, 'walt', 8);
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        ctx.game.teleport(p.x, null, p.z, p.heading + Math.PI);
      },
    },
    {
      id: 'walt',
      text: 'Talk to Walt.',
      checkpoint: {
        at: (game) => front(game, 'walt', 7, 0, Math.PI),
        restore: (ctx) =>
          ctx.spawnActor('walt', {
            person: CAST2.walt,
            at: waltSpot(ctx.game),
            pose: 'smoke',
          }),
      },
      trigger: { interact: { at: 'walt', r: 2.6, label: 'talk to Walt' } },
    },
    { id: 'meet', cutscene: meetScene },
    {
      id: 'how',
      text: 'Get Vale’s money.',
      async enter(ctx) {
        const how = await choose(ctx, {
          title: 'Walt',
          options: [
            {
              key: 'lean',
              label: 'Lean on him',
              hint: 'All eight thousand. He might not take it well.',
            },
            {
              key: 'hear',
              label: 'Hear him out',
              hint: 'Maybe there’s a reason. Maybe it’s useful.',
            },
          ],
        });
        ctx.data.how = how || 'lean';
        if (ctx.data.how === 'hear') {
          await sayAll(ctx, [
            's2.pastDue.hear.01',
            's2.pastDue.hear.02',
            's2.pastDue.hear.03',
            's2.pastDue.hear.04',
            's2.pastDue.hear.05',
          ]);
          ctx.data.cut = 'deal';
        } else {
          await sayAll(ctx, ['s2.pastDue.lean.01', 's2.pastDue.lean.02']);
          say(ctx, 's2.pastDue.lean.03', 1400);
        }
      },
      auto(ctx) {
        ctx.story.choiceOpen?.pick('lean');
      },
    },
    {
      id: 'chase',
      text: 'Catch Walt.',
      waypoint: 'walt',
      gps: false,
      enter(ctx) {
        if (ctx.data.how !== 'lean') return;
        ctx.data.run = runner(ctx.game, ctx.h.walt, runPath(ctx.game), {
          speed: 6.2,
        });
        ctx.data.runT = 0;
      },
      onTick(ctx, dt) {
        const R = ctx.data.run;
        if (!R) return;
        ctx.data.runT += dt;
        // sixty-three years old: he fades after the first burst
        R.update(dt * Math.max(0.62, 1 - ctx.data.runT * 0.025));
        if (ctx.data.runT > 4 && !ctx.data.yelled) {
          ctx.data.yelled = true;
          say(ctx, 's2.pastDue.chase.01', 1800);
          setTimeout(() => say(ctx, 's2.pastDue.chase.02', 1400), 2000);
        }
        const near = ctx.dist('walt') < 2.4;
        if (near && inVehicle(ctx.game)) ctx.help('Get out and grab him.');
      },
      until(ctx) {
        if (ctx.data.how !== 'lean') return true;
        return ctx.dist('walt') < 1.7 && !inVehicle(ctx.game);
      },
      fail: {
        custom(ctx) {
          const R = ctx.data.run;
          if (R?.done && ctx.dist('walt') > 30) return 'Walt got away.';
          return false;
        },
      },
      exit(ctx) {
        ctx.data.run?.stop();
        ctx.help(null);
      },
      auto(ctx) {
        const a = ctx.h.walt?.root?.position;
        if (a)
          ctx.game.teleport(a.x + 1, null, a.z + 0.6, ctx.game.player.heading);
      },
    },
    {
      id: 'cut',
      async enter(ctx) {
        if (ctx.data.how === 'lean') {
          await ctx.cutscene(caughtScene(ctx));
          const c = await choose(ctx, {
            title:
              'Eight thousand in an envelope. Walt’s groceries are in there too.',
            options: [
              {
                key: 'all',
                label: 'Take all of it',
                hint: 'Vale gets his eight. Your cut is bigger.',
              },
              {
                key: 'leave',
                label: 'Leave him two',
                hint: 'Vale gets six. Walt owes you.',
              },
            ],
          });
          ctx.data.cut = c || 'all';
          if (ctx.data.cut === 'all') await sayAll(ctx, ['s2.pastDue.all.01']);
          else
            await sayAll(ctx, ['s2.pastDue.leave.01', 's2.pastDue.leave.02']);
        }
        ctx.story.state.set('story2.pastDue.cut', ctx.data.cut);
        if (ctx.data.cut !== 'all') ctx.story.state.set('walt.ally', true);
        ctx.mission.rewards = { money: CUTS[ctx.data.cut] };
        ctx.h.walt?.setPose?.('idle_old');
      },
      auto(ctx) {
        ctx.story.choiceOpen?.pick('all');
      },
    },
    {
      id: 'return',
      text: 'Take the money to Vale.',
      checkpoint: {
        at: (game) => front(game, 'walt', 6, 0, Math.PI),
        restore(ctx) {
          ctx.data.cut = ctx.story.state.get('story2.pastDue.cut', 'all');
          ctx.mission.rewards = { money: CUTS[ctx.data.cut] };
        },
      },
      trigger: { reach: { at: () => ({ ...PLACES.marina }), r: 7 } },
      auto(ctx) {
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        ctx.game.teleport(
          PLACES.marina.x,
          null,
          PLACES.marina.z,
          PLACES.marina.heading,
        );
      },
    },
    { id: 'back', cutscene: backScene },
  ],
});
