// Ragdolls, breaks and blood in the real city (full game on :5200, ?mute=1) through the shared test browser.
// Lead review (Nov 20): adults only, on a sidewalk or a road (never grass), the camera on the body, wound and pool
// readable.
//   1. a pistol death on a sidewalk: wound close-up, the pool spreading under the body
//   2. a real car at 70 km/h on a straight road (the vehicles module's own hit test): flight, landing, car smear
//   3. Settings > Game > Blood and gore through the real settings store: Reduced, then Off, one pistol death each
//   4. the subway call: game.ragdoll.hit(ped, ..., { kind: 'train' })
// Shots -> docs/v2/shots/ragdoll_nov20/city_*.jpg (converted from PNG), numbers -> city.json
// Usage: perl -e 'alarm shift; exec @ARGV' 2400 node tools/v2/ragdoll/city_nov20.mjs
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { withBrowser, startGame } from '../browser.mjs';

const DIR = 'docs/v2/shots/ragdoll_nov20';
const out = {};
async function shot(b, name) {
  const png = `${DIR}/city_${name}.png`;
  await b.screenshot(png);
  execFileSync('sips', [
    '-s',
    'format',
    'jpeg',
    '-s',
    'formatOptions',
    '82',
    png,
    '--out',
    png.replace('.png', '.jpg'),
  ]);
  fs.rmSync(png);
}
// page helpers: a THREE shim from live objects, an adult spawner, cameras, a pistol death
const HELPERS = `(() => {
  const g = window.game;
  const THREE = (window.__T = {
    Vector3: g.player.position.constructor,
    Quaternion: g.camera.quaternion.constructor,
  });
  const T = (window.__gt = { minorsSkipped: 0 });
  const adult = (p) => {
    const h = p.char && p.char.human;
    const grp = p.identity && p.identity.ageGroup;
    if (grp === 'kid' || grp === 'teen') return false;
    if (h && (h.age === 'kid' || h.age === 'teen' || (h.years && h.years < 20))) return false;
    return true;
  };
  T.spawnAdult = (x, z) => {
    for (let i = 0; i < 12; i++) {
      const p = g.peds.spawnAt(new THREE.Vector3(x + (i % 3) * 0.7, undefined, z + Math.floor(i / 3) * 0.7), {
        outfit: 'business',
        gender: i % 2 ? 'f' : 'm',
      });
      if (!p) continue;
      if (adult(p)) {
        p.state = 'idle';
        p.idleStyle = null;
        p.pinned = 1e9;
        p.speed = 0;
        return p;
      }
      T.minorsSkipped++;
      p.pinned = 0;
      p.state = "walk"; // a minor walks on; the crowd recycles them
    }
    return null;
  };
  T.bone = (ped, n) => ped.char.getBone(n).getWorldPosition(new THREE.Vector3());
  // camera that keeps a body part of a person in view from a fixed offset
  T.follow = (ped, bone, off) => {
    g.cameraOverride = (dt, c) => {
      const p = T.bone(ped, bone);
      c.position.set(p.x + off.x, p.y + off.y, p.z + off.z);
      c.lookAt(p.x, p.y, p.z);
      c.fov = 50;
      c.updateProjectionMatrix();
      return true;
    };
  };
  T.fixed = (pos, look) => {
    g.cameraOverride = (dt, c) => {
      c.position.copy(pos);
      c.lookAt(look);
      c.fov = 50;
      c.updateProjectionMatrix();
      return true;
    };
  };
  // a sidewalk point near the player with clear sky (not under a tree or awning) and no building
  // nothing static (tree, wall, post, car) within r metres at knee and chest height
  T.clear = (p, r) => {
    const R = g.RAPIER;
    const W = g.world;
    const F = R.QueryFilterFlags.EXCLUDE_SENSORS;
    for (const y of [0.5, 1.2])
      for (let a = 0; a < 6.28; a += 0.785) {
        const ray = new R.Ray({ x: p.x, y: p.y + y, z: p.z }, { x: Math.cos(a), y: 0, z: Math.sin(a) });
        if (W.castRay(ray, r, true, F)) return false;
      }
    return true;
  };
  T.sidewalk = (r) => {
    const P = g.player.position;
    for (let i = 0; i < 40; i++) {
      const s = g.city.randomSidewalkPoint(P, r);
      if (!s) continue;
      const p = s.position || s;
      if (Math.hypot(p.x - P.x, p.z - P.z) < 6) continue;
      if (!T.clear(p, 3)) continue;
      return new THREE.Vector3(p.x, p.y, p.z);
    }
    return null;
  };
  // the way weapons.js lands a pistol round: damage + hit event (wound) + the impact spray
  T.pistol = (ped, bone, dmg, from) => {
    const pt = T.bone(ped, bone);
    const d = pt.clone().sub(from).setY(0).normalize();
    g.peds.damage(ped, dmg, d.clone(), 'bullet', {
      point: pt,
      zone: 'torso',
      limb: 'chest',
      strength: dmg / 100,
      byPlayer: true,
      weapon: 'pistol',
    });
    g.gameplay.G.gfx.blood(pt, d.clone(), 0.5 + Math.min(1, dmg / 100));
  };
  T.setGore = (v) => {
    if (g.uiSettings && g.uiSettings.set) g.uiSettings.set('gore', v);
    else {
      g.settings.gore = v;
      g.emit('settings:changed', { key: 'gore', value: v });
    }
    return g.gore.level();
  };
  return true;
})()`;
// one pistol death on a sidewalk; returns where the camera should look
async function pistolDeath(b, tag) {
  const r = JSON.parse(
    await b.eval(
      `(async () => {
      const g = window.game, T = window.__gt, THREE = window.__T;
      const at = T.sidewalk(70);
      if (!at) return JSON.stringify({ err: 'no sidewalk' });
      const ped = T.spawnAdult(at.x, at.z);
      if (!ped) return JSON.stringify({ err: 'no adult' });
      T.ped = ped;
      await new Promise((r) => setTimeout(r, 900));
      // shot in the back: he falls forward and the wound faces the camera
      const from = ped.pos.clone().add(new THREE.Vector3(-Math.sin(ped.heading) * 6, 1.3, -Math.cos(ped.heading) * 6));
      T.follow(ped, 'Spine2', { x: 2.2, y: 0.6, z: 1.6 });
      T.pistol(ped, 'Spine2', 45, from);
      await new Promise((r) => setTimeout(r, 160));
      T.pistol(ped, 'Spine1', 60, from);
      const h = ped.char.human || {};
      return JSON.stringify({ level: g.gore.level(), state: ped.state, wounds: g.gore.woundCount(ped), person: h.id, gender: h.gender, years: h.years || null, surface: g.city.surfaceAt ? g.city.surfaceAt(ped.pos.x, ped.pos.z) : null });
    })()`,
      60000,
    ),
  );
  console.log(tag, JSON.stringify(r));
  if (r.err) return r;
  await b.sleep(350);
  await shot(b, `${tag}_1`);
  await b.sleep(2600);
  // close on the wound once the body lies still
  await b.eval(
    `(() => { const T = window.__gt; T.follow(T.ped, 'Spine1', { x: 0.9, y: 1.0, z: 0.7 }); return 1; })()`,
  );
  await b.sleep(2500);
  await shot(b, `${tag}_wound`);
  // the pool from above, after it has had time to spread
  await b.eval(
    `(() => { const T = window.__gt; T.follow(T.ped, 'Hips', { x: 1.6, y: 2.6, z: 1.3 }); return 1; })()`,
  );
  await b.sleep(16000);
  await shot(b, `${tag}_pool`);
  Object.assign(
    r,
    JSON.parse(
      await b.eval(
        `JSON.stringify({ pools: window.game.gore._decals.filter((d) => d.alive && d.grow).map((d) => +d.s.toFixed(2)), stats: window.game.gore.stats })`,
      ),
    ),
  );
  return r;
}

