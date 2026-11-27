// Optional mission (Nov 22): GATOR COUNTRY. Ranger Ortiz meets Nico at Gator Gus's dock: somebody is poaching gators
// out of the sloughs from the old island hammock (the Sawgrass Boys' camp from the intro, lib/swampCamp.js, now a
// poachers' camp). Take his airboat across, then choose: photograph the operation and slip away unseen (three
// photos: the cages, the skins, the boss), or run them off with a gun (lib/campCrew.js, the same crew AI as the
// intro). The twist: the boss is on the radio with a ranger on the payroll. Being spotted while sneaking turns it into
// the fight (no fail); the photos already taken still count. Ortiz calls at the end.
import { defineMission } from '../runner.js';
import {
  loadCast,
  setHour,
  boardBoat,
  placeBoat,
  PLACES,
} from './lib/intro.js';
import { playAs, clearWanted, giveWeapon } from './lib/story2.js';
import { phoneCall } from '../ui.js';
import { buildSwampCamp } from './lib/swampCamp.js';
import { createCampCrew } from './lib/campCrew.js';
import { loadModel } from '../../world/everglades/models.js';
import {
  gated5,
  line5,
  say5,
  sayAll5,
  textOnce,
  snapPhoto,
  campPoint,
  gusPier,
  onGusPier,
  CAST5,
} from './lib/story5.js';

const ID = 'story5.gatorCountry';
const PAY = { photo: 4500, loud: 2800 };
const CAMP = PLACES.camp;
// the Sawgrass Boys who hired on with the poachers (crowd people in the gang kit: these fit the 'gang' place)
const GANG = ['p152', 'p153', 'p154'];

// Ortiz waits in Gator Gus's yard, a little way from the race marker; his airboat is out past the bank
const marker = (game) => campPoint(game, 'gator_gus', -10, 2);
const ortizBoat = (game) => campPoint(game, 'gator_gus', -6, 46);

// ---------------------------------------------------------------- the camp
// The island camp set, built under the black of the start and dropped with the mission
async function buildCamp(ctx) {
  const c = await buildSwampCamp(ctx.game, { ...CAMP, landing: [1, 0] });
  ctx.data.camp = c;
  const tick = (dt) => c.update(dt);
  ctx.game.updaters.push(tick);
  ctx.track(c, () => {
    const i = ctx.game.updaters.indexOf(tick);
    if (i >= 0) ctx.game.updaters.splice(i, 1);
    c.dispose();
  });
  return c;
}

// What the photos are of: the cages by the fire, the skins at the trailer, the boss on the radio by the red shack.
// Each target has a vantage spot ~11 m out toward the landing, low in the grass.
function targets(c) {
  const s = c.spots;
  const C = s.center;
  const list = {
    cages: { x: s.fire.x + 3.5, z: s.fire.z + 3.2 },
    skins: { x: s.trailer.x - 1.5, z: s.trailer.z + 2.2 },
    boss: { x: C.x + 7.2, z: C.z - 5.6 },
  };
  const from = s.yardEdge;
  for (const t of Object.values(list)) {
    const dx = from.x - t.x;
    const dz = from.z - t.z;
    const l = Math.hypot(dx, dz) || 1;
    t.view = {
      x: t.x + (dx / l) * 11,
      z: t.z + (dz / l) * 11,
      heading: Math.atan2(-dx, -dz),
    };
  }
  return list;
}

// the poachers at their posts (camp spots; the intro's posts, fewer of them)
function posts(c) {
  const s = c.spots;
  const C = s.center;
  return [
    {
      x: s.fire.x - 1.9,
      z: s.fire.z + 0.4,
      face: Math.PI / 2,
      talk: 'fire',
      poacher: true,
    },
    {
      x: s.fire.x + 1.3,
      z: s.fire.z - 1.5,
      face: -Math.PI / 2,
      talk: 'fire',
      poacher: true,
    },
    {
      x: C.x + 6.5,
      z: C.z + 3.6,
      face: Math.PI / 2 - 0.2,
      gun: 'revolver',
    },
    {
      x: s.porch.x + 2.2,
      y: s.floorY,
      z: s.porch.z + 0.2,
      face: Math.PI * 0.95,
    },
    { x: s.dock.x + 0.6, z: s.dock.z - 2.2, face: 0.2 },
  ];
}

