// Miami city missions, 2: LONG LENS (Rosa; Little Havana and downtown). Councilman Harlan Voss is selling Rosa's block
// to a developer. Every Thursday he eats lunch with the developer's money man in front of a restaurant on Miami Avenue.
// Rosa hands Nico a camera: from across the street, a long lens on the envelope. Then the call: put the photos in
// front of Voss himself (he pays, then his bodyguards try to take them back), or hand them to a reporter in Brickell
// (less money, and the bodyguards' car comes after you on the way).
import { defineMission } from '../runner.js';
import { loadCast, setHour } from './lib/intro.js';
import {
  playAs,
  clearWanted,
  inVehicle,
  spawnDriven,
  placeCar,
  runner,
  giveWeapon,
  hidePedsNear,
} from './lib/story2.js';
import { makeMarker, removeMarker } from '../../jobs/kit.js';
import { createCampCrew } from './lib/campCrew.js';
import {
  CAST6,
  gated6,
  front6,
  line6,
  say6,
  flash,
  hunter,
  suitCrew,
  carDown,
  addRep,
  pressE,
} from './lib/story6.js';

const ID = 'story6.longLens';
const PAY = { blackmail: 6000, press: 3500 };

const SUITS_KIT = {
  top: [0x22252c, 0x1a1a1f],
  bottom: [0x15161a],
  shoes: [0x0d0d0d],
  hats: [],
  chain: 0,
};

// the table in front of the restaurant, the spot across the street for the long lens, the reporter in Brickell
// the outdoor tables (the storefront point sits inside the facade, so a step further out)
const table = (game) => front6(game, 'diner', 4.4);
const vantage = (game) => front6(game, 'diner', 24, 6, Math.PI);
const reporterAt = (game) => front6(game, 'brickell', 5, 3, Math.PI);

function briefScene(ctx) {
  return {
    id: 's6.lens.brief',
    frame: front6(ctx.game, 'rosa', 2.6),
    player: { at: [-0.9, 0, 0.3, -Math.PI / 2] },
    actors: {
      rosa: {
        person: CAST6.rosa,
        at: [0.5, 0, 0.3, Math.PI / 2],
        pose: 'talk_g',
      },
    },
    props: { cam: { prop: 'phone', at: [0.2, 1.0, 0.3, 0.4] } },
    readyMaxMs: 9000,
    shots: [
      {
        dur: 4.4,
        mm: 28,
        from: { pos: [4, 2.6, 6], look: [0, 1.8, -1] },
        to: { pos: [3, 1.9, 4.4], look: [0, 1.4, 0] },
        aperture: 0.9,
      },
      {
        dur: 5.2,
        mm: 55,
        from: { pos: [-1.7, 1.62, 1.3], look: 'actor:rosa' },
        aperture: 1.8,
      },
      {
        dur: 4.4,
        mm: 70,
        from: { pos: [1.4, 1.6, 1.2], look: 'player' },
        aperture: 1.8,
      },
    ],
    lines: [
      line6('s6.lens.brief.01', 0.6, 3800),
      line6('s6.lens.brief.02', 4.6, 4800),
      line6('s6.lens.brief.03', 9.6, 3600),
    ],
  };
}

// the long lens: over Nico's shoulder from across the street, then tight on the envelope changing hands
function lensScene(ctx) {
  return {
    id: 's6.lens.photos',
    frame: vantage(ctx.game),
    readyMaxMs: 6000,
    shots: [
      {
        dur: 3.2,
        mm: 85,
        from: { pos: [0.6, 1.7, 1.2], look: 'actor:voss' },
        aperture: 1.4,
      },
      {
        dur: 3.6,
        mm: 200,
        from: { pos: [0.6, 1.7, 1.2], look: 'actor:voss' },
        aperture: 2.4,
      },
      {
        dur: 3.0,
        mm: 160,
        from: { pos: [0.6, 1.7, 1.2], look: 'actor:broker' },
        aperture: 2.4,
      },
    ],
    lines: [
      line6('s6.lens.spot.01', 0.3, 2400),
      line6('s6.lens.got.01', 6.8, 3200),
    ],
  };
}

// at the table: Voss hears the price, then changes his mind
function vossScene(ctx) {
  return {
    id: 's6.lens.voss',
    frame: table(ctx.game),
    player: { at: [0, 0, 2.0, Math.PI] },
    readyMaxMs: 6000,
    shots: [
      {
        dur: 4.6,
        mm: 50,
        from: { pos: [-1.2, 1.6, 3.6], look: 'actor:voss' },
        aperture: 1.8,
      },
      {
        dur: 3.6,
        mm: 65,
        from: { pos: [1.6, 1.65, 0.4], look: 'player' },
        aperture: 1.8,
      },
      {
        dur: 3.6,
        mm: 35,
        from: { pos: [3, 1.8, 4.5], look: 'actor:guard' },
        aperture: 1.2,
      },
    ],
    lines: [
      line6('s6.lens.voss.01', 0.4, 4200),
      line6('s6.lens.voss.02', 4.8, 3000),
      line6('s6.lens.voss.03', 8.4, 2600),
    ],
  };
}

