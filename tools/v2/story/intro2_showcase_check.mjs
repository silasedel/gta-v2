#!/usr/bin/env node
// Intro v2 showcase check (Nov 24): starts each of the first intro missions fresh (the ones before it skipped), lets it
// run, and measures what a recording would show: fps over a few seconds (rAF frame times, frames over 33 ms), the
// floor30 level, draw calls, plus one still per mission. Also films the opening's prison cut (the cell shot) and the
// escape's police radio card (the suspect description while playing as Mari).
//   SL_PORT=5211 node tools/v2/story/intro2_showcase_check.mjs [--tag after] [--missions a,b]
// Stills: docs/v2/shots/showcase_nov24/intro/<tag>_*.jpg; report: docs/v2/reports/intro2-showcase-<tag>.json
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const args = process.argv.slice(2);
const o = {};
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) continue;
  const k = args[i].slice(2);
  o[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
}
const TAG = String(o.tag || 'after');
const DIR = path.resolve('docs/v2/shots/showcase_nov24/intro');
const REPORT = path.resolve(`docs/v2/reports/intro2-showcase-${TAG}.json`);
const MISSIONS = String(
  o.missions ||
    'intro2.opening,intro2.prisonCell,intro2.prisonWalk,intro2.counselor1,intro2.robbery,intro2.escape',
).split(',');
fs.mkdirSync(DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { tag: TAG, missions: {}, errors: [] };

const FPS = (s) => `(async () => {
  const ts = [];
  let last = performance.now();
  const t0 = last;
  await new Promise((done) => {
    const f = (t) => {
      ts.push(t - last);
      last = t;
      if (t - t0 < ${s * 1000}) requestAnimationFrame(f);
      else done();
    };
    requestAnimationFrame(f);
  });
  ts.sort((a, b) => a - b);
  const mean = ts.reduce((a, b) => a + b, 0) / ts.length;
  const ri = game.renderer?.info?.render || {};
  return JSON.stringify({
    fps: +(1000 / mean).toFixed(1),
    p90ms: +ts[Math.floor(ts.length * 0.9)].toFixed(1),
    maxms: +ts[ts.length - 1].toFixed(1),
    over33: ts.filter((x) => x > 33).length,
    frames: ts.length,
    floor30: game.floor30 ? game.floor30.level : null,
    calls: ri.calls,
    tris: ri.triangles,
  });
})()`;

const START = (id) => `(async () => {
  game.story.quitMission();
  game.story.state.reset();
  for (const m of game.story.intro) {
    if (m === ${JSON.stringify(id)}) break;
    await game.story.skipMission(m, { save: false, teleport: false });
  }
  game.story.startMission(${JSON.stringify(id)}, { from: 'play' });
  return 1;
})()`;

const STATE = `JSON.stringify((() => {
  const r = game.story.active;
  const cs = game.story.cutscenes.active;
  return {
    m: r ? r.def.id : null,
    step: r ? (r.def.steps[r.index] || {}).id || r.index : null,
    cs: cs ? cs.id : null,
    t: cs ? +cs.t.toFixed(1) : null,
  };
})())`;

async function shot(b, name) {
  const f = path.join(DIR, `${TAG}_${name}.jpg`);
  await b.screenshot(f, { format: 'jpeg', quality: 82 });
  return path.relative(process.cwd(), f);
}

// wait until the running cutscene reaches scene second `t` (or it ends)
async function untilCs(b, id, t, maxS = 240) {
  for (let k = 0; k < maxS * 4; k++) {
    const s = JSON.parse(await b.eval(STATE));
    if (s.cs === id && s.t >= t) return s;
    if (k > 20 && s.cs !== id && s.m && s.step !== 'meet') return s;
    await sleep(250);
  }
  return null;
}

await withBrowser({ width: 1600, height: 900, maxSeconds: 1500 }, async (b) => {
  const T0 = Date.now();
  const lg = (m) =>
    console.log(`[${Math.round((Date.now() - T0) / 1000)}s] ${m}`);
  await b.goto('http://127.0.0.1:5200/?mute&intro=1' + (o.q || ''));
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  b.errors.length = 0;
  for (const id of MISSIONS) {
    const M = (report.missions[id] = {});
    await b.eval(START(id));
    // let the mission load and its first scene / step settle
    for (let k = 0; k < 120; k++) {
      await sleep(500);
      const s = JSON.parse(await b.eval(STATE));
      if (s.m === id && (s.cs ? s.t > 2 : k > 12)) break;
    }
    M.state = JSON.parse(await b.eval(STATE));
    M.perf = JSON.parse(await b.eval(FPS(5)));
    M.shot = await shot(b, id.replace('intro2.', ''));
    lg(`${id} ${JSON.stringify(M.state)} ${JSON.stringify(M.perf)}`);
    if (id === 'intro2.opening') {
      // the prison cut: the corridor and the cell (rain streaks and Mari's arms)
      await untilCs(b, 'opening.meet', 52);
      M.cell = await shot(b, 'opening_cell');
      M.cellPerf = JSON.parse(await b.eval(FPS(3)));
      lg('opening cell ' + JSON.stringify(M.cellPerf));
    }
    if (id === 'intro2.escape') {
      // the police chase: wait for a dispatch description on the radio card
      let card = null;
      for (let k = 0; k < 60 && !card; k++) {
        await sleep(1000);
        card = await b.eval(
          `(() => { const t = document.body.innerText; const m = t.match(/(Suspect is|Be advised|Repeating|Description again)[^\\n]*/); return m ? m[0] : null; })()`,
        );
        if (k === 6)
          await b.eval(`(game.wanted?.setLevel?.(2), 1)`).catch(() => null);
      }
      M.radio = card;
      M.radioShot = await shot(b, 'escape_radio');
      lg('escape radio ' + card);
    }
  }
  report.errors = [...new Set(b.errors)].slice(0, 40);
  await b.eval(`(game.story.quitMission(), 1)`).catch(() => null);
});
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
console.log('report', path.relative(process.cwd(), REPORT));
console.log('errors', report.errors.length, report.errors.slice(0, 10));
