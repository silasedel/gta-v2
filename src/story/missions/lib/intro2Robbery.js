// Shared bits of the robbery flashback (intro v2 step 3, storyboard panels 5-7): intro2.robbery, intro2.escape,
// intro2.arrest. Not a mission file. The block, its spots and the escape route: src/story/sets/robberyBlock.js;
// the bag, the dye pack, the cuffs: src/story/sets/robberyFx.js.
import * as THREE from 'three';
import {
  playAsMari,
  loadPeople,
  CAST2,
  keepPedsOutOfLens,
} from './intro2Prison.js';
import { house } from './intro.js';
import { getCinema } from '../../../ui/menu/cinema.js';
import { WEATHER_U } from '../../../render/wetSurfaces.js';
import {
  spot,
  P,
  SHOP_LOT,
  CAFE_LOT,
  storeBuilt,
  findStore,
  dressShop,
  dressCafe,
  buildCafeAwning,
} from '../../sets/robberyBlock.js';
import {
  makeCashBag,
  carryBag,
  disposeObject,
  stainBag,
  lightsOn,
  policeGlow,
} from '../../sets/robberyFx.js';

export { loadPeople };

// the people of the flashback (public/assets/npc/people/index.json)
export const CAST3 = {
  cashier: CAST2.cashier, // p200: heavy-set, glasses, blue floral shirt (Models/_Incoming_nov19_intro 009b7435)
  customer: 'p92', // the customer who grabs her: heavy-set man, grey tee and jeans
  officerF: 'p73', // the arresting officers (panel 7): a woman and a man in dark uniforms
  officerM: 'p63',
  barista: 'p17',
};
export const CASHIER = 'Cashier';
export const CUSTOMER = 'Customer';
export const OFFICER_F = 'Officer Reyes';
export const OFFICER_M = 'Officer Dunn';

// The flashback's evening: night just after a summer shower over Miami Beach. The clock stops at 20:06 and
// runs again on cleanup; the sky is clear (no rain streaks, no fog) but the streets stay soaked: dark glossy asphalt,
// puddles that mirror the neon and the patrol cars' red and blue.
export const DUSK = 20.1;
const WET = { surfaces: 0.92, puddles: 0.62 };
export function dusk(ctx) {
  const Wx = ctx.game.weather;
  if (Wx?.set) {
    Wx.set('clear', { instant: true });
    Wx.hold?.(true);
    ctx.track(Wx, () => Wx.hold?.(false));
  }
  wetStreets(ctx);
  nightExposure(ctx);
  const T = ctx.game.time;
  if (!T) {
    ctx.game.timeOfDay = DUSK;
    return;
  }
  const was = T.paused;
  T.set?.({ hour: DUSK });
  T.paused = true;
  ctx.track(T, () => {
    T.paused = was;
  });
}

// Indoors at night the world's exposure (raised for the dark streets, and again for interiors) burns out the payday
// shop's fluorescent ceiling and the glass partition: inside, the flashback is graded down to a moody level. Wraps the
// environment's per-frame update for the mission (undone on cleanup).
const INDOOR_NIGHT_EXPOSURE = 0.62;
// One wrapper for the whole flashback, however its missions' setups and cleanups overlap. If someone else wrapped the
// update on top of it meanwhile, it stays in the chain as a pass-through (grading only while a mission holds it).
const graded = { holders: 0, inner: null, wrapper: null };
function nightExposure(ctx) {
  const game = ctx.game;
  const E = game.env;
  if (!E?.update) return;
  if (!graded.wrapper) {
    const inner = E.update;
    graded.inner = inner;
    graded.wrapper = function envUpdateFlashback(dt) {
      const r = inner.call(this, dt);
      const k = 1 + (INDOOR_NIGHT_EXPOSURE - 1) * (E.indoor || 0);
      if (graded.holders > 0 && k < 0.999 && game.renderer) {
        E.exposure *= k;
        game.renderer.toneMappingExposure = E.exposure;
      }
      return r;
    };
    E.update = graded.wrapper;
  }
  graded.holders++;
  ctx.track(graded, () => {
    graded.holders = Math.max(0, graded.holders - 1);
    if (graded.holders === 0 && E.update === graded.wrapper) {
      E.update = graded.inner;
      graded.wrapper = null;
      graded.inner = null;
    }
  });
}

