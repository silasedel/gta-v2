#!/usr/bin/env node
// Near-tier foot slide (Nov 20, round 3): stands at a few sidewalks, lets the street fill, and measures the planted
// foot of every near walker within --r m of the camera right after its pose update (tools/v2/npcs/slideProbe.mjs).
//   node tools/v2/npcs/foot-slide.mjs --tag ab --variants "&footsync=0,,&r4gaitfb=1" [--seconds 14] [--r 90]
//     [--settle 18] [--only downtown,brickell]
// (the probe only counts calls where the pose really changed, so walkers past the 30 m full-rate range count too)
import fs from 'node:fs';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';
import { SLIDE_PROBE } from './slideProbe.mjs';

const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const k = argv[i].slice(2);
    opt[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
}
const TAG = opt.tag || 'run';
const SECONDS = Number(opt.seconds ?? 14);
const SITES = [
  { name: 'downtown', x: 407, z: -110 },
  { name: 'brickell', x: 0, z: 1760 },
].filter((s) => !opt.only || String(opt.only).split(',').includes(s.name));
const SETTLE = Number(opt.settle ?? 18);
// variants are measured in one browser session, one page load each ('' = the current defaults)
// (--variants "" = the defaults only: the empty argument parses as true)
const VARIANTS =
  opt.variants === true
    ? ['']
    : opt.variants !== undefined
      ? String(opt.variants).split(',')
      : [opt.q || ''];
const R = Number(opt.r ?? 90);
const out = { tag: TAG, r: R, variants: {} };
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
      await b.eval(SLIDE_PROBE);
      const sites = {};
      for (const s of SITES) {
        await b.eval(`(() => { game.timeExternal = true; game.timeOfDay = 12;
        const q = game.city.randomSidewalkPoint?.({ x: ${s.x}, y: 0, z: ${s.z} }, 40) || { x: ${s.x}, z: ${s.z} };
        game.teleport(q.x, undefined, q.z, 0); return 1; })()`);
        await b.sleep(SETTLE * 1000);
        await b.eval(`(__slide.start(${R}), 1)`);
        await b.sleep(SECONDS * 1000);
        const r = JSON.parse(
          await b.eval(
            'JSON.stringify(Object.assign(__slide.stop() || {}, __slide.census()))',
          ),
        );
        sites[s.name] = r;
        console.log(q || '(default)', s.name, JSON.stringify(r));
        out.variants[q || 'default'] = sites;
        fs.writeFileSync(
          `docs/v2/reports/npc-footslide-${TAG}.json`,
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
  `docs/v2/reports/npc-footslide-${TAG}.json`,
  JSON.stringify(out, null, 1),
);
