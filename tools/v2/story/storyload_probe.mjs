#!/usr/bin/env node
// Story loading screen probe (Nov 22, src/story/storyLoad.js): New Game from the menu (?menu=1, Restart Story), the
// time from Enter on the menu to the first picture (game.storyLoadLog.firstShotMs), then each intro part is played
// for --play seconds and skipped (story.skipActive, the way a pass chains on), and every start's wait on black is
// read from game.storyLoadLog.transitions. Stills: a few moments of the loading screen, the card and the first shot.
//   SL_PORT=5241 perl -e 'alarm shift; exec @ARGV' 420 node tools/v2/story/storyload_probe.mjs [--q '&storyload=0']
//     [--parts 5] [--play 10] [--out docs/v2/shots/storyload] [--tag after]
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY } from '../browser.mjs';

const a = process.argv.slice(2);
const o = {};
for (let i = 0; i < a.length; i++) {
  if (!a[i].startsWith('--')) continue;
  const k = a[i].slice(2);
  o[k] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
}
const OUT = o.out || 'docs/v2/shots/storyload';
const TAG = o.tag || 'run';
const PARTS = +(o.parts || 4);
const PLAY = +(o.play || 6);
const Q = o.q || '';
fs.mkdirSync(OUT, { recursive: true });
const log = (...m) => console.log('[storyload]', ...m);

const result = { tag: TAG, q: Q };
await withBrowser({ width: 1280, height: 720, maxSeconds: 540 }, async (b) => {
  await b.goto('http://127.0.0.1:5200/?mute=1&menu=1&newgame=1' + Q);
  await b.waitFor(GAME_READY, 300);
  await b.sleep(2000);
  // Enter on the first item (Play / New Game)
  for (let i = 0; i < 20; i++) {
    if (await b.eval("document.querySelector('.sl-load') ? 1 : 0")) break;
    await b.key('Enter', true, 'Enter');
    await b.key('Enter', false, 'Enter');
    await b.sleep(900);
  }
  const t0 = Date.now();
  let shotLoad = false;
  for (;;) {
    const s = JSON.parse(
      await b.eval(
        `JSON.stringify({ f: game.storyLoadLog && game.storyLoadLog.firstShotMs,
            msg: (document.querySelector('.sl-msg') || {}).textContent || null })`,
      ),
    );
    if (!shotLoad && s.msg && Date.now() - t0 > 6000) {
      shotLoad = true;
      await b.screenshot(path.join(OUT, TAG + '_loading.jpg'));
    }
    if (s.f != null) break;
    if (Date.now() - t0 > 200000) break;
    await b.sleep(500);
  }
  await b.sleep(1500);
  await b.screenshot(path.join(OUT, TAG + '_first.jpg'));
  // the intro parts, each played a little and skipped
  for (let i = 0; i < PARTS; i++) {
    await b.sleep(PLAY * 1000);
    const id = await b.eval(
      "game.story.active ? game.story.active.def.id : 'none'",
    );
    log('skip', id);
    result.log = JSON.parse(await b.eval('JSON.stringify(game.storyLoadLog)'));
    result.errors = b.errors.slice(0, 20);
    fs.writeFileSync(
      path.join(OUT, TAG + '.json'),
      JSON.stringify(result, null, 2),
    );
    // a cutscene is skipped the way the player does (the part ends and the next one chains on); a playable part is
    // skipped through the runner; if nothing chained on, Play starts the next part
    await b.eval(`(() => {
      const cs = game.story.cutscenes.active;
      if (cs) cs.skipped = true;
      else game.story.skipActive();
      return 1;
    })()`);
    await b.sleep(4000);
    await b.eval(`(() => {
      const st = game.story;
      if (st.active && st.active.def.id === ${JSON.stringify(id)} && !st.cutscenes.active) st.skipActive();
      return 1;
    })()`);
    // wait for the next start to show a picture
    const n0 = await b.eval('game.storyLoadLog.transitions.length');
    const w0 = Date.now();
    let carded = false;
    while (Date.now() - w0 < 90000) {
      await b.sleep(400);
      if (
        !carded &&
        (await b.eval("document.querySelector('.sl-card.in') ? 1 : 0"))
      ) {
        carded = true;
        await b.screenshot(path.join(OUT, `${TAG}_card_${i}.jpg`));
      }
      const n = await b.eval('game.storyLoadLog.transitions.length');
      if (n > n0) break;
      if (Date.now() - w0 > 12000) {
        await b.eval(
          '(!game.story.active && !game.story.cutscenes.active && game.story.beginPlay(), 1)',
        );
      }
    }
  }
  result.log = JSON.parse(await b.eval('JSON.stringify(game.storyLoadLog)'));
  result.report = JSON.parse(
    await b.eval('JSON.stringify(game.storyLoadReport || null)'),
  );
  result.errors = b.errors.slice(0, 20);
  await b.screenshot(path.join(OUT, TAG + '_end.jpg'));
});
fs.writeFileSync(
  path.join(OUT, TAG + '.json'),
  JSON.stringify(result, null, 2),
);
log(JSON.stringify(result, null, 1));
