// Story after the intro, 6: INSIDE WOMAN (Mari, then Nico; the two-character mission, STORY_START_PLAN F3). Royce
// runs the Sawgrass money out of a parts shop on the highway and writes all of it in one book. Mari walks in where
// Nico can't: charm the yard guard away from the gate, or bluff that Royce sent her (he calls Royce: she has until
// the call goes through). She takes the book, then the story switches to Nico (sky cut) for the pickup at the side
// of the shop, a Sawgrass truck on their tail, and the drive to Vale's dock.
import { defineMission } from '../runner.js';
import { loadCast, setHour, useMarina, CAST, PLACES } from './lib/intro.js';
import {
  CAST2,
  HOURS2,
  front,
  playAs,
  switchMid,
  headOf,
  spawnDriven,
  carPos,
  placeCar,
  pierScene,
  statusPill,
  inVehicle,
  runner,
  gated,
} from './lib/story2.js';
import { line, say, sayAll } from './lib/story2Lines.js';
import { choose } from './lib/story2Ui.js';

const ID = 'story2.insideWoman';
const PAY = 2500;
const CALL_S = 30; // the bluff: seconds until Royce picks up
const LOSE_M = 200; // m from the Sawgrass truck: lost him

const brief = (game) => front(game, 'diveShop', 3.2, 0, Math.PI);
const guardSpot = (game) => front(game, 'parts', 1.5, 6.2, 0);
const bookSpot = (game) => front(game, 'parts', -2, 7.6);
const pickup = (game) => front(game, 'parts', 9, 10, Math.PI / 2);
const nicoWait = (game) => front(game, 'parts', 10, 130, -Math.PI / 2);

function briefScene(ctx) {
  // Mari on the sidewalk in front of her dive shop, Nico across from her; the frame faces from her to him
  const mari = front(ctx.game, 'diveShop', 3.2, -0.4);
  const nicoAt = front(ctx.game, 'diveShop', 3.0, 1.0);
  const h = Math.atan2(nicoAt.x - mari.x, nicoAt.z - mari.z);
  const nico = ctx.game.characters?.stage?.('nico', {
    ...nicoAt,
    heading: h + Math.PI,
  });
  const nicoHead = headOf(nico);
  return {
    id: 's2.inside.brief',
    frame: { x: mari.x, z: mari.z, heading: h },
    player: { at: { x: mari.x, z: mari.z, heading: h } },
    readyMaxMs: 9000,
    shots: [
      // the two of them in profile in front of the shop, a slow push in
      {
        dur: 4.6,
        mm: 30,
        from: { pos: [4.2, 2.0, 0.6], look: [0, 1.4, 0.7] },
        to: { pos: [3.2, 1.8, 0.7] },
        aperture: 0.9,
      },
      // over Nico's shoulder onto Mari
      {
        dur: 6.4,
        mm: 55,
        from: { pos: [0.35, 1.72, 2.0], look: 'player' },
        aperture: 1.8,
      },
      // over Mari's shoulder onto Nico
      {
        dur: 4.2,
        mm: 60,
        from: { pos: [-0.35, 1.68, -0.7], look: nicoHead },
        aperture: 1.8,
      },
      // Mari close
      {
        dur: 4.4,
        mm: 75,
        from: { pos: [0.3, 1.62, 1.0], look: 'player' },
        aperture: 2,
      },
    ],
    lines: [
      line('s2.inside.brief.01', 0.6, 3200),
      line('s2.inside.brief.02', 4.0, 3400),
      line('s2.inside.brief.03', 7.8, 2200),
      line('s2.inside.brief.04', 10.3, 3200),
      line('s2.inside.brief.05', 13.8, 2000),
      line('s2.inside.brief.06', 16.2, 1400),
    ],
    // Nico goes to wait in his car down the highway
    onEnd() {
      ctx.game.characters?.stage?.('nico', nicoWait(ctx.game));
    },
  };
}

// the Sawgrass truck behind them: it drives at the player
function chaseTruck(ctx) {
  const at = front(ctx.game, 'parts', 14, -12, Math.PI / 2);
  const v = spawnDriven(ctx, 'truck', 'pickup', at);
  if (!v) return;
  ctx.data.truckTarget = ctx.game.player.position;
  v.setChaseTarget?.(ctx.game.player.position);
}

