#!/usr/bin/env node
// Story 5: does the AI actually race? Starts one Southline Cup race (cutscene skipped, the player boarded), lets the
// countdown run, then leaves the player idle on the grid and logs every AI boat (next gate, speed, distance left)
// every 5 s, plus the buoy count. The player's boat is pulled along behind the pack. Two stills of the pack into docs/v2/shots/missions_nov22/story5_<race>/ai_*.png.
//   node tools/v2/story/story5_ai.mjs [--race story5.raceBay] [--seconds 45] [--port 5207]
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf('--' + k);
  return i >= 0 ? args[i + 1] : d;
};
const RACE = opt('race', 'story5.raceBay');
const SECONDS = +opt('seconds', 45);
const PORT = opt('port', '5207');
const ORDER = ['story5.raceBay', 'story5.raceKeys', 'story5.raceGlades'];
const DIR = path.resolve(
  'docs/v2/shots/missions_nov22',
  'story5_' + RACE.replace(/^story5\./, ''),
);

await withBrowser({ width: 1280, height: 720, maxSeconds: 400 }, async (b) => {
  await b.goto(`http://127.0.0.1:${PORT}/?mute=1&intro=0`);
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  b.errors.length = 0;
  await b.eval(`(async () => {
    game.story.state.reset();
    await game.story.skipIntro({ save: false });
    for (const id of ${JSON.stringify(ORDER)}) {
      if (id === ${JSON.stringify(RACE)}) break;
      await game.story.skipMission(id, { save: false, teleport: false });
    }
    game.story.startMission(${JSON.stringify(RACE)}, { from: 'test' });
    return 1;
  })()`);
  // skip the briefing, board, wait for GO
  for (let i = 0; i < 120; i++) {
    await b.sleep(1000);
    const st = await b.eval(`(() => {
      const S = game.story;
      if (S.cutscenes.active) { S.cutscenes.active.skipped = true; return 'cs'; }
      const r = S.active;
      if (!r || r.starting) return 'starting';
      const step = r.def.steps[r.index];
      if (step.id === 'grid') { step.auto(r.ctx); return 'grid'; }
      return step.id;
    })()`);
    if (st === 'race') break;
  }
  const log = [];
  // the player's boat trails the pack (so the AI never drops out of the boat system's 320 m simulation ring)
  const follow = () =>
    b.eval(`(() => {
      const R = game.story.active?.ctx?.data?.race;
      if (!R || !R.me) return 0;
      let best = null;
      for (const r of R.racers) if (!best || r.next > best.next) best = r;
      const p = best.b.body.translation();
      const t = R.me.body.translation();
      const d = Math.hypot(p.x - t.x, p.z - t.z);
      if (d > 120) R.me.body.setTranslation({ x: p.x + (t.x - p.x) * (80 / d), y: t.y, z: p.z + (t.z - p.z) * (80 / d) }, true);
      return 1;
    })()`);
  for (let t = 0; t <= SECONDS; t += 5) {
    const row = await b.eval(`JSON.stringify((() => {
      const R = game.story.active?.ctx?.data?.race;
      if (!R) return null;
      return {
        buoys: R.buoys.length,
        pos: R.position,
        racers: R.racers.map((r) => {
          const p = r.b.body.translation();
          return { next: r.next, v: +(r.b.speed || 0).toFixed(1), x: Math.round(p.x), z: Math.round(p.z),
            frozen: !!r.b.frozen, cruise: +r.b.ai.cruise.toFixed(1) };
        }),
      };
    })())`);
    console.log(`t ${t}s ${row}`);
    log.push(row);
    if (t === 10 || t === 30) {
      // a chase camera look at the pack: behind the leading AI boat
      await b.screenshot(path.join(DIR, `ai_${t}s.png`));
    }
    await follow();
    await b.sleep(5000);
  }
  const errs = [...new Set(b.errors)].filter(
    (e) => !/favicon|\[HMR\]|\[vite\]/.test(e),
  );
  console.log('errors', errs.length, errs.slice(0, 5).join('\n'));
});
