#!/usr/bin/env node
// Story 5 helper: boots the game (intro skipped), runs one async JS snippet in the page and prints what it returns.
//   node tools/v2/story/story5_probe.mjs --js '<async body>' [--port 5207]
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf('--' + k);
  return i >= 0 ? args[i + 1] : d;
};
await withBrowser({ width: 960, height: 540, maxSeconds: 300 }, async (b) => {
  await b.goto(`http://127.0.0.1:${opt('port', '5207')}/?mute=1&intro=0`);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  const out = await b.eval(
    `(async () => { ${opt('js', 'return 1;')} })().then((r) => JSON.stringify(r))`,
  );
  console.log(out);
  const errs = [...new Set(b.errors)].filter(
    (e) => !/favicon|HMR|vite/.test(e),
  );
  console.log('errors', errs.length, errs.slice(0, 4).join('\n'));
});