export default defineMission({
  id: ID,
  title: 'Inside Woman',
  giver: 'Mari',
  color: '#c06bff',
  requires: gated(['story2.wheelman']),
  start: { marker: true, at: (game) => brief(game) },
  end: { at: PLACES.marina },
  rewards: { money: PAY },
  flags: { 'royce.book': true },
  async setup(ctx, fromStep) {
    // Mari's half first; a retry from Nico's half starts as Nico
    await playAs(ctx, fromStep >= 6 ? 'nico' : 'mari');
    setHour(ctx.game, HOURS2.insideWoman);
    // Royce's man must be himself (a slow load would stage a street stand-in at the gate)
    await loadCast([CAST2.yardGuard, CAST.vale], 30000);
    // Mari's car at the curb, Nico's down the highway
    await ctx.spawnVehicle(
      'mariCar',
      'compact',
      front(ctx.game, 'diveShop', 7, -3, Math.PI / 2),
      {
        color: 0x8c2c3c,
      },
    );
    await ctx.spawnVehicle('nicoCar', 'sports', nicoWait(ctx.game), {
      color: 0x1d2a3a,
    });
    ctx.spawnActor('guard', {
      person: CAST2.yardGuard,
      at: guardSpot(ctx.game),
      pose: 'cross_arms',
    });
    // the book in its case on a cargo crate behind the shop
    await ctx.spawnProp('crate', 'crate_cargo', bookSpot(ctx.game));
    await ctx.spawnProp('book', 'briefcase', bookSpot(ctx.game), { lift: 0.8 });
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    {
      id: 'drive',
      text: 'Drive to Royce’s parts shop.',
      trigger: { reach: { at: (ctx) => front(ctx.game, 'parts', 9), r: 9 } },
      auto(ctx) {
        const p = front(ctx.game, 'parts', 9);
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        ctx.game.teleport(p.x, null, p.z, p.heading + Math.PI);
      },
    },
    {
      id: 'guard',
      text: 'Talk to the man at the side gate.',
      trigger: { interact: { at: 'guard', r: 2.6, label: 'talk to him' } },
    },
    {
      id: 'play',
      text: 'Get past the guard.',
      async enter(ctx) {
        say(ctx, 's2.inside.guard.01');
        await ctx.wait(2.2);
        const how = await choose(ctx, {
          kicker: 'Mari',
          title: 'He’s blocking the gate.',
          options: [
            {
              key: 'charm',
              label: 'Charm him',
              hint: 'He walks off to lock up. Slow and sure.',
            },
            {
              key: 'bluff',
              label: '“Royce sent me.”',
              hint: 'He calls Royce. You have until he picks up.',
            },
          ],
        });
        ctx.data.how = how || 'charm';
        ctx.story.state.set('story2.insideWoman.how', ctx.data.how);
        if (ctx.data.how === 'charm') {
          await sayAll(ctx, ['s2.inside.charm.01', 's2.inside.charm.02']);
          // he wanders off round the front to lock the other gate
          ctx.data.guardRun = runner(
            ctx.game,
            ctx.h.guard,
            [front(ctx.game, 'parts', 4, 2), front(ctx.game, 'parts', 5, -14)],
            { speed: 1.3 },
          );
        } else {
          await sayAll(ctx, ['s2.inside.lie.01', 's2.inside.lie.02']);
          ctx.h.guard?.setPose?.('phone_text');
          ctx.data.callT = CALL_S;
        }
      },
      auto(ctx) {
        ctx.story.choiceOpen?.pick('charm');
      },
    },
    {
      id: 'book',
      text: 'Take Royce’s book.',
      onTick(ctx, dt) {
        ctx.data.guardRun?.update(dt);
        if (ctx.data.callT !== undefined) {
          ctx.data.callT -= dt;
          statusPill(
            ctx,
            's2-call',
            `Royce picks up in ${Math.max(0, Math.ceil(ctx.data.callT))}`,
            ctx.data.callT < 10,
          );
        }
      },
      trigger: {
        interact: {
          at: (ctx) => bookSpot(ctx.game),
          r: 2.2,
          label: 'take the book',
        },
      },
      fail: {
        custom: (ctx) =>
          ctx.data.callT !== undefined && ctx.data.callT <= 0
            ? 'Royce picked up.'
            : false,
      },
      exit(ctx) {
        statusPill(ctx, 's2-call', null);
        if (ctx.h.book) ctx.h.book.visible = false;
      },
      auto(ctx) {
        const p = bookSpot(ctx.game);
        ctx.game.teleport(p.x + 0.6, null, p.z + 0.6, 0);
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
      id: 'switch',
      async enter(ctx) {
        await sayAll(ctx, ['s2.inside.book.01']);
        // she slips out to the side lot; the story goes to Nico in his car down the highway
        await switchMid(ctx, 'nico');
        ctx.game.characters?.stage?.('mari', pickup(ctx.game));
        if (ctx.h.nicoCar && !inVehicle(ctx.game))
          ctx.game.enterVehicle(ctx.h.nicoCar);
        say(ctx, 's2.inside.switch.01');
      },
    },
    {
      id: 'pickup',
      text: 'Pick Mari up at the side of the shop.',
      checkpoint: {
        at: (game) => ({ ...nicoWait(game), x: nicoWait(game).x + 3 }),
        restore(ctx) {
          ctx.game.characters?.stage?.('mari', pickup(ctx.game));
          if (ctx.h.nicoCar) ctx.game.enterVehicle(ctx.h.nicoCar);
        },
      },
      trigger: {
        reach: { at: (ctx) => pickup(ctx.game), r: 8, inVehicle: true },
      },
      auto(ctx) {
        const v = inVehicle(ctx.game);
        if (v) placeCar(v, { ...pickup(ctx.game), x: pickup(ctx.game).x + 2 });
        else if (ctx.h.nicoCar) ctx.game.enterVehicle(ctx.h.nicoCar);
      },
    },
    {
      id: 'aboard',
      enter(ctx) {
        say(ctx, 's2.inside.pickup.01');
        // she gets in: Mari follows and rides along (game.characters 'come help')
        ctx.game.characters?.summon?.('mari');
        chaseTruck(ctx);
        setTimeout(() => say(ctx, 's2.inside.chase.01'), 2600);
      },
      trigger: { wait: 1.5 },
    },
    {
      id: 'lose',
      text: 'Lose the Sawgrass truck.',
      waypoint: false,
      onTick(ctx) {
        const d = ctx.dist('truck');
        statusPill(ctx, 's2-lose', `Truck ${Math.round(d)} m`, d < 60);
      },
      until(ctx) {
        const v = ctx.h.truck;
        if (!v || v.disabled || v.health <= 250) return true;
        return ctx.dist('truck') > LOSE_M;
      },
      exit(ctx) {
        statusPill(ctx, 's2-lose', null);
        try {
          ctx.h.truck?.setChaseTarget?.(null);
        } catch (e) {
          /* gone */
        }
        say(ctx, 's2.inside.lost.01');
      },
      auto(ctx) {
        const v = ctx.h.truck;
        const t = carPos(v);
        if (t) placeCar(v, { x: t.x + 260, z: t.z + 40 });
      },
    },
    {
      id: 'vale',
      text: 'Take the book to Vale.',
      async enter(ctx) {
        ctx.data.marina = await useMarina(ctx, false);
      },
      trigger: { reach: { at: () => PLACES.marina, r: 12, inVehicle: true } },
      exit(ctx) {
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        ctx.game.characters?.dismiss?.('mari');
      },
      auto(ctx) {
        const v = inVehicle(ctx.game);
        if (v) placeCar(v, { ...PLACES.marina, x: PLACES.marina.x + 4 });
        else ctx.game.teleport(PLACES.marina.x, null, PLACES.marina.z, 0);
      },
    },
    {
      id: 'end',
      cutscene: (ctx) => {
        const m = ctx.data.marina.spots;
        const mari = ctx.game.characters?.stage?.('mari', {
          ...m.meet,
          y: m.deckY + 0.05,
          x: m.meet.x + Math.cos(m.meet.heading) * 0.9,
          z: m.meet.z - Math.sin(m.meet.heading) * 0.9,
        });
        return pierScene(ctx, {
          id: 's2.inside.end',
          who: 'vale',
          person: CAST.vale,
          props: { book: { prop: 'briefcase', at: [-0.6, 0.05, 0.5, 0.3] } },
          lines: [
            line('s2.inside.end.01', 4.6, 2800),
            line('s2.inside.end.02', 7.8, 3000),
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
              dur: 3.4,
              mm: 55,
              from: { pos: [1.1, 1.7, -1.2], look: 'actor:vale' },
              aperture: 1.7,
            },
            {
              dur: 3.6,
              mm: 65,
              from: { pos: [-1.4, 1.62, -1.6], look: headOf(mari) },
              aperture: 1.8,
            },
          ],
        });
      },
    },
  ],
});
