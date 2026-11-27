#!/usr/bin/env node
// Smart pedestrians A/B (Nov 20, round 3) in one browser session: each variant is a page load ('' = defaults, smart on;
// '&pedsmart=0' = off). Per site: walking time on the road outside crossings, inside building footprints, in fields
// (game.people.walkAudit), ped logic ms per frame (game.perf.sysAvg.peds + game.people.ms) and fps.
//   node tools/v2/npcs/smart-ab.mjs [--variants "&pedsmart=0,"] [--only downtown,keys] [--seconds 14] [--tag smart]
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
const TAG = opt.tag || 'smart';
const SECONDS = Number(opt.seconds ?? 14);
// (--variants "" = the defaults only: the empty argument parses as true)
const VARIANTS = String(
  opt.variants === true ? '' : (opt.variants ?? '&pedsmart=0,'),
).split(',');
const SITES = [
  { name: 'downtown', x: 407, z: -110 },
  { name: 'keys', x: -1100, z: 5550 },
  { name: 'beach', x: 2398, z: 660 },
].filter((s) => !opt.only || String(opt.only).split(',').includes(s.name));
const out = { tag: TAG, variants: {} };
await withBrowser(
  { width: 960, height: 540, maxSeconds: Number(opt.max ?? 590) },
  async (b) => {
    for (const q of VARIANTS) {
      await b.goto('http://127.0.0.1:5200/?mute=1' + q);
      await b.waitFor(
        GAME_READY + " && typeof game.teleport === 'function'",
        480,
      );
      await startGame(b);
      const sites = {};
      for (const s of SITES) {
        await b.eval(`(() => { game.timeExternal = true; game.timeOfDay = 12;
        const q = game.city.randomSidewalkPoint?.({ x: ${s.x}, y: 0, z: ${s.z} }, 40) || { x: ${s.x}, z: ${s.z} };
        game.teleport(q.x, undefined, q.z, 0); return 1; })()`);
        await b.sleep(18000);
        await b.eval('(game.people.walkAudit.start(), 1)');
        const ms = [];
        for (let k = 0; k < SECONDS / 2; k++) {
          await b.sleep(2000);
          ms.push(
            JSON.parse(
              await b.eval(
                'JSON.stringify({ peds: game.perf?.sysAvg?.peds || 0, people: game.people?.ms || 0, fps: game.perf?.fps || 0 })',
              ),
            ),
          );
        }
        const walk = JSON.parse(
          await b.eval('JSON.stringify(game.people.walkAudit.stop())'),
        );
        const by = {};
        for (const x of walk.bad)
          by[x.k + ':' + x.tier] = (by[x.k + ':' + x.tier] || 0) + 1;
        delete walk.bad;
        const avg = (k) =>
          +(ms.reduce((a, m) => a + m[k], 0) / ms.length).toFixed(2);
        sites[s.name] = {
          walk,
          badBy: by,
          cost: {
            pedsMs: avg('peds'),
            peopleMs: avg('people'),
            fps: avg('fps'),
          },
        };
        console.log(q || '(default)', s.name, JSON.stringify(sites[s.name]));
        out.variants[q || 'default'] = sites;
        fs.writeFileSync(
          `docs/v2/reports/npcs-nov20-${TAG}.json`,
          JSON.stringify(out, null, 1),
        );
      }
      out.variants[q || 'default'] = sites;
    }
    if (b.errors.length)
      console.log('ERRORS', [...new Set(b.errors)].slice(0, 10).join('\n'));
  },
);
fs.writeFileSync(
  `docs/v2/reports/npcs-nov20-${TAG}.json`,
  JSON.stringify(out, null, 1),
);
