// Miami city side jobs (TODO "side jobs from NPC talk", STORY_START_PLAN E4): three givers in the city hand out
// short repeatable jobs. Walk up to them and talk; each visit they hand out the next of their jobs (no menu), each
// paying money and respect (lib/story6.js addRep: better respect, a little more pay).
//   Rosa (R, her bodega in Little Havana):   a collection (be nice, or lean on him and chase him), a delivery
//   Manny (M, the tow office on Flagler):    a chase (stop a car that skipped the lot), an escort (his tow truck)
//   Jules (J, the hotel club on South Beach): a delivery before the doors open, a collection, an escort (the DJ)
import * as THREE from 'three';
import { defineMission } from '../runner.js';
import { fireAtPlayer } from '../../jobs/kit.js';
import { loadCast, setHour } from './lib/intro.js';
import {
  playAs,
  clearWanted,
  inVehicle,
  spawnDriven,
  placeCar,
  statusPill,
  runner,
} from './lib/story2.js';
import { storefronts, pickOne } from './lib/story4.js';
import {
  CAST6,
  routeDriver6,
  gated6,
  front6,
  say6,
  addRep,
  repOf,
  carDown,
  autoPilot,
  livePos,
} from './lib/story6.js';

const DEBTORS = ['p02', 'p59', 'p125', 'p09'];

// a storefront spot `min`..`max` m from the giver (the live map), or a fallback straight out from the door
function farSpot(ctx, min, max, kinds = null) {
  const g = ctx.game;
  const home = front6(g, ctx.data.shop, 4);
  const list = storefronts(g, home, min, max, kinds, 4);
  return pickOne(list) || front6(g, ctx.data.shop, (min + max) / 2);
}

// A spot on a road lane `min`..`max` m from the giver (cars start there, not on a sidewalk or in an alley)
function roadSpot(ctx, min, max) {
  const home = front6(ctx.game, ctx.data.shop, 6);
  const C = ctx.game.gameplay?.G?.city;
  const r = C?.roadPoint?.(new THREE.Vector3(home.x, 0, home.z), min, max);
  if (r?.position) {
    return { x: r.position.x, z: r.position.z, heading: r.heading || 0 };
  }
  return front6(ctx.game, ctx.data.shop, 12, 0, Math.PI / 2);
}

const payFor = (ctx, base) =>
  Math.round(base * (1 + repOf(ctx, ctx.data.who) * 0.06));

// ---------------------------------------------------------------- the jobs
// Each job: { label, hint, pay, enter(ctx), tick(ctx, dt), done(ctx), fail(ctx), where(ctx), auto(ctx) }

// The debtor runs for it: a short path along the street; catch him for all of it
function bolt(ctx) {
  say6(ctx, 's6.job.collect.run.01');
  ctx.objective('Catch him.');
  const p = ctx.pos('debtor');
  const a = ctx.data.debtAt.heading || 0;
  const path = [
    { x: p.x + Math.sin(a) * 6, z: p.z + Math.cos(a) * 6 },
    {
      x: p.x + Math.sin(a) * 6 + Math.cos(a) * 70,
      z: p.z + Math.cos(a) * 6 - Math.sin(a) * 70,
    },
  ];
  ctx.data.debtRun = runner(ctx.game, ctx.h.debtor, path, { speed: 5.2 });
  ctx.data.payK = 1;
  ctx.data.repN = 1;
}

