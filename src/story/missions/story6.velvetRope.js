// Miami city missions, 1: VELVET ROPE (Jules; South Beach). Coco Reyes, the singer of the summer, is in the hotel club
// on 8th Street and the Zamora brothers' men wait on the sidewalk to take her "back to her contract". Jules wants her in
// Brickell tonight. Walk her out the front and fight through the men (then a clean drive), or pull the car around to
// the side door and slip out quietly (and shake the car that tails you). Drop her at the Brickell tower.
import { defineMission } from '../runner.js';
import { loadCast, setHour } from './lib/intro.js';
import {
  playAs,
  clearWanted,
  inVehicle,
  spawnDriven,
  placeCar,
} from './lib/story2.js';
import { createCampCrew } from './lib/campCrew.js';
import { fireAtPlayer, makeMarker, removeMarker } from '../../jobs/kit.js';
import {
  CAST6,
  gated6,
  front6,
  line6,
  say6,
  hunter,
  streetCrew,
  carDown,
  addRep,
  livePos,
} from './lib/story6.js';

const ID = 'story6.velvetRope';
const PAY = { front: 3000, side: 3500 };

// the Zamora men: dark shirts, gold chains
const ZAMORA_KIT = {
  top: [0x141414, 0x2a2238, 0x3b1d1d],
  bottom: [0x1b1b22, 0x2e2e33],
  shoes: [0x111111, 0xd8d8d8],
  hats: ['cap'],
  chain: 0.8,
};

// the sidewalk just outside the club's door (the storefront point sits a little inside the facade)
const door = (game) => front6(game, 'jules', 3.2);
const sideDoor = (game) => front6(game, 'jules', 6, 16);
const carSpot = (game) => front6(game, 'jules', 8, -6, Math.PI / 2);
const tower = (game) => front6(game, 'brickell', 7);

function briefScene(ctx) {
  return {
    id: 's6.vip.brief',
    frame: front6(ctx.game, 'jules', 3),
    player: { at: [-0.9, 0, 0.2, -Math.PI / 2] },
    actors: {
      jules: {
        person: CAST6.jules,
        at: [0.6, 0, 0.3, Math.PI / 2],
        pose: 'talk_g',
      },
      bouncer: {
        person: CAST6.bouncer,
        at: [1.6, 0, -1.6, Math.PI],
        pose: 'cross_arms',
      },
    },
    readyMaxMs: 9000,
    shots: [
      {
        dur: 5,
        mm: 24,
        from: { pos: [-6, 4.5, 9], look: [0, 3, -2] },
        to: { pos: [-4, 2.6, 6.5], look: [0, 1.5, 0] },
        aperture: 0.8,
      },
      {
        dur: 5.4,
        mm: 55,
        from: { pos: [-1.8, 1.65, 1.2], look: 'actor:jules' },
        aperture: 1.8,
      },
      {
        dur: 3.2,
        mm: 65,
        from: { pos: [1.6, 1.6, 1.0], look: 'player' },
        aperture: 1.8,
      },
      {
        dur: 3.0,
        mm: 50,
        from: { pos: [-1.6, 1.6, 1.4], look: 'actor:jules' },
        aperture: 1.6,
      },
    ],
    lines: [
      line6('s6.vip.brief.01', 0.6, 4600),
      line6('s6.vip.brief.02', 5.4, 4200),
      line6('s6.vip.brief.03', 10.0, 2000),
      line6('s6.vip.brief.04', 12.4, 2400),
    ],
  };
}

// Coco comes out of the club; on the front route the Zamora men see her
function outScene(ctx) {
  const front = ctx.data.how === 'front';
  return {
    id: 's6.vip.out',
    frame: door(ctx.game),
    player: { at: [-0.8, 0, 1.2, 0] },
    actors: {
      coco: { person: CAST6.coco, at: [0.4, 0, 0.6, 0], pose: 'idle_f' },
    },
    end: { keep: ['coco'] },
    readyMaxMs: 8000,
    shots: [
      {
        dur: 3.6,
        mm: 50,
        from: { pos: [0.6, 1.6, 4.2], look: 'actor:coco' },
        aperture: 1.6,
      },
      {
        dur: 3.4,
        mm: 65,
        from: { pos: [-0.2, 1.6, 3.4], look: 'player' },
        aperture: 1.8,
      },
      ...(front
        ? [
            {
              dur: 3.0,
              mm: 35,
              from: { pos: [-2, 1.7, -1], look: [0, 1.4, 12] },
              aperture: 1.0,
            },
          ]
        : []),
    ],
    lines: [
      line6('s6.vip.out.01', 0.4, 3000),
      line6('s6.vip.out.02', 3.8, 2000),
      ...(front ? [line6('s6.vip.goons.01', 7.2, 2200)] : []),
    ],
  };
}

