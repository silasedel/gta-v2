// Southline V2: engine fires and car explosions, GTA V style (vehicle fire track, Nov 20).
//
// User: "When your engine is on fire it should be like that for a few seconds, then explode. Make sure the
// explosions are super realistic."
//
//   1. Engine fire. When a car's health drops below FIRE_HEALTH (or the engine dies at 0), the engine bay catches
//      fire: flames lick out of the grille and the hood gaps, then over the hood; thick dark smoke pours out and
//      the fire crackles. It burns for 4-7 s (random); every hit while it burns shortens that. The flames grow
//      through four stages until the car goes up. The player can bail out in that window; NPC drivers jump
//      out and run, and people nearby panic. Shooting the fuel tank (low at the back) sets it off sooner: a
//      burning car blows within a second, an intact one starts a fuel fire at the tank after two hits.
//   2. Explosion (src/fx/explosion.js does the look): flash and light, a fireball that rolls up into a black
//      column, sparks, burning chunks, the hood, doors and trunk lid flying off in the car's paint, a dust ring and
//      scorch mark. The damage, knockback and camera shake come from the game's own explosion
//      (game.gameplay.G.explode), so peds, the player and other cars react like to any blast, and cars caught in
//      it catch fire with a short fuse: chain reactions. The car body is thrown up with a spin, charred, and
//      keeps burning and smoking as a wreck (src/fx/fire.v2.js burns wrecks).
//   3. Sound: a crackling fire loop while it burns (game.audio.fireLoop), the layered 'car_explosion' on top of
//      the plain boom (deep body, sub thump, tearing metal and glass, falling debris, a rolling tail).
//
// Hooks: vehicles.js disableVehicle() asks game.carFire.takeOver(v) before wrecking a car, and the explosion calls
// game.vehicles.wreck(v). API: game.carFire = { ignite(v, o), explode(v), takeOver(v), stats }, and
// game.explosionFx (the effect system, also used for grenades and rockets through fire.v2.js).
import * as THREE from 'three';
import { createExplosionSystem } from './explosion.js';
import { groundAt } from '../gameplay/util.js';

export const order = 165;

const FIRE_HEALTH = 80;
const FUSE_MIN = 4;
const FUSE_MAX = 7;
const BLAST_RADIUS = 9;
const BLAST_DAMAGE = 190;
const CHAIN_RADIUS = 9.5;
const CHAIN_DAMAGE = 1100;

const rnd = (a, b) => a + Math.random() * (b - a);

// flame points in the car's local frame, per stage (0..3): which points burn and how big
// x / z are fractions of the half width / half length, y is relative to the belt line
const ENGINE_POINTS = [
  { name: 'grille', x: 0, y: -0.38, z: 0.97 },
  { name: 'seamL', x: 0.72, y: 0.0, z: 0.72 },
  { name: 'seamR', x: -0.72, y: 0.0, z: 0.72 },
  { name: 'hood', x: 0, y: 0.02, z: 0.6 },
  { name: 'under', x: 0.1, y: -0.75, z: 0.62 },
];
const TANK_POINTS = [
  { name: 'tank', x: 0.45, y: -0.8, z: -0.68 },
  { name: 'tankB', x: -0.2, y: -0.8, z: -0.75 },
  { name: 'trunk', x: 0, y: 0.0, z: -0.78 },
  { name: 'cabin', x: 0, y: 0.05, z: -0.1 },
  { name: 'underF', x: 0, y: -0.75, z: 0.2 },
];
// size per point per stage (0 = not burning yet)
const STAGE_SIZE = [
  [0.4, 0, 0, 0, 0.35],
  [0.55, 0.42, 0.42, 0, 0.45],
  [0.65, 0.55, 0.55, 0.9, 0.55],
  [0.8, 0.7, 0.7, 1.4, 0.65],
];