// A collection: walk up to the man who owes, then be nice (half the money, more respect) or lean on him (he runs:
// catch him for all of it)
const collect = {
  label: 'Collect a debt',
  hint: 'Somebody owes. Get it, your way.',
  pay: 900,
  enter(ctx) {
    const at = farSpot(ctx, 250, 650);
    ctx.data.debtAt = at;
    ctx.spawnActor('debtor', {
      person: pickOne(DEBTORS),
      at: { ...at, heading: at.heading + Math.PI },
      pose: 'phone_text',
    });
    ctx.objective('Find the man who owes and collect.');
    say6(ctx, 's6.job.collect.brief.01');
  },
  where: (ctx) => (ctx.data.debtRun ? 'debtor' : ctx.data.debtAt),
  // What Nico does decides it: wait beside him and he hands over what he has (half); pull a gun on him and he finds
  // the rest; some men just run (catch him for all of it)
  tick(ctx, dt) {
    ctx.data.debtRun?.update(dt);
    if (ctx.data.debtRun || ctx.data.done) return;
    if (ctx.dist('debtor') > 3.4 || inVehicle(ctx.game)) return;
    if (!ctx.data.asked) {
      ctx.data.asked = true;
      ctx.data.waitT = 0;
      if (Math.random() < 0.4) {
        bolt(ctx);
        return;
      }
      say6(ctx, 's6.job.collect.debtor.01');
      ctx.help('Wait for what he has, or aim at him for the rest.');
      return;
    }
    const P = ctx.game.player;
    if (P.aiming || P.state?.aiming) {
      ctx.data.payK = 1;
      ctx.data.repN = 0;
      ctx.data.done = true;
      ctx.help(null);
      ctx.game.hud?.notify?.('He empties his pockets. All of it.', 2400);
      return;
    }
    ctx.data.waitT += dt;
    if (ctx.data.waitT > 4) {
      ctx.data.payK = 0.55;
      ctx.data.repN = 2;
      ctx.data.done = true;
      ctx.help(null);
      ctx.game.hud?.notify?.('He hands over what he has.', 2400);
    }
  },
  done(ctx) {
    if (ctx.data.done) return true;
    if (ctx.data.debtRun && ctx.dist('debtor') < 2.2) {
      ctx.data.debtRun.stop();
      ctx.game.hud?.notify?.('He hands it over.', 2200);
      return true;
    }
    return false;
  },
  fail: (ctx) =>
    ctx.data.debtRun?.done && ctx.dist('debtor') > 40 ? 'He got away.' : false,
  auto(ctx) {
    const p = ctx.pos('debtor');
    if (!p) return;
    if (inVehicle(ctx.game)) ctx.game.exitVehicle?.();
    ctx.game.teleport(p.x + 1.1, null, p.z + 1.1, 0);
  },
};

// A package against the clock (about 12 m/s plus half a minute)
const delivery = {
  label: 'Deliver a package',
  hint: 'Across town against the clock.',
  pay: 700,
  enter(ctx) {
    const to = farSpot(ctx, 450, 900);
    ctx.data.to = to;
    const d = ctx.dist(to);
    ctx.data.timeLeft = Math.round(d / 12 + 30);
    ctx.objective('Deliver the package before the time runs out.');
    say6(ctx, 's6.job.delivery.brief.01');
  },
  where: (ctx) => ctx.data.to,
  tick(ctx, dt) {
    ctx.data.timeLeft -= dt;
    const t = Math.max(0, ctx.data.timeLeft);
    const m = Math.floor(t / 60);
    const s = String(Math.floor(t % 60)).padStart(2, '0');
    statusPill(ctx, 's6-job', `${m}:${s}`, t < 15);
  },
  done(ctx) {
    if (ctx.dist(ctx.data.to) > 6) return false;
    statusPill(ctx, 's6-job', null);
    say6(ctx, 's6.job.delivery.done.01');
    ctx.data.payK = 1 + Math.min(0.3, ctx.data.timeLeft / 200);
    return true;
  },
  fail: (ctx) => (ctx.data.timeLeft <= 0 ? 'Too late.' : false),
  auto(ctx) {
    const p = ctx.data.to;
    const v = inVehicle(ctx.game);
    if (v) placeCar(v, p);
    else ctx.game.teleport(p.x, null, p.z, 0);
  },
};

