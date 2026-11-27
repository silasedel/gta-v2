#!/usr/bin/env node
// Top-down stills of world spots (Nov 25: islands the map draws in Florida Bay; is there land in the world?). For each
// --at x,z the player stands there (the tiles around it load), then the camera looks straight down from --alt m.
// Per spot also: drawn water at the spot and in a 5 x 5 grid over --r m (city.isWater), ground height.
//   node tools/v2/story/topdown_shots.mjs --port 5219 --at -2145,5372 --at -4079,5464 [--alt 260] [--r 80] [--tag map]
// Stills: docs/v2/shots/showcase_nov25/qa/topdown_<tag>_<x>_<z>.jpg
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const spots = [];
const o = {};
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--at') spots.push(args[++i].split(',').map(Number));
  else if (args[i].startsWith('--')) {
    const k = args[i].slice(2);
    o[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
  }
}
const PORT = o.port || 5219;
const ALT = +(o.alt || 260);
const RAD = +(o.r || 80);
const TAG = o.tag || 'spot';
const DIR = path.resolve('docs/v2/shots/showcase_nov25/qa');
fs.mkdirSync(DIR, { recursive: true });

await withBrowser(
  { width: 1280, height: 720, maxSeconds: 300 + spots.length * 90 },
  async (b) => {
    await b.goto(`http://127.0.0.1:${PORT}/?mute` + (o.q || ''));
    await b.waitFor(GAME_READY, 600);
    await startGame(b);
    for (const [x, z] of spots) {
      await b.eval(`(() => {
      game.teleport(${x}, null, ${z}, 0);
      game.cameraOverride = (dt, cam) => {
        cam.position.set(${x}, ${ALT}, ${z} + 0.01);
        cam.up.set(0, 0, -1);
        cam.lookAt(${x}, 0, ${z});
        return true;
      };
      return 1;
    })()`);
      await b.sleep(Number(o.wait || 20) * 1000);
      const info = JSON.parse(
        await b.eval(`JSON.stringify((() => {
        const c = game.city;
        let wet = 0;
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (c.isWater(${x} + i * ${RAD} / 2, ${z} + j * ${RAD} / 2)) wet++;
        return { water: c.isWater(${x}, ${z}), gy: +c.groundHeightAt(${x}, ${z}).toFixed(2), wet25: wet };
      })())`),
      );
      const f = path.join(DIR, `topdown_${TAG}_${x}_${z}.jpg`);
      await b.screenshot(f);
      console.log(
        JSON.stringify({
          at: [x, z],
          ...info,
          still: path.relative(process.cwd(), f),
        }),
      );
    }
    await b.eval(`(game.cameraOverride = null, 1)`);
  },
);
