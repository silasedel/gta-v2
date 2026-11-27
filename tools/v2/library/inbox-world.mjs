#!/usr/bin/env node
// Nov 21 inbox models placed in the world: finds the instances of a library model near the Keys spawn and shoots each
// one, "after" (default) and "before" (?libswap=0, same cameras from docs/v2/shots/inbox_nov21/<name>_cams.json).
//   node tools/v2/library/inbox-world.mjs after|before --im 'lib-../everglades/junk_car' --name junkcar [--fd 7 --ch 2.2 --n 2]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
const a = process.argv.slice(2),
  arg = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d),
  MODE = a[0] === 'before' ? 'before' : 'after',
  IM = arg('--im'),
  NAME = arg('--name', 'prop'),
  FD = Number(arg('--fd', 7)),
  CH = Number(arg('--ch', 2.2)),
  N = Number(arg('--n', 2));
const D = 'docs/v2/shots/inbox_nov21',
  CAMS = `${D}/${NAME}_cams.json`;
const FIND = `(() => { const pp = game.player.position, out = [];
  game.scene.traverse((o) => { if (!o.isInstancedMesh || o.name !== ${JSON.stringify(IM)}) return;
    const w = o.matrixWorld.elements, A = o.instanceMatrix.array;
    for (let i = 0; i < o.count; i++) { const e = A.subarray(i * 16, i * 16 + 16);
      const x = w[12] + e[12], y = w[13] + e[13], z = w[14] + e[14];
      if (!out.some((q) => Math.hypot(q.x - x, q.z - z) < 1)) out.push({ x, y, z, yaw: Math.atan2(e[8], e[10]), d: Math.hypot(x - pp.x, z - pp.z) }); } });
  out.sort((p, q) => p.d - q.d); return JSON.stringify(out); })()`;
await withBrowser({ width: 1280, height: 800, maxSeconds: 900 }, async (b) => {
  await b.goto(
    'http://127.0.0.1:5200/?mute=1' + (MODE === 'before' ? '&libswap=0' : ''),
  );
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 480);
  await startGame(b);
  await b.eval(
    `(() => { game.timeExternal = true; game.timeOfDay = 11; game.weather?.set?.('clear', { instant: true }); return 1; })()`,
  );
  await b.sleep(15000);
  let cams = fs.existsSync(CAMS)
    ? JSON.parse(fs.readFileSync(CAMS, 'utf8'))
    : [];
  if (MODE === 'after') {
    const L = JSON.parse((await b.eval(FIND)) || '[]');
    console.log(NAME, 'found', L.length, JSON.stringify(L.slice(0, N)));
    // stand off the model's side (its long axis is local X), a little in front, eye height CH
    cams = L.slice(0, N).map((o) => {
      const sx = Math.cos(o.yaw),
        sz = -Math.sin(o.yaw),
        fx = Math.sin(o.yaw),
        fz = Math.cos(o.yaw);
      return {
        cam: [
          o.x + fx * FD + sx * FD * 0.5,
          o.y + CH,
          o.z + fz * FD + sz * FD * 0.5,
        ],
        look: [o.x, o.y + 0.6, o.z],
      };
    });
    fs.writeFileSync(CAMS, JSON.stringify(cams, null, 1));
  }
  for (let i = 0; i < cams.length; i++) {
    const C = cams[i];
    await b.eval(`game.teleport(${C.cam[0]}, undefined, ${C.cam[2]}, 0)`);
    await b.sleep(6000);
    await b.eval(
      `(() => { game.cameraOverride = (dt, cam) => { cam.position.set(${C.cam}); cam.lookAt(${C.look}); if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); } return true; }; return 1; })()`,
    );
    await b.sleep(2500);
    await b.screenshot(`${D}/${NAME}${i + 1}_${MODE}.jpg`);
    console.log('shot', NAME + (i + 1), MODE);
    await b.eval(`game.cameraOverride = null`);
  }
  console.log(
    'CONSOLE ERRORS',
    [...new Set(b.errors)].length,
    [...new Set(b.errors)].slice(0, 5).join('\n'),
  );
});