// Voss and the broker at the table, a bodyguard beside them
function stageMeeting(ctx) {
  const g = ctx.game;
  const t = table(g);
  const face = t.heading + Math.PI;
  const side = (right, out = 0) =>
    front6(g, 'diner', 4.4 + out, right, Math.PI / 2);
  ctx.spawnActor('voss', {
    person: CAST6.councilman,
    at: { ...side(-0.6), heading: t.heading - Math.PI / 2 },
    pose: 'talk_g',
  });
  ctx.spawnActor('broker', {
    person: CAST6.broker,
    at: { ...side(0.6), heading: t.heading + Math.PI / 2 },
    pose: 'idle',
  });
  ctx.spawnActor('guard', {
    person: CAST6.bodyguard,
    at: { ...side(2.4, 1.0), heading: face + Math.PI },
    pose: 'cross_arms',
  });
}

// the bodyguard's two friends get out of a car down the street: they come from 10-14 m away, not from the table
function guardPosts(ctx) {
  const g = ctx.game;
  const face = table(g).heading;
  return [
    { ...front6(g, 'diner', 9, 8), face },
    { ...front6(g, 'diner', 11, -9), face },
    { ...front6(g, 'diner', 14, 2), face },
  ];
}

const isBlackmail = (ctx) => ctx.data.how === 'blackmail';