// at the Brickell tower's entrance: a two-shot of Nico and Coco on the lit sidewalk, then over his shoulder onto her
function dropScene(ctx) {
  return {
    id: 's6.vip.drop',
    frame: front6(ctx.game, 'brickell', 2.6, -3.5),
    player: { at: [-0.6, 0, 0.6, -Math.PI / 2 + 0.55] },
    actors: {
      coco2: {
        person: CAST6.coco,
        at: [0.6, 0, 0.6, Math.PI / 2 - 0.55],
        pose: 'idle_f',
      },
    },
    readyMaxMs: 8000,
    shots: [
      {
        dur: 3.4,
        mm: 35,
        from: { pos: [0.9, 1.65, 3.4], look: [0, 1.45, 0.6] },
        to: { pos: [0.7, 1.62, 2.8], look: [0, 1.45, 0.6] },
        aperture: 1.4,
      },
      {
        dur: 3.8,
        mm: 55,
        from: { pos: [-1.5, 1.66, 1.3], look: 'actor:coco2' },
        aperture: 1.8,
      },
    ],
    lines: [line6('s6.vip.drop.01', 0.8, 3600)],
  };
}

// three Zamora men on the sidewalk across from the club door, facing it
function goonPosts(ctx) {
  const g = ctx.game;
  const face = door(g).heading + Math.PI;
  return [
    { ...front6(g, 'jules', 9, -2), face },
    { ...front6(g, 'jules', 10.5, 2), face },
    { ...front6(g, 'jules', 8, 5), face },
  ];
}

function hideCoco(ctx, hidden) {
  const r = ctx.h.coco?.root;
  if (r) r.visible = !hidden;
}

