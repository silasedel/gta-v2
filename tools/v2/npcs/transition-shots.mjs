#!/usr/bin/env node
// One-shot clip frames (Nov 20-21): one person staged on a sidewalk, seen from the side at eye level. Default: sit_down
// (frames at 0.2 .. 1.6 s), sit, stand_up. --clips shove,shoved,grab,tackle,tackled: each from its start, 5 frames.
//   node tools/v2/npcs/transition-shots.mjs [--id p201] [--tag r1] [--clips shove,shoved]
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
const ID = opt.id || 'p201';
const TAG = opt.tag || 'r1';
const OUT = 'docs/v2/shots/rig_nov20/raw';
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
    const x = p.x + e.dir.x * 5, z = p.z + e.dir.z * 5;
    const y = game.city.groundHeightAt?.(x, z, p.y + 1) ?? p.y;
    window.__ts = game.npc.spawnPosed({ person: '${ID}', pose: 'idle', pos: { x, y, z }, rot: Math.atan2(e.dir.x, e.dir.z) });
    // the camera stands on the road side, looking at the person side-on against the sidewalk
    let nx = e.point.x - x, nz = e.point.z - z;
    const nl = Math.hypot(nx, nz) || 1;
    nx /= nl;
    nz /= nl;
    game.cameraOverride = (dt, cam) => { cam.position.set(x + nx * 3.2, y + 1.1, z + nz * 3.2); cam.lookAt(x, y + 0.8, z);
      cam.fov = 45; cam.updateProjectionMatrix(); return true; };
    return 1; })()`);
    await b.sleep(3000);
    const LIST = opt.clips
      ? String(opt.clips)
          .split(',')
          .map((c) => [c, [0.1, 0.25, 0.4, 0.6, 0.85]])
      : [
          ['sit_down', [0.2, 0.5, 0.8, 1.1, 1.6]],
          ['stand_up', [0.2, 0.5, 0.8, 1.1, 1.6]],
        ];
    for (const [pose, times] of LIST) {
      if (pose === 'stand_up') {
        await b.eval(`(window.__ts.setPose('sit'), 1)`);
        await b.sleep(2500);
      } else if (opt.clips) {
        await b.eval(`(window.__ts.setPose('idle'), 1)`);
        await b.sleep(1500);
      }
      await b.eval(
        `(window.__ts.setPose('${pose}'), window.__t0 = performance.now(), 1)`,
      );
      let last = 0;
      for (const t of times) {
        await b.sleep((t - last) * 1000);
        last = t;
        await b.screenshot(
          `${OUT}/trans_${TAG}_${pose}_${String(t).replace('.', '')}.jpg`,
          {
            format: 'jpeg',
            quality: 80,
          },
        );
      }
    }
    const errs = [...new Set(b.errors)];
    console.log('console errors', errs.length, errs.slice(0, 5).join('\n'));
  },
);
