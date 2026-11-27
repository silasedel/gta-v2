// Story after the intro, 1: HARDWARE (Lou; the planned Weapon Purchase, STORY_START_PLAN C1). Lou calls: the Sawgrass
// Boys want to know who hit their camp. Nico drives to Ironpine Guns & Range (a real V2 gun shop interior), deals with
// Boone at the counter (drop Lou's name for a discount, haggle, or pay the sticker), buys from a short list, and on
// the way out the Sawgrass Boys roll up. Fight them off, or get away.
import { defineMission } from '../runner.js';
import { house, loadCast, setHour } from './lib/intro.js';
import {
  CAST2,
  HOURS2,
  front,
  liveStore,
  hidePedsNear,
  playAs,
  giveWeapon,
  inVehicle,
  incomingCall,
  gated,
} from './lib/story2.js';
import { line, sayAll } from './lib/story2Lines.js';
import { choose, gunCounter } from './lib/story2Ui.js';
import { createCampCrew } from './lib/campCrew.js';

const ID = 'story2.hardware';
const GET_AWAY_M = 220; // m from the shop door: he got away from the ambush

// The story after the intro opens with a call: a little after intro2.home, Lou rings (once per save) and the L blip
// waits at the carport. Hooked the first time the marker system asks where this mission starts (that happens only
// once the mission is available, i.e. the intro is done).
let hooked = false;
function startSpot(game) {
  if (!hooked) {
    hooked = true;
    openingCall(game);
  }
  return house(game, 'carport');
}

function openingCall(game) {
  const S = game.story?.state;
  if (!S || S.has('story2.called') || S.isDone(ID)) return;
  setTimeout(() => {
    if (S.has('story2.called') || S.isDone(ID)) return;
    // no call once he has started (or finished) the job some other way
    const still = () =>
      !S.has('story2.called') && !S.isDone(ID) && !game.story?.active;
    if (!still()) return;
    const ring = ['s2.hardware.ring.01', 's2.hardware.ring.02'];
    const done = () => {
      S.set('story2.called', true);
      game.hud?.notify?.(
        'New job: Hardware. Lou is the L on your map, by your truck.',
        6000,
      );
    };
    incomingCall(game, 'Lou', ring, done, still);
  }, 18000);
}

// Ironpine's counter (store-local meters of the gun shop type: Boone's post behind the glass, the customer's spot
// in front of it). Positions resolve on the live store, so they follow its variant.
const POST = [1.7, -1.91];
const CUSTOMER = [1.7, 0.63];

const STOCK = [
  {
    key: 'heavypistol',
    label: 'Heavy pistol',
    hint: 'Stops what it hits. 72 rounds.',
    price: 1100,
    ammo: 72,
  },
  {
    key: 'shotgun',
    label: 'Pump shotgun',
    hint: 'Close work. 40 shells.',
    price: 1450,
    ammo: 40,
  },
  {
    key: 'microsmg',
    label: 'Micro SMG',
    hint: 'Small, loud, fast. 150 rounds.',
    price: 1900,
    ammo: 150,
  },
  {
    key: 'carbine',
    label: 'Carbine rifle',
    hint: 'Reach. 180 rounds.',
    price: 2900,
    ammo: 180,
  },
];

// the shop's own counter menu (src/world/interiors/shopMenu.js) closes on Escape: shut it if it opened
function closeShopMenu(game) {
  for (let i = 0; i < 3 && game.ui?.shopOpen; i++) {
    dispatchEvent(
      new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }),
    );
  }
}

// Traffic cars parked or stopped around a spot go (an ambulance stood in front of the ambush shots)
function clearTraffic(game, at, r) {
  for (const v of (game.vehicles?.list || []).slice()) {
    if (!v.ai || v.playerDriven || v.story2) continue;
    let t = null;
    try {
      t = v.body.translation();
    } catch (e) {
      continue;
    }
    if (Math.hypot(t.x - at.x, t.z - at.z) < r)
      game.vehicles.remove(v, { force: true });
  }
}

