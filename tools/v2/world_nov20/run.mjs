#!/usr/bin/env node
// World / audio pass (Nov 20) test driver: boots the full game in the shared test browser, leaves the title, then runs
// the steps of a scenario module (tools/v2/world_nov20/<name>.steps.mjs: export default [{ until, eval, wait, shot }],
// run in that order: poll `until` (max s), evaluate, wait s, screenshot).
//   perl -e 'alarm shift; exec @ARGV' 900 node tools/v2/world_nov20/run.mjs marathon [--q "&foo=1"] [--sound]
// --suffix X replaces {S} in shot names (A/B runs). --sound leaves the page unmuted (radio checks by measurement); otherwise ?mute=1. Shots go to docs/v2/shots/world_nov20/.
// Exit code 1 on console errors.
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const a = process.argv.slice(2);
const name = a[0];
const opt = (k) => {
  const i = a.indexOf('--' + k);
  return i < 0
    ? null
    : a[i + 1] && !a[i + 1].startsWith('--')
      ? a[i + 1]
      : true;
};
const steps = (
  await import(path.resolve(`tools/v2/world_nov20/${name}.steps.mjs`))
).default;
const DIR = 'docs/v2/shots/world_nov20';
let bad = false;
await withBrowser({ width: 1600, height: 900, maxSeconds: 560 }, async (b) => {
  const T0 = Date.now();
  const lg = (m) =>
    console.log(`[${Math.round((Date.now() - T0) / 1000)}s] ${m}`);
  const q = (opt('sound') ? '?' : '?mute=1') + (opt('q') || '');
  await b.goto('http://127.0.0.1:5200/' + q);
  await b.waitFor(GAME_READY + " && typeof game.teleport === 'function'", 400);
  lg('ready');
  await startGame(b);
  lg('started');
  for (const s of steps) {
    if (s.until) {
      for (let i = 0; i < (s.max || 30); i++) {
        if (await b.eval(s.until).catch(() => false)) break;
        await b.sleep(1000);
      }
    }
    if (s.eval) {
      const v = await b
        .eval(s.eval)
        .catch((e) => 'EVAL ERROR ' + String(e).slice(0, 300));
      if (s.log !== false)
        lg(
          (s.name || 'eval') +
            ' ' +
            (typeof v === 'string' ? v : JSON.stringify(v)),
        );
    }
    if (s.wait) await b.sleep(s.wait * 1000);
    if (s.shot) {
      const f = s.shot.replace('{S}', opt('suffix') || '');
      lg('shot ' + (await b.screenshot(path.join(DIR, f))));
    }
  }
  const errs = [...new Set(b.errors.filter((e) => !/favicon/.test(e)))];
  if (errs.length) {
    bad = true;
    console.log(
      'CONSOLE ERRORS (' + errs.length + '):\n' + errs.slice(0, 20).join('\n'),
    );
  } else console.log('console errors: 0');
});
process.exit(bad ? 1 : 0);
