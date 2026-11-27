#!/usr/bin/env node
// QA sweep (Nov 22, people) probe driver: boots the game, leaves the title, loads the QA page helpers (tools/v2/qa/tourPage.js,
// tools/v2/qa_nov21/page.js), then runs the steps of tools/v2/qa_nov22/people_<name>.steps.mjs
// (export default [{ name, until, max, eval, wait, shot }]: poll `until`, evaluate, wait s, screenshot).
//   perl -e 'alarm shift; exec @ARGV' 900 node tools/v2/qa_nov22/people_run.mjs street [--q "&foo=1"]
// Shots go to docs/v2/shots/qa_nov22/people/, results to docs/v2/reports/qa_nov22_people-<name>.json. Exit code 1 on console errors.
import fs from 'node:fs';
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
  await import(path.resolve(`tools/v2/qa_nov22/people_${name}.steps.mjs`))
).default;
const DIR = 'docs/v2/shots/qa_nov22/people';
const out = { steps: {} };
let bad = false;
await withBrowser(
  { width: 1600, height: 900, maxSeconds: +(opt('max') || 700) },
  async (b) => {
    const T0 = Date.now();
    const lg = (m) =>
      console.log(
        `[${Math.round((Date.now() - T0) / 1000)}s] ${m}`.slice(0, 2500),
      );
    await b.goto(
      'http://127.0.0.1:' +
        (opt('port') || 5244) +
        '/?mute=1' +
        (opt('q') || ''),
    );
    await b.waitFor(
      GAME_READY + " && typeof game.teleport === 'function'",
      400,
    );
    lg('ready');
    await startGame(b);
    await b.eval(fs.readFileSync('tools/v2/qa/tourPage.js', 'utf8'));
    await b.eval(fs.readFileSync('tools/v2/qa_nov21/page.js', 'utf8'));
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
          .eval(s.eval, 150000)
          .catch((e) => 'EVAL ERROR ' + String(e).slice(0, 300));
        out.steps[s.name || 'eval'] = v;
        if (s.log !== false)
          lg(
            (s.name || 'eval') +
              ' ' +
              (typeof v === 'string' ? v : JSON.stringify(v)),
          );
      }
      if (s.wait) await b.sleep(s.wait * 1000);
      if (s.shot)
        lg(
          'shot ' +
            (await b.screenshot(path.join(DIR, s.shot), {
              format: 'jpeg',
              quality: 82,
            })),
        );
      if (s.zf) {
        const r = await b
          .eval(
            `game.zfight({ scale: 0.5 }).then((x) => { window.__zfo = x.overlay; delete x.overlay; return JSON.stringify(x); })`,
            90000,
          )
          .catch((e) => '{}');
        const j = JSON.parse(r || '{}');
        if (j.flagged > 40) {
          const url = await b.eval('window.__zfo || ""');
          if (url)
            fs.writeFileSync(
              path.join(DIR, s.zf),
              Buffer.from(url.split(',')[1], 'base64'),
            );
        }
        out.steps[(s.name || 'eval') + ':zf'] = {
          flagged: j.flagged,
          pairs: (j.pairs || []).slice(0, 8),
        };
        lg(
          `zf ${j.flagged} ` +
            JSON.stringify(
              (j.pairs || [])
                .slice(0, 5)
                .map((p) => `${p.px} ${p.a} <-> ${p.b} @${p.at}`),
            ),
        );
      }
    }
    const errs = [...new Set(b.errors.filter((e) => !/favicon/.test(e)))];
    out.errors = errs;
    if (errs.length) {
      bad = true;
      console.log(
        'CONSOLE ERRORS (' +
          errs.length +
          '):\n' +
          errs.slice(0, 20).join('\n'),
      );
    } else console.log('console errors: 0');
  },
);
fs.writeFileSync(
  `docs/v2/reports/qa_nov22_people-${name}.json`,
  JSON.stringify(out, null, 1),
);
process.exit(bad ? 1 : 0);
