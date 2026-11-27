#!/usr/bin/env node
// Seagulls smoke test (Nov 25): boot the game on its own Vite port, go to the Key Largo bay shore, report
// game.gulls.stats and console errors, one screenshot.
//   node tools/v2/wildlife/gulls_smoke.mjs [--port 5218] [--x -1040 --z 5140]
import { withBrowser, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (a[i].startsWith('--')) o[a[i].slice(2)] = a[i + 1];
}
const PORT = o.port || 5218;
const X = +(o.x ?? -1040);
const Z = +(o.z ?? 5140);
const OUT = 'docs/v2/shots/showcase_nov25/gulls';

await withBrowser({ width: 1280, height: 720, maxSeconds: 420 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute`);
  await startGame(b);
  await b.eval(
    `(() => { game.timeOfDay = 10.5; game.timeExternal = true; game.teleport(${X}, null, ${Z}, 0); return 1; })()`,
  );
  await b.sleep(12000);
  const r =
    await b.eval(`JSON.stringify({ stats: game.gulls?.stats, loaded: !!game.gulls?.models?.info?.frames,
    info: game.gulls?.models?.info, coast: game.gulls ? 1 : 0 })`);
  console.log(r);
  await b.screenshot(`${OUT}/smoke.jpg`, { quality: 80 });
  console.log('ERRORS', JSON.stringify(b.errors.slice(0, 10)));
});
