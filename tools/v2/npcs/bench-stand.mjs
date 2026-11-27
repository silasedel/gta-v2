#!/usr/bin/env node
// A bench sitter standing up (Nov 21): finds a near-tier person seated on a bench, frames them side-on at eye level and
// ends their sit (stateT = 0); a frame every 0.2 s for 2.2 s. One page load per variant ('' = stand_up clip,
// '&sitclips=0' = before). Frames docs/v2/shots/rig_nov20/bench/<tag>_<variant>_<k>.jpg.
//   node tools/v2/npcs/bench-stand.mjs --tag r1 [--variants "&sitclips=0,"]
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
    : String(opt.variants ?? '&sitclips=0,').split(',');
const OUT = 'docs/v2/shots/rig_nov20/bench';
fs.mkdirSync(OUT, { recursive: true });
await withBrowser(
  { width: 960, height: 720, maxSeconds: Number(opt.max ?? 560) },
  async (b) => {
    for (const q of VARIANTS) {
      const vn = q ? 'before' : 'after';
      await b.goto('http://127.0.0.1:5200/?mute=1' + q);
      await b.waitFor(
        GAME_READY + " && typeof game.teleport === 'function'",
        480,
      );
      await startGame(b);
      let found = null;
      // benches downtown / Bayfront park; try a few spots until a sitter is near
      for (const [x, z] of [
        [560, -60],
        [407, -110],
        [700, 200],
        [0, 1760],
      ]) {
        await b.eval(`(() => { game.timeExternal = true; game.timeOfDay = 12;
        const q = game.city.randomSidewalkPoint?.({ x: ${x}, y: 0, z: ${z} }, 60) || { x: ${x}, z: ${z} };
        game.teleport(q.x, undefined, q.z, 0); return 1; })()`);
        for (let k = 0; k < 10 && !found; k++) {
          await b.sleep(2000);
          found = await b.eval(`(() => { const pp = game.player.position;
          const L = game.peds.list.filter((p) => p.active && p.state === 'bench' && !p.venue && p.spot && p.char && p.pos.distanceTo(pp) < 60);
          if (!L.length) return null;
          window.__bs = L[0]; return L[0].id; })()`);
        }
        if (found !== null) break;
        // nobody sitting near: go to the nearest street bench and seat someone on it (as peds.js seat() does)
        const bp =
          await b.eval(`JSON.stringify((() => { const L = game.city.benchesNear?.(${x}, ${z}, 600) || [];
        if (!L.length) return null;
        L.sort((a, c) => Math.hypot(a.pos.x - ${x}, a.pos.z - ${z}) - Math.hypot(c.pos.x - ${x}, c.pos.z - ${z}));
        window.__bench = L[0]; const s = L[0];
        game.teleport(s.pos.x + Math.sin(s.heading) * 5, undefined, s.pos.z + Math.cos(s.heading) * 5, 0);
        return [Math.round(s.pos.x), Math.round(s.pos.z)]; })())`);
        console.log('bench', bp);
        if (bp === 'null') continue;
        await b.sleep(6000);
        found =
          await b.eval(`(() => { const s = window.__bench, fx = Math.sin(s.heading), fz = Math.cos(s.heading);
        const p = game.peds.spawnAt({ x: s.pos.x + fx * 0.12, y: s.pos.y, z: s.pos.z + fz * 0.12 });
        if (!p) return null;
        p.state = 'bench'; p.act = 'bench'; p.spot = s; p.idleStyle = 'sitBench'; p.heading = s.heading; p.nav = null;
        p.stateT = 999; window.__bs = p; return p.id; })()`);
        if (found !== null) {
          await b.sleep(4000);
          break;
        }
      }
      console.log(vn, 'sitter', found);
      if (found === null) continue;
      await b.eval(`(() => { const p = window.__bs; p.stateT = 999;
      const h = p.heading ?? 0, rx = Math.cos(h), rz = -Math.sin(h), fx = Math.sin(h), fz = Math.cos(h);
      game.cameraOverride = (dt, cam) => { const t = p.pos; cam.position.set(t.x + rx * 2.4 + fx * 0.9, t.y + 1.15, t.z + rz * 2.4 + fz * 0.9);
        cam.lookAt(t.x + fx * 0.2, t.y + 0.75, t.z + fz * 0.2); cam.fov = 45; cam.updateProjectionMatrix(); return true; };
      return 1; })()`);
      await b.sleep(2500);
      await b.eval(`(window.__bs.stateT = 0, 1)`);
      for (let k = 0; k < 12; k++) {
        await b.screenshot(
          `${OUT}/${TAG}_${vn}_${String(k).padStart(2, '0')}.jpg`,
          {
            format: 'jpeg',
            quality: 80,
          },
        );
        await b.sleep(200);
      }
      await b.eval('(game.cameraOverride = null, 1)');
    }
    const errs = [...new Set(b.errors)];
    console.log('console errors', errs.length, errs.slice(0, 5).join('\n'));
  },
);
