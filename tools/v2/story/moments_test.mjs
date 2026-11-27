#!/usr/bin/env node
// Big moments and arrivals check (story polish, Nov 21; src/story/moments.js):
//   arrival  - walking up to an arrival place shows the HUD name card, no cutscene
//   yacht    - joining the yacht party plays moment.yachtJoin (stills per shot), he ends on the aft deck
//   fail     - a mission fail that is not a death plays moment.missionFailed, then the Mission Failed card
// Stills: docs/v2/shots/story_nov21/after/moment_*.jpg; report docs/v2/reports/story_polish_nov21_moments.json
//   node tools/v2/story/moments_test.mjs [--only arrival,yacht,fail]
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY, startGame } from '../browser.mjs';

const BASE = 'http://127.0.0.1:5200/';
const i = process.argv.indexOf('--only');
const ONLY =
  i > 0 ? process.argv[i + 1].split(',') : ['arrival', 'yacht', 'fail'];
const DIR = path.resolve('docs/v2/shots/story_nov21/after');
const REPORT = path.resolve('docs/v2/reports/story_polish_nov21_moments.json');
fs.mkdirSync(DIR, { recursive: true });
const report = { arrival: null, yacht: null, fail: null, errors: [] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// film the running cutscene: one still per shot (~50 % in), until it ends
async function film(b, prefix, maxS = 40) {
  const seen = new Set();
  const shots = [];
  for (let k = 0; k < maxS * 4; k++) {
    const q = JSON.parse(
      await b.eval(`JSON.stringify((() => { const cs = game.story.cutscenes.active; if (!cs) return null;
        const s = (cs.def.shots || [])[cs.shot || 0] || {}; const start = (cs.def.shots || []).slice(0, cs.shot || 0).reduce((a, x) => a + (x.dur || 4), 0);
        const sub = document.querySelector('.st-sub.on');
        return { id: cs.id, shot: cs.shot || 0, into: (cs.t - start) / (s.dur || 4), sub: sub ? sub.textContent : null }; })())`),
    );
    if (!q) {
      if (shots.length) break;
      await sleep(250);
      continue;
    }
    const key = q.id + q.shot;
    if (q.into > 0.45 && !seen.has(key)) {
      seen.add(key);
      const f = path.join(DIR, `${prefix}_s${q.shot}.jpg`);
      await b.screenshot(f);
      shots.push({ f: path.relative(process.cwd(), f), ...q });
      console.log('  still', q.id, q.shot, q.sub || '');
    }
    await sleep(250);
  }
  return shots;
}

await withBrowser({ width: 1280, height: 720, maxSeconds: 900 }, async (b) => {
  await b.goto(BASE + '?mute');
  await b.waitFor(GAME_READY, 600);
  await startGame(b);
  await b.eval(`(game.cutsceneSlow = 2, 1)`);
  b.errors.length = 0;

  if (ONLY.includes('arrival')) {
    // the first arrival place with a frame: walk the player into its radius
    const r = JSON.parse(
      await b.eval(`(async () => {
        game.intros.reset();
        const pl = game.intros.places.find((p) => { try { return p.frame(game); } catch (e) { return null; } });
        if (!pl) return JSON.stringify({ none: true });
        const f = pl.frame(game);
        game.teleport(f.x + 3, null, f.z + 3, 0);
        return JSON.stringify({ id: pl.id, x: f.x, z: f.z });
      })()`),
    );
    let card = null;
    let cs = null;
    for (let k = 0; k < 30 && !card; k++) {
      await sleep(500);
      card = await b.eval(
        `(() => { const e = document.querySelector('.ps-place.on'); return e ? e.textContent : null; })()`,
      );
      cs =
        cs ||
        (await b.eval(
          `document.body.classList.contains('pm-intro') ? 'intro playing' : null`,
        ));
    }
    await b.screenshot(path.join(DIR, 'moment_arrival_card.jpg'));
    report.arrival = { place: r, card, cutscene: cs, ok: !!card && !cs };
    console.log('arrival', JSON.stringify(report.arrival));
  }

  if (ONLY.includes('yacht')) {
    await b.eval(
      `(() => { const d = { x: 2090, z: 360 }; game.teleport(d.x, null, d.z, 0); return 1; })()`,
    );
    let foot = null;
    for (let k = 0; k < 60 && !foot; k++) {
      await sleep(1000);
      foot = JSON.parse(
        await b.eval(
          `JSON.stringify((() => { const Y = (game.yachtParty || game.activities?.yachtParty)?.state; return Y && Y.gangFoot && Y.toW ? Y.gangFoot : null; })())`,
        ),
      );
    }
    if (foot) {
      await b.eval(`(game.teleport(${foot.x}, null, ${foot.z}, 0), 1)`);
      // the guest list loads its people first: wait until (nearly) all of them are on deck
      for (let k = 0; k < 60; k++) {
        await sleep(1000);
        const n = await b.eval(`(game.yachtParty.state.guests || []).length`);
        if (n >= 18) break;
      }
      report.guests = await b.eval(
        `(game.yachtParty.state.guests || []).length`,
      );
      console.log('guests on deck', report.guests);
      await b.eval(
        `((game.yachtParty || game.activities.yachtParty).admit('bribe'), 1)`,
      );
      const shots = await film(b, 'moment_yacht');
      await sleep(1500);
      const after = JSON.parse(
        await b.eval(`JSON.stringify((() => { const A = game.yachtParty || game.activities.yachtParty; const p = game.player.position;
          return { status: A.status, y: +p.y.toFixed(2), cue: game.score?.state?.().cue, onBoard: A.state && A.state.deckBox ? true : null }; })())`),
      );
      await b.screenshot(path.join(DIR, 'moment_yacht_after.jpg'));
      report.yacht = { shots, after };
    } else report.yacht = { error: 'the yacht site never built' };
    console.log('yacht', JSON.stringify(report.yacht?.after || report.yacht));
  }

  if (ONLY.includes('fail')) {
    // a later mission with a fail rule, failed by code where it stands
    await b.eval(`(async () => {
      for (const id of game.story.intro) await game.story.skipMission(id, { save: false, teleport: false });
      game.story.startMission('intro2.packages', { from: 'play' });
      return 1; })()`);
    for (let k = 0; k < 60; k++) {
      await sleep(1000);
      const ok = await b.eval(
        `!!(game.story.active && !game.story.active.starting && !game.story.cutscenes.active)`,
      );
      if (ok) break;
    }
    await sleep(2000);
    await b.eval(`(game.story.active.ctx.fail('The boat was destroyed.'), 1)`);
    const shots = await film(b, 'moment_fail', 20);
    let card = null;
    for (let k = 0; k < 20 && !card; k++) {
      await sleep(500);
      card = await b.eval(
        `(() => { const e = document.querySelector('.st-fail.on'); return e ? e.textContent.slice(0, 80) : null; })()`,
      );
    }
    await b.screenshot(path.join(DIR, 'moment_fail_card.jpg'));
    report.fail = { shots, card };
    console.log('fail', JSON.stringify({ n: shots.length, card }));
    await b.eval(
      `(() => { const x = document.querySelector('[data-act="quit"]'); if (x) x.click(); return 1; })()`,
    );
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
