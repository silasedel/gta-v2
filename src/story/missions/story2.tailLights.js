// Story after the intro, 4: TAIL LIGHTS (Dex; the chase). Somebody in Vale's counting room is skimming: every
// Thursday a gray sedan leaves the bank on the highway with a bag that is not on the books. Dex and Nico watch from
// the laundromat across the street. Run the courier off the road (fast, loud, the bag is all you get), or tail him
// without being made to the drop and see who takes the money (Royce's man: the thread for Inside Woman).
import { defineMission } from '../runner.js';
import { loadCast, setHour, CAST } from './lib/intro.js';
import {
  CAST2,
  HOURS2,
  front,
  playAs,
  routeDriver,
  spawnDriven,
  carPos,
  placeCar,
  statusPill,
  inVehicle,
  runner,
  gated,
} from './lib/story2.js';
import { line, say } from './lib/story2Lines.js';

const ID = 'story2.tailLights';
const PAY = { ram: 1500, tail: 2500 };
const TOO_CLOSE = 18; // m: closer than this for a while and he makes you
const LOST = 260; // m: gone

// the drop: the lot beside Royce's parts shop down the highway
const dropAt = (game) => front(game, 'parts', 9, -4);

function briefScene(ctx) {
  const at = front(ctx.game, 'laundromat', 4, 2);
  return {
    id: 's2.tailLights.brief',
    frame: at,
    player: { at: [-1.1, 0, 0.4, -Math.PI / 2] },
    actors: {
      dex: {
        person: CAST.dex,
        at: [0.4, 0, 0.6, Math.PI / 2],
        pose: 'lean_cross',
      },
    },
    readyMaxMs: 8000,
    shots: [
      {
        dur: 4.6,
        mm: 30,
        from: { pos: [3.5, 2.2, -4.5], look: [-0.3, 1.3, 0.5] },
        to: { pos: [2.6, 1.9, -3.4] },
        aperture: 0.9,
      },
      {
        dur: 5.6,
        mm: 55,
        from: { pos: [-1.6, 1.68, -0.7], look: 'actor:dex' },
        aperture: 1.7,
      },
      {
        dur: 4.4,
        mm: 65,
        from: { pos: [1.3, 1.65, 1.2], look: 'player' },
        aperture: 1.8,
      },
      {
        dur: 4.2,
        mm: 85,
        from: { pos: [1.0, 1.6, -0.6], look: (cs) => bankLook(ctx) },
        aperture: 1.2,
      },
    ],
    lines: [
      line('s2.tailLights.brief.01', 0.8, 2600),
      line('s2.tailLights.brief.02', 3.6, 3800),
      line('s2.tailLights.brief.03', 7.8, 1800),
      line('s2.tailLights.brief.04', 10.4, 3600),
    ],
  };
}

function bankLook(ctx) {
  const b = front(ctx.game, 'bank', 2);
  return [b.x, 1.5, b.z];
}

// the hand-off at the drop: the courier gets out, Royce's man takes the bag, both see Nico too late
function dropScene(ctx) {
  const v = carPos(ctx.h.courier) || dropAt(ctx.game);
  const d = dropAt(ctx.game);
  return {
    id: 's2.tailLights.drop',
    frame: { x: v.x, z: v.z, heading: d.heading },
    actors: {
      courier: {
        person: 'p113',
        at: [1.8, 0, 0.5, -Math.PI / 2],
        pose: 'idle',
      },
      taker: {
        person: CAST2.sawgrass[1],
        at: [3.2, 0, 0.7, Math.PI / 2],
        pose: 'cross_arms',
      },
    },
    props: { bag: { prop: 'case_closed', at: [2.5, 0.0, 0.2, 0.3] } },
    end: { keep: ['courier', 'taker'] },
    readyMaxMs: 6000,
    shots: [
      {
        dur: 3.6,
        mm: 85,
        from: { pos: [-14, 1.5, -9], look: [2.5, 1.2, 0.6] },
        aperture: 1,
      },
      {
        dur: 3.6,
        mm: 55,
        from: { pos: [1.2, 1.6, -2.4], look: 'actor:taker' },
        aperture: 1.6,
      },
    ],
    lines: [
      line('s2.tailLights.stop.01', 0.4, 2600),
      line('s2.tailLights.name.01', 3.6, 3200),
    ],
  };
}

// the choice keys a dev auto-play driver asks for (tools/v2/story/story2_play.mjs --pick)
const testPicks = () => window.__s2?.pick || [];