export default defineMission({
  id: ID,
  title: 'Velvet Rope',
  giver: 'Jules',
  color: '#ff5fa2',
  requires: gated6(),
  start: { marker: true, at: (game) => front6(game, 'jules', 4, -3.4) },
  end: { at: (game) => tower(game) },
  rewards: { money: PAY.side },
  async setup(ctx) {
    ctx.mission.rewards = { money: PAY.side };
    await playAs(ctx, 'nico');
    setHour(ctx.game, 23.2);
    clearWanted(ctx.game);
    await loadCast([CAST6.jules, CAST6.coco, CAST6.bouncer]);
    await ctx.spawnVehicle('car', 'sports', carSpot(ctx.game), {
      color: 0xf4f0ea,
    });
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    {
      // the choice is made in the world: in through the front door on foot, or the car round to the side door
      id: 'how',
      text: 'Get Coco out: in through the front door, or bring the car to the side door.',
      waypoint: (ctx) => door(ctx.game),
      ringRadius: 1.2,
      enter(ctx) {
        const ring = makeMarker(ctx.game, sideDoor(ctx.game), 0xffd25a);
        ctx.track(ring, () => removeMarker(ctx.game, ring));
        ctx.data.sideRing = ring;
      },
      until(ctx) {
        const P = ctx.game.player;
        const car = inVehicle(ctx.game) === ctx.h.car;
        if (!P.state.inVehicle && ctx.dist(door(ctx.game)) < 1.6) {
          ctx.data.how = 'front';
        } else if (car && ctx.dist(sideDoor(ctx.game)) < 7) {
          ctx.data.how = 'side';
        }
        return !!ctx.data.how;
      },
      exit(ctx) {
        removeMarker(ctx.game, ctx.data.sideRing);
        ctx.mission.rewards = { money: PAY[ctx.data.how] };
        ctx.story.state.set('story6.velvetRope.how', ctx.data.how);
        say6(
          ctx,
          ctx.data.how === 'front' ? 's6.vip.front.01' : 's6.vip.side.01',
        );
      },
      auto(ctx) {
        const d = door(ctx.game);
        ctx.game.teleport(d.x, null, d.z, d.heading);
      },
    },
    {
      id: 'out',
      async enter(ctx) {
        if (ctx.data.how !== 'front') return;
        const d = door(ctx.game);
        ctx.game.teleport(d.x, null, d.z, d.heading);
        await ctx.cutscene(outScene(ctx));
      },
    },
    {
      id: 'fight',
      text: 'Deal with the Zamora men.',
      waypoint: false,
      enter(ctx) {
        if (ctx.data.how !== 'front') return;
        ctx.data.crew = createCampCrew(ctx, {
          name: 'goons',
          posts: goonPosts(ctx),
          kit: ZAMORA_KIT,
          cand: streetCrew,
        });
        ctx.data.crew.alert('ambush');
        ctx.help('Take them down. Coco waits by the door.');
      },
      onTick(ctx, dt) {
        ctx.data.crew?.update(dt);
      },
      until: (ctx) =>
        ctx.data.how !== 'front' ||
        (ctx.data.crew && ctx.data.crew.alive().length === 0),
      exit: (ctx) => ctx.help(null),
      auto(ctx) {
        for (const p of ctx.data.crew?.alive() || []) {
          p.health = 0;
          p.dead = true;
        }
      },
    },
    {
      id: 'car',
      text: 'Get in the car.',
      trigger: (ctx) => inVehicle(ctx.game) === ctx.h.car,
      waypoint: 'car',
      fail: { vehicleDestroyed: 'car' },
      auto: (ctx) => ctx.game.enterVehicle(ctx.h.car),
    },
    {
      id: 'pickup',
      text: 'Pick up Coco.',
      async enter(ctx) {
        if (ctx.data.how === 'side') {
          const s = sideDoor(ctx.game);
          ctx.spawnActor('coco', { person: CAST6.coco, at: s, pose: 'idle_f' });
        }
      },
      trigger: {
        reach: {
          at: (ctx) =>
            ctx.data.how === 'side'
              ? sideDoor(ctx.game)
              : front6(ctx.game, 'jules', 6),
          r: 6,
          inVehicle: 'car',
        },
      },
      fail: { vehicleDestroyed: 'car' },
      exit(ctx) {
        hideCoco(ctx, true);
        ctx.game.hud?.notify?.('Coco gets in.', 2000);
      },
    },
    {
      id: 'drive',
      text: 'Take Coco to the Brickell tower.',
      checkpoint: {
        at: (game) => front6(game, 'jules', 6),
        async restore(ctx) {
          ctx.data.how = ctx.story.state.get('story6.velvetRope.how', 'side');
          ctx.mission.rewards = { money: PAY[ctx.data.how] };
          const c = await ctx.spawnVehicle('car', 'sports', carSpot(ctx.game), {
            color: 0xf4f0ea,
          });
          ctx.game.enterVehicle(c);
        },
      },
      trigger: {
        reach: { at: (ctx) => tower(ctx.game), r: 9, inVehicle: 'car' },
      },
      enter(ctx) {
        setTimeout(() => say6(ctx, 's6.vip.drive.01'), 6000);
        if (ctx.data.how !== 'side') return;
        // the Zamora car pulls out behind them a few seconds later
        ctx.data.tailT = 5;
      },
      onTick(ctx, dt) {
        if (ctx.data.tailT > 0) {
          ctx.data.tailT -= dt;
          if (ctx.data.tailT <= 0) spawnTail(ctx);
        }
        const H = ctx.data.hunt;
        if (!H) return;
        if (carDown(ctx.h.zamora, ctx.data.h0)) {
          H.stop();
          ctx.data.hunt = null;
          ctx.game.hud?.notify?.('The Zamora car is out of it.', 2400);
          return;
        }
        H.update(dt);
      },
      fail: { vehicleDestroyed: 'car' },
      auto(ctx) {
        const v = inVehicle(ctx.game);
        if (v) placeCar(v, tower(ctx.game));
      },
    },
    {
      id: 'drop',
      async enter(ctx) {
        ctx.data.hunt?.stop();
        // the car pulls up at the curb a few meters down, out of the two-shot
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        placeCar(ctx.h.car, front6(ctx.game, 'brickell', 9.5, 9, Math.PI / 2));
        await ctx.cutscene(dropScene(ctx));
      },
    },
    { id: 'out2', trigger: { wait: 2 } },
  ],
  onPass(ctx) {
    addRep(ctx, 'jules', 2);
    setTimeout(() => say6(ctx, 's6.vip.done.01'), 5200);
  },
});

// a dark sedan with two Zamora men, behind Nico's car; it rams and they shoot when close
function spawnTail(ctx) {
  const me = livePos(ctx.game, ctx.h.car);
  if (!me) return;
  const h = ctx.h.car.heading ?? 0;
  const at = {
    x: me.x - Math.sin(h) * 30,
    z: me.z - Math.cos(h) * 30,
    heading: h,
  };
  const v = spawnDriven(ctx, 'zamora', 'sedan', at);
  if (!v) return;
  v.model?.setColor?.(0x15151a);
  ctx.data.h0 = v.health ?? 1000;
  ctx.data.hunt = hunter(ctx, v, {
    fire: (from) => fireAtPlayer(ctx.game, from, 0.12, 5),
  });
  say6(ctx, 's6.vip.tail.01');
  ctx.help('Shake the Zamora car or wreck it.');
  setTimeout(() => ctx.help(null), 5000);
}