// world points of the counter on the live store
function counter(ctx) {
  const s = liveStore(ctx.game, 'ironpine');
  if (!s?.toWorld) return null;
  const post = s.toWorld(POST[0], POST[1]);
  const cust = s.toWorld(CUSTOMER[0], CUSTOMER[1]);
  return {
    post: { x: post.x, y: post.y, z: post.z, heading: s.facing },
    cust: { x: cust.x, y: cust.y, z: cust.z, heading: s.facing + Math.PI },
    facing: s.facing,
  };
}

// Lou's call in the yard: a wide of the house in the early afternoon, then close on Nico with the phone
function callScene(ctx) {
  const yard = house(ctx.game, 'spawnYard');
  const h = yard.heading || 0;
  return {
    id: 's2.hardware.call',
    frame: { x: yard.x, z: yard.z, heading: h },
    player: { at: [0, 0, 0, 0] },
    shots: [
      {
        dur: 5,
        mm: 28,
        from: { pos: [9, 4.2, 10], look: [0, 1.4, 0] },
        to: { pos: [7, 3.2, 8], look: [0, 1.5, 0] },
        ease: 'inOut',
        aperture: 0.6,
      },
      {
        dur: 6.5,
        mm: 60,
        from: { pos: [0.7, 1.7, 1.7], look: 'player' },
        aperture: 1.8,
      },
      {
        dur: 5,
        mm: 85,
        cut: 'dissolve',
        from: { pos: [-0.5, 1.68, 1.8], look: 'player' },
        aperture: 2,
      },
    ],
    phone: { who: 'Lou', from: 0.6, to: 16.2 },
    lines: [
      line('s2.hardware.call.01', 0.9, 3600),
      line('s2.hardware.call.02', 4.7, 1600),
      line('s2.hardware.call.03', 6.5, 3400),
      line('s2.hardware.call.04', 10.1, 2800),
      line('s2.hardware.call.05', 13.1, 3000),
    ],
  };
}

// at the counter: over Nico's shoulder at Boone behind the glass, then Boone close
function counterScene(ctx) {
  const c = ctx.data.counter;
  return {
    id: 's2.hardware.counter',
    frame: { x: c.post.x, z: c.post.z, heading: c.facing },
    player: { at: { ...c.cust } },
    readyMaxMs: 6000,
    shots: [
      // from behind the counter, over Boone's shoulder onto Nico at the glass
      {
        dur: 4.2,
        mm: 40,
        from: { pos: [0.75, 1.78, -0.7], look: 'player' },
        to: { pos: [0.65, 1.75, -0.55] },
        aperture: 1.6,
      },
      // Boone close, from Nico's side of the glass
      {
        dur: 4.4,
        mm: 70,
        from: { pos: [-0.5, 1.62, 1.15], look: 'actor:boone' },
        aperture: 2,
      },
      // Nico close, from beside Boone
      {
        dur: 3.2,
        mm: 60,
        from: { pos: [-0.45, 1.66, 0.3], look: 'player' },
        aperture: 2,
      },
    ],
    lines: [
      line('s2.hardware.boone.01', 0.6, 2200),
      line('s2.hardware.boone.02', 3.1, 2200),
      line('s2.hardware.boone.03', 5.6, 3600),
    ],
  };
}

// The Sawgrass truck across the street, three of them out of it; a wide from the shop door, the one who points, Nico
function ambushScene(ctx) {
  const door = front(ctx.game, 'ironpine', 1.2);
  return {
    id: 's2.hardware.ambush',
    frame: door,
    player: { at: [0, 0, 0.4, 0] },
    actors: {
      lead: {
        person: CAST2.sawgrass[0],
        at: [-1.5, 0, 10.5, Math.PI],
        pose: 'talk_g',
      },
    },
    readyMaxMs: 6000,
    shots: [
      {
        dur: 3.6,
        mm: 32,
        from: { pos: [1.6, 1.6, -1.6], look: [-1, 1.2, 11] },
        to: { pos: [1.4, 1.6, -1.1] },
        aperture: 0.8,
      },
      {
        dur: 3,
        mm: 75,
        from: { pos: [-1.8, 1.65, 7.4], look: 'actor:lead' },
        aperture: 1.8,
      },
      {
        dur: 2.6,
        mm: 60,
        from: { pos: [-0.4, 1.66, 2.6], look: 'player' },
        aperture: 1.6,
      },
    ],
    lines: [
      line('s2.hardware.ambush.01', 0.5, 2000),
      line('s2.hardware.ambush.02', 3.7, 2400),
      line('s2.hardware.ambush.03', 6.8, 1600),
    ],
  };
}

