#!/usr/bin/env node
// Payday loans interior (storefront 882, types/payday.js) review: walks in from the sidewalk the way a player does and
// films the entry view, the room and the props the user flagged (trash can, fan). Also reports the store's frame
// (facing, rehost) and every built prop's footprint against the room walls.
//   node tools/v2/interiors/payday_shots.mjs --tag before|after [--out docs/v2/shots/interiors_nov21]
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (a[i].startsWith('--'))
    o[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
}
const OUT = o.out || 'docs/v2/shots/interiors_nov21';
const TAG = o.tag || 'after';
fs.mkdirSync(OUT, { recursive: true });

await withBrowser({ width: 1280, height: 720, maxSeconds: 420 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute' + (o.q || ''));
  await startGame(b);
  await b.eval(`(async () => {
    const B = await import('/src/story/sets/robberyBlock.js');
    window.__B = B;
    const s = B.spot('shopDoorOut');
    game.teleport(s.x, undefined, s.z, s.heading);
    return true;
  })()`);
  let info = null;
  for (let i = 0; i < 90; i++) {
    info = await b.eval(`(() => {
      const s = __B.findStore(game, 882);
      if (!s || !s.built || !s.built.ready) return null;
      return JSON.stringify({ facing: s.facing, W: s.W, D: s.D, doorX: s.doorX, baseY: s.baseY, rehost: !!s.rehosted,
        x: s.x, z: s.z, type: s.type || s.def?.type, heist: s.heist });
    })()`);
    if (info) break;
    await b.sleep(1000);
  }
  console.log('store', info);
  await b.sleep(2500);
  await b.screenshot(path.join(OUT, `payday_${TAG}_0_sidewalk.png`));
  // walk in through the door the way a player does: the camera set behind her once, then W held (no steering), with a
  // frame every 0.6 s, so whatever the entry does to the camera shows
  await b.eval(`(() => {
    const s = __B.findStore(game, 882);
    const door = __B.storePoint(s, s.heist.door);
    const P = game.player;
    game.cameraYaw = Math.atan2(door.x - P.position.x, door.z - P.position.z) + Math.PI;
    game.cameraPitch = 0.1;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true }));
    return true;
  })()`);
  for (let i = 0; i < 7; i++) {
    await b.sleep(600);
    const st = await b.eval(
      `JSON.stringify({ p: [game.player.position.x, game.player.position.z].map((v) => +v.toFixed(2)), h: +game.player.heading.toFixed(2), yaw: +game.cameraYaw.toFixed(2), cam: [game.camera.position.x, game.camera.position.z].map((v) => +v.toFixed(2)) })`,
    );
    console.log('entry', i, st);
    await b.screenshot(path.join(OUT, `payday_${TAG}_1_entry${i}.png`));
  }
  await b.eval(
    `window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w', bubbles: true }))`,
  );
  // the room from the door (store-local camera), the front corner with the trash can, the fan wall
  const views = {
    room: { from: [0, 1.65, 'z1-0.5'], look: [0, 1.3, 'z0'] },
    trash: {
      from: ['doorX-0.6', 1.5, 'z1-2.6'],
      look: ['doorX+1.2', 0.4, 'z1-0.3'],
    },
    fan: { from: ['x0+1', 1.7, 'lz+1.0'], look: ['x1', 2.2, 'mid'] },
  };
  for (const [name, v] of Object.entries(views)) {
    await b.eval(`(() => {
      const s = __B.findStore(game, 882);
      const r = s.heist.room;
      const env = { z1: r.z1, z0: r.z0, x0: r.x0, x1: r.x1, lz: r.lz, doorX: s.heist.door.x, mid: (r.lz + r.z1) / 2 };
      const ev = (e) => typeof e === 'number' ? e : Function(...Object.keys(env), 'return ' + e)(...Object.values(env));
      const f = ${JSON.stringify(v.from)}.map(ev), l = ${JSON.stringify(v.look)}.map(ev);
      const V = game.THREE?.Vector3 || game.camera.position.constructor;
      const wf = s.toWorld(f[0], f[2], new V()), wl = s.toWorld(l[0], l[2], new V());
      game.cameraOverride = null;
      const cam = game.camera;
      window.__hold = () => {
        cam.position.set(wf.x, s.baseY + f[1], wf.z);
        cam.lookAt(wl.x, s.baseY + l[1], wl.z);
      };
      if (!window.__holdOn) {
        window.__holdOn = true;
        game.updaters.push(() => window.__hold && window.__hold());
        const ren = game.renderer;
        const orig = ren.render.bind(ren);
        ren.render = (sc, c) => { if (window.__hold && c === game.camera) window.__hold(); return orig(sc, c); };
      }
      const P = game.player;
      return true;
    })()`);
    await b.sleep(1800);
    await b.screenshot(path.join(OUT, `payday_${TAG}_${name}.png`));
  }
  if (b.errors.length) console.log('CONSOLE ERRORS', b.errors.slice(0, 8));
});