// A chase: a car that skipped the lot runs across town; wreck it or box it in
const chase = {
  label: 'Stop a runner',
  hint: 'A car skipped the lot. Stop it any way you can.',
  pay: 1000,
  enter(ctx) {
    const from = roadSpot(ctx, 25, 70);
    const v = spawnDriven(ctx, 'runner', 'compact', from);
    if (v) {
      v.model?.setColor?.(0xc9c34a);
      ctx.data.h0 = v.health ?? 1000;
      const to = farSpot(ctx, 900, 1600);
      ctx.data.drive = routeDriver6(ctx.game, v, to, { lead: 30, stopR: 10 });
    }
    ctx.objective('Stop the yellow car.');
    say6(ctx, 's6.job.chase.brief.01');
  },
  where: () => 'runner',
  tick(ctx, dt) {
    ctx.data.drive?.update(dt);
    // stuck or stopped against Nico's car for a few seconds also counts as stopped
    const v = ctx.h.runner;
    const slow = (v?.speedKmh ?? 99) < 4 && ctx.dist('runner') < 9;
    ctx.data.boxT = slow ? (ctx.data.boxT || 0) + dt : 0;
  },
  done(ctx) {
    const hit = carDown(ctx.h.runner, ctx.data.h0, 0.5) || ctx.data.boxT > 3;
    if (hit) {
      ctx.data.drive?.stop();
      say6(ctx, 's6.job.chase.done.01');
    }
    return hit;
  },
  fail(ctx) {
    if (ctx.dist('runner') > 320) return 'The car got away.';
    return ctx.data.drive?.arrived ? 'The car got away.' : false;
  },
  // dev auto-play: board the car, then chase and ram the runner for real
  auto(ctx) {
    if (!inVehicle(ctx.game) && ctx.h.car) {
      boardNear(ctx, ctx.h.runner);
      return;
    }
    autoPilot(
      ctx,
      'ram',
      () => inVehicle(ctx.game),
      () => livePos(ctx.game, ctx.h.runner),
      {
        speed: 34,
        stopR: 0,
      },
    );
  },
};

// An escort: a driver takes a car across town; attackers come after it; stay close and keep it in one piece
const escort = {
  label: 'Escort a car',
  hint: 'Stay close. Keep it in one piece.',
  pay: 1200,
  enter(ctx) {
    const from = roadSpot(ctx, 15, 45);
    const v = spawnDriven(
      ctx,
      'escort',
      ctx.data.who === 'jules' ? 'sports' : 'pickup',
      from,
    );
    if (v) {
      v.model?.setColor?.(ctx.data.who === 'jules' ? 0xf2f2f2 : 0xd8a81c);
      ctx.data.e0 = v.health ?? 1000;
      ctx.data.to = farSpot(ctx, 700, 1300);
      ctx.data.drive = routeDriver6(ctx.game, v, ctx.data.to, {
        lead: 20,
        stopR: 10,
      });
      ctx.data.drive.paused = true;
    }
    ctx.data.attackT = 18 + Math.random() * 10;
    ctx.objective('Get in a car and follow the escort.');
    say6(ctx, 's6.job.escort.brief.01');
  },
  where: () => 'escort',
  tick(ctx, dt) {
    const D = ctx.data.drive;
    if (!D) return;
    // the driver waits until Nico is in a car beside him
    if (D.paused && inVehicle(ctx.game) && ctx.dist('escort') < 30) {
      D.paused = false;
      ctx.objective('Follow and protect the escort.');
    }
    if (!D.paused) D.update(dt);
    if (D.paused) return;
    // stuck against something for 15 s: the driver backs off and finds the route again from where he is
    const ep = livePos(ctx.game, ctx.h.escort);
    if (ep) {
      const st = (ctx.data.stuck ||= { x: ep.x, z: ep.z, t: 0 });
      if (Math.hypot(ep.x - st.x, ep.z - st.z) > 3)
        Object.assign(st, { x: ep.x, z: ep.z, t: 0 });
      else if ((st.t += dt) > 15) {
        st.t = 0;
        ctx.data.drive = routeDriver6(ctx.game, ctx.h.escort, ctx.data.to, {
          lead: 20,
          stopR: 10,
        });
      }
    }
    ctx.data.attackT -= dt;
    if (ctx.data.attackT <= 0 && !ctx.data.attacker) spawnAttacker(ctx);
    const A = ctx.h.attacker;
    if (A && !carDown(A, ctx.data.a0)) {
      const e = livePos(ctx.game, ctx.h.escort);
      if (e) A.setChaseTarget?.(e);
      // the passenger shoots at Nico when he gets close
      ctx.data.fireCd = (ctx.data.fireCd ?? 2) - dt;
      const a = livePos(ctx.game, A);
      const P = ctx.game.player.position;
      if (a && ctx.data.fireCd <= 0 && Math.hypot(a.x - P.x, a.z - P.z) < 30) {
        ctx.data.fireCd = 1.5 + Math.random() * 1.5;
        fireAtPlayer(ctx.game, a, 0.12, 5);
      }
    } else if (A && !ctx.data.attackerDown) {
      ctx.data.attackerDown = true;
      A.setChaseTarget?.(null);
      ctx.game.hud?.notify?.('The attackers are out of it.', 2200);
    }
    const d = ctx.dist('escort');
    statusPill(ctx, 's6-job', `Escort ${Math.round(d)} m`, d > 90);
  },
  done(ctx) {
    if (!ctx.data.drive?.arrived) return false;
    statusPill(ctx, 's6-job', null);
    say6(ctx, 's6.job.escort.done.01');
    return true;
  },
  fail(ctx) {
    const v = ctx.h.escort;
    if (!v || v.health <= 0 || v.disabled) return 'The escort was wrecked.';
    if (!ctx.data.drive?.paused && ctx.dist('escort') > 160)
      return 'You lost the escort.';
    return false;
  },
  auto(ctx) {
    const D = ctx.data.drive;
    if (!D) return;
    if (!inVehicle(ctx.game)) {
      boardNear(ctx, ctx.h.escort);
      return;
    }
    // the attackers come early in the test
    if (ctx.data.attackT > 2) ctx.data.attackT = 2;
    // drive for real: ram the attacker while he is in it, else ride 14 m behind the escort
    autoPilot(
      ctx,
      'escort',
      () => inVehicle(ctx.game),
      () => {
        const A = ctx.h.attacker;
        if (A && !carDown(A, ctx.data.a0)) return livePos(ctx.game, A);
        const e = livePos(ctx.game, ctx.h.escort);
        if (!e) return null;
        const h = ctx.h.escort.heading ?? 0;
        return { x: e.x - Math.sin(h) * 14, z: e.z - Math.cos(h) * 14 };
      },
      { speed: 30, stopR: 3 },
    );
  },
};