// the crew's posts by their truck across the street (world points)
function crewPosts(ctx) {
  const g = ctx.game;
  const at = (out, right) => front(g, 'ironpine', out, right);
  const face = front(g, 'ironpine', 0).heading + Math.PI;
  return [
    { ...at(10.5, 1.5), face },
    { ...at(12, -1.5), face },
    { ...at(11, 4), face },
  ];
}

export default defineMission({
  id: ID,
  title: 'Hardware',
  giver: 'Lou',
  requires: gated(['intro.done']),
  start: { marker: true, at: startSpot },
  end: { at: (game) => front(game, 'ironpine', 6) },
  rewards: { money: 1000 },
  flags: { 'sawgrass.hunting': true },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, HOURS2.hardware);
    await loadCast([CAST2.boone, CAST2.sawgrass[0]]);
  },
  steps: [
    { id: 'call', cutscene: callScene },
    {
      id: 'drive',
      text: 'Drive to Ironpine Guns.',
      trigger: { reach: { at: (ctx) => front(ctx.game, 'ironpine', 7), r: 9 } },
      auto(ctx) {
        const p = front(ctx.game, 'ironpine', 7);
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        ctx.game.teleport(p.x, null, p.z, p.heading + Math.PI);
      },
    },
    {
      id: 'inside',
      text: 'Go inside and talk to Boone.',
      checkpoint: { at: (game) => front(game, 'ironpine', 5, 0, Math.PI) },
      async enter(ctx) {
        // Boone himself, not a stand-in: he has had the whole drive to load
        await loadCast([CAST2.boone], 30000);
        // the shop builds once he is near; Boone takes the counter man's post
        for (let i = 0; i < 60 && !counter(ctx); i++) await ctx.wait(0.25);
        const c = counter(ctx);
        if (!c) {
          console.warn('[story2] Ironpine is not built');
          return;
        }
        ctx.data.counter = c;
        hidePedsNear(ctx, c.post, 2.0);
        // the customers along the counter would stand in Boone's close-ups
        hidePedsNear(ctx, c.cust, 2.6);
        ctx.spawnActor('boone', {
          person: CAST2.boone,
          at: c.post,
          pose: 'idle',
        });
      },
      // walk up to the counter and Boone starts talking (no E: E at the register opens the shop's own counter)
      until(ctx) {
        const c = ctx.data.counter;
        if (!c) return false;
        return ctx.dist(c.cust) < 1.5 && !inVehicle(ctx.game);
      },
      waypoint: (ctx) =>
        ctx.data.counter?.cust || front(ctx.game, 'ironpine', 0),
      exit(ctx) {
        closeShopMenu(ctx.game);
      },
      auto(ctx) {
        const c = ctx.data.counter;
        if (!c) return;
        ctx.game.teleport(c.cust.x, c.cust.y, c.cust.z, c.cust.heading);
      },
    },
    { id: 'counter', cutscene: counterScene },
    {
      id: 'deal',
      text: 'Make a deal with Boone.',
      async enter(ctx) {
        const how = await choose(ctx, {
          title: 'How do you pay?',
          options: [
            {
              key: 'lou',
              label: '“Lou sent me.”',
              hint: '20% off. Lou will want the favor back.',
            },
            {
              key: 'haggle',
              label: 'Haggle',
              hint: '10% off, and Boone remembers your face.',
            },
            {
              key: 'full',
              label: 'Pay the sticker',
              hint: 'Full price. Nobody owes anybody.',
            },
          ],
        });
        ctx.data.deal = how || 'full';
        const discount = { lou: 0.2, haggle: 0.1, full: 0 }[ctx.data.deal];
        if (ctx.data.deal === 'lou')
          await sayAll(ctx, ['s2.hardware.lou.01', 's2.hardware.lou.02']);
        if (ctx.data.deal === 'haggle')
          await sayAll(ctx, ['s2.hardware.haggle.01', 's2.hardware.haggle.02']);
        if (ctx.data.deal === 'full')
          await sayAll(ctx, ['s2.hardware.full.01']);
        ctx.data.bought = await gunCounter(ctx, {
          title: 'What are you taking?',
          stock: STOCK,
          discount,
        });
        ctx.story.state.set('story2.hardware.deal', ctx.data.deal);
        if (ctx.data.bought?.length) {
          ctx.story.state.set(
            'story2.hardware.bought',
            ctx.data.bought.join(','),
          );
          await sayAll(ctx, ['s2.hardware.bought.01']);
        }
      },
      // dev auto-play: answer the cards (the first option, then the first gun, then Done)
      auto(ctx) {
        const open = ctx.story.choiceOpen;
        if (!open) return;
        if (open.rows.some((r) => r.key === 'lou')) open.pick('lou');
        else if (!ctx.data.autoBought) {
          ctx.data.autoBought = true;
          ctx.game.wallet?.earn?.(2000, {
            category: 'test',
            memo: 'auto-play',
          });
          open.pick('shotgun');
        } else open.pick('done');
      },
    },
    {
      id: 'leave',
      text: 'Leave the store.',
      trigger: {
        reach: {
          at: (ctx) => front(ctx.game, 'ironpine', 2.2),
          r: 2.2,
          onFoot: true,
        },
      },
      async enter(ctx) {
        // their truck pulls in across the street while he is at the counter
        const t = front(ctx.game, 'ironpine', 13, 3, Math.PI / 2);
        clearTraffic(ctx.game, t, 30);
        await ctx.spawnVehicle('truck', 'pickup', t, {
          color: 0x3c4a2e,
          keepOnPass: false,
        });
      },
      auto(ctx) {
        const p = front(ctx.game, 'ironpine', 2.2);
        ctx.game.teleport(p.x, null, p.z, p.heading);
      },
    },
    { id: 'ambush', cutscene: ambushScene },
    {
      id: 'fight',
      text: 'Fight them off, or get away.',
      waypoint: false,
      checkpoint: {
        at: (game) => front(game, 'ironpine', 1.5),
        restore: async (ctx) => {
          const t = front(ctx.game, 'ironpine', 13, 3, Math.PI / 2);
          await ctx.spawnVehicle('truck', 'pickup', t, {
            color: 0x3c4a2e,
            keepOnPass: false,
          });
        },
      },
      enter(ctx) {
        giveWeapon(ctx.game, 'pistol', 60);
        ctx.data.crew = createCampCrew(ctx, {
          name: 'crew',
          posts: crewPosts(ctx),
        });
        ctx.data.crew.alert('ambush');
        ctx.help('Shoot it out, or drive away from here.');
      },
      onTick(ctx, dt) {
        ctx.data.crew?.update(dt);
      },
      until(ctx) {
        const crew = ctx.data.crew;
        if (!crew) return false;
        if (crew.alive().length === 0) {
          ctx.data.outcome = 'fought';
          return true;
        }
        if (ctx.dist(front(ctx.game, 'ironpine', 0)) > GET_AWAY_M) {
          ctx.data.outcome = 'fled';
          return true;
        }
        return false;
      },
      exit(ctx) {
        ctx.help(null);
        ctx.story.state.set(
          'story2.hardware.outcome',
          ctx.data.outcome || 'fought',
        );
      },
      auto(ctx) {
        for (const p of ctx.data.crew?.alive() || []) {
          p.health = 0;
          p.dead = true;
        }
      },
    },
  ],
  // Lou on the phone once the card has played (a talk step after the fight let the police finish him off)
  onPass(ctx) {
    const fled = ctx.story.state.get('story2.hardware.outcome') === 'fled';
    const ids = fled
      ? ['s2.hardware.fled.01']
      : ['s2.hardware.fought.01', 's2.hardware.fought.02'];
    setTimeout(() => sayAll(ctx, ids), 5200);
  },
  // a skip or a pass leaves him armed
  apply(story) {
    giveWeapon(story.game, 'pistol', 60);
  },
});
