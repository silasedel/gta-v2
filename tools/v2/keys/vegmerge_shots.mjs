#!/usr/bin/env node
// Keys vegetation draw merge check (Nov 24, 30 fps floor): the same Keys town spots with the merges off and on.
//   node tools/v2/keys/vegmerge_shots.mjs --url http://127.0.0.1:5204 --tag on [--q "&barktile=0&fieldmerge=0&veglod=0"]
// Stands at each spot with the 30 fps floor held at level 0 (and level 3 at the first spot), prints the draw calls and
// triangles, and saves docs/v2/shots/keys_nov24/<tag>_<spot>.png.
import { withBrowser, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (a[i].startsWith('--')) {
    o[a[i].slice(2)] = a[i + 1];
    i++;
  }
}
const OUT = 'docs/v2/shots/keys_nov24';
const SPOTS = [
  { id: 'town', x: -1050, z: 5398, h: -1.13 },
  { id: 'palms', x: -1139, z: 5475, h: -0.9 },
  { id: 'yard', x: -964, z: 5357, h: 2.0 },
];

await withBrowser({ width: 1512, height: 949, maxSeconds: 700 }, async (b) => {
  await b.goto(`${o.url}/?mute${o.q || ''}`);
  await startGame(b);
  for (const s of SPOTS) {
    await b.eval(`(() => {
      game.floor30.on = false;
      game.floor30.set(0);
      game.timeExternal = true;
      game.timeOfDay = 12;
      game.teleport(${s.x}, undefined, ${s.z}, ${s.h});
      return true;
    })()`);
    await b.sleep(s.id === 'town' ? 22000 : 12000);
    const levels = s.id === 'town' ? [0, 3] : [0];
    for (const lv of levels) {
      await b.eval(`game.floor30.set(${lv})`);
      await b.sleep(5000);
      const info = await b.eval(`(() => {
        const r = game.renderer.info.render;
        return JSON.stringify({ level: game.floor30.level, calls: r.calls, ktri: Math.round(r.triangles / 1000) });
      })()`);
      console.log(o.tag, s.id, info);
      await b.screenshot(`${OUT}/${o.tag}_${s.id}_l${lv}.png`);
    }
  }
  if (b.errors.length) {
    console.log('ERRORS', [...new Set(b.errors)].slice(0, 10).join('\n'));
  }
});
