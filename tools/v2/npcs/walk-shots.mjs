#!/usr/bin/env node
// A person walking side-on (Nov 21): staged with game.npc.spawnPosed, moved along the sidewalk at --speed m/s every
// frame, the camera tracking beside at hip height; frames every 0.12 s (planted feet should not slide).
//   node tools/v2/npcs/walk-shots.mjs --id p44 [--q "&formalwalk=1"] [--speed 1.35] [--tag formal]
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    opt[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const ID = opt.id || 'p44';
const TAG = opt.tag || 'walk';
const SPEED = Number(opt.speed ?? 1.35);
const OUT = 'docs/v2/shots/rig_nov20/walk';
fs.mkdirSync(OUT, { recursive: true });
await withBrowser(
  { width: 960, height: 720, maxSeconds: Number(opt.max ?? 400) },
  async (b) => {
    await b.goto(
      'http://127.0.0.1:5200/?mute=1' + (opt.q === true ? '' : opt.q || ''),
    );
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      480,
    );
    await startGame(b);
    await b.eval(`(() => { game.timeExternal = true; game.timeOfDay = 11;
    const q = game.city.randomSidewalkPoint?.({ x: 520, y: 0, z: 260 }, 60) || { x: 520, z: 260 };
    game.teleport(q.x, undefined, q.z, 0); return 1; })()`);
    await b.sleep(8000);
    await b.eval(`(async () => {
    const lib = await import((performance.getEntriesByType('resource').find((e) => e.name.includes('/src/npc/people/lib.js')) || { name: '/src/npc/people/lib.js' }).name);
    await lib.loadPerson('${ID}');
    const p = game.player.position.clone();
    const e = game.city.roadGraph.nearestEdge(p.x, p.z);
    const dx = e.dir.x, dz = e.dir.z, h = Math.atan2(dx, dz);
    const start = { x: p.x - dx * 6, z: p.z - dz * 6 };
    const hd = game.npc.spawnPosed({ person: '${ID}', pose: null, pos: { x: start.x, y: p.y, z: start.z }, rot: h });
    hd.speed = ${SPEED};
    window.__wk = { hd, dx, dz, s: 0 };
    let last = performance.now();
    const step = (t) => { const W = window.__wk; const dt = Math.min(0.1, (t - last) / 1000); last = t; W.s += dt * ${SPEED};
      const x = start.x + dx * W.s, z = start.z + dz * W.s;
      hd.root.position.set(x, game.city.groundHeightAt?.(x, z, p.y + 1) ?? p.y, z); requestAnimationFrame(step); };
    requestAnimationFrame(step);
    const nx = -dz, nz = dx;
    game.cameraOverride = (dt, cam) => { const r = hd.root.position; cam.position.set(r.x + nx * 3.0, r.y + 0.9, r.z + nz * 3.0);
      cam.lookAt(r.x, r.y + 0.6, r.z); cam.fov = 45; cam.updateProjectionMatrix(); return true; };
    return 1; })()`);
    await b.sleep(2500);
    for (let k = 0; k < 12; k++) {
      await b.screenshot(`${OUT}/${TAG}_${String(k).padStart(2, '0')}.jpg`, {
        format: 'jpeg',
        quality: 80,
      });
      await b.sleep(120);
    }
    const errs = [...new Set(b.errors)];
    console.log('console errors', errs.length, errs.slice(0, 5).join('\n'));
  },
);
