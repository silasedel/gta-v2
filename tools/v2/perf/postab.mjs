#!/usr/bin/env node
// Post-pass A/B shots (Nov 20): half-resolution contact AO and sun shafts vs full resolution. One session per variant,
// same spots, golden hour with the volumetric shafts forced on. Shots: docs/v2/shots/perf/post_<variant>_<spot>.png
//   node tools/v2/perf/postab.mjs
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const VARIANTS = [
  ['half', ''],
  ['full', '&aohalf=0&shafthalf=0'],
];
const SPOTS = [
  ['yard', -1008, 5174, 17.6],
  ['downtown', 407, -110, 17.8],
];
for (const [name, q] of VARIANTS) {
  await withBrowser(
    { width: 1280, height: 720, maxSeconds: 600 },
    async (b) => {
      await b.goto('http://127.0.0.1:5200/?mute' + q);
      await b.waitFor(
        GAME_READY + " && typeof game.teleport === 'function'",
        600,
      );
      await startGame(b);
      for (const [spot, x, z, tod] of SPOTS) {
        await b.eval(
          `(game.teleport(${x}, undefined, ${z}), game.timeOfDay = ${tod}, game.lookShafts = true, 1)`,
        );
        await b.sleep(25000);
        await b.eval(`(game.timeOfDay = ${tod}, 1)`);
        await b.sleep(1500);
        await b.screenshot(`docs/v2/shots/perf/post_${name}_${spot}.png`);
      }
      console.log(
        name,
        'errors',
        b.errors.filter((e) => !e.startsWith('LOG ')).slice(0, 5),
      );
    },
  );
}
