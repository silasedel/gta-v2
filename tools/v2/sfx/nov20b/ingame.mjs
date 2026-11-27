// In-game check of the Nov 20 (night) sounds: boots the real game (muted), triggers each new hook once and reads
// game.audio.debug.recent (the recordings real() actually started), the beds and the water lap.
// Usage: node tools/v2/sfx/nov20b/ingame.mjs [out.json]
import fs from 'node:fs';
import { withBrowser } from '../../browser.mjs';

const out = process.argv[2] || '.v2-tmp/sfx_nov20b/ingame.json';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const res = { steps: {} };

await withBrowser({ width: 960, height: 540, maxSeconds: 420 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute');
  for (let i = 0; i < 60; i++) {
    await sleep(3000);
    if (
      await b
        .eval('!!(window.game?.audio && game.player && game.city)')
        .catch(() => false)
    )
      break;
  }
  await sleep(6000);
  const E = async (x, ms = 20000) => {
    try {
      return await b.eval(x, ms);
    } catch (e) {
      return 'ERR ' + String(e).slice(0, 300);
    }
  };
  await E(`dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' })); 1`);
  await sleep(3000);
  const step = async (name, js, waitMs = 1500) => {
    const before = JSON.parse(
      await E(`JSON.stringify(game.audio.debug.recent)`),
    );
    const r = await E(js);
    await sleep(waitMs);
    const after = JSON.parse(
      await E(`JSON.stringify(game.audio.debug.recent)`),
    );
    // new entries = the tail beyond the longest overlap with 'before'
    let k = 0;
    for (
      let i = Math.max(0, before.length - after.length);
      i <= before.length;
      i++
    ) {
      const tail = before.slice(i);
      if (after.slice(0, tail.length).join('|') === tail.join('|')) {
        k = tail.length;
        break;
      }
    }
    res.steps[name] = { ret: r, played: after.slice(k) };
    console.log(name, JSON.stringify(res.steps[name]).slice(0, 400));
  };
  await E(`game.audio.ctx?.resume?.(); 1`);
  res.ctx = await E(`game.audio.ctx?.state`);
  const P = `game.player.position`;

  // 1. fists: three quick punches (the third is heavy: whoosh), the heavy hit, a knockout
  await step(
    'punch',
    `(async () => {
      const p = ${P}.clone();
      const pt = p.clone().add({ x: 1, y: 1.3, z: 0 });
      for (let i = 0; i < 3; i++) { game.emit('punch', { position: p.clone() }); await new Promise((r) => setTimeout(r, 250)); }
      game.emit('hit', { target: 'ped', object: { female: false, health: 0, dead: true }, point: pt, kind: 'punch', damage: 40, strength: 1 });
      return 1;
    })()`,
  );
  // 2. grapple sounds as grapple.v2.js plays them
  await step(
    'grapple',
    `(() => { const p = ${P}.clone().add({ x: 1, y: 1.2, z: 0 });
      for (const k of ['punch_light', 'punch_heavy', 'swing_heavy', 'punch_hard']) game.audio.play(k, { position: p, volume: 0.8, nodedupe: true });
      return 1; })()`,
  );
  // 3. a ragdoll: the nearest pedestrian hit by a car at 25 m/s (falls, maybe breaks, blood)
  await step(
    'ragdoll',
    `(() => {
      const pp = ${P};
      const list = (game.peds?.list || []).filter((o) => o.active !== false && !o.dead && o.pos);
      list.sort((a, b) => a.pos.distanceTo(pp) - b.pos.distanceTo(pp));
      const ped = list[0];
      if (!ped || !game.ragdoll?.hit) return 'no ped / ragdoll';
      window.__ped = ped;
      const pt = ped.pos.clone().add({ x: 0, y: 1, z: 0 });
      const rd = game.ragdoll.hit(ped, { x: 0, y: 40, z: 150 }, pt, { kind: 'car', vel: { x: 0, y: 3, z: 20 }, spin: 2, lethal: true, damage: 200 });
      game.emit('hit', { target: 'ped', object: ped, point: pt, normal: pt.clone().set(0, 0, -1), kind: 'car', damage: 120 });
      return { d: +ped.pos.distanceTo(pp).toFixed(1), rd: !!rd };
    })()`,
    5000,
  );
  // 4. gore: a shotgun hit (wound, exit, spatter) and a knife wound on the same pedestrian
  await step(
    'gore',
    `(() => {
      const ped = window.__ped; if (!ped) return 'no ped';
      const pt = ped.pos.clone().add({ x: 0, y: 1.1, z: 0 });
      const n = ${P}.clone().sub(pt).normalize();
      window.__goreErr = null;
      try { game.emit('hit', { target: 'ped', object: ped, point: pt, normal: n, kind: 'bullet', weapon: 'shotgun', zone: 'torso', damage: 80 }); } catch (e) { window.__goreErr = String(e); }
      window.__goreStats = JSON.stringify(game.gore?.stats ?? null);
      setTimeout(() => game.emit('hit', { target: 'ped', object: ped, point: pt.clone().add({ x: 0, y: 0.2, z: 0 }), normal: n, kind: 'melee', weapon: 'knife', zone: 'torso', damage: 52 }), 500);
      return { level: game.gore?.level?.(), err: window.__goreErr, stats: window.__goreStats, dead: !!ped.dead, rag: !!ped.rag };
    })()`,
    2000,
  );
  // 5. a bone break called directly (limb, then spine), a train hit sound set
  await step(
    'bones',
    `(() => { const p = ${P}.clone().add({ x: 2, y: 0.8, z: 0 });
      game.gore.boneSnap(p, { joint: 'knee', violent: 0.8 });
      setTimeout(() => game.gore.boneSnap(p, { joint: 'spine', violent: 0.2 }), 400);
      setTimeout(() => game.emit('hit', { target: 'player', kind: 'train', point: p, damage: 1, object: 'metro' }), 800);
      return 1; })()`,
    2500,
  );
  // 6. explosions: a truck (big) and a car, 30 m off
  await step(
    'explosion',
    `(() => { const p = ${P}.clone().add({ x: 30, y: 0.6, z: 0 });
      game.audio.play('car_explosion', { position: p, volume: 1.3, big: true });
      return 1; })()`,
    3500,
  );
  // 7. a suppressed shot
  await step(
    'suppressed',
    `(() => { const p = ${P}.clone().add({ x: 0, y: 1.4, z: 0 }); game.audio.play('gun_suppressed', { position: p, volume: 0.25, cls: 'handgun', nodedupe: true }); return 1; })()`,
  );
  // 8. metal stairs: four steps climbing a fire escape
  await step(
    'stairs',
    `(async () => { const p = ${P}.clone();
      for (let i = 0; i < 4; i++) { p.y += 0.18; p.z += 0.3; game.emit('footstep', { surface: 'metal', position: p.clone(), resolved: true }); await new Promise((r) => setTimeout(r, 450)); }
      return 1; })()`,
    1000,
  );
  // 9. ragdoll landing on a car roof at speed (metal ring + fatal layer)
  await step(
    'landing',
    `(() => { const p = ${P}.clone().add({ x: 2, y: 1.4, z: 0 }); game.emit('bodyfall', { position: p, surface: 'metal', speed: 16 }); return 1; })()`,
  );
  // 10. the metro: camera inside (forced), the industrial drone comes up, the street beds fade
  res.bedsBefore = JSON.parse(await E(`JSON.stringify(game.audio.debug.beds)`));
  await E(
    `Object.defineProperty(game.metro, 'cameraInside', { get: () => true, set() {}, configurable: true }); 1`,
  );
  await sleep(9000);
  res.bedsMetro = JSON.parse(await E(`JSON.stringify(game.audio.debug.beds)`));
  await E(
    `Object.defineProperty(game.metro, 'cameraInside', { value: false, writable: true, configurable: true }); 1`,
  );
  console.log(
    'beds',
    JSON.stringify(res.bedsBefore),
    '->',
    JSON.stringify(res.bedsMetro),
  );
  // 11. a dock: the nearest water within 400 m, teleport to the land 2 m from it, listen
  res.dock = JSON.parse(
    await E(`(() => {
      const c = game.city, p = ${P};
      for (let r = 10; r < 400; r += 10)
        for (let a = 0; a < 24; a++) {
          const x = p.x + r * Math.cos(a * Math.PI / 12), z = p.z + r * Math.sin(a * Math.PI / 12);
          if (!c.isWater(x, z)) continue;
          // walk back toward the player until dry
          for (let k = 1; k < 40; k++) {
            const t = 1 - k / 40, lx = p.x + (x - p.x) * t, lz = p.z + (z - p.z) * t;
            if (!c.isWater(lx, lz)) { const y = c.groundHeightAt(lx, lz); game.teleport(lx, y + 1, lz); return JSON.stringify({ water: [x, z], land: [lx, lz, y], r }); }
          }
        }
      return JSON.stringify(null);
    })()`),
  );
  await sleep(7000);
  res.waterLap = JSON.parse(
    await E(`JSON.stringify(game.audio.debug.waterLap)`),
  );
  console.log('dock', JSON.stringify(res.dock), JSON.stringify(res.waterLap));
  res.meter = JSON.parse(await E(`JSON.stringify(game.audio.meter())`));
  res.errors = b.errors.slice(0, 10);
  console.log(
    'errors',
    res.errors.length,
    JSON.stringify(res.errors).slice(0, 600),
  );
});
fs.mkdirSync('.v2-tmp/sfx_nov20b', { recursive: true });
fs.writeFileSync(out, JSON.stringify(res, null, 1));