await withBrowser({ width: 1100, height: 700, maxSeconds: 560 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1');
  out.started = await startGame(b, 150);
  await b.sleep(2500);
  // downtown: concrete sidewalks and paved roads (the Keys start has sand and lawns)
  out.place = JSON.parse(
    await b.eval(`(() => {
      const g = window.game;
      const s = g.city.randomSidewalkPoint(null, 250, 'downtown');
      if (s) g.teleport(s.x, s.y, s.z, 0);
      return JSON.stringify(s ? { x: Math.round(s.x), z: Math.round(s.z), zone: g.city.zoneAt ? g.city.zoneAt(s.x, s.z) : null } : null);
    })()`),
  );
  console.log('place', JSON.stringify(out.place));
  await b.sleep(9000); // streaming
  await b.eval(HELPERS);
  out.boot = JSON.parse(
    await b.eval(`JSON.stringify({ gore: !!window.game.gore, ragdoll: !!window.game.ragdoll,
      level: game.gore && game.gore.level(), setting: game.settings && game.settings.gore })`),
  );
  console.log('boot', JSON.stringify(out.boot));
  // ---------- 1. pistol death, Full
  out.pistol = await pistolDeath(b, 'pistol');
  // ---------- 2. a real car at 70 km/h down a straight road
  out.car = JSON.parse(
    await b.eval(
      `(async () => {
      const g = window.game, T = window.__gt, THREE = window.__T, P = g.player.position;
      const E = g.city.roadGraph.edges.filter((e) => e.pts.length === 2 && e.length > 90 && !e.bridge && !e.elevated);
      E.sort((a, b) => Math.hypot(a.pts[0][0] - P.x, a.pts[0][1] - P.z) - Math.hypot(b.pts[0][0] - P.x, b.pts[0][1] - P.z));
      const e = E[0];
      if (!e) return JSON.stringify({ err: 'no straight road' });
      const [ax, az] = e.pts[0], [bx, bz] = e.pts[1];
      const dir = new THREE.Vector3(bx - ax, 0, bz - az).normalize();
      const right0 = new THREE.Vector3(-dir.z, 0, dir.x);
      const start = new THREE.Vector3(ax, 0, az).addScaledVector(dir, e.length * 0.2).addScaledVector(right0, 1.75);
      const v = g.vehicles.spawn('sedan', start, Math.atan2(dir.x, dir.z), { color: 0xd8d8d8 });
      if (!v) return JSON.stringify({ err: 'no car' });
      T.car = v;
      await new Promise((r) => setTimeout(r, 900));
      // aim along the car's real forward once it has settled (spawn heading conventions differ)
      const t = v.body.translation(), q = v.body.rotation();
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w)).setY(0).normalize();
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      const mid = new THREE.Vector3(t.x, t.y, t.z).addScaledVector(fwd, 22);
      const ped = T.spawnAdult(mid.x, mid.z);
      if (!ped) return JSON.stringify({ err: 'no adult' });
      T.carPed = ped;
      await new Promise((r) => setTimeout(r, 300));
      ped.pos.x = mid.x;
      ped.pos.z = mid.z;
      const pin = ped.pos.clone();
      const pinH = Math.atan2(right.x, right.z); // crossing the lane, side on to the car
      const sp = 70 / 3.6;
      let drive = 3;
      T.carHook = function carTestDrive(h) {
        if (!ped.rag && ped.state !== 'dead' && ped.state !== 'down') {
          ped.pos.copy(pin);
          ped.heading = pinH;
          ped.state = 'idle';
        }
        if (drive > 0 && !ped.rag) {
          // carried along the lane at exactly 70 km/h (no stalling on a curb), until the person is hit
          drive -= h;
          const t = v.body.translation();
          const lv = v.body.linvel();
          v.body.setTranslation({ x: t.x + fwd.x * sp * h, y: t.y, z: t.z + fwd.z * sp * h }, true);
          v.body.setLinvel({ x: fwd.x * sp, y: Math.min(0, lv.y), z: fwd.z * sp }, true);
          v.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
          v.speed = sp;
        }
      };
      g.fixedHooks.push(T.carHook);
      // side view of the impact point
      T.fixed(mid.clone().addScaledVector(right, 9).addScaledVector(fwd, 4).setY(pin.y + 2.2), mid.clone().addScaledVector(fwd, 6).setY(pin.y + 0.8));
      const h = ped.char.human || {};
      return JSON.stringify({ road: e.name || e.id, length: Math.round(e.length), person: h.id, gender: h.gender });
    })()`,
      60000,
    ),
  );
  console.log('car setup', JSON.stringify(out.car));
  if (!out.car.err) {
    for (let i = 0; i < 40; i++) {
      await b.sleep(100);
      if (await b.eval('!!(window.__gt.carPed.rag)')) break;
    }
    await b.sleep(150);
    await shot(b, 'car70_1');
    await b.sleep(500);
    await shot(b, 'car70_2');
    await b.sleep(2500);
    await b.eval(
      `(() => { const T = window.__gt; T.follow(T.carPed, 'Hips', { x: 2.4, y: 2.2, z: 2.0 }); return 1; })()`,
    );
    await b.sleep(700);
    await shot(b, 'car70_body');
    // the car: stop it and look at the front where the body hit
    await b.eval(`(() => { const g = window.game, T = window.__gt, THREE = window.__T;
      const i = g.fixedHooks.indexOf(T.carHook); if (i >= 0) g.fixedHooks.splice(i, 1);
      const v = T.car; v.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      const t = v.body.translation(), r = v.body.rotation();
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w)).setY(0).normalize();
      const c = new THREE.Vector3(t.x, t.y, t.z);
      T.fixed(c.clone().addScaledVector(f, 4.2).add(new THREE.Vector3(f.z * 1.6, 1.1, -f.x * 1.6)), c.clone().addScaledVector(f, 1.6));
      return 1; })()`);
    await b.sleep(800);
    await shot(b, 'car70_smear');
    Object.assign(
      out.car,
      JSON.parse(
        await b.eval(`(() => { const T = window.__gt, g = window.game; const rd = T.carPed.rag;
        return JSON.stringify({ state: T.carPed.state, breaks: rd ? rd.breaks.map((x) => x.part + ':' + x.energy) : [],
          smears: g.gore.stats.smears, injuries: T.carPed.char && T.carPed.char.injuries }); })()`),
      ),
    );
    console.log('car', JSON.stringify(out.car));
  }
  // ---------- 3. Reduced and Off through the settings store
  for (const lv of ['reduced', 'off']) {
    const set = await b.eval(`window.__gt.setGore('${lv}')`);
    out[lv] = await pistolDeath(b, 'pistol_' + lv);
    out[lv].levelSet = set;
  }
  await b.eval(`window.__gt.setGore('full')`);
  // ---------- 4. the subway call
  out.train = JSON.parse(
    await b.eval(
      `(async () => {
      const g = window.game, T = window.__gt, THREE = window.__T;
      const at = T.sidewalk(60);
      const ped = at && T.spawnAdult(at.x, at.z);
      if (!ped) return JSON.stringify({ err: 'no adult' });
      await new Promise((r) => setTimeout(r, 700));
      T.follow(ped, 'Hips', { x: 0, y: 2.5, z: 7 });
      const vx = 50 / 3.6;
      const rd = g.ragdoll.hit(ped, { x: vx * 22, y: 30, z: 0 }, T.bone(ped, 'Spine2'), { kind: 'train', vel: { x: vx * 0.9, y: 1.5, z: 0 }, lethal: true, damage: 500 });
      T.trainPed = ped;
      await new Promise((r) => setTimeout(r, 3000));
      return JSON.stringify({ rd: !!rd, state: ped.state, breaks: rd ? rd.breaks.map((x) => x.part) : [] });
    })()`,
      60000,
    ),
  );
  console.log('train', JSON.stringify(out.train));
  await shot(b, 'train');
  out.final = JSON.parse(
    await b.eval(
      `JSON.stringify({ rag: window.game.ragdoll.stats(), minorsSkipped: window.__gt.minorsSkipped })`,
    ),
  );
  out.errors = b.errors.filter((e) => !/favicon/.test(e));
  console.log(
    'final',
    JSON.stringify(out.final),
    'console errors',
    out.errors.length,
    out.errors.slice(0, 8),
  );
});
fs.writeFileSync(`${DIR}/city.json`, JSON.stringify(out, null, 1));