export default defineMission({
  id: ID,
  title: 'Long Lens',
  giver: 'Rosa',
  color: '#ff5fa2',
  requires: gated6(),
  start: { marker: true, at: (game) => front6(game, 'rosa', 3.4, -3.4) },
  end: { at: (game) => table(game) },
  rewards: { money: PAY.press },
  async setup(ctx) {
    ctx.mission.rewards = { money: PAY.press };
    await playAs(ctx, 'nico');
    setHour(ctx.game, 13.2);
    clearWanted(ctx.game);
    await loadCast([
      CAST6.rosa,
      CAST6.councilman,
      CAST6.broker,
      CAST6.bodyguard,
    ]);
    await ctx.spawnVehicle(
      'car',
      'compact',
      front6(ctx.game, 'rosa', 7, -5, Math.PI / 2),
      {
        color: 0x8a1f2a,
      },
    );
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    {
      id: 'drive',
      text: 'Go to the restaurant on Miami Avenue. Stay across the street.',
      enter: (ctx) => stageMeeting(ctx),
      trigger: { reach: { at: (ctx) => vantage(ctx.game), r: 5 } },
      auto(ctx) {
        const p = vantage(ctx.game);
        const v = inVehicle(ctx.game);
        if (v) ctx.game.exitVehicle?.();
        ctx.game.teleport(p.x, null, p.z, p.heading);
      },
    },
    {
      id: 'shoot',
      text: 'Take the photos.',
      trigger: {
        interact: {
          at: (ctx) => vantage(ctx.game),
          r: 3,
          label: 'take the photos',
        },
      },
      auto(ctx) {
        const p = vantage(ctx.game);
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        ctx.game.teleport(p.x + 0.4, null, p.z + 0.4, p.heading);
        setTimeout(pressE, 400);
      },
    },
    {
      id: 'lens',
      async enter(ctx) {
        // nobody from the crowd standing in the lens
        hidePedsNear(ctx, vantage(ctx.game), 6);
        // three frames of the motor drive while the lens is on the table
        for (const ms of [3600, 4300, 5000, 7200, 7900])
          setTimeout(() => flash(ctx.game), ms);
        await ctx.cutscene(lensScene(ctx));
        ctx.story.state.set('story6.longLens.photos', true);
      },
    },
    {
      // the choice is made in the world: walk across to Voss's table, or drive off toward the reporter in Brickell
      id: 'how',
      text: 'Walk over to Voss with the photos, or take them to the reporter in Brickell.',
      waypoint: (ctx) => table(ctx.game),
      enter(ctx) {
        say6(ctx, 's6.lens.made.01');
        const ring = makeMarker(ctx.game, reporterAt(ctx.game), 0xffd25a);
        ctx.track(ring, () => removeMarker(ctx.game, ring));
        ctx.data.pressRing = ring;
      },
      until(ctx) {
        if (ctx.dist(table(ctx.game)) < 3.2) ctx.data.how = 'blackmail';
        else if (ctx.dist(table(ctx.game)) > 140) ctx.data.how = 'press';
        return !!ctx.data.how;
      },
      exit(ctx) {
        removeMarker(ctx.game, ctx.data.pressRing);
        ctx.mission.rewards = { money: PAY[ctx.data.how] };
        ctx.story.state.set('story6.longLens.how', ctx.data.how);
      },
      auto(ctx) {
        const p = front6(ctx.game, 'diner', 6.0);
        ctx.game.teleport(p.x, null, p.z, p.heading + Math.PI);
      },
    },
    {
      id: 'meet',
      text: 'Walk over to Voss’s table.',
      trigger: (ctx) => !isBlackmail(ctx) || ctx.dist(table(ctx.game)) < 3.2,
      waypoint: (ctx) => table(ctx.game),
      auto(ctx) {
        const p = front6(ctx.game, 'diner', 6.4);
        ctx.game.teleport(p.x, null, p.z, p.heading + Math.PI);
      },
    },
    {
      id: 'voss',
      async enter(ctx) {
        if (!isBlackmail(ctx)) return;
        await ctx.cutscene(vossScene(ctx));
      },
    },
    {
      id: 'fight',
      text: 'Voss’s men want the camera. Keep it.',
      waypoint: false,
      enter(ctx) {
        if (!isBlackmail(ctx)) return;
        // Voss and the broker leave in a hurry; the bodyguard and two more men come at Nico
        ctx.h.guard?.remove?.();
        const away = front6(ctx.game, 'diner', 2, -30);
        for (const n of ['voss', 'broker']) {
          if (ctx.h[n])
            ctx.data['run_' + n] = runner(ctx.game, ctx.h[n], [away], {
              speed: 4.5,
            });
        }
        giveWeapon(ctx.game, 'pistol', 60);
        ctx.data.crew = createCampCrew(ctx, {
          name: 'suits',
          posts: guardPosts(ctx),
          kit: SUITS_KIT,
          cand: suitCrew,
        });
        ctx.data.crew.alert('ambush');
      },
      onTick(ctx, dt) {
        ctx.data.run_voss?.update(dt);
        ctx.data.run_broker?.update(dt);
        ctx.data.crew?.update(dt);
      },
      until: (ctx) =>
        !isBlackmail(ctx) ||
        (ctx.data.crew && ctx.data.crew.alive().length === 0),
      exit(ctx) {
        if (isBlackmail(ctx))
          ctx.game.hud?.notify?.('Voss paid. The block stays.', 3000);
      },
      auto(ctx) {
        for (const p of ctx.data.crew?.alive() || []) {
          p.health = 0;
          p.dead = true;
        }
      },
    },
    {
      id: 'press',
      text: 'Bring the photos to the reporter in Brickell.',
      waypoint: (ctx) => reporterAt(ctx.game),
      enter(ctx) {
        if (isBlackmail(ctx)) return;
        ctx.spawnActor('reporter', {
          person: CAST6.reporter,
          at: reporterAt(ctx.game),
          pose: 'phone_text',
        });
        // the bodyguard's car comes after Nico on the way
        const t = front6(ctx.game, 'diner', 9, -14, Math.PI / 2);
        const v = spawnDriven(ctx, 'suitsCar', 'sedan', t);
        if (v) {
          v.model?.setColor?.(0x101014);
          ctx.data.h0 = v.health ?? 1000;
          ctx.data.hunt = hunter(ctx, v);
        }
      },
      onTick(ctx, dt) {
        if (isBlackmail(ctx)) return;
        const H = ctx.data.hunt;
        if (H && carDown(ctx.h.suitsCar, ctx.data.h0)) {
          H.stop();
          ctx.data.hunt = null;
        } else H?.update(dt);
        if (
          !ctx.data.handed &&
          ctx.dist(reporterAt(ctx.game)) < 3 &&
          !inVehicle(ctx.game)
        ) {
          ctx.data.handed = true;
          say6(ctx, 's6.lens.press.01');
        }
      },
      trigger: (ctx) => isBlackmail(ctx) || ctx.data.handed,
      exit: (ctx) => ctx.data.hunt?.stop(),
      auto(ctx) {
        const p = reporterAt(ctx.game);
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        ctx.game.teleport(p.x + 1.2, null, p.z + 1.2, 0);
      },
    },
    { id: 'end', trigger: { wait: 3 } },
  ],
  onPass(ctx) {
    const press = ctx.story.state.get('story6.longLens.how') === 'press';
    addRep(ctx, 'rosa', press ? 3 : 2);
    const id = press ? 's6.lens.done.press.01' : 's6.lens.done.blackmail.01';
    setTimeout(() => say6(ctx, id), 5200);
  },
});