// the boss, on the radio by the red shack (a crew member like the rest: he fights on the loud path)
function bossPost(c, t) {
  return {
    x: t.boss.x,
    z: t.boss.z,
    face: -Math.PI / 2,
    poacher: true,
    gun: 'revolver',
    health: 140,
  };
}

// The camp's dressing for the job: gators on the ground by the cages, crates for cages, open crates of skins
async function dressCamp(ctx) {
  const t = ctx.data.targets;
  await ctx.spawnProp('cage0', 'crate_mossy_boarded', {
    ...t.cages,
    heading: 0.3,
  });
  await ctx.spawnProp('cage1', 'crate_mossy_boarded', {
    x: t.cages.x + 1.4,
    z: t.cages.z - 0.4,
    heading: -0.2,
  });
  await ctx.spawnProp('skins0', 'crate_mossy_open', {
    ...t.skins,
    heading: 1.2,
  });
  await ctx.spawnProp('skins1', 'crate_mossy', {
    x: t.skins.x + 1.2,
    z: t.skins.z + 0.6,
    heading: 0.4,
  });
  const files = ['everglades/gator_a.glb', 'everglades/gator_b.glb'];
  for (let i = 0; i < 2; i++) {
    const src = await loadModel(files[i]);
    if (!src) continue;
    const g = src.clone(true);
    const x = t.cages.x - 1.6 - i * 1.3;
    const z = t.cages.z + 1.8 + i * 0.9;
    g.position.set(x, ctx.game.city?.groundHeightAt?.(x, z) ?? 0, z);
    g.rotation.y = Math.PI + 0.6 + i * 1.9;
    ctx.game.scene.add(g);
    ctx.track(g, () => g.parent?.remove(g));
  }
}

function makeCrew(ctx) {
  const c = ctx.data.camp;
  ctx.data.crew = createCampCrew(ctx, {
    name: 'crew',
    posts: [...posts(c), bossPost(c, ctx.data.targets)],
    groups: {
      fire: {
        members: [],
        center: c.spots.fire,
        props: [],
        talk: true,
        spk: 0,
        spkT: 3,
      },
    },
    cover: (x, z) => c.cover(x, z),
    onAlert: () => {
      if (ctx.data.path === 'loud') return;
      ctx.data.path = 'loud';
      ctx.data.made = true;
      say5(ctx, 's5.gator.made.01');
      if (ctx.data.photos === 0)
        ctx.wait(2.6).then(() => say5(ctx, 's5.gator.loud.01'));
      ctx.objective('They made you. Run them off the island.');
    },
  });
}

// the crew watches and fights only once Nico is ashore and has made his call
function crewTick(ctx, dt) {
  if (ctx.data.crewLive) ctx.data.crew?.update(dt);
}

// the photo steps: skipped on the loud path
function photoStep(key, n, line, text) {
  return {
    id: 'photo_' + key,
    enter(ctx) {
      if (ctx.data.path === 'photo') ctx.objective(text);
    },
    waypoint: (ctx) =>
      ctx.data.path === 'photo' ? ctx.data.targets[key].view : null,
    gps: false,
    ringRadius: 1.4,
    trigger: {
      interact: {
        at: (ctx) => ctx.data.targets[key].view,
        r: 2.4,
        label: 'Take a photo',
      },
    },
    onTick: crewTick,
    until: (ctx) => ctx.data.path !== 'photo',
    exit(ctx) {
      if (ctx.data.path !== 'photo') return;
      ctx.data.photos = n;
      snapPhoto(ctx).then(() => say5(ctx, line));
      if (key === 'boss') {
        ctx
          .wait(3)
          .then(() => sayAll5(ctx, ['s5.gator.twist.01', 's5.gator.twist.02']));
      }
    },
    auto(ctx) {
      // the loud way for the test driver (window.__s5loud): a shot in the air, the camp goes on alert
      if (window.__s5loud) {
        ctx.data.crew?.alert('shot');
        return;
      }
      // the test browser cannot sneak: the driver is out of the crew's sight while it takes the shots
      ctx.data.crewLive = false;
      const v = ctx.data.targets[key].view;
      ctx.game.teleport(v.x, null, v.z, v.heading);
      setTimeout(() => {
        dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' }));
      }, 300);
    },
  };
}

