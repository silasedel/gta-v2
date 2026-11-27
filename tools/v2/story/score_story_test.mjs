#!/usr/bin/env node
// Story score checks the music pass left open (story polish, Nov 21):
//   1. a long looping bed played past its end: the next pass starts under the old one's fade (no gap, no stop);
//   2. a Retry from a checkpoint: the music of that part comes back with the checkpoint's step
//      (intro2.robbery from 'aim', intro2.escape from 'roofs', intro2.swamp from 'approach' / 'escape',
//      intro2.seaplane from 'fly').
// Report: docs/v2/reports/story_polish_nov21_music.json
//   node tools/v2/story/score_story_test.mjs [--only loop|retry]
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const BASE = 'http://127.0.0.1:5200/';
const ONLY = (() => {
  const i = process.argv.indexOf('--only');
  return i > 0 ? process.argv[i + 1] : null;
})();
const REPORT = path.resolve('docs/v2/reports/story_polish_nov21_music.json');
const report = { loop: [], retry: {}, errors: [] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// the missions and the checkpoint step to fail at, with the cue that must play after the Retry
const RETRY = [
  { id: 'intro2.robbery', step: 'aim', cue: 'robbery' },
  { id: 'intro2.escape', step: 'roofs', cue: 'chase' },
  { id: 'intro2.swamp', step: 'approach', cue: 'swamp' },
  { id: 'intro2.swamp', step: 'escape', cue: 'rescue' },
  { id: 'intro2.seaplane', step: 'fly', cue: 'flight' },
];

await withBrowser({ width: 1024, height: 576, maxSeconds: 1500 }, async (b) => {
  const lg = (...a) =>
    console.log(new Date().toISOString().slice(11, 19), ...a);
  await b.goto(BASE + '?mute&intro=1');
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval('game.audio.ctx && game.audio.ctx.resume()');
  b.errors.length = 0;
  const state = async () =>
    JSON.parse(await b.eval('JSON.stringify(game.score.state())'));

  if (!ONLY || ONLY === 'loop') {
    // 1. the loop: 'bales' sought to 26 s before its end, then watched over the loop point
    await b.eval(`(game.score.play('bales', { xf: 0.2 }), 1)`);
    await sleep(2500);
    const dur = await b.eval(`game.score.currentElement().duration`);
    await b.eval(`(game.score.currentElement().currentTime = ${dur} - 26, 1)`);
    lg('bales duration', dur);
    for (let i = 0; i < 18; i++) {
      await sleep(2000);
      const s = await state();
      const el = JSON.parse(
        await b.eval(
          `JSON.stringify((() => { const e = game.score.currentElement(); return e ? { t: +e.currentTime.toFixed(2), paused: e.paused, ready: e.readyState } : null; })())`,
        ),
      );
      report.loop.push({
        i,
        cue: s.cue,
        t: s.t,
        el,
        fading: s.fading,
        log: s.log.slice(-3),
      });
      lg('loop', i, s.cue, el && el.t, s.fading.join(','));
    }
    await b.eval(`(game.score.stop(0.3), 1)`);
  }

  if (!ONLY || ONLY === 'retry') {
    for (const r of RETRY) {
      const key = r.id + '#' + r.step;
      lg('retry', key);
      await b.eval(`(async () => {
        game.story.quitMission();
        game.story.state.reset();
        for (const id of game.story.intro) { if (id === ${JSON.stringify(r.id)}) break;
          await game.story.skipMission(id, { save: false, teleport: false }); }
        game.story.startMission(${JSON.stringify(r.id)}, { from: 'play' });
        return 1; })()`);
      // jump the run to the checkpoint step (cutscenes before it skipped), then fail there and Retry
      let at = null;
      for (let i = 0; i < 120 && !at; i++) {
        await sleep(1000);
        at =
          await b.eval(`(() => { const S = game.story; const cs = S.cutscenes.active; if (cs) { cs.skipped = true; return null; }
          const a = S.active; if (!a || a.starting) return null;
          const k = a.def.steps.findIndex((s) => s.id === ${JSON.stringify(r.step)});
          if (a.index === k) return 'at';
          if (a.index < k) { try { a.ctx.next(); } catch (e) {} }
          return null; })()`);
      }
      await sleep(2500);
      const before = await state();
      await b.eval(
        `(game.story.active.ctx.fail('test: retry from the checkpoint'), 1)`,
      );
      let clicked = false;
      for (let i = 0; i < 60 && !clicked; i++) {
        await sleep(500);
        clicked = await b.eval(
          `(() => { const x = document.querySelector('[data-act="retry"]'); if (x) { x.click(); return true; } return false; })()`,
        );
      }
      const after = [];
      for (let i = 0; i < 10; i++) {
        await sleep(1500);
        const cs = await b.eval(
          `(() => { const c = game.story.cutscenes.active; if (c) c.skipped = true; return c ? c.id : null; })()`,
        );
        const s = await state();
        const step = await b.eval(
          `(() => { const a = game.story.active; return a ? (a.def.steps[a.index] || {}).id || null : null; })()`,
        );
        after.push({ cue: s.cue, t: s.t, step, cs });
      }
      const ok = after.slice(-4).some((x) => x.cue === r.cue);
      report.retry[key] = {
        reached: !!at,
        clicked,
        before: before.cue,
        after,
        ok,
      };
      lg(key, ok ? 'OK' : 'NOT OK', JSON.stringify(after.slice(-2)));
    }
    await b.eval('(game.story.quitMission(), 1)');
  }
  report.errors = [...new Set(b.errors)].filter(
    (e) => !/favicon|\[HMR\]|\[vite\]/.test(e),
  );
});
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
console.log(
  '->',
  path.relative(process.cwd(), REPORT),
  'errors',
  report.errors.length,
);