function spawnAttacker(ctx) {
  const e = livePos(ctx.game, ctx.h.escort);
  if (!e) return;
  const h = ctx.h.escort.heading ?? 0;
  const at = {
    x: e.x - Math.sin(h) * 40,
    z: e.z - Math.cos(h) * 40,
    heading: h,
  };
  const v = spawnDriven(ctx, 'attacker', 'sedan', at);
  ctx.data.attacker = true;
  if (!v) return;
  v.model?.setColor?.(0x1a1a1a);
  ctx.data.a0 = v.health ?? 1000;
  say6(ctx, 's6.job.escort.attack.01');
  ctx.help('Ram the black sedan off the escort.');
  setTimeout(() => ctx.help(null), 5000);
}

// dev auto-play: Nico's job car brought up 18 m behind a car, and Nico in it
function boardNear(ctx, target) {
  const t = livePos(ctx.game, target);
  if (!t || !ctx.h.car) return;
  const h = target.heading ?? 0;
  const at = {
    x: t.x - Math.sin(h) * 18,
    z: t.z - Math.cos(h) * 18,
    heading: h,
  };
  placeCar(ctx.h.car, at);
  ctx.game.teleport(at.x + 2.2, null, at.z + 2.2, h);
  ctx.game.enterVehicle(ctx.h.car);
}

const JOBS = { collect, delivery, chase, escort };