function briefScene() {
  return {
    id: 's5.gator.brief',
    frame: gusPier,
    player: { at: onGusPier(-1.1, 0.4, -Math.PI / 2) },
    actors: {
      ortiz: {
        person: CAST5.ortiz,
        at: [1.1, 0, 0.4, Math.PI / 2],
        pose: 'talk_g',
      },
    },
    readyMaxMs: 10000,
    shots: [
      {
        dur: 5.2,
        mm: 30,
        from: { pos: [3.4, 1.9, 5.2], look: [0, 1.35, 0] },
        to: { pos: [2.6, 1.8, 4.2] },
        aperture: 0.8,
      },
      {
        dur: 6.2,
        mm: 55,
        from: { pos: [-1.5, 1.66, -0.7], look: 'actor:ortiz' },
        aperture: 1.8,
      },
      {
        dur: 4.6,
        mm: 50,
        from: { pos: [1.5, 1.62, -0.6], look: 'player' },
        aperture: 1.8,
      },
    ],
    lines: [
      line5('s5.gator.brief.01', 0.6),
      line5('s5.gator.brief.02', 5.4),
      line5('s5.gator.brief.03', 11.4),
      line5('s5.gator.brief.04', 14.6),
    ],
  };
}

export default defineMission({
  id: ID,
  title: 'Gator Country',
  giver: 'Ortiz',
  color: '#7bd36a',
  requires: gated5([]),
  start: {
    marker: true,
    at: (game) => {
      textOnce(game, 's5.gator.texted', 'ortiz', 's5.gator.text.01');
      return marker(game);
    },
  },
  end: { at: marker },
  rewards: { money: PAY.photo },
  fail: {
    vehicleDestroyed: 'boat',
    leftArea: { at: CAMP, r: 900, text: 'You left the swamp.' },
  },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, 17.2);
    clearWanted(ctx.game);
    giveWeapon(ctx.game, 'pistol', 60);
    // the crew are crowd people dressed as themselves: their models must be in before they can be spawned
    await loadCast([CAST5.ortiz, CAST5.boss, ...CAST5.poachers, ...GANG]);
    const c = await buildCamp(ctx);
    ctx.data.targets = targets(c);
    ctx.data.path = null;
    ctx.data.photos = 0;
    await dressCamp(ctx);
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    {
      id: 'board',
      text: 'Take Ortiz’s airboat.',
      enter(ctx) {
        ctx.spawnBoat('boat', 'airboat', ortizBoat(ctx.game));
      },
      trigger: { enterVehicle: 'boat' },
      waypoint: 'boat',
      auto: (ctx) => boardBoat(ctx.game, ctx.h.boat),
    },
    {
      id: 'cross',
      text: 'Cross the sloughs to the island hammock.',
      gps: false,
      trigger: {
        reach: { at: PLACES.campApproach, r: 34, inVehicle: 'boat' },
      },
      exit(ctx) {
        // the poachers and their boss, at work in the yard (spawned once he is close: the crowd system only keeps
        // people near the player)
      },
      auto(ctx) {
        const a = PLACES.campApproach;
        placeBoat(ctx.h.boat, a, a.heading);
      },
    },
    {
      id: 'land',
      text: 'Pull up at the landing.',
      gps: false,
      trigger: {
        reach: {
          at: (ctx) => ctx.data.camp.spots.landing,
          r: 10,
          inVehicle: 'boat',
        },
      },
      enter(ctx) {
        // the crew are crowd people dressed as themselves: their models are loaded again right before they spawn
        // (the cast loaded at the start can be dropped by the time he gets here; then nobody could be spawned)
        loadCast([CAST5.boss, ...CAST5.poachers, ...GANG]).then(() => {
          if (ctx.game.story?.active?.ctx === ctx && !ctx.data.crew)
            makeCrew(ctx);
        });
      },
      auto(ctx) {
        const l = ctx.data.camp.spots.landing;
        placeBoat(ctx.h.boat, l, l.heading);
      },
    },
    {
      id: 'ashore',
      text: 'Go ashore.',
      gps: false,
      trigger: {
        reach: {
          at: (ctx) => ctx.data.camp.spots.landingFoot,
          r: 3,
          onFoot: true,
        },
      },
      exit: (ctx) => say5(ctx, 's5.gator.arrive.01'),
    },
    {
      // No menu: the choice is what he does. Sneaking and taking the photos is the quiet way; a shot fired or being
      // seen puts the camp on alert and turns it into the fight (crew onAlert).
      id: 'scout',
      async enter(ctx) {
        ctx.data.path = ctx.data.path || 'photo';
        ctx.data.crewLive = true;
        await ctx.wait(3.4);
        if (ctx.data.path === 'photo') say5(ctx, 's5.gator.plan.01');
      },
    },
    photoStep(
      'cages',
      1,
      's5.gator.photo.01',
      'Photograph the gator cages: stay low in the grass. Or go in shooting.',
    ),
    photoStep(
      'skins',
      2,
      's5.gator.photo.02',
      'Photograph the skins at the trailer.',
    ),
    photoStep(
      'boss',
      3,
      's5.gator.photo.03',
      'Photograph the boss by the red shack.',
    ),
    {
      // the loud path (chosen, or spotted while sneaking): every poacher down
      id: 'fight',
      enter(ctx) {
        if (ctx.data.path === 'loud')
          ctx.objective('Run the poachers off the island.');
      },
      onTick: crewTick,
      until: (ctx) => {
        if (ctx.data.path !== 'loud') return true;
        return (ctx.data.crew?.alive().length ?? 0) === 0;
      },
      auto(ctx) {
        for (const p of ctx.data.crew?.alive() || []) {
          p.health = 0;
          p.dead = true;
        }
      },
    },
    {
      id: 'leave',
      text: 'Back on the airboat. Get clear of the island.',
      gps: false,
      waypoint: 'boat',
      onTick: crewTick,
      until: (ctx) =>
        ctx.dist(CAMP) > 170 && ctx.game.player.state?.vehicle === ctx.h.boat,
      auto(ctx) {
        const P = ctx.game.player;
        if (!P.state?.inVehicle) {
          boardBoat(ctx.game, ctx.h.boat);
          return;
        }
        const a = PLACES.campApproach;
        placeBoat(ctx.h.boat, { x: a.x + 120, z: a.z - 60 }, Math.PI / 2);
      },
    },
    {
      id: 'call',
      async enter(ctx) {
        const evidence = ctx.data.photos >= 3;
        ctx.mission.rewards = { money: evidence ? PAY.photo : PAY.loud };
        ctx.state.set('s5.gator.how', evidence ? 'photo' : 'loud');
        ctx.game.audio?.play?.('phoneRing');
        await ctx.wait(1.2);
        phoneCall('Ortiz');
        ctx.track('s5-call', () => phoneCall(null));
        await sayAll5(
          ctx,
          evidence
            ? ['s5.gator.end.photo.01', 's5.gator.end.photo.02']
            : ['s5.gator.end.loud.01'],
        );
        phoneCall(null);
      },
    },
  ],
});
