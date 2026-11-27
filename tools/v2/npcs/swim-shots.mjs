#!/usr/bin/env node
// Swimmers (Nov 21): the nearest swimming person off South Beach, side-on at the water line, a frame every 0.3 s for
// 3 s. One page load per variant ('' = captured Quaternius swim, '&ualswim=0' = the procedural swim).
//   node tools/v2/npcs/swim-shots.mjs --tag r1 [--variants "&ualswim=0,"]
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
const TAG = opt.tag || 'r1';
const VARIANTS =
  opt.variants === true
    ? ['']
    : String(opt.variants ?? ',&ualswim=1').split(',');
const OUT = 'docs/v2/shots/rig_nov20/swim';
fs.mkdirSync(OUT, { recursive: true });
await withBrowser(
  { width: 960, height: 720, maxSeconds: Number(opt.max ?? 580) },
  async (b) => {
    for (const q of VARIANTS) {
      const vn = q ? 'ual' : 'procedural';
      await b.goto('http://127.0.0.1:5200/?mute=1' + q);
      await b.waitFor(
        GAME_READY + " && typeof game.teleport === 'function'",
        480,
      );
      await startGame(b);
      await b.eval(`(() => { game.timeExternal = true; game.timeOfDay = 13;
      const q = game.peds._nav.sandPoint({ x: 2470, y: 0, z: 620 }, 200, true) || { x: 2470, z: 620 };
      game.teleport(q.x, undefined, q.z, 0); return 1; })()`);
      let id = null;
      for (let k = 0; k < 6 && id === null; k++) {
        await b.sleep(2500);
        id =
          await b.eval(`(() => { const pp = game.player.position, c = game.city, sea = c.seaLevel ?? -0.12;
        let L = game.peds.list.filter((p) => p.active && p.state === 'swim' && p.char && p.pos.distanceTo(pp) < 120)
          .sort((a, q) => a.pos.distanceTo(pp) - q.pos.distanceTo(pp));
        let p = L[0];
        if (!p && ${k} >= 2) {
          // nobody swimming: put someone in deep enough water (as peds.js swimmer() does)
          let w = null;
          for (let r = 20; r < 260 && !w; r += 10)
            for (let a = 0; a < 6.28 && !w; a += 0.4) {
              const x = pp.x + Math.sin(a) * r, z = pp.z + Math.cos(a) * r;
              if (c.isWater(x, z) && sea - c.groundHeightAt(x, z, sea) > 1.4) w = { x, z };
            }
          if (!w) return null;
          p = game.peds.spawnAt({ x: w.x, y: sea - 0.05, z: w.z });
          if (!p) return null;
          p.state = 'swim'; p.act = 'swim'; p.idleStyle = 'swim'; p.stateT = 120; p.swimDir = Math.random() * 6.28;
          p.nav = null; p.collider?.setEnabled(false); p.pos.y = sea - 0.05;
        }
        if (!p) return null;
        window.__sw = p;
        game.cameraOverride = (dt, cam) => { const t = p.pos, h = p.heading ?? 0;
          cam.position.set(t.x + Math.cos(h) * 3.4, sea + 0.55, t.z - Math.sin(h) * 3.4);
          cam.lookAt(t.x, sea - 0.1, t.z); cam.fov = 50; cam.updateProjectionMatrix(); return true; };
        return p.id; })()`);
      }
      console.log(vn, 'swimmer', id);
      if (id === null) continue;
      await b.sleep(1500);
      for (let k = 0; k < 10; k++) {
        await b.screenshot(
          `${OUT}/${TAG}_${vn}_${String(k).padStart(2, '0')}.jpg`,
          {
            format: 'jpeg',
            quality: 78,
          },
        );
        await b.sleep(300);
      }
      await b.eval('(game.cameraOverride = null, 1)');
    }
    const errs = [...new Set(b.errors)];
    console.log('console errors', errs.length, errs.slice(0, 5).join('\n'));
  },
);