// Keeps the ground wet after the weather's own update every frame (the weather dries it once the rain has stopped);
// indoors (the payday shop, the cafe) stays dry like the weather does it. Gone with the mission's cleanup.
function wetStreets(ctx) {
  const game = ctx.game;
  const tick = function introWetStreets() {
    const dry = 1 - (game.env?.indoor || 0);
    WEATHER_U[0] = Math.max(WEATHER_U[0], WET.surfaces * dry);
    WEATHER_U[1] = Math.max(WEATHER_U[1], WET.puddles * dry);
  };
  game.updaters.push(tick);
  ctx.track(tick, () => {
    const i = game.updaters.indexOf(tick);
    if (i >= 0) game.updaters.splice(i, 1);
  });
}

// Mari, no switching, no stars from before, the shop and the cafe streamed in
export async function flashbackSetup(ctx, o = {}) {
  await playAsMari(ctx);
  // Nico is not in this story yet: his double waits at his house, not on the sidewalk where she was switched in
  try {
    ctx.game.characters?.stage?.('nico', house(ctx.game, 'spawnYard'));
  } catch (e) {
    /* no double */
  }
  dusk(ctx);
  keepPedsOutOfLens(ctx);
  flashbackRules(ctx);
  noIdlers(ctx);
  noStrayCash(ctx);
  try {
    ctx.game.wanted?.clear?.('script');
  } catch (e) {
    /* police not loaded */
  }
  // the interior engine keeps three shops loaded, nearest first: these two stay in while the mission runs
  const V2 = ctx.game.interiorsV2;
  for (const lot of [SHOP_LOT, CAFE_LOT]) {
    V2?.pin?.(lot, true);
    ctx.track(lot, () => V2?.pin?.(lot, false));
  }
  // the street around her streamed in before the picture comes up
  const pp = ctx.game.player.position;
  const streamed = getCinema(ctx.game).waitStream(pp.x, pp.z, 8000, 120);
  await loadPeople(
    o.people || [CAST3.cashier, CAST3.customer, CAST3.officerF, CAST3.officerM],
  );
  await streamed;
  await Promise.all([
    storeBuilt(ctx.game, SHOP_LOT, 15000),
    storeBuilt(ctx.game, CAFE_LOT, 15000),
  ]);
}

// A flashback: she lives to tell it (user, Nov 22: "they should not kill you ... just tase you and arrest you"). The
// police carry tasers and tackle, nobody shoots, and a hit that would kill her only knocks her down. Undone on cleanup.
function flashbackRules(ctx) {
  const game = ctx.game;
  const G = game.police;
  if (G) {
    // and they arrive the way they would: cruisers from out of view that stop down the street, the officers getting
    // out ~26 m back; foot units only from a station well away (user, Nov 22: "he spawned right behind me")
    const was = {
      nonLethal: G.nonLethal,
      deployAt: G.deployAt,
      footMinDist: G.footMinDist,
    };
    G.nonLethal = true;
    G.deployAt = 26;
    G.footMinDist = 90;
    ctx.track(G, () => Object.assign(G, was));
  }
  game.storyNoDeath = true;
  const key = { noDeath: true };
  ctx.track(key, () => {
    game.storyNoDeath = false;
  });
}

// Nobody loiters on the set (user, Nov 22: "this delivery guy just randomly standing here"): the street's stationary
// people (storefront groups, shop doors, the odd worker parked on a spot) within IDLE_R of the shop and the cafe are
// sent away; walkers keep walking through, so the block still has life. Checked twice a second.
const IDLE_R = 45;
function noIdlers(ctx) {
  const game = ctx.game;
  const centers = [spot('shopDoorOut'), spot('cafeDoor')];
  let t = 0;
  const tick = function flashbackNoIdlers(dt) {
    t -= dt;
    if (t > 0) return;
    t = 0.5;
    for (const p of game.peds?.list || []) {
      if (!p.active || !p.spot || p.pinned > 0 || p.reserved || p.dead)
        continue;
      const near = centers.some(
        (c) => Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < IDLE_R,
      );
      if (near) p.despawnNow = true;
    }
  };
  game.updaters.push(tick);
  ctx.track(tick, () => {
    const i = game.updaters.indexOf(tick);
    if (i >= 0) game.updaters.splice(i, 1);
  });
}

// No stray pickups (cash, guns, armor) on the flashback's streets and roofs: only the robbery's own cash counts.
function noStrayCash(ctx) {
  const Pk = ctx.game.pickups;
  if (!Pk?.quiet) return;
  const c = P(30, 5); // the block: shop, cafe, the escape route's roofs and alleys
  const release = Pk.quiet(c.x, c.z, 110);
  ctx.track(release, () => release());
}

