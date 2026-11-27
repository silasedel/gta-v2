#!/usr/bin/env node
// Talking mouths during real story lines: plays intro missions fresh (default intro2.counselor1, intro2.switchNico) and
// takes a still whenever a voiced line has someone's mouth open (game.mouth.stats.k), with the speaker logged.
//   SL_PORT=52xx perl -e 'alarm shift; exec @ARGV' 900 node tools/v2/story/mouth_lines.mjs [--missions a,b] [--out dir]
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const arg = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
const OUT = arg('--out', 'docs/v2/shots/qa_nov22/mouth');
const LIST = arg('--missions', 'intro2.counselor1,intro2.switchNico').split(
  ',',
);
fs.mkdirSync(OUT, { recursive: true });
const log = (...m) => console.log('[lines]', ...m);

await withBrowser({ width: 1280, height: 720, maxSeconds: 840 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute&intro=1');
  await b.waitFor(GAME_READY, 480);
  await startGame(b);
  for (const id of LIST) {
    await b.eval(`(async () => {
      game.story.quitMission();
      game.story.state.reset();
      for (const m of game.story.intro) { if (m === '${id}') break; await game.story.skipMission(m, { save: false, teleport: false }); }
      game.story.startMission('${id}', { from: 'play' });
      return 1;
    })()`);
    await b.waitFor('game.story.cutscenes.active', 200).catch(() => null);
    let shots = 0;
    let lastWho = '';
    const t0 = Date.now();
    while (Date.now() - t0 < 90000 && shots < 6) {
      const s = JSON.parse(
        await b.eval(
          'JSON.stringify({ cut: !!game.story.cutscenes.active, m: game.mouth && game.mouth.stats })',
        ),
      );
      if (!s.cut) break;
      if (s.m && s.m.k > 0.3 && s.m.who !== lastWho) {
        lastWho = s.m.who;
        const f = path.join(OUT, `${id}_${shots}.png`);
        await b.screenshot(f);
        log(id, shots, JSON.stringify(s.m));
        shots++;
      }
      await b.sleep(250);
    }
    log(id, 'done', shots);
  }
  log('errors', JSON.stringify([...new Set(b.errors)].slice(0, 6)));
});