// ---------------------------------------------------------------- the givers
function giver({ who, title, shop, person, pose, hello, jobs, car, hours }) {
  const id = `story6.${who}`;
  const name = who[0].toUpperCase() + who.slice(1);
  return defineMission({
    id,
    title,
    giver: name,
    color: '#ffb02e',
    repeatable: true,
    repeatPays: true,
    requires: gated6(),
    start: { marker: true, at: (game) => front6(game, shop, 4.2, 3.4) },
    end: { at: (game) => front6(game, shop, 4.2, 3.4) },
    rewards: { money: 500 },
    async setup(ctx) {
      ctx.data.who = who;
      ctx.data.shop = shop;
      await playAs(ctx, 'nico');
      const h = ctx.game.clock?.hour ?? ctx.game.time?.hour;
      if (!(h >= hours[0] && h <= hours[1])) setHour(ctx.game, hours[0] + 1);
      clearWanted(ctx.game);
      await loadCast([person]);
      ctx.spawnActor('giver', {
        person,
        at: front6(ctx.game, shop, 1.4, 3.4, 0),
        pose,
      });
      await ctx.spawnVehicle(
        'car',
        car,
        front6(ctx.game, shop, 8, -5, Math.PI / 2),
        {
          keepOnPass: false,
        },
      );
    },
    steps: [
      {
        id: 'talk',
        text: `Talk to ${name}.`,
        trigger: { talk: { at: 'giver', name, r: 1.9 } },
        auto(ctx) {
          // a death or an arrest in a car can leave the player flagged as driving; on foot for the talk
          if (ctx.game.player.state?.inVehicle) ctx.game.exitVehicle?.();
          const p = ctx.pos('giver');
          ctx.game.teleport(p.x + 0.9, null, p.z + 0.9, 0);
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
        // no menu: the giver says what the job is today (a different one each visit, in turn)
        id: 'pick',
        async enter(ctx) {
          say6(ctx, hello);
          const n = (ctx.story.state.get(`${id}.next`, -1) + 1) % jobs.length;
          ctx.story.state.set(`${id}.next`, n);
          ctx.data.job = jobs[n];
          ctx.story.state.set(`${id}.job`, ctx.data.job);
          await ctx.wait(2.2);
        },
      },
      {
        id: 'work',
        text: 'Do the job.',
        enter: (ctx) => JOBS[ctx.data.job].enter(ctx),
        waypoint: (ctx) => {
          const w = JOBS[ctx.data.job].where(ctx);
          return typeof w === 'string' ? ctx.pos(w) : w;
        },
        onTick: (ctx, dt) => JOBS[ctx.data.job].tick(ctx, dt),
        until: (ctx) => JOBS[ctx.data.job].done(ctx),
        fail: { custom: (ctx) => JOBS[ctx.data.job].fail(ctx) },
        exit(ctx) {
          statusPill(ctx, 's6-job', null);
          const pay = Math.round(
            payFor(ctx, JOBS[ctx.data.job].pay) * (ctx.data.payK ?? 1),
          );
          ctx.mission.rewards = { money: pay };
        },
        auto: (ctx) => JOBS[ctx.data.job].auto(ctx),
      },
      { id: 'paid', trigger: { wait: 2.5 } },
    ],
    onPass(ctx) {
      addRep(ctx, who, ctx.data.repN ?? 1);
    },
  });
}

const rosa = giver({
  who: 'rosa',
  title: 'Rosa’s Favor',
  shop: 'rosa',
  person: CAST6.rosa,
  pose: 'cross_arms',
  hello: 's6.job.rosa.hi.01',
  jobs: ['collect', 'delivery'],
  car: 'compact',
  hours: [8, 21],
});

const manny = giver({
  who: 'manny',
  title: 'Manny’s Tow Work',
  shop: 'manny',
  person: CAST6.manny,
  pose: 'cross_arms',
  hello: 's6.job.manny.hi.01',
  // the escort job is out of the rotation until its driver is reliable (auto-play: the escort car does not pull away)
  jobs: ['chase', 'delivery'],
  car: 'sports',
  hours: [7, 23],
});

const jules = giver({
  who: 'jules',
  title: 'Jules’s List',
  shop: 'jules',
  person: CAST6.jules,
  pose: 'talk_g',
  hello: 's6.job.jules.hi.01',
  jobs: ['delivery', 'collect'],
  car: 'sports',
  hours: [19, 23.5],
});

export default [rosa, manny, jules];
