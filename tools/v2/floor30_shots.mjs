#!/usr/bin/env node
// Screenshots of the same downtown spot at each 30 fps floor level (src/render/floor30.v2.js), to check the look.
//   node tools/v2/floor30_shots.mjs --url http://127.0.0.1:5200 --out <dir>
import { withBrowser, startGame } from './browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (a[i].startsWith('--')) {
    o[a[i].slice(2)] = a[i + 1];
    i++;
  }
}

await withBrowser({ width: 1512, height: 949, maxSeconds: 560 }, async (b) => {
  await b.goto(`${o.url}/?mute`);
  await startGame(b);
  await b.eval(`(() => {
    game.floor30.on = false;
    game.teleport(407, undefined, -110, 0);
    return true;
  })()`);
  await b.sleep(20000);
  for (const lv of [0, 3]) {
    await b.eval(`game.floor30.set(${lv})`);
    await b.sleep(9000);
    const info = await b.eval(
      `({ level: game.floor30.level, calls: game.renderer.info.render.calls, radii: game.city.streamer.radii() })`,
    );
    console.log(JSON.stringify(info));
    console.log('SHOT', await b.screenshot(`${o.out}/floor_${lv}.png`));
  }
  if (b.errors.length) {
    console.log('ERRORS', [...new Set(b.errors)].slice(0, 10).join('\n'));
  }
});
