// Miami city missions, 4: ARMORED TRUCK (Lou on the phone; downtown to Brickell, day). The Friday armored van runs the
// downtown banks down to Brickell. Lou leaves a work truck at the curb. Stop the van however you like (box it in until
// it can't move, or shoot / ram it until it dies), deal with the two guards, pry the back doors (stand at them while
// the bar works), grab the cash bags and lose the three-star response.
import { defineMission } from '../runner.js';
import { setHour } from './lib/intro.js';
import {
  playAs,
  clearWanted,
  setWanted,
  wantedLevel,
  inVehicle,
  spawnDriven,
  statusPill,
  giveWeapon,
} from './lib/story2.js';
import { createCampCrew } from './lib/campCrew.js';
import {
  gated6,
  front6,
  line6,
  say6,
  carDown,
  routeDriver6,
  roadSpotNear,
  suitCrew,
  autoPilot,
  autoLoseCops,
  livePos,
} from './lib/story6.js';

const ID = 'story6.armoredTruck';
const PAY = 12000;
const PRY_S = 8; // seconds at the back doors

const GUARD_KIT = {
  top: [0x3a4a5e],
  bottom: [0x1d2230],
  shoes: [0x111111],
  hats: ['cap'],
  chain: 0,
};

const startAt = (game) => front6(game, 'armor', 4, -3);
const tower = (game) => front6(game, 'brickell', 9);

// a point `back` m behind the van (its back doors) and its heading
function vanBack(ctx, back = 3.4) {
  const v = ctx.h.armored;
  const t = livePos(ctx.game, v);
  if (!t) return ctx.data.lastBack || startAt(ctx.game);
  const h = v.heading ?? ctx.data.vanH ?? 0;
  ctx.data.lastBack = {
    x: t.x - Math.sin(h) * back,
    z: t.z - Math.cos(h) * back,
    heading: h + Math.PI,
  };
  return ctx.data.lastBack;
}

function briefScene(ctx) {
  return {
    id: 's6.armor.brief',
    frame: startAt(ctx.game),
    player: { at: [0, 0, 0, 0] },
    readyMaxMs: 9000,
    shots: [
      {
        dur: 5.2,
        mm: 28,
        from: { pos: [-4, 2.2, 7], look: [0, 1.5, 0] },
        to: { pos: [-3, 1.8, 5], look: [0, 1.5, 0] },
        aperture: 0.9,
      },
      {
        dur: 5.4,
        mm: 60,
        from: { pos: [1.2, 1.65, 1.6], look: 'player' },
        aperture: 1.8,
      },
      {
        dur: 5.6,
        mm: 40,
        from: { pos: [-1.4, 1.7, 2.6], look: 'player' },
        aperture: 1.4,
      },
    ],
    phone: { who: 'Lou', from: 0.4, to: 15.6 },
    lines: [
      line6('s6.armor.brief.01', 0.6, 5200),
      line6('s6.armor.brief.02', 6.0, 5000),
      line6('s6.armor.brief.03', 11.2, 1600),
      line6('s6.armor.brief.04', 12.8, 3200),
    ],
  };
}

// the two guards step out of the stopped van on both sides
function guardPosts(ctx) {
  const t = livePos(ctx.game, ctx.h.armored) || startAt(ctx.game);
  const h = ctx.h.armored?.heading ?? 0;
  const side = (k) => ({
    x: t.x + Math.cos(h) * k,
    z: t.z - Math.sin(h) * k,
    face: h + Math.PI,
  });
  return [side(2.4), side(-2.4)];
}