export async function initV2(game) {
  const xfx = createExplosionSystem(THREE, game.scene, {
    wind: () => game.wind,
    dayLight: () => game.env?.dayFactor ?? 1,
    sunDir: () => game.env?.sunDir,
  });
  game.explosionFx = xfx;
  // the weapons' explosion (patched in fire.v2.js) skips its own look while a car explosion supplies it
  xfx.muteNext = 0;

  const stats = {
    burning: 0,
    exploded: 0,
    ignited: 0,
    chain: 0,
    tankShots: 0,
    cpuMs: 0,
    lastExplodeMs: 0,
    lastExplodeParts: null,
  };
  const burning = [];
  const wrecks = [];
  let idN = 0;
  let clock = 0;
  const _p = new THREE.Vector3();
  const _w = new THREE.Vector3();
  const _f = new THREE.Vector3();

  function isCar(v) {
    return (
      !!v && v.kind === 'car' && !v.isBoat && !!v.mesh && !!v.spec && !!v.body
    );
  }
  function alive(v) {
    return !v.disposed && !v.inWater && !v.flooded;
  }

  // a point on the car in world space: fractions of the half extents, y from the belt line
  function carPoint(v, pt, out) {
    const s = v.spec;
    out.set(
      (pt.x * s.W) / 2,
      s.belt - (v.groundOff || 0) + pt.y * (s.belt * 0.75),
      (pt.z * s.L) / 2,
    );
    return v.mesh.localToWorld(out);
  }

  // ---------------------------------------------------------------- ignition
  function ignite(v, o = {}) {
    if (!isCar(v) || v.carFire || v.wrecked || v._cfExploding || !alive(v)) {
      return null;
    }
    const id = idN++;
    const tank = o.origin === 'tank';
    const points = tank ? TANK_POINTS : ENGINE_POINTS;
    // keys made once here: no string building per frame
    const keys = STAGE_SIZE.map((row, st) =>
      points.map((p) => 'cf' + id + p.name + st),
    );
    const f = {
      v,
      id,
      t: 0,
      fuse: o.fuse ?? rnd(FUSE_MIN, FUSE_MAX),
      points,
      keys,
      soundId: 'carfire' + id,
      fleeAt: rnd(0.35, 1.1),
      fled: false,
      panicT: 0,
      smokeAcc: 0,
      byPlayer: !!o.byPlayer || !!v.playerDriven,
    };
    v.carFire = f;
    v.onFire = true;
    // fire.v2.js burns wrecks: not before the explosion
    v._psBurn = false;
    burning.push(f);
    stats.ignited++;
    if (o.chain) {
      stats.chain++;
    }
    game.emit?.('vehicle:fire', {
      vehicle: v,
      origin: tank ? 'tank' : 'engine',
      fuse: f.fuse,
    });
    return f;
  }

  // vehicles.js: the engine just died (health 0). Burn first, explode later.
  function takeOver(v) {
    if (!isCar(v) || !alive(v)) {
      return false;
    }
    if (!v.carFire) {
      ignite(v, blastFuse(v));
    }
    return !!v.carFire;
  }

  // a car caught in a blast (or wrecked hard) goes up quickly: that is what makes chain reactions
  function blastFuse(v) {
    if (clock - (v._cfBlastAt ?? -99) < 0.6) {
      return {
        fuse: (v.health ?? 0) < -250 ? rnd(0.35, 1.0) : rnd(0.9, 2.2),
        chain: true,
      };
    }
    return {};
  }

  // ---------------------------------------------------------------- hits: shorten the fuse, fuel tank
  function onHit(e) {
    if (e?.target !== 'vehicle' || !isCar(e.object)) {
      return;
    }
    const v = e.object;
    if (e.kind === 'explosion') {
      v._cfBlastAt = clock;
      if (v.carFire) {
        v.carFire.fuse = Math.min(v.carFire.fuse, v.carFire.t + rnd(0.3, 0.9));
      }
      return;
    }
    if (e.kind !== 'bullet' || !e.point || v.wrecked) {
      return;
    }
    if (e.byPlayer) {
      v._cfByPlayer = true;
    }
    const f = v.carFire;
    if (f) {
      f.fuse -= 0.25;
    }
    // fuel tank: low at the back
    _p.copy(e.point);
    v.mesh.worldToLocal(_p);
    const s = v.spec;
    const lowY = s.belt - (v.groundOff || 0) - 0.12;
    if (_p.z < -s.L / 2 + 1.4 && _p.y < lowY) {
      stats.tankShots++;
      if (f) {
        f.fuse = Math.min(f.fuse, f.t + rnd(0.25, 0.7));
      } else {
        v._cfTankHits = (v._cfTankHits || 0) + 1;
        if (v._cfTankHits >= 2) {
          ignite(v, {
            origin: 'tank',
            fuse: rnd(1.6, 2.8),
            byPlayer: !!e.byPlayer,
          });
        }
      }
    }
  }
  function onDamage(e) {
    const f = e?.vehicle?.carFire;
    if (f && e.amount > 0) {
      f.fuse -= Math.min(1.5, e.amount / 70);
    }
  }
  // 'explosion' is emitted before the blast's damage is dealt: cars in range are marked first, so a car the blast
  // kills catches fire with a short fuse (chain reaction) instead of the usual 4-7 s
  function onExplosion(e) {
    const p = e?.position;
    const list = game.vehicles?.list;
    if (!p || !list) {
      return;
    }
    const r = (e.radius || 7.5) * 1.4;
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (!isCar(v)) {
        continue;
      }
      const t = v.body.translation();
      if (Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z) < r) {
        v._cfBlastAt = clock;
      }
    }
  }
  game.on?.('hit', onHit);
  game.on?.('vehicle:damage', onDamage);
  game.on?.('explosion', onExplosion);

  // ---------------------------------------------------------------- burning
  function stageOf(a) {
    if (a < 0.2) {
      return 0;
    }
    if (a < 0.48) {
      return 1;
    }
    if (a < 0.78) {
      return 2;
    }
    return 3;
  }

  function tickFire(f, dt, cam) {
    const v = f.v;
    f.t += dt;
    const a = Math.min(1, f.t / Math.max(0.3, f.fuse));
    const st = stageOf(a);
    const t = v.body.translation();
    const near =
      !cam || Math.hypot(t.x - cam.position.x, t.z - cam.position.z) < 240;
    const sys = game.fireFx;
    if (near && sys) {
      const sizes = STAGE_SIZE[st];
      // flames swell a little within a stage too, so the growth never looks stepped
      const swell = 0.85 + 0.3 * ((a * 4) % 1);
      for (let i = 0; i < f.points.length; i++) {
        if (sizes[i] <= 0) {
          continue;
        }
        carPoint(v, f.points[i], _p);
        sys.burn(f.keys[st][i], _p, sizes[i] * swell);
      }
    }
    // thick dark smoke pouring out of the bay
    if (near) {
      f.smokeAcc += dt * (7 + 10 * a);
      const src = f.points[3];
      while (f.smokeAcc >= 1) {
        f.smokeAcc -= 1;
        carPoint(v, src, _p);
        // above the flame tips, so the smoke does not bury the fire it comes from
        xfx.smoke(
          _p.x + rnd(-0.3, 0.3),
          _p.y + 1.1 + 1.2 * a + rnd(0, 0.3),
          _p.z + rnd(-0.3, 0.3),
          0.6 + 0.7 * a,
          0,
        );
      }
    }
    carPoint(v, f.points[3], _w);
    game.audio?.fireLoop?.(f.soundId, near, _w, 0.3 + 0.7 * a);
    // the driver bails out and runs; bystanders panic
    if (!f.fled && f.t > f.fleeAt) {
      f.fled = true;
      driverFlees(v);
    }
    f.panicT -= dt;
    if (f.panicT <= 0) {
      f.panicT = 2;
      try {
        game.peds?.panic?.(t.x, t.z, 18, 'fire', false);
      } catch (e) {
        // peds module without panic
      }
    }
    return f.t >= f.fuse;
  }

  function driverFlees(v) {
    if (v.playerDriven || !v.driver) {
      if (v.ai && !v.playerDriven) {
        v.ai = null;
      }
      return;
    }
    try {
      const ep = v.ejectDriver?.();
      v.ai = null;
      v.setControls?.({ throttle: 0, steer: 0, brake: 1, handbrake: true });
      if (ep) {
        const y = groundAt(game, ep.x, ep.z, (ep.y || 0) + 2);
        game.peds?.spawnAt?.(new THREE.Vector3(ep.x, y, ep.z), {
          state: 'flee',
        });
      }
    } catch (e) {
      // a car without a seat anchor
    }
  }

  // ---------------------------------------------------------------- the explosion
  function explode(v) {
    const f = v.carFire;
    if (f) {
      const i = burning.indexOf(f);
      if (i >= 0) {
        burning.splice(i, 1);
      }
      game.audio?.fireLoop?.(f.soundId, false);
    }
    v.carFire = null;
    if (!isCar(v) || v.wrecked) {
      return;
    }
    const tStart = performance.now();
    stats.exploded++;
    // the blast below must not set this car on fire again (its own damage reaches 0 inside G.explode)
    v._cfExploding = true;
    v.health = Math.min(v.health ?? 0, 0);
    const s = v.spec;
    const t = v.body.translation();
    // the blast centers on the engine bay (the tank for a fuel fire), a little above the ground
    const origin = f && f.points === TANK_POINTS ? -0.35 : 0.3;
    _p.set(0, s.belt * 0.45 - (v.groundOff || 0), (origin * s.L) / 2);
    v.mesh.localToWorld(_p);
    const pos = _p.clone();
    const floor = groundAt(game, pos.x, pos.z, t.y + 2);
    const byPlayer = !!(
      f?.byPlayer ||
      v._cfByPlayer ||
      v.playerDriven ||
      v.wasPlayerDriven
    );
    const scale = s.heavy ? 1.4 : 1.1;

    // the look: our layered explosion with the car's panels flying off
    _f.set(0, 0, 1).applyQuaternion(v.mesh.quaternion);
    const fwd = Math.atan2(_f.z, _f.x);
    const paint = v.car?.paint?.color || new THREE.Color(0.5, 0.5, 0.5);
    const panels = [
      {
        color: paint,
        w: s.W * 0.82,
        l: Math.min(1.5, s.L * 0.3),
        dir: fwd + rnd(-0.5, 0.5),
      },
      {
        color: paint,
        w: 1.0,
        l: 0.95,
        dir: fwd + Math.PI / 2 + rnd(-0.4, 0.4),
      },
    ];
    if (Math.random() < 0.7) {
      panels.push({
        color: paint,
        w: 1.0,
        l: 0.95,
        dir: fwd - Math.PI / 2 + rnd(-0.4, 0.4),
      });
    }
    if (Math.random() < 0.5) {
      panels.push({
        color: paint,
        w: s.W * 0.75,
        l: 0.8,
        dir: fwd + Math.PI + rnd(-0.5, 0.5),
      });
    }
    xfx.explode(pos, { scale, floor, panels });
    const tFx = performance.now();
    // trucks, buses and vans past 6.2 m go up with the big blast (core/audio.js car_explosion o.big)
    game.audio?.play?.('car_explosion', {
      position: pos,
      volume: 1.3,
      big: (s.L || 0) > 6.2,
    });

    // A burning car's fuel goes up with far more force than a grenade: cars close by take enough damage to catch
    // fire with a short fuse (marked by the 'explosion' event), so a row of parked cars goes up one after another
    const list = game.vehicles?.list || [];
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o === v || !isCar(o) || o.wrecked) {
        continue;
      }
      const ot = o.body.translation();
      const d = Math.hypot(ot.x - pos.x, ot.y - pos.y, ot.z - pos.z);
      if (d < CHAIN_RADIUS) {
        o._cfPending =
          (o._cfPending || 0) + CHAIN_DAMAGE * (1 - d / CHAIN_RADIUS);
      }
    }
    // the game's explosion: damage and knockback for peds, the player and nearby cars (chain reactions),
    // camera shake, wanted level, the boom, the scorch mark
    const G = game.gameplay?.G;
    if (G?.explode) {
      xfx.muteNext = 1;
      try {
        G.explode(pos, byPlayer, {
          radius: BLAST_RADIUS,
          damage: BLAST_DAMAGE,
          source: 'vehicle',
        });
      } catch (e) {
        console.warn('[carFire] explode', e);
      }
      xfx.muteNext = 0;
      // GTA throws the burning car up, not across the street: keep the lift, damp the sideways shove
      try {
        const lv = v.body.linvel();
        v.body.setLinvel({ x: lv.x * 0.3, y: lv.y, z: lv.z * 0.3 }, true);
      } catch (e) {
        // body gone
      }
    } else {
      onExplosion({ position: pos, radius: BLAST_RADIUS });
      game.audio?.play?.('explosion', { position: pos, volume: 1.2 });
    }
    // the extra fuel-blast damage, after the blast marked the cars (short fuses)
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o._cfPending > 0) {
        const amount = o._cfPending;
        o._cfPending = 0;
        try {
          o.damage?.(amount, null);
        } catch (e) {
          // a car mid-dispose
        }
      }
    }
    const tBlast = performance.now();
    // still inside when it went up: in GTA that is fatal
    const P = game.player;
    if (v.playerDriven && P?.state?.inVehicle && P.state.vehicle === v) {
      try {
        G?.damagePlayer?.(400, 'explosion');
      } catch (e) {
        // no gameplay
      }
    }
    try {
      game.peds?.panic?.(pos.x, pos.z, 45, 'explosion', byPlayer);
    } catch (e) {
      // peds module without panic
    }

    // the car: thrown up with a spin (the blast already pushed it), charred, glass gone, driver gone
    const m = s.mass || 1300;
    try {
      v.body.applyImpulse({ x: 0, y: m * 1.0, z: 0 }, true);
      v.body.applyTorqueImpulse(
        {
          x: rnd(-1, 1) * m * 2.4,
          y: rnd(-1, 1) * m * 0.8,
          z: rnd(-1, 1) * m * 2.4,
        },
        true,
      );
    } catch (e) {
      // body gone
    }
    try {
      game.vehicles?.wreck?.(v, { cause: 'explosion', launch: false });
    } catch (e) {
      console.warn('[carFire] wreck', e);
    }
    v.disabled = true;
    v.onFire = true;
    v.health = Math.min(v.health ?? 0, 0);
    // the wreck burns (fire.v2.js) already well charred, and smokes long after
    v._psBurn = true;
    v.burnT = 17;
    xfx.column(
      v.mesh,
      0,
      s.belt - (v.groundOff || 0) + 0.4,
      s.L * 0.2,
      45,
      0.55,
    );
    v._cfExploding = false;
    stats.lastExplodeParts = {
      fx: +(tFx - tStart).toFixed(2),
      blast: +(tBlast - tFx).toFixed(2),
      wreck: +(performance.now() - tBlast).toFixed(2),
    };
    wrecks.push({ v, t: 0, soundId: 'carwreck' + (f ? f.id : idN++) });
    stats.lastExplodeMs = performance.now() - tStart;
    game.emit?.('vehicle:exploded', {
      vehicle: v,
      position: pos.clone(),
      byPlayer,
    });
  }

  // small flames that hang on at the tires after the explosion, and the wreck's fire sound
  const WRECK_POINTS = [
    { x: 0.95, y: -0.85, z: 0.62 },
    { x: -0.95, y: -0.85, z: -0.62 },
  ];
  const WRECK_KEYS = ['', ''];
  function tickWreck(w, dt) {
    const v = w.v;
    w.t += dt;
    if (v.disposed || w.t > 22) {
      game.audio?.fireLoop?.(w.soundId, false);
      return true;
    }
    const k = Math.max(0, 1 - w.t / 22);
    v.mesh.getWorldPosition(_w);
    game.audio?.fireLoop?.(w.soundId, true, _w, 0.35 + 0.5 * k);
    const sys = game.fireFx;
    if (sys && w.t < 14) {
      if (!w.keys) {
        w.keys = WRECK_KEYS.map((x, i) => w.soundId + 't' + i);
      }
      for (let i = 0; i < WRECK_POINTS.length; i++) {
        carPoint(v, WRECK_POINTS[i], _p);
        sys.burn(w.keys[i], _p, 0.32 * Math.min(1, (14 - w.t) / 3));
      }
    }
    return false;
  }

  // ---------------------------------------------------------------- per frame
  function update(dt) {
    const t0 = performance.now();
    dt = Math.min(dt || 0.016, 0.1);
    clock += dt;
    const list = game.vehicles?.list;
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const v = list[i];
        if (
          v.carFire ||
          v.wrecked ||
          !(v.health < FIRE_HEALTH) ||
          !isCar(v) ||
          !alive(v)
        ) {
          continue;
        }
        ignite(v, blastFuse(v));
      }
    }
    const cam = game.camera;
    for (let i = burning.length - 1; i >= 0; i--) {
      const f = burning[i];
      const v = f.v;
      if (!alive(v) || v.wrecked) {
        // removed, sank, or wrecked by something else: the fire goes out
        burning.splice(i, 1);
        game.audio?.fireLoop?.(f.soundId, false);
        v.carFire = null;
        v.onFire = false;
        continue;
      }
      if (tickFire(f, dt, cam)) {
        explode(v);
      }
    }
    for (let i = wrecks.length - 1; i >= 0; i--) {
      if (tickWreck(wrecks[i], dt)) {
        wrecks.splice(i, 1);
      }
    }
    stats.burning = burning.length;
    xfx.update(dt, cam);
    stats.cpuMs = performance.now() - t0;
  }
  game.updaters.push(update);

  game.carFire = {
    ignite,
    takeOver,
    explode: (v) => explode(v),
    burning,
    stats,
    fx: xfx,
  };

  // compile every program behind the loading screen (the first explosion must not hitch)
  try {
    const { compileForGame } = await import('../core/pace.js');
    xfx.warm(game.renderer, game.camera, (obj) =>
      compileForGame(game.renderer, THREE, obj, game.camera, game.scene),
    );
  } catch (e) {
    xfx.warm(game.renderer, game.camera);
  }
}
