#!/usr/bin/env node
// Showcase entry check (Nov 24): picks an entry on the title menu's Showcase screen (src/story/showcase.js) the way the
// user does, then checks the part from that state.
//   yacht  the pier at 22:00 (clock held), walk up the pier to the bouncer, E, bribe, the join moment, a minute later
//          the hour has not moved
//   intro  the opening scene starts (street stills), then the prison cell mission follows
//   SL_PORT=5211 node tools/v2/story/showcase_entry_check.mjs --key yacht|intro
// Stills: docs/v2/shots/showcase_nov24/<key>/showcase_*.jpg; report: docs/v2/reports/showcase-entry-<key>.json
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, GAME_READY } from '../browser.mjs';

const args = process.argv.slice(2);
const o = {};
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) continue;
  const k = args[i].slice(2);
  o[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
}
const KEY = String(o.key || 'yacht');
const DIR = path.resolve(`docs/v2/shots/showcase_nov24/${KEY}`);
const REPORT = path.resolve(`docs/v2/reports/showcase-entry-${KEY}.json`);
fs.mkdirSync(DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { key: KEY, steps: {}, errors: [] };

async function shot(b, name) {
  const f = path.join(DIR, `showcase_${name}.jpg`);
  await b.screenshot(f, { format: 'jpeg', quality: 82 });
  return path.relative(process.cwd(), f);
}

async function key(b, code, ms = 90) {
  const k = code === 'Enter' ? 'Enter' : '';
  await b.key(code, true, k);
  await sleep(ms);
  await b.key(code, false, k);
}

const STATE = `JSON.stringify((() => {
  const r = game.story?.active;
  const cs = game.story?.cutscenes?.active;
  return {
    title: !!game.ui?.title,
    m: r ? r.def.id : null,
    step: r ? (r.def.steps[r.index] || {}).id || r.index : null,
    cs: cs ? cs.id : null,
    t: cs ? +cs.t.toFixed(1) : null,
    hour: +(game.timeOfDay || 0).toFixed(2),
    showcase: game.showcase || null,
  };
})())`;

await withBrowser({ width: 1600, height: 900, maxSeconds: 1200 }, async (b) => {
  const T0 = Date.now();
  const lg = (m) =>
    console.log(`[${Math.round((Date.now() - T0) / 1000)}s] ${m}`);
  await b.goto('http://127.0.0.1:5200/?mute&menu=1');
  await b.waitFor(GAME_READY, 600);
  // the title menu: Showcase, then the entry
  // the title waits for a key before the menu shows (press Enter until the Showcase item is there)
  let opened = false;
  for (let i = 0; i < 120 && !opened; i++) {
    await sleep(1000);
    opened = await b.eval(`(() => {
      const it = document.querySelector('.pm-item[data-id="showcase"]');
      if (!it) return false;
      it.click();
      return true;
    })()`);
    if (!opened && i % 4 === 3) await key(b, 'Enter');
  }
  await sleep(1200);
  const picked = await b.eval(`(() => {
    const row = document.querySelector('[data-show="${KEY}"]');
    if (!row) return false;
    row.click();
    return true;
  })()`);
  lg(`menu opened ${opened}, entry ${picked}`);
  b.errors.length = 0;
  // into the game
  for (let i = 0; i < 240; i++) {
    await sleep(1000);
    const s = JSON.parse(await b.eval(STATE));
    if (!s.title && (KEY !== 'intro' || s.cs)) break;
  }
  report.steps.start = JSON.parse(await b.eval(STATE));
  lg('start ' + JSON.stringify(report.steps.start));

  if (KEY === 'yacht') {
    // wait for the pier, then walk up it to the bouncer the way a player does
    for (let i = 0; i < 60; i++) {
      await sleep(1000);
      const ok = await b.eval(
        `!!(game.yachtParty?.state?.built && game.yachtParty.state.peds.bouncer)`,
      );
      if (ok) break;
    }
    await sleep(4000);
    report.steps.foot = {
      shot: await shot(b, '01_foot_of_pier'),
      at: JSON.parse(
        await b.eval(`JSON.stringify((() => { const Y = game.yachtParty.state; const p = game.player.position; const bp = Y.peds.bouncer.pos;
          return { toBouncer: +Math.hypot(p.x - bp.x, p.z - bp.z).toFixed(1), hour: +game.timeOfDay.toFixed(2), paused: !!game.time?.paused, cash: game.wallet?.cash }; })())`),
      ),
    };
    lg('foot ' + JSON.stringify(report.steps.foot.at));
    // walk (W) up the pier as the showcase faces him, until within reach of the bouncer
    let d = 99;
    for (let i = 0; i < 40 && d > 2.2; i++) {
      await b.key('KeyW', true);
      await sleep(700);
      await b.key('KeyW', false);
      await sleep(300);
      d = await b.eval(
        `(() => { const p = game.player.position; const bp = game.yachtParty.state.peds.bouncer.pos; return Math.hypot(p.x - bp.x, p.z - bp.z); })()`,
      );
    }
    report.steps.walk = { toBouncer: +d.toFixed(2) };
    await key(b, 'KeyE');
    await sleep(1000);
    report.steps.panel = await b.eval(
      `(() => { const p = game.v21Panel; return p && p.open ? p.el.innerText : null; })()`,
    );
    report.steps.panelShot = await shot(b, '02_bouncer');
    lg('panel ' + JSON.stringify(report.steps.panel));
    const idx = await b.eval(
      `(() => { const p = game.v21Panel; return p && p.open ? p.actions.findIndex((a) => /cash/i.test(a.label)) : -1; })()`,
    );
    if (idx >= 0) await key(b, 'Digit' + (idx + 1));
    await sleep(3000);
    report.steps.join = JSON.parse(await b.eval(STATE));
    report.steps.joinShot = await shot(b, '03_join');
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      if (!(await b.eval(`!!game.story.cutscenes.active`))) break;
    }
    await sleep(1500);
    report.steps.deck = {
      status: await b.eval(`game.yachtParty.status`),
      shot: await shot(b, '04_deck'),
      hour0: await b.eval(`+game.timeOfDay.toFixed(2)`),
    };
    await sleep(60000);
    report.steps.deck.hour60 = await b.eval(`+game.timeOfDay.toFixed(2)`);
    lg('deck ' + JSON.stringify(report.steps.deck));
  }

  if (KEY === 'intro') {
    // the opening street: stills at a few scene times, then wait for the prison cell mission
    const at = [4, 14, 24, 33];
    report.steps.stills = [];
    for (const t of at) {
      for (let i = 0; i < 400; i++) {
        const s = JSON.parse(await b.eval(STATE));
        if (s.cs !== 'opening.meet' || s.t >= t) break;
        await sleep(250);
      }
      report.steps.stills.push(await shot(b, `opening_t${t}`));
    }
    for (let i = 0; i < 240; i++) {
      await sleep(1000);
      const s = JSON.parse(await b.eval(STATE));
      if (s.m === 'intro2.prisonCell') break;
    }
    await sleep(3000);
    report.steps.cell = JSON.parse(await b.eval(STATE));
    report.steps.cellShot = await shot(b, 'prison_cell');
    lg('cell ' + JSON.stringify(report.steps.cell));
  }
  report.errors = [...new Set(b.errors)].slice(0, 40);
});
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
console.log('report', path.relative(process.cwd(), REPORT));
console.log('errors', report.errors.length, report.errors.slice(0, 10));