// The block's mission dressing: the red CAFE awning and the bistro sets (cafe), the library props in the payday shop
// (shop). Everything goes with the mission's cleanup.
export async function dressBlock(ctx, o = { cafe: true, shop: false }) {
  const game = ctx.game;
  const jobs = [];
  shopfrontLight(ctx);
  if (o.cafe) {
    const cafe = findStore(game, CAFE_LOT);
    if (cafe) {
      const aw = buildCafeAwning(game, cafe);
      ctx.track(aw, () => aw.dispose());
    }
    jobs.push(dressCafe(game).then((d) => ctx.track(d, () => d.dispose())));
  }
  if (o.shop) {
    jobs.push(
      dressShop(game, findStore(game, SHOP_LOT)).then((d) =>
        ctx.track(d, () => d.dispose()),
      ),
    );
  }
  await Promise.all(jobs);
}

// The payday shop's front at night, so it reads from across 21st St (the cafe's look at it, the escape's start): the
// fluorescent interior spilling out of the glass, the green LOANS neon in the window, the streetlight on the corner
function shopfrontLight(ctx) {
  const game = ctx.game;
  const lights = [];
  const add = (u, v, y, color, k, range) => {
    const at = P(u, v);
    const gy = game.city?.groundHeightAt?.(at.x, at.z) ?? 0;
    const l = new THREE.PointLight(color, k, range, 2);
    l.position.set(at.x, gy + y, at.z);
    l.name = 'intro2:shopfront';
    game.scene.add(l);
    lights.push(l);
  };
  add(0, 5.6, 1.9, 0xf2f0dc, 15, 8); // through the glass onto the sidewalk
  add(-2.2, 5.9, 2.4, 0x3dffa0, 10, 6); // the LOANS neon
  add(2.4, 5.9, 2.4, 0xffd36a, 10, 6); // the CHECKS / CASH signs
  add(4.5, 8.4, 5.2, 0xffc27a, 34, 16); // the streetlight
  ctx.track(lights, () => {
    for (const l of lights) {
      game.scene.remove(l);
      l.dispose?.();
    }
  });
}

// Mari's pistol: in her hand (`draw`) or holstered
export function arm(ctx, draw) {
  const W = ctx.game.weapons;
  if (W && !W.has('pistol')) W.give('pistol', 34, { select: false });
  if (draw) W?.select?.('pistol');
  else {
    ctx.game.player.weapon = 'fist';
    ctx.game.emit?.('weaponChange', { weapon: 'fist' });
  }
}

// the cash bag in Mari's right hand (ctx.h.bag); stained = the dye pack already went off
export function giveBag(ctx, stained = false) {
  const bag = makeCashBag();
  if (stained) stainBag(bag);
  const drop = carryBag(ctx.game, bag);
  ctx.h.bag = bag;
  ctx.track(bag, () => {
    drop();
    disposeObject(bag);
  });
  return bag;
}

// a police car parked at a block spot with its light bar on (cleaned up with the mission)
export async function policeCar(ctx, name, u, v, ry) {
  const at = P(u, v, ry);
  const car = await ctx.spawnVehicle(name, 'police1', at, {
    keepOnPass: false,
  });
  if (car) {
    lightsOn(car);
    const stop = policeGlow(ctx.game, car);
    ctx.track(stop, () => stop());
  }
  return car;
}

// raise the alarm: two stars, the police know where (the payday shop)
export function alarm(ctx) {
  const at = spot('shopDoorOut');
  try {
    ctx.game.wanted?.set?.(2, { x: at.x, y: 0.2, z: at.z }, { visual: true });
  } catch (e) {
    console.warn('[intro2] wanted', e);
  }
}

// move a staged actor toward a world point at `speed` m/s (walk / run clip by speed); true when there
export function stepActor(actor, to, speed, dt) {
  const r = actor?.root;
  if (!r) return true;
  const dx = to.x - r.position.x;
  const dz = to.z - r.position.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.08) {
    actor.speed = 0;
    return true;
  }
  const step = Math.min(d, speed * dt);
  r.position.x += (dx / d) * step;
  r.position.z += (dz / d) * step;
  r.rotation.y = Math.atan2(dx, dz);
  actor.speed = speed;
  return false;
}

export { spot, P };