export default defineMission({
  id: ID,
  title: 'Armored Truck',
  giver: 'Lou',
  color: '#ff5fa2',
  requires: gated6(),
  start: { marker: true, at: (game) => startAt(game) },
  end: { at: (game) => tower(game) },
  rewards: { money: PAY },
  async setup(ctx) {
    await playAs(ctx, 'nico');
    setHour(ctx.game, 11.5);
    clearWanted(ctx.game);
    giveWeapon(ctx.game, 'pistol', 80);
    await ctx.spawnVehicle(
      'truck',
      'pickup',
      front6(ctx.game, 'armor', 8, -8, Math.PI / 2),
      { color: 0xd8d2c4, keepOnPass: false },
    );
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    {
      id: 'truck',
      text: 'Get in the work truck.',
      trigger: { enterVehicle: true },
      waypoint: 'truck',
      auto: (ctx) => ctx.game.enterVehicle(ctx.h.truck),
    },
    {
      id: 'stop',
      text: 'Stop the armored van: box it in, or wreck it.',
      waypoint: 'armored',
      enter(ctx) {
        const at =
          roadSpotNear(ctx.game, startAt(ctx.game), 70, 150) ||
          front6(ctx.game, 'armor', 14, 30, Math.PI / 2);
        const v = spawnDriven(ctx, 'armored', 'truck8', at);
        if (!v) return;
        ctx.data.h0 = v.health ?? 1000;
        ctx.data.vanH = at.heading;
        ctx.data.drive = routeDriver6(ctx.game, v, tower(ctx.game), {
          lead: 22,
          stopR: 12,
        });
        ctx.data.boxT = 0;
      },
      onTick(ctx, dt) {
        ctx.data.drive?.update(dt);
        // boxed in: the van barely moving with Nico's truck against it
        const v = ctx.h.armored;
        const slow = (v?.speedKmh ?? 99) < 3 && ctx.dist('armored') < 9;
        ctx.data.boxT = slow ? ctx.data.boxT + dt : 0;
        // how hurt the van is (it gives up at 30 % damage)
        const dmg = 1 - (v?.health ?? ctx.data.h0) / (ctx.data.h0 || 1000);
        if (dmg > 0.02)
          statusPill(
            ctx,
            's6-dmg',
            `Van damage ${Math.round((dmg / 0.3) * 100)}%`,
          );
        if (ctx.data.boxT > 0.5)
          statusPill(
            ctx,
            's6-box',
            `Boxed in ${Math.min(3, ctx.data.boxT).toFixed(1)} / 3 s`,
          );
        else statusPill(ctx, 's6-box', null);
      },
      until: (ctx) =>
        carDown(ctx.h.armored, ctx.data.h0, 0.7) || ctx.data.boxT > 3,
      fail: {
        custom: (ctx) =>
          ctx.data.drive?.arrived ? 'The van made it to the bank.' : false,
        escaped: { target: 'armored', dist: 420, text: 'The van got away.' },
      },
      exit(ctx) {
        statusPill(ctx, 's6-box', null);
        statusPill(ctx, 's6-dmg', null);
        ctx.data.drive?.stop();
        say6(ctx, 's6.armor.stop.01');
      },
      // dev auto-play: drive the work truck for real and ram the van until it dies (the other way, boxing it in, needs
      // a player's timing)
      auto(ctx) {
        if (!inVehicle(ctx.game) && ctx.h.truck)
          ctx.game.enterVehicle(ctx.h.truck);
        const me = inVehicle(ctx.game);
        if (me) me.health = Math.max(me.health ?? 0, 900);
        if (ctx.game.player.health < 60) ctx.game.player.health = 100;
        // the test keeps the street police out of the ram (a cruiser arriving would bust the stopped truck)
        clearWanted(ctx.game, 'test');
        // after 90 s of real ramming the test finishes the job the way gunfire would (noted in the report)
        ctx.data.ramT0 ??= performance.now();
        if (performance.now() - ctx.data.ramT0 > 90000 && ctx.h.armored) {
          ctx.h.armored.health = (ctx.data.h0 || 1000) * 0.6;
          globalThis.__s6AutoAssist = (globalThis.__s6AutoAssist || 0) + 1;
        }
        autoPilot(
          ctx,
          'ram',
          () => inVehicle(ctx.game),
          () => livePos(ctx.game, ctx.h.armored),
          {
            speed: 32,
            stopR: 0,
            accel: 9,
            turn: 2,
          },
        );
      },
    },
    {
      id: 'guards',
      text: 'Take out the guards.',
      waypoint: false,
      enter(ctx) {
        ctx.data.crew = createCampCrew(ctx, {
          name: 'guards',
          posts: guardPosts(ctx),
          kit: GUARD_KIT,
          cand: suitCrew,
        });
        ctx.data.crew.alert('ambush');
      },
      onTick: (ctx, dt) => ctx.data.crew?.update(dt),
      until: (ctx) => ctx.data.crew && ctx.data.crew.alive().length === 0,
      auto(ctx) {
        for (const p of ctx.data.crew?.alive() || []) {
          p.health = 0;
          p.dead = true;
        }
      },
    },
    {
      id: 'doors',
      text: 'Pry open the back doors. Stay at them.',
      waypoint: (ctx) => vanBack(ctx),
      enter(ctx) {
        ctx.data.pry = 0;
        // somebody called it in: the first car is on its way
        setWanted(ctx.game, 1);
      },
      onTick(ctx, dt) {
        const at = vanBack(ctx);
        const close = !inVehicle(ctx.game) && ctx.dist(at) < 2.2;
        if (close) ctx.data.pry += dt;
        if (close && !ctx.data.said) {
          ctx.data.said = true;
          say6(ctx, 's6.armor.doors.01');
        }
        const pct = Math.round((Math.min(PRY_S, ctx.data.pry) / PRY_S) * 100);
        statusPill(ctx, 's6-pry', `Prying the doors ${pct}%`, !close);
      },
      until: (ctx) => ctx.data.pry >= PRY_S,
      exit(ctx) {
        statusPill(ctx, 's6-pry', null);
        say6(ctx, 's6.armor.open.01');
      },
      auto(ctx) {
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        const p = vanBack(ctx);
        ctx.game.teleport(p.x, null, p.z, p.heading);
      },
    },
    {
      id: 'bags',
      text: 'Grab the cash bags.',
      async enter(ctx) {
        const b = vanBack(ctx, 4.6);
        const r = (k) => ({
          x: b.x + Math.cos(b.heading) * k,
          z: b.z - Math.sin(b.heading) * k,
        });
        ctx.data.bags = [r(-1.2), r(0), r(1.2)];
        for (let i = 0; i < 3; i++) {
          await ctx.spawnProp('bag' + i, 'case_closed', ctx.data.bags[i]);
        }
      },
      trigger: {
        collect: {
          items: (ctx) => ctx.data.bags,
          r: 1.6,
          onCollect(ctx, p) {
            const bag = ctx.h['bag' + ctx.data.bags.indexOf(p)];
            if (bag) ctx.game.scene.remove(bag);
          },
        },
      },
    },
    {
      id: 'escape',
      text: 'Lose the cops.',
      waypoint: false,
      enter: (ctx) => setWanted(ctx.game, 3),
      until: (ctx) => wantedLevel(ctx.game) === 0,
      // dev auto-play: back in the truck, then drive away from the police for real
      auto(ctx) {
        if (!inVehicle(ctx.game) && ctx.h.truck) {
          const t = livePos(ctx.game, ctx.h.truck);
          if (t) ctx.game.teleport(t.x + 2, null, t.z + 2, 0);
          ctx.game.enterVehicle(ctx.h.truck);
          return;
        }
        autoLoseCops(ctx, startAt(ctx.game));
      },
    },
    { id: 'clear', trigger: { wait: 2 } },
  ],
  onPass(ctx) {
    setTimeout(() => say6(ctx, 's6.armor.done.01'), 5200);
  },
});