// Tailing turns into the ram: he hit the sedan, or sat on its bumper until the courier made him and floored it
function switchToRam(ctx, made) {
  ctx.data.how = 'ram';
  ctx.data.closeT = 0;
  ctx.mission.rewards = { money: PAY.ram };
  ctx.story.state.set('story2.tailLights.how', 'ram');
  statusPill(ctx, 's2-tail', null);
  ctx.objective(
    made
      ? 'He made you. Run the gray sedan off the road.'
      : 'Run the gray sedan off the road.',
  );
  ctx.data.drive?.setLead(34);
  say(ctx, 's2.tailLights.ram.01');
}

export default defineMission({
  id: ID,
  title: 'Tail Lights',
  giver: 'Dex',
  requires: gated(['story2.deepWater']),
  start: { marker: true, at: (game) => front(game, 'laundromat', 4, 2) },
  end: { at: (game) => dropAt(game) },
  rewards: { money: PAY.ram },
  async setup(ctx) {
    ctx.mission.rewards = { money: PAY.ram };
    await playAs(ctx, 'nico');
    setHour(ctx.game, HOURS2.tailLights);
    await loadCast([CAST.dex, CAST2.sawgrass[1], 'p113']);
    // Nico's car at the curb in front of the laundromat
    await ctx.spawnVehicle(
      'car',
      'sports',
      front(ctx.game, 'laundromat', 8, -3, Math.PI / 2),
      {
        color: 0x1d2a3a,
      },
    );
  },
  steps: [
    { id: 'brief', cutscene: briefScene },
    // No menu: he is tailed by default; hitting his car (or riding up on his bumper until he makes you) turns it
    // into running him off the road
    {
      id: 'how',
      enter(ctx) {
        ctx.data.how = 'tail';
        ctx.mission.rewards = { money: PAY.tail };
        ctx.story.state.set('story2.tailLights.how', 'tail');
      },
      trigger: () => true,
    },
    {
      id: 'car',
      text: 'Get in the car.',
      trigger: { enterVehicle: 'car' },
      waypoint: 'car',
      auto: (ctx) => ctx.game.enterVehicle(ctx.h.car),
    },
    {
      id: 'chase',
      text: 'Follow the gray sedan.',
      waypoint: 'courier',
      checkpoint: {
        at: (game) => front(game, 'laundromat', 6, 0, Math.PI),
        async restore(ctx) {
          ctx.data.how = ctx.story.state.get('story2.tailLights.how', 'ram');
          ctx.mission.rewards = { money: PAY[ctx.data.how] };
          const c = await ctx.spawnVehicle(
            'car',
            'sports',
            front(ctx.game, 'laundromat', 8, -3, Math.PI / 2),
            { color: 0x1d2a3a },
          );
          ctx.game.enterVehicle(c);
        },
      },
      enter(ctx) {
        const start = front(ctx.game, 'bank', 9, 4, -Math.PI / 2);
        const v = spawnDriven(ctx, 'courier', 'sedan', start);
        if (v?.model?.setColor) v.model.setColor(0x8a8d90);
        ctx.data.h0 = v?.health ?? 1000;
        ctx.data.hitBy = 0;
        ctx.data.chaseT = 0;
        ctx.data.drive =
          v &&
          routeDriver(ctx.game, v, dropAt(ctx.game), { lead: 22, stopR: 10 });
        say(ctx, 's2.tailLights.go.01');
        ctx.data.closeT = 0;
        ctx.objective(
          ctx.data.how === 'ram'
            ? 'Run the gray sedan off the road.'
            : 'Tail the gray sedan to the drop, or run him off the road.',
        );
        if (ctx.data.how === 'ram') {
          ctx.data.drive?.setLead(34);
          setTimeout(() => say(ctx, 's2.tailLights.ram.01'), 3000);
        } else setTimeout(() => say(ctx, 's2.tailLights.tail.01'), 3000);
      },
      onTick(ctx, dt) {
        ctx.data.drive?.update(dt);
        ctx.data.chaseT = (ctx.data.chaseT || 0) + dt;
        if (ctx.data.how === 'tail') {
          // only his hits count (a scrape on his own is not a choice), and he needs a few seconds to pull away
          // before riding his bumper means anything
          const v = ctx.h.courier;
          const hp = v?.health ?? ctx.data.h0;
          const lost = (ctx.data.lastHp ?? hp) - hp;
          ctx.data.lastHp = hp;
          if (lost > 0 && ctx.dist('courier') < 9) ctx.data.hitBy += lost;
          const hit = ctx.data.hitBy > ctx.data.h0 * 0.15;
          const made = ctx.data.chaseT > 8 && ctx.data.closeT > 3;
          if (hit || made) switchToRam(ctx, !hit);
        }
        if (ctx.data.how !== 'tail') return;
        const d = ctx.dist('courier');
        statusPill(
          ctx,
          's2-tail',
          `Distance ${Math.round(d)} m`,
          d < TOO_CLOSE + 6 || d > LOST - 60,
        );
        if (d < TOO_CLOSE) {
          ctx.data.closeT += dt;
          if (!ctx.data.warnedClose) {
            ctx.data.warnedClose = true;
            say(ctx, 's2.tailLights.close.01');
          }
        } else {
          ctx.data.closeT = Math.max(0, ctx.data.closeT - dt * 0.5);
          if (d > TOO_CLOSE + 15) ctx.data.warnedClose = false;
        }
        if (d > LOST - 70 && !ctx.data.warnedFar) {
          ctx.data.warnedFar = true;
          say(ctx, 's2.tailLights.far.01');
        }
      },
      until(ctx) {
        const v = ctx.h.courier;
        if (!v) return true;
        if (ctx.data.how === 'ram') {
          const hit =
            v.health < ctx.data.h0 * 0.6 || v.disabled || v.health <= 0;
          if (hit) ctx.data.drive?.stop();
          return hit || ctx.data.drive?.arrived;
        }
        return ctx.data.drive?.arrived;
      },
      fail: {
        escaped: {
          target: 'courier',
          dist: LOST,
          text: 'The courier got away.',
        },
      },
      exit(ctx) {
        statusPill(ctx, 's2-tail', null);
      },
      // dev auto-play: ride along at a safe distance; ram mode damages the car
      auto(ctx) {
        const v = ctx.h.courier;
        const t = carPos(v);
        const me = inVehicle(ctx.game);
        if (!t || !me) return;
        if (ctx.data.how === 'ram' || testPicks().includes('ram')) {
          v.health = ctx.data.h0 * 0.4;
          ctx.data.hitBy = ctx.data.h0;
          return;
        }
        // jump the courier along his route (the software renderer is too slow to watch it drive)
        const D = ctx.data.drive;
        const k = Math.min(D.path.length - 1, D.i + 3);
        placeCar(v, { ...D.path[k], heading: v.heading });
        D.i = k;
        // and Nico 40 m behind him along the road (never on top of him)
        const at = D.path[k];
        const prev = D.path[Math.max(0, k - 1)];
        let dx = at.x - prev.x;
        let dz = at.z - prev.z;
        const len = Math.hypot(dx, dz);
        if (len < 1) {
          dx = Math.sin(v.heading || 0);
          dz = Math.cos(v.heading || 0);
        } else {
          dx /= len;
          dz /= len;
        }
        placeCar(me, {
          x: at.x - dx * 40,
          z: at.z - dz * 40,
          heading: Math.atan2(dx, dz),
        });
      },
    },
    {
      id: 'drop',
      async enter(ctx) {
        if (ctx.data.how !== 'tail') {
          say(ctx, 's2.tailLights.wreck.01');
          return;
        }
        await ctx.cutscene(dropScene(ctx));
        // the two of them run for it once he is out of the car; the bag stays on the hood
        const v = carPos(ctx.h.courier) || dropAt(ctx.game);
        const away = front(ctx.game, 'parts', -18, 30);
        for (const n of ['courier', 'taker']) {
          if (!ctx.h[n]) continue;
          ctx.data['run_' + n] = runner(
            ctx.game,
            ctx.h[n],
            [{ x: v.x, z: v.z }, away],
            {
              speed: 5.8,
            },
          );
        }
      },
    },
    {
      id: 'bag',
      text: 'Take the bag.',
      onTick(ctx, dt) {
        ctx.data.run_courier?.update(dt);
        ctx.data.run_taker?.update(dt);
      },
      trigger: {
        interact: {
          at: (ctx) => carPos(ctx.h.courier) || dropAt(ctx.game),
          r: 3.6,
          label: 'take the bag',
        },
      },
      exit(ctx) {
        say(ctx, 's2.tailLights.bag.01');
        if (ctx.data.how === 'tail') ctx.story.state.set('skimmer.royce', true);
      },
      auto(ctx) {
        if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
        const t = carPos(ctx.h.courier) || dropAt(ctx.game);
        ctx.game.teleport(t.x + 2.5, null, t.z + 0.5, 0);
        setTimeout(
          () =>
            dispatchEvent(
              new KeyboardEvent('keydown', { code: 'KeyE', key: 'e' }),
            ),
          500,
        );
      },
    },
    { id: 'out', trigger: { wait: 3.4 } },
  ],
});
